import { describe, expect, it } from 'vitest';

import {
	RANK_GAP,
	moveRanked,
	normalizeRanks,
	rankBetween,
	ranksBetween,
	repairRanks,
	sortByRank,
} from '../../src/domain';

interface TestRecord {
	id: string;
	rank: number;
	title: string;
}

function record(id: string, rank: number): TestRecord {
	return { id, rank, title: id.toUpperCase() };
}

describe('ranks', () => {
	it('allocates interval ranks at the beginning, middle, and end', () => {
		expect(rankBetween()).toBe(RANK_GAP);
		expect(rankBetween(undefined, 2048)).toBe(1024);
		expect(rankBetween(1024, 2048)).toBe(1536);
		expect(rankBetween(2048)).toBe(3072);
	});

	it('signals when there is no safe integer gap', () => {
		expect(rankBetween(1, 2)).toBeNull();
		expect(rankBetween(2, 1)).toBeNull();
		expect(rankBetween(Number.MAX_SAFE_INTEGER)).toBeNull();
	});

	it('allocates a run of ranks at the beginning, in the middle and at the end, lowest first', () => {
		expect(ranksBetween(null, null, 3)).toEqual([RANK_GAP, 2 * RANK_GAP, 3 * RANK_GAP]);
		// Ahead of the first record the run steps a gap at a time down to it, below zero if it must.
		expect(ranksBetween(undefined, 4096, 2)).toEqual([2048, 3072]);
		expect(ranksBetween(null, 1024, 2)).toEqual([-1024, 0]);
		expect(ranksBetween(2048, null, 2)).toEqual([3072, 4096]);
		// Between two neighbours it is spread evenly, one record standing where `rankBetween` puts it.
		expect(ranksBetween(1024, 2048, 1)).toEqual([rankBetween(1024, 2048)]);
		expect(ranksBetween(1024, 2048, 3)).toEqual([1280, 1536, 1792]);
		expect(ranksBetween(1024, 2048, 0)).toEqual([]);
	});

	it('fills a gap to its last integer, every rank apart and inside it, and signals when the run does not fit', () => {
		const full = ranksBetween(1024, 2048, 1023);
		expect(full).toHaveLength(1023);
		expect(full?.[0]).toBe(1025);
		expect(full?.[1022]).toBe(2047);
		expect(new Set(full).size).toBe(1023);
		for (const [before, after, count] of [
			[0, 7, 6],
			[10, 1000, 37],
			[-500, 12, 100],
		] as const) {
			const ranks = ranksBetween(before, after, count) ?? [];
			expect(ranks).toHaveLength(count);
			ranks.forEach((rank, index) => {
				expect(rank).toBeGreaterThan(index === 0 ? before : (ranks[index - 1] ?? before));
				expect(rank).toBeLessThan(after);
			});
		}
		expect(ranksBetween(1024, 2048, 1024)).toBeNull();
		expect(ranksBetween(1, 2, 1)).toBeNull();
		expect(ranksBetween(2048, 1024, 1)).toBeNull();
		expect(ranksBetween(Number.MAX_SAFE_INTEGER - 5, null, 1)).toBeNull();
		expect(ranksBetween(null, Number.MIN_SAFE_INTEGER + 5, 1)).toBeNull();
	});

	it('refuses a run of no length it can count, and a neighbour that is no rank', () => {
		expect(() => ranksBetween(null, null, -1)).toThrow(RangeError);
		expect(() => ranksBetween(null, null, 1.5)).toThrow(RangeError);
		expect(() => ranksBetween(1.5, null, 1)).toThrow(TypeError);
		expect(() => ranksBetween(null, Number.NaN, 1)).toThrow(TypeError);
	});

	it('sorts by rank with a deterministic id tie-breaker', () => {
		const records = [record('c', 20), record('b', 10), record('a', 10)];
		expect(sortByRank(records).map(({ id }) => id)).toEqual(['a', 'b', 'c']);
	});

	it('normally changes only the moved record rank', () => {
		const a = record('a', 1024);
		const b = record('b', 2048);
		const c = record('c', 3072);
		const moved = moveRanked([a, b, c], 'c', 1);

		expect(moved.map(({ id }) => id)).toEqual(['a', 'c', 'b']);
		expect(moved.map(({ rank }) => rank)).toEqual([1024, 1536, 2048]);
		expect(moved[0]).toBe(a);
		expect(moved[2]).toBe(b);
		expect(moved[1]).not.toBe(c);
	});

	it('normalizes the full order when a gap is exhausted', () => {
		const moved = moveRanked(
			[record('a', 1), record('b', 2), record('c', 3)],
			'c',
			1,
		);
		expect(moved.map(({ id }) => id)).toEqual(['a', 'c', 'b']);
		expect(moved.map(({ rank }) => rank)).toEqual([1024, 2048, 3072]);
	});

	it('normalizes supplied order and can repair existing rank order', () => {
		const supplied = [record('c', 30), record('a', 10), record('b', 20)];
		expect(normalizeRanks(supplied).map(({ id }) => id)).toEqual([
			'c',
			'a',
			'b',
		]);
		expect(repairRanks(supplied).map(({ id }) => id)).toEqual(['a', 'b', 'c']);
	});

	it('rejects invalid moves and duplicate ids', () => {
		const records = [record('a', 1), record('b', 2)];
		expect(() => moveRanked(records, 'missing', 0)).toThrow(/Unknown record/u);
		expect(() => moveRanked(records, 'a', -1)).toThrow(RangeError);
		expect(() => moveRanked([record('a', 1), record('a', 2)], 'a', 1)).toThrow(
			/Duplicate/u,
		);
	});
});
