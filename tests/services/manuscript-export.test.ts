import { beforeEach, describe, expect, it } from "vitest";

import {
  DEFAULT_MANUSCRIPT_PRESENTATION,
  DEFAULT_WATERMARK_STYLE,
  docxFile,
  exportLineText,
  resolveExportLook,
  type ExportDocument,
} from "../../src/domain";
import {
  ExportFormatUnavailableError,
  ExportIntoManuscriptError,
  ExportOverSourceError,
  SnowflakeProjectService,
  projectExportRoot,
  type ManuscriptExportOptions,
  type ManuscriptExportTarget,
  type ProjectSnapshot,
} from "../../src/services";
import { createFakeEnvironment, type FakeVault } from "../helpers/fake-vault";

const DRAFT = "Snowflake Projects/Novel/50_Manuscript/Draft.md";

/** A planned file's text, where it is a file of plain text. */
const textOf = (target: ManuscriptExportTarget): string | null =>
  "content" in target ? target.content : null;

describe("ManuscriptExportService", () => {
  let fakeVault: FakeVault;
  let service: SnowflakeProjectService;
  let project: ProjectSnapshot;
  const options: ManuscriptExportOptions = {
    folder: "Out",
    format: "txt",
    indent: true,
    paragraphSpacing: true,
    layout: "single",
    separator: "rule",
    paper: "a4",
    numbered: true,
    imageHeight: null,
    watermark: "",
    author: "",
    watermarkStyle: DEFAULT_WATERMARK_STYLE,
    pageNumbers: true,
  };

  beforeEach(async () => {
    const environment = createFakeEnvironment();
    fakeVault = environment.fakeVault;
    service = new SnowflakeProjectService(
      environment.vault,
      environment.fileManager,
      environment.metadataCache,
    );
    project = await service.createProject({ title: "Novel", locale: "en" });
    await service.manuscript.writeSegment(DRAFT, "# One\n\nFirst **bold** words.\n");
    const second = await service.manuscript.appendSegment(project, "Two");
    await service.manuscript.writeSegment(
      second,
      "# Two\n\nSee [[Character/Alice|Alice]] %% hidden %% now.\n\n\nAfter a gap.\n",
    );
  });

  it("writes the whole manuscript as one plain file in reading order", async () => {
    const plan = await service.exporter.plan(project, { kind: "manuscript" }, options);
    expect(plan.targets.map((target) => [target.path, target.exists])).toEqual([
      ["Out/Novel.txt", false],
    ]);
    const written = await service.exporter.write(plan);
    expect(written).toEqual(["Out/Novel.txt"]);
    expect(fakeVault.contents.get("Out/Novel.txt")).toBe(
      "One\n\n\u2003\u2003First bold words.\n\n----------\n\nTwo\n\n\u2003\u2003See Alice now.\n\n\n\u2003\u2003After a gap.\n",
    );
  });

  it("writes one numbered file per note in a folder named after the project", async () => {
    const plan = await service.exporter.plan(
      project,
      { kind: "manuscript" },
      { ...options, layout: "folder", format: "md", indent: false },
    );
    await service.exporter.write(plan);
    expect(plan.targets.map((target) => target.path)).toEqual([
      "Out/Novel/0001 Draft.md",
      "Out/Novel/0002 Two.md",
    ]);
    expect(fakeVault.contents.get("Out/Novel/0001 Draft.md")).toBe(
      "One\n\nFirst bold words.\n",
    );
  });

  it("names each note's file as the note is named on its own where the files are not numbered", async () => {
    const unnumbered: ManuscriptExportOptions = {
      ...options,
      layout: "folder",
      format: "md",
      indent: false,
      numbered: false,
    };
    const plan = await service.exporter.plan(project, { kind: "manuscript" }, unnumbered);
    expect(plan.targets.map((target) => target.path)).toEqual([
      "Out/Novel/Draft.md",
      "Out/Novel/Two.md",
    ]);
    // The file a note is given on its own is the file it is given among the others.
    const alone = await service.exporter.plan(project, { kind: "segment", path: DRAFT }, unnumbered);
    expect(alone.targets.map((target) => target.path)).toEqual(["Out/Novel/Draft.md"]);
    await service.exporter.write(plan);
    expect(fakeVault.contents.get("Out/Novel/Draft.md")).toBe("One\n\nFirst bold words.\n");
    // One file is one file, numbered or not.
    const single = await service.exporter.plan(
      project,
      { kind: "manuscript" },
      { ...unnumbered, layout: "single" },
    );
    expect(single.targets.map((target) => target.path)).toEqual(["Out/Novel.md"]);
  });

  it("keeps two notes of one name apart by their folders where no number does", async () => {
    await fakeVault.seedFile("Snowflake Projects/Novel/20_Character/Two.md", "Another Two.\n");
    const plan = await service.exporter.plan(
      project,
      { kind: "manuscript" },
      { ...options, layout: "folder", numbered: false },
    );
    expect(plan.targets.map((target) => target.path)).toEqual([
      "Out/Novel/Draft.txt",
      "Out/Novel/Two (50_Manuscript).txt",
    ]);
    // Numbered, the place in each name keeps them apart already.
    const numbered = await service.exporter.plan(
      project,
      { kind: "manuscript" },
      { ...options, layout: "folder" },
    );
    expect(numbered.targets.map((target) => target.path)).toEqual([
      "Out/Novel/0001 Draft.txt",
      "Out/Novel/0002 Two.txt",
    ]);
  });

  it("writes one note on its own, and copies the same text", async () => {
    const plan = await service.exporter.plan(
      project,
      { kind: "segment", path: DRAFT },
      { ...options, paragraphSpacing: false },
    );
    expect(plan.targets.map((target) => target.path)).toEqual(["Out/Novel/Draft.txt"]);
    await service.exporter.write(plan);
    expect(fakeVault.contents.get("Out/Novel/Draft.txt")).toBe("One\n\u2003\u2003First bold words.\n");
    expect(
      await service.exporter.segmentText(project, DRAFT, {
        ...options,
        paragraphSpacing: false,
      }),
    ).toBe("One\n\u2003\u2003First bold words.\n");
  });

  it("writes a passage under the first number its name has free, read as the note's words are", async () => {
    const name = (number: number): string => `Draft (excerpt ${number})`;
    const plan = await service.exporter.plan(
      project,
      { kind: "passage", name, text: "First **bold** words.\n\nSee [[Character/Alice|Alice]]." },
      options,
    );
    expect(plan.targets.map((target) => [target.path, target.exists])).toEqual([
      ["Out/Novel/Draft (excerpt 1).txt", false],
    ]);
    await service.exporter.write(plan);
    expect(fakeVault.contents.get("Out/Novel/Draft (excerpt 1).txt")).toBe(
      "\u2003\u2003First bold words.\n\n\u2003\u2003See Alice.\n",
    );
    // A second passage from the same place takes the next number.
    const second = await service.exporter.plan(project, { kind: "passage", name, text: "More." }, options);
    expect(second.targets.map((target) => [target.path, target.exists])).toEqual([
      ["Out/Novel/Draft (excerpt 2).txt", false],
    ]);
    // Words that come to nothing make no file.
    const empty = await service.exporter.plan(
      project,
      { kind: "passage", name, text: "%% hidden %%" },
      options,
    );
    expect(empty.targets).toEqual([]);
  });

  it("writes a note of no project straight into the export folder, indented as its words ask", async () => {
    await fakeVault.seedFile("Loose/Idea.md", "# Idea\n\nA **plain** thought.\n");
    await fakeVault.seedFile("Loose/想法.md", "# 想法\n\n一个**简单**的念头。\n");
    const plan = await service.exporter.plan(
      null,
      { kind: "segment", path: "Loose/Idea.md" },
      { ...options, paragraphSpacing: false },
    );
    expect(plan.targets.map((target) => [target.path, textOf(target)])).toEqual([
      ["Out/Idea.txt", "Idea\n\u2003\u2003A plain thought.\n"],
    ]);
    expect(
      await service.exporter.segmentText(null, "Loose/想法.md", {
        indent: true,
        paragraphSpacing: false,
      }),
    ).toBe("想法\n\u3000\u3000一个简单的念头。\n");
    // A note of no project is never part of a manuscript.
    expect((await service.exporter.plan(null, { kind: "manuscript" }, options)).targets).toEqual([]);
  });

  it("leaves out the sections the plugin wrote by the kind the note declares", async () => {
    const path = "Snowflake Projects/Novel/20_Character/Alice.md";
    await fakeVault.seedFile(
      path,
      [
        "---",
        "snowflake-document: character",
        "---",
        "# Alice",
        "",
        "<!-- snowflake:section:character-fields:start -->",
        "> [!info] Character overview",
        "> **Role**: lead",
        "<!-- snowflake:section:character-fields:end -->",
        "",
        "She keeps the lighthouse.",
        "",
      ].join("\n"),
    );
    const plan = await service.exporter.plan(
      project,
      { kind: "segment", path },
      { ...options, paragraphSpacing: false },
    );
    expect(plan.targets.map((target) => [target.path, textOf(target)])).toEqual([
      ["Out/Novel/Alice.txt", "Alice\n\u2003\u2003She keeps the lighthouse.\n"],
    ]);
  });

  it("refuses to write a note of no project over itself", async () => {
    await fakeVault.seedFile("Out/Idea.md", "# Idea\n\nA thought.\n");
    await expect(
      service.exporter.plan(
        null,
        { kind: "segment", path: "Out/Idea.md" },
        { ...options, format: "md" },
      ),
    ).rejects.toBeInstanceOf(ExportOverSourceError);
    // Another format is another file, and goes ahead.
    expect(
      (await service.exporter.plan(null, { kind: "segment", path: "Out/Idea.md" }, options)).targets.map(
        (target) => target.path,
      ),
    ).toEqual(["Out/Idea.txt"]);
  });

  it("exports a note whose frontmatter will not read, from past its closing fence", async () => {
    await fakeVault.seedFile("Loose/Broken.md", "---\ntitle: a: b\n---\nThe words stay.\n");
    const plan = await service.exporter.plan(
      null,
      { kind: "segment", path: "Loose/Broken.md" },
      { ...options, indent: false, paragraphSpacing: false },
    );
    expect(plan.targets.map((target) => [target.path, textOf(target)])).toEqual([
      ["Out/Broken.txt", "The words stay.\n"],
    ]);
  });

  it("names a note after its folders when another note of the project shares its name", async () => {
    const alice = "Snowflake Projects/Novel/20_Character/Alice/Notes.md";
    const harbor = "Snowflake Projects/Novel/60_Worldbuilding/Harbor/Notes.md";
    await fakeVault.seedFile(alice, "She keeps the lighthouse.\n");
    await fakeVault.seedFile(harbor, "Boats come in at dusk.\n");
    const paths = async (path: string): Promise<string[]> =>
      (await service.exporter.plan(project, { kind: "segment", path }, options)).targets.map(
        (target) => target.path,
      );
    expect(await paths(alice)).toEqual(["Out/Novel/Notes (20_Character - Alice).txt"]);
    expect(await paths(harbor)).toEqual(["Out/Novel/Notes (60_Worldbuilding - Harbor).txt"]);
    // A name no other note shares stays as it is.
    expect(await paths(DRAFT)).toEqual(["Out/Novel/Draft.txt"]);
  });

  it("says which files already stand, and writes over them when told to", async () => {
    const first = await service.exporter.plan(project, { kind: "manuscript" }, options);
    await service.exporter.write(first);
    await service.manuscript.writeSegment(DRAFT, "# One\n\nChanged words.\n");
    const again = await service.exporter.plan(project, { kind: "manuscript" }, options);
    expect(again.targets[0]?.exists).toBe(true);
    await service.exporter.write(again);
    expect(fakeVault.contents.get("Out/Novel.txt")).toContain("Changed words.");
  });

  it("refuses a folder inside the manuscript before planning anything", async () => {
    await expect(
      service.exporter.plan(
        project,
        { kind: "manuscript" },
        { ...options, folder: "Snowflake Projects/Novel/50_Manuscript" },
      ),
    ).rejects.toBeInstanceOf(ExportIntoManuscriptError);
    await expect(
      service.exporter.plan(
        project,
        { kind: "manuscript" },
        { ...options, folder: "Snowflake Projects/Novel/50_Manuscript/Part One" },
      ),
    ).rejects.toThrow(/50_Manuscript/u);
  });

  it("takes the Vault root as a folder, and leaves out a note with nothing to say", async () => {
    const empty = await service.manuscript.appendSegment(project, "Empty");
    await service.manuscript.writeSegment(empty, "\n\n");
    const plan = await service.exporter.plan(
      project,
      { kind: "manuscript" },
      { ...options, folder: "/", layout: "folder" },
    );
    expect(plan.targets.map((target) => target.path)).toEqual([
      "Novel/0001 Draft.txt",
      "Novel/0002 Two.txt",
    ]);
    expect(
      (await service.exporter.plan(project, { kind: "segment", path: empty }, options))
        .targets,
    ).toEqual([]);
  });

  it("names the default export folder beside the projects", () => {
    expect(projectExportRoot("")).toBe("Snowflake Export");
    expect(projectExportRoot("Writing")).toBe("Writing/Snowflake Export");
  });

  it("indents a Chinese project with full-width spaces", async () => {
    const zh = await service.createProject({ title: "小说", locale: "zh-CN" });
    const draft = "Snowflake Projects/小说/50_正文/初稿.md";
    await service.manuscript.writeSegment(draft, "# 第一章\n\n第一段。\n");
    expect(
      await service.exporter.segmentText(zh, draft, {
        indent: true,
        paragraphSpacing: true,
      }),
    ).toBe("第一章\n\n　　第一段。\n");
  });
});

describe("ManuscriptExportService, dressed formats", () => {
  let fakeVault: FakeVault;
  let service: SnowflakeProjectService;
  let project: ProjectSnapshot;
  /** Every document the port was asked to draw, in order. */
  let drawn: ExportDocument[];
  /** Every document whose pictures were counted, in order, and how many a document of a name takes. */
  let counted: ExportDocument[];
  let cut: Record<string, number>;
  /** Every picture drawn, in order: whose, which, and of how many. */
  let pictures: string[];
  let trashed: string[];
  const options: ManuscriptExportOptions = {
    folder: "Out",
    format: "docx",
    indent: true,
    paragraphSpacing: true,
    layout: "single",
    separator: "page",
    paper: "a4",
    numbered: true,
    imageHeight: null,
    watermark: "",
    author: "",
    watermarkStyle: DEFAULT_WATERMARK_STYLE,
    pageNumbers: true,
  };
  const bytes = (words: string): ArrayBuffer => new TextEncoder().encode(words).buffer;
  const written = (path: string): string =>
    new TextDecoder().decode(fakeVault.binaryContents.get(path) ?? new ArrayBuffer(0));
  /** Draws pictures as words saying which they are, one a document unless `cut` says more. */
  const images = {
    count: async (document: ExportDocument): Promise<number> => {
      counted.push(document);
      return cut[document.title] ?? 1;
    },
    draw: async (document: ExportDocument, index: number, count: number): Promise<ArrayBuffer> => {
      pictures.push(`${document.title} ${String(index + 1)}/${String(count)}`);
      return bytes(`picture ${document.title} ${String(index + 1)} of ${String(count)}`);
    },
  };
  const pictured: ManuscriptExportOptions = {
    folder: "Out",
    format: "png",
    indent: true,
    paragraphSpacing: true,
    layout: "single",
    separator: "rule",
    paper: "a4",
    numbered: true,
    imageHeight: null,
    watermark: "",
    author: "",
    watermarkStyle: DEFAULT_WATERMARK_STYLE,
    pageNumbers: true,
  };
  /** A block as the words it says, a line to a row. */
  const said = (document: ExportDocument): string[][] =>
    document.notes.map((note) =>
      note.blocks.map((block) => block.lines.map(exportLineText).join(" / ")),
    );

  beforeEach(async () => {
    const environment = createFakeEnvironment();
    fakeVault = environment.fakeVault;
    service = new SnowflakeProjectService(
      environment.vault,
      environment.fileManager,
      environment.metadataCache,
    );
    trashed = environment.fakeFileManager.trashCalls;
    project = await service.createProject({ title: "Novel", locale: "en" });
    await service.manuscript.writeSegment(DRAFT, "# One\n\nFirst **bold** words.\nSame paragraph.\n");
    const second = await service.manuscript.appendSegment(project, "Two");
    await service.manuscript.writeSegment(
      second,
      "# Two\n\nSee [[Character/Alice|Alice]] %% hidden %% now.\n",
    );
    const empty = await service.manuscript.appendSegment(project, "Empty");
    await service.manuscript.writeSegment(empty, "\n\n");
    drawn = [];
    counted = [];
    cut = {};
    pictures = [];
    service.exporter.rich = {
      word: async (document) => {
        drawn.push(document);
        return bytes(`word ${String(drawn.length)}`);
      },
      pdf: async (document) => {
        drawn.push(document);
        return bytes(`pdf ${String(drawn.length)}`);
      },
      images,
    };
  });

  it("refuses a dressed format while nothing can draw it", async () => {
    service.exporter.rich = null;
    const refused = service.exporter.plan(project, { kind: "manuscript" }, options);
    await expect(refused).rejects.toBeInstanceOf(ExportFormatUnavailableError);
    await expect(refused).rejects.toMatchObject({ format: "docx" });
    // Plain text asks nothing of it.
    expect(
      (await service.exporter.plan(project, { kind: "manuscript" }, { ...options, format: "txt" }))
        .targets,
    ).toHaveLength(1);
  });

  it("plans the whole manuscript as one file of its notes, and draws nothing until it is written", async () => {
    const plan = await service.exporter.plan(project, { kind: "manuscript" }, options);
    expect(plan.targets.map((target) => [target.path, target.exists])).toEqual([
      ["Out/Novel.docx", false],
    ]);
    expect(plan.targets.map(textOf)).toEqual([null]);
    expect(drawn).toEqual([]);
    expect(await service.exporter.write(plan)).toEqual(["Out/Novel.docx"]);
    expect(written("Out/Novel.docx")).toBe("word 1");
    expect(drawn).toHaveLength(1);
    const document = drawn[0];
    if (document === undefined) throw new Error("nothing was drawn");
    // The note with nothing to say stands in no file. The others come in reading order.
    expect(document.notes.map((note) => note.title)).toEqual(["Draft", "Two"]);
    expect(said(document)).toEqual([
      ["One", "First bold words. / Same paragraph."],
      ["Two", "See Alice now."],
    ]);
    expect(document.notes[0]?.blocks.map((block) => [block.kind, block.level])).toEqual([
      ["heading", 1],
      ["paragraph", 0],
    ]);
    expect(document.notes[0]?.blocks[1]?.lines[0]?.runs).toEqual([
      { text: "First " },
      { text: "bold", bold: true },
      { text: " words." },
    ]);
    expect([document.separator, document.language, document.script]).toEqual(["page", "en", "latin"]);
    // The one file of a manuscript goes by the project's name.
    expect(document.title).toBe("Novel");
  });

  it("writes over a file that stands, and says so first", async () => {
    await service.exporter.write(
      await service.exporter.plan(project, { kind: "manuscript" }, options),
    );
    const again = await service.exporter.plan(project, { kind: "manuscript" }, options);
    expect(again.targets[0]?.exists).toBe(true);
    await service.exporter.write(again);
    expect(written("Out/Novel.docx")).toBe("word 2");
    // Made once and written over once: no second file beside the first.
    expect(fakeVault.createBinaryCalls).toEqual(["Out/Novel.docx"]);
  });

  it("plans one numbered file per note, each a document of its own", async () => {
    const plan = await service.exporter.plan(
      project,
      { kind: "manuscript" },
      { ...options, layout: "folder" },
    );
    expect(plan.targets.map((target) => target.path)).toEqual([
      "Out/Novel/0001 Draft.docx",
      "Out/Novel/0002 Two.docx",
    ]);
    await service.exporter.write(plan);
    expect(written("Out/Novel/0001 Draft.docx")).toBe("word 1");
    expect(written("Out/Novel/0002 Two.docx")).toBe("word 2");
    expect(drawn.map((document) => document.notes.map((note) => note.title))).toEqual([
      ["Draft"],
      ["Two"],
    ]);
    // One note has nothing between notes to say.
    expect(drawn.map((document) => document.separator)).toEqual(["blank", "blank"]);
    // A file of one note goes by the note's name, without the number its file is listed under.
    expect(drawn.map((document) => document.title)).toEqual(["Draft", "Two"]);
  });

  it("plans one note on its own and a passage, under the project's name", async () => {
    const note = await service.exporter.plan(project, { kind: "segment", path: DRAFT }, options);
    expect(note.targets.map((target) => target.path)).toEqual(["Out/Novel/Draft.docx"]);
    const passage = await service.exporter.plan(
      project,
      { kind: "passage", name: (number) => `Draft (excerpt ${String(number)})`, text: "Only *these* words.\n" },
      options,
    );
    expect(passage.targets.map((target) => target.path)).toEqual([
      "Out/Novel/Draft (excerpt 1).docx",
    ]);
    await service.exporter.write(note);
    await service.exporter.write(passage);
    const whole = drawn[0];
    if (whole === undefined) throw new Error("nothing was drawn");
    expect(said(whole)).toEqual([["One", "First bold words. / Same paragraph."]]);
    expect(drawn[1]?.notes[0]?.title).toBe("Draft (excerpt 1)");
    // A note and a passage go by their own names.
    expect(drawn.map((document) => document.title)).toEqual(["Draft", "Draft (excerpt 1)"]);
    expect(drawn[1]?.notes[0]?.blocks[0]?.lines[0]?.runs).toEqual([
      { text: "Only " },
      { text: "these", italic: true },
      { text: " words." },
    ]);
    // A second passage from the same place takes the next number.
    const next = await service.exporter.plan(
      project,
      { kind: "passage", name: (number) => `Draft (excerpt ${String(number)})`, text: "More.\n" },
      options,
    );
    expect(next.targets.map((target) => target.path)).toEqual(["Out/Novel/Draft (excerpt 2).docx"]);
  });

  it("makes no file of a note, a passage or a manuscript with nothing to say", async () => {
    const empty = "Snowflake Projects/Novel/50_Manuscript/Empty.md";
    expect(
      (await service.exporter.plan(project, { kind: "segment", path: empty }, options)).targets,
    ).toEqual([]);
    expect(
      (
        await service.exporter.plan(
          project,
          { kind: "passage", name: () => "Nothing", text: "%% hidden %%\n" },
          options,
        )
      ).targets,
    ).toEqual([]);
    // A manuscript whose one note has been emptied has nothing to put in a file.
    const bare = await service.createProject({ title: "Bare", locale: "en" });
    await service.manuscript.writeSegment("Snowflake Projects/Bare/50_Manuscript/Draft.md", "\n");
    expect(
      (await service.exporter.plan(bare, { kind: "manuscript" }, options)).targets,
    ).toEqual([]);
    expect(
      (await service.exporter.plan(bare, { kind: "manuscript" }, { ...options, layout: "folder" }))
        .targets,
    ).toEqual([]);
    expect(drawn).toEqual([]);
  });

  it("says how a note of no project is set from its own words, and a project's from its language", async () => {
    await fakeVault.seedFile("Loose/随笔.md", "钟声响了三下。\n");
    const loose = await service.exporter.plan(
      null,
      { kind: "segment", path: "Loose/随笔.md" },
      options,
    );
    expect(loose.targets.map((target) => target.path)).toEqual(["Out/随笔.docx"]);
    await service.exporter.write(loose);
    expect([drawn[0]?.language, drawn[0]?.script, drawn[0]?.title]).toEqual([null, "cjk", "随笔"]);
    const zh = await service.createProject({ title: "小说", locale: "zh-CN" });
    await service.manuscript.writeSegment(
      "Snowflake Projects/小说/50_正文/初稿.md",
      "# Chapter\n\nAll in English.\n",
    );
    await service.exporter.write(await service.exporter.plan(zh, { kind: "manuscript" }, options));
    expect([drawn[1]?.language, drawn[1]?.script]).toEqual(["zh-CN", "cjk"]);
  });

  it("refuses a folder inside the project, as it does for plain text", async () => {
    await expect(
      service.exporter.plan(
        project,
        { kind: "manuscript" },
        { ...options, folder: "Snowflake Projects/Novel/50_Manuscript" },
      ),
    ).rejects.toBeInstanceOf(ExportIntoManuscriptError);
    expect(drawn).toEqual([]);
  });

  it("prints a PDF through the port, in the same files under another ending", async () => {
    const paged: ManuscriptExportOptions = { ...options, format: "pdf" };
    const plan = await service.exporter.plan(project, { kind: "manuscript" }, paged);
    expect(plan.targets.map((target) => [target.path, target.exists])).toEqual([["Out/Novel.pdf", false]]);
    expect(drawn).toEqual([]);
    expect(await service.exporter.write(plan)).toEqual(["Out/Novel.pdf"]);
    expect(written("Out/Novel.pdf")).toBe("pdf 1");
    // A PDF has pages, so a new page between notes is kept.
    expect([drawn[0]?.title, drawn[0]?.separator]).toEqual(["Novel", "page"]);
    expect(drawn[0]?.notes.map((note) => note.title)).toEqual(["Draft", "Two"]);

    const each = await service.exporter.plan(project, { kind: "manuscript" }, { ...paged, layout: "folder" });
    expect(each.targets.map((target) => target.path)).toEqual([
      "Out/Novel/0001 Draft.pdf",
      "Out/Novel/0002 Two.pdf",
    ]);
    const note = await service.exporter.plan(project, { kind: "segment", path: DRAFT }, paged);
    expect(note.targets.map((target) => target.path)).toEqual(["Out/Novel/Draft.pdf"]);
    const passage = await service.exporter.plan(
      project,
      { kind: "passage", name: (number) => `Draft (excerpt ${String(number)})`, text: "Words.\n" },
      paged,
    );
    expect(passage.targets.map((target) => target.path)).toEqual(["Out/Novel/Draft (excerpt 1).pdf"]);
  });

  it("hands the paper asked for to whoever draws a Word file or a PDF", async () => {
    const papers: string[] = [];
    service.exporter.rich = {
      word: async (_document, paper) => {
        papers.push(`word ${paper}`);
        return bytes("word");
      },
      pdf: async (_document, paper) => {
        papers.push(`pdf ${paper}`);
        return bytes("pdf");
      },
      images,
    };
    const exporter = service.exporter;
    await exporter.write(await exporter.plan(project, { kind: "manuscript" }, { ...options, paper: "b5" }));
    await exporter.write(
      await exporter.plan(project, { kind: "segment", path: DRAFT }, { ...options, format: "pdf", paper: "letter" }),
    );
    expect(papers).toEqual(["word b5", "pdf letter"]);
  });

  it("refuses a PDF where the device has nothing to print with, and still writes Word there", async () => {
    service.exporter.rich = {
      word: async () => bytes("word"),
      pdf: null,
      images,
    };
    const refused = service.exporter.plan(project, { kind: "manuscript" }, { ...options, format: "pdf" });
    await expect(refused).rejects.toBeInstanceOf(ExportFormatUnavailableError);
    await expect(refused).rejects.toMatchObject({ format: "pdf" });
    // Refused before anything is named, so no folder is made and nothing is asked about.
    expect(fakeVault.binaryContents.size).toBe(0);
    await service.exporter.write(await service.exporter.plan(project, { kind: "manuscript" }, options));
    expect(written("Out/Novel.docx")).toBe("word");
  });

  it("asks for what prints at each export, so a shell that comes or goes is seen", async () => {
    let shell = false;
    service.exporter.rich = {
      word: async () => bytes("word"),
      get pdf() {
        return shell ? async (): Promise<ArrayBuffer> => bytes("printed") : null;
      },
      images,
    };
    const paged: ManuscriptExportOptions = { ...options, format: "pdf" };
    await expect(service.exporter.plan(project, { kind: "manuscript" }, paged)).rejects.toBeInstanceOf(
      ExportFormatUnavailableError,
    );
    shell = true;
    await service.exporter.write(await service.exporter.plan(project, { kind: "manuscript" }, paged));
    expect(written("Out/Novel.pdf")).toBe("printed");
  });

  it("leaves no file where a print fails, and says so by throwing", async () => {
    service.exporter.rich = {
      word: async () => bytes("word"),
      pdf: async () => {
        throw new Error("The sheet could not be printed.");
      },
      images,
    };
    const plan = await service.exporter.plan(project, { kind: "manuscript" }, { ...options, format: "pdf" });
    await expect(service.exporter.write(plan)).rejects.toThrow("The sheet could not be printed.");
    expect(fakeVault.binaryContents.has("Out/Novel.pdf")).toBe(false);
  });

  it("draws a note as one picture under its own name, counted first and drawn only when written", async () => {
    const plan = await service.exporter.plan(project, { kind: "segment", path: DRAFT }, pictured);
    expect(plan.targets.map((target) => [target.path, target.exists])).toEqual([
      ["Out/Novel/Draft.png", false],
    ]);
    // The pictures are counted while the files are named, and nothing is drawn yet.
    expect(counted.map((document) => document.title)).toEqual(["Draft"]);
    expect(pictures).toEqual([]);
    expect(await service.exporter.write(plan)).toEqual(["Out/Novel/Draft.png"]);
    expect(pictures).toEqual(["Draft 1/1"]);
    expect(written("Out/Novel/Draft.png")).toBe("picture Draft 1 of 1");
    const first = counted[0];
    if (first === undefined) throw new Error("nothing was counted");
    expect(said(first)).toEqual([["One", "First bold words. / Same paragraph."]]);
    // One note has nothing between notes to say, whatever was chosen for a single file.
    expect([first.title, first.separator]).toEqual(["Draft", "blank"]);
    // Neither of the other two was asked for anything.
    expect(drawn).toEqual([]);
  });

  it("numbers the pictures of a note too tall for one, every number as wide as the last", async () => {
    cut = { Draft: 3 };
    const plan = await service.exporter.plan(project, { kind: "segment", path: DRAFT }, pictured);
    expect(plan.targets.map((target) => target.path)).toEqual([
      "Out/Novel/Draft - 1.png",
      "Out/Novel/Draft - 2.png",
      "Out/Novel/Draft - 3.png",
    ]);
    // Counted once for the three.
    expect(counted).toHaveLength(1);
    await service.exporter.write(plan);
    expect(pictures).toEqual(["Draft 1/3", "Draft 2/3", "Draft 3/3"]);
    expect(written("Out/Novel/Draft - 2.png")).toBe("picture Draft 2 of 3");
    cut = { Draft: 12 };
    const many = await service.exporter.plan(project, { kind: "segment", path: DRAFT }, pictured);
    expect(many.targets.map((target) => target.path).filter((_, at) => at === 0 || at === 11)).toEqual([
      "Out/Novel/Draft - 01.png",
      "Out/Novel/Draft - 12.png",
    ]);
  });

  it("tells whoever draws the pictures how tall every picture is, when it counts them and when it draws them", async () => {
    const told: string[] = [];
    service.exporter.rich = {
      word: async () => bytes("word"),
      pdf: null,
      images: {
        count: async (document, dress) => {
          told.push(`count ${String(dress.height)}`);
          return images.count(document);
        },
        draw: async (document, index, count, dress) => {
          told.push(`draw ${String(dress.height)}`);
          return images.draw(document, index, count);
        },
      },
    };
    // No height asked for is none told: a note is then as tall as its text.
    for (const imageHeight of [null, 8000, 3000]) {
      await service.exporter.write(
        await service.exporter.plan(
          project,
          { kind: "segment", path: DRAFT },
          { ...pictured, imageHeight },
        ),
      );
    }
    expect(told).toEqual([
      "count null",
      "draw null",
      "count 8000",
      "draw 8000",
      "count 3000",
      "draw 3000",
    ]);
  });

  it("hands the marks to whoever draws a picture and whoever prints a page, and to nobody else", async () => {
    const style = { size: 24, color: "#336699", opacity: 40, rotation: -45, density: 8 };
    const marked = { watermark: "Draft copy", author: "A. Writer", watermarkStyle: style };
    const dressed: unknown[] = [];
    const printed: unknown[] = [];
    let words = 0;
    service.exporter.rich = {
      word: async () => {
        words += 1;
        return bytes("word");
      },
      pdf: async (_document, paper, marks) => {
        printed.push([paper, marks]);
        return bytes("pdf");
      },
      images: {
        count: async (document, dress) => {
          dressed.push(["count", dress]);
          return images.count(document);
        },
        draw: async (document, index, count, dress) => {
          dressed.push(["draw", dress]);
          return images.draw(document, index, count);
        },
      },
    };
    // A picture is counted and drawn in the one dress, so the two agree on where a note is cut.
    const one = { kind: "segment", path: DRAFT } as const;
    await service.exporter.write(await service.exporter.plan(project, one, { ...pictured, ...marked }));
    const dress = { height: null, watermark: "Draft copy", author: "A. Writer", style, pageNumbers: true };
    expect(dressed).toEqual([
      ["count", dress],
      ["draw", dress],
    ]);
    // A page carries the same marks, and its paper.
    await service.exporter.write(
      await service.exporter.plan(project, one, { ...options, ...marked, format: "pdf", paper: "a5" }),
    );
    expect(printed).toEqual([["a5", { watermark: "Draft copy", author: "A. Writer", style, pageNumbers: true }]]);
    // And whether its pages say their number, which the pictures of a cut note are told too.
    printed.length = 0;
    await service.exporter.write(
      await service.exporter.plan(project, one, { ...options, format: "pdf", pageNumbers: false }),
    );
    expect(printed).toEqual([
      ["a4", { watermark: "", author: "", style: options.watermarkStyle, pageNumbers: false }],
    ]);
    // With neither mark set, what is handed on says so, and the style goes with it all the same.
    dressed.length = 0;
    printed.length = 0;
    await service.exporter.write(
      await service.exporter.plan(project, one, { ...pictured, watermarkStyle: style, pageNumbers: false }),
    );
    expect(dressed[0]).toEqual([
      "count",
      { height: null, watermark: "", author: "", style, pageNumbers: false },
    ]);
    // A Word file and plain text are written with no mark asked of anyone.
    dressed.length = 0;
    await service.exporter.write(
      await service.exporter.plan(project, one, { ...options, ...marked, format: "docx" }),
    );
    const plain = await service.exporter.plan(project, one, { ...options, ...marked, format: "txt" });
    await service.exporter.write(plain);
    expect([words, dressed, printed]).toEqual([1, [], []]);
    expect(plain.targets.map(textOf).join("\n")).not.toContain("Draft copy");
  });

  it("lists the documents a dressed export would draw, in their order, and writes nothing for it", async () => {
    await fakeVault.seedFile("Loose/随笔.md", "钟声响了三下。\n");
    const bare = await service.createProject({ title: "Bare", locale: "en" });
    await service.manuscript.writeSegment("Snowflake Projects/Bare/50_Manuscript/Draft.md", "\n");
    const files = (): string[] => fakeVault.getFiles().map((file) => file.path).sort();
    const before = files();
    const whole = { kind: "manuscript" } as const;
    // Pictures: a document for each note with anything to say, in reading order. The emptied one is none.
    const apart = await service.exporter.shown(project, whole, pictured);
    expect(apart.map((document) => [document.title, document.notes.map((note) => note.title)])).toEqual([
      ["Draft", ["Draft"]],
      ["Two", ["Two"]],
    ]);
    expect(apart.map(said)).toEqual([
      [["One", "First bold words. / Same paragraph."]],
      [["Two", "See Alice now."]],
    ]);
    expect([apart[0]?.language, apart[0]?.script, apart[0]?.separator]).toEqual(["en", "latin", "blank"]);
    // A PDF kept in one file: one document of them all, under the project's name, with what stands between notes.
    const file = await service.exporter.shown(project, whole, { ...options, format: "pdf" });
    expect(
      file.map((document) => [document.title, document.notes.map((note) => note.title), document.separator]),
    ).toEqual([["Novel", ["Draft", "Two"], "page"]]);
    // A PDF for each note is a document for each again, with nothing between notes to say.
    const each = await service.exporter.shown(project, whole, { ...options, format: "pdf", layout: "folder" });
    expect(each.map((document) => [document.title, document.separator])).toEqual([
      ["Draft", "blank"],
      ["Two", "blank"],
    ]);
    // One note is its own document, under its own name, whatever the layout.
    const second = "Snowflake Projects/Novel/50_Manuscript/Two.md";
    const note = await service.exporter.shown(project, { kind: "segment", path: second }, pictured);
    expect(note.map((document) => document.title)).toEqual(["Two"]);
    expect(note.map(said)).toEqual([[["Two", "See Alice now."]]]);
    // A passage goes by the first name it would be given.
    const passage = await service.exporter.shown(
      project,
      { kind: "passage", name: (number) => `Draft (excerpt ${String(number)})`, text: "Only *these* words.\n" },
      pictured,
    );
    expect(passage.map((document) => document.title)).toEqual(["Draft (excerpt 1)"]);
    expect(passage.map(said)).toEqual([[["Only these words."]]]);
    // A note of no project is set from its own words.
    const loose = await service.exporter.shown(null, { kind: "segment", path: "Loose/随笔.md" }, pictured);
    expect(loose.map((document) => [document.title, document.language, document.script])).toEqual([
      ["随笔", null, "cjk"],
    ]);
    // Nothing to draw is no document: an emptied note, a passage of nothing, a manuscript of neither.
    expect(
      await service.exporter.shown(
        project,
        { kind: "segment", path: "Snowflake Projects/Novel/50_Manuscript/Empty.md" },
        pictured,
      ),
    ).toEqual([]);
    expect(
      await service.exporter.shown(project, { kind: "passage", name: () => "Nothing", text: "%% hidden %%\n" }, pictured),
    ).toEqual([]);
    expect(await service.exporter.shown(bare, whole, pictured)).toEqual([]);
    expect(await service.exporter.shown(bare, whole, { ...options, format: "pdf" })).toEqual([]);
    expect(await service.exporter.shown(null, whole, pictured)).toEqual([]);
    // A note that is not there is said by throwing, as the export itself says it.
    await expect(
      service.exporter.shown(project, { kind: "segment", path: "Loose/Nowhere.md" }, pictured),
    ).rejects.toBeInstanceOf(Error);
    // Nothing was drawn, counted or written for any of it, and it asks for nothing that draws.
    expect([drawn, counted, pictures]).toEqual([[], [], []]);
    service.exporter.rich = null;
    expect(await service.exporter.shown(project, whole, pictured)).toHaveLength(2);
    expect(files()).toEqual(before);
  });

  it("shows the very documents the export then hands to whoever draws them", async () => {
    const whole = { kind: "manuscript" } as const;
    const second = "Snowflake Projects/Novel/50_Manuscript/Two.md";
    const choices: ManuscriptExportOptions[] = [
      pictured,
      { ...pictured, numbered: false },
      { ...options, format: "pdf" },
      { ...options, format: "pdf", layout: "folder" },
      { ...options, format: "pdf", layout: "folder", numbered: false },
    ];
    for (const choice of choices) {
      for (const scope of [whole, { kind: "segment", path: second } as const]) {
        drawn.length = 0;
        counted.length = 0;
        const listed = await service.exporter.shown(project, scope, choice);
        await service.exporter.write(await service.exporter.plan(project, scope, choice));
        const handed = choice.format === "png" ? counted : drawn;
        expect(handed, `${choice.format} ${choice.layout} ${scope.kind}`).toEqual(listed);
        expect(listed.length, `${choice.format} ${choice.layout} ${scope.kind}`).toBeGreaterThan(0);
      }
    }
  });

  it("hands every picture of a note the one document, so it is laid out once for them all", async () => {
    cut = { Draft: 2 };
    const asked: ExportDocument[] = [];
    service.exporter.rich = {
      word: async () => bytes("word"),
      pdf: null,
      images: {
        count: images.count,
        draw: async (document, index, count) => {
          asked.push(document);
          return images.draw(document, index, count);
        },
      },
    };
    await service.exporter.write(
      await service.exporter.plan(project, { kind: "segment", path: DRAFT }, pictured),
    );
    expect(asked).toHaveLength(2);
    expect(asked[0]).toBe(asked[1]);
    expect(asked[0]).toBe(counted[0]);
  });

  it("writes the whole manuscript a picture or more for each note, whichever layout is chosen", async () => {
    cut = { Two: 2 };
    for (const layout of ["single", "folder"] as const) {
      const plan = await service.exporter.plan(project, { kind: "manuscript" }, { ...pictured, layout });
      expect(plan.targets.map((target) => target.path), layout).toEqual([
        "Out/Novel/0001 Draft.png",
        "Out/Novel/0002 Two - 1.png",
        "Out/Novel/0002 Two - 2.png",
      ]);
    }
    // A picture holds one note: the note with nothing to say is counted for none.
    expect(counted.map((document) => document.notes.map((note) => note.title))).toEqual([
      ["Draft"],
      ["Two"],
      ["Draft"],
      ["Two"],
    ]);
    // Nothing stands between notes that share no file, whatever was chosen.
    expect(counted.map((document) => document.separator)).toEqual(["blank", "blank", "blank", "blank"]);
    const plan = await service.exporter.plan(project, { kind: "manuscript" }, pictured);
    expect(await service.exporter.write(plan)).toEqual([
      "Out/Novel/0001 Draft.png",
      "Out/Novel/0002 Two - 1.png",
      "Out/Novel/0002 Two - 2.png",
    ]);
    expect(pictures).toEqual(["Draft 1/1", "Two 1/2", "Two 2/2"]);
    expect(written("Out/Novel/0002 Two - 2.png")).toBe("picture Two 2 of 2");
  });

  it("names unnumbered files as the notes are named, and keeps a note clear of another's pictures", async () => {
    const word = await service.exporter.plan(
      project,
      { kind: "manuscript" },
      { ...options, layout: "folder", numbered: false },
    );
    expect(word.targets.map((target) => target.path)).toEqual([
      "Out/Novel/Draft.docx",
      "Out/Novel/Two.docx",
    ]);
    // A note named as the first of another's pictures would be written over it.
    const third = await service.manuscript.appendSegment(project, "Two - 1");
    await service.manuscript.writeSegment(third, "A third note.\n");
    cut = { Two: 2 };
    counted = [];
    const plan = await service.exporter.plan(
      project,
      { kind: "manuscript" },
      { ...pictured, numbered: false },
    );
    expect(plan.targets.map((target) => target.path)).toEqual([
      "Out/Novel/Draft.png",
      "Out/Novel/Two - 1.png",
      "Out/Novel/Two - 2.png",
      "Out/Novel/Two - 1 (2).png",
    ]);
    // Only the note whose name gave way was counted a second time.
    expect(counted.map((document) => document.title)).toEqual(["Draft", "Two", "Two - 1", "Two - 1"]);
    await service.exporter.write(plan);
    expect(written("Out/Novel/Two - 1.png")).toBe("picture Two 1 of 2");
    expect(written("Out/Novel/Two - 1 (2).png")).toBe("picture Two - 1 1 of 1");
    // Numbered, the place in each name keeps them apart already.
    const numbered = await service.exporter.plan(project, { kind: "manuscript" }, pictured);
    expect(numbered.targets.map((target) => target.path)).toEqual([
      "Out/Novel/0001 Draft.png",
      "Out/Novel/0002 Two - 1.png",
      "Out/Novel/0002 Two - 2.png",
      "Out/Novel/0004 Two - 1.png",
    ]);
  });

  it("says which of a note's pictures stand already", async () => {
    cut = { Draft: 2 };
    await fakeVault.seedFile("Out/Novel/Draft - 2.png", "an older picture");
    const plan = await service.exporter.plan(project, { kind: "segment", path: DRAFT }, pictured);
    expect(plan.targets.map((target) => [target.path, target.exists])).toEqual([
      ["Out/Novel/Draft - 1.png", false],
      ["Out/Novel/Draft - 2.png", true],
    ]);
  });

  /** Pictures an earlier export wrote into the project's folder, each by its name. */
  const older = async (...names: string[]): Promise<void> => {
    for (const name of names) await fakeVault.seedFile(`Out/Novel/${name}.png`, "an older picture");
  };

  it("names the pictures an earlier export left that this one does not write, and trashes them once its own stand", async () => {
    // Five pictures before and two now: the last three would read as part of the two.
    await older("Draft - 1", "Draft - 2", "Draft - 3", "Draft - 4", "Draft - 5");
    cut = { Draft: 2 };
    const fewer = await service.exporter.plan(project, { kind: "segment", path: DRAFT }, pictured);
    expect(fewer.targets.map((target) => [target.path, target.exists])).toEqual([
      ["Out/Novel/Draft - 1.png", true],
      ["Out/Novel/Draft - 2.png", true],
    ]);
    expect(fewer.leftover).toEqual([
      "Out/Novel/Draft - 3.png",
      "Out/Novel/Draft - 4.png",
      "Out/Novel/Draft - 5.png",
    ]);
    // A plan takes nothing away. Writing it does.
    expect(trashed).toEqual([]);
    await service.exporter.write(fewer);
    expect(trashed).toEqual(fewer.leftover);
    expect(fakeVault.getFileByPath("Out/Novel/Draft - 3.png")).toBeNull();
    expect(written("Out/Novel/Draft - 2.png")).toBe("picture Draft 2 of 2");
    // One picture now: the two numbered ones are left over.
    cut = {};
    const one = await service.exporter.plan(project, { kind: "segment", path: DRAFT }, pictured);
    expect(one.targets.map((target) => target.path)).toEqual(["Out/Novel/Draft.png"]);
    expect(one.leftover).toEqual(["Out/Novel/Draft - 1.png", "Out/Novel/Draft - 2.png"]);
    await service.exporter.write(one);
    // Several again: the one picture is.
    cut = { Draft: 2 };
    const again = await service.exporter.plan(project, { kind: "segment", path: DRAFT }, pictured);
    expect(again.targets.map((target) => target.exists)).toEqual([false, false]);
    expect(again.leftover).toEqual(["Out/Novel/Draft.png"]);
  });

  it("takes a whole earlier set for left over where its numbers are written in another width", async () => {
    const nine = Array.from({ length: 9 }, (_, at) => `Draft - ${String(at + 1)}`);
    await older(...nine);
    cut = { Draft: 12 };
    const plan = await service.exporter.plan(project, { kind: "segment", path: DRAFT }, pictured);
    // Twelve are numbered in two digits, so none of them stands where one of the nine does.
    expect(plan.targets.some((target) => target.exists)).toBe(false);
    expect(plan.leftover).toEqual(nine.map((name) => `Out/Novel/${name}.png`));
  });

  it("leaves a picture that is not one of the note's earlier set, and another note's own", async () => {
    // No run leads up to the seventh, so it is nobody's leftover.
    await older("Draft - 1", "Draft - 2", "Draft - 3", "Draft - 7");
    // A note named as the third picture is, exported on its own, writes that very file.
    const third = await service.manuscript.appendSegment(project, "Draft - 3");
    await service.manuscript.writeSegment(third, "A third note.\n");
    const alone = await service.exporter.plan(project, { kind: "segment", path: DRAFT }, pictured);
    expect(alone.targets.map((target) => target.path)).toEqual(["Out/Novel/Draft.png"]);
    expect(alone.leftover).toEqual(["Out/Novel/Draft - 1.png", "Out/Novel/Draft - 2.png"]);
    // With the whole manuscript the third note writes the file itself.
    cut = { Draft: 2 };
    const whole = await service.exporter.plan(
      project,
      { kind: "manuscript" },
      { ...pictured, numbered: false },
    );
    expect(whole.targets.map((target) => target.path)).toContain("Out/Novel/Draft - 3.png");
    expect(whole.leftover).toEqual([]);
    // Numbered, a note's earlier pictures stand under its place.
    await older("0001 Draft - 1", "0001 Draft - 2", "0001 Draft - 3");
    const numbered = await service.exporter.plan(project, { kind: "manuscript" }, pictured);
    expect(numbered.leftover).toEqual(["Out/Novel/0001 Draft - 3.png"]);
    // Only pictures are cut into sets, so no other format leaves any.
    await older("Draft");
    for (const format of ["txt", "docx", "pdf"] as const) {
      const plan = await service.exporter.plan(
        project,
        { kind: "manuscript" },
        { ...options, format, layout: "folder", numbered: false },
      );
      expect(plan.leftover).toEqual([]);
    }
  });

  it("clears what the notes of a whole manuscript left, each under the name it is written by", async () => {
    await older("Draft - 1", "Draft - 2", "Two - 1", "Two - 2", "Two - 3");
    cut = { Two: 2 };
    const unnumbered = { ...pictured, numbered: false };
    const whole = await service.exporter.plan(project, { kind: "manuscript" }, unnumbered);
    expect(whole.targets.map((target) => target.path)).toEqual([
      "Out/Novel/Draft.png",
      "Out/Novel/Two - 1.png",
      "Out/Novel/Two - 2.png",
    ]);
    expect(whole.leftover).toEqual([
      "Out/Novel/Draft - 1.png",
      "Out/Novel/Draft - 2.png",
      "Out/Novel/Two - 3.png",
    ]);
    // A note named as that third picture is, with nothing in it to export now, keeps the file its own export wrote.
    const third = await service.manuscript.appendSegment(project, "Two - 3");
    await service.manuscript.writeSegment(third, "\n\n");
    const kept = await service.exporter.plan(project, { kind: "manuscript" }, unnumbered);
    expect(kept.targets.map((target) => target.path)).toEqual(whole.targets.map((target) => target.path));
    expect(kept.leftover).toEqual(["Out/Novel/Draft - 1.png", "Out/Novel/Draft - 2.png"]);
    // A name that gave way to another note's pictures clears nothing: the note is written under the next.
    await older("Two - 1 - 1", "Two - 1 - 2");
    const first = await service.manuscript.appendSegment(project, "Two - 1");
    await service.manuscript.writeSegment(first, "A fourth note.\n");
    const apart = await service.exporter.plan(project, { kind: "manuscript" }, unnumbered);
    expect(apart.targets.map((target) => target.path)).toEqual([
      "Out/Novel/Draft.png",
      "Out/Novel/Two - 1.png",
      "Out/Novel/Two - 2.png",
      "Out/Novel/Two - 1 (2).png",
    ]);
    expect(apart.leftover).toEqual(["Out/Novel/Draft - 1.png", "Out/Novel/Draft - 2.png"]);
  });

  it("takes nothing away where the export stops half way, and passes over a leftover that has gone", async () => {
    await older("Draft - 1", "Draft - 2", "Draft - 3", "Draft - 4", "Draft - 5");
    cut = { Draft: 3 };
    service.exporter.rich = {
      word: async () => bytes("word"),
      pdf: null,
      images: {
        count: images.count,
        draw: async (document, index, count) => {
          if (index === 1) throw new Error("The picture could not be made a file.");
          return images.draw(document, index, count);
        },
      },
    };
    const failing = await service.exporter.plan(project, { kind: "segment", path: DRAFT }, pictured);
    expect(failing.leftover).toEqual(["Out/Novel/Draft - 4.png", "Out/Novel/Draft - 5.png"]);
    await expect(service.exporter.write(failing)).rejects.toThrow("The picture could not be made a file.");
    expect(trashed).toEqual([]);
    // One of the two is deleted by hand between the plan and the writing.
    service.exporter.rich = { word: async () => bytes("word"), pdf: null, images };
    const plan = await service.exporter.plan(project, { kind: "segment", path: DRAFT }, pictured);
    fakeVault.delete("Out/Novel/Draft - 4.png");
    expect(await service.exporter.write(plan)).toHaveLength(3);
    expect(trashed).toEqual(["Out/Novel/Draft - 5.png"]);
  });

  it("gives a passage the first number none of its pictures took", async () => {
    const scope = {
      kind: "passage" as const,
      name: (number: number): string => `Draft (excerpt ${String(number)})`,
      text: "Only these words.\n",
    };
    // The first excerpt was cut in two, the second in twelve, and the third made one picture.
    await fakeVault.seedFile("Out/Novel/Draft (excerpt 1) - 1.png", "x");
    await fakeVault.seedFile("Out/Novel/Draft (excerpt 1) - 2.png", "x");
    await fakeVault.seedFile("Out/Novel/Draft (excerpt 2) - 01.png", "x");
    await fakeVault.seedFile("Out/Novel/Draft (excerpt 3).png", "x");
    const plan = await service.exporter.plan(project, scope, pictured);
    expect(plan.targets.map((target) => [target.path, target.exists])).toEqual([
      ["Out/Novel/Draft (excerpt 4).png", false],
    ]);
    cut = { "Draft (excerpt 4)": 2 };
    const two = await service.exporter.plan(project, scope, pictured);
    expect(two.targets.map((target) => target.path)).toEqual([
      "Out/Novel/Draft (excerpt 4) - 1.png",
      "Out/Novel/Draft (excerpt 4) - 2.png",
    ]);
    // A file of another kind reads its own name alone.
    const word = await service.exporter.plan(project, scope, options);
    expect(word.targets.map((target) => target.path)).toEqual(["Out/Novel/Draft (excerpt 1).docx"]);
  });

  it("refuses pictures while nothing can draw them, and makes no file of a note with nothing to say", async () => {
    const empty = "Snowflake Projects/Novel/50_Manuscript/Empty.md";
    expect((await service.exporter.plan(project, { kind: "segment", path: empty }, pictured)).targets).toEqual([]);
    // Nothing to say is nothing to count.
    expect(counted).toEqual([]);
    service.exporter.rich = null;
    const refused = service.exporter.plan(project, { kind: "manuscript" }, pictured);
    await expect(refused).rejects.toBeInstanceOf(ExportFormatUnavailableError);
    await expect(refused).rejects.toMatchObject({ format: "png" });
  });

  it("leaves no file where a picture fails, and keeps the ones written before it", async () => {
    cut = { Draft: 3 };
    service.exporter.rich = {
      word: async () => bytes("word"),
      pdf: null,
      images: {
        count: images.count,
        draw: async (document, index, count) => {
          if (index === 1) throw new Error("The picture could not be made a file.");
          return images.draw(document, index, count);
        },
      },
    };
    const plan = await service.exporter.plan(project, { kind: "segment", path: DRAFT }, pictured);
    await expect(service.exporter.write(plan)).rejects.toThrow("The picture could not be made a file.");
    expect([...fakeVault.binaryContents.keys()]).toEqual(["Out/Novel/Draft - 1.png"]);
    // A page that cannot lay a note out stops the plan, before any file is named.
    service.exporter.rich = {
      word: async () => bytes("word"),
      pdf: null,
      images: {
        count: async () => {
          throw new Error("The note could not be laid out.");
        },
        draw: images.draw,
      },
    };
    await expect(
      service.exporter.plan(project, { kind: "segment", path: DRAFT }, pictured),
    ).rejects.toThrow("The note could not be laid out.");
  });

  it("writes a real Word file through the port the plugin gives", async () => {
    service.exporter.rich = {
      word: async (document) =>
        (await docxFile(document, resolveExportLook(DEFAULT_MANUSCRIPT_PRESENTATION, null), "a4")).buffer,
      pdf: null,
      images,
    };
    await service.exporter.write(
      await service.exporter.plan(project, { kind: "manuscript" }, options),
    );
    const file = new Uint8Array(fakeVault.binaryContents.get("Out/Novel.docx") ?? new ArrayBuffer(0));
    // A zip, whose first file is the list of what the rest are.
    expect([...file.subarray(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const text = new TextDecoder().decode(file);
    expect(text).toContain("[Content_Types].xml");
    // Kept whole with nothing to squeeze it, so the words can be read where they stand.
    expect(text).toContain("First </w:t>");
    expect(text).toContain("<w:pageBreakBefore/>");
  });
});
