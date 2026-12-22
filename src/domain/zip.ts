/**
 * A zip archive, written by hand: the one container a Word file is. Each
 * file is squeezed where whoever asks can squeeze, and stored whole where
 * they cannot or where squeezing saves nothing. No file is ever read back
 * here, and nothing larger than a manuscript is ever written, so there is
 * no reader and no 64-bit form.
 *
 * The archive says nothing of when it was made: every file carries the
 * format's own first day, so the same words always make the same bytes.
 *
 * Kept free of Obsidian types and of the DOM.
 */

/** One file of an archive: its path inside it, with forward slashes, and its bytes. */
export interface ZipEntry {
	name: string;
	data: Uint8Array;
}

/** Squeezes bytes as raw deflate, or answers null where it cannot. */
export type ZipDeflate = (data: Uint8Array) => Promise<Uint8Array | null>;

const CRC_TABLE: Uint32Array = (() => {
	const table = new Uint32Array(256);
	for (let index = 0; index < 256; index += 1) {
		let value = index;
		for (let bit = 0; bit < 8; bit += 1) {
			value = (value & 1) === 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
		}
		table[index] = value >>> 0;
	}
	return table;
})();

/**
 * The checksum a zip archive keeps of each file, and a PNG of each of its
 * chunks, as an unsigned number. Read by place and not one byte handed over
 * at a time, which is what keeps a picture of many megabytes quick.
 */
export function crc32(data: Uint8Array): number {
	let crc = 0xffffffff;
	const length = data.length;
	for (let at = 0; at < length; at += 1) {
		crc = (CRC_TABLE[(crc ^ (data[at] ?? 0)) & 0xff] ?? 0) ^ (crc >>> 8);
	}
	return (crc ^ 0xffffffff) >>> 0;
}

/** Stored as it is, and squeezed with deflate: the two ways a file stands in an archive. */
const STORED = 0;
const DEFLATED = 8;
/** The version of the format a reader needs: the one that brought deflate. */
const VERSION = 20;
/** The names are UTF-8. */
const UTF8_NAMES = 0x0800;
/** The first of January 1980, the first day the format can say. */
const FIRST_DAY = 0x0021;

const LOCAL_HEADER = 30;
const CENTRAL_HEADER = 46;
const END_RECORD = 22;

interface Packed {
	name: Uint8Array;
	data: Uint8Array;
	method: number;
	crc: number;
	size: number;
	offset: number;
}

/**
 * The entries as one archive, in the order given. A file is squeezed only
 * where that makes it smaller: a file that grows under deflate is kept as
 * it is, as every archiver does.
 */
export async function zipArchive(
	entries: readonly ZipEntry[],
	deflate: ZipDeflate | null = null,
): Promise<Uint8Array<ArrayBuffer>> {
	const encoder = new TextEncoder();
	const packed: Packed[] = [];
	let offset = 0;
	for (const entry of entries) {
		const squeezed = deflate === null || entry.data.length === 0 ? null : await deflate(entry.data);
		const smaller = squeezed !== null && squeezed.length < entry.data.length;
		const name = encoder.encode(entry.name);
		const data = smaller ? squeezed : entry.data;
		packed.push({
			name,
			data,
			method: smaller ? DEFLATED : STORED,
			crc: crc32(entry.data),
			size: entry.data.length,
			offset,
		});
		offset += LOCAL_HEADER + name.length + data.length;
	}
	const directoryAt = offset;
	const directorySize = packed.reduce(
		(sum, file) => sum + CENTRAL_HEADER + file.name.length,
		0,
	);
	const out = new Uint8Array(directoryAt + directorySize + END_RECORD);
	const view = new DataView(out.buffer);
	let at = 0;
	for (const file of packed) {
		view.setUint32(at, 0x04034b50, true);
		view.setUint16(at + 4, VERSION, true);
		view.setUint16(at + 6, UTF8_NAMES, true);
		view.setUint16(at + 8, file.method, true);
		view.setUint16(at + 10, 0, true);
		view.setUint16(at + 12, FIRST_DAY, true);
		view.setUint32(at + 14, file.crc, true);
		view.setUint32(at + 18, file.data.length, true);
		view.setUint32(at + 22, file.size, true);
		view.setUint16(at + 26, file.name.length, true);
		view.setUint16(at + 28, 0, true);
		out.set(file.name, at + LOCAL_HEADER);
		out.set(file.data, at + LOCAL_HEADER + file.name.length);
		at += LOCAL_HEADER + file.name.length + file.data.length;
	}
	for (const file of packed) {
		view.setUint32(at, 0x02014b50, true);
		view.setUint16(at + 4, VERSION, true);
		view.setUint16(at + 6, VERSION, true);
		view.setUint16(at + 8, UTF8_NAMES, true);
		view.setUint16(at + 10, file.method, true);
		view.setUint16(at + 12, 0, true);
		view.setUint16(at + 14, FIRST_DAY, true);
		view.setUint32(at + 16, file.crc, true);
		view.setUint32(at + 20, file.data.length, true);
		view.setUint32(at + 24, file.size, true);
		view.setUint16(at + 28, file.name.length, true);
		// No extra field, no comment, one disk, no attributes: all nought.
		view.setUint32(at + 42, file.offset, true);
		out.set(file.name, at + CENTRAL_HEADER);
		at += CENTRAL_HEADER + file.name.length;
	}
	view.setUint32(at, 0x06054b50, true);
	view.setUint16(at + 8, packed.length, true);
	view.setUint16(at + 10, packed.length, true);
	view.setUint32(at + 12, directorySize, true);
	view.setUint32(at + 16, directoryAt, true);
	return out;
}
