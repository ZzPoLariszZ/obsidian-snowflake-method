import { describe, expect, it } from 'vitest';

import {
	exportBlocks,
	exportFileName,
	exportLineText,
	exportProse,
	isExportFormat,
	isExportLayout,
	isExportSeparator,
	isPagedExportFormat,
	isPlainExportFormat,
	layoutFor,
	separatorFor,
	joinChapters,
	type ExportProseOptions,
} from '../../src/domain';

const cjk: ExportProseOptions = { indent: true, paragraphSpacing: true, script: 'cjk' };
const latin: ExportProseOptions = { indent: true, paragraphSpacing: true, script: 'latin' };

describe('export prose', () => {
	it('keeps a heading as its words, never indented, and indents the paragraphs', () => {
		const body = '# 第一章 相遇\n\n第一段。\n\n第二段。\n';
		expect(exportProse(body, [], cjk)).toBe('第一章 相遇\n\n　　第一段。\n\n　　第二段。\n');
		const setext = 'Her winter\n----------\n\nOne two.\n';
		expect(exportProse(setext, [], latin)).toBe('Her winter\n\n  One two.\n');
	});

	it('leaves an indent the author typed and strips every indent when asked', () => {
		const body = '　　已缩进。\n\n未缩进。\n';
		expect(exportProse(body, [], cjk)).toBe('　　已缩进。\n\n　　未缩进。\n');
		expect(exportProse(body, [], { ...cjk, indent: false })).toBe('已缩进。\n\n未缩进。\n');
	});

	it('drops the blank lines between paragraphs when asked, and keeps every one otherwise', () => {
		const body = '第一段。\n\n\n\n第二段。\n';
		expect(exportProse(body, [], cjk)).toBe('　　第一段。\n\n\n\n　　第二段。\n');
		expect(exportProse(body, [], { ...cjk, paragraphSpacing: false })).toBe(
			'　　第一段。\n　　第二段。\n',
		);
		// A heading under the tight rule stands on its own line still.
		expect(
			exportProse('# Title\n\nOne.\n\nTwo.\n', [], {
				...latin,
				paragraphSpacing: false,
			}),
		).toBe('Title\n  One.\n  Two.\n');
	});

	it('reads every line of words as a paragraph, as the stream does, and keeps the indents the author typed', () => {
		// Tight spacing: one paragraph per line, no blank line between them.
		const tight = '　　第一段。\n　　第二段。\n第三段。\n';
		expect(exportProse(tight, [], { ...cjk, paragraphSpacing: false })).toBe(
			'　　第一段。\n　　第二段。\n　　第三段。\n',
		);
		expect(exportProse(tight, [], { ...cjk, indent: false, paragraphSpacing: false })).toBe(
			'第一段。\n第二段。\n第三段。\n',
		);
		// A comment between two lines hides nothing about the line after it.
		expect(exportProse('A.\n%%\nnote\n%%\nB.\n', [], latin)).toBe('  A.\n  B.\n');
		// An indent typed in spaces keeps its width rather than collapsing.
		expect(exportProse('  Once upon a time.\n   Three deep.\n', [], latin)).toBe(
			'  Once upon a time.\n   Three deep.\n',
		);
	});

	it('spells every entity the page spells, and none it does not know', () => {
		expect(exportProse('5 &times; 3 &reg; &laquo;q&raquo;\n', [], { ...latin, indent: false })).toBe(
			'5 × 3 ® «q»\n',
		);
		// A name off the prototype is no entity: a space, as any unknown one.
		expect(exportProse('a &constructor; b &toString; c\n', [], { ...latin, indent: false })).toBe(
			'a b c\n',
		);
	});

	it('draws a hard break as the line it is, its continuation unindented', () => {
		expect(exportProse('line one\\\nline two\n', [], latin)).toBe(
			'  line one\nline two\n',
		);
	});

	it('spells an entity, shows a link by its text, and hides what the page hides', () => {
		const body =
			'see [[Character/Alice|Alice]] %% hidden %% and Tom &amp; Jerry now ^ab12\n\n```js\ncode\n```\n\n![[Embed]]\n\nEnd.\n';
		expect(exportProse(body, [], { ...latin, indent: false })).toBe(
			'see Alice and Tom & Jerry now\n\nEnd.\n',
		);
	});

	it('drops emphasis, list and quote marks but keeps their words', () => {
		const body = '**Bold** and _lean_\n\n- first\n- second\n\n> quoted line\n';
		expect(exportProse(body, [], { ...latin, indent: false })).toBe(
			'Bold and lean\n\nfirst\nsecond\n\nquoted line\n',
		);
	});

	it('reads Windows line ends and trailing whitespace the same', () => {
		expect(exportProse('a  \r\n\r\nb\t\r\n', [], { ...latin, indent: false })).toBe(
			'a\n\nb\n',
		);
	});

	it('leaves out what the caller excluded, and answers nothing for no writing', () => {
		expect(exportProse('PLUGIN one two\n', [{ from: 0, to: 7 }], { ...latin, indent: false })).toBe(
			'one two\n',
		);
		expect(exportProse('', [], cjk)).toBe('');
		expect(exportProse('\n\n   \n', [], cjk)).toBe('');
	});

	it('never begins a file with a blank line', () => {
		expect(exportProse('\n\n# Title\n\nOne.\n', [], { ...latin, indent: false })).toBe(
			'Title\n\nOne.\n',
		);
	});
});

describe('export blocks', () => {
	/** Each block as its kind and its lines' words, which is most of what a test asks. */
	const outline = (body: string): string[] =>
		exportBlocks(body, []).map(
			(block) =>
				`${block.kind === 'heading' ? `h${String(block.level)}` : 'p'}: ${block.lines
					.map(exportLineText)
					.join(' / ')}`,
		);

	it('parts a note into its headings, each with its level, and its paragraphs', () => {
		const body = '# 第一章\n\n第一段。\n\n## 雪夜\n\n第二段。\n\nHer winter\n----------\n\nEnd.\n';
		expect(outline(body)).toEqual([
			'h1: 第一章',
			'p: 第一段。',
			'h2: 雪夜',
			'p: 第二段。',
			'h2: Her winter',
			'p: End.',
		]);
	});

	it('keeps the lines of one paragraph together, and says which a hard break began', () => {
		const [block, next] = exportBlocks('line one\nline two\\\nline three\n\nAnother.\n', []);
		expect(block?.lines.map(exportLineText)).toEqual(['line one', 'line two', 'line three']);
		// The second line is the author's own, on a line of its own; the
		// third is the one the backslash runs into.
		expect(block?.lines.map((line) => line.broken)).toEqual([false, false, true]);
		expect(next?.lines.map(exportLineText)).toEqual(['Another.']);
	});

	it('counts the blank lines above a block, the widest run of them, and none above the first', () => {
		const body = '\n\nOne.\n\n\n\nTwo.\n\n```js\ncode\n```\n\nThree.\nFour.\n';
		expect(exportBlocks(body, []).map((block) => block.gap)).toEqual([0, 3, 1]);
		// A line set under another stands in the same paragraph, with no gap.
		expect(outline(body)).toEqual(['p: One.', 'p: Two.', 'p: Three. / Four.']);
	});

	it('says which words stand bold and which lean, the marks gone', () => {
		const [block] = exportBlocks('Plain **bold** and *lean* and ***both*** end.\n', []);
		expect(block?.lines[0]?.runs).toEqual([
			{ text: 'Plain ' },
			{ text: 'bold', bold: true },
			{ text: ' and ' },
			{ text: 'lean', italic: true },
			{ text: ' and ' },
			{ text: 'both', bold: true, italic: true },
			{ text: ' end.' },
		]);
	});

	it('keeps the whole of a bold stretch bold where another stands inside it', () => {
		// Bold nests, and its ranges then hold one another. A later bold in
		// the note is what sent a search by halves past the outer one.
		const [block] = exportBlocks('**a __b__ c** and later **d**\n', []);
		expect(block?.lines[0]?.runs).toEqual([
			{ text: 'a b c', bold: true },
			{ text: ' and later ' },
			{ text: 'd', bold: true },
		]);
		const [leaning] = exportBlocks('***a __b__ c*** and later **d**\n', []);
		expect(leaning?.lines[0]?.runs).toEqual([
			{ text: 'a b c', bold: true, italic: true },
			{ text: ' and later ' },
			{ text: 'd', bold: true },
		]);
	});

	it('dresses a link by the emphasis around it, and leaves emphasis typed inside a link as typed', () => {
		const [around] = exportBlocks('See *[[Character/Alice|Alice]] here*.\n', []);
		expect(around?.lines[0]?.runs).toEqual([
			{ text: 'See ' },
			{ text: 'Alice here', italic: true },
			{ text: '.' },
		]);
		const [inside] = exportBlocks('See [[Alice|*Alice*]].\n', []);
		expect(inside?.lines[0]?.runs).toEqual([{ text: 'See *Alice*.' }]);
	});

	it('carries an emphasis over the line it runs on to', () => {
		const [block] = exportBlocks('He said *one\ntwo* and left.\n', []);
		expect(block?.lines.map((line) => line.runs)).toEqual([
			[{ text: 'He said ' }, { text: 'one', italic: true }],
			[{ text: 'two', italic: true }, { text: ' and left.' }],
		]);
	});

	it('closes up the spaces a seam between two dresses would double', () => {
		const [block] = exportBlocks('one **two **  three\n', []);
		expect(block?.lines.map(exportLineText)).toEqual(['one **two ** three']);
		const [seam] = exportBlocks('one  *two* \t three  \n', []);
		expect(seam?.lines[0]?.runs).toEqual([
			{ text: 'one ' },
			{ text: 'two', italic: true },
			{ text: ' three' },
		]);
	});

	it('keeps the indent the author typed apart from the words', () => {
		const [typed, bare] = exportBlocks('　　已缩进。\n\n未缩进。\n', []);
		expect(typed?.lines[0]?.lead).toBe('　　');
		expect(typed?.lines[0]?.runs).toEqual([{ text: '已缩进。' }]);
		expect(bare?.lines[0]?.lead).toBe('');
	});

	it('reads a list and a quote as paragraphs of their words', () => {
		expect(outline('- first\n- second\n\n> quoted line\n> and more\n')).toEqual([
			'p: first',
			'p: second',
			'p: quoted line / and more',
		]);
	});

	it('leaves out what the caller excluded and what the page hides', () => {
		expect(outline('PLUGIN one two\n\n%% hidden %%\n\n![[Embed]]\n')).toEqual([
			'p: PLUGIN one two',
		]);
		expect(
			exportBlocks('PLUGIN one two\n', [{ from: 0, to: 7 }]).map((block) =>
				block.lines.map(exportLineText),
			),
		).toEqual([['one two']]);
		expect(exportBlocks('', [])).toEqual([]);
		expect(exportBlocks('\n\n   \n', [])).toEqual([]);
	});

	it('says of every note what the plain text says, line for line', () => {
		const body =
			'# Title\n\n　　一段。\nsecond line\\\nthird\n\n\n- item **bold**\n\n> quote *lean*\n\nEnd &amp; done.\n';
		const lines = exportBlocks(body, []).flatMap((block) => block.lines.map(exportLineText));
		expect(lines.join('\n') + '\n').toBe(
			exportProse(body, [], { indent: false, paragraphSpacing: false, script: 'latin' }),
		);
	});
});

describe('joining notes into one file', () => {
	it('stands the chosen separator between notes with a blank line on either side', () => {
		expect(joinChapters(['A\n', 'B\n'], 'blank')).toBe('A\n\nB\n');
		expect(joinChapters(['A\n', 'B\n'], 'rule')).toBe('A\n\n----------\n\nB\n');
		expect(joinChapters(['A\n', 'B\n'], 'asterisks')).toBe('A\n\n* * *\n\nB\n');
	});

	it('passes over a note with nothing in it', () => {
		expect(joinChapters(['A\n', '', 'B\n'], 'rule')).toBe('A\n\n----------\n\nB\n');
		expect(joinChapters(['A\n'], 'rule')).toBe('A\n');
		expect(joinChapters([], 'blank')).toBe('');
	});
});

describe('naming the files', () => {
	it('puts the note in reading order ahead of its name, padded to the manuscript', () => {
		expect(exportFileName(0, 12, '第一章', 'md')).toBe('0001 第一章.md');
		expect(exportFileName(9, 1500, 'x', 'txt')).toBe('0010 x.txt');
		expect(exportFileName(9, 12000, 'x', 'txt')).toBe('00010 x.txt');
	});

	it('knows its options', () => {
		expect(isExportFormat('md')).toBe(true);
		expect(isExportFormat('docx')).toBe(true);
		expect(isExportFormat('pdf')).toBe(true);
		expect(isExportFormat('png')).toBe(true);
		expect(isExportFormat('rtf')).toBe(false);
		expect(isExportFormat(undefined)).toBe(false);
		expect(isExportLayout('folder')).toBe(true);
		expect(isExportLayout('zip')).toBe(false);
		expect(isExportSeparator('asterisks')).toBe(true);
		expect(isExportSeparator('page')).toBe(true);
		expect(isExportSeparator('title')).toBe(false);
	});

	it('tells the formats that are words alone from the dressed ones', () => {
		expect(isPlainExportFormat('txt')).toBe(true);
		expect(isPlainExportFormat('md')).toBe(true);
		expect(isPlainExportFormat('docx')).toBe(false);
		expect(isPlainExportFormat('pdf')).toBe(false);
		// The formats set on paper are the ones with a paper size and pages to begin.
		expect(isPagedExportFormat('docx')).toBe(true);
		expect(isPagedExportFormat('pdf')).toBe(true);
		expect(isPagedExportFormat('txt')).toBe(false);
		expect(isPagedExportFormat('md')).toBe(false);
		// A picture is dressed, and has no paper.
		expect(isPlainExportFormat('png')).toBe(false);
		expect(isPagedExportFormat('png')).toBe(false);
	});

	it('keeps a new page only beside a format that has pages', () => {
		expect(separatorFor('docx', 'page')).toBe('page');
		expect(separatorFor('pdf', 'page')).toBe('page');
		expect(separatorFor('txt', 'page')).toBe('blank');
		expect(separatorFor('md', 'page')).toBe('blank');
		expect(separatorFor('png', 'page')).toBe('blank');
		expect(separatorFor('txt', 'rule')).toBe('rule');
		expect(separatorFor('docx', 'asterisks')).toBe('asterisks');
		// Plain text asked for a new page all the same sets the blank line.
		expect(joinChapters(['One\n', 'Two\n'], 'page')).toBe(joinChapters(['One\n', 'Two\n'], 'blank'));
		expect(joinChapters(['One\n', 'Two\n'], 'page')).toBe('One\n\nTwo\n');
	});

	it('writes pictures a note at a time, whatever layout was chosen', () => {
		expect(layoutFor('png', 'single')).toBe('folder');
		expect(layoutFor('png', 'folder')).toBe('folder');
		for (const format of ['txt', 'md', 'docx', 'pdf'] as const) {
			expect(layoutFor(format, 'single')).toBe('single');
			expect(layoutFor(format, 'folder')).toBe('folder');
		}
	});
});
