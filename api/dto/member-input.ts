import { SCENE_POV_MULTIPLE, SCENE_POV_OMNISCIENT, foldName, type DefinitionFileId, type TimeKind } from '../../src/domain';
import {
	checkDefinitionPath,
	definitionRootPath,
	nodeSelfPath,
	shownCastName,
	toWikiLink,
	type CharacterInput,
	type DefinitionForest,
	type EntityInput,
	type ProjectSnapshot,
	type SceneInput,
} from '../../src/services';
import { duplicateFieldTitle, serializeCustomFields, type CustomField, type RecordClause, type RecordLine, type RecordTerm } from '../../src/templates';
import { ApiError } from '../errors';
import type { MemberEntry, MemberIndex } from './member';

/**
 * What a caller sends to make or change a character, a scene or a
 * worldbuilding note, turned into what the plugin's services take.
 *
 * A caller names another note by its id and a vocabulary word by its path
 * in the tree. The notes keep links instead, which this builds, having
 * first found that each id is a note of the kind the place is for and each
 * word is one the vocabulary has. Nothing is written until all of it holds,
 * so a slip leaves the vault as it was.
 */

type Sent = Readonly<Record<string, unknown>>;
const isSent = (value: unknown): value is Sent => typeof value === 'object' && value !== null && !Array.isArray(value);
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/** The three vocabularies of a kind, each with the words it has. */
export type Forests = Readonly<Record<DefinitionFileId, DefinitionForest>>;

/**
 * The places a note names other notes in, as the note being changed has
 * them. Every kind of note has the two sections of record lines. A scene
 * has whose eyes it is seen through, its cast, its times and its places,
 * and a time has the two ends of a period.
 */
export interface StandingNote {
	readonly path: string;
	readonly worldStatus: readonly RecordLine[];
	readonly relationships: readonly RecordLine[];
	readonly povPath?: string | null;
	readonly characters?: readonly string[];
	/** The name each of those links shows, by where the link leads. */
	readonly castNames?: Readonly<Record<string, string>>;
	readonly times?: readonly string[];
	readonly locations?: readonly string[];
	readonly timeStart?: string;
	readonly timeEnd?: string;
}

/** A reference the note being changed holds to a note that is gone: the name a read tells it by, and what the note keeps. */
interface Held<T> {
	readonly name: string;
	readonly kept: T;
}

/** Whether a caller sent a reference as a read gives one for a note that is gone: by its name, with no id. */
const isGone = (sent: unknown): sent is Sent => isSent(sent) && sent['id'] === null;

export class MemberDraft {
	/** How many references of one name a place has given out so far, so that two of a name each keep their own. */
	private readonly given = new Map<string, number>();

	constructor(
		private readonly project: ProjectSnapshot,
		private readonly index: MemberIndex,
		private readonly forests: Forests,
		private readonly kind: string,
		private readonly addMissing: boolean,
		/** The note being changed, or null where one is being made. */
		private readonly standing: StandingNote | null = null,
	) {}

	/**
	 * What the note being changed keeps where a caller sends back a
	 * reference to a note that is gone.
	 *
	 * A read tells such a reference by its name and gives it no id, there
	 * being no note left to have one. Sent back, it can only mean the one
	 * the note still holds in that place. That one is kept exactly as the
	 * note has it, since nothing is left of the note it named but the link.
	 * A name the note holds no such reference by is refused, as an id the
	 * project lacks is.
	 */
	private kept<T>(place: string, held: readonly Held<T>[], sent: Sent, pointer: string): T {
		const name = text(sent['name']);
		const same = held.filter((entry) => entry.name === name);
		const key = `${place}\0${name}`;
		const at = this.given.get(key) ?? 0;
		this.given.set(key, at + 1);
		const found = same[Math.min(at, same.length - 1)];
		if (found === undefined) {
			throw new ApiError(
				'invalid-reference',
				'A reference with no id is one a read gave for a note that is gone. It is taken only where the note being changed still holds it, in the same place and under the same name, and this one is not held there. Name a note of the project by its id, or leave the reference out.',
				{ pointer, id: null, name },
			);
		}
		return found.kept;
	}

	/** The links to notes that are gone among what the standing note stores in a place: each a link, or plain words. */
	private heldStored(stored: readonly string[]): Held<string>[] {
		const standing = this.standing;
		if (standing === null) return [];
		return stored.flatMap((value) => {
			const told = this.index.storedTermOf(value, standing.path);
			return told !== null && told['id'] === null && typeof told['name'] === 'string' ? [{ name: told['name'], kept: value }] : [];
		});
	}

	/** The same among the characters a scene names, each held by where its link leads and told by the name a read gives it. */
	private heldPaths(paths: readonly string[]): Held<string>[] {
		const standing = this.standing;
		return paths.flatMap((path) => {
			if (path === SCENE_POV_OMNISCIENT || path === SCENE_POV_MULTIPLE) return [];
			const told = this.index.refAt(path, standing === null ? undefined : shownCastName(standing, path));
			return told['id'] === null && typeof told['name'] === 'string' ? [{ name: told['name'], kept: path }] : [];
		});
	}

	/** The same among the clauses of one kind in a section of record lines. An older span is held by both its ends. */
	private heldTerms(section: 'worldStatus' | 'relationships', kind: RecordClause['kind']): Held<RecordTerm>[] {
		const standing = this.standing;
		if (standing === null) return [];
		const held: Held<RecordTerm>[] = [];
		const hold = (term: RecordTerm): void => {
			if (term.kind === 'link' && this.index.termOf(term, standing.path)['id'] === null) held.push({ name: term.name, kept: term });
		};
		for (const line of standing[section]) {
			for (const clause of line.clauses) {
				if (clause.kind !== kind) continue;
				if (clause.kind === 'span') {
					hold(clause.start);
					hold(clause.end);
				} else hold(clause.term);
			}
		}
		return held;
	}

	/** The note an id names, where it is of a kind the place takes. */
	private member(sent: unknown, pointer: string, kinds: readonly string[] | null): MemberEntry {
		const id = isSent(sent) ? text(sent['id']) : '';
		const found = this.index.byId(id);
		if (found === null || (kinds !== null && !kinds.includes(found.kind))) {
			throw new ApiError(
				'invalid-reference',
				found === null
					? 'The project has no note with that id. listMembers gives the ids there are.'
					: `That is a note of the kind ${found.kind}, and this place takes ${kinds?.join(' or ') ?? 'another'}.`,
				{ pointer, id },
			);
		}
		return found;
	}

	/**
	 * A note or plain words, as a field stores either: a link, or the words.
	 * `place` is the field of the standing note the value is for.
	 */
	stored(sent: unknown, pointer: string, kinds: readonly string[] | null, place: 'times' | 'locations' | 'timeStart' | 'timeEnd'): string {
		if (isSent(sent) && typeof sent['text'] === 'string') return sent['text'].trim();
		if (isGone(sent)) {
			const there = this.standing?.[place] ?? [];
			return this.kept(place, this.heldStored(typeof there === 'string' ? [there] : there), sent, pointer);
		}
		const member = this.member(sent, pointer, kinds);
		return toWikiLink(member.path, member.name);
	}

	/** The same as a record line keeps it, for an end of an older span. */
	private term(sent: unknown, pointer: string, section: 'worldStatus' | 'relationships'): RecordTerm {
		if (isSent(sent) && typeof sent['text'] === 'string') return { kind: 'text', text: sent['text'].trim() };
		if (isGone(sent)) return this.kept(`${section}/span`, this.heldTerms(section, 'span'), sent, pointer);
		const member = this.member(sent, pointer, null);
		return { kind: 'link', path: member.path.replace(/\.md$/u, ''), name: member.name };
	}

	/** The characters who are gone among those the standing scene names in a place. */
	private heldIn(place: 'povPath' | 'characters'): Held<string>[] {
		const there = this.standing?.[place] ?? [];
		return this.heldPaths(typeof there === 'string' ? [there] : there);
	}

	/**
	 * The path of one character a scene names. A character who is gone is
	 * named by where the scene's link leads, which is how the scene itself
	 * holds one.
	 */
	private character(sent: unknown, pointer: string, place: 'povPath' | 'characters', held: readonly Held<string>[]): string {
		return isGone(sent) ? this.kept(place, held, sent, pointer) : this.member(sent, pointer, ['character']).path;
	}

	/** Whose eyes a scene is seen through. It is one reference and no list, so a fault points at the reference itself. */
	pov(sent: unknown, pointer: string): string {
		return this.character(sent, pointer, 'povPath', this.heldIn('povPath'));
	}

	/** The characters in a scene, each pointed at by its place in the list. */
	cast(sent: unknown, pointer: string): string[] {
		const held = this.heldIn('characters');
		return listOf(sent).map((entry, at) => this.character(entry, `${pointer}/${String(at)}`, 'characters', held));
	}

	/**
	 * A word of one of the kind's vocabularies, spelled as the vocabulary
	 * spells it. A word it lacks is refused, unless the caller asked for
	 * such words to be added, and then only one a vocabulary could hold.
	 */
	private word(vocabulary: DefinitionFileId, sent: string, pointer: string): string {
		const asked = sent.trim();
		const node = this.forests[vocabulary][this.kind]?.nodes.find((entry) => foldName(entry.taxonomyPath) === foldName(asked));
		if (node !== undefined) return node.taxonomyPath;
		if (!this.addMissing) {
			throw new ApiError(
				'unknown-vocabulary-node',
				`The ${vocabulary} vocabulary of ${this.kind} has no word "${asked}". getVocabularyTree gives the words there are. Send createMissingVocabulary to add it.`,
				{ pointer, vocabulary, path: asked },
			);
		}
		const check = checkDefinitionPath(asked);
		if (!check.ok) {
			throw new ApiError(
				check.code,
				check.code === 'too-deep' ? 'A vocabulary has seven levels at most.' : 'A part of the path is not a name a vocabulary word can have.',
				{ pointer, vocabulary, path: asked, segment: check.segment },
			);
		}
		// The service adds what a note names and the vocabulary lacks, as it writes the note.
		return check.segments.join('/');
	}

	categories(sent: unknown): string[] {
		return listOf(sent).map((entry, at) => this.word('category', text(entry), `/categories/${String(at)}`));
	}

	/**
	 * One clause of a record line. A note keeps a clause as a word in front
	 * of a link, and reads one back only there: `at` in front of a place and
	 * `when` in front of a time. So a clause names a note, and of the kind
	 * its word is for. The older span is taken as it was read.
	 */
	private clause(sent: unknown, pointer: string, section: 'worldStatus' | 'relationships'): RecordClause {
		const clause = isSent(sent) ? sent : {};
		if (clause['kind'] === 'span') {
			return {
				kind: 'span',
				start: this.term(clause['start'], `${pointer}/start`, section),
				end: this.term(clause['end'], `${pointer}/end`, section),
			};
		}
		const kind = clause['kind'] as Exclude<RecordClause['kind'], 'span'>;
		if (isGone(clause['term'])) {
			return { kind, term: this.kept(`${section}/${kind}`, this.heldTerms(section, kind), clause['term'], `${pointer}/term`) };
		}
		const member = this.member(clause['term'], `${pointer}/term`, kind === 'at' ? ['location'] : kind === 'when' ? ['time'] : null);
		return { kind, term: { kind: 'link', path: member.path.replace(/\.md$/u, ''), name: member.name } };
	}

	/** Record lines as a note keeps them, each under a word of the vocabulary the section is for. */
	records(sent: unknown, vocabulary: 'world-status' | 'relationship', pointer: string): RecordLine[] {
		const root = definitionRootPath(this.project, this.kind, vocabulary);
		const section = vocabulary === 'world-status' ? 'worldStatus' : 'relationships';
		return listOf(sent).map((entry, at) => {
			const line = isSent(entry) ? entry : {};
			const here = `${pointer}/${String(at)}`;
			const label = this.word(vocabulary, text(line['label']), `${here}/label`);
			return {
				label: { path: nodeSelfPath(root, label), display: label },
				value: text(line['text']),
				clauses: listOf(line['clauses']).map((clause, index) => this.clause(clause, `${here}/clauses/${String(index)}`, section)),
			};
		});
	}

	/** The custom fields as the block a note keeps, each untouched field's own text kept as the author left it. */
	customFields(sent: unknown, standing: string): string {
		const fields = listOf(sent).map((entry): CustomField => {
			const field = isSent(entry) ? entry : {};
			return { title: text(field['title']), content: text(field['content']) };
		});
		const twice = duplicateFieldTitle(fields.map((field) => field.title));
		if (twice !== null) {
			throw new ApiError('duplicate-field-title', `Two of the fields are titled "${twice}". Titles are told apart whatever their case.`, {
				fieldTitle: twice,
			});
		}
		return serializeCustomFields(standing, fields);
	}

	/** What every kind of note can be sent, where it was sent. */
	shared(body: Sent, standing: { customFields: string }): Pick<
		CharacterInput,
		'aliases' | 'categoryPaths' | 'progressStatus' | 'color' | 'worldStatus' | 'relationships' | 'customFields'
	> {
		return {
			...('aliases' in body ? { aliases: listOf(body['aliases']).map(text) } : {}),
			...('categories' in body ? { categoryPaths: this.categories(body['categories']) } : {}),
			...('progressStatus' in body ? { progressStatus: body['progressStatus'] as CharacterInput['progressStatus'] } : {}),
			...('color' in body ? { color: body['color'] as CharacterInput['color'] } : {}),
			...('worldStatus' in body ? { worldStatus: this.records(body['worldStatus'], 'world-status', '/worldStatus') } : {}),
			...('relationships' in body ? { relationships: this.records(body['relationships'], 'relationship', '/relationships') } : {}),
			...('customFields' in body ? { customFields: this.customFields(body['customFields'], standing.customFields) } : {}),
		};
	}
}

/** The plain text properties of a body, where each was sent. */
function texts<K extends string>(body: Sent, names: readonly K[]): Partial<Record<K, string>> {
	const told: Partial<Record<K, string>> = {};
	for (const name of names) if (typeof body[name] === 'string') told[name] = body[name];
	return told;
}

const CHARACTER_TEXTS = [
	'oneSentenceStoryline',
	'motivation',
	'goal',
	'conflict',
	'growth',
	'oneParagraphStoryline',
	'characterSynopsis',
	'characterProfile',
] as const;

export function characterChanges(
	draft: MemberDraft,
	body: Sent,
	standing: { customFields: string },
): Omit<CharacterInput, 'name' | 'type'> & { name?: string; type?: NonNullable<CharacterInput['type']> | null } {
	return {
		...(typeof body['name'] === 'string' ? { name: body['name'].trim() } : {}),
		// Null is a role taken off, which a new character never has to be told.
		...(typeof body['role'] === 'string' ? { type: body['role'] as NonNullable<CharacterInput['type']> } : body['role'] === null ? { type: null } : {}),
		...draft.shared(body, standing),
		...texts(body, CHARACTER_TEXTS),
	};
}

/** Whose eyes a scene is seen through, as its note keeps it. */
function povOf(draft: MemberDraft, sent: unknown): string | null {
	if (!isSent(sent)) return null;
	if (sent['mode'] === 'omniscient') return SCENE_POV_OMNISCIENT;
	if (sent['mode'] === 'multiple') return SCENE_POV_MULTIPLE;
	return draft.pov(sent['character'], '/pov/character');
}

export function sceneChanges(
	draft: MemberDraft,
	body: Sent,
	standing: { customFields: string },
	manuscriptLink: (sent: unknown, pointer: string) => string,
): Omit<SceneInput, 'title'> & { title?: string } {
	return {
		...(typeof body['title'] === 'string' ? { title: body['title'].trim() } : {}),
		...draft.shared(body, standing),
		...('pov' in body ? { povPath: povOf(draft, body['pov']) } : {}),
		...('characters' in body ? { characters: draft.cast(body['characters'], '/characters') } : {}),
		...('times' in body
			? { times: listOf(body['times']).map((entry, at) => draft.stored(entry, `/times/${String(at)}`, ['time'], 'times')) }
			: {}),
		...('locations' in body
			? { locations: listOf(body['locations']).map((entry, at) => draft.stored(entry, `/locations/${String(at)}`, ['location'], 'locations')) }
			: {}),
		...texts(body, ['conflict', 'events', 'planning'] as const),
		...('linkedManuscript' in body
			? { linkedManuscript: listOf(body['linkedManuscript']).map((entry, at) => manuscriptLink(entry, `/linkedManuscript/${String(at)}`)) }
			: {}),
	};
}

/**
 * When a time is, as its note keeps it. A period keeps both its ends or
 * neither. What was not sent is left as the note has it, so a caller can
 * change one end against the other as it stands.
 */
function timeOf(
	draft: MemberDraft,
	sent: unknown,
	standing: { timeKind: TimeKind | null; timeStart: string; timeEnd: string },
): Pick<EntityInput, 'timeKind' | 'timeStart' | 'timeEnd'> {
	if (!isSent(sent)) return {};
	const end = (name: 'start' | 'end', kept: string): string =>
		name in sent ? (sent[name] === null ? '' : draft.stored(sent[name], `/time/${name}`, ['time'], name === 'start' ? 'timeStart' : 'timeEnd')) : kept;
	const next = {
		timeKind: 'kind' in sent ? (sent['kind'] as TimeKind | null) : standing.timeKind,
		timeStart: end('start', standing.timeStart),
		timeEnd: end('end', standing.timeEnd),
	};
	if (next.timeKind === 'period' && (next.timeStart.length > 0) !== (next.timeEnd.length > 0)) {
		throw new ApiError('invalid-time-span', 'A period needs both its start and its end, or neither.', { pointer: '/time' });
	}
	return next;
}

export function entityChanges(
	draft: MemberDraft,
	body: Sent,
	standing: { customFields: string; timeKind: TimeKind | null; timeStart: string; timeEnd: string },
	keepsTime: boolean,
): Omit<EntityInput, 'name' | 'kind'> & { name?: string } {
	return {
		...(typeof body['name'] === 'string' ? { name: body['name'].trim() } : {}),
		...draft.shared(body, standing),
		...texts(body, ['description', 'notes'] as const),
		...(keepsTime && 'time' in body ? timeOf(draft, body['time'], standing) : {}),
	};
}
