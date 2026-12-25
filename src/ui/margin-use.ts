/**
 * Which margin of the page is in use. Focus mode steps the margins back
 * with everything standing in them, and gives a margin back whole, as it
 * gives a sidebar back, while the pointer or the keys are in what stands
 * there: the wheel of chapters in the one, the cards in the other. A
 * stylesheet cannot ask a page whether one of its cards is under the
 * pointer without `:has()`, so the page is told, by a class for each side.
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
 * thing, and is gone when it leaves the page. A finger's press is not a
 * rest, so a finger lights a margin only by what it gives the keys to.
 */
export function watchMarginUse(page: HTMLElement): () => void {
	let pointer: MarginSide | null = null;
	let keys: MarginSide | null = null;
	const show = (): void => {
		for (const side of MARGIN_SIDES) {
			page.toggleClass(MARGIN_USE_CLASSES[side], pointer === side || keys === side);
		}
	};
	const over = (event: PointerEvent): void => {
		if (event.pointerType === 'touch') return;
		pointer = marginSideOf(event.target);
		show();
	};
	const left = (): void => {
		pointer = null;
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
	page.addEventListener('pointerleave', left);
	page.addEventListener('focusin', focused);
	page.addEventListener('focusout', blurred);
	return () => {
		page.removeEventListener('pointerover', over);
		page.removeEventListener('pointerleave', left);
		page.removeEventListener('focusin', focused);
		page.removeEventListener('focusout', blurred);
		pointer = null;
		keys = null;
		show();
	};
}
