/**
 * What the two dialogs that show an export before it is written have in
 * common. Each shows what one note makes, pictures or pages, in a pane on
 * the left, beside the choices that change it, a row each, with Cancel and
 * Export under them. And each sets the same two marks: the author's line,
 * and the watermark with how its words are set.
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
	watermarkColor,
	watermarkMeasureText,
	watermarkStops,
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
 * Lays a preview dialog out in its content: a line that says which note is
 * shown, where the export draws more than one, then the pane beside the
 * empty column the choices go in, and the two buttons under them. The pane
 * says that the preview is being drawn until something stands in it.
 */
export function buildPreviewFrame(
	contentEl: HTMLElement,
	t: Translate,
	shown: { title: string; notes: number },
	hooks: PreviewFrameHooks,
): PreviewFrame {
	contentEl.empty();
	if (shown.notes > 1) {
		contentEl.createEl('p', {
			cls: `${PREVIEW_BLOCK}-note`,
			text: t('modal.exportPreview.first', { note: shown.title, count: shown.notes }),
		});
	}
	const frame = contentEl.createDiv({ cls: PREVIEW_BLOCK });
	// The holder is as tall as the row it stands in, and what is shown scrolls inside it.
	const view = frame.createDiv({ cls: `${PREVIEW_BLOCK}-view` });
	const stage = view.createDiv({
		cls: `${PREVIEW_BLOCK}-stage`,
		attr: { role: 'group', 'aria-label': t('modal.exportPreview.preview'), tabindex: '0' },
	});
	stage.createDiv({ cls: `${PREVIEW_BLOCK}-status`, text: t('modal.exportPreview.drawing') });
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

/** Says in the pane that nothing could be shown, in place of whatever stood there. */
export function showPreviewFailure(stage: HTMLElement, t: Translate): void {
	stage.empty();
	stage.createDiv({ cls: `${PREVIEW_BLOCK}-status`, text: t('modal.exportPreview.failed') });
}
