import { requireApiVersion, type Constructor, type ItemView, type Modal } from 'obsidian';

import { drawerStandsOver } from './side-drawer';

/** The first Obsidian whose own Escape closes a drawer that stands over the page. */
const ESCAPE_CLOSES_DRAWER_SINCE = '1.16.0';

/**
 * Obsidian reads an Escape that reached the window unanswered as the author
 * asking for the note back: when the active view is not a note's, the
 * workspace activates the note leaf used last and hands it the keys. That is
 * the sidebar's idiom, Escape from the file explorer or the search back to
 * the editor, and this plugin's views stand in the main area, where an Escape
 * struck in a synopsis box or the stream threw the author into the note
 * beside it. An input method made it worse: on a Mac the key that takes
 * unwanted syllables back reaches the page as an Escape with `isComposing`
 * set, so cancelling a Chinese composition in the dashboard landed the caret
 * in the neighbouring note.
 *
 * The view keeps such an Escape. Stopped at the view's root, the key never
 * reaches the window's listener, while whatever stands inside the view has
 * answered it first, and the browser's own answer, a search field clearing
 * itself, is not prevented. A view docked at a side keeps the sidebar's idiom
 * for a plain Escape and holds only the composing one.
 *
 * The root hears only a key struck inside the view. One struck with nothing
 * in the view holding the focus, as when the view has just come to the
 * front, or struck in a panel the view hangs on the page itself, goes to the
 * window by another road, and the note took the keys all the same. So the
 * page is listened to as well: an Escape nothing has answered is kept there
 * while this view is the one in front. A drawer standing over the page is
 * left its Escape where the app closes it with one (1.16) and hands no note
 * the keys for it; an older app closes nothing, so the key is kept there. A
 * composing one is the composition's everywhere.
 */
export function keepEscapeInView(view: ItemView): void {
	view.registerDomEvent(view.containerEl, 'keydown', (event) => {
		if (isViewsEscape(view, event)) event.stopPropagation();
	});
	view.registerDomEvent(view.app.workspace.containerEl.doc, 'keydown', (event) => {
		if (pageEscapeIsViews(view, event)) event.stopPropagation();
	});
}

/**
 * Whether an Escape heard on the page is this view's: one nothing has
 * answered, struck while the view is the one in front, with no drawer over
 * the page for the app to close with it. A view that answers Escape itself,
 * as a board leaves full screen by it, asks this of a key it did not hear at
 * its own root.
 */
export function pageEscapeIsViews(view: ItemView, event: KeyboardEvent): boolean {
	if (!isViewsEscape(view, event) || event.defaultPrevented) return false;
	const { workspace } = view.app;
	if (workspace.getActiveViewOfType(view.constructor as Constructor<ItemView>) !== view) return false;
	return event.isComposing || !(requireApiVersion(ESCAPE_CLOSES_DRAWER_SINCE) && drawerStandsOver(workspace));
}

/** Whether a key is an Escape the view keeps: every one in the main area, only a composing one in a dock. */
function isViewsEscape(view: ItemView, event: KeyboardEvent): boolean {
	return event.key === 'Escape' && (event.isComposing || !standsInDock(view));
}

/** Whether the view's leaf stands in one of the side docks rather than the main area or a window of its own. */
function standsInDock(view: ItemView): boolean {
	const root = view.leaf.getRoot();
	const { leftSplit, rightSplit } = view.app.workspace;
	return root === leftSplit || root === rightSplit;
}

/**
 * Escape as Obsidian's dialogs answer it, with one exception: an Escape
 * struck while an input method is composing is the composition's, and the
 * dialog stays. Obsidian binds Modal's `onEscapeKey` to the dialog's scope in
 * its constructor, and that handler looks only at `defaultPrevented`, so the
 * plugin's dialogs override the method with this. `false` has the keymap
 * stop the key where it is, so nothing under the dialog reads it either.
 */
export function answerEscapeKey(modal: Modal, event: KeyboardEvent): false | undefined {
	if (event.isComposing) return false;
	if (event.defaultPrevented) return undefined;
	event.preventDefault();
	modal.close();
	return undefined;
}
