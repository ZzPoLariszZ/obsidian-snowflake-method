import { describe, expect, it, vi } from 'vitest';

/** The icons the plugin registered as its own, by id, in order. */
const own = vi.hoisted(() => ({ icons: [] as string[] }));

// The real plugin registers its commands and its own icons; nothing of
// Obsidian's is reached beyond what the module needs to load.
vi.mock('obsidian', async (importOriginal) => {
	const runtime = await importOriginal<typeof import('../helpers/obsidian-runtime')>();
	return {
		...runtime,
		addIcon: (id: string): void => {
			own.icons.push(id);
		},
		Plugin: class {},
		ItemView: class {},
		MarkdownView: class {},
		FuzzySuggestModal: class extends runtime.Modal {},
		SuggestModal: class extends runtime.Modal {},
	};
});

import SnowflakeMethodPlugin from '../../src/main';

interface Registered {
	id: string;
	name: string;
	icon?: string;
}

function registeredCommands(): Map<string, Registered> {
	const commands = new Map<string, Registered>();
	const plugin = Object.create(SnowflakeMethodPlugin.prototype) as {
		registerCommands(): void;
	};
	Object.assign(plugin, {
		globalT: (key: string) => key,
		addCommand: (command: Registered) => {
			commands.set(command.id, command);
		},
	});
	plugin.registerCommands();
	return commands;
}

/** The icons of its own that the plugin registers at load, with nothing else of it started. */
function registeredIcons(): string[] {
	own.icons.length = 0;
	const plugin = Object.create(SnowflakeMethodPlugin.prototype) as {
		registerIcons(): void;
	};
	plugin.registerIcons();
	return [...own.icons];
}

/**
 * A phone's navigation bar and its editing toolbar draw a command by the
 * icon alone, and the app puts a question mark on one that has none. Under
 * the native interface a phone has no ribbon, so a command on that bar is
 * the quick way to the dashboard.
 */
describe("the commands' icons", () => {
	it('leaves no command without an icon', () => {
		const commands = registeredCommands();
		const bare = [...commands.values()]
			.filter((command) => typeof command.icon !== 'string' || command.icon === '')
			.map((command) => command.id);
		expect(bare).toEqual([]);
	});

	it("gives a ribbon action's command the ribbon's own icon", () => {
		const commands = registeredCommands();
		expect(commands.get('open-dashboard')?.icon).toBe('snowflake');
		expect(commands.get('open-manuscript-stream')?.icon).toBe('scroll-text');
		expect(commands.get('open-story-structure')?.icon).toBe('orbit');
		expect(commands.get('new-sticky-note')?.icon).toBe('sticker');
		expect(commands.get('start-screen-recording')?.icon).toBe('video');
	});

	it('tells apart the commands one loop registers', () => {
		const commands = registeredCommands();
		expect(commands.get('start-writing-session-stopwatch')?.icon).toBe('clock');
		expect(commands.get('start-writing-session-countdown')?.icon).toBe('timer');
		expect(commands.get('start-writing-session-pomodoro')?.icon).toBe('snowflake-method-pomodoro');
		expect(commands.get('add-category')?.icon).toBe('tags');
		expect(commands.get('add-world-status')?.icon).toBe('activity');
		expect(commands.get('add-relationship')?.icon).toBe('heart-handshake');
		expect(commands.get('set-focus-mode-off')?.icon).toBe('scan');
		expect(commands.get('set-focus-mode-on')?.icon).toBe('focus');
	});

	it("borrows the explorer's own icons for its four buttons", () => {
		const commands = registeredCommands();
		expect(commands.get('toggle-explorer-tidy')?.icon).toBe('wand-sparkles');
		expect(commands.get('toggle-explorer-arrange')?.icon).toBe('arrow-down-up');
		expect(commands.get('toggle-explorer-counts')?.icon).toBe('binary');
		expect(commands.get('toggle-explorer-immersive')?.icon).toBe('snowflake-method-immersive');
	});

	it("registers at load every icon of the plugin's own that a command wears", () => {
		// Nothing of the plugin is started here, the explorer's tools least of
		// all. The immersive icon was once theirs to register: they start
		// after the layout and not at all while their scope is off, and its
		// command stood on a phone's bar as a blank button.
		const registered = registeredIcons();
		const worn = [...registeredCommands().values()]
			.map((command) => command.icon ?? '')
			.filter((icon) => icon.startsWith('snowflake-method-'));
		expect([...new Set(worn)].sort()).toEqual(['snowflake-method-immersive', 'snowflake-method-pomodoro']);
		for (const icon of worn) expect(registered).toContain(icon);
	});
});
