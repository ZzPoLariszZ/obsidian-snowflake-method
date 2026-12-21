// @vitest-environment happy-dom

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { installObsidianDom } from '../helpers/obsidian-dom';

interface DrawnRow {
	name: string;
	classes: string[];
	button: { text: string; press(): void } | null;
}

const rows = vi.hoisted(() => [] as DrawnRow[]);

vi.mock('obsidian', async (importOriginal) => {
	const runtime = await importOriginal<typeof import('../helpers/obsidian-runtime')>();
	/** A row as the panel declares it: its name, its classes, and the button it was given. */
	class Setting {
		private readonly row: DrawnRow = { name: '', classes: [], button: null };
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
			const button = { text: '', press: (): void => undefined };
			const component = {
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

describe('the typography popover’s line break row', () => {
	it('stands under the Enter row in the stream, which hands the conversion in', () => {
		const { names } = panel({ convertLineBreaks: () => undefined });
		const at = names().indexOf('manuscript.lineBreaks.name');
		expect(names()[at - 1]).toBe('settings.manuscriptEnterParagraph.name');
		// The ground follows, as it did before the row was there.
		expect(names()[at + 1]).toBe('settings.manuscriptTintLight.name');
		const row = rows[at];
		expect(row?.button?.text).toBe('manuscript.lineBreaks.convert');
		expect(row?.classes).toContain('snowflake-method-presentation-row');
	});

	it('is left out above a note of the app’s own, which hands nothing in', () => {
		const { names } = panel({ guides: false });
		expect(names()).not.toContain('manuscript.lineBreaks.name');
		expect(names()).toContain('settings.manuscriptEnterParagraph.name');
	});

	it('puts the popover away before the conversion asks its question', () => {
		const order: string[] = [];
		const { opened, closed } = panel({
			convertLineBreaks: () => {
				order.push(document.body.contains(opened.el) ? 'asked over the popover' : 'asked');
			},
		});
		expect(document.body.contains(opened.el)).toBe(true);
		rows.find((row) => row.name === 'manuscript.lineBreaks.name')?.button?.press();
		expect(order).toEqual(['asked']);
		// As a click elsewhere closes it, so no editor is handed the focus under the dialog.
		expect(closed).toEqual(['pointer']);
	});
});
