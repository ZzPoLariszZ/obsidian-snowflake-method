/**
 * Reads a PDF with the reader the app shows its own PDFs with, to draw the
 * pages of a file before it is written. The app hands the reader over as
 * it loaded it and promises nothing of its shape, so every part of it is
 * asked for by name and checked before it is used. A reader that has
 * changed answers that the file cannot be read, and never with a throw
 * from somewhere inside it.
 */

import { loadPdfJs } from 'obsidian';

/** One page being drawn. */
export interface PdfPainting {
	/** Settles true once the page stands on its canvas, and false where it was given up or could not be drawn. */
	done: Promise<boolean>;
	/** Gives the drawing up. A page already drawn stays as it is. */
	cancel(): void;
}

/** One PDF, opened to be looked at. */
export interface OpenedPdf {
	/** How many pages it has. */
	count: number;
	/**
	 * A page's width and height in CSS pixels. Every page of a printed
	 * sheet is cut to the one paper, so the first page speaks for them all.
	 */
	width: number;
	height: number;
	/**
	 * Draws one page, counted from nought, on a canvas, which is sized to
	 * hold it `width` pixels wide.
	 */
	paint(index: number, canvas: HTMLCanvasElement, width: number): PdfPainting;
	/** Gives the file up, and whatever the reader keeps for it. */
	release(): void;
}

/** Opens a PDF's bytes to be drawn in a window's document. */
export type PdfReader = (bytes: ArrayBuffer, doc: Document) => Promise<OpenedPdf>;

/** A PDF is measured in points, and a page in the pixels of a style sheet. */
const PIXELS_PER_POINT = 96 / 72;

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null;

const figure = (value: unknown): number | null =>
	typeof value === 'number' && Number.isFinite(value) ? value : null;

/** Calls one of a part's functions by its name, and answers undefined where it has none or it throws. */
function ask(owner: Record<string, unknown> | null, name: string, ...args: unknown[]): unknown {
	if (owner === null) return undefined;
	const candidate = owner[name];
	if (typeof candidate !== 'function') return undefined;
	try {
		return (candidate as (this: unknown, ...given: unknown[]) => unknown).call(owner, ...args);
	} catch {
		return undefined;
	}
}

/** What a promise comes to, or undefined where it is refused. */
async function settled(promise: unknown): Promise<unknown> {
	try {
		return await promise;
	} catch {
		return undefined;
	}
}

/** One page's size as the reader measures it, in points, or null where it has none. */
function sizeOf(page: Record<string, unknown>, scale: number): { view: Record<string, unknown>; width: number; height: number } | null {
	const view = ask(page, 'getViewport', { scale });
	if (!isRecord(view)) return null;
	const width = figure(view.width);
	const height = figure(view.height);
	if (width === null || height === null || width <= 0 || height <= 0) return null;
	return { view, width, height };
}

/**
 * Opens a PDF with a reader already loaded. Apart from the app's own
 * loader, so that a reader of any shape can be handed in and the checks
 * here be shown to hold.
 */
export async function openPdfWith(lib: unknown, bytes: ArrayBuffer, doc: Document): Promise<OpenedPdf> {
	const refuse = (): never => {
		throw new Error('The PDF could not be read.');
	};
	if (!isRecord(lib)) return refuse();
	// The reader hands the bytes to a worker of its own and leaves the caller none, so it is given a copy.
	const task = ask(lib, 'getDocument', { data: new Uint8Array(bytes.slice(0)), ownerDocument: doc });
	if (!isRecord(task)) return refuse();
	const giveUp = (): void => {
		void settled(ask(task, 'destroy'));
	};
	const pdf = await settled(task.promise);
	if (!isRecord(pdf)) {
		giveUp();
		return refuse();
	}
	const count = figure(pdf.numPages);
	const first = await settled(ask(pdf, 'getPage', 1));
	const size = isRecord(first) ? sizeOf(first, 1) : null;
	if (count === null || count < 1 || size === null) {
		giveUp();
		return refuse();
	}
	let released = false;
	return {
		count,
		width: size.width * PIXELS_PER_POINT,
		height: size.height * PIXELS_PER_POINT,
		paint: (index, canvas, width) => {
			let given = false;
			let rendering: Record<string, unknown> | null = null;
			const draw = async (): Promise<boolean> => {
				const page = await settled(ask(pdf, 'getPage', index + 1));
				if (given || released || !isRecord(page)) return false;
				const natural = sizeOf(page, 1);
				if (natural === null) return false;
				const scaled = sizeOf(page, width / natural.width);
				if (scaled === null) return false;
				canvas.width = Math.round(scaled.width);
				canvas.height = Math.round(scaled.height);
				const context = canvas.getContext('2d');
				if (context === null) return false;
				const started = ask(page, 'render', { canvasContext: context, canvas, viewport: scaled.view });
				if (!isRecord(started)) return false;
				rendering = started;
				// A drawing given up is refused, which is an answer and no fault.
				const finished = await settled(Promise.resolve(started.promise).then(() => true));
				return finished === true && !given;
			};
			return {
				// Whatever goes wrong on the way, the answer is that the page does not stand.
				done: draw().catch(() => false),
				cancel: () => {
					given = true;
					ask(rendering, 'cancel');
				},
			};
		},
		release: () => {
			if (released) return;
			released = true;
			giveUp();
		},
	};
}

/** Opens a PDF with the app's own reader, which the app loads once and hands over at every call. */
export const readPdf: PdfReader = async (bytes, doc) => {
	const lib: unknown = await loadPdfJs();
	return openPdfWith(lib, bytes, doc);
};
