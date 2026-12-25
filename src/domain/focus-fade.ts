/**
 * How far focus mode steps things back, which is the author's to set: the
 * paragraphs around the one being written, and the area around the column
 * of text, which is the page's own header, bar and margins and the rest of
 * the app. A paragraph has one measure, how strongly it still stands. The
 * area has two: how strongly it stands, and how bright.
 *
 * Each is told in the hundred, as a slider shows it, and reaches the
 * stylesheet on a window's body as properties the fades read. A measure left
 * where it was before anything was chosen writes nothing at all, and the
 * stylesheet's own number stands.
 *
 * Kept free of Obsidian types and of the DOM.
 */

/** The measures of the fades that an author sets. */
export type FocusFadeMeasure = 'paragraphOpacity' | 'areaOpacity' | 'areaBrightness';

export const FOCUS_FADE_MEASURES: readonly FocusFadeMeasure[] = [
	'paragraphOpacity',
	'areaOpacity',
	'areaBrightness',
];

/** The fades as they are set, each in the hundred. */
export type FocusFade = Record<FocusFadeMeasure, number>;

/**
 * What each measure may be, the step a slider moves it by, and what it is
 * where nothing sound was kept, which is what the fades were before they
 * could be set. Every measure is a whole number, and a slider stops at
 * each of them, so a fade is set without steps to be seen. At nought a
 * thing is not seen at all, or is black, and at a hundred it is not faded,
 * or not dimmed.
 */
export const FOCUS_FADE_LIMITS: Readonly<
	Record<FocusFadeMeasure, { min: number; max: number; step: number; fallback: number }>
> = {
	paragraphOpacity: { min: 0, max: 100, step: 1, fallback: 35 },
	areaOpacity: { min: 0, max: 100, step: 1, fallback: 25 },
	areaBrightness: { min: 0, max: 100, step: 1, fallback: 100 },
};

/** The fades where the author has chosen nothing. */
export const DEFAULT_FOCUS_FADE: FocusFade = {
	paragraphOpacity: FOCUS_FADE_LIMITS.paragraphOpacity.fallback,
	areaOpacity: FOCUS_FADE_LIMITS.areaOpacity.fallback,
	areaBrightness: FOCUS_FADE_LIMITS.areaBrightness.fallback,
};

/** Whether a value is one a measure may have: a whole number inside its limits. */
export function isFocusFadeMeasure(measure: FocusFadeMeasure, value: unknown): value is number {
	const { min, max } = FOCUS_FADE_LIMITS[measure];
	return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

/** A measure as it is kept: the nearest whole number inside its limits, or its fallback for anything that is no number. */
export function focusFadeMeasure(measure: FocusFadeMeasure, value: unknown): number {
	const { min, max, fallback } = FOCUS_FADE_LIMITS[measure];
	if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
	return Math.min(max, Math.max(min, Math.round(value)));
}

/** Every value a slider gives a measure, least first. */
export function focusFadeStops(measure: FocusFadeMeasure): number[] {
	const { min, max, step } = FOCUS_FADE_LIMITS[measure];
	const stops: number[] = [];
	for (let stop = min; stop <= max; stop += step) stops.push(stop);
	return stops;
}

/** A measure in words: parts in the hundred, written the same in every language. */
export function focusFadeText(value: number): string {
	return `${String(value)}%`;
}

/**
 * How the area is drawn so that it stands at a strength and at a brightness
 * at once. A part of it drawn at strength `a` over the window's ground shows
 * `a` of itself and the rest of the ground, and at brightness `y` it is to
 * show `y` of all that. A filter would do it, and would also make the part
 * the frame of whatever is fixed inside it, which moves a piece of the app's
 * own. So it is done with what the fade already uses: the same part drawn
 * fainter, at `a` times `y`, over a ground darkened to `y (1 - a) / (1 - a y)`
 * of itself, which comes to the same thing at every point. A ground is
 * darkened by black laid over it.
 *
 * What stands inside a part drawn so, or over one, has its darkening behind
 * it already: it keeps the strength alone, and where it stands over one it
 * takes the brightness as its own filter.
 *
 * The page's own margins are part of the area and are ground with nothing
 * over them, so they are darkened to `y` of themselves and no further.
 * What stands in them keeps the strength alone and takes the brightness as
 * a filter, as a part over another does.
 */
export interface FocusAreaDrawing {
	/** How strongly a part of the area is drawn over the darkened ground. */
	opacity: number;
	/** How strongly a part is drawn that stands inside or over another. */
	innerOpacity: number;
	/** How strong the black over the ground is: nought leaves it as it was. */
	shade: number;
	/** How strong the black is over ground that nothing covers. */
	dark: number;
	/** How bright a part is that stands over another: one leaves it as it was. */
	brightness: number;
}

/** A number as the stylesheet reads it, to four places and no further. */
function rounded(value: number): number {
	return Math.round(value * 10000) / 10000;
}

/** The area's two measures as its drawing. */
export function focusAreaDrawing(
	fade: Pick<FocusFade, 'areaOpacity' | 'areaBrightness'>,
): FocusAreaDrawing {
	const strength = focusFadeMeasure('areaOpacity', fade.areaOpacity) / 100;
	const brightness = focusFadeMeasure('areaBrightness', fade.areaBrightness) / 100;
	const opacity = strength * brightness;
	// A part drawn whole hides its ground, and one at full brightness asks
	// for none darker: there the ground stays as it was.
	const ground = opacity < 1 ? (brightness * (1 - strength)) / (1 - opacity) : 1;
	return {
		opacity: rounded(opacity),
		innerOpacity: strength,
		shade: brightness < 1 ? rounded(1 - ground) : 0,
		dark: rounded(1 - brightness),
		brightness,
	};
}

/** Whether the author dimmed the area, which is when its ground is darkened. */
export function focusAreaDimmed(fade: Pick<FocusFade, 'areaBrightness'>): boolean {
	return (
		focusFadeMeasure('areaBrightness', fade.areaBrightness) <
		FOCUS_FADE_LIMITS.areaBrightness.max
	);
}

/**
 * The properties a window's body carries the fades in: the paragraphs'
 * strength, and the area's drawing. Each is a number its rule reads but the
 * last, which is a whole filter, so that a body that carries none asks for
 * no filter and nothing is drawn through one that changes nothing.
 */
export const FOCUS_FADE_PROPERTIES = {
	paragraphOpacity: '--snowflake-method-focus-paragraph-opacity',
	areaOpacity: '--snowflake-method-focus-area-opacity',
	areaInnerOpacity: '--snowflake-method-focus-area-inner-opacity',
	areaShade: '--snowflake-method-focus-area-shade',
	areaDark: '--snowflake-method-focus-area-dark',
	areaFilter: '--snowflake-method-focus-area-filter',
} as const;

/**
 * The fades as a window's body wears them: every property with its value,
 * or with null where the stylesheet's own number is the one that stands. An
 * area nobody dimmed is drawn at its strength and says nothing else.
 */
export function focusFadeStyle(fade: FocusFade): Record<string, string | null> {
	const paragraphs = focusFadeMeasure('paragraphOpacity', fade.paragraphOpacity);
	const area = focusAreaDrawing(fade);
	const dimmed = focusAreaDimmed(fade);
	const rests =
		!dimmed &&
		focusFadeMeasure('areaOpacity', fade.areaOpacity) === FOCUS_FADE_LIMITS.areaOpacity.fallback;
	return {
		[FOCUS_FADE_PROPERTIES.paragraphOpacity]:
			paragraphs === FOCUS_FADE_LIMITS.paragraphOpacity.fallback ? null : String(paragraphs / 100),
		[FOCUS_FADE_PROPERTIES.areaOpacity]: rests ? null : String(area.opacity),
		[FOCUS_FADE_PROPERTIES.areaInnerOpacity]: dimmed ? String(area.innerOpacity) : null,
		[FOCUS_FADE_PROPERTIES.areaShade]: dimmed ? String(area.shade) : null,
		[FOCUS_FADE_PROPERTIES.areaDark]: dimmed ? String(area.dark) : null,
		[FOCUS_FADE_PROPERTIES.areaFilter]: dimmed ? `brightness(${String(area.brightness)})` : null,
	};
}
