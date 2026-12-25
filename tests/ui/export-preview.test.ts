// @vitest-environment happy-dom

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { installObsidianDom } from '../helpers/obsidian-dom';

interface OpenedDialog {
	modalEl: HTMLElement;
	titleEl: HTMLElement;
	contentEl: HTMLElement;
	scope: { keys: { modifiers: readonly string[] | null; key: string | null; func: (event: KeyboardEvent) => unknown }[] };
	close(): void;
}

const { opened } = vi.hoisted(() => ({ opened: [] as unknown[] }));

vi.mock('obsidian', async (importOriginal) => {
	const runtime = await importOriginal<typeof import('../helpers/obsidian-runtime')>();
	const { dialogRuntime } = await import('../helpers/dialog-runtime');
	return dialogRuntime(runtime, opened);
});

import type { App } from 'obsidian';

import { DEFAULT_WATERMARK_STYLE, type ExportDocument, type PageMarks, type WatermarkStyle } from '../../src/domain';
import type { ImagePreview } from '../../src/ui/export-image';
import { previewImageExport, type ImageExportChoice } from '../../src/ui/export-preview';

const app = {} as App;
/** Each string as its key and what it was given, so a test reads which sentence was said. */
const t = (key: string, vars?: Record<string, string | number>): string =>
	vars === undefined ? key : `${key} ${JSON.stringify(vars)}`;

const BLOCK = 'snowflake-method-export-preview';
/** Where the pane of pictures stands in the window, and how tall it is. */
const VIEW = { top: 100, height: 600 };
/** How tall the note's one picture is where it is kept whole, in the picture's own pixels. */
const TALL = 5000;
const WIDE = 360;
/** The room over each sheet, as the page lays them out, and how tall a part's heading stands. */
const GAP = 30;
const HEAD = 24;
/** How tall a part's waiting sheet stands until there is a guess for it. */
const PENDING = 128;

/** A note as an export hands it over: a line of so many letters, which is what its length is guessed by. */
const noteOf = (title: string, letters = 0): ExportDocument => ({
	title,
	notes: [
		{
			title,
			blocks:
				letters === 0
					? []
					: [
							{
								kind: 'paragraph',
								level: 0,
								gap: 0,
								lines: [{ lead: '', runs: [{ text: 'x'.repeat(letters) }], broken: false }],
							},
						],
		},
	],
	separator: 'blank',
	language: 'en',
	script: 'latin',
});
const note = noteOf('Chapter 1');
/** So many chapters, named in their order. */
const chapters = (count: number): ExportDocument[] =>
	Array.from({ length: count }, (_, at) => noteOf(`Chapter ${String(at + 1)}`));

/** One layout the dialog asked for: whose, at which height, what it was asked to draw since, and how often it was given up. */
interface Shown {
	title: string;
	height: number | null;
	pictures: { width: number; height: number }[];
	painted: { index: number; top: number; tall: number; marks: PageMarks }[];
	released: number;
}

let shows: Shown[];
/** Whether the page can lay the note out, and what a layout waits on before it answers. */
let fails: boolean;
let held: Promise<void> | null;
/** The height each layout was asked for at, and whose it was, in the order they were asked. */
let asked: (number | null)[];
let laid: string[];
/** How tall a note's one picture is where a test says other than the usual. */
let talls: Record<string, number>;

const drawer = {
	preview: async (document: ExportDocument, height: number | null): Promise<ImagePreview> => {
		asked.push(height);
		laid.push(document.title);
		const wait = held;
		if (wait !== null) await wait;
		if (fails) throw new Error('This page has no canvas to draw on.');
		const whole = talls[document.title] ?? TALL;
		// Cut as the drawer cuts: with no height a note is one picture as tall as its text, and with
		// one every picture is that tall, the one of a short note and the several of a long.
		const pictures =
			height === null
				? [{ width: WIDE, height: whole }]
				: Array.from({ length: Math.max(1, Math.ceil(whole / height)) }, () => ({ width: WIDE, height }));
		const mine: Shown = { title: document.title, height, pictures, painted: [], released: 0 };
		shows.push(mine);
		return {
			pictures,
			paint: (index, top, tall, onto, marks) => {
				mine.painted.push({ index, top, tall, marks });
				onto.width = WIDE;
				onto.height = tall;
			},
			release: () => {
				mine.released += 1;
			},
		};
	},
};

const choiceOf = (over: Partial<ImageExportChoice> = {}): ImageExportChoice => ({
	imageHeight: null,
	pageNumbers: true,
	watermark: '',
	author: '',
	watermarkStyle: { ...DEFAULT_WATERMARK_STYLE },
	...over,
});

/** Opens the dialog on some notes, one unless a test says more, and hands back what it answers once it is closed. */
function open(
	over: Partial<ImageExportChoice> = {},
	documents: ExportDocument[] = [note],
): { answer: () => ImageExportChoice | null | undefined } {
	let answered: ImageExportChoice | null | undefined;
	void previewImageExport(app, t, drawer, { documents, choice: choiceOf(over) }).then((choice) => {
		answered = choice;
	});
	return { answer: () => answered };
}

const dialog = (): OpenedDialog => {
	const last = opened[opened.length - 1];
	if (last === undefined) throw new Error('no dialog is open');
	return last as OpenedDialog;
};
const find = <T extends HTMLElement = HTMLElement>(selector: string): T | null =>
	dialog().contentEl.querySelector<T>(selector);
const all = <T extends HTMLElement = HTMLElement>(selector: string): T[] => [
	...dialog().contentEl.querySelectorAll<T>(selector),
];
/** A row by its name, where it is on show, and the first control of a kind in it. */
const rowOf = (name: string): HTMLElement => {
	const found = all(`.${BLOCK}-rows .setting-item`).find(
		(row) => row.querySelector('.setting-item-name')?.textContent === name,
	);
	if (found === undefined) throw new Error(`No row is named ${name}.`);
	return found;
};
const shownRow = (row: HTMLElement): boolean => row.closest('[hidden]') === null;
/** The names of the rows on show, in order. */
const rowNames = (): string[] =>
	all(`.${BLOCK}-rows .setting-item`)
		.filter(shownRow)
		.map((row) => row.querySelector('.setting-item-name')?.textContent ?? '');
const inputOf = (name: string, selector = 'input'): HTMLInputElement => {
	const input = rowOf(name).querySelector<HTMLInputElement>(selector);
	if (input === null) throw new Error(`${name} has no ${selector}.`);
	return input;
};
/** Types into a box as a keyboard does: the whole value, then the event that says so. */
const type = (input: HTMLInputElement, value: string): void => {
	input.value = value;
	input.dispatchEvent(new Event('input'));
};
const press = (name: string): void => {
	rowOf(name).querySelector<HTMLElement>('.checkbox-container')?.click();
};
const resetOf = (name: string): HTMLElement => {
	const button = rowOf(name).querySelector<HTMLElement>('.snowflake-method-presentation-reset');
	if (button === null) throw new Error(`${name} has no way back.`);
	return button;
};
const wordsOf = (name: string): string | undefined =>
	rowOf(name).querySelector('.snowflake-method-answer')?.textContent ?? undefined;
const buttons = (): { cancel: HTMLButtonElement; yes: HTMLButtonElement } => {
	const [cancel, yes] = all<HTMLButtonElement>('.snowflake-method-modal-actions button');
	if (cancel === undefined || yes === undefined) throw new Error('the dialog drew no buttons');
	return { cancel, yes };
};
const captions = (): string[] => all(`.${BLOCK}-caption`).map((caption) => caption.textContent ?? '');
const status = (): string | null => find(`.${BLOCK}-status`)?.textContent ?? null;
/** The parts of the pane, one a note, and what each says over its pictures. */
const sections = (): HTMLElement[] => all(`.${BLOCK}-section`);
const headings = (): string[] =>
	all(`.${BLOCK}-heading`).map((heading) =>
		[...heading.children].map((part) => part.textContent ?? '').join(' | '),
	);
/** Which parts wait to be drawn, by their place. */
const waiting = (): number[] =>
	sections().flatMap((section, at) => (section.querySelector(`.${BLOCK}-pending`) === null ? [] : [at]));
const stage = (): HTMLElement => {
	const found = find(`.${BLOCK}-stage`);
	if (found === null) throw new Error('the dialog has no pane of pictures');
	return found;
};
const tiles = (): HTMLCanvasElement[] => all<HTMLCanvasElement>(`canvas.${BLOCK}-tile`);
const last = (): Shown => {
	const found = shows[shows.length - 1];
	if (found === undefined) throw new Error('nothing was laid out');
	return found;
};
/** What a layout was asked to draw, as "picture:top+tall". */
const painted = (shown: Shown): string[] =>
	shown.painted.map((one) => `${String(one.index)}:${String(one.top)}+${String(one.tall)}`);
/** Lets a moment pass: the timers that have come due, and everything waiting on a promise. */
const pass = async (ms = 0): Promise<void> => {
	await vi.advanceTimersByTimeAsync(ms);
};

/** Scrolls the pane as a hand does, and lets the frame that follows pass. */
const scrollTo = async (top: number): Promise<void> => {
	stage().scrollTop = top;
	stage().dispatchEvent(new Event('scroll'));
	await pass(20);
};

const NAMES = {
	height: 'modal.exportImage.height',
	numbers: 'settings.exportPageNumbers.name',
	author: 'settings.exportAuthor.name',
	watermark: 'settings.exportWatermark.name',
	size: 'settings.exportWatermarkSize.name',
	color: 'settings.exportWatermarkColor.name',
	opacity: 'settings.exportWatermarkOpacity.name',
	rotation: 'settings.exportWatermarkRotation.name',
	density: 'settings.exportWatermarkDensity.name',
};
const LOOK = [NAMES.size, NAMES.color, NAMES.opacity, NAMES.rotation, NAMES.density];

beforeAll(() => {
	installObsidianDom(window);
});

beforeEach(() => {
	vi.useFakeTimers();
	shows = [];
	asked = [];
	laid = [];
	talls = {};
	fails = false;
	held = null;
	// Where the pane and what is in it stand. The parts stand one under another and move up
	// as the pane is scrolled. A part is its heading, where it has one, and then its sheets,
	// each under the room its caption takes. A sheet is shown at half its picture's size, and
	// a waiting sheet as tall as it was guessed, or a little where there is no guess.
	vi.spyOn(window.HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
		this: HTMLElement,
	): DOMRect {
		const box = (top: number, height: number): DOMRect =>
			({ top, bottom: top + height, left: 0, right: WIDE / 2, width: WIDE / 2, height }) as DOMRect;
		if (this.classList.contains(`${BLOCK}-stage`)) return box(VIEW.top, VIEW.height);
		const pane = this.closest<HTMLElement>(`.${BLOCK}-stage`);
		if (pane === null) return box(0, 0);
		const tallOf = (sheet: HTMLElement): number => {
			const shape = sheet.style.getPropertyValue('--snowflake-method-export-preview-shape');
			const tall = Number(shape.split('/')[1] ?? '0');
			return sheet.classList.contains(`${BLOCK}-pending`) ? Math.max(PENDING, tall) : tall / 2;
		};
		let y = VIEW.top - pane.scrollTop;
		for (const section of pane.children) {
			const top = y;
			if (section.querySelector(`.${BLOCK}-heading`) !== null) y += HEAD;
			for (const sheet of section.querySelectorAll<HTMLElement>(`.${BLOCK}-sheet, .${BLOCK}-pending`)) {
				y += GAP;
				if (sheet === this) return box(y, tallOf(sheet));
				y += tallOf(sheet);
			}
			if (section === this) return box(top, y - top);
		}
		return box(0, 0);
	});
});

afterEach(() => {
	for (const modal of opened.splice(0)) {
		const one = modal as OpenedDialog;
		if (one.modalEl.isConnected) one.close();
	}
	vi.restoreAllMocks();
	vi.useRealTimers();
	// Nothing of a dialog is left in the page, whatever a test did.
	expect(document.querySelectorAll(`.${BLOCK}, canvas`)).toHaveLength(0);
});

describe('the dialog an export of pictures opens first', () => {
	it('opens on the choices the settings hold, and draws the note’s pictures before anything is written', async () => {
		const { answer } = open();
		const one = dialog();
		expect(one.titleEl.textContent).toBe('modal.exportImage.title');
		expect(one.modalEl.classList.contains('snowflake-method-dialog')).toBe(true);
		expect(one.modalEl.classList.contains(`${BLOCK}-modal`)).toBe(true);
		// The note's part says it is being drawn until its pictures are laid out.
		expect(status()).toBe('modal.exportPreview.drawing');
		expect(sections().map((section) => section.classList.contains('is-drawing'))).toEqual([true]);
		expect(waiting()).toEqual([0]);
		expect([stage().getAttribute('role'), stage().getAttribute('aria-label'), stage().getAttribute('tabindex')]).toEqual([
			'group',
			'modal.exportPreview.preview',
			'0',
		]);
		// The height is always asked for, its box empty where none stands and saying what that asks for.
		// A note in one picture has none to number, and no watermark has nothing to set.
		expect(rowNames()).toEqual([NAMES.height, NAMES.author, NAMES.watermark]);
		expect([inputOf(NAMES.height).value, inputOf(NAMES.height).placeholder]).toEqual(['', 'settings.exportImageHeight.placeholder']);
		expect([inputOf(NAMES.author).value, inputOf(NAMES.watermark).value]).toEqual(['', '']);
		// One note has no other to tell it from, so nothing is said over its pictures.
		expect(headings()).toEqual([]);
		// The buttons run from the mildest to the one that writes.
		expect([buttons().cancel.textContent, buttons().yes.textContent]).toEqual(['common.cancel', 'modal.exportPreview.confirm']);
		expect([buttons().yes.classList.contains('mod-cta'), buttons().yes.disabled]).toEqual([true, false]);

		await pass();
		// Laid out whole, as the files would be.
		expect(asked).toEqual([null]);
		expect(status()).toBeNull();
		expect([sections()[0]?.classList.contains('is-drawing'), waiting()]).toEqual([false, []]);
		expect(captions()).toEqual([`modal.exportImage.caption {"index":1,"count":1,"width":360,"height":5000}`]);
		// The sheet has the picture's own shape, and stands no wider than the picture is on a page.
		const sheet = find(`.${BLOCK}-sheet`);
		expect([
			sheet?.style.getPropertyValue('--snowflake-method-export-preview-width'),
			sheet?.style.getPropertyValue('--snowflake-method-export-preview-shape'),
		]).toEqual(['180px', '360 / 5000']);
		// Only the tiles in view are drawn, with a screen over and under: three of the five.
		expect(painted(last())).toEqual(['0:0+1024', '0:1024+1024', '0:2048+1024']);
		expect(tiles()).toHaveLength(3);
		expect(tiles().map((tile) => tile.style.getPropertyValue('--snowflake-method-export-preview-top'))).toEqual([
			'0%',
			`${String((1024 / 5000) * 100)}%`,
			`${String((2048 / 5000) * 100)}%`,
		]);
		expect(last().painted[0]?.marks).toEqual({
			watermark: '',
			author: '',
			style: DEFAULT_WATERMARK_STYLE,
			pageNumbers: true,
		});
		// Nothing is answered while the dialog stands.
		expect(answer()).toBeUndefined();
	});

	it('shows every note of a manuscript under its own name, and lays out only what is near the view', async () => {
		open({}, chapters(6));
		// A part for each note, in their order, each named and numbered among them, and none drawn yet.
		expect(headings()).toEqual([
			'Chapter 1 | 1/6',
			'Chapter 2 | 2/6',
			'Chapter 3 | 3/6',
			'Chapter 4 | 4/6',
			'Chapter 5 | 5/6',
			'Chapter 6 | 6/6',
		]);
		expect(all(`.${BLOCK}-heading`).map((heading) => [heading.getAttribute('role'), heading.getAttribute('aria-level')])).toEqual(
			Array.from({ length: 6 }, () => ['heading', '3']),
		);
		expect(waiting()).toEqual([0, 1, 2, 3, 4, 5]);
		expect(all(`.${BLOCK}-pending .${BLOCK}-status`).map((line) => line.textContent)).toEqual(
			Array.from({ length: 6 }, () => 'modal.exportPreview.drawing'),
		);
		// One note is laid out at a time, the nearest first.
		expect(laid).toEqual(['Chapter 1']);
		await pass();
		// The first stands 2,500 tall and has pushed the rest far under the pane: none of them is laid out.
		expect(laid).toEqual(['Chapter 1']);
		expect(waiting()).toEqual([1, 2, 3, 4, 5]);
		expect(captions()).toEqual(['modal.exportImage.caption {"index":1,"count":1,"width":360,"height":5000}']);
		// Each of the others waits under a sheet as tall as it is guessed to be: as the first, which says as much.
		const guesses = all(`.${BLOCK}-pending`).map((sheet) => [
			sheet.style.getPropertyValue('--snowflake-method-export-preview-width'),
			sheet.style.getPropertyValue('--snowflake-method-export-preview-shape'),
		]);
		expect(guesses).toEqual(Array.from({ length: 5 }, () => ['180px', '180 / 2500']));

		// Scrolled to the second note, that one is laid out, and no other.
		const second = HEAD + GAP + 2500;
		await scrollTo(second);
		expect(laid).toEqual(['Chapter 1', 'Chapter 2']);
		expect(waiting()).toEqual([2, 3, 4, 5]);
		// The first is still near: its layout is kept, and the foot of its picture is drawn with the head of the second.
		expect(shows.map((shown) => shown.released)).toEqual([0, 0]);
		expect(painted(shows[0] as Shown).slice(-2)).toEqual(['0:3072+1024', '0:4096+904']);
		expect(painted(shows[1] as Shown)).toEqual(['0:0+1024', '0:1024+1024', '0:2048+1024']);

		// A jump to where the fifth note ends and the last begins lays those two out, the upper first. Nothing between is.
		await scrollTo(second * 5 - 100);
		expect(laid).toEqual(['Chapter 1', 'Chapter 2', 'Chapter 5', 'Chapter 6']);
		expect(waiting()).toEqual([2, 3]);
		// The layouts left more than three panes behind are given up. Their sheets stay, empty, so the pane keeps its length.
		expect(shows.map((shown) => [shown.title, shown.released])).toEqual([
			['Chapter 1', 1],
			['Chapter 2', 1],
			['Chapter 5', 0],
			['Chapter 6', 0],
		]);
		const first = sections()[0];
		expect(first?.querySelectorAll(`.${BLOCK}-sheet`)).toHaveLength(1);
		expect(first?.querySelectorAll('canvas')).toHaveLength(0);
		const sheet = first?.querySelector(`.${BLOCK}-sheet`);

		// Back at the top the first note is laid out afresh, on the sheet that stood.
		await scrollTo(0);
		expect(laid).toEqual(['Chapter 1', 'Chapter 2', 'Chapter 5', 'Chapter 6', 'Chapter 1']);
		expect(sections()[0]?.querySelector(`.${BLOCK}-sheet`)).toBe(sheet);
		expect(painted(last())).toEqual(['0:0+1024', '0:1024+1024', '0:2048+1024']);
		expect(sections()[0]?.querySelectorAll('canvas')).toHaveLength(3);
		// And the two at the foot were given up in their turn.
		expect(shows.map((shown) => shown.released)).toEqual([1, 1, 1, 1, 0]);
	});

	it('guesses how tall a note stands from what it says, and keeps the pane where it is read when a guess was wrong', async () => {
		// The second note says twice what the others say, and turns out taller still.
		talls = { 'Chapter 2': 12_000 };
		open({}, [noteOf('Chapter 1', 960), noteOf('Chapter 2', 1960), noteOf('Chapter 3', 960)]);
		await pass();
		expect(laid).toEqual(['Chapter 1']);
		// A thousand to the first, with its one block, so two thousand to the second: twice as tall a sheet.
		expect(
			all(`.${BLOCK}-pending`).map((sheet) => sheet.style.getPropertyValue('--snowflake-method-export-preview-shape')),
		).toEqual(['180 / 5000', '180 / 2500']);
		// A jump to where the second note ends and the third begins, a hundred under the pane's top.
		const third = HEAD + GAP + 2500 + (HEAD + GAP + 5000) - 100;
		await scrollTo(third);
		expect(sections()[2]?.getBoundingClientRect().top).toBe(VIEW.top + 100);
		expect(laid).toEqual(['Chapter 1', 'Chapter 2', 'Chapter 3']);
		// The second came out a thousand taller than it was guessed, and it begins over the pane.
		// The pane is scrolled by as much, so what is being read stands where it stood.
		expect(stage().scrollTop).toBe(third + 1000);
		expect(sections()[2]?.getBoundingClientRect().top).toBe(VIEW.top + 100);
	});

	it('numbers the pictures of a cut note as its switch says, and draws only the marks again for it', async () => {
		const { answer } = open({ imageHeight: 3000 });
		await pass();
		// The switch stands under the height, while one is asked for.
		expect(rowNames()).toEqual([NAMES.height, NAMES.numbers, NAMES.author, NAMES.watermark]);
		expect(inputOf(NAMES.numbers, 'input[type="checkbox"]').checked).toBe(true);
		const cut = last();
		expect(new Set(cut.painted.map((one) => one.marks.pageNumbers))).toEqual(new Set([true]));
		cut.painted.length = 0;
		press(NAMES.numbers);
		await pass();
		// A number takes no room: the same layout, its tiles drawn again without one.
		expect([asked, shows.length, cut.released]).toEqual([[3000], 1, 0]);
		expect(painted(cut)).toEqual(['0:0+1024', '0:1024+1024', '0:2048+952']);
		expect(new Set(cut.painted.map((one) => one.marks.pageNumbers))).toEqual(new Set([false]));
		// A note as tall as its text has no pictures to number, so the switch goes with the height, and is kept as it stood.
		type(inputOf(NAMES.height), '');
		expect(rowNames()).toEqual([NAMES.height, NAMES.author, NAMES.watermark]);
		buttons().yes.click();
		await pass();
		expect(answer()).toMatchObject({ imageHeight: null, pageNumbers: false });
	});

	it('opens on the height where one stands, and on a watermark with how it is set, a row a measure', async () => {
		const style: WatermarkStyle = { size: 28, color: '#c0392b', opacity: 40, rotation: -45, density: 8 };
		open({ imageHeight: 3000, watermark: 'Draft', author: 'A. Writer', watermarkStyle: style });
		await pass();
		expect(rowNames()).toEqual([NAMES.height, NAMES.numbers, NAMES.author, NAMES.watermark, ...LOOK]);
		// A box for a whole number of pixels inside what a picture may be.
		const height = inputOf(NAMES.height);
		expect([height.type, height.min, height.max, height.step, height.getAttribute('inputmode'), height.value]).toEqual([
			'number',
			'1000',
			'16000',
			'100',
			'numeric',
			'3000',
		]);
		// A mark is no longer than a mark may be.
		expect([inputOf(NAMES.author).maxLength, inputOf(NAMES.watermark).maxLength]).toEqual([80, 80]);
		expect([inputOf(NAMES.author).value, inputOf(NAMES.watermark).value]).toEqual(['A. Writer', 'Draft']);
		// Each measure says its value in words, its handle at the value's place among its stops.
		expect([wordsOf(NAMES.size), wordsOf(NAMES.opacity), wordsOf(NAMES.rotation), wordsOf(NAMES.density)]).toEqual([
			'28 px',
			'40%',
			'-45°',
			'8',
		]);
		expect(
			[NAMES.size, NAMES.opacity, NAMES.rotation, NAMES.density].map((name) => {
				const rail = inputOf(name, 'input[type="range"]');
				return [rail.min, rail.max, rail.step, rail.value, rail.getAttribute('aria-valuetext')];
			}),
		).toEqual([
			['0', '88', '1', '20', '28 px'],
			['0', '95', '1', '35', '40%'],
			['0', '36', '1', '9', '-45°'],
			['0', '14', '1', '7', '8'],
		]);
		expect(inputOf(NAMES.color, 'input[type="color"]').value).toBe('#c0392b');
		// Every way back is ready, since nothing stands where it would be put.
		expect(LOOK.map((name) => resetOf(name).classList.contains('is-disabled'))).toEqual([false, false, false, false, false]);
		// Cut at the height in hand, every picture that tall, and drawn with the marks in hand.
		expect(asked).toEqual([3000]);
		expect(captions()).toEqual([
			'modal.exportImage.caption {"index":1,"count":2,"width":360,"height":3000}',
			'modal.exportImage.caption {"index":2,"count":2,"width":360,"height":3000}',
		]);
		expect(last().painted[0]?.marks).toEqual({ watermark: 'Draft', author: 'A. Writer', style, pageNumbers: true });
	});

	it('names every control by its row’s own name, and raises no hint of its own over one', async () => {
		open({ imageHeight: 3000, watermark: 'Draft' });
		await pass();
		const named = all<HTMLInputElement>(`.${BLOCK}-rows input`).map((input) => {
			const id = input.getAttribute('aria-labelledby');
			return [id === null ? null : document.getElementById(id)?.textContent, input.getAttribute('aria-label')];
		});
		expect(named).toEqual([
			[NAMES.height, null],
			[NAMES.numbers, null],
			[NAMES.author, null],
			[NAMES.watermark, null],
			[NAMES.size, null],
			[NAMES.color, null],
			[NAMES.opacity, null],
			[NAMES.rotation, null],
			[NAMES.density, null],
		]);
		// The buttons that put a measure back say what they do, as an icon must.
		expect(new Set(LOOK.map((name) => resetOf(name).getAttribute('aria-label')))).toEqual(
			new Set(['settings.manuscriptAppearance.reset']),
		);
	});

	it('answers what the author exported with, and keeps each mark as it will be drawn', async () => {
		const { answer } = open();
		await pass();
		type(inputOf(NAMES.height), '3000');
		type(inputOf(NAMES.author), '  A.   Writer ');
		type(inputOf(NAMES.watermark), ' Draft\tcopy ');
		buttons().yes.click();
		expect(answer()).toBeUndefined();
		await pass();
		expect(answer()).toEqual({
			imageHeight: 3000,
			pageNumbers: true,
			watermark: 'Draft copy',
			author: 'A. Writer',
			watermarkStyle: DEFAULT_WATERMARK_STYLE,
		});
		// The dialog gave up what it held: every layout, and every canvas it drew on.
		expect(shows.every((shown) => shown.released === 1)).toBe(true);
		expect(document.querySelectorAll('canvas')).toHaveLength(0);
	});

	it('answers nothing where it is closed, however much was changed in it', async () => {
		const { answer } = open({ watermark: 'Draft' });
		await pass();
		type(inputOf(NAMES.height), '3000');
		type(inputOf(NAMES.author), 'A. Writer');
		buttons().cancel.click();
		await pass();
		expect(answer()).toBeNull();
		expect(shows.every((shown) => shown.released === 1)).toBe(true);
		// Closed by its own key or its corner, the same.
		const again = open();
		await pass();
		dialog().close();
		await pass();
		expect(again.answer()).toBeNull();
	});

	it('exports on the chord every dialog is submitted by, and not while a composition holds it', async () => {
		const { answer } = open({ author: 'A. Writer' });
		await pass();
		const chord = dialog().scope.keys.find((key) => key.key === 'Enter');
		expect(chord?.modifiers).toEqual(['Mod']);
		chord?.func({ isComposing: true, repeat: false } as KeyboardEvent);
		chord?.func({ isComposing: false, repeat: true } as KeyboardEvent);
		await pass();
		expect(answer()).toBeUndefined();
		expect(chord?.func({ isComposing: false, repeat: false } as KeyboardEvent)).toBe(false);
		await pass();
		expect(answer()?.author).toBe('A. Writer');
	});

	it('draws only the marks again a moment after one is typed, and lays the note out for nothing', async () => {
		open();
		await pass();
		const first = last();
		first.painted.length = 0;
		type(inputOf(NAMES.author), 'A.');
		await pass(299);
		type(inputOf(NAMES.author), 'A. Writer');
		// The moment begins afresh at each key: nothing yet.
		await pass(299);
		expect(first.painted).toEqual([]);
		await pass(1);
		// The same layout, its tiles in view drawn again with the line.
		expect(asked).toEqual([null]);
		expect(shows).toHaveLength(1);
		expect(painted(first)).toEqual(['0:0+1024', '0:1024+1024', '0:2048+1024']);
		expect(new Set(first.painted.map((one) => one.marks.author))).toEqual(new Set(['A. Writer']));
		expect(tiles()).toHaveLength(3);
		expect(first.released).toBe(0);
	});

	it('shows how a watermark is set only while there is one, and follows a measure as its handle moves', async () => {
		const { answer } = open();
		await pass();
		expect(rowNames()).toEqual([NAMES.height, NAMES.author, NAMES.watermark]);
		type(inputOf(NAMES.watermark), 'Draft');
		// The rows come at once, in the order the settings page has them.
		expect(rowNames()).toEqual([NAMES.height, NAMES.author, NAMES.watermark, ...LOOK]);
		// Spaces alone are no watermark.
		type(inputOf(NAMES.watermark), '   ');
		expect(rowNames()).toEqual([NAMES.height, NAMES.author, NAMES.watermark]);
		type(inputOf(NAMES.watermark), 'Draft');
		await pass(300);
		const first = last();
		expect(new Set(first.painted.slice(-3).map((one) => one.marks.watermark))).toEqual(new Set(['Draft']));

		// A handle moved is drawn by with no wait, and the note is not laid out again.
		first.painted.length = 0;
		// The opacity's rail stops at every part in the hundred from five up, so 37% is a place of its own.
		const rail = inputOf(NAMES.opacity, 'input[type="range"]');
		rail.value = '32';
		rail.dispatchEvent(new Event('input'));
		expect([wordsOf(NAMES.opacity), rail.getAttribute('aria-valuetext')]).toEqual(['37%', '37%']);
		expect(resetOf(NAMES.opacity).classList.contains('is-disabled')).toBe(false);
		await pass();
		expect(new Set(first.painted.map((one) => one.marks.style.opacity))).toEqual(new Set([37]));
		expect(first.painted).toHaveLength(3);
		expect(asked).toEqual([null]);

		// The way back puts that measure where it stands unchosen, and no other.
		const size = inputOf(NAMES.size, 'input[type="range"]');
		size.value = '32';
		size.dispatchEvent(new Event('input'));
		resetOf(NAMES.opacity).click();
		expect([wordsOf(NAMES.opacity), rail.value, wordsOf(NAMES.size)]).toEqual(['15%', '10', '40 px']);
		expect(resetOf(NAMES.opacity).classList.contains('is-disabled')).toBe(true);
		first.painted.length = 0;
		await pass();
		expect(first.painted[0]?.marks.style).toEqual({ ...DEFAULT_WATERMARK_STYLE, size: 40 });
		// Pressed again there is nothing to put back, and nothing is drawn for it.
		first.painted.length = 0;
		resetOf(NAMES.opacity).click();
		await pass();
		expect(first.painted).toEqual([]);

		// The color follows the picker as it turns, and is kept in small letters.
		const well = inputOf(NAMES.color, 'input[type="color"]');
		well.value = '#C0392B';
		well.dispatchEvent(new Event('input'));
		await pass();
		expect(first.painted[0]?.marks.style.color).toBe('#c0392b');
		expect(resetOf(NAMES.color).classList.contains('is-disabled')).toBe(false);
		resetOf(NAMES.color).click();
		expect(well.value).toBe('#000000');
		well.value = '#336699';
		well.dispatchEvent(new Event('change'));

		buttons().yes.click();
		await pass();
		expect(answer()).toEqual({
			imageHeight: null,
			pageNumbers: true,
			watermark: 'Draft',
			author: '',
			watermarkStyle: { ...DEFAULT_WATERMARK_STYLE, size: 40, color: '#336699' },
		});
	});

	it('lays the note out again a moment after a height is typed, and as tall as its text again once the box is emptied', async () => {
		open();
		await pass();
		const whole = last();
		// A height typed is waited on, so a number half typed is not drawn by. The switch that
		// numbers the pictures comes with the first thing typed.
		type(inputOf(NAMES.height), '30');
		expect(rowNames()).toEqual([NAMES.height, NAMES.numbers, NAMES.author, NAMES.watermark]);
		type(inputOf(NAMES.height), '3000');
		await pass(299);
		expect(asked).toEqual([null]);
		// The pictures shown stay, dimmed, until the new ones are ready.
		await pass(1);
		expect(asked).toEqual([null, 3000]);
		expect(whole.released).toBe(1);
		expect(captions()).toHaveLength(2);
		expect(sections()[0]?.classList.contains('is-drawing')).toBe(false);
		// The first picture's tiles are drawn, its last as tall as what is left of it.
		// The second stands more than a screen under the pane, so nothing of it is drawn yet.
		expect(painted(last())).toEqual(['0:0+1024', '0:1024+1024', '0:2048+952']);
		const cut = last();
		type(inputOf(NAMES.height), '25');
		type(inputOf(NAMES.height), '2500');
		await pass(299);
		expect(asked).toEqual([null, 3000]);
		await pass(1);
		expect(asked).toEqual([null, 3000, 2500]);
		expect(cut.released).toBe(1);
		expect(captions()).toEqual([
			'modal.exportImage.caption {"index":1,"count":2,"width":360,"height":2500}',
			'modal.exportImage.caption {"index":2,"count":2,"width":360,"height":2500}',
		]);
		// A mark typed while a layout is owed never trades the layout for the lesser work.
		type(inputOf(NAMES.height), '2000');
		type(inputOf(NAMES.author), 'A. Writer');
		await pass(300);
		expect(asked).toEqual([null, 3000, 2500, 2000]);
		expect(last().painted[0]?.marks.author).toBe('A. Writer');
		// A height taller than the note leaves it one picture, of that height all the same.
		type(inputOf(NAMES.height), '8000');
		await pass(300);
		expect(captions()).toEqual(['modal.exportImage.caption {"index":1,"count":1,"width":360,"height":8000}']);
		// The box emptied: the switch goes at once, and the note is one picture as tall as its text.
		type(inputOf(NAMES.height), '');
		expect(rowNames()).toEqual([NAMES.height, NAMES.author, NAMES.watermark]);
		await pass(300);
		expect(asked[asked.length - 1]).toBeNull();
		expect(captions()).toEqual(['modal.exportImage.caption {"index":1,"count":1,"width":360,"height":5000}']);
		// Every layout but the one on show was given up, once.
		expect(shows.map((shown) => shown.released)).toEqual([1, 1, 1, 1, 1, 0]);
	});

	it('says what is wrong with a height in the height’s own row, and takes Export away until it is put right', async () => {
		const { answer } = open({ imageHeight: 3000 });
		await pass();
		const warning = (): HTMLElement | null => rowOf(NAMES.height).querySelector<HTMLElement>('.snowflake-method-field-warning');
		expect([warning()?.hidden, warning()?.getAttribute('role'), buttons().yes.disabled]).toEqual([true, 'alert', false]);
		for (const wrong of ['999', '16001', '2000.5', '3e3', '-3000']) {
			type(inputOf(NAMES.height), wrong);
			expect([warning()?.hidden, warning()?.textContent], wrong).toEqual([
				false,
				'settings.exportImageHeight.invalid {"min":1000,"max":16000}',
			]);
			expect([inputOf(NAMES.height).getAttribute('aria-invalid'), buttons().yes.disabled], wrong).toEqual(['true', true]);
		}
		// Nothing is laid out by a height that is none, and neither the button nor the chord exports.
		await pass(300);
		expect(asked).toEqual([3000]);
		buttons().yes.click();
		dialog()
			.scope.keys.find((key) => key.key === 'Enter')
			?.func({ isComposing: false, repeat: false } as KeyboardEvent);
		await pass();
		expect(answer()).toBeUndefined();
		// The box emptied asks for no height, which is nothing to put right: the words go, and Export comes back.
		type(inputOf(NAMES.height), '');
		expect([warning()?.hidden, inputOf(NAMES.height).hasAttribute('aria-invalid'), buttons().yes.disabled]).toEqual([true, false, false]);
		type(inputOf(NAMES.height), '12');
		expect([warning()?.hidden, buttons().yes.disabled]).toEqual([false, true]);
		// Put right, the words go and the pictures are laid out by it.
		type(inputOf(NAMES.height), '1000');
		expect([warning()?.hidden, warning()?.textContent, inputOf(NAMES.height).hasAttribute('aria-invalid')]).toEqual([true, '', false]);
		await pass(300);
		expect(asked[asked.length - 1]).toBe(1000);
		buttons().yes.click();
		await pass();
		expect(answer()?.imageHeight).toBe(1000);
	});

	it('takes a box the page says holds no number for a height to put right, and not for an empty one', async () => {
		const { answer } = open({ imageHeight: 3000 });
		await pass();
		const box = inputOf(NAMES.height);
		// The page answers such a box as empty, and says beside it that it is not.
		Object.defineProperty(box, 'validity', { configurable: true, value: { badInput: true } });
		type(box, '');
		expect([buttons().yes.disabled, rowNames().includes(NAMES.numbers)]).toEqual([true, true]);
		await pass(300);
		expect(asked).toEqual([3000]);
		// Emptied in truth, it asks for no height.
		Object.defineProperty(box, 'validity', { configurable: true, value: { badInput: false } });
		type(box, '');
		expect([buttons().yes.disabled, rowNames().includes(NAMES.numbers)]).toEqual([false, false]);
		await pass(300);
		expect(asked).toEqual([3000, null]);
		buttons().yes.click();
		await pass();
		expect(answer()).toMatchObject({ imageHeight: null });
	});

	it('takes what an input method is still composing for nothing typed yet', async () => {
		open();
		await pass();
		const first = last();
		first.painted.length = 0;
		const box = inputOf(NAMES.author);
		box.value = 'zuo';
		box.dispatchEvent(new InputEvent('input', { isComposing: true }));
		await pass(300);
		expect(first.painted).toEqual([]);
		box.value = '作者';
		box.dispatchEvent(new Event('compositionend'));
		await pass(300);
		expect(new Set(first.painted.map((one) => one.marks.author))).toEqual(new Set(['作者']));
	});

	it('draws the tiles that come into view as the pane is scrolled, and gives up the ones left behind', async () => {
		open();
		await pass();
		const shown = last();
		const before = tiles();
		expect(before).toHaveLength(3);
		shown.painted.length = 0;
		// Two thousand down: the third tile is still wanted, the first two are not, and the last two are.
		stage().scrollTop = 2000;
		stage().dispatchEvent(new Event('scroll'));
		stage().dispatchEvent(new Event('scroll'));
		// Drawn at the next frame, once for the two.
		expect(shown.painted).toEqual([]);
		await pass(20);
		expect(painted(shown)).toEqual(['0:3072+1024', '0:4096+904']);
		expect(tiles()).toHaveLength(3);
		// The tile kept is the same canvas, and the two given up gave their room back.
		expect(tiles()[0]).toBe(before[2]);
		expect([before[0]?.isConnected, before[0]?.width, before[0]?.height]).toEqual([false, 0, 0]);
		expect([before[1]?.isConnected, before[1]?.width]).toEqual([false, 0]);
		// The last tile is as tall as what is left of the picture.
		expect(tiles()[2]?.style.getPropertyValue('--snowflake-method-export-preview-tall')).toBe(`${String((904 / 5000) * 100)}%`);
	});

	it('gives up a layout that another has overtaken, unseen', async () => {
		let release = (): void => undefined;
		held = new Promise<void>((resolve) => {
			release = resolve;
		});
		open();
		await pass();
		// The first layout has not answered when another choice is made.
		expect([asked, shows]).toEqual([[null], []]);
		type(inputOf(NAMES.height), '3000');
		await pass(300);
		// One note is laid out at a time, so the second waits on the first.
		expect(asked).toEqual([null]);
		expect(sections()[0]?.classList.contains('is-drawing')).toBe(true);
		held = null;
		release();
		await pass();
		// The first answered for choices that no longer stand: it is given up at once, and the
		// note laid out by the choices in hand.
		expect(asked).toEqual([null, 3000]);
		expect(shows.map((shown) => [shown.height, shown.released])).toEqual([
			[null, 1],
			[3000, 0],
		]);
		expect(captions()).toHaveLength(2);
		expect(sections()[0]?.classList.contains('is-drawing')).toBe(false);
	});

	it('gives up a layout that comes back after the dialog is closed, and draws nothing with it', async () => {
		let release = (): void => undefined;
		held = new Promise<void>((resolve) => {
			release = resolve;
		});
		const { answer } = open();
		await pass();
		buttons().cancel.click();
		await pass();
		expect(answer()).toBeNull();
		release();
		await pass();
		expect(shows.map((shown) => [shown.released, shown.painted.length])).toEqual([[1, 0]]);
	});

	it('says so where the pictures cannot be drawn, and leaves the choices to be exported with', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		fails = true;
		const { answer } = open({ author: 'A. Writer' });
		await pass();
		expect(status()).toBe('modal.exportPreview.failed');
		expect([sections()[0]?.classList.contains('is-drawing'), waiting()]).toEqual([false, []]);
		expect(captions()).toEqual([]);
		// Said once, and not asked again while the same choices stand.
		expect(logged).toHaveBeenCalledOnce();
		await scrollTo(0);
		expect(asked).toHaveLength(1);
		// The export itself says what went wrong, so the way on is not taken away here.
		expect(buttons().yes.disabled).toBe(false);
		// Drawn again once the page can.
		fails = false;
		type(inputOf(NAMES.height), '8000');
		await pass(300);
		expect(status()).toBeNull();
		expect(captions()).toHaveLength(1);
		buttons().yes.click();
		await pass();
		expect(answer()).toMatchObject({ imageHeight: 8000, author: 'A. Writer' });
	});
});
