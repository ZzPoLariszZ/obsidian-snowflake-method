// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

// The real plugin dresses a document's body; nothing of Obsidian's is
// reached beyond what the module needs to load.
vi.mock('obsidian', async (importOriginal) => {
	const runtime = await importOriginal<typeof import('../helpers/obsidian-runtime')>();
	return {
		...runtime,
		Plugin: class {},
		ItemView: class {},
		MarkdownView: class {},
		FuzzySuggestModal: class extends runtime.Modal {},
		SuggestModal: class extends runtime.Modal {},
	};
});

import styles from '../../styles.css?raw';
import SnowflakeMethodPlugin from '../../src/main';
import { SnowflakeManuscriptView } from '../../src/ui/manuscript-view';
import { DEFAULT_FOCUS_FADE, FOCUS_FADE_PROPERTIES, type FocusFade } from '../../src/domain';
import { DEFAULT_SETTINGS, type SnowflakeSettings } from '../../src/settings';
import { installObsidianDom } from '../helpers/obsidian-dom';

interface Dresser {
	settings: SnowflakeSettings;
	applyBodyPreferences(): void;
	applyBodyPreferencesToDocument(targetDocument: Document): void;
	applyManuscriptModePresence(): void;
	handleSettingsChanged(key: string): Promise<void>;
}

/** A plugin that dresses bodies and nothing else, with the fades as given. */
function plugin(fade: Partial<FocusFade> = {}): Dresser {
	const made = Object.create(SnowflakeMethodPlugin.prototype) as Dresser;
	Object.assign(made, {
		settings: {
			...DEFAULT_SETTINGS,
			manuscriptFocusParagraphOpacity: fade.paragraphOpacity ?? DEFAULT_FOCUS_FADE.paragraphOpacity,
			manuscriptFocusAreaOpacity: fade.areaOpacity ?? DEFAULT_FOCUS_FADE.areaOpacity,
			manuscriptFocusAreaBrightness: fade.areaBrightness ?? DEFAULT_FOCUS_FADE.areaBrightness,
		},
		dressedDocuments: new Set<Document>(),
	});
	return made;
}

/** What the body carries of the fades, by the name of each property. */
const worn = (): Record<keyof typeof FOCUS_FADE_PROPERTIES, string> => ({
	paragraphOpacity: document.body.style.getPropertyValue(FOCUS_FADE_PROPERTIES.paragraphOpacity),
	areaOpacity: document.body.style.getPropertyValue(FOCUS_FADE_PROPERTIES.areaOpacity),
	areaInnerOpacity: document.body.style.getPropertyValue(FOCUS_FADE_PROPERTIES.areaInnerOpacity),
	areaShade: document.body.style.getPropertyValue(FOCUS_FADE_PROPERTIES.areaShade),
	areaDark: document.body.style.getPropertyValue(FOCUS_FADE_PROPERTIES.areaDark),
	areaFilter: document.body.style.getPropertyValue(FOCUS_FADE_PROPERTIES.areaFilter),
});

/** A body that carries nothing of the fades. */
const BARE = { paragraphOpacity: '', areaOpacity: '', areaInnerOpacity: '', areaShade: '', areaDark: '', areaFilter: '' };

/** Whether the body asks for the darkened ground behind a dimmed area. */
const dimmed = (): boolean => document.body.classList.contains('snowflake-method-focus-dim');

/**
 * How far focus mode steps things back reaches the stylesheet from every
 * window's body, as properties the fades read with their own numbers to fall
 * back on.
 */
describe('focus mode’s fades on a window’s body', () => {
	beforeAll(() => {
		installObsidianDom(window);
	});

	afterEach(() => {
		document.body.className = '';
		document.body.removeAttribute('style');
		document.body.replaceChildren();
	});

	it('say nothing where the author chose nothing, so the stylesheet’s own numbers stand', () => {
		plugin().applyBodyPreferencesToDocument(document);
		expect(worn()).toEqual(BARE);
		expect(dimmed()).toBe(false);
	});

	it('say each strength that was moved, and only that one', () => {
		plugin({ paragraphOpacity: 50 }).applyBodyPreferencesToDocument(document);
		expect(worn()).toEqual({ ...BARE, paragraphOpacity: '0.5' });
		plugin({ areaOpacity: 60 }).applyBodyPreferencesToDocument(document);
		expect(worn()).toEqual({ ...BARE, areaOpacity: '0.6' });
		// Neither darkens the ground behind the area.
		expect(dimmed()).toBe(false);
	});

	it('say a dimmed area as its drawing, and ask for the darkened ground', () => {
		plugin({ areaBrightness: 80 }).applyBodyPreferencesToDocument(document);
		expect(worn()).toEqual({
			paragraphOpacity: '',
			areaOpacity: '0.2',
			areaInnerOpacity: '0.25',
			areaShade: '0.25',
			areaDark: '0.2',
			areaFilter: 'brightness(0.8)',
		});
		expect(dimmed()).toBe(true);
		plugin({ areaOpacity: 0, areaBrightness: 60 }).applyBodyPreferencesToDocument(document);
		expect(worn()).toEqual({
			paragraphOpacity: '',
			areaOpacity: '0',
			areaInnerOpacity: '0',
			areaShade: '0.4',
			areaDark: '0.4',
			areaFilter: 'brightness(0.6)',
		});
		expect(dimmed()).toBe(true);
	});

	it('take a measure off again when it is put back', () => {
		const dresser = plugin({ paragraphOpacity: 10, areaOpacity: 80, areaBrightness: 40 });
		dresser.applyBodyPreferencesToDocument(document);
		expect(worn()).toEqual({
			paragraphOpacity: '0.1',
			areaOpacity: '0.32',
			areaInnerOpacity: '0.8',
			areaShade: '0.8824',
			areaDark: '0.6',
			areaFilter: 'brightness(0.4)',
		});
		expect(dimmed()).toBe(true);
		dresser.settings.manuscriptFocusAreaBrightness = DEFAULT_FOCUS_FADE.areaBrightness;
		dresser.applyBodyPreferencesToDocument(document);
		expect(worn()).toEqual({ ...BARE, paragraphOpacity: '0.1', areaOpacity: '0.8' });
		expect(dimmed()).toBe(false);
		dresser.settings.manuscriptFocusParagraphOpacity = DEFAULT_FOCUS_FADE.paragraphOpacity;
		dresser.settings.manuscriptFocusAreaOpacity = DEFAULT_FOCUS_FADE.areaOpacity;
		dresser.applyBodyPreferencesToDocument(document);
		expect(worn()).toEqual(BARE);
	});

	it('follow the rail at once: a moved measure dresses every window and asks for nothing else', async () => {
		const dresser = plugin({ areaOpacity: 60 });
		const dressed: string[] = [];
		Object.assign(dresser, {
			applyBodyPreferences: () => {
				dressed.push('bodies');
				dresser.applyBodyPreferencesToDocument(document);
			},
			// Anything else the plugin does on a change would be reached through these.
			applyManuscriptModePresence: () => dressed.push('presence'),
			scheduleWritingCountRefresh: () => dressed.push('count'),
			refreshDashboards: async () => {
				dressed.push('dashboards');
			},
		});
		for (const key of ['manuscriptFocusParagraphOpacity', 'manuscriptFocusAreaOpacity', 'manuscriptFocusAreaBrightness']) {
			dressed.length = 0;
			await dresser.handleSettingsChanged(key);
			expect(dressed, key).toEqual(['bodies']);
		}
		expect(worn().areaOpacity).toBe('0.6');
	});

	/**
	 * A window of one stream in the main area, a tab of something else beside
	 * it and a second stream in a sidebar, with a plugin that knows them and
	 * hears from each stream what it was told of its sheet.
	 */
	function streams(dresser: Dresser, level: SnowflakeSettings['manuscriptFocusLevel'] = 'off') {
		const told = { main: [] as boolean[], side: [] as boolean[] };
		const main = document.body.createDiv({ cls: 'workspace-split mod-root' });
		const side = document.body.createDiv({ cls: 'workspace-split mod-right-split' });
		const mainSplit = {};
		const stand = (under: HTMLElement, heard: boolean[]): object =>
			Object.assign(Object.create(SnowflakeManuscriptView.prototype) as object, {
				containerEl: under.createDiv({ cls: 'workspace-tabs' }).createDiv({ cls: 'workspace-leaf' }).createDiv(),
				sheetDrawn: (drawn: boolean) => heard.push(drawn),
			});
		const stream = stand(main, told.main);
		const docked = stand(side, told.side);
		const other = { containerEl: main.createDiv({ cls: 'workspace-tabs' }).createDiv({ cls: 'workspace-leaf' }).createDiv() };
		const front: { view: object | null; note: object | null } = { view: stream, note: null };
		dresser.settings.manuscriptFocusLevel = level;
		Object.assign(dresser, {
			app: {
				workspace: {
					containerEl: { doc: document },
					rootSplit: mainSplit,
					iterateAllLeaves: (each: (leaf: { view: object; getRoot(): object }) => void) => {
						each({ view: stream, getRoot: () => mainSplit });
						each({ view: other, getRoot: () => mainSplit });
						each({ view: docked, getRoot: () => ({}) });
					},
				},
			},
			activeProjectNote: () => front.note,
			activeManuscriptView: () => front.view,
			soloFullscreen: false,
			soloCollapsed: null,
		});
		return {
			told,
			front,
			/** The note of a project in a pane of the main area. */
			note: { containerEl: other.containerEl, leaf: { getRoot: () => mainSplit } },
			/** What the stream in the main area was told last. */
			drawn: (): boolean | undefined => told.main[told.main.length - 1],
		};
	}

	it('tell a stream that its sheet is drawn while focus is on, the area is dimmed and its leaf holds the page', () => {
		const dresser = plugin();
		const { drawn, front, note } = streams(dresser);
		// Nothing dimmed and focus off: no sheet.
		dresser.applyBodyPreferences();
		dresser.applyManuscriptModePresence();
		expect(drawn()).toBe(false);
		// The area dimmed with focus still off draws nothing either, and the
		// counts beside the column stay where a narrow margin holds them.
		dresser.settings.manuscriptFocusAreaBrightness = 80;
		dresser.applyBodyPreferences();
		expect(dimmed()).toBe(true);
		expect(drawn()).toBe(false);
		// Focus coming on is what draws the sheet...
		dresser.settings.manuscriptFocusLevel = 'deep';
		dresser.applyManuscriptModePresence();
		expect(drawn()).toBe(true);
		// ...and the area put back to full brightness lifts it again.
		dresser.settings.manuscriptFocusAreaBrightness = DEFAULT_FOCUS_FADE.areaBrightness;
		dresser.applyBodyPreferences();
		expect(drawn()).toBe(false);
		dresser.settings.manuscriptFocusAreaBrightness = 40;
		dresser.applyBodyPreferences();
		expect(drawn()).toBe(true);
		// A note of a project in front takes the page from the stream.
		front.note = note;
		dresser.applyManuscriptModePresence();
		expect(drawn()).toBe(false);
		front.note = null;
		dresser.applyManuscriptModePresence();
		expect(drawn()).toBe(true);
		// A tab that is no page of the book in front lifts focus from the app.
		front.view = null;
		dresser.applyManuscriptModePresence();
		expect(drawn()).toBe(false);
		front.view = {};
		dresser.applyManuscriptModePresence();
		expect(drawn()).toBe(true);
		dresser.settings.manuscriptFocusLevel = 'off';
		dresser.applyManuscriptModePresence();
		expect(drawn()).toBe(false);
	});

	it('never tell a stream in a sidebar that a sheet is drawn under it', () => {
		const dresser = plugin({ areaBrightness: 50 });
		const { told } = streams(dresser, 'deep');
		dresser.applyBodyPreferences();
		dresser.applyManuscriptModePresence();
		expect(told.main[told.main.length - 1]).toBe(true);
		expect(told.side.length).toBeGreaterThan(0);
		expect(told.side).not.toContain(true);
	});

	it('are read by the stylesheet under the same names', () => {
		// A value broken over lines reads the same as one that is not.
		const flat = styles.replace(/\s+/gu, ' ').replace(/\( /gu, '(');
		for (const property of Object.values(FOCUS_FADE_PROPERTIES)) {
			expect(flat, property).toContain(`var(${property}, `);
		}
		// The ground is darkened under the class the body wears, and nowhere without it.
		expect(flat).toContain('body.snowflake-method-focus-app.snowflake-method-focus-dim .workspace,');
		// Every rule that names the class is one of focus mode's own, the one that stands the counts
		// clear of the sheet included: a dimmed area changes nothing on the screen while focus is off.
		expect(flat).toContain(
			'body.snowflake-method-focus-app.snowflake-method-focus-dim .workspace-leaf.snowflake-method-holds-page .snowflake-method-milestone::before {',
		);
		expect(flat.match(/snowflake-method-focus-dim/gu)?.length).toBe(
			flat.match(/snowflake-method-focus-app\.snowflake-method-focus-dim/gu)?.length ?? 0,
		);
	});
});
