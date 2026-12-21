import { describe, expect, it } from 'vitest';

import {
	hiddenCommentRanges,
	maskTildeFences,
	proseShape,
	tildeFenceRanges,
	wikilinkSpans,
} from '../../src/domain';

describe('markdown scan', () => {
	describe('wikilink spans', () => {
		it('bounds the alias as the visible text of a piped link', () => {
			const body = 'Meet [[Character/Alice|Alice]] today';
			const [span] = wikilinkSpans(body);
			expect(span?.target).toBe('Character/Alice');
			expect(span?.embed).toBe(false);
			expect(body.slice(span?.from, span?.to)).toBe('[[Character/Alice|Alice]]');
			expect(body.slice(span?.visibleFrom, span?.visibleTo)).toBe('Alice');
		});

		it('bounds the target as the visible text of a bare link', () => {
			const body = '去[[黑塔城]]了';
			const [span] = wikilinkSpans(body);
			expect(body.slice(span?.visibleFrom, span?.visibleTo)).toBe('黑塔城');
			expect(span?.target).toBe('黑塔城');
		});

		it('shows nothing for an empty alias', () => {
			const [span] = wikilinkSpans('[[Alice|]]');
			expect(span?.visibleFrom).toBe(span?.visibleTo);
		});

		it('shows nothing of an embed, whose content is another note', () => {
			const body = 'One ![[Chapter_01]] two';
			const [span] = wikilinkSpans(body);
			expect(span?.embed).toBe(true);
			expect(body.slice(span?.from, span?.to)).toBe('![[Chapter_01]]');
			expect(span?.visibleFrom).toBe(span?.visibleTo);
		});

		it('keeps an alias that carries a pipe of its own', () => {
			const body = '[[a|b|c]]';
			const [span] = wikilinkSpans(body);
			expect(span?.target).toBe('a');
			expect(body.slice(span?.visibleFrom, span?.visibleTo)).toBe('b|c');
		});

		it('finds every link on a line, in order', () => {
			const body = '[[Alice]] met [[Bob|him]]';
			const shown = wikilinkSpans(body).map((span) =>
				body.slice(span.visibleFrom, span.visibleTo),
			);
			expect(shown).toEqual(['Alice', 'him']);
		});
	});

	describe('tilde masking', () => {
		it('replaces every long run without moving a single offset', () => {
			const body = 'a ~~~~ b\n~~~text\nplain';
			const masked = maskTildeFences(body);
			expect(masked.length).toBe(body.length);
			expect(masked).toBe('a ,,,, b\n,,,text\nplain');
		});

		it('leaves strikethrough pairs for the grammar to read', () => {
			expect(maskTildeFences('~~gone~~')).toBe('~~gone~~');
		});
	});

	describe('tilde fence ranges', () => {
		it('finds a matched pair by the text alone', () => {
			const body = 'before\n~~~\n%% not a comment %%\n~~~\nafter';
			const [range] = tildeFenceRanges(body);
			expect(body.slice(range?.from, range?.to)).toBe(
				'~~~\n%% not a comment %%\n~~~',
			);
		});

		it('needs a closing run at least as wide as the opening one', () => {
			expect(tildeFenceRanges('~~~~\ntext\n~~~\nmore')).toEqual([]);
		});

		it('reads nothing into an unclosed opener', () => {
			expect(tildeFenceRanges('~~~\nthe rest of the chapter')).toEqual([]);
		});
	});

	describe('hidden comment ranges', () => {
		const nowhere = (): boolean => false;

		it('hides each pair, and an unclosed marker to the end', () => {
			const body = 'a %%one%% b %%two';
			const ranges = hiddenCommentRanges(body, nowhere);
			expect(ranges.map((range) => body.slice(range.from, range.to))).toEqual([
				'%%one%%',
				'%%two',
			]);
		});

		it('lets a marker inside code open nothing', () => {
			const body = 'a %%quoted%% b';
			const inCode = (at: number): boolean => at < 4;
			// The opening marker sits in code, so the closing one opens instead
			// and runs to the end of the body.
			expect(hiddenCommentRanges(body, inCode)).toEqual([
				{ from: 10, to: body.length },
			]);
		});
	});

	describe('the shape of the prose', () => {
		const said = (body: string, ranges: readonly { from: number; to: number }[]): string[] =>
			ranges.map(({ from, to }) => body.slice(from, to));

		it('finds what stands bold and what leans, marks and all', () => {
			const body = 'Plain **bold** and _lean_ and ***both***.';
			const shape = proseShape(body);
			expect(said(body, shape.bold)).toEqual(['**bold**', '**both**']);
			expect(said(body, shape.italic)).toEqual(['_lean_', '***both***']);
		});

		it('gives every heading its level, whichever way it is written', () => {
			const body = '# One\n\n### Three\n\nTwo\n---\n\nOne again\n===\n';
			expect(proseShape(body).headings.map(({ level }) => level)).toEqual([1, 3, 2, 1]);
		});

		it('bounds each paragraph, inside a list or a quote as outside', () => {
			const body = 'First line\nsecond line\n\n- item\n\n> quoted\n> still\n';
			expect(said(body, proseShape(body).paragraphs)).toEqual([
				'First line\nsecond line',
				'item',
				'quoted\n> still',
			]);
		});

		it('reads nothing inside code or inside a link', () => {
			const body = '`**not bold**` and [[Alice|*Alice*]]\n\n```\n# no heading\n```\n';
			const shape = proseShape(body);
			expect(shape.bold).toEqual([]);
			expect(shape.italic).toEqual([]);
			expect(shape.headings).toEqual([]);
		});

		it('is not thrown by tildes a writer left on a line', () => {
			const body = '~~~~\n\n**still bold** below\n';
			expect(said(body, proseShape(body).bold)).toEqual(['**still bold**']);
		});
	});
});
