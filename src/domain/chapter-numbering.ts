/**
 * Automatic chapter numbers: the next number for a new manuscript note, read
 * off the title of the note before it, and the renumbering of the notes
 * after it -- up by one when a numbered note arrives, down by one when one
 * goes, so the numbers close over the gap a merge leaves.
 *
 * A title carries its number in one of a few spellings -- Chinese numerals,
 * Arabic numerals, zero-padded Arabic numerals -- and the reader chooses a
 * rule: one of three presets, or custom rules of their own, of which one
 * runs at a time. A custom rule is written either as a format -- the
 * numbered head as it is spelled, with a placeholder where the number goes,
 * from which both the reading and the first number follow, and which a
 * name matches only in that spelling -- or as a
 * regular expression, which reads numbers but cannot write the first one
 * unless the reader spells it out beside it. Reading a number never guesses
 * past the rule, and writing one back keeps the spelling the title already
 * had: `第十章` moves to `第十一章`, `第 9 章` to `第 10 章`, `Chapter 0009`
 * to `Chapter 0010`. Only a manuscript with nothing to count on from takes
 * the rule's own seed.
 *
 * Kept free of Obsidian types and of the DOM.
 */

export const CHAPTER_NUMBERING_STYLES = [
	'off',
	'chinese',
	'chinese-arabic',
	'english',
	'custom',
] as const;

export type ChapterNumberingStyle = (typeof CHAPTER_NUMBERING_STYLES)[number];

export function isChapterNumberingStyle(
	value: unknown,
): value is ChapterNumberingStyle {
	return (
		value === 'off' ||
		value === 'chinese' ||
		value === 'chinese-arabic' ||
		value === 'english' ||
		value === 'custom'
	);
}

export const CHAPTER_RULE_KINDS = ['format', 'regex'] as const;

/** The language a custom rule is written in. */
export type ChapterRuleKind = (typeof CHAPTER_RULE_KINDS)[number];

export function isChapterRuleKind(value: unknown): value is ChapterRuleKind {
	return value === 'format' || value === 'regex';
}

/** One custom rule as the settings hold it. */
export interface ChapterNumberRule {
	id: string;
	kind: ChapterRuleKind;
	/**
	 * A format rule: the numbered head as it is written, with `{n}`, `{nnnn}`
	 * or `{zh}` where the number goes. A regex rule: a regular expression a
	 * numbered name matches, its first group the number, or the first run of
	 * numerals in the match.
	 */
	text: string;
	/**
	 * A regex rule's first number, written out, for a manuscript with nothing
	 * numbered; empty for none. A format rule spells its own and ignores it.
	 */
	seed: string;
	/** Whether the rule runs: one at most does, and the settings keep it so. */
	enabled: boolean;
}

/** What the settings hold: the style, and the custom rules. */
export interface ChapterNumberingSettings {
	style: ChapterNumberingStyle;
	rules: readonly ChapterNumberRule[];
}

/** A fresh id for a rule the settings tab is about to create. */
export function newChapterRuleId(): string {
	const salt = Math.floor(Math.random() * 0x7fffffff).toString(36);
	return `numbering-${Date.now().toString(36)}-${salt}`;
}

/**
 * Stored rules read back with junk dropped: an entry missing its shape or
 * its text disappears, a duplicated id keeps its first reading, and only the
 * first rule found running stays running, since one runs at a time.
 */
export function sanitizeChapterNumberRules(value: unknown): ChapterNumberRule[] {
	if (!Array.isArray(value)) return [];
	const rules: ChapterNumberRule[] = [];
	const seen = new Set<string>();
	let running = false;
	for (const entry of value) {
		if (typeof entry !== 'object' || entry === null) continue;
		const rule = entry as Record<string, unknown>;
		if (typeof rule.id !== 'string' || rule.id.length === 0) continue;
		if (seen.has(rule.id)) continue;
		if (!isChapterRuleKind(rule.kind)) continue;
		if (typeof rule.text !== 'string') continue;
		const text = rule.text.trim();
		if (text.length === 0) continue;
		seen.add(rule.id);
		const enabled: boolean = rule.enabled !== false && !running;
		running = running || enabled;
		rules.push({
			id: rule.id,
			kind: rule.kind,
			text,
			seed: typeof rule.seed === 'string' ? rule.seed.trim() : '',
			enabled,
		});
	}
	return rules;
}

/** The rule that runs, or null while none does. */
export function runningChapterRule(
	rules: readonly ChapterNumberRule[],
): ChapterNumberRule | null {
	return rules.find((rule) => rule.enabled) ?? null;
}

/** A number read out of a title, with where its numerals stand. */
export interface ChapterNumber {
	number: number;
	/** The numeral run, as offsets into the title. */
	from: number;
	to: number;
	spelling: 'arabic' | 'chinese';
	/**
	 * The width the rule spells an Arabic number in, when it declares one:
	 * two for `{nn}`. Kept so a number stepped past a power of ten stays as
	 * wide as the rule reads.
	 */
	width?: number;
}

export interface ChapterNumbering {
	readonly style: ChapterNumberingStyle;
	/** The title's number under this rule, or null when it carries none. */
	read(title: string): ChapterNumber | null;
	/** The title with its number one higher, spelled as it was; null when unnumbered. */
	increment(title: string): string | null;
	/**
	 * The title with its number one lower, spelled as it was; null when
	 * unnumbered, or numbered one, since there is nothing below one to spell.
	 */
	decrement(title: string): string | null;
	/**
	 * The title with its number moved by `by`, spelled as it was; null when
	 * unnumbered, or when that would take it below one.
	 */
	shift(title: string, by: number): string | null;
	/** The numbered head of a title -- up to its unit word -- or null when unnumbered. */
	head(title: string): string | null;
	/**
	 * The first head a manuscript with nothing to count on from is given, or
	 * null for a rule that reads numbers but cannot write the first one.
	 */
	seed(): string | null;
}

/** Why a custom rule cannot be used, for the rule dialog to say. */
export type ChapterRuleProblem = 'pattern' | 'format';

const CHINESE_DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const CHINESE_UNITS = ['', '十', '百', '千'];
const CHINESE_NUMERAL_CHARS = '零〇一二三四五六七八九十百千两';
const CHINESE_DIGIT_VALUES: Readonly<Record<string, number>> = {
	零: 0,
	〇: 0,
	一: 1,
	二: 2,
	两: 2,
	三: 3,
	四: 4,
	五: 5,
	六: 6,
	七: 7,
	八: 8,
	九: 9,
};
const CHINESE_UNIT_VALUES: Readonly<Record<string, number>> = {
	十: 10,
	百: 100,
	千: 1000,
};

/**
 * A whole number from 1 to 9999 in Chinese numerals as chapter titles spell
 * them: 十 rather than 一十 at the head, one 零 for any run of zeros inside,
 * nothing for zeros at the end, and 二 throughout.
 */
export function toChineseNumeral(value: number): string {
	if (!Number.isInteger(value) || value < 1 || value > 9999) {
		return String(value);
	}
	const digits = String(value);
	let out = '';
	let zeroPending = false;
	for (let index = 0; index < digits.length; index += 1) {
		const digit = Number(digits.charAt(index));
		const position = digits.length - 1 - index;
		if (digit === 0) {
			zeroPending = out.length > 0;
			continue;
		}
		if (zeroPending) {
			out += CHINESE_DIGITS[0];
			zeroPending = false;
		}
		if (!(digit === 1 && position === 1 && out.length === 0)) {
			out += CHINESE_DIGITS[digit];
		}
		out += CHINESE_UNITS[position];
	}
	return out;
}

/**
 * The number a run of Chinese numerals spells, or null for a run that spells
 * none. Lenient in the ways titles are: 两 for two, 〇 for zero, a unit
 * without a digit before it worth one of itself.
 */
export function parseChineseNumeral(text: string): number | null {
	if (text.length === 0) return null;
	let total = 0;
	let digit: number | null = null;
	for (const character of text) {
		const value = CHINESE_DIGIT_VALUES[character];
		if (value !== undefined) {
			digit = value;
			continue;
		}
		const unit = CHINESE_UNIT_VALUES[character];
		if (unit === undefined) return null;
		total += (digit ?? 1) * unit;
		digit = null;
	}
	if (digit !== null) total += digit;
	return total >= 1 ? total : null;
}

const ARABIC_RUN = /\d+/u;
const CHINESE_RUN = new RegExp(`[${CHINESE_NUMERAL_CHARS}]+`, 'u');
/** The unit word a Chinese head ends on, when one follows the numerals. */
const UNIT_WORD = /^\s*[章回节卷部话集幕篇]/u;
const FORMAT_PLACEHOLDER = /\{(n+|zh)\}/gu;

/** The numeral run in `text` from `offset` on, as a number with its place. */
function readRun(
	text: string,
	offset: number,
	width?: number,
): ChapterNumber | null {
	const arabic = ARABIC_RUN.exec(text);
	const chinese = CHINESE_RUN.exec(text);
	const first =
		arabic === null
			? chinese
			: chinese === null || arabic.index <= chinese.index
				? arabic
				: chinese;
	if (first === null) return null;
	const run = first[0];
	const spelling = first === arabic ? 'arabic' : 'chinese';
	const number =
		spelling === 'arabic' ? Number.parseInt(run, 10) : parseChineseNumeral(run);
	if (number === null || !Number.isSafeInteger(number) || number < 1) return null;
	return {
		number,
		from: offset + first.index,
		to: offset + first.index + run.length,
		spelling,
		...(width === undefined || spelling !== 'arabic' ? {} : { width }),
	};
}

/**
 * The number spelled as the run it replaces was: script kept, and zero-padded
 * as the title spells it or as wide as the rule declares, whichever is wider,
 * so `第 10 章` under `{nn}` steps down to `第 09 章` and never out of the rule.
 */
function spellLike(title: string, found: ChapterNumber, next: number): string {
	if (found.spelling === 'chinese') return toChineseNumeral(next);
	const run = title.slice(found.from, found.to);
	const kept = run.length > 1 && run.startsWith('0') ? run.length : 0;
	const width = Math.max(kept, found.width ?? 0);
	return width > 0 ? String(next).padStart(width, '0') : String(next);
}

function headOf(title: string, found: ChapterNumber): string {
	const unit = UNIT_WORD.exec(title.slice(found.to));
	return title.slice(0, found.to + (unit === null ? 0 : unit[0].length));
}

/** The custom format with its placeholders spelled for `value`. */
export function formatChapterNumber(format: string, value: number): string {
	return format.replace(FORMAT_PLACEHOLDER, (_match, token: string) =>
		token === 'zh' ? toChineseNumeral(value) : String(value).padStart(token.length, '0'),
	);
}

function buildNumbering(
	style: ChapterNumberingStyle,
	read: (title: string) => ChapterNumber | null,
	seed: string | null,
	head: (title: string, found: ChapterNumber) => string = headOf,
): ChapterNumbering {
	const moved = (title: string, by: number): string | null => {
		const found = read(title);
		if (found === null || found.number + by < 1) return null;
		return (
			title.slice(0, found.from) +
			spellLike(title, found, found.number + by) +
			title.slice(found.to)
		);
	};
	return {
		style,
		read,
		increment: (title) => moved(title, 1),
		decrement: (title) => moved(title, -1),
		shift: (title, by) => (Number.isSafeInteger(by) ? moved(title, by) : null),
		head: (title) => {
			const found = read(title);
			return found === null ? null : head(title, found);
		},
		seed: () => seed,
	};
}

/**
 * Where a match's group stands, read off the match's own indices (the `d`
 * flag) rather than searched for in the match: a literal earlier in the
 * pattern that happens to spell the same numerals -- a volume number before
 * the chapter's -- must never be taken for the number.
 */
function groupSpan(
	match: RegExpExecArray,
	group: number,
): [number, number] | null {
	const indexed = match as RegExpExecArray & {
		indices?: ([number, number] | undefined)[];
	};
	return indexed.indices?.[group] ?? null;
}

/**
 * A reader for a pattern whose first group is the numeral run, compiled with
 * the `d` flag; `width` is the digit width the rule declares, if any.
 */
function presetReader(
	pattern: RegExp,
	width?: number,
): (title: string) => ChapterNumber | null {
	return (title) => {
		const match = pattern.exec(title);
		if (match === null) return null;
		const group = match[1];
		const span = groupSpan(match, 1);
		if (group === undefined || span === null) return null;
		return readRun(group, span[0], width);
	};
}

/**
 * Why a rule written as `kind` cannot be used, or null when it can: a
 * regular expression that does not compile, or a format with nothing in it
 * to put a number into.
 */
export function chapterRuleProblem(
	kind: ChapterRuleKind,
	text: string,
): ChapterRuleProblem | null {
	if (kind === 'regex') {
		try {
			new RegExp(text, 'du');
			return null;
		} catch {
			return 'pattern';
		}
	}
	FORMAT_PLACEHOLDER.lastIndex = 0;
	return FORMAT_PLACEHOLDER.test(text) ? null : 'format';
}

const REGEX_SPECIALS = /[.*+?^${}()|[\]\\]/gu;
const FORMAT_SPLIT = /(\{(?:n+|zh)\})/u;

/**
 * The pattern a format describes, matching the style as it is written: the
 * literal parts as they stand, a space where the format has one, and its
 * first placeholder the numeral run the reader takes -- `{n}` any run of
 * digits, `{nnnn}` at least that many, so `第 {nnnn} 章` reads `第 0003 章`
 * and `第 10000 章` but not `第 3 章`, which is a name in another style;
 * `{zh}` a run of Chinese numerals. Later placeholders match without being
 * read. Anchored at the head, since a format spells the head and the name
 * follows it; case-blind, as the English preset is, since case is not a
 * style. The width the first placeholder declares comes back beside the
 * pattern, for the numbers written under it to keep.
 */
function formatRulePattern(format: string): { pattern: RegExp; width?: number } {
	let group = false;
	let width: number | undefined;
	const source = format
		.split(FORMAT_SPLIT)
		.map((part) => {
			if (part.length === 0) return '';
			if (FORMAT_SPLIT.test(part)) {
				const fixed =
					part !== '{zh}' && part.length > 3 ? part.length - 2 : undefined;
				const run =
					part === '{zh}'
						? `[${CHINESE_NUMERAL_CHARS}]+`
						: fixed === undefined
							? '\\d+'
							: `\\d{${fixed},}`;
				const open = group ? '(?:' : '(';
				if (!group) width = fixed;
				group = true;
				return `${open}${run})`;
			}
			return part.replace(REGEX_SPECIALS, '\\$&').replace(/\s+/gu, '\\s+');
		})
		.join('');
	return {
		pattern: new RegExp(`^${source}`, 'diu'),
		...(width === undefined ? {} : { width }),
	};
}

/**
 * One custom rule compiled, or null for none, or one that cannot be used. A
 * format rule reads through the pattern its format describes and seeds
 * with its format spelled for one. A regex rule's first capture group is
 * the number when it has one; otherwise the first run of Arabic or Chinese
 * numerals inside the match is, which is how a pattern written to describe
 * a whole title -- `^第\s*\d{4}\s*章\s+.+$` -- still says which part is
 * the number. It seeds with the first number written beside it, or not at
 * all.
 */
export function compileChapterRule(
	rule: ChapterNumberRule | null,
): ChapterNumbering | null {
	if (rule === null || chapterRuleProblem(rule.kind, rule.text) !== null) {
		return null;
	}
	if (rule.kind === 'format') {
		const { pattern, width } = formatRulePattern(rule.text);
		return buildNumbering(
			'custom',
			presetReader(pattern, width),
			formatChapterNumber(rule.text, 1),
			// The head is the format spelled for the number, whatever follows
			// the placeholder included, so a note named from the offer is
			// read by the rule that made it.
			(_title, found) => formatChapterNumber(rule.text, found.number),
		);
	}
	const pattern = new RegExp(rule.text, 'du');
	const read = (title: string): ChapterNumber | null => {
		const match = pattern.exec(title);
		if (match === null) return null;
		const group = match[1];
		const span = group === undefined ? null : groupSpan(match, 1);
		if (group !== undefined && span !== null) return readRun(group, span[0]);
		return readRun(match[0], match.index);
	};
	return buildNumbering('custom', read, rule.seed.length > 0 ? rule.seed : null);
}

/**
 * The rule in force, or null while numbering is off, or custom with no rule
 * running or a running rule that cannot be used.
 */
export function compileChapterNumbering(
	settings: ChapterNumberingSettings,
): ChapterNumbering | null {
	switch (settings.style) {
		case 'off':
			return null;
		case 'chinese':
			return buildNumbering(
				'chinese',
				presetReader(
					new RegExp(`^第\\s*([${CHINESE_NUMERAL_CHARS}]+)\\s*章`, 'du'),
				),
				'第一章',
			);
		case 'chinese-arabic':
			return buildNumbering(
				'chinese-arabic',
				presetReader(new RegExp('^第\\s*(\\d+)\\s*章', 'du')),
				'第 1 章',
			);
		case 'english':
			return buildNumbering(
				'english',
				presetReader(new RegExp('^chapter\\s+(\\d+)', 'diu')),
				'Chapter 1',
			);
		case 'custom':
			return compileChapterRule(runningChapterRule(settings.rules));
	}
}

/** One later note whose number moves by one. */
export interface ChapterFollower {
	/** Its place in the titles handed in. */
	index: number;
	title: string;
	/** The title it will carry. */
	next: string;
}

export interface ChapterNumberProposal {
	/** The numbered head the new note is offered, or null for none. */
	head: string | null;
	/** Every numbered note after the insertion point, each moved up by one. */
	followers: ChapterFollower[];
}

export interface ChapterRemovalProposal {
	/** Every numbered note after the one going, each moved down by one. */
	followers: ChapterFollower[];
}

/**
 * What a new note placed at `insertAt` -- an index into `titles`, the notes
 * in reading order, `titles.length` for the end -- is offered. The note
 * before it is the one that says: numbered, the new note takes the next
 * number and the numbered notes after it move up by one; not numbered, the
 * new note is offered nothing -- unless nothing in the manuscript is
 * numbered under the rule at all, or there is no note before it, in which
 * case the rule's own first number is offered -- when it has one to offer.
 */
export function proposeChapterNumber(
	titles: readonly string[],
	insertAt: number,
	numbering: ChapterNumbering,
): ChapterNumberProposal {
	const at = Math.max(0, Math.min(insertAt, titles.length));
	const previous = at === 0 ? undefined : titles[at - 1];
	let head: string | null;
	if (previous === undefined) {
		head = numbering.seed();
	} else {
		const raised = numbering.increment(previous);
		if (raised !== null) head = numbering.head(raised);
		else if (titles.some((title) => numbering.read(title) !== null)) head = null;
		else head = numbering.seed();
	}
	if (head === null) return { head, followers: [] };
	const followers: ChapterFollower[] = [];
	titles.forEach((title, index) => {
		if (index < at) return;
		const next = numbering.increment(title);
		if (next !== null) followers.push({ index, title, next });
	});
	return { head, followers };
}

/**
 * What the removal of the note at `removeAt` -- an index into `titles`, the
 * notes in reading order -- asks of the notes after it: the mirror of an
 * insertion. A numbered note going leaves a gap in the count, and the
 * numbered notes after it close it by moving down by one, unnumbered notes
 * left where they are; an unnumbered note going leaves the count as it was,
 * so nothing moves. A note already numbered one has nothing below it to move
 * to and stays.
 */
export function proposeChapterRemoval(
	titles: readonly string[],
	removeAt: number,
	numbering: ChapterNumbering,
): ChapterRemovalProposal {
	const removed = titles[removeAt];
	if (removed === undefined || numbering.read(removed) === null) {
		return { followers: [] };
	}
	const followers: ChapterFollower[] = [];
	titles.forEach((title, index) => {
		if (index <= removeAt) return;
		const next = numbering.decrement(title);
		if (next !== null) followers.push({ index, title, next });
	});
	return { followers };
}

/**
 * Whether a manuscript counts without a break under the rule: of the notes
 * that carry a number, in reading order, each is one higher than the one
 * before it. Notes that carry none stand outside the count -- a prologue, an
 * interlude -- and do not break it. A manuscript in which nothing is numbered
 * has no count to keep, so it is continuous only while it is empty.
 */
export function chapterCountIsContinuous(
	titles: readonly string[],
	numbering: ChapterNumbering,
): boolean {
	let previous: number | null = null;
	for (const title of titles) {
		const found = numbering.read(title);
		if (found === null) continue;
		if (previous !== null && found.number !== previous + 1) return false;
		previous = found.number;
	}
	return previous !== null || titles.length === 0;
}

export interface ChapterRunProposal {
	/** The name each new note takes, in the run's order. */
	titles: string[];
	/** The numbered head of the run's first note and of its last. */
	first: string;
	last: string;
	/** Every numbered note after the insertion point, each moved up by the run's length. */
	followers: ChapterFollower[];
}

/**
 * What a run of new notes set down together at `insertAt` -- an index into
 * `titles`, the notes in reading order -- is named, where the count can take
 * them: only a manuscript that counts without a break is offered this, so
 * the count still runs without one afterwards. The run takes the numbers
 * after the numbered note before it, or the count's own first number where
 * none stands before, and every numbered note after the run moves up by its
 * length. A new note whose name already carries a number has that number
 * rewritten; any other takes its number's head before its name. Null when
 * the count is broken, when nothing is numbered in a manuscript that holds
 * notes, or when the rule has no first number to start an empty one with.
 */
export function proposeChapterRun(
	titles: readonly string[],
	insertAt: number,
	incoming: readonly string[],
	numbering: ChapterNumbering,
): ChapterRunProposal | null {
	const proposal = proposeChapterArrangement(
		titles,
		insertAt,
		incoming.map((title) => ({ incoming: title })),
		numbering,
	);
	if (proposal === null) return null;
	const { first, last, followers } = proposal;
	return { titles: proposal.titles, first, last, followers };
}

/**
 * One note of a run set down together: a note the manuscript holds already,
 * by its place among the titles, or a new one, by the name it comes under.
 */
export type ChapterRunItem = { held: number } | { incoming: string };

export interface ChapterArrangementProposal {
	/** The name each note of the run carries afterwards, in the run's order. */
	titles: string[];
	/** The numbered head of the first note of the run that carries a number, and of the last; empty where none does. */
	first: string;
	last: string;
	/** How many notes of the run carry a number afterwards. */
	numbered: number;
	/** Every note outside the run whose number moves, in reading order. */
	followers: ChapterFollower[];
	/** The run's own notes that the manuscript held already and whose number moves. */
	moved: ChapterFollower[];
}

/**
 * `proposeChapterRun` for a run that may hold notes of the manuscript's
 * own, taken from where they stand and set down again with the rest. The
 * place is still an index into `titles` as they read now, the notes that
 * move among them. Afterwards the count runs as it did: of the notes that
 * carry a number, in the order the manuscript then reads in, the first
 * keeps the count's first number and each one after it is one higher. A
 * new note is always numbered, as a run of new notes is. A note the
 * manuscript held keeps what it is: numbered, it takes the number of the
 * place it went to, and unnumbered it stays outside the count wherever it
 * stands. So a note taken from ahead of the run leaves the notes between
 * one lower, and one taken from behind it leaves them one higher.
 *
 * Null wherever `proposeChapterRun` is, and for a run that names a note
 * twice or one that is not there.
 */
export function proposeChapterArrangement(
	titles: readonly string[],
	insertAt: number,
	run: readonly ChapterRunItem[],
	numbering: ChapterNumbering,
): ChapterArrangementProposal | null {
	if (run.length === 0 || !chapterCountIsContinuous(titles, numbering)) return null;
	const at = Math.max(0, Math.min(insertAt, titles.length));
	const held = new Set<number>();
	for (const item of run) {
		if (!('held' in item)) continue;
		if (held.has(item.held) || titles[item.held] === undefined) return null;
		held.add(item.held);
	}
	// The notes that stay where they are, and the run's place among them.
	const before: number[] = [];
	const after: number[] = [];
	titles.forEach((_title, index) => {
		if (held.has(index)) return;
		(index < at ? before : after).push(index);
	});
	const numberedTitle = (index: number | undefined): string | null => {
		const title = index === undefined ? undefined : titles[index];
		return title !== undefined && numbering.read(title) !== null ? title : null;
	};
	// The title the run's heads are spelled from: the numbered note that
	// stays before the run, else the first numbered note there is, else the
	// rule's own first number in a manuscript with nothing in it.
	let base: string | null = null;
	for (let index = before.length - 1; index >= 0 && base === null; index -= 1) {
		base = numberedTitle(before[index]);
	}
	base ??= after.map(numberedTitle).find((title) => title !== null) ?? null;
	base ??= titles.find((title) => numbering.read(title) !== null) ?? numbering.seed();
	const spelled = base === null ? null : numbering.read(base);
	if (base === null || spelled === null) return null;
	const counted = base;
	// The count's first number, which the first numbered note keeps.
	const opening = titles.map((title) => numbering.read(title)).find((found) => found !== null);
	let next = (opening ?? spelled).number;

	const followers: ChapterFollower[] = [];
	const moved: ChapterFollower[] = [];
	const heads: string[] = [];
	const named: string[] = [];
	/** A note the manuscript holds, under the number of the place it stands at; false when it cannot be spelled. */
	const settle = (index: number, changed: ChapterFollower[]): string | false => {
		const title = titles[index] ?? '';
		const own = numbering.read(title);
		if (own === null) return title;
		const target = next;
		next += 1;
		if (target === own.number) return title;
		const renamed = numbering.shift(title, target - own.number);
		if (renamed === null) return false;
		changed.push({ index, title, next: renamed });
		return renamed;
	};
	for (const index of before) {
		if (settle(index, followers) === false) return null;
	}
	for (const item of run) {
		const title = 'held' in item ? (titles[item.held] ?? '') : item.incoming;
		const own = numbering.read(title);
		// A note of the manuscript's own that carries no number takes none.
		if ('held' in item && own === null) {
			named.push(title);
			continue;
		}
		const numbered = numbering.shift(counted, next - spelled.number);
		const head = numbered === null ? null : numbering.head(numbered);
		if (head === null) return null;
		if ('held' in item) {
			const name = settle(item.held, moved);
			if (name === false) return null;
			named.push(name);
		} else {
			const name =
				own === null
					? [head, title.trim()].filter((part) => part.length > 0).join(' ')
					: numbering.shift(title, next - own.number);
			if (name === null) return null;
			next += 1;
			named.push(name);
		}
		heads.push(head);
	}
	for (const index of after) {
		if (settle(index, followers) === false) return null;
	}
	return {
		titles: named,
		first: heads[0] ?? '',
		last: heads[heads.length - 1] ?? '',
		numbered: heads.length,
		followers,
		moved,
	};
}

// --- the notes a proposal is about -------------------------------------------

/** A manuscript note as a renumbering knows it: where it stands, and what it is called. */
export interface NumberedNote {
	path: string;
	title: string;
}

/** Where a new note goes among the notes there are: after one of them, before one, at the start, or at the end. */
export type ChapterPlacement =
	| { after: string }
	| { before: string }
	| { atStart: true }
	| { atEnd: true };

/** A proposal with the notes it was made over, each by its path, so a follower's index names a note. */
export type PlacedProposal<T> = T & { paths: string[] };

/**
 * The index a note placed so takes among `notes`, which are in reading
 * order. A note asked to go after one that is not among them goes last, as
 * a note at the end does.
 */
export function chapterInsertIndex(notes: readonly NumberedNote[], placement: ChapterPlacement): number {
	if ('atStart' in placement) return 0;
	if ('after' in placement) {
		const index = notes.findIndex((note) => note.path === placement.after);
		return index === -1 ? notes.length : index + 1;
	}
	if ('before' in placement) {
		const index = notes.findIndex((note) => note.path === placement.before);
		return index === -1 ? notes.length : index;
	}
	return notes.length;
}

/** `proposeChapterNumber` for a note placed among notes named by their paths. */
export function proposeChapterPlacement(
	notes: readonly NumberedNote[],
	placement: ChapterPlacement,
	numbering: ChapterNumbering,
): PlacedProposal<ChapterNumberProposal> {
	return {
		...proposeChapterNumber(
			notes.map((note) => note.title),
			chapterInsertIndex(notes, placement),
			numbering,
		),
		paths: notes.map((note) => note.path),
	};
}

/** `proposeChapterRun` for a run placed among notes named by their paths. */
export function proposeChapterRunPlacement(
	notes: readonly NumberedNote[],
	placement: ChapterPlacement,
	incoming: readonly string[],
	numbering: ChapterNumbering,
): PlacedProposal<ChapterRunProposal> | null {
	const proposal = proposeChapterRun(
		notes.map((note) => note.title),
		chapterInsertIndex(notes, placement),
		incoming,
		numbering,
	);
	return proposal === null ? null : { ...proposal, paths: notes.map((note) => note.path) };
}

/** A note of a run among notes named by their paths: one of them, or a new one by its name. */
export type PlacedRunItem = { held: string } | { incoming: string };

/**
 * `proposeChapterArrangement` for a run placed among notes named by their
 * paths. A run that holds a note which is not among them has no proposal.
 */
export function proposeChapterArrangementPlacement(
	notes: readonly NumberedNote[],
	placement: ChapterPlacement,
	run: readonly PlacedRunItem[],
	numbering: ChapterNumbering,
): PlacedProposal<ChapterArrangementProposal> | null {
	const items: ChapterRunItem[] = [];
	for (const item of run) {
		if ('incoming' in item) {
			items.push(item);
			continue;
		}
		const index = notes.findIndex((note) => note.path === item.held);
		if (index === -1) return null;
		items.push({ held: index });
	}
	const proposal = proposeChapterArrangement(
		notes.map((note) => note.title),
		chapterInsertIndex(notes, placement),
		items,
		numbering,
	);
	return proposal === null ? null : { ...proposal, paths: notes.map((note) => note.path) };
}

/** `proposeChapterRemoval` for the note at `removeAt` among notes named by their paths. */
export function proposeChapterRemovalAmong(
	notes: readonly NumberedNote[],
	removeAt: number,
	numbering: ChapterNumbering,
): PlacedProposal<ChapterRemovalProposal> {
	return {
		...proposeChapterRemoval(
			notes.map((note) => note.title),
			removeAt,
			numbering,
		),
		paths: notes.map((note) => note.path),
	};
}

/** The renames a proposal's followers ask for, each note by its path. */
export function followerRenames(proposal: {
	followers: readonly ChapterFollower[];
	paths: readonly string[];
}): { path: string; title: string }[] {
	return proposal.followers.flatMap((follower) => {
		const path = proposal.paths[follower.index];
		return path === undefined ? [] : [{ path, title: follower.next }];
	});
}
