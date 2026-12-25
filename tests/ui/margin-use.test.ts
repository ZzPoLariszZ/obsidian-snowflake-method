// @vitest-environment happy-dom

import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { MARGIN_USE_CLASSES, marginSideOf, watchMarginUse } from '../../src/ui/margin-use';
import { installObsidianDom } from '../helpers/obsidian-dom';

/** A page with a wheel of two rows, the words, and two cards with a button each. */
interface Page {
	page: HTMLElement;
	wheelRow: HTMLElement;
	words: HTMLElement;
	card: HTMLElement;
	cardButton: HTMLElement;
	otherCard: HTMLElement;
}

function build(): Page {
	const page = document.body.createDiv({ cls: 'snowflake-method-manuscript-view' });
	const margin = page.createDiv({ cls: 'snowflake-method-contents-margin' });
	const wheel = margin.createDiv({ cls: 'snowflake-method-contents-wheel' });
	const wheelRow = wheel.createEl('button', { cls: 'snowflake-method-contents-item', text: 'Chapter 1' });
	wheel.createEl('button', { cls: 'snowflake-method-contents-item', text: 'Chapter 2' });
	const stream = page.createDiv({ cls: 'snowflake-method-manuscript-stream' });
	const words = stream.createDiv({ cls: 'snowflake-method-segment', text: 'No one answered.' });
	const rail = stream.createDiv({ cls: 'snowflake-method-revision-rail' });
	const card = rail.createDiv({ cls: 'snowflake-method-rail-card' });
	const cardButton = card.createEl('button', { text: 'Accept' });
	const otherCard = rail.createDiv({ cls: 'snowflake-method-rail-card' });
	return { page, wheelRow, words, card, cardButton, otherCard };
}

/** What the page wears of the two margins, as `left`, `right`, both or nothing. */
const lit = (page: HTMLElement): string =>
	(['left', 'right'] as const).filter((side) => page.classList.contains(MARGIN_USE_CLASSES[side])).join(' ');

const pointerOver = (target: HTMLElement, pointerType = 'mouse'): void => {
	target.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType }));
};

const pointerLeaves = (page: HTMLElement): void => {
	page.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
};

const keysArrive = (target: HTMLElement): void => {
	target.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
};

const keysLeave = (target: HTMLElement, to: HTMLElement | null): void => {
	target.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: to }));
};

/**
 * Focus mode steps the page's margins back and gives one back whole while
 * what stands in it is in use. The page is told which by a class a side.
 */
describe('the margin of a page that is in use', () => {
	beforeAll(() => {
		installObsidianDom(window);
	});

	beforeEach(() => {
		document.body.replaceChildren();
	});

	it('is the left for the wheel, the right for a card, and neither for the words', () => {
		const { wheelRow, words, card, cardButton } = build();
		expect(marginSideOf(wheelRow)).toBe('left');
		expect(marginSideOf(card)).toBe('right');
		expect(marginSideOf(cardButton)).toBe('right');
		expect(marginSideOf(words)).toBeNull();
		expect(marginSideOf(null)).toBeNull();
		// A thing that is no element stands nowhere.
		expect(marginSideOf(document)).toBeNull();
	});

	it('follows the pointer from the wheel to a card and off the page', () => {
		const { page, wheelRow, words, card, otherCard } = build();
		const release = watchMarginUse(page);
		expect(lit(page)).toBe('');
		pointerOver(wheelRow);
		expect(lit(page)).toBe('left');
		pointerOver(card);
		expect(lit(page)).toBe('right');
		// One card to the next is the same margin still.
		pointerOver(otherCard);
		expect(lit(page)).toBe('right');
		pointerOver(words);
		expect(lit(page)).toBe('');
		pointerOver(wheelRow);
		pointerLeaves(page);
		expect(lit(page)).toBe('');
		release();
	});

	it('does not take a finger’s press for a rest', () => {
		const { page, wheelRow, cardButton } = build();
		const release = watchMarginUse(page);
		pointerOver(wheelRow, 'touch');
		expect(lit(page)).toBe('');
		// And a press elsewhere takes nothing from what the keys hold.
		keysArrive(cardButton);
		pointerOver(wheelRow, 'touch');
		expect(lit(page)).toBe('right');
		release();
	});

	it('follows the keys into a margin and out of it', () => {
		const { page, wheelRow, words, cardButton } = build();
		const release = watchMarginUse(page);
		keysArrive(cardButton);
		expect(lit(page)).toBe('right');
		// The keys going from a card to the wheel are in the wheel before they arrive.
		keysLeave(cardButton, wheelRow);
		expect(lit(page)).toBe('left');
		keysArrive(wheelRow);
		expect(lit(page)).toBe('left');
		keysLeave(wheelRow, words);
		expect(lit(page)).toBe('');
		keysArrive(cardButton);
		// Gone to nothing, as when the window itself is left.
		keysLeave(cardButton, null);
		expect(lit(page)).toBe('');
		release();
	});

	it('leaves another page’s margin to that page', () => {
		const here = build();
		const there = build();
		const release = watchMarginUse(here.page);
		keysArrive(here.cardButton);
		keysLeave(here.cardButton, there.wheelRow);
		expect(lit(here.page)).toBe('');
		release();
	});

	it('holds a margin for the keys while the pointer is in the other', () => {
		const { page, wheelRow, cardButton } = build();
		const release = watchMarginUse(page);
		keysArrive(cardButton);
		pointerOver(wheelRow);
		expect(lit(page)).toBe('left right');
		pointerLeaves(page);
		expect(lit(page)).toBe('right');
		release();
	});

	it('tells the page nothing more once the watch is let go', () => {
		const { page, wheelRow, cardButton } = build();
		const release = watchMarginUse(page);
		pointerOver(wheelRow);
		keysArrive(cardButton);
		expect(lit(page)).toBe('left right');
		release();
		expect(lit(page)).toBe('');
		pointerOver(wheelRow);
		keysArrive(cardButton);
		expect(lit(page)).toBe('');
	});
});
