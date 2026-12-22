import { describe, expect, it } from 'vitest';

import { applyReplacements } from '../../src/domain';
import { formattingTotal, oneClickFormatting, type FormattingTally } from '../../src/editor';

/** A note as its lines, joined the way a file joins them. */
const note = (...lines: string[]): string => lines.join('\n');
/** The note as one-click formatting leaves it. */
const formatted = (body: string): string => applyReplacements(body, oneClickFormatting(body).changes);
const tallyOf = (body: string): FormattingTally => oneClickFormatting(body).tally;
const WIDE = '\u3000';
const NO_BREAK = '\u00a0';

describe('single line breaks between lines of prose', () => {
	it('doubles the break between two lines of prose and leaves a paragraph break alone', () => {
		const body = note('First paragraph.', 'Second paragraph.', '', 'Third paragraph.', 'Fourth paragraph.');
		expect(formatted(body)).toBe(
			note('First paragraph.', '', 'Second paragraph.', '', 'Third paragraph.', '', 'Fourth paragraph.'),
		);
		// Each edit is where the one break stands: at the end of the line above.
		expect(oneClickFormatting(body).changes).toEqual([
			{ from: body.indexOf('\nSecond'), to: body.indexOf('\nSecond') + 1, insert: '\n\n' },
			{ from: body.indexOf('\nFourth'), to: body.indexOf('\nFourth') + 1, insert: '\n\n' },
		]);
		expect(tallyOf(body)).toEqual({ lineBreaks: 2, blankLines: 0, spaces: 0 });
	});

	it('finds nothing in a note already written a paragraph to a blank line, an empty one, or one line', () => {
		for (const body of [note('One.', '', 'Two.', '', 'Three.'), '', 'Only one line.', 'Only one line.\n']) {
			expect(oneClickFormatting(body).changes).toEqual([]);
			expect(formattingTotal(tallyOf(body))).toBe(0);
		}
	});

	it('reads text with no spaces between words as it reads any other, and keeps a typed indent', () => {
		const body = note('# 第一章', '', '钟楼上的雪落了一夜。', '守钟人数着台阶往上走。', `${WIDE}${WIDE}他没有回头。`);
		expect(formatted(body)).toBe(
			note('# 第一章', '', '钟楼上的雪落了一夜。', '', '守钟人数着台阶往上走。', '', `${WIDE}${WIDE}他没有回头。`),
		);
		expect(tallyOf(body)).toEqual({ lineBreaks: 2, blankLines: 0, spaces: 0 });
	});

	it('keeps a break the author wrote inside a paragraph: a backslash or a tag', () => {
		const body = note('A line of verse\\', 'and the next<br>', 'and the last.', 'Prose again.');
		expect(formatted(body)).toBe(
			note('A line of verse\\', 'and the next<br>', 'and the last.', '', 'Prose again.'),
		);
		expect(tallyOf(body)).toEqual({ lineBreaks: 1, blankLines: 0, spaces: 0 });
	});

	it('takes two spaces at a line’s end for spare ones, and doubles the break under them', () => {
		// Markdown reads them as a break inside the paragraph. Nobody can see
		// them, and a pasted text has them by accident.
		const body = note('The snow fell all night.  ', 'The keeper counted the steps.   ', 'He did not look back.');
		expect(formatted(body)).toBe(
			note('The snow fell all night.', '', 'The keeper counted the steps.', '', 'He did not look back.'),
		);
		expect(tallyOf(body)).toEqual({ lineBreaks: 2, blankLines: 0, spaces: 2 });
	});

	it('still reads a backslash or a tag as the break where spaces were left after it, and keeps them', () => {
		// The line runs on into the next, so it is the middle of its
		// paragraph, where nothing is looked at.
		for (const body of [
			note('A line of verse\\  ', 'and the next.'),
			note('A line of verse<br> ', 'and the next.'),
		]) {
			expect(formatted(body)).toBe(body);
			expect(oneClickFormatting(body).changes).toEqual([]);
		}
	});

	it('keeps the spaces a line ends in wherever the break under it stays single', () => {
		const titled = note('Chapter one  ', '===========  ', 'It began at night.');
		expect(formatted(titled)).toBe(titled);
		const carried = note('A paragraph  ', '    carried on, indented.');
		expect(formatted(carried)).toBe(carried);
	});

	it('leaves a heading alone on both sides, whichever way it is written', () => {
		const hashed = note('# Chapter one', 'It began at night.', 'It went on.');
		expect(formatted(hashed)).toBe(note('# Chapter one', 'It began at night.', '', 'It went on.'));
		const underlined = note('Chapter one', '===========', 'It began at night.', 'It went on.');
		expect(formatted(underlined)).toBe(
			note('Chapter one', '===========', 'It began at night.', '', 'It went on.'),
		);
		const dashed = note('Chapter one', '-----------', 'It began at night.');
		expect(formatted(dashed)).toBe(dashed);
	});

	it('formats a note that opens with a scene break, which is no front matter in a note’s body', () => {
		// A chapter cut just above a break opens with the line of dashes.
		const opened = note('---', 'The second scene began.', 'It went on.');
		expect(formatted(opened)).toBe(note('---', 'The second scene began.', '', 'It went on.'));
		expect(tallyOf(opened)).toEqual({ lineBreaks: 1, blankLines: 0, spaces: 0 });
		// A line further down closes nothing, dashes or dots: the prose on
		// both sides of it is formatted.
		const twice = note('---', 'One.', 'Two. ', '', '---', 'Three.', 'Four.', '...', 'Five.');
		expect(formatted(twice)).toBe(
			note('---', 'One.', '', 'Two.', '', '---', 'Three.', '', 'Four.', '', '...', '', 'Five.'),
		);
		expect(tallyOf(twice)).toEqual({ lineBreaks: 4, blankLines: 0, spaces: 1 });
		// The break itself keeps its line, with the spaces after it.
		const spaced = note('---  ', 'Only one line.');
		expect(formatted(spaced)).toBe(spaced);
	});

	it('leaves every block that keeps its own lines as it is', () => {
		const blocks = [
			note('- one', '- two', '  still two', 'lazily two'),
			note('1. one', '2. two'),
			note('> quoted', '> again', 'lazily quoted'),
			note('```', 'code', 'more code', '```'),
			note('$$', 'x = 1', 'y = 2', '$$'),
			note('%%', 'a comment', 'of two lines', '%%'),
			note('<div>', 'raw', 'markup', '</div>'),
			note('| a | b |', '| - | - |', '| 1 | 2 |'),
			note('[^1]: a note', '[ref]: https://example.test'),
		];
		for (const block of blocks) expect(formatted(block)).toBe(block);
		// And the prose on either side of one is formatted as ever.
		const mixed = note('Before.', 'Still before.', '', '- one', '- two', '', 'After.', 'Still after.');
		expect(formatted(mixed)).toBe(
			note('Before.', '', 'Still before.', '', '- one', '- two', '', 'After.', '', 'Still after.'),
		);
	});

	it('leaves a table written without its outer bars whole, and formats the prose around it', () => {
		const body = note('Before.', 'Still before.', '', 'Name  | Age  ', '--- | ---', 'Ann   | 30', 'Bo    | 41  ', '', 'After.', 'Still after.');
		expect(formatted(body)).toBe(
			note('Before.', '', 'Still before.', '', 'Name  | Age  ', '--- | ---', 'Ann   | 30', 'Bo    | 41  ', '', 'After.', '', 'Still after.'),
		);
	});

	it('leaves a break above an indented line, which a blank line would turn into code', () => {
		const body = note('A paragraph', '    carried on, indented.', 'And a new line.', '\tTabbed.');
		expect(formatted(body)).toBe(note('A paragraph', '    carried on, indented.', '', 'And a new line.', '\tTabbed.'));
	});

	it('doubles a Windows line ending in kind', () => {
		const body = 'First.\r\nSecond.\r\n\r\nThird.\r\nFourth.';
		expect(formatted(body)).toBe('First.\r\n\r\nSecond.\r\n\r\nThird.\r\n\r\nFourth.');
	});
});

describe('blank lines in a row', () => {
	it('brings them down to one, between any two blocks', () => {
		const body = note('One.', '', '', '', 'Two.', '', '', '# Heading', '', '', '', '', '- item', '', '', 'Three.');
		expect(formatted(body)).toBe(note('One.', '', 'Two.', '', '# Heading', '', '- item', '', 'Three.'));
		expect(tallyOf(body)).toEqual({ lineBreaks: 0, blankLines: 7, spaces: 0 });
	});

	it('takes the spaces a blank line holds with the line, and empties one that stands alone', () => {
		const row = note('One.', '  ', `${WIDE}${WIDE}`, '\t', 'Two.');
		expect(formatted(row)).toBe(note('One.', '', 'Two.'));
		expect(tallyOf(row)).toEqual({ lineBreaks: 0, blankLines: 2, spaces: 0 });
		const alone = note('One.', `  ${WIDE}`, 'Two.');
		expect(formatted(alone)).toBe(note('One.', '', 'Two.'));
		expect(tallyOf(alone)).toEqual({ lineBreaks: 0, blankLines: 0, spaces: 1 });
	});

	it('keeps one at the head of a note and one at its foot, and the break the file ends in', () => {
		expect(formatted('\n\n\nOne.\n')).toBe('\nOne.\n');
		expect(formatted('One.\n\n\n\n')).toBe('One.\n\n');
		expect(formatted('One.\n\n')).toBe('One.\n\n');
		expect(formatted('One.\n')).toBe('One.\n');
		expect(formatted('One.\n\n  ')).toBe('One.\n');
		expect(formatted('\n\n\n')).toBe('\n');
	});

	it('leaves the blank lines a block holds as its own', () => {
		const blocks = [
			note('```', 'code', '', '', 'more code', '```'),
			note('- one', '', '', '- two'),
			note('%%', 'a comment', '', '', 'of two parts', '%%'),
			note('$$', 'x = 1', '', '', 'y = 2', '$$'),
		];
		for (const block of blocks) expect(formatted(block)).toBe(block);
	});

	it('leaves a line that holds a space set on purpose, and counts no row across it', () => {
		const body = note('One.', '', NO_BREAK, '', 'Two.');
		expect(formatted(body)).toBe(body);
		expect(formattingTotal(tallyOf(body))).toBe(0);
	});

	it('takes a Windows file’s blank lines out in kind', () => {
		expect(formatted('One.\r\n\r\n\r\n  \r\nTwo.\r\n')).toBe('One.\r\n\r\nTwo.\r\n');
	});
});

describe('spare spaces between two paragraphs', () => {
	it('takes off the spaces a paragraph ends in', () => {
		const body = note('One. ', '', `Two.${WIDE}`, '', 'Three.\t ', '', 'Four.   ');
		expect(formatted(body)).toBe(note('One.', '', 'Two.', '', 'Three.', '', 'Four.'));
		expect(tallyOf(body)).toEqual({ lineBreaks: 0, blankLines: 0, spaces: 4 });
	});

	it('takes them off above a line of prose too, however many, with the break doubled', () => {
		const body = note('One. ', 'Two.  ', 'Three.', `Four.${WIDE}${WIDE}`, 'Five.  ');
		expect(formatted(body)).toBe(note('One.', '', 'Two.', '', 'Three.', '', 'Four.', '', 'Five.'));
		expect(tallyOf(body)).toEqual({ lineBreaks: 4, blankLines: 0, spaces: 4 });
	});

	it('keeps every space inside a paragraph, a row of them between two words as well', () => {
		const body = note(
			'One  two   three.',
			'',
			`他说：${WIDE}${WIDE}“你好。”`,
			'',
			`Mixed ${WIDE}\t row.`,
			'',
			'A\t\ttab.',
			'',
			'Run `npm  run  build` and see [[My  note|the  note]].',
		);
		expect(formatted(body)).toBe(body);
		expect(oneClickFormatting(body).changes).toEqual([]);
		// The end of the paragraph is not inside it.
		expect(formatted('One  two.  ')).toBe('One  two.');
		expect(tallyOf('One  two.  ')).toEqual({ lineBreaks: 0, blankLines: 0, spaces: 1 });
	});

	it('keeps the spaces a line opens with, which are the author’s indent', () => {
		const body = note(`${WIDE}${WIDE}第一段。`, '', '  Two spaces in.', '', `${WIDE}${WIDE}${WIDE}${WIDE}——署名`);
		expect(formatted(body)).toBe(body);
		expect(oneClickFormatting(body).changes).toEqual([]);
	});

	it('keeps a space set on purpose, alone or beside a typed one', () => {
		const body = note(`Qui${NO_BREAK}? Lui${NO_BREAK} !`, '', `Fin${NO_BREAK}`);
		expect(formatted(body)).toBe(note(`Qui${NO_BREAK}? Lui${NO_BREAK} !`, '', `Fin${NO_BREAK}`));
		expect(oneClickFormatting(body).changes).toEqual([]);
	});

	it('leaves the spaces of every block that is not prose', () => {
		const blocks = [
			note('# A  heading  '),
			note('- an  item  ', '  carried  on  '),
			note('> a  quote  '),
			note('```', 'a  =  1  ', '```'),
			note('| a  | b   |', '| -- | --- |', '| 1  | 2   |'),
			note('    indented  code  '),
			note('[ref]:  https://example.test  '),
			note('* * *  '),
		];
		for (const block of blocks) expect(formatted(block)).toBe(block);
	});
});

describe('one-click formatting as a whole', () => {
	const messy = [
		'# 第一章  ',
		'',
		'',
		`${WIDE}${WIDE}钟楼上的雪落了一夜。 `,
		`${WIDE}${WIDE}守钟人数着台阶${WIDE}${WIDE}往上走。 `,
		'  ',
		'',
		'He said:  "Wait."  ',
		'She did not.',
		'',
		'- a  list',
		'',
		'',
		'- of  two',
		'',
		'',
		'',
		'Last  line. ',
		'',
		'',
	].join('\n');

	it('makes all three kinds of change in one pass, and counts each', () => {
		expect(formatted(messy)).toBe(
			[
				'# 第一章  ',
				'',
				`${WIDE}${WIDE}钟楼上的雪落了一夜。`,
				'',
				`${WIDE}${WIDE}守钟人数着台阶${WIDE}${WIDE}往上走。`,
				'',
				'He said:  "Wait."',
				'',
				'She did not.',
				'',
				'- a  list',
				'',
				'',
				'- of  two',
				'',
				'Last  line.',
				'',
				'',
			].join('\n'),
		);
		expect(tallyOf(messy)).toEqual({ lineBreaks: 2, blankLines: 4, spaces: 4 });
	});

	it('hands its edits in order, none reaching into another', () => {
		const { changes } = oneClickFormatting(messy);
		let reached = 0;
		for (const change of changes) {
			expect(change.from).toBeGreaterThanOrEqual(reached);
			expect(change.to).toBeGreaterThanOrEqual(change.from);
			reached = change.to;
		}
		// Each is a change: none puts back the words it takes out.
		for (const change of changes) expect(change.insert).not.toBe(messy.slice(change.from, change.to));
	});

	it('changes nothing the second time', () => {
		const samples = [messy, note('One.', 'Two.', 'Three.', '', '- a', '- b', '', 'Four.', 'Five.'), 'A \r\n\r\n\r\nB  \r\nC\r\n'];
		for (const sample of samples) {
			const once = formatted(sample);
			expect(formatted(once)).toBe(once);
			expect(oneClickFormatting(once).changes).toEqual([]);
		}
	});

	it('leaves out every edit that reaches into a range it is told to skip', () => {
		const body = note('Mine.', 'Mine  too. ', '', '', 'Kept.', 'Kept  too. ', '', '', 'Mine again.');
		const from = body.indexOf('Kept.');
		const to = body.indexOf('Mine again.');
		expect(applyReplacements(body, oneClickFormatting(body, [{ from, to }]).changes)).toBe(
			note('Mine.', '', 'Mine  too.', '', 'Kept.', 'Kept  too. ', '', '', 'Mine again.'),
		);
		expect(oneClickFormatting(body, [{ from, to }]).tally).toEqual({ lineBreaks: 1, blankLines: 1, spaces: 1 });
	});
});
