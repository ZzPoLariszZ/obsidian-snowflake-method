import { normalizePath } from "obsidian";

import {
  exportBlocks,
  exportFileName,
  exportProse,
  exportScriptOf,
  exportScriptOfLanguage,
  fileStem,
  imageFirstNames,
  imageNamesLeft,
  imagePieceNames,
  isDocumentType,
  isPlainExportFormat,
  joinChapters,
  layoutFor,
  safeFileName,
  type DocumentType,
  type ExportDocument,
  type ExportFormat,
  type ExportLayout,
  type ExportNote,
  type ExportPaper,
  type ExportSeparator,
  type ImageDress,
  type PageMarks,
  type WatermarkStyle,
} from "../domain";
import {
  ManagedFileNotFoundError,
  documentTypeOf,
  frontmatterLength,
  type VaultRepository,
} from "../repository";
import { pluginWrittenRanges } from "../templates";
import { createOrUpdateBinaryFile, createOrUpdatePlainFile } from "./json-store";
import type { ManuscriptService } from "./manuscript-service";
import type { ProjectRef } from "./types";

/** Everything an export is asked: where, in what shape, and how the text is laid out. */
export interface ManuscriptExportOptions {
  /** The Vault folder the files go under; the empty string is the Vault root. */
  folder: string;
  format: ExportFormat;
  indent: boolean;
  paragraphSpacing: boolean;
  layout: ExportLayout;
  separator: ExportSeparator;
  /** The paper a Word file or a PDF is laid out for. Plain text and pictures have none. */
  paper: ExportPaper;
  /**
   * Whether each file of a manuscript exported a note a file begins with its
   * note's place in the manuscript. Without the number a note's file goes by
   * the name it has when the note is exported on its own.
   */
  numbered: boolean;
  /**
   * How tall every picture is, in the picture's own pixels: a note too
   * long for one such picture is cut into several, and a picture its text
   * does not fill is left empty under it. Null asks for no height, and a
   * note is then one picture as tall as its text, however long, up to
   * what one file may hold. The other formats have nothing to cut.
   */
  imageHeight: number | null;
  /**
   * Words laid across every picture and every page of a PDF, again and
   * again, or the empty string for none. Text and Word files have none.
   */
  watermark: string;
  /**
   * A line at the foot of every picture and every page of a PDF, at its
   * left, saying whose the text is, or the empty string for none.
   */
  author: string;
  /** How the watermark's words are set: their size, ink, lean and how close they stand. */
  watermarkStyle: WatermarkStyle;
  /**
   * Whether the foot of every page of a PDF says which page it is and of
   * how many, and the foot of every picture of a note cut into several
   * likewise. Nothing else has pages of its own to number.
   */
  pageNumbers: boolean;
}

/**
 * The whole manuscript, or one note on its own: a chapter of the stream, or
 * any note at all from the bar above it in a tab of the app's own. Or a
 * passage, the words selected somewhere, under a name the caller gives its
 * file for each number it may take.
 */
export type ManuscriptExportScope =
  | { kind: "manuscript" }
  | { kind: "segment"; path: string }
  | { kind: "passage"; name: (number: number) => string; text: string };

interface ExportTargetPlace {
  path: string;
  /** Whether a file stands at the path already. */
  exists: boolean;
}

/** A file of plain text an export will write, with its text. */
export interface PlainExportTarget extends ExportTargetPlace {
  content: string;
}

/**
 * A dressed file an export will write. Its bytes are made when it is
 * written and not before, so nothing is drawn while whoever asked is
 * still deciding whether a file that stands may be written over.
 */
export interface DrawnExportTarget extends ExportTargetPlace {
  render: () => Promise<ArrayBuffer>;
}

/** One file an export will write. */
export type ManuscriptExportTarget = PlainExportTarget | DrawnExportTarget;

/**
 * What draws one document as pictures. A document is one picture, or
 * several where it is cut, and how many is asked before any is drawn, so
 * each can be given its file's name first. The dress says whether a long
 * document is cut and how tall a picture may be, and what marks each
 * carries. Both calls for a document are told the same.
 */
export interface ImageExportPort {
  /** How many pictures the document takes. Never none. */
  count(document: ExportDocument, dress: ImageDress): Promise<number>;
  /** One of them, by its place, of as many as `count` answered. */
  draw(
    document: ExportDocument,
    index: number,
    count: number,
    dress: ImageDress,
  ): Promise<ArrayBuffer>;
}

/**
 * What draws the files that are more than text. The service says what
 * stands in each and where it goes, and never touches a window itself.
 */
export interface RichExportPort {
  /** One document as a Word file, laid out for a paper. */
  word(document: ExportDocument, paper: ExportPaper): Promise<ArrayBuffer>;
  /**
   * One document as a PDF on a paper, with the marks every page carries
   * and its number where the pages are numbered, or null where this device
   * has nothing to print with: a phone or a tablet, or a desktop whose
   * shell cannot be reached.
   */
  pdf:
    | ((document: ExportDocument, paper: ExportPaper, marks: PageMarks) => Promise<ArrayBuffer>)
    | null;
  /** One document as pictures. */
  images: ImageExportPort;
}

/** How a format's files are made: one file a document, or a picture or more. */
type ExportDrawer =
  | { kind: "file"; render: (document: ExportDocument) => Promise<ArrayBuffer> }
  | { kind: "images"; images: ImageExportPort };

/** A format was asked for that nothing here can draw. */
export class ExportFormatUnavailableError extends Error {
  constructor(readonly format: ExportFormat) {
    super(`Nothing here can export as "${format}".`);
    this.name = "ExportFormatUnavailableError";
  }
}

export interface ManuscriptExportPlan {
  targets: ManuscriptExportTarget[];
  /**
   * Pictures an earlier export of the same notes left under their names,
   * which this export does not write: more of them than a note is cut into
   * now, numbered in another width, or the one picture of a note now cut
   * into several. Left standing they would read as part of the new set, so
   * writing the plan moves them to the trash once the new files stand, and
   * whoever asks before writing asks about them too. None for any format
   * but pictures.
   */
  leftover: string[];
}

/** The export folder lies inside the project, where a written file would read as one of its notes. */
export class ExportIntoManuscriptError extends Error {
  constructor(readonly path: string) {
    super(`The export folder "${path}" lies inside the project.`);
    this.name = "ExportIntoManuscriptError";
  }
}

/** A note's export would land on the note itself, which writing would replace with its own plain text. */
export class ExportOverSourceError extends Error {
  constructor(readonly path: string) {
    super(`The export of "${path}" would be written over the note itself.`);
    this.name = "ExportOverSourceError";
  }
}

/**
 * The manuscript as files in the Vault: one note, the whole book as one
 * file, or the whole book as one file per note in a folder, each numbered by
 * its note's place unless the author would rather it were not. The text is
 * the count's own reading of each note, the same extraction the word count
 * and the analysis read through. As plain text it is laid out under the
 * reader's indent and spacing choices (`exportProse`). As a dressed file it
 * is handed on in blocks (`exportBlocks`) to whoever draws that format.
 * Planning and writing are two steps, so whoever asks can see which files
 * already stand before anything is written over.
 */
export class ManuscriptExportService {
  /**
   * Who draws the dressed formats. The plugin gives one once its windows
   * are up, and until then, and for a format it cannot draw on this
   * device, such an export is refused.
   */
  rich: RichExportPort | null = null;

  constructor(
    private readonly repository: VaultRepository,
    private readonly manuscript: ManuscriptService,
  ) {}

  /** One note's plain text under the options: what the copy button puts on the clipboard. */
  async segmentText(
    project: ProjectRef | null,
    path: string,
    options: Pick<ManuscriptExportOptions, "indent" | "paragraphSpacing">,
  ): Promise<string> {
    return (await this.noteText(project, path, options)).content;
  }

  /**
   * The files an export would write, each with its text, and whether a file
   * already stands at its path, with the pictures an earlier export left
   * that it would take away. A note with no writing in it makes no file;
   * a single file made of nothing makes none either. A note of no project
   * has no manuscript to be part of, so only it alone is ever written, and
   * keeping its folder out of every project is the caller's to see to.
   */
  async plan(
    project: ProjectRef | null,
    scope: ManuscriptExportScope,
    options: ManuscriptExportOptions,
  ): Promise<ManuscriptExportPlan> {
    const folder = normalizeFolder(options.folder);
    const base = folder.length === 0 ? "" : `${folder}/`;
    if (project !== null && this.insideProject(project, folder)) {
      throw new ExportIntoManuscriptError(folder);
    }
    const target = (path: string, content: string): PlainExportTarget => ({
      path,
      exists: this.repository.getFile(path) !== null,
      content,
    });
    // A note or a passage goes in the folder named after its project, where
    // the whole manuscript's files go; one of no project has no such folder
    // and goes straight into the export folder.
    const under = project === null ? "" : `${safeFileName(project.title)}/`;
    const pathFor = (name: string): string =>
      normalizePath(`${base}${under}${safeFileName(name)}.${options.format}`);
    if (!isPlainExportFormat(options.format)) {
      return this.planDressed(project, scope, options, base, pathFor);
    }
    if (scope.kind === "segment") {
      const note = await this.noteText(project, scope.path, options);
      if (note.content.length === 0) return { targets: [], leftover: [] };
      const path = this.clearOfNote(
        pathFor(this.noteFileName(project, scope.path, note.title)),
        scope.path,
      );
      return { targets: [target(path, note.content)], leftover: [] };
    }
    if (scope.kind === "passage") {
      // The words as selected, read the way a note is: a passage is no note,
      // so nothing in it was written by the plugin to be left out.
      const content = exportProse(scope.text, [], {
        indent: options.indent,
        paragraphSpacing: options.paragraphSpacing,
        script:
          project === null
            ? exportScriptOf(scope.text)
            : exportScriptOfLanguage(project.locale),
      });
      if (content.length === 0) return { targets: [], leftover: [] };
      // The first number no file holds yet, so one passage never writes
      // over another taken from the same place.
      let number = 1;
      while (this.repository.getFile(pathFor(scope.name(number))) !== null) number += 1;
      return { targets: [target(pathFor(scope.name(number)), content)], leftover: [] };
    }
    if (project === null) return { targets: [], leftover: [] };
    const title = safeFileName(project.title);
    const chapters: { path: string; title: string; text: string }[] = [];
    for (const segment of await this.manuscript.listSegments(project)) {
      const content = await this.manuscript.readSegment(segment.path);
      chapters.push({
        path: segment.path,
        title: segment.title,
        text: this.textOf(project, content.body, options),
      });
    }
    if (options.layout === "single") {
      const content = joinChapters(
        chapters.map((chapter) => chapter.text),
        options.separator,
      );
      if (content.length === 0) return { targets: [], leftover: [] };
      return {
        targets: [target(normalizePath(`${base}${title}.${options.format}`), content)],
        leftover: [],
      };
    }
    const targets: ManuscriptExportTarget[] = [];
    if (options.numbered) {
      chapters.forEach((chapter, index) => {
        if (chapter.text.length === 0) return;
        targets.push(
          target(
            normalizePath(
              `${base}${title}/${exportFileName(
                index,
                chapters.length,
                safeFileName(chapter.title),
                options.format,
              )}`,
            ),
            chapter.text,
          ),
        );
      });
      return { targets, leftover: [] };
    }
    // Unnumbered, a note's file goes by the name the note is exported
    // under on its own, so both ways of exporting it write the one file.
    const shared = this.sharedNames(project);
    const apart = this.apart();
    for (const chapter of chapters) {
      if (chapter.text.length === 0) continue;
      targets.push(
        ...(await apart(
          this.noteFileName(project, chapter.path, chapter.title, shared),
          (name) => [target(this.clearOfNote(pathFor(name), chapter.path), chapter.text)],
        )),
      );
    }
    return { targets, leftover: [] };
  }

  /**
   * The same plan for a dressed format: the same files under the same
   * names, numbered or not, each holding its notes in blocks for whoever
   * draws it. A note that says nothing makes no file and stands in none,
   * and a note on its own or a passage has nothing between notes to say.
   *
   * Pictures differ in two things. A picture holds one note, so the whole
   * manuscript is always a picture or more for each note. And a note cut
   * into several pictures is several files, its name numbered in each.
   */
  private async planDressed(
    project: ProjectRef | null,
    scope: ManuscriptExportScope,
    options: ManuscriptExportOptions,
    base: string,
    pathFor: (name: string) => string,
  ): Promise<ManuscriptExportPlan> {
    const draw = this.drawer(options);
    const target = (path: string, render: () => Promise<ArrayBuffer>): DrawnExportTarget => ({
      path,
      exists: this.repository.getFile(path) !== null,
      render,
    });
    // Each set of pictures made here, beside the pictures an earlier export
    // left under the same name, and the note they are of where they are of
    // one. A set made under a name that then gave way to another note's
    // files is listed too, and passed over at the end.
    const sets: { made: DrawnExportTarget[]; earlier: string[]; note: string | null }[] = [];
    // The files one document makes under a name: the one file, or a
    // picture for each stretch the document is cut into.
    const files = async (
      document: ExportDocument,
      name: string,
      pathOf: (name: string) => string,
      note: string | null = null,
    ): Promise<DrawnExportTarget[]> => {
      if (draw.kind === "file") {
        return [target(pathOf(name), () => draw.render(document))];
      }
      const dress: ImageDress = {
        height: options.imageHeight,
        watermark: options.watermark,
        author: options.author,
        style: options.watermarkStyle,
        pageNumbers: options.pageNumbers,
      };
      const count = await draw.images.count(document, dress);
      const made = imagePieceNames(name, count).map((piece, index) =>
        target(pathOf(piece), () => draw.images.draw(document, index, count, dress)),
      );
      sets.push({
        made,
        earlier: imageNamesLeft(
          name,
          (piece) => this.repository.getFile(pathOf(piece)) !== null,
        ).map(pathOf),
        note: note === null ? null : normalizePath(note),
      });
      return made;
    };
    /**
     * The plan that writes these files. Beside them it names the pictures
     * an earlier export left under the same names and this one does not
     * write. The one picture a note of the project goes out as on its own
     * is that note's: it is left over only under the note itself, now cut
     * into several, and never under another whose numbered pictures are
     * named as it is.
     */
    const planOf = (targets: DrawnExportTarget[]): ManuscriptExportPlan => {
      const kept = new Set(targets);
      const written = new Set(targets.map((file) => file.path.toLowerCase()));
      const left = new Map<string, { path: string; note: string | null }>();
      for (const set of sets) {
        if (!set.made.some((file) => kept.has(file))) continue;
        for (const path of set.earlier) {
          const key = path.toLowerCase();
          if (!written.has(key) && !left.has(key)) left.set(key, { path, note: set.note });
        }
      }
      if (left.size > 0 && project !== null) {
        const shared = this.sharedNames(project);
        for (const file of this.repository.listFilesBelow(project.rootPath)) {
          if (!file.path.endsWith(".md")) continue;
          const alone = this.noteFileName(project, file.path, fileStem(file.path), shared);
          const key = pathFor(alone).toLowerCase();
          const found = left.get(key);
          if (found !== undefined && found.note !== file.path) left.delete(key);
        }
      }
      return { targets, leftover: [...left.values()].map((found) => found.path) };
    };
    const documentOf = (
      title: string,
      notes: ExportNote[],
      words: string,
      separator: ExportSeparator,
    ): ExportDocument => this.documentFor(project, title, notes, words, separator);
    if (scope.kind === "segment") {
      const { body, kind } = await this.noteBody(scope.path);
      const blocks = exportBlocks(body, pluginWrittenRanges(body, kind));
      if (blocks.length === 0) return { targets: [], leftover: [] };
      const title = fileStem(normalizePath(scope.path));
      return planOf(
        await files(
          documentOf(title, [{ title, blocks }], body, "blank"),
          this.noteFileName(project, scope.path, title),
          pathFor,
          scope.path,
        ),
      );
    }
    if (scope.kind === "passage") {
      const blocks = exportBlocks(scope.text, []);
      if (blocks.length === 0) return { targets: [], leftover: [] };
      // A passage cut into pictures stands under its name numbered, so a
      // number is taken where the first of such pictures stands too.
      const taken = (name: string): boolean =>
        (draw.kind === "images" ? imageFirstNames(name) : [name]).some(
          (first) => this.repository.getFile(pathFor(first)) !== null,
        );
      let number = 1;
      while (taken(scope.name(number))) number += 1;
      const title = scope.name(number);
      return planOf(
        await files(
          documentOf(title, [{ title, blocks }], scope.text, "blank"),
          title,
          pathFor,
        ),
      );
    }
    if (project === null) return { targets: [], leftover: [] };
    const title = safeFileName(project.title);
    const listed = await this.listedNotes(project);
    if (layoutFor(options.format, options.layout) === "single") {
      const written = listed
        .map((entry) => entry.note)
        .filter((note) => note.blocks.length > 0);
      if (written.length === 0) return { targets: [], leftover: [] };
      return planOf(
        await files(
          documentOf(project.title, written, "", options.separator),
          title,
          (name) => normalizePath(`${base}${name}.${options.format}`),
        ),
      );
    }
    const targets: DrawnExportTarget[] = [];
    const shared = options.numbered ? null : this.sharedNames(project);
    const apart = this.apart();
    for (const [index, { path, note }] of listed.entries()) {
      if (note.blocks.length === 0) continue;
      const document = documentOf(note.title, [note], "", "blank");
      if (shared === null) {
        targets.push(
          ...(await files(
            document,
            safeFileName(note.title),
            (name) =>
              normalizePath(
                `${base}${title}/${exportFileName(index, listed.length, name, options.format)}`,
              ),
            path,
          )),
        );
        continue;
      }
      // Unnumbered, named as the note is on its own. Its pictures are
      // counted a second time only where a name had to give way.
      targets.push(
        ...(await apart(this.noteFileName(project, path, note.title, shared), (name) =>
          files(document, name, pathFor, path),
        )),
      );
    }
    return planOf(targets);
  }

  /** A document of a project's, or of none. The words say how they are set where no project's language does. */
  private documentFor(
    project: ProjectRef | null,
    title: string,
    notes: ExportNote[],
    words: string,
    separator: ExportSeparator,
  ): ExportDocument {
    return {
      title,
      notes,
      separator,
      language: project?.locale ?? null,
      script:
        project === null ? exportScriptOf(words) : exportScriptOfLanguage(project.locale),
    };
  }

  /** Every note of a project's manuscript in reading order, each as its blocks, whether or not it says anything. */
  private async listedNotes(project: ProjectRef): Promise<{ path: string; note: ExportNote }[]> {
    const listed: { path: string; note: ExportNote }[] = [];
    for (const segment of await this.manuscript.listSegments(project)) {
      const content = await this.manuscript.readSegment(segment.path);
      listed.push({
        path: segment.path,
        note: {
          title: segment.title,
          blocks: exportBlocks(content.body, pluginWrittenRanges(content.body, "draft")),
        },
      });
    }
    return listed;
  }

  /**
   * The documents a dressed export would draw, in their order, each as it
   * is handed to whoever draws it: what is shown to the author before
   * anything is written. A note on its own or a passage is one. A
   * manuscript is one document of all its notes where the format and the
   * layout keep it in one file, and otherwise a document for each note.
   * A note that says nothing is in none, and where nothing is said at all
   * there is no document.
   */
  async shown(
    project: ProjectRef | null,
    scope: ManuscriptExportScope,
    options: Pick<ManuscriptExportOptions, "format" | "layout" | "separator">,
  ): Promise<ExportDocument[]> {
    if (scope.kind === "segment") {
      const { body, kind } = await this.noteBody(scope.path);
      const blocks = exportBlocks(body, pluginWrittenRanges(body, kind));
      if (blocks.length === 0) return [];
      const title = fileStem(normalizePath(scope.path));
      return [this.documentFor(project, title, [{ title, blocks }], body, "blank")];
    }
    if (scope.kind === "passage") {
      const blocks = exportBlocks(scope.text, []);
      if (blocks.length === 0) return [];
      const title = scope.name(1);
      return [this.documentFor(project, title, [{ title, blocks }], scope.text, "blank")];
    }
    if (project === null) return [];
    const written = (await this.listedNotes(project))
      .map((entry) => entry.note)
      .filter((note) => note.blocks.length > 0);
    if (written.length === 0) return [];
    if (layoutFor(options.format, options.layout) === "single") {
      return [this.documentFor(project, project.title, written, "", options.separator)];
    }
    return written.map((note) => this.documentFor(project, note.title, [note], "", "blank"));
  }

  /**
   * What draws a document in the format the options name, on their paper
   * and with their marks, or a refusal where nothing here can. A Word file
   * carries no marks.
   */
  private drawer(
    options: Pick<
      ManuscriptExportOptions,
      "format" | "paper" | "watermark" | "author" | "watermarkStyle" | "pageNumbers"
    >,
  ): ExportDrawer {
    const { format, paper } = options;
    const port = this.rich;
    if (port !== null) {
      if (format === "docx") {
        return { kind: "file", render: (document) => port.word(document, paper) };
      }
      if (format === "png") return { kind: "images", images: port.images };
      const print = format === "pdf" ? port.pdf : null;
      if (print !== null) {
        const marks: PageMarks = {
          watermark: options.watermark,
          author: options.author,
          style: options.watermarkStyle,
          pageNumbers: options.pageNumbers,
        };
        return { kind: "file", render: (document) => print(document, paper, marks) };
      }
    }
    throw new ExportFormatUnavailableError(format);
  }

  /**
   * Writes every file the plan holds, over any that stands, and answers
   * their paths. A dressed file is drawn here, one at a time, and written
   * before the next is drawn. A note's pictures stand together in the
   * plan, so whoever draws them lays the note out once for all of them.
   *
   * The pictures an earlier export left go to the trash last, once every
   * new file stands, so an export that stops half way has taken nothing
   * away. One that has gone by then is gone, which is all that was asked.
   */
  async write(plan: ManuscriptExportPlan): Promise<string[]> {
    for (const target of plan.targets) {
      if ("render" in target) {
        await createOrUpdateBinaryFile(this.repository, target.path, await target.render());
      } else {
        await createOrUpdatePlainFile(this.repository, target.path, target.content);
      }
    }
    for (const path of plan.leftover) {
      if (this.repository.getFile(path) !== null) await this.repository.trashFile(path);
    }
    return plan.targets.map((target) => target.path);
  }

  /**
   * Whether the folder lies inside the project -- at or below the project's
   * own folder -- where anything written is read as the project's: a folder
   * made under a definition tree is raised as a node of it, a note under the
   * manuscript as a chapter. A project standing at the Vault root has no
   * folder of its own to keep out of, so there the manuscript folders alone
   * are refused.
   */
  private insideProject(project: ProjectRef, folder: string): boolean {
    const root = normalizeFolder(project.rootPath);
    if (root.length === 0) {
      const base = folder.length === 0 ? "" : `${folder}/`;
      return this.manuscript.isInManuscriptFolder(project, `${base}export.md`);
    }
    return folder === root || folder.startsWith(`${root}/`);
  }

  private textOf(
    project: ProjectRef,
    body: string,
    options: Pick<ManuscriptExportOptions, "indent" | "paragraphSpacing">,
  ): string {
    return exportProse(body, pluginWrittenRanges(body, "draft"), {
      indent: options.indent,
      paragraphSpacing: options.paragraphSpacing,
      script: exportScriptOfLanguage(project.locale),
    });
  }

  /**
   * One note on its own, named and laid out as its file will be. The
   * sections the plugin wrote are left out by the kind the note declares --
   * a character's generated views as surely as a chapter's -- and a note
   * that declares none is read as a chapter, which leaves out nothing from
   * a note that holds no chapter's sections. The indent is its project's
   * language's, or, for a note of no project, the one its own words ask for.
   */
  private async noteText(
    project: ProjectRef | null,
    path: string,
    options: Pick<ManuscriptExportOptions, "indent" | "paragraphSpacing">,
  ): Promise<{ title: string; content: string }> {
    const { body, kind } = await this.noteBody(path);
    return {
      title: fileStem(normalizePath(path)),
      content: exportProse(body, pluginWrittenRanges(body, kind), {
        indent: options.indent,
        paragraphSpacing: options.paragraphSpacing,
        script:
          project === null
            ? exportScriptOf(body)
            : exportScriptOfLanguage(project.locale),
      }),
    };
  }

  /**
   * A note's body and the kind it declares. Frontmatter that will not read
   * keeps no words from the export: the body begins past its closing fence
   * all the same, and is read as a chapter, declaring nothing.
   */
  private async noteBody(path: string): Promise<{ body: string; kind: DocumentType }> {
    const record = await this.repository.tryReadManaged(path);
    if (record !== null) {
      const declared = documentTypeOf(record.frontmatter);
      return { body: record.body, kind: isDocumentType(declared) ? declared : "draft" };
    }
    const content = await this.repository.readPlainFile(path);
    if (content === null) throw new ManagedFileNotFoundError(normalizePath(path));
    return { body: content.slice(frontmatterLength(content)), kind: "draft" };
  }

  /**
   * The name one note's file goes by: its own, or, where another note of the
   * project has the same name, its own with the folders it stands in below
   * the project, so two such notes never write one file. A chapter keeps its
   * name as long as no other note shares it. Whoever names every note of a
   * manuscript hands in the shared names, read once for them all.
   */
  private noteFileName(
    project: ProjectRef | null,
    path: string,
    stem: string,
    known?: ReadonlySet<string>,
  ): string {
    if (project === null) return stem;
    const own = normalizePath(path);
    const name = stem.toLowerCase();
    const shared =
      known?.has(name) ??
      this.repository
        .listFilesBelow(project.rootPath)
        .some(
          (file) =>
            file.path !== own &&
            file.path.endsWith(".md") &&
            fileStem(file.path).toLowerCase() === name,
        );
    if (!shared) return stem;
    const root = normalizeFolder(project.rootPath);
    const parent = own.slice(0, Math.max(0, own.lastIndexOf("/")));
    const below =
      root.length === 0
        ? parent
        : parent === root
          ? ""
          : parent.startsWith(`${root}/`)
            ? parent.slice(root.length + 1)
            : parent;
    return below.length === 0 ? stem : `${stem} (${below.split("/").join(" - ")})`;
  }

  /**
   * The path a note's plain text is written at, refused where it is the
   * note's own: a note standing where its export goes would be written over
   * by its own plain text, whatever the case of the two names.
   */
  private clearOfNote(path: string, note: string): string {
    if (path.toLowerCase() === normalizePath(note).toLowerCase()) {
      throw new ExportOverSourceError(path);
    }
    return path;
  }

  /** The names, in lower case, that more than one note below the project goes by. */
  private sharedNames(project: ProjectRef): Set<string> {
    const once = new Set<string>();
    const shared = new Set<string>();
    for (const file of this.repository.listFilesBelow(project.rootPath)) {
      if (!file.path.endsWith(".md")) continue;
      const name = fileStem(file.path).toLowerCase();
      if (once.has(name)) shared.add(name);
      else once.add(name);
    }
    return shared;
  }

  /**
   * Keeps the files of one export apart where no number in their names
   * does. A note's files are made under its name. Where one of them would
   * stand where a file of this export already does, whatever the case of
   * the two names, they are made under its name with the first number
   * after it that leaves them all free. So no two notes ever write one
   * file: two whose names differ only in what a file name cannot hold, or
   * a note named as another's second picture is.
   */
  private apart(): <T extends ExportTargetPlace>(
    name: string,
    make: (name: string) => T[] | Promise<T[]>,
  ) => Promise<T[]> {
    const taken = new Set<string>();
    return async (name, make) => {
      for (let number = 1; ; number += 1) {
        const made = await make(number === 1 ? name : `${name} (${String(number)})`);
        const paths = made.map((file) => file.path.toLowerCase());
        if (paths.every((path) => !taken.has(path))) {
          for (const path of paths) taken.add(path);
          return made;
        }
      }
    };
  }
}

/** A folder as stored: no leading or trailing slashes, the root as nothing. */
function normalizeFolder(folder: string): string {
  const trimmed = folder.trim();
  if (trimmed.length === 0 || /^\/+$/u.test(trimmed)) return "";
  return normalizePath(trimmed);
}
