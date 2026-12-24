import { describe, expect, it, vi } from 'vitest';

import type { ViewState, WorkspaceLeaf } from 'obsidian';
import { CorkboardDom, type CorkboardElement } from '../helpers/corkboard-dom';

vi.mock('obsidian', async (importOriginal) => {
	const runtime = await importOriginal<typeof import('../helpers/obsidian-runtime')>();
	return {
		...runtime,
		Plugin: class {},
		ItemView: class {
			app: unknown;
			contentEl = { addClass: (): void => undefined, dataset: {} as Record<string, string> };
			constructor(public leaf: { app: unknown }) { this.app = leaf.app; }
			setState(): Promise<void> { return Promise.resolve(); }
			registerDomEvent(): void {}
		},
		Scope: class {
			readonly heard: { modifiers: string[]; key: string }[] = [];
			register(modifiers: string[], key: string): { modifiers: string[]; key: string } {
				const handler = { modifiers, key };
				this.heard.push(handler);
				return handler;
			}
			unregister(handler: { modifiers: string[]; key: string }): void {
				this.heard.splice(this.heard.indexOf(handler), 1);
			}
		},
		Keymap: { isModEvent: (event: MouseEvent) => event.metaKey ? 'tab' : false },
		FuzzySuggestModal: class extends runtime.Modal {},
		SuggestModal: class extends runtime.Modal {},
		SearchComponent: class extends runtime.SearchComponent {
			private readonly input: CorkboardElement;
			constructor(container: CorkboardElement) {
				super();
				this.input = container.createDiv({ cls: 'search-input-container' }).createEl('input');
			}
			setValue(value: string): this { this.input.value = value; return this; }
			onChange(handler: (value: string) => void): this {
				this.input.addEventListener('input', () => handler(this.input.value));
				return this;
			}
		},
	};
});

import SnowflakeMethodPlugin from '../../src/main';
import { t as translate } from '../../src/i18n';
import { renderCorkboard } from '../../src/ui/corkboard';
import type { CorkboardControls, CorkboardHandle } from '../../src/ui/corkboard-bridge';
import {
	STORY_STRUCTURE_VIEW_TYPE,
	SnowflakeStoryStructureView,
} from '../../src/ui/story-structure-view';
import type { BeatSheetControls } from '../../src/ui/beat-sheet-bridge';
import type { FreeformControls } from '../../src/ui/freeform-bridge';
import type { MountFreeformCanvas } from '../../src/ui/freeform-canvas-port';
import type { TimelineControls } from '../../src/ui/timeline-bridge';
import type { RelationshipGraphControls } from '../../src/ui/relationship-graph-bridge';
import type { DashboardHost, ProjectDashboardModel, SceneViewModel } from '../../src/ui/view-model';

const firstProject = 'First/First.md';
const secondProject = 'Second/Second.md';

function workspaceView() {
	let recent: string | null = secondProject;
	const workspace = {
		layoutReady: true,
		requestSaveLayout: vi.fn(),
		onLayoutReady: vi.fn((_callback: () => unknown) => undefined),
		containerEl: { doc: {} },
	};
	const loadDashboardModel = vi.fn((path: string) => Promise.resolve({
		path, projectId: path, title: path, locale: 'en',
	} as ProjectDashboardModel));
	const openStoryStructure = vi.fn(() => Promise.resolve());
	const activateProject = vi.fn();
	const timelineBridge = { read: vi.fn(() => Promise.resolve(null)), subscribe: vi.fn(() => () => undefined) };
	const timeline = vi.fn(() => timelineBridge);
	const beatSheetBridge = { read: vi.fn(() => Promise.resolve(null)), subscribe: vi.fn(() => () => undefined) };
	const beatSheet = vi.fn(() => beatSheetBridge);
	const freeformBridge = { read: vi.fn(() => Promise.resolve(null)), subscribe: vi.fn(() => () => undefined) };
	const freeform = vi.fn(() => freeformBridge);
	const relationshipGraphBridge = { read: vi.fn(() => Promise.resolve(null)), subscribe: vi.fn(() => () => undefined) };
	const relationshipGraph = vi.fn(() => relationshipGraphBridge);
	const freeformHandle = {
		refresh: vi.fn(), reveal: vi.fn(), remeasure: vi.fn(), saveFocusedBody: vi.fn(() => false), settle: vi.fn(), dispose: vi.fn(),
	};
	const freeformCanvas: MountFreeformCanvas = () => { throw new Error('The engine is stubbed in this test.'); };
	const renderFreeform = vi.fn((_host: HTMLElement, _controls: FreeformControls) => freeformHandle);
	const view = new SnowflakeStoryStructureView({
		app: { scope: {}, workspace },
	} as unknown as WorkspaceLeaf, {
		host: { loadDashboardModel, openStoryStructure, activateProject, timeline, beatSheet, freeform, relationshipGraph,
			getRecentStep: () => 8 } as unknown as DashboardHost,
		fingerprint: () => `en|${recent ?? ''}`,
		recentProjectPath: () => recent,
		corkboardPreferences: () => ({}),
		rememberCorkboardPreferences: vi.fn(),
		corkboard: () => { throw new Error('The frame is stubbed in this test.'); },
		timeline: () => { throw new Error('The frame is stubbed in this test.'); },
		beatSheet: () => { throw new Error('The frame is stubbed in this test.'); },
		freeform: renderFreeform,
		freeformCanvas,
		relationshipGraphCanvas: () => { throw new Error('The engine is stubbed in this test.'); },
		relationshipGraph: () => { throw new Error('The frame is stubbed in this test.'); },
	});
	const renderFrame = vi.fn();
	// Preserve the real state lifecycle and project reads; rendering the
	// corkboard and Obsidian tab headers is outside this ownership test.
	Object.assign(view, {
		renderFrame,
		updateHeader: vi.fn(),
		renderError: (error: unknown) => { throw error; },
	});
	return { view, workspace, loadDashboardModel, openStoryStructure, activateProject, renderFrame, timelineBridge, beatSheetBridge,
		freeformBridge, freeformHandle, freeformCanvas, renderFreeform, relationshipGraphBridge,
		setRecent: (path: string | null) => { recent = path; } };
}

describe('workspace header localization', () => {
	it.each(['en', 'zh-CN'] as const)('updates the visible header after the %s project loads', async (locale) => {
		const { view, loadDashboardModel } = workspaceView();
		const dom = new CorkboardDom();
		const header = dom.container.createDiv({ cls: 'view-header-title', text: 'Visualization workspace' });
		const tab = dom.container.createDiv({ cls: 'workspace-tab-header-inner-title' });
		Object.assign(view, { containerEl: dom.container });
		// Obsidian updates the tab label here, but initializes the visible
		// view title only once, before the asynchronous project read finishes.
		Object.assign(view.leaf, { updateHeader: () => tab.setText(view.getDisplayText()) });
		delete (view as unknown as { updateHeader?: () => void }).updateHeader;
		const { host } = (view as unknown as { controls(): CorkboardControls }).controls();
		const translateForProject: DashboardHost['translateForProject'] = (projectLocale, key, vars) =>
			translate(projectLocale ?? 'en', key, vars);
		Object.assign(host, { translateForProject });
		let finishRead!: (model: ProjectDashboardModel) => void;
		loadDashboardModel.mockImplementationOnce(() => new Promise((resolve) => { finishRead = resolve; }));
		await view.setState({ projectPath: firstProject }, { history: false });
		const opening = view.onOpen();
		expect(header.textContent).toBe('Visualization workspace');

		const title = locale === 'zh-CN' ? '中文小说' : 'Novel';
		const model = { path: firstProject, projectId: 'first', title, locale } as ProjectDashboardModel;
		finishRead(model);
		await opening;
		const expected = locale === 'zh-CN' ? '中文小说 · 卡片看板' : 'Novel · corkboard';
		expect(header.textContent).toBe(expected);
		expect(tab.textContent).toBe(expected);

		view.showVisualization('timeline');
		const timeline = locale === 'zh-CN' ? '中文小说 · 时间线' : 'Novel · timeline';
		expect(header.textContent).toBe(timeline);
		expect(tab.textContent).toBe(timeline);

		loadDashboardModel.mockResolvedValueOnce({ ...model, title: 'Renamed' });
		await view.refresh();
		expect(header.textContent).toBe(locale === 'zh-CN' ? 'Renamed · 时间线' : 'Renamed · timeline');
		expect(tab.textContent).toBe(header.textContent);
	});
});

describe('workspace unload', () => {
	it('marks the timeline before disposing it and settles it only once', () => {
		const { view } = workspaceView();
		const controls = (view as unknown as { timelineControls(): TimelineControls }).timelineControls();
		const dispose = vi.fn(() => { expect(controls.unloading?.()).toBe(true); });
		Object.assign(view, { board: { dispose } });
		expect(controls.unloading?.()).toBe(false);
		view.settleForUnload();
		view.settleForUnload();
		expect(dispose).toHaveBeenCalledOnce();
	});

	it('keeps the unload signal current for a timeline whose leaf already closed', async () => {
		const { view } = workspaceView();
		let unloading = false;
		const deps = (view as unknown as { deps: { unloading?: () => boolean } }).deps;
		deps.unloading = () => unloading;
		const controls = (view as unknown as { timelineControls(): TimelineControls }).timelineControls();
		Object.assign(view, { contentEl: { empty: vi.fn() } });
		await view.onClose();
		expect(controls.unloading?.()).toBe(false);
		unloading = true;
		expect(controls.unloading?.()).toBe(true);
	});

	it('does not recreate a board when an outstanding read finishes after unload', async () => {
		const { view, loadDashboardModel, renderFrame } = workspaceView();
		let finish!: (model: ProjectDashboardModel) => void;
		loadDashboardModel.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
		await view.setState({ projectPath: firstProject }, { history: false });
		const opening = view.onOpen();
		view.settleForUnload();
		finish({ path: firstProject, projectId: firstProject, locale: 'en' } as ProjectDashboardModel);
		await opening;
		await view.refresh();
		expect(renderFrame).not.toHaveBeenCalled();
		expect(loadDashboardModel).toHaveBeenCalledOnce();
	});
});

describe('workspace project ownership', () => {
	it('restores every freeform switch the layout keeps, the lock and the drawing to other nodes with them', async () => {
		const { view } = workspaceView();
		await view.onOpen();
		const freeform = { viewId: 'freeform-view-a', minimap: false, snap: true, snapObjects: true, readOnly: true };
		await view.setState({ projectPath: firstProject, freeform }, { history: false });
		expect(view.getState().freeform).toEqual(freeform);
	});

	it('keeps a restored project through dashboard switches and repeated refreshes', async () => {
		const { view, loadDashboardModel, setRecent } = workspaceView();
		await view.onOpen();
		await view.setState({ projectPath: firstProject, visualization: 'timeline' }, { history: false });
		loadDashboardModel.mockClear();

		setRecent(secondProject);
		await view.refresh();
		await view.refresh();

		expect(loadDashboardModel.mock.calls).toEqual([[firstProject], [firstProject]]);
		expect(view.projectPath()).toBe(firstProject);
		expect(view.getState()).toMatchObject({ projectPath: firstProject, visualization: 'timeline' });
	});

	it('waits for restored state and assigns a legacy tab to the recent project only once', async () => {
		const { view, workspace, loadDashboardModel, setRecent } = workspaceView();
		await view.onOpen();
		expect(loadDashboardModel).not.toHaveBeenCalled();

		await view.setState({ visualization: 'timeline' }, { history: false });
		expect(view.getState()).toMatchObject({ projectPath: secondProject });
		expect(workspace.requestSaveLayout).toHaveBeenCalled();
		loadDashboardModel.mockClear();
		setRecent(firstProject);
		await view.refresh();

		expect(loadDashboardModel).toHaveBeenCalledExactlyOnceWith(secondProject);
		expect(view.projectPath()).toBe(secondProject);
	});

	it('loads its saved project when startup layout becomes ready without a recent project', async () => {
		const { view, workspace, loadDashboardModel, renderFrame, setRecent } = workspaceView();
		workspace.layoutReady = false;
		setRecent(null);
		await view.onOpen();
		await view.setState({ projectPath: firstProject }, { history: false });
		expect(loadDashboardModel).not.toHaveBeenCalled();
		expect(workspace.onLayoutReady).toHaveBeenCalledOnce();

		workspace.layoutReady = true;
		workspace.onLayoutReady.mock.calls[0]?.[0]();
		await vi.waitFor(() => expect(renderFrame).toHaveBeenCalledOnce());

		expect(loadDashboardModel).toHaveBeenCalledExactlyOnceWith(firstProject);
		expect(view).toMatchObject({ model: { path: firstProject } });
	});

	it('hands the app its reading as the layout becomes ready, and nothing where it has none to do', async () => {
		const { view, workspace, renderFrame, setRecent } = workspaceView();
		workspace.layoutReady = false;
		setRecent(null);
		await view.onOpen();
		await view.setState({ projectPath: firstProject }, { history: false });
		const ready = workspace.onLayoutReady.mock.calls[0]?.[0];
		workspace.layoutReady = true;
		// From 1.15.1 the app keeps its picture of the last session over the
		// window until what a callback hands back is done: the frame is drawn
		// by then, and not a moment after the picture has gone.
		const reading = ready?.();
		expect(reading).toBeInstanceOf(Promise);
		expect(renderFrame).not.toHaveBeenCalled();
		await reading;
		expect(renderFrame).toHaveBeenCalledOnce();

		// A workspace whose state has yet to arrive has nothing to draw, and
		// hands back nothing: the state draws it when it lands.
		const early = workspaceView();
		early.workspace.layoutReady = false;
		early.setRecent(null);
		await early.view.onOpen();
		const unready = early.workspace.onLayoutReady.mock.calls[0]?.[0];
		expect(unready).toBeDefined();
		expect(unready?.()).toBeUndefined();
		expect(early.loadDashboardModel).not.toHaveBeenCalled();
	});

	it('retains an explicitly empty project instead of adopting another dashboard', async () => {
		const { view, loadDashboardModel } = workspaceView();
		await view.setState({ projectPath: null }, { history: false });
		await view.onOpen();
		await view.refresh();

		expect(loadDashboardModel).not.toHaveBeenCalled();
		expect(view.getState()).toMatchObject({ projectPath: null });
	});

	it('opens a modifier-clicked visualization for this workspace project', async () => {
		const { view, openStoryStructure } = workspaceView();
		await view.setState({ projectPath: firstProject }, { history: false });
		const choosing = view as unknown as { choose(key: string, event: MouseEvent): void };

		choosing.choose('timeline', { metaKey: true } as MouseEvent);

		expect(openStoryStructure).toHaveBeenCalledExactlyOnceWith('timeline', {
			newTab: true, projectPath: firstProject,
		});
	});

	it('activates the owning project for card operations after another dashboard became current', async () => {
		const { view, activateProject, setRecent } = workspaceView();
		await view.setState({ projectPath: firstProject }, { history: false });
		await view.onOpen();
		setRecent(secondProject);
		const controls = (view as unknown as { controls(): { activateProject(): void } }).controls();

		controls.activateProject();

		expect(activateProject).toHaveBeenCalledExactlyOnceWith(firstProject, 'en', 8);
	});

	it('discards an old project read when restored ownership changes during the read', async () => {
		const { view, loadDashboardModel, renderFrame } = workspaceView();
		let finishRead!: (model: ProjectDashboardModel) => void;
		loadDashboardModel.mockImplementationOnce(() => new Promise((resolve) => { finishRead = resolve; }));
		await view.setState({ projectPath: firstProject }, { history: false });
		const opening = view.onOpen();
		const switching = view.setState({ projectPath: secondProject }, { history: false });
		await Promise.resolve();

		finishRead({ path: firstProject, projectId: firstProject, locale: 'en' } as ProjectDashboardModel);
		await Promise.all([opening, switching]);

		expect(loadDashboardModel.mock.calls).toEqual([[firstProject], [secondProject]]);
		expect(renderFrame).toHaveBeenCalledOnce();
		expect(view).toMatchObject({ model: { path: secondProject } });
	});

	it('starts another project\'s character and kind views from that project, not from the views the tab held', async () => {
		const { view } = workspaceView();
		await view.setState({
			projectPath: firstProject,
			corkboard: { views: { character: { mode: 'extended', group: 'role' } } },
		}, { history: false });
		expect(view.getState()).toMatchObject({
			corkboard: { views: { character: { mode: 'extended', group: 'role', reversed: false } } },
		});
		await view.setState({ projectPath: secondProject }, { history: false });
		expect((view.getState() as { corkboard: { views: object } }).corkboard.views).toEqual({});
	});

	it('saves to the renamed project without replacing the open corkboard', async () => {
		const { view, loadDashboardModel, renderFrame } = workspaceView();
		const dom = new CorkboardDom();
		const originalPath = 'First/00_System/001_Project_Metadata.md';
		const renamedPath = 'Renamed/00_System/001_Project_Metadata.md';
		let scene: SceneViewModel = {
			id: 'scene', path: 'First/40_Scene/Opening.md', title: 'Opening', rank: 0,
			progressStatus: 'in-progress', aliases: [], categoryPaths: [],
			povPath: '', povName: '', povMissing: false,
			times: [], locations: [], characterPaths: [], conflict: 'An obstacle', color: null,
			linkedManuscript: [], worldStatus: [], relationships: [], events: '',
			customFields: '', revision: 'initial', healthIssues: [], gallery: [], galleryMain: null, readOnly: false,
		};
		loadDashboardModel.mockImplementation((path) => Promise.resolve({
			path, projectId: 'stable-project', title: 'Novel', locale: 'en',
			scenes: [scene], characters: [], worldbuildingKinds: [], manuscriptPaths: [], readOnly: false,
		} as unknown as ProjectDashboardModel));
		const patchScene = vi.fn<DashboardHost['patchScene']>(async (_id, patch, path) => {
			if (path !== renamedPath) throw new Error('The original project path no longer exists.');
			scene = { ...scene, progressStatus: patch.progressStatus ?? null, revision: 'saved' };
			return scene.revision;
		});
		const internals = view as unknown as {
			controls(): CorkboardControls;
			frameKey(): string;
			board: CorkboardHandle | null;
			shownFrame: string | null;
		};
		const controls = internals.controls();
		Object.assign(controls.app, { metadataCache: { getFirstLinkpathDest: () => null } });
		Object.assign(controls.host, { patchScene, translateForProject: (_locale: unknown, key: string) => key });
		renderFrame.mockImplementation(() => {
			internals.board?.dispose();
			dom.container.empty();
			internals.board = renderCorkboard(dom.container as unknown as HTMLElement, controls);
			internals.shownFrame = internals.frameKey();
		});
		await view.onOpen();
		await view.setState({ projectPath: originalPath }, { history: false });
		const card = dom.container.querySelector('.snowflake-method-corkboard-card')!;

		scene = { ...scene, path: 'Renamed/40_Scene/Opening.md' };
		await view.setState({ projectPath: renamedPath }, { history: false });
		expect(renderFrame).toHaveBeenCalledOnce();
		expect(dom.container.querySelector('.snowflake-method-corkboard-card')).toBe(card);
		const status = card.querySelector('.snowflake-method-corkboard-status-select')!;
		status.value = 'complete';
		status.dispatch('change');

		await vi.waitFor(() => {
			expect(patchScene).toHaveBeenCalledExactlyOnceWith('scene', {
				progressStatus: 'complete', expectedRevision: 'initial',
			}, renamedPath);
			expect(scene.progressStatus).toBe('complete');
		});
		internals.board?.dispose();
	});

	it.each(['rename', 'switch', 'clear'] as const)(
		'keeps the displayed search and filters consistent when project ownership changes: %s',
		async (change) => {
			const { view, loadDashboardModel, renderFrame } = workspaceView();
			const dom = new CorkboardDom();
			dom.height = 100;
			const originalPath = 'First/00_System/001_Project_Metadata.md';
			const nextPath = change === 'clear' ? null : 'Renamed/00_System/001_Project_Metadata.md';
			const scene = (id: string, title: string, status: SceneViewModel['progressStatus']): SceneViewModel => ({
				id, path: `First/40_Scene/${id}.md`, title, rank: 0,
				progressStatus: status, aliases: [], categoryPaths: [], povPath: '', povName: '', povMissing: false,
				times: [], locations: [], characterPaths: [], conflict: '', color: null, linkedManuscript: [],
				worldStatus: [], relationships: [], events: '', customFields: '', revision: 'initial',
				healthIssues: [], gallery: [], galleryMain: null, readOnly: false,
			});
			loadDashboardModel.mockImplementation((path) => Promise.resolve({
				path,
				projectId: path !== originalPath && change === 'switch' ? 'other-project' : 'stable-project',
				title: 'Novel', locale: 'en',
				scenes: [scene('match', 'Opening', 'in-progress'), scene('other', 'Finale', 'in-progress'),
					scene('complete', 'Opening again', 'complete')],
				characters: [], worldbuildingKinds: [], manuscriptPaths: [], readOnly: false,
			} as unknown as ProjectDashboardModel));
			const internals = view as unknown as {
				controls(): CorkboardControls;
				frameKey(): string;
				board: CorkboardHandle | null;
				shownFrame: string | null;
			};
			const controls = internals.controls();
			Object.assign(controls.app, { metadataCache: { getFirstLinkpathDest: () => null } });
			Object.assign(controls.host, {
				translateForProject: (_locale: unknown, key: string, vars?: Record<string, unknown>) =>
					key === 'table.filteredCount' ? `${String(vars?.shown)}/${String(vars?.total)}` : key,
			});
			renderFrame.mockImplementation(() => {
				internals.board?.dispose();
				dom.container.empty();
				internals.board = controls.model() === null ? null : renderCorkboard(dom.container as unknown as HTMLElement, controls);
				internals.shownFrame = internals.frameKey();
			});
			await view.onOpen();
			await view.setState({ projectPath: originalPath }, { history: false });
			const input = dom.container.querySelector('.snowflake-method-toolbar-search')!.querySelector('input')!;
			input.value = 'Opening';
			input.dispatch('input');
			dom.flushFrame();
			controls.memory.filters.status = 'in-progress';
			internals.board!.refresh();
			const card = dom.container.querySelector('.snowflake-method-corkboard-card')!;
			const scroller = dom.container.querySelector('.snowflake-method-corkboard-scroll')!;
			scroller.scrollTop = 24;
			scroller.dispatch('scroll');
			expect(dom.container.querySelector('.snowflake-method-prose-state')?.textContent).toBe('1/3');

			await view.setState({ projectPath: nextPath }, { history: false });

			if (change === 'rename') {
				expect(renderFrame).toHaveBeenCalledOnce();
				expect(dom.container.querySelector('.snowflake-method-toolbar-search')!.querySelector('input')).toBe(input);
				expect(input.value).toBe('Opening');
				expect(controls.memory).toMatchObject({ query: 'Opening', filters: { status: 'in-progress' }, scrollTop: 24 });
				expect(dom.container.querySelectorAll('.snowflake-method-corkboard-card')).toEqual([card]);
				expect(dom.container.querySelector('.snowflake-method-prose-state')?.textContent).toBe('1/3');
			} else {
				expect(controls.memory).toMatchObject({ query: '', filters: { status: 'all' }, scrollTop: 0 });
				expect(renderFrame).toHaveBeenCalledTimes(2);
				expect(input.isConnected).toBe(false);
				if (change === 'switch') {
					expect(dom.container.querySelector('.snowflake-method-toolbar-search')!.querySelector('input')?.value).toBe('');
					expect(dom.container.querySelector('.snowflake-method-prose-state')?.textContent).toBe('');
				} else {
					expect(internals.board).toBeNull();
				}
			}
			internals.board?.dispose();
		},
	);
});

function structureLeaf(projectPath: string, root: object, deferred = false) {
	const view = Object.create(SnowflakeStoryStructureView.prototype) as SnowflakeStoryStructureView;
	const showVisualization = vi.fn();
	const showCorkboardView = vi.fn();
	Object.assign(view, { showVisualization, showCorkboardView, projectPath: () => projectPath });
	let state: ViewState = {
		type: STORY_STRUCTURE_VIEW_TYPE,
		state: { projectPath, visualization: 'timeline' },
	};
	const leaf = {
		view: deferred ? {} : view,
		getRoot: () => root,
		getViewState: () => state,
		setViewState: vi.fn((next: ViewState) => { state = next; return Promise.resolve(); }),
		loadIfDeferred: vi.fn(async () => { await Promise.resolve(); leaf.view = view; }),
		detach: vi.fn(),
	};
	return { leaf, showVisualization, showCorkboardView };
}

function pluginWithProjects(deferred = false) {
	const root = {};
	const first = structureLeaf(firstProject, root);
	const second = structureLeaf(secondProject, root, deferred);
	const created = structureLeaf(secondProject, root, true);
	const workspace = {
		rootSplit: root,
		getLeavesOfType: vi.fn((type: string) => type === STORY_STRUCTURE_VIEW_TYPE ? [first.leaf, second.leaf] : []),
		getLeaf: vi.fn(() => created.leaf),
		setActiveLeaf: vi.fn(),
		revealLeaf: vi.fn(() => Promise.resolve()),
	};
	const plugin = Object.create(SnowflakeMethodPlugin.prototype) as SnowflakeMethodPlugin;
	Object.assign(plugin, { app: { workspace }, settings: { recentProjectPath: secondProject } });
	return { plugin, workspace, first, second, created };
}

describe('opening a project workspace', () => {
	it.each([false, true])('reuses only the requested project workspace (deferred: %s)', async (deferred) => {
		const { plugin, workspace, first, second } = pluginWithProjects(deferred);

		await plugin.openStoryStructure('beat-sheet');

		expect(workspace.getLeaf).not.toHaveBeenCalled();
		expect(first.leaf.loadIfDeferred).not.toHaveBeenCalled();
		expect(first.showVisualization).not.toHaveBeenCalled();
		expect(second.leaf.loadIfDeferred).toHaveBeenCalledOnce();
		expect(second.showVisualization).toHaveBeenCalledExactlyOnceWith('beat-sheet');
		expect(workspace.setActiveLeaf).toHaveBeenCalledWith(second.leaf, { focus: true });
	});

	it('creates a workspace when only another project is open', async () => {
		const { plugin, workspace, first, created } = pluginWithProjects();
		workspace.getLeavesOfType.mockReturnValue([first.leaf]);

		await plugin.openStoryStructure();

		expect(first.leaf.setViewState).not.toHaveBeenCalled();
		expect(workspace.getLeaf).toHaveBeenCalledExactlyOnceWith('tab');
		expect(created.leaf.setViewState).toHaveBeenCalledExactlyOnceWith({
			type: STORY_STRUCTURE_VIEW_TYPE, active: true,
			state: { projectPath: secondProject, visualization: 'corkboard-ordered' },
		});
	});

	it('adopts a deferred legacy workspace while preserving its saved visualization and corkboard settings', async () => {
		const { plugin, workspace, second } = pluginWithProjects(true);
		const corkboard = { mode: 'compact', group: 'pov', reversed: true };
		await second.leaf.setViewState({
			type: STORY_STRUCTURE_VIEW_TYPE,
			state: { visualization: 'timeline', corkboard },
		});
		second.leaf.setViewState.mockClear();

		await plugin.openStoryStructure();

		expect(workspace.getLeaf).not.toHaveBeenCalled();
		expect(second.leaf.setViewState).toHaveBeenCalledExactlyOnceWith({
			type: STORY_STRUCTURE_VIEW_TYPE, active: true,
			state: { projectPath: secondProject, visualization: 'timeline', corkboard },
		});
		expect(second.leaf.setViewState.mock.invocationCallOrder[0]).toBeLessThan(
			second.leaf.loadIfDeferred.mock.invocationCallOrder[0] ?? 0,
		);
		expect(workspace.setActiveLeaf).toHaveBeenCalledWith(second.leaf, { focus: true });
	});

	it('prefers a bound project workspace over an earlier legacy tab', async () => {
		const { plugin, workspace, first, second } = pluginWithProjects(true);
		await first.leaf.setViewState({
			type: STORY_STRUCTURE_VIEW_TYPE, state: { visualization: 'beat-sheet' },
		});
		first.leaf.setViewState.mockClear();

		await plugin.openStoryStructure();

		expect(workspace.getLeaf).not.toHaveBeenCalled();
		expect(first.leaf.setViewState).not.toHaveBeenCalled();
		expect(first.leaf.loadIfDeferred).not.toHaveBeenCalled();
		expect(second.leaf.loadIfDeferred).toHaveBeenCalledOnce();
		expect(workspace.setActiveLeaf).toHaveBeenCalledWith(second.leaf, { focus: true });
	});

	it('does not adopt a workspace with an explicitly empty project as a legacy tab', async () => {
		const { plugin, workspace, first, created } = pluginWithProjects();
		await first.leaf.setViewState({
			type: STORY_STRUCTURE_VIEW_TYPE,
			state: { projectPath: null, visualization: 'timeline' },
		});
		first.leaf.setViewState.mockClear();
		workspace.getLeavesOfType.mockReturnValue([first.leaf]);

		await plugin.openStoryStructure();

		expect(first.leaf.setViewState).not.toHaveBeenCalled();
		expect(first.leaf.loadIfDeferred).not.toHaveBeenCalled();
		expect(workspace.getLeaf).toHaveBeenCalledExactlyOnceWith('tab');
		expect(created.leaf.getViewState().state).toMatchObject({ projectPath: secondProject });
	});

	it('shows the corkboard on the view asked for in an open workspace', async () => {
		const { plugin, workspace, second } = pluginWithProjects();

		await plugin.openStoryStructure('corkboard-ordered', { corkboardView: 'character' });

		expect(workspace.getLeaf).not.toHaveBeenCalled();
		expect(second.leaf.setViewState).not.toHaveBeenCalled();
		expect(second.showVisualization).toHaveBeenCalledExactlyOnceWith('corkboard-ordered');
		expect(second.showCorkboardView).toHaveBeenCalledExactlyOnceWith('character');
	});

	it('starts a new workspace on the corkboard view asked for', async () => {
		const { plugin, workspace, first, created } = pluginWithProjects();
		workspace.getLeavesOfType.mockReturnValue([first.leaf]);

		await plugin.openStoryStructure('corkboard-ordered', { corkboardView: 'character' });

		expect(first.showCorkboardView).not.toHaveBeenCalled();
		expect(created.leaf.setViewState).toHaveBeenCalledExactlyOnceWith({
			type: STORY_STRUCTURE_VIEW_TYPE, active: true,
			state: { projectPath: secondProject, visualization: 'corkboard-ordered', corkboard: { view: 'character' } },
		});
		expect(created.showCorkboardView).toHaveBeenCalledExactlyOnceWith('character');
	});

	it('uses an explicit project for a new workspace even when another dashboard is current', async () => {
		const { plugin, workspace, created } = pluginWithProjects();

		await plugin.openStoryStructure('beat-sheet', { newTab: true, projectPath: firstProject });

		expect(workspace.getLeaf).toHaveBeenCalledExactlyOnceWith('tab');
		expect(created.leaf.setViewState).toHaveBeenCalledExactlyOnceWith({
			type: STORY_STRUCTURE_VIEW_TYPE, active: true,
			state: { projectPath: firstProject, visualization: 'beat-sheet' },
		});
	});

	it.each([false, true])('detaches only the archived project workspace (deferred: %s)', (deferred) => {
		const { plugin, workspace, first, second } = pluginWithProjects(deferred);
		workspace.getLeavesOfType.mockImplementation((...args: unknown[]) =>
			args[0] === STORY_STRUCTURE_VIEW_TYPE ? [first.leaf, second.leaf] : []);
		const detaching = plugin as unknown as { detachProjectViews(path: string): void };

		detaching.detachProjectViews('Second');

		expect(first.leaf.detach).not.toHaveBeenCalled();
		expect(second.leaf.detach).toHaveBeenCalledOnce();
	});

	it.each([false, true])('preserves workspace settings when its project folder is renamed (deferred: %s)', async (deferred) => {
		const { plugin, first, second } = pluginWithProjects(deferred);
		const renaming = plugin as unknown as {
			renameProjectViews(oldPath: string, newPath: string): Promise<void>;
		};

		await renaming.renameProjectViews('Second', 'Renamed');

		expect(first.leaf.setViewState).not.toHaveBeenCalled();
		expect(second.leaf.setViewState).toHaveBeenCalledExactlyOnceWith({
			type: STORY_STRUCTURE_VIEW_TYPE,
			state: { projectPath: 'Renamed/Second.md', visualization: 'timeline' },
		});
		expect(second.leaf.loadIfDeferred).not.toHaveBeenCalled();
	});
});

describe('the timeline tab', () => {
	it('mounts the timeline workspace in its own host, refreshes it in place and disposes it on a switch', async () => {
		const { view, timelineBridge } = workspaceView();
		const dom = new CorkboardDom();
		const handle = {
			refresh: vi.fn(), reveal: vi.fn(), remeasure: vi.fn(), saveFocusedBody: () => false, settle: vi.fn(), dispose: vi.fn(),
		};
		const timeline = vi.fn((_host: HTMLElement, _controls: TimelineControls) => handle);
		const deps = (view as unknown as { deps: { host: Record<string, unknown> } }).deps;
		Object.assign(deps, { timeline });
		Object.assign(deps.host, { translateForProject: (_locale: unknown, key: string) => key });
		delete (view as unknown as { renderFrame?: unknown }).renderFrame;
		Object.assign(view, { contentEl: dom.container });
		await view.setState({ projectPath: firstProject, visualization: 'timeline' }, { history: false });
		await view.onOpen();
		expect(timeline).toHaveBeenCalledOnce();
		const host = dom.container.querySelector('.snowflake-method-timeline-host')!;
		expect(host.parent?.classes.has('is-self-scrolling')).toBe(true);
		const controls = timeline.mock.calls[0]![1];
		expect(controls.bridge()).toBe(timelineBridge);
		expect(controls.bridge()).toBe(timelineBridge);
		expect(controls.projectPath()).toBe(firstProject);
		// The project shown is marked on the root, for the menu over words in a card's body.
		expect(dom.container.dataset.snowflakeProject).toBe(firstProject);
		await view.refresh();
		expect(handle.refresh).toHaveBeenCalledOnce();
		expect(handle.dispose).not.toHaveBeenCalled();
		view.showVisualization('corkboard-freeform');
		expect(handle.dispose).toHaveBeenCalledOnce();
		expect(dom.container.querySelector('.snowflake-method-timeline-host')).toBeNull();
		expect(view.getState()).toMatchObject({
			timeline: {
				pool: { mode: 'compact', group: '', reversed: false },
				lanes: { mode: 'compact', cardWidth: 0, cardHeight: 0, textSize: 0 },
				poolCollapsed: false,
				timeCollapsed: false,
			},
		});
	});

	it('keeps the look of the cards on the lanes with the tab, apart from the pool\'s', async () => {
		const { view } = workspaceView();
		const dom = new CorkboardDom();
		const handle = {
			refresh: vi.fn(), reveal: vi.fn(), remeasure: vi.fn(), saveFocusedBody: () => false, settle: vi.fn(), dispose: vi.fn(),
		};
		const timeline = vi.fn((_host: HTMLElement, _controls: TimelineControls) => handle);
		const deps = (view as unknown as { deps: { host: Record<string, unknown> } }).deps;
		Object.assign(deps, { timeline });
		Object.assign(deps.host, { translateForProject: (_locale: unknown, key: string) => key });
		delete (view as unknown as { renderFrame?: unknown }).renderFrame;
		Object.assign(view, { contentEl: dom.container });
		await view.setState({
			projectPath: firstProject,
			visualization: 'timeline',
			timeline: {
				pool: { mode: 'extended', group: 'pov', reversed: true, cardWidth: 300 },
				lanes: { mode: 'standard', cardWidth: 480, cardHeight: 320, textSize: 18 },
			},
		}, { history: false });
		await view.onOpen();
		const memory = timeline.mock.calls[0]![1].memory;
		expect(memory.lanes).toEqual({ mode: 'standard', cardWidth: 480, cardHeight: 320, textSize: 18 });
		expect(memory.pool).toMatchObject({ mode: 'extended', cardWidth: 300, cardHeight: 0, textSize: 0 });
		// What the workspace's Display panel writes in the memory is what the tab saves, and the pool's stays its own.
		memory.lanes.mode = 'gallery';
		memory.lanes.textSize = 0;
		expect(view.getState()).toMatchObject({
			timeline: {
				lanes: { mode: 'gallery', cardWidth: 480, cardHeight: 320, textSize: 0 },
				pool: { mode: 'extended', cardWidth: 300 },
			},
			beatSheet: { lanes: { mode: 'compact', cardWidth: 0, cardHeight: 0, textSize: 0 } },
		});
		// A layout restored over the tab moves the memory the workspace reads, in place.
		await view.setState({ ...view.getState(), timeline: { lanes: { mode: 'compact', cardWidth: 0 } } }, { history: false });
		expect(timeline.mock.calls[0]![1].memory.lanes).toBe(memory.lanes);
		expect(memory.lanes).toEqual({ mode: 'compact', cardWidth: 0, cardHeight: 320, textSize: 0 });
	});

	it('names the project by the path it was handed, so a write lands while the rename is still reading', async () => {
		const { view, loadDashboardModel } = workspaceView();
		const dom = new CorkboardDom();
		const handle = {
			refresh: vi.fn(), reveal: vi.fn(), remeasure: vi.fn(), saveFocusedBody: () => false, settle: vi.fn(), dispose: vi.fn(),
		};
		const timeline = vi.fn((_host: HTMLElement, _controls: TimelineControls) => handle);
		const deps = (view as unknown as { deps: { host: Record<string, unknown> } }).deps;
		Object.assign(deps, { timeline });
		Object.assign(deps.host, { translateForProject: (_locale: unknown, key: string) => key });
		// The path each bridge is built for, in the order the workspace asks.
		const asked: string[] = [];
		const built = deps.host.timeline as (context: { projectPath: string }) => unknown;
		Object.assign(deps.host, {
			timeline: (context: { projectPath: string }) => { asked.push(context.projectPath); return built(context); },
		});
		delete (view as unknown as { renderFrame?: unknown }).renderFrame;
		Object.assign(view, { contentEl: dom.container });
		// The project keeps its id across the rename, so the frame is not rebuilt
		// and the board that stands goes on asking for its bridge.
		const renamed = 'Renamed/First.md';
		let release!: (model: ProjectDashboardModel) => void;
		loadDashboardModel.mockImplementation((path: string) => path === renamed
			? new Promise<ProjectDashboardModel>((resolve) => { release = resolve; })
			: Promise.resolve({ path, projectId: 'first', title: path, locale: 'en' } as ProjectDashboardModel));
		await view.setState({ projectPath: firstProject, visualization: 'timeline' }, { history: false });
		await view.onOpen();
		const controls = timeline.mock.calls[0]![1];
		controls.bridge();
		expect(asked).toEqual([firstProject]);
		// The rename hands the view the new path while the model for it is still
		// on its way: a write made in that breath must go to the path handed in.
		const renaming = view.setState({ projectPath: renamed, visualization: 'timeline' }, { history: false });
		await Promise.resolve();
		expect(controls.projectPath()).toBe(renamed);
		controls.bridge();
		expect(asked[asked.length - 1]).toBe(renamed);
		release({ path: renamed, projectId: 'first', title: renamed, locale: 'en' } as ProjectDashboardModel);
		await renaming;
	});
});

describe('the relationship graph tab', () => {
	it('mounts the graph workspace in its own host, refreshes it in place and disposes it on a switch', async () => {
		const { view, relationshipGraphBridge } = workspaceView();
		const dom = new CorkboardDom();
		const handle = {
			refresh: vi.fn(), reveal: vi.fn(), remeasure: vi.fn(), saveFocusedBody: () => false, settle: vi.fn(), dispose: vi.fn(),
		};
		const relationshipGraph = vi.fn((_host: HTMLElement, _controls: RelationshipGraphControls) => handle);
		const deps = (view as unknown as { deps: { host: Record<string, unknown> } }).deps;
		Object.assign(deps, { relationshipGraph });
		Object.assign(deps.host, { translateForProject: (_locale: unknown, key: string) => key });
		delete (view as unknown as { renderFrame?: unknown }).renderFrame;
		Object.assign(view, { contentEl: dom.container });
		await view.setState({
			projectPath: firstProject,
			visualization: 'relationship-graph',
			relationshipGraph: { view: 'scene-manuscript', controlsOpen: false, timelineOpen: true },
		}, { history: false });
		await view.onOpen();
		expect(relationshipGraph).toHaveBeenCalledOnce();
		const host = dom.container.querySelector('.snowflake-method-relationship-graph-host')!;
		expect(host.parent?.classes.has('is-self-scrolling')).toBe(true);
		const controls = relationshipGraph.mock.calls[0]![1];
		expect(controls.bridge()).toBe(relationshipGraphBridge);
		expect(controls.bridge()).toBe(relationshipGraphBridge);
		expect(controls.projectPath()).toBe(firstProject);
		// The layout's view and fold reach the memory the workspace reads.
		expect(controls.memory).toMatchObject({ view: 'scene-manuscript', controlsOpen: false, timelineOpen: true, query: '', focus: null, time: null });
		await view.refresh();
		expect(handle.refresh).toHaveBeenCalledOnce();
		expect(handle.dispose).not.toHaveBeenCalled();
		// A choice the workspace writes on the memory is the layout's on the next save.
		controls.memory.view = 'entities';
		controls.remember();
		expect(view.getState()).toMatchObject({ relationshipGraph: { view: 'entities', controlsOpen: false, timelineOpen: true } });
		controls.memory.timelineOpen = false;
		controls.remember();
		expect(view.getState()).toMatchObject({ relationshipGraph: { timelineOpen: false } });
		view.showVisualization('corkboard-freeform');
		expect(handle.dispose).toHaveBeenCalledOnce();
		expect(dom.container.querySelector('.snowflake-method-relationship-graph-host')).toBeNull();
	});
});

describe('the beat sheet tab', () => {
	const mounted = () => {
		const fixture = workspaceView();
		const dom = new CorkboardDom();
		const handle = {
			refresh: vi.fn(), reveal: vi.fn(), remeasure: vi.fn(), saveFocusedBody: () => false, settle: vi.fn(), dispose: vi.fn(),
		};
		const beatSheet = vi.fn((_host: HTMLElement, _controls: BeatSheetControls) => handle);
		const deps = (fixture.view as unknown as { deps: { host: Record<string, unknown> } }).deps;
		Object.assign(deps, { beatSheet });
		Object.assign(deps.host, { translateForProject: (_locale: unknown, key: string) => key });
		delete (fixture.view as unknown as { renderFrame?: unknown }).renderFrame;
		Object.assign(fixture.view, { contentEl: dom.container });
		return { ...fixture, dom, handle, beatSheet, deps };
	};

	it('mounts the beat sheet workspace in a host of its own, refreshes it in place and disposes it on a switch', async () => {
		const { view, dom, handle, beatSheet, beatSheetBridge } = mounted();
		await view.setState({ projectPath: firstProject, visualization: 'beat-sheet' }, { history: false });
		await view.onOpen();
		expect(beatSheet).toHaveBeenCalledOnce();
		// A host of its own: the timeline's would dress it as the timeline's frame.
		const host = dom.container.querySelector('.snowflake-method-beat-sheet-host')!;
		expect(host.parent?.classes.has('is-self-scrolling')).toBe(true);
		expect(dom.container.querySelector('.snowflake-method-timeline-host')).toBeNull();
		const controls = beatSheet.mock.calls[0]![1];
		expect(controls.bridge()).toBe(beatSheetBridge);
		expect(controls.bridge()).toBe(beatSheetBridge);
		expect(controls.projectPath()).toBe(firstProject);
		await view.refresh();
		expect(handle.refresh).toHaveBeenCalledOnce();
		expect(handle.dispose).not.toHaveBeenCalled();
		view.showVisualization('corkboard-freeform');
		expect(handle.dispose).toHaveBeenCalledOnce();
		expect(dom.container.querySelector('.snowflake-method-beat-sheet-host')).toBeNull();
		expect(view.getState()).toMatchObject({
			beatSheet: { pool: { mode: 'compact', group: '', reversed: false }, poolCollapsed: false, beatsCollapsed: false },
		});
	});

	it('keeps the folds and the pool\'s settings with the tab, apart from the timeline\'s', async () => {
		const { view, beatSheet } = mounted();
		await view.setState({
			projectPath: firstProject,
			visualization: 'beat-sheet',
			beatSheet: { pool: { mode: 'extended', group: 'pov', reversed: true }, poolCollapsed: true, beatsCollapsed: true },
		}, { history: false });
		await view.onOpen();
		const memory = beatSheet.mock.calls[0]![1].memory;
		expect(memory).toMatchObject({ poolCollapsed: true, beatsCollapsed: true, pool: { mode: 'extended', group: 'pov', reversed: true } });
		// What the workspace changes in its memory is what the tab saves.
		memory.beatsCollapsed = false;
		expect(view.getState()).toMatchObject({
			beatSheet: { poolCollapsed: true, beatsCollapsed: false },
			timeline: { poolCollapsed: false, timeCollapsed: false },
		});
	});

	it('keeps the look of the cards on the sheet with the tab, apart from the pool\'s and the timeline\'s, and hands an older layout the pool\'s', async () => {
		const { view, beatSheet } = mounted();
		await view.setState({
			projectPath: firstProject,
			visualization: 'beat-sheet',
			beatSheet: {
				pool: { mode: 'extended', group: 'pov', reversed: true, cardWidth: 300 },
				lanes: { mode: 'standard', cardWidth: 480, cardHeight: 320, textSize: 18 },
			},
			// A layout saved before the lanes had a look of their own names the pool's alone, which the lanes wore.
			timeline: { pool: { mode: 'gallery', group: '', reversed: false, cardWidth: 260, cardHeight: 0, textSize: 14 } },
		}, { history: false });
		await view.onOpen();
		const memory = beatSheet.mock.calls[0]![1].memory;
		expect(memory.lanes).toEqual({ mode: 'standard', cardWidth: 480, cardHeight: 320, textSize: 18 });
		expect(memory.pool).toMatchObject({ mode: 'extended', cardWidth: 300 });
		memory.lanes.cardWidth = 0;
		expect(view.getState()).toMatchObject({
			beatSheet: { lanes: { mode: 'standard', cardWidth: 0, cardHeight: 320, textSize: 18 }, pool: { mode: 'extended', cardWidth: 300 } },
			timeline: { lanes: { mode: 'gallery', cardWidth: 260, cardHeight: 0, textSize: 14 }, pool: { mode: 'gallery', cardWidth: 260, textSize: 14 } },
		});
	});

	it('hands the workspace a bridge for the path it was handed, remade when a rename moves it', async () => {
		const { view, beatSheet, deps, loadDashboardModel } = mounted();
		const asked: string[] = [];
		const built = deps.host.beatSheet as (context: { projectPath: string }) => unknown;
		Object.assign(deps.host, {
			beatSheet: (context: { projectPath: string }) => { asked.push(context.projectPath); return built(context); },
		});
		const renamed = 'Renamed/First.md';
		loadDashboardModel.mockImplementation((path: string) =>
			Promise.resolve({ path, projectId: 'first', title: path, locale: 'en' } as ProjectDashboardModel));
		await view.setState({ projectPath: firstProject, visualization: 'beat-sheet' }, { history: false });
		await view.onOpen();
		const controls = beatSheet.mock.calls[0]![1];
		controls.bridge();
		controls.bridge();
		expect(asked).toEqual([firstProject]);
		await view.setState({ projectPath: renamed, visualization: 'beat-sheet' }, { history: false });
		controls.bridge();
		expect(asked).toEqual([firstProject, renamed]);
	});
});

describe('the freeform tab', () => {
	const mounted = () => {
		const fixture = workspaceView();
		const dom = new CorkboardDom();
		const deps = (fixture.view as unknown as { deps: { host: Record<string, unknown> } }).deps;
		// The tab turned to after the canvas is one that stands, so the turn itself is what is read.
		const other = {
			refresh: vi.fn(), reveal: vi.fn(), remeasure: vi.fn(), saveFocusedBody: () => false, settle: vi.fn(), dispose: vi.fn(),
		};
		Object.assign(deps, { timeline: vi.fn(() => other) });
		Object.assign(deps.host, { translateForProject: (_locale: unknown, key: string) => key });
		delete (fixture.view as unknown as { renderFrame?: unknown }).renderFrame;
		Object.assign(fixture.view, { contentEl: dom.container });
		return { ...fixture, dom, deps };
	};

	it('mounts the freeform workspace in a host of its own, refreshes it in place and disposes it on a switch', async () => {
		const { view, dom, renderFreeform, freeformHandle, freeformBridge, freeformCanvas } = mounted();
		await view.setState({ projectPath: firstProject, visualization: 'corkboard-freeform' }, { history: false });
		await view.onOpen();
		expect(renderFreeform).toHaveBeenCalledOnce();
		const host = dom.container.querySelector('.snowflake-method-freeform-host')!;
		// The canvas pans and is never scrolled, so the field stands still round it.
		expect(host.parent?.classes.has('is-self-scrolling')).toBe(true);
		expect(dom.container.querySelector('.snowflake-method-tab-planned')).toBeNull();
		const controls = renderFreeform.mock.calls[0]![1];
		expect(controls.bridge()).toBe(freeformBridge);
		expect(controls.bridge()).toBe(freeformBridge);
		expect(controls.projectPath()).toBe(firstProject);
		expect(controls.mountCanvas).toBe(freeformCanvas);
		expect(controls.component).toBe(view);
		await view.refresh();
		expect(freeformHandle.refresh).toHaveBeenCalledOnce();
		expect(freeformHandle.dispose).not.toHaveBeenCalled();
		view.showVisualization('timeline');
		expect(freeformHandle.dispose).toHaveBeenCalledOnce();
		expect(dom.container.querySelector('.snowflake-method-freeform-host')).toBeNull();
	});

	it('keeps the view on show and the two switches with the tab, and where each view was looked at from for the session', async () => {
		const { view, renderFreeform, workspace } = mounted();
		await view.setState({
			projectPath: firstProject,
			visualization: 'corkboard-freeform',
			freeform: { viewId: 'freeform-view-a', minimap: true, snap: true },
		}, { history: false });
		await view.onOpen();
		const { memory, remember } = renderFreeform.mock.calls[0]![1];
		expect(memory).toMatchObject({ viewId: 'freeform-view-a', minimap: true, snap: true });
		// What the workspace changes in its memory is what the tab saves.
		memory.viewId = 'freeform-view-b';
		memory.snap = false;
		memory.viewports.set('freeform-view-b', { x: 10, y: 20, zoom: 0.5 });
		remember();
		expect(workspace.requestSaveLayout).toHaveBeenCalled();
		expect(view.getState()).toMatchObject({ freeform: { viewId: 'freeform-view-b', minimap: true, snap: false } });
		// Where a view was looked at from is the session's, and is kept out of the layout.
		expect((view.getState().freeform as Record<string, unknown>).viewports).toBeUndefined();
	});

	it('keeps which view is shown across the first load, and forgets where views were looked at from with the project', async () => {
		const { view, renderFreeform, loadDashboardModel } = mounted();
		await view.setState({
			projectPath: firstProject,
			visualization: 'corkboard-freeform',
			freeform: { viewId: 'freeform-view-a' },
		}, { history: false });
		await view.onOpen();
		const { memory } = renderFreeform.mock.calls[0]![1];
		// The first load is a project where there was none: it must not take the restored view with it.
		expect(memory.viewId).toBe('freeform-view-a');
		memory.viewports.set('freeform-view-a', { x: 1, y: 2, zoom: 1 });
		loadDashboardModel.mockImplementation((path: string) =>
			Promise.resolve({ path, projectId: 'another', title: path, locale: 'en' } as ProjectDashboardModel));
		await view.setState({ projectPath: secondProject, visualization: 'corkboard-freeform' }, { history: false });
		expect(memory.viewports.size).toBe(0);
	});

	it('lends the workspace its key scope, and takes a chord back when asked', async () => {
		const { view, renderFreeform } = mounted();
		await view.setState({ projectPath: firstProject, visualization: 'corkboard-freeform' }, { history: false });
		await view.onOpen();
		const { chord } = renderFreeform.mock.calls[0]![1];
		const scope = (view as unknown as { scope: { heard: { modifiers: string[]; key: string }[] } }).scope;
		const before = scope.heard.length;
		const stop = chord(['Shift'], '1', () => false);
		expect(scope.heard.slice(before)).toEqual([{ modifiers: ['Shift'], key: '1' }]);
		stop();
		expect(scope.heard).toHaveLength(before);
	});

	it('hands the workspace a bridge for the path it was handed, remade when a rename moves it', async () => {
		const { view, renderFreeform, deps, loadDashboardModel } = mounted();
		const asked: string[] = [];
		const built = deps.host.freeform as (context: { projectPath: string }) => unknown;
		Object.assign(deps.host, {
			freeform: (context: { projectPath: string }) => { asked.push(context.projectPath); return built(context); },
		});
		const renamed = 'Renamed/First.md';
		loadDashboardModel.mockImplementation((path: string) =>
			Promise.resolve({ path, projectId: 'first', title: path, locale: 'en' } as ProjectDashboardModel));
		await view.setState({ projectPath: firstProject, visualization: 'corkboard-freeform' }, { history: false });
		await view.onOpen();
		const controls = renderFreeform.mock.calls[0]![1];
		controls.bridge();
		controls.bridge();
		expect(asked).toEqual([firstProject]);
		await view.setState({ projectPath: renamed, visualization: 'corkboard-freeform' }, { history: false });
		controls.bridge();
		expect(asked).toEqual([firstProject, renamed]);
	});

	it('keeps the words of a text node on the chord the view hears ahead of the app', async () => {
		const { view, freeformHandle } = mounted();
		await view.setState({ projectPath: firstProject, visualization: 'corkboard-freeform' }, { history: false });
		await view.onOpen();
		const board = (view as unknown as { board: { saveFocusedBody(): boolean } | null }).board;
		expect(board).toBe(freeformHandle);
	});

	it('asks its board to keep what is typed when the app goes out of sight, and takes nothing down', async () => {
		const { view, freeformHandle } = mounted();
		await view.setState({ projectPath: firstProject, visualization: 'corkboard-freeform' }, { history: false });
		await view.onOpen();
		view.settleOutOfSight();
		expect(freeformHandle.settle).toHaveBeenCalledTimes(1);
		expect(freeformHandle.dispose).not.toHaveBeenCalled();
		// Once the plugin is going, the unload's own settling has the say.
		view.settleForUnload();
		view.settleOutOfSight();
		expect(freeformHandle.settle).toHaveBeenCalledTimes(1);
	});
});
