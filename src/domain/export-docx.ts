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
	separatorLine,
	type ExportDocument,
	type ExportHeadingLook,
	type ExportLook,
	type ExportPaper,
} from './export-document';
import type { ExportBlock, ExportLine, ExportRun, ExportScript } from './export-prose';
import type { ProjectLanguage } from './types';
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

/** What XML cannot carry at all: taken out, since no escape says them. */
const UNSAYABLE = /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;

function xmlText(text: string): string {
	return text
		.replace(UNSAYABLE, '')
		.replace(/&/gu, '&amp;')
		.replace(/</gu, '&lt;')
		.replace(/>/gu, '&gt;');
}

function xmlAttribute(text: string): string {
	return xmlText(text).replace(/"/gu, '&quot;');
}

/** The tag Word knows each of the project's languages by. */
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
 * The language of the text, as Word asks it: one for writing set in words
 * and one for writing set a character at a time. A note of no project says
 * its language only where its own letters do: kana is Japanese and hangul
 * is Korean, and characters alone could be any of three.
 */
function languageXml(language: ProjectLanguage | null, script: ExportScript): string {
	if (language !== null) {
		const tag = LANGUAGE_TAGS[language];
		return script === 'latin'
			? `<w:lang w:val="${tag}"/>`
			: `<w:lang w:val="en-US" w:eastAsia="${tag}"/>`;
	}
	if (script === 'kana') return '<w:lang w:val="en-US" w:eastAsia="ja-JP"/>';
	if (script === 'hangul') return '<w:lang w:val="en-US" w:eastAsia="ko-KR"/>';
	return '';
}

/**
 * Tells Word to set a mark that either kind of text may claim -- a curly
 * quote, a dash, an ellipsis -- as the characters around it are set. Left
 * unsaid, Word draws the quotes of a Chinese dialogue from its Latin face,
 * half as wide as the line they stand in.
 */
const EAST_ASIAN_HINT = '<w:rFonts w:hint="eastAsia"/>';

function runXml(run: ExportRun, eastAsian: boolean): string {
	const dress = `${eastAsian ? EAST_ASIAN_HINT : ''}${run.bold === true ? '<w:b/><w:bCs/>' : ''}${
		run.italic === true ? '<w:i/><w:iCs/>' : ''
	}`;
	// A tab is an element of its own in Word, never a character of the text.
	const words = run.text
		.split('\t')
		.map((part) => (part.length > 0 ? `<w:t xml:space="preserve">${xmlText(part)}</w:t>` : ''))
		.join('<w:tab/>');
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

function headingStyleXml(heading: ExportHeadingLook, level: number): string {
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
		`${NO_INDENT}<w:jc w:val="left"/><w:outlineLvl w:val="${String(level - 1)}"/></w:pPr>` +
		`<w:rPr>${heading.bold ? '<w:b/><w:bCs/>' : ''}${heading.italic ? '<w:i/><w:iCs/>' : ''}` +
		`<w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:style>`
	);
}

function stylesXml(document: ExportDocument, look: ExportLook): string {
	const eastAsian = document.script !== 'latin';
	const face = look.faces[0] ?? '';
	// One face for every kind of text, as the page draws all of it with one
	// list. No face named leaves Word its own, which is what the theme's
	// font comes to in a program that has no theme.
	const named = face.length > 0 ? xmlAttribute(face) : '';
	const fonts =
		named.length > 0
			? `<w:rFonts${eastAsian ? ' w:hint="eastAsia"' : ''} w:ascii="${named}" w:hAnsi="${named}" w:eastAsia="${named}" w:cs="${named}"/>`
			: eastAsian
				? EAST_ASIAN_HINT
				: '';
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
		`<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>${languageXml(document.language, document.script)}` +
		'</w:rPr></w:rPrDefault></w:docDefaults>' +
		'<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/>' +
		`<w:pPr><w:spacing w:before="${String(twips(look.paragraphGap))}" w:after="0" ` +
		`w:line="${String(twips(look.lineHeight))}" w:lineRule="exact"/>${indent}` +
		`${look.justify ? '<w:jc w:val="both"/>' : ''}</w:pPr></w:style>` +
		`${look.headings.slice(0, 6).map((heading, index) => headingStyleXml(heading, index + 1)).join('')}` +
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
