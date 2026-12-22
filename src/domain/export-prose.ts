/**
 * The manuscript as plain text: what the page shows, with everything that is
 * not writing taken out, laid out as lines a reader can take anywhere.
 *
 * This is the count's own reading of a note -- `countablePieces`, the same
 * elision of Markdown and Obsidian syntax the writing count and the analysis
 * read through -- asked for the two things a reader wants that a counter
 * never does: a hard break as the line it draws, and an entity as the
 * character it spells. Over that text, a line pass: paragraphs begin with the
 * manuscript's indent, or not; blank lines stay as written, or go. Headings
 * survive as their words alone, never indented, in both plain formats: there
 * the format chooses the file's name and nothing about its text.
 *
 * The same reading in blocks -- `exportBlocks` -- is what the formats that
 * dress their text are made from: each paragraph and heading as the grammar
 * parts them, each line in runs that say which words stand bold or lean. The
 * plain text is written over those blocks, so no two formats can disagree
 * about what a note says.
 *
 * Kept free of Obsidian types and of the DOM.
 */

import { countablePieces } from './countable-prose';
import { proseShape, type CountableRange } from './markdown-scan';
import { scriptSplit } from './text-length';
import type { ProjectLanguage } from './types';

export const EXPORT_FORMATS = ['md', 'txt', 'docx', 'pdf', 'png'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];
export function isExportFormat(value: unknown): value is ExportFormat {
	return (EXPORT_FORMATS as readonly unknown[]).includes(value);
}

/** The formats that are words alone, where the format is the file's ending and nothing else. */
export type PlainExportFormat = 'md' | 'txt';
export function isPlainExportFormat(format: ExportFormat): format is PlainExportFormat {
	return format === 'md' || format === 'txt';
}

/** The formats set on sheets of paper, which have a paper size to choose and pages to begin. */
export type PagedExportFormat = 'docx' | 'pdf';
export function isPagedExportFormat(format: ExportFormat): format is PagedExportFormat {
	return format === 'docx' || format === 'pdf';
}

export const EXPORT_LAYOUTS = ['single', 'folder'] as const;
/** One file for the whole manuscript, or one file per note in a folder. */
export type ExportLayout = (typeof EXPORT_LAYOUTS)[number];
export function isExportLayout(value: unknown): value is ExportLayout {
	return value === 'single' || value === 'folder';
}

export const EXPORT_SEPARATORS = ['blank', 'rule', 'asterisks', 'page'] as const;
/**
 * What stands between two notes in a single file. A new page is a choice
 * only a format with pages can keep: any other reads it as a blank line.
 */
export type ExportSeparator = (typeof EXPORT_SEPARATORS)[number];
export function isExportSeparator(value: unknown): value is ExportSeparator {
	return (EXPORT_SEPARATORS as readonly unknown[]).includes(value);
}

/** The separator a format can keep: a new page asked of a format with no pages is the blank line. */
export function separatorFor(format: ExportFormat, separator: ExportSeparator): ExportSeparator {
	return separator === 'page' && !isPagedExportFormat(format) ? 'blank' : separator;
}

/**
 * The layout a format writes the manuscript in. A picture holds one note,
 * so pictures are a file or more for each note whatever was chosen.
 */
export function layoutFor(format: ExportFormat, layout: ExportLayout): ExportLayout {
	return format === 'png' ? 'folder' : layout;
}

/** The line a separator writes between two notes, where it writes one. */
export const SEPARATOR_LINES: Readonly<Record<'rule' | 'asterisks', string>> = {
	rule: '----------',
	asterisks: '* * *',
};

export interface ExportProseOptions {
	/**
	 * Begin every paragraph with the manuscript's indent -- two ideographic
	 * spaces for a Chinese manuscript, one for a Japanese or Korean one, two
	 * em spaces otherwise -- unless the author typed one. Off strips any
	 * indent the author typed.
	 */
	indent: boolean;
	/** Keep the blank lines between paragraphs as written; off drops every one. */
	paragraphSpacing: boolean;
	/**
	 * Which indent a paragraph is given: `cjk` for Chinese, `kana` for
	 * Japanese and `hangul` for Korean, each set in the way its own
	 * typesetting sets a paragraph's first line, and `latin` for the rest.
	 */
	script: ExportScript;
}

export type ExportScript = 'cjk' | 'kana' | 'hangul' | 'latin';

const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/gu;
const HANGUL = /\p{Script=Hangul}/gu;
const HAN = /\p{Script=Han}/gu;

/**
 * The indent a note's own words ask for, where no project's language says
 * which: an ideographic one for writing that is mostly characters counted
 * one by one, as Chinese, Japanese and Korean are, told apart by their
 * hangul and kana, and the Latin one otherwise.
 */
export function exportScriptOf(text: string): ExportScript {
	const split = scriptSplit(text);
	if (split.cjk <= split.words) return 'latin';
	const han = text.match(HAN)?.length ?? 0;
	if ((text.match(HANGUL)?.length ?? 0) > han) return 'hangul';
	// Japanese writes its grammar in kana, so even a page heavy with kanji
	// carries a good share of it, where Chinese carries none. Nor does any
	// other writing counted character by character, which keeps the indent
	// it had before the two were told apart.
	const kana = text.match(KANA)?.length ?? 0;
	return kana > 0 && kana * 10 >= han ? 'kana' : 'cjk';
}

/** The indent a project's language asks for. */
export function exportScriptOfLanguage(language: ProjectLanguage): ExportScript {
	if (language === 'zh-CN' || language === 'zh-TW') return 'cjk';
	if (language === 'ja') return 'kana';
	if (language === 'ko') return 'hangul';
	return 'latin';
}

const INDENTS: Readonly<Record<ExportScript, string>> = {
	cjk: '\u3000\u3000',
	kana: '\u3000',
	hangul: '\u3000',
	latin: '\u2003\u2003',
};

/** A stretch of a line in one dress: its words, and whether they stand bold, lean, or both. */
export interface ExportRun {
	text: string;
	bold?: true;
	italic?: true;
}

/** One line of a block, as the author broke it. */
export interface ExportLine {
	/** The indent the author typed, as typed; empty where they typed none. */
	lead: string;
	/** What the line says past its indent. Never empty, and never ending in a space. */
	runs: ExportRun[];
	/**
	 * Begun by a hard break in the line above -- the author's own break
	 * inside a paragraph -- and not on a line of its own.
	 */
	broken: boolean;
}

/**
 * One block of a note's writing: a heading, or a paragraph as the grammar
 * parts them, which is every line down to the next blank one. Whatever is
 * neither -- a list's items, a quote, a table's rows -- comes as paragraphs,
 * its marks gone and its words kept, as the plain text reads it.
 */
export interface ExportBlock {
	kind: 'heading' | 'paragraph';
	/** A heading's level, one to six; nought for a paragraph. */
	level: number;
	/**
	 * How many blank lines the author left above it: the widest run of them
	 * since the block before, and nought for the first block of a note.
	 */
	gap: number;
	lines: ExportLine[];
}

const BOLD = 1;
const ITALIC = 2;

/** A stretch of one source line, with the dress its place in the body gives it. */
interface LinePart {
	text: string;
	dress: number;
}

/** The range holding an offset, among ranges in document order that never overlap. */
function rangeAt<T extends CountableRange>(ranges: readonly T[], offset: number): T | null {
	let low = 0;
	let high = ranges.length - 1;
	while (low <= high) {
		const mid = (low + high) >> 1;
		const range = ranges[mid];
		if (range === undefined) return null;
		if (offset < range.from) high = mid - 1;
		else if (offset >= range.to) low = mid + 1;
		else return range;
	}
	return null;
}

/**
 * One line's parts as it is written out: the indent the author typed, kept
 * as typed, and the rest in runs. The indent is measured before anything
 * collapses, so one typed in spaces keeps its width. Inner runs of ASCII
 * spaces collapse as the page collapses them, across a seam between two
 * dresses as within one; an ideographic space is a character of the writing
 * and stays. Null for a line that says nothing once its syntax is out.
 */
function lineOfParts(parts: readonly LinePart[]): { lead: string; runs: ExportRun[] } | null {
	let raw = '';
	const dress: number[] = [];
	for (const part of parts) {
		raw += part.text;
		for (let unit = 0; unit < part.text.length; unit += 1) dress.push(part.dress);
	}
	const lead = raw.length - raw.trimStart().length;
	const end = raw.trimEnd().length;
	if (end <= lead) return null;
	const runs: ExportRun[] = [];
	let text = '';
	let worn = dress[lead] ?? 0;
	const close = (): void => {
		if (text.length === 0) return;
		runs.push({
			text,
			...((worn & BOLD) === 0 ? {} : { bold: true as const }),
			...((worn & ITALIC) === 0 ? {} : { italic: true as const }),
		});
		text = '';
	};
	const gapAt = (at: number): boolean => raw[at] === ' ' || raw[at] === '\t';
	for (let at = lead; at < end; at += 1) {
		const own = dress[at] ?? 0;
		if (own !== worn) {
			close();
			worn = own;
		}
		if (gapAt(at) && gapAt(at + 1)) {
			// Two or more in a row are one space, in the dress of the first.
			text += ' ';
			while (gapAt(at + 1)) at += 1;
			continue;
		}
		text += raw[at] ?? '';
	}
	close();
	return { lead: raw.slice(0, lead), runs };
}

/**
 * One note's body as the blocks of writing it holds, in order, or none for
 * a note holding no writing.
 *
 * Read line by line over the SOURCE, because the source is where a blank
 * line means something. Each source line is one of three things once the
 * syntax is out of it: blank as the author left it, which is spacing;
 * nothing at all, which was syntax alone -- a fence, an embed, a comment, a
 * heading's underline -- and vanishes without leaving a gap; or words. Blank
 * runs parted only by vanished lines are one gap, as wide as the widest of
 * them, so a code block between two paragraphs leaves the one blank line the
 * author put on either side of it rather than the sum.
 *
 * Lines of words that stand in one paragraph of the grammar, or one
 * heading, are one block. A line set under another with no blank line
 * between them is the same paragraph on a new line, as the page shows it.
 */
export function exportBlocks(
	body: string,
	excluded: readonly CountableRange[],
): ExportBlock[] {
	const pieces = countablePieces(body, excluded, {
		headings: 'count',
		hardBreak: 'newline',
		entities: 'decode',
	});
	const shape = proseShape(body);
	// Emphasis nests, bold inside bold as leaning inside leaning, so the
	// ranges of one kind may hold one another and are no list to search by
	// halves: any that holds the offset dresses it.
	const holds = (ranges: readonly CountableRange[], offset: number): boolean =>
		ranges.some((range) => offset >= range.from && offset < range.to);
	const dressAt = (offset: number): number =>
		(holds(shape.bold, offset) ? BOLD : 0) | (holds(shape.italic, offset) ? ITALIC : 0);
	// The source's lines, and what each still says once the syntax is out.
	const lineStarts: number[] = [0];
	for (let index = body.indexOf('\n'); index !== -1; index = body.indexOf('\n', index + 1)) {
		lineStarts.push(index + 1);
	}
	const lineOf = (offset: number): number => {
		let low = 0;
		let high = lineStarts.length - 1;
		while (low < high) {
			const mid = Math.ceil((low + high) / 2);
			if ((lineStarts[mid] ?? 0) <= offset) low = mid;
			else high = mid - 1;
		}
		return low;
	};
	const content: LinePart[][] = lineStarts.map(() => []);
	// Where each line's first word stands in the body, which says the block
	// it belongs to. The word, not the space before it: a quote's mark and
	// the space after it stand outside the paragraph they open.
	const anchor: (number | null)[] = lineStarts.map(() => null);
	const headingLine: boolean[] = lineStarts.map(() => false);
	// The lines a hard break runs into, which continue rather than begin.
	const continued: boolean[] = lineStarts.map(() => false);
	for (const piece of pieces) {
		// A stand-in's newline is a hard break's: it ends the line and puts
		// nothing on it, and what follows belongs to the line after by its own
		// offset. The body's own text is cut at its newlines, each part on
		// the line its offset says.
		if (piece.from === null && piece.text === '\n') {
			const next = lineOf(piece.at) + 1;
			if (next < continued.length) continued[next] = true;
			continue;
		}
		let offset = 0;
		for (const part of piece.text.split('\n')) {
			const at = (piece.from ?? piece.at) + offset;
			const line = lineOf(at);
			if (part.length > 0) {
				content[line]?.push({ text: part, dress: dressAt(at) });
				const word = part.length - part.trimStart().length;
				if (anchor[line] === null && word < part.length) anchor[line] = at + word;
				if (piece.heading === true) headingLine[line] = true;
			}
			offset += part.length + 1;
		}
	}

	const blocks: ExportBlock[] = [];
	// What the last block stands in, so the next line can tell whether it
	// stands there too.
	let within: CountableRange | null = null;
	let run = 0;
	let gap = 0;
	for (let index = 0; index < lineStarts.length; index += 1) {
		const start = lineStarts[index] ?? 0;
		const end = index + 1 < lineStarts.length ? (lineStarts[index + 1] ?? 0) - 1 : body.length;
		if (body.slice(start, end).trim().length === 0) {
			run += 1;
			gap = Math.max(gap, run);
			continue;
		}
		const written = lineOfParts(content[index] ?? []);
		if (written === null) {
			run = 0;
			continue;
		}
		const above = blocks.length > 0 ? gap : 0;
		run = 0;
		gap = 0;
		const at = anchor[index] ?? start;
		const heading = headingLine[index] === true;
		const holder: CountableRange | null = heading
			? rangeAt(shape.headings, at)
			: rangeAt(shape.paragraphs, at);
		const line: ExportLine = { ...written, broken: continued[index] === true };
		const last = blocks[blocks.length - 1];
		if (
			last !== undefined &&
			above === 0 &&
			holder !== null &&
			holder === within &&
			(last.kind === 'heading') === heading
		) {
			last.lines.push(line);
			continue;
		}
		within = holder;
		blocks.push({
			kind: heading ? 'heading' : 'paragraph',
			level: heading ? (rangeAt(shape.headings, at)?.level ?? 1) : 0,
			gap: above,
			lines: [line],
		});
	}
	return blocks;
}

/** A line's words past its indent, the dress of its runs set aside. */
export function exportLineText(line: ExportLine): string {
	return line.runs.map((run) => run.text).join('');
}

/**
 * One note's body as plain text under the options, ending in one newline,
 * or the empty string for a note holding no writing.
 *
 * Every line of words is a paragraph of its own here, with the blank lines
 * between them as spacing, whether the author puts one there or not: plain
 * text has no paragraph but the line. The one line that is not a paragraph
 * is the one a hard break runs into -- the author's own break inside a
 * paragraph -- which continues the line above it. Headings survive as their
 * words alone, never indented.
 */
export function exportProse(
	body: string,
	excluded: readonly CountableRange[],
	options: ExportProseOptions,
): string {
	const indent = INDENTS[options.script];
	const out: string[] = [];
	for (const block of exportBlocks(body, excluded)) {
		if (options.paragraphSpacing) {
			for (let blank = 0; blank < block.gap; blank += 1) out.push('');
		}
		for (const line of block.lines) {
			const text = exportLineText(line);
			if (block.kind === 'heading' || line.broken || !options.indent) out.push(text);
			else out.push(line.lead.length > 0 ? line.lead + text : indent + text);
		}
	}
	return out.length === 0 ? '' : `${out.join('\n')}\n`;
}

/**
 * Several notes' texts as one file: each already ends in its newline, and the
 * separator stands between them with a blank line on either side, so a rule
 * never lands against the words above it -- which is what would make it a
 * heading's underline to a Markdown reader.
 */
export function joinChapters(
	chapters: readonly string[],
	separator: ExportSeparator,
): string {
	const parts = chapters.filter((chapter) => chapter.length > 0);
	const between =
		separator === 'rule' || separator === 'asterisks'
			? `\n${SEPARATOR_LINES[separator]}\n\n`
			: '\n';
	return parts.join(between);
}

/**
 * The name of one note's file in a folder export: its place in the manuscript
 * first, zero-padded so the folder lists in reading order, then its name.
 * Four digits at the least, so a manuscript that grows past a thousand notes
 * keeps the names it was exported under before.
 */
export function exportFileName(
	index: number,
	count: number,
	title: string,
	format: ExportFormat,
): string {
	const width = Math.max(4, String(count).length);
	return `${String(index + 1).padStart(width, '0')} ${title}.${format}`;
}
