/**
 * A document as a Word file: the parts a `.docx` is made of, written by
 * hand as the format's own XML, and zipped.
 *
 * The file says what the page says. Paragraphs are one style, the file's
 * Normal, which carries the Typography settings: the face, the size, the
 * line, the gap between paragraphs, the first line's indent and the
 * alignment. Headings are Word's own six, so its outline and its table of
 * contents list them, at the sizes the page shows. A line the author broke
 * inside a paragraph is a line break inside the paragraph, as the page
 * draws it, and bold and italic words stay bold and italic. Nothing else
 * is dressed.
 *
 * Three things are set that a first reading would not expect:
 *
 * - A paragraph's line is an exact height, the size times the line height,
 *   as it is on the page. Word's own single line is taller for some faces
 *   than for others, so anything counted in its lines would not match.
 * - The gap between two blocks is all above the lower one. Word adds the
 *   room under one paragraph to the room above the next where a page lets
 *   them fall into one another, so the room is kept on one side only.
 * - A line that ends in a break is not stretched to the margin. Word does
 *   that by default in a justified paragraph, and a short line of Chinese
 *   spread across the page is not what the page shows.
 *
 * Kept free of Obsidian types and of the DOM.
 */

import {
	PAPER_SHEETS,
	dressedLead,
	exportLanguageTag,
	markupAttribute,
	markupText,
	separatorLine,
	type EastAsianScript,
	type ExportDocument,
	type ExportHeadingLook,
	type ExportLook,
	type ExportPaper,
} from './export-document';
import type { ExportBlock, ExportLine, ExportRun } from './export-prose';
import { zipArchive, type ZipDeflate, type ZipEntry } from './zip';

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const WORD = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const WORD_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml';

/** A length of the page in Word's twentieths of a point. */
const twips = (pixels: number): number => Math.round(pixels * 15);
/** A size of type in Word's half points, never smaller than one point. */
const halfPoints = (pixels: number): number => Math.max(2, Math.round(pixels * 1.5));
/** A length of paper in twentieths of a point. */
const paperTwips = (millimetres: number): number => Math.round((millimetres / 25.4) * 1440);

/**
 * The language of the text, as Word asks it: one for writing set in words
 * and one for writing set a character at a time.
 */
function languageXml(document: ExportDocument): string {
	const tag = exportLanguageTag(document.language, document.script);
	if (tag === null) return '';
	return document.script === 'latin'
		? `<w:lang w:val="${tag}"/>`
		: `<w:lang w:val="en-US" w:eastAsia="${tag}"/>`;
}

/**
 * Tells Word to set a mark that either kind of text may claim -- a curly
 * quote, a dash, an ellipsis -- as the characters around it are set. Left
 * unsaid, Word draws the quotes of a Chinese dialogue from its Latin face,
 * half as wide as the line they stand in.
 */
const EAST_ASIAN_HINT = '<w:rFonts w:hint="eastAsia"/>';

/**
 * What Word keeps as an element of its own and never as a character of the
 * text: a tab, and a soft hyphen. Met as a character, the soft hyphen is
 * drawn as a boxed mark in the middle of the word, and the line cannot
 * break at it.
 */
const ELEMENTS: ReadonlyMap<string, string> = new Map([
	['\t', '<w:tab/>'],
	['\u00ad', '<w:softHyphen/>'],
]);
const ELEMENT = /([\t\u00ad])/u;

/**
 * A letter with its accent written after it, a kana with its voicing mark
 * apart, or a Korean syllable in its two or three parts, as words copied
 * from a file's name on a Mac are written. A page joins each as it draws.
 * Word sets the parts side by side, so they are joined here. Nothing else
 * is: joining all that a text allows would also trade the old form of a
 * Chinese character for its common one.
 */
const APART =
	/[^\p{M}\uf900-\ufaff\u{2f800}-\u{2fa1f}][\u0300-\u036f\u3099\u309a]+|[\u1100-\u115f][\u1160-\u11a7][\u11a8-\u11ff]?/gu;
const joined = (text: string): string => text.replace(APART, (part) => part.normalize('NFC'));

/**
 * The face Word sets each language's characters with where the author named
 * none that draws them: the one it has long set that language's manuscripts
 * in beside Times New Roman, which is what it sets the words with when it
 * is told no face. Word carries all four on a Mac and finds them on Windows.
 * A note of no project says its language only by its letters, and
 * characters alone are taken for Chinese.
 */
const WORD_FACES: Readonly<Record<EastAsianScript, string>> = {
	cjk: 'SimSun',
	kana: 'Yu Mincho',
	hangul: 'Batang',
};
const TRADITIONAL_FACE = 'PMingLiU';
/** The face Word sets words with when it is told none. */
const WORD_OWN_FACE = 'times new roman';

/**
 * The face a file names for its characters, and it always names one. Told
 * none, or told its own face for words, Word reads Chinese as English: it
 * counts a chapter as a few words, marks every line as misspelt, and lets a
 * full stop begin a line.
 */
function eastAsianFace(document: ExportDocument, look: ExportLook, script: EastAsianScript): string {
	const named = look.eastAsianFaces[script];
	if (named !== null && named.toLowerCase() !== WORD_OWN_FACE) return named;
	return document.language === 'zh-TW' ? TRADITIONAL_FACE : WORD_FACES[script];
}

function runXml(run: ExportRun, eastAsian: boolean): string {
	const dress = `${eastAsian ? EAST_ASIAN_HINT : ''}${run.bold === true ? '<w:b/><w:bCs/>' : ''}${
		run.italic === true ? '<w:i/><w:iCs/>' : ''
	}`;
	const words = joined(run.text)
		.split(ELEMENT)
		.map(
			(part) =>
				ELEMENTS.get(part) ??
				(part.length > 0 ? `<w:t xml:space="preserve">${markupText(part)}</w:t>` : ''),
		)
		.join('');
	return `<w:r>${dress.length > 0 ? `<w:rPr>${dress}</w:rPr>` : ''}${words}</w:r>`;
}

function lineXml(line: ExportLine, eastAsian: boolean): string {
	const lead = dressedLead(line.lead);
	const runs: readonly ExportRun[] = lead.length > 0 ? [{ text: lead }, ...line.runs] : line.runs;
	return runs.map((run) => runXml(run, eastAsian)).join('');
}

/** No first-line indent, whatever the style under it says. */
const NO_INDENT = '<w:ind w:firstLineChars="0" w:firstLine="0"/>';
/** No room above, for what stands at the head of a page. */
const NO_ROOM_ABOVE = '<w:spacing w:before="0"/>';
const LINE_BREAK = '<w:r><w:br/></w:r>';

interface Standing {
	/** At the head of a page: the first block of the file, or of a note begun on a new page. */
	top: boolean;
	/** Begins a new page. */
	newPage: boolean;
}

function blockXml(block: ExportBlock, standing: Standing, eastAsian: boolean): string {
	const properties: string[] = [];
	if (block.kind === 'heading') {
		const level = Math.min(6, Math.max(1, block.level));
		properties.push(`<w:pStyle w:val="Heading${String(level)}"/>`);
	}
	if (standing.newPage) properties.push('<w:pageBreakBefore/>');
	if (standing.top) properties.push(NO_ROOM_ABOVE);
	const lines = block.lines.map((line) => lineXml(line, eastAsian)).join(LINE_BREAK);
	return `<w:p>${properties.length > 0 ? `<w:pPr>${properties.join('')}</w:pPr>` : ''}${lines}</w:p>`;
}

/**
 * What stands between two notes: an empty line, or the separator's marks
 * in the middle of a line of their own.
 */
function separatorXml(marks: string): string {
	if (marks.length === 0) return `<w:p><w:pPr>${NO_ROOM_ABOVE}${NO_INDENT}</w:pPr></w:p>`;
	return `<w:p><w:pPr>${NO_INDENT}<w:jc w:val="center"/></w:pPr>${runXml({ text: marks }, false)}</w:p>`;
}

function documentXml(document: ExportDocument, paper: ExportPaper): string {
	const eastAsian = document.script !== 'latin';
	const marks = separatorLine(document.separator);
	const paragraphs: string[] = [];
	document.notes.forEach((note, index) => {
		const newPage = index > 0 && marks === null;
		if (index > 0 && marks !== null) paragraphs.push(separatorXml(marks));
		note.blocks.forEach((block, at) => {
			const first = at === 0;
			paragraphs.push(
				blockXml(
					block,
					{ top: first && (index === 0 || newPage), newPage: first && newPage },
					eastAsian,
				),
			);
		});
	});
	const sheet = PAPER_SHEETS[paper];
	const margin = String(paperTwips(sheet.margin));
	// The header and the footer hold nothing, and stand half way into the margin.
	const edge = String(Math.round(paperTwips(sheet.margin) / 2));
	return (
		`${HEAD}<w:document xmlns:w="${WORD}"><w:body>${paragraphs.join('')}` +
		`<w:sectPr><w:pgSz w:w="${String(paperTwips(sheet.width))}" w:h="${String(paperTwips(sheet.height))}"/>` +
		`<w:pgMar w:top="${margin}" w:right="${margin}" w:bottom="${margin}" w:left="${margin}" ` +
		`w:header="${edge}" w:footer="${edge}" w:gutter="0"/></w:sectPr></w:body></w:document>`
	);
}

/**
 * An alignment as Word writes it on a paragraph. The start of the line is
 * Word's own for a paragraph and is left unsaid there, while a heading
 * always says its own, since it is built on the paragraph's style and
 * would take the paragraph's otherwise.
 */
const WORD_ALIGNMENT = {
	start: 'left',
	center: 'center',
	end: 'right',
	justify: 'both',
} as const;

function headingStyleXml(
	heading: ExportHeadingLook,
	level: number,
	align: ExportLook['titleAlign'],
): string {
	const size = String(halfPoints(heading.fontSize));
	return (
		`<w:style w:type="paragraph" w:styleId="Heading${String(level)}">` +
		`<w:name w:val="heading ${String(level)}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>` +
		'<w:uiPriority w:val="9"/><w:qFormat/>' +
		// A heading is kept whole and kept with what it heads. Its line is
		// a least height and not an exact one: a title may be set larger
		// by its reader, and must not be cut for it.
		'<w:pPr><w:keepNext/><w:keepLines/>' +
		`<w:spacing w:before="${String(twips(heading.before))}" w:after="${String(twips(heading.after))}" ` +
		`w:line="${String(twips(heading.lineHeight))}" w:lineRule="atLeast"/>` +
		`${NO_INDENT}<w:jc w:val="${WORD_ALIGNMENT[align]}"/><w:outlineLvl w:val="${String(level - 1)}"/></w:pPr>` +
		`<w:rPr>${heading.bold ? '<w:b/><w:bCs/>' : ''}${heading.italic ? '<w:i/><w:iCs/>' : ''}` +
		`<w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:style>`
	);
}

function stylesXml(document: ExportDocument, look: ExportLook): string {
	const face = look.faces[0] ?? '';
	// The author's first face for words, as the page draws them with it. No
	// face named leaves Word its own, which is what the theme's font comes
	// to in a program that has no theme. Characters take the first face of
	// the list that draws them, which is the same face unless the list
	// names one for words and another for characters.
	const named = face.length > 0 ? markupAttribute(face) : '';
	const words = named.length > 0 ? ` w:ascii="${named}" w:hAnsi="${named}"` : '';
	const other = named.length > 0 ? ` w:cs="${named}"` : '';
	const fonts =
		document.script !== 'latin'
			? `<w:rFonts w:hint="eastAsia"${words} w:eastAsia="${markupAttribute(eastAsianFace(document, look, document.script))}"${other}/>`
			: named.length > 0
				? `<w:rFonts${words} w:eastAsia="${named}"${other}/>`
				: '';
	const eastAsian = document.script !== 'latin';
	const size = String(halfPoints(look.fontSize));
	// The indent in characters is the one a writer of Chinese sets and
	// reads back in Word. The same indent in twentieths of a point is what
	// every other program reads, and what writing set in words is given.
	const indent =
		look.indent > 0
			? `<w:ind${eastAsian ? ` w:firstLineChars="${String(Math.round(look.indent * 100))}"` : ''} w:firstLine="${String(twips(look.indent * look.fontSize))}"/>`
			: '';
	return (
		`${HEAD}<w:styles xmlns:w="${WORD}"><w:docDefaults><w:rPrDefault><w:rPr>${fonts}` +
		`<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>${languageXml(document)}` +
		'</w:rPr></w:rPrDefault></w:docDefaults>' +
		'<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/>' +
		`<w:pPr><w:spacing w:before="${String(twips(look.paragraphGap))}" w:after="0" ` +
		`w:line="${String(twips(look.lineHeight))}" w:lineRule="exact"/>${indent}` +
		`${look.align === 'start' ? '' : `<w:jc w:val="${WORD_ALIGNMENT[look.align]}"/>`}</w:pPr></w:style>` +
		`${look.headings.slice(0, 6).map((heading, index) => headingStyleXml(heading, index + 1, look.titleAlign)).join('')}` +
		'</w:styles>'
	);
}

function settingsXml(look: ExportLook): string {
	return (
		`${HEAD}<w:settings xmlns:w="${WORD}">${look.hyphenate ? '<w:autoHyphenation/>' : ''}` +
		'<w:compat><w:doNotExpandShiftReturn/>' +
		// Read as a file of today's Word, and not opened in its compatibility mode.
		'<w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/>' +
		'</w:compat></w:settings>'
	);
}

const CONTENT_TYPES =
	`${HEAD}<Types xmlns="${PACKAGE}/content-types">` +
	'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
	'<Default Extension="xml" ContentType="application/xml"/>' +
	`<Override PartName="/word/document.xml" ContentType="${WORD_TYPE}.document.main+xml"/>` +
	`<Override PartName="/word/styles.xml" ContentType="${WORD_TYPE}.styles+xml"/>` +
	`<Override PartName="/word/settings.xml" ContentType="${WORD_TYPE}.settings+xml"/>` +
	'</Types>';

const PACKAGE_RELATIONSHIPS =
	`${HEAD}<Relationships xmlns="${PACKAGE}/relationships">` +
	`<Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="word/document.xml"/>` +
	'</Relationships>';

const DOCUMENT_RELATIONSHIPS =
	`${HEAD}<Relationships xmlns="${PACKAGE}/relationships">` +
	`<Relationship Id="rId1" Type="${OFFICE}/styles" Target="styles.xml"/>` +
	`<Relationship Id="rId2" Type="${OFFICE}/settings" Target="settings.xml"/>` +
	'</Relationships>';

/**
 * The parts of the Word file, by their paths inside it: what a reader finds
 * when it unzips one. The list of what each part is comes first, as Word
 * itself writes it.
 */
export function docxParts(
	document: ExportDocument,
	look: ExportLook,
	paper: ExportPaper,
): ZipEntry[] {
	const encoder = new TextEncoder();
	const part = (name: string, xml: string): ZipEntry => ({ name, data: encoder.encode(xml) });
	return [
		part('[Content_Types].xml', CONTENT_TYPES),
		part('_rels/.rels', PACKAGE_RELATIONSHIPS),
		part('word/document.xml', documentXml(document, paper)),
		part('word/styles.xml', stylesXml(document, look)),
		part('word/settings.xml', settingsXml(look)),
		part('word/_rels/document.xml.rels', DOCUMENT_RELATIONSHIPS),
	];
}

/** The Word file whole, as the bytes to write. */
export async function docxFile(
	document: ExportDocument,
	look: ExportLook,
	paper: ExportPaper,
	deflate: ZipDeflate | null = null,
): Promise<Uint8Array<ArrayBuffer>> {
	return zipArchive(docxParts(document, look, paper), deflate);
}
