/**
 * What the two dialogs that show an export before it is written have in
 * common. Each shows what the export makes, pictures or pages, in a pane
 * on the left, beside the choices that change it, a row each, with Cancel
 * and Export under them. And each sets the same two marks: the author's
 * line, and the watermark with how its words are set.
 *
 * An export of a whole manuscript is shown whole, a part for each file or
 * each note, one under another in the pane. Nothing of a part is made
 * until it comes near the view, so a long manuscript opens as quickly as
 * a short one, and what was made for a part is given up again when it is
 * left far behind.
 *
 * The choices stand a row each, the name on the left and the control at
 * the row's end, as the settings page and the typography popover lay the
 * same kind of choice out, and a measure is set on the slider those two
 * share: its value in words, the button that puts it back, and the rail.
 */

import { Setting } from 'obsidian';

import {
	DEFAULT_WATERMARK_STYLE,
	EXPORT_MARK_MAX,
	exportMarkText,
	pageNumberText,
	watermarkColor,
	watermarkMeasureText,
	watermarkStops,
	type ExportDocument,
	type ExportMarks,
	type WatermarkMeasure,
	type WatermarkStyle,
} from '../domain';
import { addColorWell, addStopSlider, nameControl } from './presentation-controls';

export type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** The class every part of a preview dialog is named under. */
export const PREVIEW_BLOCK = 'snowflake-method-export-preview';

/** How long after the last key what was typed is drawn, in milliseconds. */
export const SETTLE_MS = 300;

/** The key of the name each of the watermark's measures has, which is its name on the settings page. */
const MEASURE_NAMES: Readonly<Record<WatermarkMeasure, string>> = {
	size: 'settings.exportWatermarkSize.name',
	opacity: 'settings.exportWatermarkOpacity.name',
	rotation: 'settings.exportWatermarkRotation.name',
	density: 'settings.exportWatermarkDensity.name',
};

/**
 * Tells what is typed into a box as it is typed. What an input method is
 * still composing is not yet what was typed.
 */
export function whenTyped(input: HTMLInputElement, onInput: (value: string) => void): void {
	input.addEventListener('input', (event) => {
		// Read off the event as it is, whichever window made it.
		if ('isComposing' in event && event.isComposing === true) return;
		onInput(input.value);
	});
	input.addEventListener('compositionend', () => {
		onInput(input.value);
	});
}

/** The marks as a dialog holds them: the two lines as they were typed, and how the watermark is set. */
export interface MarkFields {
	watermark: string;
	author: string;
	style: WatermarkStyle;
}

/** The marks as they will be drawn: each line as it is kept, nothing around it. */
export function marksOf(fields: MarkFields): ExportMarks {
	return {
		watermark: exportMarkText(fields.watermark),
		author: exportMarkText(fields.author),
		style: { ...fields.style },
	};
}

/**
 * The rows that set the marks: the author's line, the watermark, and under
 * it how the watermark is set, a row a measure in the order the settings
 * page has them, each with the button that puts its own measure back. The
 * fields are kept as the rows are answered, and `changed` is told after
 * each answer how long the drawing may wait: a moment for what is typed,
 * and no time for a slider or the color, which are followed as they move.
 */
export function buildMarkRows(
	rows: HTMLElement,
	t: Translate,
	fields: MarkFields,
	changed: (wait: number) => void,
): void {
	const authorRow = new Setting(rows).setName(t('settings.exportAuthor.name'));
	authorRow.addText((text) => {
		text.inputEl.maxLength = EXPORT_MARK_MAX;
		nameControl(authorRow, text.inputEl);
		text.setValue(fields.author);
		whenTyped(text.inputEl, (value) => {
			fields.author = value;
			changed(SETTLE_MS);
		});
	});

	const watermarkRow = new Setting(rows).setName(t('settings.exportWatermark.name'));
	// How a watermark is set stands under its row, and only while there is one to set.
	const look = rows.createDiv({ cls: `${PREVIEW_BLOCK}-look` });
	watermarkRow.addText((text) => {
		text.inputEl.maxLength = EXPORT_MARK_MAX;
		nameControl(watermarkRow, text.inputEl);
		text.setValue(fields.watermark);
		whenTyped(text.inputEl, (value) => {
			fields.watermark = value;
			look.toggle(exportMarkText(value).length > 0);
			changed(SETTLE_MS);
		});
	});

	const resetLabel = t('settings.manuscriptAppearance.reset');
	const restyle = (next: WatermarkStyle): void => {
		fields.style = next;
		changed(0);
	};
	const measureRow = (measure: WatermarkMeasure): void => {
		const row = new Setting(look).setName(t(MEASURE_NAMES[measure]));
		addStopSlider(row, {
			stops: watermarkStops(measure),
			value: fields.style[measure],
			resetValue: DEFAULT_WATERMARK_STYLE[measure],
			resetLabel,
			format: (value) => watermarkMeasureText(measure, value),
			onPick: (value) => {
				if (value !== fields.style[measure]) restyle({ ...fields.style, [measure]: value });
			},
		});
		nameControl(row, row.controlEl.querySelector('input[type="range"]'));
	};
	measureRow('size');
	// The color: the button that puts it back, as a slider's row has one, then a
	// well as wide as the rails above and below it. The system's picker is followed as it is turned.
	const colorRow = new Setting(look).setName(t('settings.exportWatermarkColor.name'));
	addColorWell(colorRow, {
		value: fields.style.color,
		resetValue: DEFAULT_WATERMARK_STYLE.color,
		resetLabel,
		live: true,
		onPick: (picked) => {
			const color = watermarkColor(picked);
			if (color !== fields.style.color) restyle({ ...fields.style, color });
		},
	});
	measureRow('opacity');
	measureRow('rotation');
	measureRow('density');
	look.toggle(exportMarkText(fields.watermark).length > 0);
}

/** The parts of a preview dialog that its own code fills and follows. */
export interface PreviewFrame {
	/** The pane what is shown stands in, which scrolls. */
	stage: HTMLElement;
	/** Where the choices go, a row each. */
	rows: HTMLElement;
	/** The button that exports. */
	confirm: HTMLButtonElement;
	/** Stops following the pane. */
	release(): void;
}

/** What a preview dialog is told as it is used. */
export interface PreviewFrameHooks {
	/** The pane was scrolled, or made another size. */
	moved(): void;
	cancel(): void;
	confirm(): void;
}

/**
 * Lays a preview dialog out in its content: the pane beside the empty
 * column the choices go in, and the two buttons under them. The pane is
 * empty until its parts are stood in it.
 */
export function buildPreviewFrame(
	contentEl: HTMLElement,
	t: Translate,
	hooks: PreviewFrameHooks,
): PreviewFrame {
	contentEl.empty();
	const frame = contentEl.createDiv({ cls: PREVIEW_BLOCK });
	// The holder is as tall as the row it stands in, and what is shown scrolls inside it.
	const view = frame.createDiv({ cls: `${PREVIEW_BLOCK}-view` });
	const stage = view.createDiv({
		cls: `${PREVIEW_BLOCK}-stage`,
		attr: { role: 'group', 'aria-label': t('modal.exportPreview.preview'), tabindex: '0' },
	});
	// A sheet is drawn where it comes into view, and again where the dialog is made another size.
	stage.addEventListener(
		'scroll',
		() => {
			hooks.moved();
		},
		{ passive: true },
	);
	let watcher: ResizeObserver | null = null;
	if (typeof ResizeObserver !== 'undefined') {
		watcher = new ResizeObserver(() => {
			hooks.moved();
		});
		watcher.observe(stage);
	}
	const rows = frame.createDiv({ cls: `${PREVIEW_BLOCK}-rows` });

	const actions = contentEl.createDiv({ cls: 'snowflake-method-modal-actions' });
	const cancel = actions.createEl('button', {
		text: t('common.cancel'),
		attr: { type: 'button' },
	});
	cancel.addEventListener('click', () => {
		hooks.cancel();
	});
	const confirm = actions.createEl('button', {
		cls: 'mod-cta',
		text: t('modal.exportPreview.confirm'),
		attr: { type: 'button' },
	});
	confirm.addEventListener('click', () => {
		hooks.confirm();
	});
	return {
		stage,
		rows,
		confirm,
		release: () => {
			watcher?.disconnect();
			watcher = null;
		},
	};
}

/** One part of what a preview shows: a note of its own, or a file that holds every note. */
export interface PreviewSection {
	/** The part: its heading, where the preview has more parts than one, and its body under it. */
	el: HTMLElement;
	/** Where the part's pictures or pages stand, or the sheet that waits for them. */
	body: HTMLElement;
}

/** How large something stands, in CSS pixels. */
export interface PreviewShape {
	width: number;
	height: number;
}

/**
 * Stands a part in the pane for each title, in place of whatever stood
 * there. Where there are several, each begins with its title and which of
 * them it is, as a page's foot says it. Every part waits to be drawn.
 */
export function buildPreviewSections(
	stage: HTMLElement,
	t: Translate,
	titles: readonly string[],
): PreviewSection[] {
	stage.empty();
	return titles.map((title, index) => {
		const el = stage.createDiv({ cls: `${PREVIEW_BLOCK}-section` });
		if (titles.length > 1) {
			const heading = el.createDiv({
				cls: `${PREVIEW_BLOCK}-heading`,
				attr: { role: 'heading', 'aria-level': '3' },
			});
			heading.createSpan({ cls: `${PREVIEW_BLOCK}-heading-title`, text: title });
			heading.createSpan({
				cls: `${PREVIEW_BLOCK}-heading-place`,
				text: pageNumberText(index + 1, titles.length),
			});
		}
		const section = { el, body: el.createDiv({ cls: `${PREVIEW_BLOCK}-body` }) };
		showPreviewPending(section, t, null);
		return section;
	});
}

/**
 * Stands an empty sheet in a part that has nothing drawn yet, which says
 * that it is being drawn. The sheet is as large as what is to come is
 * guessed to be, where there is a guess, so the pane is about as long
 * before a part is drawn as after.
 */
export function showPreviewPending(section: PreviewSection, t: Translate, shape: PreviewShape | null): void {
	section.body.empty();
	const sheet = section.body.createDiv({ cls: `${PREVIEW_BLOCK}-pending` });
	if (shape !== null) shapePreviewPending(sheet, shape);
	sheet.createDiv({ cls: `${PREVIEW_BLOCK}-status`, text: t('modal.exportPreview.drawing') });
}

/** The sheet a part waits under, or null where the part is drawn or could not be. */
export function previewPendingOf(section: PreviewSection): HTMLElement | null {
	// A part's body holds the one waiting sheet, or its pictures, which hold none.
	return section.body.querySelector<HTMLElement>(`.${PREVIEW_BLOCK}-pending`);
}

/** Gives a waiting sheet the size of a guess. */
export function shapePreviewPending(sheet: HTMLElement, shape: PreviewShape): void {
	sheet.setCssProps({
		'--snowflake-method-export-preview-width': `${String(Math.max(1, Math.round(shape.width)))}px`,
		'--snowflake-method-export-preview-shape': `${String(Math.max(1, Math.round(shape.width)))} / ${String(Math.max(1, Math.round(shape.height)))}`,
	});
}

/** Says in a part that it could not be shown, in place of whatever stood there. */
export function showPreviewFailure(section: PreviewSection, t: Translate): void {
	section.body.empty();
	section.body.createDiv({ cls: `${PREVIEW_BLOCK}-status`, text: t('modal.exportPreview.failed') });
}

/** How far a part stands from the pane's view, in the view's own heights: nought where any of it is in view. */
export function previewDistance(view: DOMRect, box: DOMRect): number {
	if (view.height <= 0) return 0;
	if (box.bottom < view.top) return (view.top - box.bottom) / view.height;
	if (box.top > view.bottom) return (box.top - view.bottom) / view.height;
	return 0;
}

/**
 * Changes what a part holds and keeps the pane where it was being read.
 *
 * A part that begins above the view and comes out taller or shorter would
 * push what is read down the pane or pull it up. Where the part ends above
 * the view or inside it, what is read is whatever follows it: the pane is
 * scrolled by as much as the part changed, and the part's end stays where
 * it stood. Where the part fills the view to its foot, what is read is the
 * part itself: the pane is scrolled to the same share of the way through
 * it, so a chapter read a third of the way in is a third of the way in on
 * another paper too, however many more pages it takes there.
 */
export function holdPreviewPlace(stage: HTMLElement, section: PreviewSection, change: () => void): void {
	const view = stage.getBoundingClientRect();
	const before = section.el.getBoundingClientRect();
	change();
	if (view.height <= 0 || before.top >= view.top) return;
	const after = section.el.getBoundingClientRect().height;
	if (after === before.height) return;
	if (before.bottom <= view.bottom || before.height <= 0) {
		stage.scrollTop += after - before.height;
		return;
	}
	const into = view.top - before.top;
	stage.scrollTop += (into * after) / before.height - into;
}

/** What a block weighs besides its letters: the room it ends its last line with and stands apart by. */
const BLOCK_WEIGHT = 40;

/** How much a document says, which is what its size is guessed by before it is drawn: its letters, and a line's worth for each block. */
export function previewWeight(document: ExportDocument): number {
	let weight = 0;
	for (const note of document.notes) {
		for (const block of note.blocks) {
			weight += BLOCK_WEIGHT;
			for (const line of block.lines) {
				for (const run of line.runs) weight += run.text.length;
			}
		}
	}
	return Math.max(1, weight);
}
