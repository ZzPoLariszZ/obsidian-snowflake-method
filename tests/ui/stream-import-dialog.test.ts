// @vitest-environment happy-dom

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { installObsidianDom } from '../helpers/obsidian-dom';

interface OpenedDialog {
	modalEl: HTMLElement;
	titleEl: HTMLElement;
	contentEl: HTMLElement;
	close(): void;
}

const { opened } = vi.hoisted(() => ({ opened: [] as unknown[] }));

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
	interface TextLike {
		inputEl: HTMLInputElement;
		setPlaceholder(value: string): TextLike;
		setValue(value: string): TextLike;
		onChange(handler: (value: string) => void): TextLike;
	}
	/** A row as the app lays one out: its name, and the place its control stands in. */
	class Setting {
		readonly settingEl: HTMLElement;
		readonly nameEl: HTMLElement;
		readonly controlEl: HTMLElement;
		constructor(container: HTMLElement) {
			this.settingEl = container.createDiv({ cls: 'setting-item' });
			this.nameEl = this.settingEl.createDiv({ cls: 'setting-item-name' });
			this.controlEl = this.settingEl.createDiv({ cls: 'setting-item-control' });
		}
		setName(name: string): this {
			this.nameEl.textContent = name;
			return this;
		}
		addText(build: (component: TextLike) => void): this {
			const inputEl = this.controlEl.createEl('input');
			const component: TextLike = {
				inputEl,
				setPlaceholder: () => component,
				setValue: (value) => {
					inputEl.value = value;
					return component;
				},
				onChange: () => component,
			};
			build(component);
			return this;
		}
	}
	/** A yes or no with a real box to press, which flips and says so as the app's does. */
	class ToggleComponent {
		readonly toggleEl: HTMLElement;
		private value = false;
		private handler: ((value: boolean) => void) | null = null;
		constructor(container: HTMLElement) {
			this.toggleEl = container.createDiv({ cls: 'checkbox-container' });
			this.toggleEl.addEventListener('click', () => {
				this.setValue(!this.value);
				this.handler?.(this.value);
			});
		}
		setValue(value: boolean): this {
			this.value = value;
			this.toggleEl.classList.toggle('is-enabled', value);
			return this;
		}
		onChange(handler: (value: boolean) => void): this {
			this.handler = handler;
			return this;
		}
	}
	return {
		...runtime,
		Modal,
		Setting,
		ToggleComponent,
		FuzzySuggestModal: class extends Modal {},
		SuggestModal: class extends Modal {},
		Notice: class {},
	};
});

import { TFile, type App } from 'obsidian';

import { compileChapterNumbering, type ChapterNumbering, type NumberedNote } from '../../src/domain';
import type { StreamImportKind, StreamImportPlan } from '../../src/ui/explorer-import';
import {
	promptForStreamImport,
	type StreamImportChoice,
	type StreamImportPrompt,
	type Translate,
} from '../../src/ui/modals';
// The framework's suggest as the tests know it, which keeps the one built last.
import { AbstractInputSuggest } from '../helpers/obsidian-runtime';

const app = {} as App;
/** Each string as its key and what it was given, so a test reads which sentence was said. */
const t: Translate = (key, vars) =>
	vars === undefined ? key : `${key} ${JSON.stringify(vars)}`;

async function settle(): Promise<void> {
	for (let turn = 0; turn < 40; turn += 1) await Promise.resolve();
}

const dialog = (): OpenedDialog => {
	const last = opened[opened.length - 1];
	if (last === undefined) throw new Error('No dialog was opened.');
	return last as OpenedDialog;
};

/** The yes or no rows the dialog drew, each as its words and whether it stands on. */
const ticks = (): { text: string; on: boolean; press(): void }[] =>
	[...dialog().contentEl.querySelectorAll<HTMLElement>('.snowflake-method-renumber-row')].map(
		(row) => {
			const box = row.querySelector<HTMLElement>('.checkbox-container');
			if (box === null) throw new Error('The row has no toggle.');
			return {
				text: row.querySelector('.snowflake-method-renumber-label')?.textContent ?? '',
				on: box.classList.contains('is-enabled'),
				press: () => {
					box.click();
				},
			};
		},
	);

const tick = (key: string): { text: string; on: boolean; press(): void } => {
	const found = ticks().find(({ text }) => text.startsWith(key));
	if (found === undefined) throw new Error(`The dialog has no ${key} row.`);
	return found;
};

const button = (cls: string): HTMLButtonElement => {
	const found = dialog().modalEl.querySelector<HTMLButtonElement>(`button.${cls}`);
	if (found === null) throw new Error(`The dialog has no ${cls} button.`);
	return found;
};

/** The dialog's Cancel, the button of the footer that carries no mark of its own. */
const cancelButton = (): HTMLButtonElement => {
	const found = [...dialog().modalEl.querySelectorAll<HTMLButtonElement>('.snowflake-method-modal-actions button')].find(
		(each) => each.textContent === 'common.cancel',
	);
	if (found === undefined) throw new Error('The dialog has no Cancel.');
	return found;
};

/** Closes the dialog by its Cancel. */
const cancel = (): void => {
	cancelButton().click();
};

/** The rows of the account of the selection: what each says, its count, and whether it is left behind. */
const coming = (): string[] =>
	[...dialog().contentEl.querySelectorAll<HTMLElement>('.snowflake-method-stream-import-comes-row')].map(
		(row) =>
			[
				row.querySelector('.snowflake-method-stream-import-comes-label')?.textContent ?? '',
				row.querySelector('.snowflake-method-stream-import-comes-count')?.textContent ?? '',
				...(row.classList.contains('is-left') ? ['left'] : []),
			].join(' | '),
	);

const text = (cls: string): string => dialog().contentEl.querySelector(`.${cls}`)?.textContent ?? '';

/** The names of the form's rows, top to bottom. */
const fieldNames = (): string[] =>
	[...dialog().contentEl.querySelectorAll('.setting-item-name')].map((el) => el.textContent ?? '');

interface PlaceRow {
	value: string;
	label: string;
}
/** The place list, through the doors the framework uses. */
interface PlaceList {
	getSuggestions(query: string): (PlaceRow | { more: number })[];
	selectSuggestion(row: PlaceRow): void;
}
const places = (): PlaceList => AbstractInputSuggest.latest as unknown as PlaceList;
const placeRows = (query = ''): PlaceRow[] =>
	places()
		.getSuggestions(query)
		.filter((row): row is PlaceRow => 'value' in row);
const choosePlace = (value: string): void => {
	const row = placeRows().find((candidate) => candidate.value === value);
	if (row === undefined) throw new Error(`The list has no place ${value}.`);
	places().selectSuggestion(row);
};
const placeBox = (): HTMLInputElement => {
	const input = dialog().contentEl.querySelector<HTMLInputElement>('.snowflake-method-option-picker-input');
	if (input === null) throw new Error('The form has no place field.');
	return input;
};

const fileAt = (path: string): TFile => {
	const name = path.slice(path.lastIndexOf('/') + 1);
	return Object.assign(new TFile(), { path, name, basename: name.replace(/\.[^.]+$/u, ''), extension: 'md' });
};

const planOf = (
	entries: readonly [StreamImportKind, string][],
	rest: { skipped?: number; inStream?: number } = {},
): StreamImportPlan => ({
	entries: entries.map(([kind, path]) => ({ kind, file: fileAt(path) })),
	skipped: rest.skipped ?? 0,
	inStream: rest.inStream ?? 0,
});

const english = (): ChapterNumbering => {
	const numbering = compileChapterNumbering({ style: 'english', rules: [] });
	if (numbering === null) throw new Error('The English preset is a rule.');
	return numbering;
};

const STREAM: NumberedNote[] = [
	{ path: 'Novel/50_Manuscript/Chapter 1 Dawn.md', title: 'Chapter 1 Dawn' },
	{ path: 'Novel/50_Manuscript/Chapter 2 Noon.md', title: 'Chapter 2 Noon' },
	{ path: 'Novel/50_Manuscript/Chapter 3 Dusk.md', title: 'Chapter 3 Dusk' },
];

/** What the dialog opens with where a test says nothing else: two notes from outside, no numbering. */
const prompted = (prompt: Partial<StreamImportPrompt> = {}): StreamImportPrompt => ({
	project: 'Novel',
	notes: STREAM,
	plan: planOf([
		['loose', 'Inbox/Storm.md'],
		['loose', 'Inbox/Calm.md'],
	]),
	numbering: null,
	...prompt,
});

/**
 * Opens the dialog over a run that ends at once, and answers with the
 * choice the run was given, or with null where the dialog closed without
 * running anything.
 */
function asking(prompt: Partial<StreamImportPrompt> = {}): Promise<StreamImportChoice | null> {
	const given: StreamImportChoice[] = [];
	return promptForStreamImport(app, t, prompted(prompt), (choice) => {
		given.push(choice);
		return Promise.resolve();
	}).then(() => given[0] ?? null);
}

/** A run the test ends itself, with the choices it was started on. */
function heldRun(): {
	choices: StreamImportChoice[];
	start: (choice: StreamImportChoice) => Promise<void>;
	end: () => void;
	fail: (error: Error) => void;
} {
	const choices: StreamImportChoice[] = [];
	let end: () => void = () => undefined;
	let fail: (error: Error) => void = () => undefined;
	const over = new Promise<void>((resolve, reject) => {
		end = resolve;
		fail = reject;
	});
	return {
		choices,
		start: (choice) => {
			choices.push(choice);
			return over;
		},
		end: () => {
			end();
		},
		fail: (error) => {
			fail(error);
		},
	};
}

beforeAll(() => {
	installObsidianDom(window);
});

afterEach(() => {
	for (const each of opened.splice(0)) (each as OpenedDialog).modalEl.remove();
});

describe('the import dialog', () => {
	it('names its fields, shows the project in a box that cannot be typed in, and opens on the end of the stream', async () => {
		const answer = asking();
		expect(dialog().titleEl.textContent).toBe('modal.streamImport.title');
		expect(fieldNames()).toEqual([
			'modal.streamImport.project',
			'modal.streamImport.place',
			'modal.streamImport.comes',
		]);
		const project = dialog().contentEl.querySelector<HTMLInputElement>('.setting-item-control > input');
		expect(project?.value).toBe('Novel');
		expect(project?.readOnly).toBe(true);
		expect(placeBox().value).toBe('modal.streamImport.place.end');
		expect(button('mod-cta').textContent).toBe('modal.streamImport.submit {"count":2}');
		expect(button('mod-cta').disabled).toBe(false);
		expect(text('snowflake-method-stream-import-note')).toBe('modal.streamImport.keeps {"count":2}');

		button('mod-cta').click();
		expect(await answer).toEqual({ placement: { atEnd: true }, records: false, renumber: false });
	});

	it('offers either end and a place after every note of the stream, and answers with the one chosen', async () => {
		const answer = asking();
		expect(placeRows()).toEqual([
			{ value: 'start', label: 'modal.streamImport.place.start' },
			{ value: 'end', label: 'modal.streamImport.place.end' },
			...STREAM.map((note) => ({
				value: `after:${note.path}`,
				label: `modal.streamImport.place.after {"name":"${note.title}"}`,
			})),
		]);
		choosePlace(`after:${STREAM[1]?.path ?? ''}`);
		expect(placeBox().value).toBe('modal.streamImport.place.after {"name":"Chapter 2 Noon"}');
		button('mod-cta').click();
		expect(await answer).toEqual({
			placement: { after: 'Novel/50_Manuscript/Chapter 2 Noon.md' },
			records: false,
			renumber: false,
		});

		const start = asking();
		choosePlace('start');
		button('mod-cta').click();
		expect((await start)?.placement).toEqual({ atStart: true });
	});

	it('shows a long stream in part, and says how much more there is to find by typing', async () => {
		const notes = Array.from({ length: 450 }, (_unused, index) => ({
			path: `Novel/50_Manuscript/Chapter ${index + 1}.md`,
			title: `Chapter ${index + 1}`,
		}));
		const answer = asking({ notes });
		const rows = places().getSuggestions('');
		// Two hundred rows, then the count of what was left out.
		expect(rows.filter((row) => 'value' in row)).toHaveLength(200);
		expect(rows[rows.length - 1]).toMatchObject({ more: 252 });
		cancel();
		expect(await answer).toBeNull();
	});

	it('counts what the selection holds by what each note is, the notes that come above what is left behind', async () => {
		const answer = asking({
			plan: planOf(
				[
					['picked', 'Inbox/One.md'],
					['picked', 'Inbox/Two.md'],
					['manuscript', 'Other/50_Manuscript/Ch.md'],
					['loose', 'Inbox/Sub/Idea.md'],
					['record', 'Other/40_Scene/Card.md'],
				],
				{ inStream: 3, skipped: 1 },
			),
		});
		expect(coming()).toEqual([
			'modal.streamImport.comes.picked | modal.streamImport.count.notes {"count":2}',
			'modal.streamImport.comes.manuscript | modal.streamImport.count.notesOne {"count":1}',
			'modal.streamImport.comes.loose | modal.streamImport.count.notesOne {"count":1}',
			'modal.streamImport.comes.inStream | modal.streamImport.count.notes {"count":3} | left',
			'modal.streamImport.comes.skipped | modal.streamImport.count.filesOne {"count":1} | left',
		]);
		cancel();
		expect(await answer).toBeNull();
	});

	it('names a lone note picked by name instead of counting it', async () => {
		const answer = asking({ plan: planOf([['picked', 'Novel/40_Scene/Card.md']]) });
		expect(coming()).toEqual(['Card | modal.streamImport.count.notesOne {"count":1}']);
		expect(ticks()).toEqual([]);
		expect(button('mod-cta').textContent).toBe('modal.streamImport.submitOne {"count":1}');
		expect(text('snowflake-method-stream-import-note')).toBe('modal.streamImport.keepsOne {"count":1}');
		button('mod-cta').click();
		expect(await answer).toEqual({ placement: { atEnd: true }, records: false, renumber: false });
	});

	it('holds a folder’s records back behind a switch that starts off, and counts them on the button once it is on', async () => {
		const answer = asking({
			plan: planOf([
				['loose', 'Other/Loose/Idea.md'],
				['record', 'Other/40_Scene/Card.md'],
				['record', 'Other/00_System/Metadata.md'],
			]),
		});
		const records = tick('modal.streamImport.records');
		expect(records.text).toBe('modal.streamImport.records {"count":2}');
		expect(records.on).toBe(false);
		expect(button('mod-cta').textContent).toBe('modal.streamImport.submitOne {"count":1}');

		records.press();
		expect(tick('modal.streamImport.records').on).toBe(true);
		expect(button('mod-cta').textContent).toBe('modal.streamImport.submit {"count":3}');
		expect(text('snowflake-method-stream-import-note')).toBe('modal.streamImport.keeps {"count":3}');
		button('mod-cta').click();
		expect(await answer).toEqual({ placement: { atEnd: true }, records: true, renumber: false });
	});

	it('says there is nothing to bring, its button dimmed, and wakes it when the records are asked for', async () => {
		const answer = asking({
			plan: planOf([['record', 'Novel/40_Scene/Card.md']], { inStream: 4 }),
		});
		// Nothing comes as the switches stand: the stream's own notes are left, and the record is held back.
		expect(coming()).toEqual(['modal.streamImport.comes.inStream | modal.streamImport.count.notes {"count":4} | left']);
		expect(button('mod-cta').disabled).toBe(true);
		expect(button('mod-cta').textContent).toBe('modal.streamImport.confirm');
		expect(text('snowflake-method-stream-import-note')).toBe('modal.streamImport.nothing');
		// A press on the dimmed button answers nothing and leaves the dialog up.
		button('mod-cta').click();
		await settle();
		expect(dialog().modalEl.isConnected).toBe(true);

		tick('modal.streamImport.recordsOne').press();
		expect(button('mod-cta').disabled).toBe(false);
		expect(button('mod-cta').textContent).toBe('modal.streamImport.submitOne {"count":1}');
		button('mod-cta').click();
		expect(await answer).toEqual({ placement: { atEnd: true }, records: true, renumber: false });
	});

	it('has a row of its own for a selection that holds nothing at all', async () => {
		const answer = asking({ plan: planOf([]) });
		expect(coming()).toEqual(['modal.streamImport.comes.none | modal.streamImport.count.notes {"count":0} | left']);
		expect(ticks()).toEqual([]);
		expect(button('mod-cta').disabled).toBe(true);
		cancel();
		expect(await answer).toBeNull();
	});
});

describe('the import dialog’s numbering switch', () => {
	const detail = (): string => text('snowflake-method-stream-import-option-detail');
	const offered = (): boolean =>
		dialog().contentEl.querySelector('.snowflake-method-stream-import-option')?.classList.contains('is-empty') === false;

	it('is offered where the count runs without a break, on from the start, and says what the run would take', async () => {
		const answer = asking({ numbering: english() });
		expect(offered()).toBe(true);
		const renumber = tick('modal.streamImport.renumber');
		expect(renumber.on).toBe(true);
		// At the end the run follows chapter three, and no note is after it to move.
		expect(detail()).toBe('modal.streamImport.renumber.takes {"first":"Chapter 4","last":"Chapter 5"}');
		button('mod-cta').click();
		expect(await answer).toEqual({ placement: { atEnd: true }, records: false, renumber: true });
	});

	it('follows the place chosen, counting the notes after the run that move up', async () => {
		const answer = asking({ numbering: english() });
		choosePlace(`after:${STREAM[0]?.path ?? ''}`);
		// One line of the language's own joining: the words for what moves carry what is taken.
		expect(detail()).toBe(
			'modal.streamImport.renumber.moves {"count":2,"taken":"modal.streamImport.renumber.takes {\\"first\\":\\"Chapter 2\\",\\"last\\":\\"Chapter 3\\"}"}',
		);
		choosePlace('start');
		expect(detail()).toBe(
			'modal.streamImport.renumber.moves {"count":3,"taken":"modal.streamImport.renumber.takes {\\"first\\":\\"Chapter 1\\",\\"last\\":\\"Chapter 2\\"}"}',
		);
		choosePlace(`after:${STREAM[1]?.path ?? ''}`);
		expect(detail()).toBe(
			'modal.streamImport.renumber.movesOne {"count":1,"taken":"modal.streamImport.renumber.takes {\\"first\\":\\"Chapter 3\\",\\"last\\":\\"Chapter 4\\"}"}',
		);
		cancel();
		expect(await answer).toBeNull();
	});

	it('says one number for one note, and follows the records switch', async () => {
		const answer = asking({
			numbering: english(),
			plan: planOf([
				['loose', 'Other/Loose/Idea.md'],
				['record', 'Other/40_Scene/Card.md'],
			]),
		});
		expect(detail()).toBe('modal.streamImport.renumber.takesOne {"first":"Chapter 4"}');
		tick('modal.streamImport.recordsOne').press();
		expect(detail()).toBe('modal.streamImport.renumber.takes {"first":"Chapter 4","last":"Chapter 5"}');
		cancel();
		expect(await answer).toBeNull();
	});

	it('answers with what the author set it to, and keeps that through a change of place', async () => {
		const answer = asking({ numbering: english() });
		tick('modal.streamImport.renumber').press();
		expect(tick('modal.streamImport.renumber').on).toBe(false);
		choosePlace('start');
		// The row is drawn again for the new place, still off.
		expect(tick('modal.streamImport.renumber').on).toBe(false);
		button('mod-cta').click();
		expect(await answer).toEqual({ placement: { atStart: true }, records: false, renumber: false });
	});

	it('says what the run would take only while the switch stands on, the line keeping its room', async () => {
		const answer = asking({ numbering: english() });
		const said = (): boolean =>
			dialog()
				.contentEl.querySelector('.snowflake-method-stream-import-option-detail')
				?.classList.contains('is-off') === false;
		expect(said()).toBe(true);
		tick('modal.streamImport.renumber').press();
		// Off, no name changes: the line is marked unsaid, and stays in the dialog so nothing moves.
		expect(said()).toBe(false);
		expect(detail()).toBe('modal.streamImport.renumber.takes {"first":"Chapter 4","last":"Chapter 5"}');
		// Drawn again for another place, it is still unsaid.
		choosePlace('start');
		expect(said()).toBe(false);
		tick('modal.streamImport.renumber').press();
		expect(said()).toBe(true);
		cancel();
		expect(await answer).toBeNull();
	});

	it('is not offered while numbering is off, in a count with a break in it, or where nothing is numbered', async () => {
		const off = asking();
		expect(offered()).toBe(false);
		expect(ticks()).toEqual([]);
		button('mod-cta').click();
		expect((await off)?.renumber).toBe(false);

		const broken = asking({
			numbering: english(),
			notes: [...STREAM, { path: 'Novel/50_Manuscript/Chapter 9 Night.md', title: 'Chapter 9 Night' }],
		});
		expect(offered()).toBe(false);
		expect(ticks()).toEqual([]);
		button('mod-cta').click();
		// The switch stood on unseen; a count that takes no run is never asked to.
		expect((await broken)?.renumber).toBe(false);

		const unnumbered = asking({
			numbering: english(),
			notes: [{ path: 'Novel/50_Manuscript/Draft.md', title: 'Draft' }],
		});
		expect(offered()).toBe(false);
		cancel();
		expect(await unnumbered).toBeNull();
	});

	it('is offered in an empty manuscript, the run starting the count', async () => {
		const answer = asking({ numbering: english(), notes: [] });
		expect(offered()).toBe(true);
		expect(detail()).toBe('modal.streamImport.renumber.takes {"first":"Chapter 1","last":"Chapter 2"}');
		expect(placeRows().map((row) => row.value)).toEqual(['start', 'end']);
		button('mod-cta').click();
		expect(await answer).toEqual({ placement: { atEnd: true }, records: false, renumber: true });
	});

	it('is not offered while there is nothing to bring', async () => {
		const answer = asking({ numbering: english(), plan: planOf([['record', 'Novel/40_Scene/Card.md']]) });
		expect(offered()).toBe(false);
		tick('modal.streamImport.recordsOne').press();
		expect(offered()).toBe(true);
		expect(detail()).toBe('modal.streamImport.renumber.takesOne {"first":"Chapter 4"}');
		cancel();
		expect(await answer).toBeNull();
	});
});

describe('the import dialog over notes that lie in the stream’s folder', () => {
	const [DAWN, NOON, DUSK] = STREAM.map((note) => note.path) as [string, string, string];
	const STRAY = 'Novel/50_Manuscript/Stray.md';
	const detail = (): string => text('snowflake-method-stream-import-option-detail');
	const offered = (): boolean =>
		dialog().contentEl.querySelector('.snowflake-method-stream-import-option')?.classList.contains('is-empty') === false;
	/** The closing line, and whether it takes any room. */
	const closing = (): { said: string; shown: boolean } => {
		const el = dialog().contentEl.querySelector('.snowflake-method-stream-import-note');
		return { said: el?.textContent ?? '', shown: el?.classList.contains('is-empty') === false };
	};

	it('is a move in its title and on its button over the stream’s own notes alone, with nothing said of originals', async () => {
		const answer = asking({ plan: planOf([['stream', DUSK]]) });
		expect(dialog().titleEl.textContent).toBe('modal.streamImport.moveTitle');
		// The field that counts the notes is named for a move as well.
		expect(fieldNames()).toEqual([
			'modal.streamImport.project',
			'modal.streamImport.place',
			'modal.streamImport.moveComes',
		]);
		// What becomes of the note is said in its row: it is not named as a copy would be.
		expect(coming()).toEqual(['modal.streamImport.comes.stream | modal.streamImport.count.notesOne {"count":1}']);
		expect(button('mod-cta').textContent).toBe('modal.streamImport.moveSubmitOne {"count":1}');
		// Nothing is copied, so no original stays behind and nothing is beyond taking back.
		expect(closing()).toEqual({ said: '', shown: false });
		button('mod-cta').click();
		expect(await answer).toEqual({ placement: { atEnd: true }, records: false, renumber: false });

		const two = asking({ plan: planOf([['stream', DAWN], ['stream', DUSK]], { skipped: 1 }) });
		expect(dialog().titleEl.textContent).toBe('modal.streamImport.moveTitle');
		expect(button('mod-cta').textContent).toBe('modal.streamImport.moveSubmit {"count":2}');
		cancel();
		expect(await two).toBeNull();
	});

	it('leaves the notes being moved out of the places to move them to', async () => {
		const answer = asking({ plan: planOf([['stream', NOON]]) });
		expect(placeRows().map((row) => row.value)).toEqual(['start', 'end', `after:${DAWN}`, `after:${DUSK}`]);
		cancel();
		expect(await answer).toBeNull();
	});

	it('counts the notes that come as themselves apart from the copies, and says of the copies alone that the originals stay', async () => {
		const answer = asking({
			plan: planOf([
				['stream', DAWN],
				['unlisted', STRAY],
				['picked', 'Inbox/One.md'],
				['loose', 'Inbox/Sub/Idea.md'],
			]),
		});
		// Something is brought in, so it is an import that moves a note along the way.
		expect(dialog().titleEl.textContent).toBe('modal.streamImport.title');
		expect(fieldNames()[2]).toBe('modal.streamImport.comes');
		expect(coming()).toEqual([
			'modal.streamImport.comes.stream | modal.streamImport.count.notesOne {"count":1}',
			'modal.streamImport.comes.unlisted | modal.streamImport.count.notesOne {"count":1}',
			'modal.streamImport.comes.picked | modal.streamImport.count.notesOne {"count":1}',
			'modal.streamImport.comes.loose | modal.streamImport.count.notesOne {"count":1}',
		]);
		expect(button('mod-cta').textContent).toBe('modal.streamImport.submit {"count":4}');
		expect(closing()).toEqual({ said: 'modal.streamImport.keeps {"count":2}', shown: true });
		// The note moved is still no place for the run.
		expect(placeRows().map((row) => row.value)).toEqual(['start', 'end', `after:${NOON}`, `after:${DUSK}`]);
		cancel();
		expect(await answer).toBeNull();
	});

	it('says of a note taken in as itself that it cannot be taken out again, and keeps it an import', async () => {
		const answer = asking({ plan: planOf([['unlisted', STRAY]]) });
		expect(dialog().titleEl.textContent).toBe('modal.streamImport.title');
		expect(coming()).toEqual(['modal.streamImport.comes.unlisted | modal.streamImport.count.notesOne {"count":1}']);
		expect(button('mod-cta').textContent).toBe('modal.streamImport.submitOne {"count":1}');
		expect(closing()).toEqual({ said: 'modal.streamImport.joinsOne {"count":1}', shown: true });
		// Every note of the stream is a place for it: it is none of them yet.
		expect(placeRows()).toHaveLength(2 + STREAM.length);
		cancel();
		expect(await answer).toBeNull();

		const withMove = asking({ plan: planOf([['unlisted', STRAY], ['unlisted', 'Novel/50_Manuscript/Vol/Lost.md'], ['stream', DUSK]]) });
		expect(closing()).toEqual({ said: 'modal.streamImport.joins {"count":2}', shown: true });
		cancel();
		expect(await withMove).toBeNull();
	});

	it('offers the numbers only where the move changes one, and counts the neighbours without saying which way they go', async () => {
		const answer = asking({ numbering: english(), plan: planOf([['stream', DUSK]]) });
		// At the end the third chapter stands where it stood: no name changes, so there is nothing to offer.
		expect(offered()).toBe(false);
		expect(ticks()).toEqual([]);
		choosePlace(`after:${DAWN}`);
		// There it is the second chapter, and the old second is the third.
		expect(offered()).toBe(true);
		expect(tick('modal.streamImport.renumber').on).toBe(true);
		expect(detail()).toBe(
			'modal.streamImport.renumber.othersOne {"count":1,"taken":"modal.streamImport.renumber.takesOne {\\"first\\":\\"Chapter 2\\"}"}',
		);
		choosePlace('start');
		expect(detail()).toBe(
			'modal.streamImport.renumber.others {"count":2,"taken":"modal.streamImport.renumber.takesOne {\\"first\\":\\"Chapter 1\\"}"}',
		);
		button('mod-cta').click();
		expect(await answer).toEqual({ placement: { atStart: true }, records: false, renumber: true });

		// Left where it stood, it is asked to renumber nothing, the switch standing on unseen.
		const still = asking({ numbering: english(), plan: planOf([['stream', DUSK]]) });
		button('mod-cta').click();
		expect(await still).toEqual({ placement: { atEnd: true }, records: false, renumber: false });
	});

	it('offers no numbers for a note that carries none, wherever it goes', async () => {
		const interlude = { path: 'Novel/50_Manuscript/Interlude.md', title: 'Interlude' };
		const answer = asking({
			numbering: english(),
			notes: [...STREAM, interlude],
			plan: planOf([['stream', interlude.path]]),
		});
		for (const place of ['start', `after:${DAWN}`, 'end']) {
			choosePlace(place);
			expect(offered(), place).toBe(false);
		}
		button('mod-cta').click();
		expect((await answer)?.renumber).toBe(false);
	});

	it('numbers a moved note and a new one as one run, and a note taken in like a new one', async () => {
		const answer = asking({
			numbering: english(),
			plan: planOf([
				['loose', 'Inbox/Storm.md'],
				['stream', DUSK],
			]),
		});
		choosePlace(`after:${DAWN}`);
		// The new note is the second and the moved one stays the third: only the old second goes on.
		expect(detail()).toBe(
			'modal.streamImport.renumber.othersOne {"count":1,"taken":"modal.streamImport.renumber.takes {\\"first\\":\\"Chapter 2\\",\\"last\\":\\"Chapter 3\\"}"}',
		);
		cancel();
		expect(await answer).toBeNull();

		const taken = asking({ numbering: english(), plan: planOf([['unlisted', STRAY]]) });
		expect(offered()).toBe(true);
		expect(detail()).toBe('modal.streamImport.renumber.takesOne {"first":"Chapter 4"}');
		choosePlace(`after:${DAWN}`);
		// With no note of the stream moved, the notes after it move up, as after any new note.
		expect(detail()).toBe(
			'modal.streamImport.renumber.moves {"count":2,"taken":"modal.streamImport.renumber.takesOne {\\"first\\":\\"Chapter 2\\"}"}',
		);
		button('mod-cta').click();
		expect(await taken).toEqual({ placement: { after: DAWN }, records: false, renumber: true });
	});

	it('runs the import itself, and stays up over the stream until it has ended', async () => {
		const run = heldRun();
		const closed = promptForStreamImport(app, t, prompted(), run.start);
		const { modalEl } = dialog();
		expect(cancelButton().disabled).toBe(false);
		button('mod-cta').click();
		await settle();
		// The run has the author's choice, and the dialog says it is at work.
		expect(run.choices).toEqual([{ placement: { atEnd: true }, records: false, renumber: false }]);
		expect(button('mod-cta').textContent).toBe('common.working');
		expect(button('mod-cta').disabled).toBe(true);
		expect(modalEl.classList.contains('is-importing')).toBe(true);
		// Nothing closes it meanwhile. Cancel is dimmed, and Escape, the close
		// in the corner and a press outside all ask the dialog to close.
		expect(cancelButton().disabled).toBe(true);
		dialog().close();
		await settle();
		expect(modalEl.isConnected).toBe(true);
		// A second press starts no second run.
		button('mod-cta').click();
		await settle();
		expect(run.choices).toHaveLength(1);

		run.end();
		await closed;
		expect(modalEl.isConnected).toBe(false);
	});

	it('closes on a run that stops, and hands the stop on as the failure it was', async () => {
		const run = heldRun();
		const closed = promptForStreamImport(app, t, prompted(), run.start);
		const { modalEl } = dialog();
		button('mod-cta').click();
		await settle();
		const stop = new Error('disk full');
		run.fail(stop);
		// No form is left offering the same run over a manuscript that changed under it.
		await expect(closed).rejects.toBe(stop);
		expect(modalEl.isConnected).toBe(false);
	});

	it('runs nothing where it is closed without an answer', async () => {
		const run = heldRun();
		const closed = promptForStreamImport(app, t, prompted(), run.start);
		const { modalEl } = dialog();
		cancel();
		await closed;
		expect(run.choices).toEqual([]);
		expect(modalEl.isConnected).toBe(false);
	});
});
