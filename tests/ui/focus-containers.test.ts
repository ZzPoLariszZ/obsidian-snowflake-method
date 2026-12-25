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
import { SnowflakeManuscriptView } from '../../src/ui/manuscript-view';
import { installObsidianDom } from '../helpers/obsidian-dom';

const HOLDS_PAGE = 'snowflake-method-holds-page';

interface Marker {
	markModeContainers(note: { containerEl: HTMLElement } | null): void;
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
		/** Stands a view in the main area or in the sidebar. */
		stand: (view: object, where: 'main' | 'side'): void => {
			leaves.push({ view, getRoot: () => (where === 'main' ? mainSplit : sideSplit) });
		},
	};
}

const marked = (...boxes: HTMLElement[]): boolean[] => boxes.map((box) => box.classList.contains(HOLDS_PAGE));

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
