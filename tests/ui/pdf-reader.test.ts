// @vitest-environment happy-dom

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { installObsidianDom } from '../helpers/obsidian-dom';

/** What the app hands over as its reader, and how often it was asked for. */
const { loaded } = vi.hoisted((): { loaded: { lib: unknown; calls: number } } => ({
	loaded: { lib: undefined, calls: 0 },
}));

vi.mock('obsidian', async (importOriginal) => {
	const runtime = await importOriginal<typeof import('../helpers/obsidian-runtime')>();
	return {
		...runtime,
		loadPdfJs: async (): Promise<unknown> => {
			loaded.calls += 1;
			return loaded.lib;
		},
	};
});

import { openPdfWith, readPdf } from '../../src/ui/pdf-reader';

/** A page in points, as a PDF measures one: A4. */
const POINTS = { width: 600, height: 840 };

/** One drawing the reader was asked for, and how it is ended. */
interface Rendering {
	given: Record<string, unknown>;
	cancelled: number;
	finish(): void;
	fail(): void;
}

/** A reader as the app hands one over, with what was asked of it kept. */
interface FakeReader {
	lib: Record<string, unknown>;
	opened: Record<string, unknown>[];
	pagesAsked: number[];
	renderings: Rendering[];
	destroyed: number;
}

/** What a fake reader is made to do wrong, or left to do right. */
interface Faults {
	open?: 'throws' | 'refused' | 'no task';
	pages?: unknown;
	page?: 'none' | 'no viewport' | 'refused';
	render?: 'none';
}

function reader(faults: Faults = {}): FakeReader {
	const mine: FakeReader = { lib: {}, opened: [], pagesAsked: [], renderings: [], destroyed: 0 };
	const page = {
		getViewport: ({ scale }: { scale: number }): unknown =>
			faults.page === 'no viewport' ? null : { width: POINTS.width * scale, height: POINTS.height * scale, scale },
		render: (given: Record<string, unknown>): unknown => {
			if (faults.render === 'none') return undefined;
			let settle: () => void = () => undefined;
			let refuse: (reason: Error) => void = () => undefined;
			const promise = new Promise<void>((resolve, reject) => {
				settle = resolve;
				refuse = reject;
			});
			const rendering: Rendering = {
				given,
				cancelled: 0,
				finish: () => {
					settle();
				},
				fail: () => {
					refuse(new Error('The page could not be drawn.'));
				},
			};
			mine.renderings.push(rendering);
			return {
				promise,
				cancel: () => {
					rendering.cancelled += 1;
					refuse(new Error('Rendering cancelled.'));
				},
			};
		},
	};
	const pdf = {
		numPages: 'pages' in faults ? faults.pages : 7,
		getPage: (number: number): Promise<unknown> => {
			mine.pagesAsked.push(number);
			if (faults.page === 'refused') return Promise.reject(new Error('No such page.'));
			return Promise.resolve(faults.page === 'none' ? null : page);
		},
	};
	mine.lib = {
		getDocument: (given: Record<string, unknown>): unknown => {
			mine.opened.push(given);
			if (faults.open === 'throws') throw new Error('The reader fell over.');
			if (faults.open === 'no task') return 'a task';
			return {
				promise: faults.open === 'refused' ? Promise.reject(new Error('Not a PDF.')) : Promise.resolve(pdf),
				destroy: (): Promise<void> => {
					mine.destroyed += 1;
					return Promise.resolve();
				},
			};
		},
	};
	return mine;
}

/** A canvas that has a context to draw with, which the test page's own has not. */
function canvasOf(): { canvas: HTMLCanvasElement; context: object } {
	const canvas = createEl('canvas');
	const context = {};
	canvas.getContext = (() => context) as unknown as HTMLCanvasElement['getContext'];
	return { canvas, context };
}

const bytes = (): ArrayBuffer => new Uint8Array([0x25, 0x50, 0x44, 0x46, 1, 2, 3]).buffer;
const REFUSAL = 'The PDF could not be read.';

beforeAll(() => {
	installObsidianDom(window);
});

beforeEach(() => {
	loaded.lib = undefined;
	loaded.calls = 0;
});

describe('reading a PDF with the app’s own reader', () => {
	it('opens a copy of the bytes in the document given, and says how many pages there are and how large one is', async () => {
		const fake = reader();
		const given = bytes();
		const pdf = await openPdfWith(fake.lib, given, document);
		expect(fake.opened).toHaveLength(1);
		const data = fake.opened[0]?.['data'];
		// A copy: the reader hands what it is given to a worker of its own and leaves the caller none.
		expect(data).toBeInstanceOf(Uint8Array);
		expect([...(data as Uint8Array)]).toEqual([...new Uint8Array(given)]);
		expect((data as Uint8Array).buffer).not.toBe(given);
		expect(given.byteLength).toBe(7);
		expect(fake.opened[0]?.['ownerDocument']).toBe(document);
		// The first page speaks for them all, in the pixels of a style sheet: four to every three points.
		expect(fake.pagesAsked).toEqual([1]);
		expect([pdf.count, pdf.width, pdf.height]).toEqual([7, 800, 1120]);
		expect(fake.destroyed).toBe(0);
	});

	it('draws a page on a canvas made as wide as asked, and says when it stands', async () => {
		const fake = reader();
		const pdf = await openPdfWith(fake.lib, bytes(), document);
		const { canvas, context } = canvasOf();
		const painting = pdf.paint(2, canvas, 900);
		let whole: boolean | undefined;
		void painting.done.then((answer) => {
			whole = answer;
		});
		await vi.waitFor(() => {
			expect(fake.renderings).toHaveLength(1);
		});
		// The third page, counted from one, scaled from its own six hundred points to nine hundred pixels.
		expect(fake.pagesAsked).toEqual([1, 3]);
		expect([canvas.width, canvas.height]).toEqual([900, 1260]);
		const given = fake.renderings[0]?.given ?? {};
		expect(given['canvasContext']).toBe(context);
		expect(given['canvas']).toBe(canvas);
		expect(given['viewport']).toEqual({ width: 900, height: 1260, scale: 1.5 });
		expect(whole).toBeUndefined();
		fake.renderings[0]?.finish();
		expect(await painting.done).toBe(true);
	});

	it('gives a drawing up before it starts and while it runs, and answers that the page does not stand', async () => {
		const fake = reader();
		const pdf = await openPdfWith(fake.lib, bytes(), document);
		// Given up at once: the page is never drawn.
		const early = pdf.paint(0, canvasOf().canvas, 500);
		early.cancel();
		expect(await early.done).toBe(false);
		expect(fake.renderings).toHaveLength(0);
		// Given up while the reader draws: the reader is told, and what it refuses is an answer and no fault.
		const late = pdf.paint(1, canvasOf().canvas, 500);
		await vi.waitFor(() => {
			expect(fake.renderings).toHaveLength(1);
		});
		late.cancel();
		expect(fake.renderings[0]?.cancelled).toBe(1);
		expect(await late.done).toBe(false);
		// One the reader could not draw is answered the same.
		const failed = pdf.paint(2, canvasOf().canvas, 500);
		await vi.waitFor(() => {
			expect(fake.renderings).toHaveLength(2);
		});
		fake.renderings[1]?.fail();
		expect(await failed.done).toBe(false);
		// And one that is whole and then given up stays whole.
		const whole = pdf.paint(3, canvasOf().canvas, 500);
		await vi.waitFor(() => {
			expect(fake.renderings).toHaveLength(3);
		});
		fake.renderings[2]?.finish();
		expect(await whole.done).toBe(true);
		whole.cancel();
	});

	it('answers that a page does not stand where the reader has no page, no size, no canvas to draw on or no drawing', async () => {
		const pdf = await openPdfWith(reader().lib, bytes(), document);
		// A canvas with nothing to draw with, as a page that has run out of them hands one out.
		const bare = createEl('canvas');
		bare.getContext = () => null;
		expect(await pdf.paint(0, bare, 500).done).toBe(false);
		// A reader that hands back no drawing.
		const idle = await openPdfWith(reader({ render: 'none' }).lib, bytes(), document);
		expect(await idle.paint(0, canvasOf().canvas, 500).done).toBe(false);
	});

	it('gives the file up once, and draws nothing of a file given up', async () => {
		const fake = reader();
		const pdf = await openPdfWith(fake.lib, bytes(), document);
		pdf.release();
		pdf.release();
		expect(fake.destroyed).toBe(1);
		expect(await pdf.paint(0, canvasOf().canvas, 500).done).toBe(false);
		expect(fake.renderings).toHaveLength(0);
	});

	it('refuses a reader of another shape, and a file it cannot open, without a throw from inside it', async () => {
		for (const lib of [undefined, null, 'pdfjs', 7, {}, { getDocument: 'open' }]) {
			await expect(openPdfWith(lib, bytes(), document), JSON.stringify(lib)).rejects.toThrow(REFUSAL);
		}
		const faults: Faults[] = [
			{ open: 'throws' },
			{ open: 'no task' },
			{ open: 'refused' },
			{ pages: undefined },
			{ pages: 0 },
			{ pages: '7' },
			{ page: 'none' },
			{ page: 'refused' },
			{ page: 'no viewport' },
		];
		for (const fault of faults) {
			const fake = reader(fault);
			await expect(openPdfWith(fake.lib, bytes(), document), JSON.stringify(fault)).rejects.toThrow(REFUSAL);
			// Whatever was opened on the way is given up again.
			const opened = fault.open === undefined || fault.open === 'refused';
			expect(fake.destroyed, JSON.stringify(fault)).toBe(opened ? 1 : 0);
		}
	});

	it('loads the app’s own reader at each call', async () => {
		const fake = reader();
		loaded.lib = fake.lib;
		const pdf = await readPdf(bytes(), document);
		expect(loaded.calls).toBe(1);
		expect(pdf.count).toBe(7);
		// A build of the app with no reader to hand over is refused like any other.
		loaded.lib = undefined;
		await expect(readPdf(bytes(), document)).rejects.toThrow(REFUSAL);
		expect(loaded.calls).toBe(2);
	});
});
