import { normalizePath } from "obsidian";

import {
  exportBlocks,
  exportFileName,
  exportProse,
  exportScriptOf,
  exportScriptOfLanguage,
  fileStem,
  imageFirstNames,
  imagePieceNames,
  isDocumentType,
  isPlainExportFormat,
  joinChapters,
  layoutFor,
  safeFileName,
  separatorFor,
  type DocumentType,
  type ExportDocument,
  type ExportFormat,
  type ExportLayout,
  type ExportNote,
  type ExportPaper,
  type ExportSeparator,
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

/**
 * The options as someone who writes plain files alone is told them: a
 * dressed format reads as plain text, and a new page as the blank line
 * plain text has in its place.
 */
export function plainExportOptions(
  options: ManuscriptExportOptions,
): ManuscriptExportOptions {
  const format = isPlainExportFormat(options.format) ? options.format : "txt";
  return { ...options, format, separator: separatorFor(format, options.separator) };
}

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
 * What draws one document as pictures. A document too tall for one picture
 * is cut into several, and how many is asked before any is drawn, so each
 * can be given its file's name first.
 */
export interface ImageExportPort {
  /** How many pictures the document takes. Never none. */
  count(document: ExportDocument): Promise<number>;
  /** One of them, by its place, of as many as `count` answered. */
  draw(document: ExportDocument, index: number, count: number): Promise<ArrayBuffer>;
}

/**
 * What draws the files that are more than text. The service says what
 * stands in each and where it goes, and never touches a window itself.
 */
export interface RichExportPort {
  /** One document as a Word file, laid out for a paper. */
  word(document: ExportDocument, paper: ExportPaper): Promise<ArrayBuffer>;
  /**
   * One document as a PDF on a paper, or null where this device has nothing
   * to print with: a phone or a tablet, or a desktop whose shell cannot be
   * reached.
   */
  pdf: ((document: ExportDocument, paper: ExportPaper) => Promise<ArrayBuffer>) | null;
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
 * file, or the whole book as one file per note in a folder. The text is the
 * count's own reading of each note, the same extraction the word count and
 * the analysis read through. As plain text it is laid out under the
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
   * already stands at its path. A note with no writing in it makes no file;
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
      if (note.content.length === 0) return { targets: [] };
      const path = pathFor(this.noteFileName(project, scope.path, note.title));
      // A note standing in the export folder itself would be written over by
      // its own plain text: refused, whatever the case of the two names.
      if (path.toLowerCase() === normalizePath(scope.path).toLowerCase()) {
        throw new ExportOverSourceError(path);
      }
      return { targets: [target(path, note.content)] };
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
      if (content.length === 0) return { targets: [] };
      // The first number no file holds yet, so one passage never writes
      // over another taken from the same place.
      let number = 1;
      while (this.repository.getFile(pathFor(scope.name(number))) !== null) number += 1;
      return { targets: [target(pathFor(scope.name(number)), content)] };
    }
    if (project === null) return { targets: [] };
    const title = safeFileName(project.title);
    const chapters: { title: string; text: string }[] = [];
    for (const segment of await this.manuscript.listSegments(project)) {
      const content = await this.manuscript.readSegment(segment.path);
      chapters.push({
        title: segment.title,
        text: this.textOf(project, content.body, options),
      });
    }
    if (options.layout === "single") {
      const content = joinChapters(
        chapters.map((chapter) => chapter.text),
        options.separator,
      );
      if (content.length === 0) return { targets: [] };
      return {
        targets: [target(normalizePath(`${base}${title}.${options.format}`), content)],
      };
    }
    const targets: ManuscriptExportTarget[] = [];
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
    return { targets };
  }

  /**
   * The same plan for a dressed format: the same files under the same
   * names, each holding its notes in blocks for whoever draws it. A note
   * that says nothing makes no file and stands in none, and a note on its
   * own or a passage has nothing between notes to say.
   *
   * Pictures differ in two things. A picture holds one note, so the whole
   * manuscript is always a picture or more for each note. And a note too
   * tall for one picture is several files, its name numbered in each.
   */
  private async planDressed(
    project: ProjectRef | null,
    scope: ManuscriptExportScope,
    options: ManuscriptExportOptions,
    base: string,
    pathFor: (name: string) => string,
  ): Promise<ManuscriptExportPlan> {
    const draw = this.drawer(options.format, options.paper);
    const target = (path: string, render: () => Promise<ArrayBuffer>): DrawnExportTarget => ({
      path,
      exists: this.repository.getFile(path) !== null,
      render,
    });
    // The files one document makes under a name: the one file, or a
    // picture for each stretch the document is cut into.
    const files = async (
      document: ExportDocument,
      name: string,
      pathOf: (name: string) => string,
    ): Promise<DrawnExportTarget[]> => {
      if (draw.kind === "file") {
        return [target(pathOf(name), () => draw.render(document))];
      }
      const count = await draw.images.count(document);
      return imagePieceNames(name, count).map((piece, index) =>
        target(pathOf(piece), () => draw.images.draw(document, index, count)),
      );
    };
    // The words say how they are set where no project's language does.
    const documentOf = (
      title: string,
      notes: ExportNote[],
      words: string,
      separator: ExportSeparator,
    ): ExportDocument => ({
      title,
      notes,
      separator,
      language: project?.locale ?? null,
      script:
        project === null ? exportScriptOf(words) : exportScriptOfLanguage(project.locale),
    });
    if (scope.kind === "segment") {
      const { body, kind } = await this.noteBody(scope.path);
      const blocks = exportBlocks(body, pluginWrittenRanges(body, kind));
      if (blocks.length === 0) return { targets: [] };
      const title = fileStem(normalizePath(scope.path));
      return {
        targets: await files(
          documentOf(title, [{ title, blocks }], body, "blank"),
          this.noteFileName(project, scope.path, title),
          pathFor,
        ),
      };
    }
    if (scope.kind === "passage") {
      const blocks = exportBlocks(scope.text, []);
      if (blocks.length === 0) return { targets: [] };
      // A passage cut into pictures stands under its name numbered, so a
      // number is taken where the first of such pictures stands too.
      const taken = (name: string): boolean =>
        (draw.kind === "images" ? imageFirstNames(name) : [name]).some(
          (first) => this.repository.getFile(pathFor(first)) !== null,
        );
      let number = 1;
      while (taken(scope.name(number))) number += 1;
      const title = scope.name(number);
      return {
        targets: await files(
          documentOf(title, [{ title, blocks }], scope.text, "blank"),
          title,
          pathFor,
        ),
      };
    }
    if (project === null) return { targets: [] };
    const title = safeFileName(project.title);
    const notes: ExportNote[] = [];
    for (const segment of await this.manuscript.listSegments(project)) {
      const content = await this.manuscript.readSegment(segment.path);
      notes.push({
        title: segment.title,
        blocks: exportBlocks(content.body, pluginWrittenRanges(content.body, "draft")),
      });
    }
    if (layoutFor(options.format, options.layout) === "single") {
      const written = notes.filter((note) => note.blocks.length > 0);
      if (written.length === 0) return { targets: [] };
      return {
        targets: await files(
          documentOf(project.title, written, "", options.separator),
          title,
          (name) => normalizePath(`${base}${name}.${options.format}`),
        ),
      };
    }
    const targets: DrawnExportTarget[] = [];
    for (const [index, note] of notes.entries()) {
      if (note.blocks.length === 0) continue;
      targets.push(
        ...(await files(
          documentOf(note.title, [note], "", "blank"),
          safeFileName(note.title),
          (name) =>
            normalizePath(
              `${base}${title}/${exportFileName(index, notes.length, name, options.format)}`,
            ),
        )),
      );
    }
    return { targets };
  }

  /** What draws a document in the format and on the paper, or a refusal where nothing here can. */
  private drawer(format: ExportFormat, paper: ExportPaper): ExportDrawer {
    const port = this.rich;
    if (port !== null) {
      if (format === "docx") {
        return { kind: "file", render: (document) => port.word(document, paper) };
      }
      if (format === "png") return { kind: "images", images: port.images };
      const print = format === "pdf" ? port.pdf : null;
      if (print !== null) return { kind: "file", render: (document) => print(document, paper) };
    }
    throw new ExportFormatUnavailableError(format);
  }

  /**
   * Writes every file the plan holds, over any that stands, and answers
   * their paths. A dressed file is drawn here, one at a time, and written
   * before the next is drawn. A note's pictures stand together in the
   * plan, so whoever draws them lays the note out once for all of them.
   */
  async write(plan: ManuscriptExportPlan): Promise<string[]> {
    for (const target of plan.targets) {
      if ("render" in target) {
        await createOrUpdateBinaryFile(this.repository, target.path, await target.render());
      } else {
        await createOrUpdatePlainFile(this.repository, target.path, target.content);
      }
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
   * name as long as no other note shares it.
   */
  private noteFileName(project: ProjectRef | null, path: string, stem: string): string {
    if (project === null) return stem;
    const own = normalizePath(path);
    const name = stem.toLowerCase();
    const shared = this.repository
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
}

/** A folder as stored: no leading or trailing slashes, the root as nothing. */
function normalizeFolder(folder: string): string {
  const trimmed = folder.trim();
  if (trimmed.length === 0 || /^\/+$/u.test(trimmed)) return "";
  return normalizePath(trimmed);
}
