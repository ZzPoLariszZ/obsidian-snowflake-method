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
	class Modal extends runtime.Modal {
		// On the page from the start: a dialog is made to be opened.
		modalEl = document.body.createDiv({ cls: 'modal' });
		titleEl = this.modalEl.createDiv({ cls: 'modal-title' });
		contentEl = this.modalEl.createDiv({ cls: 'modal-content' });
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
	/** A row as the app lays one out, with real controls a test can press, type in and move. */
	class Setting {
		readonly settingEl: HTMLElement;
		readonly infoEl: HTMLElement;
		readonly nameEl: HTMLElement;
		readonly descEl: HTMLElement;
		readonly controlEl: HTMLElement;
		constructor(container: HTMLElement) {
			this.settingEl = container.createDiv({ cls: 'setting-item' });
			this.infoEl = this.settingEl.createDiv({ cls: 'setting-item-info' });
			this.nameEl = this.infoEl.createDiv({ cls: 'setting-item-name' });
			this.descEl = this.infoEl.createDiv({ cls: 'setting-item-description' });
			this.controlEl = this.settingEl.createDiv({ cls: 'setting-item-control' });
		}
		setName(name: string): this {
			this.nameEl.textContent = name;
			return this;
		}
		addToggle(build: (component: unknown) => void): this {
			const toggleEl = this.controlEl.createDiv({ cls: 'checkbox-container' });
			const box = toggleEl.createEl('input', { attr: { type: 'checkbox' } });
			let handler = (_on: boolean): void => undefined;
			const component = {
				toggleEl,
				setValue: (on: boolean) => {
					box.checked = on;
					toggleEl.classList.toggle('is-enabled', on);
					return component;
				},
				getValue: (): boolean => box.checked,
				onChange: (next: (on: boolean) => void) => {
					handler = next;
					return component;
				},
			};
			// The switch is pressed on its holder, as the app's is.
			toggleEl.addEventListener('click', () => {
				component.setValue(!box.checked);
				handler(box.checked);
			});
			build(component);
			return this;
		}
		addText(build: (component: unknown) => void): this {
			const inputEl = this.controlEl.createEl('input', { attr: { type: 'text' } });
			const component = {
				inputEl,
				setValue: (value: string) => {
					inputEl.value = value;
					return component;
				},
				getValue: (): string => inputEl.value,
			};
			build(component);
			return this;
		}
		addExtraButton(build: (component: unknown) => void): this {
			const extraSettingsEl = this.controlEl.createDiv({ cls: 'clickable-icon extra-setting-button' });
			let handler = (): void => undefined;
			const component = {
				extraSettingsEl,
				disabled: false,
				setIcon: () => component,
				setTooltip: (label: string) => {
					extraSettingsEl.setAttribute('aria-label', label);
					return component;
				},
				onClick: (next: () => void) => {
					handler = next;
					return component;
				},
				setDisabled: (disabled: boolean) => {
					component.disabled = disabled;
					extraSettingsEl.classList.toggle('is-disabled', disabled);
					return component;
				},
			};
			extraSettingsEl.addEventListener('click', () => {
				if (!component.disabled) handler();
			});
			build(component);
			return this;
		}
		addSlider(build: (component: unknown) => void): this {
			const sliderEl = this.controlEl.createEl('input', { cls: 'slider', attr: { type: 'range' } });
			let handler = (_value: number): void => undefined;
			const component = {
				sliderEl,
				setLimits: (min: number, max: number, step: number) => {
					sliderEl.min = String(min);
					sliderEl.max = String(max);
					sliderEl.step = String(step);
					return component;
				},
				setValue: (value: number) => {
					sliderEl.value = String(value);
					return component;
				},
				getValue: (): number => Number(sliderEl.value),
				setInstant: () => component,
				setDisplayFormat: () => component,
				setDynamicTooltip: () => component,
				onChange: (next: (value: number) => void) => {
					handler = next;
					return component;
				},
			};
			// The rail answers as its handle moves, which is how the dialog's rails are set.
			sliderEl.addEventListener('input', () => {
				handler(Number(sliderEl.value));
			});
			build(component);
			return this;
		}
	}
	return { ...runtime, Modal, Setting };
});

import type { App } from 'obsidian';

import { DEFAULT_WATERMARK_STYLE, type ExportDocument, type ExportMarks, type WatermarkStyle } from '../../src/domain';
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
/** The room over the first sheet and between two, as the page lays them out. */
const GAP = 30;

const note: ExportDocument = {
	title: 'Chapter 1',
	notes: [{ title: 'Chapter 1', blocks: [] }],
	separator: 'blank',
	language: 'en',
	script: 'latin',
};

/** One layout the dialog asked for: at which height, what it was asked to draw since, and how often it was given up. */
interface Shown {
	height: number | null;
	pictures: { width: number; height: number }[];
	painted: { index: number; top: number; tall: number; marks: ExportMarks }[];
	released: number;
}

let shows: Shown[];
/** Whether the page can lay the note out, and what a layout waits on before it answers. */
let fails: boolean;
let held: Promise<void> | null;
let asked: (number | null)[];

const drawer = {
	preview: async (_document: ExportDocument, height: number | null): Promise<ImagePreview> => {
		asked.push(height);
		const wait = held;
		if (wait !== null) await wait;
		if (fails) throw new Error('This page has no canvas to draw on.');
		const pictures =
			height === null
				? [{ width: WIDE, height: TALL }]
				: Array.from({ length: Math.ceil(TALL / height) }, (_, at) => ({
						width: WIDE,
						height: Math.min(height, TALL - at * height),
					}));
		const mine: Shown = { height, pictures, painted: [], released: 0 };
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
	splitImages: false,
	splitHeight: 8000,
	watermark: '',
	author: '',
	watermarkStyle: { ...DEFAULT_WATERMARK_STYLE },
	...over,
});

/** Opens the dialog and hands back what it answers once it is closed. */
function open(over: Partial<ImageExportChoice> = {}, notes = 1): { answer: () => ImageExportChoice | null | undefined } {
	let answered: ImageExportChoice | null | undefined;
	void previewImageExport(app, t, drawer, { shown: note, notes, choice: choiceOf(over) }).then((choice) => {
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

const NAMES = {
	split: 'settings.exportSplitImages.name',
	height: 'modal.exportImage.height',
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
	fails = false;
	held = null;
	// Where the pane and each sheet stand: a sheet is shown at half its picture's size,
	// one under another, and moves up as the pane is scrolled.
	vi.spyOn(window.HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
		this: HTMLElement,
	): DOMRect {
		const box = (top: number, height: number): DOMRect =>
			({ top, bottom: top + height, left: 0, right: WIDE / 2, width: WIDE / 2, height }) as DOMRect;
		if (this.classList.contains(`${BLOCK}-stage`)) return box(VIEW.top, VIEW.height);
		if (this.classList.contains(`${BLOCK}-sheet`)) {
			const pane = this.closest<HTMLElement>(`.${BLOCK}-stage`);
			let top = VIEW.top + GAP - (pane?.scrollTop ?? 0);
			for (const sheet of pane?.querySelectorAll<HTMLElement>(`.${BLOCK}-sheet`) ?? []) {
				const shape = sheet.style.getPropertyValue('--snowflake-method-export-preview-shape');
				const tall = Number(shape.split('/')[1] ?? '0') / 2;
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

describe('the dialog an export of pictures opens first', () => {
	it('opens on the choices the settings hold, and draws the note’s pictures before anything is written', async () => {
		const { answer } = open();
		const one = dialog();
		expect(one.titleEl.textContent).toBe('modal.exportImage.title');
		expect(one.modalEl.classList.contains('snowflake-method-dialog')).toBe(true);
		expect(one.modalEl.classList.contains(`${BLOCK}-modal`)).toBe(true);
		// The pane says it is drawing until the pictures are laid out.
		expect(status()).toBe('modal.exportImage.drawing');
		expect(stage().classList.contains('is-drawing')).toBe(true);
		expect([stage().getAttribute('role'), stage().getAttribute('aria-label'), stage().getAttribute('tabindex')]).toEqual([
			'group',
			'modal.exportImage.preview',
			'0',
		]);
		// A note kept whole has no height to ask for, and no watermark has nothing to set.
		expect(rowNames()).toEqual([NAMES.split, NAMES.author, NAMES.watermark]);
		expect(inputOf(NAMES.split, 'input[type="checkbox"]').checked).toBe(false);
		expect([inputOf(NAMES.author).value, inputOf(NAMES.watermark).value]).toEqual(['', '']);
		// One note has no other to tell it from.
		expect(find(`.${BLOCK}-note`)).toBeNull();
		// The buttons run from the mildest to the one that writes.
		expect([buttons().cancel.textContent, buttons().yes.textContent]).toEqual(['common.cancel', 'modal.exportImage.confirm']);
		expect([buttons().yes.classList.contains('mod-cta'), buttons().yes.disabled]).toEqual([true, false]);

		await pass();
		// Laid out whole, as the files would be.
		expect(asked).toEqual([null]);
		expect(status()).toBeNull();
		expect(stage().classList.contains('is-drawing')).toBe(false);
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
		expect(last().painted[0]?.marks).toEqual({ watermark: '', author: '', style: DEFAULT_WATERMARK_STYLE });
		// Nothing is answered while the dialog stands.
		expect(answer()).toBeUndefined();
	});

	it('says which note it shows where an export draws several', async () => {
		open({}, 14);
		const line = find(`.${BLOCK}-note`);
		expect(line?.textContent).toBe('modal.exportImage.first {"note":"Chapter 1","count":14}');
		// Above the pictures and the rows alike.
		expect(line?.nextElementSibling?.classList.contains(BLOCK)).toBe(true);
		await pass();
	});

	it('opens on a cut note with its height, and on a watermark with how it is set, a row a measure', async () => {
		const style: WatermarkStyle = { size: 28, color: '#c0392b', opacity: 40, rotation: -45, density: 8 };
		open({ splitImages: true, splitHeight: 3000, watermark: 'Draft', author: 'A. Writer', watermarkStyle: style });
		await pass();
		expect(rowNames()).toEqual([NAMES.split, NAMES.height, NAMES.author, NAMES.watermark, ...LOOK]);
		expect(inputOf(NAMES.split, 'input[type="checkbox"]').checked).toBe(true);
		// A box for a whole number of pixels inside what a picture may be.
		const height = inputOf(NAMES.height);
		expect([height.type, height.min, height.max, height.step, height.inputMode, height.value]).toEqual([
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
			['0', '19', '1', '7', '40%'],
			['0', '36', '1', '9', '-45°'],
			['0', '14', '1', '7', '8'],
		]);
		expect(inputOf(NAMES.color, 'input[type="color"]').value).toBe('#c0392b');
		// Every way back is ready, since nothing stands where it would be put.
		expect(LOOK.map((name) => resetOf(name).classList.contains('is-disabled'))).toEqual([false, false, false, false, false]);
		// Cut at the height in hand, and drawn with the marks in hand.
		expect(asked).toEqual([3000]);
		expect(captions()).toEqual([
			'modal.exportImage.caption {"index":1,"count":2,"width":360,"height":3000}',
			'modal.exportImage.caption {"index":2,"count":2,"width":360,"height":2000}',
		]);
		expect(last().painted[0]?.marks).toEqual({ watermark: 'Draft', author: 'A. Writer', style });
	});

	it('names every control by its row’s own name, and raises no hint of its own over one', async () => {
		open({ splitImages: true, watermark: 'Draft' });
		await pass();
		const named = all<HTMLInputElement>(`.${BLOCK}-rows input`).map((input) => {
			const id = input.getAttribute('aria-labelledby');
			return [id === null ? null : document.getElementById(id)?.textContent, input.getAttribute('aria-label')];
		});
		expect(named).toEqual([
			[NAMES.split, null],
			[NAMES.height, null],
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
		press(NAMES.split);
		type(inputOf(NAMES.height), '3000');
		type(inputOf(NAMES.author), '  A.   Writer ');
		type(inputOf(NAMES.watermark), ' Draft\tcopy ');
		buttons().yes.click();
		expect(answer()).toBeUndefined();
		await pass();
		expect(answer()).toEqual({
			splitImages: true,
			splitHeight: 3000,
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
		press(NAMES.split);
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
		expect(rowNames()).toEqual([NAMES.split, NAMES.author, NAMES.watermark]);
		type(inputOf(NAMES.watermark), 'Draft');
		// The rows come at once, in the order the settings page has them.
		expect(rowNames()).toEqual([NAMES.split, NAMES.author, NAMES.watermark, ...LOOK]);
		// Spaces alone are no watermark.
		type(inputOf(NAMES.watermark), '   ');
		expect(rowNames()).toEqual([NAMES.split, NAMES.author, NAMES.watermark]);
		type(inputOf(NAMES.watermark), 'Draft');
		await pass(300);
		const first = last();
		expect(new Set(first.painted.slice(-3).map((one) => one.marks.watermark))).toEqual(new Set(['Draft']));

		// A handle moved is drawn by with no wait, and the note is not laid out again.
		first.painted.length = 0;
		const rail = inputOf(NAMES.opacity, 'input[type="range"]');
		rail.value = '7';
		rail.dispatchEvent(new Event('input'));
		expect([wordsOf(NAMES.opacity), rail.getAttribute('aria-valuetext')]).toEqual(['40%', '40%']);
		expect(resetOf(NAMES.opacity).classList.contains('is-disabled')).toBe(false);
		await pass();
		expect(new Set(first.painted.map((one) => one.marks.style.opacity))).toEqual(new Set([40]));
		expect(first.painted).toHaveLength(3);
		expect(asked).toEqual([null]);

		// The way back puts that measure where it stands unchosen, and no other.
		const size = inputOf(NAMES.size, 'input[type="range"]');
		size.value = '32';
		size.dispatchEvent(new Event('input'));
		resetOf(NAMES.opacity).click();
		expect([wordsOf(NAMES.opacity), rail.value, wordsOf(NAMES.size)]).toEqual(['15%', '2', '40 px']);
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
			splitImages: false,
			splitHeight: 8000,
			watermark: 'Draft',
			author: '',
			watermarkStyle: { ...DEFAULT_WATERMARK_STYLE, size: 40, color: '#336699' },
		});
	});

	it('lays the note out again where a choice changes its pictures: cut or whole at once, a height a moment after it is typed', async () => {
		open({ splitHeight: 3000 });
		await pass();
		const whole = last();
		// Cut: the height's row comes with it, and the pictures are laid out at that height.
		press(NAMES.split);
		expect(rowNames()).toEqual([NAMES.split, NAMES.height, NAMES.author, NAMES.watermark]);
		// The pictures shown stay, dimmed, until the new ones are ready.
		await pass();
		expect(asked).toEqual([null, 3000]);
		expect(whole.released).toBe(1);
		expect(captions()).toHaveLength(2);
		expect(stage().classList.contains('is-drawing')).toBe(false);
		// The first picture's tiles are drawn, its last as tall as what is left of it.
		// The second stands more than a screen under the pane, so nothing of it is drawn yet.
		expect(painted(last())).toEqual(['0:0+1024', '0:1024+1024', '0:2048+952']);
		// A height typed is waited on, so a number half typed is not drawn by.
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
		// Whole again: the height's row goes, and the note is one picture.
		press(NAMES.split);
		await pass();
		expect(rowNames()).toEqual([NAMES.split, NAMES.author, NAMES.watermark]);
		expect(asked[asked.length - 1]).toBeNull();
		expect(captions()).toHaveLength(1);
		// Every layout but the one on show was given up, once.
		expect(shows.map((shown) => shown.released)).toEqual([1, 1, 1, 1, 0]);
	});

	it('says what is wrong with a height in the height’s own row, and takes Export away until it is put right', async () => {
		const { answer } = open({ splitImages: true, splitHeight: 3000 });
		await pass();
		const warning = (): HTMLElement | null => rowOf(NAMES.height).querySelector<HTMLElement>('.snowflake-method-field-warning');
		expect([warning()?.hidden, warning()?.getAttribute('role'), buttons().yes.disabled]).toEqual([true, 'alert', false]);
		for (const wrong of ['999', '16001', '2000.5', '', 'tall']) {
			type(inputOf(NAMES.height), wrong);
			expect([warning()?.hidden, warning()?.textContent], wrong).toEqual([
				false,
				'settings.exportSplitHeight.invalid {"min":1000,"max":16000}',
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
		// Kept whole, the note is held to no height, so a height that is none stands in nobody's way.
		press(NAMES.split);
		expect(buttons().yes.disabled).toBe(false);
		press(NAMES.split);
		expect([warning()?.hidden, buttons().yes.disabled]).toEqual([false, true]);
		// Put right, the words go and the pictures are laid out by it.
		type(inputOf(NAMES.height), '1000');
		expect([warning()?.hidden, warning()?.textContent, inputOf(NAMES.height).hasAttribute('aria-invalid')]).toEqual([true, '', false]);
		await pass(300);
		expect(asked[asked.length - 1]).toBe(1000);
		buttons().yes.click();
		await pass();
		expect(answer()?.splitHeight).toBe(1000);
	});

	it('keeps the height that stood where a note is exported whole beside a height that cannot be read', async () => {
		const { answer } = open({ splitImages: true, splitHeight: 3000 });
		await pass();
		type(inputOf(NAMES.height), '12');
		press(NAMES.split);
		buttons().yes.click();
		await pass();
		expect(answer()).toMatchObject({ splitImages: false, splitHeight: 3000 });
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
		open({ splitHeight: 3000 });
		await pass();
		// The first layout has not answered, and a second is asked for.
		expect([asked, shows]).toEqual([[null], []]);
		press(NAMES.split);
		await pass();
		expect(asked).toEqual([null, 3000]);
		held = null;
		release();
		await pass();
		// Both answered together. The one asked for last is shown, and the other was given up at once.
		expect(shows).toHaveLength(2);
		const shownAt = shows.find((shown) => shown.released === 0);
		expect(shows.filter((shown) => shown.released === 1)).toHaveLength(1);
		expect(shownAt?.height).toBe(3000);
		expect(captions()).toHaveLength(2);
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
		expect(status()).toBe('modal.exportImage.failed');
		expect(stage().classList.contains('is-drawing')).toBe(false);
		expect(captions()).toEqual([]);
		expect(logged).toHaveBeenCalledOnce();
		// The export itself says what went wrong, so the way on is not taken away here.
		expect(buttons().yes.disabled).toBe(false);
		// Drawn again once the page can.
		fails = false;
		press(NAMES.split);
		await pass();
		expect(status()).toBeNull();
		expect(captions()).toHaveLength(1);
		buttons().yes.click();
		await pass();
		expect(answer()).toMatchObject({ splitImages: true, author: 'A. Writer' });
	});
});
