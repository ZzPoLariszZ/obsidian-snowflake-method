/**
 * The dialog an export to PDF opens before anything is written. It shows
 * the pages the export makes, printed as its files will be and read back
 * by the app's own reader, beside the choices that change them: the paper,
 * whether the pages are numbered, the author's line, and the watermark
 * with how its words are set. Each choice prints again, a moment after
 * what was typed and at once for the rest, and nothing is written until
 * Export is pressed, when the choices in hand go with the answer.
 *
 * What is shown is what is written. A manuscript kept in one file is one
 * file here, every page of it with the number it will have. A manuscript
 * written a file a note is a part for each note, under the note's name,
 * its pages numbered from one. A file is printed only when its part comes
 * near the view, one print at a time and the nearest first, and what the
 * reader holds of a file left far behind is given up, its sheets staying,
 * empty and of their own size.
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
	buildPreviewSections,
	holdPreviewPlace,
	marksOf,
	previewDistance,
	previewPendingOf,
	previewWeight,
	shapePreviewPending,
	showPreviewFailure,
	type MarkFields,
	type PreviewFrame,
	type PreviewSection,
	type Translate,
} from './export-preview-parts';
import { submitOnModEnter } from './modal-keys';
import type { OpenedPdf, PdfPainting, PdfReader } from './pdf-reader';
import { nameControl } from './presentation-controls';

/** What an export to PDF is made with, besides the look. */
export interface PdfExportChoice {
	/** The paper the pages are cut for. */
	paper: ExportPaper;
	/** Whether the foot of every page says which page it is and of how many. */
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
	/** The files the export prints, each as the document it is printed from, in their order. */
	documents: readonly ExportDocument[];
	/** The choices as the settings hold them. */
	choice: PdfExportChoice;
}

/** What the dialog shows a file's pages with. */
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

/** How near the view a file is printed, and how far from it what was read of it is given up, in the view's own heights. */
const NEAR = 1;
const FAR = 3;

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

/** One file in the pane. */
interface FileFace {
	/** What it is printed from. */
	source: ExportDocument;
	section: PreviewSection;
	/** How much the file says, which its length is guessed by until it is printed. */
	weight: number;
	/** The file as last printed, read. Null where it was never printed, or was given up for being far away. */
	opened: OpenedPdf | null;
	/** Which choices the pages that stand were printed by, and -1 for none yet. */
	turn: number;
	/** The choices the file could not be printed by, so it is not asked again until others. */
	failed: number;
	/** Counts the printings of this file shown, so a page drawn for one that has gone is known for old. */
	edition: number;
	pages: { picture: HTMLElement; caption: HTMLElement; sheet: HTMLElement }[];
	drawn: Map<number, PageFace>;
}

class PdfExportModal extends SnowflakeModal {
	private paper: ExportPaper;
	private pageNumbers: boolean;
	private readonly fields: MarkFields;
	private faces: FileFace[] = [];
	/** Counts the choices made, so a file printed by older ones is known for old. */
	private turn = 0;
	/** A print is out. One is at a time, since two would only be in each other's way. */
	private printing = false;
	/** How many files were printed when the others' lengths were last guessed, and one page's size. */
	private guessed = 0;
	private sheetSize: { width: number; height: number } | null = null;
	private settling: number | null = null;
	private slow: number | null = null;
	private syncing: number | null = null;
	private frame: PreviewFrame | null = null;
	private stageEl: HTMLElement | null = null;
	/** Where a page is drawn before it is shown: a box of this window's that is never on the page. */
	private wings: HTMLElement | null = null;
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
		this.wings = frame.stage.createDiv();
		this.wings.remove();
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
				opened: null,
				turn: -1,
				failed: -1,
				edition: 0,
				pages: [],
				drawn: new Map(),
			});
		}
		this.buildRows(frame.rows);
		this.sync();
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
	 * Prints again a moment from now, the moment begun afresh at each call.
	 * Every file printed by the choices that stood is old from then on. The
	 * files near the view are printed again, the nearest first, and the
	 * others when they are come to.
	 */
	private printSoon(wait: number): void {
		const win = this.contentEl.win;
		if (this.settling !== null) win.clearTimeout(this.settling);
		this.settling = win.setTimeout(() => {
			this.settling = null;
			this.turn += 1;
			this.sync();
		}, wait);
	}

	/**
	 * The file to print next: the nearest to the view of those near it that
	 * were not printed by the choices in hand. Null where there is none.
	 */
	private nextOwed(): number | null {
		const stage = this.stageEl;
		if (stage === null) return null;
		const owes = (face: FileFace): boolean =>
			face.failed !== this.turn && (face.opened === null || face.turn !== this.turn);
		const view = stage.getBoundingClientRect();
		// A pane with no size yet says nothing of what is near: the first file is.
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

	/** Prints the files near the view that are owed a print, one after another, until none is. */
	private async printNear(): Promise<void> {
		if (this.printing) return;
		this.printing = true;
		try {
			let at = this.nextOwed();
			while (at !== null) {
				const face = this.faces[at];
				if (face === undefined) break;
				await this.print(face);
				at = this.shown ? this.nextOwed() : null;
			}
		} finally {
			this.printing = false;
		}
	}

	/**
	 * Prints one file by the choices in hand and shows its pages. The pages
	 * shown stay until the new ones are ready, and are dimmed only where
	 * one print takes its time: a slider that is moved sets one print after
	 * another, each back before the eye would miss it, and the pages are
	 * not to pulse under it. A print that a choice has overtaken is shown
	 * all the same, and followed by another at once.
	 */
	private async print(face: FileFace): Promise<void> {
		const stage = this.stageEl;
		if (stage === null) return;
		const turn = this.turn;
		const win = stage.win;
		if (this.slow !== null) win.clearTimeout(this.slow);
		this.slow = win.setTimeout(() => {
			this.slow = null;
			face.section.el.addClass('is-drawing');
		}, SLOW_MS);
		let next: OpenedPdf | null = null;
		try {
			const bytes = await this.tools.print(face.source, this.paper, this.marks());
			if (this.shown) next = await this.tools.read(bytes, stage.doc);
		} catch (error) {
			if (this.shown) console.error('Snowflake: an export could not be shown', error);
		}
		if (this.slow !== null) win.clearTimeout(this.slow);
		this.slow = null;
		face.section.el.removeClass('is-drawing');
		if (!this.shown) {
			next?.release();
			return;
		}
		this.showPages(face, next, turn);
	}

	/**
	 * Stands a sheet for each page of a file's printing, under a line that
	 * says which page it is. The sheets that stood for its last printing
	 * are kept, with what is drawn on them, so the pane stays where it was
	 * scrolled to and each page changes only when its new drawing is whole.
	 */
	private showPages(face: FileFace, next: OpenedPdf | null, turn: number): void {
		const stage = this.stageEl;
		if (stage === null) {
			next?.release();
			return;
		}
		holdPreviewPlace(stage, face.section, () => {
			face.edition += 1;
			// What is on its way was asked of the printing that is going.
			for (const page of face.drawn.values()) this.dropComing(page);
			face.opened?.release();
			face.opened = next;
			face.turn = turn;
			if (next === null) {
				face.failed = turn;
				this.dropDrawn(face);
				face.pages = [];
				showPreviewFailure(face.section, this.t);
				return;
			}
			this.sheetSize = { width: next.width, height: next.height };
			// Whatever the part said while there was nothing to show.
			if (face.pages.length === 0) face.section.body.empty();
			while (face.pages.length > next.count) {
				const gone = face.pages.pop();
				this.dropPage(face, face.pages.length);
				gone?.picture.remove();
			}
			while (face.pages.length < next.count) {
				const picture = face.section.body.createDiv({ cls: `${BLOCK}-picture` });
				const caption = picture.createDiv({ cls: `${BLOCK}-caption` });
				const sheet = picture.createDiv({ cls: `${BLOCK}-sheet` });
				face.pages.push({ picture, caption, sheet });
			}
			for (const [index, { caption, sheet }] of face.pages.entries()) {
				caption.setText(this.t('modal.exportPdf.caption', { index: index + 1, count: next.count }));
				sheet.setCssProps({
					'--snowflake-method-export-preview-width': `${String(next.width)}px`,
					'--snowflake-method-export-preview-shape': `${String(next.width)} / ${String(next.height)}`,
				});
			}
		});
		this.guessPending();
		this.sync();
	}

	/**
	 * Makes the sheet each file waits under about as long as the file will
	 * be: as many pages, for what it says, as the files printed so far have
	 * for what they say. Guessed again only when twice as many are printed
	 * as at the last guess, and only for a file at the view or below it,
	 * where a sheet that grows moves nothing that is being read.
	 */
	private guessPending(): void {
		const stage = this.stageEl;
		const size = this.sheetSize;
		if (stage === null || size === null) return;
		let printed = 0;
		let weight = 0;
		let pages = 0;
		for (const face of this.faces) {
			if (face.pages.length === 0) continue;
			printed += 1;
			weight += face.weight;
			pages += face.pages.length;
		}
		if (printed < this.guessed * 2 || weight <= 0 || pages <= 0) return;
		this.guessed = Math.max(1, printed);
		const view = stage.getBoundingClientRect();
		// Every sheet is asked where it stands before any is made another size.
		const waiting: { sheet: HTMLElement; face: FileFace }[] = [];
		for (const face of this.faces) {
			if (face.turn !== -1) continue;
			const sheet = previewPendingOf(face.section);
			if (sheet === null || face.section.el.getBoundingClientRect().top < view.top) continue;
			waiting.push({ sheet, face });
		}
		for (const { sheet, face } of waiting) {
			const count = Math.max(1, Math.round((face.weight * pages) / weight));
			shapePreviewPending(sheet, { width: size.width, height: size.height * count });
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
	 * Draws the pages in view, with a screen above and below, gives up the
	 * ones scrolled further away and the files left far behind, and sees to
	 * it that the files near the view are printed. A page is drawn as wide
	 * as it is shown, in the screen's own pixels, and again where that has
	 * changed.
	 */
	private sync(): void {
		const stage = this.stageEl;
		if (stage === null || !this.shown) return;
		const view = stage.getBoundingClientRect();
		if (view.height > 0) {
			const density = stage.win.devicePixelRatio;
			const sharp = Number.isFinite(density) && density > 0 ? density : 1;
			for (const face of this.faces) {
				if (face.opened === null) continue;
				if (previewDistance(view, face.section.el.getBoundingClientRect()) > FAR) {
					this.dropDrawn(face);
					face.opened.release();
					face.opened = null;
					continue;
				}
				this.syncPages(face, face.opened, view, sharp);
			}
		}
		void this.printNear();
	}

	/** Draws one file's pages that are in view or a screen from it, and gives up its others. */
	private syncPages(face: FileFace, opened: OpenedPdf, view: DOMRect, sharp: number): void {
		for (const [index, { sheet }] of face.pages.entries()) {
			const box = sheet.getBoundingClientRect();
			const near =
				box.height > 0 &&
				box.bottom >= view.top - view.height &&
				box.top <= view.bottom + view.height;
			if (!near) {
				this.dropPage(face, index);
				continue;
			}
			const width = Math.max(1, Math.round(Math.min(box.width * sharp, opened.width * PAGE_SCALE)));
			const fresh = (drawing: PageDrawing | null): boolean =>
				drawing !== null && drawing.edition === face.edition && Math.abs(drawing.width - width) <= 1;
			let page = face.drawn.get(index);
			if (page === undefined) {
				page = { standing: null, coming: null };
				face.drawn.set(index, page);
			}
			if (fresh(page.standing)) {
				// Nothing better is to come than what stands.
				this.dropComing(page);
				continue;
			}
			if (fresh(page.coming)) continue;
			this.dropComing(page);
			this.draw(index, page, sheet, opened, width, face.edition);
		}
	}

	/**
	 * Draws one page on a canvas kept off the page until it is whole, and
	 * then stands it on its sheet in place of what stood there.
	 */
	private draw(
		index: number,
		page: PageFace,
		sheet: HTMLElement,
		opened: OpenedPdf,
		width: number,
		edition: number,
	): void {
		const wings = this.wings;
		if (wings === null) return;
		const canvas = wings.createEl('canvas', { cls: `${BLOCK}-tile` });
		const painting = opened.paint(index, canvas, width);
		const coming = { canvas, edition, width, painting };
		page.coming = coming;
		void painting.done.then(
			(whole) => whole,
			() => false,
		).then((whole) => {
			// Given up meanwhile: whoever gave it up has taken the canvas away.
			if (page.coming !== coming) return;
			page.coming = null;
			if (!whole || !this.shown) {
				this.dropCanvas(canvas);
				return;
			}
			if (page.standing !== null) this.dropCanvas(page.standing.canvas);
			sheet.appendChild(canvas);
			page.standing = { canvas, edition: coming.edition, width };
		});
	}

	private dropCanvas(canvas: HTMLCanvasElement): void {
		// A canvas is counted against the page's store until its size is given back.
		canvas.width = 0;
		canvas.height = 0;
		canvas.remove();
	}

	private dropComing(page: PageFace): void {
		const coming = page.coming;
		if (coming === null) return;
		page.coming = null;
		coming.painting.cancel();
		this.dropCanvas(coming.canvas);
	}

	private dropPage(face: FileFace, index: number): void {
		const page = face.drawn.get(index);
		if (page === undefined) return;
		this.dropComing(page);
		if (page.standing !== null) this.dropCanvas(page.standing.canvas);
		face.drawn.delete(index);
	}

	/** Gives up every drawing of one file's pages. */
	private dropDrawn(face: FileFace): void {
		for (const index of [...face.drawn.keys()]) this.dropPage(face, index);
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
		for (const face of this.faces) {
			this.dropDrawn(face);
			face.opened?.release();
			face.opened = null;
		}
		this.faces = [];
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
