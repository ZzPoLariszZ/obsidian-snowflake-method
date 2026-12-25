// @vitest-environment happy-dom

import { App } from 'obsidian';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { DEFAULT_MANUSCRIPT_PRESENTATION } from '../../src/domain';
import { SnowflakeManuscriptView } from '../../src/ui/manuscript-view';
import { NOTE_TOOLBAR_CLASS, NoteToolbars, type ToolbarNote } from '../../src/ui/note-toolbar';
import { installObsidianDom } from '../helpers/obsidian-dom';

// Every button keeps the name of the icon it was given, so a bar can be
// read back as the row of icons an author sees.
vi.mock('obsidian', async (importOriginal) => {
	const runtime = await importOriginal<typeof import('../helpers/obsidian-runtime')>();
	return {
		...runtime,
		ItemView: class {},
		setIcon: (el: HTMLElement, icon: string) => {
			el.setAttribute('data-icon', icon);
		},
	};
});

const FACES = 'snowflake-method-toolbar-faces';

/** The faces as either bar's host mounts them: on a device with no status bar, and nowhere else. */
const mountFaces = (carries: boolean) => (bar: HTMLElement) => {
	if (!carries) return null;
	const slot = bar.createDiv({ cls: FACES });
	return () => {
		slot.remove();
	};
};

/** A bar as the row it draws: its faces, its rules and its buttons' icons, in the order they stand. */
const row = (bar: HTMLElement, skip: readonly string[] = []): string[] =>
	[...bar.children]
		.filter((el) => !skip.some((name) => el.classList.contains(name)))
		.map((el) => {
			if (el.classList.contains(FACES)) return 'faces';
			if (el.classList.contains('snowflake-method-toolbar-separator')) return '|';
			return el.getAttribute('data-icon') ?? '?';
		});

/** The stream's bar, built over the view's prototype as the view builds it. */
const streamBar = (carriesFaces: boolean): HTMLElement => {
	const view = Object.create(SnowflakeManuscriptView.prototype) as SnowflakeManuscriptView;
	const contentEl = document.body.createDiv();
	Object.assign(view, {
		contentEl,
		toolbarButtons: [],
		editingPath: null,
		caretCard: null,
		releaseWritingFaces: null,
		modeToggles: {},
		t: (key: string) => key,
		host: {
			mountWritingFaces: mountFaces(carriesFaces),
			manuscriptWindowSettings: () => ({ typewriter: false, focusLevel: 'off' }),
		},
	});
	(view as unknown as { renderToolbar(): void }).renderToolbar();
	const bar = contentEl.querySelector<HTMLElement>('.snowflake-method-manuscript-toolbar');
	if (bar === null) throw new Error('the stream’s bar was not built');
	return bar;
};

/** A note's bar, built by the bars' own keeper over a plain leaf. */
const noteBar = (carriesFaces: boolean): HTMLElement => {
	const containerEl = document.body.createDiv({ cls: 'workspace-leaf-content' });
	containerEl.createDiv({ cls: 'view-header' });
	const contentEl = containerEl.createDiv({ cls: 'view-content' });
	const note: ToolbarNote = {
		path: 'Novel/Chapter.md',
		containerEl,
		contentEl,
		editing: () => true,
		editor: () => null,
		save: () => Promise.resolve(),
	};
	const nothing = (): Promise<void> => Promise.resolve();
	new NoteToolbars({
		app: new App(),
		t: () => (key) => key,
		locale: () => 'en',
		wears: () => true,
		notes: () => [note],
		settings: () => ({
			typewriter: false,
			focusLevel: 'off',
			enterParagraph: true,
			presentation: DEFAULT_MANUSCRIPT_PRESENTATION,
			recentFonts: [],
			mentions: {
				mentionHighlight: 'unlinked',
				sensitiveHighlight: false,
				dialoguePresentation: 'highlight',
				customHighlights: true,
			},
		}),
		setPresentation: nothing,
		setEnterParagraph: nothing,
		toggleTypewriter: nothing,
		toggleFocus: nothing,
		inProject: () => true,
		mentionModes: {
			setMentionHighlight: nothing,
			setSensitiveHighlight: nothing,
			setDialoguePresentation: nothing,
			setCustomHighlights: nothing,
		},
		exportNote: nothing,
		openSelectionMenu: () => undefined,
		mountFaces: mountFaces(carriesFaces),
		showError: () => undefined,
	}).apply();
	const bar = containerEl.querySelector<HTMLElement>(`.${NOTE_TOOLBAR_CLASS}`);
	if (bar === null) throw new Error('the note’s bar was not built');
	return bar;
};

/**
 * What the stream's bar has and a note's has not: the find bar's button,
 * since a note has the app's own find, and the two margins' doors, since
 * the wheel of chapters and the margin cards are the stream's.
 */
const STREAM_ONLY = [
	'snowflake-method-toolbar-find',
	'snowflake-method-toolbar-contents',
	'snowflake-method-toolbar-cards',
];

/** The stream's row as a note would draw it: less its own buttons, and with the note's own export. */
const asNote = (bar: HTMLElement): string[] =>
	row(bar, STREAM_ONLY).map((icon) => (icon === 'book-down' ? 'file-down' : icon));

/**
 * One order for the two bars. A note the typography reaches is written
 * under the stream's bar, and a hand that has learned one row reaches into
 * the other: the buttons the two share stand in the same places, whether
 * the device has a status bar for the writing count and the session or the
 * bar carries them. Built apart, the two rows once drifted, the count and
 * the session leading the stream's row and trailing a note's, where a row
 * that scrolls on a phone kept them out of sight.
 */
describe('the stream’s bar and a note’s bar', () => {
	beforeAll(() => {
		installObsidianDom(window);
	});

	it('stand in one order where the status bar has the faces', () => {
		const stream = streamBar(false);
		const note = noteBar(false);
		expect(row(note)).toEqual(asNote(stream));
		expect(row(note)).toEqual([
			'undo-2',
			'redo-2',
			'|',
			'heading-2',
			'heading-3',
			'heading',
			'|',
			'bold',
			'italic',
			'strikethrough',
			'underline',
			'highlighter',
			'text-select',
			'|',
			'palette',
			'scan-text',
			'file-down',
			'|',
			'align-vertical-space-around',
			'focus',
		]);
	});

	it('stand in one order where the bar carries the faces, at its head', () => {
		const stream = streamBar(true);
		const note = noteBar(true);
		expect(row(note)).toEqual(asNote(stream));
		expect(row(note)).toEqual([
			'faces',
			'text-select',
			'|',
			'undo-2',
			'redo-2',
			'|',
			'heading-2',
			'heading-3',
			'heading',
			'|',
			'bold',
			'italic',
			'strikethrough',
			'underline',
			'highlighter',
			'|',
			'palette',
			'scan-text',
			'file-down',
			'|',
			'align-vertical-space-around',
			'focus',
		]);
	});

	it('differ only by the stream’s own three buttons', () => {
		for (const carriesFaces of [false, true]) {
			const stream = streamBar(carriesFaces);
			const own = [...stream.children].filter((el) => STREAM_ONLY.some((name) => el.classList.contains(name)));
			expect(own.map((el) => el.getAttribute('data-icon'))).toEqual([
				'search',
				'table-of-contents',
				'messages-square',
			]);
			expect(row(stream)).toHaveLength(row(noteBar(carriesFaces)).length + own.length);
		}
	});

	/**
	 * Solo puts either bar away but for the way back out of it, and the
	 * stylesheet tells that one button by its class: the same on both bars,
	 * on one button of each, and the bar's own child.
	 */
	it('name the focus button alike, the one button solo leaves showing', () => {
		for (const carriesFaces of [false, true]) {
			for (const bar of [streamBar(carriesFaces), noteBar(carriesFaces)]) {
				const named = bar.querySelectorAll('.snowflake-method-toolbar-focus');
				expect(named).toHaveLength(1);
				const focus = named[0];
				expect(focus?.getAttribute('data-icon')).toBe('focus');
				expect(focus?.parentElement).toBe(bar);
				// A mode's button as the typewriter's is, and the typewriter's is not the way out.
				expect(focus?.classList.contains('snowflake-method-mode-toggle')).toBe(true);
				expect(bar.querySelectorAll('.snowflake-method-mode-toggle')).toHaveLength(2);
			}
		}
	});

	it('are both the bar the stylesheet puts away, by the class they share', () => {
		for (const bar of [streamBar(false), noteBar(false)]) {
			expect(bar.classList.contains('snowflake-method-manuscript-toolbar')).toBe(true);
		}
	});
});
