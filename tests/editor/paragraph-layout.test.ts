import { describe, expect, it, vi } from 'vitest';
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';

import { MARKDOWN_LANGUAGE, headingLines, paragraphLayout } from '../../src/editor';

/**
 * The layout of a document as line numbers, which is how a reader sees it,
 * read off a tree parsed to the document's end.
 *
 * A state just made parses against the clock: twenty milliseconds, and then
 * it keeps whatever tree it has. A short document nearly always fits, and
 * these tests once trusted that it always did. On a machine busy elsewhere
 * the clock ran out part way down ten lines, the rule was handed a tree
 * that stopped short of the last paragraph, and one test failed now and
 * then for no fault of the rule's. So the parse is finished here first,
 * with no clock to run out, and the rule reads that tree: the question
 * asked is what the rule makes of a document, not how far a parser gets in
 * twenty milliseconds.
 */
function layoutOf(
	doc: string,
	range?: { from: number; to: number },
): { first: number[]; lines: number[]; blank: number[] } {
	const state = EditorState.create({ doc, extensions: MARKDOWN_LANGUAGE });
	const tree = ensureSyntaxTree(state, state.doc.length, Number.POSITIVE_INFINITY);
	if (tree === null) throw new Error('The grammar did not read the document to its end');
	const layout = paragraphLayout(
		state,
		range?.from ?? 0,
		range?.to ?? state.doc.length,
		tree,
	);
	const lineOf = (at: number): number => state.doc.lineAt(at).number;
	return {
		first: layout.first.map(lineOf),
		lines: layout.lines.map(lineOf),
		blank: layout.blank.map(lineOf),
	};
}

/**
 * Runs `work` with a clock that stands still for one look and then jumps an
 * hour: a machine so busy that the first parse of a state made meanwhile is
 * out of time after its first step.
 */
function onAStarvedClock<T>(work: () => T): T {
	let looks = 0;
	const clock = vi.spyOn(Date, 'now').mockImplementation(() => {
		looks += 1;
		return looks <= 1 ? 1_000 : 3_601_000;
	});
	try {
		return work();
	} finally {
		clock.mockRestore();
	}
}

describe('the manuscript grammar', () => {
	it('parses a bare state into a Markdown document', () => {
		const state = EditorState.create({
			doc: '# Title\n\nProse.',
			extensions: MARKDOWN_LANGUAGE,
		});
		const tree = syntaxTree(state);
		expect(tree.topNode.name).toBe('Document');
		expect(tree.topNode.firstChild?.name).toBe('ATXHeading1');
	});
});

describe('paragraphLayout', () => {
	it('finds the first line of each paragraph and the blank lines between', () => {
		expect(layoutOf('One.\n\nTwo.\n')).toEqual({
			first: [1, 3],
			lines: [1, 3],
			blank: [2, 4],
		});
	});

	it('marks only the first line of a paragraph written over several, but every line as its', () => {
		expect(layoutOf('One\ntwo\n\nThree')).toEqual({
			first: [1, 4],
			lines: [1, 2, 4],
			blank: [3],
		});
	});

	it('leaves headings, lists and quotes without an indent, as the page does', () => {
		const doc = [
			'# Title', // 1
			'', // 2
			'Para', // 3
			'', // 4
			'- item', // 5
			'- item', // 6
			'', // 7
			'> quote', // 8
			'', // 9
			'Last', // 10
		].join('\n');
		expect(layoutOf(doc)).toEqual({
			first: [3, 10],
			lines: [3, 10],
			blank: [2, 4, 7, 9],
		});
	});

	it('indents a paragraph that follows a heading without a blank line', () => {
		expect(layoutOf('# T\nPara')).toEqual({ first: [2], lines: [2], blank: [] });
	});

	it('keeps a blank line inside a code block as code', () => {
		const doc = [
			'Text', // 1
			'', // 2
			'```', // 3
			'code', // 4
			'', // 5
			'more', // 6
			'```', // 7
			'', // 8
			'After', // 9
		].join('\n');
		expect(layoutOf(doc)).toEqual({ first: [1, 9], lines: [1, 9], blank: [2, 8] });
	});

	it('keeps a blank line inside a code block nested in a list as code', () => {
		const doc = [
			'Text', // 1
			'', // 2
			'- item', // 3
			'', // 4
			'  ```', // 5
			'  code', // 6
			'', // 7
			'  more', // 8
			'  ```', // 9
			'', // 10
			'After', // 11
		].join('\n');
		const layout = layoutOf(doc);
		expect(layout.blank).not.toContain(7);
		expect(layout.first).toEqual([1, 11]);
		expect(layout.lines).toEqual([1, 11]);
	});

	it('leaves a loose list`s own blank lines to the list', () => {
		expect(layoutOf('- one\n\n- two')).toEqual({
			first: [],
			lines: [],
			blank: [],
		});
	});

	it('leaves a blank line between a list item`s paragraphs to the list', () => {
		const layout = layoutOf('- one\n\n  two\n\nAfter');
		// Line 2 is the list's own; line 4 stands between the list and the
		// paragraph below it, which is a gap of the manuscript's like any other.
		expect(layout.blank).toEqual([4]);
		expect(layout.first).toEqual([5]);
	});

	it('makes the first blank line of a run the gap and a second one a line of its own', () => {
		// Enter at the end of a note that ends in a newline: gap, the line
		// just opened, and the note's own trailing newline as the gap below.
		expect(layoutOf('One.\n\n\n')).toEqual({
			first: [1, 3],
			lines: [1],
			blank: [2, 4],
		});
		// Two blank lines: the second is a line of its own.
		expect(layoutOf('One.\n\n\nTwo.')).toEqual({
			first: [1, 3, 4],
			lines: [1, 4],
			blank: [2],
		});
		// Three or more: the first and the last are the gaps.
		expect(layoutOf('One.\n\n\n\n\nTwo.')).toEqual({
			first: [1, 3, 4, 6],
			lines: [1, 6],
			blank: [2, 5],
		});
	});

	it('reads a run across the edge of the range asked for', () => {
		const doc = 'One.\n\n\nTwo.';
		// Asked only from the second blank line on, it still knows that line
		// is the second of its run.
		expect(layoutOf(doc, { from: 6, to: doc.length })).toEqual({
			first: [3, 4],
			lines: [4],
			blank: [],
		});
	});

	it('reads whitespace as blank, the way the grammar does', () => {
		expect(layoutOf('A\n   \nB')).toEqual({
			first: [1, 3],
			lines: [1, 3],
			blank: [2],
		});
	});

	it('reads only as far as the parser has got, unless handed a tree parsed further', () => {
		// A state parses its first three thousand characters when it is made
		// and the rest in the background. The editor, opened deep in a long
		// note, needs the lines in view now, and brings a tree parsed that far.
		const filler = `${'word '.repeat(1000)}\n\n`;
		const doc = `${filler}Deep paragraph\n\nAnother`;
		const state = EditorState.create({ doc, extensions: MARKDOWN_LANGUAGE });
		const from = filler.length;
		expect(paragraphLayout(state, from, doc.length).first).toEqual([]);
		const tree = ensureSyntaxTree(state, doc.length, 1000);
		expect(tree).not.toBeNull();
		const layout = paragraphLayout(state, from, doc.length, tree ?? undefined);
		expect(layout.first.map((at) => state.doc.lineAt(at).number)).toEqual([3, 5]);
	});

	it('is read here off the whole document, however little of it a slow first parse reached', () => {
		const doc = [
			'# Title', // 1
			'', // 2
			'Para', // 3
			'', // 4
			'- item', // 5
			'- item', // 6
			'', // 7
			'> quote', // 8
			'', // 9
			'Last', // 10
		].join('\n');
		// What a state made on a busy machine holds: a tree that stops short,
		// and a rule that can only answer for what the tree reached.
		onAStarvedClock(() => {
			const state = EditorState.create({ doc, extensions: MARKDOWN_LANGUAGE });
			expect(syntaxTree(state).length).toBeLessThan(state.doc.length);
			const short = paragraphLayout(state, 0, state.doc.length);
			expect(short.first.map((at) => state.doc.lineAt(at).number)).not.toContain(10);
		});
		// The helper these tests read through finishes the parse first.
		expect(onAStarvedClock(() => layoutOf(doc))).toEqual({
			first: [3, 10],
			lines: [3, 10],
			blank: [2, 4, 7, 9],
		});
	});

	it('answers for a range alone', () => {
		const doc = 'A\n\nB\n\nC';
		// From the blank line before C to the end: B and A are out of range.
		expect(layoutOf(doc, { from: 5, to: doc.length })).toEqual({
			first: [5],
			lines: [5],
			blank: [4],
		});
	});
});

/** The lines of the document's own headings, by number, off a tree parsed to the end. */
function headingsOf(doc: string, range?: { from: number; to: number }): number[] {
	const state = EditorState.create({ doc, extensions: MARKDOWN_LANGUAGE });
	const tree = ensureSyntaxTree(state, state.doc.length, Number.POSITIVE_INFINITY);
	if (tree === null) throw new Error('The grammar did not read the document to its end');
	return headingLines(state, range?.from ?? 0, range?.to ?? state.doc.length, tree).map(
		(at) => state.doc.lineAt(at).number,
	);
}

describe('headingLines', () => {
	it('finds every level a number sign opens', () => {
		const doc = ['# One', '## Two', '### Three', '#### Four', '##### Five', '###### Six', '####### Seven'].join('\n');
		// Seven number signs open no heading: the line is a paragraph's.
		expect(headingsOf(doc)).toEqual([1, 2, 3, 4, 5, 6]);
	});

	it('takes an underlined heading whole, its rule with it', () => {
		const doc = ['Chapter One', '===========', '', 'Prose.', '', 'A scene', 'in two lines', '---', '', 'More prose.'].join('\n');
		expect(headingsOf(doc)).toEqual([1, 2, 6, 7, 8]);
	});

	it('leaves the paragraphs, the tags and the code that only look like headings', () => {
		const doc = [
			'#tag opens a paragraph',
			'',
			'```',
			'# a comment in code',
			'```',
			'',
			'    # set in as code',
			'',
			'# Real',
		].join('\n');
		expect(headingsOf(doc)).toEqual([9]);
	});

	it('leaves a heading inside a quote or a list to the quote or the list', () => {
		const doc = ['> # Quoted', '', '- # Listed', '', '1. ## Numbered', '', '## Own'].join('\n');
		expect(headingsOf(doc)).toEqual([7]);
	});

	it('marks a heading with nothing after its number sign, and one with a closing run', () => {
		const doc = ['#', '', '## Closed ##', '', 'Prose.'].join('\n');
		expect(headingsOf(doc)).toEqual([1, 3]);
	});

	it('answers for the range it is asked about', () => {
		const doc = ['# First', '', 'Prose.', '', '## Second', '', 'More.', '', '### Third'].join('\n');
		const state = EditorState.create({ doc });
		const second = state.doc.line(5);
		expect(headingsOf(doc, { from: second.from, to: second.to })).toEqual([5]);
		expect(headingsOf(doc, { from: state.doc.line(3).from, to: state.doc.line(3).to })).toEqual([]);
		expect(headingsOf(doc)).toEqual([1, 5, 9]);
	});

	it('and the paragraph lines never share a line', () => {
		const doc = ['# Title', '', 'First paragraph', 'on two lines.', '', 'Underlined', '---', '', 'Last.'].join('\n');
		const layout = layoutOf(doc);
		const headings = headingsOf(doc);
		expect(headings).toEqual([1, 6, 7]);
		expect(layout.lines).toEqual([3, 4, 9]);
		expect(headings.filter((line) => layout.lines.includes(line))).toEqual([]);
	});
});
