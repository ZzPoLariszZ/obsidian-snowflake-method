/**
 * The order of a menu's sections, where a menu the plugin builds itself has
 * to say it.
 *
 * A menu lists its sections in the order they were first named, and a
 * section nobody named stands where its first item was added. That was
 * enough while the plugin's items were the first into a menu of its own.
 * From Obsidian 1.16 every menu that is handed round as a file menu is
 * given the app's whole list of sections, and a section the list does not
 * know is sent to the foot, under Delete.
 *
 * Naming a section first keeps it where it stood. The call is the one
 * Obsidian's own menus make. It is not in the public API, so it is probed
 * before it is used, and a menu without it keeps the order it would have
 * had.
 */

import type { Menu } from 'obsidian';

/**
 * The section a phone's file menu puts the note's name in, as its heading.
 * It is named ahead of the plugin's own so that the heading stays on top.
 */
export const MENU_TITLE_SECTION = 'title';

/**
 * Names `sections` on a menu, in order, ahead of every section named after
 * this call. Answers whether the menu took them.
 */
export function leadMenuWith(menu: Menu, sections: readonly string[]): boolean {
	const declare: unknown = Reflect.get(menu, 'addSections');
	if (typeof declare !== 'function') return false;
	try {
		Reflect.apply(declare, menu, [[...sections]]);
		return true;
	} catch {
		return false;
	}
}
