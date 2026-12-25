// @vitest-environment happy-dom

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { installObsidianDom } from '../helpers/obsidian-dom';

interface DrawnRow {
	name: string;
	classes: string[];
	button: { text: string; classes: string[]; press(): void } | null;
	/** What the button after the row's name says and unfolds, where the row has one. */
	info: { label: string; text: string } | null;
}

const rows = vi.hoisted(() => [] as DrawnRow[]);

vi.mock('obsidian', async (importOriginal) => {
	const runtime = await importOriginal<typeof import('../helpers/obsidian-runtime')>();
	/** A row as the panel declares it: its name, its classes, and the button it was given. */
	class Setting {
		readonly row: DrawnRow = { name: '', classes: [], button: null, info: null };
		readonly settingEl = {
			addClass: (name: string): void => {
				this.row.classes.push(name);
			},
		};
		constructor() {
			rows.push(this.row);
		}
		setName(name: string): this {
			this.row.name = name;
			return this;
		}
		addButton(build: (component: unknown) => void): this {
			const button = { text: '', classes: [] as string[], press: (): void => undefined };
			const component = {
				buttonEl: {
					addClass: (name: string): void => {
						button.classes.push(name);
					},
				},
				setButtonText: (text: string) => {
					button.text = text;
					return component;
				},
				onClick: (handler: () => void) => {
					button.press = handler;
					return component;
				},
			};
			build(component);
			this.row.button = button;
			return this;
		}
	}
	return { ...runtime, Setting };
});

// The controls are their own module's business: each row here is only asked
// for, in order, by the panel.
vi.mock('../../src/ui/presentation-controls', () => {
	const control = (): { sync(): void } => ({ sync: () => undefined });
	return {
		addChoicePicker: control,
		addFontFamilyPicker: control,
		addRowInfo: (setting: { row: DrawnRow }, spec: { label: string; text: string }): void => {
			setting.row.info = spec;
		},
		addStopSlider: control,
		addTintSwatches: control,
		addToggleControl: control,
	};
});

import type { App } from 'obsidian';

import { DEFAULT_MANUSCRIPT_PRESENTATION } from '../../src/domain';
import {
	BAR_HELD_CLASS,
	openPresentationPanel,
	type PanelCloseReason,
	type PresentationPanelDeps,
} from '../../src/ui/presentation-panel';

beforeAll(() => {
	installObsidianDom(window);
	Object.assign(window, { activeDocument: document });
});

afterEach(() => {
	rows.length = 0;
	document.body.replaceChildren();
});

/** The typography popover hung under a button, with what it was closed by and asked to do kept. */
function panel(over: Partial<PresentationPanelDeps> = {}) {
	const closed: PanelCloseReason[] = [];
	const anchor = document.body.createEl('button');
	const opened = openPresentationPanel({
		app: {} as App,
		anchor,
		t: (key) => key,
		locale: () => 'en',
		look: () => DEFAULT_MANUSCRIPT_PRESENTATION,
		set: () => Promise.resolve(),
		recentFonts: () => [],
		enterParagraph: () => true,
		setEnterParagraph: () => Promise.resolve(),
		onClose: (how) => {
			closed.push(how);
		},
		...over,
	});
	return { opened, closed, names: (): string[] => rows.map((row) => row.name) };
}

/**
 * Solo puts a bar away when the pointer leaves it, and the popover is
 * where the pointer goes: the bar the popover hangs from is marked for as
 * long as it is open, by whichever route it closes.
 */
describe('the bar the typography popover hangs from', () => {
	/** A bar with the popover's button in it, and the popover opened under the button. */
	function hung(cls = 'snowflake-method-manuscript-toolbar') {
		const bar = document.body.createDiv({ cls });
		const anchor = bar.createEl('button');
		return { bar, anchor, ...panel({ anchor }) };
	}

	it('is held while the popover is open, under the class the stylesheet reads', () => {
		expect(BAR_HELD_CLASS).toBe('is-held');
		const { bar, anchor, opened } = hung();
		expect(bar.classList.contains(BAR_HELD_CLASS)).toBe(true);
		expect(anchor.getAttribute('aria-expanded')).toBe('true');
		opened.close();
		expect(bar.classList.contains(BAR_HELD_CLASS)).toBe(false);
		expect(anchor.getAttribute('aria-expanded')).toBe('false');
	});

	it('is let go by every route the popover closes', () => {
		for (const how of ['keyboard', 'pointer', 'view'] as const) {
			const { bar, opened, closed } = hung();
			opened.close(how);
			expect(bar.classList.contains(BAR_HELD_CLASS), how).toBe(false);
			expect(closed, how).toEqual([how]);
		}
		// A click elsewhere and Escape are the popover's own routes.
		const clicked = hung();
		document.body.createDiv().dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
		expect([clicked.closed, clicked.bar.classList.contains(BAR_HELD_CLASS)]).toEqual([['pointer'], false]);
		const escaped = hung();
		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		expect([escaped.closed, escaped.bar.classList.contains(BAR_HELD_CLASS)]).toEqual([['keyboard'], false]);
	});

	it('is a note’s bar as much as the stream’s, which wears the stream’s class beside its own', () => {
		const { bar, opened } = hung('snowflake-method-manuscript-toolbar snowflake-method-note-toolbar');
		expect(bar.classList.contains(BAR_HELD_CLASS)).toBe(true);
		opened.close();
		expect(bar.classList.contains(BAR_HELD_CLASS)).toBe(false);
	});

	it('marks nothing where the button stands in no bar', () => {
		const { bar, opened } = hung('snowflake-method-somewhere-else');
		expect(bar.classList.contains(BAR_HELD_CLASS)).toBe(false);
		expect(document.body.classList.contains(BAR_HELD_CLASS)).toBe(false);
		opened.close();
	});

	it('leaves a bar alone that another popover still hangs from', () => {
		// The button pressed again closes its popover, and a second bar's popover is its own.
		const first = hung();
		const second = hung();
		first.opened.close();
		expect([first.bar.classList.contains(BAR_HELD_CLASS), second.bar.classList.contains(BAR_HELD_CLASS)]).toEqual([
			false,
			true,
		]);
		second.opened.close();
	});
});

describe('the typography popover’s alignment rows', () => {
	it('asks where the titles sit just above where the text sits, in the stream and above a note', () => {
		for (const over of [{}, { guides: false }, { oneClickFormat: () => undefined }]) {
			rows.length = 0;
			const { names } = panel(over);
			const at = names().indexOf('settings.manuscriptTextAlign.name');
			expect(at).toBeGreaterThan(1);
			expect(names()[at - 1]).toBe('settings.manuscriptTitleAlign.name');
			expect(names()[at - 2]).toBe('settings.manuscriptFirstLineIndent.name');
			// One row each: the titles are asked about once.
			expect(names().filter((name) => name === 'settings.manuscriptTitleAlign.name')).toHaveLength(1);
		}
	});
});

describe('the typography popover’s one-click formatting row', () => {
	it('stands under the Enter row in the stream, which hands the formatting in', () => {
		const { names } = panel({ oneClickFormat: () => undefined });
		const at = names().indexOf('manuscript.format.name');
		expect(names()[at - 1]).toBe('settings.manuscriptEnterParagraph.name');
		// The ground follows, as it did before the row was there.
		expect(names()[at + 1]).toBe('settings.manuscriptTintLight.name');
		const row = rows[at];
		expect(row?.button?.text).toBe('manuscript.format.run');
		expect(row?.classes).toContain('snowflake-method-presentation-row');
		// The button takes the width of the lists above it, by its class.
		expect(row?.button?.classes).toEqual(['snowflake-method-presentation-action']);
	});

	it('says what it does from the button after its name, in the words its dialog opens with', () => {
		panel({ oneClickFormat: () => undefined });
		const row = rows.find((drawn) => drawn.name === 'manuscript.format.name');
		expect(row?.info).toEqual({ label: 'manuscript.format.info', text: 'manuscript.format.about' });
		// No other row has one.
		expect(rows.filter((drawn) => drawn.info !== null)).toHaveLength(1);
	});

	it('is left out above a note of the app’s own, which hands nothing in', () => {
		const { names } = panel({ guides: false });
		expect(names()).not.toContain('manuscript.format.name');
		expect(names()).toContain('settings.manuscriptEnterParagraph.name');
	});

	it('puts the popover away before the formatting asks its question', () => {
		const order: string[] = [];
		const { opened, closed } = panel({
			oneClickFormat: () => {
				order.push(document.body.contains(opened.el) ? 'asked over the popover' : 'asked');
			},
		});
		expect(document.body.contains(opened.el)).toBe(true);
		rows.find((row) => row.name === 'manuscript.format.name')?.button?.press();
		expect(order).toEqual(['asked']);
		// As a click elsewhere closes it, so no editor is handed the focus under the dialog.
		expect(closed).toEqual(['pointer']);
	});
});
