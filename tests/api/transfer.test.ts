import { describe, expect, it } from 'vitest';

import { DEFAULT_WATERMARK_STYLE, exportLineText, type ExportDocument, type ImageDress, type PageMarks } from '../../src/domain';
import { seedBoards } from './helpers/golden-boards';
import { CHAPTER_ONE, createGolden, faults, vaultState, type Golden } from './helpers/golden-project';

type Body = Record<string, unknown>;
const bodyOf = (value: unknown): Body => value as Body;
const refusal = (reply: { status: number; body: unknown }): unknown[] => [reply.status, bodyOf(reply.body)['code']];
const pointerOf = (reply: { body: unknown }): unknown => bodyOf(reply.body)['pointer'];
/** Where a call that does not fit the contract went wrong, a place a fault. */
const placesOf = (reply: { body: unknown }): unknown[] =>
	((bodyOf(reply.body)['errors'] ?? []) as Body[]).map((fault) => fault['pointer']);

const FIRST = '50_Manuscript/Chapter 1.md';
const EXPORTS = 'Snowflake Projects/Snowflake Export';
/** A watermark's words as they are set where neither the author nor the call has said. */
const PLAIN = { ...DEFAULT_WATERMARK_STYLE };

/** A call that must land, with its answer held to the contract. */
async function ok(golden: Golden, operation: string, params: Body, body?: unknown, status = 200): Promise<Body> {
	const reply = await golden.call(operation, params, body === undefined ? {} : { body });
	expect([reply.status, faults(reply)], `${operation} ${JSON.stringify(reply.body)}`).toEqual([status, []]);
	return bodyOf(reply.body);
}

/** A second book of the series, with nothing in it yet, for the first to be brought into. */
async function sequel(golden: Golden): Promise<Body> {
	return ok(golden, 'createProject', {}, { title: 'East Wind', language: 'en' }, 201);
}

describe('what another project could bring in', () => {
	it('is told part by part, with how each stands here already, and nothing of either project is written', async () => {
		const golden = await createGolden({ access: 'read' });
		golden.host.state.access = 'write';
		const into = await sequel(golden);
		golden.host.state.access = 'read';
		const before = vaultState(golden.host);
		const asPlugin = golden.host.ranAsPlugin;
		const told = await ok(golden, 'inspectImport', { projectId: into['id'] }, { sourceProjectId: golden.project.id });
		expect(told['source']).toMatchObject({ id: golden.project.id, title: 'North Wind', archived: false });
		const parts = told['parts'] as Body[];
		const ada = parts.find((part) => part['kind'] === 'character' && part['name'] === 'Ada') ?? {};
		expect(ada).toMatchObject({ group: 'character', selectedByDefault: true, state: 'new', target: null });
		expect(String(ada['key']).startsWith('character:')).toBe(true);
		// What she is sorted under comes with her, and what she points at is offered.
		expect((ada['requires'] as string[]).some((key) => key.startsWith('vocabulary:'))).toBe(true);
		// The manuscript is there to bring, and is not ticked from the start.
		const chapter = parts.find((part) => part['kind'] === 'chapter' && part['name'] === 'Chapter 1') ?? {};
		expect(chapter).toMatchObject({ selectedByDefault: false, state: 'new' });
		expect(new Set(parts.map((part) => part['kind']))).toEqual(
			// The view every project starts with is among them, though no file holds it yet.
			new Set(['step', 'character', 'scene', 'worldbuilding', 'vocabulary', 'custom-field-template', 'chapter', 'task', 'foreshadowing', 'revision', 'sticky-note', 'freeform-view']),
		);
		expect(told['gone']).toEqual([]);
		expect(vaultState(golden.host)).toEqual(before);
		// A reading, though it is asked for with a body: it ran as no work of the plugin's.
		expect(golden.host.ranAsPlugin).toBe(asPlugin);
	});

	it('is refused between a project and itself, from a project that is not there, and into one in the archive', async () => {
		const golden = await createGolden();
		const P = { projectId: golden.project.id };
		const self = await golden.call('inspectImport', P, { body: { sourceProjectId: golden.project.id } });
		expect([refusal(self), bodyOf(self.body)['reason'], faults(self)]).toEqual([[409, 'import-refused'], 'same-project', []]);
		const nowhere = await golden.call('inspectImport', P, { body: { sourceProjectId: 'project-nowhere' } });
		expect([refusal(nowhere), pointerOf(nowhere)]).toEqual([[422, 'invalid-reference'], '/sourceProjectId']);
		expect(refusal(await golden.call('inspectImport', { projectId: golden.archived.id }, { body: { sourceProjectId: golden.project.id } }))).toEqual([409, 'project-archived']);
		// A project in the archive can still be brought from.
		await ok(golden, 'inspectImport', P, { sourceProjectId: golden.archived.id });
	});
});

describe('things copied in from another project', () => {
	it('brings the parts named with what they cannot stand without, and files them as imported', async () => {
		const golden = await createGolden();
		const into = await sequel(golden);
		const P = { projectId: into['id'] };
		const parts = (await ok(golden, 'inspectImport', P, { sourceProjectId: golden.project.id }))['parts'] as Body[];
		const keyOf = (kind: string, name: string): string => String(parts.find((part) => part['kind'] === kind && part['name'] === name)?.['key']);
		golden.host.origins.length = 0;
		const batches = golden.host.batches;
		const report = await ok(golden, 'runImport', P, { sourceProjectId: golden.project.id, parts: [keyOf('character', 'Ada'), keyOf('task', 'Draw the town map')] });
		expect(report['source']).toEqual({ id: golden.project.id, title: 'North Wind' });
		const created = report['created'] as Body[];
		expect(created.filter((item) => item['kind'] === 'character' || item['kind'] === 'task').map((item) => [item['kind'], item['name']])).toEqual([
			['character', 'Ada'],
			['task', 'Draw the town map'],
		]);
		// Her category came with her, though the call did not name it.
		expect(created.some((item) => item['kind'] === 'vocabulary')).toBe(true);
		expect([report['failed'], report['replaced']]).toEqual([[], []]);
		// Ben was not brought, so what she says of him could not be kept as a link.
		expect((report['droppedLinks'] as Body[]).length).toBeGreaterThanOrEqual(0);
		const cast = (await ok(golden, 'listCharacters', P))['items'] as Body[];
		expect(cast.map((character) => character['name'])).toEqual(['Ada']);
		const ada = created.find((item) => item['kind'] === 'character') ?? {};
		expect(ada['path']).toBe(cast[0]?.['path']);
		// The first book is as it was, and nothing was told as the author's typing.
		expect(((await ok(golden, 'listCharacters', { projectId: golden.project.id }))['items'] as Body[]).length).toBe(2);
		expect(golden.host.origins.filter((userInput) => userInput)).toEqual([]);
		expect(golden.host.batches).toBe(batches + 1);

		// Brought again, what stands as its source has it is left.
		const again = await ok(golden, 'runImport', P, { sourceProjectId: golden.project.id, parts: [keyOf('character', 'Ada')] });
		expect([(again['created'] as Body[]).length, (again['skipped'] as Body[]).some((item) => item['name'] === 'Ada' && item['reason'] === 'unchanged')]).toEqual([0, true]);
	});

	it('is refused a part the other project does not have, and a project to bring from that is this one', async () => {
		const golden = await createGolden();
		const into = await sequel(golden);
		const before = vaultState(golden.host);
		const lost = await golden.call('runImport', { projectId: into['id'] }, { body: { sourceProjectId: golden.project.id, parts: ['character:nobody'] } });
		expect([refusal(lost), pointerOf(lost), faults(lost)]).toEqual([[422, 'invalid-reference'], '/parts/0', []]);
		const self = await golden.call('runImport', { projectId: golden.project.id }, { body: { sourceProjectId: golden.project.id, parts: ['step:1'] } });
		expect([refusal(self), bodyOf(self.body)['reason']]).toEqual([[409, 'import-refused'], 'same-project']);
		expect(refusal(await golden.call('runImport', { projectId: into['id'] }, { body: { sourceProjectId: golden.project.id, parts: [] } }))).toEqual([400, 'invalid-request']);
		expect(vaultState(golden.host)).toEqual(before);
	});
});

describe('the manuscript written out to a file', () => {
	const text = (golden: Golden, path: string): string => golden.host.environment.fakeVault.contents.get(path) ?? '';
	const binary = (golden: Golden, path: string): string =>
		new TextDecoder().decode(golden.host.environment.fakeVault.binaryContents.get(path) ?? new ArrayBuffer(0));
	const bytes = (words: string): ArrayBuffer => new TextEncoder().encode(words).buffer;
	/**
	 * Gives the golden project's exporter something to draw with, as the
	 * plugin does at load: each file says what it is, whose, on which paper
	 * and with what between its notes. A note is one picture unless `cut`
	 * says more. Returns every document handed over for a file, in order.
	 */
	/** Whether the picture drawer was last told a height to hold its pictures to, at each of its two calls. */
	let told: { counting: boolean | null; drawing: boolean | null } = { counting: null, drawing: null };
	/** How the picture drawer was last told to make its pictures, and the marks a PDF was last printed with. */
	let dress: ImageDress | null = null;
	let printed: PageMarks | null = null;
	const dressed = (golden: Golden, cut: Record<string, number> = {}, prints = true): ExportDocument[] => {
		const drawn: ExportDocument[] = [];
		told = { counting: null, drawing: null };
		dress = null;
		printed = null;
		const file = (kind: string) => async (document: ExportDocument, paper: string): Promise<ArrayBuffer> => {
			drawn.push(document);
			return bytes(`${kind} ${document.title} ${paper} ${document.separator}`);
		};
		golden.host.projects.exporter.rich = {
			word: file('word'),
			pdf: prints
				? async (document, paper, marks) => {
						printed = marks;
						return file('pdf')(document, paper);
					}
				: null,
			images: {
				count: async (document, how) => {
					told.counting = how.height !== null;
					return cut[document.title] ?? 1;
				},
				draw: async (document, index, count, how) => {
					told.drawing = how.height !== null;
					dress = how;
					return bytes(`picture ${document.title} ${String(index + 1)} of ${String(count)}`);
				},
			},
		};
		return drawn;
	};

	it('goes into the author’s export folder as the author has exports laid out, and writes over nothing unasked', async () => {
		const golden = await createGolden();
		const P = { projectId: golden.project.id };
		golden.host.typed.set(golden.manuscript.first, `${CHAPTER_ONE}\nNot saved yet.\n`);
		const done = await ok(golden, 'exportManuscript', P, {});
		expect(done).toEqual({ written: [`${EXPORTS}/North Wind.txt`], unchanged: [] });
		const whole = text(golden, `${EXPORTS}/North Wind.txt`);
		// Plain words, every note of the manuscript, the author's last words among them.
		expect([whole.includes('The clock stopped at midnight.'), whole.includes('Not saved yet.'), whole.includes('Nobody asked why.'), whole.includes('#')]).toEqual([true, true, true, false]);

		const standing = await golden.call('exportManuscript', P, { body: {} });
		expect([refusal(standing), faults(standing), bodyOf(standing.body)['paths']]).toEqual([[409, 'path-conflict'], [], [`${EXPORTS}/North Wind.txt`]]);
		expect(await ok(golden, 'exportManuscript', P, { overwrite: true })).toEqual({ written: [`${EXPORTS}/North Wind.txt`], unchanged: [] });
		// The manuscript itself is as it was.
		expect(golden.host.editors.filter((line) => line.startsWith('release'))).toEqual([]);
	});

	it('writes a Word file, a PDF or pictures where the author exports so, and where the call says so', async () => {
		const golden = await createGolden();
		const P = { projectId: golden.project.id };
		const drawn = dressed(golden);
		golden.host.state.exporting = { ...golden.host.state.exporting, format: 'docx', separator: 'page', paper: 'b5' };
		// The settings are told as they stand, the paper among them.
		const told = bodyOf((await ok(golden, 'getSettings', {}))['export']);
		expect([told['format'], told['separator'], told['paper']]).toEqual(['docx', 'page', 'b5']);
		// A call that names nothing gets the author's own: one Word file, each note on a new page, on the author's paper.
		expect(await ok(golden, 'exportManuscript', P, {})).toEqual({ written: [`${EXPORTS}/North Wind.docx`], unchanged: [] });
		expect(binary(golden, `${EXPORTS}/North Wind.docx`)).toBe('word North Wind b5 page');
		// A file that stands is written over only when asked, and nothing is drawn for a call refused.
		const before = drawn.length;
		const standing = await golden.call('exportManuscript', P, { body: {} });
		expect([refusal(standing), faults(standing), drawn.length]).toEqual([[409, 'path-conflict'], [], before]);
		// A caller that names a format and a paper of its own gets them.
		expect(await ok(golden, 'exportManuscript', P, { format: 'pdf', paper: 'letter', separator: 'rule' })).toEqual({
			written: [`${EXPORTS}/North Wind.pdf`],
			unchanged: [],
		});
		expect(binary(golden, `${EXPORTS}/North Wind.pdf`)).toBe('pdf North Wind letter rule');
		// One note of it, in a folder below.
		expect(await ok(golden, 'exportManuscript', P, { note: FIRST, format: 'docx', folder: 'drafts' })).toEqual({
			written: [`${EXPORTS}/drafts/North Wind/Chapter 1.docx`],
			unchanged: [],
		});
		// The words drawn are the notes' own, read as the plain export reads them.
		const whole = drawn[0]?.notes.flatMap((note) => note.blocks.flatMap((block) => block.lines.map(exportLineText))) ?? [];
		expect([whole.includes('The clock stopped at midnight.'), whole.includes('Nobody asked why.')]).toEqual([true, true]);
	});

	it('writes pictures a note at a time, a tall note as numbered pictures, whatever layout is asked', async () => {
		const golden = await createGolden();
		const P = { projectId: golden.project.id };
		dressed(golden, { 'Chapter 2': 2 });
		const done = await ok(golden, 'exportManuscript', P, { format: 'png', layout: 'single' });
		const written = done['written'] as string[];
		expect(written.every((path) => path.startsWith(`${EXPORTS}/North Wind/`) && path.endsWith('.png'))).toBe(true);
		expect(written.filter((path) => path.includes('Chapter 1'))).toHaveLength(1);
		const second = written.filter((path) => path.includes('Chapter 2'));
		expect(second).toHaveLength(2);
		expect(second.map((path) => binary(golden, path))).toEqual(['picture Chapter 2 1 of 2', 'picture Chapter 2 2 of 2']);
		expect(faults(await golden.call('exportManuscript', P, { body: { format: 'png', overwrite: true } }))).toEqual([]);
	});

	it('refuses to leave the pictures of an earlier export beside a new one, and trashes them when told to overwrite', async () => {
		const golden = await createGolden();
		const P = { projectId: golden.project.id };
		const cut: Record<string, number> = { 'Chapter 1': 3 };
		dressed(golden, cut);
		const piece = (number: number): string => `${EXPORTS}/North Wind/Chapter 1 - ${String(number)}.png`;
		const one = `${EXPORTS}/North Wind/Chapter 1.png`;
		const png = { note: FIRST, format: 'png' };
		expect(await ok(golden, 'exportManuscript', P, png)).toEqual({ written: [piece(1), piece(2), piece(3)], unchanged: [] });
		// One picture now. Nothing stands where it would be written, yet the three would read as part of it.
		cut['Chapter 1'] = 1;
		const trashed = golden.host.environment.fakeFileManager.trashCalls;
		const before = trashed.length;
		const left = await golden.call('exportManuscript', P, { body: png });
		expect([refusal(left), faults(left), bodyOf(left.body)['paths']]).toEqual([[409, 'path-conflict'], [], [piece(1), piece(2), piece(3)]]);
		expect([trashed.length, binary(golden, one)]).toEqual([before, '']);
		// Told to overwrite, the call writes its picture and moves the three to the trash.
		expect(await ok(golden, 'exportManuscript', P, { ...png, overwrite: true })).toEqual({ written: [one], unchanged: [] });
		expect(trashed.slice(before)).toEqual([piece(1), piece(2), piece(3)]);
		// Three again, then two: the refusal names the files written over first, then the picture left over.
		cut['Chapter 1'] = 3;
		expect(await ok(golden, 'exportManuscript', P, { ...png, overwrite: true })).toEqual({ written: [piece(1), piece(2), piece(3)], unchanged: [] });
		expect(trashed.slice(before + 3)).toEqual([one]);
		cut['Chapter 1'] = 2;
		const both = await golden.call('exportManuscript', P, { body: png });
		expect([refusal(both), faults(both), bodyOf(both.body)['path'], bodyOf(both.body)['paths']]).toEqual([
			[409, 'path-conflict'],
			[],
			piece(1),
			[piece(1), piece(2), piece(3)],
		]);
	});

	it('keeps a note in one picture as tall as its text unless the author or the call names a height', async () => {
		const golden = await createGolden();
		const P = { projectId: golden.project.id };
		dressed(golden);
		const kept = async (): Promise<unknown> => bodyOf(bodyOf(await ok(golden, 'getSettings', {}))['export'])['imageHeight'];
		// The settings tell the author's choice, none to begin with, and a call that says nothing gets it.
		expect(await kept()).toBeNull();
		await ok(golden, 'exportManuscript', P, { format: 'png' });
		expect(told).toEqual({ counting: false, drawing: false });
		expect(dress).toEqual({ height: null, watermark: '', author: '', style: PLAIN, pageNumbers: true });
		// A call that names a height has every picture held to it, counted and drawn alike.
		await ok(golden, 'exportManuscript', P, { format: 'png', imageHeight: 3000, overwrite: true });
		expect(told).toEqual({ counting: true, drawing: true });
		expect(dress).toEqual({ height: 3000, watermark: '', author: '', style: PLAIN, pageNumbers: true });
		// The author's own height stands where the call says nothing, and a call can still name another, or none.
		golden.host.state.exporting = { ...golden.host.state.exporting, imageHeight: 5000 };
		expect(await kept()).toBe(5000);
		await ok(golden, 'exportManuscript', P, { format: 'png', overwrite: true });
		expect(dress).toEqual({ height: 5000, watermark: '', author: '', style: PLAIN, pageNumbers: true });
		await ok(golden, 'exportManuscript', P, { format: 'png', imageHeight: 3000, overwrite: true });
		expect(bodyOf(dress)['height']).toBe(3000);
		await ok(golden, 'exportManuscript', P, { format: 'png', imageHeight: null, overwrite: true });
		expect(told).toEqual({ counting: false, drawing: false });
		expect(bodyOf(dress)['height']).toBeNull();
		// The two ends are heights still, and nothing past them or between two pixels is.
		for (const height of [1000, 16000]) {
			await ok(golden, 'exportManuscript', P, { format: 'png', imageHeight: height, overwrite: true });
			expect(bodyOf(dress)['height']).toBe(height);
		}
		for (const height of [999, 16001, 2000.5, '3000', true, 0]) {
			const reply = await golden.call('exportManuscript', P, { body: { format: 'png', imageHeight: height, overwrite: true } });
			expect([refusal(reply), placesOf(reply)], String(height)).toEqual([[400, 'invalid-request'], ['/imageHeight']]);
		}
		// The switch and the height it went with are gone, and a call that still names one is told so.
		for (const gone of [{ splitImages: true }, { splitHeight: 3000 }]) {
			expect(refusal(await golden.call('exportManuscript', P, { body: { format: 'png', ...gone } }))).toEqual([400, 'invalid-request']);
		}
	});

	it('lays a watermark and an author line on pictures and on a PDF, and on nothing else', async () => {
		const golden = await createGolden();
		const P = { projectId: golden.project.id };
		const drawn = dressed(golden);
		const settings = async (): Promise<unknown[]> => {
			const told = bodyOf(bodyOf(await ok(golden, 'getSettings', {}))['export']);
			return [told['watermark'], told['author']];
		};
		expect(await settings()).toEqual(['', '']);
		// A call's own marks, each kept as one line.
		await ok(golden, 'exportManuscript', P, { format: 'png', watermark: '  Draft \n copy ', author: 'A. Writer' });
		expect(dress).toEqual({ height: null, watermark: 'Draft copy', author: 'A. Writer', style: PLAIN, pageNumbers: true });
		await ok(golden, 'exportManuscript', P, { format: 'pdf', watermark: 'Proof', author: '\tA. Writer\t' });
		expect(printed).toEqual({ watermark: 'Proof', author: 'A. Writer', style: PLAIN, pageNumbers: true });
		// The author's own where the call says nothing, and a call may still leave one off.
		golden.host.state.exporting = { ...golden.host.state.exporting, watermark: 'Mine', author: 'Me' };
		expect(await settings()).toEqual(['Mine', 'Me']);
		await ok(golden, 'exportManuscript', P, { format: 'png', overwrite: true });
		expect(dress).toEqual({ height: null, watermark: 'Mine', author: 'Me', style: PLAIN, pageNumbers: true });
		await ok(golden, 'exportManuscript', P, { format: 'pdf', watermark: '', overwrite: true });
		expect(printed).toEqual({ watermark: '', author: 'Me', style: PLAIN, pageNumbers: true });
		// A Word file and plain text are written as they were, with no mark asked of anyone.
		dress = null;
		printed = null;
		const before = drawn.length;
		await ok(golden, 'exportManuscript', P, { format: 'docx', watermark: 'Proof', author: 'A. Writer' });
		await ok(golden, 'exportManuscript', P, { format: 'txt', watermark: 'Proof', author: 'A. Writer' });
		expect([dress, printed, drawn.length - before]).toEqual([null, null, 1]);
		expect(text(golden, `${EXPORTS}/North Wind.txt`).includes('Proof')).toBe(false);
		// A mark is a line of words of no great length.
		const long = 'x'.repeat(81);
		for (const body of [{ watermark: long }, { author: long }, { watermark: 7 }, { author: null }]) {
			const reply = await golden.call('exportManuscript', P, { body: { format: 'png', overwrite: true, ...body } });
			expect([refusal(reply), placesOf(reply)], JSON.stringify(body).slice(0, 40)).toEqual([[400, 'invalid-request'], [`/${Object.keys(body)[0] ?? ''}`]]);
		}
		await ok(golden, 'exportManuscript', P, { format: 'png', watermark: 'y'.repeat(80), overwrite: true });
		expect(bodyOf(dress)['watermark']).toBe('y'.repeat(80));
	});

	it('numbers the pages of a PDF and the pictures of a cut note as the call says, and as the author has it where the call says nothing', async () => {
		const golden = await createGolden();
		const P = { projectId: golden.project.id };
		dressed(golden);
		const told = async (): Promise<unknown> => bodyOf(bodyOf(await ok(golden, 'getSettings', {}))['export'])['pageNumbers'];
		// Numbered unless somebody says otherwise.
		expect(await told()).toBe(true);
		await ok(golden, 'exportManuscript', P, { format: 'pdf' });
		expect(bodyOf(printed)['pageNumbers']).toBe(true);
		await ok(golden, 'exportManuscript', P, { format: 'pdf', pageNumbers: false, overwrite: true });
		expect(bodyOf(printed)['pageNumbers']).toBe(false);
		// The author's own where the call says nothing, and a call may still say otherwise.
		golden.host.state.exporting = { ...golden.host.state.exporting, pageNumbers: false };
		expect(await told()).toBe(false);
		await ok(golden, 'exportManuscript', P, { format: 'pdf', overwrite: true });
		expect(bodyOf(printed)['pageNumbers']).toBe(false);
		await ok(golden, 'exportManuscript', P, { format: 'pdf', pageNumbers: true, author: 'A. Writer', overwrite: true });
		expect(printed).toEqual({ watermark: '', author: 'A. Writer', style: PLAIN, pageNumbers: true });
		// Pictures are told the same, for the ones a note is cut into: the call's own word, or the author's.
		await ok(golden, 'exportManuscript', P, { format: 'png', pageNumbers: true });
		expect(dress).toEqual({ height: null, watermark: '', author: '', style: PLAIN, pageNumbers: true });
		await ok(golden, 'exportManuscript', P, { format: 'png', imageHeight: 8000, overwrite: true });
		expect(dress).toEqual({ height: 8000, watermark: '', author: '', style: PLAIN, pageNumbers: false });
		await ok(golden, 'exportManuscript', P, { format: 'png', imageHeight: 8000, pageNumbers: true, overwrite: true });
		expect(dress).toEqual({ height: 8000, watermark: '', author: '', style: PLAIN, pageNumbers: true });
		// It says nothing of a format with nothing to number, and is no fault there.
		await ok(golden, 'exportManuscript', P, { format: 'txt', pageNumbers: false });
		await ok(golden, 'exportManuscript', P, { format: 'docx', pageNumbers: true });
		// A word where a yes or no belongs is no call at all.
		for (const wrong of ['no', 1, null]) {
			const reply = await golden.call('exportManuscript', P, { body: { format: 'pdf', pageNumbers: wrong, overwrite: true } });
			expect([refusal(reply), placesOf(reply)], String(wrong)).toEqual([[400, 'invalid-request'], ['/pageNumbers']]);
		}
	});

	it('sets a watermark’s words as the call says, measure by measure, and as the author has them for the rest', async () => {
		const golden = await createGolden();
		const P = { projectId: golden.project.id };
		dressed(golden);
		const told = async (): Promise<unknown> => bodyOf(bodyOf(await ok(golden, 'getSettings', {}))['export'])['watermarkStyle'];
		expect(await told()).toEqual(PLAIN);
		// A call that names nothing gets the words as they are set where nobody has said.
		await ok(golden, 'exportManuscript', P, { format: 'png', watermark: 'Proof' });
		expect(bodyOf(dress)['style']).toEqual(PLAIN);
		// Each measure the call names is its own, on a picture and on a printed page alike.
		await ok(golden, 'exportManuscript', P, { format: 'png', watermark: 'Proof', watermarkStyle: { size: 40, color: '#C0392B' }, overwrite: true });
		expect(bodyOf(dress)['style']).toEqual({ ...PLAIN, size: 40, color: '#c0392b' });
		await ok(golden, 'exportManuscript', P, { format: 'pdf', watermark: 'Proof', watermarkStyle: { opacity: 37, rotation: -12, density: 9 } });
		expect(bodyOf(printed)['style']).toEqual({ ...PLAIN, opacity: 37, rotation: -12, density: 9 });
		// The author's own where the call says nothing, and a call still names one measure over them.
		const mine = { size: 24, color: '#336699', opacity: 40, rotation: -45, density: 8 };
		golden.host.state.exporting = { ...golden.host.state.exporting, watermark: 'Mine', watermarkStyle: mine };
		expect(await told()).toEqual(mine);
		await ok(golden, 'exportManuscript', P, { format: 'png', overwrite: true });
		expect(dress).toEqual({ height: null, watermark: 'Mine', author: '', style: mine, pageNumbers: true });
		await ok(golden, 'exportManuscript', P, { format: 'png', watermarkStyle: { rotation: 0 }, overwrite: true });
		expect(bodyOf(dress)['style']).toEqual({ ...mine, rotation: 0 });
		await ok(golden, 'exportManuscript', P, { format: 'png', watermarkStyle: {}, overwrite: true });
		expect(bodyOf(dress)['style']).toEqual(mine);
		// The ends of each measure are measures still.
		const ends = { size: [8, 96], opacity: [5, 100], rotation: [-90, 90], density: [1, 15] };
		for (const [measure, pair] of Object.entries(ends)) {
			for (const end of pair) {
				await ok(golden, 'exportManuscript', P, { format: 'png', watermarkStyle: { [measure]: end }, overwrite: true });
				expect(bodyOf(bodyOf(dress)['style'])[measure], `${measure} ${String(end)}`).toBe(end);
			}
		}
		// Nothing past them is, nor a measure between two whole numbers, a color in words, or a measure nobody knows.
		const wrong: [Body, string][] = [
			[{ size: 7 }, '/watermarkStyle/size'],
			[{ size: 97 }, '/watermarkStyle/size'],
			[{ size: 12.5 }, '/watermarkStyle/size'],
			[{ opacity: 4 }, '/watermarkStyle/opacity'],
			[{ opacity: 101 }, '/watermarkStyle/opacity'],
			[{ rotation: -91 }, '/watermarkStyle/rotation'],
			[{ rotation: 91 }, '/watermarkStyle/rotation'],
			[{ density: 0 }, '/watermarkStyle/density'],
			[{ density: 16 }, '/watermarkStyle/density'],
			[{ density: '5' }, '/watermarkStyle/density'],
			[{ color: 'red' }, '/watermarkStyle/color'],
			[{ color: '#fff' }, '/watermarkStyle/color'],
			[{ color: 0 }, '/watermarkStyle/color'],
			[{ font: 'serif' }, '/watermarkStyle/font'],
		];
		for (const [style, place] of wrong) {
			const reply = await golden.call('exportManuscript', P, { body: { format: 'png', watermarkStyle: style, overwrite: true } });
			expect([refusal(reply), placesOf(reply)], JSON.stringify(style)).toEqual([[400, 'invalid-request'], [place]]);
		}
		for (const style of ['bold', 12, null, [16]]) {
			const reply = await golden.call('exportManuscript', P, { body: { format: 'png', watermarkStyle: style, overwrite: true } });
			expect([refusal(reply), placesOf(reply)], JSON.stringify(style)).toEqual([[400, 'invalid-request'], ['/watermarkStyle']]);
		}
		// The author's own are as they were, whatever a call named.
		expect(await told()).toEqual(mine);
	});

	it('reads a new page as a blank line in plain text, and keeps the two plain choices for plain text alone', async () => {
		const golden = await createGolden();
		const P = { projectId: golden.project.id };
		golden.host.state.exporting = { ...golden.host.state.exporting, format: 'docx', separator: 'page' };
		expect(await ok(golden, 'exportManuscript', P, { format: 'md' })).toEqual({ written: [`${EXPORTS}/North Wind.md`], unchanged: [] });
		const whole = text(golden, `${EXPORTS}/North Wind.md`);
		expect([whole.includes('The clock stopped at midnight.'), whole.includes('Nobody asked why.'), whole.includes('----------')]).toEqual([true, true, false]);
		expect(await ok(golden, 'exportManuscript', P, { format: 'txt', separator: 'rule' })).toEqual({ written: [`${EXPORTS}/North Wind.txt`], unchanged: [] });
		expect(text(golden, `${EXPORTS}/North Wind.txt`)).toContain('----------');
	});

	it('is refused a format nothing here can make, with the format named and nothing written', async () => {
		const golden = await createGolden();
		const P = { projectId: golden.project.id };
		const before = vaultState(golden.host);
		// A desktop whose shell cannot be reached prints nothing, and still writes Word.
		dressed(golden, {}, false);
		const unprinted = await golden.call('exportManuscript', P, { body: { format: 'pdf' } });
		expect([refusal(unprinted), faults(unprinted), bodyOf(unprinted.body)['format']]).toEqual([[409, 'format-unavailable'], [], 'pdf']);
		// The author's own choice is refused the same way where a call names none.
		golden.host.state.exporting = { ...golden.host.state.exporting, format: 'pdf' };
		const fallen = await golden.call('exportManuscript', P, { body: {} });
		expect([refusal(fallen), bodyOf(fallen.body)['format']]).toEqual([[409, 'format-unavailable'], 'pdf']);
		expect(vaultState(golden.host)).toEqual(before);
		expect(await ok(golden, 'exportManuscript', P, { format: 'docx' })).toEqual({ written: [`${EXPORTS}/North Wind.docx`], unchanged: [] });
		// A format the contract does not name is no call at all.
		expect(refusal(await golden.call('exportManuscript', P, { body: { format: 'rtf' } }))).toEqual([400, 'invalid-request']);
		expect(refusal(await golden.call('exportManuscript', P, { body: { paper: 'a3' } }))).toEqual([400, 'invalid-request']);
	});

	it('writes one note, or a file a note, in a folder below the export folder', async () => {
		const golden = await createGolden();
		const P = { projectId: golden.project.id };
		expect(await ok(golden, 'exportManuscript', P, { note: FIRST, format: 'md', folder: 'drafts/first' })).toEqual({
			written: [`${EXPORTS}/drafts/first/North Wind/Chapter 1.md`],
			unchanged: [],
		});
		const each = await ok(golden, 'exportManuscript', P, { layout: 'folder', folder: 'drafts' });
		const written = each['written'] as string[];
		expect(written.every((path) => path.startsWith(`${EXPORTS}/drafts/North Wind/`) && path.endsWith('.txt'))).toBe(true);
		expect(written.some((path) => path.endsWith('Chapter 1.txt'))).toBe(true);
		expect(text(golden, written.find((path) => path.endsWith('Chapter 2.txt')) ?? '')).toContain('Nobody asked why.');
	});

	it("numbers a note's file by its place in four digits, unless the author or the call says not to", async () => {
		const golden = await createGolden();
		const P = { projectId: golden.project.id };
		const under = `${EXPORTS}/North Wind/`;
		const names = (answer: Body): string[] => (answer['written'] as string[]).map((path) => path.slice(under.length));
		// The settings tell the author's choice, and a call that says nothing gets it.
		expect(bodyOf(bodyOf(await ok(golden, 'getSettings', {}))['export'])['numbered']).toBe(true);
		const numbered = names(await ok(golden, 'exportManuscript', P, { layout: 'folder' }));
		expect(numbered.length).toBeGreaterThan(1);
		expect(numbered.every((name) => /^\d{4} [^/]+\.txt$/.test(name))).toBe(true);
		expect(numbered.filter((name) => name.endsWith(' Chapter 2.txt'))).toHaveLength(1);
		// A call that says not to gets each file under its note's own name, as a note exported alone has it.
		const plain = names(await ok(golden, 'exportManuscript', P, { layout: 'folder', numbered: false }));
		expect(plain).toEqual(numbered.map((name) => name.slice(5)));
		expect(await ok(golden, 'exportManuscript', P, { note: '50_Manuscript/Chapter 2.md', overwrite: true })).toEqual({
			written: [`${under}Chapter 2.txt`],
			unchanged: [],
		});
		// Pictures are a note a file whatever the layout, and are numbered the same way.
		dressed(golden, {});
		const drawn = names(await ok(golden, 'exportManuscript', P, { format: 'png', numbered: false }));
		expect(drawn).toEqual(plain.map((name) => name.replace(/\.txt$/, '.png')));
		// The author's own choice stands where the call says nothing, and one file has no number to lose.
		golden.host.state.exporting = { ...golden.host.state.exporting, numbered: false };
		expect(bodyOf(bodyOf(await ok(golden, 'getSettings', {}))['export'])['numbered']).toBe(false);
		expect(names(await ok(golden, 'exportManuscript', P, { layout: 'folder', overwrite: true }))).toEqual(plain);
		expect(names(await ok(golden, 'exportManuscript', P, { layout: 'folder', numbered: true, overwrite: true }))).toEqual(numbered);
		expect(await ok(golden, 'exportManuscript', P, { numbered: true })).toEqual({ written: [`${EXPORTS}/North Wind.txt`], unchanged: [] });
		// A word where a yes or no belongs is no call at all.
		expect(refusal(await golden.call('exportManuscript', P, { body: { numbered: 'no' } }))).toEqual([400, 'invalid-request']);
	});

	it('is refused a folder outside the export folder, a note that is not there, and an export folder that lies inside the project', async () => {
		const golden = await createGolden();
		const P = { projectId: golden.project.id };
		const before = vaultState(golden.host);
		for (const folder of ['../elsewhere', '/Notes', 'a/../../b']) {
			expect(refusal(await golden.call('exportManuscript', P, { body: { folder } })), folder).toEqual([400, 'invalid-request']);
		}
		expect(refusal(await golden.call('exportManuscript', P, { body: { note: '50_Manuscript/Nowhere.md' } }))).toEqual([400, 'invalid-request']);
		expect(refusal(await golden.call('exportManuscript', P, { body: { format: 'html' } }))).toEqual([400, 'invalid-request']);
		golden.host.state.exporting = { ...golden.host.state.exporting, folder: `${golden.project.rootPath}/80_Material` };
		expect(refusal(await golden.call('exportManuscript', P, { body: {} }))).toEqual([400, 'invalid-request']);
		expect(vaultState(golden.host)).toEqual(before);
	});
});

describe('an export kept out of the projects', () => {
	const text = (golden: Golden, path: string): string => golden.host.environment.fakeVault.contents.get(path) ?? '';

	it('writes nothing into the folder of a project, this one or another, however the folder is named', async () => {
		const golden = await createGolden();
		const P = { projectId: golden.project.id };
		await sequel(golden);
		// The author keeps exports at the top of the vault, which holds the projects' own folder too.
		golden.host.state.exporting = { ...golden.host.state.exporting, folder: '/' };
		const before = vaultState(golden.host);
		const project = golden.project.rootPath;
		expect(project).toBe('Snowflake Projects/North Wind');
		// Under the projects' folder a note's file would land in this project's own folder, which bears its name.
		for (const body of [
			{ folder: 'Snowflake Projects', note: FIRST, format: 'md', overwrite: true },
			{ folder: 'Snowflake Projects', layout: 'folder', overwrite: true },
			{ folder: 'snowflake projects', layout: 'folder' },
			// And under another project's folder it would stand among that project's notes.
			{ folder: 'Snowflake Projects/East Wind', overwrite: true },
			{ folder: 'Snowflake Projects/East Wind/50_Manuscript', note: FIRST },
		]) {
			const refused = await golden.call('exportManuscript', P, { body });
			expect([refusal(refused), faults(refused)], JSON.stringify(body)).toEqual([[400, 'invalid-request'], []]);
			expect(JSON.stringify(refused.body), JSON.stringify(body)).toContain('/folder');
		}
		expect(vaultState(golden.host)).toEqual(before);
		// Beside the projects, and in a folder that holds none, it is written as ever.
		expect(await ok(golden, 'exportManuscript', P, { folder: 'Snowflake Projects' })).toEqual({ written: ['Snowflake Projects/North Wind.txt'], unchanged: [] });
		expect(await ok(golden, 'exportManuscript', P, { folder: 'Out', note: FIRST })).toEqual({ written: ['Out/North Wind/Chapter 1.txt'], unchanged: [] });
		expect(text(golden, 'Out/North Wind/Chapter 1.txt')).toContain('The clock stopped at midnight.');
	});

	it('holds the author’s own export folder to the same, where it is the projects’ folder', async () => {
		const golden = await createGolden();
		const P = { projectId: golden.project.id };
		golden.host.state.exporting = { ...golden.host.state.exporting, folder: 'Snowflake Projects', layout: 'folder' };
		const before = vaultState(golden.host);
		expect(refusal(await golden.call('exportManuscript', P, { body: {} }))).toEqual([400, 'invalid-request']);
		expect(vaultState(golden.host)).toEqual(before);
	});
});

describe('a board written out as a canvas', () => {
	it('is written beside the board’s own file, left alone where it says the same, and written over only when asked', async () => {
		const golden = await createGolden();
		const boards = await seedBoards(golden);
		const P = { projectId: golden.project.id };
		const made = await ok(golden, 'exportCanvas', P, { board: 'freeform', id: boards.canvas });
		const path = (made['written'] as string[])[0] ?? '';
		expect([path.startsWith(`${golden.project.rootPath}/`), path.endsWith('/Board.canvas'), made['unchanged']]).toEqual([true, true, []]);
		const canvas = JSON.parse(golden.host.environment.fakeVault.contents.get(path) ?? '{}') as { nodes: unknown[]; edges: unknown[] };
		expect([canvas.nodes.length, canvas.edges.length]).toEqual([3, 1]);

		expect(await ok(golden, 'exportCanvas', P, { board: 'freeform', id: boards.canvas })).toEqual({ written: [], unchanged: [path] });
		await ok(golden, 'applyFreeformSteps', { ...P, freeformViewId: boards.canvas }, { steps: [{ do: 'text', id: 'card-text', text: 'Changed.' }] });
		const standing = await golden.call('exportCanvas', P, { body: { board: 'freeform', id: boards.canvas } });
		expect([refusal(standing), bodyOf(standing.body)['path'], faults(standing)]).toEqual([[409, 'path-conflict'], path, []]);
		expect(await ok(golden, 'exportCanvas', P, { board: 'freeform', id: boards.canvas, overwrite: true })).toEqual({ written: [path], unchanged: [] });

		const timeline = await ok(golden, 'exportCanvas', P, { board: 'timeline', id: boards.view });
		const sheet = await ok(golden, 'exportCanvas', P, { board: 'beat-sheet', id: boards.sheet });
		expect([(timeline['written'] as string[])[0]?.endsWith('/Side by side.canvas'), (sheet['written'] as string[])[0]?.endsWith('/Winter.canvas')]).toEqual([true, true]);
		const lost = await golden.call('exportCanvas', P, { body: { board: 'beat-sheet', id: boards.view } });
		expect([refusal(lost), pointerOf(lost)]).toEqual([[422, 'invalid-reference'], '/id']);
	});
});

describe('the pictures a note keeps', () => {
	const picture = async (golden: Golden, path: string): Promise<void> => {
		await golden.host.environment.fakeVault.ensureFolders(path.slice(0, path.lastIndexOf('/')));
		await golden.host.environment.fakeVault.createBinary(path, new Uint8Array([1, 2, 3, 4]).buffer);
	};
	const picturesOf = (gallery: Body): Body[] => gallery['pictures'] as Body[];

	it('are copied into the gallery of the note’s kind from where they stand in the vault', async () => {
		const golden = await createGolden();
		const { ada, ben } = golden.members;
		const P = { projectId: golden.project.id };
		await picture(golden, 'Pictures/ada.png');
		await picture(golden, 'Pictures/tower.webp');
		golden.host.origins.length = 0;
		const told = await ok(golden, 'addGalleryPictures', { ...P, memberId: ada.characterId }, { paths: ['Pictures/ada.png', 'Pictures/tower.webp'], main: 'Pictures/tower.webp' });
		const folder = `${golden.project.rootPath}/20_Character/25_Gallery`;
		expect(told['member']).toMatchObject({ kind: 'character', id: ada.characterId, name: 'Ada' });
		expect(picturesOf(told).map((entry) => [entry['path'], entry['main']])).toEqual([
			[`${folder}/ada.png`, false],
			[`${folder}/tower.webp`, true],
		]);
		expect(told['untrashed']).toEqual([]);
		// Copied: the picture still stands where it was put.
		expect(golden.host.environment.fakeVault.getFileByPath('Pictures/ada.png')).not.toBeNull();
		expect(golden.host.origins.filter((userInput) => userInput)).toEqual([]);
		// The note's own reading says the same.
		const read = await ok(golden, 'getCharacter', { ...P, characterId: ada.characterId });
		expect((read['gallery'] as unknown[]).length).toBe(2);

		// A picture that already stands in the gallery folder is linked where it is, for a second note to share.
		const shared = await ok(golden, 'addGalleryPictures', { ...P, memberId: ben.characterId }, { paths: [`${folder}/ada.png`] });
		expect(picturesOf(shared).map((entry) => entry['path'])).toEqual([`${folder}/ada.png`]);
	});

	it('take a main picture from among those the gallery already has, in place of the one that stands', async () => {
		const golden = await createGolden();
		const at = { projectId: golden.project.id, memberId: golden.members.ada.characterId };
		for (const name of ['ada.png', 'tower.webp', 'third.png', 'fourth.png']) await picture(golden, `Pictures/${name}`);
		const folder = `${golden.project.rootPath}/20_Character/25_Gallery`;
		await ok(golden, 'addGalleryPictures', at, { paths: ['Pictures/ada.png', 'Pictures/tower.webp'], main: 'Pictures/tower.webp' });
		// Another picture comes in, and the main one moves to one that was there before it.
		const moved = await ok(golden, 'addGalleryPictures', at, { paths: ['Pictures/third.png'], main: `${folder}/ada.png` });
		expect(picturesOf(moved).map((entry) => [entry['path'], entry['main']])).toEqual([
			[`${folder}/ada.png`, true],
			[`${folder}/tower.webp`, false],
			[`${folder}/third.png`, false],
		]);
		// Left out, the main picture stays the one that stands.
		const kept = await ok(golden, 'addGalleryPictures', at, { paths: ['Pictures/fourth.png'] });
		expect(picturesOf(kept).filter((entry) => entry['main'] === true).map((entry) => entry['path'])).toEqual([`${folder}/ada.png`]);
		// One that names no picture is refused whether or not a main picture stands, and nothing is added for it.
		await picture(golden, 'Pictures/fifth.png');
		const before = vaultState(golden.host);
		const lost = await golden.call('addGalleryPictures', at, { body: { paths: ['Pictures/fifth.png'], main: 'Pictures/nowhere.png' } });
		expect([refusal(lost), pointerOf(lost)]).toEqual([[422, 'invalid-reference'], '/main']);
		expect(vaultState(golden.host)).toEqual(before);
	});

	it('are taken off one at a time, the file going to the trash where no other note shows it', async () => {
		const golden = await createGolden();
		const { ada, ben } = golden.members;
		const P = { projectId: golden.project.id };
		await picture(golden, 'Pictures/ada.png');
		await picture(golden, 'Pictures/tower.webp');
		const folder = `${golden.project.rootPath}/20_Character/25_Gallery`;
		await ok(golden, 'addGalleryPictures', { ...P, memberId: ada.characterId }, { paths: ['Pictures/ada.png', 'Pictures/tower.webp'], main: 'Pictures/ada.png' });
		await ok(golden, 'addGalleryPictures', { ...P, memberId: ben.characterId }, { paths: [`${folder}/tower.webp`] });
		const trashed = golden.host.environment.fakeFileManager.trashCalls;
		trashed.length = 0;

		const first = await ok(golden, 'removeGalleryPicture', { ...P, memberId: ada.characterId, picturePath: `${folder}/ada.png` });
		expect(picturesOf(first).map((entry) => [entry['path'], entry['main']])).toEqual([[`${folder}/tower.webp`, false]]);
		expect(trashed).toEqual([`${folder}/ada.png`]);
		// Ben still shows the other, so its file stands.
		await ok(golden, 'removeGalleryPicture', { ...P, memberId: ada.characterId, picturePath: `${folder}/tower.webp` });
		expect(trashed).toEqual([`${folder}/ada.png`]);
		expect(refusal(await golden.call('removeGalleryPicture', { ...P, memberId: ada.characterId, picturePath: `${folder}/tower.webp` }))).toEqual([404, 'not-found']);
	});

	it('are refused where the file is no picture, is not there, or the note is not', async () => {
		const golden = await createGolden();
		const P = { projectId: golden.project.id };
		const at = { ...P, memberId: golden.members.ada.characterId };
		await picture(golden, 'Pictures/ada.png');
		const before = vaultState(golden.host);
		const note = await golden.call('addGalleryPictures', at, { body: { paths: [golden.members.ben.path] } });
		expect([refusal(note), JSON.stringify(note.body).includes('/paths/0')]).toEqual([[400, 'invalid-request'], true]);
		const missing = await golden.call('addGalleryPictures', at, { body: { paths: ['Pictures/ada.png', 'Pictures/nowhere.png'] } });
		expect([refusal(missing), pointerOf(missing)]).toEqual([[422, 'invalid-reference'], '/paths/1']);
		expect(pointerOf(await golden.call('addGalleryPictures', at, { body: { paths: ['Pictures/ada.png'], main: 'Pictures/other.png' } }))).toBe('/main');
		expect(refusal(await golden.call('addGalleryPictures', { ...P, memberId: 'character-gone' }, { body: { paths: ['Pictures/ada.png'] } }))).toEqual([404, 'not-found']);
		expect(refusal(await golden.call('addGalleryPictures', at, { body: { paths: [] } }))).toEqual([400, 'invalid-request']);
		expect(vaultState(golden.host)).toEqual(before);
		expect(golden.host.environment.fakeVault.createBinaryCalls.length).toBe(1);
	});
});
