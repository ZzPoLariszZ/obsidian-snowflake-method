import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	IMAGE_FILE_LIMITS,
	IMAGE_LIMITS,
	IMAGE_PREVIEW_TILE,
	IMAGE_SCALE,
	IMAGE_HEIGHT,
	cutImageRows,
	drawUnits,
	graphemeSpans,
	imageFirstNames,
	imageHeight,
	imageMargin,
	imageNamesLeft,
	imagePieceNames,
	imageRoom,
	imageRows,
	isDrawnApart,
	isImageHeight,
	keptImageHeight,
	typedImageHeight,
	isOpeningMark,
	isPunctuation,
	lineBands,
	onOneLine,
	ownBox,
	pictureSpan,
	previewTileSpan,
	stretchBefore,
	trimmedShift,
	type ImageBlock,
	type ImageRow,
} from '../../src/domain';

/** A text as the pieces `drawUnits` draws it in. */
const drawn = (text: string): string[] =>
	drawUnits(text).map((unit) => text.slice(unit.start, unit.end));

/** Lines of one height, one under another from a top. */
const lines = (top: number, count: number, height = 24): { top: number; bottom: number }[] =>
	Array.from({ length: count }, (_, at) => ({
		top: top + at * height,
		bottom: top + (at + 1) * height,
	}));

describe('how large a picture may be', () => {
	it('keeps a border of two and a half ems, to the whole pixel', () => {
		expect(imageMargin(16)).toBe(40);
		expect(imageMargin(18)).toBe(45);
		expect(imageMargin(17)).toBe(43);
	});

	it('gives a desktop a picture sixteen thousand pixels tall, and a phone half of that', () => {
		expect(IMAGE_SCALE).toBe(2);
		// 780 CSS pixels wide is 1,560 on the canvas, so the side is what binds.
		expect(imageRoom(IMAGE_LIMITS.desktop, 780, 40)).toBe(8000 - 80);
		expect(imageRoom(IMAGE_LIMITS.mobile, 780, 40)).toBe(4000 - 80);
	});

	it('stays under the area a canvas can hold where the picture is wide', () => {
		// 2,400 CSS pixels wide is 4,800 on the canvas: 16,000,000 / 4,800 = 3,333 rows.
		expect(imageRoom(IMAGE_LIMITS.mobile, 2400, 40)).toBe(Math.floor(3333 / 2) - 80);
		expect(imageRoom(IMAGE_LIMITS.desktop, 2400, 40)).toBe(Math.floor(13333 / 2) - 80);
		const room = imageRoom(IMAGE_LIMITS.mobile, 2400, 40);
		expect((room + 80) * IMAGE_SCALE * 2400 * IMAGE_SCALE).toBeLessThanOrEqual(16_000_000);
	});

	it('holds a picture to the height asked for, in its own pixels, where a canvas holds more', () => {
		// 3,000 pixels of picture are 1,500 of the page, less the border above and below.
		expect(imageRoom(IMAGE_LIMITS.desktop, 780, 40, 3000)).toBe(1500 - 80);
		expect(imageRoom(IMAGE_LIMITS.mobile, 780, 40, 3000)).toBe(1500 - 80);
		// An odd height is counted down to the whole pixel of the page.
		expect(imageRoom(IMAGE_LIMITS.desktop, 780, 40, 3001)).toBe(1500 - 80);
		// Nothing asked for is what the canvas holds.
		expect(imageRoom(IMAGE_LIMITS.desktop, 780, 40, null)).toBe(8000 - 80);
	});

	it('never makes a picture taller than its device holds, whatever was asked for', () => {
		// A phone's canvas stops at 8,000 pixels a side.
		expect(imageRoom(IMAGE_LIMITS.mobile, 780, 40, 12_000)).toBe(4000 - 80);
		// And at sixteen million in all: 4,800 across leaves 3,333 rows.
		expect(imageRoom(IMAGE_LIMITS.mobile, 2400, 40, 8000)).toBe(Math.floor(3333 / 2) - 80);
		expect(imageRoom(IMAGE_LIMITS.desktop, 780, 40, 16_000)).toBe(8000 - 80);
	});

	it('says how tall a picture held to a height is: the height asked for, and never more than its device holds', () => {
		expect(imageHeight(IMAGE_LIMITS.desktop, 780, 3000)).toBe(3000);
		// To the pixel, odd or even.
		expect(imageHeight(IMAGE_LIMITS.desktop, 780, 3001)).toBe(3001);
		expect(imageHeight(IMAGE_LIMITS.desktop, 780, null)).toBe(16_000);
		expect(imageHeight(IMAGE_LIMITS.mobile, 780, 12_000)).toBe(8000);
		// A file written in strips holds any height that may be asked for, on a phone as on a desktop.
		expect(imageHeight(IMAGE_FILE_LIMITS.mobile, 780, IMAGE_HEIGHT.max)).toBe(16_000);
		expect(imageHeight(IMAGE_FILE_LIMITS.desktop, 4000, IMAGE_HEIGHT.max)).toBe(16_000);
		// The text's room is what that height leaves of the page's pixels, less the two borders.
		expect(imageRoom(IMAGE_LIMITS.desktop, 780, 40, 3001)).toBe(
			Math.floor(imageHeight(IMAGE_LIMITS.desktop, 780, 3001) / IMAGE_SCALE) - 80,
		);
	});

	it('takes a whole number of pixels from one thousand to sixteen thousand as a height', () => {
		expect(IMAGE_HEIGHT).toEqual({ min: 1000, max: 16_000 });
		expect(IMAGE_HEIGHT.max).toBe(IMAGE_LIMITS.desktop.side);
		for (const height of [1000, 2400, 8000, 16_000]) expect(isImageHeight(height)).toBe(true);
		for (const height of [999, 16_001, 0, -3000, 2400.5, Number.NaN, '3000', null, undefined]) {
			expect(isImageHeight(height)).toBe(false);
		}
	});

	it('keeps a height that was saved out of range as the nearest one in it, and none for what is no number', () => {
		expect(keptImageHeight(3000)).toBe(3000);
		expect(keptImageHeight(2400.6)).toBe(2401);
		expect(keptImageHeight(12)).toBe(1000);
		expect(keptImageHeight(90_000)).toBe(16_000);
		// No height is how an export starts: a note is one picture as tall as its text.
		for (const value of ['3000', null, undefined, Number.NaN, Number.POSITIVE_INFINITY, {}, true]) {
			expect(keptImageHeight(value)).toBeNull();
		}
	});

	it('reads a box that may be left empty: none for the empty box, a height, or something to put right', () => {
		// The empty box asks for no height, and so does one of nothing but spaces.
		for (const empty of ['', '   ', '\t']) expect(typedImageHeight(empty)).toBeNull();
		expect(typedImageHeight('1000')).toBe(1000);
		expect(typedImageHeight(' 8000 ')).toBe(8000);
		expect(typedImageHeight('16000')).toBe(16_000);
		// Out of range, between two pixels, or no plain number at all.
		for (const wrong of ['999', '16001', '0', '-3000', '2400.5', '3e3', '+3000', '0x800', 'tall', '8 000', '８０００']) {
			expect(typedImageHeight(wrong), wrong).toBeUndefined();
		}
		// Noughts in front change nothing.
		expect(typedImageHeight('08000')).toBe(8000);
	});
});

describe('the tiles a picture is looked at in', () => {
	it('shows a picture in tiles of a thousand and twenty-four rows', () => {
		expect(IMAGE_PREVIEW_TILE).toBe(1024);
	});

	it('names the tiles that show any of the rows asked for', () => {
		expect(previewTileSpan(5000, 1024, 0, 1024)).toEqual({ first: 0, last: 0 });
		expect(previewTileSpan(5000, 1024, 0, 1025)).toEqual({ first: 0, last: 1 });
		expect(previewTileSpan(5000, 1024, 1023, 1025)).toEqual({ first: 0, last: 1 });
		expect(previewTileSpan(5000, 1024, 1024, 2048)).toEqual({ first: 1, last: 1 });
		expect(previewTileSpan(5000, 1024, 2100, 4200)).toEqual({ first: 2, last: 4 });
	});

	it('stops at the picture, whose last tile is as short as is left', () => {
		// 5,000 rows are four tiles and 904 rows of a fifth.
		expect(previewTileSpan(5000, 1024, -800, 90_000)).toEqual({ first: 0, last: 4 });
		expect(previewTileSpan(5000, 1024, 4990, 9000)).toEqual({ first: 4, last: 4 });
		expect(previewTileSpan(900, 1024, 0, 500)).toEqual({ first: 0, last: 0 });
	});

	it('names none where the rows are none of the picture', () => {
		expect(previewTileSpan(5000, 1024, 5000, 6000)).toBeNull();
		expect(previewTileSpan(5000, 1024, -500, 0)).toBeNull();
		expect(previewTileSpan(5000, 1024, 300, 300)).toBeNull();
		expect(previewTileSpan(0, 1024, 0, 100)).toBeNull();
		expect(previewTileSpan(5000, 0, 0, 100)).toBeNull();
		expect(previewTileSpan(5000, 1024, Number.NaN, 100)).toBeNull();
	});
});

describe('the lines of a block, from where its text stands', () => {
	it('says two stretches stand on one line where each covers the middle of the other', () => {
		expect(onOneLine({ top: 0, bottom: 20 }, { top: 2, bottom: 22 })).toBe(true);
		expect(onOneLine({ top: 0, bottom: 20 }, { top: 24, bottom: 44 })).toBe(false);
		// A taller one beside a shorter one on its line.
		expect(onOneLine({ top: 0, bottom: 30 }, { top: 8, bottom: 22 })).toBe(true);
		// The foot of one line against the head of the next.
		expect(onOneLine({ top: 0, bottom: 20 }, { top: 17, bottom: 37 })).toBe(false);
	});

	it('counts a line out from the middle of its letters, as tall as the block sets one', () => {
		// An engine that answers with the letters' own height: 25 of a 32.4 line.
		const letters = [
			{ top: 3.7, bottom: 28.7 },
			{ top: 36.1, bottom: 61.1 },
			{ top: 68.5, bottom: 93.5 },
		];
		const bands = lineBands(letters, 32.4);
		expect(bands).toHaveLength(3);
		expect(bands[0]?.top).toBeCloseTo(0, 5);
		expect(bands[0]?.bottom).toBeCloseTo(32.4, 5);
		expect(bands[2]?.top).toBeCloseTo(64.8, 5);
		expect(bands[2]?.bottom).toBeCloseTo(97.2, 5);
	});

	it('gives the same lines to an engine that answers with the whole line', () => {
		expect(lineBands(lines(0, 3, 32.4), 32.4).map((band) => Math.round(band.top * 10) / 10)).toEqual([
			0, 32.4, 64.8,
		]);
	});

	it('takes every rectangle on a line as that one line, in whatever order they come', () => {
		const bands = lineBands(
			[
				{ top: 28, bottom: 44 },
				{ top: 4, bottom: 20 },
				// Bold beside it, a little taller.
				{ top: 2, bottom: 22 },
				{ top: 4, bottom: 20 },
			],
			24,
		);
		expect(bands).toEqual([
			{ top: 0, bottom: 24 },
			{ top: 24, bottom: 48 },
		]);
		expect(lineBands([], 24)).toEqual([]);
	});
});

describe('where a column may be cut', () => {
	const paragraph = (top: number, count: number): ImageBlock => ({
		heading: false,
		lines: lines(top, count),
	});
	const heading = (top: number, count = 1): ImageBlock => ({ heading: true, lines: lines(top, count, 40) });
	const cuts = (rows: readonly ImageRow[]): string => rows.map((row) => row.cut[0]).join('');

	it('allows a cut above a block, but never above the first or under a heading', () => {
		const rows = imageRows([heading(0), paragraph(60, 1), paragraph(100, 1), heading(150), paragraph(210, 1)]);
		expect(cuts(rows)).toBe('nnbbn');
		expect(rows.map((row) => row.top)).toEqual([0, 60, 100, 150, 210]);
	});

	it('never leaves a paragraph one line on either side of a cut, and keeps a heading whole', () => {
		expect(cuts(imageRows([paragraph(0, 6)]))).toBe('nnllln');
		expect(cuts(imageRows([paragraph(0, 2), paragraph(60, 3), paragraph(140, 4)]))).toBe('nnbnnbnln');
		expect(cuts(imageRows([paragraph(0, 1), heading(40, 3)]))).toBe('nbnn');
	});

	it('passes over a block with no lines', () => {
		expect(cuts(imageRows([heading(0), { heading: false, lines: [] }, paragraph(60, 1)]))).toBe('nn');
		expect(imageRows([])).toEqual([]);
	});
});

describe('cutting a column into pictures', () => {
	/** Paragraphs of some lines each, a gap of 12 between them, as rows. */
	const column = (...counts: number[]): ImageRow[] => {
		const blocks: ImageBlock[] = [];
		let top = 0;
		for (const count of counts) {
			blocks.push({ heading: false, lines: lines(top, count) });
			top += count * 24 + 12;
		}
		return imageRows(blocks);
	};

	it('makes one picture of what fits, and none of nothing', () => {
		expect(cutImageRows(column(3, 3, 3), 1000)).toEqual([0]);
		// The gaps count: three paragraphs of three lines stand 240 tall.
		expect(cutImageRows(column(3, 3, 3), 240)).toEqual([0]);
		expect(cutImageRows([], 1000)).toEqual([]);
	});

	it('cuts between two paragraphs, at the last such place that fits', () => {
		// Each paragraph is 72 tall and begins 84 under the one before.
		expect(cutImageRows(column(3, 3, 3, 3, 3), 250)).toEqual([0, 9]);
		expect(cutImageRows(column(3, 3, 3, 3, 3), 180)).toEqual([0, 6, 12]);
	});

	it('cuts inside a paragraph taller than half a picture, never a line from its edge', () => {
		const rows = column(2, 12);
		// 204 holds the first paragraph and six lines of the second: the cut is above its seventh.
		expect(cutImageRows(rows, 204)).toEqual([0, 8]);
		// Four pixels less holds one line fewer.
		expect(cutImageRows(rows, 200)).toEqual([0, 7]);
		// One line more would leave the paragraph a single line below the cut.
		const tight = column(2, 8);
		expect(cutImageRows(tight, 60 + 7 * 24)).toEqual([0, 8]);
		expect(tight[8]?.cut).toBe('line');
		expect(tight[9]?.cut).toBe('never');
	});

	it('prefers the gap between paragraphs to a cut inside one, in the lower half', () => {
		// Two paragraphs of four lines, then one of ten: 250 reaches two lines into the third.
		expect(cutImageRows(column(4, 4, 10), 250)).toEqual([0, 8]);
		// A gap in the upper half is passed over for a cut between lines lower down.
		expect(cutImageRows(column(2, 14), 300)).toEqual([0, 12]);
	});

	it('keeps a heading with what it heads', () => {
		const rows = imageRows([
			{ heading: false, lines: lines(0, 4) },
			{ heading: true, lines: lines(110, 1, 40) },
			{ heading: false, lines: lines(170, 5) },
		]);
		// The heading fits under the first paragraph, and one line of what it
		// heads, but a heading is not left at the foot of a picture.
		expect(cutImageRows(rows, 200)).toEqual([0, 4]);
		// Nor where the pictures are filled.
		expect(cutImageRows(rows, 200, true)).toEqual([0, 4]);
	});

	it('fills pictures of one height to the last line that fits, between two lines as readily as between two paragraphs', () => {
		const rows = column(6, 10);
		// 250 holds the first paragraph and three lines of the second. Cut between paragraphs,
		// the picture would stop at the gap and stand a third empty.
		expect(cutImageRows(rows, 250)).toEqual([0, 6]);
		expect(cutImageRows(rows, 250, true)).toEqual([0, 9]);
		// Two lines of the second paragraph may stand above a cut.
		expect(cutImageRows(rows, 204, true)).toEqual([0, 8]);
		// One may not, so the first picture ends at the gap after all, and the second is filled in its turn.
		expect(cutImageRows(rows, 180, true)).toEqual([0, 6, 13]);
		// Every picture is filled so, the last with what is left.
		expect(cutImageRows(column(6, 10, 10), 250, true)).toEqual([0, 9, 18]);
		// What fits one picture is one, filled or not.
		expect(cutImageRows(rows, 1000, true)).toEqual([0]);
		expect(cutImageRows([], 250, true)).toEqual([]);
	});

	it('lets a line taller than the room stand alone, and always moves on', () => {
		const rows = imageRows([{ heading: false, lines: lines(0, 5, 100) }]);
		expect(cutImageRows(rows, 50)).toEqual([0, 1, 2, 3, 4]);
		expect(cutImageRows(rows, 0)).toEqual([0, 1, 2, 3, 4]);
	});
});

describe('the stretch of the column a picture shows', () => {
	it('begins and ends on whole pixels of the canvas, and never inside what it shows', () => {
		// Two canvas pixels to one of the page's, so a half is whole.
		expect(pictureSpan(0, 240)).toEqual({ top: 0, bottom: 240 });
		expect(pictureSpan(12.5, 40.5)).toEqual({ top: 12.5, bottom: 40.5 });
		expect(pictureSpan(-0.2, 100.3)).toEqual({ top: -0.5, bottom: 100.5 });
		expect(pictureSpan(64.8, 129.6)).toEqual({ top: 64.5, bottom: 130 });
	});
});

describe('the names a note\u2019s pictures go by', () => {
	it('keeps the note\u2019s own name for one picture and numbers several', () => {
		expect(imagePieceNames('Chapter', 1)).toEqual(['Chapter']);
		expect(imagePieceNames('Chapter', 0)).toEqual(['Chapter']);
		expect(imagePieceNames('Chapter', 3)).toEqual(['Chapter - 1', 'Chapter - 2', 'Chapter - 3']);
	});

	it('writes every number as wide as the last', () => {
		const names = imagePieceNames('第一章', 12);
		expect(names[0]).toBe('第一章 - 01');
		expect(names[8]).toBe('第一章 - 09');
		expect(names[11]).toBe('第一章 - 12');
		expect([...names].sort()).toEqual(names);
	});

	it('names every first picture a note could have left', () => {
		expect(imageFirstNames('Chapter')).toEqual([
			'Chapter',
			'Chapter - 1',
			'Chapter - 01',
			'Chapter - 001',
			'Chapter - 0001',
		]);
		for (const count of [1, 2, 10, 100, 1000]) {
			expect(imageFirstNames('Chapter')).toContain(imagePieceNames('Chapter', count)[0]);
		}
	});

	it('names the pictures an earlier export left under a note, run by run from the first', () => {
		const left = (...standing: string[]): string[] =>
			imageNamesLeft('Chapter', (piece) => standing.includes(piece));
		expect(left()).toEqual([]);
		expect(left('Chapter')).toEqual(['Chapter']);
		expect(left('Chapter - 1', 'Chapter - 2', 'Chapter - 3')).toEqual([
			'Chapter - 1',
			'Chapter - 2',
			'Chapter - 3',
		]);
		// One picture and several, in two widths: whatever earlier exports left.
		const mixed = ['Chapter', 'Chapter - 1', 'Chapter - 2', 'Chapter - 01', 'Chapter - 02'];
		expect(left(...mixed)).toEqual(mixed);
		// A run ends at the first number nothing stands under, and none begins past the first.
		expect(left('Chapter - 1', 'Chapter - 3')).toEqual(['Chapter - 1']);
		expect(left('Chapter - 2', 'Chapter - 3')).toEqual([]);
		// A width holds no number wider than itself: ten in one digit's run is no name of a set.
		const nine = Array.from({ length: 9 }, (_, at) => `Chapter - ${String(at + 1)}`);
		expect(left(...nine, 'Chapter - 10')).toEqual(nine);
		// Another note's pictures are another name's.
		expect(left('Chapter 2', 'Chapter 2 - 1', 'Chapters - 1')).toEqual([]);
	});

	it('finds every picture a count of any width was written under', () => {
		for (const count of [1, 2, 9, 10, 12, 100, 1000]) {
			const names = imagePieceNames('Chapter', count);
			const standing = new Set(names);
			expect(imageNamesLeft('Chapter', (piece) => standing.has(piece))).toEqual(names);
		}
	});
});

describe('taking a text apart for a canvas', () => {
	it('reads a character as a reader does: accents, a joined emoji, a syllable of three letters', () => {
		const spans = (text: string): string[] =>
			graphemeSpans(text).map((span) => text.slice(span.start, span.end));
		expect(spans('e\u0301a')).toEqual(['e\u0301', 'a']);
		expect(spans('\u{1F468}\u200D\u{1F469}\u200D\u{1F467}!')).toEqual([
			'\u{1F468}\u200D\u{1F469}\u200D\u{1F467}',
			'!',
		]);
		expect(spans('\u1112\u1161\u11AB\uAE00')).toEqual(['\u1112\u1161\u11AB', '\uAE00']);
		expect(spans('')).toEqual([]);
	});

	describe('on an engine that cannot say where a character ends', () => {
		const segmenter = Object.getOwnPropertyDescriptor(Intl, 'Segmenter');

		afterEach(() => {
			if (segmenter !== undefined) Object.defineProperty(Intl, 'Segmenter', segmenter);
			vi.resetModules();
		});

		it('still keeps an accent with its letter and the parts of an emoji together', async () => {
			expect(Reflect.deleteProperty(Intl, 'Segmenter')).toBe(true);
			expect('Segmenter' in Intl).toBe(false);
			vi.resetModules();
			// Read anew, since the reader of characters is found once and kept.
			const bare = await import('../../src/domain/export-image');
			const spans = (text: string): string[] =>
				bare.graphemeSpans(text).map((span) => text.slice(span.start, span.end));
			expect(spans('e\u0301a')).toEqual(['e\u0301', 'a']);
			expect(spans('\u{1F468}\u200D\u{1F469}\u200D\u{1F467}!')).toEqual([
				'\u{1F468}\u200D\u{1F469}\u200D\u{1F467}',
				'!',
			]);
			// A sign with the selector that makes it a picture, and a hand with its skin tone.
			expect(spans('\u2764\uFE0F\u{1F44B}\u{1F3FD}雪')).toEqual(['\u2764\uFE0F', '\u{1F44B}\u{1F3FD}', '雪']);
			expect(spans('')).toEqual([]);
			expect(bare.drawUnits('钟楼 bell').map((unit) => [unit.start, unit.end])).toEqual([
				[0, 1],
				[1, 2],
				[3, 7],
			]);
		});
	});

	it('draws a word of an alphabet whole, with the marks typed against it', () => {
		expect(drawn('The bell rang, twice.')).toEqual(['The', 'bell', 'rang,', 'twice.']);
		expect(drawn('  well-known  (so)  ')).toEqual(['well-known', '(so)']);
		expect(drawn('re\u0301sume\u0301 2024')).toEqual(['re\u0301sume\u0301', '2024']);
		expect(drawn('')).toEqual([]);
		expect(drawn(' \t\u00A0')).toEqual([]);
	});

	it('draws Chinese, Japanese and Korean a character at a time, their marks too', () => {
		expect(drawn('钟楼上的雪。')).toEqual(['钟', '楼', '上', '的', '雪', '。']);
		expect(drawn('「はい」と、カタカナー')).toEqual(['「', 'は', 'い', '」', 'と', '、', 'カ', 'タ', 'カ', 'ナ', 'ー']);
		expect(drawn('눈이 온다')).toEqual(['눈', '이', '온', '다']);
		// The wide space is a space: it sets a line in and draws nothing.
		expect(drawn('\u3000\u3000雪')).toEqual(['雪']);
	});

	it('draws quotation marks, dashes and ellipses alone, in either kind of text', () => {
		expect(drawn('\u201C你好。\u201D\u2014\u2014\u2026\u2026')).toEqual([
			'\u201C',
			'你',
			'好',
			'。',
			'\u201D',
			'\u2014',
			'\u2014',
			'\u2026',
			'\u2026',
		]);
		expect(drawn('\u201CWait\u2014don\u2019t\u2026\u201D')).toEqual([
			'\u201C',
			'Wait',
			'\u2014',
			'don',
			'\u2019',
			't',
			'\u2026',
			'\u201D',
		]);
	});

	it('parts a word from the characters beside it and keeps a figure whole', () => {
		expect(drawn('第12章 Chapter 12')).toEqual(['第', '12', '章', 'Chapter', '12']);
		expect(drawn('雪\u{1F600}落')).toEqual(['雪', '\u{1F600}', '落']);
		// A soft hyphen is no space: the word stays one, for the page to break.
		expect(drawn('extra\u00ADordinary')).toEqual(['extra\u00ADordinary']);
	});

	it('says which pieces are drawn alone', () => {
		expect(isDrawnApart('雪')).toBe(true);
		expect(isDrawnApart('\u201C')).toBe(true);
		expect(isDrawnApart('。')).toBe(true);
		expect(isDrawnApart('snow')).toBe(false);
		expect(isDrawnApart('12')).toBe(false);
	});
});

describe('a mark the page set in half its square', () => {
	it('knows the marks that open from the ones that close', () => {
		for (const mark of ['\u201C', '\u2018', '「', '『', '（', '《', '〈', '【', '〔', '［', '｛']) {
			expect(isOpeningMark(mark), mark).toBe(true);
		}
		for (const mark of ['\u201D', '\u2019', '」', '』', '）', '》', '。', '，', '、', '！', '？', '雪']) {
			expect(isOpeningMark(mark), mark).toBe(false);
		}
	});

	it('draws one back by half its square where it stands in half, and not at all where it stands whole', () => {
		expect(trimmedShift(20, 40)).toBe(20);
		expect(trimmedShift(40, 40)).toBe(0);
		// Two readings of one width differ by a little, and a font's half is not always half.
		expect(trimmedShift(21.4, 40)).toBe(20);
		expect(trimmedShift(41.4, 40)).toBe(0);
		expect(trimmedShift(31, 40)).toBe(0);
	});
});

describe('a character a justified line moved inside its box', () => {
	it('stands half of what its box is wider by along, where what stands against it took no share', () => {
		// A share before it and a share after it: the first is what moves it.
		expect(stretchBefore(2.76, 'plain', false)).toBeCloseTo(1.38, 5);
		// At a line's end no share follows, so the whole is before it.
		expect(stretchBefore(2.86, 'plain', true)).toBeCloseTo(2.86, 5);
	});

	it('stands where its box begins after a space, after a character that took a share, and at a line\u2019s head', () => {
		for (const last of [false, true]) {
			expect(stretchBefore(1.38, 'gap', last)).toBe(0);
			expect(stretchBefore(1.38, 'stretched', last)).toBe(0);
			expect(stretchBefore(1.38, 'nothing', last)).toBe(0);
		}
	});

	it('takes a box no wider than the page\u2019s rounding for one that is not stretched', () => {
		expect(stretchBefore(0.02, 'plain', false)).toBe(0);
		expect(stretchBefore(0.1, 'plain', true)).toBe(0);
		expect(stretchBefore(-8.99, 'plain', false)).toBe(0);
		expect(stretchBefore(0.12, 'plain', true)).toBeCloseTo(0.12, 5);
	});

	it('knows punctuation, which the page may set in half its square, from letters, which it never does', () => {
		for (const mark of ['「', '』', '。', '，', '、', '（', '：', '\u201C', '\u2019', '\u2014', '\u2026', '\u00B7', '・', '!']) {
			expect(isPunctuation(mark), mark).toBe(true);
		}
		for (const letter of ['雪', 'あ', 'ー', '한', 'a', '7', '〇', '\u{1F600}']) {
			expect(isPunctuation(letter), letter).toBe(false);
		}
	});
});

describe('a character\u2019s own rectangle among those the page answers', () => {
	const box = (left: number, right: number, top: number): { left: number; right: number; top: number; bottom: number } => ({
		left,
		right,
		top,
		bottom: top + 20,
	});

	it('is the only one where there is one, and none where there is none', () => {
		const only = box(10, 18, 0);
		expect(ownBox([only])).toEqual({ own: only, added: [] });
		expect(ownBox([])).toBeNull();
	});

	it('is the first on the line where a hyphen was added after it', () => {
		const letter = box(247, 254, 0);
		const hyphen = box(254, 260, 0);
		expect(ownBox([letter, hyphen])).toEqual({ own: letter, added: [hyphen] });
		expect(ownBox([hyphen, letter])).toEqual({ own: letter, added: [hyphen] });
	});

	it('is the one on the lower line where a hyphen was added before it, on the line above', () => {
		const hyphen = box(254, 260, 0);
		const letter = box(0, 8, 24);
		expect(ownBox([hyphen, letter])).toEqual({ own: letter, added: [hyphen] });
		expect(ownBox([letter, hyphen])).toEqual({ own: letter, added: [hyphen] });
	});
});
