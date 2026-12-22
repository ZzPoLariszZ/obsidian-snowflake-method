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
/** The room over the first sheet and between two, as the page lays them out. */
const GAP = 30;
/** Each paper's page in CSS pixels, and how many pages the note takes on it. */
const PAPERS: Record<ExportPaper, { width: number; height: number; pages: number }> = {
	a4: { width: 800, height: 1120, pages: 7 },
	letter: { width: 816, height: 1056, pages: 7 },
	a5: { width: 560, height: 800, pages: 12 },
	b5: { width: 688, height: 972, pages: 8 },
};

const note: ExportDocument = {
	title: 'Chapter 1',
	notes: [{ title: 'Chapter 1', blocks: [] }],
	separator: 'blank',
	language: 'en',
	script: 'latin',
};

/** One drawing of a page that a printing was asked for. */
interface Painting {
	index: number;
	width: number;
	canvas: HTMLCanvasElement;
	cancelled: boolean;
	/** Stands the page on its canvas, or says it could not be drawn. */
	finish(whole?: boolean): void;
}

/** One printing the dialog opened: what it was printed with, what was drawn of it, and how often it was given up. */
interface Printing {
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
		const mine: Printing = { paper: printed.paper, marks: printed.marks, painted: [], released: 0, doc };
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

/** Opens the dialog and hands back what it answers once it is closed. */
function open(over: Partial<PdfExportChoice> = {}, notes = 1): { answer: () => PdfExportChoice | null | undefined } {
	let answered: PdfExportChoice | null | undefined;
	void previewPdfExport(app, t, tools, { shown: note, notes, choice: choiceOf(over) }).then((choice) => {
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
	// Where the pane and each sheet stand: every sheet is shown five hundred wide, of its
	// paper's own shape, one under another, and moves up as the pane is scrolled.
	vi.spyOn(window.HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
		this: HTMLElement,
	): DOMRect {
		const box = (top: number, height: number): DOMRect =>
			({ top, bottom: top + height, left: 0, right: SHOWN, width: SHOWN, height }) as DOMRect;
		if (this.classList.contains(`${BLOCK}-stage`)) return box(VIEW.top, VIEW.height);
		if (this.classList.contains(`${BLOCK}-sheet`)) {
			const pane = this.closest<HTMLElement>(`.${BLOCK}-stage`);
			let top = VIEW.top + GAP - (pane?.scrollTop ?? 0);
			for (const sheet of pane?.querySelectorAll<HTMLElement>(`.${BLOCK}-sheet`) ?? []) {
				const [wide, high] = sheet.style
					.getPropertyValue('--snowflake-method-export-preview-shape')
					.split('/')
					.map(Number);
				const tall = (SHOWN * (high ?? 0)) / (wide ?? 1);
				if (sheet === this) return box(top, tall);
				top += tall + GAP;
			}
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
		// Until the print is back, the pane says what it is waiting for.
		expect(status()).toBe('modal.exportPreview.drawing');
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

	it('says which note is shown where the export prints more than one', async () => {
		open({}, 14);
		await pass();
		expect(find(`.${BLOCK}-note`)?.textContent).toBe('modal.exportPreview.first {"note":"Chapter 1","count":14}');
		dialog().close();
		open();
		await pass();
		expect(find(`.${BLOCK}-note`)).toBeNull();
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
		rail.value = '7';
		rail.dispatchEvent(new Event('input'));
		await pass();
		expect(prints).toHaveLength(4);
		expect(prints[3]?.marks.style).toEqual({ ...DEFAULT_WATERMARK_STYLE, opacity: 40 });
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
		expect(stage().classList.contains('is-drawing')).toBe(false);
		// One that is back before the eye would miss it leaves the pages as they are.
		let release = hold();
		press(NAMES.numbers);
		await pass(399);
		expect(stage().classList.contains('is-drawing')).toBe(false);
		release();
		await pass();
		expect(prints).toHaveLength(2);
		await pass(1000);
		expect(stage().classList.contains('is-drawing')).toBe(false);
		// One that is not dims them until it is.
		release = hold();
		press(NAMES.numbers);
		await pass(400);
		expect(stage().classList.contains('is-drawing')).toBe(true);
		release();
		await pass();
		expect(stage().classList.contains('is-drawing')).toBe(false);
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
