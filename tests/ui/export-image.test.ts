// @vitest-environment happy-dom

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
	DEFAULT_MANUSCRIPT_PRESENTATION,
	DEFAULT_WATERMARK_STYLE,
	resolveExportLook,
	watermarkGrid,
	watermarkTiles,
	type ExportBlock,
	type ExportDocument,
	type ExportLook,
	type ExportRun,
	type ImageDress,
	type ImageLimits,
	type PageMarks,
	type PngSqueezer,
	type WatermarkStyle,
} from '../../src/domain';
import { imageDrawer, type ImageDrawer } from '../../src/ui/export-image';
import styles from '../../styles.css?raw';
import { installObsidianDom } from '../helpers/obsidian-dom';

/**
 * A page that lays text out by a rule a test can reckon with: every
 * character is ten wide, ten of them fill a line, a paragraph's line is
 * twenty tall with letters of fourteen whose baseline lies eleven under
 * their top, and a heading's is forty with letters of thirty-four and a
 * baseline thirty down. Blocks stand ten apart. The sheet stands two
 * thousand to the left of the window and five under its top, so a place
 * read without taking that away is seen at once.
 *
 * While the sheet is justified, a test may have the page set some
 * characters wider than they are, as a justified line shares its spare
 * room out. Asked again with the sheet set to the start, the page answers
 * with each as wide as it is.
 */
const WIDE = 10;
const COLUMN = 10;
const GAP = 10;
const ORIGIN = { left: -2000, top: 5 };
const ROOT = 'snowflake-method-export-image';

/** How this page answers for a hyphen it adds where it breaks a word. */
type Hyphens = 'apart' | 'within' | 'none';

interface Spot {
	line: number;
	left: number;
	width: number;
}

/** How much wider than itself the page sets each of these characters on a justified line. */
let stretched: Record<string, number> = {};

/** How much further down than eleven a paragraph's baseline lies, for a page that sets it between two pixels. */
let sunk = 0;

/** How the sheet a block stands in sets its lines: as the look said, or from the start where it was told to stretch none. */
const alignOf = (block: Element): string => {
	const sheet = block.parentElement;
	if (sheet === null) return '';
	if (sheet.classList.contains(`${ROOT}-unstretched`)) return 'start';
	return sheet.style.getPropertyValue('--snowflake-method-image-align');
};

interface Measures {
	line: number;
	letter: number;
	rise: number;
}

const measuresOf = (block: Element): Measures =>
	block.classList.contains(`${ROOT}-heading`)
		? { line: 40, letter: 34, rise: 30 }
		: { line: 20, letter: 14, rise: 11 + sunk };

/** Where every character of a block stands, and where a word was broken at a line's end. */
function flow(block: Element): {
	spots: Map<Node, Spot[]>;
	lines: number;
	breaks: { node: Node; offset: number; line: number }[];
	marks: Map<Node, number>;
} {
	const spots = new Map<Node, Spot[]>();
	const breaks: { node: Node; offset: number; line: number }[] = [];
	const marks = new Map<Node, number>();
	const shares = alignOf(block) === 'justify' ? stretched : {};
	let line = 0;
	let column = 0;
	let left = 0;
	for (const child of Array.from(block.childNodes)) {
		if (child.nodeName === 'BR') {
			line += 1;
			column = 0;
			left = 0;
			continue;
		}
		if (child.nodeType === 1 && (child as Element).classList.contains(`${ROOT}-mark`)) {
			marks.set(child, line);
			continue;
		}
		const node = child.nodeType === 3 ? child : child.firstChild;
		if (node === null || node.nodeType !== 3) continue;
		const text = node.textContent ?? '';
		const list: Spot[] = [];
		for (let at = 0; at < text.length; at += 1) {
			if (column === COLUMN) {
				const letters = /[a-z\u00AD]/u;
				if (at > 0 && letters.test(text[at - 1] ?? '') && letters.test(text[at] ?? '')) {
					breaks.push({ node, offset: at, line });
				}
				line += 1;
				column = 0;
				left = 0;
			}
			// A mark that opens, right after one that closes, stands in half its square.
			const halved = at > 0 && text[at] === '「' && text[at - 1] === '」';
			const width = (halved ? WIDE / 2 : WIDE) + (shares[text[at] ?? ''] ?? 0);
			list.push({ line, left, width });
			column += 1;
			left += width;
		}
		spots.set(node, list);
	}
	return { spots, lines: line + 1, breaks, marks };
}

/** How far under the sheet's top a block stands. */
function topOf(block: Element): number {
	let top = 0;
	for (const sibling of Array.from(block.parentElement?.children ?? [])) {
		if (!sibling.classList.contains(`${ROOT}-block`)) continue;
		if (sibling === block) return top;
		top += flow(sibling).lines * measuresOf(sibling).line + GAP;
	}
	return top;
}

interface Drawn {
	text: string;
	x: number;
	y: number;
	font: string;
	ink: string;
	/** How far the pen had been moved when the words were drawn, and how far it had been turned. */
	shift: [number, number];
	turn: number;
	/** How the words stand to the place they were drawn at, across and down. */
	align: string;
	baseline: string;
	/** The width the words were told to keep to, where they were told one. */
	room?: number;
}

/** What a pen keeps when it is told to, and has again when it is told to give it back. */
interface PenState {
	fillStyle: string;
	textBaseline: string;
	textAlign: string;
	face: string;
	shift: [number, number];
	turn: number;
}

/** A canvas's pen that keeps what it was told. */
class FakePen {
	fillStyle = '';
	textBaseline = '';
	textAlign = '';
	readonly ground: string[] = [];
	readonly scales: number[][] = [];
	readonly strokes: Drawn[] = [];
	/** How the pen was last set to draw, as the six numbers a canvas is told. */
	readonly transforms: number[][] = [];
	/** Each time the canvas was read: from which row, how much of it, and the words drawn since its ground was last laid. */
	readonly reads: { top: number; width: number; height: number; strokes: Drawn[] }[] = [];
	/** Every time another canvas was copied onto this one: all that the copy was told but the canvas. */
	readonly copies: number[][] = [];
	/** Every line of words the pen was asked the width of. */
	readonly measured: string[] = [];
	/** How often the pen's state was kept, and how often given back. */
	saves = 0;
	restores = 0;
	private fresh: Drawn[] = [];
	private face = '10px sans-serif';
	private shift: [number, number] = [0, 0];
	private turn = 0;
	private readonly kept: PenState[] = [];

	get font(): string {
		return this.face;
	}

	/** A font named Unreadable is one this canvas cannot read, and leaves the one before it standing. */
	set font(value: string) {
		if (!value.includes('Unreadable')) this.face = value;
	}

	measureText(text: string): { width: number } {
		this.measured.push(text);
		return { width: text.replace(/\u00AD/gu, '').length * WIDE };
	}

	save(): void {
		this.saves += 1;
		this.kept.push({
			fillStyle: this.fillStyle,
			textBaseline: this.textBaseline,
			textAlign: this.textAlign,
			face: this.face,
			shift: [...this.shift],
			turn: this.turn,
		});
	}

	restore(): void {
		const state = this.kept.pop();
		if (state === undefined) return;
		this.restores += 1;
		this.fillStyle = state.fillStyle;
		this.textBaseline = state.textBaseline;
		this.textAlign = state.textAlign;
		this.face = state.face;
		this.shift = state.shift;
		this.turn = state.turn;
	}

	/** The pen is only ever moved and then turned, so where it stands is the moves summed. */
	translate(x: number, y: number): void {
		this.shift = [this.shift[0] + x, this.shift[1] + y];
	}

	rotate(angle: number): void {
		this.turn += angle;
	}

	drawImage(_from: unknown, ...told: number[]): void {
		this.copies.push(told);
	}

	fillRect(x: number, y: number, width: number, height: number): void {
		this.ground.push(`${this.fillStyle} ${String(x)},${String(y)} ${String(width)}x${String(height)}`);
		this.fresh = [];
	}

	scale(x: number, y: number): void {
		this.scales.push([x, y]);
	}

	setTransform(...values: number[]): void {
		this.transforms.push(values);
		this.shift = [0, 0];
		this.turn = 0;
	}

	fillText(text: string, x: number, y: number, room?: number): void {
		const drawn: Drawn = {
			text,
			x,
			y,
			font: this.face,
			ink: this.fillStyle,
			shift: [...this.shift],
			turn: this.turn,
			align: this.textAlign,
			baseline: this.textBaseline,
			...(room === undefined ? {} : { room }),
		};
		this.strokes.push(drawn);
		this.fresh.push(drawn);
	}

	/** Every pixel read says which reading it was: all ones the first time, all twos the second. */
	getImageData(x: number, y: number, width: number, height: number): { data: Uint8ClampedArray } {
		this.reads.push({ top: y, width, height, strokes: this.fresh });
		return { data: new Uint8ClampedArray(width * height * 4).fill(this.reads.length) };
	}
}

/** One thing this device opened to squeeze a picture with: the rows it was handed, and how it ended. */
interface Squeezed {
	rows: Uint8Array[];
	ended: 'open' | 'finished' | 'given up';
}

/** The drawer as a test asks it: its pictures held to the height the test has standing, or to none. */
interface Asked {
	count(note: ExportDocument): Promise<number>;
	draw(note: ExportDocument, index: number, count: number): Promise<ArrayBuffer>;
}

/** A file read as a reader does: its size as its header says it, and what each chunk of rows holds. */
function readPicture(file: ArrayBuffer): { width: number; height: number; rows: Uint8Array[] } {
	const bytes = new Uint8Array(file);
	const view = new DataView(file);
	expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
	const rows: Uint8Array[] = [];
	let at = 8;
	while (at < bytes.length) {
		const length = view.getUint32(at);
		const name = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
		if (name === 'IDAT') rows.push(bytes.subarray(at + 8, at + 8 + length));
		at += 12 + length;
	}
	return { width: view.getUint32(16), height: view.getUint32(20), rows };
}

/** One picture as it was made a file: the canvas's size then, and what had been drawn on it. */
interface Made {
	width: number;
	height: number;
	lang: string | null;
	pen: FakePen;
}

const run = (text: string, dress: Partial<ExportRun> = {}): ExportRun => ({ text, ...dress });

const paragraph = (...lines: (string | ExportRun[])[]): ExportBlock => ({
	kind: 'paragraph',
	level: 0,
	gap: 0,
	lines: lines.map((line, at) => ({
		lead: '',
		runs: typeof line === 'string' ? [run(line)] : line,
		broken: at > 0,
	})),
});

const heading = (text: string, level = 1): ExportBlock => ({
	kind: 'heading',
	level,
	gap: 0,
	lines: [{ lead: '', runs: [run(text)], broken: false }],
});

const document = (blocks: ExportBlock[], over: Partial<ExportDocument> = {}): ExportDocument => ({
	title: 'Note',
	notes: [{ title: 'Note', blocks }],
	separator: 'blank',
	language: 'zh-CN',
	script: 'cjk',
	...over,
});

describe('drawing a document as pictures', () => {
	let hyphens: Hyphens;
	let made: Made[];
	let pens: WeakMap<Element, FakePen>;
	/** Whether this page has a canvas to give, and whether a canvas becomes a file. */
	let canvasWorks: boolean;
	let fileWorks: boolean;
	/** How many times the page was asked where text stands, and how its lines were set each time the answer changed. */
	let asked: number;
	let aligns: string[];
	/** The sheet as it stood the first time it was measured: itself, and each block with what stands in it. */
	let seen: {
		classes: string;
		lang: string | null;
		properties: Record<string, string>;
		blocks: { classes: string; properties: Record<string, string>; nodes: string[] }[];
	} | null;
	let look: ExportLook;
	let limits: ImageLimits;
	/** What one picture's file may hold. */
	let file: ImageLimits;
	/** How tall every picture is, in its own pixels, or null for a note as tall as its text, and the marks every picture carries. */
	let tallest: number | null;
	let watermark: string;
	let author: string;
	let style: WatermarkStyle;
	/** Whether the pictures of a cut note say which of how many each is. */
	let numbered: boolean;
	/** The drawer itself, for what a test asks of it besides the two calls. */
	let pictures: ImageDrawer;
	const dress = (): ImageDress => ({ height: tallest, watermark, author, style, pageNumbers: numbered });
	/** Whether this device has anything to squeeze a picture with, and everything it opened to. */
	let squeezes: boolean;
	let squeezers: Squeezed[];
	/** Every pen the page gave, and what each canvas was asked for one with. */
	let given: FakePen[];
	let askedFor: unknown[][];
	let drawer: Asked;

	/** Limits that leave the text of one picture so many CSS pixels of room. */
	const roomFor = (room: number): ImageLimits => ({
		side: (room + 2 * 40) * 2,
		area: Number.MAX_SAFE_INTEGER,
	});

	beforeAll(() => {
		installObsidianDom(window);
	});

	beforeEach(() => {
		hyphens = 'apart';
		made = [];
		pens = new WeakMap();
		canvasWorks = true;
		fileWorks = true;
		asked = 0;
		aligns = [];
		stretched = {};
		sunk = 0;
		seen = null;
		look = {
			...resolveExportLook(DEFAULT_MANUSCRIPT_PRESENTATION, null),
			fontFamily: '"Test Serif", serif',
			fontSize: 16,
			lineHeight: 20,
			paragraphGap: 10,
			indent: 2,
			align: 'justify',
			titleAlign: 'start',
			hyphenate: true,
			width: COLUMN * WIDE,
			boldWeight: 600,
		};
		look.headings = look.headings.map((level, at) => ({
			...level,
			fontSize: 26 - at,
			lineHeight: 40,
			before: 12,
			after: 4,
			weight: 700 - at * 20,
			italic: at === 1,
		}));
		limits = roomFor(10_000);
		file = roomFor(1_000_000);
		// No height asked for, so a note is as tall as its text unless a test names one.
		tallest = null;
		watermark = '';
		author = '';
		style = { ...DEFAULT_WATERMARK_STYLE };
		numbered = false;
		squeezes = true;
		squeezers = [];
		given = [];
		askedFor = [];
		pictures = imageDrawer({
			doc: () => window.document,
			look: () => look,
			limits: () => limits,
			file: () => file,
			squeezer: (): PngSqueezer | null => {
				if (!squeezes) return null;
				const mine: Squeezed = { rows: [], ended: 'open' };
				squeezers.push(mine);
				return {
					write: (rows) => {
						mine.rows.push(rows);
						return Promise.resolve();
					},
					// Nothing is squeezed here: what went in comes out, so a file can be read for it.
					finish: () => {
						mine.ended = 'finished';
						return Promise.resolve(mine.rows);
					},
					cancel: () => {
						mine.ended = 'given up';
					},
				};
			},
		});
		drawer = {
			count: (note) => pictures.count(note, dress()),
			draw: (note, index, count) => pictures.draw(note, index, count, dress()),
		};

		vi.spyOn(window.HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
			this: HTMLElement,
		): DOMRect {
			let top = ORIGIN.top;
			const block = this.closest(`.${ROOT}-block`);
			if (block !== null && this.classList.contains(`${ROOT}-mark`)) {
				const measures = measuresOf(block);
				const line = flow(block).marks.get(this) ?? 0;
				top += topOf(block) + line * measures.line + (measures.line - measures.letter) / 2 + measures.rise;
			}
			return { left: ORIGIN.left, right: ORIGIN.left, top, bottom: top, width: 0, height: 0 } as DOMRect;
		});
		vi.spyOn(window.Range.prototype, 'getClientRects').mockImplementation(function (this: Range): DOMRectList {
			asked += 1;
			const node = this.startContainer;
			const block = node.parentElement?.closest(`.${ROOT}-block`) ?? null;
			const rects: DOMRect[] = [];
			if (block === null) return rects as unknown as DOMRectList;
			if (aligns[aligns.length - 1] !== alignOf(block)) aligns.push(alignOf(block));
			const sheet = block.parentElement;
			if (seen === null && sheet !== null) {
				const worn = (element: Element): Record<string, string> => {
					const style = (element as HTMLElement).style;
					const properties: Record<string, string> = {};
					for (let at = 0; at < style.length; at += 1) {
						const name = style.item(at);
						properties[name] = style.getPropertyValue(name);
					}
					return properties;
				};
				seen = {
					classes: sheet.className,
					lang: sheet.getAttribute('lang'),
					properties: worn(sheet),
					blocks: Array.from(sheet.children, (each) => ({
						classes: each.className,
						properties: worn(each),
						// A bare text node is said as its words, an element as its tag, classes and words.
						nodes: Array.from(each.childNodes, (child) =>
							child.nodeType === 1
								? `${child.nodeName}.${(child as Element).className}:${child.textContent ?? ''}`
								: `"${child.textContent ?? ''}"`,
						),
					})),
				};
			}
			const measures = measuresOf(block);
			const laid = flow(block);
			const spots = laid.spots.get(node) ?? [];
			const top = (line: number): number =>
				ORIGIN.top + topOf(block) + line * measures.line + (measures.line - measures.letter) / 2;
			const rect = (line: number, left: number, right: number): DOMRect =>
				({
					left: ORIGIN.left + left,
					right: ORIGIN.left + right,
					top: top(line),
					bottom: top(line) + measures.letter,
				}) as DOMRect;
			const broken = hyphens === 'none' ? [] : laid.breaks.filter((at) => at.node === node);
			for (let at = this.startOffset; at < this.endOffset; at += 1) {
				const spot = spots[at];
				if (spot === undefined) continue;
				const hyphen = broken.find((point) => point.offset === at);
				// The hyphen before a character that begins the next line stands on the line above.
				if (hyphen !== undefined && hyphens === 'apart' && at === this.startOffset) {
					rects.push(rect(hyphen.line, COLUMN * WIDE, COLUMN * WIDE + WIDE));
				}
				const last = rects[rects.length - 1];
				const left = spot.left;
				// An engine that answers for the hyphen with the letter before it.
				const counted = hyphens === 'within' && broken.some((point) => point.offset === at + 1);
				const right = left + spot.width + (counted ? WIDE : 0);
				if (last !== undefined && last.top === top(spot.line) && last.right === ORIGIN.left + left) {
					(last as { right: number }).right = ORIGIN.left + right;
				} else {
					rects.push(rect(spot.line, left, right));
				}
			}
			// And the hyphen after a character that ends a line, beside it.
			const after = broken.find((point) => point.offset === this.endOffset);
			if (after !== undefined && hyphens === 'apart' && this.endOffset > this.startOffset) {
				rects.push(rect(after.line, COLUMN * WIDE, COLUMN * WIDE + WIDE));
			}
			return rects as unknown as DOMRectList;
		});
		vi.spyOn(window.HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
			this: HTMLCanvasElement,
			...how: unknown[]
		) {
			if (!canvasWorks) return null;
			askedFor.push(how);
			let pen = pens.get(this);
			if (pen === undefined) {
				pen = new FakePen();
				pens.set(this, pen);
				given.push(pen);
			}
			return pen as unknown as CanvasRenderingContext2D;
		} as never);
		(window.HTMLCanvasElement.prototype as { toBlob: unknown }).toBlob = function (
			this: HTMLCanvasElement,
			done: (blob: Blob | null) => void,
			type: string,
		): void {
			const pen = pens.get(this);
			if (pen === undefined) throw new Error('nothing was drawn on this canvas');
			made.push({
				width: this.width,
				height: this.height,
				lang: this.closest('[lang]')?.getAttribute('lang') ?? null,
				pen,
			});
			done(fileWorks ? new Blob([`${type} ${String(made.length)}`]) : null);
		};
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.useRealTimers();
		Reflect.deleteProperty(window.document, 'fonts');
		// Nothing is left standing in the page, whatever a test did.
		expect(window.document.querySelectorAll(`.${ROOT}`)).toHaveLength(0);
	});

	/** The words a picture's canvas was told to draw, as "text@x,y". */
	const strokes = (picture: Made | undefined): string[] =>
		(picture?.pen.strokes ?? []).map((stroke) => `${stroke.text}@${String(stroke.x)},${String(stroke.y)}`);
	const text = async (file: ArrayBuffer): Promise<string> => new TextDecoder().decode(file);

	it('stands the note up in the page as the look sets it, and takes it down again', async () => {
		const note = document([
			heading('Snow'),
			paragraph([run('钟楼'), run('上', { bold: true }), run('的', { italic: true })], 'ab'),
		]);
		const first = note.notes[0]?.blocks[1]?.lines[0];
		if (first !== undefined) first.lead = ' \t\u3000\u3000';
		expect(await drawer.count(note)).toBe(1);
		expect(seen?.classes).toBe(ROOT);
		expect(seen?.lang).toBe('zh-CN');
		expect(seen?.properties).toEqual({
			'--snowflake-method-image-width': '100px',
			'--snowflake-method-image-font': '"Test Serif", serif',
			'--snowflake-method-image-size': '16px',
			'--snowflake-method-image-line': '20px',
			'--snowflake-method-image-gap': '10px',
			'--snowflake-method-image-indent': '2em',
			'--snowflake-method-image-align': 'justify',
			'--snowflake-method-image-title-align': 'start',
			'--snowflake-method-image-hyphens': 'auto',
			'--snowflake-method-image-bold': '600',
		});
		const blocks = seen?.blocks ?? [];
		expect(blocks.map((block) => block.classes)).toEqual([
			`${ROOT}-block ${ROOT}-heading ${ROOT}-first`,
			`${ROOT}-block`,
		]);
		// A heading wears its own level's measures, and keeps both rooms under it.
		expect(blocks[0]?.properties).toEqual({
			'--snowflake-method-image-heading-size': '26px',
			'--snowflake-method-image-heading-line': '40px',
			'--snowflake-method-image-heading-weight': '700',
			'--snowflake-method-image-heading-style': 'normal',
			'--snowflake-method-image-heading-before': '12px',
			'--snowflake-method-image-heading-after': '14px',
		});
		// A paragraph wears the sheet's own, and nothing of its own.
		expect(blocks[1]?.properties).toEqual({});
		// The wide spaces an author set the line in with are kept, the plain ones dropped,
		// each run stands in its own dress, and a line the author broke is a break.
		expect(blocks[1]?.nodes).toEqual([
			'"\u3000\u3000"',
			`SPAN.${ROOT}-run:钟楼`,
			`SPAN.${ROOT}-run ${ROOT}-bold:上`,
			`SPAN.${ROOT}-run ${ROOT}-italic:的`,
			'BR.:',
			`SPAN.${ROOT}-run:ab`,
		]);
	});

	it('says nothing of a language where the document has none', async () => {
		/** Read through a call, so the checker does not hold the sheet to what was last put there. */
		const sheet = (): typeof seen => seen;
		await drawer.count(document([paragraph('snow')], { language: null, script: 'latin' }));
		expect(sheet()?.lang).toBeNull();
		seen = null;
		// A note of no project whose own letters say what it is written in.
		await drawer.count(document([paragraph('ゆき')], { language: null, script: 'kana' }));
		expect(sheet()?.lang).toBe('ja-JP');
	});

	it('draws each word and each character where the page set it, on its own baseline, in its own font', async () => {
		const note = document([
			heading('Snow'),
			paragraph([run('钟楼'), run('上', { bold: true })]),
			paragraph([run('a b')], [run('c', { italic: true }), run('d', { bold: true, italic: true })]),
		]);
		const first = note.notes[0]?.blocks[1]?.lines[0];
		if (first !== undefined) first.lead = '\u3000\u3000';
		expect(await drawer.count(note)).toBe(1);
		expect(await text(await drawer.draw(note, 0, 1))).toBe('image/png 1');
		const picture = made[0];
		// The column and a border of forty on each side, at two pixels to one:
		// a heading of forty, a line of twenty, two lines of twenty, ten between blocks.
		expect([picture?.width, picture?.height]).toEqual([(100 + 80) * 2, (40 + 10 + 20 + 10 + 40 + 80) * 2]);
		expect(picture?.pen.ground).toEqual(['#ffffff 0,0 360x400']);
		expect(picture?.pen.scales).toEqual([[2, 2]]);
		expect(picture?.lang).toBe('zh-CN');
		// Forty of border, then where the page said: a heading's baseline thirty-three
		// under its line's top, a paragraph's fourteen.
		expect(strokes(picture)).toEqual([
			'Snow@40,73',
			// Two wide spaces set the line in, and draw nothing.
			'钟@60,104',
			'楼@70,104',
			'上@80,104',
			'a@40,134',
			'b@60,134',
			'c@40,154',
			'd@50,154',
		]);
		expect(picture?.pen.strokes.map((stroke) => stroke.font)).toEqual([
			'700 26px "Test Serif", serif',
			'400 16px "Test Serif", serif',
			'400 16px "Test Serif", serif',
			'600 16px "Test Serif", serif',
			'400 16px "Test Serif", serif',
			'400 16px "Test Serif", serif',
			'italic 400 16px "Test Serif", serif',
			'italic 600 16px "Test Serif", serif',
		]);
		expect(new Set(picture?.pen.strokes.map((stroke) => stroke.ink))).toEqual(new Set(['#222222']));
		expect([picture?.pen.textBaseline, picture?.pen.textAlign]).toEqual(['alphabetic', 'left']);
	});

	it('sets a heading in its level\u2019s own face, bold words in it as bold is set, and a level past the sixth as the sixth', async () => {
		const note = document([
			{ ...heading('ab', 2), lines: [{ lead: '', runs: [run('a'), run('b', { bold: true })], broken: false }] },
			heading('c', 9),
		]);
		await drawer.draw(note, 0, await drawer.count(note));
		expect(made[0]?.pen.strokes.map((stroke) => `${stroke.text} ${stroke.font}`)).toEqual([
			// The second level leans in this look.
			'a italic 680 25px "Test Serif", serif',
			'b italic 600 25px "Test Serif", serif',
			'c 600 21px "Test Serif", serif',
		]);
	});

	it('draws a word the page broke in the pieces it made, with the hyphen the page added', async () => {
		const note = document([paragraph('abcdefghijklmnop go')]);
		await drawer.draw(note, 0, await drawer.count(note));
		expect(strokes(made[0])).toEqual([
			'abcdefghij@40,54',
			'klmnop@40,74',
			// Where the page said the hyphen stands, past the column's last letter.
			'\u2010@140,54',
			'go@110,74',
		]);
	});

	it('draws the hyphen after the letters where the page counts it with them', async () => {
		hyphens = 'within';
		const note = document([paragraph('abcdefghijklmnop')]);
		await drawer.draw(note, 0, await drawer.count(note));
		expect(strokes(made[0])).toEqual(['abcdefghij@40,54', 'klmnop@40,74', '\u2010@140,54']);
	});

	it('adds no hyphen where the page broke a word without one', async () => {
		hyphens = 'none';
		const note = document([paragraph('abcdefghijklmnop')]);
		await drawer.draw(note, 0, await drawer.count(note));
		expect(strokes(made[0])).toEqual(['abcdefghij@40,54', 'klmnop@40,74']);
	});

	it('draws a mark that opens back to where its ink stands, where the page set it in half its square', async () => {
		const note = document([paragraph('「好」「雪」')]);
		await drawer.draw(note, 0, await drawer.count(note));
		expect(strokes(made[0])).toEqual([
			// Whole at the head of the line, so as the page says.
			'「@40,54',
			'好@50,54',
			'」@60,54',
			// In half its square after the mark that closes: half a square back.
			'「@65,54',
			'雪@75,54',
			'」@85,54',
		]);
	});

	it('moves a character along by its share of a justified line\u2019s spare room where a word stands against it', async () => {
		// Three to a share: one at each space, one after each character, and one
		// more before the character a word stands against.
		stretched = { 雪: 6, 花: 3, ' ': 3, 月: 3 };
		const note = document([heading('题'), paragraph('ab雪花 月cd')]);
		await drawer.draw(note, 0, await drawer.count(note));
		expect(strokes(made[0])).toEqual([
			'题@40,73',
			'ab@40,104',
			// Its box begins where the word ends, at twenty, and it stands three into it.
			'雪@63,104',
			// A character after one that took its share stands where its box begins.
			'花@76,104',
			// And so does one after a space, which took the share before it.
			'月@102,104',
			'cd@115,104',
		]);
		// No mark stands in it, so the page is asked nothing a second time.
		expect(aligns).toEqual(['justify']);
	});

	it('gives a character at a line\u2019s end the whole of what its box is wider by, and one at a line\u2019s head none', async () => {
		// Ten to a line: the first ends with a character a word stands against,
		// which has a share before it and none after.
		stretched = { 雪: 3, 月: 3 };
		const note = document([heading('题'), paragraph('abcdefghi雪月亮')]);
		await drawer.draw(note, 0, await drawer.count(note));
		expect(strokes(made[0])).toEqual(['题@40,73', 'abcdefghi@40,104', '雪@133,104', '月@40,124', '亮@53,124']);
	});

	it('sets a paragraph\u2019s first character in from the box that indents it, and not one the author set in, nor a heading\u2019s', async () => {
		stretched = { 雪: 6, 花: 3 };
		const led = paragraph('雪花');
		const first = led.lines[0];
		if (first !== undefined) first.lead = '\u3000\u3000';
		const broken = paragraph('月', '雪花');
		const note = document([heading('雪花'), paragraph('雪花'), led, broken]);
		await drawer.draw(note, 0, await drawer.count(note));
		expect(strokes(made[0])).toEqual([
			// A heading stands at the head of its line, with no box before it.
			'雪@40,73',
			'花@56,73',
			// A paragraph's first character has the box right before it, which took no share.
			'雪@43,104',
			'花@56,104',
			// The author's own wide spaces took theirs.
			'雪@60,134',
			'花@76,134',
			// A line the author broke begins at its head.
			'月@40,164',
			'雪@40,184',
			'花@56,184',
		]);
	});

	it('tells a mark set in half its square on a stretched line by asking how wide it stands unstretched', async () => {
		// Half its square and six of the line's spare room: wider than a whole
		// square's three quarters, and still a mark set in half.
		stretched = { '「': 6 };
		const note = document([paragraph('好」「雪')]);
		await drawer.draw(note, 0, await drawer.count(note));
		expect(strokes(made[0])).toEqual([
			'好@40,54',
			'」@50,54',
			// Half a square back to where its ink stands, and three along: its share before it.
			'「@58,54',
			'雪@71,54',
		]);
		// The sheet is asked as it stands, then once more with nothing stretched.
		expect(aligns).toEqual(['justify', 'start']);
		// Where every character took a share after it, and the paragraph's first one
		// before it too, each mark stands where its box begins, the one in half its
		// square half a square back.
		made = [];
		stretched = { 好: 6, '」': 3, '「': 3 };
		await drawer.draw(note, 0, await drawer.count(note));
		expect(strokes(made[0])).toEqual(['好@43,54', '」@56,54', '「@64,54', '雪@77,54']);
	});

	it('is dressed by the stylesheet in every measure and every class the drawer gives it', async () => {
		const note = document([
			heading('Snow'),
			paragraph([run('钟楼'), run('上', { bold: true }), run('的', { italic: true })]),
		]);
		await drawer.draw(note, 0, await drawer.count(note));
		// Every measure the drawer writes is one the stylesheet reads, and none is read that is never written.
		const written = [
			...Object.keys(seen?.properties ?? {}),
			...(seen?.blocks ?? []).flatMap((block) => Object.keys(block.properties)),
		];
		const read = Array.from(styles.matchAll(/var\((--snowflake-method-image-[a-z-]+)/gu), (match) => match[1] ?? '');
		expect([...new Set(read)].sort()).toEqual([...new Set(written)].sort());
		for (const name of ['', '-block', '-block::before', '-heading', '-heading::before', '-first', '-bold', '-italic', '-mark']) {
			expect(styles, name).toContain(`\n.${ROOT}${name} {`);
		}
		// Asked a second time, the sheet sets every line from its start.
		expect(styles).toMatch(new RegExp(`\\.${ROOT}-unstretched \\.${ROOT}-block \\{\\s*text-align: start;\\s*\\}`, 'u'));
	});

	it('draws every baseline on a whole pixel of the canvas, as a page does', async () => {
		// Two canvas pixels to one of the page's, so a half is whole.
		const note = document([paragraph('好')]);
		sunk = 0.3;
		await drawer.draw(note, 0, await drawer.count(note));
		sunk = 0.2;
		await drawer.draw(note, 0, await drawer.count(note));
		sunk = 0.5;
		await drawer.draw(note, 0, await drawer.count(note));
		expect(made.map((picture) => strokes(picture))).toEqual([['好@40,54.5'], ['好@40,54'], ['好@40,54.5']]);
	});

	it('asks nothing a second time where the lines are not justified, and moves nothing', async () => {
		look = { ...look, align: 'start' };
		stretched = { 雪: 6 };
		const note = document([paragraph('ab雪花」「')]);
		await drawer.draw(note, 0, await drawer.count(note));
		expect(aligns).toEqual(['start']);
		expect(strokes(made[0])).toEqual(['ab@40,54', '雪@60,54', '花@70,54', '」@80,54', '「@85,54']);
		expect(seen?.properties['--snowflake-method-image-align']).toBe('start');
	});

	it('hands the sheet the middle and the far side as they are, and asks nothing a second time for either', async () => {
		/** Read through a call, so the checker does not hold the sheet to what was last put there. */
		const sheet = (): typeof seen => seen;
		const note = document([heading('题'), paragraph('ab雪花」「')]);
		for (const align of ['center', 'end'] as const) {
			look = { ...look, align, titleAlign: align === 'center' ? 'end' : 'center' };
			aligns = [];
			// The sheet is read the first time it is stood up, so each round reads its own.
			seen = null;
			stretched = { 雪: 6 };
			await drawer.draw(note, 0, await drawer.count(note));
			// Only a justified line is stretched, so only a justified sheet is asked twice.
			expect(aligns).toEqual([align]);
			expect(sheet()?.properties['--snowflake-method-image-align']).toBe(align);
			expect(sheet()?.properties['--snowflake-method-image-title-align']).toBe(
				align === 'center' ? 'end' : 'center',
			);
		}
	});

	it('cuts a note too long for one picture of the height asked for as a book is into pages, and draws each stretch from its own top', async () => {
		// Three paragraphs of three lines: sixty each, ten apart.
		const note = document([
			paragraph('一二三四五六七八九十一二三四五六七八九十一二三四五'),
			paragraph('甲乙丙丁戊己庚辛壬癸甲乙丙丁戊己庚辛壬癸甲乙丙丁戊'),
			paragraph('子丑寅卯辰巳午未申酉子丑寅卯辰巳午未申酉子丑寅卯辰'),
		]);
		// A picture of 440 pixels leaves its text 140 of room under and over the border.
		tallest = 440;
		expect(await drawer.count(note)).toBe(2);
		const before = asked;
		const files = [await drawer.draw(note, 0, 2), await drawer.draw(note, 1, 2)];
		expect(await Promise.all(files.map(text))).toEqual(['image/png 1', 'image/png 2']);
		// Two paragraphs and the gap between them, then the third alone: 130 of text and 60.
		// Each picture is the very height asked for, and the second is left empty under its text.
		expect(made.map((picture) => [picture.width, picture.height])).toEqual([
			[360, 440],
			[360, 440],
		]);
		// The ground is laid over the whole of each, the empty part with the rest.
		expect(made.map((picture) => picture.pen.ground.map((laid) => laid.split(' ').slice(1).join(' ')))).toEqual([
			['0,0 360x440'],
			['0,0 360x440'],
		]);
		expect(strokes(made[0]).slice(0, 2)).toEqual(['一@40,54', '二@50,54']);
		expect(strokes(made[0])).toHaveLength(50);
		expect(strokes(made[0])[49]).toBe('戊@80,164');
		// The third paragraph begins its own picture under the border, not 140 down.
		expect(strokes(made[1]).slice(0, 2)).toEqual(['子@40,54', '丑@50,54']);
		expect(strokes(made[1])).toHaveLength(25);
		// Laid out once for both pictures: the second asked the page nothing.
		const once = asked - before;
		await drawer.count(note);
		expect(once).toBeGreaterThan(75);
		expect(once).toBeLessThan(75 + 20);
		// A picture a canvas holds is drawn on one. What was opened to ask whether a taller
		// one could be written was given up unused, and nothing else was opened.
		expect(squeezers.map((each) => each.ended)).toEqual(['given up']);
	});

	/** So many paragraphs of three lines, sixty tall each and ten apart. */
	const paragraphs = (count: number): ExportBlock[] =>
		Array.from({ length: count }, () => paragraph('一二三四五六七八九十一二三四五六七八九十一二三四五'));

	it('keeps a note taller than a canvas in one picture, drawn a strip at a time and written by hand', async () => {
		// Fifteen paragraphs stand 1040 tall: with the border, 2240 pixels
		// of the canvas, which is one strip of 2048 and one of 192.
		const note = document(paragraphs(15));
		limits = roomFor(140);
		expect(await drawer.count(note)).toBe(1);
		const picture = readPicture(await drawer.draw(note, 0, 1));
		// No canvas was made a file by the page.
		expect(made).toEqual([]);
		expect([picture.width, picture.height]).toEqual([360, 2240]);
		const pen = given.find((each) => each.reads.length > 0);
		expect(pen?.reads.map((read) => [read.width, read.height])).toEqual([
			[360, 2048],
			[360, 192],
		]);
		// The canvas is one that is quick to read, and a strip tall with
		// eight spare rows above it and below, which are never read.
		expect(askedFor).toContainEqual(['2d', { willReadFrequently: true }]);
		expect(pen?.ground).toEqual(['#ffffff 0,0 360x2064', '#ffffff 0,0 360x2064']);
		expect(pen?.reads.map((read) => read.top)).toEqual([8, 8]);
		// The ground is laid pixel for pixel, and the words at two to one,
		// from under the spare rows.
		expect(pen?.transforms).toEqual([
			[1, 0, 0, 1, 0, 0],
			[2, 0, 0, 2, 0, 8],
			[1, 0, 0, 1, 0, 0],
			[2, 0, 0, 2, 0, 8],
		]);
		const drawn = (read: number): string[] =>
			(pen?.reads[read]?.strokes ?? []).map((stroke) => `${stroke.text}@${String(stroke.x)},${String(stroke.y)}`);
		// The first strip draws from the picture's top, as one canvas would.
		expect(drawn(0).slice(0, 2)).toEqual(['一@40,54', '二@50,54']);
		// A baseline stands at 54, 74 and 94 in each paragraph, seventy
		// further down in the next. The second strip begins 1024 down, and
		// draws every word no more than 104 above it: the last line of the
		// thirteenth paragraph, at 934, and the two paragraphs after it.
		expect(drawn(1)).toHaveLength(5 + 25 + 25);
		expect(drawn(1)[0]).toBe('一@40,-90');
		expect(drawn(1)[5]).toBe('一@40,-60');
		expect(drawn(1)[30]).toBe('一@40,10');
		expect(drawn(1)[54]).toBe('五@80,50');
		// Every word above the strip's reach is left out of it.
		expect(drawn(1).every((stroke) => Number(stroke.split(',')[1]) >= -104)).toBe(true);
		// Each strip went to be squeezed as it was read, a row a line of
		// the canvas: a nought, and three bytes for each pixel.
		const mine = squeezers.find((each) => each.ended === 'finished');
		expect(mine?.rows.map((rows) => rows.length)).toEqual([2048 * 1081, 192 * 1081]);
		expect(picture.rows.map((rows) => rows.length)).toEqual([2048 * 1081, 192 * 1081]);
		expect([...(picture.rows[0]?.subarray(0, 4) ?? [])]).toEqual([0, 1, 1, 1]);
		expect([...(picture.rows[1]?.subarray(1081, 1085) ?? [])]).toEqual([0, 2, 2, 2]);
	});

	it('asks once whether this device can write a tall picture, and gives up what it opened to ask', async () => {
		const note = document(paragraphs(15));
		limits = roomFor(140);
		await drawer.count(note);
		await drawer.count(note);
		expect(squeezers.map((each) => each.ended)).toEqual(['given up']);
		await drawer.draw(note, 0, 1);
		expect(squeezers.map((each) => each.ended)).toEqual(['given up', 'finished']);
	});

	it('draws a whole note a canvas can hold on a canvas, as the page makes a file of it', async () => {
		const note = document(paragraphs(3));
		expect(await drawer.count(note)).toBe(1);
		expect(await text(await drawer.draw(note, 0, 1))).toBe('image/png 1');
		expect(made.map((picture) => picture.height)).toEqual([(200 + 80) * 2]);
		expect(given.every((pen) => pen.reads.length === 0)).toBe(true);
	});

	it('cuts a note too tall for a canvas on a device with nothing to write a tall picture with', async () => {
		const note = document(paragraphs(3));
		limits = roomFor(140);
		squeezes = false;
		expect(await drawer.count(note)).toBe(2);
		await drawer.draw(note, 0, 2);
		await drawer.draw(note, 1, 2);
		expect(made.map((picture) => picture.height)).toEqual([(130 + 80) * 2, (60 + 80) * 2]);
	});

	it('cuts even a whole note past what one file may hold, and writes each stretch from its own top', async () => {
		// Room for ten paragraphs, 690 tall, and not for an eleventh.
		const note = document(paragraphs(15));
		limits = roomFor(140);
		file = roomFor(700);
		expect(await drawer.count(note)).toBe(2);
		const ranges = vi.spyOn(window.document, 'createRange');
		const files = [await drawer.draw(note, 0, 2), await drawer.draw(note, 1, 2)].map(readPicture);
		expect(files.map((each) => [each.width, each.height])).toEqual([
			[360, (690 + 80) * 2],
			[360, (340 + 80) * 2],
		]);
		expect(made).toEqual([]);
		// Laid out once for both, and each begins under its own border.
		expect(ranges).toHaveBeenCalledTimes(1);
		const tops = given
			.filter((pen) => pen.reads.length > 0)
			.map((pen) => pen.reads[0]?.strokes[0])
			.map((stroke) => `${stroke?.text ?? ''}@${String(stroke?.x)},${String(stroke?.y)}`);
		expect(tops).toEqual(['一@40,54', '一@40,54']);
	});

	it('gives up what it was squeezing with, and leaves nothing behind, where a strip cannot be read or squeezed', async () => {
		const note = document(paragraphs(15));
		limits = roomFor(140);
		const reading = vi.spyOn(FakePen.prototype, 'getImageData').mockImplementation(() => {
			throw new Error('this canvas cannot be read');
		});
		await expect(drawer.draw(note, 0, 1)).rejects.toThrow('cannot be read');
		expect(squeezers.map((each) => each.ended)).toEqual(['given up', 'given up']);
		reading.mockRestore();
		// The note is let go of, and drawn whole the next time it is asked for.
		const again = readPicture(await drawer.draw(note, 0, 1));
		expect(again.height).toBe(2240);
		expect(squeezers.map((each) => each.ended)).toEqual(['given up', 'given up', 'finished']);
	});

	it('lays a note out again where it is asked for whole after it was asked for cut', async () => {
		const note = document(paragraphs(3));
		limits = roomFor(140);
		tallest = 440;
		expect(await drawer.count(note)).toBe(2);
		await drawer.draw(note, 0, 2);
		tallest = null;
		expect(await drawer.count(note)).toBe(1);
		// The layout kept for the second of two pictures is no layout of the one.
		expect(readPicture(await drawer.draw(note, 0, 1)).height).toBe((200 + 80) * 2);
	});

	it('lays a note out again only when another has been drawn since, or its last picture has', async () => {
		const note = document([
			paragraph('一二三四五六七八九十一二三四五六七八九十一二三四五'),
			paragraph('甲乙丙丁戊己庚辛壬癸甲乙丙丁戊己庚辛壬癸甲乙丙丁戊'),
		]);
		// A picture of 360 pixels leaves its text a hundred of room: one paragraph, and not two.
		tallest = 360;
		expect(await drawer.count(note)).toBe(2);
		const ranges = vi.spyOn(window.document, 'createRange');
		await drawer.draw(note, 0, 2);
		await drawer.draw(note, 1, 2);
		expect(ranges).toHaveBeenCalledTimes(1);
		// The last picture drawn, the note is let go of.
		await drawer.draw(note, 1, 2);
		expect(ranges).toHaveBeenCalledTimes(2);
		const other = document([paragraph('雪')]);
		await drawer.draw(note, 0, 2);
		await drawer.draw(other, 0, 1);
		await drawer.draw(note, 1, 2);
		expect(ranges).toHaveBeenCalledTimes(5);
	});

	it('draws nothing where the note no longer makes the pictures its files were named for', async () => {
		const note = document([
			paragraph('一二三四五六七八九十一二三四五六七八九十一二三四五'),
			paragraph('甲乙丙丁戊己庚辛壬癸甲乙丙丁戊己庚辛壬癸甲乙丙丁戊'),
		]);
		// What one picture's file may hold is one paragraph here, and not two.
		file = roomFor(100);
		expect(await drawer.count(note)).toBe(2);
		// The page moved while the author was being asked about the files.
		file = roomFor(10_000);
		await expect(drawer.draw(note, 0, 2)).rejects.toThrow('no longer fits');
		await expect(drawer.draw(note, 1, 2)).rejects.toThrow('no longer fits');
		expect(made).toEqual([]);
		// And a place past the last picture is no picture.
		await expect(drawer.draw(note, 1, 1)).rejects.toThrow('no longer fits');
	});

	it('waits for the fonts the sheet sends for before it measures anything', async () => {
		let arrive: () => void = () => undefined;
		const ready = new Promise<void>((resolve) => {
			arrive = resolve;
		});
		Object.defineProperty(window.document, 'fonts', { configurable: true, value: { ready } });
		const counting = drawer.count(document([paragraph('雪')]));
		await Promise.resolve();
		await Promise.resolve();
		expect(asked).toBe(0);
		// The sheet stands while it waits, since standing is what sends for the font.
		expect(window.document.querySelectorAll(`.${ROOT}`)).toHaveLength(1);
		arrive();
		expect(await counting).toBe(1);
		expect(asked).toBeGreaterThan(0);
	});

	it('measures the sheet as it stands where a font never comes', async () => {
		vi.useFakeTimers();
		Object.defineProperty(window.document, 'fonts', {
			configurable: true,
			value: { ready: new Promise<void>(() => undefined) },
		});
		const counting = drawer.count(document([paragraph('雪')]));
		await vi.advanceTimersByTimeAsync(2999);
		expect(asked).toBe(0);
		await vi.advanceTimersByTimeAsync(1);
		expect(await counting).toBe(1);
	});

	it('draws in a plain font of the same size where the canvas cannot read the one it is told', async () => {
		look = { ...look, fontFamily: 'Unreadable' };
		const note = document([paragraph([run('a', { bold: true })])]);
		await drawer.draw(note, 0, await drawer.count(note));
		expect(made[0]?.pen.strokes.map((stroke) => stroke.font)).toEqual(['600 16px sans-serif']);
	});

	it('makes every picture the very height the author asks for, to the pixel, a short note’s left empty under its text', async () => {
		// Three paragraphs of sixty, ten apart: 200 of text.
		const note = document(paragraphs(3));
		// A picture of 420 pixels leaves its text 130 of room under and over the border: two paragraphs.
		tallest = 420;
		expect(await drawer.count(note)).toBe(2);
		await drawer.draw(note, 0, 2);
		await drawer.draw(note, 1, 2);
		// The second holds sixty of text, and is as tall as the first all the same.
		expect(made.map((picture) => picture.height)).toEqual([420, 420]);
		expect(strokes(made[1]).slice(0, 2)).toEqual(['一@40,54', '二@50,54']);
		// A pixel under what two paragraphs take, each stands alone, in a picture of that odd height.
		tallest = 419;
		expect(await drawer.count(note)).toBe(3);
		await drawer.draw(note, 0, 3);
		await drawer.draw(note, 1, 3);
		await drawer.draw(note, 2, 3);
		expect(made.slice(2).map((picture) => picture.height)).toEqual([419, 419, 419]);
		// A note that fits one picture of the height asked for is a page all the same: that tall, and empty under its text.
		tallest = 16_000;
		expect(await drawer.count(note)).toBe(1);
		await drawer.draw(note, 0, 1);
		expect(made[5]?.height).toBe(16_000);
		// With no height asked for it is as tall as its text, which stands in the one where it stands in the other.
		tallest = null;
		expect(await drawer.count(note)).toBe(1);
		await drawer.draw(note, 0, 1);
		expect(made[6]?.height).toBe((200 + 80) * 2);
		expect(strokes(made[5])).toEqual(strokes(made[6]));
		expect(strokes(made[6]).length).toBeGreaterThan(0);
	});

	it('writes a picture of a cut note taller than a canvas in strips, at the height asked for, its foot drawn by the strip that reaches it', async () => {
		// Forty paragraphs: 2,790 of text. A picture of three thousand pixels leaves its text 1,420 of room, twenty paragraphs.
		const note = document(paragraphs(40));
		limits = roomFor(140);
		tallest = 3000;
		numbered = true;
		author = 'A. Writer';
		expect(await drawer.count(note)).toBe(2);
		const files = [await drawer.draw(note, 0, 2), await drawer.draw(note, 1, 2)].map(readPicture);
		// A canvas here holds 440 rows, and the height holds all the same.
		expect(files.map((each) => [each.width, each.height])).toEqual([
			[360, 3000],
			[360, 3000],
		]);
		// No canvas made a file: each picture was read strip by strip, 2,048 rows and then the 952 left.
		expect(made).toEqual([]);
		const read = given.filter((pen) => pen.reads.length > 0);
		expect(read.map((pen) => pen.reads.map((strip) => strip.height))).toEqual([
			[2048, 952],
			[2048, 952],
		]);
		// The foot stands forty pixels over the picture's own foot, far under the first strip: the last draws it.
		const foot = (pen: FakePen | undefined, at: number): (string | number)[][] =>
			(pen?.reads[at]?.strokes ?? [])
				.filter((stroke) => stroke.baseline === 'middle')
				.map((stroke) => [stroke.text, stroke.x, stroke.y]);
		expect(foot(read[0], 0)).toEqual([]);
		expect(foot(read[0], 1)).toEqual([
			['A. Writer', 40, 456],
			['1/2', 140, 456],
		]);
		expect(foot(read[1], 1)).toEqual([
			['A. Writer', 40, 456],
			['2/2', 140, 456],
		]);
		// The text of each ends 2,860 rows down, and the 140 under it are bare ground, read and written like any other.
		expect(read.map((pen) => pen.reads.map((strip) => strip.top))).toEqual([
			[8, 8],
			[8, 8],
		]);
		expect(squeezers.map((each) => each.ended)).toEqual(['given up', 'finished', 'finished']);
	});

	it('holds the pictures of a cut note to what a canvas holds on a device with nothing to write a taller one with', async () => {
		const note = document(paragraphs(3));
		limits = roomFor(140);
		squeezes = false;
		tallest = 16_000;
		expect(await drawer.count(note)).toBe(2);
		await drawer.draw(note, 0, 2);
		await drawer.draw(note, 1, 2);
		// As tall as this canvas holds, each of them, and alike.
		expect(made.map((picture) => picture.height)).toEqual([440, 440]);
	});

	it('says at the foot which picture of how many each is, where a note is cut into several and they are numbered', async () => {
		const note = document(paragraphs(3));
		tallest = 420;
		numbered = true;
		author = 'A. Writer';
		expect(await drawer.count(note)).toBe(2);
		await drawer.draw(note, 0, 2);
		await drawer.draw(note, 1, 2);
		const feet = made.map((picture) => picture.pen.strokes.slice(-2));
		// The last thing drawn: against the text's right edge, on the author's own line, in its face and ink.
		expect(feet[0]?.[1]).toEqual({
			text: '1/2',
			x: 140,
			y: 190,
			font: '400 12.8px "Test Serif", serif',
			ink: '#888888',
			shift: [0, 0],
			turn: 0,
			align: 'right',
			baseline: 'middle',
		});
		expect(feet.map((foot) => foot.map((line) => [line.text, line.x, line.y, line.align]))).toEqual([
			[
				['A. Writer', 40, 190, 'left'],
				['1/2', 140, 190, 'right'],
			],
			[
				['A. Writer', 40, 190, 'left'],
				['2/2', 140, 190, 'right'],
			],
		]);
		// The line keeps clear of the number: the text's width, less the number and two of the foot's own ems.
		expect(feet[0]?.[0]?.room).toBeCloseTo(100 - 30 - 25.6, 9);
		// The pen is as the text left it.
		const pen = made[0]?.pen;
		expect([pen?.textBaseline, pen?.textAlign, pen?.fillStyle]).toEqual(['alphabetic', 'left', '#222222']);
		expect([pen?.saves, pen?.restores]).toEqual([1, 1]);
		const numbers = (picture: Made | undefined): string[] =>
			(picture?.pen.strokes ?? []).map((stroke) => stroke.text).filter((words) => /^\d+\/\d+$/u.test(words));

		// With no author the number stands alone, where it stood.
		author = '';
		await drawer.draw(note, 0, 2);
		await drawer.draw(note, 1, 2);
		expect(made[2]?.pen.strokes.slice(-1).map((line) => [line.text, line.x, line.y])).toEqual([['1/2', 140, 190]]);
		expect([numbers(made[2]), numbers(made[3])]).toEqual([['1/2'], ['2/2']]);

		// Not numbered where the author would not have it, and the line has the text's whole width again.
		numbered = false;
		author = 'A. Writer';
		await drawer.draw(note, 0, 2);
		await drawer.draw(note, 1, 2);
		expect([numbers(made[4]), numbers(made[5])]).toEqual([[], []]);
		expect(made[4]?.pen.strokes.slice(-1)[0]?.room).toBe(100);

		// A note that fits one picture says no number, held to the height though it is.
		numbered = true;
		tallest = 16_000;
		expect(await drawer.count(note)).toBe(1);
		await drawer.draw(note, 0, 1);
		expect(numbers(made[6])).toEqual([]);

		// Nor does a note held to no height, cut all the same for what one file may hold: its pictures are no pages.
		tallest = null;
		file = roomFor(140);
		expect(await drawer.count(note)).toBe(2);
		await drawer.draw(note, 0, 2);
		await drawer.draw(note, 1, 2);
		expect(made.slice(7).map((picture) => picture.height)).toEqual([(130 + 80) * 2, (60 + 80) * 2]);
		expect(made.slice(7).map(numbers)).toEqual([[], []]);
	});

	it('lays a note out again where the height it is cut at has changed', async () => {
		const note = document(paragraphs(3));
		tallest = 420;
		expect(await drawer.count(note)).toBe(2);
		await drawer.draw(note, 0, 2);
		// Asked for at another height before its last picture, it is not drawn from what was held.
		tallest = 280;
		expect(await drawer.count(note)).toBe(3);
		await drawer.draw(note, 0, 3);
		expect(made.map((picture) => picture.height)).toEqual([(130 + 80) * 2, (60 + 80) * 2]);
		await drawer.draw(note, 1, 3);
		await drawer.draw(note, 2, 3);
		expect(made).toHaveLength(4);
	});

	/** The watermark's words among what a pen drew, and the note's own words. */
	const drawnOf = (pen: FakePen | undefined, words: string): { marks: Drawn[]; text: Drawn[] } => ({
		marks: (pen?.strokes ?? []).filter((stroke) => stroke.text === words),
		text: (pen?.strokes ?? []).filter((stroke) => stroke.text !== words),
	});

	it('lays a watermark under the text, each word leaning about its own middle on a whole pixel', async () => {
		const note = document(paragraphs(3));
		watermark = 'Draft';
		expect(await drawer.count(note)).toBe(1);
		await drawer.draw(note, 0, 1);
		const pen = made[0]?.pen;
		const { marks, text: words } = drawnOf(pen, 'Draft');
		// The grid is laid by how wide the canvas itself draws the words, fifty here,
		// over a picture 180 wide and 280 tall in the page's own pixels.
		const tiles = watermarkTiles(watermarkGrid(50, style), 180, 0, 280);
		// Two words across and two rows down could reach a picture so small.
		expect(tiles).toHaveLength(4);
		expect(pen?.measured).toContain('Draft');
		// The pen is moved to each word's middle, on a whole pixel of the picture, and turned there.
		expect(marks.map((mark) => mark.shift)).toEqual(
			tiles.map((tile) => [Math.round(tile.x * 2) / 2, Math.round(tile.y * 2) / 2]),
		);
		expect(marks.every((mark) => mark.x === 0 && mark.y === 0 && mark.room === undefined)).toBe(true);
		// A canvas turns clockwise for an angle above nought, and a watermark rises to the right for one.
		expect(new Set(marks.map((mark) => mark.turn))).toEqual(new Set([(-30 * Math.PI) / 180]));
		expect(new Set(marks.map((mark) => `${mark.align} ${mark.baseline}`))).toEqual(new Set(['center middle']));
		// In the text's own face, upright and plain, and in the ink its color and opacity mix to.
		expect(new Set(marks.map((mark) => mark.font))).toEqual(new Set(['400 16px "Test Serif", serif']));
		expect(new Set(marks.map((mark) => mark.ink))).toEqual(new Set(['#d9d9d9']));
		// Under the text: every one of its words is drawn before the first of the note's.
		const order = (pen?.strokes ?? []).map((stroke) => stroke.text === 'Draft');
		expect(order.lastIndexOf(true)).toBeLessThan(order.indexOf(false));
		// And the note is drawn as it is without one: unmoved, unturned, in its own ink.
		expect(words).toHaveLength(75);
		expect(
			words.every(
				(word) =>
					word.shift[0] === 0 &&
					word.shift[1] === 0 &&
					word.turn === 0 &&
					word.ink === '#222222' &&
					word.align === 'left' &&
					word.baseline === 'alphabetic',
			),
		).toBe(true);
		expect(words.slice(0, 2).map((word) => `${word.text}@${String(word.x)},${String(word.y)}`)).toEqual(['一@40,54', '二@50,54']);
		// What the pen kept it was given back, and a mark takes no room.
		expect([pen?.saves, pen?.restores]).toEqual([tiles.length + 1, tiles.length + 1]);
		expect([made[0]?.width, made[0]?.height]).toEqual([360, 560]);
	});

	it('sets a watermark as its style says: its size, its ink, its lean and how close it stands', async () => {
		const note = document(paragraphs(3));
		watermark = 'Draft';
		await drawer.count(note);
		await drawer.draw(note, 0, 1);
		const usual = drawnOf(made[0]?.pen, 'Draft').marks.length;
		style = { size: 24, color: '#ff0000', opacity: 50, rotation: -45, density: 8 };
		await drawer.count(note);
		await drawer.draw(note, 0, 1);
		const { marks } = drawnOf(made[1]?.pen, 'Draft');
		expect(new Set(marks.map((mark) => mark.font))).toEqual(new Set(['400 24px "Test Serif", serif']));
		expect(new Set(marks.map((mark) => mark.ink))).toEqual(new Set(['#ff8080']));
		// Below nought the words fall to the right.
		expect(new Set(marks.map((mark) => mark.turn))).toEqual(new Set([(45 * Math.PI) / 180]));
		expect(marks.map((mark) => mark.shift)).toEqual(
			watermarkTiles(watermarkGrid(50, style), 180, 0, 280).map((tile) => [
				Math.round(tile.x * 2) / 2,
				Math.round(tile.y * 2) / 2,
			]),
		);
		// Set closer, more of them reach the picture, though each is larger.
		expect(marks.length).toBeGreaterThan(usual);
		// Set at the sparsest, fewer.
		style = { ...DEFAULT_WATERMARK_STYLE, density: 1 };
		await drawer.count(note);
		await drawer.draw(note, 0, 1);
		expect(drawnOf(made[2]?.pen, 'Draft').marks.length).toBeLessThan(usual);
		// A font the canvas cannot read leaves the words in a plain one of the same size.
		look = { ...look, fontFamily: 'Unreadable' };
		style = { ...DEFAULT_WATERMARK_STYLE };
		const other = document(paragraphs(3));
		await drawer.count(other);
		await drawer.draw(other, 0, 1);
		expect(new Set(drawnOf(made[3]?.pen, 'Draft').marks.map((mark) => mark.font))).toEqual(new Set(['400 16px sans-serif']));
	});

	it('sets the author’s line in the border under the text, from the text’s left edge, smaller and paler, and no wider than the text', async () => {
		const note = document(paragraphs(3));
		author = 'A. Writer';
		expect(await drawer.count(note)).toBe(1);
		await drawer.draw(note, 0, 1);
		const pen = made[0]?.pen;
		// The last thing drawn: from where the text begins, forty in, and twenty over the foot, where the border of forty is halved.
		expect(pen?.strokes[pen.strokes.length - 1]).toEqual({
			text: 'A. Writer',
			x: 40,
			y: 260,
			font: '400 12.8px "Test Serif", serif',
			ink: '#888888',
			shift: [0, 0],
			turn: 0,
			align: 'left',
			baseline: 'middle',
			// Told to keep to the text's own width, so a long line is drawn narrower and never past it.
			room: 100,
		});
		expect(pen?.strokes.filter((stroke) => stroke.text === 'A. Writer')).toHaveLength(1);
		// The pen is as the text left it.
		expect([pen?.textBaseline, pen?.textAlign, pen?.fillStyle]).toEqual(['alphabetic', 'left', '#222222']);
		expect([pen?.saves, pen?.restores]).toEqual([1, 1]);
		expect([made[0]?.width, made[0]?.height]).toEqual([360, 560]);
		// Every picture of a cut note carries it at its own foot, the last far under its text.
		tallest = 420;
		expect(await drawer.count(note)).toBe(2);
		await drawer.draw(note, 0, 2);
		await drawer.draw(note, 1, 2);
		const feet = made.slice(1).map((picture) => {
			const line = picture.pen.strokes[picture.pen.strokes.length - 1];
			return [line?.text, line?.x, line?.y, picture.height / 2];
		});
		expect(feet).toEqual([
			['A. Writer', 40, 190, 210],
			['A. Writer', 40, 190, 210],
		]);
	});

	it('draws the marks of a tall picture strip by strip from the picture’s own grid, so two strips agree where they meet', async () => {
		// Fifteen paragraphs: 2240 pixels, one strip of 2048 and one of 192.
		const note = document(paragraphs(15));
		limits = roomFor(140);
		watermark = 'Draft';
		author = 'A. Writer';
		// Upright words of twenty stand in rows a hundred apart, one of them fifty-two pixels under the seam.
		style = { ...DEFAULT_WATERMARK_STYLE, size: 20, rotation: 0 };
		expect(await drawer.count(note)).toBe(1);
		const picture = readPicture(await drawer.draw(note, 0, 1));
		expect([picture.width, picture.height]).toEqual([360, 2240]);
		const pen = given.find((each) => each.reads.length > 0);
		expect(pen?.reads).toHaveLength(2);
		const grid = watermarkGrid(50, style);
		const strips = [
			{ top: 0, tall: 2048 },
			{ top: 2048, tall: 192 },
		];
		const marksOf = (at: number): Drawn[] => (pen?.reads[at]?.strokes ?? []).filter((stroke) => stroke.text === 'Draft');
		for (const [at, strip] of strips.entries()) {
			// Each strip draws the words that could reach it, the strip's own top taken away.
			const tiles = watermarkTiles(grid, 180, strip.top / 2, (strip.top + strip.tall) / 2);
			expect(tiles.length, String(at)).toBeGreaterThan(0);
			expect(marksOf(at).map((mark) => mark.shift), String(at)).toEqual(
				tiles.map((tile) => [Math.round(tile.x * 2) / 2, (Math.round(tile.y * 2) - strip.top) / 2]),
			);
			// Under the text of the strip, as on one canvas.
			const order = (pen?.reads[at]?.strokes ?? []).map((stroke) => stroke.text === 'Draft');
			expect(order.lastIndexOf(true), String(at)).toBeLessThan(order.indexOf(false));
		}
		// A word near the seam is drawn by both, on the same pixel of the picture in each.
		const places = (at: number): string[] =>
			marksOf(at).map((mark) => `${String(mark.shift[0] * 2)},${String(mark.shift[1] * 2 + (strips[at]?.top ?? 0))}`);
		const both = places(0).filter((place) => places(1).includes(place));
		expect(both.length).toBeGreaterThan(0);
		expect(new Set(both.map((place) => place.split(',')[1]))).toEqual(new Set(['2100']));
		// The author's line stands forty pixels over the picture's foot: the last strip draws it there.
		const lines = (at: number): (number | undefined)[][] =>
			(pen?.reads[at]?.strokes ?? [])
				.filter((stroke) => stroke.text === 'A. Writer')
				.map((stroke) => [stroke.x, stroke.y, stroke.room]);
		expect(lines(1)).toEqual([[40, 76, 100]]);
		// A strip it could reach draws it too, from the same place, and one further off would not.
		expect(lines(0).every((line) => line[1] === 1100)).toBe(true);
		// The words keep their ink and their face from strip to strip.
		expect(new Set(marksOf(1).map((mark) => `${mark.font} ${mark.ink} ${String(mark.turn)}`))).toEqual(
			new Set(['400 20px "Test Serif", serif #d9d9d9 0']),
		);
		expect(pen?.saves).toBe(pen?.restores);
	});

	it('shows a document’s pictures before any is written, a stretch at a time on the caller’s canvas', async () => {
		const note = document(paragraphs(3));
		// Kept whole, one picture as tall as the note. Cut, as the files would be.
		const whole = await pictures.preview(note, null);
		expect(whole.pictures).toEqual([{ width: 360, height: 560 }]);
		const cut = await pictures.preview(note, 420);
		expect(cut.pictures).toEqual([
			{ width: 360, height: 420 },
			{ width: 360, height: 420 },
		]);
		// Nothing was made a file, and nothing is until an export draws.
		expect(made).toEqual([]);
		const marks: PageMarks = { watermark: 'Draft', author: 'A. Writer', style, pageNumbers: false };
		// A canvas of nobody's, as the dialog's own tiles are before they are placed.
		const onto = createEl('canvas');
		cut.paint(1, 0, 280, onto, marks);
		// The caller's canvas is made as large as the stretch, and the stretch copied onto it
		// from under the spare rows of the one canvas the preview keeps.
		expect([onto.width, onto.height]).toEqual([360, 280]);
		expect(pens.get(onto)?.copies).toEqual([[0, 8, 360, 280, 0, 0, 360, 280]]);
		const kept = given.find((pen) => pen.strokes.some((stroke) => stroke.text === 'Draft'));
		expect(kept).toBeDefined();
		// The second picture's own text, from its own top, with the marks a file would carry.
		const drawn = drawnOf(kept, 'Draft');
		expect(drawn.marks.map((mark) => mark.shift)).toEqual(
			watermarkTiles(watermarkGrid(50, style), 180, 0, 140).map((tile) => [
				Math.round(tile.x * 2) / 2,
				Math.round(tile.y * 2) / 2,
			]),
		);
		const line = drawn.text[drawn.text.length - 1];
		// The author's line stands at the picture's foot, under the stretch asked for and near enough to be drawn with it.
		expect([line?.text, line?.x, line?.y, line?.room]).toEqual(['A. Writer', 40, 190, 100]);
		expect(drawn.text.slice(0, 2).map((word) => `${word.text}@${String(word.x)},${String(word.y)}`)).toEqual(['一@40,54', '二@50,54']);

		// One picture is planned once for the stretches drawn of it, and again for other marks or another picture.
		const planned = (): number => (kept?.measured ?? []).filter((words) => words === 'Draft').length;
		expect(planned()).toBe(1);
		cut.paint(1, 100, 100, onto, { ...marks, style: { ...style } });
		expect(planned()).toBe(1);
		expect([onto.width, onto.height]).toEqual([360, 100]);
		cut.paint(1, 0, 100, onto, { ...marks, style: { ...style, opacity: 40 } });
		expect(planned()).toBe(2);
		cut.paint(0, 0, 100, onto, { ...marks, style: { ...style, opacity: 40 } });
		expect(planned()).toBe(3);
		cut.paint(0, 0, 100, onto, { ...marks, author: '', style: { ...style, opacity: 40 } });
		expect(planned()).toBe(4);
		cut.paint(0, 0, 100, onto, { ...marks, author: '', pageNumbers: true, style: { ...style, opacity: 40 } });
		expect(planned()).toBe(5);
		// With no watermark there is nothing to measure, and none is drawn.
		const before = drawnOf(kept, 'Draft').marks.length;
		cut.paint(0, 0, 100, onto, { watermark: '', author: '', style, pageNumbers: false });
		expect([planned(), drawnOf(kept, 'Draft').marks.length]).toEqual([5, before]);

		// Numbered, each picture of a cut note says at its foot which of the two it is.
		const said = (pen: FakePen | undefined): Drawn[] =>
			(pen?.strokes ?? []).filter((stroke) => /^\d+\/\d+$/u.test(stroke.text));
		expect(said(kept)).toEqual([]);
		cut.paint(0, 0, 420, onto, { ...marks, pageNumbers: true });
		cut.paint(1, 300, 120, onto, { ...marks, pageNumbers: true });
		// Against the text's right edge, on the author's line, the stretch's own top taken away.
		expect(said(kept).map((number) => [number.text, number.x, number.y, number.align])).toEqual([
			['1/2', 140, 190, 'right'],
			['2/2', 140, 40, 'right'],
		]);
		// A note in one picture says nothing, numbered or not.
		whole.paint(0, 0, 560, onto, { ...marks, pageNumbers: true });
		expect(given.flatMap((pen) => said(pen)).map((number) => number.text)).toEqual(['1/2', '2/2']);

		// A stretch is held to the picture: what is asked past its foot is not drawn, and nothing is for nothing.
		cut.paint(1, 200, 500, onto, marks);
		expect([onto.width, onto.height]).toEqual([360, 220]);
		const copies = pens.get(onto)?.copies.length;
		cut.paint(1, 420, 100, onto, marks);
		cut.paint(1, 0, 0, onto, marks);
		cut.paint(5, 0, 100, onto, marks);
		expect(pens.get(onto)?.copies.length).toBe(copies);
		expect([onto.width, onto.height]).toEqual([360, 220]);

		// Given up, a preview draws nothing more and leaves nothing in the page.
		expect(window.document.querySelectorAll(`.${ROOT}`)).toHaveLength(2);
		cut.release();
		cut.release();
		expect(window.document.querySelectorAll(`.${ROOT}`)).toHaveLength(1);
		cut.paint(1, 0, 100, onto, marks);
		expect(pens.get(onto)?.copies.length).toBe(copies);
		whole.release();
	});

	it('says so, and leaves nothing behind, where the page has no canvas or the canvas makes no file', async () => {
		const note = document([paragraph('雪')]);
		// Counting asks nothing of a canvas.
		canvasWorks = false;
		expect(await drawer.count(note)).toBe(1);
		await expect(drawer.draw(note, 0, 1)).rejects.toThrow('no canvas');
		canvasWorks = true;
		fileWorks = false;
		await expect(drawer.draw(note, 0, 1)).rejects.toThrow('could not be made a file');
		// The canvas's room is given back all the same.
		fileWorks = true;
		await drawer.draw(note, 0, 1);
		expect(made).toHaveLength(2);
	});

	it('refuses a note the page lays out as nothing', async () => {
		vi.spyOn(window.Range.prototype, 'getClientRects').mockImplementation(
			() => [] as unknown as DOMRectList,
		);
		await expect(drawer.count(document([paragraph('雪')]))).rejects.toThrow('could not be laid out');
	});
});
