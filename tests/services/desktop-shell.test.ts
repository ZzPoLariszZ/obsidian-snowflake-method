import { afterEach, describe, expect, it, vi } from 'vitest';

import { desktopShell, type DesktopShell } from '../../src/services/desktop-shell';

/**
 * The desktop's screens as Electron hands them over: each with a number and
 * its place, one of them the primary, and one the window stands on.
 */
interface Display {
	id: number;
	bounds: { x: number; y: number; width: number; height: number };
}

const MAIN: Display = { id: 1, bounds: { x: 0, y: 0, width: 2560, height: 1440 } };
const LEFT: Display = { id: 2, bounds: { x: -1440, y: -690, width: 1440, height: 2560 } };
const RIGHT: Display = { id: 7, bounds: { x: 2560, y: 0, width: 1920, height: 1080 } };

function shellOf(options: {
	all: Display[];
	primary: Display | undefined;
	on: Display | undefined;
	pixels?: (point: { x: number; y: number }) => { x: number; y: number };
}): DesktopShell {
	const win = {
		electron: {
			remote: {
				getCurrentWindow: () => ({ getBounds: () => ({ x: 10, y: 10, width: 800, height: 600 }) }),
				screen: {
					getAllDisplays: () => options.all,
					getPrimaryDisplay: () => options.primary,
					getDisplayMatching: () => options.on,
					...(options.pixels === undefined ? {} : { dipToScreenPoint: options.pixels }),
				},
			},
		},
	} as unknown as Window;
	const shell = desktopShell(win);
	if (shell === null) throw new Error('A window with Electron has a shell.');
	return shell;
}

describe('the desktop’s screens', () => {
	it('lists every screen with the main one first, whatever order the desktop has them in', () => {
		const shell = shellOf({ all: [LEFT, MAIN, RIGHT], primary: MAIN, on: MAIN });
		expect(shell.displays()).toEqual([
			{ frame: MAIN.bounds, id: 1 },
			{ frame: LEFT.bounds, id: 2 },
			{ frame: RIGHT.bounds, id: 7 },
		]);
	});

	it('numbers the screen the window is on by its place in that same list', () => {
		for (const [on, index] of [
			[MAIN, 1],
			[LEFT, 2],
			[RIGHT, 3],
		] as const) {
			const shell = shellOf({ all: [LEFT, MAIN, RIGHT], primary: MAIN, on });
			const screen = shell.screen();
			expect(screen).toEqual({
				origin: { x: on.bounds.x, y: on.bounds.y },
				pixelOrigin: { x: on.bounds.x, y: on.bounds.y },
				index,
				id: on.id,
			});
			// The number and the list never disagree: the screen is the one the list has in that place.
			expect(shell.displays()[index - 1]?.id).toBe(on.id);
		}
	});

	it('counts from the first screen where the desktop names no main one', () => {
		const shell = shellOf({ all: [LEFT, MAIN], primary: undefined, on: MAIN });
		expect(shell.displays().map((display) => display.id)).toEqual([2, 1]);
		expect(shell.screen()?.index).toBe(2);
		expect(shellOf({ all: [LEFT, MAIN], primary: undefined, on: LEFT }).screen()?.index).toBe(1);
	});

	it('gives the screen’s corner in pixels where the desktop can turn points into them', () => {
		const scaled = shellOf({ all: [MAIN, RIGHT], primary: MAIN, on: RIGHT, pixels: (point) => ({ x: point.x * 1.5, y: point.y * 1.5 }) });
		expect(scaled.screen()).toMatchObject({ origin: { x: 2560, y: 0 }, pixelOrigin: { x: 3840, y: 0 }, index: 2 });
	});

	it('names no screen where the desktop cannot say which one the window is on, or gives it no size', () => {
		expect(shellOf({ all: [MAIN], primary: MAIN, on: undefined }).screen()).toBeNull();
		const flat = { id: 9, bounds: { x: 0, y: 0, width: 0, height: 0 } };
		expect(shellOf({ all: [MAIN, flat], primary: MAIN, on: flat }).screen()).toBeNull();
		// A screen with no size is no screen to record either.
		expect(shellOf({ all: [MAIN, flat], primary: MAIN, on: MAIN }).displays()).toEqual([{ frame: MAIN.bounds, id: 1 }]);
	});
});

describe('Obsidian’s own command line switch', () => {
	/** A window whose app answers the switch as given, and keeps what it was asked. */
	const windowOf = (answer: unknown, asked: unknown[][] = []): Window =>
		({
			electron: {
				remote: {},
				ipcRenderer: {
					sendSync: (...sent: unknown[]) => {
						asked.push(sent);
						if (answer instanceof Error) throw answer;
						return answer;
					},
				},
			},
		}) as unknown as Window;

	it('is read as the app’s own settings page reads it, with nothing sent to set', () => {
		const asked: unknown[][] = [];
		expect(desktopShell(windowOf(true, asked))?.commandLine()).toBe(true);
		expect(desktopShell(windowOf(false, asked))?.commandLine()).toBe(false);
		// Null is what the app takes for a question. True or false would set the switch.
		expect(asked).toEqual([
			['cli', null],
			['cli', null],
		]);
	});

	it('is not known where the app gives no answer to go by', () => {
		expect(desktopShell(windowOf(undefined))?.commandLine()).toBeNull();
		expect(desktopShell(windowOf('yes'))?.commandLine()).toBeNull();
		expect(desktopShell(windowOf(new Error('no such channel')))?.commandLine()).toBeNull();
		// A build with no way to ask at all.
		expect(desktopShell({ electron: { remote: {} } } as unknown as Window)?.commandLine()).toBeNull();
	});
});

/**
 * Electron's side of a print, as the shell reaches it: a window made by a
 * constructor, loaded from an address, printed through its contents, and
 * destroyed. Everything asked of it is written down.
 */
interface PrintRig {
	shell: DesktopShell;
	/** The options each window was made with. */
	made: unknown[];
	/** Every address made for a sheet, with the sheet that stands at it. */
	sheets: { address: string; sheet: Blob }[];
	/** The addresses each window was sent to. */
	loaded: string[];
	/** The addresses taken down again. */
	revoked: string[];
	/** The options each print was asked with. */
	printed: unknown[];
	destroyed: number;
	/** The limit set on a print, and whether it was taken off again. */
	timers: { ms: number; cleared: boolean; fire: () => void }[];
	/** What the page is listened to for while a print runs, by the event's name. */
	heard: Map<string, Set<() => void>>;
}

const PDF = new TextEncoder().encode('%PDF-1.4 the rest of a file');

function printRig(options: {
	/** What a print answers with. */
	answer?: unknown;
	load?: 'done' | 'refused' | 'never';
	print?: 'done' | 'refused';
	window?: 'whole' | 'none' | 'refused' | 'bare';
} = {}): PrintRig {
	const rig: Omit<PrintRig, 'shell'> = {
		made: [],
		sheets: [],
		loaded: [],
		revoked: [],
		printed: [],
		destroyed: 0,
		timers: [],
		heard: new Map(),
	};
	// The addresses are the page's own to make and to take down, so both are watched.
	vi.spyOn(URL, 'createObjectURL').mockImplementation((sheet) => {
		const address = `blob:app://obsidian.md/${String(rig.sheets.length + 1)}`;
		if (sheet instanceof Blob) rig.sheets.push({ address, sheet });
		return address;
	});
	vi.spyOn(URL, 'revokeObjectURL').mockImplementation((address) => {
		rig.revoked.push(address);
	});
	class Sheet {
		webContents = {
			printToPDF: (asked: unknown): Promise<unknown> => {
				rig.printed.push(asked);
				return options.print === 'refused'
					? Promise.reject(new Error('The print failed.'))
					: Promise.resolve('answer' in options ? options.answer : PDF);
			},
		};
		constructor(given: unknown) {
			if (options.window === 'refused') throw new Error('No window can be made.');
			rig.made.push(given);
		}
		loadURL(address: string): Promise<void> {
			if (options.load === 'never') return new Promise<void>(() => {});
			rig.loaded.push(address);
			return options.load === 'refused'
				? Promise.reject(new Error('The page did not load.'))
				: Promise.resolve();
		}
		destroy(): void {
			rig.destroyed += 1;
		}
	}
	class Bare {
		constructor(given: unknown) {
			rig.made.push(given);
		}
		destroy(): void {
			rig.destroyed += 1;
		}
	}
	const win = {
		electron: {
			remote: options.window === 'none' ? {} : { BrowserWindow: options.window === 'bare' ? Bare : Sheet },
		},
		setTimeout: (fire: () => void, ms: number): number => {
			rig.timers.push({ ms, cleared: false, fire });
			return rig.timers.length;
		},
		clearTimeout: (id: number): void => {
			const timer = rig.timers[id - 1];
			if (timer !== undefined) timer.cleared = true;
		},
		addEventListener: (name: string, heard: () => void): void => {
			const listeners = rig.heard.get(name) ?? new Set<() => void>();
			listeners.add(heard);
			rig.heard.set(name, listeners);
		},
		removeEventListener: (name: string, heard: () => void): void => {
			rig.heard.get(name)?.delete(heard);
		},
	} as unknown as Window;
	const shell = desktopShell(win);
	if (shell === null) throw new Error('A window with Electron has a shell.');
	return { shell, ...rig, get destroyed() { return rig.destroyed; } };
}

describe('a sheet printed to PDF', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('is printed in a window that is never shown and runs nothing, and the window is gone afterwards', async () => {
		const rig = printRig();
		const printed = await rig.shell.printToPdf('<!DOCTYPE html><title>钟楼</title><p>雪</p>', 1);
		expect(printed).toBeInstanceOf(ArrayBuffer);
		expect(new Uint8Array(printed ?? new ArrayBuffer(0))).toEqual(PDF);
		expect(rig.made).toEqual([
			{
				show: false,
				webPreferences: {
					javascript: false,
					nodeIntegration: false,
					contextIsolation: true,
					sandbox: true,
					webviewTag: false,
					spellcheck: false,
				},
			},
		]);
		// The sheet is handed over whole, as a page of HTML, by an address that ends with the print.
		expect(rig.sheets).toHaveLength(1);
		expect(rig.sheets[0]?.sheet.type).toBe('text/html;charset=utf-8');
		expect(await rig.sheets[0]?.sheet.text()).toBe('<!DOCTYPE html><title>钟楼</title><p>雪</p>');
		expect(rig.loaded).toEqual([rig.sheets[0]?.address]);
		expect(rig.revoked).toEqual([rig.sheets[0]?.address]);
		expect(rig.destroyed).toBe(1);
		// The limit set on the print is taken off once it has answered.
		expect(rig.timers.map((timer) => [timer.ms, timer.cleared])).toEqual([[300_000, true]]);
	});

	it('leaves the paper to the sheet\'s own page rule, says its margin again, and asks for the headings as bookmarks', async () => {
		const rig = printRig();
		await rig.shell.printToPdf('<p>x</p>', 0.7874);
		expect(rig.printed).toEqual([
			{
				preferCSSPageSize: true,
				margins: { top: 0.7874, bottom: 0.7874, left: 0.7874, right: 0.7874 },
				marginsType: 0,
				generateTaggedPDF: true,
				generateDocumentOutline: true,
			},
		]);
	});

	it('sets a line at the foot of every page where it is given one, and nothing at the head', async () => {
		const rig = printRig();
		const footer = '<div style="text-align:center">A. Writer</div>';
		await rig.shell.printToPdf('<p>x</p>', 1, footer);
		expect(rig.printed).toEqual([
			{
				preferCSSPageSize: true,
				margins: { top: 1, bottom: 1, left: 1, right: 1 },
				marginsType: 0,
				generateTaggedPDF: true,
				generateDocumentOutline: true,
				// The line is the print's own footer, as it was told. The head
				// is told something empty, or the print would set the date
				// and the title there.
				displayHeaderFooter: true,
				headerTemplate: '<span></span>',
				footerTemplate: footer,
			},
		]);
		// With no line to set, the print is asked for neither a head nor a foot.
		for (const none of [null, undefined]) {
			const bare = printRig();
			await bare.shell.printToPdf('<p>x</p>', 1, none);
			const asked = bare.printed[0] as Record<string, unknown> | undefined;
			expect(asked === undefined ? null : Object.keys(asked), String(none)).toEqual([
				'preferCSSPageSize',
				'margins',
				'marginsType',
				'generateTaggedPDF',
				'generateDocumentOutline',
			]);
		}
	});

	it('copies the bytes out of whatever held them', async () => {
		// Node hands a file over as a window on a larger store of bytes.
		const store = new Uint8Array(64);
		store.set(PDF, 16);
		const view = store.subarray(16, 16 + PDF.length);
		const printed = await printRig({ answer: view }).shell.printToPdf('<p>x</p>', 1);
		expect(printed?.byteLength).toBe(PDF.length);
		expect(printed).not.toBe(store.buffer);
		expect(new Uint8Array(printed ?? new ArrayBuffer(0))).toEqual(PDF);
	});

	it('answers nothing for what is no PDF', async () => {
		const answers = [new TextEncoder().encode('<html>'), new Uint8Array(0), 'a path', { data: PDF }, null, undefined];
		for (const [at, answer] of answers.entries()) {
			const rig = printRig({ answer });
			expect(await rig.shell.printToPdf('<p>x</p>', 1), `answer ${String(at)}`).toBeNull();
			expect(rig.destroyed).toBe(1);
			expect(rig.revoked).toEqual(rig.loaded);
		}
	});

	it('answers nothing where the page will not load or the print fails, and still takes the window down', async () => {
		const unloaded = printRig({ load: 'refused' });
		expect(await unloaded.shell.printToPdf('<p>x</p>', 1)).toBeNull();
		expect(unloaded.printed).toEqual([]);
		expect(unloaded.destroyed).toBe(1);
		expect(unloaded.revoked).toEqual(unloaded.loaded);

		const failed = printRig({ print: 'refused' });
		expect(await failed.shell.printToPdf('<p>x</p>', 1)).toBeNull();
		expect(failed.destroyed).toBe(1);
		expect(failed.revoked).toEqual(failed.loaded);
		expect(failed.timers.every((timer) => timer.cleared)).toBe(true);
	});

	it('answers nothing where Electron has no window to give, or gives one that cannot print', async () => {
		const none = printRig({ window: 'none' });
		expect(await none.shell.printToPdf('<p>x</p>', 1)).toBeNull();
		// Nothing is made where there is nothing to hand it to: no window, and no address.
		expect([none.made, none.destroyed, none.sheets]).toEqual([[], 0, []]);

		const refused = printRig({ window: 'refused' });
		expect(await refused.shell.printToPdf('<p>x</p>', 1)).toBeNull();
		expect(refused.destroyed).toBe(0);
		// The address made for it is taken down all the same.
		expect(refused.revoked).toEqual(refused.sheets.map((made) => made.address));

		const bare = printRig({ window: 'bare' });
		expect(await bare.shell.printToPdf('<p>x</p>', 1)).toBeNull();
		// A window was made, so it is taken down, though it could do nothing.
		expect([bare.made.length, bare.destroyed]).toEqual([1, 1]);
		expect(bare.revoked).toEqual(bare.sheets.map((made) => made.address));
	});

	it('takes the window down with the page that made it, should the page go first', async () => {
		const rig = printRig({ load: 'never' });
		const printing = rig.shell.printToPdf('<p>x</p>', 1);
		await Promise.resolve();
		await Promise.resolve();
		// While the print runs the page is listened to for its going.
		const leaving = [...(rig.heard.get('pagehide') ?? [])];
		expect(leaving).toHaveLength(1);
		expect(rig.destroyed).toBe(0);
		leaving[0]?.();
		expect(rig.destroyed).toBe(1);
		// A print that ends is listened for no longer.
		rig.timers[0]?.fire();
		await printing;
		expect([...(rig.heard.get('pagehide') ?? [])]).toEqual([]);
		const done = printRig();
		await done.shell.printToPdf('<p>x</p>', 1);
		expect([...(done.heard.get('pagehide') ?? [])]).toEqual([]);
	});

	it('gives up a print that never answers, so no export waits for ever', async () => {
		const rig = printRig({ load: 'never' });
		const printing = rig.shell.printToPdf('<p>x</p>', 1);
		// The window is made and the limit set before anything is waited on.
		await Promise.resolve();
		await Promise.resolve();
		expect(rig.timers).toHaveLength(1);
		rig.timers[0]?.fire();
		expect(await printing).toBeNull();
		expect(rig.destroyed).toBe(1);
		expect(rig.printed).toEqual([]);
		expect(rig.revoked).toEqual(rig.sheets.map((made) => made.address));
	});
});
