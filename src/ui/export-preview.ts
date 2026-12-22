/**
 * The dialog an export of pictures opens before anything is written. It
 * shows the pictures the export makes, every note's under its own name, as
 * they will stand in their files, beside the choices that change them:
 * whether a long note is cut, how tall its pictures are and whether they
 * say which they are, the author's line, and the watermark with how its
 * words are set. What is typed is drawn a moment after, a slider is
 * followed as it moves, and nothing is written until Export is pressed,
 * when the choices in hand go with the answer.
 *
 * The choices stand a row each, the name on the left and the control at
 * the row's end, as the settings page and the typography popover lay the
 * same kind of choice out, and a measure is set on the slider those two
 * share: its value in words, the button that puts it back, and the rail.
 *
 * A manuscript may be hundreds of notes, and a note is laid out by the
 * page itself, which takes its time. So a note is laid out only when it
 * comes near the view, one at a time and the nearest first, under a sheet
 * that says it is being drawn and is about as tall as the note is guessed
 * to be. A layout left far behind is given up again, and its sheets stay,
 * empty and of their own size, so the pane keeps its length.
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
	type PageMarks,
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
	buildPreviewSections,
	holdPreviewPlace,
	marksOf,
	previewDistance,
	previewPendingOf,
	previewWeight,
	shapePreviewPending,
	showPreviewFailure,
	whenTyped,
	type MarkFields,
	type PreviewFrame,
	type PreviewSection,
	type Translate,
} from './export-preview-parts';
import { submitOnModEnter } from './modal-keys';
import { nameControl } from './presentation-controls';

/** What an export of pictures is made with, besides the look. */
export interface ImageExportChoice {
	/** Whether a long note is cut into several pictures. */
	splitImages: boolean;
	/** How tall each of a cut note's pictures is, in the picture's own pixels. */
	splitHeight: number;
	/** Whether each picture of a cut note says at its foot which it is and of how many. */
	pageNumbers: boolean;
	/** Words laid across each picture, or the empty string for none. */
	watermark: string;
	/** A line at the foot of each picture, or the empty string for none. */
	author: string;
	/** How the watermark's words are set. */
	watermarkStyle: WatermarkStyle;
}

/** What the dialog opens with. */
export interface ImageExportPrompt {
	/** The notes the export draws, each as the document its pictures are drawn from, in their order. */
	documents: readonly ExportDocument[];
	/** The choices as the settings hold them. */
	choice: ImageExportChoice;
}

/** How near the view a note is laid out, and how far from it its layout is given up, in the view's own heights. */
const NEAR = 1;
const FAR = 3;

/** One note in the pane. */
interface NoteFace {
	/** What its pictures are drawn from. */
	source: ExportDocument;
	section: PreviewSection;
	/** How much the note says, which its height is guessed by until it is laid out. */
	weight: number;
	/** The layout in hand. Null where the note was never laid out, or its layout was given up for being far away. */
	preview: ImagePreview | null;
	/** Which choice of height the sheets that stand were laid out by, and -1 for none yet. */
	turn: number;
	/** The choice of height the note could not be laid out by, so it is not asked again until another. */
	failed: number;
	/** Each picture's size, in its own pixels, and the sheet it is drawn on. */
	sizes: readonly { width: number; height: number }[];
	sheets: HTMLElement[];
}

const sameSizes = (
	a: readonly { width: number; height: number }[],
	b: readonly { width: number; height: number }[],
): boolean =>
	a.length === b.length &&
	a.every((size, at) => size.width === b[at]?.width && size.height === b[at]?.height);

class ImageExportModal extends SnowflakeModal {
	private split: boolean;
	private height: string;
	private pageNumbers: boolean;
	private readonly fields: MarkFields;
	private faces: NoteFace[] = [];
	/** Counts the choices that change how a note is cut, so a layout made by an older one is known for old. */
	private turn = 0;
	/** A note is being laid out. One is at a time. */
	private laying = false;
	/** How many notes were laid out when the others' heights were last guessed. */
	private guessed = 0;
	private settling: number | null = null;
	/** What is to be done when the moment is up: the notes laid out again, or only their marks drawn. */
	private owed: 'layout' | 'marks' | null = null;
	private syncing: number | null = null;
	private frame: PreviewFrame | null = null;
	private stageEl: HTMLElement | null = null;
	private heightEl: HTMLElement | null = null;
	private numbersEl: HTMLElement | null = null;
	private heightInput: HTMLInputElement | null = null;
	private errorEl: HTMLElement | null = null;
	private exportEl: HTMLButtonElement | null = null;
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
		this.pageNumbers = choice.pageNumbers;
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
		const { documents } = this.prompt;
		const frame = buildPreviewFrame(this.contentEl, this.t, {
			moved: () => {
				this.syncSoon();
			},
			cancel: () => {
				this.close();
			},
			confirm: () => {
				this.proceed();
			},
		});
		this.frame = frame;
		this.stageEl = frame.stage;
		const sections = buildPreviewSections(
			frame.stage,
			this.t,
			documents.map((one) => one.title),
		);
		this.faces = [];
		for (const [at, section] of sections.entries()) {
			const source = documents[at];
			if (source === undefined) continue;
			this.faces.push({
				source,
				section,
				weight: previewWeight(source),
				preview: null,
				turn: -1,
				failed: -1,
				sizes: [],
				sheets: [],
			});
		}
		this.buildRows(frame.rows);
		this.exportEl = frame.confirm;
		this.judgeHeight();
		this.sync();
	}

	/**
	 * The choices, a row each: whether a long note is cut, how tall its
	 * pictures are and whether they are numbered, the author's line, then
	 * the watermark and how it is set.
	 */
	private buildRows(rows: HTMLElement): void {
		const { t } = this;
		const splitRow = new Setting(rows).setName(t('settings.exportSplitImages.name'));
		splitRow.addToggle((toggle) => {
			toggle.setValue(this.split).onChange((on) => {
				this.split = on;
				this.heightEl?.toggle(on);
				this.numbersEl?.toggle(on);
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

		// Only a note cut into several pictures has any to number. A number takes
		// no room, so it is drawn as a mark is, and no note is laid out for it.
		const numbersRow = new Setting(rows).setName(t('settings.exportPageNumbers.name'));
		numbersRow.addToggle((toggle) => {
			toggle.setValue(this.pageNumbers).onChange((on) => {
				this.pageNumbers = on;
				this.settleSoon('marks', 0);
			});
			nameControl(numbersRow, toggle.toggleEl.querySelector('input') ?? toggle.toggleEl);
		});
		this.numbersEl = numbersRow.settingEl;
		this.numbersEl.toggle(this.split);

		// Only the marks are drawn again for a mark, and not the notes.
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

	/** What every picture carries, as it will be drawn. */
	private marks(): PageMarks {
		return { ...marksOf(this.fields), pageNumbers: this.pageNumbers };
	}

	/** What the author has in hand, as it is kept. A height that cannot be read stays as it was. */
	private choice(): ImageExportChoice {
		const { watermark, author, style } = marksOf(this.fields);
		return {
			splitImages: this.split,
			splitHeight: this.typedHeight() ?? this.prompt.choice.splitHeight,
			pageNumbers: this.pageNumbers,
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
	 * each call: lays the notes out again, or draws only their marks again.
	 * A layout that is owed draws the marks itself, so it is never traded
	 * for the lesser work a later choice asks.
	 */
	private settleSoon(what: 'layout' | 'marks', wait: number): void {
		const win = this.contentEl.win;
		if (this.settling !== null) win.clearTimeout(this.settling);
		if (what === 'layout' || this.owed === null) this.owed = what;
		this.settling = win.setTimeout(() => {
			this.settling = null;
			const owed = this.owed;
			this.owed = null;
			// Every layout in hand is old from here on. The sheets that stand
			// stay until the note they show is laid out again.
			if (owed === 'layout') this.turn += 1;
			else this.dropTiles();
			this.sync();
		}, wait);
	}

	/**
	 * The note to lay out next: the nearest to the view of those near it
	 * that have no layout by the choices in hand. Null where there is none,
	 * or no height to lay one out by.
	 */
	private nextOwed(): number | null {
		const stage = this.stageEl;
		if (stage === null || (this.split && this.typedHeight() === null)) return null;
		const owes = (face: NoteFace): boolean =>
			face.failed !== this.turn && (face.preview === null || face.turn !== this.turn);
		const view = stage.getBoundingClientRect();
		// A pane with no size yet says nothing of what is near: the first note is.
		if (view.height <= 0) {
			const first = this.faces[0];
			return first !== undefined && owes(first) ? 0 : null;
		}
		let nearest: number | null = null;
		let least = Number.POSITIVE_INFINITY;
		for (const [at, face] of this.faces.entries()) {
			if (!owes(face)) continue;
			const away = previewDistance(view, face.section.el.getBoundingClientRect());
			if (away > NEAR || away >= least) continue;
			least = away;
			nearest = at;
		}
		return nearest;
	}

	/** Lays out the notes near the view that are owed a layout, one after another, until none is. */
	private async layNear(): Promise<void> {
		if (this.laying) return;
		this.laying = true;
		try {
			let at = this.nextOwed();
			while (at !== null) {
				const face = this.faces[at];
				if (face === undefined) break;
				await this.layOut(at, face);
				at = this.shown ? this.nextOwed() : null;
			}
		} finally {
			this.laying = false;
		}
	}

	/**
	 * Lays one note out by the choices in hand and stands its pictures.
	 * What it showed stays, dimmed, until the new pictures are ready, and a
	 * layout that another choice has overtaken is given up unseen.
	 */
	private async layOut(at: number, face: NoteFace): Promise<void> {
		const turn = this.turn;
		const height = this.split ? this.typedHeight() : null;
		face.section.el.addClass('is-drawing');
		let next: ImagePreview | null = null;
		try {
			next = await this.drawer.preview(face.source, height);
		} catch (error) {
			if (this.shown && turn === this.turn) {
				console.error('Snowflake: an export could not be shown', error);
			}
		}
		face.section.el.removeClass('is-drawing');
		if (!this.shown || turn !== this.turn) {
			next?.release();
			return;
		}
		this.stand(at, face, next);
	}

	/**
	 * Stands a note's pictures in its part: an empty sheet for each, under a
	 * line that says which it is and how large. The sheets that stand are
	 * kept where the pictures are the same ones, as they are when a layout
	 * given up for being far away is made again.
	 */
	private stand(at: number, face: NoteFace, next: ImagePreview | null): void {
		const stage = this.stageEl;
		if (stage === null) {
			next?.release();
			return;
		}
		holdPreviewPlace(stage, face.section, () => {
			this.dropTilesOf(at);
			face.preview?.release();
			face.preview = next;
			face.turn = this.turn;
			if (next === null || next.pictures.length === 0) {
				next?.release();
				face.preview = null;
				face.failed = this.turn;
				face.sizes = [];
				face.sheets = [];
				showPreviewFailure(face.section, this.t);
				return;
			}
			if (face.sheets.length > 0 && sameSizes(face.sizes, next.pictures)) return;
			face.sizes = next.pictures;
			face.sheets = [];
			face.section.body.empty();
			const count = next.pictures.length;
			for (const [index, size] of next.pictures.entries()) {
				const picture = face.section.body.createDiv({ cls: `${BLOCK}-picture` });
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
				face.sheets.push(sheet);
			}
		});
		this.guessPending();
		this.sync();
	}

	/**
	 * Makes the sheet each note waits under about as tall as the note will
	 * be: as tall, for what it says, as the notes laid out so far are for
	 * what they say. Guessed again only when twice as many are laid out as
	 * at the last guess, and only for a note at the view or below it, where
	 * a sheet that grows moves nothing that is being read.
	 */
	private guessPending(): void {
		const stage = this.stageEl;
		if (stage === null) return;
		let laid = 0;
		let weight = 0;
		let tall = 0;
		let wide = 0;
		for (const face of this.faces) {
			if (face.sizes.length === 0) continue;
			laid += 1;
			weight += face.weight;
			for (const size of face.sizes) {
				tall += size.height / IMAGE_SCALE;
				wide = Math.max(wide, size.width / IMAGE_SCALE);
			}
		}
		if (laid < this.guessed * 2 || weight <= 0 || tall <= 0 || wide <= 0) return;
		this.guessed = Math.max(1, laid);
		const view = stage.getBoundingClientRect();
		// Every sheet is asked where it stands before any is made another size.
		const waiting: { sheet: HTMLElement; face: NoteFace }[] = [];
		for (const face of this.faces) {
			if (face.turn !== -1) continue;
			const sheet = previewPendingOf(face.section);
			if (sheet === null || face.section.el.getBoundingClientRect().top < view.top) continue;
			waiting.push({ sheet, face });
		}
		for (const { sheet, face } of waiting) {
			shapePreviewPending(sheet, { width: wide, height: (face.weight * tall) / weight });
		}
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
	 * Draws the tiles in view, with a screen above and below, gives up the
	 * ones scrolled further away and the layouts left far behind, and sees
	 * to it that the notes near the view are laid out. A sheet is asked
	 * where it stands, so nothing here keeps count of how the pictures are
	 * scaled.
	 */
	private sync(): void {
		const stage = this.stageEl;
		if (stage === null || !this.shown) return;
		const view = stage.getBoundingClientRect();
		if (view.height > 0) {
			const marks = this.marks();
			const wanted = new Set<string>();
			for (const [at, face] of this.faces.entries()) {
				if (face.preview === null) continue;
				const away = previewDistance(view, face.section.el.getBoundingClientRect());
				if (away > FAR) {
					face.preview.release();
					face.preview = null;
					continue;
				}
				if (away <= NEAR) this.wantTiles(at, face, face.preview, view, marks, wanted);
			}
			for (const [key, canvas] of this.tiles) {
				if (wanted.has(key)) continue;
				this.dropTile(canvas);
				this.tiles.delete(key);
			}
		}
		void this.layNear();
	}

	/** Draws the tiles of one note's pictures that are in view or a screen from it, and names them as wanted. */
	private wantTiles(
		at: number,
		face: NoteFace,
		preview: ImagePreview,
		view: DOMRect,
		marks: PageMarks,
		wanted: Set<string>,
	): void {
		for (const [index, sheet] of face.sheets.entries()) {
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
				const key = `${String(at)}:${String(index)}:${String(tile)}`;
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
	}

	private dropTile(canvas: HTMLCanvasElement): void {
		// A phone counts every canvas against one small store until its size is given back.
		canvas.width = 0;
		canvas.height = 0;
		canvas.remove();
	}

	/** Gives up the tiles of one note's pictures. */
	private dropTilesOf(at: number): void {
		const mine = `${String(at)}:`;
		for (const [key, canvas] of this.tiles) {
			if (!key.startsWith(mine)) continue;
			this.dropTile(canvas);
			this.tiles.delete(key);
		}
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
		for (const face of this.faces) {
			face.preview?.release();
			face.preview = null;
		}
		this.faces = [];
		this.stageEl = null;
		this.heightEl = null;
		this.numbersEl = null;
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
