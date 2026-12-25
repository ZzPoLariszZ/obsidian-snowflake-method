import { describe, expect, it } from 'vitest';

import {
	mergeHistory,
	type HistoryEntry,
	type HistoryEventKind,
	type HistoryEventRecord,
	type HistoryEventSource,
	type HistoryMergeInput,
	type HistoryNoteEntry,
	type HistoryNoteKind,
	type HistorySnapshotSource,
	type HistorySubject,
	type HistoryTallyReading,
	type NoteSnapshotRecord,
} from '../../src/domain';

const D19 = '2026-10-19';
const D20 = '2026-10-20';
const D21 = '2026-10-21';
const D22 = '2026-10-22';
const at = (clock: string, day = D21): number => Date.parse(`${day}T${clock}Z`);

const row = (
	path: string,
	ts: number,
	words: number,
	delta: number | null,
	hash: string,
	extra: Partial<NoteSnapshotRecord> = {},
): NoteSnapshotRecord => ({ path, kind: 'scene', ts, words, delta, hash, ...extra });

const source = (
	device: string,
	rows: NoteSnapshotRecord[],
	convention: { countMode?: string; countHeadings?: string } = {},
): HistorySnapshotSource => ({
	device,
	file: {
		schemaVersion: 1,
		countMode: convention.countMode ?? 'ms-word',
		countHeadings: convention.countHeadings ?? 'count',
		snapshots: rows,
	},
});

const note = (path: string, kind: HistoryNoteKind = 'scene'): HistorySubject => ({
	type: 'note',
	path,
	kind,
});

const event = (
	id: string,
	ts: number,
	kind: HistoryEventKind,
	subject: HistorySubject,
	extra: Partial<HistoryEventRecord> = {},
): HistoryEventRecord => ({ id, ts, event: kind, origin: 'user', subject, ...extra });

const session = (
	id: string,
	day: string,
	startedAt: number,
	endedAt: number,
	files: HistoryTallyReading['files'],
): HistoryTallyReading => ({
	id,
	kind: 'session',
	day,
	startedAt,
	endedAt,
	focusMs: endedAt - startedAt,
	files,
});

const told = (device: string, events: readonly HistoryEventRecord[]): HistoryEventSource => ({
	device,
	events,
});

type MergeOverrides = Partial<Omit<HistoryMergeInput, 'events'>> & {
	/** Device a's events, where no device's own are given. */
	events?: readonly HistoryEventRecord[];
	sources?: readonly HistoryEventSource[];
};

const merge = ({ events = [], sources = [told('a', events)], ...overrides }: MergeOverrides = {}) =>
	mergeHistory({
		from: D20,
		through: D22,
		timeZone: 'UTC',
		snapshots: [],
		events: sources,
		tallies: [],
		exists: () => true,
		classify: () => null,
		...overrides,
	});

const notesOf = (entries: readonly HistoryEntry[]): HistoryNoteEntry[] =>
	entries.filter((entry): entry is HistoryNoteEntry => entry.kind === 'note');

const dayOf = (reading: ReturnType<typeof merge>, day: string) => {
	const found = reading.days.find((candidate) => candidate.day === day);
	if (found === undefined) throw new Error(`No day ${day}`);
	return found;
};

describe('merging the three records into one history', () => {
	it('reads a note under the name it has now, and keeps a reused path apart', () => {
		const reading = merge({
			snapshots: [
				source('a', [
					row('A.md', at('10:00:00'), 100, null, 'h1'),
					row('A.md', at('10:05:00'), 120, 20, 'h2', { prevTs: at('10:00:00') }),
					row('B.md', at('09:00:00', D22), 150, 30, 'h3', { prevTs: at('10:05:00') }),
					// Another note, born under the old name after the rename.
					row('A.md', at('10:00:00', D22), 10, null, 'h9'),
				]),
			],
			events: [event('e1', at('11:00:00'), 'renamed', note('B.md'), { from: 'A.md' })],
			exists: (path) => path === 'B.md' || path === 'A.md',
		});
		const first = dayOf(reading, D21);
		expect(notesOf(first.entries)).toEqual([
			expect.objectContaining({
				id: `${D21}:B.md`,
				action: 'first-recorded',
				note: { path: 'B.md', kind: 'scene', exists: true },
				versions: 2,
				words: { added: 20, deleted: 0, net: 20 },
				source: 'snapshots',
				at: at('10:00:00'),
				until: at('10:05:00'),
			}),
		]);
		expect(first.entries.find((entry) => entry.kind === 'renamed')).toEqual({
			kind: 'renamed',
			id: 'rename:e1',
			day: D21,
			at: at('11:00:00'),
			until: at('11:00:00'),
			items: [{ from: 'A.md', note: { path: 'B.md', kind: 'scene', exists: true } }],
			inferred: false,
		});
		const second = dayOf(reading, D22);
		expect(notesOf(second.entries).map((entry) => [entry.note.path, entry.action, entry.words.net, entry.versions])).toEqual([
			['B.md', 'edited', 30, 1],
			['A.md', 'first-recorded', 0, 1],
		]);
	});

	it('ends a chain at a deletion, so a reused path keeps the old note under the old name', () => {
		const reading = merge({
			snapshots: [
				source('a', [
					row('P.md', at('10:00:00', D20), 100, null, 'h1'),
					row('P.md', at('09:01:00'), 5, null, 'h2'),
				]),
			],
			events: [
				event('gone', at('12:00:00', D20), 'deleted', note('P.md')),
				event('born', at('09:00:00'), 'created', note('P.md'), { words: 5 }),
				event('moved', at('10:00:00'), 'renamed', note('Q.md'), { from: 'P.md' }),
			],
			exists: (path) => path === 'Q.md',
		});
		const before = dayOf(reading, D20);
		expect(notesOf(before.entries).map((entry) => [entry.action, entry.note.path, entry.words, entry.source])).toEqual([
			['first-recorded', 'P.md', { added: 0, deleted: 0, net: 0 }, 'snapshots'],
			['deleted', 'P.md', { added: 0, deleted: 100, net: -100 }, 'snapshots'],
		]);
		expect(notesOf(before.entries)[1]?.note.exists).toBe(false);
		const after = dayOf(reading, D21);
		expect(notesOf(after.entries)).toEqual([
			expect.objectContaining({
				action: 'created',
				origin: 'user',
				createdWords: 5,
				note: { path: 'Q.md', kind: 'scene', exists: true },
				// The author's creation makes the first version the whole note.
				words: { added: 5, deleted: 0, net: 5 },
				versions: 1,
				at: at('09:00:00'),
				until: at('09:01:00'),
			}),
		]);
		expect(after.entries.map((entry) => entry.kind)).toEqual(['note', 'renamed']);
	});

	it('drops the same version synced back, keeps it kept again on one device, and reads a device against the one before', () => {
		const reading = merge({
			snapshots: [
				source('a', [
					row('S.md', at('09:00:00'), 80, null, 'h1'),
					row('S.md', at('10:00:00'), 100, 20, 'h3', { prevTs: at('09:00:00') }),
				]),
				source('b', [
					// The same text synced back, half a minute later.
					row('S.md', at('09:00:30'), 80, null, 'h1'),
					row('S.md', at('09:30:00'), 90, null, 'h2'),
					// The same text kept again on the same device: a version its dialog lists.
					row('S.md', at('09:31:00'), 90, 0, 'h2', { prevTs: at('09:30:00') }),
				]),
			],
		});
		const day = dayOf(reading, D21);
		expect(notesOf(day.entries)).toEqual([
			expect.objectContaining({
				action: 'first-recorded',
				versions: 4,
				words: { added: 20, deleted: 0, net: 20 },
			}),
		]);
	});

	it('reads a baseline after a creation by its origin: the author counts, the plugin and an import do not', () => {
		const from = { projectId: 'src', title: 'Book One' };
		const reading = merge({
			snapshots: [
				source('a', [
					row('X.md', at('09:01:00'), 7, null, 'hx'),
					row('Y.md', at('09:01:00'), 40, null, 'hy'),
					row('Z.md', at('09:01:00'), 300, null, 'hz'),
				]),
			],
			events: [
				event('x', at('09:00:00'), 'created', note('X.md'), { words: 7 }),
				event('y', at('09:00:00'), 'created', note('Y.md'), { origin: 'plugin', words: 40 }),
				event('z', at('09:00:00'), 'created', note('Z.md'), { origin: 'import', importedFrom: from, words: 300 }),
			],
		});
		const byPath = new Map(notesOf(dayOf(reading, D21).entries).map((entry) => [entry.note.path, entry]));
		expect(byPath.get('X.md')).toMatchObject({ action: 'created', origin: 'user', createdWords: 7, words: { added: 7, net: 7 } });
		expect(byPath.get('Y.md')).toMatchObject({ action: 'created', origin: 'plugin', createdWords: 40, words: { added: 0, net: 0 }, versions: 1 });
		expect(byPath.get('Z.md')).toMatchObject({ action: 'imported', origin: 'import', importedFrom: from, words: { added: 0, net: 0 }, versions: 1 });
		expect(byPath.get('X.md')?.since).toBeUndefined();
	});

	it('lets a creation written down a moment after the first version claim it, and no later', () => {
		const reading = merge({
			snapshots: [
				source('a', [
					row('P.md', at('09:01:00'), 7, null, 'hp'),
					row('Q.md', at('09:01:00'), 9, null, 'hq'),
				]),
			],
			events: [
				event('p', at('09:01:01'), 'created', note('P.md'), { words: 7 }),
				event('q', at('09:01:03'), 'created', note('Q.md'), { words: 9 }),
			],
		});
		const byPath = new Map(notesOf(dayOf(reading, D21).entries).map((entry) => [entry.note.path, entry]));
		expect(byPath.get('P.md')).toMatchObject({ action: 'created', words: { added: 7, net: 7 }, versions: 1 });
		expect(byPath.get('Q.md')).toMatchObject({ action: 'created', words: { added: 0, net: 0 }, versions: 1 });
	});

	it('names the day the words reach back to only past the day before', () => {
		const reading = merge({
			snapshots: [
				source('a', [
					row('A.md', at('09:00:00'), 30, 10, 'ha', { prevTs: at('20:00:00', D20) }),
					row('B.md', at('09:00:00'), 30, 10, 'hb', { prevTs: at('20:00:00', D19) }),
				]),
			],
			events: [],
		});
		const byPath = new Map(notesOf(dayOf(reading, D21).entries).map((entry) => [entry.note.path, entry]));
		expect(byPath.get('A.md')?.since).toBeUndefined();
		expect(byPath.get('B.md')?.since).toBe(D19);
	});

	it('gives a deletion the words the note had, and nothing where no version was kept', () => {
		const reading = merge({
			snapshots: [
				source('a', [
					row('N.md', at('09:00:00'), 100, null, 'h1'),
					row('N.md', at('10:00:00'), 120, 20, 'h2', { prevTs: at('09:00:00') }),
				]),
			],
			events: [
				event('n', at('11:00:00'), 'deleted', note('N.md')),
				event('m', at('12:00:00'), 'deleted', note('M.md', 'character')),
			],
			exists: () => false,
		});
		const day = dayOf(reading, D21);
		expect(notesOf(day.entries).map((entry) => [entry.note.path, entry.action, entry.words, entry.source, entry.versions])).toEqual([
			['N.md', 'first-recorded', { added: 20, deleted: 0, net: 20 }, 'snapshots', 2],
			['N.md', 'deleted', { added: 0, deleted: 120, net: -120 }, 'snapshots', 0],
			['M.md', 'deleted', { added: 0, deleted: 0, net: 0 }, 'ledger', 0],
		]);
	});

	it("reads a day's words from one source: versions first, then sessions, never the ledger", () => {
		const reading = merge({
			snapshots: [source('a', [row('S.md', at('09:00:00'), 20, 20, 'h1', { prevTs: at('20:00:00', D19) })])],
			events: [event('c', at('08:00:00'), 'created', note('C.md', 'character'), { words: 12 })],
			tallies: [
				session('s1', D21, at('09:30:00'), at('10:00:00'), [{ path: 'S.md', added: 50, deleted: 5, net: 45 }]),
				session('s2', D22, at('09:00:00', D22), at('09:30:00', D22), [
					{ path: 'S.md', added: 3, deleted: 0, net: 3 },
					{ path: 'U.md', added: 8, deleted: 0, net: 8 },
					{ path: 'V.md', added: 1, deleted: 0, net: 1 },
				]),
				{
					id: 'u1',
					kind: 'untimed',
					day: D22,
					startedAt: null,
					endedAt: null,
					focusMs: 0,
					files: [{ path: 'S.md', added: 9, deleted: 1, net: 8 }],
				},
			],
			classify: (path) => (path === 'U.md' ? { path, kind: 'character', documentType: 'character' } : null),
		});
		const first = dayOf(reading, D21);
		const byPath = new Map(notesOf(first.entries).map((entry) => [entry.note.path, entry]));
		expect(byPath.get('S.md')).toMatchObject({
			source: 'snapshots',
			words: { added: 20, deleted: 0, net: 20 },
			sessions: 1,
			since: D19,
			at: at('09:00:00'),
			until: at('10:00:00'),
		});
		expect(byPath.get('C.md')).toMatchObject({ action: 'created', source: 'ledger', words: { net: 0 }, createdWords: 12, sessions: 0 });
		const second = dayOf(reading, D22);
		const later = new Map(notesOf(second.entries).map((entry) => [entry.note.path, entry]));
		expect(later.get('S.md')).toMatchObject({
			action: 'edited',
			source: 'sessions',
			words: { added: 12, deleted: 1, net: 11 },
			versions: 0,
			sessions: 1,
		});
		expect(later.get('U.md')).toMatchObject({
			note: { path: 'U.md', kind: 'character', documentType: 'character', exists: true },
			words: { added: 8, net: 8 },
		});
		expect(later.has('V.md')).toBe(false);
	});

	it("buckets by the reader's zone", () => {
		const reading = merge({
			timeZone: 'Asia/Shanghai',
			snapshots: [source('a', [row('S.md', Date.parse('2026-10-21T23:30:00Z'), 10, null, 'h1')])],
			tallies: [
				session('s', D22, Date.parse('2026-10-21T22:30:00Z'), Date.parse('2026-10-22T00:30:00Z'), [
					{ path: 'S.md', added: 0, deleted: 0, net: 0 },
				]),
			],
		});
		expect(dayOf(reading, D21).entries).toEqual([]);
		const day = dayOf(reading, D22);
		expect(notesOf(day.entries).map((entry) => [entry.note.path, entry.versions, entry.sessions])).toEqual([
			['S.md', 1, 1],
		]);
	});

	it('tells renames within a moment of one another as one, and a lone rename as itself', () => {
		const reading = merge({
			events: [
				event('r1', at('10:00:00.000'), 'renamed', note('A1.md'), { from: 'A.md' }),
				event('r2', at('10:00:01.000'), 'renamed', note('B1.md'), { from: 'B.md' }),
				event('r3', at('10:00:02.500'), 'renamed', note('C1.md'), { from: 'C.md' }),
				event('r4', at('10:05:00.000'), 'renamed', note('D1.md'), { from: 'D.md' }),
				event('r5', at('11:00:00.000'), 'renamed', note('E1.md'), { from: 'E.md', origin: 'inferred' }),
			],
		});
		const day = dayOf(reading, D21);
		expect(
			day.entries.map((entry) =>
				entry.kind === 'renamed'
					? [entry.id, entry.items.map((item) => `${item.from}>${item.note.path}`), entry.inferred]
					: entry.kind,
			),
		).toEqual([
			['rename:r1', ['A.md>A1.md', 'B.md>B1.md', 'C.md>C1.md'], false],
			['rename:r4', ['D.md>D1.md'], false],
			['rename:r5', ['E.md>E1.md'], true],
		]);
	});

	describe('a note that comes back to a name it had', () => {
		const born = (reading: ReturnType<typeof merge>) =>
			notesOf(dayOf(reading, D21).entries)
				.map((entry) => [entry.createdWords, entry.action, entry.note.path] as const)
				.sort((left, right) => (left[0] ?? 0) - (right[0] ?? 0));

		it('is read under that name again once it is renamed back', () => {
			const reading = merge({
				events: [
					event('born', at('09:00:00'), 'created', note('A.md'), { words: 5 }),
					event('r1', at('10:00:00'), 'renamed', note('B.md'), { from: 'A.md' }),
					event('r2', at('10:05:00'), 'renamed', note('A.md'), { from: 'B.md' }),
				],
			});
			expect(born(reading)).toEqual([[5, 'created', 'A.md']]);
		});

		it('keeps apart notes that traded names and then traded again', () => {
			// Three chapters named by number. The last goes to the front, each
			// of the three taking a name another had; then two of them swap, and
			// one is back under the name it was made with.
			const reading = merge({
				events: [
					event('c8', at('09:00:00'), 'created', note('8.md'), { words: 8 }),
					event('c9', at('09:00:01'), 'created', note('9.md'), { words: 9 }),
					event('c10', at('09:00:02'), 'created', note('10.md'), { words: 10 }),
					event('r1', at('10:00:00.000'), 'renamed', note('9 (2).md'), { from: '8.md' }),
					event('r2', at('10:00:00.040'), 'renamed', note('8.md'), { from: '10.md' }),
					event('r3', at('10:00:00.080'), 'renamed', note('10.md'), { from: '9.md' }),
					event('r4', at('10:00:00.120'), 'renamed', note('9.md'), { from: '9 (2).md' }),
					event('r5', at('10:00:30.000'), 'renamed', note('10 (2).md'), { from: '9.md' }),
					event('r6', at('10:00:30.040'), 'renamed', note('9.md'), { from: '10.md' }),
					event('r7', at('10:00:30.080'), 'renamed', note('10.md'), { from: '10 (2).md' }),
				],
			});
			expect(born(reading)).toEqual([
				[8, 'created', '10.md'],
				[9, 'created', '9.md'],
				[10, 'created', '8.md'],
			]);
		});

		it('keeps apart two notes that swapped names and swapped back', () => {
			const reading = merge({
				events: [
					event('c9', at('09:00:01'), 'created', note('9.md'), { words: 9 }),
					event('c10', at('09:00:02'), 'created', note('10.md'), { words: 10 }),
					event('r1', at('10:00:00.000'), 'renamed', note('10 (2).md'), { from: '9.md' }),
					event('r2', at('10:00:00.040'), 'renamed', note('9.md'), { from: '10.md' }),
					event('r3', at('10:00:00.080'), 'renamed', note('10.md'), { from: '10 (2).md' }),
					event('r4', at('10:00:30.000'), 'renamed', note('10 (2).md'), { from: '9.md' }),
					event('r5', at('10:00:30.040'), 'renamed', note('9.md'), { from: '10.md' }),
					event('r6', at('10:00:30.080'), 'renamed', note('10.md'), { from: '10 (2).md' }),
				],
			});
			expect(born(reading)).toEqual([
				[9, 'created', '9.md'],
				[10, 'created', '10.md'],
			]);
		});

		it('follows renames told in one instant in the order they were written down', () => {
			// Two chapters swap names, all three renames within one millisecond,
			// under ids that fall in another order than the renames did.
			const swap = at('10:00:00.000');
			const reading = merge({
				events: [
					event('c9', at('09:00:01'), 'created', note('9.md'), { words: 9 }),
					event('c10', at('09:00:02'), 'created', note('10.md'), { words: 10 }),
					event('z', swap, 'renamed', note('10 (2).md'), { from: '9.md' }),
					event('y', swap, 'renamed', note('9.md'), { from: '10.md' }),
					event('x', swap, 'renamed', note('10.md'), { from: '10 (2).md' }),
				],
			});
			expect(born(reading)).toEqual([
				[9, 'created', '10.md'],
				[10, 'created', '9.md'],
			]);
		});

		it('follows no rename written down before the record that named the note', () => {
			// A note made under a name another note had just left, both within one millisecond.
			const moment = at('10:00:00.000');
			const reading = merge({
				events: [
					event('old', at('09:00:00'), 'created', note('A.md'), { words: 5 }),
					event('m', moment, 'renamed', note('B.md'), { from: 'A.md' }),
					event('a', moment, 'created', note('A.md'), { words: 7 }),
				],
			});
			expect(born(reading)).toEqual([
				[5, 'created', 'B.md'],
				[7, 'created', 'A.md'],
			]);
		});

		it('ends its reading where two renames told in one instant lead round', () => {
			const reading = merge({
				events: [
					event('born', at('09:00:00'), 'created', note('A.md'), { words: 5 }),
					event('r1', at('10:00:00'), 'renamed', note('B.md'), { from: 'A.md' }),
					event('r2', at('10:00:00'), 'renamed', note('A.md'), { from: 'B.md' }),
				],
			});
			expect(born(reading)).toEqual([[5, 'created', 'A.md']]);
		});
	});

	describe('a note renamed more than once in one burst', () => {
		const renames = (reading: ReturnType<typeof merge>) =>
			reading.days
				.flatMap((day) => day.entries)
				.flatMap((entry) =>
					entry.kind === 'renamed'
						? [[entry.id, entry.items.map((item) => `${item.from}>${item.note.path}`)] as const]
						: [],
				);

		it('tells notes that traded names as one rename each, the step aside folded into its note', () => {
			// Three notes each bound for a name another still holds: the first
			// waits under a spare name, and takes its own once it is free.
			const reading = merge({
				events: [
					event('r1', at('10:00:00.000'), 'renamed', note('10 (2).md'), { from: '9.md' }),
					event('r2', at('10:00:00.200'), 'renamed', note('9.md'), { from: '11.md' }),
					event('r3', at('10:00:00.400'), 'renamed', note('11.md'), { from: '10.md' }),
					event('r4', at('10:00:00.600'), 'renamed', note('10.md'), { from: '10 (2).md' }),
				],
			});
			expect(renames(reading)).toEqual([['rename:r1', ['9.md>10.md', '11.md>9.md', '10.md>11.md']]]);
			const [entry] = dayOf(reading, D21).entries;
			expect([entry?.at, entry?.until]).toEqual([at('10:00:00.000'), at('10:00:00.600')]);
		});

		it('tells two notes that swapped names as two renames', () => {
			const reading = merge({
				events: [
					event('r1', at('10:00:00.000'), 'renamed', note('11 (2).md'), { from: '10.md' }),
					event('r2', at('10:00:00.200'), 'renamed', note('10.md'), { from: '11.md' }),
					event('r3', at('10:00:00.400'), 'renamed', note('11.md'), { from: '11 (2).md' }),
				],
			});
			expect(renames(reading)).toEqual([['rename:r1', ['10.md>11.md', '11.md>10.md']]]);
		});

		it('tells a swap told in one instant by the order it was written down in', () => {
			const swap = at('10:00:00.000');
			const reading = merge({
				events: [
					event('z', swap, 'renamed', note('11 (2).md'), { from: '10.md' }),
					event('y', swap, 'renamed', note('10.md'), { from: '11.md' }),
					event('x', swap, 'renamed', note('11.md'), { from: '11 (2).md' }),
				],
			});
			expect(renames(reading)).toEqual([['rename:z', ['10.md>11.md', '11.md>10.md']]]);
		});

		it('reads one instant the same whichever device is read first, each in its own order', () => {
			// Two devices each renamed a note of their own twice within the same
			// millisecond. Neither file's order is the ids' order.
			const moment = at('10:00:00.000');
			const a = told('a', [
				event('a2', moment, 'renamed', note('B.md'), { from: 'A.md' }),
				event('a1', moment, 'renamed', note('C.md'), { from: 'B.md' }),
			]);
			const b = told('b', [
				event('b2', moment, 'renamed', note('Y.md'), { from: 'X.md' }),
				event('b1', moment, 'renamed', note('Z.md'), { from: 'Y.md' }),
			]);
			const one = merge({ sources: [a, b] });
			expect(renames(one)).toEqual([['rename:a2', ['A.md>C.md', 'X.md>Z.md']]]);
			expect(merge({ sources: [b, a] })).toEqual(one);
		});

		it('tells one note renamed twice as one rename, from its first name to its last', () => {
			const reading = merge({
				events: [
					event('r1', at('10:00:00.000'), 'renamed', note('B.md'), { from: 'A.md' }),
					event('r2', at('10:00:01.500'), 'renamed', note('C.md'), { from: 'B.md' }),
				],
			});
			expect(renames(reading)).toEqual([['rename:r1', ['A.md>C.md']]]);
		});

		it('keeps apart a note that takes the name another has just left', () => {
			// A renumbering: each note moves up into the name the one before it gave up.
			const up = merge({
				events: [
					event('r1', at('10:00:00.000'), 'renamed', note('6.md'), { from: '5.md' }),
					event('r2', at('10:00:00.200'), 'renamed', note('5.md'), { from: '4.md' }),
					event('r3', at('10:00:00.400'), 'renamed', note('4.md'), { from: '3.md' }),
				],
			});
			expect(renames(up)).toEqual([['rename:r1', ['5.md>6.md', '4.md>5.md', '3.md>4.md']]]);
			const down = merge({
				events: [
					event('r1', at('10:00:00.000'), 'renamed', note('3.md'), { from: '4.md' }),
					event('r2', at('10:00:00.200'), 'renamed', note('4.md'), { from: '5.md' }),
					event('r3', at('10:00:00.400'), 'renamed', note('5.md'), { from: '6.md' }),
				],
			});
			expect(renames(down)).toEqual([['rename:r1', ['4.md>3.md', '5.md>4.md', '6.md>5.md']]]);
		});

		it('tells no rename of a note left under the name it began with', () => {
			// A renumbering undone halfway: one note went and came back, one stayed renamed.
			const reading = merge({
				events: [
					event('r1', at('10:00:00.000'), 'renamed', note('A (2).md'), { from: 'A.md' }),
					event('r2', at('10:00:00.200'), 'renamed', note('D.md'), { from: 'C.md' }),
					event('r3', at('10:00:00.400'), 'renamed', note('A.md'), { from: 'A (2).md' }),
				],
			});
			expect(renames(reading)).toEqual([['rename:r1', ['C.md>D.md']]]);
			const back = merge({
				events: [
					event('r1', at('10:00:00.000'), 'renamed', note('B.md'), { from: 'A.md' }),
					event('r2', at('10:00:00.200'), 'renamed', note('A.md'), { from: 'B.md' }),
				],
			});
			expect(renames(back)).toEqual([]);
		});

		it('follows the note a name stands for last, where the name was passed through twice', () => {
			// B is one note's stop on its way to C, and then another note's last name.
			const reading = merge({
				events: [
					event('r1', at('10:00:00.000'), 'renamed', note('B.md'), { from: 'A.md' }),
					event('r2', at('10:00:00.200'), 'renamed', note('C.md'), { from: 'B.md' }),
					event('r3', at('10:00:00.400'), 'renamed', note('B.md'), { from: 'D.md' }),
					event('r4', at('10:00:00.600'), 'renamed', note('E.md'), { from: 'B.md' }),
				],
			});
			expect(renames(reading)).toEqual([['rename:r1', ['A.md>C.md', 'D.md>E.md']]]);
		});

		it('keeps a burst told by notes read from the record alone marked so', () => {
			const reading = merge({
				events: [
					event('r1', at('10:00:00.000'), 'renamed', note('B (2).md'), { from: 'A.md', origin: 'inferred' }),
					event('r2', at('10:00:00.200'), 'renamed', note('B.md'), { from: 'B (2).md', origin: 'inferred' }),
				],
			});
			const [entry] = dayOf(reading, D21).entries;
			expect(entry).toMatchObject({ kind: 'renamed', id: 'rename:r1', inferred: true });
			expect(renames(reading)).toEqual([['rename:r1', ['A.md>B.md']]]);
		});

		it('leaves renames a while apart as rows of their own', () => {
			const reading = merge({
				events: [
					event('r1', at('10:00:00'), 'renamed', note('B.md'), { from: 'A.md' }),
					event('r2', at('10:05:00'), 'renamed', note('C.md'), { from: 'B.md' }),
				],
			});
			expect(renames(reading)).toEqual([
				['rename:r1', ['A.md>C.md']],
				['rename:r2', ['B.md>C.md']],
			]);
		});
	});

	it('tells the notes one import brought as one, and keeps a note worked on that day', () => {
		const from = { projectId: 'src', title: 'Book One' };
		const other = { projectId: 'other', title: 'Book Two' };
		const reading = merge({
			snapshots: [
				source('a', [
					row('I1.md', at('09:00:30'), 300, null, 'h1'),
					row('I2.md', at('09:03:30'), 200, null, 'h2'),
					row('I3.md', at('09:05:30'), 150, null, 'h3'),
					row('I2.md', at('15:00:00'), 250, 50, 'h4', { prevTs: at('09:03:30') }),
					row('J1.md', at('09:04:30'), 20, null, 'hj'),
					row('I1.md', at('16:00:00'), 310, 10, 'h5', { prevTs: at('09:00:30') }),
				]),
			],
			events: [
				event('i1', at('09:00:00'), 'created', note('I1.md'), { origin: 'import', importedFrom: from, words: 300 }),
				event('i2', at('09:03:00'), 'created', note('I2.md'), { origin: 'import', importedFrom: from, words: 200 }),
				event('i3', at('09:05:00'), 'imported', note('I3.md'), { origin: 'import', importedFrom: from }),
				event('j1', at('09:04:00'), 'created', note('J1.md', 'character'), { origin: 'import', importedFrom: other, words: 20 }),
			],
		});
		const day = dayOf(reading, D21);
		expect(day.entries.map((entry) => entry.kind === 'imported' ? ['imported', entry.notes.map((n) => n.path)] : [entry.kind, (entry as HistoryNoteEntry).note.path, (entry as HistoryNoteEntry).action])).toEqual([
			['imported', ['I1.md', 'I2.md', 'I3.md']],
			['note', 'J1.md', 'imported'],
			// The note's entry starts where the day's own work did, and tells only that.
			['note', 'I2.md', 'edited'],
			['note', 'I1.md', 'edited'],
		]);
		const group = day.entries.find((entry) => entry.kind === 'imported');
		expect(group?.kind === 'imported' ? group.from : null).toEqual(from);
		const kept = notesOf(day.entries).find((entry) => entry.note.path === 'I2.md');
		expect(kept).toMatchObject({ versions: 1, words: { added: 50, net: 50 }, source: 'snapshots', at: at('15:00:00') });
		expect(kept?.importedFrom).toBeUndefined();
		expect(kept?.origin).toBeUndefined();
		expect(notesOf(day.entries).find((entry) => entry.note.path === 'I1.md')).toMatchObject({ versions: 1, words: { added: 10, net: 10 }, at: at('16:00:00') });
	});

	it('keeps every day of the span', () => {
		const reading = merge({
			snapshots: [source('a', [row('S.md', at('09:00:00'), 10, 10, 'h1', { prevTs: at('08:00:00') })])],
		});
		expect(reading.days.map((day) => day.day)).toEqual([D20, D21, D22]);
		expect(dayOf(reading, D20).entries).toEqual([]);
		expect(dayOf(reading, D22).entries).toEqual([]);
		expect(notesOf(dayOf(reading, D21).entries)).toEqual([
			expect.objectContaining({ versions: 1, words: { added: 10, deleted: 0, net: 10 }, source: 'snapshots' }),
		]);
	});

	it('tells tasks, threads and revisions by their events, a revision by the name its note has now', () => {
		const reading = merge({
			events: [
				event('t1', at('09:00:00'), 'task-created', { type: 'task', id: 'task-1', title: 'Write' }),
				event('t2', at('09:30:00'), 'task-status', { type: 'task', id: 'task-1', title: 'Write' }, { status: 'done' }),
				event('f1', at('10:00:00'), 'thread-status', { type: 'thread', id: 'fs-1', name: 'The key' }, { status: 'resolved' }),
				event('v1', at('10:30:00'), 'revision-proposed', { type: 'revision', id: 'rev-1', note: { path: 'A.md', kind: 'scene' } }),
				event('r1', at('11:00:00'), 'renamed', note('B.md'), { from: 'A.md' }),
				event('v2', at('11:30:00'), 'revision-accepted', { type: 'revision', id: 'rev-1', note: { path: 'B.md', kind: 'scene' } }),
			],
		});
		const day = dayOf(reading, D21);
		expect(day.entries.map((entry) => [entry.kind, entry.id])).toEqual([
			['task', 't1'],
			['task', 't2'],
			['thread', 'f1'],
			['revision', 'v1'],
			['renamed', 'rename:r1'],
			['revision', 'v2'],
		]);
		expect(day.entries[1]).toMatchObject({ event: 'task-status', status: 'done', task: { id: 'task-1', title: 'Write' } });
		expect(day.entries[2]).toMatchObject({ event: 'thread-status', status: 'resolved', thread: { id: 'fs-1', name: 'The key' } });
		expect(day.entries[3]).toMatchObject({ event: 'revision-proposed', revision: { id: 'rev-1' }, note: { path: 'B.md', kind: 'scene' } });
		expect(day.entries[5]).toMatchObject({ event: 'revision-accepted', note: { path: 'B.md' } });
	});

	it('tells an event told by two devices once, and a change one device made twice as twice', () => {
		const reading = merge({
			sources: [
				told('a', [
					event('same', at('09:00:00'), 'task-created', { type: 'task', id: 'task-1', title: 'Write' }),
					event('r-a', at('10:00:00'), 'renamed', note('B.md'), { from: 'A.md' }),
					event('d-a', at('12:00:00'), 'deleted', note('C.md')),
					// The note made again and deleted again by the same hand within the day.
					event('d-c', at('12:30:00'), 'deleted', note('C.md')),
				]),
				told('b', [
					// The same file synced over, and device a's changes replayed by the sync.
					event('same', at('09:00:00'), 'task-created', { type: 'task', id: 'task-1', title: 'Write' }),
					event('r-b', at('10:00:05'), 'renamed', note('B.md'), { from: 'A.md' }),
					event('d-b', at('12:00:40'), 'deleted', note('C.md')),
					event('d-d', at('12:31:00'), 'deleted', note('C.md')),
					// A day on, the same rename is another rename.
					event('r-c', at('11:00:00', D22), 'renamed', note('B.md'), { from: 'A.md' }),
				]),
			],
		});
		const first = dayOf(reading, D21);
		expect(first.entries.map((entry) => entry.id)).toEqual([
			'same',
			'rename:r-a',
			`${D21}:C.md:deleted:d-a`,
			`${D21}:C.md:deleted:d-c`,
		]);
		expect(dayOf(reading, D22).entries.map((entry) => entry.id)).toEqual(['rename:r-c']);
	});

	it('reads every kind of note', () => {
		const reading = merge({
			snapshots: [
				source('a', [
					row('20_Character/Ada.md', at('09:10:00'), 110, 10, 'c1', { kind: 'character', prevTs: at('09:00:00') }),
					row('60_Worldbuilding/61_Time/Dawn.md', at('09:20:00'), 55, 5, 'w1', { kind: 'worldbuilding', wbKind: 'time', prevTs: at('09:00:00') }),
					row('40_Scene/One.md', at('14:00:00'), 97, -3, 's1', { prevTs: at('09:00:00') }),
					row('40_Scene/Two.md', at('14:30:00'), 40, 4, 's2', { prevTs: at('09:00:00') }),
				]),
			],
		});
		const day = dayOf(reading, D21);
		expect(notesOf(day.entries).map((entry) => [entry.note.kind, entry.versions, entry.words])).toEqual([
			['character', 1, { added: 10, deleted: 0, net: 10 }],
			['worldbuilding', 1, { added: 5, deleted: 0, net: 5 }],
			['scene', 1, { added: 0, deleted: 3, net: -3 }],
			['scene', 1, { added: 4, deleted: 0, net: 4 }],
		]);
	});
});
