import type { View, Workspace, WorkspaceLeaf } from 'obsidian';
import { describe, expect, it } from 'vitest';

import { claimMainAreaTab, standsInSidebar } from '../../src/ui/main-area-tab';

/** A view as far as the workspace asks it: the flag, and what it undoes when it closes. */
class FakeView {
	navigation = false;
	private readonly undo: (() => void)[] = [];
	constructor(readonly leaf: FakeLeaf) {}
	register(callback: () => void): void {
		this.undo.push(callback);
	}
	registerEvent(ref: { off(): void }): void {
		this.register(() => {
			ref.off();
		});
	}
	/** The view closing, as the app closes it: everything registered is undone, last first. */
	close(): void {
		while (this.undo.length > 0) this.undo.pop()?.();
	}
}

/** A tab with the app's own rule on its prototype: a navigation view in an unpinned tab may be replaced. */
class FakeLeaf {
	view: FakeView | null = null;
	pinned = false;
	constructor(public root: unknown) {}
	getRoot(): unknown {
		return this.root;
	}
	canNavigate(): boolean {
		return this.view?.navigation === true && !this.pinned;
	}
}

function workspaceOf() {
	const listeners = new Set<() => void>();
	const asked = { again: 0 };
	const workspace = {
		rootSplit: { name: 'root' },
		leftSplit: { name: 'left' },
		rightSplit: { name: 'right' },
		// The app's own way of working out the active file once more.
		requestActiveLeafEvents: (): void => {
			asked.again += 1;
		},
		on: (_name: string, callback: () => void) => {
			listeners.add(callback);
			return {
				off: (): void => {
					listeners.delete(callback);
				},
			};
		},
	};
	return {
		workspace,
		listeners,
		asked,
		layoutChanged: (): void => {
			for (const listener of [...listeners]) listener();
		},
	};
}

/** Whether a tab carries an answer of its own over the app's, which is how the plugin keeps one. */
function answersItself(leaf: object): boolean {
	return Object.prototype.hasOwnProperty.call(leaf, 'canNavigate');
}

/** One of the plugin's views made for a tab, the way its view creator makes it. */
function claim(leaf: FakeLeaf, made: ReturnType<typeof workspaceOf>): FakeView {
	const view = new FakeView(leaf);
	const claimed = claimMainAreaTab(
		view as unknown as View,
		made.workspace as unknown as Workspace,
	);
	expect(claimed).toBe(view);
	return view;
}

/** A note's view in a tab: a navigation view the app made, and nothing of the plugin's. */
function note(leaf: FakeLeaf): FakeView {
	const view = new FakeView(leaf);
	view.navigation = true;
	return view;
}

describe('a main-area view of the plugin', () => {
	it('says no note is in front while it is the tab, and keeps its tab from the next note', () => {
		const made = workspaceOf();
		const leaf = new FakeLeaf(made.workspace.rootSplit);
		const view = claim(leaf, made);
		leaf.view = view;
		// For navigation: the app works out the active file from this tab, and finds none.
		expect(view.navigation).toBe(true);
		// And still not a tab the next note may take.
		expect(leaf.canNavigate()).toBe(false);

		// A note's own tab beside it answers as it always did.
		const beside = new FakeLeaf(made.workspace.rootSplit);
		beside.view = note(beside);
		expect(beside.canNavigate()).toBe(true);
		expect(answersItself(beside)).toBe(false);
	});

	it('is a side pane in a sidebar, and a main-area view again once moved back', () => {
		const made = workspaceOf();
		const leaf = new FakeLeaf(made.workspace.rightSplit);
		const view = claim(leaf, made);
		leaf.view = view;
		expect(standsInSidebar(leaf as unknown as WorkspaceLeaf, made.workspace as unknown as Workspace)).toBe(true);
		// The note in the main area stays the active file while this is clicked in.
		expect(view.navigation).toBe(false);
		expect(leaf.canNavigate()).toBe(false);

		leaf.root = made.workspace.rootSplit;
		made.layoutChanged();
		expect(view.navigation).toBe(true);
		expect(leaf.canNavigate()).toBe(false);

		leaf.root = made.workspace.leftSplit;
		made.layoutChanged();
		expect(view.navigation).toBe(false);

		// A window of its own is a main area too: its root is neither sidebar.
		leaf.root = { name: 'window' };
		made.layoutChanged();
		expect(view.navigation).toBe(true);
	});

	it('has the active file worked out again when it is moved across, and only then', () => {
		const made = workspaceOf();
		const leaf = new FakeLeaf(made.workspace.rootSplit);
		const view = claim(leaf, made);
		leaf.view = view;
		// Made for its tab, it asks nothing: the app works the file out as the tab opens.
		expect(made.asked.again).toBe(0);
		// A layout that changed around it, with the view where it was, asks nothing either.
		made.layoutChanged();
		made.layoutChanged();
		expect(made.asked.again).toBe(0);

		leaf.root = made.workspace.rightSplit;
		made.layoutChanged();
		expect([view.navigation, made.asked.again]).toEqual([false, 1]);
		// From one sidebar to the other it is a side pane before and after.
		leaf.root = made.workspace.leftSplit;
		made.layoutChanged();
		expect([view.navigation, made.asked.again]).toEqual([false, 1]);
		leaf.root = made.workspace.rootSplit;
		made.layoutChanged();
		expect([view.navigation, made.asked.again]).toEqual([true, 2]);

		// An app with no such method is asked nothing, and the flag still follows the place.
		const bare = workspaceOf();
		delete (bare.workspace as { requestActiveLeafEvents?: () => void }).requestActiveLeafEvents;
		const other = new FakeLeaf(bare.workspace.rootSplit);
		const plain = claim(other, bare);
		other.root = bare.workspace.rightSplit;
		bare.layoutChanged();
		expect(plain.navigation).toBe(false);
	});

	it('gives the tab back when it closes, and stops listening', () => {
		const made = workspaceOf();
		const leaf = new FakeLeaf(made.workspace.rootSplit);
		const view = claim(leaf, made);
		leaf.view = view;
		expect(answersItself(leaf)).toBe(true);
		expect(made.listeners.size).toBe(1);

		view.close();
		expect(answersItself(leaf)).toBe(false);
		expect(made.listeners.size).toBe(0);
		// The tab is the app's again: a note in it may be replaced, a pinned one may not.
		leaf.view = note(leaf);
		expect(leaf.canNavigate()).toBe(true);
		leaf.pinned = true;
		expect(leaf.canNavigate()).toBe(false);
	});

	it('answers as the app would for a tab that went on to a note before the view was closed', () => {
		const made = workspaceOf();
		const leaf = new FakeLeaf(made.workspace.rootSplit);
		claim(leaf, made);
		leaf.view = note(leaf);
		expect(leaf.canNavigate()).toBe(true);
		leaf.pinned = true;
		expect(leaf.canNavigate()).toBe(false);
	});

	it('keeps a tab that changes hands between two of these views, and frees it after the second', () => {
		const made = workspaceOf();
		const leaf = new FakeLeaf(made.workspace.rootSplit);
		const first = claim(leaf, made);
		leaf.view = first;
		// The app builds the next view before it closes the one in the tab.
		const second = claim(leaf, made);
		expect(leaf.canNavigate()).toBe(false);
		first.close();
		// The first took back only its own answer: the second's stands.
		expect(answersItself(leaf)).toBe(true);
		leaf.view = second;
		expect(leaf.canNavigate()).toBe(false);

		second.close();
		expect(answersItself(leaf)).toBe(false);
		leaf.view = note(leaf);
		expect(leaf.canNavigate()).toBe(true);
	});

	it('hears a later patch of the app\'s own answer', () => {
		const made = workspaceOf();
		class PatchedLeaf extends FakeLeaf {}
		const leaf = new PatchedLeaf(made.workspace.rootSplit);
		claim(leaf, made);
		leaf.view = note(leaf);
		expect(leaf.canNavigate()).toBe(true);
		// Another plugin wraps the method on the prototype after the claim.
		PatchedLeaf.prototype.canNavigate = () => false;
		expect(leaf.canNavigate()).toBe(false);
	});

	it('puts nothing in the way of an app that asks no such question', () => {
		const made = workspaceOf();
		// A tab whose kind has no such method: the flag alone is set.
		const leaf = { view: null as FakeView | null, getRoot: () => made.workspace.rootSplit };
		const view = new FakeView(leaf as unknown as FakeLeaf);
		claimMainAreaTab(view as unknown as View, made.workspace as unknown as Workspace);
		leaf.view = view;
		expect(view.navigation).toBe(true);
		expect(answersItself(leaf)).toBe(false);
		view.close();
		expect(made.listeners.size).toBe(0);
	});
});
