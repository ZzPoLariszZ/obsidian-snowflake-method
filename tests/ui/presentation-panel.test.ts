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
