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
 *   policy forbids everything but the styles it holds and, where it has a
 *   watermark, the one picture it carries inside itself.
 *
 * A sheet may carry two marks. A watermark is a layer that stays where it
 * is while the text runs on, which the print draws again on every page: it
 * covers the text's own area of the page, under the text, and stops at the
 * margins, since the print keeps everything of a sheet inside them. The
 * author's line cannot stand on the sheet for the same reason, and a
 * sheet does not know which page a line of it will fall on, so the line
 * and the page's number are handed to the print as the footer it sets in
 * the margin itself.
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
import {
	AUTHOR_INK,
	AUTHOR_SIZE,
	DEFAULT_WATERMARK_STYLE,
	PAGE_NUMBER_BAR,
	markWidth,
	watermarkInk,
	watermarkPageTiles,
	type WatermarkStyle,
} from './export-marks';
import type { ExportBlock, ExportLine, ExportRun } from './export-prose';

/** A length as the sheet writes it, to a thousandth of a pixel. */
const figure = (value: number): string => String(Math.round(value * 1000) / 1000);

/** A length of the look as the sheet's styles say it. */
const px = (value: number): string => `${figure(value)}px`;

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

/** How many CSS pixels a millimetre of paper is. */
const PIXELS_PER_MM = 96 / 25.4;

/**
 * How far above the paper's edge the print stands the foot of its own
 * footer's line, in CSS pixels, whatever the margins are. Measured on the
 * pages it prints, and not a figure it tells.
 */
const PRINT_FOOT = 20.5;

/**
 * The watermark's layer: its words whole over the text's area of one
 * page, each set by its middle and leaning. A sheet cannot ask how wide
 * its words will stand, so they are laid by a judgement of it. The layer
 * says nothing to a reader that reads the file aloud.
 *
 * The words are one drawing, and the layer shows it as a picture whose
 * address is the drawing itself. Two plainer ways fail in the print, which
 * draws the layer again on every page:
 *
 * - A box of the page a word, each turned. The time such boxes take grows
 *   with the square of the pages: 45 words took eight seconds over 190
 *   pages, and over 390 pages no file came at all.
 * - The drawing set in the page as it is. The print draws that on the
 *   first page and on no other.
 *
 * A picture costs each page the same: 1150 pages print in a second and a
 * half, much as they do with no watermark. A picture is a document of its
 * own, so it is told the look's font and the document's language itself,
 * and it can neither run nor fetch a thing.
 */
function watermarkMarkup(
	watermark: string,
	style: WatermarkStyle,
	paper: ExportPaper,
	look: ExportLook,
	language: string | null,
): string {
	if (watermark.length === 0) return '';
	const sheet = PAPER_SHEETS[paper];
	const width = (sheet.width - 2 * sheet.margin) * PIXELS_PER_MM;
	const height = (sheet.height - 2 * sheet.margin) * PIXELS_PER_MM;
	const words = markupText(watermark);
	// A page turns clockwise for a positive angle, and a watermark leans
	// up to the right for one, so the angle is told the other way about.
	const lean = String(-style.rotation);
	const tiles = watermarkPageTiles(markWidth(watermark) * style.size, style, width, height)
		.map((tile) => {
			const x = figure(tile.x);
			const y = figure(tile.y);
			return `<text x="${x}" y="${y}" transform="rotate(${lean} ${x} ${y})">${words}</text>`;
		})
		.join('');
	const size = `width="${figure(width)}" height="${figure(height)}"`;
	const drawing =
		`<svg xmlns="http://www.w3.org/2000/svg"${language === null ? '' : ` xml:lang="${markupAttribute(language)}"`} ` +
		// The frame as well as the size, so the drawing fills its picture.
		`${size} viewBox="0 0 ${figure(width)} ${figure(height)}">` +
		// A word stands by its middle, across and down, where it is put,
		// in the ink its color and opacity mix to.
		`<g fill="${watermarkInk(style)}" font-family="${markupAttribute(look.fontFamily)}" ` +
		`font-size="${figure(style.size)}" text-anchor="middle" dominant-baseline="central">${tiles}</g></svg>`;
	return (
		`<div class="water" aria-hidden="true">` +
		`<img alt="" ${size} src="data:image/svg+xml,${encodeURIComponent(drawing)}"></div>`
	);
}

/**
 * A print darkens pale words, so they can be read on paper whatever they
 * stood on. The foot's line is pale on purpose, so it asks to be printed
 * as it is.
 */
const PRINT_AS_SET = '-webkit-print-color-adjust:exact;print-color-adjust:exact';

/**
 * The styles of the watermark's layer, and of the text that stands over
 * it. The layer stays put, so every page draws it, and the text is raised,
 * so it is drawn after the layer and stands over it. The print leaves a
 * picture's ink as it is, so a watermark's needs no rule to keep it pale.
 */
const WATERMARK_STYLES =
	'.water{position:fixed;top:0;right:0;bottom:0;left:0;overflow:hidden}' +
	'.water img{display:block}' +
	'main{position:relative}';

/**
 * What the sheet may hold, as its own policy says it: the styles inside
 * it, and with a watermark a picture whose address is the picture itself.
 */
function sheetPolicy(watermarked: boolean): string {
	return `default-src 'none'; style-src 'unsafe-inline'${watermarked ? '; img-src data:' : ''}`;
}

function sheetStyles(look: ExportLook, paper: ExportPaper, watermarked: boolean): string {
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
		`.blank{height:${px(look.lineHeight)}}` +
		(watermarked ? WATERMARK_STYLES : '')
	);
}

/**
 * The sheet whole: the document's language where something says it, its
 * name as the title a PDF is filed under, the styles, the watermark where
 * there is one, and the notes.
 */
export function exportSheet(
	document: ExportDocument,
	look: ExportLook,
	paper: ExportPaper,
	watermark = '',
	style: WatermarkStyle = DEFAULT_WATERMARK_STYLE,
): string {
	const language = exportLanguageTag(document.language, document.script);
	const water = watermarkMarkup(watermark, style, paper, look, language);
	const watermarked = water.length > 0;
	return (
		`<!DOCTYPE html><html${language === null ? '' : ` lang="${markupAttribute(language)}"`}><head>` +
		'<meta charset="utf-8">' +
		`<meta http-equiv="Content-Security-Policy" content="${sheetPolicy(watermarked)}">` +
		`<title>${markupText(document.title)}</title>` +
		`<style>${sheetStyles(look, paper, watermarked)}</style></head>` +
		`<body>${water}<main>${bodyMarkup(document)}</main></body></html>`
	);
}

/** What stands at the foot of every page of a PDF. */
export interface SheetFoot {
	/** The author's line, or the empty string for none. */
	author: string;
	/** Whether the page says which it is, and of how many. */
	pageNumbers: boolean;
}

/**
 * The foot of every page as the print's own footer is told it, or null
 * where a page has none: the author's line at the text's left edge and the
 * page's number over the count of the pages at its right, as in 3/12, on
 * one line. The print sets a footer in the
 * bottom margin of every page, a little above the paper's edge, so the
 * line is given room under it that brings its middle to the middle of the
 * margin. It is kept as wide as the text. An author's line longer than
 * the number leaves room for runs on to a second, and the number stays on
 * the first.
 *
 * The numbers are the print's to say: it writes each page's own, and how
 * many there are, into the elements that wear the classes it looks for.
 */
export function exportSheetFooter(
	foot: SheetFoot,
	look: ExportLook,
	paper: ExportPaper,
): string | null {
	const { author, pageNumbers } = foot;
	if (author.length === 0 && !pageNumbers) return null;
	const margin = PAPER_SHEETS[paper].margin * PIXELS_PER_MM;
	const size = look.fontSize * AUTHOR_SIZE;
	const line = Math.round(size * 1.4);
	const under = Math.max(0, margin / 2 - PRINT_FOOT - line / 2);
	const style =
		`box-sizing:border-box;width:100%;margin:0;padding:0 ${px(margin)} ${px(under)};` +
		`display:flex;align-items:baseline;column-gap:${px(size * 2)};` +
		`font-family:${look.fontFamily.replace(/[\r\n]+/gu, ' ')};font-size:${px(size)};` +
		`line-height:${px(line)};font-weight:400;font-style:normal;color:${AUTHOR_INK};${PRINT_AS_SET}`;
	const name =
		author.length === 0
			? ''
			: `<span style="flex:1 1 auto;min-width:0;text-align:start;overflow-wrap:anywhere">${markupText(author)}</span>`;
	// Pushed to the line's end, whether or not a name stands before it.
	const number = pageNumbers
		? '<span style="flex:0 0 auto;margin-inline-start:auto">' +
			`<span class="pageNumber"></span>${PAGE_NUMBER_BAR}<span class="totalPages"></span></span>`
		: '';
	return `<div style="${markupAttribute(style)}">${name}${number}</div>`;
}
