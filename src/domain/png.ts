/**
 * A PNG file, written by hand: the one way a picture taller than a canvas
 * can be made a single file. A page hands over a canvas's pixels a strip at
 * a time, each strip becomes rows here, whoever squeezes takes the rows as
 * they come, and what was squeezed is wrapped as the file at the end. So a
 * picture of any height is written from canvases of an ordinary size.
 *
 * The file is the plainest the format has: eight bits a channel, red, green
 * and blue with no transparency, no interlacing, and every row unfiltered.
 * For words on a plain ground that squeezes smaller than a filtered row
 * does, since a row of ground is one byte said over and over.
 *
 * Kept free of Obsidian types and of the DOM.
 */

import { crc32 } from './zip';

/**
 * Squeezes a picture's rows in the zlib form a PNG keeps them in. The rows
 * are handed over in order, and a writer waits for each lot to be taken
 * before making the next, so no more than one strip is ever held whole.
 */
export interface PngSqueezer {
	/** Takes the next rows, as `pngRows` made them. */
	write(rows: Uint8Array<ArrayBuffer>): Promise<void>;
	/** Ends the stream and answers everything it made, in order. */
	finish(): Promise<Uint8Array[]>;
	/** Gives the stream up where the picture is not finished. */
	cancel(): void;
}

/** The eight bytes every PNG file begins with. */
const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10] as const;
/** What a chunk holds beside its data: a length and a name before, a checksum after. */
const CHUNK_FRAME = 12;
const HEADER_LENGTH = 13;
/** Eight bits a channel, and colour type two: red, green and blue. */
const BIT_DEPTH = 8;
const TRUECOLOUR = 2;
const CHANNELS = 3;

/**
 * A strip of pixels as the rows a PNG holds: each row a nought, which says
 * it is unfiltered, and then its pixels' red, green and blue. The pixels
 * come four bytes each, as a canvas answers them, and what the fourth says
 * of transparency is left out: a picture is drawn on an opaque ground.
 */
export function pngRows(
	pixels: Uint8ClampedArray | Uint8Array,
	width: number,
	height: number,
): Uint8Array<ArrayBuffer> {
	const stride = 1 + width * CHANNELS;
	const rows = new Uint8Array(height * stride);
	let from = 0;
	for (let row = 0; row < height; row += 1) {
		// The row's first byte stays nought.
		let to = row * stride + 1;
		for (let column = 0; column < width; column += 1) {
			rows[to] = pixels[from] ?? 0;
			rows[to + 1] = pixels[from + 1] ?? 0;
			rows[to + 2] = pixels[from + 2] ?? 0;
			from += 4;
			to += CHANNELS;
		}
	}
	return rows;
}

function writeChunk(file: Uint8Array, at: number, name: string, data: Uint8Array): number {
	const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
	view.setUint32(at, data.length);
	for (let index = 0; index < 4; index += 1) file[at + 4 + index] = name.charCodeAt(index);
	file.set(data, at + 8);
	// The checksum is of the name and the data, and not of the length.
	const sum = crc32(file.subarray(at + 4, at + 8 + data.length));
	view.setUint32(at + 8 + data.length, sum);
	return at + CHUNK_FRAME + data.length;
}

/**
 * The file of a picture so many pixels wide and tall, from what a squeezer
 * made of its rows. Each piece the squeezer answered stands in a chunk of
 * its own, which a reader joins end to end.
 */
export function pngFile(
	width: number,
	height: number,
	squeezed: readonly Uint8Array[],
): Uint8Array<ArrayBuffer> {
	const pieces = squeezed.filter((piece) => piece.length > 0);
	const size =
		SIGNATURE.length +
		CHUNK_FRAME +
		HEADER_LENGTH +
		pieces.reduce((sum, piece) => sum + CHUNK_FRAME + piece.length, 0) +
		CHUNK_FRAME;
	const file = new Uint8Array(size);
	file.set(SIGNATURE, 0);
	const header = new Uint8Array(HEADER_LENGTH);
	const view = new DataView(header.buffer);
	view.setUint32(0, width);
	view.setUint32(4, height);
	header[8] = BIT_DEPTH;
	header[9] = TRUECOLOUR;
	// The three that follow stay nought: the one way of squeezing and of
	// filtering the format has, and no interlacing.
	let at = writeChunk(file, SIGNATURE.length, 'IHDR', header);
	for (const piece of pieces) at = writeChunk(file, at, 'IDAT', piece);
	writeChunk(file, at, 'IEND', new Uint8Array(0));
	return file;
}
