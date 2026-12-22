import { Text } from '@codemirror/state';

import type { TextRange, TextReplacement } from '../domain';
import { classifyLinesByText } from './paragraph-layout';

/**
 * One-click formatting: what stands between a note's paragraphs put in
 * order.
 *
 * A manuscript pasted from a plain text file, a web page or another editor
 * comes with the habits of where it was. Each of its paragraphs on a line
 * of its own and nothing between them, which the stream shows as paragraphs
 * and a Markdown reader runs together into one. Three or four blank lines
 * where one says the same. Spaces left where a paragraph ends, and on the
 * blank lines under it. This reads a note's text and says what to change,
 * in three kinds:
 *
 * - a single line break between two lines of prose is doubled, so the file
 *   says what the page already shows;
 * - blank lines standing in a row are brought down to one;
 * - the spaces between two paragraphs are taken out: the ones a paragraph's
 *   last line ends in, and the ones that are all a blank line holds.
 *
 * Nothing inside a paragraph is looked at. The spaces a line opens with
 * are the author's own indent, and two spaces between two words may be set
 * so on purpose, so every space a paragraph holds stays as typed. So does
 * every space that is no typed one, wherever it stands: a no-break space,
 * and the thin spaces of French punctuation.
 *
 * Only prose and the blank lines around it are touched. The lines are read
 * as `classifyLinesByText` reads them, so a heading, a list, a quote, a
 * table, a code block, a math block, a comment and raw HTML keep every
 * break and every space they have. The text is a note's body, which holds
 * no front matter: a line of dashes that opens it is a scene break, and
 * the prose under it is formatted like any other.
 *
 * Among lines of prose a few breaks are the author's own and stay as well.
 * A line above such a break is the middle of its paragraph, and keeps the
 * spaces it ends in with the rest:
 *
 * - under a line that ends in a backslash or a `<br>`, which is a break
 *   written on purpose inside one paragraph, a line of verse;
 * - beside a line of `=` signs under a title, which makes the title a
 *   heading;
 * - above a line indented by four spaces or a tab, which a blank line above
 *   would turn into a code block;
 * - inside a table written without its outer bars, found by the row of
 *   dashes under its header.
 *
 * Two spaces at a line's end make such a break as well, in Markdown, and
 * are not kept as one. They cannot be seen, a pasted text has them by
 * accident far more often than an author sets them, and a break that stayed
 * single on their account would read as one the formatting had missed. The
 * break under them is doubled like any other, and they then stand at a
 * paragraph's end and go with every other space there.
 */

/** The tag that breaks a line, closing what the line says. */
const BREAK_TAG = /<br\s*\/?>$/iu;
/** The line of `=` signs that makes the line above it a heading. */
const SETEXT_UNDERLINE = /^ {0,3}=+\s*$/u;
/** A line a blank line above would make code of. */
const CODE_INDENT = /^(?: {4,}|\t)/u;
/** The row of dashes under a table's header, with or without the outer bars. */
const TABLE_DELIMITER = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)+\|?\s*$/u;
/**
 * The spaces an author types: a space, a tab, and the wide space of Chinese
 * and Japanese text. No other white space is one of these.
 */
const ONLY_SPACES = /^[ \t\u3000]*$/u;
const SPACES_AT_END = /[ \t\u3000]+$/u;

/** What one-click formatting changes in a text, counted by kind. */
export interface FormattingTally {
	/** Single line breaks made paragraph breaks. */
	lineBreaks: number;
	/** Blank lines taken out from under another. */
	blankLines: number;
	/**
	 * Places between two paragraphs where spare spaces are taken out: the
	 * end of a paragraph, a blank line that held nothing else.
	 */
	spaces: number;
}

/**
 * A text's formatting: the edits that make it, in order and none
 * overlapping, as a find bar's replacements are, and what they come to.
 */
export interface OneClickFormatting {
	changes: TextReplacement[];
	tally: FormattingTally;
}

/** How many changes a tally counts in all. */
export function formattingTotal(tally: FormattingTally): number {
	return tally.lineBreaks + tally.blankLines + tally.spaces;
}

/**
 * What one-click formatting would change in a note's text: its body, as
 * the manuscript holds it, with the front matter already off. An edit that
 * reaches into one of the `skip` ranges is left out, for text that is not
 * the author's to reflow.
 */
export function oneClickFormatting(
	body: string,
	skip: readonly TextRange[] = [],
): OneClickFormatting {
	const tally: FormattingTally = { lineBreaks: 0, blankLines: 0, spaces: 0 };
	const changes: TextReplacement[] = [];
	if (body.length === 0) return { changes, tally };
	const raw = body.split('\n');
	// A file from Windows ends its lines in a return as well, which is the
	// break's and not the line's.
	const lines = raw.map((line) => (line.endsWith('\r') ? line.slice(0, -1) : line));
	// Read as a body: a chapter cut just above a scene break opens with a
	// line of dashes, which is no front matter's opening here.
	const kinds = classifyLinesByText(Text.of(lines), lines.length, 'body');
	const starts: number[] = [];
	let offset = 0;
	for (const line of raw) {
		starts.push(offset);
		offset += line.length + 1;
	}
	const inTable = new Array<boolean>(lines.length).fill(false);
	for (let at = 1; at < lines.length; at += 1) {
		if (kinds[at] !== 'text' || kinds[at - 1] !== 'text') continue;
		if (!TABLE_DELIMITER.test(lines[at] ?? '')) continue;
		let end = at;
		while (end + 1 < lines.length && kinds[end + 1] === 'text') end += 1;
		for (let row = at - 1; row <= end; row += 1) inTable[row] = true;
	}
	const skipped = (from: number, to: number): boolean =>
		skip.some((range) => from < range.to && to > range.from);
	/** A blank line this may take out or empty: one holding nothing but spaces an author types. */
	const spare = (at: number): boolean =>
		kinds[at] === 'blank' && ONLY_SPACES.test(lines[at] ?? '');
	// What follows a note's last break is no line of its own: a file ends in one.
	const last = body.endsWith('\n') ? lines.length - 2 : lines.length - 1;
	for (let at = 0; at <= last; at += 1) {
		const line = lines[at] ?? '';
		const start = starts[at] ?? 0;
		if (spare(at)) {
			// The row is taken out down to its last line, which is emptied: one
			// blank line stays, with the break it had.
			let end = at;
			while (end < last && spare(end + 1)) end += 1;
			const to = (starts[end] ?? 0) + (lines[end]?.length ?? 0);
			if (to > start && !skipped(start, to)) {
				changes.push({ from: start, to, insert: '' });
				if (end > at) tally.blankLines += end - at;
				else tally.spaces += 1;
			}
			at = end;
			continue;
		}
		if (kinds[at] !== 'text' || inTable[at] === true) continue;
		const end = start + line.length;
		const tail = SPACES_AT_END.exec(line)?.index ?? line.length;
		const breakAt = start + (raw[at]?.length ?? 0);
		let doubled = false;
		if (kinds[at + 1] === 'text') {
			const lower = lines[at + 1] ?? '';
			// The break is judged by what the line says once its spaces are off.
			const written = line.slice(0, tail);
			doubled =
				!written.endsWith('\\') &&
				!BREAK_TAG.test(written) &&
				!SETEXT_UNDERLINE.test(lower) &&
				!SETEXT_UNDERLINE.test(line) &&
				!CODE_INDENT.test(lower) &&
				!skipped(breakAt, breakAt + 1);
			// A line that runs on into the next is the middle of its
			// paragraph, where nothing is looked at.
			if (!doubled) continue;
		}
		// The line is the last of its paragraph, so the spaces it ends in
		// stand between two paragraphs, or at the note's foot.
		if (tail < line.length && !skipped(start + tail, end)) {
			changes.push({ from: start + tail, to: end, insert: '' });
			tally.spaces += 1;
		}
		if (!doubled) continue;
		changes.push({
			from: breakAt,
			to: breakAt + 1,
			insert: line === raw[at] ? '\n\n' : '\n\r\n',
		});
		tally.lineBreaks += 1;
	}
	return { changes, tally };
}
