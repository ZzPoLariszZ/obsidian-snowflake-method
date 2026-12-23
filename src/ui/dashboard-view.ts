import {
	ItemView,
	Menu,
	Notice,
	Scope,
	SearchComponent,
	getIcon,
	setIcon,
	setTooltip,
	type Modal,
	type ViewStateResult,
	type WorkspaceLeaf,
} from 'obsidian';

import {
	DEFINITION_FILE_IDS,
	STEP_ONE_SECTION_IDS,
	STEP_SECTION_IDS,
	STEP_TWO_SECTION_IDS,
	type EditableStepId,
	areStepPrerequisitesComplete,
	countWriting,
	countsCharacters,
	createDefaultStepStatuses,
	getFirstIncompleteStep,
	managedSectionHighlightsForStep,
	primaryManagedSectionForStep,
	entityKindIds,
	foldName,
	isWorldbuildingKind,
	nextCustomKindPrefix,
	parseWikiLink,
	galleryDraftOf,
	isSafeFileName,
	type EntityKindId,
	type GraphMemberGroup,
	type ProjectWorldbuildingKind,
	type ProgressStatus,
	type TimeKind,
	type StepOneSectionId,
	type StepId,
	type StepStatus,
	type StepStatusMap,
	wikiLinkText,
	wikiLinkLabel,
	type WorldbuildingKindId,
	type ProjectLanguage,
} from '../domain';
import {
	MAX_DEFINITION_DEPTH,
	validateKindName,
	type CustomFieldTemplateInfo,
	type DefinitionForest,
	type DefinitionNodeInfo,
	type DefinitionTreeInfo,
} from '../services';
import {
	ConfirmDefinitionDeletionModal,
	ConfirmKindDeletionModal,
	ConfirmRestoreBaseModal,
	CreateCharacterModal,
	CreateProjectModal,
	CreateSceneModal,
	EntityFormModal,
	RepairReportModal,
	confirmDraftDiscard,
	promptForCustomFieldTemplate,
	promptForDefinitionEdit,
	promptForKindForm,
	promptForDefinitionKind,
	promptForDefinitionPath,
	promptForNewCharacter,
	promptForNewEntity,
	promptForNewScene,
	promptForTemplateDeletion,
	type CharacterOption,
	type MemberFormContext,
	type Translate,
} from './modals';
import { isPhoneBody } from './device';
import { fillProjectSwitcherMenu, type ProjectSwitcherMenuConfig } from './project-switcher-menu';
import { seriesNames } from './series';
import {
	STATISTICS_TABS,
	TASKS_TABS,
	coerceFreeformPane,
	dashboardHasHealthIssues,
	dashboardPaneKey,
	dashboardRenderContinuity,
	isFreeformStep,
	keptPanelKey,
	memberMatches,
	mergeDashboardViewState,
	shouldShowGlobalStructureIssue,
	type DashboardPane,
	type DashboardRailCollapse,
	type StatisticsTab,
	type TasksTab,
} from './dashboard-state';
import {
	addOrderMenuItems,
	listNeighbours,
	type OrderMenuDeps,
} from './order-menu';
import {
	type PickerOption,
} from './option-picker';
import { orderLinkedManuscript } from './linked-manuscript';
import {
	entityGroupLabel,
	entityGroupsOf,
	type DefinitionPathSource,
	type EntityGroupId,
} from './entity-form';
import { CHARACTER_DRAG_TYPE, ENTITY_DRAG_TYPE, SCENE_DRAG_TYPE } from './corkboard-layout';
import { kindIcon } from './kind-icon';
import { RenderStateKeeper } from './render-state';
import {
	renderEntitiesPanel,
	type EntitiesPanelHandle,
} from './entities-panel';
import {
	renderProsePanel,
	type ProseFilterMemory,
	type ProsePanelHandle,
} from './prose-panel';
import { saveOnModEnter } from './modal-keys';
import { PROSE_BOX_CLASS, ProseBox, placeProseBoxCaret, proseBoxCaret } from './prose-box';
import { keepEscapeInView } from './escape-key';
import { FilterPanel } from './filter-panel';
import type { FilterRow, LentFilterPopover } from './filter-rows';
import {
	renderForeshadowingPanel,
	type ForeshadowingFilterMemory,
	type ForeshadowingPanelHandle,
} from './foreshadowing-panel';
import {
	renderHistoryPanel,
	type HistoryFilterMemory,
	type HistoryPanelHandle,
} from './history-panel';
import {
	renderRevisionPanel,
	type RevisionFilterMemory,
	type RevisionPanelHandle,
} from './revision-panel';
import {
	categoryFilterRow,
	categoryWithin,
	clearSceneFilters,
	filterScenes,
	progressFilterRow,
	reconcileSceneFilters,
	reconcileSceneManuscriptFilter,
	sceneFilterRows,
	sceneFiltered,
	sceneFilters,
	sceneHasNonRangeFilters,
	termName,
} from './scene-filters';
import { holdInPlace } from './hold-in-place';
import { renderSessionPanel } from './session-panel';
import { renderSnowflakeEvolution } from './snowflake-evolution';
import {
	CORKBOARD_CHARACTER_VIEW,
	type CorkboardView,
	STORY_STRUCTURE_FAMILIES,
	familyVisualization,
	type StoryStructureFamily,
	type StoryStructureVisualization,
} from './story-structure-state';
import { kindEntities } from './view-model';
import { KeptPanel } from './kept-panel';
import { relabelLeafHeader, type RelabelsHeader } from './leaf-header';
import { paintCount, renderSplitButton, renderTabStrip } from './pane-parts';
import { writeUnderWay } from './pending-writes';
import { sameData } from './same-data';
import {
	renderStickyNoteBoard,
	stickyBoardMemory,
	type StickyNoteBoardHandle,
	type StickyNoteBoardMemory,
} from './sticky-note-board';
import { renderTaskBoard, type TaskBoardHandle } from './task-board';
import { taskBoardMemory, type TaskBoardMemory } from './task-board-rows';
import type { TaskNavigationTarget } from './task-bridge';
import { buildTableFrame, scrollerOf, type TableFrame, VirtualTable } from './virtual-table';
import type {
	CharacterViewModel,
	CreatedProject,
	DashboardHost,
	DefinitionFileChoice,
	ManagedSectionIssueViewModel,
	EntityFormIntent,
	SceneFormIntent,
	StepFields,
	ProjectDashboardModel,
	ProjectHealthFlags,
	SceneViewModel,
	StepViewModel,
	WorldbuildingEntityViewModel,
	ProjectBaseChoice,
} from './view-model';

export const DASHBOARD_VIEW_TYPE = 'snowflake-method-dashboard';

/**
 * Reorder drags carry a payload type of their own. `text/plain` is what every
 * other drag source in the app also writes, so a row keyed on it accepts a note
 * dragged in from the file explorer, or any selected text, as a reorder.
 */

/** How the filter panel sits: under its button, and off the window's edge. */

/** One question a member table's funnel asks: the shared row shape. */
type MemberFilterRow = FilterRow;

/**
 * Both member tables are laid by the same four columns, so stepping between
 * characters and scenes changes the rows and not the grid: order, name, the
 * kind column (a character's type, a scene's point of view), and the wrapping
 * text column. What a row can be asked to do keeps no column of its own — it
 * rides at the end of the last one.
 */
const MEMBER_COLUMN_CLASSES = ['order', 'name', 'kind', 'text'].map(
	(name) => `snowflake-method-member-column-${name}`,
);

/** The fifth column, kept only while the actions are shown as buttons. */
const ACTIONS_COLUMN_CLASS = 'snowflake-method-member-column-actions';

/** How many of an entry's users the panel shows before offering the rest. */
const DEFINITION_USAGE_PREVIEW = 4;

/** The rail's scroller: both groups together, not either list on its own. */
const RAIL_SCROLL_SELECTOR = '.snowflake-method-step-nav-scroll';
/**
 * The pane width, in rem, at and under which the rail folds to its marks on
 * its own: the stylesheet's breakpoint, measured here because the fold is
 * also the author's to ask for (see `measureRail`).
 */
const RAIL_COMPACT_MAX_REM = 52;
const MAIN_PANEL_SELECTOR = '.snowflake-method-main';
// Kept panels are detached while the frame is rebuilt. Their nested tables
// and lists can lose scroll offsets too, even though their nodes are reused.
const PANEL_SCROLL_SELECTORS = [
	MAIN_PANEL_SELECTOR,
	'.snowflake-method-tab-scroll',
	'.snowflake-method-tab-scroll .snowflake-method-table-body',
	'.snowflake-method-prose-frequency-list',
	// A synopsis box scrolls its own pages, and is drawn anew by every refresh.
	'.snowflake-method-synopsis-input',
];

// The statistics tab strip's faces live in dashboard-state, because which
// face is on show is view state a reload restores.

const EMPTY_TREE: DefinitionTreeInfo = { rootPath: '', nodes: [] };

/** One kind's tree of a forest; empty for the same stale-pane reason. */
function forestTree(
	forest: DefinitionForest,
	kind: EntityKindId,
): DefinitionTreeInfo {
	return forest[kind] ?? EMPTY_TREE;
}

/**
 * What one rail row is made of. The leading mark is a step's number or a
 * kind's icon; the indicator is how many notes stand behind the row, or how
 * far along the step is.
 */
export interface RailRowSpec {
	leading: { icon: string } | { text: string };
	label: string;
	active: boolean;
	/** Steps are steps to a screen reader; everything else is just current. */
	current: 'step' | 'true';
	damaged: boolean;
	/** A row that opens somewhere else rather than a pane here, read as a link. */
	kind?: 'link';
	/** A row for a tool a phone has not got: the rail's menu there leaves it out. */
	notOnPhone?: true;
	/** An offer the project cannot take now, read-only or full: greyed in the menu as in the rail. */
	disabled?: boolean;
	/** Absent on a row with nothing to count and nothing to report; an icon says the row leads away. */
	indicator?: { count: number } | { status: StepStatus } | { icon: string };
	onClick: () => void;
}

/** The rail as a menu reads it: its rows in order, a rule between the groups. */
type RailMenuEntry = RailRowSpec | 'divider';

/**
 * The icon a rail row's menu twin carries. A kind's row keeps its own, a
 * link its arrow's, and a step's shows how far along it is, since the disc
 * that said so in the rail has no place in a menu row. A warning takes
 * the icon's place as it takes the count's in the rail.
 */
export function railMenuIcon(row: Pick<RailRowSpec, 'leading' | 'indicator' | 'damaged'>): string {
	if (row.damaged) return 'triangle-alert';
	if ('icon' in row.leading) return row.leading.icon;
	const status =
		row.indicator !== undefined && 'status' in row.indicator ? row.indicator.status : 'not-started';
	switch (status) {
		case 'complete':
			return 'circle-check';
		case 'in-progress':
			return 'circle-dot';
		case 'in-revision':
			return 'rotate-ccw';
		case 'skipped':
			return 'circle-minus';
		case 'not-started':
			return 'circle';
	}
}

/** A step's menu row says its number before its name; every other row is its name alone. */
export function railMenuTitle(row: Pick<RailRowSpec, 'leading' | 'label'>): string {
	return 'text' in row.leading ? `${row.leading.text} · ${row.label}` : row.label;
}

/** The symbol each definition file wears: on its rail row, and on the command that adds to it. */
export const DEFINITION_ICONS: Record<DefinitionFileChoice, string> = {
	category: 'tags',
	'world-status': 'activity',
	relationship: 'heart-handshake',
};

/**
 * What every tree in one definition pane shares: which vocabulary is on
 * show, the rows drawn so far so a chosen one can be marked without redrawing
 * the others, and how to choose one.
 */
interface DefinitionPaneContext {
	id: DefinitionFileChoice;
	/** Rows by `id/kind/path`, replaced whenever a tree redraws. */
	rows: Map<string, HTMLElement>;
	select: (kind: EntityKindId, taxonomyPath: string) => void;
	/** Chooses an entry and opens whatever was folded over it on the way. */
	reveal: (kind: EntityKindId, taxonomyPath: string) => void;
	markSelected: () => void;
}

/** One line of a member's own facts, beneath its name. */
interface MemberFact {
	text: string;
	/** The note it names is gone, so the row shows that instead of the name. */
	missing: boolean;
}

/** What a row shows where the note a field names is no longer there. */
const MISSING_REFERENCE_TEXT = '???';

/** The model's steps as the status map the domain rules are written against. */
function stepStatusesOf(model: ProjectDashboardModel): StepStatusMap {
	const statuses = createDefaultStepStatuses();
	for (const step of model.steps) statuses[step.id] = step.status;
	return statuses;
}
const ACTIVE_STEP_SELECTOR = '.snowflake-method-step-button.is-active';
/** What the switcher's row wears for a project the host has yet to read: no warning. */
const UNREAD_PROJECT_HEALTH: ProjectHealthFlags = {
	hasStructureIssues: false,
	hasMarkerIssues: false,
};

/** A task tab's kept panel: let go, or drawn into a tab body. */
interface KeptTaskPanel<T = { dispose(): void }> {
	dispose(): void;
	render(body: HTMLElement): void;
	/** The panel standing, for a caller that reaches into it once it is drawn; null with none. */
	current(): T | null;
}

/** One reading of what a dashboard draws, with the host's count as it began. */
interface DashboardReading {
	projects: Awaited<ReturnType<DashboardHost['listProjects']>>;
	model: ProjectDashboardModel | null;
	/**
	 * The host's count of changes as the reading began, or null where the
	 * host keeps none. While the host's count still says this, the model here
	 * is the one it would hand over again.
	 */
	epoch: number | null;
}

interface StepDraft {
	fields: StepFields;
	expectedRevision: string;
}

/**
 * The steps' unsaved words, kept with the host rather than with one view:
 * a dashboard closed and opened again finds what was typed in the one
 * before, where words held by the view went with its tab.
 */
const STEP_DRAFTS = new WeakMap<DashboardHost, Map<string, StepDraft>>();

/**
 * The steps whose words are being written, by draft key, kept with the host
 * as the drafts are: a panel drawn again before a save is done -- by a
 * refresh, or in another dashboard of the project -- draws its boxes held,
 * as the save holds the ones it was pressed for.
 */
const STEP_SAVES = new WeakMap<DashboardHost, Set<string>>();

/** A step's boxes and Save as one panel drew them, and the dashboard that drew them. */
interface StepPanel {
	view: SnowflakeDashboardView;
	/** Each box by the field it holds. */
	boxes: ReadonlyMap<string, HTMLInputElement | ProseBox>;
	save: HTMLButtonElement;
	/** Whether the panel takes no words of itself: a read-only project, or a note not there. */
	readOnly: boolean;
	/** Counts its boxes' words again, for words put in from elsewhere. */
	recount: () => void;
}

/**
 * The step panels standing, by draft key, kept with the host as the drafts
 * are: two dashboards of one project show one draft, so words typed in one
 * panel are put into every other showing it, and a save holds them all and
 * lets each of them go when it is done.
 */
const STEP_PANELS = new WeakMap<DashboardHost, Map<string, Set<StepPanel>>>();

/** Holds a panel's boxes and Save still, or gives them back to what the panel allows of itself. */
function holdStepPanel(panel: StepPanel, held: boolean): void {
	const off = held || panel.readOnly;
	for (const box of panel.boxes.values()) box.disabled = off;
	panel.save.disabled = off;
}

/** Whether an element is a box words are typed into: a text input or a text area. */
function isTypedInto(element: Element): element is HTMLInputElement | HTMLTextAreaElement {
	const tag = element.tagName;
	return tag === 'TEXTAREA' || (tag === 'INPUT' && !['checkbox', 'radio', 'button', 'range', 'color', 'file'].includes((element as HTMLInputElement).type));
}

/** What tells one kind of box from another on a page drawn twice: its tag, its type, its name and its dress. */
function kindOfField(field: HTMLInputElement | HTMLTextAreaElement): string {
	const named = field.getAttribute('aria-label') ?? field.getAttribute('placeholder') ?? '';
	const labelled = field.closest('.snowflake-method-field')?.querySelector('label')?.textContent ?? '';
	return [field.tagName, field.getAttribute('type') ?? '', named, labelled, field.className].join('\u0001');
}

export class SnowflakeDashboardView extends ItemView implements RelabelsHeader {
	private readonly host: DashboardHost;
	private selectedStep: StepId;
	/** What the main panel shows: the selected step, or a worldbuilding kind. */
	private selectedPane: DashboardPane;
	private railCollapsed: DashboardRailCollapse = {
		steps: false,
		worldbuilding: false,
		creationTools: false,
	};
	/**
	 * The rail folded to its marks by the author's own hand, kept with the
	 * view: the look a narrow pane gives it anyway, asked for in a wide one.
	 */
	private railCompact = false;
	/** Whether the pane is under the breakpoint where the rail folds on its own. */
	private railNarrow = false;
	private railObserver: ResizeObserver | null = null;
	private railToggle: HTMLButtonElement | null = null;
	/**
	 * The rail away altogether, which a phone asks for: a rail beside the
	 * panel leaves a 390px screen some 230px of panel. A menu over the
	 * panel stands in for it, built from the rows the rail drew.
	 */
	private railHidden = false;
	/** The rail's rows as last drawn, in order, with a rule between the groups. */
	private railRows: RailMenuEntry[] = [];
	private railMenuButton: HTMLButtonElement | null = null;
	/** Fills a menu with the project switcher's rows, as the rail's footer would. */
	private fillProjectMenu: ((menu: Menu) => void) | null = null;
	/**
	 * The session panel, kept across refreshes: it keeps itself current
	 * through its own subscription, so a dashboard refresh rebuilds the frame
	 * around it and hands the same panel back rather than refetching a year
	 * of readings on every vault save.
	 */
	private readonly sessionPanel = new KeptPanel<{ dispose(): void }>();
	/** The prose panel, kept across rebuilds the way the session panel is. */
	private readonly prosePanel = new KeptPanel<ProsePanelHandle>();
	/** The prose filters outlive the panel: leaving the tab disposes it, and
	 *  these hand the standing choices back to the next one. */
	private readonly proseFilters: ProseFilterMemory = {
		includeStopwords: false,
		includeEntities: false,
		lengthMin: null,
		lengthMax: null,
	};
	private readonly entitiesPanel = new KeptPanel<EntitiesPanelHandle>();
	/**
	 * The history panel, kept the way the session panel is: it keeps itself
	 * current through its own subscription and clock.
	 */
	private readonly historyPanel = new KeptPanel<HistoryPanelHandle>();
	/** The history's range and funnel outlive it, as the prose filters do. */
	private readonly historyFilters: HistoryFilterMemory = {
		kind: '',
		unit: 'week',
		anchor: null,
	};
	/** The foreshadowing table's filters outlive it, as the prose filters do. */
	private readonly foreshadowingFilters: ForeshadowingFilterMemory = {
		status: '',
		role: '',
		standing: '',
	};
	/** The revision table's filters, kept the same way. */
	private readonly revisionFilters: RevisionFilterMemory = { kind: '', standing: '' };
	/**
	 * The task tabs' panels -- the board, the revision table, the
	 * foreshadowing table and the sticky board -- each kept across rebuilds
	 * the way the session panel is, under the key it was built for, and
	 * disposed, switched and drawn by one rule over this table rather than
	 * by four lists kept by hand.
	 */
	private readonly taskPanels: Omit<Record<TasksTab, KeptTaskPanel>, 'tasks'> & { tasks: KeptTaskPanel<TaskBoardHandle> } = {
		tasks: this.keptTaskPanel<TaskBoardHandle>({
			key: () => this.panelKey(),
			hostCls: 'snowflake-method-task-board-host',
			build: (host) =>
				renderTaskBoard(
					host,
					this.host.taskBoard({
						projectPath: this.projectPath,
						locale: this.projectLocale,
					}),
					{
						memory: this.taskFilters,
						popover: this.lentFilterPopover(),
						// A derived card opens its source tab, which is this view's
						// to switch.
						navigate: (target) => {
							this.navigateFromTask(target);
						},
					},
				),
			// The board keeps its lanes and its cards; a handback only re-reads.
			handback: (kept) => {
				kept.refresh();
			},
		}),
		revision: this.keptTaskPanel<RevisionPanelHandle>({
			key: () => this.panelKey(),
			// Named, because the panel inside it is one table filling the
			// face: the host carries the face's height down to it, and the
			// table's body becomes a scrollport that draws only the rows it
			// shows.
			hostCls: 'snowflake-method-revision-panel-host',
			build: (host) =>
				renderRevisionPanel(
					host,
					this.host.revisionTable({
						projectPath: this.projectPath,
						locale: this.projectLocale,
					}),
					{ filters: this.revisionFilters, ...this.lentFilterPopover() },
				),
			// The mounted panel keeps its reading, and the handback refresh
			// re-anchors against fresh stamps.
			handback: (kept) => {
				kept.refresh();
			},
		}),
		foreshadowing: this.keptTaskPanel<ForeshadowingPanelHandle>({
			key: () => this.foreshadowingPanelKey(),
			hostCls: 'snowflake-method-foreshadowing-panel-host',
			build: (host) =>
				renderForeshadowingPanel(
					host,
					this.host.foreshadowingTable({
						projectPath: this.projectPath,
						locale: this.projectLocale,
					}),
					{
						filters: this.foreshadowingFilters,
						...this.lentFilterPopover(),
					},
				),
			handback: (kept) => {
				kept.refresh();
			},
		}),
		stickyNotes: this.keptTaskPanel<StickyNoteBoardHandle>({
			key: () => this.panelKey(),
			hostCls: 'snowflake-method-sticky-board-host',
			build: (host) =>
				renderStickyNoteBoard(
					host,
					this.host.stickyNotes({
						projectPath: this.projectPath,
						locale: this.projectLocale,
					}),
					{
						app: this.app,
						surface: 'dashboard',
						compact: false,
						archive: true,
						controls: 'band',
						memory: this.stickyNoteFilters,
						component: this,
						locale: this.projectLocale ?? this.host.getDefaultProjectLocale(),
					},
				),
			// The board keeps its own reading and its cards; a handback only
			// re-reads and lets a mounted editor measure its new place.
			handback: (kept) => {
				kept.refresh();
				kept.remeasure();
			},
		}),
	};
	/** Its search, colour, sort and fold outlive it, as the other filters do. */
	private readonly stickyNoteFilters: StickyNoteBoardMemory = stickyBoardMemory();
	/** The board's search, funnel and fold, kept the same way. */
	private readonly taskFilters: TaskBoardMemory = taskBoardMemory();
	/** Which tracking folds stand OPEN -- everything else rests closed --
	 *  outliving the panel like the filters do: a tab switch hands the
	 *  folds back as they were left. */
	private readonly trackingOpen = new Set<string>();
	/** A refresh asked for while the leaf was off screen, owed at reveal. */
	private refreshQueuedWhileHidden = false;
	/**
	 * Folded rows of the definition trees, keyed `id/kind/path`. Session
	 * state like a table's search: a refresh redraws the fold as it stood.
	 */
	private readonly definitionCollapse = new Set<string>();
	/** The kind sections stand folded until asked: these are the OPEN ones,
	 *  keyed `id/kind` -- the custom fields pane shares the ledger. */
	private readonly definitionSectionOpen = new Set<string>();
	/** What each tree's search box holds, keyed `id/kind`. */
	private readonly definitionQueries = new Map<string, string>();
	/** What the template pane's search box holds. */
	private customFieldsQuery = '';
	/** Which face of the statistics pane is on show. */
	private statisticsTab: StatisticsTab = 'sessions';
	private tasksTab: TasksTab = 'tasks';
	/** The entry the inspector is showing, one per vocabulary. */
	private readonly definitionSelection = new Map<
		DefinitionFileChoice,
		{ kind: EntityKindId; taxonomyPath: string }
	>();
	/**
	 * The one entry whose users are listed in full rather than previewed,
	 * keyed `id/kind/path`. One at a time, and only while it is being read.
	 */
	private definitionUsageOpen: string | null = null;
	private readonly entityQueries = new Map<WorldbuildingKindId, string>();
	private readonly entityCategoryFilters = new Map<WorldbuildingKindId, string>();
	private readonly entityStatusFilters = new Map<
		WorldbuildingKindId,
		'all' | ProgressStatus
	>();
	private readonly entityCategories = new Map<
		WorldbuildingKindId,
		{ projectId: string; paths: string[] }
	>();
	private readonly entityScroll = new Map<WorldbuildingKindId, number>();
	private readonly entityHeights = new Map<string, number>();
	private entityRowHeight = 48;
	private entityTable: VirtualTable | null = null;
	/**
	 * What each member table is showing, one set per table rather than one
	 * per step: steps 3, 5 and 7 share the character table and 8 and 9 the
	 * scene table, so moving between them keeps the same rows, search and
	 * filters in view. Session state, like the selected step.
	 */
	private characterScroll = 0;
	private sceneScroll = 0;
	private characterQuery = '';
	private sceneQuery = '';
	/**
	 * What the character table is filtered by. Two questions, asked together
	 * behind one funnel: a category path, whose subtree counts as filed under
	 * it, and a progress status. '' and 'all' mean the question is not being
	 * asked.
	 */
	private characterCategoryFilter = '';
	private characterStatusFilter: 'all' | ProgressStatus = 'all';
	/** Every category the project offers, and whose project they came from. */
	private characterCategories: { projectId: string; paths: string[] } | null =
		null;
	private sceneCategories: { projectId: string; paths: string[] } | null = null;
	/** The scene funnel's answers, kept for the session as the table's are. */
	private readonly sceneFilters = sceneFilters();
	/** The manuscript's notes the linked-manuscript row offers, by project. */
	private manuscriptNotes: {
		projectId: string;
		notes: { path: string; title: string }[];
	} | null = null;
	/** The average measured row height, carried across renders as a seed. */
	private characterRowHeight = 48;
	private sceneRowHeight = 48;
	/** Measured heights by member id: rows wrap, so each has its own. */
	private readonly characterHeights = new Map<string, number>();
	private readonly sceneHeights = new Map<string, number>();
	private characterTable: VirtualTable | null = null;
	private sceneTable: VirtualTable | null = null;
	/** The funnel popover, lent to every panel that asks questions. */
	private readonly filterPanel: FilterPanel;
	/** What the last render drew, so a reveal can find a row's place now. */
	private lastRender: DashboardReading | null = null;
	/**
	 * A reading the frame was not drawn from: one a gate let stand, the frame
	 * being right by the gate's own test, though the reading found more than
	 * the gate asked about. The next change of pane is drawn from it rather
	 * than from the older model on show, and with no reading at all while the
	 * host's count still stands where this one began. Emptied by every
	 * drawing, and by a reading that finds the frame's own data.
	 */
	private unshown: DashboardReading | null = null;
	/**
	 * True while a pane is being drawn from the model in hand although a
	 * reading is to follow it: the frame is on show at once, and what could be
	 * typed into from stale words is held until the reading's own frame.
	 */
	private drawingBehind = false;
	/**
	 * False until a step has actually been chosen in this session. A view built
	 * for a leaf Obsidian restored carries the step the workspace last saved,
	 * which is where the author happened to stop rather than where they mean to
	 * start — so the first render picks up the work instead.
	 */
	private stepChosen = false;
	/**
	 * False until Obsidian has handed this leaf its state. Until then the view
	 * does not know which project it belongs to, and a null path means "whichever
	 * project is current" to the host — so rendering in that gap paints somebody
	 * else's project for the beat before the state lands.
	 */
	private stateDelivered = false;
	private projectPath: string | null = null;
	private projectTitle: string | null = null;
	private projectLocale: ProjectLanguage | null = null;
	private opened = false;
	private refreshing = false;
	private refreshPending = false;
	/**
	 * Set by a pane just drawn from the model in hand, for the reading it
	 * asks for behind itself: such a reading may leave the frame alone where
	 * it finds what is drawn already. Read and lowered as the reading is
	 * asked for.
	 */
	private followingUp = false;
	/**
	 * Whether a frame has been asked for by someone who may have changed what
	 * the frame should show: every asking but the one that follows a pane
	 * just drawn. While this stands, a reading draws whatever it finds.
	 */
	private redrawOwed = false;
	/**
	 * The reading now under way: the host's count as it began, and the test
	 * its frame must pass to be drawn, if it was asked for with one. Null
	 * between readings. A pane chosen meanwhile asks by it whether the
	 * reading it would follow itself with is this very one.
	 */
	private pass: {
		epoch: number | null;
		gate: ((model: ProjectDashboardModel | null) => boolean) | null;
		/** Whether it was asked for with a test, which a pane chosen meanwhile may since have taken away. */
		readonly tested: boolean;
	} | null = null;
	/** The refresh now running, for a caller that arrived in the middle of it. */
	private refreshRun: Promise<void> = Promise.resolve();
	private rendered = false;
	private renderedProjectId: string | null = null;
	private renderedProjectPath: string | null = null;
	private loadFailed = false;
	private renderedProjectComplete = false;
	private renderedStep: StepId | null = null;
	private renderedPaneKey: string | null = null;
	private renderedModel: ProjectDashboardModel | null = null;
	// A refresh replaces every node, so the presentation state the author set by
	// hand has to be carried across the rebuild rather than left to the DOM.
	private readonly renderState = new RenderStateKeeper([
		RAIL_SCROLL_SELECTOR,
		...PANEL_SCROLL_SELECTORS,
	]);
	private celebrationEl: HTMLElement | null = null;
	private celebrationDelayTimer: number | null = null;
	private celebrationDelayWindow: Window | null = null;
	private celebrationTimer: number | null = null;
	private celebrationWindow: Window | null = null;
	private viewTitleIconEl: HTMLElement | null = null;
	/** Binds a step box to the Save its Mod+Enter presses; see saveOnModEnter. */
	private readonly bindSave: (box: HTMLElement, save: HTMLButtonElement) => void;
	private readonly t = (
		key: string,
		vars?: Record<string, string | number>,
	): string => this.host.translateForProject(this.projectLocale, key, vars);

	constructor(leaf: WorkspaceLeaf, host: DashboardHost) {
		super(leaf);
		this.host = host;
		this.filterPanel = new FilterPanel(this.app, this.t);
		// The app's keymap reads Mod+Enter at the window, ahead of any box in
		// the leaf; a scope of the view's own stands ahead of it while the leaf
		// is active, so a step box can save on the chord. See saveOnModEnter.
		this.scope = new Scope(this.app.scope);
		this.bindSave = saveOnModEnter(this.scope);
		this.selectedStep = host.getRecentStep();
		this.selectedPane = { kind: 'step', step: this.selectedStep };
	}

	getViewType(): string {
		return DASHBOARD_VIEW_TYPE;
	}

	private get stepDrafts(): Map<string, StepDraft> {
		let drafts = STEP_DRAFTS.get(this.host);
		if (drafts === undefined) {
			drafts = new Map();
			STEP_DRAFTS.set(this.host, drafts);
		}
		return drafts;
	}

	private get stepSaves(): Set<string> {
		let saves = STEP_SAVES.get(this.host);
		if (saves === undefined) {
			saves = new Set();
			STEP_SAVES.set(this.host, saves);
		}
		return saves;
	}

	/**
	 * Whether a step's boxes are drawn held: while its words are being
	 * written, and in a frame drawn from a model a reading is about to
	 * replace. Such a frame may show the step as it stood before a save, and
	 * a word typed into it would start a draft against the revision the save
	 * has just replaced, which every later save would refuse.
	 */
	private stepHeld(draftKey: string): boolean {
		return this.stepSaves.has(draftKey) || this.drawingBehind;
	}

	/** The panels on screen showing one step's draft, in every dashboard; ones drawn over are let go. */
	private stepPanels(draftKey: string): StepPanel[] {
		let byKey = STEP_PANELS.get(this.host);
		if (byKey === undefined) {
			byKey = new Map();
			STEP_PANELS.set(this.host, byKey);
		}
		const panels = byKey.get(draftKey) ?? new Set<StepPanel>();
		byKey.set(draftKey, panels);
		for (const panel of panels) {
			if (!panel.save.isConnected) panels.delete(panel);
		}
		return [...panels];
	}

	/**
	 * A step panel just drawn, among those a save of its draft holds. Drawn
	 * beside another dashboard's panel showing the same words, its prose
	 * boxes take that panel's nodes as copies at once, leaving the other's
	 * nodes, and the edits remembered in them, where they are. Mod+Enter in
	 * any of its boxes presses its Save, as the chord submits a dialog.
	 */
	private drewStepPanel(draftKey: string, panel: StepPanel): void {
		for (const box of panel.boxes.values()) {
			this.bindSave(box instanceof ProseBox ? box.el : box, panel.save);
		}
		const shown = this.stepPanels(draftKey).find((other) => other.view !== this);
		STEP_PANELS.get(this.host)?.get(draftKey)?.add(panel);
		if (shown === undefined) return;
		for (const [id, box] of panel.boxes) {
			const from = shown.boxes.get(id);
			if (box instanceof ProseBox && from instanceof ProseBox && box.value === from.value) {
				box.follow(from);
			}
		}
	}

	/** This dashboard's step panels let go of, as it closes. */
	private forgetStepPanels(): void {
		for (const panels of STEP_PANELS.get(this.host)?.values() ?? []) {
			for (const panel of panels) {
				if (panel.view === this) panels.delete(panel);
			}
		}
	}

	/**
	 * Puts a draft just typed here into the other dashboards showing it, as
	 * the app keeps two panes of one note alike. A panel left showing older
	 * words would save them over the draft, or start the draft again from
	 * them at its next keystroke, and either way lose what was typed here.
	 * A prose box follows the one typed in node for node, so Undo still
	 * reaches the typing done in it before.
	 */
	private showStepDraft(draftKey: string, fields: StepFields): void {
		const panels = this.stepPanels(draftKey);
		const typedIn = panels.find((panel) => panel.view === this);
		for (const panel of panels) {
			if (panel === typedIn) continue;
			for (const [id, box] of panel.boxes) {
				const from = typedIn?.boxes.get(id);
				if (box instanceof ProseBox && from instanceof ProseBox) {
					box.follow(from);
					continue;
				}
				// A one-line box keeps its text in a node of the browser's own,
				// out of reach: set whole, its earlier typing leaves Undo's reach.
				const value = fields[id] ?? '';
				if (box.value !== value) box.value = value;
			}
			panel.recount();
		}
	}

	getDisplayText(): string {
		return this.projectTitle ?? this.t('dashboard.title');
	}

	getIcon(): string {
		return 'snowflake';
	}

	getState(): Record<string, unknown> {
		return {
			projectPath: this.projectPath,
			projectTitle: this.projectTitle,
			selectedStep: this.selectedStep,
			selectedPane: this.selectedPane,
			railCollapsed: this.railCollapsed,
			railCompact: this.railCompact,
			statisticsTab: this.statisticsTab,
			tasksTab: this.tasksTab,
		};
	}

	async setState(state: unknown, result: ViewStateResult): Promise<void> {
		await super.setState(state, result);
		this.stateDelivered = true;
		const update = mergeDashboardViewState(
			{
				projectPath: this.projectPath,
				projectTitle: this.projectTitle,
				selectedStep: this.selectedStep,
				selectedPane: this.selectedPane,
				railCollapsed: this.railCollapsed,
				railCompact: this.railCompact,
				statisticsTab: this.statisticsTab,
				tasksTab: this.tasksTab,
			},
			state,
		);
		this.projectPath = update.state.projectPath;
		this.projectTitle = update.state.projectTitle;
		this.selectedStep = update.state.selectedStep;
		this.selectedPane = update.state.selectedPane;
		this.railCollapsed = update.state.railCollapsed;
		this.railCompact = update.state.railCompact;
		this.statisticsTab = update.state.statisticsTab;
		this.tasksTab = update.state.tasksTab;
		// During workspace restoration Obsidian may open an ItemView before it
		// delivers the persisted view state, so this is the first moment a
		// restored leaf can be drawn at all — hence rendering when nothing has
		// been drawn yet, and not only when the state moved.
		if (
			this.opened &&
			this.app.workspace.layoutReady &&
			(update.changed || !this.rendered)
		) {
			await this.refresh();
		}
	}

	getProjectPath(): string | null {
		return this.projectPath;
	}

	/** The loaded project available for immediate workspace activation. */
	workspaceProjectContext(): { path: string; locale: ProjectLanguage } | null {
		if (
			this.loadFailed ||
			this.projectPath === null ||
			this.projectLocale === null ||
			this.lastRender?.model?.path !== this.projectPath
		) return null;
		return { path: this.projectPath, locale: this.projectLocale };
	}

	getSelectedStep(): StepId {
		return this.selectedStep;
	}

	isEmpty(): boolean {
		return this.renderedProjectId === null;
	}

	async showCreatedProject(project: CreatedProject): Promise<void> {
		this.bindProject(project);
		await this.refresh();
	}

	async showSelectedProject(
		project: CreatedProject,
		selectedStep: StepId,
	): Promise<void> {
		this.bindProject(project);
		this.selectedStep = selectedStep;
		// Asked for by name, so it stands even on a view that has yet to render.
		this.stepChosen = true;
		await this.refresh();
	}

	async showRenamedProject(project: CreatedProject): Promise<void> {
		this.projectPath = project.path;
		this.projectTitle = project.title;
		this.projectLocale = project.locale;
		this.updateViewTitle();
		await this.refresh();
	}

	async onOpen(): Promise<void> {
		this.opened = true;
		keepEscapeInView(this);
		this.registerDomEvent(this.contentEl, 'pointerdown', () => {
			this.activateProjectContext();
		});
		this.registerDomEvent(this.contentEl, 'focusin', () => {
			this.activateProjectContext();
		});
		// The pane's width is read here rather than by the stylesheet alone, so
		// the rail's fold answers the width and the author's toggle through one
		// class; see measureRail.
		const view = this.contentEl.ownerDocument.defaultView;
		if (view !== null) {
			this.railObserver = new view.ResizeObserver((entries) => {
				const width = entries[entries.length - 1]?.contentRect.width;
				if (width !== undefined) this.measureRail(width);
			});
			this.railObserver.observe(this.contentEl);
		}
		this.decorateViewTitle();
		// Restored views can open while Obsidian is still building the layout.
		// Scanning here would put Vault I/O back on the startup critical path;
		// the plugin activates and refreshes this view from onLayoutReady().
		if (this.app.workspace.layoutReady) await this.refresh();
		this.decorateViewTitle();
	}

	async onClose(): Promise<void> {
		this.opened = false;
		this.railObserver?.disconnect();
		this.railObserver = null;
		this.railToggle = null;
		this.clearCertificateCelebration();
		this.releaseMemberControls();
		this.disposeStatisticsPanels();
		this.disposeTaskPanels();
		this.forgetStepPanels();
		this.viewTitleIconEl?.remove();
		this.viewTitleIconEl = null;
	}

	/**
	 * The statistics pane: a step-shaped header over a strip of tabs, each one
	 * a way of reading what the project came to. The sessions are the reading
	 * that exists; the others name what the strip is being built for.
	 */
	private renderStatisticsPane(layout: HTMLElement): void {
		this.renderTabbedPane(layout, {
			kind: 'statistics',
			tabs: STATISTICS_TABS,
			label: (tab) => this.t(`statistics.tab.${tab}`),
			current: () => this.statisticsTab,
			choose: (tab) => {
				this.statisticsTab = tab;
				// Leaving a face lets its panel go; returning to it, or
				// redrawing the frame around it, hands the same panel back.
				this.disposeStatisticsPanels(tab);
			},
			body: (body, tab) => {
				this.renderStatisticsBody(body, tab);
			},
			// The day list takes the field's height and scrolls inside it, as
			// a member step's table takes its pane's.
			filled: (tab) => tab === 'history',
		});
	}

	/**
	 * One pane of tabs: a titled frame, a strip of faces, and a field the
	 * chosen face fills. Changing face is not changing project: the pane
	 * redraws the field it already has rather than asking for the whole model
	 * again. Shared by every pane built this way, so the strip is one strip.
	 */
	private renderTabbedPane<T extends string>(
		layout: HTMLElement,
		pane: {
			kind: 'statistics' | 'tasks';
			tabs: readonly T[];
			label: (tab: T) => string;
			current: () => T;
			/** Remembers the face chosen and lets the faces left go. */
			choose: (tab: T) => void;
			body: (body: HTMLElement, tab: T) => void;
			/** A face that scrolls itself: the field then stands still and lends it its reach. */
			selfScrolling?: (tab: T) => boolean;
			/** A face that fills the field: its panel stands as tall as the field and its own list scrolls. */
			filled?: (tab: T) => boolean;
		},
	): void {
		const main = layout.createEl('main', { cls: 'snowflake-method-main' });
		const panel = main.createDiv({
			cls: 'snowflake-method-panel snowflake-method-statistics-pane',
		});
		const header = panel.createDiv({ cls: 'snowflake-method-panel-header' });
		const title = header.createDiv({ cls: 'snowflake-method-panel-title' });
		title.createEl('h2', { text: this.t(`dashboard.${pane.kind}`) });
		panel.createEl('p', {
			cls: 'snowflake-method-step-description',
			text: this.t(`dashboard.${pane.kind}.description`),
		});
		const tabs = renderTabStrip(panel, {
			tabs: pane.tabs,
			tabLabel: pane.label,
			choose: (tab) => {
				show(tab);
			},
		});
		const field = panel.createDiv({
			cls: 'snowflake-method-tab-panel',
			attr: { role: 'tabpanel' },
		});
		// The field draws the frame and its contents scroll inside it, so the
		// bar can stand in the room between this frame and the pane's edge
		// rather than on top of the reading.
		const body = field.createDiv({ cls: 'snowflake-method-tab-scroll' });
		const show = (chosen: T): void => {
			pane.choose(chosen);
			tabs.mark(chosen);
			body.empty();
			body.toggleClass('is-self-scrolling', pane.selfScrolling?.(chosen) ?? false);
			body.toggleClass('is-filled', pane.filled?.(chosen) ?? false);
			pane.body(body, chosen);
		};
		show(pane.current());
		this.renderedPaneKey = dashboardPaneKey({ kind: pane.kind });
	}

	/** What one face of the statistics pane puts inside the frame. */
	private renderStatisticsBody(body: HTMLElement, tab: StatisticsTab): void {
		// What each panel is built for: its project and its language. The
		// same again hands the mounted panel back into the rebuilt frame.
		const key = this.panelKey();
		if (tab === 'sessions') {
			// The mounted panel is already current -- it patches itself off
			// the session's own events -- so it is taken back as it stands.
			if (this.sessionPanel.reuse(body, key) !== null) return;
			// This pane belongs to a project: it reads that project's day and
			// speaks its language, whatever else is open beside it.
			const host = body.createDiv();
			this.sessionPanel.keep(host, key, {
				dispose: renderSessionPanel(
					host,
					this.host.writingSessions({
						projectPath: this.projectPath,
						locale: this.projectLocale,
					}),
				),
			});
			return;
		}
		if (tab === 'prose') {
			// The mounted panel keeps its reading, and the handback refresh
			// costs only stamp checks.
			const kept = this.prosePanel.reuse(body, key);
			if (kept !== null) {
				kept.refresh();
				return;
			}
			const host = body.createDiv();
			this.prosePanel.keep(
				host,
				key,
				renderProsePanel(
					host,
					this.host.proseStatistics({
						projectPath: this.projectPath,
						locale: this.projectLocale,
					}),
					this.proseFilters,
				),
			);
			return;
		}
		if (tab === 'entities') {
			const kept = this.entitiesPanel.reuse(body, key);
			if (kept !== null) {
				kept.refresh();
				return;
			}
			const host = body.createDiv();
			this.entitiesPanel.keep(
				host,
				key,
				renderEntitiesPanel(
					this.app,
					host,
					this.host.entityTracking({
						projectPath: this.projectPath,
						locale: this.projectLocale,
					}),
					this.trackingOpen,
				),
			);
			return;
		}
		if (tab === 'history') {
			// The mounted panel is already current -- it re-reads on the
			// plugin's own events and on its clock -- so it is taken back as
			// it stands.
			const historyKey = this.historyPanelKey();
			if (this.historyPanel.reuse(body, historyKey) !== null) return;
			// The host is the field's flex item, so it carries the panel's
			// claim on the field's height.
			const host = body.createDiv({ cls: 'snowflake-method-history-host' });
			this.historyPanel.keep(
				host,
				historyKey,
				renderHistoryPanel(
					host,
					this.host.modificationHistory({
						projectPath: this.projectPath,
						locale: this.projectLocale,
					}),
					{
						filters: this.historyFilters,
						...this.lentFilterPopover(),
						openTasksTab: (tab) => {
							this.openTasksTab(tab);
						},
					},
				),
			);
			return;
		}
		body.createEl('p', {
			cls: 'snowflake-method-tab-planned',
			text: this.t('statistics.tab.planned'),
		});
	}

	/**
	 * The task management pane: the statistics pane's shape over its own
	 * strip -- the board, the foreshadowing table, the revision table and
	 * the sticky board.
	 */
	private renderTasksPane(layout: HTMLElement): void {
		this.renderTabbedPane(layout, {
			kind: 'tasks',
			tabs: TASKS_TABS,
			label: (tab) => this.t(`tasks.tab.${tab}`),
			current: () => this.tasksTab,
			choose: (tab) => {
				this.tasksTab = tab;
				this.disposeTaskPanels(tab);
			},
			body: (body, tab) => {
				this.renderTasksBody(body, tab);
			},
			selfScrolling: (tab) => tab === 'stickyNotes' || tab === 'tasks',
		});
	}

	/**
	 * What a kept panel is built for: its project, the project's language,
	 * and the language the panel speaks, which a change of the interface
	 * language setting moves while the project stays as it was.
	 */
	private panelKey(): string {
		return keptPanelKey(
			this.projectPath,
			this.projectLocale,
			this.host.localeForProject(this.projectLocale),
		);
	}

	/**
	 * The thread table is laid by the two table settings as well, so a
	 * toggle from the palette builds it afresh rather than reshaping it.
	 */
	private foreshadowingPanelKey(): string {
		return `${this.panelKey()}|${
			this.host.showsTableProgressStatus() ? 'status' : ''
		}|${this.host.showsTableActionsColumn() ? 'actions' : ''}`;
	}

	/**
	 * The history's day list is laid by the actions setting, as the thread
	 * table is, and its range by the calendar settings: a week that begins
	 * on another day is built afresh rather than walked into.
	 */
	private historyPanelKey(): string {
		return `${this.panelKey()}|${
			this.host.showsTableActionsColumn() ? 'actions' : ''
		}|${this.host.statisticsCalendar()}`;
	}

	/** Where a task's or a thread's name in the history leads: the Task management pane, on one tab. */
	private openTasksTab(tab: TasksTab): void {
		this.selectedPane = { kind: 'tasks' };
		this.tasksTab = tab;
		this.stepChosen = true;
		this.app.workspace.requestSaveLayout();
		void this.refresh();
	}

	/** What one face of the task management pane puts inside the frame. */
	private renderTasksBody(body: HTMLElement, tab: TasksTab): void {
		this.taskPanels[tab].render(body);
	}

	/** Every task tab's panel let go, but the one named. */
	private disposeTaskPanels(except: TasksTab | null = null): void {
		for (const tab of TASKS_TABS) {
			if (tab === except) continue;
			this.taskPanels[tab].dispose();
		}
	}

	/**
	 * A derived card opens its source: the pane and the tab it counts on,
	 * narrowed to what it counted. The memory is preset before the panel is
	 * built, and the panel it replaces is let go first, so the fresh one
	 * reads the preset rather than keeping the old funnel; then what a rail
	 * row does to change the pane.
	 */
	private navigateFromTask(target: TaskNavigationTarget): void {
		switch (target.kind) {
			case 'sessions':
				this.selectedPane = { kind: 'statistics' };
				this.statisticsTab = 'sessions';
				break;
			case 'tracking':
				this.selectedPane = { kind: 'statistics' };
				this.statisticsTab = 'entities';
				this.trackingOpen.add(target.section);
				this.entitiesPanel.dispose();
				break;
			case 'foreshadowing':
				this.selectedPane = { kind: 'tasks' };
				this.tasksTab = 'foreshadowing';
				this.foreshadowingFilters.status = target.status;
				this.foreshadowingFilters.role = '';
				this.foreshadowingFilters.standing = target.standing;
				this.taskPanels.foreshadowing.dispose();
				break;
			case 'revision':
				this.selectedPane = { kind: 'tasks' };
				this.tasksTab = 'revision';
				this.revisionFilters.kind = '';
				this.revisionFilters.standing = target.standing;
				this.taskPanels.revision.dispose();
				break;
			case 'stickyNotes':
				this.selectedPane = { kind: 'tasks' };
				this.tasksTab = 'stickyNotes';
				break;
		}
		this.stepChosen = true;
		this.app.workspace.requestSaveLayout();
		void this.refresh();
	}

	/** Every statistics tab's panel let go, but the one named. */
	private disposeStatisticsPanels(except: StatisticsTab | null = null): void {
		if (except !== 'sessions') this.sessionPanel.dispose();
		if (except !== 'prose') this.prosePanel.dispose();
		if (except !== 'entities') this.entitiesPanel.dispose();
		if (except !== 'history') this.historyPanel.dispose();
	}

	/**
	 * One task tab's panel: handed back under the key it was kept for, or
	 * built afresh into a host of its own, and let go on request.
	 */
	private keptTaskPanel<T extends { dispose(): void }>(spec: {
		key: () => string;
		hostCls: string;
		build: (host: HTMLElement) => T;
		handback: (kept: T) => void;
	}): KeptTaskPanel<T> {
		const panel = new KeptPanel<T>();
		return {
			dispose: () => {
				panel.dispose();
			},
			render: (body) => {
				const kept = panel.reuse(body, spec.key());
				if (kept !== null) {
					spec.handback(kept);
					return;
				}
				const host = body.createDiv({ cls: spec.hostCls });
				panel.keep(host, spec.key(), spec.build(host));
			},
			current: () => panel.current(),
		};
	}

	/**
	 * Brings one task's card into sight on the task board: the task
	 * management pane shown on its board tab, drawn, and the card found and
	 * given the focus. False where the board does not show the task.
	 */
	async revealTask(id: string): Promise<boolean> {
		this.selectedPane = { kind: 'tasks' };
		this.tasksTab = 'tasks';
		this.stepChosen = true;
		this.app.workspace.requestSaveLayout();
		await this.refresh();
		return (await this.taskPanels.tasks.current()?.reveal(id)) ?? false;
	}

	/**
	 * Lets go of what a member panel was holding beyond its own elements: the
	 * filter picker owns a suggestion list that would outlive its field, and a
	 * table may have a frame queued that would wake to a page that has gone.
	 */
	private releaseMemberControls(): void {
		// The panel lives outside the view's own element, so a render that
		// throws its toolbar away would otherwise leave it hanging there.
		this.filterPanel.close();
		this.characterTable?.destroy();
		this.characterTable = null;
		this.sceneTable?.destroy();
		this.sceneTable = null;
		this.entityTable?.destroy();
		this.entityTable = null;
	}

	/** Owes the next reveal a refresh, for events that landed off screen. */
	queueRefreshWhenShown(): void {
		this.refreshQueuedWhileHidden = true;
	}

	onResize(): void {
		if (!this.refreshQueuedWhileHidden || !this.containerEl.isShown()) return;
		this.refreshQueuedWhileHidden = false;
		void this.refresh().catch((error: unknown) => {
			this.renderError(error);
		});
	}

	/**
	 * The rail folds to its marks at two asks: a pane narrower than the
	 * stylesheet's breakpoint, where the words would not fit beside them,
	 * and the author's own toggle at its head. A container query could
	 * answer only the first, so the width is measured here against the same
	 * breakpoint and both asks meet in one class on the root, with a second
	 * for what the width alone decides: the head hides there, having
	 * nothing to open.
	 */

	private measureRail(width: number): void {
		const root = this.contentEl;
		const rem = Number.parseFloat(
			root.win.getComputedStyle(root.doc.documentElement).fontSize,
		);
		const remPx = Number.isFinite(rem) && rem > 0 ? rem : 16;
		this.railNarrow = width <= RAIL_COMPACT_MAX_REM * remPx;
		this.paintRail();
	}

	private paintRail(): void {
		const compact = this.railNarrow || this.railCompact;
		// Read here rather than kept: the body's class is the app's, and it
		// changes under a tablet that is split to a phone's width.
		this.railHidden = isPhoneBody(this.contentEl.doc);
		this.contentEl.toggleClass('is-rail-narrow', this.railNarrow);
		this.contentEl.toggleClass('is-rail-compact', compact);
		this.contentEl.toggleClass('is-rail-hidden', this.railHidden);
		const toggle = this.railToggle;
		if (toggle === null) return;
		setIcon(toggle, getIcon('sidebar-toggle-button-icon') !== null
			? 'sidebar-toggle-button-icon'
			: 'panel-left');
		toggle.setAttribute(
			'aria-label',
			this.t(compact ? 'dashboard.expandRail' : 'dashboard.collapseRail'),
		);
		toggle.setAttribute('aria-expanded', compact ? 'false' : 'true');
	}

	/**
	 * Whether the rail's fold answers the author now: the palette offers the
	 * command only then. A pane too narrow for the words has nothing to open,
	 * and a choice made there would only surprise a wider day.
	 */
	canToggleRail(): boolean {
		return this.rendered && !this.railNarrow && !this.railHidden;
	}

	/** The device's class changed under the view: the rail comes or goes with it. */
	deviceClassChanged(): void {
		if (!this.rendered) return;
		this.paintRail();
		// The doors to the workspace are drawn by the device class too: a tablet
		// split to a phone's width loses them, and widening brings them back.
		void this.refresh();
	}

	/** Folds the rail to its marks, or opens it out again, and keeps the choice with the view. */
	toggleRail(): void {
		if (!this.canToggleRail()) return;
		this.railCompact = !this.railCompact;
		this.paintRail();
		this.app.workspace.requestSaveLayout();
	}

	/**
	 * Reads the project again and draws it. With `onlyIf`, the frame is
	 * redrawn only when the model just read passes it -- the health verdict's
	 * re-read asks that -- and a request that arrives meanwhile is drawn in
	 * full, as every request is.
	 */
	async refresh(
		onlyIf?: (model: ProjectDashboardModel | null) => boolean,
	): Promise<void> {
		// Anyone but a pane just drawn may have changed what the frame should
		// show, and is owed a frame whatever the reading finds. One who asks
		// with a test of their own is owed a frame only by that test.
		if (!this.followingUp && onlyIf === undefined) this.redrawOwed = true;
		this.followingUp = false;
		this.refreshQueuedWhileHidden = false;
		// A leaf that has not been told which project it is for has nothing to
		// draw, and asking the host with no path would have it answer with the
		// current project — another leaf's. Waiting costs a beat; setState draws
		// as soon as it arrives.
		if (this.projectPath === null && !this.stateDelivered) return;
		if (this.refreshing) {
			this.refreshPending = true;
			// The run in flight drains this flag before it finishes, so waiting
			// on it is waiting on this request too. Returning here instead left
			// a caller that needed the drawing done -- a command opening a form
			// off a view it had just revealed -- reading a model that was not
			// there yet, and quietly doing nothing at all.
			await this.refreshRun;
			return;
		}
		let settle = (): void => undefined;
		this.refreshRun = new Promise<void>((resolve) => {
			settle = resolve;
		});
		this.refreshing = true;
		// The gate holds for this request alone: a later one, drawn by the
		// same run, asked for the whole frame.
		let first = onlyIf ?? null;
		try {
			do {
				this.refreshPending = false;
				const owed = this.redrawOwed;
				this.redrawOwed = false;
				// Taken before the reading: a change that lands while the
				// project is being read leaves this number behind, and the
				// next change of pane reads again rather than trusting it.
				const epoch = this.host.dashboardEpoch?.() ?? null;
				const pass = { epoch, gate: first, tested: first !== null };
				first = null;
				this.pass = pass;
				try {
					const requestedProjectPath = this.projectPath;
					const [projects, model] = await Promise.all([
						this.host.listProjects(),
						this.host.loadDashboardModel(requestedProjectPath),
					]);
					if (requestedProjectPath !== this.projectPath) {
						this.refreshPending = true;
						this.redrawOwed = true;
						continue;
					}
					if (model === null && this.projectPath !== null) {
						this.leaf.detach();
						return;
					}
					// Read here, after the reading: a pane chosen meanwhile may
					// have taken the test away, and is then served by this frame.
					const gate = pass.gate;
					if (gate !== null && !gate(model)) {
						// The frame stands by the gate's own test, and the reading
						// is not thrown away for that: the next pane is drawn
						// from it.
						this.unshown = { projects, model, epoch };
					} else if (gate === null && !owed && this.showsAlready(projects, model)) {
						// The reading behind a pane found what the pane was drawn
						// from: the frame stands, with the caret, the open list and
						// the scroll the author has in it by now.
						this.standBy(projects, model, epoch);
					} else {
						this.keepingFocus(() => {
							this.render(projects, model, epoch);
						});
					}
				} catch (error) {
					// A gated re-read that failed says nothing here: the next
					// refresh shows what went wrong in the frame, where an
					// error belongs, and not over a note being typed in. One a
					// pane took for its own reading is read again, as that
					// pane would have asked, and only that reading's failure
					// is shown.
					if (pass.gate === null) {
						if (pass.tested) this.refreshPending = true;
						else this.renderError(error);
					}
				} finally {
					this.pass = null;
				}
			} while (this.refreshPending);
		} finally {
			this.refreshing = false;
			settle();
		}
	}

	/**
	 * A sticky note's changes reach this view without a render: its own saves
	 * are routed past the refresh, since a frame rebuild would re-parent the
	 * tab's live editor at every one. The health report reads sticky notes all
	 * the same, so a note damaged or mended by hand, or repaired from the
	 * report, moves the verdict the rail's shield shows. Re-read here from a
	 * fresh model, and only a verdict that moved redraws the frame.
	 */
	async reconcileHealth(): Promise<void> {
		// A run in flight paints from a model of its own: waited for, so the
		// verdict compared below is the one on show.
		await this.refreshRun;
		const shown = this.lastRender?.model ?? null;
		if (shown === null) return;
		const verdict = dashboardHasHealthIssues(shown);
		await this.refresh(
			(model) => model !== null && dashboardHasHealthIssues(model) !== verdict,
		);
	}

	/** Whether the frame on show was drawn from this very data: the same projects and the same model, value for value. */
	private showsAlready(
		projects: Awaited<ReturnType<DashboardHost['listProjects']>>,
		model: ProjectDashboardModel | null,
	): boolean {
		const shown = this.lastRender;
		return (
			shown !== null &&
			this.rendered &&
			!this.loadFailed &&
			sameData(shown.model, model) &&
			sameData(shown.projects, projects)
		);
	}

	/**
	 * A reading found what is drawn already: the frame is left as it stands
	 * and takes the reading for its own, count and all, so the next change of
	 * pane finds a model that is current. The step boxes the frame was drawn
	 * holding are let go, unless a save is still writing theirs or another
	 * reading is already asked for, whose frame will do it.
	 */
	private standBy(
		projects: Awaited<ReturnType<DashboardHost['listProjects']>>,
		model: ProjectDashboardModel | null,
		epoch: number | null,
	): void {
		this.lastRender = { projects, model, epoch };
		this.unshown = null;
		if (this.refreshPending) return;
		for (const [draftKey, panels] of STEP_PANELS.get(this.host) ?? []) {
			for (const panel of panels) {
				if (panel.view === this && panel.save.isConnected) {
					holdStepPanel(panel, this.stepSaves.has(draftKey));
				}
			}
		}
	}

	/**
	 * A frame rebuild empties the root and puts the kept panels back, which
	 * takes the document's focus off whatever was being typed in among them
	 * -- a sticky note's editor, say, when a writing record lands or the
	 * health verdict moves -- and with no blur to say so. Whatever held the
	 * focus and came back attached is given it again. A step's box is drawn
	 * anew instead, so the new one of the same name takes the focus, with
	 * the caret where it stood.
	 */
	private keepingFocus(work: () => void): void {
		const doc = this.contentEl.doc;
		const active = doc.activeElement;
		const box =
			active !== null &&
			this.contentEl.contains(active) &&
			active.classList.contains(PROSE_BOX_CLASS)
				? (active as HTMLElement)
				: null;
		const label = box?.getAttribute('aria-label') ?? null;
		const caret = box === null ? null : proseBoxCaret(box);
		// A search box or a one-line box is drawn anew as well, and has no
		// name of its own to be found by: it is found by what it is and where
		// it stands among its like, and takes its selection back with the focus.
		const typed =
			box === null && active !== null && this.contentEl.contains(active) && isTypedInto(active)
				? active
				: null;
		const place = typed === null ? null : this.placeOfField(typed);
		const selection =
			typed === null ? null : { start: typed.selectionStart, end: typed.selectionEnd, value: typed.value };
		work();
		if (active === null || doc.activeElement === active) return;
		if (this.contentEl.contains(active) && 'focus' in active) {
			(active as HTMLElement).focus({ preventScroll: true });
			return;
		}
		if (place !== null && selection !== null) {
			const again = this.fieldAt(place);
			// Only a box holding the very words it held: one that reads
			// otherwise is another box, or the same one with a new story to tell.
			if (again === null || again.disabled || again.value !== selection.value) return;
			again.focus({ preventScroll: true });
			try {
				if (selection.start !== null && selection.end !== null) {
					again.setSelectionRange(selection.start, selection.end);
				}
			} catch {
				// A kind of box that keeps no selection: the focus is what mattered.
			}
			return;
		}
		if (label === null) return;
		const twin = Array.from(
			this.contentEl.querySelectorAll<HTMLElement>(`.${PROSE_BOX_CLASS}`),
		).find(
			(candidate) =>
				candidate.getAttribute('aria-label') === label &&
				candidate.getAttribute('contenteditable') !== 'false',
		);
		if (twin === undefined) return;
		twin.focus({ preventScroll: true });
		if (caret !== null) placeProseBoxCaret(twin, caret);
	}

	/** What kind of box a field is, and which of its kind it is on the page, counted from the top. */
	private placeOfField(field: HTMLInputElement | HTMLTextAreaElement): { kind: string; nth: number } {
		const kind = kindOfField(field);
		const like = this.fieldsOfKind(kind);
		return { kind, nth: like.indexOf(field) };
	}

	/** The box of a kind standing at a place, or null where the page has none there now. */
	private fieldAt(place: { kind: string; nth: number }): HTMLInputElement | HTMLTextAreaElement | null {
		return place.nth < 0 ? null : (this.fieldsOfKind(place.kind)[place.nth] ?? null);
	}

	private fieldsOfKind(kind: string): (HTMLInputElement | HTMLTextAreaElement)[] {
		return Array.from(
			this.contentEl.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea'),
		).filter((candidate) => kindOfField(candidate) === kind);
	}

	private get freeformMode(): boolean {
		return this.host.isFreeformModeEnabled();
	}

	/**
	 * Shows the pane just chosen, at once.
	 *
	 * A change of pane is not a change of project. The model in hand is the
	 * one every pane is drawn from, so the pane is drawn from it before
	 * anything is read: a tap used to wait for the project list and the whole
	 * model to be read again, which on a phone with a project of thousands of
	 * notes was a second of nothing happening, and several after a save.
	 *
	 * The project is read again only where it may have moved. The host counts
	 * every change to what a dashboard draws; while its count is the one this
	 * model was read at, the model is current and the reading is skipped.
	 * Where the count has moved, or the host keeps none, the reading follows
	 * the drawing as it always did. Its frame replaces this one only where it
	 * found something else to draw: a reading that finds the very model drawn
	 * leaves the frame as the author has it by then. Until the reading is in,
	 * the step boxes of this frame take no words.
	 *
	 * No reading is asked for twice. The model in hand is the newest one
	 * read, whether or not a frame was drawn from it, and a reading already
	 * under way that began at the host's present count is taken for this
	 * pane's own.
	 *
	 * `remember` is the host's note of the choice, which nothing drawn waits
	 * on: a failure there is said, and the pane stands all the same.
	 */
	private showPane(remember?: () => Promise<void>): void {
		if (remember !== undefined) {
			const said = (error: unknown): void => {
				new Notice(
					error instanceof Error ? error.message : this.t('errors.unknown'),
				);
			};
			// A host that fails before it has a promise to hand back is heard
			// the same way, and the pane is drawn either way.
			try {
				void remember().catch(said);
			} catch (error) {
				said(error);
			}
		}
		// The newest reading in hand: one a gate let stand is newer than the
		// frame, and is what the reading after this pane would find.
		const shown = this.unshown ?? this.lastRender;
		if (
			shown === null ||
			shown.model === null ||
			!this.rendered ||
			this.loadFailed ||
			shown.model.path !== this.projectPath
		) {
			void this.refresh();
			return;
		}
		// Asked before the drawing: where a reading is to follow, the model in
		// hand may be from before a save, so the frame is drawn with its step
		// boxes held and only the reading's own frame lets them go.
		const now = this.host.dashboardEpoch?.() ?? null;
		const behind =
			this.refreshing ||
			this.refreshQueuedWhileHidden ||
			shown.epoch === null ||
			shown.epoch !== now;
		this.drawingBehind = behind;
		try {
			this.keepingFocus(() => {
				this.render(shown.projects, shown.model, shown.epoch);
			});
		} catch (error) {
			// A pane that cannot be drawn says so in the frame, as it does when
			// a reading draws it: a throw let out of here left the dashboard
			// half built, with nothing to say why and nothing to press.
			this.renderError(error);
			return;
		} finally {
			this.drawingBehind = false;
		}
		if (!behind) return;
		// A reading already under way that began at the host's present count
		// is the very reading this pane would ask for: nothing has changed
		// since it began. It is left to draw whatever it finds, a test it was
		// asked with included, and no second reading is queued behind it. A
		// burst of taps on a phone used to keep one reading after another
		// going, each finding what the last had found.
		// The count is asked again, after the drawing: what the drawing itself
		// may have set going is not that reading's to have seen.
		const pass = this.pass;
		if (
			pass !== null &&
			pass.epoch !== null &&
			pass.epoch === (this.host.dashboardEpoch?.() ?? null) &&
			!this.refreshPending &&
			!this.refreshQueuedWhileHidden
		) {
			pass.gate = null;
			return;
		}
		this.followingUp = true;
		void this.refresh();
	}

	private render(
		projects: Awaited<ReturnType<DashboardHost['listProjects']>>,
		model: ProjectDashboardModel | null,
		epoch: number | null,
	): void {
		this.lastRender = { projects, model, epoch };
		// Whatever is drawn is the newest reading in hand.
		this.unshown = null;
		// Which project the typing in this view belongs to. A session reads it
		// off the DOM, so a field anywhere below answers for its project
		// without every panel having to be handed one.
		if (model === null) delete this.contentEl.dataset.snowflakeProject;
		else this.contentEl.dataset.snowflakeProject = model.path;
		// Once a project is in hand, the first render of the session opens on the
		// step still waiting to be done. Only the first: from here on the step is
		// whatever the author last moved to, which is what returning to a tab they
		// left open should give them.
		if (model !== null && !this.stepChosen) {
			this.selectedStep = getFirstIncompleteStep(stepStatusesOf(model));
			this.selectedPane = { kind: 'step', step: this.selectedStep };
			this.stepChosen = true;
		}
		// However the selection got here, a step pane freeform mode no longer
		// shows lands on characters instead.
		if (model !== null && this.freeformMode) {
			this.selectedPane = coerceFreeformPane(this.selectedPane);
			if (this.selectedPane.kind === 'step') {
				this.selectedStep = this.selectedPane.step;
			}
		}
		this.renderState.capture(this.contentEl);
		const continuity = dashboardRenderContinuity(
			{ projectId: this.renderedProjectId, pane: this.renderedPaneKey },
			{
				projectId: model?.projectId ?? null,
				pane: dashboardPaneKey(this.selectedPane),
			},
		);
		if (!continuity.sameProject) {
			this.renderState.clear();
			// Another project's rows are not coming back, and their measured
			// heights would otherwise pile up for as long as the view is open.
			this.characterHeights.clear();
			this.sceneHeights.clear();
		}
		if (!continuity.samePanel) {
			for (const selector of PANEL_SCROLL_SELECTORS) {
				this.renderState.resetScroll(selector);
			}
		}
		this.rendered = true;
		this.loadFailed = false;
		if (model === null && projects.length === 0) {
			this.projectPath = null;
			this.projectTitle = null;
			this.projectLocale = null;
		} else {
			this.projectPath = model?.path ?? this.projectPath;
			this.projectTitle = model?.title ?? this.projectTitle;
			this.projectLocale = model?.locale ?? null;
		}
		this.updateViewTitle();
		this.renderedProjectId = model?.projectId ?? null;
		this.renderedProjectPath = model?.path ?? null;
		this.renderedProjectComplete = false;
		this.renderedStep = null;
		this.renderedPaneKey = null;
		this.renderedModel = model;
		// Both belong to the DOM about to go.
		this.releaseMemberControls();
		const root = this.contentEl;
		root.empty();
		this.celebrationEl = null;
		root.addClass('snowflake-method-dashboard');

		if (model === null) {
			this.renderEmpty(root);
			return;
		}

		if (!this.freeformMode) {
			const completedSteps = model.steps.filter(
				(step) => step.status === 'complete' || step.status === 'skipped',
			).length;
			const progressBlock = root.createDiv({
				cls: 'snowflake-method-progress-block',
			});
			const progressMeta = progressBlock.createDiv({
				cls: 'snowflake-method-progress-meta',
			});
			progressMeta.createSpan({ text: this.t('dashboard.progress') });
			progressMeta.createEl('strong', {
				text: `${completedSteps} / ${model.steps.length}`,
			});
			const progress = progressBlock.createEl('progress', {
				cls: 'snowflake-method-progress',
				attr: {
					max: String(model.steps.length),
					value: String(completedSteps),
					'aria-label': this.t('dashboard.progress'),
				},
			});
			progress.value = completedSteps;
		}

		if (model.readOnly) {
			const readOnlyNotice = root.createDiv({
				cls: 'snowflake-method-repair-callout snowflake-method-schema-notice',
				attr: { role: 'status' },
			});
			const readOnlyIcon = readOnlyNotice.createSpan({
				cls: 'snowflake-method-repair-callout-icon',
				attr: { 'aria-hidden': 'true' },
			});
			setIcon(readOnlyIcon, 'shield-alert');
			const readOnlyCopy = readOnlyNotice.createDiv({
				cls: 'snowflake-method-repair-callout-copy',
			});
			readOnlyCopy.createEl('h3', {
				text: this.t('dashboard.readOnlyTitle'),
			});
			readOnlyCopy.createEl('p', {
				text: model.readOnlyReason ?? this.t('dashboard.readOnlySchema'),
			});
		}
		// The project-level notices share one place: a vault from a newer
		// release warns just above, and one with notes from an older release
		// offers its update here, wherever in the dashboard the author is.
		this.renderMigrationCallout(root, model);

		const globalStructureIssues = model.structureIssues.filter(
			shouldShowGlobalStructureIssue,
		);
		if (globalStructureIssues.length > 0) {
			this.renderManagedSectionIssues(root, globalStructureIssues);
		}

		this.renderRailMenu(root, model);
		const layout = root.createDiv({ cls: 'snowflake-method-layout' });
		this.renderStepNavigation(layout, model, projects);
		this.paintRailMenu(model);
		this.renderSelectedStep(layout, model);
		// Deferred to here so both scrollers are measured against the finished
		// layout: the rail and the main panel share a grid row, and the row's
		// height is not settled until the panel beside it exists.
		this.renderState.restore(root);
		if (continuity.revealActiveStep) {
			const headerHeight = root.querySelector<HTMLElement>(
				'.snowflake-method-rail-group-header',
			)?.getBoundingClientRect().height ?? 0;
			this.renderState.reveal(
				root, RAIL_SCROLL_SELECTOR, ACTIVE_STEP_SELECTOR, headerHeight,
			);
		}
	}

	private createDisclosure(
		parent: HTMLElement,
		key: string,
		cls: string,
		defaultOpen = false,
	): HTMLDetailsElement {
		return this.renderState.createDisclosure(parent, key, cls, defaultOpen);
	}

	private decorateViewTitle(): void {
		const title = this.containerEl.querySelector<HTMLElement>(
			'.view-header-title',
		);
		if (title === null) return;
		if (this.viewTitleIconEl?.isConnected === true) return;
		const existingIcon = title.querySelector<HTMLElement>(
			'.snowflake-method-view-title-icon',
		);
		if (existingIcon !== null) {
			this.viewTitleIconEl = existingIcon;
			return;
		}

		const icon = title.createSpan({
			cls: 'snowflake-method-view-title-icon',
			attr: { 'aria-hidden': 'true' },
		});
		setIcon(icon, 'snowflake');
		title.prepend(icon);
		this.viewTitleIconEl = icon;
	}

	/**
	 * The title said again in the language now spoken, at once: the tab
	 * shows while a dashboard put away waits for its reveal to be drawn.
	 */
	relabelHeader(): void {
		this.updateViewTitle();
	}

	private updateViewTitle(): void {
		const fullTitle = this.getFullDisplayText();
		relabelLeafHeader(this, fullTitle);
		const leaf = this.leaf as WorkspaceLeaf & { tabHeaderEl?: HTMLElement };
		if (leaf.tabHeaderEl !== undefined) setTooltip(leaf.tabHeaderEl, fullTitle);
		this.viewTitleIconEl = null;
		this.decorateViewTitle();
	}

	private getFullDisplayText(): string {
		const dashboardTitle = this.t('dashboard.title');
		return this.projectTitle === null
			? dashboardTitle
			: `${dashboardTitle} - ${this.projectTitle}`;
	}

	private renderStepNavigation(
		layout: HTMLElement,
		model: ProjectDashboardModel,
		projects: Awaited<ReturnType<DashboardHost['listProjects']>>,
	): void {
		this.railRows = [];
		const nav = layout.createEl('nav', {
			cls: 'snowflake-method-step-nav',
			attr: {
				'aria-label': this.t(
					this.freeformMode ? 'dashboard.worldbuilding' : 'dashboard.steps',
				),
			},
		});
		// The rail's own fold stands at its head, where the app keeps the
		// sidebars' too: above what scrolls, and no part of the groups it folds.
		const head = nav.createDiv({ cls: 'snowflake-method-step-nav-head' });
		this.railToggle = head.createEl('button', {
			cls: 'snowflake-method-toolbar-button snowflake-method-step-nav-toggle',
			attr: { type: 'button' },
		});
		this.railToggle.addEventListener('click', () => {
			this.toggleRail();
		});
		this.paintRail();
		// The groups scroll together, inside the rail rather than as the rail:
		// the project switcher stands on the floor below, where no scrollbar
		// reaches it and its rule still meets both walls.
		const groups = nav.createDiv({ cls: 'snowflake-method-step-nav-scroll' });
		if (!this.freeformMode) this.renderStepsGroup(groups, model);

		this.renderWorldbuildingGroup(groups, model);
		this.renderCreationToolsGroup(groups);

		const projectFooter = nav.createDiv({
			cls: 'snowflake-method-project-footer',
		});
		const projectSwitcherLabel = `${this.t('dashboard.projectSwitcher')}: ${model.title}`;
		const projectControl = projectFooter.createEl('button', {
			cls: 'snowflake-method-project-control',
			attr: {
				type: 'button',
				'aria-haspopup': 'menu',
				'aria-expanded': 'false',
				'aria-label': projectSwitcherLabel,
			},
		});
		const switcherIcon = projectControl.createSpan({
			cls: 'snowflake-method-project-switcher-icon',
		});
		setIcon(switcherIcon, 'chevrons-up-down');
		projectControl.createSpan({
			cls: 'snowflake-method-project-switcher-label',
			text: model.title,
		});
		// Built as the list opens, not as the frame is drawn: a row's warning
		// is the host's to say at that moment. It takes reading every note of
		// the project, and a frame that waited for that of every project in
		// the root stood empty until the largest of them had been read. A
		// project not read yet wears its plain icon until it has been.
		const switcher = (): ProjectSwitcherMenuConfig => ({
			projects: projects.map((project) => ({
				path: project.path,
				title: project.title,
				series: project.series,
				...(this.host.knownProjectHealth(project.rootPath) ?? UNREAD_PROJECT_HEALTH),
			})),
			currentPath: model.path,
			t: this.t,
			onSelect: (path) => {
				void this.host
					.selectProject(path)
					.catch((error: unknown) => this.renderError(error));
			},
			onManage: () => {
				void this.host
					.openProjectManager(this.projectLocale)
					.catch((error: unknown) => this.renderError(error));
			},
			onImport: () => {
				void this.host
					.openImportDialog(model.path)
					.catch((error: unknown) => this.renderError(error));
			},
			// Offered only once a sibling has been imported from: before
			// that there is nothing to update, and the row would only ask.
			onUpdate:
				model.series !== null && model.updatableFrom.length > 0
					? () => {
							void this.host
								.openUpdateFromSeries(model.path)
								.catch((error: unknown) => this.renderError(error));
						}
					: undefined,
			canImport: !model.readOnly,
		});
		// The same rows serve the rail's stand-in on a phone, where this footer is away.
		this.fillProjectMenu = (menu) => {
			fillProjectSwitcherMenu(menu, switcher());
		};
		projectControl.addEventListener('click', () => {
			const menu = new Menu();
			menu.setParentElement(projectFooter);
			fillProjectSwitcherMenu(menu, switcher());
			projectControl.setAttribute('aria-expanded', 'true');
			menu.onHide(() => {
				projectControl.setAttribute('aria-expanded', 'false');
			});
			const rect = projectControl.getBoundingClientRect();
			menu.showAtPosition({
				x: rect.left,
				y: rect.top,
				width: Math.max(rect.width, 240),
				overlap: true,
			});
		});

		this.renderProjectActions(projectFooter, model);
	}

	/**
	 * The two buttons beside the project switcher: a new project, and the
	 * health check wearing the project's verdict. The rail's footer carries
	 * them, and so does the rail's stand-in on a phone, beside its bar.
	 */
	private renderProjectActions(
		container: HTMLElement,
		model: ProjectDashboardModel,
	): void {
		const projectActions = container.createDiv({
			cls: 'snowflake-method-project-actions',
		});
		this.addToolbarButton(projectActions, 'circle-plus', 'actions.newProject', () => {
			this.openCreateProjectFromDashboard();
		});
		const hasHealthIssues = dashboardHasHealthIssues(model);
		const healthButton = this.addToolbarButton(
			projectActions,
			'shield-check',
			'actions.repair',
			() => {
				void this.runAndRefresh(async () => {
					const report = await this.host.checkCurrentProject();
					this.showRepairReport(report);
				});
			},
		);
		healthButton.addClass(
			hasHealthIssues ? 'has-health-issues' : 'is-health-healthy',
		);
		const healthStatus = this.t(
			hasHealthIssues
				? 'projectHealth.needsAttention'
				: 'messages.healthCheckPassed',
		);
		setTooltip(healthButton, `${this.t('actions.repair')}: ${healthStatus}`);
	}

	private openCreateProjectFromDashboard(): void {
		void this.openCreateProject(
			this.t,
			this.projectLocale ?? this.host.getDefaultProjectLocale(),
		);
	}

	private async openCreateProject(
		t: Translate,
		locale: ProjectLanguage,
	): Promise<void> {
		try {
			const [existing, sources] = await Promise.all([
				this.host.listProjects(),
				this.host.importSources(null),
			]);
			new CreateProjectModal(
				this.app,
				t,
				locale,
				existing.map((project) => project.title),
				seriesNames(existing),
				sources,
				async (request) => {
					const project = await this.host.createProject(request);
					await this.host.selectProject(project.path);
					await this.refresh();
					// The import dialog opens on the new project's dashboard,
					// so a change of mind there leaves the project as made.
					if (request.startFrom !== null) {
						await this.host.openImportDialog(project.path, request.startFrom);
					}
				},
			).open();
		} catch (error) {
			new Notice(
				error instanceof Error ? error.message : this.t('errors.unknown'),
			);
		}
	}

	private bindProject(project: CreatedProject): void {
		this.projectPath = project.path;
		this.projectTitle = project.title;
		this.projectLocale = project.locale;
		this.selectedStep = 1;
		this.updateViewTitle();
	}

	private activateProjectContext(): void {
		if (this.projectPath === null || this.projectLocale === null) return;
		this.host.activateProject(
			this.projectPath,
			this.projectLocale,
			this.selectedStep,
		);
	}

	/**
	 * Opens the form for a new note of a kind, from outside the dashboard. The
	 * kind's own pane comes forward first, so the note lands in a table the
	 * author is already looking at, and the form is the pane's own: everything
	 * it offers, categories and records included, is built from this render.
	 * Characters and scenes keep their own panes and their own forms, which is
	 * where those two have always been written.
	 */
	async startEntityCreation(
		kind: EntityKindId,
		/**
		 * Whether to bring the pane that keeps this kind to the front first.
		 *
		 * What the rail's own buttons want: the note about to be made belongs
		 * there, and the form closes onto the list it joined. A command fired
		 * from somewhere else passes false -- it was asked to make a character,
		 * not to be taken to step seven, and moving the page under an author who
		 * was reading something else is not what they asked for.
		 */
		show = true,
	): Promise<void> {
		// A dashboard revealed a moment ago has not drawn yet, and the model is
		// what the form is built from. Drawn here rather than given up on: a
		// command that reveals this view and asks in the same breath used to
		// open nothing at all, silently, while the same request made after a
		// pause worked perfectly.
		if (this.lastRender?.model == null) await this.refresh();
		if (this.lastRender?.model == null) return;
		if (show) {
			this.selectedPane =
				kind === 'character'
					? { kind: 'step', step: 7 }
					: kind === 'scene'
						? { kind: 'step', step: 8 }
						: { kind: 'worldbuilding', wbKind: kind };
			if (this.selectedPane.kind === 'step') {
				this.selectedStep = this.selectedPane.step;
			}
			this.stepChosen = true;
			await this.refresh();
		}
		const model = this.lastRender.model;
		if (model === null) return;
		if (kind === 'character') this.openCreateCharacter(model);
		else if (kind === 'scene') void this.openCreateScene(model);
		else this.openCreateEntity(model, kind);
	}

	/** Opens the new-kind dialog, the same one the rail's invitation opens. */
	startKindCreation(): void {
		const model = this.lastRender?.model ?? null;
		if (model === null) return;
		this.openCreateKind(model);
	}

	/**
	 * Brings the statistics pane forward on one of its tabs, for a command
	 * that finishes inside the pane: the modification history's own way in.
	 */
	async showStatisticsTab(tab: StatisticsTab): Promise<void> {
		this.selectedPane = { kind: 'statistics' };
		this.statisticsTab = tab;
		this.stepChosen = true;
		this.app.workspace.requestSaveLayout();
		await this.refresh();
	}

	async activateFromWorkspace(): Promise<void> {
		await this.refreshFromWorkspace();
		this.activateProjectContext();
	}

	async refreshFromWorkspace(): Promise<void> {
		if (this.loadFailed || !this.rendered || this.renderedProjectPath !== this.projectPath) {
			await this.refresh();
		}
	}

	/** A failed first read can recover when its tab becomes active again. */
	async retryFailedLoadFromWorkspace(): Promise<void> {
		if (this.loadFailed) await this.refresh();
	}

	/**
	 * One row of the rail, whichever group it stands in: a mark where a step
	 * keeps its number, what the pane is called, and the circle at the end
	 * carrying either how many notes are in there or how far along a step is.
	 * A row with something to report wears the warning in place of its circle,
	 * because that one of them needs looking at matters more than how many.
	 */
	/**
	 * The rail's stand-in on a phone: a bar over the panel naming the pane on
	 * show, which opens a sheet of every rail row and the project switcher,
	 * with the footer's two buttons beside it as they stand beside the
	 * switcher on the desktop. Drawn with every dashboard and shown by the
	 * stylesheet only where the rail is away, so a tablet split to a phone's
	 * width needs no redraw.
	 */
	private renderRailMenu(root: HTMLElement, model: ProjectDashboardModel): void {
		const row = root.createDiv({ cls: 'snowflake-method-rail-menu-row' });
		const button = row.createEl('button', {
			cls: 'snowflake-method-rail-menu',
			attr: { type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false' },
		});
		button.createSpan({
			cls: 'snowflake-method-rail-menu-mark',
			attr: { 'aria-hidden': 'true' },
		});
		button.createSpan({ cls: 'snowflake-method-rail-menu-label' });
		const chevron = button.createSpan({
			cls: 'snowflake-method-rail-menu-chevron',
			attr: { 'aria-hidden': 'true' },
		});
		setIcon(chevron, 'chevrons-up-down');
		button.addEventListener('click', () => {
			this.openRailMenu(button);
		});
		this.railMenuButton = button;
		this.renderProjectActions(row, model);
	}

	/** Names the pane on show on the rail's stand-in, from the rows the rail drew. */
	private paintRailMenu(model: ProjectDashboardModel): void {
		const button = this.railMenuButton;
		if (button === null) return;
		const active = this.railRows.find(
			(entry): entry is RailRowSpec => entry !== 'divider' && entry.active,
		);
		const mark = button.querySelector<HTMLElement>('.snowflake-method-rail-menu-mark');
		const label = button.querySelector<HTMLElement>('.snowflake-method-rail-menu-label');
		if (mark === null || label === null) return;
		mark.empty();
		if (active === undefined) {
			setIcon(mark, 'book');
		} else if ('icon' in active.leading) {
			setIcon(mark, active.leading.icon);
		} else {
			mark.setText(active.leading.text);
		}
		const name = active?.label ?? model.title;
		label.setText(name);
		button.setAttribute('aria-label', `${this.t('dashboard.navigate')}: ${name}`);
	}

	/** The sheet the rail's stand-in opens: the rail's rows, then the project switcher's. */
	private openRailMenu(button: HTMLButtonElement): void {
		const menu = new Menu();
		// A rule between two groups, never two rules together or one before the
		// first row: a group with no rows on this project leaves no gap.
		let rows = 0;
		let rule = false;
		const phone = isPhoneBody(this.contentEl.doc);
		for (const entry of this.railRows) {
			if (entry === 'divider') {
				rule = rows > 0;
				continue;
			}
			if (phone && entry.notOnPhone === true) continue;
			if (rule) menu.addSeparator();
			rule = false;
			rows += 1;
			menu.addItem((item) => {
				item
					.setTitle(railMenuTitle(entry))
					.setIcon(railMenuIcon(entry))
					.setChecked(entry.active)
					.setDisabled(entry.disabled === true)
					.onClick(() => {
						entry.onClick();
					});
			});
		}
		const fill = this.fillProjectMenu;
		if (fill !== null) {
			menu.addSeparator();
			fill(menu);
		}
		button.setAttribute('aria-expanded', 'true');
		menu.onHide(() => {
			button.setAttribute('aria-expanded', 'false');
		});
		const box = button.getBoundingClientRect();
		menu.showAtPosition({ x: box.left, y: box.bottom });
	}

	private renderRailRow(list: HTMLElement, row: RailRowSpec): HTMLButtonElement {
		this.railRows.push(row);
		const item = list.createEl('li', { cls: 'snowflake-method-step-item' });
		const button = item.createEl('button', {
			cls: `snowflake-method-step-button${row.active ? ' is-active' : ''}${
				row.damaged ? ' has-managed-section-issue' : ''
			}${row.kind === 'link' ? ' snowflake-method-step-link' : ''}`,
			attr: {
				type: 'button',
				'aria-label': row.label,
				...(row.damaged ? { 'aria-invalid': 'true' } : {}),
				...(row.active ? { 'aria-current': row.current } : {}),
			},
		});
		if ('icon' in row.leading) {
			const iconEl = button.createSpan({
				cls: 'snowflake-method-step-number snowflake-method-worldbuilding-icon',
				attr: { 'aria-hidden': 'true' },
			});
			setIcon(iconEl, row.leading.icon);
		} else {
			button.createSpan({
				cls: 'snowflake-method-step-number',
				text: row.leading.text,
			});
		}
		button.createSpan({
			cls: 'snowflake-method-step-label',
			text: row.label,
		});
		if (row.indicator !== undefined || row.damaged) {
			const spec = row.indicator;
			const counted = spec !== undefined && 'count' in spec;
			const indicator = button.createSpan({
				cls: `snowflake-method-step-indicator${
					counted ? ' snowflake-method-worldbuilding-count' : ''
				}`,
				attr: {
					'aria-label': row.damaged
						? this.t('projectStructure.damagedTitle')
						: spec !== undefined && 'count' in spec
							? String(spec.count)
							: spec !== undefined && 'status' in spec
								? this.t(`status.${spec.status}`)
								: '',
				},
			});
			if (spec !== undefined && 'status' in spec) {
				indicator.dataset.status = spec.status;
			}
			if (row.damaged) {
				indicator.addClass('has-managed-section-issue');
				setIcon(indicator, 'triangle-alert');
			} else if (spec !== undefined && 'count' in spec) {
				paintCount(indicator, spec.count);
			} else if (spec !== undefined && 'status' in spec) {
				indicator.setText(this.statusGlyph(spec.status));
			} else if (spec !== undefined) {
				indicator.addClass('snowflake-method-step-link-mark');
				indicator.setAttribute('aria-hidden', 'true');
				setIcon(indicator, spec.icon);
			}
		}
		button.addEventListener('click', row.onClick);
		return button;
	}

	private renderStepsGroup(
		nav: HTMLElement,
		model: ProjectDashboardModel,
	): void {
		const stepsGroup = this.createRailGroup(
			nav,
			'steps',
			this.t('dashboard.steps'),
		);
		const list = stepsGroup.createEl('ol', { cls: 'snowflake-method-step-list' });
		for (const step of model.steps) {
			this.renderRailRow(list, {
				leading: { text: this.t(`steps.number.${step.id}`) },
				label: step.title,
				active:
					this.selectedPane.kind === 'step' &&
					step.id === this.selectedPane.step,
				current: 'step',
				damaged: this.getStepHealthIssues(model, step.id).some(
					(issue) => issue.blocking,
				),
				indicator: { status: step.status },
				onClick: () => {
					this.selectedStep = step.id;
					this.selectedPane = { kind: 'step', step: step.id };
					this.stepChosen = true;
					this.showPane(() => this.host.selectStep(step.id));
				},
			});
		}
	}

	/**
	 * One collapsible group of the rail. The fold is presentation state the
	 * author sets, so it rides the view state rather than the DOM.
	 */

	private createRailGroup(
		nav: HTMLElement,
		key: keyof DashboardRailCollapse,
		title: string,
	): HTMLElement {
		const group = nav.createDiv({ cls: 'snowflake-method-rail-group' });
		if (this.railRows.length > 0) this.railRows.push('divider');
		const header = group.createEl('button', {
			cls: 'snowflake-method-step-nav-header snowflake-method-rail-group-header',
			attr: {
				type: 'button',
				'aria-expanded': this.railCollapsed[key] ? 'false' : 'true',
			},
		});
		// Align the chevron with the row icons and the heading with their names.
		header.createSpan({
			cls: 'snowflake-method-disclosure-icon snowflake-method-rail-group-chevron',
			attr: { 'aria-hidden': 'true' },
		});
		header.createSpan({ text: title });
		const body = group.createDiv({ cls: 'snowflake-method-rail-group-body' });
		if (this.railCollapsed[key]) body.addClass('is-collapsed');
		header.addEventListener('click', () => {
			this.railCollapsed = {
				...this.railCollapsed,
				[key]: !this.railCollapsed[key],
			};
			body.toggleClass('is-collapsed', this.railCollapsed[key]);
			header.setAttribute(
				'aria-expanded',
				this.railCollapsed[key] ? 'false' : 'true',
			);
			this.app.workspace.requestSaveLayout();
		});
		return body;
	}

	/**
	 * The creation tools: what serves the writing without being part of the
	 * book. One row today -- the writing statistics -- and the group is where
	 * its siblings will land.
	 */
	private renderCreationToolsGroup(nav: HTMLElement): void {
		const body = this.createRailGroup(
			nav,
			'creationTools',
			this.t('dashboard.creationTools'),
		);
		const list = body.createEl('ol', { cls: 'snowflake-method-step-list' });
		this.renderRailRow(list, {
			leading: { icon: 'chart-line' },
			label: this.t('dashboard.statistics'),
			active: this.selectedPane.kind === 'statistics',
			current: 'true',
			damaged: false,
			onClick: () => {
				this.selectedPane = { kind: 'statistics' };
				this.stepChosen = true;
				this.showPane();
			},
		});
		this.renderRailRow(list, {
			leading: { icon: 'list-todo' },
			label: this.t('dashboard.tasks'),
			active: this.selectedPane.kind === 'tasks',
			current: 'true',
			damaged: false,
			onClick: () => {
				this.selectedPane = { kind: 'tasks' };
				this.stepChosen = true;
				this.showPane();
			},
		});
		// Not a pane of this view but a view of its own, so the row reads as
		// a link and its mark says the row leads away.
		const workspace = this.renderRailRow(list, {
			kind: 'link',
			leading: { icon: 'orbit' },
			label: this.t('dashboard.visualizationWorkspace'),
			active: false,
			current: 'true',
			damaged: false,
			indicator: { icon: 'square-arrow-out-up-right' },
			notOnPhone: true,
			onClick: () => {
				void this.host.openStoryStructure(undefined, { projectPath: this.projectPath })
					.catch((error: unknown) => new Notice(error instanceof Error ? error.message : this.t('errors.unknown')));
			},
		});
		workspace.addClass('snowflake-method-workspace-entry');
		const label = workspace.querySelector<HTMLElement>('.snowflake-method-step-label');
		if (label === null) return;
		label.addClass('snowflake-method-workspace-label');
		label.empty();
		const lettering = label.createSpan({ cls: 'snowflake-method-workspace-lettering' });
		lettering.createSpan({
			cls: 'snowflake-method-workspace-text',
			text: this.t('dashboard.visualizationWorkspace'),
		});
		const sparkles = lettering.createSpan({
			cls: 'snowflake-method-workspace-sparkles',
			attr: { 'aria-hidden': 'true' },
		});
		for (let index = 0; index < 8; index++) {
			const sparkle = sparkles.createSpan({ cls: 'snowflake-method-workspace-sparkle' });
			const scatter = (): void => {
				const size = 0.42 + Math.random() * 0.26;
				const gap = Math.random() * 0.08;
				sparkle.setCssProps({
					'--snowflake-method-sparkle-x': `${Math.random() * 92}%`,
					'--snowflake-method-sparkle-y': Math.random() < 0.5
						? `${-(size + gap)}rem`
						: `calc(100% + ${gap}rem)`,
					'--snowflake-method-sparkle-size': `${size}rem`,
					'--snowflake-method-sparkle-angle': `${Math.random() * 60 - 30}deg`,
					'--snowflake-method-sparkle-drift': `${Math.random() * 2 - 1}px`,
				});
			};
			const duration = 2.8 + Math.random() * 2.9;
			sparkle.setCssProps({
				'--snowflake-method-sparkle-duration': `${duration}s`,
				'--snowflake-method-sparkle-delay': `${-Math.random() * duration}s`,
			});
			scatter();
			// The cycle ends fully faded out. Move before the next twinkle;
			// changing its duration here would jump the animation's current phase.
			sparkle.addEventListener('animationiteration', (event) => {
				if (event.target === sparkle && event.animationName === 'snowflake-method-workspace-sparkle') {
					scatter();
				}
			});
			setIcon(sparkle, 'sparkle');
		}
	}

	/**
	 * A characters or scenes row for the worldbuilding group while freeform
	 * mode has the steps away: a kind-shaped face over the step pane it still
	 * selects, warning exactly when the hidden step row would have.
	 */
	private renderFreeformEntityRow(
		list: HTMLElement,
		model: ProjectDashboardModel,
		step: 7 | 8,
	): void {
		this.renderRailRow(list, {
			leading: { icon: kindIcon(model, step === 7 ? 'character' : 'scene') },
			label: this.t(step === 7 ? 'freeform.character' : 'freeform.scene'),
			active:
				this.selectedPane.kind === 'step' && this.selectedPane.step === step,
			current: 'step',
			damaged: this.getStepHealthIssues(model, step).some(
				(issue) => issue.blocking,
			),
			indicator: {
				count: step === 7 ? model.characters.length : model.scenes.length,
			},
			onClick: () => {
				this.selectedStep = step;
				this.selectedPane = { kind: 'step', step };
				this.stepChosen = true;
				this.showPane(() => this.host.selectStep(step));
			},
		});
	}

	private renderWorldbuildingGroup(
		nav: HTMLElement,
		model: ProjectDashboardModel,
	): void {
		const body = this.createRailGroup(
			nav,
			'worldbuilding',
			this.t('dashboard.worldbuilding'),
		);
		const list = body.createEl('ol', {
			cls: 'snowflake-method-step-list snowflake-method-worldbuilding-list',
		});
		// With the steps out of sight, characters and scenes stand where an
		// author reaches for them first: ahead of the kinds they write about.
		if (this.freeformMode) {
			this.renderFreeformEntityRow(list, model, 7);
			this.renderFreeformEntityRow(list, model, 8);
		}
		for (const descriptor of model.worldbuildingKinds) {
			const kind = descriptor.id;
			const entities = kindEntities(model, kind);
			this.renderRailRow(list, {
				leading: { icon: kindIcon(model, kind) },
				label: this.kindDisplayName(kind),
				active:
					this.selectedPane.kind === 'worldbuilding' &&
					this.selectedPane.wbKind === kind,
				current: 'true',
				// Whatever the project reports about one of these notes, the same
				// way a step carries what is reported about its own: the count
				// steps aside for the warning, because how many there are matters
				// less than that one of them needs looking at.
				damaged: entities.some(
					(entity) =>
						entity.healthIssues.some((issue) => issue.blocking) ||
						this.memberWarnings(model, entity.path).length > 0,
				),
				indicator: { count: entities.length },
				onClick: () => {
					this.selectedPane = { kind: 'worldbuilding', wbKind: kind };
					this.stepChosen = true;
					this.showPane(() => this.host.selectWorldbuildingKind(kind));
				},
			});
		}
		// The invitation to add a kind, standing with the kinds it would join
		// and above the line the vocabularies sit behind: quiet like every
		// other add-row, because it is an offer rather than a thing.
		const hintItem = list.createEl('li', {
			cls: 'snowflake-method-step-item',
		});
		const hint = hintItem.createEl('button', {
			cls: 'snowflake-method-step-button snowflake-method-add-kind',
			attr: { type: 'button', 'aria-label': this.t('worldbuilding.kind.add') },
		});
		// Disabled only while all thirty-two slots are in use at once: a
		// deleted kind frees its slot, and the invitation comes back with it.
		hint.disabled =
			model.readOnly || nextCustomKindPrefix(model.worldbuildingKinds) === null;
		const hintIcon = hint.createSpan({
			cls: 'snowflake-method-step-number snowflake-method-worldbuilding-icon',
			attr: { 'aria-hidden': 'true' },
		});
		setIcon(hintIcon, 'plus');
		hint.createSpan({
			cls: 'snowflake-method-step-label',
			text: this.t('worldbuilding.kind.add'),
		});
		hint.addEventListener('click', () => {
			this.openCreateKind(model);
		});
		// The rail's menu twin carries the offer too: on a phone that menu is
		// the whole rail, and it had no door to a kind of the project's own.
		this.railRows.push({
			leading: { icon: 'plus' },
			label: this.t('worldbuilding.kind.add'),
			active: false,
			current: 'true',
			damaged: false,
			disabled: hint.disabled,
			onClick: () => {
				this.openCreateKind(model);
			},
		});
		// The vocabularies live with the kinds they classify: three more
		// entries in the same list, each the whole of one vocabulary across
		// every kind — but they are words rather than notes, so a line parts
		// them from the kinds above.
		list.createEl('li', {
			cls: 'snowflake-method-rail-divider',
			attr: { role: 'presentation' },
		});
		this.railRows.push('divider');
		for (const definitionId of DEFINITION_FILE_IDS) {
			const trees = entityKindIds(model.worldbuildingKinds).map((kind) =>
				forestTree(model.definitions[definitionId], kind),
			);
			this.renderRailRow(list, {
				leading: { icon: DEFINITION_ICONS[definitionId] },
				label: this.t(`dashboard.definition.${definitionId}`),
				active:
					this.selectedPane.kind === 'definition' &&
					this.selectedPane.definitionId === definitionId,
				current: 'true',
				// Held to the standard the kinds above set: whatever the project
				// reports about the vocabulary — an entry without its note, a path
				// members name that no folder spells — takes the count's place.
				damaged: trees.some((tree) =>
					tree.nodes.some((node) => node.missing || node.missingSelf),
				),
				indicator: {
					count: trees.reduce(
						(total, tree) =>
							total + tree.nodes.filter((node) => !node.missing).length,
						0,
					),
				},
				onClick: () => {
					this.selectedPane = { kind: 'definition', definitionId };
					this.stepChosen = true;
					this.showPane();
				},
			});
		}
		this.renderCustomFieldsRailEntry(list, model);
	}

	/** The rail entry under Relationship that opens the template tables. */
	private renderCustomFieldsRailEntry(
		list: HTMLElement,
		model: ProjectDashboardModel,
	): void {
		this.renderRailRow(list, {
			leading: { icon: 'layout-template' },
			label: this.t('dashboard.customFields'),
			active: this.selectedPane.kind === 'custom-fields',
			current: 'true',
			// Templates are shapes rather than notes: nothing here can be
			// damaged the way an entry with a missing folder can.
			damaged: false,
			indicator: {
				count: entityKindIds(model.worldbuildingKinds).reduce(
					(total, kind) =>
						total + (model.customFieldTemplates[kind]?.length ?? 0),
					0,
				),
			},
			onClick: () => {
				this.selectedPane = { kind: 'custom-fields' };
				this.stepChosen = true;
				this.showPane();
			},
		});
	}

	/**
	 * The panel one worldbuilding kind fills: the same shape as a member step,
	 * with the records living behind the entity form rather than in prose.
	 */
	private renderWorldbuildingPane(
		layout: HTMLElement,
		model: ProjectDashboardModel,
		kind: WorldbuildingKindId,
	): void {
		const main = layout.createEl('main', { cls: 'snowflake-method-main' });
		this.renderedPaneKey = dashboardPaneKey({ kind: 'worldbuilding', wbKind: kind });
		const panel = main.createDiv({ cls: 'snowflake-method-panel' });
		const descriptor = model.worldbuildingKinds.find(
			(candidate) => candidate.id === kind,
		);
		// The same header a step panel carries, so a kind's title sits where a
		// step's does and reads at the same size.
		const header = panel.createDiv({ cls: 'snowflake-method-panel-header' });
		const title = header.createDiv({ cls: 'snowflake-method-panel-title' });
		title.createEl('h2', { text: this.kindDisplayName(kind) });
		// An authored kind answers for its own name, looks, and existence: its
		// doors hang where a step keeps its status, at the header's right.
		if (descriptor?.custom === true) {
			const options = header.createEl('button', {
				cls: 'clickable-icon snowflake-method-kind-options',
				attr: {
					type: 'button',
					'aria-haspopup': 'menu',
					'aria-label': this.t('worldbuilding.kind.options', { name: kind }),
				},
			});
			setIcon(options, 'ellipsis');
			options.addEventListener('click', (event) => {
				const menu = new Menu();
				menu.addItem((menuItem) =>
					menuItem
						.setTitle(this.t('actions.edit'))
						.setIcon('pencil')
						.setDisabled(model.readOnly)
						.onClick(() => {
							this.openRenameKind(model, descriptor);
						}),
				);
				menu.addItem((menuItem) =>
					menuItem
						.setTitle(this.t('actions.delete'))
						.setIcon('trash-2')
						.setDisabled(model.readOnly)
						.onClick(() => {
							void this.confirmKindDeletion(model, kind);
						}),
				);
				menu.showAtMouseEvent(event);
			});
		}
		// Built-ins carry their own sentences; an authored kind says only what
		// its author wrote, and nothing stands where nothing was written.
		const paneDescription = isWorldbuildingKind(kind)
			? this.t(`worldbuilding.kind.${kind}.description`)
			: (descriptor?.description ?? '');
		if (paneDescription.length > 0) {
			panel.createEl('p', {
				cls: 'snowflake-method-step-description',
				text: paneDescription,
			});
		}
		const paths = new Set(kindEntities(model, kind).map((entity) => entity.path));
		const blockingIssues = [
			...kindEntities(model, kind).flatMap((entity) => entity.healthIssues),
			...model.structureIssues.filter((issue) => paths.has(issue.path)),
		].filter((issue) => issue.blocking);
		if (blockingIssues.length > 0) {
			this.renderManagedSectionIssues(panel, blockingIssues);
		}

		const actions = panel.createDiv({
			cls: 'snowflake-method-actions snowflake-method-list-actions',
		});
		this.renderOpenBase(actions, kind, model);
		const add = actions.createEl('button', {
			cls: 'mod-cta',
			text: this.kindText('worldbuilding.add', kind),
			attr: { type: 'button' },
		});
		add.disabled = model.readOnly;
		add.addEventListener('click', () => {
			this.openCreateEntity(model, kind);
		});

		if (kindEntities(model, kind).length === 0) {
			const empty = panel.createEl('p', {
				cls: 'snowflake-method-character-empty',
			});
			const icon = empty.createSpan({
				cls: 'snowflake-method-character-empty-icon',
				attr: { 'aria-hidden': 'true' },
			});
			setIcon(icon, 'triangle-alert');
			empty.createSpan({ text: this.kindText('worldbuilding.empty', kind) });
			return;
		}

		// The same frame the character and scene tables stand in, so a project
		// reads the same whichever of its lists is on show.
		panel.addClass('snowflake-method-member-panel');
		const toolbar = panel.createDiv({ cls: 'snowflake-method-table-toolbar' });
		const search = new SearchComponent(toolbar);
		search.setPlaceholder(this.kindText('worldbuilding.search', kind));
		search.setValue(this.entityQueries.get(kind) ?? '');
		void this.loadEntityCategories(model, kind);
		const count = toolbar.createSpan({ cls: 'snowflake-method-table-count' });
		const filterSlot = toolbar.createDiv({
			cls: 'snowflake-method-table-filter',
		});
		const filterButton = filterSlot.createEl('button', {
			cls: 'clickable-icon snowflake-method-filter-button',
			attr: {
				type: 'button',
				'aria-haspopup': 'dialog',
				'aria-expanded': 'false',
				'aria-label': this.t('table.filter'),
			},
		});
		setIcon(filterButton, 'funnel');
		setTooltip(filterButton, this.t('table.filter'));

		const { bodyWrap, body, fitActions } = this.buildTableFrame(
			panel,
			'snowflake-method-entity-table',
			[
				this.t('table.order'),
				this.t('table.name'),
				this.t('table.category'),
				this.t('table.description'),
			],
		);
		const reorderReadOnly =
			model.readOnly ||
			kindEntities(model, kind).some((entity) => entity.readOnly);

		let entries: { entity: WorldbuildingEntityViewModel; index: number }[] = [];
		const virtual = new VirtualTable({
			scroller: scrollerOf(bodyWrap),
			frame: bodyWrap,
			body,
			columns: this.tableColumnClasses().length,
			estimatedRowHeight: this.entityRowHeight,
			overscan: 8,
			rowKey: (offset) => entries[offset]?.entity.id ?? `?${String(offset)}`,
			heights: this.entityHeights,
			renderRow: (rows, offset) => {
				const entry = entries[offset];
				if (entry === undefined) return;
				this.renderEntityRow(
					rows,
					model,
					kind,
					entry.entity,
					entry.index,
					reorderReadOnly,
					reorderReadOnly || this.entityListFiltered(kind),
				);
				fitActions();
			},
			renderTail: (rows) => {
				this.renderAddRow(
					rows,
					this.tableColumnClasses().length,
					this.kindText('worldbuilding.addMore', kind),
					model.readOnly,
					() => {
						this.openCreateEntity(model, kind);
					},
				);
			},
			onScroll: (top) => {
				this.entityScroll.set(kind, top);
			},
			onMeasure: (height) => {
				this.entityRowHeight = height;
			},
		});
		this.entityTable = virtual;
		const feed = (resetScroll: boolean): void => {
			if (resetScroll) {
				this.entityScroll.set(kind, virtual.toHead());
			}
			entries = this.entityEntries(model, kind);
			count.setText(
				this.entityListFiltered(kind)
					? this.t('table.filteredCount', {
							shown: entries.length,
							total: kindEntities(model, kind).length,
						})
					: '',
			);
			virtual.setTotal(entries.length);
		};
		search.onChange((value) => {
			this.entityQueries.set(kind, value);
			feed(true);
		});
		const markFilterButton = (): void => {
			filterButton.toggleClass('is-active', this.entityFiltered(kind));
		};
		markFilterButton();
		filterButton.addEventListener('click', () => {
			if (this.filterPanel.isOpen()) {
				this.filterPanel.close();
				return;
			}
			this.filterPanel.open(
				filterButton,
				this.entityFilterRows(model, kind),
				() => {
					markFilterButton();
					feed(true);
				},
			);
		});
		feed(false);
		virtual.restore(this.entityScroll.get(kind) ?? 0);
		virtual.refresh();
	}

	/** The rows one kind's table shows, each with its place in the list. */
	private entityEntries(
		model: ProjectDashboardModel,
		kind: WorldbuildingKindId,
	): { entity: WorldbuildingEntityViewModel; index: number }[] {
		const query = this.entityQueries.get(kind) ?? '';
		const category = this.entityCategoryFilters.get(kind) ?? '';
		const status = this.entityStatusFilters.get(kind) ?? 'all';
		return kindEntities(model, kind)
			.map((entity, index) => ({ entity, index }))
			.filter(
				({ entity }) =>
					(category === '' ||
						entity.categoryPaths.some((path) =>
							categoryWithin(path, category),
						)) &&
					(status === 'all' || entity.progressStatus === status) &&
					memberMatches(
						[
							entity.name,
							...entity.aliases,
							...entity.categoryPaths,
							...(entity.progressStatus === null
								? []
								: [this.t(`status.${entity.progressStatus}`)]),
							entity.description,
						],
						query,
					),
			);
	}

	private entityFiltered(kind: WorldbuildingKindId): boolean {
		return (
			(this.entityCategoryFilters.get(kind) ?? '') !== '' ||
			(this.entityStatusFilters.get(kind) ?? 'all') !== 'all'
		);
	}

	private entityListFiltered(kind: WorldbuildingKindId): boolean {
		return (
			(this.entityQueries.get(kind) ?? '').trim().length > 0 ||
			this.entityFiltered(kind)
		);
	}

	private entityFilterRows(
		model: ProjectDashboardModel,
		kind: WorldbuildingKindId,
	): MemberFilterRow[] {
		return [
			progressFilterRow(
				this.t,
				this.entityStatusFilters.get(kind) ?? 'all',
				(next) => {
					this.entityStatusFilters.set(kind, next);
				},
			),
			categoryFilterRow(
				this.t,
				this.entityCategories.get(kind)?.projectId === model.projectId
					? (this.entityCategories.get(kind)?.paths ?? [])
					: [],
				this.entityCategoryFilters.get(kind) ?? '',
				(next) => {
					this.entityCategoryFilters.set(kind, next);
				},
			),
		];
	}

	private async loadEntityCategories(
		model: ProjectDashboardModel,
		kind: WorldbuildingKindId,
	): Promise<void> {
		let paths: string[] = [];
		try {
			paths = await this.host.listDefinitionPaths(kind, 'category', model.path);
		} catch {
			paths = [];
		}
		this.entityCategories.set(kind, { projectId: model.projectId, paths });
	}

	private renderEntityRow(
		body: HTMLElement,
		model: ProjectDashboardModel,
		kind: WorldbuildingKindId,
		entity: WorldbuildingEntityViewModel,
		index: number,
		reorderReadOnly: boolean,
		dragLocked: boolean,
	): void {
		const damaged = entity.healthIssues.some((issue) => issue.blocking);
		const row = body.createEl('tr', {
			attr: { draggable: dragLocked ? 'false' : 'true' },
		});
		row.dataset.entityId = entity.id;
		row.toggleClass('has-managed-section-issue', damaged);
		row.createEl('td', {
			text: String(index + 1),
			attr: { 'data-label': this.t('table.order') },
		});
		const nameCell = row.createEl('td', {
			cls: 'snowflake-method-table-primary',
			attr: { 'data-label': this.t('table.name') },
		});
		this.renderMemberNameCell(nameCell, {
			name: entity.name,
			damaged,
			warnings: this.memberWarnings(model, entity.path),
			aliases: entity.aliases,
			// What a time note is and what it spans, a fact to a line: its own,
			// which the other kinds have none of and the columns no room for.
			details:
				kind === 'time'
					? ([
							{
								text:
									entity.timeKind === null
										? ''
										: this.t(`form.timeKind.${entity.timeKind}`),
								missing: false,
							},
							{
								text: termName(entity.timeStart),
								missing: entity.timeStartMissing,
							},
							{ text: termName(entity.timeEnd), missing: entity.timeEndMissing },
						].filter((fact) => fact.text.length > 0) satisfies MemberFact[])
					: undefined,
			progressStatus: entity.progressStatus,
		});
		const categoryCell = row.createEl('td', {
			cls: 'snowflake-method-member-categories',
			attr: { 'data-label': this.t('table.category') },
		});
		for (const path of entity.categoryPaths) {
			categoryCell.createDiv({
				cls: 'snowflake-method-member-category',
				text: path,
			});
		}
		const textCell = row.createEl('td', {
			text: entity.description,
			attr: { 'data-label': this.t('table.description') },
		});
		const locked = model.readOnly || entity.readOnly || damaged;
		const openEntity = (): void => {
			void this.host.openManagedFile(entity.path, 'entity-fields', [
				'entity-fields',
			]);
		};
		const editEntity = (): void => {
			if (!locked) void this.openEntityEditor(model, entity);
		};
		const entities = kindEntities(model, kind);
		this.renderRowActions(row, textCell, {
			name: entity.name,
			primaryLabel: this.t('actions.edit'),
			primary: editEntity,
			primaryDisabled: locked,
			// The same items a character's and a scene's menu carries.
			items: (menu) => {
				menu.addItem((item) =>
					item
						.setTitle(this.t('actions.edit'))
						.setIcon('pencil')
						.setDisabled(locked)
						.onClick(editEntity),
				);
				menu.addItem((item) =>
					item
						.setTitle(this.t('common.open'))
						.setIcon('file-text')
						.onClick(openEntity),
				);
				addOrderMenuItems(menu, this.orderMenuDeps(), {
					index,
					total: entities.length,
					...(dragLocked ? { up: null, down: null } : listNeighbours(index, entities.length)),
					locked: reorderReadOnly,
					readOnly: model.readOnly,
					insertTitle: this.kindText('worldbuilding.insertAfter', kind),
					options: () =>
						entities
							.map((candidate, at) => ({
								id: candidate.id,
								index: at,
								label: `${String(at + 1)}. ${candidate.name}`,
							}))
							.filter((candidate) => candidate.id !== entity.id),
					move: (toIndex) => this.host.reorderEntity(kind, entity.id, toIndex, model.path),
					reveal: () => {
						this.revealEntity(model, kind, entity.id);
					},
					insert: () => {
						this.insertEntityAfter(model, kind, index);
					},
				});
			},
			remove: () => {
				void this.runAndRefresh(() =>
					this.host.deleteEntity(entity.id, entity.revision, model.path),
				);
			},
			removeDisabled: model.readOnly || entity.readOnly,
		});
		if (!dragLocked) {
			this.makeRowReorderable(
				row,
				ENTITY_DRAG_TYPE,
				entity.id,
				index,
				(candidate) => entities.some((entry) => entry.id === candidate),
				(id, target) => this.host.reorderEntity(kind, id, target, model.path),
			);
		}
	}

	/** Scrolls one kind's table to a row, wherever the filters put it. */
	private revealEntity(
		model: ProjectDashboardModel,
		kind: WorldbuildingKindId,
		id: string,
	): void {
		const at = this.entityEntries(model, kind).findIndex(
			(entry) => entry.entity.id === id,
		);
		if (at === -1) return;
		this.entityTable?.reveal(at);
	}

	/** Creates an entry and walks it back from the end to `index + 1`. */
	private insertEntityAfter(
		model: ProjectDashboardModel,
		kind: WorldbuildingKindId,
		index: number,
	): void {
		void this.memberFormContext(model, kind).then((context) => {
			new EntityFormModal(
				this.app,
				this.t,
				kind,
				kindEntities(model, kind).map((entity) => entity.name),
				context,
				async (request) => {
					const created = await this.host.createEntity(request, model.path);
					await this.host.reorderEntity(kind, created.id, index + 1, model.path);
					await this.refresh();
					this.revealEntity(model, kind, created.id);
				},
			).open();
		});
	}

	/**
	 * The panel one vocabulary fills: the whole of one id across every kind,
	 * each kind a section holding its tree. The trees are small — the depth
	 * cap keeps them readable — so the rows are plain elements rather than a
	 * virtual table, and the fold is session state like a table's search.
	 */
	private renderDefinitionPane(
		layout: HTMLElement,
		model: ProjectDashboardModel,
		id: DefinitionFileChoice,
	): void {
		const main = layout.createEl('main', { cls: 'snowflake-method-main' });
		this.renderedPaneKey = dashboardPaneKey({
			kind: 'definition',
			definitionId: id,
		});
		const panel = main.createDiv({ cls: 'snowflake-method-panel' });
		const header = panel.createDiv({ cls: 'snowflake-method-panel-header' });
		const title = header.createDiv({ cls: 'snowflake-method-panel-title' });
		title.createEl('h2', { text: this.t(`dashboard.definition.${id}`) });
		panel.createEl('p', {
			cls: 'snowflake-method-step-description',
			text: this.t(`dashboard.definition.${id}.description`),
		});
		const forest = model.definitions[id];
		// The project file sits one folder below the root, which is how the
		// report's project-relative names are read back against this pane's
		// trees.
		const projectRoot = model.path.split('/').slice(0, -2).join('/');
		const relativeRoots = entityKindIds(model.worldbuildingKinds).map((kind) => {
			const rootPath = forestTree(forest, kind).rootPath;
			return rootPath.startsWith(`${projectRoot}/`)
				? rootPath.slice(projectRoot.length + 1)
				: rootPath;
		});
		const paneIssues = model.structureIssues.filter((issue) => {
			if (!issue.blocking) return false;
			if (issue.code === 'missing-definition-node') {
				return entityKindIds(model.worldbuildingKinds).some((kind) => {
					const rootPath = forestTree(forest, kind).rootPath;
					return (
						issue.path === rootPath || issue.path.startsWith(`${rootPath}/`)
					);
				});
			}
			if (issue.code === 'unresolved-definition-link') {
				return issue.names.some((name) =>
					relativeRoots.some((root) => name.startsWith(`${root}/`)),
				);
			}
			return false;
		});
		if (paneIssues.length > 0) {
			this.renderManagedSectionIssues(panel, paneIssues);
		}
		panel.addClass('snowflake-method-definition-panel');
		// One search and one way in, on the line every member pane puts them,
		// and above both columns: what is being looked for is a word rather
		// than a word in the character trees, and what is being added is an
		// entry rather than a character's entry — which kind it belongs to is
		// the first thing the dialog asks. Standing above the columns is also
		// what lets the first tree's heading and the inspector start level.
		const toolbar = panel.createDiv({
			cls: 'snowflake-method-table-toolbar snowflake-method-definition-toolbar',
		});
		const search = new SearchComponent(toolbar);
		search.setPlaceholder(this.t('definition.search'));
		search.setValue(this.definitionQueries.get(id) ?? '');
		const add = toolbar.createEl('button', {
			cls: 'mod-cta snowflake-method-definition-add',
			text: this.t(`definition.add.${id}`),
			attr: { type: 'button' },
		});
		add.disabled = model.readOnly;
		add.addEventListener('click', () => {
			void this.addDefinitionEntryToKind(model, id);
		});
		// Browse on one side, inspect on the other: a tree row has room for a
		// name and little else, and what an entry means and who uses it are
		// exactly what the row cannot hold. Narrow panes stack the two, the
		// inspector first, so a chosen entry is not below a long tree.
		const columns = panel.createDiv({
			cls: 'snowflake-method-definition-layout',
		});
		const browser = columns.createDiv({
			cls: 'snowflake-method-definition-browser',
		});
		// The frame around the trees is not one of them: it rides above the
		// rows, one screenful tall and pinned to the top of the column, so it
		// stands closed wherever the reader has scrolled to. Being inside the
		// column it stops where the scrollbar's lane begins, which is what
		// leaves the bar running outside it.
		browser.createDiv({
			cls: 'snowflake-method-definition-frame',
			attr: { 'aria-hidden': 'true' },
		});
		const inspector = columns.createEl('aside', {
			cls: 'snowflake-method-definition-inspector',
		});
		const noMatches = browser.createEl('p', {
			cls: 'snowflake-method-definition-empty is-hidden',
			text: this.t('definition.noMatches'),
		});
		const rows = new Map<string, HTMLElement>();
		// The trees redraw from here, so a step taken in the panel — following
		// the path of the chosen entry back up a branch — can open what was
		// folded over the entry it lands on.
		let repaintTrees = (): void => {};
		const paintInspector = (): void => {
			this.renderDefinitionInspector(inspector, model, context);
		};
		const markSelected = (): void => {
			const chosen = this.definitionSelection.get(id);
			const key =
				chosen === undefined
					? null
					: this.definitionCollapseKey(id, chosen.kind, chosen.taxonomyPath);
			for (const [rowKey, element] of rows) {
				const selected = rowKey === key;
				element.toggleClass('is-selected', selected);
				element.setAttribute('aria-selected', String(selected));
			}
		};
		const context: DefinitionPaneContext = {
			id,
			rows,
			markSelected,
			select: (kind, taxonomyPath) => {
				this.definitionSelection.set(id, { kind, taxonomyPath });
				markSelected();
				paintInspector();
			},
			reveal: (kind, taxonomyPath) => {
				// An entry cannot be shown as chosen while a fold above it hides
				// its row, so every fold along the way is opened first.
				const segments = taxonomyPath.split('/');
				for (let depth = 1; depth <= segments.length; depth += 1) {
					this.definitionCollapse.delete(
						this.definitionCollapseKey(
							id,
							kind,
							segments.slice(0, depth).join('/'),
						),
					);
				}
				this.definitionSectionOpen.add(`${id}/${kind}`);
				this.definitionSelection.set(id, { kind, taxonomyPath });
				repaintTrees();
				markSelected();
				paintInspector();
				rows
					.get(this.definitionCollapseKey(id, kind, taxonomyPath))
					?.scrollIntoView({ block: 'nearest' });
			},
		};
		const painters = entityKindIds(model.worldbuildingKinds).map((kind) =>
			this.renderDefinitionSection(browser, model, context, kind),
		);
		repaintTrees = (): void => {
			for (const paint of painters) paint();
		};
		// What is left of the column once the trees have taken their share: it
		// closes the last one with a line, and holds the room below it. When
		// the trees fill the column there is nothing left of it, and nothing
		// left to draw the line with — which is the moment the frame's own
		// floor is doing that work.
		browser.createDiv({ cls: 'snowflake-method-definition-tail' });
		search.onChange((value) => {
			this.definitionQueries.set(id, value);
			const found = painters.reduce((total, paint) => total + paint(), 0);
			const nothingFound = value.trim().length > 0 && found === 0;
			noMatches.toggleClass('is-hidden', !nothingFound);
			// The tail's parting line answers to this class rather than to a
			// :has selector, which the browser re-checks broadly on any change.
			browser.toggleClass('is-empty', nothingFound);
		});
		paintInspector();
	}

	/**
	 * One kind's tree of one vocabulary, behind a fold of its own: five trees
	 * in one pane is four more than anyone reads at once, so each says how
	 * many entries it holds and opens when it is wanted.
	 *
	 * Everything below the header redraws in place — folding a row, searching,
	 * choosing an entry — because a full refresh would take the search box's
	 * focus away between one keystroke and the next.
	 */
	private renderDefinitionSection(
		browser: HTMLElement,
		model: ProjectDashboardModel,
		context: DefinitionPaneContext,
		kind: EntityKindId,
	): () => number {
		const { id } = context;
		const tree = forestTree(model.definitions[id], kind);
		const sectionKey = `${id}/${kind}`;
		const section = browser.createDiv({
			cls: 'snowflake-method-definition-section',
		});
		const header = section.createDiv({
			cls: 'snowflake-method-definition-section-header',
		});
		const collapsed = (): boolean =>
			!this.definitionSectionOpen.has(sectionKey);
		const toggle = header.createEl('button', {
			cls: 'snowflake-method-definition-section-toggle',
			attr: { type: 'button', 'aria-expanded': String(!collapsed()) },
		});
		toggle.createSpan({
			cls: 'snowflake-method-disclosure-icon snowflake-method-definition-section-chevron',
			attr: { 'aria-hidden': 'true' },
		});
		toggle.createSpan({
			cls: 'snowflake-method-definition-section-title',
			text: this.definitionKindLabel(kind),
			attr: { role: 'heading', 'aria-level': '3' },
		});
		// How many entries this kind keeps, worn the way the rail wears its
		// counts: the same circle, in the same place at the end of the line.
		const standing = tree.nodes.filter((node) => !node.missing).length;
		paintCount(
			toggle.createSpan({
				cls:
					'snowflake-method-step-indicator snowflake-method-worldbuilding-count ' +
					'snowflake-method-definition-count',
				attr: {
					'aria-label': this.t('definition.countLabel', { count: standing }),
				},
			}),
			standing,
		);
		const body = section.createDiv({
			cls: 'snowflake-method-definition-section-body',
		});
		if (tree.nodes.length === 0) {
			// The same sentence an empty member table says, worn the same way:
			// a kind with no vocabulary yet is not a fault, it is a start.
			const empty = body.createEl('p', {
				cls: 'snowflake-method-character-empty',
			});
			const icon = empty.createSpan({
				cls: 'snowflake-method-character-empty-icon',
				attr: { 'aria-hidden': 'true' },
			});
			setIcon(icon, 'triangle-alert');
			empty.createSpan({ text: this.t(`definition.empty.${id}`) });
		}
		const rows =
			tree.nodes.length === 0
				? null
				: body.createDiv({
						cls: 'snowflake-method-definition-tree',
						attr: { role: 'tree' },
					});
		// How many entries the search found here: what tells the pane whether
		// this kind has anything to show, and whether anything was found at all.
		const paint = (): number => {
			const query = this.definitionQueries.get(id) ?? '';
			const searching = query.trim().length > 0;
			// A search reaches into folded branches rather than past them, so
			// while one is on, the fold is set aside — the row's own and the
			// whole section's alike.
			const open = searching || !collapsed();
			body.toggleClass('is-collapsed', !open);
			toggle.setAttribute('aria-expanded', String(open));
			if (rows === null) {
				section.toggleClass('is-hidden', searching);
				return 0;
			}
			rows.empty();
			// A folded tree is not built at all: its rows are made when the
			// fold opens and unmade when it closes, so five kinds at rest
			// cost five headers.
			if (!open) {
				section.removeClass('is-hidden');
				return 0;
			}
			// A match is worth nothing without the branch it hangs from, so the
			// ancestors of every hit come along.
			const shown = new Set<string>();
			let found = 0;
			if (searching) {
				for (const node of tree.nodes) {
					if (
						!memberMatches(
							[node.name, node.taxonomyPath, node.description],
							query,
						)
					) {
						continue;
					}
					found += 1;
					const segments = node.taxonomyPath.split('/');
					for (let depth = 1; depth <= segments.length; depth += 1) {
						shown.add(segments.slice(0, depth).join('/'));
					}
				}
				// A kind with nothing to answer steps aside rather than saying
				// so five times over.
				section.toggleClass('is-hidden', found === 0);
				if (found === 0) return 0;
			} else {
				section.removeClass('is-hidden');
			}
			for (let index = 0; index < tree.nodes.length; index += 1) {
				const node = tree.nodes[index];
				if (node === undefined) continue;
				if (searching) {
					if (!shown.has(node.taxonomyPath)) continue;
				} else if (
					this.definitionAncestorCollapsed(id, kind, node.taxonomyPath)
				) {
					continue;
				}
				const hasChildren = (tree.nodes[index + 1]?.depth ?? 0) > node.depth;
				this.renderDefinitionRow(rows, model, context, kind, node, {
					hasChildren,
					folded:
						!searching &&
						this.definitionCollapse.has(
							this.definitionCollapseKey(id, kind, node.taxonomyPath),
						),
					repaint: () => {
						paint();
					},
				});
			}
			// Where the next entry goes, at the end of the list that will hold
			// it — the same offer the member tables end with, riding with its
			// list the way theirs do.
			const more = rows.createEl('button', {
				cls: 'snowflake-method-definition-add-more',
				text: this.t(`definition.addMore.${id}`),
				attr: { type: 'button' },
			});
			more.disabled = model.readOnly;
			more.addEventListener('click', () => {
				void this.addDefinitionEntry(id, kind, '', model.path);
			});
			context.markSelected();
			return found;
		};
		toggle.addEventListener('click', () => {
			if (!this.definitionSectionOpen.delete(sectionKey)) {
				this.definitionSectionOpen.add(sectionKey);
			}
			paint();
		});
		paint();
		return paint;
	}

	/**
	 * One row of a tree: the fold toggle, the name marked the way a member's
	 * is when the project reports anything about it, how many notes name it,
	 * and everything that can be done to it behind one quiet button at the
	 * end. The row itself chooses the entry the inspector is showing, which
	 * is where its description and the notes using it are read.
	 */
	private renderDefinitionRow(
		rows: HTMLElement,
		model: ProjectDashboardModel,
		context: DefinitionPaneContext,
		kind: EntityKindId,
		node: DefinitionNodeInfo,
		shape: { hasChildren: boolean; folded: boolean; repaint: () => void },
	): void {
		const { id } = context;
		const rowKey = this.definitionCollapseKey(id, kind, node.taxonomyPath);
		const chosen = this.definitionSelection.get(id);
		const selected =
			chosen?.kind === kind && chosen.taxonomyPath === node.taxonomyPath;
		const row = rows.createDiv({
			cls: `snowflake-method-definition-row${node.missing ? ' is-missing' : ''}${
				selected ? ' is-selected' : ''
			}`,
			attr: {
				role: 'treeitem',
				'aria-level': String(node.depth),
				'aria-selected': String(selected),
				...(shape.hasChildren
					? { 'aria-expanded': shape.folded ? 'false' : 'true' }
					: {}),
			},
		});
		context.rows.set(rowKey, row);
		const fold = (): void => {
			if (!shape.hasChildren) return;
			if (!this.definitionCollapse.delete(rowKey)) {
				this.definitionCollapse.add(rowKey);
			}
			shape.repaint();
		};
		// The whole row answers, arrow included: choosing an entry and opening
		// what is under it are one gesture, the way a heading opens its own
		// section. Only the button at the end keeps a click of its own.
		row.addEventListener('click', (event) => {
			const target = event.target;
			if (
				target instanceof Element &&
				target.closest('.snowflake-method-definition-more') !== null
			) {
				return;
			}
			// On a pane too narrow for two columns the inspector stands above
			// the trees and takes the height of the entry it shows, so choosing
			// an entry would drop the row just tapped by the inspector's own
			// growth. The row is held where the finger found it, and followed
			// by its key, since opening or closing its fold makes the tree's
			// rows anew.
			holdInPlace(
				{
					getBoundingClientRect: () =>
						(context.rows.get(rowKey) ?? row).getBoundingClientRect(),
				},
				scrollerOf(row),
				() => {
					context.select(kind, node.taxonomyPath);
					fold();
				},
			);
		});
		// How deep the row sits, which is both its indent and how many guide
		// lines run down its left: one for every branch it hangs from.
		row.style.setProperty(
			'--snowflake-definition-depth',
			String(node.depth - 1),
		);
		if (shape.hasChildren) {
			// Which way it points is all it does: the row opens itself, the way
			// a section heading opens its own section.
			row.createSpan({
				cls: 'snowflake-method-disclosure-icon snowflake-method-definition-toggle',
				attr: { 'aria-hidden': 'true' },
			});
		} else {
			row.createSpan({
				cls: 'snowflake-method-definition-toggle-spacer',
				attr: { 'aria-hidden': 'true' },
			});
		}
		const troubles = [
			...this.memberWarnings(model, node.folderPath),
			...(node.missing ? [this.t('definition.missingEntry')] : []),
		];
		const body = row.createEl('button', {
			cls: 'snowflake-method-definition-row-body',
			attr: { type: 'button' },
		});
		setTooltip(body, [node.taxonomyPath, ...troubles].join('\n'));
		this.renderTableName(body, node.name, troubles);
		const more = row.createEl('button', {
			cls: 'clickable-icon snowflake-method-definition-more',
			attr: {
				type: 'button',
				'aria-haspopup': 'menu',
				'aria-label': this.t('definition.options', { name: node.name }),
			},
		});
		setIcon(more, 'ellipsis');
		more.addEventListener('click', (event) => {
			this.showDefinitionMenu(event, model, id, kind, node, more);
		});
	}

	/**
	 * The template tables: one section per kind, each a small table of the
	 * kind's custom-field templates with edit and delete at hand. Dressed like
	 * the vocabulary pane — header, search, per-kind folds — but a template
	 * list is flat, so a table stands where the tree would.
	 */
	private renderCustomFieldsPane(
		layout: HTMLElement,
		model: ProjectDashboardModel,
	): void {
		const main = layout.createEl('main', { cls: 'snowflake-method-main' });
		this.renderedPaneKey = dashboardPaneKey({ kind: 'custom-fields' });
		const panel = main.createDiv({ cls: 'snowflake-method-panel' });
		// The definition panes' stance: the title, the search and the way in
		// hold still, and the frame below them takes the rest of the window.
		panel.addClass('snowflake-method-template-panel');
		const header = panel.createDiv({ cls: 'snowflake-method-panel-header' });
		const title = header.createDiv({ cls: 'snowflake-method-panel-title' });
		title.createEl('h2', { text: this.t('dashboard.customFields') });
		panel.createEl('p', {
			cls: 'snowflake-method-step-description',
			text: this.t('dashboard.customFields.description'),
		});
		const toolbar = panel.createDiv({
			cls: 'snowflake-method-table-toolbar snowflake-method-definition-toolbar',
		});
		const search = new SearchComponent(toolbar);
		search.setPlaceholder(this.t('customFields.search'));
		search.setValue(this.customFieldsQuery);
		const add = toolbar.createEl('button', {
			cls: 'mod-cta snowflake-method-definition-add',
			text: this.t('customFields.add'),
			attr: { type: 'button' },
		});
		add.disabled = model.readOnly;
		add.addEventListener('click', () => {
			void this.addTemplateToKind(model);
		});
		const sections = panel.createDiv({
			cls: 'snowflake-method-template-sections',
		});
		// The frame holds still; what scrolls is a borderless reach inside
		// it, the member tables' bargain, so the bar rides between the
		// frames rather than over the rows.
		const scroll = sections.createDiv({
			cls: 'snowflake-method-template-scroll',
		});
		const painters = entityKindIds(model.worldbuildingKinds).map((kind) =>
			this.renderCustomFieldsSection(scroll, model, kind),
		);
		const noMatches = scroll.createEl('p', {
			cls: 'snowflake-method-definition-empty is-hidden',
			text: this.t('definition.noMatches'),
		});
		// Whatever the kinds did not need: it closes the last section with
		// the line that parts one from the next, while there is room left to
		// close -- and holds no line over the no-matches sentence.
		const tail = scroll.createDiv({ cls: 'snowflake-method-template-tail' });
		search.onChange((value) => {
			this.customFieldsQuery = value;
			const found = painters.reduce((total, paint) => total + paint(), 0);
			const empty = value.trim().length > 0 && found === 0;
			noMatches.toggleClass('is-hidden', !empty);
			tail.toggleClass('is-hidden', empty);
		});
	}

	/** One kind's templates behind a fold of its own, as a two-column table. */
	private renderCustomFieldsSection(
		container: HTMLElement,
		model: ProjectDashboardModel,
		kind: EntityKindId,
	): () => number {
		const templates = model.customFieldTemplates[kind] ?? [];
		const sectionKey = `custom-fields/${kind}`;
		const section = container.createDiv({
			cls: 'snowflake-method-definition-section',
		});
		const header = section.createDiv({
			cls: 'snowflake-method-definition-section-header',
		});
		const collapsed = (): boolean =>
			!this.definitionSectionOpen.has(sectionKey);
		const toggle = header.createEl('button', {
			cls: 'snowflake-method-definition-section-toggle',
			attr: { type: 'button', 'aria-expanded': String(!collapsed()) },
		});
		toggle.createSpan({
			cls: 'snowflake-method-disclosure-icon snowflake-method-definition-section-chevron',
			attr: { 'aria-hidden': 'true' },
		});
		toggle.createSpan({
			cls: 'snowflake-method-definition-section-title',
			text: this.definitionKindLabel(kind),
			attr: { role: 'heading', 'aria-level': '3' },
		});
		paintCount(
			toggle.createSpan({
				cls:
					'snowflake-method-step-indicator snowflake-method-worldbuilding-count ' +
					'snowflake-method-definition-count',
				attr: {
					'aria-label': this.t('customFields.countLabel', {
						count: templates.length,
					}),
				},
			}),
			templates.length,
		);
		const body = section.createDiv({
			cls: 'snowflake-method-definition-section-body',
		});
		let rows: { template: CustomFieldTemplateInfo; row: HTMLElement }[] = [];
		let filled = false;
		if (templates.length === 0) {
			// The same sentence an empty tree says, worn the same way; the
			// toolbar's Add template is the way in, as it is for the trees.
			const empty = body.createEl('p', {
				cls: 'snowflake-method-character-empty',
			});
			const icon = empty.createSpan({
				cls: 'snowflake-method-character-empty-icon',
				attr: { 'aria-hidden': 'true' },
			});
			setIcon(icon, 'triangle-alert');
			empty.createSpan({ text: this.t('customFields.empty') });
			filled = true;
		}
		// The table is not built until its fold first opens: a closed kind
		// costs its header and count alone.
		const fill = (): void => {
			if (filled) return;
			filled = true;
			rows = this.renderCustomFieldsTable(body, model, kind, templates);
		};
		const paint = (): number => {
			const query = this.customFieldsQuery;
			const searching = query.trim().length > 0;
			const open = searching || !collapsed();
			if (open) fill();
			body.toggleClass('is-collapsed', !open);
			toggle.setAttribute('aria-expanded', String(open));
			let found = 0;
			for (const { template, row } of rows) {
				const matches =
					!searching ||
					memberMatches([template.name, template.description], query);
				row.toggleClass('is-hidden', !matches);
				if (matches) found += 1;
			}
			// While a search is on, a kind with nothing to show steps aside.
			section.toggleClass('is-hidden', searching && found === 0);
			return found;
		};
		toggle.addEventListener('click', () => {
			if (!this.definitionSectionOpen.delete(sectionKey)) {
				this.definitionSectionOpen.add(sectionKey);
			}
			paint();
		});
		paint();
		return paint;
	}

	/** The two-column table one kind's templates stand in, add-row included. */
	private renderCustomFieldsTable(
		body: HTMLElement,
		model: ProjectDashboardModel,
		kind: EntityKindId,
		templates: readonly CustomFieldTemplateInfo[],
	): { template: CustomFieldTemplateInfo; row: HTMLElement }[] {
		const frame = this.buildTableFrame(
			body,
			'snowflake-method-template-table',
			[this.t('table.name'), this.t('table.description')],
			this.templateColumnClasses(),
		);
		const rows = templates.map((template) => {
			const row = frame.body.createEl('tr');
			row.createEl('td', {
				cls: 'snowflake-method-table-primary',
				text: template.name,
				attr: { 'data-label': this.t('table.name') },
			});
			const textCell = row.createEl('td', {
				text: template.description,
				attr: { 'data-label': this.t('table.description') },
			});
			this.renderRowActions(row, textCell, {
				name: template.name,
				primaryLabel: this.t('actions.edit'),
				primary: () => {
					void this.openEditTemplate(model, kind, template);
				},
				primaryDisabled: model.readOnly,
				items: (menu) => {
					menu.addItem((item) =>
						item
							.setTitle(this.t('actions.edit'))
							.setIcon('pencil')
							.setDisabled(model.readOnly)
							.onClick(() => {
								void this.openEditTemplate(model, kind, template);
							}),
					);
					menu.addItem((item) =>
						item
							.setTitle(this.t('common.open'))
							.setIcon('file-text')
							.onClick(() => {
								void this.host.openManagedFile(template.path);
							}),
					);
				},
				remove: () => {
					void this.confirmTemplateDeletion(kind, template, model.path);
				},
				removeDisabled: model.readOnly,
			});
			return { template, row };
		});
		// Drawn into a fold that is still closed, the rows measure nothing:
		// the frame tries again when the fold opens.
		frame.fitActions();
		this.renderAddRow(
			frame.body,
			2 + (this.host.showsTableActionsColumn() ? 1 : 0),
			this.t('customFields.addMore'),
			model.readOnly,
			() => {
				void this.openCreateTemplate(model, kind);
			},
		);
		return rows;
	}

	/** The toolbar's way in: which kind first, then the same dialog. */
	private async addTemplateToKind(model: ProjectDashboardModel): Promise<void> {
		const kind = await promptForDefinitionKind(
			this.app,
			this.t,
			entityKindIds(model.worldbuildingKinds).map((candidate) => ({
				kind: candidate,
				label: this.definitionKindLabel(candidate),
			})),
		);
		if (kind === null) return;
		await this.openCreateTemplate(model, kind);
	}

	private async openCreateTemplate(
		model: ProjectDashboardModel,
		kind: EntityKindId,
	): Promise<void> {
		const result = await promptForCustomFieldTemplate(this.app, this.t, {
			title: this.t('modal.customFieldTemplate.createTitle', {
				kind: this.definitionKindLabel(kind),
			}),
			submitLabel: this.t('common.create'),
			rows: [],
			objection: (name) =>
				this.templateNameObjection(model, kind, name, null),
		});
		if (result === null) return;
		await this.saveAndRefresh(async () => {
			const outcome = await this.host.saveCustomFieldTemplate(kind, result, undefined, model.path);
			if (!outcome.ok) {
				new Notice(this.templateRefusal(outcome.code, result.name));
			}
		});
	}

	private async openEditTemplate(
		model: ProjectDashboardModel,
		kind: EntityKindId,
		template: CustomFieldTemplateInfo,
	): Promise<void> {
		const fields = await this.host.customFieldTemplateFields(
			kind,
			template.name,
			model.path,
		);
		const result = await promptForCustomFieldTemplate(this.app, this.t, {
			title: this.t('modal.customFieldTemplate.editTitle', {
				name: template.name,
			}),
			submitLabel: this.t('common.save'),
			initial: { name: template.name, description: template.description },
			rows: [...fields],
			objection: (name) =>
				this.templateNameObjection(model, kind, name, template.name),
		});
		if (result === null) return;
		await this.saveAndRefresh(async () => {
			const outcome = await this.host.saveCustomFieldTemplate(kind, result, {
				previousName: template.name,
			}, model.path);
			if (!outcome.ok) {
				new Notice(this.templateRefusal(outcome.code, result.name));
			}
		});
	}

	private async confirmTemplateDeletion(
		kind: EntityKindId,
		template: CustomFieldTemplateInfo,
		projectPath: string,
	): Promise<void> {
		const confirmed = await promptForTemplateDeletion(
			this.app,
			this.t,
			template.name,
		);
		if (!confirmed) return;
		await this.saveAndRefresh(() =>
			this.host.deleteCustomFieldTemplate(kind, template.name, projectPath),
		);
	}

	/**
	 * What is wrong with a template name right now: a spelling no file can
	 * wear, or a namesake in the kind — the one being edited excepted.
	 */
	private templateNameObjection(
		model: ProjectDashboardModel,
		kind: EntityKindId,
		name: string,
		previousName: string | null,
	): string | null {
		// Asked without a throw: of a name of dots alone nothing is left for
		// a file to wear, and that is an objection like any other.
		if (!isSafeFileName(name)) {
			return this.t('modal.customFieldTemplate.invalidName', { name });
		}
		const taken = (model.customFieldTemplates[kind] ?? []).some(
			(candidate) =>
				candidate.name !== previousName &&
				foldName(candidate.name) === foldName(name),
		);
		return taken
			? this.t('modal.customFieldTemplate.nameTaken', { name })
			: null;
	}

	private templateRefusal(code: 'invalid-name' | 'taken', name: string): string {
		return code === 'taken'
			? this.t('modal.customFieldTemplate.nameTaken', { name })
			: this.t('modal.customFieldTemplate.invalidName', { name });
	}

	/** The columns the template tables are laid by: name, sentence, actions. */
	private templateColumnClasses(): string[] {
		const columns = [
			'snowflake-method-member-column-name',
			'snowflake-method-member-column-text',
		];
		return this.host.showsTableActionsColumn()
			? [...columns, ACTIONS_COLUMN_CLASS]
			: columns;
	}

	/** Everything one entry can be asked to do, from a row or the inspector. */
	private definitionActions(
		model: ProjectDashboardModel,
		id: DefinitionFileChoice,
		kind: EntityKindId,
		node: DefinitionNodeInfo,
	): {
		locked: boolean;
		edit: () => void;
		open: () => void;
		addChild: () => void;
		create: () => void;
		remove: () => void;
	} {
		const locked = model.readOnly;
		return {
			locked,
			edit: () => {
				if (!locked) void this.openDefinitionEditor(id, kind, node, model.path);
			},
			open: () => {
				void this.host.openManagedFile(node.selfPath, 'definition-fields', [
					'definition-fields',
				]);
			},
			addChild: () => {
				void this.addDefinitionEntry(id, kind, `${node.taxonomyPath}/`, model.path);
			},
			create: () => {
				void this.saveAndRefresh(async () => {
					const result = await this.host.addDefinitionPath(
						kind,
						id,
						node.taxonomyPath,
						undefined,
						model.path,
					);
					if (!result.ok) new Notice(this.definitionRefusal(result));
				});
			},
			remove: () => {
				this.confirmDefinitionDeletion(model, id, kind, node);
			},
		};
	}

	/**
	 * The menu behind a row's last button. An entry no folder spells can only
	 * be raised, so that is all it offers.
	 */
	private showDefinitionMenu(
		event: MouseEvent,
		model: ProjectDashboardModel,
		id: DefinitionFileChoice,
		kind: EntityKindId,
		node: DefinitionNodeInfo,
		anchor: HTMLElement,
	): void {
		const actions = this.definitionActions(model, id, kind, node);
		const menu = new Menu();
		menu.setParentElement(anchor);
		if (node.missing) {
			menu.addItem((item) =>
				item
					.setTitle(this.t('definition.create'))
					.setIcon('folder-plus')
					.setDisabled(actions.locked)
					.onClick(actions.create),
			);
			menu.showAtMouseEvent(event);
			return;
		}
		menu.addItem((item) =>
			item
				.setTitle(this.t('actions.edit'))
				.setIcon('pencil')
				.setDisabled(actions.locked)
				.onClick(actions.edit),
		);
		menu.addItem((item) =>
			item
				.setTitle(this.t('common.open'))
				.setIcon('file-text')
				.onClick(actions.open),
		);
		menu.addItem((item) =>
			item
				.setTitle(this.t('definition.addChild'))
				.setIcon('plus')
				.setDisabled(actions.locked || node.depth >= MAX_DEFINITION_DEPTH)
				.onClick(actions.addChild),
		);
		menu.addSeparator();
		menu.addItem((item) =>
			item
				.setTitle(this.t('actions.delete'))
				.setIcon('trash')
				.setWarning(true)
				.setDisabled(actions.locked)
				.onClick(actions.remove),
		);
		menu.showAtMouseEvent(event);
	}

	/**
	 * The other half of the pane: one entry read in full — where it sits in
	 * its tree, what it means, and which notes use it — with its name the
	 * loudest thing in the panel and everything that can be done to it either
	 * at the foot or behind the menu in the corner.
	 */
	private renderDefinitionInspector(
		container: HTMLElement,
		model: ProjectDashboardModel,
		context: DefinitionPaneContext,
	): void {
		const { id } = context;
		container.empty();
		const chosen = this.definitionSelection.get(id);
		const node =
			chosen === undefined
				? undefined
				: forestTree(model.definitions[id], chosen.kind).nodes.find(
						(candidate) => candidate.taxonomyPath === chosen.taxonomyPath,
					);
		// With nothing chosen there is nothing to frame: no panel, only the
		// invitation, standing where the panel would have been.
		container.toggleClass(
			'is-empty',
			chosen === undefined || node === undefined,
		);
		if (chosen === undefined || node === undefined) {
			container.createEl('p', {
				cls: 'snowflake-method-definition-inspector-empty',
				text: this.t('definition.inspector.empty'),
			});
			return;
		}
		const kind = chosen.kind;
		const troubles = [
			...this.memberWarnings(model, node.folderPath),
			...(node.missing ? [this.t('definition.missingEntry')] : []),
		];
		// The panel itself is the frame and holds still; everything that
		// scrolls lives in here, and reaches out past the frame's right edge
		// by the width of the scrollbar, which is what leaves the bar running
		// outside the frame without taking any of the panel's width.
		const body = container
			.createDiv({ cls: 'snowflake-method-definition-inspector-scroll' })
			.createDiv({ cls: 'snowflake-method-definition-inspector-body' });
		// One line: the name, the tag saying what kind of note it files right
		// beside it, and at the far end everything that can be done to it —
		// behind the same menu the entry's own row carries, felling included,
		// which is no button to leave lying about.
		const header = body.createDiv({
			cls: 'snowflake-method-definition-inspector-header',
		});
		this.renderTableName(
			header.createEl('h3', {
				cls: 'snowflake-method-definition-inspector-name',
			}),
			node.name,
			troubles,
		);
		header.createSpan({
			cls: 'snowflake-method-definition-inspector-kind',
			text: this.definitionKindLabel(kind),
		});
		const more = header.createEl('button', {
			cls: 'clickable-icon snowflake-method-definition-inspector-more',
			attr: {
				type: 'button',
				'aria-haspopup': 'menu',
				'aria-label': this.t('definition.options', { name: node.name }),
			},
		});
		setIcon(more, 'ellipsis');
		more.addEventListener('click', (event) => {
			this.showDefinitionMenu(event, model, id, kind, node, more);
		});
		// One part of the reading: its name, and under it what there is to say.
		// A part that can be counted says so at the end of its own line.
		const section = (label: string, count?: number): HTMLElement => {
			const block = body.createDiv({
				cls: 'snowflake-method-definition-inspector-section',
			});
			const line = block.createDiv({
				cls: 'snowflake-method-definition-inspector-label',
			});
			line.createSpan({ text: label });
			if (count !== undefined) {
				paintCount(
					line.createSpan({
						cls:
							'snowflake-method-step-indicator snowflake-method-worldbuilding-count ' +
							'snowflake-method-definition-inspector-total',
					}),
					count,
				);
			}
			return block;
		};
		// Where the entry sits, which is what tells two entries of the same
		// name apart: read from the folders the tree is made of, never from
		// what a link happens to display. Each step above the last is a way
		// back up the branch.
		const trail = section(this.t('definition.inspector.path')).createDiv({
			cls: 'snowflake-method-definition-inspector-trail',
		});
		const segments = node.taxonomyPath.split('/');
		for (let depth = 1; depth <= segments.length; depth += 1) {
			const step = segments.slice(0, depth).join('/');
			const name = segments[depth - 1] ?? step;
			if (depth > 1) {
				// The separator every other place in the plugin writes a path
				// with, so one read here matches one read in a picker or a
				// field: A/B/C, and nothing else.
				trail.createSpan({
					cls: 'snowflake-method-definition-inspector-slash',
					text: '/',
					attr: { 'aria-hidden': 'true' },
				});
			}
			if (depth === segments.length) {
				trail.createSpan({
					cls: 'snowflake-method-definition-inspector-step is-current',
					text: name,
				});
				continue;
			}
			const jump = trail.createEl('button', {
				cls: 'snowflake-method-definition-inspector-step',
				text: name,
				attr: { type: 'button' },
			});
			setTooltip(jump, this.t('definition.inspector.goTo', { name }));
			jump.addEventListener('click', () => {
				context.reveal(kind, step);
			});
		}
		const described = section(this.t('definition.inspector.description'));
		if (node.description.length > 0) {
			described
				.createDiv({
					cls: 'snowflake-method-definition-inspector-description',
				})
				.setText(node.description);
		} else {
			// Said the way every empty list in the dashboard says it.
			this.renderDefinitionNothing(
				described,
				this.t('definition.inspector.noDescription'),
			);
		}
		this.renderDefinitionUsage(container, model, context, kind, node, section);
	}

	/**
	 * Who uses the chosen entry: how many notes in all, then the first few by
	 * name with the kind of note each is, and a way to see the rest. A note
	 * named here opens from here — that is the question this list is read to
	 * answer.
	 */
	private renderDefinitionUsage(
		panel: HTMLElement,
		model: ProjectDashboardModel,
		context: DefinitionPaneContext,
		kind: EntityKindId,
		node: DefinitionNodeInfo,
		section: (label: string, count?: number) => HTMLElement,
	): void {
		const { id } = context;
		const names = [...node.usage.listed, ...node.usage.records];
		const block = section(this.t('definition.inspector.usedBy'), names.length);
		if (names.length === 0) {
			this.renderDefinitionNothing(
				block,
				this.t('definition.inspector.unused'),
			);
			return;
		}
		// Which note a name belongs to, and what may be done to it from here,
		// so a note using this entry is reached rather than hunted for. Only
		// this kind's members can use it, and by the same name the usage was
		// gathered by — which for a scene is its title.
		const notes = new Map<
			string,
			{ path: string; locked: boolean; edit: () => void }
		>();
		const remember = (
			name: string,
			member: {
				path: string;
				readOnly: boolean;
				healthIssues: readonly { readonly blocking: boolean }[];
			},
			edit: () => void,
		): void => {
			notes.set(name, {
				path: member.path,
				// The three things that hold a member table's Edit shut hold
				// this one shut too: a form is no place to meet a damaged note.
				locked:
					model.readOnly ||
					member.readOnly ||
					member.healthIssues.some((issue) => issue.blocking),
				edit,
			});
		};
		if (kind === 'character') {
			for (const character of model.characters) {
				remember(character.name, character, () => {
					void this.openCharacterEditor(model, character);
				});
			}
		} else if (kind === 'scene') {
			for (const scene of model.scenes) {
				remember(scene.title, scene, () => {
					void this.openSceneEditor(model, scene);
				});
			}
		} else {
			for (const entity of kindEntities(model, kind)) {
				remember(entity.name, entity, () => {
					void this.openEntityEditor(model, entity);
				});
			}
		}
		const key = this.definitionCollapseKey(id, kind, node.taxonomyPath);
		const all = this.definitionUsageOpen === key;
		const shown = all ? names : names.slice(0, DEFINITION_USAGE_PREVIEW);
		// One card to a note: the mark its kind goes by in the rail, its name,
		// and what may be done to it. The card itself does nothing — it says
		// which notes use the entry, which is a reading, not an offer.
		const list = block.createDiv({
			cls: 'snowflake-method-definition-inspector-notes',
		});
		for (const name of shown) {
			const note = notes.get(name);
			// A name no note answers to is written rather than offered: there
			// is nothing to open and nothing to edit, and a dead target is
			// worse than none.
			const card = list.createDiv({
				cls: `snowflake-method-definition-inspector-note${
					note === undefined ? ' is-plain' : ''
				}`,
			});
			setIcon(
				card.createSpan({
					cls: 'snowflake-method-definition-inspector-note-icon',
					attr: { 'aria-hidden': 'true' },
				}),
				kindIcon(model, kind),
			);
			card.createSpan({
				cls: 'snowflake-method-definition-inspector-note-name',
				text: name,
			});
			// The whole name, for one the card had to cut short.
			setTooltip(card, name);
			if (note === undefined) continue;
			// Behind the same button an entry's own row carries, and holding
			// the same two things a member's row offers.
			const more = card.createEl('button', {
				cls: 'clickable-icon snowflake-method-definition-inspector-note-more',
				attr: {
					type: 'button',
					'aria-haspopup': 'menu',
					'aria-label': this.t('definition.options', { name }),
				},
			});
			setIcon(more, 'ellipsis');
			more.addEventListener('click', (event) => {
				const menu = new Menu();
				menu.setParentElement(card);
				menu.addItem((item) =>
					item
						.setTitle(this.t('common.open'))
						.setIcon('file-text')
						.onClick(() => {
							void this.host.openManagedFile(note.path);
						}),
				);
				menu.addItem((item) =>
					item
						.setTitle(this.t('actions.edit'))
						.setIcon('pencil')
						.setDisabled(note.locked)
						.onClick(note.edit),
				);
				menu.showAtMouseEvent(event);
			});
		}
		if (names.length <= DEFINITION_USAGE_PREVIEW) return;
		const toggle = block.createEl('button', {
			cls: 'snowflake-method-definition-inspector-viewall',
			attr: { type: 'button', 'aria-expanded': String(all) },
		});
		toggle.createSpan({
			text: all
				? this.t('definition.inspector.showFewer')
				: this.t('definition.inspector.viewAll', { count: names.length }),
		});
		toggle.createSpan({
			cls: 'snowflake-method-disclosure-icon snowflake-method-disclosure-icon-more snowflake-method-definition-inspector-viewall-icon',
			attr: { 'aria-hidden': 'true' },
		});
		toggle.addEventListener('click', () => {
			this.definitionUsageOpen = all ? null : key;
			this.renderDefinitionInspector(panel, model, context);
		});
	}

	/**
	 * Nothing there yet, said the way an empty table and an empty tree say it:
	 * the same mark, the same accent, the same short sentence.
	 */
	private renderDefinitionNothing(parent: HTMLElement, text: string): void {
		const empty = parent.createEl('p', {
			cls: 'snowflake-method-character-empty snowflake-method-definition-inspector-nothing',
		});
		const icon = empty.createSpan({
			cls: 'snowflake-method-character-empty-icon',
			attr: { 'aria-hidden': 'true' },
		});
		setIcon(icon, 'triangle-alert');
		empty.createSpan({ text });
	}

	/** The heading one kind's tree stands under. */
	private definitionKindLabel(kind: EntityKindId): string {
		if (kind === 'character' || kind === 'scene') {
			return this.t(`definition.kind.${kind}`);
		}
		return this.kindDisplayName(kind);
	}

	private definitionCollapseKey(
		id: DefinitionFileChoice,
		kind: EntityKindId,
		taxonomyPath: string,
	): string {
		return `${id}/${kind}/${taxonomyPath}`;
	}

	private definitionAncestorCollapsed(
		id: DefinitionFileChoice,
		kind: EntityKindId,
		taxonomyPath: string,
	): boolean {
		const segments = taxonomyPath.split('/');
		for (let depth = 1; depth < segments.length; depth += 1) {
			const ancestor = segments.slice(0, depth).join('/');
			if (
				this.definitionCollapse.has(
					this.definitionCollapseKey(id, kind, ancestor),
				)
			) {
				return true;
			}
		}
		return false;
	}

	/** The sentence a refused definition name is explained with. */
	private definitionRefusal(result: {
		code: 'invalid-segment' | 'too-deep' | 'taken';
		segment: string;
	}): string {
		if (result.code === 'too-deep') {
			return this.t('form.definition.tooDeep', {
				count: MAX_DEFINITION_DEPTH,
			});
		}
		if (result.code === 'taken') {
			return this.t('form.definition.taken', { name: result.segment });
		}
		return this.t('form.definition.invalid', { name: result.segment });
	}

	/**
	 * Adding from the pane rather than from a row: which kind of note the
	 * entry belongs to is asked first, because each kind keeps a vocabulary
	 * of its own and an entry has to be born into one of them.
	 */
	private async addDefinitionEntryToKind(
		model: ProjectDashboardModel,
		id: DefinitionFileChoice,
	): Promise<void> {
		const kind = await promptForDefinitionKind(
			this.app,
			this.t,
			entityKindIds(model.worldbuildingKinds).map((candidate) => ({
				kind: candidate,
				label: this.definitionKindLabel(candidate),
			})),
		);
		if (kind === null) return;
		await this.addDefinitionEntry(id, kind, '', model.path);
	}

	/** Asks for a new entry — at the root, or under the prefilled parent. */
	private async addDefinitionEntry(
		id: DefinitionFileChoice,
		kind: EntityKindId,
		prefill: string,
		projectPath: string,
	): Promise<void> {
		const created = await promptForDefinitionPath(
			this.app,
			this.t,
			id,
			prefill,
		);
		if (created === null) return;
		await this.saveAndRefresh(async () => {
			const result = await this.host.addDefinitionPath(
				kind,
				id,
				created.path,
				created.description,
				projectPath,
			);
			if (!result.ok) new Notice(this.definitionRefusal(result));
		});
	}

	/**
	 * The edit dialog, and what it settled on carried out: the rename first,
	 * because it moves the node the description belongs to, and the
	 * description at whichever path the node then stands at.
	 */
	private async openDefinitionEditor(
		id: DefinitionFileChoice,
		kind: EntityKindId,
		node: DefinitionNodeInfo,
		projectPath: string,
	): Promise<void> {
		const settled = await promptForDefinitionEdit(
			this.app,
			this.t,
			id,
			node.taxonomyPath,
			node.description,
		);
		if (settled === null) return;
		await this.saveAndRefresh(async () => {
			let taxonomyPath = node.taxonomyPath;
			if (settled.name !== node.name) {
				const renamed = await this.host.renameDefinitionNode(
					kind,
					id,
					node.taxonomyPath,
					settled.name,
					projectPath,
				);
				if (!renamed.ok) {
					new Notice(this.definitionRefusal(renamed));
					return;
				}
				taxonomyPath = renamed.taxonomyPath;
				// A fold keyed by the old path would fall open on the rename.
				const oldKey = this.definitionCollapseKey(
					id,
					kind,
					node.taxonomyPath,
				);
				if (this.definitionCollapse.delete(oldKey)) {
					this.definitionCollapse.add(
						this.definitionCollapseKey(id, kind, taxonomyPath),
					);
				}
				// The inspector is showing this entry; it keeps showing it under
				// the name it now has, rather than emptying out.
				const chosen = this.definitionSelection.get(id);
				if (
					chosen?.kind === kind &&
					chosen.taxonomyPath === node.taxonomyPath
				) {
					this.definitionSelection.set(id, { kind, taxonomyPath });
				}
			}
			if (settled.description !== node.description) {
				await this.host.updateDefinitionDescription(
					kind,
					id,
					taxonomyPath,
					settled.description,
					projectPath,
				);
			}
		});
	}

	/**
	 * What deleting one node costs, gathered over its subtree the same way
	 * the deletion will fell it, then the question — and only on yes, the
	 * deletion itself.
	 */
	private confirmDefinitionDeletion(
		model: ProjectDashboardModel,
		id: DefinitionFileChoice,
		kind: EntityKindId,
		node: DefinitionNodeInfo,
	): void {
		const tree = forestTree(model.definitions[id], kind);
		const prefix = `${node.taxonomyPath}/`;
		const subtree = tree.nodes.filter(
			(candidate) =>
				candidate.taxonomyPath === node.taxonomyPath ||
				candidate.taxonomyPath.startsWith(prefix),
		);
		const listed = new Set<string>();
		const records = new Set<string>();
		for (const member of subtree) {
			for (const name of member.usage.listed) listed.add(name);
			for (const name of member.usage.records) records.add(name);
		}
		new ConfirmDefinitionDeletionModal(
			this.app,
			this.t,
			node.taxonomyPath,
			{
				nodes: subtree.filter((candidate) => !candidate.missing).length,
				listed: [...listed],
				records: [...records],
			},
			(confirmed) => {
				if (!confirmed) return;
				// Nothing left to inspect where the subtree stood.
				const chosen = this.definitionSelection.get(id);
				if (
					chosen?.kind === kind &&
					(chosen.taxonomyPath === node.taxonomyPath ||
						chosen.taxonomyPath.startsWith(prefix))
				) {
					this.definitionSelection.delete(id);
				}
				void this.saveAndRefresh(() =>
					this.host.deleteDefinitionNode(kind, id, node.taxonomyPath, model.path),
				);
			},
		).open();
	}

	/**
	 * Everything the record editors need from the project, fetched fresh so
	 * the pickers list what the definition files hold right now. The kind is
	 * the note the form is for: each kind owns its own definition files, so a
	 * character form lists character vocabularies and an item form the item
	 * ones, while record targets stay free to point at any entity.
	 */
	private async memberFormContext(
		model: ProjectDashboardModel,
		kind: EntityKindId,
		sourcePath = model.path,
		afterMutation?: () => Promise<void>,
	): Promise<MemberFormContext> {
		const [
			categoryPaths,
			worldStatusPaths,
			relationshipPaths,
			filePaths,
			manuscriptNotes,
		] = await Promise.all([
			this.host.listDefinitionPaths(kind, 'category', model.path),
			this.host.listDefinitionPaths(kind, 'world-status', model.path),
			this.host.listDefinitionPaths(kind, 'relationship', model.path),
			this.host.definitionFilePaths(kind, model.path),
			this.host.listManuscriptNotes(model.path),
		]);
		const sourceFor = (
			id: DefinitionFileChoice,
			initial: string[],
		): DefinitionPathSource => {
			let paths = [...initial];
			return {
				list: () => paths,
				add: async (path, description) => {
					const result = await this.host.addDefinitionPath(
						kind,
						id,
						path,
						description,
						model.path,
					);
					if (!result.ok) {
						return result.code === 'too-deep'
							? this.t('form.definition.tooDeep', {
									count: MAX_DEFINITION_DEPTH,
								})
							: this.t('form.definition.invalid', { name: result.segment });
					}
					paths = await this.host.listDefinitionPaths(kind, id, model.path);
					await afterMutation?.();
					return null;
				},
			};
		};
		const named = (
			entries: readonly { path: string; name: string }[],
		): PickerOption[] =>
			entries.map((entry) => ({ value: entry.path, label: entry.name }));
		// A time note whose kind this release no longer knows is still a time,
		// and a point is what an unnamed one is: leaving it out of both lists
		// would put it beyond every picker while its links still stand.
		const timesOfKind = (timeKind: TimeKind): PickerOption[] =>
			named(
				kindEntities(model, 'time').filter((entity) =>
					timeKind === 'point'
						? entity.timeKind === 'point' || entity.timeKind === null
						: entity.timeKind === timeKind,
				),
			);
		// The project's own groups, registered kinds included: any group not
		// answered by name here is a kind whose notes the model already holds.
		const groupIds = entityGroupsOf(model.worldbuildingKinds);
		const entitiesOfGroup = (group: EntityGroupId): PickerOption[] => {
			if (group === 'character') return named(model.characters);
			if (group === 'scene') {
				return named(
					model.scenes.map((scene) => ({
						path: scene.path,
						name: scene.title,
					})),
				);
			}
			if (group === 'time-point') return timesOfKind('point');
			if (group === 'time-period') return timesOfKind('period');
			return named(kindEntities(model, group));
		};
		// A stored link carries no file extension, so both sides are keyed
		// without one: otherwise every reference read back from a note looks
		// like a note the project has never heard of.
		const noteKey = (path: string): string => path.replace(/\.md$/u, '');
		const groupByPath = new Map<string, EntityGroupId>();
		for (const group of groupIds) {
			for (const option of entitiesOfGroup(group)) {
				groupByPath.set(noteKey(option.value), group);
			}
		}
		const members = [
			...named(model.characters),
			...named(
				model.scenes.map((scene) => ({ path: scene.path, name: scene.title })),
			),
			...model.worldbuildingKinds.flatMap((descriptor) =>
				named(kindEntities(model, descriptor.id)),
			),
		];
		const times = named(kindEntities(model, 'time'));
		// Notes made while this form has been open. The project behind it was
		// read before they existed, so without this a note made a moment ago is
		// one the form cannot say anything about, and its line goes unnamed.
		const madeHere = new Map<string, EntityGroupId>();
		const exportedTemplates = new Map<string, CustomFieldTemplateInfo>();
		let lastTemplateRender = this.renderedModel;
		let templateModel = model;
		// Only the kind's own template folder speaks here: a template is made
		// in the dashboard or exported from a form, never picked at large. The
		// picker names them by note name and holds them by extensionless path.
		// The supplied model can be newer than a hidden dashboard's render.
		// Only a later render may replace it while the form remains open.
		const templateOptions = (): PickerOption[] => {
			const shown = this.renderedModel;
			if (shown !== lastTemplateRender && shown?.path === model.path) {
				templateModel = shown;
				exportedTemplates.clear();
			}
			lastTemplateRender = shown;
			const templates = new Map((templateModel.customFieldTemplates[kind] ?? [])
				.map((template) => [template.path, template]));
			for (const [path, template] of exportedTemplates) templates.set(path, template);
			return [...templates.values()].map((template) => ({
				value: noteKey(template.path),
				label: template.name,
			}));
		};
		return {
			projectPath: model.path,
			notice: (message) => {
				new Notice(message);
			},
			kindTemplates: {
				options: templateOptions,
				current: () => this.host.kindTemplatePath(kind, model.path),
				set: async (path) => {
					await this.host.setKindTemplate(kind, path, model.path);
					await afterMutation?.();
				},
				fields: () => this.host.kindTemplateFields(kind, model.path),
				export: async (input) => {
					const outcome = await this.host.saveCustomFieldTemplate(
						kind,
						input,
						{ overwrite: true },
						model.path,
					);
					// The pane and the picker read the model, so a fresh export
					// joins them on the next refresh, behind the open form.
					if (outcome.ok) {
						exportedTemplates.set(outcome.path, { path: outcome.path, name: input.name, description: input.description });
						await (afterMutation?.() ?? this.refresh());
					}
					return outcome;
				},
			},
			groups: () =>
				groupIds.map((id) => ({ id, label: entityGroupLabel(this.t, id) })),
			entitiesIn: (group) => entitiesOfGroup(group),
			createIn: async (group, name, options) => {
				const created = await this.createInGroup(model, group, name, options, afterMutation);
				if (created !== null) madeHere.set(noteKey(created.value), group);
				return created;
			},
			groupOf: (path) =>
				groupByPath.get(noteKey(path)) ?? madeHere.get(noteKey(path)) ?? null,
			members: () => members,
			times: () => times,
			// Keep the full vault path so notes sharing a title remain distinct;
			// the picker shows the note's title while storing its unaliased link.
			manuscriptNotes: () =>
				manuscriptNotes.map((note) => ({
					value: wikiLinkText(note.path),
					label: note.title,
				})),
			orderLinkedManuscript: (links) => orderLinkedManuscript(
				links,
				manuscriptNotes.map((note) => note.path),
				(target) => this.app.metadataCache.getFirstLinkpathDest(target, sourcePath)?.path ?? null,
			),
			resolveManuscriptTarget: (target) =>
				this.app.metadataCache.getFirstLinkpathDest(target, sourcePath)?.path ?? null,
			linkedManuscriptMissing: (raw) => {
				const link = parseWikiLink(raw);
				return link === null || this.app.metadataCache.getFirstLinkpathDest(link.target, sourcePath) === null;
			},
			openLinkedManuscript: async (raw) => {
				const link = parseWikiLink(raw);
				const file = link === null ? null : this.app.metadataCache.getFirstLinkpathDest(link.target, sourcePath);
				if (file === null) {
					throw new Error(this.t('table.referenceMissing', { name: wikiLinkLabel(raw) }));
				}
				await this.host.openManuscriptStream(model.path, file.path);
			},
			categories: sourceFor('category', categoryPaths),
			worldStatusLabels: sourceFor('world-status', worldStatusPaths),
			relationshipLabels: sourceFor('relationship', relationshipPaths),
			worldStatusPath: filePaths['world-status'],
			relationshipPath: filePaths.relationship,
		};
	}

	/**
	 * Makes the note a field asked for. Either the note's own form opens on top
	 * of the one being filled in, so everything about it is said while it is in
	 * mind, or the note is made from its name alone and left for later. Which
	 * one is a setting, because both are how somebody works.
	 */
	private async createInGroup(
		model: ProjectDashboardModel,
		group: EntityGroupId,
		rawName: string,
		options?: { onlyGroup?: boolean },
		afterMutation?: () => Promise<void>,
	): Promise<PickerOption | null> {
		const name = rawName.trim();
		if (name.length === 0) return null;
		if (this.host.opensFormWhenCreatingFromField()) {
			return this.createInGroupThroughForm(model, group, name, options, afterMutation);
		}
		const find = (path: string): PickerOption => ({ value: path, label: name });
		try {
			if (group === 'character') {
				const created = await this.quickCreateCharacter(name, model.path, afterMutation);
				return created === null ? null : find(created.path);
			}
			if (group === 'scene') {
				const created = await this.host.createScene({
					title: name,
					aliases: [],
					categoryPaths: [],
					progressStatus: 'not-started',
					povPath: '',
					times: [],
					locations: [],
					characterPaths: [],
					conflict: '',
					worldStatus: [],
					relationships: [],
					events: '',
					customFields: '',
					color: null,
					linkedManuscript: [],
				}, model.path);
				await (afterMutation?.() ?? this.refresh());
				return find(created.path);
			}
			const kind: WorldbuildingKindId =
				group === 'time-point' || group === 'time-period' ? 'time' : group;
			const created = await this.host.createEntity({
				kind,
				name,
				aliases: [],
				categoryPaths: [],
				progressStatus: 'not-started',
				description: '',
				timeKind:
					group === 'time-point'
						? 'point'
						: group === 'time-period'
							? 'period'
							: null,
				timeStart: '',
				timeEnd: '',
				worldStatus: [],
				relationships: [],
				customFields: '',
			}, model.path);
			await (afterMutation?.() ?? this.refresh());
			return find(created.path);
		} catch (error) {
			new Notice(
				error instanceof Error ? error.message : this.t('errors.unknown'),
			);
			return null;
		}
	}

	/** A character from its name alone, with every other field left unset. */
	private async quickCreateCharacter(
		name: string,
		projectPath: string,
		afterMutation?: () => Promise<void>,
	): Promise<CharacterOption | null> {
		try {
			const created = await this.host.createCharacter({
				name,
				aliases: [],
				categoryPaths: [],
				progressStatus: 'not-started',
				oneSentenceStoryline: '',
				oneParagraphStoryline: '',
				motivation: '',
				goal: '',
				conflict: '',
				growth: '',
				worldStatus: [],
				relationships: [],
				customFields: '',
			}, projectPath);
			await (afterMutation?.() ?? this.refresh());
			return created;
		} catch (error) {
			new Notice(
				error instanceof Error ? error.message : this.t('errors.unknown'),
			);
			return null;
		}
	}

	/**
	 * The same form the note would be created through anywhere else, opened on
	 * top of the one that asked for it and seeded with the name typed there.
	 * Resolves to null when the author closes it without creating anything.
	 */
	private async createInGroupThroughForm(
		model: ProjectDashboardModel,
		group: EntityGroupId,
		name: string,
		options?: { onlyGroup?: boolean },
		afterMutation?: () => Promise<void>,
	): Promise<PickerOption | null> {
		const report = (path: string, label: string): PickerOption => ({
			value: path,
			label,
		});
		if (group === 'character') {
			const context = await this.memberFormContext(model, 'character', model.path, afterMutation);
			const created = await promptForNewCharacter(
				this.app,
				this.t,
				model.characters.map((character) => character.name),
				name,
				(request) => this.host.createCharacter(request, model.path),
				context,
			);
			if (created === null) return null;
			await (afterMutation?.() ?? this.refresh());
			return report(created.path, created.name);
		}
		if (group === 'scene') {
			const context = await this.memberFormContext(model, 'scene', model.path, afterMutation);
			const created = await promptForNewScene(
				this.app,
				this.t,
				model.characters.map((character) => ({
					id: character.id,
					path: character.path,
					name: character.name,
				})),
				model.scenes.map((scene) => scene.title),
				name,
				async (request) => {
					const scene = await this.host.createScene(request, model.path);
					return report(scene.path, request.title);
				},
				context,
			);
			if (created === null) return null;
			await (afterMutation?.() ?? this.refresh());
			return created;
		}
		const kind: WorldbuildingKindId =
			group === 'time-point' || group === 'time-period' ? 'time' : group;
		const context = await this.memberFormContext(model, kind, model.path, afterMutation);
		const created = await promptForNewEntity(
			this.app,
			this.t,
			kind,
			kindEntities(model, kind).map((entity) => entity.name),
			context,
			{
				name,
				// The field asked for one kind of time, and the form opens on it.
				timeKind:
					group === 'time-point'
						? 'point'
						: group === 'time-period'
							? 'period'
							: undefined,
				// A field that takes nothing else holds the answer as well.
				lockTimeKind: options?.onlyGroup === true,
			},
			async (request) => {
				const entity = await this.host.createEntity(request, model.path);
				return report(entity.path, request.name);
			},
		);
		if (created === null) return null;
		await (afterMutation?.() ?? this.refresh());
		return created;
	}

	/** Built-in kinds read from the copy; an authored kind is its own name. */
	private kindDisplayName(kind: WorldbuildingKindId): string {
		return isWorldbuildingKind(kind)
			? this.t(`worldbuilding.kind.${kind}`)
			: kind;
	}

	/** Per-kind copy: the built-ins have their own sentences, customs share one. */
	private kindText(prefix: string, kind: WorldbuildingKindId): string {
		return isWorldbuildingKind(kind)
			? this.t(`${prefix}.${kind}`)
			: this.t(`${prefix}.custom`, { name: kind });
	}

	private kindRefusal(
		code: 'invalid-name' | 'taken' | 'full',
		name: string,
	): string {
		if (code === 'full') return this.t('modal.kind.full');
		return code === 'taken'
			? this.t('modal.kind.nameTaken', { name })
			: this.t('modal.kind.invalidName', { name });
	}

	private openCreateKind(model: ProjectDashboardModel): void {
		if (model.readOnly) return;
		void promptForKindForm(this.app, this.t, {
			title: this.t('modal.kind.createTitle'),
			submitLabel: this.t('common.create'),
			objection: (name) => {
				const code = validateKindName(name, model.worldbuildingKinds);
				return code === null ? null : this.kindRefusal(code, name);
			},
		}).then(async (result) => {
			if (result === null) return;
			await this.saveAndRefresh(async () => {
				const made = await this.host.createWorldbuildingKind(result.name, {
					icon: result.icon,
					description: result.description,
				});
				if (!made.ok) {
					new Notice(this.kindRefusal(made.code, result.name));
					return;
				}
				this.selectedPane = {
					kind: 'worldbuilding',
					wbKind: made.kind.id,
				};
				this.stepChosen = true;
				new Notice(this.t('messages.kindCreated', { name: made.kind.id }));
			});
		});
	}

	/**
	 * The same dialog creation opens, with everything the kind has standing:
	 * the name renames, and looks that changed are recorded under whichever
	 * name the kind ends up wearing.
	 */
	private openRenameKind(
		model: ProjectDashboardModel,
		descriptor: ProjectWorldbuildingKind,
	): void {
		if (model.readOnly) return;
		const kind = descriptor.id;
		// Keeping the kind's own name is not taking one, so the check runs
		// against every kind but this.
		const others = model.worldbuildingKinds.filter(
			(candidate) => candidate.id !== kind,
		);
		void promptForKindForm(this.app, this.t, {
			title: this.t('modal.kind.editTitle', { name: kind }),
			submitLabel: this.t('common.save'),
			initial: {
				name: kind,
				icon: descriptor.icon ?? '',
				description: descriptor.description ?? '',
			},
			objection: (name) => {
				// The name it has is its own to keep, whatever has been
				// reserved since: a kind older than a language may wear a
				// name that language's folders took, and its looks are
				// still changed in this form.
				if (name.trim() === kind) return null;
				const code = validateKindName(name, others);
				return code === null ? null : this.kindRefusal(code, name);
			},
		}).then(async (result) => {
			if (result === null) return;
			await this.saveAndRefresh(async () => {
				let settledId = kind;
				if (result.name !== kind) {
					const renamed = await this.host.renameWorldbuildingKind(
						kind,
						result.name,
					);
					if (!renamed.ok) {
						new Notice(this.kindRefusal(renamed.code, result.name));
						return;
					}
					settledId = renamed.kind.id;
					if (
						this.selectedPane.kind === 'worldbuilding' &&
						this.selectedPane.wbKind === kind
					) {
						this.selectedPane = {
							kind: 'worldbuilding',
							wbKind: settledId,
						};
					}
					new Notice(this.t('messages.kindRenamed', { name: settledId }));
				}
				if (
					result.icon !== (descriptor.icon ?? '') ||
					result.description !== (descriptor.description ?? '')
				) {
					await this.host.setKindAppearance(settledId, {
						icon: result.icon,
						description: result.description,
					});
				}
			});
		});
	}

	private async confirmKindDeletion(
		model: ProjectDashboardModel,
		kind: WorldbuildingKindId,
	): Promise<void> {
		if (model.readOnly) return;
		// The pre-fetch runs before runAndRefresh's own net, and the caller
		// drops the promise, so a refusal here has to say itself or the menu
		// item would just do nothing.
		const cost = await this.host.worldbuildingKindUsage(kind).catch(
			(error: unknown) => {
				new Notice(
					error instanceof Error ? error.message : this.t('errors.unknown'),
				);
				return null;
			},
		);
		if (cost === null) return;
		const confirmed = await new Promise<boolean>((resolve) => {
			new ConfirmKindDeletionModal(
				this.app,
				this.t,
				kind,
				cost.entityCount,
				cost.usage,
				resolve,
			).open();
		});
		if (!confirmed) return;
		await this.saveAndRefresh(async () => {
			await this.host.deleteWorldbuildingKind(kind);
			if (
				this.selectedPane.kind === 'worldbuilding' &&
				this.selectedPane.wbKind === kind
			) {
				this.selectedPane = { kind: 'step', step: this.selectedStep };
			}
			new Notice(this.t('messages.kindDeleted', { name: kind }));
		});
	}

	private openCreateEntity(
		model: ProjectDashboardModel,
		kind: WorldbuildingKindId,
	): void {
		void this.memberFormContext(model, kind).then((context) => {
			new EntityFormModal(
				this.app,
				this.t,
				kind,
				kindEntities(model, kind).map((entity) => entity.name),
				context,
				async (request) => {
					await this.host.createEntity(request, model.path);
					this.entityQueries.set(kind, '');
					await this.refresh();
				},
			).open();
		});
	}

	/**
	 * The character's own form, opened wherever a character is reached: from its
	 * row, and from a health report that leaves the author a decision to make.
	 */
	private openCharacterEditor(
		model: ProjectDashboardModel,
		character: CharacterViewModel,
		afterSave?: () => Promise<void>,
	): Promise<CreateCharacterModal> {
		return this.memberFormContext(model, 'character', character.path, afterSave).then((context) => {
			const form = new CreateCharacterModal(
				this.app,
				this.t,
				model.characters
					.filter((candidate) => candidate.id !== character.id)
					.map((candidate) => candidate.name),
				async (request) => {
					await this.host.updateCharacter(character.id, request, model.path);
					await (afterSave?.() ?? this.refresh());
				},
				{
					name: character.name,
					aliases: character.aliases,
					categoryPaths: character.categoryPaths,
					progressStatus: character.progressStatus ?? 'not-started',
					oneSentenceStoryline: character.oneSentenceStoryline,
					oneParagraphStoryline: character.oneParagraphStoryline,
					motivation: character.motivation,
					goal: character.goal,
					conflict: character.conflict,
					growth: character.growth,
					worldStatus: character.worldStatus,
					relationships: character.relationships,
					customFields: character.customFields,
					gallery: galleryDraftOf(character.gallery, character.galleryMain),
					expectedRevision: character.revision,
				},
				undefined,
				context,
			);
			form.open();
			return form;
		});
	}

	private openEntityEditor(
		model: ProjectDashboardModel,
		entity: WorldbuildingEntityViewModel,
		afterSave?: () => Promise<void>,
	): Promise<EntityFormModal> {
		return this.memberFormContext(model, entity.kind, model.path, afterSave).then((context) => {
			const form = new EntityFormModal(
				this.app,
				this.t,
				entity.kind,
				kindEntities(model, entity.kind)
					.filter((candidate) => candidate.id !== entity.id)
					.map((candidate) => candidate.name),
				context,
				async (request) => {
					await this.host.updateEntity(entity.id, request, model.path);
					await (afterSave?.() ?? this.refresh());
				},
				{
					kind: entity.kind,
					name: entity.name,
					aliases: entity.aliases,
					categoryPaths: entity.categoryPaths,
					progressStatus: entity.progressStatus ?? 'not-started',
					description: entity.description,
					timeKind: entity.timeKind,
					timeStart: entity.timeStart,
					timeEnd: entity.timeEnd,
					worldStatus: entity.worldStatus,
					relationships: entity.relationships,
					customFields: entity.customFields,
					gallery: galleryDraftOf(entity.gallery, entity.galleryMain),
					expectedRevision: entity.revision,
				},
			);
			form.open();
			return form;
		});
	}

	private renderSelectedStep(
		layout: HTMLElement,
		model: ProjectDashboardModel,
	): void {
		// Whatever the last render mounted must let go before the container
		// is rebuilt, or its subscription would tick a detached panel forever
		// -- except on the way back to the statistics pane, whose panel is
		// carried across the rebuild rather than torn down and refetched.
		if (this.selectedPane.kind !== 'statistics') this.disposeStatisticsPanels();
		if (this.selectedPane.kind !== 'tasks') this.disposeTaskPanels();
		if (this.selectedPane.kind === 'statistics') {
			this.renderStatisticsPane(layout);
			return;
		}
		if (this.selectedPane.kind === 'tasks') {
			this.renderTasksPane(layout);
			return;
		}
		if (this.selectedPane.kind === 'worldbuilding') {
			this.renderWorldbuildingPane(layout, model, this.selectedPane.wbKind);
			return;
		}
		if (this.selectedPane.kind === 'definition') {
			this.renderDefinitionPane(layout, model, this.selectedPane.definitionId);
			return;
		}
		if (this.selectedPane.kind === 'custom-fields') {
			this.renderCustomFieldsPane(layout, model);
			return;
		}
		const main = layout.createEl('main', { cls: 'snowflake-method-main' });
		const step =
			model.steps.find((candidate) => candidate.id === this.selectedStep) ??
			model.steps[0];
		if (step === undefined) return;
		this.renderedStep = step.id;
		this.renderedPaneKey = dashboardPaneKey({ kind: 'step', step: step.id });

		const panel = main.createDiv({
			cls: 'snowflake-method-panel',
		});
		const projectComplete = model.steps.every(
			(candidate) =>
				candidate.status === 'complete' ||
				(candidate.optional && candidate.status === 'skipped'),
		);
		const prerequisitesComplete = areStepPrerequisitesComplete(
			stepStatusesOf(model),
			step.id,
		);
		this.renderedProjectComplete = projectComplete;
		this.renderStepHeader(
			panel,
			step,
			model.readOnly,
			prerequisitesComplete,
		);
		this.renderStepDescription(panel, step, projectComplete);
		const stepHealthIssues = this.getStepHealthIssues(model, step.id).filter(
			(issue) => issue.blocking,
		);
		if (stepHealthIssues.length > 0) {
			this.renderManagedSectionIssues(panel, stepHealthIssues);
		}
		const contentReadOnly =
			model.readOnly ||
			step.contentReadOnly ||
			stepHealthIssues.some((issue) => issue.blocking);

		switch (step.id) {
			case 1:
				this.renderOneSentenceSummary(panel, model, contentReadOnly);
				break;
			case 2:
				this.renderOneParagraphSummary(panel, model, contentReadOnly);
				break;
			case 3:
			case 5:
			case 7:
				this.renderCharacters(panel, model, step.id);
				break;
			case 8:
			case 9:
				this.renderScenes(panel, model, step.id);
				break;
			case 10:
				this.renderManuscript(panel, model);
				break;
			case 4:
			case 6:
				this.renderSynopsis(panel, step, model, step.id, contentReadOnly);
				break;
		}
		if (!projectComplete || step.id === 10) {
			void this.host
				.syncCertificateCelebration(model.projectId, projectComplete)
				.then((shouldCelebrate) => {
					if (
						shouldCelebrate &&
						this.renderedProjectId === model.projectId &&
						this.selectedStep === 10
					) {
						this.scheduleCertificateCelebration(model.projectId);
					}
				})
				.catch((error: unknown) => {
					new Notice(
						error instanceof Error
							? error.message
							: this.t('errors.unknown'),
					);
				});
		}
	}

	/**
	 * Step 10 is where the novel gets written, and until now the panel had
	 * nothing in it but the congratulation. The way in to the manuscript belongs
	 * here rather than only in the command palette.
	 */
	private renderManuscript(
		panel: HTMLElement,
		model: ProjectDashboardModel,
	): void {
		const section = panel.createDiv({ cls: 'snowflake-method-step-ten-manuscript' });
		const open = section.createEl('button', {
			cls: 'mod-cta',
			text: this.t('step10.openManuscript'),
			attr: { type: 'button' },
		});
		open.addEventListener('click', () => {
			void this.host
				.openManuscriptStream(model.path)
				.catch((error: unknown) => {
					new Notice(
						error instanceof Error ? error.message : this.t('errors.unknown'),
					);
				});
		});
		// Where the author stopped, directly under the way in, because both are
		// ways in and the second one is the better of the two: a manuscript is
		// the part of a project nobody starts from the top of twice.
		const last = model.lastManuscriptNote;
		if (last !== null) {
			const resume = section.createDiv({
				cls: 'snowflake-method-step-ten-resume',
			});
			resume.createSpan({ text: this.t('step10.lastOpen') });
			const link = resume.createEl('button', {
				cls: 'snowflake-method-step-ten-resume-note',
				text: last.title,
				attr: { type: 'button' },
			});
			// The button says which note; the tooltip says which one of the notes
			// by that name, which is the whole reason the path is offered here.
			setTooltip(link, last.path);
			link.addEventListener('click', () => {
				void this.host
					.openManuscriptStream(model.path, last.path)
					.catch((error: unknown) => {
						new Notice(
							error instanceof Error ? error.message : this.t('errors.unknown'),
						);
					});
			});
		}

		section.createEl('p', {
			cls: 'snowflake-method-step-description',
			text: this.t('step10.manuscriptHint'),
		});
	}

	private scheduleCertificateCelebration(projectId: string): void {
		if (
			this.celebrationDelayTimer !== null ||
			this.host.isReduceMotionEnabled()
		) {
			return;
		}
		const viewWindow = this.contentEl.win;
		this.celebrationDelayWindow = viewWindow;
		this.celebrationDelayTimer = viewWindow.setTimeout(() => {
			this.celebrationDelayTimer = null;
			this.celebrationDelayWindow = null;
			if (
				this.renderedProjectId === projectId &&
				this.renderedProjectComplete &&
				this.selectedStep === 10
			) {
				this.playCertificateCelebration();
			}
		}, 600);
	}

	private playCertificateCelebration(): void {
		this.clearCertificateCelebration();
		if (this.host.isReduceMotionEnabled()) return;

		const overlay = this.contentEl.createDiv({
			cls: 'snowflake-method-celebration',
			attr: { 'aria-hidden': 'true' },
		});
		this.celebrationEl = overlay;

		for (let index = 0; index < 108; index += 1) {
			const classes = [
				'snowflake-method-confetti',
				`is-position-${Math.floor(Math.random() * 18)}`,
				`is-color-${index % 8}`,
				`is-timing-${Math.floor(Math.random() * 12)}`,
				`is-drift-${Math.floor(Math.random() * 9)}`,
			];
			if (index % 4 === 0) classes.push('is-round');
			overlay.createSpan({
				cls: classes,
			});
		}

		for (let burstIndex = 0; burstIndex < 7; burstIndex += 1) {
			const sparkCount = 30 + (burstIndex % 3) * 3;
			for (let index = 0; index < sparkCount; index += 1) {
				const ray =
					(Math.round(
						(index / sparkCount) * 36 + (Math.random() - 0.5) * 1.2,
					) +
					36) %
					36;
				overlay.createSpan({
					cls: [
						'snowflake-method-firework-spark',
						`is-burst-${burstIndex}`,
						`is-ray-${ray}`,
						`is-color-${(burstIndex + index) % 8}`,
						`is-distance-${Math.floor(Math.random() * 6)}`,
						`is-gravity-${Math.floor(Math.random() * 5)}`,
						`is-timing-${Math.floor(Math.random() * 5)}`,
					],
				});
			}
		}

		const viewWindow = this.contentEl.win;
		this.celebrationWindow = viewWindow;
		this.celebrationTimer = viewWindow.setTimeout(() => {
			this.clearCertificateCelebration();
		}, 4600);
	}

	private clearCertificateCelebration(): void {
		if (
			this.celebrationDelayTimer !== null &&
			this.celebrationDelayWindow !== null
		) {
			this.celebrationDelayWindow.clearTimeout(this.celebrationDelayTimer);
			this.celebrationDelayTimer = null;
		}
		this.celebrationDelayWindow = null;
		if (this.celebrationTimer !== null && this.celebrationWindow !== null) {
			this.celebrationWindow.clearTimeout(this.celebrationTimer);
			this.celebrationTimer = null;
		}
		this.celebrationWindow = null;
		this.celebrationEl?.remove();
		this.celebrationEl = null;
	}

	private getStepHealthIssues(
		model: ProjectDashboardModel,
		step: StepId,
	): ManagedSectionIssueViewModel[] {
		const structureIssues = model.structureIssues.filter((issue) =>
			issue.stepIds.includes(step),
		);
		const artifactIssues = model.steps.find((candidate) => candidate.id === step)
			?.healthIssues;
		if (artifactIssues !== undefined && artifactIssues.length > 0) {
			return [...structureIssues, ...artifactIssues];
		}
		if (step === 3 || step === 5 || step === 7) {
			return [
				...structureIssues,
				...model.characters.flatMap((character) => character.healthIssues),
			];
		}
		if (step === 8 || step === 9) {
			return [
				...structureIssues,
				...model.scenes.flatMap((scene) => scene.healthIssues),
			];
		}
		return structureIssues;
	}

	private renderManagedSectionIssues(
		panel: HTMLElement,
		issues: readonly ManagedSectionIssueViewModel[],
	): void {
		const callout = panel.createDiv({
			cls: 'snowflake-method-repair-callout',
			attr: { role: 'alert' },
		});
		const icon = callout.createSpan({
			cls: 'snowflake-method-repair-callout-icon',
			attr: { 'aria-hidden': 'true' },
		});
		setIcon(icon, 'triangle-alert');
		const copy = callout.createDiv({
			cls: 'snowflake-method-repair-callout-copy',
		});
		const hasStructureIssue = issues.some((issue) => issue.kind === 'structure');
		copy.createEl('h3', { text: this.t('projectStructure.damagedTitle') });
		copy.createEl('p', {
			text: this.t(
				hasStructureIssue
					? 'projectHealth.dashboardStructureSummary'
					: 'projectHealth.dashboardSectionSummary',
			),
		});
		const actions = callout.createDiv({
			cls: 'snowflake-method-repair-callout-actions',
		});
		const repair = actions.createEl('button', {
			text: this.t('actions.repair'),
			attr: { type: 'button' },
		});
		repair.addEventListener('click', () => {
			void this.runAndRefresh(async () => {
				const report = await this.host.checkCurrentProject();
				this.showRepairReport(report);
			});
		});
	}

	private showRepairReport(
		report: Awaited<ReturnType<DashboardHost['checkCurrentProject']>>,
	): void {
		new RepairReportModal(
			this.app,
			this.t,
			report,
			(path, sectionId) =>
				this.host.openManagedFile(path, sectionId ?? undefined),
			async (entry) => {
				await this.host.repairMissingStructureItem(
					entry.path,
					entry.repairField ?? undefined,
					entry.repairCode ?? undefined,
				);
				await this.refresh();
				return this.host.checkCurrentProject();
			},
			async (memberId) => {
				await this.editMemberById(memberId);
				await this.refresh();
				return this.host.checkCurrentProject();
			},
		).open();
	}

	/**
	 * Opens the form of whichever member a report row is about. Public because
	 * the same report opens from the command palette, where the plugin has the
	 * issues but not the model these forms are filled from.
	 */
	async editMemberById(memberId: string): Promise<void> {
		const model = this.renderedModel;
		if (model === undefined || model === null || model.readOnly) return;
		const scene = model.scenes.find((candidate) => candidate.id === memberId);
		const character = model.characters.find(
			(candidate) => candidate.id === memberId,
		);
		const entity = model.worldbuildingKinds.flatMap((descriptor) =>
			kindEntities(model, descriptor.id),
		).find((candidate) => candidate.id === memberId);
		const member = scene ?? character ?? entity;
		if (member === undefined || member.readOnly || member.healthIssues.some((issue) => issue.blocking)) return;
		const form =
			scene !== undefined
				? await this.openSceneEditor(model, scene)
				: character !== undefined
					? await this.openCharacterEditor(model, character)
					: entity !== undefined
						? await this.openEntityEditor(model, entity)
						: null;
		if (form === null) return;
		await whenClosed(form);
	}

	/** The character form shared with surfaces that display a character link. */
	async openCharacterForm(id: string, onSaved?: () => void): Promise<void> {
		// Forms need fresh fields and revisions, without rebuilding the dashboard
		// behind the surface that requested them.
		const requestedProject = this.projectPath;
		if (requestedProject === null) return;
		const model = await this.host.loadDashboardModel(requestedProject);
		if (this.projectPath !== requestedProject) return;
		if (model === null || model.readOnly) return;
		const character = model.characters.find((candidate) => candidate.id === id);
		if (
			character === undefined ||
			character.readOnly ||
			character.healthIssues.some((issue) => issue.blocking)
		) return;
		const form = await this.openCharacterEditor(model, character, async () => {
			this.queueRefreshWhenShown();
			onSaved?.();
		});
		await whenClosed(form);
	}

	/**
	 * One member's form opened on a relationship's card, for the graph's
	 * line: the holder found afresh, since the picture may be older than the
	 * notes, and the card by the record's place among them. False where the
	 * member is gone or cannot be written, so the asker can say so.
	 */
	async openRelationship(source: { group: GraphMemberGroup; id: string }, record: number): Promise<boolean> {
		const requestedProject = this.projectPath;
		if (requestedProject === null) return false;
		const model = await this.host.loadDashboardModel(requestedProject);
		if (this.projectPath !== requestedProject) return false;
		if (model === null || model.readOnly) return false;
		const form = await this.openMemberEditor(model, source, async () => {
			this.queueRefreshWhenShown();
		});
		if (form === null) return false;
		form.revealRelationships(record);
		await whenClosed(form);
		return true;
	}

	/**
	 * One member's form for a surface that knows the member by its note
	 * alone: the menu over a mention, in the manuscript and in a note. The
	 * member is found afresh, since the page that named it may be older than
	 * the notes. False where the note is no member's any more, or a member
	 * not to be written, so the asker can say so.
	 */
	async openMemberFormAtPath(path: string): Promise<boolean> {
		const requestedProject = this.projectPath;
		if (requestedProject === null) return false;
		const model = await this.host.loadDashboardModel(requestedProject);
		if (this.projectPath !== requestedProject) return false;
		if (model === null || model.readOnly) return false;
		const source = memberAtPath(model, path);
		if (source === null) return false;
		const form = await this.openMemberEditor(model, source, async () => {
			this.queueRefreshWhenShown();
		});
		if (form === null) return false;
		await whenClosed(form);
		return true;
	}

	/** A member's own editor by its group, as the dashboard opens it; null for one gone or not to be written. */
	private openMemberEditor(
		model: ProjectDashboardModel,
		source: { group: GraphMemberGroup; id: string },
		afterSave: () => Promise<void>,
	): Promise<CreateCharacterModal | CreateSceneModal | EntityFormModal | null> {
		const writable = (member: { readOnly: boolean; healthIssues: readonly { blocking: boolean }[] }): boolean =>
			!member.readOnly && !member.healthIssues.some((issue) => issue.blocking);
		switch (source.group) {
			case 'character': {
				const character = model.characters.find((candidate) => candidate.id === source.id);
				if (character === undefined || !writable(character)) return Promise.resolve(null);
				return this.openCharacterEditor(model, character, afterSave);
			}
			case 'scene': {
				const scene = model.scenes.find((candidate) => candidate.id === source.id);
				if (scene === undefined || !writable(scene)) return Promise.resolve(null);
				return this.openSceneEditor(model, scene, undefined, afterSave);
			}
			case 'worldbuilding': {
				const entity = Object.values(model.worldbuilding)
					.flat()
					.find((candidate) => candidate.id === source.id);
				if (entity === undefined || !writable(entity)) return Promise.resolve(null);
				return this.openEntityEditor(model, entity, afterSave);
			}
		}
	}

	/**
	 * The scene form, opened for another surface: the corkboard,
	 * which has no form context of its own. Resolves once the modal has
	 * closed, with the scene a create made, so the caller can show it.
	 */
	async openSceneForm(intent: SceneFormIntent, onSaved?: () => void): Promise<string | null> {
		// Only form data is needed here. The requesting board refreshes itself
		// after a write, and a hidden dashboard catches up when it is shown.
		const requestedProject = this.projectPath;
		if (requestedProject === null) return null;
		const model = await this.host.loadDashboardModel(requestedProject);
		if (this.projectPath !== requestedProject) return null;
		if (model === null || model.readOnly) return null;
		const saved = (): void => {
			this.queueRefreshWhenShown();
			onSaved?.();
		};
		const made = { id: null as string | null };
		const remember = (id: string): void => {
			made.id = id;
			saved();
		};
		let form: Modal | null;
		if (intent.mode === 'edit') {
			const scene = model.scenes.find(
				(candidate) => candidate.id === intent.id,
			);
			form =
				scene === undefined || scene.readOnly || scene.healthIssues.some((issue) => issue.blocking)
					? null : await this.openSceneEditor(model, scene, intent.section, async () => { saved(); });
		} else if (intent.afterIndex === null) {
			form = await this.openCreateScene(model, remember, false, async () => { saved(); });
		} else {
			form = await this.insertSceneAfter(model, intent.afterIndex, remember, false, async () => { saved(); });
		}
		if (form === null) return null;
		await whenClosed(form);
		return made.id;
	}

	/**
	 * A note made for another surface's field that named it and found it
	 * missing, as a field of the forms here makes one: from the name alone,
	 * or through its form with the name filled in, as the author chose.
	 * Resolves with the note's id and name, or null where nothing was made.
	 */
	async createMemberFromField(group: EntityGroupId, name: string): Promise<{ id: string; name: string } | null> {
		const requestedProject = this.projectPath;
		if (requestedProject === null) return null;
		const model = await this.host.loadDashboardModel(requestedProject);
		if (this.projectPath !== requestedProject) return null;
		if (model === null || model.readOnly) return null;
		const made = await this.createInGroup(model, group, name, undefined, async () => {
			this.queueRefreshWhenShown();
		});
		if (made === null) return null;
		// The field names the note by its path; the asker places it by its id, read from the project as it stands now.
		const fresh = await this.host.loadDashboardModel(requestedProject);
		if (fresh === null) return null;
		const noteKey = (path: string): string => path.replace(/\.md$/u, '');
		const key = noteKey(made.value);
		const note = [
			...fresh.characters,
			...fresh.scenes,
			...Object.values(fresh.worldbuilding).flat(),
		].find((candidate) => noteKey(candidate.path) === key);
		return note === undefined ? null : { id: note.id, name: made.label };
	}

	/**
	 * The create form of one kind for another surface, opened with the name it
	 * hands in: the manuscript's menu, which makes a note from words selected
	 * there. Always the form, whatever a field would do, since the author
	 * asked for it. Resolves with whether a note was made.
	 */
	async createMemberThroughForm(kind: EntityKindId, name: string): Promise<boolean> {
		const requestedProject = this.projectPath;
		if (requestedProject === null) return false;
		const model = await this.host.loadDashboardModel(requestedProject);
		if (this.projectPath !== requestedProject) return false;
		if (model === null || model.readOnly) return false;
		const made = await this.createInGroupThroughForm(model, kind, name, undefined, async () => {
			this.queueRefreshWhenShown();
		});
		return made !== null;
	}

	/**
	 * The worldbuilding form for another surface, as `openSceneForm` is: one
	 * note's editor, opened on its description when asked, or the create form
	 * of a kind with what the asker knows preset. Resolves when the modal is
	 * done with, with the id a create made.
	 */
	async openEntityForm(intent: EntityFormIntent, onSaved?: () => void): Promise<string | null> {
		const requestedProject = this.projectPath;
		if (requestedProject === null) return null;
		const model = await this.host.loadDashboardModel(requestedProject);
		if (this.projectPath !== requestedProject) return null;
		if (model === null || model.readOnly) return null;
		const saved = (): void => {
			this.queueRefreshWhenShown();
			onSaved?.();
		};
		if (intent.mode === 'edit') {
			const entity = Object.values(model.worldbuilding)
				.flat()
				.find((candidate) => candidate.id === intent.id);
			if (
				entity === undefined || entity.readOnly ||
				entity.healthIssues.some((issue) => issue.blocking)
			) {
				return null;
			}
			const form = await this.openEntityEditor(model, entity, async () => { saved(); });
			if (intent.section === 'description') form.revealDescription();
			await whenClosed(form);
			return null;
		}
		const kind = intent.kind;
		const context = await this.memberFormContext(model, kind, model.path, async () => { saved(); });
		const made = { id: null as string | null };
		await promptForNewEntity(
			this.app,
			this.t,
			kind,
			kindEntities(model, kind).map((entity) => entity.name),
			context,
			intent.preset ?? {},
			async (request) => {
				const entity = await this.host.createEntity(request, model.path);
				// Made at the end, then walked back to where the asker wants it, as a scene is.
				const afterIndex = intent.afterIndex ?? null;
				if (afterIndex !== null) await this.host.reorderEntity(kind, entity.id, afterIndex + 1, model.path);
				made.id = entity.id;
				saved();
				return { value: entity.path, label: request.name };
			},
		);
		return made.id;
	}

	/**
	 * The character create form for another surface, as `openSceneForm` makes
	 * a scene: at the end of the cast, or walked back to after the index.
	 * Resolves when the modal closes, with the id of the character made.
	 */
	async openCreateCharacterForm(afterIndex: number | null, onSaved?: () => void): Promise<string | null> {
		const requestedProject = this.projectPath;
		if (requestedProject === null) return null;
		const model = await this.host.loadDashboardModel(requestedProject);
		if (this.projectPath !== requestedProject) return null;
		if (model === null || model.readOnly) return null;
		const saved = (): void => {
			this.queueRefreshWhenShown();
			onSaved?.();
		};
		const made = { id: null as string | null };
		const context = await this.memberFormContext(model, 'character', model.path, async () => { saved(); });
		const form = new CreateCharacterModal(
			this.app,
			this.t,
			model.characters.map((character) => character.name),
			async (request) => {
				const created = await this.host.createCharacter(request, model.path);
				if (afterIndex !== null) await this.host.reorderCharacter(created.id, afterIndex + 1, model.path);
				made.id = created.id;
				saved();
			},
			undefined,
			undefined,
			context,
		);
		form.open();
		await whenClosed(form);
		return made.id;
	}

	/**
	 * The name as the project stores it, marked when the note it belongs to no
	 * longer carries it. The same warm colour a point of view that names nobody
	 * gets: in both, the table is showing a name the Vault does not agree with.
	 */
	/**
	 * What a member row leads with: the name, and under it what else it goes by
	 * and how far along it is. One block inside the cell, so the card layout a
	 * narrow pane switches to still has a single thing to put beside the label.
	 */
	private renderMemberNameCell(
		cell: HTMLElement,
		member: {
			name: string;
			damaged: boolean;
			/** What the project reports about this note, a sentence to a problem. */
			warnings: readonly string[];
			aliases: readonly string[];
			/** The member's own facts, one to a line, where its kind has any. */
			details?: readonly MemberFact[];
			progressStatus: ProgressStatus | null;
		},
	): void {
		// The name is the one thing every row shows, so it is where a row says
		// that something about its note needs looking at.
		const troubles = [
			...member.warnings,
			...(member.damaged ? [this.t('editor.managedSection.damagedTitle')] : []),
		];
		setTooltip(cell, [member.name, ...troubles].join('\n'));
		const block = cell.createDiv({ cls: 'snowflake-method-member-name-cell' });
		const line = block.createDiv({ cls: 'snowflake-method-member-name-line' });
		this.renderTableName(line, member.name, troubles);
		// Quieter than the name, and each on a line of its own beneath it: what
		// else it goes by, what it is, then how far along it is.
		if (member.aliases.length > 0) {
			const aliases = member.aliases.join(', ');
			const aliasEl = block.createDiv({
				cls: 'snowflake-method-member-aliases',
				text: aliases,
			});
			setTooltip(aliasEl, `${this.t('form.aliases')}: ${aliases}`);
		}
		for (const fact of member.details ?? []) {
			if (fact.text.length === 0) continue;
			const detail = block.createDiv({ cls: 'snowflake-method-member-detail' });
			// A fact whose note is gone has nothing left to show, so it shows that:
			// the same three marks a point of view nobody answers to gets.
			if (fact.missing) {
				const label = this.t('table.referenceMissing', { name: fact.text });
				detail.createSpan({
					cls: 'snowflake-method-table-missing-reference',
					text: MISSING_REFERENCE_TEXT,
					attr: { 'aria-label': label },
				});
				setTooltip(detail, label);
				continue;
			}
			detail.setText(fact.text);
			setTooltip(detail, fact.text);
		}
		// A line on every row of every table, and one the note's own form both
		// sets and shows: written here only where it is asked for.
		if (member.progressStatus !== null && this.host.showsTableProgressStatus()) {
			block.createDiv({
				cls:
					'snowflake-method-entity-status snowflake-method-member-status ' +
					`is-${member.progressStatus}`,
				text: this.t(`status.${member.progressStatus}`),
			});
		}
	}

	/**
	 * A name, and what the project reports about it: the warn colour and, beside
	 * it, the mark that says the same thing without asking anyone to see colour.
	 * Both belong to the name itself — a name marked in one list and only tinted
	 * in another reads as two different states of the same note.
	 */
	private renderTableName(
		cell: HTMLElement,
		name: string,
		troubles: readonly string[],
	): void {
		if (troubles.length === 0) {
			cell.createSpan({ text: name });
			return;
		}
		const reported = troubles.join('\n');
		cell.createSpan({
			cls: 'snowflake-method-table-missing-reference',
			text: name,
			attr: { 'aria-label': reported },
		});
		const warning = cell.createSpan({
			cls: 'snowflake-method-table-health-warning',
			attr: { 'aria-label': reported },
		});
		setIcon(warning, 'triangle-alert');
	}

	/**
	 * Everything a row can be asked to do, behind one button at the end of its
	 * last cell — no column of its own, and nothing on show until the row is
	 * pointed at or reached by the keyboard. The actions used to stand as
	 * buttons in a column that cost the table its widest one to say what a
	 * press says when it is asked, and left deleting a note a slip of the hand
	 * away. The menu is the one the vocabulary rows carry, so a row reads the
	 * same wherever the dashboard puts one.
	 */
	private renderRowMenu(
		cell: HTMLElement,
		name: string,
		build: (menu: Menu) => void,
	): void {
		const more = cell.createEl('button', {
			cls: 'clickable-icon snowflake-method-table-more',
			attr: {
				type: 'button',
				'aria-haspopup': 'menu',
				'aria-label': this.t('table.options', { name }),
			},
		});
		setIcon(more, 'ellipsis');
		more.addEventListener('click', (event) => {
			const menu = new Menu();
			menu.setParentElement(more);
			build(menu);
			menu.showAtMouseEvent(event);
		});
	}

	/**
	 * A row's actions, in whichever of the two shapes the author asked for: a
	 * column of buttons — the action the step is for, a menu beside it, and
	 * felling at the end — or one menu at the end of the row's last cell, which
	 * gives the table back the widest column it had. Both offer the same things;
	 * only the column keeps felling on show, which is why it is a choice.
	 */
	private renderRowActions(
		row: HTMLElement,
		textCell: HTMLElement,
		member: {
			name: string;
			/** The action the column puts on its button, first in the menu too. */
			primaryLabel: string;
			primary: () => void;
			primaryDisabled: boolean;
			/** Edit, open and ordering, in the order this step wants them. */
			items: (menu: Menu) => void;
			remove: () => void;
			removeDisabled: boolean;
		},
	): void {
		if (!this.host.showsTableActionsColumn()) {
			this.renderRowMenu(textCell, member.name, (menu) => {
				member.items(menu);
				menu.addSeparator();
				menu.addItem((item) =>
					item
						.setTitle(this.t('actions.delete'))
						.setIcon('trash')
						.setWarning(true)
						.setDisabled(member.removeDisabled)
						.onClick(member.remove),
				);
			});
			return;
		}
		const cell = row.createEl('td', {
			attr: { 'data-label': this.t('table.actions') },
		});
		const group = cell.createDiv({ cls: 'snowflake-method-table-actions' });
		// No felling in this menu: that is the button beside it.
		renderSplitButton(group, {
			primary: {
				cls: 'snowflake-method-character-edit',
				label: member.primaryLabel,
				disabled: member.primaryDisabled,
				run: member.primary,
			},
			menuLabel: this.t('table.actions'),
			items: member.items,
		});
		const remove = group.createEl('button', {
			cls: 'snowflake-method-character-delete',
			text: this.t('actions.delete'),
			attr: { type: 'button' },
		});
		remove.disabled = member.removeDisabled;
		remove.addEventListener('click', member.remove);
	}

	/** The columns a member table is laid by, the actions one where it is shown. */
	private tableColumnClasses(): string[] {
		return this.host.showsTableActionsColumn()
			? [...MEMBER_COLUMN_CLASSES, ACTIONS_COLUMN_CLASS]
			: [...MEMBER_COLUMN_CLASSES];
	}

	/**
	 * What the project reports about one note, as sentences. The rows show them
	 * on the name; the health pane shows the same sentences with what to do.
	 */
	private memberWarnings(
		model: ProjectDashboardModel,
		path: string,
	): string[] {
		// Damage only: an offer the report lists must not light a member red.
		return model.structureIssues
			.filter((issue) => issue.blocking && issue.path === path)
			.map((issue) => issue.message);
	}

	private renderStepDescription(
		panel: HTMLElement,
		step: StepViewModel,
		projectComplete: boolean,
	): void {
		const descriptionHost =
			step.id === 10
				? panel.createDiv({ cls: 'snowflake-method-step-ten-description-row' })
				: panel;
		const description = descriptionHost.createEl('p', {
			cls: 'snowflake-method-step-description',
		});
		if (step.id !== 10) {
			// Freeform mode says what the list is rather than what the step is
			// for, in a sentence of its own: cutting the step's description at
			// its line break would leave the copy at the mercy of where a
			// translator chose to wrap it.
			description.setText(
				this.freeformMode && isFreeformStep(step.id)
					? this.t(
							step.id === 7
								? 'freeform.characterDescription'
								: 'freeform.sceneDescription',
						)
					: step.description,
			);
			return;
		}
		const [opening, ...emphasisParts] = step.description.split('\n');
		description.createSpan({ text: opening });
		const emphasis = emphasisParts.join('\n');
		if (emphasis.length > 0) {
			description.createEl('br');
			description.createSpan({
				cls: 'snowflake-method-step-description-emphasis',
				text: emphasis,
			});
		}
		if (projectComplete) {
			const label = this.t('step10.certificate');
			const certificateSlot = descriptionHost.createDiv({
				cls: 'snowflake-method-certificate-slot',
			});
			const certificate = certificateSlot.createDiv({
				cls: 'snowflake-method-certificate',
				attr: { role: 'img', 'aria-label': label},
			});
			setIcon(certificate, 'badge-check');
		}
	}

	private renderStepHeader(
		panel: HTMLElement,
		step: StepViewModel,
		readOnly: boolean,
		prerequisitesComplete: boolean,
	): void {
		const header = panel.createDiv({ cls: 'snowflake-method-panel-header' });
		const title = header.createDiv({ cls: 'snowflake-method-panel-title' });
		// In freeform mode the pane is not a numbered step with a status to
		// move: just the members it lists, named for what they are.
		if (this.freeformMode && isFreeformStep(step.id)) {
			title.createEl('h2', {
				text: this.t(step.id === 7 ? 'freeform.character' : 'freeform.scene'),
			});
			return;
		}
		title.createEl('h2', {
			text: this.t('steps.titleFormat', {
				number: this.t(`steps.number.${step.id}`),
				title: step.title,
			}),
		});
		const status = header.createEl('select', {
			cls: 'dropdown snowflake-method-status-select',
			attr: { 'aria-label': this.t('status.label') },
		});
		const statuses: StepStatus[] =
			step.id === 10
				? ['not-started', 'complete']
				: ['not-started', 'in-progress', 'in-revision', 'complete'];
		if (step.id === 9) statuses.push('skipped');
		for (const value of statuses) {
			const option = status.createEl('option', {
				value,
				text: this.t(`status.${value}`),
			});
			if (value === 'complete' || value === 'skipped') {
				option.disabled = !prerequisitesComplete;
			}
			option.selected = step.status === value;
		}
		status.disabled = readOnly;
		status.addEventListener('change', () => {
			void this.saveAndRefresh(() =>
				this.host.setStepStatus(step.id, status.value as StepStatus),
			);
		});
	}

	private renderOneSentenceSummary(
		panel: HTMLElement,
		model: ProjectDashboardModel,
		readOnly: boolean,
	): void {
		// The summary box takes the column, as the synopsis boxes do.
		panel.addClass('snowflake-method-filling-panel');
		const draftKey = `${model.projectId}:1`;
		const draft = this.stepDrafts.get(draftKey);
		const fields = draft?.fields ?? model.stepFields[1] ?? {};
		const fieldReadOnly = readOnly || this.stepHeld(draftKey);
		const inputs = new Map<
			StepOneSectionId,
			HTMLInputElement | ProseBox
		>();
		const audience = panel.createEl('section', {
			cls: 'snowflake-method-guided-section',
		});
		const audienceHeader = audience.createDiv({
			cls: 'snowflake-method-guided-section-header',
		});
		const audienceIcon = audienceHeader.createSpan({
			cls: 'snowflake-method-guided-section-icon',
		});
		setIcon(audienceIcon, 'users');
		audienceHeader.createEl('h3', {
			text: this.t('step1.targetReaders.title'),
		});
		audience.createEl('p', {
			text: this.t('step1.targetReaders.intro'),
		});
		const questions = this.createDisclosure(
			audience,
			'1:target-readers',
			'snowflake-method-guided-details',
		);
		const questionsSummary = questions.createEl('summary');
		questionsSummary.createSpan({
			text: this.t('step1.targetReaders.questions'),
		});
		questionsSummary.createSpan({
			cls: 'snowflake-method-status',
			text: this.t('common.recommended'),
		});
		const questionFields = questions.createDiv({
			cls: 'snowflake-method-question-fields',
		});
		inputs.set(
			'genre',
			this.addTextInputField(
				questionFields,
				this.t('fields.genre'),
				fields.genre ?? '',
				fieldReadOnly,
			),
		);
		const genre = inputs.get('genre');
		const genreField = genre instanceof HTMLInputElement ? genre.parentElement : null;
		genreField?.addClass('snowflake-method-question-field-wide');
		const reasonsField = questionFields.createDiv({
			cls: 'snowflake-method-field snowflake-method-question-field-wide snowflake-method-audience-reasons-field',
		});
		reasonsField.createEl('label', {
			text: this.t('fields.audienceAppeal'),
		});
		const reasonsInput = new ProseBox(reasonsField, {
			cls: 'snowflake-method-audience-reasons-input',
			label: this.t('fields.audienceAppeal'),
			placeholder: this.t('fields.audienceReasonsPlaceholder'),
			value: fields['audience-reason-1'] ?? '',
			disabled: fieldReadOnly,
		});
		inputs.set('audience-reason-1', reasonsInput);

		const writingHints = this.createDisclosure(
			panel,
			'1:hints',
			'snowflake-method-writing-hints',
		);
		const hintsSummary = writingHints.createEl('summary');
		const hintsIcon = hintsSummary.createSpan({
			cls: 'snowflake-method-writing-hints-icon',
		});
		setIcon(hintsIcon, 'lightbulb');
		hintsSummary.createSpan({ text: this.t('step1.hints.title') });
		const hintsList = writingHints.createEl('ol');
		for (const key of [
			'step1.hints.shorter',
			'step1.hints.characters',
			'step1.hints.pictures',
			'step1.hints.imagination',
			'step1.hints.revision',
		]) {
			const item = hintsList.createEl('li', { text: this.t(key) });
			if (
				key === 'step1.hints.imagination' ||
				key === 'step1.hints.revision'
			) {
				item.addClass('snowflake-method-hint-emphasis');
			}
		}

		const oneSentenceSummaryField = panel.createDiv({
			cls: 'snowflake-method-field snowflake-method-one-sentence-summary-field',
		});
		const textarea = new ProseBox(oneSentenceSummaryField, {
			cls: 'snowflake-method-one-sentence-summary-input',
			label: this.t('fields.oneSentenceSummary'),
			placeholder: this.t('fields.oneSentenceSummaryPlaceholder'),
			value: fields['one-sentence-summary'] ?? '',
			disabled: fieldReadOnly,
		});
		inputs.set('one-sentence-summary', textarea);
		const countSummary = this.addLengthHint(panel, textarea);
		const candidateTitles = this.createDisclosure(
			panel,
			'1:candidate-titles',
			'snowflake-method-guided-section snowflake-method-optional-section',
			([1, 2, 3, 4, 5, 6] as const).some(
				(number) => (fields[`candidate-title-${number}`] ?? '').length > 0,
			),
		);
		const candidateSummary = candidateTitles.createEl('summary');
		candidateSummary.createSpan({
			text: this.t('step1.candidateTitles.title'),
		});
		candidateSummary.createSpan({
			cls: 'snowflake-method-status',
			text: this.t('common.optional'),
		});
		candidateTitles.createEl('p', {
			text: this.t('step1.candidateTitles.description'),
		});
		const titleFields = candidateTitles.createDiv({
			cls: 'snowflake-method-candidate-title-fields',
		});
		for (const number of [1, 2, 3, 4, 5, 6] as const) {
			const id = `candidate-title-${number}` as const;
			inputs.set(
				id,
				this.addTextInputField(
					titleFields,
					this.t('fields.candidateTitle', { number }),
					fields[id] ?? '',
					fieldReadOnly,
				),
			);
		}

		const collectFields = (): StepFields =>
			Object.fromEntries(
				STEP_ONE_SECTION_IDS.map((id) => [
					id,
					inputs.get(id)?.value ?? fields[id] ?? '',
				]),
			);
		const rememberDraft = (): void => {
			const activeDraft = this.stepDrafts.get(draftKey);
			const typed = collectFields();
			this.stepDrafts.set(draftKey, {
				fields: typed,
				expectedRevision:
					activeDraft?.expectedRevision ??
					draft?.expectedRevision ??
					model.stepRevisions[1] ??
					'',
			});
			this.showStepDraft(draftKey, typed);
		};
		for (const input of inputs.values()) {
			(input instanceof ProseBox ? input.el : input).addEventListener(
				'input',
				rememberDraft,
			);
		}
		const save = this.addSaveAndOpenActions(
			panel,
			1,
			fieldReadOnly,
			async () => {
				const activeDraft = this.stepDrafts.get(draftKey);
				await this.saveHeld(draftKey, () =>
					this.host.saveStepFields(
						1,
						collectFields(),
						activeDraft?.expectedRevision ?? model.stepRevisions[1] ?? '',
					),
				);
			},
			draftKey,
		);
		this.drewStepPanel(draftKey, { view: this, boxes: inputs, save, readOnly, recount: countSummary });
	}

	private renderOneParagraphSummary(
		panel: HTMLElement,
		model: ProjectDashboardModel,
		readOnly: boolean,
	): void {
		// The summary box takes the column, as the synopsis boxes do.
		panel.addClass('snowflake-method-filling-panel');
		const draftKey = `${model.projectId}:2`;
		const draft = this.stepDrafts.get(draftKey);
		const current = draft?.fields ?? model.stepFields[2] ?? {};
		const fieldReadOnly = readOnly || this.stepHeld(draftKey);
		const paragraphSectionId = STEP_TWO_SECTION_IDS[0];
		const descriptionSectionId = STEP_TWO_SECTION_IDS[1];
		const writingHints = this.createDisclosure(
			panel,
			'2:hints',
			'snowflake-method-writing-hints',
		);
		const hintsSummary = writingHints.createEl('summary');
		const hintsIcon = hintsSummary.createSpan({
			cls: 'snowflake-method-writing-hints-icon',
		});
		setIcon(hintsIcon, 'lightbulb');
		hintsSummary.createSpan({ text: this.t('step2.hints.title') });
		const hintsList = writingHints.createEl('ol');
		for (const key of [
			'step2.hints.structure',
			'step2.hints.sentences',
			'step1.hints.imagination',
			'step1.hints.revision',
		]) {
			const item = hintsList.createEl('li', { text: this.t(key) });
			if (
				key === 'step1.hints.imagination' ||
				key === 'step1.hints.revision'
			) {
				item.addClass('snowflake-method-hint-emphasis');
			}
		}

		const oneSentenceSummary =
			model.stepFields[1]?.['one-sentence-summary'] ?? '';
		this.renderSourceSummary(
			panel,
			'step2.sourceSummary.title',
			'step2.sourceSummary.empty',
			oneSentenceSummary,
		);

		const paragraphField = panel.createDiv({
			cls: 'snowflake-method-field snowflake-method-one-paragraph-summary-field',
		});
		const input = new ProseBox(paragraphField, {
			cls: 'snowflake-method-one-paragraph-summary-input',
			label: this.t('fields.oneParagraphSummary'),
			placeholder: this.t('fields.oneParagraphSummaryPlaceholder'),
			value: current[paragraphSectionId] ?? '',
			disabled: fieldReadOnly,
		});
		const countParagraph = this.addLengthHint(panel, input);

		const description = this.createDisclosure(
			panel,
			'2:description',
			'snowflake-method-guided-section snowflake-method-optional-section snowflake-method-description-section',
			(current[descriptionSectionId] ?? '').length > 0,
		);
		const descriptionSummary = description.createEl('summary');
		descriptionSummary.createSpan({
			text: this.t('step2.description.title'),
		});
		descriptionSummary.createSpan({
			cls: 'snowflake-method-status',
			text: this.t('common.optional'),
		});
		description.createEl('p', {
			text: this.t('step2.description.description'),
		});
		const descriptionField = description.createDiv({
			cls: 'snowflake-method-field snowflake-method-description-field',
		});
		const descriptionInput = new ProseBox(descriptionField, {
			cls: 'snowflake-method-description-input',
			label: this.t('fields.description'),
			placeholder: this.t('fields.descriptionPlaceholder'),
			value: current[descriptionSectionId] ?? '',
			disabled: fieldReadOnly,
		});
		const countDescription = this.addLengthHint(description, descriptionInput);

		const rememberDraft = (): void => {
			const activeDraft = this.stepDrafts.get(draftKey);
			const typed = {
				[paragraphSectionId]: input.value,
				[descriptionSectionId]: descriptionInput.value,
			};
			this.stepDrafts.set(draftKey, {
				fields: typed,
				expectedRevision:
					activeDraft?.expectedRevision ?? model.stepRevisions[2] ?? '',
			});
			this.showStepDraft(draftKey, typed);
		};
		input.el.addEventListener('input', rememberDraft);
		descriptionInput.el.addEventListener('input', rememberDraft);
		const save = this.addSaveAndOpenActions(
			panel,
			2,
			fieldReadOnly,
			async () => {
				const activeDraft = this.stepDrafts.get(draftKey);
				await this.saveHeld(draftKey, () =>
					this.host.saveStepFields(
						2,
						{
							[paragraphSectionId]: input.value,
							[descriptionSectionId]: descriptionInput.value,
						},
						activeDraft?.expectedRevision ?? model.stepRevisions[2] ?? '',
					),
				);
			},
			draftKey,
		);
		this.drewStepPanel(draftKey, {
			view: this,
			boxes: new Map([
				[paragraphSectionId, input],
				[descriptionSectionId, descriptionInput],
			]),
			save,
			readOnly,
			recount: () => {
				countParagraph();
				countDescription();
			},
		});
	}

	/**
	 * Every collection opens the visualization workspace, with every
	 * visualization and its base in the menu: the scene steps bring the tab
	 * forward as it last stood, the character steps and the worldbuilding
	 * kinds open the corkboard on the view that is theirs. On a phone, where
	 * the workspace is not offered, each opens its base directly. Existing
	 * views remain available on read-only projects; only writing a base is
	 * refused.
	 */
	private renderOpenBase(
		actions: HTMLElement,
		id: ProjectBaseChoice,
		model: ProjectDashboardModel,
	): void {
		const scenes = id === 'scenes';
		const workspace = !isPhoneBody(this.contentEl.doc);
		// The corkboard view a collection lands on: the characters' own, and a
		// kind's the view named after it. The scenes bring the board as it stands.
		const landing: CorkboardView | undefined =
			scenes ? undefined : id === 'characters' ? CORKBOARD_CHARACTER_VIEW : id;
		const openBase = (): void => {
			void this.runAndRefresh(() => this.host.openProjectBase(id));
		};
		const addOpenBase = (menu: Menu): void => {
			menu.addItem((item) =>
				item
					.setTitle(this.t('actions.openBase'))
					.setIcon('layout-grid')
					.onClick(openBase),
			);
		};
		const openWorkspace = (visualization?: StoryStructureVisualization): void => {
			void this.runAndRefresh(() =>
				this.host.openStoryStructure(visualization, {
					projectPath: this.projectPath,
					...(landing !== undefined && visualization === familyVisualization('corkboard')
						? { corkboardView: landing }
						: {}),
				}),
			);
		};
		renderSplitButton(actions, {
			cls: 'snowflake-method-base-split-button',
			primary: {
				cls: 'snowflake-method-open-base',
				label: this.t(workspace ? 'actions.openWorkspace' : 'actions.openBase'),
				run: workspace
					? () => openWorkspace(landing === undefined ? undefined : familyVisualization('corkboard'))
					: openBase,
			},
			menuLabel: this.t('table.actions'),
			items: (menu) => {
				if (workspace) {
					const icons: Record<StoryStructureFamily, string> = {
						corkboard: 'layout-dashboard',
						freeform: 'layout-template',
						timeline: 'gantt-chart',
						'beat-sheet': 'list-ordered',
						'relationship-graph': 'git-fork',
					};
					for (const family of STORY_STRUCTURE_FAMILIES) {
						menu.addItem((item) =>
							item
								.setTitle(this.t('actions.openVisualization', {
									view: this.t(`storyStructure.family.${family}`),
								}))
								.setIcon(icons[family])
								.onClick(() => openWorkspace(familyVisualization(family))),
						);
					}
					menu.addSeparator();
					addOpenBase(menu);
				}
				menu.addItem((item) =>
					item
						.setTitle(this.t('actions.restoreBase'))
						.setIcon('rotate-ccw')
						.setDisabled(model.readOnly)
						.onClick(() => {
							new ConfirmRestoreBaseModal(this.app, this.t, (confirmed) => {
								if (!confirmed) return;
								void this.saveAndRefresh(() =>
									this.host.restoreProjectBase(id),
								);
							}).open();
						}),
				);
				if (!workspace) addOpenBase(menu);
			},
		});
	}

	/**
	 * One line among the project-level notices while any writable note was
	 * written by an older release — a member without its generated fields
	 * block, or any managed note still carrying an old schema stamp. It sits
	 * beside the newer-schema warning: both speak about the vault's age, one
	 * looking forward and one back. Informational, never damage: the notes
	 * keep working until their author chooses to update.
	 */
	private renderMigrationCallout(
		panel: HTMLElement,
		model: ProjectDashboardModel,
	): void {
		if (model.outdatedNotes === 0 || model.readOnly) return;
		const callout = panel.createDiv({
			cls: 'snowflake-method-repair-callout snowflake-method-migrate-callout',
			attr: { role: 'status' },
		});
		const icon = callout.createSpan({
			cls: 'snowflake-method-repair-callout-icon',
			attr: { 'aria-hidden': 'true' },
		});
		setIcon(icon, 'refresh-cw');
		const copy = callout.createDiv({
			cls: 'snowflake-method-repair-callout-copy',
		});
		copy.createEl('h3', { text: this.t('migrate.membersTitle') });
		copy.createEl('p', {
			text: this.t('migrate.membersCallout', {
				count: model.outdatedNotes,
			}),
		});
		const action = callout.createEl('button', {
			text: this.t('migrate.membersAction'),
			attr: { type: 'button' },
		});
		action.addEventListener('click', () => {
			action.disabled = true;
			void this.host
				.migrateMemberNotes()
				.then(({ migrated, skipped }) => {
					new Notice(
						this.t('messages.migrateMemberNotesDone', { migrated, skipped }),
					);
				})
				.catch((error: unknown) => {
					action.disabled = false;
					new Notice(
						error instanceof Error ? error.message : this.t('errors.unknown'),
					);
				});
		});
	}

	private renderCharacters(
		panel: HTMLElement,
		model: ProjectDashboardModel,
		step: 3 | 5 | 7,
	): void {
		const actions = panel.createDiv({
			cls: 'snowflake-method-actions snowflake-method-list-actions',
		});
		this.renderOpenBase(actions, 'characters', model);
		const add = actions.createEl('button', {
			cls: 'mod-cta',
			text: this.t('actions.addCharacter'),
			attr: { type: 'button' },
		});
		add.disabled = model.readOnly;
		add.addEventListener('click', () => this.openCreateCharacter(model));

		// The hints are the method coaching its steps; freeform mode reads the
		// pane as a plain member table and leaves them out.
		if (!this.freeformMode) {
			if (step === 5) {
				this.renderWritingHints(
					panel,
					step,
					'step5.hints.title',
					[
						'step5.hints.reorder',
						'step5.hints.openNote',
						'step5.hints.expand',
						'step5.hints.revision',
					],
					['step5.hints.revision'],
				);
			} else if (step === 7) {
				this.renderWritingHints(
					panel,
					step,
					'step7.hints.title',
					[
						'step7.hints.reorder',
						'step7.hints.openNote',
						'step7.hints.contents',
						'step1.hints.imagination',
						'step7.hints.storyDetails',
						'step7.hints.revision',
					],
					['step1.hints.imagination', 'step7.hints.revision'],
				);
			} else {
				this.renderWritingHints(
					panel,
					step,
					'characters.hints.title',
					['characters.hints.reorder', 'characters.hints.revision'],
					['characters.hints.revision'],
				);
			}
		}

		if (model.characters.length === 0) {
			const empty = panel.createEl('p', {
				cls: 'snowflake-method-character-empty',
			});
			const icon = empty.createSpan({
				cls: 'snowflake-method-character-empty-icon',
				attr: { 'aria-hidden': 'true' },
			});
			setIcon(icon, 'triangle-alert');
			empty.createSpan({ text: this.t('characters.empty') });
			return;
		}

		panel.addClass('snowflake-method-member-panel');
		const toolbar = panel.createDiv({ cls: 'snowflake-method-table-toolbar' });
		const search = new SearchComponent(toolbar);
		search.setPlaceholder(this.t('table.searchCharacters'));
		search.setValue(this.characterQuery);
		// The whole category tree, not only the paths characters already carry:
		// a filter is asked before the answer is known, and an empty category is
		// a fair thing to ask about. Fetched beside the render rather than in it,
		// and read live by the list below.
		void this.loadMemberCategories(model, 'character');
		const count = toolbar.createSpan({ cls: 'snowflake-method-table-count' });
		const filterSlot = toolbar.createDiv({
			cls: 'snowflake-method-table-filter',
		});
		// An icon button in Obsidian's own sense: `clickable-icon` is the class
		// its button styling stands aside for, so the funnel is the symbol
		// alone rather than a symbol on a slab.
		const filterButton = filterSlot.createEl('button', {
			cls: 'clickable-icon snowflake-method-filter-button',
			attr: {
				type: 'button',
				'aria-haspopup': 'dialog',
				'aria-expanded': 'false',
				'aria-label': this.t('table.filter'),
			},
		});
		setIcon(filterButton, 'funnel');
		setTooltip(filterButton, this.t('table.filter'));

		const { bodyWrap, body, fitActions } = this.buildTableFrame(
			panel,
			'snowflake-method-character-table',
			[
				this.t('table.order'),
				this.t('table.characterName'),
				this.t('table.category'),
				this.t('table.oneSentenceStoryline'),
			],
		);
		const reorderReadOnly =
			model.readOnly || model.characters.some((character) => character.readOnly);

		let entries: { character: CharacterViewModel; index: number }[] = [];
		const virtual = new VirtualTable({
			scroller: scrollerOf(bodyWrap),
			frame: bodyWrap,
			body,
			columns: this.tableColumnClasses().length,
			estimatedRowHeight: this.characterRowHeight,
			overscan: 8,
			rowKey: (offset) =>
				entries[offset]?.character.id ?? `?${String(offset)}`,
			heights: this.characterHeights,
			renderRow: (rows, offset) => {
				const entry = entries[offset];
				if (entry === undefined) return;
				this.renderCharacterRow(
					rows,
					entry.character,
					entry.index,
					model,
					step,
					reorderReadOnly,
					reorderReadOnly || this.characterListFiltered(),
				);
				fitActions();
			},
			renderTail: (rows) => {
				this.renderAddRow(
					rows,
					this.tableColumnClasses().length,
					this.t('actions.addMoreCharacters'),
					model.readOnly,
					() => this.openCreateCharacter(model),
				);
			},
			onScroll: (top) => {
				this.characterScroll = top;
			},
			onMeasure: (height) => {
				this.characterRowHeight = height;
			},
		});
		this.characterTable = virtual;
		const feed = (resetScroll: boolean): void => {
			// A changed filter makes the old offset point at nothing the eye
			// was on, so the list starts back at its head.
			if (resetScroll) {
				this.characterScroll = virtual.toHead();
			}
			entries = this.characterEntries(model);
			count.setText(
				this.characterListFiltered()
					? this.t('table.filteredCount', {
							shown: entries.length,
							total: model.characters.length,
						})
					: '',
			);
			virtual.setTotal(entries.length);
		};
		search.onChange((value) => {
			this.characterQuery = value;
			feed(true);
		});
		const markFilterButton = (): void => {
			filterButton.toggleClass(
				'is-active',
				this.characterCategoryFilter !== '' ||
					this.characterStatusFilter !== 'all',
			);
		};
		markFilterButton();
		filterButton.addEventListener('click', () => {
			if (this.filterPanel.isOpen()) {
				this.filterPanel.close();
				return;
			}
			this.filterPanel.open(filterButton, this.characterFilterRows(model), () => {
				markFilterButton();
				feed(true);
			});
		});
		feed(false);
		virtual.restore(this.characterScroll);
		virtual.refresh();
	}

	private characterFilterRows(
		model: ProjectDashboardModel,
	): MemberFilterRow[] {
		return [
			progressFilterRow(this.t, this.characterStatusFilter, (next) => {
				this.characterStatusFilter = next;
			}),
			categoryFilterRow(
				this.t,
				this.characterCategoryPaths(model),
				this.characterCategoryFilter,
				(next) => {
					this.characterCategoryFilter = next;
				},
			),
		];
	}

	/**
	 * The dashboard's own funnel popover, lent to a panel: it owns the
	 * pickers' lifetime and the outside-click rules, so every panel asks its
	 * questions in the same box.
	 */
	private lentFilterPopover(): LentFilterPopover {
		return this.filterPanel.lend();
	}


	/**
	 * The frame both member tables share: a header strip and a scrolling body,
	 * as two tables laid by the same fixed columns so they stay aligned. The
	 * split is what keeps the body's scrollbar under the header instead of
	 * running alongside it, and the header follows the body's horizontal
	 * scroll so a narrow pane never shears the columns apart.
	 */
	private buildTableFrame(
		panel: HTMLElement,
		tableCls: string,
		headers: readonly string[],
		// The actions column is the author's choice, so it is the frame that
		// knows whether there is one: the rows fill whichever grid it lays.
		// Member tables lay the member grid; a caller with fewer columns says
		// so here.
		columnClasses: readonly string[] = this.tableColumnClasses(),
	): Pick<TableFrame, 'bodyWrap' | 'body' | 'fitActions'> {
		const actions = this.host.showsTableActionsColumn();
		const shown = actions ? [...headers, this.t('table.actions')] : headers;
		const { bodyWrap, body, fitActions } = buildTableFrame(panel, {
			tableCls: `${tableCls}${actions ? ' has-actions-column' : ''}`,
			columns: columnClasses,
			headers: shown,
		});
		// With no actions column there are no buttons to fit, and the frame is
		// never asked: asked, it would search every row drawn for them.
		return { bodyWrap, body, fitActions: actions ? fitActions : () => undefined };
	}

	private renderCharacterRow(
		body: HTMLElement,
		character: CharacterViewModel,
		index: number,
		model: ProjectDashboardModel,
		step: 3 | 5 | 7,
		reorderReadOnly: boolean,
		dragLocked: boolean,
	): void {
		const characterDamaged = character.healthIssues.some(
			(issue) => issue.blocking,
		);
		const row = body.createEl('tr', {
			attr: { draggable: dragLocked ? 'false' : 'true' },
		});
		row.dataset.characterId = character.id;
		row.toggleClass('has-managed-section-issue', characterDamaged);
		row.createEl('td', {
			text: String(index + 1),
			attr: { 'data-label': this.t('table.order') },
		});
		const nameCell = row.createEl('td', {
			cls: 'snowflake-method-table-primary',
			attr: { 'data-label': this.t('table.characterName') },
		});
		this.renderMemberNameCell(nameCell, {
			name: character.name,
			damaged: characterDamaged,
			warnings: this.memberWarnings(model, character.path),
			aliases: character.aliases,
			progressStatus: character.progressStatus,
		});
		const categoryCell = row.createEl('td', {
			cls: 'snowflake-method-member-categories',
			attr: { 'data-label': this.t('table.category') },
		});
		// Every category the character carries, the role among them, each on a
		// line of its own: they are paths, and paths read badly run together.
		for (const path of character.categoryPaths) {
			categoryCell.createDiv({
				cls: 'snowflake-method-member-category',
				text: path,
			});
		}
		const cell = row.createEl('td', {
			text: character.oneSentenceStoryline,
			attr: { 'data-label': this.t('table.oneSentenceStoryline') },
		});
		const editCharacter = (): void => {
			if (model.readOnly || character.readOnly || characterDamaged) return;
			void this.openCharacterEditor(model, character);
		};
		const openCharacter = (): void => {
			void this.host.openManagedFile(
				character.path,
				primaryManagedSectionForStep(step) ?? undefined,
				managedSectionHighlightsForStep(step),
			);
		};
		// On the steps written in the note itself, opening it is the work, so
		// that is the action the column offers and the menu leads with. In
		// freeform mode the pane is a member table like any kind's, and a
		// table's first offer is the form.
		const opensByDefault = step === 5 || (step === 7 && !this.freeformMode);
		this.renderRowActions(row, cell, {
			name: character.name,
			primaryLabel: this.t(opensByDefault ? 'common.open' : 'actions.edit'),
			primary: opensByDefault ? openCharacter : editCharacter,
			primaryDisabled:
				!opensByDefault &&
				(model.readOnly || character.readOnly || characterDamaged),
			items: (menu) => {
				const addEditItem = (): void => {
					menu.addItem((item) =>
						item
							.setTitle(this.t('actions.edit'))
							.setIcon('pencil')
							.setDisabled(
								model.readOnly || character.readOnly || characterDamaged,
							)
							.onClick(editCharacter),
					);
				};
				const addOpenItem = (): void => {
					menu.addItem((item) =>
						item
							.setTitle(this.t('common.open'))
							.setIcon('file-text')
							.onClick(openCharacter),
					);
				};
				if (opensByDefault) {
					addOpenItem();
					addEditItem();
				} else {
					addEditItem();
					addOpenItem();
				}
				addOrderMenuItems(menu, this.orderMenuDeps(), {
					index,
					total: model.characters.length,
					...(dragLocked ? { up: null, down: null } : listNeighbours(index, model.characters.length)),
					locked: reorderReadOnly,
					readOnly: model.readOnly,
					insertTitle: this.t('table.insertCharacterAfter'),
					options: () =>
						model.characters
							.map((candidate, at) => ({
								id: candidate.id,
								index: at,
								label: `${String(at + 1)}. ${candidate.name}`,
							}))
							.filter((candidate) => candidate.id !== character.id),
					move: (toIndex) => this.host.reorderCharacter(character.id, toIndex, model.path),
					reveal: () => {
						this.revealCharacter(character.id);
					},
					insert: () => {
						this.insertCharacterAfter(model, index);
					},
				});
			},
			remove: () => {
				void this.runAndRefresh(() =>
					this.host.deleteCharacter(character.id, character.revision, model.path),
				);
			},
			removeDisabled: model.readOnly || character.readOnly,
		});
		if (!dragLocked) {
			this.makeRowReorderable(
				row,
				CHARACTER_DRAG_TYPE,
				character.id,
				index,
				(candidate) =>
					model.characters.some((entry) => entry.id === candidate),
				(id, target) => this.host.reorderCharacter(id, target, model.path),
			);
		}
	}

	private renderScenes(
		panel: HTMLElement,
		model: ProjectDashboardModel,
		step: 8 | 9,
	): void {
		reconcileSceneManuscriptFilter(this.sceneFilters, model.manuscriptPaths);
		const actions = panel.createDiv({
			cls: 'snowflake-method-actions snowflake-method-list-actions',
		});
		this.renderOpenBase(actions, 'scenes', model);
		const add = actions.createEl('button', {
			cls: 'mod-cta',
			text: this.t('actions.addScene'),
			attr: { type: 'button' },
		});
		add.disabled = model.readOnly;
		add.addEventListener('click', () => {
			void this.openCreateScene(model);
		});

		// Same as the character lists: freeform mode keeps the table and
		// leaves the method's coaching out.
		if (!this.freeformMode) {
			if (step === 8) {
				this.renderSceneListHints(panel);
			} else {
				this.renderWritingHints(
					panel,
					step,
					'step9.hints.title',
					[
						'step9.hints.reorder',
						'step9.hints.sceneTypes',
						'step1.hints.imagination',
						'step9.hints.revision',
					],
					['step1.hints.imagination', 'step9.hints.revision'],
				);
			}
		}

		if (model.scenes.length === 0) {
			const empty = panel.createEl('p', {
				cls: 'snowflake-method-character-empty',
			});
			const icon = empty.createSpan({
				cls: 'snowflake-method-character-empty-icon',
				attr: { 'aria-hidden': 'true' },
			});
			setIcon(icon, 'triangle-alert');
			empty.createSpan({ text: this.t('scenes.empty') });
			return;
		}

		panel.addClass('snowflake-method-member-panel');
		const toolbar = panel.createDiv({ cls: 'snowflake-method-table-toolbar' });
		const search = new SearchComponent(toolbar);
		search.setPlaceholder(this.t('table.searchScenes'));
		search.setValue(this.sceneQuery);
		void this.loadMemberCategories(model, 'scene');
		void this.loadManuscriptNotes(model);
		reconcileSceneFilters(this.sceneFilters, model);
		const count = toolbar.createSpan({ cls: 'snowflake-method-table-count' });
		const filterSlot = toolbar.createDiv({
			cls: 'snowflake-method-table-filter',
		});
		const filterButton = filterSlot.createEl('button', {
			cls: 'clickable-icon snowflake-method-filter-button',
			attr: {
				type: 'button',
				'aria-haspopup': 'dialog',
				'aria-expanded': 'false',
				'aria-label': this.t('table.filter'),
			},
		});
		setIcon(filterButton, 'funnel');
		setTooltip(filterButton, this.t('table.filter'));

		const { bodyWrap, body, fitActions } = this.buildTableFrame(
			panel,
			'snowflake-method-scene-table',
			['order', 'sceneName', 'scenePov', 'conflict'].map((key) =>
				this.t(`table.${key}`),
			),
		);
		const reorderReadOnly =
			model.readOnly || model.scenes.some((candidate) => candidate.readOnly);

		let entries: { scene: SceneViewModel; index: number }[] = [];
		const shownPositions = new Map<string, number>();
		const virtual = new VirtualTable({
			scroller: scrollerOf(bodyWrap),
			frame: bodyWrap,
			body,
			columns: this.tableColumnClasses().length,
			estimatedRowHeight: this.sceneRowHeight,
			overscan: 8,
			rowKey: (offset) => entries[offset]?.scene.id ?? `?${String(offset)}`,
			heights: this.sceneHeights,
			renderRow: (rows, offset) => {
				const entry = entries[offset];
				if (entry === undefined) return;
				this.renderSceneRow(
					rows,
					entry.scene,
					entry.index,
					model,
					step,
					reorderReadOnly,
					reorderReadOnly ||
						this.sceneQuery.trim().length > 0 ||
						sceneHasNonRangeFilters(this.sceneFilters),
					{
						up: entries[offset - 1]?.index ?? null,
						down: entries[offset + 1]?.index ?? null,
					},
					shownPositions,
				);
				fitActions();
			},
			renderTail: (rows) => {
				this.renderAddRow(
					rows,
					this.tableColumnClasses().length,
					this.t('actions.addMoreScenes'),
					model.readOnly,
					() => {
						void this.openCreateScene(model);
					},
				);
			},
			onScroll: (top) => {
				this.sceneScroll = top;
			},
			onMeasure: (height) => {
				this.sceneRowHeight = height;
			},
		});
		this.sceneTable = virtual;
		const feed = (resetScroll: boolean): void => {
			// A changed filter makes the old offset point at nothing the eye
			// was on, so the list starts back at its head.
			if (resetScroll) {
				this.sceneScroll = virtual.toHead();
			}
			entries = this.sceneEntries(model);
			// Retained virtual rows keep this map in their drop callbacks.
			shownPositions.clear();
			for (const entry of entries) shownPositions.set(entry.scene.id, entry.index);
			count.setText(
				this.sceneListFiltered()
					? this.t('table.filteredCount', {
							shown: entries.length,
							total: model.scenes.length,
						})
					: '',
			);
			virtual.setTotal(entries.length);
		};
		search.onChange((value) => {
			this.sceneQuery = value;
			feed(true);
		});
		const markFilterButton = (): void => {
			filterButton.toggleClass('is-active', sceneFiltered(this.sceneFilters));
		};
		markFilterButton();
		filterButton.addEventListener('click', () => {
			if (this.filterPanel.isOpen()) {
				this.filterPanel.close();
				return;
			}
			this.filterPanel.open(
				filterButton,
				sceneFilterRows(this.t, model, this.sceneFilters, {
					categoryPaths: this.sceneCategoryPaths(model),
					manuscriptNotes: this.manuscriptNotesFor(model),
				}),
				() => {
					markFilterButton();
					feed(true);
				},
			);
		});
		feed(false);
		virtual.restore(this.sceneScroll);
		virtual.refresh();
	}

	private renderSceneRow(
		body: HTMLElement,
		scene: SceneViewModel,
		index: number,
		model: ProjectDashboardModel,
		step: 8 | 9,
		reorderReadOnly: boolean,
		dragLocked: boolean,
		neighbours: { up: number | null; down: number | null },
		shownPositions: ReadonlyMap<string, number>,
	): void {
		const sceneDamaged = scene.healthIssues.some((issue) => issue.blocking);
		const row = body.createEl('tr', {
			attr: { draggable: dragLocked ? 'false' : 'true' },
		});
		row.dataset.sceneId = scene.id;
		row.toggleClass('has-managed-section-issue', sceneDamaged);
		row.createEl('td', {
			text: String(index + 1),
			attr: { 'data-label': this.t('table.order') },
		});
		const titleCell = row.createEl('td', {
			cls: 'snowflake-method-table-primary',
			attr: { 'data-label': this.t('table.sceneName') },
		});
		this.renderMemberNameCell(titleCell, {
			name: scene.title,
			damaged: sceneDamaged,
			warnings: this.memberWarnings(model, scene.path),
			aliases: scene.aliases,
			progressStatus: scene.progressStatus,
		});
		const povCell = row.createEl('td', {
			attr: { 'data-label': this.t('table.scenePov') },
		});
		if (scene.povMissing) {
			const missingLabel = this.t('table.povMissing', {
				name: scene.povName,
			});
			povCell.createSpan({
				cls: 'snowflake-method-table-missing-reference',
				text: MISSING_REFERENCE_TEXT,
				attr: { 'aria-label': missingLabel },
			});
		} else {
			povCell.setText(scene.povName);
		}
		const textCell = row.createEl('td', {
			text: scene.conflict,
			attr: { 'data-label': this.t('table.conflict') },
		});
		const editScene = (): void => {
			if (model.readOnly || scene.readOnly || sceneDamaged) return;
			void this.openSceneEditor(model, scene);
		};
		const openScene = (): void => {
			void this.host.openManagedFile(
				scene.path,
				primaryManagedSectionForStep(step) ?? undefined,
				managedSectionHighlightsForStep(step),
			);
		};
		// The step-9 planning is written in the scene note itself, so that is the
		// step where opening it leads and editing its fields follows.
		const opensByDefault = step === 9;
		this.renderRowActions(row, textCell, {
			name: scene.title,
			primaryLabel: this.t(opensByDefault ? 'common.open' : 'actions.edit'),
			primary: opensByDefault ? openScene : editScene,
			primaryDisabled:
				!opensByDefault && (model.readOnly || scene.readOnly || sceneDamaged),
			items: (menu) => {
				const addEditItem = (): void => {
					menu.addItem((item) =>
						item
							.setTitle(this.t('actions.edit'))
							.setIcon('pencil')
							.setDisabled(model.readOnly || scene.readOnly || sceneDamaged)
							.onClick(editScene),
					);
				};
				const addOpenItem = (): void => {
					menu.addItem((item) =>
						item
							.setTitle(this.t('common.open'))
							.setIcon('file-text')
							.onClick(openScene),
					);
				};
				if (opensByDefault) {
					addOpenItem();
					addEditItem();
				} else {
					addEditItem();
					addOpenItem();
				}
				addOrderMenuItems(menu, this.orderMenuDeps(), {
					index,
					total: model.scenes.length,
					...(dragLocked ? { up: null, down: null } : neighbours),
					locked: reorderReadOnly,
					readOnly: model.readOnly,
					insertTitle: this.t('table.insertSceneAfter'),
					options: () =>
						model.scenes
							.map((candidate, at) => ({
								id: candidate.id,
								index: at,
								label: `${String(at + 1)}. ${candidate.title}`,
							}))
							.filter((candidate) => candidate.id !== scene.id),
					move: (toIndex) => this.host.reorderScene(scene.id, toIndex, model.path),
					reveal: () => {
						this.revealScene(scene.id);
					},
					insert: () => {
						void this.insertSceneAfter(model, index);
					},
				});
			},
			remove: () => {
				void this.runAndRefresh(() =>
					this.host.deleteScene(scene.id, scene.revision, model.path),
				);
			},
			removeDisabled: model.readOnly || scene.readOnly,
		});

		if (!dragLocked) {
			this.makeRowReorderable(
				row,
				SCENE_DRAG_TYPE,
				scene.id,
				index,
				(candidate) => {
					const position = shownPositions.get(candidate);
					if (position === undefined || this.sceneQuery.trim().length > 0 || sceneHasNonRangeFilters(this.sceneFilters)) return false;
					// A filter can change during a drag before its retained row is
					// repainted. Check the two live bounds without filtering notes.
					const { sceneMin, sceneMax } = this.sceneFilters;
					return (sceneMin === null || Math.min(position, index) + 1 >= sceneMin) &&
						(sceneMax === null || Math.max(position, index) + 1 <= sceneMax);
				},
				(id, target) => this.host.reorderScene(id, target, model.path),
			);
		}
	}

	private openCreateCharacter(model: ProjectDashboardModel): void {
		void this.memberFormContext(model, 'character').then((context) => {
			new CreateCharacterModal(
				this.app,
				this.t,
				model.characters.map((character) => character.name),
				async (request) => {
					await this.host.createCharacter(request, model.path);
					// The new character joins the end of the list, so the search
					// and filter are let go and the table scrolls to the end.
					// What was just made must be on screen, not hidden behind an
					// old query it happens not to match.
					this.characterQuery = '';
					this.characterCategoryFilter = '';
					this.characterStatusFilter = 'all';
					this.characterScroll = Number.MAX_SAFE_INTEGER;
					await this.refresh();
				},
				undefined,
				undefined,
				context,
			).open();
		});
	}

	private async openCreateScene(
		model: ProjectDashboardModel,
		onCreated?: (id: string) => void,
		revealInDashboard = true,
		afterMutation?: () => Promise<void>,
	): Promise<Modal> {
		const context = await this.memberFormContext(model, 'scene', model.path, afterMutation);
		const form = new CreateSceneModal(
			this.app,
			this.t,
			model.characters.map((character) => ({
				id: character.id,
				path: character.path,
				name: character.name,
			})),
			model.scenes.map((scene) => scene.title),
			async (request) => {
				const created = await this.host.createScene(request, model.path);
				onCreated?.(created.id);
				if (revealInDashboard) {
					this.sceneQuery = '';
					clearSceneFilters(this.sceneFilters);
					this.sceneScroll = Number.MAX_SAFE_INTEGER;
					await this.refresh();
				} else {
					this.queueRefreshWhenShown();
				}
			},
			undefined,
			this.creatingCharacter(model, afterMutation),
			context,
		);
		form.open();
		return form;
	}

	/** Creates a character and walks it back from the end to `index + 1`. */
	private insertCharacterAfter(
		model: ProjectDashboardModel,
		index: number,
	): void {
		void this.memberFormContext(model, 'character').then((context) => {
			new CreateCharacterModal(
				this.app,
				this.t,
				model.characters.map((character) => character.name),
				async (request) => {
					const created = await this.host.createCharacter(request, model.path);
					await this.host.reorderCharacter(created.id, index + 1, model.path);
					await this.refresh();
					this.revealCharacter(created.id);
				},
				undefined,
				undefined,
				context,
			).open();
		});
	}

	/** Creates a scene and walks it back from the end to `index + 1`. */
	private async insertSceneAfter(
		model: ProjectDashboardModel,
		index: number,
		onCreated?: (id: string) => void,
		revealInDashboard = true,
		afterMutation?: () => Promise<void>,
	): Promise<Modal> {
		const context = await this.memberFormContext(model, 'scene', model.path, afterMutation);
		const form = new CreateSceneModal(
			this.app,
			this.t,
			model.characters.map((character) => ({
				id: character.id,
				path: character.path,
				name: character.name,
			})),
			model.scenes.map((scene) => scene.title),
			async (request) => {
				const created = await this.host.createScene(request, model.path);
				onCreated?.(created.id);
				if (!revealInDashboard) this.queueRefreshWhenShown();
				await this.host.reorderScene(created.id, index + 1, model.path);
				if (revealInDashboard) {
					await this.refresh();
					this.revealScene(created.id);
				}
			},
			undefined,
			this.creatingCharacter(model, afterMutation),
			context,
		);
		form.open();
		return form;
	}

	/** The categories the filter offers, once they have been read. */
	private characterCategoryPaths(model: ProjectDashboardModel): string[] {
		const loaded = this.characterCategories;
		return loaded?.projectId === model.projectId ? loaded.paths : [];
	}

	private sceneCategoryPaths(model: ProjectDashboardModel): string[] {
		const loaded = this.sceneCategories;
		return loaded?.projectId === model.projectId ? loaded.paths : [];
	}

	/**
	 * Reads a kind's category tree for the filter. Held between renders, so the
	 * list is ready by the time the field is opened, and keyed by project so
	 * another one's categories are never on offer.
	 */
	private async loadMemberCategories(
		model: ProjectDashboardModel,
		kind: 'character' | 'scene',
	): Promise<void> {
		let paths: string[] = [];
		try {
			paths = await this.host.listDefinitionPaths(kind, 'category', model.path);
		} catch {
			// A tree that cannot be read leaves the filter offering the rest,
			// which is a smaller panel rather than a broken one.
			paths = [];
		}
		const loaded = { projectId: model.projectId, paths };
		if (kind === 'character') this.characterCategories = loaded;
		else this.sceneCategories = loaded;
	}

	private manuscriptNotesFor(
		model: ProjectDashboardModel,
	): { path: string; title: string }[] {
		const loaded = this.manuscriptNotes;
		return loaded?.projectId === model.projectId ? loaded.notes : [];
	}

	/** The manuscript's notes for the linked-manuscript row, read as the categories are. */
	private async loadManuscriptNotes(model: ProjectDashboardModel): Promise<void> {
		let notes: { path: string; title: string }[] = [];
		try {
			notes = await this.host.listManuscriptNotes(model.path);
		} catch {
			notes = [];
		}
		this.manuscriptNotes = { projectId: model.projectId, notes };
	}

	/** The rows the character table shows, each with its place in the list. */
	private characterEntries(
		model: ProjectDashboardModel,
	): { character: CharacterViewModel; index: number }[] {
		const category = this.characterCategoryFilter;
		const status = this.characterStatusFilter;
		return model.characters
			.map((character, index) => ({ character, index }))
			.filter(
				({ character }) =>
					(category === '' ||
						character.categoryPaths.some((path) =>
							categoryWithin(path, category),
						)) &&
					(status === 'all' || character.progressStatus === status) &&
					memberMatches(
						[
							character.name,
							...character.aliases,
							...character.categoryPaths,
							...(character.progressStatus === null
								? []
								: [this.t(`status.${character.progressStatus}`)]),
							character.oneSentenceStoryline,
						],
						this.characterQuery,
					),
			);
	}

	private characterListFiltered(): boolean {
		return (
			this.characterQuery.trim().length > 0 ||
			this.characterCategoryFilter !== '' ||
			this.characterStatusFilter !== 'all'
		);
	}

	/** The rows the scene table shows, each with its place in the list. */
	private sceneEntries(
		model: ProjectDashboardModel,
	): { scene: SceneViewModel; index: number }[] {
		return filterScenes(model.scenes, this.sceneQuery, this.sceneFilters, {
			t: this.t,
			resolveLink: (target, sourcePath) =>
				this.app.metadataCache.getFirstLinkpathDest(target, sourcePath)?.path ?? null,
			characterNames: new Map(
				model.characters.map((character) => [character.path, character.name]),
			),
		});
	}

	private sceneListFiltered(): boolean {
		return (
			this.sceneQuery.trim().length > 0 || sceneFiltered(this.sceneFilters)
		);
	}

	/** Scrolls the character table to a row, wherever the filters put it. */
	private revealCharacter(id: string): void {
		const model = this.lastRender?.model ?? null;
		if (model === null) return;
		const at = this.characterEntries(model).findIndex(
			(entry) => entry.character.id === id,
		);
		if (at === -1) return;
		this.characterTable?.reveal(at);
	}

	/** Scrolls the scene table to a row, wherever the filters put it. */
	private revealScene(id: string): void {
		const model = this.lastRender?.model ?? null;
		if (model === null) return;
		const at = this.sceneEntries(model).findIndex(
			(entry) => entry.scene.id === id,
		);
		if (at === -1) return;
		this.sceneTable?.reveal(at);
	}

	/**
	 * The move and insert items every member row's menu carries. Dragging
	 * moves a row past the neighbours it can see; these move it by name and
	 * by number, which is what a list of three thousand actually needs, and
	 * they keep working while a filter hides the rows in between.
	 */
	/**
	 * A last row whose only job is to add another. The button above the table is
	 * out of sight once a list is long enough to scroll, and the end of the list
	 * is where the eye already is after reading to the bottom of it.
	 */
	private renderAddRow(
		body: HTMLElement,
		columns: number,
		label: string,
		readOnly: boolean,
		add: () => void,
	): void {
		// Not draggable and given no drop handlers: it takes no part in the
		// ordering, so a row dragged onto it stays where it was.
		const row = body.createEl('tr', {
			cls: 'snowflake-method-table-add-row',
			attr: { draggable: 'false' },
		});
		if (readOnly) row.addClass('is-disabled');
		const cell = row.createEl('td', { attr: { colspan: String(columns) } });
		const button = cell.createEl('button', {
			cls: 'snowflake-method-table-add-button',
			text: label,
			attr: { type: 'button' },
		});
		button.disabled = readOnly;
		button.addEventListener('click', add);
	}

	/**
	 * Lets a scene's fields create a character the project does not have yet,
	 * seeded with the name that was typed. Null on a read-only project, which
	 * leaves the fields offering only what already exists.
	 */
	private creatingCharacter(
		model: ProjectDashboardModel,
		afterMutation?: () => Promise<void>,
	):
		| ((
				name: string,
				takenNames: readonly string[],
		  ) => Promise<CharacterOption | null>)
		| null {
		if (model.readOnly) return null;
		// The taken names come from the scene form rather than from `model`, which
		// was read before any character created from there existed.
		return async (name, takenNames) => {
			// Made from its name alone, with everything else left for later.
			if (!this.host.opensFormWhenCreatingFromField()) {
				return this.quickCreateCharacter(name, model.path, afterMutation);
			}
			const context = await this.memberFormContext(model, 'character', model.path, afterMutation);
			const created = await promptForNewCharacter(
				this.app,
				this.t,
				takenNames,
				name,
				(request) => this.host.createCharacter(request, model.path),
				context,
			);
			if (created === null) return null;
			// The field behind the form is waiting on this, so the dashboard redraw
			// is left to catch up on its own rather than kept in front of it.
			void (afterMutation?.() ?? this.refresh());
			return created;
		};
	}

	private openSceneEditor(
		model: ProjectDashboardModel,
		scene: SceneViewModel,
		section?: 'linked-manuscript',
		afterSave?: () => Promise<void>,
	): Promise<CreateSceneModal> {
		return this.memberFormContext(model, 'scene', scene.path, afterSave).then((context) => {
			const form = new CreateSceneModal(
				this.app,
				this.t,
				model.characters.map((character) => ({
					id: character.id,
					path: character.path,
					name: character.name,
				})),
				model.scenes
					.filter((candidate) => candidate.id !== scene.id)
					.map((candidate) => candidate.title),
				async (request) => {
					await this.host.updateScene(scene.id, request, model.path);
					await (afterSave?.() ?? this.refresh());
				},
				{
					title: scene.title,
					aliases: scene.aliases,
					categoryPaths: scene.categoryPaths,
					progressStatus: scene.progressStatus ?? 'not-started',
					povPath: scene.povPath,
					times: scene.times,
					locations: scene.locations,
					characterPaths: scene.characterPaths,
					conflict: scene.conflict,
					worldStatus: scene.worldStatus,
					relationships: scene.relationships,
					events: scene.events,
					customFields: scene.customFields,
					color: scene.color,
					linkedManuscript: scene.linkedManuscript.map((link) => link.raw),
					gallery: galleryDraftOf(scene.gallery, scene.galleryMain),
					expectedRevision: scene.revision,
				},
				this.creatingCharacter(model, afterSave),
				context,
			);
			form.open();
			if (section === 'linked-manuscript') form.revealLinkedManuscript();
			return form;
		});
	}

	private renderSceneListHints(panel: HTMLElement): void {
		const writingHints = this.createDisclosure(
			panel,
			'8:hints',
			'snowflake-method-writing-hints',
		);
		const hintsSummary = writingHints.createEl('summary');
		const hintsIcon = hintsSummary.createSpan({
			cls: 'snowflake-method-writing-hints-icon',
		});
		setIcon(hintsIcon, 'lightbulb');
		hintsSummary.createSpan({ text: this.t('step8.hints.title') });

		const hintsList = writingHints.createEl('ol');
		hintsList.createEl('li', {
			text: this.t('step8.hints.reorder'),
		});
		const elementsHint = hintsList.createEl('li');
		elementsHint.createSpan({
			text: this.t('step8.hints.elementsBefore'),
		});
		elementsHint.createEl('strong', {
			cls: 'snowflake-method-hint-keyword',
			text: this.t('step8.hints.conflict'),
		});
		elementsHint.createSpan({
			text: this.t('step8.hints.elementsAfter'),
		});
		const povHint = hintsList.createEl('li');
		povHint.createSpan({ text: this.t('step8.hints.povBefore') });
		povHint.createEl('strong', {
			cls: 'snowflake-method-hint-keyword',
			text: this.t('step8.hints.povKeyword'),
		});
		povHint.createSpan({ text: this.t('step8.hints.povAfter') });
		const imaginationHint = hintsList.createEl('li', {
			text: this.t('step1.hints.imagination'),
		});
		imaginationHint.addClass('snowflake-method-hint-emphasis');
		// The hint leads to the visualization workspace, as the creation tools'
		// own row does, with the workspace opened on whatever view it last
		// showed. Not on a phone, where the workspace is not offered.
		if (!isPhoneBody(this.contentEl.doc)) {
			const workspaceHint = hintsList.createEl('li');
			workspaceHint.createSpan({ text: this.t('step8.hints.workspaceBefore') });
			const workspaceAction = workspaceHint.createEl('button', {
				cls: 'snowflake-method-hint-link',
				attr: {
					'aria-label': this.t('step8.hints.workspaceAria'),
					type: 'button',
				},
			});
			const workspaceIcon = workspaceAction.createSpan({
				cls: 'snowflake-method-hint-link-icon',
			});
			setIcon(workspaceIcon, 'orbit');
			workspaceAction.createSpan({
				cls: 'snowflake-method-hint-link-label',
				text: this.t('step8.hints.workspaceAction'),
			});
			workspaceAction.addEventListener('click', () => {
				void this.runAndRefresh(() =>
					this.host.openStoryStructure(undefined, { projectPath: this.projectPath }),
				);
			});
			workspaceHint.createSpan({ text: this.t('step8.hints.workspaceAfter') });
		}
		const revisionHint = hintsList.createEl('li', {
			text: this.t('step8.hints.revision'),
		});
		revisionHint.addClass('snowflake-method-hint-emphasis');
	}

	/**
	 * The two synopses, written where the summaries are: a box bound to the
	 * note's one managed section, the running length under it, the hints and
	 * the source text above, and the note itself a click away for the
	 * editor's own comforts. The box takes the rest of the panel's height,
	 * where a sentence's and a paragraph's boxes keep a height of their own:
	 * a page or four of prose wants the room.
	 */
	private renderSynopsis(
		panel: HTMLElement,
		step: StepViewModel,
		model: ProjectDashboardModel,
		id: 4 | 6,
		readOnly: boolean,
	): void {
		panel.addClass('snowflake-method-filling-panel');
		if (id === 4) {
			this.renderWritingHints(
				panel,
				id,
				'step4.hints.title',
				[
					'step4.hints.openNote',
					'step4.hints.structure',
					'step4.hints.paragraphs',
					'step1.hints.imagination',
					'step4.hints.revision',
				],
				['step1.hints.imagination', 'step4.hints.revision'],
			);
			const paragraphSectionId = STEP_TWO_SECTION_IDS[0];
			const oneParagraphSummary =
				model.stepFields[2]?.[paragraphSectionId] ?? '';
			this.renderSourceSummary(
				panel,
				'step4.sourceSummary.title',
				'step4.sourceSummary.empty',
				oneParagraphSummary,
			);
		} else {
			this.renderWritingHints(
				panel,
				id,
				'step6.hints.title',
				[
					'step6.hints.openNote',
					'step6.hints.pageLength',
					'step1.hints.imagination',
					'step6.hints.revision',
				],
				['step1.hints.imagination', 'step6.hints.revision'],
			);
			const plotSynopsis =
				model.stepFields[4]?.[STEP_SECTION_IDS[4][0]] ?? '';
			this.renderSourceSummary(
				panel,
				'step6.sourceSynopsis.title',
				'step6.sourceSynopsis.empty',
				plotSynopsis,
			);
		}
		// A note that is not there cannot be written to or opened: the box
		// stands, so the step still reads as one, but takes nothing.
		const missing = step.artifactPath === null;
		const sectionId = STEP_SECTION_IDS[id][0];
		const draftKey = `${model.projectId}:${String(id)}`;
		const draft = this.stepDrafts.get(draftKey);
		const current = draft?.fields ?? model.stepFields[id] ?? {};
		const fieldReadOnly = readOnly || missing || this.stepHeld(draftKey);
		const field = panel.createDiv({
			cls: 'snowflake-method-field snowflake-method-synopsis-field',
		});
		const input = new ProseBox(field, {
			cls: 'snowflake-method-synopsis-input',
			label: this.t(id === 4 ? 'fields.plotSynopsis' : 'fields.longSynopsis'),
			placeholder: this.t(
				id === 4 ? 'fields.plotSynopsisPlaceholder' : 'fields.longSynopsisPlaceholder',
			),
			value: current[sectionId] ?? '',
			disabled: fieldReadOnly,
		});
		const countLength = this.addLengthHint(panel, input);
		const rememberDraft = (): void => {
			const activeDraft = this.stepDrafts.get(draftKey);
			const typed = { [sectionId]: input.value };
			this.stepDrafts.set(draftKey, {
				fields: typed,
				expectedRevision:
					activeDraft?.expectedRevision ?? model.stepRevisions[id] ?? '',
			});
			this.showStepDraft(draftKey, typed);
		};
		input.el.addEventListener('input', rememberDraft);
		const save = this.addSaveAndOpenActions(
			panel,
			id,
			fieldReadOnly,
			async () => {
				const activeDraft = this.stepDrafts.get(draftKey);
				await this.saveHeld(draftKey, () =>
					this.host.saveStepFields(
						id,
						{ [sectionId]: input.value },
						activeDraft?.expectedRevision ?? model.stepRevisions[id] ?? '',
					),
				);
			},
			draftKey,
			!missing,
		);
		this.drewStepPanel(draftKey, {
			view: this,
			boxes: new Map([[sectionId, input]]),
			save,
			readOnly: readOnly || missing,
			recount: countLength,
		});
	}

	/**
	 * The running length of a box, under it at the right, in the unit the
	 * counting convention counts by. The step asks for a sentence, a
	 * paragraph or a page of a certain length, so the number has to say
	 * which length: under a convention that counts characters, calling them
	 * words puts the target out by a factor of five.
	 */
	private addLengthHint(container: HTMLElement, box: ProseBox): () => void {
		const hint = container.createEl('p', {
			cls: 'snowflake-method-hint snowflake-method-length-hint',
		});
		const count = hint.createSpan({ cls: 'snowflake-method-length-count' });
		const update = (): void => {
			const mode = this.host.writingCountMode();
			const { total } = countWriting(box.value, { mode });
			const unit = countsCharacters(mode)
				? total === 1
					? 'statusBar.unitCharacter'
					: 'statusBar.unitCharacters'
				: total === 1
					? 'statusBar.unitWord'
					: 'statusBar.unitWords';
			count.setText(
				this.t('fields.oneSentenceSummaryCount', {
					count: total,
					unit: this.t(unit),
				}),
			);
		};
		box.el.addEventListener('input', update);
		update();
		return update;
	}

	private renderWritingHints(
		panel: HTMLElement,
		step: StepId,
		titleKey: string,
		hintKeys: readonly string[],
		emphasizedKeys: readonly string[],
	): void {
		const writingHints = this.createDisclosure(
			panel,
			`${step}:hints`,
			'snowflake-method-writing-hints',
		);
		const hintsSummary = writingHints.createEl('summary');
		const hintsIcon = hintsSummary.createSpan({
			cls: 'snowflake-method-writing-hints-icon',
		});
		setIcon(hintsIcon, 'lightbulb');
		hintsSummary.createSpan({ text: this.t(titleKey) });
		const hintsList = writingHints.createEl('ol');
		for (const key of hintKeys) {
			const item = hintsList.createEl('li', { text: this.t(key) });
			if (emphasizedKeys.includes(key)) {
				item.addClass('snowflake-method-hint-emphasis');
			}
		}
	}

	private renderSourceSummary(
		panel: HTMLElement,
		titleKey: string,
		emptyKey: string,
		content: string,
	): void {
		const sourceSummary = panel.createDiv({
			cls: 'snowflake-method-source-summary',
			attr: {
				role: 'note',
				'aria-label': this.t(titleKey),
				'aria-readonly': 'true',
			},
		});
		const sourceSummaryHeader = sourceSummary.createDiv({
			cls: 'snowflake-method-source-summary-header',
		});
		const sourceSummaryIcon = sourceSummaryHeader.createSpan({
			cls: 'snowflake-method-source-summary-icon',
		});
		setIcon(sourceSummaryIcon, 'quote');
		sourceSummaryHeader.createDiv({
			cls: 'snowflake-method-source-summary-label',
			text: this.t(titleKey),
		});
		// One block, newlines kept, set as the box below sets its own text,
		// so the two read alike; in a body that scrolls, never taller than
		// the box, so a long synopsis quoted above the box does not push the
		// box off the page. On a phone, where the page itself scrolls, and
		// on a tablet, where the column does, the stylesheet lets it grow
		// with its words instead.
		const body = sourceSummary.createDiv({
			cls: 'snowflake-method-source-summary-body',
		});
		const sourceSummaryContent = body.createEl('p', {
			cls: 'snowflake-method-source-summary-content',
			text: content.length > 0 ? content : this.t(emptyKey),
		});
		if (content.length === 0) {
			sourceSummaryContent.addClass('is-empty');
		}
	}

	private addSaveAndOpenActions(
		panel: HTMLElement,
		step: EditableStepId,
		readOnly: boolean,
		onSave: () => Promise<void>,
		draftKey: string,
		openable = true,
	): HTMLButtonElement {
		const actions = panel.createDiv({
			cls: 'snowflake-method-actions',
		});
		const open = actions.createEl('button', {
			text: this.t('common.open'),
		});
		open.disabled = !openable;
		open.addEventListener('click', () => {
			void this.host.openStep(step);
		});
		const discard = actions.createEl('button', {
			text: this.t('actions.discardDraft'),
		});
		discard.addEventListener('click', () => {
			void this.discardDraft(draftKey);
		});
		const save = actions.createEl('button', {
			cls: 'mod-cta',
			text: this.t('common.save'),
		});
		save.disabled = readOnly;
		save.addEventListener('click', () => {
			void this.saveAndRefresh(async () => {
				await onSave();
				// Said once the words are written; a save that failed says why instead.
				new Notice(this.t('messages.stepSaved', { step }));
			});
		});
		return save;
	}

	/**
	 * A step's words written with every panel showing its draft held still,
	 * in this dashboard and any other of the project, until each is drawn
	 * again: a word typed meanwhile would go with the draft the save lets go,
	 * or start one against the revision the save has just replaced, which
	 * every later save would refuse. The hold is kept by the draft's key, so
	 * a panel drawn before the save is done is drawn held as well.
	 */
	private async saveHeld(draftKey: string, save: () => Promise<void>): Promise<void> {
		for (const panel of this.stepPanels(draftKey)) holdStepPanel(panel, true);
		this.stepSaves.add(draftKey);
		try {
			await save();
		} catch (error) {
			this.stepSaves.delete(draftKey);
			// Nothing was written: every panel showing the draft takes words
			// again, those drawn while the save ran as well.
			for (const panel of this.stepPanels(draftKey)) holdStepPanel(panel, false);
			throw error;
		}
		this.stepSaves.delete(draftKey);
		this.stepDrafts.delete(draftKey);
		// The other dashboards showing the step are drawn again from the note as
		// written, held until then; this one is drawn by its Save's own refresh.
		const others = new Set(this.stepPanels(draftKey).map((panel) => panel.view));
		others.delete(this);
		for (const view of others) void view.refresh();
	}

	/**
	 * A step's unsaved words let go and the note drawn as it stands, once the
	 * author has said so: a box can hold a page or more, and nothing else
	 * keeps what was typed since the last save.
	 */
	private async discardDraft(draftKey: string): Promise<void> {
		if (this.stepDrafts.has(draftKey) && !(await confirmDraftDiscard(this.app, this.t))) {
			return;
		}
		this.stepDrafts.delete(draftKey);
		// The other dashboards showing the draft let it go too, or the next
		// keystroke in one of them would start it again from the words let go.
		for (const panel of this.stepPanels(draftKey)) {
			if (panel.view !== this) void panel.view.refresh();
		}
		await this.refresh();
	}

	private addTextInputField(
		container: HTMLElement,
		label: string,
		value: string,
		readOnly: boolean,
	): HTMLInputElement {
		const field = container.createDiv({ cls: 'snowflake-method-field' });
		field.createEl('label', { text: label });
		const input = field.createEl('input', { attr: { type: 'text' } });
		input.value = value;
		input.disabled = readOnly;
		return input;
	}

	private addToolbarButton(
		container: HTMLElement,
		icon: string,
		labelKey: string,
		onClick: () => void,
	): HTMLButtonElement {
		const button = container.createEl('button', {
			cls: 'snowflake-method-toolbar-button',
			attr: {
				'aria-label': this.t(labelKey),
				type: 'button',
			},
		});
		setIcon(button, icon);
		button.createSpan({
			cls: 'snowflake-method-button-label',
			text: this.t(labelKey),
		});
		button.addEventListener('click', onClick);
		return button;
	}

	private renderEmpty(root: HTMLElement): void {
		const empty = root.createDiv({ cls: 'snowflake-method-empty-state' });
		const inner = empty.createDiv({
			cls: 'snowflake-method-empty-state-content',
		});
		const icon = inner.createDiv({
			cls: 'snowflake-method-empty-state-icon',
			attr: { 'aria-hidden': 'true' },
		});
		renderSnowflakeEvolution(icon);
		inner.createEl('h2', { text: this.t('dashboard.emptyTitle') });
		inner.createEl('p', { text: this.t('dashboard.emptyDesc') });
		const openManager = inner.createEl('button', {
			cls: 'snowflake-method-empty-state-action',
			text: this.t('commands.openProjectManager'),
			attr: { type: 'button' },
		});
		openManager.addEventListener('click', () => {
			void this.host
				.openProjectManager(null)
				.catch((error: unknown) => this.renderError(error));
		});
	}

	private renderError(error: unknown): void {
		this.loadFailed = true;
		this.clearCertificateCelebration();
		this.rendered = true;
		this.renderedProjectId = null;
		this.renderedProjectComplete = false;
		this.renderedStep = null;
		this.releaseMemberControls();
		// Whatever the last render mounted must let go here too: an error
		// screen that only detached a panel would leave its subscription
		// ticking a ghost for as long as the retry button stands.
		this.disposeStatisticsPanels();
		this.disposeTaskPanels();
		this.contentEl.empty();
		this.contentEl.addClass('snowflake-method-dashboard');
		const message =
			error instanceof Error ? error.message : this.t('errors.unknown');
		const panel = this.contentEl.createDiv({ cls: 'snowflake-method-panel' });
		panel.createEl('h2', { text: this.t('errors.dashboard') });
		panel.createEl('p', { text: message });
		const retry = panel.createEl('button', { text: this.t('common.retry') });
		retry.addEventListener('click', () => {
			void this.refresh();
		});
		const repair = panel.createEl('button', {
			text: this.t('actions.repair'),
		});
			repair.addEventListener('click', () => {
				void this.runAndRefresh(async () => {
					const report = await this.host.checkCurrentProject();
					this.showRepairReport(report);
			});
		});
	}

	private statusGlyph(status: StepStatus): string {
		switch (status) {
			case 'complete':
				return '✓';
			case 'in-progress':
				return '•';
			case 'in-revision':
				return '↻';
			case 'skipped':
				return '−';
			case 'not-started':
				return '';
		}
	}

	/**
	 * Makes one table row a reorder handle. A row accepts a drop only when the
	 * drag carries this table's own payload type and an id the table is showing,
	 * so neither a foreign drag nor a row from a second dashboard on another
	 * project can reach the reorder call.
	 */
	private makeRowReorderable(
		row: HTMLElement,
		dragType: string,
		id: string,
		index: number,
		isOwnId: (candidate: string) => boolean,
		reorder: (id: string, index: number) => Promise<void>,
	): void {
		row.addEventListener('dragstart', (event) => {
			if (event.dataTransfer === null) return;
			row.addClass('is-dragging');
			event.dataTransfer.effectAllowed = 'move';
			event.dataTransfer.setData(dragType, id);
		});
		row.addEventListener('dragend', () => row.removeClass('is-dragging'));
		row.addEventListener('dragover', (event) => {
			// getData() is blocked until drop, but the type list is readable, and
			// leaving the default in place means drop never fires for a foreign drag.
			if (event.dataTransfer?.types.includes(dragType) !== true) return;
			event.preventDefault();
		});
		row.addEventListener('drop', (event) => {
			const dragged = event.dataTransfer?.getData(dragType) ?? '';
			if (dragged.length === 0 || !isOwnId(dragged)) return;
			event.preventDefault();
			void this.saveAndRefresh(() => reorder(dragged, index));
		});
	}

	/** What the order items need of the view: its app, its words, its redraw. */
	private orderMenuDeps(): OrderMenuDeps {
		return {
			app: this.app,
			t: this.t,
			run: (action) => this.saveAndRefresh(action),
			refresh: () => this.refresh(),
		};
	}

	private async runAndRefresh(action: () => Promise<void>): Promise<void> {
		try {
			await action();
			await this.refresh();
		} catch (error) {
			new Notice(
				error instanceof Error ? error.message : this.t('errors.unknown'),
			);
		}
	}

	/**
	 * Runs a change to the project and then reads again. The change is noted
	 * as a write on its way for as long as it runs, so that a quit waits for
	 * all of it: for the project it fetches first, and for every write it
	 * makes, not only for whichever one happens to be out. The reading after
	 * it is nobody's to wait for. A change that asks the author something
	 * first goes through `runAndRefresh`, and is noted by the host once they
	 * have answered.
	 */
	private saveAndRefresh(action: () => Promise<void>): Promise<void> {
		return this.runAndRefresh(() => writeUnderWay(action()));
	}
}

/**
 * Whoever opened a form is still on screen behind it and wants to know when
 * it is done. A modal announces that by closing, and nothing else, so its
 * own closing is what the wait is on.
 */
function whenClosed(form: Modal): Promise<void> {
	return new Promise<void>((resolve) => {
		const closed = form.onClose.bind(form);
		form.onClose = (): void => {
			closed();
			resolve();
		};
	});
}

/**
 * Which member a note is, as the opener by group asks for one: a character,
 * a scene or a worldbuilding note, by the path the note stands at. Null for
 * a note that is no member's.
 */
function memberAtPath(
	model: ProjectDashboardModel,
	path: string,
): { group: GraphMemberGroup; id: string } | null {
	const at = (members: readonly { id: string; path: string }[]): string | undefined =>
		members.find((candidate) => candidate.path === path)?.id;
	const character = at(model.characters);
	if (character !== undefined) return { group: 'character', id: character };
	const scene = at(model.scenes);
	if (scene !== undefined) return { group: 'scene', id: scene };
	const entity = at(Object.values(model.worldbuilding).flat());
	return entity === undefined ? null : { group: 'worldbuilding', id: entity };
}
