/**
 * What an export adds to a dressed file besides the author's own text: a
 * watermark, the same few words laid across every picture and across the
 * text of every page of a PDF, and a line at the foot of each that says
 * whose the text is.
 *
 * Both are one line of words, and both stand the same way on a picture and
 * on a printed page, so what the two share is kept here: how long a mark
 * may be, how a watermark's words are set, its ink, and the grid it is
 * laid on. A canvas can be asked how wide the words stand and a sheet that
 * is yet to print can not, so the grid is reckoned from a length, and
 * whoever draws says what the length is: measured for a picture, and
 * judged from the words for a page.
 *
 * Kept free of Obsidian types and of the DOM.
 */

import { isDrawnApart } from './export-image';
import type { ExportFormat } from './export-prose';

/** The longest a mark may be, in characters. */
export const EXPORT_MARK_MAX = 80;

/** How a watermark's words are set. */
export interface WatermarkStyle {
	/** The size of the words, in the pixels the text's own size is told in. */
	size: number;
	/** Their colour, as `#rrggbb`. */
	color: string;
	/** How strongly they stand on the ground, in the hundred. */
	opacity: number;
	/** How far they lean, in degrees: up to the right, or down to it below nought. */
	rotation: number;
	/** How close one stands to the next, from the sparsest to the closest. */
	density: number;
}

/** The measures of a watermark that are numbers. */
export type WatermarkMeasure = 'size' | 'opacity' | 'rotation' | 'density';

/**
 * What each measure may be, the step a slider moves it by, and what it is
 * where nothing sound was kept. Every measure is a whole number. The
 * opacity moves by ones, as every opacity the author sets does, so it is
 * set without steps to be seen.
 */
export const WATERMARK_LIMITS: Readonly<
	Record<WatermarkMeasure, { min: number; max: number; step: number; fallback: number }>
> = {
	size: { min: 8, max: 96, step: 1, fallback: 16 },
	opacity: { min: 5, max: 100, step: 1, fallback: 15 },
	rotation: { min: -90, max: 90, step: 5, fallback: 30 },
	density: { min: 1, max: 15, step: 1, fallback: 5 },
};

/** The colour a watermark has where none was chosen. */
export const WATERMARK_COLOR = '#000000';

/** A watermark as it is set where the author has chosen nothing. */
export const DEFAULT_WATERMARK_STYLE: WatermarkStyle = {
	size: WATERMARK_LIMITS.size.fallback,
	color: WATERMARK_COLOR,
	opacity: WATERMARK_LIMITS.opacity.fallback,
	rotation: WATERMARK_LIMITS.rotation.fallback,
	density: WATERMARK_LIMITS.density.fallback,
};

/** Whether a value is one a measure may have: a whole number inside its limits. */
export function isWatermarkMeasure(measure: WatermarkMeasure, value: unknown): value is number {
	const { min, max } = WATERMARK_LIMITS[measure];
	return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

/** A measure as it is kept: the nearest whole number inside its limits, or its fallback for anything that is no number. */
export function watermarkMeasure(measure: WatermarkMeasure, value: unknown): number {
	const { min, max, fallback } = WATERMARK_LIMITS[measure];
	if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
	return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * A measure in words, with the unit it is told in: pixels, parts in the
 * hundred, degrees, or a bare step of the scale. The units are written
 * the same in every language a project may have.
 */
export function watermarkMeasureText(measure: WatermarkMeasure, value: number): string {
	const number = String(value);
	if (measure === 'size') return `${number} px`;
	if (measure === 'opacity') return `${number}%`;
	if (measure === 'rotation') return `${number}°`;
	return number;
}

/** Whether a value is a colour as it is kept: `#` and six hexadecimal digits. */
export function isWatermarkColor(value: unknown): value is string {
	return typeof value === 'string' && /^#[0-9a-f]{6}$/iu.test(value);
}

/** A colour as it is kept, in small letters, or the colour of a watermark nobody coloured. */
export function watermarkColor(value: unknown): string {
	return isWatermarkColor(value) ? value.toLowerCase() : WATERMARK_COLOR;
}

/**
 * Every value a measure may take, least first: the stops the handle of its
 * slider moves between.
 */
export function watermarkStops(measure: WatermarkMeasure): number[] {
	const { min, max, step } = WATERMARK_LIMITS[measure];
	const stops: number[] = [];
	for (let stop = min; stop <= max; stop += step) stops.push(stop);
	return stops;
}

/** A watermark's setting made sound, measure by measure. Anything that is none is the default. */
export function watermarkStyle(value: unknown): WatermarkStyle {
	const raw: Partial<Record<keyof WatermarkStyle, unknown>> =
		typeof value === 'object' && value !== null ? value : {};
	return {
		size: watermarkMeasure('size', raw.size),
		color: watermarkColor(raw.color),
		opacity: watermarkMeasure('opacity', raw.opacity),
		rotation: watermarkMeasure('rotation', raw.rotation),
		density: watermarkMeasure('density', raw.density),
	};
}

/** Whether two settings of a watermark draw the same. */
export function sameWatermarkStyle(one: WatermarkStyle, other: WatermarkStyle): boolean {
	return (
		one.size === other.size &&
		one.color === other.color &&
		one.opacity === other.opacity &&
		one.rotation === other.rotation &&
		one.density === other.density
	);
}

/**
 * The ink a watermark is drawn in: its colour as strong as its opacity
 * says, on the white ground a dressed file has. The two are mixed here and
 * the words drawn solid, so a file holds nothing see-through, two words
 * that cross are no darker where they do, and a printer has nothing to
 * flatten.
 */
export function watermarkInk(style: WatermarkStyle): string {
	const color = watermarkColor(style.color);
	const share = Math.min(100, Math.max(0, style.opacity)) / 100;
	const channel = (at: number): string => {
		const own = Number.parseInt(color.slice(at, at + 2), 16);
		return Math.round(255 + (own - 255) * share)
			.toString(16)
			.padStart(2, '0');
	};
	return `#${channel(1)}${channel(3)}${channel(5)}`;
}

/** The marks an export adds. Either is the empty string where there is none. */
export interface ExportMarks {
	/** Words laid across every picture and every page, again and again. */
	watermark: string;
	/** A line at the foot of every picture and every page. */
	author: string;
	/** How the watermark's words are set. */
	style: WatermarkStyle;
}

/** An export with nothing added. */
export const NO_EXPORT_MARKS: ExportMarks = {
	watermark: '',
	author: '',
	style: DEFAULT_WATERMARK_STYLE,
};

/**
 * What stands between a page's number and the count of the pages, in a
 * PDF's foot and in a picture's alike.
 */
export const PAGE_NUMBER_BAR = '/';

/** Which of several a page or a picture is, as its foot says it: 3/12. */
export function pageNumberText(number: number, count: number): string {
	return `${String(number)}${PAGE_NUMBER_BAR}${String(count)}`;
}

/**
 * What the pages of a PDF carry, and the pictures a note is cut into: the
 * marks, and whether each says at its foot which it is and of how many. A
 * note that is one picture has nothing to number.
 */
export interface PageMarks extends ExportMarks {
	/** Whether the foot of every page, or of every picture of several, says which it is. */
	pageNumbers: boolean;
}

/**
 * Whether a format's files carry the marks: the two that are read as they
 * are drawn. Plain text has nowhere to put them, and a Word file is its
 * reader's to dress.
 */
export function isMarkedExportFormat(format: ExportFormat): boolean {
	return format === 'pdf' || format === 'png';
}

/**
 * A mark as it is kept: one line, every run of spaces, breaks and marks of
 * no shape made one space, nothing before its first word or after its
 * last, and no longer than a mark may be. Anything that is not text is no
 * mark.
 */
export function exportMarkText(value: unknown): string {
	if (typeof value !== 'string') return '';
	const line = value.replace(/[\s\p{Cc}]+/gu, ' ').trim();
	return Array.from(line).slice(0, EXPORT_MARK_MAX).join('').trimEnd();
}

/** The ink of the author's line, on the white ground a dressed file has. */
export const AUTHOR_INK = '#888888';

/** How large the author's line is set, as a share of the text's own size. */
export const AUTHOR_SIZE = 0.8;

/**
 * The clear room between one of a watermark's words and the next, across
 * and down, in ems of the watermark, at the middle of the scale of density.
 */
const WATERMARK_ROOM_X = 6;
const WATERMARK_ROOM_Y = 4;

/**
 * How much of that room a density leaves. Each step along the scale takes
 * the same share of the room away, so the steps read alike from one end to
 * the other: four times the room at the sparsest, and a thirty-second of
 * it at the closest, where one word all but touches the next.
 */
function roomShare(density: number): number {
	return 2 ** ((WATERMARK_LIMITS.density.fallback - density) / 2);
}

/**
 * About how wide a line of words stands, in ems, for whoever cannot ask a
 * canvas. A character of Chinese, Japanese or Korean is an em, a space a
 * third of one, a capital letter near three quarters and any other a
 * little over half. It leans to the wide side, so words judged by it are
 * given room enough.
 */
export function markWidth(text: string): number {
	let ems = 0;
	for (const char of text) {
		ems += isDrawnApart(char)
			? 1
			: /\s/u.test(char)
				? 0.3
				: /\p{Lu}/u.test(char)
					? 0.72
					: 0.56;
	}
	return ems;
}

/** What words so long take across and down once they lean. Leaning either way takes the same. */
function leaningBox(length: number, style: WatermarkStyle): { wide: number; tall: number } {
	const lean = (Math.abs(style.rotation) * Math.PI) / 180;
	const long = Math.max(length, style.size);
	return {
		wide: long * Math.cos(lean) + style.size * Math.sin(lean),
		tall: long * Math.sin(lean) + style.size * Math.cos(lean),
	};
}

/** The grid a watermark is laid on, in the unit its length and its size were given in. */
export interface WatermarkGrid {
	/** From the middle of one of its words to the middle of the next, across and down. */
	stepX: number;
	stepY: number;
	/** How far from its middle a word's ink may stand, across and down. */
	reachX: number;
	reachY: number;
}

/**
 * The grid for words so long, set as the style says. The words lean, so
 * what they take across and down is the leaning box around them, and the
 * steps keep the room between one box and the next that the density
 * leaves.
 */
export function watermarkGrid(length: number, style: WatermarkStyle): WatermarkGrid {
	const { wide, tall } = leaningBox(length, style);
	const share = roomShare(style.density);
	return {
		stepX: Math.max(1, Math.round(wide + WATERMARK_ROOM_X * share * style.size)),
		stepY: Math.max(1, Math.round(tall + WATERMARK_ROOM_Y * share * style.size)),
		reachX: Math.ceil(wide / 2 + style.size),
		reachY: Math.ceil(tall / 2 + style.size),
	};
}

/** Where one of a watermark's words stands: its middle. */
export interface WatermarkTile {
	x: number;
	y: number;
}

/**
 * The words of a watermark that could show in a stretch of a sheet so
 * wide, from one height to another. The rows stand at fixed heights of the
 * sheet, the first half a step down, and every other row stands half a
 * step along, so a word falls between the two above it. The columns are
 * counted out from the middle of the sheet. A stretch is answered from the
 * sheet's own grid, so two stretches of one sheet lay the same words in
 * the same places where they meet.
 */
export function watermarkTiles(
	grid: WatermarkGrid,
	width: number,
	top: number,
	bottom: number,
): WatermarkTile[] {
	const { stepX, stepY, reachX, reachY } = grid;
	const tiles: WatermarkTile[] = [];
	const first = Math.ceil((top - reachY - stepY / 2) / stepY);
	const last = Math.floor((bottom + reachY - stepY / 2) / stepY);
	for (let row = first; row <= last; row += 1) {
		const y = stepY / 2 + row * stepY;
		const middle = width / 2 + (Math.abs(row % 2) === 1 ? stepX / 2 : 0);
		const from = Math.ceil((-reachX - middle) / stepX);
		const to = Math.floor((width + reachX - middle) / stepX);
		for (let column = from; column <= to; column += 1) {
			tiles.push({ x: middle + column * stepX, y });
		}
	}
	return tiles;
}

/**
 * The words of a watermark on one page's text area, where nothing can be
 * drawn past the area's edge. A word cut at the edge of a picture reads as
 * a watermark does, and one cut at the edge of the text, in the middle of
 * the paper, reads as a fault. So only whole words are laid: as many
 * across and down as the area holds with the density's room between them,
 * spread evenly, and every other row a word fewer and half a step along.
 * An area too small for two words across has one in the middle of every
 * row.
 */
export function watermarkPageTiles(
	length: number,
	style: WatermarkStyle,
	width: number,
	height: number,
): WatermarkTile[] {
	if (!(width > 0) || !(height > 0) || !(style.size > 0)) return [];
	const { wide, tall } = leaningBox(length, style);
	const share = roomShare(style.density);
	const roomX = WATERMARK_ROOM_X * share * style.size;
	const roomY = WATERMARK_ROOM_Y * share * style.size;
	const columns = Math.max(1, Math.floor((width + roomX) / (wide + roomX)));
	const rows = Math.max(1, Math.floor((height + roomY) / (tall + roomY)));
	const stepX = width / columns;
	const stepY = height / rows;
	const tiles: WatermarkTile[] = [];
	for (let row = 0; row < rows; row += 1) {
		const y = stepY / 2 + row * stepY;
		const between = row % 2 === 1 && columns > 1;
		const count = between ? columns - 1 : columns;
		for (let column = 0; column < count; column += 1) {
			tiles.push({ x: (between ? stepX : stepX / 2) + column * stepX, y });
		}
	}
	return tiles;
}
