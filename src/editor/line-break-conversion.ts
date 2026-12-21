import { Text } from '@codemirror/state';

import type { TextRange, TextReplacement } from '../domain';
import { classifyLinesByText } from './paragraph-layout';

/**
 * A note's single line breaks, the ones a Markdown reader does not read as
 * a new paragraph.
 *
 * A manuscript pasted from a plain text file, or typed with one Enter a
 * paragraph, has each of its paragraphs on a line of its own and nothing
 * between them. The stream shows such a line as a paragraph; a Markdown
 * reader runs two of them together into one. Doubling the break between
 * them says in the file what the page already shows.
 *
 * Only the break between two lines of prose is one of these. The lines are
 * read as `classifyLinesByText` reads them, so a list, a quote, a table, a
 * code block, a math block, a comment and raw HTML keep every break they
 * have, as a heading and a rule do on either side. Among lines of prose a
 * few breaks are the author's own and stay as well:
 *
 * - under a line that ends in a backslash, two spaces or a `<br>`, which is
 *   a break written on purpose inside one paragraph, a line of verse;
 * - beside a line of `=` signs under a title, which makes the title a
 *   heading;
 * - above a line indented by four spaces or a tab, which a blank line above
 *   would turn into a code block;
 * - inside a table written without its outer bars, found by the row of
 *   dashes under its header.
 */

/** A break written on purpose at the end of a line: two spaces, a backslash, or a `<br>`. */
const HARD_BREAK = /(?: {2,}|\\|<br\s*\/?>)$/iu;
/** The line of `=` signs that makes the line above it a heading. */
const SETEXT_UNDERLINE = /^ {0,3}=+\s*$/u;
/** A line a blank line above would make code of. */
const CODE_INDENT = /^(?: {4,}|\t)/u;
/** The row of dashes under a table's header, with or without the outer bars. */
const TABLE_DELIMITER = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)+\|?\s*$/u;

/**
 * The offsets of the line breaks to double, in order: each is where a `\n`
 * stands between two lines of prose. A break inside one of the `skip`
 * ranges is left out, for text that is not the author's to reflow.
 */
export function singleLineBreaks(body: string, skip: readonly TextRange[] = []): number[] {
	if (!body.includes('\n')) return [];
	const raw = body.split('\n');
	// A file from Windows ends its lines in a return as well, which is the
	// break's and not the line's.
	const lines = raw.map((line) => (line.endsWith('\r') ? line.slice(0, -1) : line));
	const kinds = classifyLinesByText(Text.of(lines));
	const inTable = new Array<boolean>(lines.length).fill(false);
	for (let at = 1; at < lines.length; at += 1) {
		if (kinds[at] !== 'text' || kinds[at - 1] !== 'text') continue;
		if (!TABLE_DELIMITER.test(lines[at] ?? '')) continue;
		let end = at;
		while (end + 1 < lines.length && kinds[end + 1] === 'text') end += 1;
		for (let row = at - 1; row <= end; row += 1) inTable[row] = true;
	}
	const offsets: number[] = [];
	let start = 0;
	for (let at = 0; at + 1 < lines.length; at += 1) {
		const end = start + (raw[at]?.length ?? 0);
		start = end + 1;
		if (kinds[at] !== 'text' || kinds[at + 1] !== 'text') continue;
		const upper = lines[at] ?? '';
		const lower = lines[at + 1] ?? '';
		if (inTable[at] === true && inTable[at + 1] === true) continue;
		if (HARD_BREAK.test(upper)) continue;
		if (SETEXT_UNDERLINE.test(lower) || SETEXT_UNDERLINE.test(upper)) continue;
		if (CODE_INDENT.test(lower)) continue;
		if (skip.some((range) => end >= range.from && end < range.to)) continue;
		offsets.push(end);
	}
	return offsets;
}

/**
 * The same breaks as the edits that double them, in order and none
 * overlapping, as a find bar's replacements are: each takes the one break
 * and puts two, in the note's own line ending.
 */
export function lineBreakReplacements(
	body: string,
	skip: readonly TextRange[] = [],
): TextReplacement[] {
	return singleLineBreaks(body, skip).map((at) => ({
		from: at,
		to: at + 1,
		insert: at > 0 && body.charAt(at - 1) === '\r' ? '\n\r\n' : '\n\n',
	}));
}
