/**
 * What a right-click in the file explorer offers to bring into the current
 * project's manuscript stream: the Markdown and plain-text notes among the
 * entries under the pointer, in the order the explorer shows them, folders opened all the
 * way down, each told apart by what it is. A note from elsewhere comes as a
 * copy. A note that lies in the stream's own folder already comes as
 * itself, and is never doubled. Nothing here writes. The manuscript service
 * sets down what this gathers, and the dialog says what the selection held
 * and lets the author choose what comes.
 */

import { TFile, TFolder, type App, type TAbstractFile } from 'obsidian';

import { safeFileName } from '../domain';

import { isExplorerView } from './file-explorer-shapes';

/**
 * What a note of the selection is to an import, which settles whether it
 * comes and how. A note the author picked by name always comes, whatever it
 * is: the pick is the say-so. Below a picked folder a manuscript note of
 * another project and a note of no project come too, and a note some project
 * keeps as one of its records comes only when the author asks for those.
 * All of these come as copies.
 *
 * Two kinds are the note itself. `stream` is a note the stream lists,
 * picked by name: it is moved to the place chosen. `unlisted` is a Markdown
 * note of no project lying in the stream's folder, where the stream does
 * not list it: it is taken in where it lies, picked by name or not.
 */
export type StreamImportKind = 'picked' | 'manuscript' | 'loose' | 'record' | 'stream' | 'unlisted';

/** The kinds that come as the note itself, and leave no second note behind. */
export function isHeldKind(kind: StreamImportKind): kind is 'stream' | 'unlisted' {
	return kind === 'stream' || kind === 'unlisted';
}

export interface StreamImportEntry {
	file: TFile;
	kind: StreamImportKind;
}

/** The notes a selection holds for the stream, and what it held besides. */
export interface StreamImportPlan {
	/** Every note that may come, in the explorer's order, each with what it is. */
	entries: StreamImportEntry[];
	/** Files that are neither Markdown nor plain text, or that no note can be named after. */
	skipped: number;
	/** Notes below a picked folder that the stream already holds, which a folder leaves where they read. */
	inStream: number;
}

export interface StreamImportDeps {
	/** A folder's entries as the explorer lists them. */
	children(folder: TFolder): TAbstractFile[];
	/** The Vault's root, where a walk over the selection begins. */
	root(): TFolder;
	/** Whether the stream the notes land in lists the note at this path. */
	inStream(path: string): boolean;
	/** Whether a path lies in the folder that stream is read from, listed there or not. */
	inStreamFolder(path: string): boolean;
	/** Whether a note stands in the manuscript folder of any project: prose, whatever it is stamped. */
	inManuscript(path: string): boolean;
	/** Whether a note is one a project keeps: a sheet, a card, a template, its metadata note. */
	isRecord(file: TFile): boolean;
}

/** The extensions that hold words to bring: Obsidian's notes and plain text, whatever their case on disk. */
const NOTE_EXTENSIONS = new Set(['md', 'txt']);

function isNote(file: TFile): boolean {
	return NOTE_EXTENSIONS.has(file.extension.toLowerCase());
}

/** The stream holds Markdown alone, so only a Markdown note can be taken in as itself. */
function isMarkdown(file: TFile): boolean {
	return file.extension.toLowerCase() === 'md';
}

/** Whether a note can be named after the file: a name of dots alone cannot. */
function nameable(file: TFile): boolean {
	try {
		safeFileName(file.basename);
		return true;
	} catch {
		return false;
	}
}

function parentPaths(path: string): string[] {
	const parents: string[] = [];
	let at = path.lastIndexOf('/');
	while (at > 0) {
		parents.push(path.slice(0, at));
		at = path.lastIndexOf('/', at - 1);
	}
	return parents;
}

/**
 * Walks the selection as the explorer shows it: every entry once, however
 * many times it was picked or however many of its parents were, each note in
 * the place the explorer shows it. A folder brings everything below it; a
 * note picked inside a picked folder comes with the folder and not again on
 * its own. `visit` sees each file, with whether the author picked it by
 * name outside any picked folder, and answers whether to go on.
 */
function walkSelection(
	selection: readonly TAbstractFile[],
	deps: StreamImportDeps,
	visit: (file: TFile, picked: boolean) => boolean,
): void {
	const takeAll = (folder: TFolder): boolean =>
		deps.children(folder).every((child) => {
			if (child instanceof TFolder) return takeAll(child);
			return child instanceof TFile ? visit(child, false) : true;
		});
	const root = deps.root();
	if (selection.some((entry) => entry === root || entry.path === root.path)) {
		takeAll(root);
		return;
	}
	const picked = new Set(selection.map((entry) => entry.path));
	const above = new Set(selection.flatMap((entry) => parentPaths(entry.path)));
	const walk = (folder: TFolder): boolean =>
		deps.children(folder).every((child) => {
			if (picked.has(child.path)) {
				if (child instanceof TFolder) return takeAll(child);
				return child instanceof TFile ? visit(child, true) : true;
			}
			return child instanceof TFolder && above.has(child.path) ? walk(child) : true;
		});
	walk(root);
}

/** The plan for a selection: every note it holds for the stream, and what it held besides. */
export function planStreamImport(
	selection: readonly TAbstractFile[],
	deps: StreamImportDeps,
): StreamImportPlan {
	const plan: StreamImportPlan = { entries: [], skipped: 0, inStream: 0 };
	walkSelection(selection, deps, (file, picked) => {
		if (!isNote(file) || !nameable(file)) plan.skipped += 1;
		// The stream's own note is the same note wherever it is set down:
		// picked by name it moves, and a folder leaves it where it reads.
		else if (deps.inStream(file.path)) {
			if (picked) plan.entries.push({ file, kind: 'stream' });
			else plan.inStream += 1;
		} else if (deps.inStreamFolder(file.path)) {
			// What lies in the stream's folder unlisted: a note of the author's
			// own is taken in as it is. A record that strayed there keeps its
			// role, and plain text is no note the stream can hold, so both
			// come as copies, as they would from anywhere.
			if (isMarkdown(file) && !deps.isRecord(file)) plan.entries.push({ file, kind: 'unlisted' });
			else if (picked) plan.entries.push({ file, kind: 'picked' });
			else plan.entries.push({ file, kind: deps.isRecord(file) ? 'record' : 'loose' });
		} else if (picked) plan.entries.push({ file, kind: 'picked' });
		else if (deps.inManuscript(file.path)) plan.entries.push({ file, kind: 'manuscript' });
		else plan.entries.push({ file, kind: deps.isRecord(file) ? 'record' : 'loose' });
		return true;
	});
	return plan;
}

/** How many notes of a plan are project records, which come only when asked for. */
export function importRecordCount(plan: StreamImportPlan): number {
	return plan.entries.filter((entry) => entry.kind === 'record').length;
}

/** The notes of a plan that come, in the explorer's order, each with what it is: the records among them only when asked for. */
export function importEntries(plan: StreamImportPlan, records: boolean): StreamImportEntry[] {
	return plan.entries.filter((entry) => records || entry.kind !== 'record');
}

/** The notes of a plan that come, in the explorer's order: the records among them only when asked for. */
export function importFiles(plan: StreamImportPlan, records: boolean): TFile[] {
	return importEntries(plan, records).map((entry) => entry.file);
}

/**
 * Whether a selection is one the import is offered on: any folder, and any
 * Markdown or plain-text note. The menu asks no more than that, so the item
 * is never missing where a note or a folder is under the pointer; what the
 * selection holds for the stream is the dialog's to say.
 */
export function offersStreamImport(selection: readonly TAbstractFile[]): boolean {
	return selection.some(
		(entry) => entry instanceof TFolder || (entry instanceof TFile && isNote(entry)),
	);
}

/** Obsidian's own order when nothing says otherwise: folders first, then names. */
function byDefaultOrder(left: TAbstractFile, right: TAbstractFile): number {
	const leftFolder = left instanceof TFolder;
	const rightFolder = right instanceof TFolder;
	if (leftFolder !== rightFolder) return leftFolder ? -1 : 1;
	return left.name.localeCompare(right.name, undefined, { numeric: true });
}

/**
 * A folder's entries as the explorer lists them: the sort the author chose
 * there, and the order the explorer tools arranged, read from the open
 * explorer's own listing. With no explorer to ask, Obsidian's default.
 */
export function explorerOrder(app: App): (folder: TFolder) => TAbstractFile[] {
	const view = app.workspace.getLeavesOfType('file-explorer')[0]?.view;
	if (isExplorerView(view) && typeof view.getSortedFolderItems === 'function') {
		const sorted = view.getSortedFolderItems.bind(view);
		return (folder) => sorted(folder).map((item) => item.file);
	}
	return (folder) => [...folder.children].sort(byDefaultOrder);
}
