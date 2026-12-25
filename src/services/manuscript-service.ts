import {
  FRONTMATTER_KEYS,
  RANK_GAP,
  SCHEMA_VERSION,
  fileStem,
  fingerprint,
  moveSegment,
  safeFileName,
  repairSequences,
  resolveSegments,
  sequenceAtEnd,
  sequenceBetween,
  sequencesBetween,
  type ManuscriptSegment,
  type StoredSegment,
} from "../domain";
import {
  ConcurrentChangeError,
  InvalidManagedDocumentError,
  ManagedFileNotFoundError,
  PathConflictError,
  UnsupportedSchemaError,
  normalizePath,
  parseMarkdownFrontmatter,
  projectIdOf,
  type ManagedEntryRecord,
  type VaultRepository,
} from "../repository";
import { fileStamp } from "./json-store";
import {
  firstHeading,
  manuscriptSegmentTemplate,
  openingHeading,
} from "../templates";
import {
  PROJECT_PATH_LAYOUTS,
  getProjectPathLayout,
  type ProjectRef,
  type WriteOrigin,
} from "./types";

export interface ManuscriptSegmentRecord extends ManuscriptSegment {
  /** True when the note declares a schema this build cannot write. */
  readOnly: boolean;
  /**
   * The position as the frontmatter writes it, kept beside the one the
   * manuscript resolved. The health check has to see a value that is missing or
   * unusable, which a resolved position has already papered over -- carrying it
   * here is what lets one pass over the notes answer both questions.
   */
  storedSequence: unknown;
}

/**
 * What a new note starts with: the template's hint unless it is handed
 * words of its own, and whose words they are.
 */
export interface SegmentStart extends WriteOrigin {
  body?: string;
}

/** Where a new note goes: after a note, before one, at the start, or at the end. */
export type SegmentPlacement =
  | { after: string }
  | { before: string }
  | { atStart: true }
  | { atEnd: true };

/**
 * Where a new note stands among the entries of its folder, for whoever
 * keeps an order of them: beside the note it was set down next to, or
 * ahead of them all.
 */
export type SegmentNeighbour =
  | { beside: string; side: "before" | "after" }
  | { first: true };

/** A note about to be made: its name, and the words it starts with. */
export interface SegmentDraft {
  title: string;
  body: string;
}

/**
 * A draft under the name a renumbering gives it. A first heading that names
 * the note the draft was read from takes the new name with it, as a renamed
 * note's heading does, so a chapter brought in as the third does not open
 * with the number it had where it came from. Any other heading is the
 * author's own, and stays.
 */
export function retitledDraft(draft: SegmentDraft, title: string): SegmentDraft {
  const name = title.replace(/\s+/gu, " ").trim();
  if (name.length === 0 || name === draft.title) return draft;
  if (!headingNamesStem(firstHeading(draft.body), draft.title)) return { ...draft, title: name };
  // A function, so a name holding a dollar sign is written as it stands.
  return { title: name, body: draft.body.replace(/^#(?:[ \t]+).*$/mu, () => `# ${name}`) };
}

/** The note a placement names, which the new note is made beside, or null at either end. */
function besideOf(placement: SegmentPlacement): string | null {
  if ("after" in placement) return normalizePath(placement.after);
  if ("before" in placement) return normalizePath(placement.before);
  return null;
}

/**
 * A placement as it reads once a renumbering has run. The note a new one
 * is set down before is the first of the notes that move up, so by the
 * time the new note is made it stands under the name it took: the
 * placement follows it there, and names a note that was not renamed as it
 * did.
 */
function carriedPlacement(
  placement: SegmentPlacement,
  renamed: readonly { from: string; to: string }[],
): SegmentPlacement {
  const beside = besideOf(placement);
  if (beside === null) return placement;
  const moved = renamed.find((step) => normalizePath(step.from) === beside)?.to;
  if (moved === undefined) return placement;
  return "before" in placement ? { before: moved } : { after: moved };
}

/** What a batch of renames did: each note's old and new path, and the notes left alone. */
export interface SegmentRenameOutcome {
  renamed: { from: string; to: string }[];
  /** Notes the plugin may not write to, left under their old names. */
  skipped: string[];
}

/** One rename of a batch, settled and ready to run. */
interface RenameStep {
  from: string;
  to: string;
  title: string;
  /** The name the note carries now, for the heading guard. */
  stem: string;
}

/** A batch settled before its first rename, in the order the renames run. */
interface RenamePlan {
  steps: RenameStep[];
  skipped: string[];
}

/** One rename done, with what it takes to put it back. */
interface RenameDone {
  from: string;
  to: string;
  /** The heading as it stood when the rename rewrote it; null when it was left alone. */
  heading: string | null;
}

export interface ManuscriptSegmentContent {
  path: string;
  title: string;
  /** Everything below the frontmatter. The frontmatter is never shown. */
  body: string;
  /** Fingerprint of the whole file, so a save can refuse to clobber. */
  revision: string;
  /** What the Vault says about the file, so an unchanged one can be left. */
  stamp: string;
  readOnly: boolean;
}

/**
 * The notes an operation is about to compute a new position from, named from
 * the manuscript's order. Everything else about that order can be taken on the
 * index's word; these have to be read.
 */
type Interest = (
  ordered: readonly ManuscriptSegmentRecord[],
) => readonly (string | undefined)[];

const firstOf: Interest = (ordered) => [ordered[0]?.path];

const lastOf: Interest = (ordered) => [ordered[ordered.length - 1]?.path];

/** A note and the one after it, which is what goes between or joins together. */
function pairAt(target: string): Interest {
  return (ordered) => {
    const index = ordered.findIndex((segment) => segment.path === target);
    return index === -1 ? [] : [ordered[index]?.path, ordered[index + 1]?.path];
  };
}

/** A note and the one before it, which is what goes between them when a note is set ahead of it. */
function pairBefore(target: string): Interest {
  return (ordered) => {
    const index = ordered.findIndex((segment) => segment.path === target);
    return index === -1 ? [] : [ordered[index - 1]?.path, ordered[index]?.path];
  };
}

/** A note and the one either side of it, which is what taking it out of the book answers with. */
function besideAt(target: string): Interest {
  return (ordered) => {
    const index = ordered.findIndex((segment) => segment.path === target);
    return index === -1
      ? []
      : [ordered[index - 1]?.path, ordered[index]?.path, ordered[index + 1]?.path];
  };
}

/**
 * A project's manuscript: the notes it is written in, and the order they are
 * read in.
 *
 * Kept apart from SnowflakeProjectService because it answers a different
 * question. That service owns the ten steps and the notes that plan a novel,
 * every one of which the plugin writes into and reads structure out of. A
 * manuscript note is prose. The only thing stored about it is where it sits,
 * and the only thing done to it is putting text back where the author left it.
 */
export class ManuscriptService {
  constructor(readonly repository: VaultRepository) {}

  /**
   * Told when a merge trashes the absorbed note, with the body it held. The
   * writing-session service listens: a vault delete event cannot say what
   * the note contained, and without this a merge outside a session would
   * credit the absorbed text as newly written while the removal credited
   * nothing -- the day would gain a segment nobody wrote.
   */
  onSegmentRemoved: ((path: string, body: string) => void) | null = null;

  /**
   * Told when text crosses from one note into another, which a split and a
   * merge both do. Revisions listen: they are stored against a note and an
   * offset, so text that walks to a new file without saying so leaves every
   * proposal on it hunting for words that are no longer in the note named --
   * a conflict card whose only offer is to discard a proposal about text
   * that is alive and unchanged one note over.
   *
   * `body` is the departing note as it stood a moment before the write, `at`
   * where the travelling text starts in it, and `shift` how far its offsets
   * move: text at `p` in `body`, `p` at or after `at`, stands at `p - shift`
   * in `into`. The arithmetic lives here because the seam is tidied here, and
   * only this knows how much of it was closed up.
   *
   * The body is handed over rather than left to the listener to read back,
   * because by the time anyone could read it the note no longer holds this
   * text -- and a listener working from remembered offsets alone would sort
   * the travellers from the stayers by a memory of the note rather than by
   * the note itself.
   */
  onSegmentTextCarried:
    | ((
        from: string,
        into: string,
        body: string,
        at: number,
        shift: number,
      ) => void | Promise<void>)
    | null = null;

  /**
   * Told when a note is made at a place of the author's choosing rather
   * than at the manuscript's end: beside the note it was set down next to,
   * in that note's folder, or ahead of everything. The file explorer's own
   * order of a folder listens, so a note made beside another shows beside
   * it there too, in a folder the author arranged by hand.
   */
  onSegmentPlaced: ((path: string, place: SegmentNeighbour) => void) | null = null;

  /**
   * Told after a note's body reaches the file, with the body written. The
   * revisions listen: their stored offsets are brought level with the note
   * here, once, for every writer alike -- the stream's saves, an accepted
   * proposal, a link conversion, a split's remainder -- rather than by each
   * caller remembering to say so after its own write.
   */
  onSegmentWritten: ((path: string, body: string) => void) | null = null;

  /**
   * Every note of the manuscript, in the order it reads in.
   *
   * A manuscript is what is in the manuscript folder, at any depth, and nothing
   * else. Notes were once also found by following the project's own link, which
   * let one live anywhere in the Vault; that made the link load-bearing and the
   * manuscript's contents depend on a field nobody types.
   */
  async listSegments(project: ProjectRef): Promise<ManuscriptSegmentRecord[]> {
    return resolve(await this.declared(project));
  }

  /**
   * The same manuscript, read from the notes rather than from the index.
   *
   * Everything that works out a new position from the positions already there
   * comes through here, and so does anything deciding whether a note needs
   * writing at all. The index is a beat behind the file it describes, and a
   * beat is long enough to place a note twice or to number one on top of
   * another. Reading is different: it happens on every Vault event and can
   * afford to be a beat behind, because the next event brings it level again.
   */
  async listSegmentsFromFiles(
    project: ProjectRef,
  ): Promise<ManuscriptSegmentRecord[]> {
    return resolve(await this.collect(project));
  }

  /** The manuscript's notes as Obsidian has already parsed them. */
  private async declared(project: ProjectRef): Promise<ManagedEntryRecord[]> {
    return this.gather(project, (folder) =>
      this.repository.listManagedEntriesBelow(folder, "draft", project.id),
    );
  }

  /** The manuscript's notes as the notes themselves have them. */
  private async collect(project: ProjectRef): Promise<ManagedEntryRecord[]> {
    return this.gather(project, (folder) =>
      this.repository.findManagedFilesBelow(folder, "draft", project.id),
    );
  }

  private async gather(
    project: ProjectRef,
    from: (folder: string) => Promise<readonly ManagedEntryRecord[]>,
  ): Promise<ManagedEntryRecord[]> {
    const records = new Map<string, ManagedEntryRecord>();
    for (const folder of draftFolders(project)) {
      for (const record of await from(folder)) records.set(record.path, record);
    }
    return [...records.values()];
  }

  /** Whether a note sits in one of the folders a manuscript is scanned from. */
  isInManuscriptFolder(project: ProjectRef, path: string): boolean {
    return this.inManuscriptFolderOf(project)(path);
  }

  /**
   * The same question for many notes at once: the folders are settled once,
   * and each answer costs a path comparison.
   */
  inManuscriptFolderOf(project: ProjectRef): (path: string) => boolean {
    const folders = draftFolders(project);
    return (path) => {
      const note = normalizePath(path);
      return folders.some(
        (folder) => note === folder || note.startsWith(`${folder}/`),
      );
    };
  }

  /** Everything below the frontmatter of one segment, ready to render or edit. */
  async readSegment(path: string): Promise<ManuscriptSegmentContent> {
    const record = await this.repository.readManaged(path);
    return {
      path: record.path,
      title: fileStem(record.path),
      body: record.body,
      revision: fingerprint(record.content),
      stamp: fileStamp(record.file),
      readOnly: record.readOnly,
    };
  }

  /**
   * How the Vault last saw a segment's file, without opening it.
   *
   * A stream holds a dozen notes at once and is redrawn on every Vault event.
   * Reading all of them back to find out that none of them moved is the whole
   * of that work wasted; what changes when a note is written is its size or the
   * moment it was written, and both are already in memory.
   */
  segmentStamp(path: string): string | null {
    const file = this.repository.getFile(path);
    return file === null ? null : fileStamp(file);
  }

  /**
   * Puts text back into one segment, and only that segment. The frontmatter is
   * untouched, and a revision that no longer matches means somebody else wrote
   * to the file first, so the save is refused rather than allowed to win.
   */
  async writeSegment(
    path: string,
    body: string,
    expectedRevision?: string,
    origin: WriteOrigin = {},
  ): Promise<void> {
    await this.repository.replaceBody(path, body, expectedRevision, {
      userInput: origin.userInput ?? true,
    });
    this.onSegmentWritten?.(normalizePath(path), body);
  }

  async appendSegment(
    project: ProjectRef,
    title: string,
    start: SegmentStart = {},
  ): Promise<string> {
    const segments = await this.settleOrder(project, lastOf);
    return this.createSegment(project, title, sequenceAtEnd(segments), start);
  }

  /**
   * Appends notes after the manuscript's last, in the order given, each
   * holding the words handed in rather than the template's hint: a batch's
   * way of bringing chapters over. The order is settled once, and each note
   * takes the position after the one before it. Answers the paths made, in
   * order; a title the folder already holds lands under a numbered name, as
   * a single append does. Each path is also told to `onCreated` as its note
   * lands, so a long batch can be followed.
   */
  async appendSegments(
    project: ProjectRef,
    drafts: ReadonlyArray<{ title: string; body: string }>,
    options: { userInput: boolean; onCreated?: (path: string) => void },
  ): Promise<string[]> {
    if (drafts.length === 0) return [];
    const segments = await this.settleOrder(project, lastOf);
    const paths: string[] = [];
    let sequence = sequenceAtEnd(segments);
    for (const draft of drafts) {
      const path = await this.createSegment(project, draft.title, sequence, {
        body: draft.body,
        userInput: options.userInput,
      });
      paths.push(path);
      options.onCreated?.(path);
      const next = sequenceBetween(sequence, null);
      if (next === null) throw new Error("Cannot place a segment here.");
      sequence = next;
    }
    return paths;
  }

  /**
   * Copies notes from anywhere in the Vault to the end of the manuscript, in
   * the order given: each becomes a new note named after its file, holding
   * the file's words below frontmatter of the manuscript's own. A note's
   * own frontmatter stays behind with it, and so does the file; a plain-text
   * file's words come whole, whatever they open with. The words
   * are the plugin's to have written, as an import's are, and count as no
   * writing. A source gone since it was chosen is passed over. Answers the
   * paths made, in order.
   */
  async importNotes(
    project: ProjectRef,
    sources: readonly string[],
    onCreated?: (path: string) => void,
  ): Promise<string[]> {
    const drafts = await this.readImportDrafts(sources);
    return this.appendSegments(project, drafts, { userInput: false, onCreated });
  }

  /**
   * What each source would be brought over as: a note named after its
   * file, holding the file's words without its frontmatter. A source gone
   * since it was chosen is passed over, so the answer is what can still
   * come, in the order asked for.
   */
  async readImportDrafts(sources: readonly string[]): Promise<SegmentDraft[]> {
    const drafts: SegmentDraft[] = [];
    for (const source of sources) {
      const content = await this.repository.readPlainFile(source);
      if (content === null) continue;
      drafts.push({ title: importTitle(source), body: isMarkdownPath(source) ? proseOf(content) : content });
    }
    return drafts;
  }

  /**
   * Sets a run of notes down together where `placement` says, in the order
   * given, each holding the words handed in: a batch's way of bringing
   * chapters to a place of the author's choosing. The run goes between the
   * two notes at that place and moves neither; beside a note it is made in
   * that note's folder, and at either end at the top of the manuscript
   * folder. Answers the paths made, in order, and tells each to
   * `onCreated` as its note lands.
   */
  async insertSegments(
    project: ProjectRef,
    drafts: readonly SegmentDraft[],
    placement: SegmentPlacement,
    options: { userInput: boolean; onCreated?: (path: string) => void },
  ): Promise<string[]> {
    if (drafts.length === 0) return [];
    const beside = besideOf(placement);
    const sequences = await this.roomForRun(project, placement, drafts.length);
    let place: SegmentNeighbour | null =
      beside !== null
        ? { beside, side: "before" in placement ? "before" : "after" }
        : "atStart" in placement
          ? { first: true }
          : null;
    const paths: string[] = [];
    for (const [index, draft] of drafts.entries()) {
      const sequence = sequences[index];
      if (sequence === undefined) throw new Error("Cannot place a segment here.");
      const path = await this.createSegment(
        project,
        draft.title,
        sequence,
        { body: draft.body, userInput: options.userInput },
        beside,
      );
      // Each note of the run stands after the one made before it.
      if (place !== null) {
        this.onSegmentPlaced?.(path, place);
        place = { beside: path, side: "after" };
      }
      paths.push(path);
      options.onCreated?.(path);
    }
    return paths;
  }

  /**
   * `insertSegments` with the renumbering that makes room for the run in
   * the count: `renames(count)` is what the numbered notes after the run
   * are renamed to for a run of that many notes. The batch is settled
   * first, the run's own names counted as names no rename may take; then
   * the notes move, and the run is made among them. A run of which nothing
   * landed puts every rename back. One that stops partway keeps what
   * landed, and the notes after it are brought to where a run of that
   * length leaves them, so the count is left without a hole; the stop is
   * still reported as the failure it was.
   */
  async insertSegmentsAt(
    project: ProjectRef,
    drafts: readonly SegmentDraft[],
    placement: SegmentPlacement,
    renames: (count: number) => readonly { path: string; title: string }[],
    options: { userInput: boolean; onCreated?: (path: string) => void },
  ): Promise<{ paths: string[]; renumbered: SegmentRenameOutcome }> {
    const beside = besideOf(placement);
    const run = await this.runRenames(
      await this.planRenames(
        project,
        renames(drafts.length),
        [],
        drafts.map((draft) => this.plannedSegmentPath(project, draft.title, beside)),
      ),
      options,
    );
    const landed: string[] = [];
    try {
      // The neighbour may have just been renamed: it is found where it went.
      const placed = carriedPlacement(placement, run.outcome.renamed);
      const paths = await this.insertSegments(project, drafts, placed, {
        userInput: options.userInput,
        onCreated: (path) => {
          landed.push(path);
          options.onCreated?.(path);
        },
      });
      return { paths, renumbered: run.outcome };
    } catch (error) {
      if (landed.length === 0) {
        await this.undoRenames(run.done, options);
      } else if (run.done.length > 0) {
        // The notes after the run moved up for all of it; they are named
        // by where they went, and moved to where what landed leaves them.
        const moved = new Map(run.done.map(({ from, to }) => [from, to]));
        const settled = renames(landed.length).map((rename) => ({
          path: moved.get(normalizePath(rename.path)) ?? rename.path,
          title: rename.title,
        }));
        try {
          await this.runRenames(await this.planRenames(project, settled), options);
        } catch {
          // The stop itself is what the caller hears of.
        }
      }
      throw error;
    }
  }

  async prependSegment(
    project: ProjectRef,
    title: string,
    start: SegmentStart = {},
  ): Promise<string> {
    const segments = await this.roomyOrder(project, firstOf, (ordered) =>
      sequenceBetween(null, ordered[0]?.sequence),
    );
    const sequence = sequenceBetween(null, segments[0]?.sequence);
    if (sequence === null) throw new Error("Cannot place a segment here.");
    const created = await this.createSegment(project, title, sequence, start);
    this.onSegmentPlaced?.(created, { first: true });
    return created;
  }

  async insertSegmentAfter(
    project: ProjectRef,
    afterPath: string,
    title: string,
    start: SegmentStart = {},
  ): Promise<string> {
    const target = normalizePath(afterPath);
    const segments = await this.roomyOrder(project, pairAt(target), (ordered) => {
      const index = ordered.findIndex((segment) => segment.path === target);
      if (index === -1) return null;
      return sequenceBetween(
        ordered[index]?.sequence,
        ordered[index + 1]?.sequence,
      );
    });
    const index = segments.findIndex((segment) => segment.path === target);
    if (index === -1) throw new ManagedFileNotFoundError(target);
    const sequence = sequenceBetween(
      segments[index]?.sequence,
      segments[index + 1]?.sequence,
    );
    if (sequence === null) throw new Error("Cannot place a segment here.");
    // Made beside the note it follows, in that note's folder: a chapter
    // added to a volume stays in the volume.
    const created = await this.createSegment(project, title, sequence, start, target);
    this.onSegmentPlaced?.(created, { beside: target, side: "after" });
    return created;
  }

  /**
   * A new note ahead of `beforePath`, made beside it in its folder: the
   * note the author named is the neighbour, whichever note stands before
   * it in the manuscript.
   */
  async insertSegmentBefore(
    project: ProjectRef,
    beforePath: string,
    title: string,
    start: SegmentStart = {},
  ): Promise<string> {
    const target = normalizePath(beforePath);
    const segments = await this.roomyOrder(project, pairBefore(target), (ordered) => {
      const index = ordered.findIndex((segment) => segment.path === target);
      if (index === -1) return null;
      return sequenceBetween(
        ordered[index - 1]?.sequence,
        ordered[index]?.sequence,
      );
    });
    const index = segments.findIndex((segment) => segment.path === target);
    if (index === -1) throw new ManagedFileNotFoundError(target);
    const sequence = sequenceBetween(
      segments[index - 1]?.sequence,
      segments[index]?.sequence,
    );
    if (sequence === null) throw new Error("Cannot place a segment here.");
    const created = await this.createSegment(project, title, sequence, start, target);
    this.onSegmentPlaced?.(created, { beside: target, side: "before" });
    return created;
  }

  /**
   * Cuts one segment in two at the caret, the remainder becoming a new segment
   * immediately after it. The seam is tidied to one blank line, which is the
   * only thing about the author's text this changes.
   */
  async splitSegment(
    project: ProjectRef,
    path: string,
    offset: number,
    title: string,
    origin: WriteOrigin = {},
  ): Promise<string> {
    // Placed first, because placing it may write a position into the note being
    // split, and the revision guarding the write below has to be read after
    // that rather than before it.
    const created = await this.insertSegmentAfter(
      project,
      normalizePath(path),
      title,
      origin,
    );
    await this.cutInto(path, offset, created, origin);
    return created;
  }

  /**
   * The cut itself: what stands from `offset` on moves into `created`.
   *
   * `sighted` is the note as a caller saw it when it found the place to
   * cut. Placing the new note may have written a position into this one,
   * so its version has moved by the plugin's own hand, and it is the words
   * that are held: a note that says anything else by now is not cut at a
   * place found in other words.
   *
   * `heading` is the name the new note takes as its first heading, where
   * the author asked for one: written over the heading the travelling text
   * opens with, or above the text where it opens with none.
   */
  private async cutInto(
    path: string,
    offset: number,
    created: string,
    origin: WriteOrigin = {},
    sighted: { body: string; revision: string } | null = null,
    heading: string | null = null,
  ): Promise<void> {
    const userInput = origin.userInput ?? true;
    const source = await this.readSegment(path);
    if (sighted !== null && source.body !== sighted.body) {
      throw new ConcurrentChangeError(source.path, sighted.revision, source.revision);
    }
    const cut = Math.max(0, Math.min(offset, source.body.length));
    // Blank lines at the seam are closed up and nothing else is touched --
    // indentation on the first line that carries over is the author's, and a
    // code block would not survive being tidied any harder than this.
    const before = `${source.body.slice(0, cut).replace(/\n+$/u, "")}\n`;
    const moved = `${source.body.slice(cut).replace(/^\n+/u, "").replace(/\n+$/u, "")}\n`;
    const headed = heading === null ? null : underHeading(moved, heading);
    const after = headed?.body ?? moved;

    await this.repository.replaceBody(created, after, undefined, {
      userInput,
    });
    await this.repository.replaceBody(source.path, before, source.revision, {
      userInput,
    });
    // Everything from the cut down now lives in the new note, its offsets
    // shorter by the cut plus whatever blank lines the seam swallowed. The
    // carry goes first, and whole: levelling the head before the travellers
    // have left would re-anchor a tail occurrence onto the head's copy of
    // its words, wherever a plant and its payoff share a phrase.
    // A heading given to the new note stands ahead of them there, or in
    // place of the one they opened with, and they move along by as much.
    const tail = source.body.slice(cut);
    const lead = tail.length - tail.replace(/^\n+/u, "").length;
    await this.onSegmentTextCarried?.(
      source.path,
      created,
      source.body,
      cut,
      cut + lead - (headed?.grown ?? 0),
    );
    // The note that was cut keeps its head: what stays is levelled against
    // what it now holds.
    this.onSegmentWritten?.(source.path, before);
  }

  /**
   * Makes a new note where `placement` says, renaming the notes after it as
   * `renames` says -- the renumbering that moves numbered notes up to make
   * room -- and answers with the new note's path and what was renamed. The
   * batch is settled first, the new note's own name counted as one no
   * rename may take; then the notes move, and the note is made among them,
   * so a note taking a bare number finds the name just vacated. A note that
   * cannot be made puts every rename back, so nothing is left half done and
   * the same names can be asked for again.
   */
  async createSegmentAt(
    project: ProjectRef,
    placement: SegmentPlacement,
    title: string,
    renames: readonly { path: string; title: string }[] = [],
    start: SegmentStart = {},
  ): Promise<{ path: string; renumbered: SegmentRenameOutcome }> {
    const run = await this.runRenames(
      await this.planRenames(project, renames, [], [
        this.plannedSegmentPath(project, title, besideOf(placement)),
      ]),
      start,
    );
    try {
      // The neighbour may have just been renamed: it is found where it went.
      const placed = carriedPlacement(placement, run.outcome.renamed);
      const path =
        "after" in placed
          ? await this.insertSegmentAfter(project, placed.after, title, start)
          : "before" in placed
            ? await this.insertSegmentBefore(project, placed.before, title, start)
            : "atStart" in placed
              ? await this.prependSegment(project, title, start)
              : await this.appendSegment(project, title, start);
      return { path, renumbered: run.outcome };
    } catch (error) {
      await this.undoRenames(run.done, start);
      throw error;
    }
  }

  /**
   * `splitSegment` with the renumbering `createSegmentAt` does, settled and
   * undone the same way.
   *
   * `expectedRevision` is the version of the note the place to cut was
   * found in, for a caller that worked `offset` out from a reading of its
   * own. A note that has moved on since is refused before anything is
   * renamed or made, and one that changes while the notes after it are
   * renamed is refused at the cut. Either way nothing of it has moved: the
   * note made for its second half goes, the renames are put back, and the
   * same split can be asked for again.
   *
   * `heading` gives the new note its name as its first heading: in place of
   * the level-one heading its text opens with, or above the text where it
   * opens with none. Left out, the text arrives as it stood.
   */
  async splitSegmentAt(
    project: ProjectRef,
    path: string,
    offset: number,
    title: string,
    renames: readonly { path: string; title: string }[] = [],
    origin: WriteOrigin & { expectedRevision?: string; heading?: boolean } = {},
  ): Promise<{ path: string; renumbered: SegmentRenameOutcome }> {
    let sighted: { body: string; revision: string } | null = null;
    if (origin.expectedRevision !== undefined) {
      const standing = await this.readSegment(path);
      if (standing.revision !== origin.expectedRevision) {
        throw new ConcurrentChangeError(standing.path, origin.expectedRevision, standing.revision);
      }
      sighted = { body: standing.body, revision: standing.revision };
    }
    const run = await this.runRenames(
      await this.planRenames(project, renames, [], [
        this.plannedSegmentPath(project, title, normalizePath(path)),
      ]),
      origin,
    );
    let created: string;
    try {
      created = await this.insertSegmentAfter(project, normalizePath(path), title, origin);
    } catch (error) {
      await this.undoRenames(run.done, origin);
      throw error;
    }
    try {
      await this.cutInto(
        path,
        offset,
        created,
        origin,
        sighted,
        origin.heading === true ? title.replace(/\s+/gu, " ").trim() : null,
      );
    } catch (error) {
      // The note changed under the cut, so the cut was not made and the
      // note still says everything it said.
      if (error instanceof ConcurrentChangeError) {
        await this.repository.trashFile(created);
        await this.undoRenames(run.done, origin);
      }
      throw error;
    }
    return { path: created, renumbered: run.outcome };
  }

  /**
   * What the naming form asks about a split's first heading: the level-one
   * heading the text going to the new note opens with, where it has one,
   * and whether the new note takes its name as a heading unasked. It does
   * where the note being cut still stands under a heading that says its
   * own name and the text going holds no heading of its own, which is a
   * manuscript keeping the headings its notes were made with.
   */
  async splitNaming(
    path: string,
    offset: number,
  ): Promise<{ opening: string | null; on: boolean }> {
    const record = await this.repository.readManaged(path);
    const cut = Math.max(0, Math.min(offset, record.body.length));
    const moved = record.body.slice(cut).replace(/^\n+/u, "");
    return {
      opening: openingHeading(moved)?.text ?? null,
      on:
        firstHeading(moved) === null &&
        headingNamesStem(
          firstHeading(record.body.slice(0, cut)),
          fileStem(record.path),
        ),
    };
  }

  /**
   * What the merge dialog asks about the note going: the level-one heading
   * it opens with, where it has one, and whether that heading still says
   * the note's name. One that does is the heading the note was made with,
   * and has nothing to say in the middle of the note it joins.
   */
  async mergeNaming(
    path: string,
  ): Promise<{ heading: string | null; matches: boolean }> {
    const record = await this.repository.readManaged(path);
    const heading = openingHeading(record.body)?.text ?? null;
    return {
      heading,
      matches: headingNamesStem(heading, fileStem(record.path)),
    };
  }

  /**
   * Joins a note and the one after it into a single note.
   *
   * The earlier of the two survives, keeping its own frontmatter and so its own
   * position: the pair occupied one stretch of the manuscript and the merged
   * note takes the start of it, which is where a reader was already going to
   * meet this text. The later note goes to the trash with nothing in it that is
   * not now in the survivor.
   *
   * `renames` are the renumberings that follow the note going -- the numbered
   * notes after it moving down by one -- and they are settled before anything
   * is joined or thrown away, with the later note's own name counted as free
   * since it is about to be. A name the batch cannot take refuses the whole
   * merge with nothing done, the way it refuses a batch on its own.
   *
   * `dropHeading` leaves out the level-one heading the later note opens
   * with, and the blank lines under it, so its text follows the survivor's
   * with no heading between them. A note that opens with anything else is
   * joined whole.
   */
  async mergeWithNext(
    project: ProjectRef,
    path: string,
    renames: readonly { path: string; title: string }[] = [],
    origin: WriteOrigin & { dropHeading?: boolean } = {},
  ): Promise<{
    kept: string;
    removed: string;
    renumbered: SegmentRenameOutcome;
  } | null> {
    const target = normalizePath(path);
    const segments = await this.orderAround(project, pairAt(target));
    const index = segments.findIndex((segment) => segment.path === target);
    const earlier = segments[index];
    const later = segments[index + 1];
    if (earlier === undefined || later === undefined) return null;
    if (earlier.readOnly || later.readOnly) {
      throw new UnsupportedSchemaError(
        earlier.readOnly ? earlier.path : later.path,
        SCHEMA_VERSION + 1,
        SCHEMA_VERSION,
      );
    }

    const plan = await this.planRenames(project, renames, [later.path]);
    this.assertRenamesCanFinish(plan);
    const head = await this.readSegment(earlier.path);
    const tail = await this.readSegment(later.path);
    // Where the later note's text starts: past the blank lines it opens
    // with, and past its opening heading too where that is left out.
    const opening = origin.dropHeading === true ? openingHeading(tail.body) : null;
    const start =
      opening?.end ?? tail.body.length - tail.body.replace(/^\n+/u, "").length;
    const rest = tail.body.slice(start);
    const kept = head.body.replace(/\n+$/u, "");
    // A note that was only the heading left out has nothing to add, and
    // the survivor ends where it ended.
    const joined =
      opening !== null && rest.length === 0 ? `${kept}\n` : `${kept}\n\n${rest}`;
    await this.repository.replaceBody(earlier.path, joined, head.revision, {
      userInput: origin.userInput ?? true,
    });
    // The later note's text now stands after the survivor's, one blank line
    // between them, so its offsets move forward rather than back.
    const prefix = head.body.replace(/\n+$/u, "").length + 2;
    void this.onSegmentTextCarried?.(
      later.path,
      earlier.path,
      tail.body,
      0,
      start - prefix,
    );
    // Reported before the trash, so the removal is credited from the body in
    // hand and the delete event that follows finds it already settled.
    this.onSegmentRemoved?.(later.path, tail.body);
    await this.repository.trashFile(later.path);
    const { outcome: renumbered } = await this.runRenames(plan, origin);
    return { kept: earlier.path, removed: later.path, renumbered };
  }

  /**
   * Moving and repairing read the manuscript rather than the index, and are the
   * only two things that do. Both may renumber the whole run, so every position
   * is one the answer is computed from -- there is no handful to check instead.
   * Both are also rare, and already write about as much as they read.
   */
  async moveSegment(
    project: ProjectRef,
    path: string,
    toIndex: number,
  ): Promise<void> {
    const before = await this.listSegmentsFromFiles(project);
    await this.persistSequences(
      before,
      moveSegment(before, normalizePath(path), toIndex),
    );
  }

  /**
   * Renames manuscript notes in one batch, for the renumbering that follows a
   * chapter inserted among numbered ones or taken from among them. Each note
   * keeps its folder and its position; only its name changes -- and its
   * heading, where the heading is still the name the note was made under,
   * since a heading the author wrote is theirs.
   *
   * The batch is settled before the first rename: every destination is
   * checked against the Vault and against the batch itself, in the order the
   * renames will run. A destination that is not free refuses the whole batch
   * with nothing renamed. Notes the plugin may not write to are skipped and
   * named in the answer.
   */
  async renameSegments(
    project: ProjectRef,
    renames: readonly { path: string; title: string }[],
    origin: WriteOrigin = {},
  ): Promise<SegmentRenameOutcome> {
    return (await this.runRenames(await this.planRenames(project, renames), origin)).outcome;
  }

  /**
   * What the rename form opens on: the name a note goes by, its first
   * heading where it has one, and whether that heading still says the name.
   */
  async segmentNaming(path: string): Promise<{
    name: string;
    heading: string | null;
    matches: boolean;
  }> {
    const record = await this.repository.readManaged(path);
    const name = fileStem(record.path);
    const heading = firstHeading(record.body);
    return { name, heading, matches: headingNamesStem(heading, name) };
  }

  /**
   * Gives one note a new name, asked for by the author on that note alone.
   * The note keeps its folder and its position. `heading` says whether its
   * first heading takes the name as well, which is the author's call here
   * where a renumbering decides it by the guard: asked for one note, they
   * can see the heading they would be replacing. A name already taken in
   * the folder refuses the rename with nothing done, and a rename that
   * keeps the name is how a heading alone is brought level with it.
   */
  async renameSegment(
    project: ProjectRef,
    path: string,
    title: string,
    options: { heading: boolean } & WriteOrigin,
  ): Promise<{ from: string; to: string }> {
    const name = title.replace(/\s+/gu, " ").trim();
    if (!name) throw new Error("Segment title is required.");
    const from = normalizePath(path);
    // The one note is read, not the manuscript: a batch reads every note to
    // settle an order among its renames, and one rename has no order. On a
    // book of fifteen hundred chapters that reading was most of a second.
    if (!this.isInManuscriptFolder(project, from)) {
      throw new ManagedFileNotFoundError(from);
    }
    const segment = await this.repository.readManaged(from);
    if (segment.readOnly) {
      throw new UnsupportedSchemaError(from, SCHEMA_VERSION + 1, SCHEMA_VERSION);
    }
    const wanted = normalizePath(`${parentOf(from)}/${safeFileName(name)}.md`);
    // A name already taken is the repository's to refuse, before it has
    // touched the file: the one rule for what counts as taken is kept there.
    const to = await this.repository.renameFile(from, wanted);
    if (options.heading) {
      const record = await this.repository.readManaged(to);
      const heading = firstHeading(record.body);
      // Only a heading that is there is rewritten: a note without one is
      // not given one for having been renamed.
      if (heading !== null && heading !== name) {
        await this.repository.updateFirstHeading(to, name, { userInput: options.userInput ?? true });
      }
    }
    return { from, to };
  }

  /**
   * Takes one note out of the manuscript and puts its file in the trash, as
   * deleting it in the file explorer does. `renames` are the renumberings
   * that follow, the numbered notes after it moving down by one, settled
   * before anything is thrown away and with the note's own name counted as
   * free, as a merge settles them.
   */
  async removeSegment(
    project: ProjectRef,
    path: string,
    renames: readonly { path: string; title: string }[] = [],
    origin: WriteOrigin = {},
  ): Promise<{
    removed: string;
    /** The note that stood before it, or after it where it was the first. */
    neighbour: string | null;
    renumbered: SegmentRenameOutcome;
  }> {
    const target = normalizePath(path);
    // The note and its two neighbours are read, and the index is taken at
    // its word for the rest, as a merge takes it. Going over every note
    // here was the book gone over a second time behind the dialog that
    // had just done so, and a third time by a renumbering, which still
    // goes over them all, once, since every name it moves has to be right.
    const ordered = await this.orderAround(project, besideAt(target));
    const index = ordered.findIndex((segment) => segment.path === target);
    const segment = ordered[index];
    if (segment === undefined) throw new ManagedFileNotFoundError(target);
    if (segment.readOnly) {
      throw new UnsupportedSchemaError(target, SCHEMA_VERSION + 1, SCHEMA_VERSION);
    }
    const plan = await this.planRenames(project, renames, [target]);
    this.assertRenamesCanFinish(plan);
    await this.repository.trashFile(target);
    const { outcome: renumbered } = await this.runRenames(plan, origin);
    const beside = ordered[index - 1] ?? ordered[index + 1];
    // A neighbour the renumbering moved is named by where it went.
    const moved = renumbered.renamed.find(({ from }) => from === beside?.path);
    return {
      removed: target,
      neighbour: moved?.to ?? beside?.path ?? null,
      renumbered,
    };
  }

  /**
   * The batch settled: every rename checked, and put in the order it can
   * run. A note taking a name another note in the batch is giving up runs
   * after that note has given it up -- the last note first when the numbers
   * move up, the first note first when they move down -- which is read off
   * the names rather than told, so the same batch serves both. Two notes
   * trading names have no such order and refuse the batch. `freeing` names
   * paths the caller is about to vacate, counted as free here; `reserving`
   * names paths the caller is about to take itself, which no rename may.
   */
  private async planRenames(
    project: ProjectRef,
    renames: readonly { path: string; title: string }[],
    freeing: readonly string[] = [],
    reserving: readonly string[] = [],
  ): Promise<RenamePlan> {
    const skipped: string[] = [];
    const steps: RenameStep[] = [];
    if (renames.length === 0) return { steps, skipped };
    const ordered = await this.listSegmentsFromFiles(project);
    const pending: RenameStep[] = [];
    for (const rename of renames) {
      const from = normalizePath(rename.path);
      const segment = ordered.find((entry) => entry.path === from);
      if (segment === undefined) throw new ManagedFileNotFoundError(from);
      if (segment.readOnly) {
        skipped.push(from);
        continue;
      }
      const to = normalizePath(
        `${parentOf(from)}/${safeFileName(rename.title)}.md`,
      );
      if (to === from) continue;
      pending.push({ from, to, title: rename.title, stem: segment.title });
    }

    // Each step waits on the step, if any, that is giving up the name it
    // takes; the chain from a step to what it waits on runs deepest first.
    const bySource = new Map(pending.map((step) => [step.from, step]));
    const placed = new Set<RenameStep>();
    for (const start of pending) {
      const trail: RenameStep[] = [];
      const onTrail = new Set<RenameStep>();
      let step: RenameStep | undefined = start;
      while (step !== undefined && !placed.has(step)) {
        if (onTrail.has(step)) throw new PathConflictError(step.to);
        onTrail.add(step);
        trail.push(step);
        step = bySource.get(step.to);
      }
      for (const queued of trail.reverse()) {
        placed.add(queued);
        steps.push(queued);
      }
    }

    const freed = new Set(freeing.map((path) => normalizePath(path)));
    const taken = new Set(reserving.map((path) => normalizePath(path)));
    for (const step of steps) {
      const occupied =
        this.repository.get(step.to) !== null && !freed.has(step.to);
      if (occupied || taken.has(step.to)) throw new PathConflictError(step.to);
      taken.add(step.to);
      freed.add(step.from);
    }
    return { steps, skipped };
  }

  /**
   * Refuses a batch that would be left waiting on a dialog, for the changes
   * that rename only after they have written something else. The batch
   * would be refused at its first rename all the same, with that something
   * else already done.
   */
  private assertRenamesCanFinish(plan: RenamePlan): void {
    const first = plan.steps[0];
    if (first !== undefined) this.repository.assertRenameCanFinish(first.from);
  }

  private async runRenames(
    plan: RenamePlan,
    origin: WriteOrigin = {},
  ): Promise<{ outcome: SegmentRenameOutcome; done: RenameDone[] }> {
    const done: RenameDone[] = [];
    for (const step of plan.steps) {
      const record = await this.repository.readManaged(step.from);
      const to = await this.repository.renameFile(step.from, step.to);
      const heading = firstHeading(record.body);
      const own = headingNamesStem(heading, step.stem);
      done.push({ from: step.from, to, heading: own ? heading : null });
      if (own) {
        await this.repository.updateFirstHeading(to, step.title, {
          userInput: origin.userInput ?? true,
        });
      }
    }
    return {
      outcome: {
        renamed: done.map(({ from, to }) => ({ from, to })),
        skipped: plan.skipped,
      },
      done,
    };
  }

  /** Puts a batch back, the last rename first, headings included. */
  private async undoRenames(done: readonly RenameDone[], origin: WriteOrigin = {}): Promise<void> {
    for (const step of [...done].reverse()) {
      const from = await this.repository.renameFile(step.to, step.from);
      if (step.heading !== null) {
        await this.repository.updateFirstHeading(from, step.heading, {
          userInput: origin.userInput ?? true,
        });
      }
    }
  }

  /** Regular intervals in the manuscript's current order. Returns what changed. */
  async repairSequences(project: ProjectRef): Promise<string[]> {
    const before = await this.listSegmentsFromFiles(project);
    return this.persistSequences(before, repairSequences(before));
  }

  private async createSegment(
    project: ProjectRef,
    title: string,
    sequence: number,
    options: SegmentStart = {},
    beside: string | null = null,
  ): Promise<string> {
    const name = title.trim();
    if (!name) throw new Error("Segment title is required.");
    const created = await this.repository.createManagedFile({
      path: this.plannedSegmentPath(project, name, beside),
      uniqueOnConflict: true,
      userInput: options.userInput ?? true,
      template:
        options.body === undefined
          ? manuscriptSegmentTemplate(name, project.locale)
          : { body: options.body, sections: [] },
      frontmatter: {
        [FRONTMATTER_KEYS.schema]: SCHEMA_VERSION,
        [FRONTMATTER_KEYS.document]: "draft",
        [FRONTMATTER_KEYS.projectId]: project.id,
        [FRONTMATTER_KEYS.manuscriptSequence]: sequence,
      },
    });
    return created.path;
  }

  /**
   * Where a note of this title is made, before any clash moves it along:
   * in the folder of the note it is set down beside, so a chapter added to
   * a volume stays in the volume's folder, and at the top of the manuscript
   * folder where it has no neighbour. A neighbour outside the manuscript
   * folders has no folder a manuscript note may be made in, and counts as
   * none.
   */
  plannedSegmentPath(
    project: Pick<ProjectRef, "rootPath" | "locale">,
    title: string,
    beside: string | null = null,
  ): string {
    const name = title.trim();
    if (!name) throw new Error("Segment title is required.");
    const layout = getProjectPathLayout(project.locale);
    let folder = normalizePath(`${project.rootPath}/${layout.directories.draft}`);
    if (beside !== null) {
      const parent = parentOf(normalizePath(beside));
      const within = draftFolders(project).some(
        (root) => parent === root || parent.startsWith(`${root}/`),
      );
      if (within) folder = parent;
    }
    return normalizePath(`${folder}/${safeFileName(name)}.md`);
  }

  /**
   * Positions for a run of `count` notes at a place, in reading order, with
   * room made for them first where the place has none: the manuscript is
   * spread back onto regular intervals, and where even a regular gap cannot
   * hold the run, every note after it steps along by the run's length.
   * Nothing but positions is written, and no note changes its place.
   */
  private async roomForRun(
    project: ProjectRef,
    placement: SegmentPlacement,
    count: number,
  ): Promise<number[]> {
    const beside = besideOf(placement);
    const interest: Interest =
      beside === null
        ? "atStart" in placement
          ? firstOf
          : lastOf
        : "before" in placement
          ? pairBefore(beside)
          : pairAt(beside);
    /** The index the run takes, or null when the note it goes beside is not there. */
    const indexIn = (ordered: readonly ManuscriptSegmentRecord[]): number | null => {
      if (beside === null) return "atStart" in placement ? 0 : ordered.length;
      const at = ordered.findIndex((segment) => segment.path === beside);
      if (at === -1) return null;
      return "before" in placement ? at : at + 1;
    };
    const fit = (ordered: readonly ManuscriptSegmentRecord[]): number[] | null => {
      const index = indexIn(ordered);
      if (index === null) return null;
      return sequencesBetween(ordered[index - 1]?.sequence, ordered[index]?.sequence, count);
    };
    // A missing neighbour is refused below; spreading the manuscript out would not find it.
    let segments = await this.roomyOrder(project, interest, (ordered) =>
      indexIn(ordered) === null || fit(ordered) !== null ? 0 : null,
    );
    const index = indexIn(segments);
    if (index === null) throw new ManagedFileNotFoundError(beside ?? "");
    let sequences = fit(segments);
    if (sequences === null) {
      await this.persistSequences(
        segments,
        segments.map((segment, at) =>
          at < index ? segment : { ...segment, sequence: segment.sequence + count * RANK_GAP },
        ),
      );
      segments = await this.listSegmentsFromFiles(project);
      sequences = fit(segments);
    }
    if (sequences === null) throw new Error("Cannot place a segment here.");
    return sequences;
  }

  /**
   * The manuscript's order, renumbered first if the caller cannot find room in
   * it. Insertions eventually exhaust the integer gap between two neighbours;
   * spreading everything back onto regular intervals is what makes room, and it
   * moves nothing and rewrites no prose.
   */
  private async roomyOrder(
    project: ProjectRef,
    interest: Interest,
    room: (ordered: readonly ManuscriptSegmentRecord[]) => number | null,
  ): Promise<ManuscriptSegmentRecord[]> {
    const segments = await this.settleOrder(project, interest);
    if (segments.length === 0 || room(segments) !== null) return segments;
    await this.repairSequences(project);
    return this.listSegmentsFromFiles(project);
  }

  /**
   * The manuscript in reading order, with the positions a new one is about to
   * be worked out from checked against the notes holding them.
   *
   * Opening a whole book to place one chapter in it costs a second on a long
   * one, and all but a few bytes of that is spent confirming what the index
   * already said. What has to be exactly right is the handful of positions the
   * arithmetic actually touches — the neighbours a new position goes between —
   * so those are read, and any disagreement hands the whole question back to
   * the notes. That is enough because the index only ever runs behind a note:
   * it can fail to have caught a position, but it cannot invent one, so a
   * position it agrees on is a position that is really there.
   *
   * The two ways this plugin can leave the index behind are both covered. A
   * note it has just made has no entry at all, and is read for that reason
   * alone; a run it has just renumbered was renumbered whole, so the
   * neighbours are always among the notes that moved. What is left over is a
   * position typed into a note by hand, elsewhere in the book, within the
   * moment before Obsidian reads it back -- that can produce two notes in one
   * place, which is what `duplicate-manuscript-sequence` is for and what two
   * devices syncing would produce anyway.
   */
  private async orderAround(
    project: ProjectRef,
    interest: Interest,
  ): Promise<ManuscriptSegmentRecord[]> {
    const ordered = await this.listSegments(project);
    for (const path of interest(ordered)) {
      if (path === undefined) continue;
      const record = await this.repository.tryReadManaged(path);
      if (record === null) return this.listSegmentsFromFiles(project);
      const declared = ordered.find((segment) => segment.path === path);
      if (
        record.frontmatter[FRONTMATTER_KEYS.manuscriptSequence] !==
        declared?.storedSequence
      ) {
        return this.listSegmentsFromFiles(project);
      }
    }
    return ordered;
  }

  /**
   * Writes down the order the manuscript already reads in, wherever a note was
   * only being held in place by the fallback.
   *
   * This is what makes the single-draft project every author already has grow
   * into a manuscript correctly. Its draft stores no position and needs none
   * while it is the whole book; the moment a second note is placed beside it,
   * an unwritten position would be recomputed from the notes that do have one
   * and the draft would slide to the end of its own manuscript.
   */
  private async settleOrder(
    project: ProjectRef,
    interest: Interest,
  ): Promise<ManuscriptSegmentRecord[]> {
    // Every position accounted for is a settled manuscript, and the index can
    // say so on its own: a note it has a position for has that position written
    // in it. Only the other answer needs the notes opened, because a position
    // the index has not caught yet looks exactly like one that was never
    // written -- and an unwritten position sends its note to the back of the
    // book, which is the one mistake here that moves an author's chapter.
    const declared = await this.orderAround(project, interest);
    if (declared.every((segment) => segment.hasStoredSequence)) return declared;

    const segments = await this.listSegmentsFromFiles(project);
    if (segments.every((segment) => segment.hasStoredSequence)) return segments;
    await this.persistSequences(segments, segments);
    return this.listSegmentsFromFiles(project);
  }

  /**
   * Writes back the positions an ordering change produced. A note that stored
   * none is always written even when its computed position is unchanged: what
   * it had was only the fallback, so skipping it would drop the order on the
   * next load.
   */
  private async persistSequences(
    before: readonly ManuscriptSegmentRecord[],
    after: readonly ManuscriptSegment[],
  ): Promise<string[]> {
    const previous = new Map(before.map((segment) => [segment.path, segment]));
    const written: string[] = [];
    for (const segment of after) {
      const stored = previous.get(segment.path);
      if (stored?.readOnly === true) continue;
      if (
        stored?.hasStoredSequence === true &&
        stored.sequence === segment.sequence
      ) {
        continue;
      }
      await this.repository.updateFrontmatter(segment.path, {
        [FRONTMATTER_KEYS.manuscriptSequence]: segment.sequence,
      });
      written.push(segment.path);
    }
    return written;
  }
}

/**
 * Discovered notes as a manuscript: sorted, positions filled in where none was
 * stored, and each note still carrying what its own frontmatter said.
 */
function resolve(
  records: readonly ManagedEntryRecord[],
): ManuscriptSegmentRecord[] {
  const found = new Map(records.map((record) => [record.path, record] as const));
  return resolveSegments(records.map(asStored)).map((segment) => {
    const record = found.get(segment.path);
    return {
      ...segment,
      readOnly: record?.readOnly ?? false,
      storedSequence:
        record?.frontmatter[FRONTMATTER_KEYS.manuscriptSequence],
    };
  });
}


function asStored(record: ManagedEntryRecord): StoredSegment {
  return {
    path: record.path,
    projectId: projectIdOf(record.frontmatter) ?? "",
    title: fileStem(record.path),
    storedSequence: record.frontmatter[FRONTMATTER_KEYS.manuscriptSequence],
  };
}

function isMarkdownPath(path: string): boolean {
  return /\.md$/iu.test(path);
}

/** The imported note's title: the file's name without its Markdown or plain-text extension. */
function importTitle(path: string): string {
  return fileStem(path).replace(/\.txt$/iu, '');
}

/**
 * A note's words without its frontmatter. A fence the YAML parser refuses is
 * the author's text as far as the manuscript is concerned, and comes whole.
 */
function proseOf(content: string): string {
  try {
    return parseMarkdownFrontmatter(content).body;
  } catch (error) {
    if (error instanceof InvalidManagedDocumentError) return content;
    throw error;
  }
}

/**
 * Both languages' manuscript folder names, because a project keeps its notes
 * under the layout of the language it was made in and may be opened under the
 * other -- the same reason the rest of the service looks in both.
 */
function draftFolders(project: Pick<ProjectRef, "rootPath" | "locale">): string[] {
  const primary = getProjectPathLayout(project.locale).directories.draft;
  const names = new Set([
    primary,
    ...Object.values(PROJECT_PATH_LAYOUTS).map(
      (layout) => layout.directories.draft,
    ),
  ]);
  return [...names].map((name) =>
    normalizePath(`${project.rootPath}/${name}`),
  );
}

/**
 * A text with `heading` as its first heading: written over the level-one
 * heading the text opens with, or set above it where it opens with none.
 * `grown` is how far the text under the heading moved along for it.
 */
function underHeading(
  text: string,
  heading: string,
): { body: string; grown: number } {
  const line = `# ${heading}`;
  const opening = openingHeading(text);
  if (opening !== null) {
    return {
      body: `${text.slice(0, opening.from)}${line}${text.slice(opening.to)}`,
      grown: line.length - (opening.to - opening.from),
    };
  }
  // Nothing travelled: the heading is the whole of the new note.
  if (text.trim().length === 0) return { body: `${line}\n`, grown: line.length };
  return { body: `${line}\n\n${text}`, grown: line.length + 2 };
}

/**
 * Whether a note's first heading is still the name the note was made under.
 * The heading holds the title as it was typed; the stem is what
 * `safeFileName` made of it, and a clash may have added " (2)", so the
 * heading is read the same way before the two are compared.
 */
function headingNamesStem(heading: string | null, stem: string): boolean {
  if (heading === null) return false;
  let safe: string;
  try {
    safe = safeFileName(heading);
  } catch {
    return false;
  }
  if (safe === stem) return true;
  const clashed = /^(.*) \(\d+\)$/u.exec(stem);
  return clashed !== null && clashed[1] === safe;
}

/** The folder a path stands in, or the empty string for the Vault root. */
function parentOf(path: string): string {
  const index = path.lastIndexOf("/");
  return index === -1 ? "" : path.slice(0, index);
}
