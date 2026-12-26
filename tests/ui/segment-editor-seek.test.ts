// @vitest-environment happy-dom

import { EditorView } from '@codemirror/view';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { findPassage } from '../../src/ui/prose-projection';
import { PublicCodeMirrorBackend, type SegmentEditorHandle } from '../../src/ui/segment-editor-backend';
import { installObsidianDom } from '../helpers/obsidian-dom';

installObsidianDom(window);

const PATH = 'Book/Chapter 1.md';
const BODY = 'The clock stopped at a quarter past nine and nobody wound it again.';
/** Where "past" begins, and where the five words before it end. */
const PAST = BODY.indexOf('past');
const FIVE = 'clock stopped at a quarter ';

/**
 * The editor as the stream and a sticky note mount it, over the real
 * CodeMirror: written in, left with words selected, and mounted again from
 * the state it was parked with.
 */
function editors() {
	const backend = new PublicCodeMirrorBackend();
	const onSelectionChange = vi.fn<(path: string, selectedText: string | null) => void>();
	const mount = (body: string): Promise<SegmentEditorHandle> =>
		backend.mount(
			{ path: PATH, body, readOnly: false, autoPairBrackets: false, autoPairMarkdown: false },
			document.body.createDiv(),
			{ onChange: () => undefined, onBlur: () => undefined, onSelectionChange },
		);
	const view = (): EditorView => {
		const found = EditorView.findFromDOM(document.body.querySelector<HTMLElement>('.cm-editor')!);
		if (found === null) throw new Error('no editor is mounted');
		return found;
	};
	return {
		backend,
		onSelectionChange,
		mount,
		/**
		 * The author's own doing: a word typed, which is what makes a state
		 * worth parking, and five words left selected as a drag leaves them,
		 * its head where it ended.
		 */
		writeAndSelect: async (): Promise<string> => {
			await mount(BODY);
			const editor = view();
			editor.dispatch({ changes: { from: BODY.length, insert: ' Twice.' }, userEvent: 'input.type' });
			editor.dispatch({ selection: { anchor: PAST - FIVE.length, head: PAST }, userEvent: 'select.pointer' });
			return editor.state.doc.toString();
		},
		/** A click on the prose, on the letter the words begin with. */
		click: (handle: SegmentEditorHandle, body: string, words: string): number | null =>
			handle.seek(words, 0, { rowTop: 0, pointerY: 0 }, body.indexOf(words) / body.length, 1),
	};
}

describe('the caret a click on the prose puts in the editor', () => {
	afterEach(() => {
		document.body.replaceChildren();
	});

	it('comes back from a parked state with the words it was left with selected', async () => {
		const stage = editors();
		const body = await stage.writeAndSelect();
		await stage.backend.unmount(PATH);
		const handle = await stage.mount(body);
		expect(handle.selectedText()).toBe(FIVE);
		expect(handle.selection()).toEqual({ from: PAST - FIVE.length, to: PAST });
		stage.backend.destroyAll();
	});

	it('is a caret alone where the old selection ended, and its words are let go', async () => {
		const stage = editors();
		const body = await stage.writeAndSelect();
		await stage.backend.unmount(PATH);
		const handle = await stage.mount(body);
		// The click answers to the very place the selection's head stands.
		expect(findPassage(body, 'past nine and nobody', 0, PAST / body.length, 1)).toBe(PAST);
		stage.onSelectionChange.mockClear();

		stage.click(handle, body, 'past nine and nobody');

		expect(handle.selection()).toEqual({ from: PAST, to: PAST });
		expect(handle.selectedText()).toBeNull();
		// Whoever counts the selection hears that it was let go.
		expect(stage.onSelectionChange.mock.calls).toEqual([[PATH, null]]);
		stage.backend.destroyAll();
	});

	it('is a caret alone anywhere else in the note as well', async () => {
		const stage = editors();
		const body = await stage.writeAndSelect();
		await stage.backend.unmount(PATH);
		const handle = await stage.mount(body);

		stage.click(handle, body, 'nobody wound it');

		const at = body.indexOf('nobody');
		expect(handle.selection()).toEqual({ from: at, to: at });
		stage.backend.destroyAll();
	});

	it('moves nothing when it is asked again for the place the caret already has', async () => {
		const stage = editors();
		const body = await stage.writeAndSelect();
		await stage.backend.unmount(PATH);
		const handle = await stage.mount(body);
		stage.click(handle, body, 'past nine and nobody');
		stage.onSelectionChange.mockClear();

		// The callers ask over the next frames, for the measurement alone.
		stage.click(handle, body, 'past nine and nobody');
		stage.click(handle, body, 'past nine and nobody');

		expect(stage.onSelectionChange).not.toHaveBeenCalled();
		expect(handle.selection()).toEqual({ from: PAST, to: PAST });
		stage.backend.destroyAll();
	});
});
