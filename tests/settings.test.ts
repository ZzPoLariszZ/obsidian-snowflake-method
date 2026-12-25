import { Setting } from 'obsidian';
import { describe, expect, it } from 'vitest';
import {
	DEFAULT_FOCUS_FADE,
	DEFAULT_MANUSCRIPT_PRESENTATION,
	PROJECT_LANGUAGES,
	type CustomHighlightRule,
	type ManuscriptPresentation,
} from '../src/domain';

import {
	displayProjectRoot,
	isValidProjectRoot,
	movedWithRename,
	normalizeProjectRoot,
	touchesAnyProject,
} from '../src/project-root';
import {
	DEFAULT_SETTINGS,
	SnowflakeSettingTab,
	exportWatermarkStyle,
	focusFadeOf,
	isFocusFadeKey,
	isManuscriptPresentationKey,
	FOCUS_FADE_SETTINGS_KEYS,
	PRESENTATION_SETTINGS_KEYS,
	sanitizeSettings,
	type SnowflakeSettings,
} from '../src/settings';
import type SnowflakeMethodPlugin from '../src/main';
import { SUPPORTED_LOCALES } from '../src/i18n';
import {
	DEFAULT_LOCAL_API_PREFERENCES,
	IDLE_RECORDING_STATE,
	defaultRecordingPreferences,
	sanitizeRecordingPreferences,
	type LocalApiPreferences,
	type RecordingPreferences,
	type RecordingState,
	type RecordingSystem,
} from '../src/domain';
import type { ObsProbe } from '../src/services';
import { CorkboardDom, type CorkboardElement } from './helpers/corkboard-dom';
import type { LocalApiSettingsBridge } from '../src/ui/local-api-bridge';
import type { RecordingSettingsBridge } from '../src/ui/recording-bridge';
import type { RecordingSettingsMemory } from '../src/ui/recording-settings';

function settingTabFor(
	uiLocale: SnowflakeSettings['uiLocale'],
): SnowflakeSettingTab {
	const plugin = {
		settings: { ...DEFAULT_SETTINGS, uiLocale },
		// Nothing records where these pages are drawn: the section stands only where something does.
		recordingSettings: () => null,
		localApiSettings: () => null,
	} as unknown as SnowflakeMethodPlugin;
	return new SnowflakeSettingTab({} as never, plugin);
}

/** Every row the page offers, groups walked into rather than counted as one. */
function settingRows(
	tab: SnowflakeSettingTab,
): { name: string; key?: string; options?: string[] }[] {
	const rows: { name: string; key?: string; options?: string[] }[] = [];
	const visit = (items: readonly unknown[]): void => {
		for (const item of items as Record<string, never>[]) {
			if (Array.isArray(item.items)) {
				if (typeof item.heading === 'string') rows.push({ name: item.heading });
				visit(item.items);
				continue;
			}
			if (!('name' in item)) continue;
			// A nameless row is plumbing -- the fold dress each section hides
			// at its head -- not a row the page shows anyone.
			if (String(item.name).length === 0) continue;
			const control = item.control as
				| { key?: string; options?: Record<string, string> }
				| undefined;
			if (control?.key === undefined) {
				rows.push({ name: String(item.name) });
				continue;
			}
			rows.push({
				name: String(item.name),
				key: control.key,
				// A dropdown's own list, so a test can ask it for a value it offers
				// rather than the one it already holds.
				...(control.options === undefined
					? {}
					: { options: Object.keys(control.options) }),
			});
		}
	};
	visit(tab.getSettingDefinitions());
	return rows;
}

function settingNames(tab: SnowflakeSettingTab): string[] {
	return settingRows(tab).map((row) => row.name);
}

/**
 * The keys the app would find twice on the page, by its own rule (1.15 and
 * 1.16 read alike): a group is told from its neighbours by its heading, and
 * a row by its control's key or, where it has no control, by its name. The
 * app draws a page again by those keys, and says so in the console when one
 * stands twice in a list.
 */
function repeatedKeys(tab: SnowflakeSettingTab): string[] {
	type Row = { name?: string; control?: { key: string }; render?: unknown; action?: unknown };
	type Group = { type?: string; heading?: string; items?: Row[] };
	const repeated: string[] = [];
	const check = (keys: string[]): void => {
		const seen = new Set<string>();
		for (const key of keys) {
			if (seen.has(key)) repeated.push(key);
			seen.add(key);
		}
	};
	const groups = tab.getSettingDefinitions() as Group[];
	// Every item this page declares at the top is a group, which is what the
	// rule below is written for.
	expect(groups.every((group) => group.type === 'group')).toBe(true);
	check(
		groups.map((group, index) =>
			group.heading ? `group:${group.heading}` : `group#${index}`,
		),
	);
	for (const group of groups) {
		// The app counts only what it draws: a row with nothing to it is passed over.
		const rows = (group.items ?? []).filter((row) =>
			Boolean(row.name || row.render || row.control || row.action),
		);
		check(
			rows.map((row, index) => {
				if (row.control) return `ctrl:${row.control.key}`;
				return row.name ? `name:${row.name}` : `item#${index}`;
			}),
		);
	}
	return repeated;
}

/** A tab whose plugin records saves, so a control's effect can be observed. */
function writableSettingTab(): {
	tab: SnowflakeSettingTab;
	settings: SnowflakeSettings;
} {
	const settings: SnowflakeSettings = { ...DEFAULT_SETTINGS };
	const plugin = {
		settings,
		saveSettings: async () => undefined,
		saveSettingsSoon: () => undefined,
		handleSettingsChanged: async () => undefined,
		confirmBoundaryProtectionOff: async () => true,
		recordingSettings: () => null,
		localApiSettings: () => null,
	} as unknown as SnowflakeMethodPlugin;
	return { tab: new SnowflakeSettingTab({} as never, plugin), settings };
}

/**
 * A value of the right type that is not the one the setting already holds.
 * A dropdown answers from its own list: asking one for the value it is already
 * on proves nothing about a key the page never stores.
 */
function otherValue(current: unknown, options?: readonly string[]): unknown {
	if (typeof current === 'boolean') return !current;
	if (typeof current === 'number') return current + 1;
	if (options !== undefined) {
		return options.find((option) => option !== current) ?? current;
	}
	return current;
}

describe('settings', () => {
	/**
	 * setControlValue stores each key by hand, and a key it has no case for is
	 * saved and announced without ever being written — the control moves and
	 * nothing happens. Nothing else notices, so this does.
	 */
	it('stores every control the page offers', async () => {
		for (const row of settingRows(writableSettingTab().tab)) {
			const { key, options } = row;
			if (key === undefined || key === 'projectRoot' || key === 'uiLocale') {
				continue;
			}
			const { tab, settings } = writableSettingTab();
			const wanted = otherValue(tab.getControlValue(key), options);

			await tab.setControlValue(key, wanted);

			expect(
				{ key, value: settings[key as keyof SnowflakeSettings] },
				`"${key}" has no case in setControlValue`,
			).toEqual({ key, value: wanted });
			expect(tab.getControlValue(key)).toEqual(wanted);
		}
	});

	/**
	 * Turning the guard off leaves every note's markers open, so the switch
	 * asks first; a refusal writes and announces nothing. Turning it back on
	 * asks nothing at all.
	 */
	it('asks before turning boundary protection off, and only then', async () => {
		const asked: boolean[] = [];
		const saved: string[] = [];
		const settings: SnowflakeSettings = { ...DEFAULT_SETTINGS };
		let answer = false;
		const plugin = {
			settings,
			saveSettings: async () => {
				saved.push('save');
			},
			saveSettingsSoon: () => undefined,
			handleSettingsChanged: async (key: string) => {
				saved.push(key);
			},
			confirmBoundaryProtectionOff: async () => {
				asked.push(answer);
				return answer;
			},
		} as unknown as SnowflakeMethodPlugin;
		const tab = new SnowflakeSettingTab({} as never, plugin);

		await tab.setControlValue('protectManagedBoundaries', false);
		expect(settings.protectManagedBoundaries).toBe(true);
		expect(saved).toEqual([]);

		answer = true;
		await tab.setControlValue('protectManagedBoundaries', false);
		expect(settings.protectManagedBoundaries).toBe(false);
		expect(saved).toEqual(['save', 'protectManagedBoundaries']);

		await tab.setControlValue('protectManagedBoundaries', true);
		expect(settings.protectManagedBoundaries).toBe(true);
		expect(asked).toEqual([false, true]);
	});

	it('migrates settings to schema v6 with boundary protection enabled', () => {
		expect(DEFAULT_SETTINGS.settingsSchemaVersion).toBe(6);
		expect(DEFAULT_SETTINGS.protectManagedBoundaries).toBe(true);
		const migrated = sanitizeSettings({
			settingsSchemaVersion: 4,
			uiLocale: 'zh-CN',
		});
		expect(migrated.settingsSchemaVersion).toBe(6);
		expect(migrated.uiLocale).toBe('zh-CN');
		expect(migrated.protectManagedBoundaries).toBe(true);
	});

	it('keeps the tables on their actions column unless it is turned off', () => {
		expect(DEFAULT_SETTINGS.showTableActionsColumn).toBe(true);
		expect(
			sanitizeSettings({ showTableActionsColumn: false })
				.showTableActionsColumn,
		).toBe(false);
		expect(
			sanitizeSettings({ showTableActionsColumn: 'no' }).showTableActionsColumn,
		).toBe(true);
	});

	it('shows the derived tasks until asked not to', () => {
		expect(DEFAULT_SETTINGS.showDerivedTasks).toBe(true);
		expect(sanitizeSettings({ showDerivedTasks: false }).showDerivedTasks).toBe(false);
		expect(sanitizeSettings({ showDerivedTasks: 'no' }).showDerivedTasks).toBe(true);
	});

	it('keeps the tables quiet about progress until it is asked for', () => {
		expect(DEFAULT_SETTINGS.showTableProgressStatus).toBe(false);
		expect(
			sanitizeSettings({ showTableProgressStatus: true })
				.showTableProgressStatus,
		).toBe(true);
		expect(
			sanitizeSettings({ showTableProgressStatus: 'yes' })
				.showTableProgressStatus,
		).toBe(false);
	});

	it('leaves the ten steps standing until freeform mode is chosen', () => {
		expect(DEFAULT_SETTINGS.freeformMode).toBe(false);
		expect(sanitizeSettings({ freeformMode: true }).freeformMode).toBe(true);
		expect(sanitizeSettings({ freeformMode: 'on' }).freeformMode).toBe(false);
	});

	it('keeps the manuscript window to a size a page can be built from', () => {
		expect(DEFAULT_SETTINGS.manuscriptWindow).toBe(5);
		expect(DEFAULT_SETTINGS.showManuscriptSequence).toBe(false);
		expect(sanitizeSettings({ manuscriptWindow: 0 }).manuscriptWindow).toBe(0);
		expect(sanitizeSettings({ manuscriptWindow: 12 }).manuscriptWindow).toBe(12);
		expect(sanitizeSettings({ manuscriptWindow: -1 }).manuscriptWindow).toBe(5);
		expect(sanitizeSettings({ manuscriptWindow: 400 }).manuscriptWindow).toBe(5);
		expect(sanitizeSettings({ manuscriptWindow: '5' }).manuscriptWindow).toBe(5);
		expect(
			sanitizeSettings({ showManuscriptSequence: true }).showManuscriptSequence,
		).toBe(true);
	});

	it('shows the wheel of chapters in the stream\u2019s margin unless it is turned off', () => {
		expect(DEFAULT_SETTINGS.showManuscriptContents).toBe(true);
		expect(sanitizeSettings({}).showManuscriptContents).toBe(true);
		expect(
			sanitizeSettings({ showManuscriptContents: false }).showManuscriptContents,
		).toBe(false);
		expect(
			sanitizeSettings({ showManuscriptContents: 'no' }).showManuscriptContents,
		).toBe(true);
	});

	it('holds the session clocks to their ranges, or the defaults', () => {
		expect(DEFAULT_SETTINGS.sessionIdleThresholdSeconds).toBe(60);
		expect(DEFAULT_SETTINGS.sessionCountdownMinutes).toBe(45);
		expect(DEFAULT_SETTINGS.sessionPomodoroWorkMinutes).toBe(25);
		expect(DEFAULT_SETTINGS.sessionPomodoroBreakMinutes).toBe(5);
		expect(DEFAULT_SETTINGS.sessionPomodoroAutoRepeat).toBe(true);
		// A pomodoro out of the box, and focus mode starting a sitting on its
		// own: the two the author is most likely to want and least likely to
		// go looking for.
		expect(DEFAULT_SETTINGS.sessionDefaultType).toBe('pomodoro');
		expect(DEFAULT_SETTINGS.sessionAutoWithFocusMode).toBe(true);
		expect(DEFAULT_SETTINGS.sessionDailyWordGoalProject).toBe(6000);
		expect(DEFAULT_SETTINGS.sessionDailyWordGoalManuscript).toBe(4000);
		// The goal aims at the manuscript, because that is the writing a day
		// is measured by. The statistics still open on the whole project:
		// which words are counted towards a target and which are shown in a
		// chart are two questions, and each keeps its own answer.
		expect(DEFAULT_SETTINGS.sessionDailyGoalScope).toBe('manuscript');
		expect(DEFAULT_SETTINGS.sessionScope).toBe('project');
		// A note's own title is an H1 the plugin wrote, never the author's.
		expect(DEFAULT_SETTINGS.writingCountHeadings).toBe('skip-first-h1');
		// Clamped to the nearest bound, never silently reset: the dialogs and
		// this loader hold a value to the same limits, so a number that worked
		// all day is at worst pulled to the edge of its range overnight --
		// only what is not a number at all falls back to the default.
		expect(
			sanitizeSettings({ sessionIdleThresholdSeconds: 29 })
				.sessionIdleThresholdSeconds,
		).toBe(30);
		expect(
			sanitizeSettings({ sessionIdleThresholdSeconds: 301 })
				.sessionIdleThresholdSeconds,
		).toBe(300);
		expect(
			sanitizeSettings({ sessionIdleThresholdSeconds: 2.5 })
				.sessionIdleThresholdSeconds,
		).toBe(30);
		expect(
			sanitizeSettings({ sessionIdleThresholdSeconds: 30 })
				.sessionIdleThresholdSeconds,
		).toBe(30);
		expect(
			sanitizeSettings({ sessionIdleThresholdSeconds: 'long' })
				.sessionIdleThresholdSeconds,
		).toBe(60);
		expect(
			sanitizeSettings({ sessionCountdownMinutes: 181 }).sessionCountdownMinutes,
		).toBe(180);
		expect(
			sanitizeSettings({ sessionCountdownMinutes: 3 }).sessionCountdownMinutes,
		).toBe(5);
		expect(
			sanitizeSettings({ sessionPomodoroWorkMinutes: 90 })
				.sessionPomodoroWorkMinutes,
		).toBe(90);
		expect(
			sanitizeSettings({ sessionPomodoroBreakMinutes: 0 })
				.sessionPomodoroBreakMinutes,
		).toBe(1);
		expect(
			sanitizeSettings({ sessionDailyWordGoalProject: 2_000_000 })
				.sessionDailyWordGoalProject,
		).toBe(1_000_000);
		// Anything that is not a boolean falls back to the default, whatever
		// the default happens to be.
		expect(
			sanitizeSettings({ sessionAutoWithFocusMode: 'yes' })
				.sessionAutoWithFocusMode,
		).toBe(DEFAULT_SETTINGS.sessionAutoWithFocusMode);
		// Words count outside sessions from the first install onward; a writer
		// who wants only session words turns it off, and the choice holds.
		expect(DEFAULT_SETTINGS.sessionTrackUntimedWords).toBe(true);
		expect(
			sanitizeSettings({ sessionTrackUntimedWords: false })
				.sessionTrackUntimedWords,
		).toBe(false);
		expect(
			sanitizeSettings({ sessionTrackUntimedWords: 'yes' })
				.sessionTrackUntimedWords,
		).toBe(true);
	});

	it('drops settings the plugin no longer keeps, such as the pager size', () => {
		expect(sanitizeSettings({ memberPageSize: 50 })).not.toHaveProperty(
			'memberPageSize',
		);
	});

	it('dresses the page from the theme by default, and holds each value to its range', () => {
		expect(DEFAULT_SETTINGS.manuscriptFontFamily).toBe('');
		expect(DEFAULT_SETTINGS.manuscriptFontSize).toBe(0);
		expect(DEFAULT_SETTINGS.manuscriptLineHeight).toBe(0);
		expect(DEFAULT_SETTINGS.manuscriptContentWidth).toBe(0);
		// One blank line, which is what the editor has always shown.
		expect(DEFAULT_SETTINGS.manuscriptParagraphSpacing).toBe(1);
		expect(DEFAULT_SETTINGS.manuscriptFirstLineIndent).toBe(0);
		expect(DEFAULT_SETTINGS.manuscriptTitleAlign).toBe('start');
		expect(DEFAULT_SETTINGS.manuscriptTextAlign).toBe('justify');
		expect(DEFAULT_SETTINGS.manuscriptHyphenation).toBe(false);
		expect(DEFAULT_SETTINGS.manuscriptEnterParagraph).toBe(true);
		expect(DEFAULT_SETTINGS.manuscriptTintLight).toBe('');
		expect(DEFAULT_SETTINGS.manuscriptTintDark).toBe('');
		expect(DEFAULT_SETTINGS.manuscriptGuide).toBe('none');
		// The dress reaches every note of a Snowflake project until narrowed
		// to the stream or widened to the vault.
		expect(DEFAULT_SETTINGS.manuscriptPresentationScope).toBe('project');
		// The ground goes where the typography goes until it is carried over
		// the plugin's whole interface or the whole app.
		expect(DEFAULT_SETTINGS.manuscriptTintScope).toBe('typography');

		// And every one of them is the domain's value rather than a second
		// copy of it. Walked through the mapping, so a twelfth dress field is
		// covered the day it is added.
		for (const [field, key] of Object.entries(PRESENTATION_SETTINGS_KEYS)) {
			expect(DEFAULT_SETTINGS[key]).toEqual(
				DEFAULT_MANUSCRIPT_PRESENTATION[field as keyof ManuscriptPresentation],
			);
		}

		const read = (raw: Record<string, unknown>): SnowflakeSettings =>
			sanitizeSettings(raw);
		expect(
			read({ manuscriptFontFamily: ' Iowan Old Style , serif ' }).manuscriptFontFamily,
		).toBe('Iowan Old Style, serif');
		expect(read({ manuscriptFontFamily: 42 }).manuscriptFontFamily).toBe('');
		// The faces the picker offers at the top of its list are stored as a
		// list of font lists, newest first, without repeats.
		expect(DEFAULT_SETTINGS.manuscriptRecentFonts).toEqual([]);
		expect(
			read({ manuscriptRecentFonts: ['Georgia', 'Georgia', 42, ''] })
				.manuscriptRecentFonts,
		).toEqual(['Georgia']);
		expect(read({ manuscriptRecentFonts: 'Georgia' }).manuscriptRecentFonts).toEqual(
			[],
		);
		expect(read({ manuscriptFontSize: 18 }).manuscriptFontSize).toBe(18);
		expect(read({ manuscriptFontSize: 2 }).manuscriptFontSize).toBe(12);
		expect(read({ manuscriptFontSize: '18' }).manuscriptFontSize).toBe(0);
		expect(read({ manuscriptLineHeight: 1.8 }).manuscriptLineHeight).toBe(1.8);
		expect(read({ manuscriptLineHeight: 1.1 }).manuscriptLineHeight).toBe(1.4);
		expect(read({ manuscriptLineHeight: 9 }).manuscriptLineHeight).toBe(3);
		expect(read({ manuscriptContentWidth: 760 }).manuscriptContentWidth).toBe(760);
		expect(read({ manuscriptContentWidth: 99999 }).manuscriptContentWidth).toBe(2000);
		expect(read({ manuscriptContentWidth: 120 }).manuscriptContentWidth).toBe(120);
		expect(read({ manuscriptContentWidth: 40 }).manuscriptContentWidth).toBe(120);
		expect(
			read({ manuscriptParagraphSpacing: 0.5 }).manuscriptParagraphSpacing,
		).toBe(0.5);
		// Never below a quarter of a line: the editor must keep a blank line
		// the caret can stand on, and the page keeps the same gap.
		expect(read({ manuscriptParagraphSpacing: 0 }).manuscriptParagraphSpacing).toBe(
			0.25,
		);
		expect(
			read({ manuscriptParagraphSpacing: 'wide' }).manuscriptParagraphSpacing,
		).toBe(1);
		expect(read({ manuscriptFirstLineIndent: 2 }).manuscriptFirstLineIndent).toBe(2);
		expect(read({ manuscriptFirstLineIndent: -2 }).manuscriptFirstLineIndent).toBe(
			0,
		);
		expect(read({ manuscriptTextAlign: 'justify' }).manuscriptTextAlign).toBe('justify');
		expect(read({ manuscriptTextAlign: 'center' }).manuscriptTextAlign).toBe('center');
		expect(read({ manuscriptTextAlign: 'end' }).manuscriptTextAlign).toBe('end');
		expect(read({ manuscriptTextAlign: 'start' }).manuscriptTextAlign).toBe('start');
		expect(read({ manuscriptTextAlign: 'right' }).manuscriptTextAlign).toBe('justify');
		// A file written before the titles had a side of their own reads as
		// the start of the line, where they always sat.
		expect(read({}).manuscriptTitleAlign).toBe('start');
		expect(read({ manuscriptTitleAlign: 'center' }).manuscriptTitleAlign).toBe('center');
		expect(read({ manuscriptTitleAlign: 'end' }).manuscriptTitleAlign).toBe('end');
		expect(read({ manuscriptTitleAlign: 'justify' }).manuscriptTitleAlign).toBe('start');
		expect(read({ manuscriptHyphenation: true }).manuscriptHyphenation).toBe(true);
		expect(read({ manuscriptHyphenation: 'yes' }).manuscriptHyphenation).toBe(false);
		expect(read({ manuscriptEnterParagraph: false }).manuscriptEnterParagraph).toBe(false);
		expect(read({ manuscriptEnterParagraph: 'no' }).manuscriptEnterParagraph).toBe(true);
		expect(read({ manuscriptTintLight: '#C7E0C7' }).manuscriptTintLight).toBe(
			'#c7e0c7',
		);
		expect(read({ manuscriptTintLight: 'sage' }).manuscriptTintLight).toBe('');
		expect(read({ manuscriptTintDark: '#202e47' }).manuscriptTintDark).toBe(
			'#202e47',
		);
		for (const guide of ['none', 'solid', 'dashed'] as const) {
			expect(read({ manuscriptGuide: guide }).manuscriptGuide).toBe(guide);
		}
		expect(read({ manuscriptGuide: 'dotted' }).manuscriptGuide).toBe('none');
		for (const scope of ['stream', 'project', 'vault'] as const) {
			expect(
				read({ manuscriptPresentationScope: scope }).manuscriptPresentationScope,
			).toBe(scope);
		}
		expect(
			read({ manuscriptPresentationScope: 'manuscript' }).manuscriptPresentationScope,
		).toBe('project');
		for (const scope of ['typography', 'snowflake', 'obsidian'] as const) {
			expect(read({ manuscriptTintScope: scope }).manuscriptTintScope).toBe(scope);
		}
		expect(read({ manuscriptTintScope: 'vault' }).manuscriptTintScope).toBe('typography');
	});

	/**
	 * The typography reaches past the stream, to notes in Obsidian's own
	 * tabs and, with the background, to the rest of the app, so it stands in
	 * a section of its own just above the stream's, its scope first.
	 */
	it('gives the typography a section of its own, just above the stream’s', () => {
		const groups = settingTabFor('en').getSettingDefinitions() as {
			heading?: string;
			items?: { name?: unknown }[];
		}[];
		expect(groups.map((group) => group.heading)).toEqual([
			'General',
			'File explorer',
			'Typography',
			'Manuscript stream',
			'Data statistics',
			'Export',
		]);
		const names = (index: number): unknown[] =>
			(groups[index]?.items ?? [])
				.map((item) => item.name)
				.filter((name) => name !== '');
		expect(names(2)[0]).toBe('Typography scope');
		expect(names(2)).toContain('Background scope');
		expect(names(3)).not.toContain('Font family');
		expect(names(3)).not.toContain('Typography');
		expect(settingTabFor('zh-CN').getSettingDefinitions().map((group) => (group as { heading?: string }).heading)).toEqual([
			'通用',
			'文件列表',
			'排版',
			'正文流',
			'数据统计',
			'导出',
		]);
	});

	/**
	 * The titles' alignment stands directly above the text's, and each
	 * offers its sides in the order a word processor's bar does: three for
	 * a title, and the same three and justified for a paragraph.
	 */
	it('asks where the titles sit just above where the text sits', () => {
		interface AlignRow {
			name?: unknown;
			desc?: unknown;
			control?: { type?: string; key?: string; defaultValue?: unknown; options?: Record<string, string> };
		}
		const rowsFor = (locale: 'en' | 'zh-CN'): AlignRow[] =>
			(settingTabFor(locale).getSettingDefinitions() as { items?: AlignRow[] }[])[2]?.items ?? [];
		const rows = rowsFor('en');
		const names = rows.map((row) => row.name);
		const at = names.indexOf('Text alignment');
		expect(at).toBeGreaterThan(0);
		expect(names[at - 1]).toBe('Title alignment');
		expect(names[at - 2]).toBe('First-line indent');
		const title = rows[at - 1];
		const text = rows[at];
		expect(title?.desc).toBe('Choose how headings are aligned.');
		expect(title?.control).toEqual({
			type: 'dropdown',
			key: 'manuscriptTitleAlign',
			defaultValue: 'start',
			options: { start: 'Left', center: 'Center', end: 'Right' },
		});
		// A dropdown lists its answers in the order they are written.
		expect(Object.keys(title?.control?.options ?? {})).toEqual(['start', 'center', 'end']);
		expect(text?.control).toEqual({
			type: 'dropdown',
			key: 'manuscriptTextAlign',
			defaultValue: 'justify',
			options: { start: 'Left', center: 'Center', end: 'Right', justify: 'Justified' },
		});
		expect(Object.keys(text?.control?.options ?? {})).toEqual(['start', 'center', 'end', 'justify']);
		const chinese = rowsFor('zh-CN');
		const zhAt = chinese.findIndex((row) => row.control?.key === 'manuscriptTextAlign');
		expect([chinese[zhAt - 1]?.name, chinese[zhAt]?.name]).toEqual(['标题对齐', '文本对齐']);
		expect(chinese[zhAt - 1]?.control?.options).toEqual({ start: '左对齐', center: '居中对齐', end: '右对齐' });
		expect(chinese[zhAt]?.control?.options).toEqual({
			start: '左对齐',
			center: '居中对齐',
			end: '右对齐',
			justify: '两端对齐',
		});
	});

	/**
	 * The background scope's row is drawn rather than declared, so the walk
	 * over the declared rows never reaches it. It is no part of the dress a
	 * stream wears, so it is saved before it is announced.
	 */
	it('stores the background scope the drawn row hands over', async () => {
		const { tab, settings } = writableSettingTab();
		expect(isManuscriptPresentationKey('manuscriptTintScope')).toBe(false);
		await tab.setControlValue('manuscriptTintScope', 'obsidian');
		expect(settings.manuscriptTintScope).toBe('obsidian');
		expect(tab.getControlValue('manuscriptTintScope')).toBe('obsidian');
		await tab.setControlValue('manuscriptTintScope', 'vault');
		expect(settings.manuscriptTintScope).toBe('obsidian');
	});

	/**
	 * The appearance rows are rendered rather than declared, so the walk above
	 * never reaches them: each key is stored by hand here, which also proves
	 * it is in SETTINGS_KEYS, without which setControlValue answers nothing.
	 */
	it('stores every appearance key the rendered rows hand over', async () => {
		const wanted: Partial<SnowflakeSettings> = {
			manuscriptFontFamily: 'Georgia, serif',
			manuscriptFontSize: 18,
			manuscriptLineHeight: 1.8,
			manuscriptContentWidth: 760,
			manuscriptParagraphSpacing: 0.5,
			manuscriptFirstLineIndent: 2,
			manuscriptTitleAlign: 'center',
			manuscriptTextAlign: 'end',
			manuscriptHyphenation: true,
			manuscriptTintLight: '#e5d8be',
			manuscriptTintDark: '#202e47',
			manuscriptGuide: 'dashed',
		};
		for (const [key, value] of Object.entries(wanted)) {
			const { tab, settings } = writableSettingTab();
			expect(isManuscriptPresentationKey(key), key).toBe(true);
			await tab.setControlValue(key, value);
			expect({ key, value: settings[key as keyof SnowflakeSettings] }).toEqual({
				key,
				value,
			});
			expect(tab.getControlValue(key)).toEqual(value);
		}
		expect(isManuscriptPresentationKey('manuscriptWindow')).toBe(false);
		expect(isManuscriptPresentationKey('manuscriptTypewriter')).toBe(false);
		// And the walk above covers the dress entire, so a twelfth value cannot
		// be added with a row on the page and no way through to an open stream.
		expect(Object.keys(wanted).sort()).toEqual(
			Object.values(PRESENTATION_SETTINGS_KEYS).sort(),
		);
	});

	/**
	 * Two silent ways to lose a setting: a key missing from the literal
	 * sanitizeSettings returns is dropped on every load, and a key missing
	 * from SETTINGS_KEYS makes its row a no-op. Both are parity with the
	 * defaults, so both are held here.
	 */
	it('keeps every default through a load and offers every key to its row', () => {
		const keys = Object.keys(DEFAULT_SETTINGS).sort();
		expect(Object.keys(sanitizeSettings({ ...DEFAULT_SETTINGS })).sort()).toEqual(
			keys,
		);
		const { tab } = writableSettingTab();
		for (const key of keys) {
			// The root is shown as a path rather than stored as one.
			if (key === 'projectRoot') continue;
			expect(tab.getControlValue(key), key).toEqual(
				DEFAULT_SETTINGS[key as keyof SnowflakeSettings],
			);
		}
	});

	it('reads the mention highlight choice and falls back to off', () => {
		expect(
			sanitizeSettings({
				...DEFAULT_SETTINGS,
				manuscriptMentionHighlight: 'unlinked',
			}).manuscriptMentionHighlight,
		).toBe('unlinked');
		expect(
			sanitizeSettings({
				...DEFAULT_SETTINGS,
				manuscriptMentionHighlight: 'sometimes',
			}).manuscriptMentionHighlight,
		).toBe('off');
	});

	it('starts with typewriter scrolling on and focus off, and holds a choice', () => {
		expect(DEFAULT_SETTINGS.manuscriptTypewriter).toBe(true);
		expect(DEFAULT_SETTINGS.manuscriptFocusLevel).toBe('off');
		expect(
			sanitizeSettings({ manuscriptTypewriter: false }).manuscriptTypewriter,
		).toBe(false);
		for (const level of ['off', 'on', 'deep', 'solo'] as const) {
			expect(
				sanitizeSettings({ manuscriptFocusLevel: level }).manuscriptFocusLevel,
			).toBe(level);
		}
		// Junk stays junk: anything unrecognised is the default.
		expect(
			sanitizeSettings({ manuscriptTypewriter: 'yes' }).manuscriptTypewriter,
		).toBe(true);
		expect(
			sanitizeSettings({ manuscriptFocusLevel: 'zen' }).manuscriptFocusLevel,
		).toBe('off');
	});

	it('reads the level a file written by the three focus switches added up to', () => {
		expect(
			sanitizeSettings({ manuscriptFocus: true }).manuscriptFocusLevel,
		).toBe('on');
		expect(
			sanitizeSettings({
				manuscriptFocus: true,
				manuscriptFocusFadesDashboard: true,
			}).manuscriptFocusLevel,
		).toBe('deep');
		expect(
			sanitizeSettings({ manuscriptSolo: true }).manuscriptFocusLevel,
		).toBe('solo');
		expect(
			sanitizeSettings({ manuscriptFocus: false }).manuscriptFocusLevel,
		).toBe('off');
	});

	it('preserves an explicit boundary protection preference', () => {
		expect(
			sanitizeSettings({
				settingsSchemaVersion: 5,
				protectManagedBoundaries: false,
			}).protectManagedBoundaries,
		).toBe(false);
		expect(
			sanitizeSettings({
				settingsSchemaVersion: 5,
				protectManagedBoundaries: 'no',
			}).protectManagedBoundaries,
		).toBe(true);
	});

	it('uses the current project language as the default UI language', () => {
		expect(DEFAULT_SETTINGS.uiLocale).toBe('project');
		expect(sanitizeSettings(undefined).uiLocale).toBe('project');
	});

	it('follows Obsidian as the default project language', () => {
		expect(DEFAULT_SETTINGS.defaultProjectLocale).toBe('system');
		expect(sanitizeSettings(undefined).defaultProjectLocale).toBe('system');
	});

	it('keeps motion enabled until the plugin setting disables it', () => {
		expect(DEFAULT_SETTINGS.reduceMotion).toBe(false);
		expect(sanitizeSettings(undefined).reduceMotion).toBe(false);
		expect(sanitizeSettings({ reduceMotion: true }).reduceMotion).toBe(true);
	});

	it('hides the scrollbars until the plugin setting shows them', () => {
		expect(DEFAULT_SETTINGS.hideScrollbars).toBe(true);
		expect(sanitizeSettings(undefined).hideScrollbars).toBe(true);
		expect(sanitizeSettings({ hideScrollbars: false }).hideScrollbars).toBe(false);
		expect(sanitizeSettings({ hideScrollbars: 'no' }).hideScrollbars).toBe(true);
	});

	it('shows the tooltips until the plugin setting hides them', () => {
		expect(DEFAULT_SETTINGS.hideTooltips).toBe(false);
		expect(sanitizeSettings(undefined).hideTooltips).toBe(false);
		expect(sanitizeSettings({ hideTooltips: true }).hideTooltips).toBe(true);
		expect(sanitizeSettings({ hideTooltips: 'no' }).hideTooltips).toBe(false);
	});

	it('opens a note’s own form when a field asks for one', () => {
		expect(DEFAULT_SETTINGS.createFromField).toBe('form');
		expect(sanitizeSettings(undefined).createFromField).toBe('form');
		expect(sanitizeSettings({ createFromField: 'now' }).createFromField).toBe(
			'now',
		);
		// Anything else is not a way of creating, so the default answers for it.
		expect(
			sanitizeSettings({ createFromField: 'later' }).createFromField,
		).toBe('form');
	});

	it('uses an empty canonical path for the current Vault root', () => {
		expect(DEFAULT_SETTINGS.projectRoot).toBe('');
		expect(sanitizeSettings(undefined).projectRoot).toBe('');
		expect(normalizeProjectRoot('/')).toBe('');
		expect(normalizeProjectRoot('///')).toBe('');
		expect(normalizeProjectRoot('')).toBe('');
		expect(displayProjectRoot('')).toBe('/');
		expect(sanitizeSettings({ projectRoot: '/' }).projectRoot).toBe('');
		expect(sanitizeSettings({ projectRoot: '' }).projectRoot).toBe('');
		expect(
			sanitizeSettings({ projectRoot: 'Snowflake Projects/' }).projectRoot,
		).toBe('Snowflake Projects');
	});

	it('accepts new Vault-relative project roots and rejects unsafe paths', () => {
		expect(isValidProjectRoot('Future Projects/Snowflake')).toBe(true);
		expect(isValidProjectRoot('Future Projects/')).toBe(true);
		expect(isValidProjectRoot('/')).toBe(true);
		expect(isValidProjectRoot('/absolute/path')).toBe(false);
		expect(isValidProjectRoot('../outside')).toBe(false);
		expect(isValidProjectRoot('Projects/../outside')).toBe(false);
		expect(isValidProjectRoot('Projects\\Snowflake')).toBe(false);
	});

	it('preserves each supported default project language preference', () => {
		for (const defaultProjectLocale of ['system', ...PROJECT_LANGUAGES] as const) {
			expect(sanitizeSettings({ defaultProjectLocale }).defaultProjectLocale).toBe(
				defaultProjectLocale,
			);
		}
		expect(
			sanitizeSettings({ defaultProjectLocale: 'it' }).defaultProjectLocale,
		).toBe('system');
	});

	it('migrates pre-v2 UI language settings to the new default', () => {
		expect(
			sanitizeSettings({ settingsSchemaVersion: 1, uiLocale: 'system' })
				.uiLocale,
		).toBe('project');
	});

	it('preserves an explicit v2 UI language choice', () => {
		expect(
			sanitizeSettings({ settingsSchemaVersion: 2, uiLocale: 'system' })
				.uiLocale,
		).toBe('system');
		expect(
			sanitizeSettings({ settingsSchemaVersion: 2, uiLocale: 'zh-CN' })
				.uiLocale,
		).toBe('zh-CN');
	});

	it('preserves only completed project celebration state', () => {
		const settings = sanitizeSettings({
			settingsSchemaVersion: 3,
			certificateCelebrations: {
				'project-complete': true,
				'project-incomplete': false,
				'project-invalid': 'yes',
			},
		});
		expect(settings.certificateCelebrations).toEqual({
			'project-complete': true,
		});
	});

	// A dashboard refresh re-reads the whole current project, so unrelated notes
	// must not schedule one. With the root left at the Vault root, every note in
	// the Vault is "in the root", and nesting depth cannot separate them either:
	// Inbox/note.md is exactly as deep as Novel/00_System/001.md.
	it('ignores unrelated notes at any depth outside the project folders', () => {
		const projects = ['Novel', 'Second Novel'];

		expect(touchesAnyProject('Novel/00_System/001.md', projects)).toBe(true);
		expect(touchesAnyProject('Second Novel/20_Character/Ada.md', projects)).toBe(
			true,
		);

		expect(touchesAnyProject('Inbox.md', projects)).toBe(false);
		expect(touchesAnyProject('Inbox/note.md', projects)).toBe(false);
		expect(touchesAnyProject('Archive/old.md', projects)).toBe(false);
		expect(touchesAnyProject('Archive/2026/notes/deep.md', projects)).toBe(false);
		// A name that merely starts with a project's name is not inside it.
		expect(touchesAnyProject('Novel Ideas/note.md', projects)).toBe(false);
		expect(touchesAnyProject('anything', [])).toBe(false);
	});

	// The settings page is global UI, so 'project' falls back to Obsidian's
	// language -- but it also renders the control that sets uiLocale, and an
	// explicit choice there has to apply to the page making it.
	it('renders the settings page in the chosen interface language', () => {
		const english = settingNames(settingTabFor('en'));
		const chinese = settingNames(settingTabFor('zh-CN'));

		expect(english.length).toBeGreaterThan(0);
		expect(chinese).toHaveLength(english.length);
		expect(chinese).not.toEqual(english);
		expect(chinese.every((name) => name.length > 0)).toBe(true);

		// The stub reports an English Obsidian, so both fallbacks land on English.
		expect(settingNames(settingTabFor('system'))).toEqual(english);
		expect(settingNames(settingTabFor('project'))).toEqual(english);
	});

	it('sees a folder that contains a project, so deletes and renames still count', () => {
		const projects = ['Snowflake Projects/Novel'];

		expect(touchesAnyProject('Snowflake Projects/Novel', projects)).toBe(true);
		expect(touchesAnyProject('Snowflake Projects', projects)).toBe(true);
		expect(touchesAnyProject('Snowflake Projects/Other', projects)).toBe(false);
	});

	it('follows the configured root when its folder is renamed', () => {
		// The root folder itself, and a folder above it.
		expect(movedWithRename('Snowflake Projects', 'Snowflake Projects', 'Novels')).toBe(
			'Novels',
		);
		expect(movedWithRename('Writing/Projects', 'Writing', 'Docs')).toBe(
			'Docs/Projects',
		);
		expect(
			movedWithRename(
				'Snowflake Projects/Novel/00_System/001.md',
				'Snowflake Projects',
				'Novels',
			),
		).toBe('Novels/Novel/00_System/001.md');

		// Unrelated renames, a prefix that is not a path boundary, and the Vault
		// root, which has no folder to rename.
		expect(movedWithRename('Snowflake Projects', 'Other', 'Renamed')).toBeNull();
		expect(movedWithRename('Snowflake Projects', 'Snowflake', 'Novels')).toBeNull();
		expect(movedWithRename('', 'Snowflake Projects', 'Novels')).toBeNull();
	});
});

describe('manuscript analysis settings', () => {
	const stored = (over: Partial<SnowflakeSettings>): SnowflakeSettings =>
		sanitizeSettings({ ...DEFAULT_SETTINGS, ...over });

	it('keeps a stored rule list and reads junk as none', () => {
		const rules: CustomHighlightRule[] = [
			{
				id: 'rule-a',
				name: 'Weather',
				kind: 'literal',
				patterns: ['fog', 'mist'],
				enabled: true,
				decoration: 'underline',
				color: '#aabbcc',
			},
		];
		expect(stored({ customHighlightRules: rules }).customHighlightRules).toEqual(
			rules,
		);
		expect(
			sanitizeSettings({ ...DEFAULT_SETTINGS, customHighlightRules: 'junk' })
				.customHighlightRules,
		).toEqual([]);
	});

	it('starts the later quote styles off where dialogue reading was turned off', () => {
		const later = (settings: SnowflakeSettings): boolean[] => [
			settings.dialogueQuotesLowHigh,
			settings.dialogueQuotesGuillemets,
			settings.dialogueQuotesInwardGuillemets,
		];
		const four = (on: boolean): Record<string, boolean> => ({
			dialogueQuotesCurly: on,
			dialogueQuotesStraight: on,
			dialogueQuotesCorner: on,
			dialogueQuotesWhite: on,
		});
		// A file from before the three, with all it knew switched off.
		expect(later(sanitizeSettings(four(false)))).toEqual([false, false, false]);
		// One style left on, or a file that never said, and they start on.
		expect(later(sanitizeSettings({ ...four(false), dialogueQuotesCorner: true }))).toEqual([true, true, true]);
		expect(later(sanitizeSettings({}))).toEqual([true, true, true]);
		// A choice made since is kept either way.
		expect(later(sanitizeSettings({ ...four(false), dialogueQuotesGuillemets: true }))).toEqual([false, true, false]);
		expect(later(stored({ dialogueQuotesLowHigh: false }))).toEqual([false, true, true]);
	});

	it('clamps the reading speeds and falls back only from junk', () => {
		expect(stored({ readingWordsPerMinute: 100000 }).readingWordsPerMinute).toBe(
			2000,
		);
		expect(stored({ readingWordsPerMinute: 3 }).readingWordsPerMinute).toBe(10);
		expect(
			stored({ readingCjkCharactersPerMinute: 512.6 })
				.readingCjkCharactersPerMinute,
		).toBe(513);
		expect(
			sanitizeSettings({ ...DEFAULT_SETTINGS, readingWordsPerMinute: 'fast' })
				.readingWordsPerMinute,
		).toBe(250);
	});

	it('holds the free-text lists to their storage bound', () => {
		const long = 'x'.repeat(30000);
		expect(stored({ sensitiveWords: long }).sensitiveWords).toHaveLength(20000);
		expect(stored({ customStopwords: 'the 的' }).customStopwords).toBe('the 的');
		expect(
			sanitizeSettings({ ...DEFAULT_SETTINGS, sensitiveWords: 42 })
				.sensitiveWords,
		).toBe('');
	});

	it('stores the textarea values the sweep cannot exercise', async () => {
		const { tab } = writableSettingTab();
		await tab.setControlValue('sensitiveWords', 'damn\n乌鸦');
		expect(tab.getControlValue('sensitiveWords')).toBe('damn\n乌鸦');
		await tab.setControlValue('customStopwords', 'the 的');
		expect(tab.getControlValue('customStopwords')).toBe('the 的');
	});
});

describe('highlight rule rows', () => {
	const withRules = (): SnowflakeSettingTab => {
		const plugin = {
			settings: {
				...DEFAULT_SETTINGS,
				customHighlightRules: [
					{
						id: 'a',
						name: 'Weather',
						kind: 'literal',
						patterns: ['fog', 'mist'],
						enabled: true,
						decoration: 'background',
						color: null,
					},
					{
						id: 'b',
						name: '',
						kind: 'regex',
						patterns: ['('],
						enabled: false,
						decoration: 'wavy',
						color: null,
					},
				] satisfies CustomHighlightRule[],
			},
			recordingSettings: () => null,
			localApiSettings: () => null,
		} as unknown as SnowflakeMethodPlugin;
		return new SnowflakeSettingTab({} as never, plugin);
	};

	it('names each rule, a nameless one by its kind, and nothing more', () => {
		// The card carries the name alone: kind, pattern count, and whether
		// the rule runs all live elsewhere (the editor and the pause button).
		expect(withRules().customRuleNames()).toEqual([
			'Weather',
			'Regular expression',
		]);
	});

	it('offers no rule rows where no rules stand', () => {
		expect(settingTabFor('en').customRuleNames()).toEqual([]);
	});
});

describe('word milestone settings', () => {
	it('start off, per chapter, every five hundred units', () => {
		expect(DEFAULT_SETTINGS.manuscriptMilestones).toBe(false);
		expect(DEFAULT_SETTINGS.manuscriptMilestoneMode).toBe('chapter');
		expect(DEFAULT_SETTINGS.manuscriptMilestoneInterval).toBe(500);
	});

	it('keeps a whole interval of at least one and falls back from anything else', () => {
		const interval = (value: unknown): number =>
			sanitizeSettings({ manuscriptMilestoneInterval: value })
				.manuscriptMilestoneInterval;
		expect(interval(1)).toBe(1);
		expect(interval(250)).toBe(250);
		expect(interval(0)).toBe(500);
		expect(interval(-1)).toBe(500);
		expect(interval(2.5)).toBe(500);
		expect(interval('x')).toBe(500);
		expect(interval(10_000_000)).toBe(500);
	});

	it('knows the two modes and nothing else', () => {
		const mode = (value: unknown): string =>
			sanitizeSettings({ manuscriptMilestoneMode: value }).manuscriptMilestoneMode;
		expect(mode('chapter')).toBe('chapter');
		expect(mode('manuscript')).toBe('manuscript');
		expect(mode('note')).toBe('chapter');
		expect(
			sanitizeSettings({ manuscriptMilestones: 'yes' }).manuscriptMilestones,
		).toBe(false);
		expect(sanitizeSettings({ manuscriptMilestones: true }).manuscriptMilestones).toBe(
			true,
		);
	});
});

describe('focus mode’s fade settings', () => {
	type Row = {
		name: string;
		desc?: unknown;
		visible?: boolean | (() => boolean);
		render?: (setting: unknown) => void;
		control?: unknown;
	};

	/** The stream's section of a page a test may write through, with what the plugin was asked and in what order. */
	function streamSection(uiLocale: SnowflakeSettings['uiLocale'] = 'en', heading = 'Manuscript stream') {
		const settings: SnowflakeSettings = { ...DEFAULT_SETTINGS, uiLocale };
		const asked: string[] = [];
		const plugin = {
			settings,
			saveSettings: async () => {
				asked.push('saved');
			},
			saveSettingsSoon: () => {
				asked.push('saved soon');
			},
			handleSettingsChanged: async (key: string) => {
				asked.push(`told ${key}`);
			},
			confirmBoundaryProtectionOff: async () => true,
			recordingSettings: () => null,
			localApiSettings: () => null,
		} as unknown as SnowflakeMethodPlugin;
		const tab = new SnowflakeSettingTab({} as never, plugin);
		const rows = (): Row[] => {
			const groups = tab.getSettingDefinitions() as { heading?: string; items?: Row[] }[];
			const found = groups.find((one) => one.heading === heading);
			if (found === undefined) throw new Error(`The page has no ${heading} section.`);
			return (found.items ?? []).filter((row) => row.name.length > 0);
		};
		return { tab, settings, asked, rows };
	}

	const KEYS = ['manuscriptFocusParagraphOpacity', 'manuscriptFocusAreaOpacity', 'manuscriptFocusAreaBrightness'] as const;

	it('start where the fades stood before they could be set', () => {
		expect(focusFadeOf(DEFAULT_SETTINGS)).toEqual(DEFAULT_FOCUS_FADE);
		expect(focusFadeOf(sanitizeSettings(undefined))).toEqual({ paragraphOpacity: 35, areaOpacity: 25, areaBrightness: 100 });
		// Settings written before the fades could be set carry none, and read as the usual.
		expect(focusFadeOf(sanitizeSettings({ manuscriptFocusLevel: 'deep' }))).toEqual(DEFAULT_FOCUS_FADE);
	});

	it('keep each as the nearest whole number inside its limits, and the usual for what is no number', () => {
		const kept = sanitizeSettings({
			manuscriptFocusParagraphOpacity: 49.6,
			manuscriptFocusAreaOpacity: 'faint',
			manuscriptFocusAreaBrightness: -3,
		});
		expect(focusFadeOf(kept)).toEqual({ paragraphOpacity: 50, areaOpacity: 25, areaBrightness: 0 });
		expect(sanitizeSettings({ manuscriptFocusAreaOpacity: 400 }).manuscriptFocusAreaOpacity).toBe(100);
		// Nothing and the whole are values like any other.
		const ends = sanitizeSettings({
			manuscriptFocusParagraphOpacity: 0,
			manuscriptFocusAreaOpacity: 100,
			manuscriptFocusAreaBrightness: 0,
		});
		expect(focusFadeOf(ends)).toEqual({ paragraphOpacity: 0, areaOpacity: 100, areaBrightness: 0 });
	});

	it('are told from every other setting, one key a measure', () => {
		expect(FOCUS_FADE_SETTINGS_KEYS).toEqual({
			paragraphOpacity: 'manuscriptFocusParagraphOpacity',
			areaOpacity: 'manuscriptFocusAreaOpacity',
			areaBrightness: 'manuscriptFocusAreaBrightness',
		});
		for (const key of KEYS) {
			expect(isFocusFadeKey(key), key).toBe(true);
			// The page's dress is the typography's, and these are not of it.
			expect(isManuscriptPresentationKey(key), key).toBe(false);
		}
		expect(isFocusFadeKey('manuscriptFocusLevel')).toBe(false);
		expect(isFocusFadeKey('exportWatermarkOpacity')).toBe(false);
	});

	it('stand right under the focus row, and stay there whatever the level', async () => {
		const { tab, rows } = streamSection();
		const names = (): string[] => rows().map((row) => row.name);
		const at = names().indexOf('Focus mode');
		expect(names().slice(at - 1, at + 5)).toEqual([
			'Typewriter scrolling',
			'Focus mode',
			'Faded paragraph opacity',
			'Faded area opacity',
			'Faded area brightness',
			'Highlight mentions',
		]);
		const fades = (): Row[] => rows().slice(at + 1, at + 4);
		expect(fades().map((row) => row.desc)).toEqual([
			'Adjust the opacity of the other paragraphs.',
			'Adjust the opacity around the content.',
			'Adjust the brightness around the content.',
		]);
		// Drawn by hand on the page's own rail, and never hidden: the level's
		// handle rebuilds nothing, so a row that came and went with it would not.
		for (const row of fades()) {
			expect([row.control, typeof row.render, row.visible], row.name).toEqual([undefined, 'function', undefined]);
		}
		for (const level of ['on', 'deep', 'solo', 'off'] as const) {
			await tab.setControlValue('manuscriptFocusLevel', level);
			expect(names().slice(at, at + 4), level).toEqual([
				'Focus mode',
				'Faded paragraph opacity',
				'Faded area opacity',
				'Faded area brightness',
			]);
		}
		expect(repeatedKeys(tab)).toEqual([]);
	});

	it('are named in the page’s own language', () => {
		const names = streamSection('zh-CN', '正文流')
			.rows()
			.map((row) => row.name);
		const at = names.indexOf('专注模式');
		expect(names.slice(at, at + 4)).toEqual(['专注模式', '淡化段落不透明度', '淡化区域不透明度', '淡化区域亮度']);
	});

	it('move on the page’s own rail, are shown as the hand moves and saved once it rests', async () => {
		const { tab, settings, asked, rows } = streamSection();
		const dom = new CorkboardDom();
		type Part = { disabled: boolean; getValue(): unknown; change(value: number): void; click(): void };
		const draw = (name: string): { box: CorkboardElement; parts: Part[] } => {
			const host = dom.container.createDiv();
			const setting = new Setting(host as unknown as HTMLElement).setName(name);
			const drawn = rows().find((row) => row.name === name);
			if (drawn === undefined) throw new Error(`No row is named ${name}.`);
			drawn.render?.(setting);
			const box = host.querySelector('.setting-item');
			if (box === null) throw new Error(`${name} drew no row.`);
			return { box, parts: setting.components as unknown as Part[] };
		};
		const words = (box: CorkboardElement): string | undefined => box.querySelector('.snowflake-method-answer')?.textContent;
		/** The store is asked without being waited on, so a test lets it land. */
		const landed = async (): Promise<void> => {
			await Promise.resolve();
			await Promise.resolve();
			await Promise.resolve();
		};

		// Where the handle waits and what it says, a stop along the rail and what it stores, and the way back.
		// The rail stops at every part in the hundred, so a measure is set without steps to be seen.
		const measures: [string, (typeof KEYS)[number], number, string, number, number, string][] = [
			['Faded paragraph opacity', 'manuscriptFocusParagraphOpacity', 35, '35%', 47, 47, '47%'],
			['Faded area opacity', 'manuscriptFocusAreaOpacity', 25, '25%', 0, 0, '0%'],
			['Faded area brightness', 'manuscriptFocusAreaBrightness', 100, '100%', 63, 63, '63%'],
		];
		for (const [name, key, rest, restWords, stop, value, valueWords] of measures) {
			const { box, parts } = draw(name);
			// The row of a measure, as the typography's rows are: the value in words, the way back, the rail.
			expect(box.classes.has('snowflake-method-presentation-row'), name).toBe(true);
			expect(box.classes.has('snowflake-method-stop-slider-row'), name).toBe(true);
			const [reset, slider] = parts;
			if (reset === undefined || slider === undefined) throw new Error(`${name} has no rail.`);
			expect([slider.getValue(), words(box), reset.disabled], name).toEqual([rest, restWords, true]);
			asked.length = 0;
			slider.change(stop);
			await landed();
			expect([settings[key], words(box), reset.disabled], name).toEqual([value, valueWords, false]);
			// The windows are told first, so the fade follows the hand, and the
			// file catches up a moment later: a drag is one file and not a file a stop.
			expect(asked, name).toEqual([`told ${key}`, 'saved soon']);
			asked.length = 0;
			reset.click();
			await landed();
			expect([settings[key], words(box), reset.disabled, slider.getValue()], name).toEqual([
				DEFAULT_SETTINGS[key],
				restWords,
				true,
				rest,
			]);
			expect(asked, name).toEqual([`told ${key}`, 'saved soon']);
			slider.change(stop);
			await landed();
		}
		expect(focusFadeOf(settings)).toEqual({ paragraphOpacity: 47, areaOpacity: 0, areaBrightness: 63 });
		// The level beside them is written before it is told, as it always was.
		asked.length = 0;
		await tab.setControlValue('manuscriptFocusLevel', 'on');
		expect(asked).toEqual(['saved', 'told manuscriptFocusLevel']);
	});

	it('keep nothing that is no measure, whoever asks', async () => {
		const { tab, settings } = streamSection();
		for (const key of KEYS) {
			for (const wrong of [101, -1, 12.5, '35', null, true]) {
				const held = settings[key];
				await tab.setControlValue(key, wrong);
				expect(settings[key], `${key} ${String(wrong)}`).toBe(held);
			}
			await tab.setControlValue(key, 70);
			expect(settings[key], key).toBe(70);
		}
	});
});

describe('automatic chapter number settings', () => {
	it('start off, with no custom rule yet', () => {
		expect(DEFAULT_SETTINGS.manuscriptChapterNumbering).toBe('off');
		expect(DEFAULT_SETTINGS.manuscriptChapterNumberRules).toEqual([]);
	});

	it('keeps a known style and falls back from anything else', () => {
		const style = (value: unknown): string =>
			sanitizeSettings({ manuscriptChapterNumbering: value })
				.manuscriptChapterNumbering;
		expect(style('chinese')).toBe('chinese');
		expect(style('chinese-arabic')).toBe('chinese-arabic');
		expect(style('english')).toBe('english');
		expect(style('custom')).toBe('custom');
		expect(style('roman')).toBe('off');
		expect(style(3)).toBe('off');
	});

	it('keeps the custom rules as stored, junk dropped and one running at most', () => {
		const kept = sanitizeSettings({
			manuscriptChapterNumberRules: [
				{ id: 'a', kind: 'format', text: '第{nnnn}章', enabled: true },
				{ id: 'b', kind: 'regex', text: '^第(\\d', seed: '第0001章', enabled: true },
				{ id: 'c', kind: 'words', text: 'Chapter {n}' },
			],
		});
		expect(kept.manuscriptChapterNumberRules).toEqual([
			{ id: 'a', kind: 'format', text: '第{nnnn}章', seed: '', enabled: true },
			// Kept as typed even though it does not compile yet; the dialog objects, the store does not.
			{ id: 'b', kind: 'regex', text: '^第(\\d', seed: '第0001章', enabled: false },
		]);
		expect(
			sanitizeSettings({ manuscriptChapterNumberRules: 'none' })
				.manuscriptChapterNumberRules,
		).toEqual([]);
	});
});

describe('export settings', () => {
	it('start with the folder beside the projects, plain text, indent kept, spacing dropped, one file', () => {
		expect(DEFAULT_SETTINGS.exportFolder).toBe('');
		expect(DEFAULT_SETTINGS.exportFormat).toBe('txt');
		expect(DEFAULT_SETTINGS.exportIndent).toBe(true);
		expect(DEFAULT_SETTINGS.exportParagraphSpacing).toBe(false);
		expect(DEFAULT_SETTINGS.exportManuscriptLayout).toBe('single');
		expect(DEFAULT_SETTINGS.exportChapterSeparator).toBe('blank');
		// A note a file is numbered by its place until the author says otherwise.
		expect(DEFAULT_SETTINGS.exportNumberFiles).toBe(true);
		// And a note is one picture as tall as its text, until the author asks for a height.
		expect(DEFAULT_SETTINGS.exportImageHeight).toBeNull();
	});

	it('keeps known choices and falls back from anything else', () => {
		const kept = sanitizeSettings({
			exportFolder: '/Out/',
			exportFormat: 'md',
			exportIndent: false,
			exportParagraphSpacing: false,
			exportManuscriptLayout: 'folder',
			exportChapterSeparator: 'asterisks',
			exportNumberFiles: false,
			exportImageHeight: 3000,
		});
		expect(kept.exportNumberFiles).toBe(false);
		expect(kept.exportImageHeight).toBe(3000);
		expect(kept.exportFolder).toBe('Out');
		expect(kept.exportFormat).toBe('md');
		expect(kept.exportIndent).toBe(false);
		expect(kept.exportParagraphSpacing).toBe(false);
		expect(kept.exportManuscriptLayout).toBe('folder');
		expect(kept.exportChapterSeparator).toBe('asterisks');
		const fallen = sanitizeSettings({
			exportFolder: '/',
			exportFormat: 'rtf',
			exportPaperSize: 'legal',
			exportManuscriptLayout: 'zip',
			exportChapterSeparator: 'title',
			exportIndent: 'yes',
			exportNumberFiles: 'no',
			exportImageHeight: 'tall',
		});
		expect(fallen.exportNumberFiles).toBe(true);
		expect(fallen.exportImageHeight).toBeNull();
		expect(fallen.exportFolder).toBe('');
		expect(fallen.exportFormat).toBe('txt');
		expect(fallen.exportPaperSize).toBe('a4');
		expect(fallen.exportManuscriptLayout).toBe('single');
		expect(fallen.exportChapterSeparator).toBe('blank');
		expect(fallen.exportIndent).toBe(true);
	});

	it('keeps a Word export with its paper, and a new page only beside a format that has pages', () => {
		expect(DEFAULT_SETTINGS.exportPaperSize).toBe('a4');
		const word = sanitizeSettings({
			exportFormat: 'docx',
			exportPaperSize: 'b5',
			exportChapterSeparator: 'page',
		});
		expect(word.exportFormat).toBe('docx');
		expect(word.exportPaperSize).toBe('b5');
		expect(word.exportChapterSeparator).toBe('page');
		// Stored beside plain text, a new page reads as the blank line it would set.
		expect(
			sanitizeSettings({ exportFormat: 'md', exportChapterSeparator: 'page' }).exportChapterSeparator,
		).toBe('blank');
		// A PDF has pages as a Word file has.
		const printed = sanitizeSettings({ exportFormat: 'pdf', exportChapterSeparator: 'page' });
		expect([printed.exportFormat, printed.exportChapterSeparator]).toEqual(['pdf', 'page']);
		// A picture has none, and the layout chosen for the other formats is kept beside it.
		const drawn = sanitizeSettings({
			exportFormat: 'png',
			exportChapterSeparator: 'page',
			exportManuscriptLayout: 'single',
		});
		expect([drawn.exportFormat, drawn.exportChapterSeparator, drawn.exportManuscriptLayout]).toEqual([
			'png',
			'blank',
			'single',
		]);
	});

	// Two rows that said the layout of a picture export stood under one
	// name with no control between them, so the app took them for one row
	// and said so in the console each time the page was drawn.
	it('leaves no two rows of a section under one key, in any language', () => {
		for (const locale of SUPPORTED_LOCALES) {
			expect(repeatedKeys(settingTabFor(locale)), locale).toEqual([]);
		}
	});

	it('shows each format the rows it reads, and offers a new page only where there are pages', async () => {
		type Row = {
			name: string;
			desc?: unknown;
			visible?: boolean | (() => boolean);
			render?: (setting: unknown) => void;
			control?: { key: string; options?: Record<string, string> };
		};
		const { tab, settings } = writableSettingTab();
		const rows = (): Row[] => {
			const groups = tab.getSettingDefinitions() as { heading?: string; items?: Row[] }[];
			return groups.find((group) => group.heading === 'Export')?.items ?? [];
		};
		const shown = (): string[] =>
			rows()
				.filter((row) => row.name.length > 0)
				.filter((row) => (typeof row.visible === 'function' ? row.visible() : row.visible !== false))
				.map((row) => row.name);
		/** What the hand-drawn separator row offers, and the answer it stands on. */
		const separator = (): { options: string[]; value: string; choose: (value: string) => void } => {
			const drawn = { options: [] as string[], value: '', choose: (_value: string): void => undefined };
			const dropdown = {
				addOption: (value: string) => {
					drawn.options.push(value);
					return dropdown;
				},
				setValue: (value: string) => {
					drawn.value = value;
					return dropdown;
				},
				onChange: (choose: (value: string) => void) => {
					drawn.choose = choose;
					return dropdown;
				},
			};
			const setting = {
				addDropdown: (build: (made: typeof dropdown) => unknown) => {
					build(dropdown);
					return setting;
				},
			};
			rows()
				.find((row) => row.name === 'Between notes')
				?.render?.(setting);
			return drawn;
		};

		expect(rows().find((row) => row.control?.key === 'exportFormat')?.control?.options).toEqual({
			txt: 'Plain text (.txt)',
			md: 'Markdown (.md)',
			docx: 'Word (.docx)',
			pdf: 'PDF (.pdf)',
			png: 'Image (.png)',
		});
		// Plain text chooses its own indent and blank lines, and has no paper.
		expect(shown()).toEqual([
			'Export folder',
			'Export format',
			'Preserve first-line indentation',
			'Preserve extra paragraph spacing',
			'Whole manuscript',
			'Layout',
			'Between notes',
			'One note',
			'Location',
		]);
		expect(separator().options).toEqual(['blank', 'rule', 'asterisks']);

		await tab.setControlValue('exportFormat', 'docx');
		expect(settings.exportFormat).toBe('docx');
		// A dressed file takes both from the typography, which the page says, and chooses its paper.
		expect(shown()).toEqual([
			'Export folder',
			'Export format',
			'Typography',
			'Paper size',
			'Whole manuscript',
			'Layout',
			'Between notes',
			'One note',
			'Location',
		]);
		const typography = rows().find((row) => row.name === 'Typography');
		expect([typography?.control, typography?.render]).toEqual([undefined, undefined]);
		expect(rows().find((row) => row.control?.key === 'exportPaperSize')?.control?.options).toEqual({
			a4: 'A4 (210 × 297 mm)',
			letter: 'Letter (8.5 × 11 in)',
			a5: 'A5 (148 × 210 mm)',
			b5: 'B5 (182 × 257 mm)',
		});
		await tab.setControlValue('exportPaperSize', 'letter');
		expect(settings.exportPaperSize).toBe('letter');
		await tab.setControlValue('exportPaperSize', 'legal');
		expect(settings.exportPaperSize).toBe('letter');

		const paged = separator();
		expect(paged.options).toEqual(['blank', 'rule', 'asterisks', 'page']);
		paged.choose('page');
		await Promise.resolve();
		expect(settings.exportChapterSeparator).toBe('page');
		expect(separator().value).toBe('page');

		// Back to plain text, the new page goes with the pages.
		await tab.setControlValue('exportFormat', 'txt');
		expect(settings.exportChapterSeparator).toBe('blank');
		expect(separator()).toMatchObject({ options: ['blank', 'rule', 'asterisks'], value: 'blank' });
		// Any other separator is kept across a change of format.
		await tab.setControlValue('exportChapterSeparator', 'rule');
		await tab.setControlValue('exportFormat', 'docx');
		expect(settings.exportChapterSeparator).toBe('rule');

		// A PDF reads the rows a Word file reads, and keeps a new page across the two.
		separator().choose('page');
		await Promise.resolve();
		await tab.setControlValue('exportFormat', 'pdf');
		expect([settings.exportFormat, settings.exportChapterSeparator]).toEqual(['pdf', 'page']);
		expect(shown()).toEqual([
			'Export folder',
			'Export format',
			'Typography',
			'Paper size',
			// Only a PDF's pages are numbered here: a Word file's are its reader's to number.
			'Page numbers',
			// A page is read as it is drawn, so it may carry the two marks.
			'Author attribution',
			'Watermark',
			'Whole manuscript',
			'Layout',
			'Between notes',
			'One note',
			'Location',
		]);
		expect(separator()).toMatchObject({ options: ['blank', 'rule', 'asterisks', 'page'], value: 'page' });
		// The pages are numbered unless that is switched off, and nothing that is no switch is kept.
		const numbers = rows().find((row) => row.name === 'Page numbers');
		expect([numbers?.control, numbers?.desc]).toEqual([
			{ type: 'toggle', key: 'exportPageNumbers', defaultValue: true },
			'Number each page or split image at the bottom right, such as 3/12.',
		]);
		expect([DEFAULT_SETTINGS.exportPageNumbers, settings.exportPageNumbers]).toEqual([true, true]);
		await tab.setControlValue('exportPageNumbers', false);
		expect(settings.exportPageNumbers).toBe(false);
		await tab.setControlValue('exportPageNumbers', 'yes');
		expect(settings.exportPageNumbers).toBe(false);
		expect(sanitizeSettings({ exportPageNumbers: false }).exportPageNumbers).toBe(false);
		for (const wrong of [undefined, null, 0, 'false']) {
			expect(sanitizeSettings({ exportPageNumbers: wrong }).exportPageNumbers, String(wrong)).toBe(true);
		}

		// A picture follows the typography and has no paper. It holds one
		// note, so its layout is said and not asked, and nothing stands
		// between notes, whichever layout the other formats were given.
		expect(settings.exportManuscriptLayout).toBe('single');
		await tab.setControlValue('exportFormat', 'png');
		expect([settings.exportFormat, settings.exportChapterSeparator]).toEqual(['png', 'blank']);
		expect(shown()).toEqual([
			'Export folder',
			'Export format',
			'Typography',
			// Where a format with pages chooses its paper, a picture chooses
			// how tall it is.
			'Image height',
			// And it carries the marks a page carries.
			'Author attribution',
			'Watermark',
			'Whole manuscript',
			'Layout',
			// Its pictures stand side by side, so they are numbered unless that is switched off.
			'Add numbering prefixes',
			'One note',
			'Location',
		]);
		const layouts = (): Row[] =>
			rows()
				.filter((row) => row.name === 'Layout')
				.filter((row) => (typeof row.visible === 'function' ? row.visible() : row.visible !== false));
		expect(layouts().map((row) => [row.control?.key, row.desc])).toEqual([
			[undefined, 'Each note becomes one image.'],
		]);
		// Held to a height, a long note is cut into several, and the layout says so too.
		expect(settings.exportImageHeight).toBeNull();
		await tab.setControlValue('exportImageHeight', 8000);
		expect(settings.exportImageHeight).toBe(8000);
		expect(layouts().map((row) => [row.control?.key, row.desc])).toEqual([
			[undefined, 'Each note becomes one image, or several where it is long.'],
		]);
		await tab.setControlValue('exportImageHeight', 'tall');
		expect(settings.exportImageHeight).toBe(8000);
		await tab.setControlValue('exportImageHeight', null);
		expect(layouts().map((row) => row.desc)).toEqual(['Each note becomes one image.']);
		// The layout the other formats were given is kept, and comes back with them.
		expect(settings.exportManuscriptLayout).toBe('single');
		await tab.setControlValue('exportFormat', 'pdf');
		expect(layouts().map((row) => row.control?.key)).toEqual(['exportManuscriptLayout']);
		expect(shown()).toContain('Between notes');
		// One file has no other beside it to be numbered against.
		expect(shown()).not.toContain('Add numbering prefixes');
		// And only a picture has a height to be held to.
		expect(shown()).not.toContain('Image height');

		// A note a file has nothing between notes, and a number before each name unless it is switched off.
		await tab.setControlValue('exportManuscriptLayout', 'folder');
		expect(shown()).toEqual([
			'Export folder',
			'Export format',
			'Typography',
			'Paper size',
			'Page numbers',
			'Author attribution',
			'Watermark',
			'Whole manuscript',
			'Layout',
			'Add numbering prefixes',
			'One note',
			'Location',
		]);
		expect(settings.exportNumberFiles).toBe(true);
		await tab.setControlValue('exportNumberFiles', false);
		expect(settings.exportNumberFiles).toBe(false);
		await tab.setControlValue('exportNumberFiles', 'no');
		expect(settings.exportNumberFiles).toBe(false);
	});

	it('groups the export rows by the export they shape: every one, the whole manuscript, one note', () => {
		const names = settingNames(settingTabFor('en'));
		expect(names.slice(names.indexOf('Export'))).toEqual([
			'Export',
			'Export folder',
			'Export format',
			'Typography',
			'Paper size',
			// How tall every picture is, where a height is asked for at all.
			'Image height',
			// Whether a PDF's pages say their number, and the pictures a note is cut into. One row
			// for both: under the paper for a PDF, where the row between is away, and under
			// the height for pictures.
			'Page numbers',
			// The marks, the watermark last with how it is set under it.
			'Author attribution',
			'Watermark',
			'Watermark font size',
			'Watermark color',
			'Watermark opacity',
			'Watermark rotation',
			'Watermark density',
			'Preserve first-line indentation',
			'Preserve extra paragraph spacing',
			'Whole manuscript',
			'Layout',
			// Said, where a picture has nothing to choose: one row, whose
			// words follow whether a long note is kept whole or cut.
			'Layout',
			'Add numbering prefixes',
			'Between notes',
			'One note',
			'Location',
		]);
		// One note has nothing of its own to choose: the row says where it goes.
		const location = settingRows(settingTabFor('en')).find((row) => row.name === 'Location');
		expect(location).toEqual({ name: 'Location' });
	});

	/** The Export section of a page a test may write through, with what shows of it and how often the page was drawn again. */
	function exportSection() {
		type Row = {
			name: string;
			desc?: unknown;
			visible?: boolean | (() => boolean);
			render?: (setting: unknown) => void;
			control?: {
				type: string;
				key: string;
				min?: number;
				max?: number;
				step?: number;
				defaultValue?: unknown;
				validate?: (value: number) => unknown;
			};
		};
		const settings: SnowflakeSettings = { ...DEFAULT_SETTINGS };
		const saves = { now: 0, soon: 0, told: [] as string[] };
		const plugin = {
			settings,
			saveSettings: async () => {
				saves.now += 1;
			},
			saveSettingsSoon: () => {
				saves.soon += 1;
			},
			handleSettingsChanged: async (key: string) => {
				saves.told.push(key);
			},
			confirmBoundaryProtectionOff: async () => true,
			recordingSettings: () => null,
			localApiSettings: () => null,
		} as unknown as SnowflakeMethodPlugin;
		const tab = new SnowflakeSettingTab({} as never, plugin);
		let updates = 0;
		(tab as unknown as { update: () => void }).update = () => {
			updates += 1;
		};
		const group = (): { heading?: string; cls?: string; items?: Row[] } => {
			const groups = tab.getSettingDefinitions() as { heading?: string; cls?: string; items?: Row[] }[];
			const found = groups.find((one) => one.heading === 'Export');
			if (found === undefined) throw new Error('The page has no Export section.');
			return found;
		};
		const rows = (): Row[] => group().items ?? [];
		const shown = (): string[] =>
			rows()
				.filter((row) => row.name.length > 0)
				.filter((row) => (typeof row.visible === 'function' ? row.visible() : row.visible !== false))
				.map((row) => row.name);
		const row = (name: string): Row => {
			const found = rows().find((one) => one.name === name);
			if (found === undefined) throw new Error(`No row is named ${name}.`);
			return found;
		};
		return { tab, settings, saves, group, rows, shown, row, updates: () => updates };
	}

	it('holds every picture to a height the author may leave empty, in a box that says what the empty box asks for', async () => {
		expect(DEFAULT_SETTINGS.exportImageHeight).toBeNull();
		expect(sanitizeSettings(undefined).exportImageHeight).toBeNull();
		// A height is kept to the whole pixel and inside what a picture may be.
		expect(sanitizeSettings({ exportImageHeight: 3000 }).exportImageHeight).toBe(3000);
		expect(sanitizeSettings({ exportImageHeight: 2000.6 }).exportImageHeight).toBe(2001);
		expect(sanitizeSettings({ exportImageHeight: 200 }).exportImageHeight).toBe(1000);
		expect(sanitizeSettings({ exportImageHeight: 90_000 }).exportImageHeight).toBe(16_000);
		// What is no number is no height.
		for (const wrong of ['3000', null, Number.NaN, Number.POSITIVE_INFINITY, true]) {
			expect(sanitizeSettings({ exportImageHeight: wrong }).exportImageHeight, String(wrong)).toBeNull();
		}
		// The switch and the height it went with were never in a release, so no file is read for them.
		const old = sanitizeSettings({ exportSplitImages: true, exportSplitHeight: 3000 });
		expect(old.exportImageHeight).toBeNull();
		expect(Object.keys(old).filter((key) => key.startsWith('exportSplit'))).toEqual([]);

		const { tab, settings, shown, row, updates } = exportSection();
		// No row for it beside a format that has nothing to cut.
		expect(shown()).not.toContain('Image height');
		await tab.setControlValue('exportFormat', 'png');
		// For pictures it is always there, a height asked for or not, where a paged format has its paper.
		const names = shown();
		expect(names[names.indexOf('Typography') + 1]).toBe('Image height');
		expect(names).not.toContain('Split long images');
		// A note as tall as its text is one picture and has no pages to number, so that row is away.
		expect(names).not.toContain('Page numbers');
		expect(row('Image height').desc).toBe('Pad or split every image to this height in pixels.');
		// Drawn by hand, on no control the page declares: the app's own box of numbers writes a nought into a box left empty.
		const dom = new CorkboardDom();
		const draw = (): { box: CorkboardElement; input: CorkboardElement; said: () => string } => {
			const host = dom.container.createDiv();
			const setting = new Setting(host as unknown as HTMLElement).setName('Image height');
			const drawn = row('Image height');
			expect([drawn.control, typeof drawn.render]).toEqual([undefined, 'function']);
			drawn.render?.(setting);
			const box = host.querySelector('.setting-item');
			const input = host.querySelector('input');
			if (box === null || input === null) throw new Error('The height drew no box.');
			return { box, input, said: () => host.querySelector('.setting-item-error')?.textContent ?? '' };
		};
		/** A key pressed in the box, as the page would tell it. */
		const press = (input: CorkboardElement, key: string, isComposing = false): { prevented: boolean } => {
			const told = { prevented: false };
			for (const listener of input.listeners.get('keydown') ?? []) {
				listener({
					key,
					isComposing,
					target: input,
					preventDefault: () => {
						told.prevented = true;
					},
					stopPropagation: () => undefined,
				} as never);
			}
			return told;
		};
		const { box, input, said } = draw();
		// A box of whole numbers, empty, saying what the empty box asks for, and named by its row.
		expect([input.getAttribute('type'), input.getAttribute('inputmode'), input.getAttribute('placeholder')]).toEqual(['number', 'numeric', 'Fit']);
		expect([input.getAttribute('min'), input.getAttribute('max'), input.getAttribute('step')]).toEqual(['1000', '16000', '1']);
		expect(input.value).toBe('');
		expect(input.getAttribute('aria-labelledby')).toBe(box.querySelector('.setting-item-name')?.id);
		expect(input.getAttribute('aria-labelledby')?.length).toBeGreaterThan(0);

		// A height is taken when the box is left, and the rows that follow it are drawn again.
		const before = updates();
		input.value = '3000';
		input.dispatch('input');
		expect(settings.exportImageHeight).toBeNull();
		input.dispatch('blur');
		expect([settings.exportImageHeight, said(), box.classes.has('is-invalid')]).toEqual([3000, '', false]);
		expect(updates() - before).toBe(1);
		// The pictures of a note cut to it are its pages, numbered by the switch a PDF's pages are.
		const held = shown();
		expect(held[held.indexOf('Image height') + 1]).toBe('Page numbers');
		expect(row('Page numbers').control).toMatchObject({ type: 'toggle', key: 'exportPageNumbers', defaultValue: true });
		expect(held.filter((name) => name === 'Page numbers')).toHaveLength(1);
		// Another height moves no row, so nothing is drawn again for it.
		input.value = ' 16000 ';
		input.dispatch('blur');
		expect([settings.exportImageHeight, updates() - before]).toEqual([16_000, 1]);

		// What is no height is said under the box, and what stood is kept.
		for (const wrong of ['999', '16001', '2000.5', '3e3', '-3000']) {
			input.value = wrong;
			input.dispatch('blur');
			expect([settings.exportImageHeight, said(), box.classes.has('is-invalid')], wrong).toEqual([
				16_000,
				'Enter a whole number from 1000 to 16000.',
				true,
			]);
		}
		// Enter takes a height as leaving does, and leaves the box only where it was taken.
		const focus = { blurred: 0 };
		input.blur = () => {
			focus.blurred += 1;
		};
		expect(press(input, 'Enter')).toEqual({ prevented: true });
		expect([settings.exportImageHeight, said(), focus.blurred]).toEqual([16_000, 'Enter a whole number from 1000 to 16000.', 0]);
		input.value = '4000';
		// A key an input method is still composing with is none of the box's.
		expect(press(input, 'Enter', true)).toEqual({ prevented: false });
		expect(settings.exportImageHeight).toBe(16_000);
		expect(press(input, 'Enter')).toEqual({ prevented: true });
		expect([settings.exportImageHeight, said(), box.classes.has('is-invalid'), focus.blurred]).toEqual([4000, '', false, 1]);
		// Escape puts back what is kept, with nothing said of what was typed.
		input.value = '12';
		input.dispatch('blur');
		expect(said()).toBe('Enter a whole number from 1000 to 16000.');
		expect(press(input, 'Escape')).toEqual({ prevented: true });
		expect([input.value, settings.exportImageHeight, said(), focus.blurred]).toEqual(['4000', 4000, '', 2]);

		// The box left empty asks for no height again, and the rows follow.
		input.value = '';
		input.dispatch('blur');
		expect([settings.exportImageHeight, said(), updates() - before]).toEqual([null, '', 2]);
		expect(shown()).not.toContain('Page numbers');
		// A box the page says holds something that is no number is not an empty one.
		(input as unknown as { validity: { badInput: boolean } }).validity = { badInput: true };
		input.dispatch('blur');
		expect([settings.exportImageHeight, said()]).toEqual([null, 'Enter a whole number from 1000 to 16000.']);
		(input as unknown as { validity: { badInput: boolean } }).validity = { badInput: false };
		input.dispatch('blur');
		expect(said()).toBe('');

		// A row drawn while a height stands opens on it.
		await tab.setControlValue('exportImageHeight', 8000);
		expect(draw().input.value).toBe('8000');
		// Nothing that is no height is kept in its place.
		for (const wrong of [999, 16_001, 2000.5, '4000', undefined, true]) {
			await tab.setControlValue('exportImageHeight', wrong);
			expect(settings.exportImageHeight, String(wrong)).toBe(8000);
		}
		// The height is kept while its row is away, and comes back with it.
		await tab.setControlValue('exportFormat', 'pdf');
		expect(shown()).not.toContain('Image height');
		// A PDF's pages are numbered whatever height stands by for pictures.
		expect(shown().filter((name) => name === 'Page numbers')).toHaveLength(1);
		await tab.setControlValue('exportFormat', 'png');
		expect([settings.exportImageHeight, shown().includes('Image height')]).toEqual([8000, true]);
	});

	it('keeps an author line and a watermark as one line each, offered where a file is read as it is drawn', async () => {
		expect([DEFAULT_SETTINGS.exportWatermark, DEFAULT_SETTINGS.exportAuthor]).toEqual(['', '']);
		const kept = sanitizeSettings({ exportWatermark: '  Draft \n copy ', exportAuthor: '\tA. Writer\t' });
		expect([kept.exportWatermark, kept.exportAuthor]).toEqual(['Draft copy', 'A. Writer']);
		expect(sanitizeSettings({ exportWatermark: 'x'.repeat(200) }).exportWatermark).toBe('x'.repeat(80));
		const none = sanitizeSettings({ exportWatermark: 7, exportAuthor: null });
		expect([none.exportWatermark, none.exportAuthor]).toEqual(['', '']);

		const { tab, settings, shown, row, updates } = exportSection();
		const look = ['Watermark font size', 'Watermark color', 'Watermark opacity', 'Watermark rotation', 'Watermark density'];
		const looks = (): string[] => shown().filter((name) => look.includes(name));
		// Plain text has nowhere to put a mark, and a Word file is its reader's to dress.
		for (const format of ['txt', 'md', 'docx']) {
			await tab.setControlValue('exportFormat', format);
			expect(shown().filter((name) => name === 'Watermark' || name === 'Author attribution'), format).toEqual([]);
		}
		// A page and a picture carry both, the author's line first.
		for (const format of ['pdf', 'png']) {
			await tab.setControlValue('exportFormat', format);
			const names = shown();
			const at = names.indexOf('Author attribution');
			expect(names.slice(at, at + 2), format).toEqual(['Author attribution', 'Watermark']);
			expect(names[at + 2], format).toBe('Whole manuscript');
		}
		// Each is a box of text, kept as it will be drawn.
		expect(row('Author attribution').control).toMatchObject({ type: 'text', key: 'exportAuthor', defaultValue: '' });
		expect(row('Watermark').control).toMatchObject({ type: 'text', key: 'exportWatermark', defaultValue: '' });
		expect([row('Author attribution').desc, row('Watermark').desc]).toEqual([
			'A line at the bottom left of each page or image.',
			'Text tiled across each page or image.',
		]);
		await tab.setControlValue('exportAuthor', '  A.\nWriter ');
		expect(settings.exportAuthor).toBe('A. Writer');
		await tab.setControlValue('exportAuthor', 7);
		expect(settings.exportAuthor).toBe('A. Writer');
		// An author's line brings no row with it.
		expect(looks()).toEqual([]);

		// How a watermark is set stands under it, and only while there is one to set.
		const before = updates();
		await tab.setControlValue('exportWatermark', ' Draft ');
		expect(settings.exportWatermark).toBe('Draft');
		const names = shown();
		const at = names.indexOf('Watermark');
		expect(names.slice(at, at + 6)).toEqual(['Watermark', ...look]);
		// The page is drawn again for the rows that came, once.
		expect(updates() - before).toBe(1);
		// Another word brings no new row, so the box being typed in is left alone.
		await tab.setControlValue('exportWatermark', 'Draft copy');
		expect(updates() - before).toBe(1);
		// Cleared, the rows go with it.
		await tab.setControlValue('exportWatermark', '   ');
		expect([settings.exportWatermark, looks(), updates() - before]).toEqual(['', [], 2]);
		// A watermark kept beside a format that draws none is not offered to be set.
		await tab.setControlValue('exportWatermark', 'Draft');
		expect(looks()).toEqual(look);
		await tab.setControlValue('exportFormat', 'docx');
		expect([settings.exportWatermark, looks()]).toEqual(['Draft', []]);
		await tab.setControlValue('exportFormat', 'pdf');
		expect(looks()).toEqual(look);
	});

	it('sets a watermark on the page’s own slider and in a color well, each with its way back, and saves once the hand rests', async () => {
		expect(exportWatermarkStyle(DEFAULT_SETTINGS)).toEqual({ size: 16, color: '#000000', opacity: 15, rotation: 30, density: 5 });
		// Each measure is kept as the nearest whole number inside its limits, and the color in small letters.
		const kept = sanitizeSettings({
			exportWatermarkSize: 200,
			exportWatermarkColor: '#C0392B',
			exportWatermarkOpacity: 'faint',
			exportWatermarkRotation: -45.4,
			exportWatermarkDensity: 0,
		});
		expect(exportWatermarkStyle(kept)).toEqual({ size: 96, color: '#c0392b', opacity: 15, rotation: -45, density: 1 });
		expect(sanitizeSettings({ exportWatermarkColor: 'red' }).exportWatermarkColor).toBe('#000000');

		const { tab, settings, saves, group, row } = exportSection();
		// The section is marked, for the rules that lay its rows out.
		expect(group().cls).toBe('snowflake-method-export-settings');
		await tab.setControlValue('exportFormat', 'png');
		await tab.setControlValue('exportWatermark', 'Draft');
		const dom = new CorkboardDom();
		type Part = { disabled: boolean; getValue(): unknown; change(value: number): void; click(): void };
		/** A row as the page draws it by hand: its box, and the controls it was given in order. */
		const draw = (name: string): { box: CorkboardElement; parts: Part[] } => {
			const host = dom.container.createDiv();
			const setting = new Setting(host as unknown as HTMLElement).setName(name);
			const drawn = row(name);
			// Drawn by hand, on no control the page declares.
			expect([drawn.control, typeof drawn.render], name).toEqual([undefined, 'function']);
			drawn.render?.(setting);
			const box = host.querySelector('.setting-item');
			if (box === null) throw new Error(`${name} drew no row.`);
			return { box, parts: setting.components as unknown as Part[] };
		};
		const words = (box: CorkboardElement): string | undefined => box.querySelector('.snowflake-method-answer')?.textContent;
		/** The store is asked without being waited on, so a test lets it land. */
		const landed = async (): Promise<void> => {
			await Promise.resolve();
			await Promise.resolve();
			await Promise.resolve();
		};

		// The four measures: where the handle waits, the value in words, a stop
		// along the rail and what it stores, and the way back.
		const measures: [string, keyof SnowflakeSettings, number, string, number, number, string, number][] = [
			['Watermark font size', 'exportWatermarkSize', 8, '16 px', 20, 28, '28 px', 16],
			// The opacity's rail stops at every part in the hundred from five up.
			['Watermark opacity', 'exportWatermarkOpacity', 10, '15%', 32, 37, '37%', 15],
			['Watermark rotation', 'exportWatermarkRotation', 24, '30°', 9, -45, '-45°', 30],
			['Watermark density', 'exportWatermarkDensity', 4, '5', 7, 8, '8', 5],
		];
		for (const [name, key, rest, restWords, stop, value, valueWords, usual] of measures) {
			const { box, parts } = draw(name);
			// The row of a measure, as the typography's rows are: the value in words, the way back, the rail.
			expect(box.classes.has('snowflake-method-presentation-row'), name).toBe(true);
			expect(box.classes.has('snowflake-method-stop-slider-row'), name).toBe(true);
			const [reset, slider] = parts;
			if (reset === undefined || slider === undefined) throw new Error(`${name} has no rail.`);
			expect([slider.getValue(), words(box), reset.disabled], name).toEqual([rest, restWords, true]);
			const soon = saves.soon;
			const now = saves.now;
			slider.change(stop);
			await landed();
			expect([settings[key], words(box), reset.disabled], name).toEqual([value, valueWords, false]);
			// Saved a moment later and not at once, so a drag along the rail is one file and not a file a stop.
			expect([saves.soon - soon, saves.now - now], name).toEqual([1, 0]);
			expect(saves.told[saves.told.length - 1], name).toBe(key);
			reset.click();
			await landed();
			expect([settings[key], words(box), reset.disabled, slider.getValue()], name).toEqual([usual, restWords, true, rest]);
			slider.change(stop);
			await landed();
		}

		// The color: a well as the rails are, after the button that puts the color back.
		const { box, parts } = draw('Watermark color');
		expect(box.classes.has('snowflake-method-color-well-row')).toBe(true);
		const picker = box.querySelector('.snowflake-method-tint-picker');
		const [back] = parts;
		if (picker === null || back === undefined) throw new Error('The color row has no well.');
		expect([picker.value, back.disabled]).toEqual(['#000000', true]);
		// Nothing is kept while the picker turns: a color is kept once it is settled on.
		picker.value = '#C0392B';
		picker.dispatch('input');
		await landed();
		expect(settings.exportWatermarkColor).toBe('#000000');
		const soon = saves.soon;
		const now = saves.now;
		picker.dispatch('change');
		await landed();
		expect([settings.exportWatermarkColor, back.disabled]).toEqual(['#c0392b', false]);
		expect([saves.soon - soon, saves.now - now]).toEqual([1, 0]);

		// What an export goes by is what the rows left.
		expect(exportWatermarkStyle(settings)).toEqual({ size: 28, color: '#c0392b', opacity: 37, rotation: -45, density: 8 });
		back.click();
		await landed();
		expect([settings.exportWatermarkColor, picker.value, back.disabled]).toEqual(['#000000', '#000000', true]);

		// The page keeps nothing that is no measure or no color, whoever asks.
		for (const [key, wrong] of [
			['exportWatermarkSize', 7],
			['exportWatermarkSize', 12.5],
			['exportWatermarkOpacity', 101],
			['exportWatermarkRotation', '30'],
			['exportWatermarkDensity', 0],
			['exportWatermarkColor', 'red'],
		] as const) {
			const held = settings[key];
			await tab.setControlValue(key, wrong);
			expect(settings[key], `${key} ${String(wrong)}`).toBe(held);
		}
		// The words themselves are typed and not dragged, and are written at once as every box of the page is.
		const typed = saves.now;
		await tab.setControlValue('exportWatermark', 'Proof');
		expect(saves.now - typed).toBe(1);
	});

	it('leaves the explorer uncovered until the plugin setting turns immersive mode on', () => {
		expect(DEFAULT_SETTINGS.explorerImmersive).toBe(false);
		expect(sanitizeSettings(undefined).explorerImmersive).toBe(false);
		expect(sanitizeSettings({ explorerImmersive: true }).explorerImmersive).toBe(true);
	});

	it('lists a manuscript in reading order unless told otherwise, in a row right after immersive mode', () => {
		expect(DEFAULT_SETTINGS.explorerReadingOrder).toBe(true);
		expect(sanitizeSettings(undefined).explorerReadingOrder).toBe(true);
		expect(sanitizeSettings({ explorerReadingOrder: false }).explorerReadingOrder).toBe(false);
		expect(sanitizeSettings({ explorerReadingOrder: 'yes' }).explorerReadingOrder).toBe(true);
		const names = settingNames(settingTabFor('en'));
		expect(names[names.indexOf('Immersive mode') + 1]).toBe('Sort manuscript notes in reading order');
	});
});

describe('the screen recording’s section of the settings', () => {
	type Row = {
		name: string;
		desc?: unknown;
		visible?: boolean | (() => boolean);
		render?: unknown;
		control?: {
			type: string;
			key: string;
			options?: Record<string, string>;
			disabled?: boolean | (() => boolean);
			validate?: (value: number) => unknown;
		};
	};

	/** What a row drawn by hand asked of its dropdown: its answers, the one that stands, and whether it is locked. */
	function drawnDropdown(row: Row) {
		const drawn: { options: Record<string, string>; value: string; disabled: boolean; choose: (value: string) => void } = {
			options: {},
			value: '',
			disabled: false,
			choose: () => {},
		};
		const dropdown = {
			addOption: (value: string, label: string) => {
				drawn.options[value] = label;
				return dropdown;
			},
			setValue: (value: string) => {
				drawn.value = value;
				return dropdown;
			},
			setDisabled: (disabled: boolean) => {
				drawn.disabled = disabled;
				return dropdown;
			},
			onChange: (choose: (value: string) => void) => {
				drawn.choose = choose;
				return dropdown;
			},
		};
		const setting = {
			addDropdown: (build: (made: typeof dropdown) => unknown) => {
				build(dropdown);
				return setting;
			},
		};
		(row.render as (given: typeof setting) => void)(setting);
		return drawn;
	}

	function recordingTab(system: RecordingSystem = 'mac', patch: Partial<RecordingPreferences> = {}) {
		const held: {
			preferences: RecordingPreferences;
			state: RecordingState;
			access: 'granted' | 'denied' | 'unknown';
			/** What is known of whether the Mac's recorder films one window alone. */
			filming: boolean | null;
			/** What Obsidian's field for a secret calls when another secret is chosen, once the row is drawn. */
			secretChanged: () => void;
		} = {
			// The choices most of these rows are tested with: a folder outside the vault, the screen
			// Obsidian is on, OBS's own size. What a device starts on has a test of its own.
			preferences: {
				...defaultRecordingPreferences(system),
				location: 'outside',
				scope: 'screen',
				quality: 'original',
				...patch,
			},
			state: { ...IDLE_RECORDING_STATE },
			access: 'granted',
			filming: true,
			secretChanged: () => {},
		};
		const bridge: RecordingSettingsBridge = {
			system: () => system,
			state: () => held.state,
			preferences: () => held.preferences,
			update: (next) => {
				// As the plugin's own does: the choices a recorder runs on stand still while it runs.
				const asking = Object.keys(next).every((key) => key === 'confirm');
				if (held.state.phase !== 'idle' && !asking) return;
				held.preferences = sanitizeRecordingPreferences({ ...held.preferences, ...next }, system);
			},
			storage: () => ({ mode: 'default', path: '/Users/ada/Movies' }),
			defaultVaultFolder: () => 'Snowflake Projects/Snowflake Recordings',
			figures: () => Promise.resolve(null),
			chooseFolder: () => Promise.resolve(),
			openFolder: () => {},
			screenAccess: () => held.access,
			openScreenPrivacy: () => {},
			windowFilming: () => held.filming,
			learnWindowFilming: () => Promise.resolve(held.filming ?? true),
			testObs: () => Promise.resolve({ ok: false, code: 'obs-closed' }),
			mountSecret: (_host, changed) => {
				held.secretChanged = changed;
			},
			openObsDownload: () => {},
		};
		const plugin = {
			settings: { ...DEFAULT_SETTINGS, uiLocale: 'en' },
			recordingSettings: () => bridge,
			localApiSettings: () => null,
		} as unknown as SnowflakeMethodPlugin;
		const tab = new SnowflakeSettingTab({} as never, plugin);
		let updates = 0;
		(tab as unknown as { update: () => void }).update = () => {
			updates += 1;
		};
		/** The section's rows as they stand now, the ones a choice hides left out. */
		const rows = (): Row[] => {
			const groups = tab.getSettingDefinitions() as { heading?: string; items?: Row[] }[];
			const section = groups[groups.length - 1];
			return (section?.items ?? []).filter((row) =>
				typeof row.visible === 'function' ? row.visible() : row.visible !== false,
			);
		};
		const names = (): string[] => rows().map((row) => row.name).filter((name) => name.length > 0);
		const row = (name: string): Row => {
			const found = rows().find((entry) => entry.name === name);
			if (found === undefined) throw new Error(`No row is named ${name}.`);
			return found;
		};
		return { tab, held, rows, names, row, updates: () => updates };
	}

	it('leaves no two of its rows under one key', () => {
		for (const system of ['mac', 'win', 'linux'] as const) {
			expect(repeatedKeys(recordingTab(system).tab), system).toEqual([]);
		}
	});

	it('stands last on the page, and not at all where nothing records', () => {
		const headings = (tab: SnowflakeSettingTab): (string | undefined)[] =>
			tab.getSettingDefinitions().map((group) => (group as { heading?: string }).heading);
		expect(headings(recordingTab().tab).slice(-2)).toEqual(['Export', 'Screen recording']);
		// A phone or a tablet has no bridge to read through.
		expect(headings(settingTabFor('en'))).not.toContain('Screen recording');
	});

	it('says the notes and their switch first, then asks for the recorder, where recordings go and what they show, then what only that recorder needs', () => {
		const { names, held } = recordingTab();
		expect(names()).toEqual([
			'Before you record',
			// The switch for the dialog that says the notes stands right under them.
			'Confirm before recording',
			'Recording tool',
			'Save recordings to',
			'Folder outside the vault',
			'What to record',
			'macOS native',
			'Video quality',
		]);
		held.preferences = { ...held.preferences, tool: 'obs' };
		expect(names()).toEqual([
			'Before you record',
			'Confirm before recording',
			'Recording tool',
			'Save recordings to',
			'Folder outside the vault',
			'What to record',
			'OBS Studio',
			'Set up OBS Studio',
			'Port',
			'Password',
			'Video quality',
			'Test connection',
		]);
	});

	it('shows the folder’s row for the place chosen, the vault’s or the one outside it', () => {
		const { names, tab, held, updates } = recordingTab();
		expect(names()).toContain('Folder outside the vault');
		expect(names()).not.toContain('Folder in the vault');
		void tab.setControlValue('recording.location', 'vault');
		expect(held.preferences.location).toBe('vault');
		expect(names()).toContain('Folder in the vault');
		expect(names()).not.toContain('Folder outside the vault');
		// The rows under a choice follow it at once.
		expect(updates()).toBe(1);
		void tab.setControlValue('recording.location', 'elsewhere');
		expect([held.preferences.location, updates()]).toEqual(['vault', 1]);
	});

	it('offers the Mac’s recorder on a Mac alone, and no choice of recorder where there is one', () => {
		const mac = recordingTab('mac');
		expect(mac.row('Recording tool').control?.options).toEqual({
			native: 'macOS native',
			obs: 'OBS Studio',
		});
		const windows = recordingTab('win');
		expect(windows.names()).not.toContain('Recording tool');
		expect(windows.names()).toContain('OBS Studio');
		expect(windows.names()).not.toContain('macOS native');
	});

	it('starts a device on recordings in the vault, of Obsidian alone, at 1080 lines', () => {
		const { tab, names, row } = recordingTab('mac', { ...defaultRecordingPreferences('mac'), tool: 'obs' });
		expect(tab.getControlValue('recording.location')).toBe('vault');
		expect(names()).toContain('Folder in the vault');
		expect(names()).not.toContain('Folder outside the vault');
		expect(drawnDropdown(row('What to record')).value).toBe('obsidian');
		expect(row('What to record').desc).toBe('The video shows the Obsidian window you are working in.');
		expect(tab.getControlValue('recording.quality')).toBe('1080p');
		// What each declared row goes back to is the same.
		expect(row('Save recordings to').control).toMatchObject({ defaultValue: 'vault' });
		expect(row('Video quality').control).toMatchObject({ defaultValue: '1080p' });
	});

	it('offers what the recorder can show, and falls back to what a device starts on with the recorder that had the choice', () => {
		const { tab, held, row } = recordingTab('mac', { tool: 'obs', scope: 'obs' });
		const withObs = drawnDropdown(row('What to record'));
		expect(withObs.options).toEqual({
			screen: 'Current screen',
			all: 'All screens',
			obsidian: 'Obsidian only',
			obs: 'As set in OBS Studio',
		});
		expect(withObs.value).toBe('obs');
		expect(tab.getControlValue('recording.scope')).toBe('obs');
		void tab.setControlValue('recording.tool', 'native');
		// A scope only OBS has goes back with it to the one a device starts on: Obsidian alone.
		expect([held.preferences.tool, held.preferences.scope]).toEqual(['native', 'obsidian']);
		const withMac = drawnDropdown(row('What to record'));
		expect(withMac.options).toEqual({
			screen: 'Current screen',
			all: 'All screens',
			obsidian: 'Obsidian only',
		});
		expect(withMac.value).toBe('obsidian');
		void tab.setControlValue('recording.scope', 'obs');
		expect(held.preferences.scope).toBe('obsidian');
	});

	it('draws what to record by hand, so the line under it follows the choice made in it', () => {
		// The page never draws a declared control again while it holds the
		// keyboard, and this row's line speaks of its own choice.
		const { held, row, updates } = recordingTab();
		const scope = row('What to record');
		expect(scope.control).toBeUndefined();
		expect(scope.desc).toBe('Records the screen Obsidian is on.');
		drawnDropdown(scope).choose('all');
		expect(held.preferences.scope).toBe('all');
		// The page is asked to draw again, and the row's new words are ready for it.
		expect(updates()).toBe(1);
		expect(row('What to record').desc).toBe('Each screen is saved as a file of its own.');
		// An answer the recorder has not is not kept.
		drawnDropdown(row('What to record')).choose('obs');
		expect([held.preferences.scope, updates()]).toEqual(['all', 1]);
	});

	it('says under the choice what it comes to with the recorder chosen', () => {
		const { tab, row } = recordingTab();
		expect(row('What to record').desc).toBe('Records the screen Obsidian is on.');
		void tab.setControlValue('recording.scope', 'all');
		expect(row('What to record').desc).toBe('Each screen is saved as a file of its own.');
		void tab.setControlValue('recording.scope', 'obsidian');
		expect(row('What to record').desc).toBe('Each Obsidian window is saved as a file of its own.');
		void tab.setControlValue('recording.tool', 'obs');
		expect(row('What to record').desc).toBe('The video shows the Obsidian window you are working in.');
		// A choice only OBS has is spoken of too, never the screen's line in its place.
		void tab.setControlValue('recording.scope', 'obs');
		expect(row('What to record').desc).toBe('Records what OBS Studio’s current scene shows.');
	});

	it('says what macOS has not allowed only with the Mac’s recorder, and only until it is', () => {
		const { names, held } = recordingTab();
		expect(names()).not.toContain('Open system settings');
		held.access = 'denied';
		expect(names()).toContain('Open system settings');
		held.preferences = { ...held.preferences, tool: 'obs' };
		// With OBS it is OBS that macOS must allow, and OBS asks for itself.
		expect(names()).not.toContain('Open system settings');
	});

	it('reads and keeps each choice through the plugin, never in the vault’s own settings', () => {
		const { tab, held } = recordingTab('mac', { tool: 'obs' });
		expect(tab.getControlValue('recording.tool')).toBe('obs');
		expect(tab.getControlValue('recording.location')).toBe('outside');
		expect(tab.getControlValue('recording.quality')).toBe('original');
		expect(tab.getControlValue('recording.obsPort')).toBe(4455);
		expect(tab.getControlValue('recording.nothing')).toBeUndefined();
		void tab.setControlValue('recording.quality', '720p');
		void tab.setControlValue('recording.obsPort', 4460);
		expect([held.preferences.quality, held.preferences.obsPort]).toEqual(['720p', 4460]);
		// Nothing out of range is kept.
		for (const port of [0, 70000, 4455.5, '4460']) void tab.setControlValue('recording.obsPort', port);
		void tab.setControlValue('recording.quality', '4k');
		expect([held.preferences.quality, held.preferences.obsPort]).toEqual(['720p', 4460]);
		// None of it is one of the settings that travel with the vault.
		expect(Object.keys(DEFAULT_SETTINGS).some((key) => key.toLowerCase().includes('record'))).toBe(false);
	});

	it('forgets the look at OBS when its port or its password changes, and draws the page again only where an answer showed', () => {
		const { tab, held, row, updates } = recordingTab('mac', { tool: 'obs' });
		const memory = (tab as unknown as { recordingMemory: RecordingSettingsMemory }).recordingMemory;
		const answer: ObsProbe = { ok: true, version: '33.0.1', picture: null, problem: null };
		// No answer showing: a port typed figure by figure draws nothing again.
		void tab.setControlValue('recording.obsPort', 4460);
		void tab.setControlValue('recording.obsPort', 4461);
		expect([memory.probe, memory.stamp, updates()]).toEqual([null, 2, 0]);
		// An answer showing is for the old port: it goes, and the page is drawn once to say so.
		memory.probe = answer;
		void tab.setControlValue('recording.obsPort', 4462);
		void tab.setControlValue('recording.obsPort', 4463);
		expect([memory.probe, held.preferences.obsPort, updates()]).toEqual([null, 4463, 1]);
		// Another secret chosen for the password does the same: the answer was for the old one.
		const password = { settingEl: { addClass: () => {} }, controlEl: {} };
		(row('Password').render as (given: typeof password) => void)(password);
		memory.probe = answer;
		const stamp = memory.stamp;
		held.secretChanged();
		expect([memory.probe, memory.stamp, updates()]).toEqual([null, stamp + 1, 2]);
		// How sharp the picture is has no part in the look, and leaves its answer standing.
		memory.probe = answer;
		void tab.setControlValue('recording.quality', '720p');
		expect([memory.probe, updates()]).toEqual([answer, 2]);
	});

	it('counts what the recordings’ folder holds afresh each time the page is opened', () => {
		const { tab } = recordingTab('mac', { location: 'vault' });
		const memory = (tab as unknown as { recordingMemory: RecordingSettingsMemory }).recordingMemory;
		memory.figures = { key: 'Proof\n0', counted: Promise.resolve({ files: 2, bytes: 5 }) };
		// The page is left: the count is let go with it.
		const page = tab as unknown as { containerEl: unknown; hide: () => void };
		page.containerEl = { win: { clearTimeout: () => {} }, removeClass: () => {} };
		page.hide();
		expect(memory.figures).toBeNull();
	});

	it('names a port out of range in the row itself', () => {
		const { row } = recordingTab('mac', { tool: 'obs' });
		const validate = row('Port').control?.validate;
		expect(validate?.(4455)).toBeUndefined();
		for (const port of [0, 65536, 4455.5]) expect(validate?.(port), String(port)).toBe('Enter a port between 1 and 65535.');
	});

	it('holds every choice still while a recording runs', () => {
		const { tab, held, rows } = recordingTab('mac', { tool: 'obs' });
		// Every choice the recorder is started with. Whether to be asked first is no such choice.
		const locked = (): boolean[] =>
			rows()
				.filter((row) => row.control !== undefined && row.name !== 'Confirm before recording')
				.map((row) => (typeof row.control?.disabled === 'function' ? row.control.disabled() : row.control?.disabled === true));
		const scope = (): boolean => drawnDropdown(rows().find((row) => row.name === 'What to record') as Row).disabled;
		expect([...locked(), scope()]).toEqual([false, false, false, false, false]);
		held.state = { ...held.state, phase: 'recording' };
		expect([...locked(), scope()]).toEqual([true, true, true, true, true]);
		// And a change that reaches the page all the same is not kept.
		void tab.setControlValue('recording.tool', 'native');
		void tab.setControlValue('recording.location', 'vault');
		expect([held.preferences.tool, held.preferences.location]).toEqual(['obs', 'outside']);
	});

	it('offers OBS’s own size first, then the full size and the three it can be held to', () => {
		const { row, tab, held } = recordingTab('mac', { tool: 'obs' });
		expect(row('Video quality').control?.options).toEqual({
			original: 'As set in OBS Studio',
			full: 'Native',
			'1440p': '2K',
			'1080p': '1080p',
			'720p': '720p',
		});
		expect(Object.keys(row('Video quality').control?.options ?? {})).toEqual(['original', 'full', '1440p', '1080p', '720p']);
		for (const quality of ['full', '1440p'] as const) {
			void tab.setControlValue('recording.quality', quality);
			expect(held.preferences.quality).toBe(quality);
		}
	});

	it('has a switch for the dialog before a recording, which the dialog’s own box turns off', () => {
		const { row, tab, held } = recordingTab();
		const asked = row('Confirm before recording');
		expect(asked.control).toMatchObject({ type: 'toggle', key: 'recording.confirm' });
		expect(asked.desc).toBe('Show these notes before each recording starts.');
		expect(tab.getControlValue('recording.confirm')).toBe(true);
		// The box in the dialog, ticked: the choices no longer ask, and the switch shows it.
		held.preferences = { ...held.preferences, confirm: false };
		expect(tab.getControlValue('recording.confirm')).toBe(false);
		// Turned on again here, and only by a plain yes or no.
		void tab.setControlValue('recording.confirm', true);
		expect(held.preferences.confirm).toBe(true);
		void tab.setControlValue('recording.confirm', 'no');
		expect(held.preferences.confirm).toBe(true);
		// It is no choice the recorder runs on: it may change while one records.
		held.state = { ...held.state, phase: 'recording' };
		void tab.setControlValue('recording.confirm', false);
		expect(held.preferences.confirm).toBe(false);
		expect(asked.control?.disabled).toBeUndefined();
	});

	it('finds the notes when the page is searched, though the row draws them itself', () => {
		const { row } = recordingTab();
		const notes = row('Before you record');
		expect(typeof notes.render).toBe('function');
		expect(String(notes.desc)).toContain('claims AI wrote your novel');
		expect(String(notes.desc)).toContain('Watch it yourself before you share it.');
	});
});

describe('the local API’s section of the settings', () => {
	type Row = {
		name: string;
		desc?: unknown;
		render?: unknown;
		control?: {
			type: string;
			key: string;
			defaultValue?: unknown;
			options?: Record<string, string>;
			min?: number;
			max?: number;
			validate?: (value: number) => unknown;
		};
	};

	function localApiTab(
		start: Partial<LocalApiPreferences> = {},
		standing: Promise<void> = Promise.resolve(),
		/** Whether Obsidian's own command line interface is on, as the app says it. */
		commandLine: { on: boolean | null } = { on: true },
	) {
		const held: { preferences: LocalApiPreferences; patches: Partial<LocalApiPreferences>[] } = {
			preferences: { ...DEFAULT_LOCAL_API_PREFERENCES, ...start },
			patches: [],
		};
		const bridge: LocalApiSettingsBridge = {
			preferences: () => held.preferences,
			update: (patch) => {
				held.patches.push(patch);
				held.preferences = { ...held.preferences, ...patch };
				// Settles when the listener stands as chosen, which takes a moment.
				return standing;
			},
			status: () => ({ state: 'off' }),
			token: () => null,
			renewToken: () => Promise.resolve('declined'),
			retry: () => Promise.resolve(),
			obsidianCommandLine: () => commandLine.on,
			openObsidianCommandLine: () => undefined,
		};
		const plugin = {
			settings: { ...DEFAULT_SETTINGS, uiLocale: 'en' },
			recordingSettings: () => null,
			localApiSettings: () => bridge,
		} as unknown as SnowflakeMethodPlugin;
		const tab = new SnowflakeSettingTab({} as never, plugin);
		let updates = 0;
		(tab as unknown as { update: () => void }).update = () => {
			updates += 1;
		};
		const rows = (): Row[] => {
			const groups = tab.getSettingDefinitions() as { heading?: string; items?: Row[] }[];
			return groups[groups.length - 1]?.items ?? [];
		};
		const row = (name: string): Row => {
			const found = rows().find((entry) => entry.name === name);
			if (found === undefined) throw new Error(`No row is named ${name}.`);
			return found;
		};
		return { tab, held, rows, row, updates: () => updates };
	}

	it('leaves no two of its rows under one key', () => {
		expect(repeatedKeys(localApiTab().tab)).toEqual([]);
		expect(repeatedKeys(localApiTab({ http: true, cli: true }).tab)).toEqual([]);
	});

	it('stands last on the page, and not at all where nothing can listen', () => {
		const headings = (tab: SnowflakeSettingTab): (string | undefined)[] =>
			tab.getSettingDefinitions().map((group) => (group as { heading?: string }).heading);
		expect(headings(localApiTab().tab).slice(-2)).toEqual(['Export', 'Local API']);
		// A phone or a tablet has no bridge to read through.
		expect(headings(settingTabFor('en'))).not.toContain('Local API');
	});

	it('says what it is first, then where it stands, its switch and its port, how far a caller may go, the token and the command line', () => {
		expect(
			localApiTab()
				.rows()
				.map((row) => row.name)
				.filter((name) => name.length > 0),
		).toEqual(['About', 'Status', 'Enable local API', 'Port', 'Access', 'Access token', 'Command line bridge', 'Open general settings']);
	});

	it('warns right under the bridge’s switch while it is on and Obsidian’s own command line is not', async () => {
		const app = { on: false as boolean | null };
		const { tab, rows, row } = localApiTab({}, Promise.resolve(), app);
		const warning = (): Row => row('Open general settings');
		const shown = (): boolean => {
			const visible = (warning() as unknown as { visible?: () => boolean }).visible;
			return typeof visible === 'function' && visible();
		};
		// It is the row after the switch it is about, and the last of the section.
		expect(rows().map((entry) => entry.name).slice(-2)).toEqual(['Command line bridge', 'Open general settings']);
		// The bridge starts off, and an author who has not switched it on is told nothing.
		expect(shown()).toBe(false);
		await tab.setControlValue('localApi.cli', true);
		expect(shown()).toBe(true);
		// Switched on in Obsidian's own settings, the warning goes when the page is next drawn.
		app.on = true;
		expect(shown()).toBe(false);
		app.on = false;
		await tab.setControlValue('localApi.cli', false);
		expect(shown()).toBe(false);
	});

	it('says each choice in one line', () => {
		const { rows } = localApiTab();
		for (const name of ['Port', 'Access', 'Access token', 'Command line bridge']) {
			const row = rows().find((entry) => entry.name === name) as unknown as { desc?: unknown };
			expect(typeof row.desc, name).toBe('string');
			expect(row.desc, name).not.toContain('\n');
		}
	});

	it('says nothing under the switch, whose name is the whole of it', () => {
		const row = localApiTab().row('Enable local API') as unknown as { desc?: unknown };
		expect(row.desc).toBeUndefined();
	});

	it('promises nothing of where a caller sends what it reads, and names no kind of caller', () => {
		const about = localApiTab()
			.rows()
			.find((entry) => entry.name === 'About') as unknown as { desc?: string };
		expect(about.desc).toBe(
			'Lets other programs on this computer read and write your Snowflake projects. ' +
				'Give the access token only to programs you trust.',
		);
		expect(about.desc).not.toMatch(/AI|agent|internet/iu);
	});

	it('starts with everything closed: no listener, no command line, and reading only', () => {
		const { tab, row } = localApiTab();
		expect(tab.getControlValue('localApi.http')).toBe(false);
		expect(tab.getControlValue('localApi.cli')).toBe(false);
		expect(tab.getControlValue('localApi.access')).toBe('read');
		expect(tab.getControlValue('localApi.port')).toBe(27125);
		expect(row('Enable local API').control?.defaultValue).toBe(false);
		expect(row('Command line bridge').control?.defaultValue).toBe(false);
		expect(row('Access').control?.defaultValue).toBe('read');
		expect(tab.getControlValue('localApi.nonsense')).toBeUndefined();
	});

	it('offers the three levels, least first', () => {
		expect(localApiTab().row('Access').control?.options).toEqual({
			read: 'Read only',
			write: 'Read and write',
			delete: 'Read, write and delete',
		});
		expect(Object.keys(localApiTab().row('Access').control?.options ?? {})).toEqual(['read', 'write', 'delete']);
	});

	it('reads and keeps each choice through the plugin, never in the vault’s own settings', async () => {
		const { tab, held } = localApiTab();
		await tab.setControlValue('localApi.http', true);
		await tab.setControlValue('localApi.port', 31999);
		await tab.setControlValue('localApi.access', 'write');
		await tab.setControlValue('localApi.cli', true);
		expect(held.patches).toEqual([{ http: true }, { port: 31999 }, { access: 'write' }, { cli: true }]);
		expect(held.preferences).toEqual({ http: true, port: 31999, access: 'write', cli: true });
		expect(Object.keys(DEFAULT_SETTINGS).filter((key) => /api/iu.test(key))).toEqual([]);
	});

	it('keeps nothing that is not a choice', async () => {
		const { tab, held } = localApiTab();
		await tab.setControlValue('localApi.http', 'yes');
		await tab.setControlValue('localApi.port', 80);
		await tab.setControlValue('localApi.port', 27125.5);
		await tab.setControlValue('localApi.access', 'admin');
		await tab.setControlValue('localApi.cli', 1);
		await tab.setControlValue('localApi.nonsense', true);
		expect(held.patches).toEqual([]);
	});

	it('draws the page again once the listener stands as chosen, so the status says what came of it', async () => {
		let stand: () => void = () => {};
		const standing = new Promise<void>((resolve) => {
			stand = resolve;
		});
		const { tab, updates } = localApiTab({}, standing);
		await tab.setControlValue('localApi.http', true);
		await Promise.resolve();
		expect(updates()).toBe(0);
		stand();
		await standing;
		await Promise.resolve();
		expect(updates()).toBe(1);
	});

	it('names a port out of range in the row itself', () => {
		const port = localApiTab().row('Port').control;
		expect([port?.min, port?.max]).toEqual([1024, 65535]);
		expect(port?.validate?.(27125)).toBeUndefined();
		expect(port?.validate?.(80)).toBe('Enter a port between 1024 and 65535.');
		expect(port?.validate?.(70000)).toBe('Enter a port between 1024 and 65535.');
	});
});
