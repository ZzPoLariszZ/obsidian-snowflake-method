import { describe, expect, it, vi } from 'vitest';

import { CorkboardDom, type CorkboardElement } from '../helpers/corkboard-dom';

vi.mock('obsidian', async (importOriginal) => {
	const runtime = await importOriginal<typeof import('../helpers/obsidian-runtime')>();
	return {
		...runtime,
		Component: class {
			addChild(): void {}
			removeChild(): void {}
		},
		MarkdownRenderer: { render: () => Promise.resolve() },
	};
});

vi.mock('../../src/ui/anchored-panel', async (importOriginal) => {
	const runtime = await importOriginal<typeof import('../../src/ui/anchored-panel')>();
	return {
		...runtime,
		hangPanel: (anchor: HTMLElement, spec: Parameters<typeof runtime.hangPanel>[1]) => {
			const el = (anchor as unknown as CorkboardElement).dom.container.createDiv({
				cls: spec.cls,
				attr: { role: 'dialog', 'aria-label': spec.label },
			});
			spec.build(el as unknown as HTMLElement);
			return { el, release: vi.fn() };
		},
	};
});

import {
	STICKY_NOTE_ALPHA_MAX,
	STICKY_NOTE_ALPHA_MIN,
} from '../../src/domain';
import { t as translate, type SupportedLocale } from '../../src/i18n';
import type { StickyNoteRecord } from '../../src/services';
import type { SegmentEditorHooks } from '../../src/ui/segment-editor-backend';
import {
	renderStickyNoteCard,
	type StickyNoteCardDeps,
	type StickyNoteFloatingChrome,
} from '../../src/ui/sticky-note-card';
import { StickyNoteClaims } from '../../src/ui/sticky-note-claims';

const NOTE: StickyNoteRecord = {
	id: 'note-1',
	color: 'macaron-3',
	createdAt: Date.UTC(2026, 11, 25, 9, 30),
	archived: false,
	path: 'Novel/Sticky notes/note-1.md',
	// A blank note draws no Markdown, which leaves the head and its panels to themselves.
	body: '',
	revision: 'r1',
	stamp: '1:1',
	readOnly: false,
};

/** A floating note's card, as the layer builds it, with the layer's answers recorded. */
function float(alpha: number, locale: SupportedLocale = 'en') {
	const dom = new CorkboardDom();
	const host = dom.container.createDiv();
	const onAlpha = vi.fn();
	const chrome: StickyNoteFloatingChrome = {
		locked: false,
		alpha,
		onLock: vi.fn(),
		onAlpha,
		onClose: vi.fn(),
	};
	const deps = {
		app: {},
		t: (key: string, vars?: Record<string, string | number>) => translate(locale, key, vars),
		bridge: { isFloating: () => true },
		component: { addChild: vi.fn(), removeChild: vi.fn() },
		backend: {},
		locale,
		readOnly: false,
		ownerId: 'layer',
	} as unknown as StickyNoteCardDeps;
	const card = renderStickyNoteCard(host as unknown as HTMLElement, NOTE, deps, {
		surface: 'floating',
		floating: chrome,
	});
	const el = card.el as unknown as CorkboardElement;
	const toggle = el.querySelector('.snowflake-method-sticky-alpha-toggle');
	if (toggle === null) throw new Error('the floating card has no opacity button');
	const panel = (): CorkboardElement | null =>
		dom.container.querySelector('.snowflake-method-sticky-alpha-panel');
	const open = () => {
		toggle.click();
		const hung = panel();
		const rail = hung?.querySelector('.snowflake-method-sticky-alpha-range') ?? null;
		const value = hung?.querySelector('.snowflake-method-answer') ?? null;
		if (hung === null || hung === undefined || rail === null || value === null) {
			throw new Error('the opacity panel did not open');
		}
		return { hung, rail, value };
	};
	/** Moves the rail's handle the way a drag does: the value first, then the input event. */
	const drag = (rail: CorkboardElement, to: number): void => {
		rail.value = String(to);
		rail.dispatch('input');
	};
	return { card, el, toggle, panel, open, drag, onAlpha };
}

describe("a floating sticky note's opacity", () => {
	it('is named Opacity on its button, its panel and its rail', () => {
		const view = float(100);
		expect(view.toggle.getAttribute('aria-label')).toBe('Opacity');
		const { hung, rail } = view.open();
		expect(hung.getAttribute('aria-label')).toBe('Opacity');
		expect(rail.getAttribute('aria-label')).toBe('Opacity');
		// Each language says the same thing of all three.
		for (const [locale, word] of [
			['de', 'Deckkraft'],
			['es', 'Opacidad'],
			['fr', 'Opacité'],
			['ja', '不透明度'],
			['ko', '불투명도'],
			['zh-CN', '不透明度'],
			['zh-TW', '不透明度'],
		] as const) {
			const other = float(100, locale);
			const opened = other.open();
			expect([
				other.toggle.getAttribute('aria-label'),
				opened.hung.getAttribute('aria-label'),
				opened.rail.getAttribute('aria-label'),
			]).toEqual([word, word, word]);
		}
	});

	it('moves by ones from the floor to full, each place told to the layer and worn by the card', () => {
		const view = float(100);
		expect(view.el.styles['--snowflake-method-sticky-alpha']).toBe('100%');
		const { rail, value } = view.open();
		expect([rail.getAttribute('min'), rail.getAttribute('max'), rail.getAttribute('step')]).toEqual([
			String(STICKY_NOTE_ALPHA_MIN),
			String(STICKY_NOTE_ALPHA_MAX),
			'1',
		]);
		expect([rail.value, value.textContent]).toEqual(['100', '100%']);
		// One percent is one place: nothing is rounded to a ten on the way.
		for (const place of [99, 73, 31, 30]) {
			view.drag(rail, place);
			expect(view.onAlpha).toHaveBeenLastCalledWith(place);
			expect(value.textContent).toBe(`${String(place)}%`);
			expect(view.el.styles['--snowflake-method-sticky-alpha']).toBe(`${String(place)}%`);
		}
		expect(view.onAlpha).toHaveBeenCalledTimes(4);
		// A place a rail could not give is brought inside the limits, whole.
		view.drag(rail, 12);
		expect(view.onAlpha).toHaveBeenLastCalledWith(STICKY_NOTE_ALPHA_MIN);
		view.drag(rail, 61.6);
		expect(view.onAlpha).toHaveBeenLastCalledWith(62);
		expect(value.textContent).toBe('62%');
	});

	it('opens on the opacity the note already has, a kept one that is no ten among them', () => {
		const view = float(47);
		expect(view.el.styles['--snowflake-method-sticky-alpha']).toBe('47%');
		const { rail, value } = view.open();
		expect([rail.value, value.textContent]).toEqual(['47', '47%']);
		// Set from outside while the panel is open, the handle follows.
		view.card.setAlpha(88);
		expect(rail.value).toBe('88');
		expect(view.el.styles['--snowflake-method-sticky-alpha']).toBe('88%');
		expect(view.onAlpha).not.toHaveBeenCalled();
	});

	it('keeps room for its widest answer, so the rail stays put as 99% gives way to 100%', () => {
		const view = float(100);
		const { hung } = view.open();
		const box = hung.querySelector('.snowflake-method-sticky-alpha-value');
		expect(box?.classList.contains('snowflake-method-answer-box')).toBe(true);
		const rooms = hung.querySelectorAll('.snowflake-method-answer-room').map((room) => room.textContent);
		// Two figures a room each in ten, written with one figure throughout, and full on its own.
		expect(rooms).toEqual([
			'00%', '11%', '22%', '33%', '44%', '55%', '66%', '77%', '88%', '99%', '100%',
		]);
		expect(hung.querySelectorAll('.snowflake-method-answer-room').every((room) => room.getAttribute('aria-hidden') === 'true')).toBe(true);
		// In a language that sets the sign apart, the rooms are written its way.
		const french = float(100, 'fr').open();
		const said = french.hung.querySelectorAll('.snowflake-method-answer-room').map((room) => room.textContent);
		const widest = said[said.length - 1] ?? '';
		expect(widest).toBe(french.value.textContent);
		expect(widest).toMatch(/^100\s%$/u);
	});

	it('puts the panel away at a second press of its button', () => {
		const view = float(100);
		view.open();
		expect(view.panel()).not.toBeNull();
		view.toggle.click();
		expect(view.panel()).toBeNull();
		// And a third opens it anew, on the opacity the card wears.
		const again = view.open();
		expect(again.value.textContent).toBe('100%');
	});
});

/**
 * A card with its editor open, over an editor that is only what the card
 * asks of one: the text it holds, what stands selected in it, the element
 * the caret stands in, and the hooks it was mounted with, for the test to
 * type and select through.
 */
async function write(body = 'one two three') {
	const dom = new CorkboardDom();
	// The app keeps one document as the one in use, and every window reads it.
	const win = dom.win as unknown as { activeDocument: unknown };
	win.activeDocument = dom.doc;
	const host = dom.container.createDiv();
	const elsewhere = dom.container.createDiv();
	const record: StickyNoteRecord = { ...NOTE, body };
	/** The note as its file holds it: what a save wrote, and what the next editor opens on. */
	let disk = record;
	const claims = new StickyNoteClaims();
	const writingChanged = vi.fn();
	let held = body;
	/** What stands selected in the editor mounted now. */
	let selection: string | null = null;
	/** What the next editor comes back with selected, as one mounted from a kept state does. */
	let parked: string | null = null;
	let hooks: SegmentEditorHooks | null = null;
	let content: CorkboardElement | null = null;
	const deps = {
		app: {},
		t: (key: string, vars?: Record<string, string | number>) => translate('en', key, vars),
		bridge: {
			hub: { claims },
			isFloating: () => false,
			readNote: () => Promise.resolve(disk),
			editorPreferences: () => ({ autoPairBrackets: true, autoPairMarkdown: true }),
			writeBody: (_path: string, written: string) => {
				disk = { ...disk, body: written, revision: `${disk.revision}+`, stamp: '2:1' };
				return Promise.resolve(disk);
			},
			writingChanged,
		},
		component: { addChild: vi.fn(), removeChild: vi.fn() },
		backend: {
			mount: (
				spec: { body: string },
				el: CorkboardElement,
				given: SegmentEditorHooks,
			) => {
				held = spec.body;
				// A kept state's selection is simply there: no hook tells of it.
				selection = parked;
				parked = null;
				hooks = given;
				content = el.createDiv({ cls: 'cm-content' });
				return Promise.resolve({
					read: () => held,
					selectedText: () => selection,
					write: (next: string) => {
						held = next;
					},
					focus: () => content?.focus(),
					enter: () => undefined,
				});
			},
			unmount: () => Promise.resolve(),
		},
		locale: 'en',
		readOnly: false,
		ownerId: 'board',
	} as unknown as StickyNoteCardDeps;
	const card = renderStickyNoteCard(host as unknown as HTMLElement, record, deps, {
		surface: 'dashboard',
	});
	await card.setMode('editing', false);
	const editorEl = (card.el as unknown as CorkboardElement).querySelector(
		'.snowflake-method-sticky-editor',
	);
	if (hooks === null || content === null || editorEl === null) {
		throw new Error('the card mounted no editor');
	}
	// Each time the card opens its editor it is a new one: these read the one mounted now.
	const mounted = (): SegmentEditorHooks => {
		if (hooks === null) throw new Error('no editor is mounted');
		return hooks;
	};
	return {
		card,
		claims,
		record,
		writingChanged,
		editorEl,
		elsewhere,
		win,
		doc: dom.doc,
		/** The caret put in the note, as a click in its editor puts it. */
		caret: () => {
			content?.focus();
		},
		type: (next: string) => {
			held = next;
			mounted().onChange(record.path, next, (pos) => pos);
		},
		select: (words: string | null) => {
			selection = words;
			mounted().onSelectionChange?.(record.path, words);
		},
		/** The editor is kept with these words selected, for the next one to open on. */
		park: (words: string) => {
			parked = words;
		},
	};
}

describe("a sticky note's writing, as the status bar counts it", () => {
	it('answers with its text and its selection only while the caret is in its editor', async () => {
		const note = await write();
		// The editor is open and the caret is not in it yet: nobody is writing here.
		expect(note.claims.writing()).toBeNull();

		note.caret();
		expect(note.claims.writing()).toEqual({ body: 'one two three', selection: null });
		// What is typed is counted from the editor, ahead of any save.
		note.type('one two three four');
		expect(note.claims.writing()).toEqual({ body: 'one two three four', selection: null });
		note.select('two three');
		expect(note.claims.writing()).toEqual({
			body: 'one two three four',
			selection: 'two three',
		});
		note.select(null);
		expect(note.claims.writing()?.selection).toBeNull();

		// The caret in another box of the same page: the editor is open, and idle.
		note.select('four');
		note.elsewhere.focus();
		expect(note.claims.writing()).toBeNull();
		note.caret();
		expect(note.claims.writing()?.selection).toBe('four');

		// Another window in use: this page keeps its focused element, and its
		// note is not the one being written.
		note.win.activeDocument = {};
		expect(note.claims.writing()).toBeNull();
		note.win.activeDocument = note.doc;
		expect(note.claims.writing()).not.toBeNull();

		// Back to reading, the note is nobody's writing. Opened again, it is
		// counted as it was saved, and its old selection is forgotten.
		await note.card.setMode('viewing');
		expect(note.claims.writing()).toBeNull();
		await note.card.setMode('editing', false);
		note.caret();
		expect(note.claims.writing()).toEqual({ body: 'one two three four', selection: null });
	});

	it('asks for a new count when its text or selection changes, and at once when the caret comes or goes', async () => {
		const note = await write();
		note.writingChanged.mockClear();

		// Typing waits the pause typing is given anywhere.
		note.type('one two three four');
		expect(note.writingChanged.mock.calls).toEqual([[]]);
		// A selection drawn, grown or let go is each a new count.
		note.select('two');
		note.select('two three');
		note.select(null);
		expect(note.writingChanged).toHaveBeenCalledTimes(4);
		// A caret that only walks selects nothing new, and asks for nothing.
		note.select(null);
		note.select(null);
		expect(note.writingChanged).toHaveBeenCalledTimes(4);

		// The caret coming in or going out changes whose words are counted: now.
		note.writingChanged.mockClear();
		note.editorEl.dispatch('focusin');
		note.editorEl.dispatch('focusout');
		expect(note.writingChanged.mock.calls).toEqual([[true], [true]]);

		// An editor taken down with the caret in it leaves no blur behind.
		note.writingChanged.mockClear();
		await note.card.setMode('viewing');
		expect(note.writingChanged).toHaveBeenCalledWith(true);
	});

	it('counts the words an editor came back with selected, and hears them let go', async () => {
		const note = await write();
		note.caret();
		note.select('two three');
		await note.card.setMode('viewing');
		// The editor was kept with its selection, and the next one opens on
		// it without a word: only asking the editor finds the words.
		note.park('two three');
		await note.card.setMode('editing', false);
		note.caret();
		expect(note.claims.writing()).toEqual({ body: 'one two three', selection: 'two three' });

		// Let go, which the editor does report: the count must hear of it,
		// though the card was never told that anything stood selected.
		note.writingChanged.mockClear();
		note.select(null);
		expect(note.writingChanged.mock.calls).toEqual([[]]);
		expect(note.claims.writing()).toEqual({ body: 'one two three', selection: null });
	});

	it('asks for a new count when the note is changed from outside under an idle editor', async () => {
		const note = await write();
		note.caret();
		note.writingChanged.mockClear();
		// Nothing typed is waiting, so the editor takes the file's new words.
		note.card.update({ ...note.record, body: 'one two', revision: 'r2', stamp: '2:1' });
		expect(note.claims.writing()).toEqual({ body: 'one two', selection: null });
		expect(note.writingChanged.mock.calls).toEqual([[]]);
	});
});
