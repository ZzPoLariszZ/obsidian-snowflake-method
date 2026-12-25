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

import { DEFAULT_WATERMARK_STYLE, type ExportDocument, type ExportPaper, type PageMarks } from '../../src/domain';
import { previewPdfExport, type PdfExportChoice } from '../../src/ui/export-pdf-preview';
import type { OpenedPdf } from '../../src/ui/pdf-reader';

const app = {} as App;
/** Each string as its key and what it was given, so a test reads which sentence was said. */
const t = (key: string, vars?: Record<string, string | number>): string =>
	vars === undefined ? key : `${key} ${JSON.stringify(vars)}`;

const BLOCK = 'snowflake-method-export-preview';
/** Where the pane of pages stands in the window, and how tall it is. */
const VIEW = { top: 100, height: 600 };
/** How wide a sheet is shown in the pane, whatever its paper. */
const SHOWN = 500;
/** The room over each sheet, as the page lays them out, and how tall a part's heading stands. */
const GAP = 30;
const HEAD = 24;
/** How tall a part's waiting sheet stands until there is a guess for it. */
const PENDING = 128;
/** Each paper's page in CSS pixels, and how many pages the note takes on it. */
const PAPERS: Record<ExportPaper, { width: number; height: number; pages: number }> = {
	a4: { width: 800, height: 1120, pages: 7 },
	letter: { width: 816, height: 1056, pages: 7 },
	a5: { width: 560, height: 800, pages: 12 },
	b5: { width: 688, height: 972, pages: 8 },
};

const noteOf = (title: string): ExportDocument => ({
	title,
	notes: [{ title, blocks: [] }],
	separator: 'blank',
	language: 'en',
	script: 'latin',
});
const note = noteOf('Chapter 1');
/** So many chapters, each a file of its own, named in their order. */
const chapters = (count: number): ExportDocument[] =>
	Array.from({ length: count }, (_, at) => noteOf(`Chapter ${String(at + 1)}`));

/** One drawing of a page that a printing was asked for. */
interface Painting {
	index: number;
	width: number;
	canvas: HTMLCanvasElement;
	cancelled: boolean;
	/** Stands the page on its canvas, or says it could not be drawn. */
	finish(whole?: boolean): void;
}

/** One printing the dialog opened: whose, what it was printed with, what was drawn of it, and how often it was given up. */
interface Printing {
	title: string;
	paper: ExportPaper;
	marks: PageMarks;
	painted: Painting[];
	released: number;
	doc: Document;
}

let prints: { document: ExportDocument; paper: ExportPaper; marks: PageMarks }[];
let printings: Printing[];
/** Whether the print fails, what it waits on before it answers, and whether a page stands as soon as it is asked for. */
let fails: boolean;
let held: Promise<void> | null;
let quick: boolean;

const tools = {
	print: async (document: ExportDocument, paper: ExportPaper, marks: PageMarks): Promise<ArrayBuffer> => {
		const at = prints.length;
		prints.push({ document, paper, marks });
		const wait = held;
		if (wait !== null) await wait;
		if (fails) throw new Error('The sheet could not be printed.');
		// The bytes say which print they are of.
		return new Uint8Array([at]).buffer;
	},
	read: async (bytes: ArrayBuffer, doc: Document): Promise<OpenedPdf> => {
		const printed = prints[new Uint8Array(bytes)[0] ?? 0];
		if (printed === undefined) throw new Error('nothing was printed');
		const paper = PAPERS[printed.paper];
		const mine: Printing = {
			title: printed.document.title,
			paper: printed.paper,
			marks: printed.marks,
			painted: [],
			released: 0,
			doc,
		};
		printings.push(mine);
		return {
			count: paper.pages,
			width: paper.width,
			height: paper.height,
			paint: (index, canvas, width) => {
				let settle: (whole: boolean) => void = () => undefined;
				const done = new Promise<boolean>((resolve) => {
					settle = resolve;
				});
				const painting: Painting = {
					index,
					width,
					canvas,
					cancelled: false,
					finish: (whole = true) => {
						if (whole) {
							canvas.width = width;
							canvas.height = Math.round((width * paper.height) / paper.width);
						}
						settle(whole);
					},
				};
				mine.painted.push(painting);
				if (quick) painting.finish();
				return {
					done,
					cancel: () => {
						painting.cancelled = true;
						settle(false);
					},
				};
			},
			release: () => {
				mine.released += 1;
			},
		};
	},
};

const choiceOf = (over: Partial<PdfExportChoice> = {}): PdfExportChoice => ({
	paper: 'a4',
	pageNumbers: true,
	watermark: '',
	author: '',
	watermarkStyle: { ...DEFAULT_WATERMARK_STYLE },
	...over,
});

/** Opens the dialog on some files, one unless a test says more, and hands back what it answers once it is closed. */
function open(
	over: Partial<PdfExportChoice> = {},
	documents: ExportDocument[] = [note],
): { answer: () => PdfExportChoice | null | undefined } {
	let answered: PdfExportChoice | null | undefined;
	void previewPdfExport(app, t, tools, { documents, choice: choiceOf(over) }).then((choice) => {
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
const rowOf = (name: string): HTMLElement => {
	const found = all(`.${BLOCK}-rows .setting-item`).find(
		(row) => row.querySelector('.setting-item-name')?.textContent === name,
	);
	if (found === undefined) throw new Error(`No row is named ${name}.`);
	return found;
};
/** The names of the rows on show, in order. */
const rowNames = (): string[] =>
	all(`.${BLOCK}-rows .setting-item`)
		.filter((row) => row.closest('[hidden]') === null)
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
/** Picks a paper from the list, as a pointer does. */
const pick = (paper: ExportPaper): void => {
	const list = rowOf(NAMES.paper).querySelector('select');
	if (list === null) throw new Error('the dialog has no list of papers');
	list.value = paper;
	list.dispatchEvent(new Event('change'));
};
const buttons = (): { cancel: HTMLButtonElement; yes: HTMLButtonElement } => {
	const [cancel, yes] = all<HTMLButtonElement>('.snowflake-method-modal-actions button');
	if (cancel === undefined || yes === undefined) throw new Error('the dialog drew no buttons');
	return { cancel, yes };
};
const captions = (): string[] => all(`.${BLOCK}-caption`).map((caption) => caption.textContent ?? '');
const status = (): string | null => find(`.${BLOCK}-status`)?.textContent ?? null;
const stage = (): HTMLElement => {
	const found = find(`.${BLOCK}-stage`);
	if (found === null) throw new Error('the dialog has no pane of pages');
	return found;
};
const sheets = (): HTMLElement[] => all(`.${BLOCK}-sheet`);
/** The parts of the pane, one a file, and what each says over its pages. */
const sections = (): HTMLElement[] => all(`.${BLOCK}-section`);
const headings = (): string[] =>
	all(`.${BLOCK}-heading`).map((heading) =>
		[...heading.children].map((part) => part.textContent ?? '').join(' | '),
	);
/** Which parts wait to be printed, by their place. */
const waiting = (): number[] =>
	sections().flatMap((section, at) => (section.querySelector(`.${BLOCK}-pending`) === null ? [] : [at]));
/** Scrolls the pane as a hand does, and lets the frame that follows pass. */
const scrollTo = async (top: number): Promise<void> => {
	stage().scrollTop = top;
	stage().dispatchEvent(new Event('scroll'));
	await pass(20);
};
/** How many canvases stand on each sheet, in order, as one word. */
const standing = (): string =>
	sheets()
		.map((sheet) => String(sheet.querySelectorAll('canvas').length))
		.join('');
const last = (): Printing => {
	const found = printings[printings.length - 1];
	if (found === undefined) throw new Error('nothing was printed');
	return found;
};
/** The pages a printing was asked to draw, counted from one. */
const asked = (printing: Printing): number[] => printing.painted.map((one) => one.index + 1);
/** Lets a moment pass: the timers that have come due, and everything waiting on a promise. */
const pass = async (ms = 0): Promise<void> => {
	await vi.advanceTimersByTimeAsync(ms);
};
/** A print that waits until it is let go. */
const hold = (): (() => void) => {
	let release: () => void = () => undefined;
	held = new Promise<void>((resolve) => {
		release = resolve;
	});
	return () => {
		held = null;
		release();
	};
};

const NAMES = {
	paper: 'settings.exportPaperSize.name',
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
	prints = [];
	printings = [];
	fails = false;
	held = null;
	quick = true;
	Object.defineProperty(window, 'devicePixelRatio', { value: 1, configurable: true });
	// Where the pane and what is in it stand. The parts stand one under another and move up
	// as the pane is scrolled. A part is its heading, where it has one, and then its sheets,
	// each under the room its caption takes. Every sheet is shown five hundred wide, of its
	// own shape, and a waiting sheet with no guess stands a little tall.
	vi.spyOn(window.HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
		this: HTMLElement,
	): DOMRect {
		const box = (top: number, height: number): DOMRect =>
			({ top, bottom: top + height, left: 0, right: SHOWN, width: SHOWN, height }) as DOMRect;
		if (this.classList.contains(`${BLOCK}-stage`)) return box(VIEW.top, VIEW.height);
		const pane = this.closest<HTMLElement>(`.${BLOCK}-stage`);
		if (pane === null) return box(0, 0);
		const tallOf = (sheet: HTMLElement): number => {
			const shape = sheet.style.getPropertyValue('--snowflake-method-export-preview-shape');
			const [wide, high] = shape.split('/').map(Number);
			const tall = shape.length === 0 ? 0 : (SHOWN * (high ?? 0)) / (wide ?? 1);
			return sheet.classList.contains(`${BLOCK}-pending`) ? Math.max(PENDING, tall) : tall;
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

describe('the dialog an export to PDF opens first', () => {
	it('prints the note as the settings have it and stands a sheet for every page, beside the choices', async () => {
		const mine = { ...DEFAULT_WATERMARK_STYLE, size: 28, rotation: -45 };
		open({ paper: 'a5', pageNumbers: false, watermark: 'Draft', author: 'A. Writer', watermarkStyle: mine });
		const one = dialog();
		expect(one.titleEl.textContent).toBe('modal.exportPdf.title');
		expect(one.modalEl.classList.contains(`${BLOCK}-modal`)).toBe(true);
		// Until the print is back, the file's part says what it is waiting for. One file has
		// no other to tell it from, so nothing is said over its pages.
		expect(status()).toBe('modal.exportPreview.drawing');
		expect([waiting(), headings()]).toEqual([[0], []]);
		expect([stage().getAttribute('role'), stage().getAttribute('aria-label')]).toEqual([
			'group',
			'modal.exportPreview.preview',
		]);
		await pass();
		// One print, of the note itself, on the paper and with the marks the settings hold.
		expect(prints).toHaveLength(1);
		expect(prints[0]?.document).toBe(note);
		expect(prints[0]?.paper).toBe('a5');
		expect(prints[0]?.marks).toEqual({ watermark: 'Draft', author: 'A. Writer', style: mine, pageNumbers: false });
		// What was printed is read in the dialog's own document.
		expect(last().doc).toBe(document);
		expect(status()).toBeNull();
		expect(captions()).toHaveLength(12);
		expect(captions()[0]).toBe('modal.exportPdf.caption {"index":1,"count":12}');
		expect(captions()[11]).toBe('modal.exportPdf.caption {"index":12,"count":12}');
		// A sheet is as wide as its page, where the pane has the room, and of the paper's shape.
		for (const sheet of sheets()) {
			expect(sheet.style.getPropertyValue('--snowflake-method-export-preview-width')).toBe('560px');
			expect(sheet.style.getPropertyValue('--snowflake-method-export-preview-shape')).toBe('560 / 800');
		}
		// The choices, in the order the settings page has them, each named as it is there.
		expect(rowNames()).toEqual([NAMES.paper, NAMES.numbers, NAMES.author, NAMES.watermark, ...LOOK]);
		const list = rowOf(NAMES.paper).querySelector('select');
		expect([...(list?.options ?? [])].map((option) => [option.value, option.textContent])).toEqual([
			['a4', 'settings.exportPaperSize.a4'],
			['letter', 'settings.exportPaperSize.letter'],
			['a5', 'settings.exportPaperSize.a5'],
			['b5', 'settings.exportPaperSize.b5'],
		]);
		expect(list?.value).toBe('a5');
		expect(inputOf(NAMES.numbers, 'input[type="checkbox"]').checked).toBe(false);
		expect([inputOf(NAMES.author).value, inputOf(NAMES.watermark).value]).toEqual(['A. Writer', 'Draft']);
		// Every control answers to its row's name.
		for (const name of [NAMES.paper, NAMES.numbers, NAMES.author, NAMES.watermark]) {
			const row = rowOf(name);
			const label = row.querySelector('.setting-item-name');
			const control = row.querySelector('select, input');
			expect(label?.id.length, name).toBeGreaterThan(0);
			expect(control?.getAttribute('aria-labelledby'), name).toBe(label?.id);
		}
		expect([buttons().cancel.textContent, buttons().yes.textContent]).toEqual([
			'common.cancel',
			'modal.exportPreview.confirm',
		]);
	});

	it('shows every file of a manuscript written a file a note, and prints only what is near the view', async () => {
		open({}, chapters(5));
		// A part for each file, in their order, each named and numbered among them, and none printed yet.
		expect(headings()).toEqual([
			'Chapter 1 | 1/5',
			'Chapter 2 | 2/5',
			'Chapter 3 | 3/5',
			'Chapter 4 | 4/5',
			'Chapter 5 | 5/5',
		]);
		expect(waiting()).toEqual([0, 1, 2, 3, 4]);
		// One print is out at a time, the nearest file first.
		expect(prints.map((one) => one.document.title)).toEqual(['Chapter 1']);
		await pass();
		// Its seven pages stand 700 tall each and have pushed the rest far under the pane: no other is printed.
		expect(prints).toHaveLength(1);
		expect(waiting()).toEqual([1, 2, 3, 4]);
		expect(captions()).toHaveLength(7);
		expect(captions()[6]).toBe('modal.exportPdf.caption {"index":7,"count":7}');
		expect(asked(last())).toEqual([1, 2]);
		// Each of the others waits under a sheet as long as it is guessed to be: seven pages, as the first, which says as much.
		const guesses = all(`.${BLOCK}-pending`).map((sheet) => [
			sheet.style.getPropertyValue('--snowflake-method-export-preview-width'),
			sheet.style.getPropertyValue('--snowflake-method-export-preview-shape'),
		]);
		expect(guesses).toEqual(Array.from({ length: 4 }, () => ['800px', '800 / 7840']));

		// Scrolled to the second file, that one is printed, and no other.
		const file = HEAD + 7 * (GAP + 700);
		await scrollTo(file);
		expect(prints.map((one) => one.document.title)).toEqual(['Chapter 1', 'Chapter 2']);
		expect(waiting()).toEqual([2, 3, 4]);
		// The first is still near: what was read of it is kept, and its last page is drawn with the head of the second.
		expect(printings.map((one) => [one.title, one.released, asked(one)])).toEqual([
			['Chapter 1', 0, [1, 2, 7]],
			['Chapter 2', 0, [1, 2]],
		]);

		// A jump to where the fourth file ends and the last begins prints those two, the upper first. Nothing between is.
		const guessed = HEAD + GAP + 4900;
		const fourth = file * 2 + guessed * 2;
		await scrollTo(fourth - 100);
		expect(prints.map((one) => one.document.title)).toEqual(['Chapter 1', 'Chapter 2', 'Chapter 4', 'Chapter 5']);
		expect(waiting()).toEqual([2]);
		// The fourth came out 180 longer than it was guessed, over what is being read, and the pane was scrolled by as much.
		expect(stage().scrollTop).toBe(fourth - 100 + (file - guessed));
		expect(sections()[4]?.getBoundingClientRect().top).toBe(VIEW.top + 100);
		// What was read of the files left more than three panes behind is given up. Their sheets stay, empty.
		expect(printings.map((one) => [one.title, one.released])).toEqual([
			['Chapter 1', 1],
			['Chapter 2', 1],
			['Chapter 4', 0],
			['Chapter 5', 0],
		]);
		const first = sections()[0];
		const stood = [...(first?.querySelectorAll(`.${BLOCK}-sheet`) ?? [])];
		expect([stood.length, first?.querySelectorAll('canvas').length]).toEqual([7, 0]);

		// Back at the top the first file is printed afresh, onto the sheets that stood.
		await scrollTo(0);
		expect(prints.map((one) => one.document.title)).toEqual(['Chapter 1', 'Chapter 2', 'Chapter 4', 'Chapter 5', 'Chapter 1']);
		expect([...(sections()[0]?.querySelectorAll(`.${BLOCK}-sheet`) ?? [])]).toEqual(stood);
		expect(asked(last())).toEqual([1, 2]);
		expect(sections()[0]?.querySelectorAll('canvas')).toHaveLength(2);
		expect(printings.map((one) => one.released)).toEqual([1, 1, 1, 1, 0]);

		// A choice prints again the file that is near, and each of the others only when it is come to.
		press(NAMES.numbers);
		await pass();
		expect(prints.slice(5).map((one) => [one.document.title, one.marks.pageNumbers])).toEqual([['Chapter 1', false]]);
		await scrollTo(file);
		expect(prints.slice(5).map((one) => [one.document.title, one.marks.pageNumbers])).toEqual([
			['Chapter 1', false],
			['Chapter 2', false],
		]);
	});

	it('draws the pages in view and a screen either side, and gives up the ones scrolled away', async () => {
		open();
		await pass();
		// A sheet is 700 tall here: the first two stand within a screen of the pane, the third does not.
		expect(asked(last())).toEqual([1, 2]);
		expect(standing()).toBe('1100000');
		// Drawn as wide as it is shown, in the screen's own pixels.
		expect(last().painted.map((one) => one.width)).toEqual([500, 500]);
		const first = sheets()[0]?.querySelector('canvas');
		expect([first?.className, first?.width, first?.height]).toEqual([`${BLOCK}-tile`, 500, 700]);

		// Scrolled to the fifth page: the pages about it are drawn, and the first given up.
		last().painted.length = 0;
		stage().scrollTop = 4 * (700 + GAP);
		stage().dispatchEvent(new Event('scroll'));
		// Drawn at the next frame, however many times the pane said it moved.
		stage().dispatchEvent(new Event('scroll'));
		expect(asked(last())).toEqual([]);
		await pass(20);
		expect(asked(last())).toEqual([4, 5, 6]);
		expect(standing()).toBe('0001110');
		// A canvas given up hands its pixels back.
		expect([first?.width, first?.height, first?.isConnected]).toEqual([0, 0, false]);
	});

	it('draws a page sharper on a sharper screen, never past twice its own size, and again where the pane is another width', async () => {
		Object.defineProperty(window, 'devicePixelRatio', { value: 2, configurable: true });
		open();
		await pass();
		expect(last().painted.map((one) => one.width)).toEqual([1000, 1000]);
		dialog().close();

		Object.defineProperty(window, 'devicePixelRatio', { value: 4, configurable: true });
		open();
		await pass();
		// Four times five hundred is past twice the page's eight hundred.
		expect(last().painted.map((one) => one.width)).toEqual([1600, 1600]);
		// Nothing is drawn again while nothing has changed.
		stage().dispatchEvent(new Event('scroll'));
		await pass(20);
		expect(last().painted).toHaveLength(2);
		expect(standing()).toBe('1100000');
	});

	it('prints again at once for the paper and the numbers, and stands the new pages where the old stood', async () => {
		open();
		await pass();
		const before = sheets();
		pick('a5');
		await pass();
		expect(prints.map((one) => one.paper)).toEqual(['a4', 'a5']);
		// More pages now: the sheets that stood are kept, and the rest stand after them.
		expect(captions()).toHaveLength(12);
		expect(captions()[0]).toBe('modal.exportPdf.caption {"index":1,"count":12}');
		expect(sheets().slice(0, 7)).toEqual(before);
		expect(sheets()[0]?.style.getPropertyValue('--snowflake-method-export-preview-shape')).toBe('560 / 800');
		// The first printing was given up once the second stood.
		expect(printings.map((one) => one.released)).toEqual([1, 0]);

		press(NAMES.numbers);
		await pass();
		expect(prints.map((one) => one.marks.pageNumbers)).toEqual([true, true, false]);
		// Fewer pages: the sheets past the last are taken away.
		pick('letter');
		await pass();
		expect(captions()).toHaveLength(7);
		expect(captions()[6]).toBe('modal.exportPdf.caption {"index":7,"count":7}');
		expect(printings.map((one) => one.released)).toEqual([1, 1, 1, 0]);
		// The same paper picked again prints nothing.
		pick('letter');
		await pass();
		expect(prints).toHaveLength(4);
	});

	it('keeps a file read part of the way through as far through it on another paper, and its end where it stood', async () => {
		open();
		await pass();
		// Seven pages of 700, each under a caption's 30: read 2000 down, the file fills the view to its foot.
		const onA4 = 7 * (GAP + 700);
		await scrollTo(2000);
		pick('a5');
		await pass();
		expect(captions()).toHaveLength(12);
		// Twelve taller pages now. What was read stood 2000 of 5110 down the file, and stands as far down it still.
		const onA5 = 12 * (GAP + (SHOWN * 800) / 560);
		expect(stage().scrollTop).toBeCloseTo((2000 * onA5) / onA4, 6);

		// Read at its end, a file has nothing under it to fill the view: its end stays where it stood.
		await scrollTo(onA5 - 300);
		pick('a4');
		await pass();
		expect(captions()).toHaveLength(7);
		expect(stage().scrollTop).toBeCloseTo(onA4 - 300, 6);
		expect(sections()[0]?.getBoundingClientRect().bottom).toBeCloseTo(VIEW.top + 300, 6);

		// And a file that begins in the view moves nothing.
		await scrollTo(0);
		pick('a5');
		await pass();
		expect(stage().scrollTop).toBe(0);
	});

	it('prints a moment after a mark is typed, and at once for a measure of the watermark', async () => {
		open();
		await pass();
		expect(rowNames()).toEqual([NAMES.paper, NAMES.numbers, NAMES.author, NAMES.watermark]);
		type(inputOf(NAMES.author), 'A.');
		await pass(299);
		type(inputOf(NAMES.author), '  A.   Writer ');
		// The moment begins afresh at each key: nothing yet.
		await pass(299);
		expect(prints).toHaveLength(1);
		await pass(1);
		expect(prints).toHaveLength(2);
		// A mark is printed as it is kept: one line, nothing around it.
		expect(prints[1]?.marks.author).toBe('A. Writer');

		// How a watermark is set stands only while there is one.
		type(inputOf(NAMES.watermark), 'Draft');
		expect(rowNames()).toEqual([NAMES.paper, NAMES.numbers, NAMES.author, NAMES.watermark, ...LOOK]);
		await pass(300);
		expect(prints[2]?.marks.watermark).toBe('Draft');
		const rail = inputOf(NAMES.opacity, 'input[type="range"]');
		rail.value = '32';
		rail.dispatchEvent(new Event('input'));
		await pass();
		expect(prints).toHaveLength(4);
		expect(prints[3]?.marks.style).toEqual({ ...DEFAULT_WATERMARK_STYLE, opacity: 37 });
		// What is still being composed is not yet what was typed.
		const author = inputOf(NAMES.author);
		author.value = 'zhong';
		author.dispatchEvent(Object.assign(new Event('input'), { isComposing: true }));
		await pass(300);
		expect(prints).toHaveLength(4);
		author.value = '钟';
		author.dispatchEvent(new Event('compositionend'));
		await pass(300);
		expect(prints[4]?.marks.author).toBe('钟');
	});

	it('keeps to one print at a time, and follows a choice made meanwhile with one more', async () => {
		const release = hold();
		open();
		await pass();
		expect(prints).toHaveLength(1);
		// Three choices while the first print is out: none of them prints yet.
		press(NAMES.numbers);
		await pass();
		pick('b5');
		await pass();
		type(inputOf(NAMES.author), 'A. Writer');
		await pass(300);
		expect(prints).toHaveLength(1);
		expect(status()).toBe('modal.exportPreview.drawing');
		release();
		await pass();
		// The first print is shown, old as it is, and one more follows with every choice in it.
		expect(prints).toHaveLength(2);
		expect(prints[1]).toEqual({
			document: note,
			paper: 'b5',
			marks: { watermark: '', author: 'A. Writer', style: DEFAULT_WATERMARK_STYLE, pageNumbers: false },
		});
		expect(captions()).toHaveLength(8);
		expect(printings.map((one) => [one.paper, one.released])).toEqual([
			['a4', 1],
			['b5', 0],
		]);
		// Nothing more is owed.
		await pass(1000);
		expect(prints).toHaveLength(2);
	});

	it('keeps a page on show until the one printed afresh is drawn whole', async () => {
		open();
		await pass();
		const old = sheets()[0]?.querySelector('canvas');
		expect(old?.isConnected).toBe(true);
		// The next printing's pages take their time.
		quick = false;
		press(NAMES.numbers);
		await pass();
		expect(prints).toHaveLength(2);
		expect(asked(last())).toEqual([1, 2]);
		// The old drawings stand, and the new are nowhere on the page yet.
		expect(standing()).toBe('1100000');
		expect(sheets()[0]?.querySelector('canvas')).toBe(old);
		expect(last().painted.every((one) => !one.canvas.isConnected)).toBe(true);
		// The first is whole: it takes its sheet, and the old one gives its pixels back.
		last().painted[0]?.finish();
		await pass();
		expect(sheets()[0]?.querySelector('canvas')).toBe(last().painted[0]?.canvas);
		expect([old?.isConnected, old?.width]).toEqual([false, 0]);
		expect(standing()).toBe('1100000');
		// The second could not be drawn: what stood there stays, and nothing is left behind.
		const second = sheets()[1]?.querySelector('canvas');
		last().painted[1]?.finish(false);
		await pass();
		expect(sheets()[1]?.querySelector('canvas')).toBe(second);
		expect(last().painted[1]?.canvas.width).toBe(0);

		// A printing overtaken gives up what it was still drawing.
		const slow = last();
		pick('a5');
		await pass();
		const third = last();
		expect(third).not.toBe(slow);
		expect(asked(third)).toEqual([1, 2]);
		expect(third.painted.every((one) => !one.cancelled)).toBe(true);
		press(NAMES.numbers);
		await pass();
		expect(third.painted.every((one) => one.cancelled && one.canvas.width === 0)).toBe(true);
		expect(third.released).toBe(1);
		// A page given up after it was given up changes nothing.
		third.painted[0]?.finish();
		await pass();
		expect(sheets()[0]?.querySelectorAll('canvas')).toHaveLength(1);
	});

	it('dims the pages only where one print takes its time', async () => {
		open();
		await pass();
		const dimmed = (): boolean | undefined => sections()[0]?.classList.contains('is-drawing');
		expect(dimmed()).toBe(false);
		// One that is back before the eye would miss it leaves the pages as they are.
		let release = hold();
		press(NAMES.numbers);
		await pass(399);
		expect(dimmed()).toBe(false);
		release();
		await pass();
		expect(prints).toHaveLength(2);
		await pass(1000);
		expect(dimmed()).toBe(false);
		// One that is not dims them until it is.
		release = hold();
		press(NAMES.numbers);
		await pass(400);
		expect(dimmed()).toBe(true);
		release();
		await pass();
		expect(dimmed()).toBe(false);
		expect(standing()).toBe('1100000');
	});

	it('says that the preview could not be drawn where a print fails, and shows the pages again once one does not', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		fails = true;
		const { answer } = open({ author: 'A. Writer' });
		await pass();
		expect(status()).toBe('modal.exportPreview.failed');
		expect(sheets()).toHaveLength(0);
		expect(logged).toHaveBeenCalledTimes(1);
		// The export is still the author's to ask for: it says for itself what it cannot do.
		expect(buttons().yes.disabled).toBe(false);
		fails = false;
		press(NAMES.numbers);
		await pass();
		expect(status()).toBeNull();
		expect(captions()).toHaveLength(7);
		expect(standing()).toBe('1100000');
		// And a print that fails after one that did not takes the pages away again.
		fails = true;
		pick('a5');
		await pass();
		expect(status()).toBe('modal.exportPreview.failed');
		expect(document.querySelectorAll('canvas')).toHaveLength(0);
		expect(printings[0]?.released).toBe(1);
		buttons().yes.click();
		await pass();
		expect(answer()).toEqual(choiceOf({ paper: 'a5', pageNumbers: false, author: 'A. Writer' }));
	});

	it('answers the choices in hand when Export is pressed, and gives up all it held', async () => {
		const { answer } = open();
		await pass();
		pick('letter');
		press(NAMES.numbers);
		type(inputOf(NAMES.author), '  A.   Writer ');
		type(inputOf(NAMES.watermark), ' Draft\tcopy ');
		const rail = inputOf(NAMES.density, 'input[type="range"]');
		rail.value = '14';
		rail.dispatchEvent(new Event('input'));
		buttons().yes.click();
		expect(answer()).toBeUndefined();
		await pass();
		expect(answer()).toEqual({
			paper: 'letter',
			pageNumbers: false,
			watermark: 'Draft copy',
			author: 'A. Writer',
			watermarkStyle: { ...DEFAULT_WATERMARK_STYLE, density: 15 },
		});
		// Every printing is given up once, and every canvas.
		expect(printings.every((one) => one.released === 1)).toBe(true);
		expect(document.querySelectorAll('canvas')).toHaveLength(0);
		// Nothing is printed for a dialog that has gone, whatever was still owed.
		const count = prints.length;
		await pass(2000);
		expect(prints).toHaveLength(count);
	});

	it('answers nothing where it is closed, and gives up a print that comes back after', async () => {
		const { answer } = open({ watermark: 'Draft' });
		await pass();
		press(NAMES.numbers);
		buttons().cancel.click();
		await pass();
		expect(answer()).toBeNull();
		expect(printings.every((one) => one.released === 1)).toBe(true);

		// Closed while its first print is out: what comes back is opened by no one.
		const release = hold();
		const again = open();
		await pass();
		dialog().close();
		await pass();
		expect(again.answer()).toBeNull();
		const before = printings.length;
		release();
		await pass();
		expect(printings).toHaveLength(before);
		expect(document.querySelectorAll('canvas')).toHaveLength(0);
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
		expect(answer()).toEqual(choiceOf({ author: 'A. Writer' }));
	});
});
