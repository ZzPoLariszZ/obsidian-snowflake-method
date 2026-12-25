import { afterEach, describe, expect, it, vi } from 'vitest';

// The real plugin builds the explorer's menu and runs the import; the
// dialog, the notices and the services are stood in for.
/** What the author settles on in the dialog, or null when they close it. */
type Answer = {
	placement: { after: string } | { atStart: true } | { atEnd: true };
	records: boolean;
	renumber: boolean;
} | null;

const { notices, asked, answer, dialog } = vi.hoisted(() => {
	const answer: { value: Answer } = {
		value: { placement: { atEnd: true }, records: false, renumber: false },
	};
	return {
		notices: [] as string[],
		asked: [] as { project: string; notes: { path: string; title: string }[]; plan: unknown; numbering: unknown }[],
		answer,
		/** Whether the dialog stands over the stream, and how often it was closed. */
		dialog: { up: false, closed: 0 },
	};
});

vi.mock('obsidian', async (importOriginal) => {
	const runtime = await importOriginal<typeof import('../helpers/obsidian-runtime')>();
	return {
		...runtime,
		Plugin: class {},
		ItemView: class {},
		FuzzySuggestModal: class extends runtime.Modal {},
		SuggestModal: class extends runtime.Modal {},
		Notice: class {
			constructor(message: string) {
				notices.push(message);
			}
		},
	};
});

vi.mock('../../src/ui/modals', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../../src/ui/modals')>();
	return {
		...actual,
		// The dialog as the real one behaves: it runs the import on the
		// author's answer, stays up until the run has ended, and hands a
		// run that failed on as the failure it was.
		promptForStreamImport: async (
			_app: unknown,
			_t: unknown,
			prompt: (typeof asked)[number],
			run: (choice: NonNullable<Answer>) => Promise<void>,
		): Promise<void> => {
			asked.push(prompt);
			dialog.up = true;
			try {
				if (answer.value !== null) await run(answer.value);
			} finally {
				dialog.up = false;
				dialog.closed += 1;
			}
		},
	};
});

import type { Menu, TAbstractFile } from 'obsidian';

import SnowflakeMethodPlugin from '../../src/main';
import { PathConflictError } from '../../src/repository';
import type { StreamImportPlan } from '../../src/ui/explorer-import';
import { BREADCRUMB_MENU_SOURCE, EXPLORER_MENU_SOURCE } from '../../src/ui/file-explorer';
import { FakeFiles } from '../helpers/explorer-fake';

type FileMenuHandler = (menu: Menu, file: TAbstractFile, source: string) => void;
type FilesMenuHandler = (menu: Menu, files: TAbstractFile[], source: string) => void;

interface MenuEntry {
	title: string;
	icon: string | null;
	label: boolean;
	click: (() => void) | null;
}

/** A menu that keeps what was added to it, so a test can read the items and press one. */
class CapturingMenu {
	readonly items: MenuEntry[] = [];
	addItem(build: (item: unknown) => void): this {
		const entry: MenuEntry = { title: '', icon: null, label: false, click: null };
		const item = {
			setSection: (): unknown => item,
			setTitle: (title: string): unknown => {
				entry.title = title;
				return item;
			},
			setIcon: (icon: string): unknown => {
				entry.icon = icon;
				return item;
			},
			setIsLabel: (label: boolean): unknown => {
				entry.label = label;
				return item;
			},
			setDisabled: (): unknown => item,
			onClick: (callback: () => void): unknown => {
				entry.click = callback;
				return item;
			},
		};
		build(item);
		this.items.push(entry);
		return this;
	}
	titles(): string[] {
		return this.items.map((item) => item.title);
	}
	press(title: string): void {
		const entry = this.items.find((item) => item.title === title);
		if (entry?.click == null) throw new Error(`no item ${title}`);
		entry.click();
	}
}

const PROJECT = 'Novel/00_System/001_Project_Metadata.md';
const IMPORT = 'en:manuscript.menu.importToStream';
const MOVE = 'en:manuscript.menu.moveInStream';
const HEADING = 'en:plugin.name';

interface Draft {
	title: string;
	body: string;
}
/** One note of a run as the service takes it: made new, moved as itself, or taken in where it lies. */
type Item = { draft: Draft } | { move: string } | { join: string; title: string };
type Source = { copy: string } | { held: string };
type Renames = (count: number) => readonly { path: string; title: string }[];
type SetDown = (
	project: unknown,
	items: readonly Item[],
	placement: unknown,
	renames: Renames,
	options: { userInput: boolean; onLanded?: (path: string) => void },
) => Promise<{
	paths: string[];
	made: string[];
	moved: { from: string; to: string }[];
	joined: { from: string; to: string }[];
	renumbered: { renamed: { from: string; to: string }[]; skipped: string[] };
}>;

const nameOf = (path: string): string =>
	path.slice(path.lastIndexOf('/') + 1).replace(/\.(md|txt)$/iu, '');

/** A source as the service would bring it: named after its file, its words standing in. */
const draftOf = (source: string): Draft => ({ title: nameOf(source), body: `words of ${source}` });

/** Where the fake import lands a note: a new one under its name in the manuscript folder, any other where it is. */
const landingOf = (item: Item): string =>
	'draft' in item ? `Novel/50_Manuscript/${item.draft.title}.md` : 'move' in item ? item.move : item.join;

/** A run as its notes, each with what it comes as. */
const named = (items: readonly Item[] | undefined): string[] =>
	(items ?? []).map((item) =>
		'draft' in item ? item.draft.title : 'move' in item ? `move ${item.move}` : `join ${item.join} as ${item.title}`,
	);

/** The sources a run was read from, each with whether it is copied or comes as itself. */
const sourced = (sources: readonly Source[] | undefined): string[] =>
	(sources ?? []).map((source) => ('copy' in source ? `copy ${source.copy}` : `held ${source.held}`));

/**
 * An import that lands the run given as the service does: the stream's own
 * notes first, then the rest in order, each told to `onLanded`. The notes
 * outside the run are renamed as asked.
 */
const settingDown = (): SetDown => (_project, items, _placement, renames, options) => {
	const moves = items.filter((item) => 'move' in item);
	const rest = items.filter((item) => !('move' in item));
	for (const item of [...moves, ...rest]) options.onLanded?.(landingOf(item));
	const held = new Set(items.flatMap((item) => ('move' in item ? [item.move] : 'join' in item ? [item.join] : [])));
	const same = (path: string): { from: string; to: string } => ({ from: path, to: path });
	return Promise.resolve({
		paths: items.map(landingOf),
		made: items.filter((item) => 'draft' in item).map(landingOf),
		moved: items.flatMap((item) => ('move' in item ? [same(item.move)] : [])),
		joined: items.flatMap((item) => ('join' in item ? [same(item.join)] : [])),
		renumbered: {
			renamed: renames(rest.length)
				.filter(({ path }) => !held.has(path))
				.map(({ path, title }) => ({
					from: path,
					to: `${path.slice(0, path.lastIndexOf('/'))}/${title}.md`,
				})),
			skipped: [],
		},
	});
};

function pluginWith(options: {
	current?: string | null;
	readOnly?: boolean;
	paths: string[];
	/** The language of the project an entry is in, as the plugin reads it from the path. */
	localeOf?: (path: string) => string;
	/** The notes that carry a project's stamp, besides the metadata note. */
	stamped?: readonly string[];
	/** The notes the index shows as chapters of the project's stream. */
	chapters?: readonly string[];
	/** Markdown notes lying in the stream's folder that the stream does not list. */
	unlisted?: readonly string[];
	/** The chapter numbering the settings ask for; off when left out. */
	numbering?: 'off' | 'english';
}) {
	const files = new FakeFiles();
	for (const path of options.paths) {
		if (path.endsWith('/')) files.folder(path.slice(0, -1));
		else files.file(path);
	}
	const handlers: Record<string, FileMenuHandler | FilesMenuHandler> = {};
	const ref = {
		projectFile: PROJECT,
		rootPath: 'Novel',
		id: 'novel',
		title: 'Novel',
		locale: 'en',
		readOnly: options.readOnly ?? false,
		series: null,
		worldbuildingKinds: [],
	};
	const stamped = new Set([PROJECT, ...(options.stamped ?? [])]);
	const chapters = new Set(options.chapters ?? []);
	const unlisted = new Set(options.unlisted ?? []);
	// The stream as it reads: the Markdown notes under its folder that it lists, by name.
	const listed = (): string[] =>
		options.paths
			.filter((path) => path.startsWith('Novel/50_Manuscript/') && path.endsWith('.md') && !unlisted.has(path))
			.sort();
	const manuscript = {
		inManuscriptFolderOf: () => (path: string) => path.startsWith('Novel/50_Manuscript/'),
		listSegmentsFromFiles: vi.fn(() =>
			Promise.resolve(listed().map((path) => ({ path, title: nameOf(path) }))),
		),
		// What each source can still come as: a copy made new, the stream's own
		// note moved, and a note it does not list taken in under its name.
		readImportRun: vi.fn((_project: unknown, sources: readonly Source[]) =>
			Promise.resolve(
				sources.map((source): Item => {
					if ('copy' in source) return { draft: draftOf(source.copy) };
					return listed().includes(source.held)
						? { move: source.held }
						: { join: source.held, title: nameOf(source.held) };
				}),
			),
		),
		setRunDownAt: vi.fn(settingDown()),
	};
	// The section draws what is handed to it for the place before File recovery.
	const addProjectMenuSection = vi.fn(
		(menu: Menu, _path: string, _source?: string, _lead?: (menu: Menu) => void, between?: (menu: Menu) => void) => {
			between?.(menu);
		},
	);
	const refreshManuscriptStreams = vi.fn(() => Promise.resolve());
	const showError = vi.fn();
	const plugin = Object.create(SnowflakeMethodPlugin.prototype) as SnowflakeMethodPlugin;
	Object.assign(plugin, {
		app: {
			workspace: {
				on: (name: string, callback: FileMenuHandler | FilesMenuHandler) => {
					handlers[name] = callback;
					return {};
				},
				getLeavesOfType: () => [],
			},
			vault: { getRoot: () => files.root },
			metadataCache: {
				// The metadata note carries the project's stamp; the author's own notes carry none.
				getFileCache: (file: TAbstractFile) => {
					if (chapters.has(file.path)) {
						return { frontmatter: { 'snowflake-project-id': 'novel', 'snowflake-document': 'draft' } };
					}
					return stamped.has(file.path) ? { frontmatter: { 'snowflake-project-id': 'novel' } } : null;
				},
			},
		},
		registerEvent: () => undefined,
		settings: {
			recentProjectPath: options.current === undefined ? PROJECT : options.current,
			manuscriptChapterNumbering: options.numbering ?? 'off',
			manuscriptChapterNumberRules: [],
		},
		knownProjectsByRoot: new Map([['Novel', ref]]),
		// Every project's folder, the other project's among them: its manuscript folder holds chapters.
		explorerRoots: new Set(['Novel', 'Other']),
		explorer: null,
		projects: { manuscript, loadProject: vi.fn(() => Promise.resolve(ref)) },
		touchesProject: (path: string) => path.startsWith('Novel/'),
		projectLocaleOfPath: options.localeOf ?? (() => 'en'),
		translateForProject: (locale: string, key: string, vars?: Record<string, string | number>) =>
			`${locale}:${key}${vars === undefined ? '' : JSON.stringify(vars)}`,
		addProjectMenuSection,
		refreshManuscriptStreams,
		showError,
	});
	(plugin as unknown as { registerFileMenu(): void }).registerFileMenu();
	const fileMenu = handlers['file-menu'] as FileMenuHandler;
	const filesMenu = handlers['files-menu'] as FilesMenuHandler;
	const entry = (path: string): TAbstractFile => {
		const found = files.get(path);
		if (found === null) throw new Error(`no entry ${path}`);
		return found;
	};
	const over = (path: string, source = EXPLORER_MENU_SOURCE): CapturingMenu => {
		const menu = new CapturingMenu();
		fileMenu(menu as unknown as Menu, entry(path), source);
		return menu;
	};
	const overAll = (paths: string[], source = EXPLORER_MENU_SOURCE): CapturingMenu => {
		const menu = new CapturingMenu();
		filesMenu(menu as unknown as Menu, paths.map(entry), source);
		return menu;
	};
	return { plugin, files, manuscript, addProjectMenuSection, refreshManuscriptStreams, showError, over, overAll };
}

/** Lets the pressed item's promise chain run to its end. */
async function settle(): Promise<void> {
	for (let at = 0; at < 20; at++) await Promise.resolve();
}

afterEach(() => {
	notices.length = 0;
	asked.length = 0;
	answer.value = { placement: { atEnd: true }, records: false, renumber: false };
	dialog.up = false;
	dialog.closed = 0;
});

/** What the dialog was told the selection holds, each note with what it is. */
const told = (at = 0): string[] =>
	(asked[at]?.plan as StreamImportPlan).entries.map((entry) => `${entry.kind} ${entry.file.path}`);

describe('the explorer’s import into the stream', () => {
	const PATHS = [
		'Inbox/b.md',
		'Inbox/a.md',
		'Inbox/pic.png',
		'Inbox/Sub/c.md',
		'Novel/50_Manuscript/Draft.md',
		'Novel/80_Material/Idea.md',
		PROJECT,
	];

	it('offers the item under the plugin’s heading over a folder outside every project, and over several entries at once', () => {
		const { over, overAll } = pluginWith({ paths: PATHS });
		const folder = over('Inbox');
		expect(folder.titles()).toEqual([HEADING, IMPORT]);
		expect(folder.items[0]?.label).toBe(true);
		expect(folder.items[1]?.icon).toBe('file-input');
		expect(overAll(['Inbox/a.md', 'Inbox/b.md']).titles()).toEqual([HEADING, IMPORT]);
	});

	it('words the heading and the item in the language of the project the notes land in, whatever project the entry is in', () => {
		const { over } = pluginWith({
			paths: [...PATHS, 'Other/note.md'],
			// The entry belongs to a Chinese project; the notes land in the English one.
			localeOf: (path) => (path.startsWith('Other/') ? 'zh-CN' : 'en'),
		});
		expect(over('Other/note.md').titles()).toEqual([HEADING, IMPORT]);
	});

	it('joins the project section over a project note without a second heading', () => {
		const { over, addProjectMenuSection } = pluginWith({ paths: PATHS });
		const menu = over('Novel/80_Material/Idea.md');
		expect(addProjectMenuSection).toHaveBeenCalledTimes(1);
		expect(menu.titles()).toEqual([IMPORT]);
	});

	it('offers the item on every folder and every note, the stream’s own and the project’s records among them', () => {
		const { over, overAll } = pluginWith({ paths: [...PATHS, 'Inbox/Empty/', 'Inbox/plain.txt'] });
		// What the entry was once hidden on: the current project's own rows.
		// A project's note has the project section around the item; a folder has the heading alone.
		expect(over(PROJECT).titles()).toEqual([IMPORT]);
		expect(over('Novel/50_Manuscript/Draft.md').titles()).toEqual([IMPORT]);
		expect(over('Novel/50_Manuscript').titles()).toEqual([HEADING, IMPORT]);
		expect(over('Novel').titles()).toEqual([HEADING, IMPORT]);
		// And a folder with nothing to bring, which the dialog says.
		expect(over('Inbox/Empty').titles()).toEqual([HEADING, IMPORT]);
		expect(over('Inbox/plain.txt').titles()).toEqual([HEADING, IMPORT]);
		expect(overAll(['Inbox/pic.png', 'Novel/50_Manuscript/Draft.md']).titles()).toEqual([HEADING, IMPORT]);
	});

	it('stays away from other menus and from a file that is no note', () => {
		const { over, overAll } = pluginWith({ paths: PATHS });
		expect(over('Inbox', 'tab-header').titles()).toEqual([]);
		expect(over('Inbox/pic.png').titles()).toEqual([]);
		expect(overAll(['Inbox/pic.png']).titles()).toEqual([]);
		// Several entries picked in another view's menu are that view's.
		expect(overAll(['Inbox/a.md', 'Inbox/b.md'], 'tab-header').titles()).toEqual([]);
	});

	it('offers the item over a folder in a note’s breadcrumb, under the name Obsidian 1.16 gave that menu', () => {
		const { over } = pluginWith({ paths: PATHS });
		const folder = over('Inbox', BREADCRUMB_MENU_SOURCE);
		expect(folder.titles()).toEqual([HEADING, IMPORT]);
		expect(folder.items[0]?.label).toBe(true);
		// The stream's own folder is offered there too, as in the explorer.
		expect(over('Novel/50_Manuscript', BREADCRUMB_MENU_SOURCE).titles()).toEqual([HEADING, IMPORT]);
	});

	it('carries arrange mode’s move items into a breadcrumb folder’s menu as into the explorer’s, and into no other', () => {
		const { plugin, over } = pluginWith({ paths: PATHS });
		const MOVE = 'move up';
		Object.assign(plugin, {
			explorer: {
				arrangeMenu: () => (menu: Menu) => {
					menu.addItem((item) => item.setTitle(MOVE));
				},
			},
		});
		expect(over('Inbox').titles()).toEqual([HEADING, MOVE, IMPORT]);
		expect(over('Inbox', BREADCRUMB_MENU_SOURCE).titles()).toEqual([HEADING, MOVE, IMPORT]);
		expect(over('Inbox', 'tab-header').titles()).toEqual([]);
	});

	it('stays away while no project is current, and while the current one cannot be written', () => {
		expect(pluginWith({ paths: PATHS, current: null }).over('Inbox').titles()).toEqual([]);
		expect(pluginWith({ paths: PATHS, readOnly: true }).over('Inbox').titles()).toEqual([]);
	});

	it('asks first, saying the project, the stream and what the selection holds, then brings the notes in the explorer’s order and says what landed', async () => {
		const { overAll, manuscript, refreshManuscriptStreams, showError } = pluginWith({ paths: PATHS });
		// Picked out of order, with a picture and a stream note among them.
		overAll(['Novel/50_Manuscript/Draft.md', 'Inbox/Sub/c.md', 'Inbox/pic.png', 'Inbox']).press(IMPORT);
		await settle();
		expect(asked).toHaveLength(1);
		expect(asked[0]?.project).toBe('Novel');
		expect(asked[0]?.notes).toEqual([{ path: 'Novel/50_Manuscript/Draft.md', title: 'Draft' }]);
		expect(asked[0]?.numbering).toBeNull();
		// The stream's own note was picked by name, so it comes too: as itself, and no copy of it.
		expect(told()).toEqual([
			'loose Inbox/Sub/c.md',
			'loose Inbox/a.md',
			'loose Inbox/b.md',
			'stream Novel/50_Manuscript/Draft.md',
		]);
		expect(sourced(manuscript.readImportRun.mock.calls[0]?.[1])).toEqual([
			'copy Inbox/Sub/c.md',
			'copy Inbox/a.md',
			'copy Inbox/b.md',
			'held Novel/50_Manuscript/Draft.md',
		]);
		expect(manuscript.setRunDownAt).toHaveBeenCalledTimes(1);
		const [, items, placement, renames, options] = manuscript.setRunDownAt.mock.calls[0] ?? [];
		expect(named(items)).toEqual(['c', 'a', 'b', 'move Novel/50_Manuscript/Draft.md']);
		expect(placement).toEqual({ atEnd: true });
		// With the switch off no note is renamed, whatever the run's length.
		expect(renames?.(3)).toEqual([]);
		// The words are the plugin's to have written, as an import's are.
		expect(options?.userInput).toBe(false);
		expect(refreshManuscriptStreams).toHaveBeenCalledTimes(1);
		// The note moved is said apart from the notes brought in, and what was left behind is said once.
		expect(notices).toEqual([
			'en:messages.streamMovedOne{"count":1,"project":"Novel","skipped":1}',
			'en:messages.streamImportedSkipped{"count":3,"project":"Novel","skipped":1}',
		]);
		expect(showError).not.toHaveBeenCalled();
	});

	it('says it plainly for one note with nothing skipped', async () => {
		const { over } = pluginWith({ paths: PATHS });
		over('Inbox/a.md').press(IMPORT);
		await settle();
		expect(told()).toEqual(['picked Inbox/a.md']);
		expect(notices).toEqual(['en:messages.streamImportedOne{"count":1,"project":"Novel","skipped":0}']);
	});

	it('sets the notes down at the place the author chose', async () => {
		const { over, manuscript } = pluginWith({ paths: PATHS });
		answer.value = { placement: { after: 'Novel/50_Manuscript/Draft.md' }, records: false, renumber: false };
		over('Inbox/a.md').press(IMPORT);
		await settle();
		expect(manuscript.setRunDownAt.mock.calls[0]?.[2]).toEqual({ after: 'Novel/50_Manuscript/Draft.md' });
		answer.value = { placement: { atStart: true }, records: false, renumber: false };
		over('Inbox/a.md').press(IMPORT);
		await settle();
		expect(manuscript.setRunDownAt.mock.calls[1]?.[2]).toEqual({ atStart: true });
	});

	it('leaves a folder’s records and the stream’s own notes where they are, and brings the records when asked', async () => {
		const stamped = ['Novel/40_Scene/Card.md', 'Other/00_System/051_Template_Draft.md'];
		const paths = [...PATHS, ...stamped, 'Other/50_Manuscript/Two.md'];
		const { overAll, manuscript } = pluginWith({ paths, stamped });
		overAll(['Novel', 'Other']).press(IMPORT);
		await settle();
		expect(told()).toEqual([
			// The metadata note and the card are records; the template is one too, whatever it is stamped.
			`record ${PROJECT}`,
			'record Novel/40_Scene/Card.md',
			'loose Novel/80_Material/Idea.md',
			'record Other/00_System/051_Template_Draft.md',
			// A chapter of another project is prose, and comes.
			'manuscript Other/50_Manuscript/Two.md',
		]);
		expect((asked[0]?.plan as StreamImportPlan).inStream).toBe(1);
		expect(sourced(manuscript.readImportRun.mock.calls[0]?.[1])).toEqual([
			'copy Novel/80_Material/Idea.md',
			'copy Other/50_Manuscript/Two.md',
		]);
		// Three records and the stream's own note stayed behind.
		expect(notices).toEqual(['en:messages.streamImportedSkipped{"count":2,"project":"Novel","skipped":4}']);

		notices.length = 0;
		answer.value = { placement: { atEnd: true }, records: true, renumber: false };
		overAll(['Novel', 'Other']).press(IMPORT);
		await settle();
		expect(sourced(manuscript.readImportRun.mock.calls[1]?.[1])).toEqual([
			`copy ${PROJECT}`,
			'copy Novel/40_Scene/Card.md',
			'copy Novel/80_Material/Idea.md',
			'copy Other/00_System/051_Template_Draft.md',
			'copy Other/50_Manuscript/Two.md',
		]);
		expect(notices).toEqual(['en:messages.streamImportedSkipped{"count":5,"project":"Novel","skipped":1}']);
	});

	it('hands the dialog the rule in force, and numbers the run and the notes after it when asked', async () => {
		const paths = [
			'Inbox/Storm.md',
			'Inbox/Chapter 7 Calm.md',
			'Novel/50_Manuscript/Chapter 1 Dawn.md',
			'Novel/50_Manuscript/Chapter 2 Noon.md',
			'Novel/50_Manuscript/Chapter 3 Dusk.md',
			PROJECT,
		];
		const { over, manuscript } = pluginWith({ paths, numbering: 'english' });
		answer.value = {
			placement: { after: 'Novel/50_Manuscript/Chapter 1 Dawn.md' },
			records: false,
			renumber: true,
		};
		// The first note opens with a heading that is its own name, the second with one of the author's.
		manuscript.readImportRun.mockImplementationOnce(() =>
			Promise.resolve([
				{ draft: { title: 'Chapter 7 Calm', body: '# Chapter 7 Calm\n\nStill water.\n' } },
				{ draft: { title: 'Storm', body: '# A night of rain\n\nWind.\n' } },
			]),
		);
		over('Inbox').press(IMPORT);
		await settle();
		expect(asked[0]?.numbering).not.toBeNull();
		const [, items, , renames] = manuscript.setRunDownAt.mock.calls[0] ?? [];
		// A name with a number of its own has it rewritten; any other takes its number's head.
		// A heading that named the note follows the name, and no other heading is touched.
		expect(items).toEqual([
			{ draft: { title: 'Chapter 2 Calm', body: '# Chapter 2 Calm\n\nStill water.\n' } },
			{ draft: { title: 'Chapter 3 Storm', body: '# A night of rain\n\nWind.\n' } },
		]);
		expect(renames?.(2)).toEqual([
			{ path: 'Novel/50_Manuscript/Chapter 2 Noon.md', title: 'Chapter 4 Noon' },
			{ path: 'Novel/50_Manuscript/Chapter 3 Dusk.md', title: 'Chapter 5 Dusk' },
		]);
		// A run that stopped after one note leaves the notes after it one further on, not two.
		expect(renames?.(1)).toEqual([
			{ path: 'Novel/50_Manuscript/Chapter 2 Noon.md', title: 'Chapter 3 Noon' },
			{ path: 'Novel/50_Manuscript/Chapter 3 Dusk.md', title: 'Chapter 4 Dusk' },
		]);
		expect(notices).toEqual([
			'en:messages.streamImported{"count":2,"project":"Novel","skipped":0}',
			'en:messages.segmentsRenumbered{"count":2}',
		]);
	});

	it('keeps every name as it is when the author leaves the numbers alone, and when the count is broken', async () => {
		const paths = [
			'Inbox/Storm.md',
			'Novel/50_Manuscript/Chapter 1 Dawn.md',
			'Novel/50_Manuscript/Chapter 2 Noon.md',
			PROJECT,
		];
		const kept = pluginWith({ paths, numbering: 'english' });
		kept.over('Inbox').press(IMPORT);
		await settle();
		expect(named(kept.manuscript.setRunDownAt.mock.calls[0]?.[1])).toEqual(['Storm']);
		expect(kept.manuscript.setRunDownAt.mock.calls[0]?.[3](1)).toEqual([]);

		// A count that skips a number has no place to take a run in, so nothing is numbered even when asked.
		const broken = pluginWith({
			paths: [...paths, 'Novel/50_Manuscript/Chapter 5 Night.md'],
			numbering: 'english',
		});
		answer.value = { placement: { atEnd: true }, records: false, renumber: true };
		broken.over('Inbox').press(IMPORT);
		await settle();
		expect(named(broken.manuscript.setRunDownAt.mock.calls[0]?.[1])).toEqual(['Storm']);
		expect(broken.manuscript.setRunDownAt.mock.calls[0]?.[3](1)).toEqual([]);
	});

	it('says a renumbering it cannot finish in the plugin’s own words', async () => {
		const { over, manuscript, showError } = pluginWith({ paths: PATHS });
		manuscript.setRunDownAt.mockImplementationOnce(() =>
			Promise.reject(new PathConflictError('Novel/50_Manuscript/Chapter 2.md')),
		);
		over('Inbox').press(IMPORT);
		await settle();
		expect((showError.mock.calls[0]?.[0] as Error).message).toBe(
			'en:errors.renumberConflict{"path":"Novel/50_Manuscript/Chapter 2.md"}',
		);
	});

	it('draws the plan up when the item is chosen, from the vault as it stands then', async () => {
		const { over, files, manuscript } = pluginWith({ paths: PATHS });
		const menu = over('Inbox');
		// A note that arrived after the menu opened goes with the rest.
		files.file('Inbox/late.md');
		menu.press(IMPORT);
		await settle();
		expect(sourced(manuscript.readImportRun.mock.calls[0]?.[1])).toEqual([
			'copy Inbox/Sub/c.md',
			'copy Inbox/a.md',
			'copy Inbox/b.md',
			'copy Inbox/late.md',
		]);
	});

	it('counts a note gone before the import among the skipped', async () => {
		const { over, manuscript } = pluginWith({ paths: PATHS });
		// The first of the three notes planned has gone by the time the import runs.
		manuscript.readImportRun.mockImplementationOnce((_project, sources) =>
			Promise.resolve(sources.slice(1).map((source): Item => ({ draft: draftOf('copy' in source ? source.copy : source.held) }))),
		);
		over('Inbox').press(IMPORT);
		await settle();
		expect(manuscript.setRunDownAt.mock.calls[0]?.[1]).toHaveLength(2);
		expect(notices).toEqual(['en:messages.streamImportedSkipped{"count":2,"project":"Novel","skipped":2}']);
	});

	it('says nothing landed when every note chosen had gone', async () => {
		const { over, manuscript, refreshManuscriptStreams } = pluginWith({ paths: PATHS });
		manuscript.readImportRun.mockImplementationOnce(() => Promise.resolve([]));
		over('Inbox').press(IMPORT);
		await settle();
		expect(refreshManuscriptStreams).toHaveBeenCalledTimes(1);
		expect(notices).toEqual(['en:messages.streamImportedNone{"project":"Novel"}']);
	});

	it('tells the streams and says what landed when the import stops partway', async () => {
		const { over, manuscript, refreshManuscriptStreams, showError } = pluginWith({ paths: PATHS });
		// The first note lands, then the disk refuses the second.
		manuscript.setRunDownAt.mockImplementationOnce((_project, items, _placement, _renames, options) => {
			for (const item of items.slice(0, 1)) options.onLanded?.(landingOf(item));
			return Promise.reject(new Error('disk full'));
		});
		over('Inbox').press(IMPORT);
		await settle();
		expect(refreshManuscriptStreams).toHaveBeenCalledTimes(1);
		expect(notices).toEqual(['en:messages.streamImportStoppedOne{"count":1,"project":"Novel"}']);
		expect(showError).toHaveBeenCalledTimes(1);
		expect((showError.mock.calls[0]?.[0] as Error).message).toBe('disk full');
	});

	it('says nothing of what landed when the import stops before its first note', async () => {
		const { over, manuscript, refreshManuscriptStreams, showError } = pluginWith({ paths: PATHS });
		manuscript.setRunDownAt.mockImplementationOnce(() => Promise.reject(new Error('locked')));
		over('Inbox').press(IMPORT);
		await settle();
		expect(refreshManuscriptStreams).toHaveBeenCalledTimes(1);
		expect(notices).toEqual([]);
		expect(showError).toHaveBeenCalledTimes(1);
	});

	it('runs the import while its dialog stands over the stream, so nothing else is begun under it', async () => {
		const { over, manuscript, refreshManuscriptStreams, showError } = pluginWith({ paths: PATHS });
		// Whether the dialog stood when each step of the run was taken.
		const during: Record<string, boolean> = {};
		const read = manuscript.readImportRun.getMockImplementation();
		manuscript.readImportRun.mockImplementationOnce((project, sources) => {
			during.read = dialog.up;
			if (read === undefined) throw new Error('The fake reads no run.');
			return read(project, sources);
		});
		const setDown = settingDown();
		manuscript.setRunDownAt.mockImplementationOnce((project, items, placement, renames, options) => {
			during.setDown = dialog.up;
			return setDown(project, items, placement, renames, options);
		});
		refreshManuscriptStreams.mockImplementationOnce(() => {
			during.streamsTold = dialog.up;
			return Promise.resolve();
		});
		over('Inbox').press(IMPORT);
		await settle();
		// Reading, renaming, placing and the telling of the streams are all
		// the dialog's own work: it closes once, after the last of them.
		expect(during).toEqual({ read: true, setDown: true, streamsTold: true });
		expect(dialog).toEqual({ up: false, closed: 1 });
		// Three notes came, and the picture in the folder was left behind.
		expect(notices).toEqual(['en:messages.streamImportedSkipped{"count":3,"project":"Novel","skipped":1}']);
		expect(showError).not.toHaveBeenCalled();
	});

	it('closes the dialog on a run that stops, and shows the stop once it has', async () => {
		const { over, manuscript, showError } = pluginWith({ paths: PATHS });
		manuscript.setRunDownAt.mockImplementationOnce(() => Promise.reject(new Error('locked')));
		// The stop reaches the author as it did, with the dialog gone by then.
		showError.mockImplementationOnce(() => {
			expect(dialog).toEqual({ up: false, closed: 1 });
		});
		over('Inbox').press(IMPORT);
		await settle();
		expect(showError).toHaveBeenCalledTimes(1);
		expect((showError.mock.calls[0]?.[0] as Error).message).toBe('locked');
	});

	it('writes nothing when the author closes the dialog', async () => {
		answer.value = null;
		const { over, manuscript, refreshManuscriptStreams } = pluginWith({ paths: PATHS });
		over('Inbox').press(IMPORT);
		await settle();
		expect(asked).toHaveLength(1);
		expect(manuscript.readImportRun).not.toHaveBeenCalled();
		expect(manuscript.setRunDownAt).not.toHaveBeenCalled();
		expect(refreshManuscriptStreams).not.toHaveBeenCalled();
		expect(notices).toEqual([]);
	});

	describe('a note lying in the stream’s folder', () => {
		const DAWN = 'Novel/50_Manuscript/Chapter 1 Dawn.md';
		const NOON = 'Novel/50_Manuscript/Chapter 2 Noon.md';
		const DUSK = 'Novel/50_Manuscript/Chapter 3 Dusk.md';
		const STORM = 'Novel/50_Manuscript/Storm.md';
		const CHAPTERS = [DAWN, NOON, DUSK, 'Inbox/a.md', 'Inbox/pic.png', PROJECT];

		it('words the item as a move over the stream’s own notes alone, going by the stamp the index holds', () => {
			const { over, overAll } = pluginWith({ paths: CHAPTERS, chapters: [DAWN, NOON, DUSK] });
			const menu = over(DUSK);
			expect(menu.titles()).toEqual([MOVE]);
			expect(menu.items[0]?.icon).toBe('corner-down-right');
			expect(overAll([DAWN, DUSK]).titles()).toEqual([HEADING, MOVE]);
			// Anything else among them is brought in, and the item says so.
			expect(overAll([DUSK, 'Inbox/a.md']).titles()).toEqual([HEADING, IMPORT]);
			expect(over('Novel/50_Manuscript').titles()).toEqual([HEADING, IMPORT]);
			// A note in the folder that the index does not show as a chapter is no note of the stream yet.
			expect(pluginWith({ paths: CHAPTERS, chapters: [DAWN] }).over(DUSK).titles()).toEqual([IMPORT]);
		});

		it('moves the stream’s own note to the place instead of copying it, and says it moved', async () => {
			const { over, manuscript, refreshManuscriptStreams } = pluginWith({ paths: CHAPTERS, chapters: [DAWN, NOON, DUSK] });
			answer.value = { placement: { after: DAWN }, records: false, renumber: false };
			over(DUSK).press(MOVE);
			await settle();
			expect(told()).toEqual([`stream ${DUSK}`]);
			expect(sourced(manuscript.readImportRun.mock.calls[0]?.[1])).toEqual([`held ${DUSK}`]);
			const [, items, placement, renames] = manuscript.setRunDownAt.mock.calls[0] ?? [];
			expect(named(items)).toEqual([`move ${DUSK}`]);
			expect(placement).toEqual({ after: DAWN });
			expect(renames?.(0)).toEqual([]);
			expect(refreshManuscriptStreams).toHaveBeenCalledTimes(1);
			expect(notices).toEqual(['en:messages.streamMovedOne{"count":1,"project":"Novel","skipped":0}']);
		});

		it('says what a move left behind where nothing was brought in', async () => {
			const { overAll } = pluginWith({ paths: CHAPTERS, chapters: [DAWN, NOON, DUSK] });
			overAll([DAWN, DUSK, 'Inbox/pic.png']).press(IMPORT);
			await settle();
			expect(notices).toEqual(['en:messages.streamMovedSkipped{"count":2,"project":"Novel","skipped":1}']);
		});

		it('gives a moved note the number of its new place and its neighbours theirs, when asked', async () => {
			const { over, manuscript } = pluginWith({
				paths: CHAPTERS,
				chapters: [DAWN, NOON, DUSK],
				numbering: 'english',
			});
			answer.value = { placement: { after: DAWN }, records: false, renumber: true };
			over(DUSK).press(MOVE);
			await settle();
			const [, items, , renames] = manuscript.setRunDownAt.mock.calls[0] ?? [];
			// The note is the service's to rename, like its neighbour: it is handed over as it is.
			expect(named(items)).toEqual([`move ${DUSK}`]);
			// The third chapter goes second, so the old second is the third: the neighbours first, then the note moved.
			expect(renames?.(0)).toEqual([
				{ path: NOON, title: 'Chapter 3 Noon' },
				{ path: DUSK, title: 'Chapter 2 Dusk' },
			]);
			expect(notices).toEqual([
				'en:messages.streamMovedOne{"count":1,"project":"Novel","skipped":0}',
				'en:messages.segmentsRenumbered{"count":1}',
			]);
		});

		it('takes in a note the stream does not list as itself, under its number where the count takes it in', async () => {
			const paths = [...CHAPTERS, STORM];
			const plain = pluginWith({ paths, unlisted: [STORM] });
			plain.over(STORM).press(IMPORT);
			await settle();
			expect(told()).toEqual([`unlisted ${STORM}`]);
			expect(sourced(plain.manuscript.readImportRun.mock.calls[0]?.[1])).toEqual([`held ${STORM}`]);
			expect(named(plain.manuscript.setRunDownAt.mock.calls[0]?.[1])).toEqual([`join ${STORM} as Storm`]);
			// It was brought into the stream, and is said with the notes that are.
			expect(notices).toEqual(['en:messages.streamImportedOne{"count":1,"project":"Novel","skipped":0}']);

			notices.length = 0;
			const numbered = pluginWith({ paths, unlisted: [STORM], numbering: 'english' });
			answer.value = { placement: { after: DAWN }, records: false, renumber: true };
			numbered.over(STORM).press(IMPORT);
			await settle();
			const [, items, , renames] = numbered.manuscript.setRunDownAt.mock.calls[0] ?? [];
			expect(named(items)).toEqual([`join ${STORM} as Chapter 2 Storm`]);
			expect(renames?.(1)).toEqual([
				{ path: NOON, title: 'Chapter 3 Noon' },
				{ path: DUSK, title: 'Chapter 4 Dusk' },
			]);
			// Had it not landed, the notes after it would stay as they are.
			expect(renames?.(0)).toEqual([]);
		});

		it('numbers a run of a moved note and a new one together, and where a stop partway leaves the count', async () => {
			const { overAll, manuscript } = pluginWith({
				paths: CHAPTERS,
				chapters: [DAWN, NOON, DUSK],
				numbering: 'english',
			});
			answer.value = { placement: { after: DAWN }, records: false, renumber: true };
			overAll(['Inbox/a.md', DUSK]).press(IMPORT);
			await settle();
			const [, items, , renames] = manuscript.setRunDownAt.mock.calls[0] ?? [];
			// In the explorer's order the new note comes first: it is the second chapter, and the moved one the third.
			expect(named(items)).toEqual(['Chapter 2 a', `move ${DUSK}`]);
			expect(renames?.(1)).toEqual([{ path: NOON, title: 'Chapter 4 Noon' }]);
			// With the new note not landed the moved one is the second, and its neighbour the third.
			expect(renames?.(0)).toEqual([
				{ path: NOON, title: 'Chapter 3 Noon' },
				{ path: DUSK, title: 'Chapter 2 Dusk' },
			]);
		});

		it('says what moved and what was brought in when the import stops partway', async () => {
			const { overAll, manuscript, showError } = pluginWith({ paths: CHAPTERS, chapters: [DAWN, NOON, DUSK] });
			// The stream's own note takes its place and the first new note lands, then the disk refuses.
			manuscript.setRunDownAt.mockImplementationOnce((_project, items, _placement, _renames, options) => {
				for (const item of items) options.onLanded?.(landingOf(item));
				return Promise.reject(new Error('disk full'));
			});
			overAll(['Inbox/a.md', DUSK]).press(IMPORT);
			await settle();
			expect(notices).toEqual([
				'en:messages.streamMovedOne{"count":1,"project":"Novel"}',
				'en:messages.streamImportStoppedOne{"count":1,"project":"Novel"}',
			]);
			expect((showError.mock.calls[0]?.[0] as Error).message).toBe('disk full');
		});
	});
});
