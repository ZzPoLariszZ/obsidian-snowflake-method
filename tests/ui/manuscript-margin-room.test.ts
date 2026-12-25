// @vitest-environment happy-dom

import { beforeAll, describe, expect, it, vi } from 'vitest';

import { DEFAULT_MANUSCRIPT_PRESENTATION, type ManuscriptPresentation } from '../../src/domain';
import { RAIL_TIGHT_MARGIN, marginIsTight } from '../../src/ui/margin-room';
import { SnowflakeManuscriptView } from '../../src/ui/manuscript-view';
import { installObsidianDom } from '../helpers/obsidian-dom';

vi.mock('obsidian', async (importOriginal) => {
	const runtime = await importOriginal<typeof import('../helpers/obsidian-runtime')>();
	return { ...runtime, ItemView: class {} };
});

/** A stream that stands no wheel of chapters and draws no milestone: the rail's room alone is asked about here. */
const withoutWheel = {
	host: {
		manuscriptWindowSettings: () => ({ contents: false, milestones: { enabled: false } }),
	},
	contents: null,
	contentsMargin: null,
	contentsToggle: null,
};

/**
 * The view's margin measuring over its prototype: a stream this wide around
 * a column that wide, the milestones always fitting.
 */
const measure = (streamWidth: number, columnWidth: number): HTMLElement => {
	const view = Object.create(SnowflakeManuscriptView.prototype) as SnowflakeManuscriptView;
	const contentEl = document.body.createDiv();
	const streamEl = contentEl.createDiv();
	Object.defineProperty(streamEl, 'clientWidth', { value: streamWidth });
	const column = streamEl.createDiv();
	Object.defineProperty(column, 'offsetWidth', { value: columnWidth });
	Object.assign(view, {
		contentEl,
		streamEl,
		mounted: new Map([['50/one.md', { el: column }]]),
		milestonesFit: () => true,
		...withoutWheel,
	});
	(view as unknown as { syncMarginRoom(): void }).syncMarginRoom();
	return contentEl;
};

describe('the margin\'s room', () => {
	beforeAll(() => {
		installObsidianDom(window);
	});

	it('is tight under the floor plus the rail\'s room, and not at it', () => {
		expect(marginIsTight(RAIL_TIGHT_MARGIN - 1)).toBe(true);
		expect(marginIsTight(RAIL_TIGHT_MARGIN)).toBe(false);
	});

	it('publishes the margin on the pane and holds the rail back only under the threshold', () => {
		// A tablet in portrait around the narrowest column: room for a
		// narrower card, which the full card's threshold used to refuse.
		const tablet = measure(820, 368);
		expect(tablet.style.getPropertyValue('--snowflake-method-margin-room')).toBe('226px');
		expect(tablet.classList.contains('is-revision-tight')).toBe(false);
		// A phone: the column fills the pane but for a sliver.
		const phone = measure(390, 368);
		expect(phone.style.getPropertyValue('--snowflake-method-margin-room')).toBe('11px');
		expect(phone.classList.contains('is-revision-tight')).toBe(true);
		// A margin that splits a pixel is read down, so a card never asks for
		// a pixel the margin does not have.
		expect(measure(821, 368).style.getPropertyValue('--snowflake-method-margin-room')).toBe('226px');
	});

	it('is asked again when a change of dress moves the column', () => {
		// The pane stays as wide as it was, so no resize will ever say that the
		// column in it has changed: the dress has to ask for itself.
		const view = Object.create(SnowflakeManuscriptView.prototype) as SnowflakeManuscriptView;
		const contentEl = document.body.createDiv();
		const streamEl = contentEl.createDiv();
		Object.defineProperty(streamEl, 'clientWidth', { value: 1000 });
		const column = streamEl.createDiv();
		const laid = { column: 960 };
		Object.defineProperty(column, 'offsetWidth', { get: () => laid.column });
		const worn: { look: ManuscriptPresentation } = {
			look: { ...DEFAULT_MANUSCRIPT_PRESENTATION, contentWidth: 896 },
		};
		const asked: string[] = [];
		Object.assign(view, {
			contentEl,
			containerEl: contentEl,
			streamEl,
			mounted: new Map([['50/one.md', { el: column, rail: {}, editor: null }]]),
			milestonesFit: () => true,
			editingPath: null,
			presentationShape: '',
			presentationPanel: null,
			contentsShown: false,
			holdView: () => () => undefined,
			settleLook: () => undefined,
			syncSegmentRail: () => {
				asked.push('rail');
			},
			publishMarginCards: () => {
				asked.push('cards');
			},
			...withoutWheel,
			host: {
				manuscriptWindowSettings: () => ({
					contents: false,
					milestones: { enabled: false },
					presentation: worn.look,
				}),
			},
		});
		const room = (): string => contentEl.style.getPropertyValue('--snowflake-method-margin-room');

		view.applyPresentation();
		expect(room()).toBe('20px');
		expect(contentEl.classList.contains('is-revision-tight')).toBe(true);
		// Every card is brought level with words the dress has just moved, and
		// the sidebar is told what the rails now hold.
		expect(asked).toEqual(['rail', 'cards']);

		// A column of the narrowest width leaves the margins most of the pane.
		worn.look = { ...worn.look, contentWidth: 120 };
		laid.column = 184;
		view.applyPresentation();
		expect(room()).toBe('408px');
		expect(contentEl.classList.contains('is-revision-tight')).toBe(false);
		expect(asked).toEqual(['rail', 'cards', 'rail', 'cards']);

		// And a wider one takes the room back, so no card is left over the prose.
		worn.look = { ...worn.look, contentWidth: 896 };
		laid.column = 960;
		view.applyPresentation();
		expect(room()).toBe('20px');
		expect(contentEl.classList.contains('is-revision-tight')).toBe(true);

		// The dress the page already wears asks nothing.
		asked.length = 0;
		view.applyPresentation();
		expect(asked).toEqual([]);
	});

	it('is asked again as the sheet under the text comes or goes, and not when told the same again', () => {
		// The counts beside the column stand further out beside a sheet, and
		// the pane is as wide as it was: the page has to be told.
		const view = Object.create(SnowflakeManuscriptView.prototype) as SnowflakeManuscriptView;
		const contentEl = document.body.createDiv();
		const asked: string[] = [];
		const inner = view as unknown as { milestoneReach: number };
		Object.assign(view, {
			contentEl,
			containerEl: contentEl,
			sheet: false,
			milestoneReach: 44,
			syncMargins: () => {
				asked.push('margins');
			},
		});
		// No sheet is what a page starts with.
		view.sheetDrawn(false);
		expect(asked).toEqual([]);
		expect(inner.milestoneReach).toBe(44);
		view.sheetDrawn(true);
		expect(asked).toEqual(['margins']);
		// The lane the wheel leaves the counts starts over with them.
		expect(inner.milestoneReach).toBe(0);
		inner.milestoneReach = 62;
		view.sheetDrawn(true);
		expect(asked).toEqual(['margins']);
		expect(inner.milestoneReach).toBe(62);
		view.sheetDrawn(false);
		expect(asked).toEqual(['margins', 'margins']);
		expect(inner.milestoneReach).toBe(0);
		// A page put away measures nothing now, and asks when it is shown.
		contentEl.hidden = true;
		inner.milestoneReach = 62;
		view.sheetDrawn(true);
		expect(asked).toEqual(['margins', 'margins']);
		expect(inner.milestoneReach).toBe(0);
	});

	it('reads an empty stream as having no margin at all', () => {
		const view = Object.create(SnowflakeManuscriptView.prototype) as SnowflakeManuscriptView;
		const contentEl = document.body.createDiv();
		Object.assign(view, {
			contentEl,
			streamEl: contentEl.createDiv(),
			mounted: new Map(),
			milestonesFit: () => true,
			...withoutWheel,
		});
		(view as unknown as { syncMarginRoom(): void }).syncMarginRoom();
		expect(contentEl.style.getPropertyValue('--snowflake-method-margin-room')).toBe('0px');
		expect(contentEl.classList.contains('is-revision-tight')).toBe(true);
	});
});
