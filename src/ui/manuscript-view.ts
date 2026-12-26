import {
	ItemView,
	Keymap,
	MarkdownRenderer,
	Menu,
	Notice,
	Scope,
	setIcon,
	setTooltip,
	type HoverPopover,
	type ViewStateResult,
	type WorkspaceLeaf,
} from 'obsidian';

import {
	analyzeMentions,
	anchorOccurrence,
	anchorRevision,
	anchorSpot,
	applyReplacements,
	captureOccurrence,
	captureOccurrencePlacement,
	captureRevision,
	combineMentionMarks,
	compareOccurrencesAtOneSpot,
	compareRevisionsAtOneSpot,
	countsCharacters,
	dialogueRanges,
	fileStem,
	milestonePositions,
	occurrenceSpot,
	orderOccurrences,
	orderRevisions,
	overlapsLive,
	passageContext,
	planDialogueMarks,
	planForeshadowingMarks,
	planHighlightMarks,
	planMentionMarks,
	planMilestoneMarks,
	planRevisionMarks,
	planSensitiveMarks,
	presentationShape,
	presentationStyle,
	revisionKindFor,
	sensitiveOccurrencesOf,
	splitMentionIgnores,
	type CompiledHighlightRules,
	type DialoguePresentation,
	type DialogueStyle,
	type EntityMatcher,
	type EntityOccurrence,
	type MentionCandidate,
	type MentionIgnore,
	type MentionMark,
	type Foreshadowing,
	type ForeshadowingOccurrence,
	type ForeshadowingPlan,
	type OccurrencePlacement,
	type OccurrenceRole,
	type ProjectLanguage,
	type Revision,
	type RevisionPlan,
	type SensitiveMatcher,
	type TextRange,
	type TextReplacement,
	type WritingCountHeadings,
	type WritingCountMode,
	revealSpan,
} from '../domain';
import { oneClickFormatting, type FormattingTally, type OneClickFormatting } from '../editor';
import type { RevisionOutcome } from '../services';
import { pluginWrittenRanges } from '../templates';
import {
	activeSegmentAt,
	carriedOffset,
	isReadingPlace,
	planWindow,
	readingPlaceAt,
	type ReadingPlace,
} from './manuscript-window';
import { clickedWords, type ClickedWords } from './clicked-words';
import {
	applyDialogueMarks,
	applyForeshadowingMarks,
	applyMentionMarks,
	applyMilestoneMarks,
	applyRevisionMarks,
	applySearchMarks,
	clearMentionMarks,
	clearSearchMarks,
	firstSearchMarkBelow,
	markCurrentSearch,
	projectMentionMarks,
	searchMarkPieces,
} from './mention-marks';
import {
	promptForForeshadowing,
	promptForForeshadowingPick,
	promptForOccurrenceRelink,
} from './foreshadowing-form';
import type { ContentsFeed, ContentsRow } from './contents-hub';
import { renderContentsWheel, type ContentsWheel } from './contents-wheel';
import type { MarginCardsSegment } from './margin-cards-hub';
import {
	MILESTONE_LANE_EMS,
	RAIL_GAP,
	contentsIsTight,
	marginIsTight,
} from './margin-room';
import { watchMarginUse } from './margin-use';
import { addMentionMenuItems, openMentionMenu } from './mention-menu';
import { openMentionModeMenu } from './mention-mode-menu';
import { leadMenuWith, MENU_TITLE_SECTION } from './menu-sections';
import {
	renderRevisionRail,
	type RevisionDraft,
	type RevisionRail,
	type RevisionRailCallbacks,
	type RevisionRailModel,
} from './revision-cards';
import { projectedIndexAt } from './prose-projection';
import {
	confirmOneClickFormatting,
	confirmStreamReplaceAll,
	confirmStreamReplaceMarked,
	type FormattingScopePlan,
} from './modals';
import { addExportEntries, addSelectionMakers } from './selection-menu';
import {
	marksLost,
	StreamSearch,
	type MarkedPassage,
	type MarksLost,
	type ReplacePlanEntry,
	type StreamSearchHost,
} from './stream-search';
import { StreamSearchBar } from './stream-search-bar';
import {
	openPresentationPanel,
	type PresentationPanel,
} from './presentation-panel';
import {
	PublicCodeMirrorBackend,
	type SegmentEditorBackend,
	type SegmentEditorCommandId,
	type SegmentEditorHandle,
	type WikilinkTarget,
} from './segment-editor-backend';
import {
	ManuscriptSaveConflict,
	nextFocusLevel,
	type ManuscriptHost,
	type ManuscriptModel,
	type ManuscriptSegmentText,
	type ManuscriptSegmentViewModel,
	type ManuscriptWindowSettings,
	type ManuscriptWritingContext,
} from './view-model';
import { wireCaretKeepingPress } from './caret-press';
import { isMobileDevice } from './device';
import { pressYieldsToSelection } from './selection-press';
import { keepEscapeInView } from './escape-key';
import { relabelLeafHeader, type RelabelsHeader } from './leaf-header';

export const MANUSCRIPT_VIEW_TYPE = 'snowflake-method-manuscript';

/**
 * The two hover-preview feeds, registered in main so the core Page preview
 * plugin lists each with its own modifier default: rendered prose previews
 * on a plain hover the way reading views do, while the editor asks for the
 * modifier the way editing views do.
 */
export const MANUSCRIPT_READING_HOVER_SOURCE =
	'snowflake-method-manuscript-reading';
export const MANUSCRIPT_EDITING_HOVER_SOURCE =
	'snowflake-method-manuscript-editing';

/** Long enough that a sentence is not written to disk a letter at a time. */
const SAVE_DELAY_MS = 800;

/** How long a freshly built editor is given to settle on its own height. */
const SETTLING_FRAMES = 6;

/**
 * How long an arrival keeps holding its landing. A chapter of two thousand
 * words revises its heights in waves for several hundred milliseconds after
 * mounting, with quiet stretches in between, so the hold cannot trust early
 * stillness — it runs its full term unless the author takes the page first.
 */
const ARRIVAL_FRAMES = 90;

/**
 * How long a change of dress keeps holding the page. The editor measures its
 * lines afresh a frame after being asked and the rendered notes reflow at
 * once, so a hold replayed over these milliseconds keeps the page still
 * through both.
 */
const LOOK_SETTLING_MS = 150;

/** The longest selection the find bar opens on; anything longer is not a query. */
const SEARCH_SEED_LIMIT = 200;

/** A line's height, for a match the prose does not draw and so cannot measure. */
const SEARCH_FALLBACK_LINE = 24;

interface ManuscriptViewStateSnapshot {
	projectPath: string | null;
	/** The segment the stream was opened from, and the one Back returns to. */
	anchorPath: string | null;
}

interface MountedSegment {
	path: string;
	el: HTMLElement;
	bodyEl: HTMLElement;
	text: ManuscriptSegmentText;
	/** Set while this segment is the one being written in. */
	editor: SegmentEditorHandle | null;
	/** Text typed but not yet on disk. */
	pending: string | null;
	/**
	 * What the mention machinery last analyzed here: the body it read, every
	 * occurrence in document order (the menus count ordinals off this), and
	 * the marks the mode chose. Null until a dress has run.
	 */
	mentions: {
		body: string;
		occurrences: EntityOccurrence[];
		marks: MentionMark[];
		/** The dialogue layer apart: never indexed, free to sit under marks. */
		dialogue: MentionMark[];
		/** The revision layer apart again, with its anchors and conflicts. */
		revisions: RevisionPlan;
		/** The foreshadowing layer likewise, with its anchors and unresolved. */
		foreshadowing: ForeshadowingPlan;
		/** The milestone layer: silent marks carrying the labels the page draws. */
		milestones: MentionMark[];
	} | null;
	/** The card rail at the segment's right, once it has revisions to show. */
	rail: RevisionRail | null;
	/** What the rail was last brought level with, for the sidebar's list. */
	railModel: RevisionRailModel | null;
	/** The callbacks the rail's cards answer with, shared with the sidebar's. */
	railCallbacks: RevisionRailCallbacks | null;
	/**
	 * The note's writing under the milestones' convention, by the text it was
	 * counted from, so the notes after it can add it up without counting it
	 * again. Null until a milestone pass has read the note.
	 */
	milestoneTotal: {
		body: string;
		mode: WritingCountMode;
		headings: WritingCountHeadings;
		total: number;
	} | null;
}

/** What the mention feed answers with: the roster's matcher, the ignores. */
interface MentionFeedState {
	matcher: EntityMatcher;
	ignores: readonly MentionIgnore[];
	/** The project's standing revisions, re-anchored per body at plan time. */
	revisions: readonly Revision[];
	/** The project's foreshadowing, re-anchored per body at plan time. */
	foreshadowings: readonly Foreshadowing[];
	/** The dress-only families, disabled features handed in empty. */
	sensitive: SensitiveMatcher;
	highlights: CompiledHighlightRules;
	dialogue: {
		styles: readonly DialogueStyle[];
		presentation: DialoguePresentation;
	};
}

/** The thread and occurrence a feed holds under one occurrence id. */
const occurrenceRefIn = (
	items: readonly Foreshadowing[],
	occurrenceId: string,
): { item: Foreshadowing; occurrence: ForeshadowingOccurrence } | null => {
	for (const item of items) {
		const occurrence = item.occurrences.find(
			(candidate) => candidate.id === occurrenceId,
		);
		if (occurrence !== undefined) return { item, occurrence };
	}
	return null;
};

const sameMentionMarks = (
	left: readonly MentionMark[],
	right: readonly MentionMark[],
): boolean =>
	left.length === right.length &&
	left.every(
		(mark, index) =>
			mark.from === right[index]?.from &&
			mark.to === right[index]?.to &&
			mark.classes === right[index]?.classes &&
			// The hover title and the color variable dress the page as much as
			// the classes do: a renamed or recolored rule must repaint.
			mark.title === right[index]?.title &&
			mark.styleVar === right[index]?.styleVar &&
			mark.label === right[index]?.label,
	);

/**
 * The manuscript as one page.
 *
 * Segments render through `MarkdownRenderer`, which is public API and gives the
 * continuous reading half of this outright. The segment the author clicks into
 * swaps its rendered block for an editor from `SegmentEditorBackend`, so the
 * text becomes editable where they clicked rather than in a tab somewhere else.
 * Only one segment is editable at a time on the stable backend; the interface
 * does not require that, and a backend that can hold several says so by holding
 * several.
 */
/** Whether two sets hold the same keys. */
function sameKeys(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
	return a.size === b.size && [...a].every((key) => b.has(key));
}

export class SnowflakeManuscriptView extends ItemView implements RelabelsHeader {
	/** The page-preview popover over this view's links, held as HoverParent. */
	hoverPopover: HoverPopover | null = null;
	private readonly host: ManuscriptHost;
	private readonly backend: SegmentEditorBackend = new PublicCodeMirrorBackend();
	private readonly mounted = new Map<string, MountedSegment>();
	private model: ManuscriptModel | null = null;
	/** The manuscript as last painted, so a refresh can tell a reload from not. */
	private shape = '';
	/** What is shown about each note, so a setting can redraw only the headers. */
	private headerShape = '';
	/** Whose manuscript is on the page. Another project's is a different page. */
	private renderedProject: string | null = null;
	private projectPath: string | null = null;
	private anchorPath: string | null = null;
	private activePath: string | null = null;
	private editingPath: string | null = null;
	/**
	 * What is selected in the segment being edited, or null: as its editor
	 * was mounted, then at each change the editor reported.
	 */
	private editingSelection: string | null = null;
	/**
	 * Raised while a click is being put back under the pointer. The click
	 * promised the words stay where the pointer left them, so the caret
	 * reveals that focusing the editor asks for are waived until the promise
	 * has been kept — or the author types, which hands the page to the modes.
	 */
	private puttingBack = false;
	/**
	 * Raised while an arrow-key arrival owns the page: the crossing is being
	 * held still, and the reveal that focusing the editor asks for would tug
	 * the caret to an edge or the middle for nothing. The settling frames
	 * that follow the arrival lower it.
	 */
	private walkingIn = false;
	private stateDelivered = false;
	private streamEl: HTMLElement | null = null;
	/** The formatting bar's buttons, greyed together while nothing is edited. */
	private toolbarButtons: HTMLButtonElement[] = [];
	/** The count of cards on the stream's door to the sidebar. */
	private toolbarCardCount: HTMLElement | null = null;
	/**
	 * The language the page's chrome was written in: the bar, the headers,
	 * the rules, the margin's cards, the wheel and the find bar each write
	 * their words once, as they are made, so a refresh that finds the
	 * interface speaking another says them again where they stand.
	 */
	private drawnLanguage: ProjectLanguage | null = null;
	/** The title the tab and the bar over the view were last told. */
	private shownTitle: string | null = null;
	/** The card whose words hold the caret, as last told to the sidebar. */
	private caretCard: string | null = null;
	/** The frame owed to the sidebar after a scroll, while one is pending. */
	private marginViewportFrame: number | null = null;
	/** The cards on the screen as the sidebar was last told, so a frame of scrolling that moved none says nothing. */
	private marginInView: ReadonlySet<string> = new Set();
	/** Set as the view closes: the chapters coming down publish no feed, so the hub forgets the view for good. */
	private closing = false;
	/** The wheel of chapters in the left margin, while the page holds a manuscript. */
	private contents: ContentsWheel | null = null;
	/** The box the wheel stands in: the left margin, as tall as the page. */
	private contentsMargin: HTMLElement | null = null;
	/** The bar's door to the wheel: a switch where the margin holds it, the way to the sidebar where it does not. */
	private contentsToggle: HTMLButtonElement | null = null;
	/** What the bar's door was last painted as, so a measure that changed nothing paints nothing. */
	private contentsPainted = '';
	/** The chapters as last handed to the wheel and the sidebar: one array while the manuscript keeps its shape. */
	private contentsRows: readonly ContentsRow[] = [];
	/** The manuscript those rows were drawn from. */
	private contentsShape: string | null = null;
	/** The reading of the manuscript whose read-only notes were last looked for. */
	private contentsModel: ManuscriptModel | null = null;
	/** The notes of that reading that may not be written to, which the rows say with their names. */
	private contentsLocked = '';
	/** Whether the left margin holds the wheel, as last measured. */
	private contentsRoomy = false;
	/** Whether the wheel stands in the margin: asked for, and the margin holding it. */
	private contentsShown = false;
	/** The chapter the wheel was last turned to, so a scroll that changes nothing tells it nothing. */
	private contentsTold: string | null = null;
	/** The chapter a press on the wheel is on its way to, which the wheel says until the page has arrived. */
	private contentsBound: string | null = null;
	/** What a row of the wheel asks of the stream, once they have first been asked for. */
	private chapterAsks: ChapterAsks | null = null;
	/** Notes renamed since the manuscript was last read, each with where it went, for whatever stood on it. */
	private renamed = new Map<string, string>();
	/** Takes down the watch kept on the page's box. */
	private releaseStreamWatch: (() => void) | null = null;
	/** Stops telling the page which of its margins is in use. */
	private releaseMarginUse: (() => void) | null = null;
	/** Where the outermost milestone label stands, as the last look at the labels found it. */
	private milestoneEdge: number | null = null;
	/** The furthest a milestone label has reached from the column, for the lane the wheel leaves them. */
	private milestoneReach = 0;
	/** Whether the column stood out of a dimmed area as a sheet when the page was last told. */
	private sheet = false;
	/** The size of the labels' type, read once a dress of the app. */
	private milestoneType: number | null = null;
	/** Takes down the writing faces the bar carries on mobile, where it carries any. */
	private releaseWritingFaces: (() => void) | null = null;
	/** The toolbar's two writing-mode buttons, repainted as settings move. */
	private readonly modeToggles: Partial<
		Record<'typewriter' | 'focus', HTMLButtonElement>
	> = {};
	/**
	 * The view's own keys: the chords, and the find bar's two ways in. The
	 * bar's keys stand on these while it is open, and the view wears the
	 * bar's scope in place of this one, as a note wears its search's.
	 */
	private readonly baseScope: Scope;
	/** The find bar, built the first time it is asked for and kept after. */
	private searchBar: StreamSearchBar | null = null;
	/** Whether the find bar is up above the page. */
	private searchOpen = false;
	/** What the find bar finds, across the whole manuscript. */
	private readonly search: StreamSearch;
	/**
	 * The `[[` popup's feed, fetched once per quiet stretch and shared by
	 * every keystroke. Nulled whenever the project may have changed shape,
	 * so a member created mid-writing appears on the next popup.
	 */
	private wikilinkTargets: Promise<readonly WikilinkTarget[]> | null = null;
	/**
	 * The mention machinery's feed, fetched once per quiet stretch and shared
	 * by both halves: the roster's matcher and the reader's ignore rules.
	 * Nulled with the wikilink feed above, for the same reasons.
	 */
	private mentionFeed: Promise<MentionFeedState | null> | null = null;
	private mentionProject: string | null = null;
	/** The feed's last answer, for the synchronous ask the editor makes. */
	private mentionState: MentionFeedState | null = null;
	/**
	 * The manuscript's per-note totals, for the milestones that run on
	 * through the book. Fetched apart from the mention feed, because a cold
	 * walk of a long book must not hold up the dress of the notes on the
	 * page, and nulled with it. Null while no such count is asked for.
	 */
	private milestoneFeed: Promise<ReadonlyMap<string, number> | null> | null =
		null;
	/** That feed's last answer, for the synchronous asks both halves make. */
	private milestoneTotals: ReadonlyMap<string, number> | null = null;
	/**
	 * Whether a dress has run without the totals since they were last asked
	 * for, so their arrival knows whether anything on the page waits on it.
	 */
	private milestonesWithheld = false;
	/** The later notes' re-dress, a beat after the editing note's total moved. */
	private milestoneTimer: number | null = null;

	/** One trailing timer per segment behind the editor's geometry events. */
	private readonly revisionRailTimers = new Map<string, number>();
	/**
	 * The manuscript order of the revisions, held while the feed, the model
	 * and every mounted note's last dressing hold: the order places each
	 * revision by the body its note was dressed from, so a note dressed again
	 * is a new reading.
	 */
	private revisionOrderMemo: {
		revisions: readonly Revision[];
		segments: readonly unknown[];
		dressings: readonly unknown[];
		order: readonly Revision[];
	} | null = null;
	/**
	 * The manuscript order of each thread's occurrences, held on the same
	 * three things the revisions' order is. A card's arrows walk the chain
	 * of its OWN thread -- a payoff is answered by looking back at what it
	 * pays off, not at the next thread's plant three chapters on -- so this
	 * is a map from thread to chain rather than one list.
	 */
	/**
	 * Whether the project has an occurrence waiting to be relinked, as the
	 * last sweep of the chapters found it for the feed it answered: what the
	 * context menu reads to offer the relink entry, since a menu is built in
	 * the moment and a sweep reads chapters.
	 */
	private unresolvedSweep: {
		feed: readonly Foreshadowing[];
		/** The stamps of the chapters carrying occurrences when the sweep ran. */
		stamps: string;
		any: boolean;
	} | null = null;
	private unresolvedSweepPending: {
		feed: readonly Foreshadowing[];
		stamps: string;
	} | null = null;
	private occurrenceOrderMemo: {
		foreshadowings: readonly Foreshadowing[];
		segments: readonly unknown[];
		dressings: readonly unknown[];
		chains: ReadonlyMap<string, readonly ForeshadowingOccurrence[]>;
	} | null = null;

	/**
	 * The one revision being made right now, view-local until saved. The shape
	 * the rail draws it from, so the card and the record it becomes are read
	 * off one thing -- the witnesses either side included, which is how the
	 * spot is proved again at save time.
	 */
	private revisionDraft: RevisionDraft | null = null;
	/** The room settleTail last put below the last note, in pixels. */
	private tail = 0;
	/** Where the reader is: the note under the top edge and the distance into it. */
	private place: ReadingPlace | null = null;
	/** A place handed in from outside and not yet stood at. */
	private placeOwed = false;
	/** The scroll offset as it was last seen, moved by the reader or by this view. */
	private lastScrollTop = 0;
	/** The dress the page wears, so a refresh can tell a change from a repeat. */
	private presentationShape = '';
	/** The change of dress being held still, if one is; a newer one takes over. */
	private settlingLook: object | null = null;
	/** The dress popover, while it is open under the bar's palette button. */
	private presentationPanel: PresentationPanel | null = null;
	/**
	 * Raised while this view is the one moving the page.
	 *
	 * Taking a window down shrinks the page under the scroll position, and the
	 * browser pulls the scroll back to fit — which arrives as a scroll event
	 * indistinguishable from the reader's own. Answered as though the reader had
	 * scrolled, it picks whatever note happens to be under the reading line
	 * halfway through the teardown and sets off a second pass, which then lands
	 * on top of the first: measured, a note asked for by name arrived, was placed
	 * exactly, and was moved three thousand pixels ninety milliseconds later.
	 */
	private settling = 0;
	/** The queue that keeps window changes from running over one another. */
	private windowing: Promise<void> = Promise.resolve();
	/** One activation at a time: see `activateSegment`. */
	private editing: Promise<void> = Promise.resolve();
	private saveTimer: number | null = null;
	private saveWindow: Window | null = null;
	/** The flush in progress, if any: the next one waits its turn behind it. */
	private saving: Promise<void> = Promise.resolve();
	/** How many flushes are queued or running. While one is, a note's body here is not yet what its save will leave. */
	private flushesUnderWay = 0;
	/** The refresh under way, with any asked for meanwhile, for whoever must wait it out. */
	private refreshRun: Promise<void> | null = null;
	/** A refresh asked for while one was running, run once that one is done. */
	private refreshAgain = false;
	/** A refresh that landed while hidden, owed at the next reveal. */
	private refreshQueuedWhileHidden = false;
	/** The project the cached wikilink targets were fetched for. */
	private wikilinkProject: string | null = null;
	private readonly t = (
		key: string,
		vars?: Record<string, string | number>,
	): string =>
		this.host.translateForProject(this.model?.locale ?? null, key, vars);

	constructor(leaf: WorkspaceLeaf, host: ManuscriptHost) {
		super(leaf);
		this.host = host;
		// The chords live in the view's scope, not only in the editor's
		// keymap, because Obsidian binds Cmd/Ctrl+B, I and E to its own
		// editor commands by default and consumes them at the window before
		// CodeMirror can see a key. A view's scope outranks those bindings
		// exactly while the view is focused, which is exactly the reach these
		// three should have. The editor keymap keeps the same bindings for
		// anyone who unbinds Obsidian's.
		const scope = new Scope(this.app.scope);
		this.scope = scope;
		this.baseScope = scope;
		this.search = new StreamSearch(this.searchHost());
		scope.register(['Mod'], 'e', () => {
			// One way only: back to prose. Opening an editor is the click's
			// job, which lands the caret under the clicked words; a blind
			// toggle would jump the page by the difference between prose
			// and Markdown heights. While reading, the press is passed on.
			if (this.editingPath === null || !this.holdsWritingFocus()) return true;
			void this.stopEditing().catch((error: unknown) => {
				this.showError(error);
			});
			return false;
		});
		const chord = (key: string, command: SegmentEditorCommandId): void => {
			scope.register(['Mod'], key, () => {
				// With no note being written in, or with the caret somewhere
				// that is not this view, the press is not this view's: passed
				// on rather than swallowed.
				if (this.editingPath === null || !this.holdsWritingFocus()) return true;
				this.execToolbar(command);
				return false;
			});
		};
		chord('b', 'bold');
		chord('i', 'italic');
		// The find bar, at the keys the app searches a note with: Mod+F, and
		// Mod+Alt+F with the replace row open. The letter is the key's name, as
		// the app registers its own: on a Mac, Option types another character.
		scope.register(['Mod'], 'F', () => this.openSearchFromKeys(false));
		scope.register(['Mod', 'Alt'], 'F', () => this.openSearchFromKeys(true));
		// F2 on a row of the wheel renames its chapter, as it renames a file
		// in the file explorer. The app binds F2 to its own rename and reads
		// it at the window, so the wheel never hears the key: it is answered
		// here, and passed on wherever no row holds the keys.
		scope.register([], 'F2', () => {
			const path = this.contents?.held() ?? null;
			if (path === null) return true;
			this.pressRenameChapter(path);
			return false;
		});
	}

	/**
	 * Whether the caret is anywhere in this view.
	 *
	 * A view's scope outranks Obsidian's own bindings while the leaf is the
	 * active one, which is not the same as the author working in it: the
	 * typography popover is parented to the body, so a slider, a dropdown or a
	 * toggle inside it holds the caret while the leaf stays active. Cmd+B
	 * pressed there ran the bold command against the note behind the panel and
	 * Cmd+E ended the writing session from inside it, neither of them anywhere
	 * the author was looking. Measured against the leaf rather than the page,
	 * so the header and the toolbar still count as this view.
	 */
	private holdsFocus(): boolean {
		const active = this.containerEl.doc.activeElement;
		return active !== null && this.containerEl.contains(active);
	}

	/**
	 * Whether the caret is in this view somewhere the chords may act from:
	 * anywhere but the find bar, whose boxes are for typing a query. Mod+B
	 * pressed there would bold the note behind it, out of sight.
	 */
	private holdsWritingFocus(): boolean {
		return this.holdsFocus() && this.searchBar?.hasFocus() !== true;
	}

	getViewType(): string {
		return MANUSCRIPT_VIEW_TYPE;
	}

	getDisplayText(): string {
		return this.model === null
			? this.t('manuscript.title')
			: this.t('manuscript.titleFor', { project: this.model.projectTitle });
	}

	getIcon(): string {
		return 'scroll-text';
	}

	/**
	 * The title said again where the app shows it: in the tab, and in the bar
	 * over the view, which the app wrote once, as the leaf opened, before the
	 * stream knew its project.
	 */
	relabelHeader(): void {
		this.shownTitle = this.getDisplayText();
		relabelLeafHeader(this, this.shownTitle);
	}

	/** The language the interface speaks to the project on the page. */
	private language(): ProjectLanguage {
		return this.host.localeForProject(this.model?.locale ?? null);
	}

	getState(): Record<string, unknown> {
		return { projectPath: this.projectPath, anchorPath: this.anchorPath };
	}

	/**
	 * Where the reader is, for the leaf Obsidian builds from this one: a
	 * split of the tab, a tab brought back from history, the view rebuilt
	 * after a reload. The project and the anchor travel in the view state;
	 * the place is ephemeral, as Obsidian's own scroll positions are, and
	 * without it every one of those leaves opened at the top of the book.
	 */
	getEphemeralState(): Record<string, unknown> {
		const place =
			(this.streamEl?.isShown() === true ? this.measurePlace() : null) ??
			this.place;
		return place === null
			? {}
			: { scroll: { path: place.path, offset: place.offset } };
	}

	setEphemeralState(state: unknown): void {
		const scroll =
			typeof state === 'object' && state !== null
				? (state as { scroll?: unknown }).scroll
				: undefined;
		if (!isReadingPlace(scroll)) return;
		this.place = { path: scroll.path, offset: scroll.offset };
		this.placeOwed = true;
		this.recoverPlace();
	}

	/** The loaded owner, for command routing when its workspace tab becomes active. */
	workspaceProjectContext(): { path: string; locale: ManuscriptModel['locale'] } | null {
		const model = this.model;
		if (model === null ||
			(this.projectPath !== null && model.projectPath !== this.projectPath)) return null;
		return { path: model.projectPath, locale: model.locale };
	}

	/** Read back by the host whenever this stream's writing may have moved. */
	writingContext(): ManuscriptWritingContext {
		const entry =
			this.editingPath === null
				? undefined
				: this.mounted.get(this.editingPath);
		return {
			projectPath: this.model?.projectPath ?? this.projectPath,
			editingPath: this.editingPath,
			body:
				entry === undefined ? null : (entry.pending ?? entry.text.body),
			selection: this.editingPath === null ? null : this.editingSelection,
		};
	}

	async setState(state: unknown, result: ViewStateResult): Promise<void> {
		const candidate =
			typeof state === 'object' && state !== null
				? (state as Record<string, unknown>)
				: {};
		const next: ManuscriptViewStateSnapshot = {
			projectPath:
				typeof candidate.projectPath === 'string' ? candidate.projectPath : null,
			anchorPath:
				typeof candidate.anchorPath === 'string' ? candidate.anchorPath : null,
		};
		const changed =
			next.projectPath !== this.projectPath ||
			next.anchorPath !== this.anchorPath;
		this.projectPath = next.projectPath;
		this.anchorPath = next.anchorPath;
		this.stateDelivered = true;
		await super.setState(state, result);
		if (changed || this.model === null) {
			this.activePath = next.anchorPath;
			await this.refresh();
		}
	}

	async onOpen(): Promise<void> {
		this.contentEl.addClass('snowflake-method-manuscript-view');
		keepEscapeInView(this);
		// Focus mode gives a margin back whole while the wheel or a card in
		// it is in use, and the stylesheet reads which from the page.
		this.releaseMarginUse = watchMarginUse(this.contentEl);
		// The dress popover shows the ground for the mode in force; a theme
		// change may have swapped the mode under it, so it closes and reopens
		// right rather than showing the other mode's tints.
		this.registerEvent(
			this.app.workspace.on('css-change', () => {
				this.closePresentationPanel();
				// The milestone labels are set in the theme's type: the lane the
				// wheel leaves them is measured afresh under a new one.
				this.milestoneType = null;
				this.milestoneReach = 0;
				this.syncMarginRoom();
			}),
		);
		// The two moments at which the browser may have forgotten where the
		// page stood: see `recoverPlace`.
		this.registerEvent(
			this.app.workspace.on('layout-change', () => {
				this.recoverPlace();
			}),
		);
		this.registerEvent(
			this.app.workspace.on('active-leaf-change', (leaf) => {
				if (leaf !== this.leaf) return;
				this.host.marginCards.prefer(this);
				this.host.contents.prefer(this);
				this.recoverPlace();
			}),
		);
		// A leaf Obsidian restores gets its state after onOpen. Rendering before
		// it lands would paint whichever project happens to be current.
		if (this.stateDelivered) await this.refresh();
	}

	async onClose(): Promise<void> {
		this.closing = true;
		this.dropCaretCard();
		this.host.marginCards.retire(this);
		this.host.contents.retire(this);
		this.dropContents();
		this.releaseMarginUse?.();
		this.releaseMarginUse = null;
		if (this.marginViewportFrame !== null) {
			this.contentEl.win.cancelAnimationFrame(this.marginViewportFrame);
			this.marginViewportFrame = null;
		}
		this.closePresentationPanel();
		this.closeSearch();
		this.searchBar?.destroy();
		this.searchBar = null;
		// Guarded step by step: this is teardown, and a single rejection --
		// a parting save hitting a conflict, one segment's unmount going
		// wrong -- must not stop what follows. An EditorView that teardown
		// never reaches keeps its window listeners and retries its stale
		// scroll target on every resize for the life of the window, logging
		// a layout-read error each time.
		try {
			await this.flushPendingSave();
		} catch (error) {
			console.error('Snowflake: the parting save failed', error);
		}
		this.clearSaveTimer();
		if (this.milestoneTimer !== null) {
			this.contentEl.win.clearTimeout(this.milestoneTimer);
			this.milestoneTimer = null;
		}
		for (const path of [...this.mounted.keys()]) {
			try {
				await this.unmountSegment(path);
			} catch (error) {
				console.error('Snowflake: could not unmount a segment', path, error);
			}
		}
		// Whatever the loop could not take down, the backend still destroys.
		this.backend.destroyAll();
		this.releaseWritingFaces?.();
		this.releaseWritingFaces = null;
		this.contentEl.empty();
	}

	/** Owes the next reveal a refresh, for events that landed off screen. */
	queueRefreshWhenShown(): void {
		this.refreshQueuedWhileHidden = true;
	}

	onResize(): void {
		if (this.containerEl.isShown()) this.syncMargins();
		if (!this.refreshQueuedWhileHidden || !this.containerEl.isShown()) return;
		this.refreshQueuedWhileHidden = false;
		void this.refresh().catch((error: unknown) => {
			this.showError(error);
		});
	}

	/**
	 * Told whether the column stands out of a dimmed area as a sheet, which
	 * it does on the page being written while focus is on and the area is
	 * dimmed. The word milestones stand clear of a sheet, further out than
	 * on a page without one, so as the sheet comes or goes the margins are
	 * asked again, of a page whose pane has not changed, and the lane the
	 * wheel leaves the milestones starts over with them. Told the same
	 * again, nothing is asked. A page put away asks when it is shown.
	 */
	sheetDrawn(drawn: boolean): void {
		if (drawn === this.sheet) return;
		this.sheet = drawn;
		this.milestoneReach = 0;
		if (this.containerEl.isShown()) this.syncMargins();
	}

	/**
	 * What stands in the margins, asked again of a page whose pane or whose
	 * column has just changed: every card level with its words, the room
	 * either margin has, and the wheel on the page's chapter. A resized pane
	 * asks, and so does a change of dress, which moves the words under the
	 * cards and, by the column's width, the margins themselves.
	 */
	private syncMargins(): void {
		// The rail's room and every card's height answer to the pane.
		for (const entry of this.mounted.values()) {
			if (entry.rail !== null) this.syncSegmentRail(entry);
		}
		this.syncMarginRoom();
		this.publishMarginCards();
		// A wheel turned to another chapter while its tab was put away had
		// no layout to turn in: it is stood on the page's chapter now.
		if (this.contentsShown) this.contents?.settle();
	}

	/**
	 * The reading under way, over, however it ended; at once where there is
	 * none. For the host as the app starts, which keeps the app's picture of
	 * the last session over the window until the panes under it are drawn.
	 * Nothing is asked for here, and a failure stays its asker's to report.
	 */
	whenRead(): Promise<void> {
		return this.refreshRun === null
			? Promise.resolve()
			: this.refreshRun.then(
					() => undefined,
					() => undefined,
				);
	}

	/**
	 * Re-reads the manuscript and shows whatever changed.
	 *
	 * Called from every Vault event that touches the project, including the ones
	 * this view's own saves raise, so it must not be a rebuild. When the shape of
	 * the manuscript is the same it only re-renders the segments whose files have
	 * actually moved on, and it never touches the one being written in: taking an
	 * editor down under an author because they typed is the failure mode this
	 * whole method exists to avoid.
	 */
	async refresh(): Promise<void> {
		this.refreshQueuedWhileHidden = false;
		if (this.refreshRun !== null) {
			// Asked for while one was running: what the running one loaded is
			// already out of date, and dropping the request left the page showing
			// one project while the leaf had been told to show another.
			this.refreshAgain = true;
			// And waited for. Whoever has just made a note, renamed one or
			// thrown one away goes on to act on the manuscript as it now
			// stands, and being handed back at once left them holding the one
			// from before: a new note the page could not find, and a window
			// thrown to the head of the book for it. A failure is the first
			// asker's to report.
			const failed = await this.refreshRun.then(
				() => false,
				() => true,
			);
			// A reading that ended well came back for everything asked of it
			// meanwhile. One that failed did not, or failed doing so, and
			// going on from here was going on with the old manuscript after
			// all. Another asker left the same way may have begun the
			// reading again already, after this one asked: that reading
			// answers this asker, its failure included. Otherwise the
			// reading is begun again here.
			if (!failed) return;
			const begun = this.refreshRun;
			if (begun !== null) {
				await begun;
				return;
			}
		}
		const run = (async () => {
			try {
				do {
					this.refreshAgain = false;
					await this.refreshOnce();
				} while (this.refreshAgain);
			} finally {
				// Let go of here, in the same breath as the last look at the
				// flag: an asker arriving between this and anything later
				// would wait on a run that is over and be answered by none.
				this.refreshRun = null;
			}
		})();
		this.refreshRun = run;
		await run;
	}

	/** One reading of the manuscript and the page brought level with it. */
	private async refreshOnce(): Promise<void> {
		this.wikilinkTargets = null;
		this.mentionFeed = null;
		this.mentionState = null;
		this.milestoneFeed = null;
		this.milestoneTotals = null;
		const settings = this.host.manuscriptWindowSettings();
		const previousShape = this.shape;
		const previousHeaders = this.headerShape;
		const before = this.model?.segments ?? [];
		this.model = await this.host.loadManuscript(this.projectPath);
		// Whatever stood on a note renamed since the last reading stands on
		// the name it has now, and a page whose own chapter has gone is given
		// the one beside it, both before the window is drawn round anything.
		const carried = this.carryRenames();
		const lost = this.reseatActive(before);
		this.shape = shapeOf(this.model);
		this.headerShape = headerShapeOf(settings);
		// The writing count reads this stream's context back, and the model
		// is half of that context: a count taken while it was still loading
		// spoke for the wrong project, and nothing else would correct it.
		this.host.manuscriptWritingChanged();
		// The title names the project, and speaks the interface's language.
		if (this.getDisplayText() !== this.shownTitle) this.relabelHeader();
		// The modes are classes and nothing else, so flipping one moves nothing.
		this.contentEl.toggleClass(
			'snowflake-method-typewriter',
			settings.typewriter,
		);
		this.contentEl.toggleClass(
			'snowflake-method-focus',
			settings.focusLevel !== 'off',
		);
		// The toolbar's pair wears the same truth: lit and captioned anew.
		this.paintModeToggle('typewriter');
		this.paintModeToggle('focus');
		// The page speaks the project's language, not the app's: hyphenation
		// dictionaries and CJK font fallback follow this tag, and an English
		// manuscript under a Chinese Obsidian should still break its words.
		if (this.model === null) this.contentEl.removeAttribute('lang');
		else this.contentEl.setAttribute('lang', this.model.locale);
		this.applyPresentation();
		// The popover shows the Enter toggle too, which is no part of the
		// dress the shape above memoises: kept in step here, cheaply.
		//
		// Read afresh rather than from the snapshot taken at the top of this
		// method: loading a manuscript is awaited, and a slider dragged in
		// the popover during that wait would be handed back the value it had
		// before the drag -- the handle snapping back while the page kept
		// the new measure, and the next drag starting from the wrong stop.
		this.presentationPanel?.sync(
			this.host.manuscriptWindowSettings().presentation,
		);

		const project = this.model?.projectPath ?? null;
		if (
			this.streamEl !== null &&
			this.renderedProject === project &&
			(this.model?.segments.length ?? 0) > 0
		) {
			// A note arriving, leaving, being cut in two or joined to the next is
			// a change to what is on the page, not a reason to build a new one.
			// Rebuilding threw the reader to the top of a note every time they
			// added one — and rendered every note in the window to do it, when
			// planWindow already knows which have arrived and which have gone.
			// A setting they just flipped is no reason to move them either, so
			// the chrome is redrawn where it stands. Nor is a change of the
			// interface language, which leaves every word the chrome was drawn
			// with in the old one.
			const reshaped = this.shape !== previousShape;
			const relabel = this.drawnLanguage !== this.language();
			// A label in another language can be longer: the bar may wrap, and
			// a button at the head of the book take another line above the
			// reader. The page is held where it stood through the redraw.
			const release = relabel ? this.holdView() : null;
			if (reshaped || relabel) this.redrawBoundaries();
			if (reshaped || relabel || this.headerShape !== previousHeaders) {
				this.redrawHeaders();
			}
			if (relabel) this.relabelChrome();
			release?.();
			await this.applyWindow();
			await this.refreshMountedBodies();
			if (lost || carried.active !== null || carried.place !== null) {
				await this.settleCarried(carried);
			}
			// The notes that did not re-render keep their old dress, and the
			// roster behind it may be why this refresh fired: a member just
			// created should light up where it already stands.
			this.applyMentionMode();
			// And the find bar's count is the manuscript's, wherever it changed.
			this.searchBar?.setReplaceAllowed(this.model?.readOnly !== true);
			void this.search.reconcile().catch((error: unknown) => {
				this.showError(error);
			});
			return;
		}

		const editing = this.editingPath;
		await this.render();
		if (
			editing !== null &&
			this.model?.segments.some((segment) => segment.path === editing) === true
		) {
			await this.activateSegment(editing);
		}
	}

	/**
	 * Told that a note has taken a new name, from the wheel or from anywhere
	 * else in the app. Kept until the manuscript is next read, when whatever
	 * stood on the old name is moved onto the new one.
	 */
	noteRenamed(from: string, to: string): void {
		// A name taken again before the manuscript was read: the note that
		// came to it earlier has moved on with it.
		let followed = false;
		for (const [earlier, later] of this.renamed) {
			if (later !== from) continue;
			this.renamed.set(earlier, to);
			followed = true;
		}
		// Only a note the stream stands on, or holds on its page, has
		// anything to carry. A project folder moved renames every note in
		// it, each told to every stream, and none of those is worth keeping.
		const stood =
			from === this.activePath ||
			from === this.anchorPath ||
			from === this.place?.path ||
			this.mounted.has(from);
		if (stood || followed) this.renamed.set(from, to);
	}

	/**
	 * Moves whatever stood on a renamed note onto the name it has now: the
	 * note the stream was opened from and the place kept for a tab put away.
	 * Answers with the two things that cannot simply be renamed, because the
	 * window has yet to take the old note down and put the new one up: the
	 * page's own chapter, and where the reader stands when the note under
	 * the top of the page is a renamed one, measured while it is still up.
	 */
	private carryRenames(): CarriedRenames {
		const renamed = this.renamed;
		if (renamed.size === 0) return { active: null, place: null };
		this.renamed = new Map();
		if (this.anchorPath !== null) {
			this.anchorPath = renamed.get(this.anchorPath) ?? this.anchorPath;
		}
		if (this.place !== null) {
			this.place = {
				...this.place,
				path: renamed.get(this.place.path) ?? this.place.path,
			};
		}
		const active =
			this.activePath === null ? undefined : renamed.get(this.activePath);
		const stream = this.streamEl;
		const stood =
			stream !== null && stream.isShown() ? this.measurePlace() : null;
		const under = stood === null ? undefined : renamed.get(stood.path);
		return {
			active: active ?? null,
			place:
				stood === null || under === undefined
					? null
					: { path: under, offset: stood.offset },
		};
	}

	/**
	 * Keeps the page's chapter one the manuscript still holds.
	 *
	 * A chapter deleted or renamed in the file explorer is gone from the
	 * manuscript under the name the page knew it by. Left pointing at it,
	 * the window could not find its centre and fell back to the head of the
	 * book: measured on eight chapters, deleting the last took the seventh
	 * off the page with it, since a window drawn round the first chapter
	 * reaches only the sixth. The chapter that stood before it is the page's
	 * instead, or the one after where it was the first. Says whether the
	 * page's chapter had gone.
	 */
	private reseatActive(before: readonly { path: string }[]): boolean {
		const active = this.activePath;
		const segments = this.model?.segments ?? [];
		if (
			active === null ||
			segments.some((segment) => segment.path === active)
		) {
			return false;
		}
		const at = before.findIndex((segment) => segment.path === active);
		if (at === -1) return false;
		const held = new Set(segments.map((segment) => segment.path));
		const neighbour =
			before
				.slice(0, at)
				.reverse()
				.find((segment) => held.has(segment.path)) ??
			before.slice(at + 1).find((segment) => held.has(segment.path));
		if (neighbour === undefined) return false;
		this.activePath = neighbour.path;
		return true;
	}

	/**
	 * Stands the page right once the window has been drawn round a
	 * manuscript in which a note under the reader changed its name, or the
	 * page's own chapter went.
	 *
	 * A renamed chapter is the same chapter, and is the page's again now
	 * that it is back up under its new name. Not before: pointed at first it
	 * is a note newly put up, and the window takes the reader to the top of
	 * one of those. The reader is then stood where they were in it, which
	 * the window's own hold cannot do for the last chapter of a book, there
	 * being no note after it to hold on to. A chapter that went for good
	 * leaves its neighbour, and which of the two beside it the page is now
	 * in is read off the page.
	 */
	private async settleCarried(carried: CarriedRenames): Promise<void> {
		if (carried.active !== null && this.mounted.has(carried.active)) {
			this.activePath = carried.active;
		}
		if (carried.place !== null) await this.restorePlace(carried.place);
		// Off the page, and only off a page that is on the screen: a tab put
		// away measures nothing, and every chapter would read as the last.
		if (carried.active === null && this.streamEl?.isShown() === true) {
			this.readActiveFromPage();
		}
		await this.applyWindow();
	}

	/**
	 * Replaces each mounted segment's header in place.
	 *
	 * A header is a fixed height whether it holds a path, a number, both or
	 * neither, so swapping one changes nothing above it and the page does not
	 * move. Rebuilding the stream to show the same words differently would.
	 */
	private redrawHeaders(): void {
		for (const entry of this.mounted.values()) {
			const segment = this.model?.segments.find(
				(candidate) => candidate.path === entry.path,
			);
			if (segment === undefined) continue;
			entry.el.querySelector('.snowflake-method-segment-header')?.remove();
			entry.el.prepend(this.renderSegmentHeader(entry.el, segment));
		}
	}

	/**
	 * Replaces the line below each mounted note, because what it offers is not
	 * about that note but about the one after it.
	 *
	 * A rule drawn while its note was the last in the book offers only a new
	 * note; once there is a note after it, the same rule should offer to fold
	 * the two together — and it named the note it would fold in, so a rename
	 * moves on too. Neither reached the page: the rules were drawn once, when
	 * the note mounted, and a manuscript that had grown a second note kept
	 * telling the author there was nothing to merge until they closed the stream
	 * and opened it again. Same height, same place, so nothing moves.
	 */
	private redrawBoundaries(): void {
		for (const entry of this.mounted.values()) {
			const segment = this.model?.segments.find(
				(candidate) => candidate.path === entry.path,
			);
			if (segment === undefined) continue;
			entry.el
				.querySelector(':scope > .snowflake-method-segment-boundary')
				?.remove();
			this.renderBoundary(entry.el, { after: segment.path });
		}
	}

	/**
	 * Reloads segments whose files changed elsewhere, leaving typing alone.
	 *
	 * The segment open for writing is reloaded too, into the editor rather than
	 * over it: a note edited in an ordinary tab is the same note, and the stream
	 * showing an older copy of it is the stream being wrong. Only unsaved text
	 * holds an update off, because there is no way to take one without deciding
	 * which of the two versions loses — and the save that follows refuses to
	 * clobber, which is where that decision belongs.
	 *
	 * A note the Vault has not touched is left unopened. This runs on every
	 * Vault event, and in the ordinary case — the author typing in one segment —
	 * every other note held here is exactly as it was.
	 */
	private async refreshMountedBodies(): Promise<void> {
		let release: (() => void) | null = null;
		for (const entry of this.mounted.values()) {
			if (entry.pending !== null) continue;
			if (this.host.manuscriptSegmentStamp(entry.path) === entry.text.stamp) {
				continue;
			}
			try {
				const text = await this.host.readManuscriptSegment(entry.path);
				const changed = text.revision !== entry.text.revision;
				// Taken even when nothing changed: a file can be rewritten with the
				// same text in it, and the new stamp is what stops this reading it
				// again on every refresh from here on.
				entry.text = text;
				if (!changed) continue;
				// Held from the first note that has actually changed, and not before,
				// so a refresh finding nothing to do measures nothing. A note whose
				// text changed is a note whose height changed, and everything below
				// it moves by the difference.
				release ??= this.holdPosition();
				if (entry.editor === null) await this.renderSegmentBody(entry);
				else entry.editor.write(text.body);
			} catch (error) {
				this.showError(error);
			}
		}
		release?.();
	}

	/** The segment being written in, so the plugin can leave its file alone. */
	editingSegment(): string | null {
		return this.editingPath;
	}

	/** True once there is a manuscript to move around in. */
	hasSegments(): boolean {
		return (this.model?.segments.length ?? 0) > 0;
	}

	/** Whether the find bar may replace: never in a read-only manuscript. */
	canReplace(): boolean {
		return this.model !== null && !this.model.readOnly;
	}

	/** The note the page is centred on, for the commands that act on "this note". */
	activeSegment(): string | null {
		return this.activePath;
	}

	/** The whole manuscript as plain text files, the unsaved text saved first. */
	async exportWholeManuscript(): Promise<void> {
		const model = this.model;
		if (model === null) return;
		await this.flushPendingSave();
		await this.host.exportManuscript(model.projectPath);
	}

	async exportActiveSegment(): Promise<void> {
		if (this.activePath !== null) await this.exportSegment(this.activePath);
	}

	async copyActiveSegment(): Promise<void> {
		if (this.activePath !== null) await this.copySegment(this.activePath);
	}

	private async exportSegment(path: string): Promise<void> {
		const model = this.model;
		if (model === null) return;
		await this.flushPendingSave();
		await this.host.exportManuscriptSegment(model.projectPath, path);
	}

	/**
	 * One note's plain text onto the clipboard -- this window's clipboard,
	 * which in a popout is the popout's own -- with a notice, since nothing on
	 * the page changes to say it happened.
	 */
	private async copySegment(path: string): Promise<void> {
		const model = this.model;
		if (model === null) return;
		await this.flushPendingSave();
		const text = await this.host.manuscriptSegmentPlainText(model.projectPath, path);
		if (text === null) return;
		await this.contentEl.win.navigator.clipboard.writeText(text);
		new Notice(this.t('messages.copiedNote'));
	}

	/** Moves the reader one segment along, loading it if it is not held yet. */
	async goToSegment(step: -1 | 1): Promise<void> {
		const segments = this.model?.segments ?? [];
		const index = segments.findIndex(
			(segment) => segment.path === this.activePath,
		);
		const next = segments[(index === -1 ? 0 : index) + step];
		if (next === undefined) return;
		await this.goTo(next.path);
	}

	/**
	 * Moves the reader to one note of the manuscript, and makes it the note the
	 * stream counts as having been opened at.
	 *
	 * This is what a stream already on screen does with a request to open at a
	 * note. Opening one delivers the note in the view state; a stream that is
	 * already there is never handed a new state, so without this it would take
	 * the focus and show whatever page it was left on.
	 */
	async revealSegment(path: string): Promise<void> {
		if (this.model?.segments.some((segment) => segment.path === path) !== true) {
			return;
		}
		this.anchorPath = path;
		await this.goTo(path);
	}

	/** Back to the note the stream was opened from. */
	async goToAnchor(): Promise<void> {
		const anchor = this.anchorPath;
		if (anchor === null) return;
		if (this.model?.segments.some((segment) => segment.path === anchor) !== true) {
			return;
		}
		await this.goTo(anchor);
	}

	/** Adds a note on one side of the one being read. */
	async insertBesideActive(side: 'before' | 'after'): Promise<void> {
		const segments = this.model?.segments ?? [];
		const index = segments.findIndex(
			(segment) => segment.path === this.activePath,
		);
		if (index === -1) return;
		const path = segments[index]?.path ?? '';
		// The note being read is the neighbour on either side: the new one
		// is made beside it, in its folder.
		await this.createSegment(side === 'after' ? { after: path } : { before: path });
	}

	private async goTo(path: string): Promise<void> {
		await this.deactivateSegment();
		this.activePath = path;
		await this.applyWindow();
		this.scrollToActive();
	}

	/**
	 * Notes where the author was writing, for the dashboard to offer them later.
	 *
	 * Only ever called from opening a note for editing, which is the one act
	 * that means it. Reading through a manuscript passes over dozens of notes
	 * and arriving at one says nothing about where the work is; the dashboard
	 * says "you were last writing in", and it has to be true.
	 */
	private remember(path: string): void {
		const projectId = this.model?.projectId;
		if (projectId === undefined) return;
		this.host.rememberManuscriptNote(projectId, path);
	}

	private async render(): Promise<void> {
		for (const path of [...this.mounted.keys()]) await this.unmountSegment(path);
		this.closePresentationPanel();
		this.releaseWritingFaces?.();
		this.releaseWritingFaces = null;
		this.dropContents();
		this.contentEl.empty();
		this.contentEl.removeClass('is-toolbar');
		this.toolbarButtons = [];
		this.streamEl = null;
		this.tail = 0;
		this.lastScrollTop = 0;
		// A place owed from outside outlives the page it was handed to.
		if (!this.placeOwed) this.place = null;
		const model = this.model;
		this.renderedProject = model?.projectPath ?? null;
		// Everything below is drawn afresh in the language spoken now, but the
		// find bar outlives the page it searched, words and all.
		const language = this.language();
		if (language !== this.drawnLanguage) this.searchBar?.relabel();
		this.drawnLanguage = language;
		if (model === null || model.segments.length === 0) {
			// Nothing left to search: the bar goes with the page it searched.
			this.closeSearch();
			this.renderEmpty();
			// And the sidebar hears that this stream has no chapter to list.
			this.syncContents();
			return;
		}
		// The column layout arrives with the bar and leaves with it, so the
		// empty state above keeps the layout it always had.
		this.contentEl.addClass('is-toolbar');
		this.renderToolbar();
		// The wheel stands between the bar and the page in the document, so
		// the Tab key reaches it before the chapters, and is laid over the
		// page's left margin by the measures `syncMarginRoom` publishes.
		this.mountContents();
		this.streamEl = this.contentEl.createDiv({
			cls: 'snowflake-method-manuscript-stream',
		});
		this.streamEl.addEventListener('scroll', this.onScroll);
		this.watchStreamBox(this.streamEl);
		// A find bar left open stands over the page built afresh, and is
		// asked again of the manuscript it now holds.
		const bar = this.searchOpen ? this.searchBar : null;
		if (bar !== null) {
			this.contentEl.insertBefore(bar.containerEl, this.streamEl);
			bar.setReplaceAllowed(model.readOnly !== true);
		}
		if (this.activePath === null) {
			this.activePath = this.anchorPath ?? model.segments[0]?.path ?? null;
		}
		await this.applyWindow();
		this.scrollToActive();
		if (this.placeOwed) this.recoverPlace();
		if (bar !== null) this.runSearch();
	}

	/**
	 * A manuscript with nothing in it yet, in the shape Obsidian gives an empty
	 * tab: a line saying so and the actions that answer it, rather than a dialog
	 * button dropped into the middle of a blank pane.
	 */
	private renderEmpty(): void {
		const empty = this.contentEl.createDiv({ cls: 'empty-state' });
		const container = empty.createDiv({ cls: 'empty-state-container' });
		container.createDiv({
			cls: 'empty-state-title',
			text: this.t(
				this.model === null ? 'manuscript.noProject' : 'manuscript.empty',
			),
		});
		if (this.model === null || this.model.readOnly) return;
		const actions = container.createDiv({ cls: 'empty-state-action-list' });
		renderEmptyStateAction(actions, this.t('manuscript.createFirst'), () => {
			void this.createSegment({ atEnd: true });
		});
	}

	/**
	 * The formatting bar above the stream: undo and redo, the heading levels,
	 * the inline marks, and the doors to the selection menu and the find bar.
	 * Always present while a manuscript is, and inert
	 * until a note is being written in — a bar that came and went with the
	 * editor would bounce the whole page under the reader every toggle.
	 */
	private renderToolbar(): void {
		this.fillToolbar(
			this.contentEl.createDiv({ cls: 'snowflake-method-manuscript-toolbar' }),
		);
	}

	/**
	 * The bar drawn again where it stands, in the language now spoken: its
	 * buttons' words are written once, as they are made. The writing faces
	 * ride it and go and come back with it, and the dress popover hangs off
	 * one of its buttons, so it is opened again on the new one.
	 */
	private redrawToolbar(): void {
		const old = this.contentEl.querySelector<HTMLElement>(
			':scope > .snowflake-method-manuscript-toolbar',
		);
		if (old === null) return;
		const dressed = this.presentationPanel !== null;
		// As a click elsewhere closes it: the author is not at the words, and
		// the caret is not sent back to them.
		this.presentationPanel?.close('pointer');
		this.releaseWritingFaces?.();
		this.releaseWritingFaces = null;
		const bar = this.contentEl.createDiv({
			cls: 'snowflake-method-manuscript-toolbar',
		});
		old.replaceWith(bar);
		this.fillToolbar(bar);
		// The count on the door to the sidebar is the stream's to say.
		this.publishMarginCards();
		const dress = bar.querySelector<HTMLElement>(
			'.snowflake-method-toolbar-presentation',
		);
		if (dressed && dress !== null) this.togglePresentationPanel(dress);
	}

	/**
	 * Says the page's chrome again in the language now spoken, where it
	 * stands: the tab's title, the bar, the buttons at the ends of the book,
	 * the cards in the margin, the wheel of chapters and the find bar.
	 * Nothing is mounted again, so the page keeps its place and a note being
	 * written keeps its editor; a card with a form open keeps the form, which
	 * holds the only copy of what is being typed. The chapters' headers and
	 * rules are the caller's to redraw, beside its own reasons to, and the
	 * milestones' words come with the dress it puts on after.
	 */
	private relabelChrome(): void {
		this.drawnLanguage = this.language();
		if (this.getDisplayText() !== this.shownTitle) this.relabelHeader();
		this.redrawToolbar();
		// The buttons at the head and the foot of the book, where the window
		// reaches them.
		const stream = this.streamEl;
		if (stream !== null) {
			const end = (side: 'start' | 'end'): boolean =>
				stream.querySelector(`:scope > .snowflake-method-manuscript-end.is-${side}`) !== null;
			const atStart = end('start');
			const atEnd = end('end');
			if (atStart || atEnd) this.renderEnds(atStart, atEnd);
		}
		for (const entry of this.mounted.values()) entry.rail?.relabel();
		this.contents?.relabel();
		this.searchBar?.relabel();
	}

	private fillToolbar(bar: HTMLElement): void {
		this.toolbarButtons = [];
		const button = (
			icon: string,
			label: string,
			act: (event: MouseEvent) => void,
		): HTMLButtonElement => {
			const el = bar.createEl('button', {
				cls: 'clickable-icon snowflake-method-toolbar-button',
				attr: { type: 'button' },
			});
			setIcon(el, icon);
			setTooltip(el, label);
			// Pressing a button must not lift the caret out of the editor:
			// the command acts on the selection the author is holding there.
			wireCaretKeepingPress(el, act);
			this.toolbarButtons.push(el);
			return el;
		};
		const command = (
			id: SegmentEditorCommandId,
			icon: string,
			key: string,
		): void => {
			button(icon, this.t(key), () => {
				this.execToolbar(id);
			});
		};
		const separator = (): void => {
			bar.createDiv({ cls: 'snowflake-method-toolbar-separator' });
		};
		// On mobile the app hides the status bar, so the writing count and
		// the session ride the stream's bar instead, at its head, where a
		// row that scrolls never loses them. The segment menu's door stands
		// beside them there: on a touch screen a long press in the text is
		// the system's own selection and opens no menu of the plugin's, so
		// this button is the one way to it, kept within a thumb's reach of
		// the session. On the desktop a right-click opens the menu, and the
		// button stands among the formatting instead. The find bar's button
		// follows the menu's door on either.
		this.releaseWritingFaces = this.host.mountWritingFaces(bar);
		const facesFirst = this.releaseWritingFaces !== null;
		const selection = (): void => {
			button('text-select', this.t('manuscript.toolbar.selection'), (event) => {
				this.openSelectionMenu(event);
			}).addClass('snowflake-method-toolbar-selection');
			// The find bar, opened as Mod+F opens it. Live while reading too:
			// the search reads the whole manuscript and edits nothing, so it
			// is not among the buttons an editor greys.
			const find = bar.createEl('button', {
				cls: 'clickable-icon snowflake-method-toolbar-button snowflake-method-toolbar-find',
				attr: { type: 'button' },
			});
			setIcon(find, 'search');
			setTooltip(find, this.t('manuscript.toolbar.search'));
			wireCaretKeepingPress(find, () => {
				this.openSearch(false);
			});
		};
		if (facesFirst) {
			selection();
			separator();
		}
		command('undo', 'undo-2', 'manuscript.toolbar.undo');
		command('redo', 'redo-2', 'manuscript.toolbar.redo');
		separator();
		command('heading-2', 'heading-2', 'manuscript.toolbar.heading2');
		command('heading-3', 'heading-3', 'manuscript.toolbar.heading3');
		button('heading', this.t('manuscript.toolbar.heading'), (event) => {
			this.openHeadingMenu(event);
		});
		separator();
		command('bold', 'bold', 'manuscript.toolbar.bold');
		command('italic', 'italic', 'manuscript.toolbar.italic');
		command('strikethrough', 'strikethrough', 'manuscript.toolbar.strikethrough');
		command('underline', 'underline', 'manuscript.toolbar.underline');
		command('highlight', 'highlighter', 'manuscript.toolbar.highlight');
		if (!facesFirst) selection();
		separator();
		// The page's dress, offered where the page is: the same controls as
		// the settings tab, over the manuscript, so a change is seen as it is
		// made. Live while reading too, so it is not among the buttons an
		// editor greys.
		const dress = bar.createEl('button', {
			cls: 'clickable-icon snowflake-method-toolbar-button snowflake-method-toolbar-presentation',
			attr: { type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' },
		});
		setIcon(dress, 'palette');
		setTooltip(dress, this.t('manuscript.toolbar.presentation'));
		wireCaretKeepingPress(dress, () => {
			this.togglePresentationPanel(dress);
		});
		// Which mentions the page marks, live while reading for the same
		// reason the dress is: it is how the page is read, not an edit.
		const mentions = bar.createEl('button', {
			cls: 'clickable-icon snowflake-method-toolbar-button snowflake-method-toolbar-mentions',
			attr: { type: 'button', 'aria-haspopup': 'menu' },
		});
		setIcon(mentions, 'scan-text');
		setTooltip(mentions, this.t('manuscript.toolbar.mentions'));
		wireCaretKeepingPress(mentions, (event) => {
			this.openMentionModeMenu(event);
		});
		// The wheel of chapters in the left margin, live while reading: a
		// switch where the margin holds the wheel, and where it does not, on
		// a phone or in a narrow pane, the door to the same wheel in the
		// sidebar. It stands beside the door to the other margin's cards.
		const contents = bar.createEl('button', {
			cls: 'clickable-icon snowflake-method-toolbar-button snowflake-method-toolbar-contents',
			attr: { type: 'button' },
		});
		setIcon(contents, 'table-of-contents');
		wireCaretKeepingPress(contents, () => {
			this.pressContents();
		});
		this.contentsToggle = contents;
		this.paintContentsToggle(true);
		// The margin cards in the sidebar, live while reading: on a phone, or
		// in a pane too narrow to show them beside the prose, it is where
		// they are read and answered. The count on it says how many the
		// chapters on the page carry, so a held-back card is never a secret.
		const cards = bar.createEl('button', {
			cls: 'clickable-icon snowflake-method-toolbar-button snowflake-method-toolbar-cards',
			attr: { type: 'button' },
		});
		setIcon(cards, 'messages-square');
		setTooltip(cards, this.t('manuscript.toolbar.marginCards'));
		this.toolbarCardCount = cards.createSpan({
			cls: 'snowflake-method-toolbar-count is-empty',
		});
		wireCaretKeepingPress(cards, () => {
			void this.openMarginCardsFromBar().catch((error: unknown) => {
				this.showError(error);
			});
		});
		// The manuscript as plain text, live while reading for the same reason
		// again: it reads the notes and edits none of them.
		const exporter = bar.createEl('button', {
			cls: 'clickable-icon snowflake-method-toolbar-button snowflake-method-toolbar-export',
			attr: { type: 'button' },
		});
		setIcon(exporter, 'book-down');
		setTooltip(exporter, this.t('manuscript.toolbar.export'));
		wireCaretKeepingPress(exporter, () => {
			void this.exportWholeManuscript().catch((error: unknown) => {
				this.showError(error);
			});
		});
		// The writing modes, one pair for the whole stream: they are the
		// author's rather than any note's, so they stand with the other
		// stream-wide controls instead of riding every segment's header.
		separator();
		this.renderModeToggle(bar, 'typewriter');
		this.renderModeToggle(bar, 'focus');
		this.refreshToolbar();
	}

	/** The dress popover, opened under its button or closed again. */
	private togglePresentationPanel(anchor: HTMLElement): void {
		if (this.presentationPanel !== null) {
			this.closePresentationPanel();
			return;
		}
		this.presentationPanel = openPresentationPanel({
			app: this.app,
			anchor,
			t: this.t,
			locale: () => this.host.localeForProject(this.model?.locale ?? null),
			look: () => this.host.manuscriptWindowSettings().presentation,
			set: (patch) => this.host.setManuscriptPresentation(patch),
			recentFonts: () => this.host.manuscriptWindowSettings().recentFonts,
			enterParagraph: () => this.host.manuscriptWindowSettings().enterParagraph,
			setEnterParagraph: (on) => this.host.setManuscriptEnterParagraph(on),
			// A manuscript that may not be written has nothing to format.
			...(this.model?.readOnly === true
				? {}
				: {
						oneClickFormat: () => {
							void this.formatInOneClick().catch((error: unknown) => {
								this.showError(error);
							});
						},
					}),
			onClose: (how) => {
				this.presentationPanel = null;
				// Back to the words, unless the author has clicked somewhere
				// else: they were writing before they reached for the dress.
				if (how !== 'pointer' && this.editingPath !== null) {
					this.backend.focus(this.editingPath);
				}
			},
		});
	}

	private closePresentationPanel(): void {
		this.presentationPanel?.close('view');
	}

	/**
	 * Every heading level in one menu: the four the bar has no button of its
	 * own for, alongside the two it has, so the menu reads as one ladder.
	 */
	private openHeadingMenu(event: MouseEvent): void {
		if (this.editingPath === null) return;
		const menu = new Menu();
		for (const level of [1, 2, 3, 4, 5, 6] as const) {
			menu.addItem((item) => {
				item.setTitle(this.t('manuscript.toolbar.headingLevel', { level }))
					.setIcon(`heading-${level}`)
					.onClick(() => {
						this.execToolbar(`heading-${level}`);
					});
			});
		}
		menu.showAtMouseEvent(event);
	}

	/**
	 * One shared fetch per quiet stretch: the promise itself is the cache,
	 * so keystrokes racing the first `[[` coalesce on it. A failed read is
	 * let go of, and the next popup simply asks again.
	 *
	 * Asked of the project on the page rather than the one the leaf was last
	 * told to show. The two part company while a refresh is in flight, and a
	 * link is not a label but a path written into a file: offering this
	 * project's entities over another project's chapter would put a link to a
	 * note that chapter cannot reach, and nothing afterwards would say so.
	 */
	private wikilinkTargetsFeed(): Promise<readonly WikilinkTarget[]> {
		const shown = this.model?.projectPath ?? this.projectPath;
		if (this.wikilinkTargets === null || this.wikilinkProject !== shown) {
			const fetched = this.host.listWikilinkTargets(shown);
			this.wikilinkTargets = fetched;
			this.wikilinkProject = shown;
			fetched.catch(() => {
				if (this.wikilinkTargets === fetched) this.wikilinkTargets = null;
			});
		}
		return this.wikilinkTargets;
	}

	/** A toolbar press, delivered to whichever note is being written in. */
	private execToolbar(command: SegmentEditorCommandId): void {
		const path = this.editingPath;
		if (path === null) return;
		this.backend.handle(path)?.exec(command);
	}

	/** The bar is live exactly while some note is being written in. */
	private refreshToolbar(): void {
		const disabled = this.editingPath === null;
		for (const el of this.toolbarButtons) el.disabled = disabled;
	}

	/**
	 * Opens the find bar from its keys, or hands the press on where there is
	 * no manuscript to search: the empty state has nothing for it to find.
	 */
	private openSearchFromKeys(replace: boolean): boolean {
		return !this.openSearch(replace);
	}

	/**
	 * Opens the find bar above the page, or brings the caret back to it when
	 * it is open already: on the words selected where the author was, else on
	 * the query it last held. Says whether there was a manuscript to open it
	 * over. Public because the command palette reaches for it too.
	 */
	openSearch(replace: boolean): boolean {
		if (this.streamEl === null || !this.hasSegments()) return false;
		const seed = this.searchSeed();
		const bar = (this.searchBar ??= this.buildSearchBar());
		// Directly above the page, under the formatting bar: where the app
		// puts its own, above a note.
		if (bar.containerEl.nextElementSibling !== this.streamEl) {
			this.contentEl.insertBefore(bar.containerEl, this.streamEl);
		}
		bar.setReplaceAllowed(this.model?.readOnly !== true);
		const opening = !this.searchOpen;
		this.searchOpen = true;
		this.scope = bar.scope;
		this.contentEl.addClass('is-searching');
		// Opened afresh, the bar is what was asked for, as the app's is: find
		// alone, or with the replace row. Already open, Mod+F only takes the
		// caret back to it and leaves the row as the author left it.
		bar.open(replace || opening ? replace : null, seed);
		// Searched afresh on opening, from where the reader stands now, and
		// for new words; a press that only brings the caret back moves nothing.
		if (opening || seed !== null) this.runSearch();
		return true;
	}

	private buildSearchBar(): StreamSearchBar {
		const report = (work: Promise<void>): void => {
			void work.catch((error: unknown) => {
				this.showError(error);
			});
		};
		const bar: StreamSearchBar = new StreamSearchBar(this.contentEl, this.baseScope, {
			t: this.t,
			onQuery: () => {
				this.runSearch();
			},
			onStep: (direction) => {
				report(this.search.step(direction));
			},
			onReplace: () => {
				report(this.search.replaceCurrent(bar.replacement()));
			},
			onReplaceAll: () => {
				report(this.search.replaceAll(bar.replacement()));
			},
			onClose: () => {
				this.closeSearch();
			},
			escapeOutside: () => this.escapeClosesSearch(),
		});
		// Built in the view's own document, and put in its place on opening.
		bar.containerEl.detach();
		return bar;
	}

	private runSearch(): void {
		const bar = this.searchBar;
		if (bar === null || !this.searchOpen) return;
		void this.search
			.setQuery(bar.query(), bar.searchOptions())
			.catch((error: unknown) => {
				this.showError(error);
			});
	}

	/**
	 * Closes the find bar and takes its matches off the page; the query is
	 * kept for the next time. A caret that was in the bar goes back to the
	 * note being written in, onto the match the bar stood on when that is in
	 * this note: how the app's own bar leaves a note.
	 */
	private closeSearch(): void {
		const bar = this.searchBar;
		if (!this.searchOpen || bar === null) return;
		const hadFocus = bar.hasFocus();
		const current = this.search.currentMatch();
		this.searchOpen = false;
		this.search.close();
		this.scope = this.baseScope;
		this.contentEl.removeClass('is-searching');
		bar.showCount({ kind: 'none' });
		bar.containerEl.detach();
		const editor =
			this.editingPath === null
				? null
				: (this.mounted.get(this.editingPath)?.editor ?? null);
		if (!hadFocus || editor === null) return;
		if (current !== null && current.path === this.editingPath) {
			editor.select(current.from, current.to);
		}
		editor.focus();
	}

	/**
	 * The words the bar opens on: what is selected where the author was, in
	 * the note being written or in the prose being read, when it is a short
	 * run on one line. A press made from inside the bar seeds nothing, since
	 * the query there is already the author's.
	 */
	private searchSeed(): string | null {
		if (this.searchBar?.hasFocus() === true) return null;
		const fit = (text: string | null): string | null =>
			text !== null &&
			text.length > 0 &&
			text.length <= SEARCH_SEED_LIMIT &&
			!/[\r\n]/u.test(text)
				? text
				: null;
		if (this.editingPath !== null && this.holdsFocus()) {
			const selected = fit(this.editingSelection);
			if (selected !== null) return selected;
		}
		const stream = this.streamEl;
		const selection = this.contentEl.win.getSelection();
		if (stream === null || selection === null || selection.isCollapsed) return null;
		const anchor = selection.anchorNode;
		if (anchor === null || !stream.contains(anchor)) return null;
		return fit(selection.toString());
	}

	/**
	 * Whether an Escape pressed in the view outside the bar closes it: while
	 * the caret is in the view at all, and not while the editor's link list
	 * is open, whose Escape that is.
	 */
	private escapeClosesSearch(): boolean {
		if (!this.holdsFocus()) return false;
		const editor =
			this.editingPath === null
				? null
				: (this.mounted.get(this.editingPath)?.editor ?? null);
		return editor === null || !editor.hasPopup();
	}

	/** What the find bar needs of the page, said in the page's terms. */
	private searchHost(): StreamSearchHost {
		// The same element wherever the leaf goes; its window is the one it
		// stands in now, a popout's once it is moved into one.
		const { contentEl } = this;
		const segment = (path: string): ManuscriptSegmentViewModel | undefined =>
			this.model?.segments.find((candidate) => candidate.path === path);
		return {
			get win(): Window {
				return contentEl.win;
			},
			notes: () => this.model?.segments.map((candidate) => candidate.path) ?? [],
			heldText: (path) => {
				const entry = this.mounted.get(path);
				return entry === undefined ? null : (entry.pending ?? entry.text.body);
			},
			stamp: (path) => this.host.manuscriptSegmentStamp(path),
			read: async (path) => {
				const text = await this.host.readManuscriptSegment(path);
				return { body: text.body, stamp: text.stamp };
			},
			paint: (path) => {
				const entry = this.mounted.get(path);
				if (entry !== undefined) this.paintSearch(entry);
			},
			markCurrent: (path, index) => {
				this.markSearchCurrent(path, index);
			},
			isShown: (path, range, index) => {
				const box = this.searchMatchBox(path, range, index);
				const band = this.searchBand();
				return box !== null && band !== null && box.top >= band.upper && box.bottom <= band.lower;
			},
			reveal: (path, range, index) => this.revealSearchMatch(path, range, index),
			origin: () => this.searchOrigin(),
			showCount: (count) => {
				this.searchBar?.showCount(count);
			},
			writable: (path) =>
				this.model?.readOnly !== true &&
				segment(path)?.readOnly !== true &&
				this.mounted.get(path)?.text.readOnly !== true,
			rewrite: (path, plan) => this.rewriteNote(path, plan),
			markedPassages: () => this.markedPassages(),
			confirmReplaceMarked: (path, lost) =>
				confirmStreamReplaceMarked(this.app, this.t, {
					...lost,
					editing: this.mounted.get(path)?.editor != null,
				}),
			confirmReplaceAll: (plan) => this.confirmSearchReplaceAll(plan),
			replacedAll: ({ matches, notes, plan }) => {
				// The note being written in shows its own replacements; a
				// count is owed only for the notes written out of sight, and
				// a write that failed has already said so.
				if (matches === 0) return;
				if (plan.every((entry) => entry.path === this.editingPath)) return;
				new Notice(
					this.t(
						matches === 1
							? 'manuscript.search.replacedAllOne'
							: notes === 1
								? 'manuscript.search.replacedAllOneNote'
								: 'manuscript.search.replacedAll',
						{ matches, notes },
					),
				);
			},
			refusedReadOnly: () => {
				new Notice(this.t('manuscript.search.readOnlyNote'));
			},
		};
	}

	/**
	 * One note's matches drawn where the note stands: in its editor's marks,
	 * or wrapped into its rendered prose, inside every other mark there.
	 */
	private paintSearch(entry: MountedSegment): void {
		const matches = this.search.matchesFor(entry.path);
		if (entry.editor !== null) {
			entry.editor.showSearchMatches(matches ?? { ranges: [], current: null });
			return;
		}
		const rendered = entry.bodyEl.querySelector(
			'.snowflake-method-segment-rendered',
		);
		if (!(rendered instanceof HTMLElement)) return;
		clearSearchMarks(rendered);
		if (matches === null || matches.ranges.length === 0) return;
		const body = entry.pending ?? entry.text.body;
		applySearchMarks(
			rendered,
			projectMentionMarks(
				body,
				matches.ranges.map((range, index) => ({
					from: range.from,
					to: range.to,
					classes:
						index === matches.current
							? 'snowflake-method-search-match is-current'
							: 'snowflake-method-search-match',
				})),
			),
		);
	}

	/** The ring moved within one note, without drawing its matches again. */
	private markSearchCurrent(path: string, index: number | null): void {
		const entry = this.mounted.get(path);
		if (entry === undefined) return;
		if (entry.editor !== null) {
			this.paintSearch(entry);
			return;
		}
		const rendered = entry.bodyEl.querySelector(
			'.snowflake-method-segment-rendered',
		);
		if (rendered instanceof HTMLElement) markCurrentSearch(rendered, index);
	}

	/**
	 * The stretch of the screen a match counts as shown in: below the sticky
	 * header a note keeps at the top of the page, and a line clear of the
	 * bottom, the margins the caret is kept inside.
	 */
	private searchBand(): { upper: number; lower: number } | null {
		const stream = this.streamEl;
		if (stream === null) return null;
		const box = stream.getBoundingClientRect();
		return { upper: box.top + 56, lower: box.bottom - 32 };
	}

	/**
	 * Where a match stands on the screen, or null while its note is off the
	 * page. A match the rendered prose does not show -- one made only of
	 * syntax, such as the target of a link -- answers with the place in the
	 * prose its words would stand at.
	 */
	private searchMatchBox(
		path: string,
		range: TextRange,
		index: number,
	): { top: number; bottom: number } | null {
		const entry = this.mounted.get(path);
		if (entry === undefined || !entry.el.isConnected) return null;
		if (entry.editor !== null) {
			const start = entry.editor.bandAt(range.from);
			const end = entry.editor.bandAt(Math.max(range.from, range.to - 1));
			if (start === null) return null;
			return { top: start.top, bottom: Math.max(start.bottom, end?.bottom ?? start.bottom) };
		}
		const rendered = entry.bodyEl.querySelector(
			'.snowflake-method-segment-rendered',
		);
		if (!(rendered instanceof HTMLElement)) return null;
		const pieces = searchMarkPieces(rendered, index);
		const first = pieces[0];
		const last = pieces[pieces.length - 1];
		if (first !== undefined && last !== undefined) {
			return {
				top: first.getBoundingClientRect().top,
				bottom: last.getBoundingClientRect().bottom,
			};
		}
		const projected = projectedIndexAt(entry.pending ?? entry.text.body, range.from);
		const top = projected === null ? null : this.proseTopAt(rendered, projected);
		if (top === null) return null;
		return { top, bottom: top + SEARCH_FALLBACK_LINE };
	}

	/**
	 * Brings a match onto the screen: its note put on the page first when the
	 * page does not hold it, then the match into the middle of the page, as a
	 * code editor brings one it had to go looking for. Scrolled as the reader
	 * scrolls, so the window slides along to where the match is.
	 */
	private async revealSearchMatch(
		path: string,
		range: TextRange,
		index: number,
	): Promise<void> {
		if (!this.mounted.has(path)) {
			this.activePath = path;
			await this.applyWindow();
		}
		const stream = this.streamEl;
		const band = this.searchBand();
		const box = this.searchMatchBox(path, range, index);
		if (stream === null || band === null || box === null) return;
		if (box.top >= band.upper && box.bottom <= band.lower) return;
		const middle = stream.getBoundingClientRect().top + stream.clientHeight / 2;
		this.scrollBy((box.top + box.bottom) / 2 - middle, false);
	}

	/**
	 * Where the reader stands, for the first match a new search lands on: the
	 * caret, while a note is being written in and its caret is on the screen;
	 * otherwise the first match drawn at or below the top of the page, in the
	 * note standing there, or the start of the note after it.
	 */
	private searchOrigin(): { path: string; at: number } | null {
		const stream = this.streamEl;
		const band = this.searchBand();
		const model = this.model;
		if (stream === null || band === null || model === null) return null;
		const box = stream.getBoundingClientRect();
		if (this.editingPath !== null) {
			const editor = this.mounted.get(this.editingPath)?.editor ?? null;
			const caret = editor?.caretBand() ?? null;
			if (editor !== null && caret !== null && caret.top >= box.top && caret.bottom <= box.bottom) {
				return { path: this.editingPath, at: editor.cursor() };
			}
		}
		const paths = model.segments.map((candidate) => candidate.path);
		for (const [order, path] of paths.entries()) {
			const entry = this.mounted.get(path);
			if (entry === undefined) continue;
			const seen = entry.el.getBoundingClientRect();
			if (seen.bottom <= band.upper) continue;
			if (seen.top >= band.upper) return { path, at: 0 };
			if (entry.editor !== null) {
				const place = entry.editor.place(band.upper);
				return { path, at: place?.at ?? 0 };
			}
			const rendered = entry.bodyEl.querySelector(
				'.snowflake-method-segment-rendered',
			);
			const index =
				rendered instanceof HTMLElement ? firstSearchMarkBelow(rendered, band.upper) : null;
			const range =
				index === null ? undefined : this.search.matchesFor(path)?.ranges[index];
			if (range !== undefined) return { path, at: range.from };
			const next = paths[order + 1];
			return next === undefined
				? { path, at: Number.MAX_SAFE_INTEGER }
				: { path: next, at: 0 };
		}
		return this.activePath === null ? null : { path: this.activePath, at: 0 };
	}

	/**
	 * Makes a set of replacements in one note: a find bar's, or one-click
	 * formatting's. The note being written in takes them in its
	 * editor, as one edit Undo takes back; any other note is read afresh,
	 * written once, and put back on the page where it stands there. Typing
	 * not yet saved is saved first, so no note is written from behind what
	 * it holds.
	 */
	private async rewriteNote(
		path: string,
		plan: (text: string) => readonly TextReplacement[],
	): Promise<{ text: string; count: number } | null> {
		await this.flushPendingSave();
		const held = this.mounted.get(path);
		if (held?.editor != null) {
			const editor = held.editor;
			const text = editor.read();
			const changes = plan(text).filter(
				(change) => change.insert !== text.slice(change.from, change.to),
			);
			const made = editor.replace(
				changes.map((change) => ({
					...change,
					expected: text.slice(change.from, change.to),
				})),
			);
			return made === 0 ? null : { text: editor.read(), count: made };
		}
		let fresh: ManuscriptSegmentText;
		try {
			fresh = await this.host.readManuscriptSegment(path);
		} catch (error) {
			this.showError(error);
			return null;
		}
		if (fresh.readOnly) return null;
		const changes = plan(fresh.body);
		const text = applyReplacements(fresh.body, changes);
		// Words put back exactly as they were change nothing worth a write.
		if (changes.length === 0 || text === fresh.body) return null;
		let saved: { revision: string; stamp: string };
		try {
			saved = await this.host.saveManuscriptSegment(path, text, fresh.revision);
		} catch (error) {
			this.showError(error);
			return null;
		}
		const entry = this.mounted.get(path);
		if (entry !== undefined && entry.editor === null && entry.pending === null) {
			entry.text = { ...fresh, body: text, ...saved };
			const release = this.holdPosition();
			await this.renderSegmentBody(entry);
			release();
		}
		return { text, count: changes.length };
	}

	/**
	 * Asks before replacing in notes other than the one being written in,
	 * which are saved at once and which Undo cannot reach, and before
	 * breaking revisions or foreshadowing anywhere. A replacement wholly
	 * inside the note being written, breaking nothing, is the editor's own
	 * edit, and is made without asking, as a code editor makes it.
	 */
	private confirmSearchReplaceAll(plan: readonly ReplacePlanEntry[]): Promise<boolean> {
		const editing = plan.filter((entry) => entry.path === this.editingPath).length;
		const revisions = plan.reduce((sum, entry) => sum + entry.lost.revisions, 0);
		const occurrences = plan.reduce((sum, entry) => sum + entry.lost.occurrences, 0);
		if (editing === plan.length && revisions + occurrences === 0) {
			return Promise.resolve(true);
		}
		return confirmStreamReplaceAll(this.app, this.t, {
			matches: plan.reduce((sum, entry) => sum + entry.count, 0),
			notes: plan.length,
			editing: editing === plan.length ? 'only' : editing > 0 ? 'some' : 'none',
			revisions,
			occurrences,
		});
	}

	/**
	 * Formats line breaks and spaces in one go, in the note at hand or in
	 * the whole manuscript, as the author chooses in the dialog: single line
	 * breaks made paragraph breaks, blank lines in a row brought down to
	 * one, spare spaces taken out.
	 *
	 * Both scopes are counted first, from the text each note holds now, so
	 * the dialog can say what either choice comes to and switch between
	 * them at once. The notes are then written the way Replace all writes
	 * them: the one being written in takes the change as an edit Undo takes
	 * back, every other note is read afresh and saved once. A note that may
	 * not be written is passed over, in the count as in the writing.
	 */
	private async formatInOneClick(): Promise<void> {
		const model = this.model;
		if (model === null || model.readOnly) return;
		await this.flushPendingSave();
		const formattingOf = (text: string): OneClickFormatting =>
			oneClickFormatting(text, pluginWrittenRanges(text, 'draft'));
		const marked = new Map<string, MarkedPassage[]>();
		for (const passage of await this.markedPassages().catch(() => [])) {
			const kept = marked.get(passage.path);
			if (kept === undefined) marked.set(passage.path, [passage]);
			else kept.push(passage);
		}
		/** What formatting one note comes to: its changes by kind, and the marks they break. */
		type Found = MarksLost & FormattingTally;
		const found = new Map<string, Found>();
		for (const segment of model.segments) {
			const entry = this.mounted.get(segment.path);
			if (segment.readOnly || entry?.text.readOnly === true) continue;
			let text: string;
			if (entry !== undefined) {
				text = entry.editor?.read() ?? entry.pending ?? entry.text.body;
			} else {
				try {
					const read = await this.host.readManuscriptSegment(segment.path);
					if (read.readOnly) continue;
					text = read.body;
				} catch {
					// A note that will not read is one this cannot format.
					continue;
				}
			}
			const { changes, tally } = formattingOf(text);
			if (changes.length === 0) continue;
			found.set(segment.path, {
				...tally,
				...marksLost(text, marked.get(segment.path) ?? [], changes),
			});
		}
		if (found.size === 0) {
			new Notice(this.t('manuscript.format.none'));
			return;
		}
		const editing = this.editingPath;
		const planOf = (paths: readonly string[]): FormattingScopePlan => {
			const reached = paths.filter((path) => found.has(path));
			const sum = (pick: (entry: Found) => number): number =>
				reached.reduce((total, path) => {
					const entry = found.get(path);
					return entry === undefined ? total : total + pick(entry);
				}, 0);
			const written = editing !== null && reached.includes(editing);
			return {
				lineBreaks: sum((entry) => entry.lineBreaks),
				blankLines: sum((entry) => entry.blankLines),
				spaces: sum((entry) => entry.spaces),
				notes: reached.length,
				revisions: sum((entry) => entry.revisions),
				occurrences: sum((entry) => entry.occurrences),
				editing: !written ? 'none' : reached.length === 1 ? 'only' : 'some',
			};
		};
		const here = editing ?? this.activePath;
		const scope = await confirmOneClickFormatting(this.app, this.t, {
			note: here === null ? null : planOf([here]),
			manuscript: planOf([...found.keys()]),
		});
		if (scope === null) return;
		const paths = scope === 'note' ? (here === null ? [] : [here]) : [...found.keys()];
		let notes = 0;
		for (const path of paths) {
			const done = await this.rewriteNote(path, (text) => formattingOf(text).changes);
			if (done === null || done.count === 0) continue;
			notes += 1;
		}
		if (notes === 0) return;
		// An open find bar counts the manuscript as it now reads.
		void this.search.reconcile().catch((error: unknown) => {
			this.showError(error);
		});
		new Notice(
			this.t(notes === 1 ? 'manuscript.format.doneOne' : 'manuscript.format.done', { notes }),
		);
	}

	/**
	 * Every place the project's revisions and foreshadowing occurrences keep
	 * in its notes, read from their files rather than from the dress, which
	 * may not have caught up with one just made.
	 */
	private async markedPassages(): Promise<MarkedPassage[]> {
		const projectPath = this.model?.projectPath ?? this.projectPath;
		const [revisions, threads] = await Promise.all([
			this.host.manuscriptRevisions(projectPath),
			this.host.manuscriptForeshadowings(projectPath),
		]);
		return [
			...revisions.map((revision) => ({ ...revision, family: 'revision' as const })),
			...threads.flatMap((item) =>
				item.occurrences.map((occurrence) => ({
					...occurrenceSpot(occurrence),
					path: occurrence.path,
					family: 'foreshadowing' as const,
				})),
			),
		];
	}

	/**
	 * Brings the loaded set into line with the window, and holds the reader
	 * where they were while doing it.
	 *
	 * Mounting above the viewport pushes everything down and unmounting above it
	 * pulls everything up, either of which throws the page off mid-sentence. The
	 * active segment is measured before and after and the scroll offset moved by
	 * the difference, which keeps the same words under the reader's eye whatever
	 * happened off-screen.
	 */
	/**
	 * One at a time, however many things ask at once.
	 *
	 * Bringing the window into line renders every note that arrived, which on a
	 * full window is the better part of half a second. Four things can ask for it
	 * — going to a note, a Vault event, scrolling, and making one — and without
	 * this they can all be inside it together, each mounting and unmounting
	 * against measurements the others have already invalidated.
	 */
	private applyWindow(): Promise<void> {
		this.windowing = this.windowing.then(
			() => this.bringWindowIntoLine(),
			() => this.bringWindowIntoLine(),
		);
		return this.windowing;
	}

	/** Runs `work`, with any scrolling it causes counted as the view's own. */
	private async quietly<T>(work: () => Promise<T> | T): Promise<T> {
		this.settling += 1;
		try {
			return await work();
		} finally {
			// Where the work left the page, taken down at once: the scroll event
			// that says the same comes a frame later, and a check made in
			// between would read the view's own move as one the browser lost.
			this.noteScroll();
			// Released only once the browser has delivered the scroll events the
			// work caused, which it does after the current task rather than during.
			this.contentEl.win.setTimeout(() => {
				this.settling = Math.max(0, this.settling - 1);
			}, 0);
		}
	}

	private async bringWindowIntoLine(): Promise<void> {
		// Every road to another chapter comes through here, and so does every
		// reading of the manuscript afresh: the wheel is turned to both.
		this.syncContents();
		const model = this.model;
		const stream = this.streamEl;
		if (model === null || stream === null) return;

		const settings = this.host.manuscriptWindowSettings();
		const plan = planWindow({
			segments: model.segments,
			activePath: this.activePath,
			before: settings.before,
			after: settings.after,
			loaded: [...this.mounted.keys()],
			editing: this.editingPath,
		});
		if (plan.mount.length === 0 && plan.unmount.length === 0) {
			this.renderEnds(plan.atStart, plan.atEnd);
			this.settleTail();
			return;
		}

		await this.quietly(async () => {
			const releaseUnmount = this.holdPosition(new Set(plan.visible));
			for (const path of plan.unmount) await this.unmountSegment(path);
			releaseUnmount();

			// The note the author asked for goes up on its own first, and is put
			// where they asked for it before its neighbours are rendered at all.
			//
			// Every note here goes through the Markdown renderer, sixteen
			// milliseconds apiece: a window of twenty-one took four hundred, and
			// for all of it the page sat on the chapter being left behind and then
			// jumped. Shown first, it can be read while the rest arrive around it,
			// and the hold below keeps it still while they do — so the wait is one
			// note however many are loaded. Only when the note is newly mounted,
			// which is a jump; sliding the window along leaves this alone.
			const anchor = this.activePath;
			const arriving =
				anchor !== null && plan.mount.includes(anchor) ? anchor : null;
			if (arriving !== null) {
				await this.mountSegment(arriving);
				this.reorder(plan.visible.filter((path) => this.mounted.has(path)));
				// Room before the move, not after it: a page holding one short note
				// cannot scroll far enough to bring it to the top, and the browser
				// stopping at the bottom is how the note lands where it fell.
				this.settleTail();
				this.scrollToActive();
			}

			// Held from before anything was let go of, unless a note arrived
			// and moved the page on purpose. A note taken down at the foot of
			// the book shortens the page under a reader standing near its
			// end, and the browser pulls them up by the note's height. A hold
			// taken after that keeps them there once the note is back, which
			// is what a chapter renamed in sight did to the page: taken down
			// under one name and put up under the other, it left the reader
			// a chapter's height from where they were.
			const release =
				arriving === null
					? releaseUnmount
					: this.holdPosition(new Set(plan.visible));
			for (const path of plan.mount) {
				if (path === arriving) continue;
				await this.mountSegment(path);
			}
			this.reorder(plan.visible);
			this.renderEnds(plan.atStart, plan.atEnd);
			// Put back while the room below is still what it was, then the
			// room is measured for where the reader now stands, and the hold
			// is asked once more in case the new room is what it needed.
			release();
			this.settleTail();
			release();
		});
		// The margin is measured beside a mounted chapter: the first ones up
		// are what gives the wheel and the cards a margin to stand in.
		this.syncMarginRoom();
	}

	/**
	 * Room below the last note, so that the one being read can be brought up to
	 * the top of the page.
	 *
	 * A page can only scroll as far as it has content, and a note with less than
	 * a screenful of manuscript after it cannot reach the top of one. That is the
	 * closing chapter of any book — measured on a ten-note project, it landed
	 * 761px low — and, because the window holds only a few notes on either side,
	 * it is the opening chapter of a short one too: asked for, `Prologue` sat
	 * 171px down a page that could not scroll at all.
	 *
	 * Exactly what that note is short by and nothing more, so a long book never
	 * grows a gap and a short one grows only what it needs. The reader's own
	 * position is counted alongside the note's, because a tail that shrank under
	 * someone already standing in it would take the page down with them.
	 */
	private settleTail(): void {
		const stream = this.streamEl;
		if (stream === null) return;
		const active =
			this.activePath === null ? undefined : this.mounted.get(this.activePath);
		const scrollTop = stream.scrollTop;
		const activeTop =
			active === undefined
				? 0
				: active.el.getBoundingClientRect().top -
					stream.getBoundingClientRect().top +
					scrollTop;
		// What the manuscript itself puts on the page, without the room added
		// last time — measuring against that would compound it on every call.
		const content = stream.scrollHeight - this.tail;
		const room = Math.round(
			Math.max(
				0,
				stream.clientHeight - (content - Math.max(scrollTop, activeTop)),
			),
		);
		if (room === this.tail) return;
		this.tail = room;
		stream.style.setProperty(
			'--snowflake-method-manuscript-tail',
			`${String(room)}px`,
		);
	}

	/**
	 * Dresses the page: the typography both halves share, the ground it
	 * stands on and the guide lines, as variables and classes on the view's
	 * root, where the stylesheet reads them with the theme's own as fallback.
	 *
	 * Cheap to call on every refresh, because a dress the page already wears
	 * is recognised and nothing is touched. A new one changes the height of
	 * every note at once, so whatever the reader is looking at is held where
	 * it is — the caret line while writing, else the block at the top of the
	 * page — and held again over the frames in which the editor measures its
	 * lines afresh. Hidden, the page takes the dress and holds nothing: there
	 * is no geometry to hold.
	 */
	applyPresentation(): void {
		const look = this.host.manuscriptWindowSettings().presentation;
		const shape = presentationShape(look);
		if (shape === this.presentationShape) return;
		this.presentationShape = shape;
		const hold =
			this.streamEl !== null && this.contentEl.isShown()
				? this.holdView()
				: null;
		const style = presentationStyle(look);
		// On the leaf rather than on the page: the header above the page is the
		// leaf's too, and the ground it stands on is the same ground. Custom
		// properties are inherited, so everything inside reads them as before.
		const root = this.containerEl;
		// A value of null is a measure left at the theme's own, and removing the
		// property is what hands it back to the theme.
		//
		// The font list is not checked here for whether the page can read it.
		// It cannot usefully be: the list always ends in `var(--font-text)`, and
		// a declaration holding a var() is valid at parse time whatever else is
		// in it, so the check could only ever answer yes. Nor would answering
		// tell us anything -- the question is whether the machine has the face,
		// and CSS.supports asks about syntax and never about availability. The
		// fallback the page needs is the one already written into the value:
		// an unknown face falls through to the theme's font on its own. Whether
		// this machine really has a face is settled where it can be, by
		// measuring one, in `font-families.ts`.
		for (const [name, value] of Object.entries(style.properties)) {
			if (value === null) root.style.removeProperty(name);
			else root.style.setProperty(name, value);
		}
		for (const [name, on] of Object.entries(style.classes)) {
			this.contentEl.toggleClass(name, on);
		}
		if (this.editingPath !== null) {
			this.mounted.get(this.editingPath)?.editor?.remeasure();
		}
		if (hold !== null) {
			this.settleLook(hold);
			// The pane is as wide as it was and no resize will say anything, yet
			// a narrower column has left the margins room they did not have and
			// a wider one has taken it, and every line has moved under its card.
			this.syncMargins();
		}
		this.presentationPanel?.sync(look);
	}

	/**
	 * Re-dresses both halves for the mention mode and ignore rules now in
	 * force. The feed is dropped first, because the one thing every caller
	 * of this has in common is that what it held -- the roster or the
	 * ignores -- may just have changed.
	 */
	applyMentionMode(): void {
		this.mentionFeed = null;
		this.mentionState = null;
		this.milestoneFeed = null;
		this.milestoneTotals = null;
		// The labels may have another interval or unit now, or be gone: the
		// lane the wheel leaves them starts over.
		this.milestoneReach = 0;
		void this.applyMentionDress().catch((error: unknown) => {
			this.showError(error);
		});
	}

	private async applyMentionDress(): Promise<void> {
		// The totals are asked for and left to land on their own: a cold walk
		// of a long book must not hold the dress, and the notes dressed
		// without them are dressed again when they answer.
		void this.milestoneFeedFor();
		const state = await this.mentionFeedFor();
		// The dialogue looks are container classes over one mark class: the
		// tint under highlight, and under focus the page's ink stepping back
		// while the quoted stretches keep full strength. Neither stands while
		// detection has no styles to read with.
		const dialogue =
			state !== null && state.dialogue.styles.length > 0
				? state.dialogue.presentation
				: 'off';
		this.contentEl.toggleClass(
			'snowflake-method-dialogue-highlight',
			dialogue === 'highlight',
		);
		this.contentEl.toggleClass(
			'snowflake-method-dialogue-focus',
			dialogue === 'focus',
		);
		for (const entry of this.mounted.values()) {
			if (entry.editor !== null) {
				entry.editor.refreshMentions();
				continue;
			}
			this.dressRendered(entry, state);
		}
	}

	/**
	 * One segment's rendered half dressed for the mode in force: analyzed,
	 * planned, and wrapped -- unless the marks came out exactly as they
	 * already stand, in which case the DOM is left alone.
	 */
	private dressRendered(
		entry: MountedSegment,
		state: MentionFeedState | null,
	): void {
		const rendered = entry.bodyEl.querySelector(
			'.snowflake-method-segment-rendered',
		);
		if (!(rendered instanceof HTMLElement)) return;
		const mode = this.host.manuscriptWindowSettings().mentionHighlight;
		const body = entry.pending ?? entry.text.body;
		let occurrences: EntityOccurrence[] = [];
		let entityMarks: MentionMark[] = [];
		if (state !== null && mode !== 'off' && state.matcher.patternCount > 0) {
			const split = splitMentionIgnores(state.ignores);
			occurrences = analyzeMentions(
				entry.path,
				body,
				[],
				state.matcher,
				split.candidate,
			);
			entityMarks = planMentionMarks(occurrences, split.occurrence, mode);
		}
		const marks =
			state === null
				? entityMarks
				: combineMentionMarks(
						entityMarks,
						...this.dressOnlyMarks(state, entry.path, body),
					);
		const dialogue =
			state === null ? [] : this.dialogueDressMarks(state, entry.path, body);
		const revisions = planRevisionMarks(
			entry.path,
			body,
			state?.revisions ?? [],
		);
		const foreshadowing = this.foreshadowingPlan(entry.path, body, state);
		const milestones = this.milestoneMarks(entry.path, body);
		const previous = entry.mentions;
		entry.mentions = {
			body,
			occurrences,
			marks,
			dialogue,
			revisions,
			foreshadowing,
			milestones,
		};
		if (
			previous !== null &&
			previous.body === body &&
			sameMentionMarks(previous.marks, marks) &&
			sameMentionMarks(previous.dialogue, dialogue) &&
			sameMentionMarks(previous.revisions.plan, revisions.plan) &&
			previous.revisions.conflicts.length === revisions.conflicts.length &&
			sameMentionMarks(previous.foreshadowing.plan, foreshadowing.plan) &&
			previous.foreshadowing.conflicts.length ===
				foreshadowing.conflicts.length &&
			sameMentionMarks(previous.milestones, milestones)
		) {
			this.syncSegmentRail(entry);
			return;
		}
		// The find bar's matches come off first and go back on last, so they
		// stay the innermost wrap whatever the dress lays around them.
		clearSearchMarks(rendered);
		clearMentionMarks(rendered);
		// The milestone layer wraps outermost of all: its label is positioned
		// from the block it stands in, and a span of another family standing
		// around it -- an insertion's, which is positioned -- would take that
		// place. Then the foreshadowing layer, whose stretches are the longer
		// ones -- a sentence against a phrase -- so the nesting reads the way
		// the marks do; then the revision layer -- it overlaps whatever
		// stands inside it -- then dialogue, so the indexed marks nest inside
		// the quoted stretch they stand in rather than losing the overlap
		// outright.
		applyMilestoneMarks(rendered, projectMentionMarks(body, milestones));
		applyForeshadowingMarks(
			rendered,
			projectMentionMarks(body, foreshadowing.plan),
		);
		applyRevisionMarks(rendered, projectMentionMarks(body, revisions.plan));
		applyDialogueMarks(rendered, projectMentionMarks(body, dialogue));
		applyMentionMarks(rendered, projectMentionMarks(body, marks));
		if (this.search.isActive()) this.paintSearch(entry);
		this.syncSegmentRail(entry);
	}

	/** The rendered dress, once the feed answers, if nothing moved meanwhile. */
	private dressRenderedSoon(entry: MountedSegment): void {
		const body = entry.pending ?? entry.text.body;
		void this.milestoneFeedFor();
		void this.mentionFeedFor()
			.then((state) => {
				if (!entry.el.isConnected || entry.editor !== null) return;
				if ((entry.pending ?? entry.text.body) !== body) return;
				this.dressRendered(entry, state);
			})
			.catch((error: unknown) => {
				this.showError(error);
			});
	}

	/**
	 * The marks the segment editor asks for on a pause in typing. Answered
	 * from the feed's last answer rather than awaiting one: the editor's ask
	 * is synchronous, and an editor mounted before the feed resolved is
	 * re-asked by `primeEditorMentions` the moment it does.
	 */
	private editorMentionMarks(
		path: string,
		body: string,
	): readonly MentionMark[] {
		const state = this.mentionState;
		const mode = this.host.manuscriptWindowSettings().mentionHighlight;
		if (state === null) return [];
		let occurrences: EntityOccurrence[] = [];
		let entityMarks: MentionMark[] = [];
		if (mode !== 'off' && state.matcher.patternCount > 0) {
			const split = splitMentionIgnores(state.ignores);
			occurrences = analyzeMentions(
				path,
				body,
				[],
				state.matcher,
				split.candidate,
			);
			entityMarks = planMentionMarks(occurrences, split.occurrence, mode);
		}
		const marks = combineMentionMarks(
			entityMarks,
			...this.dressOnlyMarks(state, path, body),
		);
		const dialogue = this.dialogueDressMarks(state, path, body);
		// The editor shows every space the author typed, so an insertion bar
		// stands exactly where the caret stood rather than beside the nearest
		// word: in here, the gap between two words is a real place. Planned
		// once: the rail reads the anchors and conflicts, which are the same
		// whichever way the points are drawn, and the page's own borrowing of
		// a character is only ever asked for when the page is drawn.
		const revisions = planRevisionMarks(path, body, state.revisions, true);
		const foreshadowing = this.foreshadowingPlan(path, body, state);
		const entry = this.mounted.get(path);
		const known = entry?.milestoneTotal?.total ?? null;
		const milestones = this.milestoneMarks(path, body);
		if (entry !== undefined) {
			entry.mentions = {
				body,
				occurrences,
				marks,
				dialogue,
				revisions,
				foreshadowing,
				milestones,
			};
			// Asked from inside the editor's own update: the rail waits its
			// turn behind a timer rather than a frame, because a hidden
			// window stops giving frames and the cards still deserve their
			// places when it comes back.
			this.scheduleSegmentRailSync(path);
			// A count that moved here moves every milestone in the notes after
			// this one, when the count runs on through the book: they are
			// re-dressed a beat later, from outside the editor's update.
			if (
				known !== (entry.milestoneTotal?.total ?? null) &&
				this.milestoneSettings()?.mode === 'manuscript'
			) {
				this.scheduleMilestoneRedress();
			}
		}
		// The editor's decoration set takes overlap in stride: the dialogue,
		// revision, foreshadowing and milestone layers simply nest around
		// whatever marks stand inside them, overlapping threads included.
		return [
			...marks,
			...dialogue,
			...revisions.plan,
			...foreshadowing.plan,
			...milestones,
		];
	}

	/**
	 * One note's foreshadowing dress, titled for the pointer: the thread's
	 * name and this appearance's role, so overlapping threads can be told
	 * apart by hovering. The planner has no translator, so the title is put
	 * on here, in the one place both halves read.
	 */
	private foreshadowingPlan(
		path: string,
		body: string,
		state: MentionFeedState | null,
	): ForeshadowingPlan {
		const items = state?.foreshadowings ?? [];
		const planned = planForeshadowingMarks(path, body, items);
		const roles = new Map<string, OccurrenceRole>();
		for (const item of items) {
			for (const occurrence of item.occurrences) {
				roles.set(occurrence.id, occurrence.role);
			}
		}
		return {
			...planned,
			plan: planned.plan.map((mark) => {
				const role =
					mark.occurrence.type === 'foreshadowing'
						? roles.get(mark.occurrence.occurrenceId)
						: undefined;
				if (role === undefined) return mark;
				const label = this.t(`foreshadowing.role.${role}`);
				return { ...mark, title: `${mark.title ?? ''} · ${label}` };
			}),
		};
	}

	/** The milestone settings in force, or null while none are drawn. */
	private milestoneSettings(): ManuscriptWindowSettings['milestones'] | null {
		const settings = this.host.manuscriptWindowSettings().milestones;
		return settings.enabled ? settings : null;
	}

	/**
	 * The per-note totals for the count that runs on through the manuscript,
	 * fetched once per quiet stretch, like the mention feed and apart from
	 * it. Resolves to null where no such count is asked for. When the answer
	 * arrives after a dress has run without it, every note on the page is
	 * dressed again: a milestone late is better than one drawn wrong or a
	 * page that waits for the whole book to be read.
	 */
	private milestoneFeedFor(): Promise<ReadonlyMap<string, number> | null> {
		const settings = this.milestoneSettings();
		if (settings === null || settings.mode !== 'manuscript') {
			this.milestoneFeed = null;
			this.milestoneTotals = null;
			return Promise.resolve(null);
		}
		if (this.milestoneFeed === null) {
			const shown = this.model?.projectPath ?? this.projectPath;
			const fetched: Promise<ReadonlyMap<string, number> | null> = this.host
				.manuscriptSegmentTotals(shown)
				.then((totals) => {
					if (this.milestoneFeed !== fetched) return totals;
					this.milestoneTotals = totals;
					const late = this.milestonesWithheld;
					this.milestonesWithheld = false;
					// Only a page dressed without the totals is dressed again,
					// and only once the mention feed has answered: before that
					// the dress awaiting it draws everything, and a re-dress
					// against no mention state would strip the page bare.
					if (late && this.mentionState !== null) this.redressMilestones(null);
					return totals;
				})
				.catch(() => {
					if (this.milestoneFeed === fetched) this.milestoneFeed = null;
					return null;
				});
			this.milestoneFeed = fetched;
		}
		return this.milestoneFeed;
	}

	/**
	 * The writing the manuscript holds ahead of one note, for the count that
	 * runs on through the book: the notes on the page by their live text --
	 * typed and unsaved included -- and the rest by the totals feed. Null
	 * until the feed has answered, because a number that left out the
	 * chapters before it would be wrong rather than merely late.
	 */
	private prefixBefore(
		path: string,
		settings: NonNullable<ReturnType<SnowflakeManuscriptView['milestoneSettings']>>,
	): number | null {
		if (settings.mode === 'chapter') return 0;
		const totals = this.milestoneTotals;
		if (totals === null) return null;
		let before = 0;
		for (const segment of this.model?.segments ?? []) {
			if (segment.path === path) return before;
			const entry = this.mounted.get(segment.path);
			before +=
				entry === undefined
					? (totals.get(segment.path) ?? 0)
					: this.liveTotal(entry, settings);
		}
		return before;
	}

	/**
	 * One mounted note's writing under the settings, by the text it holds:
	 * the editor's own document where one is open -- the one truth for a
	 * note being written in, whatever put the text there -- else the typed
	 * text not yet on disk, else the note as read.
	 */
	private liveTotal(
		entry: MountedSegment,
		settings: NonNullable<ReturnType<SnowflakeManuscriptView['milestoneSettings']>>,
	): number {
		const body = entry.editor?.read() ?? entry.pending ?? entry.text.body;
		const kept = entry.milestoneTotal;
		if (
			kept !== null &&
			kept.body === body &&
			kept.mode === settings.count.mode &&
			kept.headings === settings.count.headings
		) {
			return kept.total;
		}
		const { total } = milestonePositions(body, [], settings.count, settings.interval);
		entry.milestoneTotal = {
			body,
			mode: settings.count.mode,
			headings: settings.count.headings,
			total,
		};
		return total;
	}

	/**
	 * One note's milestone marks: the count's own reading of the body, from
	 * wherever the book stands ahead of it. Nothing while milestones are off,
	 * and nothing yet while the book ahead is still being read.
	 */
	private milestoneMarks(path: string, body: string): MentionMark[] {
		const settings = this.milestoneSettings();
		if (settings === null) return [];
		const before = this.prefixBefore(path, settings);
		if (before === null) {
			this.milestonesWithheld = true;
			return [];
		}
		const plan = milestonePositions(
			body,
			[],
			settings.count,
			settings.interval,
			before,
		);
		const entry = this.mounted.get(path);
		if (entry !== undefined) {
			entry.milestoneTotal = {
				body,
				mode: settings.count.mode,
				headings: settings.count.headings,
				total: plan.total,
			};
		}
		return planMilestoneMarks(path, body, plan, (count) =>
			this.milestoneLabel(count, settings.count.mode),
		);
	}

	/** A milestone's label: the count and the unit the status bar counts in. */
	private milestoneLabel(count: number, mode: WritingCountMode): string {
		const unit = countsCharacters(mode)
			? this.t(count === 1 ? 'statusBar.unitCharacter' : 'statusBar.unitCharacters')
			: this.t(count === 1 ? 'statusBar.unitWord' : 'statusBar.unitWords');
		return this.t('manuscript.milestoneLabel', { count, unit });
	}

	/**
	 * Dresses the notes after `after` again -- every note, for null -- for
	 * milestones that moved with a count ahead of them. The editing note is
	 * asked to re-plan its own marks; a rendered note is re-dressed outright,
	 * and its memo leaves the DOM alone where nothing moved.
	 */
	private redressMilestones(after: string | null): void {
		const order = this.model?.segments ?? [];
		const from =
			after === null ? -1 : order.findIndex((segment) => segment.path === after);
		for (const segment of order.slice(from + 1)) {
			const entry = this.mounted.get(segment.path);
			if (entry === undefined) continue;
			if (entry.editor !== null) {
				entry.editor.refreshMentions();
				continue;
			}
			this.dressRendered(entry, this.mentionState);
		}
	}

	/** The later notes' re-dress, a beat behind the editing note's re-plan. */
	private scheduleMilestoneRedress(): void {
		const win = this.contentEl.win;
		if (this.milestoneTimer !== null) win.clearTimeout(this.milestoneTimer);
		this.milestoneTimer = win.setTimeout(() => {
			this.milestoneTimer = null;
			this.redressMilestones(this.editingPath);
		}, 80);
	}

	/**
	 * The families that dress and do nothing else: sensitive warnings, and
	 * the custom rules whose matches live and die with the loaded segment.
	 */
	private dressOnlyMarks(
		state: MentionFeedState,
		path: string,
		body: string,
	): MentionMark[][] {
		const sets: MentionMark[][] = [];
		if (state.sensitive.termCount > 0) {
			sets.push(
				planSensitiveMarks(
					sensitiveOccurrencesOf(path, state.sensitive.collect(body)),
				),
			);
		}
		if (state.highlights.matchableCount > 0) {
			sets.push(
				planHighlightMarks(
					path,
					body,
					state.highlights.collect(body),
					state.highlights.rules,
				),
			);
		}
		return sets;
	}

	/**
	 * The dialogue layer, when a presentation asks for it: separate from the
	 * combined marks, because a quoted stretch overlaps whatever stands
	 * inside it and must sit under those marks, not against them.
	 */
	private dialogueDressMarks(
		state: MentionFeedState,
		path: string,
		body: string,
	): MentionMark[] {
		if (
			state.dialogue.presentation === 'off' ||
			state.dialogue.styles.length === 0
		) {
			return [];
		}
		return planDialogueMarks(
			path,
			body,
			dialogueRanges(body, state.dialogue.styles),
		);
	}

	/**
	 * Where one body offset sits, measured from the segment's own top: the
	 * editor answers by coordinates, the rendered half by the dressed piece.
	 * Null while nothing measurable stands there -- an unlaid line far down a
	 * long note, a whitespace-only body -- and the rail then simply stacks
	 * the card after the one before it.
	 */
	private markAnchorTop(
		entry: MountedSegment,
		from: number,
		plan: readonly MentionMark[],
		attribute: string,
		names: (mark: MentionMark) => boolean,
		borrows: boolean,
	): number | null {
		const base = entry.el.getBoundingClientRect().top;
		if (entry.editor !== null) {
			const band = entry.editor.bandAt(from);
			if (band !== null) return band.top - base;
			// A dead or empty handle mid-swap: fall through to whatever the
			// rendered half still shows rather than answering nothing.
		}
		let index = plan.findIndex(names);
		// A point at a range's edge has no mark of its own: the range's mark
		// wears its bar. The card is placed by that mark, which is drawn where
		// the bar is, rather than sent to the head of the segment as a card
		// with no anchor.
		if (index < 0 && borrows) {
			index = plan.findIndex(
				(mark) => mark.from <= from && from <= mark.to,
			);
		}
		if (index < 0) return null;
		const piece = entry.bodyEl.querySelector(
			`[${attribute}="${String(index)}"]`,
		);
		if (!(piece instanceof HTMLElement)) return null;
		return piece.getBoundingClientRect().top - base;
	}

	/** Where one revision's card belongs, by its mark or the bar it borrows. */
	private revisionAnchorTop(
		entry: MountedSegment,
		revisionId: string,
		from: number,
	): number | null {
		return this.markAnchorTop(
			entry,
			from,
			entry.mentions?.revisions.plan ?? [],
			'data-snowflake-method-revision',
			(mark) =>
				mark.occurrence.type === 'revision' &&
				mark.occurrence.revisionId === revisionId,
			true,
		);
	}

	/**
	 * Where one occurrence's card belongs. An occurrence is always a range
	 * with a mark of its own, so nothing is borrowed; a mark the wrap
	 * declined to draw measures null, and the card keeps the top it last
	 * stood at, or joins the head of the rail when it never had one.
	 */
	private foreshadowingAnchorTop(
		entry: MountedSegment,
		occurrenceId: string,
		from: number,
	): number | null {
		return this.markAnchorTop(
			entry,
			from,
			entry.mentions?.foreshadowing.plan ?? [],
			'data-snowflake-method-foreshadowing',
			(mark) =>
				mark.occurrence.type === 'foreshadowing' &&
				mark.occurrence.occurrenceId === occurrenceId,
			false,
		);
	}

	/**
	 * Brings one segment's card rail level with its planned revisions: cards
	 * for what anchors, conflict cards for what does not, and the draft being
	 * written if it belongs here. A segment with nothing to show gives its
	 * rail back rather than keeping an empty column standing.
	 */
	private syncSegmentRail(entry: MountedSegment): void {
		// While a click or an arrival is still being compensated, nothing
		// here may read layout: the geometry hook asks again once the page
		// has been given back.
		if (this.puttingBack || this.walkingIn) return;
		// Mid-swap -- no editor and no rendered prose yet -- and freshly
		// re-rendered -- no analysis yet -- keep the standing cards as they
		// are: tearing the rail down on a gap that lasts two frames is how
		// cards flicker away and come back somewhere wrong.
		const kept = entry.mentions;
		if (kept === null) return;
		if (
			entry.editor === null &&
			!(
				entry.bodyEl.querySelector('.snowflake-method-segment-rendered')
					instanceof HTMLElement
			)
		) {
			return;
		}
		const draft =
			this.revisionDraft !== null && this.revisionDraft.path === entry.path
				? this.revisionDraft
				: null;
		const plan = kept.revisions;
		const threads = kept.foreshadowing;
		// Wanted for what the plans hold, or for a form still open in it: the
		// rail keeps an edited card past its record on its own, but only if
		// it is still standing to keep it. A revision discarded from the table
		// while its form is open here would otherwise take the rail, the form
		// and the sentence being typed into it down together.
		const wanted =
			draft !== null ||
			plan.anchors.size > 0 ||
			plan.conflicts.length > 0 ||
			threads.anchors.size > 0 ||
			threads.conflicts.length > 0 ||
			entry.rail?.editing() === true;
		if (!wanted) {
			entry.rail?.dispose();
			entry.rail = null;
			entry.railModel = null;
			this.syncMarginRoom();
			this.publishMarginCards();
			return;
		}
		// The feed is dropped to null for as long as it takes to fetch again,
		// and every revision mutation drops it. The plan above still holds
		// what the last dress found, so the cards are wanted; what cannot be
		// answered in that gap is which revision each of them is FOR. Read
		// there, every card would look like one the rail no longer wants and
		// the sweep would take them all off -- an open edit form and the
		// sentence being typed into it among them. The fetch ends in a dress,
		// which asks here again.
		const state = this.mentionState;
		if (state === null) return;
		const feed = state.revisions;
		entry.rail ??= this.buildSegmentRail(entry.path);
		const standing = [...plan.anchors.entries()].flatMap(([id, anchor]) => {
			const revision = feed.find((candidate) => candidate.id === id);
			if (revision === undefined) return [];
			return [
				{
					revision,
					from: anchor.from,
					top: this.revisionAnchorTop(entry, id, anchor.from),
				},
			];
		});
		// Down the note by where each revision stands now, and where two stand
		// at one spot, by the rule the chevrons walk. Broken any other way the
		// arrow on a card steps past the card drawn just below it, for as long
		// as the pair shares an offset.
		standing.sort(
			(left, right) =>
				left.from - right.from ||
				compareRevisionsAtOneSpot(left.revision, right.revision),
		);
		// The thread cards by the same rule, from the same feed.
		const occurrences = [...threads.anchors.entries()].flatMap(
			([id, anchor]) => {
				const ref = occurrenceRefIn(state.foreshadowings, id);
				if (ref === null) return [];
				return [
					{
						...ref,
						from: anchor.from,
						top: this.foreshadowingAnchorTop(entry, id, anchor.from),
					},
				];
			},
		);
		occurrences.sort(
			(left, right) =>
				left.from - right.from ||
				compareOccurrencesAtOneSpot(left.occurrence, right.occurrence),
		);
		const model: RevisionRailModel = {
			entries: standing.map(({ revision, top }) => ({ revision, top })),
			conflicts: [...plan.conflicts],
			draft,
			readOnly: this.model?.readOnly === true || entry.text.readOnly,
			foreshadowing: {
				entries: occurrences.map(({ item, occurrence, top }) => ({
					item,
					occurrence,
					top,
				})),
				unresolved: threads.conflicts.map((ref) => ({ ...ref, top: null })),
			},
		};
		entry.railModel = model;
		entry.rail.sync(model);
		this.syncMarginRoom();
		this.publishMarginCards();
	}

	/**
	 * The rail's follow-up, debounced behind the editor's own geometry
	 * events: every measured viewport, revised height and resize says the
	 * cards may sit wrong, and a beat after the last such word the rail is
	 * asked again. This is what turns the height map's estimates into
	 * measured tops -- at mount, on scroll into unmeasured prose, and
	 * through every settle -- without a frame loop that guesses at when
	 * the editor is done.
	 */
	private scheduleSegmentRailSync(path: string): void {
		const kept = this.revisionRailTimers.get(path);
		if (kept !== undefined) this.contentEl.win.clearTimeout(kept);
		this.revisionRailTimers.set(
			path,
			this.contentEl.win.setTimeout(() => {
				this.revisionRailTimers.delete(path);
				const entry = this.mounted.get(path);
				if (entry === undefined) return;
				// A sync would decline while a click is being compensated. The
				// settling asks again when it ends, so nothing is lost -- and
				// nothing loops: the settling runs on frames, and a window put
				// away gives none until it is shown again, which a timer that
				// re-armed itself would go on doing every beat until then.
				if (this.puttingBack || this.walkingIn) return;
				this.syncSegmentRail(entry);
			}, 80),
		);
	}

	/**
	 * One segment's rail, its callbacks kept on the segment: the sidebar's
	 * list of the same cards answers with them too, so a card accepted,
	 * rejected or edited there is handled exactly as one in the margin.
	 */
	private buildSegmentRail(path: string): RevisionRail {
		const host = this.mounted.get(path);
		if (host === undefined) throw new Error(`No segment at "${path}".`);
		const callbacks = this.segmentRailCallbacks(path);
		host.railCallbacks = callbacks;
		return renderRevisionRail(host.el, callbacks);
	}

	/** The callbacks one segment's rail answers with, looked up per call. */
	private segmentRailCallbacks(path: string): RevisionRailCallbacks {
		const entryNow = (): MountedSegment | undefined => this.mounted.get(path);
		const projectPath = (): string | null =>
			this.model?.projectPath ?? this.projectPath;
		const rethrow = (work: Promise<unknown>): void => {
			void work.catch((error: unknown) => {
				this.showError(error);
			});
		};
		return {
			t: this.t,
			onAccept: (revision) => {
				const entry = entryNow();
				if (entry !== undefined) rethrow(this.acceptRevision(entry, revision));
			},
			onRetire: (revision) => {
				rethrow(this.retireRevision(revision, 'discarded'));
			},
			onEditSave: async (revision, proposed, comment) => {
				// An insertion proposing nothing would insert nothing: the
				// refusal the draft gets, at the one place an existing
				// revision can be emptied.
				if (revision.kind === 'insert' && proposed.length === 0) {
					new Notice(this.t('manuscript.revision.emptyProposed'));
					return false;
				}
				// Answered on what the write did, not on having started one:
				// a project that cannot be resolved writes nothing at all, and
				// a card closing over that would put the old text back under
				// the author's own words on the next sync.
				try {
					return await this.host.updateRevision(
						projectPath(),
						revision.id,
						{ proposed, comment },
					);
				} catch (error) {
					this.showError(error);
					return false;
				}
			},
			onDraftSave: async (proposed, comment) => {
				const entry = entryNow();
				if (entry === undefined) return false;
				try {
					return await this.saveRevisionDraft(entry, proposed, comment);
				} catch (error) {
					this.showError(error);
					return false;
				}
			},
			onDraftCancel: () => {
				this.revisionDraft = null;
				const entry = entryNow();
				if (entry !== undefined) this.syncSegmentRail(entry);
			},
			hasNeighbour: (revision, step) =>
				this.revisionNeighbour(revision, step) !== null,
			onJump: (revision, step) => {
				rethrow(this.jumpToRevision(revision, step));
			},
			foreshadowing: {
				onEditSave: async (item, occurrence, patch) => {
					// Answered on what the write did, as the revision edit is.
					try {
						return await this.host.updateForeshadowingOccurrence(
							projectPath(),
							item.id,
							occurrence.id,
							{ role: patch.role, note: patch.note.trim() },
						);
					} catch (error) {
						this.showError(error);
						return false;
					}
				},
				onDelete: (item, occurrence) => {
					rethrow(this.deleteOccurrence(item, occurrence));
				},
				onOpen: (item) => {
					rethrow(this.host.openForeshadowingEditor(projectPath(), item.id));
				},
				hasNeighbour: (item, occurrence, step) =>
					this.occurrenceNeighbour(item, occurrence, step) !== null,
				onJump: (item, occurrence, step) => {
					rethrow(this.jumpToOccurrence(item, occurrence, step));
				},
			},
		};
	}

	/**
	 * The words selected for a right-click on one note: the editor's own
	 * selection on the note being written in, as the note holds them, and
	 * nothing anywhere else, as for a foreshadowing. A note being read takes
	 * no selection: the app keeps its rendered words from being selected.
	 */
	private menuSelection(path: string): string {
		const editing = this.editingPath === path ? this.mounted.get(path)?.editor : null;
		if (editing == null) return '';
		const { from, to } = editing.selection();
		return editing.read().slice(from, to);
	}

	/**
	 * The passage a foreshadowing would be anchored to: the editor's own
	 * selection on the note being written in, and nothing anywhere else --
	 * the one place a revision is begun from too, and for the same reason:
	 * the editor's offsets are exact, and a selection in the rendered half
	 * would have to be guessed back into the source. A foreshadowing has no
	 * meaning at a caret, since there is no passage there, so an empty
	 * selection answers null and the menu greys its entries.
	 */
	private selectedPassage(entry: MountedSegment): OccurrencePlacement | null {
		if (this.editingPath !== entry.path) return null;
		const editing = entry.editor;
		if (editing === null) return null;
		const selection = editing.selection();
		if (selection.from === selection.to) return null;
		const body = editing.read();
		// Blank lines and spaces alone are no passage: the mark would have
		// nothing to draw, and the card nothing to stand beside.
		if (body.slice(selection.from, selection.to).trim().length === 0) return null;
		return captureOccurrencePlacement(entry.path, body, selection.from, selection.to);
	}

	/** The chapter's name as the stream shows it, for a dialog's place line. */
	private segmentTitle(path: string): string {
		return (
			this.model?.segments.find((segment) => segment.path === path)?.title ??
			fileStem(path)
		);
	}

	/**
	 * The passage proved again against the note as it stands now: the
	 * dialog stood open while the note went on being written in, so the
	 * spot is re-anchored by the rule a saved occurrence is proved by, and
	 * only words the note no longer holds anywhere refuse the save -- thrown,
	 * so the form stays open on what was typed.
	 */
	private provePassage(
		path: string,
		passage: OccurrencePlacement,
	): { body: string; from: number; to: number } {
		const entry = this.mounted.get(path);
		if (entry === undefined) {
			throw new Error(this.t('manuscript.foreshadowing.stale'));
		}
		const body =
			entry.editor === null
				? (entry.pending ?? entry.text.body)
				: entry.editor.read();
		const anchor = anchorOccurrence(body, passage);
		if (anchor.state === 'conflict') {
			throw new Error(this.t('manuscript.foreshadowing.stale'));
		}
		return { body, from: anchor.from, to: anchor.to };
	}

	/** Creates a thread from the selection, which becomes its first occurrence. */
	private async openCreateForeshadowing(path: string): Promise<void> {
		const entry = this.mounted.get(path);
		const passage = entry === undefined ? null : this.selectedPassage(entry);
		if (passage === null) return;
		const projectPath = this.model?.projectPath ?? this.projectPath;
		// Fetched before the dialog opens: the picker decides at build time
		// whether it has anything to offer, and the name field which names
		// the standing threads already answer to.
		const [roster, items] = await Promise.all([
			this.host.foreshadowingEntityRoster(projectPath),
			this.host.manuscriptForeshadowings(projectPath),
		]);
		await promptForForeshadowing(
			this.app,
			this.t,
			{
				title: this.t('modal.foreshadowing.title'),
				submitLabelKey: 'common.create',
				roster,
				takenNames: items.map((item) => item.name),
				seedOccurrence: {
					title: this.segmentTitle(path),
					text: passage.originalText,
					role: 'plant',
				},
			},
			async (result) => {
				const { body, from, to } = this.provePassage(path, passage);
				const initial = result.initial ?? { role: 'plant', note: '' };
				const occurrence = captureOccurrence(
					path,
					body,
					from,
					to,
					initial.role,
					initial.note,
					this.host.mintOccurrenceId(),
				);
				const now = Date.now();
				const took = await this.host.createForeshadowing(projectPath, {
					id: this.host.mintForeshadowingId(),
					name: result.name,
					description: result.description,
					status: result.status,
					related: result.related,
					createdAt: now,
					updatedAt: now,
					occurrences: [occurrence],
				});
				if (!took) throw new Error(this.t('manuscript.foreshadowing.refused'));
			},
		);
	}

	/** Adds the selection to a thread already standing, as one more occurrence. */
	private async openAddToForeshadowing(path: string): Promise<void> {
		const entry = this.mounted.get(path);
		const passage = entry === undefined ? null : this.selectedPassage(entry);
		if (passage === null) return;
		const projectPath = this.model?.projectPath ?? this.projectPath;
		// In the table's order, so the picker reads as the dashboard does.
		const items = await this.host.orderedForeshadowings(projectPath);
		if (items.length === 0) {
			new Notice(this.t('manuscript.foreshadowing.pickEmpty'));
			return;
		}
		await promptForForeshadowingPick(
			this.app,
			this.t,
			items,
			{ title: this.segmentTitle(path), text: passage.originalText },
			async ({ foreshadowingId, role, note }) => {
				const { body, from, to } = this.provePassage(path, passage);
				const item = items.find((candidate) => candidate.id === foreshadowingId);
				// The same thread marking the same words twice is a slip, not
				// a second appearance; two threads over one passage are fine.
				const duplicate = item?.occurrences.some((held) => {
					if (held.path !== path) return false;
					const anchor = anchorOccurrence(body, held);
					return (
						anchor.state !== 'conflict' &&
						anchor.from === from &&
						anchor.to === to
					);
				});
				if (duplicate === true) {
					throw new Error(this.t('manuscript.foreshadowing.duplicate'));
				}
				const took = await this.host.addForeshadowingOccurrence(
					projectPath,
					foreshadowingId,
					captureOccurrence(
						path,
						body,
						from,
						to,
						role,
						note,
						this.host.mintOccurrenceId(),
					),
				);
				if (!took) throw new Error(this.t('manuscript.foreshadowing.refused'));
			},
		);
	}

	/** Puts the selection under an occurrence its chapter no longer answers for. */
	private async openRelinkOccurrence(path: string): Promise<void> {
		const entry = this.mounted.get(path);
		const passage = entry === undefined ? null : this.selectedPassage(entry);
		if (passage === null) return;
		const projectPath = this.model?.projectPath ?? this.projectPath;
		const waiting = await this.host.unresolvedForeshadowingOccurrences(projectPath);
		if (waiting.length === 0) {
			new Notice(this.t('manuscript.foreshadowing.noUnresolved'));
			return;
		}
		const titles = new Map(
			(this.model?.segments ?? []).map((segment) => [segment.path, segment.title]),
		);
		await promptForOccurrenceRelink(
			this.app,
			this.t,
			waiting,
			titles,
			{ title: this.segmentTitle(path), text: passage.originalText },
			async ({ foreshadowingId, occurrenceId }) => {
				const item = waiting.find((entry) => entry.item.id === foreshadowingId)?.item;
				if (item === undefined) {
					throw new Error(this.t('manuscript.foreshadowing.refused'));
				}
				await this.commitRelink(path, passage, item, occurrenceId);
			},
		);
	}

	/**
	 * Whether the relink entry has anything to offer: an occurrence the page
	 * already shows unresolved, one on a chapter the manuscript no longer
	 * lists, or one the last sweep of the chapters found. A sweep not yet
	 * run for this feed is started, so the next menu can answer.
	 */
	private hasUnresolvedOccurrence(): boolean {
		const threads = this.mentionState?.foreshadowings ?? [];
		if (threads.length === 0) return false;
		for (const entry of this.mounted.values()) {
			if ((entry.mentions?.foreshadowing.conflicts.length ?? 0) > 0) return true;
		}
		const listed = new Set(
			(this.model?.segments ?? []).map((segment) => segment.path),
		);
		if (
			threads.some((item) =>
				item.occurrences.some((occurrence) => !listed.has(occurrence.path)),
			)
		) {
			return true;
		}
		const sweep = this.unresolvedSweep;
		const stamps = this.occurrenceStamps(threads);
		if (sweep !== null && sweep.feed === threads && sweep.stamps === stamps) {
			return sweep.any;
		}
		this.sweepUnresolved(this.model?.projectPath ?? this.projectPath, threads);
		return false;
	}

	/**
	 * Reads the chapters carrying occurrences once per feed and per state of
	 * those chapters -- a chapter written from anywhere, a Markdown tab or a
	 * sync included, moves its stamp and asks for a fresh sweep -- and only
	 * when the feed holds any: a feed of empty threads has nothing to relink.
	 */
	private sweepUnresolved(
		projectPath: string | null,
		feed: readonly Foreshadowing[],
	): void {
		const stamps = this.occurrenceStamps(feed);
		const same = (
			kept: { feed: readonly Foreshadowing[]; stamps: string } | null,
		): boolean => kept !== null && kept.feed === feed && kept.stamps === stamps;
		if (same(this.unresolvedSweep) || same(this.unresolvedSweepPending)) return;
		if (feed.every((item) => item.occurrences.length === 0)) {
			this.unresolvedSweep = { feed, stamps, any: false };
			return;
		}
		const pending = { feed, stamps };
		this.unresolvedSweepPending = pending;
		void this.host
			.unresolvedForeshadowingOccurrences(projectPath)
			.then((waiting) => {
				if (this.unresolvedSweepPending !== pending) return;
				this.unresolvedSweepPending = null;
				this.unresolvedSweep = { feed, stamps, any: waiting.length > 0 };
			})
			.catch(() => {
				if (this.unresolvedSweepPending === pending) this.unresolvedSweepPending = null;
			});
	}

	/** The chapters carrying occurrences, each with its stamp: what a sweep's answer holds for. */
	private occurrenceStamps(feed: readonly Foreshadowing[]): string {
		const paths = new Set<string>();
		for (const item of feed) {
			for (const occurrence of item.occurrences) paths.add(occurrence.path);
		}
		return [...paths]
			.sort()
			.map((path) => `${path}@${this.host.manuscriptSegmentStamp(path) ?? ''}`)
			.join('\n');
	}

	/** The relink itself: the passage proved again, then written whole. */
	private async commitRelink(
		path: string,
		passage: OccurrencePlacement,
		item: Foreshadowing,
		occurrenceId: string,
	): Promise<void> {
		const { body, from, to } = this.provePassage(path, passage);
		// The rule adding keeps: one thread marks one passage once.
		const duplicate = item.occurrences.some((held) => {
			if (held.id === occurrenceId || held.path !== path) return false;
			const anchor = anchorOccurrence(body, held);
			return anchor.state !== 'conflict' && anchor.from === from && anchor.to === to;
		});
		if (duplicate) throw new Error(this.t('manuscript.foreshadowing.duplicate'));
		const took = await this.host.relinkForeshadowingOccurrence(
			this.model?.projectPath ?? this.projectPath,
			item.id,
			occurrenceId,
			captureOccurrencePlacement(path, body, from, to),
		);
		if (!took) throw new Error(this.t('manuscript.foreshadowing.refused'));
	}

	/** Takes one occurrence out and says so when the write is refused. */
	private async deleteOccurrence(
		item: Foreshadowing,
		occurrence: ForeshadowingOccurrence,
	): Promise<void> {
		const gone = await this.host.deleteForeshadowingOccurrence(
			this.model?.projectPath ?? this.projectPath,
			item.id,
			occurrence.id,
		);
		if (!gone) new Notice(this.t('manuscript.foreshadowing.refused'));
	}

	/** Takes a revision out and says so when the write is refused. */
	private async retireRevision(
		revision: Revision,
		outcome: RevisionOutcome,
	): Promise<void> {
		const gone = await this.host.discardRevision(
			this.model?.projectPath ?? this.projectPath,
			revision.id,
			outcome,
		);
		if (!gone) new Notice(this.t('manuscript.revision.refused'));
	}

	/**
	 * The revision one step back or on from this one, through the whole
	 * manuscript rather than this note alone: a reader answering proposals
	 * works down the stream, and the next one is as likely to be in the next
	 * chapter as in this paragraph.
	 */
	private revisionNeighbour(revision: Revision, step: -1 | 1): Revision | null {
		const order = this.revisionOrder();
		const index = order.findIndex((candidate) => candidate.id === revision.id);
		if (index < 0) return null;
		return order[index + step] ?? null;
	}

	/**
	 * Every revision in manuscript order, worked out once per feed and per
	 * model rather than once per arrow: a rail sync asks twice for every card
	 * it draws, and each asking sorted the whole project's revisions again.
	 */
	private revisionOrder(): readonly Revision[] {
		const revisions = this.mentionState?.revisions ?? [];
		const segments = this.model?.segments ?? [];
		const dressings = [...this.mounted.values()].map((entry) => entry.mentions);
		const memo = this.revisionOrderMemo;
		if (
			memo !== null &&
			memo.revisions === revisions &&
			memo.segments === segments &&
			memo.dressings.length === dressings.length &&
			memo.dressings.every((kept, index) => kept === dressings[index])
		) {
			return memo.order;
		}
		const order = orderRevisions(
			revisions,
			segments.map((segment) => segment.path),
			// The body each mounted note was last dressed from: the same one
			// its cards are placed by, so the arrows walk the cards' order.
			(path) => this.mounted.get(path)?.mentions?.body ?? null,
		);
		this.revisionOrderMemo = { revisions, segments, dressings, order };
		return order;
	}

	/**
	 * Walks to the neighbouring card and leaves the reader looking at it, lit
	 * for a beat so the eye finds it in the margin. A note already loaded is
	 * scrolled to rather than gone to: going to one closes the editor and
	 * moves the window, which is a heavy answer for a card a screen away. The
	 * card is given a moment to be drawn, since a note arriving is rendered,
	 * dressed and only then railed.
	 */
	private async jumpToRevision(
		revision: Revision,
		step: -1 | 1,
	): Promise<void> {
		const next = this.revisionNeighbour(revision, step);
		if (next === null) return;
		await this.jumpToCard(next.path, (rail) => rail.cardFor(next.id));
	}

	/**
	 * Every occurrence of one thread in manuscript order, worked out once per
	 * feed, per model and per dressing, as the revisions' order is; the
	 * chains are placed by the body each mounted note was last dressed
	 * from, so the arrows walk the cards' own order.
	 */
	private occurrenceChain(itemId: string): readonly ForeshadowingOccurrence[] {
		const foreshadowings = this.mentionState?.foreshadowings ?? [];
		const segments = this.model?.segments ?? [];
		const dressings = [...this.mounted.values()].map((entry) => entry.mentions);
		const memo = this.occurrenceOrderMemo;
		if (
			memo !== null &&
			memo.foreshadowings === foreshadowings &&
			memo.segments === segments &&
			memo.dressings.length === dressings.length &&
			memo.dressings.every((kept, index) => kept === dressings[index])
		) {
			return memo.chains.get(itemId) ?? [];
		}
		const paths = segments.map((segment) => segment.path);
		const bodyOf = (path: string): string | null =>
			this.mounted.get(path)?.mentions?.body ?? null;
		const chains = new Map(
			foreshadowings.map(
				(item) => [item.id, orderOccurrences(item, paths, bodyOf)] as const,
			),
		);
		this.occurrenceOrderMemo = { foreshadowings, segments, dressings, chains };
		return chains.get(itemId) ?? [];
	}

	/** The same thread's occurrence one step back or on from this one. */
	private occurrenceNeighbour(
		item: Foreshadowing,
		occurrence: ForeshadowingOccurrence,
		step: -1 | 1,
	): ForeshadowingOccurrence | null {
		const chain = this.occurrenceChain(item.id);
		const index = chain.findIndex((candidate) => candidate.id === occurrence.id);
		if (index < 0) return null;
		return chain[index + step] ?? null;
	}

	private async jumpToOccurrence(
		item: Foreshadowing,
		occurrence: ForeshadowingOccurrence,
		step: -1 | 1,
	): Promise<void> {
		const next = this.occurrenceNeighbour(item, occurrence, step);
		if (next === null) return;
		await this.jumpToCard(next.path, (rail) => rail.cardForOccurrence(next.id));
	}

	/**
	 * Walks to a card and leaves the reader looking at it, lit for a beat so
	 * the eye finds it in the margin. The card is asked for by name rather
	 * than handed in: a note arriving is rendered, dressed and only then
	 * railed, so it may not exist yet, and it is given a moment to.
	 */
	private async jumpToCard(
		path: string,
		cardAt: (rail: RevisionRail) => HTMLElement | null,
	): Promise<void> {
		const win = this.contentEl.win;
		const beat = (): Promise<void> =>
			new Promise((resolve) => win.setTimeout(resolve, 100));
		if (!this.mounted.has(path)) await this.revealSegment(path);
		const cardNow = (): HTMLElement | null => {
			const rail = this.mounted.get(path)?.rail ?? null;
			return rail === null ? null : cardAt(rail);
		};
		let card = cardNow();
		for (let waited = 0; card === null && waited < 20; waited += 1) {
			await beat();
			card = cardNow();
		}
		if (card === null) return;
		const found = card;
		const key = found.getAttribute('data-snowflake-method-card');
		if (key !== null) this.host.marginCards.spotlight(key);
		found.scrollIntoView({ block: 'center' });
		found.addClass('is-jumped');
		// The scroll lays out prose the height map had only estimated, and the
		// rail re-measures behind it: the card that was just centred can be
		// hundreds of pixels from where it was left, further on a note of CJK
		// the estimator reads short. Once that has settled, if the card moved,
		// it is centred again -- twice at most, so a rail that keeps shifting
		// cannot hold the page.
		for (let settle = 0; settle < 2; settle += 1) {
			const was = found.getBoundingClientRect().top;
			await beat();
			if (Math.abs(found.getBoundingClientRect().top - was) <= 4) break;
			found.scrollIntoView({ block: 'center' });
		}
		win.setTimeout(() => {
			found.removeClass('is-jumped');
		}, 900);
	}

	/**
	 * Says whether the margin has room for what stands in it. With margin
	 * beside the column the cards stand there; in a tight pane they are held
	 * back, as the milestone labels are, rather than laid over the prose --
	 * a card over the right edge covered the very words a jump from the
	 * Revision or Foreshadowing tab had just flashed. Held back, not taken
	 * down: every card is still placed beside its words and glides with
	 * them, so a widened pane finds them where they belong. The one card a
	 * tight pane still shows is the proposal being written, which the
	 * author opened and must be able to finish.
	 *
	 * Before it is tight the rail narrows with the margin: the margin as
	 * measured is published on the pane, and the stylesheet draws the card's
	 * width from it, down to a floor. So a tablet in portrait, or a narrow
	 * split, that could never hold the full card keeps its cards at a width
	 * the margin holds, and a pane is tight only under the floor.
	 */
	private syncMarginRoom(): void {
		const stream = this.streamEl;
		if (stream === null) return;
		// A hidden pane measures zero wide and would flap the tight mode on;
		// the reveal's own resize re-asks with real numbers.
		if (!this.contentEl.isShown()) return;
		const sample = [...this.mounted.values()][0];
		const margin =
			sample === undefined
				? 0
				: Math.floor((stream.clientWidth - sample.el.offsetWidth) / 2);
		this.contentEl.setCssProps({
			'--snowflake-method-margin-room': `${String(margin)}px`,
		});
		this.contentEl.toggleClass('is-revision-tight', marginIsTight(margin));
		this.contentEl.toggleClass('is-milestone-tight', !this.milestonesFit(stream));
		this.syncContentsRoom(stream, sample?.el ?? null, margin);
	}

	/**
	 * Says whether the left margin has room for the wheel of chapters, by
	 * the rule the cards go by on the right: as wide as a card where the
	 * margin allows, narrower down to the card's floor, and held back under
	 * it, where the bar's button opens the same wheel in the sidebar instead.
	 * The word milestones stand in this margin too, right beside the column,
	 * so the wheel leaves them a lane and counts its room without it.
	 *
	 * The wheel is laid over the page rather than set inside it, so that it
	 * stays put while the page scrolls and adds nothing to what the page can
	 * scroll: where the page stands in the leaf is published with the room,
	 * and the stylesheet places the wheel's box by it.
	 */
	private syncContentsRoom(
		stream: HTMLElement,
		column: HTMLElement | null,
		margin: number,
	): void {
		const lane = this.milestoneLane(column);
		this.contentEl.setCssProps({
			'--snowflake-method-contents-lane': `${String(lane)}px`,
			'--snowflake-method-stream-top': `${String(stream.offsetTop)}px`,
			'--snowflake-method-stream-left': `${String(stream.offsetLeft)}px`,
			'--snowflake-method-stream-height': `${String(stream.clientHeight)}px`,
		});
		this.contentsRoomy = column !== null && !contentsIsTight(margin, lane);
		const shown =
			this.contentsRoomy && this.host.manuscriptWindowSettings().contents;
		const arrived = shown && !this.contentsShown;
		this.contentsShown = shown;
		this.contentEl.toggleClass('is-contents', shown);
		// A wheel that stood hidden kept no place: it is stood on the page's
		// chapter as it comes back.
		if (arrived) this.contents?.settle();
		this.paintContentsToggle();
	}

	/**
	 * The lane the milestone labels keep beside the column, in pixels, and
	 * nothing while no milestone is drawn. A floor in the labels' own type
	 * until a label has been measured, so the wheel does not step aside the
	 * moment the first one scrolls onto the page, and from then on the
	 * furthest any label has reached, which only ever widens: a wheel that
	 * moved in and out as labels came and went would never stand still.
	 */
	private milestoneLane(column: HTMLElement | null): number {
		const box = this.contentsMargin;
		if (column === null || box === null || this.milestoneSettings() === null) {
			this.milestoneReach = 0;
			return 0;
		}
		const edge = this.milestoneEdge;
		if (edge !== null) {
			this.milestoneReach = Math.max(
				this.milestoneReach,
				Math.ceil(column.getBoundingClientRect().left - edge),
			);
		}
		if (this.milestoneType === null) {
			const size = Number.parseFloat(
				this.contentEl.win.getComputedStyle(box).fontSize,
			);
			this.milestoneType = Number.isFinite(size) && size > 0 ? size : 12;
		}
		return (
			Math.max(
				this.milestoneReach,
				Math.round(MILESTONE_LANE_EMS * this.milestoneType),
			) + RAIL_GAP
		);
	}

	/** The wheel's box and the wheel in it, built with the page. */
	private mountContents(): void {
		const margin = this.contentEl.createDiv({
			cls: 'snowflake-method-contents-margin',
		});
		this.contentsMargin = margin;
		this.contents = renderContentsWheel(margin, {
			t: this.t,
			still: () => this.host.isReduceMotionEnabled(),
			...this.asksOfChapters(),
			// Escape hands the keys back to the words, where a note is open.
			leave: () => {
				if (this.editingPath !== null) {
					this.backend.focus(this.editingPath);
					return;
				}
				const focused = this.contentEl.doc.activeElement;
				if (focused !== null && focused.instanceOf(HTMLElement)) focused.blur();
			},
		});
	}

	/** The wheel taken down with the page it stood beside. */
	private dropContents(): void {
		this.releaseStreamWatch?.();
		this.releaseStreamWatch = null;
		this.contents?.dispose();
		this.contents = null;
		this.contentsMargin?.remove();
		this.contentsMargin = null;
		this.contentsToggle = null;
		this.contentsPainted = '';
		this.contentsShown = false;
		this.contentsRoomy = false;
		this.contentEl.removeClass('is-contents');
	}

	/**
	 * Watches the page's box. The bar wrapping onto a second row, or the
	 * find bar opening above the page, moves and shortens the page without
	 * a word to the leaf, and the wheel's box is placed by the page's.
	 */
	private watchStreamBox(stream: HTMLElement): void {
		this.releaseStreamWatch?.();
		let observer: { disconnect(): void } | null = null;
		const watch = (): void => {
			observer?.disconnect();
			observer = null;
			const Observer = (stream.win as MeasuringWindow).ResizeObserver;
			if (Observer === undefined) return;
			const watching = new Observer(() => {
				this.syncMarginRoom();
			});
			watching.observe(stream);
			observer = watching;
		};
		watch();
		// A leaf moved to a window of its own is watched by that window.
		const stopMigration = stream.onWindowMigrated(() => {
			watch();
		});
		this.releaseStreamWatch = () => {
			stopMigration();
			observer?.disconnect();
			observer = null;
		};
	}

	/**
	 * Turns the wheel, and the sidebar's, to the manuscript as it stands:
	 * its chapters, the one the page is in, and how many the wheel shows
	 * either side, which is how many the stream keeps loaded there. The
	 * rows are one array for as long as the manuscript keeps its shape, so
	 * a wheel holding them draws nothing again on a save.
	 */
	private syncContents(): void {
		if (this.closing) return;
		const model = this.model;
		// Looked for once a reading, not once a turn of the wheel: a book of
		// fifteen hundred chapters is turned far more often than it is read.
		if (model !== this.contentsModel) {
			this.contentsModel = model;
			this.contentsLocked = (model?.segments ?? [])
				.filter((segment) => segment.readOnly)
				.map((segment) => segment.path)
				.join('\n');
		}
		const shape = `${model?.projectPath ?? ''}\n${this.shape}\n\n${this.contentsLocked}`;
		if (shape !== this.contentsShape) {
			this.contentsShape = shape;
			// A note a newer build wrote keeps its chapter as it is, in a
			// manuscript that otherwise may be written to: its row says so,
			// and offers nothing to do to it.
			this.contentsRows = (model?.segments ?? []).map((segment) =>
				segment.readOnly
					? { path: segment.path, title: segment.title, readOnly: true }
					: { path: segment.path, title: segment.title },
			);
		}
		const reach = this.host.manuscriptWindowSettings().before;
		const active = this.contentsActive();
		this.contentsTold = active;
		// A manuscript that may not be written to keeps its chapters as they
		// are: its rows offer no menu, and so no sign of one.
		const editable = model !== null && !model.readOnly;
		this.contents?.sync({
			rows: this.contentsRows,
			active,
			reach,
			editable,
		});
		if (model === null) {
			this.host.contents.retire(this);
			return;
		}
		this.host.contents.publish(this, {
			rows: this.contentsRows,
			active,
			reach,
			editable,
			...this.asksOfChapters(),
		});
	}

	/**
	 * What a row of the wheel asks of the stream: the way to its chapter,
	 * its menu, a new name and the way out of the book. The margin's wheel
	 * and the sidebar's are handed the same four, made once: they were
	 * written out for each, and made again for the sidebar on every turn of
	 * the wheel.
	 */
	private asksOfChapters(): ChapterAsks {
		this.chapterAsks ??= {
			go: (path) => {
				void this.goToChapter(path).catch((error: unknown) => {
					this.showError(error);
				});
			},
			menu: (path, event) => {
				this.openChapterMenu(path, event);
			},
			rename: (path) => {
				this.pressRenameChapter(path);
			},
			remove: (path) => {
				this.pressDeleteChapter(path);
			},
		};
		return this.chapterAsks;
	}

	/**
	 * The chapter the wheel marks: the one a press on it is bound for, else
	 * the one being written in while any of it is on the page, else the one
	 * the page is in.
	 *
	 * The page's own chapter is read off a line a quarter of the way down,
	 * which a short chapter near the end of a book can never reach: measured
	 * on a book whose last two chapters were a line each, the wheel sat on
	 * the sixth while the caret stood in the eighth. Where the author is
	 * writing is where they are, and the window still answers to the line.
	 */
	private contentsActive(): string | null {
		if (this.contentsBound !== null) return this.contentsBound;
		const writing = this.editingPath;
		const stream = this.streamEl;
		const entry = writing === null ? undefined : this.mounted.get(writing);
		if (writing === null || stream === null || entry === undefined) {
			return this.activePath;
		}
		const page = stream.getBoundingClientRect();
		const box = entry.el.getBoundingClientRect();
		return box.bottom > page.top && box.top < page.bottom
			? writing
			: this.activePath;
	}

	/**
	 * A chapter's start brought to the top of the page, from a press on the
	 * wheel.
	 *
	 * The sidebar's wheel can be pressed while this stream's tab stands
	 * behind another, where the page has no layout to move in: the window
	 * was moved and the page scrolled by nothing, and the press was lost.
	 * The tab is brought forward first, as the app's outline brings up the
	 * note a heading of it was pressed for.
	 */
	private async goToChapter(path: string): Promise<void> {
		if (this.model?.segments.some((segment) => segment.path === path) !== true) {
			return;
		}
		if (!this.containerEl.isShown()) {
			await this.app.workspace.revealLeaf(this.leaf);
		}
		// The wheel says where it was sent until the page has arrived.
		// Putting the editor away on the road tells the wheel of the chapter
		// being left, and it would turn back to that one and out again.
		this.contentsBound = path;
		try {
			await this.goTo(path);
		} finally {
			if (this.contentsBound === path) this.contentsBound = null;
			this.syncContents();
		}
	}

	/**
	 * What can be done to a chapter itself, on its row of the wheel: a new
	 * name, and the way out of the book. They used to be the file
	 * explorer's alone, which meant leaving the page to find the note
	 * there. A manuscript that may not be written to offers neither.
	 */
	private openChapterMenu(path: string, event: MouseEvent): void {
		if (!this.holdsWritable(path)) return;
		const menu = new Menu();
		menu.addItem((item) =>
			item
				.setTitle(this.t('contents.rename'))
				.setIcon('pencil')
				.onClick(() => {
					this.pressRenameChapter(path);
				}),
		);
		menu.addItem((item) =>
			item
				.setTitle(this.t('actions.delete'))
				.setIcon('trash-2')
				.setWarning(true)
				.onClick(() => {
					this.pressDeleteChapter(path);
				}),
		);
		menu.showAtMouseEvent(event);
	}

	/**
	 * Whether a note is one of this manuscript's that may be written to, in
	 * a manuscript that may be. A note a newer build wrote is read-only by
	 * itself, and renaming or deleting it was refused only after the author
	 * had answered the dialog.
	 */
	private holdsWritable(path: string): boolean {
		const model = this.model;
		if (model === null || model.readOnly) return false;
		const segment = model.segments.find((candidate) => candidate.path === path);
		return segment !== undefined && !segment.readOnly;
	}

	private pressRenameChapter(path: string): void {
		void this.renameChapter(path).catch((error: unknown) => {
			this.showError(error);
		});
	}

	private pressDeleteChapter(path: string): void {
		void this.deleteChapter(path).catch((error: unknown) => {
			this.showError(error);
		});
	}

	/**
	 * A chapter given a new name from the wheel.
	 *
	 * The note being written in is saved first, so the form opens on the
	 * heading as the author has it, and taken down only once there is a name
	 * to take it down for: its editor is bound to the name the file is about
	 * to stop having. It is put up again afterwards with the caret where it
	 * was, moved along by whatever the heading gained or lost, whether the
	 * rename went through or the author stepped back from a refused one.
	 */
	private async renameChapter(path: string): Promise<void> {
		const model = this.model;
		if (model === null || !this.holdsWritable(path)) return;
		if (this.editingPath === path) await this.flushPendingSave();
		const editor: { aside: EditorAside | null } = { aside: null };
		const renamed = await this.host.renameManuscriptSegment(
			model.projectPath,
			path,
			async () => {
				if (this.editingPath === path) {
					editor.aside = await this.setEditorAside(path);
				}
			},
		);
		if (renamed !== null) await this.refreshAfterChange();
		if (editor.aside !== null) {
			await this.putEditorBack(editor.aside, renamed?.to ?? path);
		}
	}

	/**
	 * A chapter deleted from the wheel, once the author has said so. The
	 * words being written in it are saved into it first, so the trash holds
	 * the note as the author left it.
	 *
	 * The author may be writing in another chapter, and that editor is left
	 * alone unless the numbers closing up are about to rename its note: an
	 * editor is bound to the name its file has, and one left up over a
	 * renamed file was taken down by the next reading of the book and never
	 * put back. It is put away for the renaming and put back under the name
	 * the note took, the caret where it was. And put back under the old one
	 * where the deletion was refused with nothing renamed.
	 */
	private async deleteChapter(path: string): Promise<void> {
		const model = this.model;
		if (model === null || !this.holdsWritable(path)) return;
		const editor: { aside: EditorAside | null } = { aside: null };
		let renamed: readonly { from: string; to: string }[] | null = null;
		try {
			renamed = await this.host.deleteManuscriptSegment(
				model.projectPath,
				path,
				async (renaming) => {
					const writing = this.editingPath;
					if (writing === path) {
						await this.deactivateSegment();
					} else if (writing !== null && renaming.includes(writing)) {
						editor.aside = await this.setEditorAside(writing);
					}
				},
			);
		} finally {
			const aside = editor.aside;
			// Read again before an editor goes back, a deletion that failed
			// part of the way included: only a note still on the page under
			// the name looked for is one an editor can be bound to.
			if (renamed !== null || aside !== null) await this.refreshAfterChange();
			if (aside !== null) {
				const moved = renamed?.find(({ from }) => from === aside.path);
				await this.putEditorBack(aside, moved?.to ?? aside.path);
			}
		}
	}

	/**
	 * Puts away the editor of the note being written in, whose file is
	 * about to take another name, and answers with what puts it back: the
	 * caret the author had there and the words the note held.
	 */
	private async setEditorAside(path: string): Promise<EditorAside> {
		const editor = this.mounted.get(path)?.editor ?? null;
		const aside: EditorAside = {
			path,
			caret: editor?.selection() ?? null,
			body: editor?.read() ?? null,
		};
		await this.deactivateSegment();
		return aside;
	}

	/**
	 * Puts an editor back in the note it was taken out of, under the name
	 * the note goes by now, with the caret where the author had it, moved
	 * along by whatever the note's words gained or lost meanwhile. A note
	 * that is not on the page under that name is left as it is.
	 */
	private async putEditorBack(aside: EditorAside, at: string): Promise<void> {
		const entry = this.mounted.get(at);
		if (entry === undefined) return;
		const { caret, body } = aside;
		const now = entry.pending ?? entry.text.body;
		await this.activateSegment(
			at,
			undefined,
			undefined,
			undefined,
			caret === null || body === null
				? undefined
				: {
						from: carriedOffset(body, now, caret.from),
						to: carriedOffset(body, now, caret.to),
					},
		);
	}

	/**
	 * Reads the manuscript again after a change made from here. A stream in
	 * a tab put away pays at its next reveal instead, as it does for every
	 * change made anywhere else: the sidebar's wheel can ask on its behalf.
	 */
	private async refreshAfterChange(): Promise<void> {
		if (this.containerEl.isShown()) await this.refresh();
		else this.queueRefreshWhenShown();
	}

	/**
	 * A press on the bar's door to the wheel: where the margin holds the
	 * wheel it is shown or put away, in every stream at once; where it does
	 * not, the sidebar's wheel is opened.
	 */
	private pressContents(): void {
		const work = this.contentsRoomy
			? this.host.toggleManuscriptContents()
			: this.host.openContents();
		void work.catch((error: unknown) => {
			this.showError(error);
		});
	}

	/**
	 * The door's face from what it would do: lit while the wheel stands in
	 * the margin, and its tooltip telling the state it holds and what a
	 * press brings, as the writing modes' buttons do.
	 */
	private paintContentsToggle(force = false): void {
		const toggle = this.contentsToggle;
		if (toggle === null) return;
		const on = this.host.manuscriptWindowSettings().contents;
		const roomy = this.contentsRoomy;
		const face = `${String(roomy)} ${String(on)}`;
		if (!force && face === this.contentsPainted) return;
		this.contentsPainted = face;
		toggle.toggleClass('is-active', roomy && on);
		// A switch only where a press turns something on or off.
		if (roomy) toggle.setAttribute('aria-pressed', String(on));
		else toggle.removeAttribute('aria-pressed');
		const state = this.t(
			roomy
				? on
					? 'manuscript.contentsShown'
					: 'manuscript.contentsHidden'
				: 'manuscript.contentsTight',
		);
		const then = this.t(
			roomy
				? on
					? 'manuscript.contentsHide'
					: 'manuscript.contentsShow'
				: 'manuscript.contentsOpen',
		);
		setTooltip(toggle, `${state}\n${then}`);
	}

	/**
	 * The wheel shown or put away as the setting now says, in a stream that
	 * may be hidden: the margin is measured again where there is one to
	 * measure, and the door is painted either way.
	 */
	applyContents(): void {
		this.syncMarginRoom();
		this.paintContentsToggle();
	}

	/**
	 * Tells the sidebar what the rails hold: every chapter on the page with
	 * a rail, in reading order, the model its rail was last brought level
	 * with, and which of its cards have their words on the screen. Asked
	 * whenever a rail is synced or let go, a chapter leaves the page, the
	 * pane resizes, or the page scrolls. The count on the toolbar's door to
	 * the sidebar is brought level at the same time, so a card a tight pane
	 * holds back is never a secret.
	 */
	private publishMarginCards(): void {
		const stream = this.streamEl;
		if (stream === null || this.closing) return;
		const segments: MarginCardsSegment[] = [];
		let count = 0;
		for (const segment of this.model?.segments ?? []) {
			const entry = this.mounted.get(segment.path);
			if (
				entry === undefined ||
				entry.rail === null ||
				entry.railModel === null ||
				entry.railCallbacks === null
			) {
				continue;
			}
			segments.push({
				path: segment.path,
				title: segment.title,
				model: entry.railModel,
				callbacks: entry.railCallbacks,
			});
			entry.rail.each(() => {
				count += 1;
			});
		}
		const inView = this.cardsInView(stream);
		this.marginInView = inView;
		this.toolbarCardCount?.setText(String(count));
		this.toolbarCardCount?.toggleClass('is-empty', count === 0);
		this.host.marginCards.publish(this, {
			segments,
			inView,
			tight: this.contentEl.hasClass('is-revision-tight'),
			locate: (path, key) => {
				void this.locateCard(path, key).catch((error: unknown) => {
					this.showError(error);
				});
			},
		});
	}

	/**
	 * The bar's door to the sidebar. With the caret inside a card's words
	 * the sidebar opens on that card: tap the words, press the button, the
	 * way back from the prose that Show in text goes from the card.
	 */
	private async openMarginCardsFromBar(): Promise<void> {
		await this.host.openMarginCards();
		const key = this.caretCard;
		if (key !== null) this.host.marginCards.spotlight(key);
	}

	/**
	 * Tells the sidebar which card's words the caret is in, as it moves:
	 * the column marks that card and keeps it in view. Only a change is
	 * told, so typing inside a mark moves nothing.
	 */
	private followCaret(path: string): void {
		const key = this.cardAtCaret(path);
		if (key === this.caretCard) return;
		this.caretCard = key;
		this.host.marginCards.caret(key);
	}

	private dropCaretCard(): void {
		if (this.caretCard === null) return;
		this.caretCard = null;
		this.host.marginCards.caret(null);
	}

	/**
	 * The card whose words hold the caret: a revision's, by its id, or an
	 * occurrence's, by the key its card wears. A revision's words win where
	 * a thread runs through them.
	 */
	private cardAtCaret(path: string): string | null {
		const entry = this.mounted.get(path);
		const head = entry?.editor?.cursor();
		const dress = entry?.mentions;
		if (head === undefined || dress === undefined || dress === null) return null;
		for (const [id, span] of dress.revisions.anchors) {
			if (span.from <= head && head <= span.to) return id;
		}
		for (const [id, span] of dress.foreshadowing.anchors) {
			if (span.from <= head && head <= span.to) return `fs:${id}`;
		}
		return null;
	}

	/**
	 * The sidebar told where the page stands, once per frame of scrolling:
	 * which cards are on the screen now, and nothing of the feed itself,
	 * which a scroll leaves as it was. A frame that moved no card past an
	 * edge says nothing at all.
	 */
	private scheduleMarginViewport(): void {
		if (this.marginViewportFrame !== null) return;
		this.marginViewportFrame = this.contentEl.win.requestAnimationFrame(() => {
			this.marginViewportFrame = null;
			const stream = this.streamEl;
			if (stream === null || this.closing) return;
			const inView = this.cardsInView(stream);
			if (sameKeys(inView, this.marginInView)) return;
			this.marginInView = inView;
			this.host.marginCards.viewport(this, inView);
		});
	}

	/** The keys of the cards whose words stand on the screen, among the rails on the page. */
	private cardsInView(stream: HTMLElement): Set<string> {
		const inView = new Set<string>();
		const edge = stream.getBoundingClientRect().top;
		const floor = edge + stream.clientHeight;
		for (const segment of this.model?.segments ?? []) {
			const entry = this.mounted.get(segment.path);
			if (entry === undefined || entry.rail === null || entry.railModel === null || entry.railCallbacks === null) {
				continue;
			}
			entry.rail.each((key, card) => {
				const box = card.getBoundingClientRect();
				if (box.bottom > edge && box.top < floor) inView.add(key);
			});
		}
		return inView;
	}

	/**
	 * Brings a listed card's words onto the screen and flashes them, as the
	 * tracking pane's jump does. A pinned card has no words left: its
	 * chapter is brought up instead, where the card stands at the head.
	 */
	private async locateCard(path: string, key: string): Promise<void> {
		const entry = this.mounted.get(path);
		if (entry === undefined) return;
		const dress = entry.mentions;
		const span = key.startsWith('fs:')
			? dress?.foreshadowing.anchors.get(key.slice('fs:'.length))
			: key.startsWith('conflict:') || key.startsWith('fs-conflict:')
				? undefined
				: dress?.revisions.anchors.get(key);
		if (span === undefined) {
			await this.revealSegment(path);
			return;
		}
		// An insertion is a point, and a point flashes nothing: the character
		// it borrows is chosen as the table's jump chooses it.
		const body = entry.pending ?? entry.text.body;
		const spot = revealSpan(body, span.from, span.to) ?? span;
		await this.revealMention(path, spot.from, spot.to);
	}

	/**
	 * Whether the margin holds the milestone labels: every label drawn, laid
	 * out where its rule puts it, still stands inside the stream with a little
	 * room to spare. Withheld otherwise, all of them at once -- a label drawn
	 * over the prose would hide what it counts, and one past the stream's edge
	 * would be clipped to a fragment. Measured on the labels' own boxes rather
	 * than from the pane's margin, so a label answers for its own width (a
	 * count of six figures needs more margin than one of three) and the rule's
	 * offset is read from the layout instead of being repeated here. A
	 * withheld label is hidden, not gone, so it is still laid out and the
	 * measure can find that a widened pane holds it again.
	 */
	private milestonesFit(stream: HTMLElement): boolean {
		const win = this.contentEl.win;
		const edge = stream.getBoundingClientRect().left + stream.clientLeft;
		let fit = true;
		// Every label is looked at, a misfit found or not: where the
		// outermost stands is what the wheel of chapters keeps clear of.
		let outermost: number | null = null;
		for (const label of Array.from(
			stream.querySelectorAll<HTMLElement>('.snowflake-method-milestone'),
		)) {
			// The label is positioned from the nearest positioned ancestor,
			// which is the row's line or block, and its `left` resolves to
			// the used distance from that block's padding edge.
			const block = label.offsetParent;
			if (block === null) continue;
			const left = Number.parseFloat(
				win.getComputedStyle(label, '::before').left,
			);
			if (!Number.isFinite(left)) continue;
			const stands = block.getBoundingClientRect().left + block.clientLeft + left;
			if (stands - edge < 8) fit = false;
			if (outermost === null || stands < outermost) outermost = stands;
		}
		this.milestoneEdge = outermost;
		return fit;
	}

	/**
	 * Begins a revision where the right-click said: the editor's selection,
	 * or its caret for an insertion. Offered only on the note being written
	 * in -- the menu greys it elsewhere, as it does splitting -- so there is
	 * one place a draft is begun from and one reading of where it stands.
	 */
	private beginRevisionDraft(entry: MountedSegment): void {
		const editing = entry.editor;
		if (editing === null) return;
		const selection = editing.selection();
		const body = editing.read();
		this.revisionDraft = {
			path: entry.path,
			kind: selection.from === selection.to ? 'insert' : 'replace',
			from: selection.from,
			to: selection.to,
			originalText: body.slice(selection.from, selection.to),
			...passageContext(body, selection.from, selection.to),
			top: this.draftTopFrom(entry, editing.bandAt(selection.from)),
		};
		this.syncSegmentRail(entry);
	}

	/** A band on the screen turned into a card top within the segment. */
	private draftTopFrom(
		entry: MountedSegment,
		band: { top: number } | null,
	): number | null {
		if (band === null) return null;
		return band.top - entry.el.getBoundingClientRect().top;
	}

	/**
	 * Saves the draft as a revision, or says why it cannot: a range whose
	 * text moved on since the menu opened, a spot another revision already
	 * covers, or an insertion proposing nothing.
	 */
	private async saveRevisionDraft(
		entry: MountedSegment,
		proposed: string,
		comment: string,
	): Promise<boolean> {
		const draft = this.revisionDraft;
		if (draft === null || draft.path !== entry.path) return false;
		// Read through the feed rather than off whatever the view happens to
		// be holding. `applyMentionMode` and `refresh` both null the state
		// synchronously and fill it back an await later, and an empty list
		// read in that window makes the overlap guard below wave through the
		// very clash it exists to refuse -- after which the page drops one of
		// the two marks and a revision stands with a card and no dress at all.
		// Asked first, so everything the save is judged on is read after the
		// one await and nothing can shift underneath the judging.
		const standing =
			(this.mentionState ?? (await this.mentionFeedFor()))?.revisions ?? [];
		if (this.revisionDraft !== draft) return false;
		const body =
			entry.editor === null
				? (entry.pending ?? entry.text.body)
				: entry.editor.read();
		// The note goes on being written in while the card stands open, so the
		// spot is proved again here rather than trusted from when the menu
		// opened -- by the rule a saved revision is proved by, since the draft
		// carries everything one does: a range its words, a point its
		// witnesses. A keystroke above the passage moves it, and the words
		// find their new place the way a card's would; only words the note no
		// longer holds anywhere refuse the save. And a refusal keeps the
		// draft: the form holds the only copy of what was typed, and a stale
		// spot is the author's to try again from, not a reason to lose it.
		const anchor = anchorSpot(body, draft);
		if (anchor.state === 'conflict') {
			new Notice(this.t('manuscript.mention.stale'));
			return false;
		}
		const kind = revisionKindFor(draft.kind, proposed);
		if (kind === 'insert' && proposed.length === 0) {
			new Notice(this.t('manuscript.revision.emptyProposed'));
			return false;
		}
		if (
			overlapsLive(body, standing, entry.path, anchor.from, anchor.to) !==
			null
		) {
			new Notice(this.t('manuscript.revision.overlap'));
			return false;
		}
		const revision = captureRevision(
			entry.path,
			body,
			kind,
			anchor.from,
			anchor.to,
			proposed,
			comment.trim(),
			this.host.mintRevisionId(),
			Date.now(),
		);
		// Answered on what the write did, not on having started one, and the
		// draft is let go only once it has landed somewhere. A refusal here
		// used to take the author's proposal and comment down with it: the
		// card was already cleared, so the words went at the next sync with
		// nothing said about where they had gone.
		const took = await this.host.createRevision(
			this.model?.projectPath ?? this.projectPath,
			revision,
		);
		if (!took) {
			new Notice(this.t('manuscript.revision.refused'));
			return false;
		}
		this.revisionDraft = null;
		return true;
	}

	/**
	 * Accepts one revision: re-anchored against the text as it stands this
	 * moment, applied as the author's own edit where an editor is open --
	 * undoable, counted, saved like typing -- and through the guarded save
	 * path where the segment reads. The record goes only after the text did.
	 */
	private async acceptRevision(
		entry: MountedSegment,
		revision: Revision,
	): Promise<void> {
		const stale = async (): Promise<void> => {
			new Notice(this.t('manuscript.mention.stale'));
			await this.refreshMountedBodies();
			this.applyMentionMode();
		};
		const editing = entry.editor;
		if (editing !== null) {
			const body = editing.read();
			const anchor = anchorRevision(body, revision);
			if (anchor.state === 'conflict') {
				await stale();
				return;
			}
			const done = editing.splice(
				anchor.from,
				anchor.to,
				body.slice(anchor.from, anchor.to),
				revision.proposed,
			);
			if (!done) {
				await stale();
				return;
			}
			// The text is in the note now. A refused record leaves the two out
			// of step -- the proposal applied, the revision still standing,
			// and its own original no longer anywhere to be found, so it comes
			// back as a conflict -- which the author is owed a word about
			// rather than left to discover in the margin. `retireRevision`
			// says it.
			await this.retireRevision(revision, 'accepted');
			return;
		}
		if (
			entry.pending !== null ||
			this.host.manuscriptSegmentStamp(entry.path) !== entry.text.stamp
		) {
			await stale();
			return;
		}
		const body = entry.text.body;
		const anchor = anchorRevision(body, revision);
		if (anchor.state === 'conflict') {
			await stale();
			return;
		}
		const next =
			body.slice(0, anchor.from) + revision.proposed + body.slice(anchor.to);
		const saved = await this.host.saveManuscriptSegment(
			entry.path,
			next,
			entry.text.revision,
		);
		entry.text = {
			...entry.text,
			body: next,
			revision: saved.revision,
			stamp: saved.stamp,
		};
		await this.renderSegmentBody(entry);
		await this.retireRevision(revision, 'accepted');
	}

	private primeEditorMentions(entry: MountedSegment): void {
		const mounted = entry.editor;
		void this.mentionFeedFor()
			.then((state) => {
				if (state === null) return;
				if (this.mounted.get(entry.path)?.editor !== mounted) return;
				mounted?.refreshMentions();
			})
			.catch(() => undefined);
	}

	/**
	 * The feed both halves share, per project on the page, like the wikilink
	 * feed above it and for the same reasons.
	 */
	private mentionFeedFor(): Promise<MentionFeedState | null> {
		const shown = this.model?.projectPath ?? this.projectPath;
		if (this.mentionFeed === null || this.mentionProject !== shown) {
			const fetched: Promise<MentionFeedState | null> = Promise.all([
				this.host.manuscriptEntityMatcher(shown),
				this.host.mentionIgnores(shown),
				this.host.manuscriptRevisions(shown),
				this.host.manuscriptForeshadowings(shown),
			])
				.then(([matcher, ignores, revisions, foreshadowings]) => {
					const state =
						matcher === null
							? null
							: {
									matcher,
									ignores,
									revisions,
									foreshadowings,
									...this.host.manuscriptDressFeeds(),
								};
					if (this.mentionFeed === fetched) this.mentionState = state;
					// Only the feed still current is swept: a superseded fetch
					// landing late would file its answer under a stale array.
					if (state !== null && this.mentionFeed === fetched) {
						this.sweepUnresolved(shown, state.foreshadowings);
					}
					return state;
				})
				.catch(() => {
					if (this.mentionFeed === fetched) this.mentionFeed = null;
					return null;
				});
			this.mentionFeed = fetched;
			this.mentionProject = shown;
		}
		return this.mentionFeed;
	}

	/** The mention a right-click on the rendered half landed on, if any. */
	private renderedMentionAt(
		entry: MountedSegment | undefined,
		event: MouseEvent,
	): MentionMark | null {
		if (entry === undefined || entry.mentions === null) return null;
		const el =
			(event.target as HTMLElement | null)?.closest(
				'.snowflake-method-mention',
			) ?? null;
		if (!(el instanceof HTMLElement)) return null;
		// A missing attribute must answer null, not coerce to the first mark.
		const raw = el.getAttribute('data-snowflake-method-mention');
		if (raw === null) return null;
		return entry.mentions.marks[Number(raw)] ?? null;
	}

	/** The menu a click on an unlinked rendered mention opens. */
	private openRenderedMentionMenu(
		entry: MountedSegment,
		el: HTMLElement,
		event: MouseEvent,
	): void {
		const kept = entry.mentions;
		const mark = kept?.marks[Number(el.getAttribute('data-snowflake-method-mention'))];
		if (kept === null || kept === undefined || mark === undefined) return;
		// Only entity mentions carry a menu; the other mark kinds are dress.
		if (mark.occurrence.type !== 'entity') return;
		openMentionMenu({
			occurrence: mark.occurrence,
			noteOccurrences: kept.occurrences,
			t: this.t,
			...(this.model?.readOnly === true
				? {}
				: {
						onConvert: (candidate: MentionCandidate) => {
							void this.convertRendered(entry, mark, candidate).catch(
								(error: unknown) => {
									this.showError(error);
								},
							);
						},
						onEdit: (candidate: MentionCandidate) => {
							this.editMentioned(candidate);
						},
					}),
			onOpen: (candidate) => {
				void this.host.openManagedFile(candidate.memberPath).catch(
					(error: unknown) => {
						this.showError(error);
					},
				);
			},
			onIgnore: (rule) => {
				void this.host
					.addMentionIgnore(this.model?.projectPath ?? this.projectPath, rule)
					.catch((error: unknown) => {
						this.showError(error);
					});
			},
			event,
		});
	}

	/** The form of the note a mention names, asked of the host: the stream stays in front. */
	private editMentioned(candidate: MentionCandidate): void {
		void this.host
			.editMentionedEntity(this.model?.projectPath ?? this.projectPath, candidate.memberPath)
			.catch((error: unknown) => {
				this.showError(error);
			});
	}

	/**
	 * Converts one rendered mention into its link, failing closed: a stamp
	 * that moved, or text no longer standing as analyzed, cancels and
	 * refreshes rather than searching for another spot to guess at.
	 */
	private async convertRendered(
		entry: MountedSegment,
		mark: MentionMark,
		candidate: MentionCandidate,
	): Promise<void> {
		const occurrence = mark.occurrence;
		const stale = async (): Promise<void> => {
			new Notice(this.t('manuscript.mention.stale'));
			await this.refreshMountedBodies();
		};
		if (
			entry.pending !== null ||
			this.host.manuscriptSegmentStamp(entry.path) !== entry.text.stamp ||
			entry.text.body.slice(occurrence.from, occurrence.to) !==
				occurrence.matchedText
		) {
			await stale();
			return;
		}
		const body = entry.text.body;
		const next =
			body.slice(0, occurrence.from) +
			candidate.insert +
			body.slice(occurrence.to);
		const saved = await this.host.saveManuscriptSegment(
			entry.path,
			next,
			entry.text.revision,
		);
		entry.text = {
			...entry.text,
			body: next,
			revision: saved.revision,
			stamp: saved.stamp,
		};
		await this.renderSegmentBody(entry);
	}

	/**
	 * Every family of marks under the bar's own button, as a note's bar
	 * offers them: the one menu both read, writing the settings both wear.
	 */
	private openMentionModeMenu(event: MouseEvent): void {
		const settings = this.host.manuscriptWindowSettings();
		openMentionModeMenu({
			t: this.t,
			choices: {
				mentionHighlight: settings.mentionHighlight,
				sensitiveHighlight: settings.sensitiveHighlight,
				dialoguePresentation:
					this.mentionState?.dialogue.presentation ??
					this.host.manuscriptDressFeeds().dialogue.presentation,
				customHighlights: settings.customHighlights,
			},
			set: {
				setMentionHighlight: (mode) => this.host.setManuscriptMentionHighlight(mode),
				setSensitiveHighlight: (on) => this.host.setSensitiveHighlight(on),
				setDialoguePresentation: (mode) => this.host.setDialoguePresentation(mode),
				setCustomHighlights: (on) => this.host.setCustomHighlights(on),
			},
			showError: (error) => {
				this.showError(error);
			},
			event,
		});
	}

	/**
	 * Walks to an occurrence's card once its chapter is on the page: the way
	 * the table reaches an unresolved occurrence, whose card is pinned at the
	 * head of the chapter's rail and whose passage is nowhere to flash.
	 */
	async revealOccurrenceCard(path: string, occurrenceId: string): Promise<void> {
		await this.revealPinnedCard(path, (rail) => rail.cardForOccurrence(occurrenceId));
	}

	/** The same walk to a revision's card, which a conflict pins the same way. */
	async revealRevisionCard(path: string, revisionId: string): Promise<void> {
		await this.revealPinnedCard(path, (rail) => rail.cardFor(revisionId));
	}

	/**
	 * Waits for the chapter to mount, then walks to the card the rail names.
	 * The stream may still be opening, so the chapter is given a moment to
	 * arrive before the reveal gives up quietly.
	 */
	private async revealPinnedCard(
		path: string,
		cardAt: (rail: RevisionRail) => HTMLElement | null,
	): Promise<void> {
		const win = this.contentEl.win;
		const beat = (): Promise<void> =>
			new Promise((resolve) => win.setTimeout(resolve, 100));
		for (let waited = 0; !this.mounted.has(path) && waited < 20; waited += 1) {
			await beat();
		}
		if (!this.mounted.has(path)) return;
		// A tight pane holds the card the jump lands on back: the sidebar
		// shows it instead, opened first so that the name the jump leaves
		// finds a column with a layout to scroll in (a drawer put away has
		// none).
		if (this.contentEl.hasClass('is-revision-tight')) {
			await this.host.openMarginCards();
		}
		await this.jumpToCard(path, cardAt);
	}

	/**
	 * Brings one mention onto the screen and flashes it: the tracking pane's
	 * jump. The stream may still be opening, so the segment and its dress
	 * are each given a moment to arrive before the reveal gives up quietly.
	 */
	async revealMention(path: string, from: number, to: number): Promise<void> {
		const win = this.contentEl.win;
		const beat = (): Promise<void> =>
			new Promise((resolve) => win.setTimeout(resolve, 100));
		for (let waited = 0; !this.mounted.has(path) && waited < 20; waited += 1) {
			await beat();
		}
		const entry = this.mounted.get(path);
		if (entry === undefined) return;
		await this.revealSegment(path);
		for (let waited = 0; entry.mentions === null && waited < 10; waited += 1) {
			await beat();
		}
		const index =
			entry.mentions?.marks.findIndex(
				(mark) => mark.from === from && mark.to === to,
			) ?? -1;
		let el: HTMLElement | null = null;
		if (index >= 0) {
			const dressed = entry.bodyEl.querySelector(
				`[data-snowflake-method-mention="${String(index)}"]`,
			);
			if (dressed instanceof HTMLElement) el = dressed;
		}
		// The mode may not be dressing this occurrence at all: a linked
		// mention under "unlinked", everything under "off". The pane's list
		// does not narrow with the mode, so the reveal plants a locator of
		// its own where none stands, and takes it back out after the flash.
		// `revealSegment` above put any editor away, so the note reads here.
		let planted: HTMLElement[] = [];
		if (el === null) {
			const rendered = entry.bodyEl.querySelector(
				'.snowflake-method-segment-rendered',
			);
			if (rendered instanceof HTMLElement) {
				const body = entry.pending ?? entry.text.body;
				const stub: MentionMark = {
					from,
					to,
					classes: 'snowflake-method-mention is-recall-target',
					occurrence: {
						type: 'entity',
						path,
						from,
						to,
						matchedText: body.slice(from, to),
						resolution: 'unique',
						resolvedMemberPath: null,
						candidates: [],
					},
				};
				applyMentionMarks(rendered, projectMentionMarks(body, [stub]));
				// A stretch crossing emphasis, a link or a dressed mention
				// wraps as several pieces: every one flashes, and every one
				// comes back out -- a piece left behind would stand dressed
				// forever and answer clicks as a mention it is not.
				planted = Array.from(
					rendered.querySelectorAll('span.is-recall-target'),
				).filter((piece): piece is HTMLElement =>
					piece.instanceOf(HTMLElement),
				);
				for (const piece of planted) {
					// Off the menus' index space: a locator is not a mention.
					piece.setAttribute('data-snowflake-method-mention', '-1');
				}
				el = planted[0] ?? null;
			}
		}
		if (el === null) return;
		el.scrollIntoView({ block: 'center' });
		const flashed = planted.length > 0 ? planted : [el];
		for (const piece of flashed) piece.addClass('is-recalled');
		win.setTimeout(() => {
			for (const piece of flashed) piece.removeClass('is-recalled');
			for (const piece of planted) {
				const parent = piece.parentElement;
				piece.replaceWith(...Array.from(piece.childNodes));
				parent?.normalize();
			}
		}, 900);
	}

	/**
	 * Holds what the reader is looking at through a change that reshapes
	 * every note: the caret line while a note is being written in and that
	 * line is on the page, else the block at the top of the page — a
	 * paragraph, a heading, an editor line — and failing both, the note
	 * straddling the top. All three corrections go through `scrollBy`, so a
	 * page that shrank grows the room it needs: the note straddling the top
	 * used to be pinned by `holdPosition`, which writes `scrollTop` straight
	 * and cannot, so a reader at the end of the manuscript who made the text
	 * smaller watched the note slide down the page anyway.
	 */
	private holdView(): () => void {
		const stream = this.streamEl;
		if (stream === null) return () => undefined;
		const box = stream.getBoundingClientRect();
		const editing =
			this.editingPath === null ? undefined : this.mounted.get(this.editingPath);
		const editor = editing?.editor ?? null;
		const band = editor?.caretBand() ?? null;
		if (editor !== null && band !== null && band.top >= box.top && band.bottom <= box.bottom) {
			const was = band.top;
			return () => {
				const now = editor.caretBand()?.top ?? null;
				if (now === null) return;
				const delta = now - was;
				if (Math.abs(delta) < 1) return;
				this.scrollBy(delta);
			};
		}
		const anchor = this.blockAtTop(stream, box) ?? this.noteAtTop(box);
		if (anchor === null) return () => undefined;
		const was = anchor.getBoundingClientRect().top;
		return () => {
			if (!anchor.isConnected) return;
			const delta = anchor.getBoundingClientRect().top - was;
			if (Math.abs(delta) < 1) return;
			this.scrollBy(delta);
		};
	}

	/**
	 * Holds the reader's place across a note going back to prose.
	 *
	 * `holdPosition` pins the top of the note straddling the top of the page,
	 * which is the right anchor when the note that changed is somewhere else --
	 * and no anchor at all when it is this one. A reader a page into a chapter
	 * has that chapter's top far above them, fixed, moving not at all while the
	 * prose around them reflows by however much the two layouts disagree; the
	 * hold then measured no movement and corrected nothing. Measured on a
	 * chapter set at two lines: the paragraph under the reader's eye left the
	 * page entirely, two thousand two hundred pixels down.
	 *
	 * Nothing in the DOM survives the swap to be held on to -- the editor's
	 * lines are destroyed and the page's blocks built fresh -- so the anchor is
	 * the text itself, the one thing both halves agree on. The words at the top
	 * of the page are asked for as a place in the file, and after the swap that
	 * place is found again in the rendered prose. This is `seek` in reverse,
	 * and the same projection answers both.
	 */
	private holdProse(path: string): (() => void) | null {
		const stream = this.streamEl;
		const entry = this.mounted.get(path);
		const editor = entry?.editor ?? null;
		if (stream === null || entry === undefined || editor === null) return null;
		const edge = stream.getBoundingClientRect().top;
		const note = entry.el.getBoundingClientRect();
		// Only while the reader is inside this note. Above it or below it the
		// note's own top is the honest anchor, and `holdPosition` has it.
		if (note.top >= edge || note.bottom <= edge) return null;
		const place = editor.place(edge);
		if (place === null) return null;
		const projected = projectedIndexAt(entry.pending ?? entry.text.body, place.at);
		if (projected === null) return null;
		const was = place.top;
		return () => {
			if (!entry.el.isConnected) return;
			const rendered = entry.bodyEl.querySelector(
				'.snowflake-method-segment-rendered',
			);
			if (!(rendered instanceof HTMLElement)) return;
			const now = this.proseTopAt(rendered, projected);
			if (now === null) return;
			const delta = now - was;
			if (Math.abs(delta) < 1) return;
			this.scrollBy(delta);
		};
	}

	/**
	 * Where the projection's nth surviving character sits on the rendered page.
	 *
	 * The projection drops whitespace and keeps everything the page shows, so
	 * counting the rendered text the same way walks the two in step. A range
	 * around the character answers where it is, which is finer than the block
	 * holding it and costs no more.
	 */
	private proseTopAt(rendered: HTMLElement, projected: number): number | null {
		const doc = rendered.ownerDocument;
		const walker = doc.createTreeWalker(rendered, NodeFilter.SHOW_TEXT);
		let seen = 0;
		for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
			const text = node.nodeValue ?? '';
			for (let index = 0; index < text.length; index += 1) {
				if (/\s/u.test(text.charAt(index))) continue;
				if (seen === projected) {
					const range = doc.createRange();
					range.setStart(node, index);
					range.setEnd(node, index + 1);
					const box = range.getBoundingClientRect();
					return box.height === 0 ? null : box.top;
				}
				seen += 1;
			}
		}
		return null;
	}

	/**
	 * The note straddling the top of the page, for when no finer block answers.
	 * The same pick `holdPosition` makes, handed back as an element so the
	 * caller can hold it the way it holds the other two.
	 */
	private noteAtTop(box: DOMRect): HTMLElement | null {
		return (
			[...this.mounted.values()]
				.map((entry) => ({ el: entry.el, seen: entry.el.getBoundingClientRect() }))
				.filter((held) => held.seen.bottom > box.top)
				.sort((left, right) => left.seen.top - right.seen.top)[0]?.el ?? null
		);
	}

	/**
	 * The block standing at the top of the page, probed in the middle of the
	 * column a little below the sticky header and then further down, past a
	 * boundary or a gap the first probe may have landed in.
	 */
	private blockAtTop(stream: HTMLElement, box: DOMRect): Element | null {
		const doc = stream.ownerDocument;
		const x = box.left + box.width / 2;
		for (const down of [64, 96, 128, 176]) {
			// Everything under the point rather than only the topmost thing.
			// The typography popover is parented to the body and stands over
			// this very column -- it is opened from a button above it, and it
			// is the change it makes that asks for this hold -- so a single hit
			// test answered with the panel, found no block under any of the
			// four probes, and quietly gave up the fine hold every time the
			// dress was changed while reading. Any other overlay, a notice or a
			// hover preview, blinded it the same way.
			for (const hit of doc.elementsFromPoint(x, box.top + down)) {
				const block = hit.closest(
					'.snowflake-method-segment-rendered > *, .cm-line',
				);
				if (block !== null && stream.contains(block)) return block;
			}
		}
		return null;
	}

	/**
	 * Replays a hold now and on every frame for a short while, all of it
	 * counted as the view's own scrolling. One change of dress at a time: a
	 * newer one takes the page over and this one stands down.
	 */
	private settleLook(hold: () => void): void {
		const win = this.contentEl.win;
		const token = {};
		this.settlingLook = token;
		void this.quietly(
			() =>
				new Promise<void>((resolve) => {
					const started = win.performance.now();
					const again = (): void => {
						if (this.settlingLook !== token) {
							resolve();
							return;
						}
						hold();
						if (win.performance.now() - started < LOOK_SETTLING_MS) {
							win.requestAnimationFrame(again);
							return;
						}
						this.settlingLook = null;
						this.settleTail();
						resolve();
					};
					hold();
					win.requestAnimationFrame(again);
				}),
		);
	}

	private async mountSegment(path: string): Promise<void> {
		const stream = this.streamEl;
		const segment = this.model?.segments.find(
			(candidate) => candidate.path === path,
		);
		if (stream === null || segment === undefined) return;

		let text: ManuscriptSegmentText;
		try {
			text = await this.host.readManuscriptSegment(path);
		} catch (error) {
			this.showError(error);
			return;
		}

		const el = stream.createDiv({ cls: 'snowflake-method-segment' });
		el.dataset.path = path;
		this.renderSegmentHeader(el, segment);
		const bodyEl = el.createDiv({
			cls: 'snowflake-method-segment-body snowflake-method-two-faces',
		});
		const entry: MountedSegment = {
			path,
			el,
			bodyEl,
			text,
			editor: null,
			pending: null,
			mentions: null,
			rail: null,
			railModel: null,
			railCallbacks: null,
			milestoneTotal: null,
		};
		this.mounted.set(path, entry);
		await this.renderSegmentBody(entry);
		this.renderSegmentMenu(el, segment);
		this.renderBoundary(el, { after: segment.path });
	}

	private renderSegmentHeader(
		el: HTMLElement,
		segment: ManuscriptSegmentViewModel,
	): HTMLElement {
		const settings = this.host.manuscriptWindowSettings();
		const header = el.createDiv({ cls: 'snowflake-method-segment-header' });
		// The path rather than the name: the name is almost always the heading
		// the author has already written a line below it, and saying it twice
		// tells them nothing. Where the note actually is, they cannot see.
		if (settings.showPath) {
			setTooltip(
				header.createSpan({
					cls: 'snowflake-method-segment-path',
					text: segment.path,
				}),
				segment.path,
			);
		}
		if (settings.showSequence) {
			header.createSpan({
				cls: 'snowflake-method-segment-sequence',
				text: String(segment.sequence),
			});
		}
		const actions = header.createDiv({
			cls: 'snowflake-method-segment-actions',
		});
		// Not offered on a note that cannot be written in, because pressing it
		// would do nothing: activateSegment turns a read-only segment away.
		if (this.model?.readOnly !== true && !segment.readOnly) {
			const write = actions.createEl('button', {
				// `view-action` alongside `clickable-icon` for the size Obsidian gives
				// the same button in a note's own header: 28 by 24, on a 16px icon.
				cls: 'clickable-icon view-action snowflake-method-segment-write',
				attr: { type: 'button' },
			});
			this.dressWriteToggle(write, this.editingPath === segment.path);
			write.addEventListener('click', (event) => {
				event.stopPropagation();
				void this.toggleSegment(segment.path).catch((error: unknown) => {
					this.showError(error);
				});
			});
		}
		// This note as plain text: onto the clipboard, or into a file. Reads,
		// both of them, so a note that cannot be written in still offers them.
		const copy = actions.createEl('button', {
			cls: 'clickable-icon view-action snowflake-method-segment-copy',
			attr: { type: 'button' },
		});
		setIcon(copy, 'copy');
		setTooltip(copy, this.t('manuscript.copyNote'));
		copy.addEventListener('click', (event) => {
			event.stopPropagation();
			void this.copySegment(segment.path).catch((error: unknown) => {
				this.showError(error);
			});
		});
		const exporter = actions.createEl('button', {
			cls: 'clickable-icon view-action snowflake-method-segment-export',
			attr: { type: 'button' },
		});
		setIcon(exporter, 'file-down');
		setTooltip(exporter, this.t('manuscript.exportNote'));
		exporter.addEventListener('click', (event) => {
			event.stopPropagation();
			void this.exportSegment(segment.path).catch((error: unknown) => {
				this.showError(error);
			});
		});
		const open = actions.createEl('button', {
			cls: 'clickable-icon view-action snowflake-method-segment-open',
			attr: { type: 'button' },
		});
		setIcon(open, 'file-text');
		// Obsidian's own tooltip rather than the browser's: its header buttons
		// carry an aria-label and no title, and setting both shows two.
		setTooltip(open, this.t('manuscript.openNote'));
		open.addEventListener('click', (event) => {
			event.stopPropagation();
			void this.host.openManagedFile(segment.path).catch((error: unknown) => {
				this.showError(error);
			});
		});
		return header;
	}

	/**
	 * One writing-mode button on the toolbar. The modes are the author's
	 * rather than any note's, so pressing one turns every stream at once.
	 * The typewriter button is a switch; the focus button walks the levels,
	 * one press deeper each time and off again past the deepest.
	 */
	private renderModeToggle(
		bar: HTMLElement,
		mode: 'typewriter' | 'focus',
	): void {
		const toggle = bar.createEl('button', {
			cls: 'clickable-icon snowflake-method-toolbar-button snowflake-method-mode-toggle',
			attr: { type: 'button' },
		});
		// Named as a note's bar names it: in solo it is the one button of
		// the bar left showing, since it is the way back out.
		if (mode === 'focus') toggle.addClass('snowflake-method-toolbar-focus');
		// Like the other toolbar buttons: pressing it must not lift the caret
		// out of whichever editor is holding it.
		wireCaretKeepingPress(toggle, () => {
			void this.host.toggleManuscriptMode(mode).catch((error: unknown) => {
				this.showError(error);
			});
		});
		this.modeToggles[mode] = toggle;
		this.paintModeToggle(mode);
	}

	/** The button's face redrawn from the settings: lit while on, and the
	 *  tooltip telling the state it holds and the state a press brings. */
	private paintModeToggle(mode: 'typewriter' | 'focus'): void {
		const toggle = this.modeToggles[mode];
		if (toggle === undefined || !toggle.isConnected) return;
		const settings = this.host.manuscriptWindowSettings();
		if (mode === 'typewriter') {
			const on = settings.typewriter;
			toggle.toggleClass('is-active', on);
			const state = this.t(
				on ? 'manuscript.typewriterOn' : 'manuscript.typewriterOff',
			);
			const then = this.t(
				on ? 'manuscript.modeTurnOff' : 'manuscript.modeTurnOn',
			);
			setTooltip(toggle, `${state}\n${then}`);
			setIcon(toggle, 'align-vertical-space-around');
		} else {
			const level = settings.focusLevel;
			toggle.toggleClass('is-active', level !== 'off');
			const state = this.t(`manuscript.focusLevel.${level}`);
			const then = this.t(`manuscript.focusNext.${nextFocusLevel(level, { solo: !isMobileDevice() })}`);
			setTooltip(toggle, `${state}\n${then}`);
			setIcon(toggle, 'focus');
		}
	}

	/**
	 * Starts or stops writing in one note.
	 *
	 * Clicking the prose has always been the way in. This is the way back out,
	 * which until now there was none of: an editor stayed mounted until the
	 * author clicked into some other note or the window let go of this one.
	 */
	private async toggleSegment(path: string): Promise<void> {
		if (this.editingPath === path) await this.deactivateSegment();
		else await this.activateSegment(path);
	}

	/** Whether some note is being written in right now. */
	isEditing(): boolean {
		return this.editingPath !== null;
	}

	/**
	 * Puts the note being written in back to prose, from the keyboard or
	 * the palette. Nothing while reading: the way into an editor is a click
	 * on the words, which is the one way that keeps them under the pointer.
	 * Public because the command palette and the view's own key scope both
	 * reach for it.
	 */
	async stopEditing(): Promise<void> {
		if (this.editingPath !== null) await this.deactivateSegment();
	}

	/**
	 * Says which way the toggle would go, in its icon and in its tooltip.
	 *
	 * Worded as Obsidian words the same toggle on a note of its own — where the
	 * view is now, then what pressing it would do — so an author reads one
	 * sentence in both places rather than two dialects of the same idea.
	 */
	private dressWriteToggle(el: HTMLElement, editing: boolean): void {
		// Two sentences on two lines, the way Obsidian's own tooltip reads.
		const where = this.t(
			editing ? 'manuscript.nowEditing' : 'manuscript.nowReading',
		);
		const then = this.t(
			editing ? 'manuscript.clickToRead' : 'manuscript.clickToEdit',
		);
		setTooltip(el, `${where}\n${then}`);
		// The pencil and the open book Obsidian uses on its own reading toggle.
		setIcon(el, editing ? 'book-open' : 'pencil');
	}

	/** Re-dresses every toggle after the note being written in has changed. */
	private refreshWriteToggles(): void {
		for (const entry of this.mounted.values()) {
			const toggle = entry.el.querySelector<HTMLElement>(
				'.snowflake-method-segment-write',
			);
			if (toggle !== null) {
				this.dressWriteToggle(toggle, this.editingPath === entry.path);
			}
		}
	}

	private async renderSegmentBody(entry: MountedSegment): Promise<void> {
		entry.bodyEl.empty();
		entry.bodyEl.removeClass('is-editing');
		// The DOM the old dress was applied to is gone with the emptying.
		entry.mentions = null;
		const rendered = entry.bodyEl.createDiv({
			cls: 'snowflake-method-segment-rendered markdown-rendered',
		});
		await MarkdownRenderer.render(
			this.app,
			entry.pending ?? entry.text.body,
			rendered,
			entry.path,
			this,
		);
		// The find bar's matches go on at once, ahead of the dress, which
		// takes them off and lays them back inside its own marks.
		if (this.search.isActive()) this.paintSearch(entry);
		this.dressRenderedSoon(entry);
		rendered.addEventListener('click', (event) => {
			// An unlinked mention wears the pointer cursor, and a click on it
			// asks what to do about it rather than opening the editor: that
			// is the one affordance the highlight adds to reading.
			const mention =
				(event.target as HTMLElement | null)?.closest(
					'span.snowflake-method-mention.is-unlinked',
				) ?? null;
			if (mention instanceof HTMLElement) {
				event.preventDefault();
				this.openRenderedMentionMenu(entry, mention, event);
				return;
			}
			// A link inside the prose is a link, not an invitation to edit —
			// and an internal one is this view's to open, because a rendered
			// div outside a Markdown view has nobody else answering it.
			const anchor = (event.target as HTMLElement | null)?.closest('a') ?? null;
			if (anchor !== null) {
				if (anchor.classList.contains('internal-link')) {
					event.preventDefault();
					const linktext =
						anchor.getAttribute('data-href') ??
						anchor.getAttribute('href') ??
						'';
					if (linktext.length > 0) {
						void this.app.workspace
							.openLinkText(linktext, entry.path, Keymap.isModEvent(event))
							.catch((error: unknown) => {
								this.showError(error);
							});
					}
				}
				return;
			}
			void this.activateSegment(entry.path, clickedWords(event, '.snowflake-method-segment-rendered')).catch(
				(error: unknown) => {
					this.showError(error);
				},
			);
		});
		rendered.addEventListener('mouseover', (event) => {
			const anchor =
				(event.target as HTMLElement | null)?.closest('a.internal-link') ??
				null;
			if (anchor === null) return;
			const linktext =
				anchor.getAttribute('data-href') ?? anchor.getAttribute('href') ?? '';
			if (linktext.length === 0) return;
			this.app.workspace.trigger('hover-link', {
				event,
				source: MANUSCRIPT_READING_HOVER_SOURCE,
				hoverParent: this,
				targetEl: anchor,
				linktext,
				sourcePath: entry.path,
			});
		});
	}

	/**
	 * Puts an editor where the rendered text was, having first put the segment
	 * that had one back to rendered. One editor at a time is what the stable
	 * backend offers; the swap is where that has to be honoured.
	 */
	private activateSegment(
		path: string,
		clicked?: ClickedWords,
		arriving?: 'start' | 'end',
		crossing?: CrossingHold,
		caret?: { from: number; to: number },
	): Promise<void> {
		// One at a time. The swap awaits a save and then a re-render of the note
		// being left, and for most of that stretch `editingPath` is already null
		// -- so a second click arriving inside it passed the guard below, mounted
		// a second editor, and left the first one live and unreachable: still
		// taking text, still saving it, still scrolling the page, and beyond the
		// reach of the toolbar or of stopping. Queued rather than refused,
		// because the click that arrives mid-swap is a real one and the author
		// means it.
		const run = this.editing
			.catch(() => undefined)
			.then(() =>
				this.activateSegmentNow(path, clicked, arriving, crossing, caret),
			);
		this.editing = run.catch(() => undefined);
		return run;
	}

	private async activateSegmentNow(
		path: string,
		clicked?: ClickedWords,
		arriving?: 'start' | 'end',
		crossing?: CrossingHold,
		caret?: { from: number; to: number },
	): Promise<void> {
		if (this.editingPath === path) {
			this.backend.focus(path);
			return;
		}
		if (this.model?.readOnly === true) return;
		const entry = this.mounted.get(path);
		if (entry === undefined || entry.text.readOnly) return;

		await this.deactivateSegment();

		// An editor is not the height of the prose it replaces, so everything
		// below this note moves, and if the note itself is below the reader then
		// so does the note. Held across the swap and let go of before the caret is
		// placed, because placing it is the one move that was asked for. An
		// arrival by arrow key holds the rule being crossed instead: the
		// author's eyes are on it, and the general hold pins some other note's
		// top and lets the crossing drift by the whole disagreement between
		// the two layouts.
		const pin = crossing === undefined ? undefined : this.holdCrossing(crossing);
		const restore = pin ?? this.holdPosition();

		entry.bodyEl.empty();
		entry.bodyEl.addClass('is-editing');
		// Pairing preferences are baked into the mount, so a settings change
		// reaches the author the next time a note opens for editing.
		const pairing = this.host.manuscriptWindowSettings();
		entry.editor = await this.backend.mount(
			{
				path,
				body: entry.pending ?? entry.text.body,
				readOnly: false,
				autoPairBrackets: pairing.autoPairBrackets,
				autoPairMarkdown: pairing.autoPairMarkdown,
			},
			entry.bodyEl,
			{
				onChange: (changed, body, map) => {
					const target = this.mounted.get(changed);
					if (target === undefined) return;
					target.pending = body;
					this.scheduleSave();
					this.host.manuscriptWritingChanged();
					this.host.manuscriptSegmentEdited(changed, body);
					this.search.noteEdited(changed, map);
				},
				onSelectionChange: (inPath, selectedText) => {
					this.followCaret(inPath);
					if (inPath !== this.editingPath) return;
					if (this.editingSelection === selectedText) return;
					this.editingSelection = selectedText;
					this.host.manuscriptWritingChanged();
				},
				onBlur: () => {
					void this.flushPendingSave().catch((error: unknown) => {
						this.showError(error);
					});
				},
				onToggleReading: (read) => {
					void this.toggleSegment(read).catch((error: unknown) => {
						this.showError(error);
					});
				},
				wikilinkTargets: () => this.wikilinkTargetsFeed(),
				mentionMarks: (inPath, body) => this.editorMentionMarks(inPath, body),
				enterParagraph: () => this.host.manuscriptWindowSettings().enterParagraph,
				onLinkHover: (hoveredPath, event, targetEl, linktext) => {
					// The core Page preview plugin reads this source's own
					// modifier setting, so the editor asks for ctrl or cmd
					// unless the author changes it there.
					this.app.workspace.trigger('hover-link', {
						event,
						source: MANUSCRIPT_EDITING_HOVER_SOURCE,
						hoverParent: this,
						targetEl,
						linktext,
						sourcePath: hoveredPath,
					});
				},
				onCaretMove: (moved) => {
					if (!this.host.manuscriptWindowSettings().typewriter) return;
					const target = this.mounted.get(moved);
					if (target !== undefined) this.recentreCaret(target);
				},
				onCaretLeave: (from, edge) => {
					void this.slipInto(from, edge).catch((error: unknown) => {
						this.showError(error);
					});
				},
				onCaretShow: (shown, top, bottom) => {
					this.showCaret(shown, top, bottom);
				},
				onGeometryChange: (moved) => {
					this.scheduleSegmentRailSync(moved);
				},
			},
		);
		this.editingPath = path;
		// An editor mounted from a parked state comes back with its old
		// selection and says nothing of it, so what stands selected is asked.
		// The write toggle to prose and back is one way there, and the count
		// would read the whole note over the words selected.
		this.editingSelection = entry.editor.selectedText();
		this.host.manuscriptWritingChanged();
		this.refreshWriteToggles();
		this.refreshToolbar();
		// The editor asked for its marks at mount, before the feed had
		// necessarily answered; asked again the moment it has.
		this.primeEditorMentions(entry);
		if (this.search.isActive()) this.paintSearch(entry);
		// Focus fades only while something is being written, and only around the
		// note it is written in. Classes, so that starting to write moves nothing.
		this.streamEl?.addClass('is-writing');
		this.contentsMargin?.addClass('is-writing');
		entry.el.addClass('is-writing');
		this.remember(path);
		restore();
		// The wheel goes with the author into the chapter they write in.
		this.syncContents();
		// The words the author clicked go back under the pointer, and the caret
		// goes into them. Holding the note still is not enough: the source of a
		// line is not the height of the line, so everything after the first
		// heading has moved even though the note itself has not.
		if (clicked !== undefined) this.putBack(entry, clicked);
		// An arrival by arrow key: the caret goes to the edge the author walked
		// in over, before focus can scroll to anywhere else.
		if (arriving !== undefined) entry.editor.enter(arriving);
		// A note taken down to be renamed and put up again: the caret goes
		// back where the author had it.
		if (caret !== undefined) entry.editor.select(caret.from, caret.to);
		// Focused last, because focusing an editor scrolls its caret into view and
		// would otherwise be the final word on where the reader ends up.
		this.puttingBack = clicked !== undefined;
		this.walkingIn = arriving !== undefined;
		// The first editor-era card sync, a beat after the swap: precise
		// where the editor has laid out, held in place where it has not.
		this.scheduleSegmentRailSync(path);
		entry.editor.focus();
		if (clicked !== undefined) this.keepPuttingBack(entry, clicked);
		if (arriving !== undefined) {
			this.keepRevealing(path, {
				pin,
				// The page scrolled for the band carries the crossing with it:
				// the pin's target moves by the same distance, in the same
				// breath.
				follow:
					crossing === undefined
						? undefined
						: (delta) => {
								crossing.was -= delta;
							},
			});
		}
	}

	/**
	 * Walks the caret over the rule between two notes.
	 *
	 * An arrow pressed with nowhere left to go inside a note means the author
	 * is going on reading the book, and the book continues next door: the
	 * previous note is entered at its end, the next at its start. The first
	 * and last notes have one edge that leads nowhere, and an arrow against
	 * those stays put.
	 */
	private async slipInto(
		path: string,
		edge: 'start' | 'end',
	): Promise<void> {
		const segments = this.model?.segments ?? [];
		const index = segments.findIndex((segment) => segment.path === path);
		if (index === -1) return;
		const neighbour = segments[edge === 'end' ? index + 1 : index - 1];
		if (neighbour === undefined) return;
		// The author's eyes are at the rule being crossed — the departing
		// note's edge. Both notes change height on the way over, one editor
		// coming down and another going up, so where that rule sits is
		// remembered from before either swap and put back after. Without it
		// the page lurched by however much the two layouts disagreed.
		const from = this.mounted.get(path);
		const side = edge === 'start' ? ('top' as const) : ('bottom' as const);
		const crossing =
			from === undefined
				? undefined
				: { el: from.el, side, was: from.el.getBoundingClientRect()[side] };
		// A neighbour the window has let go of has to be brought back before it
		// can be written in.
		if (!this.mounted.has(neighbour.path)) {
			this.activePath = neighbour.path;
			await this.applyWindow();
		}
		await this.activateSegment(
			neighbour.path,
			undefined,
			edge === 'end' ? 'start' : 'end',
			crossing,
		);
	}

	/**
	 * Puts the words back on each of the next few frames, while the editor is
	 * still working out how tall it is.
	 *
	 * A CodeMirror only just built estimates the height of every line it has not
	 * laid out yet, and replaces those estimates over the frames that follow.
	 * Measured on a chapter of two thousand words: it agreed with the page for
	 * two frames and then grew by 72px on the third, taking the words 54px down
	 * with it. Asking again is a search of the text and one measurement, and it
	 * is over inside a tenth of a second — long before an author can have typed
	 * anything, and it stops the moment they do.
	 */
	private keepPuttingBack(entry: MountedSegment, clicked: ClickedWords): void {
		const win = this.contentEl.win;
		const untouched = entry.pending;
		let frames = 0;
		// The rail declined every sync while the page was being held; the
		// last frame lets it have its turn.
		const settled = (): void => {
			this.puttingBack = false;
			this.scheduleSegmentRailSync(entry.path);
		};
		const again = (): void => {
			if (this.editingPath !== entry.path || entry.pending !== untouched) {
				settled();
				return;
			}
			this.putBack(entry, clicked);
			frames += 1;
			if (frames < SETTLING_FRAMES) win.requestAnimationFrame(again);
			else settled();
		};
		win.requestAnimationFrame(again);
	}

	/**
	 * Scrolls the words a click landed on back to where they stood: the top
	 * of their row, so the row lands where the rendered row was, not a glyph
	 * lower at the pointer's own height.
	 */
	private putBack(entry: MountedSegment, clicked: ClickedWords): void {
		const stream = this.streamEl;
		const gone = entry.editor?.seek(
			clicked.passage,
			clicked.lead,
			{ rowTop: clicked.rowTop, pointerY: clicked.screenY },
			clicked.near,
			clicked.side,
		);
		if (stream === null || gone === null || gone === undefined || gone === 0) {
			return;
		}
		// Counted as the view's own, because it is: answering it as the reader's
		// would pick whichever note the reading line happened to land on and set
		// the whole window sliding.
		void this.quietly(() => {
			stream.scrollTop += gone;
		});
	}

	/**
	 * Holds the line being written at the middle of the page.
	 *
	 * The line stays and the page moves: each time the author moves the caret,
	 * the stream is scrolled by however far that line has drifted from the
	 * anchor. The caret's row is centred there, its middle on the page's, as
	 * an editor of Obsidian's own centres it under the same mode: a note open
	 * beside the stream holds its line at the same height. Near the very top
	 * of the book the page cannot scroll above its first line and the caret
	 * rides high; near the end, the room below the last note is grown so
	 * there is always page left to bring up — the same spacer `settleTail`
	 * keeps, which refuses to shrink under anyone standing in it.
	 */
	private recentreCaret(entry: MountedSegment): boolean {
		const stream = this.streamEl;
		const band = entry.editor?.caretBand() ?? null;
		if (stream === null || band === null) return false;
		const anchor =
			stream.getBoundingClientRect().top + stream.clientHeight / 2;
		const delta = (band.top + band.bottom) / 2 - anchor;
		if (Math.abs(delta) < 1) return false;
		this.scrollBy(delta);
		return true;
	}

	/**
	 * Brings the caret line into view, and no further.
	 *
	 * A caret already on the page is left exactly where it is — an arrow key
	 * moving one line must not move the page at all. One off the page is
	 * brought back: to the middle under typewriter scrolling, which holds
	 * lines to the middle anyway, and otherwise just inside the nearer edge.
	 * Counted as the view's own move; the editor's own answer scrolled by a
	 * reckoning the sliding window had already invalidated, which could throw
	 * the reader across several notes. The numbers may be the editor's
	 * estimate for a line it has not laid out, and the landing itself shifts
	 * notes in and out of the window, so any move is settled afterwards
	 * against measured ground.
	 */
	private showCaret(path: string, top: number, bottom: number): void {
		if (this.puttingBack || this.walkingIn) return;
		// The band is the whole wrapped line, not the caret's own row: the
		// scroll handler may not read layout, so this is as fine an answer as
		// it can give. A paragraph of several rows is therefore three cases,
		// not two. Wholly on the page, the caret is too, and nothing moves --
		// the common one, and it costs nothing. Wholly off it, the caret is
		// off with it and the rough correction is right. Straddling an edge,
		// the caret may be perfectly visible on a middle row, and correcting
		// off the paragraph's far edge would haul the page to its first row on
		// every keystroke -- so no rough move is made at all, and the measured
		// caret settles it over the frames that follow.
		const stream = this.streamEl;
		if (stream === null) return;
		const rect = stream.getBoundingClientRect();
		const upper = rect.top + 56;
		const lower = rect.bottom - 32;
		if (top >= upper && bottom <= lower) return;
		if (bottom > upper && top < lower) {
			this.keepRevealing(path);
			return;
		}
		if (this.revealCaret(top, bottom) !== 0) this.keepRevealing(path);
	}

	/** One correction from the given caret band; says how far it moved the page. */
	private revealCaret(top: number, bottom: number): number {
		const stream = this.streamEl;
		if (stream === null) return 0;
		const rect = stream.getBoundingClientRect();
		// Room for the sticky header above, a line's worth of company below.
		const upper = rect.top + 56;
		const lower = rect.bottom - 32;
		if (top >= upper && bottom <= lower) return 0;
		const delta = this.host.manuscriptWindowSettings().typewriter
			? (top + bottom) / 2 - (rect.top + stream.clientHeight / 2)
			: top < upper
				? top - upper
				: bottom - lower;
		this.scrollBy(delta);
		return delta;
	}

	/**
	 * Settles a landing over the frames the editor spends measuring itself.
	 *
	 * A CodeMirror only just built estimates the heights of lines it has not
	 * laid out and replaces the estimates over the frames that follow —
	 * `keepPuttingBack` re-seeks a click for the same reason. Here it is the
	 * caret being held to its place: the middle under typewriter scrolling,
	 * on the page at all otherwise. An arrow-key arrival passes the crossing
	 * pin, which is re-laid each frame so the rule the author walked over
	 * stays put while the heights firm up around it — and an arrival holds on
	 * until the layout has been still for a few frames, because a chapter of
	 * two thousand words keeps revising its heights long after a short one
	 * has settled. Handed back the moment the author moves the caret again —
	 * from then on it is their walk, not this landing.
	 */
	private keepRevealing(
		path: string,
		arrival?: {
			pin: (() => boolean) | undefined;
			follow: ((delta: number) => void) | undefined;
		},
	): void {
		const win = this.contentEl.win;
		const arrived = this.mounted.get(path)?.editor?.cursor() ?? null;
		let frames = 0;
		const done = (): void => {
			if (arrival === undefined) return;
			this.walkingIn = false;
			// As after a click's settling: the rail waited, and is asked now.
			this.scheduleSegmentRailSync(path);
		};
		const again = (): void => {
			const entry = this.mounted.get(path);
			if (
				this.editingPath !== path ||
				entry === undefined ||
				entry.editor === null ||
				(arrived !== null && entry.editor.cursor() !== arrived)
			) {
				done();
				return;
			}
			// An arrival holds through every scroll it did not make. Its own
			// big correction can read as a reader's scroll once the quiet
			// window has closed, and the machinery that answers a reader —
			// sliding the window, holding some other note's top — is exactly
			// what this hold exists to out-wait. The author is heard through
			// the caret alone: any keystroke ends the hold at the top of the
			// next frame.
			if (this.host.manuscriptWindowSettings().typewriter) {
				this.recentreCaret(entry);
			} else {
				arrival?.pin?.();
				const band = entry.editor.caretBand();
				if (band !== null) {
					// Where the pin and the band disagree — a caret landing
					// under the sticky header — the band wins once, and the
					// pin's target moves with the page rather than fighting
					// the same fight every frame.
					const gave = this.revealCaret(band.top, band.bottom);
					if (gave !== 0) arrival?.follow?.(gave);
				}
			}
			frames += 1;
			const term = arrival === undefined ? SETTLING_FRAMES : ARRIVAL_FRAMES;
			if (frames >= term) done();
			else win.requestAnimationFrame(again);
		};
		win.requestAnimationFrame(again);
	}

	/**
	 * The view's own scroll by a distance, growing the tail spacer when the
	 * page would run out before the distance is covered. Quiet unless told
	 * otherwise: the find bar's moves are the reader's own, and the window
	 * slides along after them.
	 */
	private scrollBy(delta: number, quiet = true): void {
		const stream = this.streamEl;
		if (stream === null) return;
		const wanted = stream.scrollTop + delta;
		const short = Math.ceil(
			wanted - (stream.scrollHeight - stream.clientHeight),
		);
		if (short > 0) {
			this.tail += short;
			stream.style.setProperty(
				'--snowflake-method-manuscript-tail',
				`${String(this.tail)}px`,
			);
		}
		if (!quiet) {
			stream.scrollTop = wanted;
			return;
		}
		// The view's own movement: answering it as the reader's would set the
		// window sliding under the author's hands.
		void this.quietly(() => {
			stream.scrollTop = wanted;
		});
	}

	private async deactivateSegment(): Promise<void> {
		const path = await this.letGoOfWriting();
		if (path !== null) await this.putProseBack(path);
	}

	/**
	 * Gives one note up to a writer outside the stream, where it is the note
	 * being written in: a caller of the local API is about to change it, and
	 * an editor left standing on it would write the author's text back over
	 * that change the next time they typed.
	 *
	 * Answers once the note is free: what was typed is in the file, and the
	 * editor is gone, so no key pressed after this can land on the writer's
	 * text. The prose is drawn where the editor stood in its own time, and
	 * is not waited for. Drawing waits on the screen, and a window out of
	 * sight is given its turns late, which is exactly where such a caller
	 * finds the app.
	 *
	 * Answers `absent` where the note was not being written in, and `unsaved`
	 * where what was typed would not go to the file. The note is then kept:
	 * its editor holds the only copy of those words, and the writer is told
	 * so that it changes nothing.
	 */
	async releaseSegment(path: string): Promise<'released' | 'unsaved' | 'absent'> {
		if (this.editingPath !== path) return 'absent';
		if (!(await this.writtenOut(path))) return 'unsaved';
		// The author may have left the note by their own way while it was saved.
		if (this.editingPath !== path) return 'absent';
		const left = await this.letGoOfWriting();
		if (left === null) return 'absent';
		// The editor is taken down before the redraw first waits on anything.
		void this.putProseBack(left).catch((error: unknown) => {
			this.showError(error);
		});
		return 'released';
	}

	/**
	 * What was typed into one note written to its file, for a writer about
	 * to change the note from outside. False where a write did not land: a
	 * disk that is full, a file the system will not open. Words typed while
	 * a save is on its way are carried by the next, so it is asked a few
	 * times over, and a note still owed after that is one that will not
	 * hold still.
	 */
	private async writtenOut(path: string): Promise<boolean> {
		for (let go = 0; go < 4; go += 1) {
			const unwritten = new Set<string>();
			await this.flushPendingSave(unwritten);
			if (unwritten.has(path)) return false;
			const entry = this.mounted.get(path);
			if (entry === undefined || entry.pending === null || entry.pending === entry.text.body) return true;
		}
		return false;
	}

	/**
	 * The first half of leaving a note, and the half another writer waits
	 * for: what was typed goes to the file, and the view stops holding the
	 * note as the one being written in. Answers the note left, or null where
	 * none was.
	 */
	private async letGoOfWriting(): Promise<string | null> {
		const path = this.editingPath;
		if (path === null) return null;
		this.wikilinkTargets = null;
		await this.flushPendingSave();
		this.editingPath = null;
		this.editingSelection = null;
		this.dropCaretCard();
		this.host.manuscriptWritingChanged();
		this.puttingBack = false;
		this.walkingIn = false;
		this.refreshWriteToggles();
		this.refreshToolbar();
		this.streamEl?.removeClass('is-writing');
		this.contentsMargin?.removeClass('is-writing');
		this.mounted.get(path)?.el.removeClass('is-writing');
		// And back to the chapter the page is in once the writing stops.
		this.syncContents();
		return path;
	}

	/** The second half: the editor taken down and the prose drawn where it stood, the reader held in place. */
	private async putProseBack(path: string): Promise<void> {
		// The note going back to prose may be anywhere, including above the reader,
		// so its place is held across the swap — and held from before the editor
		// goes, not after. Taking an editor down empties the note to a header and
		// a rule, which drops a reader who was a page into it several chapters
		// further on; a hold taken at that moment pins whichever note they landed
		// on, and putting the prose back shoves that note down the page, so the
		// release chases it. Measured on a split, a swap that should have moved
		// nothing threw the reader four and a half thousand pixels into the book.
		//
		// Held on the words themselves where the reader is inside this very
		// note, since then its top is fixed and says nothing about where they
		// were; `holdPosition` answers every other case.
		const release = this.holdProse(path) ?? this.holdPosition();
		await this.quietly(async () => {
			const entry = this.mounted.get(path);
			// The handle goes first: unmount destroys the view, and anything
			// asking a destroyed editor for coordinates mid-swap would place
			// every revision card at the segment's head.
			if (entry !== undefined) entry.editor = null;
			await this.backend.unmount(path);
			if (entry === undefined) return;
			await this.renderSegmentBody(entry);
		});
		release();
	}

	/**
	 * The rule between two segments, and the one thing it offers: another
	 * segment, here. Splitting used to hang off this button too and does not
	 * belong: it acts on a caret inside a segment rather than on the gap between
	 * two, so it lives in the segment's own menu and in the command palette.
	 *
	 * Where the new note goes is the same placement `createSegment` takes, so the
	 * rule above the first note can offer what every other rule offers rather
	 * than being the one line in the manuscript that offers nothing. Every
	 * rule names the note it stands by: the one under a note sets the new
	 * note down after it, and the one above the first note sets it down
	 * before that note. Either way the new note is made beside its
	 * neighbour, in the neighbour's folder.
	 */
	private renderBoundary(
		el: HTMLElement,
		placement: { after: string } | { before: string },
	): void {
		const leading = 'before' in placement;
		const boundary = el.createDiv({
			cls: leading
				? 'snowflake-method-segment-boundary is-leading'
				: 'snowflake-method-segment-boundary',
		});
		if (this.model?.readOnly === true) return;
		// Both controls in one block, so hovering covers a single stretch of the
		// line rather than leaving it showing through the gap between them.
		const actions = boundary.createDiv({
			cls: 'snowflake-method-segment-boundary-actions',
		});
		const add = actions.createEl('button', {
			cls: 'clickable-icon snowflake-method-segment-boundary-action',
			attr: {
				type: 'button',
				'aria-label': this.t(
					leading ? 'manuscript.insertSegmentBefore' : 'manuscript.insertSegment',
				),
			},
		});
		setIcon(add, 'plus');
		add.addEventListener('click', () => {
			void this.createSegment(placement);
		});
		if ('after' in placement) this.renderMergeControl(actions, placement.after);
	}

	/**
	 * Closes the gap: the note after this line is folded into the one before it.
	 *
	 * Offered only where there is a note on both sides, which is why it is not
	 * drawn on the line after the last one. The earlier note survives, so the
	 * merged text keeps the place in the manuscript the reader was going to meet
	 * it at, and the later note goes to the trash rather than anywhere final.
	 */
	private renderMergeControl(actions: HTMLElement, path: string): void {
		const segments = this.model?.segments ?? [];
		const index = segments.findIndex((segment) => segment.path === path);
		const next = segments[index + 1];
		if (next === undefined) return;
		const label = this.t('manuscript.mergeWithNext', { note: next.title });
		const merge = actions.createEl('button', {
			cls: 'clickable-icon snowflake-method-segment-boundary-action',
			attr: { type: 'button', 'aria-label': label },
		});
		// A minus against the plus beside it. The line between two notes is the
		// thing being added to or taken away: one more note here, or one fewer.
		setIcon(merge, 'minus');
		merge.addEventListener('click', () => {
			void this.mergeAt(path);
		});
	}

	private async mergeAt(path: string): Promise<void> {
		const model = this.model;
		if (model === null || model.readOnly) return;
		try {
			// What the dialog says of the note going is read from its file,
			// so typing not yet written is written first.
			await this.flushPendingSave();
			// The host asks first, and the editor is put away only once the answer
			// is yes. This is the one action here that takes a note away, and
			// taking the editor down first would move the page while the author
			// was still deciding.
			const merged = await this.host.mergeManuscriptSegments(
				model.projectPath,
				path,
				() => this.deactivateSegment(),
			);
			if (!merged) return;
			this.activePath = path;
			await this.refresh();
		} catch (error) {
			this.showError(error);
		}
	}

	/**
	 * Everything that can be done to one segment, on its own right-click.
	 *
	 * A menu drawn here replaces the one the author would otherwise have had, so
	 * it has to carry more than this plugin's own two items. Copying whatever is
	 * selected comes first because that is what a right-click on prose is most
	 * often for, and the rest of the note's menu is asked for rather than
	 * rebuilt: firing `file-menu` is how Obsidian's own file actions and every
	 * other plugin's contributions arrive, the same as in the file explorer.
	 */
	private renderSegmentMenu(
		el: HTMLElement,
		segment: ManuscriptSegmentViewModel,
	): void {
		el.addEventListener('contextmenu', (event) => {
			// A finger held anywhere on a segment is the system's: on the
			// words its selection, its edit menu and its drag of selected
			// words, and beside them nothing at all. The menu keeps out of
			// that on a mobile device, and the toolbar's button beside the
			// writing session is its one door there.
			if (pressYieldsToSelection(event)) return;
			event.preventDefault();
			this.buildSegmentMenu(segment, event).showAtMouseEvent(event);
		});
	}

	/** The editing segment's menu under the toolbar's button, for a hand with no right button. */
	private openSelectionMenu(event: MouseEvent): void {
		const path = this.editingPath;
		const segment = this.model?.segments.find((candidate) => candidate.path === path);
		if (segment === undefined) return;
		this.buildSegmentMenu(segment, null).showAtMouseEvent(event);
	}

	/**
	 * A segment's menu. `at` is the right-click it answers, whose place says
	 * which mention it fell on; the toolbar's button has no place in the
	 * text, passes null, and the mention is the one the caret stands in.
	 */
	private buildSegmentMenu(
		segment: ManuscriptSegmentViewModel,
		at: MouseEvent | null,
	): Menu {
		const menu = new Menu();

		const section = 'snowflake-method';
		const copySection = 'snowflake-method-selection';
		// The copy leads this menu and the plugin's group follows it, under
		// the note's name where a phone heads the menu with it. Obsidian 1.16
		// names its own sections on every file menu: it would send a group
		// it was not told of to the foot, under Delete, and an entry in no
		// group to the row above Delete.
		leadMenuWith(menu, [MENU_TITLE_SECTION, copySection, section]);

		const selection = this.contentEl.win.getSelection()?.toString() ?? '';
		if (selection.length > 0) {
			menu.addItem((item) =>
				item
					.setTitle(this.t('manuscript.copySelection'))
					.setIcon('copy')
					.setSection(copySection)
					.onClick(() => {
						void navigator.clipboard.writeText(selection);
					}),
			);
		}

		// A right-click on a mention offers what can be done about it at
		// the head of the plugin's group, whichever half it landed in: the
		// editor answers by coordinates, the rendered half by the element
		// under the pointer, and the toolbar's button, which has no point,
		// by the caret's place. The click's own subject outranks the
		// standing entries below it.
		const entry = this.mounted.get(segment.path);
		const mention =
			at === null
				? (entry?.editor?.mentionAtCaret() ?? null)
				: (entry?.editor?.mentionAt(at.clientX, at.clientY) ??
					this.renderedMentionAt(entry, at));
		const mentionLead = (into: Menu): void => {
			if (entry === undefined || mention === null || entry.mentions === null) {
				return;
			}
			// Sensitive and custom marks are dress alone: no menu entries.
			if (mention.occurrence.type !== 'entity') return;
			const editing = entry.editor;
			// The editor's answer is mapped to the document as it stands
			// mid-debounce, while `entry.mentions` still holds the last
			// plan's offsets; an ignore ordinal counted across those two
			// spaces silences the wrong occurrence. Fresh analysis of the
			// live text puts the count in the click's own space.
			const feed = this.mentionState;
			const noteOccurrences =
				editing !== null && feed !== null
					? analyzeMentions(
							segment.path,
							editing.read(),
							[],
							feed.matcher,
							splitMentionIgnores(feed.ignores).candidate,
						)
					: entry.mentions.occurrences;
			addMentionMenuItems(into, {
				occurrence: mention.occurrence,
				noteOccurrences,
				t: this.t,
				section,
				...(this.model?.readOnly === true
					? {}
					: {
							onConvert: (candidate: MentionCandidate) => {
								if (editing !== null) {
									const done = editing.splice(
										mention.from,
										mention.to,
										mention.occurrence.matchedText,
										candidate.insert,
									);
									if (!done) {
										new Notice(this.t('manuscript.mention.stale'));
									}
									return;
								}
								void this.convertRendered(entry, mention, candidate).catch(
									(error: unknown) => {
										this.showError(error);
									},
								);
							},
							onEdit: (candidate: MentionCandidate) => {
								this.editMentioned(candidate);
							},
						}),
				onOpen: (candidate) => {
					void this.host.openManagedFile(candidate.memberPath).catch(
						(error: unknown) => {
							this.showError(error);
						},
					);
				},
				onIgnore: (rule) => {
					void this.host
						.addMentionIgnore(
							this.model?.projectPath ?? this.projectPath,
							rule,
						)
						.catch((error: unknown) => {
							this.showError(error);
						});
				},
			});
		};

		// The manuscript's own two, in the plugin's section rather than loose
		// among Obsidian's, so the whole group reads in one language.
		this.host.addProjectMenuSection(
			menu,
			segment.path,
			MANUSCRIPT_VIEW_TYPE,
			mentionLead,
		);
		const guarded = (work: Promise<void>): void => {
			void work.catch((error: unknown) => {
				this.showError(error);
			});
		};
		if (this.model?.readOnly !== true && entry?.text.readOnly !== true) {
			menu.addItem((item) =>
				item
					.setSection(section)
					.setTitle(this.t('manuscript.revision.create'))
					.setIcon('message-square-plus')
					// A revision is made at the cursor, so it is offered
					// where there is one, exactly as splitting is: on a note
					// being read the entry stands greyed rather than
					// answering a right-click by walking into the text on
					// its own.
					.setDisabled(this.editingPath !== segment.path)
					.onClick(() => {
						if (entry !== undefined) this.beginRevisionDraft(entry);
					}),
			);
			// A foreshadowing is anchored to a passage, so its entries are
			// offered where one is selected and greyed where none is: on a
			// note being read, and at a bare caret, which marks nothing.
			const passage =
				entry === undefined ? null : this.selectedPassage(entry);
			const threads = this.mentionState?.foreshadowings ?? [];
			menu.addItem((item) =>
				item
					.setSection(section)
					.setTitle(this.t('manuscript.foreshadowing.create'))
					.setIcon('sparkles')
					.setDisabled(passage === null)
					.onClick(() => {
						guarded(this.openCreateForeshadowing(segment.path));
					}),
			);
			if (threads.length > 0) {
				menu.addItem((item) =>
					item
						.setSection(section)
						.setTitle(this.t('manuscript.foreshadowing.addExisting'))
						.setIcon('bookmark-plus')
						.setDisabled(passage === null)
						.onClick(() => {
							guarded(this.openAddToForeshadowing(segment.path));
						}),
				);
			}
			// Offered only while something waits to be relinked: an entry
			// whose dialog could only say there is nothing is no entry.
			if (this.hasUnresolvedOccurrence()) {
				menu.addItem((item) =>
					item
						.setSection(section)
						.setTitle(this.t('manuscript.foreshadowing.relink'))
						.setIcon('link')
						.setDisabled(passage === null)
						.onClick(() => {
							guarded(this.openRelinkOccurrence(segment.path));
						}),
				);
			}
		}
		// The words selected, made into something new or written out, as a
		// project note's own menu offers them too. Making needs a project
		// that may be written; writing out only reads.
		const selected = this.menuSelection(segment.path);
		const projectPath = this.model?.projectPath ?? this.projectPath;
		if (this.model?.readOnly !== true) {
			addSelectionMakers(menu, {
				t: this.t,
				section,
				selection: selected,
				addEntity: (name) => {
					guarded(this.host.addEntityFromText(projectPath, name));
				},
				addAlias: (name) => {
					guarded(this.host.addAliasFromText(projectPath, name));
				},
				addStickyNote: (text) => {
					guarded(this.host.addStickyNoteFromText(projectPath, text));
				},
			});
		}
		menu.addItem((item) =>
			item
				.setSection(section)
				.setTitle(this.t('manuscript.splitHere'))
				.setIcon('scissors')
				.setDisabled(
					this.editingPath !== segment.path || this.model?.readOnly === true,
				)
				.onClick(() => {
					void this.splitAtCursor();
				}),
		);
		if (this.model?.readOnly !== true) {
			menu.addItem((item) =>
				item
					.setSection(section)
					.setTitle(this.t('manuscript.insertSegment'))
					.setIcon('file-plus')
					.onClick(() => {
						void this.createSegment({ after: segment.path });
					}),
			);
		}
		addExportEntries(menu, {
			t: this.t,
			section,
			selection: selected,
			exportNote: () => {
				guarded(this.exportSegment(segment.path));
			},
			exportManuscript: () => {
				guarded(this.exportWholeManuscript());
			},
			exportSelection: (text) => {
				guarded(this.host.exportManuscriptPassage(projectPath, segment.path, text));
			},
		});

		const file = this.app.vault.getFileByPath(segment.path);
		if (file !== null) {
			this.app.workspace.trigger(
				'file-menu',
				menu,
				file,
				MANUSCRIPT_VIEW_TYPE,
				this.leaf,
			);
		}
		return menu;
	}

	/**
	 * The controls for growing the manuscript at either end.
	 *
	 * Drawn only where the resolver says the manuscript actually stops. A window
	 * that ends five chapters early is a cache boundary, and offering to write
	 * the next chapter there would be offering it in the middle of this one.
	 */
	private renderEnds(atStart: boolean, atEnd: boolean): void {
		const stream = this.streamEl;
		if (stream === null) return;
		for (const existing of Array.from(
			stream.querySelectorAll('.snowflake-method-manuscript-end'),
		)) {
			existing.remove();
		}
		if (this.model?.readOnly === true) return;
		const action = (label: string, placement: 'start' | 'end'): void => {
			const host = stream.createDiv({
				cls: `snowflake-method-manuscript-end is-${placement}`,
			});
			renderEmptyStateAction(host, label, () => {
				void this.createSegment(
					placement === 'start' ? { atStart: true } : { atEnd: true },
				);
			});
			// Every note carries the line below it, so the first one has nothing
			// above it and the top of the manuscript reads differently from the
			// bottom. This is that line, and it offers what the others offer: a
			// note here, which at the top of the book means before the first one.
			// Its button says before this note, so the first note is the
			// neighbour it names, and the new note is made in that note's
			// folder. The action over it names the book's start instead, and
			// its note is made at the top of the manuscript folder.
			if (placement === 'start') {
				const first = this.model?.segments[0]?.path;
				if (first !== undefined) this.renderBoundary(host, { before: first });
				stream.prepend(host);
			}
		};
		if (atStart) action(this.t('manuscript.createPrevious'), 'start');
		if (atEnd) action(this.t('manuscript.createNext'), 'end');
	}

	/**
	 * Puts the mounted blocks into reading order without rebuilding them — and
	 * without touching the ones already standing in it. Re-appending them all
	 * would order them just as well, but moving an element takes it out of the
	 * document for an instant, and taking the note being written in out drops
	 * the caret's focus on the floor: after any slide of the window, the
	 * keyboard was scrolling the page instead of moving the caret.
	 *
	 * Walked against the blocks already in the stream: one that matches the
	 * order stands still, and only a block out of its place — a freshly
	 * mounted neighbour, sitting at the end where mounting put it — is carried
	 * in front of the one it belongs before. Chaining on the previous entry
	 * instead would move the whole old run each time, because the fresh ends
	 * of the chain pull everything after them.
	 */
	private reorder(visible: readonly string[]): void {
		const stream = this.streamEl;
		if (stream === null) return;
		const segment = (el: Element | null): Element | null => {
			let candidate = el;
			while (
				candidate !== null &&
				!candidate.classList.contains('snowflake-method-segment')
			) {
				candidate = candidate.nextElementSibling;
			}
			return candidate;
		};
		let cursor = segment(stream.firstElementChild);
		for (const path of visible) {
			const entry = this.mounted.get(path);
			if (entry === undefined) continue;
			if (entry.el === cursor) {
				cursor = segment(cursor.nextElementSibling);
			} else {
				stream.insertBefore(entry.el, cursor);
			}
		}
	}

	private async unmountSegment(path: string): Promise<void> {
		const entry = this.mounted.get(path);
		if (entry === undefined) return;
		if (this.editingPath === path) {
			await this.flushPendingSave();
			this.editingPath = null;
			this.editingSelection = null;
			this.dropCaretCard();
			this.host.manuscriptWritingChanged();
			this.streamEl?.removeClass('is-writing');
			this.contentsMargin?.removeClass('is-writing');
			// The note being written in can go without anyone leaving it: renamed,
			// merged away, or deleted from another window, it simply drops out of
			// the sequence and the window unloads it. The bar above the page has
			// to hear about that from here, because the refresh that brought the
			// news re-renders in place and never rebuilds the bar -- and a bar
			// left lit with no editor behind it takes every press and does
			// nothing with it.
			this.refreshWriteToggles();
			this.refreshToolbar();
			this.syncContents();
		}
		await this.backend.unmount(path);
		this.mounted.delete(path);
		// The rail goes with the element; a draft being written here goes
		// too, because its anchor left the page.
		const timer = this.revisionRailTimers.get(path);
		if (timer !== undefined) {
			this.contentEl.win.clearTimeout(timer);
			this.revisionRailTimers.delete(path);
		}
		entry.rail = null;
		entry.railModel = null;
		if (this.revisionDraft?.path === path) this.revisionDraft = null;
		entry.el.remove();
		this.publishMarginCards();
	}

	private readonly onScroll = (): void => {
		const stream = this.streamEl;
		if (stream === null) return;
		this.noteScroll();
		this.scheduleMarginViewport();
		// The chapter being written in is the wheel's for as long as any of
		// it is on the page, whichever hand moved the page: scrolled out of
		// sight the wheel goes back to the chapter being read, and comes back
		// with it.
		if (
			this.editingPath !== null &&
			this.contentsActive() !== this.contentsTold
		) {
			this.syncContents();
		}
		// Only the reader moves the reading position. A page shrinking under the
		// scroll as notes are let go of moves it too, and answering that is how
		// the view ends up chasing itself.
		if (this.settling > 0) return;
		// Scrolling brings unmeasured editor prose toward the light: ask the
		// active editor to measure again and the rail to re-align once the
		// numbers land. Debounced behind the shared timer, cheap to repeat.
		if (this.editingPath !== null) {
			const editing = this.mounted.get(this.editingPath);
			if (editing?.editor != null && editing.rail !== null) {
				editing.editor.remeasure();
				this.scheduleSegmentRailSync(this.editingPath);
			}
		}
		if (!this.readActiveFromPage()) return;
		void this.applyWindow().catch((error: unknown) => {
			this.showError(error);
		});
	};

	/**
	 * Reads the page's chapter off the page: the one the reading line stands
	 * in. Says whether that is another chapter than before, in which case the
	 * wheel has been told and the window is the caller's to move.
	 */
	private readActiveFromPage(): boolean {
		const stream = this.streamEl;
		if (stream === null) return false;
		const offsets = [...this.mounted.values()].map((entry) => ({
			path: entry.path,
			top: entry.el.offsetTop,
			bottom: entry.el.offsetTop + entry.el.offsetHeight,
		}));
		offsets.sort((left, right) => left.top - right.top);
		const active = activeSegmentAt(
			offsets,
			stream.scrollTop,
			stream.clientHeight,
		);
		if (active === null || active === this.activePath) return false;
		this.activePath = active;
		// Told at once, ahead of the window's queue: the wheel turns with the
		// page rather than a beat behind it.
		this.syncContents();
		return true;
	}

	/**
	 * Pins whatever is under the reader's eye, and gives back the way to put it
	 * back there once the page has changed underneath it.
	 *
	 * Anything mounting, unmounting, growing or shrinking above the viewport
	 * moves everything below it, which throws the page off mid-sentence. The
	 * note straddling the top of the viewport is the one the reader is on, so
	 * its distance from that edge is what is kept — not the active note's, which
	 * may be off screen, and not the scroll offset, which means nothing once the
	 * heights above it have changed.
	 *
	 * Measured against the viewport rather than through offsetTop, which counts
	 * from whichever ancestor happens to be positioned and here is the leaf
	 * rather than the stream. `surviving` names what will still be mounted
	 * afterwards, because a note about to be let go cannot hold anybody's place
	 * and a detached one reports nothing but zeroes.
	 */
	/**
	 * Holds the rule the author is walking over exactly where it was.
	 *
	 * Absolute rather than relative: the place was measured before either
	 * note began changing shape, and every replay scrolls the crossing back
	 * to it, however many holds and remounts have moved things in between.
	 * Says whether it had to move anything, so a settler can hear the layout
	 * go quiet.
	 */
	private holdCrossing(crossing: CrossingHold): () => boolean {
		return () => {
			if (!crossing.el.isConnected) return false;
			const now = crossing.el.getBoundingClientRect()[crossing.side];
			const delta = now - crossing.was;
			if (Math.abs(delta) < 1) return false;
			this.scrollBy(delta);
			return true;
		};
	}

	private holdPosition(surviving?: ReadonlySet<string>): () => void {
		const stream = this.streamEl;
		if (stream === null) return () => undefined;
		const edge = stream.getBoundingClientRect().top;
		const held = [...this.mounted.values()]
			.filter((entry) => surviving?.has(entry.path) !== false)
			.map((entry) => ({ el: entry.el, box: entry.el.getBoundingClientRect() }))
			.filter((seen) => seen.box.bottom > edge)
			.sort((left, right) => left.box.top - right.box.top)[0];
		if (held === undefined) return () => undefined;
		const wanted = held.box.top - edge;
		return () => {
			if (!held.el.isConnected) return;
			const now =
				held.el.getBoundingClientRect().top -
				stream.getBoundingClientRect().top;
			stream.scrollTop = Math.max(0, stream.scrollTop + (now - wanted));
		};
	}

	private scrollToActive(): void {
		const stream = this.streamEl;
		const entry =
			this.activePath === null ? undefined : this.mounted.get(this.activePath);
		if (stream === null || entry === undefined) return;
		// Moved by the gap between where the note is and where the top of the page
		// is, rather than set to offsetTop — which is counted from whichever
		// ancestor happens to be positioned, here the leaf rather than the stream,
		// and so lands every note the same distance out.
		void this.quietly(() => {
			stream.scrollTop +=
				entry.el.getBoundingClientRect().top -
				stream.getBoundingClientRect().top;
		});
	}

	/**
	 * Takes note of where the page stands, by whichever hand moved it: every
	 * scroll event, and the end of every scroll of the view's own. A place
	 * owed from outside is kept until it has been stood at.
	 */
	private noteScroll(): void {
		const stream = this.streamEl;
		if (stream === null || !stream.isShown()) return;
		this.lastScrollTop = stream.scrollTop;
		if (!this.placeOwed) this.place = this.measurePlace() ?? this.place;
	}

	private measurePlace(): ReadingPlace | null {
		const stream = this.streamEl;
		if (stream === null) return null;
		const edge = stream.getBoundingClientRect().top;
		return readingPlaceAt(
			[...this.mounted.values()].map((entry) => {
				const box = entry.el.getBoundingClientRect();
				return { path: entry.path, top: box.top, bottom: box.bottom };
			}),
			edge,
		);
	}

	/**
	 * Puts the reader back where they were, when the browser has lost it.
	 *
	 * A leaf dragged into another tab group, split off into a new pane or
	 * sent to its own window is taken out of the document and put back, and
	 * its scroll offset comes back as zero -- silently, with no scroll event,
	 * measured on all three. Obsidian announces each as a layout change once
	 * the leaf is laid out again, and a tab shown later announces itself as
	 * the active leaf, so both ask this. A tab merely hidden and shown again
	 * keeps its offset and is found standing where it was. The page's own
	 * movement is never taken for a loss: the offset is noted at the end of
	 * every move the view makes, and nothing is judged while one is under way.
	 */
	private recoverPlace(): void {
		const stream = this.streamEl;
		if (stream === null || this.place === null || !stream.isShown()) return;
		if (!this.placeOwed && Math.abs(stream.scrollTop - this.lastScrollTop) < 1) {
			return;
		}
		if (this.settling > 0) {
			// Mid-move the offset is meant to differ. Asked again once the move
			// is over and the offset has been noted.
			this.contentEl.win.setTimeout(() => {
				this.recoverPlace();
			}, 50);
			return;
		}
		this.placeOwed = false;
		void this.restorePlace(this.place).catch((error: unknown) => {
			this.showError(error);
		});
	}

	/**
	 * Brings the page back to a place: the note mounted with its neighbours
	 * if the window has moved off it, then the page scrolled until the edge
	 * stands in the note where it stood. Through `scrollBy`, so a page that
	 * cannot reach that far grows the room it needs.
	 */
	private async restorePlace(place: ReadingPlace): Promise<void> {
		const model = this.model;
		if (
			model === null ||
			!model.segments.some((segment) => segment.path === place.path)
		) {
			return;
		}
		if (!this.mounted.has(place.path)) {
			this.activePath = place.path;
			await this.applyWindow();
		}
		const stream = this.streamEl;
		const entry = this.mounted.get(place.path);
		if (stream === null || entry === undefined || !stream.isShown()) return;
		const delta =
			entry.el.getBoundingClientRect().top -
			stream.getBoundingClientRect().top +
			place.offset;
		if (Math.abs(delta) >= 1) this.scrollBy(delta);
		else this.noteScroll();
	}

	private scheduleSave(): void {
		this.clearSaveTimer();
		const viewWindow = this.contentEl.win;
		this.saveWindow = viewWindow;
		this.saveTimer = viewWindow.setTimeout(() => {
			this.saveTimer = null;
			this.saveWindow = null;
			void this.flushPendingSave().catch((error: unknown) => {
				this.showError(error);
			});
		}, SAVE_DELAY_MS);
	}

	private clearSaveTimer(): void {
		if (this.saveTimer !== null && this.saveWindow !== null) {
			this.saveWindow.clearTimeout(this.saveTimer);
		}
		this.saveTimer = null;
		this.saveWindow = null;
	}

	/**
	 * Writes every segment holding unsaved text, and only those, one flush at
	 * a time. The timer, a blur and a deactivation can all ask within a moment
	 * of one another, and two flushes in flight at once carried the same text
	 * to the note with the same revision: the second found the first's save
	 * already there and reported the note as changed under it. Queued, the
	 * second finds nothing left to write.
	 */
	private flushPendingSave(unwritten?: Set<string>): Promise<void> {
		this.flushesUnderWay += 1;
		const run = this.saving
			.then(() => this.flushNow(unwritten))
			.finally(() => {
				this.flushesUnderWay -= 1;
			});
		this.saving = run.catch(() => undefined);
		return run;
	}

	/**
	 * What this stream still owes the vault, sent on its way: text typed and
	 * not yet written, a save under way included, since a note's typing
	 * stays pending until its write has landed. Null where every note stands
	 * as the vault holds it, so a caller with nothing to wait for knows it.
	 *
	 * For the two moments a timer cannot be trusted to fire: the app
	 * quitting, which gives the window three seconds and no more, and the
	 * app going out of sight on a phone, where it may never be woken again.
	 * The editor is left as it stands; only the words go to the note.
	 */
	settleSaves(): Promise<void> | null {
		let owed = false;
		for (const entry of this.mounted.values()) {
			if (entry.pending === null) continue;
			// While a save is under way the body kept here is the note's from
			// before it. Words typed and then taken out again read as that
			// old body, and as nothing typed, though the save in flight is
			// writing them into the note: they are owed, and the flush asked
			// for here runs behind that save and puts the note right.
			if (entry.pending !== entry.text.body || this.flushesUnderWay > 0) owed = true;
		}
		return owed ? this.flushPendingSave() : null;
	}

	/**
	 * Every note's unwritten typing sent to its file. A note whose write did
	 * not land is named in `unwritten`, for the one caller that must know
	 * before it goes on: its words are still held here and nowhere else.
	 */
	private async flushNow(unwritten?: Set<string>): Promise<void> {
		this.clearSaveTimer();
		for (const entry of this.mounted.values()) {
			const pending = entry.pending;
			if (pending === null || pending === entry.text.body) continue;
			let outcome = await this.writePending(entry, pending);
			if (outcome === 'changed') outcome = await this.takeChangedNote(entry, pending);
			if (outcome !== 'written') unwritten?.add(entry.path);
		}
	}

	/**
	 * Writes one segment's text and moves its base revision on.
	 *
	 * Says which of the three things happened, because the caller answers one
	 * of them and only reports the others: a note that changed underneath is
	 * not a failure, it is a note to be taken over.
	 */
	private async writePending(
		entry: MountedSegment,
		pending: string,
	): Promise<'written' | 'changed' | 'failed'> {
		try {
			const saved = await this.host.saveManuscriptSegment(
				entry.path,
				pending,
				entry.text.revision,
			);
			entry.text = { ...entry.text, body: pending, ...saved };
			// Typing that arrived while this save was on its way is still
			// pending, and the next flush carries it.
			if (entry.pending === pending) entry.pending = null;
			return 'written';
		} catch (error) {
			if (error instanceof ManuscriptSaveConflict) return 'changed';
			this.showError(error);
			return 'failed';
		}
	}

	/**
	 * The note changed on disk between the stream's last reading of it and
	 * this save. Either the change is this very text, arrived by some other
	 * road, and there is nothing left to do; or it is somebody else's, and
	 * then the author's text here is kept -- they are the one writing -- the
	 * note's new revision becomes the base, a notice says so, and the save
	 * that follows writes their text over the change. What is never done is
	 * to drop what they typed, or to leave the editor unable to save again,
	 * which is what refusing and stopping there came to: the revision the
	 * stream held never moved on, so every save after the first was refused.
	 *
	 * Says whether the author's text is in the file at the end of it, as
	 * `writePending` does.
	 */
	private async takeChangedNote(
		entry: MountedSegment,
		pending: string,
	): Promise<'written' | 'changed' | 'failed'> {
		let fresh: ManuscriptSegmentText;
		try {
			fresh = await this.host.readManuscriptSegment(entry.path);
		} catch (error) {
			this.showError(error);
			return 'failed';
		}
		entry.text = fresh;
		if (fresh.body === pending) {
			if (entry.pending === pending) entry.pending = null;
			return 'written';
		}
		new Notice(this.t('manuscript.changedElsewhere'));
		// Written here rather than left to the timer the notice used to arm.
		// The revision above is the one on disk, so this write is taken, and
		// taking it now is what keeps the promise the notice just made. A timer
		// only fires if the entry is still mounted when it does, and the very
		// events that cause a conflict take entries away: the note renamed or
		// merged from another window unmounts it, the reader scrolling on lets
		// it out of the loaded window, and closing the view clears the timer
		// outright -- each of them dropping the entry that held the only copy
		// of what the author had typed.
		const outcome = await this.writePending(entry, pending);
		if (outcome === 'changed') {
			// Changed again between the reading above and this write, which
			// takes two writers in the same instant. Left pending for the
			// timer, which is where this stood before.
			this.scheduleSave();
		}
		return outcome;
	}

	private async createSegment(
		placement: { after: string } | { before: string } | { atStart: true } | { atEnd: true },
	): Promise<void> {
		const model = this.model;
		if (model === null) return;
		try {
			// The editor is put away only once there is a name to put it away for.
			// Doing it first moves the page while the author is still looking at the
			// form, deciding whether to go ahead at all.
			const created = await this.host.createManuscriptSegment(
				model.projectPath,
				placement,
				() => this.deactivateSegment(),
			);
			if (created === null) return;
			await this.refresh();
			// The one move that is asked for rather than suffered: the new
			// chapter's start goes to the top of the page every time, as a
			// press on the wheel takes a chapter there. It used to stay put
			// where the new note was already in comfortable sight and move
			// only where it was not, which read as the page sometimes going
			// to the new chapter and sometimes not.
			this.activePath = created;
			await this.applyWindow();
			this.scrollToActive();
			await this.activateSegment(created);
		} catch (error) {
			this.showError(error);
		}
	}

	/** Splits wherever the caret is. The command and the menu both land here. */
	async splitActiveSegment(): Promise<void> {
		await this.splitAtCursor();
	}

	private async splitAtCursor(): Promise<void> {
		const model = this.model;
		const path = this.editingPath;
		const entry = path === null ? undefined : this.mounted.get(path);
		if (model === null || path === null || entry?.editor == null) return;

		// Read before asking, because asking takes the caret away. Nothing else
		// happens until there is a name: the editor goes away as part of the
		// split, not as part of being asked about one.
		const offset = entry.editor.cursor();
		try {
			// The form says what the text going to the new note opens with,
			// read from the file at this offset: typing not yet written is
			// written first, so the file is the note the caret stands in.
			await this.flushPendingSave();
			const created = await this.host.splitManuscriptSegment(
				model.projectPath,
				path,
				offset,
				() => this.deactivateSegment(),
			);
			if (created === null) return;
			// The words that were under the caret are the new note's first words
			// and are already on the screen: the rule appearing where the caret was
			// is the whole of what happened, so nothing needs to move.
			//
			// Which is why the note arrives before it becomes the one the window is
			// centred on. Pointed at first it is a note that is not mounted yet, and
			// putting up the note that was asked for is exactly what takes a
			// manuscript to the top of it — measured, a split at a caret four
			// hundred pixels down the page landed the reader at nought. Refreshed
			// first, it goes up with the page held still, and becoming the active
			// note afterwards costs nothing.
			await this.refresh();
			// Named rather than left to the window to work out. A note the model no
			// longer holds sends `windowAround` back to the first one in the book,
			// which is the right answer for a note that has been merged away and the
			// wrong one here: the note this split made is where the author is.
			this.activePath = created;
			await this.applyWindow();
			// And into it, the way adding a note goes into the note it added. The
			// caret was in these words a moment ago and the author was writing them;
			// the split gave them a chapter of their own, not somewhere else to be.
			await this.activateSegment(created);
		} catch (error) {
			this.showError(error);
		}
	}

	private showError(error: unknown): void {
		new Notice(
			error instanceof Error ? error.message : this.t('errors.unknown'),
		);
	}
}

/** A window with the tool that reports an element's box as it changes, which every window has and the types name on none. */
type MeasuringWindow = Window & {
	ResizeObserver?: new (callback: () => void) => {
		observe(target: Element): void;
		disconnect(): void;
	};
};

/**
 * What a rename leaves for the window to finish: the page's own chapter
 * under its new name, and where the reader stood in a note that was renamed
 * under them.
 */
interface CarriedRenames {
	active: string | null;
	place: ReadingPlace | null;
}

/** What a row of the wheel asks of the stream, as the sidebar's feed carries it. */
type ChapterAsks = Pick<ContentsFeed, 'go' | 'menu' | 'rename' | 'remove'>;

/**
 * An editor put away because its note's file was about to be renamed, with
 * what puts it back: the note as it was called, the caret the author had in
 * it, and the words it held, which the caret is moved along by.
 */
interface EditorAside {
	path: string;
	caret: { from: number; to: number } | null;
	body: string | null;
}

/** The rule the author is crossing: which edge of the note being left, and where it sat. */
interface CrossingHold {
	el: HTMLElement;
	side: 'top' | 'bottom';
	was: number;
}

/**
 * An action in the manner of the ones on Obsidian's own empty tab.
 *
 * Its classes are Obsidian's, so it takes the app's spacing and hover and the
 * theme's colours rather than a look invented here. A button rather than the
 * div Obsidian uses, because one of these can be the only way forward in the
 * pane and reaching it with a keyboard should not depend on a mouse.
 */
function renderEmptyStateAction(
	host: HTMLElement,
	label: string,
	onClick: () => void,
): HTMLElement {
	const action = host.createEl('button', {
		cls: 'empty-state-action tappable snowflake-method-manuscript-action',
		text: label,
		attr: { type: 'button' },
	});
	action.addEventListener('click', onClick);
	return action;
}

/**
 * The manuscript as the page sees it: which notes there are, in what order,
 * called what. A change to this needs a rebuild; a change to the text inside a
 * note, or to what is shown about it, does not.
 */
function shapeOf(model: ManuscriptModel | null): string {
	if (model === null) return '';
	return model.segments
		.map(
			(segment) =>
				`${segment.path} ${segment.title} ${String(segment.sequence)}`,
		)
		.join('');
}

/**
 * What each note's header carries. Kept apart from the manuscript's own shape
 * because the answer to a change here is to redraw the headers where they are,
 * not to rebuild the page and send the reader back to where they started.
 */
function headerShapeOf(settings: ManuscriptWindowSettings): string {
	return [
		settings.showPath,
		settings.showSequence,
		// The mode buttons live in the headers and show which modes are on, so a
		// flip has to reach them the same way: redrawn where they stand.
		settings.typewriter,
		settings.focusLevel,
	]
		.map(String)
		.join(' ');
}
