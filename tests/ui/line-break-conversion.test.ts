// @vitest-environment happy-dom

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { installObsidianDom } from '../helpers/obsidian-dom';

interface OpenedDialog {
	titleEl: HTMLElement;
	contentEl: HTMLElement;
	close(): void;
}

const { notices, opened } = vi.hoisted(() => ({
	notices: [] as string[],
	opened: [] as unknown[],
}));

vi.mock('obsidian', async (importOriginal) => {
	const runtime = await importOriginal<typeof import('../helpers/obsidian-runtime')>();
	class Modal extends runtime.Modal {
		// On the page from the start: a dialog is made to be opened.
		modalEl = document.body.createDiv();
		titleEl = this.modalEl.createDiv();
		contentEl = this.modalEl.createDiv();
		setTitle(title: string): this {
			this.titleEl.textContent = title;
			return this;
		}
		onOpen(): void {}
		onClose(): void {}
		open(): void {
			opened.push(this);
			this.onOpen();
		}
		close(): void {
			this.onClose();
			this.modalEl.remove();
		}
	}
	/** The list the dialog's one row holds: a real one, chosen from as the app's is. */
	class DropdownComponent {
		readonly selectEl: HTMLSelectElement;
		constructor(container: HTMLElement) {
			this.selectEl = container.createEl('select');
		}
		addOption(value: string, label: string): this {
			this.selectEl.createEl('option', { text: label, attr: { value } });
			return this;
		}
		setValue(value: string): this {
			this.selectEl.value = value;
			return this;
		}
		onChange(handler: (value: string) => void): this {
			this.selectEl.addEventListener('change', () => {
				handler(this.selectEl.value);
			});
			return this;
		}
	}
	return {
		...runtime,
		Modal,
		DropdownComponent,
		ItemView: class {},
		FuzzySuggestModal: class extends Modal {},
		SuggestModal: class extends Modal {},
		Notice: class {
			constructor(message: string) {
				notices.push(message);
			}
		},
	};
});

import type { App } from 'obsidian';

import { applyReplacements, passageContext } from '../../src/domain';
import { SnowflakeManuscriptView } from '../../src/ui/manuscript-view';
import {
	confirmLineBreakConversion,
	type LineBreakScopePlan,
	type Translate,
} from '../../src/ui/modals';

const app = {} as App;
/** Each string as its key and what it was given, so a test reads which sentence was said. */
const t: Translate = (key, vars) =>
	vars === undefined ? key : `${key} ${JSON.stringify(vars)}`;

async function settle(): Promise<void> {
	for (let turn = 0; turn < 40; turn += 1) await Promise.resolve();
}

const dialog = (): OpenedDialog => {
	const last = opened[opened.length - 1];
	if (last === undefined) throw new Error('no dialog is open');
	return last as OpenedDialog;
};
const paragraphs = (): string[] =>
	[...dialog().contentEl.querySelectorAll('p, li')].map((el) => el.textContent ?? '');
/** The dialog's closing sentence: whether Undo reaches what it converts. */
const lastParagraph = (): string | undefined => {
	const all = paragraphs();
	return all[all.length - 1];
};
const scopeList = (): HTMLSelectElement | null => dialog().contentEl.querySelector('select');
const button = (which: 'yes' | 'cancel'): HTMLButtonElement => {
	const buttons = dialog().contentEl.querySelectorAll<HTMLButtonElement>(
		'.snowflake-method-modal-actions button',
	);
	const found = which === 'yes' ? buttons[1] : buttons[0];
	if (found === undefined) throw new Error('the dialog drew no buttons');
	return found;
};
/** Chooses a scope the way the list is chosen from. */
const choose = (scope: 'note' | 'manuscript'): void => {
	const list = scopeList();
	if (list === null) throw new Error('the dialog offers no scope');
	list.value = scope;
	list.dispatchEvent(new Event('change'));
};

const plan = (over: Partial<LineBreakScopePlan> = {}): LineBreakScopePlan => ({
	count: 0,
	notes: 0,
	revisions: 0,
	occurrences: 0,
	editing: 'none',
	...over,
});

beforeAll(() => {
	installObsidianDom(window);
});

afterEach(() => {
	for (const modal of opened) (modal as OpenedDialog).contentEl.parentElement?.remove();
	opened.length = 0;
	notices.length = 0;
});

describe('the dialog that converts single line breaks', () => {
	it('opens on the note at hand, and says what converting it comes to', async () => {
		const answer = confirmLineBreakConversion(app, t, {
			note: plan({ count: 3, notes: 1, editing: 'only' }),
			manuscript: plan({ count: 40, notes: 6, editing: 'some' }),
		});
		expect(dialog().titleEl.textContent).toBe('modal.lineBreaks.title');
		expect(scopeList()?.value).toBe('note');
		expect([...(scopeList()?.options ?? [])].map((option) => option.textContent)).toEqual([
			'modal.lineBreaks.scopeNote',
			'modal.lineBreaks.scopeManuscript',
		]);
		// The list is named by the words beside it.
		expect(dialog().contentEl.querySelector('.snowflake-method-choice-label')?.textContent).toBe(
			'modal.lineBreaks.scope',
		);
		expect(scopeList()?.getAttribute('aria-label')).toBe('modal.lineBreaks.scope');
		expect(paragraphs()).toEqual([
			'modal.lineBreaks.about',
			'modal.lineBreaks.countOneNote {"count":3,"notes":1}',
			'modal.streamReplace.undo',
		]);
		expect(button('yes').textContent).toBe('manuscript.lineBreaks.convert');
		expect(button('yes').disabled).toBe(false);
		button('yes').click();
		await expect(answer).resolves.toBe('note');
	});

	it('counts again when the scope changes, and answers with the scope chosen', async () => {
		const answer = confirmLineBreakConversion(app, t, {
			note: plan({ count: 1, notes: 1, editing: 'only' }),
			manuscript: plan({ count: 40, notes: 6, editing: 'some', revisions: 2, occurrences: 1 }),
		});
		expect(paragraphs()).toEqual([
			'modal.lineBreaks.about',
			'modal.lineBreaks.countOne {"count":1,"notes":1}',
			'modal.streamReplace.undo',
		]);
		choose('manuscript');
		expect(paragraphs()).toEqual([
			'modal.lineBreaks.about',
			'modal.lineBreaks.count {"count":40,"notes":6}',
			'modal.lineBreaks.marked',
			'modal.streamReplace.revisions {"count":2}',
			'modal.streamReplace.occurrencesOne {"count":1}',
			'modal.lineBreaks.undoEditing',
		]);
		button('yes').click();
		await expect(answer).resolves.toBe('manuscript');
	});

	it('says which notes Undo does not reach', () => {
		void confirmLineBreakConversion(app, t, {
			note: plan({ count: 2, notes: 1, editing: 'none' }),
			manuscript: plan({ count: 9, notes: 3, editing: 'none' }),
		});
		expect(lastParagraph()).toBe('modal.streamReplace.noUndoOne');
		choose('manuscript');
		expect(lastParagraph()).toBe('modal.streamReplaceAll.noUndo');
	});

	it('opens on the whole manuscript where the note at hand has nothing to convert, and offers no yes for it', async () => {
		const answer = confirmLineBreakConversion(app, t, {
			note: plan(),
			manuscript: plan({ count: 5, notes: 2 }),
		});
		expect(scopeList()?.value).toBe('manuscript');
		expect(button('yes').disabled).toBe(false);
		choose('note');
		expect(paragraphs()).toEqual(['modal.lineBreaks.about', 'manuscript.lineBreaks.none']);
		expect(button('yes').disabled).toBe(true);
		// A press that reaches the button anyway agrees to nothing.
		button('yes').click();
		expect(document.body.contains(dialog().contentEl)).toBe(true);
		choose('manuscript');
		expect(button('yes').disabled).toBe(false);
		button('yes').click();
		await expect(answer).resolves.toBe('manuscript');
	});

	it('leaves the scope out where the stream stands on no note, and answers null when declined', async () => {
		const answer = confirmLineBreakConversion(app, t, {
			note: null,
			manuscript: plan({ count: 5, notes: 2 }),
		});
		expect(scopeList()).toBeNull();
		expect(paragraphs()).toContain('modal.lineBreaks.count {"count":5,"notes":2}');
		button('cancel').click();
		await expect(answer).resolves.toBeNull();

		const dismissed = confirmLineBreakConversion(app, t, {
			note: plan({ count: 1, notes: 1 }),
			manuscript: plan({ count: 5, notes: 2 }),
		});
		// Closed by Escape or the title bar: the same as declining.
		dialog().close();
		await expect(dismissed).resolves.toBeNull();
	});
});

interface FakeEditor {
	read(): string;
	replace(changes: readonly { from: number; to: number; insert: string; expected: string }[]): number;
}

interface FakeEntry {
	path: string;
	text: { path: string; body: string; revision: string; stamp: string; readOnly: boolean };
	editor: FakeEditor | null;
	pending: string | null;
}

interface NoteSpec {
	body: string;
	/** On the page, or only in the vault. */
	mounted?: boolean;
	/** Being written in: the note holds an editor. */
	editing?: boolean;
	readOnly?: boolean;
}

const ROOT = 'Novel/50_Manuscript';

/** A stream over a few notes, with the vault, the editor and the page's redraw in the test's hands. */
function stream(notes: Record<string, NoteSpec>, options: { readOnly?: boolean; active?: string | null } = {}) {
	const vault = new Map<string, { body: string; revision: number; readOnly: boolean }>();
	const mounted = new Map<string, FakeEntry>();
	const saves: { path: string; body: string }[] = [];
	const edits: { path: string; count: number }[] = [];
	const redrawn: string[] = [];
	let editingPath: string | null = null;
	for (const [name, spec] of Object.entries(notes)) {
		const path = `${ROOT}/${name}.md`;
		vault.set(path, { body: spec.body, revision: 1, readOnly: spec.readOnly === true });
		if (spec.mounted !== true && spec.editing !== true) continue;
		let held = spec.body;
		const editor: FakeEditor | null =
			spec.editing === true
				? {
						read: () => held,
						replace: (changes) => {
							for (const change of changes) {
								if (held.slice(change.from, change.to) !== change.expected) return 0;
							}
							held = applyReplacements(held, changes);
							edits.push({ path, count: changes.length });
							return changes.length;
						},
					}
				: null;
		if (spec.editing === true) editingPath = path;
		mounted.set(path, {
			path,
			text: { path, body: spec.body, revision: 'r1', stamp: 's1', readOnly: spec.readOnly === true },
			editor,
			pending: null,
		});
	}
	const host = {
		readManuscriptSegment: vi.fn((path: string) => {
			const note = vault.get(path);
			if (note === undefined) return Promise.reject(new Error(`no note at ${path}`));
			return Promise.resolve({
				path,
				body: note.body,
				revision: `r${String(note.revision)}`,
				stamp: `s${String(note.revision)}`,
				readOnly: note.readOnly,
			});
		}),
		saveManuscriptSegment: vi.fn((path: string, body: string) => {
			const note = vault.get(path);
			if (note === undefined) return Promise.reject(new Error(`no note at ${path}`));
			note.body = body;
			note.revision += 1;
			saves.push({ path, body });
			return Promise.resolve({ revision: `r${String(note.revision)}`, stamp: `s${String(note.revision)}` });
		}),
	};
	const marked: unknown[] = [];
	const reconcile = vi.fn(() => Promise.resolve());
	const view = Object.create(SnowflakeManuscriptView.prototype) as SnowflakeManuscriptView;
	Object.assign(view, {
		app,
		host,
		t,
		model: {
			readOnly: options.readOnly === true,
			segments: Object.keys(notes).map((name) => ({
				path: `${ROOT}/${name}.md`,
				readOnly: notes[name]?.readOnly === true,
			})),
		},
		mounted,
		editingPath,
		activePath: options.active === undefined ? editingPath : options.active,
		saving: Promise.resolve(),
		flushesUnderWay: 0,
		saveTimer: null,
		saveWindow: null,
		search: { reconcile },
		markedPassages: () => Promise.resolve(marked),
		holdPosition: () => (): void => undefined,
		renderSegmentBody: (entry: FakeEntry) => {
			redrawn.push(entry.path);
			return Promise.resolve();
		},
		showError: (error: unknown) => {
			throw error;
		},
	});
	const convert = (): Promise<void> =>
		(view as unknown as { convertLineBreaks(): Promise<void> }).convertLineBreaks();
	return {
		convert,
		host,
		saves,
		edits,
		redrawn,
		marked,
		reconcile,
		mounted,
		path: (name: string): string => `${ROOT}/${name}.md`,
		body: (name: string): string => vault.get(`${ROOT}/${name}.md`)?.body ?? '',
		held: (name: string): string => mounted.get(`${ROOT}/${name}.md`)?.editor?.read() ?? '',
	};
}

describe('converting single line breaks in the stream', () => {
	it('converts the note being written in as one edit of its editor, and leaves the others', async () => {
		const page = stream({
			One: { body: 'First.\nSecond.\nThird.', editing: true },
			Two: { body: 'Alpha.\nBeta.' },
		});
		const converting = page.convert();
		await settle();
		// Both scopes were counted before the dialog opened.
		expect(scopeList()?.value).toBe('note');
		expect(paragraphs()).toContain('modal.lineBreaks.countOneNote {"count":2,"notes":1}');
		expect(paragraphs()).toContain('modal.streamReplace.undo');
		button('yes').click();
		await converting;
		expect(page.held('One')).toBe('First.\n\nSecond.\n\nThird.');
		expect(page.edits).toEqual([{ path: page.path('One'), count: 2 }]);
		// Undo's to take back, so nothing was written past the editor.
		expect(page.saves).toEqual([]);
		expect(page.body('Two')).toBe('Alpha.\nBeta.');
		expect(notices).toEqual(['manuscript.lineBreaks.convertedOneNote {"count":2,"notes":1}']);
		expect(page.reconcile).toHaveBeenCalledTimes(1);
	});

	it('converts the whole manuscript: the editor’s note as an edit, every other note in one write', async () => {
		const page = stream({
			One: { body: 'First.\nSecond.', editing: true },
			Two: { body: 'Alpha.\nBeta.\nGamma.', mounted: true },
			Three: { body: 'Already.\n\nSpaced.' },
			Four: { body: '- a list\n- of two\n\nThen prose.\nAnd more.' },
		});
		const converting = page.convert();
		await settle();
		choose('manuscript');
		expect(paragraphs()).toContain('modal.lineBreaks.count {"count":4,"notes":3}');
		expect(paragraphs()).toContain('modal.lineBreaks.undoEditing');
		button('yes').click();
		await converting;
		expect(page.held('One')).toBe('First.\n\nSecond.');
		expect(page.saves).toEqual([
			{ path: page.path('Two'), body: 'Alpha.\n\nBeta.\n\nGamma.' },
			{ path: page.path('Four'), body: '- a list\n- of two\n\nThen prose.\n\nAnd more.' },
		]);
		// The note on the page is drawn again from what was written.
		expect(page.redrawn).toEqual([page.path('Two')]);
		expect(page.mounted.get(page.path('Two'))?.text.body).toBe('Alpha.\n\nBeta.\n\nGamma.');
		expect(page.body('Three')).toBe('Already.\n\nSpaced.');
		expect(notices).toEqual(['manuscript.lineBreaks.converted {"count":4,"notes":3}']);
	});

	it('changes nothing when the dialog is declined', async () => {
		const page = stream({ One: { body: 'First.\nSecond.', editing: true } });
		const converting = page.convert();
		await settle();
		button('cancel').click();
		await converting;
		expect(page.held('One')).toBe('First.\nSecond.');
		expect(page.edits).toEqual([]);
		expect(page.saves).toEqual([]);
		expect(notices).toEqual([]);
		expect(page.reconcile).not.toHaveBeenCalled();
	});

	it('says so, and opens no dialog, where there is nothing to convert', async () => {
		const page = stream({
			One: { body: 'First.\n\nSecond.', editing: true },
			Two: { body: '# Title\n\n- a\n- b' },
		});
		await page.convert();
		expect(opened).toEqual([]);
		expect(notices).toEqual(['manuscript.lineBreaks.none']);
	});

	it('passes over a note that may not be written, in the count and in the writing', async () => {
		const page = stream({
			One: { body: 'First.\nSecond.', mounted: true },
			Locked: { body: 'Kept.\nAs it is.', readOnly: true },
			Three: { body: 'Alpha.\nBeta.' },
		}, { active: `${ROOT}/One.md` });
		const converting = page.convert();
		await settle();
		choose('manuscript');
		expect(paragraphs()).toContain('modal.lineBreaks.count {"count":2,"notes":2}');
		// No editor is open, so no note's conversion can be undone.
		expect(paragraphs()).toContain('modal.streamReplaceAll.noUndo');
		button('yes').click();
		await converting;
		expect(page.saves.map((save) => save.path)).toEqual([page.path('One'), page.path('Three')]);
		expect(page.body('Locked')).toBe('Kept.\nAs it is.');
	});

	it('does nothing at all in a manuscript that may not be written', async () => {
		const page = stream({ One: { body: 'First.\nSecond.', mounted: true } }, { readOnly: true });
		await page.convert();
		expect(opened).toEqual([]);
		expect(notices).toEqual([]);
		expect(page.host.readManuscriptSegment).not.toHaveBeenCalled();
	});

	it('counts the marks a conversion breaks: the ones lying across a break', async () => {
		const body = 'She waited.\nHe came.\nThey left.';
		const page = stream({ One: { body, editing: true } });
		const across = 'waited.\nHe';
		const from = body.indexOf(across);
		page.marked.push({
			path: page.path('One'),
			family: 'revision',
			kind: 'replace',
			from,
			to: from + across.length,
			originalText: across,
			...passageContext(body, from, from + across.length),
		});
		const inside = 'They';
		const at = body.indexOf(inside);
		page.marked.push({
			path: page.path('One'),
			family: 'foreshadowing',
			kind: 'replace',
			from: at,
			to: at + inside.length,
			originalText: inside,
			...passageContext(body, at, at + inside.length),
		});
		const converting = page.convert();
		await settle();
		expect(paragraphs()).toEqual([
			'modal.lineBreaks.about',
			'modal.lineBreaks.countOneNote {"count":2,"notes":1}',
			'modal.lineBreaks.marked',
			'modal.streamReplace.revisionsOne {"count":1}',
			'modal.streamReplace.undo',
		]);
		button('cancel').click();
		await converting;
	});

	it('offers only the whole manuscript where the stream stands on no note', async () => {
		const page = stream({ One: { body: 'First.\nSecond.' } }, { active: null });
		const converting = page.convert();
		await settle();
		expect(scopeList()).toBeNull();
		button('yes').click();
		await converting;
		expect(page.saves).toEqual([{ path: page.path('One'), body: 'First.\n\nSecond.' }]);
		expect(notices).toEqual(['manuscript.lineBreaks.convertedOne {"count":1,"notes":1}']);
	});
});
