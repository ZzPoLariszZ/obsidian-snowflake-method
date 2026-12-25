/**
 * What the dressed formats are made from: a note's blocks as `exportBlocks`
 * reads them, the look the Typography settings give the page, and the sheet
 * of paper a format with pages is set on. Every dressed format is a drawing
 * of the same document under the same look, so no two of them can disagree
 * about what a note says or how its paragraphs stand.
 *
 * The look is measured where the page is drawn -- a size left at the
 * theme's has no number until a window gives it one -- and resolved here,
 * so everything past the measuring is arithmetic a test can read.
 *
 * Kept free of Obsidian types and of the DOM.
 */

import {
	SEPARATOR_LINES,
	type ExportBlock,
	type ExportScript,
	type ExportSeparator,
} from './export-prose';
import {
	firstLineIndentOf,
	fontFamilyValue,
	namedFontFaces,
	type ManuscriptPresentation,
	type ManuscriptTextAlign,
	type ManuscriptTitleAlign,
} from './manuscript-presentation';
import type { ProjectLanguage } from './types';

export const EXPORT_PAPERS = ['a4', 'letter', 'a5', 'b5'] as const;
/** The sheet a format with pages is set on. */
export type ExportPaper = (typeof EXPORT_PAPERS)[number];
export function isExportPaper(value: unknown): value is ExportPaper {
	return (EXPORT_PAPERS as readonly unknown[]).includes(value);
}

/** A sheet standing upright: its width and height, and the margin kept clear on every side, in millimetres. */
export interface PaperSheet {
	width: number;
	height: number;
	margin: number;
}

/**
 * B5 is the Japanese one, 182 by 257, which is the B5 a word processor
 * offers. The two smaller sheets keep a narrower margin, as a book's page
 * does, and the two larger keep an inch.
 */
export const PAPER_SHEETS: Readonly<Record<ExportPaper, PaperSheet>> = {
	a4: { width: 210, height: 297, margin: 25.4 },
	letter: { width: 215.9, height: 279.4, margin: 25.4 },
	a5: { width: 148, height: 210, margin: 20 },
	b5: { width: 182, height: 257, margin: 20 },
};

/** A writing set one character at a time: Chinese by its characters, Japanese by its kana, Korean by its hangul. */
export type EastAsianScript = Exclude<ExportScript, 'latin'>;

/** One note of a document: the name it goes by, and what it says. */
export interface ExportNote {
	title: string;
	/** Never empty: a note with nothing to say is left out of its document. */
	blocks: ExportBlock[];
}

/** What one dressed file holds. */
export interface ExportDocument {
	/** The name the file goes by, for a format that carries one inside itself. */
	title: string;
	/** The notes in reading order. Never empty. */
	notes: ExportNote[];
	/** What stands between two notes. */
	separator: ExportSeparator;
	/** The language the words are in, where a project says; null for a note of no project. */
	language: ProjectLanguage | null;
	/** How the writing is set: one character at a time, as Chinese, Japanese and Korean are, or in words. */
	script: ExportScript;
}

/** How one level of heading stands. */
export interface ExportHeadingLook {
	fontSize: number;
	/** One line of it. */
	lineHeight: number;
	/** What is kept clear above it. */
	before: number;
	/** What is kept clear below it, past the gap the block under it keeps above itself. */
	after: number;
	/** How heavy its face is, as CSS counts it. */
	weight: number;
	/** Whether that weight is a bold one, for a format with one switch for it. */
	bold: boolean;
	italic: boolean;
}

/**
 * How the dressed formats set their text: the Typography settings, with
 * every measure left at the theme's given the number the theme gives it.
 * Lengths are CSS pixels, as the settings count them. A format that counts
 * in points takes three quarters of each.
 */
export interface ExportLook {
	/** The font list as CSS reads it: what a page draws the text with. */
	fontFamily: string;
	/**
	 * The faces the author named, first choice first, for a format that is
	 * told one face and not a list. Empty where the font is the theme's,
	 * which no other program knows by a name.
	 */
	faces: string[];
	/**
	 * For each writing set a character at a time, the first named face that
	 * draws it, and null where none of them does and a page takes what the
	 * device has. A list often names a face for words first and one for
	 * characters after it, and a format with a place for each is told both.
	 */
	eastAsianFaces: Readonly<Record<EastAsianScript, string | null>>;
	fontSize: number;
	/** One line of a paragraph. */
	lineHeight: number;
	/** The gap between two paragraphs. */
	paragraphGap: number;
	/** How far a paragraph's first line is set in, in em. */
	indent: number;
	/** Where a paragraph's lines sit in the column. */
	align: ManuscriptTextAlign;
	/** Where a heading's lines sit in it. */
	titleAlign: ManuscriptTitleAlign;
	hyphenate: boolean;
	/** The width of the text column, for a format with no sheet of paper. */
	width: number;
	/** How heavy bold words are set, as CSS counts it. */
	boldWeight: number;
	/** The six levels of heading, the first level first. */
	headings: ExportHeadingLook[];
}

/** What a window says of one kind of text, each measure null where it would not say. */
export interface MeasuredText {
	fontSize: number | null;
	lineHeight: number | null;
	marginTop: number | null;
	marginBottom: number | null;
	weight: number | null;
	italic: boolean;
}

/** What a window says of the page as the Typography settings dress it. */
export interface MeasuredLook {
	/** The font list as the window resolved it, or the empty string. */
	fontFamily: string;
	/** The width of the text column. */
	width: number | null;
	body: MeasuredText | null;
	/** How heavy the page sets bold words. */
	boldWeight?: number | null;
	/** The levels of heading, the first level first. A level the window gave nothing for is null or missing. */
	headings: readonly (MeasuredText | null)[];
	/**
	 * Which named face draws each writing set a character at a time, as the
	 * window found by drawing. Missing or null where it could not draw.
	 */
	eastAsianFaces?: Readonly<Record<EastAsianScript, string | null>> | null;
}

/**
 * Obsidian's own theme, for where no window says: the text's size and line,
 * the column's width, each level of heading's size over the text's, each
 * level's line over its own size, and the room the first level keeps above
 * it, which the theme counts from the app's size and not from the text's.
 * Every other room around a heading is the paragraph spacing, in lines of
 * the heading's own.
 */
const THEME = {
	fontSize: 16,
	lineHeight: 1.5,
	width: 700,
	headingScale: [1.618, 1.462, 1.318, 1.188, 1.076, 1],
	headingLine: [1.2, 1.2, 1.3, 1.4, 1.5, 1.5],
	headingWeight: [700, 680, 660, 640, 620, 600],
	headingRoom: 40,
	boldWeight: 600,
} as const;

/** The weight from which a face is bold, as a word processor's one switch has it. */
const BOLD_FROM = 600;

function positive(value: number | null | undefined): number | null {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function atLeastNought(value: number | null | undefined): number | null {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

/**
 * The look the dressed formats wear: what the author set, and for what they
 * left at the theme's, what the window measured, or Obsidian's own where
 * there was no window to ask.
 *
 * A heading keeps the theme's size, weight and room above it, since the
 * settings say nothing of headings and the page shows the theme's. The room
 * under one is counted past the paragraph gap: on the page the two fall
 * into one another, and in a format that adds them up they must not be
 * counted twice.
 */
export function resolveExportLook(
	presentation: ManuscriptPresentation,
	measured: MeasuredLook | null,
): ExportLook {
	const fontSize =
		presentation.fontSize > 0
			? presentation.fontSize
			: (positive(measured?.body?.fontSize) ?? THEME.fontSize);
	const lineHeight =
		presentation.lineHeight > 0
			? presentation.lineHeight * fontSize
			: (positive(measured?.body?.lineHeight) ?? THEME.lineHeight * fontSize);
	const paragraphGap = presentation.paragraphSpacing * lineHeight;
	const headings = THEME.headingScale.map((scale, index): ExportHeadingLook => {
		const read = measured?.headings[index] ?? null;
		const size = positive(read?.fontSize) ?? scale * fontSize;
		const line = Math.max(
			size,
			positive(read?.lineHeight) ?? (THEME.headingLine[index] ?? THEME.lineHeight) * size,
		);
		const spacing = presentation.paragraphSpacing * line;
		const weight = positive(read?.weight) ?? THEME.headingWeight[index] ?? 700;
		return {
			fontSize: size,
			lineHeight: line,
			before: atLeastNought(read?.marginTop) ?? (index === 0 ? THEME.headingRoom : spacing),
			after: Math.max(0, (atLeastNought(read?.marginBottom) ?? spacing) - paragraphGap),
			weight,
			bold: weight >= BOLD_FROM,
			italic: read?.italic ?? false,
		};
	});
	const resolved = measured?.fontFamily.trim() ?? '';
	const typed = fontFamilyValue(presentation.fontFamily);
	const faces = namedFontFaces(presentation.fontFamily);
	// Where no window drew, the first face stands for every writing, as it
	// does for words.
	const first = faces[0] ?? null;
	return {
		fontFamily: resolved.length > 0 ? resolved : typed.length > 0 ? typed : 'sans-serif',
		faces,
		eastAsianFaces: measured?.eastAsianFaces ?? { cjk: first, kana: first, hangul: first },
		fontSize,
		lineHeight,
		paragraphGap,
		// The page's own rule: centred and far-side text takes no indent.
		indent: firstLineIndentOf(presentation),
		align: presentation.textAlign,
		titleAlign: presentation.titleAlign,
		hyphenate: presentation.hyphenation,
		width:
			presentation.contentWidth > 0
				? presentation.contentWidth
				: (positive(measured?.width) ?? THEME.width),
		boldWeight: positive(measured?.boldWeight) ?? THEME.boldWeight,
		headings,
	};
}

/** What markup cannot carry at all: taken out, since no escape says them. */
const UNSAYABLE = /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;

/** Words as they stand between two tags, in XML and in HTML alike. */
export function markupText(text: string): string {
	return text
		.replace(UNSAYABLE, '')
		.replace(/&/gu, '&amp;')
		.replace(/</gu, '&lt;')
		.replace(/>/gu, '&gt;');
}

/** Words as they stand inside an attribute's double quotes. */
export function markupAttribute(text: string): string {
	return markupText(text).replace(/"/gu, '&quot;');
}

/** The tag each of the project's languages goes by in a file that names its language. */
const LANGUAGE_TAGS: Readonly<Record<ProjectLanguage, string>> = {
	en: 'en-US',
	'zh-CN': 'zh-CN',
	'zh-TW': 'zh-TW',
	ja: 'ja-JP',
	ko: 'ko-KR',
	fr: 'fr-FR',
	de: 'de-DE',
	es: 'es-ES',
};

/**
 * The language a document's words are in, as a file names it, or null where
 * nothing says. A note of no project says its language only where its own
 * letters do: kana is Japanese and hangul is Korean, and characters alone
 * could be any of three.
 */
export function exportLanguageTag(
	language: ProjectLanguage | null,
	script: ExportScript,
): string | null {
	if (language !== null) return LANGUAGE_TAGS[language];
	if (script === 'kana') return LANGUAGE_TAGS.ja;
	if (script === 'hangul') return LANGUAGE_TAGS.ko;
	return null;
}

/**
 * The indent an author typed, as a dressed format keeps it. The spaces a
 * page lets fall at the head of a line are dropped, as the page drops them,
 * and the wide ones an author sets a paragraph in with are kept as typed.
 */
export function dressedLead(lead: string): string {
	return lead.replace(/[ \t]/gu, '');
}

/**
 * The line a separator sets between two notes of a dressed file: its marks,
 * nothing for a blank line, and null for a new page, which is no line.
 */
export function separatorLine(separator: ExportSeparator): string | null {
	if (separator === 'page') return null;
	return separator === 'blank' ? '' : SEPARATOR_LINES[separator];
}
