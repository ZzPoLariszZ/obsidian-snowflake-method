import { describe, expect, it, vi } from 'vitest';

import type { WorkspaceLeaf } from 'obsidian';

vi.mock('obsidian', async (importOriginal) => {
	const runtime = await importOriginal<typeof import('../helpers/obsidian-runtime')>();
	return {
		...runtime,
		Plugin: class {},
		ItemView: class {
			app: unknown;
			contentEl = { addClass: (): void => undefined, empty: (): void => undefined, dataset: {} as Record<string, string> };
			constructor(public leaf: { app: unknown }) { this.app = leaf.app; }
			setState(): Promise<void> { return Promise.resolve(); }
			registerDomEvent(): void {}
		},
		Scope: class { register(): void {} },
		FuzzySuggestModal: class extends runtime.Modal {},
		SuggestModal: class extends runtime.Modal {},
	};
});

import SnowflakeMethodPlugin from '../../src/main';
import type { CorkboardControls } from '../../src/ui/corkboard-bridge';
import { sceneFilters } from '../../src/ui/scene-filters';
import type { CorkboardPreferences, CorkboardView } from '../../src/ui/story-structure-state';
import { SnowflakeStoryStructureView } from '../../src/ui/story-structure-view';
import type { DashboardHost, ProjectDashboardModel } from '../../src/ui/view-model';

const firstProject = 'First/First.md';
const secondProject = 'Second/Second.md';
const firstProjectId = 'project-first';
const secondProjectId = 'project-second';
const preferenceKey = (projectId: string, view?: string): string =>
	view === undefined ? `snowflake-method-corkboard-preferences:${projectId}` : `snowflake-method-corkboard-preferences:${projectId}:${view}`;

function preferenceStore(initial: Record<string, unknown> = {}) {
	const stored = new Map(Object.entries(initial));
	const app = {
		loadLocalStorage: vi.fn((key: string): unknown => stored.get(key)),
		saveLocalStorage: vi.fn((key: string, value: unknown) => { stored.set(key, value); }),
	};
	const plugin = Object.create(SnowflakeMethodPlugin.prototype) as {
		corkboardPreferences(projectId: string, view?: CorkboardView): Partial<CorkboardPreferences>;
		rememberCorkboardPreferences(projectId: string, changes: Partial<CorkboardPreferences>, onlyIfMissing?: boolean, view?: CorkboardView): void;
	};
	Object.assign(plugin, { app });
	return {
		stored, app,
		read: (projectId: string, view?: CorkboardView) => plugin.corkboardPreferences(projectId, view),
		write: (projectId: string, changes: Partial<CorkboardPreferences>, onlyIfMissing?: boolean, view?: CorkboardView) =>
			plugin.rememberCorkboardPreferences(projectId, changes, onlyIfMissing, view),
	};
}

function workspaceView(store: ReturnType<typeof preferenceStore>) {
	const workspace = { layoutReady: true, requestSaveLayout: vi.fn(), containerEl: { doc: {} } };
	const loadDashboardModel = vi.fn((path: string) => Promise.resolve({
		path, projectId: path === firstProject ? firstProjectId : secondProjectId, title: path, locale: 'en',
	} as ProjectDashboardModel));
	const view = new SnowflakeStoryStructureView({
		app: { scope: {}, workspace },
	} as unknown as WorkspaceLeaf, {
		host: { loadDashboardModel } as unknown as DashboardHost,
		fingerprint: () => 'en',
		recentProjectPath: () => firstProject,
		corkboardPreferences: store.read,
		rememberCorkboardPreferences: store.write,
		corkboard: () => { throw new Error('The frame is stubbed in this test.'); },
		timeline: () => { throw new Error('The frame is stubbed in this test.'); },
		beatSheet: () => { throw new Error('The frame is stubbed in this test.'); },
		freeform: () => { throw new Error('The frame is stubbed in this test.'); },
		freeformCanvas: () => { throw new Error('The engine is stubbed in this test.'); },
		relationshipGraphCanvas: () => { throw new Error('The engine is stubbed in this test.'); },
		relationshipGraph: () => { throw new Error('The frame is stubbed in this test.'); },
	});
	// Keep the real view lifecycle, preference storage and board callbacks;
	// scene rendering does not affect which settings survive closing a tab.
	Object.assign(view, {
		renderFrame: vi.fn(), updateHeader: vi.fn(),
		renderError: (error: unknown) => { throw error; },
	});
	const controls = (view as unknown as { controls(): CorkboardControls }).controls();
	return { view, controls, workspace, loadDashboardModel };
}

async function openView(
	store: ReturnType<typeof preferenceStore>,
	projectPath = firstProject,
	corkboard?: Record<string, unknown>,
) {
	const fixture = workspaceView(store);
	await fixture.view.setState({ projectPath, corkboard }, { history: false });
	await fixture.view.onOpen();
	return fixture;
}

describe('corkboard preferences across closed tabs', () => {
	it('reopens with the chosen card style and order, without grouping, search or filters', async () => {
		const store = preferenceStore();
		const first = await openView(store);
		first.controls.memory.mode = 'extended';
		first.controls.remember({ mode: 'extended' });
		first.controls.memory.reversed = true;
		first.controls.remember({ reversed: true });
		first.controls.memory.group = 'pov';
		first.controls.remember();
		first.controls.memory.query = 'missing permit';
		first.controls.memory.filters.status = 'in-progress';
		first.controls.memory.scrollTop = 900;
		const savesBeforeClose = store.app.saveLocalStorage.mock.calls.length;

		await first.view.onClose();
		expect(store.app.saveLocalStorage).toHaveBeenCalledTimes(savesBeforeClose);
		const reopened = await openView(store);

		expect(reopened.controls.memory).toEqual({
			mode: 'extended', reversed: true, group: '', view: 'scene', query: '',
			cardWidth: 0, cardHeight: 0, textSize: 0,
			filters: sceneFilters(), scrollTop: 0,
		});
		expect(store.stored.get(preferenceKey(firstProjectId))).toEqual({ mode: 'extended', reversed: true });
	});

	it('keeps different project preferences independent', async () => {
		const store = preferenceStore();
		const first = await openView(store);
		first.controls.memory.mode = 'compact';
		first.controls.remember({ mode: 'compact' });
		const second = await openView(store, secondProject);
		second.controls.memory.mode = 'extended';
		second.controls.memory.reversed = true;
		second.controls.remember({ mode: 'extended', reversed: true });
		await first.view.onClose();
		await second.view.onClose();

		expect((await openView(store)).controls.memory).toMatchObject({ mode: 'compact', reversed: false });
		expect((await openView(store, secondProject)).controls.memory).toMatchObject({ mode: 'extended', reversed: true });
	});

	it('preserves a restored tab layout over defaults without replacing shared preferences', async () => {
		const store = preferenceStore({
			[preferenceKey(firstProjectId)]: { mode: 'extended', reversed: true },
		});
		const restored = await openView(store, firstProject, { mode: 'compact', reversed: false, group: 'status' });

		expect(restored.controls.memory).toMatchObject({ mode: 'compact', reversed: false, group: 'status' });
		expect(store.app.saveLocalStorage).not.toHaveBeenCalled();
		expect((await openView(store)).controls.memory).toMatchObject({ mode: 'extended', reversed: true, group: '' });
	});

	it('uses defaults for omitted restored fields and migrates only missing stored preferences', async () => {
		const store = preferenceStore({ [preferenceKey(firstProjectId)]: { mode: 'extended' } });
		const restored = await openView(store, firstProject, { reversed: true, group: 'pov' });

		expect(restored.controls.memory).toMatchObject({ mode: 'extended', reversed: true, group: 'pov' });
		expect(store.stored.get(preferenceKey(firstProjectId))).toEqual({ mode: 'extended', reversed: true });
	});

	it('does not overwrite an unknown saved mode while opening or changing order', async () => {
		const key = preferenceKey(firstProjectId);
		const store = preferenceStore({ [key]: { mode: 'future-mode', futureField: 'keep' } });
		const opened = await openView(store);
		expect(opened.controls.memory.mode).toBe('standard');
		expect(store.stored.get(key)).toEqual({ mode: 'future-mode', futureField: 'keep', reversed: false });
		opened.controls.remember({ reversed: true });
		expect(store.stored.get(key)).toEqual({ mode: 'future-mode', futureField: 'keep', reversed: true });
		opened.controls.remember({ mode: 'compact' });
		expect(store.stored.get(key)).toEqual({ mode: 'compact', futureField: 'keep', reversed: true });
	});

	it('does not let a stale tab grouping change or close overwrite another tab preference change', async () => {
		const store = preferenceStore();
		const stale = await openView(store);
		const current = await openView(store);
		current.controls.memory.mode = 'extended';
		current.controls.remember({ mode: 'extended' });
		current.controls.memory.reversed = true;
		current.controls.remember({ reversed: true });
		store.app.saveLocalStorage.mockClear();

		stale.controls.memory.group = 'pov';
		stale.controls.remember();
		await stale.view.onClose();

		expect(store.app.saveLocalStorage).not.toHaveBeenCalled();
		expect((await openView(store)).controls.memory).toMatchObject({ mode: 'extended', reversed: true, group: '' });
	});

	it('does not reapply shared defaults or save on a loaded tab refresh', async () => {
		const store = preferenceStore();
		const first = await openView(store);
		store.write(firstProjectId, { mode: 'extended', reversed: true });
		store.app.saveLocalStorage.mockClear();
		first.controls.memory.query = 'scene';
		first.controls.memory.group = 'pov';

		await first.view.refresh();
		await first.view.refresh();

		expect(first.controls.memory).toMatchObject({ mode: 'standard', reversed: false, group: 'pov', query: 'scene' });
		expect(store.app.saveLocalStorage).not.toHaveBeenCalled();
	});

	it('keeps every view of the board its own card style and direction, in the tab and in the project', async () => {
		const store = preferenceStore({ [preferenceKey(firstProjectId)]: { mode: 'extended', reversed: true } });
		const first = await openView(store);
		const tab = first.view as unknown as { showCorkboardView(view: CorkboardView): void; controls(): CorkboardControls; getState(): { corkboard: Record<string, unknown> } };
		// The character view opens on the board's own defaults, not the scene view's, and takes them as the project's for it.
		tab.showCorkboardView('character');
		const characters = tab.controls().memory;
		expect(characters).toMatchObject({ view: 'character', mode: 'standard', reversed: false, group: '' });
		expect(store.stored.get(preferenceKey(firstProjectId, 'character'))).toEqual({ mode: 'standard', reversed: false });
		characters.mode = 'gallery';
		tab.controls().remember({ mode: 'gallery' });
		characters.group = 'role';
		tab.controls().remember();
		expect(store.stored.get(preferenceKey(firstProjectId, 'character'))).toEqual({ mode: 'gallery', reversed: false });
		expect(store.stored.get(preferenceKey(firstProjectId))).toEqual({ mode: 'extended', reversed: true });
		expect(tab.getState().corkboard).toMatchObject({
			mode: 'extended', reversed: true, view: 'character',
			views: { character: { mode: 'gallery', group: 'role', reversed: false } },
		});
		// Back on the scenes, nothing of theirs moved; the layout restores each view's own.
		tab.showCorkboardView('scene');
		expect(tab.controls().memory).toMatchObject({ view: 'scene', mode: 'extended', reversed: true });
		await first.view.onClose();
		const reopened = await openView(store, firstProject, { view: 'character', views: { character: { mode: 'gallery', group: 'role', reversed: false } } });
		const again = reopened.view as unknown as { controls(): CorkboardControls };
		expect(again.controls().memory).toMatchObject({ view: 'character', mode: 'gallery', group: 'role', reversed: false, query: '' });
		// A tab opened fresh takes the project's defaults for the view, without the grouping.
		const fresh = await openView(store);
		(fresh.view as unknown as { showCorkboardView(view: CorkboardView): void }).showCorkboardView('character');
		expect((fresh.view as unknown as { controls(): CorkboardControls }).controls().memory).toMatchObject({ mode: 'gallery', reversed: false, group: '' });
	});

	it('keeps the three sizes with the card style: in the tab, in the project, and for each view its own', async () => {
		const store = preferenceStore();
		const first = await openView(store);
		// Nothing is seeded for a size never set: the board's own is no entry at all.
		expect(store.stored.get(preferenceKey(firstProjectId))).toEqual({ mode: 'standard', reversed: false });
		first.controls.memory.cardWidth = 320;
		first.controls.memory.textSize = 16;
		first.controls.remember({ cardWidth: 320, textSize: 16 });
		expect(store.stored.get(preferenceKey(firstProjectId))).toEqual({ mode: 'standard', reversed: false, cardWidth: 320, textSize: 16 });
		const tab = first.view as unknown as { showCorkboardView(view: CorkboardView): void; controls(): CorkboardControls; getState(): { corkboard: Record<string, unknown> } };
		expect(tab.getState().corkboard).toMatchObject({ cardWidth: 320, cardHeight: 0, textSize: 16 });
		// Another view starts from the board's own, and keeps what it is given apart.
		tab.showCorkboardView('character');
		const characters = tab.controls().memory;
		expect(characters).toMatchObject({ cardWidth: 0, cardHeight: 0, textSize: 0 });
		characters.cardHeight = 352;
		tab.controls().remember({ cardHeight: 352 });
		expect(store.stored.get(preferenceKey(firstProjectId, 'character'))).toEqual({ mode: 'standard', reversed: false, cardHeight: 352 });
		expect(store.stored.get(preferenceKey(firstProjectId))).toEqual({ mode: 'standard', reversed: false, cardWidth: 320, textSize: 16 });
		expect(tab.getState().corkboard).toMatchObject({
			cardWidth: 320, textSize: 16,
			views: { character: { cardWidth: 0, cardHeight: 352, textSize: 0 } },
		});
		await first.view.onClose();
		// A tab opened fresh takes the project's sizes, for the scenes and for the view.
		const fresh = await openView(store);
		expect(fresh.controls.memory).toMatchObject({ cardWidth: 320, cardHeight: 0, textSize: 16 });
		(fresh.view as unknown as { showCorkboardView(view: CorkboardView): void }).showCorkboardView('character');
		expect((fresh.view as unknown as { controls(): CorkboardControls }).controls().memory).toMatchObject({ cardWidth: 0, cardHeight: 352, textSize: 0 });
		// A layout saved before the sliders names no size, and takes the project's too.
		const older = await openView(store, firstProject, { mode: 'compact', group: '', reversed: false });
		expect(older.controls.memory).toMatchObject({ mode: 'compact', cardWidth: 320, textSize: 16 });
		// A layout that names the board's own keeps it, whatever the project has since been given.
		const kept = await openView(store, firstProject, { mode: 'compact', group: '', reversed: false, cardWidth: 0, cardHeight: 0, textSize: 0 });
		expect(kept.controls.memory).toMatchObject({ cardWidth: 0, cardHeight: 0, textSize: 0 });
		// A size put back to the board's own is the project's from then on.
		kept.controls.remember({ cardWidth: 0 });
		expect(store.stored.get(preferenceKey(firstProjectId))).toEqual({ mode: 'standard', reversed: false, cardWidth: 0, textSize: 16 });
	});

	it('applies the project defaults when a view receives a different project', async () => {
		const store = preferenceStore({
			[preferenceKey(firstProjectId)]: { mode: 'compact', reversed: false },
			[preferenceKey(secondProjectId)]: { mode: 'extended', reversed: true },
		});
		const { view, controls } = await openView(store);

		await view.setState({ projectPath: secondProject }, { history: false });

		expect(controls.memory).toMatchObject({ mode: 'extended', reversed: true });
		expect(store.app.saveLocalStorage).not.toHaveBeenCalled();
	});
});

describe('stored corkboard preferences', () => {
	it('merges changed fields with the latest stored preferences', () => {
		const store = preferenceStore({ [preferenceKey(firstProjectId)]: { mode: 'extended', reversed: false } });

		store.write(firstProjectId, { reversed: true });
		expect(store.read(firstProjectId)).toEqual({ mode: 'extended', reversed: true });
		store.write(firstProjectId, { mode: 'compact' });
		expect(store.read(firstProjectId)).toEqual({ mode: 'compact', reversed: true });
	});

	it.each([null, 'compact', []])('ignores malformed storage: %j', (value) => {
		const store = preferenceStore({ [preferenceKey(firstProjectId)]: value });

		expect(store.read(firstProjectId)).toEqual({});
		store.write(firstProjectId, { mode: 'compact' });
		expect(store.stored.get(preferenceKey(firstProjectId))).toEqual({ mode: 'compact' });
	});

	it('reads known durable fields while preserving other stored fields on writes', () => {
		const store = preferenceStore({
			[preferenceKey(firstProjectId)]: { mode: 'compact', reversed: true, group: 'pov', query: 'scene' },
		});

		expect(store.read(firstProjectId)).toEqual({ mode: 'compact', reversed: true });
		store.write(firstProjectId, { mode: 'extended' });
		expect(store.stored.get(preferenceKey(firstProjectId))).toEqual({ mode: 'extended', reversed: true, group: 'pov', query: 'scene' });
	});

	it('preserves a newer card mode until the author explicitly changes that field', () => {
		const store = preferenceStore({
			[preferenceKey(firstProjectId)]: { mode: 'future-mode', reversed: false, futureLayout: { columns: 4 } },
		});
		expect(store.read(firstProjectId)).toEqual({ reversed: false });
		store.write(firstProjectId, { reversed: true });
		expect(store.stored.get(preferenceKey(firstProjectId))).toEqual({ mode: 'future-mode', reversed: true, futureLayout: { columns: 4 } });
		store.write(firstProjectId, { mode: 'compact' });
		expect(store.stored.get(preferenceKey(firstProjectId))).toEqual({ mode: 'compact', reversed: true, futureLayout: { columns: 4 } });
	});
});
