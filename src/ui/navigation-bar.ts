import type { Vault } from 'obsidian';

/**
 * The bottom bar a phone draws under Obsidian's native interface (1.16).
 * It holds commands and nothing else, so it is where a ribbon action goes
 * once the ribbon is not drawn. Obsidian keeps the list as a vault setting
 * and arranges it on its own page, Settings > Interface > Navigation, whose
 * "Add a command" row appends to the list just as `addToNavigationBar`
 * does. The two methods that read and write a vault setting are the app's
 * own and not part of its public API, so each is looked for before it is
 * used, and a build without them is answered as a build with no bar.
 */
const NAVIGATION_BAR_KEY = 'mobileNavbarCommands';

type ConfigVault = Vault & {
	getConfig?: (key: string) => unknown;
	setConfig?: (key: string, value: unknown) => void;
};

/**
 * The commands on the bar, in its order, as the vault holds them: the
 * app's own four while the author has set none. Null where this build
 * keeps no bar the plugin can read and write.
 */
export function navigationBarCommands(vault: Vault): string[] | null {
	const config = vault as ConfigVault;
	if (typeof config.getConfig !== 'function' || typeof config.setConfig !== 'function') return null;
	const held = config.getConfig(NAVIGATION_BAR_KEY);
	if (!Array.isArray(held)) return null;
	return held.every((entry): entry is string => typeof entry === 'string') ? [...held] : null;
}

/** The commands the bar lacks, each once, in the order asked for. */
export function missingFromNavigationBar(bar: readonly string[], commands: readonly string[]): string[] {
	const held = new Set(bar);
	const missing: string[] = [];
	for (const command of commands) {
		if (held.has(command)) continue;
		held.add(command);
		missing.push(command);
	}
	return missing;
}

/**
 * Puts the commands the bar lacks at its end and hands back the ones that
 * were added. What the bar already holds keeps its place, the app's own
 * buttons included: nothing is moved and nothing is taken away. Nothing is
 * written when the bar holds them all or cannot be read.
 */
export function addToNavigationBar(vault: Vault, commands: readonly string[]): string[] {
	const bar = navigationBarCommands(vault);
	if (bar === null) return [];
	const missing = missingFromNavigationBar(bar, commands);
	if (missing.length === 0) return [];
	(vault as ConfigVault).setConfig?.(NAVIGATION_BAR_KEY, [...bar, ...missing]);
	return missing;
}
