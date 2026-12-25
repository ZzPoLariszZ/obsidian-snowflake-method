import { describe, expect, it } from 'vitest';

import {
	AUTHOR_INK,
	PAGE_NUMBER_BAR,
	DEFAULT_MANUSCRIPT_PRESENTATION,
	DEFAULT_WATERMARK_STYLE,
	exportBlocks,
	exportSheet,
	exportSheetFooter,
	markWidth,
	resolveExportLook,
	watermarkInk,
	watermarkPageTiles,
	type ExportDocument,
	type ExportLook,
	type ManuscriptPresentation,
	type WatermarkStyle,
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

	it('sits the paragraphs and the headings where the typography sits them, each by its own choice', () => {
		const stylesFor = (over: Partial<ManuscriptPresentation>): string =>
			stylesOf(exportSheet(documentOf(['x\n']), lookOf(over), 'a4'));
		for (const textAlign of ['start', 'center', 'end', 'justify'] as const) {
			const styles = stylesFor({ textAlign });
			expect(styles).toContain(`p{margin-top:24px;text-align:${textAlign};hyphens:manual}`);
			// The headings keep their own side whatever the paragraphs do.
			expect(styles).toContain('h1,h2,h3,h4,h5,h6{text-align:start;break-after:avoid;break-inside:avoid}');
		}
		for (const titleAlign of ['start', 'center', 'end'] as const) {
			const styles = stylesFor({ titleAlign });
			expect(styles).toContain(`h1,h2,h3,h4,h5,h6{text-align:${titleAlign};break-after:avoid;break-inside:avoid}`);
			expect(styles).toContain('p{margin-top:24px;text-align:justify;hyphens:manual}');
		}
		// The mark between two notes stands in the middle whatever either says.
		expect(stylesFor({ titleAlign: 'end', textAlign: 'end' })).toContain('.mark{text-align:center}');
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

describe('the marks a sheet carries', () => {
	const styled = (over: Partial<WatermarkStyle> = {}): WatermarkStyle => ({ ...DEFAULT_WATERMARK_STYLE, ...over });
	const marked = (watermark: string, over: Partial<WatermarkStyle> = {}, paper: Parameters<typeof exportSheet>[2] = 'a4'): string =>
		exportSheet(documentOf(['Words.\n']), lookOf(), paper, watermark, styled(over));
	/** The watermark's layer, where a sheet has one: what stands between the body's tag and the text. */
	const layerOf = (sheet: string): string => /<body>(.*)<main>/su.exec(sheet)?.[1] ?? '';
	/** The drawing the layer shows: what the address of its one picture says, read back as the print reads it. */
	const drawingOf = (sheet: string): string => {
		const address =
			/^<div class="water" aria-hidden="true"><img alt="" width="[\d.]+" height="[\d.]+" src="data:image\/svg\+xml,([^"]*)"><\/div>$/u.exec(
				layerOf(sheet),
			)?.[1];
		return address === undefined ? '' : decodeURIComponent(address);
	};
	/** Every word of the drawing: where its middle stands, how far it is turned and about which point, and what it says. */
	const tilesOf = (sheet: string): { x: number; y: number; lean: number; about: [number, number]; words: string }[] =>
		[
			...drawingOf(sheet).matchAll(
				/<text x="([-\d.]+)" y="([-\d.]+)" transform="rotate\(([-\d.]+) ([-\d.]+) ([-\d.]+)\)">(.*?)<\/text>/gu,
			),
		].map((found) => ({
			x: Number(found[1]),
			y: Number(found[2]),
			lean: Number(found[3]),
			about: [Number(found[4]), Number(found[5])],
			words: found[6] ?? '',
		}));
	const PIXELS_PER_MM = 96 / 25.4;
	/** A length as the sheet writes it: to the thousandth of a pixel. */
	const written = (value: number): number => Math.round(value * 1000) / 1000;
	/** Words as an attribute's double quotes carry them. */
	const quoted = (text: string): string =>
		text.replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;').replace(/"/gu, '&quot;');
	/** The sheet's policy, up to where it ends or goes on. */
	const POLICY = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'';

	it('has no layer, no rule for one and no leave for a picture where there is no watermark', () => {
		const plain = exportSheet(documentOf(['Words.\n']), lookOf(), 'a4');
		expect(plain).toContain('<body><main><p class="top">Words.</p></main></body>');
		expect(plain).not.toContain('water');
		expect(plain).not.toContain('img');
		expect(stylesOf(plain)).not.toContain('position');
		expect(plain).toContain(`${POLICY}">`);
		// An empty watermark is none, however it is set.
		expect(marked('', { size: 40, color: '#ff0000', rotation: -60, density: 9 })).toBe(plain);
	});

	it('lays the watermark under the text, in whole words over the text’s own area of the paper', () => {
		const sheet = marked('Draft');
		const width = (210 - 2 * 25.4) * PIXELS_PER_MM;
		const height = (297 - 2 * 25.4) * PIXELS_PER_MM;
		expect([written(width), written(height)]).toEqual([601.701, 930.52]);
		// The layer comes first, so the text is drawn after it, and says nothing to a reader that reads aloud.
		// It holds one picture the size of the text's area, whose address is the drawing itself.
		expect(
			layerOf(sheet).startsWith(
				'<div class="water" aria-hidden="true"><img alt="" width="601.701" height="930.52" src="data:image/svg+xml,%3Csvg%20',
			),
		).toBe(true);
		expect(sheet).toContain('"></div><main><p class="top">Words.</p></main></body></html>');
		// The drawing says its size and its frame, the document's language and the look's face, and how
		// a word stands: by its middle, across and down, in the ink its color and opacity mix to.
		const drawing = drawingOf(sheet);
		expect(
			drawing.startsWith(
				'<svg xmlns="http://www.w3.org/2000/svg" xml:lang="en-US" width="601.701" height="930.52" viewBox="0 0 601.701 930.52">' +
					`<g fill="#d9d9d9" font-family="${quoted(lookOf().fontFamily)}" font-size="16" ` +
					'text-anchor="middle" dominant-baseline="central"><text x="',
			),
		).toBe(true);
		expect(drawing.endsWith('</text></g></svg>')).toBe(true);
		const tiles = tilesOf(sheet);
		// As many as the area holds whole, each where the grid of a page stands it.
		const laid = watermarkPageTiles(markWidth('Draft') * 16, styled(), width, height);
		expect(tiles.length).toBeGreaterThan(8);
		expect(tiles.map((tile) => [tile.x, tile.y])).toEqual(laid.map((tile) => [written(tile.x), written(tile.y)]));
		expect(tiles.every((tile) => tile.words === 'Draft')).toBe(true);
		expect(tiles.every((tile) => tile.x > 0 && tile.x < width && tile.y > 0 && tile.y < height)).toBe(true);
		// Each is turned about its own middle, so it stays where the grid stood it.
		expect(tiles.every((tile) => tile.lean === -30 && tile.about[0] === tile.x && tile.about[1] === tile.y)).toBe(true);
		const styles = stylesOf(sheet);
		// The layer stays put, so every page draws it, and the text is raised over it.
		expect(styles).toContain('.water{position:fixed;top:0;right:0;bottom:0;left:0;overflow:hidden}.water img{display:block}');
		expect(styles.endsWith('main{position:relative}')).toBe(true);
		// The text keeps its own rules beside the layer's.
		expect(styles).toContain('main{overflow-y:clip}');
		// The sheet's policy gives leave for a picture that is its own address, and for nothing else.
		expect(sheet).toContain(`${POLICY}; img-src data:">`);
	});

	it('turns the words inside the picture, and turns nothing of the page', () => {
		// The print draws the layer again on every page. A turned box of the page a word made a long
		// manuscript take minutes and then come to no file, and a drawing set in the page itself was
		// drawn on the first page only. So the page holds one picture, and no drawing or box of its own.
		for (const over of [{}, { rotation: 0 }, { rotation: -60, density: 15 }]) {
			const sheet = marked('Draft', over);
			expect(sheet.match(/<img /gu)).toHaveLength(1);
			expect(sheet).not.toContain('<svg');
			expect(layerOf(sheet)).not.toContain('<span');
			expect(layerOf(sheet)).not.toContain('style=');
			expect(stylesOf(sheet)).not.toContain('transform');
			expect(stylesOf(sheet)).not.toContain('rotate');
			expect(drawingOf(sheet).match(/<svg /gu)).toHaveLength(1);
		}
	});

	it('tells the picture the look’s face and the document’s language, as a document of its own needs', () => {
		const look = { ...lookOf(), fontFamily: '"A&B <C>", serif' };
		const drawn = (document: ExportDocument): string => drawingOf(exportSheet(document, look, 'a4', 'Draft', styled()));
		expect(drawn(documentOf(['x\n']))).toContain(' font-family="&quot;A&amp;B &lt;C&gt;&quot;, serif" ');
		expect(drawn(documentOf(['x\n'], { language: 'zh-CN', script: 'cjk' }))).toContain(
			'<svg xmlns="http://www.w3.org/2000/svg" xml:lang="zh-CN" width="',
		);
		expect(drawn(documentOf(['x\n'], { language: null, script: 'kana' }))).toContain(' xml:lang="ja-JP" ');
		// Where nothing says the language, the picture names none.
		expect(drawn(documentOf(['x\n'], { language: null }))).toContain('<svg xmlns="http://www.w3.org/2000/svg" width="');
	});

	it('sets the words as the style says: their size, their ink, and their lean the right way about', () => {
		const drawn = (over: Partial<WatermarkStyle>): string => drawingOf(marked('Draft', over));
		expect(drawn({ size: 40 })).toContain(' font-size="40" ');
		expect(drawn({ color: '#ff0000', opacity: 50 })).toContain(`<g fill="${watermarkInk(styled({ color: '#ff0000', opacity: 50 }))}" `);
		expect(drawn({ color: '#ff0000', opacity: 50 })).toContain('<g fill="#ff8080" ');
		expect(drawn({ opacity: 100 })).toContain('<g fill="#000000" ');
		// A page turns clockwise for an angle above nought, and a watermark rises to the right for one.
		const leans = (rotation: number): number[] => [...new Set(tilesOf(marked('Draft', { rotation })).map((tile) => tile.lean))];
		expect(leans(30)).toEqual([-30]);
		expect(leans(-45)).toEqual([45]);
		expect(leans(90)).toEqual([-90]);
		expect(leans(0)).toEqual([0]);
		expect(drawn({ rotation: 0 })).toContain(' transform="rotate(0 ');
	});

	it('lays more words the closer they are set and fewer the larger, on the paper the sheet is cut for', () => {
		const count = (over: Partial<WatermarkStyle>, paper: Parameters<typeof exportSheet>[2] = 'a4'): number =>
			tilesOf(marked('Draft', over, paper)).length;
		expect(count({ density: 15 })).toBeGreaterThan(count({ density: 10 }));
		expect(count({ density: 10 })).toBeGreaterThan(count({ density: 5 }));
		expect(count({ density: 5 })).toBeGreaterThan(count({ density: 1 }));
		expect(count({ size: 48 })).toBeLessThan(count({ size: 16 }));
		expect(count({}, 'a5')).toBeLessThan(count({}, 'a4'));
		// Never none: words too large for two across still stand once in every row.
		expect(count({ size: 96, density: 1 }, 'a5')).toBeGreaterThan(0);
		// A smaller paper's words stand inside its own smaller area, and its picture is that area's size.
		const width = (148 - 2 * 20) * PIXELS_PER_MM;
		const height = (210 - 2 * 20) * PIXELS_PER_MM;
		const small = marked('Draft', {}, 'a5');
		expect(tilesOf(small).every((tile) => tile.x < width && tile.y < height)).toBe(true);
		const size = `width="${String(written(width))}" height="${String(written(height))}"`;
		expect(layerOf(small)).toContain(`<img alt="" ${size} src="`);
		expect(drawingOf(small)).toContain(` ${size} viewBox="0 0 ${String(written(width))} ${String(written(height))}">`);
		// Longer words take more room, so fewer of them are laid.
		expect(tilesOf(marked('Draft copy, do not share')).length).toBeLessThan(count({}));
	});

	it('says the words as markup carries them, and still can run or load nothing', () => {
		const sheet = marked('A & <B></text></svg><script>x</script> "q\' 100%');
		const words = tilesOf(sheet).map((tile) => tile.words);
		expect(new Set(words)).toEqual(
			new Set(['A &amp; &lt;B&gt;&lt;/text&gt;&lt;/svg&gt;&lt;script&gt;x&lt;/script&gt; "q\' 100%']),
		);
		// The one drawing still ends where the sheet ends it, and each word where the drawing ends it.
		expect(drawingOf(sheet).match(/<\/svg>/gu)).toHaveLength(1);
		expect(drawingOf(sheet).match(/<\/text>/gu)).toHaveLength(words.length);
		// The page holds its one picture and nothing else that could run or load.
		expect(sheet.match(/<img /gu)).toHaveLength(1);
		for (const never of ['<script', '<link', '<iframe', 'url(', '@import', 'http:', 'https:', 'javascript:']) {
			expect(sheet.toLowerCase(), never).not.toContain(never);
		}
		// Nor could the drawing: it names its own kind of markup, and nothing outside itself.
		const drawing = drawingOf(sheet).toLowerCase();
		expect(drawing.match(/https?:/gu)).toEqual(['http:']);
		expect(drawing).toContain('<svg xmlns="http://www.w3.org/2000/svg" ');
		for (const never of ['<script', '<image', '<use', '<foreignobject', '<style', 'href', 'url(', '@import', 'javascript:']) {
			expect(drawing, never).not.toContain(never);
		}
		// Words of another writing are said as they are.
		expect(tilesOf(marked('初稿 · 请勿外传'))[0]?.words).toBe('初稿 · 请勿外传');
	});

	it('leaves out of the words what no markup can carry, so the picture can still be read', () => {
		// One such letter would leave the print a picture it cannot read, and half of a pair alone has no address.
		const sheet = marked('Dra\u0001ft\uD800 \uFFFE1');
		expect(new Set(tilesOf(sheet).map((tile) => tile.words))).toEqual(new Set(['Draft 1']));
	});
});

describe('the foot of a printed page', () => {
	const styleOf = (footer: string | null): string => /^<div style="([^"]*)">/u.exec(footer ?? '')?.[1] ?? '';
	const NAME = '<span style="flex:1 1 auto;min-width:0;text-align:start;overflow-wrap:anywhere">';
	const NUMBER =
		'<span style="flex:0 0 auto;margin-inline-start:auto"><span class="pageNumber"></span>/<span class="totalPages"></span></span>';
	const numbered = { author: 'A. Writer', pageNumbers: true };
	const named = { author: 'A. Writer', pageNumbers: false };

	it('is none where the author is not named and the pages are not numbered', () => {
		expect(exportSheetFooter({ author: '', pageNumbers: false }, lookOf(), 'a4')).toBeNull();
	});

	it('is one line in the middle of the bottom margin, smaller and paler than the text, in the text’s own face', () => {
		const footer = exportSheetFooter(numbered, lookOf(), 'a4');
		const style = styleOf(footer);
		// As wide as the text: the paper's margin on either side of it. The room under it brings its
		// middle to the middle of the margin, above where the print stands a footer's foot.
		const margin = 25.4 * (96 / 25.4);
		expect(margin).toBeCloseTo(96, 9);
		const under = margin / 2 - 20.5 - Math.round(16 * 0.8 * 1.4) / 2;
		expect(style).toContain(`box-sizing:border-box;width:100%;margin:0;padding:0 96px ${String(under)}px;`);
		// The two ends of one line, on one baseline, never closer than two of the line's own ems.
		expect(style).toContain('display:flex;align-items:baseline;column-gap:25.6px;');
		expect(style).toContain('font-family:sans-serif;font-size:12.8px;line-height:18px;');
		expect(style).toContain(`font-weight:400;font-style:normal;color:${AUTHOR_INK};`);
		expect(AUTHOR_INK).toBe('#888888');
		// A print darkens pale words unless it is asked to print them as set.
		expect(style.endsWith('-webkit-print-color-adjust:exact;print-color-adjust:exact')).toBe(true);
	});

	it('stands the author at the line’s left, and at its right the page’s number over the count of the pages', () => {
		const footer = exportSheetFooter(numbered, lookOf(), 'a4') ?? '';
		// The name first, taking the room there is, then which page of how many, as in 3/12. The
		// print writes each of the two into its own element, and the bar between them is the sheet's.
		expect(footer.endsWith(`">${NAME}A. Writer</span>${NUMBER}</div>`)).toBe(true);
		expect(footer.match(/<span/gu)).toHaveLength(4);
		expect(footer.match(/class="pageNumber"/gu)).toHaveLength(1);
		expect(footer.match(/class="totalPages"/gu)).toHaveLength(1);
		expect(footer).toContain(`<span class="pageNumber"></span>${PAGE_NUMBER_BAR}<span class="totalPages"></span>`);
		expect(PAGE_NUMBER_BAR).toBe('/');
		// Nothing else the print would fill in.
		for (const never of ['class="date"', 'class="title"', 'class="url"']) expect(footer).not.toContain(never);
	});

	it('keeps the author at the left where the pages are not numbered, and the number at the right where no author is named', () => {
		const alone = exportSheetFooter(named, lookOf(), 'a4') ?? '';
		expect(alone.endsWith(`">${NAME}A. Writer</span></div>`)).toBe(true);
		expect(alone).not.toContain('pageNumber');
		const bare = exportSheetFooter({ author: '', pageNumbers: true }, lookOf(), 'a4') ?? '';
		// Pushed to the line's end by its own margin, with nothing before it.
		expect(bare.endsWith(`">${NUMBER}</div>`)).toBe(true);
		expect(bare.match(/<span/gu)).toHaveLength(3);
		// The line itself is set alike, whichever of the two it holds.
		expect(styleOf(alone)).toBe(styleOf(bare));
		expect(styleOf(alone)).toBe(styleOf(exportSheetFooter(numbered, lookOf(), 'a4')));
	});

	it('follows the text’s size and the paper’s margin', () => {
		const large = styleOf(exportSheetFooter(numbered, lookOf({ fontSize: 20 }), 'a4'));
		expect(large).toContain('column-gap:32px;');
		expect(large).toContain('font-size:16px;line-height:22px;');
		// A narrower margin leaves less room under the line, and never less than none.
		const narrow = styleOf(exportSheetFooter(numbered, lookOf(), 'a5'));
		const margin = 20 * (96 / 25.4);
		expect(narrow).toContain(`padding:0 ${String(Math.round(margin * 1000) / 1000)}px `);
		const under = Number(/padding:0 [\d.]+px ([\d.]+)px;/u.exec(narrow)?.[1]);
		expect(under).toBeCloseTo(margin / 2 - 20.5 - 9, 3);
		expect(under).toBeGreaterThanOrEqual(0);
		const huge = styleOf(exportSheetFooter(numbered, lookOf({ fontSize: 64 }), 'a5'));
		expect(huge).toContain('px 0px;');
	});

	it('says the name and the face as an attribute and markup carry them', () => {
		const look = { ...lookOf(), fontFamily: '"Songti SC",\nserif' };
		const footer = exportSheetFooter({ author: 'A & <B> "c"', pageNumbers: false }, look, 'a4') ?? '';
		expect(footer.endsWith(`">${NAME}A &amp; &lt;B&gt; "c"</span></div>`)).toBe(true);
		// The face's own quotes cannot close the attribute, and its line break is a space.
		expect(footer).toContain('font-family:&quot;Songti SC&quot;, serif;');
		expect(footer.match(/<div/gu)).toHaveLength(1);
		// The line's own attribute, the name's, and the two quotes of the name itself.
		expect(footer.match(/"/gu)).toHaveLength(6);
	});
});
