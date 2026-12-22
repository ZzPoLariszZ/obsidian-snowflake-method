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
	confirmOneClickFormatting,
	type FormattingScopePlan,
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
/** The dialog's closing sentence: whether Undo reaches what it formats. */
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

const plan = (over: Partial<FormattingScopePlan> = {}): FormattingScopePlan => ({
	lineBreaks: 0,
	blankLines: 0,
	spaces: 0,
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

describe('the dialog that asks before one-click formatting', () => {
	it('opens on the note at hand, and says what formatting it comes to, kind by kind', async () => {
		const answer = confirmOneClickFormatting(app, t, {
			note: plan({ lineBreaks: 3, spaces: 2, notes: 1, editing: 'only' }),
			manuscript: plan({ lineBreaks: 40, blankLines: 7, spaces: 12, notes: 6, editing: 'some' }),
		});
		expect(dialog().titleEl.textContent).toBe('manuscript.format.name');
		expect(scopeList()?.value).toBe('note');
		expect([...(scopeList()?.options ?? [])].map((option) => option.textContent)).toEqual([
			'modal.format.scopeNote',
			'modal.format.scopeManuscript',
		]);
		// The list is named by the words beside it.
		expect(dialog().contentEl.querySelector('.snowflake-method-choice-label')?.textContent).toBe(
			'modal.format.scope',
		);
		expect(scopeList()?.getAttribute('aria-label')).toBe('modal.format.scope');
		// A kind there is none of gets no line, and one note needs no count of notes.
		expect(paragraphs()).toEqual([
			'manuscript.format.about',
			'modal.format.lead',
			'modal.format.lineBreaks {"count":3}',
			'modal.format.spaces {"count":2}',
			'modal.streamReplace.undo',
		]);
		expect(button('yes').textContent).toBe('manuscript.format.run');
		expect(button('yes').disabled).toBe(false);
		button('yes').click();
		await expect(answer).resolves.toBe('note');
	});

	it('counts again when the scope changes, and answers with the scope chosen', async () => {
		const answer = confirmOneClickFormatting(app, t, {
			note: plan({ blankLines: 1, notes: 1, editing: 'only' }),
			manuscript: plan({ lineBreaks: 40, blankLines: 7, spaces: 12, notes: 6, editing: 'some', revisions: 2, occurrences: 1 }),
		});
		expect(paragraphs()).toEqual([
			'manuscript.format.about',
			'modal.format.lead',
			'modal.format.blankLines {"count":1}',
			'modal.streamReplace.undo',
		]);
		choose('manuscript');
		expect(paragraphs()).toEqual([
			'manuscript.format.about',
			'modal.format.lead',
			'modal.format.lineBreaks {"count":40}',
			'modal.format.blankLines {"count":7}',
			'modal.format.spaces {"count":12}',
			'modal.format.notes {"count":6}',
			'modal.format.marked',
			'modal.streamReplace.revisions {"count":2}',
			'modal.streamReplace.occurrencesOne {"count":1}',
			'modal.format.undoEditing',
		]);
		button('yes').click();
		await expect(answer).resolves.toBe('manuscript');
	});

	it('says which notes Undo does not reach', () => {
		void confirmOneClickFormatting(app, t, {
			note: plan({ lineBreaks: 2, notes: 1, editing: 'none' }),
			manuscript: plan({ lineBreaks: 9, notes: 3, editing: 'none' }),
		});
		expect(lastParagraph()).toBe('modal.streamReplace.noUndoOne');
		choose('manuscript');
		expect(lastParagraph()).toBe('modal.streamReplaceAll.noUndo');
	});

	it('opens on the whole manuscript where the note at hand has nothing to format, and offers no yes for it', async () => {
		const answer = confirmOneClickFormatting(app, t, {
			note: plan(),
			manuscript: plan({ spaces: 5, notes: 2 }),
		});
		expect(scopeList()?.value).toBe('manuscript');
		expect(button('yes').disabled).toBe(false);
		choose('note');
		expect(paragraphs()).toEqual(['manuscript.format.about', 'manuscript.format.none']);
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
		const answer = confirmOneClickFormatting(app, t, {
			note: null,
			manuscript: plan({ lineBreaks: 5, notes: 2 }),
		});
		expect(scopeList()).toBeNull();
		expect(paragraphs()).toContain('modal.format.lineBreaks {"count":5}');
		expect(paragraphs()).toContain('modal.format.notes {"count":2}');
		button('cancel').click();
		await expect(answer).resolves.toBeNull();

		const dismissed = confirmOneClickFormatting(app, t, {
			note: plan({ lineBreaks: 1, notes: 1 }),
			manuscript: plan({ lineBreaks: 5, notes: 2 }),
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
	const format = (): Promise<void> =>
		(view as unknown as { formatInOneClick(): Promise<void> }).formatInOneClick();
	return {
		format,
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

describe('one-click formatting in the stream', () => {
	it('formats the note being written in as one edit of its editor, and leaves the others', async () => {
		const page = stream({
			One: { body: 'First. \nSecond.\n\n\nThe  third.', editing: true },
			Two: { body: 'Alpha.\nBeta.' },
		});
		const formatting = page.format();
		await settle();
		// Both scopes were counted before the dialog opened, each kind by itself.
		expect(scopeList()?.value).toBe('note');
		expect(paragraphs()).toEqual([
			'manuscript.format.about',
			'modal.format.lead',
			'modal.format.lineBreaks {"count":1}',
			'modal.format.blankLines {"count":1}',
			'modal.format.spaces {"count":1}',
			'modal.streamReplace.undo',
		]);
		button('yes').click();
		await formatting;
		// The row of spaces inside the last paragraph is the author's, and stays.
		expect(page.held('One')).toBe('First.\n\nSecond.\n\nThe  third.');
		// One edit of three changes: the space, the break and the blank line.
		expect(page.edits).toEqual([{ path: page.path('One'), count: 3 }]);
		// Undo's to take back, so nothing was written past the editor.
		expect(page.saves).toEqual([]);
		expect(page.body('Two')).toBe('Alpha.\nBeta.');
		expect(notices).toEqual(['manuscript.format.doneOne {"notes":1}']);
		expect(page.reconcile).toHaveBeenCalledTimes(1);
	});

	it('formats the whole manuscript: the editor’s note as an edit, every other note in one write', async () => {
		const page = stream({
			One: { body: 'First.\nSecond.', editing: true },
			Two: { body: 'Alpha.\nBeta.  \n\n\n\nGamma. ', mounted: true },
			Three: { body: 'Already.\n\nSpaced.' },
			Four: { body: '- a  list\n- of two\n\nThen  prose.\nAnd more.' },
		});
		const formatting = page.format();
		await settle();
		choose('manuscript');
		expect(paragraphs()).toEqual([
			'manuscript.format.about',
			'modal.format.lead',
			'modal.format.lineBreaks {"count":3}',
			'modal.format.blankLines {"count":2}',
			'modal.format.spaces {"count":2}',
			'modal.format.notes {"count":3}',
			'modal.format.undoEditing',
		]);
		button('yes').click();
		await formatting;
		expect(page.held('One')).toBe('First.\n\nSecond.');
		expect(page.saves).toEqual([
			{ path: page.path('Two'), body: 'Alpha.\n\nBeta.\n\nGamma.' },
			{ path: page.path('Four'), body: '- a  list\n- of two\n\nThen  prose.\n\nAnd more.' },
		]);
		// The note on the page is drawn again from what was written.
		expect(page.redrawn).toEqual([page.path('Two')]);
		expect(page.mounted.get(page.path('Two'))?.text.body).toBe('Alpha.\n\nBeta.\n\nGamma.');
		expect(page.body('Three')).toBe('Already.\n\nSpaced.');
		expect(notices).toEqual(['manuscript.format.done {"notes":3}']);
	});

	it('formats a note that opens with a scene break, in the editor and in the vault', async () => {
		// A chapter cut just above a break: the note's text opens with the line of dashes.
		const page = stream({
			One: { body: '---\nThe second scene began.\nIt went on.', editing: true },
			Two: { body: '---\nAlpha.\nBeta.\n\n---\n\nGamma.\nDelta.' },
		});
		const formatting = page.format();
		await settle();
		expect(paragraphs()).toEqual([
			'manuscript.format.about',
			'modal.format.lead',
			'modal.format.lineBreaks {"count":1}',
			'modal.streamReplace.undo',
		]);
		choose('manuscript');
		expect(paragraphs()).toEqual([
			'manuscript.format.about',
			'modal.format.lead',
			'modal.format.lineBreaks {"count":3}',
			'modal.format.notes {"count":2}',
			'modal.format.undoEditing',
		]);
		button('yes').click();
		await formatting;
		expect(page.held('One')).toBe('---\nThe second scene began.\n\nIt went on.');
		expect(page.edits).toEqual([{ path: page.path('One'), count: 1 }]);
		// The second line of dashes closes nothing: the prose on both sides of it is formatted.
		expect(page.saves).toEqual([{ path: page.path('Two'), body: '---\nAlpha.\n\nBeta.\n\n---\n\nGamma.\n\nDelta.' }]);
		expect(notices).toEqual(['manuscript.format.done {"notes":2}']);
	});

	it('changes nothing when the dialog is declined', async () => {
		const page = stream({ One: { body: 'First.\nSecond.', editing: true } });
		const formatting = page.format();
		await settle();
		button('cancel').click();
		await formatting;
		expect(page.held('One')).toBe('First.\nSecond.');
		expect(page.edits).toEqual([]);
		expect(page.saves).toEqual([]);
		expect(notices).toEqual([]);
		expect(page.reconcile).not.toHaveBeenCalled();
	});

	it('says so, and opens no dialog, where there is nothing to format', async () => {
		const page = stream({
			One: { body: 'First.\n\nSecond.', editing: true },
			Two: { body: '# Title  \n\n- a  \n- b' },
		});
		await page.format();
		expect(opened).toEqual([]);
		expect(notices).toEqual(['manuscript.format.none']);
	});

	it('passes over a note that may not be written, in the count and in the writing', async () => {
		const page = stream({
			One: { body: 'First.\nSecond.', mounted: true },
			Locked: { body: 'Kept.\nAs it is.', readOnly: true },
			Three: { body: 'Alpha.\nBeta.' },
		}, { active: `${ROOT}/One.md` });
		const formatting = page.format();
		await settle();
		choose('manuscript');
		expect(paragraphs()).toContain('modal.format.lineBreaks {"count":2}');
		expect(paragraphs()).toContain('modal.format.notes {"count":2}');
		// No editor is open, so no note's formatting can be undone.
		expect(paragraphs()).toContain('modal.streamReplaceAll.noUndo');
		button('yes').click();
		await formatting;
		expect(page.saves.map((save) => save.path)).toEqual([page.path('One'), page.path('Three')]);
		expect(page.body('Locked')).toBe('Kept.\nAs it is.');
	});

	it('does nothing at all in a manuscript that may not be written', async () => {
		const page = stream({ One: { body: 'First.\nSecond.', mounted: true } }, { readOnly: true });
		await page.format();
		expect(opened).toEqual([]);
		expect(notices).toEqual([]);
		expect(page.host.readManuscriptSegment).not.toHaveBeenCalled();
	});

	it('counts the marks formatting breaks: the ones a change reaches into', async () => {
		const body = 'She waited.\nHe came.  \nThey left.';
		const page = stream({ One: { body, editing: true } });
		const mark = (words: string, family: 'revision' | 'foreshadowing'): void => {
			const from = body.indexOf(words);
			page.marked.push({
				path: page.path('One'),
				family,
				kind: 'replace',
				from,
				to: from + words.length,
				originalText: words,
				...passageContext(body, from, from + words.length),
			});
		};
		// Across a break that is doubled, into the spaces a paragraph ends in, and clear of both.
		mark('waited.\nHe', 'revision');
		mark('came.  ', 'foreshadowing');
		mark('They', 'foreshadowing');
		const formatting = page.format();
		await settle();
		expect(paragraphs()).toEqual([
			'manuscript.format.about',
			'modal.format.lead',
			'modal.format.lineBreaks {"count":2}',
			'modal.format.spaces {"count":1}',
			'modal.format.marked',
			'modal.streamReplace.revisionsOne {"count":1}',
			'modal.streamReplace.occurrencesOne {"count":1}',
			'modal.streamReplace.undo',
		]);
		button('cancel').click();
		await formatting;
	});

	it('offers only the whole manuscript where the stream stands on no note', async () => {
		const page = stream({ One: { body: 'First.\nSecond.' } }, { active: null });
		const formatting = page.format();
		await settle();
		expect(scopeList()).toBeNull();
		button('yes').click();
		await formatting;
		expect(page.saves).toEqual([{ path: page.path('One'), body: 'First.\n\nSecond.' }]);
		expect(notices).toEqual(['manuscript.format.doneOne {"notes":1}']);
	});
});
