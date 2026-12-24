// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Platform } from 'obsidian';

// The real plugin decides where a sticky note goes; nothing of Obsidian's is
// reached beyond what the module needs to load.
vi.mock('obsidian', async (importOriginal) => {
	const runtime = await importOriginal<typeof import('../helpers/obsidian-runtime')>();
	return {
		...runtime,
		Plugin: class {},
		ItemView: class {},
		MarkdownView: class {},
		FuzzySuggestModal: class extends runtime.Modal {},
		SuggestModal: class extends runtime.Modal {},
	};
});

import SnowflakeMethodPlugin from '../../src/main';
import { TABLET_QUERY } from '../../src/ui/device';

/** A window over the test's document whose screen is as large as a tablet's. */
const tabletSized = {
	document,
	matchMedia: (query: string) => ({ matches: query === TABLET_QUERY }),
} as unknown as Window;

/** The plugin's two sticky decisions, over stand-ins that record what each reached for. */
function host() {
	const openBoard = vi.fn(() => Promise.resolve());
	const resolveProject = vi.fn(() => Promise.resolve(null));
	const layerFor = vi.fn();
	const closeAll = vi.fn();
	const anyOpen = vi.fn(() => false);
	const plugin = Object.create(SnowflakeMethodPlugin.prototype) as {
		floatStickyNote(id: string, win: Window, options?: { mode: 'editing'; focus: boolean }): Promise<void>;
		reconcileStickyFloats(): Promise<void>;
	};
	Object.assign(plugin, {
		app: { workspace: { containerEl: { win: tabletSized, doc: document } } },
		settings: { recentProjectPath: 'Novel/Project.md' },
		openStickyNotesView: openBoard,
		resolveProject,
		stickyLayerFor: layerFor,
		stickyLayers: new Map([[document, { closeAll, hasAny: () => false }]]),
		stickyNoteHub: { anyOpen },
	});
	return { plugin, openBoard, resolveProject, layerFor, closeAll, anyOpen };
}

/**
 * The stylesheet keeps the floating layer away under every `is-phone` body,
 * so a note may float only where the body is not a phone's. An opened
 * folding phone is the case that parts the two readings: Obsidian 1.16
 * keeps its body a phone's while its screen is as large as a tablet's.
 */
describe('where a sticky note goes on a mobile device', () => {
	afterEach(() => {
		Platform.isMobile = false;
		document.body.className = '';
	});

	it('opens the board for a new note on an opened folding phone, and floats nothing', async () => {
		Platform.isMobile = true;
		document.body.className = 'is-mobile is-phone is-fold-open';
		const { plugin, openBoard, resolveProject, layerFor } = host();
		await plugin.floatStickyNote('note', tabletSized, { mode: 'editing', focus: true });
		expect(openBoard).toHaveBeenCalledTimes(1);
		expect(resolveProject).not.toHaveBeenCalled();
		expect(layerFor).not.toHaveBeenCalled();
	});

	it('opens the board on a phone that does not fold', async () => {
		Platform.isMobile = true;
		document.body.className = 'is-mobile is-phone';
		const { plugin, openBoard, layerFor } = host();
		await plugin.floatStickyNote('note', tabletSized);
		expect(openBoard).toHaveBeenCalledTimes(1);
		expect(layerFor).not.toHaveBeenCalled();
	});

	it('goes on to float on a tablet, and on the desktop', async () => {
		Platform.isMobile = true;
		document.body.className = 'is-mobile is-tablet';
		const tablet = host();
		await tablet.plugin.floatStickyNote('note', tabletSized);
		expect(tablet.openBoard).not.toHaveBeenCalled();
		expect(tablet.resolveProject).toHaveBeenCalledTimes(1);

		Platform.isMobile = false;
		document.body.className = '';
		const desktop = host();
		await desktop.plugin.floatStickyNote('note', tabletSized);
		expect(desktop.openBoard).not.toHaveBeenCalled();
		expect(desktop.resolveProject).toHaveBeenCalledTimes(1);
	});

	it('puts away what stands and makes no layer when an opened folding phone is brought level', async () => {
		Platform.isMobile = true;
		document.body.className = 'is-mobile is-phone is-fold-open';
		const { plugin, closeAll, anyOpen, layerFor } = host();
		await plugin.reconcileStickyFloats();
		expect(closeAll).toHaveBeenCalledTimes(1);
		expect(anyOpen).not.toHaveBeenCalled();
		expect(layerFor).not.toHaveBeenCalled();
	});

	it('keeps what stands on a tablet and has its layer ready', async () => {
		Platform.isMobile = true;
		document.body.className = 'is-mobile is-tablet';
		const { plugin, closeAll, anyOpen, layerFor } = host();
		await plugin.reconcileStickyFloats();
		expect(closeAll).not.toHaveBeenCalled();
		expect(anyOpen).toHaveBeenCalledTimes(1);
		expect(layerFor).toHaveBeenCalledTimes(1);
	});
});
