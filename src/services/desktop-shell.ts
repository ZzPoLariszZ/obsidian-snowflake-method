import type { DesktopFrame } from '../domain';

/**
 * The desktop's own parts the plugin asks. For the screen recording: a
 * folder chosen in the system's dialog, a file shown in the file manager or
 * moved to the Trash, whether macOS lets Obsidian record the screen, and
 * which window and which screen Obsidian is. For the export: a sheet
 * printed to PDF. All of it is Electron's, read off the window as the app's
 * own code reads it. None of it is in the published API, so every reach
 * goes through a guard, and a part that is not there is an ability the
 * plugin goes without rather than a throw. On a phone or a tablet there is
 * no Electron and no shell at all.
 *
 * Nothing here reads or writes a file: the dialog and the file manager are
 * the system's, shown to the author, and a printed sheet is handed back as
 * bytes for the Vault to keep.
 */

export interface DesktopShell {
	/** Asks the author for a folder in the system's own dialog. Null where none was chosen. */
	pickFolder(startAt: string | null): Promise<string | null>;
	/** The system's folder for videos, where it names one. */
	videosFolder(): string | null;
	/** Whether macOS lets Obsidian record the screen. Unknown off a Mac, and where it cannot be asked. */
	screenAccess(): 'granted' | 'denied' | 'unknown';
	/** Obsidian's main window as the system names it to a recorder: `window:1234:0`. */
	windowSource(): string | null;
	/**
	 * The screen the main window stands on: where its corner is, its number
	 * among the screens, the main one being 1, and the number the system
	 * itself knows it by, where the desktop says. The corner is given twice:
	 * as the desktop counts it, and in pixels. The two differ on Windows
	 * and Linux wherever a screen is scaled, and OBS counts in pixels.
	 */
	screen(): {
		origin: { x: number; y: number };
		pixelOrigin: { x: number; y: number };
		index: number;
		id: number | null;
	} | null;
	/**
	 * Every screen there is, the main one first: its place and size on the
	 * desktop, and the number the system knows it by, where the desktop says.
	 */
	displays(): { frame: DesktopFrame; id: number | null }[];
	/** Shows a file in the system's file manager. */
	reveal(path: string): void;
	/** Opens a folder in the system's file manager. */
	openFolder(path: string): void;
	/** Moves a file to the Trash. False where it could not. */
	trash(path: string): Promise<boolean>;
	/** Opens the system's own page on what may record the screen. */
	openScreenPrivacy(): void;
	/**
	 * Whether Obsidian's own command line interface is switched on, under
	 * General in its settings. Null where this build of the app cannot be
	 * asked. While it is off the app turns every command away itself, so
	 * nothing sent to the plugin's own command arrives.
	 */
	commandLine(): boolean | null;
	/**
	 * Prints a sheet of HTML to PDF and answers the file's bytes, or null
	 * where it could not. The sheet is printed in a window of its own that
	 * is never shown and runs no script, and is gone again when this
	 * answers. The margin, in inches, is the one the sheet's own page rule
	 * sets, said again for a print that reads its own figures first. A
	 * footer, where one is given, is the markup of a line the print sets in
	 * the bottom margin of every page.
	 */
	printToPdf(html: string, margin: number, footer?: string | null): Promise<ArrayBuffer | null>;
}

/** macOS's page on what may record the screen, by the address the system itself gives it. */
const SCREEN_PRIVACY_PAGE = 'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture';

/** The name the app asks its own command line switch under. */
const COMMAND_LINE_SWITCH = 'cli';

/**
 * The window a sheet is printed in: never shown, and with nothing switched
 * on that a sheet of text does not need. No script runs in it, it reaches
 * neither Node nor the app, and it is boxed in as any page of the web is.
 */
const PRINT_WINDOW = {
	show: false,
	webPreferences: {
		javascript: false,
		nodeIntegration: false,
		contextIsolation: true,
		sandbox: true,
		webviewTag: false,
		spellcheck: false,
	},
} as const;

/** How long one sheet may take before it is given up, so no export waits for ever: five minutes. */
const PRINT_LIMIT_MS = 300_000;

/** The bytes a print answered with, copied out of whatever held them, or null where they are no PDF. */
function pdfBytes(printed: unknown): ArrayBuffer | null {
	if (!ArrayBuffer.isView(printed)) return null;
	const bytes = new Uint8Array(printed.byteLength);
	bytes.set(new Uint8Array(printed.buffer, printed.byteOffset, printed.byteLength));
	// Every PDF begins by saying it is one.
	const says = [0x25, 0x50, 0x44, 0x46];
	return says.every((byte, at) => bytes[at] === byte) ? bytes.buffer : null;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null;

/** One part of Electron by its name, or null where this build has none. */
function part(owner: unknown, name: string): Record<string, unknown> | null {
	if (!isRecord(owner)) return null;
	const found = owner[name];
	return isRecord(found) ? found : null;
}

/** Calls one of a part's functions by its name, and answers undefined where it has none or it throws. */
function ask(owner: Record<string, unknown> | null, name: string, ...args: unknown[]): unknown {
	if (owner === null) return undefined;
	const candidate = owner[name];
	if (typeof candidate !== 'function') return undefined;
	try {
		return (candidate as (this: unknown, ...given: unknown[]) => unknown).call(owner, ...args);
	} catch {
		return undefined;
	}
}

const figure = (value: unknown): number | null =>
	typeof value === 'number' && Number.isFinite(value) ? value : null;

function frameOf(display: unknown): DesktopFrame | null {
	const bounds = part(display, 'bounds');
	const x = figure(bounds?.x);
	const y = figure(bounds?.y);
	const width = figure(bounds?.width);
	const height = figure(bounds?.height);
	if (x === null || y === null || width === null || height === null) return null;
	return width > 0 && height > 0 ? { x, y, width, height } : null;
}

/** The desktop's shell as a window reaches it, or null where the window has no Electron. */
export function desktopShell(win: Window): DesktopShell | null {
	const remote = part(part(win, 'electron'), 'remote');
	if (remote === null) return null;
	const dialog = part(remote, 'dialog');
	const app = part(remote, 'app');
	const shell = part(remote, 'shell');
	const screen = part(remote, 'screen');
	const system = part(remote, 'systemPreferences');
	const mainWindow = (): Record<string, unknown> | null => {
		const found = ask(remote, 'getCurrentWindow');
		return isRecord(found) ? found : null;
	};
	/**
	 * Every screen there is, the main one first, the rest in the system's
	 * order. The one list both answers below are read from, so a screen's
	 * number and its place among the screens can never disagree.
	 */
	const ordered = (): { frame: DesktopFrame; id: number | null }[] => {
		const all = ask(screen, 'getAllDisplays');
		const main = frameOf(ask(screen, 'getPrimaryDisplay'));
		const found = (Array.isArray(all) ? (all as unknown[]) : []).flatMap((display) => {
			const frame = frameOf(display);
			return frame === null ? [] : [{ frame, id: isRecord(display) ? figure(display.id) : null }];
		});
		const isMain = (entry: { frame: DesktopFrame }): boolean =>
			main !== null && entry.frame.x === main.x && entry.frame.y === main.y;
		return [...found.filter(isMain), ...found.filter((entry) => !isMain(entry))];
	};
	return {
		pickFolder: async (startAt) => {
			const window = mainWindow();
			const options = {
				properties: ['openDirectory', 'createDirectory'],
				...(startAt === null ? {} : { defaultPath: startAt }),
			};
			let answered: unknown;
			try {
				answered = await (window === null
					? ask(dialog, 'showOpenDialog', options)
					: ask(dialog, 'showOpenDialog', window, options));
			} catch {
				return null;
			}
			if (!isRecord(answered) || answered.canceled === true || !Array.isArray(answered.filePaths)) return null;
			const first: unknown = (answered.filePaths as unknown[])[0];
			return typeof first === 'string' && first.length > 0 ? first : null;
		},
		videosFolder: () => {
			const found = ask(app, 'getPath', 'videos');
			return typeof found === 'string' && found.length > 0 ? found : null;
		},
		screenAccess: () => {
			const status = ask(system, 'getMediaAccessStatus', 'screen');
			if (status === 'granted') return 'granted';
			return status === 'denied' || status === 'restricted' ? 'denied' : 'unknown';
		},
		windowSource: () => {
			const source = ask(mainWindow(), 'getMediaSourceId');
			return typeof source === 'string' ? source : null;
		},
		screen: () => {
			const window = mainWindow();
			const frame = window === null ? undefined : ask(window, 'getBounds');
			const display = frame === undefined ? undefined : ask(screen, 'getDisplayMatching', frame);
			const found = frameOf(display);
			if (found === null) return null;
			const origin = { x: found.x, y: found.y };
			// The main screen is the first to a recorder, the rest follow in the system's order.
			const position = ordered().findIndex((entry) => entry.frame.x === origin.x && entry.frame.y === origin.y);
			const id = isRecord(display) ? figure(display.id) : null;
			// Electron turns a point into pixels on Windows and Linux alone. A Mac
			// has no such call, and there the plugin names a screen another way.
			const converted = ask(screen, 'dipToScreenPoint', { x: origin.x, y: origin.y });
			const px = isRecord(converted) ? figure(converted.x) : null;
			const py = isRecord(converted) ? figure(converted.y) : null;
			const pixelOrigin = px === null || py === null ? origin : { x: Math.round(px), y: Math.round(py) };
			return { origin, pixelOrigin, index: position === -1 ? 1 : position + 1, id };
		},
		displays: () => ordered(),
		reveal: (path) => {
			ask(shell, 'showItemInFolder', path);
		},
		openFolder: (path) => {
			void Promise.resolve(ask(shell, 'openPath', path)).catch(() => {});
		},
		trash: async (path) => {
			if (shell === null || typeof shell.trashItem !== 'function') return false;
			try {
				await (shell.trashItem as (this: unknown, target: string) => Promise<void>).call(shell, path);
				return true;
			} catch {
				return false;
			}
		},
		openScreenPrivacy: () => {
			void Promise.resolve(ask(shell, 'openExternal', SCREEN_PRIVACY_PAGE)).catch(() => {});
		},
		commandLine: () => {
			// Asked with nothing to set, which is how the app's own settings
			// page reads the switch before it draws it.
			const answered = ask(part(part(win, 'electron'), 'ipcRenderer'), 'sendSync', COMMAND_LINE_SWITCH, null);
			return typeof answered === 'boolean' ? answered : null;
		},
		printToPdf: async (html, margin, footer = null) => {
			const Sheet = remote.BrowserWindow;
			if (typeof Sheet !== 'function') return null;
			// The sheet is handed over by an address of this window's own
			// making, which no file stands behind and which ends with it.
			const address = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
			let sheet: Record<string, unknown> | null = null;
			let limit: number | null = null;
			// A window that is never shown would outlive the one that made
			// it, and an app with a window left does not quit. So it goes
			// when this page does, should that come before the print ends.
			const drop = (): void => {
				ask(sheet, 'destroy');
			};
			win.addEventListener('pagehide', drop);
			try {
				const made: unknown = new (Sheet as new (options: unknown) => unknown)(PRINT_WINDOW);
				sheet = isRecord(made) ? made : null;
				const contents = part(sheet, 'webContents');
				if (
					sheet === null ||
					contents === null ||
					typeof sheet.loadURL !== 'function' ||
					typeof contents.printToPDF !== 'function'
				) {
					return null;
				}
				const printing = (async (): Promise<unknown> => {
					await ask(sheet, 'loadURL', address);
					return ask(contents, 'printToPDF', {
						// The paper and the margins are the sheet's own page
						// rule's. The margins are said here as well, for an
						// Electron that read its own figures first, and the
						// old key says "the sheet's own" to one older still.
						preferCSSPageSize: true,
						margins: { top: margin, bottom: margin, left: margin, right: margin },
						marginsType: 0,
						// The headings as bookmarks a reader can jump by,
						// which are made from a file that says its structure.
						generateTaggedPDF: true,
						generateDocumentOutline: true,
						// A line at the foot of every page, where the sheet has
						// one. The head is given something empty to say, or the
						// print would set the date and the title there.
						...(footer === null
							? {}
							: {
									displayHeaderFooter: true,
									headerTemplate: '<span></span>',
									footerTemplate: footer,
								}),
					});
				})();
				const late = new Promise<null>((resolve) => {
					limit = win.setTimeout(() => {
						resolve(null);
					}, PRINT_LIMIT_MS);
				});
				return pdfBytes(await Promise.race([printing, late]));
			} catch {
				return null;
			} finally {
				win.removeEventListener('pagehide', drop);
				if (limit !== null) win.clearTimeout(limit);
				drop();
				URL.revokeObjectURL(address);
			}
		},
	};
}
