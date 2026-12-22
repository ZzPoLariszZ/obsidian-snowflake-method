// @vitest-environment happy-dom

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { followAnchor, placePanel } from '../../src/ui/anchored-panel';
import { installObsidianDom } from '../helpers/obsidian-dom';

/**
 * A panel hung under a button is placed by arithmetic on the desktop and by
 * the stylesheet on a phone, where it is a sheet at the foot of the screen:
 * a top and left written there would pull it back under the button.
 */
describe('placePanel', () => {
	beforeAll(() => {
		installObsidianDom(window);
	});

	afterEach(() => {
		document.body.classList.remove('is-phone');
		document.body.replaceChildren();
	});

	function hang(): { panel: HTMLElement; anchor: HTMLElement } {
		const anchor = document.body.createEl('button');
		const panel = document.body.createDiv();
		return { panel, anchor };
	}

	it('writes a top and a left on the desktop', () => {
		const { panel, anchor } = hang();
		placePanel(panel, anchor, window);
		expect(panel.style.top).toMatch(/px$/u);
		expect(panel.style.left).toMatch(/px$/u);
	});

	it('leaves a phone’s sheet to the stylesheet, clearing what an earlier placing wrote', () => {
		const { panel, anchor } = hang();
		placePanel(panel, anchor, window);
		document.body.classList.add('is-phone');
		placePanel(panel, anchor, window);
		expect(panel.style.top).toBe('');
		expect(panel.style.left).toBe('');
	});
});

/**
 * A panel is placed for the height it has. One that grows while it is open,
 * because a row inside it unfolded, is placed again for the height it has
 * come to, or it would run past the foot of the window.
 */
describe('followAnchor', () => {
	interface Watcher {
		watched: Element[];
		fire(): void;
		stopped: boolean;
	}
	const watchers: Watcher[] = [];

	beforeAll(() => {
		installObsidianDom(window);
	});

	afterEach(() => {
		watchers.length = 0;
		vi.unstubAllGlobals();
		document.body.replaceChildren();
	});

	/** A window 800 tall, a button near its top, and a panel as tall as the test says. */
	function hung(height: number): { panel: HTMLElement; anchor: HTMLElement; grow: (to: number) => void } {
		vi.stubGlobal(
			'ResizeObserver',
			class {
				private readonly watcher: Watcher;
				constructor(callback: () => void) {
					this.watcher = { watched: [], fire: callback, stopped: false };
					watchers.push(this.watcher);
				}
				observe(target: Element): void {
					this.watcher.watched.push(target);
				}
				disconnect(): void {
					this.watcher.stopped = true;
				}
			},
		);
		vi.stubGlobal('innerHeight', 800);
		vi.stubGlobal('innerWidth', 1200);
		const anchor = document.body.createEl('button');
		anchor.getBoundingClientRect = () => new DOMRect(1000, 40, 28, 24);
		const panel = document.body.createDiv();
		let tall = height;
		Object.defineProperty(panel, 'offsetHeight', { get: () => tall });
		Object.defineProperty(panel, 'offsetWidth', { get: () => 432 });
		return {
			panel,
			anchor,
			grow: (to) => {
				tall = to;
			},
		};
	}

	it('watches the panel as well as its button', () => {
		const { panel, anchor } = hung(600);
		followAnchor(panel, anchor, window);
		expect(watchers).toHaveLength(1);
		expect(watchers[0]?.watched).toEqual([anchor, panel]);
	});

	it('places the panel again when it grows past the room under its button', () => {
		const { panel, anchor, grow } = hung(600);
		followAnchor(panel, anchor, window);
		// Under the button: its foot at 64, and the gap of 4.
		expect(panel.style.top).toBe('68px');
		// A row unfolds. 740 no longer fits under the button, nor above it,
		// so the panel stands as low as leaves the window's edge its gap.
		grow(740);
		watchers[0]?.fire();
		expect(panel.style.top).toBe('52px');
		// Folded again, it hangs under its button as before.
		grow(600);
		watchers[0]?.fire();
		expect(panel.style.top).toBe('68px');
	});

	it('stops watching when it is let go', () => {
		const { panel, anchor } = hung(600);
		const unfollow = followAnchor(panel, anchor, window);
		unfollow();
		expect(watchers[0]?.stopped).toBe(true);
	});
});
