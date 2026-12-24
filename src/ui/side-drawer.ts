/**
 * A phone's two drawers, and the turn one takes after the other.
 *
 * A phone shows one drawer at a time. Obsidian swaps them in a single step
 * when a view in one is revealed while the other stands open, and its native
 * interface (1.16) then loses the drawer that opens when the swap is asked
 * from a menu in the drawer that closes: the app counts it open and never
 * draws it, so the next press on its button only closes what was never seen.
 * Seen on an iPhone with the row of the explorer's shortcuts menu that opens
 * the sticky board. The same swap asked with no menu in the way draws both.
 *
 * So under that interface the drawer in the way is closed first, and its
 * slide is allowed to end before the other opens. On that iPhone a wait of
 * 200 ms was already enough, and the slide's own end came at about 420 ms.
 */
import type { Workspace, WorkspaceLeaf } from 'obsidian';

import { isMobileDevice, isNativePhoneBody } from './device';

/** The two drawers a phone slides over its page. */
export type DrawerSide = 'left' | 'right';

/** The longest a closing drawer is waited for, well past its slide. */
export const DRAWER_CLOSE_LIMIT_MS = 700;

/** How often a closing drawer is looked at. */
const DRAWER_CLOSE_STEP_MS = 20;

/** Which drawer a leaf stands in, or null for a leaf on the page. */
export function drawerSideOf(workspace: Workspace, leaf: WorkspaceLeaf): DrawerSide | null {
	const root = leaf.getRoot();
	if (root === workspace.leftSplit) return 'left';
	if (root === workspace.rightSplit) return 'right';
	return null;
}

/**
 * Whether a drawer stands open over the page, neither pinned nor docked
 * beside it. That is the drawer Obsidian's own Escape closes (1.16) before
 * the key does anything else. A sidebar that stands beside the page is no
 * such drawer, on a tablet that pins one or on a folding phone that docks
 * it, and a desktop has none at all.
 */
export function drawerStandsOver(workspace: Workspace): boolean {
	if (!isMobileDevice()) return false;
	return [workspace.leftSplit, workspace.rightSplit].some((split) => {
		if (split.collapsed) return false;
		// The drawer's element is the app's own and not in its public typings.
		const el = (split as { containerEl?: HTMLElement }).containerEl;
		if (el === undefined) return false;
		return !el.classList.contains('is-pinned') && !el.classList.contains('is-docking');
	});
}

/**
 * Makes way for a drawer on a phone under the native interface: closes the
 * other one, and resolves once it has slid shut. The slide's end is read
 * from the drawer's own element, which the app puts away (`display: none`)
 * when its motion ends; a build that never does so is waited for no longer
 * than the limit.
 *
 * Anywhere else Obsidian's own swap is left as it is, and with the other
 * drawer already shut nothing is closed and nothing is waited for. A drawer
 * that stays open when asked to close is not waited for either.
 */
export async function makeWayForDrawer(workspace: Workspace, side: DrawerSide): Promise<void> {
	const { doc, win } = workspace.containerEl;
	if (!isNativePhoneBody(doc)) return;
	const other = side === 'left' ? workspace.rightSplit : workspace.leftSplit;
	if (other.collapsed) return;
	other.collapse();
	if (!other.collapsed) return;
	// The drawer's element is the app's own and not in its public typings.
	const el = (other as { containerEl?: HTMLElement }).containerEl;
	for (let waited = 0; waited < DRAWER_CLOSE_LIMIT_MS; waited += DRAWER_CLOSE_STEP_MS) {
		if (el?.style.display === 'none') return;
		await new Promise<void>((resolve) => {
			win.setTimeout(resolve, DRAWER_CLOSE_STEP_MS);
		});
	}
}
