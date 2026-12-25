import { describe, expect, it } from 'vitest';

import {
	applyExplorerOrder,
	applyReadingOrder,
	deleteFromOrders,
	forgetOrder,
	moveBeside,
	moveByStep,
	moveInOrders,
	moveToIndex,
	orderKeyOf,
	placeInOrders,
	pruneOrders,
	recordOrder,
	renameInOrders,
	sanitizeExplorerOrders,
	type ExplorerOrders,
} from '../../src/domain';

const named = (names: readonly string[]): { name: string }[] =>
	names.map((name) => ({ name }));
const namesOf = (items: readonly { name: string }[]): string[] =>
	items.map((item) => item.name);

describe('a manuscript folder in reading order', () => {
	const placed = (entries: readonly [string, number | null][]): { name: string; place: number | null }[] =>
		entries.map(([name, place]) => ({ name, place }));
	const read = (items: { name: string; place: number | null }[]): { name: string; place: number | null }[] =>
		applyReadingOrder(items, (item) => item.place, (item) => item.name);

	it('lists the placed entries by place, folders and notes mixed, then the rest as handed in', () => {
		const items = placed([
			['Volume 2', 5120],
			['Notes.md', null],
			['第十章.md', 10240],
			['第二章.md', 2048],
			['Cover.png', null],
			['楔子.md', 1024],
		]);
		expect(namesOf(read(items))).toEqual([
			'楔子.md',
			'第二章.md',
			'Volume 2',
			'第十章.md',
			'Notes.md',
			'Cover.png',
		]);
	});

	it('answers the same list when nothing moves, nothing is placed, or there is one entry', () => {
		const settled = placed([['a.md', 1], ['b.md', 2], ['c.md', null]]);
		expect(read(settled)).toBe(settled);
		const unplaced = placed([['b.md', null], ['a.md', null]]);
		expect(read(unplaced)).toBe(unplaced);
		const lone = placed([['a.md', 9]]);
		expect(read(lone)).toBe(lone);
	});

	it('settles two entries on one place by name, as the manuscript settles two paths', () => {
		const items = placed([['b.md', 7], ['a.md', 7], ['Z.md', 7], ['first.md', 3]]);
		// Code units, not a locale's alphabet: the capital goes before the small letters.
		expect(namesOf(read(items))).toEqual(['first.md', 'Z.md', 'a.md', 'b.md']);
	});
});

describe('the explorer order record', () => {
	it('keys the Vault root as the empty path and every folder by its path', () => {
		expect(orderKeyOf('/')).toBe('');
		expect(orderKeyOf('')).toBe('');
		expect(orderKeyOf('Novel/20_Character')).toBe('Novel/20_Character');
		expect(orderKeyOf('/Novel/')).toBe('Novel');
	});

	it('lists recorded names first, folders and files mixed, then the rest in the order given', () => {
		const items = named(['10_Summary', '30_Synopsis', 'Draft.md', 'Notes.md']);
		const ordered = applyExplorerOrder(['Notes.md', '30_Synopsis'], items, (item) => item.name);
		expect(namesOf(ordered)).toEqual(['Notes.md', '30_Synopsis', '10_Summary', 'Draft.md']);
	});

	it('answers the same list when there is no record, a stale one, or one that changes nothing', () => {
		const items = named(['a', 'b']);
		expect(applyExplorerOrder(undefined, items, (item) => item.name)).toBe(items);
		expect(applyExplorerOrder([], items, (item) => item.name)).toBe(items);
		expect(applyExplorerOrder(['gone'], items, (item) => item.name)).toBe(items);
		expect(applyExplorerOrder(['a', 'gone', 'b'], items, (item) => item.name)).toBe(items);
	});

	it('moves a name beside another, a step at a time, or to a place, and refuses a move that is none', () => {
		const list = ['a', 'b', 'c', 'd'];
		expect(moveBeside(list, 'd', 'a', 'before')).toEqual(['d', 'a', 'b', 'c']);
		expect(moveBeside(list, 'a', 'c', 'after')).toEqual(['b', 'c', 'a', 'd']);
		expect(moveBeside(list, 'b', 'a', 'after')).toBeNull();
		expect(moveBeside(list, 'a', 'a', 'after')).toBeNull();
		expect(moveBeside(list, 'x', 'a', 'after')).toBeNull();
		expect(moveByStep(list, 'b', -1)).toEqual(['b', 'a', 'c', 'd']);
		expect(moveByStep(list, 'a', -1)).toBeNull();
		expect(moveByStep(list, 'd', 1)).toBeNull();
		expect(moveToIndex(list, 'a', 99)).toEqual(['b', 'c', 'd', 'a']);
		expect(moveToIndex(list, 'c', -5)).toEqual(['c', 'a', 'b', 'd']);
		expect(moveToIndex(list, 'c', 2)).toBeNull();
		expect(moveToIndex(list, 'x', 0)).toBeNull();
	});

	it('writes a new entry into an arranged folder beside its neighbour, or first, and moves no other name', () => {
		const orders: ExplorerOrders = { Book: ['Ch 3.md', 'Ch 1.md', 'Vol', 'Ch 2.md'], '': ['Book', 'Inbox'] };
		expect(placeInOrders(orders, 'Book/New.md', { beside: 'Book/Ch 1.md', side: 'after' })).toEqual({
			Book: ['Ch 3.md', 'Ch 1.md', 'New.md', 'Vol', 'Ch 2.md'],
			'': ['Book', 'Inbox'],
		});
		expect(placeInOrders(orders, 'Book/New.md', { beside: 'Book/Ch 3.md', side: 'before' }).Book).toEqual([
			'New.md',
			'Ch 3.md',
			'Ch 1.md',
			'Vol',
			'Ch 2.md',
		]);
		expect(placeInOrders(orders, 'Book/New.md', { beside: 'Book/Ch 2.md', side: 'after' }).Book).toEqual([
			'Ch 3.md',
			'Ch 1.md',
			'Vol',
			'Ch 2.md',
			'New.md',
		]);
		expect(placeInOrders(orders, 'Book/New.md', { first: true }).Book).toEqual([
			'New.md',
			'Ch 3.md',
			'Ch 1.md',
			'Vol',
			'Ch 2.md',
		]);
		// After them all, for an entry that stood elsewhere and is set down last.
		expect(placeInOrders(orders, 'Book/New.md', { last: true }).Book).toEqual([
			'Ch 3.md',
			'Ch 1.md',
			'Vol',
			'Ch 2.md',
			'New.md',
		]);
		// An entry at the Vault root is written into the root's list.
		expect(placeInOrders(orders, 'New.md', { beside: 'Book', side: 'after' })['']).toEqual(['Book', 'New.md', 'Inbox']);
		// The record handed in is never written to.
		expect(orders.Book).toEqual(['Ch 3.md', 'Ch 1.md', 'Vol', 'Ch 2.md']);
	});

	it('sets an entry the list names already down again at its place, and one it does not name as a new one', () => {
		const orders: ExplorerOrders = { Book: ['Ch 3.md', 'Ch 1.md', 'Vol', 'Ch 2.md'], '': ['Book', 'Inbox'] };
		// Taken from where it stood and written beside its new neighbour: named once.
		expect(moveInOrders(orders, 'Book/Ch 2.md', { beside: 'Book/Ch 3.md', side: 'after' })).toEqual({
			Book: ['Ch 3.md', 'Ch 2.md', 'Ch 1.md', 'Vol'],
			'': ['Book', 'Inbox'],
		});
		expect(moveInOrders(orders, 'Book/Ch 3.md', { beside: 'Book/Vol', side: 'before' }).Book).toEqual([
			'Ch 1.md',
			'Ch 3.md',
			'Vol',
			'Ch 2.md',
		]);
		expect(moveInOrders(orders, 'Book/Ch 1.md', { first: true }).Book).toEqual(['Ch 1.md', 'Ch 3.md', 'Vol', 'Ch 2.md']);
		expect(moveInOrders(orders, 'Book/Ch 3.md', { last: true }).Book).toEqual(['Ch 1.md', 'Vol', 'Ch 2.md', 'Ch 3.md']);
		// An entry that came from another folder is new to this list, and is written like one.
		expect(moveInOrders(orders, 'Book/Ch 9.md', { beside: 'Book/Ch 1.md', side: 'after' }).Book).toEqual([
			'Ch 3.md',
			'Ch 1.md',
			'Ch 9.md',
			'Vol',
			'Ch 2.md',
		]);
		// The record handed in is never written to.
		expect(orders.Book).toEqual(['Ch 3.md', 'Ch 1.md', 'Vol', 'Ch 2.md']);
	});

	it('keeps an entry where the author put it when its new place means nothing in the folder, or is where it stands', () => {
		const orders: ExplorerOrders = { Book: ['Ch 2.md', 'Ch 1.md'], Solo: ['Only.md'] };
		// No list for the folder, a neighbour in another folder, and one the list does not name.
		expect(moveInOrders(orders, 'Other/Ch 1.md', { first: true })).toBe(orders);
		expect(moveInOrders(orders, 'Book/Ch 1.md', { beside: 'Book/Vol/Ch 9.md', side: 'after' })).toBe(orders);
		expect(moveInOrders(orders, 'Book/Ch 1.md', { beside: 'Book/Ch 7.md', side: 'after' })).toBe(orders);
		// Set down where it stands already: the same record, so nothing is saved.
		expect(moveInOrders(orders, 'Book/Ch 1.md', { beside: 'Book/Ch 2.md', side: 'after' })).toBe(orders);
		expect(moveInOrders(orders, 'Book/Ch 2.md', { first: true })).toBe(orders);
		expect(moveInOrders(orders, 'Book/Ch 1.md', { last: true })).toBe(orders);
		// The only name of its list has nowhere else to stand.
		expect(moveInOrders(orders, 'Solo/Only.md', { first: true })).toBe(orders);
	});

	it('leaves the record as it is where the author arranged nothing, or the place means nothing there', () => {
		const orders: ExplorerOrders = { Book: ['Ch 2.md', 'Ch 1.md'] };
		// No list for the folder: the entry falls where Obsidian or the manuscript puts it.
		expect(placeInOrders(orders, 'Book/Vol/New.md', { beside: 'Book/Vol/Ch 9.md', side: 'after' })).toBe(orders);
		expect(placeInOrders(orders, 'Other/New.md', { first: true })).toBe(orders);
		// A neighbour in another folder, or one the list does not name.
		expect(placeInOrders(orders, 'Book/New.md', { beside: 'Book/Vol/Ch 9.md', side: 'after' })).toBe(orders);
		expect(placeInOrders(orders, 'Book/New.md', { beside: 'Book/Ch 7.md', side: 'after' })).toBe(orders);
		// A name the list holds already keeps its place.
		expect(placeInOrders(orders, 'Book/Ch 1.md', { beside: 'Book/Ch 2.md', side: 'before' })).toBe(orders);
		expect(placeInOrders(orders, 'Book/Ch 1.md', { first: true })).toBe(orders);
	});

	it('records a folder whole and forgets it, answering the same object when nothing changes', () => {
		const empty: ExplorerOrders = {};
		const once = recordOrder(empty, 'Novel', ['b', 'a', 'a']);
		expect(once).toEqual({ Novel: ['b', 'a'] });
		expect(recordOrder(once, 'Novel', ['b', 'a'])).toBe(once);
		expect(recordOrder(once, '/', ['x'])).toEqual({ Novel: ['b', 'a'], '': ['x'] });
		expect(recordOrder(once, 'Novel', [])).toEqual({});
		expect(forgetOrder(once, 'Elsewhere')).toBe(once);
		expect(forgetOrder(once, 'Novel')).toEqual({});
	});

	it('replaces a name renamed within its folder and leaves a move to another folder alone', () => {
		const orders: ExplorerOrders = { Novel: ['b', 'a'], 'Novel/Notes': ['n.md'] };
		expect(renameInOrders(orders, 'Novel/a', 'Novel/c')).toEqual({
			Novel: ['b', 'c'],
			'Novel/Notes': ['n.md'],
		});
		expect(renameInOrders(orders, 'Novel/a', 'Elsewhere/a')).toBe(orders);
		expect(renameInOrders(orders, 'Novel/a', 'Novel/b')).toBe(orders);
		expect(renameInOrders(orders, 'Novel/zzz', 'Novel/yyy')).toBe(orders);
	});

	it('carries every list under a renamed folder, whichever event comes first and however often', () => {
		const orders: ExplorerOrders = {
			'': ['Novel', 'Readme.md'],
			Novel: ['30_Synopsis', '10_Summary'],
			'Novel/20_Character': ['Bob.md', 'Alice.md'],
		};
		const archived: ExplorerOrders = {
			'': ['Novel', 'Readme.md'],
			'Snowflake Archive/Novel': ['30_Synopsis', '10_Summary'],
			'Snowflake Archive/Novel/20_Character': ['Bob.md', 'Alice.md'],
		};
		const folderFirst = renameInOrders(
			renameInOrders(orders, 'Novel', 'Snowflake Archive/Novel'),
			'Novel/20_Character/Alice.md',
			'Snowflake Archive/Novel/20_Character/Alice.md',
		);
		const childFirst = renameInOrders(
			renameInOrders(
				orders,
				'Novel/20_Character/Alice.md',
				'Snowflake Archive/Novel/20_Character/Alice.md',
			),
			'Novel',
			'Snowflake Archive/Novel',
		);
		expect(folderFirst).toEqual(archived);
		expect(childFirst).toEqual(archived);
		expect(renameInOrders(folderFirst, 'Novel', 'Snowflake Archive/Novel')).toBe(folderFirst);
		// Restored under a freed name, every list follows again.
		expect(renameInOrders(archived, 'Snowflake Archive/Novel', 'Novel 2')).toEqual({
			'': ['Novel', 'Readme.md'],
			'Novel 2': ['30_Synopsis', '10_Summary'],
			'Novel 2/20_Character': ['Bob.md', 'Alice.md'],
		});
	});

	it('keeps a list already standing where a renamed folder would land', () => {
		const orders: ExplorerOrders = { Old: ['a'], New: ['b'] };
		expect(renameInOrders(orders, 'Old', 'New')).toEqual({ New: ['b'] });
	});

	it('drops a deleted name from its folder and every list beneath a deleted folder', () => {
		const orders: ExplorerOrders = {
			Novel: ['Notes', 'Draft.md'],
			'Novel/Notes': ['a.md'],
			'Novel/Notes/Deep': ['b.md'],
			Other: ['x'],
		};
		expect(deleteFromOrders(orders, 'Novel/Draft.md')).toEqual({
			Novel: ['Notes'],
			'Novel/Notes': ['a.md'],
			'Novel/Notes/Deep': ['b.md'],
			Other: ['x'],
		});
		expect(deleteFromOrders(orders, 'Novel/Notes')).toEqual({
			Novel: ['Draft.md'],
			Other: ['x'],
		});
		expect(deleteFromOrders({ Novel: ['a'] }, 'Novel/a')).toEqual({});
		expect(deleteFromOrders(orders, 'Nowhere/z')).toBe(orders);
	});

	it('prunes folders the vault no longer has and names a folder no longer holds', () => {
		const orders: ExplorerOrders = {
			'': ['Novel', 'Gone.md'],
			Novel: ['a', 'b'],
			Missing: ['c'],
		};
		const vault = {
			folderExists: (key: string) => key === 'Novel',
			childExists: (parent: string, name: string) =>
				parent === '' ? name === 'Novel' : parent === 'Novel' && name === 'a',
		};
		expect(pruneOrders(orders, vault)).toEqual({ '': ['Novel'], Novel: ['a'] });
		const settled: ExplorerOrders = { '': ['Novel'], Novel: ['a'] };
		expect(pruneOrders(settled, vault)).toBe(settled);
	});

	it('takes only what a record can mean from a settings file', () => {
		expect(sanitizeExplorerOrders(undefined)).toEqual({});
		expect(sanitizeExplorerOrders([])).toEqual({});
		expect(
			sanitizeExplorerOrders({
				'/': ['a', 'a', 'b/c', '', 7, '..', 'd'],
				'Novel/': ['x'],
				'Novel': ['y'],
				'bad/../key': ['z'],
				empty: [],
				notAList: 'a',
			}),
		).toEqual({ '': ['a', 'd'], Novel: ['x'] });
	});
});
