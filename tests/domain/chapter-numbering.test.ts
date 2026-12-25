import { describe, expect, it } from 'vitest';

import {
	chapterCountIsContinuous,
	chapterInsertIndex,
	chapterRuleProblem,
	compileChapterNumbering,
	compileChapterRule,
	followerRenames,
	formatChapterNumber,
	isChapterNumberingStyle,
	parseChineseNumeral,
	proposeChapterArrangement,
	proposeChapterArrangementPlacement,
	proposeChapterNumber,
	proposeChapterPlacement,
	proposeChapterRemoval,
	proposeChapterRemovalAmong,
	proposeChapterRun,
	proposeChapterRunPlacement,
	runningChapterRule,
	sanitizeChapterNumberRules,
	toChineseNumeral,
	type ChapterNumbering,
	type ChapterNumberingSettings,
	type ChapterNumberRule,
	type ChapterRuleKind,
} from '../../src/domain';

const custom = (
	kind: ChapterRuleKind,
	text: string,
	seed = '',
	enabled = true,
): ChapterNumberRule => ({ id: `${kind}:${text}`, kind, text, seed, enabled });

const rule = (
	style: ChapterNumberingSettings['style'],
	rules: ChapterNumberRule[] = [],
): ChapterNumbering => {
	const numbering = compileChapterNumbering({ style, rules });
	if (numbering === null) throw new Error(`${style} did not compile`);
	return numbering;
};

describe('Chinese numerals', () => {
	it('spells numbers as chapter titles do', () => {
		expect(toChineseNumeral(1)).toBe('一');
		expect(toChineseNumeral(2)).toBe('二');
		expect(toChineseNumeral(10)).toBe('十');
		expect(toChineseNumeral(11)).toBe('十一');
		expect(toChineseNumeral(20)).toBe('二十');
		expect(toChineseNumeral(99)).toBe('九十九');
		expect(toChineseNumeral(100)).toBe('一百');
		expect(toChineseNumeral(101)).toBe('一百零一');
		expect(toChineseNumeral(110)).toBe('一百一十');
		expect(toChineseNumeral(111)).toBe('一百一十一');
		expect(toChineseNumeral(1000)).toBe('一千');
		expect(toChineseNumeral(1001)).toBe('一千零一');
		expect(toChineseNumeral(1010)).toBe('一千零一十');
		expect(toChineseNumeral(1100)).toBe('一千一百');
		expect(toChineseNumeral(2005)).toBe('二千零五');
		expect(toChineseNumeral(9999)).toBe('九千九百九十九');
	});

	it('reads every spelling it writes, from one to nine thousand and more', () => {
		for (let value = 1; value <= 9999; value += 1) {
			expect(parseChineseNumeral(toChineseNumeral(value)), String(value)).toBe(
				value,
			);
		}
	});

	it('reads the spellings titles use that it would not write', () => {
		expect(parseChineseNumeral('两百')).toBe(200);
		expect(parseChineseNumeral('一十')).toBe(10);
		expect(parseChineseNumeral('百')).toBe(100);
		expect(parseChineseNumeral('二十〇')).toBe(20);
		expect(parseChineseNumeral('')).toBeNull();
		expect(parseChineseNumeral('零')).toBeNull();
		expect(parseChineseNumeral('第一')).toBeNull();
	});

	it('leaves a number it cannot spell as digits', () => {
		expect(toChineseNumeral(0)).toBe('0');
		expect(toChineseNumeral(10000)).toBe('10000');
	});
});

describe('the preset rules', () => {
	it('read, raise and head a Chinese numeral title', () => {
		const chinese = rule('chinese');
		expect(chinese.read('第十章 相遇')).toMatchObject({ number: 10, from: 1, to: 2 });
		expect(chinese.increment('第十章 相遇')).toBe('第十一章 相遇');
		expect(chinese.increment('第 九 章')).toBe('第 十 章');
		expect(chinese.head('第十一章 相遇')).toBe('第十一章');
		expect(chinese.seed()).toBe('第一章');
		expect(chinese.read('第1章 相遇')).toBeNull();
		expect(chinese.read('番外 相遇')).toBeNull();
	});

	it('read, raise and head a spaced Arabic title', () => {
		const spaced = rule('chinese-arabic');
		expect(spaced.read('第 2 章 相遇')).toMatchObject({ number: 2, from: 2, to: 3 });
		expect(spaced.increment('第 2 章 相遇')).toBe('第 3 章 相遇');
		expect(spaced.increment('第9章')).toBe('第10章');
		expect(spaced.head('第 3 章 相遇')).toBe('第 3 章');
		expect(spaced.seed()).toBe('第 1 章');
		expect(spaced.read('第二章')).toBeNull();
	});

	it('read, raise and head an English title, whatever its case', () => {
		const english = rule('english');
		expect(english.read('Chapter 12: The Road')).toMatchObject({ number: 12 });
		expect(english.increment('Chapter 12: The Road')).toBe('Chapter 13: The Road');
		expect(english.increment('chapter 1')).toBe('chapter 2');
		expect(english.head('Chapter 13: The Road')).toBe('Chapter 13');
		expect(english.seed()).toBe('Chapter 1');
		expect(english.read('Prologue')).toBeNull();
	});

	it('keeps a zero-padded width when raising the number', () => {
		expect(rule('english').increment('Chapter 0009 The Road')).toBe(
			'Chapter 0010 The Road',
		);
		expect(rule('chinese-arabic').increment('第0099章')).toBe('第0100章');
		expect(rule('chinese-arabic').increment('第 9 章')).toBe('第 10 章');
	});

	it('changes only the number, a later number in the title left alone', () => {
		expect(rule('chinese-arabic').increment('第3章 3只猫')).toBe('第4章 3只猫');
		expect(rule('english').increment('Chapter 3 - 3 Doors')).toBe(
			'Chapter 4 - 3 Doors',
		);
	});
});

describe('a format rule', () => {
	it('reads through the pattern its format describes and seeds with it spelled for one', () => {
		const numbering = compileChapterRule(custom('format', '第{nnnn}章'));
		expect(numbering?.read('第0003章 相遇')).toMatchObject({ number: 3, from: 1, to: 5 });
		expect(numbering?.increment('第0003章 相遇')).toBe('第0004章 相遇');
		expect(numbering?.head('第0004章 相遇')).toBe('第0004章');
		expect(numbering?.seed()).toBe('第0001章');
		expect(numbering?.read('相遇')).toBeNull();
	});

	it('matches the style as written: {nnnn} is that many digits, and spaces stand where the format has them', () => {
		const spaced = compileChapterRule(custom('format', '第 {nnnn} 章'));
		expect(spaced?.read('第 0003 章 相遇')).toMatchObject({ number: 3, from: 2, to: 6 });
		// A name in another style is not numbered under this one.
		expect(spaced?.read('第 3 章 相遇')).toBeNull();
		expect(spaced?.read('第0003章 相遇')).toBeNull();
		const tight = compileChapterRule(custom('format', '第{nnnn}章'));
		expect(tight?.read('第 0003 章 相遇')).toBeNull();
		expect(tight?.read('第3章 相遇')).toBeNull();
		// {n} is any width, as the presets read.
		const any = compileChapterRule(custom('format', '第 {n} 章'));
		expect(any?.read('第 3 章 相遇')).toMatchObject({ number: 3 });
		expect(any?.read('第 0003 章 相遇')).toMatchObject({ number: 3 });
		// So a manuscript numbered in another style starts over in this one.
		if (spaced === null) throw new Error('did not compile');
		expect(
			proposeChapterNumber(['第 1 章 a', '第 2 章 b'], 2, spaced),
		).toEqual({ head: '第 0001 章', followers: [] });
	});

	it('is blind to case, as the English preset is, and keeps the title its own spelling', () => {
		const numbering = compileChapterRule(custom('format', 'Chapter {nnnn}'));
		expect(numbering?.read('chapter 0012 The Road')).toMatchObject({ number: 12 });
		expect(numbering?.read('Chapter 12 The Road')).toBeNull();
		expect(numbering?.increment('Chapter 0012 The Road')).toBe('Chapter 0013 The Road');
		expect(numbering?.head('Chapter 0013 The Road')).toBe('Chapter 0013');
		expect(numbering?.seed()).toBe('Chapter 0001');
	});

	it('reads and writes Chinese numerals through {zh}', () => {
		const numbering = compileChapterRule(custom('format', '卷{zh}'));
		expect(numbering?.increment('卷十 归途')).toBe('卷十一 归途');
		expect(numbering?.seed()).toBe('卷一');
		expect(numbering?.head('卷十一 归途')).toBe('卷十一');
	});

	it('takes the first placeholder as the number and matches the rest as written', () => {
		const numbering = compileChapterRule(custom('format', 'Part {n} of 9 (draft)'));
		expect(numbering?.read('Part 2 of 9 (draft) The Road')).toMatchObject({ number: 2, from: 5, to: 6 });
		expect(numbering?.increment('Part 2 of 9 (draft) The Road')).toBe('Part 3 of 9 (draft) The Road');
		// The parentheses are literal, not a group of the pattern's own.
		expect(numbering?.read('Part 2 of 9 draft The Road')).toBeNull();
		const twice = compileChapterRule(custom('format', '{n}-{zh}'));
		expect(twice?.read('3-三 x')).toMatchObject({ number: 3, from: 0, to: 1 });
	});

	it('spells the format placeholders', () => {
		expect(formatChapterNumber('第{n}章', 7)).toBe('第7章');
		expect(formatChapterNumber('第{nn}章', 7)).toBe('第07章');
		expect(formatChapterNumber('Chapter {nnnn}', 7)).toBe('Chapter 0007');
		expect(formatChapterNumber('第{zh}章', 12)).toBe('第十二章');
		expect(formatChapterNumber('{n}-{zh}', 3)).toBe('3-三');
	});
});

describe('a rule reads only its own numeral and keeps its spelling past a power of ten', () => {
	it('moves the chapter number, never a literal numeral earlier in the format', () => {
		const volumes = compileChapterRule(custom('format', '卷一 第{zh}章'));
		expect(volumes?.read('卷一 第一章 相遇')).toMatchObject({ number: 1, from: 4, to: 5 });
		expect(volumes?.increment('卷一 第一章 相遇')).toBe('卷一 第二章 相遇');
		expect(volumes?.head('卷一 第二章 相遇')).toBe('卷一 第二章');
		const books = compileChapterRule(custom('regex', '^Book 1 Chapter (\\d+)'));
		expect(books?.increment('Book 1 Chapter 1 Dawn')).toBe('Book 1 Chapter 2 Dawn');
		const twins = compileChapterRule(custom('regex', '^(?:\\d+)-(\\d+)'));
		expect(twins?.increment('12-12')).toBe('12-13');
	});

	it('offers a format head whole, whatever follows the placeholder, so the note it names is read by the rule', () => {
		const parts = compileChapterRule(custom('format', 'Part {n}:'));
		if (parts === null) throw new Error('did not compile');
		expect(parts.seed()).toBe('Part 1:');
		expect(parts.head('Part 3: Foo')).toBe('Part 3:');
		expect(proposeChapterNumber(['Part 1: A', 'Part 2: B', 'Part 3: C'], 3, parts)).toEqual({
			head: 'Part 4:',
			followers: [],
		});
		expect(parts.read('Part 4: New')).toMatchObject({ number: 4 });
		const dotted = compileChapterRule(custom('format', 'Chapter {n}.'));
		expect(dotted?.head('chapter 7. Dusk')).toBe('Chapter 7.');
		expect(dotted?.increment('chapter 7. Dusk')).toBe('chapter 8. Dusk');
	});

	it('keeps a fixed width across ten and a thousand, up and down', () => {
		const two = compileChapterRule(custom('format', 'Ch {nn}'));
		expect(two?.increment('Ch 99 x')).toBe('Ch 100 x');
		expect(two?.read('Ch 100 x')).toMatchObject({ number: 100 });
		expect(two?.decrement('Ch 10 x')).toBe('Ch 09 x');
		expect(two?.read('Ch 09 x')).toMatchObject({ number: 9 });
		const four = compileChapterRule(custom('format', 'Chapter {nnnn}'));
		expect(four?.decrement('Chapter 1000 x')).toBe('Chapter 0999 x');
		expect(four?.increment('Chapter 9999 x')).toBe('Chapter 10000 x');
		expect(four?.read('Chapter 10000 x')).toMatchObject({ number: 10000 });
		// {n} declares no width: the title's own spelling decides.
		const any = compileChapterRule(custom('format', '第 {n} 章'));
		expect(any?.decrement('第 10 章 b')).toBe('第 9 章 b');
		expect(any?.decrement('第 0010 章 b')).toBe('第 0009 章 b');
	});
});

describe('a regex rule', () => {
	const padded = custom('regex', '^第\\s*(?!0000)\\d{4}\\s*章\\s+.+$', '第0001章');
	const english = custom('regex', '^Chapter (?!0000)\\d{4}\\s+.+$');

	it('finds the number inside a match that has no group of its own', () => {
		const numbering = compileChapterRule(padded);
		expect(numbering?.read('第0003章 相遇')).toMatchObject({ number: 3, from: 1, to: 5 });
		expect(numbering?.increment('第0003章 相遇')).toBe('第0004章 相遇');
		expect(numbering?.head('第0004章 相遇')).toBe('第0004章');
		// The pattern asks for a title after the number, so a bare head is not one.
		expect(numbering?.read('第0003章')).toBeNull();
		expect(numbering?.read('第0000章 相遇')).toBeNull();
		const chapters = compileChapterRule(english);
		expect(chapters?.increment('Chapter 0012 The Road')).toBe('Chapter 0013 The Road');
		expect(chapters?.head('Chapter 0013 The Road')).toBe('Chapter 0013');
	});

	it('seeds with the first number written beside it, or not at all', () => {
		expect(compileChapterRule(padded)?.seed()).toBe('第0001章');
		expect(compileChapterRule(english)?.seed()).toBeNull();
		const unseeded = compileChapterRule(english);
		if (unseeded === null) throw new Error('did not compile');
		expect(proposeChapterNumber([], 0, unseeded)).toEqual({ head: null, followers: [] });
		expect(proposeChapterNumber(['Prologue'], 1, unseeded)).toEqual({ head: null, followers: [] });
	});

	it('takes the first group as the number when the pattern has one', () => {
		const numbering = compileChapterRule(custom('regex', '^Part (\\d+) of (\\d+)'));
		expect(numbering?.read('Part 2 of 9')).toMatchObject({ number: 2, from: 5, to: 6 });
		expect(numbering?.increment('Part 2 of 9')).toBe('Part 3 of 9');
	});

	it('reads Chinese numerals through a custom pattern', () => {
		const numbering = compileChapterRule(custom('regex', '^卷([一二三四五六七八九十百]+)', '卷一'));
		expect(numbering?.increment('卷十 归途')).toBe('卷十一 归途');
		expect(numbering?.seed()).toBe('卷一');
	});
});

describe('the custom rules together', () => {
	it('names what is wrong with a rule, and compiles nothing from it', () => {
		expect(chapterRuleProblem('regex', '^第(\\d')).toBe('pattern');
		expect(compileChapterRule(custom('regex', '^第(\\d'))).toBeNull();
		expect(chapterRuleProblem('format', '第章')).toBe('format');
		expect(compileChapterRule(custom('format', '第章'))).toBeNull();
		expect(chapterRuleProblem('format', '第{nnnn}章')).toBeNull();
		expect(chapterRuleProblem('regex', '^第\\d+章')).toBeNull();
		expect(compileChapterRule(null)).toBeNull();
	});

	it('runs the one rule that is enabled, and none when none is', () => {
		const paused = custom('format', 'Chapter {n}', '', false);
		const running = custom('format', '第{zh}章');
		expect(runningChapterRule([paused, running])?.text).toBe('第{zh}章');
		expect(runningChapterRule([paused])).toBeNull();
		expect(rule('custom', [paused, running]).seed()).toBe('第一章');
		expect(compileChapterNumbering({ style: 'custom', rules: [paused] })).toBeNull();
		expect(compileChapterNumbering({ style: 'custom', rules: [] })).toBeNull();
	});

	it('reads stored rules back with junk dropped and one rule running at most', () => {
		const kept = sanitizeChapterNumberRules([
			{ id: 'a', kind: 'format', text: ' 第{nnnn}章 ', enabled: true },
			{ id: 'b', kind: 'regex', text: '^Chapter \\d+', seed: ' Chapter 1 ', enabled: true },
			{ id: 'c', kind: 'format', text: '卷{zh}' },
			{ id: 'a', kind: 'format', text: 'again' },
			{ id: 'd', kind: 'roman', text: 'Chapter {n}' },
			{ id: 'e', kind: 'format', text: '   ' },
			{ id: '', kind: 'format', text: 'Chapter {n}' },
			'Chapter {n}',
			null,
		]);
		expect(kept).toEqual([
			{ id: 'a', kind: 'format', text: '第{nnnn}章', seed: '', enabled: true },
			{ id: 'b', kind: 'regex', text: '^Chapter \\d+', seed: 'Chapter 1', enabled: false },
			{ id: 'c', kind: 'format', text: '卷{zh}', seed: '', enabled: false },
		]);
		expect(sanitizeChapterNumberRules('rules')).toEqual([]);
		// The first rule found running is the one kept running.
		const later = sanitizeChapterNumberRules([
			{ id: 'a', kind: 'format', text: 'A {n}', enabled: false },
			{ id: 'b', kind: 'format', text: 'B {n}', enabled: true },
		]);
		expect(later.map((entry) => entry.enabled)).toEqual([false, true]);
	});

	it('is off when asked to be', () => {
		expect(compileChapterNumbering({ style: 'off', rules: [] })).toBeNull();
		expect(isChapterNumberingStyle('custom')).toBe(true);
		expect(isChapterNumberingStyle('roman')).toBe(false);
	});
});

describe('proposing the next number', () => {
	const titles = ['第一章 陨落', '第二章 斗气', '番外 回忆', '第三章 客人', '第四章 云岚宗'];
	const chinese = rule('chinese');

	it('raises the number of the note before, and moves the numbered notes after up by one', () => {
		expect(proposeChapterNumber(titles, 2, chinese)).toEqual({
			head: '第三章',
			followers: [
				{ index: 3, title: '第三章 客人', next: '第四章 客人' },
				{ index: 4, title: '第四章 云岚宗', next: '第五章 云岚宗' },
			],
		});
	});

	it('offers nothing after an unnumbered note while the manuscript is numbered', () => {
		expect(proposeChapterNumber(titles, 3, chinese)).toEqual({
			head: null,
			followers: [],
		});
	});

	it('starts from one before the first note, moving every numbered note up', () => {
		expect(proposeChapterNumber(titles, 0, chinese)).toEqual({
			head: '第一章',
			followers: [
				{ index: 0, title: '第一章 陨落', next: '第二章 陨落' },
				{ index: 1, title: '第二章 斗气', next: '第三章 斗气' },
				{ index: 3, title: '第三章 客人', next: '第四章 客人' },
				{ index: 4, title: '第四章 云岚宗', next: '第五章 云岚宗' },
			],
		});
	});

	it('starts from one in an empty manuscript, or one numbered by no rule', () => {
		expect(proposeChapterNumber([], 0, chinese)).toEqual({ head: '第一章', followers: [] });
		expect(proposeChapterNumber(['序章', '番外'], 2, chinese)).toEqual({
			head: '第一章',
			followers: [],
		});
	});

	it('appends after the last note with nothing to move', () => {
		expect(proposeChapterNumber(titles, titles.length, chinese)).toEqual({
			head: '第五章',
			followers: [],
		});
		// A place past the end is the end.
		expect(proposeChapterNumber(titles, 99, chinese).head).toBe('第五章');
	});

	it('keeps each follower in its own spelling', () => {
		const mixed = ['第 1 章 一', '第 2 章 二', '第03章 三'];
		expect(proposeChapterNumber(mixed, 1, rule('chinese-arabic'))).toEqual({
			head: '第 2 章',
			followers: [
				{ index: 1, title: '第 2 章 二', next: '第 3 章 二' },
				{ index: 2, title: '第03章 三', next: '第04章 三' },
			],
		});
	});
});

describe('lowering a number', () => {
	it('moves a number down by one in its own spelling', () => {
		expect(rule('chinese').decrement('第十一章 相遇')).toBe('第十章 相遇');
		expect(rule('chinese-arabic').decrement('第 10 章 相遇')).toBe('第 9 章 相遇');
		expect(rule('english').decrement('Chapter 0010 The Road')).toBe(
			'Chapter 0009 The Road',
		);
		expect(rule('english').decrement('Chapter 3 - 3 Doors')).toBe(
			'Chapter 2 - 3 Doors',
		);
	});

	it('has nowhere to go from one, and nothing to do for an unnumbered name', () => {
		expect(rule('english').decrement('Chapter 1')).toBeNull();
		expect(rule('chinese').decrement('第一章')).toBeNull();
		expect(rule('english').decrement('Prologue')).toBeNull();
	});
});

describe('proposing the numbers after a removal', () => {
	const titles = ['第一章 陨落', '第二章 斗气', '番外 回忆', '第三章 客人', '第四章 云岚宗'];
	const chinese = rule('chinese');

	it('moves the numbered notes after a numbered note down by one, closing the gap', () => {
		expect(proposeChapterRemoval(titles, 1, chinese)).toEqual({
			followers: [
				{ index: 3, title: '第三章 客人', next: '第二章 客人' },
				{ index: 4, title: '第四章 云岚宗', next: '第三章 云岚宗' },
			],
		});
	});

	it('moves nothing for an unnumbered note going, since the count did not hold it', () => {
		expect(proposeChapterRemoval(titles, 2, chinese)).toEqual({ followers: [] });
	});

	it('moves nothing after the last note, or for a place that is not a note', () => {
		expect(proposeChapterRemoval(titles, 4, chinese)).toEqual({ followers: [] });
		expect(proposeChapterRemoval(titles, 99, chinese)).toEqual({ followers: [] });
		expect(proposeChapterRemoval([], 0, chinese)).toEqual({ followers: [] });
	});

	it('leaves a note numbered one where it is, having nothing below one to offer', () => {
		expect(proposeChapterRemoval(['第一章 甲', '第一章 乙'], 0, chinese)).toEqual({
			followers: [],
		});
	});

	it('undoes what an insertion proposed', () => {
		const inserted = proposeChapterNumber(titles, 2, chinese);
		const moved = titles.map(
			(title, index) =>
				inserted.followers.find((follower) => follower.index === index)?.next ??
				title,
		);
		const withNew = [
			...moved.slice(0, 2),
			`${String(inserted.head)} 新`,
			...moved.slice(2),
		];
		expect(withNew).toEqual([
			'第一章 陨落',
			'第二章 斗气',
			'第三章 新',
			'番外 回忆',
			'第四章 客人',
			'第五章 云岚宗',
		]);
		const removed = proposeChapterRemoval(withNew, 2, chinese);
		const restored = withNew.map(
			(title, index) =>
				removed.followers.find((follower) => follower.index === index)?.next ??
				title,
		);
		restored.splice(2, 1);
		expect(restored).toEqual(titles);
	});
});

describe('a proposal over notes named by their paths', () => {
	const numbering = compileChapterNumbering({ style: 'english', rules: [] });
	if (numbering === null) throw new Error('The English preset is a rule.');
	const notes = [
		{ path: 'Book/Chapter 1.md', title: 'Chapter 1' },
		{ path: 'Book/Interlude.md', title: 'Interlude' },
		{ path: 'Book/Chapter 2.md', title: 'Chapter 2' },
		{ path: 'Book/Chapter 3.md', title: 'Chapter 3' },
	];

	it('finds where a note placed after another, at the start or at the end would stand', () => {
		expect(chapterInsertIndex(notes, { atStart: true })).toBe(0);
		expect(chapterInsertIndex(notes, { atEnd: true })).toBe(4);
		expect(chapterInsertIndex(notes, { after: 'Book/Interlude.md' })).toBe(2);
		// A note that is not among them has no place after it, and the new note goes last.
		expect(chapterInsertIndex(notes, { after: 'Book/Gone.md' })).toBe(4);
		expect(chapterInsertIndex([], { after: 'Book/Gone.md' })).toBe(0);
	});

	it('finds where a note placed before another would stand: in that note\'s own place', () => {
		expect(chapterInsertIndex(notes, { before: 'Book/Chapter 1.md' })).toBe(0);
		expect(chapterInsertIndex(notes, { before: 'Book/Chapter 2.md' })).toBe(2);
		expect(chapterInsertIndex(notes, { before: 'Book/Gone.md' })).toBe(4);
	});

	it('offers a note placed before a numbered one that note\'s number, the note itself moving up', () => {
		const proposal = proposeChapterPlacement(notes, { before: 'Book/Chapter 3.md' }, numbering);
		expect(proposal.head).toBe('Chapter 3');
		expect(followerRenames(proposal)).toEqual([{ path: 'Book/Chapter 3.md', title: 'Chapter 4' }]);
		// Before a note is after the one ahead of it: the same offer, whichever way it is asked for.
		expect(proposal).toEqual(proposeChapterPlacement(notes, { after: 'Book/Chapter 2.md' }, numbering));
		expect(proposeChapterPlacement(notes, { before: 'Book/Chapter 1.md' }, numbering)).toEqual(
			proposeChapterPlacement(notes, { atStart: true }, numbering),
		);
	});

	it('names a run placed among them, and the notes that move up by the run\'s length, each by its path', () => {
		const proposal = proposeChapterRunPlacement(notes, { after: 'Book/Chapter 1.md' }, ['Storm', 'Calm'], numbering);
		expect(proposal?.titles).toEqual(['Chapter 2 Storm', 'Chapter 3 Calm']);
		expect(proposal?.paths).toEqual(notes.map((note) => note.path));
		expect(proposal === null ? null : followerRenames(proposal)).toEqual([
			{ path: 'Book/Chapter 2.md', title: 'Chapter 4' },
			{ path: 'Book/Chapter 3.md', title: 'Chapter 5' },
		]);
		// A count with a break in it takes no run, wherever it is placed.
		const broken = [...notes, { path: 'Book/Chapter 9.md', title: 'Chapter 9' }];
		expect(proposeChapterRunPlacement(broken, { atEnd: true }, ['Storm'], numbering)).toBeNull();
	});

	it('offers a note placed after a numbered one the next number, and names the notes that move up by their paths', () => {
		const proposal = proposeChapterPlacement(notes, { after: 'Book/Chapter 1.md' }, numbering);
		expect(proposal.head).toBe(proposeChapterNumber(['Chapter 1', 'Interlude', 'Chapter 2', 'Chapter 3'], 1, numbering).head);
		expect(proposal.paths).toEqual(notes.map((note) => note.path));
		expect(followerRenames(proposal)).toEqual([
			{ path: 'Book/Chapter 2.md', title: 'Chapter 3' },
			{ path: 'Book/Chapter 3.md', title: 'Chapter 4' },
		]);
	});

	it('asks the numbered notes after one that goes to move down, each by its path', () => {
		const proposal = proposeChapterRemovalAmong(notes, 0, numbering);
		expect(followerRenames(proposal)).toEqual([
			{ path: 'Book/Chapter 2.md', title: 'Chapter 1' },
			{ path: 'Book/Chapter 3.md', title: 'Chapter 2' },
		]);
		// A note without a number leaves the count as it was.
		expect(followerRenames(proposeChapterRemovalAmong(notes, 1, numbering))).toEqual([]);
	});

	it('names no note for a follower whose place holds none', () => {
		expect(followerRenames({ followers: [{ index: 7, title: 'Chapter 8', next: 'Chapter 9' }], paths: ['Book/Chapter 1.md'] })).toEqual([]);
	});
});

describe('moving a number by more than one', () => {
	it('moves it any distance, up or down, in its own spelling', () => {
		const chinese = rule('chinese');
		expect(chinese.shift('第九章 客人', 3)).toBe('第十二章 客人');
		expect(chinese.shift('第十二章 客人', -3)).toBe('第九章 客人');
		expect(rule('english').shift('chapter 08 dusk', 4)).toBe('chapter 12 dusk');
		expect(rule('chinese-arabic').shift('第 7 章 啊', -6)).toBe('第 1 章 啊');
	});

	it('answers the title as it is for no distance, and nothing below one, for no number or for no whole distance', () => {
		const english = rule('english');
		expect(english.shift('Chapter 5 Dusk', 0)).toBe('Chapter 5 Dusk');
		expect(english.shift('Chapter 5 Dusk', -5)).toBeNull();
		expect(english.shift('Interlude', 2)).toBeNull();
		expect(english.shift('Chapter 5 Dusk', 1.5)).toBeNull();
		expect(english.shift('Chapter 5 Dusk', Number.NaN)).toBeNull();
	});

	it('is the step the single moves take', () => {
		const english = rule('english');
		expect(english.shift('Chapter 5 Dusk', 1)).toBe(english.increment('Chapter 5 Dusk'));
		expect(english.shift('Chapter 5 Dusk', -1)).toBe(english.decrement('Chapter 5 Dusk'));
	});
});

describe('whether a manuscript counts without a break', () => {
	const english = rule('english');

	it('holds while each numbered note is one past the numbered note before it', () => {
		expect(chapterCountIsContinuous(['Chapter 1', 'Chapter 2', 'Chapter 3'], english)).toBe(true);
		expect(chapterCountIsContinuous(['Chapter 1 Dawn'], english)).toBe(true);
		// The count need not begin at one: a second volume carries on from the first.
		expect(chapterCountIsContinuous(['Chapter 12', 'Chapter 13'], english)).toBe(true);
	});

	it('is not broken by the notes that stand outside the count', () => {
		expect(
			chapterCountIsContinuous(['Prologue', 'Chapter 1', 'Interlude', 'Chapter 2', 'Epilogue'], english),
		).toBe(true);
	});

	it('is broken by a number skipped, repeated or out of order', () => {
		expect(chapterCountIsContinuous(['Chapter 1', 'Chapter 3'], english)).toBe(false);
		expect(chapterCountIsContinuous(['Chapter 1', 'Chapter 1'], english)).toBe(false);
		expect(chapterCountIsContinuous(['Chapter 2', 'Chapter 1'], english)).toBe(false);
		expect(chapterCountIsContinuous(['Chapter 1', 'Interlude', 'Chapter 3'], english)).toBe(false);
	});

	it('has no count to keep where nothing is numbered, and one to start where there is nothing at all', () => {
		expect(chapterCountIsContinuous(['Prologue', 'Notes'], english)).toBe(false);
		expect(chapterCountIsContinuous([], english)).toBe(true);
	});
});

describe('proposing the numbers of a run that holds notes of the manuscript’s own', () => {
	const chinese = rule('chinese');
	const english = rule('english');
	const days = ['Chapter 1 Dawn', 'Chapter 2 Noon', 'Chapter 3 Dusk', 'Chapter 4 Night'];
	const titles = ['第一章 陨落', '第二章 斗气', '番外 回忆', '第三章 客人', '第四章 云岚宗'];

	it('gives a note moved ahead the number of its new place, and each numbered note it passed the next one up', () => {
		expect(proposeChapterArrangement(days, 1, [{ held: 3 }], english)).toEqual({
			titles: ['Chapter 2 Night'],
			first: 'Chapter 2',
			last: 'Chapter 2',
			numbered: 1,
			followers: [
				{ index: 1, title: 'Chapter 2 Noon', next: 'Chapter 3 Noon' },
				{ index: 2, title: 'Chapter 3 Dusk', next: 'Chapter 4 Dusk' },
			],
			moved: [{ index: 3, title: 'Chapter 4 Night', next: 'Chapter 2 Night' }],
		});
	});

	it('gives a note moved back the number of its new place, and each numbered note it passed one lower', () => {
		// The place is read among the titles as they stand now, the note that moves among them.
		expect(proposeChapterArrangement(days, 3, [{ held: 0 }], english)).toEqual({
			titles: ['Chapter 3 Dawn'],
			first: 'Chapter 3',
			last: 'Chapter 3',
			numbered: 1,
			followers: [
				{ index: 1, title: 'Chapter 2 Noon', next: 'Chapter 1 Noon' },
				{ index: 2, title: 'Chapter 3 Dusk', next: 'Chapter 2 Dusk' },
			],
			moved: [{ index: 0, title: 'Chapter 1 Dawn', next: 'Chapter 3 Dawn' }],
		});
		// To the very end, every other note steps down by one.
		const last = proposeChapterArrangement(days, days.length, [{ held: 0 }], english);
		expect(last?.titles).toEqual(['Chapter 4 Dawn']);
		expect(last?.followers.map((follower) => follower.next)).toEqual([
			'Chapter 1 Noon',
			'Chapter 2 Dusk',
			'Chapter 3 Night',
		]);
	});

	it('changes no name for a note set down where it stands', () => {
		for (const at of [1, 2]) {
			expect(proposeChapterArrangement(days, at, [{ held: 1 }], english)).toEqual({
				titles: ['Chapter 2 Noon'],
				first: 'Chapter 2',
				last: 'Chapter 2',
				numbered: 1,
				followers: [],
				moved: [],
			});
		}
	});

	it('leaves a note that carries no number outside the count wherever it goes, and moves no number for it', () => {
		for (let at = 0; at <= titles.length; at += 1) {
			expect(proposeChapterArrangement(titles, at, [{ held: 2 }], chinese), `at ${at}`).toEqual({
				titles: ['番外 回忆'],
				first: '',
				last: '',
				numbered: 0,
				followers: [],
				moved: [],
			});
		}
	});

	it('numbers a moved note and new ones together, in the run’s order', () => {
		expect(proposeChapterArrangement(days, 1, [{ incoming: 'Storm' }, { held: 3 }], english)).toEqual({
			titles: ['Chapter 2 Storm', 'Chapter 3 Night'],
			first: 'Chapter 2',
			last: 'Chapter 3',
			numbered: 2,
			followers: [
				{ index: 1, title: 'Chapter 2 Noon', next: 'Chapter 4 Noon' },
				{ index: 2, title: 'Chapter 3 Dusk', next: 'Chapter 5 Dusk' },
			],
			moved: [{ index: 3, title: 'Chapter 4 Night', next: 'Chapter 3 Night' }],
		});
		// The other way about, the moved note takes the lower number and the new one the next.
		expect(proposeChapterArrangement(days, 1, [{ held: 3 }, { incoming: 'Storm' }], english)?.titles).toEqual([
			'Chapter 2 Night',
			'Chapter 3 Storm',
		]);
		// Two of the manuscript's own, set down in the order asked for and not the one they stood in.
		const pair = proposeChapterArrangement(days, 0, [{ held: 3 }, { held: 1 }], english);
		expect(pair?.titles).toEqual(['Chapter 1 Night', 'Chapter 2 Noon']);
		expect(pair?.followers).toEqual([
			{ index: 0, title: 'Chapter 1 Dawn', next: 'Chapter 3 Dawn' },
			{ index: 2, title: 'Chapter 3 Dusk', next: 'Chapter 4 Dusk' },
		]);
		expect(pair?.moved).toEqual([{ index: 3, title: 'Chapter 4 Night', next: 'Chapter 1 Night' }]);
	});

	it('keeps the count’s first number when the first numbered note is the one that leaves', () => {
		// A volume that begins at twelve keeps beginning at twelve.
		const volume = ['Chapter 12 A', 'Chapter 13 B', 'Chapter 14 C'];
		const proposal = proposeChapterArrangement(volume, 3, [{ held: 0 }], english);
		expect(proposal?.titles).toEqual(['Chapter 14 A']);
		expect(proposal?.followers.map((follower) => follower.next)).toEqual(['Chapter 12 B', 'Chapter 13 C']);
	});

	it('offers nothing for a run that names a note twice or one that is not there, and wherever a run of new notes has nothing', () => {
		expect(proposeChapterArrangement(days, 1, [{ held: 3 }, { held: 3 }], english)).toBeNull();
		expect(proposeChapterArrangement(days, 1, [{ held: 9 }], english)).toBeNull();
		expect(proposeChapterArrangement(days, 1, [], english)).toBeNull();
		expect(proposeChapterArrangement(['Chapter 1', 'Chapter 3'], 1, [{ held: 0 }], english)).toBeNull();
	});

	it('leaves the count without a break, whichever note moves and wherever it goes, with as many numbered notes as before', () => {
		for (let held = 0; held < titles.length; held += 1) {
			for (let at = 0; at <= titles.length; at += 1) {
				const proposal = proposeChapterArrangement(titles, at, [{ incoming: '甲' }, { held }], chinese);
				if (proposal === null) throw new Error(`no proposal for ${held} at ${at}`);
				const named = titles.map(
					(title, index) => proposal.followers.find((follower) => follower.index === index)?.next ?? title,
				);
				const staying = (from: number, to: number): string[] =>
					named.slice(from, to).filter((_title, index) => from + index !== held);
				const after = [...staying(0, at), ...proposal.titles, ...staying(at, titles.length)];
				const label = `note ${held} at ${at}: ${after.join(' | ')}`;
				expect(after, label).toHaveLength(titles.length + 1);
				expect(chapterCountIsContinuous(after, chinese), label).toBe(true);
				// Four numbered notes and the new one, one to five, the side story still unnumbered.
				const numbers = after.flatMap((title) => chinese.read(title)?.number ?? []);
				expect(numbers, label).toEqual([1, 2, 3, 4, 5]);
				expect(after.filter((title) => title.startsWith('番外')), label).toEqual(['番外 回忆']);
				// What the proposal says of the moved note is what the run's own titles say.
				const own = proposal.titles[1];
				expect(proposal.moved, label).toEqual(
					own === titles[held] ? [] : [{ index: held, title: titles[held], next: own }],
				);
			}
		}
	});

	it('places the run among notes named by their paths, and answers the moved note’s rename by its path', () => {
		const notes = days.map((title) => ({ path: `Book/${title}.md`, title }));
		const proposal = proposeChapterArrangementPlacement(
			notes,
			{ after: 'Book/Chapter 1 Dawn.md' },
			[{ held: 'Book/Chapter 4 Night.md' }, { incoming: 'Storm' }],
			english,
		);
		expect(proposal?.titles).toEqual(['Chapter 2 Night', 'Chapter 3 Storm']);
		expect(proposal === null ? [] : followerRenames(proposal)).toEqual([
			{ path: 'Book/Chapter 2 Noon.md', title: 'Chapter 4 Noon' },
			{ path: 'Book/Chapter 3 Dusk.md', title: 'Chapter 5 Dusk' },
		]);
		expect(
			proposal === null ? [] : followerRenames({ followers: proposal.moved, paths: proposal.paths }),
		).toEqual([{ path: 'Book/Chapter 4 Night.md', title: 'Chapter 2 Night' }]);
		// Before a note, at either end, and a note that is not among them.
		expect(
			proposeChapterArrangementPlacement(notes, { before: 'Book/Chapter 1 Dawn.md' }, [{ held: 'Book/Chapter 3 Dusk.md' }], english)
				?.titles,
		).toEqual(['Chapter 1 Dusk']);
		expect(
			proposeChapterArrangementPlacement(notes, { atEnd: true }, [{ held: 'Book/Chapter 1 Dawn.md' }], english)?.titles,
		).toEqual(['Chapter 4 Dawn']);
		expect(
			proposeChapterArrangementPlacement(notes, { atStart: true }, [{ held: 'Book/Gone.md' }], english),
		).toBeNull();
	});
});

describe('proposing the numbers of a run', () => {
	const chinese = rule('chinese');
	const english = rule('english');
	const titles = ['第一章 陨落', '第二章 斗气', '番外 回忆', '第三章 客人', '第四章 云岚宗'];

	it('numbers the run on from the numbered note before it, and moves every numbered note after it up by its length', () => {
		expect(proposeChapterRun(titles, 2, ['甲', '乙', '丙'], chinese)).toEqual({
			titles: ['第三章 甲', '第四章 乙', '第五章 丙'],
			first: '第三章',
			last: '第五章',
			followers: [
				{ index: 3, title: '第三章 客人', next: '第六章 客人' },
				{ index: 4, title: '第四章 云岚宗', next: '第七章 云岚宗' },
			],
		});
	});

	it('counts on from the last numbered note, past the notes that carry no number', () => {
		// After the side story the run still follows chapter two.
		const proposal = proposeChapterRun(titles, 3, ['甲'], chinese);
		expect(proposal?.titles).toEqual(['第三章 甲']);
		expect(proposal?.first).toBe('第三章');
		expect(proposal?.last).toBe('第三章');
		expect(proposal?.followers.map((follower) => follower.next)).toEqual(['第四章 客人', '第五章 云岚宗']);
	});

	it('takes the count\'s own first number ahead of the first numbered note, wherever the count begins', () => {
		expect(proposeChapterRun(['Prologue', 'Chapter 1 Dawn', 'Chapter 2 Noon'], 0, ['A', 'B'], english)).toEqual({
			titles: ['Chapter 1 A', 'Chapter 2 B'],
			first: 'Chapter 1',
			last: 'Chapter 2',
			followers: [
				{ index: 1, title: 'Chapter 1 Dawn', next: 'Chapter 3 Dawn' },
				{ index: 2, title: 'Chapter 2 Noon', next: 'Chapter 4 Noon' },
			],
		});
		// A second volume that begins at twelve keeps beginning at twelve.
		expect(proposeChapterRun(['Chapter 12', 'Chapter 13'], 0, ['A'], english)?.titles).toEqual(['Chapter 12 A']);
		// Between the prologue and the first chapter is ahead of the count as well.
		expect(proposeChapterRun(['Prologue', 'Chapter 1 Dawn'], 1, ['A'], english)?.titles).toEqual(['Chapter 1 A']);
	});

	it('appends after the last note with nothing to move', () => {
		expect(proposeChapterRun(titles, titles.length, ['甲', '乙'], chinese)).toEqual({
			titles: ['第五章 甲', '第六章 乙'],
			first: '第五章',
			last: '第六章',
			followers: [],
		});
		// A place past the end is the end, and one before the start the start.
		expect(proposeChapterRun(titles, 99, ['甲'], chinese)?.titles).toEqual(['第五章 甲']);
		expect(proposeChapterRun(titles, -3, ['甲'], chinese)?.titles).toEqual(['第一章 甲']);
	});

	it('rewrites the number a new note\'s name already carries, and heads any other name with its number', () => {
		const proposal = proposeChapterRun(
			['Chapter 1 Dawn', 'Chapter 2 Noon'],
			1,
			['Chapter 40 Storm', 'Calm', 'chapter 1 rain', '  '],
			english,
		);
		expect(proposal?.titles).toEqual(['Chapter 2 Storm', 'Chapter 3 Calm', 'chapter 4 rain', 'Chapter 5']);
		expect(proposal?.followers).toEqual([{ index: 1, title: 'Chapter 2 Noon', next: 'Chapter 6 Noon' }]);
	});

	it('starts an empty manuscript from the rule\'s first number', () => {
		expect(proposeChapterRun([], 0, ['甲', '乙'], chinese)).toEqual({
			titles: ['第一章 甲', '第二章 乙'],
			first: '第一章',
			last: '第二章',
			followers: [],
		});
	});

	it('offers nothing where the count is broken, nothing is numbered, the run is empty, or the rule has no first number', () => {
		expect(proposeChapterRun(['Chapter 1', 'Chapter 3'], 1, ['A'], english)).toBeNull();
		expect(proposeChapterRun(['Prologue', 'Notes'], 1, ['A'], english)).toBeNull();
		expect(proposeChapterRun(['Chapter 1', 'Chapter 2'], 1, [], english)).toBeNull();
		// A pattern with no first number written beside it reads a count but cannot start one.
		const unseeded = rule('custom', [custom('regex', 'Part (\\d+)')]);
		expect(unseeded.seed()).toBeNull();
		expect(proposeChapterRun([], 0, ['A'], unseeded)).toBeNull();
		expect(proposeChapterRun(['Part 1', 'Part 2'], 1, ['A'], unseeded)?.titles).toEqual(['Part 2 A']);
	});

	it('leaves the count without a break, whatever the run holds and wherever it goes', () => {
		for (let at = 0; at <= titles.length; at += 1) {
			const proposal = proposeChapterRun(titles, at, ['甲', '第九章 乙', '丙'], chinese);
			if (proposal === null) throw new Error(`no proposal at ${at}`);
			const moved = titles.map(
				(title, index) => proposal.followers.find((follower) => follower.index === index)?.next ?? title,
			);
			const after = [...moved.slice(0, at), ...proposal.titles, ...moved.slice(at)];
			expect(chapterCountIsContinuous(after, chinese), `at ${at}: ${after.join(' | ')}`).toBe(true);
			// Seven numbered notes, one to seven, the side story still among them.
			expect(after.filter((title) => chinese.read(title) !== null)).toHaveLength(7);
			expect(chinese.read(after.find((title) => chinese.read(title) !== null) ?? '')?.number).toBe(1);
		}
	});
});
