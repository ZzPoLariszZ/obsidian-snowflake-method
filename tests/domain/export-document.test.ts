import { describe, expect, it } from 'vitest';

import {
	DEFAULT_MANUSCRIPT_PRESENTATION,
	EXPORT_PAPERS,
	PAPER_SHEETS,
	dressedLead,
	exportLanguageTag,
	isExportPaper,
	markupAttribute,
	markupText,
	namedFontFaces,
	resolveExportLook,
	separatorLine,
	type ManuscriptPresentation,
	type MeasuredLook,
	type MeasuredText,
} from '../../src/domain';

const dress = (over: Partial<ManuscriptPresentation> = {}): ManuscriptPresentation => ({
	...DEFAULT_MANUSCRIPT_PRESENTATION,
	...over,
});

const text = (over: Partial<MeasuredText> = {}): MeasuredText => ({
	fontSize: null,
	lineHeight: null,
	marginTop: null,
	marginBottom: null,
	weight: null,
	italic: false,
	...over,
});

describe('the sheets of paper', () => {
	it('knows its four, each upright with a margin that leaves room to write', () => {
		expect([...EXPORT_PAPERS]).toEqual(['a4', 'letter', 'a5', 'b5']);
		expect(isExportPaper('a4')).toBe(true);
		expect(isExportPaper('b5')).toBe(true);
		expect(isExportPaper('legal')).toBe(false);
		expect(isExportPaper(4)).toBe(false);
		for (const paper of EXPORT_PAPERS) {
			const sheet = PAPER_SHEETS[paper];
			expect(sheet.height).toBeGreaterThan(sheet.width);
			expect(sheet.width - 2 * sheet.margin).toBeGreaterThan(100);
		}
		expect(PAPER_SHEETS.a4).toEqual({ width: 210, height: 297, margin: 25.4 });
		expect(PAPER_SHEETS.b5).toEqual({ width: 182, height: 257, margin: 20 });
	});
});

describe('the look of a dressed export', () => {
	it('is Obsidian\'s own theme where nothing is set and no window says', () => {
		const look = resolveExportLook(dress(), null);
		expect(look.fontFamily).toBe('sans-serif');
		expect(look.faces).toEqual([]);
		expect(look.fontSize).toBe(16);
		expect(look.lineHeight).toBe(24);
		// One line between paragraphs, which is the setting's own default.
		expect(look.paragraphGap).toBe(24);
		expect(look.indent).toBe(0);
		expect(look.align).toBe('justify');
		expect(look.titleAlign).toBe('start');
		expect(look.hyphenate).toBe(false);
		expect(look.width).toBe(700);
		expect(look.headings).toHaveLength(6);
		expect(look.headings.map((heading) => Math.round(heading.fontSize * 1000) / 1000)).toEqual([
			25.888, 23.392, 21.088, 19.008, 17.216, 16,
		]);
		expect(look.headings.every((heading) => heading.bold && !heading.italic)).toBe(true);
		// Each level a little lighter than the one above it, and bold words as heavy as the last.
		expect(look.headings.map((heading) => heading.weight)).toEqual([700, 680, 660, 640, 620, 600]);
		expect(look.boldWeight).toBe(600);
		expect(look.headings.every((heading) => heading.lineHeight >= heading.fontSize)).toBe(true);
		// The first level keeps its own room above it. The rest keep the paragraph
		// spacing, counted in lines of their own.
		expect(look.headings[0]?.before).toBe(40);
		expect(look.headings[1]?.before).toBeCloseTo(1.2 * 23.392, 6);
		expect(look.headings[5]?.before).toBe(24);
		// Under a heading the theme keeps the same spacing, and what a file is
		// told is what stands past the gap the paragraph below keeps above itself.
		expect(look.headings[0]?.after).toBeCloseTo(1.2 * 25.888 - 24, 6);
		expect(look.headings[5]?.after).toBe(0);
	});

	it('counts the room around a heading in the paragraph spacing where no window says', () => {
		const tight = resolveExportLook(dress({ paragraphSpacing: 0.5 }), null);
		expect(tight.paragraphGap).toBe(12);
		// The room above the first level is the theme's own, whatever the spacing.
		expect(tight.headings[0]?.before).toBe(40);
		expect(tight.headings[1]?.before).toBeCloseTo(0.5 * 1.2 * 23.392, 6);
		expect(tight.headings[0]?.after).toBeCloseTo(0.5 * 1.2 * 25.888 - 12, 6);
		const none = resolveExportLook(dress({ paragraphSpacing: 0 }), null);
		expect(none.headings.map((heading) => heading.after)).toEqual([0, 0, 0, 0, 0, 0]);
		expect(none.headings.slice(1).map((heading) => heading.before)).toEqual([0, 0, 0, 0, 0]);
		// A larger text does not move the first level's room: the theme counts it from the app's size.
		expect(resolveExportLook(dress({ fontSize: 20 }), null).headings[0]?.before).toBe(40);
	});

	it('takes what the author set over anything a window says', () => {
		const measured: MeasuredLook = {
			fontFamily: '"Songti SC", "Fallback", sans-serif',
			width: 640,
			body: text({ fontSize: 99, lineHeight: 99 }),
			headings: [],
		};
		const look = resolveExportLook(
			dress({
				fontFamily: 'Songti SC, serif',
				fontSize: 18,
				lineHeight: 2,
				contentWidth: 520,
				paragraphSpacing: 0.5,
				firstLineIndent: 2,
				textAlign: 'start',
				hyphenation: true,
			}),
			measured,
		);
		expect(look.fontSize).toBe(18);
		expect(look.lineHeight).toBe(36);
		expect(look.paragraphGap).toBe(18);
		expect(look.width).toBe(520);
		expect(look.indent).toBe(2);
		expect(look.align).toBe('start');
		expect(look.hyphenate).toBe(true);
		// The list a page draws with is the one the window resolved, and the
		// face another program is told is the author's first.
		expect(look.fontFamily).toBe('"Songti SC", "Fallback", sans-serif');
		expect(look.faces).toEqual(['Songti SC']);
	});

	it('sits the paragraphs and the headings where the typography sits them', () => {
		for (const textAlign of ['start', 'center', 'end', 'justify'] as const) {
			for (const titleAlign of ['start', 'center', 'end'] as const) {
				const look = resolveExportLook(dress({ textAlign, titleAlign }), null);
				expect([look.align, look.titleAlign]).toEqual([textAlign, titleAlign]);
			}
		}
	});

	it('sets a paragraph in only where the page does', () => {
		// The page takes no first-line indent while its text is centred or set
		// to the far side, and a file made from it takes none either.
		const indent = (textAlign: 'start' | 'center' | 'end' | 'justify'): number =>
			resolveExportLook(dress({ firstLineIndent: 2, textAlign }), null).indent;
		expect(indent('start')).toBe(2);
		expect(indent('justify')).toBe(2);
		expect(indent('center')).toBe(0);
		expect(indent('end')).toBe(0);
	});

	it('takes the theme\'s measures from the window for what is left at the theme\'s', () => {
		const look = resolveExportLook(dress({ paragraphSpacing: 1.5 }), {
			fontFamily: '  "Inter", sans-serif ',
			width: 760,
			body: text({ fontSize: 17, lineHeight: 27.2 }),
			headings: [
				text({ fontSize: 34, lineHeight: 40.8, marginTop: 50, marginBottom: 60, weight: 500, italic: true }),
				text({ fontSize: 28, lineHeight: 20, marginTop: 0, marginBottom: 10, weight: 600 }),
				null,
			],
		});
		expect(look.fontFamily).toBe('"Inter", sans-serif');
		expect(look.fontSize).toBe(17);
		expect(look.lineHeight).toBe(27.2);
		expect(look.paragraphGap).toBeCloseTo(40.8, 6);
		expect(look.width).toBe(760);
		// A weight under 600 is not bold. The room under a heading is what
		// stands past the gap the paragraph below keeps above itself.
		expect(look.headings[0]).toEqual({
			fontSize: 34,
			lineHeight: 40.8,
			before: 50,
			after: 60 - 40.8,
			weight: 500,
			bold: false,
			italic: true,
		});
		// A line is never shorter than its own letters, and no room is no room.
		expect(look.headings[1]).toEqual({
			fontSize: 28,
			lineHeight: 28,
			before: 0,
			after: 0,
			weight: 600,
			bold: true,
			italic: false,
		});
		// A level the window said nothing of keeps the theme's own scale, over the measured size.
		expect(look.headings[2]?.fontSize).toBeCloseTo(1.318 * 17, 6);
		expect(look.headings[5]?.fontSize).toBe(17);
	});

	it('sets bold words as heavy as the window says the page does', () => {
		const said = (boldWeight: number | null): number =>
			resolveExportLook(dress(), { fontFamily: '', width: null, body: null, boldWeight, headings: [] }).boldWeight;
		expect(said(700)).toBe(700);
		expect(said(null)).toBe(600);
		expect(said(Number.NaN)).toBe(600);
		expect(said(0)).toBe(600);
	});

	it('reads a measure that is no number as one the window did not give', () => {
		const look = resolveExportLook(dress({ fontFamily: 'Kaiti SC' }), {
			fontFamily: '',
			width: Number.NaN,
			body: text({ fontSize: 0, lineHeight: Number.POSITIVE_INFINITY }),
			headings: [text({ fontSize: -3, marginTop: -1, weight: Number.NaN })],
		});
		expect(look.fontSize).toBe(16);
		expect(look.lineHeight).toBe(24);
		expect(look.width).toBe(700);
		// With no list from a window, the list is the author's own, quoted as CSS reads it.
		expect(look.fontFamily).toBe('"Kaiti SC"');
		expect(look.headings[0]?.fontSize).toBeCloseTo(25.888, 6);
		expect(look.headings[0]?.before).toBe(40);
		expect(look.headings[0]?.after).toBeCloseTo(1.2 * 25.888 - 24, 6);
		expect(look.headings[0]?.bold).toBe(true);
	});
});

describe('what a dressed line keeps', () => {
	it('drops the spaces a page lets fall and keeps the wide ones as typed', () => {
		expect(dressedLead('')).toBe('');
		expect(dressedLead('   \t')).toBe('');
		expect(dressedLead('\u3000\u3000')).toBe('\u3000\u3000');
		expect(dressedLead(' \u2003 \u3000')).toBe('\u2003\u3000');
	});

	it('names the line each separator sets between two notes', () => {
		expect(separatorLine('blank')).toBe('');
		expect(separatorLine('rule')).toBe('----------');
		expect(separatorLine('asterisks')).toBe('* * *');
		expect(separatorLine('page')).toBeNull();
	});

	it('says words as markup carries them, and drops what no escape can say', () => {
		expect(markupText('a < b & c > d "e"')).toBe('a &lt; b &amp; c &gt; d "e"');
		expect(markupAttribute('a < b & c > d "e"')).toBe('a &lt; b &amp; c &gt; d &quot;e&quot;');
		// A tab and a line break may stand. The other controls, and what Unicode says is no character, may not.
		expect(markupText('a\tb\nc\u0000\u0001\u000b\u001f\ufffe\uffffd')).toBe('a\tb\ncd');
		// Half of a pair is no character either. A whole pair is kept.
		expect(markupText('x\ud83dy')).toBe('xy');
		expect(markupText('x\ud83d\ude00y')).toBe('x\ud83d\ude00y');
	});

	it('names the language a file is in: the project\'s, or the one its own letters give away', () => {
		expect(exportLanguageTag('en', 'latin')).toBe('en-US');
		expect(exportLanguageTag('zh-CN', 'cjk')).toBe('zh-CN');
		expect(exportLanguageTag('zh-TW', 'cjk')).toBe('zh-TW');
		expect(exportLanguageTag('ja', 'kana')).toBe('ja-JP');
		expect(exportLanguageTag('ko', 'hangul')).toBe('ko-KR');
		expect(exportLanguageTag('fr', 'latin')).toBe('fr-FR');
		expect(exportLanguageTag('de', 'latin')).toBe('de-DE');
		expect(exportLanguageTag('es', 'latin')).toBe('es-ES');
		expect(exportLanguageTag(null, 'kana')).toBe('ja-JP');
		expect(exportLanguageTag(null, 'hangul')).toBe('ko-KR');
		// Characters alone could be Chinese of either kind, or Japanese.
		expect(exportLanguageTag(null, 'cjk')).toBeNull();
		expect(exportLanguageTag(null, 'latin')).toBeNull();
	});

	it('takes the face each writing is drawn with from the window, and the first face where none drew', () => {
		const dressed = { ...DEFAULT_MANUSCRIPT_PRESENTATION, fontFamily: 'Georgia, Songti SC, serif' };
		const first = { cjk: 'Georgia', kana: 'Georgia', hangul: 'Georgia' };
		expect(resolveExportLook(dressed, null).eastAsianFaces).toEqual(first);
		expect(resolveExportLook(DEFAULT_MANUSCRIPT_PRESENTATION, null).eastAsianFaces).toEqual({
			cjk: null,
			kana: null,
			hangul: null,
		});
		const asked: MeasuredLook = {
			fontFamily: '',
			width: null,
			body: null,
			headings: [],
			eastAsianFaces: { cjk: 'Songti SC', kana: 'Songti SC', hangul: null },
		};
		expect(resolveExportLook(dressed, asked).eastAsianFaces).toEqual({
			cjk: 'Songti SC',
			kana: 'Songti SC',
			hangul: null,
		});
		// A window that could not draw says nothing, and the first face stands.
		expect(resolveExportLook(dressed, { ...asked, eastAsianFaces: null }).eastAsianFaces).toEqual(first);
	});

	it('names the faces of a font list without its generic keywords', () => {
		expect(namedFontFaces('')).toEqual([]);
		expect(namedFontFaces('serif')).toEqual([]);
		expect(namedFontFaces('Songti SC, Times New Roman, serif')).toEqual([
			'Songti SC',
			'Times New Roman',
		]);
		expect(namedFontFaces('"LXGW WenKai", ui-serif, Sans-Serif')).toEqual(['LXGW WenKai']);
	});
});
