import { describe, expect, it } from 'vitest';

import { randomUuid } from '../../src/domain';

/** The fourth version's shape: the version digit, then one of the variant's four. */
const VERSION_4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

/** Bytes that count up from a start, so a test can read back where each one landed. */
function counting(from: number): (bytes: Uint8Array) => Uint8Array {
	return (bytes) => {
		for (let at = 0; at < bytes.length; at += 1) bytes[at] = (from + at) & 0xff;
		return bytes;
	};
}

describe('randomUuid', () => {
	it('answers on this device', () => {
		expect(randomUuid()).toMatch(VERSION_4);
	});

	it('uses the device’s own call where it has one', () => {
		const asked: string[] = [];
		const answer = randomUuid({
			randomUUID: () => {
				asked.push('randomUUID');
				return '3b241101-e2bb-4255-8caf-4136c566a962';
			},
			getRandomValues: (bytes) => {
				asked.push('getRandomValues');
				return bytes;
			},
		});

		expect(answer).toBe('3b241101-e2bb-4255-8caf-4136c566a962');
		expect(asked).toEqual(['randomUUID']);
	});

	it('builds the same shape on a device without the call', () => {
		// What an older phone has: the generator, and no `randomUUID` on it.
		const answer = randomUuid({ getRandomValues: counting(0) });

		expect(answer).toMatch(VERSION_4);
		// Every byte kept where it fell, but for the two the standard marks:
		// 06 becomes 46 for the version, and 08 becomes 88 for the variant.
		expect(answer).toBe('00010203-0405-4607-8809-0a0b0c0d0e0f');
	});

	it('marks the version and the variant whatever the bytes were', () => {
		expect(randomUuid({ getRandomValues: counting(0xf0) })).toMatch(VERSION_4);
		expect(
			randomUuid({
				getRandomValues: (bytes) => {
					bytes.fill(0xff);
					return bytes;
				},
			}),
		).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
		expect(
			randomUuid({
				getRandomValues: (bytes) => {
					bytes.fill(0);
					return bytes;
				},
			}),
		).toBe('00000000-0000-4000-8000-000000000000');
	});

	it('calls the generator as its own method', () => {
		// The browser's generator refuses to run detached from `crypto`.
		const source = {
			own: true,
			randomUUID(this: { own?: boolean }): string {
				if (this?.own !== true) throw new TypeError('Illegal invocation');
				return 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
			},
		};
		const older = {
			own: true,
			getRandomValues(this: { own?: boolean }, bytes: Uint8Array): Uint8Array {
				if (this?.own !== true) throw new TypeError('Illegal invocation');
				return bytes;
			},
		};

		expect(randomUuid(source)).toBe('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
		expect(randomUuid(older)).toMatch(VERSION_4);
	});

	it('still answers with no generator at all', () => {
		// An explicit nothing takes the default, so the empty source stands in
		// for a device with no `crypto`.
		const answers = new Set<string>();
		for (let round = 0; round < 50; round += 1) {
			const answer = randomUuid({});
			expect(answer).toMatch(VERSION_4);
			answers.add(answer);
		}
		expect(answers.size).toBe(50);
	});

	it('gives a different identifier each time', () => {
		const answers = new Set(Array.from({ length: 200 }, () => randomUuid()));
		expect(answers.size).toBe(200);
	});
});

describe('the code that mints identifiers', () => {
	it('never calls randomUUID outside the one helper that can do without it', () => {
		const sources = {
			...import.meta.glob<string>('../../src/**/*.{ts,tsx}', {
				query: '?raw',
				import: 'default',
				eager: true,
			}),
			...import.meta.glob<string>('../../api/**/*.ts', {
				query: '?raw',
				import: 'default',
				eager: true,
			}),
		};
		const paths = Object.keys(sources);
		// The sweep found the tree: the helper itself, and the code beside it.
		expect(paths).toContain('../../src/domain/uuid.ts');
		expect(paths.length).toBeGreaterThan(200);

		const callers = Object.entries(sources)
			.filter(([path]) => path !== '../../src/domain/uuid.ts')
			.filter(([, text]) => /\brandomUUID\b/u.test(text))
			.map(([path]) => path);
		expect(callers).toEqual([]);
	});
});
