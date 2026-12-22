/**
 * The dialog an export of pictures opens before anything is written. It
 * shows the pictures one note makes, as they will stand in their files,
 * beside the choices that change them: whether a long note is cut, how
 * tall a picture may be, the author's line, and the watermark with how
 * its words are set. What is typed is drawn a moment after, a slider is
 * followed as it moves, and nothing is written until Export is pressed,
 * when the choices in hand go with the answer.
 *
 * The choices stand a row each, the name on the left and the control at
 * the row's end, as the settings page and the typography popover lay the
 * same kind of choice out, and a measure is set on the slider those two
 * share: its value in words, the button that puts it back, and the rail.
 *
 * A picture is shown at the size it has on a page, or narrower where the
 * dialog is. It may be far taller than can be held as pixels, so it stands
 * as an empty sheet of its own shape, and only the tiles in view are drawn
 * on it, and given up again when they are scrolled away.
 */

import { Setting, type App } from 'obsidian';

import {
	IMAGE_PREVIEW_TILE,
	IMAGE_SCALE,
	IMAGE_SPLIT_HEIGHT,
	isImageSplitHeight,
	previewTileSpan,
	type ExportDocument,
	type WatermarkStyle,
} from '../domain';
import { SnowflakeModal } from './dialog-base';
import { DIALOG_CLASS } from './dialog-class';
import type { ImageDrawer, ImagePreview } from './export-image';
import {
	PREVIEW_BLOCK as BLOCK,
	SETTLE_MS,
	buildMarkRows,
	buildPreviewFrame,
	marksOf,
	showPreviewFailure,
	whenTyped,
	type MarkFields,
	type PreviewFrame,
	type Translate,
} from './export-preview-parts';
import { submitOnModEnter } from './modal-keys';
import { nameControl } from './presentation-controls';

/** What an export of pictures is made with, besides the look. */
export interface ImageExportChoice {
	/** Whether a long note is cut into several pictures. */
	splitImages: boolean;
	/** The tallest a cut note's picture may be, in the picture's own pixels. */
	splitHeight: number;
	/** Words laid across each picture, or the empty string for none. */
	watermark: string;
	/** A line at the foot of each picture, or the empty string for none. */
	author: string;
	/** How the watermark's words are set. */
	watermarkStyle: WatermarkStyle;
}

/** What the dialog opens with. */
export interface ImageExportPrompt {
	/** The note whose pictures are shown, as the document they are drawn from. */
	shown: ExportDocument;
	/** How many notes the export draws in all. */
	notes: number;
	/** The choices as the settings hold them. */
	choice: ImageExportChoice;
}

class ImageExportModal extends SnowflakeModal {
	private split: boolean;
	private height: string;
	private readonly fields: MarkFields;
	private preview: ImagePreview | null = null;
	/** Counts the layouts asked for, so one that comes back late is dropped. */
	private turn = 0;
	private settling: number | null = null;
	/** What is to be done when the moment is up: the note laid out again, or only its marks drawn. */
	private owed: 'layout' | 'marks' | null = null;
	private syncing: number | null = null;
	private frame: PreviewFrame | null = null;
	private stageEl: HTMLElement | null = null;
	private heightEl: HTMLElement | null = null;
	private heightInput: HTMLInputElement | null = null;
	private errorEl: HTMLElement | null = null;
	private exportEl: HTMLButtonElement | null = null;
	private sheets: HTMLElement[] = [];
	private readonly tiles = new Map<string, HTMLCanvasElement>();
	private agreed = false;
	private shown = false;

	constructor(
		app: App,
		private readonly t: Translate,
		private readonly drawer: Pick<ImageDrawer, 'preview'>,
		private readonly prompt: ImageExportPrompt,
		private readonly onResolve: (choice: ImageExportChoice | null) => void,
	) {
		super(app);
		const { choice } = prompt;
		this.split = choice.splitImages;
		this.height = String(choice.splitHeight);
		this.fields = {
			watermark: choice.watermark,
			author: choice.author,
			style: { ...choice.watermarkStyle },
		};
		this.setTitle(t('modal.exportImage.title'));
		this.modalEl.addClass(DIALOG_CLASS, `${BLOCK}-modal`);
		submitOnModEnter(this, () => {
			this.proceed();
		});
	}

	onOpen(): void {
		this.shown = true;
		const { prompt } = this;
		const frame = buildPreviewFrame(
			this.contentEl,
			this.t,
			{ title: prompt.shown.title, notes: prompt.notes },
			{
				moved: () => {
					this.syncSoon();
				},
				cancel: () => {
					this.close();
				},
				confirm: () => {
					this.proceed();
				},
			},
		);
		this.frame = frame;
		this.stageEl = frame.stage;
		this.buildRows(frame.rows);
		this.exportEl = frame.confirm;
		this.judgeHeight();
		void this.layOut();
	}

	/**
	 * The choices, a row each: whether a long note is cut and how tall a
	 * picture may be, the author's line, then the watermark and how it is
	 * set.
	 */
	private buildRows(rows: HTMLElement): void {
		const { t } = this;
		const splitRow = new Setting(rows).setName(t('settings.exportSplitImages.name'));
		splitRow.addToggle((toggle) => {
			toggle.setValue(this.split).onChange((on) => {
				this.split = on;
				this.heightEl?.toggle(on);
				this.judgeHeight();
				this.settleSoon('layout', 0);
			});
			nameControl(splitRow, toggle.toggleEl.querySelector('input') ?? toggle.toggleEl);
		});

		const heightRow = new Setting(rows).setName(t('modal.exportImage.height'));
		heightRow.addText((text) => {
			const input = text.inputEl;
			input.type = 'number';
			input.min = String(IMAGE_SPLIT_HEIGHT.min);
			input.max = String(IMAGE_SPLIT_HEIGHT.max);
			input.step = '100';
			input.inputMode = 'numeric';
			nameControl(heightRow, input);
			text.setValue(this.height);
			whenTyped(input, (value) => {
				this.height = value;
				if (this.judgeHeight()) this.settleSoon('layout', SETTLE_MS);
			});
			this.heightInput = input;
		});
		// What is wrong with a height is said in its own row, under the box it was typed in.
		this.errorEl = heightRow.settingEl.createDiv({
			cls: 'snowflake-method-field-warning',
			attr: { role: 'alert' },
		});
		this.errorEl.hide();
		this.heightEl = heightRow.settingEl;
		this.heightEl.toggle(this.split);

		// Only the marks are drawn again for a mark, and not the note.
		buildMarkRows(rows, t, this.fields, (wait) => {
			this.settleSoon('marks', wait);
		});
	}

	/** The height typed, where it is one a picture may have, or null where it is not. */
	private typedHeight(): number | null {
		const typed = this.height.trim();
		const height = typed.length === 0 ? Number.NaN : Number(typed);
		return isImageSplitHeight(height) ? height : null;
	}

	/**
	 * Says what is wrong with the height where a note is cut and the height
	 * is none a picture may have, and takes Export away until it is put
	 * right. Answers whether the height can be drawn by.
	 */
	private judgeHeight(): boolean {
		const sound = !this.split || this.typedHeight() !== null;
		if (this.errorEl !== null) {
			this.errorEl.setText(
				sound
					? ''
					: this.t('settings.exportSplitHeight.invalid', {
							min: IMAGE_SPLIT_HEIGHT.min,
							max: IMAGE_SPLIT_HEIGHT.max,
						}),
			);
			this.errorEl.toggle(!sound);
		}
		if (this.heightInput !== null) {
			if (sound) this.heightInput.removeAttribute('aria-invalid');
			else this.heightInput.setAttribute('aria-invalid', 'true');
		}
		if (this.exportEl !== null) this.exportEl.disabled = !sound;
		return sound;
	}

	/** What the author has in hand, as it is kept. A height that cannot be read stays as it was. */
	private choice(): ImageExportChoice {
		const { watermark, author, style } = marksOf(this.fields);
		return {
			splitImages: this.split,
			splitHeight: this.typedHeight() ?? this.prompt.choice.splitHeight,
			watermark,
			author,
			watermarkStyle: style,
		};
	}

	private proceed(): void {
		if (this.exportEl?.disabled === true) return;
		this.agreed = true;
		this.close();
	}

	/**
	 * Does what a choice asks a moment from now, the moment begun afresh at
	 * each call: lays the note out again, or draws only its marks again. A
	 * layout that is owed draws the marks itself, so it is never traded for
	 * the lesser work a later choice asks.
	 */
	private settleSoon(what: 'layout' | 'marks', wait: number): void {
		const win = this.contentEl.win;
		if (this.settling !== null) win.clearTimeout(this.settling);
		if (what === 'layout' || this.owed === null) this.owed = what;
		this.settling = win.setTimeout(() => {
			this.settling = null;
			const owed = this.owed;
			this.owed = null;
			if (owed === 'layout') {
				void this.layOut();
				return;
			}
			this.dropTiles();
			this.sync();
		}, wait);
	}

	/**
	 * Lays the note out by the choices in hand and shows its pictures. The
	 * pictures shown stay, dimmed, until the new ones are ready, and a
	 * layout that another has overtaken is given up unseen.
	 */
	private async layOut(): Promise<void> {
		const stage = this.stageEl;
		if (stage === null || !this.shown) return;
		const height = this.split ? this.typedHeight() : null;
		if (this.split && height === null) return;
		this.turn += 1;
		const turn = this.turn;
		stage.addClass('is-drawing');
		let next: ImagePreview;
		try {
			next = await this.drawer.preview(this.prompt.shown, height);
		} catch (error) {
			if (turn !== this.turn || !this.shown) return;
			console.error('Snowflake: an export could not be shown', error);
			stage.removeClass('is-drawing');
			this.showPictures(null);
			return;
		}
		if (turn !== this.turn || !this.shown) {
			next.release();
			return;
		}
		stage.removeClass('is-drawing');
		this.showPictures(next);
	}

	/** Stands an empty sheet for each picture, under a line that says which it is and how large. */
	private showPictures(next: ImagePreview | null): void {
		const stage = this.stageEl;
		if (stage === null) return;
		this.dropTiles();
		this.preview?.release();
		this.preview = next;
		this.sheets = [];
		if (next === null || next.pictures.length === 0) {
			showPreviewFailure(stage, this.t);
			return;
		}
		stage.empty();
		const count = next.pictures.length;
		for (const [index, size] of next.pictures.entries()) {
			const picture = stage.createDiv({ cls: `${BLOCK}-picture` });
			picture.createDiv({
				cls: `${BLOCK}-caption`,
				text: this.t('modal.exportImage.caption', {
					index: index + 1,
					count,
					width: size.width,
					height: size.height,
				}),
			});
			const sheet = picture.createDiv({ cls: `${BLOCK}-sheet` });
			sheet.setCssProps({
				'--snowflake-method-export-preview-width': `${String(size.width / IMAGE_SCALE)}px`,
				'--snowflake-method-export-preview-shape': `${String(size.width)} / ${String(size.height)}`,
			});
			this.sheets.push(sheet);
		}
		stage.scrollTop = 0;
		this.sync();
	}

	private syncSoon(): void {
		if (this.syncing !== null) return;
		const win = this.contentEl.win;
		this.syncing = win.requestAnimationFrame(() => {
			this.syncing = null;
			this.sync();
		});
	}

	/**
	 * Draws the tiles in view, with a screen above and below, and gives up
	 * the ones scrolled further away. A sheet is asked where it stands, so
	 * nothing here keeps count of how the pictures are scaled.
	 */
	private sync(): void {
		const stage = this.stageEl;
		const preview = this.preview;
		if (stage === null || preview === null || !this.shown) return;
		const view = stage.getBoundingClientRect();
		if (view.height <= 0) return;
		const marks = marksOf(this.fields);
		const wanted = new Set<string>();
		for (const [index, sheet] of this.sheets.entries()) {
			const size = preview.pictures[index];
			const box = sheet.getBoundingClientRect();
			if (size === undefined || box.height <= 0) continue;
			const rows = size.height / box.height;
			const span = previewTileSpan(
				size.height,
				IMAGE_PREVIEW_TILE,
				(view.top - view.height - box.top) * rows,
				(view.bottom + view.height - box.top) * rows,
			);
			if (span === null) continue;
			for (let tile = span.first; tile <= span.last; tile += 1) {
				const key = `${String(index)}:${String(tile)}`;
				wanted.add(key);
				if (this.tiles.has(key)) continue;
				const top = tile * IMAGE_PREVIEW_TILE;
				const tall = Math.min(IMAGE_PREVIEW_TILE, size.height - top);
				const canvas = sheet.createEl('canvas', { cls: `${BLOCK}-tile` });
				canvas.setCssProps({
					'--snowflake-method-export-preview-top': `${String((top / size.height) * 100)}%`,
					'--snowflake-method-export-preview-tall': `${String((tall / size.height) * 100)}%`,
				});
				preview.paint(index, top, tall, canvas, marks);
				this.tiles.set(key, canvas);
			}
		}
		for (const [key, canvas] of this.tiles) {
			if (wanted.has(key)) continue;
			this.dropTile(canvas);
			this.tiles.delete(key);
		}
	}

	private dropTile(canvas: HTMLCanvasElement): void {
		// A phone counts every canvas against one small store until its size is given back.
		canvas.width = 0;
		canvas.height = 0;
		canvas.remove();
	}

	private dropTiles(): void {
		for (const canvas of this.tiles.values()) this.dropTile(canvas);
		this.tiles.clear();
	}

	onClose(): void {
		this.shown = false;
		this.turn += 1;
		const win = this.contentEl.win;
		if (this.settling !== null) win.clearTimeout(this.settling);
		if (this.syncing !== null) win.cancelAnimationFrame(this.syncing);
		this.settling = null;
		this.owed = null;
		this.syncing = null;
		this.frame?.release();
		this.frame = null;
		const choice = this.agreed ? this.choice() : null;
		this.dropTiles();
		this.preview?.release();
		this.preview = null;
		this.sheets = [];
		this.stageEl = null;
		this.heightEl = null;
		this.heightInput = null;
		this.errorEl = null;
		this.exportEl = null;
		this.contentEl.empty();
		this.onResolve(choice);
	}
}

/**
 * Shows the pictures an export would write and asks what they are made
 * with, resolving to the choices the author exported with, or to null
 * where they closed the dialog and nothing is to be written.
 */
export function previewImageExport(
	app: App,
	t: Translate,
	drawer: Pick<ImageDrawer, 'preview'>,
	prompt: ImageExportPrompt,
): Promise<ImageExportChoice | null> {
	return new Promise((resolve) => {
		new ImageExportModal(app, t, drawer, prompt, resolve).open();
	});
}
