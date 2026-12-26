import { describe, expect, it, vi } from 'vitest';

import {
	StickyNoteClaims,
	type StickyNoteEditOwner,
} from '../../src/ui/sticky-note-claims';

const deferred = (): { promise: Promise<void>; resolve: () => void } => {
	let resolve = (): void => undefined;
	const promise = new Promise<void>((settle) => {
		resolve = settle;
	});
	return { promise, resolve };
};

const settle = async (): Promise<void> => {
	for (let step = 0; step < 6; step += 1) await Promise.resolve();
};

const ownerOf = (
	id: string,
	log: string[],
	gate?: { promise: Promise<void> },
): StickyNoteEditOwner => ({
	id,
	release: async () => {
		log.push(`${id} releasing`);
		if (gate !== undefined) await gate.promise;
		log.push(`${id} released`);
	},
});

describe('StickyNoteClaims', () => {
	it('gives an unclaimed note to the first asker at once', async () => {
		const claims = new StickyNoteClaims();
		const log: string[] = [];

		expect(await claims.claim('n', ownerOf('A', log))).toBe(true);

		expect(claims.owner('n')).toBe('A');
		expect(log).toEqual([]);
	});

	it('hands a note over only once the holder has let go, naming the holder meanwhile', async () => {
		const claims = new StickyNoteClaims();
		const log: string[] = [];
		const gate = deferred();
		await claims.claim('n', ownerOf('A', log, gate));

		const claiming = claims.claim('n', ownerOf('B', log));
		await settle();

		expect(log).toEqual(['A releasing']);
		expect(claims.owner('n')).toBe('A');
		gate.resolve();
		expect(await claiming).toBe(true);
		expect(claims.owner('n')).toBe('B');
		expect(log).toEqual(['A releasing', 'A released']);
	});

	it('passes a note down three askers one holder at a time', async () => {
		const claims = new StickyNoteClaims();
		const log: string[] = [];
		const gateA = deferred();
		const gateB = deferred();
		await claims.claim('n', ownerOf('A', log, gateA));

		const claimB = claims.claim('n', ownerOf('B', log, gateB));
		const claimC = claims.claim('n', ownerOf('C', log));
		await settle();
		expect(claims.owner('n')).toBe('A');
		// C is not asked of B while A still holds the note.
		expect(log).toEqual(['A releasing']);

		gateA.resolve();
		await claimB;
		await settle();
		expect(claims.owner('n')).toBe('B');
		expect(log).toEqual(['A releasing', 'A released', 'B releasing']);

		gateB.resolve();
		await claimC;
		expect(claims.owner('n')).toBe('C');
		expect(log).toEqual(['A releasing', 'A released', 'B releasing', 'B released']);
	});

	it('leaves a note with the asker who already holds it', async () => {
		const claims = new StickyNoteClaims();
		const log: string[] = [];
		const owner = ownerOf('A', log);
		await claims.claim('n', owner);

		expect(await claims.claim('n', owner)).toBe(true);

		expect(log).toEqual([]);
		expect(claims.owner('n')).toBe('A');
	});

	it('lets only the holder release a note', async () => {
		const claims = new StickyNoteClaims();
		await claims.claim('n', ownerOf('A', []));

		expect(claims.release('n', 'Z')).toBe(false);
		expect(claims.owner('n')).toBe('A');
		expect(claims.release('n', 'A')).toBe(true);
		expect(claims.owner('n')).toBeNull();
		expect(claims.release('n', 'A')).toBe(false);
	});

	it('hands a note on even when the holder fails to let go cleanly', async () => {
		const claims = new StickyNoteClaims();
		const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		await claims.claim('n', {
			id: 'A',
			release: () => Promise.reject(new Error('stuck')),
		});

		expect(await claims.claim('n', ownerOf('B', []))).toBe(true);

		expect(claims.owner('n')).toBe('B');
		expect(spy).toHaveBeenCalledTimes(1);
		spy.mockRestore();
	});

	it('evicts the holder and lets a claim queued behind the eviction follow', async () => {
		const claims = new StickyNoteClaims();
		const log: string[] = [];
		const gate = deferred();
		await claims.claim('n', ownerOf('A', log, gate));

		const evicting = claims.evict('n');
		const claiming = claims.claim('n', ownerOf('B', log));
		await settle();
		expect(claims.owner('n')).toBe('A');

		gate.resolve();
		await evicting;
		expect(claims.owner('n')).toBeNull();
		await claiming;
		expect(claims.owner('n')).toBe('B');
		expect(log).toEqual(['A releasing', 'A released']);
		await claims.evict('unowned');
	});

	it('yields a note to a writer outside the plugin only once its holder has written what it holds', async () => {
		const claims = new StickyNoteClaims();
		const log: string[] = [];
		let saves = false;
		const holder: StickyNoteEditOwner = {
			...ownerOf('A', log),
			writtenOut: () => {
				log.push('A asked to write');
				return Promise.resolve(saves);
			},
		};
		await claims.claim('n', holder);

		// The disk will not take the words: the holder keeps the note and its editor.
		expect(await claims.yieldTo('n')).toBe(false);
		expect(claims.owner('n')).toBe('A');
		expect(log).toEqual(['A asked to write']);

		saves = true;
		expect(await claims.yieldTo('n')).toBe(true);
		expect(claims.owner('n')).toBeNull();
		expect(log).toEqual(['A asked to write', 'A asked to write', 'A releasing', 'A released']);
		// A note nobody holds, and a holder that has no words of its own to answer for, are yielded as an eviction takes them.
		expect(await claims.yieldTo('n')).toBe(true);
		await claims.claim('n', ownerOf('B', log));
		expect(await claims.yieldTo('n')).toBe(true);
		expect(claims.owner('n')).toBeNull();
	});

	it('lets every note go at once', async () => {
		const claims = new StickyNoteClaims();
		const log: string[] = [];
		await claims.claim('one', ownerOf('A', log));
		await claims.claim('two', ownerOf('B', log));

		await claims.releaseAll();

		expect(claims.owner('one')).toBeNull();
		expect(claims.owner('two')).toBeNull();
		expect(log.sort()).toEqual(['A released', 'A releasing', 'B released', 'B releasing']);
	});

	it('writes what every owner holds and leaves each of them editing', async () => {
		const claims = new StickyNoteClaims();
		const log: string[] = [];
		// Nothing held: nothing to wait for, said without a turn of the loop.
		expect(claims.settleAll()).toBeNull();

		const gate = deferred();
		let unwritten = true;
		const holding: StickyNoteEditOwner = {
			...ownerOf('A', log),
			settle: () => {
				if (!unwritten) return null;
				log.push('A settling');
				return gate.promise.then(() => {
					unwritten = false;
					log.push('A settled');
				});
			},
		};
		const clean: StickyNoteEditOwner = { ...ownerOf('B', log), settle: () => null };
		const plain = ownerOf('C', log);
		await claims.claim('n1', holding);
		await claims.claim('n2', clean);
		await claims.claim('n3', plain);

		const settling = claims.settleAll();
		expect(settling).not.toBeNull();
		let over = false;
		void settling?.then(() => {
			over = true;
		});
		await settle();
		expect(over).toBe(false);
		gate.resolve();
		await settling;
		expect(log).toEqual(['A settling', 'A settled']);
		// No owner was asked to let go: each still holds its note.
		expect(claims.owner('n1')).toBe('A');
		expect(claims.owner('n2')).toBe('B');
		expect(claims.owner('n3')).toBe('C');

		// With nothing left unwritten there is nothing to wait for again.
		expect(claims.settleAll()).toBeNull();
	});

	it('is not stopped by one owner whose write fails', async () => {
		const claims = new StickyNoteClaims();
		const log: string[] = [];
		await claims.claim('n1', { ...ownerOf('A', log), settle: () => Promise.reject(new Error('refused')) });
		await claims.claim('n2', {
			...ownerOf('B', log),
			settle: async () => {
				log.push('B settled');
			},
		});
		await expect(claims.settleAll()).resolves.toBeUndefined();
		expect(log).toContain('B settled');
	});

	it('names the note being written: the one owner with the caret, asked each time', async () => {
		const claims = new StickyNoteClaims();
		const log: string[] = [];
		// No note under an editor: nothing is being written.
		expect(claims.writing()).toBeNull();

		// Three editors open at once, on three notes; the caret is in one at most.
		let caret: 'A' | 'B' | null = null;
		let selection: string | null = null;
		await claims.claim('n1', {
			...ownerOf('A', log),
			writing: () => (caret === 'A' ? { body: 'first note', selection } : null),
		});
		await claims.claim('n2', {
			...ownerOf('B', log),
			writing: () => (caret === 'B' ? { body: 'second note', selection } : null),
		});
		// An owner that cannot say is passed over, never taken for the writer.
		await claims.claim('n3', ownerOf('C', log));
		expect(claims.writing()).toBeNull();

		caret = 'B';
		expect(claims.writing()).toEqual({ body: 'second note', selection: null });
		selection = 'second';
		expect(claims.writing()).toEqual({ body: 'second note', selection: 'second' });
		caret = 'A';
		expect(claims.writing()).toEqual({ body: 'first note', selection: 'second' });

		// An owner that let its note go answers for nothing afterwards.
		expect(claims.release('n1', 'A')).toBe(true);
		expect(claims.writing()).toBeNull();
	});
});
