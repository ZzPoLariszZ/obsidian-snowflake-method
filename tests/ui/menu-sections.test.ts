import { describe, expect, it } from 'vitest';

import type { Menu } from 'obsidian';

import { leadMenuWith, MENU_TITLE_SECTION } from '../../src/ui/menu-sections';

const OWN = 'snowflake-method';
/** The sections Obsidian 1.16 names on every file menu, in its order. */
const STANDARD = [
	'title', 'quick', 'canvas', 'image', 'open', 'link', 'selection', 'clipboard',
	'action-primary', 'action', 'info', 'info.copy', 'view', 'system', '', 'danger',
];

/**
 * A menu's sections as Obsidian keeps them: the named ones in the order
 * they were named, then every other where its first item stands, and the
 * items of no section where that empty name was put, or last.
 */
class SectionedMenu {
	readonly sections: string[] = [];
	readonly items: { title: string; section: string }[] = [];

	add(title: string, section = ''): this {
		this.items.push({ title, section });
		return this;
	}

	addSections(names: string[], after?: string): this {
		const fresh = names.filter((name) => !this.sections.includes(name));
		let at =
			after !== undefined && this.sections.includes(after)
				? this.sections.indexOf(after) + 1
				: this.sections.indexOf('');
		if (at === -1) at = this.sections.length;
		this.sections.splice(at, 0, ...fresh);
		return this;
	}

	/** The titles in the order the menu would list them. */
	shown(): string[] {
		const order = [...this.sections];
		for (const item of this.items) {
			if (item.section !== '' && !order.includes(item.section)) order.push(item.section);
		}
		const titles: string[] = [];
		for (const section of order) {
			for (const item of this.items) if (item.section === section) titles.push(item.title);
		}
		if (!order.includes('')) {
			for (const item of this.items) if (item.section === '') titles.push(item.title);
		}
		return titles;
	}
}

const asMenu = (menu: object): Menu => menu as unknown as Menu;

/** What Obsidian 1.16 does to a menu handed round as a file menu. */
function standardFileMenu(menu: SectionedMenu, phone = false): void {
	menu.addSections(STANDARD);
	if (phone) menu.add('Chapter 1', 'title');
	menu.add('Open in new tab', 'open').add('Rename...', 'action').add('Delete file', 'danger');
}

describe('the lead of a menu', () => {
	it('is lost to a section nobody named, once the app names its own', () => {
		const menu = new SectionedMenu().add('Copy').add('Snowflake Method', OWN).add('Split here', OWN);
		standardFileMenu(menu);
		expect(menu.shown()).toEqual([
			'Open in new tab', 'Rename...', 'Copy', 'Delete file', 'Snowflake Method', 'Split here',
		]);
	});

	it('is kept by a section named first, ahead of everything the app names after', () => {
		const menu = new SectionedMenu();
		expect(leadMenuWith(asMenu(menu), [MENU_TITLE_SECTION, OWN])).toBe(true);
		menu.add('Copy').add('Snowflake Method', OWN).add('Split here', OWN);
		standardFileMenu(menu);
		expect(menu.shown()).toEqual([
			'Snowflake Method', 'Split here', 'Open in new tab', 'Rename...', 'Copy', 'Delete file',
		]);
		expect(menu.sections.slice(0, 3)).toEqual(['title', OWN, 'quick']);
	});

	it('leaves the note’s name on top where a phone heads the menu with it', () => {
		const menu = new SectionedMenu();
		leadMenuWith(asMenu(menu), [MENU_TITLE_SECTION, OWN]);
		menu.add('Snowflake Method', OWN);
		standardFileMenu(menu, true);
		expect(menu.shown()).toEqual([
			'Chapter 1', 'Snowflake Method', 'Open in new tab', 'Rename...', 'Delete file',
		]);
	});

	it('keeps a copy of its own section ahead of the group, whether or not the app names its sections', () => {
		const COPY = 'snowflake-method-selection';
		const order = [MENU_TITLE_SECTION, COPY, OWN];
		const named = new SectionedMenu();
		leadMenuWith(asMenu(named), order);
		named.add('Copy', COPY).add('Snowflake Method', OWN);
		standardFileMenu(named, true);
		expect(named.shown()).toEqual([
			'Chapter 1', 'Copy', 'Snowflake Method', 'Open in new tab', 'Rename...', 'Delete file',
		]);
		const unnamed = new SectionedMenu();
		leadMenuWith(asMenu(unnamed), order);
		unnamed.add('Copy', COPY).add('Snowflake Method', OWN).add('Bookmark...', 'action');
		expect(unnamed.shown()).toEqual(['Copy', 'Snowflake Method', 'Bookmark...']);
		// With no words selected there is no copy, and the group leads.
		const bare = new SectionedMenu();
		leadMenuWith(asMenu(bare), order);
		bare.add('Snowflake Method', OWN);
		standardFileMenu(bare);
		expect(bare.shown()).toEqual(['Snowflake Method', 'Open in new tab', 'Rename...', 'Delete file']);
	});

	it('changes nothing where the app names no sections, as before 1.16', () => {
		const plain = new SectionedMenu();
		const led = new SectionedMenu();
		leadMenuWith(asMenu(led), [MENU_TITLE_SECTION, OWN]);
		for (const menu of [plain, led]) {
			menu.add('Copy').add('Snowflake Method', OWN).add('Bookmark...', 'action').add('Reveal in Finder', 'system');
		}
		expect(led.shown()).toEqual(plain.shown());
		expect(led.shown()).toEqual(['Snowflake Method', 'Bookmark...', 'Reveal in Finder', 'Copy']);
	});

	it('answers false, and throws nothing, on a menu that cannot be told', () => {
		expect(leadMenuWith(asMenu({}), [OWN])).toBe(false);
		expect(leadMenuWith(asMenu({ addSections: 'no' }), [OWN])).toBe(false);
		const refusing = {
			addSections(): never {
				throw new Error('moved');
			},
		};
		expect(leadMenuWith(asMenu(refusing), [OWN])).toBe(false);
	});
});
