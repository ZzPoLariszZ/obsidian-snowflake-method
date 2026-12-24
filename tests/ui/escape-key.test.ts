// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Platform, type ItemView, type Modal } from 'obsidian';

import { answerEscapeKey, keepEscapeInView } from '../../src/ui/escape-key';
import { installObsidianDom } from '../helpers/obsidian-dom';
import { fakeAppVersion } from '../helpers/obsidian-runtime';

installObsidianDom(window);

type Listener = (event: KeyboardEvent) => void;

/** A side of the workspace as the guard reads it: shut or open, and dressed as the app dresses a sidebar that stands beside the page. */
interface Side {
	open?: boolean;
	classes?: string[];
}

/**
 * A view whose root hears keys, and whose page does, standing in the main
 * area or in one of the docks. The view is the one in front unless told
 * otherwise.
 */
function viewIn(
	where: 'main' | 'left' | 'right',
	options: { inFront?: boolean; left?: Side; right?: Side } = {},
): {
	/** A key struck inside the view, heard at its root. */
	fire: (init: { key: string; isComposing?: boolean }) => { stopPropagation: ReturnType<typeof vi.fn> };
	/** A key struck anywhere else, heard on the page. */
	strike: (init: { key: string; isComposing?: boolean; defaultPrevented?: boolean }) => {
		stopPropagation: ReturnType<typeof vi.fn>;
	};
} {
	const side = (given: Side | undefined) => ({
		collapsed: given?.open !== true,
		containerEl: { classList: { contains: (name: string) => (given?.classes ?? []).includes(name) } },
	});
	const leftSplit = side(options.left);
	const rightSplit = side(options.right);
	const main = {};
	const hearers = new Map<object, Map<string, Listener>>();
	const hears = (el: object) => ({
		addEventListener: (type: string, listener: Listener): void => {
			if (!hearers.has(el)) hearers.set(el, new Map());
			hearers.get(el)?.set(type, listener);
		},
	});
	const root = {};
	const page = {};
	const containerEl = Object.assign(root, hears(root));
	const doc = Object.assign(page, hears(page));
	const view = {
		containerEl,
		leaf: { getRoot: () => (where === 'left' ? leftSplit : where === 'right' ? rightSplit : main) },
		app: {
			workspace: {
				leftSplit,
				rightSplit,
				containerEl: { doc },
				getActiveViewOfType: () => (options.inFront === false ? null : view),
			},
		},
		registerDomEvent: (el: typeof containerEl, type: string, listener: Listener): void => {
			el.addEventListener(type, listener);
		},
	} as unknown as ItemView;
	keepEscapeInView(view);
	const send = (el: object, init: { key: string; isComposing?: boolean; defaultPrevented?: boolean }) => {
		const event = {
			key: init.key,
			isComposing: init.isComposing ?? false,
			defaultPrevented: init.defaultPrevented ?? false,
			stopPropagation: vi.fn(),
		};
		hearers.get(el)?.get('keydown')?.(event as unknown as KeyboardEvent);
		return event;
	};
	return { fire: (init) => send(root, init), strike: (init) => send(page, init) };
}

const NEWEST = fakeAppVersion.is;

afterEach(() => {
	Platform.isMobile = false;
	fakeAppVersion.is = NEWEST;
});

describe('keepEscapeInView', () => {
	it('stops an Escape at the root of a view in the main area, so the workspace never hands the keys to a note', () => {
		const { fire } = viewIn('main');
		expect(fire({ key: 'Escape' }).stopPropagation).toHaveBeenCalledTimes(1);
		expect(fire({ key: 'Escape', isComposing: true }).stopPropagation).toHaveBeenCalledTimes(1);
	});

	it('lets every other key through', () => {
		const { fire, strike } = viewIn('main');
		expect(fire({ key: 'Enter' }).stopPropagation).not.toHaveBeenCalled();
		expect(fire({ key: 'a', isComposing: true }).stopPropagation).not.toHaveBeenCalled();
		expect(strike({ key: 'Enter' }).stopPropagation).not.toHaveBeenCalled();
		expect(strike({ key: 'a', isComposing: true }).stopPropagation).not.toHaveBeenCalled();
	});

	it('keeps the sidebar idiom in a dock: a plain Escape goes on to the editor, a composing one stays', () => {
		for (const side of ['left', 'right'] as const) {
			const { fire, strike } = viewIn(side, { [side]: { open: true } });
			expect(fire({ key: 'Escape' }).stopPropagation).not.toHaveBeenCalled();
			expect(fire({ key: 'Escape', isComposing: true }).stopPropagation).toHaveBeenCalledTimes(1);
			expect(strike({ key: 'Escape' }).stopPropagation).not.toHaveBeenCalled();
			expect(strike({ key: 'Escape', isComposing: true }).stopPropagation).toHaveBeenCalledTimes(1);
		}
	});

	// The root hears nothing of a key struck with the focus on the bare page,
	// as it is when the view has just come to the front, or in a panel the
	// view hangs on the page. Such an Escape reached the window, and the
	// note beside the stream came to the front.
	it('stops on the page an Escape struck outside the view while the view is the one in front', () => {
		const { strike } = viewIn('main');
		expect(strike({ key: 'Escape' }).stopPropagation).toHaveBeenCalledTimes(1);
		expect(strike({ key: 'Escape', isComposing: true }).stopPropagation).toHaveBeenCalledTimes(1);
	});

	it('leaves the page alone while another view is in front, and an Escape something answered already', () => {
		expect(viewIn('main', { inFront: false }).strike({ key: 'Escape' }).stopPropagation).not.toHaveBeenCalled();
		expect(
			viewIn('main', { inFront: false }).strike({ key: 'Escape', isComposing: true }).stopPropagation,
		).not.toHaveBeenCalled();
		expect(viewIn('main').strike({ key: 'Escape', defaultPrevented: true }).stopPropagation).not.toHaveBeenCalled();
	});

	it("keeps it with the desktop's sidebars open, which are no drawers", () => {
		const { strike } = viewIn('main', { left: { open: true }, right: { open: true } });
		expect(strike({ key: 'Escape' }).stopPropagation).toHaveBeenCalledTimes(1);
	});

	it('leaves a plain Escape to a drawer that stands over the page, which the app closes with it', () => {
		Platform.isMobile = true;
		for (const side of ['left', 'right'] as const) {
			const { strike } = viewIn('main', { [side]: { open: true } });
			expect(strike({ key: 'Escape' }).stopPropagation).not.toHaveBeenCalled();
			// The composition's Escape is not the drawer's.
			expect(strike({ key: 'Escape', isComposing: true }).stopPropagation).toHaveBeenCalledTimes(1);
		}
		expect(viewIn('main').strike({ key: 'Escape' }).stopPropagation).toHaveBeenCalledTimes(1);
	});

	// Obsidian before 1.16 closes no drawer with Escape: left the key, it
	// handed the note the keys with the drawer still open.
	it('keeps it under an open drawer on an app that closes none with Escape', () => {
		Platform.isMobile = true;
		for (const version of ['1.13.0', '1.15.1']) {
			fakeAppVersion.is = version;
			const { strike } = viewIn('main', { left: { open: true } });
			expect(strike({ key: 'Escape' }).stopPropagation, version).toHaveBeenCalledTimes(1);
		}
		for (const version of ['1.16.0', '1.16.2', '1.17.0', '2.0.0']) {
			fakeAppVersion.is = version;
			const { strike } = viewIn('main', { left: { open: true } });
			expect(strike({ key: 'Escape' }).stopPropagation, version).not.toHaveBeenCalled();
		}
	});

	it('keeps it beside a sidebar a tablet pins or a folding phone docks', () => {
		Platform.isMobile = true;
		for (const classes of [['is-pinned'], ['is-docking', 'is-pinned'], ['is-docking']]) {
			const { strike } = viewIn('main', { left: { open: true, classes } });
			expect(strike({ key: 'Escape' }).stopPropagation, classes.join(' ')).toHaveBeenCalledTimes(1);
		}
	});

	// The page is heard before the window, where the workspace listens.
	it('keeps a real Escape on the bare page from the window, and one in the view too', () => {
		const root = document.body.createDiv();
		const offs: (() => void)[] = [];
		let inFront = true;
		const main = {};
		const shut = { collapsed: true };
		const view = {
			containerEl: root,
			leaf: { getRoot: () => main },
			app: {
				workspace: {
					leftSplit: shut,
					rightSplit: shut,
					containerEl: { doc: document },
					getActiveViewOfType: () => (inFront ? view : null),
				},
			},
			registerDomEvent: (el: EventTarget, type: string, listener: EventListener): void => {
				el.addEventListener(type, listener);
				offs.push(() => {
					el.removeEventListener(type, listener);
				});
			},
		} as unknown as ItemView;
		const heard = vi.fn();
		const atWindow = (event: Event): void => {
			heard((event as KeyboardEvent).key);
		};
		window.addEventListener('keydown', atWindow);
		offs.push(() => {
			window.removeEventListener('keydown', atWindow);
		});
		const strike = (target: EventTarget, key = 'Escape'): void => {
			target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
		};
		try {
			keepEscapeInView(view);
			strike(document.body);
			strike(root);
			expect(heard).not.toHaveBeenCalled();
			strike(document.body, 'Enter');
			expect(heard).toHaveBeenCalledExactlyOnceWith('Enter');
			// Another view in front: the page's Escape is Obsidian's again.
			inFront = false;
			strike(document.body);
			expect(heard).toHaveBeenLastCalledWith('Escape');
			expect(heard).toHaveBeenCalledTimes(2);
		} finally {
			for (const off of offs) off();
			root.remove();
		}
	});
});

describe('answerEscapeKey', () => {
	function strike(init: { isComposing?: boolean; defaultPrevented?: boolean }): {
		modal: Modal;
		event: KeyboardEvent;
		closed: ReturnType<typeof vi.fn>;
		prevented: ReturnType<typeof vi.fn>;
	} {
		const closed = vi.fn();
		const prevented = vi.fn();
		const modal = { close: closed } as unknown as Modal;
		const event = {
			isComposing: init.isComposing ?? false,
			defaultPrevented: init.defaultPrevented ?? false,
			preventDefault: prevented,
		} as unknown as KeyboardEvent;
		return { modal, event, closed, prevented };
	}

	it('closes the dialog on a plain Escape, as Obsidian does, and takes the key', () => {
		const { modal, event, closed, prevented } = strike({});
		expect(answerEscapeKey(modal, event)).toBeUndefined();
		expect(closed).toHaveBeenCalledTimes(1);
		expect(prevented).toHaveBeenCalledTimes(1);
	});

	it('leaves an Escape struck while an input method composes to the composition, and stops it there', () => {
		const { modal, event, closed, prevented } = strike({ isComposing: true });
		expect(answerEscapeKey(modal, event)).toBe(false);
		expect(closed).not.toHaveBeenCalled();
		expect(prevented).not.toHaveBeenCalled();
	});

	it('does nothing with an Escape something else answered already', () => {
		const { modal, event, closed, prevented } = strike({ defaultPrevented: true });
		expect(answerEscapeKey(modal, event)).toBeUndefined();
		expect(closed).not.toHaveBeenCalled();
		expect(prevented).not.toHaveBeenCalled();
	});
});
