// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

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

interface Dresser {
	settings: SnowflakeSettings;
	applyBodyPreferences(): void;
	applyBodyPreferencesToDocument(targetDocument: Document): void;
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
	afterEach(() => {
		document.body.className = '';
		document.body.removeAttribute('style');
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

	it('have the streams measure their margins again as the area turns dimmed or back, and at no other move', () => {
		const asked: string[] = [];
		// One stream open, and a tab of something else beside it.
		const stream = Object.assign(Object.create(SnowflakeManuscriptView.prototype) as object, {
			remeasureMargins: () => asked.push('margins'),
		});
		const open = (dresser: Dresser): Dresser =>
			Object.assign(dresser, {
				app: {
					workspace: {
						containerEl: { doc: document },
						iterateAllLeaves: () => undefined,
						getLeavesOfType: () => [{ view: stream }, { view: {} }],
					},
				},
			});
		const dresser = open(plugin());
		// Nothing was measured against an answer before the first one.
		dresser.applyBodyPreferences();
		expect(asked).toEqual([]);
		// The counts beside the column stand further out beside a dimmed area.
		dresser.settings.manuscriptFocusAreaBrightness = 80;
		dresser.applyBodyPreferences();
		expect(dimmed()).toBe(true);
		expect(asked).toEqual(['margins']);
		// Dimmed further, or faded otherwise, they stand where they stood.
		dresser.settings.manuscriptFocusAreaBrightness = 40;
		dresser.applyBodyPreferences();
		dresser.settings.manuscriptFocusAreaOpacity = 60;
		dresser.settings.manuscriptFocusParagraphOpacity = 10;
		dresser.applyBodyPreferences();
		expect(asked).toEqual(['margins']);
		dresser.settings.manuscriptFocusAreaBrightness = DEFAULT_FOCUS_FADE.areaBrightness;
		dresser.applyBodyPreferences();
		expect(dimmed()).toBe(false);
		expect(asked).toEqual(['margins', 'margins']);
		// A plugin that starts with the area dimmed has nothing to ask either.
		asked.length = 0;
		open(plugin({ areaBrightness: 50 })).applyBodyPreferences();
		expect(dimmed()).toBe(true);
		expect(asked).toEqual([]);
	});

	it('are read by the stylesheet under the same names', () => {
		// A value broken over lines reads the same as one that is not.
		const flat = styles.replace(/\s+/gu, ' ').replace(/\( /gu, '(');
		for (const property of Object.values(FOCUS_FADE_PROPERTIES)) {
			expect(flat, property).toContain(`var(${property}, `);
		}
		// The ground is darkened under the class the body wears, and nowhere without it.
		expect(flat).toContain('body.snowflake-method-focus-app.snowflake-method-focus-dim .workspace,');
		// Every rule that names the class is one of focus mode's own, but for the one that stands the
		// counts clear of the sheet: it holds with focus off too, so that turning focus on moves nothing.
		expect(flat).toContain('body.snowflake-method-focus-dim .snowflake-method-milestone::before {');
		expect(flat.match(/snowflake-method-focus-dim/gu)?.length).toBe(
			(flat.match(/snowflake-method-focus-app\.snowflake-method-focus-dim/gu)?.length ?? 0) + 1,
		);
	});
});
