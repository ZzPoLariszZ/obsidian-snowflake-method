import { describe, expect, it, vi } from 'vitest';

import { CorkboardDom, type CorkboardElement } from '../helpers/corkboard-dom';

vi.mock('obsidian', async (importOriginal) => {
	const runtime = await importOriginal<typeof import('../helpers/obsidian-runtime')>();
	return {
		...runtime,
		Component: class {
			addChild(): void {}
			removeChild(): void {}
		},
		MarkdownRenderer: { render: () => Promise.resolve() },
	};
});

vi.mock('../../src/ui/anchored-panel', async (importOriginal) => {
	const runtime = await importOriginal<typeof import('../../src/ui/anchored-panel')>();
	return {
		...runtime,
		hangPanel: (anchor: HTMLElement, spec: Parameters<typeof runtime.hangPanel>[1]) => {
			const el = (anchor as unknown as CorkboardElement).dom.container.createDiv({
				cls: spec.cls,
				attr: { role: 'dialog', 'aria-label': spec.label },
			});
			spec.build(el as unknown as HTMLElement);
			return { el, release: vi.fn() };
		},
	};
});

import {
	STICKY_NOTE_ALPHA_MAX,
	STICKY_NOTE_ALPHA_MIN,
} from '../../src/domain';
import { t as translate, type SupportedLocale } from '../../src/i18n';
import type { StickyNoteRecord } from '../../src/services';
import {
	renderStickyNoteCard,
	type StickyNoteCardDeps,
	type StickyNoteFloatingChrome,
} from '../../src/ui/sticky-note-card';

const NOTE: StickyNoteRecord = {
	id: 'note-1',
	color: 'macaron-3',
	createdAt: Date.UTC(2026, 11, 25, 9, 30),
	archived: false,
	path: 'Novel/Sticky notes/note-1.md',
	// A blank note draws no Markdown, which leaves the head and its panels to themselves.
	body: '',
	revision: 'r1',
	stamp: '1:1',
	readOnly: false,
};

/** A floating note's card, as the layer builds it, with the layer's answers recorded. */
function float(alpha: number, locale: SupportedLocale = 'en') {
	const dom = new CorkboardDom();
	const host = dom.container.createDiv();
	const onAlpha = vi.fn();
	const chrome: StickyNoteFloatingChrome = {
		locked: false,
		alpha,
		onLock: vi.fn(),
		onAlpha,
		onClose: vi.fn(),
	};
	const deps = {
		app: {},
		t: (key: string, vars?: Record<string, string | number>) => translate(locale, key, vars),
		bridge: { isFloating: () => true },
		component: { addChild: vi.fn(), removeChild: vi.fn() },
		backend: {},
		locale,
		readOnly: false,
		ownerId: 'layer',
	} as unknown as StickyNoteCardDeps;
	const card = renderStickyNoteCard(host as unknown as HTMLElement, NOTE, deps, {
		surface: 'floating',
		floating: chrome,
	});
	const el = card.el as unknown as CorkboardElement;
	const toggle = el.querySelector('.snowflake-method-sticky-alpha-toggle');
	if (toggle === null) throw new Error('the floating card has no opacity button');
	const panel = (): CorkboardElement | null =>
		dom.container.querySelector('.snowflake-method-sticky-alpha-panel');
	const open = () => {
		toggle.click();
		const hung = panel();
		const rail = hung?.querySelector('.snowflake-method-sticky-alpha-range') ?? null;
		const value = hung?.querySelector('.snowflake-method-answer') ?? null;
		if (hung === null || hung === undefined || rail === null || value === null) {
			throw new Error('the opacity panel did not open');
		}
		return { hung, rail, value };
	};
	/** Moves the rail's handle the way a drag does: the value first, then the input event. */
	const drag = (rail: CorkboardElement, to: number): void => {
		rail.value = String(to);
		rail.dispatch('input');
	};
	return { card, el, toggle, panel, open, drag, onAlpha };
}

describe("a floating sticky note's opacity", () => {
	it('is named Opacity on its button, its panel and its rail', () => {
		const view = float(100);
		expect(view.toggle.getAttribute('aria-label')).toBe('Opacity');
		const { hung, rail } = view.open();
		expect(hung.getAttribute('aria-label')).toBe('Opacity');
		expect(rail.getAttribute('aria-label')).toBe('Opacity');
		// Each language says the same thing of all three.
		for (const [locale, word] of [
			['de', 'Deckkraft'],
			['es', 'Opacidad'],
			['fr', 'Opacité'],
			['ja', '不透明度'],
			['ko', '불투명도'],
			['zh-CN', '不透明度'],
			['zh-TW', '不透明度'],
		] as const) {
			const other = float(100, locale);
			const opened = other.open();
			expect([
				other.toggle.getAttribute('aria-label'),
				opened.hung.getAttribute('aria-label'),
				opened.rail.getAttribute('aria-label'),
			]).toEqual([word, word, word]);
		}
	});

	it('moves by ones from the floor to full, each place told to the layer and worn by the card', () => {
		const view = float(100);
		expect(view.el.styles['--snowflake-method-sticky-alpha']).toBe('100%');
		const { rail, value } = view.open();
		expect([rail.getAttribute('min'), rail.getAttribute('max'), rail.getAttribute('step')]).toEqual([
			String(STICKY_NOTE_ALPHA_MIN),
			String(STICKY_NOTE_ALPHA_MAX),
			'1',
		]);
		expect([rail.value, value.textContent]).toEqual(['100', '100%']);
		// One percent is one place: nothing is rounded to a ten on the way.
		for (const place of [99, 73, 31, 30]) {
			view.drag(rail, place);
			expect(view.onAlpha).toHaveBeenLastCalledWith(place);
			expect(value.textContent).toBe(`${String(place)}%`);
			expect(view.el.styles['--snowflake-method-sticky-alpha']).toBe(`${String(place)}%`);
		}
		expect(view.onAlpha).toHaveBeenCalledTimes(4);
		// A place a rail could not give is brought inside the limits, whole.
		view.drag(rail, 12);
		expect(view.onAlpha).toHaveBeenLastCalledWith(STICKY_NOTE_ALPHA_MIN);
		view.drag(rail, 61.6);
		expect(view.onAlpha).toHaveBeenLastCalledWith(62);
		expect(value.textContent).toBe('62%');
	});

	it('opens on the opacity the note already has, a kept one that is no ten among them', () => {
		const view = float(47);
		expect(view.el.styles['--snowflake-method-sticky-alpha']).toBe('47%');
		const { rail, value } = view.open();
		expect([rail.value, value.textContent]).toEqual(['47', '47%']);
		// Set from outside while the panel is open, the handle follows.
		view.card.setAlpha(88);
		expect(rail.value).toBe('88');
		expect(view.el.styles['--snowflake-method-sticky-alpha']).toBe('88%');
		expect(view.onAlpha).not.toHaveBeenCalled();
	});

	it('keeps room for its widest answer, so the rail stays put as 99% gives way to 100%', () => {
		const view = float(100);
		const { hung } = view.open();
		const box = hung.querySelector('.snowflake-method-sticky-alpha-value');
		expect(box?.classList.contains('snowflake-method-answer-box')).toBe(true);
		const rooms = hung.querySelectorAll('.snowflake-method-answer-room').map((room) => room.textContent);
		// Two figures a room each in ten, written with one figure throughout, and full on its own.
		expect(rooms).toEqual([
			'00%', '11%', '22%', '33%', '44%', '55%', '66%', '77%', '88%', '99%', '100%',
		]);
		expect(hung.querySelectorAll('.snowflake-method-answer-room').every((room) => room.getAttribute('aria-hidden') === 'true')).toBe(true);
		// In a language that sets the sign apart, the rooms are written its way.
		const french = float(100, 'fr').open();
		const said = french.hung.querySelectorAll('.snowflake-method-answer-room').map((room) => room.textContent);
		const widest = said[said.length - 1] ?? '';
		expect(widest).toBe(french.value.textContent);
		expect(widest).toMatch(/^100\s%$/u);
	});

	it('puts the panel away at a second press of its button', () => {
		const view = float(100);
		view.open();
		expect(view.panel()).not.toBeNull();
		view.toggle.click();
		expect(view.panel()).toBeNull();
		// And a third opens it anew, on the opacity the card wears.
		const again = view.open();
		expect(again.value.textContent).toBe('100%');
	});
});
