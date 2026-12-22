import { describe, expect, it } from 'vitest';

import { crc32, pngFile, pngRows } from '../../src/domain';
import { pngSqueezer } from '../../src/services';

/** The zlib form undone, by the platform's own stream. */
async function inflate(data: Uint8Array): Promise<Uint8Array> {
	const opening = new DecompressionStream('deflate');
	const writer = opening.writable.getWriter();
	const written = writer.write(data.slice()).then(() => writer.close());
	const reader = opening.readable.getReader();
	const chunks: Uint8Array[] = [];
	for (;;) {
		const next = await reader.read();
		if (next.done) break;
		chunks.push(next.value);
	}
	await written;
	const out = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
	let at = 0;
	for (const chunk of chunks) {
		out.set(chunk, at);
		at += chunk.length;
	}
	return out;
}

interface ReadChunk {
	name: string;
	data: Uint8Array;
	/** The checksum the file keeps, and the one its name and data come to. */
	kept: number;
	reckoned: number;
}

/** A file read back the way a reader does: the signature, then chunk after chunk to the end. */
function readChunks(file: Uint8Array): ReadChunk[] {
	expect([...file.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
	const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
	const chunks: ReadChunk[] = [];
	let at = 8;
	while (at < file.length) {
		const length = view.getUint32(at);
		const name = String.fromCharCode(...file.subarray(at + 4, at + 8));
		chunks.push({
			name,
			data: file.subarray(at + 8, at + 8 + length),
			kept: view.getUint32(at + 8 + length),
			reckoned: crc32(file.subarray(at + 4, at + 8 + length)),
		});
		at += 12 + length;
	}
	expect(at).toBe(file.length);
	return chunks;
}

/** The pixels a file holds, three bytes each, and its size as the header says it. */
async function readPicture(
	file: Uint8Array,
): Promise<{ width: number; height: number; pixels: number[] }> {
	const chunks = readChunks(file);
	const header = chunks[0];
	if (header === undefined) throw new Error('The file has no header.');
	const view = new DataView(header.data.buffer, header.data.byteOffset, header.data.byteLength);
	const width = view.getUint32(0);
	const height = view.getUint32(4);
	const data = chunks.filter((chunk) => chunk.name === 'IDAT');
	const joined = new Uint8Array(data.reduce((sum, chunk) => sum + chunk.data.length, 0));
	let at = 0;
	for (const chunk of data) {
		joined.set(chunk.data, at);
		at += chunk.data.length;
	}
	const rows = await inflate(joined);
	const stride = 1 + width * 3;
	expect(rows.length).toBe(height * stride);
	const pixels: number[] = [];
	for (let row = 0; row < height; row += 1) {
		// Every row says it is unfiltered.
		expect(rows[row * stride]).toBe(0);
		pixels.push(...rows.subarray(row * stride + 1, (row + 1) * stride));
	}
	return { width, height, pixels };
}

/** A picture of four bytes a pixel, each pixel unlike its neighbours, as a canvas answers one. */
function canvasPixels(width: number, height: number): Uint8ClampedArray {
	const pixels = new Uint8ClampedArray(width * height * 4);
	for (let at = 0; at < width * height; at += 1) {
		pixels[at * 4] = (at * 7) % 256;
		pixels[at * 4 + 1] = (at * 13 + 5) % 256;
		pixels[at * 4 + 2] = (at * 29 + 11) % 256;
		pixels[at * 4 + 3] = 255;
	}
	return pixels;
}

/** The same pixels with the fourth byte of each left out. */
const opaque = (pixels: Uint8ClampedArray): number[] =>
	[...pixels].filter((_, at) => at % 4 !== 3);

async function squeeze(lots: Uint8Array<ArrayBuffer>[]): Promise<Uint8Array[]> {
	const squeezer = pngSqueezer();
	if (squeezer === null) throw new Error('This platform squeezes nothing.');
	for (const rows of lots) await squeezer.write(rows);
	return squeezer.finish();
}

describe('pngRows', () => {
	it('sets each row down unfiltered, with its red, green and blue and nothing of its transparency', () => {
		const pixels = new Uint8ClampedArray([
			1, 2, 3, 255, 4, 5, 6, 255, 7, 8, 9, 255,
			10, 11, 12, 255, 13, 14, 15, 255, 16, 17, 18, 255,
		]);
		expect([...pngRows(pixels, 3, 2)]).toEqual([
			0, 1, 2, 3, 4, 5, 6, 7, 8, 9,
			0, 10, 11, 12, 13, 14, 15, 16, 17, 18,
		]);
	});

	it('makes nothing of a strip of no height', () => {
		expect(pngRows(new Uint8ClampedArray(0), 5, 0)).toHaveLength(0);
	});
});

describe('pngFile', () => {
	it('writes a picture any reader takes: a header, its rows squeezed, and an end', async () => {
		const pixels = canvasPixels(5, 4);
		const file = pngFile(5, 4, await squeeze([pngRows(pixels, 5, 4)]));
		const chunks = readChunks(file);
		expect(chunks[0]?.name).toBe('IHDR');
		expect(chunks[chunks.length - 1]?.name).toBe('IEND');
		expect(chunks.slice(1, -1).every((chunk) => chunk.name === 'IDAT')).toBe(true);
		// Eight bits a channel, red green and blue, the one way of squeezing
		// and of filtering, no interlacing.
		expect([...(chunks[0]?.data.subarray(8) ?? [])]).toEqual([8, 2, 0, 0, 0]);
		for (const chunk of chunks) expect(chunk.kept).toBe(chunk.reckoned);
		// An end holds nothing, so its checksum is the same in every file.
		expect(chunks[chunks.length - 1]?.kept).toBe(0xae426082);
		expect(await readPicture(file)).toEqual({ width: 5, height: 4, pixels: opaque(pixels) });
	});

	it('writes the same picture from strips as from the whole', async () => {
		const width = 7;
		const height = 23;
		const pixels = canvasPixels(width, height);
		const strips: Uint8Array<ArrayBuffer>[] = [];
		for (let top = 0; top < height; top += 5) {
			const tall = Math.min(5, height - top);
			strips.push(pngRows(pixels.subarray(top * width * 4, (top + tall) * width * 4), width, tall));
		}
		expect(strips).toHaveLength(5);
		const inStrips = await readPicture(pngFile(width, height, await squeeze(strips)));
		const whole = await readPicture(
			pngFile(width, height, await squeeze([pngRows(pixels, width, height)])),
		);
		expect(inStrips).toEqual(whole);
		expect(inStrips.pixels).toEqual(opaque(pixels));
	});

	it('gives every piece the squeezer made a chunk of its own, and an empty piece none', () => {
		const file = pngFile(1, 1, [
			new Uint8Array([1, 2, 3]),
			new Uint8Array(0),
			new Uint8Array([4]),
		]);
		const chunks = readChunks(file);
		expect(chunks.map((chunk) => chunk.name)).toEqual(['IHDR', 'IDAT', 'IDAT', 'IEND']);
		expect(chunks.map((chunk) => [...chunk.data]).slice(1, 3)).toEqual([[1, 2, 3], [4]]);
		for (const chunk of chunks) expect(chunk.kept).toBe(chunk.reckoned);
	});

	it('says a size past what two bytes hold', () => {
		const chunks = readChunks(pngFile(2200, 300_000, []));
		const header = chunks[0]?.data ?? new Uint8Array(13);
		const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
		expect([view.getUint32(0), view.getUint32(4)]).toEqual([2200, 300_000]);
	});
});

describe('pngSqueezer', () => {
	it('keeps what it has made in order, however many lots it was handed', async () => {
		const lots = [new Uint8Array(5000).fill(7), new Uint8Array(3000).fill(9), new Uint8Array(1)];
		const made = await squeeze(lots);
		const joined = new Uint8Array(made.reduce((sum, piece) => sum + piece.length, 0));
		let at = 0;
		for (const piece of made) {
			joined.set(piece, at);
			at += piece.length;
		}
		const back = await inflate(joined);
		expect(back).toHaveLength(8001);
		expect([back[0], back[4999], back[5000], back[7999], back[8000]]).toEqual([7, 7, 9, 9, 0]);
	});

	it('can be given up before it is finished', () => {
		const squeezer = pngSqueezer();
		expect(squeezer).not.toBeNull();
		expect(() => squeezer?.cancel()).not.toThrow();
	});
});
