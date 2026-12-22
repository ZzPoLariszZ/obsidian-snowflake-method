/**
 * An image export's pure parts: how large a canvas and a picture's file may
 * be on each kind of device, where a note too tall for one picture is cut,
 * what its files are called, and how a line of text is taken apart for a
 * canvas to draw.
 *
 * A picture is drawn by hand. The note is laid out in the page, out of
 * sight, and asked where each of its words fell, and the words are then
 * drawn on a canvas at those places. So the page's own engine breaks the
 * lines, spaces a justified one and chooses the fonts, on a desktop and on
 * a phone alike, and nothing here measures a letter.
 *
 * Kept free of Obsidian types and of the DOM.
 */

import type { WatermarkStyle } from './export-marks';

/** How many canvas pixels one CSS pixel is drawn across, so a picture stays sharp on a dense screen. */
export const IMAGE_SCALE = 2;

/** A picture's ground and its ink: the page in a light theme, whatever theme the app wears. */
export const IMAGE_GROUND = '#ffffff';
export const IMAGE_INK = '#222222';

/** The clear border around the text, in ems of the text's own size. */
export const IMAGE_MARGIN_EM = 2.5;

/** How large one canvas may be: its longer side, and its whole area, both in canvas pixels. */
export interface ImageLimits {
	side: number;
	area: number;
}

/**
 * What a canvas can hold and be made a file from. A desktop's is bounded
 * by time and memory more than by the engine. A phone's engine refuses a
 * canvas past some sixteen million pixels, and answers with an empty one
 * rather than an error, so the limit stays under it.
 */
export const IMAGE_LIMITS: Readonly<Record<'desktop' | 'mobile', ImageLimits>> = {
	desktop: { side: 16_000, area: 64_000_000 },
	mobile: { side: 8_000, area: 16_000_000 },
};

/**
 * What one picture's file may hold where it is written a strip at a time
 * and no canvas has to hold it whole. A Mac's own programs open a picture
 * of two hundred thousand pixels a side and none of one pixel more, though
 * the file is sound, so a picture stops there. Its area is held to what
 * was seen to open, with room to spare.
 *
 * A phone's stops much sooner. The file is held whole in the page's memory
 * and then again as text on its way to the device's store, and a page that
 * asks for too much there is closed without a word.
 */
export const IMAGE_FILE_LIMITS: Readonly<Record<'desktop' | 'mobile', ImageLimits>> = {
	desktop: { side: 200_000, area: 500_000_000 },
	mobile: { side: 200_000, area: 128_000_000 },
};

/** How tall a strip of such a picture is drawn, in canvas pixels. */
export const IMAGE_STRIP = 2048;

/**
 * How many rows of canvas are kept spare above a strip and below it, drawn
 * on and never read. A canvas softens a letter's edge a shade differently
 * in its own last row, where the letter runs off it, so no row that is
 * read is one of those.
 */
export const IMAGE_STRIP_GUARD = 8;

/**
 * How far from its baseline a letter's ink may stand, in ems of its size.
 * A strip draws every word whose baseline lies no farther than this from
 * it, so a letter a strip's edge runs through is drawn in both, each with
 * its own part.
 */
export const IMAGE_REACH_EM = 4;

/** Whether a canvas so wide and so tall, in canvas pixels, is one a device's can be. */
export function imageFits(limits: ImageLimits, width: number, height: number): boolean {
	return width <= limits.side && height <= limits.side && width * height <= limits.area;
}

/** The border around the text, in CSS pixels, for text of a size. */
export function imageMargin(fontSize: number): number {
	return Math.round(fontSize * IMAGE_MARGIN_EM);
}

/**
 * How tall every picture may be asked to be, in the picture's own pixels:
 * no shorter than holds a few lines of any text, and no taller than a
 * desktop's canvas. Where no height is asked a picture is as tall as its
 * note's text, which is how an export starts.
 */
export const IMAGE_HEIGHT = { min: 1000, max: 16_000 } as const;

/** Whether a value is a height every picture may be asked to be. */
export function isImageHeight(value: unknown): value is number {
	return (
		typeof value === 'number' &&
		Number.isInteger(value) &&
		value >= IMAGE_HEIGHT.min &&
		value <= IMAGE_HEIGHT.max
	);
}

/**
 * A height as it is kept: a number brought to the whole pixel and into the
 * range, and null, which asks for none, for anything that is no number.
 */
export function keptImageHeight(value: unknown): number | null {
	if (typeof value !== 'number' || !Number.isFinite(value)) return null;
	return Math.min(IMAGE_HEIGHT.max, Math.max(IMAGE_HEIGHT.min, Math.round(value)));
}

/**
 * A height as it is typed into a box that may be left empty: null for the
 * empty box, which asks for none, the number for one a picture may have,
 * and undefined for anything else, which is to be put right.
 */
export function typedImageHeight(typed: string): number | null | undefined {
	const text = typed.trim();
	if (text.length === 0) return null;
	// Digits alone: a box of numbers also lets a sign, a point and an exponent be typed.
	if (!/^\d+$/.test(text)) return undefined;
	const height = Number(text);
	return isImageHeight(height) ? height : undefined;
}

/**
 * How many rows of a picture one tile shows where a picture is looked at
 * before it is written. A picture may be far taller than can be held as
 * pixels, so it is shown as tiles, and only those in view are drawn.
 */
export const IMAGE_PREVIEW_TILE = 1024;

/**
 * The tiles of a picture so tall that show any of the rows from one to
 * another: the first and the last, counted from none, or null where the
 * rows are none of the picture's.
 */
export function previewTileSpan(
	height: number,
	tile: number,
	from: number,
	to: number,
): { first: number; last: number } | null {
	if (!(height > 0) || !(tile > 0) || !(to > from)) return null;
	const top = Math.max(0, from);
	const bottom = Math.min(height, to);
	if (bottom <= top) return null;
	const tiles = Math.ceil(height / tile);
	return {
		first: Math.min(tiles - 1, Math.floor(top / tile)),
		last: Math.min(tiles - 1, Math.ceil(bottom / tile) - 1),
	};
}

/**
 * How a document's pictures are made, besides the look: whether a long
 * note is cut, and what is drawn on each picture with its text.
 */
export interface ImageDress {
	/**
	 * How tall every picture is, in its own pixels: a note too long for
	 * one such picture is cut into several, and a picture its text does
	 * not fill is left empty under it. Null keeps a note in one picture as
	 * tall as its text.
	 */
	height: number | null;
	/** Words laid across each picture again and again, or the empty string for none. */
	watermark: string;
	/** A line at the foot of each picture, at its left, or the empty string for none. */
	author: string;
	/** How the watermark's words are set. */
	style: WatermarkStyle;
	/**
	 * Whether each picture of a note cut into several says at its foot, at
	 * the right, which it is and of how many. A note in one picture has
	 * nothing to number, held to a height or not.
	 */
	pageNumbers: boolean;
}

/**
 * How tall one picture so wide may be, in its own pixels: what the limits
 * leave of it, and no more than the height asked for where one is. It is
 * the very height every picture has where one is asked for.
 */
export function imageHeight(limits: ImageLimits, width: number, tallest: number | null = null): number {
	const pixelWidth = Math.max(1, Math.round(width * IMAGE_SCALE));
	const held = Math.min(limits.side, Math.floor(limits.area / pixelWidth));
	return tallest === null ? held : Math.min(held, Math.max(1, Math.floor(tallest)));
}

/**
 * How tall the text of one picture may stand, in CSS pixels: what the
 * limits leave of a picture that wide, and no more than the height asked
 * for where one is, less the border above and below.
 */
export function imageRoom(
	limits: ImageLimits,
	width: number,
	margin: number,
	tallest: number | null = null,
): number {
	const pixelHeight = imageHeight(limits, width, tallest);
	return Math.floor(pixelHeight / IMAGE_SCALE) - 2 * margin;
}

/** A stretch of the column from one height to another. */
export interface ImageBand {
	top: number;
	bottom: number;
}

/** A rectangle the page answers for a piece of text. */
export interface ImageBox extends ImageBand {
	left: number;
	right: number;
}

/** Whether two stretches stand on one line: each covers the middle of the other, or nearly. */
export function onOneLine(a: ImageBand, b: ImageBand): boolean {
	const shared = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
	return shared > Math.min(a.bottom - a.top, b.bottom - b.top) / 2;
}

/**
 * The lines of one block, from the rectangles of its text: each line as
 * tall as the block sets a line, about the middle of what stands on it.
 * The page answers for the letters and not for the line, and one engine's
 * rectangle is as tall as the letters where another's is as tall as the
 * line, so the line is counted out from the middle, which both agree on.
 */
export function lineBands(boxes: readonly ImageBand[], lineHeight: number): ImageBand[] {
	const sorted = [...boxes].sort((a, b) => a.top + a.bottom - (b.top + b.bottom));
	const lines: ImageBand[] = [];
	for (const box of sorted) {
		const last = lines[lines.length - 1];
		const middle = (box.top + box.bottom) / 2;
		if (last !== undefined && middle - (last.top + last.bottom) / 2 < lineHeight / 2) {
			last.top = Math.min(last.top, box.top);
			last.bottom = Math.max(last.bottom, box.bottom);
		} else {
			lines.push({ top: box.top, bottom: box.bottom });
		}
	}
	return lines.map((line) => {
		const middle = (line.top + line.bottom) / 2;
		return { top: middle - lineHeight / 2, bottom: middle + lineHeight / 2 };
	});
}

/** One block as it was laid out: its lines, top to bottom. */
export interface ImageBlock {
	heading: boolean;
	lines: ImageBand[];
}

/**
 * One line of the column, and what a cut above it would be: between two
 * blocks, between two lines of a paragraph, or one that is never made.
 */
export interface ImageRow extends ImageBand {
	cut: 'block' | 'line' | 'never';
}

/**
 * The column's lines in one list. A cut is never made inside a heading or
 * between a heading and what it heads, and never leaves a paragraph one
 * line on either side.
 */
export function imageRows(blocks: readonly ImageBlock[]): ImageRow[] {
	const rows: ImageRow[] = [];
	let headed = false;
	for (const block of blocks) {
		const count = block.lines.length;
		block.lines.forEach((line, at) => {
			let cut: ImageRow['cut'] = 'line';
			if (at === 0) cut = rows.length === 0 || headed ? 'never' : 'block';
			else if (block.heading || at === 1 || at === count - 1) cut = 'never';
			rows.push({ top: line.top, bottom: line.bottom, cut });
		});
		if (count > 0) headed = block.heading;
	}
	return rows;
}

/**
 * Where a column is cut into pictures no taller than the room: the place
 * in the list of the first line of each picture.
 *
 * A picture is filled as far as it goes and cut between two blocks, at the
 * last such place in its lower half. Where there is none, which is a
 * paragraph taller than half a picture, it is cut at the last place a cut
 * may be made at all, and a line taller than the room stands alone.
 *
 * Pictures that are all one height are `filled` instead, as the pages of
 * a book are: each is cut at the last place a cut may be made at all,
 * between two blocks or two lines alike, so none is left half empty but
 * the last.
 */
export function cutImageRows(rows: readonly ImageRow[], room: number, filled = false): number[] {
	const starts: number[] = [];
	let from = 0;
	while (from < rows.length) {
		starts.push(from);
		const top = rows[from]?.top ?? 0;
		let end = from;
		while (end < rows.length && (rows[end]?.bottom ?? 0) - top <= room) end += 1;
		if (end >= rows.length) break;
		end = Math.max(end, from + 1);
		let between: number | null = null;
		let anywhere: number | null = null;
		for (let at = end; at > from; at -= 1) {
			const row = rows[at];
			if (row === undefined || row.cut === 'never') continue;
			anywhere ??= at;
			if (filled) break;
			if (row.cut === 'block' && row.top - top >= room / 2) {
				between = at;
				break;
			}
		}
		from = between ?? anywhere ?? end;
	}
	return starts;
}

/**
 * The stretch of the column one picture shows, widened to whole pixels of
 * the canvas. A baseline is drawn on a whole pixel, so a picture that
 * began a part of a pixel off would round some of its lines the other way
 * and set them a pixel nearer or farther apart than the page does.
 */
export function pictureSpan(top: number, bottom: number): ImageBand {
	return {
		top: Math.floor(top * IMAGE_SCALE) / IMAGE_SCALE,
		bottom: Math.ceil(bottom * IMAGE_SCALE) / IMAGE_SCALE,
	};
}

/**
 * The names a note's pictures go by: its own for one, and its own with a
 * number for several, the numbers as wide as the last so a file manager
 * lists them in order.
 */
export function imagePieceNames(name: string, count: number): string[] {
	if (count <= 1) return [name];
	const width = String(count).length;
	return Array.from(
		{ length: count },
		(_, index) => `${name} - ${String(index + 1).padStart(width, '0')}`,
	);
}

/** The widths a count of pictures is written in. Four digits is past what any note is cut into. */
const PIECE_WIDTHS = [1, 2, 3, 4] as const;

/**
 * Every name the first of a note's pictures could go by, however many the
 * note was cut into: the note's own, and its own with the first number at
 * each width a count is written in. Where none of them stands, no picture
 * of that name was made.
 */
export function imageFirstNames(name: string): string[] {
	return [name, ...PIECE_WIDTHS.map((width) => `${name} - ${'1'.padStart(width, '0')}`)];
}

/**
 * The names an earlier export left a note's pictures under, as far as
 * `stands` says a picture stands under one: the note's own, where the note
 * was one picture, and at each width a count is written in the numbered
 * names from the first for as long as one follows another. An export that
 * cuts the note into fewer pictures, or into more than the next width
 * holds, or into one, writes over some of them or none, and the rest would
 * read as part of what it writes.
 *
 * A run ends at the first number nothing stands under, so a picture named
 * much the same way by someone else, with no run leading up to it, is not
 * taken for one of them.
 */
export function imageNamesLeft(name: string, stands: (piece: string) => boolean): string[] {
	const left = stands(name) ? [name] : [];
	for (const width of PIECE_WIDTHS) {
		const most = 10 ** width - 1;
		for (let number = 1; number <= most; number += 1) {
			const piece = `${name} - ${String(number).padStart(width, '0')}`;
			if (!stands(piece)) break;
			left.push(piece);
		}
	}
	return left;
}

/** Nothing to draw: a space, a tab, a break, the wide space of Chinese and Japanese. */
const SPACE = /^\s/u;

/**
 * What is drawn a character at a time. Chinese, Japanese and Korean are
 * set so, with room a justified line may open between any two, and so are
 * their marks and the full-width forms. The quotation marks, dashes and
 * ellipses stand with them, because a font of those scripts sets them as
 * wide as a character and the page may then draw two of them closer
 * together than each alone.
 */
const APART =
	/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}\u00B7\u2014\u2015\u2018-\u201F\u2025\u2026\u2E3A\u2E3B\u3000-\u30FF\u3200-\u33FF\uFE10-\uFE19\uFE30-\uFE6B\uFF00-\uFFEF]/u;

/** Punctuation, of any script. */
const PUNCTUATION = /^\p{P}/u;

/**
 * The marks that open: a bracket or a quotation mark whose ink stands in
 * the right half of its square, with the left half blank.
 */
const OPENING =
	/^[\u2018\u201C\u3008\u300A\u300C\u300E\u3010\u3014\u3016\u3018\u301A\u301D\uFF08\uFF3B\uFF5B\uFF5F]/u;

/** A stretch of text one call draws, by its place in the text: the end is past its last character. */
export interface DrawUnit {
	start: number;
	end: number;
}

/**
 * What joins the letter before it, for an engine that cannot say where a
 * character ends: an accent or a variation selector, the joiner between
 * the parts of an emoji, a skin tone.
 */
const JOINER = /^[\u200D\p{M}\u{1F3FB}-\u{1F3FF}]/u;

interface GraphemeSegmenter {
	segment(text: string): Iterable<{ segment: string; index: number }>;
}

type GraphemeSegmenterCtor = new (
	locale?: string,
	options?: { granularity?: string },
) => GraphemeSegmenter;

/** The engine's own reader of characters, made once, or null where the engine has none. */
let segmenter: GraphemeSegmenter | null | undefined;

function graphemeSegmenter(): GraphemeSegmenter | null {
	if (segmenter !== undefined) return segmenter;
	const intl = Intl as { Segmenter?: unknown };
	segmenter =
		typeof intl.Segmenter === 'function'
			? new (intl.Segmenter as GraphemeSegmenterCtor)(undefined, { granularity: 'grapheme' })
			: null;
	return segmenter;
}

/**
 * A text in the smallest pieces a reader takes for one character each, by
 * their places in it: a letter with its accents, the syllable three
 * Korean letters make, a whole emoji.
 */
export function graphemeSpans(text: string): DrawUnit[] {
	const spans: DrawUnit[] = [];
	const reader = graphemeSegmenter();
	if (reader !== null) {
		for (const piece of reader.segment(text)) {
			spans.push({ start: piece.index, end: piece.index + piece.segment.length });
		}
		return spans;
	}
	// An engine with no segmenter: a character at a time, each with what joins it.
	let at = 0;
	let joined = false;
	for (const character of text) {
		const last = spans[spans.length - 1];
		if (last !== undefined && (joined || JOINER.test(character))) last.end = at + character.length;
		else spans.push({ start: at, end: at + character.length });
		// What follows a joiner is the other part of what stands before it.
		joined = character === '\u200D';
		at += character.length;
	}
	return spans;
}

/**
 * A text taken apart into what is drawn at one place each.
 *
 * A word of an alphabet is drawn whole, so its letters keep the spacing
 * and the joins their font gives them, and the page says where it stands,
 * which is where a justified line's wider spaces show. A character of
 * Chinese, Japanese or Korean is drawn alone, and so is each of the marks
 * set with them. Spaces are not drawn at all.
 */
export function drawUnits(text: string): DrawUnit[] {
	const units: DrawUnit[] = [];
	let word: DrawUnit | null = null;
	for (const span of graphemeSpans(text)) {
		const piece = text.slice(span.start, span.end);
		if (SPACE.test(piece)) {
			word = null;
		} else if (APART.test(piece)) {
			word = null;
			units.push({ start: span.start, end: span.end });
		} else if (word !== null) {
			word.end = span.end;
		} else {
			word = { start: span.start, end: span.end };
			units.push(word);
		}
	}
	return units;
}

/** Whether a unit is one of the characters drawn alone. */
export function isDrawnApart(text: string): boolean {
	return APART.test(text);
}

/** Whether a mark is one that opens, with its ink in the second half of its square. */
export function isOpeningMark(mark: string): boolean {
	return OPENING.test(mark);
}

/** Whether a character is punctuation: what the page may set in half its square beside another mark. */
export function isPunctuation(piece: string): boolean {
	return PUNCTUATION.test(piece);
}

/**
 * How far back a mark that opens is drawn from where the page says it
 * stands, given how wide it stands there with nothing stretched and how
 * wide a canvas draws it alone.
 *
 * Where two marks meet, the page sets one of them in half its square: it
 * keeps the half with the ink and drops the blank one. A canvas draws a
 * mark alone in its whole square, so a mark that opens, whose blank half
 * is the first, would be drawn half a square too far along. It is drawn
 * that much back. A mark that closes has its ink first and needs nothing.
 */
export function trimmedShift(stands: number, alone: number): number {
	return stands < alone * 0.75 ? alone / 2 : 0;
}

/**
 * Under this much, in pixels, a box is as wide as what stands in it. The
 * page keeps a place to a sixty-fourth of a pixel, so two readings of one
 * width differ by a little.
 */
export const STRETCH_SLACK = 0.1;

/**
 * What stands on a line right before a character: nothing, where it
 * begins the line; a gap, where a space parts them; something the line's
 * spare room was shared with; or something plain, which took none of it.
 */
export type StandsBefore = 'nothing' | 'gap' | 'stretched' | 'plain';

/**
 * How far into its box the page draws a character of a justified line,
 * given how much wider than the character the box stands.
 *
 * A justified line's spare room is shared out in equal parts: one at each
 * space, one after each character of Chinese or Japanese and each mark set
 * with them, and one more before such a character where what stands right
 * against it took none, as a letter, a figure, a quotation mark and the
 * box that indents a paragraph take none. A part after a character widens
 * its box and leaves the character where it was. A part before it moves
 * the character along, and the page still answers with the whole box. So
 * the part is told from the box: half of what it is wider by where a part
 * follows the character too, and all of it at a line's end, where none
 * does.
 */
export function stretchBefore(stretch: number, before: StandsBefore, last: boolean): number {
	if (before !== 'plain' || stretch <= STRETCH_SLACK) return 0;
	return last ? stretch : stretch / 2;
}

/**
 * Of the rectangles the page answers for one character, the character's
 * own, and the hyphens the page added beside it. Where a word is broken
 * over two lines with a hyphen, the page answers for the hyphen with the
 * character on either side of the break: after the one before it, on the
 * same line, and before the one after it, on the line above. So the
 * character's own is the first on the lowest line.
 */
export function ownBox(boxes: readonly ImageBox[]): { own: ImageBox; added: ImageBox[] } | null {
	let own: ImageBox | null = null;
	for (const box of boxes) {
		if (own === null) own = box;
		else if (onOneLine(box, own)) own = box.left < own.left ? box : own;
		else if (box.top > own.top) own = box;
	}
	if (own === null) return null;
	return { own, added: boxes.filter((box) => box !== own) };
}
