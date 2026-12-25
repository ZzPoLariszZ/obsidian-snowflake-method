/**
 * How the manuscript stream is dressed: the typography both halves of the page
 * share, the ground the page stands on in each of Obsidian's two modes, and
 * the guide lines drawn under the text.
 *
 * Kept free of the DOM so the contract between the settings and the
 * stylesheet can be read here and pinned by tests. Every value becomes a
 * custom property on the stream's root, which styles.css reads with the
 * theme's own variable as its fallback -- so a value left at the theme's
 * renders exactly as the theme would, and the rendered half and the editing
 * half read the same numbers from the same place.
 */

import { foldName } from './names';

export type ManuscriptGuide = 'none' | 'solid' | 'dashed';

export const MANUSCRIPT_GUIDES: readonly ManuscriptGuide[] = [
	'none',
	'solid',
	'dashed',
];

export function isManuscriptGuide(value: unknown): value is ManuscriptGuide {
	return (MANUSCRIPT_GUIDES as readonly unknown[]).includes(value);
}

/**
 * How paragraphs sit in the column: ragged on one side, centred, ragged on
 * the other, or justified. `start` and `end` are the two sides as the
 * writing runs, which the settings call left and right: what they are for a
 * manuscript written left to right, and the other way round for one that is
 * not.
 */
export type ManuscriptTextAlign = 'start' | 'center' | 'end' | 'justify';

/** In the order the settings offer them, as a word processor's bar has them. */
export const MANUSCRIPT_TEXT_ALIGNS: readonly ManuscriptTextAlign[] = [
	'start',
	'center',
	'end',
	'justify',
];

export function isManuscriptTextAlign(value: unknown): value is ManuscriptTextAlign {
	return (MANUSCRIPT_TEXT_ALIGNS as readonly unknown[]).includes(value);
}

/**
 * How a title sits in the column: a heading of the text, and the name a
 * note shows above it. A title is a line or two, which justifying would
 * leave as it stands, so the three sides are all there is to choose.
 */
export type ManuscriptTitleAlign = 'start' | 'center' | 'end';

export const MANUSCRIPT_TITLE_ALIGNS: readonly ManuscriptTitleAlign[] = [
	'start',
	'center',
	'end',
];

export function isManuscriptTitleAlign(value: unknown): value is ManuscriptTitleAlign {
	return (MANUSCRIPT_TITLE_ALIGNS as readonly unknown[]).includes(value);
}

/**
 * How far the dress reaches: the stream alone, which always wears it, or
 * with it every note of a Snowflake project, or every note in the vault,
 * when opened in a tab of Obsidian's own.
 */
export type PresentationScope = 'stream' | 'project' | 'vault';

export const PRESENTATION_SCOPES: readonly PresentationScope[] = [
	'stream',
	'project',
	'vault',
];

export const DEFAULT_PRESENTATION_SCOPE: PresentationScope = 'project';

export function isPresentationScope(value: unknown): value is PresentationScope {
	return (PRESENTATION_SCOPES as readonly unknown[]).includes(value);
}

export function sanitizePresentationScope(value: unknown): PresentationScope {
	return isPresentationScope(value) ? value : DEFAULT_PRESENTATION_SCOPE;
}

/**
 * How far the page's ground reaches: as far as the typography does and no
 * further, or over everything the plugin draws as well -- its views and
 * their tabs, its dialogs and the panels it hangs over the page -- or over
 * the whole of Obsidian.
 */
export type TintScope = 'typography' | 'snowflake' | 'obsidian';

export const TINT_SCOPES: readonly TintScope[] = ['typography', 'snowflake', 'obsidian'];

export const DEFAULT_TINT_SCOPE: TintScope = 'typography';

export function isTintScope(value: unknown): value is TintScope {
	return (TINT_SCOPES as readonly unknown[]).includes(value);
}

export function sanitizeTintScope(value: unknown): TintScope {
	return isTintScope(value) ? value : DEFAULT_TINT_SCOPE;
}

/** The classes a window's body wears for each reach the ground has, by mode. */
export const TINT_REACH_CLASSES = {
	typographyLight: 'snowflake-method-tint-typography-light',
	typographyDark: 'snowflake-method-tint-typography-dark',
	snowflakeLight: 'snowflake-method-tint-snowflake-light',
	snowflakeDark: 'snowflake-method-tint-snowflake-dark',
	obsidianLight: 'snowflake-method-tint-obsidian-light',
	obsidianDark: 'snowflake-method-tint-obsidian-dark',
} as const;

/**
 * What a window's body carries for the page's ground: the tint of each mode,
 * and a class for each reach it has in that mode. The typography's reach
 * comes with any tint, at every scope: the stream, the dressed notes and the
 * tabs over both, which stand outside their leaves, take the tint from the
 * body. Past it, the plugin's interface or the whole app, as the scope says.
 * A mode left at the theme's ground carries neither, so the stylesheet reads
 * a tint only under a class that says there is one.
 */
export function tintReach(
	scope: TintScope,
	look: Pick<ManuscriptPresentation, 'tintLight' | 'tintDark'>,
): PresentationStyle {
	const light = look.tintLight.length > 0;
	const dark = look.tintDark.length > 0;
	return {
		properties: {
			[PRESENTATION_PROPERTIES.tintLight]: light ? look.tintLight : null,
			[PRESENTATION_PROPERTIES.tintDark]: dark ? look.tintDark : null,
		},
		classes: {
			[TINT_REACH_CLASSES.typographyLight]: light,
			[TINT_REACH_CLASSES.typographyDark]: dark,
			[TINT_REACH_CLASSES.snowflakeLight]: light && scope === 'snowflake',
			[TINT_REACH_CLASSES.snowflakeDark]: dark && scope === 'snowflake',
			[TINT_REACH_CLASSES.obsidianLight]: light && scope === 'obsidian',
			[TINT_REACH_CLASSES.obsidianDark]: dark && scope === 'obsidian',
		},
	};
}

/** Where a note stands, as far as the scope cares. */
export interface NoteStanding {
	/** Inside a Snowflake project's folder. */
	inProject: boolean;
	/** Inside that project's manuscript folder, or the draft the project links to. */
	inManuscript: boolean;
}

/**
 * Whether a note at a standing wears the dress under a scope. The stream
 * dresses itself, so its scope reaches no note in a tab of the app's own. A
 * project's notes include the draft it links to from outside its folder,
 * and a note outside every project is reached by the vault alone.
 */
export function noteWearsPresentation(
	scope: PresentationScope,
	standing: NoteStanding,
): boolean {
	switch (scope) {
		case 'stream':
			return false;
		case 'project':
			return standing.inProject || standing.inManuscript;
		case 'vault':
			return true;
	}
}

export interface ManuscriptPresentation {
	/** A font list as the author typed it; empty for the theme's text font. */
	fontFamily: string;
	/** Pixels; 0 for the theme's text size. */
	fontSize: number;
	/** Unitless; 0 for the theme's line height. */
	lineHeight: number;
	/** Pixels of text column; 0 for the width Obsidian gives a note. */
	contentWidth: number;
	/** The gap between paragraphs, in lines of the line height. */
	paragraphSpacing: number;
	/** How far the first line of a paragraph is set in, in em. */
	firstLineIndent: number;
	/** How the headings sit in the column, and a note's name above its text. */
	titleAlign: ManuscriptTitleAlign;
	textAlign: ManuscriptTextAlign;
	/** Long words broken at line ends with a hyphen, from the browser's dictionary. */
	hyphenation: boolean;
	/** The page's color in light mode: '' for the theme's, else #rrggbb. */
	tintLight: string;
	/** The page's color in dark mode: '' for the theme's, else #rrggbb. */
	tintDark: string;
	guide: ManuscriptGuide;
}

export const DEFAULT_MANUSCRIPT_PRESENTATION: Readonly<ManuscriptPresentation> = {
	fontFamily: '',
	fontSize: 0,
	lineHeight: 0,
	contentWidth: 0,
	// One blank line, which is what the editor has always shown between
	// paragraphs; the page is brought to match it rather than the other way
	// round, because the editor is where the author feels a jump.
	paragraphSpacing: 1,
	firstLineIndent: 0,
	// Where every theme puts a heading, so a page nobody has touched reads
	// as it always did.
	titleAlign: 'start',
	textAlign: 'justify',
	hyphenation: false,
	tintLight: '',
	tintDark: '',
	guide: 'none',
};

export interface ManuscriptTint {
	hex: string;
	/** The name the settings page calls it by, as an i18n key suffix. */
	name: string;
}

/** The tints offered for each mode, besides the theme's own and any color. */
export const MANUSCRIPT_TINTS: {
	readonly light: readonly ManuscriptTint[];
	readonly dark: readonly ManuscriptTint[];
} = {
	light: [
		{ hex: '#c7e0c7', name: 'sageGreen' },
		{ hex: '#e5d8be', name: 'parchmentBeige' },
		{ hex: '#d3deeb', name: 'mistBlue' },
		{ hex: '#f0dde1', name: 'mistPink' },
	],
	dark: [
		{ hex: '#202e47', name: 'midnightBlue' },
		{ hex: '#4f555d', name: 'slateGray' },
		{ hex: '#60406b', name: 'plumPurple' },
		{ hex: '#2d2e61', name: 'indigoBlue' },
	],
};

/**
 * What each number may be. Out-of-range values clamp rather than fall back,
 * so a value that worked yesterday never silently becomes the default.
 */
export const PRESENTATION_LIMITS = {
	fontSize: { min: 12, max: 72 },
	lineHeight: { min: 1.4, max: 3 },
	// Down to a column a few characters wide: a narrow strip beside a
	// reference, a poem's measure, a phone's line tried on a desk.
	contentWidth: { min: 120, max: 2000 },
	// Never below a quarter of a line: the editing surface must keep a blank
	// editor line the caret can stand on, and the page keeps the same gap.
	paragraphSpacing: { min: 0.25, max: 3 },
	firstLineIndent: { min: 0, max: 6 },
} as const;

/** Every whole number from one end to the other, both ends among them, least first. */
export function wholeStops(from: number, to: number): number[] {
	const stops: number[] = [];
	for (let stop = Math.ceil(from); stop <= to; stop += 1) stops.push(stop);
	return stops;
}

/**
 * The stops the sliders offer, every one of them a size the page can take.
 * The theme's own is not among them: it is what the button beside the slider
 * puts back, so the rail is a range of real values from end to end.
 *
 * The width has no steps to speak of: its rail stops at every pixel from
 * the narrowest column to the widest the rail reaches, so the column
 * follows the handle wherever it is let go.
 */
export const FONT_SIZE_STOPS: readonly number[] = [
	12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 24, 26, 28, 30, 32, 36, 40, 44, 48,
	56, 64, 72,
];
export const LINE_HEIGHT_STOPS: readonly number[] = [
	1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 3,
];
/** How far the width's rail reaches. A wider column is kept where it was set by hand. */
export const CONTENT_WIDTH_RAIL_MAX = 1200;
export const CONTENT_WIDTH_STOPS: readonly number[] = wholeStops(
	PRESENTATION_LIMITS.contentWidth.min,
	CONTENT_WIDTH_RAIL_MAX,
);

/**
 * The theme's own variable behind each measure that may be left at it -- the
 * same fallback styles.css reads. A slider whose setting is the theme's has
 * no stop of its own to stand on, so it starts its handle at the stop nearest
 * what the theme is already doing.
 */
export const PRESENTATION_THEME_VARS = {
	fontSize: '--font-text-size',
	lineHeight: '--line-height-normal',
	contentWidth: '--file-line-width',
} as const;
export const PARAGRAPH_SPACING_STOPS: readonly number[] = [
	0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2,
];
export const FIRST_LINE_INDENT_STOPS: readonly number[] = [
	0, 0.5, 1, 1.5, 2, 2.5, 3, 4,
];

/** The slider index whose stop is nearest the value; the first on a tie. */
export function nearestStop(stops: readonly number[], value: number): number {
	let best = 0;
	let distance = Number.POSITIVE_INFINITY;
	stops.forEach((stop, index) => {
		const apart = Math.abs(stop - value);
		if (apart < distance) {
			distance = apart;
			best = index;
		}
	});
	return best;
}

/** A finite number held inside the limit; anything else is the fallback. */
export function numberIn(
	value: unknown,
	min: number,
	max: number,
	fallback: number,
): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
	return Math.min(max, Math.max(min, value));
}

/**
 * A size that may also be the theme's: zero (or less) means the theme's, any
 * other number is held inside the limit, and what is not a number at all is
 * the fallback.
 */
export function sizeOrTheme(
	value: unknown,
	min: number,
	max: number,
	fallback: number,
): number {
	if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
	// Zero and below is the theme's own, which is outside the range rather than
	// at the bottom of it; everything else is held to the range in one place.
	if (value <= 0) return 0;
	return numberIn(value, min, max, fallback);
}

export function sanitizeFontSize(value: unknown): number {
	const { min, max } = PRESENTATION_LIMITS.fontSize;
	return sizeOrTheme(value, min, max, DEFAULT_MANUSCRIPT_PRESENTATION.fontSize);
}

export function sanitizeLineHeight(value: unknown): number {
	const { min, max } = PRESENTATION_LIMITS.lineHeight;
	return sizeOrTheme(value, min, max, DEFAULT_MANUSCRIPT_PRESENTATION.lineHeight);
}

export function sanitizeContentWidth(value: unknown): number {
	const { min, max } = PRESENTATION_LIMITS.contentWidth;
	return sizeOrTheme(
		value,
		min,
		max,
		DEFAULT_MANUSCRIPT_PRESENTATION.contentWidth,
	);
}

export function sanitizeParagraphSpacing(value: unknown): number {
	const { min, max } = PRESENTATION_LIMITS.paragraphSpacing;
	return numberIn(
		value,
		min,
		max,
		DEFAULT_MANUSCRIPT_PRESENTATION.paragraphSpacing,
	);
}

export function sanitizeFirstLineIndent(value: unknown): number {
	const { min, max } = PRESENTATION_LIMITS.firstLineIndent;
	return numberIn(
		value,
		min,
		max,
		DEFAULT_MANUSCRIPT_PRESENTATION.firstLineIndent,
	);
}

/**
 * The first-line indent a page of this alignment wears. An indent marks a
 * paragraph's start along the edge its lines begin at, so it belongs to
 * text that begins there, flush or justified. Centred, the same blank
 * measure pushes the first line off the middle, by half its width and in
 * plain sight under a centred title; set to the far side it only shortens
 * that line. Both take none, and the setting keeps its number for the day
 * the text goes back.
 */
export function firstLineIndentOf(
	look: Pick<ManuscriptPresentation, 'firstLineIndent' | 'textAlign'>,
): number {
	return look.textAlign === 'center' || look.textAlign === 'end'
		? 0
		: look.firstLineIndent;
}

const HEX_COLOR = /^#[0-9a-f]{6}$/iu;

/** A six-digit hex color, lowercased; anything else is the theme's own. */
export function sanitizeTint(value: unknown): string {
	if (typeof value !== 'string') return '';
	const trimmed = value.trim();
	return HEX_COLOR.test(trimmed) ? trimmed.toLowerCase() : '';
}

export function sanitizeGuide(value: unknown): ManuscriptGuide {
	return isManuscriptGuide(value) ? value : DEFAULT_MANUSCRIPT_PRESENTATION.guide;
}

export function sanitizeTextAlign(value: unknown): ManuscriptTextAlign {
	return isManuscriptTextAlign(value)
		? value
		: DEFAULT_MANUSCRIPT_PRESENTATION.textAlign;
}

export function sanitizeTitleAlign(value: unknown): ManuscriptTitleAlign {
	return isManuscriptTitleAlign(value)
		? value
		: DEFAULT_MANUSCRIPT_PRESENTATION.titleAlign;
}

export function sanitizeHyphenation(value: unknown): boolean {
	return typeof value === 'boolean'
		? value
		: DEFAULT_MANUSCRIPT_PRESENTATION.hyphenation;
}

/** How long a font list may be as typed. */
const FONT_FAMILY_LENGTH = 120;

/**
 * A font list as the author typed it, with only what a font name can carry:
 * letters, digits, spaces, commas, hyphens, underscores and full stops. Quotes
 * are dropped rather than kept, because the style is what quotes each name
 * (see `fontFamilyValue`), and the characters that end or break a
 * declaration never get as far as the page.
 */
export function sanitizeFontFamily(value: unknown): string {
	if (typeof value !== 'string') return '';
	return value
		.replace(/\s+/gu, ' ')
		.replace(/[^\p{L}\p{M}\p{N} ,\-_.]/gu, '')
		.split(',')
		.map((part) => part.trim())
		.filter((part) => part.length > 0)
		.join(', ')
		.slice(0, FONT_FAMILY_LENGTH)
		.trim();
}

/** How many faces the picker keeps at the top of its list. */
export const RECENT_FONT_LIMIT = 6;

/**
 * The faces most recently set, newest first, for the top of the font list.
 * A face already in the list moves to the front rather than joining twice,
 * and the theme's own is not a face and is never remembered.
 */
export function rememberFontFamily(
	recent: readonly string[],
	family: string,
	limit: number = RECENT_FONT_LIMIT,
): string[] {
	const chosen = sanitizeFontFamily(family);
	const chosenKey = foldName(chosen);
	const kept = sanitizeRecentFonts(recent).filter(
		(name) => foldName(name) !== chosenKey,
	);
	if (chosen.length === 0) return kept.slice(0, limit);
	return [chosen, ...kept].slice(0, limit);
}

/** A stored list of faces: each as a font list is written, without repeats. */
export function sanitizeRecentFonts(value: unknown): string[] {
	if (!Array.isArray(value)) return [];
	const seen = new Set<string>();
	const kept: string[] = [];
	for (const entry of value) {
		const name = sanitizeFontFamily(entry);
		// The domain's own comparison form, which composes as well as folds:
		// a face named with combining accents is one face, not two rows of the
		// same six that look identical.
		const key = foldName(name);
		if (name.length === 0 || seen.has(key)) continue;
		seen.add(key);
		kept.push(name);
	}
	return kept.slice(0, RECENT_FONT_LIMIT);
}

/** The generic family keywords, which mean nothing in quotes. */
const GENERIC_FAMILIES = new Set([
	'serif',
	'sans-serif',
	'monospace',
	'cursive',
	'fantasy',
	'system-ui',
	'ui-serif',
	'ui-sans-serif',
	'ui-monospace',
	'ui-rounded',
	'emoji',
	'math',
	'fangsong',
]);

/**
 * The font list as CSS reads it: every name quoted, so a name with a space
 * or a leading digit is still one name, and the generic keywords left bare.
 * Empty when nothing usable was typed.
 */
export function fontFamilyValue(fontFamily: string): string {
	return sanitizeFontFamily(fontFamily)
		.split(',')
		.map((part) => part.trim())
		.filter((part) => part.length > 0)
		.map((part) =>
			GENERIC_FAMILIES.has(part.toLowerCase()) ? part.toLowerCase() : `"${part}"`,
		)
		.join(', ');
}

/**
 * The faces a font list names, first choice first, with the generic
 * keywords left out: what a program that is told one face at a time, and
 * knows nothing of a list, can be given.
 */
export function namedFontFaces(fontFamily: string): string[] {
	return sanitizeFontFamily(fontFamily)
		.split(',')
		.map((part) => part.trim())
		.filter((part) => part.length > 0 && !GENERIC_FAMILIES.has(part.toLowerCase()));
}

/** The custom properties styles.css reads, by name. */
export const PRESENTATION_PROPERTIES = {
	font: '--snowflake-method-manuscript-font',
	fontSize: '--snowflake-method-manuscript-font-size',
	lineHeight: '--snowflake-method-manuscript-line-height',
	width: '--snowflake-method-manuscript-width',
	paragraphSpacing: '--snowflake-method-manuscript-paragraph-spacing',
	indent: '--snowflake-method-manuscript-indent',
	align: '--snowflake-method-manuscript-align',
	titleAlign: '--snowflake-method-manuscript-title-align',
	hyphens: '--snowflake-method-manuscript-hyphens',
	tintLight: '--snowflake-method-manuscript-tint-light',
	tintDark: '--snowflake-method-manuscript-tint-dark',
} as const;

/**
 * Worn by a page whose titles the typography sits somewhere: the stream's
 * root, and a dressed note. With the titles left where they were nothing
 * wears it and the stylesheet says nothing of where a title stands, so a
 * theme or a snippet that centres its headings is left to.
 */
export const TITLE_ALIGNED_CLASS = 'is-title-aligned';

export interface PresentationStyle {
	/** Custom property values for the stream's root; null takes one off. */
	properties: Record<string, string | null>;
	/** Modifier classes on the stream's root, on or off. */
	classes: Record<string, boolean>;
}

/**
 * The whole contract between a presentation and the stylesheet. A property
 * left null is removed from the root, and the stylesheet then reads the
 * theme's own variable in its place.
 */
export function presentationStyle(look: ManuscriptPresentation): PresentationStyle {
	const family = fontFamilyValue(look.fontFamily);
	return {
		properties: {
			// The theme's text font closes the list, so a face this machine
			// does not have falls back to the theme's rather than the browser's.
			[PRESENTATION_PROPERTIES.font]:
				family.length > 0 ? `${family}, var(--font-text)` : null,
			[PRESENTATION_PROPERTIES.fontSize]:
				look.fontSize > 0 ? `${String(look.fontSize)}px` : null,
			[PRESENTATION_PROPERTIES.lineHeight]:
				look.lineHeight > 0 ? String(look.lineHeight) : null,
			// The setting is the width of the text column; the segment's box
			// carries a column of padding on each side inside its max-width.
			[PRESENTATION_PROPERTIES.width]:
				look.contentWidth > 0 ? `${String(look.contentWidth)}px` : null,
			[PRESENTATION_PROPERTIES.paragraphSpacing]: String(look.paragraphSpacing),
			[PRESENTATION_PROPERTIES.indent]: `${String(firstLineIndentOf(look))}em`,
			// The stylesheet falls back to the start of the line for the text,
			// and to manual hyphens, so each is only ever written when it says
			// something else. Where the titles sit is written the same way, and
			// read only under the class below. The values are the stylesheet's
			// own words for the four alignments.
			[PRESENTATION_PROPERTIES.align]:
				look.textAlign === 'start' ? null : look.textAlign,
			[PRESENTATION_PROPERTIES.titleAlign]:
				look.titleAlign === 'start' ? null : look.titleAlign,
			[PRESENTATION_PROPERTIES.hyphens]: look.hyphenation ? 'auto' : null,
			[PRESENTATION_PROPERTIES.tintLight]:
				look.tintLight.length > 0 ? look.tintLight : null,
			[PRESENTATION_PROPERTIES.tintDark]:
				look.tintDark.length > 0 ? look.tintDark : null,
		},
		classes: {
			'is-guide-solid': look.guide === 'solid',
			'is-guide-dashed': look.guide === 'dashed',
			[TITLE_ALIGNED_CLASS]: look.titleAlign !== 'start',
		},
	};
}

/** One string per distinct look, so a view can tell a change from a repeat. */
export function presentationShape(look: ManuscriptPresentation): string {
	// Read off what the page is actually given rather than from a second list of
	// the fields. The list had to be kept in step with the interface by hand, and
	// nothing would have said if it were not: a field added to the dress but
	// forgotten here would leave the page never noticing that field change. This
	// cannot fall behind, and it is the sharper question besides -- two looks that
	// produce the same properties and classes are the same look, whatever numbers
	// they were written with.
	const style = presentationStyle(look);
	return [
		...Object.entries(style.properties).map(
			([name, value]) => `${name}:${value ?? ''}`,
		),
		...Object.entries(style.classes).map(
			([name, on]) => `${name}:${on ? '1' : '0'}`,
		),
	].join('|');
}
