// @vitest-environment happy-dom

import { beforeAll, describe, expect, it, vi } from 'vitest';

import {
	DEFAULT_MANUSCRIPT_PRESENTATION,
	PRESENTATION_PROPERTIES,
	TITLE_ALIGNED_CLASS,
	type ManuscriptPresentation,
} from '../../src/domain';
import { SnowflakeManuscriptView } from '../../src/ui/manuscript-view';
import { installObsidianDom } from '../helpers/obsidian-dom';

vi.mock('obsidian', async (importOriginal) => {
	const runtime = await importOriginal<typeof import('../helpers/obsidian-runtime')>();
	return { ...runtime, ItemView: class {} };
});

/**
 * Where the stream's titles sit is said only on a page that wears a class
 * for it, which the view puts on the page with the rest of the dress. A
 * page whose titles were left where they were wears none, so a theme that
 * centres its headings goes on centring them.
 */
describe('the stream\'s titles', () => {
	beforeAll(() => {
		installObsidianDom(window);
	});

	it('marks the page once the titles are moved, and takes the mark off when they are put back', () => {
		const view = Object.create(SnowflakeManuscriptView.prototype) as SnowflakeManuscriptView;
		const containerEl = document.body.createDiv();
		const contentEl = containerEl.createDiv();
		const worn: { look: ManuscriptPresentation } = { look: { ...DEFAULT_MANUSCRIPT_PRESENTATION } };
		Object.assign(view, {
			contentEl,
			containerEl,
			// A page not yet built: the dress is worn all the same.
			streamEl: null,
			editingPath: null,
			presentationShape: '',
			presentationPanel: null,
			host: { manuscriptWindowSettings: () => ({ presentation: worn.look }) },
		});
		const said = (): string => containerEl.style.getPropertyValue(PRESENTATION_PROPERTIES.titleAlign);

		view.applyPresentation();
		expect(contentEl.classList.contains(TITLE_ALIGNED_CLASS)).toBe(false);
		expect(said()).toBe('');

		for (const titleAlign of ['center', 'end'] as const) {
			worn.look = { ...worn.look, titleAlign };
			view.applyPresentation();
			expect(contentEl.classList.contains(TITLE_ALIGNED_CLASS)).toBe(true);
			expect(said()).toBe(titleAlign);
		}

		// Where the text sits is no word about the titles.
		worn.look = { ...worn.look, titleAlign: 'start', textAlign: 'center' };
		view.applyPresentation();
		expect(contentEl.classList.contains(TITLE_ALIGNED_CLASS)).toBe(false);
		expect(said()).toBe('');
	});
});
