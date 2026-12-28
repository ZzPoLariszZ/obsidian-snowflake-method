import {
	addIcon,
	Component,
	editorInfoField,
	FileSystemAdapter,
	MarkdownView,
	Menu,
	Scope,
	moment,
	normalizePath,
	Notice,
	Plugin,
	SecretComponent,
	setIcon,
	TFile,
	TFolder,
	type Editor,
	type EditorPosition,
	type MarkdownFileInfo,
	type TAbstractFile,
	type Vault,
	type View,
	type CliFlags,
	type WorkspaceLeaf,
} from 'obsidian';

import {
	CLI_COMMAND,
	CLI_FLAG_VALUES,
	EditorUnsavedError,
	createLocalApi,
	mintToken,
	type ApiHost,
	type AuthorSettings,
	type AuthorSettingsChange,
	type ChangedRecords,
	type SessionStart,
	type LocalApi,
} from '../api/index';

import {
	DEFAULT_STICKY_NOTE_COLOR,
	DEFAULT_STOPWORDS,
	DEFAULT_STOPWORDS_EN,
	DEFAULT_STOPWORDS_ZH,
	DEFINITION_FILE_IDS,
	DIALOGUE_STYLE_TOKENS,
	deleteFromOrders,
	moveInOrders,
	placeInOrders,
	renameInOrders,
	parseWikiLink,
	SCENE_POV_MULTIPLE,
	SCENE_POV_OMNISCIENT,
	STEP_DEFINITIONS,
	STEP_ONE_SECTION_IDS,
	STEP_SECTION_IDS,
	STEP_TWO_SECTION_IDS,
	type EditableStepId,
	STICKY_NOTE_DOCUMENT,
	STICKY_NOTE_LOCAL_STATE_KEY,
	builtInBeatSheetTemplate,
	TEMPLATE_SECTION_IDS,
	wikiLinkLabel,
	WRITING_MODES,
	WRITING_SESSION_TYPES,
	analyzeMentions,
	anchorOccurrence,
	clampSessionValue,
	compileChapterNumbering,
	compileCustomHighlightRules,
	countWriting,
	countableProse,
	countsCharacters,
	entityKindIds,
	fileStem,
	firstLineIndentOf,
	followerRenames,
	formatClock,
	getFirstIncompleteStep,
	hasWordSegmenter,
	highlightRulesFingerprint,
	isDocumentType,
	isStepId,
	isWorldbuildingKind,
	managedSectionHighlightsForStep,
	managedSectionsForDocument,
	occurrenceUnresolved,
	orderForeshadowings,
	orderOccurrences,
	parseQuotePair,
	parseSensitiveWords,
	parseStopwords,
	primaryManagedSectionForStep,
	proposeChapterArrangementPlacement,
	proposeChapterPlacement,
	proposeChapterRemovalAmong,
	type PlacedRunItem,
	rememberFontFamily,
	sanitizeChapterNumberRules,
	sanitizeContentWidth,
	sanitizeCustomHighlightRules,
	sanitizeFirstLineIndent,
	sanitizeFontFamily,
	sanitizeFontSize,
	sanitizeGuide,
	sanitizeHyphenation,
	sanitizeLineHeight,
	sanitizeParagraphSpacing,
	sanitizeTextAlign,
	sanitizeTint,
	sanitizeTitleAlign,
	sessionPace,
	tintReach,
	focusAreaDimmed,
	focusFadeStyle,
	FOCUS_FADE_PROPERTIES,
	splitMentionIgnores,
	addDays,
	daysInMonth,
	deriveTasks,
	goalNetSince,
	partitionStickyNotes,
	startOfMonth,
	startOfWeek,
	stickyNotePreview,
	type DocumentType,
	type WritingSessionTiming,
	type WritingSessionScope,
	type WritingSessionType,
	type EntityKindId,
	type GalleryDraft,
	type StepId,
	type StepStatus,
	type WorldbuildingKindId,
	type WritingCount,
	type WritingCountMode,
	type CompiledHighlightRules,
	type CustomHighlightRule,
	type DialogueOccurrence,
	type DialoguePresentation,
	type DialogueStyle,
	type EntityMatcher,
	type EntityOccurrence,
	type ManuscriptPresentation,
	type PresentationStyle,
	type MentionHighlightMode,
	type MentionIgnore,
	type MentionMark,
	type SensitiveMatcher,
	type Revision,
	type DerivedTaskSources,
	type EntityRosterEntry,
	type Task,
	type TaskEdit,
	type TaskStatus,
	type Foreshadowing,
	type ForeshadowingEdit,
	type ForeshadowingOccurrence,
	type FreeformRecordType,
	type ForeshadowingRef,
	type OccurrencePlacement,
	type OccurrenceRole,
	type StickyNoteColor,
	type ChapterNumbering,
	foldName,
	galleryKeyOf,
	type ChapterNumberRule,
	type ChapterNumberProposal,
	type ChapterPlacement,
	type ChapterRemovalProposal,
	type PlacedProposal,
	type CanvasExportWords,
	type NoteStanding,
	type GraphMemberGroup,
	type ProjectLanguage,
	nativeWindowId,
	recordingPlace,
	sanitizeRecordingPreferences,
	type DesktopWindow,
	type RecordingPreferences,
	OBS_DOWNLOAD_PAGE,
	sanitizeLocalApiPreferences,
	type LocalApiPreferences,
	IMAGE_FILE_LIMITS,
	IMAGE_LIMITS,
	PAPER_SHEETS,
	docxFile,
	exportSheet,
	exportSheetFooter,
	randomUuid,
	sameWatermarkStyle,
	type ExportDocument,
	type ExportLook,
	type ExportPaper,
	type PageMarks,
	type WatermarkStyle,
} from './domain';
import { intlLocaleOf, resolveGlobalLocale, resolveLocale, t as translate } from './i18n';
import { numberFormat } from './i18n/numbers';
import {
	areManagedBoundariesUnlocked,
	caretParagraphWhen,
	createManagedSectionEditorExtension,
	createSelectionWatchExtension,
	type EditorFocusReport,
	findEditorViewForMarkdownInfo,
	flashManagedMarkerIssue,
	flashManagedSections,
	isManagedSectionEditorLivePreview,
	isNestedEditor,
	mentionHighlights,
	refreshManagedSectionDecorations,
	resolveManagedSectionNavigationTarget,
	resolveManagedMarkerIssueNavigationTarget,
	resolveManagedSectionLocale,
	setManagedBoundariesUnlocked,
	type ManagedSectionEditorContext,
	type ManagedSectionEditorIdentity,
	type ManagedSectionEditorStrings,
	oneClickFormatting,
	paragraphBreakWhen,
	paragraphLinesWhen,
	refreshParagraphLines,
	typewriterWhen,
} from './editor';
import {
	ConcurrentChangeError,
	LinkUpdatePromptError,
	ManagedFileNotFoundError,
	PathConflictError,
	UnsafeSectionError,
	UnsupportedSchemaError,
	documentTypeOf,
	parseMarkdownFrontmatter,
	projectIdOf,
	type ManagedFrontmatter,
} from './repository';
import {
	createMessageTurns,
	createStableId,
	pauseWhileSeen,
	type CharacterPatch,
	type EntityPatch,
	type RankRevisionChange,
	type ScenePatch,
	type MemberMoveTarget,
	type SceneMoveTarget,
	sessionClockMs,
	SnowflakeProjectService,
	ExportFormatUnavailableError,
	ExportIntoManuscriptError,
	ExportOverSourceError,
	deflateRaw,
	pngSqueezer,
	projectExportRoot,
	type ManuscriptExportOptions,
	type RichExportPort,
	type CanvasExportPlan,
	type ManuscriptExportPlan,
	type ManuscriptExportScope,
	type ImportSource,
	type SegmentRenameOutcome,
	type SegmentRunItem,
	retitledDraft,
	ArchiveFolderIsProjectError,
	DuplicateNameError,
	KindRegistrationRefusedError,
	MEMBER_FIELDS_SECTION_BY_DOCUMENT,
	ProjectCreationInterruptedError,
	PROJECT_PATH_LAYOUTS,
	definitionRootNameForFolder,
	entitiesOf,
	entityKindFolder,
	isMemberDocumentType,
	MAX_DEFINITION_DEPTH,
	type KindScope,
	taxonomyPathFromValue,
	type ArtifactSnapshot,
	type CharacterRecord,
	type AnalysisConfig,
	type DialogueChapterAggregate,
	type EntityMentionAggregate,
	type MemberUsage,
	type MentionAggregate,
	type MessageTurns,
	type NoteCountOptions,
	type SensitiveTermAggregate,
	type ProjectRef,
	type ProjectSeries,
	type ProjectSnapshot,
	type RevisionOutcome,
	type FreeformTransacted,
	type GalleryWrite,
	type SaveCustomFieldTemplateResult,
	type SceneRecord,
	type TaskWrite,
	type WorldbuildingRecord,
	type WriteOrigin,
	type WritingCountScope,
	isBeatSheetFilePath,
	isFreeformFilePath,
	isImportFilePath,
	graphMembersOf,
	graphTimesOf,
	isRelationshipGraphFilePath,
	isStickyNotePath,
	isTaskFilePath,
	isTimelineFilePath,
	isManuscriptCachePath,
	type StickyNoteRecord,
	toWikiLink,
	WritingSessionService,
	ModificationHistoryService,
	type ModificationHistoryEvent,
	type SnapshotStoreReader,
	fileRecoveryAvailability,
	FILE_RECOVERY_SETTINGS_TAB,
	HARVEST_INTERVAL_MOBILE_MS,
	HARVEST_INTERVAL_MS,
	IdbSnapshotStoreReader,
	isModificationHistoryPath,
	openFileRecovery,
	GENERAL_SETTINGS_TAB,
	openSettingsTab,
	ImportRefusedError,
	type ImportReport,
	type LiveWritingSession,
	type StartWritingSessionOptions,
	type WritingSessionEvent,
	projectArchiveRoot,
	projectRecordingRoot,
	getProjectPathLayout,
	ScreenRecordingService,
	desktopListenerFactory,
	desktopProcessRunner,
	desktopShell,
	windowSocket,
	type DesktopShell,
	type RecordingEvent,
	isManuscriptPath,
} from './services';
import {
	isPathAtOrBelow,
	movedWithRename,
	normalizeProjectRoot,
	projectRootContaining,
	touchesAnyProject,
} from './project-root';
import {
	EXPLORER_MENU_SECTION,
	EXPLORER_MENU_SOURCE,
	ExplorerEnhancer,
	IMMERSIVE_ICON,
	IMMERSIVE_ICON_SVG,
	TIDY_ICON,
	isExplorerMenuSource,
	type ExplorerShortcuts,
} from './ui/file-explorer';
import {
	explorerOrder,
	importEntries,
	isHeldKind,
	offersStreamImport,
	planStreamImport,
	type StreamImportDeps,
	type StreamImportPlan,
} from './ui/explorer-import';
import {
	DEFAULT_SETTINGS,
	SnowflakeSettingTab,
	exportWatermarkStyle,
	focusFadeOf,
	isFocusFadeKey,
	isManuscriptPresentationKey,
	sanitizeSettings,
	type ManuscriptFocusLevel,
	type SnowflakeSettings,
} from './settings';
import {
	inspectManagedDocumentSections,
	parseTerm,
	pluginWrittenRanges,
	readMarkedSection,
	type CustomField,
	type ManagedMarkerIssue,
	type ManagedSectionsInspection,
} from './templates';
import {
	DASHBOARD_VIEW_TYPE,
	DEFINITION_ICONS,
	SnowflakeDashboardView,
} from './ui/dashboard-view';
import { entityGroupLabel, entityGroupsOf } from './ui/entity-form';
import { seriesNames, type ImportSourceOption } from './ui/series';
import {
	ImportProjectModal,
	ImportReportModal,
	importReportSummary,
	importReportWanted,
	type ImportChoice,
} from './ui/import-dialog';
import { claimMainAreaTab } from './ui/main-area-tab';
import {
	MANUSCRIPT_EDITING_HOVER_SOURCE,
	MANUSCRIPT_READING_HOVER_SOURCE,
	MANUSCRIPT_VIEW_TYPE,
	SnowflakeManuscriptView,
} from './ui/manuscript-view';
import { ContentsHub } from './ui/contents-hub';
import { CONTENTS_VIEW_TYPE, SnowflakeContentsView } from './ui/contents-view';
import { MarginCardsHub } from './ui/margin-cards-hub';
import { MARGIN_CARDS_VIEW_TYPE, SnowflakeMarginCardsView } from './ui/margin-cards-view';
import {
	NoteMentions,
	type MentionNote,
	type NoteMentionFeed,
} from './ui/note-mentions';
import { NotePresentation, type DressableNote } from './ui/note-presentation';
import { imageDrawer, type ImageDrawer } from './ui/export-image';
import { previewImageExport } from './ui/export-preview';
import { previewPdfExport } from './ui/export-pdf-preview';
import { readPdf } from './ui/pdf-reader';
import { measureExportLook } from './ui/export-look';
import { NoteToolbars, type ToolbarNote } from './ui/note-toolbar';
import { PROSE_BOX_CLASS, isProseBox, proseBoxSelection, proseBoxText } from './ui/prose-box';
import type { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import {
	confirmForeshadowingDeletion,
	promptForForeshadowing,
	promptForForeshadowingOccurrence,
} from './ui/foreshadowing-form';
import type {
	ForeshadowingPanelBridge,
	ForeshadowingReading,
} from './ui/foreshadowing-panel';
import {
	foreshadowingTableItems,
	type ForeshadowingNoteReading,
} from './ui/foreshadowing-rows';
import type {
	StickyNoteBridge,
	StickyNoteKey,
	StickyNoteFloatOptions,
} from './ui/sticky-note-bridge';
import { STICKY_NOTE_HOVER_SOURCE } from './ui/sticky-note-card';
import { confirmStickyNoteDeletion, confirmStickyNoteEmptying } from './ui/sticky-note-dialogs';
import type { TaskBoardBridge } from './ui/task-bridge';
import type { BeatSheetBridge } from './ui/beat-sheet-bridge';
import type { RelationshipGraphBridge } from './ui/relationship-graph-bridge';
import { DocumentBell } from './ui/document-bell';
import type { FreeformBridge, FreeformContext } from './ui/freeform-bridge';
import {
	freeformFileExtension,
	freeformFileKind,
	freeformFileName,
	type FreeformFileReading,
	type FreeformResourceRequest,
	type FreeformResources,
} from './ui/freeform-resources';
import type { TimelineBridge } from './ui/timeline-bridge';
import { confirmTaskArchiveEmptying, confirmTaskDeletion } from './ui/task-dialogs';
import { promptForTask } from './ui/task-form';
import { StickyNoteGone, StickyNoteSaveConflict } from './ui/sticky-note-editing';
import { StickyNoteFloatLayer } from './ui/sticky-note-float';
import { StickyNoteHub } from './ui/sticky-note-hub';
import {
	STICKY_NOTES_VIEW_TYPE,
	SnowflakeStickyNotesView,
} from './ui/sticky-notes-view';
import type { WikilinkTarget } from './ui/segment-editor-backend';
import {
	revisionTableRows,
	type RevisionNoteReading,
	type RevisionRow,
	type RevisionPanelBridge,
} from './ui/revision-panel';
import {
	collectWikilinkTargets,
	type WikilinkProjectMembers,
	type WikilinkSourceRecord,
} from './ui/wikilink-complete';
import {
	routeNotePane,
	type NotePaneLeaf,
	type NotePaneRoute,
} from './ui/note-pane';
import {
	STATISTICS_VIEW_TYPE,
	SnowflakeStatisticsView,
} from './ui/statistics-view';
import {
	STORY_STRUCTURE_VIEW_TYPE,
	SnowflakeStoryStructureView,
} from './ui/story-structure-view';
import {
	CORKBOARD_SCENE_VIEW,
	DEFAULT_STORY_STRUCTURE_VISUALIZATION,
	readCorkboardPreferences,
	type CorkboardPreferences,
	type CorkboardView,
	type StoryStructureVisualization,
} from './ui/story-structure-state';
import { renderCorkboard } from './ui/corkboard';
import { renderBeatSheet } from './ui/beat-sheet';
import { renderFreeform } from './ui/freeform';
import { renderRelationshipGraph } from './ui/relationship-graph';
import { relationshipGraphMount } from './ui/relationship-graph-canvas';
import { packRgbTriplet, SCENE_MANUSCRIPT_FALLBACK_COLORS, watchInternalPlugins } from './ui/native-graph';
import {
	SceneManuscriptGraphKeeper,
	type SceneManuscriptProject,
} from './ui/scene-manuscript-graph';
import { QUIT_QUIET_MS, holdQuit, writeUnderWay, writesUnderWay } from './ui/pending-writes';
import { freeformCanvasMount } from './ui/freeform-canvas';
import { renderTimeline } from './ui/timeline';
import type {
	SessionPanelBridge,
	SessionPanelContext,
	SessionSetup,
} from './ui/session-panel';
import type {
	EntitiesPanelBridge,
	TrackingKindSection,
} from './ui/entities-panel';
import type { ProsePanelBridge } from './ui/prose-panel';
import type { HistoryAvailability, HistoryPanelBridge } from './ui/history-bridge';
import { addOpenFileRecoveryItem } from './ui/history-menu';
import { historyKindIcon } from './ui/kind-icon';
import { historyKindLabel } from './ui/kind-word';
import {
	ConfirmMemberDeletionModal,
	CreateProjectModal,
	ManageProjectsModal,
	ManagedBoundaryUnlockModal,
	RepairReportModal,
	confirmBoundaryProtectionOff,
	confirmLocalApiToken,
	promptForSegmentTitle,
	promptForSegmentRename,
	confirmSegmentMerge,
	confirmSegmentDelete,
	confirmExportReplace,
	promptForStreamImport,
	type StreamImportChoice,
	counted,
	type SegmentTitlePrompt,
	type CharacterOption,
	type CreateCharacterRequest,
	type CreateProjectRequest,
	type CreateSceneRequest,
	promptForDefinitionKind,
	promptForDefinitionPath,
	promptForEntityReference,
	DailyWordGoalModal,
	SessionSetupModal,
	confirmHighlightRuleDeletion,
	promptForHighlightRule,
	promptForChapterNumberRule,
	confirmChapterNumberRuleDeletion,
	type EntityFormRequest,
	type HighlightRuleFormResult,
	type ChapterNumberRuleFormResult,
	type ManageProjectLists,
	type ManageProjectOption,
	type StartSessionRequest,
	type Translate,
} from './ui/modals';
import { addExportEntries, addSelectionMakers } from './ui/selection-menu';
import {
	FieldPress,
	addClipboardEntries,
	textFieldOf,
	type FieldSpan,
	type TextField,
} from './ui/field-menu';
import { DIALOG_CLASS } from './ui/dialog-class';
import { actTitle } from './ui/beat-sheet-layout';
import { missingResourceWord } from './ui/freeform-faces';
import type {
	AddDefinitionPathResult,
	CharacterViewModel,
	CreatedProject,
	DashboardHost,
	DefinitionFileChoice,
	RenameDefinitionPathResult,
	ManagedSectionIssueViewModel,
	ManuscriptHost,
	ManuscriptModel,
	ManuscriptSegmentText,
	ManuscriptWindowSettings,
	EntityFormIntent,
	SceneFormIntent,
	SegmentNamed,
	SegmentRemoving,
	StepFields,
	KindMutationOutcome,
	ProjectBaseChoice,
	ProjectDashboardModel,
	ProjectHealthFlags,
	ProjectOption,
	RepairReportViewModel,
	SceneViewModel,
	WorldbuildingEntityViewModel,
} from './ui/view-model';
import type { EntityGroupId, PickedEntity } from './ui/entity-form';
import { ManuscriptSaveConflict, kindEntities, nextFocusLevel } from './ui/view-model';
import {
	desktopSystem,
	deviceClass,
	isFoldableDevice,
	isMobileDevice,
	isPhoneBody,
	ribbonMissing,
	statusBarShown,
	watchDeviceClass,
} from './ui/device';
import {
	addToNavigationBar,
	missingFromNavigationBar,
	navigationBarCommands,
} from './ui/navigation-bar';
import { TOOLBAR_FACES_CLASS, WritingFaces } from './ui/writing-faces';
import type { LocalApiSettingsBridge } from './ui/local-api-bridge';
import type { RecordingSettingsBridge } from './ui/recording-bridge';
import { countRecordingIn } from './ui/recording-countdown';
import { confirmRecordingStart } from './ui/recording-dialogs';
import {
	RECORDING_RIBBON_CLASS,
	mountRecordingFace,
	placeRibbonButtonUnder,
	recordingRibbonFace,
} from './ui/recording-face';
import { recordingErrorText, recordingFileName, recordingNoticeKey } from './ui/recording-rows';
import { drawerSideOf, makeWayForDrawer } from './ui/side-drawer';
import { floatPolicy } from './ui/sticky-note-layout';
import { MobileDiagnosticsModal } from './ui/mobile-diagnostics';
import { relabelsHeader } from './ui/leaf-header';

/** Every kind of leaf the plugin draws, each saying its title in the plugin's language. */
const PLUGIN_VIEW_TYPES: ReadonlySet<string> = new Set([
	DASHBOARD_VIEW_TYPE,
	MANUSCRIPT_VIEW_TYPE,
	STORY_STRUCTURE_VIEW_TYPE,
	STATISTICS_VIEW_TYPE,
	STICKY_NOTES_VIEW_TYPE,
	MARGIN_CARDS_VIEW_TYPE,
	CONTENTS_VIEW_TYPE,
]);

const REFRESH_DELAY_MS = 250;
/**
 * How long a flurry of settings writes is gathered before it reaches the disk.
 * A typography slider answers at every stop it crosses so the page follows the
 * hand; the file is written once the hand stops.
 */
const SETTINGS_SAVE_DELAY_MS = 400;
/**
 * How long a port being typed must rest before the local API's listener is
 * moved to it. A port is typed figure by figure, and each figure on the way
 * is a port too: without the rest the listener would stand on 2712 for the
 * moment it takes to type the 5.
 */
const LOCAL_API_PORT_REST_MS = 700;
/** Whose words a caller of the local API writes: never the author's own typing. */
const NOT_THE_AUTHOR: WriteOrigin = { userInput: false };
const FIELDS_RECONCILE_DELAY_MS = 1_000;
const REDUCE_MOTION_CLASS = 'snowflake-method-reduce-motion';
const HIDE_SCROLLBARS_CLASS = 'snowflake-method-hide-scrollbars';
const HIDE_TOOLTIPS_CLASS = 'snowflake-method-hide-tooltips';
/**
 * A box of this plugin's own that holds prose: an input, a textarea, or the
 * editable block the dashboard's steps are written in.
 */
type WritingField = HTMLInputElement | HTMLTextAreaElement | HTMLElement;

function fieldText(field: WritingField): string {
	return field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement
		? field.value
		: proseBoxText(field);
}

/** The words selected in a field, or null when none are. */
function fieldSelection(field: WritingField): string | null {
	if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
		const { selectionStart, selectionEnd } = field;
		return selectionStart !== null &&
			selectionEnd !== null &&
			selectionEnd > selectionStart
			? field.value.slice(selectionStart, selectionEnd)
			: null;
	}
	return proseBoxSelection(field);
}

/**
 * Worn by a window's body while the typography sets the text anywhere but
 * at the start of the line, with the alignment beside it in the
 * stylesheet's own word.
 */
const ALIGN_FIELDS_CLASS = 'snowflake-method-align-fields';
const FIELD_ALIGN_PROPERTY = '--snowflake-method-field-align';
/** Worn by a window's body while the typography sets first lines in, with the measure beside it. */
const INDENT_FIELDS_CLASS = 'snowflake-method-indent-fields';
const FIELD_INDENT_PROPERTY = '--snowflake-method-field-indent';
/** Every property a window's body carries focus mode's fades in. */
const FOCUS_FADE_BODY_PROPERTIES: readonly string[] = Object.values(FOCUS_FADE_PROPERTIES);
/**
 * Worn by a window's body while the author keeps the area around the text
 * dimmed, which is when the ground behind that area is darkened. A body
 * without it leaves the ground to the theme.
 */
const FOCUS_DIM_CLASS = 'snowflake-method-focus-dim';
/** Worn by the main window's body while focus mode reaches past the page being written. */
const FOCUS_APP_CLASS = 'snowflake-method-focus-app';
/** Laid on the leaf that holds the page being written, and on the tab group and splits above it. */
const HOLDS_PAGE_CLASS = 'snowflake-method-holds-page';
/** Laid on the leaf that holds a dashboard, in whichever window it stands. */
const HOLDS_DASHBOARD_CLASS = 'snowflake-method-holds-dashboard';
const SCROLLBAR_WIDTH_PROPERTY = '--snowflake-method-scrollbar-width';
/**
 * The width a scrollbar has on this machine whether or not the plugin's own
 * setting hides it: the boxes keep that much room at their edges either way,
 * so hiding the bars moves no words.
 */
const SCROLLBAR_NATIVE_WIDTH_PROPERTY = '--snowflake-method-scrollbar-native-width';
/** Worn by the measuring probes, which the hiding rules pass over. */
const SCROLLBAR_PROBE_CLASS = 'snowflake-method-scrollbar-probe';
/** Below this width a second pane leaves neither side room to write in. */
const MIN_SPLIT_WIDTH_PX = 900;

/** Whether the document can go full screen at all: WebKit on an iPhone cannot. */
function fullscreenAvailable(doc: Document): boolean {
	return typeof doc.documentElement.requestFullscreen === 'function' && doc.fullscreenEnabled;
}

/** A body carrying no ground at all, which is what taking it off writes. */
const NO_TINT_REACH = tintReach('typography', { tintLight: '', tintDark: '' });

/** The page's ground and how far it reaches, put on one window's body or taken off it. */
function applyTintReach(targetDocument: Document, reach: PresentationStyle): void {
	const body = targetDocument.body;
	for (const [name, value] of Object.entries(reach.properties)) {
		if (value === null) body.style.removeProperty(name);
		else body.style.setProperty(name, value);
	}
	for (const [cls, on] of Object.entries(reach.classes)) body.classList.toggle(cls, on);
}

/** Fields that hold writing. A date, a number, a checkbox holds none. */
const COUNTABLE_FIELD_TYPES = new Set(['text', 'search']);

/** The zone this device cuts its days in, which the history and its files are written in. */
function deviceTimeZone(): string {
	return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** Every file's path at or below a folder, read off the tree Obsidian still holds for a folder just deleted. */
function filePathsBelow(folder: TFolder): string[] {
	const paths: string[] = [];
	const visit = (node: TFolder): void => {
		for (const child of node.children) {
			if (child instanceof TFolder) visit(child);
			else paths.push(child.path);
		}
	};
	visit(folder);
	return paths;
}

/** Per-device localStorage keys: never data.json, which may sync. */
const SESSION_RECOVERY_KEY = 'snowflake-method-session-recovery';
const SESSION_DEVICE_KEY = 'snowflake-method-device-id';
const UNTIMED_RECOVERY_KEY = 'snowflake-method-untimed-recovery';
const HISTORY_HARVEST_KEY = 'snowflake-method-history-harvest';
const HISTORY_LEDGER_PENDING_KEY = 'snowflake-method-history-ledger-pending';
const CORKBOARD_PREFERENCES_KEY = 'snowflake-method-corkboard-preferences';
/** The screen recording's choices: a folder and a recorder of this computer mean nothing on another. */
const SCREEN_RECORDING_KEY = 'snowflake-method-screen-recording';
/** Whether the recording's ribbon button was put in its place on this device, which is done once. */
const SCREEN_RECORDING_RIBBON_KEY = 'snowflake-method-screen-recording-ribbon';
/** The ledger of what a recording borrowed from OBS and has yet to give back. */
const SCREEN_RECORDING_LEDGER_KEY = 'snowflake-method-screen-recording-obs';
/** The Mac's own recorder that runs, kept on the device so one left going by a crash is found and ended. */
const SCREEN_RECORDING_NATIVE_KEY = 'snowflake-method-screen-recording-native';
/** The local API's choices: a port and a listener of this computer mean nothing on another. */
const LOCAL_API_KEY = 'snowflake-method-local-api';
/** The name the local API's access token is kept under in Obsidian's own store for secrets. */
const LOCAL_API_SECRET = 'snowflake-method-local-api';

/**
 * The pomodoro's tomato, drawn here because lucide has none: a round body,
 * a stem, two leaves, on the 100-unit grid `addIcon` hands out.
 */
const POMODORO_ICON = 'snowflake-method-pomodoro';
const POMODORO_SVG = [
	'<g fill="none" stroke="currentColor" stroke-width="8"',
	' stroke-linecap="round" stroke-linejoin="round">',
	'<path d="M50 32 C 28 32 15 46 15 62 a 35 33 0 0 0 70 0 C 85 46 72 32 50 32 Z"/>',
	'<path d="M50 30 V 14"/>',
	'<path d="M50 30 C 43 22 33 19 25 23 c 6 8 16 10 25 7 Z"/>',
	'<path d="M50 30 C 57 22 67 19 75 23 c -6 8 -16 10 -25 7 Z"/>',
	'</g>',
].join('');
/** The symbol each kind of writing session wears: in the session menu, on the running session's face, and on its command. */
const SESSION_TYPE_ICONS: Record<WritingSessionType, string> = {
	stopwatch: 'clock',
	countdown: 'timer',
	pomodoro: POMODORO_ICON,
};

/** One action on the ribbon, and the command that does the same. */
interface RibbonAction {
	icon: string;
	/** The key of its words, which name its command too. */
	key: string;
	/** Its command's id, without the plugin's own in front. */
	command: string;
	/** Whether a phone keeps it: the workspace is not offered there. */
	onPhone: boolean;
	run: () => void;
}

/**
 * How often a field being counted is looked at again. A field can stop
 * existing without a word from the DOM -- closing a modal removes the element
 * that had focus, and removal fires neither blur nor focusout -- so the one
 * count that cannot wait for an event asks again while it stands.
 */
const FIELD_RECHECK_MS = 500;

/** The nearest thing above an element that this plugin put a class on. */
function markedOwnerOf(element: Element): Element | null {
	return element.closest('[class*="snowflake-method-"]');
}

/** The vault path of one of an entity kind's tree root folders. */
function definitionRootPathFor(
	project: KindScope,
	kind: EntityKindId,
	id: DefinitionFileChoice,
): string {
	const kindFolder = entityKindFolder(project, kind);
	return normalizePath(
		`${project.rootPath}/${kindFolder}/${definitionRootNameForFolder(kindFolder, id, project.locale)}`,
	);
}

/**
 * The taxonomy path a stored category link displays. The link's target is
 * the source of truth, so the path is read from it; the alias only answers
 * for a value the root cannot explain.
 */
function categoryDisplayPath(raw: string, categoryRoot: string): string {
	return taxonomyPathFromValue(raw, categoryRoot) ?? raw;
}

/**
 * How much room a scrollbar takes in this window, or null when the window
 * cannot say yet.
 *
 * Overlaid ones, and the ones Obsidian hides outright, take none; the ones
 * Windows and Linux draw take about a dozen pixels. The panels hand that much
 * back out of the padding they already keep, so a scrollbar costs no extra
 * room -- but only a measurement can say whether there is anything to hand
 * back, and a theme can change the answer.
 *
 * Measured the way the panels reserve their room, with `scrollbar-gutter`
 * rather than a forced scrollbar: those are the same number on most machines
 * and need not be, and the number wanted here is the one the stylesheet will
 * actually spend.
 *
 * Null when nothing was laid out. A window still being built measures every
 * box at zero, and zero is a real answer here -- it is the answer for an
 * overlaid scrollbar -- so a zero taken too early cannot afterwards be told
 * from a true one. That is worth guarding rather than rounding off: the
 * padding a panel hands back is `pad - width`, so a width wrongly read as
 * zero gives the whole padding back and then loses the gutter's width off the
 * inside, which walks every field in the dialog left of the title above them.
 */
function measureScrollbarWidth(
	targetDocument: Document,
	{ asDrawn = false }: { asDrawn?: boolean } = {},
): number | null {
	const probe = targetDocument.body.createDiv({ cls: SCROLLBAR_PROBE_CLASS });
	// Dressed here rather than from the stylesheet: this runs before the plugin's
	// own stylesheet reaches the document, and a probe with no scrollbar to
	// measure would quietly report that a scrollbar costs nothing. The bar is
	// asked for inline, because the plugin's own hiding reaches every element
	// through the app's variable as well as through a rule of its own, and
	// only an inline value stands over both: the probe measures the bar the
	// machine draws whether or not the setting hides it. Asked as drawn, it
	// keeps the page's own width instead, so a bar a theme hides costs nothing.
	probe.setCssStyles({
		position: 'absolute',
		top: '-9999px',
		width: '100px',
		height: '100px',
		overflowY: 'auto',
		scrollbarGutter: 'stable',
		...(asDrawn ? {} : { scrollbarWidth: 'auto' }),
		visibility: 'hidden',
	});
	const laidOut = probe.offsetWidth > 0;
	const width = probe.offsetWidth - probe.clientWidth;
	probe.remove();
	return laidOut ? width : null;
}

/** Tab group of a leaf; the companion pane is tracked by this identity. */
type NotePane = WorkspaceLeaf['parent'];

/** A placement naming its note by the path the manuscript lists it under. */
function normalizedPlacement(placement: ChapterPlacement): ChapterPlacement {
	if ('after' in placement) return { after: normalizePath(placement.after) };
	if ('before' in placement) return { before: normalizePath(placement.before) };
	return placement;
}

/** A project found by the scan, as the lists of projects show it. */
function projectOption(project: ProjectRef): ProjectOption {
	return {
		path: project.projectFile,
		rootPath: project.rootPath,
		projectId: project.id,
		title: project.title,
		readOnly: project.readOnly,
		series: project.series,
	};
}

const DOCUMENT_BY_MANAGED_STEP: Readonly<
	Partial<Record<StepId, DocumentType>>
> = {
	1: 'one-sentence-summary',
	2: 'one-paragraph-summary',
	4: 'plot-synopsis',
	6: 'long-synopsis',
};

export default class SnowflakeMethodPlugin
	extends Plugin
	implements DashboardHost, ManuscriptHost
{
	settings: SnowflakeSettings = { ...DEFAULT_SETTINGS };
	projects!: SnowflakeProjectService;
	/** The settings page, kept so a value changed elsewhere can reach its rows. */
	private settingTab: SnowflakeSettingTab | null = null;
	/** The sticky note's button in the ribbon, which the recording's button stands under. */
	private stickyRibbon: HTMLElement | null = null;
	/** The bell between the manuscript streams and the margin card sidebar. */
	readonly marginCards = new MarginCardsHub();
	/** The bell between the streams and the contents sidebar. */
	readonly contents = new ContentsHub();
	private settingsSaveTimer: number | null = null;
	private refreshTimer: number | null = null;
	private projectRescanTimer: number | null = null;
	private refreshProjectLocales = false;
	/** The sticky-note surfaces' own bell, rung once a burst of vault events has settled. */
	private stickyNoteNotifyTimer: number | null = null;
	/** The task board's own bell, rung the same way: for the tasks, or a source a derived card is computed from. */
	private readonly taskBell = this.documentBell('a task board');
	/** The timeline workspaces' bell, for a project's timeline file. */
	private readonly timelineBell = this.documentBell('a timeline workspace');
	/** The beat sheet workspaces' bell, for a project's beat sheet file. */
	private readonly beatSheetBell = this.documentBell('a beat sheet workspace');
	/** The relationship graph workspaces' bell, for a project's relationship graph file. */
	private readonly relationshipGraphBell = this.documentBell('a relationship graph workspace');
	/**
	 * Opens Obsidian's own graph set to a project's scenes and manuscript and
	 * gives the user's graph options back when the last such tab closes. The
	 * options it keeps for a project live in the relationship graph file, so
	 * every write goes through that file's gate.
	 */
	private readonly sceneManuscriptGraph = new SceneManuscriptGraphKeeper({
		app: this.app,
		stored: async (project) => {
			const resolved = await this.resolveProject(project.projectFile);
			if (resolved === null) return null;
			return (await this.projects.relationshipGraph.read(resolved)).sceneManuscript;
		},
		store: (project, options) => {
			const { write } = this.documentGates(this.relationshipGraphBell, () => project.projectFile);
			return write((resolved) => this.projects.relationshipGraph.saveSceneManuscriptOptions(resolved, options));
		},
		clear: (project) => {
			const { write } = this.documentGates(this.relationshipGraphBell, () => project.projectFile);
			return write((resolved) => this.projects.relationshipGraph.clearSceneManuscriptOptions(resolved));
		},
		colors: () => {
			const body = this.app.workspace.containerEl.doc.body;
			const style = body.win.getComputedStyle(body);
			return {
				scenes: packRgbTriplet(style.getPropertyValue('--color-orange-rgb'), SCENE_MANUSCRIPT_FALLBACK_COLORS.scenes),
				manuscript: packRgbTriplet(style.getPropertyValue('--color-blue-rgb'), SCENE_MANUSCRIPT_FALLBACK_COLORS.manuscript),
			};
		},
		later: (callback, ms) => {
			const win = this.app.workspace.containerEl.win;
			const timer = win.setTimeout(callback, ms);
			return () => win.clearTimeout(timer);
		},
		fail: (error) => {
			this.showError(error);
		},
	});
	/** The freeform workspaces' bell, for any of a project's views. */
	private readonly freeformBell = this.documentBell('a freeform workspace');
	/**
	 * The writing count and the writing session wherever they show: the
	 * status bar on the desktop, and on mobile, where the app hides the
	 * status bar, the stream's and the dressed notes' toolbars.
	 */
	private readonly writingFaces = new WritingFaces({
		openCountMenu: (event) => {
			this.openWritingCountMenu(event);
		},
		openSessionMenu: (event) => {
			this.openWritingSessionMenu(event);
		},
		appeared: (kind) => {
			if (kind === 'count') this.scheduleWritingCountRefresh(0);
			else this.repaintWritingSession();
		},
	});
	sessions!: WritingSessionService;
	history!: ModificationHistoryService;
	/** The screen recording, on the desktop alone: null on a phone or a tablet, where nothing records. */
	private recording: ScreenRecordingService | null = null;
	/** The recording's choices as last read from the device. */
	private recordingChoices: RecordingPreferences | null = null;
	/** The way a walk gives way while the window is out of sight, made the first time one does. */
	private hiddenTurns: MessageTurns | null = null;
	/** The local API, on the desktop alone: null on a phone or a tablet, where nothing listens and no command answers. */
	private localApi: LocalApi | null = null;
	/** The local API's choices as last read from the device. */
	private localApiChoices: LocalApiPreferences | null = null;
	/** The rest a typed port is given, and whoever waits for the listener to be moved once it is over. */
	private localApiPortTimer: number | null = null;
	private readonly localApiPortWaiters: (() => void)[] = [];
	/** What every sticky-note surface shares: claims, the device's memory of the panels, the bell. */
	stickyNoteHub!: StickyNoteHub;
	/** The floating sticky notes, one layer per window, made when a window first floats one. */
	private readonly stickyLayers = new Map<Document, StickyNoteFloatLayer>();
	/** The ribbon's buttons with the key each tooltip is said by, to say them again in another language. */
	private readonly ribbonLabels: { el: HTMLElement; key: string }[] = [];
	/** The project the layers were last reconciled to; undefined before the first pass. */
	private stickyFloatsProject: string | null | undefined = undefined;
	/** The chapters the relink sweep read, each under the stamp it was read at. */
	private readonly sweptBodies = new Map<string, { stamp: string; body: string }>();
	private lastFocusLevel: ManuscriptFocusLevel = 'off';
	private sessionShown: { text: string; tooltip: string; look: string } | null =
		null;
	private writingCountTimer: number | null = null;
	/** When the pending count is due, so a later request cannot delay it. */
	private writingCountDue = 0;
	/** Ticks per refresh, so a slow count cannot paint over a newer one. */
	private writingCountSequence = 0;
	/** What the status bar last said, so an unchanged count repaints nothing. */
	private writingCountShown: { line: string; breakdown: string } | null = null;

	/**
	 * The last buffer counted and what it came to. A caret step schedules a
	 * recount, but the buffer it lands in is nearly always the buffer the
	 * last count read: holding an arrow key must not re-parse a novel-sized
	 * note four times a second to re-derive the same number. One slot each,
	 * because the hot pattern is "same text as a moment ago", and the slot is
	 * checked by comparing the text itself -- an identity that cannot go
	 * stale, whatever path the change arrived by.
	 */
	private bufferCountMemo: {
		body: string;
		declared: DocumentType | null;
		options: NoteCountOptions;
		count: WritingCount;
	} | null = null;

	/** The same, for the marked section under the caret. */
	private sectionCountMemo: {
		body: string;
		from: number;
		to: number;
		options: NoteCountOptions;
		count: WritingCount;
	} | null = null;

	/**
	 * The entity matcher per snapshot. A snapshot object stands until the
	 * project's tree digest moves, so a quiet stream refresh answers here
	 * without so much as a fingerprint; the service's own fingerprint slot
	 * then keeps the automaton across digest moves that left the roster
	 * alone.
	 */
	private readonly entityMatcherMemo = new WeakMap<
		ProjectSnapshot,
		EntityMatcher
	>();
	/** The compiled highlight rules, valid while their fingerprint holds. */
	private highlightRuleSet: CompiledHighlightRules | null = null;
	/**
	 * The plugin's own field the count last followed focus to. Focus events
	 * arrive from every corner of the app, and most of them change nothing
	 * about which writing is being counted.
	 */
	private writingCountField: Element | null = null;
	/** Set on teardown: no count may paint into a status bar that is gone. */
	private unloading = false;
	/**
	 * True once the page is on its way out: a quit has been announced, or
	 * the page is being reloaded or closed. A page going away reports itself
	 * hidden as it goes, and nothing may be started then: a write begun in a
	 * dying page is cut after its file has been emptied and before a word of
	 * it is written.
	 */
	private pageLeaving = false;
	/** What is selected in the focused native Markdown editor, or null. */
	private editorFocus: EditorFocusReport | null = null;
	/** The selection a right-click found in a box, for the menu over it. */
	private readonly fieldPress = new FieldPress();
	/** Reject an earlier tab activation when its deferred load finishes late. */
	private projectLeafActivation = 0;
	/** Which sidebars solo folded away, so leaving it unfolds only those. */
	private soloCollapsed: { left: boolean; right: boolean } | null = null;
	/** Whether solo took the window full screen, so leaving it lets go. */
	private soloFullscreen = false;
	/** Every document wearing the plugin's body classes, popouts included. */
	private readonly dressedDocuments = new Set<Document>();
	private readonly scrollbarDocuments = new Set<Document>();

	/**
	 * One hidden probe per published document, watched for size: macOS swaps
	 * overlay scrollbars for classic ones when a mouse arrives, silently and
	 * mid-session, and the probe's content box is the one thing in the page
	 * that provably moves when it happens. The observer re-publishes the
	 * measured width the moment it fires, so the panels and tables reading
	 * it never sit a whole focus-cycle out of date.
	 */
	private readonly scrollbarSentinels = new Map<
		Document,
		{ probe: HTMLElement; observer: ResizeObserver }
	>();
	private resolveProjectScanReady: () => void = () => undefined;
	/** Whether projects can be listed yet, for whoever asks without meaning to wait. */
	private projectScanIsReady = false;
	/** Vault discovery must not contribute to the plugin onload critical path. */
	private readonly projectScanReady = new Promise<void>((resolve) => {
		this.resolveProjectScanReady = resolve;
	});
	private projectDiscoveryPromise: Promise<ProjectRef[]> | null = null;
	/**
	 * Counts every change to what a dashboard draws: a file of the vault's,
	 * the app's reading of a note's properties, a setting, and anyone asking
	 * the dashboards to read again. It only ever grows, and `dashboardEpoch`
	 * hands it out.
	 */
	private dashboardDataChanges = 0;
	/** What the last scan found, as one line: the roster's followers are told only when it moves. */
	private rosterSignature: string | null = null;
	/** The books an update can come from, by project id, kept with the scan: the dashboard model asks on every refresh. */
	private readonly updatableSiblingsByProject = new Map<string, Promise<ProjectRef[]>>();
	private currentProjectLocale: ProjectLanguage | null = null;
	private notePane: NotePane | null = null;
	private readonly projectLocalesById = new Map<string, ProjectLanguage>();
	/** Root folders of the projects discovered under the configured root. */
	private readonly knownProjectRoots = new Set<string>();
	/**
	 * Each discovered project's language by root folder, the read-only ones
	 * too: what the dress on a note and its bar speak, which reach a project
	 * a newer build wrote as much as any other.
	 */
	private readonly projectLocalesByRoot = new Map<string, ProjectLanguage>();
	/** Whether a scan has filled the roster, which until then is read from the paths alone. */
	private rosterScanned = false;
	/** The manuscript's dress on notes in tabs of Obsidian's own. */
	private notePresentation: NotePresentation | null = null;
	/** The formatting bar above every note the dress reaches. */
	private noteToolbars: NoteToolbars | null = null;
	/** The stream's mention marks on the dressed notes of a project. */
	private noteMentions: NoteMentions | null = null;
	/** The folders the explorer tools reach: the known roots, and the archived projects beside them. */
	private readonly explorerRoots = new Set<string>();
	/** The plugin's hand in the file explorer, made once the layout is ready and while its scope is not off. */
	private explorer: ExplorerEnhancer | null = null;
	/** The tools' own life within the plugin's: ending it takes their listeners and their dress away together. */
	private explorerLife: Component | null = null;
	/**
	 * The discovered projects by root folder, for resolving which project a
	 * path belongs to without a read: the untimed tracking asks on every edit
	 * anywhere in the vault. Read-only projects are left out, because nothing
	 * records into them.
	 */
	private readonly knownProjectsByRoot = new Map<string, ProjectRef>();
	/** Draft notes a project links to from outside its own folder, by root. */
	private readonly externalDrafts = new Map<string, string>();
	/** Member notes waiting for the fields-block reconcile pass. */
	private readonly pendingFieldsReconciles = new Set<string>();
	private fieldsReconcileTimer: number | null = null;
	/**
	 * How many batches hold the reconcile pass off: a migration, an import,
	 * a caller of the local API rewriting many notes, each of which leaves
	 * every block right anyway. A count and not a switch, since the author's
	 * own batch and a caller's can run at once, and the first to end must
	 * not let the pass loose on the other.
	 */
	private fieldsReconcileHolds = 0;
	/** Project health flags by project root path; see projectHealthFlags(). */
	private readonly projectHealth = new Map<
		string,
		Promise<ProjectHealthFlags>
	>();
	/**
	 * The flags last worked out for each project, by its root path: what the
	 * switcher's row wears, asked for as the list opens. Kept while a newer
	 * reading is under way, so a row does not lose its warning for the beat
	 * between a change to the project and the reading after it.
	 */
	private readonly projectHealthKnown = new Map<string, ProjectHealthFlags>();
	private settingsSaveQueue: Promise<void> = Promise.resolve();
	readonly t = (
		key: string,
		vars?: Record<string, string | number>,
	): string => translate(this.currentLocale(), key, vars);
	private readonly globalT = (
		key: string,
		vars?: Record<string, string | number>,
	): string =>
		translate(
			resolveGlobalLocale(this.settings.uiLocale, moment.locale()),
			key,
			vars,
		);

	/**
	 * The app's own surfaces that speak about a project rather than about the
	 * app: the status bar, its menus, and the notices they raise. They follow
	 * the project the author is working in, the way the dashboard and the
	 * statistics panels do, so one window is not saying the same thing in two
	 * languages at once.
	 *
	 * The command palette keeps `globalT`. Its names are registered once at
	 * load and cannot be re-registered, so a palette that followed the project
	 * would only ever show whichever language happened to be current at start.
	 */
	private readonly projectT = (
		key: string,
		vars?: Record<string, string | number>,
	): string => this.translateForProject(null, key, vars);

	readonly translateForProject = (
		locale: ProjectLanguage | null,
		key: string,
		vars?: Record<string, string | number>,
	): string => translate(this.localeForProject(locale), key, vars);

	/**
	 * The language a surface for a project speaks: the one the settings name,
	 * else that project's own, else the language of the project being worked
	 * in. Its words are read in it and its numbers written in it, so the one
	 * answer serves both and the two never part.
	 */
	readonly localeForProject = (
		locale: ProjectLanguage | null,
	): ProjectLanguage =>
		resolveLocale(
			this.settings.uiLocale,
			moment.locale(),
			locale ?? this.currentProjectLocale ?? this.resolvedDefaultProjectLocale(),
		);

	async onload(): Promise<void> {
		await this.loadSettings();
		this.registerEvent(
			this.app.workspace.on('window-open', (_workspaceWindow, targetWindow) => {
				this.applyBodyPreferencesToDocument(targetWindow.document);
				this.publishScrollbarWidthToDocument(targetWindow.document);
				this.registerDomEvent(targetWindow, 'focus', () => {
					this.publishScrollbarWidthToDocument(targetWindow.document);
					this.tellRecording('focused', targetWindow);
				});
				// A recording of Obsidian alone takes the new window in.
				this.tellRecording('opened', targetWindow);
				// A popout carries writing surfaces of its own, and a session
				// must hear the typing in them.
				this.registerWritingSurfaceWatch(targetWindow.document);
				this.registerFieldMenu(targetWindow.document);
			}),
		);
		this.registerEvent(
			this.app.workspace.on('window-close', (_workspaceWindow, targetWindow) => {
				targetWindow.document.body.classList.remove(
					REDUCE_MOTION_CLASS,
					HIDE_SCROLLBARS_CLASS,
					HIDE_TOOLTIPS_CLASS,
					ALIGN_FIELDS_CLASS,
					INDENT_FIELDS_CLASS,
					FOCUS_DIM_CLASS,
				);
				targetWindow.document.body.style.removeProperty(FIELD_ALIGN_PROPERTY);
				targetWindow.document.body.style.removeProperty(FIELD_INDENT_PROPERTY);
				for (const property of FOCUS_FADE_BODY_PROPERTIES) {
					targetWindow.document.body.style.removeProperty(property);
				}
				applyTintReach(targetWindow.document, NO_TINT_REACH);
				this.dressedDocuments.delete(targetWindow.document);
				targetWindow.document.body.style.removeProperty(
					SCROLLBAR_WIDTH_PROPERTY,
				);
				targetWindow.document.body.style.removeProperty(
					SCROLLBAR_NATIVE_WIDTH_PROPERTY,
				);
				this.scrollbarDocuments.delete(targetWindow.document);
				this.dropScrollbarSentinel(targetWindow.document);
				// The popout's floating notes go with it, their memory kept.
				this.stickyLayers.get(targetWindow.document)?.destroy();
				this.stickyLayers.delete(targetWindow.document);
				// A recording lets go of a window that is no longer there.
				this.recording?.windowClosed(targetWindow);
			}),
		);
		this.applyBodyPreferences();
		// The manuscript's dress on notes in tabs of Obsidian's own, as far as
		// the typography's scope reaches: every note view dressed afresh when
		// the layout changes, a tab opens a note or a tab comes to the front --
		// the three moments a note can newly be on screen -- with the stream's
		// bar above each, and in each one's editor what the stream's editors
		// carry: the line marks that go with the dress, Enter as the paragraph
		// break, typewriter scrolling, and a project's mention marks and the
		// paragraph focus mode keeps, put in once the project service below
		// stands. All worn by an editor only while its note is one the scope
		// reaches.
		this.notePresentation = new NotePresentation({
			look: () => this.manuscriptPresentation(),
			scope: () => this.settings.manuscriptPresentationScope,
			standing: (path) => this.noteStanding(path),
			notes: () => this.openNotes(),
		});
		this.noteToolbars = new NoteToolbars({
			app: this.app,
			t: (path) => (key, vars) =>
				this.translateForProject(
					path === null ? null : this.noteStanding(path).locale,
					key,
					vars,
				),
			locale: (path) =>
				this.localeForProject(
					path === null ? null : this.noteStanding(path).locale,
				),
			wears: (path) => this.notePresentation?.wears(path) === true,
			notes: () => this.openNotes(),
			settings: () => ({
				typewriter: this.settings.manuscriptTypewriter,
				focusLevel: this.effectiveFocusLevel(),
				enterParagraph: this.settings.manuscriptEnterParagraph,
				presentation: this.manuscriptPresentation(),
				recentFonts: this.settings.manuscriptRecentFonts,
				mentions: {
					mentionHighlight: this.settings.manuscriptMentionHighlight,
					sensitiveHighlight: this.settings.sensitiveHighlight,
					dialoguePresentation: this.settings.dialoguePresentation,
					customHighlights: this.settings.customHighlightsEnabled,
				},
			}),
			setPresentation: (patch) => this.setManuscriptPresentation(patch),
			setEnterParagraph: (on) => this.setManuscriptEnterParagraph(on),
			toggleTypewriter: () => this.toggleManuscriptMode('typewriter'),
			toggleFocus: () => this.toggleManuscriptMode('focus'),
			inProject: (path) => this.dressedNoteProject(path) !== null,
			mentionModes: {
				setMentionHighlight: (mode) => this.setManuscriptMentionHighlight(mode),
				setSensitiveHighlight: (on) => this.setSensitiveHighlight(on),
				setDialoguePresentation: (mode) => this.setDialoguePresentation(mode),
				setCustomHighlights: (on) => this.setCustomHighlights(on),
			},
			exportNote: (path) => this.exportNote(path),
			mountFaces: (bar) => this.mountWritingFaces(bar),
			openSelectionMenu: (path, selection, save, event) => {
				this.openNoteSelectionMenu(path, selection, save, event);
			},
			showError: (error) => {
				this.showError(error);
			},
		});
		// The stream's mention marks on the dressed notes of a project: in
		// each one's editor, through the extension below, and in its reading
		// view, section by section as the app draws it, both from the feed
		// the note's project gives.
		this.noteMentions = new NoteMentions({
			projectOf: (path) => this.dressedNoteProject(path),
			feed: (projectPath) => this.noteMentionFeed(projectPath),
			mode: () => this.settings.manuscriptMentionHighlight,
			documentType: (path) => {
				const frontmatter = this.app.metadataCache.getCache(path)?.frontmatter;
				const declared = frontmatter === undefined ? null : documentTypeOf(frontmatter);
				return isDocumentType(declared) ? declared : null;
			},
			notes: () => this.openNotes(),
			t: (path) => (key, vars) =>
				this.translateForProject(this.noteStanding(path).locale, key, vars),
			openMember: (memberPath) => this.openManagedFile(memberPath),
			editMember: (projectPath, memberPath) =>
				this.editMentionedEntity(projectPath, memberPath),
			addIgnore: (projectPath, rule) => this.addMentionIgnore(projectPath, rule),
			replaceInFile: (path, from, to, expected, insert) =>
				this.replaceInNote(path, from, to, expected, insert),
			showError: (error) => {
				this.showError(error);
			},
		});
		this.registerMarkdownPostProcessor((el, ctx) => {
			this.noteMentions?.dressSection(el, ctx);
		});
		this.register(() => {
			this.noteMentions?.destroy();
			this.noteMentions = null;
			this.noteToolbars?.destroy();
			this.noteToolbars = null;
			// The app is handed back as it stands: no note keeps the dress, or
			// the project's language, once the plugin is gone.
			this.notePresentation?.undressAll();
			this.notePresentation = null;
		});
		this.registerEvent(
			this.app.workspace.on('layout-change', () => {
				this.dressNotes();
			}),
		);
		this.registerEvent(
			this.app.workspace.on('file-open', () => {
				this.dressNotes();
			}),
		);
		this.registerEvent(
			this.app.workspace.on('active-leaf-change', () => {
				this.dressNotes();
			}),
		);
		// A theme can restyle scrollbars, which changes how much room they take.
		this.registerEvent(
			this.app.workspace.on('css-change', () => this.publishScrollbarWidth()),
		);
		// So can the machine, without saying so. macOS draws overlaid bars that
		// take no room and classic ones that take about a dozen pixels, and it
		// changes its mind when a mouse is plugged in or the setting is touched
		// -- neither of which this plugin hears about. The panels and tables
		// hand back exactly this many pixels out of their own padding, so a
		// number that has gone stale walks a table's body out of line with its
		// header. Asked again whenever the window comes forward, which is when
		// an author returns from having changed such a thing, and written back
		// only when it moved.
		this.registerDomEvent(window, 'focus', () => {
			this.publishScrollbarWidth();
			this.tellRecording('focused', window);
		});
		this.publishScrollbarWidth();
		// Again once there is a workspace to measure against. The load above runs
		// while Obsidian is still assembling its window, where every box measures
		// zero -- and zero is what a machine with overlaid scrollbars truthfully
		// reports, so it stands unchallenged for the rest of the session.
		this.app.workspace.onLayoutReady(() => {
			this.publishScrollbarWidth();
		});
		this.register(() => {
			for (const targetDocument of this.dressedDocuments) {
				targetDocument.body.classList.remove(
					REDUCE_MOTION_CLASS,
					HIDE_SCROLLBARS_CLASS,
					HIDE_TOOLTIPS_CLASS,
					ALIGN_FIELDS_CLASS,
					INDENT_FIELDS_CLASS,
					FOCUS_DIM_CLASS,
				);
				targetDocument.body.style.removeProperty(FIELD_ALIGN_PROPERTY);
				targetDocument.body.style.removeProperty(FIELD_INDENT_PROPERTY);
				for (const property of FOCUS_FADE_BODY_PROPERTIES) {
					targetDocument.body.style.removeProperty(property);
				}
				applyTintReach(targetDocument, NO_TINT_REACH);
			}
			this.dressedDocuments.clear();
			for (const targetDocument of this.scrollbarDocuments) {
				targetDocument.body.style.removeProperty(SCROLLBAR_WIDTH_PROPERTY);
				targetDocument.body.style.removeProperty(SCROLLBAR_NATIVE_WIDTH_PROPERTY);
			}
			this.scrollbarDocuments.clear();
			for (const targetDocument of [...this.scrollbarSentinels.keys()]) {
				this.dropScrollbarSentinel(targetDocument);
			}
		});
		this.projects = new SnowflakeProjectService(
			this.app.vault,
			this.app.fileManager,
			this.app.metadataCache,
			this.settings.projectRoot,
			{
				// The session device id names the mention index file too: one
				// identity per install, and vault sync never contests either.
				deviceId: () => this.writingSessionDeviceId(),
				now: () => Date.now(),
				// The ignores are the reader's own choices: a quarantine is
				// told the way a session file's is, never silently.
				onCorrupt: (path) => {
					new Notice(
						this.projectT('mention.notice.ignoresPreserved', { path }),
					);
				},
				// Told apart from the ignores above, because they are not the
				// same loss: what was set aside here is every proposal the
				// author had standing in this project.
				onRevisionsCorrupt: (path) => {
					new Notice(
						this.projectT('manuscript.revision.corruptPreserved', { path }),
					);
				},
				// Not a loss and not damage: another device wrote the file with
				// a build that knows more than this one, and this one has left
				// it exactly as it found it.
				onRevisionsForeign: () => {
					new Notice(this.projectT('manuscript.revision.newerSchema'));
				},
				// The foreshadowing file, told apart the same two ways.
				onForeshadowingCorrupt: (path) => {
					new Notice(
						this.projectT('manuscript.foreshadowing.corruptPreserved', {
							path,
						}),
					);
				},
				onForeshadowingForeign: () => {
					new Notice(this.projectT('manuscript.foreshadowing.newerSchema'));
				},
				// The task file, told apart the same two ways.
				onTasksCorrupt: (path) => {
					new Notice(this.projectT('tasks.corruptPreserved', { path }));
				},
				onTasksForeign: () => {
					new Notice(this.projectT('tasks.newerSchema'));
				},
				// The timeline file, told apart the same two ways.
				onTimelineCorrupt: (path) => {
					new Notice(this.projectT('timeline.corruptPreserved', { path }));
				},
				onTimelineForeign: () => {
					new Notice(this.projectT('timeline.newerSchema'));
				},
				// The beat sheet file, told apart the same two ways.
				onBeatSheetCorrupt: (path) => {
					new Notice(this.projectT('beatSheet.corruptPreserved', { path }));
				},
				onBeatSheetForeign: () => {
					new Notice(this.projectT('beatSheet.newerSchema'));
				},
				// The relationship graph's file, told apart the same two ways.
				onRelationshipGraphCorrupt: (path) => {
					new Notice(this.projectT('relationshipGraph.corruptPreserved', { path }));
				},
				onRelationshipGraphForeign: () => {
					new Notice(this.projectT('relationshipGraph.newerSchema'));
				},
				// A freeform view's file, told apart the same two ways.
				onFreeformCorrupt: (path) => {
					new Notice(this.projectT('freeformCanvas.corruptPreserved', { path }));
				},
				onFreeformForeign: () => {
					new Notice(this.projectT('freeformCanvas.newerSchema'));
				},
				// The main window's clock, as the sessions take theirs: a
				// popout closing never takes the flush timer with it.
				timers: {
					set: (handler, ms) => window.setTimeout(handler, ms),
					clear: (handle) => {
						window.clearTimeout(handle as number);
					},
					// A walk gives way to the screen on a clock of no delay.
					// Out of sight there is no screen to give way to, and
					// the clock there is handed out late, so the walk gives
					// way by a message to itself instead: a caller of the
					// local API asks while Obsidian sits behind another app.
					turn: (handler) => {
						if (this.app.workspace.containerEl.doc.hidden) {
							this.hiddenTurns ??= createMessageTurns();
							this.hiddenTurns.take(handler);
						} else {
							window.setTimeout(handler, 0);
						}
					},
				},
			},
		);
		// The service says what stands in a dressed export and where it goes.
		// What draws one needs a window, and the windows are here.
		this.projects.exporter.rich = this.richExportPort();
		// The vault's changes are counted from here on, twice over. While the
		// repository's count stands still the project service keeps what it
		// worked out from the tree, and while the host's own stands still a
		// dashboard keeps the model it drew.
		this.register(this.watchVault());
		// The app reads a note's properties a beat after the note is written,
		// and the project is read through that reading: its arrival is a
		// change to what a dashboard would draw, like the write before it.
		// The project service is told which note it was: a snapshot it read
		// before the index caught up is told apart by that.
		this.registerEvent(
			this.app.metadataCache.on('changed', (file) => {
				this.projects.indexMoved(file.path);
				this.touchDashboardData();
			}),
		);
		this.registerEvent(
			this.app.metadataCache.on('deleted', (file) => {
				this.projects.indexMoved(file.path);
				this.touchDashboardData();
			}),
		);
		// The dress's editor extensions, once there is a project service to say
		// where a note stands: a note already open when the plugin loads -- an
		// update, or the plugin turned back on -- has its editor's extensions
		// built here and now, and each one asks at once.
		this.registerEditorExtension([
			paragraphLinesWhen((view) => this.editorDressed(view)),
			paragraphBreakWhen(
				(view) => this.settings.manuscriptEnterParagraph && this.editorDressed(view),
			),
			typewriterWhen(
				(state) => this.settings.manuscriptTypewriter && this.stateDressed(state),
			),
			caretParagraphWhen((view) => this.editorInProject(view)),
			mentionHighlights({
				reaches: (view) => this.noteEditorReached(view),
				marks: (body, view) => this.noteEditorMarks(view, body),
			}),
			// Where a right-click landed, for the mention under it: the app
			// builds its menu after the click, and does not say where it was.
			EditorView.domEventObservers({
				contextmenu: (event, view) => {
					this.noteMentions?.pointAt(view, event);
				},
			}),
		]);
		this.sessions = new WritingSessionService({
			repository: this.projects.repository,
			writingCount: this.projects.writingCount,
			scope: () => this.settings.sessionScope,
			goalScope: () => this.settings.sessionDailyGoalScope,
			recovery: {
				load: () => this.app.loadLocalStorage(SESSION_RECOVERY_KEY) as unknown,
				save: (snapshot) => {
					this.app.saveLocalStorage(SESSION_RECOVERY_KEY, snapshot);
				},
			},
			deviceId: () => this.writingSessionDeviceId(),
			isNoteOpen: (path) => this.isNoteOpenInEditor(path),
			trackUntimed: () => this.settings.sessionTrackUntimedWords,
			projectAtPath: (path) => this.projectRefAtPath(path),
			countOptions: () => this.writingCountOptions(),
			untimedRecovery: {
				load: () =>
					this.app.loadLocalStorage(UNTIMED_RECOVERY_KEY) as unknown,
				save: (snapshot) => {
					this.app.saveLocalStorage(UNTIMED_RECOVERY_KEY, snapshot);
				},
			},
			// The plugin-lifetime clock: the main window's, so a popout
			// closing can never take the session's ticker with it.
			timers: {
				set: (handler, ms) => window.setTimeout(handler, ms),
				clear: (handle) => window.clearTimeout(handle as number),
			},
		});
		// The modification history: the copies File recovery keeps are counted
		// behind the setting, the plugin's own changes are kept in a ledger, and
		// the sessions' tallies are read through the service above. Its
		// cursor and its pending events stay on this device, like the sessions'.
		this.history = new ModificationHistoryService({
			repository: this.projects.repository,
			writingCount: this.projects.writingCount,
			tallies: this.sessions,
			reader: () => this.snapshotStoreReader(),
			projects: () => [...this.knownProjectsByRoot.values()],
			projectAtPath: (path) => this.projectRefAtPath(path),
			frontmatterNow: (path) => this.frontmatterNow(path),
			countOptions: () => this.writingCountOptions(),
			cursor: {
				load: () => this.app.loadLocalStorage(HISTORY_HARVEST_KEY) as unknown,
				save: (cursor) => {
					this.app.saveLocalStorage(HISTORY_HARVEST_KEY, cursor);
				},
			},
			pending: {
				load: () => this.app.loadLocalStorage(HISTORY_LEDGER_PENDING_KEY) as unknown,
				save: (pending) => {
					this.app.saveLocalStorage(HISTORY_LEDGER_PENDING_KEY, pending);
				},
			},
			mint: () => `history-event-${randomUuid()}`,
			deviceId: () => this.writingSessionDeviceId(),
			timezone: () => deviceTimeZone(),
			timers: {
				set: (handler, ms) => window.setTimeout(handler, ms),
				clear: (handle) => window.clearTimeout(handle as number),
			},
			// A phone reads the store on battery: it rests three times as long
			// between passes, and a pass due while the app is out of sight waits.
			intervalMs: () => (isMobileDevice() ? HARVEST_INTERVAL_MOBILE_MS : HARVEST_INTERVAL_MS),
			hidden: () => this.app.workspace.containerEl.doc.hidden,
		});
		this.stickyNoteHub = new StickyNoteHub({
			load: () => this.app.loadLocalStorage(STICKY_NOTE_LOCAL_STATE_KEY) as unknown,
			save: (state) => {
				this.app.saveLocalStorage(STICKY_NOTE_LOCAL_STATE_KEY, state);
			},
		});
		// The plugin's own saves are how modal and dashboard writing keeps
		// crediting words, now that vault events answer only for strangers.
		this.projects.repository.onBodyWrite = (path, before, after, userInput) => {
			this.sessions.notePersistedByPlugin(path, before, after, userInput);
		};
		// The screen recording belongs to the device and to no project. It is
		// made only where there is a desktop to record: a phone or a tablet has
		// neither the Mac's recorder nor OBS, and never reaches for Node.
		this.recording = desktopSystem() === null ? null : this.createScreenRecording();
		// The local API likewise: it is made only where there is a desktop to
		// answer on. Making it opens nothing. Its listener is started below,
		// once the layout stands, and only where the device's choices say so.
		this.localApi = desktopSystem() === null ? null : this.createLocalApiDoors();
		if (this.localApi !== null) {
			this.registerLocalApiCommand(this.localApi);
			this.followLocalApiToken(this.localApi);
		}
		// And the history hears what the plugin itself made: a note created,
		// and every task, foreshadowing and revision the services write.
		this.projects.repository.onManagedFileCreated = (path, content, userInput) => {
			this.history.noteCreated(path, content, userInput);
		};
		// A note taken into a project where it lay arrives with its words, as
		// one copied in does, and none of them were typed here: the history
		// says it came, and the sessions read it afresh and credit nothing.
		this.projects.repository.onManagedFileAdopted = (path, content) => {
			this.sessions.noteAdopted(path);
			this.history.noteCreated(path, content, false);
		};
		this.projects.tasks.onEvent = (project, event) => {
			this.history.taskEvent(project, event);
		};
		this.projects.foreshadowing.onEvent = (project, event) => {
			this.history.threadEvent(project, event);
		};
		this.projects.revisions.onEvent = (project, event) => {
			this.history.revisionEvent(project, event);
		};
		// And a merge's absorbed segment reports what it held, so the removal
		// weighs against the text the merge credits into the survivor. A
		// segment is the manuscript's by definition, which is what the note
		// itself can no longer be asked once it is gone.
		this.projects.manuscript.onSegmentRemoved = (path, body) => {
			this.sessions.noteRemovedByPlugin(path, body, { manuscript: true });
		};
		// A note made beside another, or ahead of them all, is written into
		// the order the author dragged that folder into, where there is one:
		// left out, its name would fall after every row they placed. A note
		// that stood in the folder already is taken from where it stood.
		this.projects.manuscript.onSegmentPlaced = (path, place, standing) => {
			const orders = (standing ? moveInOrders : placeInOrders)(this.settings.explorerOrders, path, place);
			if (orders === this.settings.explorerOrders) return;
			this.settings.explorerOrders = orders;
			this.armSettingsSave();
			this.explorer?.ordersChanged();
		};
		// A body reaching the file may have carried revised text to new
		// offsets: the store is brought level quietly, once, for every writer
		// alike, and only a real move re-dresses anything.
		this.projects.manuscript.onSegmentWritten = (path, body) => {
			// It notes its own writes as on their way: it follows a save
			// unasked, and a quit that waited for the save alone would cut it short.
			void this.levelMarginRecords(path, body).catch(() => undefined);
		};
		// And text that walks from one note into another takes its revisions
		// with it. `left` is the departing note as it stood, which is what
		// sorts the travellers from the stayers -- by where their words
		// actually were rather than by where the store last wrote them down.
		// Both bodies are written by the time this fires, so the levelling
		// afterwards reads what stands in the note that received them.
		this.projects.manuscript.onSegmentTextCarried = (
			from,
			into,
			left,
			at,
			shift,
		) => {
			// Answered as a promise so a split can wait for the travellers to
			// have left before the head is levelled.
			return (async () => {
				const project = this.projectRefAtPath(into);
				if (project === null) return;
				// Every file at once, one levelling read and one announce.
				const stores = this.projects.marginRecords;
				const carried = await Promise.all(
					stores.map((store) =>
						store.carryTextBetweenNotes(project, from, into, left, at, shift),
					),
				);
				if (!carried.some(Boolean)) return;
				const { body } = await this.readManuscriptSegment(into);
				await Promise.all(
					stores
						.filter((_store, index) => carried[index] === true)
						.map((store) => store.refreshAnchorsOnSave(project, into, body)),
				);
				await this.announceMarginRecordsChanged();
			})().catch(() => undefined);
		};
		this.lastFocusLevel = this.settings.manuscriptFocusLevel;
		this.registerManagedSectionEditor();
		// The three views of the main area say that no note is in front while
		// one of them is, and keep their tab when the next note is opened: see
		// claimMainAreaTab. The sidebar's views below stay side panes.
		const { workspace } = this.app;
		this.registerView(
			DASHBOARD_VIEW_TYPE,
			(leaf) => claimMainAreaTab(new SnowflakeDashboardView(leaf, this), workspace),
		);
		this.registerView(
			MANUSCRIPT_VIEW_TYPE,
			(leaf) => claimMainAreaTab(new SnowflakeManuscriptView(leaf, this), workspace),
		);
		this.registerView(
			STATISTICS_VIEW_TYPE,
			(leaf) =>
				new SnowflakeStatisticsView(leaf, this.writingSessions(), () =>
					this.statisticsFingerprint(),
				),
		);
		this.registerView(
			STORY_STRUCTURE_VIEW_TYPE,
			(leaf) =>
				claimMainAreaTab(new SnowflakeStoryStructureView(leaf, {
					host: this,
					fingerprint: () => `${this.settings.uiLocale}|${moment.locale()}`,
					recentProjectPath: () => this.settings.recentProjectPath,
					corkboardPreferences: (projectId, view) => this.corkboardPreferences(projectId, view),
					rememberCorkboardPreferences: (projectId, changes, onlyIfMissing, view) => this.rememberCorkboardPreferences(projectId, changes, onlyIfMissing, view),
					corkboard: renderCorkboard,
					timeline: renderTimeline,
					beatSheet: renderBeatSheet,
					freeform: renderFreeform,
					// The engine is React's, and its code is asked for only here:
					// a project that never opens the canvas never runs a line of it.
					freeformCanvas: freeformCanvasMount(() => import('./ui/freeform-canvas-root')),
					relationshipGraph: renderRelationshipGraph,
					relationshipGraphCanvas: relationshipGraphMount(() => import('./ui/relationship-graph-engine')),
					unloading: () => this.unloading,
					phone: () => isPhoneBody(this.app.workspace.containerEl.doc),
				}), workspace),
		);
		this.registerView(
			STICKY_NOTES_VIEW_TYPE,
			(leaf) =>
				new SnowflakeStickyNotesView(leaf, {
					bridge: () => this.stickyNotes(),
					fingerprint: () => this.statisticsFingerprint(),
					locale: () => this.currentLocale(),
				}),
		);
		this.registerView(
			MARGIN_CARDS_VIEW_TYPE,
			(leaf) =>
				new SnowflakeMarginCardsView(leaf, {
					hub: this.marginCards,
					// The column speaks the current project's language, as the
					// statistics and sticky notes sidebars do, and is redrawn
					// with them when the language or the project moves.
					t: this.t,
					fingerprint: () => this.statisticsFingerprint(),
					stepAside: () => {
						// On mobile the sidebar is a drawer over the page: put
						// away before the words are flashed, so the flash is seen.
						if (isMobileDevice()) this.app.workspace.rightSplit.collapse();
					},
				}),
		);
		this.registerView(
			CONTENTS_VIEW_TYPE,
			(leaf) =>
				new SnowflakeContentsView(leaf, {
					hub: this.contents,
					// The wheel speaks the current project's language and is
					// redrawn with the other sidebars when it moves.
					t: this.t,
					fingerprint: () => this.statisticsFingerprint(),
					still: () => this.settings.reduceMotion,
					stepAside: () => {
						// On mobile the sidebar is a drawer over the page: put
						// away before the chapter is brought up, so it is seen.
						if (isMobileDevice()) this.app.workspace.rightSplit.collapse();
					},
				}),
		);
		// Two feeds so the core Page preview plugin offers each with its own
		// modifier default: rendered manuscript prose previews on a plain
		// hover like any reading view, the stream's editor asks for the
		// modifier like any editing view. Both stay adjustable there.
		this.registerHoverLinkSource(MANUSCRIPT_READING_HOVER_SOURCE, {
			display: this.globalT('manuscript.hoverSource.reading'),
			defaultMod: false,
		});
		this.registerHoverLinkSource(MANUSCRIPT_EDITING_HOVER_SOURCE, {
			display: this.globalT('manuscript.hoverSource.editing'),
			defaultMod: true,
		});
		this.registerHoverLinkSource(STICKY_NOTE_HOVER_SOURCE, {
			display: this.globalT('stickyNotes.viewTitle'),
			defaultMod: true,
		});
		this.registerIcons();
		for (const action of this.ribbonActions()) {
			const el = this.addLabelledRibbonIcon(action.icon, action.key, action.run);
			// The workspace is not offered on a phone (workspaceOffered): the
			// stylesheet puts its ribbon action away there, following the body's
			// class as an iPad splits and widens.
			if (!action.onPhone) el.addClass('snowflake-method-workspace-ribbon');
			if (action.command === 'new-sticky-note') this.stickyRibbon = el;
		}
		this.registerCommands();
		this.registerFileMenu();
		this.registerWritingCount();
		this.registerWritingSessions();
		this.registerScreenRecording();
		this.settingTab = new SnowflakeSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);
		this.registerEvent(
			this.app.workspace.on('editor-menu', (menu, editor, info) => {
				const view = findEditorViewForMarkdownInfo(info);
				if (view === null) return;
				const content = view.state.doc.toString();
				// Under the plugin's own heading, as the file menu has it, put
				// up once whichever of the plugin's entries come.
				const section = 'snowflake-method';
				let headed = false;
				const head = (): void => {
					if (headed) return;
					headed = true;
					menu.addItem((item) =>
						item
							.setSection(section)
							.setIsLabel(true)
							.setTitle(this.editorT(content, 'plugin.name')),
					);
				};
				// A mention under the pointer leads, as it leads the stream's
				// menu: the click's own subject outranks the standing entries.
				const path = info.file?.path;
				if (path !== undefined) {
					this.noteMentions?.addEditorMenuItems(menu, view, path, section, head);
				}
				if (
					this.settings.protectManagedBoundaries &&
					this.isManagedEditorContext(content)
				) {
					const unlocked = areManagedBoundariesUnlocked(view.state);
					head();
					menu.addItem((item) =>
						item
							.setSection(section)
							.setTitle(
								this.editorT(
									content,
									unlocked
										? 'editor.managedSection.relock'
										: 'editor.managedSection.unlock',
								),
							)
							.setIcon(unlocked ? 'lock-keyhole' : 'lock-keyhole-open')
							.onClick(() => this.toggleManagedBoundaries(info)),
					);
				}
				if (path !== undefined) {
					this.addNoteSelectionEntries(menu, editor, info, path, section, head);
				}
			}),
		);

		this.app.workspace.onLayoutReady(() => {
			// The native graph tabs a cut-short run left behind are taken up
			// again now that the leaves are there to find.
			this.sceneManuscriptGraph.start();
			// The notes this device remembers floating come back before anything
			// else asks for them.
			void this.reconcileStickyFloats().catch((error: unknown) => {
				this.showError(error);
			});
			// The tracking pane's view is gone -- the dashboard's Entity
			// tracking tab is its home now -- and a workspace still holding
			// one of its leaves would show an empty placeholder forever.
			this.app.workspace.detachLeavesOfType('snowflake-method-mentions');
			this.projectScanIsReady = true;
			this.resolveProjectScanReady();
			// The local API's listener, where this device has it switched on.
			void this.applyLocalApiChoices().catch((error: unknown) => {
				this.showError(error);
			});
			this.registerVaultListeners();
			this.registerSettling();
			// Pending history events file, and File recovery's copies are
			// counted after the first pause, once the projects are known.
			this.history.start();
			this.startExplorer();
			this.registerEvent(
				this.app.workspace.on('active-leaf-change', (leaf) => {
					this.applyManuscriptModePresence();
					// What was reported from the editor just left must not stand
					// in for whatever is in front now.
					this.editorFocus = null;
					this.scheduleWritingCountRefresh(0);
					void this.activateProjectLeaf(leaf).catch((error: unknown) => {
						this.showError(error);
					});
				}),
			);
			// Panes move without the active leaf changing — a drag, a split, a
			// closed neighbour — and the marks must follow the containers.
			this.registerEvent(
				this.app.workspace.on('layout-change', () => {
					this.applyManuscriptModePresence();
				}),
			);
			// A session that begins already in solo cannot know how the sidebars
			// stood before it: the folding happened in a session that is gone.
			// Treating them as having been open means leaving solo always brings
			// them back — which is the answer an author who has lost the sidebars
			// actually wants — instead of restoring the folded state solo itself
			// had left behind.
			if (this.settings.manuscriptFocusLevel === 'solo') {
				this.soloCollapsed = { left: false, right: false };
			}
			this.applyManuscriptModePresence();
			this.scheduleWritingCountRefresh(0);
			// An iPad in split view flips between tablet and phone while the app
			// runs; what is drawn for the device follows.
			this.register(
				watchDeviceClass(this.app.workspace.containerEl.win, () => {
					this.deviceClassChanged();
				}),
			);
			// The path-to-project map fills from the first scan, and the scan
			// is kicked here rather than waited for from a dashboard: with no
			// pane open, untimed words would otherwise go unclaimed until one
			// was.
			void this.discoverProjects().catch((error: unknown) => {
				this.showError(error);
			});
			// A session the last run never closed is finalized before anything
			// can start a new one over it.
			void this.sessions.recoverAtStartup().catch((error: unknown) => {
				this.showError(error);
			});
			const dashboards = this.drawDashboardsOnShow();
			// Refreshing visible panes must not make every pane the current
			// project. Restore context only from the most recent tab,
			// including a popout, once the dashboards are drawn.
			void dashboards
				.then(() => this.activateProjectLeaf(this.app.workspace.getMostRecentLeaf()))
				.catch((error: unknown) => {
					this.showError(error);
				});
			void this.refreshManagedEditorLocalesAfterLayout().catch(
				(error: unknown) => {
					this.showError(error);
				},
			);
			// Handed back for the app to wait on. From 1.15.1 it covers the
			// window with a picture of the workspace as it last stood while it
			// starts, and takes the picture away a tenth of a second after
			// these callbacks are done, counting any promise one of them
			// returns, and after a second and a half whatever they say. The
			// dashboards read their project only now, so a callback that
			// returned nothing had the picture lifted off panes still empty:
			// the dashboard on show, then gone, then drawn. A failure is told
			// above and holds nothing up, and an app before 1.15.1 makes
			// nothing of what is returned.
			return Promise.all([dashboards, this.streamsOnShowRead()]).then(
				() => undefined,
				() => undefined,
			);
		});
	}

	onunload(): void {
		// First, and synchronously: a running session's snapshot must land in
		// the per-device store before anything else happens, so the next load
		// can close the session out instead of losing it.
		this.sessions.markShutdown();
		this.unloading = true;
		// A recording is told to stop while there is still someone to tell it:
		// the Mac's recorder cannot be taken up again by the next load, and
		// what OBS lent stays in the ledger for it.
		this.recording?.dispose();
		// The local API lets its port go, and every connection with it. A call
		// that comes after this is told the plugin is going.
		if (this.localApiPortTimer !== null) {
			this.app.workspace.containerEl.win.clearTimeout(this.localApiPortTimer);
			this.localApiPortTimer = null;
		}
		void this.localApi?.server.stop();
		// Ask for final workspace drafts now, before the plugin's services go,
		// and mark refusals as recovery text rather than dialogs after unload.
		for (const leaf of this.app.workspace.getLeavesOfType(STORY_STRUCTURE_VIEW_TYPE)) {
			if (leaf.view instanceof SnowflakeStoryStructureView) leaf.view.settleForUnload();
		}
		// Typed sticky-note text still waiting on its quiet timer lands now, and
		// every editor lets its note go.
		void this.stickyNoteHub.claims.releaseAll();
		for (const layer of this.stickyLayers.values()) layer.destroy();
		this.stickyLayers.clear();
		if (this.stickyNoteNotifyTimer !== null) {
			this.app.workspace.containerEl.win.clearTimeout(this.stickyNoteNotifyTimer);
			this.stickyNoteNotifyTimer = null;
		}
		this.taskBell.dispose();
		this.timelineBell.dispose();
		this.beatSheetBell.dispose();
		this.relationshipGraphBell.dispose();
		this.sceneManuscriptGraph.dispose();
		this.freeformBell.dispose();
		// The caches' quiet-flush timers die here, or a disabled plugin would
		// still write index files into the vault seconds after unload.
		this.projects.mentions.dispose();
		this.projects.analysis.dispose();
		this.hiddenTurns?.close();
		this.hiddenTurns = null;
		// The history's timers likewise: no pass over the store and no ledger
		// flush after unload.
		this.history.dispose();
		// A typography change still waiting on its timer, written now: the drag
		// that made it is the author's choice whether or not they paused after it.
		if (this.settingsSaveTimer !== null) {
			window.clearTimeout(this.settingsSaveTimer);
			this.settingsSaveTimer = null;
			void this.saveSettings();
		}
		if (this.refreshTimer !== null) {
			this.app.workspace.containerEl.win.clearTimeout(this.refreshTimer);
			this.refreshTimer = null;
		}
		if (this.projectRescanTimer !== null) {
			this.app.workspace.containerEl.win.clearTimeout(
				this.projectRescanTimer,
			);
			this.projectRescanTimer = null;
		}
		// The app is handed back as it stands: nothing faded, nothing folded.
		const body = this.app.workspace.containerEl.doc.body;
		body.classList.remove(
			FOCUS_APP_CLASS,
			'snowflake-method-focus-dashboard',
			'snowflake-method-solo',
		);
		if (this.soloCollapsed !== null) {
			if (!this.soloCollapsed.left) this.app.workspace.leftSplit.expand();
			if (!this.soloCollapsed.right) this.app.workspace.rightSplit.expand();
			this.soloCollapsed = null;
		}
		if (this.soloFullscreen) {
			this.soloFullscreen = false;
			const doc = this.app.workspace.containerEl.doc;
			if (doc.fullscreenElement !== null) void doc.exitFullscreen();
		}
		// And nothing marked. The marks sit on the app's own leaves and tab
		// groups, which kept them after the plugin had gone.
		this.unmarkModeContainers();
	}

	async onExternalSettingsChange(): Promise<void> {
		await this.loadSettings();
		// The roster's followers dress the open notes by these settings, mark
		// their lines by them and leave focus mode by them, and are told only
		// when the roster moves. Settings from another device move no roster:
		// the line is forgotten, so the scan below tells every one of them
		// once, with what has just arrived.
		this.rosterSignature = null;
		this.applyBodyPreferences();
		// The bars may have come or gone with the settings, and the room they
		// take moves with them, as it does when the setting is changed here.
		this.publishScrollbarWidth();
		// Resynced silently: a level that arrived from outside is not the
		// author turning focus mode on here, so it starts no session.
		this.lastFocusLevel = this.settings.manuscriptFocusLevel;
		await this.syncCurrentProjectLocale();
		this.syncExplorer('explorerOrders');
		await this.refreshDashboards();
	}

	getRecentStep(): StepId {
		return isStepId(this.settings.recentStep) ? this.settings.recentStep : 1;
	}

	isReduceMotionEnabled(): boolean {
		return this.settings.reduceMotion;
	}

	showsTableProgressStatus(): boolean {
		return this.settings.showTableProgressStatus;
	}

	showsTableActionsColumn(): boolean {
		return this.settings.showTableActionsColumn;
	}

	/** The calendar the statistics read by, which day a week begins on and how a date is written, as one key. */
	statisticsCalendar(): string {
		return `${this.settings.sessionWeekStart}|${this.settings.sessionDateFormat}`;
	}

	isFreeformModeEnabled(): boolean {
		return this.settings.freeformMode;
	}

	writingCountMode(): WritingCountMode {
		return this.settings.writingCountMode;
	}

	opensFormWhenCreatingFromField(): boolean {
		return this.settings.createFromField === 'form';
	}

	async openProjectManager(
		projectLocale: ProjectLanguage | null,
	): Promise<void> {
		const locale = this.localeForProject(projectLocale);
		const managerT: Translate = (key, vars) => translate(locale, key, vars);
		const { projects, archived } = await this.manageProjectLists();
		new ManageProjectsModal(
			this.app,
			managerT,
			projects,
			this.manifest.version,
			locale,
			this.settings.projectRoot,
			async (root) => {
				const normalizedRoot = normalizeProjectRoot(root);
				if (normalizedRoot !== this.settings.projectRoot) {
					this.settings.projectRoot = normalizedRoot;
					await this.saveSettings();
					await this.handleSettingsChanged('projectRoot');
				}
				return this.manageProjectLists();
			},
			async (path) => {
				await this.selectProject(path);
			},
			(projectLocale) => {
				void this.openCreateProjectModal(
					(key, vars) => translate(projectLocale, key, vars),
					projectLocale,
				);
			},
			async (project, title) => this.renameManagedProject(project, title),
			async (path) => this.openManagedFile(path),
			async (project) => this.trashManagedProject(project),
			archived,
			async (project) => this.archiveManagedProject(project),
			async (project) => this.restoreManagedProject(project),
			async (project) => this.trashArchivedProject(project),
			async (project, series) => this.setManagedProjectSeries(project, series),
			(project) => {
				void this.openImportDialog(project.path).catch((error: unknown) => {
					this.showError(error);
				});
			},
		).open();
	}

	/**
	 * Writes a project's series and tells every switcher: the manager and
	 * the dashboards group by it, and the discovery cache carries it.
	 */
	private async setManagedProjectSeries(
		option: ManageProjectOption,
		series: ProjectSeries | null,
	): Promise<ManageProjectLists> {
		try {
			await this.performProjectSeries(option.path, series);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
		new Notice(
			series === null
				? this.t('messages.seriesCleared', { name: option.title })
				: this.t('messages.seriesSet', {
						name: option.title,
						series: series.name,
					}),
		);
		return this.manageProjectLists();
	}

	/**
	 * The projects an import may read from: the writable ones in the root,
	 * then the archived ones, in each case without the target itself. A
	 * project written by a newer release is left out, since the importer
	 * refuses to read one in part.
	 */
	async importSources(targetPath: string | null): Promise<ImportSourceOption[]> {
		const [projects, archived] = await Promise.all([
			this.discoverProjects(),
			this.projects.listArchivedProjects(this.settings.projectRoot),
		]);
		const offered = (project: ProjectRef): boolean =>
			!project.readOnly && project.projectFile !== targetPath;
		const option = (project: ProjectRef, isArchived: boolean): ImportSourceOption => ({
			path: project.projectFile,
			title: project.title,
			locale: project.locale,
			series: project.series,
			archived: isArchived,
		});
		return [
			...projects.filter(offered).map((project) => option(project, false)),
			...archived.filter(offered).map((project) => option(project, true)),
		];
	}

	/**
	 * Opens the import dialog on a project, in that project's language. The
	 * run starts once the dialog has closed on Import, so the author gets
	 * the dashboard back while the notice counts the parts in.
	 */
	async openImportDialog(
		targetPath: string,
		sourcePath: string | null = null,
	): Promise<void> {
		const target = await this.projects.loadProject(targetPath);
		const t: Translate = (key, vars) =>
			this.translateForProject(target.locale, key, vars);
		if (target.readOnly) throw new Error(t('errors.readOnly'));
		const sources = await this.importSources(target.projectFile);
		if (sources.length === 0) {
			new Notice(t('modal.import.noSources'));
			return;
		}
		new ImportProjectModal(
			this.app,
			t,
			{
				target: {
					path: target.projectFile,
					title: target.title,
					locale: target.locale,
					series: target.series,
				},
				sources,
				initialSource: sourcePath,
				bridge: {
					inspect: async (path) => {
						try {
							return await this.projects.importer.inspectSource(
								path,
								target.projectFile,
							);
						} catch (error) {
							this.rethrowLocalizedMutationError(error);
						}
					},
					plan: (inspection, selection) =>
						this.projects.importer.plan(inspection, selection),
				},
			},
			(choice) => {
				void this.runImport(target.projectFile, choice, t).catch(
					(error: unknown) => {
						this.showError(error);
					},
				);
				return Promise.resolve();
			},
		).open();
	}

	/**
	 * The books of the project's series an update can come from, lowest book
	 * first: the ones it has imported from, and the ones that have imported
	 * from it, whose records pair their copies with its notes. Looked up once
	 * and kept until the scan is let go of, because the dashboard model asks
	 * on every refresh; the lookup is one read of each book's import record,
	 * then the discovered projects as they stand.
	 */
	private updatableSiblings(project: ProjectRef): Promise<ProjectRef[]> {
		const held = this.updatableSiblingsByProject.get(project.id);
		if (held !== undefined) return held;
		const lookup = this.findUpdatableSiblings(project);
		this.updatableSiblingsByProject.set(project.id, lookup);
		return lookup.catch((error: unknown) => {
			// A lookup that failed is not kept for the next asker.
			if (this.updatableSiblingsByProject.get(project.id) === lookup) {
				this.updatableSiblingsByProject.delete(project.id);
			}
			throw error;
		});
	}

	private async findUpdatableSiblings(project: ProjectRef): Promise<ProjectRef[]> {
		const series = project.series;
		if (series === null) return [];
		const name = foldName(series.name);
		const books = (await this.discoverProjects()).filter(
			(candidate) =>
				candidate.id !== project.id &&
				!candidate.readOnly &&
				candidate.series !== null &&
				foldName(candidate.series.name) === name,
		);
		if (books.length === 0) return [];
		const held = await this.projects.imports.readDocument(project);
		const sourceIds = new Set(held.entries.map((entry) => entry.sourceProjectId));
		const siblings: ProjectRef[] = [];
		for (const book of books) {
			const shared =
				sourceIds.has(book.id) ||
				(await this.projects.imports.readDocument(book)).entries.some(
					(entry) => entry.sourceProjectId === project.id,
				);
			if (shared) siblings.push(book);
		}
		siblings.sort(
			(a, b) =>
				(a.series?.book ?? Number.POSITIVE_INFINITY) -
					(b.series?.book ?? Number.POSITIVE_INFINITY) ||
				a.title.localeCompare(b.title),
		);
		return siblings;
	}

	/**
	 * Opens the update dialog on a book of a series, or says why it cannot:
	 * the project is in no series, or no book of its series has been
	 * imported from yet. The dialog opens on the lowest of those books.
	 */
	async openUpdateFromSeries(targetPath: string): Promise<void> {
		const target = await this.projects.loadProject(targetPath);
		const t: Translate = (key, vars) =>
			this.translateForProject(target.locale, key, vars);
		if (target.readOnly) throw new Error(t('errors.readOnly'));
		if (target.series === null) {
			new Notice(t('modal.import.notInSeries'));
			return;
		}
		const siblings = await this.updatableSiblings(target);
		if (siblings.length === 0) {
			new Notice(t('modal.import.noSiblings'));
			return;
		}
		new ImportProjectModal(
			this.app,
			t,
			{
				mode: 'update',
				target: {
					path: target.projectFile,
					title: target.title,
					locale: target.locale,
					series: target.series,
				},
				sources: siblings.map((sibling) => ({
					path: sibling.projectFile,
					title: sibling.title,
					locale: sibling.locale,
					series: sibling.series,
					archived: false,
				})),
				bridge: {
					inspect: async (path) => {
						try {
							return await this.projects.importer.inspectSource(
								path,
								target.projectFile,
							);
						} catch (error) {
							this.rethrowLocalizedMutationError(error);
						}
					},
					plan: (inspection, selection) =>
						this.projects.importer.plan(inspection, selection),
				},
			},
			(choice) => {
				void this.runImport(target.projectFile, choice, t).catch(
					(error: unknown) => {
						this.showError(error);
					},
				);
				return Promise.resolve();
			},
		).open();
	}

	/**
	 * One import from its first write to its last, as the plugin's books keep
	 * it. The reconcile pass is held off, and what the run writes is the
	 * import's doing in the history, named after its source once the report
	 * is in. A run that threw is closed in the history all the same, with
	 * nothing to name it after.
	 */
	private async importAsOneRun(run: () => Promise<ImportReport>): Promise<ImportReport> {
		return this.withoutFieldsReconcile(async () => {
			this.history.beginImport();
			let landed: ImportReport | null = null;
			try {
				landed = await run();
				return landed;
			} finally {
				this.history.endImport(landed);
			}
		});
	}

	/**
	 * Runs an import the dialog settled, one notice counting it in. The
	 * reconcile pass is paused as it is for a migration: every note lands
	 * saying what its properties say, and the burst of creates would else
	 * queue a project load for each. Afterwards the health flags, the
	 * discovery cache and every dashboard are told, and the author hears
	 * what came over, in a notice when all of it did and in a report when
	 * something was skipped, dropped or failed.
	 */
	private async runImport(
		targetPath: string,
		choice: ImportChoice,
		t: Translate,
	): Promise<void> {
		const updating = choice.mode === 'update';
		const progressKey = updating ? 'modal.import.updating' : 'modal.import.progress';
		const notice = new Notice(t(progressKey, { done: 0, total: 0 }), 0);
		let report: ImportReport;
		try {
			report = await this.importAsOneRun(() =>
				this.projects.importer.runImport(choice.sourcePath, targetPath, choice.selection, {
					onProgress: (progress) => {
						notice.setMessage(
							t(progressKey, {
								done: progress.done,
								total: progress.total,
							}),
						);
					},
				}),
			);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		} finally {
			notice.hide();
		}
		this.invalidateProjectHealth(report.target.projectFile);
		this.invalidateProjectDiscovery();
		await this.refreshDashboards({ streams: true });
		if (importReportWanted(report)) {
			new ImportReportModal(this.app, t, report).open();
			return;
		}
		// A run that wrote nothing skipped only copies that still match their
		// source: there is no report to show, and "imported nothing" misleads.
		const brought = report.created.length + report.replaced.length > 0;
		new Notice(
			brought
				? t(updating ? 'messages.updateDone' : 'messages.importDone', {
						source: report.source.title,
						summary: importReportSummary(t, report),
					})
				: t(updating ? 'messages.updateUpToDate' : 'messages.importUpToDate', { source: report.source.title }),
		);
	}

	getDefaultProjectLocale(): ProjectLanguage {
		return this.resolvedDefaultProjectLocale();
	}

	async syncCertificateCelebration(
		projectId: string,
		complete: boolean,
	): Promise<boolean> {
		const celebrated = this.settings.certificateCelebrations[projectId] === true;
		if (celebrated === complete) return false;
		const next = { ...this.settings.certificateCelebrations };
		if (complete) next[projectId] = true;
		else delete next[projectId];
		this.settings.certificateCelebrations = next;
		// Written at once, and no change to what a dashboard draws: this is
		// asked from inside the drawing of the last step, and counted as a
		// change it sent every such drawing off to read the project again,
		// whose frame then took the celebration down as it began.
		await this.writeSettings();
		return complete;
	}

	/**
	 * A number that moves whenever what a dashboard draws may have moved, and
	 * stands still otherwise. Everything a dashboard's model is read from is
	 * a file in the vault, the app's reading of a note's properties, or a
	 * setting, and each of the three announces its changes. A dashboard that
	 * drew at one number and finds the same number later holds the model it
	 * would be given again, and need not ask.
	 */
	dashboardEpoch(): number {
		return this.dashboardDataChanges;
	}

	private touchDashboardData(): void {
		this.dashboardDataChanges += 1;
	}

	/**
	 * Has the repository count the vault's changes, and counts by them the
	 * ones a dashboard draws: every change but a manuscript cache written
	 * afresh. The two are told in one call, so neither count hears of a
	 * change the other has yet to hear of.
	 *
	 * A cache holds what was worked out from the notes, and its words reach
	 * no dashboard: the project's reading takes such a file by its path
	 * alone. It is written again five seconds after every pause in the
	 * typing, and counting those writes had the next change of pane read the
	 * whole project again to find it as it was. A cache made, moved or taken
	 * away is counted like any file, since the structure report says which
	 * are there.
	 */
	private watchVault(): () => void {
		return this.projects.repository.watch((change, file) => {
			if (change === 'modify' && isManuscriptCachePath(file.path)) return;
			this.touchDashboardData();
		});
	}

	/**
	 * The projects as a dashboard lists them, found by their metadata notes.
	 *
	 * Each one's health is set being read here and is not waited for. It is
	 * one warning icon on a row of the switcher, and working it out reads
	 * every note in the project. A frame that waited for it showed nothing
	 * until every project in the root had been read, the largest of them
	 * included, though its own project was in hand long before. Since 1.15.1
	 * the app covers the window with a picture of the last session as it
	 * starts, so that wait showed the dashboard, an empty pane, and the
	 * dashboard again. The switcher asks for the flags as it opens
	 * (knownProjectHealth), and the manager, drawn once, waits for them
	 * (listProjectsWithHealth).
	 */
	async listProjects(): Promise<ProjectOption[]> {
		const projects = await this.discoverProjects();
		this.forgetHealthOutside(projects);
		for (const project of projects) void this.projectHealthFlags(project);
		return projects.map(projectOption);
	}

	/** The projects with their health, every one read: the manager's rows, drawn once and not again. */
	private async listProjectsWithHealth(): Promise<ManageProjectOption[]> {
		const projects = await this.discoverProjects();
		this.forgetHealthOutside(projects);
		return Promise.all(
			projects.map(async (project) => ({
				...projectOption(project),
				...(await this.projectHealthFlags(project)),
			})),
		);
	}

	/**
	 * A project's health as last worked out, or null while it has yet to be
	 * read. Never a reading: the switcher asks this as it opens, and a list
	 * that waited would open late, or on a frame drawn over meanwhile.
	 */
	knownProjectHealth(rootPath: string): ProjectHealthFlags | null {
		return this.projectHealthKnown.get(rootPath) ?? null;
	}

	/** Lets go of what is held about the health of projects the scan no longer finds. */
	private forgetHealthOutside(projects: readonly ProjectRef[]): void {
		const discovered = new Set(projects.map((project) => project.rootPath));
		for (const rootPath of this.projectHealth.keys()) {
			if (!discovered.has(rootPath)) this.projectHealth.delete(rootPath);
		}
		for (const rootPath of this.projectHealthKnown.keys()) {
			if (!discovered.has(rootPath)) this.projectHealthKnown.delete(rootPath);
		}
	}

	/**
	 * Health flags drive one warning icon per project in the switcher and the
	 * manager, but computing them reads every note in the project. Every
	 * dashboard refresh calls listProjects(), so without this cache editing a
	 * single note re-reads every project in the root. The pending load is what
	 * is cached, so several dashboards refreshing at once share one read.
	 */
	private projectHealthFlags(project: ProjectRef): Promise<ProjectHealthFlags> {
		const cached = this.projectHealth.get(project.rootPath);
		if (cached !== undefined) return cached;
		const pending: Promise<ProjectHealthFlags> = this.loadProjectHealthFlags(
			project,
		).then((flags) => {
			// Kept for the switcher only while this is still the reading of
			// record: one a change has since put aside says how the project
			// stood before the change, and the reading after it will say.
			if (this.projectHealth.get(project.rootPath) === pending) {
				this.projectHealthKnown.set(project.rootPath, flags);
			}
			return flags;
		});
		this.projectHealth.set(project.rootPath, pending);
		return pending;
	}

	private async loadProjectHealthFlags(
		project: ProjectRef,
	): Promise<ProjectHealthFlags> {
		try {
			const snapshot = await this.projects.loadProject(project);
			this.rememberDraft(snapshot);
			return {
				// Advisory issues are an offer, not damage: a triangle here over
				// a file that is merely where an older build kept it sends the
				// author looking for a fault the report will not name.
				hasStructureIssues: snapshot.structureIssues.some(
					(issue) => issue.blocking,
				),
				hasMarkerIssues: this.projectHasMarkerIssues(snapshot),
			};
		} catch {
			// Keep a discoverable but severely damaged project in the manager.
			return { hasStructureIssues: true, hasMarkerIssues: false };
		}
	}

	/** Drops the cached flags of every project the changed path belongs to. */
	private invalidateProjectHealth(path: string): void {
		this.touchDashboardData();
		for (const rootPath of this.projectHealth.keys()) {
			if (isPathAtOrBelow(path, rootPath)) this.projectHealth.delete(rootPath);
		}
	}

	/**
	 * The one place the discovered-project caches are refreshed. Discovery is
	 * held until the workspace layout is ready and concurrent callers share one
	 * scan, so restored dashboards cannot move Vault I/O back into onload().
	 */
	private async discoverProjects(): Promise<ProjectRef[]> {
		await this.projectScanReady;
		if (this.projectDiscoveryPromise !== null) {
			return this.projectDiscoveryPromise;
		}

		const discovery = this.scanProjects();
		this.projectDiscoveryPromise = discovery;
		try {
			return await discovery;
		} finally {
			if (this.projectDiscoveryPromise === discovery) {
				this.projectDiscoveryPromise = null;
			}
		}
	}

	/**
	 * Lets go of the scan in flight, if any. A scan that began before a project
	 * folder moved reports where the folders were, not where they are, and the
	 * callers after the move would join it and repaint the old arrangement.
	 * The scan itself finishes for whoever already asked; the next asker starts
	 * one of their own.
	 */
	private invalidateProjectDiscovery(): void {
		this.touchDashboardData();
		this.projectDiscoveryPromise = null;
		// The books an update can come from were read off the scan, and go with it.
		this.updatableSiblingsByProject.clear();
	}

	private async scanProjects(): Promise<ProjectRef[]> {
		const projects = await this.projects.discoverProjects(
			this.settings.projectRoot,
		);
		this.projectLocalesById.clear();
		this.knownProjectRoots.clear();
		this.projectLocalesByRoot.clear();
		this.knownProjectsByRoot.clear();
		for (const project of projects) {
			this.projectLocalesById.set(project.id, project.locale);
			this.knownProjectRoots.add(project.rootPath);
			this.projectLocalesByRoot.set(project.rootPath, project.locale);
			if (!project.readOnly) {
				this.knownProjectsByRoot.set(project.rootPath, project);
			}
		}
		for (const rootPath of this.externalDrafts.keys()) {
			if (!this.knownProjectRoots.has(rootPath)) {
				this.externalDrafts.delete(rootPath);
			}
		}
		// The explorer tools reach the archived projects too, which the scan
		// leaves out on purpose: found by their marker, with no read.
		this.explorerRoots.clear();
		for (const rootPath of this.knownProjectRoots) this.explorerRoots.add(rootPath);
		for (const folder of this.projects.repository.listDirectFolders(
			projectArchiveRoot(this.settings.projectRoot),
		)) {
			if (this.holdsProjectMetadata(folder.path)) this.explorerRoots.add(folder.path);
		}
		this.rosterScanned = true;
		// Every dashboard refresh scans, and nearly every scan finds the
		// projects it found before. What follows the roster is told only when
		// the roster moved: the explorer answers by sorting and renaming every
		// row it holds, and each open note by dressing itself again, which at
		// seven thousand notes was a third of a refresh that changed nothing.
		//
		// The followers read two things besides the roster, and those are in
		// the line as well: which project is the current one, which the
		// explorer's cover follows, and the language that project speaks,
		// which the bars over notes of no project are written in. The settings
		// they read are not: a setting changed here tells them by its own
		// handler, and settings that arrive from outside forget this line.
		const signature = JSON.stringify([
			projects.map((project) => [
				project.rootPath,
				project.projectFile,
				project.id,
				project.title,
				project.locale,
				project.readOnly,
			]),
			[...this.explorerRoots].sort(),
			this.settings.recentProjectPath,
			this.currentProjectLocale,
		]);
		if (signature === this.rosterSignature) return projects;
		this.rosterSignature = signature;
		this.explorer?.projectsChanged();
		// The roster decides which notes the typography reaches.
		this.dressNotes();
		this.refreshParagraphLineEditors();
		return projects;
	}

	/**
	 * Whether a Vault change is worth a dashboard refresh. A refresh re-reads
	 * the whole current project, so the test has to be the project folders
	 * themselves: the configured root defaults to the Vault root, where every
	 * note in the Vault sits "in the root", and an ordinary `Inbox/note.md` is
	 * nested just as deep as a project note.
	 */
	private touchesProject(path: string): boolean {
		return (
			touchesAnyProject(path, this.knownProjectRoots) ||
			// A project that has just appeared is not in the set yet, but its
			// canonical metadata note is recognisable from its path alone.
			this.isDirectProjectFile(path) ||
			this.isLinkedDraft(path)
		);
	}

	/**
	 * The writable project whose folder holds `path`, from the last scan, or
	 * null. Pure string work over a handful of roots: cheap enough to ask on
	 * every edit, and empty only before the first scan has run.
	 */
	private projectRefAtPath(path: string): ProjectRef | null {
		for (const [rootPath, project] of this.knownProjectsByRoot) {
			if (isPathAtOrBelow(path, rootPath)) return project;
		}
		return null;
	}

	/** A draft a project links to from outside its own folder. */
	private isLinkedDraft(path: string): boolean {
		for (const draftPath of this.externalDrafts.values()) {
			if (draftPath === path) return true;
		}
		return false;
	}

	/**
	 * Records a draft the project-folder scan cannot reach, so editing it still
	 * refreshes the step 10 review state. Callers pass a snapshot they already
	 * hold; this costs no extra reads.
	 */
	private rememberDraft(project: ProjectSnapshot): void {
		const draftPath = project.links.draft;
		const known = this.externalDrafts.get(project.rootPath);
		if (draftPath === null || isPathAtOrBelow(draftPath, project.rootPath)) {
			this.externalDrafts.delete(project.rootPath);
		} else {
			this.externalDrafts.set(project.rootPath, draftPath);
		}
		// The dress reaches that draft too, and this is where it is learned.
		if (this.externalDrafts.get(project.rootPath) !== known) {
			this.dressNotes();
			this.refreshParagraphLineEditors();
		}
	}

	private projectHasMarkerIssues(project: ProjectSnapshot): boolean {
		const blocking = (issue: { code: string }): boolean =>
			issue.code !== 'unknown-section' && issue.code !== 'unrecognized-record';
		for (const step of [1, 2, 4, 6] as const) {
			const artifact = project.artifacts[step];
			const documentType = DOCUMENT_BY_MANAGED_STEP[step];
			if (artifact === undefined || documentType === undefined) continue;
			const expected = managedSectionsForDocument(documentType).map(
				(section) => section.id,
			);
			if (
				inspectManagedDocumentSections(
					artifact.content,
					expected,
					artifact.path,
				).issues.some(blocking)
			) {
				return true;
			}
		}
		return (
			project.characters.some((character) =>
				character.sectionHealth.issues.some(blocking),
			) ||
			project.scenes.some((scene) =>
				scene.sectionHealth.issues.some(blocking),
			) ||
			project.worldbuildingKinds.some((kind) =>
				(project.worldbuilding[kind.id] ?? []).some((entity) =>
					entity.sectionHealth.issues.some(blocking),
				),
			)
		);
	}

	private async renameManagedProject(
		option: ManageProjectOption,
		title: string,
	): Promise<ManageProjectOption[]> {
		let project: ProjectSnapshot;
		try {
			project = await this.performProjectRename(option, title);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
		new Notice(this.t('messages.projectRenamed', { name: project.title }));
		return this.listProjectsWithHealth();
	}

	/**
	 * The work of the project manager, without its words. Each of these does
	 * what a button there does and keeps the plugin's own picture of the
	 * projects in step, and leaves the telling to whoever asked: the manager
	 * says it in a notice and draws its lists again, and a caller of the local
	 * API is answered with the project. A failure comes out as it was thrown.
	 */

	/** A project made. It is not made the one being worked in, which is the author's to choose. */
	private async performProjectCreate(
		request: { title: string; locale: ProjectLanguage; series?: ProjectSeries | null },
		origin: WriteOrigin = {},
	): Promise<ProjectSnapshot> {
		const project = await this.projects.createProject({
			title: request.title,
			rootPath: this.settings.projectRoot,
			locale: request.locale,
			series: request.series,
			...origin,
		});
		this.projectLocalesById.set(project.id, project.locale);
		// A scan begun before the project was made does not hold it, and whoever asks next must not be handed that scan.
		this.invalidateProjectDiscovery();
		return project;
	}

	private async performProjectRename(
		option: Pick<ManageProjectOption, 'path' | 'rootPath'>,
		title: string,
		origin: WriteOrigin = {},
	): Promise<ProjectSnapshot> {
		const oldPath = option.path;
		// Noted as one write on its way: the folder moves first, with every
		// link into it rewritten, and the name and the heading are written
		// only after. A quit in between left a folder with the new name
		// around a project still called by the old one.
		const project = await writeUnderWay(this.projects.renameProject(oldPath, title, origin));
		const renamed: CreatedProject = {
			path: project.projectFile,
			projectId: project.id,
			title: project.title,
			locale: project.locale,
		};
		this.projectLocalesById.set(project.id, project.locale);
		this.invalidateProjectHealth(oldPath);
		this.invalidateProjectHealth(project.rootPath);

		if (this.settings.recentProjectPath === oldPath) {
			this.settings.recentProjectPath = project.projectFile;
			this.currentProjectLocale = project.locale;
			await this.saveSettings();
		}

		await this.renameProjectViews(option.rootPath, project.rootPath, renamed);
		return project;
	}

	/** A project's series written, and every switcher told: they group by it, and the list of projects carries it. */
	private async performProjectSeries(path: string, series: ProjectSeries | null): Promise<void> {
		await this.projects.setSeries(path, series);
		this.invalidateProjectDiscovery();
		await this.refreshDashboards({ streams: false });
	}

	private async performProjectArchive(option: Pick<ManageProjectOption, 'path' | 'rootPath'>): Promise<ProjectRef> {
		// Asked before the move rather than after: the folder rename reaches
		// handleVaultRename first, which forgets a recent project that has left
		// the root, so by the time this returns there is nothing left to compare.
		const wasRecent =
			this.settings.recentProjectPath !== null &&
			isPathAtOrBelow(this.settings.recentProjectPath, option.rootPath);
		const project = await this.projects.archiveProject(option.path);
		this.projectLocalesById.delete(project.id);
		this.invalidateProjectHealth(option.rootPath);
		this.invalidateProjectDiscovery();
		// A rename does not detach views the way a delete does, and a dashboard
		// left open on the old path would sit on a project it can no longer find.
		this.detachProjectViews(option.rootPath);
		if (wasRecent) {
			this.settings.recentProjectPath = null;
			this.settings.recentStep = 1;
			this.currentProjectLocale = null;
			await this.saveSettings();
		}
		this.scheduleRefresh(true);
		return project;
	}

	private async performProjectRestore(
		option: Pick<ManageProjectOption, 'path' | 'rootPath'>,
	): Promise<{ project: ProjectSnapshot; renamedFrom: string | null }> {
		const restored = await this.projects.restoreProject(option.path, this.settings.projectRoot);
		this.invalidateProjectHealth(option.rootPath);
		this.invalidateProjectHealth(restored.project.rootPath);
		this.invalidateProjectDiscovery();
		this.scheduleRefresh(true);
		return restored;
	}

	/**
	 * Puts a project's folder through Obsidian's own deletion flow and forgets
	 * what was held about it. Everything the flow needs is on the row the author
	 * clicked, so deleting a project reads none of it.
	 *
	 * Obsidian's confirmation performs the configured trash/delete action before
	 * it resolves true. Calling trashFile() again would use a detached TFolder
	 * and abort the manager refresh after the project has already disappeared.
	 */
	private async confirmProjectDeletion(
		option: ManageProjectOption,
	): Promise<boolean> {
		const folder = this.projects.repository.getFolder(option.rootPath);
		if (folder === null) throw new ManagedFileNotFoundError(option.rootPath);
		if (!(await this.app.fileManager.promptForDeletion(folder))) return false;
		this.projectLocalesById.delete(option.projectId);
		this.invalidateProjectHealth(option.rootPath);
		this.invalidateProjectDiscovery();
		new Notice(this.t('messages.projectTrashed', { name: option.title }));
		return true;
	}

	/** Forgets a recent project that lived at or below the path. */
	private async forgetRecentProjectUnder(rootPath: string): Promise<void> {
		const recent = this.settings.recentProjectPath;
		if (recent === null || !isPathAtOrBelow(recent, rootPath)) return;
		this.settings.recentProjectPath = null;
		this.settings.recentStep = 1;
		this.currentProjectLocale = null;
		await this.saveSettings();
	}

	private async trashManagedProject(
		option: ManageProjectOption,
	): Promise<ManageProjectOption[] | null> {
		if (!(await this.confirmProjectDeletion(option))) return null;
		await this.forgetRecentProjectUnder(option.rootPath);
		await this.refreshDashboards();
		return (await this.listProjectsWithHealth()).filter(
			(candidate) => candidate.projectId !== option.projectId,
		);
	}

	/**
	 * The archived rows carry no health flags on purpose: computing them reads
	 * every note of every archived project each time the manager opens, for
	 * rows whose only offers are restore, open metadata, and trash.
	 */
	private async listArchivedProjectOptions(): Promise<ManageProjectOption[]> {
		const archived = await this.projects.listArchivedProjects(
			this.settings.projectRoot,
		);
		return archived.map((project) => ({
			path: project.projectFile,
			rootPath: project.rootPath,
			projectId: project.id,
			title: project.title,
			readOnly: project.readOnly,
			series: project.series,
			hasStructureIssues: false,
			hasMarkerIssues: false,
		}));
	}

	/** The manager's two lists, gathered together because it shows them so. */
	private async manageProjectLists(): Promise<ManageProjectLists> {
		// Disjoint folders, so neither has to wait on the other: the archive
		// sits beside the projects rather than among them.
		const [projects, archived] = await Promise.all([
			this.listProjectsWithHealth(),
			this.listArchivedProjectOptions(),
		]);
		return { projects, archived };
	}

	private async archiveManagedProject(
		option: ManageProjectOption,
	): Promise<ManageProjectLists> {
		let project: ProjectRef;
		try {
			project = await this.performProjectArchive(option);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
		new Notice(this.t('messages.projectArchived', { name: project.title }));
		return this.manageProjectLists();
	}

	private async restoreManagedProject(
		option: ManageProjectOption,
	): Promise<ManageProjectLists> {
		let restored: { project: ProjectSnapshot; renamedFrom: string | null };
		try {
			restored = await this.performProjectRestore(option);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
		new Notice(
			restored.renamedFrom === null
				? this.t('messages.projectRestored', {
						name: restored.project.title,
					})
				: this.t('messages.projectRestoredRenamed', {
						name: restored.project.title,
						from: restored.renamedFrom,
					}),
		);
		return this.manageProjectLists();
	}

	private async trashArchivedProject(
		option: ManageProjectOption,
	): Promise<ManageProjectLists | null> {
		if (!(await this.confirmProjectDeletion(option))) return null;
		return this.manageProjectLists();
	}

	async loadDashboardModel(
		path: string | null = null,
	): Promise<ProjectDashboardModel | null> {
		// reconcileRevisionStatuses loads the project itself, so handing it a
		// path rather than a snapshot saves one full read of every note in the
		// project on the dashboard's own refresh path.
		let project: ProjectSnapshot | null;
		try {
			project =
				path === null
					? await this.getCurrentProject()
					: await this.projects.reconcileRevisionStatuses(path);
		} catch (error) {
			if (!(error instanceof ManagedFileNotFoundError)) throw error;
			return null;
		}
		if (project === null) return null;
		if (path === null) {
			project = await this.projects.reconcileRevisionStatuses(project);
		}
		// The plugin's own files — the system templates and the metadata
		// note's stamp — are generated, so a dashboard showing the project
		// brings them current here, silently. User notes keep their banner.
		if (!project.readOnly && (await this.projects.settleSystemFiles(project))) {
			project = await this.projects.reconcileRevisionStatuses(
				project.projectFile,
			);
		}
		this.rememberDraft(project);
		this.projectLocalesById.set(project.id, project.locale);
		const projectT = (
			key: string,
			vars?: Record<string, string | number>,
		): string => this.translateForProject(project.locale, key, vars);

		const { characters, scenes } = project;
		const artifactMap = new Map<StepId, ArtifactSnapshot | null>();
		for (const step of [1, 2, 4, 6] as const) {
			artifactMap.set(step, project.artifacts[step] ?? null);
		}
		const characterModels = characters.map((character) =>
			this.characterViewModel(
				character,
				projectT,
				definitionRootPathFor(project, 'character', 'category'),
			),
		);
		const characterNames = new Map(
			characters.map((character) => [character.path, character.name]),
		);
		const sceneModels = scenes.map((scene) =>
			this.sceneViewModel(
				scene,
				characterNames,
				projectT,
				definitionRootPathFor(project, 'scene', 'category'),
			),
		);
		const artifactIssues = new Map<StepId, ManagedSectionIssueViewModel[]>();
		for (const [step, artifact] of artifactMap) {
			const documentType = DOCUMENT_BY_MANAGED_STEP[step];
			if (artifact === null || documentType === undefined) {
				artifactIssues.set(step, []);
				continue;
			}
			const expected = managedSectionsForDocument(documentType).map(
				(section) => section.id,
			);
			artifactIssues.set(
				step,
				this.issueViewModels(
					artifact.path,
					inspectManagedDocumentSections(
						artifact.content,
						expected,
						artifact.path,
					),
					projectT,
				),
			);
		}
		const pathMap = new Map<StepId, string | null>();
		for (const definition of STEP_DEFINITIONS) {
			const step = definition.id;
			const path =
				step === 3 || step === 5 || step === 7
					? (characters[0]?.path ?? null)
					: step === 8 || step === 9
						? (scenes[0]?.path ?? null)
						: step === 10
							? project.links.draft
							: (artifactMap.get(step)?.path ?? null);
			pathMap.set(step, path);
		}
		// Read off the snapshot in hand, so the three vocabularies cost the
		// walk of their folders and nothing of the members again — and side
		// by side, including the manuscript's indexed reading order.
		const [category, worldStatus, relationship, customFieldTemplates, manuscript] =
			await Promise.all([
				this.projects.listDefinitionForest(project, 'category'),
				this.projects.listDefinitionForest(project, 'world-status'),
				this.projects.listDefinitionForest(project, 'relationship'),
				this.projects.listCustomFieldTemplates(project),
				this.projects.manuscript.listSegments(project),
			]);
		const definitions = {
			category,
			'world-status': worldStatus,
			relationship,
		};

		return {
			path: project.projectFile,
			projectId: project.id,
			title: project.title,
			locale: project.locale,
			readOnly: project.readOnly,
			readOnlyReason: project.readOnly
				? projectT('dashboard.readOnlySchema')
				: null,
			series: project.series,
			updatableFrom: (await this.updatableSiblings(project)).map((sibling) => ({
				path: sibling.projectFile,
				title: sibling.title,
				book: sibling.series?.book ?? null,
			})),
			lastManuscriptNote: this.lastManuscriptNote(project.id),
			steps: STEP_DEFINITIONS.map((definition) => ({
				id: definition.id,
				title: projectT(definition.titleKey),
				description: projectT(definition.descriptionKey),
				status: project.steps[definition.id],
				optional: definition.optional,
				artifactPath: pathMap.get(definition.id) ?? null,
				contentReadOnly: artifactMap.get(definition.id)?.readOnly ?? false,
				healthIssues: artifactIssues.get(definition.id) ?? [],
			})),
			stepFields: {
				1: this.readStepOneContent(artifactMap.get(1)?.content),
				2: this.readStepTwoContent(artifactMap.get(2)?.content),
				4: {
					'plot-synopsis': this.readArtifactSection(
						artifactMap.get(4)?.content,
						'plot-synopsis',
					),
				},
				6: {
					'long-synopsis': this.readArtifactSection(
						artifactMap.get(6)?.content,
						'long-synopsis',
					),
				},
			},
			stepRevisions: {
				1: artifactMap.get(1)?.revision,
				2: artifactMap.get(2)?.revision,
				4: artifactMap.get(4)?.revision,
				6: artifactMap.get(6)?.revision,
			},
			characters: characterModels,
			scenes: sceneModels,
			manuscriptPaths: manuscript.map((segment) => segment.path),
			definitions,
			customFieldTemplates,
			worldbuildingKinds: project.worldbuildingKinds,
			worldbuilding: Object.fromEntries(
				project.worldbuildingKinds.map((kind) => [
					kind.id,
					entitiesOf(project, kind.id).map((entity) =>
						this.entityViewModel(
							entity,
							projectT,
							definitionRootPathFor(project, kind.id, 'category'),
						),
					),
				]),
			),
			outdatedNotes: await this.projects.countNotesWaiting(project),
			structureIssues: project.structureIssues.map((issue) => ({
				path: issue.path,
				sectionId: null,
				// The note, always: what was found inside it is the list's to say,
				// and a row titled by a property key looked like a different kind
				// of row from every other one.
				sectionLabel: issue.path.split('/').pop() ?? issue.path,
				code: issue.code,
				message: projectT(`projectStructure.issue.${issue.code}`, {
					field: issue.field ?? '',
					expected: issue.expected ?? '',
				}),
				names: issue.names ?? [],
				action: this.optionalTranslation(
					projectT,
					`projectStructure.action.${issue.code}`,
				),
				blocking: issue.blocking,
				kind: 'structure',
				stepIds: issue.stepIds,
				canOpen: issue.canOpen,
				repairable: issue.repairable,
				repairField: issue.field ?? null,
			})),
		};
	}

	async selectProject(path: string): Promise<void> {
		const project = await this.projects.loadProject(path);

		const existing = this.findOpenProjectLeaf(path);
		if (existing !== undefined) {
			const stateStep = existing.getViewState().state?.selectedStep;
			const selectedStep =
				existing.view instanceof SnowflakeDashboardView
					? existing.view.getSelectedStep()
					: typeof stateStep === 'number' && isStepId(stateStep)
						? stateStep
						: this.getRecentStep();
			this.markCurrentProject(path, project.locale, selectedStep);
			const save = this.saveSettings();
			await existing.loadIfDeferred();
			if (existing.view instanceof SnowflakeDashboardView) {
				await existing.view.showSelectedProject(
					{
						path: project.projectFile,
						projectId: project.id,
						title: project.title,
						locale: project.locale,
					},
					selectedStep,
				);
			}
			this.app.workspace.setActiveLeaf(existing, { focus: true });
			await this.app.workspace.revealLeaf(existing);
			await save;
			return;
		}

		const firstIncomplete = getFirstIncompleteStep(project.steps);
		await this.openProjectTab(project, firstIncomplete);
		this.projectLocalesById.set(project.id, project.locale);
		this.markCurrentProject(path, project.locale, firstIncomplete);
		await this.saveSettings();
	}

	/**
	 * The project the author is now working in, and the surfaces that follow
	 * it told so. The statistics sidebar has no project of its own and reads
	 * whichever one this is, labels included, so every way of arriving at a
	 * project has to come through here -- opening one from the manager moved
	 * the sidebar's numbers without moving its language before it did.
	 */
	private markCurrentProject(
		path: string,
		locale: ProjectLanguage,
		step: StepId,
	): void {
		this.settings.recentProjectPath = path;
		this.currentProjectLocale = locale;
		this.settings.recentStep = step;
		this.rerenderStatisticsViews();
		this.explorer?.followCurrentProject();
	}

	activateProject(
		path: string,
		locale: ProjectLanguage,
		step: StepId,
	): void {
		const sameProject =
			this.settings.recentProjectPath === path && this.currentProjectLocale === locale;
		if (sameProject && this.settings.recentStep === step) return;
		this.markCurrentProject(path, locale, step);
		// The step alone is where the next dashboard opens, and no part of
		// what an open one draws: remembered as `selectStep` remembers it. A
		// dashboard restored on another step than the one last saved used to
		// count as a change here, and its first change of pane read again.
		if (sameProject) this.armSettingsSave();
		else void this.saveSettings();
	}

	async selectStep(step: StepId): Promise<void> {
		if (this.settings.recentStep === step) return;
		this.settings.recentStep = step;
		// Where the next dashboard opens, and no part of what an open one
		// draws: remembered a moment later, so that a walk through the steps
		// writes the settings file once rather than at every step, and no tap
		// waits on the disk before its pane is drawn.
		this.armSettingsSave();
	}

	async selectWorldbuildingKind(): Promise<void> {
		// The pane rides the view state; a fresh dashboard still opens on the
		// recent step, which stays whatever it was.
	}

	async createProject(request: CreateProjectRequest): Promise<CreatedProject> {
		let project: ProjectSnapshot;
		try {
			project = await this.performProjectCreate(request);
		} catch (error) {
			if (error instanceof ProjectCreationInterruptedError) {
				this.currentProjectLocale = request.locale;
				this.settings.recentProjectPath = error.projectPath;
				await this.saveSettings();
				await this.refreshDashboards();
				throw error;
			}
			this.rethrowLocalizedMutationError(error);
		}
		// The manager makes the project it was asked for the one being worked in.
		this.currentProjectLocale = project.locale;
		this.settings.recentProjectPath = project.projectFile;
		this.settings.recentStep = 1;
		await this.saveSettings();
		new Notice(this.t('messages.projectCreated', { name: project.title }));
		return {
			path: project.projectFile,
			projectId: project.id,
			title: project.title,
			locale: project.locale,
		};
	}

	/**
	 * Writes a note with its gallery: the form's pictures are landed around the
	 * note's own write, and a removed picture that would not go to the trash
	 * is said by name, since the save itself has landed. An update names where the
	 * note stands, so a picture picked under a leaving picture's name can take it.
	 */
	private async saveWithGallery<T>(
		project: ProjectSnapshot,
		kind: EntityKindId,
		draft: GalleryDraft | undefined,
		write: (gallery: GalleryWrite) => Promise<T>,
		notePathOf: (result: T) => string,
		notePath?: string,
	): Promise<T> {
		const { result, trashFailed } = await this.projects.gallery.commit(project, kind, draft, write, notePathOf, notePath);
		for (const name of trashFailed) new Notice(this.t('form.gallery.trashFailed', { name }));
		return result;
	}

	/** Tidies a deleted note's pictures: those no other note names go to the trash with it. */
	private async tidyGallery(project: ProjectSnapshot, member: { path: string; gallery: string[] }): Promise<void> {
		if (member.gallery.length === 0) return;
		const { failed } = await this.projects.gallery.trashOrphans(project, member.gallery, member.path, [member.path]);
		for (const name of failed) new Notice(this.t('form.gallery.trashFailed', { name }));
	}

	/**
	 * Where a card's write touches the note's gallery, the project and the
	 * note as they stand before it, for the tidy after; nothing for a write
	 * that leaves the gallery alone, which loads nothing extra.
	 */
	private async galleryBefore<M extends { path: string; gallery: string[] }>(
		projectPath: string,
		gallery: string[] | undefined,
		find: (project: ProjectSnapshot) => M | undefined,
	): Promise<{ project: ProjectSnapshot; member: M } | undefined> {
		if (gallery === undefined) return undefined;
		const project = await this.requireProject(projectPath);
		const member = find(project);
		return member === undefined ? undefined : { project, member };
	}

	/** A card's write that shortens the note's gallery sends the pictures taken off to the trash, as the form's save does. */
	private async tidyAfterPatch(
		project: ProjectSnapshot,
		before: { path: string; gallery: string[] } | undefined,
		gallery: string[] | undefined,
	): Promise<void> {
		if (before === undefined || gallery === undefined) return;
		const kept = new Set(gallery.map(galleryKeyOf));
		await this.tidyGallery(project, {
			path: before.path,
			gallery: before.gallery.filter((link) => !kept.has(galleryKeyOf(link))),
		});
	}

	async createCharacter(
		request: CreateCharacterRequest,
		projectPath?: string,
	): Promise<CharacterOption> {
		const project = await this.requireProject(projectPath);
		let character;
		try {
			character = await this.saveWithGallery(project, 'character', request.gallery, (gallery) =>
				this.projects.createCharacter(project, {
					name: request.name,
					aliases: request.aliases,
					categoryPaths: request.categoryPaths,
					progressStatus: request.progressStatus,
					oneSentenceStoryline: request.oneSentenceStoryline,
					oneParagraphStoryline: request.oneParagraphStoryline,
					motivation: request.motivation,
					goal: request.goal,
					conflict: request.conflict,
					growth: request.growth,
					worldStatus: request.worldStatus,
					relationships: request.relationships,
					customFields: request.customFields,
					...gallery,
				}), (created) => created.path);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
		new Notice(this.t('messages.characterCreated', { name: character.name }));
		return { id: character.id, path: character.path, name: character.name };
	}

	async updateCharacter(
		id: string,
		request: CreateCharacterRequest,
		projectPath?: string,
	): Promise<void> {
		const project = await this.requireProject(projectPath);
		const expectedRevision = this.requireExpectedRevision(
			request.expectedRevision,
		);
		try {
			await this.saveWithGallery(project, 'character', request.gallery, (gallery) =>
				this.projects.updateCharacter(project, id, {
					expectedRevision,
					name: request.name,
					aliases: request.aliases,
					categoryPaths: request.categoryPaths,
					progressStatus: request.progressStatus,
					oneSentenceStoryline: request.oneSentenceStoryline,
					oneParagraphStoryline: request.oneParagraphStoryline,
					motivation: request.motivation,
					goal: request.goal,
					conflict: request.conflict,
					growth: request.growth,
					worldStatus: request.worldStatus,
					relationships: request.relationships,
					customFields: request.customFields,
					...gallery,
				}), (updated) => updated.path, project.characters.find((record) => record.characterId === id)?.path);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
		new Notice(this.t('messages.characterSaved', { name: request.name }));
	}

	async deleteCharacter(id: string, expectedRevision: string, projectPath?: string): Promise<void> {
		const project = await this.requireProject(projectPath);
		const character = project.characters.find(
			(candidate) => candidate.characterId === id,
		);
		if (character === undefined) {
			throw new ManagedFileNotFoundError(`character:${id}`);
		}
		await this.deleteMember(
			project,
			character,
			expectedRevision,
			this.t('messages.characterDeleted'),
		);
	}

	/**
	 * Sends one member note to the trash, asking first when other notes name
	 * it. Obsidian's delete prompt sees a note rather than a member, so a note
	 * the project still points at gets a confirmation that says who points at
	 * it and what that costs them; with nothing pointing at it, the standard
	 * prompt is the right one.
	 */
	private async deleteMember(
		project: ProjectSnapshot,
		member: { path: string; name: string; revision: string; gallery: string[] },
		expectedRevision: string,
		deleted: string,
	): Promise<void> {
		const file = this.app.vault.getFileByPath(member.path);
		if (!(file instanceof TFile)) {
			throw new ManagedFileNotFoundError(member.path);
		}
		if (member.revision !== expectedRevision) {
			this.rethrowLocalizedMutationError(
				new ConcurrentChangeError(
					member.path,
					expectedRevision,
					member.revision,
				),
			);
		}
		const usage = await this.projects.memberUsage(project, member.path);
		if (
			usage.needsDecision.length === 0 &&
			usage.listed.length === 0 &&
			usage.records.length === 0
		) {
			// Obsidian's own prompt goes on to offer the attachments only this
			// note linked, the gallery's pictures among them, and the author's
			// answer there stands: nothing of the gallery is tidied after it.
			if (!(await this.app.fileManager.promptForDeletion(file))) return;
			new Notice(deleted);
			return;
		}

		const confirmed = await new Promise<boolean>((resolve) => {
			new ConfirmMemberDeletionModal(
				this.app,
				this.t,
				member.name,
				usage,
				resolve,
				member.gallery.length > 0,
			).open();
		});
		if (!confirmed) return;
		// Noted as one write on its way from here, the answer once given: the
		// lists are edited only after the project has been read again without
		// the note, and a quit in that reading must not leave them naming it.
		// The note goes to the trash the prompt would have used, and the lists
		// and the gallery are tidied after it: the service's one way of deleting
		// a member, which a caller of the local API takes too.
		await writeUnderWay(
			(async () => {
				const { trashFailed } = await this.projects.trashMember(project, member);
				for (const name of trashFailed) new Notice(this.t('form.gallery.trashFailed', { name }));
			})(),
		);
		new Notice(deleted);
	}

	async createScene(
		request: CreateSceneRequest,
		projectPath?: string,
	): Promise<{ id: string; path: string }> {
		const project = await this.requireProject(projectPath);
		let scene;
		try {
			scene = await this.saveWithGallery(project, 'scene', request.gallery, (gallery) =>
				this.projects.createScene(project, {
					title: request.title,
					povPath: request.povPath || null,
					aliases: request.aliases,
					categoryPaths: request.categoryPaths,
					progressStatus: request.progressStatus,
					times: request.times,
					locations: request.locations,
					characters: request.characterPaths,
					conflict: request.conflict,
					worldStatus: request.worldStatus,
					relationships: request.relationships,
					customFields: request.customFields,
					events: request.events,
					color: request.color,
					linkedManuscript: request.linkedManuscript,
					...gallery,
				}), (created) => created.path);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
		new Notice(this.t('messages.sceneCreated', { name: scene.title }));
		return { id: scene.id, path: scene.path };
	}

	async openProjectBase(id: ProjectBaseChoice): Promise<void> {
		const project = await this.requireCurrentProject();
		const path = await this.projects.openProjectBase(project, id);
		await this.openManagedFile(path);
	}

	async restoreProjectBase(id: ProjectBaseChoice): Promise<void> {
		const project = await this.requireCurrentProject();
		const path = await this.projects.restoreProjectBase(project, id);
		await this.openManagedFile(path);
	}

	async createEntity(
		request: EntityFormRequest,
		projectPath?: string,
	): Promise<{ id: string; path: string }> {
		const project = await this.requireProject(projectPath);
		let entity;
		try {
			entity = await this.saveWithGallery(project, request.kind, request.gallery, (gallery) =>
				this.projects.createEntity(project, {
					kind: request.kind,
					name: request.name,
					aliases: request.aliases,
					categoryPaths: request.categoryPaths,
					progressStatus: request.progressStatus,
					description: request.description,
					timeKind: request.timeKind,
					timeStart: request.timeStart,
					timeEnd: request.timeEnd,
					worldStatus: request.worldStatus,
					relationships: request.relationships,
					customFields: request.customFields,
					...gallery,
				}), (created) => created.path);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
		new Notice(this.t('messages.entityCreated', { name: entity.name }));
		return { id: entity.entityId, path: entity.path };
	}

	async updateEntity(id: string, request: EntityFormRequest, projectPath?: string): Promise<void> {
		const project = await this.requireProject(projectPath);
		const expectedRevision = this.requireExpectedRevision(
			request.expectedRevision,
		);
		try {
			await this.saveWithGallery(project, request.kind, request.gallery, (gallery) =>
				this.projects.updateEntity(project, id, {
					expectedRevision,
					name: request.name,
					aliases: request.aliases,
					categoryPaths: request.categoryPaths,
					progressStatus: request.progressStatus,
					description: request.description,
					timeKind: request.timeKind,
					timeStart: request.timeStart,
					timeEnd: request.timeEnd,
					worldStatus: request.worldStatus,
					relationships: request.relationships,
					customFields: request.customFields,
					...gallery,
				}), (updated) => updated.path, project.worldbuilding[request.kind]?.find((record) => record.entityId === id)?.path);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
		new Notice(this.t('messages.entitySaved', { name: request.name }));
	}

	async deleteEntity(id: string, expectedRevision: string, projectPath?: string): Promise<void> {
		const project = await this.requireProject(projectPath);
		const entity = project.worldbuildingKinds.flatMap((kind) =>
			entitiesOf(project, kind.id),
		).find((candidate) => candidate.entityId === id);
		if (entity === undefined) {
			throw new ManagedFileNotFoundError(`entity:${id}`);
		}
		await this.deleteMember(
			project,
			entity,
			expectedRevision,
			this.t('messages.entityDeleted'),
		);
	}

	async reorderEntity(
		kind: WorldbuildingKindId,
		entityId: string,
		targetIndex: MemberMoveTarget,
		projectPath?: string,
		onRankWritten?: (change: RankRevisionChange) => void,
	): Promise<void> {
		const project = await this.requireProject(projectPath);
		try {
			await this.projects.reorderEntity(project, kind, entityId, targetIndex, onRankWritten);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
	}

	async createWorldbuildingKind(
		name: string,
		appearance: { icon: string; description: string },
	): Promise<KindMutationOutcome> {
		const project = await this.requireCurrentProject();
		try {
			return await this.projects.createWorldbuildingKind(
				project,
				name,
				appearance,
			);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
	}

	async setKindAppearance(
		kind: WorldbuildingKindId,
		appearance: { icon: string; description: string },
	): Promise<void> {
		const project = await this.requireCurrentProject();
		try {
			await this.projects.setKindAppearance(project, kind, appearance);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
	}

	async renameWorldbuildingKind(
		kind: WorldbuildingKindId,
		newName: string,
	): Promise<KindMutationOutcome> {
		const project = await this.requireCurrentProject();
		try {
			return await this.projects.renameWorldbuildingKind(
				project,
				kind,
				newName,
			);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
	}

	async worldbuildingKindUsage(
		kind: WorldbuildingKindId,
	): Promise<{ entityCount: number; usage: MemberUsage }> {
		const project = await this.requireCurrentProject();
		try {
			return await this.projects.worldbuildingKindUsage(project, kind);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
	}

	async deleteWorldbuildingKind(kind: WorldbuildingKindId): Promise<void> {
		const project = await this.requireCurrentProject();
		try {
			await this.projects.deleteWorldbuildingKind(project, kind);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
	}

	async kindTemplatePath(kind: EntityKindId, projectPath?: string): Promise<string | null> {
		const project = await this.requireProject(projectPath);
		return this.projects.kindTemplatePath(project, kind);
	}

	async setKindTemplate(
		kind: EntityKindId,
		path: string | null,
		projectPath?: string,
	): Promise<void> {
		const project = await this.requireProject(projectPath);
		try {
			await this.projects.setKindTemplate(project, kind, path);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
	}

	async kindTemplateFields(kind: EntityKindId, projectPath?: string): Promise<CustomField[]> {
		const project = await this.requireProject(projectPath);
		return this.projects.kindTemplateFields(project, kind);
	}

	async customFieldTemplateFields(
		kind: EntityKindId,
		name: string,
		projectPath?: string,
	): Promise<CustomField[]> {
		const project = await this.requireProject(projectPath);
		return this.projects.customFieldTemplateFields(project, kind, name);
	}

	async saveCustomFieldTemplate(
		kind: EntityKindId,
		input: { name: string; description: string; fields: CustomField[] },
		options?: { previousName?: string; overwrite?: boolean },
		projectPath?: string,
	): Promise<SaveCustomFieldTemplateResult> {
		const project = await this.requireProject(projectPath);
		try {
			return await this.projects.saveCustomFieldTemplate(
				project,
				kind,
				input,
				options,
			);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
	}

	async deleteCustomFieldTemplate(
		kind: EntityKindId,
		name: string,
		projectPath?: string,
	): Promise<void> {
		const project = await this.requireProject(projectPath);
		try {
			await this.projects.deleteCustomFieldTemplate(project, kind, name);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
	}

	async listDefinitionPaths(
		kind: EntityKindId,
		id: DefinitionFileChoice,
		projectPath?: string,
	): Promise<string[]> {
		const project = await this.requireProject(projectPath);
		return this.projects.listDefinitionPaths(project, kind, id);
	}

	async addDefinitionPath(
		kind: EntityKindId,
		id: DefinitionFileChoice,
		path: string,
		description = '',
		projectPath?: string,
	): Promise<AddDefinitionPathResult> {
		const project = await this.requireProject(projectPath);
		const result = await this.projects.addDefinitionPath(
			project,
			kind,
			id,
			path,
			description,
		);
		return result.ok
			? { ok: true }
			: { ok: false, code: result.code, segment: result.segment };
	}

	async renameDefinitionNode(
		kind: EntityKindId,
		id: DefinitionFileChoice,
		taxonomyPath: string,
		newName: string,
		projectPath?: string,
	): Promise<RenameDefinitionPathResult> {
		const project = await this.requireProject(projectPath);
		let result: RenameDefinitionPathResult;
		try {
			result = await this.projects.renameDefinitionNode(
				project,
				kind,
				id,
				taxonomyPath,
				newName,
			);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
		return result.ok
			? { ok: true, taxonomyPath: result.taxonomyPath }
			: { ok: false, code: result.code, segment: result.segment };
	}

	async deleteDefinitionNode(
		kind: EntityKindId,
		id: DefinitionFileChoice,
		taxonomyPath: string,
		projectPath?: string,
	): Promise<void> {
		const project = await this.requireProject(projectPath);
		try {
			await this.projects.deleteDefinitionNode(project, kind, id, taxonomyPath);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
		new Notice(this.t('messages.definitionDeleted'));
	}

	async updateDefinitionDescription(
		kind: EntityKindId,
		id: DefinitionFileChoice,
		taxonomyPath: string,
		description: string,
		projectPath?: string,
	): Promise<void> {
		const project = await this.requireProject(projectPath);
		try {
			await this.projects.updateDefinitionDescription(
				project,
				kind,
				id,
				taxonomyPath,
				description,
			);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
	}

	async definitionFilePaths(
		kind: EntityKindId,
		projectPath?: string,
	): Promise<Record<DefinitionFileChoice, string>> {
		const project = await this.requireProject(projectPath);
		const pathFor = (id: DefinitionFileChoice): string =>
			definitionRootPathFor(project, kind, id);
		return {
			category: pathFor('category'),
			'world-status': pathFor('world-status'),
			relationship: pathFor('relationship'),
		};
	}

	async updateScene(id: string, request: CreateSceneRequest, projectPath?: string): Promise<void> {
		const project = await this.requireProject(projectPath);
		const expectedRevision = this.requireExpectedRevision(
			request.expectedRevision,
		);
		try {
			await this.saveWithGallery(project, 'scene', request.gallery, (gallery) =>
				this.projects.updateScene(project, id, {
					expectedRevision,
					title: request.title,
					povPath: request.povPath || null,
					aliases: request.aliases,
					categoryPaths: request.categoryPaths,
					progressStatus: request.progressStatus,
					times: request.times,
					locations: request.locations,
					characters: request.characterPaths,
					conflict: request.conflict,
					worldStatus: request.worldStatus,
					relationships: request.relationships,
					customFields: request.customFields,
					events: request.events,
					color: request.color,
					linkedManuscript: request.linkedManuscript,
					...gallery,
				}), (updated) => updated.path, project.scenes.find((record) => record.sceneId === id)?.path);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
		new Notice(this.t('messages.sceneSaved', { name: request.title }));
	}

	async patchScene(id: string, patch: ScenePatch, projectPath: string): Promise<string> {
		try {
			const before = await this.galleryBefore(projectPath, patch.gallery, (project) =>
				project.scenes.find((candidate) => candidate.sceneId === id),
			);
			const written = await this.projects.updateScene(before?.project ?? projectPath, id, patch);
			if (before !== undefined) await this.tidyAfterPatch(before.project, before.member, patch.gallery);
			return written.revision;
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
	}

	async patchCharacter(id: string, patch: CharacterPatch, projectPath: string): Promise<string> {
		try {
			const before = await this.galleryBefore(projectPath, patch.gallery, (project) =>
				project.characters.find((candidate) => candidate.characterId === id),
			);
			const written = await this.projects.updateCharacter(before?.project ?? projectPath, id, patch);
			if (before !== undefined) await this.tidyAfterPatch(before.project, before.member, patch.gallery);
			return written.revision;
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
	}

	async patchEntity(id: string, patch: EntityPatch, projectPath: string): Promise<string> {
		try {
			const before = await this.galleryBefore(projectPath, patch.gallery, (project) =>
				Object.values(project.worldbuilding)
					.flat()
					.find((candidate) => candidate.entityId === id),
			);
			const written = await this.projects.updateEntity(before?.project ?? projectPath, id, patch);
			if (before !== undefined) await this.tidyAfterPatch(before.project, before.member, patch.gallery);
			return written.revision;
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
	}

	async listManuscriptNotes(projectPath: string): Promise<{ path: string; title: string }[]> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return [];
		const segments = await this.projects.manuscript.listSegments(project);
		return segments.map((segment) => ({
			path: segment.path,
			title: segment.title,
		}));
	}

	async deleteScene(id: string, expectedRevision: string, projectPath?: string): Promise<void> {
		const project = await this.requireProject(projectPath);
		const scene = project.scenes.find((candidate) => candidate.sceneId === id);
		if (scene === undefined) {
			throw new ManagedFileNotFoundError(`scene:${id}`);
		}
		await this.deleteMember(
			project,
			{ path: scene.path, name: scene.title, revision: scene.revision, gallery: scene.gallery },
			expectedRevision,
			this.t('messages.sceneDeleted'),
		);
	}

	async setStepStatus(step: StepId, status: StepStatus): Promise<void> {
		const project = await this.requireCurrentProject();
		await this.projects.updateStepStatus(project, step, status);
	}

	async saveStepFields(
		step: EditableStepId,
		fields: StepFields,
		expectedRevision: string,
	): Promise<void> {
		const project = await this.requireCurrentProject();
		const path = await this.projects.getArtifactPath(project, step);
		if (path === null) throw new Error(this.t('errors.invalidProject'));
		if (expectedRevision.length === 0) {
			throw new Error(this.t('errors.concurrentChange'));
		}

		const values = Object.fromEntries(
			STEP_SECTION_IDS[step].map((key) => [key, fields[key] ?? '']),
		);
		try {
			await this.projects.updateSections(path, values, expectedRevision);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
	}

	async reorderScene(
		sceneId: string,
		targetIndex: SceneMoveTarget,
		projectPath?: string,
		onRankWritten?: (change: RankRevisionChange) => void,
	): Promise<void> {
		const project = await this.requireProject(projectPath);
		await this.projects.reorderScene(project, sceneId, targetIndex, onRankWritten);
	}

	async reorderCharacter(
		characterId: string,
		targetIndex: MemberMoveTarget,
		projectPath?: string,
		onRankWritten?: (change: RankRevisionChange) => void,
	): Promise<void> {
		const project = await this.requireProject(projectPath);
		await this.projects.reorderCharacter(project, characterId, targetIndex, onRankWritten);
	}

	async openManagedFile(
		path: string,
		sectionId?: string,
		highlightSectionIds?: readonly string[],
	): Promise<void> {
		const file = this.app.vault.getFileByPath(path);
		if (!(file instanceof TFile)) {
			throw new Error(this.t('errors.fileMissing', { path }));
		}
		const leaf = await this.revealNoteLeaf(file);
		await nextAnimationFrame(leaf.view.containerEl.win);
		if (sectionId === undefined || !(leaf.view instanceof MarkdownView)) return;

		const editor = leaf.view.editor;
		const content = editor.getValue();
		const target = resolveManagedSectionNavigationTarget(content, sectionId);
		if (target === null) {
			const issueTarget = resolveManagedMarkerIssueNavigationTarget(
				content,
				sectionId,
			);
			if (issueTarget !== null) {
				const cursor = editor.offsetToPos(issueTarget.cursorOffset);
				editor.setCursor(cursor);
				this.centerEditorOn(leaf.view, cursor);
				editor.focus();
				const editorView = findEditorViewForMarkdownInfo(leaf.view);
				if (editorView !== null) {
					flashManagedMarkerIssue(
						editorView,
						sectionId,
						issueTarget.cursorOffset,
					);
				}
				new Notice(
					this.editorT(
						content,
						'editor.managedSection.navigationDamaged',
					),
				);
				return;
			}
			new Notice(
				this.editorT(
					content,
					'editor.managedSection.navigationUnavailable',
				),
			);
			return;
		}

		const cursor = editor.offsetToPos(target.cursorOffset);
		editor.setCursor(cursor);
		this.centerEditorOn(leaf.view, cursor);
		editor.focus();
		const editorView = findEditorViewForMarkdownInfo(leaf.view);
		if (editorView !== null) {
			flashManagedSections(
				editorView,
				highlightSectionIds ?? [sectionId],
				target.cursorOffset,
			);
		}
	}

	/**
	 * Centers the editor on the target once now and twice more after layout.
	 * Obsidian restores the note's remembered scroll just after it opens, and
	 * live preview keeps measuring the document for a few frames, so a single
	 * request lands before both and is carried away with the old position.
	 */
	private centerEditorOn(view: MarkdownView, cursor: EditorPosition): void {
		const editor = view.editor;
		const range = { from: cursor, to: cursor };
		editor.scrollIntoView(range, true);
		const win = view.containerEl.win;
		// The view can close before the delayed passes; a centering request
		// must never reach an editor that no longer has a place on screen.
		const center = (): void => {
			if (!view.containerEl.isConnected) return;
			editor.scrollIntoView(range, true);
		};
		win.requestAnimationFrame(() => {
			center();
			win.setTimeout(center, 250);
		});
	}

	/**
	 * Long-form notes share one companion pane beside the dashboard instead of
	 * splitting off another column per opening.
	 */
	private async revealNoteLeaf(file: TFile): Promise<WorkspaceLeaf> {
		const route = routeNotePane<WorkspaceLeaf, NotePane>({
			targetPath: file.path,
			targetProjectId: this.projectIdOfFile(file),
			dashboardViewType: DASHBOARD_VIEW_TYPE,
			leaves: this.workspaceLeafSnapshots(),
			notePane: this.notePane,
			activeLeaf: this.app.workspace.getMostRecentLeaf(
				this.app.workspace.rootSplit,
			),
			preferSplit: this.settings.openLongTextInSplit,
			canSplit: this.canSplitWorkspace(),
		});
		const leaf = await this.openNoteRoute(route, file);
		await this.app.workspace.revealLeaf(leaf);
		this.app.workspace.setActiveLeaf(leaf, { focus: true });
		return leaf;
	}

	private async openNoteRoute(
		route: NotePaneRoute<WorkspaceLeaf, NotePane>,
		file: TFile,
	): Promise<WorkspaceLeaf> {
		switch (route.kind) {
			case 'reveal':
				// The note is already there; reopening it would reset the view.
				await route.leaf.loadIfDeferred();
				return route.leaf;
			case 'pane': {
				// A new tab is created next to the active leaf, so aim the
				// workspace at the companion pane first.
				this.app.workspace.setActiveLeaf(route.anchor, { focus: false });
				return await this.openNoteInLeaf(
					this.app.workspace.getLeaf('tab'),
					file,
					true,
				);
			}
			case 'split':
				return await this.openNoteInLeaf(
					this.app.workspace.createLeafBySplit(route.source, 'vertical'),
					file,
					true,
				);
			case 'tab':
				// Nothing to sit beside: keep the pane the author already owns.
				return await this.openNoteInLeaf(
					this.app.workspace.getLeaf('tab'),
					file,
					false,
				);
		}
	}

	private async openNoteInLeaf(
		leaf: WorkspaceLeaf,
		file: TFile,
		remember: boolean,
	): Promise<WorkspaceLeaf> {
		await leaf.openFile(file, { active: true });
		if (remember) this.notePane = leaf.parent;
		return leaf;
	}

	private workspaceLeafSnapshots(): NotePaneLeaf<WorkspaceLeaf, NotePane>[] {
		const snapshots: NotePaneLeaf<WorkspaceLeaf, NotePane>[] = [];
		this.app.workspace.iterateAllLeaves((leaf) => {
			// Sidebars and popout windows are the author's own arrangement.
			if (leaf.getRoot() !== this.app.workspace.rootSplit) return;
			// Deferred leaves keep their file in the view state only.
			const state = leaf.getViewState();
			const filePath =
				typeof state.state?.file === 'string' ? state.state.file : null;
			snapshots.push({
				leaf,
				pane: leaf.parent,
				viewType: state.type,
				filePath,
				projectId:
					filePath === null ? null : this.projectIdOfPath(filePath),
			});
		});
		return snapshots;
	}

	private canSplitWorkspace(): boolean {
		const win = this.app.workspace.containerEl.win;
		// The mobile app has no root splits, on a tablet as on a phone.
		if (deviceClass(win) !== 'desktop') return false;
		return win.innerWidth >= MIN_SPLIT_WIDTH_PX;
	}

	private projectIdOfPath(path: string): string | null {
		const file = this.app.vault.getFileByPath(path);
		return file instanceof TFile ? this.projectIdOfFile(file) : null;
	}

	private projectIdOfFile(file: TFile): string | null {
		const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
		return frontmatter === undefined ? null : projectIdOf(frontmatter);
	}

	async openStep(step: StepId): Promise<void> {
		const project = await this.requireCurrentProject();
		const path = await this.resolveStepArtifactPath(
			project,
			step,
			project.characters,
			project.scenes,
		);
		if (path === null) {
			await this.selectStep(step);
			await this.openDashboard();
			return;
		}
		await this.openManagedFile(
			path,
			primaryManagedSectionForStep(step) ?? undefined,
			managedSectionHighlightsForStep(step),
		);
	}

	/**
	 * The translation for `key`, or null when no locale defines one. Only some
	 * issue codes have an action worth spelling out, and `t()` hands back the key
	 * itself for anything it does not know.
	 */
	private optionalTranslation(
		translate: (key: string, vars?: Record<string, string | number>) => string,
		key: string,
	): string | null {
		const translated = translate(key);
		return translated === key ? null : translated;
	}

	async checkCurrentProject(): Promise<RepairReportViewModel> {
		const recent = this.settings.recentProjectPath;
		if (recent === null) throw new Error(this.t('messages.noCurrentProject'));
		try {
			const model = await this.loadDashboardModel(recent);
			if (model === null) throw new ManagedFileNotFoundError(recent);
			const t = (
				key: string,
				vars?: Record<string, string | number>,
			): string => this.translateForProject(model.locale, key, vars);
			// The same members the shield button counts, worldbuilding included:
			// an indicator that turns red over an issue the report then cannot
			// name would leave the author with nowhere to go.
			const issues = [
				...model.structureIssues,
				...model.steps.flatMap((step) => step.healthIssues),
				...model.characters.flatMap((character) => character.healthIssues),
				...model.scenes.flatMap((scene) => scene.healthIssues),
				...model.worldbuildingKinds.flatMap((kind) =>
					kindEntities(model, kind.id).flatMap(
						(entity) => entity.healthIssues,
					),
				),
				// Blocking issues, and any issue the report itself can put
				// right. An advisory one is not damage and lights nothing, but
				// it is exactly what this report exists to offer: filtered out
				// here, its Repair button could not be reached from anywhere
				// in the plugin.
			].filter((issue) => issue.blocking || issue.repairable);
			const uniqueIssues = [
				...new Map(
					issues.map((issue) => [
						`${issue.kind}\u0000${issue.path}\u0000${issue.sectionId ?? ''}\u0000${issue.code}\u0000${issue.repairField ?? ''}`,
						issue,
					]),
				).values(),
			];
			const members = new Map([
				...model.characters,
				...model.scenes,
				...model.worldbuildingKinds.flatMap((kind) => kindEntities(model, kind.id)),
			].map((member) => [member.path, member]));
			const entries: RepairReportViewModel['entries'] = uniqueIssues.map(
				(issue) => {
					const member = members.get(issue.path);
					return {
						path: issue.path,
						sectionId: issue.sectionId,
						sectionLabel: issue.sectionLabel,
						status: 'conflict',
						message: issue.message,
						names: issue.names,
						action: issue.action,
						canOpen: issue.canOpen,
						repairable: issue.repairable,
						repairField: issue.repairField,
						repairCode: issue.code,
						memberId: member?.id ?? null,
						canEdit: member !== undefined && !model.readOnly && !member.readOnly &&
							!member.healthIssues.some((health) => health.blocking),
					};
				},
			);
			return {
				summary:
					entries.length === 0
						? t('messages.healthCheckPassed')
						: t('messages.healthCheckIssues', { count: entries.length }),
				entries,
			};
		} catch (error) {
			const message = error instanceof Error ? error.message : this.t('errors.unknown');
			return {
				summary: this.t('messages.healthCheckIssues', { count: 1 }),
				entries: [
					{
						path: recent,
						sectionId: null,
						action: null,
						memberId: null,
						sectionLabel: this.t('editor.managedSection.documentLabel'),
						status: 'conflict',
						message,
						names: [],
						canOpen: this.app.vault.getFileByPath(recent) instanceof TFile,
						repairable: false,
						repairField: null,
						repairCode: null,
					},
				],
			};
		}
	}

	async repairMissingStructureItem(path: string, field?: string, code?: string): Promise<void> {
		const project = await this.requireCurrentProject();
		try {
			await this.projects.repairMissingStructureItem(
				project.projectFile,
				path,
				field,
				code,
			);
		} catch (error) {
			this.rethrowLocalizedMutationError(error);
		}
	}

	async migrateMemberNotes(): Promise<{ migrated: number; skipped: number }> {
		const project = await this.requireCurrentProject();
		// The migration leaves every block saying what the properties say, so
		// the reconcile pass has nothing to add.
		return this.withoutFieldsReconcile(() => this.projects.migrateMemberNotes(project.projectFile));
	}

	/**
	 * Runs work that writes many notes in one go, each left saying what its
	 * properties say, with the reconcile pass held off: it would have nothing
	 * to add, and the burst of writes would else queue a project load for
	 * every note touched.
	 */
	private async withoutFieldsReconcile<T>(run: () => Promise<T>): Promise<T> {
		this.fieldsReconcileHolds += 1;
		try {
			return await run();
		} finally {
			this.fieldsReconcileHolds -= 1;
			// Only once the last of them has ended: one that ends while
			// another still writes leaves the pass held for it.
			if (this.fieldsReconcileHolds === 0) this.pendingFieldsReconciles.clear();
		}
	}

	/**
	 * Saves, but not this instant.
	 *
	 * A typography slider is answered at every stop it crosses, so that the page
	 * follows the hand dragging it. Each of those used to write the whole of
	 * data.json -- two dozen full rewrites for one drag of the font size, and two
	 * dozen file events for whatever is syncing the vault. The page is dressed
	 * from the settings in memory and needs nothing from the disk, so the disk is
	 * told once the hand comes to rest. Whatever is waiting is written on unload,
	 * so a drag and a quit in the same breath still lands.
	 */
	saveSettingsSoon(): void {
		this.touchDashboardData();
		this.armSettingsSave();
	}

	/**
	 * Starts the wait before a deferred save over, and nothing else: a setting
	 * no dashboard draws, such as the step last opened, is saved through here
	 * so that remembering it does not read as a change to what is drawn.
	 */
	private armSettingsSave(): void {
		if (this.settingsSaveTimer !== null) {
			window.clearTimeout(this.settingsSaveTimer);
		}
		this.settingsSaveTimer = window.setTimeout(() => {
			this.settingsSaveTimer = null;
			// Nobody waits on this write, so a failure of it has nobody to
			// tell but the console.
			void this.writeSettings().catch((error: unknown) => {
				console.error('Snowflake: the settings could not be saved', error);
			});
		}, SETTINGS_SAVE_DELAY_MS);
	}

	/** Writes a deferred save now, if one is waiting. */
	async flushSettingsSave(): Promise<void> {
		if (this.settingsSaveTimer === null) return;
		window.clearTimeout(this.settingsSaveTimer);
		this.settingsSaveTimer = null;
		await this.writeSettings();
	}

	/**
	 * A deferred save still waiting on its timer, written now: null where
	 * none waits. The write itself is noted with every other write on its
	 * way, and is waited for there.
	 */
	private settleSettings(): Promise<void> | null {
		return this.settingsSaveTimer === null ? null : this.flushSettingsSave();
	}

	async saveSettings(): Promise<void> {
		// A setting may be one a dashboard draws by: the language, the
		// manuscript note to return to. One that is not is saved through
		// `armSettingsSave` instead.
		this.touchDashboardData();
		await this.writeSettings();
	}

	private async writeSettings(): Promise<void> {
		// Everything is written here, so a save still waiting on its timer has
		// nothing left to say: it would only write the same file a second time.
		if (this.settingsSaveTimer !== null) {
			window.clearTimeout(this.settingsSaveTimer);
			this.settingsSaveTimer = null;
		}
		const snapshot: SnowflakeSettings = {
			...this.settings,
			certificateCelebrations: {
				...this.settings.certificateCelebrations,
			},
		};
		// Noted from here, behind whatever write it waits its turn for, until
		// it has landed: a quit waits for it with every other write.
		const save = writeUnderWay(
			this.settingsSaveQueue.catch(() => undefined).then(() => this.saveData(snapshot)),
		);
		this.settingsSaveQueue = save;
		await save;
	}

	async handleSettingsChanged(key: string): Promise<void> {
		// The page's dress reaches every open stream as variables, and nothing
		// else needs to hear of it: no count to take again, no dashboard to
		// redraw. Answered first and alone, which is what lets a slider be
		// dragged live.
		if (isManuscriptPresentationKey(key)) {
			this.applyManuscriptPresentation();
			// The notes in Obsidian's own tabs that wear the dress wear the
			// new one too, a popover open over one of them shows it, and the
			// fields follow the page's alignment.
			this.notePresentation?.apply();
			this.noteToolbars?.sync();
			if (
				key === 'manuscriptTextAlign' ||
				key === 'manuscriptFirstLineIndent' ||
				key === 'manuscriptTintLight' ||
				key === 'manuscriptTintDark'
			) {
				this.applyBodyPreferences();
			}
			// The settings page shows these same values, and in 1.13 it stands
			// in a window of its own, so it can be open beside the popover that
			// just wrote one. It declines while it is the page doing the writing.
			this.settingTab?.refreshRows();
			return;
		}
		// How far the ground reaches is the bodies' to carry, every window's.
		if (key === 'manuscriptTintScope') {
			this.applyBodyPreferences();
			return;
		}
		// And so is how far focus mode steps things back: the fades read it
		// from there, so a rail is dragged live and nothing else hears of it.
		if (isFocusFadeKey(key)) {
			this.applyBodyPreferences();
			return;
		}
		// How far the dress reaches: the open notes are dressed or undressed
		// afresh, and every editor asked again whether its note is one of them.
		if (key === 'manuscriptPresentationScope') {
			this.dressNotes();
			this.refreshParagraphLineEditors();
			return;
		}
		// The wheel of chapters is a dress on a manuscript the streams already
		// hold: showing it or putting it away is the whole change. The toolbar
		// and the palette write it too, and the settings page shows it.
		if (key === 'showManuscriptContents') {
			for (const leaf of this.app.workspace.getLeavesOfType(
				MANUSCRIPT_VIEW_TYPE,
			)) {
				if (leaf.view instanceof SnowflakeManuscriptView) {
					leaf.view.applyContents();
				}
			}
			this.settingTab?.refreshRows();
			return;
		}
		// The bars above the notes show both, and the popover the one.
		if (key === 'manuscriptTypewriter' || key === 'manuscriptEnterParagraph') {
			this.noteToolbars?.sync();
		}
		// The explorer tools read their own keys straight from the settings:
		// a repaint of the open explorers is the whole change, and no count
		// and no dashboard needs to hear of it. The scope may also have
		// turned them off, or on again.
		if (key.startsWith('explorer')) {
			this.syncExplorer(key);
			return;
		}
		// Which mentions the streams mark is likewise a dress on text they
		// already hold: re-dressing the open streams is the whole change.
		if (key === 'manuscriptMentionHighlight') {
			this.applyManuscriptMentionMode();
			return;
		}
		// Custom highlight rules are dress alone -- transient marks over the
		// loaded segments -- so the same re-dress is again the whole change.
		if (
			key === 'customHighlightRules' ||
			key === 'customHighlightsEnabled' ||
			key === 'sensitiveHighlight'
		) {
			this.applyManuscriptMentionMode();
			return;
		}
		// How dialogue shows is likewise dress on text the streams hold.
		if (key === 'dialoguePresentation') {
			this.applyManuscriptMentionMode();
			return;
		}
		// The numbering rule is read when a note is named, and the export
		// settings when a file is written; nothing standing changes with them.
		if (key.startsWith('manuscriptChapterNumber')) return;
		// The export folder is one of the places the explorer tools reach.
		if (key === 'exportFolder') this.explorer?.settingsChanged(key);
		if (key.startsWith('export')) return;
		// The word milestones are dress on the count the streams already take
		// of the text they hold, so re-dressing the open streams is the whole
		// change here too.
		if (
			key === 'manuscriptMilestones' ||
			key === 'manuscriptMilestoneMode' ||
			key === 'manuscriptMilestoneInterval'
		) {
			this.applyManuscriptMentionMode();
			return;
		}
		// The sensitive list re-dresses at once too, but its counts feed the
		// tracking pane and the statistics, so it also falls through.
		if (key === 'sensitiveWords') {
			this.applyManuscriptMentionMode();
		}
		// The body dresses have a command as well as a row, and a row left
		// showing the old value is the next press undoing the command: the page
		// is asked to show what was written, and declines when it wrote it.
		if (key === 'reduceMotion' || key === 'hideTooltips') {
			this.applyBodyPreferences();
			this.settingTab?.refreshRows();
		}
		// Hidden scrollbars are a dress on every window, and the room a bar
		// takes, which the panels and tables hand back, moves with them.
		if (key === 'hideScrollbars') {
			this.applyBodyPreferences();
			this.publishScrollbarWidth();
			this.settingTab?.refreshRows();
			return;
		}
		if (key === 'manuscriptFocusLevel') {
			this.applyManuscriptModePresence();
			// The bars above the notes show the level, and their notes fade by it.
			this.noteToolbars?.sync();
			// The setting transition, deliberately not the effective focus: a
			// glance at another tab mid-session accrues idle, it does not end
			// the session.
			await this.handleFocusSessionTransition();
		}
		if (key === 'projectRoot') {
			this.projectHealth.clear();
			this.projectHealthKnown.clear();
			const recent = this.settings.recentProjectPath;
			if (recent !== null && !this.isDirectProjectFile(recent)) {
				this.settings.recentProjectPath = null;
				this.currentProjectLocale = null;
				await this.saveSettings();
			}
		}
		if (key === 'uiLocale' || key === 'protectManagedBoundaries') {
			this.app.workspace.updateOptions();
			this.refreshManagedEditors(
				key === 'protectManagedBoundaries' &&
					this.settings.protectManagedBoundaries,
			);
		}
		// The bars over notes are drawn in the language the plugin speaks, and
		// so is everything else the plugin drew: what stands outside the views
		// and every leaf's title at once, and the views' own content with the
		// refresh below -- or, for a view put away, at its reveal.
		if (key === 'uiLocale') {
			this.noteToolbars?.apply();
			this.relabelSurfaces();
		}
		// The palette's toggle writes it too, and the settings page shows it.
		if (key === 'protectManagedBoundaries') this.settingTab?.refreshRows();
		if (key === 'projectRoot') await this.syncCurrentProjectLocale();
		// Turning untimed tracking off files what the day has so far; the
		// stored records keep contributing to every reading either way.
		if (key === 'sessionTrackUntimedWords') {
			await this.sessions.untimedTrackingChanged();
		}
		// Whether the copies are counted is the harvester's to hear, and the
		// history tab's notice shows which.
		if (key === 'historyReadSnapshots') this.history.settingsChanged();
		// Every session widget is showing a session setting somewhere, and the
		// page they are set from is not one they can see change.
		if (key.startsWith('session')) this.sessionSettingsChanged();
		// The explorer's numbers follow the counting rule too.
		if (key === 'writingCountMode' || key === 'writingCountHeadings') {
			this.explorer?.settingsChanged(key);
		}
		this.scheduleWritingCountRefresh(0);
		await this.refreshDashboards();
	}

	private applyBodyPreferences(): void {
		this.applyBodyPreferencesToDocument(this.app.workspace.containerEl.doc);
		this.app.workspace.iterateAllLeaves((leaf) => {
			this.applyBodyPreferencesToDocument(leaf.view.containerEl.doc);
		});
		// An area turned dimmed or back draws or lifts the sheet under the
		// text of the page being written.
		this.tellManuscriptSheets();
	}

	/**
	 * Stamps the app with the focus levels that reach past the page — fading
	 * the rest of the workspace, and solo — and only while the page in front
	 * of the author is a stream, or a note of a project in the main area.
	 * Going anywhere else lifts all of it at once: the settings keep the
	 * author's choice, but the app is never left faded or folded away behind
	 * a note that has nothing to do with the book. A note in a sidebar fades
	 * on its own page only, since its sidebar would fade with the rest and
	 * fold away in solo.
	 */
	/**
	 * The focus level in force: the setting, except that solo on a phone or
	 * tablet behaves as deep. The mobile app has no element full screen to
	 * give solo, and hiding the tab header would take away a phone's only
	 * tab control.
	 */
	private effectiveFocusLevel(): ManuscriptFocusLevel {
		const level = this.settings.manuscriptFocusLevel;
		return level === 'solo' && isMobileDevice() ? 'deep' : level;
	}

	/**
	 * What the device class decides is drawn again after a flip: an iPad in
	 * split view becomes a phone and back while the app runs.
	 */
	private deviceClassChanged(): void {
		this.applyManuscriptModePresence();
		this.noteToolbars?.sync();
		this.settingTab?.refreshRows();
		for (const leaf of this.app.workspace.getLeavesOfType(DASHBOARD_VIEW_TYPE)) {
			if (leaf.view instanceof SnowflakeDashboardView) leaf.view.deviceClassChanged();
		}
		for (const leaf of this.app.workspace.getLeavesOfType(STORY_STRUCTURE_VIEW_TYPE)) {
			if (leaf.view instanceof SnowflakeStoryStructureView) leaf.view.deviceClassChanged();
		}
		void this.reconcileStickyFloats().catch((error: unknown) => {
			this.showError(error);
		});
	}

	private applyManuscriptModePresence(): void {
		const body = this.app.workspace.containerEl.doc.body;
		const level = this.effectiveFocusLevel();
		const note = this.activeProjectNote();
		const page =
			note !== null && note.leaf.getRoot() === this.app.workspace.rootSplit
				? note
				: null;
		const inFront = page !== null || this.activeManuscriptView() !== null;
		this.markModeContainers(page);
		body.classList.toggle(
			FOCUS_APP_CLASS,
			inFront && level !== 'off',
		);
		body.classList.toggle(
			'snowflake-method-focus-dashboard',
			inFront && (level === 'deep' || level === 'solo'),
		);
		const solo = inFront && level === 'solo';
		body.classList.toggle('snowflake-method-solo', solo);
		// Focus coming on or going off, and another page coming to the front,
		// draw or lift the sheet under the text of a stream.
		this.tellManuscriptSheets();
		// Full screen follows the level rather than the leaf: the fading lifts
		// and returns as the author glances at other tabs, but macOS animates
		// its way into and out of full screen, and a second of animation per
		// glance would be the mode punishing the glancing. Entered once when
		// solo is chosen, left once when it is put away.
		const doc = this.app.workspace.containerEl.doc;
		if (level === 'solo' && !this.soloFullscreen) {
			if (doc.fullscreenElement === null && fullscreenAvailable(doc)) {
				this.soloFullscreen = true;
				doc.documentElement.requestFullscreen().catch(() => {
					this.soloFullscreen = false;
				});
			}
		} else if (level !== 'solo' && this.soloFullscreen) {
			this.soloFullscreen = false;
			if (doc.fullscreenElement !== null) void doc.exitFullscreen();
		}
		if (solo && this.soloCollapsed === null) {
			this.soloCollapsed = {
				left: this.app.workspace.leftSplit.collapsed,
				right: this.app.workspace.rightSplit.collapsed,
			};
			this.app.workspace.leftSplit.collapse();
			this.app.workspace.rightSplit.collapse();
		} else if (!solo && this.soloCollapsed !== null) {
			// Only the sidebars solo itself folded: one the author had already put
			// away stays away.
			if (!this.soloCollapsed.left) this.app.workspace.leftSplit.expand();
			if (!this.soloCollapsed.right) this.app.workspace.rightSplit.expand();
			this.soloCollapsed = null;
		}
	}

	/**
	 * Marks the containers the focus levels select by: the leaf holding the
	 * page being written — the note of a project in front, or else every
	 * manuscript stream in the main area — and, for solo, the tab group and
	 * splits above it, and the leaf holding each dashboard. The stylesheet
	 * reads these classes where it once asked `:has()` what a container held,
	 * a question whose broad invalidation the plugin review flags. Swept and
	 * re-laid whole, because containers keep their elements as leaves move
	 * between them.
	 *
	 * A stream in a sidebar is left unmarked, as a note there is: its sidebar
	 * steps back whole and comes back whole, and a page marked inside it had
	 * its header, its bar and its margins faded a second time within what was
	 * faded already, and stayed so with the pointer on the sidebar. A stream
	 * in a window of its own is no part of this window either.
	 */
	private markModeContainers(note: MarkdownView | null): void {
		this.sweepModeContainers(this.app.workspace.containerEl.doc.body);
		const holdsPage = (view: View): void => {
			let above: HTMLElement | null = view.containerEl.closest('.workspace-leaf');
			while (above !== null && !above.classList.contains('mod-root')) {
				if (
					above.classList.contains('workspace-leaf') ||
					above.classList.contains('workspace-tabs') ||
					above.classList.contains('workspace-split')
				) {
					above.classList.add(HOLDS_PAGE_CLASS);
				}
				above = above.parentElement;
			}
		};
		if (note !== null) holdsPage(note);
		const main = this.app.workspace.rootSplit;
		this.app.workspace.iterateAllLeaves((leaf) => {
			if (leaf.view instanceof SnowflakeManuscriptView) {
				if (note === null && leaf.getRoot() === main) holdsPage(leaf.view);
			} else if (leaf.view instanceof SnowflakeDashboardView) {
				leaf.view.containerEl
					.closest('.workspace-leaf')
					?.classList.add(HOLDS_DASHBOARD_CLASS);
			}
		});
	}

	/** Takes the marks off every container under one window's body. */
	private sweepModeContainers(body: HTMLElement): void {
		for (const cls of [HOLDS_PAGE_CLASS, HOLDS_DASHBOARD_CLASS]) {
			for (const marked of Array.from(body.querySelectorAll(`.${cls}`))) {
				marked.classList.remove(cls);
			}
		}
	}

	/**
	 * Hands the containers back unmarked as the plugin goes. The leaves, tab
	 * groups and splits are the app's own and outlive it, and a dashboard is
	 * marked in whichever window it stands, so every window is swept and not
	 * the main one alone.
	 */
	private unmarkModeContainers(): void {
		const windows = new Set<Document>([this.app.workspace.containerEl.doc]);
		this.app.workspace.iterateAllLeaves((leaf) => {
			windows.add(leaf.view.containerEl.doc);
		});
		for (const targetDocument of windows) {
			this.sweepModeContainers(targetDocument.body);
		}
	}

	/** Whether the scrollbars are hidden: the setting, and never on mobile. */
	private scrollbarsHidden(): boolean {
		return this.settings.hideScrollbars && !isMobileDevice();
	}

	/**
	 * The author's dress choices, worn by a window's body as classes: fewer
	 * animations, no scrollbars and no tooltips, and beside them what the
	 * fields follow of the typography and how far focus mode steps things
	 * back. The settings window shares the main window's body classes, so
	 * it needs no telling of its own.
	 */
	private applyBodyPreferencesToDocument(targetDocument: Document): void {
		this.dressedDocuments.add(targetDocument);
		targetDocument.body.classList.toggle(
			REDUCE_MOTION_CLASS,
			this.settings.reduceMotion,
		);
		// Neither dress is worn on a phone or a tablet: the scroll indicators
		// there are overlays that take no room and are the only sign of more
		// below, and no tooltip ever shows where nothing hovers. The settings
		// keep their values for the desktop.
		targetDocument.body.classList.toggle(
			HIDE_SCROLLBARS_CLASS,
			this.scrollbarsHidden(),
		);
		targetDocument.body.classList.toggle(
			HIDE_TOOLTIPS_CLASS,
			this.settings.hideTooltips && !isMobileDevice(),
		);
		// The text's alignment, for the fields that follow the page. The start
		// of the line is a field's own and asks for nothing, so the class and
		// the word are both absent there.
		const align = this.settings.manuscriptTextAlign;
		targetDocument.body.classList.toggle(ALIGN_FIELDS_CLASS, align !== 'start');
		if (align !== 'start') {
			targetDocument.body.style.setProperty(FIELD_ALIGN_PROPERTY, align);
		} else {
			targetDocument.body.style.removeProperty(FIELD_ALIGN_PROPERTY);
		}
		// The first-line indent as well, with its measure: a box sets each
		// paragraph in as the page does, and sets nothing in at an indent of
		// nothing, when neither the class nor the measure is there. The page
		// takes none while its text is centred or set to the far side, and
		// neither does a box.
		const indent = firstLineIndentOf({
			firstLineIndent: this.settings.manuscriptFirstLineIndent,
			textAlign: align,
		});
		targetDocument.body.classList.toggle(INDENT_FIELDS_CLASS, indent > 0);
		if (indent > 0) {
			targetDocument.body.style.setProperty(
				FIELD_INDENT_PROPERTY,
				`${String(indent)}em`,
			);
		} else {
			targetDocument.body.style.removeProperty(FIELD_INDENT_PROPERTY);
		}
		// How far focus mode steps things back, for the fades to read: a
		// measure left where it always was says nothing, and the
		// stylesheet's own number stands. A dimmed area is drawn over a
		// darkened ground, which the class asks for.
		const fade = focusFadeOf(this.settings);
		for (const [property, value] of Object.entries(focusFadeStyle(fade))) {
			if (value === null) targetDocument.body.style.removeProperty(property);
			else targetDocument.body.style.setProperty(property, value);
		}
		targetDocument.body.classList.toggle(FOCUS_DIM_CLASS, focusAreaDimmed(fade));
		// The page's ground, for the tabs over the tinted pages, and wherever
		// it reaches past the typography: over the plugin's own views,
		// dialogs and panels, or over the whole app. The settings window
		// mirrors this body's style as it does its classes.
		applyTintReach(
			targetDocument,
			tintReach(this.settings.manuscriptTintScope, {
				tintLight: this.settings.manuscriptTintLight,
				tintDark: this.settings.manuscriptTintDark,
			}),
		);
	}

	private publishScrollbarWidth(): void {
		this.publishScrollbarWidthToDocument(this.app.workspace.containerEl.doc);
		this.app.workspace.iterateAllLeaves((leaf) => {
			this.publishScrollbarWidthToDocument(leaf.view.containerEl.doc);
		});
	}

	private publishScrollbarWidthToDocument(targetDocument: Document): void {
		this.scrollbarDocuments.add(targetDocument);
		this.ensureScrollbarSentinel(targetDocument);
		// The probe is passed over by the plugin's own hiding rule, so this is
		// the width a bar has on the machine; the room a bar takes is that, or
		// nothing while the setting hides the bars.
		const native = measureScrollbarWidth(targetDocument);
		// Nothing is published from a window that could not answer: the value
		// left standing is either a true one from before or none at all, and
		// asking again once the workspace is ready costs one probe.
		if (native === null) return;
		// While the setting shows the bars, the room is what a bar takes as
		// the page draws it, which a theme or a snippet can hide on its own.
		const room = this.scrollbarsHidden()
			? 0
			: (measureScrollbarWidth(targetDocument, { asDrawn: true }) ?? native);
		// Written only when it has actually moved. This is asked again every
		// time the window comes forward, and writing the same value back would
		// have every rule reading it re-evaluated for nothing.
		const body = targetDocument.body;
		for (const [property, value] of [
			[SCROLLBAR_NATIVE_WIDTH_PROPERTY, `${String(native)}px`],
			[SCROLLBAR_WIDTH_PROPERTY, `${String(room)}px`],
		] as const) {
			if (body.style.getPropertyValue(property) === value) continue;
			body.style.setProperty(property, value);
		}
	}

	private ensureScrollbarSentinel(targetDocument: Document): void {
		if (this.scrollbarSentinels.has(targetDocument)) return;
		const probe = targetDocument.body.createDiv({ cls: SCROLLBAR_PROBE_CLASS });
		probe.setCssStyles({
			position: 'absolute',
			top: '-9999px',
			width: '100px',
			height: '100px',
			overflowY: 'auto',
			scrollbarGutter: 'stable',
			scrollbarWidth: 'auto',
			visibility: 'hidden',
			pointerEvents: 'none',
		});
		const observer = new ResizeObserver(() => {
			// The publish writes only when the value moved, so the observer's
			// own first call after `observe` costs one skipped write.
			this.publishScrollbarWidthToDocument(targetDocument);
		});
		observer.observe(probe);
		this.scrollbarSentinels.set(targetDocument, { probe, observer });
	}

	private dropScrollbarSentinel(targetDocument: Document): void {
		const sentinel = this.scrollbarSentinels.get(targetDocument);
		if (sentinel === undefined) return;
		sentinel.observer.disconnect();
		sentinel.probe.remove();
		this.scrollbarSentinels.delete(targetDocument);
	}

	/**
	 * The writing count in the status bar: a snowflake and a number. A field
	 * of the plugin's own -- a form in a modal, a step on the dashboard --
	 * answers for itself while it has focus, because that is where the
	 * writing is going. Otherwise a Markdown note in front is counted from
	 * its editor's own buffer, so unsaved keystrokes already count; a
	 * manuscript stream counts the segment being written, or the whole
	 * manuscript while none is; a selection overrides any of them, under the
	 * same rules. Clicking offers the project and manuscript totals, counted
	 * on demand — a whole project is too much reading to do on every
	 * keystroke.
	 */
	private registerWritingCount(): void {
		// The app hides the status bar on mobile, so no item is made there:
		// the faces ride the toolbars instead, mounted as those are drawn.
		if (statusBarShown()) {
			this.register(this.writingFaces.mount(this.addStatusBarItem(), 'count', 'status-bar'));
		}
		this.registerEditorExtension(
			createSelectionWatchExtension((report) => {
				// The caret is half of the answer, not only the selection: it
				// says which of a note's marked sections is being written in.
				if (
					this.editorFocus?.path === report?.path &&
					this.editorFocus?.selectedText === report?.selectedText &&
					this.editorFocus?.caret === report?.caret
				) {
					return;
				}
				this.editorFocus = report;
				this.scheduleWritingCountRefresh();
			}),
		);
		this.registerEvent(
			this.app.workspace.on('editor-change', (editor, info) => {
				this.scheduleWritingCountRefresh();
				const path = info.file?.path;
				if (path === undefined) return;
				// The transaction is the activity; the text resolves lazily at
				// the session's debounce, so a burst of keystrokes never
				// materializes the note once per key.
				this.sessions.surfaceActivity(path);
				this.sessions.noteChanged(path, () => {
					try {
						// The leaf reuses one editor across the notes it opens,
						// and the debounce reads this later: by then the editor
						// may hold a different note, whose text must not be
						// counted as this one's. A swapped editor answers
						// nothing, and the disk answers instead.
						return info.file?.path === path ? editor.getValue() : null;
					} catch {
						return null;
					}
				});
			}),
		);
		// Focus decides whether a field is being written in at all, so a change
		// of field is worth a recount -- but only a change of field. Every
		// click in the app moves focus, and a stream in front with nothing
		// being edited answers a recount by reading its whole manuscript, so
		// clicking about must not set thousands of notes being summed again.
		// Typing and selecting are not enough either: they fire from every
		// editor, and a caret moving through a long note must not recount it.
		const doc = this.app.workspace.containerEl.doc;
		for (const event of ['focusin', 'focusout'] as const) {
			this.registerDomEvent(doc, event, () => {
				const field = this.focusedField();
				if (field === this.writingCountField) return;
				this.writingCountField = field;
				this.scheduleWritingCountRefresh(0);
			});
		}
		for (const event of ['input', 'selectionchange'] as const) {
			this.registerDomEvent(doc, event, () => {
				if (this.focusedField() === null) return;
				this.scheduleWritingCountRefresh();
			});
		}
		// Nothing is counted or repainted while the window is hidden; what
		// changed meanwhile is caught up the moment it shows again.
		this.registerDomEvent(doc, 'visibilitychange', () => {
			if (doc.hidden) return;
			this.scheduleWritingCountRefresh(0);
			this.repaintWritingSession();
		});
		this.register(() => {
			// The flag as well as the timer: a count already in flight resumes
			// after its await, and the status bar item it was going to paint
			// into is removed with the plugin. Without it that continuation
			// arms a fresh timer on a dead instance and nothing clears it.
			this.unloading = true;
			if (this.writingCountTimer !== null) {
				this.app.workspace.containerEl.win.clearTimeout(
					this.writingCountTimer,
				);
				this.writingCountTimer = null;
			}
		});
	}

	private registerWritingSessions(): void {
		// Always on show where there is a status bar: with no session running,
		// the icon is how a session is started, and a control that vanishes
		// cannot be clicked. Mobile has no bar, and the toolbars carry the face.
		if (statusBarShown()) {
			this.register(this.writingFaces.mount(this.addStatusBarItem(), 'session', 'status-bar'));
		}
		this.register(
			this.sessions.subscribe((event) => this.handleSessionEvent(event)),
		);
		this.register(
			this.history.subscribe((event) => this.handleHistoryEvent(event)),
		);
		// The core plugin turned on or off while the plugin runs is heard
		// here: the history tab's notice follows, and a store newly there is read.
		this.register(
			watchInternalPlugins(this.app, () => {
				this.history.availabilityChanged();
			}),
		);
		this.registerWritingSurfaceWatch(this.app.workspace.containerEl.doc);
		this.registerFieldMenu(this.app.workspace.containerEl.doc);
		// Popout windows already on screen never fire `window-open` again --
		// a plugin update or a disable-enable with one open -- so their
		// documents are gathered from the leaves they hold. Windows opened
		// later arrive through the `window-open` handler instead, so no
		// document is watched twice.
		const watched = new Set<Document>([this.app.workspace.containerEl.doc]);
		this.app.workspace.iterateAllLeaves((leaf) => {
			const doc = leaf.view.containerEl.doc;
			if (watched.has(doc)) return;
			watched.add(doc);
			this.registerWritingSurfaceWatch(doc);
			this.registerFieldMenu(doc);
		});
	}

	/** This installation's id, minted once and kept out of data.json. */
	private writingSessionDeviceId(): string {
		const kept = this.app.loadLocalStorage(SESSION_DEVICE_KEY) as unknown;
		if (typeof kept === 'string' && kept.length > 0) return kept;
		const minted = randomUuid();
		this.app.saveLocalStorage(SESSION_DEVICE_KEY, minted);
		return minted;
	}

	/**
	 * Whether a note is on somebody's screen to be written in: a markdown
	 * leaf in editing mode in any window, or the manuscript stream's editing
	 * segment. A vault write to such a note is its own editor's save echo,
	 * never an external edit, and the sessions must leave it to the editor to
	 * settle. A reading-mode leaf does not count: it has no buffer to echo
	 * and fires no editor events, so a write under it really is external and
	 * skipping the rebase would hand the foreign delta to the next keystroke.
	 */
	private isNoteOpenInEditor(path: string): boolean {
		for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
			if (
				leaf.view instanceof MarkdownView &&
				leaf.view.file?.path === path &&
				leaf.view.getMode() === 'source'
			) {
				return true;
			}
		}
		for (const leaf of this.app.workspace.getLeavesOfType(
			MANUSCRIPT_VIEW_TYPE,
		)) {
			if (
				leaf.view instanceof SnowflakeManuscriptView &&
				leaf.view.editingSegment() === path
			) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Watches one document for editing on this plugin's own writing surfaces.
	 *
	 * A session follows surfaces rather than editors, because an author
	 * filling in a character's storyline on the dashboard is writing, and one
	 * that only heard CodeMirror would call them idle. Only the clock is at
	 * stake: what a field holds has not reached a note yet, and the words are
	 * counted when it does.
	 */
	private registerWritingSurfaceWatch(doc: Document): void {
		this.registerDomEvent(doc, 'input', (event) => {
			const field = this.writingSurfaceField(event.target);
			if (field === null) return;
			this.sessions.surfaceActivity(this.fieldProjectPath(field));
		});
	}

	/**
	 * The project a box of the dashboard, of a board or of a dialog belongs
	 * to. The dashboard and the boards' view mark their roots, and a member
	 * form its dialog, since a note's
	 * menu opens the form of the note's project, which need not be the
	 * current one. A dialog of no mark of its own was opened from the one
	 * beneath it -- a vocabulary entry's from the form whose record asked for
	 * it -- and belongs to that one's project. Only a dialog over no marked
	 * one answers with the project the plugin calls current.
	 */
	private fieldProjectPath(field: HTMLElement): string | null {
		const marked = field.closest<HTMLElement>('[data-snowflake-project]');
		if (marked !== null) return marked.dataset.snowflakeProject ?? null;
		let layer = field.closest('.modal-container')?.previousElementSibling ?? null;
		for (; layer !== null; layer = layer.previousElementSibling) {
			const owner = layer.matches('.modal-container')
				? layer.querySelector<HTMLElement>('.modal[data-snowflake-project]')
				: null;
			if (owner !== null) return owner.dataset.snowflakeProject ?? null;
		}
		return this.settings.recentProjectPath;
	}

	/**
	 * The plugin's menu over words selected in a box of the dashboard, of a
	 * dialog of its own or of a card on a board, in one window. The press is read in the capture
	 * phase, before the browser moves the caret, and the menu stands in for
	 * the app's only where the right-click lands on the selection it found.
	 */
	private registerFieldMenu(doc: Document): void {
		this.registerDomEvent(
			doc,
			'mousedown',
			(event) => {
				if (event.button === 2) this.fieldPress.press(this.menuField(event.target));
			},
			{ capture: true },
		);
		this.registerDomEvent(
			doc,
			'contextmenu',
			(event) => {
				const field = this.menuField(event.target);
				const span = this.fieldPress.release(field);
				if (field === null || span === null) return;
				const projectPath = this.fieldProjectPath(field);
				if (projectPath === null) return;
				event.preventDefault();
				event.stopPropagation();
				this.openFieldMenu(field, span, projectPath, event);
			},
			{ capture: true },
		);
	}

	/**
	 * A box the menu serves, if the event landed in one: a box of the
	 * dashboard or of one of the plugin's dialogs, or a prose box wherever it
	 * stands, which is what a card's body is on the boards.
	 */
	private menuField(target: EventTarget | null): TextField | null {
		const field = textFieldOf(target);
		if (field === null) return null;
		return field.hasClass(PROSE_BOX_CLASS) ||
			field.closest(`.${DIALOG_CLASS}`) !== null ||
			field.closest('.snowflake-method-dashboard') !== null
			? field
			: null;
	}

	/**
	 * The box's own cut, copy and paste over the selection, then the
	 * manuscript menu's entries for the words: made into an entity or a
	 * sticky note in the project, or written out as plain text.
	 */
	private openFieldMenu(
		field: TextField,
		span: FieldSpan,
		projectPath: string,
		event: MouseEvent,
	): void {
		const locale = this.projectLocaleOfPath(projectPath);
		const t = (key: string, vars?: Record<string, string | number>): string =>
			this.translateForProject(locale, key, vars);
		const menu = new Menu();
		addClipboardEntries(menu, {
			t,
			field,
			span,
			showError: (error) => {
				this.showError(error);
			},
		});
		const section = 'snowflake-method';
		menu.addItem((item) =>
			item.setSection(section).setIsLabel(true).setTitle(t('plugin.name')),
		);
		this.addSelectionEntries(menu, {
			t,
			section,
			selection: span.text,
			projectPath,
			exportSelection: (text) => this.exportFieldPassage(projectPath, text),
		});
		menu.showAtMouseEvent(event);
	}

	/**
	 * The selected words' entries under a note's toolbar button: what the
	 * note's right-click menu carries of the plugin's, for a touch screen
	 * whose long press in the text is the system's own selection.
	 */
	private openNoteSelectionMenu(
		path: string,
		selection: string,
		save: () => Promise<void>,
		event: MouseEvent,
	): void {
		const t: Translate = (key, vars) =>
			this.translateForProject(this.noteStanding(path).locale, key, vars);
		const menu = new Menu();
		this.addSelectionEntries(menu, {
			t,
			section: 'snowflake-method',
			selection,
			projectPath: path,
			exportNote: () => save().then(() => this.exportNote(path)),
			exportSelection: (text) => this.exportPassage(path, text),
		});
		menu.showAtMouseEvent(event);
	}

	/**
	 * The selected words' entries under the plugin's heading, for the menus
	 * the plugin answers outside the stream: made into an entity or a sticky
	 * note in the project they belong to, where it may be written, then
	 * written out. One place, so a project note's menu and a box's menu gate
	 * and act alike; the stream builds the same entries through its host.
	 */
	private addSelectionEntries(
		menu: Menu,
		options: {
			t: Translate;
			section: string;
			selection: string;
			/** A path in the project, which says which project the words are made into. */
			projectPath: string;
			exportNote?: () => Promise<void>;
			exportSelection: (text: string) => Promise<void>;
		},
	): void {
		const { t, section, selection, exportNote } = options;
		const settled = (work: Promise<void>): void => {
			void work.catch((error: unknown) => {
				this.showError(error);
			});
		};
		const root = this.writableProjectRoot(options.projectPath);
		if (root !== null) {
			addSelectionMakers(menu, {
				t,
				section,
				selection,
				addEntity: (name) => {
					settled(this.addEntityFromText(root, name));
				},
				addAlias: (name) => {
					settled(this.addAliasFromText(root, name));
				},
				addStickyNote: (text) => {
					settled(this.addStickyNoteFromText(root, text));
				},
			});
		}
		addExportEntries(menu, {
			t,
			section,
			selection,
			...(exportNote === undefined
				? {}
				: {
						exportNote: () => {
							settled(exportNote());
						},
					}),
			exportSelection: (text) => {
				settled(options.exportSelection(text));
			},
		});
	}

	/**
	 * The folder of the project a path belongs to, where that project may be
	 * written. Found as `noteStanding` finds it, so a draft outside its
	 * project's folder and a project just renamed are found too, and refused
	 * only where the scan knows the project as read-only: the makers ask
	 * again when pressed.
	 */
	private writableProjectRoot(path: string): string | null {
		const root = this.noteProjectRoot(path);
		if (root === null) return null;
		return this.knownProjectRoots.has(root) && !this.knownProjectsByRoot.has(root) ? null : root;
	}

	/**
	 * A writing surface of this plugin's own, if the event landed in one. The
	 * ownership test the writing count already uses, minus Obsidian's
	 * settings window: a project root is configuration, not writing.
	 */
	private writingSurfaceField(target: EventTarget | null): WritingField | null {
		const field =
			target instanceof HTMLTextAreaElement ||
			(target instanceof HTMLInputElement &&
				COUNTABLE_FIELD_TYPES.has(target.type)) ||
			isProseBox(target)
				? target
				: null;
		if (field === null || !this.ownsField(field)) return null;
		return field.closest('.mod-settings') === null ? field : null;
	}

	private handleSessionEvent(event: WritingSessionEvent): void {
		if (this.unloading) return;
		if (event.kind === 'break-started') {
			new Notice(
				this.projectT('session.notice.breakStarted', { cycle: event.cycle }),
			);
		} else if (event.kind === 'work-started') {
			new Notice(
				this.projectT('session.notice.workStarted', { cycle: event.cycle }),
			);
		} else if (event.kind === 'corrupt-file-preserved') {
			new Notice(
				this.projectT('session.notice.corruptPreserved', { path: event.path }),
			);
		} else if (event.kind === 'recovered' && event.record !== null) {
			new Notice(this.projectT('session.notice.recovered'));
		} else if (
			event.kind === 'stopped' &&
			event.reason === 'countdown-completed'
		) {
			new Notice(this.projectT('session.notice.completed'));
		}
		this.repaintWritingSession();
		if (
			event.kind === 'started' ||
			event.kind === 'stopped' ||
			event.kind === 'recovered'
		) {
			this.scheduleRefresh(false);
		}
	}

	private handleHistoryEvent(event: ModificationHistoryEvent): void {
		if (this.unloading) return;
		if (event.kind === 'corrupt-file-preserved') {
			new Notice(
				this.projectT('history.notice.corruptPreserved', { path: event.path }),
			);
		}
	}

	/** What a note's frontmatter says now, off the cache; null for a path that is no file. */
	private frontmatterNow(path: string): ManagedFrontmatter | null {
		const file = this.app.vault.getFileByPath(path);
		if (file === null) return null;
		return this.app.metadataCache.getFileCache(file)?.frontmatter ?? null;
	}

	/**
	 * The store the harvester counts this pass, or null while the setting,
	 * the core plugin or the device says no. Asked at every pass, so the
	 * answer follows the core plugin as it is turned on and off.
	 */
	private snapshotStoreReader(): SnapshotStoreReader | null {
		if (!this.settings.historyReadSnapshots) return null;
		const availability = fileRecoveryAvailability(this.app);
		return availability.state === 'available' ? new IdbSnapshotStoreReader(availability.db) : null;
	}

	/** Whether the copies are being counted right now, as the history tab says it. */
	private historyAvailability(): HistoryAvailability {
		const status = this.history.status();
		const base = { harvesting: status.running, readThrough: status.readThrough };
		if (!this.settings.historyReadSnapshots) return { ...base, snapshots: 'setting-off' };
		const availability = fileRecoveryAvailability(this.app);
		switch (availability.state) {
			case 'disabled':
				return { ...base, snapshots: 'plugin-off' };
			case 'unsupported':
				return { ...base, snapshots: 'unsupported' };
			case 'unreadable':
				return { ...base, snapshots: 'unreadable' };
			case 'available':
				return { ...base, snapshots: status.lastError === null ? 'reading' : 'unreadable' };
		}
	}

	private repaintWritingSession(): LiveWritingSession | null {
		if (this.unloading || !this.writingFaces.anyShown('session')) return null;
		if (this.app.workspace.containerEl.doc.hidden) return null;
		const live = this.sessions.live();
		const iconName = SESSION_TYPE_ICONS[live?.type ?? 'stopwatch'];
		const line =
			live === null
				? ''
				: live.state === 'starting'
					? this.projectT('statusBar.sessionStarting')
					: formatClock(sessionClockMs(live));
		const tooltip =
			live === null
				? this.projectT('statusBar.sessionStart')
				: this.writingSessionTooltip(live);
		const look = [
			iconName,
			live?.state ?? 'none',
			live?.pomodoro?.phase ?? '',
		].join(':');
		const shown = this.sessionShown;
		if (
			shown !== null &&
			shown.text === line &&
			shown.tooltip === tooltip &&
			shown.look === look
		) {
			return live;
		}
		this.sessionShown = { text: line, tooltip, look };
		this.writingFaces.paintSession({
			icon: iconName,
			line,
			tooltip,
			paused: live?.state === 'paused',
			idle: live?.state === 'idle',
			break: live?.pomodoro?.phase === 'break',
		});
		return live;
	}

	private writingSessionTooltip(live: LiveWritingSession): string {
		const state =
			live.pomodoro?.phase === 'break'
				? 'break'
				: live.state;
		const lines = [
			[
				this.projectT(`session.type.${live.type}`),
				this.projectT(`session.state.${state}`),
				this.projectT(`session.mode.${live.writingMode}`),
				this.projectT(
					this.settings.sessionScope === 'project'
						? 'statusBar.scopeProject'
						: 'statusBar.scopeManuscript',
				),
				...(live.pomodoro === null
					? []
					: [
							this.projectT('session.stat.cycle', {
								cycle: live.pomodoro.cycle,
							}),
						]),
			].join(' · '),
			this.projectT('session.stat.focus', {
				duration: formatClock(live.durations.focusMs),
			}),
			this.projectT('session.stat.idle', {
				duration: formatClock(live.durations.idleMs),
			}),
			this.projectT('session.stat.total', {
				duration: formatClock(live.durations.totalMs),
			}),
			this.projectT('session.stat.words', {
				added: this.grouped(live.added),
				deleted: this.grouped(live.deleted),
				net: this.grouped(live.trackedNet),
			}),
		];
		if (live.startWordCount !== null) {
			lines.push(
				this.projectT('session.stat.startCount', {
					count: this.grouped(live.startWordCount),
				}),
			);
		}
		const pace = sessionPace(live.trackedNet, live.durations.focusMs);
		if (pace !== null) {
			lines.push(
				this.projectT('session.stat.pace', { pace: this.grouped(pace) }),
			);
		}
		return lines.join('\n');
	}

	private openWritingSessionMenu(event: MouseEvent): void {
		const menu = new Menu();
		const live = this.sessions.live();
		if (live === null) {
			for (const type of WRITING_SESSION_TYPES) {
				menu.addItem((entry) =>
					entry
						.setTitle(this.projectT(`sessionMenu.start.${type}`))
						.setIcon(SESSION_TYPE_ICONS[type])
						.onClick(() => {
							void this.startQuickSession(type).catch((error: unknown) => {
								this.showError(error);
							});
						}),
				);
			}
			menu.addItem((entry) =>
				entry
					.setTitle(this.projectT('sessionMenu.startWithOptions'))
					.setIcon('sliders-horizontal')
					.onClick(() => {
						this.openStartSessionModal();
					}),
			);
		} else {
			// A break is not the author's pause to lift; the entry hides.
			if (live.pomodoro?.phase !== 'break') {
				menu.addItem((entry) =>
					entry
						.setTitle(
							this.projectT(
								live.state === 'paused'
									? 'sessionMenu.resume'
									: 'sessionMenu.pause',
							),
						)
						.setIcon(live.state === 'paused' ? 'play' : 'pause')
						.onClick(() => {
							if (live.state === 'paused') this.sessions.resume();
							else this.sessions.pause();
						}),
				);
			}
			menu.addItem((entry) =>
				entry
					.setTitle(this.projectT('sessionMenu.stop'))
					.setIcon('square')
					.onClick(() => {
						void this.sessions.stop().catch((error: unknown) => {
							this.showError(error);
						});
					}),
			);
			menu.addSeparator();
			for (const mode of WRITING_MODES) {
				menu.addItem((entry) =>
					entry
						.setTitle(this.projectT(`session.mode.${mode}`))
						.setChecked(live.writingMode === mode)
						.onClick(() => {
							this.sessions.setWritingMode(mode);
						}),
				);
			}
		}
		menu.addSeparator();
		menu.addItem((entry) =>
			entry
				.setTitle(this.projectT('sessionMenu.openStatistics'))
				.setIcon('chart-line')
				.onClick(() => {
					void this.openStatisticsView().catch((error: unknown) => {
						this.showError(error);
					});
				}),
		);
		menu.showAtMouseEvent(event);
	}

	/** The clocks a new session starts with, read from the settings once. */
	private sessionTiming(type: WritingSessionType): WritingSessionTiming {
		const timing: WritingSessionTiming = {
			idleThresholdSeconds: this.settings.sessionIdleThresholdSeconds,
		};
		if (type === 'countdown') {
			timing.targetDurationSeconds = this.settings.sessionCountdownMinutes * 60;
		}
		if (type === 'pomodoro') {
			timing.workDurationSeconds =
				this.settings.sessionPomodoroWorkMinutes * 60;
			timing.breakDurationSeconds =
				this.settings.sessionPomodoroBreakMinutes * 60;
			timing.autoRepeat = this.settings.sessionPomodoroAutoRepeat;
		}
		return timing;
	}

	private async startQuickSession(type: WritingSessionType): Promise<void> {
		await this.startConfiguredSession({
			...this.configuredStart(),
			type,
		});
	}

	/** Every session panel on screen, waiting to be told a setting moved. */
	private readonly sessionSettingsListeners = new Set<() => void>();

	private sessionSettingsChanged(): void {
		for (const listener of this.sessionSettingsListeners) listener();
	}

	/** What the timer dialog settled, stored and announced to every panel. */
	private async saveSessionSetup(setup: SessionSetup): Promise<void> {
		// Clamped into the same limits the next launch will load them under,
		// so a length never works all day and comes back different tomorrow.
		this.settings.sessionDefaultType = setup.type;
		this.settings.sessionCountdownMinutes = clampSessionValue(
			'countdownMinutes',
			setup.countdownMinutes,
		);
		this.settings.sessionPomodoroWorkMinutes = clampSessionValue(
			'pomodoroWorkMinutes',
			setup.pomodoroWorkMinutes,
		);
		this.settings.sessionPomodoroBreakMinutes = clampSessionValue(
			'pomodoroBreakMinutes',
			setup.pomodoroBreakMinutes,
		);
		this.settings.sessionPomodoroAutoRepeat = setup.pomodoroAutoRepeat;
		this.settings.sessionWritingMode = setup.writingMode;
		this.settings.sessionStopwatchExpectedMinutes = clampSessionValue(
			'stopwatchExpectedMinutes',
			setup.stopwatchExpectedMinutes,
		);
		await this.saveSettings();
		// The mode is the one part of the setup a running session can still
		// take, and an author changing it mid-sitting means this sitting rather
		// than the next one.
		if (this.sessions.live() !== null) {
			this.sessions.setWritingMode(setup.writingMode);
		}
		this.sessionSettingsChanged();
	}

	/** Net words a day is aimed at, in whichever scope is being aimed at. */
	private dailyWordGoal(): number {
		return this.settings.sessionDailyGoalScope === 'manuscript'
			? this.settings.sessionDailyWordGoalManuscript
			: this.settings.sessionDailyWordGoalProject;
	}

	/**
	 * Switches which reading every widget is showing. Nothing is recounted and
	 * nothing is rewritten: a session records both scopes, so this only
	 * changes the question being asked of what is already on disk. The goal
	 * scope is left where it is, which is the point of it being its own.
	 */
	private toggleSessionScope(): void {
		const scope: WritingSessionScope =
			this.settings.sessionScope === 'project' ? 'manuscript' : 'project';
		this.settings.sessionScope = scope;
		void this.saveSettings();
		new Notice(
			this.projectT('messages.sessionScopeSwitched', {
				scope: this.projectT(`session.scope.${scope}`),
			}),
		);
		this.sessionSettingsChanged();
		this.rerenderStatisticsViews();
	}

	/** The clock and conditions the timer widget shows and starts on. */
	private sessionSetup(): SessionSetup {
		return {
			type: this.settings.sessionDefaultType,
			countdownMinutes: this.settings.sessionCountdownMinutes,
			pomodoroWorkMinutes: this.settings.sessionPomodoroWorkMinutes,
			pomodoroBreakMinutes: this.settings.sessionPomodoroBreakMinutes,
			pomodoroAutoRepeat: this.settings.sessionPomodoroAutoRepeat,
			writingMode: this.settings.sessionWritingMode,
			stopwatchExpectedMinutes:
				this.settings.sessionStopwatchExpectedMinutes,
		};
	}

	/** The saved setup as a start request. */
	private configuredStart(): StartSessionRequest {
		const setup = this.sessionSetup();
		return { type: setup.type, writingMode: setup.writingMode };
	}

	private async startConfiguredSession(
		request: StartSessionRequest,
		projectPath: string | null = null,
	): Promise<void> {
		const project =
			projectPath === null
				? await this.writingCountProject()
				: await this.resolveProject(projectPath);
		if (project === null) {
			new Notice(this.projectT('messages.noCurrentProject'));
			return;
		}
		const options: StartWritingSessionOptions = {
			...request,
			startMode: 'manual',
			timing: this.sessionTiming(request.type),
			countOptions: this.writingCountOptions(),
		};
		await this.sessions.start(project, options);
	}

	/**
	 * Setting the clock and starting on it are the same dialog: what a session
	 * begins under is exactly what the timer is set to, so choosing it here
	 * settles both, and the button says Start rather than Save.
	 */
	private openStartSessionModal(): void {
		new SessionSetupModal(
			this.app,
			this.projectT,
			this.sessionSetup(),
			async (setup) => {
				await this.saveSessionSetup(setup);
				await this.startConfiguredSession(this.configuredStart());
			},
			'session.modal.start',
		).open();
	}

	/**
	 * The auto session that follows the focus-mode setting: turned on from
	 * off, it starts a strict stopwatch; turned off, it ends the session it
	 * started and no other. Auto never replaces a manual session.
	 */
	private async handleFocusSessionTransition(): Promise<void> {
		const level = this.settings.manuscriptFocusLevel;
		const was = this.lastFocusLevel;
		this.lastFocusLevel = level;
		if (was === level) return;
		if (was === 'off' && level !== 'off') {
			if (!this.settings.sessionAutoWithFocusMode) return;
			if (this.sessions.isRunning()) return;
			const project = await this.writingCountProject();
			if (project === null) return;
			await this.sessions.startAuto(project, {
				type: 'stopwatch',
				writingMode: 'draft',
				timing: this.sessionTiming('stopwatch'),
				countOptions: this.writingCountOptions(),
			});
			return;
		}
		if (was !== 'off' && level === 'off') {
			await this.sessions.stopIfAuto('focus-mode-ended');
		}
	}

	/**
	 * A side view opened or brought forward: on mobile, its drawer. A view
	 * not yet made is made in the right drawer. A phone shows one drawer at a
	 * time, so the other is closed and its slide allowed to end first, which
	 * Obsidian's native interface needs when the view is asked for from a
	 * menu in that other drawer ({@link makeWayForDrawer}).
	 */
	private async openSideView(type: string): Promise<void> {
		const { workspace } = this.app;
		const standing = workspace.getLeavesOfType(type)[0];
		// A view standing on the page has no drawer to make way for.
		const side = standing === undefined ? 'right' : drawerSideOf(workspace, standing);
		if (side !== null) await makeWayForDrawer(workspace, side);
		// Read again: the wait is long enough for a second press to have made the view.
		const existing = workspace.getLeavesOfType(type)[0];
		if (existing !== undefined) {
			await workspace.revealLeaf(existing);
			return;
		}
		const leaf = workspace.getRightLeaf(false);
		if (leaf === null) return;
		await leaf.setViewState({ type, active: true });
		await workspace.revealLeaf(leaf);
	}

	async openStatisticsView(): Promise<void> {
		await this.openSideView(STATISTICS_VIEW_TYPE);
	}

	/** The dashboard brought forward on the modification history, the statistics pane's fourth tab. */
	async openModificationHistory(): Promise<void> {
		const view = await this.revealDashboard();
		await view?.showStatisticsTab('history');
	}

	// ---- Screen recording ----

	/** The desktop's own parts as the main window reaches them, or null where it has none. */
	private desktopParts(): DesktopShell | null {
		return desktopShell(this.app.workspace.containerEl.win);
	}

	/**
	 * One of Obsidian's windows as a recording is told of it. Every window
	 * reaches the desktop's parts for itself, so each names its own number.
	 */
	private desktopWindow(target: Window): DesktopWindow {
		return {
			key: target,
			id: nativeWindowId(desktopShell(target)?.windowSource() ?? null),
			title: target.document.title,
		};
	}

	/**
	 * Tells a recording that runs of a window that opened or came forward.
	 * While none runs nothing is asked of the desktop: naming a window is a
	 * word with Obsidian's main process each time, and windows come forward
	 * all day.
	 */
	private tellRecording(what: 'opened' | 'focused', target: Window): void {
		const service = this.recording;
		if (service === null || service.state().phase !== 'recording') return;
		const told = this.desktopWindow(target);
		if (what === 'opened') service.windowOpened(told);
		else service.windowFocused(told);
	}

	/**
	 * Obsidian's own windows: the main one first, then each a tab was moved
	 * out into, found by the leaves they hold, and the one in use.
	 */
	private desktopWindows(): { all: DesktopWindow[]; active: DesktopWindow | null } {
		const main = this.app.workspace.containerEl.win;
		const found = new Set<Window>([main]);
		this.app.workspace.iterateAllLeaves((leaf) => {
			found.add(leaf.view.containerEl.win);
		});
		const front = main.activeWindow;
		return {
			all: [...found].map((target) => this.desktopWindow(target)),
			active: found.has(front) ? this.desktopWindow(front) : null,
		};
	}

	/**
	 * The recording service, with everything it may reach handed in: the
	 * vault for a folder inside it, the desktop's shell and runner for what
	 * is outside, the device's own storage for the choices and the ledger,
	 * and Obsidian's secrets for OBS's password.
	 */
	private createScreenRecording(): ScreenRecordingService {
		return new ScreenRecordingService({
			system: () => desktopSystem(),
			preferences: () => this.recordingPreferences(),
			savePreferences: (next) => {
				this.saveRecordingPreferences(next);
			},
			secret: (name) => this.app.secretStorage.getSecret(name),
			place: {
				system: () => desktopSystem() ?? 'mac',
				vaultBase: () => this.vaultDisk()?.getBasePath() ?? null,
				videosFolder: () => this.desktopParts()?.videosFolder() ?? null,
				// Beside the projects, where the archive and the exports stand too.
				defaultVaultFolder: () => projectRecordingRoot(this.settings.projectRoot),
				projectRoots: () => [...this.knownProjectsByRoot.keys()],
				fullPath: (path) => this.vaultDisk()?.getFullPath(normalizePath(path)) ?? path,
				mkdir: (path) => this.app.vault.adapter.mkdir(normalizePath(path)),
				list: async (path) => {
					const folder = normalizePath(path);
					if (!(await this.app.vault.adapter.exists(folder))) return null;
					return { files: (await this.app.vault.adapter.list(folder)).files };
				},
				size: async (path) => (await this.app.vault.adapter.stat(normalizePath(path)))?.size ?? null,
			},
			processes: () => desktopProcessRunner(),
			shell: () => this.desktopParts(),
			windows: () => this.desktopWindows(),
			openSocket: (url) => windowSocket(url),
			journal: {
				load: () => this.app.loadLocalStorage(SCREEN_RECORDING_LEDGER_KEY) as unknown,
				save: (journal) => {
					this.app.saveLocalStorage(SCREEN_RECORDING_LEDGER_KEY, journal);
				},
			},
			nativeLedger: {
				load: () => this.app.loadLocalStorage(SCREEN_RECORDING_NATIVE_KEY) as unknown,
				save: (entry) => {
					this.app.saveLocalStorage(SCREEN_RECORDING_NATIVE_KEY, entry);
				},
			},
			// The main window's clock, so a popout closing never takes a
			// recording's timers with it.
			timers: {
				set: (handler, ms) => window.setTimeout(handler, ms),
				clear: (handle) => {
					if (typeof handle === 'number') window.clearTimeout(handle);
				},
			},
			now: () => Date.now(),
			mint: () => randomUuid(),
			// Shown in the window in use, and counted on the main window's clock.
			countIn: () =>
				countRecordingIn({
					host: activeDocument.body,
					t: this.globalT,
					timers: {
						set: (handler, ms) => window.setTimeout(handler, ms),
						clear: (handle) => {
							if (typeof handle === 'number') window.clearTimeout(handle);
						},
					},
					onEscape: (handler) => {
						// Escape is the count's while it runs, and every other key goes on to the app as before.
						const scope = new Scope(this.app.scope);
						scope.register([], 'Escape', (event) => {
							// One that only ends a composition is the input method's, as in the dialogs.
							if (!event.isComposing) handler();
							return false;
						});
						this.app.keymap.pushScope(scope);
						return () => {
							this.app.keymap.popScope(scope);
						};
					},
				}),
		});
	}

	private registerScreenRecording(): void {
		const service = this.recording;
		if (service === null) return;
		this.register(service.subscribe((event) => this.handleRecordingEvent(event)));
		// A recorder an earlier run left going is ended, and its file named.
		void service.mend();
		// A window that was open before the plugin loaded never fires
		// `window-open` again, so its coming forward is listened for here.
		// Later windows are heard through that event, and none twice.
		const heard = new Set<Window>([this.app.workspace.containerEl.win]);
		this.app.workspace.iterateAllLeaves((leaf) => {
			const target = leaf.view.containerEl.win;
			if (heard.has(target)) return;
			heard.add(target);
			this.registerDomEvent(target, 'focus', () => {
				this.tellRecording('focused', target);
			});
		});
		// The ribbon's button starts a recording and ends it, and wears which
		// of the two a press will do. Its right-click stays the app's own,
		// which arranges the ribbon.
		const ribbon = this.addLabelledRibbonIcon('video', 'commands.startScreenRecording', () => {
			this.toggleScreenRecording();
		});
		ribbon.addClass(RECORDING_RIBBON_CLASS);
		// It stands under the sticky note's button. The app sorts a button its
		// saved order does not know above every other once the layout loads,
		// so the button is put in its place after that, once on a device:
		// from then on its place is the author's to drag.
		this.app.workspace.onLayoutReady(() => {
			const sticky = this.stickyRibbon;
			if (sticky === null || this.app.loadLocalStorage(SCREEN_RECORDING_RIBBON_KEY) === true) return;
			if (placeRibbonButtonUnder(this.app.workspace.leftRibbon, ribbon, sticky)) {
				this.app.saveLocalStorage(SCREEN_RECORDING_RIBBON_KEY, true);
			}
		});
		// The settings page locks its recording rows while one runs, and
		// frees them when it ends: told only as that changes, never on a
		// recording's every word, which would rebuild the page under a hand.
		let idle = service.state().phase === 'idle';
		const dress = (): void => {
			const face = recordingRibbonFace(service.state().phase);
			const entry = this.ribbonLabels.find((label) => label.el === ribbon);
			if (entry !== undefined) entry.key = face.key;
			if (ribbon.dataset.icon !== face.icon) {
				ribbon.dataset.icon = face.icon;
				setIcon(ribbon, face.icon);
			}
			ribbon.setAttribute('aria-label', this.globalT(face.key));
			ribbon.toggleClass('is-recording', face.recording);
			ribbon.toggleClass('is-busy', face.busy);
			const nowIdle = service.state().phase === 'idle';
			if (nowIdle !== idle) {
				idle = nowIdle;
				this.settingTab?.refreshRows();
			}
		};
		this.register(
			service.subscribe((event) => {
				if (event.kind === 'changed') dress();
			}),
		);
		dress();
		// The mark shows only while a recording runs, where there is a bar to show it on.
		if (statusBarShown()) {
			this.register(
				mountRecordingFace(this.addStatusBarItem(), {
					t: this.globalT,
					state: () => service.state(),
					subscribe: (listener) =>
						service.subscribe((event) => {
							if (event.kind === 'changed') listener();
						}),
					openMenu: (event) => {
						this.openScreenRecordingMenu(event);
					},
				}),
			);
		}
	}

	/** What a recording has to say to an author who may be anywhere in the app. */
	private handleRecordingEvent(event: RecordingEvent): void {
		// A recording is no project's, so it speaks the app's language, as the ribbon and the settings do.
		if (event.kind === 'failed') {
			new Notice(recordingErrorText(this.globalT, event));
		} else if (event.kind === 'ended') {
			if (event.path !== null) {
				const name = recordingFileName(event.path);
				const more = event.more ?? 0;
				new Notice(
					more > 0
						? this.globalT('recording.notice.savedMore', { name, count: more })
						: this.globalT('recording.notice.saved', { name }),
				);
			}
		} else if (event.kind === 'notice') {
			new Notice(this.globalT(recordingNoticeKey(event.code)));
		}
	}

	/** The choices as the device keeps them, read once and kept until they change. */
	private recordingPreferences(): RecordingPreferences {
		this.recordingChoices ??= sanitizeRecordingPreferences(
			this.app.loadLocalStorage(SCREEN_RECORDING_KEY) as unknown,
			desktopSystem() ?? 'mac',
		);
		return this.recordingChoices;
	}

	private saveRecordingPreferences(next: RecordingPreferences): void {
		const kept = sanitizeRecordingPreferences(next, desktopSystem() ?? 'mac');
		this.recordingChoices = kept;
		this.app.saveLocalStorage(SCREEN_RECORDING_KEY, kept);
	}

	/**
	 * The local API with what it is handed of the plugin: the answers only
	 * the plugin can give, each asked for by name, and the device's way to
	 * answer on a port. It is handed no view, no dialog and no notice.
	 */
	private createLocalApiDoors(): LocalApi {
		const host: ApiHost = {
			projects: this.projects,
			sessions: this.sessions,
			history: this.history,
			roster: async () => ({
				active: await this.discoverProjects(),
				archived: await this.projects.listArchivedProjects(this.settings.projectRoot),
			}),
			currentProjectPath: () => this.settings.recentProjectPath,
			countOptions: () => this.writingCountOptions(),
			today: () => this.sessions.today(),
			sessionScopes: () => ({ shown: this.settings.sessionScope, goal: this.settings.sessionDailyGoalScope }),
			derivedTaskSources: (project) => this.deriveTaskSources(project),
			analysisConfig: (project) => this.analysisConfigFor(project),
			mentionSources: (project) => this.listWikilinkTargets(project.projectFile),
			oneClickFormatting: (body) => oneClickFormatting(body, pluginWrittenRanges(body, 'draft')),
			frequencyFilters: async (project) => ({
				stopwords: this.frequencyStopwords(project.locale),
				names: await this.entityExclusionTerms(project),
			}),
			pluginVersion: () => this.manifest.version,
			vaultName: () => this.app.vault.getName(),
			projectsRoot: () => normalizeProjectRoot(this.settings.projectRoot),
			port: () => this.localApiPreferences().port,
			access: () => this.localApiPreferences().access,
			token: () => this.localApiToken(),
			cliEnabled: () => this.localApiPreferences().cli,
			ready: () => this.projectScanReady,
			isReady: () => this.projectScanIsReady,
			leaving: () => this.unloading || this.pageLeaving,
			asPlugin: (run) => this.history.asPlugin(() => this.projects.repository.unattended(run)),
			asBatch: (run) => this.withoutFieldsReconcile(run),
			importing: async (run) => {
				const report = await this.importAsOneRun(run);
				this.invalidateProjectHealth(report.target.projectFile);
				this.invalidateProjectDiscovery();
				void this.refreshDashboards({ streams: true }).catch((error: unknown) => {
					console.error('Snowflake: the screens could not follow an import made through the local API', error);
				});
				return report;
			},
			exportDefaults: () => this.exportOptions(),
			settings: () => this.settingsForCaller(),
			changeSettings: (change) => this.changeSettingsForCaller(change),
			startSession: (project, start) => this.startSessionForCaller(project, start),
			stopSession: () => this.sessions.stop('manual'),
			canvasWords: (project) => this.canvasExportWords((key, vars) => this.translateForProject(project.locale, key, vars)),
			asksBeforeLinkUpdates: () => this.obsidianAsksBeforeLinkUpdates(),
			settleNotes: (paths) => this.settleNotesForWriter(paths),
			releaseNotes: (paths) => this.releaseNotesForWriter(paths),
			chapterNumbering: () => this.chapterNumbering(),
			now: () => Date.now(),
			mint: (kind) => createStableId(kind),
			recordsChanged: (what) => {
				this.tellRecordsChanged(what);
			},
			stickyNoteDeleted: (id) => {
				this.closeStickyFloats(id);
				this.stickyNoteHub.forget(id);
			},
			createProject: (request) => this.performProjectCreate(request, NOT_THE_AUTHOR),
			renameProject: (project, title) =>
				this.performProjectRename({ path: project.projectFile, rootPath: project.rootPath }, title, NOT_THE_AUTHOR),
			setProjectSeries: (project, series) => this.performProjectSeries(project.projectFile, series),
			archiveProject: (project) => this.performProjectArchive({ path: project.projectFile, rootPath: project.rootPath }),
			restoreProject: (project) => this.performProjectRestore({ path: project.projectFile, rootPath: project.rootPath }),
		};
		this.projects.repository.asksBeforeLinkUpdates = () => this.obsidianAsksBeforeLinkUpdates();
		return createLocalApi(host, {
			listeners: () => desktopListenerFactory(),
			// The wait before a wrong token is answered, kept only while the
			// window can be seen: a hidden window's clock would hold the
			// answer back by up to a minute.
			pause: pauseWhileSeen({
				hidden: () => this.app.workspace.containerEl.doc.hidden,
				set: (handler, ms) => this.app.workspace.containerEl.win.setTimeout(handler, ms),
				turn: (handler) => {
					this.hiddenTurns ??= createMessageTurns();
					this.hiddenTurns.take(handler);
				},
			}),
			serverChanged: (status) => {
				// Why it could not be started is said once, where the author
				// will see it, and stands in the settings until it is put right.
				if (status.state === 'failed') {
					new Notice(this.globalT(`localApi.status.${status.reason}`, { port: status.port }));
				}
				this.settingTab?.refreshRows();
			},
		});
	}

	/** The settings a caller of the local API is told: the ones that change what it is answered, and how the manuscript's page looks. */
	private settingsForCaller(): AuthorSettings {
		const held = this.settings;
		return {
			counting: this.writingCountOptions(),
			chapterNumbering: held.manuscriptChapterNumbering,
			dailyGoals: {
				project: held.sessionDailyWordGoalProject,
				manuscript: held.sessionDailyWordGoalManuscript,
				scope: held.sessionDailyGoalScope,
			},
			sessionScope: held.sessionScope,
			session: {
				type: held.sessionDefaultType,
				writingMode: held.sessionWritingMode,
				countdownMinutes: held.sessionCountdownMinutes,
				pomodoroWorkMinutes: held.sessionPomodoroWorkMinutes,
				pomodoroBreakMinutes: held.sessionPomodoroBreakMinutes,
				pomodoroAutoRepeat: held.sessionPomodoroAutoRepeat,
			},
			dialogueMarks: this.dialogueStylesFromSettings(),
			sensitiveWords: parseSensitiveWords(held.sensitiveWords),
			page: {
				typewriter: held.manuscriptTypewriter,
				focus: held.manuscriptFocusLevel,
				enterParagraph: held.manuscriptEnterParagraph,
				appearance: this.manuscriptPresentation(),
				marks: {
					mentions: held.manuscriptMentionHighlight,
					sensitiveWords: held.sensitiveHighlight,
					dialogue: held.dialoguePresentation,
					customHighlights: held.customHighlightsEnabled,
				},
			},
		};
	}

	/**
	 * The settings a caller of the local API may change, changed as the
	 * settings page and the bar over the manuscript change them: held to the
	 * bounds those hold them to, saved once, and each one that moved told to
	 * the screens that show it. One sent as it already stands is neither
	 * saved nor told.
	 */
	private async changeSettingsForCaller(change: AuthorSettingsChange): Promise<void> {
		const asked: Partial<SnowflakeSettings> = {};
		if (change.counting?.mode !== undefined) asked.writingCountMode = change.counting.mode;
		if (change.counting?.headings !== undefined) asked.writingCountHeadings = change.counting.headings;
		if (change.dailyGoals?.project !== undefined) asked.sessionDailyWordGoalProject = change.dailyGoals.project;
		if (change.dailyGoals?.manuscript !== undefined) asked.sessionDailyWordGoalManuscript = change.dailyGoals.manuscript;
		if (change.dailyGoals?.scope !== undefined) asked.sessionDailyGoalScope = change.dailyGoals.scope;
		if (change.sessionScope !== undefined) asked.sessionScope = change.sessionScope;
		if (change.sensitiveWords !== undefined) asked.sensitiveWords = change.sensitiveWords.join('\n');
		const page = change.page;
		if (page?.typewriter !== undefined) asked.manuscriptTypewriter = page.typewriter;
		if (page?.focus !== undefined) asked.manuscriptFocusLevel = page.focus;
		if (page?.enterParagraph !== undefined) asked.manuscriptEnterParagraph = page.enterParagraph;
		const look = page?.appearance;
		if (look?.fontFamily !== undefined) asked.manuscriptFontFamily = look.fontFamily;
		if (look?.fontSize !== undefined) asked.manuscriptFontSize = look.fontSize;
		if (look?.lineHeight !== undefined) asked.manuscriptLineHeight = look.lineHeight;
		if (look?.contentWidth !== undefined) asked.manuscriptContentWidth = look.contentWidth;
		if (look?.paragraphSpacing !== undefined) asked.manuscriptParagraphSpacing = look.paragraphSpacing;
		if (look?.firstLineIndent !== undefined) asked.manuscriptFirstLineIndent = look.firstLineIndent;
		if (look?.titleAlign !== undefined) asked.manuscriptTitleAlign = look.titleAlign;
		if (look?.textAlign !== undefined) asked.manuscriptTextAlign = look.textAlign;
		if (look?.hyphenation !== undefined) asked.manuscriptHyphenation = look.hyphenation;
		if (look?.tintLight !== undefined) asked.manuscriptTintLight = look.tintLight;
		if (look?.tintDark !== undefined) asked.manuscriptTintDark = look.tintDark;
		if (look?.guide !== undefined) asked.manuscriptGuide = look.guide;
		const marks = page?.marks;
		if (marks?.mentions !== undefined) asked.manuscriptMentionHighlight = marks.mentions;
		if (marks?.sensitiveWords !== undefined) asked.sensitiveHighlight = marks.sensitiveWords;
		if (marks?.dialogue !== undefined) asked.dialoguePresentation = marks.dialogue;
		if (marks?.customHighlights !== undefined) asked.customHighlightsEnabled = marks.customHighlights;
		const kept = sanitizeSettings({ ...this.settings, ...asked });
		const moved = (Object.keys(asked) as (keyof SnowflakeSettings)[]).filter((key) => kept[key] !== this.settings[key]);
		if (moved.length === 0) return;
		Object.assign(this.settings, Object.fromEntries(moved.map((key) => [key, kept[key]])));
		// A face newly set goes to the top of the font picker's list, as it does when the author picks one.
		if (moved.includes('manuscriptFontFamily')) {
			this.settings.manuscriptRecentFonts = rememberFontFamily(this.settings.manuscriptRecentFonts, this.settings.manuscriptFontFamily);
		}
		await this.saveSettings();
		for (const key of moved) await this.handleSettingsChanged(key);
		this.settingTab?.refreshRows();
	}

	/** The author's timer started for a caller of the local API, on the clock the author has set. */
	private async startSessionForCaller(project: ProjectSnapshot, start: SessionStart): Promise<void> {
		const type = start.type ?? this.settings.sessionDefaultType;
		const timing = this.sessionTiming(type);
		if (start.minutes !== null && type === 'countdown') timing.targetDurationSeconds = start.minutes * 60;
		await this.sessions.start(project, {
			type,
			writingMode: start.writingMode ?? this.settings.sessionWritingMode,
			startMode: 'manual',
			timing,
			countOptions: this.writingCountOptions(),
		});
	}

	/**
	 * Whether Obsidian will stop to ask the author before it rewrites the
	 * links to a note that moved: "Automatically update internal links"
	 * under Files and links, read where the app keeps it, which is not in
	 * its published API. An app that no longer says is taken to ask. A
	 * rename refused can be asked for again, and one left waiting on a
	 * dialog nobody sees cannot.
	 */
	private obsidianAsksBeforeLinkUpdates(): boolean {
		const vault = this.app.vault as Vault & { getConfig?: (key: string) => unknown };
		return vault.getConfig?.('alwaysUpdateLinks') !== true;
	}

	/**
	 * What the author has typed into these notes and not saved, sent to
	 * their files before another writer changes them: a tab the app itself
	 * holds one of them in, every stream, and every sticky note. The streams
	 * and the sticky notes write whatever they hold, since each knows its
	 * own notes and asking costs nothing where there is nothing to write.
	 * Every editor is left open.
	 */
	private async settleNotesForWriter(paths: readonly string[]): Promise<void> {
		const wanted = new Set(paths);
		for (const note of this.openNotes()) {
			if (note.path !== null && wanted.has(note.path)) await note.save();
		}
		await this.settleWriting();
	}

	/**
	 * The plugin's own editor on each of these notes closed, where one is
	 * open: a stream's on a manuscript note, and whichever surface holds a
	 * sticky note for editing. Each writes what it holds on its way down.
	 *
	 * A stream or a sticky note that cannot write what it holds keeps its
	 * editor, which is then the only place the author's words are, and the
	 * writer is told by a refusal that it is to change nothing.
	 */
	private async releaseNotesForWriter(paths: readonly string[]): Promise<void> {
		for (const leaf of this.app.workspace.getLeavesOfType(MANUSCRIPT_VIEW_TYPE)) {
			const view = leaf.view;
			if (!(view instanceof SnowflakeManuscriptView)) continue;
			for (const path of paths) {
				if ((await view.releaseSegment(path)) === 'unsaved') throw new EditorUnsavedError(path);
			}
		}
		for (const path of paths) {
			if (!isStickyNotePath(path)) continue;
			// A sticky note's editor is held by the note's id, which its file says.
			const note = await this.projects.stickyNotes.read(path);
			if (note !== null && !(await this.stickyNoteHub.claims.yieldTo(note.id))) {
				throw new EditorUnsavedError(path);
			}
		}
	}

	/**
	 * The screens told that records were changed from outside them, at once
	 * and as each is told by the plugin's own buttons: the task board by its
	 * bell, the sticky notes by their hub, and the streams and dashboards
	 * for a thread or a revision. The vault's own word of the change follows
	 * a moment later and finds them level.
	 */
	private tellRecordsChanged(what: ChangedRecords): void {
		const lost = (error: unknown): void => {
			console.error('Snowflake: the screens could not follow a change made through the local API', error);
		};
		if (what === 'tasks') {
			this.taskBell.ring();
			return;
		}
		if (what === 'stickyNotes') {
			this.stickyNoteHub.notify();
			return;
		}
		if (what === 'manuscript') {
			void this.refreshManuscriptStreams().catch(lost);
			return;
		}
		if (what === 'timeline') {
			this.timelineBell.ring();
			return;
		}
		if (what === 'beatSheets') {
			this.beatSheetBell.ring();
			return;
		}
		if (what === 'freeform') {
			this.freeformBell.ring();
			return;
		}
		if (what === 'relationshipGraph') {
			this.relationshipGraphBell.ring();
			return;
		}
		if (what === 'mentions') {
			this.applyManuscriptMentionMode();
			return;
		}
		void this.announceMarginRecordsChanged().catch(lost);
	}

	/**
	 * The bridge the settings page reads the local API through, or null
	 * where there is none: a phone, a tablet. Its choices are the device's,
	 * so they stand in the plugin's settings and in no project's panes.
	 */
	localApiSettings(): LocalApiSettingsBridge | null {
		const api = this.localApi;
		if (api === null) return null;
		return {
			preferences: () => this.localApiPreferences(),
			update: (patch) => {
				this.saveLocalApiPreferences({ ...this.localApiPreferences(), ...patch });
				// How far a caller may go and whether the command line is
				// answered are read at each call. Only the listener is told.
				if ('http' in patch) return this.applyLocalApiChoices();
				if ('port' in patch && this.localApiPreferences().http) return this.applyLocalApiPortSoon();
				return Promise.resolve();
			},
			status: () => api.server.status(),
			token: () => this.localApiToken(),
			renewToken: async () => {
				if (!(await confirmLocalApiToken(this.app, this.globalT))) return 'declined';
				// Checked against at each call, so the new one holds at once
				// and the listener need not be started again.
				return this.renewLocalApiToken() ? 'renewed' : 'failed';
			},
			retry: () => this.applyLocalApiChoices(),
			obsidianCommandLine: () => this.desktopParts()?.commandLine() ?? null,
			openObsidianCommandLine: () => {
				openSettingsTab(this.app, GENERAL_SETTINGS_TAB);
			},
		};
	}

	/** The plugin's settings opened on the local API's section. */
	openLocalApiSettings(): void {
		this.settingTab?.revealSection('localApi');
		openSettingsTab(this.app, this.manifest.id);
	}

	/**
	 * Moves the listener to the port now chosen once the typing of it has
	 * rested. Settles when the listener stands there, for everyone who asked
	 * while it was being typed, and never rejects.
	 */
	private applyLocalApiPortSoon(): Promise<void> {
		const win = this.app.workspace.containerEl.win;
		if (this.localApiPortTimer !== null) win.clearTimeout(this.localApiPortTimer);
		return new Promise((resolve) => {
			this.localApiPortWaiters.push(resolve);
			this.localApiPortTimer = win.setTimeout(() => {
				this.localApiPortTimer = null;
				const waiters = this.localApiPortWaiters.splice(0);
				const done = (): void => {
					for (const waiter of waiters) waiter();
				};
				void this.applyLocalApiChoices().then(done, done);
			}, LOCAL_API_PORT_REST_MS);
		});
	}

	/**
	 * Answers Obsidian's own command line under the plugin's name. The
	 * command is always there on the desktop, so that somebody who runs it
	 * with the bridge switched off is told which setting switches it on
	 * rather than that there is no such command.
	 */
	private registerLocalApiCommand(api: LocalApi): void {
		const flags: CliFlags = {
			op: { value: CLI_FLAG_VALUES.op, description: this.globalT('localApi.cli.flag.op') },
			params: { value: CLI_FLAG_VALUES.params, description: this.globalT('localApi.cli.flag.params') },
			body: { value: CLI_FLAG_VALUES.body, description: this.globalT('localApi.cli.flag.body') },
			ifMatch: { value: CLI_FLAG_VALUES.ifMatch, description: this.globalT('localApi.cli.flag.ifMatch') },
			pretty: { description: this.globalT('localApi.cli.flag.pretty') },
		};
		try {
			this.registerCliHandler(CLI_COMMAND, this.globalT('localApi.cli.description'), flags, (given) => api.cli(given));
		} catch (error) {
			// Obsidian refuses a command name that is taken. The listener is
			// not held back by it.
			console.error('Snowflake: the command line bridge could not be registered', error);
		}
	}

	/** The local API's choices as the device keeps them, read once and kept until they change. */
	private localApiPreferences(): LocalApiPreferences {
		this.localApiChoices ??= sanitizeLocalApiPreferences(this.app.loadLocalStorage(LOCAL_API_KEY) as unknown);
		return this.localApiChoices;
	}

	private saveLocalApiPreferences(next: LocalApiPreferences): void {
		const kept = sanitizeLocalApiPreferences(next);
		this.localApiChoices = kept;
		this.app.saveLocalStorage(LOCAL_API_KEY, kept);
	}

	/**
	 * The access token, or null where there is none or Obsidian's store for
	 * secrets cannot be read. It is asked of the store each time and never
	 * kept here. The store is the author's keychain: a token they take out
	 * of it there, or put another in place of, must be worth nothing from
	 * that moment, and one kept here went on letting its holder in until
	 * Obsidian was next started. Asking costs nothing: the store holds its
	 * secrets in memory, and writes down that one was read once in five
	 * minutes at most.
	 */
	private localApiToken(): string | null {
		let found: string | null = null;
		try {
			found = this.app.secretStorage.getSecret(LOCAL_API_SECRET);
		} catch {
			found = null;
		}
		return found === null || found === '' ? null : found;
	}

	/**
	 * Makes a new access token and keeps it in Obsidian's store for secrets.
	 * False where the store would not take it. The token before it is worth
	 * nothing from this moment on.
	 */
	private renewLocalApiToken(): boolean {
		try {
			this.app.secretStorage.setSecret(LOCAL_API_SECRET, mintToken());
		} catch {
			return false;
		}
		return true;
	}

	/**
	 * Has the listener follow the keychain. The store says so whenever a
	 * secret is kept or deleted, the token among them, whoever did it: the
	 * plugin's own settings, or the author in Obsidian's keychain. The
	 * listener then stops where the token is gone, and starts again where
	 * one is made after it had stopped for want of one.
	 *
	 * The store's word for it is the app's own and not in its published
	 * API. Whether a caller is let in never rests on it, since the token is
	 * asked of the store at every call. Only what the status row says does.
	 */
	private followLocalApiToken(api: LocalApi): void {
		this.registerEvent(
			this.app.secretStorage.on('changed', () => {
				void api.server.tokenChanged();
			}),
		);
	}

	/**
	 * Brings the listener in line with the device's choices: answering on
	 * the chosen port where the author has switched it on, and silent where
	 * not. A token is made the first time it is needed. Without one nothing
	 * is opened, since nobody could then be told from anybody.
	 */
	private async applyLocalApiChoices(): Promise<void> {
		const api = this.localApi;
		if (api === null) return;
		const choices = this.localApiPreferences();
		if (!choices.http) {
			await api.server.stop();
			return;
		}
		if (this.localApiToken() === null) this.renewLocalApiToken();
		await api.server.start(choices.port);
	}

	/** The vault as a folder on this computer's disk, or null where it is not one. */
	private vaultDisk(): FileSystemAdapter | null {
		const found = this.app.vault.adapter;
		return found instanceof FileSystemAdapter ? found : null;
	}

	/**
	 * Starts a recording. It is the device's and no project's, and its file
	 * is named by the moment alone. It asks first, with what the settings
	 * say of a recording: a recording shows everything on the screen, and
	 * that is the author's to agree to. The author may say not to be asked
	 * again, and the settings can have them asked once more.
	 */
	async startScreenRecording(): Promise<void> {
		const service = this.recording;
		if (service === null || service.state().phase !== 'idle') return;
		if (this.recordingPreferences().confirm) {
			const answer = await confirmRecordingStart(this.app, this.globalT);
			if (!answer.confirmed) return;
			if (answer.skip) {
				this.saveRecordingPreferences({ ...this.recordingPreferences(), confirm: false });
				// The settings' own switch for the dialog follows.
				this.settingTab?.refreshRows();
			}
			if (service.state().phase !== 'idle') return;
		}
		await service.start();
	}

	async stopScreenRecording(): Promise<void> {
		await this.recording?.stop();
	}

	/** The ribbon's one press: a recording begins where none runs, and ends where one does. */
	private toggleScreenRecording(): void {
		const service = this.recording;
		if (service === null) return;
		const phase = service.state().phase;
		if (phase === 'stopping') return;
		const work = phase === 'idle' ? this.startScreenRecording() : this.stopScreenRecording();
		void work.catch((error: unknown) => {
			this.showError(error);
		});
	}

	/** The plugin's settings opened on the screen recording's section. */
	openScreenRecordingSettings(): void {
		this.settingTab?.revealSection('recording');
		openSettingsTab(this.app, this.manifest.id);
	}

	/**
	 * What the status bar's mark offers while a recording runs: the stop,
	 * the last recording in its folder, the folder recordings go to, and
	 * the settings.
	 */
	private openScreenRecordingMenu(event: MouseEvent): void {
		const service = this.recording;
		if (service === null) return;
		const state = service.state();
		const menu = new Menu();
		if (state.phase === 'idle') {
			menu.addItem((entry) =>
				entry
					.setTitle(this.globalT('recording.action.start'))
					.setIcon('video')
					.onClick(() => {
						this.toggleScreenRecording();
					}),
			);
		} else {
			menu.addItem((entry) =>
				entry
					.setTitle(this.globalT('recording.action.stop'))
					.setIcon('square')
					.setDisabled(state.phase === 'stopping')
					.onClick(() => {
						this.toggleScreenRecording();
					}),
			);
		}
		menu.addSeparator();
		const last = state.last?.path ?? null;
		menu.addItem((entry) =>
			entry
				.setTitle(this.globalT('recording.action.reveal'))
				.setIcon('file-video')
				.setDisabled(last === null)
				.onClick(() => {
					if (last !== null) this.desktopParts()?.reveal(last);
				}),
		);
		const standing = service.storage();
		menu.addItem((entry) =>
			entry
				.setTitle(this.globalT('recording.folder.open'))
				.setIcon('folder-open')
				.setDisabled(standing.mode === 'none' || (standing.mode === 'vault' && standing.refused))
				.onClick(() => {
					this.openRecordingFolder();
				}),
		);
		menu.addSeparator();
		menu.addItem((entry) =>
			entry
				.setTitle(this.globalT('commands.openScreenRecording'))
				.setIcon('settings')
				.onClick(() => {
					this.openScreenRecordingSettings();
				}),
		);
		menu.showAtMouseEvent(event);
	}

	/**
	 * Opens the folder recordings go to in the system's file manager. The
	 * service finds it by the rule a recording goes by, so the vault's folder
	 * is made first where it is not there yet: nothing has been recorded
	 * into it, and a folder that is not there cannot be shown.
	 */
	private openRecordingFolder(): void {
		const service = this.recording;
		if (service === null) return;
		void service.folder().then(
			(folder) => {
				if (folder !== null) this.desktopParts()?.openFolder(folder);
			},
			(error: unknown) => {
				this.showError(error);
			},
		);
	}

	/**
	 * The bridge the settings page reads the screen recording through, or
	 * null where nothing records: a phone, a tablet. The recording and its
	 * choices are the device's, so they stand in the plugin's settings and
	 * in no project's panes.
	 */
	recordingSettings(): RecordingSettingsBridge | null {
		const service = this.recording;
		const system = desktopSystem();
		if (service === null || system === null) return null;
		const update = (patch: Partial<RecordingPreferences>): void => {
			// The recorder that runs was started with the choices as they stood.
			// Whether to ask before the next recording is none of those.
			const asking = Object.keys(patch).every((key) => key === 'confirm');
			if (service.state().phase !== 'idle' && !asking) return;
			this.saveRecordingPreferences({ ...this.recordingPreferences(), ...patch });
		};
		return {
			system: () => system,
			state: () => service.state(),
			preferences: () => this.recordingPreferences(),
			update,
			storage: () => service.storage(),
			defaultVaultFolder: () => projectRecordingRoot(this.settings.projectRoot),
			figures: () => service.figures(),
			chooseFolder: async () => {
				const shell = this.desktopParts();
				if (shell === null) return;
				const standing = service.storage();
				const picked = await shell.pickFolder(standing.mode === 'none' ? null : standing.path);
				if (picked === null) return;
				// A folder picked inside the vault is the vault's to keep: the
				// choice follows it there, so the page never says outside for
				// a folder that is not.
				const found = recordingPlace(picked, this.vaultDisk()?.getBasePath() ?? null, system);
				if (found.kind === 'vault' && found.vaultPath.length > 0) {
					update({ location: 'vault', vaultFolder: found.vaultPath });
				} else update({ location: 'outside', folder: picked });
			},
			openFolder: () => {
				this.openRecordingFolder();
			},
			screenAccess: () => this.desktopParts()?.screenAccess() ?? 'unknown',
			openScreenPrivacy: () => {
				this.desktopParts()?.openScreenPrivacy();
			},
			windowFilming: () => service.windowFilmingKnown(),
			learnWindowFilming: () => service.filmsWindows(),
			testObs: (onOpening) => service.testObs(onOpening),
			mountSecret: (host, changed) => {
				// Obsidian's own field: the author picks or makes a secret there,
				// and the choices keep its name, never the password.
				new SecretComponent(this.app, host)
					.setValue(this.recordingPreferences().obsSecret)
					.onChange((name) => {
						update({ obsSecret: name });
						changed();
					});
			},
			openObsDownload: () => {
				this.app.workspace.containerEl.win.open(OBS_DOWNLOAD_PAGE);
			},
		};
	}

	async openStickyNotesView(): Promise<void> {
		await this.openSideView(STICKY_NOTES_VIEW_TYPE);
	}

	/** The margin card sidebar, opened or brought forward; on mobile, the drawer. */
	async openMarginCards(): Promise<void> {
		await this.openSideView(MARGIN_CARDS_VIEW_TYPE);
	}

	/** The contents sidebar, opened or brought forward; on mobile, the drawer. */
	async openContents(): Promise<void> {
		await this.openSideView(CONTENTS_VIEW_TYPE);
	}

	/** The one bridge every session panel renders through. */
	/**
	 * The one bridge every session panel renders through, over whichever
	 * project the panel belongs to. A dashboard pane names its own, so a pane
	 * reads its project's day and speaks its project's language whatever else
	 * is open; the sidebar names none and follows the writing.
	 */
	/**
	 * The bridge the prose panel reads through, shaped like the sessions
	 * bridge below and resolving its project the same way.
	 */
	revisionTable(context: SessionPanelContext = {}): RevisionPanelBridge {
		const projectLocale = context.locale ?? null;
		const t = (
			key: string,
			vars?: Record<string, string | number>,
		): string => this.translateForProject(projectLocale, key, vars);
		const panelProject = (): string | null =>
			context.projectPath ?? this.settings.recentProjectPath;
		return {
			t,
			rows: async () => {
				const project = await this.resolveProject(panelProject());
				if (project === null) return null;
				return this.readRevisionRows(project);
			},
			open: (occurrence) =>
				this.openManuscriptMention(panelProject(), occurrence),
			openUnresolved: (path, revisionId) =>
				this.openManuscriptRevisionCard(panelProject(), path, revisionId),
			discard: (id) => this.discardRevision(panelProject(), id),
		};
	}

	/**
	 * The bridge the foreshadowing table reads through, shaped like the
	 * revision one: rows freshly anchored against the chapters that carry
	 * occurrences, and every dialog opened from here rather than in the panel.
	 */
	foreshadowingTable(context: SessionPanelContext = {}): ForeshadowingPanelBridge {
		const projectLocale = context.locale ?? null;
		const t = (
			key: string,
			vars?: Record<string, string | number>,
		): string => this.translateForProject(projectLocale, key, vars);
		const panelProject = (): string | null =>
			context.projectPath ?? this.settings.recentProjectPath;
		return {
			t,
			read: async () => {
				const project = await this.resolveProject(panelProject());
				if (project === null) return null;
				return this.readForeshadowingTable(project);
			},
			open: (occurrence) =>
				this.openManuscriptMention(panelProject(), occurrence),
			openUnresolved: (path, occurrenceId) =>
				this.openManuscriptOccurrenceCard(panelProject(), path, occurrenceId),
			showsProgressStatus: () => this.showsTableProgressStatus(),
			showsActionsColumn: () => this.showsTableActionsColumn(),
			add: () => this.openCreateForeshadowingModal(panelProject()),
			editItem: (id) => this.openForeshadowingEditor(panelProject(), id),
			editOccurrence: async (id, occurrenceId) => {
				const project = await this.resolveProject(panelProject());
				if (project === null) return;
				const item = (await this.projects.foreshadowing.list(project)).find(
					(candidate) => candidate.id === id,
				);
				const occurrence = item?.occurrences.find(
					(candidate) => candidate.id === occurrenceId,
				);
				if (item === undefined || occurrence === undefined) return;
				const segments = await this.projects.manuscript.listSegments(project);
				const title =
					segments.find((segment) => segment.path === occurrence.path)?.title ??
					fileStem(occurrence.path);
				const body = await this.readManuscriptSegment(occurrence.path).then(
					(read) => read.body,
					() => null,
				);
				await promptForForeshadowingOccurrence(
					this.app,
					t,
					{
						title,
						text: occurrence.originalText,
						unresolved: occurrenceUnresolved(body, occurrence),
						reveal: () => {
							this.revealForeshadowingOccurrence(project.projectFile, occurrence);
						},
					},
					{ role: occurrence.role, note: occurrence.note },
					async (patch) => {
						const took = await this.updateForeshadowingOccurrence(
							project.projectFile,
							id,
							occurrenceId,
							patch,
						);
						if (!took) throw new Error(t('manuscript.foreshadowing.refused'));
					},
				);
			},
			deleteItem: async (id) => {
				const project = await this.resolveProject(panelProject());
				if (project === null) return false;
				const item = (await this.projects.foreshadowing.list(project)).find(
					(candidate) => candidate.id === id,
				);
				// Gone already is what was asked; declining is not a refusal.
				if (item === undefined) return true;
				const confirmed = await confirmForeshadowingDeletion(
					this.app,
					t,
					item.name,
					item.occurrences.length,
				);
				if (!confirmed) return true;
				return this.deleteForeshadowing(project.projectFile, id);
			},
			deleteOccurrence: (id, occurrenceId) =>
				this.deleteForeshadowingOccurrence(panelProject(), id, occurrenceId),
		};
	}

	stickyNotes(context: SessionPanelContext = {}): StickyNoteBridge {
		const projectLocale = context.locale ?? null;
		const t = (
			key: string,
			vars?: Record<string, string | number>,
		): string => this.translateForProject(projectLocale, key, vars);
		const panelProject = (): string | null =>
			context.projectPath ?? this.settings.recentProjectPath;
		return {
			t,
			hub: this.stickyNoteHub,
			read: async () => {
				const project = await this.resolveProject(panelProject());
				if (project === null) return null;
				return {
					projectPath: project.projectFile,
					locale: project.locale,
					readOnly: project.readOnly,
					notes: await this.projects.stickyNotes.list(project),
				};
			},
			readNote: (path) => this.projects.stickyNotes.read(path),
			stamp: (path) => this.projects.stickyNotes.stamp(path),
			editorPreferences: () => ({
				autoPairBrackets: this.settings.manuscriptAutoPairBrackets,
				autoPairMarkdown: this.settings.manuscriptAutoPairMarkdown,
			}),
			writingChanged: (now) => {
				this.scheduleWritingCountRefresh(now === true ? 0 : undefined);
			},
			create: (color) => this.createStickyNote(panelProject(), color),
			writeBody: (path, body, expectedRevision) =>
				this.writeStickyNoteBody(path, body, expectedRevision),
			setColor: (note, color) =>
				this.mutateStickyNote(panelProject(), async () => {
					await this.projects.stickyNotes.setColor(note.path, color);
				}),
			// The editor lets go before the flag is written, so the archive
			// can never land on top of a save that was still on its way.
			archive: (note) =>
				this.mutateStickyNote(panelProject(), async () => {
					await this.stickyNoteHub.claims.evict(note.id);
					await this.projects.stickyNotes.setArchived(note.path, true);
					this.closeStickyFloats(note.id);
				}),
			restore: (note) =>
				this.mutateStickyNote(panelProject(), async () => {
					await this.projects.stickyNotes.setArchived(note.path, false);
				}),
			deleteNote: async (note) => {
				const project = await this.writableProject(panelProject());
				if (project === null) return false;
				const current = await this.projects.stickyNotes.read(note.path);
				// Gone already is what was asked; declining is not a refusal.
				if (current === null) return true;
				const confirmed = await confirmStickyNoteDeletion(
					this.app,
					t,
					stickyNotePreview(current.body),
				);
				if (!confirmed) return true;
				return this.mutateStickyNote(panelProject(), async () => {
					await this.stickyNoteHub.claims.evict(note.id);
					await this.projects.stickyNotes.trash(note.path);
					this.closeStickyFloats(note.id);
					this.stickyNoteHub.forget(note.id);
				});
			},
			deleteArchived: async (notes) => {
				const project = await this.writableProject(panelProject());
				if (project === null) return false;
				// Only what is still set aside goes: a note restored or gone
				// since the board read is left where it stands.
				const standing: StickyNoteKey[] = [];
				for (const note of notes) {
					const current = await this.projects.stickyNotes.read(note.path);
					if (current?.archived === true) standing.push(note);
				}
				if (standing.length === 0) return true;
				const confirmed = await confirmStickyNoteEmptying(this.app, t, standing.length);
				if (!confirmed) return true;
				return this.mutateStickyNote(panelProject(), async () => {
					for (const note of standing) {
						await this.stickyNoteHub.claims.evict(note.id);
						await this.projects.stickyNotes.trash(note.path);
						this.closeStickyFloats(note.id);
						this.stickyNoteHub.forget(note.id);
					}
				});
			},
			openNote: (path) => this.openManagedFile(path),
			float: (id, win, options) => this.floatStickyNote(id, win, options),
			isFloating: (id, win) => this.isStickyNoteFloating(id, win),
			unfloat: (id, win) => {
				this.stickyLayers.get(win.document)?.close(id);
			},
		};
	}

	/**
	 * The revision table's rows, freshly anchored against the chapters that
	 * carry revisions. The table and the task board's derived cards read
	 * through this one, so the two never count differently.
	 */
	private async readRevisionRows(project: ProjectSnapshot): Promise<RevisionRow[]> {
		const revisions = await this.projects.revisions.list(project);
		if (revisions.length === 0) return [];
		const segments = await this.projects.manuscript.listSegments(
			project,
		);
		// Filled in manuscript order and read back in it: the map's own
		// key order is what the rows are sorted by.
		const notes = new Map<string, RevisionNoteReading>();
		for (const segment of segments) {
			notes.set(segment.path, { title: segment.title, body: null });
		}
		// Only chapters that carry revisions are read, one read each and
		// all at once: standing is derived against the body, never
		// trusted stored. A chapter that cannot be read leaves its body
		// null, and every revision on it shows as a conflict.
		const paths = [...new Set(revisions.map((revision) => revision.path))];
		for (const [path, body] of await this.readSegmentBodies(paths)) {
			if (body === null) continue;
			const kept = notes.get(path);
			if (kept === undefined) {
				notes.set(path, { title: fileStem(path), body });
			} else {
				kept.body = body;
			}
		}
		return revisionTableRows(revisions, notes);
	}

	/**
	 * The foreshadowing table's reading: every thread, its occurrences
	 * anchored against the chapters that carry them. Read by the table and
	 * by the task board's derived cards alike.
	 */
	private async readForeshadowingTable(
		project: ProjectSnapshot,
	): Promise<ForeshadowingReading> {
		const items = await this.projects.foreshadowing.list(project);
		if (items.length === 0) return { items: [], readOnly: project.readOnly };
		const [segments, roster] = await Promise.all([
			this.projects.manuscript.listSegments(project),
			this.foreshadowingEntityRoster(project.projectFile),
		]);
		const notes = new Map<string, ForeshadowingNoteReading>();
		for (const segment of segments) {
			notes.set(segment.path, { title: segment.title, body: null });
		}
		// Only chapters carrying occurrences are read, one read each and
		// all at once; a chapter that cannot be read leaves its body
		// null, and every occurrence on it reads as unresolved.
		// A chapter the manuscript no longer lists is not read: nothing
		// can show its passage, so its rows wait to be relinked, as the
		// stream and the sweep say too.
		const paths = [
			...new Set(
				items.flatMap((item) =>
					item.occurrences.map((occurrence) => occurrence.path),
				),
			),
		].filter((path) => notes.has(path));
		for (const [path, body] of await this.readSegmentBodies(paths)) {
			const kept = notes.get(path);
			if (body !== null && kept !== undefined) kept.body = body;
		}
		return {
			items: foreshadowingTableItems(items, notes, roster),
			readOnly: project.readOnly,
		};
	}

	/**
	 * What the derived cards are computed from, each number the source
	 * tab's own. Read through the same caches the tabs read through -- never
	 * through the tracking pane's whole reading, which runs the prose
	 * statistics -- and each on its own footing: a source that cannot be
	 * read costs its own cards and nothing else, so the author's tasks stay
	 * in hand while a cache is having a bad day.
	 */
	private async deriveTaskSources(
		project: ProjectSnapshot,
	): Promise<{ sources: DerivedTaskSources; failed: boolean }> {
		const goal = this.dailyWordGoal();
		const today = this.sessions.today();
		const weekFrom = startOfWeek(today, this.settings.sessionWeekStart);
		const monthFrom = startOfMonth(today);
		const settled = await Promise.allSettled([
			goal > 0
				? this.sessions.totalsBetween(
						project,
						weekFrom < monthFrom ? weekFrom : monthFrom,
						today,
					)
				: Promise.resolve([]),
			this.manuscriptMentionAggregate(project.projectFile),
			this.sensitiveMentionAggregate(project.projectFile),
			this.readForeshadowingTable(project),
			this.readRevisionRows(project),
			this.projects.stickyNotes.list(project),
		]);
		let failed = false;
		const settle = <T>(outcome: PromiseSettledResult<T>, fallback: T): T => {
			if (outcome.status === 'fulfilled') return outcome.value;
			failed = true;
			console.error('Snowflake: a task board source could not be read', outcome.reason);
			return fallback;
		};
		const [history, mentions, sensitive, threads, revisions, stickies] = settled;
		const days = settle(history, []);
		const items = settle(threads, { items: [], readOnly: true }).items;
		const rows = settle(revisions, []);
		return {
			sources: {
				// A history that would not read leaves the goal cards out, as a
				// failed source leaves its issue cards out: the goal is the
				// author's setting, not a reading, and a period reached would
				// otherwise show as untouched until a read landed.
				dailyGoal: history.status === 'fulfilled' ? goal : 0,
				goalNet: {
					day: goalNetSince(days, today),
					week: goalNetSince(days, weekFrom),
					month: goalNetSince(days, monthFrom),
				},
				daysInMonth: daysInMonth(today),
				unresolvedMentions: settle(mentions, null)?.unresolved.length ?? 0,
				sensitiveWords: (settle(sensitive, null) ?? []).filter((term) => term.total > 0)
					.length,
				openForeshadowings: items.filter((item) => item.status === 'active').length,
				unresolvedForeshadowings: items
					.flatMap((item) => item.occurrences)
					.filter((occurrence) => occurrence.standing === 'unresolved').length,
				pendingRevisions: rows.length,
				unresolvedRevisions: rows.filter((row) => row.status === 'conflict').length,
				stickyNotes: partitionStickyNotes(settle(stickies, [])).active.length,
			},
			failed,
		};
	}

	/**
	 * The bridge the timeline workspace reads and writes its project's
	 * timelines through: the document as the file holds it, a bell rung when
	 * that file moves, and one mutation per thing the workspace can do to it.
	 * Every write goes through the gate, and only a write that landed is
	 * announced; the names the workspace shows are its own model's.
	 */
	timeline(context: SessionPanelContext = {}): TimelineBridge {
		const projectLocale = context.locale ?? null;
		const t = (
			key: string,
			vars?: Record<string, string | number>,
		): string => this.translateForProject(projectLocale, key, vars);
		const panelProject = (): string | null =>
			context.projectPath ?? this.settings.recentProjectPath;
		const timelines = this.projects.timeline;
		const { write, create, remove } = this.documentGates(this.timelineBell, panelProject);
		return {
			t,
			read: async () => {
				// resolveProject rather than the writable gate: a read-only
				// project's timelines are still there to look at.
				const project = await this.resolveProject(panelProject());
				if (project === null) return null;
				return {
					projectPath: project.projectFile,
					locale: project.locale,
					held: await timelines.read(project),
				};
			},
			subscribe: (listener) => this.timelineBell.subscribe(listener),
			createTimeline: (name, binding) =>
				create((project) => timelines.createTimeline(project, { name, binding })),
			renameTimeline: (id, name) => write((project) => timelines.renameTimeline(project, id, name)),
			bindTimeline: (id, binding) => write((project) => timelines.bindTimeline(project, id, binding)),
			deleteTimeline: (id) => remove((project) => timelines.deleteTimeline(project, id)),
			pinTimeline: (id) => write((project) => timelines.pinTimeline(project, id)),
			createView: (name, timelineIds) =>
				create((project) => timelines.createView(project, { name, timelines: timelineIds })),
			renameView: (id, name) => write((project) => timelines.renameView(project, id, name)),
			deleteView: (id) => remove((project) => timelines.deleteView(project, id)),
			setLastView: (id) => write((project) => timelines.setLastView(project, id)),
			setViewTimelines: (viewId, timelineIds) =>
				write((project) => timelines.setViewTimelines(project, viewId, timelineIds)),
			moveTimelineInView: (viewId, timelineId, beforeTimelineId) =>
				write((project) =>
					timelines.moveTimelineInView(project, viewId, timelineId, beforeTimelineId)),
			setTimeOrder: (viewId, timeIds) =>
				write((project) => timelines.setTimeOrder(project, viewId, timeIds)),
			setViewPresentation: (viewId, presentation) =>
				write((project) => timelines.setViewPresentation(project, viewId, presentation)),
			setViewCardStyle: (viewId, cardStyle) =>
				write((project) => timelines.setViewCardStyle(project, viewId, cardStyle)),
			setViewSubDescriptions: (viewId, shown) =>
				write((project) => timelines.setViewSubDescriptions(project, viewId, shown)),
			setViewTimesReversed: (viewId, reversed) =>
				write((project) => timelines.setViewTimesReversed(project, viewId, reversed)),
			addTime: (timelineId, timeId) =>
				write((project) => timelines.addTime(project, timelineId, timeId)),
			removeTime: (timelineId, timeId) =>
				write((project) => timelines.removeTime(project, timelineId, timeId)),
			addRow: (timelineId, timeId, text, beforeRowId, scenes) =>
				create((project) =>
					timelines.addRow(project, timelineId, timeId, text, beforeRowId, scenes)),
			editRow: (timelineId, rowId, text) =>
				write((project) => timelines.editRow(project, timelineId, rowId, text)),
			moveRow: (timelineId, rowId, toTimeId, beforeRowId) =>
				write((project) => timelines.moveRow(project, timelineId, rowId, toTimeId, beforeRowId)),
			deleteRow: (timelineId, rowId) =>
				write((project) => timelines.deleteRow(project, timelineId, rowId)),
			placeScene: (timelineId, sceneId, rowId, beforeSceneId) =>
				write((project) =>
					timelines.placeScene(project, timelineId, sceneId, rowId, beforeSceneId)),
			removeScene: (timelineId, sceneId) =>
				write((project) => timelines.removeScene(project, timelineId, sceneId)),
			pruneMissing: (known) => write((project) => timelines.pruneMissing(project, known)),
			exportCanvas: (viewId) =>
				this.runCanvasExport(panelProject(), (project, words) =>
					this.projects.canvasExporter.planTimeline(project, viewId, words)),
		};
	}

	/**
	 * The bridge the relationship graph workspace reads its project's graph
	 * file through and writes the entity view's state to, shaped as the
	 * timeline's is: the document as the file holds it, a bell rung when that
	 * file moves, and one write for the view's state. The write goes through
	 * the gate, so a read-only project's graph is looked at and never written.
	 */
	relationshipGraph(context: SessionPanelContext = {}): RelationshipGraphBridge {
		const projectLocale = context.locale ?? null;
		const t = (
			key: string,
			vars?: Record<string, string | number>,
		): string => this.translateForProject(projectLocale, key, vars);
		const panelProject = (): string | null =>
			context.projectPath ?? this.settings.recentProjectPath;
		const graphs = this.projects.relationshipGraph;
		const keeper = this.sceneManuscriptGraph;
		const { write } = this.documentGates(this.relationshipGraphBell, panelProject);
		const asSceneManuscriptProject = (project: ProjectSnapshot): SceneManuscriptProject => ({
			projectFile: project.projectFile,
			rootPath: project.rootPath,
			locale: project.locale,
			readOnly: project.readOnly,
		});
		return {
			t,
			read: async () => {
				// resolveProject rather than the writable gate: a read-only
				// project's graph is still there to look at.
				const project = await this.resolveProject(panelProject());
				if (project === null) return null;
				// Within the project's folder, as every other member link is read:
				// a bare name that another project also uses is this project's.
				const resolveTarget = (link: string, sourcePath: string): string | null =>
					this.projects.repository.resolveLinkWithin(link, sourcePath, project.rootPath)?.path ?? null;
				return {
					projectPath: project.projectFile,
					rootPath: project.rootPath,
					locale: project.locale,
					held: await graphs.read(project),
					members: graphMembersOf(project),
					times: graphTimesOf(project, resolveTarget),
					kinds: project.worldbuildingKinds,
					resolveTarget,
					readOnly: project.readOnly,
				};
			},
			subscribe: (listener) => {
				const stopBell = this.relationshipGraphBell.subscribe(listener);
				const stopKeeper = keeper.subscribe(listener);
				return () => {
					stopBell();
					stopKeeper();
				};
			},
			updateEntities: (patch) => write((project) => graphs.updateEntities(project, patch)),
			sceneManuscript: () => {
				const path = panelProject();
				return { available: keeper.available(), open: path !== null && keeper.isOpen(path) };
			},
			openSceneManuscriptGraph: async () => {
				const project = await this.resolveProject(panelProject());
				if (project === null) return 'absent';
				return keeper.open(asSceneManuscriptProject(project));
			},
			resetSceneManuscriptGraph: async () => {
				const project = await this.resolveProject(panelProject());
				if (project === null) return 'absent';
				return keeper.reset(asSceneManuscriptProject(project));
			},
		};
	}

	/**
	 * The bridge the beat sheet workspace reads and writes its project's sheets
	 * through, shaped as the timeline's is: the document as the file holds it,
	 * a bell rung when that file moves, and one mutation per thing the
	 * workspace can do to it. Every write goes through the gate, and only a
	 * write that landed is announced.
	 */
	beatSheet(context: SessionPanelContext = {}): BeatSheetBridge {
		const panelProject = (): string | null =>
			context.projectPath ?? this.settings.recentProjectPath;
		const sheets = this.projects.beatSheet;
		const { write, create, remove } = this.documentGates(this.beatSheetBell, panelProject);
		return {
			read: async () => {
				// resolveProject rather than the writable gate: a read-only
				// project's sheets are still there to look at.
				const project = await this.resolveProject(panelProject());
				if (project === null) return null;
				return {
					projectPath: project.projectFile,
					locale: project.locale,
					held: await sheets.read(project),
				};
			},
			subscribe: (listener) => this.beatSheetBell.subscribe(listener),
			// A preset is written in the project's own language, whatever the
			// interface speaks: its words become the author's, among the rest of
			// the project's. One of the project's templates is read by the
			// service from the file as it stands when the write runs.
			createSheet: (name, template) =>
				create((project) => sheets.createSheet(project, {
					name,
					source: template.kind === 'built-in'
						? { structure: builtInBeatSheetTemplate(project.locale, template.id).structure }
						: { templateId: template.id },
				})),
			renameSheet: (id, name) => write((project) => sheets.renameSheet(project, id, name)),
			deleteSheet: (id) => remove((project) => sheets.deleteSheet(project, id)),
			setLastSheet: (id) => write((project) => sheets.setLastSheet(project, id)),
			setPresentation: (sheetId, presentation) =>
				write((project) => sheets.setPresentation(project, sheetId, presentation)),
			setSubDescriptions: (sheetId, shown) =>
				write((project) => sheets.setSubDescriptions(project, sheetId, shown)),
			setReversed: (sheetId, reversed) => write((project) => sheets.setReversed(project, sheetId, reversed)),
			addAct: (sheetId, label, beforeActId) =>
				create((project) => sheets.addAct(project, sheetId, label, beforeActId)),
			relabelAct: (sheetId, actId, label) =>
				write((project) => sheets.relabelAct(project, sheetId, actId, label)),
			moveAct: (sheetId, actId, beforeActId) =>
				write((project) => sheets.moveAct(project, sheetId, actId, beforeActId)),
			deleteAct: (sheetId, actId) => write((project) => sheets.deleteAct(project, sheetId, actId)),
			addBeat: (sheetId, actId, draft, beforeBeatId) =>
				create((project) => sheets.addBeat(project, sheetId, actId, draft, beforeBeatId)),
			editBeat: (sheetId, beatId, change) =>
				write((project) => sheets.editBeat(project, sheetId, beatId, change)),
			moveBeat: (sheetId, beatId, toActId, beforeBeatId) =>
				write((project) => sheets.moveBeat(project, sheetId, beatId, toActId, beforeBeatId)),
			deleteBeat: (sheetId, beatId) => write((project) => sheets.deleteBeat(project, sheetId, beatId)),
			addRow: (sheetId, beatId, text, beforeRowId, scenes) =>
				create((project) => sheets.addRow(project, sheetId, beatId, text, beforeRowId, scenes)),
			editRow: (sheetId, rowId, text) => write((project) => sheets.editRow(project, sheetId, rowId, text)),
			moveRow: (sheetId, rowId, toBeatId, beforeRowId) =>
				write((project) => sheets.moveRow(project, sheetId, rowId, toBeatId, beforeRowId)),
			deleteRow: (sheetId, rowId) => write((project) => sheets.deleteRow(project, sheetId, rowId)),
			placeScene: (sheetId, sceneId, rowId, beforeSceneId) =>
				write((project) => sheets.placeScene(project, sheetId, sceneId, rowId, beforeSceneId)),
			removeScene: (sheetId, sceneId) => write((project) => sheets.removeScene(project, sheetId, sceneId)),
			saveTemplate: (sheetId, draft) => write((project) => sheets.saveTemplate(project, sheetId, draft)),
			deleteTemplate: (templateId) => remove((project) => sheets.deleteTemplate(project, templateId)),
			exportCanvas: (sheetId) =>
				this.runCanvasExport(panelProject(), (project, words) =>
					this.projects.canvasExporter.planBeatSheet(project, sheetId, words)),
		};
	}

	/**
	 * The bridge the freeform workspace reads and writes its project's views
	 * through, shaped as the beat sheet's is: the views as their files hold
	 * them, a bell rung when one of those files moves, and the changes the
	 * workspace can make. A change to what stands on a view is a list of
	 * steps and lands as one write whatever it holds, and only a write that
	 * landed is announced. The records and files a view places are read here
	 * too, each family on its own footing.
	 */
	freeform(context: FreeformContext = {}): FreeformBridge {
		const panelProject = (): string | null =>
			context.projectPath ?? this.settings.recentProjectPath;
		const views = this.projects.freeform;
		const { write, create, remove } = this.documentGates(this.freeformBell, panelProject);
		return {
			read: async () => {
				// resolveProject rather than the writable gate: a read-only
				// project's views are still there to look at.
				const project = await this.resolveProject(panelProject());
				if (project === null) return null;
				return {
					projectPath: project.projectFile,
					locale: project.locale,
					held: await views.read(project),
					limits: views.limits(),
				};
			},
			subscribe: (listener) => this.freeformBell.subscribe(listener),
			readResources: async (wanted) => {
				const project = await this.resolveProject(panelProject());
				if (project === null) return null;
				return this.readFreeformResources(project, wanted);
			},
			// The two families that ring for themselves. A thread and a
			// revision are announced through the dashboards' refresh, which
			// reaches the workspace as its view's own, and a file as any
			// change to the project does.
			subscribeResources: (listener) => {
				const fromTasks = this.taskBell.subscribe(listener);
				const fromHub = this.stickyNoteHub.subscribe(listener);
				return () => {
					fromTasks();
					fromHub();
				};
			},
			listFiles: async () => {
				const project = await this.resolveProject(panelProject());
				if (project === null) return [];
				// The tool folder holds the plugin's own files, which are nothing to place; it is the head of every tool chain.
				const root = `${project.rootPath}/`;
				const tools = `${root}${PROJECT_PATH_LAYOUTS[project.locale].directories.freeform.split('/')[0] ?? ''}/`;
				return this.projects.repository
					.listFilesBelow(project.rootPath)
					.filter((file) => !file.path.startsWith(tools))
					.map((file) => file.path.slice(root.length))
					.sort((left, right) => left.localeCompare(right))
					.map((relativePath) => ({ path: relativePath, name: freeformFileName(relativePath) }));
			},
			mintId: (kind) => views.mint(kind),
			today: () => this.sessions.today(),
			dateFormat: () => this.settings.sessionDateFormat,
			createView: (name) => create((project) => views.createView(project, { name })),
			renameView: (id, name) => write((project) => views.renameView(project, id, name)),
			deleteView: (id) => remove((project) => views.deleteView(project, id)),
			leaveView: (id, left) => write((project) => views.leaveView(project, id, left)),
			transact: (viewId, steps, viewport) =>
				this.mutateDocument<FreeformTransacted>(
					this.freeformBell,
					panelProject(),
					async (project) => {
						const done = await views.transact(project, viewId, steps, viewport ?? null);
						// What takes a change back is there exactly when the file moved.
						return { result: done, changed: done.came === 'written' && done.inverse.length > 0 };
					},
					{ came: 'refused', inverse: [] },
				),
			exportCanvas: (viewId) =>
				this.runCanvasExport(panelProject(), (project, words) =>
					this.projects.canvasExporter.planFreeform(project, viewId, words)),
		};
	}

	/**
	 * What a view places that is no entity, read for it: the tasks, the
	 * threads and the revisions anchored as their own tables anchor them, the
	 * sticky notes, and the files as the vault has them. Only the families
	 * asked for are read, and one that cannot be read costs its own cards and
	 * nothing else, as a derived card's source does.
	 */
	private async readFreeformResources(
		project: ProjectSnapshot,
		wanted: FreeformResourceRequest,
	): Promise<FreeformResources> {
		const failed = new Set<FreeformRecordType | 'file'>();
		const read = async <T>(
			family: FreeformRecordType,
			work: () => Promise<T>,
		): Promise<T | null> => {
			if (!wanted.types.has(family)) return null;
			try {
				return await work();
			} catch (error) {
				failed.add(family);
				console.error(`Snowflake: a freeform view's ${family} could not be read`, error);
				return null;
			}
		};
		const [tasks, foreshadowing, revisions, stickyNotes] = await Promise.all([
			read('task', () => this.projects.tasks.list(project)),
			read('foreshadowing', async () => (await this.readForeshadowingTable(project)).items),
			read('revision', () => this.readRevisionRows(project)),
			read('sticky-note', () => this.projects.stickyNotes.list(project)),
		]);
		let files: Map<string, FreeformFileReading> | null = null;
		if (wanted.types.has('file')) {
			files = new Map();
			for (const relativePath of wanted.filePaths) {
				const file = this.projects.repository.getFile(`${project.rootPath}/${relativePath}`);
				if (file === null) continue;
				files.set(relativePath, {
					path: file.path,
					relativePath,
					name: freeformFileName(relativePath),
					extension: freeformFileExtension(relativePath),
					kind: freeformFileKind(relativePath),
					stamp: `${String(file.stat.mtime)}:${String(file.stat.size)}`,
				});
			}
		}
		return {
			projectPath: project.projectFile,
			tasks,
			foreshadowing,
			revisions,
			stickyNotes,
			files,
			failed,
		};
	}

	/**
	 * The bridge the task board reads and writes through, shaped like the
	 * sticky notes': every mutation announces to the boards alone, since a
	 * task touches no manuscript text, and every dialog is opened here.
	 */
	taskBoard(context: SessionPanelContext = {}): TaskBoardBridge {
		const projectLocale = context.locale ?? null;
		const t = (
			key: string,
			vars?: Record<string, string | number>,
		): string => this.translateForProject(projectLocale, key, vars);
		const panelProject = (): string | null =>
			context.projectPath ?? this.settings.recentProjectPath;
		return {
			t,
			locale: () => this.localeForProject(projectLocale),
			read: async () => {
				const project = await this.resolveProject(panelProject());
				if (project === null) return null;
				const today = this.sessions.today();
				const weekFrom = startOfWeek(today, this.settings.sessionWeekStart);
				const [tasks, derived, roster] = await Promise.all([
					this.projects.tasks.list(project),
					this.settings.showDerivedTasks
						? this.deriveTaskSources(project)
						: Promise.resolve(null),
					this.foreshadowingEntityRoster(project.projectFile),
				]);
				return {
					projectPath: project.projectFile,
					locale: project.locale,
					readOnly: project.readOnly,
					today,
					week: { from: weekFrom, to: addDays(weekFrom, 6) },
					dateFormat: this.settings.sessionDateFormat,
					tasks,
					derived: derived === null ? [] : deriveTasks(derived.sources),
					derivedFailed: derived !== null && derived.failed,
					roster,
				};
			},
			// Every channel a derived card's source speaks on, plus the board's
			// own: the sessions (a goal edit reaches only the settings
			// listeners, never a dashboard refresh), the sticky hub (a sticky
			// write never reaches one either), and the task bell.
			subscribe: (listener) => {
				const fromService = this.sessions.subscribe((event) => {
					if (event.kind === 'changed' && event.counted !== true) return;
					listener();
				});
				this.sessionSettingsListeners.add(listener);
				const fromHub = this.stickyNoteHub.subscribe(listener);
				const fromBell = this.taskBell.subscribe(listener);
				return () => {
					fromService();
					this.sessionSettingsListeners.delete(listener);
					fromHub();
					fromBell();
				};
			},
			today: () => this.sessions.today(),
			add: (status) => this.openCreateTaskModal(panelProject(), status),
			edit: (id) => this.openTaskEditor(panelProject(), id),
			move: (id, status, beforeId) =>
				this.mutateDocument(this.taskBell, 
					panelProject(),
					async (project) => {
						const wrote = await this.projects.tasks.move(project, id, status, beforeId);
						return { result: wrote !== 'refused', changed: wrote === 'written' };
					},
					false,
				),
			archive: (id) => this.setTaskArchived(panelProject(), id, true),
			restore: (id) => this.setTaskArchived(panelProject(), id, false),
			deleteTask: async (id) => {
				const project = await this.writableProject(panelProject());
				if (project === null) return false;
				const task = (await this.projects.tasks.list(project)).find(
					(candidate) => candidate.id === id,
				);
				// Gone already is what was asked; declining is not a refusal.
				if (task === undefined) return true;
				const confirmed = await confirmTaskDeletion(this.app, t, task.title);
				if (!confirmed) return true;
				return this.removeTasks(panelProject(), [id]);
			},
			emptyArchive: async (ids) => {
				const project = await this.writableProject(panelProject());
				if (project === null) return false;
				// Only what is still set aside goes: a task restored or gone
				// since the board read is left where it stands, and one
				// restored while the confirmation stands open is spared by
				// the write itself, which reads the flag afresh.
				const standing = (await this.projects.tasks.list(project))
					.filter((task) => task.archived && ids.includes(task.id))
					.map((task) => task.id);
				if (standing.length === 0) return true;
				const confirmed = await confirmTaskArchiveEmptying(this.app, t, standing.length);
				if (!confirmed) return true;
				return this.removeTasks(panelProject(), standing, { archivedOnly: true });
			},
		};
	}

	/**
	 * One change to a project document: refused where the project cannot be
	 * written, and announced on the document's bell when the file moved. The
	 * tasks, the timelines and the beat sheets all change through it.
	 */
	private mutateDocument<T>(
		bell: DocumentBell,
		projectPath: string | null,
		work: (project: ProjectSnapshot) => Promise<{ result: T; changed: boolean }>,
		refused: T,
	): Promise<T> {
		// Noted as a write on its way from the fetching of its project on. The
		// board that asked does not wait for the answer, and a quit must: the
		// change is nowhere but here until its file is written.
		return writeUnderWay(
			(async () => {
				const project = await this.writableProject(projectPath);
				if (project === null) return refused;
				const { result, changed } = await work(project);
				if (changed) bell.ring();
				return result;
			})(),
		);
	}

	/**
	 * The three ways a workspace's bridge changes its document, each through
	 * the gate and each saying for itself whether the file moved: a write that
	 * answers written, absent or refused, a making that answers the id made,
	 * and a removal that answers whether the thing is gone.
	 */
	private documentGates(bell: DocumentBell, panelProject: () => string | null): {
		write: <W extends 'written' | 'absent' | 'refused'>(work: (project: ProjectSnapshot) => Promise<W>) => Promise<W | 'refused'>;
		create: (work: (project: ProjectSnapshot) => Promise<string | null>) => Promise<string | null>;
		remove: (work: (project: ProjectSnapshot) => Promise<'deleted' | 'absent' | 'refused'>) => Promise<boolean>;
	} {
		return {
			write: <W extends 'written' | 'absent' | 'refused'>(work: (project: ProjectSnapshot) => Promise<W>) =>
				this.mutateDocument<W | 'refused'>(bell, panelProject(), async (project) => {
					const wrote = await work(project);
					return { result: wrote, changed: wrote === 'written' };
				}, 'refused'),
			create: (work) =>
				this.mutateDocument<string | null>(bell, panelProject(), async (project) => {
					const id = await work(project);
					return { result: id, changed: id !== null };
				}, null),
			remove: (work) =>
				this.mutateDocument(bell, panelProject(), async (project) => {
					const gone = await work(project);
					return { result: gone !== 'refused', changed: gone === 'deleted' };
				}, false),
		};
	}

	/** A document's bell, kept on the main window's clock; `who` names the listeners in the console when one of them throws. */
	private documentBell(who: string): DocumentBell {
		return new DocumentBell({
			clock: () => this.app.workspace.containerEl.win,
			delay: REFRESH_DELAY_MS,
			failed: (error) => {
				console.error(`Snowflake: ${who} failed to refresh`, error);
			},
			reconcile: () => {
				this.reconcileDashboardHealth();
			},
		});
	}

	private createTask(projectPath: string | null, task: Task): Promise<boolean> {
		return this.mutateDocument(this.taskBell, 
			projectPath,
			async (project) => {
				const took = await this.projects.tasks.create(project, task);
				return { result: took, changed: took };
			},
			false,
		);
	}

	/**
	 * One task's edit, answering with the store's own word: a task gone since
	 * the form opened is "absent", which the form must not take for a save,
	 * or what was typed into it would close with the dialog and be lost.
	 */
	private editTask(projectPath: string | null, id: string, next: TaskEdit): Promise<TaskWrite> {
		return this.mutateDocument<TaskWrite>(this.taskBell, 
			projectPath,
			async (project) => {
				const wrote = await this.projects.tasks.edit(project, id, next);
				return { result: wrote, changed: wrote === 'written' };
			},
			'refused',
		);
	}

	private setTaskArchived(
		projectPath: string | null,
		id: string,
		archived: boolean,
	): Promise<boolean> {
		return this.mutateDocument(this.taskBell, 
			projectPath,
			async (project) => {
				const wrote = await this.projects.tasks.setArchived(project, id, archived);
				return { result: wrote !== 'refused', changed: wrote === 'written' };
			},
			false,
		);
	}

	private removeTasks(
		projectPath: string | null,
		ids: readonly string[],
		options: { archivedOnly?: boolean } = {},
	): Promise<boolean> {
		return this.mutateDocument(this.taskBell, 
			projectPath,
			async (project) => {
				const outcome = await this.projects.tasks.remove(project, ids, options);
				return { result: outcome !== 'refused', changed: outcome === 'deleted' };
			},
			false,
		);
	}

	/**
	 * A new task, from the board's Add or the palette: the form empty but
	 * for the column it was asked in, and one write when it is saved.
	 */
	async openCreateTaskModal(projectPath: string | null, status?: TaskStatus): Promise<void> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return;
		// Refused at the door rather than at Save, where the board's own Add
		// is already greyed: a form filled in for nothing is worse than a word.
		if (project.readOnly) {
			new Notice(this.translateForProject(project.locale, 'errors.readOnly'));
			return;
		}
		const t = (
			key: string,
			vars?: Record<string, string | number>,
		): string => this.translateForProject(project.locale, key, vars);
		// The roster for the picker, and the standing tasks for the titles
		// the new one may not take.
		const [roster, tasks] = await Promise.all([
			this.foreshadowingEntityRoster(project.projectFile),
			this.projects.tasks.list(project),
		]);
		await promptForTask(
			this.app,
			t,
			{
				title: t('modal.task.title'),
				submitLabelKey: 'common.create',
				roster,
				takenNames: tasks.map((task) => task.title),
				...(status === undefined ? {} : { initialStatus: status }),
			},
			async (result) => {
				const now = Date.now();
				const took = await this.createTask(project.projectFile, {
					id: createStableId('task'),
					...result,
					archived: false,
					createdAt: now,
					updatedAt: now,
				});
				if (!took) throw new Error(t('taskBoard.refused'));
			},
		);
	}

	/** A task's form over what it holds, saved in one write. */
	async openTaskEditor(projectPath: string | null, id: string): Promise<void> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return;
		if (project.readOnly) {
			new Notice(this.translateForProject(project.locale, 'errors.readOnly'));
			return;
		}
		const tasks = await this.projects.tasks.list(project);
		const task = tasks.find((candidate) => candidate.id === id);
		if (task === undefined) return;
		const t = (
			key: string,
			vars?: Record<string, string | number>,
		): string => this.translateForProject(project.locale, key, vars);
		const roster = await this.foreshadowingEntityRoster(project.projectFile);
		await promptForTask(
			this.app,
			t,
			{
				title: t('modal.task.editTitle'),
				submitLabelKey: 'common.save',
				roster,
				// Every title but its own: keeping a title is not taking one.
				takenNames: tasks
					.filter((other) => other.id !== id)
					.map((other) => other.title),
				initial: {
					title: task.title,
					description: task.description,
					status: task.status,
					priority: task.priority,
					dueDate: task.dueDate,
					related: task.related,
				},
			},
			async (result) => {
				// A save is only a save when the store wrote, or found nothing to
				// write; anything else keeps the form open with what was typed.
				const wrote = await this.editTask(project.projectFile, id, result);
				if (wrote === 'absent') throw new Error(t('modal.task.gone'));
				if (wrote !== 'written') throw new Error(t('taskBoard.refused'));
			},
		);
	}

	proseStatistics(context: SessionPanelContext = {}): ProsePanelBridge {
		const projectLocale = context.locale ?? null;
		const t = (
			key: string,
			vars?: Record<string, string | number>,
		): string => this.translateForProject(projectLocale, key, vars);
		const panelProject = (): string | null =>
			context.projectPath ?? this.settings.recentProjectPath;
		const read = async <T>(
			from: (project: ProjectSnapshot) => Promise<T>,
		): Promise<T | null> => {
			const project = await this.resolveProject(panelProject());
			return project === null ? null : from(project);
		};
		return {
			t,
			locale: () => this.localeForProject(projectLocale),
			statistics: async () =>
				read(async (project) =>
					this.projects.analysis.statistics(
						project,
						await this.analysisConfigFor(project),
					),
				),
			frequency: async ({ includeStopwords, includeEntities }) =>
				read(async (project) => {
					const stopwords = includeStopwords
						? null
						: this.frequencyStopwords(project.locale);
					const exclude = includeEntities
						? null
						: await this.entityExclusionTerms(project);
					return this.projects.analysis.frequency(
						project,
						await this.analysisConfigFor(project),
						{ stopwords, exclude },
					);
				}),
			readingSpeeds: () => ({
				wordsPerMinute: this.settings.readingWordsPerMinute,
				cjkPerMinute: this.settings.readingCjkCharactersPerMinute,
			}),
			openChapter: async (path) => {
				const project = await this.resolveProject(panelProject());
				if (project === null) return;
				await this.openManuscriptStream(project.projectFile, path);
			},
			segmenterAvailable: () => hasWordSegmenter(),
		};
	}

	/**
	 * The tracking panel's bridge: the sidebar pane's readings regrouped for
	 * a designed surface -- entities gathered under their kinds in rail
	 * order, the chapter axis beside them so a distribution knows where the
	 * book begins and ends.
	 */
	entityTracking(context: SessionPanelContext = {}): EntitiesPanelBridge {
		const projectLocale = context.locale ?? null;
		const t = (
			key: string,
			vars?: Record<string, string | number>,
		): string => this.translateForProject(projectLocale, key, vars);
		const panelProject = (): string | null =>
			context.projectPath ?? this.settings.recentProjectPath;
		const kindLabel = (kind: string): string => {
			if (kind === 'character' || kind === 'scene') {
				return t(`definition.kind.${kind}`);
			}
			return isWorldbuildingKind(kind)
				? t(`worldbuilding.kind.${kind}`)
				: kind;
		};
		return {
			t,
			tracking: async () => {
				const projectPath = panelProject();
				if (projectPath === null) return null;
				const model = await this.loadDashboardModel(projectPath);
				const aggregate =
					await this.manuscriptMentionAggregate(projectPath);
				if (model === null || aggregate === null) return null;
				const [ignores, sensitive, dialogue] = await Promise.all([
					this.mentionIgnores(projectPath),
					this.sensitiveMentionAggregate(projectPath),
					this.dialogueMentionChapters(projectPath),
				]);
				const project = await this.resolveProject(projectPath);
				const perNote =
					project === null
						? []
						: (
								await this.projects.analysis.statistics(
									project,
									await this.analysisConfigFor(project),
								)
							).perNote;
				const chapters = perNote.map(({ path, title }) => ({
					path,
					title,
				}));
				const dialogueUnits = new Map(
					perNote.map((note) => [note.path, note.dialogueCounted]),
				);
				const kindOf = new Map<string, string>();
				for (const member of model.characters) {
					kindOf.set(member.path, 'character');
				}
				for (const member of model.scenes) kindOf.set(member.path, 'scene');
				for (const kind of model.worldbuildingKinds) {
					for (const member of model.worldbuilding[kind.id] ?? []) {
						kindOf.set(member.path, kind.id);
					}
				}
				const byKind = new Map<string, EntityMentionAggregate[]>();
				for (const entity of aggregate.entities) {
					const kind = kindOf.get(entity.memberPath);
					if (kind === undefined) continue;
					const held = byKind.get(kind);
					if (held === undefined) byKind.set(kind, [entity]);
					else held.push(entity);
				}
				const kinds: TrackingKindSection[] = entityKindIds(
					model.worldbuildingKinds,
				).map((kind) => ({
					id: kind,
					label: kindLabel(kind),
					rows: (byKind.get(kind) ?? []).sort(
						(left, right) =>
							right.total - left.total ||
							left.memberName.localeCompare(right.memberName),
					),
				}));
				return {
					kinds,
					unresolved: aggregate.unresolved,
					sensitive: sensitive ?? [],
					dialogue: (dialogue ?? []).map((chapter) => ({
						...chapter,
						units: dialogueUnits.get(chapter.path) ?? 0,
					})),
					ignores,
					chapters,
				};
			},
			dialogueOccurrences: (path) =>
				this.dialogueMentionOccurrences(panelProject(), path),
			readSegmentBody: async (path) => {
				try {
					return (await this.readManuscriptSegment(path)).body;
				} catch {
					return '';
				}
			},
			locateIgnore: async (rule) => {
				// The ordinal was counted over the note's analyzed occurrences
				// -- link targets, code and glued substrings never among them
				// -- so only that same analysis can walk it back to its spot.
				const projectPath = panelProject();
				const matcher = await this.manuscriptEntityMatcher(projectPath);
				if (matcher === null) return null;
				let body: string;
				try {
					body = (await this.readManuscriptSegment(rule.notePath)).body;
				} catch {
					return null;
				}
				const { candidate } = splitMentionIgnores(
					await this.mentionIgnores(projectPath),
				);
				const same = analyzeMentions(
					rule.notePath,
					body,
					[],
					matcher,
					candidate,
				).filter((entry) => entry.matchedText === rule.matchedText);
				const found = same[rule.ordinal];
				return found === undefined
					? null
					: { from: found.from, to: found.to };
			},
			openMention: (occurrence) =>
				this.openManuscriptMention(panelProject(), occurrence),
			openChapter: async (path) => {
				const project = await this.resolveProject(panelProject());
				if (project === null) return;
				await this.openManuscriptStream(project.projectFile, path);
			},
			openMember: (path) => this.openManagedFile(path),
			removeIgnore: (rule) =>
				this.removeMentionIgnore(panelProject(), rule),
		};
	}

	/**
	 * The stopword set frequency reads with: the English and the Chinese
	 * lists at once, as it always has -- a manuscript in any language still
	 * holds English function words, a Chinese one can stand in a project of
	 * another language, and the two lists cannot collide -- then the
	 * project's own, plus whatever the reader added. The other languages'
	 * lists stay out, because theirs collide with ordinary words of this one:
	 * German "die" and French "son" are English words.
	 */
	private frequencyStopwords(language: ProjectLanguage): Set<string> {
		return new Set([
			...DEFAULT_STOPWORDS_EN,
			...DEFAULT_STOPWORDS_ZH,
			...DEFAULT_STOPWORDS[language],
			...parseStopwords(this.settings.customStopwords),
		]);
	}

	/** Every entity label, normalized the way tokens are (D20: whole labels). */
	private async entityExclusionTerms(
		project: ProjectSnapshot,
	): Promise<Set<string>> {
		const targets = await this.listWikilinkTargets(project.projectFile);
		return new Set(
			targets
				.map((target) => target.label.trim().normalize('NFC').toLowerCase())
				.filter((label) => label.length > 0),
		);
	}

	/**
	 * The bridge the modification history tab reads through, shaped like
	 * the sessions': one project's days, the one being worked in where the
	 * pane names none, and every way out of a row opened from here.
	 */
	modificationHistory(context: SessionPanelContext = {}): HistoryPanelBridge {
		const projectLocale = context.locale ?? null;
		const t = (
			key: string,
			vars?: Record<string, string | number>,
		): string => this.translateForProject(projectLocale, key, vars);
		const panelProject = (): string | null =>
			context.projectPath ?? this.settings.recentProjectPath;
		// The project as the scan knows it, without a read: enough for a
		// kind's icon and for finding a note under its root.
		const known = (): ProjectRef | null => {
			const path = panelProject();
			return path === null ? null : this.projectRefAtPath(path);
		};
		const noteAt = (path: string): TFile | null => {
			const project = known();
			return project === null
				? null
				: this.app.vault.getFileByPath(`${project.rootPath}/${path}`);
		};
		return {
			t,
			locale: () => this.localeForProject(projectLocale),
			weekStart: () => this.settings.sessionWeekStart,
			dateFormat: () => this.settings.sessionDateFormat,
			today: () => this.sessions.today(),
			timeZone: () => deviceTimeZone(),
			availability: () => this.historyAvailability(),
			read: async (from, through) => {
				const project = await this.resolveProject(panelProject());
				return project === null ? null : this.history.read(project, from, through);
			},
			refresh: () => this.history.refresh(),
			openNote: async (path) => {
				const file = noteAt(path);
				if (file !== null) await this.revealNoteLeaf(file);
			},
			openFileRecovery: (path) => {
				// By the path alone: a deleted note's copies are still there to open.
				const project = known();
				return project === null
					? 'no-project'
					: openFileRecovery(this.app, `${project.rootPath}/${path}`);
			},
			openCorePluginSettings: () => openSettingsTab(this.app),
			openFileRecoverySettings: () =>
				fileRecoveryAvailability(this.app).state === 'disabled'
					? openSettingsTab(this.app)
					: openSettingsTab(this.app, FILE_RECOVERY_SETTINGS_TAB),
			subscribe: (listener) =>
				this.history.subscribe((event) => {
					if (event.kind === 'data' || event.kind === 'availability') listener(event.kind);
				}),
			kindLabel: (ref) => historyKindLabel(t, ref),
			kindIcon: (ref) => historyKindIcon(known() ?? { worldbuildingKinds: [] }, ref),
			showsActionsColumn: () => this.showsTableActionsColumn(),
		};
	}

	writingSessions(context: SessionPanelContext = {}): SessionPanelBridge {
		const projectLocale = context.locale ?? null;
		const t = (
			key: string,
			vars?: Record<string, string | number>,
		): string => this.translateForProject(projectLocale, key, vars);
		// Every reading below is of one project's sessions, and which project
		// that is has one answer: a pane names its own, and a panel that named
		// none reads the project the author is working in -- the one the last
		// dashboard they touched belongs to -- rather than whichever note
		// happens to be open in the editor beside it.
		// Which project this panel speaks for: a pane names its own, and the
		// sidebar names none and speaks for the one being worked in. Every
		// reading below is of that project, the running session included --
		// switch project and the sidebar switches with it, rather than leaving
		// a neighbour's clock ticking over a day that is not being shown.
		const panelProject = (): string | null =>
			context.projectPath ?? this.settings.recentProjectPath;
		const read = async <T>(
			from: (project: ProjectSnapshot) => Promise<T>,
		): Promise<T | null> => {
			const project = await this.resolveProject(panelProject());
			return project === null ? null : from(project);
		};
		return {
			t,
			locale: () => this.localeForProject(projectLocale),
			weekStart: () => this.settings.sessionWeekStart,
			dateFormat: () => this.settings.sessionDateFormat,
			today: () => this.sessions.today(),
			live: () => this.sessions.live(panelProject() ?? undefined),
			history: async (days) =>
				read((project) => this.sessions.dailyTotals(project, days)),
			month: async (anchor) =>
				read((project) => this.sessions.monthTotals(project, anchor)),
			spread: async (span) =>
				read((project) => this.sessions.spread(project, span)),
			view: () => ({
				trendDays: this.settings.sessionTrendDays,
				measure: this.settings.sessionReadingMeasure,
				heatmapGoal: this.settings.sessionHeatmapGoal,
				bandSpan: this.settings.sessionBandSpan,
			}),
			setView: (patch) => {
				if (patch.trendDays !== undefined) {
					this.settings.sessionTrendDays = patch.trendDays;
				}
				if (patch.measure !== undefined) {
					this.settings.sessionReadingMeasure = patch.measure;
					// Choosing a measure chooses it for every reading, and the
					// year's own goal shading is not one of them: a reader who
					// asks the trend about net words has asked the year too,
					// and would not expect it to still be on the goal.
					this.settings.sessionHeatmapGoal = false;
				}
				if (patch.heatmapGoal !== undefined) {
					this.settings.sessionHeatmapGoal = patch.heatmapGoal;
				}
				if (patch.bandSpan !== undefined) {
					this.settings.sessionBandSpan = patch.bandSpan;
				}
				void this.saveSettings();
				// Both panels are looking at the same reading, so a switch in
				// one is a switch in the other.
				this.sessionSettingsChanged();
			},
			todaySummary: async () =>
				read((project) => this.sessions.todaySummary(project)),
			subscribe: (listener) => {
				const fromService = this.sessions.subscribe((event) => {
					listener(
						event.kind === 'started' ||
							event.kind === 'stopped' ||
							event.kind === 'recovered',
						event.kind === 'changed' && event.counted === true,
					);
				});
				// A setting changed in one panel's dialog is a setting every
				// other panel is showing, so the channel is the plugin's rather
				// than the dialog's: a goal set in the dashboard moves the
				// sidebar's gauge at the same moment.
				const settings = (): void => {
					listener(true);
				};
				this.sessionSettingsListeners.add(settings);
				return () => {
					fromService();
					this.sessionSettingsListeners.delete(settings);
				};
			},
			// The target the gauges read is the one being aimed at, which is
			// the goal scope's rather than the lens's: what the charts are
			// showing must not move the goalposts.
			dailyWordGoal: () => this.dailyWordGoal(),
			goalScope: () => this.settings.sessionDailyGoalScope,
			setup: () => this.sessionSetup(),
			editDailyWordGoal: () => {
				new DailyWordGoalModal(
					this.app,
					t,
					{
						project: this.settings.sessionDailyWordGoalProject,
						manuscript: this.settings.sessionDailyWordGoalManuscript,
						scope: this.settings.sessionDailyGoalScope,
					},
					async (goals) => {
						this.settings.sessionDailyWordGoalProject =
							clampSessionValue('dailyWordGoal', goals.project);
						this.settings.sessionDailyWordGoalManuscript =
							clampSessionValue('dailyWordGoal', goals.manuscript);
						this.settings.sessionDailyGoalScope = goals.scope;
						await this.saveSettings();
						this.sessionSettingsChanged();
					},
				).open();
			},
			editSetup: () => {
				new SessionSetupModal(this.app, t, this.sessionSetup(), (setup) =>
					this.saveSessionSetup(setup),
				).open();
			},
			start: () => {
				// Started from a panel, the sitting is that panel's project's
				// -- the same one every reading above resolves, the sidebar's
				// included. A Start that resolved the project any other way
				// could begin a session the panel itself then refuses to show.
				void this.startConfiguredSession(
					this.configuredStart(),
					panelProject(),
				).catch((error: unknown) => {
					this.showError(error);
				});
			},
			pauseOrResume: () => {
				if (this.sessions.live()?.state === 'paused') this.sessions.resume();
				else this.sessions.pause();
			},
			stop: () => {
				void this.sessions.stop().catch((error: unknown) => {
					this.showError(error);
				});
			},
		};
	}

	/** A stream segment's text changed under the author's typing. */
	manuscriptSegmentEdited(path: string, body: string): void {
		this.sessions.surfaceActivity(path);
		// A stream body carries no frontmatter and draft notes carry no
		// managed sections, so counting it plain matches the note on disk.
		this.sessions.noteChanged(path, () => body);
	}

	/**
	 * A count as the words around it group one. The status bar and its menus
	 * speak the project's language, so their numbers are written in it too.
	 */
	private grouped(value: number): string {
		return numberFormat(this.currentLocale()).grouped(value);
	}

	/**
	 * The ways one piece of writing measures, one to a line.
	 *
	 * The headline number answers to whichever convention is set, so it says
	 * nothing about the others; this says all of them at once, the way a word
	 * processor's own statistics panel does. Words is what the two halves come
	 * to together, since a convention that reads Chinese by the character
	 * still counts each of those characters as a word.
	 */
	private writingCountBreakdown(count: WritingCount): string {
		return [
			this.projectT('statusBar.statWords', {
				count: this.grouped(count.cjkCharacters + count.words),
			}),
			this.projectT('statusBar.statCharactersNoSpaces', {
				count: this.grouped(count.charactersNoSpaces),
			}),
			this.projectT('statusBar.statCharactersWithSpaces', {
				count: this.grouped(count.charactersWithSpaces),
			}),
			this.projectT('statusBar.statNonAsianWords', {
				count: this.grouped(count.words),
			}),
			this.projectT('statusBar.statAsianCharacters', {
				count: this.grouped(count.cjkCharacters),
			}),
		].join('\n');
	}

	/**
	 * What a count is counted in. Three of the conventions gather writing into
	 * words and one reads it character by character, and a number labelled
	 * with the wrong one of those is a number that reads as wrong.
	 */
	private writingCountUnit(total: number): string {
		if (countsCharacters(this.settings.writingCountMode)) {
			return this.projectT(
				total === 1 ? 'statusBar.unitCharacter' : 'statusBar.unitCharacters',
			);
		}
		return this.projectT(total === 1 ? 'statusBar.unitWord' : 'statusBar.unitWords');
	}

	/**
	 * One pending count at a time, and the soonest asked for is the one that
	 * runs. Callers ask from nothing to a second out, and a later request must
	 * not carry an earlier one with it: a focus change wants the number now,
	 * and a vault write arriving in the same tick would otherwise hold it back
	 * a full second -- or, under a stream of writes, re-arm ahead of itself
	 * forever and leave the previous context's number standing.
	 */
	private scheduleWritingCountRefresh(delay = 250): void {
		if (this.unloading) return;
		// Nothing counts while nothing would show the number: mobile has no
		// status bar, so a stream or a dressed note has to be open for a face
		// to be there; and a hidden window waits until it shows again.
		const { win, doc } = this.app.workspace.containerEl;
		if (doc.hidden || !this.writingFaces.anyShown('count')) return;
		const due = Date.now() + delay;
		if (this.writingCountTimer !== null) {
			if (due >= this.writingCountDue) return;
			win.clearTimeout(this.writingCountTimer);
		}
		this.writingCountDue = due;
		this.writingCountTimer = win.setTimeout(() => {
			this.writingCountTimer = null;
			void this.refreshWritingCount().catch((error: unknown) => {
				console.error('Snowflake: could not refresh the writing count', error);
			});
		}, delay);
	}

	manuscriptWritingChanged(): void {
		this.scheduleWritingCountRefresh();
	}

	/**
	 * The count and the session on a toolbar, for mobile, where the app
	 * hides the status bar; null on the desktop, where the bar has them and
	 * the toolbar carries nothing. The release takes them down with the bar.
	 */
	mountWritingFaces(bar: HTMLElement): (() => void) | null {
		if (!isMobileDevice()) return null;
		const slot = bar.createDiv({ cls: TOOLBAR_FACES_CLASS });
		const releases = [
			this.writingFaces.mount(slot, 'count', 'toolbar'),
			this.writingFaces.mount(slot, 'session', 'toolbar'),
		];
		return () => {
			for (const release of releases) release();
			slot.remove();
		};
	}

	private async refreshWritingCount(): Promise<void> {
		if (this.unloading || !this.writingFaces.anyShown('count')) return;
		const sequence = ++this.writingCountSequence;
		const shown = await this.currentWritingCount();
		if (sequence !== this.writingCountSequence || this.unloading) return;
		if (shown === null) {
			this.writingCountShown = null;
			this.writingFaces.paintCount(null);
			return;
		}
		const line = this.projectT(
			shown.selection ? 'statusBar.selectionWordCount' : 'statusBar.wordCount',
			{
				count: this.grouped(shown.count.total),
				unit: this.writingCountUnit(shown.count.total),
			},
		);
		const breakdown = this.writingCountBreakdown(shown.count);
		// A count that says what the last one said needs no writing down. The
		// re-check below asks twice a second for as long as a field holds
		// focus, and every one of those answers the same until it is typed in.
		if (
			this.writingCountShown?.line !== line ||
			this.writingCountShown.breakdown !== breakdown
		) {
			this.writingCountShown = { line, breakdown };
			this.writingFaces.paintCount({ line, breakdown });
		}
		// The chain ends of its own accord: the first count taken after the
		// field is gone is not a field's count, and arms nothing.
		if (this.focusedField() !== null) {
			this.scheduleWritingCountRefresh(FIELD_RECHECK_MS);
		}
	}

	/**
	 * The plugin's own text field with focus, if one has it. Looked up when a
	 * count is taken rather than remembered, so a field whose modal closed
	 * cannot leave its number standing.
	 */
	private focusedField(): WritingField | null {
		const active = this.app.workspace.containerEl.doc.activeElement;
		const field =
			active instanceof HTMLTextAreaElement ||
			(active instanceof HTMLInputElement && COUNTABLE_FIELD_TYPES.has(active.type)) ||
			isProseBox(active)
				? active
				: null;
		return field !== null && this.ownsField(field) ? field : null;
	}

	/**
	 * Whether a field is one this plugin drew.
	 *
	 * A class of ours somewhere overhead does not answer it: the focus modes
	 * mark the document body, the stream marks the workspace splits that hold
	 * it, and either would make every box in the app -- the quick switcher,
	 * the search pane, another plugin's view -- read as ours. What answers it
	 * is where the nearest marked container sits: inside a modal, or inside
	 * one of our own views. The body and a workspace split contain those
	 * rather than sitting in them, so they fail on the way past.
	 */
	private ownsField(field: Element): boolean {
		const owner = markedOwnerOf(field);
		if (owner === null) return false;
		if (owner.closest('.modal') !== null) return true;
		for (const type of [DASHBOARD_VIEW_TYPE, MANUSCRIPT_VIEW_TYPE, STORY_STRUCTURE_VIEW_TYPE]) {
			for (const leaf of this.app.workspace.getLeavesOfType(type)) {
				if (leaf.view.containerEl.contains(owner)) return true;
			}
		}
		return false;
	}

	/** What the status bar should show for what is in front, or null. */
	private async currentWritingCount(): Promise<{
		count: WritingCount;
		selection: boolean;
	} | null> {
		const options = this.writingCountOptions();
		// A sticky note being written is counted wherever it stands: on the
		// dashboard's board, in the sidebar, or floating over whatever tab is
		// in front. The caret is in it, so the tab's own text is not the one
		// being written, and this comes before either of the tab's readings.
		// It comes before a field's too: the note answers only from the
		// window in use, while a field of the main window keeps its focus
		// after the author has moved to another. Its body is counted as its
		// file is when that file is open as a note.
		const sticky = this.stickyNoteHub.claims.writing();
		if (sticky !== null) {
			return sticky.selection !== null
				? { count: this.countSelection(sticky.selection, options), selection: true }
				: {
						count: this.countBodyMemoized(
							sticky.body,
							STICKY_NOTE_DOCUMENT,
							options,
						),
						selection: false,
					};
		}
		// A field holds what was typed into it and no Markdown around it, so
		// it is counted as it stands -- the same reading the step 1 hint under
		// the dashboard's own box gives.
		const field = this.focusedField();
		if (field !== null) {
			const selected = fieldSelection(field);
			return {
				count: countWriting(selected ?? fieldText(field), options),
				selection: selected !== null,
			};
		}
		const stream = this.activeManuscriptView();
		if (stream !== null) {
			const context = stream.writingContext();
			if (context.selection !== null) {
				return {
					count: this.countSelection(context.selection, options),
					selection: true,
				};
			}
			if (context.editingPath !== null && context.body !== null) {
				return {
					count: this.countBodyMemoized(context.body, 'draft', options),
					selection: false,
				};
			}
			const project = await this.resolveProject(context.projectPath);
			if (project === null) return null;
			return {
				count: await this.projects.writingCount.countProject(
					project,
					'manuscript',
					options,
				),
				selection: false,
			};
		}
		const markdown = this.app.workspace.getActiveViewOfType(MarkdownView);
		if (markdown !== null && markdown.file !== null) {
			// Only what was reported from this very note may speak for it: a
			// caret carried over from another pane would land anywhere.
			const focus =
				this.editorFocus?.path === markdown.file.path ? this.editorFocus : null;
			if (focus?.selectedText != null) {
				return {
					count: this.countSelection(focus.selectedText, options),
					selection: true,
				};
			}
			const content = markdown.editor.getValue();
			const section =
				focus === null
					? null
					: this.countCaretSection(content, focus.caret, options);
			return {
				count: section ?? this.countMarkdownBuffer(content, options),
				selection: false,
			};
		}
		return null;
	}

	/**
	 * The marked section the caret sits in, counted by itself — the piece
	 * being written, with the note's own total to fall back to, the same
	 * bargain the manuscript stream strikes between a segment and the whole.
	 * Which sections answer and what comes out of them is the service's to
	 * say, so a section can never report more writing than the note holding it.
	 */
	private countCaretSection(
		content: string,
		caret: number,
		options: NoteCountOptions,
	): WritingCount | null {
		let body: string;
		let declared: unknown;
		try {
			const parsed = parseMarkdownFrontmatter(content);
			body = parsed.body;
			declared = documentTypeOf(parsed.frontmatter);
		} catch {
			return null;
		}
		if (!isDocumentType(declared)) return null;
		// The body runs to the end of the note, so what precedes it is the
		// frontmatter, and the caret steps back by exactly that much.
		const span = this.projects.writingCount.sectionSpanAt(
			body,
			declared,
			caret - (content.length - body.length),
		);
		if (span === null) return null;
		const memo = this.sectionCountMemo;
		if (
			memo !== null &&
			memo.from === span.from &&
			memo.to === span.to &&
			memo.options.mode === options.mode &&
			memo.options.headings === options.headings &&
			memo.body === body
		) {
			return memo.count;
		}
		const count = this.projects.writingCount.countRange(
			body,
			declared,
			span,
			options,
		);
		this.sectionCountMemo = { body, from: span.from, to: span.to, options, count };
		return count;
	}

	/** A note's buffer, its frontmatter set aside — or all of it when broken. */
	private countMarkdownBuffer(
		content: string,
		options: NoteCountOptions,
	): WritingCount {
		try {
			const parsed = parseMarkdownFrontmatter(content);
			const declared = documentTypeOf(parsed.frontmatter);
			return this.countBodyMemoized(
				parsed.body,
				isDocumentType(declared) ? declared : null,
				options,
			);
		} catch {
			return countWriting(countableProse(content, [], options), options);
		}
	}

	/** One body's count, remembered for as long as the body stands still. */
	private countBodyMemoized(
		body: string,
		declared: DocumentType | null,
		options: NoteCountOptions,
	): WritingCount {
		const memo = this.bufferCountMemo;
		if (
			memo !== null &&
			memo.declared === declared &&
			memo.options.mode === options.mode &&
			memo.options.headings === options.headings &&
			memo.body === body
		) {
			return memo.count;
		}
		const count = this.projects.writingCount.countBody(body, declared, options);
		this.bufferCountMemo = { body, declared, options, count };
		return count;
	}

	/**
	 * A selection counts as the page shows it: same stripping, same rules —
	 * except that a stretch the author drew a line around has no title. A
	 * level-1 heading is passed over because the plugin wrote it above the
	 * note, not because a heading is worth nothing, so spending that rule on
	 * the first heading inside a selection would drop one the author wrote and
	 * report less writing than the same text adds to the note.
	 */
	private countSelection(
		selection: string,
		options: NoteCountOptions,
	): WritingCount {
		const headings =
			options.headings === 'skip-first-h1' ? 'count' : options.headings;
		return countWriting(
			countableProse(selection, [], { ...options, headings }),
			options,
		);
	}

	private writingCountOptions(): NoteCountOptions {
		return {
			mode: this.settings.writingCountMode,
			headings: this.settings.writingCountHeadings,
		};
	}

	private openWritingCountMenu(event: MouseEvent): void {
		const menu = new Menu();
		menu.addItem((entry) =>
			entry
				.setTitle(this.projectT('statusBar.countProject'))
				.setIcon('snowflake')
				.onClick(() => {
					void this.noticeWritingCount('project').catch((error: unknown) => {
						this.showError(error);
					});
				}),
		);
		menu.addItem((entry) =>
			entry
				.setTitle(this.projectT('statusBar.countManuscript'))
				.setIcon('scroll-text')
				.onClick(() => {
					void this.noticeWritingCount('manuscript').catch(
						(error: unknown) => {
							this.showError(error);
						},
					);
				}),
		);
		menu.showAtMouseEvent(event);
	}

	/** The project a count should speak about: the one in front, else recent. */
	private async writingCountProject(): Promise<ProjectSnapshot | null> {
		const stream = this.activeManuscriptView();
		if (stream !== null) {
			return this.resolveProject(stream.writingContext().projectPath);
		}
		const file = this.app.workspace.getActiveViewOfType(MarkdownView)?.file;
		if (file != null) return this.projectOfPath(file.path);
		return this.resolveProject(null);
	}

	/**
	 * A sticky notice while a whole scope is read: the first count of a large
	 * project takes seconds, and a click that answers with nothing for that
	 * long reads as a click that did nothing.
	 */
	private async whileCounting<T>(work: () => Promise<T>): Promise<T> {
		const notice = new Notice(this.projectT('statusBar.counting'), 0);
		try {
			return await work();
		} finally {
			notice.hide();
		}
	}

	private async noticeWritingCount(scope: WritingCountScope): Promise<void> {
		const project = await this.writingCountProject();
		if (project === null) {
			new Notice(this.projectT('messages.noCurrentProject'));
			return;
		}
		new Notice(
			await this.whileCounting(() => this.writingCountLine(project, scope)),
		);
	}

	private async writingCountLine(
		project: ProjectSnapshot,
		scope: WritingCountScope,
	): Promise<string> {
		const counted = await this.projects.writingCount.countProject(
			project,
			scope,
			this.writingCountOptions(),
		);
		// A scope is read as a block: which scope, how many notes it came from,
		// and then the same five measures a note's own count shows. Notes that
		// would not read are named when there are any, because their writing is
		// missing from every number under them.
		return [
			this.projectT(
				scope === 'project'
					? 'statusBar.scopeProject'
					: 'statusBar.scopeManuscript',
			),
			this.projectT('statusBar.statNotes', {
				count: this.grouped(counted.notes),
			}),
			...(counted.unreadable === 0
				? []
				: [
						this.projectT('statusBar.statUnreadable', {
							count: this.grouped(counted.unreadable),
						}),
					]),
			this.writingCountBreakdown(counted),
		].join('\n');
	}

	/** The palette command: both totals of the context project in one notice. */
	private async countProjectWords(): Promise<void> {
		const project = await this.writingCountProject();
		if (project === null) {
			new Notice(this.projectT('messages.noCurrentProject'));
			return;
		}
		const [whole, manuscript] = await this.whileCounting(() =>
			Promise.all([
				this.writingCountLine(project, 'project'),
				this.writingCountLine(project, 'manuscript'),
			]),
		);
		new Notice(`${whole}\n${manuscript}`);
	}

	private registerManagedSectionEditor(): void {
		this.registerEditorExtension(
			createManagedSectionEditorExtension({
				isPotentiallyEnabled: (context) =>
					this.isPotentiallyManagedEditor(context),
				isEnabled: (context) =>
					this.isManagedEditorContext(context.content) ||
					this.isPotentiallyManagedEditor(context),
				isProtectionEnabled: () => this.settings.protectManagedBoundaries,
				isPluginWrite: (context) =>
					context.filePath !== null &&
					this.projects.repository.isWritingPath(context.filePath),
				getStrings: (context) => this.managedSectionEditorStrings(context),
				getSectionIds: (context) =>
					this.managedSectionIdsForEditor(context.content),
				onBoundaryBlocked: ({ context, generatedSectionIds, recordSectionIds }) => {
					new Notice(
						this.editorT(
							context.content,
							generatedSectionIds.length > 0
								? 'editor.managedSection.generatedNotice'
								: recordSectionIds.some((id) => TEMPLATE_SECTION_IDS.has(id))
									? 'editor.managedSection.templateNotice'
									: recordSectionIds.length > 0
										? 'editor.managedSection.recordNotice'
										: 'editor.managedSection.protectedNotice',
						),
					);
				},
			}),
		);
	}

	private isManagedEditorContext(content: string): boolean {
		try {
			return this.hasManagedSections(
				parseMarkdownFrontmatter(content).frontmatter,
			);
		} catch {
			return false;
		}
	}

	private isPotentiallyManagedEditor(
		context: ManagedSectionEditorIdentity,
	): boolean {
		const file = context.info?.file;
		if (file !== null && file !== undefined) {
			const cached = this.app.metadataCache.getFileCache(file)?.frontmatter;
			if (cached !== undefined) return this.hasManagedSections(cached);
		}
		const header = context.state.sliceDoc(
			0,
			Math.min(context.state.doc.length, 16_384),
		);
		return this.isManagedEditorContext(header);
	}

	private hasManagedSections(frontmatter: Record<string, unknown>): boolean {
		const documentType = documentTypeOf(frontmatter);
		return (
			isDocumentType(documentType) &&
			projectIdOf(frontmatter) !== null &&
			managedSectionsForDocument(documentType).length > 0
		);
	}

	private managedSectionIdsForEditor(content: string): readonly string[] {
		try {
			const documentType = documentTypeOf(
				parseMarkdownFrontmatter(content).frontmatter,
			);
			return isDocumentType(documentType)
				? managedSectionsForDocument(documentType).map((section) => section.id)
				: [];
		} catch {
			return [];
		}
	}

	private managedSectionEditorStrings(
		context: ManagedSectionEditorContext,
	): ManagedSectionEditorStrings {
		const t = (key: string): string => this.editorT(context.content, key);
		return {
			emptyPlaceholder: t('editor.managedSection.placeholder'),
			protectedBoundary: t('editor.managedSection.boundaryTooltip'),
			unlockedBoundary: t('editor.managedSection.unlockedTooltip'),
		};
	}

	private editorT(content: string, key: string): string {
		return translate(this.editorLocale(content), key);
	}

	private toggleManagedBoundaries(info: MarkdownFileInfo): void {
		const view = findEditorViewForMarkdownInfo(info);
		if (view === null || !this.isManagedEditorContext(view.state.doc.toString())) {
			return;
		}
		if (areManagedBoundariesUnlocked(view.state)) {
			setManagedBoundariesUnlocked(view, false);
			return;
		}
		const t: Translate = (key, vars) =>
			translate(
				this.editorLocale(view.state.doc.toString()),
				key,
				vars,
			);
		new ManagedBoundaryUnlockModal(this.app, t, () => {
			setManagedBoundariesUnlocked(view, true);
			if (isManagedSectionEditorLivePreview(view)) {
				new Notice(t('editor.managedSection.switchToSource'));
			}
		}).open();
	}

	/**
	 * Whether the author means to take the guard off every note's section
	 * markers, asked by the settings switch and the palette's toggle alike.
	 */
	confirmBoundaryProtectionOff(): Promise<boolean> {
		return confirmBoundaryProtectionOff(this.app, this.globalT);
	}

	private async toggleManagedBoundaryProtection(): Promise<void> {
		const enabled = !this.settings.protectManagedBoundaries;
		if (!enabled && !(await this.confirmBoundaryProtectionOff())) return;
		this.settings.protectManagedBoundaries = enabled;
		await this.saveSettings();
		await this.handleSettingsChanged('protectManagedBoundaries');
		new Notice(
			this.globalT(
				enabled
					? 'commands.boundaryProtectionEnabled'
					: 'commands.boundaryProtectionDisabled',
			),
		);
	}

	private async toggleReducedAnimations(): Promise<void> {
		const enabled = !this.settings.reduceMotion;
		this.settings.reduceMotion = enabled;
		await this.saveSettings();
		await this.handleSettingsChanged('reduceMotion');
		new Notice(
			this.globalT(
				enabled
					? 'commands.reducedAnimationsEnabled'
					: 'commands.reducedAnimationsDisabled',
			),
		);
	}

	private async toggleScrollbars(): Promise<void> {
		const hidden = !this.settings.hideScrollbars;
		this.settings.hideScrollbars = hidden;
		await this.saveSettings();
		await this.handleSettingsChanged('hideScrollbars');
		new Notice(
			this.globalT(hidden ? 'commands.scrollbarsHidden' : 'commands.scrollbarsShown'),
		);
	}

	private async toggleTooltips(): Promise<void> {
		const hidden = !this.settings.hideTooltips;
		this.settings.hideTooltips = hidden;
		await this.saveSettings();
		await this.handleSettingsChanged('hideTooltips');
		new Notice(
			this.globalT(hidden ? 'commands.tooltipsHidden' : 'commands.tooltipsShown'),
		);
	}

	/**
	 * The two dashboard settings an author changes while looking at what they
	 * govern: whether a row says how far along its note is, and whether a name
	 * typed into a field opens the new note's form. Both are on the settings
	 * page as well; from the palette they are one keystroke from the table or
	 * the form itself.
	 */
	private async toggleTableProgressStatus(): Promise<void> {
		const shown = !this.settings.showTableProgressStatus;
		this.settings.showTableProgressStatus = shown;
		await this.saveSettings();
		await this.handleSettingsChanged('showTableProgressStatus');
		new Notice(
			this.globalT(
				shown
					? 'commands.tableProgressStatusShown'
					: 'commands.tableProgressStatusHidden',
			),
		);
	}

	/**
	 * The derived cards come and go from the palette; the boards repaint on
	 * their own channel, since nothing but the board reads the setting.
	 */
	private async toggleDerivedTasks(): Promise<void> {
		const shown = !this.settings.showDerivedTasks;
		this.settings.showDerivedTasks = shown;
		await this.saveSettings();
		this.taskBell.ring();
		new Notice(
			this.globalT(shown ? 'commands.derivedTasksShown' : 'commands.derivedTasksHidden'),
		);
	}

	private async toggleTableActionsColumn(): Promise<void> {
		const shown = !this.settings.showTableActionsColumn;
		this.settings.showTableActionsColumn = shown;
		await this.saveSettings();
		await this.handleSettingsChanged('showTableActionsColumn');
		new Notice(
			this.globalT(
				shown
					? 'commands.tableActionsColumnShown'
					: 'commands.tableActionsColumnHidden',
			),
		);
	}

	private async toggleFreeformMode(): Promise<void> {
		const enabled = !this.settings.freeformMode;
		this.settings.freeformMode = enabled;
		await this.saveSettings();
		await this.handleSettingsChanged('freeformMode');
		new Notice(
			this.globalT(
				enabled
					? 'commands.freeformModeEnabled'
					: 'commands.freeformModeDisabled',
			),
		);
	}

	private async toggleUntimedTracking(): Promise<void> {
		const enabled = !this.settings.sessionTrackUntimedWords;
		this.settings.sessionTrackUntimedWords = enabled;
		await this.saveSettings();
		await this.handleSettingsChanged('sessionTrackUntimedWords');
		new Notice(
			this.globalT(
				enabled
					? 'commands.untimedTrackingEnabled'
					: 'commands.untimedTrackingDisabled',
			),
		);
	}

	private async toggleCreateFromField(): Promise<void> {
		const opensForm = this.settings.createFromField !== 'form';
		this.settings.createFromField = opensForm ? 'form' : 'now';
		await this.saveSettings();
		await this.handleSettingsChanged('createFromField');
		new Notice(
			this.globalT(
				opensForm
					? 'commands.createFromFieldForm'
					: 'commands.createFromFieldNow',
			),
		);
	}

	private async toggleNotesBesideDashboard(): Promise<void> {
		const enabled = !this.settings.openLongTextInSplit;
		this.settings.openLongTextInSplit = enabled;
		await this.saveSettings();
		await this.handleSettingsChanged('openLongTextInSplit');
		new Notice(
			this.globalT(
				enabled
					? 'commands.notesBesideDashboardEnabled'
					: 'commands.notesBesideDashboardDisabled',
			),
		);
	}

	/**
	 * The two things a manuscript note's header can carry, each turned on and
	 * off from the palette as well as from the settings page. Both are things an
	 * author wants while checking a manuscript over and not while writing in it,
	 * which is a reason to reach them without leaving the page they are on.
	 */
	private async toggleManuscriptHeader(
		key: 'showManuscriptPath' | 'showManuscriptSequence',
	): Promise<void> {
		const shown = !this.settings[key];
		this.settings[key] = shown;
		await this.saveSettings();
		await this.handleSettingsChanged(key);
		const said =
			key === 'showManuscriptPath'
				? shown
					? 'commands.manuscriptPathShown'
					: 'commands.manuscriptPathHidden'
				: shown
					? 'commands.manuscriptSequenceShown'
					: 'commands.manuscriptSequenceHidden';
		new Notice(this.globalT(said));
	}

	/**
	 * Shows or hides the wheel of chapters in the streams' left margin, from
	 * the stream's toolbar or the palette. One switch for every stream, as
	 * the writing modes are: it is how the author reads, not which book.
	 */
	async toggleManuscriptContents(): Promise<void> {
		const shown = !this.settings.showManuscriptContents;
		this.settings.showManuscriptContents = shown;
		await this.saveSettings();
		await this.handleSettingsChanged('showManuscriptContents');
		new Notice(
			this.globalT(
				shown
					? 'commands.manuscriptContentsShown'
					: 'commands.manuscriptContentsHidden',
			),
		);
	}

	private editorLocale(content: string): ProjectLanguage {
		return resolveManagedSectionLocale({
			uiLocale: this.settings.uiLocale,
			obsidianLocale: moment.locale(),
			fallbackProjectLocale:
				this.currentProjectLocale ?? this.resolvedDefaultProjectLocale(),
			content,
			projectLocalesById: this.projectLocalesById,
		});
	}

	/**
	 * Opens the manuscript of a project, reusing the stream already showing it
	 * rather than stacking another tab of the same book.
	 */
	async openManuscriptStream(
		projectPath: string,
		anchorPath: string | null = null,
	): Promise<void> {
		const open = this.app.workspace
			.getLeavesOfType(MANUSCRIPT_VIEW_TYPE)
			.find((leaf) => leaf.getViewState().state?.projectPath === projectPath);
		// A caller that names a note means that note. One that does not — the
		// ribbon, or a right-click on something in the project that is not part of
		// the manuscript — means the manuscript, and nowhere in particular.
		//
		// A stream being opened has to start somewhere, and where the author was
		// last writing is the best guess available. A stream already on screen is
		// already somewhere, and that somewhere is where the author left it: the
		// guess is then not an answer to anything, and acting on it carries them
		// off to a chapter they did not ask for.
		const anchor =
			anchorPath ??
			(open === undefined ? this.rememberedManuscriptNote(projectPath) : null);
		const leaf = open ?? this.manuscriptLeaf();
		if (open === undefined) {
			await leaf.setViewState({
				type: MANUSCRIPT_VIEW_TYPE,
				active: true,
				state: { projectPath, anchorPath: anchor },
			});
		}
		await leaf.loadIfDeferred();
		// The jump measures the stream's layout, so show a reused tab before
		// scrolling: a hidden tab reports zero offsets and loses the move.
		this.app.workspace.setActiveLeaf(leaf, { focus: true });
		await this.app.workspace.revealLeaf(leaf);
		// A stream already on screen is never handed a new view state, so the note
		// that was asked for has to be given to it directly. Without this, opening
		// the manuscript at a note only ever worked the first time.
		if (
			open !== undefined &&
			anchor !== null &&
			leaf.view instanceof SnowflakeManuscriptView
		) {
			await leaf.view.revealSegment(anchor);
		}
	}

	/** Where a project's defaults for a view of the board are kept: the scene view's under the key every build has read, the others' under it by view. */
	private corkboardPreferenceKey(projectId: string, view?: CorkboardView): string {
		return view === undefined || view === CORKBOARD_SCENE_VIEW
			? `${CORKBOARD_PREFERENCES_KEY}:${projectId}`
			: `${CORKBOARD_PREFERENCES_KEY}:${projectId}:${view}`;
	}

	private corkboardPreferences(projectId: string, view?: CorkboardView): Partial<CorkboardPreferences> {
		return readCorkboardPreferences(
			this.app.loadLocalStorage(this.corkboardPreferenceKey(projectId, view)) as unknown,
		);
	}

	private rememberCorkboardPreferences(projectId: string, changes: Partial<CorkboardPreferences>, onlyIfMissing = false, view?: CorkboardView): void {
		const key = this.corkboardPreferenceKey(projectId, view);
		const raw: unknown = this.app.loadLocalStorage(key);
		const saved = typeof raw === 'object' && raw !== null && !Array.isArray(raw)
			? raw as Record<string, unknown> : {};
		const patch = Object.fromEntries(Object.entries(readCorkboardPreferences(changes))
			.filter(([name]) => !onlyIfMissing || !Object.prototype.hasOwnProperty.call(saved, name)));
		if (Object.entries(patch).every(([name, value]) => saved[name] === value)) return;
		// Only the changed supported fields belong to this version. Preserve
		// values another version understands until the author changes that field.
		this.app.saveLocalStorage(key, { ...saved, ...patch });
	}

	/**
	 * Whether the visualization workspace is offered here: a project is
	 * open, and the screen is not a phone's. A phone's screen leaves the
	 * boards no room worth exploring, and the dashboard's tables carry the
	 * scenes and the characters there; a tablet keeps the workspace whole.
	 * Every door follows this: the commands, the ribbon action, and the
	 * dashboard's buttons, menu row and hint.
	 */
	private workspaceOffered(): boolean {
		return this.settings.recentProjectPath !== null && !isPhoneBody(this.app.workspace.containerEl.doc);
	}

	async openStoryStructure(
		visualization?: StoryStructureVisualization,
		options: { newTab?: boolean; projectPath?: string | null; corkboardView?: CorkboardView } = {},
	): Promise<void> {
		const projectPath = options.projectPath === undefined
			? this.settings.recentProjectPath
			: options.projectPath;
		const candidates =
			options.newTab === true
				? []
				: this.app.workspace
						.getLeavesOfType(STORY_STRUCTURE_VIEW_TYPE)
						.filter((leaf) => leaf.getRoot() === this.app.workspace.rootSplit);
		// A pre-project-state workspace may still be deferred on upgrade. Give
		// it an owner before loading it, preserving its visualization settings.
		const existing = candidates.find((leaf) => leaf.getViewState().state?.projectPath === projectPath) ??
			candidates.find((leaf) => leaf.getViewState().state?.projectPath === undefined);
		const leaf = existing ?? this.app.workspace.getLeaf('tab');
		const saved = existing?.getViewState();
		if (saved === undefined || saved.state?.projectPath === undefined) {
			// A corkboard view asked for rides in the state a fresh tab starts from.
			const board = saved?.state?.corkboard;
			const corkboard =
				options.corkboardView === undefined
					? {}
					: {
							corkboard: {
								...(typeof board === 'object' && board !== null ? (board as Record<string, unknown>) : {}),
								view: options.corkboardView,
							},
						};
			await leaf.setViewState({
				...saved,
				type: STORY_STRUCTURE_VIEW_TYPE,
				active: true,
				state: {
					...saved?.state,
					projectPath,
					visualization: visualization ?? saved?.state?.visualization ?? DEFAULT_STORY_STRUCTURE_VISUALIZATION,
					...corkboard,
				},
			});
		}
		await leaf.loadIfDeferred();
		if (leaf.view instanceof SnowflakeStoryStructureView) {
			if (existing !== undefined && visualization !== undefined) {
				leaf.view.showVisualization(visualization);
			}
			if (options.corkboardView !== undefined) {
				leaf.view.showCorkboardView(options.corkboardView);
			}
		}
		this.app.workspace.setActiveLeaf(leaf, { focus: true });
		await this.app.workspace.revealLeaf(leaf);
	}

	/** The note this project was last written in, when it is still there. */
	private rememberedManuscriptNote(projectPath: string): string | null {
		const projectId = this.projectIdOfPath(projectPath);
		return projectId === null ? null : this.lastManuscriptNote(projectId)?.path ?? null;
	}

	/**
	 * Where a manuscript goes: the pane long-form notes already open in, beside
	 * the dashboard rather than on top of it.
	 *
	 * A manuscript is the longest-form note a project has, so it belongs in the
	 * companion pane with the rest and not in a column of its own. The routing
	 * that decides which pane that is is the same one notes use; only finding a
	 * stream that is already open is handled by the caller, because a stream is
	 * not a file and has no path for the router to match on.
	 */
	private manuscriptLeaf(): WorkspaceLeaf {
		const route = routeNotePane<WorkspaceLeaf, NotePane>({
			// Nothing to match: the open case never reaches here.
			targetPath: '',
			targetProjectId: null,
			dashboardViewType: DASHBOARD_VIEW_TYPE,
			leaves: this.workspaceLeafSnapshots(),
			notePane: this.notePane,
			activeLeaf: this.app.workspace.getMostRecentLeaf(
				this.app.workspace.rootSplit,
			),
			preferSplit: this.settings.openLongTextInSplit,
			canSplit: this.canSplitWorkspace(),
		});
		switch (route.kind) {
			case 'pane': {
				// A new tab opens next to the active leaf, so aim at the pane first.
				this.app.workspace.setActiveLeaf(route.anchor, { focus: false });
				return this.claimNotePane(this.app.workspace.getLeaf('tab'));
			}
			case 'split':
				return this.claimNotePane(
					this.app.workspace.createLeafBySplit(route.source, 'vertical'),
				);
			case 'reveal':
			case 'tab':
				return this.app.workspace.getLeaf('tab');
		}
	}

	private claimNotePane(leaf: WorkspaceLeaf): WorkspaceLeaf {
		this.notePane = leaf.parent;
		return leaf;
	}

	private activeManuscriptView(): SnowflakeManuscriptView | null {
		return this.app.workspace.getActiveViewOfType(SnowflakeManuscriptView);
	}

	/**
	 * The manuscript of the project in hand. Anchored on the note in front of
	 * the author when that note is part of it, so a stream opened from a chapter
	 * opens at that chapter rather than at the front of the book.
	 */
	private async openCurrentManuscript(): Promise<void> {
		const project = await this.resolveProject(null);
		if (project === null) {
			new Notice(this.projectT('messages.noCurrentProject'));
			return;
		}
		const active = this.app.workspace.getActiveFile();
		const segments = await this.projects.manuscript.listSegments(project);
		const anchor =
			segments.find((segment) => segment.path === active?.path)?.path ?? null;
		await this.openManuscriptStream(project.projectFile, anchor);
	}

	/**
	 * The manuscript note this project was last worked in, when it is still
	 * there. Answered from the file rather than from the manuscript, so the
	 * dashboard does not read a whole novel to draw one line.
	 */
	private lastManuscriptNote(
		projectId: string,
	): { path: string; title: string } | null {
		const path = this.settings.recentManuscriptNotes[projectId];
		if (path === undefined) return null;
		const file = this.app.vault.getFileByPath(path);
		return file === null ? null : { path, title: file.basename };
	}

	rememberManuscriptNote(projectId: string, path: string): void {
		if (this.settings.recentManuscriptNotes[projectId] === path) return;
		this.settings.recentManuscriptNotes = {
			...this.settings.recentManuscriptNotes,
			[projectId]: path,
		};
		void this.saveSettings();
		// Step 10 offers this note as the way back in, so it has to be the note
		// the author is actually in rather than the one they were in when the
		// dashboard last happened to be redrawn.
		this.scheduleRefresh();
	}

	/**
	 * Joins a note with the one after it, once the author has said so. With
	 * numbering on and the note going numbered, the dialog also asks whether
	 * the numbered notes after it close the gap -- the mirror of the move up
	 * an inserted note asks for -- and those renames are settled before
	 * anything is joined, so a name that cannot be taken refuses the whole
	 * merge with nothing done. Resolves false when the author declined, or
	 * there was nothing after the note to join.
	 */
	async mergeManuscriptSegments(
		projectPath: string,
		path: string,
		onAgreed?: SegmentNamed,
	): Promise<boolean> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return false;
		const t = (key: string, vars?: Record<string, string | number>): string =>
			this.translateForProject(project.locale, key, vars);
		// Read from the notes as they stand on disk, as the naming form reads
		// them, so the pair and the notes after them are the ones the merge
		// will find.
		const segments = await this.projects.manuscript.listSegmentsFromFiles(project);
		const target = normalizePath(path);
		const at = segments.findIndex((segment) => segment.path === target);
		const kept = segments[at];
		const removed = segments[at + 1];
		if (kept === undefined || removed === undefined) return false;
		const proposal = this.chapterRemovalProposal(segments, at + 1);
		// The heading the note going opens with would stand in the middle of
		// the note it joins, so the dialog asks whether it goes.
		const naming = await this.projects.manuscript.mergeNaming(removed.path);
		const choice = await confirmSegmentMerge(this.app, t, {
			kept: kept.title,
			removed: removed.title,
			followers: proposal?.followers.length ?? 0,
			heading:
				naming.heading === null
					? null
					: { text: naming.heading, matches: naming.matches },
		});
		if (choice === null) return false;
		await onAgreed?.();
		const renames =
			choice.renumber && proposal !== null ? followerRenames(proposal) : [];
		let merged: { renumbered: SegmentRenameOutcome };
		try {
			merged = await this.projects.mergeManuscriptSegments(
				projectPath,
				path,
				renames,
				{ dropHeading: choice.heading },
			);
		} catch (error) {
			throw this.renumberError(error, t);
		}
		this.followMergedNote(projectPath, path);
		this.noticeRenumbered(merged.renumbered, t);
		return true;
	}

	/**
	 * Gives one manuscript note a new name, once the author has settled on
	 * it in the rename form: the file, and its first heading too where the
	 * form's switch says so. `onAgreed` runs between the answer and the
	 * rename, as it does for a merge. A name already taken is said in the
	 * form's own notice and the form stays, so the author can change it or
	 * step back. Resolves to where the note went, or to null when the form
	 * was closed with nothing renamed.
	 */
	async renameManuscriptSegment(
		projectPath: string,
		path: string,
		onAgreed?: SegmentNamed,
	): Promise<{ from: string; to: string } | null> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return null;
		const t = (key: string, vars?: Record<string, string | number>): string =>
			this.translateForProject(project.locale, key, vars);
		const naming = await this.projects.manuscript.segmentNaming(path);
		return promptForSegmentRename(
			this.app,
			t,
			naming,
			async ({ title, heading }) => {
				await onAgreed?.();
				try {
					return await this.projects.renameManuscriptSegment(
						projectPath,
						path,
						title,
						{ heading },
					);
				} catch (error) {
					throw error instanceof PathConflictError
						? new Error(
								t('errors.renameConflict', { name: fileStem(error.path) }),
							)
						: error;
				}
			},
		);
	}

	/**
	 * Deletes one manuscript note, once the author has said so: its file
	 * goes to the trash, as it does from the file explorer. With numbering
	 * on and the note going numbered, the dialog also asks whether the
	 * numbered notes after it close the gap, as the merge dialog asks.
	 * `onAgreed` is told which notes that would rename before any of it is
	 * done. Resolves to the notes renamed, or to null when the author
	 * declined.
	 */
	async deleteManuscriptSegment(
		projectPath: string,
		path: string,
		onAgreed?: SegmentRemoving,
	): Promise<readonly { from: string; to: string }[] | null> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return null;
		const t = (key: string, vars?: Record<string, string | number>): string =>
			this.translateForProject(project.locale, key, vars);
		const segments = await this.projects.manuscript.listSegmentsFromFiles(project);
		const target = normalizePath(path);
		const at = segments.findIndex((segment) => segment.path === target);
		const going = segments[at];
		if (going === undefined) return null;
		const proposal = this.chapterRemovalProposal(segments, at);
		const choice = await confirmSegmentDelete(this.app, t, {
			name: going.title,
			followers: proposal?.followers.length ?? 0,
		});
		if (choice === null) return null;
		const renames =
			choice.renumber && proposal !== null ? followerRenames(proposal) : [];
		await onAgreed?.(renames.map((rename) => rename.path));
		let deleted: { neighbour: string | null; renumbered: SegmentRenameOutcome };
		try {
			deleted = await this.projects.deleteManuscriptSegment(
				projectPath,
				path,
				renames,
			);
		} catch (error) {
			throw this.renumberError(error, t);
		}
		// The way back in that step 10 offers moves to the note beside the
		// one that went, as a merge moves it to the note that absorbed it.
		if (deleted.neighbour !== null) {
			this.followMergedNote(projectPath, deleted.neighbour);
		}
		new Notice(t('messages.entityDeleted'));
		this.noticeRenumbered(deleted.renumbered, t);
		return deleted.renumbered.renamed;
	}

	/**
	 * Moves the note step 10 offers as the way back in onto the note that
	 * absorbed it.
	 *
	 * "You were last writing in" is answered from the file, so a note that has
	 * been merged away answers nothing at all: the line goes, and it takes the
	 * way back into the manuscript with it. The words have not gone anywhere
	 * though — they are in the note they were joined to, and that is the note to
	 * offer. `mergeManuscriptSegments` repoints the project's own draft link for
	 * the same reason; this is the same repair on the one pointer that lives in
	 * settings rather than in frontmatter.
	 */
	private followMergedNote(projectPath: string, kept: string): void {
		const projectId = this.projectIdOfPath(projectPath);
		if (projectId === null) return;
		const offered = this.settings.recentManuscriptNotes[projectId];
		// Only when the note that went is the note being offered. Any other note
		// still on disk is still where the author was last writing.
		if (offered === undefined) return;
		if (this.app.vault.getFileByPath(offered) !== null) return;
		this.rememberManuscriptNote(projectId, kept);
	}

	manuscriptWindowSettings(): ManuscriptWindowSettings {
		return {
			before: this.settings.manuscriptWindow,
			after: this.settings.manuscriptWindow,
			showPath: this.settings.showManuscriptPath,
			showSequence: this.settings.showManuscriptSequence,
			contents: this.settings.showManuscriptContents,
			typewriter: this.settings.manuscriptTypewriter,
			focusLevel: this.effectiveFocusLevel(),
			autoPairBrackets: this.settings.manuscriptAutoPairBrackets,
			autoPairMarkdown: this.settings.manuscriptAutoPairMarkdown,
			enterParagraph: this.settings.manuscriptEnterParagraph,
			recentFonts: this.settings.manuscriptRecentFonts,
			presentation: this.manuscriptPresentation(),
			mentionHighlight: this.settings.manuscriptMentionHighlight,
			sensitiveHighlight: this.settings.sensitiveHighlight,
			customHighlights: this.settings.customHighlightsEnabled,
			milestones: {
				enabled: this.settings.manuscriptMilestones,
				mode: this.settings.manuscriptMilestoneMode,
				interval: this.settings.manuscriptMilestoneInterval,
				count: this.writingCountOptions(),
			},
		};
	}

	/** How the manuscript page is dressed, from the settings that dress it. */
	manuscriptPresentation(): ManuscriptPresentation {
		return {
			fontFamily: this.settings.manuscriptFontFamily,
			fontSize: this.settings.manuscriptFontSize,
			lineHeight: this.settings.manuscriptLineHeight,
			contentWidth: this.settings.manuscriptContentWidth,
			paragraphSpacing: this.settings.manuscriptParagraphSpacing,
			firstLineIndent: this.settings.manuscriptFirstLineIndent,
			titleAlign: this.settings.manuscriptTitleAlign,
			textAlign: this.settings.manuscriptTextAlign,
			hyphenation: this.settings.manuscriptHyphenation,
			tintLight: this.settings.manuscriptTintLight,
			tintDark: this.settings.manuscriptTintDark,
			guide: this.settings.manuscriptGuide,
		};
	}

	/**
	 * The page's dress, changed from a stream's own popover: each value held
	 * to its range exactly as the settings page holds it, saved once, and
	 * announced key by key so every open stream hears of it.
	 */
	async setManuscriptPresentation(
		patch: Partial<ManuscriptPresentation>,
	): Promise<void> {
		const changed: string[] = [];
		const keep = <K extends keyof SnowflakeSettings>(
			key: K,
			value: SnowflakeSettings[K],
		): void => {
			if (this.settings[key] === value) return;
			this.settings[key] = value;
			changed.push(key);
		};
		if (patch.fontFamily !== undefined) {
			keep('manuscriptFontFamily', sanitizeFontFamily(patch.fontFamily));
			// The face goes to the top of the picker's list, which is a note of
			// what was used rather than a change of dress: saved with the rest,
			// announced to nobody.
			this.settings.manuscriptRecentFonts = rememberFontFamily(
				this.settings.manuscriptRecentFonts,
				this.settings.manuscriptFontFamily,
			);
		}
		if (patch.fontSize !== undefined) {
			keep('manuscriptFontSize', sanitizeFontSize(patch.fontSize));
		}
		if (patch.lineHeight !== undefined) {
			keep('manuscriptLineHeight', sanitizeLineHeight(patch.lineHeight));
		}
		if (patch.contentWidth !== undefined) {
			keep('manuscriptContentWidth', sanitizeContentWidth(patch.contentWidth));
		}
		if (patch.paragraphSpacing !== undefined) {
			keep(
				'manuscriptParagraphSpacing',
				sanitizeParagraphSpacing(patch.paragraphSpacing),
			);
		}
		if (patch.firstLineIndent !== undefined) {
			keep(
				'manuscriptFirstLineIndent',
				sanitizeFirstLineIndent(patch.firstLineIndent),
			);
		}
		if (patch.titleAlign !== undefined) {
			keep('manuscriptTitleAlign', sanitizeTitleAlign(patch.titleAlign));
		}
		if (patch.textAlign !== undefined) {
			keep('manuscriptTextAlign', sanitizeTextAlign(patch.textAlign));
		}
		if (patch.hyphenation !== undefined) {
			keep('manuscriptHyphenation', sanitizeHyphenation(patch.hyphenation));
		}
		if (patch.tintLight !== undefined) {
			keep('manuscriptTintLight', sanitizeTint(patch.tintLight));
		}
		if (patch.tintDark !== undefined) {
			keep('manuscriptTintDark', sanitizeTint(patch.tintDark));
		}
		if (patch.guide !== undefined) keep('manuscriptGuide', sanitizeGuide(patch.guide));
		if (changed.length === 0) {
			// Only the recent-font list moved, which nothing on the page shows.
			if (patch.fontFamily === undefined) return;
			this.saveSettingsSoon();
			return;
		}
		// The page first: it reads the settings in memory, and putting the write
		// ahead of it made every stop of a drag wait on the disk.
		for (const key of changed) await this.handleSettingsChanged(key);
		this.saveSettingsSoon();
	}

	async setManuscriptEnterParagraph(on: boolean): Promise<void> {
		if (this.settings.manuscriptEnterParagraph === on) return;
		this.settings.manuscriptEnterParagraph = on;
		await this.saveSettings();
		await this.handleSettingsChanged('manuscriptEnterParagraph');
	}

	async setManuscriptMentionHighlight(
		mode: MentionHighlightMode,
	): Promise<void> {
		if (this.settings.manuscriptMentionHighlight === mode) return;
		this.settings.manuscriptMentionHighlight = mode;
		await this.saveSettings();
		await this.handleSettingsChanged('manuscriptMentionHighlight');
	}

	async mentionIgnores(
		projectPath: string | null,
	): Promise<readonly MentionIgnore[]> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return [];
		return this.projects.mentionStore.readIgnores(project);
	}

	async addMentionIgnore(
		projectPath: string | null,
		rule: MentionIgnore,
	): Promise<void> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return;
		await this.projects.mentionStore.addIgnore(project, rule);
		this.applyManuscriptMentionMode();
	}

	async removeMentionIgnore(
		projectPath: string | null,
		rule: MentionIgnore,
	): Promise<void> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return;
		await this.projects.mentionStore.removeIgnore(project, rule);
		this.applyManuscriptMentionMode();
	}

	async manuscriptRevisions(
		projectPath: string | null,
	): Promise<readonly Revision[]> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return [];
		return this.projects.revisions.list(project);
	}

	async manuscriptForeshadowings(
		projectPath: string | null,
	): Promise<readonly Foreshadowing[]> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return [];
		return this.projects.foreshadowing.list(project);
	}

	/** The export as the settings describe it, the folder resolved. */
	private exportOptions(): ManuscriptExportOptions {
		return {
			folder:
				this.settings.exportFolder.length === 0
					? projectExportRoot(this.settings.projectRoot)
					: this.settings.exportFolder,
			format: this.settings.exportFormat,
			indent: this.settings.exportIndent,
			paragraphSpacing: this.settings.exportParagraphSpacing,
			layout: this.settings.exportManuscriptLayout,
			separator: this.settings.exportChapterSeparator,
			paper: this.settings.exportPaperSize,
			numbered: this.settings.exportNumberFiles,
			imageHeight: this.settings.exportImageHeight,
			watermark: this.settings.exportWatermark,
			author: this.settings.exportAuthor,
			watermarkStyle: exportWatermarkStyle(this.settings),
			pageNumbers: this.settings.exportPageNumbers,
		};
	}

	/**
	 * The look a dressed export wears: the typography as the page shows it
	 * now, measured in the main window at the moment a file is drawn.
	 */
	private exportLook(): ExportLook {
		return measureExportLook(
			this.app.workspace.containerEl.doc,
			this.manuscriptPresentation(),
		);
	}

	/**
	 * What draws the dressed formats for the export service. A PDF is
	 * printed by the desktop's own shell, asked for at each export, so a
	 * device that has none answers that it cannot. Its watermark is part
	 * of the sheet, and its author's line and its page numbers are the
	 * print's own footer, since nothing of a sheet can stand in a page's
	 * margin.
	 */
	private richExportPort(): RichExportPort {
		const print =
			(parts: DesktopShell) =>
			async (
				document: ExportDocument,
				paper: ExportPaper,
				marks: PageMarks,
			): Promise<ArrayBuffer> => {
				const look = this.exportLook();
				// The margin is said in inches, as the print reads it.
				const printed = await parts.printToPdf(
					exportSheet(document, look, paper, marks.watermark, marks.style),
					PAPER_SHEETS[paper].margin / 25.4,
					exportSheetFooter(marks, look, paper),
				);
				// No file is better than an empty one: the export says it failed.
				if (printed === null) throw new Error('The sheet could not be printed.');
				return printed;
			};
		const shell = (): DesktopShell | null => this.desktopParts();
		return {
			word: async (document, paper) => {
				const file = await docxFile(document, this.exportLook(), paper, deflateRaw);
				return file.buffer;
			},
			get pdf() {
				const parts = shell();
				return parts === null ? null : print(parts);
			},
			images: this.pictureDrawer(),
		};
	}

	/**
	 * What draws a note as pictures, the one drawer for the files an export
	 * writes and for the dialog that shows them first. A picture is drawn in
	 * the main window's own page, on any device: on one canvas where that
	 * device's canvas can hold it, and a strip at a time where it cannot,
	 * its file written by hand and squeezed by the platform's own stream.
	 */
	private pictureDrawer(): ImageDrawer {
		this.pictures ??= imageDrawer({
			doc: () => this.app.workspace.containerEl.doc,
			look: () => this.exportLook(),
			limits: () => (isMobileDevice() ? IMAGE_LIMITS.mobile : IMAGE_LIMITS.desktop),
			file: () => (isMobileDevice() ? IMAGE_FILE_LIMITS.mobile : IMAGE_FILE_LIMITS.desktop),
			squeezer: pngSqueezer,
		});
		return this.pictures;
	}

	private pictures: ImageDrawer | null = null;

	/**
	 * Shows the pictures an export would write, beside the choices that
	 * change them, and answers the export as the author chose it there.
	 * Null where they closed the dialog, and nothing is to be written. What
	 * they exported with is kept as the settings, so the page that sets
	 * them and the next export say the same. An export with nothing to
	 * draw is not asked about: it goes on, to be told so.
	 */
	private async chooseImageExport(
		project: ProjectSnapshot | null,
		scope: ManuscriptExportScope,
		options: ManuscriptExportOptions,
		t: (key: string, vars?: Record<string, string | number>) => string,
	): Promise<ManuscriptExportOptions | null> {
		let documents: ExportDocument[];
		try {
			documents = await this.projects.exporter.shown(project, scope, options);
		} catch {
			// A note that cannot be read is said by the export itself.
			return options;
		}
		if (documents.length === 0) return options;
		const choice = await previewImageExport(this.app, t, this.pictureDrawer(), {
			documents,
			choice: {
				imageHeight: options.imageHeight,
				pageNumbers: options.pageNumbers,
				watermark: options.watermark,
				author: options.author,
				watermarkStyle: options.watermarkStyle,
			},
		});
		if (choice === null) return null;
		const { settings } = this;
		const marked = this.keepExportMarks(choice);
		if (
			marked ||
			settings.exportImageHeight !== choice.imageHeight ||
			settings.exportPageNumbers !== choice.pageNumbers
		) {
			settings.exportImageHeight = choice.imageHeight;
			settings.exportPageNumbers = choice.pageNumbers;
			this.armSettingsSave();
		}
		return { ...options, ...choice };
	}

	/**
	 * Shows the pages an export to PDF would write, beside the choices that
	 * change them, and answers the export as the author chose it there, as
	 * the pictures' dialog does for pictures. A device with nothing to
	 * print with is not asked: the export goes on, to say that it cannot.
	 */
	private async choosePdfExport(
		project: ProjectSnapshot | null,
		scope: ManuscriptExportScope,
		options: ManuscriptExportOptions,
		t: (key: string, vars?: Record<string, string | number>) => string,
	): Promise<ManuscriptExportOptions | null> {
		const print = this.richExportPort().pdf;
		if (print === null) return options;
		let documents: ExportDocument[];
		try {
			documents = await this.projects.exporter.shown(project, scope, options);
		} catch {
			// A note that cannot be read is said by the export itself.
			return options;
		}
		if (documents.length === 0) return options;
		const choice = await previewPdfExport(
			this.app,
			t,
			{ print, read: readPdf },
			{
				documents,
				choice: {
					paper: options.paper,
					pageNumbers: options.pageNumbers,
					watermark: options.watermark,
					author: options.author,
					watermarkStyle: options.watermarkStyle,
				},
			},
		);
		if (choice === null) return null;
		const { settings } = this;
		const marked = this.keepExportMarks(choice);
		if (
			marked ||
			settings.exportPaperSize !== choice.paper ||
			settings.exportPageNumbers !== choice.pageNumbers
		) {
			settings.exportPaperSize = choice.paper;
			settings.exportPageNumbers = choice.pageNumbers;
			this.armSettingsSave();
		}
		return { ...options, ...choice };
	}

	/**
	 * Keeps the marks an export was made with as the settings, and answers
	 * whether any of them was another. Whoever calls saves.
	 */
	private keepExportMarks(choice: {
		watermark: string;
		author: string;
		watermarkStyle: WatermarkStyle;
	}): boolean {
		const { settings } = this;
		if (
			settings.exportWatermark === choice.watermark &&
			settings.exportAuthor === choice.author &&
			sameWatermarkStyle(exportWatermarkStyle(settings), choice.watermarkStyle)
		) {
			return false;
		}
		settings.exportWatermark = choice.watermark;
		settings.exportAuthor = choice.author;
		settings.exportWatermarkSize = choice.watermarkStyle.size;
		settings.exportWatermarkColor = choice.watermarkStyle.color;
		settings.exportWatermarkOpacity = choice.watermarkStyle.opacity;
		settings.exportWatermarkRotation = choice.watermarkStyle.rotation;
		settings.exportWatermarkDensity = choice.watermarkStyle.density;
		return true;
	}

	async exportManuscript(projectPath: string | null): Promise<void> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return;
		await this.runExport(project, { kind: 'manuscript' });
	}

	async exportManuscriptSegment(
		projectPath: string | null,
		path: string,
	): Promise<void> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return;
		await this.runExport(project, { kind: 'segment', path });
	}

	/**
	 * One note of the app's own as plain text, from the export button on
	 * the bar above it: under its project when it has one -- read-only or
	 * not, or the project whose draft it is -- and straight into the export
	 * folder when it has none. A note of no project names no project to keep
	 * out of, so its folder is kept out of every project the scan knows,
	 * where a file it wrote would be read as one of that project's notes.
	 */
	async exportNote(path: string): Promise<void> {
		await this.exportOutOfNote(path, () => ({ kind: 'segment', path }));
	}

	/** Words selected in a note, written as `exportNote` writes the note itself. */
	async exportPassage(path: string, text: string): Promise<void> {
		await this.exportOutOfNote(path, (locale) =>
			this.passageScope(locale, fileStem(path), text),
		);
	}

	/** Words selected in one note of the stream, written under its project. */
	async exportManuscriptPassage(
		projectPath: string | null,
		path: string,
		text: string,
	): Promise<void> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return;
		await this.runExport(project, this.passageScope(project.locale, fileStem(path), text));
	}

	/**
	 * Words selected in a box of the dashboard or of a dialog, written under
	 * the project they belong to and named after it, since no note holds them.
	 */
	async exportFieldPassage(projectPath: string | null, text: string): Promise<void> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return;
		await this.runExport(project, this.passageScope(project.locale, project.title, text));
	}

	/**
	 * A passage's file is named after where its words came from, marked as an
	 * excerpt and numbered, so a second excerpt from the same place is kept
	 * beside the first rather than written over it.
	 */
	private passageScope(
		locale: ProjectLanguage | null,
		name: string,
		text: string,
	): ManuscriptExportScope {
		return {
			kind: 'passage',
			name: (number) =>
				this.translateForProject(locale, 'manuscript.menu.passageFile', { name, number }),
			text,
		};
	}

	/**
	 * An export out of one note: under the note's project when it has one, and
	 * straight into the export folder when it has none, as `exportNote` says.
	 */
	private async exportOutOfNote(
		path: string,
		scope: (locale: ProjectLanguage | null) => ManuscriptExportScope,
	): Promise<void> {
		const root = this.noteProjectRoot(path);
		if (root !== null) {
			const project = await this.resolveProject(root);
			if (project !== null) await this.runExport(project, scope(project.locale));
			return;
		}
		const folder = this.exportOptions().folder;
		const inside = [...this.knownProjectRoots].some(
			(rootPath) => rootPath.length > 0 && isPathAtOrBelow(folder, rootPath),
		);
		if (inside) {
			new Notice(
				this.translateForProject(null, 'errors.exportIntoProject', {
					path: normalizeProjectRoot(folder),
				}),
			);
			return;
		}
		await this.runExport(null, scope(null));
	}

	async manuscriptSegmentPlainText(
		projectPath: string | null,
		path: string,
	): Promise<string | null> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return null;
		return this.projects.exporter.segmentText(project, path, this.exportOptions());
	}

	/**
	 * Plans, asks once about the files that already stand and the images an
	 * earlier export left over, writes, and says where, in the project's
	 * language, or the plugin's own for a note of no project. A folder inside the project is refused before anything is
	 * planned, because a file written there would read as a note. A dressed
	 * file is drawn as it is written, which takes a moment, so a notice
	 * stands while it lasts.
	 */
	private async runExport(
		project: ProjectSnapshot | null,
		scope: ManuscriptExportScope,
	): Promise<void> {
		const t = (key: string, vars?: Record<string, string | number>): string =>
			this.translateForProject(project?.locale ?? null, key, vars);
		let options = this.exportOptions();
		// Pictures and the pages of a PDF are looked at before they are
		// written. Nothing is written unless the author says so in the
		// dialog that shows them.
		if (options.format === 'png') {
			const chosen = await this.chooseImageExport(project, scope, options, t);
			if (chosen === null) return;
			options = chosen;
		} else if (options.format === 'pdf') {
			const chosen = await this.choosePdfExport(project, scope, options, t);
			if (chosen === null) return;
			options = chosen;
		}
		let plan: ManuscriptExportPlan;
		try {
			plan = await this.projects.exporter.plan(project, scope, options);
		} catch (error) {
			if (error instanceof ExportIntoManuscriptError) {
				new Notice(t('errors.exportIntoManuscript', { path: error.path }));
				return;
			}
			if (error instanceof ExportOverSourceError) {
				new Notice(t('errors.exportOverSource', { path: error.path }));
				return;
			}
			if (error instanceof ExportFormatUnavailableError) {
				new Notice(t('errors.exportFormatUnavailable'));
				return;
			}
			// Pictures are counted while the files are planned, which lays
			// each note out, so a page that cannot do that is said here.
			if (options.format === 'png') {
				console.error('Snowflake: an export could not be laid out', error);
				new Notice(t('errors.exportFailed'));
				return;
			}
			throw error;
		}
		if (plan.targets.length === 0) {
			new Notice(t('messages.exportNothing'));
			return;
		}
		// A file that stands is written over, and an image an earlier export
		// left that this one does not write goes to the trash. Both are asked
		// about first, in the one dialog.
		const standing = plan.targets.filter((target) => target.exists);
		if (standing.length > 0 || plan.leftover.length > 0) {
			const agreed = await confirmExportReplace(
				this.app,
				t,
				standing.map((target) => target.path),
				plan.leftover,
			);
			if (!agreed) return;
		}
		const drawing = plan.targets.some((target) => 'render' in target)
			? new Notice(t('messages.exporting'), 0)
			: null;
		let written: string[];
		try {
			written = await this.projects.exporter.write(plan);
		} catch (error) {
			// A file that could not be drawn is said, and not left as a
			// notice that never goes away.
			if (drawing === null) throw error;
			console.error('Snowflake: an export could not be drawn', error);
			new Notice(t('errors.exportFailed'));
			return;
		} finally {
			drawing?.hide();
		}
		const first = written[0] ?? '';
		new Notice(
			written.length === 1
				? t('messages.exported', { path: first })
				: t('messages.exportedMany', {
						count: written.length,
						folder: first.slice(0, Math.max(0, first.lastIndexOf('/'))),
					}),
		);
	}

	/**
	 * One view of a workspace written as an Obsidian canvas beside the
	 * workspace's own file: planned, asked about once where a different
	 * canvas already stands at its path, written, said where, and opened. A
	 * canvas that says the same already is left as it is, said to be so, and
	 * opened all the same: the press means "take me to it".
	 * A project that cannot be written is told so, and a view that has gone
	 * is nothing to export. The three workspace bridges share it, as the
	 * manuscript's export buttons share `runExport`.
	 */
	private async runCanvasExport(
		projectPath: string | null,
		plan: (project: ProjectSnapshot, words: CanvasExportWords) => Promise<CanvasExportPlan>,
	): Promise<void> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return;
		const t = (key: string, vars?: Record<string, string | number>): string =>
			this.translateForProject(project.locale, key, vars);
		if (project.readOnly) {
			new Notice(t('errors.readOnly'));
			return;
		}
		const planned = await plan(project, this.canvasExportWords(t));
		if (planned.kind === 'absent') {
			new Notice(t('messages.exportNothing'));
			return;
		}
		if (planned.exists && planned.unchanged) {
			new Notice(t('messages.canvasUpToDate', { path: planned.path }));
			await this.openManagedFile(planned.path);
			return;
		}
		if (planned.exists) {
			const agreed = await confirmExportReplace(this.app, t, [planned.path]);
			if (!agreed) return;
		}
		// Noted as a write on its way from here, the question once answered:
		// the board that asked is not held for the answer, and notes nothing.
		await writeUnderWay(this.projects.canvasExporter.write(planned));
		new Notice(t('messages.exported', { path: planned.path }));
		await this.openManagedFile(planned.path);
	}

	/** The words a canvas carries that no author wrote, said in the project's language as the workspaces say them. */
	private canvasExportWords(
		t: (key: string, vars?: Record<string, string | number>) => string,
	): CanvasExportWords {
		return {
			missing: (of, kind) => missingResourceWord(of, kind, t),
			lastSeen: (name) => t('freeformCanvas.missing.lastSeen', { name }),
			recordKind: (type) => t(`freeformCanvas.type.${type}`),
			missingScene: t('timeline.scene.missing'),
			missingTime: t('timeline.time.missing'),
			untitledBeat: t('beatSheet.beat.unnamed'),
			actTitle: (number, label) => actTitle(t, number, label),
		};
	}

	async manuscriptSegmentTotals(
		projectPath: string | null,
	): Promise<ReadonlyMap<string, number>> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return new Map();
		const win = this.app.workspace.containerEl.win;
		return this.projects.writingCount.countManuscriptTotals(
			project,
			this.writingCountOptions(),
			() =>
				new Promise((resolve) => {
					win.setTimeout(resolve, 0);
				}),
		);
	}

	/**
	 * The gate every revision mutation passes. A project that will not resolve
	 * -- its folder renamed or gone while a stream still stands open on it --
	 * and a project the plugin may not write to both answer null here, so a
	 * mutation refuses rather than quietly doing nothing: the card in the
	 * margin and the row in the table each decide what to show on what they
	 * are told back.
	 */
	private async writableProject(
		projectPath: string | null,
	): Promise<ProjectSnapshot | null> {
		const project = await this.fetchedForChange(this.resolveProject(projectPath));
		if (project === null || project.readOnly) return null;
		return project;
	}

	/**
	 * One mutation of a margin record -- a revision or a foreshadowing --
	 * through the gate and out to every view: `work` says what changed, and
	 * only a change is announced. Null from the gate is a refusal, answered
	 * as false without touching the store.
	 */
	private async mutateMarginRecords<T>(
		projectPath: string | null,
		work: (project: ProjectSnapshot) => Promise<{ result: T; changed: boolean }>,
		refused: T,
	): Promise<T> {
		// The change is noted as a write on its way. The reading that follows
		// it is not: a quit waits for what must reach the disk and no longer.
		const outcome = await writeUnderWay(
			(async () => {
				const project = await this.writableProject(projectPath);
				return project === null ? null : work(project);
			})(),
		);
		if (outcome === null) return refused;
		if (outcome.changed) await this.announceMarginRecordsChanged();
		return outcome.result;
	}

	/**
	 * One sticky-note mutation through the writable gate and out to every
	 * surface. Null from the gate is a refusal, answered as false without
	 * touching the file; the surfaces decide what to show on what they are
	 * told back.
	 */
	private async mutateStickyNote(
		projectPath: string | null,
		work: (project: ProjectSnapshot) => Promise<void>,
	): Promise<boolean> {
		const took = await writeUnderWay(
			(async () => {
				const project = await this.writableProject(projectPath);
				if (project === null) return false;
				await work(project);
				return true;
			})(),
		);
		if (took) this.stickyNoteHub.notify();
		return took;
	}

	private async createStickyNote(
		projectPath: string | null,
		color: StickyNoteColor = DEFAULT_STICKY_NOTE_COLOR,
		body = '',
	): Promise<StickyNoteRecord | null> {
		const project = await this.writableProject(projectPath);
		if (project === null) return null;
		const note = await this.projects.stickyNotes.create(
			project,
			color,
			undefined,
			undefined,
			body,
		);
		this.stickyNoteHub.notify();
		return note;
	}

	/**
	 * A sticky note holding words selected in the manuscript or a note, made
	 * in that note's project. It floats in the author's window as a new one
	 * does where that project is the current one, the only one whose notes
	 * float; elsewhere a notice says where it went.
	 */
	async addStickyNoteFromText(projectPath: string | null, text: string): Promise<void> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return;
		const t = (key: string, vars?: Record<string, string | number>): string =>
			this.translateForProject(project.locale, key, vars);
		if (project.readOnly) {
			new Notice(t('errors.readOnly'));
			return;
		}
		const note = await this.createStickyNote(
			project.projectFile,
			DEFAULT_STICKY_NOTE_COLOR,
			text,
		);
		if (note === null) {
			new Notice(t('stickyNotes.refused'));
			return;
		}
		if (this.settings.recentProjectPath !== project.projectFile) {
			new Notice(t('manuscript.menu.stickyNoteAdded', { project: project.title }));
			return;
		}
		await this.floatStickyNote(
			note.id,
			this.app.workspace.containerEl.win.activeWindow,
			{ mode: 'editing', focus: true },
		);
	}

	/**
	 * A sticky note's body, written under the revision its editor holds. A
	 * file that moved on meanwhile says so in the author's own words rather
	 * than the repository's, as the manuscript's save does; a file that is
	 * not there says so in the editor's own terms, and the editor keeps the
	 * text for the note's return under another name.
	 */
	private async writeStickyNoteBody(
		path: string,
		body: string,
		expectedRevision: string,
	): Promise<StickyNoteRecord> {
		try {
			return await this.projects.stickyNotes.writeBody(path, body, expectedRevision);
		} catch (error) {
			if (error instanceof ManagedFileNotFoundError) {
				throw new StickyNoteGone(error.message);
			}
			if (error instanceof ConcurrentChangeError) {
				throw new StickyNoteSaveConflict(
					this.translateForProject(
						this.projectLocaleOfPath(path),
						'errors.concurrentChange',
					),
				);
			}
			throw error;
		}
	}

	/** The palette and the ribbon: a new note, floating in the author's window, ready to type into. */
	private async createStickyNoteAndFloat(): Promise<void> {
		const project = await this.resolveProject(this.settings.recentProjectPath);
		if (project === null) {
			new Notice(this.projectT('messages.noCurrentProject'));
			return;
		}
		if (project.readOnly) {
			new Notice(this.projectT('errors.readOnly'));
			return;
		}
		const note = await this.createStickyNote(project.projectFile);
		if (note === null) {
			new Notice(this.projectT('stickyNotes.refused'));
			return;
		}
		await this.floatStickyNote(
			note.id,
			this.app.workspace.containerEl.win.activeWindow,
			{ mode: 'editing', focus: true },
		);
	}

	/** The layer of one window, made the first time that window floats a note. */
	private stickyLayerFor(win: Window): StickyNoteFloatLayer {
		const doc = win.document;
		let layer = this.stickyLayers.get(doc);
		if (layer === undefined) {
			layer = new StickyNoteFloatLayer(doc, {
				app: this.app,
				plugin: this,
				bridge: this.stickyNotes(),
				locale: () => this.currentLocale(),
				// The main window keeps the device's memory of the panels; a
				// popout's panels last the popout's own life.
				remembers: doc === this.app.workspace.containerEl.doc,
			});
			this.stickyLayers.set(doc, layer);
		}
		return layer;
	}

	private async floatStickyNote(
		id: string,
		win: Window,
		options: StickyNoteFloatOptions = {},
	): Promise<void> {
		// A phone has one leaf and no room beside it: a panel would cover
		// the page and the navbar both, so the board stands in for it there.
		// The phone is the body's, as the stylesheet that keeps the layer
		// away reads it, so a folding phone opened wide is one still.
		if (floatPolicy(deviceClass(win)) === 'board') {
			await this.openStickyNotesView();
			return;
		}
		const project = await this.resolveProject(null);
		if (project === null) return;
		const note = (await this.projects.stickyNotes.list(project)).find(
			(candidate) => candidate.id === id,
		);
		if (note === undefined || note.archived) return;
		this.stickyLayerFor(win).open(
			note,
			{ path: project.projectFile, readOnly: project.readOnly },
			options,
		);
	}

	private isStickyNoteFloating(id: string, win: Window): boolean {
		return this.stickyLayers.get(win.document)?.has(id) ?? false;
	}

	private closeStickyFloats(id: string): void {
		for (const layer of this.stickyLayers.values()) layer.close(id);
	}

	/**
	 * Every window's floating notes brought level with the current project:
	 * at layout-ready, and whenever the project moves. The main window's
	 * layer is made here if nothing has made it yet, so notes remembered
	 * open come back at the next start without a first float.
	 */
	private async reconcileStickyFloats(): Promise<void> {
		const recent = this.settings.recentProjectPath;
		this.stickyFloatsProject = recent;
		// Nothing floats on a phone; what stood is put away with its memory
		// kept, so a tablet turned phone-narrow gets it back when it widens.
		if (floatPolicy(deviceClass(this.app.workspace.containerEl.win)) === 'board') {
			for (const layer of this.stickyLayers.values()) layer.closeAll();
			return;
		}
		// Nothing standing and nothing remembered open: nothing to put away
		// and nothing to bring back, so the project is not loaded for it.
		const standing = [...this.stickyLayers.values()].some((layer) => layer.hasAny());
		if (!standing && !this.stickyNoteHub.anyOpen()) {
			this.stickyLayerFor(this.app.workspace.containerEl.win);
			return;
		}
		const project = await this.resolveProject(null);
		const notes = project === null ? [] : await this.projects.stickyNotes.list(project);
		// The project moved again while this was reading: the run that
		// follows speaks for it, and this one must not put its panels away.
		if (this.settings.recentProjectPath !== recent) return;
		const target =
			project === null
				? null
				: { path: project.projectFile, readOnly: project.readOnly };
		this.stickyLayerFor(this.app.workspace.containerEl.win);
		for (const layer of this.stickyLayers.values()) {
			layer.reconcile(target, notes);
		}
	}

	/**
	 * A note the main window remembers floating, standing in the current
	 * project and not floating now, comes back: its frontmatter mended, or
	 * the note found again under another name. Asked cheaply first, from
	 * the scan's own record of the project and the notes' memoised reads,
	 * so the common bell -- a save in a note already standing -- loads nothing.
	 */
	private async restoreStickyFloats(): Promise<void> {
		const recent = this.settings.recentProjectPath;
		if (recent === null) return;
		const ref = this.projectRefAtPath(recent);
		if (ref === null) return;
		const layer = this.stickyLayers.get(this.app.workspace.containerEl.doc);
		const notes = await this.projects.stickyNotes.list(ref);
		const waiting = notes.some(
			(note) =>
				!note.archived &&
				!(layer?.has(note.id) ?? false) &&
				this.stickyNoteHub.floatState(note.id)?.open === true,
		);
		if (waiting) await this.reconcileStickyFloats();
	}

	/**
	 * A sticky file changed in the vault: every surface reads again once the
	 * burst has settled. The main window's clock, so a popout closing can
	 * never take the bell with it.
	 */
	private scheduleStickyNoteNotify(): void {
		const workspaceWindow = this.app.workspace.containerEl.win;
		if (this.stickyNoteNotifyTimer !== null) {
			workspaceWindow.clearTimeout(this.stickyNoteNotifyTimer);
		}
		this.stickyNoteNotifyTimer = workspaceWindow.setTimeout(() => {
			this.stickyNoteNotifyTimer = null;
			this.stickyNoteHub.notify();
			this.reconcileDashboardHealth();
			void this.restoreStickyFloats().catch((error: unknown) => {
				this.showError(error);
			});
		}, REFRESH_DELAY_MS);
	}

	/**
	 * The task file changed in the vault: the board reads again once the
	 * burst has settled. The folder appears with the first task, so the health
	 * verdict is re-read every time.
	 */
	private scheduleTaskNotify(): void {
		this.taskBell.schedule(true);
	}

	/**
	 * The timelines changed somewhere; the workspaces read again in a moment.
	 * Whether the dashboards reconcile their health with them is the caller's
	 * to say, as the bell itself tells.
	 */
	private scheduleTimelineNotify(reconcile = false): void {
		this.timelineBell.schedule(reconcile);
	}

	/** The beat sheets changed somewhere; the same, on their own bell. */
	private scheduleBeatSheetNotify(reconcile = false): void {
		this.beatSheetBell.schedule(reconcile);
	}

	/** The relationship graph's file changed somewhere; the same, on its own bell. */
	private scheduleRelationshipGraphNotify(reconcile = false): void {
		this.relationshipGraphBell.schedule(reconcile);
	}

	/** A freeform view changed somewhere; the same, on the views' own bell. */
	private scheduleFreeformNotify(reconcile = false): void {
		this.freeformBell.schedule(reconcile);
	}

	/**
	 * The shield in a dashboard's rail is painted from its model, and a sticky
	 * file is the one kind whose changes reach the dashboards without a
	 * refresh. Each shown dashboard re-reads its verdict instead and redraws
	 * only when the verdict moved; a hidden one owes the refresh at reveal,
	 * as it does for every other change.
	 */
	private reconcileDashboardHealth(): void {
		for (const leaf of this.app.workspace.getLeavesOfType(
			DASHBOARD_VIEW_TYPE,
		)) {
			if (!(leaf.view instanceof SnowflakeDashboardView)) continue;
			if (!leaf.view.containerEl.isShown()) {
				leaf.view.queueRefreshWhenShown();
				continue;
			}
			void leaf.view.reconcileHealth().catch((error: unknown) => {
				this.showError(error);
			});
		}
	}

	createRevision(
		projectPath: string | null,
		revision: Revision,
	): Promise<boolean> {
		return this.mutateMarginRecords(
			projectPath,
			async (project) => {
				const took = await this.projects.revisions.create(project, revision);
				return { result: took, changed: took };
			},
			false,
		);
	}

	updateRevision(
		projectPath: string | null,
		id: string,
		patch: { proposed: string; comment: string },
	): Promise<boolean> {
		return this.mutateMarginRecords(
			projectPath,
			async (project) => {
				const took = await this.projects.revisions.update(project, id, patch);
				return { result: took, changed: took };
			},
			false,
		);
	}

	discardRevision(
		projectPath: string | null,
		id: string,
		outcome: RevisionOutcome = 'discarded',
	): Promise<boolean> {
		// Answered on whether the record is gone, not on whether this call is
		// what took it out. A card asking to be rid of a revision another view
		// discarded a moment earlier has got exactly what it asked for, and
		// only a refusal -- the gate answering null, or the store declining
		// to write over a file from a newer build -- is news worth telling an
		// author who has just had their text changed for them.
		return this.mutateMarginRecords(
			projectPath,
			async (project) => {
				const took = await this.projects.revisions.remove(project, id, outcome);
				return { result: took !== 'refused', changed: took === 'removed' };
			},
			false,
		);
	}

	mintRevisionId(): string {
		return createStableId('revision');
	}

	createForeshadowing(
		projectPath: string | null,
		item: Foreshadowing,
	): Promise<boolean> {
		return this.mutateMarginRecords(
			projectPath,
			async (project) => {
				const took = await this.projects.foreshadowing.create(project, item);
				return { result: took, changed: took };
			},
			false,
		);
	}

	editForeshadowing(
		projectPath: string | null,
		id: string,
		next: ForeshadowingEdit,
	): Promise<boolean> {
		return this.mutateMarginRecords(
			projectPath,
			async (project) => {
				const outcome = await this.projects.foreshadowing.edit(
					project,
					id,
					next,
				);
				return { result: outcome === 'written', changed: outcome === 'written' };
			},
			false,
		);
	}

	deleteForeshadowing(projectPath: string | null, id: string): Promise<boolean> {
		// Answered on whether the thread is gone, as `discardRevision` is.
		return this.mutateMarginRecords(
			projectPath,
			async (project) => {
				const outcome = await this.projects.foreshadowing.deleteItem(
					project,
					id,
				);
				return { result: outcome !== 'refused', changed: outcome === 'deleted' };
			},
			false,
		);
	}

	addForeshadowingOccurrence(
		projectPath: string | null,
		id: string,
		occurrence: ForeshadowingOccurrence,
	): Promise<boolean> {
		return this.mutateMarginRecords(
			projectPath,
			async (project) => {
				const outcome = await this.projects.foreshadowing.addOccurrence(
					project,
					id,
					occurrence,
				);
				return { result: outcome === 'written', changed: outcome === 'written' };
			},
			false,
		);
	}

	updateForeshadowingOccurrence(
		projectPath: string | null,
		id: string,
		occurrenceId: string,
		patch: { role: OccurrenceRole; note: string },
	): Promise<boolean> {
		return this.mutateMarginRecords(
			projectPath,
			async (project) => {
				const outcome = await this.projects.foreshadowing.updateOccurrence(
					project,
					id,
					occurrenceId,
					patch,
				);
				return { result: outcome === 'written', changed: outcome === 'written' };
			},
			false,
		);
	}

	deleteForeshadowingOccurrence(
		projectPath: string | null,
		id: string,
		occurrenceId: string,
	): Promise<boolean> {
		return this.mutateMarginRecords(
			projectPath,
			async (project) => {
				const outcome = await this.projects.foreshadowing.deleteOccurrence(
					project,
					id,
					occurrenceId,
				);
				return { result: outcome !== 'refused', changed: outcome === 'deleted' };
			},
			false,
		);
	}

	relinkForeshadowingOccurrence(
		projectPath: string | null,
		id: string,
		occurrenceId: string,
		placement: OccurrencePlacement,
	): Promise<boolean> {
		return this.mutateMarginRecords(
			projectPath,
			async (project) => {
				const outcome = await this.projects.foreshadowing.relinkOccurrence(
					project,
					id,
					occurrenceId,
					placement,
				);
				return { result: outcome === 'written', changed: outcome === 'written' };
			},
			false,
		);
	}

	mintForeshadowingId(): string {
		return createStableId('foreshadowing');
	}

	mintOccurrenceId(): string {
		return createStableId('occurrence');
	}

	/**
	 * Brings one note's stored revision offsets level with the body that
	 * just reached the file. The project is the scan's own record of it --
	 * pure string work over a handful of roots -- rather than a load: this
	 * runs behind every save, and a load whose digest the save itself just
	 * changed would rebuild the whole snapshot each time, for projects that
	 * have never made a revision. `projectOfPath`'s fallback to the project
	 * last opened is not used here either: a save under no known root must
	 * touch no other project's file.
	 */
	private async levelMarginRecords(path: string, body: string): Promise<void> {
		const project = this.projectRefAtPath(path);
		if (project === null) return;
		// Every file at once, and one announce for whatever moved: each
		// announce re-dresses every stream and rebuilds every dashboard.
		// The levelling is the write, and is noted as one on its way. What is
		// announced after it has every dashboard read its project again, which
		// is nobody's to wait for: a quit just after typing near a revision
		// used to sit on the saving screen for that reading.
		const moved = await writeUnderWay(
			Promise.all(
				this.projects.marginRecords.map((store) =>
					store.refreshAnchorsOnSave(project, path, body),
				),
			),
		);
		if (moved.some(Boolean)) await this.announceMarginRecordsChanged();
	}

	/**
	 * Streams re-dress and dashboards re-read after any mutation of the
	 * records kept beside the manuscript -- a revision or a foreshadowing.
	 * The streams are dressed here, once: a dashboard refresh would reload
	 * every stream's manuscript and dress it a second time on the way, for a
	 * change that touched no note.
	 */
	private async announceMarginRecordsChanged(): Promise<void> {
		this.applyManuscriptMentionMode();
		await this.refreshDashboards({ streams: false });
	}

	/**
	 * The matcher for one project's roster: the same names and aliases the
	 * wikilink popup offers, so what highlights is exactly what completes.
	 */
	async manuscriptEntityMatcher(
		projectPath: string | null,
	): Promise<EntityMatcher | null> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return null;
		const kept = this.entityMatcherMemo.get(project);
		if (kept !== undefined) return kept;
		const targets = await this.listWikilinkTargets(projectPath);
		const matcher = this.projects.mentions.matcherFor(targets);
		this.entityMatcherMemo.set(project, matcher);
		return matcher;
	}

	/**
	 * The dress-only matchers, read straight from settings and memoized
	 * behind their own fingerprints: the sensitive list through the analysis
	 * service's slot, the highlight rules through one here. A disabled
	 * feature hands back its empty shape, which matches nothing for free.
	 */
	manuscriptDressFeeds(): {
		sensitive: SensitiveMatcher;
		highlights: CompiledHighlightRules;
		dialogue: {
			styles: readonly DialogueStyle[];
			presentation: DialoguePresentation;
		};
	} {
		const terms = this.settings.sensitiveHighlight
			? parseSensitiveWords(this.settings.sensitiveWords)
			: [];
		const rules = this.settings.customHighlightsEnabled
			? this.settings.customHighlightRules
			: [];
		const print = highlightRulesFingerprint(rules);
		if (
			this.highlightRuleSet === null ||
			this.highlightRuleSet.fingerprint !== print
		) {
			this.highlightRuleSet = compileCustomHighlightRules(rules);
		}
		return {
			sensitive: this.projects.analysis.sensitiveMatcherFor(terms),
			highlights: this.highlightRuleSet,
			dialogue: {
				styles: this.dialogueStylesFromSettings(),
				presentation: this.settings.dialoguePresentation,
			},
		};
	}

	/** Turns the sensitive-word marks, stored like the other dress choices. */
	async setSensitiveHighlight(on: boolean): Promise<void> {
		if (this.settings.sensitiveHighlight === on) return;
		this.settings.sensitiveHighlight = on;
		await this.saveSettings();
		await this.handleSettingsChanged('sensitiveHighlight');
	}

	/** Turns the custom rules' master switch, as the command does. */
	async setCustomHighlights(on: boolean): Promise<void> {
		if (this.settings.customHighlightsEnabled === on) return;
		this.settings.customHighlightsEnabled = on;
		await this.saveSettings();
		await this.handleSettingsChanged('customHighlightsEnabled');
	}

	/** Stores the dialogue presentation the way the highlight mode is stored. */
	async setDialoguePresentation(mode: DialoguePresentation): Promise<void> {
		if (this.settings.dialoguePresentation === mode) return;
		this.settings.dialoguePresentation = mode;
		await this.saveSettings();
		await this.handleSettingsChanged('dialoguePresentation');
	}

	/**
	 * The rule dialogs, opened on the settings tab's behalf: the tab must
	 * stay importable where Obsidian's Modal does not exist, so the classes
	 * live in the modals module and the tab reaches them through here.
	 */
	promptHighlightRule(
		translate: Translate,
		options: {
			title: string;
			submitLabel: string;
			initial?: CustomHighlightRule;
		},
	): Promise<HighlightRuleFormResult | null> {
		return promptForHighlightRule(this.app, translate, options);
	}

	confirmHighlightRuleDeletion(
		translate: Translate,
		ruleName: string,
	): Promise<boolean> {
		return confirmHighlightRuleDeletion(this.app, translate, ruleName);
	}

	/** Replaces the rule list whole: the settings tab's one mutation path. */
	async updateCustomHighlightRules(
		next: readonly CustomHighlightRule[],
	): Promise<void> {
		this.settings.customHighlightRules = sanitizeCustomHighlightRules([
			...next,
		]);
		await this.saveSettings();
		await this.handleSettingsChanged('customHighlightRules');
		// An open settings page re-reads its rows: the tab's own actions call
		// this too, harmlessly twice, and any other caller heals it for free.
		this.settingTab?.update();
	}

	promptChapterNumberRule(
		translate: Translate,
		options: {
			title: string;
			submitLabel: string;
			initial?: ChapterNumberRule;
		},
	): Promise<ChapterNumberRuleFormResult | null> {
		return promptForChapterNumberRule(this.app, translate, options);
	}

	confirmChapterNumberRuleDeletion(
		translate: Translate,
		ruleName: string,
	): Promise<boolean> {
		return confirmChapterNumberRuleDeletion(this.app, translate, ruleName);
	}

	/**
	 * Replaces the numbering rules whole, the settings tab's one mutation
	 * path; the sanitizer keeps one rule running at most.
	 */
	async updateChapterNumberRules(
		next: readonly ChapterNumberRule[],
	): Promise<void> {
		this.settings.manuscriptChapterNumberRules = sanitizeChapterNumberRules([
			...next,
		]);
		await this.saveSettings();
		await this.handleSettingsChanged('manuscriptChapterNumberRules');
		this.settingTab?.update();
	}

	/** One note's occurrences under the project index, ignores applied. */
	async manuscriptOccurrences(
		projectPath: string | null,
		path: string,
	): Promise<readonly EntityOccurrence[]> {
		const project = await this.resolveProject(projectPath);
		const matcher = await this.manuscriptEntityMatcher(projectPath);
		if (project === null || matcher === null) return [];
		return this.projects.mentions.occurrencesOf(project, matcher, path);
	}

	/** The whole manuscript folded per entity, for the tracking pane. */
	async manuscriptMentionAggregate(
		projectPath: string | null,
	): Promise<MentionAggregate | null> {
		const project = await this.resolveProject(projectPath);
		const matcher = await this.manuscriptEntityMatcher(projectPath);
		if (project === null || matcher === null) return null;
		return this.projects.mentions.aggregate(project, matcher);
	}

	/** The quote styles the settings have switched on, as pairs: all of them
	 *  off is how dialogue reading is turned off. */
	private dialogueStylesFromSettings(): DialogueStyle[] {
		const chosen: string[] = [];
		if (this.settings.dialogueQuotesCurly) {
			chosen.push(DIALOGUE_STYLE_TOKENS.curly);
		}
		if (this.settings.dialogueQuotesStraight) {
			chosen.push(DIALOGUE_STYLE_TOKENS.straight);
		}
		if (this.settings.dialogueQuotesLowHigh) {
			chosen.push(DIALOGUE_STYLE_TOKENS.lowHigh);
		}
		if (this.settings.dialogueQuotesGuillemets) {
			chosen.push(DIALOGUE_STYLE_TOKENS.guillemets);
		}
		if (this.settings.dialogueQuotesInwardGuillemets) {
			chosen.push(DIALOGUE_STYLE_TOKENS.inwardGuillemets);
		}
		if (this.settings.dialogueQuotesCorner) {
			chosen.push(DIALOGUE_STYLE_TOKENS.corner);
		}
		if (this.settings.dialogueQuotesWhite) {
			chosen.push(DIALOGUE_STYLE_TOKENS.white);
		}
		return chosen
			.map((token) => parseQuotePair(token))
			.filter((style): style is DialogueStyle => style !== null);
	}

	/**
	 * What the analysis reads of the settings, for one project's locale --
	 * plus the roster's names and aliases, which the tokenizer counts whole
	 * ahead of the dictionary. The same rows the wikilink popup offers, so
	 * what tokenizes atomically is exactly what completes and matches.
	 */
	private async analysisConfigFor(
		project: ProjectSnapshot,
	): Promise<AnalysisConfig> {
		const targets = await this.listWikilinkTargets(project.projectFile);
		return {
			sensitiveTerms: parseSensitiveWords(this.settings.sensitiveWords),
			dialogueStyles: this.dialogueStylesFromSettings(),
			count: this.writingCountOptions(),
			locale: project.locale,
			entityTerms: targets.map((target) => target.label),
		};
	}

	/** Every sensitive term's spots, for the tracking pane. */
	async sensitiveMentionAggregate(
		projectPath: string | null,
	): Promise<SensitiveTermAggregate[] | null> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return null;
		return this.projects.analysis.sensitiveAggregate(
			project,
			await this.analysisConfigFor(project),
		);
	}

	/** The chapters holding dialogue, for the tracking pane. */
	async dialogueMentionChapters(
		projectPath: string | null,
	): Promise<DialogueChapterAggregate[] | null> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return null;
		return this.projects.analysis.dialogueChapters(
			project,
			await this.analysisConfigFor(project),
		);
	}

	/** One chapter's quoted stretches, read fresh for the pane's expansion. */
	async dialogueMentionOccurrences(
		projectPath: string | null,
		path: string,
	): Promise<DialogueOccurrence[]> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return [];
		return this.projects.analysis.dialogueOccurrences(
			await this.analysisConfigFor(project),
			path,
		);
	}

	/** The project the tracking pane follows: a shown stream's, else recent. */
	mentionProjectPath(): string | null {
		for (const leaf of this.app.workspace.getLeavesOfType(
			MANUSCRIPT_VIEW_TYPE,
		)) {
			if (!(leaf.view instanceof SnowflakeManuscriptView)) continue;
			if (!leaf.view.containerEl.isShown()) continue;
			const state = leaf.getViewState().state;
			const path = state?.projectPath;
			if (typeof path === 'string' && path.length > 0) return path;
		}
		return this.settings.recentProjectPath;
	}

	/** Opens the stream at one occurrence and flashes it where it stands. */
	async openManuscriptMention(
		projectPath: string | null,
		occurrence: { path: string; from: number; to: number },
	): Promise<void> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return;
		await this.openManuscriptStream(project.projectFile, occurrence.path);
		const leaf = this.app.workspace
			.getLeavesOfType(MANUSCRIPT_VIEW_TYPE)
			.find(
				(candidate) =>
					candidate.getViewState().state?.projectPath === project.projectFile,
			);
		if (leaf?.view instanceof SnowflakeManuscriptView) {
			await leaf.view.revealMention(
				occurrence.path,
				occurrence.from,
				occurrence.to,
			);
		}
	}

	/**
	 * Opens the stream at the chapter an unresolved occurrence was lost in
	 * and lights its card, which the rail pins at the chapter's head: there
	 * is no passage left to flash, so the card is what the row points at.
	 */
	async openManuscriptOccurrenceCard(
		projectPath: string | null,
		path: string,
		occurrenceId: string,
	): Promise<void> {
		await this.openManuscriptCard(projectPath, path, (view) =>
			view.revealOccurrenceCard(path, occurrenceId),
		);
	}

	/**
	 * The same for a revision its chapter no longer answers for: the
	 * conflict card is pinned at the chapter's head the way an unresolved
	 * occurrence's is, and the revision table's warned place reaches it.
	 */
	async openManuscriptRevisionCard(
		projectPath: string | null,
		path: string,
		revisionId: string,
	): Promise<void> {
		await this.openManuscriptCard(projectPath, path, (view) =>
			view.revealRevisionCard(path, revisionId),
		);
	}

	/**
	 * Opens the stream at one chapter and walks to a card pinned on its
	 * rail. A chapter the manuscript no longer lists has no place in the
	 * stream: the note itself is opened, where the words were lost.
	 */
	private async openManuscriptCard(
		projectPath: string | null,
		path: string,
		reveal: (view: SnowflakeManuscriptView) => Promise<void>,
	): Promise<void> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return;
		const listed = (await this.projects.manuscript.listSegments(project)).some(
			(segment) => segment.path === path,
		);
		if (!listed) {
			await this.openManagedFile(path);
			return;
		}
		await this.openManuscriptStream(project.projectFile, path);
		const leaf = this.app.workspace
			.getLeavesOfType(MANUSCRIPT_VIEW_TYPE)
			.find(
				(candidate) =>
					candidate.getViewState().state?.projectPath === project.projectFile,
			);
		if (leaf?.view instanceof SnowflakeManuscriptView) {
			await reveal(leaf.view);
		}
	}

	/**
	 * Every open stream dressed afresh, hidden ones included: a stream in a
	 * background tab or another window has no other way of hearing that the
	 * page changed under it, and it should come back looking right. A leaf
	 * not loaded yet reads the settings when it opens.
	 */
	private applyManuscriptPresentation(): void {
		for (const leaf of this.app.workspace.getLeavesOfType(
			MANUSCRIPT_VIEW_TYPE,
		)) {
			if (leaf.view instanceof SnowflakeManuscriptView) {
				leaf.view.applyPresentation();
			}
		}
	}

	/**
	 * Every open stream told whether its column stands out of a dimmed area
	 * as a sheet: focus reaching past the page, the area dimmed, and the
	 * stream's leaf the one that holds the page. Read off the classes the
	 * stylesheet draws the sheet by, so the two cannot come apart. The word
	 * milestones stand clear of a sheet, further out than on a page without
	 * one, and no resize says that a sheet has come or gone: a stream
	 * measures its margins again when what it is told changes.
	 */
	private tellManuscriptSheets(): void {
		this.app.workspace.iterateAllLeaves((leaf) => {
			const view = leaf.view;
			if (!(view instanceof SnowflakeManuscriptView)) return;
			const worn = view.containerEl.doc.body.classList;
			const holder = view.containerEl.closest('.workspace-leaf');
			view.sheetDrawn(
				worn.contains(FOCUS_APP_CLASS) &&
					worn.contains(FOCUS_DIM_CLASS) &&
					holder !== null &&
					holder.classList.contains(HOLDS_PAGE_CLASS),
			);
		});
	}

	/**
	 * Every open stream re-dressed for the mention mode or ignore rules now
	 * in force, hidden ones included, for the same reason the presentation
	 * reaches them all.
	 */
	private applyManuscriptMentionMode(): void {
		for (const leaf of this.app.workspace.getLeavesOfType(
			MANUSCRIPT_VIEW_TYPE,
		)) {
			if (leaf.view instanceof SnowflakeManuscriptView) {
				leaf.view.applyMentionMode();
			}
		}
		// The notes of a project wear the same marks, from the same feed.
		this.noteMentions?.refresh();
	}

	/**
	 * Turns one of the manuscript's writing modes, from the pair the stream's
	 * toolbar carries: typewriter on and off, focus mode one level
	 * deeper — and off again past the deepest. One mode for the whole app
	 * rather than one per stream, because the modes are about how the author
	 * writes, not about which book they are writing in.
	 */
	async toggleManuscriptMode(mode: 'typewriter' | 'focus'): Promise<void> {
		if (mode === 'focus') {
			await this.setManuscriptFocus(
				nextFocusLevel(this.settings.manuscriptFocusLevel, { solo: !isMobileDevice() }),
			);
			return;
		}
		const on = !this.settings.manuscriptTypewriter;
		this.settings.manuscriptTypewriter = on;
		await this.saveSettings();
		await this.handleSettingsChanged('manuscriptTypewriter');
		new Notice(
			this.globalT(
				on
					? 'commands.manuscriptTypewriterOn'
					: 'commands.manuscriptTypewriterOff',
			),
		);
	}

	/**
	 * Sets focus mode to one level. The palette offers each level as its own
	 * command, so a key can name the depth it wants; the notice confirms the
	 * level even when it was already in force.
	 */
	async setManuscriptFocus(level: ManuscriptFocusLevel): Promise<void> {
		if (this.settings.manuscriptFocusLevel !== level) {
			this.settings.manuscriptFocusLevel = level;
			await this.saveSettings();
			await this.handleSettingsChanged('manuscriptFocusLevel');
		}
		new Notice(this.globalT(`commands.manuscriptFocus.${level}`));
	}

	async loadManuscript(
		projectPath: string | null,
	): Promise<ManuscriptModel | null> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return null;
		const segments = await this.projects.manuscript.listSegments(project);
		return {
			projectPath: project.projectFile,
			projectId: project.id,
			projectTitle: project.title,
			locale: project.locale,
			readOnly: project.readOnly,
			segments: segments.map((segment) => ({
				path: segment.path,
				title: segment.title,
				sequence: segment.sequence,
				readOnly: segment.readOnly,
			})),
		};
	}

	async listWikilinkTargets(
		projectPath: string | null,
	): Promise<readonly WikilinkTarget[]> {
		// resolveProject rather than the known-projects map, which leaves
		// read-only projects out: their members still hold names a link can
		// point at, even when nothing here may edit them.
		const project = await this.resolveProject(projectPath);
		if (project === null) return [];
		const asSource = (
			record: { path: string; rank: number; aliases: string[] },
			name: string,
		): WikilinkSourceRecord => ({
			path: record.path,
			name,
			rank: record.rank,
			aliases: record.aliases,
		});
		const times = entitiesOf(project, 'time');
		const members: WikilinkProjectMembers = {
			groups: entityGroupsOf(project.worldbuildingKinds),
			characters: project.characters.map((record) =>
				asSource(record, record.name),
			),
			scenes: project.scenes.map((record) => asSource(record, record.title)),
			// The pickers' rule, kept: a time whose kind this release no longer
			// knows is still a time, and a point is what an unnamed one is.
			timeOf: (kind) =>
				times
					.filter((entity) =>
						kind === 'point'
							? entity.timeKind === 'point' || entity.timeKind === null
							: entity.timeKind === kind,
					)
					.map((entity) => asSource(entity, entity.name)),
			ofKind: (kind) =>
				entitiesOf(project, kind).map((entity) =>
					asSource(entity, entity.name),
				),
		};
		const projectT = (
			key: string,
			vars?: Record<string, string | number>,
		): string => this.translateForProject(project.locale, key, vars);
		return collectWikilinkTargets(
			members,
			(group) => entityGroupLabel(projectT, group),
			toWikiLink,
		);
	}

	async foreshadowingEntityRoster(
		projectPath: string | null,
	): Promise<readonly EntityRosterEntry[]> {
		// resolveProject for the reason `listWikilinkTargets` gives: a
		// read-only project's members still hold names a ref can point at.
		const project = await this.resolveProject(projectPath);
		if (project === null) return [];
		const roster: EntityRosterEntry[] = [
			...project.characters.map((record) => ({
				kind: 'character',
				id: record.characterId,
				name: record.name,
				path: record.path,
				group: 'character',
			})),
			...project.scenes.map((record) => ({
				kind: 'scene',
				id: record.sceneId,
				name: record.title,
				path: record.path,
				group: 'scene',
			})),
		];
		for (const kind of project.worldbuildingKinds) {
			for (const entity of entitiesOf(project, kind.id)) {
				roster.push({
					kind: kind.id,
					id: entity.entityId,
					name: entity.name,
					path: entity.path,
					// The pickers' split: a time is a point or a period, and a
					// point is what an unnamed one is.
					group:
						kind.id === 'time'
							? entity.timeKind === 'period'
								? 'time-period'
								: 'time-point'
							: kind.id,
				});
			}
		}
		return roster;
	}

	/**
	 * A new thread with no occurrence yet, from the table's Add or the
	 * palette: the form empty, and one write when it is saved. Occurrences
	 * come later, from a selection in the stream.
	 */
	async openCreateForeshadowingModal(projectPath: string | null): Promise<void> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return;
		// Refused at the door rather than at Save, where the panel's own Add
		// is already greyed: a form filled in for nothing is worse than a word.
		if (project.readOnly) {
			new Notice(this.translateForProject(project.locale, 'errors.readOnly'));
			return;
		}
		const t = (
			key: string,
			vars?: Record<string, string | number>,
		): string => this.translateForProject(project.locale, key, vars);
		// The roster for the picker, and the standing threads for the names
		// the new one may not take.
		const [roster, items] = await Promise.all([
			this.foreshadowingEntityRoster(project.projectFile),
			this.projects.foreshadowing.list(project),
		]);
		await promptForForeshadowing(
			this.app,
			t,
			{
				title: t('modal.foreshadowing.title'),
				submitLabelKey: 'common.create',
				roster,
				takenNames: items.map((item) => item.name),
			},
			async (result) => {
				const now = Date.now();
				const took = await this.createForeshadowing(project.projectFile, {
					id: createStableId('foreshadowing'),
					name: result.name,
					description: result.description,
					status: result.status,
					related: result.related,
					createdAt: now,
					updatedAt: now,
					occurrences: [],
				});
				if (!took) throw new Error(t('manuscript.foreshadowing.refused'));
			},
		);
	}

	async openForeshadowingEditor(
		projectPath: string | null,
		id: string,
	): Promise<void> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return;
		const items = await this.projects.foreshadowing.list(project);
		const item = items.find((candidate) => candidate.id === id);
		if (item === undefined) return;
		const t = (
			key: string,
			vars?: Record<string, string | number>,
		): string => this.translateForProject(project.locale, key, vars);
		const [roster, segments] = await Promise.all([
			this.foreshadowingEntityRoster(project.projectFile),
			this.projects.manuscript.listSegments(project),
		]);
		const titles = new Map(
			segments.map((segment) => [segment.path, segment.title] as const),
		);
		// Each occurrence's standing, read against its chapter now, so the
		// form can say which ones the manuscript no longer answers for.
		const paths = [
			...new Set(item.occurrences.map((occurrence) => occurrence.path)),
		];
		const bodies = await this.readSegmentBodies(paths);
		const bodyOf = (path: string): string | null => bodies.get(path) ?? null;
		// In manuscript order, which is the number each card wears: the
		// chapters as listed, then any note the list no longer names.
		const ordered = orderOccurrences(
			item,
			[
				...segments.map((segment) => segment.path),
				...paths.filter((path) => !titles.has(path)),
			],
			bodyOf,
		);
		await promptForForeshadowing(
			this.app,
			t,
			{
				title: t('modal.foreshadowing.editTitle'),
				submitLabelKey: 'common.save',
				roster,
				// Every name but its own: keeping a name is not taking one.
				takenNames: items
					.filter((other) => other.id !== id)
					.map((other) => other.name),
				initial: {
					name: item.name,
					description: item.description,
					status: item.status,
					related: item.related,
					occurrences: ordered.map((occurrence) => {
						const body = bodyOf(occurrence.path);
						return {
							id: occurrence.id,
							role: occurrence.role,
							note: occurrence.note,
							title: titles.get(occurrence.path) ?? fileStem(occurrence.path),
							text: occurrence.originalText,
							unresolved: occurrenceUnresolved(body, occurrence),
						};
					}),
				},
				onReveal: (occurrenceId) => {
					const occurrence = item.occurrences.find(
						(candidate) => candidate.id === occurrenceId,
					);
					if (occurrence !== undefined) {
						this.revealForeshadowingOccurrence(project.projectFile, occurrence);
					}
				},
				onDelete: async () => {
					const confirmed = await confirmForeshadowingDeletion(
						this.app,
						t,
						item.name,
						item.occurrences.length,
					);
					if (!confirmed) return false;
					return this.deleteForeshadowing(project.projectFile, id);
				},
			},
			async (result) => {
				// One write for the whole form, occurrence deletions included.
				const took = await this.editForeshadowing(project.projectFile, id, {
					name: result.name,
					description: result.description,
					status: result.status,
					related: result.related,
					occurrences: result.occurrences,
					removed: result.removed,
				});
				if (!took) throw new Error(t('manuscript.foreshadowing.refused'));
			},
		);
	}

	/**
	 * Shows an occurrence in the stream from a dialog standing open over it:
	 * the chapter read afresh, since the dialog may have stood open over an
	 * edit, then the passage where it stands now, or the pinned card when
	 * nothing stands.
	 */
	revealForeshadowingOccurrence(
		projectPath: string,
		occurrence: ForeshadowingOccurrence,
	): void {
		void this.readManuscriptSegment(occurrence.path)
			.then(({ body }) => anchorOccurrence(body, occurrence))
			.catch(() => ({ state: 'conflict' as const }))
			.then((anchor) =>
				anchor.state === 'conflict'
					? this.openManuscriptOccurrenceCard(
							projectPath,
							occurrence.path,
							occurrence.id,
						)
					: this.openManuscriptMention(projectPath, {
							path: occurrence.path,
							from: anchor.from,
							to: anchor.to,
						}),
			);
	}

	async unresolvedForeshadowingOccurrences(
		projectPath: string | null,
	): Promise<readonly ForeshadowingRef[]> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return [];
		const items = await this.projects.foreshadowing.list(project);
		// A chapter the manuscript no longer lists -- moved out of its folder
		// -- has no place the stream can show, so what stands on it waits to
		// be relinked, as the stream reads it too; its file is not opened.
		const listed = new Set(
			(await this.projects.manuscript.listSegments(project)).map(
				(segment) => segment.path,
			),
		);
		// Only listed chapters carrying occurrences are read, one read each
		// and all at once -- and only when their stamp moved since the last
		// sweep; a chapter that will not read leaves its body null, and every
		// occurrence on it is unresolved.
		const paths = [
			...new Set(
				items.flatMap((item) =>
					item.occurrences.map((occurrence) => occurrence.path),
				),
			),
		].filter((path) => listed.has(path));
		const bodies = new Map<string, string | null>();
		await Promise.all(
			paths.map(async (path) => {
				bodies.set(path, await this.sweptBody(path));
			}),
		);
		const unresolved: ForeshadowingRef[] = [];
		for (const item of items) {
			for (const occurrence of item.occurrences) {
				if (occurrenceUnresolved(bodies.get(occurrence.path) ?? null, occurrence)) {
					unresolved.push({ item, occurrence });
				}
			}
		}
		return unresolved;
	}

	/**
	 * The threads in the order the dashboard's table lists them -- status
	 * first, then first appearance in the manuscript -- for a picker that
	 * should read as the table does.
	 */
	async orderedForeshadowings(
		projectPath: string | null,
	): Promise<readonly Foreshadowing[]> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return [];
		const [items, segments] = await Promise.all([
			this.projects.foreshadowing.list(project),
			this.projects.manuscript.listSegments(project),
		]);
		const paths = segments.map((segment) => segment.path);
		const carrying = new Set(
			items.flatMap((item) => item.occurrences.map((occurrence) => occurrence.path)),
		);
		const bodies = await this.readSegmentBodies(
			paths.filter((path) => carrying.has(path)),
		);
		return orderForeshadowings(items, paths, (path) => bodies.get(path) ?? null);
	}

	/**
	 * The bodies of the chapters named, read all at once; a chapter that
	 * will not read is null, and every record on it reads as unresolved.
	 */
	private async readSegmentBodies(
		paths: readonly string[],
	): Promise<Map<string, string | null>> {
		const bodies = new Map<string, string | null>();
		await Promise.all(
			paths.map(async (path) => {
				bodies.set(
					path,
					await this.readManuscriptSegment(path).then(
						({ body }) => body,
						() => null,
					),
				);
			}),
		);
		return bodies;
	}

	/** A chapter's body for the sweep, read again only once its stamp has moved. */
	private async sweptBody(path: string): Promise<string | null> {
		const stamp = this.projects.manuscript.segmentStamp(path);
		if (stamp === null) return null;
		const kept = this.sweptBodies.get(path);
		if (kept !== undefined && kept.stamp === stamp) return kept.body;
		try {
			const { body } = await this.readManuscriptSegment(path);
			this.sweptBodies.set(path, { stamp, body });
			return body;
		} catch {
			return null;
		}
	}

	async readManuscriptSegment(path: string): Promise<ManuscriptSegmentText> {
		const segment = await this.projects.manuscript.readSegment(path);
		return {
			path: segment.path,
			body: segment.body,
			revision: segment.revision,
			stamp: segment.stamp,
			readOnly: segment.readOnly,
		};
	}

	manuscriptSegmentStamp(path: string): string | null {
		return this.projects.manuscript.segmentStamp(path);
	}

	async saveManuscriptSegment(
		path: string,
		body: string,
		expectedRevision: string,
	): Promise<{ revision: string; stamp: string }> {
		try {
			await this.projects.manuscript.writeSegment(path, body, expectedRevision);
		} catch (error) {
			// The note moved on somewhere else while this text was being written.
			// Said in the author's own words rather than the repository's, because
			// two views of one note is an ordinary thing to have arranged and this
			// is the one moment it costs them something.
			if (error instanceof ConcurrentChangeError) {
				throw new ManuscriptSaveConflict(
					this.translateForProject(
						this.projectLocaleOfPath(path),
						'errors.concurrentChange',
					),
				);
			}
			throw error;
		}
		const saved = await this.projects.manuscript.readSegment(path);
		return { revision: saved.revision, stamp: saved.stamp };
	}

	async createManuscriptSegment(
		projectPath: string,
		placement: ChapterPlacement,
		onNamed?: SegmentNamed,
	): Promise<string | null> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return null;
		const manuscript = this.projects.manuscript;
		const t = (key: string, vars?: Record<string, string | number>): string =>
			this.translateForProject(project.locale, key, vars);
		const proposal = await this.chapterNumberProposal(project, placement);
		return promptForSegmentTitle(
			this.app,
			t,
			this.segmentTitlePrompt(t, proposal),
			async ({ title, renumber }) => {
				await onNamed?.();
				return this.placeSegment(t, () =>
					manuscript.createSegmentAt(
						project,
						placement,
						title,
						this.renamesFor(proposal, renumber),
					),
				);
			},
		);
	}

	async splitManuscriptSegment(
		projectPath: string,
		path: string,
		offset: number,
		onNamed?: SegmentNamed,
	): Promise<string | null> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return null;
		const t = (key: string, vars?: Record<string, string | number>): string =>
			this.translateForProject(project.locale, key, vars);
		// The new note goes right after the one being split, so it is numbered
		// from that one, and the notes after it move along the same way.
		const proposal = await this.chapterNumberProposal(project, { after: path });
		// The text going to the new note is read where the cut will be made,
		// so the form can ask about the heading it opens with, or has none of.
		const heading = await this.projects.manuscript.splitNaming(path, offset);
		return promptForSegmentTitle(
			this.app,
			t,
			{ ...this.segmentTitlePrompt(t, proposal), heading },
			async ({ title, renumber, heading: headed }) => {
				await onNamed?.();
				return this.placeSegment(t, () =>
					this.projects.manuscript.splitSegmentAt(
						project,
						path,
						offset,
						title,
						this.renamesFor(proposal, renumber),
						{ heading: headed },
					),
				);
			},
		);
	}

	/** The numbering rule the settings describe, or null while it is off or unusable. */
	private chapterNumbering(): ChapterNumbering | null {
		return compileChapterNumbering({
			style: this.settings.manuscriptChapterNumbering,
			rules: this.settings.manuscriptChapterNumberRules,
		});
	}

	/**
	 * What the rule offers a note placed here: read from the notes as they
	 * stand on disk, because a note made a moment ago is exactly the one the
	 * index has not caught up with, and it is the one before the new note.
	 */
	private async chapterNumberProposal(
		project: ProjectSnapshot,
		placement: ChapterPlacement,
	): Promise<PlacedProposal<ChapterNumberProposal> | null> {
		const numbering = this.chapterNumbering();
		if (numbering === null) return null;
		const segments = await this.projects.manuscript.listSegmentsFromFiles(project);
		return proposeChapterPlacement(segments, normalizedPlacement(placement), numbering);
	}

	/**
	 * What the rule asks of the notes after the one at `removeAt` once it is
	 * gone: the numbered ones move down by one, closing the gap, when the
	 * note going was numbered itself.
	 */
	private chapterRemovalProposal(
		segments: readonly { path: string; title: string }[],
		removeAt: number,
	): PlacedProposal<ChapterRemovalProposal> | null {
		const numbering = this.chapterNumbering();
		return numbering === null ? null : proposeChapterRemovalAmong(segments, removeAt, numbering);
	}

	private segmentTitlePrompt(
		t: (key: string, vars?: Record<string, string | number>) => string,
		proposal: ChapterNumberProposal | null,
	): SegmentTitlePrompt {
		return {
			preset: t('manuscript.defaultSegmentTitle'),
			numbering:
				proposal === null
					? null
					: { head: proposal.head, followers: proposal.followers.length },
		};
	}

	/**
	 * Makes a note with the renumbering the author asked for -- the batch
	 * settled inside the service before the note is made, and put back if the
	 * note cannot be -- and says what moved. A name the batch cannot take
	 * refuses the whole thing, said in the form's own notice so the author can
	 * change the name or step back.
	 */
	private async placeSegment(
		t: (key: string, vars?: Record<string, string | number>) => string,
		place: () => Promise<{ path: string; renumbered: SegmentRenameOutcome }>,
	): Promise<string> {
		let placed: { path: string; renumbered: SegmentRenameOutcome };
		try {
			placed = await place();
		} catch (error) {
			throw this.renumberError(error, t);
		}
		this.noticeRenumbered(placed.renumbered, t);
		return placed.path;
	}

	/** The renames the author agreed to: the followers' when the toggle was on. */
	private renamesFor(
		proposal: PlacedProposal<ChapterNumberProposal> | null,
		renumber: boolean,
	): { path: string; title: string }[] {
		return renumber && proposal !== null ? followerRenames(proposal) : [];
	}

	/** A refused name said in the author's words; anything else as it came. */
	private renumberError(
		error: unknown,
		t: (key: string, vars?: Record<string, string | number>) => string,
	): unknown {
		if (error instanceof LinkUpdatePromptError) return new Error(t('errors.busyWithLocalApi'));
		return error instanceof PathConflictError
			? new Error(t('errors.renumberConflict', { path: error.path }))
			: error;
	}

	/**
	 * What the renumbering did, the notes it could not touch included: a
	 * read-only note keeps its name, and an author who asked for the move
	 * is told so rather than left to find the old number standing.
	 */
	private noticeRenumbered(
		outcome: SegmentRenameOutcome,
		t: (key: string, vars?: Record<string, string | number>) => string,
	): void {
		const count = outcome.renamed.length;
		const skipped = outcome.skipped.length;
		if (count === 0 && skipped === 0) return;
		new Notice(
			skipped === 0
				? t('messages.segmentsRenumbered', { count })
				: count === 0
					? t('messages.segmentsNotRenumbered', { skipped })
					: t('messages.segmentsRenumberedSkipped', { count, skipped }),
		);
	}

	private async resolveProject(
		projectPath: string | null,
	): Promise<ProjectSnapshot | null> {
		const path = projectPath ?? this.settings.recentProjectPath;
		if (path === null) return null;
		try {
			return await this.projects.loadProject(path);
		} catch {
			return null;
		}
	}

	/** Every open stream, refreshed after something changed underneath it. */
	private async refreshManuscriptStreams(): Promise<void> {
		for (const leaf of this.app.workspace.getLeavesOfType(
			MANUSCRIPT_VIEW_TYPE,
		)) {
			if (!leaf.view.containerEl.isShown()) {
				// A hidden stream pays at reveal instead: without the debt, an
				// alias added while a member note covered the stream stayed
				// undressed until the mode was touched or the app reloaded.
				if (leaf.view instanceof SnowflakeManuscriptView) {
					leaf.view.queueRefreshWhenShown();
				}
				continue;
			}
			await leaf.loadIfDeferred();
			if (leaf.view instanceof SnowflakeManuscriptView) {
				await leaf.view.refresh();
			}
		}
	}

	async openDashboard(): Promise<void> {
		await this.revealDashboard();
	}

	/**
	 * Brings the dashboard forward and hands back the view behind it, for the
	 * commands that finish inside a pane rather than in a dialog of their own.
	 */
	private async revealDashboard(): Promise<SnowflakeDashboardView | null> {
		const recent = this.settings.recentProjectPath;
		let leaf: WorkspaceLeaf | undefined =
			recent === null
				? this.app.workspace
						.getLeavesOfType(DASHBOARD_VIEW_TYPE)
						.find(
							(candidate) =>
								candidate.getRoot() === this.app.workspace.rootSplit,
						)
				: this.findOpenProjectLeaf(recent);
		if (leaf === undefined) {
			leaf = this.app.workspace.getLeaf('tab');
			await leaf.setViewState({
				type: DASHBOARD_VIEW_TYPE,
				active: true,
				state: {
					projectPath: recent,
					selectedStep: this.getRecentStep(),
				},
			});
		}
		await leaf.loadIfDeferred();
		if (leaf.view instanceof SnowflakeDashboardView) {
			await leaf.view.activateFromWorkspace();
		}
		this.app.workspace.setActiveLeaf(leaf, { focus: true });
		await this.app.workspace.revealLeaf(leaf);
		return leaf.view instanceof SnowflakeDashboardView ? leaf.view : null;
	}

	private async activateProjectLeaf(
		leaf: WorkspaceLeaf | null,
	): Promise<void> {
		if (
			leaf === null ||
			![DASHBOARD_VIEW_TYPE, STORY_STRUCTURE_VIEW_TYPE, MANUSCRIPT_VIEW_TYPE]
				.includes(leaf.getViewState().type) ||
			this.app.workspace.getMostRecentLeaf() !== leaf
		) {
			return;
		}
		// The unscoped lookup includes popouts and excludes sidebars. Focusing
		// a sidebar must not cancel the owning tab's pending startup activation.
		const activation = ++this.projectLeafActivation;
		const stillCurrent = (): boolean =>
			activation === this.projectLeafActivation &&
			this.app.workspace.getMostRecentLeaf() === leaf;
		const step = (): StepId => leaf.view instanceof SnowflakeDashboardView
			? leaf.view.getSelectedStep()
			: this.getRecentStep();
		const activateLoaded = (): boolean => {
			const view = leaf.view;
			if (!(view instanceof SnowflakeDashboardView) &&
				!(view instanceof SnowflakeStoryStructureView) &&
				!(view instanceof SnowflakeManuscriptView)) return false;
			const context = view.workspaceProjectContext();
			if (context === null) return false;
			this.activateProject(context.path, context.locale, step());
			return true;
		};
		// Loaded tabs switch context immediately, without waiting for a render or
		// an input inside the view. Background reads never activate a project.
		if (!stillCurrent() || activateLoaded()) return;
		await leaf.loadIfDeferred();
		if (!stillCurrent() || activateLoaded()) return;
		if (leaf.view instanceof SnowflakeDashboardView) {
			await leaf.view.retryFailedLoadFromWorkspace();
			if (!stillCurrent() || activateLoaded()) return;
		}
		// Startup can leave a view's model loading after its saved state arrives.
		// Resolve only that saved owner, and check again after the asynchronous read.
		const path = leaf.getViewState().state?.projectPath;
		if (typeof path !== 'string') return;
		let project: ProjectSnapshot;
		try {
			project = await this.projects.loadProject(path);
		} catch (error) {
			// Restored workspaces can name a project removed while the app
			// was closed. Its view owns the empty state; activation stays quiet.
			if (error instanceof ManagedFileNotFoundError) return;
			throw error;
		}
		if (!stillCurrent() || leaf.getViewState().state?.projectPath !== path) return;
		this.activateProject(project.projectFile, project.locale, step());
	}

	/** Draws the dashboards on show, now that the layout is ready and a project may be read. */
	private async drawDashboardsOnShow(): Promise<void> {
		const visibleLeaves = this.app.workspace
			.getLeavesOfType(DASHBOARD_VIEW_TYPE)
			.filter((leaf) => leaf.view.containerEl.isShown());
		await Promise.all(
			visibleLeaves.map(async (leaf) => {
				await leaf.loadIfDeferred();
				if (
					leaf.view.containerEl.isShown() &&
					leaf.view instanceof SnowflakeDashboardView
				) {
					await leaf.view.refreshFromWorkspace();
				}
			}),
		);
	}

	/**
	 * Done once the streams on show have read their manuscripts. A stream
	 * began reading as the layout handed it its state, before the layout was
	 * ready: it is waited for here, and asked for nothing. A visualization
	 * workspace hands the app its own reading, in a callback of its own.
	 */
	private async streamsOnShowRead(): Promise<void> {
		await Promise.all(
			this.app.workspace
				.getLeavesOfType(MANUSCRIPT_VIEW_TYPE)
				.filter((leaf) => leaf.view.containerEl.isShown())
				.map((leaf) =>
					leaf.view instanceof SnowflakeManuscriptView
						? leaf.view.whenRead()
						: Promise.resolve(),
				),
		);
	}

	private findOpenProjectLeaf(path: string): WorkspaceLeaf | undefined {
		return this.app.workspace
			.getLeavesOfType(DASHBOARD_VIEW_TYPE)
			.filter((leaf) => leaf.getRoot() === this.app.workspace.rootSplit)
			.find((leaf) => {
				const statePath = leaf.getViewState().state?.projectPath;
				return leaf.view instanceof SnowflakeDashboardView
					? leaf.view.getProjectPath() === path
					: statePath === path;
			});
	}

	private async openProjectTab(
		project: ProjectSnapshot,
		step: StepId,
	): Promise<void> {
		const leaf = this.app.workspace.getLeaf('tab');
		await leaf.setViewState({
			type: DASHBOARD_VIEW_TYPE,
			active: true,
			state: {
				projectPath: project.projectFile,
				projectTitle: project.title,
				selectedStep: step,
			},
		});
		this.app.workspace.setActiveLeaf(leaf, { focus: true });
		await this.app.workspace.revealLeaf(leaf);
	}

	private async reuseEmptyDashboard(project: CreatedProject): Promise<boolean> {
		const leaf = this.app.workspace
			.getLeavesOfType(DASHBOARD_VIEW_TYPE)
			.filter((candidate) => candidate.getRoot() === this.app.workspace.rootSplit)
			.find(
				(candidate) =>
					candidate.view instanceof SnowflakeDashboardView &&
					candidate.view.isEmpty(),
			);
		if (leaf === undefined || !(leaf.view instanceof SnowflakeDashboardView)) {
			return false;
		}
		await leaf.view.showCreatedProject(project);
		this.app.workspace.setActiveLeaf(leaf, { focus: true });
		await this.app.workspace.revealLeaf(leaf);
		return true;
	}

	/**
	 * The icons the plugin draws itself, registered at load, before anything
	 * wears one. A command wears each of them too, and a command stands on a
	 * phone's bars whether or not the tools that share its icon are running.
	 * The explorer's tools start once the layout is ready, and not at all
	 * while their scope is off: an icon registered with them would leave its
	 * command a blank button.
	 */
	private registerIcons(): void {
		addIcon(POMODORO_ICON, POMODORO_SVG);
		addIcon(IMMERSIVE_ICON, IMMERSIVE_ICON_SVG);
	}

	/**
	 * Every command carries an icon. A phone's navigation bar and its editing
	 * toolbar draw a command by the icon alone, and the app puts a question
	 * mark on one that has none. Under the native interface a phone draws no
	 * ribbon, so those bars are the quick way to the dashboard and the rest.
	 * A command wears the icon its action already has in the plugin, where
	 * it has one: the ribbon's, a view's, a menu row's, a toolbar button's.
	 */
	private registerCommands(): void {
		this.addCommand({
			id: 'toggle-custom-highlights',
			name: this.globalT('commands.toggleCustomHighlights'),
			icon: 'highlighter',
			callback: () => {
				this.settings.customHighlightsEnabled =
					!this.settings.customHighlightsEnabled;
				void this.saveSettings()
					.then(() => this.handleSettingsChanged('customHighlightsEnabled'))
					.catch((error: unknown) => {
						this.showError(error);
					});
			},
		});
		this.addCommand({
			id: 'start-writing-session',
			name: this.globalT('commands.startWritingSession'),
			icon: 'sliders-horizontal',
			callback: () => {
				this.openStartSessionModal();
			},
		});
		this.addCommand({
			id: 'toggle-session-scope',
			name: this.globalT('commands.toggleSessionScope'),
			icon: 'arrow-left-right',
			callback: () => {
				this.toggleSessionScope();
			},
		});
		for (const type of WRITING_SESSION_TYPES) {
			this.addCommand({
				id: `start-writing-session-${type}`,
				name: this.globalT(`commands.startSession.${type}`),
				icon: SESSION_TYPE_ICONS[type],
				callback: () => {
					void this.startQuickSession(type).catch((error: unknown) => {
						this.showError(error);
					});
				},
			});
		}
		this.addCommand({
			id: 'pause-resume-writing-session',
			name: this.globalT('commands.pauseResumeWritingSession'),
			icon: 'pause',
			checkCallback: (checking) => {
				const live = this.sessions.live();
				if (live === null || live.pomodoro?.phase === 'break') return false;
				if (checking) return true;
				if (live.state === 'paused') this.sessions.resume();
				else this.sessions.pause();
				return true;
			},
		});
		this.addCommand({
			id: 'stop-writing-session',
			name: this.globalT('commands.stopWritingSession'),
			icon: 'square',
			checkCallback: (checking) => {
				if (!this.sessions.isRunning()) return false;
				if (checking) return true;
				void this.sessions.stop().catch((error: unknown) => {
					this.showError(error);
				});
				return true;
			},
		});
		this.addCommand({
			id: 'open-statistics',
			name: this.globalT('commands.openStatistics'),
			icon: 'chart-line',
			callback: () => {
				void this.openStatisticsView().catch((error: unknown) => {
					this.showError(error);
				});
			},
		});
		this.addCommand({
			id: 'open-history',
			name: this.globalT('commands.openHistory'),
			icon: 'history',
			callback: () => {
				void this.openModificationHistory().catch((error: unknown) => {
					this.showError(error);
				});
			},
		});
		// The screen is recorded on the desktop alone, so its commands are
		// offered there alone: a start while nothing records, a stop while
		// something does or is about to.
		this.addCommand({
			id: 'start-screen-recording',
			name: this.globalT('commands.startScreenRecording'),
			icon: 'video',
			checkCallback: (checking) => {
				const service = this.recording;
				if (service === null || isMobileDevice()) return false;
				if (service.state().phase !== 'idle') return false;
				if (!checking) {
					void this.startScreenRecording().catch((error: unknown) => {
						this.showError(error);
					});
				}
				return true;
			},
		});
		this.addCommand({
			id: 'stop-screen-recording',
			name: this.globalT('commands.stopScreenRecording'),
			icon: 'circle-stop',
			checkCallback: (checking) => {
				const service = this.recording;
				if (service === null || isMobileDevice()) return false;
				const phase = service.state().phase;
				if (phase === 'idle' || phase === 'stopping') return false;
				if (!checking) {
					void this.stopScreenRecording().catch((error: unknown) => {
						this.showError(error);
					});
				}
				return true;
			},
		});
		this.addCommand({
			id: 'open-screen-recording-settings',
			name: this.globalT('commands.openScreenRecording'),
			icon: 'settings',
			checkCallback: (checking) => {
				if (this.recording === null || isMobileDevice()) return false;
				if (!checking) this.openScreenRecordingSettings();
				return true;
			},
		});
		this.addCommand({
			id: 'open-local-api-settings',
			name: this.globalT('commands.openLocalApi'),
			icon: 'plug',
			checkCallback: (checking) => {
				if (this.localApi === null || isMobileDevice()) return false;
				if (!checking) this.openLocalApiSettings();
				return true;
			},
		});
		this.addCommand({
			id: 'toggle-managed-boundary-protection',
			name: this.globalT('commands.toggleManagedBoundaries'),
			icon: 'lock-keyhole',
			callback: () => {
				void this.toggleManagedBoundaryProtection().catch((error: unknown) => {
					this.showError(error);
				});
			},
		});
		this.addCommand({
			id: 'toggle-reduced-animations',
			name: this.globalT('commands.toggleReducedAnimations'),
			icon: 'wind',
			callback: () => {
				void this.toggleReducedAnimations().catch((error: unknown) => {
					this.showError(error);
				});
			},
		});
		// Overlay scrollbars take no room and nothing hovers on a touch screen:
		// the two dressings and the split are the desktop's, so their commands
		// are offered there alone.
		this.addCommand({
			id: 'toggle-scrollbars',
			name: this.globalT('commands.toggleScrollbars'),
			icon: 'move-vertical',
			checkCallback: (checking) => {
				if (isMobileDevice()) return false;
				if (!checking) {
					void this.toggleScrollbars().catch((error: unknown) => {
						this.showError(error);
					});
				}
				return true;
			},
		});
		this.addCommand({
			id: 'toggle-tooltips',
			name: this.globalT('commands.toggleTooltips'),
			icon: 'info',
			checkCallback: (checking) => {
				if (isMobileDevice()) return false;
				if (!checking) {
					void this.toggleTooltips().catch((error: unknown) => {
						this.showError(error);
					});
				}
				return true;
			},
		});
		this.addCommand({
			id: 'toggle-notes-beside-dashboard',
			name: this.globalT('commands.toggleNotesBesideDashboard'),
			icon: 'columns-2',
			checkCallback: (checking) => {
				if (isMobileDevice()) return false;
				if (!checking) {
					void this.toggleNotesBesideDashboard().catch((error: unknown) => {
						this.showError(error);
					});
				}
				return true;
			},
		});
		this.addCommand({
			id: 'toggle-dashboard-rail',
			name: this.globalT('commands.toggleDashboardRail'),
			icon: 'panel-left',
			// The dashboard in front, else the recent project's: the rail's
			// fold is the view's own, so the command offers itself only where
			// a view can answer it.
			checkCallback: (checking) => {
				const dashboard =
					this.app.workspace.getActiveViewOfType(SnowflakeDashboardView) ??
					this.dashboardViewForRecentProject();
				if (dashboard === null || !dashboard.canToggleRail()) return false;
				if (!checking) dashboard.toggleRail();
				return true;
			},
		});
		// The App Store build cannot be inspected, so the report is the one
		// evidence a phone can give; the command exists only there.
		this.addCommand({
			id: 'show-mobile-diagnostics',
			name: this.globalT('commands.showMobileDiagnostics'),
			icon: 'stethoscope',
			checkCallback: (checking) => {
				if (!isMobileDevice()) return false;
				if (!checking) {
					new MobileDiagnosticsModal(this.app, {
						t: this.globalT,
						version: this.manifest.version,
					}).open();
				}
				return true;
			},
		});
		this.addCommand({
			id: 'toggle-table-progress-status',
			name: this.globalT('commands.toggleTableProgressStatus'),
			icon: 'list-checks',
			callback: () => {
				void this.toggleTableProgressStatus().catch((error: unknown) => {
					this.showError(error);
				});
			},
		});
		this.addCommand({
			id: 'toggle-derived-tasks',
			name: this.globalT('commands.toggleDerivedTasks'),
			icon: 'list-tree',
			callback: () => {
				void this.toggleDerivedTasks().catch((error: unknown) => {
					this.showError(error);
				});
			},
		});
		this.addCommand({
			id: 'toggle-table-actions-column',
			name: this.globalT('commands.toggleTableActionsColumn'),
			icon: 'table-properties',
			callback: () => {
				void this.toggleTableActionsColumn().catch((error: unknown) => {
					this.showError(error);
				});
			},
		});
		this.addCommand({
			id: 'toggle-create-from-field',
			name: this.globalT('commands.toggleCreateFromField'),
			icon: 'text-cursor-input',
			callback: () => {
				void this.toggleCreateFromField().catch((error: unknown) => {
					this.showError(error);
				});
			},
		});
		this.addCommand({
			id: 'toggle-freeform-mode',
			name: this.globalT('commands.toggleFreeformMode'),
			icon: 'list-x',
			callback: () => {
				void this.toggleFreeformMode().catch((error: unknown) => {
					this.showError(error);
				});
			},
		});
		// The explorer's four buttons as commands, offered only while the
		// tools stand: with their scope off there is nothing for them to turn.
		this.addCommand({
			id: 'toggle-explorer-tidy',
			name: this.globalT('commands.toggleExplorerTidy'),
			icon: TIDY_ICON,
			checkCallback: (checking) => {
				if (this.explorer === null) return false;
				if (checking) return true;
				void this.toggleExplorerTidy().catch((error: unknown) => {
					this.showError(error);
				});
				return true;
			},
		});
		this.addCommand({
			id: 'toggle-explorer-arrange',
			name: this.globalT('commands.toggleExplorerArrange'),
			icon: 'arrow-down-up',
			checkCallback: (checking) => {
				if (this.explorer === null) return false;
				if (!checking) this.toggleExplorerArrange();
				return true;
			},
		});
		this.addCommand({
			id: 'toggle-explorer-counts',
			name: this.globalT('commands.toggleExplorerCounts'),
			icon: 'binary',
			checkCallback: (checking) => {
				if (this.explorer === null) return false;
				if (checking) return true;
				void this.toggleExplorerCounts().catch((error: unknown) => {
					this.showError(error);
				});
				return true;
			},
		});
		this.addCommand({
			id: 'toggle-explorer-immersive',
			name: this.globalT('commands.toggleExplorerImmersive'),
			icon: IMMERSIVE_ICON,
			checkCallback: (checking) => {
				if (this.explorer === null) return false;
				if (!checking) this.toggleExplorerImmersive();
				return true;
			},
		});
		this.addCommand({
			id: 'toggle-untimed-word-tracking',
			name: this.globalT('commands.toggleUntimedTracking'),
			icon: 'timer-off',
			callback: () => {
				void this.toggleUntimedTracking().catch((error: unknown) => {
					this.showError(error);
				});
			},
		});
		this.addCommand({
			id: 'count-project-words',
			name: this.globalT('commands.countProjectWords'),
			icon: 'calculator',
			callback: () => {
				void this.countProjectWords().catch((error: unknown) => {
					this.showError(error);
				});
			},
		});
		this.addCommand({
			id: 'create-project',
			name: this.globalT('commands.createProject'),
			icon: 'circle-plus',
			callback: () => void this.openCreateProjectModal(),
		});
		this.addCommand({
			id: 'open-dashboard',
			name: this.globalT('commands.openDashboard'),
			icon: 'snowflake',
			callback: () => {
				void this.openDashboard();
			},
		});
		this.addCommand({
			id: 'open-project-manager',
			name: this.globalT('commands.openProjectManager'),
			icon: 'library',
			callback: () => {
				void this.openProjectManager(null).catch((error: unknown) => {
					this.showError(error);
				});
			},
		});
		this.addCommand({
			id: 'import-from-project',
			name: this.globalT('commands.importFromProject'),
			icon: 'import',
			checkCallback: (checking) => {
				const path = this.settings.recentProjectPath;
				if (path === null) return false;
				if (!checking) {
					void this.openImportDialog(path).catch((error: unknown) => {
						this.showError(error);
					});
				}
				return true;
			},
		});
		this.addCommand({
			id: 'update-from-series',
			name: this.globalT('commands.updateFromSeries'),
			icon: 'refresh-cw',
			checkCallback: (checking) => {
				const path = this.settings.recentProjectPath;
				if (path === null) return false;
				if (!checking) {
					void this.openUpdateFromSeries(path).catch((error: unknown) => {
						this.showError(error);
					});
				}
				return true;
			},
		});
		this.addCommand({
			id: 'add-character',
			name: this.globalT('commands.addCharacter'),
			icon: 'user',
			checkCallback: (checking) => {
				const available = this.settings.recentProjectPath !== null;
				if (!checking && available) void this.openCreateCharacterModal();
				return available;
			},
		});
		this.addCommand({
			id: 'add-worldbuilding-note',
			name: this.globalT('commands.addWorldbuildingNote'),
			icon: 'globe',
			checkCallback: (checking) => {
				const available = this.settings.recentProjectPath !== null;
				if (!checking && available) {
					void this.addWorldbuildingNote().catch((error: unknown) => {
						this.showError(error);
					});
				}
				return available;
			},
		});
		this.addCommand({
			id: 'create-worldbuilding-kind',
			name: this.globalT('commands.createWorldbuildingKind'),
			icon: 'shapes',
			checkCallback: (checking) => {
				const available = this.settings.recentProjectPath !== null;
				if (!checking && available) {
					void this.startWorldbuildingKind().catch((error: unknown) => {
						this.showError(error);
					});
				}
				return available;
			},
		});
		this.addCommand({
			id: 'open-worldbuilding-base',
			name: this.globalT('commands.openWorldbuildingBase'),
			icon: 'layout-grid',
			checkCallback: (checking) => {
				const available = this.settings.recentProjectPath !== null;
				if (!checking && available) {
					void this.openWorldbuildingBase().catch((error: unknown) => {
						this.showError(error);
					});
				}
				return available;
			},
		});
		for (const definitionId of DEFINITION_FILE_IDS) {
			this.addCommand({
				id: `add-${definitionId}`,
				name: this.globalT(`commands.add.${definitionId}`),
				icon: DEFINITION_ICONS[definitionId],
				checkCallback: (checking) => {
					const available = this.settings.recentProjectPath !== null;
					if (!checking && available) {
						void this.addDefinitionEntry(definitionId).catch(
							(error: unknown) => {
								this.showError(error);
							},
						);
					}
					return available;
				},
			});
		}
		this.addCommand({
			id: 'add-scene',
			name: this.globalT('commands.addScene'),
			icon: 'clapperboard',
			checkCallback: (checking) => {
				const available = this.settings.recentProjectPath !== null;
				if (!checking && available) void this.openCreateSceneModal();
				return available;
			},
		});
		this.addCommand({
			id: 'add-foreshadowing',
			name: this.globalT('commands.addForeshadowing'),
			icon: 'waypoints',
			checkCallback: (checking) => {
				const available = this.settings.recentProjectPath !== null;
				if (!checking && available) {
					void this.openCreateForeshadowingModal(this.settings.recentProjectPath);
				}
				return available;
			},
		});
		this.addCommand({
			id: 'open-sticky-notes',
			name: this.globalT('commands.openStickyNotes'),
			icon: 'sticker',
			callback: () => {
				void this.openStickyNotesView().catch((error: unknown) => {
					this.showError(error);
				});
			},
		});
		this.addCommand({
			id: 'open-margin-cards',
			name: this.globalT('commands.openMarginCards'),
			icon: 'messages-square',
			callback: () => {
				void this.openMarginCards().catch((error: unknown) => {
					this.showError(error);
				});
			},
		});
		this.addCommand({
			id: 'open-contents',
			name: this.globalT('commands.openContents'),
			icon: 'table-of-contents',
			callback: () => {
				void this.openContents().catch((error: unknown) => {
					this.showError(error);
				});
			},
		});
		this.addCommand({
			id: 'new-task',
			name: this.globalT('commands.newTask'),
			icon: 'list-todo',
			checkCallback: (checking) => {
				const available = this.settings.recentProjectPath !== null;
				if (!checking && available) {
					void this.openCreateTaskModal(this.settings.recentProjectPath);
				}
				return available;
			},
		});
		this.addCommand({
			id: 'new-sticky-note',
			name: this.globalT('commands.newStickyNote'),
			icon: 'sticker',
			checkCallback: (checking) => {
				const available = this.settings.recentProjectPath !== null;
				if (!checking && available) {
					void this.createStickyNoteAndFloat().catch((error: unknown) => {
						this.showError(error);
					});
				}
				return available;
			},
		});
		for (const base of ['characters', 'scenes'] as const) {
			this.addCommand({
				id: base === 'characters' ? 'open-character-base' : 'open-scene-base',
				name: this.globalT(
					base === 'characters'
						? 'commands.openCharacterBase'
						: 'commands.openSceneBase',
				),
				icon: 'layout-grid',
				checkCallback: (checking) => {
					const available = this.settings.recentProjectPath !== null;
					if (!checking && available) {
						void this.openProjectBase(base)
							.then(() => this.refreshDashboards())
							.catch((error: unknown) => {
								this.showError(error);
							});
					}
					return available;
				},
			});
		}
		this.addCommand({
			id: 'open-manuscript-stream',
			name: this.globalT('commands.openManuscriptStream'),
			icon: 'scroll-text',
			checkCallback: (checking) => {
				const available = this.settings.recentProjectPath !== null;
				if (!checking && available) void this.openCurrentManuscript();
				return available;
			},
		});
		this.addCommand({
			id: 'open-story-structure',
			name: this.globalT('commands.openStoryStructure'),
			icon: 'orbit',
			checkCallback: (checking) => {
				const available = this.workspaceOffered();
				if (!checking && available) {
					void this.openStoryStructure().catch((error: unknown) => {
						this.showError(error);
					});
				}
				return available;
			},
		});
		this.addCommand({
			// Keep the ID stable for existing hotkeys; the display name follows the workspace tab.
			id: 'open-ordered-corkboard',
			name: this.globalT('commands.openCorkboard'),
			icon: 'kanban',
			checkCallback: (checking) => {
				const available = this.workspaceOffered();
				if (!checking && available) {
					void this.openStoryStructure('corkboard-ordered').catch(
						(error: unknown) => {
							this.showError(error);
						},
					);
				}
				return available;
			},
		});
		this.addCommand({
			id: 'open-freeform',
			name: this.globalT('commands.openFreeform'),
			icon: 'workflow',
			checkCallback: (checking) => {
				const available = this.workspaceOffered();
				if (!checking && available) {
					// The tab's saved key is the one it has always had, so layouts kept before the canvas was built still open.
					void this.openStoryStructure('corkboard-freeform').catch((error: unknown) => {
						this.showError(error);
					});
				}
				return available;
			},
		});
		this.addCommand({
			id: 'open-timeline',
			name: this.globalT('commands.openTimeline'),
			icon: 'chart-gantt',
			checkCallback: (checking) => {
				const available = this.workspaceOffered();
				if (!checking && available) {
					void this.openStoryStructure('timeline').catch((error: unknown) => {
						this.showError(error);
					});
				}
				return available;
			},
		});
		this.addCommand({
			id: 'open-beat-sheet',
			name: this.globalT('commands.openBeatSheet'),
			icon: 'sheet',
			checkCallback: (checking) => {
				const available = this.workspaceOffered();
				if (!checking && available) {
					void this.openStoryStructure('beat-sheet').catch((error: unknown) => {
						this.showError(error);
					});
				}
				return available;
			},
		});
		this.addCommand({
			id: 'open-relationship-graph',
			name: this.globalT('commands.openRelationshipGraph'),
			icon: 'network',
			checkCallback: (checking) => {
				const available = this.workspaceOffered();
				if (!checking && available) {
					void this.openStoryStructure('relationship-graph').catch((error: unknown) => {
						this.showError(error);
					});
				}
				return available;
			},
		});
		this.addCommand({
			id: 'open-scene-manuscript-graph',
			name: this.globalT('commands.openSceneManuscriptGraph'),
			icon: 'git-fork',
			checkCallback: (checking) => {
				const available = this.settings.recentProjectPath !== null;
				if (!checking && available) {
					const bridge = this.relationshipGraph();
					void bridge
						.openSceneManuscriptGraph()
						.then((opening) => {
							if (opening === 'disabled') new Notice(bridge.t('relationshipGraph.sceneManuscript.disabled'));
							if (opening === 'unavailable') new Notice(bridge.t('relationshipGraph.sceneManuscript.unavailable'));
						})
						.catch((error: unknown) => {
							this.showError(error);
						});
				}
				return available;
			},
		});
		this.addCommand({
			id: 'migrate-member-notes',
			name: this.globalT('commands.migrateMemberNotes'),
			icon: 'file-up',
			checkCallback: (checking) => {
				const available = this.settings.recentProjectPath !== null;
				if (!checking && available) {
					void this.migrateMemberNotes()
						.then(({ migrated, skipped }) => {
							new Notice(
								this.t('messages.migrateMemberNotesDone', {
									migrated,
									skipped,
								}),
							);
						})
						.catch((error: unknown) => {
							this.showError(error);
						});
				}
				return available;
			},
		});
		this.addCommand({
			id: 'split-manuscript-segment',
			name: this.globalT('commands.splitManuscriptSegment'),
			icon: 'scissors',
			checkCallback: (checking) => {
				const view = this.activeManuscriptView();
				// Only offered where there is a caret to split at.
				const available = view !== null && view.editingSegment() !== null;
				if (!checking && available) {
					void view.splitActiveSegment().catch((error: unknown) => {
						this.showError(error);
					});
				}
				return available;
			},
		});
		// Moving about in a manuscript, and growing one, from the keyboard. Each is
		// offered whenever a stream is the view in front of the author, which is
		// what makes them findable: a command nobody can see is a command nobody
		// can bind a key to either.
		const inStream = (
			run: (view: SnowflakeManuscriptView) => Promise<void>,
			ready: (view: SnowflakeManuscriptView) => boolean = (view) =>
				view.hasSegments(),
		) =>
			(checking: boolean): boolean => {
				const view = this.activeManuscriptView();
				const available = view !== null && ready(view);
				if (!checking && available) {
					void run(view).catch((error: unknown) => {
						this.showError(error);
					});
				}
				return available;
			};
		this.addCommand({
			id: 'manuscript-next-segment',
			name: this.globalT('commands.manuscriptNextSegment'),
			icon: 'chevrons-down',
			checkCallback: inStream((view) => view.goToSegment(1)),
		});
		this.addCommand({
			id: 'manuscript-previous-segment',
			name: this.globalT('commands.manuscriptPreviousSegment'),
			icon: 'chevrons-up',
			checkCallback: inStream((view) => view.goToSegment(-1)),
		});
		this.addCommand({
			id: 'manuscript-back-to-anchor',
			name: this.globalT('commands.manuscriptBackToAnchor'),
			icon: 'corner-up-left',
			checkCallback: inStream((view) => view.goToAnchor()),
		});
		// The manuscript exported in the format the settings name: the whole
		// book from the stream, and the note the page is centred on, written,
		// or copied as plain text.
		this.addCommand({
			id: 'export-manuscript',
			name: this.globalT('commands.exportManuscript'),
			icon: 'book-down',
			checkCallback: inStream((view) => view.exportWholeManuscript()),
		});
		this.addCommand({
			id: 'export-manuscript-note',
			name: this.globalT('commands.exportManuscriptNote'),
			icon: 'file-down',
			checkCallback: inStream(
				(view) => view.exportActiveSegment(),
				(view) => view.activeSegment() !== null,
			),
		});
		this.addCommand({
			id: 'copy-manuscript-note',
			name: this.globalT('commands.copyManuscriptNote'),
			icon: 'copy',
			checkCallback: inStream(
				(view) => view.copyActiveSegment(),
				(view) => view.activeSegment() !== null,
			),
		});
		// The find bar, from the palette as from Mod+F and Mod+Alt+F, so a key
		// of the author's own can be bound to it.
		this.addCommand({
			id: 'search-manuscript',
			name: this.globalT('commands.searchManuscript'),
			icon: 'search',
			checkCallback: inStream((view) => {
				view.openSearch(false);
				return Promise.resolve();
			}),
		});
		this.addCommand({
			id: 'search-replace-manuscript',
			name: this.globalT('commands.searchReplaceManuscript'),
			icon: 'replace',
			checkCallback: inStream(
				(view) => {
					view.openSearch(true);
					return Promise.resolve();
				},
				(view) => view.hasSegments() && view.canReplace(),
			),
		});
		this.addCommand({
			id: 'manuscript-insert-note-after',
			name: this.globalT('commands.manuscriptInsertAfter'),
			icon: 'file-plus',
			checkCallback: inStream((view) => view.insertBesideActive('after')),
		});
		this.addCommand({
			id: 'manuscript-insert-note-before',
			name: this.globalT('commands.manuscriptInsertBefore'),
			icon: 'file-plus',
			checkCallback: inStream((view) => view.insertBesideActive('before')),
		});
		this.addCommand({
			id: 'manuscript-stop-editing',
			name: this.globalT('commands.manuscriptStopEditing'),
			icon: 'pencil-off',
			checkCallback: inStream(
				(view) => view.stopEditing(),
				(view) => view.isEditing(),
			),
		});
		this.addCommand({
			id: 'toggle-manuscript-note-paths',
			name: this.globalT('commands.toggleManuscriptPath'),
			icon: 'folder-tree',
			callback: () => {
				void this.toggleManuscriptHeader('showManuscriptPath').catch(
					(error: unknown) => {
						this.showError(error);
					},
				);
			},
		});
		this.addCommand({
			id: 'toggle-manuscript-order-numbers',
			name: this.globalT('commands.toggleManuscriptSequence'),
			icon: 'hash',
			callback: () => {
				void this.toggleManuscriptHeader('showManuscriptSequence').catch(
					(error: unknown) => {
						this.showError(error);
					},
				);
			},
		});
		this.addCommand({
			id: 'toggle-manuscript-contents',
			name: this.globalT('commands.toggleManuscriptContents'),
			icon: 'table-of-contents',
			callback: () => {
				void this.toggleManuscriptContents().catch((error: unknown) => {
					this.showError(error);
				});
			},
		});
		// The writing modes, offered where they act: while a stream is in front,
		// and while a note they reach is in front too -- typewriter scrolling
		// in any note the typography dresses, focus mode in a project's.
		// The toolbars' buttons walk the levels; the palette names them — one
		// command per focus mode level, so a key can be bound to the exact
		// depth wanted rather than cycling through the rest.
		const typewriterInStream = inStream(
			() => this.toggleManuscriptMode('typewriter'),
			() => true,
		);
		this.addCommand({
			id: 'toggle-typewriter-scrolling',
			name: this.globalT('commands.toggleManuscriptTypewriter'),
			icon: 'align-vertical-space-around',
			checkCallback: (checking) => {
				if (typewriterInStream(checking)) return true;
				const path = this.app.workspace.getActiveViewOfType(MarkdownView)?.file?.path;
				const available = path !== undefined && this.notePresentation?.wears(path) === true;
				if (!checking && available) {
					void this.toggleManuscriptMode('typewriter').catch((error: unknown) => {
						this.showError(error);
					});
				}
				return available;
			},
		});
		for (const level of ['off', 'on', 'deep', 'solo'] as const) {
			this.addCommand({
				id: `set-focus-mode-${level}`,
				name: this.globalT(`commands.setFocusMode.${level}`),
				icon: level === 'off' ? 'scan' : 'focus',
				checkCallback: (checking) => {
					// Solo is the desktop's: a phone or tablet goes no deeper than deep.
					const available =
						(level !== 'solo' || !isMobileDevice()) &&
						(this.activeManuscriptView() !== null || this.activeProjectNote() !== null);
					if (!checking && available) {
						void this.setManuscriptFocus(level).catch((error: unknown) => {
							this.showError(error);
						});
					}
					return available;
				},
			});
		}
		this.addCommand({
			id: 'close-manuscript-stream',
			name: this.globalT('commands.closeManuscriptStream'),
			icon: 'x',
			checkCallback: inStream(
				async (view) => {
					view.leaf.detach();
					return Promise.resolve();
				},
				() => true,
			),
		});
		this.addCommand({
			id: 'repair-project',
			name: this.globalT('commands.openHealthChecker'),
			icon: 'shield-check',
			checkCallback: (checking) => {
				const available = this.settings.recentProjectPath !== null;
				if (!checking && available) {
					void this.checkCurrentProject()
						.then((report) => {
							this.showRepairReport(report);
							return this.refreshDashboards();
						})
						.catch((error: unknown) => {
							this.showError(error);
						});
				}
				return available;
			},
		});
	}

	/**
	 * This plugin's own items in the note context menu, wherever Obsidian raises
	 * one: the file explorer, a tab header, the search results, the manuscript.
	 *
	 * Grouped into a section of their own under a heading, because they are the
	 * only items in that menu written in the project's language while everything
	 * around them follows Obsidian's. Unlabelled, two sentences in Chinese in the
	 * middle of an English menu read as a fault rather than as a boundary.
	 */
	private registerFileMenu(): void {
		this.registerEvent(
			this.app.workspace.on('file-menu', (menu, file, source) => {
				// Not our own menu: the stream adds these before it asks Obsidian
				// for the rest, and would otherwise be answered by itself.
				if (source === MANUSCRIPT_VIEW_TYPE) return;
				// A folder in a note's breadcrumb answers as its row in the explorer
				// does: the one menu had the explorer's name until Obsidian 1.16.
				const explorer = isExplorerMenuSource(source);
				// While arrange mode is on, the explorer's menu carries the move
				// items in the plugin's section, ahead of the standing entries.
				const arrange = explorer ? (this.explorer?.arrangeMenu(file) ?? null) : null;
				const head = this.menuHeading(menu);
				// The explorer's own menu is where notes are brought into the stream.
				const bring = explorer
					? (within: Menu) => {
							this.addStreamImportItem(within, [file], head.put);
						}
					: undefined;
				if (file instanceof TFile && this.touchesProject(file.path)) {
					head.done();
					// The import stands between the doors into the project and
					// File recovery, where the section puts it.
					this.addProjectMenuSection(
						menu,
						file.path,
						undefined,
						arrange === null ? undefined : (lead) => arrange(lead, EXPLORER_MENU_SECTION),
						bring,
					);
				} else {
					if (arrange !== null) {
						head.put(this.menuTranslator(file.path));
						arrange(menu, EXPLORER_MENU_SECTION);
					}
					bring?.(menu);
				}
			}),
		);
		// Several entries picked at once: their menu offers the import alone,
		// since the standing entries are one note's.
		this.registerEvent(
			this.app.workspace.on('files-menu', (menu, files, source) => {
				if (source !== EXPLORER_MENU_SOURCE) return;
				this.addStreamImportItem(menu, files, this.menuHeading(menu).put);
			}),
		);
	}

	/** A file menu's words: the language of the project the entry is in, else the current one's. */
	private menuTranslator(path: string): Translate {
		const locale = this.projectLocaleOfPath(path);
		return (key, vars) => this.translateForProject(locale, key, vars);
	}

	/**
	 * The plugin's heading over its share of a menu, put up once by whichever
	 * entry comes first, in that entry's words, or marked done by a section
	 * that draws its own.
	 */
	private menuHeading(menu: Menu): { put: (t: Translate) => void; done: () => void } {
		let headed = false;
		return {
			done: () => {
				headed = true;
			},
			put: (t) => {
				if (headed) return;
				headed = true;
				menu.addItem((item) =>
					item.setSection(EXPLORER_MENU_SECTION).setIsLabel(true).setTitle(t('plugin.name')),
				);
			},
		};
	}

	/**
	 * The explorer's way into the stream: the Markdown and plain-text notes
	 * among the entries under the pointer, folders opened all the way down,
	 * brought into the current project's manuscript at a place of the
	 * author's choosing. A note from elsewhere is copied. A note that lies
	 * in the manuscript folder already comes as itself, so it is never
	 * doubled: the stream's own note is moved to the place, and one the
	 * stream does not list is added where it lies. Offered on every folder
	 * and every note while a project is current and can be written, so the
	 * item is never missing where one would look for it: what the selection
	 * holds for the stream, nothing included, is the dialog's to say.
	 */
	private addStreamImportItem(
		menu: Menu,
		files: readonly TAbstractFile[],
		head: (t: Translate) => void,
	): void {
		const target = this.streamImportTarget();
		if (target === null || !offersStreamImport(files)) return;
		// The item speaks the language of the project the notes land in, as the
		// dialog and the notice after it do, whichever project the entry is in.
		const t: Translate = (key, vars) => this.translateForProject(target.locale, key, vars);
		head(t);
		// Over the stream's own notes alone nothing is brought in, and the
		// item says what it does there.
		const moving = this.picksStreamNotesAlone(files, target);
		menu.addItem((item) =>
			item
				.setSection(EXPLORER_MENU_SECTION)
				.setTitle(t(moving ? 'manuscript.menu.moveInStream' : 'manuscript.menu.importToStream'))
				.setIcon(moving ? 'corner-down-right' : 'file-input')
				.onClick(() => {
					// The plan is drawn up when the item is chosen, from the vault
					// as it stands then.
					void this.importIntoStream(target.projectFile, files).catch((error: unknown) => {
						this.showError(error);
					});
				}),
		);
	}

	/**
	 * Whether the entries under the pointer are notes of the project's
	 * stream and nothing else, going by the stamp the index holds for each.
	 * It words the menu's item and no more: the dialog reads the stream
	 * itself, and says what each note comes as.
	 */
	private picksStreamNotesAlone(files: readonly TAbstractFile[], target: ProjectRef): boolean {
		const inFolder = this.projects.manuscript.inManuscriptFolderOf(target);
		return (
			files.length > 0 &&
			files.every((file) => {
				if (!(file instanceof TFile) || file.extension.toLowerCase() !== 'md') return false;
				if (!inFolder(file.path)) return false;
				const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
				return (
					frontmatter !== undefined &&
					projectIdOf(frontmatter) === target.id &&
					documentTypeOf(frontmatter) === 'draft'
				);
			})
		);
	}

	/**
	 * What telling a selection's notes apart rests on: the explorer's own
	 * order, the notes the stream lists as it reads now, the folder it
	 * keeps them in, every project's manuscript folder, and the stamp a
	 * project puts on the notes it keeps.
	 */
	private streamImportDeps(target: ProjectRef, listed: ReadonlySet<string>): StreamImportDeps {
		return {
			children: explorerOrder(this.app),
			root: () => this.app.vault.getRoot(),
			inStream: (path) => listed.has(path),
			inStreamFolder: this.projects.manuscript.inManuscriptFolderOf(target),
			// Prose wherever it stands under a project's manuscript folder: a
			// chapter, whatever it is stamped, and a template is not one.
			inManuscript: (path) =>
				isManuscriptPath(path, projectRootContaining(path, this.explorerRoots)),
			// A project's sheets, cards and templates, its metadata note among
			// them, hold a form and no prose; a note of the author's in a
			// project folder carries no stamp and comes like any other.
			isRecord: (file) => this.projectIdOfFile(file) !== null,
		};
	}

	/** The project an explorer import lands in: the current one, while it can be written. */
	private streamImportTarget(): ProjectRef | null {
		const recent = this.settings.recentProjectPath;
		if (recent === null) return null;
		const ref = this.projectRefAtPath(recent);
		return ref === null || ref.readOnly ? null : ref;
	}

	/**
	 * Brings a selection's notes into the project's manuscript where the
	 * author says, once they have agreed: what comes, where it goes and
	 * whether the chapter count takes it in are the dialog's three answers.
	 * A note from elsewhere is copied, which cannot be taken back. A note
	 * lying in the manuscript folder comes as itself: the stream's own is
	 * moved, and one the stream does not list is added where it lies.
	 *
	 * The import is the dialog's own work, as a new note's and a split's
	 * are: it stays up over the stream until the run has ended. A run
	 * renames notes and writes positions, so no other change to the
	 * manuscript may be begun under it, and a quit waits for it as for any
	 * form's save. A run that stops closes the dialog and is handed on.
	 */
	async importIntoStream(projectPath: string, picked: readonly TAbstractFile[]): Promise<void> {
		const project = await this.projects.loadProject(projectPath);
		const t = (key: string, vars?: Record<string, string | number>): string =>
			this.translateForProject(project.locale, key, vars);
		if (project.readOnly) throw new Error(t('errors.readOnly'));
		const numbering = this.chapterNumbering();
		// The stream as it reads now: the places the dialog offers, and what
		// tells its own notes from every other note in its folder.
		const listed = await this.projects.manuscript.listSegmentsFromFiles(project);
		const plan = planStreamImport(
			picked,
			this.streamImportDeps(project, new Set(listed.map((note) => note.path))),
		);
		await promptForStreamImport(
			this.app,
			t,
			{ project: project.title, notes: listed, plan, numbering },
			(choice) => this.runStreamImport(project, t, plan, numbering, choice),
		);
	}

	/**
	 * An import as the author settled it in the dialog, run to its end.
	 *
	 * The open streams are told, and a notice says what landed and what was
	 * left where it was, the notes moved apart from the notes brought in.
	 * An import that stops partway says what landed before it did, and the
	 * streams are told all the same.
	 */
	private async runStreamImport(
		project: ProjectSnapshot,
		t: Translate,
		plan: StreamImportPlan,
		numbering: ChapterNumbering | null,
		choice: StreamImportChoice,
	): Promise<void> {
		const manuscript = this.projects.manuscript;
		const entries = importEntries(plan, choice.records);
		const placement = normalizedPlacement(choice.placement);
		const landed: string[] = [];
		/** How many of the run's notes are the stream's own: they land first, and all or none. */
		let moves = 0;
		let renumbered: SegmentRenameOutcome = { renamed: [], skipped: [] };
		try {
			// Read first, so the count is taken over what can still come: a note
			// gone since the menu opened is passed over, and leaves no hole.
			const run = await manuscript.readImportRun(
				project,
				entries.map(
					(entry): ImportSource =>
						isHeldKind(entry.kind) ? { held: entry.file.path } : { copy: entry.file.path },
				),
			);
			// The manuscript as it reads now, which is what the numbers go by.
			const notes = await manuscript.listSegmentsFromFiles(project);
			moves = run.filter((item) => 'move' in item).length;
			const fresh = run.length - moves;
			// The count with the stream's own notes set down and the first
			// `made` of the others among them, which is where a run that stops
			// partway leaves it.
			const arranged = (made: number): ReturnType<typeof proposeChapterArrangementPlacement> => {
				if (!choice.renumber || numbering === null) return null;
				let taken = 0;
				const among = run.flatMap((item): PlacedRunItem[] => {
					if ('move' in item) return [{ held: item.move }];
					if (taken >= made) return [];
					taken += 1;
					return [{ incoming: 'draft' in item ? item.draft.title : item.title }];
				});
				return proposeChapterArrangementPlacement(notes, placement, among, numbering);
			};
			const whole = arranged(fresh);
			// Under the number it takes, where the count takes the run in: a
			// heading that named the note follows its new name. The stream's
			// own note is named by the renames below, like its neighbours.
			const items = run.map((item, index): SegmentRunItem => {
				const title = whole?.titles[index];
				if (title === undefined || 'move' in item) return item;
				return 'draft' in item
					? { draft: retitledDraft(item.draft, title) }
					: { join: item.join, title };
			});
			const made = await this.placeImport(t, () =>
				manuscript.setRunDownAt(
					project,
					items,
					placement,
					(count) => {
						const settled = count === fresh ? whole : arranged(count);
						if (settled === null) return [];
						return [
							...followerRenames(settled),
							...followerRenames({ followers: settled.moved, paths: settled.paths }),
						];
					},
					{
						userInput: false,
						onLanded: (path) => {
							landed.push(path);
						},
					},
				),
			);
			renumbered = made.renumbered;
		} catch (error) {
			// What landed before the stop is in the manuscript to stay, and is said so.
			const shifted = Math.min(moves, landed.length);
			if (shifted > 0) {
				new Notice(counted(t, 'messages.streamMoved', shifted, { project: project.title }));
			}
			if (landed.length > shifted) {
				new Notice(
					counted(t, 'messages.streamImportStopped', landed.length - shifted, { project: project.title }),
				);
			}
			throw error;
		} finally {
			await this.refreshManuscriptStreams();
		}
		if (landed.length === 0) {
			// Every note chosen had gone by the time the author agreed.
			new Notice(t('messages.streamImportedNone', { project: project.title }));
			return;
		}
		// A note gone since the menu opened was passed over, and is left behind
		// like the rest: the records not asked for, and what no import takes.
		const left =
			plan.skipped + plan.inStream + (plan.entries.length - entries.length) + (entries.length - landed.length);
		const shifted = Math.min(moves, landed.length);
		const brought = landed.length - shifted;
		// What was left behind is said once: with the notes brought in where
		// there are any, and with the notes moved where there are none.
		if (shifted > 0) {
			new Notice(
				counted(t, brought === 0 && left > 0 ? 'messages.streamMovedSkipped' : 'messages.streamMoved', shifted, {
					project: project.title,
					skipped: left,
				}),
			);
		}
		if (brought > 0) {
			new Notice(
				counted(t, left > 0 ? 'messages.streamImportedSkipped' : 'messages.streamImported', brought, {
					project: project.title,
					skipped: left,
				}),
			);
		}
		this.noticeRenumbered(renumbered, t);
	}

	/** Runs an import, with a renumbering it cannot finish said in the plugin's own words. */
	private async placeImport<T>(t: Translate, place: () => Promise<T>): Promise<T> {
		try {
			return await place();
		} catch (error) {
			throw this.renumberError(error, t);
		}
	}

	/**
	 * A project note's share of the stream's menu: its selected words made
	 * into an entity or a sticky note, and the note or the words written out
	 * as plain text. The whole manuscript is the stream's to write out, so it
	 * is not offered here, and a note of no project is left to Obsidian.
	 */
	private addNoteSelectionEntries(
		menu: Menu,
		editor: Editor,
		info: MarkdownView | MarkdownFileInfo,
		path: string,
		section: string,
		head: () => void,
	): void {
		if (this.noteProjectRoot(path) === null) return;
		const locale = this.projectLocaleOfPath(path);
		const t = (key: string, vars?: Record<string, string | number>): string =>
			this.translateForProject(locale, key, vars);
		head();
		this.addSelectionEntries(menu, {
			t,
			section,
			selection: editor.getSelection(),
			projectPath: path,
			// What the editor holds is saved first, as the bar's button saves it.
			exportNote: () =>
				(info instanceof MarkdownView ? info.save() : Promise.resolve()).then(() =>
					this.exportNote(path),
				),
			exportSelection: (text) => this.exportPassage(path, text),
		});
	}

	/**
	 * The section itself, shared by the file menu and the manuscript's own.
	 *
	 * `source` is where the menu was raised, so the section can leave out the way
	 * back to somewhere the author is already standing. `between` draws what
	 * stands after the doors into the project and before File recovery.
	 */
	addProjectMenuSection(
		menu: Menu,
		path: string,
		source?: string,
		lead?: (menu: Menu) => void,
		between?: (menu: Menu) => void,
	): void {
		const locale = this.projectLocaleOfPath(path);
		const t = (key: string): string => this.translateForProject(locale, key);
		const section = 'snowflake-method';
		menu.addItem((item) =>
			item.setSection(section).setIsLabel(true).setTitle(t('plugin.name')),
		);
		// What the click itself was about leads the group, ahead of the
		// standing entries: a mention under the pointer outranks the doors
		// that are always there.
		lead?.(menu);
		// The doors into the project, the dashboard's first, then what the
		// menu brings in, then Obsidian's own dialog.
		menu.addItem((item) =>
			item
				.setSection(section)
				.setTitle(t('commands.openDashboard'))
				.setIcon('snowflake')
				.onClick(() => {
					void this.openDashboardFor(path).catch((error: unknown) => {
						this.showError(error);
					});
				}),
		);
		if (source !== MANUSCRIPT_VIEW_TYPE) {
			menu.addItem((item) =>
				item
					.setSection(section)
					.setTitle(t('commands.openManuscriptStream'))
					.setIcon('scroll-text')
					.onClick(() => {
						void this.openManuscriptFor(path).catch((error: unknown) => {
							this.showError(error);
						});
					}),
			);
		}
		between?.(menu);
		// Obsidian's own File recovery dialog on this note, where its versions
		// are read and restored: the history counts them, the dialog keeps them.
		addOpenFileRecoveryItem(menu, {
			t,
			section,
			state: fileRecoveryAvailability(this.app).state,
			open: () => openFileRecovery(this.app, path),
			notice: (message) => {
				new Notice(message);
			},
		});
	}

	/**
	 * The plugin's hand in the file explorer, started once the layout is
	 * ready so the explorer's rows exist to be dressed, and not at all while
	 * its scope is off. Everything it needs of the plugin is handed over as
	 * closures, so the private members stay private; its cleanup rides a life
	 * of its own within the plugin's, which turning the scope off ends early.
	 */
	private startExplorer(): void {
		if (this.explorer !== null || this.settings.explorerScope === 'off') return;
		const life = new Component();
		const explorer = new ExplorerEnhancer({
			app: this.app,
			plugin: life,
			t: this.globalT,
			settings: () => this.settings,
			// The explorer's choices are read by the explorer alone, so saving
			// one is no change to what a dashboard draws.
			saveOrders: (next) => {
				this.settings.explorerOrders = next;
				this.armSettingsSave();
			},
			saveToggle: (key, value) => {
				this.settings[key] = value;
				this.armSettingsSave();
				// The immersive row stands on the settings page; a button press
				// or the command must not leave it showing the old value.
				this.settingTab?.refreshRows();
			},
			projectRootOf: (path) => projectRootContaining(path, this.explorerRoots),
			saveFolds: (paths) => {
				this.settings.explorerImmersiveFolds = [...paths];
				this.armSettingsSave();
			},
			// The project the sidebars show: the one a dashboard, a workspace or
			// a manuscript tab last brought to the front, never the note under
			// the cursor, so the cover and the sidebars always agree.
			currentProjectRoot: () => {
				const recent = this.settings.recentProjectPath;
				return recent === null ? null : projectRootContaining(recent, this.explorerRoots);
			},
			pluginFolders: () => ({
				root: this.settings.projectRoot.length === 0 ? '/' : this.settings.projectRoot,
				archive: projectArchiveRoot(this.settings.projectRoot),
				exports:
					this.settings.exportFolder.length > 0
						? this.settings.exportFolder
						: projectExportRoot(this.settings.projectRoot),
			}),
			countNote: async (path) => {
				const count = await this.projects.writingCount.countNote(
					path,
					this.writingCountOptions(),
				);
				return count === null ? null : count.total;
			},
			noteCounted: (path) => {
				// A note outside every project was read for its number alone;
				// its text is let go, so a whole-vault count keeps no library.
				if (projectRootContaining(path, this.explorerRoots) === null) {
					this.projects.repository.forget(path);
				}
			},
			breathe: () =>
				new Promise((resolve) => {
					this.app.workspace.containerEl.win.setTimeout(resolve, 0);
				}),
			locale: () =>
				intlLocaleOf(resolveGlobalLocale(this.settings.uiLocale, moment.locale())),
			notice: (text) => {
				new Notice(text);
			},
			shortcuts: () => this.explorerShortcuts(),
		});
		this.explorer = explorer;
		this.explorerLife = life;
		// Tools made after a scan have not heard its roster: the next scan
		// tells them, whether or not the roster moved.
		this.rosterSignature = null;
		life.register(() => {
			explorer.dispose();
			if (this.explorer === explorer) this.explorer = null;
		});
		this.addChild(life);
		explorer.start();
	}

	/**
	 * Takes the explorer tools away whole, as unloading the plugin would: the
	 * buttons, the patches, the listeners and the dress on every row. The
	 * explorer is left as Obsidian draws it.
	 */
	private stopExplorer(): void {
		const life = this.explorerLife;
		if (life === null) return;
		this.explorerLife = null;
		this.removeChild(life);
	}

	/**
	 * The arranged order and the folds the immersive cover saved, carried
	 * through a rename or a delete (`newPath` null) while the explorer tools
	 * are away, which follow these themselves while they run. The tools prune
	 * whatever their record names that the vault no longer has when they come
	 * back, so a name changed meanwhile would otherwise lose its place.
	 */
	private carryExplorerChoices(oldPath: string, newPath: string | null): void {
		if (this.explorer !== null) return;
		const orders =
			newPath === null
				? deleteFromOrders(this.settings.explorerOrders, oldPath)
				: renameInOrders(this.settings.explorerOrders, oldPath, newPath);
		const saved = this.settings.explorerImmersiveFolds;
		const folds = saved.flatMap((path) => {
			if (newPath !== null) return [movedWithRename(path, oldPath, newPath) ?? path];
			return isPathAtOrBelow(path, oldPath) ? [] : [path];
		});
		const foldsMoved =
			folds.length !== saved.length || folds.some((path, index) => path !== saved[index]);
		if (orders === this.settings.explorerOrders && !foldsMoved) return;
		this.settings.explorerOrders = orders;
		if (foldsMoved) this.settings.explorerImmersiveFolds = folds;
		this.armSettingsSave();
	}

	/**
	 * The explorer tools after a change to their settings: gone while the
	 * scope is off, started afresh when it comes back, and otherwise
	 * repainted. Never started before the layout is ready, whose rows they
	 * dress.
	 */
	private syncExplorer(key: string): void {
		if (this.settings.explorerScope === 'off') this.stopExplorer();
		else if (this.explorer !== null) this.explorer.settingsChanged(key);
		else if (this.app.workspace.layoutReady) this.startExplorer();
	}

	private async toggleExplorerTidy(): Promise<void> {
		this.settings.explorerTidy = !this.settings.explorerTidy;
		await this.saveSettings();
		await this.handleSettingsChanged('explorerTidy');
		new Notice(
			this.globalT(
				this.settings.explorerTidy
					? 'commands.explorerTidyEnabled'
					: 'commands.explorerTidyDisabled',
			),
		);
	}

	private toggleExplorerArrange(): void {
		const explorer = this.explorer;
		if (explorer === null) return;
		const before = explorer.arranging;
		const on = explorer.toggleArrange(undefined, { hint: false });
		// Unchanged means the mode was blocked, and the explorer said by what.
		if (on === before) return;
		new Notice(
			this.globalT(on ? 'commands.explorerArrangeEnabled' : 'commands.explorerArrangeDisabled'),
		);
	}

	private toggleExplorerImmersive(): void {
		const explorer = this.explorer;
		if (explorer === null) return;
		const before = this.settings.explorerImmersive;
		const on = explorer.setImmersive(!before);
		if (on === before) return;
		new Notice(
			this.globalT(on ? 'commands.explorerImmersiveEnabled' : 'commands.explorerImmersiveDisabled'),
		);
	}

	private async toggleExplorerCounts(): Promise<void> {
		this.settings.explorerCounts = !this.settings.explorerCounts;
		await this.saveSettings();
		await this.handleSettingsChanged('explorerCounts');
		new Notice(
			this.globalT(
				this.settings.explorerCounts
					? 'commands.explorerCountsEnabled'
					: 'commands.explorerCountsDisabled',
			),
		);
	}

	/** The language of whichever project owns a path, for menu text. */
	private projectLocaleOfPath(path: string): ProjectLanguage | null {
		const projectId = this.projectIdOfPath(path);
		const locale =
			projectId === null ? undefined : this.projectLocalesById.get(projectId);
		return locale ?? this.currentProjectLocale;
	}

	/** The project a note belongs to, found from the roots already discovered. */
	private async projectOfPath(path: string): Promise<ProjectSnapshot | null> {
		for (const rootPath of this.knownProjectRoots) {
			if (!isPathAtOrBelow(path, rootPath)) continue;
			for (const project of await this.discoverProjects()) {
				if (project.rootPath === rootPath) {
					return this.projects.loadProject(project.projectFile);
				}
			}
		}
		return this.resolveProject(null);
	}

	private async openManuscriptFor(path: string): Promise<void> {
		const project = await this.projectOfPath(path);
		if (project === null) {
			new Notice(this.projectT('messages.noCurrentProject'));
			return;
		}
		const segments = await this.projects.manuscript.listSegments(project);
		const anchor = segments.find((segment) => segment.path === path)?.path ?? null;
		await this.openManuscriptStream(project.projectFile, anchor);
	}

	private async openDashboardFor(path: string): Promise<void> {
		const project = await this.projectOfPath(path);
		if (project === null) {
			new Notice(this.projectT('messages.noCurrentProject'));
			return;
		}
		await this.selectProject(project.projectFile);
		await this.openDashboard();
	}

	/**
	 * What the plugin still owes the disk is sent on its way at the two
	 * moments a timer cannot be trusted to fire: the app quitting, and the
	 * app going out of sight.
	 *
	 * A quit used to be held by two tasks added every time, with or without
	 * anything to save. The app shows its saving screen for any task at all,
	 * and a task that settles at once leaves the window on that screen until
	 * the three-second fallback destroys it, so every quit took three
	 * seconds. Those three seconds were also, by accident, what let the
	 * writes waiting on a timer land: a chapter's last words wait 0.8 s for
	 * the typing to pause. With the hold gone they are written by name here
	 * instead, and a quit with nothing to write is held by nothing.
	 */
	private registerSettling(): void {
		this.registerEvent(
			this.app.workspace.on('quit', (tasks) => {
				holdQuit(tasks, this.settleForQuit(), window);
				// What is owed has been sent, and the window that now goes out
				// of sight is going for good: nothing more is started in it.
				this.pageLeaving = true;
			}),
		);
		// A phone takes a hidden app away without a word, and its timers may
		// never fire again: what was typed is written as the app goes out of
		// sight, and the editors are left exactly as they stand for its
		// return. On the desktop the same costs a write the timer would have
		// made a moment later.
		//
		// A page being reloaded or closed reports itself hidden as well, after
		// saying it is leaving, and no quit is announced for a reload. A
		// write started then never finishes: the app writes a file in place,
		// so the settings file was left empty, and the next load took its
		// defaults for what the author had chosen. So the leaving is heard
		// first, and nothing is settled once it has been said.
		const doc = this.app.workspace.containerEl.doc;
		this.registerDomEvent(this.app.workspace.containerEl.win, 'pagehide', (event) => {
			// Only a page being thrown away is leaving. One set aside whole,
			// to be shown again, is still to write what it holds as it goes
			// out of sight.
			if (!event.persisted) this.pageLeaving = true;
		});
		this.registerDomEvent(doc, 'visibilitychange', () => {
			if (doc.hidden && !this.pageLeaving) this.settleOutOfSight();
		});
	}

	/**
	 * The text the writing surfaces hold and the vault does not: every
	 * stream's and every sticky note's, sent to its note with the editor left
	 * open. Null where there is none.
	 */
	private settleWriting(): Promise<void> | null {
		const writes: Promise<unknown>[] = [];
		// One at a time, each on its own: a stream that cannot answer must
		// not leave the next one's words, or the sticky notes', unsent.
		const ask = (settle: () => Promise<unknown> | null): void => {
			try {
				const pending = settle();
				if (pending !== null) writes.push(pending);
			} catch (error) {
				console.error('Snowflake: a writing surface could not settle', error);
			}
		};
		for (const leaf of this.app.workspace.getLeavesOfType(MANUSCRIPT_VIEW_TYPE)) {
			const view = leaf.view;
			if (view instanceof SnowflakeManuscriptView) ask(() => view.settleSaves());
		}
		ask(() => this.stickyNoteHub.claims.settleAll());
		if (writes.length === 0) return null;
		return Promise.allSettled(writes).then(() => undefined);
	}

	/** The app went out of sight: what was typed goes to the disk, and nothing is taken down. */
	private settleOutOfSight(): void {
		if (this.unloading || this.pageLeaving) return;
		const steps: (() => void)[] = [
			() => void this.settleWriting(),
			// Not where the vault is a folder on this computer's disk. There
			// the settings file is written in place, emptied first, and a hidden
			// window is the one place the app can die mid-write with no word
			// said; the timer the save waits on fires all the same while the
			// app lives. A note's save reads its note first, and cannot empty it.
			() => {
				if (this.vaultDisk() === null) void this.settleSettings()?.catch(() => undefined);
			},
			() => this.sessions.checkpoint(),
			() => {
				for (const layer of this.stickyLayers.values()) layer.settle();
			},
			// The reconcile a note's write asked for a moment ago: its timer is
			// one more that a hidden app may never see fire.
			() => void this.settleFieldsReconcile(),
		];
		// The workspaces' boards, each on its own as the streams are: a card's
		// words are written on a blur, which a tablet sent to the background
		// may never send. Nothing is taken down; the board stands for the return.
		for (const leaf of this.app.workspace.getLeavesOfType(STORY_STRUCTURE_VIEW_TYPE)) {
			const view = leaf.view;
			if (view instanceof SnowflakeStoryStructureView) {
				steps.push(() => {
					view.settleOutOfSight();
				});
			}
		}
		for (const step of steps) {
			try {
				step();
			} catch (error) {
				console.error('Snowflake: a surface could not settle out of sight', error);
			}
		}
	}

	/**
	 * Everything the plugin still owes the disk as the app quits, sent on its
	 * way, and one promise for all of it; null where there is nothing, which
	 * is what lets a quit with nothing to save close the window at once.
	 *
	 * What needs no wait is done first and in the open: the session's
	 * snapshot and the floating notes' places go to the device's own store,
	 * and the workspaces settle as they do when the plugin unloads, each
	 * board committing the words still open in it. Those commits and the
	 * boards' other changes are queued rather than awaited where they are
	 * made, so they are picked up here from the note each made of itself.
	 */
	private settleForQuit(): Promise<void> | null {
		const work: Promise<unknown>[] = [];
		// Each surface is asked on its own: one that fails to answer is
		// said in the console and costs the others nothing, since a fault
		// thrown out of here would let the window go with everything unsent.
		const owe = (ask: () => Promise<unknown> | null | undefined | void): void => {
			try {
				const pending = ask();
				if (pending != null) work.push(pending);
			} catch (error) {
				console.error('Snowflake: a surface could not settle for the quit', error);
			}
		};
		owe(() => this.sessions.markShutdown());
		owe(() => {
			for (const layer of this.stickyLayers.values()) layer.settle();
		});
		for (const leaf of this.app.workspace.getLeavesOfType(STORY_STRUCTURE_VIEW_TYPE)) {
			const view = leaf.view;
			if (view instanceof SnowflakeStoryStructureView) owe(() => view.settleForUnload());
		}
		owe(() => this.settleWriting());
		owe(() => (this.recording?.holdsQuit() === true ? this.recording.settle() : null));
		owe(() => this.sceneManuscriptGraph.settleForQuit());
		owe(() => this.owedNow());
		if (work.length === 0) return null;
		return (async () => {
			await Promise.allSettled(work);
			await this.untilNothingIsOwed();
		})();
	}

	/**
	 * Waits until nothing is on its way and nothing has been for a moment.
	 *
	 * What a quit first sends sets more going in its turn: a save is followed
	 * by the levelling of its margin records, a commit by the write behind
	 * it, a note's write by the reconcile of its fields block. And a change
	 * made of several writes stands between two of them with nothing counted
	 * at all, which is how a quit used to be let go with a note half saved.
	 * So a look that finds nothing is not believed at once: it is taken again
	 * after a short rest, and only two in a row end the wait. The hold itself
	 * gives up before the app does.
	 */
	private async untilNothingIsOwed(): Promise<void> {
		let rested = false;
		for (let look = 0; look < 400; look += 1) {
			const owed = this.owedNow();
			if (owed !== null) {
				rested = false;
				await owed;
				continue;
			}
			if (rested) return;
			rested = true;
			await new Promise<void>((resolve) => {
				window.setTimeout(resolve, QUIT_QUIET_MS);
			});
		}
	}

	/**
	 * What is on its way to the disk at this very moment, as one promise, and
	 * null where there is nothing. What was still waiting on a timer is sent
	 * on first: a setting saved a moment ago, and the reconcile a note's own
	 * write asks for a second later, neither of which a closing window would
	 * live to see fire. Each notes itself as it is sent, so the one list of
	 * writes on their way is all there is to ask.
	 */
	private owedNow(): Promise<void> | null {
		for (const send of [
			(): Promise<void> | null => this.settleSettings(),
			(): Promise<void> | null => this.settleFieldsReconcile(),
		]) {
			try {
				// What becomes of it is the list's to wait for and its own
				// caller's to say; here it is only set going.
				void send()?.catch(() => undefined);
			} catch (error) {
				console.error('Snowflake: a write could not be sent on its way', error);
			}
		}
		return writesUnderWay();
	}

	/** The fields-block reconcile still waiting on its timer, run now and noted: null where none waits. */
	private settleFieldsReconcile(): Promise<void> | null {
		if (this.fieldsReconcileTimer === null) return null;
		window.clearTimeout(this.fieldsReconcileTimer);
		this.fieldsReconcileTimer = null;
		return writeUnderWay(this.drainFieldsBlockReconciles());
	}

	private registerVaultListeners(): void {
		this.register(() => {
			if (this.fieldsReconcileTimer !== null) {
				window.clearTimeout(this.fieldsReconcileTimer);
				this.fieldsReconcileTimer = null;
			}
			this.pendingFieldsReconciles.clear();
		});
		this.registerEvent(
			this.app.vault.on('create', (file) => {
				// Born in scope, a note baselines at nothing, so what is then
				// written into it is credited to the session.
				if (file instanceof TFile) {
					this.sessions.noteCreated(file.path);
					this.history.noteAppeared(file.path);
				}
				this.handleVaultEvent(file);
			}),
		);
		this.registerEvent(
			this.app.vault.on('modify', (file) => {
				// An out-of-editor write is not this device's writing: it moves
				// no counts and no clock, and only re-baselines what it touched
				// so the next keystroke is not credited with it. The plugin's
				// own saves report themselves through the repository instead,
				// and their modify echo is skipped by its write mark.
				if (
					file instanceof TFile &&
					!this.projects.repository.isWritingPath(file.path)
				) {
					this.sessions.noteWrittenExternally(file.path);
				}
				this.handleVaultEvent(file);
			}),
		);
		this.registerEvent(
			this.app.vault.on('delete', (file) => {
				void this.handleVaultDelete(file).catch((error: unknown) => {
					this.showError(error);
				});
			}),
		);
		this.registerEvent(
			this.app.vault.on('rename', (file, oldPath) => {
				void this.handleVaultRename(file, oldPath).catch((error: unknown) => {
					this.showError(error);
				});
			}),
		);
	}

	private handleVaultEvent(file: TAbstractFile): void {
		if (!this.touchesProject(file.path)) return;
		// Analysis reads flush their derived caches, sometimes partway through
		// a large manuscript. Those writes are results of a read, not edits:
		// refreshing their readers here feeds the scan back into itself.
		if (file instanceof TFile && isManuscriptCachePath(file.path)) return;
		// A sticky note is told to the surfaces showing it directly, and the
		// dashboards keep their frames, which a refresh would rebuild around
		// the tab's live editor at every save. The health report reads sticky
		// notes all the same, so the cached verdict is dropped here and the
		// bell has every dashboard re-read its own.
		if (file instanceof TFile && isStickyNotePath(file.path)) {
			this.invalidateProjectHealth(file.path);
			this.scheduleStickyNoteNotify();
			this.scheduleWritingCountRefresh(1000);
			return;
		}
		// The history's own record files are told to the history alone: a
		// device's file landing through sync is new data for its tab, and no
		// dashboard needs rebuilding over it.
		if (file instanceof TFile && isModificationHistoryPath(file.path)) {
			this.invalidateProjectHealth(file.path);
			this.history.filesChanged();
			return;
		}
		// The task file is told to the board the same way: its own bell, and
		// the dashboards keep their frames -- a drop would otherwise cost a
		// model reload and a frame rebuild a moment after landing.
		if (file instanceof TFile && isTaskFilePath(file.path)) {
			this.invalidateProjectHealth(file.path);
			this.scheduleTaskNotify();
			return;
		}
		// And the timeline file, to the workspaces alone.
		if (file instanceof TFile && isTimelineFilePath(file.path)) {
			this.invalidateProjectHealth(file.path);
			this.scheduleTimelineNotify();
			return;
		}
		// The beat sheet file likewise.
		if (file instanceof TFile && isBeatSheetFilePath(file.path)) {
			this.invalidateProjectHealth(file.path);
			this.scheduleBeatSheetNotify();
			return;
		}
		// And the relationship graph's file.
		if (file instanceof TFile && isRelationshipGraphFilePath(file.path)) {
			this.invalidateProjectHealth(file.path);
			this.scheduleRelationshipGraphNotify();
			return;
		}
		// And a freeform file: a view's, of which a project may hold many, or the folder's own.
		if (file instanceof TFile && isFreeformFilePath(file.path)) {
			this.invalidateProjectHealth(file.path);
			this.scheduleFreeformNotify();
			return;
		}
		// The import record says which books an update can come from, which
		// the dashboards show; the store itself re-reads a changed file.
		if (file instanceof TFile && isImportFilePath(file.path)) {
			this.updatableSiblingsByProject.clear();
			this.scheduleRefresh();
			return;
		}
		this.invalidateProjectHealth(file.path);
		this.scheduleRefresh(this.isDirectProjectFile(file.path));
		this.scheduleFieldsBlockReconcile(file.path);
		// A note written from anywhere — sync, a script, another pane — may be
		// the one the status bar is counting, or part of the manuscript total.
		this.scheduleWritingCountRefresh(1000);
		if (file instanceof TFolder) this.scheduleDefinitionMaterialize(file.path);
	}

	/**
	 * A folder that just appeared under a definition tree is a node the file
	 * explorer made, and every node carries a note named after its folder:
	 * materialized here, the moment the folder exists, so a link made a
	 * breath later has a note to resolve to. For any other folder the service returns without
	 * writing, which is what makes it safe to call on every folder event.
	 */
	private scheduleDefinitionMaterialize(path: string): void {
		// Noted as a write on its way: the project is read before a note is made.
		void writeUnderWay(
			(async () => {
				const project = await this.projectOfPath(path);
				if (project === null || project.readOnly) return;
				await this.projects.materializeDefinitionNodesBelow(project, path);
			})(),
		).catch((error: unknown) => {
			console.error(
				'Snowflake: could not materialize definition nodes',
				path,
				error,
			);
		});
	}

	/**
	 * Queues a note for the fields-block reconcile: the pass that rewrites a
	 * member note's generated block when it stops saying what the properties
	 * say. Trailing debounce, so a burst of writes settles into one pass, and
	 * the plugin's own write inside that pass ends it: the next look finds the
	 * block already right and writes nothing.
	 */
	private scheduleFieldsBlockReconcile(path: string): void {
		if (this.fieldsReconcileHolds > 0 || !path.endsWith('.md')) return;
		this.pendingFieldsReconciles.add(path);
		// Deliberately the main window's clock: this debounce outlives any one
		// view, and a timer scoped to a popout would die with it and drop the
		// pass. Cleanup is registered beside the vault listeners.
		if (this.fieldsReconcileTimer !== null) {
			window.clearTimeout(this.fieldsReconcileTimer);
		}
		this.fieldsReconcileTimer = window.setTimeout(() => {
			this.fieldsReconcileTimer = null;
			// Noted as a write on its way: the pass reads each note, and its
			// project, before it writes, and with the timer gone nothing else
			// says it is running.
			void writeUnderWay(this.drainFieldsBlockReconciles());
		}, FIELDS_RECONCILE_DELAY_MS);
	}

	private async drainFieldsBlockReconciles(): Promise<void> {
		const paths = [...this.pendingFieldsReconciles];
		this.pendingFieldsReconciles.clear();
		// One project snapshot per drain, however many notes a burst touched.
		const projects = new Map<string, ProjectSnapshot | null>();
		for (const path of paths) {
			try {
				await this.reconcileFieldsBlockAt(path, projects);
			} catch (error) {
				console.error(
					'Snowflake: could not reconcile the fields block',
					path,
					error,
				);
			}
		}
	}

	private async reconcileFieldsBlockAt(
		path: string,
		projects: Map<string, ProjectSnapshot | null>,
	): Promise<void> {
		const repository = this.projects.repository;
		if (repository.getFile(path) === null) return;
		const record = await repository.tryReadManaged(path);
		if (record === null || record.readOnly) return;
		const documentType = documentTypeOf(record.frontmatter);
		// A definition node's block is generated the same way, from where the
		// node sits and the description its properties carry, so a description
		// edited in the properties panel reaches the note it describes.
		if (documentType === 'definition') {
			const project = await this.projectOfPath(path);
			if (project === null) return;
			await this.projects.syncDefinitionNodeAt(project, path);
			return;
		}
		if (!isMemberDocumentType(documentType)) return;
		// Everything above costs one cached read; the project below costs a
		// load, so a note that carries no block never gets that far.
		if (
			readMarkedSection(
				record.content,
				MEMBER_FIELDS_SECTION_BY_DOCUMENT[documentType],
			) === null
		) {
			return;
		}
		const projectId = projectIdOf(record.frontmatter) ?? '';
		let project = projects.get(projectId);
		if (project === undefined) {
			project = await this.projectOfPath(path);
			projects.set(projectId, project);
		}
		if (project === null) return;
		await this.projects.reconcileMemberFieldsBlock(project, path);
	}

	private async handleVaultDelete(file: TAbstractFile): Promise<void> {
		this.carryExplorerChoices(file.path, null);
		// Before any guard: the parse cache lets the record go wherever the
		// file was, and forgetting can never change what a read returns.
		this.projects.repository.forget(file.path, {
			children: file instanceof TFolder,
		});
		this.projects.writingCount.forget(file.path, {
			children: file instanceof TFolder,
		});
		this.projects.mentions.forget(file.path, {
			children: file instanceof TFolder,
		});
		this.projects.analysis.forget(file.path, {
			children: file instanceof TFolder,
		});
		// The revision memo is keyed by project root: a deleted or archived
		// project folder takes its memo with it, and a deleted note simply
		// stops anchoring, which the derived standing already says.
		for (const store of this.projects.marginRecords) store.evict(file.path);
		this.projects.tasks.evict(file.path);
		this.projects.timeline.evict(file.path);
		this.projects.beatSheet.evict(file.path);
		this.projects.relationshipGraph.evict(file.path);
		this.projects.freeform.evict(file.path);
		this.projects.imports.evict(file.path);
		this.sessions.noteDeleted(file.path, {
			children: file instanceof TFolder,
		});
		this.history.noteDeleted(file.path, {
			folder: file instanceof TFolder,
			children: file instanceof TFolder ? filePathsBelow(file) : [],
		});
		if (!this.touchesProject(file.path)) return;
		if (file instanceof TFile && isStickyNotePath(file.path)) {
			this.invalidateProjectHealth(file.path);
			this.scheduleStickyNoteNotify();
			return;
		}
		if (file instanceof TFile && isTaskFilePath(file.path)) {
			this.invalidateProjectHealth(file.path);
			this.scheduleTaskNotify();
			return;
		}
		if (file instanceof TFile && isTimelineFilePath(file.path)) {
			this.invalidateProjectHealth(file.path);
			// The file itself has gone, which the dashboards' verdict can turn on.
			this.scheduleTimelineNotify(true);
			return;
		}
		if (file instanceof TFile && isBeatSheetFilePath(file.path)) {
			this.invalidateProjectHealth(file.path);
			this.scheduleBeatSheetNotify(true);
			return;
		}
		if (file instanceof TFile && isRelationshipGraphFilePath(file.path)) {
			this.invalidateProjectHealth(file.path);
			this.scheduleRelationshipGraphNotify(true);
			return;
		}
		if (file instanceof TFile && isFreeformFilePath(file.path)) {
			this.invalidateProjectHealth(file.path);
			// A view has gone, which every workspace showing it must hear of; or
			// the folder's own file, which said the views were gone.
			this.scheduleFreeformNotify(true);
			return;
		}
		if (file instanceof TFile && isImportFilePath(file.path)) {
			this.updatableSiblingsByProject.clear();
			this.scheduleRefresh();
			return;
		}
		// A project folder going takes its notes' surfaces with it.
		if (file instanceof TFolder) this.scheduleStickyNoteNotify();
		this.invalidateProjectHealth(file.path);
		this.detachProjectViews(file.path);
		this.scheduleRefresh(true);
		const recent = this.settings.recentProjectPath;
		if (recent !== null && isPathAtOrBelow(recent, file.path)) {
			this.settings.recentProjectPath = null;
			this.settings.recentStep = 1;
			this.currentProjectLocale = null;
			await this.saveSettings();
		}
	}

	/**
	 * Closes every dashboard and stream leaf showing a project at or below the
	 * path. A view left standing would sit on a project it can no longer find,
	 * whether the project went to the trash or into the archive.
	 */
	private detachProjectViews(path: string): void {
		for (const leaf of this.app.workspace.getLeavesOfType(DASHBOARD_VIEW_TYPE)) {
			const statePath = leaf.getViewState().state?.projectPath;
			const dashboardPath =
				leaf.view instanceof SnowflakeDashboardView
					? leaf.view.getProjectPath()
					: typeof statePath === 'string'
						? statePath
						: null;
			if (dashboardPath !== null && isPathAtOrBelow(dashboardPath, path)) {
				leaf.detach();
			}
		}

		for (const leaf of this.app.workspace.getLeavesOfType(
			MANUSCRIPT_VIEW_TYPE,
		)) {
			const statePath = leaf.getViewState().state?.projectPath;
			if (typeof statePath === 'string' && isPathAtOrBelow(statePath, path)) {
				leaf.detach();
			}
		}
		for (const leaf of this.app.workspace.getLeavesOfType(
			STORY_STRUCTURE_VIEW_TYPE,
		)) {
			const statePath = leaf.getViewState().state?.projectPath;
			const projectPath =
				leaf.view instanceof SnowflakeStoryStructureView
					? leaf.view.projectPath()
					: typeof statePath === 'string' ? statePath : null;
			if (projectPath !== null && isPathAtOrBelow(projectPath, path)) {
				leaf.detach();
			}
		}
	}

	/**
	 * The projects a rename reaches, each as it stands after it.
	 *
	 * Two shapes, and asking which project the new path belongs to answers
	 * only the first. A note or a folder renamed INSIDE a project leaves the
	 * root alone, so the root that held it still holds it. A project's own
	 * folder renamed carries the root itself -- and the map this reads has not
	 * caught up, so the new name matches no known root at all, and a project
	 * asked for by that name comes back as nothing while every revision it
	 * holds is quietly left pointing at chapters under the old one. The
	 * pre-rename map is exactly the right thing to read here: it is the
	 * picture the paths in the file were written against. A moved project is
	 * then read at its new address, where its metadata note already stands.
	 */
	private async projectsCrossedByRename(
		oldPath: string,
		newPath: string,
	): Promise<ProjectSnapshot[]> {
		const roots = [...this.knownProjectRoots];
		const carried = roots.map((rootPath) => ({
			rootPath,
			movedRoot: movedWithRename(rootPath, oldPath, newPath),
		}));
		const touched = carried.filter(
			({ rootPath, movedRoot }) =>
				movedRoot !== null || isPathAtOrBelow(oldPath, rootPath),
		);
		if (touched.length === 0) return [];
		const discovered = await this.discoverProjects();
		const found: ProjectSnapshot[] = [];
		for (const { rootPath, movedRoot } of touched) {
			// Found by where the project stands NOW. The scan above ran after
			// the rename, so a project whose own folder moved answers to its
			// new root and to nothing else: asked for by the old one it comes
			// back as nothing at all, and every revision it holds is left
			// pointing at chapters under a name the vault no longer has.
			const project = discovered.find(
				(candidate) => candidate.rootPath === (movedRoot ?? rootPath),
			);
			if (project === undefined) continue;
			const projectFile =
				movedRoot === null
					? project.projectFile
					: (movedWithRename(project.projectFile, oldPath, newPath) ??
						project.projectFile);
			try {
				found.push(await this.projects.loadProject(projectFile));
			} catch {
				// A project the rename left unreadable keeps its revisions
				// where they are rather than losing them to a throw.
			}
		}
		return found;
	}

	/** The revision carries of the renames so far, each waiting on the one before. */
	private renameCarry: Promise<void> = Promise.resolve();

	/** Keep each workspace's saved project attached when its folder or note moves. */
	private async renameProjectViews(
		oldPath: string,
		newPath: string,
		project?: CreatedProject,
	): Promise<void> {
		const leaves = [DASHBOARD_VIEW_TYPE, STORY_STRUCTURE_VIEW_TYPE, MANUSCRIPT_VIEW_TYPE]
			.flatMap((type) => this.app.workspace.getLeavesOfType(type));
		await Promise.all(leaves.map(async (leaf) => {
			const saved = leaf.getViewState();
			const path = saved.state?.projectPath;
			if (typeof path !== 'string') return;
			// Vault events may already have moved this leaf by the time the
			// rename command returns with its new title.
			const projectPath = movedWithRename(path, oldPath, newPath) ??
				(project !== undefined && path === project.path ? path : null);
			if (projectPath === null) return;
			const anchor = saved.state?.anchorPath;
			const anchorPath = typeof anchor === 'string'
				? movedWithRename(anchor, oldPath, newPath) ?? anchor
				: anchor;
			await leaf.setViewState({
				...saved,
				state: {
					...saved.state,
					projectPath,
					...(saved.type === MANUSCRIPT_VIEW_TYPE ? { anchorPath } : {}),
					...(saved.type === DASHBOARD_VIEW_TYPE && project !== undefined
						? { projectTitle: project.title } : {}),
				},
			});
		}));
	}

	private async handleVaultRename(
		file: TAbstractFile,
		oldPath: string,
	): Promise<void> {
		this.carryExplorerChoices(oldPath, file.path);
		// A stream standing on the note that moved stands on it still, under
		// its new name: told now, ahead of the refresh that will read the
		// manuscript again and find the old name gone from it.
		if (file instanceof TFile) {
			for (const leaf of this.app.workspace.getLeavesOfType(
				MANUSCRIPT_VIEW_TYPE,
			)) {
				if (leaf.view instanceof SnowflakeManuscriptView) {
					leaf.view.noteRenamed(oldPath, file.path);
				}
			}
		}
		// Before any guard: the parse cache lets the old path's record go. The
		// new path caches itself on its next read. The counts go with it: a
		// note's size and modified time both survive a rename, so a count left
		// under a path another note moves into would be handed straight back.
		this.projects.repository.forget(oldPath, {
			children: file instanceof TFolder,
		});
		// A note carried into or out of a manuscript folder changes its dress;
		// one carried with its whole project keeps it.
		this.carryRosterThroughRename(oldPath, file.path);
		this.dressNotes();
		// An open note carried into a project or out of one: its editor asks
		// again whether the line marks and focus mode reach it. Only then,
		// because a project's folder renamed fires once for every note in it.
		const open = this.app.workspace
			.getLeavesOfType('markdown')
			.some((leaf) => leaf.view instanceof MarkdownView && leaf.view.file?.path === file.path);
		if (open) this.refreshParagraphLineEditors();
		this.projects.writingCount.forget(oldPath, {
			children: file instanceof TFolder,
		});
		this.projects.mentions.forget(oldPath, {
			children: file instanceof TFolder,
		});
		this.projects.analysis.forget(oldPath, {
			children: file instanceof TFolder,
		});
		for (const store of this.projects.marginRecords) store.evict(oldPath);
		this.projects.timeline.evict(oldPath);
		this.projects.beatSheet.evict(oldPath);
		this.projects.relationshipGraph.evict(oldPath);
		this.projects.freeform.evict(oldPath);
		this.projects.imports.evict(oldPath);
		// User data follows its note: a renamed chapter keeps its revisions,
		// where the caches above simply recompute under the new name. Carried
		// in the order the renames came, one after another: a renumbering
		// renames dependent notes back to back, and a later carry overtaking
		// an earlier one would file a note's revisions under the name another
		// note had just taken.
		//
		// The carrying is noted as a write on its way from the rename itself:
		// it waits its turn behind the one before it and reads the project
		// before it writes, and a quit in that time left a chapter's
		// revisions filed under a name no note had any more. What is told
		// afterwards is a reading, and nobody's to wait for.
		const carrying = this.renameCarry.then(async () => {
			let carried = false;
			let placed = false;
			for (const project of await this.projectsCrossedByRename(
				oldPath,
				file.path,
			)) {
				for (const store of this.projects.marginRecords) {
					if (await store.renameNotePaths(project, oldPath, file.path)) {
						carried = true;
					}
				}
				// A file a freeform view places is named by its path too,
				// and follows its note the same way.
				if (await this.projects.freeform.renameFilePaths(project, oldPath, file.path)) {
					placed = true;
				}
			}
			return { carried, placed };
		});
		void writeUnderWay(carrying).catch(() => undefined);
		this.renameCarry = carrying
			.then(async ({ carried, placed }) => {
				if (carried) await this.announceMarginRecordsChanged();
				if (placed) this.scheduleFreeformNotify();
			})
			.catch(() => undefined);
		this.sessions.notePathRenamed(oldPath, file.path);
		this.history.notePathRenamed(oldPath, file.path);
		// A sticky note renamed or moved keeps its identity in its frontmatter:
		// the surfaces find it again by id. Its health can move with it -- a
		// note dragged out of the folder stops being one, and a note dragged
		// in is read as one -- so the verdict is re-read as after a save.
		if (file instanceof TFile) {
			const wasSticky = isStickyNotePath(oldPath) && this.touchesProject(oldPath);
			const isSticky = isStickyNotePath(file.path) && this.touchesProject(file.path);
			if (wasSticky || isSticky) {
				this.invalidateProjectHealth(oldPath);
				this.invalidateProjectHealth(file.path);
				this.scheduleStickyNoteNotify();
				// A note renamed within the folder concerns the sticky surfaces
				// alone. One carried across the folder's line -- a chapter
				// dragged in, a note dragged out -- is one the manuscript and
				// the dashboards must hear of as well, below.
				if (wasSticky && isSticky) return;
			}
			// The task file moved in or out of its folder: the board reads
			// again, and the move is a project change like any other below.
			const wasTasks = isTaskFilePath(oldPath) && this.touchesProject(oldPath);
			const isTasks = isTaskFilePath(file.path) && this.touchesProject(file.path);
			if (wasTasks || isTasks) {
				this.invalidateProjectHealth(oldPath);
				this.invalidateProjectHealth(file.path);
				this.scheduleTaskNotify();
			}
			// The timeline file moved in or out of its folder, likewise.
			const wasTimeline = isTimelineFilePath(oldPath) && this.touchesProject(oldPath);
			const isTimeline = isTimelineFilePath(file.path) && this.touchesProject(file.path);
			if (wasTimeline || isTimeline) {
				this.invalidateProjectHealth(oldPath);
				this.invalidateProjectHealth(file.path);
				// Moved in or out of its folder, so the verdict can turn on it.
				this.scheduleTimelineNotify(true);
			}
			// The beat sheet file, likewise.
			const wasBeatSheet = isBeatSheetFilePath(oldPath) && this.touchesProject(oldPath);
			const isBeatSheet = isBeatSheetFilePath(file.path) && this.touchesProject(file.path);
			if (wasBeatSheet || isBeatSheet) {
				this.invalidateProjectHealth(oldPath);
				this.invalidateProjectHealth(file.path);
				this.scheduleBeatSheetNotify(true);
			}
			// The relationship graph's file, likewise.
			const wasRelationshipGraph = isRelationshipGraphFilePath(oldPath) && this.touchesProject(oldPath);
			const isRelationshipGraph = isRelationshipGraphFilePath(file.path) && this.touchesProject(file.path);
			if (wasRelationshipGraph || isRelationshipGraph) {
				this.invalidateProjectHealth(oldPath);
				this.invalidateProjectHealth(file.path);
				this.scheduleRelationshipGraphNotify(true);
			}
			// A freeform view's file, likewise: renamed within its folder it is
			// another view by another id, and moved out it is no view at all. The
			// folder's own file renamed is no longer that either.
			const wasFreeform = isFreeformFilePath(oldPath) && this.touchesProject(oldPath);
			const isFreeform = isFreeformFilePath(file.path) && this.touchesProject(file.path);
			if (wasFreeform || isFreeform) {
				this.invalidateProjectHealth(oldPath);
				this.invalidateProjectHealth(file.path);
				this.scheduleFreeformNotify(true);
			}
		}
		// A project folder moving takes its notes' surfaces with it.
		if (file instanceof TFolder) this.scheduleStickyNoteNotify();
		// The configured root travels with its folder. Leaving the setting on a
		// path that no longer exists would empty the dashboard while every
		// project note is still on disk. This is checked before the containment
		// test below, which cannot see a rename of a folder *above* the root.
		const movedRoot = movedWithRename(
			this.settings.projectRoot,
			oldPath,
			file.path,
		);
		if (movedRoot !== null) {
			this.settings.projectRoot = movedRoot;
			// Owed to the disk from this moment. It is written below, once the
			// views have followed the folder, which reads their projects again:
			// armed here, a quit in that reading sends it on, where the
			// settings would otherwise keep a root that no longer exists.
			this.armSettingsSave();
		}

		// A project folder can be carried across the line the scan draws by
		// hand: dragged into the archive, or dragged back out of it. Neither
		// end of that move looks like anything the ordinary tests know — the
		// old path stops being a known root the moment it leaves, and the new
		// one is a folder rather than the note the scan recognises — so the
		// folder itself is asked whether it holds a project.
		const leftTheRoot =
			file instanceof TFolder &&
			this.knownProjectRoots.has(oldPath) &&
			parentPath(file.path) !== this.settings.projectRoot;
		const joinedTheRoot =
			file instanceof TFolder &&
			!this.knownProjectRoots.has(oldPath) &&
			parentPath(file.path) === this.settings.projectRoot &&
			this.holdsProjectMetadata(file.path);

		if (
			movedRoot === null &&
			!leftTheRoot &&
			!joinedTheRoot &&
			!this.touchesProject(oldPath) &&
			!this.touchesProject(file.path)
		) {
			return;
		}

		this.invalidateProjectHealth(oldPath);
		this.invalidateProjectHealth(file.path);
		// Whatever the scan holds was true of the old arrangement, so it is
		// dropped at once: a reader in the next tick must never be handed a
		// project under the name it has just stopped having.
		this.invalidateProjectDiscovery();
		// Refilling the path-to-project map is the part that costs a walk --
		// the untimed tracking resolves against it on every edit -- so that
		// is coalesced: a folder move fires one rename per descendant, and
		// rescanning per event would walk the vault once per file.
		this.scheduleProjectRescan();
		if (leftTheRoot) {
			// Views cannot follow a project out of the scan's reach, and a
			// stream left in a background tab never notices on its own.
			this.detachProjectViews(oldPath);
		} else {
			await this.renameProjectViews(oldPath, file.path);
		}

		const recent = this.settings.recentProjectPath;
		const movedRecent =
			recent === null ? null : movedWithRename(recent, oldPath, file.path);
		if (movedRecent !== null && recent !== null) {
			const projectNoteStayedInFolder =
				recent !== oldPath || parentPath(oldPath) === parentPath(movedRecent);
			this.settings.recentProjectPath =
				projectNoteStayedInFolder &&
				this.isProjectPath(movedRecent) &&
				this.isDirectProjectFile(movedRecent)
					? movedRecent
					: null;
		}
		if (movedRoot !== null || movedRecent !== null) await this.saveSettings();
		this.scheduleRefresh(true);
		// A folder dragged into a definition tree brings its subfolders along,
		// and every one of them is a node from this moment on.
		if (file instanceof TFolder) this.scheduleDefinitionMaterialize(file.path);
	}

	private isProjectPath(path: string): boolean {
		return isPathAtOrBelow(path, this.settings.projectRoot);
	}

	/**
	 * Whether a folder holds a project's canonical metadata note, which is what
	 * makes it a project the scan can find. Two lookups in the file map and no
	 * reads, so a Vault event can afford to ask.
	 */
	private holdsProjectMetadata(folderPath: string): boolean {
		return Object.values(PROJECT_PATH_LAYOUTS).some(
			(layout) =>
				this.projects.repository.getFile(
					normalizePath(
						`${folderPath}/${layout.directories.system}/${layout.projectFileName}`,
					),
				) !== null,
		);
	}

	private isDirectProjectFile(path: string): boolean {
		const fileName = basename(path);
		const layout = Object.values(PROJECT_PATH_LAYOUTS).find(
			(candidate) => candidate.projectFileName === fileName,
		);
		if (!layout) return false;
		const systemFolder = parentPath(path);
		if (basename(systemFolder) !== layout.directories.system) return false;
		const projectFolder = parentPath(systemFolder);
		return parentPath(projectFolder) === this.settings.projectRoot;
	}

	/**
	 * One project rescan for a whole burst of arrangement changes. The timer
	 * lives on the workspace window like the refresh beat's. Dropping the
	 * stale scan is the caller's to do, and immediately: this only refills
	 * what was dropped, and a reader that got there first has already done
	 * the work for it.
	 */
	private scheduleProjectRescan(): void {
		const workspaceWindow = this.app.workspace.containerEl.win;
		if (this.projectRescanTimer !== null) {
			workspaceWindow.clearTimeout(this.projectRescanTimer);
		}
		this.projectRescanTimer = workspaceWindow.setTimeout(() => {
			this.projectRescanTimer = null;
			void this.discoverProjects().catch((error: unknown) => {
				this.showError(error);
			});
		}, REFRESH_DELAY_MS);
	}

	private scheduleRefresh(refreshProjectLocales = false): void {
		// Whoever asks for a refresh knows of a change no file event told of.
		this.touchDashboardData();
		this.refreshProjectLocales ||= refreshProjectLocales;
		const workspaceWindow = this.app.workspace.containerEl.win;
		if (this.refreshTimer !== null) {
			workspaceWindow.clearTimeout(this.refreshTimer);
		}
		this.refreshTimer = workspaceWindow.setTimeout(() => {
			this.refreshTimer = null;
			const syncLocales = this.refreshProjectLocales;
			this.refreshProjectLocales = false;
			void (async () => {
				if (syncLocales) await this.syncCurrentProjectLocale();
				await this.refreshDashboards();
			})().catch((error: unknown) => {
				this.showError(error);
			});
		}, REFRESH_DELAY_MS);
	}

	private async refreshDashboards(
		options: { streams?: boolean } = {},
	): Promise<void> {
		this.touchDashboardData();
		await Promise.all(
			this.app.workspace
				.getLeavesOfType(DASHBOARD_VIEW_TYPE)
				.map(async (leaf) => {
					if (!(leaf.view instanceof SnowflakeDashboardView)) return;
					// An off-screen dashboard keeps its stale frame and pays
					// the refresh at reveal instead -- the bargain the
					// manuscript streams already strike.
					if (!leaf.view.containerEl.isShown()) {
						leaf.view.queueRefreshWhenShown();
						return;
					}
					await leaf.view.refresh();
				}),
		);
		await Promise.all(
			this.app.workspace
				.getLeavesOfType(STORY_STRUCTURE_VIEW_TYPE)
				.map(async (leaf) => {
					if (!(leaf.view instanceof SnowflakeStoryStructureView)) return;
					if (!leaf.view.containerEl.isShown()) {
						leaf.view.queueRefreshWhenShown();
						return;
					}
					await leaf.view.refresh();
				}),
		);
		this.rerenderStatisticsViews();
		if (options.streams !== false) {
			await this.refreshManuscriptStreams();
			// A roster that moved moves what the notes of its project mark.
			this.noteMentions?.refresh();
		}
		this.refreshManagedEditors();
	}

	/** Every note view open anywhere, popouts included, as the dress, the bar and the marks read them. */
	private openNotes(): (DressableNote & ToolbarNote & MentionNote)[] {
		const notes: (DressableNote & ToolbarNote & MentionNote)[] = [];
		this.app.workspace.iterateAllLeaves((leaf) => {
			const view = leaf.view;
			if (!(view instanceof MarkdownView)) return;
			notes.push({
				// Read when asked rather than when listed: a bar outlives the
				// note its tab first showed, and acts on the one it shows now.
				get path() {
					return view.file?.path ?? null;
				},
				containerEl: view.containerEl,
				// Not in the published API: the tab the app keeps for the leaf.
				tabHeaderEl: (leaf as WorkspaceLeaf & { tabHeaderEl?: HTMLElement }).tabHeaderEl ?? null,
				contentEl: view.contentEl,
				editing: () => view.getMode() === 'source',
				editor: () => findEditorViewForMarkdownInfo(view),
				save: () => view.save(),
				text: () => view.data,
				rerender: () => {
					view.previewMode.rerender(true);
				},
			});
		});
		return notes;
	}

	/**
	 * Every open note dressed or undressed afresh, given its bar or relieved
	 * of it, and its marks; and the app's focus stamped again, which reaches
	 * past a note of a project in front as it does past a stream.
	 */
	private dressNotes(): void {
		this.notePresentation?.apply();
		this.noteToolbars?.apply();
		this.noteMentions?.apply();
		if (this.app.workspace.layoutReady) this.applyManuscriptModePresence();
	}

	/** Whether the note an editor shows is one the dress reaches. */
	private stateDressed(state: EditorState): boolean {
		const path = state.field(editorInfoField, false)?.file?.path;
		return path !== undefined && this.notePresentation?.wears(path) === true;
	}

	private editorDressed(view: EditorView): boolean {
		return this.stateDressed(view.state);
	}

	/**
	 * Where a note stands for the typography's scope: in a project the scan
	 * knows, and in that project's manuscript -- under either language's
	 * manuscript folder, as the manuscript service looks, or the draft the
	 * project links to from outside its own folder.
	 */
	private noteStanding(
		path: string,
	): NoteStanding & { locale: ProjectLanguage | null; root: string | null } {
		// Every project the scan knows, the read-only ones too: the dress is a
		// look, and changes nothing in the note. Before the first scan the
		// folder over the note is asked from its paths alone, so a note the
		// app restores at startup is dressed from its first paint.
		const roster = this.rosterScanned ? this.projectLocalesByRoot : this.projectFolderAt(path);
		for (const [rootPath, locale] of roster) {
			if (!isPathAtOrBelow(path, rootPath)) continue;
			const folders = new Set([
				getProjectPathLayout(locale).directories.draft,
				...Object.values(PROJECT_PATH_LAYOUTS).map(
					(layout) => layout.directories.draft,
				),
			]);
			const inManuscript = [...folders].some((folder) =>
				isPathAtOrBelow(path, `${rootPath}/${folder}`),
			);
			return { inProject: true, inManuscript, locale, root: rootPath };
		}
		// The draft a project links to from outside its own folder: not in the
		// project's folder, but the project's all the same.
		for (const [rootPath, draftPath] of this.externalDrafts) {
			if (draftPath === path) {
				return {
					inProject: false,
					inManuscript: true,
					locale: this.projectLocalesByRoot.get(rootPath) ?? null,
					root: rootPath,
				};
			}
		}
		return { inProject: false, inManuscript: false, locale: null, root: null };
	}

	/**
	 * The project a note belongs to, where the typography dresses it: the
	 * roster its mention marks are read off, and the writing focus mode
	 * reaches. Null for a note the typography does not dress, and for a note
	 * no project holds.
	 */
	private dressedNoteProject(path: string): string | null {
		if (this.notePresentation?.wears(path) !== true) return null;
		return this.noteProjectRoot(path);
	}

	/** The view in front of the author when it shows a dressed note of a project. */
	private activeProjectNote(): MarkdownView | null {
		const view = this.app.workspace.getActiveViewOfType(MarkdownView);
		const path = view?.file?.path;
		if (view === null || path === undefined) return null;
		return this.dressedNoteProject(path) === null ? null : view;
	}

	/** Whether the note an editor shows is a dressed note of a project, which focus mode reaches. */
	private editorInProject(view: EditorView): boolean {
		const path = view.state.field(editorInfoField, false)?.file?.path;
		return path !== undefined && this.dressedNoteProject(path) !== null;
	}

	/**
	 * Whether an editor of the app's own wears a project's marks: a note's own
	 * editor showing a dressed note of a project. A table's cell is an editor
	 * of its own inside the note's, its text the cell's alone rather than the
	 * note's, and it wears nothing.
	 */
	private noteEditorReached(view: EditorView): boolean {
		return view.dom.isConnected && !isNestedEditor(view) && this.editorInProject(view);
	}

	/** The marks an editor of the app's own wears, for the note it shows. */
	private noteEditorMarks(view: EditorView, body: string): readonly MentionMark[] {
		if (!this.noteEditorReached(view)) return [];
		const path = view.state.field(editorInfoField, false)?.file?.path;
		if (path === undefined) return [];
		return this.noteMentions?.editorMarks(path, body) ?? [];
	}

	/**
	 * One project's feed for its notes: the roster's matcher and the ignores
	 * the stream reads, with the dress the settings give every page.
	 */
	private async noteMentionFeed(projectPath: string): Promise<NoteMentionFeed | null> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return null;
		const [matcher, ignores] = await Promise.all([
			this.manuscriptEntityMatcher(projectPath),
			this.mentionIgnores(projectPath),
		]);
		if (matcher === null) return null;
		return { matcher, ignores, ...this.manuscriptDressFeeds(), readOnly: project.readOnly };
	}

	/**
	 * One stretch of a note's file replaced, failing closed: what was typed
	 * in its tabs goes to the file first, so the text a reading view shows
	 * is the file's, and a stretch that no longer reads as expected when the
	 * write comes leaves the file untouched.
	 */
	private async replaceInNote(
		path: string,
		from: number,
		to: number,
		expected: string,
		insert: string,
	): Promise<boolean> {
		for (const note of this.openNotes()) {
			if (note.path === path) await note.save();
		}
		const file = this.app.vault.getFileByPath(path);
		if (file === null) return false;
		let done = false;
		await this.projects.repository.counted(() =>
			this.app.vault.process(file, (data) => {
				if (data.slice(from, to) !== expected) return data;
				done = true;
				return data.slice(0, from) + insert + data.slice(to);
			}),
		);
		return done;
	}

	/**
	 * The folder of the project a note belongs to, as `noteStanding` finds it
	 * -- the read-only projects too, and the project whose draft it is when
	 * the draft stands outside its folder -- or null for a note of no
	 * project. One walk for both, so the dress and the marks, focus mode and
	 * export never disagree about a note's project.
	 */
	private noteProjectRoot(path: string): string | null {
		return this.noteStanding(path).root;
	}

	/**
	 * The project folder a note stands in and its language, read from the
	 * paths alone as the scan would find it: a folder right under the
	 * configured root, holding a project's metadata note in either layout.
	 * Empty for a note in no such folder.
	 */
	private projectFolderAt(path: string): [string, ProjectLanguage][] {
		const root = normalizeProjectRoot(this.settings.projectRoot);
		if (root.length > 0 && !path.startsWith(`${root}/`)) return [];
		const rest = root.length === 0 ? path : path.slice(root.length + 1);
		const slash = rest.indexOf('/');
		if (slash <= 0) return [];
		const folder = root.length === 0 ? rest.slice(0, slash) : `${root}/${rest.slice(0, slash)}`;
		for (const [locale, layout] of Object.entries(PROJECT_PATH_LAYOUTS)) {
			const metadata = `${folder}/${layout.directories.system}/${layout.projectFileName}`;
			if (this.projects.repository.getFile(metadata) !== null) {
				return [[folder, locale as ProjectLanguage]];
			}
		}
		return [];
	}

	/**
	 * The roster the dress reads, carried through a rename at once: the scan
	 * that knows a moved project by its new name comes after, and its notes
	 * would wear no dress in between.
	 */
	private carryRosterThroughRename(oldPath: string, newPath: string): void {
		for (const [rootPath, locale] of [...this.projectLocalesByRoot]) {
			const moved = movedWithRename(rootPath, oldPath, newPath);
			if (moved === null) continue;
			this.projectLocalesByRoot.delete(rootPath);
			this.projectLocalesByRoot.set(moved, locale);
		}
		for (const [rootPath, draftPath] of [...this.externalDrafts]) {
			const movedRoot = movedWithRename(rootPath, oldPath, newPath) ?? rootPath;
			const movedDraft = movedWithRename(draftPath, oldPath, newPath) ?? draftPath;
			if (movedRoot === rootPath && movedDraft === draftPath) continue;
			this.externalDrafts.delete(rootPath);
			this.externalDrafts.set(movedRoot, movedDraft);
		}
	}

	/** Every open editor asked to decide afresh whether its note is dressed. */
	private refreshParagraphLineEditors(): void {
		for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
			const editorView = findEditorViewForMarkdownInfo(
				leaf.view as unknown as MarkdownFileInfo,
			);
			if (editorView === null) continue;
			editorView.dispatch({ effects: refreshParagraphLines.of(null) });
		}
	}

	private refreshManagedEditors(relock = false): void {
		for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
			const editorView = findEditorViewForMarkdownInfo(
				leaf.view as unknown as MarkdownFileInfo,
			);
			if (editorView === null) continue;
			if (relock) setManagedBoundariesUnlocked(editorView, false);
			refreshManagedSectionDecorations(editorView);
		}
	}

	private async refreshManagedEditorLocalesAfterLayout(): Promise<void> {
		// The restored workspace can finish attaching editor views after plugin
		// onload. Re-read project metadata at that point, reconfigure extensions,
		// then refresh every already-open Markdown editor on the next frame.
		await this.syncCurrentProjectLocale();
		this.app.workspace.updateOptions();
		await nextAnimationFrame(this.app.workspace.containerEl.win);
		this.refreshManagedEditors();
	}

	private async loadSettings(): Promise<void> {
		this.settings = sanitizeSettings(await this.loadData());
		this.touchDashboardData();
	}

	private currentLocale(): ProjectLanguage {
		return this.localeForProject(null);
	}

	private resolvedDefaultProjectLocale(): ProjectLanguage {
		return this.settings.defaultProjectLocale === 'system'
			? resolveLocale('system', moment.locale())
			: this.settings.defaultProjectLocale;
	}

	private async syncCurrentProjectLocale(): Promise<void> {
		const projects = await this.discoverProjects();
		const recent = this.settings.recentProjectPath;
		if (recent === null) {
			this.currentProjectLocale = null;
			return;
		}
		this.currentProjectLocale =
			projects.find((project) => project.projectFile === recent)?.locale ?? null;
		// The sidebar has no project of its own and follows this one, labels
		// included, so the moment the language is settled is the moment it has
		// to be redrawn in it.
		this.rerenderStatisticsViews();
	}

	/**
	 * What the sidebar's mounted labels depend on: the language they were
	 * written in and the project they speak for. While neither moves, a
	 * rerender is a no-op, so the vault events that ask for one on every
	 * save cost nothing.
	 */
	private statisticsFingerprint(): string {
		return `${this.currentLocale()}|${this.settings.recentProjectPath ?? ''}`;
	}

	/**
	 * What the ribbon holds, in its order. One list, because three things
	 * read it: the ribbon, the menu that stands in for it where a phone draws
	 * none, and the row of that menu that puts the same actions on the
	 * phone's bottom bar, each as the command of the same name.
	 */
	private ribbonActions(): RibbonAction[] {
		return [
			{
				icon: 'snowflake',
				key: 'commands.openDashboard',
				command: 'open-dashboard',
				onPhone: true,
				run: () => {
					void this.openDashboard();
				},
			},
			{
				icon: 'scroll-text',
				key: 'commands.openManuscriptStream',
				command: 'open-manuscript-stream',
				onPhone: true,
				run: () => {
					void this.openCurrentManuscript();
				},
			},
			{
				icon: 'orbit',
				key: 'commands.openStoryStructure',
				command: 'open-story-structure',
				onPhone: false,
				run: () => {
					void this.openStoryStructure().catch((error: unknown) => {
						this.showError(error);
					});
				},
			},
			{
				icon: 'sticker',
				key: 'commands.newStickyNote',
				command: 'new-sticky-note',
				onPhone: true,
				run: () => {
					void this.createStickyNoteAndFloat().catch((error: unknown) => {
						this.showError(error);
					});
				},
			},
		];
	}

	/**
	 * What the explorer's shortcuts button offers at one press. A phone
	 * under Obsidian's native interface (1.16) draws no ribbon and no button
	 * that opens one, so the ribbon's actions are listed there instead, and
	 * the last row offers to put them on the bottom bar that replaced the
	 * ribbon's button. That offer is made only while the bar is the author's
	 * to set and lacks at least one of them.
	 */
	private explorerShortcuts(): ExplorerShortcuts {
		const doc = this.app.workspace.containerEl.doc;
		const actions = this.ribbonActions().filter((action) => action.onPhone || !isPhoneBody(doc));
		const commands = actions.map((action) => `${this.manifest.id}:${action.command}`);
		const bar =
			ribbonMissing(doc) && !isFoldableDevice() ? navigationBarCommands(this.app.vault) : null;
		const offered = bar !== null && missingFromNavigationBar(bar, commands).length > 0;
		return {
			actions: actions.map((action) => ({
				icon: action.icon,
				title: this.globalT(action.key),
				run: action.run,
			})),
			addToBar: offered
				? () => {
						this.addShortcutsToBar(commands);
					}
				: null,
		};
	}

	/**
	 * Puts the ribbon's actions on the phone's bottom bar, at the author's
	 * word alone: the ones it lacks go to its end, and what it holds stays
	 * as it is. The drawer is put away so the bar is seen with them on it,
	 * and the notice says where Obsidian arranges the bar.
	 */
	private addShortcutsToBar(commands: readonly string[]): void {
		if (addToNavigationBar(this.app.vault, commands).length === 0) return;
		if (isMobileDevice()) {
			this.app.workspace.leftSplit.collapse();
			this.app.workspace.rightSplit.collapse();
		}
		new Notice(this.globalT('explorer.shortcutsAdded'));
	}

	/**
	 * A ribbon button whose tooltip is one of the plugin's strings, kept with
	 * its key: the app writes the tooltip once, and a change of language says
	 * it again.
	 */
	private addLabelledRibbonIcon(
		icon: string,
		key: string,
		callback: (event: MouseEvent) => unknown,
	): HTMLElement {
		const el = this.addRibbonIcon(icon, this.globalT(key), callback);
		this.ribbonLabels.push({ el, key });
		return el;
	}

	/**
	 * What the plugin drew outside its views' content, said again in the
	 * language now spoken: the ribbon's tooltips, the explorer's buttons, the
	 * notes floating over the workspace, and every leaf's title -- in the tab
	 * too, which stands in the tab bar while its view is put away and waits
	 * for its reveal to be drawn again. A tab the app has not loaded yet keeps
	 * the title the layout saved it with until it is opened: loading it here
	 * would draw a stream with no layout to measure, which is why a hidden
	 * stream is never loaded for a refresh either.
	 */
	private relabelSurfaces(): void {
		for (const { el, key } of this.ribbonLabels) {
			// The tooltip's place and delay are the app's, on the same element.
			el.setAttribute('aria-label', this.globalT(key));
		}
		this.explorer?.settingsChanged('uiLocale');
		for (const layer of this.stickyLayers.values()) {
			void layer.relabel().catch((error: unknown) => {
				this.showError(error);
			});
		}
		this.app.workspace.iterateAllLeaves((leaf) => {
			const view = leaf.view;
			if (PLUGIN_VIEW_TYPES.has(view.getViewType()) && relabelsHeader(view)) {
				view.relabelHeader();
			}
		});
		// The layout keeps each tab's title for the next start, when the tabs
		// not yet opened show it.
		this.app.workspace.requestSaveLayout();
	}

	private rerenderStatisticsViews(): void {
		for (const leaf of this.app.workspace.getLeavesOfType(
			STATISTICS_VIEW_TYPE,
		)) {
			if (leaf.view instanceof SnowflakeStatisticsView) leaf.view.rerender();
		}
		for (const leaf of this.app.workspace.getLeavesOfType(
			STICKY_NOTES_VIEW_TYPE,
		)) {
			if (leaf.view instanceof SnowflakeStickyNotesView) leaf.view.rerender();
		}
		for (const leaf of this.app.workspace.getLeavesOfType(
			MARGIN_CARDS_VIEW_TYPE,
		)) {
			if (leaf.view instanceof SnowflakeMarginCardsView) leaf.view.rerender();
		}
		for (const leaf of this.app.workspace.getLeavesOfType(CONTENTS_VIEW_TYPE)) {
			if (leaf.view instanceof SnowflakeContentsView) leaf.view.rerender();
		}
		for (const leaf of this.app.workspace.getLeavesOfType(
			STORY_STRUCTURE_VIEW_TYPE,
		)) {
			if (leaf.view instanceof SnowflakeStoryStructureView) leaf.view.rerender();
		}
		if (this.stickyFloatsProject !== this.settings.recentProjectPath) {
			void this.reconcileStickyFloats().catch((error: unknown) => {
				this.showError(error);
			});
		}
		this.repaintProjectSurfaces();
	}

	/**
	 * The status bar says the same numbers in the current project's language,
	 * so a change of project is a change it has to be told about. Both halves
	 * keep what they last painted and repaint nothing when it matches, and the
	 * numbers do not move when only the language does -- so the memory of what
	 * was shown is cleared first, and the repaint takes.
	 */
	private repaintProjectSurfaces(): void {
		this.sessionShown = null;
		this.writingCountShown = null;
		this.repaintWritingSession();
		this.scheduleWritingCountRefresh(0);
	}

	private async getCurrentProject(): Promise<ProjectSnapshot | null> {
		const recent = this.settings.recentProjectPath;
		if (recent !== null) {
			try {
				const project = await this.projects.loadProject(recent);
				this.currentProjectLocale = project.locale;
				return project;
			} catch (error) {
				if (!(error instanceof ManagedFileNotFoundError)) throw error;
				this.settings.recentProjectPath = null;
				this.currentProjectLocale = null;
				await this.saveSettings();
			}
		}

		const first = (await this.discoverProjects())[0];
		if (first === undefined) {
			this.currentProjectLocale = null;
			return null;
		}
		this.settings.recentProjectPath = first.projectFile;
		await this.saveSettings();
		const project = await this.projects.loadProject(first);
		this.currentProjectLocale = project.locale;
		return project;
	}

	private async requireCurrentProject(): Promise<ProjectSnapshot> {
		const project = await this.getCurrentProject();
		if (project === null) throw new Error(this.t('messages.noCurrentProject'));
		return project;
	}

	/** A captured form or queued action never changes the selected project. */
	private requireProject(projectPath?: string): Promise<ProjectSnapshot> {
		return this.fetchedForChange(
			projectPath === undefined
				? this.requireCurrentProject()
				: this.projects.loadProject(projectPath),
		);
	}

	/**
	 * A project fetched so that it can be changed. The change is on its way
	 * from this moment, though nothing of it has reached the disk: after any
	 * other change a large project takes a second to fetch, and a quit in
	 * that second used to find nothing owed and let the save go unwritten.
	 * Noted until the fetch lands and the write behind it has had a turn of
	 * the clock to begin, from where the write is counted for itself.
	 */
	private fetchedForChange<T>(fetch: Promise<T>): Promise<T> {
		void writeUnderWay(
			fetch.then(
				() =>
					new Promise<void>((resolve) => {
						window.setTimeout(resolve, 0);
					}),
				() => undefined,
			),
		);
		return fetch;
	}

	private async resolveStepArtifactPath(
		project: ProjectRef,
		step: StepId,
		characters: CharacterRecord[],
		scenes: SceneRecord[],
	): Promise<string | null> {
		if (step === 3 || step === 5 || step === 7) {
			return characters[0]?.path ?? null;
		}
		if (step === 8 || step === 9) return scenes[0]?.path ?? null;
		return this.projects.getArtifactPath(project, step);
	}

	private readStepOneContent(content: string | undefined): StepFields {
		return Object.fromEntries(
			STEP_ONE_SECTION_IDS.map((key) => [
				key,
				content ? (readMarkedSection(content, key) ?? '') : '',
			]),
		);
	}

	private readStepTwoContent(content: string | undefined): StepFields {
		return Object.fromEntries(
			STEP_TWO_SECTION_IDS.map((key) => [
				key,
				content ? (readMarkedSection(content, key) ?? '') : '',
			]),
		);
	}

	private readArtifactSection(
		content: string | undefined,
		sectionId: string,
	): string {
		return content ? (readMarkedSection(content, sectionId) ?? '') : '';
	}

	private characterViewModel(
		character: CharacterRecord,
		t: Translate,
		categoryRoot: string,
	): CharacterViewModel {
		return {
			id: character.characterId,
			path: character.path,
			name: character.name,
			rank: character.rank,
			type: character.type,
			progressStatus: character.progressStatus,
			aliases: character.aliases,
			// Every category, the role among them: the picker owns the whole list
			// now, so anything held back here would be dropped on the next save.
			categoryPaths: character.categories.map((raw) =>
				categoryDisplayPath(raw, categoryRoot),
			),
			oneSentenceStoryline: character.oneSentenceStoryline,
			oneParagraphStoryline: character.oneParagraphStoryline,
			motivation: character.motivation,
			goal: character.goal,
			conflict: character.conflict,
			growth: character.growth,
			color: character.color,
			gallery: character.gallery,
			galleryMain: character.galleryMain,
			worldStatus: character.worldStatus,
			customFields: character.customFields,
			relationships: character.relationships,
			revision: character.revision,
			readOnly: character.readOnly,
			healthIssues: this.issueViewModels(
				character.path,
				character.sectionHealth,
				t,
			),
		};
	}

	private sceneViewModel(
		scene: SceneRecord,
		characterNames: ReadonlyMap<string, string>,
		t: Translate,
		categoryRoot: string,
	): SceneViewModel {
		return {
			id: scene.sceneId,
			path: scene.path,
			title: scene.title,
			rank: scene.rank,
			povPath: scene.povPath ?? '',
			povName:
				scene.povPath === null
					? ''
					: scene.povPath === SCENE_POV_OMNISCIENT
						? t('modal.scene.povOmniscient')
						: scene.povPath === SCENE_POV_MULTIPLE
							? t('modal.scene.povMultiple')
							: (characterNames.get(scene.povPath) ??
								// The character is gone, so its note name is the only name
								// left to show for it.
								(scene.povPath.split('/').pop() ?? scene.povPath).replace(
									/\.md$/u,
									'',
								)),
			povMissing:
				scene.povPath !== null &&
				scene.povPath !== SCENE_POV_OMNISCIENT &&
				scene.povPath !== SCENE_POV_MULTIPLE &&
				!characterNames.has(scene.povPath),
			times: scene.times,
			locations: scene.locations,
			characterPaths: scene.characters,
			conflict: scene.conflict,
			color: scene.color,
			gallery: scene.gallery,
			galleryMain: scene.galleryMain,
			linkedManuscript: scene.linkedManuscript.map((raw) => {
				const link = parseWikiLink(raw);
				return {
					raw,
					linktext: link?.linktext ?? raw,
					target: link?.target ?? raw,
					label: wikiLinkLabel(raw),
				};
			}),
			progressStatus: scene.progressStatus,
			aliases: scene.aliases,
			categoryPaths: scene.categories.map((raw) =>
				categoryDisplayPath(raw, categoryRoot),
			),
			worldStatus: scene.worldStatus,
			customFields: scene.customFields,
			relationships: scene.relationships,
			events: scene.events,
			revision: scene.revision,
			readOnly: scene.readOnly,
			healthIssues: this.issueViewModels(
				scene.path,
				scene.sectionHealth,
				t,
			),
		};
	}

	private entityViewModel(
		entity: WorldbuildingRecord,
		t: Translate,
		categoryRoot: string,
	): WorldbuildingEntityViewModel {
		return {
			id: entity.entityId,
			path: entity.path,
			name: entity.name,
			kind: entity.kind,
			rank: entity.rank,
			progressStatus: entity.progressStatus,
			aliases: entity.aliases,
			categoryPaths: entity.categories.map((raw) =>
				categoryDisplayPath(raw, categoryRoot),
			),
			description: entity.description,
			timeKind: entity.timeKind,
			timeStart: entity.timeStart,
			timeEnd: entity.timeEnd,
			color: entity.color,
			gallery: entity.gallery,
			galleryMain: entity.galleryMain,
			timeStartMissing: this.termMissing(entity.timeStart, entity.path),
			timeEndMissing: this.termMissing(entity.timeEnd, entity.path),
			worldStatus: entity.worldStatus,
			customFields: entity.customFields,
			relationships: entity.relationships,
			revision: entity.revision,
			readOnly: entity.readOnly,
			healthIssues: this.issueViewModels(entity.path, entity.sectionHealth, t),
		};
	}

	/**
	 * Whether a stored term names a note that is no longer there. Resolved the
	 * way the health check resolves it, so the table and the report never
	 * disagree about what is missing.
	 */
	private termMissing(raw: string, sourcePath: string): boolean {
		const value = raw.trim();
		if (value.length === 0) return false;
		const term = parseTerm(value);
		return (
			term.kind === 'link' &&
			this.projects.repository.resolveLink(term.path, sourcePath) === null
		);
	}

	private issueViewModels(
		path: string,
		inspection: ManagedSectionsInspection,
		t: Translate,
	): ManagedSectionIssueViewModel[] {
		return inspection.issues.map((issue) => ({
			path,
			sectionId: issue.sectionId,
			sectionLabel: this.sectionLabel(issue, t),
			code: issue.code,
			action: null,
			message: t(`editor.managedSection.issue.${issue.code}`),
			// A marker issue is about the section it names and nothing else, so
			// it has no list of its own to show.
			names: [],
			blocking:
				issue.code !== 'unknown-section' &&
				issue.code !== 'unrecognized-record',
			kind: 'section',
			stepIds: [],
			canOpen: true,
			repairable: false,
			repairField: null,
		}));
	}

	private sectionLabel(issue: ManagedMarkerIssue, t: Translate): string {
		if (issue.sectionId === null) {
			return t('editor.managedSection.damagedTitle');
		}
		const key = `editor.managedSection.name.${issue.sectionId}`;
		const translated = t(key);
		return translated === key ? issue.sectionId : translated;
	}

	private requireExpectedRevision(revision: string | undefined): string {
		if (revision === undefined || revision.length === 0) {
			throw new Error(this.t('errors.concurrentChange'));
		}
		return revision;
	}

	private rethrowLocalizedMutationError(error: unknown): never {
		if (error instanceof DuplicateNameError) {
			const key =
				error.kind === 'character'
					? 'errors.characterExists'
					: error.kind === 'scene'
						? 'errors.sceneExists'
						: error.kind === 'project'
							? 'errors.projectExists'
							: 'errors.entityExists';
			throw new Error(this.t(key, { name: error.requestedName }));
		}
		if (error instanceof KindRegistrationRefusedError) {
			throw new Error(
				this.t('errors.kindNotRegistrable', { name: error.kindId }),
			);
		}
		if (error instanceof ConcurrentChangeError) {
			throw new Error(this.t('errors.concurrentChange'));
		}
		if (error instanceof UnsafeSectionError) {
			throw new Error(this.t('editor.managedSection.damagedDescription'));
		}
		if (error instanceof UnsupportedSchemaError) {
			throw new Error(this.t('editor.managedSection.readOnlyNewerSchema'));
		}
		if (error instanceof ArchiveFolderIsProjectError) {
			throw new Error(this.t('errors.archiveFolderIsProject'));
		}
		if (error instanceof ImportRefusedError) {
			const key =
				error.code === 'same-project'
					? 'errors.importSameProject'
					: error.code === 'read-only-source'
						? 'errors.importReadOnlySource'
						: error.code === 'read-only-target'
							? 'errors.readOnly'
							: error.code === 'nested'
								? 'errors.importNested'
								: 'errors.importKindRefused';
			throw new Error(this.t(key, { name: error.detail ?? '' }));
		}
		if (error instanceof LinkUpdatePromptError) {
			throw new Error(this.t('errors.busyWithLocalApi'));
		}
		throw error;
	}

	private async openCreateProjectModal(
		t: Translate = this.globalT,
		defaultLocale: ProjectLanguage = this.getDefaultProjectLocale(),
	): Promise<void> {
		try {
			const [existing, sources] = await Promise.all([
				this.discoverProjects(),
				this.importSources(null),
			]);
			new CreateProjectModal(
				this.app,
				t,
				defaultLocale,
				existing.map((project) => project.title),
				seriesNames(existing),
				sources,
				async (request) => {
					const vaultWasEmpty = (await this.discoverProjects()).length === 0;
					const project = await this.createProject(request);
					if (
						!vaultWasEmpty ||
						!(await this.reuseEmptyDashboard(project))
					) {
						await this.selectProject(project.path);
					}
					await this.refreshDashboards();
					// On the new project's own dashboard, so a change of mind
					// in the dialog leaves the project standing as made.
					if (request.startFrom !== null) {
						await this.openImportDialog(project.path, request.startFrom);
					}
				},
			).open();
		} catch (error) {
			this.showError(error);
		}
	}

	/** What a kind is called wherever a command has to ask which one. */
	private kindLabel(kind: EntityKindId, t: Translate = this.t): string {
		if (kind === 'character' || kind === 'scene') {
			return t(`definition.kind.${kind}`);
		}
		return isWorldbuildingKind(kind) ? t(`worldbuilding.kind.${kind}`) : kind;
	}

	/**
	 * Asks which kind, over every kind a project keeps. Characters and scenes
	 * stand with the worldbuilding kinds here, as they do in the rail and in
	 * each of the three vocabularies. Null when the author walked away.
	 */
	private async askEntityKind(
		project: ProjectSnapshot,
		t: Translate = this.t,
	): Promise<EntityKindId | null> {
		return promptForDefinitionKind(
			this.app,
			t,
			entityKindIds(project.worldbuildingKinds).map((kind) => ({
				kind,
				label: this.kindLabel(kind, t),
			})),
		);
	}

	/**
	 * A note made from words selected in the manuscript or a note: the kind is
	 * asked first, then that kind's own form opens with the words as its name.
	 * The form is the dashboard's, so it is the whole form the dashboard's
	 * button opens, and the page the author was on stays in front.
	 */
	async addEntityFromText(projectPath: string | null, name: string): Promise<void> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return;
		const t = (key: string, vars?: Record<string, string | number>): string =>
			this.translateForProject(project.locale, key, vars);
		if (project.readOnly) {
			new Notice(t('errors.readOnly'));
			return;
		}
		const kind = await this.askEntityKind(project, t);
		if (kind === null) return;
		await this.withDashboardForm(
			(view) => view.createMemberThroughForm(kind, name),
			false,
			project.projectFile,
		);
	}

	/**
	 * The form of the note a mention names, asked for from the manuscript's
	 * menu or a note's: the dashboard's own form for that note, so it is the
	 * whole form its Edit opens, and the page the author was on stays in
	 * front. A note that cannot be edited is said so: one gone since the page
	 * was marked, or one the plugin may not write.
	 */
	async editMentionedEntity(projectPath: string | null, memberPath: string): Promise<void> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return;
		const t = (key: string, vars?: Record<string, string | number>): string =>
			this.translateForProject(project.locale, key, vars);
		if (project.readOnly) {
			new Notice(t('errors.readOnly'));
			return;
		}
		const opened = await this.withDashboardForm(
			(view) => view.openMemberFormAtPath(memberPath),
			false,
			project.projectFile,
		);
		if (!opened) new Notice(t('manuscript.mention.editRefused'));
	}

	/**
	 * Which note of the project the words join as an alias: its kind first,
	 * then the note, in the one dialog a record's reference is picked in.
	 */
	private askAliasOwner(project: ProjectSnapshot, t: Translate): Promise<PickedEntity | null> {
		const kinds = entityKindIds(project.worldbuildingKinds);
		const entities = Object.values(project.worldbuilding).flat();
		return promptForEntityReference(this.app, t, {
			groups: () => kinds.map((kind) => ({ id: kind, label: this.kindLabel(kind, t) })),
			entitiesIn: (group) => {
				if (group === 'character') {
					return project.characters.map((record) => ({ value: record.characterId, label: record.name }));
				}
				if (group === 'scene') {
					return project.scenes.map((record) => ({ value: record.sceneId, label: record.title }));
				}
				return entities
					.filter((record) => record.kind === group)
					.map((record) => ({ value: record.entityId, label: record.name }));
			},
		});
	}

	/** The note picked, as the alias write needs it: what it is called now, and its write under its revision. */
	private aliasOwnerOf(
		project: ProjectSnapshot,
		picked: PickedEntity,
	): { name: string; aliases: readonly string[]; write: (aliases: string[]) => Promise<string> } | null {
		const id = picked.option.value;
		const path = project.projectFile;
		if (picked.group === 'character') {
			const record = project.characters.find((candidate) => candidate.characterId === id);
			if (record === undefined) return null;
			return {
				name: record.name,
				aliases: record.aliases,
				write: (aliases) => this.patchCharacter(id, { expectedRevision: record.revision, aliases }, path),
			};
		}
		if (picked.group === 'scene') {
			const record = project.scenes.find((candidate) => candidate.sceneId === id);
			if (record === undefined) return null;
			return {
				name: record.title,
				aliases: record.aliases,
				write: (aliases) => this.patchScene(id, { expectedRevision: record.revision, aliases }, path),
			};
		}
		const record = Object.values(project.worldbuilding)
			.flat()
			.find((candidate) => candidate.entityId === id);
		if (record === undefined) return null;
		return {
			name: record.name,
			aliases: record.aliases,
			write: (aliases) => this.patchEntity(id, { expectedRevision: record.revision, aliases }, path),
		};
	}

	/**
	 * Words selected in the manuscript or a note, added to a note the project
	 * already has as one of its aliases: the kind is asked first, then the
	 * note, as a record's reference is picked. Words that already name the
	 * note, as its name or one of its aliases, are left as they are and said
	 * so.
	 */
	async addAliasFromText(projectPath: string | null, name: string): Promise<void> {
		const project = await this.resolveProject(projectPath);
		if (project === null) return;
		const t = (key: string, vars?: Record<string, string | number>): string =>
			this.translateForProject(project.locale, key, vars);
		if (project.readOnly) {
			new Notice(t('errors.readOnly'));
			return;
		}
		const picked = await this.askAliasOwner(project, t);
		if (picked === null) return;
		const owner = this.aliasOwnerOf(project, picked);
		if (owner === null) return;
		// Matched as names are matched everywhere else, folded: a variant in case or spacing is the same name.
		const folded = foldName(name);
		if (foldName(owner.name) === folded || owner.aliases.some((alias) => foldName(alias) === folded)) {
			new Notice(t('manuscript.menu.aliasExists', { alias: name, name: owner.name }));
			return;
		}
		await owner.write([...owner.aliases, name]);
		await this.refreshDashboards({ streams: true });
		new Notice(t('manuscript.menu.aliasAdded', { alias: name, name: owner.name }));
	}

	private async addWorldbuildingNote(): Promise<void> {
		const project = await this.requireCurrentProject();
		const kind = await this.askEntityKind(project);
		if (kind === null) return;
		const view = await this.revealDashboard();
		await view?.startEntityCreation(kind);
	}

	private async startWorldbuildingKind(): Promise<void> {
		await this.requireCurrentProject();
		const view = await this.revealDashboard();
		view?.startKindCreation();
	}

	private async openWorldbuildingBase(): Promise<void> {
		const project = await this.requireCurrentProject();
		const kind = await this.askEntityKind(project);
		if (kind === null) return;
		// The two oldest bases are named for their contents rather than their
		// kind, from before the kinds were a list anything could join.
		const base =
			kind === 'character' ? 'characters' : kind === 'scene' ? 'scenes' : kind;
		await this.openProjectBase(base);
		await this.refreshDashboards();
	}

	/** Adds one entry to a vocabulary, under whichever kind keeps it. */
	private async addDefinitionEntry(id: DefinitionFileChoice): Promise<void> {
		const project = await this.requireCurrentProject();
		const kind = await this.askEntityKind(project);
		if (kind === null) return;
		const created = await promptForDefinitionPath(this.app, this.t, id, '');
		if (created === null) return;
		const result = await this.addDefinitionPath(
			kind,
			id,
			created.path,
			created.description,
			project.projectFile,
		);
		if (!result.ok) {
			new Notice(
				result.code === 'too-deep'
					? this.t('form.definition.tooDeep', { count: MAX_DEFINITION_DEPTH })
					: this.t('form.definition.invalid', { name: result.segment }),
			);
			return;
		}
		await this.refreshDashboards();
	}

	/**
	 * The palette's way in to the same form the dashboard's own button opens.
	 *
	 * Asked of the dashboard rather than built here. A member form offers the
	 * universal rows -- aliases, category, the record editors -- only when it is
	 * handed the project context they draw on, and a form built straight from a
	 * command has none: the command quietly opened a shorter form than the
	 * button did, missing the very fields these notes are filed by. The
	 * worldbuilding command already went this way; the other two did not.
	 */
	private async openCreateCharacterModal(): Promise<void> {
		try {
			await this.requireCurrentProject();
			const view = await this.revealDashboard();
			await view?.startEntityCreation('character', false);
		} catch (error) {
			this.showError(error);
		}
	}

	/** As above: the dashboard's own scene form, opened from the palette. */
	private async openCreateSceneModal(): Promise<void> {
		try {
			await this.requireCurrentProject();
			const view = await this.revealDashboard();
			await view?.startEntityCreation('scene', false);
		} catch (error) {
			this.showError(error);
		}
	}

	private showError(error: unknown): void {
		// A change of the author's that would rename something is refused
		// while a caller of the local API is at work and Obsidian is set to
		// ask about links: the repository cannot tell whose rename it is,
		// see its `unattended`. The refusal's own words are the caller's.
		// The author is told what happened to them, and that it will pass.
		if (error instanceof LinkUpdatePromptError) {
			new Notice(this.t('errors.busyWithLocalApi'));
			return;
		}
		new Notice(error instanceof Error ? error.message : this.t('errors.unknown'));
	}

	private showRepairReport(report: RepairReportViewModel): void {
		// The forms these rows offer are filled from the dashboard's own model,
		// so the report opened from the command palette offers them only while a
		// dashboard for this project is open to ask.
		const dashboard = this.dashboardViewForRecentProject();
		new RepairReportModal(
			this.app,
			this.t,
			report,
			(path, sectionId) =>
				this.openManagedFile(path, sectionId ?? undefined),
			async (entry) => {
				await this.repairMissingStructureItem(
					entry.path,
					entry.repairField ?? undefined,
					entry.repairCode ?? undefined,
				);
				await this.refreshDashboards();
				return this.checkCurrentProject();
			},
			dashboard === null
				? null
				: async (memberId) => {
						await dashboard.editMemberById(memberId);
						await this.refreshDashboards();
						return this.checkCurrentProject();
					},
		).open();
	}

	async openSceneForm(intent: SceneFormIntent, projectPath?: string, onSaved?: () => void): Promise<string | null> {
		return this.withDashboardForm((view) => onSaved === undefined
			? view.openSceneForm(intent) : view.openSceneForm(intent, onSaved), null, projectPath);
	}

	async openCharacterForm(id: string, projectPath?: string, onSaved?: () => void): Promise<void> {
		await this.withDashboardForm((view) => onSaved === undefined
			? view.openCharacterForm(id) : view.openCharacterForm(id, onSaved), undefined, projectPath);
	}

	async openRelationship(source: { group: GraphMemberGroup; id: string }, record: number, projectPath?: string): Promise<boolean> {
		return this.withDashboardForm((view) => view.openRelationship(source, record), false, projectPath);
	}

	async openCreateCharacterForm(afterIndex: number | null, projectPath?: string, onSaved?: () => void): Promise<string | null> {
		return this.withDashboardForm((view) => onSaved === undefined
			? view.openCreateCharacterForm(afterIndex) : view.openCreateCharacterForm(afterIndex, onSaved), null, projectPath);
	}

	async openEntityForm(intent: EntityFormIntent, projectPath?: string, onSaved?: () => void): Promise<string | null> {
		return this.withDashboardForm((view) => onSaved === undefined
			? view.openEntityForm(intent) : view.openEntityForm(intent, onSaved), null, projectPath);
	}

	async createMemberFromField(group: EntityGroupId, name: string, projectPath?: string): Promise<{ id: string; name: string } | null> {
		return this.withDashboardForm((view) => view.createMemberFromField(group, name), null, projectPath);
	}

	/**
	 * Any file of the vault opened: a note through the note pane, a file the
	 * app has a view for in a tab of its own, and anything else with the
	 * machine's own program for it, where the app can ask for one.
	 */
	async openProjectFile(path: string): Promise<void> {
		const file = this.app.vault.getFileByPath(path);
		if (!(file instanceof TFile)) {
			throw new Error(this.t('errors.projectFileMissing', { path }));
		}
		if (file.extension === 'md') {
			await this.openManagedFile(path);
			return;
		}
		// Neither is in the published API; each is read off the app as it stands, and left alone where it is not there.
		const app = this.app as unknown as {
			viewRegistry?: { getTypeByExtension?: (extension: string) => string | undefined };
			openWithDefaultApp?: (path: string) => Promise<void>;
		};
		const viewType = app.viewRegistry?.getTypeByExtension?.(file.extension);
		if (viewType === undefined && app.openWithDefaultApp !== undefined) {
			await app.openWithDefaultApp.call(this.app, file.path);
			return;
		}
		const leaf = this.app.workspace.getLeaf('tab');
		await leaf.openFile(file, { active: true });
		await this.app.workspace.revealLeaf(leaf);
	}

	/**
	 * A web address handed to the app from the window it was asked in, which
	 * opens it as the author has it set to. Only a web address is handed on:
	 * a file path or any other scheme is refused, since the app would treat
	 * it as more than a link.
	 */
	openExternalLink(url: string, from: HTMLElement): void {
		if (!/^https?:\/\//iu.test(url)) {
			throw new Error(this.t('freeformCanvas.open.linkRefused'));
		}
		from.win.open(url);
	}

	/**
	 * Brings one task's card into sight on its project's task board. Unlike a
	 * form, the board is where the author is going, so the project's dashboard
	 * comes forward: the one standing for the project, or a new tab.
	 */
	async revealTask(projectPath: string, taskId: string): Promise<boolean> {
		await this.selectProject(projectPath);
		const leaf = this.findOpenProjectLeaf(projectPath);
		if (leaf === undefined || !(leaf.view instanceof SnowflakeDashboardView)) return false;
		return leaf.view.revealTask(taskId);
	}

	/** Opens a dashboard-owned form while keeping the requesting surface active. */
	private async withDashboardForm<T>(
		open: (view: SnowflakeDashboardView) => Promise<T>,
		fallback: T,
		projectPath = this.settings.recentProjectPath,
	): Promise<T> {
		const recent = projectPath;
		if (recent === null) return fallback;
		const existing = this.findOpenProjectLeaf(recent);
		let view = existing?.view instanceof SnowflakeDashboardView ? existing.view : null;
		let background = false;
		if (view === null) {
			// Capture across windows before loading or creating a dashboard,
			// so the form returns to the surface that requested it.
			const from = this.app.workspace.getMostRecentLeaf();
			// A restored tab may still hold a deferred view. Find it by its
			// saved project path before deciding a new dashboard is needed.
			let leaf = this.findOpenProjectLeaf(recent);
			if (leaf === undefined) {
				leaf = this.app.workspace.getLeaf('tab');
				await leaf.setViewState({
					type: DASHBOARD_VIEW_TYPE,
					active: false,
					state: { projectPath: recent, selectedStep: this.getRecentStep() },
				});
			}
			await leaf.loadIfDeferred();
			// Creating a tab can take the front; keep the requesting surface active.
			if (
				from !== null && from !== leaf &&
				this.app.workspace.getMostRecentLeaf() === leaf
			) {
				await this.app.workspace.revealLeaf(from);
				this.app.workspace.setActiveLeaf(from, { focus: true });
			}
			view = leaf.view instanceof SnowflakeDashboardView ? leaf.view : null;
			background = true;
		}
		if (view === null || view.getProjectPath() !== recent) return fallback;
		try {
			return await open(view);
		} finally {
			// A frame drawn while hidden draws again at its first reveal.
			if (background) view.queueRefreshWhenShown();
		}
	}

	/** The open dashboard showing the project the report is about, if any. */
	private dashboardViewForRecentProject(): SnowflakeDashboardView | null {
		const recent = this.settings.recentProjectPath;
		if (recent === null) return null;
		const leaf = this.findOpenProjectLeaf(recent);
		return leaf?.view instanceof SnowflakeDashboardView ? leaf.view : null;
	}
}

function parentPath(path: string): string {
	const index = path.lastIndexOf('/');
	return index < 0 ? '' : path.slice(0, index);
}

function basename(path: string): string {
	const index = path.lastIndexOf('/');
	return index < 0 ? path : path.slice(index + 1);
}

function nextAnimationFrame(targetWindow: Window): Promise<void> {
	return new Promise((resolve) => {
		targetWindow.requestAnimationFrame(() => resolve());
	});
}
