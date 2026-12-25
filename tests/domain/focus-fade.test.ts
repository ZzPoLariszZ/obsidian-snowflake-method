import { describe, expect, it } from 'vitest';

import {
	DEFAULT_FOCUS_FADE,
	FOCUS_FADE_LIMITS,
	FOCUS_FADE_MEASURES,
	FOCUS_FADE_PROPERTIES,
	focusAreaDimmed,
	focusAreaDrawing,
	focusFadeMeasure,
	focusFadeStops,
	focusFadeStyle,
	focusFadeText,
	isFocusFadeMeasure,
} from '../../src/domain';

/**
 * How far focus mode steps things back: the paragraphs around the one being
 * written, and the app around the page.
 */
describe('the fades of focus mode', () => {
	it('start where the fades stood before they could be set', () => {
		expect(DEFAULT_FOCUS_FADE).toEqual({ paragraphOpacity: 35, areaOpacity: 25, areaBrightness: 100 });
		expect(FOCUS_FADE_MEASURES).toEqual(['paragraphOpacity', 'areaOpacity', 'areaBrightness']);
		for (const measure of FOCUS_FADE_MEASURES) {
			expect(FOCUS_FADE_LIMITS[measure].fallback).toBe(DEFAULT_FOCUS_FADE[measure]);
		}
	});

	it('run every measure from nothing to the whole by ones, with no step to be seen', () => {
		for (const measure of FOCUS_FADE_MEASURES) {
			expect(FOCUS_FADE_LIMITS[measure].step, measure).toBe(1);
			const stops = focusFadeStops(measure);
			expect(stops, measure).toHaveLength(101);
			expect([stops[0], stops[1], stops[100]], measure).toEqual([0, 1, 100]);
			// Where a measure rests is a place the handle can stand.
			expect(stops, measure).toContain(DEFAULT_FOCUS_FADE[measure]);
		}
	});

	it('take a whole number inside the limits and nothing else', () => {
		for (const measure of FOCUS_FADE_MEASURES) {
			for (const sound of [0, 1, 35, 99, 100]) expect(isFocusFadeMeasure(measure, sound)).toBe(true);
			for (const wrong of [-1, 101, 12.5, '35', null, undefined, Number.NaN, Infinity]) {
				expect(isFocusFadeMeasure(measure, wrong), String(wrong)).toBe(false);
			}
		}
	});

	it('keep what was stored as the nearest whole number inside the limits, or as the usual for no number', () => {
		expect(focusFadeMeasure('paragraphOpacity', 50)).toBe(50);
		expect(focusFadeMeasure('paragraphOpacity', 49.6)).toBe(50);
		expect(focusFadeMeasure('paragraphOpacity', -20)).toBe(0);
		expect(focusFadeMeasure('areaOpacity', 250)).toBe(100);
		// A value between two stops is kept as it is: the rail shows the stop nearest it.
		expect(focusFadeMeasure('areaBrightness', 33)).toBe(33);
		expect(focusFadeMeasure('paragraphOpacity', '50')).toBe(35);
		expect(focusFadeMeasure('areaOpacity', undefined)).toBe(25);
		expect(focusFadeMeasure('areaBrightness', Number.NaN)).toBe(100);
		expect(focusFadeMeasure('areaBrightness', null)).toBe(100);
	});

	it('say a measure in the hundred', () => {
		expect([focusFadeText(0), focusFadeText(35), focusFadeText(100)]).toEqual(['0%', '35%', '100%']);
	});

	it('write nothing on a body where nothing was chosen', () => {
		expect(focusFadeStyle(DEFAULT_FOCUS_FADE)).toEqual({
			'--snowflake-method-focus-paragraph-opacity': null,
			'--snowflake-method-focus-area-opacity': null,
			'--snowflake-method-focus-area-inner-opacity': null,
			'--snowflake-method-focus-area-shade': null,
			'--snowflake-method-focus-area-dark': null,
			'--snowflake-method-focus-area-filter': null,
		});
		// Every property is spoken for, and no two share a name.
		expect(Object.keys(focusFadeStyle(DEFAULT_FOCUS_FADE))).toEqual(Object.values(FOCUS_FADE_PROPERTIES));
		expect(new Set(Object.values(FOCUS_FADE_PROPERTIES)).size).toBe(6);
		expect(focusAreaDimmed(DEFAULT_FOCUS_FADE)).toBe(false);
	});

	it('write a strength as a number an opacity reads', () => {
		expect(focusFadeStyle({ paragraphOpacity: 50, areaOpacity: 40, areaBrightness: 100 })).toEqual({
			'--snowflake-method-focus-paragraph-opacity': '0.5',
			'--snowflake-method-focus-area-opacity': '0.4',
			// An area nobody dimmed is drawn at its strength and says nothing else.
			'--snowflake-method-focus-area-inner-opacity': null,
			'--snowflake-method-focus-area-shade': null,
			'--snowflake-method-focus-area-dark': null,
			'--snowflake-method-focus-area-filter': null,
		});
		// Each strength is told on its own: one that was moved says nothing of the other.
		expect(focusFadeStyle({ ...DEFAULT_FOCUS_FADE, paragraphOpacity: 80 })).toEqual({
			'--snowflake-method-focus-paragraph-opacity': '0.8',
			'--snowflake-method-focus-area-opacity': null,
			'--snowflake-method-focus-area-inner-opacity': null,
			'--snowflake-method-focus-area-shade': null,
			'--snowflake-method-focus-area-dark': null,
			'--snowflake-method-focus-area-filter': null,
		});
	});

	it('write a dimmed area as a fainter drawing over a darker ground', () => {
		expect(focusFadeStyle({ ...DEFAULT_FOCUS_FADE, areaBrightness: 80 })).toEqual({
			'--snowflake-method-focus-paragraph-opacity': null,
			// A quarter of the area at four fifths of its brightness.
			'--snowflake-method-focus-area-opacity': '0.2',
			// What stands inside a faded part keeps the strength alone.
			'--snowflake-method-focus-area-inner-opacity': '0.25',
			// Three quarters of the ground are left to show.
			'--snowflake-method-focus-area-shade': '0.25',
			// The margins are ground with nothing over it, and lose a fifth.
			'--snowflake-method-focus-area-dark': '0.2',
			'--snowflake-method-focus-area-filter': 'brightness(0.8)',
		});
		expect(focusFadeStyle({ paragraphOpacity: 50, areaOpacity: 40, areaBrightness: 60 })).toEqual({
			'--snowflake-method-focus-paragraph-opacity': '0.5',
			'--snowflake-method-focus-area-opacity': '0.24',
			'--snowflake-method-focus-area-inner-opacity': '0.4',
			'--snowflake-method-focus-area-shade': '0.5263',
			'--snowflake-method-focus-area-dark': '0.4',
			'--snowflake-method-focus-area-filter': 'brightness(0.6)',
		});
		expect(focusAreaDimmed({ areaBrightness: 80 })).toBe(true);
		expect(focusAreaDimmed({ areaBrightness: 0 })).toBe(true);
		expect(focusAreaDimmed({ areaBrightness: 100 })).toBe(false);
		// What was never a number is the usual, which dims nothing.
		expect(focusAreaDimmed({ areaBrightness: Number.NaN })).toBe(false);
	});

	it('draw a dimmed area as the whole of it would show through a filter', () => {
		// A part's own colour and the ground behind it, light on light and dark on dark and across.
		const pairs: [number, number][] = [
			[0.87, 0.9],
			[0.12, 0.9],
			[0.9, 0.12],
			[0.2, 0.15],
			[1, 0],
			[0, 1],
		];
		for (const areaOpacity of focusFadeStops('areaOpacity')) {
			for (const areaBrightness of focusFadeStops('areaBrightness')) {
				const drawing = focusAreaDrawing({ areaOpacity, areaBrightness });
				const strength = areaOpacity / 100;
				const brightness = areaBrightness / 100;
				for (const [part, ground] of pairs) {
					// The part at its strength over the ground, and all of that at the brightness.
					const meant = brightness * (strength * part + (1 - strength) * ground);
					// What is drawn: the part fainter, over the ground under the black.
					const drawn = drawing.opacity * part + (1 - drawing.opacity) * (1 - drawing.shade) * ground;
					expect(drawn, `${String(areaOpacity)} ${String(areaBrightness)}`).toBeCloseTo(meant, 3);
					// A margin is that ground with nothing over it, and what stands in one is
					// drawn at its strength through the brightness over the margin's black.
					const margin = (1 - drawing.dark) * ground;
					expect(margin).toBeCloseTo(brightness * ground, 3);
					const standing = drawing.innerOpacity * drawing.brightness * part + (1 - drawing.innerOpacity) * margin;
					expect(standing, `${String(areaOpacity)} ${String(areaBrightness)}`).toBeCloseTo(meant, 3);
				}
				// Every number is one an opacity may be.
				for (const value of [drawing.opacity, drawing.innerOpacity, drawing.shade, drawing.dark, drawing.brightness]) {
					expect(value).toBeGreaterThanOrEqual(0);
					expect(value).toBeLessThanOrEqual(1);
				}
				// What stands inside a part keeps the strength, and over one takes the brightness.
				expect(drawing.innerOpacity).toBe(strength);
				expect(drawing.brightness).toBe(brightness);
				// At full brightness the ground is left as it was.
				if (areaBrightness === 100) expect(drawing).toMatchObject({ opacity: strength, shade: 0, dark: 0 });
			}
		}
	});

	it('write both ends of every measure, which are values like any other', () => {
		expect(focusFadeStyle({ paragraphOpacity: 0, areaOpacity: 0, areaBrightness: 0 })).toEqual({
			'--snowflake-method-focus-paragraph-opacity': '0',
			'--snowflake-method-focus-area-opacity': '0',
			'--snowflake-method-focus-area-inner-opacity': '0',
			// Nothing of the area and nothing of its ground: black.
			'--snowflake-method-focus-area-shade': '1',
			'--snowflake-method-focus-area-dark': '1',
			'--snowflake-method-focus-area-filter': 'brightness(0)',
		});
		expect(focusFadeStyle({ paragraphOpacity: 100, areaOpacity: 100, areaBrightness: 100 })).toEqual({
			'--snowflake-method-focus-paragraph-opacity': '1',
			'--snowflake-method-focus-area-opacity': '1',
			// Full brightness is where the area rests, and asks for no ground and no filter.
			'--snowflake-method-focus-area-inner-opacity': null,
			'--snowflake-method-focus-area-shade': null,
			'--snowflake-method-focus-area-dark': null,
			'--snowflake-method-focus-area-filter': null,
		});
		// An area drawn whole and dimmed has nothing of its ground to show: the black is whole.
		expect(focusAreaDrawing({ areaOpacity: 100, areaBrightness: 50 })).toEqual({
			opacity: 0.5,
			innerOpacity: 1,
			shade: 1,
			dark: 0.5,
			brightness: 0.5,
		});
		// An area not drawn at all is its ground, as bright as was asked.
		expect(focusAreaDrawing({ areaOpacity: 0, areaBrightness: 30 })).toEqual({
			opacity: 0,
			innerOpacity: 0,
			shade: 0.7,
			dark: 0.7,
			brightness: 0.3,
		});
	});

	it('write every stop as a short decimal, never a long one', () => {
		for (const areaOpacity of focusFadeStops('areaOpacity')) {
			for (const areaBrightness of focusFadeStops('areaBrightness')) {
				for (const paragraphOpacity of [0, 35, 100]) {
					const style = focusFadeStyle({ paragraphOpacity, areaOpacity, areaBrightness });
					for (const [property, said] of Object.entries(style)) {
						if (said === null) continue;
						expect(said, `${property} ${String(areaOpacity)} ${String(areaBrightness)}`).toMatch(
							/^(?:brightness\()?(?:0|1|0\.\d{1,4})\)?$/u,
						);
					}
				}
			}
		}
	});

	it('hold a measure that was never sound to its limits before writing it', () => {
		const style = focusFadeStyle({ paragraphOpacity: 250, areaOpacity: -5, areaBrightness: Number.NaN });
		expect(style).toEqual({
			'--snowflake-method-focus-paragraph-opacity': '1',
			'--snowflake-method-focus-area-opacity': '0',
			'--snowflake-method-focus-area-inner-opacity': null,
			'--snowflake-method-focus-area-shade': null,
			'--snowflake-method-focus-area-dark': null,
			'--snowflake-method-focus-area-filter': null,
		});
	});
});
