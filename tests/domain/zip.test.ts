import { describe, expect, it } from 'vitest';

import { crc32, zipArchive, type ZipEntry } from '../../src/domain';
import { deflateRaw } from '../../src/services';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Raw deflate undone, by the platform's own stream. */
async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
	const opening = new DecompressionStream('deflate-raw');
	const writer = opening.writable.getWriter();
	const written = writer.write(data.slice()).then(() => writer.close());
	const reader = opening.readable.getReader();
	const chunks: number[] = [];
	for (;;) {
		const next = await reader.read();
		if (next.done) break;
		chunks.push(...(next.value as Uint8Array));
	}
	await written;
	return Uint8Array.from(chunks);
}

interface ReadEntry {
	name: string;
	method: number;
	flags: number;
	crc: number;
	stored: number;
	size: number;
	data: Uint8Array;
}

/** An archive read back the way a reader does: from the record at its end, through the directory, to each file. */
async function readArchive(archive: Uint8Array): Promise<ReadEntry[]> {
	const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
	const end = archive.length - 22;
	expect(view.getUint32(end, true)).toBe(0x06054b50);
	const count = view.getUint16(end + 10, true);
	expect(view.getUint16(end + 8, true)).toBe(count);
	const directorySize = view.getUint32(end + 12, true);
	let at = view.getUint32(end + 16, true);
	expect(at + directorySize).toBe(end);
	const entries: ReadEntry[] = [];
	for (let index = 0; index < count; index += 1) {
		expect(view.getUint32(at, true)).toBe(0x02014b50);
		const flags = view.getUint16(at + 8, true);
		const method = view.getUint16(at + 10, true);
		const crc = view.getUint32(at + 16, true);
		const stored = view.getUint32(at + 20, true);
		const size = view.getUint32(at + 24, true);
		const nameLength = view.getUint16(at + 28, true);
		const local = view.getUint32(at + 42, true);
		const name = decoder.decode(archive.subarray(at + 46, at + 46 + nameLength));
		// The file's own header says the same as the directory does.
		expect(view.getUint32(local, true)).toBe(0x04034b50);
		expect(view.getUint16(local + 8, true)).toBe(method);
		expect(view.getUint32(local + 14, true)).toBe(crc);
		expect(view.getUint32(local + 18, true)).toBe(stored);
		expect(view.getUint32(local + 22, true)).toBe(size);
		expect(view.getUint16(local + 26, true)).toBe(nameLength);
		const from = local + 30 + nameLength + view.getUint16(local + 28, true);
		const held = archive.subarray(from, from + stored);
		entries.push({
			name,
			method,
			flags,
			crc,
			stored,
			size,
			data: method === 8 ? await inflateRaw(held) : held,
		});
		at += 46 + nameLength;
	}
	expect(at).toBe(end);
	return entries;
}

describe('a zip archive', () => {
	const long = 'The same line of words, again and again. '.repeat(200);
	const entries: ZipEntry[] = [
		{ name: '[Content_Types].xml', data: encoder.encode(long) },
		{ name: 'word/document.xml', data: encoder.encode('第一章\n钟声响了三下。') },
		{ name: 'word/empty.xml', data: new Uint8Array(0) },
	];

	it('counts a checksum as every reader of the format does', () => {
		expect(crc32(new Uint8Array(0))).toBe(0);
		expect(crc32(encoder.encode('123456789'))).toBe(0xcbf43926);
		expect(crc32(encoder.encode('The quick brown fox jumps over the lazy dog'))).toBe(0x414fa339);
	});

	it('keeps every file whole where nothing squeezes them', async () => {
		const read = await readArchive(await zipArchive(entries));
		expect(read.map((entry) => [entry.name, entry.method])).toEqual([
			['[Content_Types].xml', 0],
			['word/document.xml', 0],
			['word/empty.xml', 0],
		]);
		for (const [index, entry] of read.entries()) {
			const source = entries[index]?.data ?? new Uint8Array(0);
			expect(entry.stored).toBe(source.length);
			expect(entry.size).toBe(source.length);
			expect([...entry.data]).toEqual([...source]);
			expect(entry.crc).toBe(crc32(source));
			// The names are said to be UTF-8.
			expect(entry.flags & 0x0800).toBe(0x0800);
		}
	});

	it('squeezes what grows smaller, and reads back the same', async () => {
		const archive = await zipArchive(entries, deflateRaw);
		const read = await readArchive(archive);
		expect(read.map((entry) => entry.method)).toEqual([8, 0, 0]);
		expect(read[0]?.stored ?? 0).toBeLessThan(long.length / 10);
		expect(decoder.decode(read[0]?.data)).toBe(long);
		expect(read[0]?.crc).toBe(crc32(encoder.encode(long)));
		// A few characters grow under deflate, so they are kept as they are.
		expect(decoder.decode(read[1]?.data)).toBe('第一章\n钟声响了三下。');
		expect(archive.length).toBeLessThan((await zipArchive(entries)).length);
	});

	it('keeps a file whole where squeezing fails or gains nothing', async () => {
		const refused = await readArchive(await zipArchive(entries, async () => null));
		expect(refused.map((entry) => entry.method)).toEqual([0, 0, 0]);
		const grown = await readArchive(
			await zipArchive(entries, async (data) => new Uint8Array(data.length + 1)),
		);
		expect(grown.map((entry) => entry.method)).toEqual([0, 0, 0]);
		expect(decoder.decode(grown[0]?.data)).toBe(long);
	});

	it('makes the same bytes from the same files, and an empty archive from none', async () => {
		const once = await zipArchive(entries, deflateRaw);
		const twice = await zipArchive(entries, deflateRaw);
		expect([...once]).toEqual([...twice]);
		const empty = await zipArchive([]);
		expect(empty.length).toBe(22);
		expect(await readArchive(empty)).toEqual([]);
	});
});
