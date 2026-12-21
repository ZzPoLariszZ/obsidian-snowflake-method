/**
 * A document as a sheet that prints: one page of HTML with its styles
 * inside it and nothing outside itself, which the desktop prints to PDF.
 *
 * The sheet says what the page says, in the page's own terms. The measures
 * are the look's CSS pixels as they stand, the first line is set in by the
 * same blank box the stream sets it in by, and the rooms around a heading
 * fall into the gaps between paragraphs as they do on the page, so nothing
 * here is an approximation of the stream: it is the stream's layout on a
 * sheet of paper, in black on white.
 *
 * Four things about it are deliberate:
 *
 * - The sheet's own page rule sets the paper and the margins, so the print
 *   that follows it needs no figures of its own.
 * - Spaces stand as typed, as they do in the page being written in and in
 *   the Word file, and a line the author broke is a break in its paragraph.
 * - The text is clipped to its own stretch of each page. The print draws
 *   every page from the whole sheet, and letters that reach a hair over the
 *   top of their page are drawn into the page before as well. Nothing shows
 *   them there, but the file still lists them, and a heading listed twice
 *   is named twice among the bookmarks. The print clips each page at the
 *   same edges already, so the clip cuts nothing that was not cut.
 * - Nothing on it can run or be fetched. It carries no script, and its own
 *   policy forbids everything but the styles it holds.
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
	type ExportDocument,
	type ExportLook,
	type ExportPaper,
} from './export-document';
import type { ExportBlock, ExportLine, ExportRun } from './export-prose';

/** A length of the look as the sheet's styles say it, to a thousandth of a pixel. */
const px = (value: number): string => `${String(Math.round(value * 1000) / 1000)}px`;

/**
 * A value as it stands in the sheet's own style element. Nothing in a
 * style element is markup but the tag that closes it, so the one character
 * that could begin that tag is said as CSS says it, and a line break, which
 * no font list holds, becomes a space.
 */
function styleValue(value: string): string {
	return value.replace(/</gu, '\\3C ').replace(/[\r\n]+/gu, ' ');
}

function runMarkup(run: ExportRun): string {
	const words = markupText(run.text);
	if (words.length === 0) return '';
	const leaning = run.italic === true ? `<em>${words}</em>` : words;
	return run.bold === true ? `<strong>${leaning}</strong>` : leaning;
}

function lineMarkup(line: ExportLine): string {
	return `${markupText(dressedLead(line.lead))}${line.runs.map(runMarkup).join('')}`;
}

interface Standing {
	/** At the head of a page: the first block of the sheet, or of a note begun on a new page. */
	top: boolean;
	/** Begins a new page. */
	newPage: boolean;
}

function blockMarkup(block: ExportBlock, standing: Standing): string {
	const tag =
		block.kind === 'heading' ? `h${String(Math.min(6, Math.max(1, block.level)))}` : 'p';
	const classes = [standing.newPage ? 'fresh' : '', standing.top ? 'top' : ''].filter(
		(name) => name.length > 0,
	);
	const dress = classes.length > 0 ? ` class="${classes.join(' ')}"` : '';
	return `<${tag}${dress}>${block.lines.map(lineMarkup).join('<br>')}</${tag}>`;
}

function bodyMarkup(document: ExportDocument): string {
	const marks = separatorLine(document.separator);
	const blocks: string[] = [];
	document.notes.forEach((note, index) => {
		const newPage = index > 0 && marks === null;
		if (index > 0 && marks !== null) {
			// An empty line, or the separator's marks in the middle of a line of their own.
			blocks.push(
				marks.length === 0
					? '<div class="blank"></div>'
					: `<p class="mark">${markupText(marks)}</p>`,
			);
		}
		note.blocks.forEach((block, at) => {
			const first = at === 0;
			blocks.push(
				blockMarkup(block, {
					top: first && (index === 0 || newPage),
					newPage: first && newPage,
				}),
			);
		});
	});
	return blocks.join('');
}

function sheetStyles(look: ExportLook, paper: ExportPaper): string {
	const sheet = PAPER_SHEETS[paper];
	// Under a heading the page keeps the heading's own room, and the
	// paragraph below keeps its gap above itself. The two fall into one
	// another, so the heading is given the whole of the larger.
	const headings = look.headings
		.slice(0, 6)
		.map(
			(heading, index) =>
				`h${String(index + 1)}{margin:${px(heading.before)} 0 ${px(heading.after + look.paragraphGap)};` +
				`font-size:${px(heading.fontSize)};line-height:${px(heading.lineHeight)};` +
				`font-weight:${String(Math.round(heading.weight))};font-style:${heading.italic ? 'italic' : 'normal'}}`,
		)
		.join('');
	return (
		`@page{size:${String(sheet.width)}mm ${String(sheet.height)}mm;margin:${String(sheet.margin)}mm}` +
		'html,body{margin:0;padding:0;background:#fff}' +
		`body{color:#000;font-family:${styleValue(look.fontFamily)};font-size:${px(look.fontSize)};` +
		`line-height:${px(look.lineHeight)};overflow-wrap:break-word}` +
		// Each page draws its own text and no other page's. Across the
		// page nothing is clipped, so a letter may still lean past the edge.
		'main{overflow-y:clip}' +
		'p,h1,h2,h3,h4,h5,h6{margin:0;white-space:pre-wrap}' +
		`p{margin-top:${px(look.paragraphGap)};text-align:${look.justify ? 'justify' : 'start'};` +
		`hyphens:${look.hyphenate ? 'auto' : 'manual'}}` +
		// The first line is set in by a blank box before it, as on the page.
		`p::before{content:'';display:inline-block;width:${String(look.indent)}em}` +
		`strong{font-weight:${String(Math.round(look.boldWeight))}}em{font-style:italic}` +
		// A heading is kept whole and kept with what it heads.
		'h1,h2,h3,h4,h5,h6{text-align:start;break-after:avoid;break-inside:avoid}' +
		headings +
		'.top{margin-top:0}.fresh{break-before:page}' +
		'.mark{text-align:center}.mark::before{content:none}' +
		`.blank{height:${px(look.lineHeight)}}`
	);
}

/**
 * The sheet whole: the document's language where something says it, its
 * name as the title a PDF is filed under, the styles, and the notes.
 */
export function exportSheet(
	document: ExportDocument,
	look: ExportLook,
	paper: ExportPaper,
): string {
	const language = exportLanguageTag(document.language, document.script);
	return (
		`<!DOCTYPE html><html${language === null ? '' : ` lang="${markupAttribute(language)}"`}><head>` +
		'<meta charset="utf-8">' +
		'<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'">' +
		`<title>${markupText(document.title)}</title>` +
		`<style>${sheetStyles(look, paper)}</style></head>` +
		`<body><main>${bodyMarkup(document)}</main></body></html>`
	);
}
