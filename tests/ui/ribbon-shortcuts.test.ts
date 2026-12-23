import { afterEach, describe, expect, it, vi } from 'vitest';

/** The notices the plugin showed, in order. */
const shown = vi.hoisted(() => ({ notices: [] as string[] }));

// The real plugin lists its ribbon actions and registers its commands;
// nothing of Obsidian's is reached beyond what the module needs to load.
vi.mock('obsidian', async (importOriginal) => {
	const runtime = await importOriginal<typeof import('../helpers/obsidian-runtime')>();
	return {
		...runtime,
		Plugin: class {},
		ItemView: class {},
		MarkdownView: class {},
		FuzzySuggestModal: class extends runtime.Modal {},
		SuggestModal: class extends runtime.Modal {},
		Notice: class {
			constructor(message: string) {
				shown.notices.push(message);
			}
		},
	};
});

import { Platform } from 'obsidian';

import SnowflakeMethodPlugin from '../../src/main';
import type { ExplorerShortcuts } from '../../src/ui/file-explorer';

/** Obsidian's own four, which the vault answers while the author has set no bar. */
const OWN = ['app:show-tab-switcher', 'switcher:open', 'app:go-back', 'app:go-forward'];
const DASHBOARD = 'snowflake-method:open-dashboard';
const STREAM = 'snowflake-method:open-manuscript-stream';
const STICKY = 'snowflake-method:new-sticky-note';
/** A phone as Obsidian 1.16 draws it by default: no ribbon, and no button that opens one. */
const NATIVE_PHONE = ['is-mobile', 'is-phone', 'has-native-chrome'];

interface RibbonAction {
	icon: string;
	key: string;
	command: string;
	onPhone: boolean;
	run(): void;
}

interface Subject {
	ribbonActions(): RibbonAction[];
	explorerShortcuts(): ExplorerShortcuts;
	registerCommands(): void;
}

interface Options {
	body: readonly string[];
	/** What the vault holds as the bar; undefined is a build that keeps none. */
	bar?: unknown;
	/** False for a build without the two methods that reach a vault setting. */
	config?: boolean;
}

function plugin(options: Options) {
	const classes = new Set(options.body);
	const held = { bar: options.bar };
	const writes: [string, unknown][] = [];
	const collapsed: string[] = [];
	const ran: string[] = [];
	const commands = new Map<string, { id: string; name: string; icon?: string }>();
	const subject = Object.create(SnowflakeMethodPlugin.prototype) as Subject;
	Object.assign(subject, {
		globalT: (key: string) => key,
		manifest: { id: 'snowflake-method' },
		addCommand: (command: { id: string; name: string; icon?: string }) => {
			commands.set(command.id, command);
		},
		openDashboard: async () => {
			ran.push('dashboard');
		},
		openCurrentManuscript: async () => {
			ran.push('stream');
		},
		openStoryStructure: async () => {
			ran.push('workspace');
		},
		createStickyNoteAndFloat: async () => {
			ran.push('sticky');
		},
		app: {
			workspace: {
				containerEl: { doc: { body: { classList: { contains: (name: string) => classes.has(name) } } } },
				leftSplit: { collapse: () => collapsed.push('left') },
				rightSplit: { collapse: () => collapsed.push('right') },
			},
			vault:
				options.config === false
					? {}
					: {
							getConfig: (key: string): unknown => (key === 'mobileNavbarCommands' ? held.bar : undefined),
							setConfig: (key: string, value: unknown): void => {
								held.bar = value;
								writes.push([key, value]);
							},
						},
		},
	});
	return { subject, held, writes, collapsed, ran, commands };
}

afterEach(() => {
	Platform.isMobile = false;
	delete (Platform as { isFoldable?: boolean }).isFoldable;
	shown.notices.length = 0;
});

describe("the ribbon's actions", () => {
	it('keeps the four in their order, each beside the command that does the same', () => {
		const { subject, commands } = plugin({ body: [] });
		subject.registerCommands();
		const actions = subject.ribbonActions();
		expect(actions.map((action) => [action.icon, action.key, action.command, action.onPhone])).toEqual([
			['snowflake', 'commands.openDashboard', 'open-dashboard', true],
			['scroll-text', 'commands.openManuscriptStream', 'open-manuscript-stream', true],
			['orbit', 'commands.openStoryStructure', 'open-story-structure', false],
			['sticker', 'commands.newStickyNote', 'new-sticky-note', true],
		]);
		// On a phone's bar the command is drawn in place of the ribbon action:
		// the same icon, under the same words.
		for (const action of actions) {
			expect(commands.get(action.command)?.icon).toBe(action.icon);
			expect(commands.get(action.command)?.name).toBe(action.key);
		}
	});

	it('runs what the ribbon ran', () => {
		const { subject, ran } = plugin({ body: [] });
		for (const action of subject.ribbonActions()) action.run();
		expect(ran).toEqual(['dashboard', 'stream', 'workspace', 'sticky']);
	});
});

describe('the shortcuts a phone is offered', () => {
	it('lists the actions a phone keeps, under the ribbon’s icons and words', () => {
		const { subject, ran } = plugin({ body: NATIVE_PHONE, bar: OWN });
		const { actions } = subject.explorerShortcuts();
		expect(actions.map((action) => [action.icon, action.title])).toEqual([
			['snowflake', 'commands.openDashboard'],
			['scroll-text', 'commands.openManuscriptStream'],
			['sticker', 'commands.newStickyNote'],
		]);
		for (const action of actions) action.run();
		expect(ran).toEqual(['dashboard', 'stream', 'sticky']);
	});

	it('keeps the workspace on a screen that is not a phone’s', () => {
		const { subject } = plugin({ body: ['is-mobile', 'is-tablet'], bar: OWN });
		expect(subject.explorerShortcuts().actions.map((action) => action.title)).toEqual([
			'commands.openDashboard',
			'commands.openManuscriptStream',
			'commands.openStoryStructure',
			'commands.newStickyNote',
		]);
	});

	it('puts them at the end of the bar at the author’s word, and shows the bar', () => {
		Platform.isMobile = true;
		const { subject, writes, collapsed } = plugin({ body: NATIVE_PHONE, bar: OWN });
		const { addToBar } = subject.explorerShortcuts();
		// Nothing is written by the menu opening.
		expect(writes).toEqual([]);
		expect(addToBar).not.toBeNull();
		addToBar?.();
		expect(writes).toEqual([['mobileNavbarCommands', [...OWN, DASHBOARD, STREAM, STICKY]]]);
		// The drawer stands over the bar: it is put away so the bar is seen.
		expect(collapsed).toEqual(['left', 'right']);
		expect(shown.notices).toEqual(['explorer.shortcutsAdded']);
		// The bar holds them all now, so the next press offers nothing.
		expect(subject.explorerShortcuts().addToBar).toBeNull();
	});

	it('adds only what the author’s own bar lacks and moves nothing on it', () => {
		const { subject, writes } = plugin({ body: NATIVE_PHONE, bar: [STREAM, 'app:show-tab-switcher'] });
		subject.explorerShortcuts().addToBar?.();
		expect(writes).toEqual([['mobileNavbarCommands', [STREAM, 'app:show-tab-switcher', DASHBOARD, STICKY]]]);
	});

	it('says nothing when a second press finds the bar already holding them', () => {
		const { subject, held, writes } = plugin({ body: NATIVE_PHONE, bar: OWN });
		const { addToBar } = subject.explorerShortcuts();
		// The author added them on Obsidian's own page while the menu stood open.
		held.bar = [...OWN, DASHBOARD, STREAM, STICKY];
		addToBar?.();
		expect(writes).toEqual([]);
		expect(shown.notices).toEqual([]);
	});

	it('offers the bar only where it is the author’s to set', () => {
		// The phone's own bar still opens the ribbon: nothing is missing.
		expect(plugin({ body: ['is-mobile', 'is-phone'], bar: OWN }).subject.explorerShortcuts().addToBar).toBeNull();
		// A tablet draws its ribbon.
		expect(
			plugin({ body: ['is-mobile', 'is-tablet', 'has-native-chrome'], bar: OWN }).subject.explorerShortcuts().addToBar,
		).toBeNull();
		// Obsidian before 1.16 keeps no such setting.
		expect(plugin({ body: NATIVE_PHONE, bar: undefined }).subject.explorerShortcuts().addToBar).toBeNull();
		// A later build may drop the methods that reach it.
		expect(plugin({ body: NATIVE_PHONE, bar: OWN, config: false }).subject.explorerShortcuts().addToBar).toBeNull();
		// A folding phone draws its bar from a fixed list.
		(Platform as { isFoldable?: boolean }).isFoldable = true;
		expect(plugin({ body: NATIVE_PHONE, bar: OWN }).subject.explorerShortcuts().addToBar).toBeNull();
	});
});
