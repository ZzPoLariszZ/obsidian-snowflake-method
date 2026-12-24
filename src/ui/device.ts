import { Platform } from 'obsidian';

/** The three bodies the stylesheet knows: `is-phone`, `is-tablet`, and neither. */
export type DeviceClass = 'desktop' | 'tablet' | 'phone';

/**
 * Obsidian's own rule for a phone against a tablet: under 600 px in either
 * dimension is a phone, read again at every resize, so an iPad in split view
 * can flip while the app runs. The rule speaks of the screen and not of the
 * device: a folding phone passes it once opened and stays a phone (1.16), so
 * the device is read from the body, in `deviceClass`, and this is kept for
 * the diagnostics.
 */
export const TABLET_QUERY = '(min-width: 600px) and (min-height: 600px)';

/** The one place the platform flag is read, so a test flips a single switch. */
export function isMobileDevice(): boolean {
	return Platform.isMobile;
}

/**
 * Whether the app's page is WebKit's, which is the iPhone and iPad app.
 * WebKit draws the browser's caret on a wrapped line from the previous
 * line's bottom down to this line's bottom, so under a tall line height it
 * stands high in the gap above the words and only a paragraph's first line
 * shows it in place; Chromium, on the desktop and Android, draws it on the
 * glyph box. Read here so a test flips a single switch.
 */
export function isWebKitApp(): boolean {
	return Platform.isIosApp;
}

type MediaWindow = Pick<Window, 'matchMedia'>;

/** Whether a document wears Obsidian's phone body, for code that mirrors the stylesheet. */
export function isPhoneBody(doc: Document): boolean {
	return doc.body.classList.contains('is-phone');
}

/**
 * The device class a window is drawn for: a desktop unless the app is the
 * mobile one, and there the body Obsidian has dressed, as the stylesheet
 * reads it. Not the screen's size, which parts from the body on a folding
 * phone: opened, its screen is a tablet's by the query while Obsidian and
 * every `is-phone` rule still take it for a phone, and a note floated by the
 * screen's word went into a layer those rules keep away.
 */
export function deviceClass(win: Pick<Window, 'document'>): DeviceClass {
	if (!isMobileDevice()) return 'desktop';
	return isPhoneBody(win.document) ? 'phone' : 'tablet';
}

/**
 * Whether a document is a phone's under Obsidian's native interface (1.16,
 * on by default), read from the body as the stylesheet reads it. There the
 * bars and the menus are the system's own, and each of the two sidebars is
 * a page of its own that the system slides.
 */
export function isNativePhoneBody(doc: Document): boolean {
	return isPhoneBody(doc) && doc.body.classList.contains('has-native-chrome');
}

/**
 * Whether a document is drawn with no ribbon and no button that opens one:
 * a phone under Obsidian's native interface. A phone never draws the ribbon
 * itself; its bottom bar ends in a button that lists the ribbon's actions,
 * and the native bar that replaces that bar holds commands alone. A tablet
 * keeps its ribbon either way.
 */
export function ribbonMissing(doc: Document): boolean {
	return isNativePhoneBody(doc);
}

/**
 * A phone that folds. Obsidian draws its bottom bar there from a fixed
 * list and puts the page that arranges the bar away, so the bar is not the
 * author's to set. The flag is the app's own and not in its public typings.
 */
export function isFoldableDevice(): boolean {
	return (Platform as { isFoldable?: boolean }).isFoldable === true;
}

/** A touch screen in front, whatever the app says of itself. */
export function coarsePointer(win: MediaWindow): boolean {
	return win.matchMedia('(pointer: coarse)').matches;
}

/** The three desktop systems the app runs on. */
export type DesktopSystem = 'mac' | 'win' | 'linux';

/**
 * The desktop system the app runs on, or null on a phone or a tablet and
 * on a desktop the app does not name. Read here so a test flips a single
 * switch.
 */
export function desktopSystem(): DesktopSystem | null {
	if (isMobileDevice()) return null;
	if (Platform.isMacOS) return 'mac';
	if (Platform.isWin) return 'win';
	return Platform.isLinux ? 'linux' : null;
}

/** Obsidian hides the status bar on mobile, so an item added there is never seen. */
export function statusBarShown(): boolean {
	return !isMobileDevice();
}

/**
 * Calls back when the device class flips while the app runs, read from the
 * body: Obsidian answers the same media query through a short debounce and
 * then dresses the body, and the stylesheet and the plugin's own readers go
 * by the body, so the query alone would report a flip the body has not yet
 * made. Nothing to watch on a desktop. Returns the release.
 */
export function watchDeviceClass(
	win: Pick<Window, 'document'>,
	callback: (next: DeviceClass, previous: DeviceClass) => void,
): () => void {
	if (!isMobileDevice()) return () => {};
	const body = win.document.body;
	const read = (): DeviceClass => deviceClass(win);
	let previous = read();
	const observer = new MutationObserver(() => {
		const next = read();
		if (next === previous) return;
		const was = previous;
		previous = next;
		callback(next, was);
	});
	observer.observe(body, { attributes: true, attributeFilter: ['class'] });
	return () => {
		observer.disconnect();
	};
}
