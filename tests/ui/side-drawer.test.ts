// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Platform, type Workspace, type WorkspaceLeaf } from 'obsidian';

import { DRAWER_CLOSE_LIMIT_MS, drawerSideOf, drawerStandsOver, makeWayForDrawer } from '../../src/ui/side-drawer';
import { installObsidianDom } from '../helpers/obsidian-dom';

installObsidianDom(window);

/** How long the fake drawer takes to slide shut, as an iPhone's did. */
const SLIDE_MS = 420;

interface FakeDrawer {
	collapsed: boolean;
	containerEl?: HTMLElement;
	collapse: () => void;
	asked: number;
}

/**
 * A drawer as the app keeps one: counted shut the moment it is asked to
 * close, and its element put away only when the slide has ended.
 */
function drawer(options: { open: boolean; slides?: boolean; pinned?: boolean; bare?: boolean }): FakeDrawer {
	const el = document.body.createDiv();
	// Put away as the app does it, by the element's own style.
	const putAway = (): void => {
		el.setCssProps({ display: 'none' });
	};
	const self: FakeDrawer = {
		collapsed: !options.open,
		asked: 0,
		collapse: () => {
			self.asked += 1;
			if (self.collapsed || options.pinned === true) return;
			self.collapsed = true;
			if (options.slides !== false) window.setTimeout(putAway, SLIDE_MS);
		},
	};
	if (options.bare !== true) self.containerEl = el;
	if (!options.open) putAway();
	return self;
}

function workspaceWith(left: FakeDrawer, right: FakeDrawer): Workspace {
	const containerEl = document.body.createDiv();
	return { containerEl, leftSplit: left, rightSplit: right } as unknown as Workspace;
}

/** Whether a promise has settled by now, read without waiting on it. */
async function settled(promise: Promise<void>): Promise<boolean> {
	let done = false;
	void promise.then(() => {
		done = true;
	});
	await Promise.resolve();
	await Promise.resolve();
	return done;
}

describe('a phone drawer making way for the other under the native interface', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		document.body.className = 'is-phone has-native-chrome';
	});

	afterEach(() => {
		vi.useRealTimers();
		document.body.className = '';
		document.body.empty();
	});

	it('closes the other drawer and waits for the end of its slide', async () => {
		const left = drawer({ open: true });
		const right = drawer({ open: false });
		const waiting = makeWayForDrawer(workspaceWith(left, right), 'right');
		expect(left.asked).toBe(1);
		expect(left.collapsed).toBe(true);
		expect(right.asked).toBe(0);
		// Counted shut is not slid shut: half way through the slide it still waits.
		await vi.advanceTimersByTimeAsync(SLIDE_MS / 2);
		expect(await settled(waiting)).toBe(false);
		await vi.advanceTimersByTimeAsync(SLIDE_MS / 2 + 20);
		expect(await settled(waiting)).toBe(true);
	});

	it('makes way for the left drawer by closing the right one', async () => {
		const left = drawer({ open: false });
		const right = drawer({ open: true });
		const waiting = makeWayForDrawer(workspaceWith(left, right), 'left');
		expect(right.asked).toBe(1);
		expect(left.asked).toBe(0);
		await vi.advanceTimersByTimeAsync(SLIDE_MS + 20);
		expect(await settled(waiting)).toBe(true);
	});

	it('waits for nothing when the other drawer is already shut', async () => {
		const left = drawer({ open: false });
		const right = drawer({ open: true });
		const waiting = makeWayForDrawer(workspaceWith(left, right), 'right');
		expect(await settled(waiting)).toBe(true);
		expect(left.asked).toBe(0);
		// The drawer being opened is never the one that is closed.
		expect(right.asked).toBe(0);
		expect(right.collapsed).toBe(false);
	});

	it('gives up at the limit when the drawer is never put away', async () => {
		const left = drawer({ open: true, slides: false });
		const waiting = makeWayForDrawer(workspaceWith(left, drawer({ open: false })), 'right');
		await vi.advanceTimersByTimeAsync(DRAWER_CLOSE_LIMIT_MS - 40);
		expect(await settled(waiting)).toBe(false);
		await vi.advanceTimersByTimeAsync(60);
		expect(await settled(waiting)).toBe(true);
	});

	it('gives up at the limit when the drawer shows no element to read', async () => {
		const left = drawer({ open: true, bare: true });
		const waiting = makeWayForDrawer(workspaceWith(left, drawer({ open: false })), 'right');
		await vi.advanceTimersByTimeAsync(DRAWER_CLOSE_LIMIT_MS - 40);
		expect(await settled(waiting)).toBe(false);
		await vi.advanceTimersByTimeAsync(60);
		expect(await settled(waiting)).toBe(true);
	});

	it('does not wait for a drawer that stays open', async () => {
		const left = drawer({ open: true, pinned: true });
		const waiting = makeWayForDrawer(workspaceWith(left, drawer({ open: false })), 'right');
		expect(left.asked).toBe(1);
		expect(await settled(waiting)).toBe(true);
	});

	it("leaves Obsidian's own swap alone anywhere else", async () => {
		// A phone that draws its own bars, a tablet under the native interface, a desktop.
		for (const body of ['is-phone', 'is-tablet has-native-chrome', '']) {
			document.body.className = body;
			const left = drawer({ open: true });
			const waiting = makeWayForDrawer(workspaceWith(left, drawer({ open: false })), 'right');
			expect(await settled(waiting)).toBe(true);
			expect(left.asked).toBe(0);
			expect(left.collapsed).toBe(false);
		}
	});
});

describe('the drawer a leaf stands in', () => {
	it('names the left one, the right one, and none for a leaf on the page', () => {
		const left = drawer({ open: false });
		const right = drawer({ open: false });
		const workspace = workspaceWith(left, right);
		const leafIn = (root: unknown): WorkspaceLeaf => ({ getRoot: () => root }) as unknown as WorkspaceLeaf;
		expect(drawerSideOf(workspace, leafIn(left))).toBe('left');
		expect(drawerSideOf(workspace, leafIn(right))).toBe('right');
		expect(drawerSideOf(workspace, leafIn({}))).toBeNull();
	});
});

describe('a drawer standing over the page', () => {
	afterEach(() => {
		Platform.isMobile = false;
		document.body.empty();
	});

	/** A drawer dressed as the app dresses one that stands beside the page. */
	const dressed = (...classes: string[]): FakeDrawer => {
		const made = drawer({ open: true });
		made.containerEl?.addClass(...classes);
		return made;
	};
	const shut = (): FakeDrawer => drawer({ open: false });

	it('is an open drawer on a phone or tablet, on either side', () => {
		Platform.isMobile = true;
		expect(drawerStandsOver(workspaceWith(drawer({ open: true }), shut()))).toBe(true);
		expect(drawerStandsOver(workspaceWith(shut(), drawer({ open: true })))).toBe(true);
		expect(drawerStandsOver(workspaceWith(shut(), shut()))).toBe(false);
	});

	it('is not a sidebar that stands beside the page, pinned on a tablet or docked on a folding phone', () => {
		Platform.isMobile = true;
		for (const classes of [['is-pinned'], ['is-docking'], ['is-docking', 'is-pinned']]) {
			expect(drawerStandsOver(workspaceWith(dressed(...classes), shut())), classes.join(' ')).toBe(false);
			expect(drawerStandsOver(workspaceWith(shut(), dressed(...classes))), classes.join(' ')).toBe(false);
		}
		// One beside the page and one over it: the one over it counts.
		expect(drawerStandsOver(workspaceWith(dressed('is-pinned'), drawer({ open: true })))).toBe(true);
	});

	it("is never a desktop's sidebar, and never a drawer that shows no element to read", () => {
		expect(drawerStandsOver(workspaceWith(drawer({ open: true }), drawer({ open: true })))).toBe(false);
		Platform.isMobile = true;
		expect(drawerStandsOver(workspaceWith(drawer({ open: true, bare: true }), shut()))).toBe(false);
	});
});
