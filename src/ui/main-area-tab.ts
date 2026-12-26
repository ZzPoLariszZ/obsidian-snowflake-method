/**
 * How a main-area view of the plugin stands in Obsidian's workspace.
 *
 * The app keeps one active file, and its status bar, backlinks, outline and
 * file properties all show that file. A view that says it is not for
 * navigation is passed over when the active file is worked out, which is
 * what lets a click in the file explorer leave the note in front as the
 * active one. The dashboard, the manuscript stream and the visualization
 * workspace are not side panes. While one of them is the tab in front no
 * note is, and the app's own panes should say so, as they do over the app's
 * graph. So each says it is for navigation, wherever it is not in a sidebar.
 *
 * To the app the same word means a second thing: the tab may be reused, and
 * the next note opened from the file explorer or the quick switcher takes
 * the view's place in its own tab. These views are places the author comes
 * back to, and a note has always opened beside them. So the tab goes on
 * answering no to that one question for as long as one of them is in it.
 * The question is asked through a method the published API does not list.
 * Where the app has no such method nothing is put in its way, and a note
 * then opens in the view's tab, with Back to return.
 *
 * One more name is taken from outside the published API, and only when one
 * of these views is dragged between a sidebar and the main area: the app is
 * asked to work out the active file again. Without it that one move leaves
 * the bar a step behind, until the next tab is chosen.
 */

import type { View, Workspace, WorkspaceLeaf } from 'obsidian';

/** A tab as the app asks it whether the next note may open in it. */
type AskedLeaf = WorkspaceLeaf & { canNavigate?: () => boolean };

/** The workspace as it is asked to work out the active file once more. */
type AskedWorkspace = Workspace & { requestActiveLeafEvents?: () => void };

/** The views that keep their tab, whichever of them a tab holds at the moment. */
const KEEPERS = new WeakSet<View>();

/** Whether a tab stands in one of the two sidebars, on a phone the two drawers. */
export function standsInSidebar(leaf: WorkspaceLeaf, workspace: Workspace): boolean {
	const root = leaf.getRoot();
	return root === workspace.leftSplit || root === workspace.rightSplit;
}

/** The app's own answer for a tab, read each time so another plugin's patch of it is heard. */
function appAnswer(leaf: AskedLeaf): (() => boolean) | null {
	const method = (Object.getPrototypeOf(leaf) as AskedLeaf | null)?.canNavigate;
	return typeof method === 'function' ? method : null;
}

/**
 * Makes a view just built one of the main area's own: the active file is
 * none while it is the tab in front, and its tab is not taken for the next
 * note. Called where the view is made for its tab, and undone when the view
 * closes. Returns the view, so a view creator can hand it straight on.
 */
export function claimMainAreaTab<V extends View>(view: V, workspace: Workspace): V {
	const leaf: AskedLeaf = view.leaf;
	// A view moved into a sidebar is a side pane like any other there: the
	// note in the main area stays the active file while it is clicked in.
	view.navigation = !standsInSidebar(leaf, workspace);
	view.registerEvent(
		workspace.on('layout-change', () => {
			const next = !standsInSidebar(leaf, workspace);
			if (view.navigation === next) return;
			view.navigation = next;
			// The active file was worked out when this tab came to the front,
			// under the answer the view gave where it stood then. A tab
			// dragged across is in front already, so nothing asks again.
			(workspace as AskedWorkspace).requestActiveLeafEvents?.();
		}),
	);

	if (appAnswer(leaf) === null) return view;
	KEEPERS.add(view);
	// Asked of the view the tab holds now, not of this one: a tab changing
	// hands between two of these views is kept throughout, and a tab that
	// went on to a note answers as the app would.
	const keep = (): boolean => {
		if (KEEPERS.has(leaf.view)) return false;
		return appAnswer(leaf)?.call(leaf) ?? leaf.view.navigation;
	};
	leaf.canNavigate = keep;
	view.register(() => {
		KEEPERS.delete(view);
		// Only this view's own answer is taken back: a later view of the
		// same tab has put its own in the place already.
		if (leaf.canNavigate === keep) delete leaf.canNavigate;
	});
	return view;
}
