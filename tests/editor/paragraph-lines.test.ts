// @vitest-environment happy-dom

import { describe, expect, it, vi } from 'vitest';
import { syntaxTree } from '@codemirror/language';
import { EditorState, type Extension } from '@codemirror/state';
import { Decoration, EditorView } from '@codemirror/view';

import {
	MARKDOWN_LANGUAGE,
	PARAGRAPH_LINE_CLASSES,
	paragraphLines,
	paragraphLinesWhen,
	refreshParagraphLines,
} from '../../src/editor';
import { installObsidianDom } from '../helpers/obsidian-dom';

installObsidianDom(window);

const doc = ['# Title', '', 'First paragraph.', '', 'Second paragraph.'].join('\n');

/** The classes each line of the editor wears, by line number. */
function marks(view: EditorView): Record<number, string[]> {
	const found: Record<number, string[]> = {};
	view.dom.querySelectorAll('.cm-line').forEach((line, index) => {
		const own = Array.from(line.classList).filter((cls) => cls.startsWith('snowflake-method-'));
		if (own.length > 0) found[index + 1] = own.sort();
	});
	return found;
}

function editor(...extensions: Extension[]): EditorView {
	return editorOf(doc, ...extensions);
}

function editorOf(text: string, ...extensions: Extension[]): EditorView {
	const parent = document.body.createDiv();
	return new EditorView({
		state: EditorState.create({ doc: text, extensions: [MARKDOWN_LANGUAGE, ...extensions] }),
		parent,
	});
}

describe('paragraphLines', () => {
	it('names the heading mark the stylesheet reads', () => {
		expect(PARAGRAPH_LINE_CLASSES.heading).toBe('snowflake-method-heading-line');
	});

	it('moves the heading mark as the text becomes a heading and stops being one', () => {
		const view = editorOf('Plain line.\n\nProse.', paragraphLines);
		expect(marks(view)[1]).toEqual([PARAGRAPH_LINE_CLASSES.first, PARAGRAPH_LINE_CLASSES.line]);
		view.dispatch({ changes: { from: 0, insert: '# ' } });
		expect(marks(view)[1]).toEqual([PARAGRAPH_LINE_CLASSES.heading]);
		view.dispatch({ changes: { from: 0, to: 2 } });
		expect(marks(view)[1]).toEqual([PARAGRAPH_LINE_CLASSES.first, PARAGRAPH_LINE_CLASSES.line]);
		view.destroy();
	});

	it('marks the paragraph lines, the gaps and the heading of the whole note', () => {
		const view = editor(paragraphLines);
		expect(marks(view)).toEqual({
			1: [PARAGRAPH_LINE_CLASSES.heading],
			2: [PARAGRAPH_LINE_CLASSES.blank],
			3: [PARAGRAPH_LINE_CLASSES.first, PARAGRAPH_LINE_CLASSES.line],
			4: [PARAGRAPH_LINE_CLASSES.blank],
			5: [PARAGRAPH_LINE_CLASSES.first, PARAGRAPH_LINE_CLASSES.line],
		});
		view.destroy();
	});

	it('marks a long note to its end the moment the editor is built', () => {
		// A state just made has read its first three thousand characters and
		// no more, whatever the clock says. The lines bring the grammar up to
		// the whole note themselves, so a paragraph far down is dressed in
		// the first frame and not a moment later. The clock stands still
		// here, so no budget runs out and a busy machine changes nothing.
		vi.useFakeTimers();
		try {
			const long = [`${'word '.repeat(1000)}`, '', 'Deep paragraph.', '', 'Last paragraph.'].join('\n');
			const state = EditorState.create({ doc: long, extensions: MARKDOWN_LANGUAGE });
			expect(syntaxTree(state).length).toBeLessThan(state.doc.length);
			const view = editorOf(long, paragraphLines);
			expect(marks(view)).toEqual({
				1: [PARAGRAPH_LINE_CLASSES.first, PARAGRAPH_LINE_CLASSES.line],
				2: [PARAGRAPH_LINE_CLASSES.blank],
				3: [PARAGRAPH_LINE_CLASSES.first, PARAGRAPH_LINE_CLASSES.line],
				4: [PARAGRAPH_LINE_CLASSES.blank],
				5: [PARAGRAPH_LINE_CLASSES.first, PARAGRAPH_LINE_CLASSES.line],
			});
			view.destroy();
		} finally {
			vi.useRealTimers();
		}
	});

	it('dresses the lines the grammar reaches only later, with nothing asked of it', () => {
		vi.useFakeTimers();
		try {
			// A machine so busy that every look at the clock finds the time
			// gone: the first parse stops after a step, and the lines' own
			// second try after another.
			let now = Date.now();
			const clock = vi.spyOn(Date, 'now').mockImplementation(() => {
				now += 3_600_000;
				return now;
			});
			let view: EditorView;
			try {
				view = editor(paragraphLines);
			} finally {
				clock.mockRestore();
			}
			// Drawn from what the grammar had reached, which is not the whole note.
			expect(syntaxTree(view.state).length).toBeLessThan(view.state.doc.length);
			expect(marks(view)[5]).toBeUndefined();
			// The editor's own grammar reads on a moment later, as it does behind
			// every live editor, and says so: the lines are marked again from the
			// tree that reaches the end. Nothing here asks for it.
			vi.advanceTimersByTime(1_000);
			expect(syntaxTree(view.state).length).toBe(view.state.doc.length);
			expect(marks(view)).toEqual({
				1: [PARAGRAPH_LINE_CLASSES.heading],
				2: [PARAGRAPH_LINE_CLASSES.blank],
				3: [PARAGRAPH_LINE_CLASSES.first, PARAGRAPH_LINE_CLASSES.line],
				4: [PARAGRAPH_LINE_CLASSES.blank],
				5: [PARAGRAPH_LINE_CLASSES.first, PARAGRAPH_LINE_CLASSES.line],
			});
			view.destroy();
		} finally {
			vi.useRealTimers();
		}
	});
});

describe('paragraphLinesWhen', () => {
	it('marks nothing while the note is outside the scope, and everything once asked again', () => {
		let dressed = false;
		const view = editor(paragraphLinesWhen(() => dressed));
		expect(marks(view)).toEqual({});

		dressed = true;
		// Nothing has asked yet: the editor goes on as it was.
		view.dispatch({ changes: { from: doc.length, insert: '!' } });
		expect(marks(view)).not.toEqual({});
		// The heading is left to the app, which marks its own heading lines:
		// the stream's mark is worn in the stream's editor alone.
		expect(marks(view)[1]).toBeUndefined();
		expect(view.dom.querySelector(`.${PARAGRAPH_LINE_CLASSES.heading}`)).toBeNull();
		view.destroy();
	});

	it('keeps the rows of a paragraph that begins with a space flush, against the app’s hang', () => {
		const text = ['Plain line.', '', ' One space.', '', '\u3000\u3000Ideographic.'].join('\n');
		const state = EditorState.create({ doc: text });
		// Obsidian hangs a space-led line's wrapped rows under its first word
		// with a style on the line, made before the plugin's own: stood in for here.
		const hang = EditorView.decorations.of(
			Decoration.set([
				Decoration.line({
					attributes: { style: 'text-indent:-70px;padding-inline-start:70px' },
				}).range(state.doc.line(3).from),
			]),
		);
		const view = new EditorView({
			state: EditorState.create({
				doc: text,
				extensions: [MARKDOWN_LANGUAGE, hang, paragraphLinesWhen(() => true)],
			}),
			parent: document.body.createDiv(),
		});
		const lines = Array.from(view.dom.querySelectorAll<HTMLElement>('.cm-line'));
		// The plugin's style comes last, and the last declaration holds.
		expect(lines[2]?.style.getPropertyValue('text-indent')).toMatch(/^0(px)?$/u);
		expect(lines[2]?.style.getPropertyValue('padding-inline-start')).toMatch(/^0(px)?$/u);
		// The app hangs the ideographic spaces a Chinese paragraph opens with
		// too, so that line is kept flush as well; one with no space before it
		// is left without a style of the plugin's.
		expect(lines[4]?.style.getPropertyValue('padding-inline-start')).toMatch(/^0(px)?$/u);
		expect(lines[0]?.getAttribute('style')).toBeNull();
		view.destroy();
	});

	it('puts the rows back flush in the same turn when the app writes a hang onto the line', async () => {
		const text = ['Plain line.', '', ' One space.', '', '- A list item.'].join('\n');
		const view = new EditorView({
			state: EditorState.create({
				doc: text,
				extensions: [MARKDOWN_LANGUAGE, paragraphLinesWhen(() => true)],
			}),
			parent: document.body.createDiv(),
		});
		const lines = Array.from(view.dom.querySelectorAll<HTMLElement>('.cm-line'));
		const paragraph = lines[2] as HTMLElement;
		const item = lines[4] as HTMLElement;
		// What Obsidian does once it has measured a hung line: the hang it
		// measured written straight onto the line, past the decorations.
		const hang = 70;
		for (const line of [paragraph, item]) {
			line.style.setProperty('text-indent', `${String(-hang)}px`);
			line.style.setProperty('padding-inline-start', `${String(hang)}px`);
		}
		await Promise.resolve();
		await Promise.resolve();
		// Gone again before the turn is out: nothing left to hang the rows by.
		const nothing = /^(0(px)?)?$/u;
		expect(paragraph.style.getPropertyValue('text-indent')).toMatch(nothing);
		expect(paragraph.style.getPropertyValue('padding-inline-start')).toMatch(nothing);
		// A list item is no paragraph of the page's, and keeps the app's hang.
		expect(item.style.getPropertyValue('padding-inline-start')).toBe('70px');
		view.destroy();
	});

	it('takes the marks off on the refresh effect when the note has left the scope', () => {
		let dressed = true;
		const view = editor(paragraphLinesWhen(() => dressed));
		expect(Object.keys(marks(view))).toHaveLength(4);

		dressed = false;
		view.dispatch({ effects: refreshParagraphLines.of(null) });
		expect(marks(view)).toEqual({});

		dressed = true;
		view.dispatch({ effects: refreshParagraphLines.of(null) });
		expect(Object.keys(marks(view))).toHaveLength(4);
		view.destroy();
	});
});
