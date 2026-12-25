import { describe, expect, it } from 'vitest';

import {
	AUTHOR_INK,
	AUTHOR_SIZE,
	DEFAULT_WATERMARK_STYLE,
	EXPORT_MARK_MAX,
	NO_EXPORT_MARKS,
	PAGE_NUMBER_BAR,
	WATERMARK_COLOR,
	WATERMARK_LIMITS,
	exportMarkText,
	isMarkedExportFormat,
	isWatermarkColor,
	isWatermarkMeasure,
	markWidth,
	pageNumberText,
	sameWatermarkStyle,
	watermarkColor,
	watermarkGrid,
	watermarkInk,
	watermarkMeasure,
	watermarkMeasureText,
	watermarkPageTiles,
	watermarkStops,
	watermarkStyle,
	watermarkTiles,
	type WatermarkStyle,
} from '../../src/domain';

/** A watermark set as the default is, but for what a test says. */
const styled = (over: Partial<WatermarkStyle> = {}): WatermarkStyle => ({
	...DEFAULT_WATERMARK_STYLE,
	...over,
});

describe('a mark as it is kept', () => {
	it('keeps one line of words, with nothing around them', () => {
		expect(exportMarkText('  Draft copy  ')).toBe('Draft copy');
		expect(exportMarkText('初稿 · 请勿外传')).toBe('初稿 · 请勿外传');
	});

	it('makes one space of a break, a tab, a wide space and a run of them', () => {
		expect(exportMarkText('Draft\ncopy')).toBe('Draft copy');
		expect(exportMarkText('Draft \t\r\n  copy')).toBe('Draft copy');
		expect(exportMarkText('初稿\u3000\u3000样章')).toBe('初稿 样章');
		expect(exportMarkText('Draft\u0000copy\u0007')).toBe('Draft copy');
	});

	it('is no longer than a mark may be, counted in characters and not in halves of one', () => {
		expect(EXPORT_MARK_MAX).toBe(80);
		expect(exportMarkText('字'.repeat(200))).toBe('字'.repeat(80));
		// A character outside the first plane is one character, and is never cut in two.
		const kept = exportMarkText('𠮷'.repeat(100));
		expect(Array.from(kept)).toHaveLength(80);
		expect(kept).toBe('𠮷'.repeat(80));
		// A space left at the cut is not kept.
		expect(exportMarkText(`${'a'.repeat(79)} b`)).toBe('a'.repeat(79));
	});

	it('takes anything that is not text for no mark', () => {
		for (const value of [undefined, null, 12, true, ['Draft'], { text: 'Draft' }]) {
			expect(exportMarkText(value)).toBe('');
		}
		expect(exportMarkText('   ')).toBe('');
		expect(NO_EXPORT_MARKS).toEqual({ watermark: '', author: '', style: DEFAULT_WATERMARK_STYLE });
	});

	it('is carried by the two formats that are read as they are drawn', () => {
		expect((['md', 'txt', 'docx', 'pdf', 'png'] as const).filter(isMarkedExportFormat)).toEqual(['pdf', 'png']);
	});
});

describe('how a watermark is set', () => {
	it('is small, black, faint, leaning up to the right and of a middling closeness where nothing is chosen', () => {
		expect(DEFAULT_WATERMARK_STYLE).toEqual({ size: 16, color: '#000000', opacity: 15, rotation: 30, density: 5 });
		expect(WATERMARK_COLOR).toBe('#000000');
		expect(WATERMARK_LIMITS).toEqual({
			size: { min: 8, max: 96, step: 1, fallback: 16 },
			opacity: { min: 5, max: 100, step: 1, fallback: 15 },
			rotation: { min: -90, max: 90, step: 5, fallback: 30 },
			density: { min: 1, max: 15, step: 1, fallback: 5 },
		});
	});

	it('takes a whole number inside its limits for a measure, and nothing else', () => {
		expect([8, 16, 96].every((value) => isWatermarkMeasure('size', value))).toBe(true);
		expect([7, 97, 16.5, Number.NaN, '16', null, undefined].some((value) => isWatermarkMeasure('size', value))).toBe(false);
		expect([-90, 0, 37, 90].every((value) => isWatermarkMeasure('rotation', value))).toBe(true);
		expect([-91, 91].some((value) => isWatermarkMeasure('rotation', value))).toBe(false);
		expect([5, 17, 100].every((value) => isWatermarkMeasure('opacity', value))).toBe(true);
		expect([0, 4, 101].some((value) => isWatermarkMeasure('opacity', value))).toBe(false);
		expect([1, 10, 15].every((value) => isWatermarkMeasure('density', value))).toBe(true);
		expect([0, 16].some((value) => isWatermarkMeasure('density', value))).toBe(false);
	});

	it('keeps a measure as the nearest whole number inside its limits, and its default for what is no number', () => {
		expect(watermarkMeasure('size', 20.4)).toBe(20);
		expect(watermarkMeasure('size', 2)).toBe(8);
		expect(watermarkMeasure('size', 500)).toBe(96);
		expect(watermarkMeasure('opacity', 0)).toBe(5);
		expect(watermarkMeasure('rotation', -200)).toBe(-90);
		expect(watermarkMeasure('rotation', -44.6)).toBe(-45);
		expect(watermarkMeasure('density', 10.4)).toBe(10);
		expect(watermarkMeasure('density', 40)).toBe(15);
		for (const value of [undefined, null, '20', Number.NaN, Number.POSITIVE_INFINITY, {}]) {
			expect(watermarkMeasure('size', value)).toBe(16);
			expect(watermarkMeasure('opacity', value)).toBe(15);
			expect(watermarkMeasure('rotation', value)).toBe(30);
			expect(watermarkMeasure('density', value)).toBe(5);
		}
	});

	it('keeps a color as six hexadecimal digits in small letters, and black for anything else', () => {
		expect(isWatermarkColor('#a1B2c3')).toBe(true);
		expect(['#abc', 'a1b2c3', '#a1b2c3d4', '#gggggg', 'red', '', 7, null].some(isWatermarkColor)).toBe(false);
		expect(watermarkColor('#A1B2C3')).toBe('#a1b2c3');
		for (const value of ['#abc', 'red', '', 7, null, undefined]) expect(watermarkColor(value)).toBe('#000000');
	});

	it('makes a whole setting sound, measure by measure', () => {
		expect(watermarkStyle({ size: 24, color: '#FF0000', opacity: 40, rotation: -45, density: 8 })).toEqual({
			size: 24,
			color: '#ff0000',
			opacity: 40,
			rotation: -45,
			density: 8,
		});
		// What is missing or unsound is the default, and what is sound beside it is kept.
		expect(watermarkStyle({ size: 1000, color: 'blue', density: 3 })).toEqual(styled({ size: 96, density: 3 }));
		for (const value of [undefined, null, 'style', 12, []]) expect(watermarkStyle(value)).toEqual(DEFAULT_WATERMARK_STYLE);
		// The default is never handed out to be changed.
		expect(watermarkStyle(undefined)).not.toBe(DEFAULT_WATERMARK_STYLE);
	});

	it('tells two settings that draw the same from two that do not', () => {
		expect(sameWatermarkStyle(styled(), styled())).toBe(true);
		for (const over of [{ size: 17 }, { color: '#000001' }, { opacity: 20 }, { rotation: 35 }, { density: 6 }]) {
			expect(sameWatermarkStyle(styled(), styled(over))).toBe(false);
		}
	});

	it('says a measure with its unit', () => {
		expect(watermarkMeasureText('size', 16)).toBe('16 px');
		expect(watermarkMeasureText('opacity', 15)).toBe('15%');
		expect(watermarkMeasureText('rotation', -30)).toBe('-30°');
		expect(watermarkMeasureText('density', 5)).toBe('5');
	});

	it('counts every value a measure may take, least first, for the slider that moves between them', () => {
		// A step of one counts every whole number between the two ends.
		expect(watermarkStops('density')).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
		const sizes = watermarkStops('size');
		expect([sizes.length, sizes[0], sizes[sizes.length - 1]]).toEqual([89, 8, 96]);
		// The opacity moves by ones too, so it is set without steps to be seen.
		const strengths = watermarkStops('opacity');
		expect([strengths.length, strengths[0], strengths[1], strengths[strengths.length - 1]]).toEqual([96, 5, 6, 100]);
		// A wider step counts by it, both ends among the stops.
		const leans = watermarkStops('rotation');
		expect([leans.length, leans[0], leans[18], leans[leans.length - 1]]).toEqual([37, -90, 0, 90]);
		// Every stop is a value the measure may be kept at, and where nothing was chosen stands among them.
		for (const measure of ['size', 'opacity', 'rotation', 'density'] as const) {
			const stops = watermarkStops(measure);
			expect(stops.every((stop) => isWatermarkMeasure(measure, stop)), measure).toBe(true);
			expect(stops, measure).toContain(WATERMARK_LIMITS[measure].fallback);
			expect([...stops].sort((one, other) => one - other), measure).toEqual(stops);
			// A list of its own each time, so a caller may keep or change what it was given.
			expect(watermarkStops(measure)).not.toBe(stops);
		}
	});

	it('mixes the color with the white ground by the opacity, into one solid ink', () => {
		expect(watermarkInk(styled())).toBe('#d9d9d9');
		expect(watermarkInk(styled({ opacity: 100 }))).toBe('#000000');
		expect(watermarkInk(styled({ opacity: 5 }))).toBe('#f2f2f2');
		expect(watermarkInk(styled({ color: '#ff0000', opacity: 50 }))).toBe('#ff8080');
		expect(watermarkInk(styled({ color: '#3366CC', opacity: 20 }))).toBe('#d6e0f5');
		// White stays white however strong, and a color that is none is black.
		expect(watermarkInk(styled({ color: '#ffffff', opacity: 80 }))).toBe('#ffffff');
		expect(watermarkInk(styled({ color: 'red', opacity: 100 }))).toBe('#000000');
		// An opacity past either end is held to the end.
		expect(watermarkInk(styled({ opacity: 400 }))).toBe('#000000');
		expect(watermarkInk(styled({ opacity: -3 }))).toBe('#ffffff');
	});
});

describe('how a mark is drawn', () => {
	it('draws the author in a middle grey, smaller than the text', () => {
		expect(AUTHOR_INK).toBe('#888888');
		expect(AUTHOR_SIZE).toBe(0.8);
	});

	it('judges how wide words stand: an em for a wide character, less for a letter, and more of it for a capital', () => {
		expect(markWidth('雪花写作法')).toBe(5);
		expect(markWidth('かな カナ')).toBeCloseTo(4.3, 10);
		expect(markWidth('draft')).toBeCloseTo(2.8, 10);
		expect(markWidth('Draft')).toBeCloseTo(0.72 + 4 * 0.56, 10);
		expect(markWidth('A B')).toBeCloseTo(1.74, 10);
		expect(markWidth('2026')).toBeCloseTo(2.24, 10);
		expect(markWidth('')).toBe(0);
	});
});

describe('the grid a watermark is laid on', () => {
	it('steps by the leaning box of the words and the clear room between two', () => {
		// 90 long and 18 tall, leaning thirty degrees: 86.9 across and 60.6 down.
		const grid = watermarkGrid(90, styled({ size: 18 }));
		expect(grid.stepX).toBe(Math.round(90 * Math.cos(Math.PI / 6) + 9 + 6 * 18));
		expect(grid.stepY).toBe(Math.round(45 + 18 * Math.cos(Math.PI / 6) + 4 * 18));
		expect(grid).toEqual({ stepX: 195, stepY: 133, reachX: 62, reachY: 49 });
	});

	it('takes the same room whichever way the words lean, and the words\u2019 own shape where they do not', () => {
		expect(watermarkGrid(90, styled({ size: 18, rotation: -30 }))).toEqual(watermarkGrid(90, styled({ size: 18 })));
		// Level words take their length across and their height down.
		expect(watermarkGrid(90, styled({ size: 18, rotation: 0 }))).toEqual({
			stepX: 90 + 6 * 18,
			stepY: 18 + 4 * 18,
			reachX: 45 + 18,
			reachY: 9 + 18,
		});
		// Words stood on end take them the other way about.
		const upright = watermarkGrid(90, styled({ size: 18, rotation: 90 }));
		expect([upright.stepX, upright.stepY]).toEqual([18 + 6 * 18, 90 + 4 * 18]);
		expect(watermarkGrid(90, styled({ size: 18, rotation: -90 }))).toEqual(upright);
	});

	it('leaves four times the room at the sparsest and a thirty-second of it at the closest, each step taking the same share', () => {
		const stepOf = (density: number): number => watermarkGrid(100, styled({ size: 10, rotation: 0, density })).stepX;
		// A hundred long, level, and sixty of room at the middle of the scale.
		expect(stepOf(5)).toBe(160);
		expect(stepOf(1)).toBe(100 + 240);
		expect(stepOf(3)).toBe(100 + 120);
		expect(stepOf(7)).toBe(100 + 30);
		expect(stepOf(9)).toBe(100 + 15);
		expect(stepOf(10)).toBe(Math.round(100 + 60 * 2 ** -2.5));
		expect(stepOf(15)).toBe(Math.round(100 + 60 / 32));
		for (let density = 1; density < 15; density += 1) expect(stepOf(density + 1)).toBeLessThan(stepOf(density));
		// The words themselves are never laid over one another.
		expect(stepOf(15)).toBeGreaterThan(100);
	});

	it('gives longer words a wider grid, and never one that does not step', () => {
		const short = watermarkGrid(40, styled());
		const long = watermarkGrid(400, styled());
		expect(long.stepX).toBeGreaterThan(short.stepX);
		expect(long.stepY).toBeGreaterThan(short.stepY);
		// Words of no length are laid as one character would be.
		expect(watermarkGrid(0, styled())).toEqual(watermarkGrid(16, styled()));
		expect(watermarkGrid(0, styled({ size: 0 })).stepX).toBeGreaterThanOrEqual(1);
		expect(watermarkGrid(0, styled({ size: 0 })).stepY).toBeGreaterThanOrEqual(1);
	});

	it('keeps a word clear of the row above and the row below', () => {
		for (const [length, size] of [[40, 16], [90, 18], [640, 28]] as const) {
			const grid = watermarkGrid(length, styled({ size }));
			// A word reaches less than half a step up or down, so two rows never touch.
			expect(grid.reachY).toBeLessThan(grid.stepY / 2);
			expect(grid.reachX).toBeLessThan(grid.stepX / 2 + size);
		}
	});
});

describe('the words of a watermark in a stretch of a sheet', () => {
	const grid = watermarkGrid(90, styled({ size: 18 }));

	it('sets the first row half a step down and counts the columns out from the middle', () => {
		const tiles = watermarkTiles(grid, 600, 0, 300);
		const rows = [...new Set(tiles.map((tile) => tile.y))];
		expect(rows).toEqual([66.5, 199.5, 332.5]);
		// The first row has a word on the sheet's middle, and one a step to each side.
		// The next ones out, at -90 and 690, stand past where their ink could reach the sheet.
		expect(tiles.filter((tile) => tile.y === 66.5).map((tile) => tile.x)).toEqual([105, 300, 495]);
	});

	it('sets every other row half a step along', () => {
		const tiles = watermarkTiles(grid, 600, 0, 300);
		expect(tiles.filter((tile) => tile.y === 199.5).map((tile) => tile.x)).toEqual([7.5, 202.5, 397.5, 592.5]);
		expect(tiles.filter((tile) => tile.y === 332.5).map((tile) => tile.x)).toEqual([105, 300, 495]);
	});

	it('holds every word whose ink could reach the stretch, and none that could not', () => {
		const tiles = watermarkTiles(grid, 600, 1000, 1400);
		expect(tiles.length).toBeGreaterThan(0);
		for (const tile of tiles) {
			expect(tile.y).toBeGreaterThanOrEqual(1000 - grid.reachY);
			expect(tile.y).toBeLessThanOrEqual(1400 + grid.reachY);
			expect(tile.x).toBeGreaterThanOrEqual(-grid.reachX);
			expect(tile.x).toBeLessThanOrEqual(600 + grid.reachX);
		}
		// The row just past each edge is within reach and the one after is not.
		const rows = [...new Set(tiles.map((tile) => tile.y))];
		expect(rows[0]).toBeGreaterThanOrEqual(1000 - grid.reachY);
		expect((rows[0] ?? 0) - grid.stepY).toBeLessThan(1000 - grid.reachY);
	});

	it('lays two stretches of one sheet from the same grid, so they agree where they meet', () => {
		const whole = watermarkTiles(grid, 600, 0, 4096);
		const upper = watermarkTiles(grid, 600, 0, 2048);
		const lower = watermarkTiles(grid, 600, 2048, 4096);
		const key = (tile: { x: number; y: number }): string => `${String(tile.x)},${String(tile.y)}`;
		const every = new Set(whole.map(key));
		for (const tile of [...upper, ...lower]) expect(every.has(key(tile))).toBe(true);
		// A word within reach of the seam is in both stretches.
		const shared = upper.filter((tile) => lower.some((other) => key(other) === key(tile)));
		expect(shared.every((tile) => Math.abs(tile.y - 2048) <= grid.reachY)).toBe(true);
		const near = whole.filter((tile) => Math.abs(tile.y - 2048) <= grid.reachY);
		expect(shared).toHaveLength(near.length);
		expect(new Set([...upper, ...lower].map(key)).size).toBe(every.size);
	});

	it('lays nothing in a stretch that no row reaches', () => {
		// Between the first row and the second, clear of both.
		expect(watermarkTiles(grid, 600, 130, 135)).toEqual([]);
	});
});

describe('the words of a watermark on one page', () => {
	// Words a hundred long and ten tall, level: a hundred across, ten down, sixty and forty of room.
	const level = styled({ size: 10, rotation: 0 });

	it('lays as many whole words across and down as the area holds, spread evenly', () => {
		// Two words and one room fill 260 across. Three rows and two rooms fill 110 down.
		const tiles = watermarkPageTiles(100, level, 300, 120);
		const rows = [...new Set(tiles.map((tile) => tile.y))];
		expect(rows).toEqual([20, 60, 100]);
		expect(tiles.filter((tile) => tile.y === 20).map((tile) => tile.x)).toEqual([75, 225]);
		expect(tiles.filter((tile) => tile.y === 100).map((tile) => tile.x)).toEqual([75, 225]);
	});

	it('sets every other row a word fewer, between the words above it', () => {
		const tiles = watermarkPageTiles(100, level, 300, 120);
		expect(tiles.filter((tile) => tile.y === 60).map((tile) => tile.x)).toEqual([150]);
	});

	it('keeps every word whole inside the area', () => {
		for (const [width, height] of [[300, 120], [602, 931], [1000, 1400]] as const) {
			for (const style of [level, styled({ size: 16 }), styled({ size: 40, rotation: -60, density: 9 }), styled({ rotation: 90 })]) {
				const length = 120;
				const lean = (Math.abs(style.rotation) * Math.PI) / 180;
				const wide = length * Math.cos(lean) + style.size * Math.sin(lean);
				const tall = length * Math.sin(lean) + style.size * Math.cos(lean);
				const tiles = watermarkPageTiles(length, style, width, height);
				expect(tiles.length).toBeGreaterThan(0);
				for (const tile of tiles) {
					// A word's leaning box may only pass the area where the area cannot hold even one.
					if (wide <= width) {
						expect(tile.x - wide / 2).toBeGreaterThanOrEqual(-1e-9);
						expect(tile.x + wide / 2).toBeLessThanOrEqual(width + 1e-9);
					}
					if (tall <= height) {
						expect(tile.y - tall / 2).toBeGreaterThanOrEqual(-1e-9);
						expect(tile.y + tall / 2).toBeLessThanOrEqual(height + 1e-9);
					}
				}
			}
		}
	});

	it('has one word in the middle of every row where the area holds no two across', () => {
		const tiles = watermarkPageTiles(100, level, 180, 120);
		expect(tiles.map((tile) => tile.x)).toEqual([90, 90, 90]);
		// And one word in all where it holds no two down either.
		expect(watermarkPageTiles(100, level, 50, 5)).toEqual([{ x: 25, y: 2.5 }]);
	});

	it('lays more words the closer they are set, and fewer the larger', () => {
		const count = (over: Partial<WatermarkStyle>): number => watermarkPageTiles(100, styled(over), 602, 931).length;
		expect(count({ density: 9 })).toBeGreaterThan(count({ density: 5 }));
		expect(count({ density: 5 })).toBeGreaterThan(count({ density: 1 }));
		expect(count({ size: 12 })).toBeGreaterThan(count({ size: 48 }));
	});

	it('lays nothing on an area or at a size that is none', () => {
		expect(watermarkPageTiles(100, level, 0, 120)).toEqual([]);
		expect(watermarkPageTiles(100, level, 300, 0)).toEqual([]);
		expect(watermarkPageTiles(100, styled({ size: 0 }), 300, 120)).toEqual([]);
		expect(watermarkPageTiles(100, level, Number.NaN, 120)).toEqual([]);
	});
});

describe('which of several a page or a picture is', () => {
	it('says its number over the count, with one bar between and nothing else', () => {
		expect(pageNumberText(3, 12)).toBe('3/12');
		expect(pageNumberText(1, 1)).toBe('1/1');
		expect(pageNumberText(120, 1500)).toBe(`120${PAGE_NUMBER_BAR}1500`);
		expect(PAGE_NUMBER_BAR).toBe('/');
	});
});
