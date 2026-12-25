import { describe, expect, it } from 'vitest';

import type { App, TAbstractFile, TFile, TFolder } from 'obsidian';

import {
	explorerOrder,
	importEntries,
	importFiles,
	importRecordCount,
	isHeldKind,
	offersStreamImport,
	planStreamImport,
	type StreamImportDeps,
	type StreamImportPlan,
} from '../../src/ui/explorer-import';
import { CorkboardDom } from '../helpers/corkboard-dom';
import { FakeApp, FakeExplorerView, FakeFiles, FakeLeaf } from '../helpers/explorer-fake';

/** A vault of the paths given, a folder for every path ending in a slash. */
function vaultOf(paths: string[]): FakeFiles {
	const files = new FakeFiles();
	for (const path of paths) {
		if (path.endsWith('/')) files.folder(path.slice(0, -1));
		else files.file(path);
	}
	return files;
}

/** The explorer's own listing, from a view over the files. */
function listedBy(files: FakeFiles): (folder: TFolder) => TAbstractFile[] {
	const dom = new CorkboardDom();
	const view = new FakeExplorerView(dom, files);
	return (folder) => view.getSortedFolderItems(folder).map((item) => item.file);
}

/**
 * A vault with one project the notes land in, `Novel`, and any others under
 * the names given: each keeps its prose under `50_Manuscript` and stamps
 * every other note it holds outside `Loose`. The stream lists every
 * Markdown note under its folder but the ones named as `unlisted`, which
 * lie there unstamped, and a note under a `Stamped` folder is a record
 * wherever it lies.
 */
function depsOf(
	files: FakeFiles,
	projects: readonly string[] = ['Novel'],
	unlisted: readonly string[] = [],
): StreamImportDeps {
	const projectOf = (path: string): string | null =>
		projects.find((root) => path.startsWith(`${root}/`)) ?? null;
	const inManuscript = (path: string): boolean => {
		const root = projectOf(path);
		return root !== null && path.startsWith(`${root}/50_Manuscript/`);
	};
	const inStreamFolder = (path: string): boolean => path.startsWith('Novel/50_Manuscript/');
	const stamped = (path: string): boolean => path.includes('/Stamped/');
	return {
		children: listedBy(files),
		root: () => files.root,
		inStream: (path) =>
			inStreamFolder(path) && /\.md$/iu.test(path) && !unlisted.includes(path) && !stamped(path),
		inStreamFolder,
		inManuscript,
		isRecord: (file: TFile) =>
			stamped(file.path) ||
			(projectOf(file.path) !== null && !inManuscript(file.path) && !file.path.includes('/Loose/')),
	};
}

/** A plan as its paths, each with what it is. */
const told = (plan: StreamImportPlan): string[] =>
	plan.entries.map((entry) => `${entry.kind} ${entry.file.path}`);
const paths = (files: readonly TFile[]): string[] => files.map((file) => file.path);
const pick = (files: FakeFiles, ...wanted: string[]): TAbstractFile[] =>
	wanted.map((path) => {
		const entry = files.get(path);
		if (entry === null) throw new Error(`no entry ${path}`);
		return entry;
	});

describe('planning an import from the explorer', () => {
	it('walks the selection in the explorer’s order, folders opened all the way down, and skips what is not a note', () => {
		const files = vaultOf([
			'Notes/c.md',
			'Inbox/b.md',
			'Inbox/pic.png',
			'Inbox/a.md',
			'Inbox/Sub/z.md',
			'Inbox/Sub/y.md',
			'Inbox/Sub/board.canvas',
			'Inbox/Empty/',
		]);
		// Picked in the opposite order, the plan still reads top to bottom.
		const plan = planStreamImport(pick(files, 'Notes/c.md', 'Inbox'), depsOf(files));
		expect(told(plan)).toEqual([
			'loose Inbox/Sub/y.md',
			'loose Inbox/Sub/z.md',
			'loose Inbox/a.md',
			'loose Inbox/b.md',
			'picked Notes/c.md',
		]);
		expect(plan.skipped).toBe(2);
		expect(plan.inStream).toBe(0);
	});

	it('names each note once, however often it or its folders were picked, and reads the extension in any case', () => {
		const files = vaultOf(['Inbox/a.md', 'Inbox/Sub/b.MD', 'Inbox/Sub/c.md']);
		const plan = planStreamImport(
			pick(files, 'Inbox/Sub/c.md', 'Inbox', 'Inbox/Sub', 'Inbox/a.md', 'Inbox/a.md'),
			depsOf(files),
		);
		// A note picked inside a picked folder comes with the folder, as one of its notes.
		expect(told(plan)).toEqual(['loose Inbox/Sub/b.MD', 'loose Inbox/Sub/c.md', 'loose Inbox/a.md']);
		expect(plan.skipped).toBe(0);
	});

	it('tells a folder’s notes apart: another project’s chapters, its records, notes of no project, and what the stream holds', () => {
		const files = vaultOf([
			'Novel/50_Manuscript/One.md',
			'Novel/40_Scene/Card.md',
			'Other/50_Manuscript/Vol 1/Two.md',
			'Other/00_System/051_Template_Draft.md',
			'Other/40_Scene/Card.md',
			'Other/Loose/Idea.md',
			'Other/map.png',
			'Inbox/Idea.md',
		]);
		const plan = planStreamImport([files.root], depsOf(files, ['Novel', 'Other']));
		expect(told(plan)).toEqual([
			'loose Inbox/Idea.md',
			// The stream's own records are records like any other project's.
			'record Novel/40_Scene/Card.md',
			// A template stamped as a draft is no chapter: only the folder says what is prose.
			'record Other/00_System/051_Template_Draft.md',
			'record Other/40_Scene/Card.md',
			'manuscript Other/50_Manuscript/Vol 1/Two.md',
			// A note of the author's own in a project folder carries no stamp.
			'loose Other/Loose/Idea.md',
		]);
		expect(plan.inStream).toBe(1);
		expect(plan.skipped).toBe(1);
		expect(importRecordCount(plan)).toBe(3);
	});

	it('brings the records only when they are asked for, in the explorer’s order among the rest', () => {
		const files = vaultOf(['Other/40_Scene/Card.md', 'Other/50_Manuscript/Two.md', 'Other/Loose/Idea.md']);
		const plan = planStreamImport(pick(files, 'Other'), depsOf(files, ['Novel', 'Other']));
		expect(paths(importFiles(plan, false))).toEqual(['Other/50_Manuscript/Two.md', 'Other/Loose/Idea.md']);
		expect(paths(importFiles(plan, true))).toEqual([
			'Other/40_Scene/Card.md',
			'Other/50_Manuscript/Two.md',
			'Other/Loose/Idea.md',
		]);
	});

	it('brings a note picked by name whatever it is: a record as a copy, and a note the stream holds as itself', () => {
		const files = vaultOf(['Novel/50_Manuscript/One.md', 'Novel/40_Scene/Card.md', 'Novel/50_Manuscript/Two.md']);
		const plan = planStreamImport(
			pick(files, 'Novel/50_Manuscript/One.md', 'Novel/40_Scene/Card.md'),
			depsOf(files),
		);
		// The stream's own note is no copy to be made: it is the note itself that comes.
		expect(told(plan)).toEqual(['picked Novel/40_Scene/Card.md', 'stream Novel/50_Manuscript/One.md']);
		expect(plan.inStream).toBe(0);
		// The pick is the say-so: no switch holds a picked record back.
		expect(paths(importFiles(plan, false))).toEqual(['Novel/40_Scene/Card.md', 'Novel/50_Manuscript/One.md']);
		expect(importRecordCount(plan)).toBe(0);
		// What comes as itself is told apart from what is copied.
		expect(importEntries(plan, false).map((entry) => isHeldKind(entry.kind))).toEqual([false, true]);
	});

	it('takes a Markdown note lying in the stream’s folder unlisted as itself, picked by name or under a folder', () => {
		const stray = 'Novel/50_Manuscript/Vol/Stray.md';
		const files = vaultOf(['Novel/50_Manuscript/One.md', stray, 'Novel/Loose/Idea.md']);
		const deps = depsOf(files, ['Novel'], [stray]);
		expect(told(planStreamImport(pick(files, stray), deps))).toEqual([`unlisted ${stray}`]);
		// Under a folder it is no longer counted with the stream's own notes and left: it is not one of them yet.
		const folder = planStreamImport(pick(files, 'Novel'), deps);
		expect(told(folder)).toEqual([`unlisted ${stray}`, 'loose Novel/Loose/Idea.md']);
		expect(folder.inStream).toBe(1);
		expect(importEntries(folder, false).map((entry) => isHeldKind(entry.kind))).toEqual([true, false]);
		// No switch holds it back, and it is no record to be counted.
		expect(importRecordCount(folder)).toBe(0);
	});

	it('copies what lies in the stream’s folder and cannot join as itself: plain text, and a project’s record', () => {
		const files = vaultOf([
			'Novel/50_Manuscript/One.md',
			'Novel/50_Manuscript/notes.txt',
			'Novel/50_Manuscript/Stamped/Card.md',
		]);
		const deps = depsOf(files);
		// Picked by name each comes as a copy, like any other pick.
		expect(
			told(planStreamImport(pick(files, 'Novel/50_Manuscript/notes.txt', 'Novel/50_Manuscript/Stamped/Card.md'), deps)),
		).toEqual(['picked Novel/50_Manuscript/Stamped/Card.md', 'picked Novel/50_Manuscript/notes.txt']);
		// Under a folder the record waits on its switch and the text comes as a loose note.
		const folder = planStreamImport(pick(files, 'Novel/50_Manuscript'), deps);
		expect(told(folder)).toEqual([
			'record Novel/50_Manuscript/Stamped/Card.md',
			'loose Novel/50_Manuscript/notes.txt',
		]);
		expect(folder.inStream).toBe(1);
		expect(paths(importFiles(folder, false))).toEqual(['Novel/50_Manuscript/notes.txt']);
	});

	it('leaves the stream’s own notes alone under a picked folder, and counts them', () => {
		const files = vaultOf(['Novel/50_Manuscript/One.md', 'Novel/50_Manuscript/Vol/Two.md', 'Novel/Loose/Idea.md']);
		const plan = planStreamImport(pick(files, 'Novel'), depsOf(files));
		expect(told(plan)).toEqual(['loose Novel/Loose/Idea.md']);
		expect(plan.inStream).toBe(2);
	});

	it('skips a file no note can be named after, picked by name or not', () => {
		const files = vaultOf(['Inbox/..md', 'Inbox/fine.md', 'Other/..md']);
		const plan = planStreamImport(pick(files, 'Inbox', 'Other/..md'), depsOf(files));
		expect(told(plan)).toEqual(['loose Inbox/fine.md']);
		expect(plan.skipped).toBe(2);
	});

	it('brings the whole vault when the root itself is picked, plain text with the notes', () => {
		const files = vaultOf(['b.md', 'Inbox/a.md', 'readme.txt', 'Inbox/loud.TXT', 'pic.png']);
		const plan = planStreamImport([files.root], depsOf(files));
		expect(paths(importFiles(plan, false))).toEqual(['Inbox/a.md', 'Inbox/loud.TXT', 'b.md', 'readme.txt']);
		expect(plan.skipped).toBe(1);
	});

	it('answers an empty plan for a selection with nothing to bring', () => {
		const files = vaultOf(['Inbox/pic.png', 'Inbox/Empty/']);
		const plan = planStreamImport(pick(files, 'Inbox'), depsOf(files));
		expect(plan).toEqual({ entries: [], skipped: 1, inStream: 0 });
	});
});

describe('whether a selection is offered the import', () => {
	it('offers it on every folder and on every Markdown or plain-text note, whatever they hold or are', () => {
		const files = vaultOf([
			'Inbox/Empty/',
			'Inbox/a.md',
			'Inbox/loud.TXT',
			'Novel/50_Manuscript/One.md',
			'Novel/40_Scene/Card.md',
		]);
		for (const path of ['Inbox/Empty', 'Inbox/a.md', 'Inbox/loud.TXT', 'Novel', 'Novel/50_Manuscript/One.md', 'Novel/40_Scene/Card.md']) {
			expect(offersStreamImport(pick(files, path)), path).toBe(true);
		}
		expect(offersStreamImport([files.root])).toBe(true);
	});

	it('keeps away from a file that is no note, and offers a mixed selection for the note in it', () => {
		const files = vaultOf(['Inbox/pic.png', 'Inbox/board.canvas', 'Inbox/a.md']);
		expect(offersStreamImport(pick(files, 'Inbox/pic.png'))).toBe(false);
		expect(offersStreamImport(pick(files, 'Inbox/pic.png', 'Inbox/board.canvas'))).toBe(false);
		expect(offersStreamImport(pick(files, 'Inbox/pic.png', 'Inbox/a.md'))).toBe(true);
		expect(offersStreamImport([])).toBe(false);
	});
});

describe('the explorer’s order', () => {
	const names = (entries: TAbstractFile[]): string[] => entries.map((entry) => entry.name);

	it('reads the open explorer’s own listing', () => {
		const dom = new CorkboardDom();
		const files = vaultOf(['Inbox/Ch 10.md', 'Inbox/Ch 2.md', 'Inbox/Sub/', 'Inbox/Ch 1.md']);
		const app = new FakeApp(dom, files);
		const view = new FakeExplorerView(dom, files);
		// The view lists by its own rule; a listing the plan reads is the view's, not a sort of its own.
		view.getSortedFolderItems = (folder) =>
			[...folder.children].reverse().map((child) => view.fileItems[child.path]).filter((item) => item !== undefined);
		app.leaves.push(new FakeLeaf(view));
		const order = explorerOrder(app as unknown as App);
		expect(names(order(files.folder('Inbox')))).toEqual(['Ch 1.md', 'Sub', 'Ch 2.md', 'Ch 10.md']);
	});

	it('falls back to folders first and names in numeric order while no explorer is open or it is deferred', () => {
		const dom = new CorkboardDom();
		const files = vaultOf(['Inbox/Ch 10.md', 'Inbox/Ch 2.md', 'Inbox/Sub/', 'Inbox/Ch 1.md']);
		const closed = new FakeApp(dom, files);
		expect(names(explorerOrder(closed as unknown as App)(files.folder('Inbox')))).toEqual([
			'Sub',
			'Ch 1.md',
			'Ch 2.md',
			'Ch 10.md',
		]);
		const deferred = new FakeApp(dom, files);
		deferred.leaves.push(new FakeLeaf(null, true));
		expect(names(explorerOrder(deferred as unknown as App)(files.folder('Inbox')))).toEqual([
			'Sub',
			'Ch 1.md',
			'Ch 2.md',
			'Ch 10.md',
		]);
	});
});
