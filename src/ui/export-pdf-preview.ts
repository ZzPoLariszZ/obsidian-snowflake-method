/**
 * The dialog an export to PDF opens before anything is written. It shows
 * the pages one note makes, printed as its file will be and read back by
 * the app's own reader, beside the choices that change them: the paper,
 * whether the pages are numbered, the author's line, and the watermark
 * with how its words are set. Each choice prints the note again, a moment
 * after what was typed and at once for the rest, one print at a time, and
 * nothing is written until Export is pressed, when the choices in hand go
 * with the answer.
 *
 * A page is shown at its own size, or narrower where the dialog is. Only
 * the pages in view are drawn, each on a canvas of its own, and given up
 * again when they are scrolled away. A page printed afresh takes the place
 * of the one that stood there only once it is drawn whole, so the pages do
 * not blink while a slider is moved.
 */

import { Setting, type App } from 'obsidian';

import {
	EXPORT_PAPERS,
	isExportPaper,
	type ExportDocument,
	type ExportPaper,
	type PageMarks,
	type WatermarkStyle,
} from '../domain';
import { SnowflakeModal } from './dialog-base';
import { DIALOG_CLASS } from './dialog-class';
import {
	PREVIEW_BLOCK as BLOCK,
	buildMarkRows,
	buildPreviewFrame,
	marksOf,
	showPreviewFailure,
	type MarkFields,
	type PreviewFrame,
	type Translate,
} from './export-preview-parts';
import { submitOnModEnter } from './modal-keys';
import type { OpenedPdf, PdfPainting, PdfReader } from './pdf-reader';
import { nameControl } from './presentation-controls';

/** What an export to PDF is made with, besides the look. */
export interface PdfExportChoice {
	/** The paper the pages are cut for. */
	paper: ExportPaper;
	/** Whether the foot of every page says which page it is. */
	pageNumbers: boolean;
	/** Words laid across each page, or the empty string for none. */
	watermark: string;
	/** A line at the foot of each page, or the empty string for none. */
	author: string;
	/** How the watermark's words are set. */
	watermarkStyle: WatermarkStyle;
}

/** What the dialog opens with. */
export interface PdfExportPrompt {
	/** The note whose pages are shown, as the document they are printed from. */
	shown: ExportDocument;
	/** How many notes the export prints in all. */
	notes: number;
	/** The choices as the settings hold them. */
	choice: PdfExportChoice;
}

/** What the dialog shows a note's pages with. */
export interface PdfPreviewTools {
	/** Prints a document as the export itself would, on a paper and with its marks. */
	print: (document: ExportDocument, paper: ExportPaper, marks: PageMarks) => Promise<ArrayBuffer>;
	/** Opens what was printed, to draw its pages. */
	read: PdfReader;
}

/** How long a print may take before the pages shown are dimmed, in milliseconds. */
const SLOW_MS = 400;

/** The most a page is drawn at, against its own size: enough for a sharp screen and no more. */
const PAGE_SCALE = 2;

/** The key of each paper's name, which is its name on the settings page. */
const PAPER_NAMES: Readonly<Record<ExportPaper, string>> = {
	a4: 'settings.exportPaperSize.a4',
	letter: 'settings.exportPaperSize.letter',
	a5: 'settings.exportPaperSize.a5',
	b5: 'settings.exportPaperSize.b5',
};

/** One drawing of a page: which printing it is of, and how wide it was drawn. */
interface PageDrawing {
	canvas: HTMLCanvasElement;
	edition: number;
	width: number;
}

/** What one page's sheet holds: the drawing on show, and the one on its way to take its place. */
interface PageFace {
	standing: PageDrawing | null;
	coming: (PageDrawing & { painting: PdfPainting }) | null;
}

class PdfExportModal extends SnowflakeModal {
	private paper: ExportPaper;
	private pageNumbers: boolean;
	private readonly fields: MarkFields;
	private opened: OpenedPdf | null = null;
	/** Counts the printings shown, so a page drawn for one that has gone is known for old. */
	private edition = 0;
	private printing = false;
	/** A choice was made while a print was out, so what comes back is already old. */
	private stale = false;
	private settling: number | null = null;
	private slow: number | null = null;
	private syncing: number | null = null;
	private frame: PreviewFrame | null = null;
	private stageEl: HTMLElement | null = null;
	/** Where a page is drawn before it is shown: a box of this window's that is never on the page. */
	private wings: HTMLElement | null = null;
	private pictures: { picture: HTMLElement; caption: HTMLElement; sheet: HTMLElement }[] = [];
	private readonly faces = new Map<number, PageFace>();
	private agreed = false;
	private shown = false;

	constructor(
		app: App,
		private readonly t: Translate,
		private readonly tools: PdfPreviewTools,
		private readonly prompt: PdfExportPrompt,
		private readonly onResolve: (choice: PdfExportChoice | null) => void,
	) {
		super(app);
		const { choice } = prompt;
		this.paper = choice.paper;
		this.pageNumbers = choice.pageNumbers;
		this.fields = {
			watermark: choice.watermark,
			author: choice.author,
			style: { ...choice.watermarkStyle },
		};
		this.setTitle(t('modal.exportPdf.title'));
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
		this.wings = frame.stage.createDiv();
		this.wings.remove();
		this.buildRows(frame.rows);
		void this.print();
	}

	/**
	 * The choices, a row each: the paper and whether its pages are numbered,
	 * then the author's line and the watermark with how it is set.
	 */
	private buildRows(rows: HTMLElement): void {
		const { t } = this;
		const paperRow = new Setting(rows).setName(t('settings.exportPaperSize.name'));
		paperRow.addDropdown((dropdown) => {
			for (const paper of EXPORT_PAPERS) dropdown.addOption(paper, t(PAPER_NAMES[paper]));
			dropdown.setValue(this.paper).onChange((picked) => {
				if (!isExportPaper(picked) || picked === this.paper) return;
				this.paper = picked;
				this.printSoon(0);
			});
			nameControl(paperRow, dropdown.selectEl);
		});

		const numbersRow = new Setting(rows).setName(t('settings.exportPageNumbers.name'));
		numbersRow.addToggle((toggle) => {
			toggle.setValue(this.pageNumbers).onChange((on) => {
				this.pageNumbers = on;
				this.printSoon(0);
			});
			nameControl(numbersRow, toggle.toggleEl.querySelector('input') ?? toggle.toggleEl);
		});

		// A mark is part of the print, the watermark on its sheet and the author's line at its foot.
		buildMarkRows(rows, t, this.fields, (wait) => {
			this.printSoon(wait);
		});
	}

	/** What every page carries, as it will be printed. */
	private marks(): PageMarks {
		return { ...marksOf(this.fields), pageNumbers: this.pageNumbers };
	}

	/** What the author has in hand, as it is kept. */
	private choice(): PdfExportChoice {
		const { watermark, author, style } = marksOf(this.fields);
		return {
			paper: this.paper,
			pageNumbers: this.pageNumbers,
			watermark,
			author,
			watermarkStyle: style,
		};
	}

	private proceed(): void {
		this.agreed = true;
		this.close();
	}

	/**
	 * Prints the note again a moment from now, the moment begun afresh at
	 * each call. While a print is out, the choice is kept for the print
	 * that follows it, since two prints at once would only be in each
	 * other's way.
	 */
	private printSoon(wait: number): void {
		const win = this.contentEl.win;
		if (this.settling !== null) win.clearTimeout(this.settling);
		this.settling = win.setTimeout(() => {
			this.settling = null;
			if (this.printing) {
				this.stale = true;
				return;
			}
			void this.print();
		}, wait);
	}

	/**
	 * Prints the note by the choices in hand and shows its pages. The pages
	 * shown stay until the new ones are ready, and are dimmed only where
	 * one print takes its time: a slider that is moved sets one print after
	 * another, each back before the eye would miss it, and the pages are
	 * not to pulse under it. A print that a choice has overtaken is shown
	 * all the same, and followed by another at once.
	 */
	private async print(): Promise<void> {
		const stage = this.stageEl;
		if (stage === null || !this.shown) return;
		this.printing = true;
		this.stale = false;
		const win = stage.win;
		if (this.slow !== null) win.clearTimeout(this.slow);
		this.slow = win.setTimeout(() => {
			this.slow = null;
			stage.addClass('is-drawing');
		}, SLOW_MS);
		let next: OpenedPdf | null = null;
		try {
			const bytes = await this.tools.print(this.prompt.shown, this.paper, this.marks());
			if (this.shown) next = await this.tools.read(bytes, stage.doc);
		} catch (error) {
			if (this.shown) console.error('Snowflake: an export could not be shown', error);
		}
		this.printing = false;
		if (!this.shown) {
			next?.release();
			return;
		}
		if (this.slow !== null) win.clearTimeout(this.slow);
		this.slow = null;
		stage.removeClass('is-drawing');
		this.showPages(next);
		if (this.stale) void this.print();
	}

	/**
	 * Stands a sheet for each page of a printing, under a line that says
	 * which page it is. The sheets that stood for the last printing are
	 * kept, with what is drawn on them, so the pane stays where it was
	 * scrolled to and each page changes only when its new drawing is whole.
	 */
	private showPages(next: OpenedPdf | null): void {
		const stage = this.stageEl;
		if (stage === null) return;
		this.edition += 1;
		// What is on its way was asked of the printing that is going.
		for (const face of this.faces.values()) this.dropComing(face);
		this.opened?.release();
		this.opened = next;
		if (next === null) {
			this.dropFaces();
			this.pictures = [];
			showPreviewFailure(stage, this.t);
			return;
		}
		// Whatever the pane said while there was nothing to show.
		if (this.pictures.length === 0) stage.empty();
		while (this.pictures.length > next.count) {
			const gone = this.pictures.pop();
			this.dropFace(this.pictures.length);
			gone?.picture.remove();
		}
		while (this.pictures.length < next.count) {
			const picture = stage.createDiv({ cls: `${BLOCK}-picture` });
			const caption = picture.createDiv({ cls: `${BLOCK}-caption` });
			const sheet = picture.createDiv({ cls: `${BLOCK}-sheet` });
			this.pictures.push({ picture, caption, sheet });
		}
		for (const [index, { caption, sheet }] of this.pictures.entries()) {
			caption.setText(this.t('modal.exportPdf.caption', { index: index + 1, count: next.count }));
			sheet.setCssProps({
				'--snowflake-method-export-preview-width': `${String(next.width)}px`,
				'--snowflake-method-export-preview-shape': `${String(next.width)} / ${String(next.height)}`,
			});
		}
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
	 * Draws the pages in view, with a screen above and below, and gives up
	 * the ones scrolled further away. A page is drawn as wide as it is
	 * shown, in the screen's own pixels, and again where that has changed.
	 */
	private sync(): void {
		const stage = this.stageEl;
		const opened = this.opened;
		if (stage === null || opened === null || !this.shown) return;
		const view = stage.getBoundingClientRect();
		if (view.height <= 0) return;
		const density = stage.win.devicePixelRatio;
		const sharp = Number.isFinite(density) && density > 0 ? density : 1;
		for (const [index, { sheet }] of this.pictures.entries()) {
			const box = sheet.getBoundingClientRect();
			const near =
				box.height > 0 &&
				box.bottom >= view.top - view.height &&
				box.top <= view.bottom + view.height;
			if (!near) {
				this.dropFace(index);
				continue;
			}
			const width = Math.max(1, Math.round(Math.min(box.width * sharp, opened.width * PAGE_SCALE)));
			const fresh = (drawing: PageDrawing | null): boolean =>
				drawing !== null && drawing.edition === this.edition && Math.abs(drawing.width - width) <= 1;
			let face = this.faces.get(index);
			if (face === undefined) {
				face = { standing: null, coming: null };
				this.faces.set(index, face);
			}
			if (fresh(face.standing)) {
				// Nothing better is to come than what stands.
				this.dropComing(face);
				continue;
			}
			if (fresh(face.coming)) continue;
			this.dropComing(face);
			this.draw(index, face, sheet, opened, width);
		}
	}

	/**
	 * Draws one page on a canvas kept off the page until it is whole, and
	 * then stands it on its sheet in place of what stood there.
	 */
	private draw(index: number, face: PageFace, sheet: HTMLElement, opened: OpenedPdf, width: number): void {
		const wings = this.wings;
		if (wings === null) return;
		const canvas = wings.createEl('canvas', { cls: `${BLOCK}-tile` });
		const painting = opened.paint(index, canvas, width);
		const coming = { canvas, edition: this.edition, width, painting };
		face.coming = coming;
		void painting.done.then(
			(whole) => whole,
			() => false,
		).then((whole) => {
			// Given up meanwhile: whoever gave it up has taken the canvas away.
			if (face.coming !== coming) return;
			face.coming = null;
			if (!whole || !this.shown) {
				this.dropCanvas(canvas);
				return;
			}
			if (face.standing !== null) this.dropCanvas(face.standing.canvas);
			sheet.appendChild(canvas);
			face.standing = { canvas, edition: coming.edition, width };
		});
	}

	private dropCanvas(canvas: HTMLCanvasElement): void {
		// A canvas is counted against the page's store until its size is given back.
		canvas.width = 0;
		canvas.height = 0;
		canvas.remove();
	}

	private dropComing(face: PageFace): void {
		const coming = face.coming;
		if (coming === null) return;
		face.coming = null;
		coming.painting.cancel();
		this.dropCanvas(coming.canvas);
	}

	private dropFace(index: number): void {
		const face = this.faces.get(index);
		if (face === undefined) return;
		this.dropComing(face);
		if (face.standing !== null) this.dropCanvas(face.standing.canvas);
		this.faces.delete(index);
	}

	private dropFaces(): void {
		for (const index of [...this.faces.keys()]) this.dropFace(index);
	}

	onClose(): void {
		this.shown = false;
		const win = this.contentEl.win;
		if (this.settling !== null) win.clearTimeout(this.settling);
		if (this.slow !== null) win.clearTimeout(this.slow);
		if (this.syncing !== null) win.cancelAnimationFrame(this.syncing);
		this.settling = null;
		this.slow = null;
		this.syncing = null;
		this.frame?.release();
		this.frame = null;
		const choice = this.agreed ? this.choice() : null;
		this.dropFaces();
		this.opened?.release();
		this.opened = null;
		this.pictures = [];
		this.stageEl = null;
		this.wings = null;
		this.contentEl.empty();
		this.onResolve(choice);
	}
}

/**
 * Shows the pages an export would write and asks what they are made with,
 * resolving to the choices the author exported with, or to null where they
 * closed the dialog and nothing is to be written.
 */
export function previewPdfExport(
	app: App,
	t: Translate,
	tools: PdfPreviewTools,
	prompt: PdfExportPrompt,
): Promise<PdfExportChoice | null> {
	return new Promise((resolve) => {
		new PdfExportModal(app, t, tools, prompt, resolve).open();
	});
}
