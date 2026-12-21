import { describe, expect, it } from 'vitest';

import { applyReplacements } from '../../src/domain';
import { lineBreakReplacements, singleLineBreaks } from '../../src/editor';

/** A note as its lines, joined the way a file joins them. */
const note = (...lines: string[]): string => lines.join('\n');
/** The note with its single line breaks doubled. */
const converted = (body: string): string => applyReplacements(body, lineBreakReplacements(body));

describe('single line breaks between lines of prose', () => {
	it('doubles the break between two lines of prose and leaves a paragraph break alone', () => {
		const body = note('First paragraph.', 'Second paragraph.', '', 'Third paragraph.', 'Fourth paragraph.');
		expect(converted(body)).toBe(
			note('First paragraph.', '', 'Second paragraph.', '', 'Third paragraph.', '', 'Fourth paragraph.'),
		);
		// Each is where the one break stands: at the end of the line above.
		expect(singleLineBreaks(body)).toEqual([body.indexOf('\nSecond'), body.indexOf('\nFourth')]);
	});

	it('finds nothing in a note already written a paragraph to a blank line, an empty one, or one line', () => {
		expect(singleLineBreaks(note('One.', '', 'Two.', '', '', 'Three.'))).toEqual([]);
		expect(singleLineBreaks('')).toEqual([]);
		expect(singleLineBreaks('Only one line.')).toEqual([]);
		expect(lineBreakReplacements('Only one line.\n')).toEqual([]);
	});

	it('reads text with no spaces between words as it reads any other', () => {
		const body = note('# 第一章', '', '钟楼上的雪落了一夜。', '守钟人数着台阶往上走。', '　　他没有回头。');
		expect(converted(body)).toBe(
			note('# 第一章', '', '钟楼上的雪落了一夜。', '', '守钟人数着台阶往上走。', '', '　　他没有回头。'),
		);
	});

	it('keeps a break the author wrote inside a paragraph: a backslash, two spaces or a tag', () => {
		const body = note('A line of verse\\', 'and the next  ', 'and a third<br>', 'and the last.', 'Prose again.');
		expect(converted(body)).toBe(
			note('A line of verse\\', 'and the next  ', 'and a third<br>', 'and the last.', '', 'Prose again.'),
		);
	});

	it('leaves a heading alone on both sides, whichever way it is written', () => {
		const hashed = note('# Chapter one', 'It began at night.', 'It went on.');
		expect(converted(hashed)).toBe(note('# Chapter one', 'It began at night.', '', 'It went on.'));
		const underlined = note('Chapter one', '===========', 'It began at night.', 'It went on.');
		expect(converted(underlined)).toBe(
			note('Chapter one', '===========', 'It began at night.', '', 'It went on.'),
		);
		const dashed = note('Chapter one', '-----------', 'It began at night.');
		expect(converted(dashed)).toBe(dashed);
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
		for (const block of blocks) expect(converted(block)).toBe(block);
		// And the prose on either side of one is converted as ever.
		const mixed = note('Before.', 'Still before.', '', '- one', '- two', '', 'After.', 'Still after.');
		expect(converted(mixed)).toBe(
			note('Before.', '', 'Still before.', '', '- one', '- two', '', 'After.', '', 'Still after.'),
		);
	});

	it('leaves a table written without its outer bars whole, and converts the prose around it', () => {
		const body = note('Before.', 'Still before.', '', 'Name | Age', '--- | ---', 'Ann | 30', 'Bo | 41', '', 'After.', 'Still after.');
		expect(converted(body)).toBe(
			note('Before.', '', 'Still before.', '', 'Name | Age', '--- | ---', 'Ann | 30', 'Bo | 41', '', 'After.', '', 'Still after.'),
		);
	});

	it('leaves a break above an indented line, which a blank line would turn into code', () => {
		const body = note('A paragraph', '    carried on, indented.', 'And a new line.', '\tTabbed.');
		expect(converted(body)).toBe(note('A paragraph', '    carried on, indented.', '', 'And a new line.', '\tTabbed.'));
	});

	it('leaves the breaks inside a range it is told to skip', () => {
		const body = note('Mine.', 'Mine too.', 'Kept.', 'Kept too.', 'Mine again.');
		const from = body.indexOf('Kept.');
		const to = body.indexOf('Mine again.');
		expect(applyReplacements(body, lineBreakReplacements(body, [{ from, to }]))).toBe(
			note('Mine.', '', 'Mine too.', '', 'Kept.', 'Kept too.', 'Mine again.'),
		);
	});

	it('doubles a Windows line ending in kind', () => {
		const body = 'First.\r\nSecond.\r\n\r\nThird.\r\nFourth.';
		expect(converted(body)).toBe('First.\r\n\r\nSecond.\r\n\r\nThird.\r\n\r\nFourth.');
	});

	it('changes nothing the second time', () => {
		const once = converted(note('One.', 'Two.', 'Three.', '', '- a', '- b', '', 'Four.', 'Five.'));
		expect(converted(once)).toBe(once);
		expect(singleLineBreaks(once)).toEqual([]);
	});
});
