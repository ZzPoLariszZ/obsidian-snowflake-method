import type { ZipDeflate } from '../domain';

/**
 * Raw deflate from the platform itself, for the archive a Word file is.
 * Every engine Obsidian runs on has had it for some years, an older phone
 * may not, and one that has no such stream answers null: the archive then
 * keeps its files whole, which every reader of the format opens the same.
 */
export const deflateRaw: ZipDeflate = async (data) => {
	if (typeof CompressionStream !== 'function') return null;
	try {
		const squeezing = new CompressionStream('deflate-raw');
		const writer = squeezing.writable.getWriter();
		// Written and read at once: a stream of any size holds back its
		// writer until someone takes what it has made.
		const written = writer.write(data.slice()).then(() => writer.close());
		const reader = squeezing.readable.getReader();
		const chunks: Uint8Array[] = [];
		let size = 0;
		for (;;) {
			const next = await reader.read();
			if (next.done) break;
			const chunk = next.value as Uint8Array;
			chunks.push(chunk);
			size += chunk.length;
		}
		await written;
		const out = new Uint8Array(size);
		let at = 0;
		for (const chunk of chunks) {
			out.set(chunk, at);
			at += chunk.length;
		}
		return out;
	} catch {
		return null;
	}
};
