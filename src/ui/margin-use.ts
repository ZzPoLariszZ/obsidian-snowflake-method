/**
 * Which margin of the page is in use. Focus mode steps the margins back
 * with everything standing in them, and gives a margin back whole, as it
 * gives a sidebar back, while the pointer or the keys are in what stands
 * there, or a finger last pressed there: the wheel of chapters in the one,
 * the cards in the other. A stylesheet cannot ask a page whether one of its
 * cards is under the pointer without `:has()`, so the page is told, by a
 * class for each side.
 */

/** The page's two margins, by the side each stands on. */
export type MarginSide = 'left' | 'right';

export const MARGIN_SIDES: readonly MarginSide[] = ['left', 'right'];

/** What the page wears while a margin is in use. */
export const MARGIN_USE_CLASSES: Readonly<Record<MarginSide, string>> = {
	left: 'is-left-lit',
	right: 'is-right-lit',
};

/** What stands in each margin and answers to the pointer and the keys. */
const MARGIN_HOLDS: Readonly<Record<MarginSide, string>> = {
	left: '.snowflake-method-contents-wheel',
	right: '.snowflake-method-rail-card',
};

/** The margin a thing stands in, and none for the words, a bar or nothing at all. */
export function marginSideOf(target: EventTarget | null): MarginSide | null {
	if (target === null) return null;
	const node = target as Node;
	if (!node.instanceOf(Element)) return null;
	for (const side of MARGIN_SIDES) {
		if (node.closest(MARGIN_HOLDS[side]) !== null) return side;
	}
	return null;
}

/**
 * Keeps a page told which of its margins is in use, and hands back what
 * stops the telling. The pointer says where it is as it comes over each
 * thing, and is gone when it leaves the page.
 *
 * A finger has no such rest: it comes over a thing as it presses and is
 * gone as it lifts, so a margin lit by that would be out again before it
 * was read, and on a touch screen nothing brought a faded margin back at
 * all. A finger is where it last pressed, until it presses somewhere else
 * on the page: a press in the wheel or on a card holds that margin, and a
 * press on the words, the bar or bare margin lets it go. A pen is read the
 * same way, since one that cannot hover lifts as a finger does. The press
 * is heard on its way down to what it lands on, before anything there can
 * keep it to itself.
 *
 * What a finger held is let go as well once a mouse presses or a pointer
 * moves free anywhere on the page: the hand has gone back to it, and no
 * finger press would follow to let the margin go. Moves, not what the
 * pointer comes over: a page that scrolls under a pointer lying still sends
 * new things under it, and a tap in the wheel scrolls the page.
 */
export function watchMarginUse(page: HTMLElement): () => void {
	let pointer: MarginSide | null = null;
	let finger: MarginSide | null = null;
	let keys: MarginSide | null = null;
	const show = (): void => {
		for (const side of MARGIN_SIDES) {
			page.toggleClass(
				MARGIN_USE_CLASSES[side],
				pointer === side || finger === side || keys === side,
			);
		}
	};
	const over = (event: PointerEvent): void => {
		if (event.pointerType === 'touch') return;
		pointer = marginSideOf(event.target);
		show();
	};
	// With nothing held down: a pen dragging across the glass is a finger.
	const moved = (event: PointerEvent): void => {
		if (finger === null || event.pointerType === 'touch' || event.buttons !== 0) return;
		finger = null;
		show();
	};
	// A finger lifting off the page says nothing of where the pointer rests.
	const left = (event: PointerEvent): void => {
		if (event.pointerType === 'touch') return;
		pointer = null;
		show();
	};
	// A mouse button holds nothing: the mouse says where it is by resting.
	const pressed = (event: PointerEvent): void => {
		const held = event.pointerType === 'touch' || event.pointerType === 'pen';
		finger = held ? marginSideOf(event.target) : null;
		show();
	};
	const focused = (event: FocusEvent): void => {
		keys = marginSideOf(event.target);
		show();
	};
	// The keys are where they went to, which is nowhere once they have left
	// this page, another page's margin included.
	const blurred = (event: FocusEvent): void => {
		const to = event.relatedTarget;
		keys = to !== null && page.contains(to as Node) ? marginSideOf(to) : null;
		show();
	};
	page.addEventListener('pointerover', over);
	page.addEventListener('pointermove', moved);
	page.addEventListener('pointerleave', left);
	page.addEventListener('pointerdown', pressed, true);
	page.addEventListener('focusin', focused);
	page.addEventListener('focusout', blurred);
	return () => {
		page.removeEventListener('pointerover', over);
		page.removeEventListener('pointermove', moved);
		page.removeEventListener('pointerleave', left);
		page.removeEventListener('pointerdown', pressed, true);
		page.removeEventListener('focusin', focused);
		page.removeEventListener('focusout', blurred);
		pointer = null;
		finger = null;
		keys = null;
		show();
	};
}
