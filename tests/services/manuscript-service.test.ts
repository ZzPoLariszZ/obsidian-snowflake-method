import { beforeEach, describe, expect, it, vi } from "vitest";

import { FRONTMATTER_KEYS, findSequenceIssues } from "../../src/domain";
import { ConcurrentChangeError, parseMarkdownFrontmatter } from "../../src/repository";
import {
  SnowflakeProjectService,
  retitledDraft,
  type ProjectSnapshot,
} from "../../src/services";
import {
  createFakeEnvironment,
  type FakeMetadataCache,
  type FakeVault,
} from "../helpers/fake-vault";

describe("ManuscriptService", () => {
  let fakeVault: FakeVault;
  let service: SnowflakeProjectService;
  let project: ProjectSnapshot;

  const manuscript = (): Promise<
    Awaited<ReturnType<SnowflakeProjectService["manuscript"]["listSegments"]>>
  > => service.manuscript.listSegments(project);

  const titles = async (): Promise<string[]> =>
    (await manuscript()).map(({ title }) => title);

  const sequenceOf = (path: string): unknown =>
    parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "").frontmatter[
      FRONTMATTER_KEYS.manuscriptSequence
    ];

  beforeEach(async () => {
    const environment = createFakeEnvironment();
    fakeVault = environment.fakeVault;
    service = new SnowflakeProjectService(
      environment.vault,
      environment.fileManager,
      environment.metadataCache,
    );
    project = await service.createProject({ title: "Novel", locale: "en" });
  });

  it("reads a project made before manuscripts as a manuscript of one", async () => {
    const segments = await manuscript();

    expect(segments).toHaveLength(1);
    expect(segments[0]?.path).toBe(
      "Snowflake Projects/Novel/50_Manuscript/Draft.md",
    );
    // Nothing was written into the draft to make this true.
    expect(segments[0]?.hasStoredSequence).toBe(false);
    expect(sequenceOf(segments[0]?.path ?? "")).toBeUndefined();
  });

  it("answers whether a note sits in a manuscript folder, asked once or for many", () => {
    const inStream = service.manuscript.inManuscriptFolderOf(project);
    expect(inStream("Snowflake Projects/Novel/50_Manuscript/Draft.md")).toBe(true);
    expect(inStream("Snowflake Projects/Novel/80_Material/Idea.md")).toBe(false);
    expect(
      service.manuscript.isInManuscriptFolder(
        project,
        "Snowflake Projects/Novel/50_Manuscript/Sub/Ch.md",
      ),
    ).toBe(true);
  });

  it("reports nothing wrong with a manuscript of one", async () => {
    expect(findSequenceIssues(await manuscript())).toEqual({
      missing: [],
      invalid: [],
      duplicate: [],
    });
    expect(project.structureIssues).toEqual([]);
  });

  it("writes down the existing order before placing a second segment", async () => {
    const draft = "Snowflake Projects/Novel/50_Manuscript/Draft.md";
    const added = await service.manuscript.appendSegment(
      project,
      "Chapter Two",
    );

    // The draft would slide to the end of its own manuscript if its position
    // were still only a fallback when the second note arrived.
    expect(await titles()).toEqual(["Draft", "Chapter Two"]);
    expect(sequenceOf(draft)).toBe(1024);
    expect(sequenceOf(added)).toBe(2048);
  });

  it("places a segment between two neighbours", async () => {
    await service.manuscript.appendSegment(project, "Three");
    const between = await service.manuscript.insertSegmentAfter(
      project,
      "Snowflake Projects/Novel/50_Manuscript/Draft.md",
      "Two",
    );

    expect(await titles()).toEqual(["Draft", "Two", "Three"]);
    expect(sequenceOf(between)).toBe(1536);
  });

  it("renumbers when no whole number is left between neighbours", async () => {
    const draft = "Snowflake Projects/Novel/50_Manuscript/Draft.md";
    const second = await service.manuscript.appendSegment(
      project,
      "Second",
    );
    await service.repository.updateFrontmatter(draft, {
      [FRONTMATTER_KEYS.manuscriptSequence]: 1,
    });
    await service.repository.updateFrontmatter(second, {
      [FRONTMATTER_KEYS.manuscriptSequence]: 2,
    });

    const wedged = await service.manuscript.insertSegmentAfter(
      project,
      draft,
      "Wedged",
    );

    expect(await titles()).toEqual(["Draft", "Wedged", "Second"]);
    expect(sequenceOf(draft)).toBe(1024);
    expect(sequenceOf(wedged)).toBe(1536);
    expect(sequenceOf(second)).toBe(2048);
  });

  it("puts a segment before the opening one", async () => {
    const opening = await service.manuscript.prependSegment(
      project,
      "Prologue",
    );
    expect(await titles()).toEqual(["Prologue", "Draft"]);
    expect(sequenceOf(opening)).toBe(0);
  });

  it("finds segments filed into subfolders of the manuscript", async () => {
    await service.repository.createPlainFile(
      "Snowflake Projects/Novel/50_Manuscript/Part One/Arrival.md",
      [
        "---",
        JSON.stringify({
          "snowflake-schema": 1,
          "snowflake-document": "draft",
          "snowflake-project-id": project.id,
          "snowflake-manuscript-sequence": 512,
        }),
        "---",
        "# Arrival",
      ].join("\n"),
    );

    expect(await titles()).toEqual(["Arrival", "Draft"]);
  });

  it("ignores a manuscript note belonging to another project", async () => {
    const other = await service.createProject({ title: "Other", locale: "en" });
    await service.manuscript.appendSegment(other, "Draft");

    expect((await manuscript()).map(({ path }) => path)).toEqual([
      "Snowflake Projects/Novel/50_Manuscript/Draft.md",
    ]);
  });

  it("splits a segment at the cursor, keeping the text on both sides", async () => {
    const draft = "Snowflake Projects/Novel/50_Manuscript/Draft.md";
    await service.manuscript.writeSegment(
      draft,
      "# Draft\n\nBefore the cut.\n\nAfter the cut.\n",
    );
    const source = await service.manuscript.readSegment(draft);
    const cut = source.body.indexOf("After the cut.");

    const created = await service.manuscript.splitSegment(
      project,
      draft,
      cut,
      "Chapter Two",
    );

    expect(await titles()).toEqual(["Draft", "Chapter Two"]);
    expect((await service.manuscript.readSegment(draft)).body).toBe(
      "# Draft\n\nBefore the cut.\n",
    );
    expect((await service.manuscript.readSegment(created)).body).toBe(
      "After the cut.\n",
    );
  });

  it("says when a note's body reached the file, for every writer alike", async () => {
    const draft = "Snowflake Projects/Novel/50_Manuscript/Draft.md";
    const written: [string, string][] = [];
    service.manuscript.onSegmentWritten = (path, body) => {
      written.push([path, body]);
    };
    await service.manuscript.writeSegment(draft, "# Draft\n\nWords.\n");
    expect(written).toEqual([[draft, "# Draft\n\nWords.\n"]]);
    // A split writes the note it cut too, and says so for that one; the
    // remainder is reported by the carry, which knows what moved.
    const source = await service.manuscript.readSegment(draft);
    await service.manuscript.splitSegment(project, draft, source.body.length, "Two");
    expect(written[written.length - 1]?.[0]).toBe(draft);
  });

  it("says where a split sent the text, and how far its offsets moved", async () => {
    // Revisions are stored against a note and an offset, so text that walks
    // to a new file without saying so leaves every proposal on it hunting
    // for words the note it names no longer holds.
    const draft = "Snowflake Projects/Novel/50_Manuscript/Draft.md";
    await service.manuscript.writeSegment(
      draft,
      "# Draft\n\nBefore the cut.\n\nAfter the cut.\n",
    );
    const source = await service.manuscript.readSegment(draft);
    const cut = source.body.indexOf("After the cut.");
    const carried: unknown[] = [];
    service.manuscript.onSegmentTextCarried = (from, into, body, at, shift) => {
      carried.push({ from, into, body, at, shift });
    };

    const created = await service.manuscript.splitSegment(
      project,
      draft,
      cut,
      "Chapter Two",
    );

    // The seam swallowed no blank lines here: the cut is already the first
    // character of the text that travels.
    expect(carried).toEqual([
      { from: draft, into: created, body: source.body, at: cut, shift: cut },
    ]);
    // And the arithmetic it reports is true of the bodies that were written.
    const after = (await service.manuscript.readSegment(created)).body;
    expect(after.slice(0, 5)).toBe(source.body.slice(cut, cut + 5));
  });

  it("carries the tail away before the head is levelled", async () => {
    const draft = "Snowflake Projects/Novel/50_Manuscript/Draft.md";
    await service.manuscript.writeSegment(
      draft,
      "# Draft\n\nBefore the cut.\n\nAfter the cut.\n",
    );
    const source = await service.manuscript.readSegment(draft);
    const cut = source.body.indexOf("After the cut.");
    const order: string[] = [];
    service.manuscript.onSegmentTextCarried = async () => {
      // The carry takes its time, as a store's write does.
      await new Promise((resolve) => setTimeout(resolve, 5));
      order.push("carried");
    };
    service.manuscript.onSegmentWritten = () => {
      order.push("written");
    };

    await service.manuscript.splitSegment(project, draft, cut, "Chapter Two");

    // Levelling the head first would re-anchor a tail occurrence onto the
    // head's copy of its words, wherever a plant and its payoff share a phrase.
    expect(order).toEqual(["carried", "written"]);
  });

  it("counts the blank lines a split's seam closes up", async () => {
    const draft = "Snowflake Projects/Novel/50_Manuscript/Draft.md";
    await service.manuscript.writeSegment(
      draft,
      "# Draft\n\nBefore the cut.\n\nAfter the cut.\n",
    );
    const source = await service.manuscript.readSegment(draft);
    // Cut on the blank line, so the tail opens with newlines that are tidied
    // away: the text travels further than the cut alone would say.
    const cut = source.body.indexOf("After the cut.") - 1;
    const carried: { at: number; shift: number }[] = [];
    service.manuscript.onSegmentTextCarried = (_from, _into, _body, at, shift) => {
      carried.push({ at, shift });
    };

    await service.manuscript.splitSegment(project, draft, cut, "Chapter Two");

    expect(carried).toEqual([{ at: cut, shift: cut + 1 }]);
  });

  it("says where a merge sent the absorbed note's text", async () => {
    const draft = "Snowflake Projects/Novel/50_Manuscript/Draft.md";
    const two = await service.manuscript.appendSegment(project, "Two");
    await service.manuscript.writeSegment(draft, "# Draft\n\nThe opening.\n");
    await service.manuscript.writeSegment(two, "# Two\n\nWhat follows.\n");
    const carried: {
      from: string;
      into: string;
      body: string;
      shift: number;
    }[] = [];
    service.manuscript.onSegmentTextCarried = (from, into, body, _at, shift) => {
      carried.push({ from, into, body, shift });
    };

    await service.mergeManuscriptSegments(project.projectFile, draft);

    // Forward, not back: a negative shift, since the absorbed text now
    // stands after the survivor's own. And the body reported is the absorbed
    // note's own, which is what a listener sorts its records against.
    expect(carried).toEqual([
      {
        from: two,
        into: draft,
        body: "# Two\n\nWhat follows.\n",
        shift: -"# Draft\n\nThe opening.".length - 2,
      },
    ]);
    // Which is exactly where the tail landed in the joined body.
    const joined = (await service.manuscript.readSegment(draft)).body;
    expect(joined.indexOf("# Two")).toBe("# Draft\n\nThe opening.".length + 2);
  });

  it("gives a split note its name as the first heading, above the text that travels", async () => {
    const draft = "Snowflake Projects/Novel/50_Manuscript/Draft.md";
    await service.manuscript.writeSegment(
      draft,
      "# Draft\n\nBefore the cut.\n\nAfter the cut.\n",
    );
    const source = await service.manuscript.readSegment(draft);
    const cut = source.body.indexOf("After the cut.");
    const carried: { at: number; shift: number }[] = [];
    service.manuscript.onSegmentTextCarried = (_from, _into, _body, at, shift) => {
      carried.push({ at, shift });
    };

    const { path } = await service.manuscript.splitSegmentAt(
      project,
      draft,
      cut,
      "Chapter  Two",
      [],
      { heading: true },
    );

    // One write of the new note, heading and text together, and the name
    // set down as a heading reads it: its spaces closed up.
    const after = (await service.manuscript.readSegment(path)).body;
    expect(after).toBe("# Chapter Two\n\nAfter the cut.\n");
    expect((await service.manuscript.readSegment(draft)).body).toBe(
      "# Draft\n\nBefore the cut.\n",
    );
    // The text stands further along by the heading and its blank line, and
    // the carry says so, so a mark on it lands on the same words.
    expect(carried).toEqual([
      { at: cut, shift: cut - "# Chapter Two\n\n".length },
    ]);
    const mark = source.body.indexOf("the cut.", cut);
    expect(after.slice(mark - (carried[0]?.shift ?? 0)).startsWith("the cut.")).toBe(true);
  });

  it("writes a split note's name over the heading its text opens with", async () => {
    const draft = "Snowflake Projects/Novel/50_Manuscript/Draft.md";
    await service.manuscript.writeSegment(
      draft,
      "# Draft\n\nBefore the cut.\n\n# The Storm\n\nAfter the cut.\n",
    );
    const source = await service.manuscript.readSegment(draft);
    // On the blank line above the heading, so the seam closes one up too.
    const cut = source.body.indexOf("# The Storm") - 1;
    const carried: { at: number; shift: number }[] = [];
    service.manuscript.onSegmentTextCarried = (_from, _into, _body, at, shift) => {
      carried.push({ at, shift });
    };

    const { path } = await service.manuscript.splitSegmentAt(
      project,
      draft,
      cut,
      "Chapter Two",
      [],
      { heading: true },
    );

    const after = (await service.manuscript.readSegment(path)).body;
    expect(after).toBe("# Chapter Two\n\nAfter the cut.\n");
    // The text under the heading moved by what the heading grew, no more.
    const grown = "# Chapter Two".length - "# The Storm".length;
    expect(carried).toEqual([{ at: cut, shift: cut + 1 - grown }]);
    const mark = source.body.indexOf("After the cut.");
    expect(after.slice(mark - (carried[0]?.shift ?? 0)).startsWith("After the cut.")).toBe(
      true,
    );
  });

  it("makes the heading the whole of a split note that took no text", async () => {
    const draft = "Snowflake Projects/Novel/50_Manuscript/Draft.md";
    await service.manuscript.writeSegment(draft, "# Draft\n\nEverything.\n");
    const source = await service.manuscript.readSegment(draft);

    const { path } = await service.manuscript.splitSegmentAt(
      project,
      draft,
      source.body.length,
      "Chapter Two",
      [],
      { heading: true },
    );

    expect((await service.manuscript.readSegment(path)).body).toBe("# Chapter Two\n");
  });

  it("leaves a split note's text as it stood unless a heading is asked for", async () => {
    const draft = "Snowflake Projects/Novel/50_Manuscript/Draft.md";
    await service.manuscript.writeSegment(
      draft,
      "# Draft\n\nBefore the cut.\n\n# The Storm\n\nAfter the cut.\n",
    );
    const source = await service.manuscript.readSegment(draft);

    const { path } = await service.manuscript.splitSegmentAt(
      project,
      draft,
      source.body.indexOf("# The Storm"),
      "Chapter Two",
    );

    expect((await service.manuscript.readSegment(path)).body).toBe(
      "# The Storm\n\nAfter the cut.\n",
    );
  });

  it("says what a split's form asks about the new note's heading", async () => {
    const draft = "Snowflake Projects/Novel/50_Manuscript/Draft.md";
    await service.manuscript.writeSegment(
      draft,
      "# Draft\n\nBefore the cut.\n\nAfter the cut.\n\n# The Storm\n\nRain.\n",
    );
    const body = (await service.manuscript.readSegment(draft)).body;

    // Text that holds a heading of its own further down is given none
    // unasked, and has none at its top to write over.
    expect(
      await service.manuscript.splitNaming(draft, body.indexOf("Before the cut.")),
    ).toEqual({ opening: null, on: false });
    // Text that opens with one offers it to be written over, and keeps it
    // unless the author says so.
    expect(
      await service.manuscript.splitNaming(draft, body.indexOf("# The Storm") - 1),
    ).toEqual({ opening: "The Storm", on: false });

    await service.manuscript.writeSegment(
      draft,
      "# Draft\n\nBefore the cut.\n\nAfter the cut.\n",
    );
    // The note still stands under its own name and plain text is going:
    // the new note takes a heading as the notes around it have one.
    const plain = (await service.manuscript.readSegment(draft)).body;
    expect(
      await service.manuscript.splitNaming(draft, plain.indexOf("After the cut.")),
    ).toEqual({ opening: null, on: true });

    // A note the author gave another heading, or none, keeps its own way.
    await service.manuscript.writeSegment(
      draft,
      "# A Cold Morning\n\nBefore the cut.\n\nAfter the cut.\n",
    );
    const renamed = (await service.manuscript.readSegment(draft)).body;
    expect(
      await service.manuscript.splitNaming(draft, renamed.indexOf("After the cut.")),
    ).toEqual({ opening: null, on: false });
    await service.manuscript.writeSegment(draft, "Before the cut.\n\nAfter the cut.\n");
    const bare = (await service.manuscript.readSegment(draft)).body;
    expect(
      await service.manuscript.splitNaming(draft, bare.indexOf("After the cut.")),
    ).toEqual({ opening: null, on: false });
  });

  it("leaves out the heading the absorbed note opens with, where the merge says so", async () => {
    const draft = "Snowflake Projects/Novel/50_Manuscript/Draft.md";
    const two = await service.manuscript.appendSegment(project, "Two");
    await service.manuscript.writeSegment(draft, "# Draft\n\nThe opening.\n");
    await service.manuscript.writeSegment(two, "\n# Two\n\n\nWhat follows.\n");
    const carried: { at: number; shift: number }[] = [];
    service.manuscript.onSegmentTextCarried = (_from, _into, _body, at, shift) => {
      carried.push({ at, shift });
    };

    await service.mergeManuscriptSegments(project.projectFile, draft, [], {
      dropHeading: true,
    });

    const joined = (await service.manuscript.readSegment(draft)).body;
    expect(joined).toBe("# Draft\n\nThe opening.\n\nWhat follows.\n");
    // The text is carried from the first character past the heading and the
    // blank lines under it, so a mark on it lands on the same words.
    const start = "\n# Two\n\n\n".length;
    const prefix = "# Draft\n\nThe opening.".length + 2;
    expect(carried).toEqual([{ at: 0, shift: start - prefix }]);
    expect(joined.slice(start - (carried[0]?.shift ?? 0))).toBe("What follows.\n");
  });

  it("joins a note whole when it opens with anything but a heading", async () => {
    const draft = "Snowflake Projects/Novel/50_Manuscript/Draft.md";
    const two = await service.manuscript.appendSegment(project, "Two");
    await service.manuscript.writeSegment(draft, "# Draft\n\nThe opening.\n");
    await service.manuscript.writeSegment(two, "What follows.\n\n# Later\n\nMore.\n");

    await service.mergeManuscriptSegments(project.projectFile, draft, [], {
      dropHeading: true,
    });

    // A heading further down is the author's own structure, and stays.
    expect((await service.manuscript.readSegment(draft)).body).toBe(
      "# Draft\n\nThe opening.\n\nWhat follows.\n\n# Later\n\nMore.\n",
    );
  });

  it("leaves the survivor as it stood when the note going was only its heading", async () => {
    const draft = "Snowflake Projects/Novel/50_Manuscript/Draft.md";
    const two = await service.manuscript.appendSegment(project, "Two");
    await service.manuscript.writeSegment(draft, "# Draft\n\nThe opening.\n");
    await service.manuscript.writeSegment(two, "# Two\n");

    await service.mergeManuscriptSegments(project.projectFile, draft, [], {
      dropHeading: true,
    });

    expect((await service.manuscript.readSegment(draft)).body).toBe(
      "# Draft\n\nThe opening.\n",
    );
    expect(fakeVault.getFileByPath(two)).toBeNull();
  });

  it("says what a merge's dialog asks about the note going", async () => {
    const two = await service.manuscript.appendSegment(project, "Two");
    await service.manuscript.writeSegment(two, "# Two\n\nWhat follows.\n");
    expect(await service.manuscript.mergeNaming(two)).toEqual({
      heading: "Two",
      matches: true,
    });

    await service.manuscript.writeSegment(two, "# The Storm\n\nWhat follows.\n");
    expect(await service.manuscript.mergeNaming(two)).toEqual({
      heading: "The Storm",
      matches: false,
    });

    // A heading further down is not the one a merge would leave between
    // the two texts, so nothing is asked about it.
    await service.manuscript.writeSegment(two, "What follows.\n\n# The Storm\n");
    expect(await service.manuscript.mergeNaming(two)).toEqual({
      heading: null,
      matches: false,
    });
  });

  it("merges a segment into the one before it, keeping the earlier place", async () => {
    const draft = "Snowflake Projects/Novel/50_Manuscript/Draft.md";
    const two = await service.manuscript.appendSegment(
      project,
      "Two",
    );
    await service.manuscript.appendSegment(project, "Three");
    await service.manuscript.writeSegment(draft, "# Draft\n\nThe opening.\n");
    await service.manuscript.writeSegment(two, "# Two\n\nWhat follows.\n");

    await service.mergeManuscriptSegments(project.projectFile, draft);

    expect(await titles()).toEqual(["Draft", "Three"]);
    expect((await service.manuscript.readSegment(draft)).body).toBe(
      "# Draft\n\nThe opening.\n\n# Two\n\nWhat follows.\n",
    );
    // The survivor keeps its own place, so the merged text is read where the
    // earlier of the two was.
    expect(sequenceOf(draft)).toBe(1024);
    expect(fakeVault.getFileByPath(two)).toBeNull();
  });

  it("keeps the draft pointed somewhere when its note is merged away", async () => {
    const draft = "Snowflake Projects/Novel/50_Manuscript/Draft.md";
    const opening = await service.manuscript.prependSegment(
      project,
      "Prologue",
    );

    await service.mergeManuscriptSegments(project.projectFile, opening);

    const reloaded = await service.loadProject(project.projectFile);
    expect(reloaded.links.draft).toBe(opening);
    expect(fakeVault.getFileByPath(draft)).toBeNull();
    expect(reloaded.structureIssues).toEqual([]);
  });

  it("refuses to merge the last segment, which has nothing after it", async () => {
    await service.manuscript.appendSegment(project, "Two");

    await expect(
      service.mergeManuscriptSegments(
        project.projectFile,
        "Snowflake Projects/Novel/50_Manuscript/Two.md",
      ),
    ).rejects.toThrow(/no manuscript note after/iu);
  });

  it("keeps the project pointing at whatever note now comes first", async () => {
    const link = async (): Promise<unknown> =>
      (await service.readManagedFrontmatter(project.projectFile))[
        FRONTMATTER_KEYS.draft
      ];
    expect(await link()).toBe(
      "[[Snowflake Projects/Novel/50_Manuscript/Draft|Draft]]",
    );

    // A note written before the opening one takes its place at the front, and
    // the project has to follow it there.
    const prologue = await service.manuscript.prependSegment(
      project,
      "Prologue",
    );
    const reloaded = await service.loadProject(project.projectFile);
    expect(reloaded.links.draft).toBe(prologue);
    expect(await link()).toBe(
      "[[Snowflake Projects/Novel/50_Manuscript/Prologue|Prologue]]",
    );

    // Merging it away hands the front back to the note behind it.
    await service.mergeManuscriptSegments(project.projectFile, prologue);
    const merged = await service.loadProject(project.projectFile);
    expect(merged.links.draft).toBe(prologue);

    // And moving a later note to the front is followed too.
    const three = await service.manuscript.appendSegment(
      project,
      "Three",
    );
    await service.manuscript.moveSegment(merged, three, 0);
    const moved = await service.loadProject(project.projectFile);
    expect(moved.links.draft).toBe(three);
  });

  it("brings a draft kept outside the manuscript folder into it", async () => {
    const draft = "Snowflake Projects/Novel/50_Manuscript/Draft.md";
    // The author files their only draft somewhere else. Obsidian rewrites the
    // project's link to follow it, so the project still names it -- but a
    // manuscript is the manuscript folder, so the manuscript is now empty.
    await service.repository.renameFile(
      draft,
      "Snowflake Projects/Novel/80_Material/Draft.md",
    );
    await service.repository.updateFrontmatter(project.projectFile, {
      [FRONTMATTER_KEYS.draft]:
        "[[Snowflake Projects/Novel/80_Material/Draft|Draft]]",
    });
    await service.manuscript.writeSegment(
      "Snowflake Projects/Novel/80_Material/Draft.md",
      "# Draft\n\nProse the author would rather keep.\n",
    );

    const reported = await service.loadProject(project.projectFile);
    expect(reported.structureIssues.map((issue) => issue.code)).toContain(
      "missing-artifact",
    );

    const repaired = await service.repairMissingStructureItem(
      project.projectFile,
      `${project.rootPath}/50_Manuscript/Draft.md`,
    );

    // Brought home rather than left orphaned beside a fresh empty draft.
    expect(repaired.links.draft).toBe(draft);
    expect((await service.manuscript.readSegment(draft)).body).toBe(
      "# Draft\n\nProse the author would rather keep.\n",
    );
    expect(
      fakeVault.getFileByPath("Snowflake Projects/Novel/80_Material/Draft.md"),
    ).toBeNull();
    expect(repaired.structureIssues).toEqual([]);
  });

  it("moves a segment without touching what any of them say", async () => {
    await service.manuscript.appendSegment(project, "Two");
    const three = await service.manuscript.appendSegment(
      project,
      "Three",
    );
    const bodyBefore = (await service.manuscript.readSegment(three)).body;

    await service.manuscript.moveSegment(
      project,
      three,
      0,
    );

    expect(await titles()).toEqual(["Three", "Draft", "Two"]);
    expect((await service.manuscript.readSegment(three)).body).toBe(bodyBefore);
  });

  it("keeps the frontmatter when text is written back", async () => {
    const draft = "Snowflake Projects/Novel/50_Manuscript/Draft.md";
    await service.manuscript.appendSegment(project, "Two");

    await service.manuscript.writeSegment(draft, "# Draft\n\nRewritten.\n");

    expect(sequenceOf(draft)).toBe(1024);
    expect(fakeVault.contents.get(draft)).toContain("Rewritten.");
  });

  it("refuses a save aimed at a revision the file has moved past", async () => {
    const draft = "Snowflake Projects/Novel/50_Manuscript/Draft.md";
    const stale = (await service.manuscript.readSegment(draft)).revision;
    await service.manuscript.writeSegment(draft, "# Draft\n\nSomebody else.\n");

    await expect(
      service.manuscript.writeSegment(draft, "# Draft\n\nMine.\n", stale),
    ).rejects.toThrow(/changed/iu);
    expect(fakeVault.contents.get(draft)).toContain("Somebody else.");
  });
});

describe("manuscript health checks", () => {
  let fakeVault: FakeVault;
  let service: SnowflakeProjectService;
  let project: ProjectSnapshot;

  beforeEach(async () => {
    const environment = createFakeEnvironment();
    fakeVault = environment.fakeVault;
    service = new SnowflakeProjectService(
      environment.vault,
      environment.fileManager,
      environment.metadataCache,
    );
    project = await service.createProject({ title: "Novel", locale: "en" });
    await service.manuscript.appendSegment(project, "Two");
    project = await service.loadProject(project.projectFile);
  });

  const codes = (snapshot: ProjectSnapshot): string[] =>
    snapshot.structureIssues.map((issue) => issue.code);

  it("reports a manuscript note that stores no place", async () => {
    await service.repository.updateFrontmatter(
      "Snowflake Projects/Novel/50_Manuscript/Two.md",
      { [FRONTMATTER_KEYS.manuscriptSequence]: undefined },
    );
    const snapshot = await service.loadProject(project.projectFile);

    expect(codes(snapshot)).toContain("missing-manuscript-sequence");
    const issue = snapshot.structureIssues.find(
      (candidate) => candidate.code === "missing-manuscript-sequence",
    );
    expect(issue?.path).toBe("Snowflake Projects/Novel/50_Manuscript/Two.md");
    expect(issue?.names).toEqual(["50_Manuscript/Two"]);
    expect(issue?.repairable).toBe(true);
  });

  it("tells an unreadable place apart from a missing one", async () => {
    await service.repository.updateFrontmatter(
      "Snowflake Projects/Novel/50_Manuscript/Two.md",
      { [FRONTMATTER_KEYS.manuscriptSequence]: "second" },
    );
    const snapshot = await service.loadProject(project.projectFile);

    expect(codes(snapshot)).toContain("invalid-manuscript-sequence");
    expect(codes(snapshot)).not.toContain("missing-manuscript-sequence");
  });

  it("reports two notes claiming the same place", async () => {
    await service.repository.updateFrontmatter(
      "Snowflake Projects/Novel/50_Manuscript/Two.md",
      { [FRONTMATTER_KEYS.manuscriptSequence]: 1024 },
    );
    const snapshot = await service.loadProject(project.projectFile);

    const issue = snapshot.structureIssues.find(
      (candidate) => candidate.code === "duplicate-manuscript-sequence",
    );
    // One to a line in the report, and each by where it is filed.
    expect(issue?.names).toEqual(["50_Manuscript/Draft", "50_Manuscript/Two"]);
  });

  it("repairs by renumbering, leaving every word where it was", async () => {
    const two = "Snowflake Projects/Novel/50_Manuscript/Two.md";
    await service.manuscript.writeSegment(two, "# Two\n\nThe second chapter.\n");
    await service.repository.updateFrontmatter(two, {
      [FRONTMATTER_KEYS.manuscriptSequence]: 1024,
    });
    const snapshot = await service.loadProject(project.projectFile);
    const issue = snapshot.structureIssues.find(
      (candidate) => candidate.code === "duplicate-manuscript-sequence",
    );

    const repaired = await service.repairMissingStructureItem(
      project.projectFile,
      issue?.path ?? "",
    );

    expect(
      repaired.structureIssues.map((candidate) => candidate.code),
    ).not.toContain("duplicate-manuscript-sequence");
    expect(fakeVault.contents.get(two)).toContain("The second chapter.");
    expect(
      (await service.manuscript.listSegments(project)).map(
        ({ sequence }) => sequence,
      ),
    ).toEqual([1024, 2048]);
  });
});

describe("what a manuscript costs to read", () => {
  let fakeVault: FakeVault;
  let fakeMetadataCache: FakeMetadataCache;
  let service: SnowflakeProjectService;
  let project: ProjectSnapshot;

  const reads = (): string[] =>
    fakeVault.readCalls.filter((path) => path.includes("/50_Manuscript/"));

  const sequenceOf = (path: string): unknown =>
    parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "").frontmatter[
      FRONTMATTER_KEYS.manuscriptSequence
    ];

  /**
   * Moves every manuscript note's stat without changing a byte, the state a
   * renumbering or an outside edit leaves behind: whatever was read before
   * can no longer be trusted, and the repository's record of it goes stale.
   */
  const ageManuscript = (): void => {
    for (const path of [...fakeVault.contents.keys()]) {
      if (path.includes("/50_Manuscript/")) {
        fakeVault.write(path, fakeVault.contents.get(path) ?? "");
      }
    }
  };

  beforeEach(async () => {
    const environment = createFakeEnvironment();
    fakeVault = environment.fakeVault;
    fakeMetadataCache = environment.fakeMetadataCache;
    service = new SnowflakeProjectService(
      environment.vault,
      environment.fileManager,
      environment.metadataCache,
    );
    project = await service.createProject({ title: "Novel", locale: "en" });
    for (const title of ["Two", "Three", "Four"]) {
      await service.manuscript.appendSegment(project, title);
    }
    project = await service.loadProject(project.projectFile);
  });

  it("opens no note to say what order the manuscript reads in", async () => {
    fakeVault.readCalls.length = 0;
    const segments = await service.manuscript.listSegments(project);

    expect(segments.map(({ title }) => title)).toEqual([
      "Draft",
      "Two",
      "Three",
      "Four",
    ]);
    expect(reads()).toEqual([]);
  });

  it("opens every note when the answer is about to be written back", async () => {
    // Aged first: a record still fresh is as good as the file, so only notes
    // that have moved since they were last read cost anything to consult.
    ageManuscript();
    fakeVault.readCalls.length = 0;
    await service.manuscript.listSegmentsFromFiles(project);

    expect(new Set(reads()).size).toBe(4);
  });

  it("re-opens nothing it already holds, when nothing has moved", async () => {
    await service.manuscript.listSegmentsFromFiles(project);
    fakeVault.readCalls.length = 0;
    await service.manuscript.listSegmentsFromFiles(project);

    expect(reads()).toEqual([]);
  });

  it("goes over the manuscript once to load a project, not twice", async () => {
    fakeVault.readCalls.length = 0;
    fakeMetadataCache.getFileCacheCalls.length = 0;
    // The snapshot cache would answer for free; the question here is what a
    // real rebuild pays, so it is made to happen.
    service.forgetSnapshots();
    await service.loadProject(project.projectFile);

    // Both questions a load asks of the manuscript -- what order it reads in,
    // and whether anything is wrong with that order -- come off one pass.
    expect(fakeMetadataCache.getFileCacheCalls).toHaveLength(4);
    // Step 10's artifact is the opening note, which is read for its content on
    // any project. Nothing else in the manuscript is opened at all.
    expect(new Set(reads())).toEqual(
      new Set(["Snowflake Projects/Novel/50_Manuscript/Draft.md"]),
    );
  });

  it("opens a note being deleted and the one either side of it, not the whole book", async () => {
    const folder = "Snowflake Projects/Novel/50_Manuscript";
    await service.manuscript.appendSegment(project, "Five");
    project = await service.loadProject(project.projectFile);
    ageManuscript();
    fakeVault.readCalls.length = 0;

    const gone = await service.manuscript.removeSegment(project, `${folder}/Three.md`);

    expect(gone.neighbour).toBe(`${folder}/Two.md`);
    // The index is taken at its word for the rest, as a merge takes it.
    expect(new Set(reads())).toEqual(
      new Set([`${folder}/Two.md`, `${folder}/Three.md`, `${folder}/Four.md`]),
    );
  });

  it("goes over the whole book once for a deletion that closes the numbers up, and not at all for one that does not", async () => {
    const folder = "Snowflake Projects/Novel/50_Manuscript";
    const goneOver = vi.spyOn(service.manuscript, "listSegmentsFromFiles");

    await service.manuscript.removeSegment(project, `${folder}/Four.md`);
    expect(goneOver).not.toHaveBeenCalled();

    await service.manuscript.removeSegment(project, `${folder}/Two.md`, [
      { path: `${folder}/Three.md`, title: "Two" },
    ]);
    // Every name a renumbering moves has to be right, so the notes are gone
    // over for it. It used to be twice: once more for the deletion itself.
    expect(goneOver).toHaveBeenCalledTimes(1);
    goneOver.mockRestore();
  });

  it("finds a note the index has not caught up with", async () => {
    const three = "Snowflake Projects/Novel/50_Manuscript/Three.md";
    fakeMetadataCache.unindexed.add(three);

    const segments = await service.manuscript.listSegments(project);

    expect(segments.map(({ title }) => title)).toEqual([
      "Draft",
      "Two",
      "Three",
      "Four",
    ]);
    expect(segments[2]?.hasStoredSequence).toBe(true);
    // Found by opening it, which is the price of the index not knowing it yet.
    expect(reads()).toContain(three);
  });

  it("finds a note the index has an entry for but no frontmatter in", async () => {
    // The state a note passes through between being written and having its
    // frontmatter put in. Taken at its word, the note drops out of its own
    // manuscript, and a stream centred on it loses the reader's place.
    const three = "Snowflake Projects/Novel/50_Manuscript/Three.md";
    fakeMetadataCache.halfSeen.add(three);

    const segments = await service.manuscript.listSegments(project);

    expect(segments.map(({ title }) => title)).toEqual([
      "Draft",
      "Two",
      "Three",
      "Four",
    ]);
    expect(segments[2]?.hasStoredSequence).toBe(true);
    expect(reads()).toContain(three);
  });

  it("keeps a note the index has only half seen right after it was made", async () => {
    const created = await service.manuscript.insertSegmentAfter(
      project,
      "Snowflake Projects/Novel/50_Manuscript/Two.md",
      "Two And A Half",
    );
    fakeMetadataCache.halfSeen.add(created);

    expect(
      (await service.manuscript.listSegments(project)).map(({ title }) => title),
    ).toEqual(["Draft", "Two", "Two And A Half", "Three", "Four"]);
  });

  it("reports a place the index has not caught up with as it is written", async () => {
    const two = "Snowflake Projects/Novel/50_Manuscript/Two.md";
    await service.repository.updateFrontmatter(two, {
      [FRONTMATTER_KEYS.manuscriptSequence]: "second",
    });
    fakeMetadataCache.unindexed.add(two);

    const snapshot = await service.loadProject(project.projectFile);

    expect(snapshot.structureIssues.map((issue) => issue.code)).toContain(
      "invalid-manuscript-sequence",
    );
  });

  it("opens two notes to place a chapter between them, not the book", async () => {
    // Every note aged, so any the insertion consulted would show in the
    // count: the book staying closed is the point.
    ageManuscript();
    fakeVault.readCalls.length = 0;
    const placed = await service.manuscript.insertSegmentAfter(
      project,
      "Snowflake Projects/Novel/50_Manuscript/Two.md",
      "Two And A Half",
    );

    expect(
      (await service.manuscript.listSegments(project)).map(
        ({ title }) => title,
      ),
    ).toEqual(["Draft", "Two", "Two And A Half", "Three", "Four"]);
    // Only the pair the new place goes between, and the note being created.
    expect(new Set(reads())).toEqual(
      new Set([
        "Snowflake Projects/Novel/50_Manuscript/Two.md",
        "Snowflake Projects/Novel/50_Manuscript/Three.md",
        placed,
      ]),
    );
  });

  it("opens one note to add a chapter at the end", async () => {
    fakeVault.readCalls.length = 0;
    const added = await service.manuscript.appendSegment(project, "Five");

    expect(new Set(reads())).toEqual(
      new Set(["Snowflake Projects/Novel/50_Manuscript/Four.md", added]),
    );
    expect(sequenceOf(added)).toBe(5 * 1024);
  });

  it("goes back to the notes when the index is behind on a place it needs", async () => {
    // What a renumbering leaves behind: the run was rewritten whole, so the
    // index is behind on the very notes the new place goes between.
    const stale = (path: string, sequence: number): void => {
      fakeMetadataCache.behind.set(path, {
        "snowflake-schema": 1,
        "snowflake-document": "draft",
        "snowflake-project-id": project.id,
        [FRONTMATTER_KEYS.manuscriptSequence]: sequence,
      });
    };
    stale("Snowflake Projects/Novel/50_Manuscript/Two.md", 2000);
    stale("Snowflake Projects/Novel/50_Manuscript/Three.md", 3000);
    // The rewrite moved the files as well, so the repository's records of
    // them are as far behind as the index.
    ageManuscript();
    fakeVault.readCalls.length = 0;

    const placed = await service.manuscript.insertSegmentAfter(
      project,
      "Snowflake Projects/Novel/50_Manuscript/Two.md",
      "Two And A Half",
    );

    // Every note opened, because one answer being wrong makes all of them
    // suspect -- and the place is worked out from what the notes really say,
    // not from the 2500 the index would have given.
    expect(new Set(reads()).size).toBeGreaterThan(4);
    expect(sequenceOf(placed)).toBe(2560);
    expect(
      (await service.manuscript.listSegmentsFromFiles(project)).map(
        ({ title }) => title,
      ),
    ).toEqual(["Draft", "Two", "Two And A Half", "Three", "Four"]);
  });

  it("places a chapter beside one the index has never seen", async () => {
    const three = "Snowflake Projects/Novel/50_Manuscript/Three.md";
    fakeMetadataCache.unindexed.add(three);

    const placed = await service.manuscript.insertSegmentAfter(
      project,
      three,
      "Three And A Half",
    );

    expect(sequenceOf(placed)).toBe(3584);
    expect(
      (await service.manuscript.listSegments(project)).map(({ title }) => title),
    ).toEqual(["Draft", "Two", "Three", "Three And A Half", "Four"]);
  });

  it("goes back to the notes when a place has not been written down yet", async () => {
    // A manuscript grown from the single draft every older project has: the
    // index cannot tell a place it has not caught from one that was never
    // written, and the second would send that note to the back of the book.
    const environment = createFakeEnvironment();
    const grown = new SnowflakeProjectService(
      environment.vault,
      environment.fileManager,
      environment.metadataCache,
    );
    const fresh = await grown.createProject({ title: "Grown", locale: "en" });
    environment.fakeVault.readCalls.length = 0;

    await grown.manuscript.appendSegment(fresh, "Chapter Two");

    expect(
      (await grown.manuscript.listSegments(fresh)).map(({ title }) => title),
    ).toEqual(["Draft", "Chapter Two"]);
    expect(
      environment.fakeVault.readCalls.some((path) => path.endsWith("Draft.md")),
    ).toBe(true);
  });

  it("says how a note stands without opening it", async () => {
    const two = "Snowflake Projects/Novel/50_Manuscript/Two.md";
    const before = service.manuscript.segmentStamp(two);
    fakeVault.readCalls.length = 0;

    expect(service.manuscript.segmentStamp(two)).toBe(before);
    expect(reads()).toEqual([]);

    await service.manuscript.writeSegment(two, "# Two\n\nRewritten.\n");

    expect(service.manuscript.segmentStamp(two)).not.toBe(before);
    expect(service.manuscript.segmentStamp("Nowhere.md")).toBeNull();
  });
});

describe("renaming manuscript notes in a batch", () => {
  let fakeVault: FakeVault;
  let renameCalls: Array<{ from: string; to: string }>;
  let service: SnowflakeProjectService;
  let project: ProjectSnapshot;
  const folder = "Snowflake Projects/Novel/50_Manuscript";

  const titles = async (): Promise<string[]> =>
    (await service.manuscript.listSegments(project)).map(({ title }) => title);
  const bodyOf = (path: string): string =>
    parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "").body;
  const sequenceOf = (path: string): unknown =>
    parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "").frontmatter[
      FRONTMATTER_KEYS.manuscriptSequence
    ];

  beforeEach(async () => {
    const environment = createFakeEnvironment();
    fakeVault = environment.fakeVault;
    renameCalls = environment.fakeFileManager.renameCalls;
    service = new SnowflakeProjectService(
      environment.vault,
      environment.fileManager,
      environment.metadataCache,
    );
    project = await service.createProject({ title: "Novel", locale: "en" });
    for (const title of ["Chapter 3", "Chapter 4", "Chapter 5"]) {
      await service.manuscript.appendSegment(project, title);
    }
  });

  it("moves every note up by one, the last first, so no name is ever taken twice", async () => {
    const before = renameCalls.length;
    const sequences = [3, 4, 5].map((n) => sequenceOf(`${folder}/Chapter ${n}.md`));

    const outcome = await service.manuscript.renameSegments(project, [
      { path: `${folder}/Chapter 3.md`, title: "Chapter 4" },
      { path: `${folder}/Chapter 4.md`, title: "Chapter 5" },
      { path: `${folder}/Chapter 5.md`, title: "Chapter 6" },
    ]);

    expect(renameCalls.slice(before).map((call) => call.to.split("/").pop())).toEqual([
      "Chapter 6.md",
      "Chapter 5.md",
      "Chapter 4.md",
    ]);
    expect(outcome).toEqual({
      renamed: [
        { from: `${folder}/Chapter 5.md`, to: `${folder}/Chapter 6.md` },
        { from: `${folder}/Chapter 4.md`, to: `${folder}/Chapter 5.md` },
        { from: `${folder}/Chapter 3.md`, to: `${folder}/Chapter 4.md` },
      ],
      skipped: [],
    });
    expect(await titles()).toEqual(["Draft", "Chapter 4", "Chapter 5", "Chapter 6"]);
    // The positions are the notes' own and never move with a name.
    expect([4, 5, 6].map((n) => sequenceOf(`${folder}/Chapter ${n}.md`))).toEqual(
      sequences,
    );
  });

  it("rewrites the heading only where it still is the name the note was made under", async () => {
    // One author kept the heading the template wrote; another wrote their own.
    await service.manuscript.writeSegment(
      `${folder}/Chapter 4.md`,
      "# The Long Road\n\nWords.\n",
    );

    await service.manuscript.renameSegments(project, [
      { path: `${folder}/Chapter 3.md`, title: "Chapter 4" },
      { path: `${folder}/Chapter 4.md`, title: "Chapter 5" },
      { path: `${folder}/Chapter 5.md`, title: "Chapter 6" },
    ]);

    expect(bodyOf(`${folder}/Chapter 4.md`)).toContain("# Chapter 4\n");
    expect(bodyOf(`${folder}/Chapter 4.md`)).not.toContain("# Chapter 3");
    expect(bodyOf(`${folder}/Chapter 5.md`)).toContain("# The Long Road\n");
    expect(bodyOf(`${folder}/Chapter 6.md`)).toContain("# Chapter 6\n");
  });

  it("refuses the whole batch when a name it needs is taken by a note outside it", async () => {
    await fakeVault.create(`${folder}/Chapter 6.md`, "# Stray\n\nNot a draft.\n");
    const before = renameCalls.length;

    await expect(
      service.manuscript.renameSegments(project, [
        { path: `${folder}/Chapter 4.md`, title: "Chapter 5" },
        { path: `${folder}/Chapter 5.md`, title: "Chapter 6" },
      ]),
    ).rejects.toThrow(/Chapter 6\.md/u);

    expect(renameCalls.length).toBe(before);
    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4", "Chapter 5"]);
  });

  it("refuses a batch that would give two notes one name", async () => {
    const before = renameCalls.length;
    await expect(
      service.manuscript.renameSegments(project, [
        { path: `${folder}/Chapter 3.md`, title: "Chapter 9" },
        { path: `${folder}/Chapter 4.md`, title: "Chapter 9" },
      ]),
    ).rejects.toThrow(/Chapter 9\.md/u);
    expect(renameCalls.length).toBe(before);
  });

  it("moves every note down by one, the first first, so each takes the name the note before it gave up", async () => {
    const before = renameCalls.length;

    const outcome = await service.manuscript.renameSegments(project, [
      { path: `${folder}/Chapter 3.md`, title: "Chapter 2" },
      { path: `${folder}/Chapter 4.md`, title: "Chapter 3" },
      { path: `${folder}/Chapter 5.md`, title: "Chapter 4" },
    ]);

    expect(renameCalls.slice(before).map((call) => call.to.split("/").pop())).toEqual([
      "Chapter 2.md",
      "Chapter 3.md",
      "Chapter 4.md",
    ]);
    expect(outcome.renamed.map(({ to }) => to.split("/").pop())).toEqual([
      "Chapter 2.md",
      "Chapter 3.md",
      "Chapter 4.md",
    ]);
    expect(await titles()).toEqual(["Draft", "Chapter 2", "Chapter 3", "Chapter 4"]);
    expect(bodyOf(`${folder}/Chapter 2.md`)).toContain("# Chapter 2\n");
  });

  it("reads the order off the names, however the batch is written", async () => {
    const before = renameCalls.length;

    await service.manuscript.renameSegments(project, [
      { path: `${folder}/Chapter 5.md`, title: "Chapter 4" },
      { path: `${folder}/Chapter 4.md`, title: "Chapter 3" },
      { path: `${folder}/Chapter 3.md`, title: "Chapter 2" },
    ]);

    expect(renameCalls.slice(before).map((call) => call.to.split("/").pop())).toEqual([
      "Chapter 2.md",
      "Chapter 3.md",
      "Chapter 4.md",
    ]);
  });

  it("refuses a batch in which two notes would trade names", async () => {
    const before = renameCalls.length;
    await expect(
      service.manuscript.renameSegments(project, [
        { path: `${folder}/Chapter 3.md`, title: "Chapter 4" },
        { path: `${folder}/Chapter 4.md`, title: "Chapter 3" },
      ]),
    ).rejects.toThrow(/Chapter [34]\.md/u);
    expect(renameCalls.length).toBe(before);
    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4", "Chapter 5"]);
  });

  it("closes the gap a merged note leaves, the freed name taken first", async () => {
    const before = renameCalls.length;

    const { renumbered } = await service.mergeManuscriptSegments(
      project.projectFile,
      `${folder}/Draft.md`,
      [
        { path: `${folder}/Chapter 4.md`, title: "Chapter 3" },
        { path: `${folder}/Chapter 5.md`, title: "Chapter 4" },
      ],
    );

    expect(renumbered.renamed.map(({ to }) => to.split("/").pop())).toEqual([
      "Chapter 3.md",
      "Chapter 4.md",
    ]);
    expect(renameCalls.slice(before).map((call) => call.to.split("/").pop())).toEqual([
      "Chapter 3.md",
      "Chapter 4.md",
    ]);
    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4"]);
    // The absorbed text is in the survivor, and the note that took the freed
    // name carries it as its heading too.
    expect(bodyOf(`${folder}/Draft.md`)).toContain("# Chapter 3\n");
    expect(bodyOf(`${folder}/Chapter 3.md`)).toContain("# Chapter 3\n");
    expect(bodyOf(`${folder}/Chapter 3.md`)).not.toContain("# Chapter 4");
  });

  it("refuses the whole merge when a name the renumbering needs is taken, nothing joined", async () => {
    await fakeVault.create(`${folder}/Chapter 2.md`, "# Stray\n\nNot a draft.\n");
    const before = renameCalls.length;

    await expect(
      service.mergeManuscriptSegments(project.projectFile, `${folder}/Chapter 3.md`, [
        { path: `${folder}/Chapter 5.md`, title: "Chapter 2" },
      ]),
    ).rejects.toThrow(/Chapter 2\.md/u);

    expect(renameCalls.length).toBe(before);
    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4", "Chapter 5"]);
    expect(fakeVault.getFileByPath(`${folder}/Chapter 4.md`)).not.toBeNull();
  });

  it("rewrites the heading of a note whose title the file name could not carry as typed", async () => {
    const path = await service.manuscript.appendSegment(project, "Chapter 6: Dawn");
    expect(path).toBe(`${folder}/Chapter 6- Dawn.md`);
    expect(bodyOf(path)).toContain("# Chapter 6: Dawn\n");

    await service.manuscript.renameSegments(project, [{ path, title: "Chapter 7: Dawn" }]);

    expect(bodyOf(`${folder}/Chapter 7- Dawn.md`)).toContain("# Chapter 7: Dawn\n");
    expect(bodyOf(`${folder}/Chapter 7- Dawn.md`)).not.toContain("Chapter 6");
    // A name a clash moved along still reads as the template's own.
    const twin = await service.manuscript.appendSegment(project, "Chapter 5");
    expect(twin).toBe(`${folder}/Chapter 5 (2).md`);
    await service.manuscript.renameSegments(project, [{ path: twin, title: "Chapter 8" }]);
    expect(bodyOf(`${folder}/Chapter 8.md`)).toContain("# Chapter 8\n");
  });

  it("makes a note among the notes it moves, a bare number taking the name just vacated", async () => {
    const before = renameCalls.length;

    const { path, renumbered } = await service.manuscript.createSegmentAt(
      project,
      { after: `${folder}/Chapter 3.md` },
      "Chapter 4",
      [
        { path: `${folder}/Chapter 4.md`, title: "Chapter 5" },
        { path: `${folder}/Chapter 5.md`, title: "Chapter 6" },
      ],
    );

    expect(path).toBe(`${folder}/Chapter 4.md`);
    expect(renumbered.renamed.map(({ to }) => to.split("/").pop())).toEqual([
      "Chapter 6.md",
      "Chapter 5.md",
    ]);
    expect(renameCalls.length - before).toBe(2);
    expect(await titles()).toEqual([
      "Draft",
      "Chapter 3",
      "Chapter 4",
      "Chapter 5",
      "Chapter 6",
    ]);
    expect(bodyOf(`${folder}/Chapter 4.md`)).toContain("# Chapter 4\n");
    expect(bodyOf(`${folder}/Chapter 5.md`)).toContain("# Chapter 5\n");
  });

  it("splits with the same renumbering, the new note taking the vacated name", async () => {
    const source = bodyOf(`${folder}/Chapter 3.md`);
    const { path, renumbered } = await service.manuscript.splitSegmentAt(
      project,
      `${folder}/Chapter 3.md`,
      source.length,
      "Chapter 4",
      [
        { path: `${folder}/Chapter 4.md`, title: "Chapter 5" },
        { path: `${folder}/Chapter 5.md`, title: "Chapter 6" },
      ],
    );

    expect(path).toBe(`${folder}/Chapter 4.md`);
    expect(renumbered.renamed.length).toBe(2);
    expect(await titles()).toEqual([
      "Draft",
      "Chapter 3",
      "Chapter 4",
      "Chapter 5",
      "Chapter 6",
    ]);
  });

  it("refuses to split a note that moved on from the version the place was found in, before anything is renamed", async () => {
    const before = renameCalls.length;
    const source = await service.manuscript.readSegment(`${folder}/Chapter 3.md`);
    await service.manuscript.writeSegment(source.path, `One more line.\n\n${source.body}`, source.revision);

    await expect(
      service.manuscript.splitSegmentAt(
        project,
        source.path,
        source.body.length,
        "Chapter 4",
        [
          { path: `${folder}/Chapter 4.md`, title: "Chapter 5" },
          { path: `${folder}/Chapter 5.md`, title: "Chapter 6" },
        ],
        { expectedRevision: source.revision },
      ),
    ).rejects.toBeInstanceOf(ConcurrentChangeError);

    expect(renameCalls.length).toBe(before);
    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4", "Chapter 5"]);
    expect(bodyOf(source.path)).toContain("One more line.");
  });

  it("puts everything back where the note changes while the notes after it are renamed", async () => {
    const source = await service.manuscript.readSegment(`${folder}/Chapter 3.md`);
    const headings = [4, 5].map((number) => bodyOf(`${folder}/Chapter ${String(number)}.md`));
    // The author saves a line into the note in the middle of the renumbering.
    const rename = service.repository.renameFile.bind(service.repository);
    let typed = false;
    const renaming = vi
      .spyOn(service.repository, "renameFile")
      .mockImplementation(async (from, to) => {
        if (!typed) {
          typed = true;
          const standing = await service.manuscript.readSegment(source.path);
          await service.manuscript.writeSegment(source.path, `One more line.\n\n${standing.body}`, standing.revision);
        }
        return rename(from, to);
      });

    await expect(
      service.manuscript.splitSegmentAt(
        project,
        source.path,
        source.body.length,
        "Chapter 4",
        [
          { path: `${folder}/Chapter 4.md`, title: "Chapter 5" },
          { path: `${folder}/Chapter 5.md`, title: "Chapter 6" },
        ],
        { expectedRevision: source.revision },
      ),
    ).rejects.toBeInstanceOf(ConcurrentChangeError);
    renaming.mockRestore();

    // No note was made, every note has the name and the heading it had, and the author's line stands.
    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4", "Chapter 5"]);
    expect([4, 5].map((number) => bodyOf(`${folder}/Chapter ${String(number)}.md`))).toEqual(headings);
    expect(bodyOf(source.path)).toBe(`One more line.\n\n${source.body}`);
  });

  it("refuses a note whose name a moved note is about to take, nothing renamed and nothing made", async () => {
    const before = renameCalls.length;

    await expect(
      service.manuscript.createSegmentAt(
        project,
        { after: `${folder}/Chapter 3.md` },
        "Chapter 5",
        [
          { path: `${folder}/Chapter 4.md`, title: "Chapter 5" },
          { path: `${folder}/Chapter 5.md`, title: "Chapter 6" },
        ],
      ),
    ).rejects.toThrow(/Chapter 5\.md/u);

    expect(renameCalls.length).toBe(before);
    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4", "Chapter 5"]);
  });

  it("puts every rename back when the note cannot be made, headings included", async () => {
    await service.manuscript.writeSegment(
      `${folder}/Chapter 5.md`,
      "# The Long Road\n\nWords.\n",
    );

    await expect(
      service.manuscript.createSegmentAt(
        project,
        { after: `${folder}/Missing.md` },
        "Chapter 4",
        [
          { path: `${folder}/Chapter 4.md`, title: "Chapter 5" },
          { path: `${folder}/Chapter 5.md`, title: "Chapter 6" },
        ],
      ),
    ).rejects.toThrow(/Missing\.md/u);

    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4", "Chapter 5"]);
    expect(bodyOf(`${folder}/Chapter 4.md`)).toContain("# Chapter 4\n");
    expect(bodyOf(`${folder}/Chapter 5.md`)).toContain("# The Long Road\n");
    expect(fakeVault.getFileByPath(`${folder}/Chapter 6.md`)).toBeNull();
  });

  it("leaves a note alone whose name does not change, and answers nothing for an empty batch", async () => {
    expect(await service.manuscript.renameSegments(project, [])).toEqual({
      renamed: [],
      skipped: [],
    });
    const before = renameCalls.length;
    expect(
      await service.manuscript.renameSegments(project, [
        { path: `${folder}/Chapter 3.md`, title: "Chapter 3" },
      ]),
    ).toEqual({ renamed: [], skipped: [] });
    expect(renameCalls.length).toBe(before);
  });
});

describe("renaming and deleting one manuscript note", () => {
  let fakeVault: FakeVault;
  let renameCalls: Array<{ from: string; to: string }>;
  let trashCalls: string[];
  let service: SnowflakeProjectService;
  let project: ProjectSnapshot;
  const folder = "Snowflake Projects/Novel/50_Manuscript";

  const titles = async (): Promise<string[]> =>
    (await service.manuscript.listSegments(project)).map(({ title }) => title);
  const bodyOf = (path: string): string =>
    parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "").body;
  const sequenceOf = (path: string): unknown =>
    parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "").frontmatter[
      FRONTMATTER_KEYS.manuscriptSequence
    ];

  beforeEach(async () => {
    const environment = createFakeEnvironment();
    fakeVault = environment.fakeVault;
    renameCalls = environment.fakeFileManager.renameCalls;
    trashCalls = environment.fakeFileManager.trashCalls;
    service = new SnowflakeProjectService(
      environment.vault,
      environment.fileManager,
      environment.metadataCache,
    );
    project = await service.createProject({ title: "Novel", locale: "en" });
    for (const title of ["Chapter 3", "Chapter 4", "Chapter 5"]) {
      await service.manuscript.appendSegment(project, title);
    }
  });

  it("says what the rename form opens on: the name, the heading, and whether they agree", async () => {
    expect(await service.manuscript.segmentNaming(`${folder}/Chapter 3.md`)).toEqual({
      name: "Chapter 3",
      heading: "Chapter 3",
      matches: true,
    });
    // A heading the author wrote is another heading.
    await service.manuscript.writeSegment(
      `${folder}/Chapter 4.md`,
      "# The Long Road\n\nProse.\n",
    );
    expect(await service.manuscript.segmentNaming(`${folder}/Chapter 4.md`)).toEqual({
      name: "Chapter 4",
      heading: "The Long Road",
      matches: false,
    });
    // And a note may have none at all.
    await service.manuscript.writeSegment(`${folder}/Chapter 5.md`, "Prose alone.\n");
    expect(await service.manuscript.segmentNaming(`${folder}/Chapter 5.md`)).toEqual({
      name: "Chapter 5",
      heading: null,
      matches: false,
    });
  });

  it("renames the file and, asked to, the heading with it, the note keeping its place", async () => {
    const sequence = sequenceOf(`${folder}/Chapter 4.md`);

    expect(
      await service.manuscript.renameSegment(project, `${folder}/Chapter 4.md`, "Chapter 4: Dawn", {
        heading: true,
      }),
    ).toEqual({ from: `${folder}/Chapter 4.md`, to: `${folder}/Chapter 4- Dawn.md` });

    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4- Dawn", "Chapter 5"]);
    // The heading holds the name as typed; the file what a file name can carry.
    expect(bodyOf(`${folder}/Chapter 4- Dawn.md`)).toContain("# Chapter 4: Dawn\n");
    expect(sequenceOf(`${folder}/Chapter 4- Dawn.md`)).toBe(sequence);
    expect(fakeVault.getFileByPath(`${folder}/Chapter 4.md`)).toBeNull();
  });

  it("leaves the heading alone when the author says so, whatever it reads", async () => {
    await service.manuscript.renameSegment(project, `${folder}/Chapter 3.md`, "Opening", {
      heading: false,
    });

    expect(bodyOf(`${folder}/Opening.md`)).toContain("# Chapter 3\n");
  });

  it("replaces a heading the author wrote when they ask for that, which the batch never does", async () => {
    await service.manuscript.writeSegment(
      `${folder}/Chapter 4.md`,
      "# The Long Road\n\nProse.\n",
    );

    await service.manuscript.renameSegment(project, `${folder}/Chapter 4.md`, "Dusk", {
      heading: true,
    });

    expect(bodyOf(`${folder}/Dusk.md`)).toBe("# Dusk\n\nProse.\n");
  });

  it("brings a heading level with a name the note already has, renaming nothing", async () => {
    await service.manuscript.writeSegment(`${folder}/Chapter 5.md`, "# Old Words\n\nProse.\n");
    const before = renameCalls.length;

    expect(
      await service.manuscript.renameSegment(project, `${folder}/Chapter 5.md`, "Chapter 5", {
        heading: true,
      }),
    ).toEqual({ from: `${folder}/Chapter 5.md`, to: `${folder}/Chapter 5.md` });

    expect(renameCalls.length).toBe(before);
    expect(bodyOf(`${folder}/Chapter 5.md`)).toBe("# Chapter 5\n\nProse.\n");
  });

  it("gives a note with no heading none for having been renamed", async () => {
    await service.manuscript.writeSegment(`${folder}/Chapter 5.md`, "Prose alone.\n");

    await service.manuscript.renameSegment(project, `${folder}/Chapter 5.md`, "Coda", {
      heading: true,
    });

    expect(bodyOf(`${folder}/Coda.md`)).toBe("Prose alone.\n");
  });

  it("refuses a name another note has, a name of nothing, and a note that is not there", async () => {
    const before = renameCalls.length;

    await expect(
      service.manuscript.renameSegment(project, `${folder}/Chapter 3.md`, "Chapter 4", {
        heading: true,
      }),
    ).rejects.toThrow(/Chapter 4\.md/u);
    await expect(
      service.manuscript.renameSegment(project, `${folder}/Chapter 3.md`, "   ", {
        heading: true,
      }),
    ).rejects.toThrow(/title is required/u);
    await expect(
      service.manuscript.renameSegment(project, `${folder}/Nowhere.md`, "Somewhere", {
        heading: true,
      }),
    ).rejects.toThrow();

    expect(renameCalls.length).toBe(before);
    expect(bodyOf(`${folder}/Chapter 3.md`)).toContain("# Chapter 3\n");
  });

  it("puts a deleted note in the trash and names the note that stood before it", async () => {
    const gone = await service.manuscript.removeSegment(project, `${folder}/Chapter 4.md`);

    expect(gone).toEqual({
      removed: `${folder}/Chapter 4.md`,
      neighbour: `${folder}/Chapter 3.md`,
      renumbered: { renamed: [], skipped: [] },
    });
    expect(trashCalls).toEqual([`${folder}/Chapter 4.md`]);
    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 5"]);
  });

  it("closes the numbers up behind a deleted note, the name it left counted as free", async () => {
    const gone = await service.manuscript.removeSegment(project, `${folder}/Chapter 3.md`, [
      { path: `${folder}/Chapter 4.md`, title: "Chapter 3" },
      { path: `${folder}/Chapter 5.md`, title: "Chapter 4" },
    ]);

    expect(gone.renumbered.renamed).toEqual([
      { from: `${folder}/Chapter 4.md`, to: `${folder}/Chapter 3.md` },
      { from: `${folder}/Chapter 5.md`, to: `${folder}/Chapter 4.md` },
    ]);
    expect(gone.neighbour).toBe(`${folder}/Draft.md`);
    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4"]);
    expect(bodyOf(`${folder}/Chapter 3.md`)).toContain("# Chapter 3\n");
  });

  it("names the note after the first one when that is the one deleted, by where the numbers left it", async () => {
    const gone = await service.manuscript.removeSegment(project, `${folder}/Draft.md`, [
      { path: `${folder}/Chapter 3.md`, title: "Chapter 2" },
    ]);

    expect(gone.neighbour).toBe(`${folder}/Chapter 2.md`);
    // And a manuscript of one, deleted, has no note beside it.
    await service.manuscript.removeSegment(project, `${folder}/Chapter 4.md`);
    await service.manuscript.removeSegment(project, `${folder}/Chapter 5.md`);
    expect(
      (await service.manuscript.removeSegment(project, `${folder}/Chapter 2.md`)).neighbour,
    ).toBeNull();
    expect(await titles()).toEqual([]);
  });

  it("refuses a renumbering it cannot make before anything is thrown away", async () => {
    await expect(
      service.manuscript.removeSegment(project, `${folder}/Chapter 5.md`, [
        { path: `${folder}/Chapter 4.md`, title: "Chapter 3" },
      ]),
    ).rejects.toThrow(/Chapter 3\.md/u);

    expect(trashCalls).toEqual([]);
    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4", "Chapter 5"]);
  });

  it("moves the project's own link off a note it deletes, onto the note beside it", async () => {
    const draft = `${folder}/Draft.md`;
    expect((await service.loadProject(project.projectFile)).links.draft).toBe(draft);

    const { neighbour } = await service.deleteManuscriptSegment(project.projectFile, draft);

    expect(neighbour).toBe(`${folder}/Chapter 3.md`);
    expect((await service.loadProject(project.projectFile)).links.draft).toBe(
      `${folder}/Chapter 3.md`,
    );
  });

  it("renames through the project, in a project that may be written to", async () => {
    expect(
      await service.renameManuscriptSegment(
        project.projectFile,
        `${folder}/Chapter 5.md`,
        "Finale",
        { heading: true },
      ),
    ).toEqual({ from: `${folder}/Chapter 5.md`, to: `${folder}/Finale.md` });
    expect(bodyOf(`${folder}/Finale.md`)).toContain("# Finale\n");
  });
});

describe("appending manuscript notes in a batch", () => {
  let fakeVault: FakeVault;
  let service: SnowflakeProjectService;
  let project: ProjectSnapshot;
  let writes: Array<{ path: string; userInput: boolean }>;
  const folder = "Snowflake Projects/Novel/50_Manuscript";

  const titles = async (): Promise<string[]> =>
    (await service.manuscript.listSegments(project)).map(({ title }) => title);
  const bodyOf = (path: string): string =>
    parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "").body.trim();
  const sequenceOf = (path: string): unknown =>
    parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "").frontmatter[
      FRONTMATTER_KEYS.manuscriptSequence
    ];

  beforeEach(async () => {
    const environment = createFakeEnvironment();
    fakeVault = environment.fakeVault;
    service = new SnowflakeProjectService(
      environment.vault,
      environment.fileManager,
      environment.metadataCache,
    );
    project = await service.createProject({ title: "Novel", locale: "en" });
    writes = [];
    service.repository.onBodyWrite = (path, _before, _after, userInput) => {
      writes.push({ path, userInput });
    };
  });

  it("appends notes after the last, each holding its own words, credited as asked", async () => {
    const told: string[] = [];
    const paths = await service.manuscript.appendSegments(
      project,
      [
        { title: "Two", body: "# Two\n\nWords of two.\n" },
        { title: "Three", body: "# Three\n\nWords of three.\n" },
      ],
      { userInput: false, onCreated: (path) => told.push(path) },
    );

    expect(paths).toEqual([`${folder}/Two.md`, `${folder}/Three.md`]);
    // Each note is told as it lands, in the order the batch named them.
    expect(told).toEqual(paths);
    expect(await titles()).toEqual(["Draft", "Two", "Three"]);
    expect(bodyOf(`${folder}/Two.md`)).toBe("# Two\n\nWords of two.");
    expect(bodyOf(`${folder}/Three.md`)).toBe("# Three\n\nWords of three.");
    // The order settled once: the draft took its position, and each note the one after the last.
    const sequences = ["Draft", "Two", "Three"].map((title) => sequenceOf(`${folder}/${title}.md`));
    expect(sequences.every((sequence) => typeof sequence === "number")).toBe(true);
    expect(sequences[0]).toBeLessThan(sequences[1] as number);
    expect(sequences[1]).toBeLessThan(sequences[2] as number);
    expect(writes.map((write) => write.path)).toEqual([`${folder}/Two.md`, `${folder}/Three.md`]);
    expect(writes.every((write) => !write.userInput)).toBe(true);
  });

  it("numbers a title the folder already holds, and answers nothing for an empty batch", async () => {
    expect(await service.manuscript.appendSegments(project, [], { userInput: true })).toEqual([]);
    expect(writes).toEqual([]);
    const [path] = await service.manuscript.appendSegments(
      project,
      [{ title: "Draft", body: "# Draft\n\nAgain.\n" }],
      { userInput: true },
    );
    expect(path).toBe(`${folder}/Draft (2).md`);
    expect(await titles()).toEqual(["Draft", "Draft (2)"]);
    expect(writes).toEqual([{ path: `${folder}/Draft (2).md`, userInput: true }]);
  });

  it("copies notes from anywhere in the vault to the end, without their frontmatter, and leaves the originals", async () => {
    const two = "---\ntags: [idea]\n---\n# Two\n\nWords of two.\n";
    const three = "Words of three, with no heading.\n";
    await fakeVault.seedFile("Inbox/Two.md", two);
    await fakeVault.seedFile("Inbox/Deep/Three.md", three);
    const told: string[] = [];

    const paths = await service.manuscript.importNotes(
      project,
      ["Inbox/Two.md", "Inbox/Deep/Three.md"],
      (path) => told.push(path),
    );

    expect(paths).toEqual([`${folder}/Two.md`, `${folder}/Three.md`]);
    expect(told).toEqual(paths);
    expect(await titles()).toEqual(["Draft", "Two", "Three"]);
    expect(bodyOf(`${folder}/Two.md`)).toBe("# Two\n\nWords of two.");
    expect(bodyOf(`${folder}/Three.md`)).toBe("Words of three, with no heading.");
    // The copy's frontmatter is the manuscript's own: a position, and no tag of the source's.
    const copied = parseMarkdownFrontmatter(fakeVault.contents.get(`${folder}/Two.md`) ?? "").frontmatter;
    expect(typeof copied[FRONTMATTER_KEYS.manuscriptSequence]).toBe("number");
    expect(copied).not.toHaveProperty("tags");
    // The words count as nobody's writing, and the sources stand as they were.
    expect(writes.map((write) => write.path)).toEqual(paths);
    expect(writes.every((write) => !write.userInput)).toBe(true);
    expect(fakeVault.contents.get("Inbox/Two.md")).toBe(two);
    expect(fakeVault.contents.get("Inbox/Deep/Three.md")).toBe(three);
  });

  it("passes over a source that has gone, keeps a fence the parser refuses as words, numbers a taken title, and names a note after its file in any extension case", async () => {
    const broken = "---\nkey: [unclosed\n---\nStill words.\n";
    await fakeVault.seedFile("Inbox/Broken.md", broken);
    await fakeVault.seedFile("Inbox/Draft.md", "# Draft\n\nAgain.\n");
    await fakeVault.seedFile("Inbox/Loud.MD", "Loud words.\n");

    const paths = await service.manuscript.importNotes(project, [
      "Inbox/Gone.md",
      "Inbox/Broken.md",
      "Inbox/Draft.md",
      "Inbox/Loud.MD",
    ]);

    expect(paths).toEqual([`${folder}/Broken.md`, `${folder}/Draft (2).md`, `${folder}/Loud.md`]);
    expect(bodyOf(`${folder}/Broken.md`)).toBe(broken.trim());
    expect(await titles()).toEqual(["Draft", "Broken", "Draft (2)", "Loud"]);
  });

  it("brings a plain-text file whole as a note named after it, dashes and all", async () => {
    const dashed = "---\nnot: frontmatter\n---\nPlain words.\n";
    await fakeVault.seedFile("Inbox/Notes.txt", dashed);
    await fakeVault.seedFile("Inbox/Shout.TXT", "Shouted words.\n");

    const paths = await service.manuscript.importNotes(project, ["Inbox/Notes.txt", "Inbox/Shout.TXT"]);

    expect(paths).toEqual([`${folder}/Notes.md`, `${folder}/Shout.md`]);
    expect(bodyOf(`${folder}/Notes.md`)).toBe(dashed.trim());
    expect(await titles()).toEqual(["Draft", "Notes", "Shout"]);
    expect(fakeVault.contents.get("Inbox/Notes.txt")).toBe(dashed);
  });

  it("plans a note's path before it is made", () => {
    expect(service.manuscript.plannedSegmentPath(project, "  Four  ")).toBe(`${folder}/Four.md`);
    expect(service.manuscript.plannedSegmentPath(project, "A: B?")).toBe(`${folder}/A- B-.md`);
  });
});

describe("setting a note down beside its neighbour", () => {
  let fakeVault: FakeVault;
  let service: SnowflakeProjectService;
  let project: ProjectSnapshot;
  let placed: Array<{ path: string; place: unknown }>;
  const folder = "Snowflake Projects/Novel/50_Manuscript";
  const draft = `${folder}/Draft.md`;
  const one = `${folder}/Vol 1/One.md`;
  const two = `${folder}/Vol 1/Two.md`;
  const four = `${folder}/Four.md`;

  const paths = async (): Promise<string[]> =>
    (await service.manuscript.listSegments(project)).map(({ path }) => path);
  const bodyOf = (path: string): string =>
    parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "").body.trim();
  const sequenceOf = (path: string): unknown =>
    parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "").frontmatter[
      FRONTMATTER_KEYS.manuscriptSequence
    ];
  /** A chapter filed by hand into a folder of the manuscript, at a place of its own. */
  const file = (path: string, sequence: number, body: string): Promise<unknown> =>
    service.repository.createPlainFile(
      path,
      [
        "---",
        JSON.stringify({
          "snowflake-schema": 1,
          "snowflake-document": "draft",
          "snowflake-project-id": project.id,
          "snowflake-manuscript-sequence": sequence,
        }),
        "---",
        body,
      ].join("\n"),
    );

  beforeEach(async () => {
    const environment = createFakeEnvironment();
    fakeVault = environment.fakeVault;
    service = new SnowflakeProjectService(
      environment.vault,
      environment.fileManager,
      environment.metadataCache,
    );
    project = await service.createProject({ title: "Novel", locale: "en" });
    // A draft at the top, a volume of two chapters, and a chapter after it at the top.
    await service.repository.updateFrontmatter(draft, {
      [FRONTMATTER_KEYS.manuscriptSequence]: 1024,
    });
    await file(one, 2048, "# One\n\nFirst half.\n\nSecond half.\n");
    await file(two, 3072, "# Two\n");
    await file(four, 4096, "# Four\n");
    placed = [];
    service.manuscript.onSegmentPlaced = (path, place) => {
      placed.push({ path, place });
    };
  });

  it("makes a note placed after another in that note's folder, between it and the next", async () => {
    const created = await service.manuscript.insertSegmentAfter(project, one, "New");

    expect(created).toBe(`${folder}/Vol 1/New.md`);
    expect(sequenceOf(created)).toBe(2560);
    expect(await paths()).toEqual([draft, one, created, two, four]);
    expect(placed).toEqual([{ path: created, place: { beside: one, side: "after" } }]);
    // No other note moved, in the folder or in the manuscript.
    expect([draft, one, two, four].map(sequenceOf)).toEqual([1024, 2048, 3072, 4096]);
  });

  it("keeps a note at the top of the manuscript folder when its neighbour is there", async () => {
    const created = await service.manuscript.insertSegmentAfter(project, draft, "Top");
    expect(created).toBe(`${folder}/Top.md`);
    expect(await paths()).toEqual([draft, created, one, two, four]);
    expect(placed).toEqual([{ path: created, place: { beside: draft, side: "after" } }]);
  });

  it("joins the volume after its last chapter, and takes a name of its own where the folder has one like it", async () => {
    const last = await service.manuscript.insertSegmentAfter(project, two, "Coda");
    expect(last).toBe(`${folder}/Vol 1/Coda.md`);
    expect(await paths()).toEqual([draft, one, two, last, four]);
    // A name is only taken within its own folder.
    expect(await service.manuscript.insertSegmentAfter(project, one, "Two")).toBe(`${folder}/Vol 1/Two (2).md`);
    expect(await service.manuscript.insertSegmentAfter(project, one, "Four")).toBe(`${folder}/Vol 1/Four.md`);
  });

  it("makes a note placed before another in that note's folder, between it and the one ahead", async () => {
    const created = await service.manuscript.insertSegmentBefore(project, one, "Opening");

    expect(created).toBe(`${folder}/Vol 1/Opening.md`);
    expect(sequenceOf(created)).toBe(1536);
    expect(await paths()).toEqual([draft, created, one, two, four]);
    expect(placed).toEqual([{ path: created, place: { beside: one, side: "before" } }]);
  });

  it("places a note before the first one, and refuses a neighbour that is not there", async () => {
    const created = await service.manuscript.insertSegmentBefore(project, draft, "Prologue");
    expect(created).toBe(`${folder}/Prologue.md`);
    expect(sequenceOf(created)).toBe(0);
    expect(await paths()).toEqual([created, draft, one, two, four]);
    expect(placed).toEqual([{ path: created, place: { beside: draft, side: "before" } }]);

    await expect(
      service.manuscript.insertSegmentBefore(project, `${folder}/Missing.md`, "Lost"),
    ).rejects.toThrow(/Missing\.md/u);
    expect(fakeVault.getFileByPath(`${folder}/Lost.md`)).toBeNull();
    expect(placed).toHaveLength(1);
  });

  it("makes room before a note when no whole number is left ahead of it", async () => {
    await service.repository.updateFrontmatter(draft, { [FRONTMATTER_KEYS.manuscriptSequence]: 2047 });
    const created = await service.manuscript.insertSegmentBefore(project, one, "Wedged");
    expect(await paths()).toEqual([draft, created, one, two, four]);
    expect([draft, created, one, two, four].map(sequenceOf)).toEqual([1024, 1536, 2048, 3072, 4096]);
  });

  it("keeps the two ends at the top of the manuscript folder, the start told and the end not", async () => {
    const first = await service.manuscript.prependSegment(project, "Prologue");
    const last = await service.manuscript.appendSegment(project, "Epilogue");
    expect(first).toBe(`${folder}/Prologue.md`);
    expect(last).toBe(`${folder}/Epilogue.md`);
    expect(await paths()).toEqual([first, draft, one, two, four, last]);
    // A note at the end falls last in its folder by itself; nothing is told for it.
    expect(placed).toEqual([{ path: first, place: { first: true } }]);
  });

  it("puts a split's second half beside the note it was cut from", async () => {
    const body = bodyOf(one);
    const created = await service.manuscript.splitSegment(project, one, body.indexOf("Second half."), "One b");

    expect(created).toBe(`${folder}/Vol 1/One b.md`);
    expect(await paths()).toEqual([draft, one, created, two, four]);
    expect(bodyOf(one)).toBe("# One\n\nFirst half.");
    expect(bodyOf(created)).toBe("Second half.");
    expect(placed).toEqual([{ path: created, place: { beside: one, side: "after" } }]);

    // The split that renumbers lands the same way.
    const again = await service.manuscript.splitSegmentAt(project, two, 0, "Two b");
    expect(again.path).toBe(`${folder}/Vol 1/Two b.md`);
    expect(placed[1]).toEqual({ path: again.path, place: { beside: two, side: "after" } });
  });

  it("places a note where it is asked for by name, on either side, and holds its name against the renames", async () => {
    const before = await service.manuscript.createSegmentAt(project, { before: two }, "Between");
    expect(before.path).toBe(`${folder}/Vol 1/Between.md`);
    expect(await paths()).toEqual([draft, one, before.path, two, four]);
    const after = await service.manuscript.createSegmentAt(project, { after: two }, "After");
    expect(after.path).toBe(`${folder}/Vol 1/After.md`);

    // The name the new note takes is one in its neighbour's folder, and no rename may take it.
    await expect(
      service.manuscript.createSegmentAt(project, { after: one }, "Taken", [{ path: two, title: "Taken" }]),
    ).rejects.toThrow(/Taken\.md/u);
    expect(fakeVault.getFileByPath(two)).not.toBeNull();
    // The same name at the top of the manuscript folder is another name, and free to it.
    const top = await service.manuscript.createSegmentAt(project, { atEnd: true }, "Taken", [
      { path: two, title: "Taken" },
    ]);
    expect(top.path).toBe(`${folder}/Taken.md`);
    expect(top.renumbered.renamed).toEqual([{ from: two, to: `${folder}/Vol 1/Taken.md` }]);
  });

  it("plans a note's path beside its neighbour, and at the top for a neighbour outside the manuscript", () => {
    expect(service.manuscript.plannedSegmentPath(project, "New", one)).toBe(`${folder}/Vol 1/New.md`);
    expect(service.manuscript.plannedSegmentPath(project, "New", `${folder}/Vol 1/Part 2/Deep.md`)).toBe(
      `${folder}/Vol 1/Part 2/New.md`,
    );
    expect(service.manuscript.plannedSegmentPath(project, "New", draft)).toBe(`${folder}/New.md`);
    expect(service.manuscript.plannedSegmentPath(project, "New", null)).toBe(`${folder}/New.md`);
    expect(
      service.manuscript.plannedSegmentPath(project, "New", "Snowflake Projects/Novel/80_Material/Idea.md"),
    ).toBe(`${folder}/New.md`);
    // A folder that only begins like the manuscript's is no part of it.
    expect(
      service.manuscript.plannedSegmentPath(project, "New", "Snowflake Projects/Novel/50_Manuscript Old/Ch.md"),
    ).toBe(`${folder}/New.md`);
  });

  describe("a run of notes", () => {
    const run = [
      { title: "A", body: "Words of A.\n" },
      { title: "B", body: "Words of B.\n" },
      { title: "C", body: "Words of C.\n" },
    ];
    let writes: Array<{ path: string; userInput: boolean }>;
    /** A run of new notes set down where asked, with nothing renamed: where each one stands. */
    const setDown = async (
      drafts: readonly { title: string; body: string }[],
      placement: Parameters<SnowflakeProjectService["manuscript"]["setRunDownAt"]>[2],
      options: { userInput: boolean; onLanded?: (path: string) => void },
    ): Promise<string[]> => {
      const outcome = await service.manuscript.setRunDownAt(
        project,
        drafts.map((draft) => ({ draft })),
        placement,
        () => [],
        options,
      );
      // A run of new notes is all made, and nothing in it came as itself.
      expect(outcome.made).toEqual(outcome.paths);
      expect(outcome.moved).toEqual([]);
      expect(outcome.joined).toEqual([]);
      return outcome.paths;
    };

    beforeEach(() => {
      writes = [];
      service.repository.onBodyWrite = (path, _before, _after, userInput) => {
        writes.push({ path, userInput });
      };
    });

    it("goes in after a note, in that note's folder, each note told as it lands and no other moved", async () => {
      const told: string[] = [];
      const made = await setDown(run, { after: one }, {
        userInput: false,
        onLanded: (path) => told.push(path),
      });

      expect(made).toEqual([`${folder}/Vol 1/A.md`, `${folder}/Vol 1/B.md`, `${folder}/Vol 1/C.md`]);
      expect(told).toEqual(made);
      expect(await paths()).toEqual([draft, one, ...made, two, four]);
      expect(made.map(sequenceOf)).toEqual([2304, 2560, 2816]);
      expect([draft, one, two, four].map(sequenceOf)).toEqual([1024, 2048, 3072, 4096]);
      expect(made.map(bodyOf)).toEqual(["Words of A.", "Words of B.", "Words of C."]);
      // The first stands after the note named, and each next one after the one before it.
      expect(placed).toEqual([
        { path: made[0], place: { beside: one, side: "after" } },
        { path: made[1], place: { beside: made[0], side: "after" } },
        { path: made[2], place: { beside: made[1], side: "after" } },
      ]);
      expect(writes).toEqual(made.map((path) => ({ path, userInput: false })));
    });

    it("goes in before a note, in that note's folder", async () => {
      const made = await setDown(run.slice(0, 2), { before: one }, {
        userInput: true,
      });
      expect(made).toEqual([`${folder}/Vol 1/A.md`, `${folder}/Vol 1/B.md`]);
      expect(await paths()).toEqual([draft, ...made, one, two, four]);
      expect(placed).toEqual([
        { path: made[0], place: { beside: one, side: "before" } },
        { path: made[1], place: { beside: made[0], side: "after" } },
      ]);
      expect(writes.every((write) => write.userInput)).toBe(true);
    });

    it("goes in at the start and at the end, at the top of the manuscript folder", async () => {
      const start = await setDown(run.slice(0, 2), { atStart: true }, {
        userInput: false,
      });
      expect(start).toEqual([`${folder}/A.md`, `${folder}/B.md`]);
      expect(start.map(sequenceOf)).toEqual([-1024, 0]);
      expect(placed).toEqual([
        { path: start[0], place: { first: true } },
        { path: start[1], place: { beside: start[0], side: "after" } },
      ]);

      placed.length = 0;
      const end = await setDown(run.slice(2), { atEnd: true }, {
        userInput: false,
      });
      expect(end).toEqual([`${folder}/C.md`]);
      expect(end.map(sequenceOf)).toEqual([5120]);
      expect(await paths()).toEqual([...start, draft, one, two, four, ...end]);
      expect(placed).toEqual([]);
    });

    it("answers nothing for an empty run, and refuses a neighbour that is not there before making anything", async () => {
      expect(await setDown([], { after: one }, { userInput: false })).toEqual([]);
      await expect(
        setDown(run, { after: `${folder}/Missing.md` }, { userInput: false }),
      ).rejects.toThrow(/Missing\.md/u);
      expect(await paths()).toEqual([draft, one, two, four]);
      expect([draft, one, two, four].map(sequenceOf)).toEqual([1024, 2048, 3072, 4096]);
      expect(placed).toEqual([]);
      expect(writes).toEqual([]);
    });

    it("spreads the manuscript out first where the place has no room for the run", async () => {
      await service.repository.updateFrontmatter(two, { [FRONTMATTER_KEYS.manuscriptSequence]: 2050 });
      const made = await setDown(run, { after: one }, { userInput: false });
      expect(await paths()).toEqual([draft, one, ...made, two, four]);
      const sequences = [draft, one, ...made, two, four].map(sequenceOf) as number[];
      expect(sequences).toEqual([1024, 2048, 2304, 2560, 2816, 3072, 4096]);
    });

    it("steps the notes after it along where even a regular gap cannot hold the run", async () => {
      const long = Array.from({ length: 1024 }, (_unused, index) => ({
        title: `Run ${index + 1}`,
        body: `Words ${index + 1}.\n`,
      }));
      const made = await setDown(long, { after: one }, { userInput: false });

      expect(made).toHaveLength(1024);
      const order = await paths();
      expect(order.slice(0, 2)).toEqual([draft, one]);
      expect(order.slice(2, 1026)).toEqual(made);
      expect(order.slice(1026)).toEqual([two, four]);
      // The notes ahead stay; the two after step along by the run's length, still in order.
      expect([draft, one].map(sequenceOf)).toEqual([1024, 2048]);
      expect([two, four].map(sequenceOf)).toEqual([3072 + 1024 * 1024, 4096 + 1024 * 1024]);
      const sequences = made.map(sequenceOf) as number[];
      expect(new Set(sequences).size).toBe(1024);
      expect(Math.min(...sequences)).toBeGreaterThan(2048);
      expect(Math.max(...sequences)).toBeLessThan(3072 + 1024 * 1024);
    });
  });
});

describe("setting a run down among the notes it renumbers", () => {
  let fakeVault: FakeVault;
  let service: SnowflakeProjectService;
  let project: ProjectSnapshot;
  const folder = "Snowflake Projects/Novel/50_Manuscript";
  const chapter = (n: number): string => `${folder}/Chapter ${n}.md`;

  const titles = async (): Promise<string[]> =>
    (await service.manuscript.listSegments(project)).map(({ title }) => title);
  const bodyOf = (path: string): string =>
    parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "").body.trim();
  /** What the notes after a run of `count` are renamed to: each moved up by the run's length. */
  const movedUpBy =
    (from: readonly number[]) =>
    (count: number): { path: string; title: string }[] =>
      from.map((n) => ({ path: chapter(n), title: `Chapter ${n + count}` }));
  /** A run of new notes set down among the notes its renumbering renames. */
  const setDownAt = (
    drafts: readonly { title: string; body: string }[],
    placement: Parameters<SnowflakeProjectService["manuscript"]["setRunDownAt"]>[2],
    renames: (made: number) => readonly { path: string; title: string }[],
    options: { userInput: boolean; onLanded?: (path: string) => void },
  ): ReturnType<SnowflakeProjectService["manuscript"]["setRunDownAt"]> =>
    service.manuscript.setRunDownAt(
      project,
      drafts.map((draft) => ({ draft })),
      placement,
      renames,
      options,
    );

  beforeEach(async () => {
    const environment = createFakeEnvironment();
    fakeVault = environment.fakeVault;
    service = new SnowflakeProjectService(
      environment.vault,
      environment.fileManager,
      environment.metadataCache,
    );
    project = await service.createProject({ title: "Novel", locale: "en" });
    for (const title of ["Chapter 3", "Chapter 4", "Chapter 5"]) {
      await service.manuscript.appendSegment(project, title);
    }
  });

  it("moves the notes after it up by its length, the run taking the names just vacated", async () => {
    const told: string[] = [];
    const { paths, renumbered } = await setDownAt(
      [
        { title: "Chapter 4", body: "New four.\n" },
        { title: "Chapter 5", body: "New five.\n" },
      ],
      { after: chapter(3) },
      movedUpBy([4, 5]),
      { userInput: false, onLanded: (path) => told.push(path) },
    );

    expect(paths).toEqual([chapter(4), chapter(5)]);
    expect(told).toEqual(paths);
    expect(renumbered.skipped).toEqual([]);
    expect(renumbered.renamed.map(({ from, to }) => `${from} > ${to}`).sort()).toEqual([
      `${chapter(4)} > ${chapter(6)}`,
      `${chapter(5)} > ${chapter(7)}`,
    ]);
    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4", "Chapter 5", "Chapter 6", "Chapter 7"]);
    expect(bodyOf(chapter(4))).toBe("New four.");
    expect(bodyOf(chapter(5))).toBe("New five.");
    // The notes that moved kept their words, their headings brought level with their names.
    expect(bodyOf(chapter(6))).toContain("# Chapter 6");
    expect(bodyOf(chapter(7))).toContain("# Chapter 7");
  });

  it("sets a note down before a note that the same renumbering renames, finding it under the name it took", async () => {
    const placed: Array<{ path: string; place: unknown }> = [];
    service.manuscript.onSegmentPlaced = (path, place) => {
      placed.push({ path, place });
    };
    // Ahead of chapter four the new note is the fourth, and four and five move up: the note named is the first to go.
    const { path, renumbered } = await service.manuscript.createSegmentAt(
      project,
      { before: chapter(4) },
      "Chapter 4",
      movedUpBy([4, 5])(1),
    );

    expect(path).toBe(chapter(4));
    expect(renumbered.renamed.map(({ from, to }) => `${from} > ${to}`).sort()).toEqual([
      `${chapter(4)} > ${chapter(5)}`,
      `${chapter(5)} > ${chapter(6)}`,
    ]);
    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4", "Chapter 5", "Chapter 6"]);
    // The new note holds its own words, and the one it stands before kept its own under its new name.
    expect(bodyOf(chapter(4))).not.toContain("# Chapter 5");
    expect(bodyOf(chapter(5))).toContain("# Chapter 5");
    // Whoever keeps an order of the folder hears of the neighbour by the name it has now.
    expect(placed).toEqual([{ path: chapter(4), place: { beside: chapter(5), side: "before" } }]);
  });

  it("sets a run down before a note that its renumbering renames", async () => {
    const { paths } = await setDownAt(
      [
        { title: "Chapter 4", body: "New four.\n" },
        { title: "Chapter 5", body: "New five.\n" },
      ],
      { before: chapter(4) },
      movedUpBy([4, 5]),
      { userInput: false },
    );
    expect(paths).toEqual([chapter(4), chapter(5)]);
    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4", "Chapter 5", "Chapter 6", "Chapter 7"]);
    expect(bodyOf(chapter(4))).toBe("New four.");
    expect(bodyOf(chapter(5))).toBe("New five.");
    expect(bodyOf(chapter(6))).toContain("# Chapter 6");
  });

  it("puts every name back when the note named to stand before has gone", async () => {
    await expect(
      service.manuscript.createSegmentAt(project, { before: `${folder}/Nowhere.md` }, "Chapter 4", movedUpBy([4, 5])(1)),
    ).rejects.toThrow(/Nowhere\.md/u);
    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4", "Chapter 5"]);
  });

  it("renames nothing when asked for nothing, and makes the run all the same", async () => {
    const { paths, renumbered } = await setDownAt(
      [{ title: "Interlude", body: "Between.\n" }],
      { after: chapter(3) },
      () => [],
      { userInput: false },
    );
    expect(paths).toEqual([`${folder}/Interlude.md`]);
    expect(renumbered).toEqual({ renamed: [], skipped: [] });
    expect(await titles()).toEqual(["Draft", "Chapter 3", "Interlude", "Chapter 4", "Chapter 5"]);
  });

  it("refuses the whole run when a rename would take a name the run is about to take, nothing renamed and nothing made", async () => {
    await expect(
      setDownAt(
        [{ title: "Chapter 6", body: "Six.\n" }],
        { after: chapter(3) },
        () => [{ path: chapter(4), title: "Chapter 6" }],
        { userInput: false },
      ),
    ).rejects.toThrow(/Chapter 6\.md/u);
    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4", "Chapter 5"]);
    expect(fakeVault.getFileByPath(chapter(6))).toBeNull();
  });

  it("puts every rename back when nothing of the run could be made", async () => {
    await expect(
      setDownAt(
        [
          { title: "Chapter 4", body: "New four.\n" },
          { title: "Chapter 5", body: "New five.\n" },
        ],
        { after: `${folder}/Missing.md` },
        movedUpBy([4, 5]),
        { userInput: false },
      ),
    ).rejects.toThrow(/Missing\.md/u);

    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4", "Chapter 5"]);
    expect(bodyOf(chapter(4))).toContain("# Chapter 4");
    expect(bodyOf(chapter(5))).toContain("# Chapter 5");
    expect(fakeVault.getFileByPath(chapter(6))).toBeNull();
    expect(fakeVault.getFileByPath(chapter(7))).toBeNull();
  });

  it("keeps what landed when the run stops partway, the notes after it left where a run of that length leaves them", async () => {
    const create = service.repository.createManagedFile.bind(service.repository);
    let made = 0;
    vi.spyOn(service.repository, "createManagedFile").mockImplementation((input) => {
      made += 1;
      // The first note of the run lands; the disk refuses the second.
      return made === 2 ? Promise.reject(new Error("disk full")) : create(input);
    });
    const told: string[] = [];

    await expect(
      setDownAt(
        [
          { title: "Chapter 4", body: "New four.\n" },
          { title: "Chapter 5", body: "New five.\n" },
          { title: "Chapter 6", body: "New six.\n" },
        ],
        { after: chapter(3) },
        movedUpBy([4, 5]),
        { userInput: false, onLanded: (path) => told.push(path) },
      ),
    ).rejects.toThrow("disk full");

    // One note landed, so the old four and five stand one further on, not three.
    expect(told).toEqual([chapter(4)]);
    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4", "Chapter 5", "Chapter 6"]);
    expect(bodyOf(chapter(4))).toBe("New four.");
    expect(bodyOf(chapter(5))).toContain("# Chapter 5");
    expect(bodyOf(chapter(6))).toContain("# Chapter 6");
    expect(fakeVault.getFileByPath(chapter(7))).toBeNull();
    expect(fakeVault.getFileByPath(chapter(8))).toBeNull();
  });
});

describe("setting down a run that holds notes lying in the manuscript folder", () => {
  let fakeVault: FakeVault;
  let service: SnowflakeProjectService;
  let project: ProjectSnapshot;
  let placed: Array<{ path: string; place: unknown; standing: boolean }>;
  let adopted: string[];
  const folder = "Snowflake Projects/Novel/50_Manuscript";
  const draft = `${folder}/Draft.md`;
  const one = `${folder}/Vol 1/One.md`;
  const two = `${folder}/Vol 1/Two.md`;
  const four = `${folder}/Four.md`;
  const stray = `${folder}/Vol 1/Stray.md`;

  const paths = async (): Promise<string[]> =>
    (await service.manuscript.listSegments(project)).map(({ path }) => path);
  const bodyOf = (path: string): string =>
    parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "").body.trim();
  const stampOf = (path: string): Record<string, unknown> =>
    parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "").frontmatter;
  const sequenceOf = (path: string): unknown => stampOf(path)[FRONTMATTER_KEYS.manuscriptSequence];
  /** A chapter of the manuscript filed by hand, under the schema given. */
  const file = (path: string, sequence: number, body: string, schema = 1): Promise<unknown> =>
    service.repository.createPlainFile(
      path,
      [
        "---",
        JSON.stringify({
          "snowflake-schema": schema,
          "snowflake-document": "draft",
          "snowflake-project-id": project.id,
          "snowflake-manuscript-sequence": sequence,
        }),
        "---",
        body,
      ].join("\n"),
    );
  const setDown = (
    items: Parameters<SnowflakeProjectService["manuscript"]["setRunDownAt"]>[1],
    placement: Parameters<SnowflakeProjectService["manuscript"]["setRunDownAt"]>[2],
    renames: (made: number) => readonly { path: string; title: string }[] = () => [],
    onLanded?: (path: string) => void,
  ): ReturnType<SnowflakeProjectService["manuscript"]["setRunDownAt"]> =>
    service.manuscript.setRunDownAt(project, items, placement, renames, {
      userInput: false,
      ...(onLanded === undefined ? {} : { onLanded }),
    });

  beforeEach(async () => {
    const environment = createFakeEnvironment();
    fakeVault = environment.fakeVault;
    service = new SnowflakeProjectService(
      environment.vault,
      environment.fileManager,
      environment.metadataCache,
    );
    project = await service.createProject({ title: "Novel", locale: "en" });
    // A draft at the top, a volume of two chapters, and a chapter after it at the top.
    await service.repository.updateFrontmatter(draft, {
      [FRONTMATTER_KEYS.manuscriptSequence]: 1024,
    });
    await file(one, 2048, "# One\n\nWords of one.\n");
    await file(two, 3072, "# Two\n\nWords of two.\n");
    await file(four, 4096, "# Four\n\nWords of four.\n");
    placed = [];
    service.manuscript.onSegmentPlaced = (path, place, standing) => {
      placed.push({ path, place, standing });
    };
    adopted = [];
    service.repository.onManagedFileAdopted = (path) => {
      adopted.push(path);
    };
  });

  describe("a note of the manuscript's own", () => {
    it("is moved to the place as itself, its file following its neighbour's folder, and no note is made", async () => {
      const told: string[] = [];
      const made = vi.spyOn(service.repository, "createManagedFile");
      const moved = `${folder}/Vol 1/Four.md`;
      const outcome = await setDown([{ move: four }], { after: one }, () => [], (path) => told.push(path));

      expect(outcome).toEqual({
        paths: [moved],
        made: [],
        moved: [{ from: four, to: moved }],
        joined: [],
        renumbered: { renamed: [], skipped: [] },
      });
      expect(told).toEqual([moved]);
      expect(made).not.toHaveBeenCalled();
      // The same note, at its new place: nothing doubled, and nothing left where it was.
      expect(await paths()).toEqual([draft, one, moved, two]);
      expect(fakeVault.getFileByPath(four)).toBeNull();
      expect(bodyOf(moved)).toBe("# Four\n\nWords of four.");
      expect(sequenceOf(moved)).toBe(2560);
      expect([draft, one, two].map(sequenceOf)).toEqual([1024, 2048, 3072]);
      // Whoever keeps an order of the folder hears it stood in the manuscript already.
      expect(placed).toEqual([{ path: moved, place: { beside: one, side: "after" }, standing: true }]);
    });

    it("leaves its heading as the author wrote it when only its folder changes", async () => {
      // A name the vault numbered apart from another: the heading says what the author wrote.
      const numbered = `${folder}/Four (2).md`;
      await file(numbered, 5120, "# Four\n\nSecond words of four.\n");
      const writes: string[] = [];
      service.repository.onBodyWrite = (path) => {
        writes.push(path);
      };
      const moved = `${folder}/Vol 1/Four (2).md`;
      const outcome = await setDown([{ move: numbered }], { after: one });
      expect(outcome.moved).toEqual([{ from: numbered, to: moved }]);
      expect(await paths()).toEqual([draft, one, moved, two, four]);
      // The note went to another folder under the name it had: none of its words are touched.
      expect(bodyOf(moved)).toBe("# Four\n\nSecond words of four.");
      expect(writes).toEqual([]);
    });

    it("keeps its folder at either end, and is told of there as a note that stood", async () => {
      await setDown([{ move: one }], { atEnd: true });
      expect(await paths()).toEqual([draft, two, four, one]);
      expect(sequenceOf(one)).toBe(5120);
      await setDown([{ move: two }], { atStart: true });
      expect(await paths()).toEqual([two, draft, four, one]);
      expect(sequenceOf(two)).toBe(0);
      expect(placed).toEqual([
        { path: one, place: { last: true }, standing: true },
        { path: two, place: { first: true }, standing: true },
      ]);
    });

    it("keeps its folder where the neighbour's holds its name, and takes the place all the same", async () => {
      // A note of the author's own, unlisted, holds the name in the volume's folder.
      await service.repository.createPlainFile(`${folder}/Vol 1/Four.md`, "Not a chapter.\n");
      const outcome = await setDown([{ move: four }], { after: one });
      expect(outcome.moved).toEqual([{ from: four, to: four }]);
      expect(await paths()).toEqual([draft, one, four, two]);
      expect(fakeVault.contents.get(`${folder}/Vol 1/Four.md`)).toBe("Not a chapter.\n");
    });

    it("stays where it is when set down where it stood, and lands before a note as well as after one", async () => {
      await setDown([{ move: two }], { after: one });
      expect(await paths()).toEqual([draft, one, two, four]);
      await setDown([{ move: four }], { before: one });
      expect(await paths()).toEqual([draft, `${folder}/Vol 1/Four.md`, one, two]);
      expect(placed[1]).toEqual({
        path: `${folder}/Vol 1/Four.md`,
        place: { beside: one, side: "before" },
        standing: true,
      });
    });

    it("keeps the file name it has, as the author spelt it, where it is asked for no other", async () => {
      // Names a file may have and the plugin would never spell: two spaces, a full-width space, brackets.
      const spaced = `${folder}/Chapter  One.md`;
      const wide = `${folder}/第一章\u3000风起.md`;
      const marked = `${folder}/Ch [1].md`;
      await file(spaced, 5120, "# Chapter  One\n\nSpaced words.\n");
      await file(wide, 6144, "# 第一章\u3000风起\n\nWide words.\n");
      await file(marked, 7168, "# Ch [1]\n\nMarked words.\n");
      const renamed = vi.spyOn(service.repository, "renameFile");

      // Set down in the folder it has, only its place changes: no file is renamed.
      const stayed = await setDown([{ move: wide }], { atStart: true });
      expect(stayed.moved).toEqual([{ from: wide, to: wide }]);
      expect(renamed).not.toHaveBeenCalled();
      expect((await paths())[0]).toBe(wide);

      // Beside a note of another folder it goes there under the very name it has.
      const followed = await setDown([{ move: spaced }, { move: marked }], { after: one });
      expect(followed.moved).toEqual([
        { from: spaced, to: `${folder}/Vol 1/Chapter  One.md` },
        { from: marked, to: `${folder}/Vol 1/Ch [1].md` },
      ]);
      expect(bodyOf(`${folder}/Vol 1/Chapter  One.md`)).toBe("# Chapter  One\n\nSpaced words.");
      expect(bodyOf(`${folder}/Vol 1/Ch [1].md`)).toBe("# Ch [1]\n\nMarked words.");
    });

    it("takes its heading along with a new number, however the file's name is spelt", async () => {
      // A full-width space between the number and the title, in the name and in the heading alike.
      const wide = `${folder}/第一章\u3000风起.md`;
      const spaced = `${folder}/Chapter  1 Rain.md`;
      await file(wide, 6144, "# 第一章\u3000风起\n\nWide words.\n");
      await file(spaced, 7168, "# Chapter  1 Rain\n\nSpaced words.\n");
      // The forms read such a heading as the note's name too.
      expect(await service.manuscript.segmentNaming(wide)).toEqual({
        name: "第一章\u3000风起",
        heading: "第一章 风起",
        matches: true,
      });
      expect((await service.manuscript.splitNaming(wide, 12)).on).toBe(true);

      // One follows a run as a note outside it, the other is moved with it.
      await setDown([{ draft: { title: "Opening", body: "Words.\n" } }, { move: spaced }], { atStart: true }, () => [
        { path: wide, title: "第二章\u3000风起" },
        { path: spaced, title: "Chapter  2 Rain" },
      ]);

      expect(bodyOf(`${folder}/第二章 风起.md`)).toBe("# 第二章 风起\n\nWide words.");
      expect(bodyOf(`${folder}/Chapter 2 Rain.md`)).toBe("# Chapter 2 Rain\n\nSpaced words.");
    });

    it("is not refused over a name it never asked for, where another note has the name the plugin would have spelt", async () => {
      const spaced = `${folder}/Chapter  One.md`;
      const plain = `${folder}/Chapter One.md`;
      await file(spaced, 5120, "Spaced words.\n");
      await file(plain, 6144, "Plain words.\n");
      const outcome = await setDown([{ move: spaced }], { atStart: true });
      expect(outcome.moved).toEqual([{ from: spaced, to: spaced }]);
      expect(await paths()).toEqual([spaced, draft, one, two, four, plain]);
    });

    it("lands with new notes in the run's order, each told beside the one before it in its folder", async () => {
      const outcome = await setDown(
        [{ move: four }, { draft: { title: "A", body: "Words of A.\n" } }, { move: draft }],
        { after: one },
      );
      const [first, second, third] = [`${folder}/Vol 1/Four.md`, `${folder}/Vol 1/A.md`, `${folder}/Vol 1/Draft.md`];
      expect(outcome.paths).toEqual([first, second, third]);
      expect(outcome.made).toEqual([second]);
      expect(outcome.moved).toEqual([
        { from: four, to: first },
        { from: draft, to: third },
      ]);
      expect(await paths()).toEqual([one, first, second, third, two]);
      expect(placed).toEqual([
        { path: first, place: { beside: one, side: "after" }, standing: true },
        { path: second, place: { beside: first, side: "after" }, standing: false },
        { path: third, place: { beside: second, side: "after" }, standing: true },
      ]);
    });

    it("is refused before anything is written: named twice, set down beside itself, not the manuscript's, or not the plugin's to write", async () => {
      const locked = `${folder}/Locked.md`;
      await file(locked, 8192, "# Locked\n", 99);
      const before = await paths();
      await expect(setDown([{ move: four }, { move: four }], { after: one })).rejects.toThrow(/twice/u);
      await expect(setDown([{ move: one }], { after: one })).rejects.toThrow(/beside itself/u);
      await expect(setDown([{ move: `${folder}/Nowhere.md` }], { after: one })).rejects.toThrow(/Nowhere\.md/u);
      await expect(setDown([{ move: locked }], { after: one })).rejects.toThrow(/Locked\.md/u);
      expect(await paths()).toEqual(before);
      expect([draft, one, two, four].map(sequenceOf)).toEqual([1024, 2048, 3072, 4096]);
      expect(placed).toEqual([]);
    });

    it("has its place put back, and every name, when it cannot be written", async () => {
      const update = service.repository.updateFrontmatter.bind(service.repository);
      vi.spyOn(service.repository, "updateFrontmatter").mockImplementation((path, patch) =>
        path.endsWith("/Four.md") ? Promise.reject(new Error("locked")) : update(path, patch),
      );
      const told: string[] = [];
      await expect(
        setDown([{ move: draft }, { move: four }], { after: one }, () => [], (path) => told.push(path)),
      ).rejects.toThrow("locked");
      // The first note had taken its place and gone into the volume: both are undone.
      expect(await paths()).toEqual([draft, one, two, four]);
      expect([draft, one, two, four].map(sequenceOf)).toEqual([1024, 2048, 3072, 4096]);
      expect(told).toEqual([]);
      expect(placed).toEqual([]);
    });
  });

  describe("a note lying in the manuscript folder that the manuscript does not list", () => {
    beforeEach(async () => {
      await service.repository.createPlainFile(stray, "# Stray\n\nFound words.\n");
    });

    it("is read as a note to take in, beside a copy from elsewhere and a note to move, and what cannot come is passed over", async () => {
      const outside = "Inbox/Idea.md";
      const text = `${folder}/notes.txt`;
      const record = `${folder}/Card.md`;
      const locked = `${folder}/Locked.md`;
      await service.repository.createPlainFile(outside, "---\ntags: [x]\n---\nAn idea.\n");
      await service.repository.createPlainFile(text, "Plain words.\n");
      await service.repository.createPlainFile(
        record,
        `---\n${JSON.stringify({ "snowflake-schema": 1, "snowflake-document": "scene-card", "snowflake-project-id": "other" })}\n---\nA card.\n`,
      );
      await file(locked, 8192, "# Locked\n", 99);

      const run = await service.manuscript.readImportRun(project, [
        { copy: outside },
        { held: four },
        { held: stray },
        // No Markdown note, some project's record, a note the plugin may not write, a note that has gone,
        // and a note outside the manuscript folder: none of these can come as itself.
        { held: text },
        { held: record },
        { held: locked },
        { held: `${folder}/Gone.md` },
        { held: outside },
        { copy: "Inbox/Gone.md" },
      ]);
      expect(run).toEqual([
        { draft: { title: "Idea", body: "An idea.\n" } },
        { move: four },
        { join: stray, title: "Stray" },
      ]);
    });

    it("is taken in as itself where it lies: stamped, placed, its words untouched, and no copy made", async () => {
      const made = vi.spyOn(service.repository, "createManagedFile");
      const told: string[] = [];
      const outcome = await setDown([{ join: stray, title: "Stray" }], { after: one }, () => [], (path) => told.push(path));

      expect(outcome).toEqual({
        paths: [stray],
        made: [],
        moved: [],
        joined: [{ from: stray, to: stray }],
        renumbered: { renamed: [], skipped: [] },
      });
      expect(told).toEqual([stray]);
      expect(made).not.toHaveBeenCalled();
      expect(await paths()).toEqual([draft, one, stray, two, four]);
      expect(bodyOf(stray)).toBe("# Stray\n\nFound words.");
      expect(stampOf(stray)).toMatchObject({
        [FRONTMATTER_KEYS.document]: "draft",
        [FRONTMATTER_KEYS.projectId]: project.id,
        [FRONTMATTER_KEYS.manuscriptSequence]: 2560,
      });
      // The history and the sessions hear of a note that came with its words.
      expect(adopted).toEqual([stray]);
      expect(placed).toEqual([{ path: stray, place: { beside: one, side: "after" }, standing: true }]);
    });

    it("keeps what its own frontmatter held, follows its neighbour's folder, and takes the name given with its heading", async () => {
      const tagged = `${folder}/Vol 1/Tagged.md`;
      // Properties of the author's own, in the fake vault's dialect.
      await service.repository.createPlainFile(tagged, '---\n{"tags":["night"]}\n---\n# Tagged\n\nRain.\n');
      const outcome = await setDown([{ join: tagged, title: "Chapter 2 Tagged" }], { after: draft });
      const landed = `${folder}/Chapter 2 Tagged.md`;
      expect(outcome.joined).toEqual([{ from: tagged, to: landed }]);
      expect(fakeVault.getFileByPath(tagged)).toBeNull();
      expect(await paths()).toEqual([draft, landed, one, two, four]);
      expect(stampOf(landed)).toMatchObject({ tags: ["night"], [FRONTMATTER_KEYS.projectId]: project.id });
      // The heading that was the note's name follows the new one, as a renamed note's does.
      expect(bodyOf(landed)).toBe("# Chapter 2 Tagged\n\nRain.");
    });

    it("is taken in under the file name it has, where it lies and in the folder it follows its neighbour into", async () => {
      const loose = `${folder}/Loose  Leaf.md`;
      const wide = `${folder}/Vol 1/散页\u3000一.md`;
      await service.repository.createPlainFile(loose, "Loose words.\n");
      await service.repository.createPlainFile(wide, "Wide words.\n");
      // Read as the import reads them: each under its file's own name.
      const run = await service.manuscript.readImportRun(project, [{ held: wide }, { held: loose }]);
      expect(run).toEqual([
        { join: wide, title: "散页\u3000一" },
        { join: loose, title: "Loose  Leaf" },
      ]);
      const renamed = vi.spyOn(service.repository, "renameFile");

      // At an end the note keeps its folder: it is stamped where it lies, and no file is renamed.
      const stayed = await setDown(run.slice(0, 1), { atEnd: true });
      expect(stayed.joined).toEqual([{ from: wide, to: wide }]);
      expect(renamed).not.toHaveBeenCalled();

      // After a note of the volume it goes into the volume's folder, its name untouched.
      const landed = `${folder}/Vol 1/Loose  Leaf.md`;
      const followed = await setDown(run.slice(1), { after: one });
      expect(followed.joined).toEqual([{ from: loose, to: landed }]);
      expect(await paths()).toEqual([draft, one, landed, two, four, wide]);
      expect(bodyOf(landed)).toBe("Loose words.");
    });

    it("is refused before anything is written where it cannot come as itself", async () => {
      const outside = "Inbox/Idea.md";
      const record = `${folder}/Card.md`;
      await service.repository.createPlainFile(outside, "An idea.\n");
      await service.repository.createPlainFile(
        record,
        `---\n${JSON.stringify({ "snowflake-schema": 1, "snowflake-document": "scene-card", "snowflake-project-id": "other" })}\n---\nA card.\n`,
      );
      // One the manuscript lists already, one outside its folder, and one some project has claimed.
      await expect(setDown([{ join: four, title: "Four" }], { after: one })).rejects.toThrow(/Four\.md/u);
      await expect(setDown([{ join: outside, title: "Idea" }], { after: one })).rejects.toThrow(/Idea\.md/u);
      await expect(setDown([{ join: record, title: "Card" }], { after: one })).rejects.toThrow(/already belongs/u);
      expect(await paths()).toEqual([draft, one, two, four]);
      expect(stampOf(stray)).toEqual({});
      expect(adopted).toEqual([]);
    });

    it("has landed once it is stamped, where whoever is told of it fails", async () => {
      service.repository.onManagedFileAdopted = () => {
        throw new Error("listener failed");
      };
      const told: string[] = [];
      const landed = `${folder}/Chapter 9 Stray.md`;
      const outcome = await setDown(
        [{ join: stray, title: "Chapter 9 Stray" }],
        { after: draft },
        () => [],
        (path) => told.push(path),
      );
      // Not a note that never came: it is listed, told of, and keeps the name and the folder it took.
      expect(outcome.joined).toEqual([{ from: stray, to: landed }]);
      expect(told).toEqual([landed]);
      expect(await paths()).toEqual([draft, landed, one, two, four]);
      expect(placed).toEqual([{ path: landed, place: { beside: draft, side: "after" }, standing: true }]);
    });

    it("goes back where it lay when the run stops before it lands, and what landed stays", async () => {
      vi.spyOn(service.repository, "adoptManagedFile").mockRejectedValue(new Error("disk full"));
      const told: string[] = [];
      await expect(
        setDown(
          [{ draft: { title: "A", body: "Words of A.\n" } }, { join: stray, title: "Chapter 9 Stray" }],
          { after: draft },
          () => [],
          (path) => told.push(path),
        ),
      ).rejects.toThrow("disk full");
      // The new note landed; the stray one had been renamed into the top folder, and is back as it was.
      expect(told).toEqual([`${folder}/A.md`]);
      expect(await paths()).toEqual([draft, `${folder}/A.md`, one, two, four]);
      expect(fakeVault.getFileByPath(`${folder}/Chapter 9 Stray.md`)).toBeNull();
      expect(fakeVault.contents.get(stray)).toBe("# Stray\n\nFound words.\n");
      expect(placed).toEqual([{ path: `${folder}/A.md`, place: { beside: draft, side: "after" }, standing: false }]);
    });
  });
});

describe("moving a note among the notes its renumbering renames", () => {
  let fakeVault: FakeVault;
  let service: SnowflakeProjectService;
  let project: ProjectSnapshot;
  const folder = "Snowflake Projects/Novel/50_Manuscript";
  const chapter = (n: number): string => `${folder}/Chapter ${n}.md`;

  const titles = async (): Promise<string[]> =>
    (await service.manuscript.listSegments(project)).map(({ title }) => title);
  const bodyOf = (path: string): string =>
    parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "").body.trim();
  const sequenceOf = (path: string): unknown =>
    parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "").frontmatter[
      FRONTMATTER_KEYS.manuscriptSequence
    ];
  const rename = (from: number, to: number): { path: string; title: string } => ({
    path: chapter(from),
    title: `Chapter ${to}`,
  });
  /** The vault's files under the manuscript folder, by name. */
  const filesThere = (): string[] =>
    [...fakeVault.contents.keys()]
      .filter((path) => path.startsWith(`${folder}/`))
      .map((path) => path.slice(folder.length + 1))
      .sort();

  beforeEach(async () => {
    const environment = createFakeEnvironment();
    fakeVault = environment.fakeVault;
    service = new SnowflakeProjectService(
      environment.vault,
      environment.fileManager,
      environment.metadataCache,
    );
    project = await service.createProject({ title: "Novel", locale: "en" });
    for (const title of ["Chapter 3", "Chapter 4", "Chapter 5"]) {
      await service.manuscript.appendSegment(project, title);
    }
  });

  it("lets the notes trade names: the one moved ahead takes the first number, and the ones it passed each take the next", async () => {
    const placed: Array<{ path: string; place: unknown; standing: boolean }> = [];
    service.manuscript.onSegmentPlaced = (path, place, standing) => {
      placed.push({ path, place, standing });
    };
    // Which note is which, by the place each holds before the move.
    const [third, fourth, fifth] = [chapter(3), chapter(4), chapter(5)].map(sequenceOf);
    const outcome = await service.manuscript.setRunDownAt(
      project,
      [{ move: chapter(5) }],
      { before: chapter(3) },
      () => [rename(5, 3), rename(3, 4), rename(4, 5)],
      { userInput: false },
    );

    // Three notes each wanted a name another held: none was refused, and none was lost.
    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4", "Chapter 5"]);
    expect(filesThere()).toEqual(["Chapter 3.md", "Chapter 4.md", "Chapter 5.md", "Draft.md"]);
    expect(outcome.moved).toEqual([{ from: chapter(5), to: chapter(3) }]);
    expect(outcome.paths).toEqual([chapter(3)]);
    // Only the notes outside the run are a renumbering's to report.
    expect(outcome.renumbered.renamed.map(({ from, to }) => `${from} > ${to}`).sort()).toEqual([
      `${chapter(3)} > ${chapter(4)}`,
      `${chapter(4)} > ${chapter(5)}`,
    ]);
    // The old third and fourth kept their places under their new names; the old fifth stands ahead of them.
    expect(sequenceOf(chapter(4))).toBe(third);
    expect(sequenceOf(chapter(5))).toBe(fourth);
    expect(sequenceOf(chapter(3))).not.toBe(fifth);
    expect(sequenceOf(chapter(3)) as number).toBeLessThan(third as number);
    // Every heading that was its note's name follows the name, the one that stepped aside among them.
    for (const n of [3, 4, 5]) expect(bodyOf(chapter(n))).toContain(`# Chapter ${n}`);
    // The neighbour is found under the name it took.
    expect(placed).toEqual([{ path: chapter(3), place: { beside: chapter(4), side: "before" }, standing: true }]);
  });

  it("swaps two notes' names when one moves ahead of the other", async () => {
    const [fourth, fifth] = [chapter(4), chapter(5)].map(sequenceOf);
    await service.manuscript.setRunDownAt(
      project,
      [{ move: chapter(5) }],
      { after: chapter(3) },
      () => [rename(5, 4), rename(4, 5)],
      { userInput: false },
    );
    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4", "Chapter 5"]);
    expect(filesThere()).toEqual(["Chapter 3.md", "Chapter 4.md", "Chapter 5.md", "Draft.md"]);
    expect(sequenceOf(chapter(5))).toBe(fourth);
    expect(sequenceOf(chapter(4))).not.toBe(fifth);
  });

  it("still refuses two notes after one name, with nothing renamed and nothing moved", async () => {
    const before = [chapter(3), chapter(4), chapter(5)].map(sequenceOf);
    await expect(
      service.manuscript.setRunDownAt(
        project,
        [{ move: chapter(5) }],
        { before: chapter(3) },
        // The moved note is sent to a name its neighbour keeps.
        () => [rename(5, 4)],
        { userInput: false },
      ),
    ).rejects.toThrow(/Chapter 4\.md/u);
    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4", "Chapter 5"]);
    expect([chapter(3), chapter(4), chapter(5)].map(sequenceOf)).toEqual(before);
  });

  it("leaves the names where a run of what landed leaves them when it stops after the moved note took its place", async () => {
    const create = service.repository.createManagedFile.bind(service.repository);
    let made = 0;
    vi.spyOn(service.repository, "createManagedFile").mockImplementation((input) => {
      made += 1;
      // The first new note lands; the disk refuses the second.
      return made === 2 ? Promise.reject(new Error("disk full")) : create(input);
    });
    const told: string[] = [];
    // The old fifth goes ahead of the third, with two new notes after it: with both it is 3, 4, 5, then 6 and 7.
    const renames = (count: number): { path: string; title: string }[] => [
      rename(5, 3),
      rename(3, 4 + count),
      rename(4, 5 + count),
    ];
    await expect(
      service.manuscript.setRunDownAt(
        project,
        [
          { move: chapter(5) },
          { draft: { title: "Chapter 4", body: "New four.\n" } },
          { draft: { title: "Chapter 5", body: "New five.\n" } },
        ],
        { before: chapter(3) },
        renames,
        { userInput: false, onLanded: (path) => told.push(path) },
      ),
    ).rejects.toThrow("disk full");

    // The moved note and one new note landed, so the old third and fourth stand one further on, not two.
    expect(told).toEqual([chapter(3), chapter(4)]);
    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4", "Chapter 5", "Chapter 6"]);
    expect(bodyOf(chapter(4))).toBe("New four.");
    expect(bodyOf(chapter(5))).toContain("# Chapter 5");
    expect(bodyOf(chapter(6))).toContain("# Chapter 6");
    expect(filesThere()).toEqual(["Chapter 3.md", "Chapter 4.md", "Chapter 5.md", "Chapter 6.md", "Draft.md"]);
  });

  it("gives a note back the name it had as it was spelt, where a stopped run leaves it unrenumbered", async () => {
    // A chapter whose file the author named with two spaces, and a note with no number after the chapters.
    const spaced = `${folder}/Chapter  4.md`;
    await service.repository.renameFile(chapter(4), spaced);
    const aside = await service.manuscript.appendSegment(project, "Aside");
    vi.spyOn(service.repository, "createManagedFile").mockRejectedValue(new Error("disk full"));
    await expect(
      service.manuscript.setRunDownAt(
        project,
        [{ move: aside }, { draft: { title: "Chapter 4", body: "New four.\n" } }],
        { after: chapter(3) },
        // The new chapter takes the fourth place, so the two after it each move up by one once it lands.
        (made) => (made === 0 ? [] : [{ path: spaced, title: "Chapter 5" }, rename(5, 6)]),
        { userInput: false },
      ),
    ).rejects.toThrow("disk full");
    // The moved note took its place and the new one never came: the chapters are named as they were.
    expect(filesThere()).toEqual(
      ["Aside.md", "Chapter  4.md", "Chapter 3.md", "Chapter 5.md", "Draft.md"].sort(),
    );
  });

  it("puts a batch back when a rename fails partway, the note that stepped aside with it", async () => {
    const before = [chapter(3), chapter(4), chapter(5)].map(sequenceOf);
    const renameFile = service.repository.renameFile.bind(service.repository);
    let asked = 0;
    vi.spyOn(service.repository, "renameFile").mockImplementation((from, to) => {
      asked += 1;
      // One note steps aside and the next takes the name it left: the third rename is refused.
      return asked === 3 ? Promise.reject(new Error("file in use")) : renameFile(from, to);
    });
    await expect(
      service.manuscript.setRunDownAt(
        project,
        [{ move: chapter(5) }],
        { before: chapter(3) },
        () => [rename(5, 3), rename(3, 4), rename(4, 5)],
        { userInput: false },
      ),
    ).rejects.toThrow("file in use");
    // No note is left under a name it was only passing through, and none moved.
    expect(filesThere()).toEqual(["Chapter 3.md", "Chapter 4.md", "Chapter 5.md", "Draft.md"]);
    expect(await titles()).toEqual(["Draft", "Chapter 3", "Chapter 4", "Chapter 5"]);
    // Each name is back on the note that had it, with the heading that said so.
    expect([chapter(3), chapter(4), chapter(5)].map(sequenceOf)).toEqual(before);
    for (const n of [3, 4, 5]) expect(bodyOf(chapter(n))).toContain(`# Chapter ${n}`);
  });

  it("leaves no note renamed by a renumbering that fails partway, whoever asked for it", async () => {
    const renameFile = service.repository.renameFile.bind(service.repository);
    let asked = 0;
    vi.spyOn(service.repository, "renameFile").mockImplementation((from, to) => {
      asked += 1;
      // The second rename of each batch is refused; the ones that put a batch back go through.
      return asked === 2 ? Promise.reject(new Error("file in use")) : renameFile(from, to);
    });
    const up = [rename(3, 4), rename(4, 5), rename(5, 6)];

    await expect(service.manuscript.renameSegments(project, up, { userInput: false })).rejects.toThrow(
      "file in use",
    );
    expect(filesThere()).toEqual(["Chapter 3.md", "Chapter 4.md", "Chapter 5.md", "Draft.md"]);
    for (const n of [3, 4, 5]) expect(bodyOf(chapter(n))).toContain(`# Chapter ${n}`);

    asked = 0;
    await expect(
      service.manuscript.createSegmentAt(project, { before: chapter(3) }, "Chapter 3", up, {
        userInput: false,
      }),
    ).rejects.toThrow("file in use");
    // The new note was never made, and the notes it would have moved stand as they did.
    expect(filesThere()).toEqual(["Chapter 3.md", "Chapter 4.md", "Chapter 5.md", "Draft.md"]);

    asked = 0;
    await expect(
      service.manuscript.splitSegmentAt(project, chapter(3), 3, "Chapter 4", [rename(4, 5), rename(5, 6)], {
        userInput: false,
      }),
    ).rejects.toThrow("file in use");
    expect(filesThere()).toEqual(["Chapter 3.md", "Chapter 4.md", "Chapter 5.md", "Draft.md"]);
  });

  it("reports the failure that stopped a run, and puts back what it can, where the undo fails too", async () => {
    vi.spyOn(service.repository, "createManagedFile").mockRejectedValue(new Error("disk full"));
    const writeHeading = service.repository.updateFirstHeading.bind(service.repository);
    let written = 0;
    vi.spyOn(service.repository, "updateFirstHeading").mockImplementation((path, heading, options) => {
      written += 1;
      // Three headings follow their notes' new names; the first one to be put back cannot be written.
      return written === 4
        ? Promise.reject(new Error("heading locked"))
        : writeHeading(path, heading, options);
    });
    await expect(
      service.manuscript.setRunDownAt(
        project,
        [{ draft: { title: "Chapter 3", body: "New three.\n" } }],
        { before: chapter(3) },
        () => [rename(3, 4), rename(4, 5), rename(5, 6)],
        { userInput: false },
      ),
    ).rejects.toThrow("disk full");
    // Every note is back under its name, the one whose heading stayed as the run left it among them.
    expect(filesThere()).toEqual(["Chapter 3.md", "Chapter 4.md", "Chapter 5.md", "Draft.md"]);
    expect(bodyOf(chapter(3))).toContain("# Chapter 4");
    for (const n of [4, 5]) expect(bodyOf(chapter(n))).toContain(`# Chapter ${n}`);
  });

  it("reports why a note could not be made or cut, not what then went wrong putting the names back", async () => {
    const renameFile = service.repository.renameFile.bind(service.repository);
    let asked = 0;
    vi.spyOn(service.repository, "renameFile").mockImplementation((from, to) => {
      asked += 1;
      // Three notes move up; the first rename back is refused, and the rest find their names still held.
      return asked === 4 ? Promise.reject(new Error("file in use")) : renameFile(from, to);
    });
    vi.spyOn(service.repository, "createManagedFile").mockRejectedValue(new Error("disk full"));
    const up = [rename(3, 4), rename(4, 5), rename(5, 6)];

    await expect(
      service.manuscript.createSegmentAt(project, { before: chapter(3) }, "Chapter 3", up, {
        userInput: false,
      }),
    ).rejects.toThrow("disk full");
    // What could not go back stands where the renumbering left it, and nothing was written over.
    expect(filesThere()).toEqual(["Chapter 4.md", "Chapter 5.md", "Chapter 6.md", "Draft.md"]);

    asked = 0;
    await expect(
      service.manuscript.splitSegmentAt(project, chapter(4), 3, "Chapter 5", [rename(5, 6), rename(6, 7)], {
        userInput: false,
      }),
    ).rejects.toThrow("disk full");
  });
});

describe("a draft under the name a renumbering gives it", () => {
  it("takes a heading that named the note along to the new name", () => {
    expect(
      retitledDraft({ title: "Chapter 9 Echo", body: "# Chapter 9 Echo\n\nA voice came back.\n" }, "Chapter 3 Echo"),
    ).toEqual({ title: "Chapter 3 Echo", body: "# Chapter 3 Echo\n\nA voice came back.\n" });
    // A name with no number takes its number's head, and the heading that was the name takes it too.
    expect(retitledDraft({ title: "Rain", body: "# Rain\n\nAll night.\n" }, "Chapter 4 Rain")).toEqual({
      title: "Chapter 4 Rain",
      body: "# Chapter 4 Rain\n\nAll night.\n",
    });
    // The heading is found below a line or two as well, and only the first one is the note's name.
    expect(
      retitledDraft({ title: "Rain", body: "\nA line first.\n\n# Rain\n\n# Rain\n" }, "Chapter 4 Rain").body,
    ).toBe("\nA line first.\n\n# Chapter 4 Rain\n\n# Rain\n");
  });

  it("leaves a heading of the author's own, and a note with none, as they were written", () => {
    const own = { title: "Chapter 9 Echo", body: "# The empty house\n\nA voice came back.\n" };
    expect(retitledDraft(own, "Chapter 3 Echo")).toEqual({ title: "Chapter 3 Echo", body: own.body });
    const bare = { title: "Rain", body: "All night.\n\n## Later\n" };
    expect(retitledDraft(bare, "Chapter 4 Rain")).toEqual({ title: "Chapter 4 Rain", body: bare.body });
  });

  it("takes the heading along for a file name the plugin would have spelt another way", () => {
    // Names a file may have and the plugin would never spell, each with a
    // heading spelt the same: a full-width space, two spaces, brackets.
    expect(
      retitledDraft(
        { title: "第一章\u3000风起", body: "# 第一章\u3000风起\n\nThe wind rose.\n" },
        "第三章\u3000风起",
      ),
    ).toEqual({ title: "第三章 风起", body: "# 第三章 风起\n\nThe wind rose.\n" });
    expect(
      retitledDraft({ title: "Chapter 9  Echo", body: "# Chapter 9  Echo\n" }, "Chapter 3  Echo").body,
    ).toBe("# Chapter 3 Echo\n");
    expect(retitledDraft({ title: "Ch 9 [draft]", body: "# Ch 9 [draft]\n" }, "Ch 3 [draft]").body).toBe(
      "# Ch 3 [draft]\n",
    );
    // A name the vault numbered apart from another is read past its number.
    expect(
      retitledDraft({ title: "第一章\u3000风起 (2)", body: "# 第一章\u3000风起\n" }, "第三章\u3000风起").body,
    ).toBe("# 第三章 风起\n");
  });

  it("leaves the heading as the author spelt it where the name only closes up its spaces", () => {
    // The count left the number alone, so the name is the same name: the
    // line under it says it already, and is not written again.
    const draft = { title: "第三章\u3000风起", body: "# 第三章\u3000风起\n\nThe wind rose.\n" };
    expect(retitledDraft(draft, "第三章\u3000风起")).toEqual({ title: "第三章 风起", body: draft.body });
  });

  it("hands back the draft itself where the name does not change", () => {
    const draft = { title: "Rain", body: "# Rain\n" };
    expect(retitledDraft(draft, "Rain")).toBe(draft);
    expect(retitledDraft(draft, "  ")).toBe(draft);
  });

  it("writes a name holding a dollar sign as it stands", () => {
    expect(retitledDraft({ title: "Debt", body: "# Debt\n" }, "Chapter 2 $& $1 Debt").body).toBe(
      "# Chapter 2 $& $1 Debt\n",
    );
  });
});
