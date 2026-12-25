import {
	App,
	DropdownComponent,
	Menu,
	type Modal,
	Notice,
	Setting,
	TFolder,
	ToggleComponent,
	type TFile,
	getIconIds,
	setIcon,
	setTooltip,
} from 'obsidian';

import {
	CHAPTER_RULE_KINDS,
	chapterRuleProblem,
	proposeChapterArrangementPlacement,
	type ChapterArrangementProposal,
	type ChapterNumbering,
	type ChapterPlacement,
	type NumberedNote,
	type MacaronColor,
	SCENE_POV_MULTIPLE,
	SCENE_POV_OMNISCIENT,
	SESSION_LIMITS,
	TIME_KINDS,
	wikiLinkLabel,
	WRITING_MODES,
	WRITING_SESSION_SCOPES,
	WRITING_SESSION_TYPES,
	addSceneCastMember,
	clampSessionValue,
	foldName,
	galleryDraftOf,
	isChoosableScenePov,
	isImagePath,
	isNameTaken,
	isTimeKind,
	normalizeSceneCast,
	isSafeFileName,
	type EntityKindId,
	type GalleryDraft,
	type ProgressStatus,
	type SessionLimit,
	type TimeKind,
	type WritingMode,
	type WritingSessionScope,
	type WritingSessionType,
	isWorldbuildingKind,
	type WorldbuildingKindId,
	HIGHLIGHT_DECORATIONS,
	type ChapterNumberRule,
	type ChapterRuleKind,
	type CustomHighlightRule,
	type HighlightDecoration,
	type HighlightRuleKind,
	isProjectLanguage,
	PROJECT_LANGUAGES,
} from '../domain';
import type { MemberUsage, ProjectSeries } from '../services';
import {
	importEntries,
	isHeldKind,
	type StreamImportEntry,
	type StreamImportKind,
	type StreamImportPlan,
} from './explorer-import';
import { FieldSuggest } from './field-suggest';
import { GalleryField, galleryFieldState, type GalleryFieldState, type GallerySource } from './gallery-field';
import { submitOnModEnter } from './modal-keys';
import { addColorChip } from './presentation-controls';
import {
	duplicateFieldTitle,
	parseCustomFields,
	serializeCustomFields,
	type CustomField,
	type RecordLine,
} from '../templates';
import {
	CategoryPathField,
	ChipListField,
	CustomFieldsEditor,
	NoteField,
	NoteListField,
	RecordCardsEditor,
	addProgressStatusControl,
	renderRecordLine,
	renderRecordPickFrame,
	type CustomFieldTemplateSource,
	type DefinitionPathSource,
	type EntityGroupId,
	type PickedEntity,
	type RecordDraft,
	type RecordEditorContext,
} from './entity-form';
import { LOCALE_NAMES, t as translate } from '../i18n';
import {
	displayProjectRoot,
	isValidProjectRoot,
	normalizeProjectRoot,
} from '../project-root';
import type { ProjectLocale } from '../settings';
import { groupBySeries, seriesNames } from './series';
import { buildSeriesField, type SeriesField } from './series-field';
import { importSourceOptions, type ImportSourceOption } from './series';
import {
	buildOptionField,
	buildOptionPicker,
	optionsMatching,
	type OptionFieldConfig,
	type OptionPicker,
	type PickerOption,
} from './option-picker';
import { paintCount } from './pane-parts';
import { writeUnderWay } from './pending-writes';
import { wholeManuscriptDestination } from './linked-manuscript';
import {
	buildProjectRootField,
	type ProjectRootField,
} from './project-root-field';
import { RenderStateKeeper } from './render-state';
import type { SessionSetup } from './session-panel';
import { renderSnowflakeEvolution } from './snowflake-evolution';
import type {
	DefinitionFileChoice,
	RepairReportViewModel,
} from './view-model';
import { SnowflakeFuzzySuggestModal, SnowflakeModal, SnowflakeSuggestModal } from './dialog-base';
import { DIALOG_CLASS } from './dialog-class';

const PROJECT_LIST_SELECTOR = '.snowflake-method-project-manager-list';
const ARCHIVED_LIST_SELECTOR = '.snowflake-method-project-manager-archived-list';
const PROJECT_MANAGER_MAIN_SELECTOR = '.snowflake-method-project-manager-main';

export type Translate = (
	key: string,
	vars?: Record<string, string | number>,
) => string;

export interface CreateProjectRequest {
	title: string;
	locale: ProjectLocale;
	/** The series the project is born into, or null for one on its own. */
	series: ProjectSeries | null;
	/** The project whose design the new one imports once made, or null for a blank one. */
	startFrom: string | null;
}

export interface ManageProjectOption {
	path: string;
	rootPath: string;
	projectId: string;
	title: string;
	readOnly: boolean;
	series: ProjectSeries | null;
	hasStructureIssues: boolean;
	hasMarkerIssues: boolean;
}

/** What the series dialog answers: a series, or null to leave one. */
export interface SeriesChoice {
	series: ProjectSeries | null;
}

/**
 * Both manager lists at once, because archiving and restoring each move a
 * project from one list to the other: a callback answering only the list it
 * changed would leave the other showing the project twice or not at all.
 */
export interface ManageProjectLists {
	projects: readonly ManageProjectOption[];
	archived: readonly ManageProjectOption[];
}

export interface CreateCharacterRequest {
	name: string;
	aliases: string[];
	categoryPaths: string[];
	progressStatus: ProgressStatus;
	oneSentenceStoryline: string;
	oneParagraphStoryline: string;
	motivation: string;
	goal: string;
	conflict: string;
	growth: string;
	worldStatus: RecordLine[];
	relationships: RecordLine[];
	customFields: string;
	/** The pictures as the form holds them; absent from a form that offered no gallery. */
	gallery?: GalleryDraft;
	expectedRevision?: string;
}

export interface CharacterOption {
	id: string;
	path: string;
	name: string;
}

export interface CreateSceneRequest {
	title: string;
	aliases: string[];
	categoryPaths: string[];
	progressStatus: ProgressStatus;
	times: string[];
	locations: string[];
	characterPaths: string[];
	conflict: string;
	worldStatus: RecordLine[];
	relationships: RecordLine[];
	povPath: string;
	events: string;
	customFields: string;
	/** The board tint, or null while the scene wears none. */
	color: MacaronColor | null;
	/** Manuscript links as raw wikilinks, kept exactly as typed. */
	linkedManuscript: string[];
	/** The pictures as the form holds them; absent from a form that offered no gallery. */
	gallery?: GalleryDraft;
	expectedRevision?: string;
}

export interface EntityFormRequest {
	kind: WorldbuildingKindId;
	name: string;
	aliases: string[];
	categoryPaths: string[];
	progressStatus: ProgressStatus;
	description: string;
	timeKind: TimeKind | null;
	timeStart: string;
	timeEnd: string;
	worldStatus: RecordLine[];
	relationships: RecordLine[];
	customFields: string;
	/** The pictures as the form holds them; absent from a form that offered no gallery. */
	gallery?: GalleryDraft;
	expectedRevision?: string;
}

/** One pickable group: its id and the name the picker shows for it. */
export interface EntityGroupOption {
	id: EntityGroupId;
	label: string;
}

/**
 * Everything the record editors need from the project: who can be pointed at,
 * and which definition files supply the labels. Built by the dashboard once
 * per opened form.
 */
export interface MemberFormContext {
	/**
	 * The project the form writes into, marked on its dialog as the dashboard
	 * marks its own root: a form opened from a note's menu belongs to the
	 * note's project, which need not be the current one, and the menu over
	 * the form's boxes makes its entities and sticky notes where the mark says.
	 */
	projectPath: string;
	notice: (message: string) => void;
	/**
	 * The groups a record can point into, labelled and in rail order. The
	 * list is the project's own: registered kinds stand in it beside the
	 * built-ins, so a picker built from anything static would lose them.
	 */
	groups: () => readonly EntityGroupOption[];
	/** Every note of one group, for the picker that points a record at one. */
	entitiesIn: (group: EntityGroupId) => readonly PickerOption[];
	/**
	 * Makes a note of that group, for a field asked for something the project
	 * does not have yet. `onlyGroup` is for a field that takes one group and no
	 * other: the form that opens holds the kind rather than offering to change
	 * it, because changing it would make a note the field cannot accept.
	 */
	createIn: (
		group: EntityGroupId,
		name: string,
		options?: { onlyGroup?: boolean },
	) => Promise<PickerOption | null>;
	/** Which group a stored link belongs to, or null when it left the project. */
	groupOf: (path: string) => EntityGroupId | null;
	members: () => readonly PickerOption[];
	times: () => readonly PickerOption[];
	/** The manuscript's notes as raw links, in reading order, for a scene's linked manuscript. */
	manuscriptNotes: () => readonly PickerOption[];
	/** Resolve a manuscript target in this form's source-note context. */
	resolveManuscriptTarget?: (target: string) => string | null;
	/** Orders displayed links by their resolved manuscript notes, preserving the raw links. */
	orderLinkedManuscript: (links: readonly string[]) => readonly string[];
	/** Whether a stored link has no destination in the vault, resolved from the scene. */
	linkedManuscriptMissing: (raw: string) => boolean;
	/** Resolves a stored scene link and reveals its note in the manuscript stream. */
	openLinkedManuscript: (raw: string) => Promise<void>;
	categories: DefinitionPathSource;
	worldStatusLabels: DefinitionPathSource;
	relationshipLabels: DefinitionPathSource;
	/** Vault paths of the definition files, for the label links records store. */
	worldStatusPath: string;
	relationshipPath: string;
	/** The kind's template-note machinery, for the custom-fields block. */
	kindTemplates: CustomFieldTemplateSource;
}

/**
 * Turns the custom-field rows into the block to store, refusing what cannot
 * be stored: a titled twin, or words under no title at all. Refusals speak
 * as notices, because a long form scrolls its rows out of sight.
 */
function collectCustomFieldsBlock(
	t: Translate,
	initialBlock: string,
	rows: readonly CustomField[],
): { ok: true; block: string } | { ok: false } {
	const collected = collectCustomFieldRows(t, rows);
	if (!collected.ok) return collected;
	return {
		ok: true,
		block: serializeCustomFields(initialBlock, collected.fields),
	};
}

/** The rows worth storing, or a spoken refusal: a twin or an untitled text. */
export function collectCustomFieldRows(
	t: Translate,
	rows: readonly CustomField[],
): { ok: true; fields: CustomField[] } | { ok: false } {
	const untitled = rows.find(
		(row) => row.title.trim().length === 0 && row.content.trim().length > 0,
	);
	if (untitled !== undefined) {
		new Notice(t('form.customFields.untitled'));
		return { ok: false };
	}
	const kept = rows.filter((row) => row.title.trim().length > 0);
	const duplicate = duplicateFieldTitle(kept.map((row) => row.title));
	if (duplicate !== null) {
		new Notice(t('form.customFields.duplicate', { name: duplicate }));
		return { ok: false };
	}
	return { ok: true, fields: kept };
}

/** The custom-fields block, standing first among the record editors. */
function attachCustomFields(
	app: App,
	t: Translate,
	block: HTMLElement,
	context: MemberFormContext,
	state: { rows: CustomField[]; touched: boolean },
	seedFromTemplate: boolean,
): CustomFieldsEditor {
	const editor = new CustomFieldsEditor({
		app,
		t,
		rows: state.rows,
		template: context.kindTemplates,
		seedFromTemplate,
		onExport: () => {
			void exportCustomFields(app, t, context.kindTemplates, state.rows);
		},
		touched: () => state.touched,
		markTouched: () => {
			state.touched = true;
		},
	});
	editor.attach(block);
	return editor;
}

/**
 * The gallery row every member form carries before its record editors: the
 * note's pictures, held by the form until its save lands them. The vault's
 * pictures are offered through the chooser below; the device's through the
 * row's own file input.
 */
function buildGalleryRow(
	app: App,
	t: Translate,
	container: HTMLElement,
	context: MemberFormContext,
	form: 'character' | 'scene',
	state: GalleryFieldState,
): GalleryField {
	const setting = new Setting(container).setName(t('form.gallery'));
	setting.settingEl.addClass(
		`snowflake-method-${form}-setting`,
		`snowflake-method-${form}-gallery-setting`,
	);
	const field = new GalleryField(
		{
			app,
			t,
			sourcePath: context.projectPath,
			pickFromVault: (exclude) => promptForGalleryPicture(app, t, exclude),
			pickSource: () => promptForGallerySource(app, t),
		},
		state,
	);
	// The way in stands at the end of the row's name, and asks where from.
	const add = setting.infoEl.createEl('button', {
		cls: 'snowflake-method-gallery-add',
		text: t('common.add'),
		attr: { type: 'button' },
	});
	add.addEventListener('click', (event) => {
		event.preventDefault();
		void field.add();
	});
	field.attach(setting.controlEl);
	return field;
}

/** One way a picture comes in, as the picker lists it. */
interface GallerySourceChoice {
	source: GallerySource;
	label: string;
}

/** Asks where a picture comes from: the vault's pictures, or the device's file chooser. */
class GallerySourceModal extends SnowflakeSuggestModal<GallerySourceChoice> {
	private answered: GallerySource | null = null;
	private readonly choices: readonly GallerySourceChoice[];

	constructor(
		app: App,
		t: Translate,
		private readonly done: (source: GallerySource | null) => void,
	) {
		super(app);
		this.modalEl.addClass(DIALOG_CLASS);
		this.setPlaceholder(t('form.gallery.sourcePlaceholder'));
		this.choices = [
			{ source: 'vault', label: t('form.gallery.addFromVault') },
			{ source: 'device', label: t('form.gallery.addFromDevice') },
		];
	}

	getSuggestions(query: string): GallerySourceChoice[] {
		const wanted = query.trim().toLowerCase();
		return wanted.length === 0
			? [...this.choices]
			: this.choices.filter((choice) => choice.label.toLowerCase().includes(wanted));
	}

	renderSuggestion(choice: GallerySourceChoice, el: HTMLElement): void {
		el.setText(choice.label);
	}

	onChooseSuggestion(choice: GallerySourceChoice): void {
		this.answered = choice.source;
	}

	/** Settled after the dialog is gone, however it closed, as the kind picker is. */
	onClose(): void {
		super.onClose();
		void Promise.resolve().then(() => {
			this.done(this.answered);
		});
	}
}

/** Asks where a picture comes from, or null when nobody answered. */
export function promptForGallerySource(app: App, t: Translate): Promise<GallerySource | null> {
	return new Promise((resolve) => {
		new GallerySourceModal(app, t, resolve).open();
	});
}

/**
 * The record editors every member form carries -- custom fields, world
 * status, relationships -- built the one way, so the three forms hold one
 * copy of the wiring. Drafts ride along for the form that redraws mid-edit.
 */
function buildMemberRecordEditors(options: {
	app: App;
	t: Translate;
	container: HTMLElement;
	context: MemberFormContext;
	customFieldState: { rows: CustomField[]; touched: boolean };
	seedFromTemplate: boolean;
	recordContext: (
		labels: DefinitionPathSource,
		definitionId: DefinitionFileChoice,
	) => RecordEditorContext;
	worldStatus: readonly RecordLine[];
	relationships: readonly RecordLine[];
	worldStatusDrafts?: readonly RecordDraft[];
	relationshipDrafts?: readonly RecordDraft[];
}): {
	customFields: CustomFieldsEditor;
	worldStatus: RecordCardsEditor;
	relationships: RecordCardsEditor;
} {
	const block = options.container.createDiv({
		cls: 'snowflake-method-record-editors',
	});
	const customFields = attachCustomFields(
		options.app,
		options.t,
		block,
		options.context,
		options.customFieldState,
		options.seedFromTemplate,
	);
	const worldStatus = new RecordCardsEditor(
		options.recordContext(options.context.worldStatusLabels, 'world-status'),
		options.context.worldStatusPath,
		options.worldStatus,
		{
			title: options.t('form.worldStatus'),
			add: options.t('form.record.addStatus'),
			labelTitle: options.t('form.record.status'),
			labelPlaceholder: options.t('form.definition.placeholder.world-status'),
		},
		false,
		options.worldStatusDrafts ?? [],
	);
	worldStatus.attach(block);
	const relationships = new RecordCardsEditor(
		options.recordContext(options.context.relationshipLabels, 'relationship'),
		options.context.relationshipPath,
		options.relationships,
		{
			title: options.t('form.relationships'),
			add: options.t('form.record.addRelationship'),
			labelTitle: options.t('form.record.relationship'),
			labelPlaceholder: options.t('form.definition.placeholder.relationship'),
		},
		true,
		options.relationshipDrafts ?? [],
	);
	relationships.attach(block);
	return { customFields, worldStatus, relationships };
}

/**
 * The submit-time drain those editors share: the relationship targets
 * demanded -- the missing card marked and named -- and the custom-field rows
 * folded into their block. One copy of the rules, so no form falls behind
 * the others. Null when something refused; the refusal has been said. A null
 * block means the form opened without the editor, and what it holds stands.
 */
function collectMemberEditors(
	t: Translate,
	editors: {
		customFields: CustomFieldsEditor | null;
		relationships: RecordCardsEditor | null;
	},
	initialCustomFields: string,
	rows: readonly CustomField[],
): { customFields: string | null } | null {
	const missingTarget = editors.relationships?.firstMissingTarget() ?? null;
	if (missingTarget !== null) {
		editors.relationships?.revealMissingTarget();
		new Notice(t('form.record.targetRequired', { name: missingTarget }));
		return null;
	}
	if (editors.customFields === null) return { customFields: null };
	const collected = collectCustomFieldsBlock(t, initialCustomFields, rows);
	if (!collected.ok) return null;
	return { customFields: collected.block };
}

/**
 * Offers the form's rows as a template of the kind: a name and a sentence in
 * a small dialog, with a quiet line saying when a namesake would be replaced.
 * The rows are validated first, the way a submit validates them, so the
 * dialog never opens over rows the note could not hold either.
 */
async function exportCustomFields(
	app: App,
	t: Translate,
	source: CustomFieldTemplateSource,
	rows: readonly CustomField[],
): Promise<void> {
	const collected = collectCustomFieldRows(t, rows);
	if (!collected.ok) return;
	const names = source.options().map((option) => option.label);
	const namesake = (name: string): string | null =>
		names.find((candidate) => foldName(candidate) === foldName(name)) ?? null;
	const result = await promptForCustomFieldTemplate(app, t, {
		title: t('modal.customFieldTemplate.exportTitle'),
		submitLabel: t('common.save'),
		rows: null,
		// Asked without a throw: a name of dots alone is one no file can wear
		// either, and the dialog says so as it says it of any other.
		objection: (name) =>
			isSafeFileName(name)
				? null
				: t('modal.customFieldTemplate.invalidName', { name }),
		advisory: (name) => {
			const match = namesake(name);
			return match === null
				? null
				: t('modal.customFieldTemplate.replaceNotice', { name: match });
		},
	});
	if (result === null) return;
	// The dialog is gone by the time the write settles, so a thrown save has
	// to say so itself -- silence here would read as success.
	try {
		const outcome = await source.export({
			name: result.name,
			description: result.description,
			fields: collected.fields,
		});
		if (outcome.ok) {
			new Notice(t('notice.templateExported', { name: result.name }));
			return;
		}
		new Notice(
			outcome.code === 'taken'
				? t('modal.customFieldTemplate.nameTaken', { name: result.name })
				: t('modal.customFieldTemplate.invalidName', { name: result.name }),
		);
	} catch (error) {
		new Notice(error instanceof Error ? error.message : t('errors.unknown'));
	}
}

/**
 * The list a deletion confirm reads a cost out in: nothing when there is
 * nothing to say, else a labelled group of note titles, marked when each
 * named note is left holding a decision rather than just an entry.
 */
function addNoteList(
	container: HTMLElement,
	label: string,
	titles: readonly string[],
	needsDecision: boolean,
): void {
	if (titles.length === 0) return;
	const group = container.createDiv({
		cls: `snowflake-method-delete-member-group${
			needsDecision ? ' needs-decision' : ''
		}`,
	});
	group.createEl('h3', { text: label });
	const list = group.createEl('ul');
	for (const title of titles) list.createEl('li', { text: title });
}

export type SubmitHandler<T> = (value: T) => Promise<void>;

/**
 * The rule that a name may not be one another record of its kind already
 * answers to, wired to the field holding it: an objection under the field as it
 * is typed, the field marked invalid to match, and the same objection standing
 * in the way of a submit.
 *
 * The line keeps its place whether or not it has anything to say, so answering
 * never moves the form under the author — the stylesheet holds the height, and
 * this only ever changes the words.
 *
 * Keeping the name a record already has is not taking one, so it is always
 * allowed. That is what lets a pair sharing a name from before this rule
 * existed still be edited, rather than being held to a rename first.
 */
/**
 * The warning line inside a field's row: the one place that owns how an
 * objection is announced — the alert text, the field marked invalid to match
 * — whatever rule produced it. A notice is the quiet variant: something
 * worth saying with nothing wrong, so the field stays valid. It sits inside
 * the field's own row rather than after it: these forms are grids, where a
 * line of its own would be placed as a cell and land a column's gap away
 * from the field it is about.
 */
class FieldWarning {
	private readonly el: HTMLElement;

	constructor(
		row: HTMLElement,
		private readonly input: HTMLInputElement | null = null,
	) {
		this.el = row.createDiv({
			cls: 'snowflake-method-field-warning',
			attr: { role: 'alert' },
		});
	}

	show(objection: string | null, notice: string | null = null): void {
		this.el.setText(objection ?? notice ?? '');
		this.el.toggleClass('is-notice', objection === null && notice !== null);
		if (this.input === null) return;
		if (objection === null) this.input.removeAttribute('aria-invalid');
		else this.input.setAttribute('aria-invalid', 'true');
	}
}

export class UniqueNameField {
	private warning: FieldWarning | null = null;

	constructor(
		/** The names every other record of the same kind answers to. */
		private readonly taken: readonly string[],
		/** The name this record already has, or null for one being created. */
		private readonly currentName: string | null,
		/** Read late, so a form that redraws in another language re-reads it. */
		private readonly message: () => string,
	) {}

	attach(row: HTMLElement, input: HTMLInputElement | null, value: string): void {
		this.warning = new FieldWarning(row, input);
		this.show(value);
	}

	/** Re-reads the field. Called on the way in and on every keystroke after. */
	show(value: string): void {
		this.warning?.show(this.objection(value));
	}

	/**
	 * What is wrong with `value`, or null when nothing is. An empty field has no
	 * objection here; the required check speaks for it, and has something more
	 * useful to say.
	 */
	objection(value: string): string | null {
		const name = value.trim();
		if (name.length === 0) return null;
		if (
			this.currentName !== null &&
			foldName(name) === foldName(this.currentName)
		) {
			return null;
		}
		return isNameTaken(this.taken, name) ? this.message() : null;
	}
}

function isCrossWindowHTMLElement(
	target: EventTarget | null,
): target is HTMLElement {
	const candidate = target as Node | null;
	return (
		candidate !== null &&
		typeof candidate.instanceOf === 'function' &&
		candidate.instanceOf(HTMLElement)
	);
}

/** Marks a form's dialog with the project its context is for; a form opened without one is the current project's. */
function markFormProject(modal: Modal, context: MemberFormContext | undefined): void {
	if (context !== undefined) modal.modalEl.dataset.snowflakeProject = context.projectPath;
}

export abstract class SnowflakeFormModal<T> extends SnowflakeModal {
	protected t: Translate;
	private readonly submitHandler: SubmitHandler<T>;
	private readonly submitLabelKey: string;
	private submitButton: HTMLButtonElement | null = null;
	private actionsEl: HTMLElement | null = null;
	private submitting = false;

	protected constructor(
		app: App,
		t: Translate,
		title: string,
		onSubmit: SubmitHandler<T>,
		submitLabelKey = 'common.create',
	) {
		super(app);
		this.t = t;
		this.submitHandler = onSubmit;
		this.submitLabelKey = submitLabelKey;
		this.setTitle(title);
		// What every form the plugin opens has in common, for the few things
		// that should be true of all of them at once.
		this.modalEl.addClass(DIALOG_CLASS, 'snowflake-method-form-modal');
		submitOnModEnter(this, () => {
			void this.submit();
		});
	}

	protected abstract buildForm(): void;
	protected abstract collectValue(): T | null;

	/**
	 * What stands at the start of the footer, across from Cancel and the
	 * submit, put there before those two: nothing, unless a form has a
	 * button that takes the whole record away and wants it at the foot with
	 * the others rather than among the fields.
	 */
	protected leadingActions(actions: HTMLElement): void {
		// Nothing stands there in most forms; the row is the override's.
		void actions;
	}

	/** Everything a record editor needs, wired to this modal's own dialogs. */
	protected recordContext(
		context: MemberFormContext,
		labels: DefinitionPathSource,
		definitionId: DefinitionFileChoice,
	): RecordEditorContext {
		return {
			app: this.app,
			t: this.t,
			notice: context.notice,
			labels,
			describeLabel: (path) =>
				promptForDefinitionPath(this.app, this.t, definitionId, path),
			pickEntity: () => promptForEntityReference(this.app, this.t, context),
			entityGroup: context.groupOf,
			times: context.times,
			members: context.members,
		};
	}

	/**
	 * Puts a control on the title row, where a step pane keeps its status. The
	 * title survives a redraw of the form, so an old control is cleared first
	 * rather than joined by a second one.
	 */
	protected titleControls(): HTMLElement {
		this.titleEl.addClass('snowflake-method-form-title');
		const existing = this.titleEl.querySelector(
			'.snowflake-method-form-title-controls',
		);
		existing?.remove();
		return this.titleEl.createDiv({
			cls: 'snowflake-method-form-title-controls',
		});
	}

	onOpen(): void {
		this.renderForm();
		// A form opens with nothing focused. Whatever sits first in the dialog
		// is an accident of layout, and landing on it puts a caret, or a
		// dropdown ready to change on a keypress, where nobody was looking.
		window.setTimeout(() => {
			const active = this.modalEl.ownerDocument.activeElement;
			if (isCrossWindowHTMLElement(active) && this.modalEl.contains(active)) {
				active.blur();
			}
		}, 0);
	}

	protected renderForm(): void {
		this.contentEl.empty();
		this.buildForm();
		// On the dialog itself rather than in the content, so the buttons stand
		// below the scrolling fields and the scrollbar ends above them. A form
		// that re-renders would otherwise stack a second row here.
		this.actionsEl?.remove();
		const actions = this.modalEl.createDiv({
			cls: 'snowflake-method-modal-actions',
		});
		this.actionsEl = actions;
		this.leadingActions(actions);
		const cancel = actions.createEl('button', {
			text: this.t('common.cancel'),
		});
		cancel.addEventListener('click', () => this.close());
		this.submitButton = actions.createEl('button', {
			cls: 'mod-cta',
			text: this.submitLabel(),
		});
		this.submitButton.disabled = !this.canSubmit();
		this.submitButton.addEventListener('click', () => {
			void this.submit();
		});
	}

	/** What the submit button says: the form's own word, unless a form counts what it will do. */
	protected submitLabel(): string {
		return this.t(this.submitLabelKey);
	}

	/** Whether there is anything to submit as the form stands; a form with nothing to do dims its button. */
	protected canSubmit(): boolean {
		return true;
	}

	/** The submit button drawn again, for a form whose choices change what it says or whether it can go. */
	protected refreshSubmit(): void {
		if (this.submitButton === null || this.submitting) return;
		this.submitButton.setText(this.submitLabel());
		this.submitButton.disabled = !this.canSubmit();
	}

	onClose(): void {
		this.contentEl.empty();
		this.actionsEl?.remove();
		this.actionsEl = null;
	}

	/** Saves and closes once; navigation may proceed only after a successful save. */
	protected async submit(): Promise<boolean> {
		if (this.submitting || this.submitButton === null || !this.canSubmit()) return false;
		const value = this.collectValue();
		if (value === null) return false;

		this.submitting = true;
		this.submitButton.disabled = true;
		this.submitButton.setText(this.t('common.working'));
		try {
			// Noted as a write on its way for as long as the handler runs: a
			// save is several writes with the note read back between them, and
			// a quit that waited for one write alone left the rest unwritten.
			await writeUnderWay(Promise.resolve(this.submitHandler(value)));
			this.close();
			return true;
		} catch (error) {
			const message =
				error instanceof Error ? error.message : this.t('errors.unknown');
			new Notice(message);
			this.submitButton.disabled = false;
			this.submitButton.setText(this.submitLabel());
			return false;
		} finally {
			this.submitting = false;
		}
	}
}

export class CreateProjectModal extends SnowflakeFormModal<CreateProjectRequest> {
	private title = '';
	private locale: ProjectLocale;
	private name: UniqueNameField;
	private readonly series: SeriesFields = { name: '', book: '' };
	private seriesField: SeriesField | null = null;
	/** The project file of the source to import from, or empty for a blank start. */
	private startFrom = '';
	private startFromField: OptionPicker | null = null;

	constructor(
		app: App,
		t: Translate,
		defaultLocale: ProjectLocale,
		/** The names the other projects under the same root already answer to. */
		private readonly takenNames: readonly string[],
		/** The series those projects stand in, for the field that offers them. */
		private readonly seriesNames: readonly string[],
		/** The projects the new one may import from once it is made. */
		private readonly sources: readonly ImportSourceOption[],
		onSubmit: SubmitHandler<CreateProjectRequest>,
	) {
		super(app, t, t('modal.project.title'), onSubmit);
		this.modalEl.addClass('snowflake-method-project-modal');
		this.locale = defaultLocale;
		this.name = this.uniqueName();
	}

	onClose(): void {
		this.seriesField?.destroy();
		this.seriesField = null;
		this.startFromField?.destroy();
		this.startFromField = null;
		super.onClose();
	}

	/**
	 * Rebuilt with the form, because changing the language redraws it — and the
	 * old field is left holding a line that is no longer in the document.
	 */
	private uniqueName(): UniqueNameField {
		return new UniqueNameField(this.takenNames, null, () =>
			this.t('modal.project.nameTaken'),
		);
	}

	protected buildForm(): void {
		this.contentEl.addClass('snowflake-method-project-form');
		this.name = this.uniqueName();
		let inputEl: HTMLInputElement | null = null;
		const name = new Setting(this.contentEl)
			.setName(this.t('modal.project.name'))
			.addText((text) => {
				inputEl = text.inputEl;
				text
					.setPlaceholder(this.t('modal.project.namePlaceholder'))
					.setValue(this.title)
					.onChange((value) => {
						this.title = value;
						this.name.show(value);
					});
			});
		this.name.attach(name.settingEl, inputEl, this.title);

		new Setting(this.contentEl)
			.setName(this.t('modal.project.language'))
			.addDropdown((dropdown) => {
				for (const language of PROJECT_LANGUAGES) {
					dropdown.addOption(language, LOCALE_NAMES[language]);
				}
				dropdown
					.setValue(this.locale)
					.onChange((value) => {
						if (!isProjectLanguage(value)) return;
						this.locale = value;
						this.t = (key, vars) => translate(this.locale, key, vars);
						this.setTitle(this.t('modal.project.title'));
						this.renderForm();
					});
			});

		this.seriesField?.destroy();
		this.seriesField = buildSeriesRows(
			this.app,
			this.t,
			this.contentEl,
			this.series,
			this.seriesNames,
			{},
		);
		this.buildStartFromRow();
	}

	/**
	 * Where the new project takes its design from: nothing, or one of the
	 * other projects, the books of the series typed above offered first. The
	 * list is read when it opens, so a series typed after the form was drawn
	 * still puts its books at the head.
	 */
	private buildStartFromRow(): void {
		if (this.sources.length === 0) return;
		const t = this.t;
		const setting = new Setting(this.contentEl)
			.setName(t('modal.project.startFrom'))
			.setDesc(t('modal.project.startFromDesc'));
		setting.settingEl.addClass(
			'snowflake-method-stacked-setting',
			'snowflake-method-start-from-setting',
		);
		this.startFromField?.destroy();
		this.startFromField = buildOptionField(this.app, setting.controlEl, {
			label: t('modal.project.startFrom'),
			placeholder: t('modal.project.startFromNone'),
			emptyPlaceholder: t('modal.project.startFromNone'),
			options: () => {
				const name = this.series.name.trim();
				return [
					{ value: '', label: t('modal.project.startFromNone') },
					...importSourceOptions(
						this.sources,
						name.length === 0 ? null : { name, book: null },
						{
							sameSeries: t('modal.import.section.sameSeries'),
							others: t('modal.import.section.others'),
							archived: t('modal.import.section.archived'),
						},
					),
				];
			},
			value: () => this.startFrom,
			choose: (value) => {
				this.startFrom = value;
			},
		});
	}

	protected collectValue(): CreateProjectRequest | null {
		const title = this.title.trim();
		if (title.length === 0) {
			new Notice(this.t('modal.project.nameRequired'));
			return null;
		}
		const objection = this.name.objection(title);
		if (objection !== null) {
			new Notice(objection);
			return null;
		}
		const series = collectSeries(this.series, this.t);
		if (series === false) return null;

		return {
			title,
			locale: this.locale,
			series,
			startFrom: this.startFrom.length === 0 ? null : this.startFrom,
		};
	}
}

/** What the two series rows hold, as typed: the book stays a string until it is read. */
interface SeriesFields {
	name: string;
	book: string;
}

/**
 * The two rows that put a project in a series, drawn the same in the create
 * form and the series dialog: the series by name, offered from the names the
 * other projects use, and the book's number, which has nothing to say until
 * a series is named and so stays disabled until one is.
 */
function buildSeriesRows(
	app: App,
	t: Translate,
	container: HTMLElement,
	fields: SeriesFields,
	names: readonly string[],
	descriptions: { name?: string; book?: string },
): SeriesField {
	let bookInput: HTMLInputElement | null = null;
	const series = new Setting(container).setName(t('modal.project.series'));
	if (descriptions.name !== undefined) series.setDesc(descriptions.name);
	const field = buildSeriesField(app, series.controlEl, {
		label: t('modal.project.series'),
		placeholder: t('modal.project.seriesPlaceholder'),
		names,
		value: fields.name,
		onChange: (name) => {
			fields.name = name;
			if (bookInput !== null) bookInput.disabled = name.trim().length === 0;
		},
	});
	const book = new Setting(container).setName(t('modal.project.book'));
	if (descriptions.book !== undefined) book.setDesc(descriptions.book);
	book.addText((text) => {
		bookInput = text.inputEl;
		text.inputEl.type = 'number';
		text.inputEl.min = '1';
		text.inputEl.step = '1';
		text.inputEl.disabled = fields.name.trim().length === 0;
		text.setValue(fields.book).onChange((value) => {
			fields.book = value;
		});
	});
	return field;
}

/**
 * What the rows add up to: null for a project in no series, the series with
 * or without a number, or false, said in a notice, when the number is not a
 * whole number above zero.
 */
function collectSeries(
	fields: SeriesFields,
	t: Translate,
): ProjectSeries | null | false {
	const name = fields.name.trim();
	if (name.length === 0) return null;
	if (fields.book.trim().length === 0) return { name, book: null };
	const book = positiveInteger(fields.book);
	if (book === null) {
		new Notice(t('modal.project.bookInvalid'));
		return false;
	}
	return { name, book };
}

/**
 * What the naming form opens with: the plain name offered while numbering is
 * off, or, with numbering on, the numbered head offered -- empty when the
 * rule has nothing to offer -- and how many later notes the number would
 * move along.
 */
export interface SegmentTitlePrompt {
	preset: string;
	numbering: { head: string | null; followers: number } | null;
	/**
	 * What a split asks about the new note's first heading: the level-one
	 * heading the text going to it opens with, where it has one, and whether
	 * the switch starts on. Left out for a note made empty, which is given
	 * its name as its heading without being asked.
	 */
	heading?: { opening: string | null; on: boolean };
}

/** What the author settled on: the whole name, whether later notes move, and whether the name is the first heading. */
export interface SegmentTitleChoice {
	title: string;
	renumber: boolean;
	heading: boolean;
}

/**
 * The one question a new manuscript segment has to answer. Deliberately not the
 * duplicate-name form the character and scene modals use: nothing links to a
 * segment by name, so two chapters may share one, and a manuscript is no place
 * to be refused a title.
 *
 * With numbering on the question has two parts, named: the number, offered
 * already filled in and open to change, and the name, which is what the
 * author came to type. They join with one space. A row under them, shown
 * only for a split, asks whether the name is the new note's first heading:
 * set above the text going to it, or written over the heading that text
 * opens with. A last row, shown only when later notes carry numbers, asks
 * whether those move up by one.
 */
class SegmentTitleModal extends SnowflakeFormModal<SegmentTitleChoice> {
	private head: string;
	private title: string;
	private renumber = true;
	private heading: boolean;

	constructor(
		app: App,
		t: Translate,
		private readonly prompt: SegmentTitlePrompt,
		onSubmit: SubmitHandler<SegmentTitleChoice>,
		private readonly settle: () => void,
	) {
		super(app, t, t('manuscript.newSegment'), onSubmit);
		this.head = prompt.numbering?.head ?? '';
		this.title = prompt.numbering === null ? prompt.preset : '';
		this.heading = prompt.heading?.on ?? false;
		this.modalEl.addClass('snowflake-method-project-modal');
		this.modalEl.addClass('snowflake-method-compact-form-modal');
	}

	protected buildForm(): void {
		// The same form the project dialogs use, so naming a chapter looks like
		// naming anything else rather than like a dialog of its own.
		this.contentEl.addClass('snowflake-method-project-form');
		const numbering = this.prompt.numbering;
		if (numbering !== null) {
			new Setting(this.contentEl)
				.setName(this.t('manuscript.segmentNumber'))
				.addText((text) => {
					text.setValue(this.head).onChange((value) => {
						this.head = value;
					});
				});
		}
		new Setting(this.contentEl)
			.setName(this.t('manuscript.segmentTitle'))
			.addText((text) => {
				if (numbering === null) {
					text.setPlaceholder(this.t('manuscript.segmentTitlePlaceholder'));
				}
				text.setValue(this.title).onChange((value) => {
					this.title = value;
				});
				// The field the author came to type in, so it takes the caret
				// without them reaching for it. Timed by the window the form is
				// in, which is not the app's when it opened in a popout.
				this.contentEl.win.setTimeout(() => {
					text.inputEl.focus();
					text.inputEl.select();
				}, 0);
			});
		// About this note's own text, so it stands with the name, ahead of
		// the row about the notes after it.
		const heading = this.prompt.heading;
		if (heading !== undefined) {
			toggleRow(
				this.contentEl,
				heading.opening === null
					? this.t('manuscript.splitAddHeading')
					: this.t('manuscript.splitReplaceHeading', { heading: heading.opening }),
				this.heading,
				(value) => {
					this.heading = value;
				},
			);
		}
		if (numbering !== null && numbering.followers > 0) {
			toggleRow(
				this.contentEl,
				this.t('manuscript.renumberFollowers', { count: numbering.followers }),
				this.renumber,
				(value) => {
					this.renumber = value;
				},
			);
		}
	}

	protected collectValue(): SegmentTitleChoice | null {
		const title = [this.head.trim(), this.title.trim()]
			.filter((part) => part.length > 0)
			.join(' ');
		if (title.length === 0) {
			new Notice(this.t('manuscript.segmentTitleRequired'));
			return null;
		}
		return {
			title,
			renumber: this.renumber && (this.prompt.numbering?.followers ?? 0) > 0,
			heading: this.heading && this.prompt.heading !== undefined,
		};
	}

	onClose(): void {
		super.onClose();
		this.settle();
	}
}

/**
 * Asks for a segment title, resolving to the path of the segment that was
 * created or to null when the author closed the form without creating one.
 */
export function promptForSegmentTitle(
	app: App,
	t: Translate,
	prompt: SegmentTitlePrompt,
	create: (choice: SegmentTitleChoice) => Promise<string>,
): Promise<string | null> {
	return new Promise((resolve) => {
		const outcome: { created: string | null } = { created: null };
		new SegmentTitleModal(
			app,
			t,
			prompt,
			async (choice) => {
				outcome.created = await create(choice);
			},
			() => resolve(outcome.created),
		).open();
	});
}

/**
 * What the rename form opens with: the note's name, and its first heading
 * where it has one, with whether that heading still says the name.
 */
export interface SegmentRenamePrompt {
	name: string;
	heading: string | null;
	matches: boolean;
}

/** What the author settled on: the new name, and whether the heading takes it too. */
export interface SegmentRenameChoice {
	title: string;
	heading: boolean;
}

/**
 * A new name for a manuscript note, in the naming form's own dress.
 *
 * One field, opened on the name the note has, whatever numbering is set to:
 * a rename moves no other note, so there is no number to offer and nothing
 * after it to move along. Under it, where the note has a first heading, the
 * switch that says whether the heading takes the new name too. It starts on
 * where the heading still says the old name, which is the heading the note
 * was made with, and off where the author wrote another, which is theirs
 * until they say otherwise.
 */
class SegmentRenameModal extends SnowflakeFormModal<SegmentRenameChoice> {
	private title: string;
	private heading: boolean;
	private nameEl: HTMLInputElement | null = null;

	constructor(
		app: App,
		t: Translate,
		private readonly prompt: SegmentRenamePrompt,
		onSubmit: SubmitHandler<SegmentRenameChoice>,
		private readonly settle: () => void,
	) {
		super(app, t, t('modal.renameSegment.title'), onSubmit, 'common.rename');
		this.title = prompt.name;
		this.heading = prompt.heading !== null && prompt.matches;
		this.modalEl.addClass('snowflake-method-project-modal');
		this.modalEl.addClass('snowflake-method-compact-form-modal');
	}

	protected buildForm(): void {
		this.contentEl.addClass('snowflake-method-project-form');
		new Setting(this.contentEl)
			.setName(this.t('manuscript.segmentTitle'))
			.addText((text) => {
				text.setValue(this.title).onChange((value) => {
					this.title = value;
				});
				this.nameEl = text.inputEl;
			});
		const heading = this.prompt.heading;
		if (heading === null) return;
		toggleRow(
			this.contentEl,
			this.prompt.matches
				? this.t('manuscript.renameHeading')
				: this.t('manuscript.replaceHeading', { heading }),
			this.heading,
			(value) => {
				this.heading = value;
			},
		);
	}

	protected collectValue(): SegmentRenameChoice | null {
		const title = this.title.trim();
		if (title.length === 0) {
			new Notice(this.t('manuscript.segmentTitleRequired'));
			return null;
		}
		return { title, heading: this.heading && this.prompt.heading !== null };
	}

	onOpen(): void {
		super.onOpen();
		// The name is what the author came to change: it takes the caret with
		// the whole of it selected, so typing replaces it. Asked for behind
		// the form's own opening, which leaves nothing focused a moment after
		// it has drawn, and then by the window the form is in.
		window.setTimeout(() => {
			this.contentEl.win.setTimeout(() => {
				this.nameEl?.focus();
				this.nameEl?.select();
			}, 0);
		}, 0);
	}

	onClose(): void {
		super.onClose();
		this.nameEl = null;
		this.settle();
	}
}

/**
 * Asks for a note's new name, resolving to whatever the rename answered
 * with, or to null when the author closed the form without renaming.
 */
export function promptForSegmentRename<T>(
	app: App,
	t: Translate,
	prompt: SegmentRenamePrompt,
	rename: (choice: SegmentRenameChoice) => Promise<T>,
): Promise<T | null> {
	return new Promise((resolve) => {
		const outcome: { done: T | null } = { done: null };
		new SegmentRenameModal(
			app,
			t,
			prompt,
			async (choice) => {
				outcome.done = await rename(choice);
			},
			() => resolve(outcome.done),
		).open();
	});
}

export class ManageProjectsModal extends SnowflakeModal {
	private t: Translate;
	private locale: ProjectLocale;
	private projects: readonly ManageProjectOption[];
	private initialFocusFrame: number | null = null;
	private projectRootField: ProjectRootField | null = null;
	private projectRootInput: HTMLInputElement | null = null;
	private suppressProjectRootBlurCommit = false;
	private projectRootChangeId = 0;
	private initialFocusWindow: Window | null = null;
	// Collapsed until asked for: archived projects are dormant, and the section
	// opens itself only when an archive action has just filled it.
	private archivedExpanded = false;
	// A series folds like the archive and stays as it was left while the
	// dialog stands: a rebuild (a rename, a new root) would otherwise open
	// every series again. The key names the list as well as the series, since
	// a series can stand in the archive and the list at once.
	private readonly collapsedSeries = new Set<string>();
	// Changing the language, the project root, or any project rebuilds the whole
	// modal, which would otherwise send both panes back to the top.
	private readonly renderState = new RenderStateKeeper([
		PROJECT_LIST_SELECTOR,
		ARCHIVED_LIST_SELECTOR,
		PROJECT_MANAGER_MAIN_SELECTOR,
	]);

	constructor(
		app: App,
		t: Translate,
		projects: readonly ManageProjectOption[],
		private readonly version: string,
		locale: ProjectLocale,
		private projectRoot: string,
		// Both lists answer to the root: the archive is a folder beside the
		// projects, so a new root brings its own archived projects too.
		private readonly onProjectRootChange: (
			root: string,
		) => Promise<ManageProjectLists>,
		private readonly onOpenProject: (path: string) => Promise<void>,
		private readonly onCreateProject: (locale: ProjectLocale) => void,
		private readonly onRenameProject: (
			project: ManageProjectOption,
			title: string,
		) => Promise<readonly ManageProjectOption[]>,
		private readonly onOpenProjectMetadata: (path: string) => Promise<void>,
		private readonly onTrashProject: (
			project: ManageProjectOption,
		) => Promise<readonly ManageProjectOption[] | null>,
		private archived: readonly ManageProjectOption[],
		private readonly onArchiveProject: (
			project: ManageProjectOption,
		) => Promise<ManageProjectLists>,
		private readonly onRestoreProject: (
			project: ManageProjectOption,
		) => Promise<ManageProjectLists>,
		private readonly onTrashArchivedProject: (
			project: ManageProjectOption,
		) => Promise<ManageProjectLists | null>,
		// Both lists again: a series is a label, so the change moves no
		// project, but the active list regroups around it.
		private readonly onSetSeries: (
			project: ManageProjectOption,
			series: ProjectSeries | null,
		) => Promise<ManageProjectLists>,
		// The import dialog is the host's to open, and the manager steps
		// aside for it: two dialogs standing for one project would fight.
		private readonly onImportProject: (project: ManageProjectOption) => void,
	) {
		super(app);
		this.modalEl.addClass(DIALOG_CLASS);
		this.t = t;
		this.locale = locale;
		this.projects = projects;
		this.setTitle(t('modal.projectManager.title'));
		this.modalEl.addClass('snowflake-method-project-manager-modal');
	}

	onOpen(): void {
		this.renderManager();
		this.modalEl.tabIndex = -1;
		const modalWindow = this.modalEl.win;
		this.initialFocusWindow = modalWindow;
		this.initialFocusFrame = modalWindow.requestAnimationFrame(() => {
			this.initialFocusFrame = modalWindow.requestAnimationFrame(() => {
				this.initialFocusFrame = null;
				this.initialFocusWindow = null;
				if (!this.modalEl.isConnected) return;
				this.modalEl.focus({ preventScroll: true });
			});
		});
	}

	onClose(): void {
		if (this.initialFocusFrame !== null && this.initialFocusWindow !== null) {
			this.initialFocusWindow.cancelAnimationFrame(this.initialFocusFrame);
			this.initialFocusFrame = null;
		}
		this.initialFocusWindow = null;
		this.projectRootField?.destroy();
		this.projectRootField = null;
		this.projectRootInput = null;
		this.suppressProjectRootBlurCommit = false;
		this.contentEl.empty();
	}

	/**
	 * `resetProjectListScroll` is for a change that loads a different set of
	 * projects, where the position the reader had scrolled to no longer means
	 * anything. The settings pane beside it still keeps its place, because that is
	 * where the change was just made.
	 */
	private renderManager({ resetProjectListScroll = false } = {}): void {
		this.renderState.capture(this.contentEl);
		if (resetProjectListScroll) {
			this.renderState.resetScroll(PROJECT_LIST_SELECTOR);
		}
		this.projectRootField?.destroy();
		this.projectRootField = null;
		this.projectRootInput = null;
		this.suppressProjectRootBlurCommit = false;
		this.contentEl.empty();
		const layout = this.contentEl.createDiv({
			cls: 'snowflake-method-project-manager-layout',
		});
		const sidebar = layout.createEl('aside', {
			cls: 'snowflake-method-project-manager-sidebar',
		});
		const projectList = sidebar.createDiv({
			cls: 'snowflake-method-project-manager-list',
		});
		const renderActiveRow = (
			list: HTMLElement,
			project: ManageProjectOption,
		): void => {
			const hasHealthIssues =
				project.hasStructureIssues || project.hasMarkerIssues;
			this.renderProjectRow(list, project, {
				modifier: hasHealthIssues ? ' has-health-issues' : '',
				warn: hasHealthIssues,
				open: (item) => {
					void this.openProject(project.path, item);
				},
				menu: (trigger) => {
					this.showProjectMenu(project, trigger);
				},
			});
		};
		this.renderGroupedRows(projectList, 'active', this.projects, renderActiveRow);

		if (this.archived.length > 0) {
			const archivedSection = sidebar.createDiv({
				cls: 'snowflake-method-project-manager-archived',
			});
			const toggle = archivedSection.createEl('button', {
				cls: 'snowflake-method-project-manager-archived-toggle',
				attr: {
					type: 'button',
					'aria-expanded': this.archivedExpanded ? 'true' : 'false',
				},
			});
			toggle.createSpan({
				cls: 'snowflake-method-disclosure-icon',
				attr: { 'aria-hidden': 'true' },
			});
			toggle.createSpan({
				text: this.t('modal.projectManager.archivedProjects'),
			});
			paintCount(
				toggle
					.createSpan({
						cls: 'snowflake-method-project-manager-archived-count',
					})
					.createSpan({ cls: 'snowflake-method-step-indicator' }),
				this.archived.length,
			);
			const archivedList = archivedSection.createDiv({
				cls: `snowflake-method-project-manager-archived-list${
					this.archivedExpanded ? '' : ' is-collapsed'
				}`,
			});
			toggle.addEventListener('click', () => {
				this.archivedExpanded = !this.archivedExpanded;
				toggle.setAttribute(
					'aria-expanded',
					this.archivedExpanded ? 'true' : 'false',
				);
				archivedList.toggleClass('is-collapsed', !this.archivedExpanded);
			});
			// The archive groups by series as the list does: it is where an
			// archived book shows which series it belongs to.
			this.renderGroupedRows(archivedList, 'archived', this.archived, (container, project) => {
				// No open: an archived project opens nowhere until it is
				// restored, so the row stays a plain block rather than a
				// control that looks pressable and refuses.
				this.renderProjectRow(container, project, {
					modifier: ' is-archived',
					warn: false,
					open: null,
					menu: (trigger) => {
						this.showArchivedProjectMenu(project, trigger);
					},
				});
			});
		}

		const main = layout.createEl('main', {
			cls: 'snowflake-method-project-manager-main',
		});
		const hero = main.createDiv({
			cls: 'snowflake-method-project-manager-hero',
		});
		const heroIcon = hero.createDiv({
			cls: 'snowflake-method-project-manager-icon',
			attr: { 'aria-hidden': 'true' },
		});
		renderSnowflakeEvolution(heroIcon);
		hero.createEl('h2', { text: this.t('plugin.name') });
		hero.createEl('p', {
			text: this.t('modal.projectManager.version', {
				version: this.version,
			}),
		});

		const actions = main.createDiv({
			cls: 'snowflake-method-project-manager-actions',
		});
		this.addLanguageSelector(actions);
		this.addProjectRootSelector(actions);
		this.addManagerAction(
			actions,
			this.t('modal.projectManager.createTitle'),
			this.t('modal.projectManager.createDesc'),
			this.t('common.create'),
			'circle-plus',
			true,
			async (button) => {
				button.disabled = true;
				const rootCommitted = await this.commitProjectRootInput();
				if (!rootCommitted) {
					button.disabled = false;
					return;
				}
				this.close();
				this.onCreateProject(this.locale);
			},
		);
		// Both panes are laid out by the same grid, so neither scroller settles to
		// its final height until the whole layout is built.
		this.renderState.restore(this.contentEl);
	}

	private addProjectRootSelector(container: HTMLElement): void {
		const row = container.createDiv({
			cls: 'snowflake-method-project-manager-action snowflake-method-project-manager-root',
		});
		const icon = row.createDiv({
			cls: 'snowflake-method-project-manager-action-icon snowflake-method-project-manager-root-icon',
			attr: { 'aria-hidden': 'true' },
		});
		setIcon(icon, 'folder-tree');
		const body = row.createDiv({
			cls: 'snowflake-method-project-manager-action-body snowflake-method-project-manager-root-body',
		});
		const copy = body.createDiv({
			cls: 'snowflake-method-project-manager-action-copy snowflake-method-project-manager-root-copy',
		});
		copy.createEl('h3', {
			text: this.t('modal.projectManager.projectRoot'),
		});
		copy.createEl('p', {
			text: this.t('modal.projectManager.projectRootDesc'),
		});
		const field = buildProjectRootField(this.app, body, {
			label: this.t('modal.projectManager.projectRoot'),
			placeholder: this.t('modal.projectManager.projectRootPlaceholder'),
			currentRoot: this.projectRoot,
			onChooseRoot: (root) => {
				void this.changeProjectRoot(root, field.inputEl);
			},
		});
		this.projectRootField = field;
		const input = field.inputEl;
		const selector = field.selectorEl;
		this.projectRootInput = input;
		const commit = (): void => {
			void this.changeProjectRoot(input.value, input);
		};
		input.addEventListener('blur', (event) => {
			const nextTarget = event.relatedTarget;
			if (
				this.suppressProjectRootBlurCommit ||
				(isCrossWindowHTMLElement(nextTarget) &&
					(nextTarget.closest(
						'.snowflake-method-project-manager-create',
					) !== null ||
						nextTarget.closest(
							'.snowflake-method-root-field-selector',
						) !== null))
			) {
				return;
			}
			commit();
		});
		input.addEventListener('keydown', (event) => {
			if (event.isComposing || event.key !== 'Enter') return;
			event.preventDefault();
			commit();
		});
		selector.addEventListener('pointerdown', () => {
			this.suppressProjectRootBlurCommit = true;
		});
		selector.addEventListener('pointerup', () => {
			this.suppressProjectRootBlurCommit = false;
		});
		selector.addEventListener('pointercancel', () => {
			this.suppressProjectRootBlurCommit = false;
		});
	}

	private async changeProjectRoot(
		value: string,
		input: HTMLInputElement,
	): Promise<boolean> {
		if (!isValidProjectRoot(value)) {
			new Notice(this.t('modal.projectManager.projectRootInvalid'));
			input.value = displayProjectRoot(this.projectRoot);
			return false;
		}
		const root = normalizeProjectRoot(value);
		const conflictPath = this.findProjectRootFileConflict(root);
		if (conflictPath !== null) {
			new Notice(
				this.t('modal.projectManager.projectRootConflict', {
					path: conflictPath,
				}),
			);
			input.value = displayProjectRoot(this.projectRoot);
			return false;
		}
		if (root === this.projectRoot) {
			input.value = displayProjectRoot(root);
			return true;
		}

		const changeId = ++this.projectRootChangeId;
		input.disabled = true;
		try {
			const lists = await this.onProjectRootChange(root);
			if (changeId !== this.projectRootChangeId) return false;
			this.projectRoot = root;
			this.projects = lists.projects;
			this.archived = lists.archived;
			this.renderManager({ resetProjectListScroll: true });
			return true;
		} catch (error) {
			if (changeId !== this.projectRootChangeId) return false;
			new Notice(
				error instanceof Error ? error.message : this.t('errors.unknown'),
			);
			input.disabled = false;
			input.value = displayProjectRoot(this.projectRoot);
			return false;
		}
	}

	private async commitProjectRootInput(): Promise<boolean> {
		const input = this.projectRootInput;
		if (input === null) return true;
		return this.changeProjectRoot(input.value, input);
	}

	private findProjectRootFileConflict(root: string): string | null {
		let current = '';
		for (const segment of root.split('/').filter(Boolean)) {
			current = current.length > 0 ? `${current}/${segment}` : segment;
			const existing = this.app.vault.getAbstractFileByPath(current);
			if (existing !== null && !(existing instanceof TFolder)) return current;
		}
		return null;
	}

	private showProjectMenu(
		project: ManageProjectOption,
		trigger: HTMLButtonElement,
	): void {
		const menu = new Menu().setUseNativeMenu(false);
		menu.setParentElement(trigger.parentElement ?? this.contentEl);
		menu.addItem((item) =>
			item
				.setTitle(this.t('modal.projectManager.rename'))
				.setIcon('pencil')
				.setDisabled(project.readOnly)
				.onClick(() => this.openRenameProject(project)),
		);
		menu.addItem((item) =>
			item
				.setTitle(this.t('actions.setSeries'))
				.setIcon('book-copy')
				.setDisabled(project.readOnly)
				.onClick(() => this.openSetSeries(project)),
		);
		menu.addItem((item) =>
			item
				.setTitle(this.t('actions.importFromProject'))
				.setIcon('import')
				.setDisabled(project.readOnly)
				.onClick(() => {
					this.close();
					this.onImportProject(project);
				}),
		);
		menu.addSeparator();
		menu.addItem((item) =>
			item
				.setTitle(this.t('modal.projectManager.openMetadata'))
				.setIcon('file-text')
				.onClick(() => {
					void this.openProjectMetadata(project.path);
				}),
		);
		menu.addSeparator();
		menu.addItem((item) =>
			item
				.setTitle(this.t('modal.projectManager.archive'))
				.setIcon('archive')
				.setDisabled(project.readOnly)
				.onClick(() => {
					this.confirmArchiveProject(project);
				}),
		);
		menu.addItem((item) =>
			item
				.setTitle(this.t('modal.projectManager.trash'))
				.setIcon('trash-2')
				.setWarning(true)
				.onClick(() => {
					void this.trashProject(project);
				}),
		);
		const rect = trigger.getBoundingClientRect();
		menu.showAtPosition({ x: rect.right, y: rect.bottom });
	}

	private showArchivedProjectMenu(
		project: ManageProjectOption,
		trigger: HTMLButtonElement,
	): void {
		const menu = new Menu().setUseNativeMenu(false);
		menu.setParentElement(trigger.parentElement ?? this.contentEl);
		menu.addItem((item) =>
			item
				.setTitle(this.t('modal.projectManager.restore'))
				.setIcon('archive-restore')
				.setDisabled(project.readOnly)
				.onClick(() => {
					void this.restoreProject(project);
				}),
		);
		menu.addSeparator();
		menu.addItem((item) =>
			item
				.setTitle(this.t('modal.projectManager.openMetadata'))
				.setIcon('file-text')
				.onClick(() => {
					void this.openProjectMetadata(project.path);
				}),
		);
		menu.addSeparator();
		menu.addItem((item) =>
			item
				.setTitle(this.t('modal.projectManager.trash'))
				.setIcon('trash-2')
				.setWarning(true)
				.onClick(() => {
					void this.trashArchivedProject(project);
				}),
		);
		const rect = trigger.getBoundingClientRect();
		menu.showAtPosition({ x: rect.right, y: rect.bottom });
	}

	private openSetSeries(project: ManageProjectOption): void {
		new SetSeriesModal(
			this.app,
			this.t,
			project.series,
			// Every series in the root, archived books included: a book may
			// rejoin a series whose other books are put away.
			seriesNames([...this.projects, ...this.archived]),
			async ({ series }) => {
				this.applyLists(await this.onSetSeries(project, series));
			},
		).open();
	}

	private openRenameProject(project: ManageProjectOption): void {
		new RenameProjectModal(
			this.app,
			this.t,
			project.title,
			this.projects
				.filter((candidate) => candidate.projectId !== project.projectId)
				.map((candidate) => candidate.title),
			async (title) => {
				this.projects = await this.onRenameProject(project, title);
				this.renderManager();
			},
		).open();
	}

	private async openProjectMetadata(path: string): Promise<void> {
		try {
			await this.onOpenProjectMetadata(path);
			this.close();
		} catch (error) {
			new Notice(
				error instanceof Error ? error.message : this.t('errors.unknown'),
			);
		}
	}

	private async trashProject(project: ManageProjectOption): Promise<void> {
		try {
			const projects = await this.onTrashProject(project);
			if (projects === null) return;
			this.projects = projects.filter(
				(candidate) => candidate.projectId !== project.projectId,
			);
			this.renderManager();
		} catch (error) {
			new Notice(
				error instanceof Error ? error.message : this.t('errors.unknown'),
			);
		}
	}

	private confirmArchiveProject(project: ManageProjectOption): void {
		new ConfirmArchiveProjectModal(
			this.app,
			this.t,
			project.title,
			(confirmed) => {
				if (confirmed) void this.archiveProject(project);
			},
		).open();
	}

	private async archiveProject(project: ManageProjectOption): Promise<void> {
		try {
			const lists = await this.onArchiveProject(project);
			// The project the author just filed away should be visible where it
			// landed, not hidden behind a fold they then have to find.
			this.archivedExpanded = true;
			this.applyLists(lists);
		} catch (error) {
			new Notice(
				error instanceof Error ? error.message : this.t('errors.unknown'),
			);
		}
	}

	private async restoreProject(project: ManageProjectOption): Promise<void> {
		try {
			this.applyLists(await this.onRestoreProject(project));
		} catch (error) {
			new Notice(
				error instanceof Error ? error.message : this.t('errors.unknown'),
			);
		}
	}

	private async trashArchivedProject(
		project: ManageProjectOption,
	): Promise<void> {
		try {
			const lists = await this.onTrashArchivedProject(project);
			if (lists === null) return;
			this.applyLists(lists);
		} catch (error) {
			new Notice(
				error instanceof Error ? error.message : this.t('errors.unknown'),
			);
		}
	}

	/**
	 * One row of the sidebar, in either list: the project's name over its
	 * folder, and the menu that stands at the end. A row that can be opened
	 * makes the name a button; one that cannot leaves it a plain block.
	 */
	/**
	 * The rows of either list. The books of a series stand together under
	 * its name, and the projects in none get a heading of their own only once
	 * there is a series to tell them from: a list of lone projects stays a
	 * list.
	 */
	private renderGroupedRows(
		list: HTMLElement,
		scope: 'active' | 'archived',
		projects: readonly ManageProjectOption[],
		renderRow: (container: HTMLElement, project: ManageProjectOption) => void,
	): void {
		const grouping = groupBySeries(projects);
		if (grouping.series.length === 0) {
			for (const project of grouping.loose) renderRow(list, project);
			return;
		}
		for (const group of grouping.series) {
			const books = this.renderSeriesSection(list, {
				key: `${scope}:${group.name}`,
				name: group.name,
				count: group.books.length,
				loose: false,
			});
			for (const project of group.books) renderRow(books, project);
		}
		if (grouping.loose.length > 0) {
			const books = this.renderSeriesSection(list, {
				key: `${scope}:`,
				name: this.t('modal.projectManager.noSeries'),
				count: grouping.loose.length,
				loose: true,
			});
			for (const project of grouping.loose) renderRow(books, project);
		}
	}

	/**
	 * One series of either list: a fold like the archive's, carrying the name
	 * and the count, and the books below it. Hands back where the books go.
	 */
	private renderSeriesSection(
		list: HTMLElement,
		group: { key: string; name: string; count: number; loose: boolean },
	): HTMLElement {
		const expanded = !this.collapsedSeries.has(group.key);
		const section = list.createDiv({
			cls: `snowflake-method-project-manager-series${group.loose ? ' is-loose' : ''}`,
			attr: { role: 'group', 'aria-label': group.name },
		});
		const toggle = section.createEl('button', {
			cls: 'snowflake-method-project-manager-series-toggle',
			attr: { type: 'button', 'aria-expanded': expanded ? 'true' : 'false' },
		});
		toggle.createSpan({
			cls: 'snowflake-method-disclosure-icon',
			attr: { 'aria-hidden': 'true' },
		});
		toggle.createSpan({
			cls: 'snowflake-method-project-manager-series-name',
			text: group.name,
		});
		paintCount(
			toggle
				.createSpan({ cls: 'snowflake-method-project-manager-series-count' })
				.createSpan({ cls: 'snowflake-method-step-indicator' }),
			group.count,
		);
		const books = section.createDiv({
			cls: `snowflake-method-project-manager-series-list${expanded ? '' : ' is-collapsed'}`,
		});
		toggle.addEventListener('click', () => {
			const open = this.collapsedSeries.has(group.key);
			if (open) this.collapsedSeries.delete(group.key);
			else this.collapsedSeries.add(group.key);
			toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
			books.toggleClass('is-collapsed', !open);
		});
		return books;
	}

	private renderProjectRow(
		list: HTMLElement,
		project: ManageProjectOption,
		row: {
			modifier: string;
			warn: boolean;
			open: ((item: HTMLButtonElement) => void) | null;
			menu: (trigger: HTMLButtonElement) => void;
		},
	): void {
		const projectRow = list.createDiv({
			cls: `snowflake-method-project-manager-project-row${row.modifier}`,
		});
		const cls = 'snowflake-method-project-manager-project';
		const item =
			row.open === null
				? projectRow.createDiv({ cls })
				: projectRow.createEl('button', {
						cls,
						attr: { type: 'button' },
					});
		// The whole title and folder on hover, where the row cuts them short,
		// in the app's own tooltip, so the tooltip setting can put it away like
		// any other. The tooltip is the row's name to a screen reader as well,
		// so it says all the row shows: two projects can share a title.
		setTooltip(item, `${project.title}\n${project.rootPath}`);
		const title = item.createSpan({
			cls: 'snowflake-method-project-manager-project-title',
		});
		// A numbered book wears its number before its name, so the order the
		// series lists it in can be read off the row.
		if (project.series !== null && project.series.book !== null) {
			title.createSpan({
				cls: 'snowflake-method-project-manager-project-book',
				text: this.t('dashboard.seriesBook', { book: project.series.book }),
			});
		}
		title.createSpan({ text: project.title });
		item.createSpan({
			cls: 'snowflake-method-project-manager-project-path',
			text: project.rootPath,
		});
		const open = row.open;
		if (open !== null && item instanceof HTMLButtonElement) {
			item.addEventListener('click', () => {
				open(item);
			});
		}
		if (row.warn) {
			const warning = projectRow.createSpan({
				cls: 'snowflake-method-project-manager-project-warning',
				attr: { 'aria-label': this.t('projectHealth.needsAttention') },
			});
			setIcon(warning, 'triangle-alert');
		}
		const more = projectRow.createEl('button', {
			cls: 'clickable-icon snowflake-method-project-manager-project-more',
			attr: {
				type: 'button',
				'aria-haspopup': 'menu',
				'aria-label': this.t('modal.projectManager.projectOptions', {
					name: project.title,
				}),
			},
		});
		setIcon(more, 'ellipsis');
		more.addEventListener('click', () => {
			row.menu(more);
		});
	}

	private applyLists(lists: ManageProjectLists): void {
		this.projects = lists.projects;
		this.archived = lists.archived;
		this.renderManager();
	}

	private addLanguageSelector(container: HTMLElement): void {
		const row = container.createDiv({
			cls: 'snowflake-method-project-manager-action snowflake-method-project-manager-language',
		});
		const icon = row.createDiv({
			cls: 'snowflake-method-project-manager-action-icon snowflake-method-project-manager-language-icon',
			attr: { 'aria-hidden': 'true' },
		});
		setIcon(icon, 'languages');
		const body = row.createDiv({
			cls: 'snowflake-method-project-manager-action-body snowflake-method-project-manager-language-body',
		});
		const copy = body.createDiv({
			cls: 'snowflake-method-project-manager-action-copy',
		});
		copy.createEl('h3', {
			text: this.t('modal.projectManager.language'),
		});
		copy.createEl('p', {
			text: this.t('modal.projectManager.languageDesc'),
		});
		const control = body.createDiv({
			cls: 'snowflake-method-project-manager-language-control',
		});
		const select = control.createEl('select', {
			attr: {
				'aria-label': this.t('modal.projectManager.language'),
			},
		});
		const selector = control.createSpan({
			cls: 'snowflake-method-project-manager-language-selector',
			attr: { 'aria-hidden': 'true' },
		});
		setIcon(selector, 'chevrons-up-down');
		for (const language of PROJECT_LANGUAGES) {
			select.createEl('option', { text: LOCALE_NAMES[language], value: language });
		}
		select.value = this.locale;
		select.addEventListener('change', () => {
			const language = select.value;
			if (!isProjectLanguage(language)) return;
			this.changeLanguage(language);
		});
	}

	private changeLanguage(locale: ProjectLocale): void {
		if (locale === this.locale) return;
		this.locale = locale;
		this.t = (key, vars) => translate(locale, key, vars);
		this.setTitle(this.t('modal.projectManager.title'));
		this.renderManager();
	}

	private async openProject(
		path: string,
		button: HTMLButtonElement,
	): Promise<void> {
		button.disabled = true;
		try {
			await this.onOpenProject(path);
			this.close();
		} catch (error) {
			new Notice(
				error instanceof Error ? error.message : this.t('errors.unknown'),
			);
			button.disabled = false;
		}
	}

	private addManagerAction(
		container: HTMLElement,
		title: string,
		description: string,
		buttonLabel: string,
		iconName: string,
		primary: boolean,
		onClick: (button: HTMLButtonElement) => void | Promise<void>,
	): void {
		const row = container.createDiv({
			cls: 'snowflake-method-project-manager-action snowflake-method-project-manager-create',
		});
		const icon = row.createDiv({
			cls: 'snowflake-method-project-manager-action-icon snowflake-method-project-manager-create-icon',
			attr: { 'aria-hidden': 'true' },
		});
		setIcon(icon, iconName);
		const body = row.createDiv({
			cls: 'snowflake-method-project-manager-action-body snowflake-method-project-manager-create-body',
		});
		const copy = body.createDiv({
			cls: 'snowflake-method-project-manager-action-copy',
		});
		copy.createEl('h3', { text: title });
		copy.createEl('p', { text: description });
		const button = body.createEl('button', {
			cls: primary ? 'mod-cta' : undefined,
			text: buttonLabel,
			attr: { type: 'button' },
		});
		button.addEventListener('pointerdown', () => {
			this.suppressProjectRootBlurCommit = true;
		});
		button.addEventListener('pointerup', () => {
			this.suppressProjectRootBlurCommit = false;
		});
		button.addEventListener('pointercancel', () => {
			this.suppressProjectRootBlurCommit = false;
		});
		button.addEventListener('click', () => {
			void onClick(button);
		});
	}
}

class RenameProjectModal extends SnowflakeFormModal<string> {
	private value: string;
	private readonly name: UniqueNameField;

	constructor(
		app: App,
		t: Translate,
		initialValue: string,
		/** The names the other projects under the same root already answer to. */
		takenNames: readonly string[],
		onSubmit: SubmitHandler<string>,
	) {
		super(app, t, t('modal.projectManager.renameTitle'), onSubmit, 'common.save');
		this.value = initialValue;
		this.name = new UniqueNameField(takenNames, initialValue, () =>
			this.t('modal.project.nameTaken'),
		);
		this.modalEl.addClass('snowflake-method-compact-form-modal');
	}

	protected buildForm(): void {
		// The same form the create dialog uses, so renaming a project looks like
		// naming one rather than like a different dialog that happens to ask for a
		// name; the stylesheet drops the language column it has no field for.
		this.contentEl.addClass('snowflake-method-project-form');
		let inputEl: HTMLInputElement | null = null;
		const name = new Setting(this.contentEl)
			.setName(this.t('modal.project.name'))
			.addText((text) => {
				inputEl = text.inputEl;
				text.setValue(this.value).onChange((value) => {
					this.value = value;
					this.name.show(value);
				});
			});
		this.name.attach(name.settingEl, inputEl, this.value);
	}

	protected collectValue(): string | null {
		const value = this.value.trim();
		if (value.length === 0) {
			new Notice(this.t('modal.project.nameRequired'));
			return null;
		}
		const objection = this.name.objection(value);
		if (objection !== null) {
			new Notice(objection);
			return null;
		}
		return value;
	}
}

/**
 * Puts a project in a series, or takes it out: the same two rows the create
 * form carries, on their own, with an emptied series meaning none.
 */
export class SetSeriesModal extends SnowflakeFormModal<SeriesChoice> {
	private readonly fields: SeriesFields;
	private seriesField: SeriesField | null = null;

	constructor(
		app: App,
		t: Translate,
		current: ProjectSeries | null,
		/** The series the projects under the root stand in. */
		private readonly names: readonly string[],
		onSubmit: SubmitHandler<SeriesChoice>,
	) {
		super(app, t, t('modal.series.title'), onSubmit, 'common.save');
		this.fields = {
			name: current?.name ?? '',
			book: current?.book == null ? '' : String(current.book),
		};
		this.modalEl.addClass(
			'snowflake-method-compact-form-modal',
			'snowflake-method-series-modal',
		);
	}

	onClose(): void {
		this.seriesField?.destroy();
		this.seriesField = null;
		super.onClose();
	}

	protected buildForm(): void {
		this.contentEl.addClass('snowflake-method-project-form');
		this.seriesField?.destroy();
		this.seriesField = buildSeriesRows(
			this.app,
			this.t,
			this.contentEl,
			this.fields,
			this.names,
			{
				name: this.t('modal.series.nameDesc'),
				book: this.t('modal.series.bookDesc'),
			},
		);
	}

	protected collectValue(): SeriesChoice | null {
		const series = collectSeries(this.fields, this.t);
		if (series === false) return null;
		return { series };
	}
}

export class CreateCharacterModal extends SnowflakeFormModal<CreateCharacterRequest> {
	private readonly value: CreateCharacterRequest;
	private readonly name: UniqueNameField;
	private aliasesField: ChipListField | null = null;
	private categoryField: CategoryPathField | null = null;
	private worldStatusEditor: RecordCardsEditor | null = null;
	private relationshipsEditor: RecordCardsEditor | null = null;
	private relationshipsRevealFrame: number | null = null;
	private customFieldsEditor: CustomFieldsEditor | null = null;
	private galleryField: GalleryField | null = null;
	private galleryState: GalleryFieldState;
	private readonly customFieldState: { rows: CustomField[]; touched: boolean };
	private readonly initialCustomFields: string;
	private readonly isCreateForm: boolean;

	constructor(
		app: App,
		t: Translate,
		/**
		 * The names the project's other characters already answer to. Editing one
		 * passes every name but its own, so saving a form without touching the name
		 * is never mistaken for claiming a name that is already taken.
		 */
		takenNames: readonly string[],
		onSubmit: SubmitHandler<CreateCharacterRequest>,
		initial?: CreateCharacterRequest,
		/**
		 * Starting name for a character being created, so one typed into a scene's
		 * point-of-view or cast field carries over instead of being typed twice.
		 */
		presetName?: string,
		/**
		 * The project context the universal rows and record editors draw on.
		 * Without it the form offers only the classic fields, which is what the
		 * quick create-from-a-scene flow wants.
		 */
		private readonly formContext?: MemberFormContext,
	) {
		super(
			app,
			t,
			initial === undefined
				? t('modal.character.title')
				: t('modal.character.editTitle'),
			onSubmit,
			initial === undefined ? 'common.create' : 'common.save',
		);
		this.modalEl.addClass('snowflake-method-character-modal');
		markFormProject(this, formContext);
		this.name = new UniqueNameField(takenNames, initial?.name ?? null, () =>
			this.t('modal.character.nameTaken'),
		);
		this.value = initial === undefined
			? {
					name: presetName ?? '',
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
				}
			: { ...initial };
		this.isCreateForm = initial === undefined;
		this.initialCustomFields = initial?.customFields ?? '';
		this.customFieldState = {
			rows: parseCustomFields(this.initialCustomFields).fields,
			touched: false,
		};
		this.galleryState = galleryFieldState(initial?.gallery ?? galleryDraftOf([], null));
	}

	protected buildForm(): void {
		this.contentEl.addClass('snowflake-method-character-form');
		this.buildTitleStatus();
		this.addText('name', 'modal.character.name', true);
		this.buildUniversalRows();
		this.addText('oneSentenceStoryline', 'modal.character.oneSentenceStoryline');
		this.addText('motivation', 'modal.character.motivation');
		this.addText('goal', 'modal.character.goal');
		this.addText('conflict', 'modal.character.conflict');
		this.addText('growth', 'modal.character.growth');
		this.addText('oneParagraphStoryline', 'modal.character.oneParagraphStoryline');
		this.buildGallery();
		this.buildRecordEditors();
	}

	/** The pictures the character keeps, standing before the record editors. */
	private buildGallery(): void {
		const context = this.formContext;
		if (context === undefined) return;
		this.galleryField = buildGalleryRow(this.app, this.t, this.contentEl, context, 'character', this.galleryState);
	}

	/** The status rides in the title row, the way a step's status does. */
	private buildTitleStatus(): void {
		if (this.formContext === undefined) return;
		addProgressStatusControl(
			this.titleControls(),
			this.t,
			this.value.progressStatus,
			(value) => {
				this.value.progressStatus = value;
			},
		);
	}

	private buildUniversalRows(): void {
		const context = this.formContext;
		if (context === undefined) return;
		const aliases = new Setting(this.contentEl).setName(this.t('form.aliases'));
		aliases.settingEl.addClass(
			'snowflake-method-character-setting',
			'snowflake-method-character-aliases-setting',
		);
		this.aliasesField = new ChipListField(
			{ t: this.t },
			this.value.aliases,
			this.t('form.aliases.placeholder'),
		);
		this.aliasesField.attach(aliases.controlEl);
		const categories = new Setting(this.contentEl)
			.setName(this.t('form.category'))
			.setDesc(this.t('form.definition.desc.category'));
		categories.settingEl.addClass(
			'snowflake-method-character-setting',
			'snowflake-method-character-category-setting',
		);
		this.categoryField = new CategoryPathField(
			{
				app: this.app,
				t: this.t,
				notice: context.notice,
				source: context.categories,
				describe: (path) =>
					promptForDefinitionPath(this.app, this.t, 'category', path),
			},
			this.value.categoryPaths,
		);
		this.categoryField.attach(categories.controlEl);
	}

	private buildRecordEditors(): void {
		const context = this.formContext;
		if (context === undefined) return;
		const editors = buildMemberRecordEditors({
			app: this.app,
			t: this.t,
			container: this.contentEl,
			context,
			customFieldState: this.customFieldState,
			seedFromTemplate: this.isCreateForm,
			recordContext: (labels, definitionId) =>
				this.recordContext(context, labels, definitionId),
			worldStatus: this.value.worldStatus,
			relationships: this.value.relationships,
		});
		this.customFieldsEditor = editors.customFields;
		this.worldStatusEditor = editors.worldStatus;
		this.relationshipsEditor = editors.relationships;
	}

	/**
	 * Opens on the relationships block, at one record's card, for the graph's
	 * line; a record of null, or one the form no longer holds, lands on the
	 * block itself. Two frames on, so the form's first layout and focus
	 * cleanup cannot scroll back to the title.
	 */
	revealRelationships(record: number | null): void {
		const modalWindow = this.modalEl.win;
		if (this.relationshipsRevealFrame !== null) {
			modalWindow.cancelAnimationFrame(this.relationshipsRevealFrame);
		}
		this.relationshipsRevealFrame = modalWindow.requestAnimationFrame(() => {
			this.relationshipsRevealFrame = modalWindow.requestAnimationFrame(() => {
				this.relationshipsRevealFrame = null;
				this.relationshipsEditor?.revealCard(record);
			});
		});
	}

	/** Pulls the live editors back into the value, for collect and re-render. */
	private syncEditors(): void {
		if (this.aliasesField !== null) this.value.aliases = this.aliasesField.get();
		if (this.categoryField !== null) {
			this.value.categoryPaths = this.categoryField.get();
		}
		if (this.worldStatusEditor !== null) {
			this.value.worldStatus = this.worldStatusEditor.records();
		}
		if (this.relationshipsEditor !== null) {
			this.value.relationships = this.relationshipsEditor.records();
		}
		if (this.galleryField !== null) {
			this.galleryState = this.galleryField.state();
			this.value.gallery = this.galleryField.value();
		}
	}

	onClose(): void {
		if (this.relationshipsRevealFrame !== null) {
			this.modalEl.win.cancelAnimationFrame(this.relationshipsRevealFrame);
			this.relationshipsRevealFrame = null;
		}
		this.galleryField?.destroy();
		this.galleryField = null;
		super.onClose();
	}

	protected collectValue(): CreateCharacterRequest | null {
		this.value.name = this.value.name.trim();
		if (this.value.name.length === 0) {
			new Notice(this.t('modal.character.nameRequired'));
			return null;
		}
		const objection = this.name.objection(this.value.name);
		if (objection !== null) {
			// Also as a notice: the line under the field has been showing all along,
			// but a long form scrolls it out of sight, and a submit that appears to
			// do nothing is worse than one that says why.
			new Notice(objection);
			return null;
		}
		this.syncEditors();
		const drained = collectMemberEditors(
			this.t,
			{
				customFields: this.customFieldsEditor,
				relationships: this.relationshipsEditor,
			},
			this.initialCustomFields,
			this.customFieldState.rows,
		);
		if (drained === null) return null;
		if (drained.customFields !== null) {
			this.value.customFields = drained.customFields;
		}
		return { ...this.value };
	}

	private addText(
		key: Exclude<
			keyof CreateCharacterRequest,
			| 'type'
			| 'expectedRevision'
			| 'aliases'
			| 'categoryPaths'
			| 'progressStatus'
			| 'age'
			| 'worldStatus'
			| 'relationships'
			| 'gallery'
		>,
		label: string,
		required = false,
	): void {
		const setting = new Setting(this.contentEl).setName(
			this.t(label) + (required ? ' *' : ''),
		);
		setting.settingEl.addClass(
			'snowflake-method-character-setting',
			`snowflake-method-character-${key}-setting`,
		);
		if (key === 'name') {
			let inputEl: HTMLInputElement | null = null;
			setting.addText((text) => {
				inputEl = text.inputEl;
				text.setValue(this.value[key]).onChange((value) => {
					this.value[key] = value;
					// On every keystroke, so a name already taken is answered while the
					// author is still typing it rather than after they submit.
					this.name.show(value);
				});
			});
			// A name carried in from a scene may be taken before a key is pressed, so
			// the line starts out saying whatever it would say for what is there.
			this.name.attach(setting.settingEl, inputEl, this.value[key]);
			return;
		}
		const placeholderKey =
			key === 'oneSentenceStoryline' ||
			key === 'oneParagraphStoryline' ||
			key === 'motivation' ||
			key === 'goal' ||
			key === 'conflict' ||
			key === 'growth'
				? `modal.character.${key}Placeholder`
				: null;
		setting.addTextArea((text) => {
			text
				.setValue(this.value[key])
				.onChange((value) => {
					this.value[key] = value;
				});
			if (placeholderKey !== null) {
				text.setPlaceholder(this.t(placeholderKey));
			}
		});
	}
}

/**
 * The character form opened from a field, which reports back what it created so
 * the field that asked for it can select it.
 */
class NewCharacterPrompt extends CreateCharacterModal {
	constructor(
		app: App,
		t: Translate,
		takenNames: readonly string[],
		presetName: string,
		onSubmit: SubmitHandler<CreateCharacterRequest>,
		private readonly settle: () => void,
		formContext?: MemberFormContext,
	) {
		super(app, t, takenNames, onSubmit, undefined, presetName, formContext);
	}

	// Closing is the one thing both ways out of the form have in common: a
	// successful create has already run the submit handler by the time it closes,
	// and a cancel closes having created nothing.
	onClose(): void {
		super.onClose();
		this.settle();
	}
}

/**
 * Opens the character form seeded with `presetName`, resolving to the character
 * that was created or to null when the author closed it without creating one.
 *
 * The context is the same one the form behind it was given: a character made
 * from a field is a character like any other, and is asked the same questions.
 */
export function promptForNewCharacter(
	app: App,
	t: Translate,
	takenNames: readonly string[],
	presetName: string,
	create: (request: CreateCharacterRequest) => Promise<CharacterOption>,
	formContext?: MemberFormContext,
): Promise<CharacterOption | null> {
	return new Promise((resolve) => {
		const outcome: { created: CharacterOption | null } = { created: null };
		new NewCharacterPrompt(
			app,
			t,
			takenNames,
			presetName,
			async (request) => {
				outcome.created = await create(request);
			},
			() => resolve(outcome.created),
			formContext,
		).open();
	});
}

/**
 * Asks what a new category means before it is written. A category becomes a
 * word the whole project is sorted by, so the moment to record what it stands
 * for is the moment it is invented -- and the description is optional because
 * some categories really do explain themselves.
 */
class NewDefinitionModal extends SnowflakeModal {
	private pathEl: HTMLInputElement | null = null;
	private descriptionEl: HTMLTextAreaElement | null = null;
	private decided = false;

	constructor(
		app: App,
		private readonly t: Translate,
		private readonly definitionId: DefinitionFileChoice,
		private readonly path: string,
		private readonly done: (created: NewDefinitionPath | null) => void,
	) {
		super(app);
		this.modalEl.addClass(DIALOG_CLASS);
		this.setTitle(t(`modal.definition.title.${definitionId}`));
		this.modalEl.addClass(
			'snowflake-method-form-modal',
			'snowflake-method-definition-modal',
		);
	}

	onOpen(): void {
		// Worn like every other form the plugin opens: the same rows, each label
		// above the field it names. It asks for less than they do, and that is
		// the only way it should differ. Which vocabulary is being added to is
		// what the wording changes: the dialog is the same for all three.
		this.contentEl.addClass('snowflake-method-definition-form');
		// The name arrives from whatever was typed into the field, which is
		// where a slash in the wrong place is easiest to make and hardest to
		// see. It stays an editable field so it can be put right here.
		const name = new Setting(this.contentEl)
			.setName(this.t(`modal.definition.name.${this.definitionId}`))
			.setDesc(this.t(`form.definition.desc.${this.definitionId}`))
			.addText((text) => {
				text.setValue(this.path);
				text.setPlaceholder(
					this.t(`form.definition.placeholder.${this.definitionId}`),
				);
				this.pathEl = text.inputEl;
			});
		name.settingEl.addClass('snowflake-method-definition-setting');
		// Read at submit rather than tracked on the way in: what the field holds
		// when Create is pressed is the answer, however it got there -- typed,
		// pasted, or composed through an input method.
		const description = new Setting(this.contentEl)
			.setName(this.t('modal.category.description'))
			.addTextArea((text) => {
				text.setPlaceholder(this.t('form.description.placeholder'));
				this.descriptionEl = text.inputEl;
			});
		description.settingEl.addClass(
			'snowflake-method-definition-setting',
			'snowflake-method-definition-description',
		);
		const actions = this.contentEl.createDiv({
			cls: 'snowflake-method-modal-actions',
		});
		const cancel = actions.createEl('button', { text: this.t('common.cancel') });
		cancel.addEventListener('click', () => this.close());
		const create = actions.createEl('button', {
			cls: 'mod-cta',
			text: this.t('common.create'),
		});
		const submit = (): void => {
			// An empty name is nothing to create, so the form stays open on it.
			if ((this.pathEl?.value ?? '').trim().length === 0) {
				this.pathEl?.focus();
				return;
			}
			this.decided = true;
			this.close();
		};
		create.addEventListener('click', submit);
		submitOnModEnter(this, submit);
	}

	onClose(): void {
		const path = this.pathEl?.value.trim() ?? '';
		const description = this.descriptionEl?.value.trim() ?? '';
		this.contentEl.empty();
		this.pathEl = null;
		this.descriptionEl = null;
		// Closing any other way is a refusal, and a refusal creates nothing.
		this.done(this.decided ? { path, description } : null);
	}
}

/** What the new-category dialog settled on: the path to add, and what it means. */
export interface NewDefinitionPath {
	path: string;
	description: string;
}

/**
 * Opens the new-entry dialog for one of the vocabularies, resolving to the
 * path to add and what it means, or to null when the author backed out.
 */
export function promptForDefinitionPath(
	app: App,
	t: Translate,
	definitionId: DefinitionFileChoice,
	path: string,
): Promise<NewDefinitionPath | null> {
	return new Promise((resolve) => {
		new NewDefinitionModal(app, t, definitionId, path, resolve).open();
	});
}

/** One kind of note a vocabulary can be added to, by the name it is shown by. */
export interface DefinitionKindChoice {
	kind: EntityKindId;
	label: string;
}

/**
 * Which kind of note a new entry belongs to, asked the way a record asks
 * what kind of note it is pointing at: one list, chosen before the thing
 * itself. Each kind keeps its own vocabulary, so this is the first thing an
 * entry needs to know about itself.
 */
class DefinitionKindModal extends SnowflakeSuggestModal<DefinitionKindChoice> {
	private answered: EntityKindId | null = null;

	constructor(
		app: App,
		t: Translate,
		private readonly kinds: readonly DefinitionKindChoice[],
		private readonly done: (kind: EntityKindId | null) => void,
	) {
		super(app);
		this.modalEl.addClass(DIALOG_CLASS);
		this.setPlaceholder(t('definition.pickKind'));
	}

	getSuggestions(query: string): DefinitionKindChoice[] {
		return optionsMatching(this.kinds, query);
	}

	renderSuggestion(choice: DefinitionKindChoice, el: HTMLElement): void {
		el.setText(choice.label);
	}

	onChooseSuggestion(choice: DefinitionKindChoice): void {
		this.answered = choice.kind;
	}

	/**
	 * The answer is read after this dialog is gone, not while it is closing:
	 * the framework closes first and reports the choice second, so reading at
	 * close time would always find nothing chosen — and a kind chosen would
	 * come back as nobody answering, which ends the asking there. Settles
	 * however the dialog closed, so a caller waiting on it is never left
	 * holding a promise nobody will settle.
	 */
	onClose(): void {
		super.onClose();
		void Promise.resolve().then(() => {
			this.done(this.answered);
		});
	}
}

/** Asks which kind of note an entry is for, or null when nobody answered. */
export function promptForDefinitionKind(
	app: App,
	t: Translate,
	kinds: readonly DefinitionKindChoice[],
): Promise<EntityKindId | null> {
	return new Promise((resolve) => {
		new DefinitionKindModal(app, t, kinds, resolve).open();
	});
}

/** What the edit dialog settled on: the node's name and what it means. */
export interface DefinitionEditResult {
	name: string;
	description: string;
}

/**
 * The same two rows the new-entry dialog asks with, prefilled: one node's
 * name and its description. Only the last segment is editable, which is what
 * the line under the field says — the ancestors have rows of their own, and
 * this dialog renames the one entry it was opened on.
 */
class EditDefinitionModal extends SnowflakeModal {
	private nameEl: HTMLInputElement | null = null;
	private descriptionEl: HTMLTextAreaElement | null = null;
	private decided = false;

	constructor(
		app: App,
		private readonly t: Translate,
		private readonly definitionId: DefinitionFileChoice,
		private readonly taxonomyPath: string,
		private readonly description: string,
		private readonly done: (settled: DefinitionEditResult | null) => void,
	) {
		super(app);
		this.modalEl.addClass(DIALOG_CLASS);
		this.setTitle(t(`modal.definition.edit.${definitionId}`));
		this.modalEl.addClass(
			'snowflake-method-form-modal',
			'snowflake-method-definition-modal',
		);
	}

	onOpen(): void {
		this.contentEl.addClass('snowflake-method-definition-form');
		const segments = this.taxonomyPath.split('/');
		const name = new Setting(this.contentEl)
			.setName(this.t(`modal.definition.name.${this.definitionId}`))
			.setDesc(this.t('modal.definition.edit.scope'))
			.addText((text) => {
				text.setValue(segments[segments.length - 1] ?? '');
				this.nameEl = text.inputEl;
			});
		name.settingEl.addClass('snowflake-method-definition-setting');
		const description = new Setting(this.contentEl)
			.setName(this.t('modal.category.description'))
			.addTextArea((text) => {
				text.setPlaceholder(this.t('form.description.placeholder'));
				text.setValue(this.description);
				this.descriptionEl = text.inputEl;
			});
		description.settingEl.addClass(
			'snowflake-method-definition-setting',
			'snowflake-method-definition-description',
		);
		const actions = this.contentEl.createDiv({
			cls: 'snowflake-method-modal-actions',
		});
		const cancel = actions.createEl('button', { text: this.t('common.cancel') });
		cancel.addEventListener('click', () => this.close());
		const save = actions.createEl('button', {
			cls: 'mod-cta',
			text: this.t('common.save'),
		});
		const submit = (): void => {
			// An empty name is nothing to rename to, so the form stays open on it.
			if ((this.nameEl?.value ?? '').trim().length === 0) {
				this.nameEl?.focus();
				return;
			}
			this.decided = true;
			this.close();
		};
		save.addEventListener('click', submit);
		submitOnModEnter(this, submit);
	}

	onClose(): void {
		const name = this.nameEl?.value.trim() ?? '';
		const description = this.descriptionEl?.value.trim() ?? '';
		this.contentEl.empty();
		this.nameEl = null;
		this.descriptionEl = null;
		// Closing any other way is a refusal, and a refusal changes nothing.
		this.done(this.decided ? { name, description } : null);
	}
}

/**
 * Opens the edit dialog for one definition node, resolving to the name and
 * description it settled on, or to null when the author backed out.
 */
export function promptForDefinitionEdit(
	app: App,
	t: Translate,
	definitionId: DefinitionFileChoice,
	taxonomyPath: string,
	description: string,
): Promise<DefinitionEditResult | null> {
	return new Promise((resolve) => {
		new EditDefinitionModal(
			app,
			t,
			definitionId,
			taxonomyPath,
			description,
			resolve,
		).open();
	});
}

/** What deleting one definition node costs, gathered over its subtree. */
export interface DefinitionDeletionCost {
	/** How many standing entries go, the node itself included. */
	nodes: number;
	/** Notes that lose the entry from their category lists. */
	listed: string[];
	/** Notes whose record lines will be left naming the felled path. */
	records: string[];
}

/**
 * Asks whether a definition node should go, saying what going costs: how
 * many entries the subtree takes with it, which notes lose a category
 * entry, and which record lines will be left naming a path that is gone —
 * those are sentences the author wrote, so they stay and the health check
 * reports them.
 */
/**
 * The shape every "are you sure?" here keeps: what the action costs, whatever
 * detail the dialog wants to spell out under it, and one pair of buttons.
 *
 * The answer travels out through onClose, so a dialog dismissed any way at all
 * -- button, Escape, or the title bar -- counts as declining, and no caller is
 * ever left waiting on a question the author walked away from.
 */
export abstract class ConfirmModal extends SnowflakeModal {
	private confirmed = false;
	private yesEl: HTMLButtonElement | null = null;
	private allowed = true;

	protected constructor(
		app: App,
		protected readonly t: Translate,
		private readonly confirm: {
			label: string;
			style: 'mod-cta' | 'mod-warning';
		},
		private readonly onResolve: (confirmed: boolean) => void,
	) {
		super(app);
		this.modalEl.addClass(DIALOG_CLASS);
	}

	/** What this dialog says, above the buttons the base draws for it. */
	protected abstract renderBody(body: HTMLElement): void;

	onOpen(): void {
		this.contentEl.empty();
		this.renderBody(this.contentEl);
		const actions = this.contentEl.createDiv({
			cls: 'snowflake-method-modal-actions',
		});
		const cancel = actions.createEl('button', {
			text: this.t('common.cancel'),
			attr: { type: 'button' },
		});
		cancel.addEventListener('click', () => this.close());
		const yes = actions.createEl('button', {
			cls: this.confirm.style,
			text: this.confirm.label,
			attr: { type: 'button' },
		});
		yes.addEventListener('click', () => this.proceed());
		yes.disabled = !this.allowed;
		this.yesEl = yes;
	}

	/** Says yes, as the proceed button does, and nothing while yes is not on offer. */
	protected proceed(): void {
		if (!this.allowed) return;
		this.confirmed = true;
		this.close();
	}

	/**
	 * Whether yes is on offer. A dialog whose question changes with a choice
	 * made inside it takes the button away while there is nothing to agree
	 * to, and puts it back when there is.
	 */
	protected allowProceed(allowed: boolean): void {
		this.allowed = allowed;
		if (this.yesEl !== null) this.yesEl.disabled = !allowed;
	}

	/**
	 * Mod+Enter says yes, as it submits the dialogs: a confirmation that
	 * stands in a dialog's way asks for this, so the chord that sent the
	 * dialog carries on through it. A confirmation of a deletion does not.
	 */
	protected proceedOnModEnter(): void {
		submitOnModEnter(this, () => this.proceed());
	}

	onClose(): void {
		this.contentEl.empty();
		this.yesEl = null;
		this.onResolve(this.confirmed);
	}
}

export class ConfirmDefinitionDeletionModal extends ConfirmModal {
	constructor(
		app: App,
		t: Translate,
		private readonly taxonomyPath: string,
		private readonly cost: DefinitionDeletionCost,
		onResolve: (confirmed: boolean) => void,
	) {
		super(app, t, { label: t('actions.delete'), style: 'mod-warning' }, onResolve);
		this.setTitle(t('modal.deleteDefinition.title', { name: taxonomyPath }));
		this.modalEl.addClass('snowflake-method-delete-member-modal');
	}

	protected renderBody(body: HTMLElement): void {
		body.createEl('p', {
			text: this.t(
				this.cost.nodes > 1
					? 'modal.deleteDefinition.subtree'
					: 'modal.deleteDefinition.description',
				{ name: this.taxonomyPath, count: this.cost.nodes - 1 },
			),
		});
		addNoteList(body, this.t('modal.deleteDefinition.listed'), this.cost.listed, false);
		addNoteList(body, this.t('modal.deleteDefinition.records'), this.cost.records, true);
	}
}

/**
 * A list to choose from, with an offer to create what was typed when the list
 * has nothing like it. Resolves to null when the author closes it.
 */
/**
 * Points a record at another note in two questions asked by one dialog: what
 * kind of note, then which one. Asking the kind first is what keeps the second
 * list short enough to read in a project with three thousand scenes in it, and
 * one dialog that moves on is steadier than a second one opened while the
 * first is still closing.
 */
class EntityReferenceModal extends SnowflakeSuggestModal<ReferenceChoice> {
	private group: EntityGroupId | null = null;
	private answered: PickedEntity | null = null;
	private pending: Promise<PickedEntity | null> | null = null;

	constructor(
		app: App,
		private readonly t: Translate,
		private readonly context: EntityReferenceSource,
		private readonly done: (picked: PickedEntity | null) => void,
	) {
		super(app);
		this.modalEl.addClass(DIALOG_CLASS);
		this.setPlaceholder(t('form.record.pickGroup'));
	}

	getSuggestions(query: string): ReferenceChoice[] {
		const group = this.group;
		if (group === null) {
			return optionsMatching(
				this.context
					.groups()
					.map((choice) => ({ value: choice.id, label: choice.label })),
				query,
			).map((option) => ({
				kind: 'group',
				group: option.value,
				label: option.label,
			}));
		}
		const options = this.context.entitiesIn(group);
		const matches = optionsMatching(options, query).map(
			(option): ReferenceChoice => ({ kind: 'entity', group, option }),
		);
		const typed = query.trim();
		if (
			this.context.createIn === undefined ||
			typed.length === 0 ||
			options.some((option) => option.label === typed)
		) {
			return matches;
		}
		return [...matches, { kind: 'create', group, name: typed }];
	}

	renderSuggestion(choice: ReferenceChoice, el: HTMLElement): void {
		if (choice.kind === 'group') el.setText(choice.label);
		else if (choice.kind === 'entity') el.setText(choice.option.label);
		else {
			// The same row a field offers, so creating from here and creating
			// from a field are one offer wearing one look.
			el.addClass('snowflake-method-option-picker-create');
			el.setText(this.t('form.record.createEntity', { name: choice.name }));
		}
	}

	/**
	 * Choosing the kind moves this dialog on rather than closing it, which is
	 * why the framework's own select is only called for an answer.
	 */
	selectSuggestion(
		choice: ReferenceChoice,
		event: MouseEvent | KeyboardEvent,
	): void {
		if (choice.kind !== 'group') {
			super.selectSuggestion(choice, event);
			return;
		}
		this.group = choice.group;
		this.setPlaceholder(
			this.t('form.record.pickEntity', { group: choice.label }),
		);
		this.inputEl.value = '';
		this.inputEl.dispatchEvent(new Event('input'));
		this.inputEl.focus();
	}

	onChooseSuggestion(choice: ReferenceChoice): void {
		if (choice.kind === 'entity') {
			this.answered = { group: choice.group, option: choice.option };
			return;
		}
		if (choice.kind === 'create') {
			const created = this.context.createIn?.(choice.group, choice.name);
			if (created === undefined) return;
			this.pending = created.then((option) =>
				option === null ? null : { group: choice.group, option },
			);
		}
	}

	/**
	 * The answer is read after this dialog is gone, not while it is closing:
	 * the framework closes first and reports the choice second, so reading at
	 * close time would always find nothing chosen.
	 */
	onClose(): void {
		super.onClose();
		void Promise.resolve().then(async () => {
			this.done(await (this.pending ?? Promise.resolve(this.answered)));
		});
	}
}

type ReferenceChoice =
	| { kind: 'group'; group: EntityGroupId; label: string }
	| { kind: 'entity'; group: EntityGroupId; option: PickerOption }
	| { kind: 'create'; group: EntityGroupId; name: string };

/**
 * What the reference dialog asks of whoever opens it: the kinds, each kind's
 * notes, and -- only where a form can make one -- a way to create the note
 * typed but not found. A form without `createIn` offers no create row.
 */
export type EntityReferenceSource = Pick<
	MemberFormContext,
	'groups' | 'entitiesIn'
> &
	Partial<Pick<MemberFormContext, 'createIn'>>;

export function promptForEntityReference(
	app: App,
	t: Translate,
	context: EntityReferenceSource,
): Promise<PickedEntity | null> {
	return new Promise((resolve) => {
		new EntityReferenceModal(app, t, context, resolve).open();
	});
}

/** The manuscript-only chooser under a scene's linked-note rows. */
class SceneManuscriptReferenceModal extends SnowflakeFuzzySuggestModal<PickerOption> {
	constructor(
		app: App,
		placeholder: string,
		private readonly notes: PickerOption[],
		private readonly pick: (option: PickerOption) => void,
	) {
		super(app);
		this.modalEl.addClass(DIALOG_CLASS);
		this.setPlaceholder(placeholder);
		this.limit = 50;
	}

	getItems(): PickerOption[] {
		return this.notes;
	}

	getItemText(option: PickerOption): string {
		return option.label;
	}

	onChooseItem(option: PickerOption): void {
		this.pick(option);
	}
}

/** The chooser under a gallery's Add from vault: every picture of the vault but the ones the gallery holds. */
class GalleryPictureModal extends SnowflakeFuzzySuggestModal<TFile> {
	private chosen = false;

	constructor(
		app: App,
		placeholder: string,
		private readonly files: TFile[],
		private readonly pick: (file: TFile | null) => void,
	) {
		super(app);
		this.modalEl.addClass(DIALOG_CLASS);
		this.setPlaceholder(placeholder);
		this.limit = 50;
	}

	getItems(): TFile[] {
		return this.files;
	}

	getItemText(file: TFile): string {
		return file.path;
	}

	onChooseItem(file: TFile): void {
		this.chosen = true;
		this.pick(file);
	}

	onClose(): void {
		super.onClose();
		// A choice closes the dialog before it is reported, so a dialog left
		// without one is told apart only once the report has had its turn.
		void Promise.resolve().then(() => {
			if (!this.chosen) this.pick(null);
		});
	}
}

/**
 * Offers the vault's pictures but the ones given and answers the one
 * chosen, or none for a dialog left; a vault with none to offer says so
 * instead of opening.
 */
export function promptForGalleryPicture(
	app: App,
	t: Translate,
	exclude: ReadonlySet<string>,
): Promise<TFile[]> {
	const files = app.vault
		.getFiles()
		.filter((file) => isImagePath(file.path) && !exclude.has(file.path))
		.sort((left, right) => left.path.localeCompare(right.path));
	if (files.length === 0) {
		new Notice(t('form.gallery.pickEmpty'));
		return Promise.resolve([]);
	}
	return new Promise((resolve) => {
		new GalleryPictureModal(app, t('form.gallery.pickPlaceholder'), files, (file) => {
			resolve(file === null ? [] : [file]);
		}).open();
	});
}

export class CreateSceneModal extends SnowflakeFormModal<CreateSceneRequest> {
	private readonly characters: CharacterOption[];
	private title = '';
	private times: string[] = [];
	private locations: string[] = [];
	private characterPaths: string[] = [];
	private conflict = '';
	// Unset, so a new scene starts on the placeholder and the author has to say
	// whose scene it is rather than inheriting a default nobody chose.
	private povPath = '';
	private events = '';
	private aliases: string[] = [];
	private categoryPaths: string[] = [];
	private progressStatus: ProgressStatus = 'not-started';
	private worldStatus: RecordLine[] = [];
	private relationships: RecordLine[] = [];
	private color: MacaronColor | null = null;
	private linkedManuscript: string[] = [];
	private linkedManuscriptSection: HTMLElement | null = null;
	private linkedManuscriptRevealFrame: number | null = null;
	private expectedRevision: string | undefined;
	private readonly pickers: OptionPicker[] = [];
	private readonly name: UniqueNameField;
	private aliasesField: ChipListField | null = null;
	private categoryField: CategoryPathField | null = null;
	private timesField: NoteListField | null = null;
	private locationsField: NoteListField | null = null;
	private worldStatusEditor: RecordCardsEditor | null = null;
	private relationshipsEditor: RecordCardsEditor | null = null;
	private relationshipsRevealFrame: number | null = null;
	private customFieldsEditor: CustomFieldsEditor | null = null;
	private galleryField: GalleryField | null = null;
	private galleryState: GalleryFieldState = galleryFieldState(galleryDraftOf([], null));
	private customFieldState: { rows: CustomField[]; touched: boolean } = {
		rows: [],
		touched: false,
	};
	private initialCustomFields = '';
	private isCreateForm = true;

	constructor(
		app: App,
		t: Translate,
		characters: CharacterOption[],
		/**
		 * The titles the project's other scenes already answer to. Editing one
		 * passes every title but its own, so saving a form without touching the
		 * title is never mistaken for claiming a title that is already taken.
		 */
		takenTitles: readonly string[],
		onSubmit: SubmitHandler<CreateSceneRequest>,
		initial?: CreateSceneRequest,
		/**
		 * Creates a character the scene needs but the project lacks, reporting it
		 * back so the field can select it. Null when no character can be created
		 * from here, which leaves the fields offering only what already exists.
		 *
		 * Told which names are taken, from this modal's own list rather than the
		 * dashboard's: characters created from here are added to it as they arrive,
		 * while the view behind was drawn before any of them existed.
		 */
		private readonly onCreateCharacter:
			| ((
					name: string,
					takenNames: readonly string[],
			  ) => Promise<CharacterOption | null>)
			| null = null,
		/**
		 * The project context the universal rows and record editors draw on.
		 * Without it the form offers only the classic fields.
		 */
		private readonly formContext?: MemberFormContext,
		/** The title typed into the field that asked for this scene. */
		presetTitle?: string,
	) {
		super(
			app,
			t,
			initial === undefined ? t('modal.scene.title') : t('modal.scene.editTitle'),
			onSubmit,
			initial === undefined ? 'common.create' : 'common.save',
		);
		this.modalEl.addClass('snowflake-method-scene-modal');
		markFormProject(this, formContext);
		this.characters = [...characters];
		this.title = presetTitle ?? '';
		this.name = new UniqueNameField(takenTitles, initial?.title ?? null, () =>
			this.t('modal.scene.nameTaken'),
		);
		if (initial !== undefined) {
			this.title = initial.title;
			this.times = [...initial.times];
			this.locations = [...initial.locations];
			this.characterPaths = [...initial.characterPaths];
			this.conflict = initial.conflict;
			this.povPath = initial.povPath;
			this.events = initial.events;
			this.aliases = [...initial.aliases];
			this.categoryPaths = [...initial.categoryPaths];
			this.progressStatus = initial.progressStatus;
			this.worldStatus = [...initial.worldStatus];
			this.relationships = [...initial.relationships];
			this.color = initial.color;
			this.linkedManuscript = [...initial.linkedManuscript];
			this.galleryState = galleryFieldState(initial.gallery ?? galleryDraftOf([], null));
			this.expectedRevision = initial.expectedRevision;
		}
		this.isCreateForm = initial === undefined;
		this.initialCustomFields = initial?.customFields ?? '';
		this.customFieldState = {
			rows: parseCustomFields(this.initialCustomFields).fields,
			touched: false,
		};
	}

	protected buildForm(): void {
		this.contentEl.addClass('snowflake-method-scene-form');
		let titleEl: HTMLInputElement | null = null;
		const name = new Setting(this.contentEl)
			.setName(`${this.t('modal.scene.name')} *`)
			.addText((text) => {
				titleEl = text.inputEl;
				text.setValue(this.title).onChange((value) => {
					this.title = value;
					// On every keystroke, so a title already taken is answered while the
					// author is still typing it rather than after they submit.
					this.name.show(value);
				});
			});
		name.settingEl.addClass(
			'snowflake-method-scene-setting',
			'snowflake-method-scene-name-setting',
		);
		this.name.attach(name.settingEl, titleEl, this.title);
		const pov = new Setting(this.contentEl).setName(
			`${this.t('modal.scene.pov')} *`,
		);
		pov.settingEl.addClass(
			'snowflake-method-scene-setting',
			'snowflake-method-scene-pov-setting',
		);
		this.buildPovPicker(pov.controlEl);
		// Aliases and category sit with the name, the way they do on a
		// character, rather than after the prose fields.
		this.buildUniversalRows();
		const time = new Setting(this.contentEl).setName(
			this.t('modal.scene.time'),
		);
		time.settingEl.addClass(
			'snowflake-method-scene-setting',
			'snowflake-method-scene-time-setting',
		);
		this.timesField = this.buildNoteListField(
			time.controlEl,
			['time-point', 'time-period'],
			'time-point',
			this.t('modal.scene.time'),
			this.t('modal.scene.timePlaceholder'),
			this.times,
		);
		const location = new Setting(this.contentEl).setName(
			this.t('modal.scene.location'),
		);
		location.settingEl.addClass(
			'snowflake-method-scene-setting',
			'snowflake-method-scene-location-setting',
		);
		this.locationsField = this.buildNoteListField(
			location.controlEl,
			['location'],
			'location',
			this.t('modal.scene.location'),
			this.t('modal.scene.locationPlaceholder'),
			this.locations,
		);
		const characters = new Setting(this.contentEl).setName(
			this.t('modal.scene.characters'),
		);
		characters.settingEl.addClass(
			'snowflake-method-scene-setting',
			'snowflake-method-scene-characters-setting',
		);
		this.buildCastPicker(characters.controlEl);
		const conflict = new Setting(this.contentEl)
			.setName(this.t('modal.scene.conflict'))
			.addTextArea((text) =>
				text
					.setPlaceholder(this.t('modal.scene.conflictPlaceholder'))
					.setValue(this.conflict)
					.onChange((value) => {
						this.conflict = value;
					}),
			);
		conflict.settingEl.addClass(
			'snowflake-method-scene-setting',
			'snowflake-method-scene-conflict-setting',
		);
		const events = new Setting(this.contentEl)
			.setName(this.t('modal.scene.events'))
			.addTextArea((text) =>
				text
					.setPlaceholder(this.t('modal.scene.eventsPlaceholder'))
					.setValue(this.events)
					.onChange((value) => {
						this.events = value;
					}),
			);
		events.settingEl.addClass(
			'snowflake-method-scene-setting',
			'snowflake-method-scene-events-setting',
		);
		this.buildGallery();
		this.buildRecordEditors();
		this.buildLinkedManuscript();
	}

	/** The pictures the scene keeps, standing before the record editors. */
	private buildGallery(): void {
		const context = this.formContext;
		if (context === undefined) return;
		this.galleryField = buildGalleryRow(this.app, this.t, this.contentEl, context, 'scene', this.galleryState);
	}

	/** Opens the manuscript section requested by the card's overflow control. */
	revealLinkedManuscript(): void {
		const modalWindow = this.modalEl.win;
		if (this.linkedManuscriptRevealFrame !== null) {
			modalWindow.cancelAnimationFrame(this.linkedManuscriptRevealFrame);
		}
		// Let the form finish its initial layout and focus cleanup before moving
		// to the section, so opening the modal cannot scroll back to its title.
		this.linkedManuscriptRevealFrame = modalWindow.requestAnimationFrame(() => {
			this.linkedManuscriptRevealFrame = modalWindow.requestAnimationFrame(() => {
				this.linkedManuscriptRevealFrame = null;
				const section = this.linkedManuscriptSection;
				if (section === null || !section.isConnected) return;
				section.focus({ preventScroll: true });
				section.scrollIntoView({ block: 'start', behavior: 'auto' });
			});
		});
	}

	/**
	 * The manuscript notes the scene is written into, offered from the
	 * project's manuscript and kept as raw links: one typed by hand with a
	 * heading or an alias keeps its row and stored spelling when the form saves.
	 */
	private buildLinkedManuscript(): void {
		const context = this.formContext;
		if (context === undefined) return;
		const setting = new Setting(this.contentEl).setName(
			this.t('modal.scene.linkedManuscript'),
		);
		setting.settingEl.addClass(
			'snowflake-method-scene-setting',
			'snowflake-method-scene-linked-setting',
		);
		setting.settingEl.tabIndex = -1;
		this.linkedManuscriptSection = setting.settingEl;
		const block = setting.controlEl.createDiv({
			cls: 'snowflake-method-scene-linked-manuscript',
		});
		const lines = block.createDiv({ cls: 'snowflake-method-record-lines' });
		const availableNotes = (): readonly PickerOption[] => {
			const stored = new Set(this.linkedManuscript);
			const resolve = context.resolveManuscriptTarget;
			const destinations = new Set(resolve === undefined ? [] : this.linkedManuscript.flatMap((raw) => {
				const destination = wholeManuscriptDestination(raw, resolve);
				return destination === null ? [] : [destination];
			}));
			return context.manuscriptNotes().filter((option) => {
				if (stored.has(option.value)) return false;
				const destination = resolve === undefined ? null : wholeManuscriptDestination(option.value, resolve);
				return destination === null || !destinations.has(destination);
			});
		};
		const picker = renderRecordPickFrame(block, '', () => {
			const offered = availableNotes();
			if (offered.length === 0) return;
			new SceneManuscriptReferenceModal(
				this.app,
				this.t('modal.scene.linkedManuscriptPlaceholder'),
				[...offered],
				(option) => {
					if (!availableNotes().some((available) => available.value === option.value)) return;
					this.linkedManuscript = [...this.linkedManuscript, option.value];
					draw();
				},
			).open();
		});
		const draw = (): void => {
			lines.empty();
			const offered = new Map(
				context.manuscriptNotes().map((option) => [option.value, option.label]),
			);
			// Display order can differ from stored order, and identical raw links
			// can appear more than once. Each remove button keeps its own occurrence.
			const sourceIndices = new Map<string, number[]>();
			this.linkedManuscript.forEach((raw, index) => {
				const indices = sourceIndices.get(raw) ?? [];
				indices.push(index);
				sourceIndices.set(raw, indices);
			});
			for (const raw of context.orderLinkedManuscript(this.linkedManuscript)) {
				const sourceIndex = sourceIndices.get(raw)?.shift();
				if (sourceIndex === undefined) continue;
				const label = offered.get(raw) ?? wikiLinkLabel(raw);
				renderRecordLine(lines, {
					label: this.t('manuscript.title'),
					text: label,
					missing: context.linkedManuscriptMissing(raw),
					missingTitle: this.t('table.referenceMissing', { name: label }),
					removeLabel: this.t('modal.scene.removeLinked', { name: label }),
					link: {
						href: raw,
						label: this.t(this.isCreateForm
							? 'modal.scene.createAndOpenLinked'
							: 'modal.scene.saveAndOpenLinked', { name: label }),
						open: () => {
							if (context.linkedManuscriptMissing(raw)) {
								context.notice(this.t('table.referenceMissing', { name: label }));
								return;
							}
							void this.submit()
								.then(async (saved) => {
									if (saved) await context.openLinkedManuscript(raw);
								})
								.catch((error: unknown) => {
									context.notice(error instanceof Error ? error.message : this.t('errors.unknown'));
								});
						},
					},
				}, () => {
					this.linkedManuscript = this.linkedManuscript.filter((_, index) => index !== sourceIndex);
					draw();
				});
			}
			const exhausted = availableNotes().length === 0;
			picker.setPlaceholder(this.t(offered.size === 0
				? 'modal.scene.linkedManuscriptEmpty'
				: exhausted
					? 'modal.scene.linkedManuscriptAllLinked'
					: 'modal.scene.linkedManuscriptPlaceholder'));
			picker.setDisabled(exhausted);
		};
		draw();
	}

	private buildUniversalRows(): void {
		const context = this.formContext;
		if (context === undefined) return;
		addProgressStatusControl(
			this.titleControls(),
			this.t,
			this.progressStatus,
			(value) => {
				this.progressStatus = value;
			},
		);
		const aliases = new Setting(this.contentEl).setName(this.t('form.aliases'));
		aliases.settingEl.addClass(
			'snowflake-method-scene-setting',
			'snowflake-method-scene-aliases-setting',
		);
		this.aliasesField = new ChipListField(
			{ t: this.t },
			this.aliases,
			this.t('form.aliases.placeholder'),
		);
		this.aliasesField.attach(aliases.controlEl);
		const categories = new Setting(this.contentEl)
			.setName(this.t('form.category'))
			.setDesc(this.t('form.definition.desc.category'));
		categories.settingEl.addClass(
			'snowflake-method-scene-setting',
			'snowflake-method-scene-category-setting',
		);
		this.categoryField = new CategoryPathField(
			{
				app: this.app,
				t: this.t,
				notice: context.notice,
				source: context.categories,
				describe: (path) =>
					promptForDefinitionPath(this.app, this.t, 'category', path),
			},
			this.categoryPaths,
		);
		this.categoryField.attach(categories.controlEl);
	}

	private buildRecordEditors(): void {
		const context = this.formContext;
		if (context === undefined) return;
		const editors = buildMemberRecordEditors({
			app: this.app,
			t: this.t,
			container: this.contentEl,
			context,
			customFieldState: this.customFieldState,
			seedFromTemplate: this.isCreateForm,
			recordContext: (labels, definitionId) =>
				this.recordContext(context, labels, definitionId),
			worldStatus: this.worldStatus,
			relationships: this.relationships,
		});
		this.customFieldsEditor = editors.customFields;
		this.worldStatusEditor = editors.worldStatus;
		this.relationshipsEditor = editors.relationships;
	}

	/**
	 * Opens on the relationships block, at one record's card, for the graph's
	 * line; a record of null, or one the form no longer holds, lands on the
	 * block itself. Two frames on, so the form's first layout and focus
	 * cleanup cannot scroll back to the title.
	 */
	revealRelationships(record: number | null): void {
		const modalWindow = this.modalEl.win;
		if (this.relationshipsRevealFrame !== null) {
			modalWindow.cancelAnimationFrame(this.relationshipsRevealFrame);
		}
		this.relationshipsRevealFrame = modalWindow.requestAnimationFrame(() => {
			this.relationshipsRevealFrame = modalWindow.requestAnimationFrame(() => {
				this.relationshipsRevealFrame = null;
				this.relationshipsEditor?.revealCard(record);
			});
		});
	}

	/** Pulls the live editors back into the fields, for collect and re-render. */
	private syncEditors(): void {
		if (this.galleryField !== null) this.galleryState = this.galleryField.state();
		if (this.aliasesField !== null) this.aliases = this.aliasesField.get();
		if (this.categoryField !== null) {
			this.categoryPaths = this.categoryField.get();
		}
		if (this.worldStatusEditor !== null) {
			this.worldStatus = this.worldStatusEditor.records();
		}
		if (this.relationshipsEditor !== null) {
			this.relationships = this.relationshipsEditor.records();
		}
	}

	protected renderForm(): void {
		// The form re-renders when a character is created from one of its own
		// fields; whatever the editors hold has to survive the rebuild.
		this.syncEditors();
		this.galleryField?.destroy();
		this.galleryField = null;
		super.renderForm();
	}

	onClose(): void {
		if (this.relationshipsRevealFrame !== null) {
			this.modalEl.win.cancelAnimationFrame(this.relationshipsRevealFrame);
			this.relationshipsRevealFrame = null;
		}
		if (this.linkedManuscriptRevealFrame !== null) {
			this.modalEl.win.cancelAnimationFrame(this.linkedManuscriptRevealFrame);
			this.linkedManuscriptRevealFrame = null;
		}
		this.linkedManuscriptSection = null;
		this.galleryField?.destroy();
		this.galleryField = null;
		for (const picker of this.pickers.splice(0)) picker.destroy();
		super.onClose();
	}

	/** The project's characters as picker options, in project order. */
	private characterOptions(): PickerOption[] {
		return this.characters.map((character) => ({
			value: character.path,
			label: character.name,
		}));
	}

	/**
	 * The create half of a field's config, or undefined when this modal was given
	 * no way to create a character.
	 */
	private creatingCharacter(): OptionFieldConfig['create'] {
		const create = this.onCreateCharacter;
		if (create === null) return undefined;
		return {
			label: (typed) => this.t('modal.scene.createCharacter', { name: typed }),
			run: async (typed) => {
				const created = await create(
					typed,
					this.characters.map((character) => character.name),
				);
				if (created === null) return null;
				// Both fields read the list through a callback, so appending here is
				// what puts the new character in front of the other one too.
				this.characters.push(created);
				return { value: created.path, label: created.name };
			},
		};
	}

	/**
	 * A tag picker over the notes of one or more kinds, creating in the kind a
	 * new name most likely belongs to.
	 */
	private buildNoteListField(
		container: HTMLElement,
		groups: readonly EntityGroupId[],
		createIn: EntityGroupId,
		label: string,
		placeholder: string,
		initial: readonly string[],
	): NoteListField | null {
		const context = this.formContext;
		if (context === undefined) return null;
		const field = new NoteListField(
			{
				app: this.app,
				t: this.t,
				notice: context.notice,
				options: () => groups.flatMap((group) => context.entitiesIn(group)),
				create: (name) => context.createIn(createIn, name),
				label,
				placeholder,
				createLabel: (name) =>
					this.t('form.record.createEntity', { name }),
				removeLabel: (name) => this.t('form.record.removeLine', { name }),
			},
			initial,
		);
		field.attach(container);
		return field;
	}

	private buildPovPicker(container: HTMLElement): void {
		// A point of view naming a character since deleted has no option to select
		// it, so it must not survive the edit unchallenged: the field would show
		// nothing while still holding the old path, which then passes validation
		// and saves the broken point of view straight back. Clearing it here is
		// what makes "required" mean anything.
		const characterPaths = this.characters.map((character) => character.path);
		if (!isChoosableScenePov(this.povPath, characterPaths)) this.povPath = '';

		this.pickers.push(
			buildOptionField(this.app, container, {
				options: () => [
					{
						value: SCENE_POV_OMNISCIENT,
						label: this.t('modal.scene.povOmniscient'),
					},
					{
						value: SCENE_POV_MULTIPLE,
						label: this.t('modal.scene.povMultiple'),
					},
					...this.characterOptions(),
				],
				value: () => this.povPath,
				choose: (value) => {
					this.povPath = value;
				},
				label: this.t('modal.scene.pov'),
				placeholder: this.t('modal.scene.povChoose'),
				emptyPlaceholder: this.t('modal.scene.povChoose'),
				required: true,
				create: this.creatingCharacter(),
			}),
		);
	}

	private buildCastPicker(container: HTMLElement): void {
		const castOrder = (): string[] =>
			this.characters.map((candidate) => candidate.path);
		// A saved cast can name a character since deleted, which has no tag to show
		// and no way to remove. Drop it here rather than let it ride along unseen.
		this.characterPaths = normalizeSceneCast(castOrder(), this.characterPaths);

		this.pickers.push(
			buildOptionPicker(this.app, container, {
				options: () => this.characterOptions(),
				picked: () => this.characterPaths,
				pick: (value) => {
					this.characterPaths = addSceneCastMember(
						castOrder(),
						this.characterPaths,
						value,
					);
				},
				unpick: (value) => {
					this.characterPaths = this.characterPaths.filter(
						(candidate) => candidate !== value,
					);
				},
				label: this.t('modal.scene.characters'),
				placeholder: this.t('modal.scene.charactersPlaceholder'),
				emptyPlaceholder: this.t('modal.scene.charactersEmpty'),
				removeLabel: (label) =>
					this.t('modal.scene.removeCharacter', { name: label }),
				create: this.creatingCharacter(),
			}),
		);
	}

	protected collectValue(): CreateSceneRequest | null {
		const title = this.title.trim();
		if (title.length === 0) {
			new Notice(this.t('modal.scene.nameRequired'));
			return null;
		}
		const objection = this.name.objection(title);
		if (objection !== null) {
			// Also as a notice: the line under the field has been showing all along,
			// but a long form scrolls it out of sight, and a submit that appears to
			// do nothing is worse than one that says why.
			new Notice(objection);
			return null;
		}
		if (this.povPath.length === 0) {
			new Notice(this.t('modal.scene.povRequired'));
			return null;
		}
		this.syncEditors();
		const drained = collectMemberEditors(
			this.t,
			{
				customFields: this.customFieldsEditor,
				relationships: this.relationshipsEditor,
			},
			this.initialCustomFields,
			this.customFieldState.rows,
		);
		if (drained === null) return null;
		const customFields = drained.customFields ?? this.initialCustomFields;
		return {
			title,
			aliases: [...this.aliases],
			categoryPaths: [...this.categoryPaths],
			progressStatus: this.progressStatus,
			times: this.timesField?.get() ?? [...this.times],
			locations: this.locationsField?.get() ?? [...this.locations],
			characterPaths: [...this.characterPaths],
			conflict: this.conflict.trim(),
			worldStatus: [...this.worldStatus],
			relationships: [...this.relationships],
			povPath: this.povPath,
			events: this.events.trim(),
			customFields,
			color: this.color,
			linkedManuscript: [...this.linkedManuscript],
			...(this.galleryField === null ? {} : { gallery: this.galleryField.value() }),
			expectedRevision: this.expectedRevision,
		};
	}
}

/**
 * The form every worldbuilding entity is created and edited through: the
 * universal rows, the kind's own fields, and the record editors for what the
 * body sections store. Records are modal-only, so this is where they live.
 */
export class EntityFormModal extends SnowflakeFormModal<EntityFormRequest> {
	private readonly value: EntityFormRequest;
	private readonly name: UniqueNameField;
	private readonly pickers: OptionPicker[] = [];
	private aliasesField: ChipListField | null = null;
	private categoryField: CategoryPathField | null = null;
	private worldStatusEditor: RecordCardsEditor | null = null;
	private relationshipsEditor: RecordCardsEditor | null = null;
	private relationshipsRevealFrame: number | null = null;
	private customFieldsEditor: CustomFieldsEditor | null = null;
	private galleryField: GalleryField | null = null;
	private galleryState: GalleryFieldState;
	// Rows live on the modal and are edited in place, so the redraw the
	// time-kind dropdown triggers rebuilds the editor without losing a key.
	private readonly customFieldState: { rows: CustomField[]; touched: boolean };
	private readonly initialCustomFields: string;
	private readonly isCreateForm: boolean;
	// Cards begun but not yet filed under a label. A record needs its label to
	// be saved, but the redraw the time-kind dropdown triggers is not a save:
	// these carry what was typed across it.
	private worldStatusDrafts: RecordDraft[] = [];
	private relationshipDrafts: RecordDraft[] = [];
	/** The description row, for a surface that shows it read-only and asks to change it here. */
	private descriptionSetting: Setting | null = null;
	private descriptionRevealFrame: number | null = null;

	constructor(
		app: App,
		t: Translate,
		kind: WorldbuildingKindId,
		takenNames: readonly string[],
		private readonly formContext: MemberFormContext,
		onSubmit: SubmitHandler<EntityFormRequest>,
		initial?: EntityFormRequest,
		/**
		 * What a note being created already knows about itself: the name typed
		 * into the field that asked for it, and the kind of time that field
		 * wanted. Still a create, so the form opens on Create rather than Save.
		 * A locked kind is one the field will only take, and the form holds it.
		 */
		private readonly preset?: {
			name?: string;
			timeKind?: TimeKind;
			lockTimeKind?: boolean;
		},
	) {
		super(
			app,
			t,
			initial === undefined
				? isWorldbuildingKind(kind)
					? t(`modal.entity.title.${kind}`)
					: t('modal.entity.title.custom', { name: kind })
				: isWorldbuildingKind(kind)
					? t(`modal.entity.editTitle.${kind}`)
					: t('modal.entity.editTitle.custom', { name: kind }),
			onSubmit,
			initial === undefined ? 'common.create' : 'common.save',
		);
		this.modalEl.addClass('snowflake-method-character-modal');
		markFormProject(this, formContext);
		this.name = new UniqueNameField(takenNames, initial?.name ?? null, () =>
			this.t('modal.entity.nameTaken'),
		);
		this.value = initial === undefined
			? {
					kind,
					name: preset?.name ?? '',
					aliases: [],
					categoryPaths: [],
					progressStatus: 'not-started',
					description: '',
					timeKind: preset?.timeKind ?? null,
					timeStart: '',
					timeEnd: '',
					worldStatus: [],
					relationships: [],
					customFields: '',
				}
			: { ...initial };
		this.isCreateForm = initial === undefined;
		this.initialCustomFields = initial?.customFields ?? '';
		this.customFieldState = {
			rows: parseCustomFields(this.initialCustomFields).fields,
			touched: false,
		};
		this.galleryState = galleryFieldState(initial?.gallery ?? galleryDraftOf([], null));
	}

	protected buildForm(): void {
		this.contentEl.addClass(
			'snowflake-method-character-form',
			'snowflake-method-entity-form',
		);
		if (this.value.kind === 'time') {
			this.contentEl.addClass('snowflake-method-entity-form-timed');
		}
		const context = this.formContext;
		let nameEl: HTMLInputElement | null = null;
		const name = new Setting(this.contentEl)
			.setName(`${this.t('modal.entity.name')} *`)
			.addText((text) => {
				nameEl = text.inputEl;
				text.setValue(this.value.name).onChange((value) => {
					this.value.name = value;
					this.name.show(value);
				});
			});
		name.settingEl.addClass(
			'snowflake-method-character-setting',
			'snowflake-method-character-name-setting',
		);
		this.name.attach(name.settingEl, nameEl, this.value.name);
		if (this.value.kind === 'time') this.buildTimeKindRow();

		addProgressStatusControl(
			this.titleControls(),
			this.t,
			this.value.progressStatus,
			(value) => {
				this.value.progressStatus = value;
			},
		);
		const aliases = new Setting(this.contentEl).setName(this.t('form.aliases'));
		aliases.settingEl.addClass(
			'snowflake-method-character-setting',
			'snowflake-method-character-aliases-setting',
		);
		this.aliasesField = new ChipListField(
			{ t: this.t },
			this.value.aliases,
			this.t('form.aliases.placeholder'),
		);
		this.aliasesField.attach(aliases.controlEl);
		const categories = new Setting(this.contentEl)
			.setName(this.t('form.category'))
			.setDesc(this.t('form.definition.desc.category'));
		categories.settingEl.addClass(
			'snowflake-method-character-setting',
			'snowflake-method-character-category-setting',
		);
		this.categoryField = new CategoryPathField(
			{
				app: this.app,
				t: this.t,
				notice: context.notice,
				source: context.categories,
				describe: (path) =>
					promptForDefinitionPath(this.app, this.t, 'category', path),
			},
			this.value.categoryPaths,
		);
		this.categoryField.attach(categories.controlEl);
		if (this.value.kind === 'time') this.buildTimeSpanRows();

		const description = new Setting(this.contentEl)
			.setName(this.t('form.description'))
			.addTextArea((text) =>
				text
					.setPlaceholder(this.t('form.description.placeholder'))
					.setValue(this.value.description)
					.onChange((value) => {
						this.value.description = value;
					}),
			);
		description.settingEl.addClass('snowflake-method-character-setting');
		this.descriptionSetting = description;

		this.buildGallery();
		this.buildRecordEditors();
	}

	/** The pictures the note keeps, standing before the record editors. */
	private buildGallery(): void {
		this.galleryField = buildGalleryRow(
			this.app,
			this.t,
			this.contentEl,
			this.formContext,
			'character',
			this.galleryState,
		);
	}

	/** Opens on the description, the way the scene form opens on its linked manuscript. */
	revealDescription(): void {
		const modalWindow = this.modalEl.win;
		if (this.descriptionRevealFrame !== null) {
			modalWindow.cancelAnimationFrame(this.descriptionRevealFrame);
		}
		// Let the form finish its initial layout and focus cleanup before moving
		// to the row, so opening the modal cannot scroll back to its title.
		this.descriptionRevealFrame = modalWindow.requestAnimationFrame(() => {
			this.descriptionRevealFrame = modalWindow.requestAnimationFrame(() => {
				this.descriptionRevealFrame = null;
				const setting = this.descriptionSetting;
				if (setting === null || !setting.settingEl.isConnected) return;
				setting.controlEl.querySelector<HTMLTextAreaElement>('textarea')?.focus({ preventScroll: true });
				setting.settingEl.scrollIntoView({ block: 'start', behavior: 'auto' });
			});
		});
	}

	/**
	 * A time note is a point or the period between two of them, so the type is
	 * the first thing said about it and rides beside the name.
	 */
	private buildTimeKindRow(): void {
		// Starred like the name: a time note is a point or a period before it is
		// anything else, and the form never leaves the question blank.
		const timeKind = new Setting(this.contentEl).setName(
			`${this.t('form.timeKind')} *`,
		);
		timeKind.settingEl.addClass(
			'snowflake-method-character-setting',
			'snowflake-method-entity-kind-setting',
		);
		timeKind.addDropdown((dropdown) => {
			for (const kind of TIME_KINDS) {
				dropdown.addOption(kind, this.t(`form.timeKind.${kind}`));
			}
			// Every time note is one of the two, so the field opens on one
			// rather than on a blank nobody chose.
			const current = this.value.timeKind ?? 'point';
			this.value.timeKind = current;
			dropdown.setValue(current).onChange((value) => {
				this.value.timeKind = isTimeKind(value) ? value : 'point';
				// A span belongs to a period alone, so those rows come and go
				// with the answer.
				this.renderForm();
			});
			// A form opened by a field that takes one kind shows which kind that
			// is and holds it: the other answer would make a note the field
			// asking for it could not accept.
			if (this.preset?.lockTimeKind === true) {
				dropdown.setDisabled(true);
				timeKind.settingEl.addClass('is-locked');
			}
		});
	}

	/** A period is the stretch between two points, and names both of them. */
	private buildTimeSpanRows(): void {
		if (this.value.timeKind !== 'period') return;
		// The two ends are one thing said twice, so they share a row of even
		// halves rather than the form's own uneven columns.
		const span = this.contentEl.createDiv({
			cls: 'snowflake-method-entity-span-row',
		});
		const addSpanRow = (
			labelKey: string,
			read: () => string,
			write: (value: string) => void,
		): void => {
			const row = new Setting(span).setName(this.t(labelKey));
			row.settingEl.addClass(
				'snowflake-method-character-setting',
				'snowflake-method-entity-span-setting',
			);
			// Only points, never periods: a period is the stretch between two
			// moments, and a stretch is not a moment.
			const field = new NoteField(
				{
					app: this.app,
					t: this.t,
					options: () => this.formContext.entitiesIn('time-point'),
					create: (name) =>
						this.formContext.createIn('time-point', name, {
							onlyGroup: true,
						}),
					label: this.t(labelKey),
					placeholder: this.t(`${labelKey}.placeholder`),
					createLabel: (name) =>
						this.t('form.record.createEntity', { name }),
					onChange: write,
				},
				read(),
			);
			this.pickers.push(field.attach(row.controlEl));
		};
		addSpanRow(
			'form.timeStart',
			() => this.value.timeStart,
			(value) => {
				this.value.timeStart = value;
			},
		);
		addSpanRow(
			'form.timeEnd',
			() => this.value.timeEnd,
			(value) => {
				this.value.timeEnd = value;
			},
		);
	}

	private buildRecordEditors(): void {
		const context = this.formContext;
		const editors = buildMemberRecordEditors({
			app: this.app,
			t: this.t,
			container: this.contentEl,
			context,
			customFieldState: this.customFieldState,
			seedFromTemplate: this.isCreateForm,
			recordContext: (labels, definitionId) =>
				this.recordContext(context, labels, definitionId),
			worldStatus: this.value.worldStatus,
			relationships: this.value.relationships,
			worldStatusDrafts: this.worldStatusDrafts,
			relationshipDrafts: this.relationshipDrafts,
		});
		this.customFieldsEditor = editors.customFields;
		this.worldStatusEditor = editors.worldStatus;
		this.relationshipsEditor = editors.relationships;
	}

	/**
	 * Opens on the relationships block, at one record's card, for the graph's
	 * line; a record of null, or one the form no longer holds, lands on the
	 * block itself. Two frames on, so the form's first layout and focus
	 * cleanup cannot scroll back to the title.
	 */
	revealRelationships(record: number | null): void {
		const modalWindow = this.modalEl.win;
		if (this.relationshipsRevealFrame !== null) {
			modalWindow.cancelAnimationFrame(this.relationshipsRevealFrame);
		}
		this.relationshipsRevealFrame = modalWindow.requestAnimationFrame(() => {
			this.relationshipsRevealFrame = modalWindow.requestAnimationFrame(() => {
				this.relationshipsRevealFrame = null;
				this.relationshipsEditor?.revealCard(record);
			});
		});
	}

	private syncEditors(): void {
		if (this.galleryField !== null) {
			this.galleryState = this.galleryField.state();
			this.value.gallery = this.galleryField.value();
		}
		if (this.aliasesField !== null) this.value.aliases = this.aliasesField.get();
		if (this.categoryField !== null) {
			this.value.categoryPaths = this.categoryField.get();
		}
		if (this.worldStatusEditor !== null) {
			this.value.worldStatus = this.worldStatusEditor.records();
			this.worldStatusDrafts = this.worldStatusEditor.drafts();
		}
		if (this.relationshipsEditor !== null) {
			this.value.relationships = this.relationshipsEditor.records();
			this.relationshipDrafts = this.relationshipsEditor.drafts();
		}
	}

	protected renderForm(): void {
		// The form redraws when the time kind changes, which is one field
		// answering for another: whatever the editors hold has to survive it.
		this.syncEditors();
		this.galleryField?.destroy();
		this.galleryField = null;
		for (const picker of this.pickers.splice(0)) picker.destroy();
		super.renderForm();
	}

	onClose(): void {
		if (this.relationshipsRevealFrame !== null) {
			this.modalEl.win.cancelAnimationFrame(this.relationshipsRevealFrame);
			this.relationshipsRevealFrame = null;
		}
		if (this.descriptionRevealFrame !== null) {
			this.modalEl.win.cancelAnimationFrame(this.descriptionRevealFrame);
			this.descriptionRevealFrame = null;
		}
		this.descriptionSetting = null;
		this.galleryField?.destroy();
		this.galleryField = null;
		for (const picker of this.pickers.splice(0)) picker.destroy();
		super.onClose();
	}

	protected collectValue(): EntityFormRequest | null {
		this.value.name = this.value.name.trim();
		if (this.value.name.length === 0) {
			new Notice(this.t('modal.entity.nameRequired'));
			return null;
		}
		const objection = this.name.objection(this.value.name);
		if (objection !== null) {
			new Notice(objection);
			return null;
		}
		// A point is a moment, so it has no ends. Anything a period held before
		// the author made it a point goes with the rows that held it.
		const period =
			this.value.kind === 'time' && this.value.timeKind === 'period';
		const span = period
			? {
					start: this.value.timeStart.trim(),
					end: this.value.timeEnd.trim(),
				}
			: { start: '', end: '' };
		// A period claims the stretch between two moments, so it needs both of
		// them or neither: one end alone names a stretch with no other side.
		if ((span.start.length > 0) !== (span.end.length > 0)) {
			new Notice(this.t('form.period.halfSpan'));
			return null;
		}
		this.syncEditors();
		const drained = collectMemberEditors(
			this.t,
			{
				customFields: this.customFieldsEditor,
				relationships: this.relationshipsEditor,
			},
			this.initialCustomFields,
			this.customFieldState.rows,
		);
		if (drained === null) return null;
		if (drained.customFields !== null) {
			this.value.customFields = drained.customFields;
		}
		return { ...this.value, timeStart: span.start, timeEnd: span.end };
	}
}


/** The scene form opened from a field, reporting back what it created. */
class NewScenePrompt extends CreateSceneModal {
	constructor(
		app: App,
		t: Translate,
		characters: CharacterOption[],
		takenTitles: readonly string[],
		presetTitle: string,
		onSubmit: SubmitHandler<CreateSceneRequest>,
		private readonly settle: () => void,
		formContext?: MemberFormContext,
	) {
		super(
			app,
			t,
			characters,
			takenTitles,
			onSubmit,
			undefined,
			null,
			formContext,
			presetTitle,
		);
	}

	onClose(): void {
		super.onClose();
		this.settle();
	}
}

export function promptForNewScene(
	app: App,
	t: Translate,
	characters: CharacterOption[],
	takenTitles: readonly string[],
	presetTitle: string,
	create: (request: CreateSceneRequest) => Promise<PickerOption>,
	formContext?: MemberFormContext,
): Promise<PickerOption | null> {
	return new Promise((resolve) => {
		const outcome: { created: PickerOption | null } = { created: null };
		new NewScenePrompt(
			app,
			t,
			characters,
			takenTitles,
			presetTitle,
			async (request) => {
				outcome.created = await create(request);
			},
			() => resolve(outcome.created),
			formContext,
		).open();
	});
}

/** The worldbuilding form opened from a field, reporting back what it made. */
class NewEntityPrompt extends EntityFormModal {
	constructor(
		app: App,
		t: Translate,
		kind: WorldbuildingKindId,
		takenNames: readonly string[],
		formContext: MemberFormContext,
		preset: { name?: string; timeKind?: TimeKind; lockTimeKind?: boolean },
		onSubmit: SubmitHandler<EntityFormRequest>,
		private readonly settle: () => void,
	) {
		super(app, t, kind, takenNames, formContext, onSubmit, undefined, preset);
	}

	onClose(): void {
		super.onClose();
		this.settle();
	}
}

export function promptForNewEntity(
	app: App,
	t: Translate,
	kind: WorldbuildingKindId,
	takenNames: readonly string[],
	formContext: MemberFormContext,
	preset: { name?: string; timeKind?: TimeKind; lockTimeKind?: boolean },
	create: (request: EntityFormRequest) => Promise<PickerOption>,
): Promise<PickerOption | null> {
	return new Promise((resolve) => {
		const outcome: { created: PickerOption | null } = { created: null };
		new NewEntityPrompt(
			app,
			t,
			kind,
			takenNames,
			formContext,
			preset,
			async (request) => {
				outcome.created = await create(request);
			},
			() => resolve(outcome.created),
		).open();
	});
}

/**
 * Asks where in the list a row should go, as the 1-based position the order
 * column shows. Dragging moves a row past a neighbour or two; a scene going
 * from the back of three thousand to the front needs its destination named.
 */
export class MoveToPositionModal extends SnowflakeFormModal<number> {
	private position: string;

	constructor(
		app: App,
		t: Translate,
		/** How many entries the list holds, naming the last position there is. */
		private readonly total: number,
		/** The 1-based position the row holds now, offered as the start. */
		current: number,
		onSubmit: SubmitHandler<number>,
	) {
		super(app, t, t('modal.moveToPosition.title'), onSubmit, 'actions.move');
		this.position = String(current);
		this.modalEl.addClass('snowflake-method-project-modal');
		this.modalEl.addClass('snowflake-method-compact-form-modal');
	}

	protected buildForm(): void {
		// The same form the project dialogs use, so moving a row looks like
		// answering any other one-field question the plugin asks.
		this.contentEl.addClass('snowflake-method-project-form');
		new Setting(this.contentEl)
			.setName(this.t('modal.moveToPosition.position', { total: this.total }))
			.addText((text) => {
				text.inputEl.type = 'number';
				text.inputEl.min = '1';
				text.inputEl.max = String(this.total);
				text.setValue(this.position).onChange((value) => {
					this.position = value;
				});
				// The one field this form has, so it takes the caret without the
				// author reaching for it. Timed by the window the form is in,
				// which is not the app's when it opened in a popout.
				this.contentEl.win.setTimeout(() => {
					text.inputEl.focus();
					text.inputEl.select();
				}, 0);
			});
	}

	/** The 0-based index the position names, which is what the mover takes. */
	protected collectValue(): number | null {
		const position = Number(this.position.trim());
		if (!Number.isInteger(position) || position < 1 || position > this.total) {
			new Notice(
				this.t('modal.moveToPosition.invalid', { total: this.total }),
			);
			return null;
		}
		return position - 1;
	}
}

export interface MoveAfterEntry {
	id: string;
	/** The 0-based position the entry holds now. */
	index: number;
	/** What the list shows for it: the position and the name. */
	label: string;
}

/**
 * Picks the entry another row should follow. Typing narrows the whole list,
 * so the destination is found by name even when the rows between are off
 * screen or filtered out of the table.
 */
export class MoveAfterModal extends SnowflakeFuzzySuggestModal<MoveAfterEntry> {
	constructor(
		app: App,
		t: Translate,
		/** Every entry the row could follow, so everything except itself. */
		private readonly entries: MoveAfterEntry[],
		private readonly onPick: (entry: MoveAfterEntry) => void,
	) {
		super(app);
		this.modalEl.addClass(DIALOG_CLASS);
		this.setPlaceholder(t('modal.moveAfter.placeholder'));
		// Enough matches to scan, few enough to render at three thousand rows.
		this.limit = 50;
	}

	getItems(): MoveAfterEntry[] {
		return this.entries;
	}

	getItemText(entry: MoveAfterEntry): string {
		return entry.label;
	}

	onChooseItem(entry: MoveAfterEntry): void {
		this.onPick(entry);
	}
}

export class RepairReportModal extends SnowflakeModal {
	constructor(
		app: App,
		private readonly t: Translate,
		private report: RepairReportViewModel,
		private readonly openFile: (
			path: string,
			sectionId: string | null,
		) => Promise<void>,
		private readonly repairItem: (
			entry: RepairReportViewModel['entries'][number],
		) => Promise<RepairReportViewModel>,
		/**
		 * Opens a member's own editor and answers with the report as it reads
		 * once that form is done. Null when no editor is reachable.
		 */
		private readonly editMember:
			| ((memberId: string) => Promise<RepairReportViewModel>)
			| null = null,
	) {
		super(app);
		this.modalEl.addClass(DIALOG_CLASS);
		this.setTitle(t('actions.repair'));
		this.modalEl.addClass('snowflake-method-repair-report-modal');
	}

	onOpen(): void {
		this.contentEl.empty();
		const healthy = this.report.entries.length === 0;
		const surface = this.contentEl.createDiv({
			cls: `snowflake-method-repair-callout snowflake-method-repair-report-surface${
				healthy ? ' is-healthy' : ' has-issues'
			}`,
			attr: { role: healthy ? 'status' : 'alert' },
		});
		const summaryIcon = surface.createSpan({
			cls: 'snowflake-method-repair-callout-icon',
			attr: { 'aria-hidden': 'true' },
		});
		setIcon(summaryIcon, healthy ? 'circle-check' : 'triangle-alert');
		const reportCopy = surface.createDiv({
			cls: 'snowflake-method-repair-callout-copy',
		});
		const summary = reportCopy.createDiv({
			cls: 'snowflake-method-repair-report-summary',
		});
		summary.createEl('p', { text: this.report.summary });
		if (this.report.entries.length > 0) {
			const list = reportCopy.createEl('ul', {
				cls: 'snowflake-method-repair-report-list',
			});
			const entries = this.report.entries
				.map((entry, index) => ({ entry, index }))
				.sort((left, right) => {
					const leftPriority = left.entry.status === 'conflict' ? 0 : 1;
					const rightPriority = right.entry.status === 'conflict' ? 0 : 1;
					return leftPriority - rightPriority || left.index - right.index;
				})
				.map(({ entry }) => entry);
			for (const entry of entries) {
				const item = list.createEl('li', {
					cls: `snowflake-method-repair-report-item is-${entry.status}`,
					attr:
						entry.status === 'conflict'
							? { 'aria-invalid': 'true' }
							: undefined,
				});
				const copy = item.createDiv({
					cls: 'snowflake-method-repair-report-copy',
				});
				copy.createEl('strong', { text: entry.sectionLabel });
				copy.createSpan({ text: entry.message });
				// One to a line, and by path: a comma-separated tail wraps into a
				// hedge the eye cannot count, and two notes of the same name are
				// only told apart by where they are filed.
				if (entry.names.length > 0) {
					const found = copy.createEl('ul', {
						cls: 'snowflake-method-repair-report-names',
					});
					for (const name of entry.names) found.createEl('li', { text: name });
				}
				// Its own line: what is wrong and what to do about it are separate
				// thoughts, and running them together wraps into an unreadable block.
				// Where the advice is itself two thoughts -- what this button does,
				// and where the name is changed instead -- they are split again.
				for (const line of entry.action?.split('\n') ?? []) {
					copy.createSpan({
						cls: 'snowflake-method-repair-report-action',
						text: line,
					});
				}
				// A project's folder is named by the heading above already, and the
				// path adds nothing when it is the same word twice.
				if (entry.path !== entry.sectionLabel) {
					copy.createEl('small', { text: entry.path });
				}
				this.renderEntryActions(item, entry);
			}
		}
	}

	/**
	 * Every way one entry can be settled, as one split button: the most decisive
	 * way to hand, and the rest a chevron away.
	 *
	 * A repair that needs no decision leads, because it is the one action that
	 * asks nothing of the author; the form comes next, because the decisions
	 * these issues do need are fields in it; the note itself comes last. None of
	 * them is hidden behind the others, though — a repairable issue is often one
	 * an author would rather look at first.
	 */
	private renderEntryActions(
		item: HTMLElement,
		entry: RepairReportViewModel['entries'][number],
	): void {
		const say = (error: unknown): void => {
			new Notice(
				error instanceof Error ? error.message : this.t('errors.unknown'),
			);
		};
		// Opening a note puts it behind this dialog, so the dialog gets out of the
		// way. Nothing else here does: a form stacks on top, and a repair leaves
		// the list to be read again.
		const reach = (opening: Promise<void>): void => {
			void opening.then(() => this.close()).catch(say);
		};
		const memberId = entry.memberId;
		const editMember = memberId === null ? null : this.editMember;
		const actions: Array<{
			label: string;
			icon: string;
			/** True for the one action that settles the row without being asked. */
			decisive?: boolean;
			run: (button: HTMLButtonElement | null) => void;
		}> = [];
		if (entry.repairable) {
			actions.push({
				label: this.t('actions.repairItem'),
				icon: 'wrench',
				decisive: true,
				run: (button) => {
					if (button !== null) button.disabled = true;
					void this.repairItem(entry)
						.then((report) => {
							this.report = report;
							this.onOpen();
						})
						.catch((error: unknown) => {
							if (button !== null) button.disabled = false;
							say(error);
						});
				},
			});
		}
		// A member opens its own editor rather than its raw Markdown: the
		// judgment these issues need — another point of view, another moment,
		// another sentence — is a field in that form rather than something to
		// hand-edit in frontmatter.
		if (entry.canOpen && entry.canEdit !== false && editMember !== null && memberId !== null) {
			actions.push({
				label: this.t('actions.edit'),
				icon: 'pencil',
				// The form opens on top of this dialog rather than in place of
				// it: an author settling several rows would otherwise have to
				// find their way back to the report after every one. What the
				// form changed is read back into the list when it closes.
				run: () => {
					void editMember(memberId)
						.then((report) => {
							this.report = report;
							this.onOpen();
						})
						.catch(say);
				},
			});
		}
		if (entry.canOpen) {
			actions.push({
				label: this.t('common.open'),
				icon: 'file-text',
				run: () => reach(this.openFile(entry.path, entry.sectionId)),
			});
		}
		const primary = actions[0];
		if (primary === undefined) return;
		const itemActions = item.createDiv({
			cls: 'snowflake-method-repair-report-item-actions',
		});
		const split = itemActions.createDiv({
			cls: 'snowflake-method-character-split-button snowflake-method-base-split-button',
		});
		// A repair asks nothing of the author and is done the moment it is
		// pressed, so it carries the accent; reaching the note is an ordinary
		// button. Both halves take the colour, or the chevron would read as a
		// second control rather than the other half of this one.
		const accent = primary.decisive === true ? ' mod-cta' : '';
		const button = split.createEl('button', {
			cls: `snowflake-method-character-edit${accent}`,
			text: primary.label,
			attr: { type: 'button' },
		});
		button.addEventListener('click', () => {
			primary.run(button);
		});
		// The chevron is part of the shape, not of the offer: a row with one way
		// to settle it keeps the same button as every other row, with nothing
		// behind the chevron and no way to press it.
		const only = actions.length === 1;
		const trigger = split.createEl('button', {
			cls: `snowflake-method-character-action-menu-trigger${accent}`,
			attr: {
				type: 'button',
				...(only ? {} : { 'aria-haspopup': 'menu' }),
				'aria-label': this.t('table.actions'),
			},
		});
		trigger.disabled = only;
		setIcon(
			trigger.createSpan({ cls: 'snowflake-method-character-action-menu-icon' }),
			'chevron-down',
		);
		if (only) return;
		trigger.addEventListener('click', (event) => {
			const menu = new Menu();
			menu.setParentElement(split);
			// The others first and the primary last: the button already offers it,
			// so the list reads as what else there is.
			for (const action of [...actions.slice(1), primary]) {
				menu.addItem((entryItem) =>
					entryItem
						.setTitle(action.label)
						.setIcon(action.icon)
						.onClick(() => {
							action.run(null);
						}),
				);
			}
			menu.showAtMouseEvent(event);
		});
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

/**
 * Confirms deleting a character that scenes still reference, naming those scenes
 * first. Obsidian's own delete prompt cannot say any of this: it sees a note, not
 * a cast member, so the breakage would only surface later as unresolved links.
 */
/** Restoring a base replaces the author's arrangements in it, so it asks. */
export class ConfirmRestoreBaseModal extends ConfirmModal {
	constructor(
		app: App,
		t: Translate,
		onResolve: (confirmed: boolean) => void,
	) {
		super(
			app,
			t,
			{ label: t('modal.restoreBase.action'), style: 'mod-warning' },
			onResolve,
		);
		this.setTitle(t('modal.restoreBase.title'));
	}

	protected renderBody(body: HTMLElement): void {
		body.createEl('p', { text: this.t('modal.restoreBase.description') });
	}
}

/**
 * Asks before a member note that other notes name goes to the trash, and says
 * what naming it costs them. One dialog for all of them, because a character,
 * a scene and a worldbuilding note are named the same way and lose the same
 * things when they go.
 */
export class ConfirmMemberDeletionModal extends ConfirmModal {
	constructor(
		app: App,
		t: Translate,
		private readonly memberName: string,
		private readonly usage: MemberUsage,
		onResolve: (confirmed: boolean) => void,
		/** Whether the note keeps pictures, whose orphans go to the trash with it. */
		private readonly pictured = false,
	) {
		super(app, t, { label: t('actions.delete'), style: 'mod-warning' }, onResolve);
		this.setTitle(t('modal.deleteMember.title', { name: memberName }));
		this.modalEl.addClass('snowflake-method-delete-member-modal');
	}

	protected renderBody(body: HTMLElement): void {
		const affected = new Set([
			...this.usage.needsDecision,
			...this.usage.listed,
			...this.usage.records,
		]).size;
		body.createEl('p', {
			text: this.t('modal.deleteMember.description', {
				name: this.memberName,
				count: affected,
			}),
		});
		addNoteList(
			body,
			this.t('modal.deleteMember.needsDecision'),
			this.usage.needsDecision,
			true,
		);
		addNoteList(
			body,
			this.t('modal.deleteMember.listed', { name: this.memberName }),
			this.usage.listed,
			false,
		);
		addNoteList(body, this.t('modal.deleteMember.records'), this.usage.records, true);
		if (this.pictured) body.createEl('p', { text: this.t('modal.deleteMember.gallery') });
	}
}

/** What the kind dialog settled on: the name, and how the kind presents itself. */
export interface KindFormResult {
	name: string;
	/** An icon id the app knows, or empty for the stock custom-kind icon. */
	icon: string;
	description: string;
}

/**
 * Asks what a kind is called and how it shows itself: on create with nothing
 * filled in, on rename with everything the kind has standing. Resolves to the
 * answers, or to null however the dialog was dismissed.
 */
export function promptForKindForm(
	app: App,
	t: Translate,
	options: {
		title: string;
		submitLabel: string;
		initial?: KindFormResult;
		/**
		 * What is wrong with a name right now, or null when nothing is. The
		 * dialog answers where the field is and stays open, the way every
		 * member form answers a taken name.
		 */
		objection: (name: string) => string | null;
	},
): Promise<KindFormResult | null> {
	return new Promise((resolve) => {
		new KindFormModal(app, t, options, resolve).open();
	});
}

/**
 * Every icon the app can draw, offered by name. The list is long, so only the
 * first stretch of it renders and typing is what narrows the search — unlike
 * the project lists, nothing here is irreplaceable, and every row left out is
 * reachable by one more letter.
 */
class IconSuggest extends FieldSuggest<string> {
	constructor(
		app: App,
		inputEl: HTMLInputElement,
		private readonly onPick: (icon: string) => void,
	) {
		super(app, inputEl, inputEl);
		this.limit = 200;
	}

	protected getSuggestions(query: string): string[] {
		const needle = query.trim().toLowerCase();
		const ids = getIconIds();
		const matches =
			needle.length === 0
				? ids
				: ids.filter((id) => id.toLowerCase().includes(needle));
		return matches.slice(0, 200);
	}

	renderSuggestion(id: string, el: HTMLElement): void {
		el.addClass('snowflake-method-icon-suggestion');
		setIcon(
			el.createSpan({
				cls: 'snowflake-method-icon-suggestion-glyph',
				attr: { 'aria-hidden': 'true' },
			}),
			id,
		);
		el.createSpan({
			cls: 'snowflake-method-icon-suggestion-name',
			text: id,
		});
	}

	selectSuggestion(id: string): void {
		this.onPick(id);
		this.close();
	}
}

/** Whether the app can draw this id, spelled with or without its family prefix. */
function knownIconId(value: string): boolean {
	const ids = getIconIds();
	return ids.includes(value) || ids.includes(`lucide-${value}`);
}

class KindFormModal extends SnowflakeModal {
	private answered: KindFormResult | null = null;
	private iconSuggest: IconSuggest | null = null;

	constructor(
		app: App,
		private readonly t: Translate,
		private readonly options: {
			title: string;
			submitLabel: string;
			initial?: KindFormResult;
			objection: (name: string) => string | null;
		},
		private readonly onResolve: (result: KindFormResult | null) => void,
	) {
		super(app);
		this.modalEl.addClass(DIALOG_CLASS);
		this.setTitle(options.title);
		// Worn like the vocabulary dialogs: the same frame, the same rows,
		// each label above the field it names.
		this.modalEl.addClass(
			'snowflake-method-form-modal',
			'snowflake-method-definition-modal',
		);
	}

	onOpen(): void {
		this.contentEl.empty();
		this.contentEl.addClass('snowflake-method-definition-form');
		let name = this.options.initial?.name ?? '';
		let icon = this.options.initial?.icon ?? '';
		let description = this.options.initial?.description ?? '';
		let nameInput: HTMLInputElement | null = null;
		let warning: FieldWarning | null = null;
		// The objection stands in the field's own row and moves with every
		// keystroke; an empty field stays quiet and the required mark speaks.
		const showObjection = (): string | null => {
			const trimmed = name.trim();
			const objection =
				trimmed.length === 0 ? null : this.options.objection(trimmed);
			warning?.show(objection);
			return objection;
		};
		const submit = (): void => {
			if (name.trim().length === 0 || showObjection() !== null) {
				nameInput?.focus();
				return;
			}
			this.answered = {
				name: name.trim(),
				// Only a spelling the app can draw is worth keeping: anything else
				// stores nothing and the kind wears the stock icon.
				icon: knownIconId(icon.trim()) ? icon.trim() : '',
				description: description.trim(),
			};
			this.close();
		};
		const nameRow = new Setting(this.contentEl).setName(
			`${this.t('modal.kind.name')} *`,
		);
		nameRow.settingEl.addClass('snowflake-method-definition-setting');
		nameRow.addText((text) => {
			nameInput = text.inputEl;
			text.setValue(name).onChange((next) => {
				name = next;
				showObjection();
			});
			text.inputEl.addEventListener('keydown', (event) => {
				if (event.key === 'Enter' && !event.isComposing) {
					event.preventDefault();
					submit();
				}
			});
			// The dialog opens to be typed into, prefilled or not.
			window.setTimeout(() => {
				text.inputEl.focus();
				text.inputEl.select();
			}, 0);
		});
		warning = new FieldWarning(nameRow.settingEl, nameInput);
		showObjection();
		// The icon row shows what it will draw: the preview reads the field on
		// every change, so a name the app cannot draw shows as nothing before
		// the dialog is ever submitted.
		const iconRow = new Setting(this.contentEl)
			.setName(this.t('modal.kind.icon'))
			.setDesc(this.t('modal.kind.iconDescription'));
		iconRow.settingEl.addClass(
			'snowflake-method-definition-setting',
			'snowflake-method-kind-icon-row',
		);
		const preview = iconRow.controlEl.createSpan({
			cls: 'snowflake-method-kind-icon-preview',
			attr: { 'aria-hidden': 'true' },
		});
		const paint = (): void => {
			preview.empty();
			const trimmed = icon.trim();
			setIcon(preview, knownIconId(trimmed) ? trimmed : 'shapes');
		};
		iconRow.addText((text) => {
			text
				.setValue(icon)
				.setPlaceholder(this.t('modal.kind.iconPlaceholder'))
				.onChange((next) => {
					icon = next;
					paint();
				});
			this.iconSuggest = new IconSuggest(this.app, text.inputEl, (picked) => {
				icon = picked;
				text.setValue(picked);
				paint();
			});
		});
		paint();
		const descriptionRow = new Setting(this.contentEl).setName(
			this.t('modal.kind.description'),
		);
		descriptionRow.settingEl.addClass(
			'snowflake-method-definition-setting',
			'snowflake-method-definition-description',
		);
		descriptionRow.addTextArea((text) => {
			text
				.setValue(description)
				.setPlaceholder(this.t('form.description.placeholder'))
				.onChange((next) => {
					description = next;
				});
		});
		const actions = this.contentEl.createDiv({
			cls: 'snowflake-method-modal-actions',
		});
		const cancel = actions.createEl('button', {
			text: this.t('common.cancel'),
			attr: { type: 'button' },
		});
		cancel.addEventListener('click', () => this.close());
		const confirm = actions.createEl('button', {
			cls: 'mod-cta',
			text: this.options.submitLabel,
			attr: { type: 'button' },
		});
		confirm.addEventListener('click', submit);
		submitOnModEnter(this, submit);
	}

	onClose(): void {
		this.iconSuggest?.destroy();
		this.iconSuggest = null;
		this.contentEl.empty();
		this.onResolve(this.answered);
	}
}

export interface CustomFieldTemplateFormResult {
	name: string;
	description: string;
	fields: CustomField[];
}

/**
 * The one dialog every template write goes through: adding and editing carry
 * the field cards along, an export carries only a name and a sentence because
 * the fields are already in the form behind it.
 */
export function promptForCustomFieldTemplate(
	app: App,
	t: Translate,
	options: {
		title: string;
		submitLabel: string;
		initial?: { name: string; description: string };
		/** The rows to edit in the dialog, or null when it carries none. */
		rows: CustomField[] | null;
		/** What is wrong with a name right now; refuses submit while standing. */
		objection: (name: string) => string | null;
		/** A consequence worth saying that blocks nothing, replacing included. */
		advisory?: (name: string) => string | null;
	},
	/**
	 * For a caller that owns its dialogs and closes them as it goes: the
	 * dialog is handed over before it opens, and one closed from outside
	 * answers as a cancelled one does.
	 */
	keep?: <T extends Modal>(modal: T) => T,
): Promise<CustomFieldTemplateFormResult | null> {
	return new Promise((resolve) => {
		const modal = new CustomFieldTemplateModal(app, t, options, resolve);
		(keep === undefined ? modal : keep(modal)).open();
	});
}

class CustomFieldTemplateModal extends SnowflakeModal {
	private answered: CustomFieldTemplateFormResult | null = null;
	private readonly state: { rows: CustomField[]; touched: boolean };

	constructor(
		app: App,
		private readonly t: Translate,
		private readonly options: {
			title: string;
			submitLabel: string;
			initial?: { name: string; description: string };
			rows: CustomField[] | null;
			objection: (name: string) => string | null;
			advisory?: (name: string) => string | null;
		},
		private readonly onResolve: (
			result: CustomFieldTemplateFormResult | null,
		) => void,
	) {
		super(app);
		this.modalEl.addClass(DIALOG_CLASS);
		this.setTitle(options.title);
		this.modalEl.addClass(
			'snowflake-method-form-modal',
			'snowflake-method-definition-modal',
		);
		this.state = { rows: options.rows ?? [], touched: false };
	}

	onOpen(): void {
		this.contentEl.empty();
		this.contentEl.addClass('snowflake-method-definition-form');
		let name = this.options.initial?.name ?? '';
		let description = this.options.initial?.description ?? '';
		let nameInput: HTMLInputElement | null = null;
		let warning: FieldWarning | null = null;
		// The objection stands in the field's own row and moves with every
		// keystroke. With nothing wrong, the row may still have something worth
		// saying — an export about to replace a namesake — worn quietly.
		const showObjection = (): string | null => {
			const trimmed = name.trim();
			const objection =
				trimmed.length === 0 ? null : this.options.objection(trimmed);
			const advisory =
				objection !== null || trimmed.length === 0
					? null
					: (this.options.advisory?.(trimmed) ?? null);
			warning?.show(objection, advisory);
			return objection;
		};
		const submit = (): void => {
			if (name.trim().length === 0 || showObjection() !== null) {
				nameInput?.focus();
				return;
			}
			const collected =
				this.options.rows === null
					? { ok: true as const, fields: [] }
					: collectCustomFieldRows(this.t, this.state.rows);
			if (!collected.ok) return;
			this.answered = {
				name: name.trim(),
				description: description.trim(),
				fields: collected.fields,
			};
			this.close();
		};
		const nameRow = new Setting(this.contentEl).setName(
			`${this.t('modal.customFieldTemplate.name')} *`,
		);
		nameRow.settingEl.addClass('snowflake-method-definition-setting');
		nameRow.addText((text) => {
			nameInput = text.inputEl;
			text.setValue(name).onChange((next) => {
				name = next;
				showObjection();
			});
			text.inputEl.addEventListener('keydown', (event) => {
				if (event.key === 'Enter' && !event.isComposing) {
					event.preventDefault();
					submit();
				}
			});
			window.setTimeout(() => {
				text.inputEl.focus();
				text.inputEl.select();
			}, 0);
		});
		warning = new FieldWarning(nameRow.settingEl, nameInput);
		showObjection();
		const descriptionRow = new Setting(this.contentEl).setName(
			this.t('modal.customFieldTemplate.description'),
		);
		descriptionRow.settingEl.addClass(
			'snowflake-method-definition-setting',
			'snowflake-method-definition-description',
		);
		descriptionRow.addTextArea((text) => {
			text
				.setValue(description)
				.setPlaceholder(this.t('form.description.placeholder'))
				.onChange((next) => {
					description = next;
				});
		});
		if (this.options.rows !== null) {
			const editors = this.contentEl.createDiv({
				cls: 'snowflake-method-record-editors',
			});
			new CustomFieldsEditor({
				app: this.app,
				t: this.t,
				rows: this.state.rows,
				template: null,
				seedFromTemplate: false,
				touched: () => this.state.touched,
				markTouched: () => {
					this.state.touched = true;
				},
			}).attach(editors);
		}
		const actions = this.contentEl.createDiv({
			cls: 'snowflake-method-modal-actions',
		});
		const cancel = actions.createEl('button', {
			text: this.t('common.cancel'),
			attr: { type: 'button' },
		});
		cancel.addEventListener('click', () => this.close());
		const confirm = actions.createEl('button', {
			cls: 'mod-cta',
			text: this.options.submitLabel,
			attr: { type: 'button' },
		});
		confirm.addEventListener('click', submit);
		submitOnModEnter(this, submit);
	}

	onClose(): void {
		this.contentEl.empty();
		this.onResolve(this.answered);
	}
}

/** Asks whether one template may go; its note is trashed, nothing else moves. */
export function promptForTemplateDeletion(
	app: App,
	t: Translate,
	name: string,
): Promise<boolean> {
	return new Promise((resolve) => {
		new ConfirmTemplateDeletionModal(app, t, name, resolve).open();
	});
}

/**
 * Archiving is reversible, but it closes the project's views and takes the
 * project out of every list, so it asks once. The confirm button is a plain
 * call to action rather than a warning, because nothing is destroyed.
 */
class ConfirmArchiveProjectModal extends ConfirmModal {
	constructor(
		app: App,
		t: Translate,
		private readonly name: string,
		onResolve: (confirmed: boolean) => void,
	) {
		super(
			app,
			t,
			{ label: t('modal.archiveProject.confirm'), style: 'mod-cta' },
			onResolve,
		);
		this.setTitle(t('modal.archiveProject.title', { name }));
		this.modalEl.addClass('snowflake-method-delete-member-modal');
	}

	protected renderBody(body: HTMLElement): void {
		body.createEl('p', {
			text: this.t('modal.archiveProject.description', { name: this.name }),
		});
	}
}

class ConfirmTemplateDeletionModal extends ConfirmModal {
	constructor(
		app: App,
		t: Translate,
		private readonly name: string,
		onResolve: (confirmed: boolean) => void,
	) {
		super(app, t, { label: t('actions.delete'), style: 'mod-warning' }, onResolve);
		this.setTitle(t('modal.deleteTemplate.title', { name }));
		this.modalEl.addClass('snowflake-method-delete-member-modal');
	}

	protected renderBody(body: HTMLElement): void {
		body.createEl('p', {
			text: this.t('modal.deleteTemplate.description', { name: this.name }),
		});
	}
}

/**
 * What deleting a whole kind costs, read out before anything moves: how many
 * notes leave with the folder, and everything outside the kind still naming
 * one of them — the lists that will shorten, and the record lines that will
 * stay behind for the health check to report.
 */
export class ConfirmKindDeletionModal extends ConfirmModal {
	constructor(
		app: App,
		t: Translate,
		private readonly kindName: string,
		private readonly entityCount: number,
		private readonly usage: MemberUsage,
		onResolve: (confirmed: boolean) => void,
	) {
		super(app, t, { label: t('actions.delete'), style: 'mod-warning' }, onResolve);
		this.setTitle(t('modal.deleteKind.title', { name: kindName }));
		this.modalEl.addClass('snowflake-method-delete-member-modal');
	}

	protected renderBody(body: HTMLElement): void {
		body.createEl('p', {
			text: this.t('modal.deleteKind.description', {
				name: this.kindName,
				count: this.entityCount,
			}),
		});
		addNoteList(
			body,
			this.t('modal.deleteMember.needsDecision'),
			this.usage.needsDecision,
			true,
		);
		addNoteList(
			body,
			this.t('modal.deleteKind.listed', { name: this.kindName }),
			this.usage.listed,
			false,
		);
		addNoteList(body, this.t('modal.deleteMember.records'), this.usage.records, true);
	}
}

/**
 * The renumber question as both dialogs ask it: what it decides on the
 * left, the toggle at the right edge, on one line and nothing under it. The
 * naming form lays its rows out one way and the merge dialog another, so
 * this is drawn as its own row rather than as a settings row, to read the
 * same in each.
 */
export function toggleRow(
	container: HTMLElement,
	text: string,
	value: boolean,
	onChange: (value: boolean) => void,
): void {
	const row = container.createDiv({ cls: 'snowflake-method-renumber-row' });
	const label = row.createSpan({
		cls: 'snowflake-method-renumber-label',
		text,
	});
	const toggle = new ToggleComponent(row).setValue(value).onChange(onChange);
	// The words are part of the control, as a checkbox's label is: a click on
	// them is a click on the toggle, so it flips and says so once.
	label.addEventListener('click', () => {
		toggle.toggleEl.click();
	});
}

/**
 * A choice a dialog asks on one line, laid out as the yes or no above is:
 * what it decides on the left, the list at the right edge. Its own row and
 * not a settings row, which the app dresses as a card under a rule and
 * starts at its top.
 */
export function choiceRow<T extends string>(
	container: HTMLElement,
	text: string,
	options: readonly { value: T; label: string }[],
	value: T,
	onChange: (value: T) => void,
): void {
	const row = container.createDiv({ cls: 'snowflake-method-choice-row' });
	row.createSpan({ cls: 'snowflake-method-choice-label', text });
	const dropdown = new DropdownComponent(row);
	for (const option of options) dropdown.addOption(option.value, option.label);
	dropdown.setValue(value).onChange((picked) => {
		const known = options.find((option) => option.value === picked);
		if (known !== undefined) onChange(known.value);
	});
	// The words beside the list are its name, for a reader that sees only the list.
	dropdown.selectEl.setAttribute('aria-label', text);
}

/**
 * What the merge dialog opens with: the two names, how many later notes
 * carry a number the note going would leave a gap in, and the level-one
 * heading the note going opens with, where it has one, with whether that
 * heading still says the note's name.
 */
export interface SegmentMergePrompt {
	kept: string;
	removed: string;
	followers: number;
	heading?: { text: string; matches: boolean } | null;
}

/**
 * What the author settled on: whether the later numbered notes close up,
 * and whether the heading the note going opens with is left out. A delete
 * asks only the first.
 */
export interface SegmentMergeChoice {
	renumber: boolean;
	heading: boolean;
}

/**
 * Asks whether two manuscript notes should be joined, resolving to the
 * author's answer, or to null when they declined.
 *
 * A merge is the one manuscript action that takes a note away, and undoing it
 * means splitting again at a seam nothing records. Every other action here is
 * either reversible or asks for a name first; this asks for the same pause.
 */
export function confirmSegmentMerge(
	app: App,
	t: Translate,
	prompt: SegmentMergePrompt,
): Promise<SegmentMergeChoice | null> {
	return new Promise((resolve) => {
		const heading = prompt.heading ?? null;
		new ConfirmSegmentRemovalModal(
			app,
			t,
			{
				title: t('modal.mergeSegments.title'),
				question: t('modal.mergeSegments.question', {
					removed: prompt.removed,
					kept: prompt.kept,
				}),
				consequence: t('modal.mergeSegments.consequence'),
				confirm: t('actions.merge'),
				followers: prompt.followers,
				// The rename form's own rule: a heading that still says the
				// note's name is the one the note was made with, and goes
				// unless the author keeps it. One they wrote stays unless
				// they say otherwise, and is shown so they can tell.
				...(heading === null
					? {}
					: {
							heading: {
								label: heading.matches
									? t('manuscript.mergeDropHeading', { removed: prompt.removed })
									: t('manuscript.mergeDropOtherHeading', { heading: heading.text }),
								on: heading.matches,
							},
						}),
			},
			resolve,
		).open();
	});
}

/**
 * What the delete dialog opens with: the note's name, and how many later
 * notes carry a number the note going would leave a gap in.
 */
export interface SegmentDeletePrompt {
	name: string;
	followers: number;
}

/**
 * Asks whether a manuscript note should be deleted, resolving to the
 * author's answer, or to null when they declined. The same dialog the
 * merge asks with, since both take a note out of the book and both leave
 * the numbers after it a gap to close.
 */
export function confirmSegmentDelete(
	app: App,
	t: Translate,
	prompt: SegmentDeletePrompt,
): Promise<SegmentMergeChoice | null> {
	return new Promise((resolve) => {
		new ConfirmSegmentRemovalModal(
			app,
			t,
			{
				title: t('modal.deleteSegment.title'),
				question: t('modal.deleteSegment.question', { name: prompt.name }),
				consequence: t('modal.deleteSegment.consequence'),
				confirm: t('actions.delete'),
				followers: prompt.followers,
			},
			resolve,
		).open();
	});
}

/**
 * The words one of the two dialogs asks with, the notes its switch would
 * move, and, for a merge of a note that opens with a heading, the switch
 * that leaves the heading out.
 */
interface SegmentRemovalWords {
	title: string;
	question: string;
	consequence: string;
	confirm: string;
	followers: number;
	heading?: { label: string; on: boolean };
}

/**
 * Built to the shape of Obsidian's own delete prompt — the question and its
 * consequence as two paragraphs, and the buttons in a `modal-button-container`
 * below the content rather than inside it, cancel plain and the destructive one
 * red. An author being asked whether to throw a note away should be looking at
 * the dialog they already know, not at this plugin's idea of one.
 */
class ConfirmSegmentRemovalModal extends SnowflakeModal {
	private confirmed = false;
	private renumber = true;
	private heading: boolean;
	private buttons: HTMLElement | null = null;

	constructor(
		app: App,
		private readonly t: Translate,
		private readonly prompt: SegmentRemovalWords,
		private readonly onResolve: (choice: SegmentMergeChoice | null) => void,
	) {
		super(app);
		this.heading = prompt.heading?.on ?? false;
		this.modalEl.addClass(DIALOG_CLASS);
		this.setTitle(prompt.title);
		this.modalEl.addClass('snowflake-method-merge-segments-modal');
	}

	onOpen(): void {
		this.contentEl.empty();
		this.contentEl.createEl('p', {
			// A note is named after a file and can be as long as one, so it wraps
			// the way Obsidian wraps a filename rather than widening the dialog.
			cls: 'u-break-word',
			text: this.prompt.question,
		});
		this.contentEl.createEl('p', {
			text: this.prompt.consequence,
		});
		// About the text being joined, so it stands ahead of the row about
		// the notes after it, as the naming form orders its own two.
		const heading = this.prompt.heading;
		if (heading !== undefined) {
			toggleRow(this.contentEl, heading.label, this.heading, (value) => {
				this.heading = value;
			});
		}
		// The mirror of the naming form's toggle: a numbered note going leaves
		// a gap in the count, and the notes after it can close it. Shown only
		// when there are such notes, so the plain merge stays the plain dialog.
		if (this.prompt.followers > 0) {
			toggleRow(
				this.contentEl,
				this.t('manuscript.renumberFollowersDown', {
					count: this.prompt.followers,
				}),
				this.renumber,
				(value) => {
					this.renumber = value;
				},
			);
		}

		const buttons = this.modalEl.createDiv({ cls: 'modal-button-container' });
		this.buttons = buttons;
		const cancel = buttons.createEl('button', {
			cls: 'mod-cancel',
			text: this.t('common.cancel'),
			attr: { type: 'button' },
		});
		cancel.addEventListener('click', () => {
			this.close();
		});
		const merge = buttons.createEl('button', {
			cls: 'mod-cta mod-destructive',
			text: this.prompt.confirm,
			attr: { type: 'button' },
		});
		merge.addEventListener('click', () => {
			this.confirmed = true;
			this.close();
		});
		// Where Obsidian puts it on its own delete prompt, so Return answers this
		// dialog the way it answers that one. Left on cancel it draws a ring round
		// the button nobody is looking at. Deferred because opening a modal moves
		// the focus to the first thing in it once this method has returned, which
		// would undo a call made here.
		this.contentEl.win.setTimeout(() => {
			merge.focus();
		}, 0);
	}

	onClose(): void {
		this.contentEl.empty();
		// The buttons hang off the modal rather than off its content, so emptying
		// the content leaves them behind.
		this.buttons?.remove();
		this.buttons = null;
		// Resolves however the modal closed -- button, Escape, or the title bar --
		// so the caller is never left waiting on a dialog the author dismissed.
		this.onResolve(
			this.confirmed
				? {
						renumber: this.renumber && this.prompt.followers > 0,
						heading: this.heading && this.prompt.heading !== undefined,
					}
				: null,
		);
	}
}

/**
 * Asked before the section markers lose their guard in every note at once,
 * from the settings switch and the palette's toggle alike. Turning the guard
 * back on asks nothing.
 */
class ConfirmBoundaryProtectionOffModal extends ConfirmModal {
	constructor(app: App, t: Translate, onResolve: (confirmed: boolean) => void) {
		super(
			app,
			t,
			{ label: t('modal.boundaryProtectionOff.confirm'), style: 'mod-warning' },
			onResolve,
		);
		this.setTitle(t('modal.boundaryProtectionOff.title'));
		this.modalEl.addClass('snowflake-method-delete-member-modal');
	}

	protected renderBody(body: HTMLElement): void {
		body.createEl('p', { text: this.t('modal.boundaryProtectionOff.description') });
	}
}

export function confirmBoundaryProtectionOff(app: App, t: Translate): Promise<boolean> {
	return new Promise((resolve) => {
		new ConfirmBoundaryProtectionOffModal(app, t, resolve).open();
	});
}

/**
 * Asked before the local API's access token is made anew: every program
 * that was given the old one is turned away from that moment, and only the
 * author can give them the new one.
 */
class ConfirmLocalApiTokenModal extends ConfirmModal {
	constructor(app: App, t: Translate, onResolve: (confirmed: boolean) => void) {
		super(app, t, { label: t('modal.localApiToken.confirm'), style: 'mod-warning' }, onResolve);
		this.setTitle(t('modal.localApiToken.title'));
		this.modalEl.addClass('snowflake-method-delete-member-modal');
	}

	protected renderBody(body: HTMLElement): void {
		body.createEl('p', { text: this.t('modal.localApiToken.description') });
	}
}

export function confirmLocalApiToken(app: App, t: Translate): Promise<boolean> {
	return new Promise((resolve) => {
		new ConfirmLocalApiTokenModal(app, t, resolve).open();
	});
}

/**
 * Asked before a step's unsaved words on the dashboard are let go: a box
 * there can hold a page or more, and the button that drops them stands
 * between the two that keep them.
 */
class ConfirmDraftDiscardModal extends ConfirmModal {
	constructor(app: App, t: Translate, onResolve: (confirmed: boolean) => void) {
		super(app, t, { label: t('modal.discardDraft.confirm'), style: 'mod-warning' }, onResolve);
		this.setTitle(t('modal.discardDraft.title'));
		this.modalEl.addClass('snowflake-method-delete-member-modal');
	}

	protected renderBody(body: HTMLElement): void {
		body.createEl('p', { text: this.t('modal.discardDraft.description') });
	}
}

export function confirmDraftDiscard(app: App, t: Translate): Promise<boolean> {
	return new Promise((resolve) => {
		new ConfirmDraftDiscardModal(app, t, resolve).open();
	});
}

export class ManagedBoundaryUnlockModal extends SnowflakeModal {
	constructor(
		app: App,
		private readonly t: Translate,
		private readonly onConfirm: () => void,
	) {
		super(app);
		this.modalEl.addClass(DIALOG_CLASS);
		this.setTitle(t('editor.managedSection.unlockConfirmTitle'));
		// The confirm dialogs' own look, which the turn-off question beside it wears.
		this.modalEl.addClass('snowflake-method-delete-member-modal');
	}

	onOpen(): void {
		this.contentEl.empty();
		this.contentEl.createEl('p', {
			text: this.t('editor.managedSection.unlockConfirmDescription'),
		});
		const actions = this.contentEl.createDiv({
			cls: 'snowflake-method-modal-actions',
		});
		const cancel = actions.createEl('button', {
			text: this.t('common.cancel'),
			attr: { type: 'button' },
		});
		cancel.addEventListener('click', () => this.close());
		const unlock = actions.createEl('button', {
			cls: 'mod-warning',
			text: this.t('editor.managedSection.unlockConfirmAction'),
			attr: { type: 'button' },
		});
		unlock.addEventListener('click', () => {
			this.onConfirm();
			this.close();
		});
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

/** Everything a session needs to begin, settled before it does. */
export interface StartSessionRequest {
	type: WritingSessionType;
	writingMode: WritingMode;
}

/**
 * A row in a session dialog, worn the way every other form the plugin opens
 * wears its rows: the label above the field it names, both spanning the
 * dialog. The session dialogs used Obsidian's own side-by-side layout and read
 * as somebody else's forms next to the rest.
 */
function sessionRow(parent: HTMLElement, name: string, desc?: string): Setting {
	const setting = new Setting(parent).setName(name);
	if (desc !== undefined) setting.setDesc(desc);
	setting.settingEl.addClass('snowflake-method-definition-setting');
	return setting;
}

/** A day's targets: one per scope, and which of them is being aimed at. */
export interface DailyWordGoals {
	project: number;
	manuscript: number;
	scope: WritingSessionScope;
}

/**
 * The daily word goals the goal widget measures against. Two targets rather
 * than one, because the project and the manuscript are two different day's
 * work, and a third field saying which is the one being aimed at -- so that
 * changing what the charts are showing never moves the target.
 */
export class DailyWordGoalModal extends SnowflakeFormModal<DailyWordGoals> {
	private readonly fields = new Map<WritingSessionScope, HTMLInputElement>();
	private aimedAt: WritingSessionScope;

	constructor(
		app: App,
		t: Translate,
		private readonly current: DailyWordGoals,
		onSubmit: SubmitHandler<DailyWordGoals>,
	) {
		super(app, t, t('modal.dailyGoal.title'), onSubmit, 'common.save');
		this.aimedAt = current.scope;
		this.modalEl.addClass(
			'snowflake-method-session-modal',
			'snowflake-method-definition-modal',
		);
	}

	protected buildForm(): void {
		this.contentEl.addClass('snowflake-method-definition-form');
		// Not the stacked rows the other forms use: a number does not need a
		// field the width of the dialog, and the box reads better beside the
		// name it answers to than underneath it.
		for (const scope of WRITING_SESSION_SCOPES) {
			new Setting(this.contentEl)
				.setName(this.t(`modal.dailyGoal.words.${scope}`))
				.setDesc(this.t(`modal.dailyGoal.desc.${scope}`))
				.addText((text) => {
					text.inputEl.type = 'number';
					text.inputEl.min = `${SESSION_LIMITS.dailyWordGoal.min}`;
					text.inputEl.max = `${SESSION_LIMITS.dailyWordGoal.max}`;
					text.setValue(`${this.current[scope]}`);
					this.fields.set(scope, text.inputEl);
				});
		}
		new Setting(this.contentEl)
			.setName(this.t('modal.dailyGoal.scope'))
			.setDesc(this.t('modal.dailyGoal.scope.desc'))
			.addDropdown((dropdown) => {
				for (const scope of WRITING_SESSION_SCOPES) {
					dropdown.addOption(scope, this.t(`session.scope.${scope}`));
				}
				dropdown.setValue(this.aimedAt).onChange((value) => {
					if ((WRITING_SESSION_SCOPES as readonly string[]).includes(value)) {
						this.aimedAt = value as WritingSessionScope;
					}
				});
			});
	}

	protected collectValue(): DailyWordGoals | null {
		const read = (scope: WritingSessionScope): number =>
			clampSessionValue(
				'dailyWordGoal',
				wholeNumber(this.fields.get(scope)?.value) ?? this.current[scope],
			);
		return {
			project: read("project"),
			manuscript: read("manuscript"),
			scope: this.aimedAt,
		};
	}
}

/**
 * The clock a session starts on. Which lengths it asks for follows the clock
 * itself: a pomodoro alternates two of them, a countdown has one, and a
 * stopwatch runs until it is stopped -- so its length is an expectation for
 * the ring to close over rather than a limit on the sitting.
 */
export class SessionSetupModal extends SnowflakeFormModal<SessionSetup> {
	private sessionType: WritingSessionType;
	private writingMode: WritingMode;
	private countdownEl: HTMLInputElement | null = null;
	private workEl: HTMLInputElement | null = null;
	private breakEl: HTMLInputElement | null = null;
	private expectedEl: HTMLInputElement | null = null;
	private autoRepeat: boolean;
	private readonly lengthRows = new Map<WritingSessionType, HTMLElement[]>();

	constructor(
		app: App,
		t: Translate,
		private readonly current: SessionSetup,
		onSubmit: SubmitHandler<SessionSetup>,
		// Setting the clock and starting on it ask exactly the same questions,
		// so they are one dialog and differ only in what its button says.
		submitKey = 'common.save',
	) {
		super(app, t, t('modal.sessionSetup.title'), onSubmit, submitKey);
		this.sessionType = current.type;
		this.writingMode = current.writingMode;
		this.autoRepeat = current.pomodoroAutoRepeat;
		this.modalEl.addClass(
			'snowflake-method-session-modal',
			'snowflake-method-definition-modal',
		);
	}

	protected buildForm(): void {
		this.contentEl.addClass('snowflake-method-definition-form');
		sessionRow(this.contentEl, this.t('modal.sessionSetup.type')).addDropdown(
			(dropdown) => {
				for (const type of WRITING_SESSION_TYPES) {
					dropdown.addOption(type, this.t(`session.type.${type}`));
				}
				dropdown.setValue(this.sessionType).onChange((value) => {
					if ((WRITING_SESSION_TYPES as readonly string[]).includes(value)) {
						this.sessionType = value as WritingSessionType;
						this.showLengths();
					}
				});
			},
		);
		sessionRow(this.contentEl, this.t('modal.sessionSetup.stage')).addDropdown(
			(dropdown) => {
				for (const mode of WRITING_MODES) {
					dropdown.addOption(mode, this.t(`session.mode.${mode}`));
				}
				dropdown.setValue(this.writingMode).onChange((value) => {
					if ((WRITING_MODES as readonly string[]).includes(value)) {
						this.writingMode = value as WritingMode;
					}
				});
			},
		);
		this.lengthRows.set('pomodoro', [
			this.minutes(
				'modal.sessionSetup.focus',
				this.current.pomodoroWorkMinutes,
				'pomodoroWorkMinutes',
				(input) => {
					this.workEl = input;
				},
			),
			this.minutes(
				'modal.sessionSetup.break',
				this.current.pomodoroBreakMinutes,
				'pomodoroBreakMinutes',
				(input) => {
					this.breakEl = input;
				},
			),
			// Whether the breaks keep coming round, which is a question only a
			// pomodoro has and so belongs beside its two lengths. Not the
			// stacked row the fields above use: a switch is not a field the
			// width of the dialog, and reads better beside the name it answers
			// to than underneath it.
			new Setting(this.contentEl)
				.setName(this.t('modal.sessionSetup.repeat'))
				.addToggle((toggle) => {
					toggle.setValue(this.autoRepeat).onChange((value) => {
						this.autoRepeat = value;
					});
				}).settingEl,
		]);
		this.lengthRows.set('countdown', [
			this.minutes(
				'modal.sessionSetup.focus',
				this.current.countdownMinutes,
				'countdownMinutes',
				(input) => {
					this.countdownEl = input;
				},
			),
		]);
		this.lengthRows.set('stopwatch', [
			this.minutes(
				'modal.sessionSetup.expected',
				this.current.stopwatchExpectedMinutes,
				'stopwatchExpectedMinutes',
				(input) => {
					this.expectedEl = input;
				},
				this.t('modal.sessionSetup.expectedDesc'),
			),
		]);
		this.showLengths();
	}

	private minutes(
		key: string,
		value: number,
		limit: SessionLimit,
		keep: (input: HTMLInputElement) => void,
		desc?: string,
	): HTMLElement {
		// The field wears the same bounds the loader holds the value to, so
		// what the dialog accepts is what the next launch keeps.
		const range = SESSION_LIMITS[limit];
		const setting = sessionRow(this.contentEl, this.t(key), desc).addText(
			(text) => {
				text.inputEl.type = 'number';
				text.inputEl.min = `${range.min}`;
				text.inputEl.max = `${range.max}`;
				text.setValue(`${value}`);
				keep(text.inputEl);
			},
		);
		return setting.settingEl;
	}

	/** Only the chosen clock's own lengths stand; the rest step aside. */
	private showLengths(): void {
		for (const [type, rows] of this.lengthRows) {
			for (const row of rows) row.toggle(type === this.sessionType);
		}
	}

	protected collectValue(): SessionSetup {
		return {
			type: this.sessionType,
			countdownMinutes: clampSessionValue(
				'countdownMinutes',
				positiveInteger(this.countdownEl?.value) ??
					this.current.countdownMinutes,
			),
			pomodoroWorkMinutes: clampSessionValue(
				'pomodoroWorkMinutes',
				positiveInteger(this.workEl?.value) ??
					this.current.pomodoroWorkMinutes,
			),
			pomodoroBreakMinutes: clampSessionValue(
				'pomodoroBreakMinutes',
				positiveInteger(this.breakEl?.value) ??
					this.current.pomodoroBreakMinutes,
			),
			pomodoroAutoRepeat: this.autoRepeat,
			stopwatchExpectedMinutes: clampSessionValue(
				'stopwatchExpectedMinutes',
				wholeNumber(this.expectedEl?.value) ??
					this.current.stopwatchExpectedMinutes,
			),
			writingMode: this.writingMode,
			// The session goals are not this dialog's to ask about; they carry
			// through untouched rather than being cleared by their absence.
		};
	}
}

/** A whole number at or above zero, or null: zero turns a goal off. */
function wholeNumber(value: string | undefined): number | null {
	if (value === undefined || value.trim().length === 0) return null;
	const parsed = Number(value);
	return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

/** A whole positive number, or null: a blank goal field is no condition. */
function positiveInteger(value: string | undefined): number | null {
	if (value === undefined || value.trim().length === 0) return null;
	const parsed = Number(value);
	return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export interface HighlightRuleFormResult {
	name: string;
	kind: HighlightRuleKind;
	patterns: string[];
	decoration: HighlightDecoration;
	color: string | null;
}

/**
 * Asks what a custom highlight rule matches and how it dresses: on create
 * with a kind still to choose, on edit with the kind standing -- patterns
 * keep their meaning, so a rule never changes language mid-life. Resolves
 * to the answers, or to null however the dialog was dismissed.
 */
export function promptForHighlightRule(
	app: App,
	t: Translate,
	options: {
		title: string;
		submitLabel: string;
		initial?: CustomHighlightRule;
	},
): Promise<HighlightRuleFormResult | null> {
	return new Promise((resolve) => {
		new HighlightRuleModal(app, t, options, resolve).open();
	});
}

/** The line numbers of regex patterns that will not compile, one-based. */
function brokenPatternLines(kind: HighlightRuleKind, text: string): number[] {
	if (kind !== 'regex') return [];
	const lines: number[] = [];
	text.split(/\r?\n/u).forEach((line, at) => {
		const source = line.trim();
		if (source.length === 0) return;
		try {
			void new RegExp(source, 'gu');
		} catch {
			lines.push(at + 1);
		}
	});
	return lines;
}

class HighlightRuleModal extends SnowflakeModal {
	private answered: HighlightRuleFormResult | null = null;

	constructor(
		app: App,
		private readonly t: Translate,
		private readonly options: {
			title: string;
			submitLabel: string;
			initial?: CustomHighlightRule;
		},
		private readonly onResolve: (result: HighlightRuleFormResult | null) => void,
	) {
		super(app);
		this.modalEl.addClass(DIALOG_CLASS);
		this.setTitle(options.title);
		// The compact form's own cloth, the highlight options dialog's twin:
		// stacked names in the form's face, no dividers, and the controls
		// stretched to one shared width.
		this.modalEl.addClass('snowflake-method-compact-form-modal');
	}

	onOpen(): void {
		this.contentEl.empty();
		this.contentEl.addClass('snowflake-method-project-form');
		const initial = this.options.initial;
		let name = initial?.name ?? '';
		let kind: HighlightRuleKind = initial?.kind ?? 'literal';
		let patternText = (initial?.patterns ?? []).join('\n');
		let decoration: HighlightDecoration = initial?.decoration ?? 'background';
		let color = initial?.color ?? null;
		let nameInput: HTMLInputElement | null = null;
		let patternWarning: FieldWarning | null = null;
		const kindLabel = (of: HighlightRuleKind): string =>
			this.t(
				of === 'literal'
					? 'settings.customMatching.kindLiteral'
					: 'settings.customMatching.kindRegex',
			);
		// A pattern that will not compile is named by its line and blocks the
		// submit; a literal rule has nothing to object to.
		const showObjection = (): string | null => {
			const broken = brokenPatternLines(kind, patternText);
			const objection =
				broken.length === 0
					? null
					: this.t('modal.highlightRule.patternInvalid', {
							line: String(broken[0] ?? 1),
						});
			patternWarning?.show(objection);
			return objection;
		};
		const submit = (): void => {
			if (name.trim().length === 0) {
				nameInput?.focus();
				return;
			}
			if (showObjection() !== null) return;
			const patterns = patternText
				.split(/\r?\n/u)
				.map((line) => line.trim())
				.filter((line) => line.length > 0);
			this.answered = {
				name: name.trim(),
				kind,
				patterns,
				decoration,
				color,
			};
			this.close();
		};
		const nameRow = new Setting(this.contentEl).setName(
			`${this.t('modal.highlightRule.name')} *`,
		);
		nameRow.addText((text) => {
			nameInput = text.inputEl;
			text.setValue(name).onChange((next) => {
				name = next;
			});
			text.inputEl.addEventListener('keydown', (event) => {
				if (event.key === 'Enter' && !event.isComposing) {
					event.preventDefault();
					submit();
				}
			});
			window.setTimeout(() => {
				text.inputEl.focus();
				text.inputEl.select();
			}, 0);
		});
		const kindRow = new Setting(this.contentEl).setName(
			this.t('modal.highlightRule.kind'),
		);
		if (initial === undefined) {
			kindRow.addDropdown((dropdown) => {
				dropdown
					.addOption('literal', kindLabel('literal'))
					.addOption('regex', kindLabel('regex'))
					.setValue(kind)
					.onChange((next) => {
						kind = next === 'regex' ? 'regex' : 'literal';
						showObjection();
					});
			});
		} else {
			// Locked on edit: patterns keep the meaning they were written in.
			kindRow.controlEl.createSpan({
				cls: 'snowflake-method-rule-kind-fixed',
				text: kindLabel(kind),
			});
		}
		// The placeholder already says one per line, so the row carries no
		// description of its own.
		const patternsRow = new Setting(this.contentEl).setName(
			this.t('modal.highlightRule.patterns'),
		);
		patternsRow.addTextArea((text) => {
			text
				.setValue(patternText)
				.setPlaceholder(this.t('modal.highlightRule.patternsPlaceholder'))
				.onChange((next) => {
					patternText = next;
					showObjection();
				});
		});
		patternWarning = new FieldWarning(patternsRow.settingEl, null);
		showObjection();
		// Style and color share the row: the decoration list on the left and,
		// at its end, the chip the manuscript ground is picked with. A rule
		// that never picked a color stores null and dresses in the accent;
		// the chip shows the spectrum until a color is chosen.
		const styleRow = new Setting(this.contentEl).setName(
			this.t('modal.highlightRule.decoration'),
		);
		styleRow.settingEl.addClass('snowflake-method-rule-style');
		styleRow.addDropdown((dropdown) => {
			for (const option of HIGHLIGHT_DECORATIONS) {
				dropdown.addOption(
					option,
					this.t(`modal.highlightRule.decoration.${option}`),
				);
			}
			dropdown.setValue(decoration).onChange((next) => {
				decoration = (
					HIGHLIGHT_DECORATIONS as readonly string[]
				).includes(next)
					? (next as HighlightDecoration)
					: 'background';
			});
		});
		let colorControl: { sync(next: string): void } | null = null;
		colorControl = addColorChip(styleRow, {
			value: color ?? '',
			label: this.t('modal.highlightRule.color'),
			onPick: (value) => {
				color = value.length > 0 ? value : null;
				colorControl?.sync(value);
			},
		});
		const actions = this.contentEl.createDiv({
			cls: 'snowflake-method-modal-actions',
		});
		const cancel = actions.createEl('button', {
			text: this.t('common.cancel'),
			attr: { type: 'button' },
		});
		cancel.addEventListener('click', () => this.close());
		const confirm = actions.createEl('button', {
			cls: 'mod-cta',
			text: this.options.submitLabel,
			attr: { type: 'button' },
		});
		confirm.addEventListener('click', submit);
		submitOnModEnter(this, submit);
	}

	onClose(): void {
		this.contentEl.empty();
		this.onResolve(this.answered);
	}
}

/** Asks whether one highlight rule should go, true only if the author said so. */
export function confirmHighlightRuleDeletion(
	app: App,
	t: Translate,
	ruleName: string,
): Promise<boolean> {
	return new Promise((resolve) => {
		new ConfirmHighlightRuleDeletionModal(app, t, ruleName, resolve).open();
	});
}

class ConfirmHighlightRuleDeletionModal extends ConfirmModal {
	constructor(
		app: App,
		t: Translate,
		private readonly ruleName: string,
		onResolve: (confirmed: boolean) => void,
	) {
		super(app, t, { label: t('actions.delete'), style: 'mod-warning' }, onResolve);
		this.setTitle(t('modal.highlightRule.deleteTitle', { name: ruleName }));
	}

	protected renderBody(body: HTMLElement): void {
		body.createEl('p', {
			text: this.t('modal.highlightRule.deleteBody', { name: this.ruleName }),
		});
	}
}

export interface ChapterNumberRuleFormResult {
	kind: ChapterRuleKind;
	text: string;
	/** A regex rule's first number, written out; empty for none, and for a format rule. */
	seed: string;
}

/**
 * Asks how a custom numbering rule is written: on create with a kind still
 * to choose -- a format, or a regular expression -- and on edit with the
 * kind standing, so a rule never changes language mid-life. Each kind has
 * fields of its own, examples in their descriptions, and the dialog refuses
 * a format with no placeholder and an expression that does not compile.
 * Resolves to the answers, or to null however the dialog was dismissed.
 */
export function promptForChapterNumberRule(
	app: App,
	t: Translate,
	options: {
		title: string;
		submitLabel: string;
		initial?: ChapterNumberRule;
	},
): Promise<ChapterNumberRuleFormResult | null> {
	return new Promise((resolve) => {
		new ChapterNumberRuleModal(app, t, options, resolve).open();
	});
}

/** A description of several lines, each on a line of its own. */
function describeLines(setting: Setting, text: string): void {
	for (const [at, line] of text.split('\n').entries()) {
		if (at > 0) setting.descEl.createEl('br');
		setting.descEl.appendText(line);
	}
}

class ChapterNumberRuleModal extends SnowflakeModal {
	private answered: ChapterNumberRuleFormResult | null = null;

	constructor(
		app: App,
		private readonly t: Translate,
		private readonly options: {
			title: string;
			submitLabel: string;
			initial?: ChapterNumberRule;
		},
		private readonly onResolve: (
			result: ChapterNumberRuleFormResult | null,
		) => void,
	) {
		super(app);
		this.modalEl.addClass(DIALOG_CLASS);
		this.setTitle(options.title);
		// The highlight rule dialog's own cloth: stacked names, no dividers,
		// the controls stretched to one shared width.
		this.modalEl.addClass('snowflake-method-compact-form-modal');
	}

	onOpen(): void {
		this.contentEl.empty();
		this.contentEl.addClass('snowflake-method-project-form');
		const initial = this.options.initial;
		let kind: ChapterRuleKind = initial?.kind ?? 'format';
		// Each kind keeps its own text, so a rule half-written in one
		// language survives a look at the other.
		let formatText = initial?.kind === 'format' ? initial.text : '';
		let patternText = initial?.kind === 'regex' ? initial.text : '';
		let seed = initial?.seed ?? '';
		const inputs: Partial<Record<ChapterRuleKind, HTMLInputElement>> = {};
		const warnings: Partial<Record<ChapterRuleKind, FieldWarning>> = {};
		const rows: Partial<Record<ChapterRuleKind, Setting[]>> = {};
		const kindLabel = (of: ChapterRuleKind): string =>
			this.t(
				of === 'format'
					? 'settings.chapterNumberRules.kindFormat'
					: 'settings.chapterNumberRules.kindRegex',
			);
		const textOf = (): string =>
			(kind === 'format' ? formatText : patternText).trim();
		// The field in hand objects to what cannot be used -- a format with
		// no placeholder, an expression that does not compile -- and blocks
		// the submit. A field still empty is not wrong yet, only unwritten.
		const showObjection = (): string | null => {
			const text = textOf();
			const problem = text.length === 0 ? null : chapterRuleProblem(kind, text);
			const objection =
				problem === null
					? null
					: this.t(
							problem === 'format'
								? 'modal.chapterNumberRule.formatInvalid'
								: 'modal.chapterNumberRule.patternInvalid',
						);
			warnings[kind]?.show(objection);
			return objection;
		};
		const showKind = (): void => {
			for (const of of CHAPTER_RULE_KINDS) {
				for (const row of rows[of] ?? []) row.settingEl.toggle(of === kind);
			}
			showObjection();
		};
		const submit = (): void => {
			const text = textOf();
			if (text.length === 0) {
				inputs[kind]?.focus();
				return;
			}
			if (showObjection() !== null) return;
			this.answered = {
				kind,
				text,
				seed: kind === 'regex' ? seed.trim() : '',
			};
			this.close();
		};
		const submitOnEnter = (input: HTMLInputElement): void => {
			input.addEventListener('keydown', (event) => {
				if (event.isComposing || event.key !== 'Enter') return;
				event.preventDefault();
				submit();
			});
		};
		const kindRow = new Setting(this.contentEl).setName(
			this.t('modal.chapterNumberRule.kind'),
		);
		if (initial === undefined) {
			kindRow.addDropdown((dropdown) => {
				dropdown
					.addOption('format', kindLabel('format'))
					.addOption('regex', kindLabel('regex'))
					.setValue(kind)
					.onChange((next) => {
						kind = next === 'regex' ? 'regex' : 'format';
						showKind();
						inputs[kind]?.focus();
					});
			});
		} else {
			// Locked on edit: the text keeps the language it was written in.
			kindRow.controlEl.createSpan({
				cls: 'snowflake-method-rule-kind-fixed',
				text: kindLabel(kind),
			});
		}
		const formatRow = new Setting(this.contentEl).setName(
			this.t('modal.chapterNumberRule.format'),
		);
		describeLines(formatRow, this.t('modal.chapterNumberRule.formatDesc'));
		formatRow.addText((text) => {
			inputs.format = text.inputEl;
			text
				.setValue(formatText)
				.setPlaceholder('Chapter {nnnn}')
				.onChange((next) => {
					formatText = next;
					showObjection();
				});
			submitOnEnter(text.inputEl);
		});
		warnings.format = new FieldWarning(formatRow.settingEl, inputs.format ?? null);
		rows.format = [formatRow];
		const patternRow = new Setting(this.contentEl).setName(
			this.t('modal.chapterNumberRule.pattern'),
		);
		describeLines(patternRow, this.t('modal.chapterNumberRule.patternDesc'));
		patternRow.addText((text) => {
			inputs.regex = text.inputEl;
			text
				.setValue(patternText)
				.setPlaceholder('^Chapter\\s*(?!0000)\\d{4}\\s+.+$')
				.onChange((next) => {
					patternText = next;
					showObjection();
				});
			submitOnEnter(text.inputEl);
		});
		warnings.regex = new FieldWarning(patternRow.settingEl, inputs.regex ?? null);
		const seedRow = new Setting(this.contentEl).setName(
			this.t('modal.chapterNumberRule.seed'),
		);
		describeLines(seedRow, this.t('modal.chapterNumberRule.seedDesc'));
		seedRow.addText((text) => {
			text
				.setValue(seed)
				.setPlaceholder('Chapter 0001')
				.onChange((next) => {
					seed = next;
				});
			submitOnEnter(text.inputEl);
		});
		rows.regex = [patternRow, seedRow];
		showKind();
		window.setTimeout(() => {
			inputs[kind]?.focus();
		}, 0);
		const actions = this.contentEl.createDiv({
			cls: 'snowflake-method-modal-actions',
		});
		const cancel = actions.createEl('button', {
			text: this.t('common.cancel'),
			attr: { type: 'button' },
		});
		cancel.addEventListener('click', () => this.close());
		const confirm = actions.createEl('button', {
			cls: 'mod-cta',
			text: this.options.submitLabel,
			attr: { type: 'button' },
		});
		confirm.addEventListener('click', submit);
		submitOnModEnter(this, submit);
	}

	onClose(): void {
		this.contentEl.empty();
		this.onResolve(this.answered);
	}
}

/** Asks whether one numbering rule should go, true only if the author said so. */
export function confirmChapterNumberRuleDeletion(
	app: App,
	t: Translate,
	ruleName: string,
): Promise<boolean> {
	return new Promise((resolve) => {
		new ConfirmChapterNumberRuleDeletionModal(app, t, ruleName, resolve).open();
	});
}

class ConfirmChapterNumberRuleDeletionModal extends ConfirmModal {
	constructor(
		app: App,
		t: Translate,
		private readonly ruleName: string,
		onResolve: (confirmed: boolean) => void,
	) {
		super(app, t, { label: t('actions.delete'), style: 'mod-warning' }, onResolve);
		this.setTitle(t('modal.chapterNumberRule.deleteTitle', { name: ruleName }));
	}

	protected renderBody(body: HTMLElement): void {
		body.createEl('p', {
			text: this.t('modal.chapterNumberRule.deleteBody', {
				name: this.ruleName,
			}),
		});
	}
}

/**
 * Asks whether an export may write over the files already standing at its
 * paths, naming them, and whether the images an earlier export left that
 * this one does not write may go to the trash, naming those. Either list
 * may be empty, and not both. Closing any other way is a refusal, and a
 * refusal writes nothing and takes nothing away.
 */
class ConfirmExportReplaceModal extends ConfirmModal {
	constructor(
		app: App,
		t: Translate,
		private readonly paths: readonly string[],
		private readonly leftover: readonly string[],
		onResolve: (confirmed: boolean) => void,
	) {
		super(
			app,
			t,
			{ label: t('modal.exportReplace.confirm'), style: 'mod-warning' },
			onResolve,
		);
		this.setTitle(t('modal.exportReplace.title'));
	}

	protected renderBody(body: HTMLElement): void {
		const { paths, leftover } = this;
		if (paths.length > 0) this.renderPaths(body, 'modal.exportReplace.question', paths);
		if (leftover.length > 0) this.renderPaths(body, 'modal.exportReplace.leftover', leftover);
		// One sentence for what happens to the files named, whichever lists there are.
		body.createEl('p', {
			text: this.t(
				leftover.length === 0
					? 'modal.exportReplace.consequence'
					: paths.length === 0
						? 'modal.exportReplace.leftoverConsequence'
						: 'modal.exportReplace.bothConsequence',
			),
		});
	}

	/** A sentence that counts some files, then the first of them by their paths. */
	private renderPaths(body: HTMLElement, key: string, paths: readonly string[]): void {
		body.createEl('p', { text: this.t(key, { count: paths.length }) });
		const shown = paths.slice(0, 8);
		const list = body.createEl('ul', { cls: 'snowflake-method-export-paths' });
		for (const path of shown) list.createEl('li', { text: path });
		if (paths.length > shown.length) {
			list.createEl('li', {
				text: this.t('modal.exportReplace.more', { count: paths.length - shown.length }),
			});
		}
	}
}

/**
 * True when the author agreed to write over the files named, and to have
 * the images an earlier export left, where any are named, moved to the trash.
 */
export function confirmExportReplace(
	app: App,
	t: Translate,
	paths: readonly string[],
	leftover: readonly string[] = [],
): Promise<boolean> {
	return new Promise((resolve) => {
		new ConfirmExportReplaceModal(app, t, paths, leftover, resolve).open();
	});
}

/** What a replacement breaks: revisions put in conflict, occurrences left unresolved. */
export interface MarksLostPrompt {
	revisions: number;
	occurrences: number;
}

/** Where a replacement across the manuscript lands, as its dialog asks about it. */
export interface StreamReplaceAllPrompt extends MarksLostPrompt {
	matches: number;
	notes: number;
	/** The note being written in: the only one written, one of several, or none of them. */
	editing: 'only' | 'some' | 'none';
}

/**
 * The marks a replacement breaks, one line for each kind under the sentence
 * that leads into them. Nothing is drawn where it breaks none.
 */
function renderMarksLost(
	body: HTMLElement,
	t: Translate,
	lead: string,
	lost: MarksLostPrompt,
): void {
	if (lost.revisions + lost.occurrences === 0) return;
	body.createEl('p', { text: lead });
	const list = body.createEl('ul');
	if (lost.revisions > 0) {
		list.createEl('li', {
			text: t(
				lost.revisions === 1
					? 'modal.streamReplace.revisionsOne'
					: 'modal.streamReplace.revisions',
				{ count: lost.revisions },
			),
		});
	}
	if (lost.occurrences > 0) {
		list.createEl('li', {
			text: t(
				lost.occurrences === 1
					? 'modal.streamReplace.occurrencesOne'
					: 'modal.streamReplace.occurrences',
				{ count: lost.occurrences },
			),
		});
	}
}

/**
 * Asked before the stream's find bar replaces matches in notes other than
 * the one being written in, which are saved at once and which Undo cannot
 * reach, and before it breaks revisions or foreshadowing anywhere.
 */
class ConfirmStreamReplaceAllModal extends ConfirmModal {
	constructor(
		app: App,
		t: Translate,
		private readonly plan: StreamReplaceAllPrompt,
		onResolve: (confirmed: boolean) => void,
	) {
		super(
			app,
			t,
			{ label: t('modal.streamReplaceAll.confirm'), style: 'mod-warning' },
			onResolve,
		);
		this.setTitle(t('modal.streamReplaceAll.title'));
	}

	protected renderBody(body: HTMLElement): void {
		const { matches, notes, editing } = this.plan;
		body.createEl('p', {
			text: this.t(
				matches === 1
					? 'modal.streamReplaceAll.questionOne'
					: notes === 1
						? 'modal.streamReplaceAll.questionOneNote'
						: 'modal.streamReplaceAll.question',
				{ matches, notes },
			),
		});
		renderMarksLost(body, this.t, this.t('modal.streamReplaceAll.marked'), this.plan);
		body.createEl('p', {
			text: this.t(
				editing === 'only'
					? 'modal.streamReplace.undo'
					: editing === 'some'
						? 'modal.streamReplaceAll.undoEditing'
						: notes === 1
							? 'modal.streamReplace.noUndoOne'
							: 'modal.streamReplaceAll.noUndo',
			),
		});
	}
}

/** True when the author agreed to replace the matches across the notes counted. */
export function confirmStreamReplaceAll(
	app: App,
	t: Translate,
	plan: StreamReplaceAllPrompt,
): Promise<boolean> {
	return new Promise((resolve) => {
		new ConfirmStreamReplaceAllModal(app, t, plan, resolve).open();
	});
}

/**
 * Asked before the find bar replaces one match whose replacement breaks
 * revisions or foreshadowing: their words are what they are found by, so
 * the revision falls into conflict and the occurrence is left unresolved.
 */
class ConfirmStreamReplaceMarkedModal extends ConfirmModal {
	constructor(
		app: App,
		t: Translate,
		private readonly prompt: MarksLostPrompt & { editing: boolean },
		onResolve: (confirmed: boolean) => void,
	) {
		super(
			app,
			t,
			{ label: t('modal.streamReplaceMarked.confirm'), style: 'mod-warning' },
			onResolve,
		);
		this.setTitle(t('modal.streamReplaceMarked.title'));
	}

	protected renderBody(body: HTMLElement): void {
		renderMarksLost(body, this.t, this.t('modal.streamReplaceMarked.question'), this.prompt);
		body.createEl('p', {
			text: this.t(
				this.prompt.editing ? 'modal.streamReplace.undo' : 'modal.streamReplace.noUndoOne',
			),
		});
	}
}

/** True when the author agreed to replace a match whose replacement breaks marks. */
export function confirmStreamReplaceMarked(
	app: App,
	t: Translate,
	prompt: MarksLostPrompt & { editing: boolean },
): Promise<boolean> {
	return new Promise((resolve) => {
		new ConfirmStreamReplaceMarkedModal(app, t, prompt, resolve).open();
	});
}

// ---- One-click formatting ------------------------------------------------------

/** Which notes one-click formatting reaches. */
export type FormattingScope = 'note' | 'manuscript';

/** What formatting one scope comes to. */
export interface FormattingScopePlan extends MarksLostPrompt {
	/** The single line breaks that would be doubled. */
	lineBreaks: number;
	/** The blank lines that would be taken out from under another. */
	blankLines: number;
	/** The places spare spaces would be taken out of. */
	spaces: number;
	/** The notes all of these stand in. */
	notes: number;
	/** The note being written in: the only one written, one of several, or none of them. */
	editing: 'only' | 'some' | 'none';
}

/** Both scopes counted before the dialog opens, so choosing between them is instant. */
export interface FormattingPrompt {
	/** The note at hand, or null when the stream stands on none. */
	note: FormattingScopePlan | null;
	manuscript: FormattingScopePlan;
}

/** Whether a scope holds anything for one-click formatting to change. */
const formattingChanges = (plan: FormattingScopePlan): boolean =>
	plan.lineBreaks + plan.blankLines + plan.spaces > 0;

/**
 * Asked before the stream formats a manuscript's line breaks and spaces:
 * what that means, where, how much of each kind, the marks it breaks, and
 * whether Undo reaches it, the last two as Replace all says them. The
 * counts follow the scope chosen, each kind on a line of its own and only
 * where there is some of it, and a scope with nothing to format cannot be
 * agreed to.
 */
class ConfirmFormattingModal extends ConfirmModal {
	private detailEl: HTMLElement | null = null;

	constructor(
		app: App,
		t: Translate,
		private readonly prompt: FormattingPrompt,
		private readonly choice: { scope: FormattingScope },
		onResolve: (confirmed: boolean) => void,
	) {
		super(app, t, { label: t('manuscript.format.run'), style: 'mod-warning' }, onResolve);
		this.setTitle(t('manuscript.format.name'));
		this.modalEl.addClass('snowflake-method-formatting-modal');
	}

	protected renderBody(body: HTMLElement): void {
		// A sentence a line, as the panel's own row unfolds them.
		const about = body.createEl('p');
		for (const [at, line] of this.t('manuscript.format.about').split('\n').entries()) {
			if (at > 0) about.createEl('br');
			about.createSpan({ text: line });
		}
		if (this.prompt.note !== null) {
			choiceRow<FormattingScope>(
				body,
				this.t('modal.format.scope'),
				[
					{ value: 'note', label: this.t('modal.format.scopeNote') },
					{ value: 'manuscript', label: this.t('modal.format.scopeManuscript') },
				],
				this.choice.scope,
				(scope) => {
					this.choice.scope = scope;
					this.renderDetail();
				},
			);
		}
		this.detailEl = body.createDiv();
		this.renderDetail();
	}

	/** The scope in hand, and whether it is the one note or the manuscript. */
	private plan(): { plan: FormattingScopePlan; whole: boolean } {
		return this.choice.scope === 'note' && this.prompt.note !== null
			? { plan: this.prompt.note, whole: false }
			: { plan: this.prompt.manuscript, whole: true };
	}

	private renderDetail(): void {
		const detail = this.detailEl;
		if (detail === null) return;
		detail.empty();
		const { plan, whole } = this.plan();
		const { lineBreaks, blankLines, spaces, notes, editing } = plan;
		const any = formattingChanges(plan);
		this.allowProceed(any);
		if (!any) {
			detail.createEl('p', { text: this.t('manuscript.format.none') });
			return;
		}
		detail.createEl('p', { text: this.t('modal.format.lead') });
		const list = detail.createEl('ul');
		const line = (key: string, count: number): void => {
			if (count > 0) list.createEl('li', { text: this.t(key, { count }) });
		};
		line('modal.format.lineBreaks', lineBreaks);
		line('modal.format.blankLines', blankLines);
		line('modal.format.spaces', spaces);
		// One note needs no count of notes: the scope above already says it.
		if (whole) line('modal.format.notes', notes);
		renderMarksLost(detail, this.t, this.t('modal.format.marked'), plan);
		detail.createEl('p', {
			text: this.t(
				editing === 'only'
					? 'modal.streamReplace.undo'
					: editing === 'some'
						? 'modal.format.undoEditing'
						: notes === 1
							? 'modal.streamReplace.noUndoOne'
							: 'modal.streamReplaceAll.noUndo',
			),
		});
	}
}

/**
 * The scope the author agreed to format, or null when they declined. The
 * dialog opens on the note at hand where it has something to format, and on
 * the whole manuscript otherwise.
 */
export function confirmOneClickFormatting(
	app: App,
	t: Translate,
	prompt: FormattingPrompt,
): Promise<FormattingScope | null> {
	return new Promise((resolve) => {
		const choice: { scope: FormattingScope } = {
			scope: prompt.note !== null && formattingChanges(prompt.note) ? 'note' : 'manuscript',
		};
		new ConfirmFormattingModal(app, t, prompt, choice, (confirmed) => {
			resolve(confirmed ? choice.scope : null);
		}).open();
	});
}

// ---- Importing notes into the stream -------------------------------------------

/** One translation per count, in the singular where the count is one: the key with `One` appended. */
export function counted(
	t: Translate,
	key: string,
	count: number,
	vars: Record<string, string | number> = {},
): string {
	return t(count === 1 ? `${key}One` : key, { count, ...vars });
}

/**
 * What the import dialog opens with: the project the notes land in, the
 * stream as it reads, what the selection holds, and the rule the chapter
 * numbers follow where one is in force.
 */
export interface StreamImportPrompt {
	project: string;
	/** The stream's notes in reading order, each a place the run can go after. */
	notes: readonly NumberedNote[];
	plan: StreamImportPlan;
	/** Null while chapter numbering is off, or its rule cannot be used. */
	numbering: ChapterNumbering | null;
}

/** What the author settled on: where the notes go, whether the records come, and whether the count takes them in. */
export interface StreamImportChoice {
	placement: ChapterPlacement;
	records: boolean;
	renumber: boolean;
}

const IMPORT_PLACE_START = 'start';
const IMPORT_PLACE_END = 'end';
/** Ahead of a note's path, so no path can be taken for either end. */
const IMPORT_PLACE_AFTER = 'after:';
/** How many places the list shows before it asks for a few letters: a long book has thousands. */
const IMPORT_PLACE_ROWS = 200;

/**
 * The kinds of note a selection holds, in the order the dialog counts them:
 * the notes that come as themselves first, then the copies.
 */
const IMPORT_COMING_KINDS: readonly Exclude<StreamImportKind, 'record'>[] = [
	'stream',
	'unlisted',
	'picked',
	'manuscript',
	'loose',
];

/**
 * Whether a selection holds the stream's own notes and nothing else that
 * could come: then nothing is brought in, and the dialog moves.
 */
function movesOnly(plan: StreamImportPlan): boolean {
	return plan.entries.length > 0 && plan.entries.every((entry) => entry.kind === 'stream');
}

/**
 * An import from the file explorer, before it runs: where the notes go in
 * the stream, what the selection holds, and what of it comes. Offered on
 * every folder and note, so it is also where a selection with nothing to
 * bring says so, with its button dimmed, instead of the menu saying nothing.
 *
 * A note that lies in the stream's folder already comes as itself: the
 * stream's own note is moved to the place chosen, and a note the stream
 * does not list is added where it lies. The dialog counts these apart from
 * the copies, and a selection of the stream's own notes alone is a move in
 * its title and on its button.
 *
 * Nothing but the place and the two switches is the author's to change:
 * the project is the current one, shown and not chosen, and the counts are
 * the selection's own. The button counts what it will bring as the
 * switches stand.
 *
 * The import runs from the dialog, which stays up over the stream until it
 * has ended: see `holdFor`.
 */
class StreamImportModal extends SnowflakeFormModal<StreamImportChoice> {
	private place = IMPORT_PLACE_END;
	private records = false;
	private renumber = true;
	private placeField: OptionPicker | null = null;
	private numberingEl: HTMLElement | null = null;
	private noteEl: HTMLElement | null = null;
	private readonly moving: boolean;
	/** The stream's own notes that are being moved, which are no place to move them to. */
	private readonly moved: ReadonlySet<string>;
	/** True while the import the author agreed to is under way, and the dialog is held up. */
	private running = false;

	constructor(
		app: App,
		t: Translate,
		private readonly prompt: StreamImportPrompt,
		onSubmit: SubmitHandler<StreamImportChoice>,
		private readonly settle: () => void,
	) {
		super(
			app,
			t,
			t(movesOnly(prompt.plan) ? 'modal.streamImport.moveTitle' : 'modal.streamImport.title'),
			onSubmit,
			movesOnly(prompt.plan) ? 'modal.streamImport.moveConfirm' : 'modal.streamImport.confirm',
		);
		this.moving = movesOnly(prompt.plan);
		this.moved = new Set(
			prompt.plan.entries.filter((entry) => entry.kind === 'stream').map((entry) => entry.file.path),
		);
		this.modalEl.addClass(
			'snowflake-method-project-modal',
			'snowflake-method-compact-form-modal',
			'snowflake-method-stream-import-modal',
		);
	}

	protected buildForm(): void {
		const t = this.t;
		this.contentEl.addClass('snowflake-method-project-form');
		new Setting(this.contentEl).setName(t('modal.streamImport.project')).addText((text) => {
			text.setValue(this.prompt.project);
			text.inputEl.readOnly = true;
		});
		const place = new Setting(this.contentEl).setName(t('modal.streamImport.place'));
		this.placeField?.destroy();
		this.placeField = buildOptionField(this.app, place.controlEl, {
			label: t('modal.streamImport.place'),
			placeholder: t('modal.streamImport.place.end'),
			emptyPlaceholder: t('modal.streamImport.place.end'),
			required: true,
			options: () => this.placeOptions(),
			value: () => this.place,
			choose: (value) => {
				this.place = value;
				this.drawOutcome();
			},
			cap: {
				rows: IMPORT_PLACE_ROWS,
				more: (count) => t('freeformCanvas.node.pickMore', { count }),
			},
		});
		this.buildComing();
		const records = this.prompt.plan.entries.filter((entry) => entry.kind === 'record').length;
		if (records > 0) {
			toggleRow(
				this.contentEl,
				counted(t, 'modal.streamImport.records', records),
				this.records,
				(value) => {
					this.records = value;
					this.drawOutcome();
				},
			);
		}
		this.numberingEl = this.contentEl.createDiv({
			cls: 'snowflake-method-stream-import-option',
		});
		this.noteEl = this.contentEl.createEl('p', {
			cls: 'snowflake-method-stream-import-note',
		});
		this.drawOutcome();
	}

	protected renderForm(): void {
		super.renderForm();
		// The button is made after the fields, and counts what they hold.
		this.refreshSubmit();
	}

	/**
	 * Every place the run can go: either end, then after each note of the
	 * stream as it reads. A note that is itself being moved is no place for
	 * the run, since it goes where the run goes.
	 */
	private placeOptions(): PickerOption[] {
		return [
			{ value: IMPORT_PLACE_START, label: this.t('modal.streamImport.place.start') },
			{ value: IMPORT_PLACE_END, label: this.t('modal.streamImport.place.end') },
			...this.prompt.notes
				.filter((note) => !this.moved.has(note.path))
				.map((note) => ({
					value: `${IMPORT_PLACE_AFTER}${note.path}`,
					label: this.t('modal.streamImport.place.after', { name: note.title }),
				})),
		];
	}

	private placement(): ChapterPlacement {
		if (this.place === IMPORT_PLACE_START) return { atStart: true };
		if (this.place.startsWith(IMPORT_PLACE_AFTER)) {
			return { after: this.place.slice(IMPORT_PLACE_AFTER.length) };
		}
		return { atEnd: true };
	}

	/** The notes that come as the switches stand, in the explorer's order, each with what it is. */
	private entries(): StreamImportEntry[] {
		return importEntries(this.prompt.plan, this.records);
	}

	/**
	 * How the count would take the run in, at the place chosen: null with
	 * numbering off, with nothing to bring, and in a manuscript whose count
	 * is broken, where no numbers are offered at all. Null as well for a run
	 * that leaves every number as it is: an unnumbered note moved, or a note
	 * set down where it stood.
	 */
	private run(): ChapterArrangementProposal | null {
		const numbering = this.prompt.numbering;
		const entries = this.entries();
		if (numbering === null || entries.length === 0) return null;
		const proposal = proposeChapterArrangementPlacement(
			this.prompt.notes,
			this.placement(),
			// The stream's own note keeps what it is; every other note comes
			// in new to the count, the ones added where they lay among them.
			entries.map((entry) =>
				entry.kind === 'stream' ? { held: entry.file.path } : { incoming: entry.file.basename },
			),
			numbering,
		);
		if (proposal === null || proposal.numbered === 0) return null;
		const fresh = entries.some((entry) => entry.kind !== 'stream');
		return fresh || proposal.followers.length > 0 || proposal.moved.length > 0 ? proposal : null;
	}

	/**
	 * What the selection holds, counted by what each note is: the notes
	 * that come first, then what a folder leaves where it is. A lone note
	 * picked by name is named instead of counted, where it comes as a copy:
	 * a note that comes as itself is told by what becomes of it.
	 */
	private buildComing(): void {
		const t = this.t;
		const { plan } = this.prompt;
		// Named for what the dialog does: over the stream's own notes alone nothing comes in.
		const setting = new Setting(this.contentEl).setName(
			t(this.moving ? 'modal.streamImport.moveComes' : 'modal.streamImport.comes'),
		);
		const list = setting.controlEl.createDiv({ cls: 'snowflake-method-stream-import-comes' });
		const row = (label: string, count: string, left = false): void => {
			const el = list.createDiv({
				cls: left
					? 'snowflake-method-stream-import-comes-row is-left'
					: 'snowflake-method-stream-import-comes-row',
			});
			el.createSpan({ cls: 'snowflake-method-stream-import-comes-label', text: label });
			el.createSpan({ cls: 'snowflake-method-stream-import-comes-count', text: count });
		};
		const lone = plan.entries.length === 1 ? plan.entries[0] : undefined;
		for (const kind of IMPORT_COMING_KINDS) {
			const count = plan.entries.filter((entry) => entry.kind === kind).length;
			if (count === 0) continue;
			row(
				lone !== undefined && lone.kind === 'picked'
					? lone.file.basename
					: t(`modal.streamImport.comes.${kind}`),
				counted(t, 'modal.streamImport.count.notes', count),
			);
		}
		if (plan.inStream > 0) {
			row(
				t('modal.streamImport.comes.inStream'),
				counted(t, 'modal.streamImport.count.notes', plan.inStream),
				true,
			);
		}
		if (plan.skipped > 0) {
			row(
				t('modal.streamImport.comes.skipped'),
				counted(t, 'modal.streamImport.count.files', plan.skipped),
				true,
			);
		}
		// A selection of records alone, or of nothing at all, still has its row.
		if (list.childElementCount === 0) {
			row(t('modal.streamImport.comes.none'), counted(t, 'modal.streamImport.count.notes', 0), true);
		}
	}

	/** Everything a choice changes: the numbering switch and what it would do, the closing line, the button. */
	private drawOutcome(): void {
		const t = this.t;
		const entries = this.entries();
		const count = entries.length;
		const copies = entries.filter((entry) => !isHeldKind(entry.kind)).length;
		const joins = entries.filter((entry) => entry.kind === 'unlisted').length;
		const numbering = this.numberingEl;
		if (numbering !== null) {
			numbering.empty();
			const run = this.run();
			numbering.toggleClass('is-empty', run === null);
			if (run !== null) {
				let detail: HTMLElement | null = null;
				toggleRow(numbering, t('modal.streamImport.renumber'), this.renumber, (value) => {
					this.renumber = value;
					detail?.toggleClass('is-off', !value);
				});
				const taken =
					run.numbered === 1
						? t('modal.streamImport.renumber.takesOne', { first: run.first })
						: t('modal.streamImport.renumber.takes', { first: run.first, last: run.last });
				// The numbers the run takes, and after them how many notes
				// move with it: one line, joined the way its language joins
				// two sentences, which is not always with a space. New notes
				// alone push the later ones up. A note moved among them may
				// send its neighbours either way, so those are only counted.
				const others = this.moved.size > 0 ? 'others' : 'moves';
				detail = numbering.createDiv({
					cls: 'snowflake-method-stream-import-option-detail',
					text:
						run.followers.length === 0
							? taken
							: counted(t, `modal.streamImport.renumber.${others}`, run.followers.length, { taken }),
				});
				// Said only while the switch stands on: with it off no name
				// changes, and the line would read as a promise.
				detail.toggleClass('is-off', !this.renumber);
			}
		}
		// Only a copy leaves an original behind. A note taken into the stream
		// as itself leaves none, and cannot be taken out again either. A note
		// the stream had already can be set down somewhere else, so a move
		// alone is said nothing of.
		let note = '';
		if (count === 0) note = t('modal.streamImport.nothing');
		else if (copies > 0) note = counted(t, 'modal.streamImport.keeps', copies);
		else if (joins > 0) note = counted(t, 'modal.streamImport.joins', joins);
		this.noteEl?.setText(note);
		this.noteEl?.toggleClass('is-empty', note.length === 0);
		this.refreshSubmit();
	}

	protected submitLabel(): string {
		const count = this.entries().length;
		if (count === 0) return this.t('modal.streamImport.confirm');
		return counted(
			this.t,
			this.moving ? 'modal.streamImport.moveSubmit' : 'modal.streamImport.submit',
			count,
		);
	}

	protected canSubmit(): boolean {
		return this.entries().length > 0;
	}

	protected collectValue(): StreamImportChoice | null {
		if (this.entries().length === 0) return null;
		return {
			placement: this.placement(),
			records: this.records,
			renumber: this.renumber && this.run() !== null,
		};
	}

	/**
	 * Runs the import with the dialog standing over the stream, and lets
	 * nothing close it until the run has ended: not Cancel, which is dimmed
	 * meanwhile, and not Escape, the close in the corner or a press outside.
	 * A run renames notes and writes positions one after another. A change
	 * begun under it, a new note or another import, would be worked out
	 * from a manuscript half way there, so none can be begun.
	 */
	async holdFor(run: () => Promise<void>): Promise<void> {
		// The submit is dimmed already. Whatever else the footer holds is
		// dimmed with it, since a press there would do nothing.
		const idle = [
			...this.modalEl.querySelectorAll<HTMLButtonElement>('.snowflake-method-modal-actions button'),
		].filter((button) => !button.disabled);
		this.running = true;
		this.modalEl.addClass('is-importing');
		for (const button of idle) button.disabled = true;
		try {
			await run();
		} finally {
			this.running = false;
			this.modalEl.removeClass('is-importing');
			for (const button of idle) button.disabled = false;
		}
	}

	close(): void {
		// Held up while the run is under way.
		if (this.running) return;
		super.close();
	}

	onClose(): void {
		this.placeField?.destroy();
		this.placeField = null;
		super.onClose();
		this.settle();
	}
}

/**
 * Asks where a selection's notes go in the stream and what of it comes,
 * and runs the import from the dialog itself: `run` is handed the author's
 * choice, and the dialog stays up over the stream until it has ended, as
 * the dialogs for a new note and a split do. So nothing else changes the
 * manuscript under a run that is renaming and placing notes, and a quit
 * waits for it as for any form's save.
 *
 * Resolves once the dialog has closed, whether it ran or not. A run that
 * fails closes the dialog all the same and is handed on as the failure it
 * was: a stop partway is not met by a form still offering the same run
 * over a manuscript that has changed under it.
 */
export async function promptForStreamImport(
	app: App,
	t: Translate,
	prompt: StreamImportPrompt,
	run: (choice: StreamImportChoice) => Promise<void>,
): Promise<void> {
	const outcome: { failed: boolean; error: unknown } = { failed: false, error: undefined };
	await new Promise<void>((resolve) => {
		const modal: StreamImportModal = new StreamImportModal(
			app,
			t,
			prompt,
			(choice): Promise<void> =>
				modal.holdFor(async () => {
					try {
						await run(choice);
					} catch (error) {
						outcome.failed = true;
						outcome.error = error;
					}
				}),
			resolve,
		);
		modal.open();
	});
	if (outcome.failed) throw outcome.error;
}
