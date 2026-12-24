// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Platform } from 'obsidian';

import {
	TABLET_QUERY,
	coarsePointer,
	deviceClass,
	isFoldableDevice,
	isMobileDevice,
	isNativePhoneBody,
	isPhoneBody,
	ribbonMissing,
	statusBarShown,
	watchDeviceClass,
} from '../../src/ui/device';
import { nextFocusLevel } from '../../src/ui/view-model';

type Listener = () => void;

/** A window whose media answers are chosen, with a hand on the tablet query. */
function mediaWindow(answers: Record<string, boolean>) {
	const listeners = new Map<string, Set<Listener>>();
	const lists = new Map<string, { matches: boolean }>();
	const win = {
		matchMedia: (query: string) => {
			const list = lists.get(query) ?? { matches: answers[query] === true };
			lists.set(query, list);
			return {
				get matches() {
					return list.matches;
				},
				media: query,
				addEventListener: (_type: string, fn: Listener) => {
					if (!listeners.has(query)) listeners.set(query, new Set());
					listeners.get(query)?.add(fn);
				},
				removeEventListener: (_type: string, fn: Listener) => {
					listeners.get(query)?.delete(fn);
				},
			} as unknown as MediaQueryList;
		},
	};
	const flip = (query: string, matches: boolean): void => {
		const list = lists.get(query);
		if (list) list.matches = matches;
		for (const fn of listeners.get(query) ?? []) fn();
	};
	const count = (query: string): number => listeners.get(query)?.size ?? 0;
	return { win, flip, count };
}

afterEach(() => {
	Platform.isMobile = false;
	document.body.className = '';
});

/** A turn of the event loop, for the body's observer to report. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('device class', () => {
	it('is a desktop whatever the body says while the app is not the mobile one', () => {
		document.body.classList.add('is-phone');
		expect(isMobileDevice()).toBe(false);
		expect(deviceClass(window)).toBe('desktop');
		expect(statusBarShown()).toBe(true);
	});

	it('reads the body Obsidian dressed on the mobile app', () => {
		Platform.isMobile = true;
		document.body.className = 'is-mobile is-tablet';
		expect(deviceClass(window)).toBe('tablet');
		document.body.className = 'is-mobile is-phone';
		expect(deviceClass(window)).toBe('phone');
		expect(statusBarShown()).toBe(false);
	});

	// Obsidian 1.16 keeps a folding phone a phone when it opens, and every
	// `is-phone` rule of the stylesheet with it, while the opened screen is
	// large enough for the tablet query. Read from the query, the device
	// was a tablet there and a new sticky note floated into a hidden layer.
	it('keeps an opened folding phone a phone though its screen passes the tablet query', () => {
		Platform.isMobile = true;
		document.body.className = 'is-mobile is-phone is-fold-open';
		const opened = { document, matchMedia: mediaWindow({ [TABLET_QUERY]: true }).win.matchMedia };
		expect(opened.matchMedia(TABLET_QUERY).matches).toBe(true);
		expect(deviceClass(opened)).toBe('phone');
	});

	it('names the phone body and the coarse pointer from the document and window', () => {
		document.body.classList.remove('is-phone');
		expect(isPhoneBody(document)).toBe(false);
		document.body.classList.add('is-phone');
		expect(isPhoneBody(document)).toBe(true);
		document.body.classList.remove('is-phone');
		expect(coarsePointer(mediaWindow({ '(pointer: coarse)': true }).win)).toBe(true);
		expect(coarsePointer(mediaWindow({}).win)).toBe(false);
	});

	it('finds the ribbon missing on a phone under the native interface, and nowhere else', () => {
		document.body.className = 'is-phone has-native-chrome';
		expect(isNativePhoneBody(document)).toBe(true);
		expect(ribbonMissing(document)).toBe(true);
		// A phone's own bar ends in the button that lists the ribbon's actions.
		document.body.className = 'is-phone';
		expect(isNativePhoneBody(document)).toBe(false);
		expect(ribbonMissing(document)).toBe(false);
		// A tablet draws its ribbon whatever draws its bars.
		document.body.className = 'is-tablet has-native-chrome';
		expect(isNativePhoneBody(document)).toBe(false);
		expect(ribbonMissing(document)).toBe(false);
		document.body.className = '';
		expect(isNativePhoneBody(document)).toBe(false);
		expect(ribbonMissing(document)).toBe(false);
	});

	it("reads a folding phone from the app's own flag, and takes a build without the flag as none", () => {
		expect(isFoldableDevice()).toBe(false);
		const platform = Platform as { isFoldable?: boolean };
		platform.isFoldable = true;
		try {
			expect(isFoldableDevice()).toBe(true);
		} finally {
			delete platform.isFoldable;
		}
	});

	it('watches the body for the flip between tablet and phone and releases its watch', async () => {
		Platform.isMobile = true;
		document.body.classList.add('is-tablet');
		const seen = vi.fn();
		const release = watchDeviceClass(window, seen);
		document.body.classList.add('theme-dark');
		await settle();
		expect(seen).not.toHaveBeenCalled();
		document.body.classList.remove('is-tablet');
		document.body.classList.add('is-phone');
		await settle();
		expect(seen).toHaveBeenCalledExactlyOnceWith('phone', 'tablet');
		document.body.classList.remove('theme-dark');
		await settle();
		expect(seen).toHaveBeenCalledTimes(1);
		document.body.classList.remove('is-phone');
		document.body.classList.add('is-tablet');
		await settle();
		expect(seen).toHaveBeenLastCalledWith('tablet', 'phone');
		release();
		document.body.classList.add('is-phone');
		await settle();
		expect(seen).toHaveBeenCalledTimes(2);
	});

	it('watches nothing on a desktop', async () => {
		const seen = vi.fn();
		const release = watchDeviceClass(window, seen);
		document.body.classList.add('is-phone');
		await settle();
		expect(seen).not.toHaveBeenCalled();
		release();
	});
});

describe('focus ladder', () => {
	it('climbs to solo where the device offers it and stops at deep where it does not', () => {
		expect(nextFocusLevel('off', { solo: true })).toBe('on');
		expect(nextFocusLevel('deep', { solo: true })).toBe('solo');
		expect(nextFocusLevel('solo', { solo: true })).toBe('off');
		expect(nextFocusLevel('deep', { solo: false })).toBe('off');
		expect(nextFocusLevel('solo', { solo: false })).toBe('off');
		expect(nextFocusLevel('on', { solo: false })).toBe('deep');
	});
});
