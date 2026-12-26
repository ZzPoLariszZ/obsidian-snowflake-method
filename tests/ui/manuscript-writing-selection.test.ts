// @vitest-environment happy-dom

import { describe, expect, it, vi } from 'vitest';

vi.mock('obsidian', async (importOriginal) => {
	const runtime = await importOriginal<typeof import('../helpers/obsidian-runtime')>();
	return {
		...runtime,
		ItemView: class {},
		FuzzySuggestModal: class extends runtime.Modal {},
		SuggestModal: class extends runtime.Modal {},
	};
});

import { SnowflakeManuscriptView } from '../../src/ui/manuscript-view';
import type { SegmentEditorHandle, SegmentEditorHooks } from '../../src/ui/segment-editor-backend';

const PATH = 'Novel/50_Manuscript/One.md';

/**
 * A stream with one note on the page, over an editor that is only what the
 * stream asks of one here: what stands selected in it, and the hooks it was
 * mounted with, for the test to select through.
 */
function stream() {
	const host = {
		manuscriptWritingChanged: vi.fn(),
		manuscriptWindowSettings: () => ({ autoPairBrackets: false, autoPairMarkdown: false }),
	};
	/** What stands selected in the editor mounted now. */
	let selection: string | null = null;
	/** What the next editor comes back with selected, as one mounted from a parked state does. */
	let parked: string | null = null;
	let hooks: SegmentEditorHooks | null = null;
	const element = {
		addClass: (): void => undefined,
		removeClass: (): void => undefined,
		empty: (): void => undefined,
	};
	const entry = {
		path: PATH,
		text: { body: 'one two three', revision: 'r1', readOnly: false },
		editor: null as SegmentEditorHandle | null,
		pending: null as string | null,
		el: element,
		bodyEl: element,
	};
	const view = Object.create(SnowflakeManuscriptView.prototype) as SnowflakeManuscriptView;
	Object.assign(view, {
		host,
		model: { projectPath: 'Novel', readOnly: false },
		mounted: new Map([[PATH, entry]]),
		editing: Promise.resolve(),
		editingPath: null,
		editingSelection: null,
		streamEl: null,
		contentsMargin: null,
		search: { isActive: (): boolean => false },
		backend: {
			mount: (_target: unknown, _el: unknown, given: SegmentEditorHooks): Promise<SegmentEditorHandle> => {
				// A parked state's selection is simply there: no hook tells of it.
				selection = parked;
				parked = null;
				hooks = given;
				return Promise.resolve({
					selectedText: () => selection,
					focus: (): void => undefined,
				} as unknown as SegmentEditorHandle);
			},
		},
		// The parts of starting to write that only dress the page.
		holdPosition: (): (() => void) => () => undefined,
		refreshWriteToggles: (): void => undefined,
		refreshToolbar: (): void => undefined,
		primeEditorMentions: (): void => undefined,
		remember: (): void => undefined,
		syncContents: (): void => undefined,
		scheduleSegmentRailSync: (): void => undefined,
		followCaret: (): void => undefined,
	});
	return {
		view,
		host,
		/** The note's write toggle, pressed while it is read. */
		toggle: (): Promise<void> =>
			(view as unknown as { toggleSegment(path: string): Promise<void> }).toggleSegment(PATH),
		/** The editor is parked with these words selected, for the next one to open on. */
		park: (words: string): void => {
			parked = words;
		},
		/** The author's own selecting, which the editor reports. */
		select: (words: string | null): void => {
			if (hooks === null) throw new Error('no editor is mounted');
			selection = words;
			hooks.onSelectionChange?.(PATH, words);
		},
	};
}

describe("the stream's writing, as the status bar counts it", () => {
	it('has nothing selected in an editor that opens with a caret alone', async () => {
		const note = stream();
		await note.toggle();
		expect(note.view.writingContext()).toEqual({
			projectPath: 'Novel',
			editingPath: PATH,
			body: 'one two three',
			selection: null,
		});

		note.select('two');
		expect(note.view.writingContext().selection).toBe('two');
	});

	it('counts the words an editor came back with selected, and hears them let go', async () => {
		const note = stream();
		// The editor was parked with its selection, as the write toggle to
		// prose and back leaves it, and the next one opens on it without a
		// word: only asking the editor finds the words.
		note.park('two three');
		await note.toggle();
		expect(note.view.writingContext().selection).toBe('two three');

		// Let go, which the editor does report: the count must hear of it,
		// though the stream was never told that anything stood selected.
		note.host.manuscriptWritingChanged.mockClear();
		note.select(null);
		expect(note.host.manuscriptWritingChanged).toHaveBeenCalledTimes(1);
		expect(note.view.writingContext().selection).toBeNull();
	});
});
