import { describe, expect, it } from 'vitest';

import {
	DEFAULT_MANUSCRIPT_PRESENTATION,
	crc32,
	docxFile,
	docxParts,
	exportBlocks,
	resolveExportLook,
	type ExportDocument,
	type ExportLook,
	type ManuscriptPresentation,
	type ZipEntry,
} from '../../src/domain';
import { deflateRaw } from '../../src/services';

const decoder = new TextDecoder();

const lookOf = (over: Partial<ManuscriptPresentation> = {}): ExportLook =>
	resolveExportLook({ ...DEFAULT_MANUSCRIPT_PRESENTATION, ...over }, null);

const documentOf = (bodies: string[], over: Partial<ExportDocument> = {}): ExportDocument => ({
	title: 'Book',
	notes: bodies.map((body, index) => ({
		title: `Note ${String(index + 1)}`,
		blocks: exportBlocks(body, []),
	})),
	separator: 'blank',
	language: 'en',
	script: 'latin',
	...over,
});

const part = (parts: readonly ZipEntry[], name: string): string => {
	const found = parts.find((entry) => entry.name === name);
	if (found === undefined) throw new Error(`no part ${name}`);
	return decoder.decode(found.data);
};

/** The paragraphs of the document part, one string each. */
const paragraphs = (parts: readonly ZipEntry[]): string[] =>
	[...part(parts, 'word/document.xml').matchAll(/<w:p>.*?<\/w:p>/gsu)].map((match) => match[0]);

/**
 * Whether a part is XML a reader can take: every tag closed in the order
 * it was opened, every attribute quoted, and nothing loose between tags
 * that an escape should have said.
 */
function wellFormed(xml: string): boolean {
	const body = xml.replace(/^<\?xml[^?]*\?>\n/u, '');
	const open: string[] = [];
	let at = 0;
	for (const tag of body.matchAll(/<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+="[^"<]*")*)\s*(\/?)>/gu)) {
		if (/[<>]/u.test(body.slice(at, tag.index))) return false;
		at = tag.index + tag[0].length;
		const name = tag[2] ?? '';
		if (tag[1] === '/') {
			if (open.pop() !== name) return false;
		} else if (tag[4] !== '/') {
			open.push(name);
		}
	}
	return open.length === 0 && at === body.length && !/&(?!(?:amp|lt|gt|quot);)/u.test(body);
}

describe('a Word file', () => {
	it('is the six parts a reader looks for, the list of them first', () => {
		const parts = docxParts(documentOf(['Words.\n']), lookOf(), 'a4');
		expect(parts.map((entry) => entry.name)).toEqual([
			'[Content_Types].xml',
			'_rels/.rels',
			'word/document.xml',
			'word/styles.xml',
			'word/settings.xml',
			'word/_rels/document.xml.rels',
		]);
		for (const entry of parts) {
			const xml = decoder.decode(entry.data);
			expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'), entry.name).toBe(true);
			expect(wellFormed(xml), entry.name).toBe(true);
		}
		const types = part(parts, '[Content_Types].xml');
		expect(types).toContain('PartName="/word/document.xml"');
		expect(types).toContain('PartName="/word/styles.xml"');
		expect(types).toContain('PartName="/word/settings.xml"');
		expect(part(parts, '_rels/.rels')).toContain('Target="word/document.xml"');
		const relationships = part(parts, 'word/_rels/document.xml.rels');
		expect(relationships).toContain('Target="styles.xml"');
		expect(relationships).toContain('Target="settings.xml"');
	});

	it('writes a heading in Word\'s own style and a paragraph as its lines and its dress', () => {
		const parts = docxParts(
			documentOf(['# One\n\nFirst **bold** and *lean* words.\nSecond line.\n\nLast.\n']),
			lookOf(),
			'a4',
		);
		const text = '<w:t xml:space="preserve">';
		expect(paragraphs(parts)).toEqual([
			// The first block of the file keeps no room above it.
			`<w:p><w:pPr><w:pStyle w:val="Heading1"/><w:spacing w:before="0"/></w:pPr><w:r>${text}One</w:t></w:r></w:p>`,
			`<w:p><w:r>${text}First </w:t></w:r><w:r><w:rPr><w:b/><w:bCs/></w:rPr>${text}bold</w:t></w:r>` +
				`<w:r>${text} and </w:t></w:r><w:r><w:rPr><w:i/><w:iCs/></w:rPr>${text}lean</w:t></w:r>` +
				`<w:r>${text} words.</w:t></w:r><w:r><w:br/></w:r><w:r>${text}Second line.</w:t></w:r></w:p>`,
			`<w:p><w:r>${text}Last.</w:t></w:r></w:p>`,
		]);
	});

	it('gives every level of heading its style, and a level past the sixth the sixth', () => {
		const parts = docxParts(
			documentOf(['# a\n\n## b\n\n### c\n\n#### d\n\n##### e\n\n###### f\n']),
			lookOf(),
			'a4',
		);
		expect(paragraphs(parts).map((paragraph) => /Heading\d/u.exec(paragraph)?.[0])).toEqual([
			'Heading1',
			'Heading2',
			'Heading3',
			'Heading4',
			'Heading5',
			'Heading6',
		]);
		const styles = part(parts, 'word/styles.xml');
		for (let level = 1; level <= 6; level += 1) {
			expect(styles).toContain(
				`<w:style w:type="paragraph" w:styleId="Heading${String(level)}"><w:name w:val="heading ${String(level)}"/>`,
			);
			expect(styles).toContain(`<w:outlineLvl w:val="${String(level - 1)}"/>`);
		}
		const deep = docxParts(
			{
				...documentOf([]),
				notes: [
					{
						title: 'Deep',
						blocks: [
							{ kind: 'heading', level: 9, gap: 0, lines: [{ lead: '', runs: [{ text: 'x' }], broken: false }] },
						],
					},
				],
			},
			lookOf(),
			'a4',
		);
		expect(paragraphs(deep)[0]).toContain('<w:pStyle w:val="Heading6"/>');
	});

	it('sets the paragraph style from the look: size, an exact line, the gap above, the indent, the alignment', () => {
		const styles = part(docxParts(documentOf(['Words.\n']), lookOf({ firstLineIndent: 2 }), 'a4'), 'word/styles.xml');
		// Sixteen pixels are twelve points, said in halves. A line of 24 pixels is 360 twentieths.
		expect(styles).toContain('<w:rPrDefault><w:rPr><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault>');
		expect(styles).toContain(
			'<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/>' +
				'<w:pPr><w:spacing w:before="360" w:after="0" w:line="360" w:lineRule="exact"/>' +
				'<w:ind w:firstLine="480"/><w:jc w:val="both"/></w:pPr></w:style>',
		);
		// The first level of heading: 25.888 pixels is 19.4 points, 39 halves, with 40 pixels above,
		// and under it the seven pixels its own line stands past the paragraph gap.
		expect(styles).toContain('<w:spacing w:before="600" w:after="106" w:line="466" w:lineRule="atLeast"/>');
		expect(styles).toContain('<w:rPr><w:b/><w:bCs/><w:sz w:val="39"/><w:szCs w:val="39"/></w:rPr>');
		// A heading stands at the margin and ragged, whatever the paragraphs do.
		expect(styles).toContain('<w:ind w:firstLineChars="0" w:firstLine="0"/><w:jc w:val="left"/><w:outlineLvl w:val="0"/>');

		const plain = part(
			docxParts(
				documentOf(['Words.\n']),
				lookOf({ fontSize: 18, lineHeight: 2, paragraphSpacing: 0.5, textAlign: 'start' }),
				'a4',
			),
			'word/styles.xml',
		);
		expect(plain).toContain('<w:sz w:val="27"/><w:szCs w:val="27"/>');
		// No indent and a ragged right say nothing at all.
		expect(plain).toContain('<w:pPr><w:spacing w:before="270" w:after="0" w:line="540" w:lineRule="exact"/></w:pPr>');
	});

	it('sits the paragraphs and the headings where the typography sits them, each by its own choice', () => {
		const stylesFor = (over: Partial<ManuscriptPresentation>): string =>
			part(docxParts(documentOf(['# Title\n\nWords.\n']), lookOf(over), 'a4'), 'word/styles.xml');
		/** The alignment each style says: the paragraph's, then the six headings'. */
		const said = (styles: string): (string | null)[] =>
			styles
				.split('<w:style ')
				.slice(1)
				.map((style) => /<w:jc w:val="([a-z]+)"\/>/u.exec(style)?.[1] ?? null);
		const six = (word: string): string[] => Array.from({ length: 6 }, () => word);
		// The paragraph says nothing at the start of the line, which is Word's own.
		expect(said(stylesFor({ textAlign: 'start' }))).toEqual([null, ...six('left')]);
		expect(said(stylesFor({ textAlign: 'center' }))).toEqual(['center', ...six('left')]);
		expect(said(stylesFor({ textAlign: 'end' }))).toEqual(['right', ...six('left')]);
		expect(said(stylesFor({ textAlign: 'justify' }))).toEqual(['both', ...six('left')]);
		// A heading is built on the paragraph's style, so it always says its own.
		expect(said(stylesFor({ titleAlign: 'center' }))).toEqual(['both', ...six('center')]);
		expect(said(stylesFor({ titleAlign: 'end', textAlign: 'center' }))).toEqual(['center', ...six('right')]);
		expect(said(stylesFor({ titleAlign: 'start', textAlign: 'end' }))).toEqual(['right', ...six('left')]);
	});

	it('names the author\'s first face for every kind of text, and no face where the font is the theme\'s', () => {
		const named = part(
			docxParts(documentOf(['Words.\n']), lookOf({ fontFamily: 'Songti SC, Times New Roman, serif' }), 'a4'),
			'word/styles.xml',
		);
		expect(named).toContain(
			'<w:rFonts w:ascii="Songti SC" w:hAnsi="Songti SC" w:eastAsia="Songti SC" w:cs="Songti SC"/>',
		);
		expect(part(docxParts(documentOf(['Words.\n']), lookOf(), 'a4'), 'word/styles.xml')).not.toContain('<w:rFonts');
	});

	it('sets writing in characters as East Asian text: its language, its indent in characters, its quotes', () => {
		const document = documentOf(['“钟声”响了。\n'], { language: 'zh-CN', script: 'cjk' });
		const parts = docxParts(document, lookOf({ firstLineIndent: 2, fontFamily: 'Kaiti SC' }), 'a4');
		const styles = part(parts, 'word/styles.xml');
		expect(styles).toContain('<w:lang w:val="en-US" w:eastAsia="zh-CN"/>');
		expect(styles).toContain('<w:ind w:firstLineChars="200" w:firstLine="480"/>');
		expect(styles).toContain('<w:rFonts w:hint="eastAsia" w:ascii="Kaiti SC"');
		// Every run says which face a mark either kind of text may claim is drawn from.
		expect(paragraphs(parts)[0]).toBe(
			'<w:p><w:pPr><w:spacing w:before="0"/></w:pPr><w:r><w:rPr><w:rFonts w:hint="eastAsia"/></w:rPr>' +
				'<w:t xml:space="preserve">“钟声”响了。</w:t></w:r></w:p>',
		);
		// With no face named, the words are left to Word and the characters are still given one.
		const themed = part(docxParts(document, lookOf(), 'a4'), 'word/styles.xml');
		expect(themed).toContain('<w:rPrDefault><w:rPr><w:rFonts w:hint="eastAsia" w:eastAsia="SimSun"/><w:sz');

		const tagged = (language: ExportDocument['language'], script: ExportDocument['script']): string =>
			/<w:lang[^>]*\/>/u.exec(
				part(docxParts(documentOf(['x\n'], { language, script }), lookOf(), 'a4'), 'word/styles.xml'),
			)?.[0] ?? '';
		expect(tagged('ja', 'kana')).toBe('<w:lang w:val="en-US" w:eastAsia="ja-JP"/>');
		expect(tagged('ko', 'hangul')).toBe('<w:lang w:val="en-US" w:eastAsia="ko-KR"/>');
		expect(tagged('zh-TW', 'cjk')).toBe('<w:lang w:val="en-US" w:eastAsia="zh-TW"/>');
		expect(tagged('fr', 'latin')).toBe('<w:lang w:val="fr-FR"/>');
		// A note of no project says its language only where its own letters do.
		expect(tagged(null, 'kana')).toBe('<w:lang w:val="en-US" w:eastAsia="ja-JP"/>');
		expect(tagged(null, 'hangul')).toBe('<w:lang w:val="en-US" w:eastAsia="ko-KR"/>');
		expect(tagged(null, 'cjk')).toBe('');
		expect(tagged(null, 'latin')).toBe('');
	});

	it('keeps a wide indent the author typed and drops the spaces a page lets fall', () => {
		const parts = docxParts(
			documentOf(['\u3000\u3000第一段。\n  第二行。\n'], { language: 'zh-CN', script: 'cjk' }),
			lookOf(),
			'a4',
		);
		const body = paragraphs(parts)[0] ?? '';
		expect(body).toContain('<w:t xml:space="preserve">\u3000\u3000</w:t>');
		expect(body).toContain('<w:t xml:space="preserve">第一段。</w:t>');
		expect(body).toContain('<w:r><w:br/></w:r>');
		expect(body).toContain('<w:t xml:space="preserve">第二行。</w:t>');
		expect(body).not.toContain('<w:t xml:space="preserve">  ');
	});

	it('escapes what XML reads as its own, drops what it cannot say, and sets a tab as a tab', () => {
		const document: ExportDocument = {
			...documentOf([]),
			notes: [
				{
					title: 'Raw',
					blocks: [
						{
							kind: 'paragraph',
							level: 0,
							gap: 0,
							lines: [
								{
									lead: '',
									runs: [{ text: 'a < b & c > d "e"\u0001\u000b\ufffe' }, { text: 'left\tright', bold: true }],
									broken: false,
								},
							],
						},
					],
				},
			],
		};
		const parts = docxParts(document, lookOf(), 'a4');
		const body = paragraphs(parts)[0] ?? '';
		expect(body).toContain('<w:t xml:space="preserve">a &lt; b &amp; c &gt; d "e"</w:t>');
		expect(body).toContain(
			'<w:t xml:space="preserve">left</w:t><w:tab/><w:t xml:space="preserve">right</w:t>',
		);
		expect(wellFormed(part(parts, 'word/document.xml'))).toBe(true);
		// A face is escaped where it stands in an attribute, though no stored one can need it.
		const look = { ...lookOf(), faces: ['A&B "C"'] };
		const styles = part(docxParts(document, look, 'a4'), 'word/styles.xml');
		expect(styles).toContain('w:ascii="A&amp;B &quot;C&quot;"');
		expect(wellFormed(styles)).toBe(true);
	});

	it('always names a face for characters: the first of the list that draws them, or Word\'s own for the language', () => {
		const fonts = (
			over: Partial<ExportDocument>,
			look: ExportLook,
		): string =>
			/<w:rFonts[^>]*\/>/u.exec(part(docxParts(documentOf(['字。\n'], over), look, 'a4'), 'word/styles.xml'))?.[0] ?? '';
		const drawn = (
			fontFamily: string,
			eastAsianFaces: ExportLook['eastAsianFaces'],
		): ExportLook => ({ ...lookOf({ fontFamily }), eastAsianFaces });
		const none = { cjk: null, kana: null, hangul: null };

		// No face named: Word's own for each language, and for a note of no project, for its letters.
		expect(fonts({ language: 'zh-CN', script: 'cjk' }, lookOf())).toBe('<w:rFonts w:hint="eastAsia" w:eastAsia="SimSun"/>');
		expect(fonts({ language: 'zh-TW', script: 'cjk' }, lookOf())).toBe('<w:rFonts w:hint="eastAsia" w:eastAsia="PMingLiU"/>');
		expect(fonts({ language: 'ja', script: 'kana' }, lookOf())).toBe('<w:rFonts w:hint="eastAsia" w:eastAsia="Yu Mincho"/>');
		expect(fonts({ language: 'ko', script: 'hangul' }, lookOf())).toBe('<w:rFonts w:hint="eastAsia" w:eastAsia="Batang"/>');
		expect(fonts({ language: null, script: 'cjk' }, lookOf())).toBe('<w:rFonts w:hint="eastAsia" w:eastAsia="SimSun"/>');
		expect(fonts({ language: null, script: 'kana' }, lookOf())).toBe('<w:rFonts w:hint="eastAsia" w:eastAsia="Yu Mincho"/>');
		expect(fonts({ language: null, script: 'hangul' }, lookOf())).toBe('<w:rFonts w:hint="eastAsia" w:eastAsia="Batang"/>');

		// A face for words and another for characters: each kind of text is told its own.
		expect(
			fonts(
				{ language: 'zh-CN', script: 'cjk' },
				drawn('Georgia, Songti SC', { cjk: 'Songti SC', kana: 'Songti SC', hangul: null }),
			),
		).toBe('<w:rFonts w:hint="eastAsia" w:ascii="Georgia" w:hAnsi="Georgia" w:eastAsia="Songti SC" w:cs="Georgia"/>');
		// A face that draws no characters is kept for the words alone.
		expect(fonts({ language: 'zh-CN', script: 'cjk' }, drawn('Georgia', none))).toBe(
			'<w:rFonts w:hint="eastAsia" w:ascii="Georgia" w:hAnsi="Georgia" w:eastAsia="SimSun" w:cs="Georgia"/>',
		);
		expect(fonts({ language: 'ko', script: 'hangul' }, drawn('Songti SC', { cjk: 'Songti SC', kana: 'Songti SC', hangul: null }))).toBe(
			'<w:rFonts w:hint="eastAsia" w:ascii="Songti SC" w:hAnsi="Songti SC" w:eastAsia="Batang" w:cs="Songti SC"/>',
		);
		// Word's own face for words is never given to characters, whatever drew them.
		expect(
			fonts(
				{ language: 'zh-CN', script: 'cjk' },
				drawn('Times New Roman', { cjk: 'Times New Roman', kana: null, hangul: null }),
			),
		).toBe(
			'<w:rFonts w:hint="eastAsia" w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="SimSun" w:cs="Times New Roman"/>',
		);
		// Writing set in words is told one face for all of it, or none.
		expect(fonts({ language: 'en', script: 'latin' }, drawn('Georgia, Songti SC', none))).toBe(
			'<w:rFonts w:ascii="Georgia" w:hAnsi="Georgia" w:eastAsia="Georgia" w:cs="Georgia"/>',
		);
		expect(fonts({ language: 'en', script: 'latin' }, lookOf())).toBe('');
	});

	it('sets a soft hyphen as the place a word may break, never as a character', () => {
		const document: ExportDocument = {
			...documentOf([]),
			notes: [
				{
					title: 'Soft',
					blocks: [
						{
							kind: 'paragraph',
							level: 0,
							gap: 0,
							lines: [
								{
									lead: '',
									runs: [
										{ text: 'extra\u00adordinary\u00ad' },
										{ text: '\u00ad\u00adun\u00adlikely\tso', italic: true },
									],
									broken: false,
								},
							],
						},
					],
				},
			],
		};
		const parts = docxParts(document, lookOf(), 'a4');
		const body = paragraphs(parts)[0] ?? '';
		expect(body).toContain(
			'<w:t xml:space="preserve">extra</w:t><w:softHyphen/><w:t xml:space="preserve">ordinary</w:t><w:softHyphen/></w:r>',
		);
		expect(body).toContain(
			'<w:softHyphen/><w:softHyphen/><w:t xml:space="preserve">un</w:t><w:softHyphen/><w:t xml:space="preserve">likely</w:t><w:tab/><w:t xml:space="preserve">so</w:t>',
		);
		expect(part(parts, 'word/document.xml')).not.toContain('\u00ad');
		expect(wellFormed(part(parts, 'word/document.xml'))).toBe(true);
	});

	it('joins a letter to the accent written after it, and the parts of a syllable', () => {
		const text =
			'cafe\u0301 \u1112\u1161\u11ab\u1100\u1161 \u304b\u3099\u30cf\u309a x\u0301 \ufa19 \ufa19\u3099 e\u0301\u00ade\u0308\u0301';
		const document: ExportDocument = {
			...documentOf([]),
			notes: [
				{
					title: 'Apart',
					blocks: [
						{ kind: 'paragraph', level: 0, gap: 0, lines: [{ lead: '', runs: [{ text }], broken: false }] },
					],
				},
			],
		};
		const parts = docxParts(document, lookOf(), 'a4');
		const body = paragraphs(parts)[0] ?? '';
		// Joined: the accent, both syllables and both kana. Left as written: a
		// letter no joined form exists for, and the old form of a character.
		expect(body).toContain(
			'<w:t xml:space="preserve">caf\u00e9 \ud55c\uac00 \u304c\u30d1 x\u0301 \ufa19 \ufa19\u3099 \u00e9</w:t><w:softHyphen/><w:t xml:space="preserve">\u00eb\u0301</w:t>',
		);
		expect(wellFormed(part(parts, 'word/document.xml'))).toBe(true);
	});

	it('sets what the separator says between two notes', () => {
		const bodies = ['# One\n\nFirst.\n', '# Two\n\nSecond.\n', 'Third.\n'];
		const between = (separator: ExportDocument['separator']): string[] =>
			paragraphs(docxParts(documentOf(bodies, { separator }), lookOf(), 'a4'));
		const none = '<w:ind w:firstLineChars="0" w:firstLine="0"/>';

		const blank = between('blank');
		expect(blank).toHaveLength(7);
		expect(blank[2]).toBe(`<w:p><w:pPr><w:spacing w:before="0"/>${none}</w:pPr></w:p>`);
		expect(blank[5]).toBe(blank[2]);
		// Only the file's first block gives up the room above it.
		expect(blank.filter((paragraph) => paragraph.includes('<w:spacing w:before="0"/>'))).toHaveLength(3);
		expect(blank[3]).toBe(
			'<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t xml:space="preserve">Two</w:t></w:r></w:p>',
		);

		expect(between('rule')[2]).toBe(
			`<w:p><w:pPr>${none}<w:jc w:val="center"/></w:pPr><w:r><w:t xml:space="preserve">----------</w:t></w:r></w:p>`,
		);
		expect(between('asterisks')[5]).toBe(
			`<w:p><w:pPr>${none}<w:jc w:val="center"/></w:pPr><w:r><w:t xml:space="preserve">* * *</w:t></w:r></w:p>`,
		);

		// A new page is no paragraph: each later note's first block begins the page, with no room above it.
		const paged = between('page');
		expect(paged).toHaveLength(5);
		expect(paged[2]).toBe(
			'<w:p><w:pPr><w:pStyle w:val="Heading1"/><w:pageBreakBefore/><w:spacing w:before="0"/></w:pPr>' +
				'<w:r><w:t xml:space="preserve">Two</w:t></w:r></w:p>',
		);
		expect(paged[4]).toBe(
			'<w:p><w:pPr><w:pageBreakBefore/><w:spacing w:before="0"/></w:pPr><w:r><w:t xml:space="preserve">Third.</w:t></w:r></w:p>',
		);
		expect(paged[3]).toBe('<w:p><w:r><w:t xml:space="preserve">Second.</w:t></w:r></w:p>');
	});

	it('sets the sheet and its margins in twentieths of a point', () => {
		const section = (paper: Parameters<typeof docxParts>[2]): string =>
			/<w:sectPr>.*<\/w:sectPr>/u.exec(part(docxParts(documentOf(['x\n']), lookOf(), paper), 'word/document.xml'))?.[0] ?? '';
		expect(section('a4')).toBe(
			'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>' +
				'<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>',
		);
		expect(section('letter')).toContain('<w:pgSz w:w="12240" w:h="15840"/>');
		expect(section('a5')).toContain('<w:pgSz w:w="8391" w:h="11906"/>');
		expect(section('a5')).toContain('w:top="1134"');
		expect(section('b5')).toContain('<w:pgSz w:w="10318" w:h="14570"/>');
	});

	it('never stretches a line that ends in a break, and hyphenates only when asked', () => {
		const settings = part(docxParts(documentOf(['x\n']), lookOf(), 'a4'), 'word/settings.xml');
		expect(settings).toContain('<w:compat><w:doNotExpandShiftReturn/>');
		expect(settings).toContain('w:name="compatibilityMode"');
		expect(settings).not.toContain('autoHyphenation');
		expect(
			part(docxParts(documentOf(['x\n']), lookOf({ hyphenation: true }), 'a4'), 'word/settings.xml'),
		).toContain('<w:autoHyphenation/><w:compat>');
	});

	it('is one archive of those parts, squeezed where it can be', async () => {
		const document = documentOf(['# One\n\n' + 'The same words again. '.repeat(300) + '\n']);
		const stored = await docxFile(document, lookOf(), 'a4');
		const squeezed = await docxFile(document, lookOf(), 'a4', deflateRaw);
		// A zip begins with a file's own header and ends with the record of its directory.
		expect([...stored.subarray(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
		expect([...squeezed.subarray(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
		expect(squeezed.length).toBeLessThan(stored.length / 2);
		const first = docxParts(document, lookOf(), 'a4')[0];
		const view = new DataView(stored.buffer);
		expect(view.getUint32(14, true)).toBe(crc32(first?.data ?? new Uint8Array(0)));
		expect(new TextDecoder().decode(stored.subarray(30, 30 + 19))).toBe('[Content_Types].xml');
	});
});
