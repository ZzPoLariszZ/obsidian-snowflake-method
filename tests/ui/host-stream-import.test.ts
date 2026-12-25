import { afterEach, describe, expect, it, vi } from 'vitest';

// The real plugin builds the explorer's menu and runs the import; the
// dialog, the notices and the services are stood in for.
/** What the author settles on in the dialog, or null when they close it. */
type Answer = {
	placement: { after: string } | { atStart: true } | { atEnd: true };
	records: boolean;
	renumber: boolean;
} | null;

const { notices, asked, answer } = vi.hoisted(() => {
	const answer: { value: Answer } = {
		value: { placement: { atEnd: true }, records: false, renumber: false },
	};
	return {
		notices: [] as string[],
		asked: [] as { project: string; notes: { path: string; title: string }[]; plan: unknown; numbering: unknown }[],
		answer,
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
		promptForStreamImport: (_app: unknown, _t: unknown, prompt: (typeof asked)[number]) => {
			asked.push(prompt);
			return Promise.resolve(answer.value);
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
const HEADING = 'en:plugin.name';

interface Draft {
	title: string;
	body: string;
}
type Renames = (count: number) => readonly { path: string; title: string }[];
type InsertAt = (
	project: unknown,
	drafts: readonly Draft[],
	placement: unknown,
	renames: Renames,
	options: { userInput: boolean; onCreated?: (path: string) => void },
) => Promise<{ paths: string[]; renumbered: { renamed: { from: string; to: string }[]; skipped: string[] } }>;

/** A source as the service would bring it: named after its file, its words standing in. */
const draftOf = (source: string): Draft => ({
	title: source.slice(source.lastIndexOf('/') + 1).replace(/\.(md|txt)$/iu, ''),
	body: `words of ${source}`,
});

/** Where the fake import lands each note: under its name in the manuscript folder. */
const landing = (drafts: readonly Draft[]): string[] =>
	drafts.map((draft) => `Novel/50_Manuscript/${draft.title}.md`);

/** An import that lands the notes given, telling `onCreated` of each and renaming what it was asked to. */
const inserting =
	(lands: (drafts: readonly Draft[]) => string[] = landing): InsertAt =>
	(_project, drafts, _placement, renames, options) => {
		const paths = lands(drafts);
		for (const path of paths) options.onCreated?.(path);
		return Promise.resolve({
			paths,
			renumbered: {
				renamed: renames(drafts.length).map(({ path, title }) => ({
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
	const manuscript = {
		inManuscriptFolderOf: () => (path: string) => path.startsWith('Novel/50_Manuscript/'),
		// The stream as it reads: the notes under its folder, by name.
		listSegmentsFromFiles: vi.fn(() =>
			Promise.resolve(
				options.paths
					.filter((path) => path.startsWith('Novel/50_Manuscript/') && path.endsWith('.md'))
					.sort()
					.map((path) => ({ path, title: draftOf(path).title })),
			),
		),
		readImportDrafts: vi.fn((sources: readonly string[]) => Promise.resolve(sources.map(draftOf))),
		insertSegmentsAt: vi.fn(inserting()),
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
				getFileCache: (file: TAbstractFile) =>
					stamped.has(file.path) ? { frontmatter: { 'snowflake-project-id': 'novel' } } : null,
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

	it('asks first, saying the project, the stream and what the selection holds, then copies the notes in the explorer’s order and says what landed', async () => {
		const { overAll, manuscript, refreshManuscriptStreams, showError } = pluginWith({ paths: PATHS });
		// Picked out of order, with a picture and a stream note among them.
		overAll(['Novel/50_Manuscript/Draft.md', 'Inbox/Sub/c.md', 'Inbox/pic.png', 'Inbox']).press(IMPORT);
		await settle();
		expect(asked).toHaveLength(1);
		expect(asked[0]?.project).toBe('Novel');
		expect(asked[0]?.notes).toEqual([{ path: 'Novel/50_Manuscript/Draft.md', title: 'Draft' }]);
		expect(asked[0]?.numbering).toBeNull();
		// The stream's own note was picked by name, so it comes too, as a copy.
		expect(told()).toEqual([
			'loose Inbox/Sub/c.md',
			'loose Inbox/a.md',
			'loose Inbox/b.md',
			'picked Novel/50_Manuscript/Draft.md',
		]);
		expect(manuscript.readImportDrafts.mock.calls[0]?.[0]).toEqual([
			'Inbox/Sub/c.md',
			'Inbox/a.md',
			'Inbox/b.md',
			'Novel/50_Manuscript/Draft.md',
		]);
		expect(manuscript.insertSegmentsAt).toHaveBeenCalledTimes(1);
		const [, drafts, placement, renames, options] = manuscript.insertSegmentsAt.mock.calls[0] ?? [];
		expect(drafts?.map((draft) => draft.title)).toEqual(['c', 'a', 'b', 'Draft']);
		expect(placement).toEqual({ atEnd: true });
		// With the switch off no note after the run is renamed, whatever its length.
		expect(renames?.(4)).toEqual([]);
		// The words are the plugin's to have written, as an import's are.
		expect(options?.userInput).toBe(false);
		expect(refreshManuscriptStreams).toHaveBeenCalledTimes(1);
		expect(notices).toEqual(['en:messages.streamImportedSkipped{"count":4,"project":"Novel","skipped":1}']);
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
		expect(manuscript.insertSegmentsAt.mock.calls[0]?.[2]).toEqual({ after: 'Novel/50_Manuscript/Draft.md' });
		answer.value = { placement: { atStart: true }, records: false, renumber: false };
		over('Inbox/a.md').press(IMPORT);
		await settle();
		expect(manuscript.insertSegmentsAt.mock.calls[1]?.[2]).toEqual({ atStart: true });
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
		expect(manuscript.readImportDrafts.mock.calls[0]?.[0]).toEqual([
			'Novel/80_Material/Idea.md',
			'Other/50_Manuscript/Two.md',
		]);
		// Three records and the stream's own note stayed behind.
		expect(notices).toEqual(['en:messages.streamImportedSkipped{"count":2,"project":"Novel","skipped":4}']);

		notices.length = 0;
		answer.value = { placement: { atEnd: true }, records: true, renumber: false };
		overAll(['Novel', 'Other']).press(IMPORT);
		await settle();
		expect(manuscript.readImportDrafts.mock.calls[1]?.[0]).toEqual([
			PROJECT,
			'Novel/40_Scene/Card.md',
			'Novel/80_Material/Idea.md',
			'Other/00_System/051_Template_Draft.md',
			'Other/50_Manuscript/Two.md',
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
		manuscript.readImportDrafts.mockImplementationOnce(() =>
			Promise.resolve([
				{ title: 'Chapter 7 Calm', body: '# Chapter 7 Calm\n\nStill water.\n' },
				{ title: 'Storm', body: '# A night of rain\n\nWind.\n' },
			]),
		);
		over('Inbox').press(IMPORT);
		await settle();
		expect(asked[0]?.numbering).not.toBeNull();
		const [, drafts, , renames] = manuscript.insertSegmentsAt.mock.calls[0] ?? [];
		// A name with a number of its own has it rewritten; any other takes its number's head.
		// A heading that named the note follows the name, and no other heading is touched.
		expect(drafts).toEqual([
			{ title: 'Chapter 2 Calm', body: '# Chapter 2 Calm\n\nStill water.\n' },
			{ title: 'Chapter 3 Storm', body: '# A night of rain\n\nWind.\n' },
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
		expect(kept.manuscript.insertSegmentsAt.mock.calls[0]?.[1].map((draft) => draft.title)).toEqual(['Storm']);
		expect(kept.manuscript.insertSegmentsAt.mock.calls[0]?.[3](1)).toEqual([]);

		// A count that skips a number has no place to take a run in, so nothing is numbered even when asked.
		const broken = pluginWith({
			paths: [...paths, 'Novel/50_Manuscript/Chapter 5 Night.md'],
			numbering: 'english',
		});
		answer.value = { placement: { atEnd: true }, records: false, renumber: true };
		broken.over('Inbox').press(IMPORT);
		await settle();
		expect(broken.manuscript.insertSegmentsAt.mock.calls[0]?.[1].map((draft) => draft.title)).toEqual(['Storm']);
		expect(broken.manuscript.insertSegmentsAt.mock.calls[0]?.[3](1)).toEqual([]);
	});

	it('says a renumbering it cannot finish in the plugin’s own words', async () => {
		const { over, manuscript, showError } = pluginWith({ paths: PATHS });
		manuscript.insertSegmentsAt.mockImplementationOnce(() =>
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
		expect(manuscript.readImportDrafts.mock.calls[0]?.[0]).toEqual([
			'Inbox/Sub/c.md',
			'Inbox/a.md',
			'Inbox/b.md',
			'Inbox/late.md',
		]);
	});

	it('counts a note gone before the import among the skipped', async () => {
		const { over, manuscript } = pluginWith({ paths: PATHS });
		// The first of the three notes planned has gone by the time the import runs.
		manuscript.readImportDrafts.mockImplementationOnce((sources) =>
			Promise.resolve(sources.slice(1).map(draftOf)),
		);
		over('Inbox').press(IMPORT);
		await settle();
		expect(manuscript.insertSegmentsAt.mock.calls[0]?.[1]).toHaveLength(2);
		expect(notices).toEqual(['en:messages.streamImportedSkipped{"count":2,"project":"Novel","skipped":2}']);
	});

	it('says nothing landed when every note chosen had gone', async () => {
		const { over, manuscript, refreshManuscriptStreams } = pluginWith({ paths: PATHS });
		manuscript.readImportDrafts.mockImplementationOnce(() => Promise.resolve([]));
		over('Inbox').press(IMPORT);
		await settle();
		expect(refreshManuscriptStreams).toHaveBeenCalledTimes(1);
		expect(notices).toEqual(['en:messages.streamImportedNone{"project":"Novel"}']);
	});

	it('tells the streams and says what landed when the import stops partway', async () => {
		const { over, manuscript, refreshManuscriptStreams, showError } = pluginWith({ paths: PATHS });
		// The first note lands, then the disk refuses the second.
		manuscript.insertSegmentsAt.mockImplementationOnce((_project, drafts, _placement, _renames, options) => {
			for (const path of landing(drafts.slice(0, 1))) options.onCreated?.(path);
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
		manuscript.insertSegmentsAt.mockImplementationOnce(() => Promise.reject(new Error('locked')));
		over('Inbox').press(IMPORT);
		await settle();
		expect(refreshManuscriptStreams).toHaveBeenCalledTimes(1);
		expect(notices).toEqual([]);
		expect(showError).toHaveBeenCalledTimes(1);
	});

	it('writes nothing when the author closes the dialog', async () => {
		answer.value = null;
		const { over, manuscript, refreshManuscriptStreams } = pluginWith({ paths: PATHS });
		over('Inbox').press(IMPORT);
		await settle();
		expect(asked).toHaveLength(1);
		expect(manuscript.readImportDrafts).not.toHaveBeenCalled();
		expect(manuscript.insertSegmentsAt).not.toHaveBeenCalled();
		expect(refreshManuscriptStreams).not.toHaveBeenCalled();
		expect(notices).toEqual([]);
	});
});
