import { describe, expect, it } from 'vitest';

import {
	DEFAULT_MANUSCRIPT_PRESENTATION,
	exportBlocks,
	exportSheet,
	resolveExportLook,
	type ExportDocument,
	type ExportLook,
	type ManuscriptPresentation,
} from '../../src/domain';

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

const bodyOf = (sheet: string): string => /<body><main>(.*)<\/main><\/body>/su.exec(sheet)?.[1] ?? '';
const stylesOf = (sheet: string): string => /<style>(.*)<\/style>/su.exec(sheet)?.[1] ?? '';

describe('a sheet that prints', () => {
	it('is one page of markup that names its language and its title, and can run or load nothing', () => {
		const sheet = exportSheet(documentOf(['Words.\n'], { title: 'North & <Wind>' }), lookOf(), 'a4');
		expect(sheet.startsWith('<!DOCTYPE html><html lang="en-US"><head><meta charset="utf-8">')).toBe(true);
		expect(sheet.endsWith('</main></body></html>')).toBe(true);
		// The title is what a PDF is filed under, said as markup says it.
		expect(sheet).toContain('<title>North &amp; &lt;Wind&gt;</title>');
		expect(sheet).toContain(
			'<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'">',
		);
		for (const never of ['<script', '<link', '<img', '<iframe', 'url(', '@import', 'http:', 'https:', 'javascript:']) {
			expect(sheet.toLowerCase(), never).not.toContain(never);
		}
		// A note of no project names a language only where its own letters do.
		expect(exportSheet(documentOf(['x\n'], { language: null }), lookOf(), 'a4')).toContain('<html><head>');
		expect(exportSheet(documentOf(['x\n'], { language: null, script: 'kana' }), lookOf(), 'a4')).toContain(
			'<html lang="ja-JP">',
		);
		expect(exportSheet(documentOf(['x\n'], { language: 'zh-CN', script: 'cjk' }), lookOf(), 'a4')).toContain(
			'<html lang="zh-CN">',
		);
	});

	it('sets a heading as a heading and a paragraph as its lines, its bold and its leaning words', () => {
		const sheet = exportSheet(
			documentOf(['# One\n\nFirst **bold** and *lean* and ***both*** words.\nSecond line.\n\nLast.\n']),
			lookOf(),
			'a4',
		);
		expect(bodyOf(sheet)).toBe(
			'<h1 class="top">One</h1>' +
				'<p>First <strong>bold</strong> and <em>lean</em> and <strong><em>both</em></strong> words.<br>Second line.</p>' +
				'<p>Last.</p>',
		);
	});

	it('gives every level its own tag, and a level past the sixth the sixth', () => {
		const sheet = exportSheet(documentOf(['# a\n\n## b\n\n### c\n\n#### d\n\n##### e\n\n###### f\n']), lookOf(), 'a4');
		expect(bodyOf(sheet)).toBe(
			'<h1 class="top">a</h1><h2>b</h2><h3>c</h3><h4>d</h4><h5>e</h5><h6>f</h6>',
		);
		const deep = exportSheet(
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
		expect(bodyOf(deep)).toBe('<h6 class="top">x</h6>');
	});

	it('says words as markup carries them, keeps a wide indent, and drops the spaces a page lets fall', () => {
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
								{ lead: '  \t', runs: [{ text: 'a < b & c > d "e"\u0001' }, { text: '' }, { text: '</p><script>', bold: true }], broken: true },
								{ lead: '\u3000\u3000', runs: [{ text: 'two  spaces\tand a tab' }], broken: false },
							],
						},
					],
				},
			],
		};
		expect(bodyOf(exportSheet(document, lookOf(), 'a4'))).toBe(
			'<p class="top">a &lt; b &amp; c &gt; d "e"<strong>&lt;/p&gt;&lt;script&gt;</strong>' +
				'<br>\u3000\u3000two  spaces\tand a tab</p>',
		);
	});

	it('sets what the separator says between two notes', () => {
		const bodies = ['# One\n\nFirst.\n', '# Two\n\nSecond.\n', 'Third.\n'];
		const between = (separator: ExportDocument['separator']): string =>
			bodyOf(exportSheet(documentOf(bodies, { separator }), lookOf(), 'a4'));
		expect(between('blank')).toBe(
			'<h1 class="top">One</h1><p>First.</p><div class="blank"></div>' +
				'<h1>Two</h1><p>Second.</p><div class="blank"></div><p>Third.</p>',
		);
		expect(between('rule')).toBe(
			'<h1 class="top">One</h1><p>First.</p><p class="mark">----------</p>' +
				'<h1>Two</h1><p>Second.</p><p class="mark">----------</p><p>Third.</p>',
		);
		expect(between('asterisks')).toContain('<p class="mark">* * *</p><h1>Two</h1>');
		// A new page is no line: each later note's first block begins the page, with no room above it.
		expect(between('page')).toBe(
			'<h1 class="top">One</h1><p>First.</p>' +
				'<h1 class="fresh top">Two</h1><p>Second.</p><p class="fresh top">Third.</p>',
		);
	});

	it('sets the paper and its margins by its own page rule', () => {
		const page = (paper: Parameters<typeof exportSheet>[2]): string =>
			/@page\{[^}]*\}/u.exec(stylesOf(exportSheet(documentOf(['x\n']), lookOf(), paper)))?.[0] ?? '';
		expect(page('a4')).toBe('@page{size:210mm 297mm;margin:25.4mm}');
		expect(page('letter')).toBe('@page{size:215.9mm 279.4mm;margin:25.4mm}');
		expect(page('a5')).toBe('@page{size:148mm 210mm;margin:20mm}');
		expect(page('b5')).toBe('@page{size:182mm 257mm;margin:20mm}');
	});

	it('dresses the text as the look says, in the page\'s own pixels', () => {
		const styles = stylesOf(exportSheet(documentOf(['x\n']), lookOf(), 'a4'));
		expect(styles).toContain('html,body{margin:0;padding:0;background:#fff}');
		expect(styles).toContain('body{color:#000;font-family:sans-serif;font-size:16px;line-height:24px;overflow-wrap:break-word}');
		// Spaces stand as typed, as they do where the page is written.
		expect(styles).toContain('p,h1,h2,h3,h4,h5,h6{margin:0;white-space:pre-wrap}');
		expect(styles).toContain('p{margin-top:24px;text-align:justify;hyphens:manual}');
		// The indent is a blank box before the first line, zero wide where there is none.
		expect(styles).toContain("p::before{content:'';display:inline-block;width:0em}");
		expect(styles).toContain('strong{font-weight:600}em{font-style:italic}');
		expect(styles).toContain('h1,h2,h3,h4,h5,h6{text-align:start;break-after:avoid;break-inside:avoid}');
		// Under a heading stands the larger of its own room and the paragraph's gap, given whole to the heading.
		expect(styles).toContain('h1{margin:40px 0 31.066px;font-size:25.888px;line-height:31.066px;font-weight:700;font-style:normal}');
		expect(styles).toContain('h6{margin:24px 0 24px;font-size:16px;line-height:24px;font-weight:600;font-style:normal}');
		expect(styles).toContain('.top{margin-top:0}.fresh{break-before:page}');
		expect(styles).toContain('.mark{text-align:center}.mark::before{content:none}');
		expect(styles).toContain('.blank{height:24px}');
		// The text is clipped to its own stretch of each page, down the page and not across it:
		// without it a heading at the head of a page is named twice among the bookmarks.
		expect(styles).toContain('main{overflow-y:clip}');
		expect(styles).not.toContain('overflow-x');

		const dressed = stylesOf(
			exportSheet(
				documentOf(['x\n']),
				lookOf({
					fontFamily: 'Songti SC, serif',
					fontSize: 18,
					lineHeight: 1.8,
					paragraphSpacing: 0.5,
					firstLineIndent: 2,
					textAlign: 'start',
					hyphenation: true,
				}),
				'a4',
			),
		);
		expect(dressed).toContain('body{color:#000;font-family:"Songti SC", serif;font-size:18px;line-height:32.4px;');
		expect(dressed).toContain('p{margin-top:16.2px;text-align:start;hyphens:auto}');
		expect(dressed).toContain("p::before{content:'';display:inline-block;width:2em}");
		expect(dressed).toContain('.blank{height:32.4px}');
	});

	it('lets no font name close the styles early', () => {
		const look = { ...lookOf(), fontFamily: '"A</style><script>x</script>",\nserif' };
		const sheet = exportSheet(documentOf(['x\n']), look, 'a4');
		// The one style element still ends where the sheet ends it, and no tag stands inside it.
		expect(sheet.match(/<\/style>/gu)).toHaveLength(1);
		expect(stylesOf(sheet)).not.toContain('<');
		expect(stylesOf(sheet)).toContain('font-family:"A\\3C /style>\\3C script>x\\3C /script>", serif;');
	});
});
