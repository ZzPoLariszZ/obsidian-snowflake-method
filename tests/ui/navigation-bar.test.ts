import { describe, expect, it } from 'vitest';
import type { Vault } from 'obsidian';

import {
	addToNavigationBar,
	missingFromNavigationBar,
	navigationBarCommands,
} from '../../src/ui/navigation-bar';

/** Obsidian's own four, which the vault answers while the author has set no bar. */
const OWN = ['app:show-tab-switcher', 'switcher:open', 'app:go-back', 'app:go-forward'];
const DASHBOARD = 'snowflake-method:open-dashboard';
const STREAM = 'snowflake-method:open-manuscript-stream';
const STICKY = 'snowflake-method:new-sticky-note';

/** A vault that keeps settings the way the app's does, with a record of every write. */
function configVault(held: unknown) {
	const writes: [string, unknown][] = [];
	const config = new Map<string, unknown>([['mobileNavbarCommands', held]]);
	const vault = {
		getConfig: (key: string): unknown => config.get(key),
		setConfig: (key: string, value: unknown): void => {
			config.set(key, value);
			writes.push([key, value]);
		},
	};
	return { vault: vault as unknown as Vault, writes, config };
}

describe("a phone's navigation bar", () => {
	it('reads the commands the vault holds, as a list of its own', () => {
		const { vault, config } = configVault(OWN);
		const bar = navigationBarCommands(vault);
		expect(bar).toEqual(OWN);
		// A caller that changed the answer would change the app's own list.
		expect(bar).not.toBe(config.get('mobileNavbarCommands'));
	});

	it('answers a build that keeps no such setting, or no way to it, as having no bar', () => {
		// Obsidian before 1.16 knows the methods and not the key.
		expect(navigationBarCommands(configVault(undefined).vault)).toBeNull();
		expect(navigationBarCommands(configVault('tabs').vault)).toBeNull();
		expect(navigationBarCommands(configVault(['tabs', 4]).vault)).toBeNull();
		// The methods are the app's own, and a later build may drop either.
		expect(navigationBarCommands({} as unknown as Vault)).toBeNull();
		expect(navigationBarCommands({ getConfig: () => OWN } as unknown as Vault)).toBeNull();
		expect(navigationBarCommands({ setConfig: () => undefined } as unknown as Vault)).toBeNull();
	});

	it('names what the bar lacks, each once, in the order asked for', () => {
		expect(missingFromNavigationBar(OWN, [DASHBOARD, STREAM, STICKY])).toEqual([DASHBOARD, STREAM, STICKY]);
		expect(missingFromNavigationBar([...OWN, STREAM], [DASHBOARD, STREAM, STICKY])).toEqual([DASHBOARD, STICKY]);
		expect(missingFromNavigationBar(OWN, [STICKY, DASHBOARD, STICKY])).toEqual([STICKY, DASHBOARD]);
		expect(missingFromNavigationBar([DASHBOARD, STREAM, STICKY], [DASHBOARD, STREAM, STICKY])).toEqual([]);
	});

	it("puts what is missing at the bar's end and leaves the rest where it stood", () => {
		const { vault, writes } = configVault(OWN);
		expect(addToNavigationBar(vault, [DASHBOARD, STREAM, STICKY])).toEqual([DASHBOARD, STREAM, STICKY]);
		expect(writes).toEqual([['mobileNavbarCommands', [...OWN, DASHBOARD, STREAM, STICKY]]]);
		// The list the app handed out is not the one written back.
		expect(OWN).toHaveLength(4);
	});

	it("keeps the author's own arrangement, a command of theirs and a missing app button included", () => {
		const arranged = [STREAM, 'app:show-tab-switcher', 'daily-notes'];
		const { vault, writes } = configVault(arranged);
		expect(addToNavigationBar(vault, [DASHBOARD, STREAM, STICKY])).toEqual([DASHBOARD, STICKY]);
		expect(writes).toEqual([['mobileNavbarCommands', [STREAM, 'app:show-tab-switcher', 'daily-notes', DASHBOARD, STICKY]]]);
	});

	it('writes nothing when the bar holds them all, or cannot be read', () => {
		const full = configVault([...OWN, DASHBOARD, STREAM, STICKY]);
		expect(addToNavigationBar(full.vault, [DASHBOARD, STREAM, STICKY])).toEqual([]);
		expect(full.writes).toEqual([]);
		const none = configVault(undefined);
		expect(addToNavigationBar(none.vault, [DASHBOARD])).toEqual([]);
		expect(none.writes).toEqual([]);
	});
});
