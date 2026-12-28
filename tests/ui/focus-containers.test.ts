// @vitest-environment happy-dom
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// The real plugin marks a workspace built of plain boxes; nothing of
// Obsidian's is reached beyond what the module needs to load.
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

import SnowflakeMethodPlugin from '../../src/main';
import { SnowflakeDashboardView } from '../../src/ui/dashboard-view';
import { SnowflakeManuscriptView } from '../../src/ui/manuscript-view';
import { installObsidianDom } from '../helpers/obsidian-dom';

const HOLDS_PAGE = 'snowflake-method-holds-page';
const HOLDS_DASHBOARD = 'snowflake-method-holds-dashboard';

interface Marker {
	markModeContainers(note: { containerEl: HTMLElement } | null): void;
	unmarkModeContainers(): void;
}

/** One pane of the workspace: its split, its tab group, its leaf and the view in the leaf. */
interface Pane {
	split: HTMLElement;
	tabs: HTMLElement;
	leaf: HTMLElement;
	view: HTMLElement;
}

function pane(under: HTMLElement): Pane {
	const tabs = under.createDiv({ cls: 'workspace-tabs' });
	const leaf = tabs.createDiv({ cls: 'workspace-leaf' });
	const view = leaf.createDiv({ cls: 'workspace-leaf-content' });
	return { split: under, tabs, leaf, view };
}

/** A stream standing in a pane, as the plugin tells a stream from any other view. */
const streamIn = (at: Pane): object =>
	Object.assign(Object.create(SnowflakeManuscriptView.prototype) as object, { containerEl: at.view });

/** A dashboard standing in a pane, told from any other view the same way. */
const dashboardIn = (at: Pane): object =>
	Object.assign(Object.create(SnowflakeDashboardView.prototype) as object, { containerEl: at.view });

/**
 * A window with a main area of two panes and a sidebar of one, and a plugin
 * that knows which views stand where.
 */
function workspace() {
	const frame = document.body.createDiv({ cls: 'workspace' });
	const main = frame.createDiv({ cls: 'workspace-split mod-vertical mod-root' });
	const side = frame.createDiv({ cls: 'workspace-split mod-horizontal mod-right-split' });
	const mainSplit = {};
	const sideSplit = {};
	const windowSplit = {};
	const first = pane(main);
	const second = pane(main);
	const docked = pane(side);
	const leaves: { view: object; getRoot(): object }[] = [];
	const marker = Object.create(SnowflakeMethodPlugin.prototype) as Marker;
	Object.assign(marker, {
		app: {
			workspace: {
				containerEl: { doc: document },
				rootSplit: mainSplit,
				iterateAllLeaves: (each: (leaf: { view: object; getRoot(): object }) => void) => {
					leaves.forEach(each);
				},
			},
		},
	});
	return {
		marker,
		first,
		second,
		docked,
		side,
		main,
		/** Stands a view in the main area, in the sidebar or in a window of its own. */
		stand: (view: object, where: 'main' | 'side' | 'window'): void => {
			const root = { main: mainSplit, side: sideSplit, window: windowSplit }[where];
			leaves.push({ view, getRoot: () => root });
		},
	};
}

const marked = (...boxes: HTMLElement[]): boolean[] => boxes.map((box) => box.classList.contains(HOLDS_PAGE));

/** How many boxes of a window still carry either mark. */
const marksIn = (doc: Document): number => doc.querySelectorAll(`.${HOLDS_PAGE}, .${HOLDS_DASHBOARD}`).length;

/**
 * Focus mode tells the page being written from everything around it by a
 * class on the page's leaf, and on the tab group and splits above it.
 */
describe('the leaf that holds the page being written', () => {
	beforeAll(() => {
		installObsidianDom(window);
	});

	beforeEach(() => {
		document.body.replaceChildren();
	});

	it('is every stream in the main area while no note of a project is in front', () => {
		const { marker, first, second, stand } = workspace();
		stand(streamIn(first), 'main');
		stand({ containerEl: second.view }, 'main');
		marker.markModeContainers(null);
		expect(marked(first.leaf, first.tabs)).toEqual([true, true]);
		// A tab of something else holds no page.
		expect(marked(second.leaf, second.tabs)).toEqual([false, false]);
	});

	it('is never a stream in a sidebar, which steps back and comes back with its sidebar', () => {
		const { marker, first, docked, side, stand } = workspace();
		stand(streamIn(first), 'main');
		stand(streamIn(docked), 'side');
		marker.markModeContainers(null);
		expect(marked(first.leaf)).toEqual([true]);
		// Marked, its header, its bar and its margins were faded a second time
		// inside a sidebar that is faded whole already.
		expect(marked(docked.leaf, docked.tabs, side)).toEqual([false, false, false]);
	});

	it('is not a stream in a sidebar even where no stream stands in the main area', () => {
		const { marker, first, docked, side, stand } = workspace();
		stand({ containerEl: first.view }, 'main');
		stand(streamIn(docked), 'side');
		marker.markModeContainers(null);
		expect(marked(first.leaf, docked.leaf, docked.tabs, side)).toEqual([false, false, false, false]);
	});

	it('is the note of a project in front and no stream beside it', () => {
		const { marker, first, second, stand } = workspace();
		stand(streamIn(first), 'main');
		const note = { containerEl: second.view };
		stand(note, 'main');
		marker.markModeContainers(note);
		expect(marked(first.leaf, second.leaf, second.tabs)).toEqual([false, true, true]);
	});

	it('follows the leaves as they move: a mark laid before is swept first', () => {
		const { marker, first, docked, stand } = workspace();
		// A mark left on a sidebar's leaf by an earlier sweep.
		docked.leaf.classList.add(HOLDS_PAGE);
		stand(streamIn(first), 'main');
		stand(streamIn(docked), 'side');
		marker.markModeContainers(null);
		expect(marked(first.leaf, docked.leaf)).toEqual([true, false]);
	});
});

/**
 * The marks are laid on the app's own leaves, tab groups and splits, which
 * stay when the plugin is switched off. It takes them off as it goes.
 */
describe('the marks when the plugin is switched off', () => {
	beforeAll(() => {
		installObsidianDom(window);
	});

	beforeEach(() => {
		document.body.replaceChildren();
	});

	it('are taken off the page\u2019s containers and off a dashboard\u2019s leaf', () => {
		const { marker, first, second, main, stand } = workspace();
		stand(streamIn(first), 'main');
		stand(dashboardIn(second), 'main');
		marker.markModeContainers(null);
		expect(marked(first.leaf, first.tabs)).toEqual([true, true]);
		expect(second.leaf.classList.contains(HOLDS_DASHBOARD)).toBe(true);
		marker.unmarkModeContainers();
		expect(marksIn(document)).toBe(0);
		// Only the marks go: the boxes are the app's and stand as they stood.
		expect(main.querySelectorAll('.workspace-leaf').length).toBe(2);
	});

	it('are taken off a dashboard\u2019s leaf in a window of its own', () => {
		const { marker, first, stand } = workspace();
		const other = document.implementation.createHTMLDocument('');
		const apart = pane(other.body.createDiv({ cls: 'workspace-split mod-vertical mod-root' }));
		stand(streamIn(first), 'main');
		stand(dashboardIn(apart), 'window');
		marker.markModeContainers(null);
		// A dashboard is marked wherever it stands, and a pass over the main
		// window never reaches this one.
		expect(apart.leaf.classList.contains(HOLDS_DASHBOARD)).toBe(true);
		marker.unmarkModeContainers();
		expect([marksIn(document), marksIn(other)]).toEqual([0, 0]);
	});

	it('are taken off the main window though no leaf is left to lead there', () => {
		const { marker, first } = workspace();
		first.leaf.classList.add(HOLDS_PAGE, HOLDS_DASHBOARD);
		first.tabs.classList.add(HOLDS_PAGE);
		marker.unmarkModeContainers();
		expect(marksIn(document)).toBe(0);
	});
});
