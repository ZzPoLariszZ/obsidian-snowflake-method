import { beforeEach, describe, expect, it } from "vitest";

import {
  CUSTOM_KIND_PREFIXES,
  DEFAULT_STICKY_NOTE_COLOR,
  SCENE_POV_MULTIPLE,
  SCENE_POV_OMNISCIENT,
  SCHEMA_VERSION,
  STEP_ONE_SECTION_IDS,
  fingerprint,
} from "../../src/domain";
import {
  ConcurrentChangeError,
  InvalidManagedDocumentError,
  UnsafeSectionError,
  UnsupportedSchemaError,
  parseMarkdownFrontmatter,
} from "../../src/repository";
import {
  ADVISORY_STRUCTURE_ISSUE_CODES,
  ArchiveFolderIsProjectError,
  DuplicateNameError,
  FRONTMATTER_KEYS,
  ON_DEMAND_DIRECTORY_KEYS,
  PROJECT_DIRECTORY_KEYS,
  PROJECT_PATH_LAYOUTS,
  ProjectCreationInterruptedError,
  SnowflakeProjectService,
  type ProjectSnapshot,
  type RankRevisionChange,
} from "../../src/services";
import {
  getSystemTemplates,
  readMarkedSection,
  renderMarkedSection,
  type RecordLine,
} from "../../src/templates";
import {
  createFakeEnvironment,
  type FakeFileManager,
  type FakeMetadataCache,
  type FakeVault,
} from "../helpers/fake-vault";

const STEP_ONE_RELATIVE_PATH = "10_Summary/11_One_Sentence_Summary.md";

/** What a note's path looks like inside a link: no ".md", as Obsidian writes them. */
const linkTarget = (path: string): string => path.replace(/\.md$/u, "");

function stripSection(content: string, sectionId: string): string {
  const start = `<!-- snowflake:section:${sectionId}:start -->`;
  const end = `<!-- snowflake:section:${sectionId}:end -->`;
  const from = content.indexOf(start);
  const to = content.indexOf(end);
  if (from === -1 || to === -1) return content;
  return `${content.slice(0, from)}${content.slice(to + end.length)}`.replace(
    /\n{3,}/gu,
    "\n\n",
  );
}

/**
 * Rewrites a freshly created scene into the shape older releases wrote: no
 * conflict property, no fields block, and the conflict in its own managed
 * section under its step heading, above the events.
 */
function reshapeToLegacyScene(
  vault: FakeVault,
  path: string,
  conflictText: string,
): void {
  const raw = vault.contents.get(path) ?? "";
  const parts = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/u.exec(raw);
  if (!parts) throw new Error(`No frontmatter to reshape in ${path}`);
  const frontmatter = JSON.parse(parts[1]!) as Record<string, unknown>;
  delete frontmatter[FRONTMATTER_KEYS.conflict];
  const body = stripSection(parts[2]!, "scene-fields").replace(
    "## Step 8 · Specific Events",
    `## Step 8 · Conflict\n\n${renderMarkedSection(
      "scene-conflict",
      conflictText,
    )}\n\n## Step 8 · Specific Events`,
  );
  vault.contents.set(
    path,
    `---\n${JSON.stringify(frontmatter, null, 2)}\n---\n${body}`,
  );
}

describe("SnowflakeProjectService", () => {
  let fakeVault: FakeVault;
  let fakeFileManager: FakeFileManager;
  let fakeMetadataCache: FakeMetadataCache;
  let service: SnowflakeProjectService;

  beforeEach(() => {
    const environment = createFakeEnvironment();
    fakeVault = environment.fakeVault;
    fakeFileManager = environment.fakeFileManager;
    fakeMetadataCache = environment.fakeMetadataCache;
    service = new SnowflakeProjectService(
      environment.vault,
      environment.fileManager,
      environment.metadataCache,
    );
  });

  it("creates the full bilingual Markdown project structure", async () => {
    const project = await service.createProject({
      title: "北境之雪",
      locale: "zh-CN",
    });

    expect(project.rootPath).toBe("Snowflake Projects/北境之雪");
    expect(project.projectFile).toBe(
      "Snowflake Projects/北境之雪/00_系统/001_项目元数据.md",
    );
    expect(project.locale).toBe("zh-CN");
    expect(project.links).toEqual({
      draft: "Snowflake Projects/北境之雪/50_正文/初稿.md",
    });
    // Named like every other link the plugin writes, so the property editor
    // shows the note rather than the path leading to it.
    expect(
      (await service.readManagedFrontmatter(project.projectFile))[
        FRONTMATTER_KEYS.draft
      ],
    ).toBe("[[Snowflake Projects/北境之雪/50_正文/初稿|初稿]]");
    const stepOnePath = `${project.rootPath}/10_概述/11_一句话概述.md`;
    expect(fakeVault.getFileByPath(stepOnePath)).not.toBeNull();
    expect(fakeVault.getFileByPath(`${project.rootPath}/10_概述/12_一段式梗概.md`)).not.toBeNull();
    expect(fakeVault.getFileByPath(`${project.rootPath}/30_大纲/31_情节大纲.md`)).not.toBeNull();
    expect(fakeVault.getFileByPath(`${project.rootPath}/30_大纲/32_长篇大纲.md`)).not.toBeNull();
    expect(fakeVault.getAbstractFileByPath(`${project.rootPath}/20_角色`)).not.toBeNull();
    expect(fakeVault.getAbstractFileByPath(`${project.rootPath}/40_场景`)).not.toBeNull();
    expect(fakeVault.getAbstractFileByPath(`${project.rootPath}/50_正文`)).not.toBeNull();
    expect(fakeVault.getAbstractFileByPath(`${project.rootPath}/80_素材`)).not.toBeNull();
    expect(fakeVault.getAbstractFileByPath(`${project.rootPath}/90_存档`)).not.toBeNull();
    expect(fakeVault.getFileByPath(`${project.rootPath}/50_正文/初稿.md`)).not.toBeNull();
    const systemTemplatePaths = [
      "011_模板_一句话概述.md",
      "012_模板_一段式梗概.md",
      "021_模板_角色.md",
      "031_模板_情节大纲.md",
      "032_模板_长篇大纲.md",
      "041_模板_场景.md",
      "051_模板_初稿.md",
      "061_模板_世界观.md",
      "081_模板_素材.md",
      "091_模板_存档.md",
    ].map((name) => `${project.rootPath}/00_系统/${name}`);
    for (const path of systemTemplatePaths) {
      expect(fakeVault.getFileByPath(path), path).not.toBeNull();
    }
    const stepOne = fakeVault.contents.get(stepOnePath) ?? "";
    expect(stepOne).toContain("# 第一步 · 一句话概述");
    expect(stepOne).toContain("确定自己准备撰写哪种类型的小说，并明确你的目标读者群。");
    expect(stepOne).not.toContain("作为小说家，你的职责就是取悦你的目标读者。");
    expect(stepOne).not.toContain("我想写一个怎样的故事");
    expect(stepOne).not.toContain("#### 原因 1");
    expect(stepOne).not.toContain("#### 原因 2");
    expect(stepOne.match(/### 这类故事之所以能取悦我的目标读者群，原因在于/gu)).toHaveLength(1);
    expect(STEP_ONE_SECTION_IDS).toHaveLength(9);
    expect(stepOne).not.toContain("Snowflake Method compatibility field");
    expect(stepOne).not.toContain("snowflake:section:story-type");
    expect(stepOne).not.toContain("snowflake:section:audience-reason-2");
    expect(stepOne).toContain("snowflake:section:candidate-title-6:start");
    for (const sectionId of STEP_ONE_SECTION_IDS) {
      expect(stepOne.match(new RegExp(`<!-- snowflake:section:${sectionId}:start -->`, "gu"))).toHaveLength(1);
      expect(stepOne.match(new RegExp(`<!-- snowflake:section:${sectionId}:end -->`, "gu"))).toHaveLength(1);
    }
    const systemStepOne = fakeVault.contents.get(systemTemplatePaths[0]!) ?? "";
    expect(parseMarkdownFrontmatter(stepOne).body.trim()).toBe(
      parseMarkdownFrontmatter(systemStepOne).body.trim(),
    );
    for (const templateDefinition of getSystemTemplates("zh-CN")) {
      const path = `${project.rootPath}/00_系统/${templateDefinition.fileName}`;
      const parsed = parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "");
      expect(parsed.frontmatter[FRONTMATTER_KEYS.schema], path).toBe(SCHEMA_VERSION);
      expect(parsed.frontmatter[FRONTMATTER_KEYS.document], path).toBe(
        templateDefinition.documentType,
      );
      expect(parsed.frontmatter[FRONTMATTER_KEYS.projectId], path).toBe(project.id);
    }
    const characterTemplateProperties = parseMarkdownFrontmatter(
      fakeVault.contents.get(`${project.rootPath}/00_系统/021_模板_角色.md`) ?? "",
    ).frontmatter;
    for (const key of [
      FRONTMATTER_KEYS.characterId,
      FRONTMATTER_KEYS.characterName,
      FRONTMATTER_KEYS.rank,
      FRONTMATTER_KEYS.oneSentenceStoryline,
      FRONTMATTER_KEYS.motivation,
      FRONTMATTER_KEYS.goal,
      FRONTMATTER_KEYS.conflict,
      FRONTMATTER_KEYS.growth,
    ]) {
      expect(characterTemplateProperties, key).toHaveProperty(key);
    }
    // The role is a category now; a template naming the discarded property
    // would teach a shape no form writes.
    expect(characterTemplateProperties).not.toHaveProperty(
      FRONTMATTER_KEYS.characterType,
    );
    const sceneTemplateProperties = parseMarkdownFrontmatter(
      fakeVault.contents.get(`${project.rootPath}/00_系统/041_模板_场景.md`) ?? "",
    ).frontmatter;
    for (const key of [
      FRONTMATTER_KEYS.sceneId,
      FRONTMATTER_KEYS.sceneTitle,
      FRONTMATTER_KEYS.rank,
      FRONTMATTER_KEYS.pov,
      FRONTMATTER_KEYS.sceneTime,
      FRONTMATTER_KEYS.sceneLocation,
      FRONTMATTER_KEYS.sceneCharacters,
    ]) {
      expect(sceneTemplateProperties, key).toHaveProperty(key);
    }
    const metadata = fakeVault.contents.get(project.projectFile) ?? "";
    expect(metadata).toContain("本笔记保存雪花写作法插件的项目元数据。");
    expect(metadata).toContain("请勿修改该元数据文件中的任何内容！");
    expect(metadata).toContain("**请勿修改该元数据文件中的任何内容！**");
    expect(metadata).not.toContain("color:");
  });

  it("writes current snowflake-document values to every managed note type", async () => {
    const project = await service.createProject({ name: "Document types" });
    const character = await service.createCharacter(project, { name: "Ada" });
    const scene = await service.createScene(project, { title: "Arrival" });

    const expectedByPath = new Map<string, string>([
      [project.projectFile, "project-metadata"],
      [`${project.rootPath}/10_Summary/11_One_Sentence_Summary.md`, "one-sentence-summary"],
      [`${project.rootPath}/10_Summary/12_One_Paragraph_Summary.md`, "one-paragraph-summary"],
      [`${project.rootPath}/30_Synopsis/31_Plot_Synopsis.md`, "plot-synopsis"],
      [`${project.rootPath}/30_Synopsis/32_Long_Synopsis.md`, "long-synopsis"],
      [character.path, "character"],
      [scene.path, "scene"],
      [project.links.draft ?? "", "draft"],
    ]);

    for (const [path, expectedDocumentType] of expectedByPath) {
      const content = fakeVault.contents.get(path);
      expect(content, path).toBeDefined();
      expect(parseMarkdownFrontmatter(content ?? "").frontmatter[FRONTMATTER_KEYS.document]).toBe(
        expectedDocumentType,
      );
    }
  });

  it("reports missing project metadata, folders, and canonical notes as structure issues", async () => {
    const project = await service.createProject({ name: "Structure health" });
    const summaryPath = `${project.rootPath}/10_Summary/11_One_Sentence_Summary.md`;
    const sceneFolder = `${project.rootPath}/40_Scene`;

    fakeVault.delete(summaryPath);
    fakeVault.delete(sceneFolder);
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(project.projectFile)!,
      (frontmatter) => {
        delete frontmatter[FRONTMATTER_KEYS.projectName];
      },
    );
	const beforeCheck = new Map(fakeVault.contents);
	const frontmatterCallsBeforeCheck = fakeFileManager.frontmatterCalls.length;
	const processCallsBeforeCheck = fakeVault.processCalls.length;

    const damaged = await service.loadProject(project.projectFile);

    expect(damaged.structureIssues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "missing-metadata-field",
          path: project.projectFile,
          field: FRONTMATTER_KEYS.projectName,
          stepIds: [],
          canOpen: true,
        }),
        expect.objectContaining({
          code: "missing-artifact",
          path: summaryPath,
          stepIds: [1],
          canOpen: false,
        }),
        expect.objectContaining({
          code: "missing-directory",
          path: sceneFolder,
          stepIds: [8, 9],
          canOpen: false,
        }),
      ]),
    );
	expect(new Map(fakeVault.contents)).toEqual(beforeCheck);
	expect(fakeFileManager.frontmatterCalls).toHaveLength(frontmatterCallsBeforeCheck);
	expect(fakeVault.processCalls).toHaveLength(processCallsBeforeCheck);
  });

  it("does not call a project damaged for a folder it makes on demand", async () => {
    // Every project made before revisions existed lacks this folder, and the
    // store builds the chain on its way to the first write. Reported as
    // damage it would red every upgraded vault over a folder nothing is
    // waiting for, and stop step reconciliation while it stood.
    const project = await service.createProject({ name: "Older layout" });
    const revisions = `${project.rootPath}/70_Tool/72_Task_Management/723_Revision`;
    fakeVault.delete(revisions);

    const seen = await service.loadProject(project.projectFile);
    const raised = seen.structureIssues.filter(
      (issue) => issue.path === revisions,
    );
    expect(raised).toEqual([
      expect.objectContaining({
        code: "missing-on-demand-directory",
        path: revisions,
        stepIds: [],
        repairable: true,
        // An offer, not damage: the issue says so itself.
        blocking: false,
      }),
    ]);
    // Advisory, so nothing counts it as damage.
    expect(ADVISORY_STRUCTURE_ISSUE_CODES.has(raised[0]!.code)).toBe(true);
  });

  it("treats the sticky-notes folder as made on demand as well", async () => {
    // The folder is built by the first note written into it, so a project
    // from before sticky notes existed is offered the folder, not marked.
    const project = await service.createProject({ name: "Older layout" });
    const stickyNotes = `${project.rootPath}/70_Tool/72_Task_Management/724_Sticky_Note`;
    fakeVault.delete(stickyNotes);

    const seen = await service.loadProject(project.projectFile);
    const raised = seen.structureIssues.filter(
      (issue) => issue.path === stickyNotes,
    );
    expect(raised).toEqual([
      expect.objectContaining({
        code: "missing-on-demand-directory",
        path: stickyNotes,
        stepIds: [],
        repairable: true,
        blocking: false,
      }),
    ]);
    expect(ADVISORY_STRUCTURE_ISSUE_CODES.has(raised[0]!.code)).toBe(true);
  });

  it("treats the task folder as made on demand as well", async () => {
    // The folder is built by the first task saved into it, so a project
    // from before tasks existed is offered the folder, not marked.
    const project = await service.createProject({ name: "Older layout" });
    const tasks = `${project.rootPath}/70_Tool/72_Task_Management/721_Task`;
    fakeVault.delete(tasks);

    const seen = await service.loadProject(project.projectFile);
    const raised = seen.structureIssues.filter(
      (issue) => issue.path === tasks,
    );
    expect(raised).toEqual([
      expect.objectContaining({
        code: "missing-on-demand-directory",
        path: tasks,
        stepIds: [],
        repairable: true,
        blocking: false,
      }),
    ]);
    expect(ADVISORY_STRUCTURE_ISSUE_CODES.has(raised[0]!.code)).toBe(true);
  });

  it("keeps its snapshot when a timeline is written, and drops it when that file comes or goes", async () => {
    // Nothing in a snapshot is read from the timeline document, only whether
    // its folder stands, so a row edited on a timeline must not send the whole
    // project to be read again before the workspace can paint. The file coming
    // and going still must, since that is what the structure report answers.
    const project = await service.createProject({ name: "Timeline digest" });
    const timelineFile = `${project.rootPath}/70_Tool/73_Visualization/733_Timeline/timeline.json`;
    await fakeVault.seedFile(timelineFile, '{"schemaVersion":1,"timelines":[],"views":[]}');
    const first = await service.loadProject(project.projectFile);

    fakeVault.write(
      timelineFile,
      '{"schemaVersion":1,"timelines":[],"views":[],"lastViewId":"v-1"}',
    );
    expect(await service.loadProject(project.projectFile)).toBe(first);

    // An ordinary note is another matter: the snapshot is read from its words.
    fakeVault.write(`${project.rootPath}/${STEP_ONE_RELATIVE_PATH}`, "# Changed\n");
    const second = await service.loadProject(project.projectFile);
    expect(second).not.toBe(first);

    fakeVault.delete(timelineFile);
    expect(await service.loadProject(project.projectFile)).not.toBe(second);
  });

  it("treats the timeline folder as made on demand as well", async () => {
    // The folder is built by the first timeline laid out, so a project from
    // before timelines existed is offered the folder, not marked.
    const project = await service.createProject({ name: "Older layout" });
    const timeline = `${project.rootPath}/70_Tool/73_Visualization/733_Timeline`;
    fakeVault.delete(timeline);

    const seen = await service.loadProject(project.projectFile);
    const raised = seen.structureIssues.filter(
      (issue) => issue.path === timeline,
    );
    expect(raised).toEqual([
      expect.objectContaining({
        code: "missing-on-demand-directory",
        path: timeline,
        stepIds: [],
        repairable: true,
        blocking: false,
      }),
    ]);
    expect(ADVISORY_STRUCTURE_ISSUE_CODES.has(raised[0]!.code)).toBe(true);
  });

  it("keeps its snapshot when a beat sheet is written, and drops it when that file comes or goes", async () => {
    // As with the timeline: nothing in a snapshot is read from the beat sheet
    // document, only whether its folder stands, so a beat edited on a sheet
    // must not send the whole project to be read again.
    const project = await service.createProject({ name: "Beat sheet digest" });
    const beatSheetFile = `${project.rootPath}/70_Tool/73_Visualization/734_Beat_Sheet/beat-sheet.json`;
    await fakeVault.seedFile(beatSheetFile, '{"schemaVersion":1,"sheets":[],"templates":[]}');
    const first = await service.loadProject(project.projectFile);

    fakeVault.write(
      beatSheetFile,
      '{"schemaVersion":1,"sheets":[],"templates":[],"lastSheetId":"s-1"}',
    );
    expect(await service.loadProject(project.projectFile)).toBe(first);

    fakeVault.delete(beatSheetFile);
    expect(await service.loadProject(project.projectFile)).not.toBe(first);
  });

  it("treats the beat sheet folder as made on demand as well", async () => {
    // The folder is built by the first sheet made, so a project from before
    // beat sheets existed is offered the folder, not marked.
    const project = await service.createProject({ name: "Older layout" });
    const beatSheet = `${project.rootPath}/70_Tool/73_Visualization/734_Beat_Sheet`;
    fakeVault.delete(beatSheet);

    const seen = await service.loadProject(project.projectFile);
    const raised = seen.structureIssues.filter(
      (issue) => issue.path === beatSheet,
    );
    expect(raised).toEqual([
      expect.objectContaining({
        code: "missing-on-demand-directory",
        path: beatSheet,
        stepIds: [],
        repairable: true,
        blocking: false,
      }),
    ]);
    expect(ADVISORY_STRUCTURE_ISSUE_CODES.has(raised[0]!.code)).toBe(true);
  });

  it("keeps its snapshot when the relationship graph file is written, and drops it when that file comes or goes", async () => {
    // As with the timeline: the file keeps only how the graph is looked at,
    // so a slider moved on the graph must not send the whole project to be
    // read again.
    const project = await service.createProject({ name: "Graph digest" });
    const graphFile = `${project.rootPath}/70_Tool/73_Visualization/735_Relationship_Graph/relationship-graph.json`;
    await fakeVault.seedFile(graphFile, '{"schemaVersion":1,"sceneManuscript":null}');
    const first = await service.loadProject(project.projectFile);

    fakeVault.write(
      graphFile,
      '{"schemaVersion":1,"sceneManuscript":null,"entities":{"display":{"arrows":false}}}',
    );
    expect(await service.loadProject(project.projectFile)).toBe(first);

    fakeVault.delete(graphFile);
    expect(await service.loadProject(project.projectFile)).not.toBe(first);
  });

  it("treats the relationship graph folder as made on demand as well", async () => {
    const project = await service.createProject({ name: "Older layout" });
    const graph = `${project.rootPath}/70_Tool/73_Visualization/735_Relationship_Graph`;
    fakeVault.delete(graph);

    const seen = await service.loadProject(project.projectFile);
    const raised = seen.structureIssues.filter(
      (issue) => issue.path === graph,
    );
    expect(raised).toEqual([
      expect.objectContaining({
        code: "missing-on-demand-directory",
        path: graph,
        stepIds: [],
        repairable: true,
        blocking: false,
      }),
    ]);
    expect(ADVISORY_STRUCTURE_ISSUE_CODES.has(raised[0]!.code)).toBe(true);
  });

  it("keeps its snapshot when a freeform view is written, and drops it when a view comes or goes", async () => {
    // As with the timeline: nothing in a snapshot is read from a view, only
    // whether the views' folder stands, so a node dragged on a canvas must
    // not send the whole project to be read again.
    const project = await service.createProject({ name: "Freeform digest" });
    const viewFile = `${project.rootPath}/70_Tool/73_Visualization/732_Freeform/freeform-view-1.json`;
    await fakeVault.seedFile(viewFile, '{"schemaVersion":1,"name":"Overview"}');
    const first = await service.loadProject(project.projectFile);

    fakeVault.write(
      viewFile,
      '{"schemaVersion":1,"name":"Overview","viewport":{"x":1,"y":2,"zoom":1}}',
    );
    expect(await service.loadProject(project.projectFile)).toBe(first);

    // A second view made is a file come, which the structure report may turn on.
    await fakeVault.seedFile(
      viewFile.replace("freeform-view-1", "freeform-view-2"),
      '{"schemaVersion":1,"name":"Another"}',
    );
    const second = await service.loadProject(project.projectFile);
    expect(second).not.toBe(first);

    fakeVault.delete(viewFile);
    const third = await service.loadProject(project.projectFile);
    expect(third).not.toBe(second);

    // The folder's own file, written when the last view is taken away, is a
    // file come as well, and nothing in it is read either.
    const folderFile = viewFile.replace("freeform-view-1.json", "freeform.json");
    await fakeVault.seedFile(folderFile, '{"schemaVersion":1}');
    const fourth = await service.loadProject(project.projectFile);
    expect(fourth).not.toBe(third);
    fakeVault.write(folderFile, '{"schemaVersion":1}\n');
    expect(await service.loadProject(project.projectFile)).toBe(fourth);
  });

  it("treats the freeform folder as made on demand as well", async () => {
    // The folder is built by the first view made, so a project from before
    // the canvas existed is offered the folder, not marked.
    const project = await service.createProject({ name: "Older layout" });
    const freeform = `${project.rootPath}/70_Tool/73_Visualization/732_Freeform`;
    fakeVault.delete(freeform);

    const seen = await service.loadProject(project.projectFile);
    const raised = seen.structureIssues.filter(
      (issue) => issue.path === freeform,
    );
    expect(raised).toEqual([
      expect.objectContaining({
        code: "missing-on-demand-directory",
        path: freeform,
        stepIds: [],
        repairable: true,
        blocking: false,
      }),
    ]);
    expect(ADVISORY_STRUCTURE_ISSUE_CODES.has(raised[0]!.code)).toBe(true);

    // The first view made puts the folder back, and the offer goes.
    await service.freeform.createView(seen, { name: "Overview" });
    const after = await service.loadProject(project.projectFile);
    expect(after.structureIssues.filter((issue) => issue.path === freeform)).toEqual([]);
  });

  it("treats the four statistics folders as made on demand as well", async () => {
    // Built with the project like the six above, and built again by the
    // session writer, the two caches and the history writer on the way to
    // a write. Told as damage,
    // a folder the README says costs nothing to lose would red the project.
    const project = await service.createProject({ name: "Older layout" });
    const statistics = `${project.rootPath}/70_Tool/71_Data_Statistics`;
    for (const folder of [
      `${statistics}/711_Writing_Session`,
      `${statistics}/712_Prose_Analysis`,
      `${statistics}/713_Entity_Tracking`,
      `${statistics}/714_Modification_History`,
    ]) {
      fakeVault.delete(folder);

      const seen = await service.loadProject(project.projectFile);
      const raised = seen.structureIssues.filter(
        (issue) => issue.path === folder,
      );
      expect(raised).toEqual([
        expect.objectContaining({
          code: "missing-on-demand-directory",
          path: folder,
          stepIds: [],
          repairable: true,
          blocking: false,
        }),
      ]);
    }
  });

  it("calls nothing damage in a project from before the tool chain", async () => {
    // 0.7.0 wrote no 70_Tool at all, and every writer under it builds its own
    // chain. Such a project must open clean of damage, its steps still
    // reconciled, with each folder offered and none demanded.
    const project = await service.createProject({ name: "Baseline layout" });
    fakeVault.delete(`${project.rootPath}/70_Tool`);

    const seen = await service.loadProject(project.projectFile);
    expect(seen.structureIssues.map((issue) => issue.code)).toEqual(
      Array.from({ length: 13 }, () => "missing-on-demand-directory"),
    );
    expect(seen.structureIssues.some((issue) => issue.blocking)).toBe(false);
    expect(seen.structureIssues.every((issue) => issue.repairable)).toBe(true);

    // One repair builds the whole chain above the folder it was asked for.
    const timeline = `${project.rootPath}/70_Tool/73_Visualization/733_Timeline`;
    const repaired = await service.repairMissingStructureItem(
      project.projectFile,
      timeline,
    );
    expect(fakeVault.nodes.has(timeline)).toBe(true);
    expect(repaired.structureIssues).toHaveLength(12);
  });

  it("offers every folder of the tool chain, and demands every other", () => {
    // The set is written out by hand, so this is what keeps the next folder
    // filed under 70_Tool from being told differently from its neighbours.
    for (const locale of ["en", "zh-CN"] as const) {
      const directories = PROJECT_PATH_LAYOUTS[locale].directories;
      const toolChain = `${directories.writingSessions.split("/")[0]!}/`;
      for (const key of PROJECT_DIRECTORY_KEYS) {
        expect([key, ON_DEMAND_DIRECTORY_KEYS.has(key)]).toEqual([
          key,
          directories[key].startsWith(toolChain),
        ]);
      }
    }
  });

  it("reports a sticky note whose frontmatter will not parse, beyond repair", async () => {
    const project = await service.createProject({ name: "Older layout" });
    const path = `${project.rootPath}/70_Tool/72_Task_Management/724_Sticky_Note/broken.md`;
    // A hand-made slip in the block: every surface would lose the note
    // quietly, so the report is the one place that can say so.
    await fakeVault.create(path, "---\naliases: [draft\nsnowflake-document: sticky-note\n---\nWords.\n");

    const seen = await service.loadProject(project.projectFile);
    const raised = seen.structureIssues.filter((issue) => issue.path === path);
    expect(raised).toEqual([
      expect.objectContaining({
        code: "invalid-artifact-metadata",
        path,
        stepIds: [],
        repairable: false,
        blocking: true,
      }),
    ]);
  });

  it("leaves a sticky note's off-palette colour, odd birth and worded flag to the lenient reader", async () => {
    const project = await service.createProject({ name: "Older layout" });
    const path = `${project.rootPath}/70_Tool/72_Task_Management/724_Sticky_Note/soft.md`;
    await fakeVault.create(
      path,
      `---\n${JSON.stringify({
        "snowflake-document": "sticky-note",
        "snowflake-project-id": project.id,
        "snowflake-sticky-note-id": "sticky-note-soft",
        "snowflake-sticky-note-color": "neon",
        "snowflake-created": "yesterday",
        "snowflake-archived": "true",
        "snowflake-schema": 3,
      })}\n---\nWords.\n`,
    );

    const seen = await service.loadProject(project.projectFile);
    expect(seen.structureIssues.filter((issue) => issue.path === path)).toEqual([]);
    // What every surface makes of the same values.
    const [note] = await service.stickyNotes.list(project);
    expect(note).toMatchObject({ path, color: DEFAULT_STICKY_NOTE_COLOR, archived: true });
  });

  it("creates the on-demand folder when the report is asked to", async () => {
    const project = await service.createProject({ name: "Older layout" });
    const revisions = `${project.rootPath}/70_Tool/72_Task_Management/723_Revision`;
    fakeVault.delete(revisions);
    await service.loadProject(project.projectFile);

    const repaired = await service.repairMissingStructureItem(
      project.projectFile,
      revisions,
    );

    expect(
      repaired.structureIssues.some((issue) => issue.path === revisions),
    ).toBe(false);
  });

  it("offers to bring a statistics file home from an older build's folder", async () => {
    const project = await service.createProject({ name: "Older layout" });
    const statistics = `${project.rootPath}/70_Tool/71_Data_Statistics`;
    const former = `${statistics}/712_Prose_Analysis/mention_ignores.json`;
    const home = `${statistics}/713_Entity_Tracking/mention_ignores.json`;
    await fakeVault.seedFile(former, '{"schemaVersion":1,"ignores":[]}\n');

    const seen = await service.loadProject(project.projectFile);
    expect(seen.structureIssues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "misfiled-statistics-file",
          path: former,
          repairable: true,
          canOpen: false,
        }),
      ]),
    );

    const repaired = await service.repairMissingStructureItem(
      project.projectFile,
      former,
    );
    expect(fakeVault.getFileByPath(home)).not.toBeNull();
    expect(fakeVault.getAbstractFileByPath(former)).toBeNull();
    expect(repaired.structureIssues).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "misfiled-statistics-file" }),
      ]),
    );
  });

  it("says nothing where the file's own home is already taken", async () => {
    // Two builds sharing a vault leave a copy in each folder. The one this
    // build reads is home; the other is a leftover, and moving it onto the
    // live copy is the one thing the repair must never do.
    const project = await service.createProject({ name: "Both places" });
    const statistics = `${project.rootPath}/70_Tool/71_Data_Statistics`;
    const former = `${statistics}/712_Prose_Analysis/mention_ignores.json`;
    const home = `${statistics}/713_Entity_Tracking/mention_ignores.json`;
    await fakeVault.seedFile(former, '{"schemaVersion":1,"ignores":[]}\n');
    await fakeVault.seedFile(home, '{"schemaVersion":1,"ignores":[]}\n');

    const seen = await service.loadProject(project.projectFile);
    expect(seen.structureIssues).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "misfiled-statistics-file" }),
      ]),
    );
    const result = await service.repairProject(project.rootPath);
    expect(fakeVault.getFileByPath(former)).not.toBeNull();
    expect(result.repaired).not.toContain(home);
  });

  it("brings every misfiled statistics file home in a whole-project repair", async () => {
    const project = await service.createProject({ name: "Full repair" });
    const statistics = `${project.rootPath}/70_Tool/71_Data_Statistics`;
    const formerRules = `${statistics}/712_Prose_Analysis/mention_ignores.json`;
    const formerCache = `${statistics}/713_Entity_Tracking/device_analysis_stats.json`;
    await fakeVault.seedFile(formerRules, '{"schemaVersion":1,"ignores":[]}\n');
    await fakeVault.seedFile(formerCache, "{}\n");

    const result = await service.repairProject(project.rootPath);
    expect(fakeVault.getAbstractFileByPath(formerRules)).toBeNull();
    expect(fakeVault.getAbstractFileByPath(formerCache)).toBeNull();
    expect(result.repaired).toEqual(
      expect.arrayContaining([
        `${statistics}/713_Entity_Tracking/mention_ignores.json`,
        `${statistics}/712_Prose_Analysis/device_analysis_stats.json`,
      ]),
    );
  });

  it("repairs only the explicitly selected missing project note or folder", async () => {
    const project = await service.createProject({ name: "Targeted repair" });
    const summaryPath = `${project.rootPath}/10_Summary/11_One_Sentence_Summary.md`;
    const materialFolder = `${project.rootPath}/80_Material`;
    const archiveFolder = `${project.rootPath}/90_Archive`;
    const synopsisPath = `${project.rootPath}/30_Synopsis/31_Plot_Synopsis.md`;
    const synopsisBefore = fakeVault.contents.get(synopsisPath);

    fakeVault.delete(summaryPath);
    fakeVault.delete(materialFolder);
    fakeVault.delete(archiveFolder);

    const afterNoteRepair = await service.repairMissingStructureItem(
      project.projectFile,
      summaryPath,
    );

    expect(fakeVault.getFileByPath(summaryPath)).not.toBeNull();
    expect(fakeVault.getAbstractFileByPath(materialFolder)).toBeNull();
    expect(fakeVault.getAbstractFileByPath(archiveFolder)).toBeNull();
    expect(afterNoteRepair.structureIssues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "missing-directory", path: materialFolder }),
        expect.objectContaining({ code: "missing-directory", path: archiveFolder }),
      ]),
    );

    const afterFolderRepair = await service.repairMissingStructureItem(
      project.projectFile,
      materialFolder,
    );

    expect(fakeVault.getAbstractFileByPath(materialFolder)).not.toBeNull();
    expect(fakeVault.getAbstractFileByPath(archiveFolder)).toBeNull();
    expect(afterFolderRepair.structureIssues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "missing-directory", path: archiveFolder }),
      ]),
    );
    expect(afterFolderRepair.structureIssues).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: summaryPath }),
        expect.objectContaining({ path: materialFolder }),
      ]),
    );
    expect(fakeVault.contents.get(synopsisPath)).toBe(synopsisBefore);
  });

  it("repairs canonical note identity properties without changing its Markdown body", async () => {
    const project = await service.createProject({ name: "Safe property repair" });
    const summaryPath = `${project.rootPath}/${STEP_ONE_RELATIVE_PATH}`;
    const before = parseMarkdownFrontmatter(fakeVault.contents.get(summaryPath) ?? "");
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(summaryPath)!,
      (frontmatter) => {
        delete frontmatter[FRONTMATTER_KEYS.schema];
        frontmatter[FRONTMATTER_KEYS.document] = "not-a-document";
        delete frontmatter[FRONTMATTER_KEYS.projectId];
      },
    );

    const damaged = await service.loadProject(project.projectFile);
    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "invalid-artifact-metadata",
        path: summaryPath,
        repairable: true,
      }),
    );

    const repaired = await service.repairMissingStructureItem(
      project.projectFile,
      summaryPath,
    );
    const after = parseMarkdownFrontmatter(fakeVault.contents.get(summaryPath) ?? "");
    expect(after.body).toBe(before.body);
    expect(after.frontmatter[FRONTMATTER_KEYS.schema]).toBe(SCHEMA_VERSION);
    expect(after.frontmatter[FRONTMATTER_KEYS.document]).toBe("one-sentence-summary");
    expect(after.frontmatter[FRONTMATTER_KEYS.projectId]).toBe(project.id);
    expect(repaired.structureIssues).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ path: summaryPath })]),
    );
  });

  it("repairs safe project metadata fields one at a time without resetting progress", async () => {
    const project = await service.createProject({ name: "Metadata fields" });
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(project.projectFile)!,
      (frontmatter) => {
        delete frontmatter[FRONTMATTER_KEYS.document];
        delete frontmatter[FRONTMATTER_KEYS.projectName];
      },
    );

    const damaged = await service.loadProject(project.projectFile);
    expect(damaged.structureIssues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          field: FRONTMATTER_KEYS.document,
          repairable: true,
        }),
        expect.objectContaining({
          field: FRONTMATTER_KEYS.projectName,
          repairable: true,
        }),
      ]),
    );

    await service.repairMissingStructureItem(
      project.projectFile,
      project.projectFile,
      FRONTMATTER_KEYS.projectName,
    );
    const afterName = await service.loadProject(project.projectFile);
    expect(afterName.structureIssues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: FRONTMATTER_KEYS.document }),
      ]),
    );
    expect(afterName.structureIssues).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: FRONTMATTER_KEYS.projectName }),
      ]),
    );

    await service.repairMissingStructureItem(
      project.projectFile,
      project.projectFile,
      FRONTMATTER_KEYS.document,
    );
    const parsed = parseMarkdownFrontmatter(
      fakeVault.contents.get(project.projectFile) ?? "",
    );
    expect(parsed.frontmatter[FRONTMATTER_KEYS.document]).toBe("project-metadata");
    expect(parsed.frontmatter[FRONTMATTER_KEYS.projectName]).toBe("Metadata fields");
    expect(parsed.frontmatter[FRONTMATTER_KEYS.stepStatuses]).toEqual(
      project.steps,
    );
  });

  it("repairs generated character identity fields and leaves the role alone", async () => {
    const project = await service.createProject({ name: "Character metadata" });
    const character = await service.createCharacter(project, {
      name: "Ada",
      type: "major",
    });
    const beforeBody = parseMarkdownFrontmatter(
      fakeVault.contents.get(character.path) ?? "",
    ).body;
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(character.path)!,
      (frontmatter) => {
        delete frontmatter[FRONTMATTER_KEYS.characterId];
        delete frontmatter[FRONTMATTER_KEYS.characterName];
        delete frontmatter[FRONTMATTER_KEYS.rank];
      },
    );

    const damaged = await service.loadProject(project.projectFile);
    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({ path: character.path, repairable: true }),
    );
    await service.repairMissingStructureItem(project.projectFile, character.path);
    const repaired = parseMarkdownFrontmatter(
      fakeVault.contents.get(character.path) ?? "",
    );
    expect(repaired.body).toBe(beforeBody);
    expect(repaired.frontmatter[FRONTMATTER_KEYS.characterId]).toEqual(
      expect.any(String),
    );
    expect(repaired.frontmatter[FRONTMATTER_KEYS.characterName]).toBe("Ada");
    expect(repaired.frontmatter[FRONTMATTER_KEYS.rank]).toEqual(expect.any(Number));
    // The role stays where creation put it: in the category link, with no
    // legacy key invented by the repair.
    expect(repaired.frontmatter[FRONTMATTER_KEYS.category]).toEqual([
      expect.stringContaining("21_Category/Major/Major|Major]]"),
    ]);
    expect(repaired.frontmatter[FRONTMATTER_KEYS.characterType]).toBeUndefined();

    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(character.path)!,
      (frontmatter) => {
        // The role is a category like any other now, so a character carrying
        // none is a choice rather than damage.
        delete frontmatter[FRONTMATTER_KEYS.category];
        delete frontmatter[FRONTMATTER_KEYS.characterType];
      },
    );
    const roleless = await service.loadProject(project.projectFile);
    expect(roleless.structureIssues).toEqual([]);
    expect(
      roleless.characters.find((candidate) => candidate.name === "Ada")?.type,
    ).toBeNull();
  });

  it("does not take ownership of a note with another valid project id", async () => {
    const project = await service.createProject({ name: "Foreign identity" });
    const summaryPath = `${project.rootPath}/${STEP_ONE_RELATIVE_PATH}`;
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(summaryPath)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.projectId] = "another-project";
      },
    );

    const damaged = await service.loadProject(project.projectFile);
    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({
        path: summaryPath,
        code: "invalid-artifact-metadata",
        repairable: false,
      }),
    );
    await expect(
      service.repairMissingStructureItem(project.projectFile, summaryPath),
    ).rejects.toThrow(/No repairable/u);
  });

  it("reports and restores a missing system template without a step-scoped issue", async () => {
    const project = await service.createProject({ name: "System templates" });
    const templateDefinition = getSystemTemplates("en").find(
      ({ id }) => id === "plot-synopsis",
    )!;
    const templatePath = `${project.rootPath}/00_System/${templateDefinition.fileName}`;
    fakeVault.delete(templatePath);

    const damaged = await service.loadProject(project.projectFile);
    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "missing-system-template",
        path: templatePath,
        stepIds: [],
        canOpen: false,
      }),
    );

    const repaired = await service.repairMissingStructureItem(
      project.projectFile,
      templatePath,
    );
    const repairedTemplate = parseMarkdownFrontmatter(
      fakeVault.contents.get(templatePath) ?? "",
    );
    expect(repairedTemplate.body).toBe(templateDefinition.template.body);
    expect(repairedTemplate.frontmatter[FRONTMATTER_KEYS.document]).toBe(
      templateDefinition.documentType,
    );
    expect(repairedTemplate.frontmatter[FRONTMATTER_KEYS.projectId]).toBe(project.id);
    expect(repaired.structureIssues).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ path: templatePath })]),
    );
  });

  it("reports and explicitly refreshes an outdated system template", async () => {
    const project = await service.createProject({ name: "Outdated template" });
    const templateDefinition = getSystemTemplates("en").find(
      ({ id }) => id === "scene",
    )!;
    const templatePath = `${project.rootPath}/00_System/${templateDefinition.fileName}`;
    fakeVault.contents.set(templatePath, "# Outdated scene template\n");

    const damaged = await service.loadProject(project.projectFile);
    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "invalid-system-template",
        path: templatePath,
        stepIds: [],
        canOpen: false,
      }),
    );

    await service.repairMissingStructureItem(project.projectFile, templatePath);
    const repairedTemplate = parseMarkdownFrontmatter(
      fakeVault.contents.get(templatePath) ?? "",
    );
    expect(repairedTemplate.body).toBe(templateDefinition.template.body);
    expect(repairedTemplate.frontmatter[FRONTMATTER_KEYS.document]).toBe(
      templateDefinition.documentType,
    );
    expect(repairedTemplate.frontmatter[FRONTMATTER_KEYS.projectId]).toBe(project.id);
  });

  it("keeps a project discoverable when its identity metadata is damaged", async () => {
    const project = await service.createProject({ name: "Damaged identity" });
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(project.projectFile)!,
      (frontmatter) => {
        delete frontmatter[FRONTMATTER_KEYS.document];
        delete frontmatter[FRONTMATTER_KEYS.projectId];
      },
    );

    const discovered = await service.discoverProjects();
    const damaged = discovered.find((candidate) => candidate.rootPath === project.rootPath);

    expect(damaged).toBeDefined();
    const snapshot = await service.loadProject(project.projectFile);
    expect(snapshot.structureIssues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "missing-metadata-field",
          field: FRONTMATTER_KEYS.document,
        }),
        expect.objectContaining({
          code: "missing-metadata-field",
          field: FRONTMATTER_KEYS.projectId,
        }),
      ]),
    );
  });

  it("renames the project folder and title while preserving its stable id", async () => {
    const project = await service.createProject({ name: "Old title" });
	const metadata = fakeVault.contents.get(project.projectFile) ?? "";
	fakeVault.contents.set(
	  project.projectFile,
	  metadata.replace("# Old title", "# Stale title from an earlier rename"),
	);

    const renamed = await service.renameProject(project, "New title");

    expect(renamed.id).toBe(project.id);
    expect(renamed.title).toBe("New title");
    expect(renamed.rootPath).toBe("Snowflake Projects/New title");
    expect(renamed.projectFile).toBe(
      "Snowflake Projects/New title/00_System/001_Project_Metadata.md",
    );
    expect(fakeVault.getAbstractFileByPath(project.rootPath)).toBeNull();
    expect(
      fakeVault.getFileByPath(
        "Snowflake Projects/New title/10_Summary/11_One_Sentence_Summary.md",
      ),
    ).not.toBeNull();
	const renamedMetadata = fakeVault.contents.get(renamed.projectFile) ?? "";
	expect(parseMarkdownFrontmatter(renamedMetadata).body).toMatch(/^# New title$/mu);
	expect(renamedMetadata).not.toContain("# Stale title from an earlier rename");
  });

  it("uses Chinese names for every managed path in a Chinese project", async () => {
    const project = await service.createProject({
      title: "月海来信",
      locale: "zh-CN",
    });
    const character = await service.createCharacter(project, { name: "林岚" });
    const scene = await service.createScene(project, { title: "离港" });

    expect(project.projectFile).toBe(
      "Snowflake Projects/月海来信/00_系统/001_项目元数据.md",
    );
    expect(project.links.draft).toBe(
      "Snowflake Projects/月海来信/50_正文/初稿.md",
    );
    expect(character.path).toBe("Snowflake Projects/月海来信/20_角色/林岚.md");
    expect(scene.path).toBe("Snowflake Projects/月海来信/40_场景/离港.md");
    expect(fakeVault.getFileByPath(project.links.draft ?? "")).not.toBeNull();
    expect(fakeVault.getAbstractFileByPath(`${project.rootPath}/Plot`)).toBeNull();
    expect(fakeVault.getAbstractFileByPath(`${project.rootPath}/Characters`)).toBeNull();
    expect(fakeVault.getAbstractFileByPath(`${project.rootPath}/Scenes`)).toBeNull();
    expect(fakeVault.getAbstractFileByPath(`${project.rootPath}/Manuscript`)).toBeNull();
  });

  describe("archiving a project", () => {
    it("files the project under the archive folder and marks the metadata note", async () => {
      const project = await service.createProject({ name: "Wintering" });

      const archived = await service.archiveProject(project);

      expect(archived.rootPath).toBe(
        "Snowflake Projects/Snowflake Archive/Wintering",
      );
      expect(archived.id).toBe(project.id);
      expect(fakeVault.getAbstractFileByPath(project.rootPath)).toBeNull();
      const metadata = fakeVault.contents.get(archived.projectFile) ?? "";
      expect(
        parseMarkdownFrontmatter(metadata).frontmatter[
          FRONTMATTER_KEYS.archived
        ],
      ).toBe(true);
      const discovered = await service.discoverProjects();
      expect(discovered.map((candidate) => candidate.title)).not.toContain(
        "Wintering",
      );
      const archivedTitles = (await service.listArchivedProjects()).map(
        (candidate) => candidate.title,
      );
      expect(archivedTitles).toContain("Wintering");
    });

    it("keeps two same-named archives apart by their folders", async () => {
      const first = await service.createProject({ name: "Twin" });
      await service.archiveProject(first);
      const second = await service.createProject({ name: "Twin" });

      const archived = await service.archiveProject(second);

      expect(archived.rootPath).toBe(
        "Snowflake Projects/Snowflake Archive/Twin (2)",
      );
      const titles = (await service.listArchivedProjects()).map(
        (candidate) => candidate.title,
      );
      expect(titles).toEqual(["Twin", "Twin"]);
    });

    it("refuses to archive while the archive folder is a project", async () => {
      await service.createProject({ name: "Snowflake Archive" });
      const project = await service.createProject({ name: "Nested" });

      await expect(service.archiveProject(project)).rejects.toBeInstanceOf(
        ArchiveFolderIsProjectError,
      );
      expect(fakeVault.getAbstractFileByPath(project.rootPath)).not.toBeNull();
    });

    it("restores a project to the place and name it left", async () => {
      const project = await service.createProject({ name: "Homecoming" });
      const archived = await service.archiveProject(project);

      const restored = await service.restoreProject(archived.projectFile);

      expect(restored.renamedFrom).toBeNull();
      expect(restored.project.rootPath).toBe(project.rootPath);
      expect(restored.project.id).toBe(project.id);
      const metadata =
        fakeVault.contents.get(restored.project.projectFile) ?? "";
      expect(parseMarkdownFrontmatter(metadata).frontmatter).not.toHaveProperty(
        FRONTMATTER_KEYS.archived,
      );
      expect(
        (await service.discoverProjects()).map((candidate) => candidate.title),
      ).toContain("Homecoming");
      expect(restored.project.structureIssues).toEqual([]);
    });

    it("repairs a restore collision by renaming folder and title together", async () => {
      const original = await service.createProject({ name: "Twin" });
      const archived = await service.archiveProject(original);
      await service.createProject({ name: "Twin" });

      const restored = await service.restoreProject(archived.projectFile);

      expect(restored.renamedFrom).toBe("Twin");
      expect(restored.project.title).toBe("Twin 2");
      expect(restored.project.rootPath).toBe("Snowflake Projects/Twin 2");
      const parsed = parseMarkdownFrontmatter(
        fakeVault.contents.get(restored.project.projectFile) ?? "",
      );
      expect(parsed.frontmatter[FRONTMATTER_KEYS.projectName]).toBe("Twin 2");
      expect(parsed.body).toMatch(/^# Twin 2$/mu);
      expect(restored.project.structureIssues).toEqual([]);
    });

    it("lists and restores a project a hand moved into the archive", async () => {
      const project = await service.createProject({ name: "Dropped" });
      await service.repository.renameFolder(
        project.rootPath,
        "Snowflake Projects/Snowflake Archive/Dropped",
      );

      const listed = await service.listArchivedProjects();
      expect(listed.map((candidate) => candidate.title)).toContain("Dropped");
      const archivedFile = listed.find(
        (candidate) => candidate.title === "Dropped",
      )?.projectFile;
      const restored = await service.restoreProject(archivedFile ?? "");

      expect(restored.renamedFrom).toBeNull();
      expect(restored.project.rootPath).toBe("Snowflake Projects/Dropped");
    });
  });

  it("uses a unique project folder and discovers projects only one level below the root", async () => {
    const first = await service.createProject({ name: "Novel" });
    // No project may take another's name, but a folder the author already keeps
    // under the root claims none -- so the project takes the next name along
    // rather than moving into it.
    await fakeVault.ensureFolders("Snowflake Projects/Sequel");
    const second = await service.createProject({ name: "Sequel" });
    expect(first.rootPath).toBe("Snowflake Projects/Novel");
    expect(second.rootPath).toBe("Snowflake Projects/Sequel (2)");

    const nestedPath = `${first.rootPath}/Nested`;
    await fakeVault.ensureFolders(nestedPath);
    const nestedContent = `---\n${JSON.stringify({
      [FRONTMATTER_KEYS.schema]: SCHEMA_VERSION,
      [FRONTMATTER_KEYS.document]: "project-metadata",
      [FRONTMATTER_KEYS.projectId]: "nested-project",
      [FRONTMATTER_KEYS.projectName]: "Nested",
      [FRONTMATTER_KEYS.projectLanguage]: "en",
    })}\n---\n# Nested`;
    await fakeVault.ensureFolders(`${nestedPath}/00_System`);
    await fakeVault.seedFile(`${nestedPath}/00_System/001_Project_Metadata.md`, nestedContent);

    const discovered = await service.discoverProjects();
    expect(discovered.map((project) => project.id)).toEqual([first.id, second.id]);
  });

  it("refuses a project taking a name another project already has", async () => {
    await service.createProject({ name: "Novel" });

    await expect(service.createProject({ name: "Novel" })).rejects.toBeInstanceOf(
      DuplicateNameError,
    );
    await expect(service.createProject({ name: "  novel " })).rejects.toBeInstanceOf(
      DuplicateNameError,
    );

    expect(await service.discoverProjects()).toHaveLength(1);
    // Nothing was left behind by either attempt.
    expect(fakeVault.getAbstractFileByPath("Snowflake Projects/Novel (2)")).toBeNull();
  });

  // The name only has to be free where the project's folder lands, so the same
  // name under a different root is a different project, not a duplicate.
  it("scopes a project name to the root it is created in", async () => {
    await service.createProject({ name: "Novel" });
    const elsewhere = await service.createProject({
      name: "Novel",
      rootPath: "Archive",
    });

    expect(elsewhere.rootPath).toBe("Archive/Novel");
  });

  it("refuses a project rename onto a name another project has", async () => {
    const novel = await service.createProject({ name: "Novel" });
    const sequel = await service.createProject({ name: "Sequel" });

    await expect(service.renameProject(sequel.projectFile, "Novel")).rejects.toBeInstanceOf(
      DuplicateNameError,
    );

    // Neither project moved.
    expect(fakeVault.getAbstractFileByPath(novel.rootPath)).not.toBeNull();
    expect(fakeVault.getAbstractFileByPath(sequel.rootPath)).not.toBeNull();
  });

  it("lets a project keep its own name through a rename", async () => {
    await service.createProject({ name: "Novel" });
    const sequel = await service.createProject({ name: "Sequel" });

    const renamed = await service.renameProject(sequel.projectFile, "Sequel");

    expect(renamed.title).toBe("Sequel");
    expect(renamed.rootPath).toBe(sequel.rootPath);
  });

  it("creates and discovers projects directly below the Vault root", async () => {
    const rootService = new SnowflakeProjectService(
      fakeVault.asVault(),
      fakeFileManager.asFileManager(),
      fakeMetadataCache.asMetadataCache(),
      "",
    );
    const project = await rootService.createProject({ name: "Root Project" });

    expect(project.rootPath).toBe("Root Project");
    expect(project.projectFile).toBe(
      "Root Project/00_System/001_Project_Metadata.md",
    );
    expect(fakeVault.getAbstractFileByPath("Snowflake Projects")).toBeNull();

    const discovered = await rootService.discoverProjects();
    expect(discovered.map((candidate) => candidate.projectFile)).toEqual([
      project.projectFile,
    ]);
  });

  it("creates a missing nested project root only when a project is created", async () => {
    const rootService = new SnowflakeProjectService(
      fakeVault.asVault(),
      fakeFileManager.asFileManager(),
      fakeMetadataCache.asMetadataCache(),
      "Future Projects/Snowflake",
    );

    expect(fakeVault.getAbstractFileByPath("Future Projects")).toBeNull();
    expect(fakeVault.getAbstractFileByPath("Future Projects/Snowflake")).toBeNull();

    const project = await rootService.createProject({ name: "Novel" });

    expect(project.rootPath).toBe("Future Projects/Snowflake/Novel");
    expect(fakeVault.getAbstractFileByPath("Future Projects")).not.toBeNull();
    expect(fakeVault.getAbstractFileByPath("Future Projects/Snowflake")).not.toBeNull();
  });

  it("recovers an interrupted creation and repairs idempotently without overwriting prose", async () => {
    fakeVault.failNextCreatePath =
      `Snowflake Projects/Interrupted/${STEP_ONE_RELATIVE_PATH}`;
    let interruption: ProjectCreationInterruptedError | null = null;
    try {
      await service.createProject({ name: "Interrupted" });
    } catch (error) {
      expect(error).toBeInstanceOf(ProjectCreationInterruptedError);
      if (error instanceof ProjectCreationInterruptedError) interruption = error;
    }
    expect(interruption?.projectPath).toBe(
      "Snowflake Projects/Interrupted/00_System/001_Project_Metadata.md",
    );
    expect(
      interruption?.originalError instanceof Error
        ? interruption.originalError.message
        : "",
    ).toContain("Simulated");

    const firstRepair = await service.repairProject("Snowflake Projects/Interrupted");
    const synopsis = `${firstRepair.project.rootPath}/30_Synopsis/31_Plot_Synopsis.md`;
    const before = fakeVault.contents.get(synopsis) ?? "";
    fakeVault.contents.set(synopsis, `${before}\nUser appendix that must survive.\n`);
    const beforeSecondRepair = new Map(fakeVault.contents);

    const secondRepair = await service.repairProject(firstRepair.project.rootPath);
    expect(secondRepair.created).toEqual([]);
    expect(fakeVault.contents.get(synopsis)).toContain("User appendix that must survive.");
    expect(new Map(fakeVault.contents)).toEqual(beforeSecondRepair);
  });

  it("round-trips the latest Step 1 fields and rejects a stale batch without any write", async () => {
    const project = await service.createProject({ name: "Step One Fields" });
    const artifact = await service.loadArtifact(project, 1);
    expect(artifact?.path).toBe(`${project.rootPath}/${STEP_ONE_RELATIVE_PATH}`);
    expect(STEP_ONE_SECTION_IDS).toHaveLength(9);

    const fields = {
      genre: "Speculative mystery",
      "audience-reason-1": "1. It rewards readers who enjoy impossible maps.\n2. Its mystery changes whenever the characters look away.",
      "one-sentence-summary": "A cartographer must map a city that erases its own streets.",
      "candidate-title-1": "The Vanishing Atlas",
      "candidate-title-2": "",
      "candidate-title-3": "Streets Without Names",
      "candidate-title-4": "The Last Cartographer",
      "candidate-title-5": "A Map of Absence",
      "candidate-title-6": "City of Erased Streets",
    } satisfies Record<(typeof STEP_ONE_SECTION_IDS)[number], string>;

    await service.updateSections(artifact!.path, fields, artifact!.revision);
    const saved = await service.loadArtifact(project, 1);
    for (const sectionId of STEP_ONE_SECTION_IDS) {
      expect(readMarkedSection(saved!.content, sectionId)).toBe(fields[sectionId]);
    }

    const externalContent = `${saved!.content}\nExternal appendix written after the form opened.\n`;
    fakeVault.contents.set(saved!.path, externalContent);
    const processCount = fakeVault.processCalls.length;
    const staleFields = Object.fromEntries(
      STEP_ONE_SECTION_IDS.map((sectionId) => [sectionId, `Stale ${sectionId}`]),
    );

    await expect(
      service.updateSections(saved!.path, staleFields, saved!.revision),
    ).rejects.toBeInstanceOf(ConcurrentChangeError);
    expect(fakeVault.contents.get(saved!.path)).toBe(externalContent);
    expect(fakeVault.processCalls).toHaveLength(processCount);
  });

  it("reads a project that lost its language by its metadata note's own name", async () => {
    // German calls its system folder what English calls it, so the folder
    // alone cannot say which of the two a project is.
    for (const locale of ["en", "de", "zh-CN"] as const) {
      const project = await service.createProject({ name: `Lost language ${locale}`, locale });
      await fakeFileManager.processFrontMatter(fakeVault.getFileByPath(project.projectFile)!, (frontmatter) => {
        delete frontmatter[FRONTMATTER_KEYS.projectLanguage];
      });
      expect((await service.loadProject(project.projectFile)).locale).toBe(locale);
    }
  });

  it("repairs present-but-invalid project, character, and scene metadata", async () => {
    const project = await service.createProject({ name: "Damaged metadata", locale: "zh-CN" });
    const character = await service.createCharacter(project, { name: "Ada", type: "major" });
    const firstScene = await service.createScene(project, "Arrival");
    const secondScene = await service.createScene(project, "Departure");

    await fakeFileManager.processFrontMatter(fakeVault.getFileByPath(project.projectFile)!, (frontmatter) => {
      delete frontmatter[FRONTMATTER_KEYS.schema];
      frontmatter[FRONTMATTER_KEYS.projectId] = "   ";
      frontmatter[FRONTMATTER_KEYS.projectName] = 42;
      frontmatter[FRONTMATTER_KEYS.projectLanguage] = "it";
      frontmatter[FRONTMATTER_KEYS.stepStatuses] = {
        1: "not-a-status",
        9: "skipped",
        11: "complete",
      };
      frontmatter[FRONTMATTER_KEYS.reviewedFingerprints] = {
        1: 42,
        2: "not-a-fingerprint",
        11: "fp1-1234567890abcdef",
      };
    });
    await fakeFileManager.processFrontMatter(fakeVault.getFileByPath(character.path)!, (frontmatter) => {
      delete frontmatter[FRONTMATTER_KEYS.schema];
      delete frontmatter[FRONTMATTER_KEYS.characterId];
      frontmatter[FRONTMATTER_KEYS.characterName] = 42;
      frontmatter[FRONTMATTER_KEYS.characterType] = "hero";
      frontmatter[FRONTMATTER_KEYS.goal] = { invalid: true };
    });
    for (const scene of [firstScene, secondScene]) {
      await fakeFileManager.processFrontMatter(fakeVault.getFileByPath(scene.path)!, (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.sceneId] = "duplicate-scene-id";
        frontmatter[FRONTMATTER_KEYS.rank] = "not-a-rank";
      });
    }
    await fakeFileManager.processFrontMatter(fakeVault.getFileByPath(secondScene.path)!, (frontmatter) => {
      frontmatter[FRONTMATTER_KEYS.sceneTitle] = null;
      frontmatter[FRONTMATTER_KEYS.pov] = 42;
      frontmatter[FRONTMATTER_KEYS.sceneTime] = [];
      frontmatter[FRONTMATTER_KEYS.sceneLocation] = { invalid: true };
      frontmatter[FRONTMATTER_KEYS.sceneCharacters] = 42;
    });

    expect(
      (await service.repository.readManaged(project.projectFile)).frontmatter[
        FRONTMATTER_KEYS.projectId
      ],
    ).toBe("   ");

    const repaired = await service.repairProject(project.rootPath);
    const projectFrontmatter = await service.readManagedFrontmatter(project.projectFile);
    const characters = await service.listCharacters(repaired.project);
    const scenes = await service.listScenes(repaired.project);

    expect(repaired.project.id).toBe(project.id);
    expect(repaired.project.title).toBe("Damaged metadata");
    expect(repaired.project.locale).toBe("en");
    expect(projectFrontmatter[FRONTMATTER_KEYS.schema]).toBe(SCHEMA_VERSION);
    expect(repaired.project.steps[1]).toBe("not-started");
    expect(repaired.project.steps[9]).toBe("not-started");
    expect(repaired.project.reviewedFingerprints).toEqual({});
    expect(characters).toHaveLength(1);
    // The tampered legacy key does not decide the role: the category link
    // written at creation still names it.
    expect(characters[0]).toMatchObject({
      name: "Ada",
      type: "major",
      goal: "",
    });
    expect(characters[0]!.characterId).toMatch(/^character-/u);
    expect(scenes).toHaveLength(2);
    expect(new Set(scenes.map((scene) => scene.sceneId)).size).toBe(2);
    expect(new Set(scenes.map((scene) => scene.rank)).size).toBe(2);
    expect(scenes.find((scene) => scene.path === secondScene.path)).toMatchObject({
      title: "Departure",
      povPath: null,
      times: [],
      locations: [],
      characters: [],
    });
    expect(new Set(repaired.repaired).size).toBe(repaired.repaired.length);
    expect(repaired.repaired).toEqual(
      expect.arrayContaining([project.projectFile, character.path, firstScene.path, secondScene.path]),
    );
    expect(repaired.unchanged.filter((path) => repaired.repaired.includes(path))).toEqual([]);
  });

  // Both properties are lists today and were one line of words in the first
  // release. A repair that took a list for damage emptied every scene of a
  // project it was asked to look over.
  it("leaves a scene's times and places as they stand in a whole-project repair", async () => {
    const project = await service.createProject({ name: "Kept places" });
    const thaw = await service.createEntity(project, { kind: "time", name: "The thaw", timeKind: "point" });
    const shore = await service.createEntity(project, { kind: "location", name: "The far shore" });
    const times = [`[[${linkTarget(thaw.path)}|The thaw]]`, "long after"];
    const locations = [`[[${linkTarget(shore.path)}|The far shore]]`, "the near bank"];
    const filled = await service.createScene(project, { title: "Crossing", times, locations });
    const bare = await service.createScene(project, "Waiting");
    const older = await service.createScene(project, "Leaving");
    await fakeFileManager.processFrontMatter(fakeVault.getFileByPath(older.path)!, (frontmatter) => {
      frontmatter[FRONTMATTER_KEYS.sceneTime] = "one winter";
      frontmatter[FRONTMATTER_KEYS.sceneLocation] = "";
    });
    const before = new Map(fakeVault.contents);

    const repaired = await service.repairProject(project.rootPath);

    for (const scene of [filled, bare, older]) {
      expect(fakeVault.contents.get(scene.path), scene.title).toBe(before.get(scene.path));
      expect(repaired.unchanged, scene.title).toContain(scene.path);
      expect(repaired.repaired, scene.title).not.toContain(scene.path);
    }
    const frontmatter = await service.readManagedFrontmatter(filled.path);
    expect(frontmatter[FRONTMATTER_KEYS.sceneTime]).toEqual(times);
    expect(frontmatter[FRONTMATTER_KEYS.sceneLocation]).toEqual(locations);
    expect(
      (await service.readManagedFrontmatter(bare.path))[FRONTMATTER_KEYS.sceneTime],
    ).toEqual([]);
    const scenes = await service.listScenes(repaired.project);
    expect(scenes.find((scene) => scene.path === filled.path)).toMatchObject({ times, locations });
    expect(scenes.find((scene) => scene.path === older.path)).toMatchObject({
      times: ["one winter"],
      locations: [],
    });

    // And a second pass finds as little to do as the first.
    const again = await service.repairProject(project.rootPath);
    expect(again.repaired).toEqual([]);
    expect(new Map(fakeVault.contents)).toEqual(before);
  });

  it("gives a scene the empty lists it is made with where its time or place cannot be read", async () => {
    const project = await service.createProject({ name: "Unread places" });
    const scene = await service.createScene(project, "Arrival");
    await fakeFileManager.processFrontMatter(fakeVault.getFileByPath(scene.path)!, (frontmatter) => {
      delete frontmatter[FRONTMATTER_KEYS.sceneTime];
      frontmatter[FRONTMATTER_KEYS.sceneLocation] = { invalid: true };
    });

    const repaired = await service.repairProject(project.rootPath);

    const frontmatter = await service.readManagedFrontmatter(scene.path);
    expect(frontmatter[FRONTMATTER_KEYS.sceneTime]).toEqual([]);
    expect(frontmatter[FRONTMATTER_KEYS.sceneLocation]).toEqual([]);
    expect(repaired.repaired).toContain(scene.path);
  });

  // A link shows the character's name, and a file's name cannot always spell
  // it. The repair once wrote every such link anew under the file's name.
  it("keeps the name a scene's links show in a whole-project repair", async () => {
    const project = await service.createProject({ name: "Kept names" });
    const ada = await service.createCharacter(project, { name: "Ada: Reborn", type: "major" });
    const ben = await service.createCharacter(project, { name: "Ben", type: "minor" });
    expect(ada.path).toBe(`${project.rootPath}/20_Character/Ada- Reborn.md`);
    const scene = await service.createScene(project, {
      title: "Arrival",
      povPath: ada.path,
      characters: [ada.path, ben.path],
    });
    const shown = `[[${linkTarget(ada.path)}|Ada: Reborn]]`;
    expect((await service.readManagedFrontmatter(scene.path))[FRONTMATTER_KEYS.pov]).toBe(shown);
    const before = fakeVault.contents.get(scene.path);

    const repaired = await service.repairProject(project.rootPath);

    expect(fakeVault.contents.get(scene.path)).toBe(before);
    expect(repaired.repaired).not.toContain(scene.path);
    const frontmatter = await service.readManagedFrontmatter(scene.path);
    expect(frontmatter[FRONTMATTER_KEYS.pov]).toBe(shown);
    expect(frontmatter[FRONTMATTER_KEYS.sceneCharacters]).toEqual([
      shown,
      `[[${linkTarget(ben.path)}|Ben]]`,
    ]);
  });

  it("still writes a scene's links as links in a whole-project repair, each note named once", async () => {
    const project = await service.createProject({ name: "Typed paths" });
    const ada = await service.createCharacter(project, { name: "Ada", type: "major" });
    const scene = await service.createScene(project, "Arrival");
    await fakeFileManager.processFrontMatter(fakeVault.getFileByPath(scene.path)!, (frontmatter) => {
      // A path typed out, a link that shows no name, and the same note twice.
      frontmatter[FRONTMATTER_KEYS.pov] = ada.path;
      frontmatter[FRONTMATTER_KEYS.sceneCharacters] = [
        `[[${linkTarget(ada.path)}]]`,
        `[[${linkTarget(ada.path)}|Ada]]`,
      ];
    });

    const repaired = await service.repairProject(project.rootPath);

    const frontmatter = await service.readManagedFrontmatter(scene.path);
    expect(frontmatter[FRONTMATTER_KEYS.pov]).toBe(`[[${linkTarget(ada.path)}|Ada]]`);
    expect(frontmatter[FRONTMATTER_KEYS.sceneCharacters]).toEqual([
      `[[${linkTarget(ada.path)}|Ada]]`,
    ]);
    expect(repaired.repaired).toContain(scene.path);
  });

  it("replaces a broken draft link with a collision-safe local draft", async () => {
    const project = await service.createProject({ name: "Broken draft" });
    const occupiedDraft = `${project.rootPath}/50_Manuscript/Draft.md`;
    fakeVault.delete(occupiedDraft);
    await fakeVault.seedFile(occupiedDraft, "Unmanaged notes that must survive");
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(project.projectFile)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.draft] = "[[External/Original.md]]";
      },
    );
    fakeVault.delete("External/Original.md");

    const repaired = await service.repairProject(project.rootPath);
    const replacement = `${project.rootPath}/50_Manuscript/Draft (2).md`;

    expect(repaired.project.links.draft).toBe(replacement);
    expect(fakeVault.getFileByPath(replacement)).not.toBeNull();
    expect(fakeVault.contents.get(occupiedDraft)).toBe("Unmanaged notes that must survive");
    expect(repaired.created).toContain(replacement);
    expect(repaired.repaired.filter((path) => path === project.projectFile)).toHaveLength(1);
  });

  // Obsidian rewrites the links it finds in a renamed note or folder, this
  // plugin's own included, and its rewrite carries no ".md" and may be shortened
  // to a bare file name. Renaming a project is enough to trigger it, so a stored
  // link that is no longer a Vault path is the ordinary case rather than a
  // damaged one, and the note it names is right where it always was.
  it("finds the draft through a link Obsidian rewrote without the file extension", async () => {
    const project = await service.createProject({ name: "Rewritten link" });
    const draftPath = `${project.rootPath}/50_Manuscript/Draft.md`;
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(project.projectFile)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.draft] =
          `[[${project.rootPath}/50_Manuscript/Draft]]`;
      },
    );

    const reloaded = await service.loadProject(project.projectFile);

    expect(reloaded.links.draft).toBe(draftPath);
    expect(reloaded.structureIssues).toEqual([]);
    expect(reloaded.artifacts[10]?.path).toBe(draftPath);
  });

  it("finds the draft through a link shortened to its file name", async () => {
    const project = await service.createProject({ name: "Shortened link" });
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(project.projectFile)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.draft] = "[[Draft]]";
      },
    );

    const reloaded = await service.loadProject(project.projectFile);

    // Still found, and still reported: a bare file name reaches the draft only
    // while nothing else in the Vault answers to it.
    expect(reloaded.links.draft).toBe(`${project.rootPath}/50_Manuscript/Draft.md`);
    expect(reloaded.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "incomplete-link",
        path: project.projectFile,
        names: ["50_Manuscript/Draft"],
        repairable: true,
      }),
    );

    await service.repairMissingStructureItem(
      project.projectFile,
      project.projectFile,
    );
    const repaired = await service.loadProject(project.projectFile);

    expect(
      (await service.readManagedFrontmatter(project.projectFile))[
        FRONTMATTER_KEYS.draft
      ],
    ).toBe(`[[${project.rootPath}/50_Manuscript/Draft|Draft]]`);
    expect(repaired.structureIssues).toEqual([]);
  });

  it("leaves a scene alone when Obsidian rewrote its links without the file extension", async () => {
    const project = await service.createProject({ name: "Rewritten cast" });
    const pov = await service.createCharacter(project, { name: "Ada", type: "major" });
    const supporting = await service.createCharacter(project, {
      name: "Bram",
      type: "supporting",
    });
    const scene = await service.createScene(project, {
      title: "Arrival",
      povPath: pov.path,
      characters: [pov.path, supporting.path],
    });
    const withoutExtension = (path: string): string =>
      `[[${path.replace(/\.md$/u, "")}]]`;
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(scene.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.pov] = withoutExtension(pov.path);
        frontmatter[FRONTMATTER_KEYS.sceneCharacters] = [
          withoutExtension(pov.path),
          withoutExtension(supporting.path),
        ];
      },
    );

    const reloaded = await service.loadProject(project.projectFile);

    expect(reloaded.structureIssues).toEqual([]);
  });

  it("puts the manuscript start back when the stored link leads nowhere", async () => {
    const project = await service.createProject({ name: "Lost link" });
    const draftPath = `${project.rootPath}/50_Manuscript/Draft.md`;
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(project.projectFile)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.draft] = "[[Nowhere]]";
      },
    );

    const reloaded = await service.loadProject(project.projectFile);

    // Nobody typed this link, so a stale one is not news. It goes back to the
    // note the manuscript begins at without asking, and a second draft beside
    // it would be the plugin losing the author's manuscript.
    expect(reloaded.links.draft).toBe(draftPath);
    expect(reloaded.structureIssues).toEqual([]);
    expect(
      (await service.readManagedFrontmatter(project.projectFile))[
        FRONTMATTER_KEYS.draft
      ],
    ).toBe(`[[${draftPath.replace(/\.md$/u, "")}|Draft]]`);
    expect(fakeVault.getFileByPath(`${project.rootPath}/50_Manuscript/Draft (2).md`)).toBeNull();
  });

  it("starts the manuscript wherever the author put it, under any name", async () => {
    const project = await service.createProject({ name: "Renamed" });
    const draftPath = `${project.rootPath}/50_Manuscript/Draft.md`;
    await service.manuscript.appendSegment(project, "Chapter Two");
    // The author renames the opening note and files it into a part folder, then
    // deletes nothing: this is the ordinary shape of a real manuscript.
    await service.repository.renameFile(
      draftPath,
      `${project.rootPath}/50_Manuscript/Part One/Chapter One.md`,
    );

    const reloaded = await service.loadProject(project.projectFile);

    expect(reloaded.structureIssues).toEqual([]);
    expect(
      (await service.manuscript.listSegments(reloaded)).map(
        (segment) => segment.title,
      ),
    ).toEqual(["Chapter One", "Chapter Two"]);
  });

  it("says a project has no manuscript only when it truly has none", async () => {
    const project = await service.createProject({ name: "Emptied" });
    const draftPath = `${project.rootPath}/50_Manuscript/Draft.md`;
    const second = await service.manuscript.appendSegment(
      project,
      "Chapter Two",
    );

    // One note gone out of two is not a project without a manuscript.
    await service.repository.trashFile(draftPath);
    const partial = await service.loadProject(project.projectFile);
    expect(partial.structureIssues).toEqual([]);
    expect(partial.links.draft).toBe(second);

    // Both gone is.
    await service.repository.trashFile(second);
    const empty = await service.loadProject(project.projectFile);
    expect(empty.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "missing-artifact",
        path: draftPath,
        expected: "draft",
        repairable: true,
      }),
    );

    const repaired = await service.repairMissingStructureItem(
      project.projectFile,
      draftPath,
    );
    expect(repaired.links.draft).toBe(draftPath);
    expect(repaired.structureIssues).toEqual([]);
  });

  it("reports missing artifact markers without changing the note", async () => {
    const project = await service.createProject({ name: "Repair summary" });
    const synopsisPath = `${project.rootPath}/30_Synopsis/31_Plot_Synopsis.md`;
    const synopsis = fakeVault.contents.get(synopsisPath) ?? "";
    fakeVault.contents.set(
      synopsisPath,
      synopsis.replace(/<!-- snowflake:section:plot-synopsis:start -->[\s\S]*?<!-- snowflake:section:plot-synopsis:end -->/u, "User synopsis"),
    );

    const before = fakeVault.contents.get(synopsisPath);
    const repaired = await service.repairProject(project.rootPath);

    expect(repaired.repaired).not.toContain(synopsisPath);
    expect(repaired.unchanged).not.toContain(synopsisPath);
    expect(repaired.conflicts.some((entry) => entry.path === synopsisPath)).toBe(true);
    expect(fakeVault.contents.get(synopsisPath)).toBe(before);
    expect(repaired.sectionResults).toContainEqual(expect.objectContaining({
      path: synopsisPath,
      sectionId: "plot-synopsis",
      status: "conflict",
      code: "missing",
    }));
    expect(
      repaired.sectionResults.find(
        (entry) => entry.path === synopsisPath && entry.sectionId === "plot-synopsis",
      )?.reason,
    ).toEqual(expect.any(String));
  });

  it("reports an invalid-schema artifact without changing it or aborting repair", async () => {
    const project = await service.createProject({ name: "Invalid child schema" });
    const summaryPath = await service.getArtifactPath(project, 1);
    expect(summaryPath).not.toBeNull();
    await fakeFileManager.processFrontMatter(fakeVault.getFileByPath(summaryPath!)!, (frontmatter) => {
      frontmatter[FRONTMATTER_KEYS.schema] = "invalid-version";
    });
    const before = fakeVault.contents.get(summaryPath!);

    const repaired = await service.repairProject(project.rootPath);

    expect(repaired.conflicts.some((conflict) => conflict.path === summaryPath)).toBe(true);
    expect(fakeVault.contents.get(summaryPath!)).toBe(before);
    expect(repaired.project.projectFile).toBe(project.projectFile);
  });

  it("creates, updates, and renames character notes by stable id", async () => {
    const project = await service.createProject({ name: "Characters" });
    const ada = await service.createCharacter(project, {
      name: "Ada",
      type: "major",
      goal: "Escape",
	  oneParagraphStoryline: "Ada escapes one trap and discovers a larger one.",
      characterSynopsis: "Ada tells the story.",
    });
    const grace = await service.createCharacter(project, "Grace", "supporting");
    expect(ada.path).toMatch(/20_Character\/Ada\.md$/u);
    expect(grace.path).toMatch(/20_Character\/Grace\.md$/u);

    const renamedPath = `${project.rootPath}/20_Character/Ada Lovelace.md`;
    fakeVault.rename(ada.path, renamedPath);
    const updated = await service.updateCharacter(project, ada.characterId, {
      expectedRevision: ada.revision,
      type: "minor",
      motivation: "Freedom",
	  oneParagraphStoryline: "Ada escapes, regroups, and chooses to return.",
      characterProfile: "A complete profile.",
    });
    expect(updated.path).toBe(renamedPath);
    expect(updated.motivation).toBe("Freedom");
    expect(updated.type).toBe("minor");
	expect(updated.oneParagraphStoryline).toBe("Ada escapes, regroups, and chooses to return.");
    expect(updated.characterProfile).toBe("A complete profile.");
    expect(updated.revision).not.toBe(ada.revision);
	const updatedRecord = await service.repository.readManaged(updated.path);
	expect(readMarkedSection(updatedRecord.content, "one-paragraph-storyline")).toBe(
	  "Ada escapes, regroups, and chooses to return.",
	);

    // Both notes keep the ranks createCharacter assigned, so they list in
    // creation order rather than by the renamed file name.
    expect((await service.listCharacters(project)).map((character) => character.characterId)).toEqual([
      ada.characterId,
      grace.characterId,
    ]);
  });

  it("creates character prose in one template write without follow-up section mutations", async () => {
    const project = await service.createProject({ name: "Atomic character create" });
    fakeVault.processCalls.length = 0;

    const character = await service.createCharacter(project, {
      name: "Ada",
      oneParagraphStoryline: "Ada follows the impossible map.",
      characterSynopsis: "Ada retells the story from her point of view.",
      characterProfile: "Ada keeps meticulous field notes.",
    });
    const content = fakeVault.contents.get(character.path) ?? "";

    expect(fakeVault.processCalls).not.toContain(character.path);
    expect(readMarkedSection(content, "one-paragraph-storyline")).toBe(
      "Ada follows the impossible map.",
    );
    expect(readMarkedSection(content, "character-synopsis")).toBe(
      "Ada retells the story from her point of view.",
    );
    expect(readMarkedSection(content, "character-profile")).toBe(
      "Ada keeps meticulous field notes.",
    );
  });

  it("does not partially save a character form when any managed boundary is damaged", async () => {
    const project = await service.createProject({ name: "Damaged character" });
    const created = await service.createCharacter(project, {
      name: "Ada",
      goal: "Escape",
      oneParagraphStoryline: "Original paragraph.",
    });
    const damaged = (fakeVault.contents.get(created.path) ?? "").replace(
      "<!-- snowflake:section:character-profile:start -->",
      "",
    );
    fakeVault.contents.set(created.path, damaged);
    const [character] = (await service.loadProject(project)).characters;
    const frontmatterWrites = fakeFileManager.frontmatterCalls.length;
    const processWrites = fakeVault.processCalls.length;

    await expect(
      service.updateCharacter(project, created.characterId, {
        expectedRevision: character!.revision,
        goal: "A goal that must not be partially saved",
        oneParagraphStoryline: "A paragraph that must not be partially saved.",
      }),
    ).rejects.toBeInstanceOf(UnsafeSectionError);

    expect(fakeVault.contents.get(created.path)).toBe(damaged);
    expect(fakeFileManager.frontmatterCalls).toHaveLength(frontmatterWrites);
    expect(fakeVault.processCalls).toHaveLength(processWrites);
  });

  it("rolls character prose back when the frontmatter phase fails", async () => {
    const project = await service.createProject({ name: "Character rollback" });
    const character = await service.createCharacter(project, {
      name: "Ada",
      goal: "Original goal",
      oneParagraphStoryline: "Original paragraph.",
    });
    const before = fakeVault.contents.get(character.path) ?? "";
    fakeFileManager.failNextFrontmatterPath = character.path;

    await expect(
      service.updateCharacter(project, character.characterId, {
        expectedRevision: character.revision,
        goal: "New goal",
        oneParagraphStoryline: "New paragraph.",
      }),
    ).rejects.toThrow("Simulated frontmatter failure");

    expect(fakeVault.contents.get(character.path)).toBe(before);
  });

  it("preserves the minor character type through creation and loading", async () => {
    const project = await service.createProject({ name: "Minor Characters" });
    const created = await service.createCharacter(project, {
      name: "Courier",
      type: "minor",
    });

    expect(created.type).toBe("minor");
    const [reloaded] = await service.listCharacters(project);
    expect(reloaded?.type).toBe("minor");
    expect(reloaded?.revision).toBe(created.revision);
  });

  it("persists character drag order and normally rewrites only the moved rank", async () => {
    const project = await service.createProject({ name: "Character order" });
    const first = await service.createCharacter(project, { name: "First" });
    const second = await service.createCharacter(project, { name: "Second" });
    const third = await service.createCharacter(project, { name: "Third" });
    fakeFileManager.frontmatterCalls.length = 0;

    const reordered = await service.reorderCharacter(project, third.characterId, 1);

    expect(reordered.map((character) => character.name)).toEqual([
      "First",
      "Third",
      "Second",
    ]);
    expect(fakeFileManager.frontmatterCalls).toEqual([third.path]);
    expect(first.rank).toBeLessThan(reordered[1]!.rank);
    expect(reordered[1]!.rank).toBeLessThan(second.rank);
  });

  it("blocks ambiguous duplicate stable ids until repair assigns new ids", async () => {
    const project = await service.createProject({ name: "Duplicate ids" });
    const first = await service.createCharacter(project, { name: "First" });
    const second = await service.createCharacter(project, { name: "Second" });
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(second.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.characterId] = first.characterId;
      },
    );

    await expect(service.loadProject(project)).rejects.toBeInstanceOf(
      InvalidManagedDocumentError,
    );
    await expect(
      service.updateCharacter(project, first.characterId, {
        expectedRevision: first.revision,
        goal: "Must not choose an arbitrary duplicate",
      }),
    ).rejects.toBeInstanceOf(InvalidManagedDocumentError);

    const repaired = await service.repairProject(project.projectFile);
    expect(
      new Set(repaired.project.characters.map((character) => character.characterId)).size,
    ).toBe(2);
  });

  it("rejects a stale character edit without overwriting external Markdown changes", async () => {
    const project = await service.createProject({ name: "Character Concurrency" });
    const character = await service.createCharacter(project, {
      name: "Ada",
      goal: "Escape",
    });
    const openedRevision = character.revision;
    const beforeExternalEdit = fakeVault.contents.get(character.path) ?? "";
    const externalContent = `${beforeExternalEdit}\nExternal appendix written in Obsidian.\n`;
    fakeVault.contents.set(character.path, externalContent);
    const frontmatterWrites = fakeFileManager.frontmatterCalls.length;
    const contentWrites = fakeVault.processCalls.length;

    await expect(
      service.updateCharacter(project, character.characterId, {
        expectedRevision: openedRevision,
        goal: "Overwrite the external edit",
      }),
    ).rejects.toBeInstanceOf(ConcurrentChangeError);

    expect(fakeVault.contents.get(character.path)).toBe(externalContent);
    expect(fakeFileManager.frontmatterCalls).toHaveLength(frontmatterWrites);
    expect(fakeVault.processCalls).toHaveLength(contentWrites);
  });

  it("creates scenes, stores links, and normally rewrites only the moved rank", async () => {
    const project = await service.createProject({ name: "Scenes" });
    // A scene reports the character its link reaches, so there has to be one.
    const ada = await service.createCharacter(project, { name: "Ada", type: "major" });
    const first = await service.createScene(project, { title: "First", conflict: "One" });
	expect(first.povPath).toBe(SCENE_POV_OMNISCIENT);
    const second = await service.createScene(project, {
      title: "Second",
      povPath: ada.path,
      planning: "Plan the reversal.",
    });
    const updatedSecond = await service.updateScene(project, second.sceneId, {
      expectedRevision: second.revision,
      planning: "Plan the reversal and its consequences.",
    });
    expect(updatedSecond.planning).toBe("Plan the reversal and its consequences.");
    expect(updatedSecond.revision).not.toBe(second.revision);
    const third = await service.createScene(project, "Third");
    fakeFileManager.frontmatterCalls.length = 0;

    const reordered = await service.reorderScene(project, third.sceneId, 1);
    expect(reordered.map((scene) => scene.title)).toEqual(["First", "Third", "Second"]);
    expect(fakeFileManager.frontmatterCalls).toEqual([third.path]);
    expect(reordered[2]?.povPath).toBe(ada.path);
    expect(reordered[2]?.planning).toBe("Plan the reversal and its consequences.");
    expect(first.rank).toBeLessThan(reordered[1]!.rank);
  });

  it("persists a reordered scene list when the notes stored no rank", async () => {
    const project = await service.createProject({ name: "Rankless scenes" });
    const scenes = [
      await service.createScene(project, "First"),
      await service.createScene(project, "Second"),
      await service.createScene(project, "Third"),
    ];
    for (const scene of scenes) {
      await fakeFileManager.processFrontMatter(
        fakeVault.getFileByPath(scene.path)!,
        (frontmatter) => {
          delete frontmatter[FRONTMATTER_KEYS.rank];
        },
      );
    }
    expect((await service.listScenes(project)).every((scene) => scene.hasStoredRank)).toBe(
      false,
    );

    const reordered = await service.reorderScene(project, scenes[2]!.sceneId, 0);

    expect(reordered[0]?.sceneId).toBe(scenes[2]!.sceneId);
    // Every note is written, including any whose computed rank equals the
    // fallback it was displaying: without a stored rank the new order would
    // not survive the next load.
    expect(reordered.every((scene) => scene.hasStoredRank)).toBe(true);
    expect((await service.listScenes(project)).map((scene) => scene.title)).toEqual(
      reordered.map((scene) => scene.title),
    );
  });

  it.each(["rankless", "rebalance"] as const)("reports every successful scene rank revision during %s reordering", async (kind) => {
    const project = await service.createProject({ name: "Tracked scene order" });
    const scenes = [
      await service.createScene(project, "First"),
      await service.createScene(project, "Second"),
      await service.createScene(project, "Third"),
    ];
    for (const [index, scene] of scenes.entries()) {
      await fakeFileManager.processFrontMatter(fakeVault.getFileByPath(scene.path)!, (frontmatter) => {
        if (kind === "rankless") delete frontmatter[FRONTMATTER_KEYS.rank];
        else frontmatter[FRONTMATTER_KEYS.rank] = index + 1;
      });
    }
    // Rankless ties are ordered by generated id, so choose a real move from
    // the current order rather than assuming the notes kept creation order.
    const [first, second, third] = await service.listScenes(project);
    const before = new Map(scenes.map((scene) => [scene.sceneId, fakeVault.contents.get(scene.path)!]));
    const paths = new Map(scenes.map((scene) => [scene.sceneId, scene.path]));
    const changes: RankRevisionChange[] = [];
    fakeVault.processCalls.length = 0;
    fakeFileManager.frontmatterCalls.length = 0;

    const reordered = await service.reorderScene(project, third!.sceneId, 1, (change) => {
      changes.push(change);
      // Each successful write must be published before the next one starts.
      expect(fakeVault.processCalls).toEqual(changes.map((entry) => paths.get(entry.id)));
      expect(change).toEqual({
        id: change.id,
        before: fingerprint(before.get(change.id)),
        after: fingerprint(fakeVault.contents.get(paths.get(change.id)!)),
      });
    });

    expect(reordered.map((scene) => scene.sceneId)).toEqual([
      first!.sceneId, third!.sceneId, second!.sceneId,
    ]);
    expect(changes.map((change) => change.id)).toEqual(reordered.map((scene) => scene.sceneId));
    for (const scene of reordered) {
      expect(scene.hasStoredRank).toBe(true);
      expect(scene.revision).toBe(changes.find((change) => change.id === scene.sceneId)?.after);
      expect(parseMarkdownFrontmatter(fakeVault.contents.get(scene.path)!).body).toBe(
        parseMarkdownFrontmatter(before.get(scene.sceneId)!).body,
      );
    }
    expect(fakeFileManager.frontmatterCalls).toEqual([]);
  });

  it("retains successful rank revision notifications when a later scene write fails", async () => {
    const project = await service.createProject({ name: "Partial scene order" });
    const scenes = [
      await service.createScene(project, "First"),
      await service.createScene(project, "Second"),
      await service.createScene(project, "Third"),
    ];
    for (const scene of scenes) {
      await fakeFileManager.processFrontMatter(fakeVault.getFileByPath(scene.path)!, (frontmatter) => {
        delete frontmatter[FRONTMATTER_KEYS.rank];
      });
    }
    const [first, second, third] = await service.listScenes(project);
    const before = new Map(scenes.map((scene) => [scene.path, fakeVault.contents.get(scene.path)!]));
    const changes: RankRevisionChange[] = [];
    fakeVault.processCalls.length = 0;
    fakeVault.failNextProcessPath = first!.path;

    await expect(service.reorderScene(project, third!.sceneId, 0, (change) => {
      changes.push(change);
    })).rejects.toThrow("Simulated process failure");

    expect(changes).toEqual([{
      id: third!.sceneId,
      before: fingerprint(before.get(third!.path)),
      after: fingerprint(fakeVault.contents.get(third!.path)),
    }]);
    expect(changes[0]!.after).not.toBe(changes[0]!.before);
    expect(fakeVault.processCalls).toEqual([third!.path]);
    expect(fakeVault.contents.get(first!.path)).toBe(before.get(first!.path));
    expect(fakeVault.contents.get(second!.path)).toBe(before.get(second!.path));
  });

  it("reports the revisions a character or an entity rank write moves, as it does a scene's", async () => {
    const project = await service.createProject({ name: "Member rank revisions" });
    const characters = [
      await service.createCharacter(project, { name: "Ada" }),
      await service.createCharacter(project, { name: "Lin" }),
      await service.createCharacter(project, { name: "Mo" }),
    ];
    const entities = [
      await service.createEntity(project, { kind: "location", name: "Harbour" }),
      await service.createEntity(project, { kind: "location", name: "Market" }),
    ];
    const before = new Map(
      [...characters, ...entities].map((member) => [member.path, fakeVault.contents.get(member.path)!]),
    );
    const changes: RankRevisionChange[] = [];
    const reordered = await service.reorderCharacter(project, characters[2]!.characterId, 0, (change) => {
      changes.push(change);
    });
    expect(reordered.map((character) => character.name)).toEqual(["Mo", "Ada", "Lin"]);
    expect(changes.map((change) => change.id).sort()).toEqual(
      reordered.filter((character) => fakeVault.contents.get(character.path) !== before.get(character.path))
        .map((character) => character.characterId).sort(),
    );
    for (const change of changes) {
      const character = reordered.find((candidate) => candidate.characterId === change.id)!;
      expect(change.before).toBe(fingerprint(before.get(character.path)));
      expect(change.after).toBe(character.revision);
      expect(change.after).not.toBe(change.before);
    }

    const entityChanges: RankRevisionChange[] = [];
    const places = await service.reorderEntity(project, "location", entities[1]!.entityId, 0, (change) => {
      entityChanges.push(change);
    });
    expect(places.map((entity) => entity.name)).toEqual(["Market", "Harbour"]);
    expect(entityChanges.length).toBeGreaterThan(0);
    for (const change of entityChanges) {
      const entity = places.find((candidate) => candidate.entityId === change.id)!;
      expect(change.before).toBe(fingerprint(before.get(entity.path)));
      expect(change.after).toBe(entity.revision);
    }
  });

  it("stores and updates the complete Step 8 scene form", async () => {
    const project = await service.createProject({ name: "Scene Details" });
    const ada = await service.createCharacter(project, { name: "Ada", type: "major" });
    const lin = await service.createCharacter(project, { name: "Lin", type: "major" });
    const scene = await service.createScene(project, {
      title: "Midnight meeting",
      times: ["Midnight"],
      locations: ["Old station"],
      characters: [ada.path, lin.path],
      conflict: "Ada must choose whom to trust.",
      povPath: ada.path,
      events: "A coded message arrives and the lights go out.",
    });

    expect(scene.times).toEqual(["Midnight"]);
    expect(scene.locations).toEqual(["Old station"]);
    expect(scene.characters).toEqual([ada.path, lin.path]);
    const sceneFrontmatter = parseMarkdownFrontmatter(
      fakeVault.contents.get(scene.path) ?? "",
    ).frontmatter;
    expect(sceneFrontmatter[FRONTMATTER_KEYS.sceneCharacters]).toEqual([
      `[[${linkTarget(ada.path)}|Ada]]`,
      `[[${linkTarget(lin.path)}|Lin]]`,
    ]);
    expect(sceneFrontmatter[FRONTMATTER_KEYS.pov]).toBe(
      `[[${linkTarget(ada.path)}|Ada]]`,
    );
    expect(scene.conflict).toBe("Ada must choose whom to trust.");
    expect(scene.povPath).toBe(ada.path);
    expect(scene.events).toBe("A coded message arrives and the lights go out.");
    expect(sceneFrontmatter[FRONTMATTER_KEYS.conflict]).toBe(
      "Ada must choose whom to trust.",
    );
    expect(
      readMarkedSection(fakeVault.contents.get(scene.path) ?? "", "scene-conflict"),
    ).toBeNull();
    expect(readMarkedSection(fakeVault.contents.get(scene.path) ?? "", "scene-events")).toBe(
      "A coded message arrives and the lights go out.",
    );

    const updated = await service.updateScene(project, scene.sceneId, {
      expectedRevision: scene.revision,
      conflict: "Ada must escape before dawn.",
      events: "The final train arrives without a driver.",
		povPath: SCENE_POV_MULTIPLE,
    });
    expect(updated.conflict).toBe("Ada must escape before dawn.");
    expect(updated.events).toBe("The final train arrives without a driver.");
	expect(updated.povPath).toBe(SCENE_POV_MULTIPLE);
	expect(
		parseMarkdownFrontmatter(fakeVault.contents.get(scene.path) ?? "").frontmatter[
			FRONTMATTER_KEYS.pov
		],
	).toBe(SCENE_POV_MULTIPLE);
    expect((await service.listScenes(project)).map((candidate) => candidate.sceneId)).toEqual([
      scene.sceneId,
    ]);
  });

  it("keeps a scene's link to a character who is gone as the scene holds it, when the scene is changed", async () => {
    const project = await service.createProject({ name: "Gone names" });
    const ada = await service.createCharacter(project, { name: "Ada: Reborn", type: "major" });
    const ben = await service.createCharacter(project, { name: "Ben", type: "minor" });
    const made = await service.createScene(project, {
      title: "Arrival",
      povPath: ada.path,
      characters: [ada.path, ben.path],
    });
    const shown = `[[${linkTarget(ada.path)}|Ada: Reborn]]`;
    // Deleted in Obsidian's own file explorer. The scene still names her, and
    // its link is all that says what she was called: her file's name could
    // not spell it.
    fakeVault.delete(ada.path);
    const scene = (await service.listScenes(project)).find(
      (candidate) => candidate.sceneId === made.sceneId,
    )!;
    expect(scene.povPath).toBe(linkTarget(ada.path));
    expect(scene.characters).toEqual([linkTarget(ada.path), ben.path]);

    const updated = await service.updateScene(project, scene.sceneId, {
      expectedRevision: scene.revision,
      conflict: "Nobody meets the train.",
      povPath: scene.povPath,
      characters: [ben.path, linkTarget(ada.path)],
    });

    expect(updated.conflict).toBe("Nobody meets the train.");
    expect(updated.povPath).toBe(linkTarget(ada.path));
    const frontmatter = await service.readManagedFrontmatter(scene.path);
    expect(frontmatter[FRONTMATTER_KEYS.pov]).toBe(shown);
    expect(frontmatter[FRONTMATTER_KEYS.sceneCharacters]).toEqual([
      `[[${linkTarget(ben.path)}|Ben]]`,
      shown,
    ]);
  });

  it("shows a character who is gone by the name the scene's link shows, in the scene's own overview", async () => {
    const project = await service.createProject({ name: "Gone overview" });
    const ada = await service.createCharacter(project, { name: "Ada: Reborn", type: "major" });
    const ben = await service.createCharacter(project, { name: "Ben", type: "minor" });
    const made = await service.createScene(project, {
      title: "Arrival",
      povPath: ada.path,
      characters: [ada.path, ben.path],
    });
    const shown = `[[${linkTarget(ada.path)}|Ada: Reborn]]`;
    const overview = (): string =>
      readMarkedSection(fakeVault.contents.get(made.path) ?? "", "scene-fields") ?? "";
    expect(overview().split(shown)).toHaveLength(3);
    fakeVault.delete(ada.path);

    const loaded = await service.loadProject(project.projectFile);
    const scene = loaded.scenes.find((candidate) => candidate.sceneId === made.sceneId)!;
    // The record keeps the name each link shows, by the path the scene is
    // read as naming: the note's own while it stands, the link's once it is
    // gone.
    expect(scene.castNames).toEqual({
      [linkTarget(ada.path)]: "Ada: Reborn",
      [ben.path]: "Ben",
    });
    // The overview already says what the links say, so nothing is brought level.
    expect(await service.reconcileMemberFieldsBlock(loaded, scene.path)).toBe(false);

    await service.updateScene(project, scene.sceneId, {
      expectedRevision: scene.revision,
      conflict: "Nobody meets the train.",
    });
    expect(overview()).toContain("Nobody meets the train.");
    expect(overview().split(shown)).toHaveLength(3);
    expect(overview()).not.toContain("|Ada- Reborn]]");
  });

  it("names a character who is gone by the file where the scene's link shows no name", async () => {
    const project = await service.createProject({ name: "Bare links" });
    const made = await service.createScene(project, { title: "Arrival" });
    const raw = fakeVault.contents.get(made.path) ?? "";
    const bare = `[[${project.rootPath}/20_Character/Ghost]]`;
    // Typed by hand: one link with no name of its own, and one with only spaces for a name.
    const edited = raw
      .replace('"snowflake-pov": "omniscient"', `"snowflake-pov": "${bare}"`)
      .replace(
        '"snowflake-scene-characters": []',
        `"snowflake-scene-characters": ["${bare}", "[[${project.rootPath}/20_Character/Shade|  ]]"]`,
      );
    expect(edited).not.toBe(raw);
    fakeVault.contents.set(made.path, edited);

    const scene = (await service.loadProject(project.projectFile)).scenes[0]!;
    expect(scene.povPath).toBe(`${project.rootPath}/20_Character/Ghost`);
    expect(scene.castNames).toBeUndefined();
    await service.updateScene(project, scene.sceneId, {
      expectedRevision: scene.revision,
      conflict: "Who is there?",
    });
    const overview = readMarkedSection(fakeVault.contents.get(made.path) ?? "", "scene-fields");
    expect(overview).toContain(`[[${project.rootPath}/20_Character/Ghost|Ghost]]`);
    expect(overview).toContain(`[[${project.rootPath}/20_Character/Shade|Shade]]`);
  });

  it("reads a legacy scene conflict from its section until the property exists", async () => {
    const project = await service.createProject({ name: "Legacy conflict" });
    const created = await service.createScene(project, {
      title: "Old shape",
      conflict: "Written by the property",
    });
    reshapeToLegacyScene(fakeVault, created.path, "The bridge is out.");

    const [legacy] = (await service.loadProject(project)).scenes;
    expect(legacy!.conflict).toBe("The bridge is out.");
    // The old shape is a state of the note, not damage: nothing blocks it.
    expect(legacy!.sectionHealth.issues).toEqual([]);

    const updated = await service.updateScene(project, legacy!.sceneId, {
      expectedRevision: legacy!.revision,
      conflict: "The bridge is rebuilt.",
    });
    expect(updated.conflict).toBe("The bridge is rebuilt.");
    const afterEdit = fakeVault.contents.get(created.path) ?? "";
    expect(
      parseMarkdownFrontmatter(afterEdit).frontmatter[FRONTMATTER_KEYS.conflict],
    ).toBe("The bridge is rebuilt.");
    // Until the migration removes it, the legacy section keeps saying what
    // the property says, so the note never shows yesterday's conflict.
    expect(readMarkedSection(afterEdit, "scene-conflict")).toBe(
      "The bridge is rebuilt.",
    );
  });

  it("lets an empty conflict property override a leftover legacy section", async () => {
    const project = await service.createProject({ name: "Emptied conflict" });
    const created = await service.createScene(project, {
      title: "Cleared",
      conflict: "To be cleared",
    });
    reshapeToLegacyScene(fakeVault, created.path, "Stale section text");
    const raw = fakeVault.contents.get(created.path) ?? "";
    const parts = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/u.exec(raw);
    const frontmatter = JSON.parse(parts![1]!) as Record<string, unknown>;
    frontmatter[FRONTMATTER_KEYS.conflict] = "";
    fakeVault.contents.set(
      created.path,
      `---\n${JSON.stringify(frontmatter, null, 2)}\n---\n${parts![2]!}`,
    );

    const [scene] = (await service.loadProject(project)).scenes;
    expect(scene!.conflict).toBe("");
  });

  it("writes the localized fields block into new notes and refreshes it on edit", async () => {
    const project = await service.createProject({ name: "Block life" });
    const character = await service.createCharacter(project, {
      name: "Ada",
      type: "major",
      motivation: "Belong somewhere.",
    });
    const created = fakeVault.contents.get(character.path) ?? "";
    const block = readMarkedSection(created, "character-fields");
    expect(block).toContain("> [!info] Character overview");
    expect(block).toContain("20_Character/21_Category/Major/Major|Major]]");
    expect(block).toContain("> **Motivation**: Belong somewhere.");

    const updated = await service.updateCharacter(project, character.characterId, {
      expectedRevision: character.revision,
      motivation: "Lead the fleet.",
      type: "supporting",
    });
    const after = readMarkedSection(
      fakeVault.contents.get(updated.path) ?? "",
      "character-fields",
    );
    expect(after).toContain("21_Category/Supporting/Supporting|Supporting]]");
    expect(after).toContain("> **Motivation**: Lead the fleet.");
    expect(after).not.toContain("Belong somewhere.");
  });

  it("gives a character from before the block its fields block on the first edit", async () => {
    const project = await service.createProject({ name: "Block by edit" });
    const character = await service.createCharacter(project, {
      name: "Ada",
      type: "minor",
    });
    const raw = fakeVault.contents.get(character.path) ?? "";
    fakeVault.contents.set(character.path, stripSection(raw, "character-fields"));

    const [legacy] = (await service.loadProject(project)).characters;
    expect(legacy!.sectionHealth.issues).toEqual([]);

    const updated = await service.updateCharacter(project, legacy!.characterId, {
      expectedRevision: legacy!.revision,
      goal: "Cross the sea.",
    });
    const content = fakeVault.contents.get(updated.path) ?? "";
    const block = readMarkedSection(content, "character-fields");
    expect(block).toContain("> **Goal**: Cross the sea.");
    expect(content.indexOf("snowflake:section:character-fields:end")).toBeLessThan(
      content.indexOf("## Step 3"),
    );
  });

  it("keeps the scene block naming the point of view and the conflict", async () => {
    const project = await service.createProject({ name: "Scene block" });
    const ada = await service.createCharacter(project, { name: "Ada", type: "major" });
    const scene = await service.createScene(project, {
      title: "Arrival",
      povPath: ada.path,
      conflict: "The tide turns.",
      characters: [ada.path],
    });
    const block = readMarkedSection(
      fakeVault.contents.get(scene.path) ?? "",
      "scene-fields",
    );
    expect(block).toContain(
      `> **Point-of-view character**: [[${linkTarget(ada.path)}|Ada]]`,
    );
    expect(block).toContain("> **Conflict**: The tide turns.");
    expect(block).toContain(`> **Characters**: [[${linkTarget(ada.path)}|Ada]]`);

    const updated = await service.updateScene(project, scene.sceneId, {
      expectedRevision: scene.revision,
      povPath: SCENE_POV_OMNISCIENT,
      conflict: "The tide waits.",
    });
    const after = readMarkedSection(
      fakeVault.contents.get(updated.path) ?? "",
      "scene-fields",
    );
    expect(after).toContain("> **Point-of-view character**: Omniscient");
    expect(after).toContain("> **Conflict**: The tide waits.");
  });

  it("migrates a project's legacy notes in one pass and reports the counts", async () => {
    const project = await service.createProject({ name: "Bulk migration" });
    const ada = await service.createCharacter(project, {
      name: "Ada",
      type: "major",
      goal: "Hold.",
    });
    const scene = await service.createScene(project, {
      title: "Arrival",
      conflict: "The gate is shut.",
      povPath: ada.path,
    });
    const characterRaw = fakeVault.contents.get(ada.path) ?? "";
    fakeVault.contents.set(
      ada.path,
      stripSection(characterRaw, "character-fields"),
    );
    reshapeToLegacyScene(fakeVault, scene.path, "The gate is shut.");

    const before = await service.loadProject(project);
    expect(before.characters[0]!.unmigrated).toBe(true);
    expect(before.scenes[0]!.unmigrated).toBe(true);

    const result = await service.migrateMemberNotes(project.projectFile);
    expect(result).toEqual({ migrated: 2, skipped: 0, created: [] });

    const characterContent = fakeVault.contents.get(ada.path) ?? "";
    expect(
      readMarkedSection(characterContent, "character-fields"),
    ).toContain("> **Goal**: Hold.");

    const sceneContent = fakeVault.contents.get(scene.path) ?? "";
    expect(readMarkedSection(sceneContent, "scene-fields")).toContain(
      "> **Conflict**: The gate is shut.",
    );
    expect(sceneContent).not.toContain("snowflake:section:scene-conflict");
    expect(sceneContent).not.toContain("## Step 8 · Conflict");
    expect(
      parseMarkdownFrontmatter(sceneContent).frontmatter[
        FRONTMATTER_KEYS.conflict
      ],
    ).toBe("The gate is shut.");
    expect(
      sceneContent.indexOf("snowflake:section:scene-fields:end"),
    ).toBeLessThan(sceneContent.indexOf("## Step 8 · Specific Events"));

    const after = await service.loadProject(project);
    expect(after.characters[0]!.unmigrated).toBe(false);
    expect(after.scenes[0]!.unmigrated).toBe(false);
    expect(await service.migrateMemberNotes(project.projectFile)).toEqual({
      migrated: 0,
      skipped: 0,
      created: [],
    });
  });

  it("skips a note whose block markers are damaged and migrates the rest", async () => {
    const project = await service.createProject({ name: "Damaged skip" });
    const ada = await service.createCharacter(project, { name: "Ada", type: "major" });
    const bea = await service.createCharacter(project, { name: "Bea", type: "minor" });
    const adaRaw = fakeVault.contents.get(ada.path) ?? "";
    const beaRaw = fakeVault.contents.get(bea.path) ?? "";
    fakeVault.contents.set(ada.path, stripSection(adaRaw, "character-fields"));
    fakeVault.contents.set(
      bea.path,
      `${stripSection(beaRaw, "character-fields")}\n<!-- snowflake:section:character-fields:start -->\n`,
    );

    const result = await service.migrateMemberNotes(project.projectFile);
    expect(result).toEqual({ migrated: 1, skipped: 1, created: [] });
    expect(
      readMarkedSection(
        fakeVault.contents.get(ada.path) ?? "",
        "character-fields",
      ),
    ).not.toBeNull();
    expect(
      readMarkedSection(
        fakeVault.contents.get(bea.path) ?? "",
        "character-fields",
      ),
    ).toBeNull();
  });

  it("reports an unreadable character role and never invents or deletes one", async () => {
    const project = await service.createProject({ name: "Role intent" });
    const ada = await service.createCharacter(project, { name: "Ada" });
    const noor = await service.createCharacter(project, { name: "Noor" });
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(ada.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.characterType] = "protagonist";
      },
    );

    // The value is the author's role in a spelling the plugin cannot follow:
    // named for the author, and never guessed at by a repair.
    const damaged = await service.loadProject(project.projectFile);
    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "invalid-artifact-metadata",
        path: ada.path,
        repairable: false,
      }),
    );

    await service.repairProject(project.rootPath);
    expect(
      (await service.readManagedFrontmatter(ada.path))[
        FRONTMATTER_KEYS.characterType
      ],
    ).toBe("protagonist");
    expect(await service.readManagedFrontmatter(noor.path)).not.toHaveProperty(
      FRONTMATTER_KEYS.characterType,
    );

    // The migration deletes the legacy key as it converts, so a value it
    // cannot convert is a note it does not touch.
    const counts = await service.migrateMemberNotes(project.projectFile);
    expect(counts.skipped).toBeGreaterThanOrEqual(1);
    expect(
      (await service.readManagedFrontmatter(ada.path))[
        FRONTMATTER_KEYS.characterType
      ],
    ).toBe("protagonist");
  });

  it("leaves a dangling namesake of another kind out of a rename sweep", async () => {
    const project = await service.createProject({ name: "Namesakes" });
    const scene = await service.createScene(project, "Cold Night");
    // A hand-typed time entry whose note is gone: dangling words. A character
    // called the same word is about to be renamed, and the sweep must not
    // read the scene's time as that character.
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(scene.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.sceneTime] = ["[[Winter]]"];
      },
    );
    const winter = await service.createCharacter(project, "Winter");
    await service.updateCharacter(project, winter.characterId, {
      expectedRevision: winter.revision,
      name: "Spring",
    });
    expect(
      (await service.readManagedFrontmatter(scene.path))[
        FRONTMATTER_KEYS.sceneTime
      ],
    ).toEqual(["[[Winter]]"]);
  });

  it("does not report a node folder renamed only in case", async () => {
    const project = await service.createProject({ name: "Case fold" });
    const ada = await service.createCharacter(project, {
      name: "Ada",
      type: "major",
    });
    const categoryRoot = `${project.rootPath}/20_Character/21_Category`;
    // An explorer rename that changes only the case. Links resolve to the
    // folder either way, so nothing is missing -- and nothing for a repair
    // to endlessly report success over without mending.
    fakeVault.rename(`${categoryRoot}/Major`, `${categoryRoot}/major`);
    const loaded = await service.loadProject(project.projectFile);
    expect(
      loaded.structureIssues
        .filter((issue) => issue.path === ada.path)
        .map((issue) => issue.code),
    ).not.toContain("unresolved-definition-link");
  });

  it("recovers the project id from the votes of every managed subtree", async () => {
    const project = await service.createProject({ name: "Voting" });
    for (const name of ["Dawn", "Dusk", "Noon"]) {
      await service.createEntity(project, {
        kind: "time",
        name,
        timeKind: "point",
      });
    }
    const imposter = `${project.id.slice(0, -4)}ffff`;
    for (const file of service.repository.listDirectFiles(
      `${project.rootPath}/10_Summary`,
    )) {
      await fakeFileManager.processFrontMatter(
        fakeVault.getFileByPath(file.path)!,
        (frontmatter) => {
          frontmatter[FRONTMATTER_KEYS.projectId] = imposter;
        },
      );
    }
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(project.projectFile)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.projectId] = "   ";
      },
    );

    // The worldbuilding notes and the definition `_self` notes below them
    // vote too, and outvote the tampered summaries: the id comes back rather
    // than being minted fresh or recovered as the imposter's.
    const repaired = await service.repairProject(project.rootPath);
    expect(repaired.project.id).toBe(project.id);
  });

  it("reconciles a drifted block and follows a property edited outside the forms", async () => {
    const project = await service.createProject({ name: "Reconcile" });
    const character = await service.createCharacter(project, {
      name: "Ada",
      type: "major",
      goal: "Hold the line.",
    });
    const content = fakeVault.contents.get(character.path) ?? "";
    const tampered = content.replace(
      "> **Goal**: Hold the line.",
      "> **Goal**: Something typed into the block",
    );
    expect(tampered).not.toBe(content);
    fakeVault.contents.set(character.path, tampered);

    let snapshot = await service.loadProject(project);
    expect(
      await service.reconcileMemberFieldsBlock(snapshot, character.path),
    ).toBe(true);
    expect(
      readMarkedSection(
        fakeVault.contents.get(character.path) ?? "",
        "character-fields",
      ),
    ).toContain("> **Goal**: Hold the line.");

    snapshot = await service.loadProject(project);
    expect(
      await service.reconcileMemberFieldsBlock(snapshot, character.path),
    ).toBe(false);

    await service.repository.updateFrontmatter(character.path, {
      [FRONTMATTER_KEYS.goal]: "Cross the sea.",
    });
    snapshot = await service.loadProject(project);
    expect(
      await service.reconcileMemberFieldsBlock(snapshot, character.path),
    ).toBe(true);
    expect(
      readMarkedSection(
        fakeVault.contents.get(character.path) ?? "",
        "character-fields",
      ),
    ).toContain("> **Goal**: Cross the sea.");
  });

  it("creates all scene prose in the initial template and rejects a partially damaged form", async () => {
    const project = await service.createProject({ name: "Atomic scene" });
    fakeVault.processCalls.length = 0;
    const created = await service.createScene(project, {
      title: "Arrival",
      conflict: "Ada cannot enter the city.",
      events: "The gate closes.",
      planning: "Reveal the forged pass.",
    });
    const original = fakeVault.contents.get(created.path) ?? "";
    expect(fakeVault.processCalls).not.toContain(created.path);
    expect(readMarkedSection(original, "scene-conflict")).toBeNull();
    expect(
      parseMarkdownFrontmatter(original).frontmatter[FRONTMATTER_KEYS.conflict],
    ).toBe("Ada cannot enter the city.");
    expect(readMarkedSection(original, "scene-events")).toBe("The gate closes.");
    expect(readMarkedSection(original, "scene-planning")).toBe(
      "Reveal the forged pass.",
    );

    const damaged = original.replace(
      "<!-- snowflake:section:scene-planning:end -->",
      "",
    );
    fakeVault.contents.set(created.path, damaged);
    const [scene] = (await service.loadProject(project)).scenes;
    const frontmatterWrites = fakeFileManager.frontmatterCalls.length;
    const processWrites = fakeVault.processCalls.length;
    await expect(
      service.updateScene(project, created.sceneId, {
        expectedRevision: scene!.revision,
        locations: ["Must not be saved"],
        events: "Must not be saved",
      }),
    ).rejects.toBeInstanceOf(UnsafeSectionError);
    expect(fakeVault.contents.get(created.path)).toBe(damaged);
    expect(fakeFileManager.frontmatterCalls).toHaveLength(frontmatterWrites);
    expect(fakeVault.processCalls).toHaveLength(processWrites);
  });

  it("rejects a stale scene edit without overwriting external frontmatter changes", async () => {
    const project = await service.createProject({ name: "Scene Concurrency" });
    const scene = await service.createScene(project, {
      title: "Arrival",
      times: ["At dawn"],
    });
    const openedRevision = scene.revision;
    const beforeExternalEdit = fakeVault.contents.get(scene.path) ?? "";
    // The time is a list of notes now, so the outside edit changes an entry.
    const externalContent = beforeExternalEdit.replace(
      '"At dawn"',
      '"Changed directly in Markdown"',
    );
    expect(externalContent).not.toBe(beforeExternalEdit);
    fakeVault.contents.set(scene.path, externalContent);
    const frontmatterWrites = fakeFileManager.frontmatterCalls.length;
    const contentWrites = fakeVault.processCalls.length;

    await expect(
      service.updateScene(project, scene.sceneId, {
        expectedRevision: openedRevision,
        locations: ["Stale location"],
      }),
    ).rejects.toMatchObject({
      code: "concurrent-change",
      path: scene.path,
      expectedRevision: openedRevision,
    });

    expect(fakeVault.contents.get(scene.path)).toBe(externalContent);
    expect(fakeFileManager.frontmatterCalls).toHaveLength(frontmatterWrites);
    expect(fakeVault.processCalls).toHaveLength(contentWrites);
  });

  it("marks a newer project schema read-only and rejects every mutation path", async () => {
    let project: ProjectSnapshot = await service.createProject({ name: "Future" });
    const content = fakeVault.contents.get(project.projectFile) ?? "";
    fakeVault.contents.set(
      project.projectFile,
      content.replace(`"${FRONTMATTER_KEYS.schema}": ${SCHEMA_VERSION}`, `"${FRONTMATTER_KEYS.schema}": 99`),
    );
    project = await service.loadProject(project.projectFile);

    expect(project.readOnly).toBe(true);
    expect(project.structureIssues).toEqual([]);
    await expect(service.updateStepStatus(project, 1, "complete")).rejects.toBeInstanceOf(
      UnsupportedSchemaError,
    );
    await expect(service.createScene(project, "Forbidden")).rejects.toBeInstanceOf(
      UnsupportedSchemaError,
    );
    expect(fakeVault.getFileByPath(`${project.rootPath}/40_Scene/Forbidden.md`)).toBeNull();
  });

  it("opens a project read-only when a child note uses a newer schema", async () => {
    const project = await service.createProject({ name: "Future child" });
    const character = await service.createCharacter(project, { name: "Unknown future hero" });
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(character.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.schema] = SCHEMA_VERSION + 1;
        delete frontmatter[FRONTMATTER_KEYS.characterId];
      },
    );

    const reloaded = await service.loadProject(project);
    expect(reloaded.readOnly).toBe(true);
    expect(reloaded.structureIssues).toEqual([]);
    expect(await service.listCharacters(reloaded)).toEqual([]);
    await expect(service.createScene(reloaded, "Forbidden")).rejects.toBeInstanceOf(
      UnsupportedSchemaError,
    );
  });

  it("does not reconcile revision statuses in a read-only project", async () => {
    let project = await service.createProject({ name: "Read-only revision" });
    for (const step of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const) {
      await service.updateStepStatus(project, step, "complete");
    }
    const summaryPath = await service.getArtifactPath(project, 1);
    await service.updateSection(
      summaryPath!,
      "one-sentence-summary",
      "Changed before a future-schema upgrade.",
      { userInput: false },
    );
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(project.projectFile)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.schema] = SCHEMA_VERSION + 1;
      },
    );
    const frontmatterWrites = fakeFileManager.frontmatterCalls.length;

    project = await service.reconcileRevisionStatuses(project.projectFile);
    expect(project.readOnly).toBe(true);
    expect(project.steps[2]).toBe("complete");
    expect(project.steps[10]).toBe("complete");
    expect(fakeFileManager.frontmatterCalls).toHaveLength(frontmatterWrites);
  });

  it("keeps step 10 incomplete until steps 1 through 9 are handled", async () => {
    const project = await service.createProject({ name: "Step ten dependency" });

    await service.updateStepStatus(project, 10, "complete");
    let reloaded = await service.loadProject(project);
    expect(reloaded.steps[10]).toBe("not-started");

    for (const step of [1, 2, 3, 4, 5, 6, 7, 8] as const) {
      await service.updateStepStatus(project, step, "complete");
    }
    await service.updateStepStatus(project, 9, "skipped");
    await service.updateStepStatus(project, 10, "complete");
    reloaded = await service.loadProject(project);
    expect(reloaded.steps[10]).toBe("complete");

    await service.updateStepStatus(project, 4, "in-revision");
    reloaded = await service.loadProject(project);
    expect(reloaded.steps[4]).toBe("in-revision");
    expect(reloaded.steps[6]).toBe("complete");
    expect(reloaded.steps[8]).toBe("complete");
    expect(reloaded.steps[9]).toBe("skipped");
    expect(reloaded.steps[10]).toBe("complete");

    await service.updateStepStatus(project, 4, "complete");
    reloaded = await service.loadProject(project);
    expect(reloaded.steps[10]).toBe("complete");
  });

  it("persists outdated completed steps as revisions and resets step 10", async () => {
    const project = await service.createProject({ name: "Review" });
    for (const step of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const) {
      await service.updateStepStatus(project, step, "complete");
    }
    let reloaded = await service.loadProject(project);
    expect(reloaded.needsReview).toEqual([]);
    const summaryPath = await service.getArtifactPath(reloaded, 1);
    expect(summaryPath).not.toBeNull();
    await service.updateSection(
      summaryPath!,
      "one-sentence-summary",
      "A changed one-sentence summary.",
      { userInput: false },
    );

    reloaded = await service.loadProject(project);
    expect(reloaded.needsReview).toEqual([2, 4, 6, 8, 9, 10]);

    reloaded = await service.reconcileRevisionStatuses(project);
    expect(reloaded.steps[1]).toBe("complete");
    expect(reloaded.steps[2]).toBe("in-revision");
    expect(reloaded.steps[4]).toBe("in-revision");
    expect(reloaded.steps[6]).toBe("in-revision");
    expect(reloaded.steps[8]).toBe("in-revision");
    expect(reloaded.steps[9]).toBe("in-revision");
    expect(reloaded.steps[10]).toBe("not-started");

    await service.updateStepStatus(project, 2, "complete");
    await service.updateStepStatus(project, 4, "complete");
    reloaded = await service.loadProject(project);
    expect(reloaded.steps[2]).toBe("complete");
    expect(reloaded.steps[4]).toBe("complete");
    expect(reloaded.needsReview).toEqual([6, 8, 9]);

    // Steps left in revision keep their stale reviewed fingerprint, so they
    // stay in needsReview with nothing left to reconcile. That steady state
    // must not rewrite the metadata note: the Vault "modify" it emits comes
    // straight back as another dashboard refresh.
    const frontmatterWrites = fakeFileManager.frontmatterCalls.length;
    const reconciledAgain = await service.reconcileRevisionStatuses(project);
    expect(reconciledAgain.steps).toEqual(reloaded.steps);
    expect(fakeFileManager.frontmatterCalls).toHaveLength(frontmatterWrites);

    expect(
      (await service.reconcileRevisionStatuses(project)).steps,
    ).toEqual(reloaded.steps);
    expect(fakeFileManager.frontmatterCalls).toHaveLength(frontmatterWrites);
  });

  it("keeps a skipped optional step skipped and refreshes its fingerprint", async () => {
    const project = await service.createProject({ name: "Skipped review" });
    for (const step of [1, 2, 3, 4, 5, 6, 7, 8] as const) {
      await service.updateStepStatus(project, step, "complete");
    }
    await service.updateStepStatus(project, 9, "skipped");
    await service.updateStepStatus(project, 10, "complete");

    const summaryPath = await service.getArtifactPath(project, 1);
    expect(summaryPath).not.toBeNull();
    await service.updateSection(
      summaryPath!,
      "one-sentence-summary",
      "A changed summary for a skipped planning step.",
      { userInput: false },
    );

    const reconciled = await service.reconcileRevisionStatuses(project);
    expect(reconciled.steps[9]).toBe("skipped");
    expect(reconciled.steps[10]).toBe("not-started");
    expect(reconciled.needsReview).not.toContain(9);
  });

  it("does not reconcile revision statuses while a managed marker is damaged", async () => {
    const project = await service.createProject({ name: "Damaged revision" });
    for (const step of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const) {
      await service.updateStepStatus(project, step, "complete");
    }
    const summaryPath = await service.getArtifactPath(project, 1);
    const content = fakeVault.contents.get(summaryPath!) ?? "";
    fakeVault.contents.set(
      summaryPath!,
      content.replace(
        "<!-- snowflake:section:one-sentence-summary:start -->",
        "<!-- snowflake:section:one-sentence-summary:broken -->",
      ),
    );
    const frontmatterWrites = fakeFileManager.frontmatterCalls.length;

    const reconciled = await service.reconcileRevisionStatuses(project);
    expect(reconciled.steps[2]).toBe("complete");
    expect(reconciled.steps[10]).toBe("complete");
    expect(fakeFileManager.frontmatterCalls).toHaveLength(frontmatterWrites);
  });

  it("does not overwrite a concurrent status change during reconciliation", async () => {
    const project = await service.createProject({ name: "Concurrent revision" });
    for (const step of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const) {
      await service.updateStepStatus(project, step, "complete");
    }
    const summaryPath = await service.getArtifactPath(project, 1);
    await service.updateSection(
      summaryPath!,
      "one-sentence-summary",
      "Changed while another status update is arriving.",
      { userInput: false },
    );
    fakeFileManager.beforeNextFrontmatterProcess = async (file) => {
      if (file.path !== project.projectFile) return;
      const current = fakeVault.contents.get(file.path) ?? "";
      fakeVault.contents.set(
        file.path,
        current.replace('"2": "complete"', '"2": "in-progress"'),
      );
    };

    const reconciled = await service.reconcileRevisionStatuses(project);
    expect(reconciled.steps[2]).toBe("in-progress");
    expect(reconciled.steps[4]).toBe("not-started");
    expect(reconciled.steps[10]).toBe("not-started");
  });

  it("renames the character file and heading when the name changes", async () => {
    const project = await service.createProject({ name: "Renames" });
    const character = await service.createCharacter(project, "Bob");
    expect(character.path).toBe(`${project.rootPath}/20_Character/Bob.md`);

    const renamed = await service.updateCharacter(project, character.characterId, {
      expectedRevision: character.revision,
      name: "Robert",
    });

    expect(renamed.path).toBe(`${project.rootPath}/20_Character/Robert.md`);
    expect(renamed.name).toBe("Robert");
    expect(fakeVault.getFileByPath(character.path)).toBeNull();
    expect(fakeVault.contents.get(renamed.path)).toContain("# Robert");
    expect(renamed.characterId).toBe(character.characterId);
  });

  it("refreshes the links scenes store for a renamed character", async () => {
    const project = await service.createProject({ name: "Scene Links" });
    const bob = await service.createCharacter(project, "Bob");
    const alice = await service.createCharacter(project, "Alice");
    const scene = await service.createScene(project, {
      title: "Meeting",
      povPath: bob.path,
      characters: [bob.path, alice.path],
    });

    const renamed = await service.updateCharacter(project, bob.characterId, {
      expectedRevision: bob.revision,
      name: "Robert",
    });
    const frontmatter = await service.readManagedFrontmatter(scene.path);

    // The path and the display text both have to follow the rename; Obsidian
    // would only ever update the path.
    expect(frontmatter[FRONTMATTER_KEYS.pov]).toBe(
      `[[${linkTarget(renamed.path)}|Robert]]`,
    );
    expect(frontmatter[FRONTMATTER_KEYS.sceneCharacters]).toEqual([
      `[[${linkTarget(renamed.path)}|Robert]]`,
      `[[${linkTarget(alice.path)}|Alice]]`,
    ]);
    const reloaded = await service.listScenes(project);
    expect(reloaded[0]?.povPath).toBe(renamed.path);
  });

  it("renames the scene file and heading when the title changes", async () => {
    const project = await service.createProject({ name: "Scene Renames" });
    const scene = await service.createScene(project, "Arrival");

    const renamed = await service.updateScene(project, scene.sceneId, {
      expectedRevision: scene.revision,
      title: "Departure",
    });

    expect(renamed.path).toBe(`${project.rootPath}/40_Scene/Departure.md`);
    expect(fakeVault.getFileByPath(scene.path)).toBeNull();
    expect(fakeVault.contents.get(renamed.path)).toContain("# Departure");
    expect(renamed.sceneId).toBe(scene.sceneId);
  });

  // No character may take another's name, but the note it wants can still be
  // occupied by something outside the project -- an ordinary note the author
  // keeps in the same folder.
  it("keeps a rename that collides with another note on a distinct file", async () => {
    const project = await service.createProject({ name: "Collision" });
    const stray = `${project.rootPath}/20_Character/Alice.md`;
    await service.repository.createPlainFile(stray, "Notes about Alice.\n");
    const bob = await service.createCharacter(project, "Bob");

    const renamed = await service.updateCharacter(project, bob.characterId, {
      expectedRevision: bob.revision,
      name: "Alice",
    });

    expect(renamed.path).toBe(`${project.rootPath}/20_Character/Alice (2).md`);
    expect(fakeVault.getFileByPath(stray)).not.toBeNull();
    expect(renamed.name).toBe("Alice");
  });

  it("accepts a numbered file name when the note a name asks for is taken", async () => {
    const project = await service.createProject({ name: "Duplicates" });
    await service.repository.createPlainFile(
      `${project.rootPath}/20_Character/Alice.md`,
      "Notes about Alice.\n",
    );
    await service.createCharacter(project, "Alice");

    const snapshot = await service.loadProject(project.projectFile);

    // The numbered file is the only one left, so it is not drift.
    expect(snapshot.structureIssues).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "mismatched-character-title" }),
      ]),
    );
  });

  it("refuses a character taking a name another character already has", async () => {
    const project = await service.createProject({ name: "Duplicate names" });
    const alice = await service.createCharacter(project, "Alice");

    await expect(service.createCharacter(project, "Alice")).rejects.toBeInstanceOf(
      DuplicateNameError,
    );
    // Casing and spacing are not a difference a reader can see, and the file name
    // collapses both anyway.
    await expect(
      service.createCharacter(project, "  alice  "),
    ).rejects.toBeInstanceOf(DuplicateNameError);

    // Nothing was written for either attempt.
    expect(await service.listCharacters(project)).toHaveLength(1);
    expect(fakeVault.getFileByPath(alice.path)).not.toBeNull();
  });

  it("refuses a scene taking a title another scene already has", async () => {
    const project = await service.createProject({ name: "Duplicate titles" });
    await service.createScene(project, "Arrival");

    await expect(service.createScene(project, "arrival")).rejects.toBeInstanceOf(
      DuplicateNameError,
    );

    expect(await service.listScenes(project)).toHaveLength(1);
  });

  it("refuses a rename onto a taken name without saving the rest of the form", async () => {
    const project = await service.createProject({ name: "Rename collision" });
    await service.createCharacter(project, "Alice");
    const bob = await service.createCharacter(project, { name: "Bob", goal: "Original goal" });
    const before = fakeVault.contents.get(bob.path) ?? "";

    await expect(
      service.updateCharacter(project, bob.characterId, {
        expectedRevision: bob.revision,
        name: "Alice",
        goal: "A goal that must not be saved on its own",
      }),
    ).rejects.toBeInstanceOf(DuplicateNameError);

    expect(fakeVault.contents.get(bob.path)).toBe(before);
  });

  it("lets a character keep its own name while other fields change", async () => {
    const project = await service.createProject({ name: "Same name" });
    await service.createCharacter(project, "Alice");
    const bob = await service.createCharacter(project, "Bob");

    const updated = await service.updateCharacter(project, bob.characterId, {
      expectedRevision: bob.revision,
      name: "Bob",
      goal: "Escape",
    });

    expect(updated.name).toBe("Bob");
    expect(updated.goal).toBe("Escape");
    expect(updated.path).toBe(bob.path);
  });

  // Projects written before duplicates were refused may hold a pair of them.
  // Keeping a name is not taking one, so the twin is still editable rather than
  // held to ransom for a rename the author did not ask to make.
  it("lets a character that already shares a name edit its other fields", async () => {
    const project = await service.createProject({ name: "Legacy duplicate" });
    await service.createCharacter(project, "Alice");
    const twin = await service.createCharacter(project, "Bob");
    // Renamed straight in the frontmatter, past the service, which is how a
    // project written by a version that allowed duplicates already looks.
    await service.repository.updateFrontmatter(twin.path, {
      [FRONTMATTER_KEYS.characterName]: "Alice",
    });
    const [, duplicated] = await service.listCharacters(project);
    expect(duplicated!.name).toBe("Alice");

    const updated = await service.updateCharacter(project, duplicated!.characterId, {
      expectedRevision: duplicated!.revision,
      name: "Alice",
      goal: "Escape",
    });

    expect(updated.goal).toBe("Escape");
    expect(updated.name).toBe("Alice");
  });

  it("still refuses a third character taking the name of a legacy pair", async () => {
    const project = await service.createProject({ name: "Legacy pair" });
    await service.createCharacter(project, "Alice");
    const twin = await service.createCharacter(project, "Bob");
    await service.repository.updateFrontmatter(twin.path, {
      [FRONTMATTER_KEYS.characterName]: "Alice",
    });

    await expect(service.createCharacter(project, "Alice")).rejects.toBeInstanceOf(
      DuplicateNameError,
    );
  });

  it("refuses a scene rename onto a taken title without saving the rest", async () => {
    const project = await service.createProject({ name: "Scene rename collision" });
    await service.createScene(project, "Arrival");
    const departure = await service.createScene(project, {
      title: "Departure",
      conflict: "Original conflict",
    });
    const before = fakeVault.contents.get(departure.path) ?? "";

    await expect(
      service.updateScene(project, departure.sceneId, {
        expectedRevision: departure.revision,
        title: "Arrival",
        conflict: "A conflict that must not be saved on its own",
      }),
    ).rejects.toBeInstanceOf(DuplicateNameError);

    expect(fakeVault.contents.get(departure.path)).toBe(before);
  });

  it("refuses a rename to a name no file can carry without saving anything", async () => {
    const project = await service.createProject({ name: "Unnameable" });
    const character = await service.createCharacter(project, { name: "Bob", goal: "Original goal" });
    const scene = await service.createScene(project, { title: "Departure", conflict: "Original conflict" });
    const place = await service.createEntity(project, { kind: "location", name: "Harbour", description: "Original" });
    const before = new Map(fakeVault.contents);

    // A note is filed under its name, and of dots alone nothing is left to
    // file it under. The rename is each change's last step, so the refusal
    // has to come before the first.
    await expect(
      service.updateCharacter(project, character.characterId, {
        expectedRevision: character.revision,
        name: "...",
        goal: "A goal that must not be saved on its own",
      }),
    ).rejects.toThrow("safe file name");
    await expect(
      service.updateScene(project, scene.sceneId, {
        expectedRevision: scene.revision,
        title: "..",
        conflict: "A conflict that must not be saved on its own",
      }),
    ).rejects.toThrow("safe file name");
    await expect(
      service.updateEntity(project, place.entityId, {
        expectedRevision: place.revision,
        name: ". .",
        description: "A description that must not be saved on its own",
      }),
    ).rejects.toThrow("safe file name");

    expect(new Map(fakeVault.contents)).toEqual(before);
  });

  it("adds no vocabulary word for a worldbuilding note whose name no file can carry", async () => {
    const project = await service.createProject({ name: "Unnameable place" });
    const before = [...fakeVault.contents.keys()].sort();

    await expect(
      service.createEntity(project, { kind: "location", name: "...", categoryPaths: ["Ports"] }),
    ).rejects.toThrow("safe file name");

    expect([...fakeVault.contents.keys()].sort()).toEqual(before);
    // A name that can be filed adds the word with the note, as ever.
    await service.createEntity(project, { kind: "location", name: "Harbour", categoryPaths: ["Ports"] });
    expect([...fakeVault.contents.keys()].some((path) => path.includes("/Ports/"))).toBe(true);
  });

  it("reports a file name that drifted from the stored name and repairs it", async () => {
    const project = await service.createProject({ name: "Drift" });
    const character = await service.createCharacter(project, "Bob");
    const scene = await service.createScene(project, {
      title: "Meeting",
      povPath: character.path,
    });
    const moved = `${project.rootPath}/20_Character/Renamed Outside.md`;
    await service.repository.renameFile(character.path, moved);

    const damaged = await service.loadProject(project.projectFile);

    expect(damaged.structureIssues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "mismatched-character-title",
          path: moved,
          expected: "Bob",
          stepIds: [3, 5, 7],
          repairable: true,
        }),
      ]),
    );

    await service.repairMissingStructureItem(project.projectFile, moved);

    expect(fakeVault.getFileByPath(character.path)).not.toBeNull();
    expect(fakeVault.getFileByPath(moved)).toBeNull();
    expect(
      (await service.readManagedFrontmatter(scene.path))[FRONTMATTER_KEYS.pov],
    ).toBe(`[[${linkTarget(character.path)}|Bob]]`);
  });

  it("rewrites the links older projects stored with a file extension", async () => {
    const project = await service.createProject({ name: "Legacy links" });
    const ada = await service.createCharacter(project, { name: "Ada", type: "major" });
    const scene = await service.createScene(project, {
      title: "Arrival",
      povPath: ada.path,
      characters: [ada.path],
    });
    // What every project written before the change has on disk.
    const withExtension = (path: string, alias: string): string =>
      `[[${path}|${alias}]]`;
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(scene.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.pov] = withExtension(ada.path, "Ada");
        frontmatter[FRONTMATTER_KEYS.sceneCharacters] = [
          withExtension(ada.path, "Ada"),
        ];
      },
    );
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(project.projectFile)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.draft] =
          `[[${project.rootPath}/50_Manuscript/Draft.md]]`;
      },
    );
    // Every other key that holds a link, in the notes the first pass never
    // opened: a scene's time and place, a character's categories, and the ends
    // a period is written between.
    const dawn = await service.createEntity(project, {
      kind: "time",
      name: "Dawn",
      timeKind: "point",
    });
    const era = await service.createEntity(project, {
      kind: "time",
      name: "The Long Age",
      timeKind: "period",
      timeStart: `[[${linkTarget(dawn.path)}|Dawn]]`,
      timeEnd: `[[${linkTarget(dawn.path)}|Dawn]]`,
    });
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(scene.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.sceneTime] = [withExtension(dawn.path, "Dawn")];
      },
    );
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(era.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.timeEnd] = withExtension(dawn.path, "Dawn");
      },
    );
    const categoryRoot = `${project.rootPath}/20_Character/21_Category`;
    await service.addDefinitionPath(project, "character", "category", "Kin/Elf");
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(ada.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.category] = [
          `[[${categoryRoot}/Kin/Elf/Elf.md|Kin/Elf]]`,
        ];
      },
    );

    // One report for the project, counting every link across its notes, rather
    // than the same one-time change raised against each note that has one.
    const damaged = await service.loadProject(project.projectFile);
    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "extension-in-link",
        path: project.rootPath,
        // The notes that carry them, not how many links there are: one row for
        // the project still, and the list says where to look.
        names: [
          "00_System/001_Project_Metadata",
          "20_Character/Ada",
          "40_Scene/Arrival",
          "60_Worldbuilding/61_Time/The Long Age",
        ],
        stepIds: [],
        canOpen: false,
        repairable: true,
      }),
    );
    // Reporting writes nothing.
    expect(
      (await service.readManagedFrontmatter(scene.path))[FRONTMATTER_KEYS.pov],
    ).toBe(withExtension(ada.path, "Ada"));

    const repaired = await service.repairMissingStructureItem(
      project.projectFile,
      project.rootPath,
    );

    const frontmatter = await service.readManagedFrontmatter(scene.path);
    expect(frontmatter[FRONTMATTER_KEYS.pov]).toBe(
      `[[${linkTarget(ada.path)}|Ada]]`,
    );
    expect(frontmatter[FRONTMATTER_KEYS.sceneCharacters]).toEqual([
      `[[${linkTarget(ada.path)}|Ada]]`,
    ]);
    expect(frontmatter[FRONTMATTER_KEYS.sceneTime]).toEqual([
      `[[${linkTarget(dawn.path)}|Dawn]]`,
    ]);
    expect(
      (await service.readManagedFrontmatter(era.path))[FRONTMATTER_KEYS.timeEnd],
    ).toBe(`[[${linkTarget(dawn.path)}|Dawn]]`);
    expect(
      (await service.readManagedFrontmatter(ada.path))[FRONTMATTER_KEYS.category],
    ).toEqual([`[[${categoryRoot}/Kin/Elf/Elf|Kin/Elf]]`]);
    expect(repaired.links.draft).toBe(`${project.rootPath}/50_Manuscript/Draft.md`);
    expect(repaired.scenes[0]?.characters).toEqual([ada.path]);
    expect(repaired.structureIssues).toEqual([]);
  });

  it("reads a shortened link wherever one is stored, not only in a scene's cast", async () => {
    const project = await service.createProject({ name: "Short links" });
    const ada = await service.createCharacter(project, {
      name: "Ada",
      categoryPaths: ["Kin/Elf"],
    });
    const dawn = await service.createEntity(project, {
      kind: "time",
      name: "Dawn",
      timeKind: "point",
    });
    const era = await service.createEntity(project, {
      kind: "time",
      name: "The Long Age",
      timeKind: "period",
      timeStart: `[[${linkTarget(dawn.path)}|Dawn]]`,
      timeEnd: `[[${linkTarget(dawn.path)}|Dawn]]`,
    });
    // Obsidian shortens a link to whatever was unambiguous when it wrote it,
    // and these three notes were never read for one.
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(ada.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.category] = ["[[Kin/Elf/Elf|Kin/Elf]]"];
      },
    );
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(era.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.timeEnd] = "[[Dawn|Dawn]]";
      },
    );

    const damaged = await service.loadProject(project.projectFile);

    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "incomplete-link",
        path: era.path,
        names: ["60_Worldbuilding/61_Time/Dawn"],
        repairable: true,
      }),
    );
    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "incomplete-link",
        path: ada.path,
        names: ["20_Character/21_Category/Kin/Elf/Elf"],
        repairable: true,
      }),
    );

    await service.repairMissingStructureItem(project.projectFile, era.path);
    await service.repairMissingStructureItem(project.projectFile, ada.path);

    expect(
      (await service.readManagedFrontmatter(era.path))[FRONTMATTER_KEYS.timeEnd],
    ).toBe(`[[${linkTarget(dawn.path)}|Dawn]]`);
    // A category is written out in full the same way, and never taken off the
    // list: what a link there names is the definition repair's to raise.
    expect(
      (await service.readManagedFrontmatter(ada.path))[FRONTMATTER_KEYS.category],
    ).toEqual([
      `[[${project.rootPath}/20_Character/21_Category/Kin/Elf/Elf|Kin/Elf]]`,
    ]);
    expect(
      (await service.loadProject(project.projectFile)).structureIssues.filter(
        (issue) => issue.code === "incomplete-link",
      ),
    ).toEqual([]);
  });

  it("leaves a point-of-view mode and an already-tidy link alone", async () => {
    const project = await service.createProject({ name: "Nothing to tidy" });
    const ada = await service.createCharacter(project, { name: "Ada", type: "major" });
    await service.createScene(project, {
      title: "Arrival",
      povPath: SCENE_POV_MULTIPLE,
      characters: [ada.path],
    });

    const snapshot = await service.loadProject(project.projectFile);

    expect(snapshot.structureIssues).toEqual([]);
  });

  // A path typed into the property editor is stored as plain text. It reaches
  // the note, so everything looks well -- but Obsidian only rewrites links it
  // can see, so the next rename leaves it pointing at where the note used to be.
  it("reports a path stored as plain text instead of a wikilink", async () => {
    const project = await service.createProject({ name: "Typed out" });
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(project.projectFile)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.draft] =
          `${project.rootPath}/50_Manuscript/Draft`;
      },
    );

    const damaged = await service.loadProject(project.projectFile);

    // It still reaches the draft, which is exactly why it needs saying.
    expect(damaged.links.draft).toBe(`${project.rootPath}/50_Manuscript/Draft.md`);
    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "unlinked-path",
        path: project.projectFile,
        names: ["50_Manuscript/Draft"],
        repairable: true,
      }),
    );

    await service.repairMissingStructureItem(
      project.projectFile,
      project.projectFile,
    );

    expect(
      (await service.readManagedFrontmatter(project.projectFile))[
        FRONTMATTER_KEYS.draft
      ],
    ).toBe(`[[${project.rootPath}/50_Manuscript/Draft|Draft]]`);
    expect(
      (await service.loadProject(project.projectFile)).structureIssues,
    ).toEqual([]);
  });

  it("reports a scene cast entry stored as plain text instead of a wikilink", async () => {
    const project = await service.createProject({ name: "Typed cast" });
    const ada = await service.createCharacter(project, { name: "Ada", type: "major" });
    const scene = await service.createScene(project, {
      title: "Arrival",
      povPath: ada.path,
      characters: [ada.path],
    });
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(scene.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.sceneCharacters] = [ada.path];
        frontmatter[FRONTMATTER_KEYS.pov] = ada.path;
      },
    );

    const damaged = await service.loadProject(project.projectFile);
    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "unlinked-path",
        path: scene.path,
        names: ["20_Character/Ada"],
        repairable: true,
      }),
    );

    await service.repairMissingStructureItem(project.projectFile, scene.path);
    const frontmatter = await service.readManagedFrontmatter(scene.path);

    expect(frontmatter[FRONTMATTER_KEYS.pov]).toBe(
      `[[${linkTarget(ada.path)}|Ada]]`,
    );
    expect(frontmatter[FRONTMATTER_KEYS.sceneCharacters]).toEqual([
      `[[${linkTarget(ada.path)}|Ada]]`,
    ]);
    expect(
      (await service.loadProject(project.projectFile)).structureIssues,
    ).toEqual([]);
  });

  // A point-of-view mode is plain text on purpose and must never be reported.
  it("leaves a point-of-view mode as the plain text it is meant to be", async () => {
    const project = await service.createProject({ name: "Omniscient" });
    await service.createScene(project, {
      title: "Arrival",
      povPath: SCENE_POV_OMNISCIENT,
    });

    expect(
      (await service.loadProject(project.projectFile)).structureIssues,
    ).toEqual([]);
  });

  // Obsidian shortens a link to a bare file name while that name is the only
  // one of its kind, and a project made later with a character of the same name
  // makes the link ambiguous without either note being touched. Obsidian then
  // answers with whichever it reaches first, which is how one project's scene
  // comes to name another project's character.
  it("keeps a shortened cast link on its own project's character", async () => {
    const first = await service.createProject({ name: "First" });
    const eve = await service.createCharacter(first, { name: "Eve", type: "major" });
    const scene = await service.createScene(first, {
      title: "Arrival",
      characters: [eve.path],
    });
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(scene.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.sceneCharacters] = ["[[Eve|Eve]]"];
        frontmatter[FRONTMATTER_KEYS.pov] = "[[Eve|Eve]]";
      },
    );

    // The second project's Eve is the one a Vault-wide lookup finds first.
    const second = await service.createProject({ name: "Second" });
    const stranger = await service.createCharacter(second, {
      name: "Eve",
      type: "major",
    });
    expect(stranger.path).not.toBe(eve.path);

    const reloaded = await service.loadProject(first.projectFile);

    expect(reloaded.scenes[0]?.characters).toEqual([eve.path]);
    expect(reloaded.scenes[0]?.povPath).toBe(eve.path);

    // Reading it correctly is not enough: clicking the link, the backlinks and
    // the graph all follow Obsidian to the other project, so it is reported.
    expect(reloaded.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "incomplete-link",
        path: scene.path,
        names: ["20_Character/Eve"],
        repairable: true,
      }),
    );

    await service.repairMissingStructureItem(first.projectFile, scene.path);
    const frontmatter = await service.readManagedFrontmatter(scene.path);

    expect(frontmatter[FRONTMATTER_KEYS.sceneCharacters]).toEqual([
      `[[${linkTarget(eve.path)}|Eve]]`,
    ]);
    expect(frontmatter[FRONTMATTER_KEYS.pov]).toBe(
      `[[${linkTarget(eve.path)}|Eve]]`,
    );
    expect((await service.loadProject(first.projectFile)).structureIssues).toEqual([]);
  });

  // A namesake elsewhere never stands in for the character this project lost.
  // The link now opens the other project's note, which is what it is told: the
  // one thing it must not be called is "gone", when clicking it lands on a note.
  it("calls a cast link a namesake elsewhere answers a link into another project", async () => {
    const first = await service.createProject({ name: "Only" });
    const eve = await service.createCharacter(first, { name: "Eve", type: "major" });
    const scene = await service.createScene(first, {
      title: "Arrival",
      characters: [eve.path],
      povPath: eve.path,
    });
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(scene.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.sceneCharacters] = ["[[Eve|Eve]]"];
      },
    );
    fakeVault.delete(eve.path);
    const elsewhere = await service.createProject({ name: "Elsewhere" });
    const stranger = await service.createCharacter(elsewhere, {
      name: "Eve",
      type: "major",
    });

    const damaged = await service.loadProject(first.projectFile);

    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "foreign-link",
        path: scene.path,
        // A link into another project keeps its Vault path: being outside
        // this project is the whole of what is wrong with it.
        names: ["Snowflake Projects/Elsewhere/20_Character/Eve"],
        repairable: true,
      }),
    );

    await service.repairMissingStructureItem(first.projectFile, scene.path);
    const frontmatter = await service.readManagedFrontmatter(scene.path);

    expect(frontmatter[FRONTMATTER_KEYS.sceneCharacters]).toEqual([]);
    // The other project keeps its own character; only the list entry went.
    expect(fakeVault.getFileByPath(stranger.path)).not.toBeNull();
  });

  it("names what a link stored when the project can place it nowhere", async () => {
    const project = await service.createProject({ name: "Bare name" });
    const scene = await service.createScene(project, { title: "Arrival" });
    // A link Obsidian shortened to a file name, to a note that then went. There
    // is no folder left to name it by, so the report says what the link says
    // rather than inventing somewhere for it to have been.
    await service.repository.updateFrontmatter(scene.path, {
      [FRONTMATTER_KEYS.sceneCharacters]: ["[[Ghostly]]"],
    });

    const damaged = await service.loadProject(project.projectFile);

    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "missing-link",
        path: scene.path,
        names: ["Ghostly"],
      }),
    );
  });

  it("calls a cast link nothing at all answers a link to a note that is gone", async () => {
    const project = await service.createProject({ name: "Vanished" });
    const eve = await service.createCharacter(project, { name: "Eve", type: "major" });
    const scene = await service.createScene(project, {
      title: "Arrival",
      characters: [eve.path],
      povPath: SCENE_POV_MULTIPLE,
    });
    fakeVault.delete(eve.path);

    const damaged = await service.loadProject(project.projectFile);

    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "missing-link",
        path: scene.path,
        names: ["20_Character/Eve"],
        repairable: true,
      }),
    );

    await service.repairMissingStructureItem(project.projectFile, scene.path);

    expect(
      (await service.readManagedFrontmatter(scene.path))[
        FRONTMATTER_KEYS.sceneCharacters
      ],
    ).toEqual([]);
  });

  // Each kind of name is reported under its own code, because the sentence the
  // checker shows has to name the thing and say where that name is changed.
  it("reports a drifted scene name under the code for a scene", async () => {
    const project = await service.createProject({ name: "Scene drift" });
    const scene = await service.createScene(project, "Meeting");
    const moved = `${project.rootPath}/40_Scene/Renamed Outside.md`;
    await service.repository.renameFile(scene.path, moved);

    const damaged = await service.loadProject(project.projectFile);

    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "mismatched-scene-title",
        path: moved,
        expected: "Meeting",
        stepIds: [8, 9],
        repairable: true,
      }),
    );

    await service.repairMissingStructureItem(project.projectFile, moved);
    const repaired = await service.loadProject(project.projectFile);

    expect(repaired.scenes[0]?.path).toBe(scene.path);
    expect(repaired.structureIssues).toEqual([]);
  });

  it("reports a project folder renamed outside the plugin and renames it back", async () => {
    const project = await service.createProject({ name: "Chosen Name" });
    // What renaming the folder in Obsidian's file explorer does, and no more:
    // the folder moves and the stored name is left behind.
    fakeVault.rename(project.rootPath, "Snowflake Projects/Typed In A Hurry");
    const movedFile = "Snowflake Projects/Typed In A Hurry/00_System/001_Project_Metadata.md";

    const damaged = await service.loadProject(movedFile);
    expect(damaged.title).toBe("Chosen Name");
    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "mismatched-project-folder",
        path: "Snowflake Projects/Typed In A Hurry",
        expected: "Chosen Name",
        canOpen: false,
        repairable: true,
      }),
    );

    const repaired = await service.repairMissingStructureItem(
      movedFile,
      "Snowflake Projects/Typed In A Hurry",
    );

    expect(repaired.rootPath).toBe("Snowflake Projects/Chosen Name");
    expect(repaired.title).toBe("Chosen Name");
    expect(repaired.structureIssues).toEqual([]);
    expect(fakeVault.getAbstractFileByPath("Snowflake Projects/Typed In A Hurry")).toBeNull();
  });

  it("leaves a project alone in the numbered folder its name had to take", async () => {
    await fakeVault.seedFile("Snowflake Projects/Taken/note.md", "Not a project");
    const project = await service.createProject({ name: "Taken" });

    expect(project.rootPath).toBe("Snowflake Projects/Taken (2)");
    expect(project.structureIssues).toEqual([]);
  });

  it("reports a project folder it cannot rename without offering the repair", async () => {
    const project = await service.createProject({ name: "Blocked" });
    fakeVault.rename(project.rootPath, "Snowflake Projects/Elsewhere");
    await fakeVault.seedFile("Snowflake Projects/Blocked/note.md", "In the way");

    const damaged = await service.loadProject(
      "Snowflake Projects/Elsewhere/00_System/001_Project_Metadata.md",
    );

    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "mismatched-project-folder",
        repairable: false,
      }),
    );
  });

  it("reports a heading edited on its own and restores it", async () => {
    const project = await service.createProject({ name: "Heading Drift" });
    const character = await service.createCharacter(project, "Bob");
    const before = fakeVault.contents.get(character.path) ?? "";
    fakeVault.contents.set(before ? character.path : "", "");
    fakeVault.contents.set(character.path, before.replace("# Bob", "# Bobby"));

    const damaged = await service.loadProject(project.projectFile);

    expect(damaged.structureIssues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "mismatched-character-title",
          path: character.path,
          expected: "Bob",
          repairable: true,
        }),
      ]),
    );

    await service.repairMissingStructureItem(project.projectFile, character.path);

    expect(fakeVault.contents.get(character.path)).toContain("# Bob");
    expect(fakeVault.contents.get(character.path)).not.toContain("# Bobby");
  });

  it("restores the heading as well as the file name in one repair", async () => {
    const project = await service.createProject({ name: "Both Drift" });
    const scene = await service.createScene(project, "Arrival");
    const moved = `${project.rootPath}/40_Scene/Something Else.md`;
    const before = fakeVault.contents.get(scene.path) ?? "";
    fakeVault.contents.set(scene.path, before.replace("# Arrival", "# Something Else"));
    await service.repository.renameFile(scene.path, moved);

    await service.repairMissingStructureItem(project.projectFile, moved);

    // The earlier repair renamed the file but left the heading behind.
    expect(fakeVault.getFileByPath(scene.path)).not.toBeNull();
    expect(fakeVault.contents.get(scene.path)).toContain("# Arrival");
    expect(fakeVault.getFileByPath(moved)).toBeNull();
  });

  it("leaves a note that has no heading alone", async () => {
    const project = await service.createProject({ name: "No Heading" });
    const character = await service.createCharacter(project, "Bob");
    const stripped = (fakeVault.contents.get(character.path) ?? "").replace(
      "# Bob\n",
      "",
    );
    fakeVault.contents.set(character.path, stripped);

    const snapshot = await service.loadProject(project.projectFile);
    expect(snapshot.structureIssues).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "mismatched-character-title" }),
      ]),
    );

    // A rename must not write a heading back into a note the author cleared.
    const renamed = await service.updateCharacter(project, character.characterId, {
      expectedRevision: (await service.listCharacters(project))[0]!.revision,
      name: "Robert",
    });
    expect(fakeVault.contents.get(renamed.path)).not.toMatch(/^# /mu);
  });

  it("scaffolds a character and scene base scoped to the new project", async () => {
    const project = await service.createProject({ name: "Bases" });
    const charactersBase = `${project.rootPath}/20_Character/Characters.base`;
    const scenesBase = `${project.rootPath}/40_Scene/Scenes.base`;

    expect(fakeVault.getFileByPath(charactersBase)).not.toBeNull();
    expect(fakeVault.getFileByPath(scenesBase)).not.toBeNull();
    expect(fakeVault.contents.get(charactersBase)).toContain(
      `note["snowflake-project-id"] == "${project.id}"`,
    );
    expect(fakeVault.contents.get(scenesBase)).toContain(
      `note["snowflake-scene-id"] != "${project.id}-template-scene"`,
    );
  });

  it("localizes the generated base filenames", async () => {
    const project = await service.createProject({ name: "基地", locale: "zh-CN" });

    expect(
      fakeVault.getFileByPath(`${project.rootPath}/20_角色/角色总览.base`),
    ).not.toBeNull();
    expect(
      fakeVault.getFileByPath(`${project.rootPath}/40_场景/场景总览.base`),
    ).not.toBeNull();
  });

  it("scaffolds the worldbuilding tree with per-kind definition files and kind bases", async () => {
    const project = await service.createProject({ name: "Worlds" });
    const worldbuilding = `${project.rootPath}/60_Worldbuilding`;

    for (const folder of ["61_Time", "62_Location", "63_Item"]) {
      expect(fakeVault.nodes.has(`${worldbuilding}/${folder}`)).toBe(true);
    }
    // Every entity kind owns its own set of tree roots, in the folder its
    // notes live in. Only the character trees arrive seeded, each node a
    // folder holding its own stamped note.
    const characterFolder = `${project.rootPath}/20_Character`;
    expect(
      fakeVault.contents.has(`${characterFolder}/21_Category/Major/Major.md`),
    ).toBe(true);
    expect(fakeVault.nodes.has(`${characterFolder}/21_Category/Supporting`)).toBe(
      true,
    );
    expect(fakeVault.nodes.has(`${characterFolder}/21_Category/Character`)).toBe(
      false,
    );
    const selfNote =
      fakeVault.contents.get(`${characterFolder}/21_Category/Major/Major.md`) ??
      "";
    const selfFrontmatter = parseMarkdownFrontmatter(selfNote).frontmatter;
    expect(selfFrontmatter[FRONTMATTER_KEYS.document]).toBe("definition");
    expect(selfFrontmatter[FRONTMATTER_KEYS.projectId]).toBe(project.id);
    expect(selfFrontmatter[FRONTMATTER_KEYS.definitionId]).toMatch(
      /^definition-/u,
    );
    // The note is named for its node, and the block still spells the whole
    // path out: the name says Major, the block says which tree's Major.
    expect(readMarkedSection(selfNote, "definition-fields")?.trim()).toBe(
      ["> [!info] Category", "> **Name**: Major"].join("\n"),
    );
    expect(selfNote).not.toContain("# ");
    expect(
      fakeVault.contents.has(
        `${characterFolder}/22_World_Status/Injured/Injured.md`,
      ),
    ).toBe(true);
    expect(
      fakeVault.contents.has(`${characterFolder}/23_Relationship/Ally/Ally.md`),
    ).toBe(true);
    // Each root is numbered after its own folder, and every kind but the
    // character one starts as an empty folder.
    for (const [folder, prefix] of [
      [`${project.rootPath}/40_Scene`, "4"],
      [`${worldbuilding}/61_Time`, "61"],
      [`${worldbuilding}/62_Location`, "62"],
      [`${worldbuilding}/63_Item`, "63"],
    ] as const) {
      for (const [position, stem] of [
        [1, "Category"],
        [2, "World_Status"],
        [3, "Relationship"],
      ] as const) {
        const root = `${folder}/${prefix}${position}_${stem}`;
        expect(fakeVault.nodes.has(root)).toBe(true);
        expect(
          [...fakeVault.contents.keys()].filter((path) =>
            path.startsWith(`${root}/`),
          ),
        ).toEqual([]);
      }
    }
    // Nothing is left at the worldbuilding root, under either name.
    for (const fileName of ["Category.md", "61_Category.md", "World_Status.md"]) {
      expect(fakeVault.contents.has(`${worldbuilding}/${fileName}`)).toBe(false);
    }
    const timeBase = fakeVault.contents.get(`${worldbuilding}/61_Time/Time.base`) ?? "";
    expect(timeBase).toContain('note["snowflake-worldbuilding-kind"] == "time"');
    expect(timeBase).toContain(`note["snowflake-project-id"] == "${project.id}"`);
    expect(
      fakeVault.getFileByPath(`${worldbuilding}/62_Location/Location.base`),
    ).not.toBeNull();
    expect(
      fakeVault.getFileByPath(`${worldbuilding}/63_Item/Item.base`),
    ).not.toBeNull();

    const zh = await service.createProject({ name: "世界", locale: "zh-CN" });
    expect(
      fakeVault.contents.has(`${zh.rootPath}/20_角色/21_类别/主角/主角.md`),
    ).toBe(true);
    expect(fakeVault.nodes.has(`${zh.rootPath}/60_世界观/61_时间/611_类别`)).toBe(
      true,
    );
    expect(
      fakeVault.getFileByPath(`${zh.rootPath}/60_世界观/61_时间/时间总览.base`),
    ).not.toBeNull();
  });

  it("seeds the character vocabulary without crediting its words", async () => {
    const writes: Array<{ path: string; userInput: boolean }> = [];
    service.repository.onBodyWrite = (path, _before, _after, userInput) => {
      writes.push({ path, userInput });
    };
    const project = await service.createProject({ name: "Seeded quietly" });

    // Every starter note reached the hook, so the hook is what guards it.
    const characterFolder = `${project.rootPath}/20_Character`;
    const starterNotes = (
      [
        ["21_Category", ["Major", "Supporting", "Minor"]],
        ["22_World_Status", ["Injured", "Missing", "Deceased"]],
        ["23_Relationship", ["Ally", "Enemy", "Friend", "Family", "Member"]],
      ] as const
    ).flatMap(([folder, names]) =>
      names.map((name) => `${characterFolder}/${folder}/${name}/${name}.md`),
    );
    const reported = new Set(writes.map((write) => write.path));
    expect(starterNotes.filter((path) => !reported.has(path))).toEqual([]);
    // The one write credited is the metadata note, which carries the title
    // the author typed. The seeded notes are the template's words: a callout,
    // a label and a name, and none of them is anyone's writing.
    expect(
      writes.filter((write) => write.userInput).map((write) => write.path),
    ).toEqual([project.projectFile]);
  });

  it("keeps an edited base when the project is repaired again", async () => {
    const project = await service.createProject({ name: "Edited Base" });
    const charactersBase = `${project.rootPath}/20_Character/Characters.base`;
    const customized = `${fakeVault.contents.get(charactersBase) ?? ""}  - type: cards\n    name: Gallery\n`;
    fakeVault.contents.set(charactersBase, customized);

    const repaired = await service.repairProject(project.rootPath);

    // Authors own the views and Obsidian rewrites the file on a column resize,
    // so only a missing base is a defect.
    expect(fakeVault.contents.get(charactersBase)).toBe(customized);
    expect(repaired.created).not.toContain(charactersBase);
    expect(repaired.unchanged).toContain(charactersBase);
  });

  it("recreates a base that was deleted", async () => {
    const project = await service.createProject({ name: "Deleted Base" });
    const scenesBase = `${project.rootPath}/40_Scene/Scenes.base`;
    const original = fakeVault.contents.get(scenesBase);
    fakeVault.delete(scenesBase);
    expect(fakeVault.getFileByPath(scenesBase)).toBeNull();

    const repaired = await service.repairProject(project.rootPath);

    expect(repaired.created).toContain(scenesBase);
    expect(fakeVault.contents.get(scenesBase)).toBe(original);
  });

  it("opens an existing base without rewriting it", async () => {
    const project = await service.createProject({ name: "Open Base" });
    const scenesBase = `${project.rootPath}/40_Scene/Scenes.base`;
    fakeVault.contents.set(scenesBase, "filters:\n  and: []\nviews: []\n");

    const path = await service.openProjectBase(project, "scenes");

    expect(path).toBe(scenesBase);
    expect(fakeVault.contents.get(scenesBase)).toBe(
      "filters:\n  and: []\nviews: []\n",
    );
  });

  it("reports a missing base and repairs it on request", async () => {
    const project = await service.createProject({ name: "Base Health" });
    const charactersBase = `${project.rootPath}/20_Character/Characters.base`;
    const scenesBase = `${project.rootPath}/40_Scene/Scenes.base`;
    const original = fakeVault.contents.get(charactersBase);
    fakeVault.delete(charactersBase);

    const damaged = await service.loadProject(project.projectFile);

    expect(damaged.structureIssues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "missing-base",
          path: charactersBase,
          stepIds: [3, 5, 7],
          repairable: true,
        }),
      ]),
    );
    // The scene base is untouched, so it must not be reported.
    expect(damaged.structureIssues).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "missing-base", path: scenesBase }),
      ]),
    );

    const repaired = await service.repairMissingStructureItem(
      project.projectFile,
      charactersBase,
    );

    expect(fakeVault.contents.get(charactersBase)).toBe(original);
    expect(repaired.structureIssues).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ code: "missing-base" })]),
    );
  });

  it("reports no base issue for a healthy project", async () => {
    const project = await service.createProject({ name: "Healthy Bases" });

    const snapshot = await service.loadProject(project.projectFile);

    expect(snapshot.structureIssues).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ code: "missing-base" })]),
    );
  });

  it("writes a missing base when it is opened", async () => {
    const project = await service.createProject({ name: "Missing Base" });
    const charactersBase = `${project.rootPath}/20_Character/Characters.base`;
    fakeVault.delete(charactersBase);

    const path = await service.openProjectBase(project, "characters");

    expect(path).toBe(charactersBase);
    expect(fakeVault.contents.get(charactersBase)).toContain(
      `note["snowflake-project-id"] == "${project.id}"`,
    );
  });

  it("restores a base to the current template, and writes a missing one", async () => {
    const project = await service.createProject({ name: "Base restore" });
    const path = `${project.rootPath}/40_Scene/Scenes.base`;
    const pristine = fakeVault.contents.get(path);
    fakeVault.contents.set(path, "filters:\n  and: []\nviews: []\n");

    expect(await service.restoreProjectBase(project, "scenes")).toBe(path);
    expect(fakeVault.contents.get(path)).toBe(pristine);

    fakeVault.delete(path);
    expect(await service.restoreProjectBase(project, "scenes")).toBe(path);
    expect(fakeVault.contents.get(path)).toBe(pristine);
  });

  it("grows an open base with member properties it does not list yet", async () => {
    const project = await service.createProject({ name: "Base growth" });
    await service.createScene(project, {
      title: "Arrival",
      conflict: "The gate is shut.",
    });
    const path = await service.openProjectBase(project, "scenes");
    const created = fakeVault.contents.get(path) ?? "";
    expect(created).toContain("snowflake-conflict");

    // A property the author invents appears the next time the base opens.
    const [scene] = (await service.loadProject(project)).scenes;
    await service.repository.updateFrontmatter(scene!.path, { status: "draft" });
    await service.openProjectBase(project, "scenes");
    const grown = fakeVault.contents.get(path) ?? "";
    expect(grown).toContain("note.status");
    // Never the bookkeeping keys.
    expect(grown).not.toContain("note.snowflake-schema");
    expect(grown).not.toContain("note.snowflake-scene-id");

    // Opening again with nothing new leaves the file byte for byte, so an
    // author's own arrangement is never churned.
    const customized = `${grown}  - type: table\n    name: Mine\n    order:\n      - formula.scene\n    sort: []\n`;
    fakeVault.contents.set(path, customized);
    await service.openProjectBase(project, "scenes");
    expect(fakeVault.contents.get(path)).toBe(customized);

    // The next new key grows every view, the author's included.
    await service.repository.updateFrontmatter(scene!.path, { color: "red" });
    await service.openProjectBase(project, "scenes");
    const recolored = fakeVault.contents.get(path) ?? "";
    expect(recolored).toContain("note.color");
    expect(recolored).toContain("Mine");
  });

  it("reports a scene cast entry whose character note is gone, and drops only that entry", async () => {
    const project = await service.createProject({ name: "Dangling cast" });
    const kept = await service.createCharacter(project, { name: "Ada", type: "major" });
    const deleted = await service.createCharacter(project, { name: "Bram", type: "major" });
    const scene = await service.createScene(project, {
      title: "Arrival",
      characters: [kept.path, deleted.path],
      povPath: kept.path,
      conflict: "A standoff",
    });

    const bodyBeforeRepair = parseMarkdownFrontmatter(
      fakeVault.contents.get(scene.path) ?? "",
    ).body;

    fakeVault.delete(deleted.path);
    const damaged = await service.loadProject(project.projectFile);

    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "missing-link",
        path: scene.path,
        names: ["20_Character/Bram"],
        stepIds: [8, 9],
        repairable: true,
      }),
    );

    await service.repairMissingStructureItem(project.projectFile, scene.path);
    const frontmatter = await service.readManagedFrontmatter(scene.path);

    // The surviving cast member and every other field are left untouched.
    expect(frontmatter[FRONTMATTER_KEYS.sceneCharacters]).toEqual([
      expect.stringContaining(linkTarget(kept.path)),
    ]);
    expect(frontmatter[FRONTMATTER_KEYS.pov]).toContain(linkTarget(kept.path));
    expect(frontmatter[FRONTMATTER_KEYS.sceneTitle]).toBe("Arrival");
    // The repair touches frontmatter only; the scene's prose is not rewritten.
    expect(
      parseMarkdownFrontmatter(fakeVault.contents.get(scene.path) ?? "").body,
    ).toBe(bodyBeforeRepair);

    const repaired = await service.loadProject(project.projectFile);
    expect(repaired.structureIssues).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "missing-link" }),
      ]),
    );
  });

  it("reports a scene point of view whose character is gone but never picks a replacement", async () => {
    const project = await service.createProject({ name: "Dangling pov" });
    const pov = await service.createCharacter(project, { name: "Ada", type: "major" });
    const scene = await service.createScene(project, {
      title: "Arrival",
      povPath: pov.path,
    });

    fakeVault.delete(pov.path);
    const damaged = await service.loadProject(project.projectFile);

    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "dangling-scene-pov",
        path: scene.path,
        names: ["20_Character/Ada"],
        canOpen: true,
        repairable: false,
      }),
    );
  });

  it("leaves a scene alone while its cast and point of view still resolve", async () => {
    const project = await service.createProject({ name: "Intact links" });
    const character = await service.createCharacter(project, { name: "Ada", type: "major" });
    await service.createScene(project, {
      title: "Arrival",
      characters: [character.path],
      povPath: character.path,
    });

    const snapshot = await service.loadProject(project.projectFile);

    expect(
      snapshot.structureIssues.filter(
        (issue) =>
          issue.code === "missing-link" ||
          issue.code === "dangling-scene-pov",
      ),
    ).toEqual([]);
  });

  it("treats an omniscient or multiple point of view as a mode, not a broken link", async () => {
    const project = await service.createProject({ name: "Pov modes" });
    const scene = await service.createScene(project, { title: "Arrival" });

    const snapshot = await service.loadProject(project.projectFile);
    const sceneIssues = snapshot.structureIssues.filter(
      (issue) => issue.path === scene.path,
    );

    expect(sceneIssues).toEqual([]);
  });

  it("drops a deleted character from every scene cast but leaves points of view alone", async () => {
    const project = await service.createProject({ name: "Cast cleanup" });
    const doomed = await service.createCharacter(project, { name: "Bram", type: "major" });
    const kept = await service.createCharacter(project, { name: "Ada", type: "major" });
    const castScene = await service.createScene(project, {
      title: "Arrival",
      characters: [doomed.path, kept.path],
      povPath: kept.path,
    });
    const povScene = await service.createScene(project, {
      title: "Departure",
      characters: [doomed.path],
      povPath: doomed.path,
    });

    await service.removeMemberReferences(project.projectFile, doomed.path);

    const castFrontmatter = await service.readManagedFrontmatter(castScene.path);
    const povFrontmatter = await service.readManagedFrontmatter(povScene.path);

    // The cast loses only the deleted character; the survivor stays.
    expect(castFrontmatter[FRONTMATTER_KEYS.sceneCharacters]).toEqual([
      expect.stringContaining(linkTarget(kept.path)),
    ]);
    expect(povFrontmatter[FRONTMATTER_KEYS.sceneCharacters]).toEqual([]);
    // The point of view is the author's decision, so it is left broken on purpose
    // for the health check to report.
    expect(povFrontmatter[FRONTMATTER_KEYS.pov]).toContain(linkTarget(doomed.path));
    expect(castFrontmatter[FRONTMATTER_KEYS.pov]).toContain(linkTarget(kept.path));
  });

  // Renaming a project renames its folder, which sets Obsidian rewriting every
  // link inside it. What it writes back carries no ".md" and is shortened to
  // whatever tail of the path is unambiguous -- often the file name alone. A
  // scene holds its cast as character paths, so a cast read straight from that
  // text matches no character the project has, and the scene form drops the
  // whole cast the next time it opens.
  const shorten = (path: string): string =>
    `[[${path.slice(path.lastIndexOf("/") + 1).replace(/\.md$/u, "")}]]`;

  it("reads a scene cast Obsidian shortened back to the characters it names", async () => {
    const project = await service.createProject({ name: "Shortened cast" });
    const pov = await service.createCharacter(project, { name: "Ada", type: "major" });
    const supporting = await service.createCharacter(project, {
      name: "Bram",
      type: "supporting",
    });
    const scene = await service.createScene(project, {
      title: "Arrival",
      povPath: pov.path,
      characters: [pov.path, supporting.path],
    });
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(scene.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.pov] = shorten(pov.path);
        frontmatter[FRONTMATTER_KEYS.sceneCharacters] = [
          shorten(pov.path),
          shorten(supporting.path),
        ];
      },
    );

    const [reloaded] = await service.listScenes(project.projectFile);

    expect(reloaded?.povPath).toBe(pov.path);
    expect(reloaded?.characters).toEqual([pov.path, supporting.path]);
  });

  it("refreshes a shortened link when the character it names is renamed", async () => {
    const project = await service.createProject({ name: "Shortened rename" });
    const character = await service.createCharacter(project, {
      name: "Bob",
      type: "major",
    });
    const scene = await service.createScene(project, {
      title: "Meeting",
      povPath: character.path,
      characters: [character.path],
    });
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(scene.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.pov] = shorten(character.path);
        frontmatter[FRONTMATTER_KEYS.sceneCharacters] = [shorten(character.path)];
      },
    );

    const renamed = await service.updateCharacter(project, character.characterId, {
      expectedRevision: character.revision,
      name: "Robert",
    });
    const [reloaded] = await service.listScenes(project.projectFile);

    expect(reloaded?.povPath).toBe(renamed.path);
    expect(reloaded?.characters).toEqual([renamed.path]);
    const frontmatter = await service.readManagedFrontmatter(scene.path);
    expect(frontmatter[FRONTMATTER_KEYS.pov]).toContain("Robert");
  });

  it("drops a shortened link from a cast when the character it names is deleted", async () => {
    const project = await service.createProject({ name: "Shortened delete" });
    const doomed = await service.createCharacter(project, { name: "Bram", type: "major" });
    const kept = await service.createCharacter(project, { name: "Ada", type: "major" });
    const scene = await service.createScene(project, {
      title: "Arrival",
      povPath: kept.path,
      characters: [doomed.path, kept.path],
    });
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(scene.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.sceneCharacters] = [
          shorten(doomed.path),
          shorten(kept.path),
        ];
      },
    );

    fakeVault.delete(doomed.path);
    await service.removeMemberReferences(project.projectFile, doomed.path);

    const frontmatter = await service.readManagedFrontmatter(scene.path);
    expect(frontmatter[FRONTMATTER_KEYS.sceneCharacters]).toEqual([
      shorten(kept.path),
    ]);
  });

  const statusRecord = (name: string, value = ""): RecordLine => ({
    label: { path: `Def/World_Status/${name}/${name}`, display: name },
    value,
    clauses: [],
  });

  const relationRecord = (name: string, target: string): RecordLine => ({
    label: { path: `Def/Relationship/${name}/${name}`, display: name },
    value: "",
    clauses: [
      {
        kind: "target",
        term: {
          kind: "link",
          path: target,
          name: target.split("/").pop() ?? target,
        },
      },
    ],
  });

  it("creates a worldbuilding entity with its frontmatter, callout, and records", async () => {
    const project = await service.createProject({ name: "Worlds CRUD" });
    const start = await service.createEntity(project, {
      kind: "time",
      name: "1024-03",
      timeKind: "point",
    });
    const famine = await service.createEntity(project, {
      kind: "time",
      name: "The Long Famine",
      timeKind: "period",
      timeStart: `[[${linkTarget(start.path)}]]`,
      timeEnd: "[[1024-06]]",
      description: "Three hungry months.",
      aliases: ["The Hunger"],
      categoryPaths: ["Time/Era"],
      worldStatus: [statusRecord("Ongoing")],
    });

    expect(famine.path).toContain("60_Worldbuilding/61_Time/");
    expect(famine.kind).toBe("time");
    expect(famine.timeKind).toBe("period");
    expect(famine.aliases).toEqual(["The Hunger"]);
    expect(famine.categories).toEqual([
      expect.stringContaining("611_Category/Time/Era/Era|Time/Era"),
    ]);
    expect(famine.worldStatus).toHaveLength(1);

    const content = fakeVault.contents.get(famine.path) ?? "";
    const frontmatter = parseMarkdownFrontmatter(content).frontmatter;
    expect(frontmatter[FRONTMATTER_KEYS.schema]).toBe(SCHEMA_VERSION);
    expect(frontmatter[FRONTMATTER_KEYS.document]).toBe("worldbuilding");
    expect(frontmatter[FRONTMATTER_KEYS.worldbuildingKind]).toBe("time");
    expect(frontmatter["aliases"]).toEqual(["The Hunger"]);
    const block = readMarkedSection(content, "entity-fields");
    expect(block).toContain("> [!info] Time overview");
    expect(block).toContain("> **Type**: Time period");
    expect(block).toContain("> **Start**: ");
    expect(block).toContain("> **Description**: Three hungry months.");
    // A titled callout under the overview, with no heading of its own.
    expect(readMarkedSection(content, "world-status")).toContain(
      "> [[Def/World_Status/Ongoing/Ongoing|Ongoing]]",
    );
    expect(readMarkedSection(content, "world-status")).toContain(
      "> [!info] World status",
    );
    expect(content).not.toContain("## World Status");
    // Empty record sections stay deferred out of the note.
    expect(content).not.toContain("snowflake:section:relationships");

    const snapshot = await service.loadProject(project.projectFile);
    expect(snapshot.worldbuilding.time!.map((entity) => entity.name)).toEqual([
      "1024-03",
      "The Long Famine",
    ]);
    expect(snapshot.worldbuilding.location!).toEqual([]);
  });

  it("requires both ends of a period, or neither", async () => {
    const project = await service.createProject({ name: "Half period" });
    await expect(
      service.createEntity(project, {
        kind: "time",
        name: "Broken",
        timeKind: "period",
        timeStart: "[[Somewhere]]",
      }),
    ).rejects.toThrow(/both its start and its end/u);
  });

  it("updates entity records and removes an emptied record section", async () => {
    const project = await service.createProject({ name: "Entity update" });
    const keep = await service.createEntity(project, {
      kind: "location",
      name: "Royal Capital",
      worldStatus: [statusRecord("Standing")],
    });

    const emptied = await service.updateEntity(project, keep.entityId, {
      expectedRevision: keep.revision,
      worldStatus: [],
      relationships: [relationRecord("Ally", "Elf Kingdom")],
      description: "The seat of the crown.",
    });
    const content = fakeVault.contents.get(emptied.path) ?? "";
    expect(content).not.toContain("snowflake:section:world-status");
    expect(content).not.toContain("## World Status");
    expect(readMarkedSection(content, "relationships")).toContain(
      "-> [[Elf Kingdom]]",
    );
    expect(readMarkedSection(content, "entity-fields")).toContain(
      "> **Description**: The seat of the crown.",
    );
    expect(emptied.worldStatus).toEqual([]);
    expect(emptied.relationships).toHaveLength(1);

    await expect(
      service.updateEntity(project, keep.entityId, {
        expectedRevision: keep.revision,
        description: "stale",
      }),
    ).rejects.toThrow(ConcurrentChangeError);
  });

  it("renames an entity and follows the time links other notes store", async () => {
    const project = await service.createProject({ name: "Entity rename" });
    const point = await service.createEntity(project, {
      kind: "time",
      name: "Year 1023",
      timeKind: "point",
    });
    const era = await service.createEntity(project, {
      kind: "time",
      name: "The Silver Era",
      timeKind: "period",
      timeStart: `[[${linkTarget(point.path)}|Year 1023]]`,
      timeEnd: `[[${linkTarget(point.path)}|Year 1023]]`,
    });

    const renamed = await service.updateEntity(project, point.entityId, {
      expectedRevision: point.revision,
      name: "Imperial Year 1023",
    });
    expect(renamed.name).toBe("Imperial Year 1023");
    expect(renamed.path).toContain("Imperial Year 1023.md");
    const eraFrontmatter = parseMarkdownFrontmatter(
      fakeVault.contents.get(era.path) ?? "",
    ).frontmatter;
    // The link carries the new name, so the note reads as the note rather
    // than as the path the note is filed under.
    expect(eraFrontmatter[FRONTMATTER_KEYS.timeStart]).toBe(
      `[[${linkTarget(renamed.path)}|Imperial Year 1023]]`,
    );
    expect(eraFrontmatter[FRONTMATTER_KEYS.timeEnd]).toBe(
      `[[${linkTarget(renamed.path)}|Imperial Year 1023]]`,
    );
  });

  /**
   * A time note, a place, a scene set in both, a period running to the time,
   * and a character whose record says when something happened to them: every
   * way one member note can name another, in one project.
   */
  const projectWithReferences = async (): Promise<{
    project: Awaited<ReturnType<typeof service.createProject>>;
    dawn: Awaited<ReturnType<typeof service.createEntity>>;
    mill: Awaited<ReturnType<typeof service.createEntity>>;
    era: Awaited<ReturnType<typeof service.createEntity>>;
    scene: Awaited<ReturnType<typeof service.createScene>>;
    ada: Awaited<ReturnType<typeof service.createCharacter>>;
  }> => {
    const project = await service.createProject({ name: "References" });
    const dawn = await service.createEntity(project, {
      kind: "time",
      name: "Dawn",
      timeKind: "point",
    });
    const mill = await service.createEntity(project, {
      kind: "location",
      name: "The old mill",
    });
    const era = await service.createEntity(project, {
      kind: "time",
      name: "The Silver Era",
      timeKind: "period",
      timeStart: `[[${linkTarget(dawn.path)}|Dawn]]`,
      timeEnd: `[[${linkTarget(dawn.path)}|Dawn]]`,
    });
    const scene = await service.createScene(project, {
      title: "Arrival",
      // A link beside the words a scene held before its time was a note.
      times: [`[[${linkTarget(dawn.path)}|Dawn]]`, "one winter evening"],
      locations: [`[[${linkTarget(mill.path)}|The old mill]]`],
    });
    const ada = await service.createCharacter(project, {
      name: "Ada",
      worldStatus: [
        {
          label: { path: "Def/World_Status/Waiting/Waiting", display: "Waiting" },
          value: "",
          clauses: [
            {
              kind: "when",
              term: { kind: "link", path: linkTarget(dawn.path), name: "Dawn" },
            },
          ],
        },
      ],
    });
    return { project, dawn, mill, era, scene, ada };
  };

  it("follows a renamed entity into scene fields and record lines", async () => {
    const { project, dawn, scene, ada } = await projectWithReferences();

    const renamed = await service.updateEntity(project, dawn.entityId, {
      expectedRevision: dawn.revision,
      name: "First light",
    });

    const sceneFrontmatter = parseMarkdownFrontmatter(
      fakeVault.contents.get(scene.path) ?? "",
    ).frontmatter;
    // Both halves: where the link leads, and the name it is read out by.
    expect(sceneFrontmatter[FRONTMATTER_KEYS.sceneTime]).toEqual([
      `[[${linkTarget(renamed.path)}|First light]]`,
      // The author's own words are not a link and are left alone.
      "one winter evening",
    ]);
    // The overview is drawn from that frontmatter, so it says so too.
    expect(
      readMarkedSection(fakeVault.contents.get(scene.path) ?? "", "scene-fields"),
    ).toContain("|First light]]");
    expect(
      readMarkedSection(fakeVault.contents.get(ada.path) ?? "", "world-status"),
    ).toContain(`[[${linkTarget(renamed.path)}|First light]]`);
  });

  it("says which notes name a member, split by what deleting it costs them", async () => {
    const { project, dawn } = await projectWithReferences();

    const usage = await service.memberUsage(project.projectFile, dawn.path);

    expect(usage.listed).toEqual(["Arrival"]);
    expect(usage.needsDecision).toEqual(["The Silver Era"]);
    expect(usage.records).toEqual(["Ada"]);
  });

  it("says the same by where each note stands, for a reader that names notes by more than their titles", async () => {
    const { project, dawn, era, scene, ada } = await projectWithReferences();

    const usage = await service.memberUsageByPath(project.projectFile, dawn.path);

    expect(usage).toEqual({
      listed: [scene.path],
      needsDecision: [era.path],
      records: [ada.path],
    });
  });

  it("drops a deleted entity from the lists that name it, and leaves the rest", async () => {
    const { project, dawn, era, scene, ada } = await projectWithReferences();

    await service.repository.trashFile(dawn.path);
    await service.removeMemberReferences(project.projectFile, dawn.path);

    const sceneFrontmatter = parseMarkdownFrontmatter(
      fakeVault.contents.get(scene.path) ?? "",
    ).frontmatter;
    expect(sceneFrontmatter[FRONTMATTER_KEYS.sceneTime]).toEqual([
      "one winter evening",
    ]);
    // The place is a different note and keeps its place.
    expect(sceneFrontmatter[FRONTMATTER_KEYS.sceneLocation]).toHaveLength(1);
    // A period is written between two moments, and a record line is a sentence
    // the author wrote: both are left for the health check to report.
    const eraFrontmatter = parseMarkdownFrontmatter(
      fakeVault.contents.get(era.path) ?? "",
    ).frontmatter;
    expect(eraFrontmatter[FRONTMATTER_KEYS.timeStart]).toContain(
      linkTarget(dawn.path),
    );
    expect(
      readMarkedSection(fakeVault.contents.get(ada.path) ?? "", "world-status"),
    ).toContain(linkTarget(dawn.path));
  });

  it("reports an entity file renamed outside the dashboard and repairs it", async () => {
    const { project, dawn, scene } = await projectWithReferences();
    const moved = `${project.rootPath}/60_Worldbuilding/61_Time/Renamed Outside.md`;
    await service.repository.renameFile(dawn.path, moved);

    const damaged = await service.loadProject(project.projectFile);

    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "mismatched-entity-title",
        path: moved,
        expected: "Dawn",
        repairable: true,
      }),
    );

    await service.repairMissingStructureItem(project.projectFile, moved);

    expect(fakeVault.getFileByPath(dawn.path)).not.toBeNull();
    expect(fakeVault.getFileByPath(moved)).toBeNull();
    expect(
      parseMarkdownFrontmatter(fakeVault.contents.get(scene.path) ?? "")
        .frontmatter[FRONTMATTER_KEYS.sceneTime],
    ).toEqual([`[[${linkTarget(dawn.path)}|Dawn]]`, "one winter evening"]);
  });

  it("reports the ends of a period and the records that lead nowhere", async () => {
    const { project, dawn, era, ada } = await projectWithReferences();
    await service.repository.trashFile(dawn.path);

    const damaged = await service.loadProject(project.projectFile);

    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "dangling-time-span",
        path: era.path,
        names: ["60_Worldbuilding/61_Time/Dawn"],
        repairable: false,
      }),
    );
    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "dangling-record-link",
        path: ada.path,
        names: ["60_Worldbuilding/61_Time/Dawn"],
        repairable: false,
      }),
    );
  });

  it("reports a scene's dead time link and leaves plain words to the migration", async () => {
    const project = await service.createProject({ name: "Scene setting" });
    const dawn = await service.createEntity(project, {
      kind: "time",
      name: "Dawn",
      timeKind: "point",
    });
    const scene = await service.createScene(project, {
      title: "Arrival",
      // What a scene holds before its time was a note, beside a link.
      times: [`[[${linkTarget(dawn.path)}|Dawn]]`, "one winter evening"],
    });
    await service.repository.trashFile(dawn.path);

    const damaged = await service.loadProject(project.projectFile);
    const issue = damaged.structureIssues.find(
      (candidate) =>
        candidate.code === "missing-link" && candidate.path === scene.path,
    );
    // The words an author typed are not a broken link, so they are not named,
    // and what is named is named by where it was filed.
    expect(issue?.names).toEqual(["60_Worldbuilding/61_Time/Dawn"]);

    await service.repairMissingStructureItem(project.projectFile, scene.path);

    expect(
      parseMarkdownFrontmatter(fakeVault.contents.get(scene.path) ?? "")
        .frontmatter[FRONTMATTER_KEYS.sceneTime],
    ).toEqual(["one winter evening"]);
  });

  it("reports a worldbuilding note whose metadata stopped saying what it is", async () => {
    const project = await service.createProject({ name: "Entity metadata" });
    const dawn = await service.createEntity(project, {
      kind: "time",
      name: "Dawn",
      timeKind: "point",
    });
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(dawn.path)!,
      (frontmatter: Record<string, unknown>) => {
        delete frontmatter[FRONTMATTER_KEYS.entityId];
        delete frontmatter[FRONTMATTER_KEYS.worldbuildingKind];
      },
    );

    const damaged = await service.loadProject(project.projectFile);
    // Unreadable metadata takes the note out of the dashboard, which is
    // exactly when the project has to say where it went.
    expect(damaged.worldbuilding.time).toEqual([]);
    expect(damaged.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "invalid-artifact-metadata",
        path: dawn.path,
        expected: "worldbuilding",
        repairable: true,
      }),
    );

    await service.repairMissingStructureItem(project.projectFile, dawn.path);

    const repaired = await service.loadProject(project.projectFile);
    expect(repaired.worldbuilding.time!.map((entity) => entity.name)).toEqual([
      "Dawn",
    ]);
    // The kind comes from the folder, which a mangled frontmatter cannot lose.
    expect(repaired.worldbuilding.time![0]!.kind).toBe("time");
  });

  it("keeps a character's records in their sections, values and all", async () => {
    const project = await service.createProject({ name: "Character records" });
    const ada = await service.createCharacter(project, {
      name: "Ada",
      type: "major",
      // A value belongs to the record on this note; only the label is shared.
      worldStatus: [statusRecord("Age", "23"), statusRecord("Missing")],
    });
    const created = fakeVault.contents.get(ada.path) ?? "";
    expect(created).not.toContain("## World Status");
    expect(readMarkedSection(created, "world-status")?.trim()).toBe(
      [
        "> [!info] World status",
        "> [[Def/World_Status/Age/Age|Age]]: 23",
        ">",
        "> [[Def/World_Status/Missing/Missing|Missing]]",
      ].join("\n"),
    );
    expect(ada.worldStatus).toHaveLength(2);
    expect(ada.worldStatus[0]?.value).toBe("23");

    const cleared = await service.updateCharacter(project, ada.characterId, {
      expectedRevision: ada.revision,
      worldStatus: [],
      relationships: [relationRecord("Enemy", "Demon Empire")],
    });
    const content = fakeVault.contents.get(cleared.path) ?? "";
    expect(content).not.toContain("snowflake:section:world-status");
    expect(content).not.toContain("## World Status");
    expect(readMarkedSection(content, "relationships")).toContain(
      "[[Def/Relationship/Enemy/Enemy|Enemy]] -> [[Demon Empire]]",
    );
    expect(cleared.relationships).toHaveLength(1);
  });

  it("keeps the category picker's list and the role link together", async () => {
    const project = await service.createProject({ name: "Category picker" });
    const ada = await service.createCharacter(project, {
      name: "Ada",
      type: "major",
      categoryPaths: ["Race/Elf"],
    });
    // Category links point into the character kind's own file, and the role
    // is a whole path there.
    expect(ada.categories).toEqual([
      expect.stringContaining("20_Character/21_Category/Major/Major|Major]]"),
      expect.stringContaining(
        "20_Character/21_Category/Race/Elf/Elf|Race/Elf]]",
      ),
    ]);

    const repicked = await service.updateCharacter(project, ada.characterId, {
      expectedRevision: ada.revision,
      type: "supporting",
      categoryPaths: ["Gender/Female"],
    });
    expect(repicked.type).toBe("supporting");
    expect(repicked.categories).toEqual([
      expect.stringContaining("|Supporting]]"),
      expect.stringContaining("|Gender/Female]]"),
    ]);
  });

  it("takes a character's role off, from its categories or from the key that kept it before roles were categories", async () => {
    const project = await service.createProject({ name: "Role off" });
    const ada = await service.createCharacter(project, {
      name: "Ada",
      type: "major",
      categoryPaths: ["Gender/Female"],
    });
    expect(ada.type).toBe("major");

    const plain = await service.updateCharacter(project, ada.characterId, {
      expectedRevision: ada.revision,
      type: null,
    });
    expect(plain.type).toBeNull();
    expect(plain.categories).toEqual([expect.stringContaining("|Gender/Female]]")]);
    // The overview the note carries of itself says so too.
    expect(
      readMarkedSection(fakeVault.contents.get(ada.path) ?? "", "character-fields"),
    ).not.toContain("|Major]]");
    // Asked of a character that has none, it changes nothing.
    const again = await service.updateCharacter(project, ada.characterId, {
      expectedRevision: plain.revision,
      type: null,
    });
    expect([again.type, again.categories]).toEqual([null, plain.categories]);

    // Given back to a note with no category left, it is written as a
    // category, and the note is not taken for one from before the migration.
    const recast = await service.updateCharacter(project, ada.characterId, {
      expectedRevision: again.revision,
      categoryPaths: [],
    });
    expect(recast.categories).toEqual([]);
    const minor = await service.updateCharacter(project, ada.characterId, {
      expectedRevision: recast.revision,
      type: "minor",
    });
    expect([minor.type, minor.unmigrated]).toEqual(["minor", false]);
    expect(minor.categories).toEqual([expect.stringContaining("|Minor]]")]);
    expect(
      parseMarkdownFrontmatter(fakeVault.contents.get(ada.path) ?? "").frontmatter[
        FRONTMATTER_KEYS.characterType
      ],
    ).toBeUndefined();

    // A note the migration has not reached keeps its role under a key of its own.
    const ben = await service.createCharacter(project, { name: "Ben" });
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(ben.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.characterType] = "minor";
      },
    );
    const legacy = (await service.loadProject(project.projectFile)).characters.find(
      (candidate) => candidate.characterId === ben.characterId,
    )!;
    expect(legacy.type).toBe("minor");
    const cleared = await service.updateCharacter(project, ben.characterId, {
      expectedRevision: legacy.revision,
      type: null,
    });
    expect(cleared.type).toBeNull();
    expect(
      parseMarkdownFrontmatter(fakeVault.contents.get(ben.path) ?? "").frontmatter[
        FRONTMATTER_KEYS.characterType
      ],
    ).toBeUndefined();
  });

  it("gives a character only the categories it was handed", async () => {
    const project = await service.createProject({ name: "No role" });

    // The form no longer names a role, so nothing may invent one: a character
    // is whatever categories it was given, and a role is one of those.
    const nobody = await service.createCharacter(project, { name: "Nobody" });
    expect(nobody.categories).toEqual([]);
    expect(nobody.type).toBeNull();
    const frontmatter = parseMarkdownFrontmatter(
      fakeVault.contents.get(nobody.path) ?? "",
    ).frontmatter;
    expect(frontmatter[FRONTMATTER_KEYS.characterType]).toBeUndefined();

    const elf = await service.createCharacter(project, {
      name: "Elf",
      categoryPaths: ["Race/Elf"],
    });
    expect(elf.categories).toEqual([
      expect.stringContaining("21_Category/Race/Elf/Elf|Race/Elf]]"),
    ]);
    expect(elf.type).toBeNull();

    // Picking the seeded role category is how a role is chosen now.
    const major = await service.updateCharacter(project, elf.characterId, {
      expectedRevision: elf.revision,
      categoryPaths: ["Race/Elf", "Major"],
    });
    expect(major.type).toBe("major");
    expect(major.categories).toHaveLength(2);
  });

  it("writes a new category's description into the node's own note", async () => {
    const project = await service.createProject({ name: "Described" });

    const added = await service.addDefinitionPath(
      project,
      "character",
      "category",
      "Race/Elf",
      "Long-lived, and never in a hurry.",
    );
    expect(added.ok).toBe(true);
    const categoryRoot = `${project.rootPath}/20_Character/21_Category`;
    const elfNote = fakeVault.contents.get(`${categoryRoot}/Race/Elf/Elf.md`) ?? "";
    // A property, so nothing about how the note reads can lose it, and the
    // block below reads it back out with the path it was filed under.
    expect(
      parseMarkdownFrontmatter(elfNote).frontmatter[FRONTMATTER_KEYS.description],
    ).toBe("Long-lived, and never in a hurry.");
    expect(readMarkedSection(elfNote, "definition-fields")?.trim()).toBe(
      [
        "> [!info] Category",
        "> **Name**: Race/Elf",
        ">",
        "> **Description**: Long-lived, and never in a hurry.",
      ].join("\n"),
    );
    // The description belongs to the node the author named, not its parent.
    const raceNote = fakeVault.contents.get(`${categoryRoot}/Race/Race.md`) ?? "";
    expect(raceNote).not.toContain("Long-lived");
    expect(readMarkedSection(raceNote, "definition-fields")?.trim()).toBe(
      ["> [!info] Category", "> **Name**: Race"].join("\n"),
    );
    expect(
      await service.listDefinitionPaths(project, "character", "category"),
    ).toEqual(["Major", "Minor", "Race", "Race/Elf", "Supporting"]);
  });

  it("reads a folder named after its parent as its own node, one level down", async () => {
    const project = await service.createProject({ name: "Chain" });
    const categoryRoot = `${project.rootPath}/20_Character/21_Category`;

    // Four folders, each a node, where the second and the fourth wear the
    // name of the folder above them: a walk that stripped a leaf for
    // matching its parent read each of those as the parent, twice over.
    const added = await service.addDefinitionPath(
      project,
      "character",
      "category",
      "aaab/aaab/aaaa/aaaa",
      "The deepest.",
    );
    expect(added).toEqual({
      ok: true,
      createdPaths: [
        "aaab",
        "aaab/aaab",
        "aaab/aaab/aaaa",
        "aaab/aaab/aaaa/aaaa",
      ],
    });
    expect(
      await service.listDefinitionPaths(project, "character", "category"),
    ).toEqual([
      "aaab",
      "aaab/aaab",
      "aaab/aaab/aaaa",
      "aaab/aaab/aaaa/aaaa",
      "Major",
      "Minor",
      "Supporting",
    ]);
    // Every note names its own folder's path, and the description landed on
    // the node it was given to.
    for (const [note, path] of [
      ["aaab/aaab.md", "aaab"],
      ["aaab/aaab/aaab.md", "aaab/aaab"],
      ["aaab/aaab/aaaa/aaaa.md", "aaab/aaab/aaaa"],
      ["aaab/aaab/aaaa/aaaa/aaaa.md", "aaab/aaab/aaaa/aaaa"],
    ] as const) {
      const text = fakeVault.contents.get(`${categoryRoot}/${note}`) ?? "";
      expect(readMarkedSection(text, "definition-fields")).toContain(
        `> **Name**: ${path}`,
      );
    }
    const deepest =
      fakeVault.contents.get(`${categoryRoot}/aaab/aaab/aaaa/aaaa/aaaa.md`) ??
      "";
    expect(
      parseMarkdownFrontmatter(deepest).frontmatter[
        FRONTMATTER_KEYS.description
      ],
    ).toBe("The deepest.");

    // A member on the middle node is counted on that node, which stands in
    // the forest rather than reading as a hole beside a twin of its parent.
    await service.createCharacter(project, {
      name: "Middle",
      categoryPaths: ["aaab/aaab"],
    });
    const forest = await service.listDefinitionForest(
      project.projectFile,
      "category",
    );
    expect(
      forest.character!.nodes.map((node) => [
        node.taxonomyPath,
        node.depth,
        node.missing,
      ]),
    ).toEqual([
      ["aaab", 1, false],
      ["aaab/aaab", 2, false],
      ["aaab/aaab/aaaa", 3, false],
      ["aaab/aaab/aaaa/aaaa", 4, false],
      ["Major", 1, false],
      ["Minor", 1, false],
      ["Supporting", 1, false],
    ]);
    expect(
      forest.character!.nodes.find((node) => node.taxonomyPath === "aaab/aaab"),
    ).toMatchObject({
      selfPath: `${categoryRoot}/aaab/aaab/aaab.md`,
      missingSelf: false,
      usage: { listed: ["Middle"], records: [] },
    });
  });

  it("renames a node to its parent's name without walking its links up a level", async () => {
    const project = await service.createProject({ name: "Renamed twin" });
    const categoryRoot = `${project.rootPath}/20_Character/21_Category`;
    await service.addDefinitionPath(
      project,
      "character",
      "category",
      "Race/Elf",
      "Pointy.",
    );
    const elf = await service.createCharacter(project, {
      name: "Elfy",
      categoryPaths: ["Race/Elf"],
    });
    expect(elf.categories).toEqual([`[[${categoryRoot}/Race/Elf/Elf|Race/Elf]]`]);

    const renamed = await service.renameDefinitionNode(
      project,
      "character",
      "category",
      "Race/Elf",
      "Race",
    );
    expect(renamed).toEqual({ ok: true, taxonomyPath: "Race/Race" });
    // The link follows the node to Race/Race's own note, not to Race's.
    const refreshed = await service.loadProject(project.projectFile);
    expect(
      refreshed.characters.find((character) => character.name === "Elfy")
        ?.categories,
    ).toEqual([`[[${categoryRoot}/Race/Race/Race|Race/Race]]`]);
    const note = fakeVault.contents.get(`${categoryRoot}/Race/Race/Race.md`) ?? "";
    expect(readMarkedSection(note, "definition-fields")).toContain(
      "> **Name**: Race/Race",
    );
    expect(
      parseMarkdownFrontmatter(note).frontmatter[FRONTMATTER_KEYS.description],
    ).toBe("Pointy.");
    expect(
      await service.listDefinitionPaths(project, "character", "category"),
    ).toEqual(["Major", "Minor", "Race", "Race/Race", "Supporting"]);
  });

  it("scopes definition vocabularies to the kind that owns the tree", async () => {
    const project = await service.createProject({ name: "Scoped vocab" });

    // A path added for one kind lands in that kind's tree and nowhere else.
    const added = await service.addDefinitionPath(
      project,
      "item",
      "world-status",
      "Cursed",
    );
    expect(added.ok).toBe(true);
    expect(
      await service.listDefinitionPaths(project, "item", "world-status"),
    ).toEqual(["Cursed"]);
    expect(
      await service.listDefinitionPaths(project, "character", "world-status"),
    ).toEqual(["Deceased", "Injured", "Missing"]);

    // Names only have to be free among siblings, so two kinds may share one.
    for (const kind of ["location", "item"] as const) {
      const result = await service.addDefinitionPath(
        project,
        kind,
        "category",
        "Origin",
      );
      expect(result.ok).toBe(true);
    }
    expect(await service.listDefinitionPaths(project, "location", "category")).toEqual([
      "Origin",
    ]);
    // And two parents in one tree may both hold the same name now.
    for (const path of ["Political/Empire", "Military/Empire"] as const) {
      const result = await service.addDefinitionPath(
        project,
        "item",
        "category",
        path,
      );
      expect(result.ok).toBe(true);
    }
    expect(await service.listDefinitionPaths(project, "item", "category")).toEqual([
      "Military",
      "Military/Empire",
      "Origin",
      "Political",
      "Political/Empire",
    ]);
  });

  it("reuses a sibling that differs only in case, and holds the depth cap", async () => {
    const project = await service.createProject({ name: "Folded nodes" });
    expect(
      (await service.addDefinitionPath(project, "item", "category", "origin/Old"))
        .ok,
    ).toBe(true);
    // "Origin" folds to the folder "origin" already is: no twin is minted,
    // which is also all a case-blind file system would have allowed.
    expect(
      (await service.addDefinitionPath(project, "item", "category", "Origin/New"))
        .ok,
    ).toBe(true);
    expect(await service.listDefinitionPaths(project, "item", "category")).toEqual([
      "origin",
      "origin/New",
      "origin/Old",
    ]);
    const eight = Array.from({ length: 8 }, (_, index) => `L${index + 1}`).join(
      "/",
    );
    expect(
      await service.addDefinitionPath(project, "item", "category", eight),
    ).toEqual({ ok: false, code: "too-deep", segment: eight });
    expect(
      await service.addDefinitionPath(project, "item", "category", "Race/_self"),
    ).toEqual({ ok: false, code: "invalid-segment", segment: "_self" });
  });

  it("names each vocabulary's block for the vocabulary it belongs to", async () => {
    const project = await service.createProject({ name: "Node blocks" });
    const characterFolder = `${project.rootPath}/20_Character`;
    for (const [id, root, path, title] of [
      ["world-status", "22_World_Status", "Health/Injured", "World status"],
      ["relationship", "23_Relationship", "Family/Father", "Relationship"],
    ] as const) {
      const added = await service.addDefinitionPath(
        project,
        "character",
        id,
        path,
        "What it means.",
      );
      expect(added.ok).toBe(true);
      const note =
        fakeVault.contents.get(
          `${characterFolder}/${root}/${path}/${path.split("/").pop() ?? ""}.md`,
        ) ?? "";
      expect(
        parseMarkdownFrontmatter(note).frontmatter[FRONTMATTER_KEYS.description],
      ).toBe("What it means.");
      expect(readMarkedSection(note, "definition-fields")?.trim()).toBe(
        [
          `> [!info] ${title}`,
          `> **Name**: ${path}`,
          ">",
          "> **Description**: What it means.",
        ].join("\n"),
      );
      // The parent the path passed through is a node too, with nothing of its
      // own to say: no empty property, no empty line.
      const parent =
        fakeVault.contents.get(
          `${characterFolder}/${root}/${path.split("/")[0]}/${path.split("/")[0]}.md`,
        ) ?? "";
      expect(parseMarkdownFrontmatter(parent).frontmatter).not.toHaveProperty(
        FRONTMATTER_KEYS.description,
      );
      expect(parent).not.toContain("Description");
    }
  });

  it("brings a node written by an older build current, and follows its description", async () => {
    const project = await service.createProject({ name: "Node upgrade" });
    const categoryRoot = `${project.rootPath}/20_Character/21_Category`;
    // What the first folder-tree build wrote: the old document type, no id
    // of its own, and the description as a line of prose in the body.
    await fakeVault.createFolder(`${categoryRoot}/Race`);
    await fakeVault.create(
      `${categoryRoot}/Race/Race.md`,
      [
        "---",
        JSON.stringify({
          "snowflake-schema": 2,
          "snowflake-document": "definition-node",
          "snowflake-project-id": project.id,
        }),
        "---",
        "Where a character comes from.",
        "",
      ].join("\n"),
    );

    await service.migrateMemberNotes(project.projectFile);

    const upgraded = fakeVault.contents.get(`${categoryRoot}/Race/Race.md`) ?? "";
    const frontmatter = parseMarkdownFrontmatter(upgraded).frontmatter;
    expect(frontmatter[FRONTMATTER_KEYS.document]).toBe("definition");
    expect(frontmatter[FRONTMATTER_KEYS.definitionId]).toMatch(/^definition-/u);
    expect(readMarkedSection(upgraded, "definition-fields")?.trim()).toBe(
      ["> [!info] Category", "> **Name**: Race"].join("\n"),
    );
    // The prose it already held is the author's, and it stays under the block.
    expect(upgraded).toContain("Where a character comes from.");

    // A description written in the properties reaches the block below it.
    await service.repository.updateFrontmatter(`${categoryRoot}/Race/Race.md`, {
      [FRONTMATTER_KEYS.description]: "Where a character comes from.",
    });
    await service.syncDefinitionNodeAt(
      project.projectFile,
      `${categoryRoot}/Race/Race.md`,
    );
    expect(
      readMarkedSection(
        fakeVault.contents.get(`${categoryRoot}/Race/Race.md`) ?? "",
        "definition-fields",
      )?.trim(),
    ).toBe(
      [
        "> [!info] Category",
        "> **Name**: Race",
        ">",
        "> **Description**: Where a character comes from.",
      ].join("\n"),
    );
  });

  it("materializes node notes for folders made by hand", async () => {
    const project = await service.createProject({ name: "Materialized" });
    const itemRoot = `${project.rootPath}/60_Worldbuilding/63_Item/631_Category`;
    await fakeVault.createFolder(`${itemRoot}/Weapons`);
    await fakeVault.createFolder(`${itemRoot}/Weapons/Swords`);

    await service.materializeDefinitionNodesBelow(
      project.projectFile,
      `${itemRoot}/Weapons`,
    );

    expect(fakeVault.contents.has(`${itemRoot}/Weapons/Weapons.md`)).toBe(true);
    expect(fakeVault.contents.has(`${itemRoot}/Weapons/Swords/Swords.md`)).toBe(
      true,
    );
    // A folder outside every tree is quietly nothing to do.
    await fakeVault.createFolder(`${project.rootPath}/80_Material/Maps`);
    await service.materializeDefinitionNodesBelow(
      project.projectFile,
      `${project.rootPath}/80_Material/Maps`,
    );
    expect(
      fakeVault.contents.has(`${project.rootPath}/80_Material/Maps/Maps.md`),
    ).toBe(false);
  });

  const familyRecord = (
    relationshipRoot: string,
    target: { path: string; name: string },
  ): RecordLine => ({
    label: { path: `${relationshipRoot}/Family/Family`, display: "Family" },
    value: "",
    clauses: [
      {
        kind: "target",
        term: {
          kind: "link",
          path: target.path.replace(/\.md$/u, ""),
          name: target.name,
        },
      },
    ],
  });

  it("reads one vocabulary as a forest: order, meaning, use, and holes", async () => {
    const project = await service.createProject({ name: "Forest" });
    const characterFolder = `${project.rootPath}/20_Character`;
    const categoryRoot = `${characterFolder}/21_Category`;
    const relationshipRoot = `${characterFolder}/23_Relationship`;
    await service.addDefinitionPath(
      project,
      "character",
      "category",
      "Race/Elf",
      "Long-lived.",
    );
    const bobby = await service.createCharacter(project, { name: "Bobby" });
    await service.createCharacter(project, {
      name: "Alice",
      categoryPaths: ["Race/Elf"],
      relationships: [familyRecord(relationshipRoot, bobby)],
    });
    // A folder made by hand and never materialized, and a subtree felled by
    // hand while a note still names it.
    await fakeVault.createFolder(`${categoryRoot}/Bare`);
    fakeVault.delete(`${relationshipRoot}/Family`);

    const forest = await service.listDefinitionForest(
      project.projectFile,
      "category",
    );
    expect(forest.character!.rootPath).toBe(categoryRoot);
    expect(
      forest.character!.nodes.map((node) => [node.taxonomyPath, node.depth]),
    ).toEqual([
      ["Bare", 1],
      ["Major", 1],
      ["Minor", 1],
      ["Race", 1],
      ["Race/Elf", 2],
      ["Supporting", 1],
    ]);
    const elf = forest.character!.nodes.find(
      (node) => node.taxonomyPath === "Race/Elf",
    );
    expect(elf).toMatchObject({
      name: "Elf",
      description: "Long-lived.",
      missing: false,
      missingSelf: false,
      usage: { listed: ["Alice"], records: [] },
    });
    expect(elf?.selfPath).toBe(`${categoryRoot}/Race/Elf/Elf.md`);
    expect(
      forest.character!.nodes.find((node) => node.taxonomyPath === "Bare"),
    ).toMatchObject({ missingSelf: true, missing: false, description: "" });

    // The felled entry still stands in its tree, marked as the hole it is,
    // with the note that names it counted.
    const relationships = await service.listDefinitionForest(
      project.projectFile,
      "relationship",
    );
    expect(
      relationships.character!.nodes.map((node) => [
        node.taxonomyPath,
        node.missing,
      ]),
    ).toEqual([
      ["Ally", false],
      ["Enemy", false],
      ["Family", true],
      ["Friend", false],
      ["Member", false],
    ]);
    expect(
      relationships.character!.nodes.find(
        (node) => node.taxonomyPath === "Family",
      )?.usage,
    ).toEqual({ listed: [], records: ["Alice"] });
    // Every other kind answers with the tree it has: seeded or empty.
    expect(relationships.scene!.nodes).toEqual([]);

    // The walk stops at the depth cap, hand-made folders or not.
    const deep = Array.from({ length: 8 }, (_, index) => `D${index + 1}`).join(
      "/",
    );
    await fakeVault.ensureFolders(`${categoryRoot}/${deep}`);
    const capped = await service.listDefinitionForest(
      project.projectFile,
      "category",
    );
    expect(
      capped.character!.nodes
        .filter((node) => node.taxonomyPath.startsWith("D1"))
        .map((node) => node.depth),
    ).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("renames a node and walks every member link into the moved subtree", async () => {
    const project = await service.createProject({ name: "Renamed vocab" });
    const characterFolder = `${project.rootPath}/20_Character`;
    const categoryRoot = `${characterFolder}/21_Category`;
    const relationshipRoot = `${characterFolder}/23_Relationship`;
    await service.addDefinitionPath(project, "character", "category", "Race/Elf");
    const bobby = await service.createCharacter(project, { name: "Bobby" });
    const alice = await service.createCharacter(project, {
      name: "Alice",
      categoryPaths: ["Race/Elf"],
      relationships: [familyRecord(relationshipRoot, bobby)],
    });

    const renamed = await service.renameDefinitionNode(
      project.projectFile,
      "character",
      "category",
      "Race",
      "Kind",
    );
    expect(renamed).toEqual({ ok: true, taxonomyPath: "Kind" });
    // The folders moved, and every node file below spells its new path.
    expect(fakeVault.contents.has(`${categoryRoot}/Kind/Elf/Elf.md`)).toBe(
      true,
    );
    expect(fakeVault.contents.has(`${categoryRoot}/Race/Race.md`)).toBe(false);
    expect(
      readMarkedSection(
        fakeVault.contents.get(`${categoryRoot}/Kind/Elf/Elf.md`) ?? "",
        "definition-fields",
      ),
    ).toContain("> **Name**: Kind/Elf");
    // The member's stored link moved with it, target and shown name both,
    // and the callout that re-emits it followed.
    const frontmatter = await service.readManagedFrontmatter(alice.path);
    expect(frontmatter[FRONTMATTER_KEYS.category]).toEqual([
      `[[${categoryRoot}/Kind/Elf/Elf|Kind/Elf]]`,
    ]);
    expect(
      readMarkedSection(
        fakeVault.contents.get(alice.path) ?? "",
        "character-fields",
      ),
    ).toContain(`[[${categoryRoot}/Kind/Elf/Elf|Kind/Elf]]`);
    // And the health check has nothing left to say about the rename.
    const snapshot = await service.loadProject(project.projectFile);
    expect(
      snapshot.structureIssues.filter((issue) =>
        ["stale-definition-alias", "unresolved-definition-link"].includes(
          issue.code,
        ),
      ),
    ).toEqual([]);

    // Record labels ride a rename of their own tree the same way.
    expect(
      await service.renameDefinitionNode(
        project.projectFile,
        "character",
        "relationship",
        "Family",
        "Kin",
      ),
    ).toEqual({ ok: true, taxonomyPath: "Kin" });
    const aliceAfter = fakeVault.contents.get(alice.path) ?? "";
    expect(readMarkedSection(aliceAfter, "relationships")).toContain(
      `[[${relationshipRoot}/Kin/Kin|Kin]]`,
    );
    expect(aliceAfter).not.toContain("Family/Family");

    // Refusals: a name the file system will not take, and a sibling already
    // answering to it under fold.
    expect(
      await service.renameDefinitionNode(
        project.projectFile,
        "character",
        "category",
        "Kind",
        "_self",
      ),
    ).toEqual({ ok: false, code: "invalid-segment", segment: "_self" });
    await service.addDefinitionPath(project, "character", "category", "Old");
    expect(
      await service.renameDefinitionNode(
        project.projectFile,
        "character",
        "category",
        "Old",
        "kind",
      ),
    ).toEqual({ ok: false, code: "taken", segment: "kind" });
  });

  it("deletes a node's subtree, drops its category links, and leaves records to the check", async () => {
    const project = await service.createProject({ name: "Felled vocab" });
    const characterFolder = `${project.rootPath}/20_Character`;
    const categoryRoot = `${characterFolder}/21_Category`;
    const relationshipRoot = `${characterFolder}/23_Relationship`;
    await service.addDefinitionPath(project, "character", "category", "Race/Elf");
    const bobby = await service.createCharacter(project, { name: "Bobby" });
    const alice = await service.createCharacter(project, {
      name: "Alice",
      categoryPaths: ["Race/Elf"],
      relationships: [familyRecord(relationshipRoot, bobby)],
    });

    await service.deleteDefinitionNode(
      project.projectFile,
      "character",
      "category",
      "Race",
    );
    expect(fakeFileManager.trashCalls).toContain(`${categoryRoot}/Race`);
    expect(fakeVault.getAbstractFileByPath(`${categoryRoot}/Race`)).toBeNull();
    expect(fakeVault.contents.has(`${categoryRoot}/Race/Elf/Elf.md`)).toBe(
      false,
    );
    // The category entry simply went, list and callout both.
    expect(
      (await service.readManagedFrontmatter(alice.path))[
        FRONTMATTER_KEYS.category
      ],
    ).toEqual([]);
    expect(
      readMarkedSection(
        fakeVault.contents.get(alice.path) ?? "",
        "character-fields",
      ),
    ).not.toContain("Race/Elf");

    await service.deleteDefinitionNode(
      project.projectFile,
      "character",
      "relationship",
      "Family",
    );
    // The record line is the author's sentence: it stays, and the check
    // reports the entry it names as one the project no longer has.
    expect(
      readMarkedSection(
        fakeVault.contents.get(alice.path) ?? "",
        "relationships",
      ),
    ).toContain("Family");
    const snapshot = await service.loadProject(project.projectFile);
    expect(
      snapshot.structureIssues.find(
        (issue) => issue.code === "unresolved-definition-link",
      ),
    ).toMatchObject({
      path: alice.path,
      names: ["20_Character/23_Relationship/Family"],
    });
  });

  it("updates a node's description in property and block, and clears it clean", async () => {
    const project = await service.createProject({ name: "Meanings" });
    const categoryRoot = `${project.rootPath}/20_Character/21_Category`;
    await service.addDefinitionPath(project, "character", "category", "Race");

    await service.updateDefinitionDescription(
      project.projectFile,
      "character",
      "category",
      "Race",
      "Where one comes from.",
    );
    let note = fakeVault.contents.get(`${categoryRoot}/Race/Race.md`) ?? "";
    expect(
      parseMarkdownFrontmatter(note).frontmatter[FRONTMATTER_KEYS.description],
    ).toBe("Where one comes from.");
    expect(readMarkedSection(note, "definition-fields")).toContain(
      "> **Description**: Where one comes from.",
    );

    // Emptied, the description takes its property and its block line along.
    await service.updateDefinitionDescription(
      project.projectFile,
      "character",
      "category",
      "Race",
      "",
    );
    note = fakeVault.contents.get(`${categoryRoot}/Race/Race.md`) ?? "";
    expect(parseMarkdownFrontmatter(note).frontmatter).not.toHaveProperty(
      FRONTMATTER_KEYS.description,
    );
    expect(readMarkedSection(note, "definition-fields")).not.toContain(
      "Description",
    );
  });


  it("rewrites a 0.7.0 base's role column and sheets onto category links", async () => {
    const project = await service.createProject({ name: "Old base" });
    const basePath = `${project.rootPath}/20_Character/Characters.base`;
    const legacyFormula =
      'if(note["snowflake-character-type"] == "major", "Major", if(note["snowflake-character-type"] == "supporting", "Supporting", if(note["snowflake-character-type"] == "minor", "Minor", note["snowflake-character-type"])))';
    // The exact shape 0.7.0 generated, with one column the author added:
    // the migration must mend the role spellings and touch nothing else.
    fakeVault.contents.set(
      basePath,
      [
        "filters:",
        "  and:",
        '    - note["snowflake-document"] == "character"',
        "formulas:",
        `  character_type: ${legacyFormula}`,
        "views:",
        "  - type: table",
        "    name: Major Character Sheet",
        "    filters:",
        "      and:",
        '        - note["snowflake-character-type"] == "major"',
        "    order:",
        "      - formula.character_type",
        "      - my-own-column",
        "",
      ].join("\n"),
    );

    await service.migrateMemberNotes(project.projectFile);
    const once = fakeVault.contents.get(basePath) ?? "";
    const roleLink = `[[${project.rootPath}/20_Character/21_Category/Major/Major|Major]]`;
    // The column reads the category links now, falling through to the key
    // for notes the migration has not reached; the sheet filters on either.
    expect(once).toContain(
      `  character_type: if(note["snowflake-category"], if(note["snowflake-category"].contains("${roleLink}"),`,
    );
    expect(once).toContain(
      [
        "        - or:",
        `            - note["snowflake-category"].contains("${roleLink}")`,
        '            - note["snowflake-character-type"] == "major"',
      ].join("\n"),
    );
    expect(once).toContain("      - my-own-column");

    // A second migration leaves the base exactly as it stands: the legacy
    // formula survives inside today's as its fallback, and matching it
    // there would nest the formula into itself.
    await service.migrateMemberNotes(project.projectFile);
    expect(fakeVault.contents.get(basePath)).toBe(once);
  });

  it("stamps a 0.7.0 scene with the schema it now follows", async () => {
    const project = await service.createProject({ name: "Old scene" });
    const scene = await service.createScene(project, "Arrival");
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(scene.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.schema] = 1;
      },
    );

    const before = await service.loadProject(project.projectFile);
    expect(before.scenes[0]?.unmigrated).toBe(true);

    const counts = await service.migrateMemberNotes(project.projectFile);
    expect(counts.migrated).toBeGreaterThanOrEqual(1);
    expect(
      (await service.readManagedFrontmatter(scene.path))[FRONTMATTER_KEYS.schema],
    ).toBe(SCHEMA_VERSION);
    expect(await service.migrateMemberNotes(project.projectFile)).toEqual({
      migrated: 0,
      skipped: 0,
      created: [],
    });
  });


  it("reports and repairs definition tree damage", async () => {
    const project = await service.createProject({ name: "Tree health" });
    const categoryRoot = `${project.rootPath}/20_Character/21_Category`;
    const ada = await service.createCharacter(project, {
      name: "Ada",
      categoryPaths: ["Race/Elf"],
    });
    await service.addDefinitionPath(project, "character", "category", "Kin/Elf");

    // A folder rename walks through the targets and leaves the aliases: the
    // stored link points at Kin/Elf while still showing Race/Elf.
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(ada.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.category] = [
          `[[${categoryRoot}/Kin/Elf/Elf|Race/Elf]]`,
        ];
      },
    );
    let snapshot = await service.loadProject(project.projectFile);
    expect(snapshot.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "stale-definition-alias",
        path: ada.path,
        repairable: true,
      }),
    );
    await service.repairMissingStructureItem(project.projectFile, ada.path);
    expect(
      parseMarkdownFrontmatter(fakeVault.contents.get(ada.path) ?? "")
        .frontmatter[FRONTMATTER_KEYS.category],
    ).toEqual([`[[${categoryRoot}/Kin/Elf/Elf|Kin/Elf]]`]);
    // The callout follows in the same repair, not on some later reconcile:
    // the issue must be gone the moment the repair returns.
    expect(
      readMarkedSection(fakeVault.contents.get(ada.path) ?? "", "character-fields"),
    ).toContain(`[[${categoryRoot}/Kin/Elf/Elf|Kin/Elf]]`);
    expect(
      (await service.loadProject(project.projectFile)).structureIssues.filter(
        (issue) => issue.code === "stale-definition-alias",
      ),
    ).toEqual([]);

    // Two issues on one note, under one path and no field: a link that
    // leads nowhere beside one that shows a name its target no longer goes
    // by. The one named by its code is the one mended.
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(ada.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.category] = [
          `[[${categoryRoot}/Gone/Gone|Gone]]`,
          `[[${categoryRoot}/Kin/Elf/Elf|Race/Elf]]`,
        ];
      },
    );
    const paired = (await service.loadProject(project.projectFile)).structureIssues
      .filter((issue) => issue.path === ada.path)
      .map((issue) => issue.code);
    expect(paired).toEqual(["unresolved-definition-link", "stale-definition-alias"]);
    await service.repairMissingStructureItem(
      project.projectFile,
      ada.path,
      undefined,
      "stale-definition-alias",
    );
    expect(
      (await service.loadProject(project.projectFile)).structureIssues
        .filter((issue) => issue.path === ada.path)
        .map((issue) => issue.code),
    ).toEqual(["unresolved-definition-link"]);
    expect(fakeVault.getFileByPath(`${categoryRoot}/Gone/Gone.md`)).toBeNull();
    await service.repairMissingStructureItem(
      project.projectFile,
      ada.path,
      undefined,
      "unresolved-definition-link",
    );
    expect(fakeVault.getFileByPath(`${categoryRoot}/Gone/Gone.md`)).not.toBeNull();

    // A node folder whose note was deleted by hand.
    fakeVault.delete(`${categoryRoot}/Kin/Elf/Elf.md`);
    snapshot = await service.loadProject(project.projectFile);
    expect(snapshot.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "missing-definition-node",
        path: `${categoryRoot}/Kin/Elf`,
        repairable: true,
      }),
    );
    await service.repairMissingStructureItem(
      project.projectFile,
      `${categoryRoot}/Kin/Elf`,
    );
    const restored = fakeVault.contents.get(`${categoryRoot}/Kin/Elf/Elf.md`);
    expect(restored).toBeDefined();
    expect(
      parseMarkdownFrontmatter(restored ?? "").frontmatter[
        FRONTMATTER_KEYS.document
      ],
    ).toBe("definition");

    // A link pointing at a node nobody made.
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(ada.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.category] = [
          `[[${categoryRoot}/Ghost/Ghost|Ghost]]`,
        ];
      },
    );
    snapshot = await service.loadProject(project.projectFile);
    expect(snapshot.structureIssues).toContainEqual(
      expect.objectContaining({
        code: "unresolved-definition-link",
        path: ada.path,
        // Named under its own tree: every member kind keeps one, and the same
        // entry name under two of them is two different entries.
        names: ["20_Character/21_Category/Ghost"],
        repairable: true,
      }),
    );
    const writes: Array<{ path: string; userInput: boolean }> = [];
    service.repository.onBodyWrite = (path, _before, _after, userInput) => {
      writes.push({ path, userInput });
    };
    await service.repairMissingStructureItem(project.projectFile, ada.path);
    expect(fakeVault.contents.has(`${categoryRoot}/Ghost/Ghost.md`)).toBe(true);
    // The repair made the node as the plugin's own write: a mended link
    // credits nobody.
    expect(writes.map((write) => write.path)).toContain(
      `${categoryRoot}/Ghost/Ghost.md`,
    );
    expect(writes.filter((write) => write.userInput)).toEqual([]);
  });

  it("stamps schema 2 across the project when migrating and restores the worldbuilding tree", async () => {
    const project = await service.createProject({ name: "Schema stamp" });
    const ada = await service.createCharacter(project, { name: "Ada", type: "major" });
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(ada.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.schema] = 1;
        frontmatter[FRONTMATTER_KEYS.characterType] = "major";
        delete frontmatter[FRONTMATTER_KEYS.category];
      },
    );
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(project.projectFile)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.schema] = 1;
      },
    );
    // The whole seeded category tree goes, leaf notes first: the fake's
    // delete does not cascade the way the app's does.
    const categoryRoot = `${project.rootPath}/20_Character/21_Category`;
    for (const node of ["Major", "Supporting", "Minor"]) {
      fakeVault.delete(`${categoryRoot}/${node}/${node}.md`);
      fakeVault.delete(`${categoryRoot}/${node}`);
    }
    fakeVault.delete(categoryRoot);
    // The system templates are stamped too, so a migrated project is not
    // left with a page of repairable template flags.
    const templatePath = `${project.rootPath}/00_System/011_Template_One_Sentence_Summary.md`;
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(templatePath)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.schema] = 1;
      },
    );

    const result = await service.migrateMemberNotes(project.projectFile);
    expect(result.skipped).toBe(0);

    const templateFrontmatter = parseMarkdownFrontmatter(
      fakeVault.contents.get(templatePath) ?? "",
    ).frontmatter;
    expect(templateFrontmatter[FRONTMATTER_KEYS.schema]).toBe(SCHEMA_VERSION);
    const migratedSnapshot = await service.loadProject(project.projectFile);
    expect(migratedSnapshot.structureIssues).toEqual([]);

    const characterFrontmatter = parseMarkdownFrontmatter(
      fakeVault.contents.get(ada.path) ?? "",
    ).frontmatter;
    expect(characterFrontmatter[FRONTMATTER_KEYS.schema]).toBe(SCHEMA_VERSION);
    expect(characterFrontmatter[FRONTMATTER_KEYS.characterType]).toBeUndefined();
    expect(characterFrontmatter[FRONTMATTER_KEYS.category]).toEqual([
      expect.stringContaining("20_Character/21_Category/Major/Major|Major]]"),
    ]);
    const projectFrontmatter = await service.readManagedFrontmatter(project.projectFile);
    expect(projectFrontmatter[FRONTMATTER_KEYS.schema]).toBe(SCHEMA_VERSION);
    expect(
      fakeVault.contents.has(
        `${project.rootPath}/20_Character/21_Category/Major/Major.md`,
      ),
    ).toBe(true);
  });

  it("writes a character's properties in one order and holds them there", async () => {
    const project = await service.createProject({ name: "Property order" });
    const ada = await service.createCharacter(project, {
      name: "Ada",
      type: "major",
      progressStatus: "in-progress",
      oneSentenceStoryline: "She counts what nobody else will.",
    });
    const orderOf = (path: string): string[] =>
      Object.keys(
        parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "").frontmatter,
      );
    const expected = [
      FRONTMATTER_KEYS.schema,
      FRONTMATTER_KEYS.document,
      FRONTMATTER_KEYS.projectId,
      FRONTMATTER_KEYS.characterId,
      FRONTMATTER_KEYS.characterName,
      FRONTMATTER_KEYS.rank,
      FRONTMATTER_KEYS.category,
      FRONTMATTER_KEYS.oneSentenceStoryline,
      FRONTMATTER_KEYS.motivation,
      FRONTMATTER_KEYS.goal,
      FRONTMATTER_KEYS.conflict,
      FRONTMATTER_KEYS.growth,
      FRONTMATTER_KEYS.progressStatus,
    ];
    expect(orderOf(ada.path)).toEqual(expected);

    // An alias arrives long after the note was made, and belongs under the
    // name rather than at the end of the list.
    await service.updateCharacter(project.projectFile, ada.characterId, {
      aliases: ["The Countess"],
      expectedRevision: ada.revision,
    });
    expect(orderOf(ada.path)).toEqual([
      ...expected.slice(0, 5),
      "aliases",
      ...expected.slice(5),
    ]);
  });

  it("writes a scene's properties in one order and holds them there", async () => {
    const project = await service.createProject({ name: "Scene order" });
    const scene = await service.createScene(project, {
      title: "Dawn",
      conflict: "The tide turns first.",
      progressStatus: "in-progress",
    });
    const orderOf = (path: string): string[] =>
      Object.keys(
        parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "").frontmatter,
      );
    const expected = [
      FRONTMATTER_KEYS.schema,
      FRONTMATTER_KEYS.document,
      FRONTMATTER_KEYS.projectId,
      FRONTMATTER_KEYS.sceneId,
      FRONTMATTER_KEYS.sceneTitle,
      FRONTMATTER_KEYS.rank,
      FRONTMATTER_KEYS.pov,
      FRONTMATTER_KEYS.sceneTime,
      FRONTMATTER_KEYS.sceneLocation,
      FRONTMATTER_KEYS.sceneCharacters,
      FRONTMATTER_KEYS.conflict,
      FRONTMATTER_KEYS.progressStatus,
    ];
    expect(orderOf(scene.path)).toEqual(expected);

    // An alias arrives later and belongs under the title, not at the end.
    await service.updateScene(project.projectFile, scene.sceneId, {
      aliases: ["The turning"],
      expectedRevision: scene.revision,
    });
    expect(orderOf(scene.path)).toEqual([
      ...expected.slice(0, 5),
      "aliases",
      ...expected.slice(5),
    ]);

    // The board's two keys close the list, the links before the colour.
    const dusk = await service.createScene(project, {
      title: "Dusk",
      progressStatus: "complete",
      linkedManuscript: ["[[Manuscript/Chapter 08#Scene 12]]"],
      color: "macaron-2",
    });
    expect(orderOf(dusk.path)).toEqual([
      ...expected,
      FRONTMATTER_KEYS.linkedManuscript,
      FRONTMATTER_KEYS.sceneColor,
    ]);
  });

  it("stores a scene's colour and linked manuscript raw, and drops both when cleared", async () => {
    const project = await service.createProject({ name: "Scene board fields" });
    const links = [
      "[[Manuscript/Chapter 09|Nine]]",
      "[[Manuscript/Chapter 08#Scene 12]]",
      "[[Manuscript/Chapter 10#^scene-12]]",
    ];
    const scene = await service.createScene(project, {
      title: "Dawn",
      color: "macaron-5",
      linkedManuscript: [...links, "   "],
    });
    expect(scene.color).toBe("macaron-5");
    expect(scene.linkedManuscript).toEqual(links);
    const stored = (path: string): Record<string, unknown> =>
      parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "").frontmatter;
    expect(stored(scene.path)[FRONTMATTER_KEYS.linkedManuscript]).toEqual(links);
    expect(stored(scene.path)[FRONTMATTER_KEYS.sceneColor]).toBe("macaron-5");

    // A patch that names neither leaves both as they were.
    const retitled = await service.updateScene(project.projectFile, scene.sceneId, {
      conflict: "The tide turns first.",
      expectedRevision: scene.revision,
    });
    expect(retitled.color).toBe("macaron-5");
    expect(retitled.linkedManuscript).toEqual(links);

    const cleared = await service.updateScene(project.projectFile, scene.sceneId, {
      color: null,
      linkedManuscript: [],
      expectedRevision: retitled.revision,
    });
    expect(cleared.color).toBeNull();
    expect(cleared.linkedManuscript).toEqual([]);
    expect(stored(scene.path)[FRONTMATTER_KEYS.linkedManuscript]).toBeUndefined();
    expect(stored(scene.path)[FRONTMATTER_KEYS.sceneColor]).toBeUndefined();

    // A scene made without them carries neither key at all.
    const plain = await service.createScene(project, { title: "Noon" });
    expect(plain.color).toBeNull();
    expect(plain.linkedManuscript).toEqual([]);
    expect(FRONTMATTER_KEYS.linkedManuscript in stored(plain.path)).toBe(false);
    expect(FRONTMATTER_KEYS.sceneColor in stored(plain.path)).toBe(false);
  });

  it("stores a character's and a worldbuilding note's tint under the key a scene's lives under, and drops it when cleared", async () => {
    const project = await service.createProject({ name: "Tinted cards" });
    const stored = (path: string): Record<string, unknown> =>
      parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "").frontmatter;
    const ada = await service.createCharacter(project, { name: "Ada" });
    expect(ada.color).toBeNull();
    expect(FRONTMATTER_KEYS.sceneColor in stored(ada.path)).toBe(false);
    const tinted = await service.updateCharacter(project, ada.characterId, {
      expectedRevision: ada.revision,
      color: "macaron-2",
    });
    expect(tinted.color).toBe("macaron-2");
    expect(stored(ada.path)[FRONTMATTER_KEYS.sceneColor]).toBe("macaron-2");
    // A patch that names no tint leaves it as it was.
    const kept = await service.updateCharacter(project, ada.characterId, {
      expectedRevision: tinted.revision,
      goal: "Out",
    });
    expect(kept.color).toBe("macaron-2");
    const cleared = await service.updateCharacter(project, ada.characterId, {
      expectedRevision: kept.revision,
      color: null,
    });
    expect(cleared.color).toBeNull();
    expect(FRONTMATTER_KEYS.sceneColor in stored(ada.path)).toBe(false);

    const dawn = await service.createEntity(project, { kind: "time", name: "Dawn" });
    expect(dawn.color).toBeNull();
    const dawnTinted = await service.updateEntity(project, dawn.entityId, {
      expectedRevision: dawn.revision,
      color: "macaron-7",
    });
    expect(dawnTinted.color).toBe("macaron-7");
    expect(stored(dawn.path)[FRONTMATTER_KEYS.sceneColor]).toBe("macaron-7");
    const dawnCleared = await service.updateEntity(project, dawn.entityId, {
      expectedRevision: dawnTinted.revision,
      color: null,
    });
    expect(dawnCleared.color).toBeNull();
    expect(FRONTMATTER_KEYS.sceneColor in stored(dawn.path)).toBe(false);
  });

  it("reads an unknown colour as none and a lone link as a list of one", async () => {
    const project = await service.createProject({ name: "Scene board hand edits" });
    const scene = await service.createScene(project, { title: "Dawn" });
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(scene.path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.sceneColor] = "lime";
        frontmatter[FRONTMATTER_KEYS.linkedManuscript] = "[[Manuscript/Chapter 09]]";
      },
    );
    const read = (await service.listScenes(project)).find(
      (candidate) => candidate.sceneId === scene.sceneId,
    );
    expect(read?.color).toBeNull();
    expect(read?.linkedManuscript).toEqual(["[[Manuscript/Chapter 09]]"]);
  });

  it("brings a character note written in an older order into today's", async () => {
    const project = await service.createProject({ name: "Property reorder" });
    const ada = await service.createCharacter(project, {
      name: "Ada",
      type: "major",
      aliases: ["The Countess"],
    });
    // The shape a release before this one wrote: the aliases and the progress
    // behind the story fields, where each landed when it was added.
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(ada.path)!,
      (frontmatter) => {
        const aliases = frontmatter["aliases"];
        delete frontmatter["aliases"];
        frontmatter["aliases"] = aliases;
        frontmatter[FRONTMATTER_KEYS.progressStatus] = "in-progress";
        frontmatter["reading-list"] = "kept";
      },
    );

    await service.migrateMemberNotes(project.projectFile);

    const keys = Object.keys(
      parseMarkdownFrontmatter(fakeVault.contents.get(ada.path) ?? "").frontmatter,
    );
    expect(keys.indexOf("aliases")).toBe(
      keys.indexOf(FRONTMATTER_KEYS.characterName) + 1,
    );
    expect(keys[keys.length - 2]).toBe(FRONTMATTER_KEYS.progressStatus);
    // A property the author added is nobody else's to arrange, so it keeps
    // its place after the ones this order names.
    expect(keys[keys.length - 1]).toBe("reading-list");
  });

  /** Gives a note the version an older release stamped it with. */
  const writtenByAnOlderVersion = async (path: string): Promise<void> => {
    await fakeFileManager.processFrontMatter(
      fakeVault.getFileByPath(path)!,
      (frontmatter) => {
        frontmatter[FRONTMATTER_KEYS.schema] = 1;
      },
    );
  };

  it("gives a scene's written time and place notes of their own", async () => {
    const project = await service.createProject({ name: "Adopted fields" });
    // What a scene held before either field named a note.
    const dawn = await service.createScene(project, {
      title: "Dawn",
      times: ["The first winter"],
      locations: ["The old mill"],
    });
    const dusk = await service.createScene(project, {
      title: "Dusk",
      times: ["The first winter"],
      locations: [],
    });
    for (const scene of [dawn, dusk]) await writtenByAnOlderVersion(scene.path);

    const pass = await service.migrateMemberNotes(project.projectFile);

    const times = await service.listEntities(project.projectFile, "time");
    const locations = await service.listEntities(project.projectFile, "location");
    // One note per wording, however many scenes wrote it.
    expect(times.map((entity) => entity.name)).toEqual(["The first winter"]);
    expect(times[0]!.timeKind).toBe("point");
    expect(locations.map((entity) => entity.name)).toEqual(["The old mill"]);
    // The two scenes are the notes that were out of date, and the notes made
    // for their words are told beside the count, never inside it.
    expect(pass).toEqual({
      migrated: 2,
      skipped: 0,
      created: [times[0]!.path, locations[0]!.path],
    });

    const scenes = await service.listScenes(
      await service.loadProject(project.projectFile),
    );
    const first = scenes.find((scene) => scene.title === "Dawn")!;
    expect(first.times).toEqual([
      `[[${linkTarget(times[0]!.path)}|The first winter]]`,
    ]);
    expect(first.locations).toEqual([
      `[[${linkTarget(locations[0]!.path)}|The old mill]]`,
    ]);
    const second = scenes.find((scene) => scene.title === "Dusk")!;
    expect(second.times).toEqual(first.times);
    // The overview follows the frontmatter it is drawn from.
    expect(
      readMarkedSection(fakeVault.contents.get(dawn.path) ?? "", "scene-fields"),
    ).toContain("|The first winter]]");
    expect(fakeVault.contents.get(dusk.path)).toContain("|The first winter]]");
  });

  it("gives the links in a migrated project the names they are read by", async () => {
    const project = await service.createProject({ name: "Named links" });
    const point = await service.createEntity(project, {
      kind: "time",
      name: "Year 1023",
      timeKind: "point",
    });
    const ada = await service.createCharacter(project, {
      name: "Ada",
      type: "major",
      worldStatus: [
        {
          label: {
            path: `${project.rootPath}/20_Character/22_World_Status/Age/Age`,
            display: "Age",
          },
          value: "18",
          clauses: [
            { kind: "when", term: { kind: "link", path: point.path, name: "Year 1023" } },
          ],
        },
      ],
    });
    const scene = await service.createScene(project, {
      title: "Arrival",
      times: [`[[${linkTarget(point.path)}]]`],
    });
    await writtenByAnOlderVersion(scene.path);
    // The shape an older release wrote: a link with nothing but its path.
    const bare = (fakeVault.contents.get(ada.path) ?? "").replace(
      `[[${linkTarget(point.path)}|Year 1023]]`,
      `[[${linkTarget(point.path)}]]`,
    );
    fakeVault.contents.set(ada.path, bare);
    expect(fakeVault.contents.get(ada.path)).toContain(
      `when [[${linkTarget(point.path)}]]`,
    );

    await service.migrateMemberNotes(project.projectFile);

    expect(fakeVault.contents.get(ada.path)).toContain(
      `when [[${linkTarget(point.path)}|Year 1023]]`,
    );
    const migrated = await service.listScenes(
      await service.loadProject(project.projectFile),
    );
    expect(migrated.find((entry) => entry.title === "Arrival")!.times).toEqual([
      `[[${linkTarget(point.path)}|Year 1023]]`,
    ]);
    expect(fakeVault.contents.get(scene.path)).toContain(
      `[[${linkTarget(point.path)}|Year 1023]]`,
    );
  });

  it("leaves the time and place a scene of today says in plain words", async () => {
    const project = await service.createProject({ name: "Words kept" });
    const midnight = await service.createEntity(project, {
      kind: "time",
      name: "Midnight",
      timeKind: "point",
    });
    // The two fields still take plain words, and these are words their author
    // chose today. One of them is a note's name in another case, which a
    // migration once took for that note.
    const scene = await service.createScene(project, {
      title: "Later",
      times: [`[[${linkTarget(midnight.path)}|Midnight]]`, "long after", "midnight"],
      locations: ["the far shore"],
    });
    const before = await service.loadProject(project.projectFile);
    expect(before.scenes[0]!.unmigrated).toBe(false);
    const held = new Map(fakeVault.contents);

    const pass = await service.migrateMemberNotes(project.projectFile);

    // Nothing was out of date, so nothing in the vault moved: no note was
    // made, and the scene is the file it was.
    expect(new Map(fakeVault.contents)).toEqual(held);
    expect(pass).toEqual({ migrated: 0, skipped: 0, created: [] });
    const after = (await service.listScenes(project.projectFile)).find(
      (entry) => entry.sceneId === scene.sceneId,
    )!;
    expect(after.times).toEqual([
      `[[${linkTarget(midnight.path)}|Midnight]]`,
      "long after",
      "midnight",
    ]);
    expect(after.locations).toEqual(["the far shore"]);
    expect(
      (await service.listEntities(project.projectFile, "time")).map(
        (entity) => entity.name,
      ),
    ).toEqual(["Midnight"]);
    expect(await service.listEntities(project.projectFile, "location")).toEqual([]);
  });

  it("gives only the older scenes of a project notes for their words", async () => {
    const project = await service.createProject({ name: "Words by age" });
    const old = await service.createScene(project, {
      title: "Then",
      times: ["one winter evening"],
      locations: ["the old mill"],
    });
    const fresh = await service.createScene(project, {
      title: "Now",
      times: ["One Winter Evening", "long after"],
      locations: ["the far shore"],
    });
    await writtenByAnOlderVersion(old.path);
    const freshFile = fakeVault.contents.get(fresh.path);

    const pass = await service.migrateMemberNotes(project.projectFile);

    // The scene of today says the same evening in its own words, and keeps
    // them: the note beside it was made for another scene.
    expect(fakeVault.contents.get(fresh.path)).toBe(freshFile);
    const times = await service.listEntities(project.projectFile, "time");
    const locations = await service.listEntities(project.projectFile, "location");
    expect(times.map((entity) => entity.name)).toEqual(["one winter evening"]);
    expect(locations.map((entity) => entity.name)).toEqual(["the old mill"]);
    expect(pass).toEqual({
      migrated: 1,
      skipped: 0,
      created: [times[0]!.path, locations[0]!.path],
    });
    const scenes = await service.listScenes(project.projectFile);
    expect(scenes.find((entry) => entry.sceneId === old.sceneId)!.times).toEqual([
      `[[${linkTarget(times[0]!.path)}|one winter evening]]`,
    ]);
    expect(await service.migrateMemberNotes(project.projectFile)).toEqual({
      migrated: 0,
      skipped: 0,
      created: [],
    });
  });

  it("counts the notes waiting as the members and every other note behind", async () => {
    const project = await service.createProject({ name: "Waiting count" });
    const ada = await service.createCharacter(project, { name: "Ada", type: "major" });
    const scene = await service.createScene(project, { title: "Arrival" });
    const relic = await service.createEntity(project, { kind: "item", name: "Relic" });
    expect(await service.countNotesWaiting(project.projectFile)).toBe(0);

    for (const path of [ada.path, scene.path, relic.path, project.links.draft ?? ""]) {
      await writtenByAnOlderVersion(path);
    }

    // The members read as waiting through their own flag, and the draft is a
    // note of the project that only its version says is behind.
    expect(await service.countOutdatedNotes(project.projectFile)).toBe(1);
    expect(await service.countNotesWaiting(project.projectFile)).toBe(4);
    expect(await service.migrateMemberNotes(project.projectFile)).toEqual({
      migrated: 4,
      skipped: 0,
      created: [],
    });
    expect(await service.countNotesWaiting(project.projectFile)).toBe(0);
  });

  it("refreshes worldbuilding overviews in the same pass as members", async () => {
    const project = await service.createProject({ name: "Entity refresh" });
    const relic = await service.createEntity(project, {
      kind: "item",
      name: "Relic",
      progressStatus: "in-progress",
    });
    // A stale overview, the shape a copy change leaves behind.
    const stale = (fakeVault.contents.get(relic.path) ?? "").replace(
      "**Progress status**",
      "**Status**",
    );
    fakeVault.contents.set(relic.path, stale);
    expect(fakeVault.contents.get(relic.path)).toContain("> **Status**:");

    await service.migrateMemberNotes(project.projectFile);

    const refreshed = fakeVault.contents.get(relic.path) ?? "";
    expect(refreshed).toContain("> **Progress status**: In progress");
    expect(refreshed).not.toContain("> **Status**:");
  });

  describe("project snapshot cache", () => {
    it("answers with the same snapshot while nothing under the project moved", async () => {
      const project = await service.createProject({ name: "Cache Steady" });
      const first = await service.loadProject(project.projectFile);
      const second = await service.loadProject(project.projectFile);
      expect(second).toBe(first);
    });

    it("rebuilds after the service's own write", async () => {
      const project = await service.createProject({ name: "Cache Own Write" });
      const first = await service.loadProject(project.projectFile);
      await service.createCharacter(project, { name: "Ada" });
      const after = await service.loadProject(project.projectFile);
      expect(after).not.toBe(first);
      expect(after.characters.map((character) => character.name)).toContain(
        "Ada",
      );
    });

    it("rebuilds after an edit that came through the vault alone", async () => {
      const project = await service.createProject({ name: "Cache Outside" });
      const character = await service.createCharacter(project, {
        name: "Brin",
      });
      const first = await service.loadProject(project.projectFile);
      // An outside editor rewrites the note; only the file's stat says so.
      fakeVault.contents.set(
        character.path,
        `${fakeVault.contents.get(character.path) ?? ""}\nOutside prose.\n`,
      );
      const after = await service.loadProject(project.projectFile);
      expect(after).not.toBe(first);
      const again = await service.loadProject(project.projectFile);
      expect(again).toBe(after);
    });

    it("keeps the snapshot through analysis flushes but still sees source and cache layout changes", async () => {
      const project = await service.createProject({ name: "Cache Flush" });
      const cache = service.mentionStore.analysisPath(project);
      const index = service.mentionStore.indexPath(project);
      await fakeVault.create(cache, "{}");
      await fakeVault.create(index, "{}");
      const first = await service.loadProject(project.projectFile);
      fakeVault.contents.set(cache, '{"notes":{"chapter":{}}}');
      fakeVault.contents.set(index, '{"notes":{"chapter":{"hits":[]}}}');
      expect(await service.loadProject(project.projectFile)).toBe(first);

      const ignores = service.mentionStore.ignoresPath(project);
      await fakeVault.create(ignores, '{"ignores":[]}');
      const withIgnores = await service.loadProject(project.projectFile);
      expect(withIgnores).not.toBe(first);
      fakeVault.contents.set(ignores, '{"ignores":[{"matchedText":"Ada"}]}');
      const editedIgnores = await service.loadProject(project.projectFile);
      expect(editedIgnores).not.toBe(withIgnores);

      fakeVault.delete(cache);
      expect(await service.loadProject(project.projectFile)).not.toBe(editedIgnores);
    });

    it("rebuilds when a folder appears, even an empty one", async () => {
      const project = await service.createProject({ name: "Cache Folder" });
      const first = await service.loadProject(project.projectFile);
      await fakeVault.createFolder(`${project.rootPath}/80_Material/Maps`);
      const after = await service.loadProject(project.projectFile);
      expect(after).not.toBe(first);
    });
  });

  describe("schema stamps beyond the members", () => {
    // The fake's frontmatter dialect is JSON, so that is what an aged stamp
    // looks like here.
    const flip = (path: string): void => {
      fakeVault.contents.set(
        path,
        (fakeVault.contents.get(path) ?? "").replace(
          `"snowflake-schema": ${SCHEMA_VERSION}`,
          '"snowflake-schema": 1',
        ),
      );
    };
    const schemaOf = (path: string): unknown =>
      parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "").frontmatter[
        "snowflake-schema"
      ];

    it("brings every non-member note an older release wrote up to date", async () => {
      const project = await service.createProject({ name: "Stamp Sweep" });
      const draftPath = project.links.draft ?? "";
      const summaryPath = `${project.rootPath}/${STEP_ONE_RELATIVE_PATH}`;
      const materialPath = `${project.rootPath}/80_Material/Old Clipping.md`;
      flip(draftPath);
      flip(summaryPath);
      await fakeVault.create(
        materialPath,
        [
          "---",
          "{",
          '  "snowflake-schema": 1,',
          '  "snowflake-document": "material",',
          `  "snowflake-project-id": "${project.id}"`,
          "}",
          "---",
          "An old clipping.",
          "",
        ].join("\n"),
      );

      expect(await service.countOutdatedNotes(project.projectFile)).toBe(3);
      const pass = await service.migrateMemberNotes(project.projectFile);
      expect(pass).toEqual({ migrated: 3, skipped: 0, created: [] });
      expect(schemaOf(draftPath)).toBe(SCHEMA_VERSION);
      expect(schemaOf(summaryPath)).toBe(SCHEMA_VERSION);
      expect(schemaOf(materialPath)).toBe(SCHEMA_VERSION);
      expect(await service.countOutdatedNotes(project.projectFile)).toBe(0);
      expect(await service.migrateMemberNotes(project.projectFile)).toEqual({
        migrated: 0,
        skipped: 0,
        created: [],
      });
    });

    it("settles the metadata stamp silently, off the update count", async () => {
      const project = await service.createProject({ name: "Stamp Metadata" });
      flip(project.projectFile);
      // A plugin-managed file: never the banner's business.
      expect(await service.countOutdatedNotes(project.projectFile)).toBe(0);
      expect(await service.settleSystemFiles(project.projectFile)).toBe(true);
      expect(schemaOf(project.projectFile)).toBe(SCHEMA_VERSION);
      expect(await service.settleSystemFiles(project.projectFile)).toBe(false);
    });

    it("rebuilds the system templates silently, worldbuilding included", async () => {
      const project = await service.createProject({ name: "Settle Templates" });
      const worldbuildingTemplate = `${project.rootPath}/00_System/061_Template_Worldbuilding.md`;
      expect(fakeVault.getFileByPath(worldbuildingTemplate)).not.toBeNull();
      fakeVault.delete(worldbuildingTemplate);
      const characterTemplate = `${project.rootPath}/00_System/021_Template_Character.md`;
      flip(characterTemplate);

      expect(await service.settleSystemFiles(project.projectFile)).toBe(true);
      expect(fakeVault.getFileByPath(worldbuildingTemplate)).not.toBeNull();
      expect(schemaOf(characterTemplate)).toBe(SCHEMA_VERSION);
      expect(await service.settleSystemFiles(project.projectFile)).toBe(false);
    });

    it("stamps an entity an older release wrote, counted as a member", async () => {
      const project = await service.createProject({ name: "Stamp Entity" });
      const relic = await service.createEntity(project, {
        kind: "item",
        name: "Relic",
        progressStatus: "in-progress",
      });
      flip(relic.path);
      const before = await service.loadProject(project.projectFile);
      expect(
        before.worldbuilding.item!.find((entity) => entity.name === "Relic")
          ?.unmigrated,
      ).toBe(true);
      // A member: monitored through its own flag, not the non-member count.
      expect(await service.countOutdatedNotes(project.projectFile)).toBe(0);
      const pass = await service.migrateMemberNotes(project.projectFile);
      expect(pass).toEqual({ migrated: 1, skipped: 0, created: [] });
      expect(schemaOf(relic.path)).toBe(SCHEMA_VERSION);
      const after = await service.loadProject(project.projectFile);
      expect(
        after.worldbuilding.item!.find((entity) => entity.name === "Relic")
          ?.unmigrated,
      ).toBe(false);
      expect(await service.migrateMemberNotes(project.projectFile)).toEqual({
        migrated: 0,
        skipped: 0,
        created: [],
      });
    });

    it("leaves a skipped member to the member loop, still counted", async () => {
      const project = await service.createProject({ name: "Stamp Member" });
      const bea = await service.createCharacter(project, {
        name: "Bea",
        type: "minor",
      });
      const raw = fakeVault.contents.get(bea.path) ?? "";
      fakeVault.contents.set(
        bea.path,
        `${stripSection(raw, "character-fields")}\n<!-- snowflake:section:character-fields:start -->\n`,
      );

      const pass = await service.migrateMemberNotes(project.projectFile);
      expect(pass.skipped).toBe(1);
      // The sweep counts no members: one the loop skipped keeps its damaged
      // block, stays unmigrated, and is reported again next time — none of
      // which the generic stamp sweep may shortcut.
      expect(await service.countOutdatedNotes(project.projectFile)).toBe(0);
      const after = await service.loadProject(project.projectFile);
      expect(
        after.characters.find((character) => character.name === "Bea")
          ?.unmigrated,
      ).toBe(true);
      expect(
        (await service.migrateMemberNotes(project.projectFile)).skipped,
      ).toBe(1);
    });

    /** Moves one section's end marker past the start of the next, so the two overlap. */
    const overlap = (path: string, first: string, second: string): void => {
      const raw = fakeVault.contents.get(path) ?? "";
      const end = `<!-- snowflake:section:${first}:end -->`;
      const start = `<!-- snowflake:section:${second}:start -->`;
      if (!raw.includes(`${end}\n`) || !raw.includes(start)) {
        throw new Error(`No markers to cross in ${path}`);
      }
      fakeVault.contents.set(
        path,
        raw.replace(`${end}\n`, "").replace(start, `${start}\n${end}`),
      );
    };

    it("passes over a character whose sections are damaged without raising its stamp", async () => {
      const project = await service.createProject({ name: "Stamp Damaged" });
      const bea = await service.createCharacter(project, { name: "Bea", type: "minor" });
      flip(bea.path);
      overlap(bea.path, "character-synopsis", "character-profile");
      const before = fakeVault.contents.get(bea.path) ?? "";
      // The overview is whole, so the stamp alone says the note is waiting.
      expect(readMarkedSection(before, "character-fields")).not.toBeNull();

      const pass = await service.migrateMemberNotes(project.projectFile);
      expect(pass).toEqual({ migrated: 0, skipped: 1, created: [] });
      // Passed over whole: it keeps the stamp it had, reads as waiting, and
      // is counted again the next time.
      expect(fakeVault.contents.get(bea.path)).toBe(before);
      expect(schemaOf(bea.path)).toBe(1);
      const after = await service.loadProject(project.projectFile);
      expect(
        after.characters.find((character) => character.name === "Bea")?.unmigrated,
      ).toBe(true);
      expect(await service.migrateMemberNotes(project.projectFile)).toEqual({
        migrated: 0,
        skipped: 1,
        created: [],
      });
    });

    it("leaves the older role of a character it has to pass over where it was", async () => {
      const project = await service.createProject({ name: "Role Damaged" });
      const ben = await service.createCharacter(project, { name: "Ben" });
      await fakeFileManager.processFrontMatter(
        fakeVault.getFileByPath(ben.path)!,
        (frontmatter) => {
          frontmatter[FRONTMATTER_KEYS.characterType] = "minor";
        },
      );
      overlap(ben.path, "character-synopsis", "character-profile");
      const before = fakeVault.contents.get(ben.path) ?? "";

      const pass = await service.migrateMemberNotes(project.projectFile);
      expect(pass).toEqual({ migrated: 0, skipped: 1, created: [] });
      // The role is not half moved: the key an older version wrote still
      // holds it, and no category was written in its place.
      expect(fakeVault.contents.get(ben.path)).toBe(before);
      const frontmatter = await service.readManagedFrontmatter(ben.path);
      expect(frontmatter[FRONTMATTER_KEYS.characterType]).toBe("minor");
      expect(frontmatter[FRONTMATTER_KEYS.category]).toEqual([]);
    });

    it("passes over a scene whose sections are damaged without raising its stamp", async () => {
      const project = await service.createProject({ name: "Stamp Damaged Scene" });
      const scene = await service.createScene(project, {
        title: "Arrival",
        conflict: "The gate is shut.",
      });
      flip(scene.path);
      overlap(scene.path, "scene-events", "scene-planning");
      const before = fakeVault.contents.get(scene.path) ?? "";
      expect(readMarkedSection(before, "scene-fields")).not.toBeNull();

      const pass = await service.migrateMemberNotes(project.projectFile);
      expect(pass).toEqual({ migrated: 0, skipped: 1, created: [] });
      expect(fakeVault.contents.get(scene.path)).toBe(before);
      expect(schemaOf(scene.path)).toBe(1);
      expect(
        (await service.loadProject(project.projectFile)).scenes[0]?.unmigrated,
      ).toBe(true);
      expect(
        (await service.migrateMemberNotes(project.projectFile)).skipped,
      ).toBe(1);
    });

    it("keeps an older scene's conflict when its section is damaged, and moves it once the section is mended", async () => {
      const project = await service.createProject({ name: "Conflict Damaged" });
      const scene = await service.createScene(project, { title: "Arrival" });
      reshapeToLegacyScene(fakeVault, scene.path, "The gate is shut.");
      const whole = fakeVault.contents.get(scene.path) ?? "";
      const end = "<!-- snowflake:section:scene-conflict:end -->";
      const damaged = whole.replace(`${end}\n`, "");
      expect(damaged).not.toBe(whole);
      fakeVault.contents.set(scene.path, damaged);

      const pass = await service.migrateMemberNotes(project.projectFile);
      expect(pass).toEqual({ migrated: 0, skipped: 1, created: [] });
      // Nothing was written, an empty conflict least of all: once the
      // property stands it is the one read, and the section's words would go
      // with the section.
      expect(fakeVault.contents.get(scene.path)).toBe(damaged);
      expect(await service.readManagedFrontmatter(scene.path)).not.toHaveProperty(
        FRONTMATTER_KEYS.conflict,
      );

      // The author puts the marker back.
      fakeVault.contents.set(scene.path, whole);
      expect(await service.migrateMemberNotes(project.projectFile)).toEqual({
        migrated: 1,
        skipped: 0,
        created: [],
      });
      const after = (await service.loadProject(project.projectFile)).scenes[0]!;
      expect(after.unmigrated).toBe(false);
      expect(after.conflict).toBe("The gate is shut.");
      expect(
        (await service.readManagedFrontmatter(scene.path))[FRONTMATTER_KEYS.conflict],
      ).toBe("The gate is shut.");
    });
  });

  describe("custom worldbuilding kinds", () => {
    const metadataRegistry = (path: string): unknown =>
      parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "").frontmatter[
        "snowflake-worldbuilding-kinds"
      ];

    it("registers a kind and raises its whole scaffold", async () => {
      const project = await service.createProject({ name: "Kinds" });
      const made = await service.createWorldbuildingKind(project, "Faction");
      expect(made).toMatchObject({
        ok: true,
        kind: { id: "Faction", folderName: "64_Faction", custom: true },
      });
      expect(metadataRegistry(project.projectFile)).toEqual(["64_Faction"]);
      const root = `${project.rootPath}/60_Worldbuilding/64_Faction`;
      expect(fakeVault.getAbstractFileByPath(root)).not.toBeNull();
      expect(fakeVault.getAbstractFileByPath(`${root}/641_Category`)).not.toBeNull();
      expect(
        fakeVault.getAbstractFileByPath(`${root}/642_World_Status`),
      ).not.toBeNull();
      expect(fakeVault.getFileByPath(`${root}/Faction.base`)).not.toBeNull();
      const snapshot = await service.loadProject(project.projectFile);
      expect(
        snapshot.worldbuildingKinds.map((kind) => kind.id),
      ).toEqual(["time", "location", "item", "Faction"]);
    });

    it("refuses reserved, colliding, and unusable names", async () => {
      const project = await service.createProject({ name: "Kind Names" });
      await service.createWorldbuildingKind(project, "Faction");
      expect(await service.createWorldbuildingKind(project, "Time")).toEqual({
        ok: false,
        code: "taken",
      });
      expect(await service.createWorldbuildingKind(project, "时间")).toEqual({
        ok: false,
        code: "taken",
      });
      expect(
        await service.createWorldbuildingKind(project, "faction"),
      ).toEqual({ ok: false, code: "taken" });
      expect(await service.createWorldbuildingKind(project, "a/b")).toEqual({
        ok: false,
        code: "invalid-name",
      });
      expect(await service.createWorldbuildingKind(project, "42_x")).toEqual({
        ok: false,
        code: "invalid-name",
      });
      // Members before kinds: character and scene answer for other namespaces,
      // as do the two ids the pickers split time into, in either spelling.
      for (const name of ["character", "Scene", "场景", "Time-Point", "time-period"]) {
        expect(await service.createWorldbuildingKind(project, name)).toEqual({
          ok: false,
          code: "taken",
        });
      }
    });

    it("crosses into letters, reuses retired slots, and refuses only a full run", async () => {
      const project = await service.createProject({ name: "Kind Run" });
      await service.createWorldbuildingKind(project, "Six");
      const setRegistry = (entries: string[]): void => {
        fakeVault.contents.set(
          project.projectFile,
          (fakeVault.contents.get(project.projectFile) ?? "").replace(
            /"snowflake-worldbuilding-kinds": \[[^\]]*\]/u,
            `"snowflake-worldbuilding-kinds": ${JSON.stringify(entries)}`,
          ),
        );
      };
      // With every digit spoken for, the run crosses into letters.
      setRegistry(["64_Six", "65_A", "66_B", "67_C", "68_D", "69_E"]);
      const lettered = await service.createWorldbuildingKind(
        project.projectFile,
        "Order",
      );
      expect(lettered).toMatchObject({
        ok: true,
        kind: { id: "Order", folderName: "6A_Order" },
      });
      const root = `${project.rootPath}/60_Worldbuilding/6A_Order`;
      expect(
        fakeVault.getAbstractFileByPath(`${root}/6A1_Category`),
      ).not.toBeNull();
      expect(fakeVault.getFileByPath(`${root}/Order.base`)).not.toBeNull();
      // A deleted kind frees its slot: with 65 retired, the next kind takes it.
      setRegistry(["64_Six", "66_B", "6A_Order"]);
      expect(
        await service.createWorldbuildingKind(project.projectFile, "Back"),
      ).toMatchObject({ ok: true, kind: { folderName: "65_Back" } });
      // 6Z is a slot like any other, and only all thirty-two at once refuse.
      setRegistry(
        CUSTOM_KIND_PREFIXES.slice(0, -1).map((prefix, at) => `${prefix}_K${at}`),
      );
      expect(
        await service.createWorldbuildingKind(project.projectFile, "Last"),
      ).toMatchObject({ ok: true, kind: { folderName: "6Z_Last" } });
      setRegistry(
        CUSTOM_KIND_PREFIXES.map((prefix, at) => `${prefix}_K${at}`),
      );
      expect(
        await service.createWorldbuildingKind(project.projectFile, "More"),
      ).toEqual({ ok: false, code: "full" });
    });

    it("grows and lists a custom kind's own definition vocabulary", async () => {
      const project = await service.createProject({ name: "Kind Vocab" });
      await service.createWorldbuildingKind(project, "Faction");
      const added = await service.addDefinitionPath(
        project.projectFile,
        "Faction",
        "category",
        "Guild/Trade",
      );
      expect(added.ok).toBe(true);
      expect(
        fakeVault.getAbstractFileByPath(
          `${project.rootPath}/60_Worldbuilding/64_Faction/641_Category/Guild/Trade`,
        ),
      ).not.toBeNull();
      expect(
        await service.listDefinitionPaths(project.projectFile, "Faction", "category"),
      ).toEqual(["Guild", "Guild/Trade"]);
    });

    it("creates, lists, and buckets entities of a custom kind", async () => {
      const project = await service.createProject({ name: "Kind Entities" });
      await service.createWorldbuildingKind(project, "Faction");
      const entity = await service.createEntity(project.projectFile, {
        kind: "Faction",
        name: "The Guild",
        description: "Merchants of the low quarter.",
      });
      expect(entity.path).toBe(
        `${project.rootPath}/60_Worldbuilding/64_Faction/The Guild.md`,
      );
      const frontmatter = parseMarkdownFrontmatter(
        fakeVault.contents.get(entity.path) ?? "",
      ).frontmatter;
      expect(frontmatter["snowflake-worldbuilding-kind"]).toBe("Faction");
      const snapshot = await service.loadProject(project.projectFile);
      expect(
        snapshot.worldbuilding["Faction"]!.map((member) => member.name),
      ).toEqual(["The Guild"]);
      // A registered kind's notes are as readable as a built-in's: nothing
      // about them is a structure issue.
      expect(snapshot.structureIssues).toEqual([]);
    });

    it("does not read a stray folder as a kind", async () => {
      const project = await service.createProject({ name: "Stray Folder" });
      await fakeVault.createFolder(
        `${project.rootPath}/60_Worldbuilding/70_Stray`,
      );
      const snapshot = await service.loadProject(project.projectFile);
      expect(
        snapshot.worldbuildingKinds.some((kind) => kind.id === "Stray"),
      ).toBe(false);
    });

    it("reports notes of an unregistered kind, and the repair registers it", async () => {
      const project = await service.createProject({ name: "Ghost Kind" });
      const folder = `${project.rootPath}/60_Worldbuilding/79_Ghost`;
      await fakeVault.createFolder(folder);
      await fakeVault.create(
        `${folder}/Shade.md`,
        [
          "---",
          "{",
          `  "snowflake-schema": ${SCHEMA_VERSION},`,
          '  "snowflake-document": "worldbuilding",',
          `  "snowflake-project-id": "${project.id}",`,
          '  "snowflake-entity-id": "entity-ghost-1",',
          '  "snowflake-worldbuilding-kind": "Ghost",',
          '  "snowflake-name": "Shade",',
          '  "snowflake-rank": 1024,',
          '  "snowflake-description": ""',
          "}",
          "---",
          "# Shade",
          "",
        ].join("\n"),
      );
      const snapshot = await service.loadProject(project.projectFile);
      expect(snapshot.worldbuilding["Ghost"]).toBeUndefined();
      const issue = snapshot.structureIssues.find(
        (candidate) => candidate.code === "unregistered-worldbuilding-kind",
      );
      expect(issue).toMatchObject({
        field: "Ghost",
        repairable: true,
        names: ["60_Worldbuilding/79_Ghost/Shade"],
      });
      await service.repairMissingStructureItem(
        project.projectFile,
        issue!.path,
        "Ghost",
      );
      const repaired = await service.loadProject(project.projectFile);
      expect(
        repaired.worldbuilding["Ghost"]!.map((member) => member.name),
      ).toEqual(["Shade"]);
      expect(
        repaired.structureIssues.some(
          (candidate) =>
            candidate.code === "unregistered-worldbuilding-kind",
        ),
      ).toBe(false);
    });

    it("settles duplicate registry entries first-wins and repairs the rest away", async () => {
      const project = await service.createProject({ name: "Twin Kinds" });
      await service.createWorldbuildingKind(project, "Faction");
      fakeVault.contents.set(
        project.projectFile,
        (fakeVault.contents.get(project.projectFile) ?? "").replace(
          '"snowflake-worldbuilding-kinds": [\n    "64_Faction"\n  ]',
          '"snowflake-worldbuilding-kinds": [\n    "64_Faction",\n    "65_faction",\n    "66_Time"\n  ]',
        ),
      );
      const snapshot = await service.loadProject(project.projectFile);
      expect(
        snapshot.worldbuildingKinds.filter((kind) => kind.custom),
      ).toHaveLength(1);
      const issue = snapshot.structureIssues.find(
        (candidate) =>
          candidate.code === "invalid-metadata-field" &&
          candidate.field === "snowflake-worldbuilding-kinds",
      );
      expect(issue?.names).toEqual(["65_faction", "66_Time"]);
      await service.repairMissingStructureItem(
        project.projectFile,
        project.projectFile,
        "snowflake-worldbuilding-kinds",
      );
      expect(metadataRegistry(project.projectFile)).toEqual(["64_Faction"]);
    });

    it("keeps a kind registered under a name a later language's folder took", async () => {
      const project = await service.createProject({ name: "Older Kinds" });
      await service.createWorldbuildingKind(project, "Faction");
      // Ort is German for a location. No new kind may take the name, but one
      // registered before German was a language is the kind it always was.
      expect(await service.createWorldbuildingKind(project, "Ort")).toEqual({
        ok: false,
        code: "taken",
      });
      fakeVault.contents.set(
        project.projectFile,
        (fakeVault.contents.get(project.projectFile) ?? "").replace(
          '"snowflake-worldbuilding-kinds": [\n    "64_Faction"\n  ]',
          '"snowflake-worldbuilding-kinds": [\n    "64_Faction",\n    "65_Ort"\n  ]',
        ),
      );
      const snapshot = await service.loadProject(project.projectFile);
      expect(
        snapshot.worldbuildingKinds
          .filter((kind) => kind.custom)
          .map((kind) => kind.folderName),
      ).toEqual(["64_Faction", "65_Ort"]);
      expect(
        snapshot.structureIssues.some(
          (candidate) =>
            candidate.code === "invalid-metadata-field" &&
            candidate.field === "snowflake-worldbuilding-kinds",
        ),
      ).toBe(false);
      // In a German project the name is the built-in folder's own.
      const german = await service.createProject({ name: "Deutsche Arten", locale: "de" });
      fakeVault.contents.set(
        german.projectFile,
        (fakeVault.contents.get(german.projectFile) ?? "").replace(
          '"snowflake-worldbuilding-kinds": []',
          '"snowflake-worldbuilding-kinds": [\n    "65_Ort"\n  ]',
        ),
      );
      expect(
        (await service.loadProject(german.projectFile)).worldbuildingKinds.filter(
          (kind) => kind.custom,
        ),
      ).toHaveLength(0);
    });

    it("renames a kind through folder, stamps, links, and base", async () => {
      const project = await service.createProject({ name: "Kind Rename" });
      await service.createWorldbuildingKind(project, "Faction");
      const guild = await service.createEntity(project.projectFile, {
        kind: "Faction",
        name: "The Guild",
      });
      const ally: RecordLine = {
        label: {
          path: `${project.rootPath}/20_Character/21_Category/Ally/Ally`,
          display: "Ally",
        },
        value: "sworn",
        clauses: [
          {
            kind: "with",
            term: {
              kind: "link",
              path: linkTarget(guild.path),
              name: "The Guild",
            },
          },
        ],
      };
      await service.createCharacter(project.projectFile, {
        name: "Ada",
        relationships: [ally],
      });
      expect(
        await service.renameWorldbuildingKind(project.projectFile, "Faction", "Time"),
      ).toEqual({ ok: false, code: "taken" });
      const renamed = await service.renameWorldbuildingKind(
        project.projectFile,
        "Faction",
        "Empire",
      );
      expect(renamed).toMatchObject({
        ok: true,
        kind: { id: "Empire", folderName: "64_Empire" },
      });
      expect(metadataRegistry(project.projectFile)).toEqual(["64_Empire"]);
      const movedPath = `${project.rootPath}/60_Worldbuilding/64_Empire/The Guild.md`;
      expect(fakeVault.getFileByPath(movedPath)).not.toBeNull();
      expect(
        parseMarkdownFrontmatter(fakeVault.contents.get(movedPath) ?? "")
          .frontmatter["snowflake-worldbuilding-kind"],
      ).toBe("Empire");
      const snapshot = await service.loadProject(project.projectFile);
      expect(
        snapshot.worldbuilding["Empire"]!.map((member) => member.name),
      ).toEqual(["The Guild"]);
      const character = snapshot.characters.find(
        (candidate) => candidate.name === "Ada",
      );
      const clause = character?.relationships[0]?.clauses.find(
        (candidate) => candidate.kind === "with",
      );
      expect(
        clause !== undefined && clause.kind === "with" && clause.term.kind === "link"
          ? clause.term.path
          : "",
      ).toContain("64_Empire/The Guild");
      const base = `${project.rootPath}/60_Worldbuilding/64_Empire/Empire.base`;
      expect(fakeVault.getFileByPath(base)).not.toBeNull();
      expect(fakeVault.contents.get(base) ?? "").toContain('== "Empire"');
    });

    it("deletes a kind whole, naming its costs first", async () => {
      const project = await service.createProject({ name: "Kind Delete" });
      await service.createWorldbuildingKind(project, "Faction");
      const guild = await service.createEntity(project.projectFile, {
        kind: "Faction",
        name: "The Guild",
      });
      const mention: RecordLine = {
        label: {
          path: `${project.rootPath}/20_Character/21_Category/Ally/Ally`,
          display: "Ally",
        },
        value: "member",
        clauses: [
          {
            kind: "with",
            term: {
              kind: "link",
              path: linkTarget(guild.path),
              name: "The Guild",
            },
          },
        ],
      };
      await service.createCharacter(project.projectFile, {
        name: "Ada",
        relationships: [mention],
      });
      const cost = await service.worldbuildingKindUsage(
        project.projectFile,
        "Faction",
      );
      expect(cost.entityCount).toBe(1);
      expect(cost.usage.records).toEqual(["Ada"]);
      // And the same by where the note stands.
      const byPath = await service.worldbuildingKindUsageByPath(project.projectFile, "Faction");
      expect(byPath.entityCount).toBe(1);
      expect(byPath.usage.listed).toEqual([]);
      expect(byPath.usage.records).toHaveLength(1);
      expect(byPath.usage.records[0]).toMatch(/\/Ada\.md$/u);
      await service.deleteWorldbuildingKind(project.projectFile, "Faction");
      expect(metadataRegistry(project.projectFile)).toEqual([]);
      expect(
        fakeVault.getAbstractFileByPath(
          `${project.rootPath}/60_Worldbuilding/64_Faction`,
        ),
      ).toBeNull();
      const snapshot = await service.loadProject(project.projectFile);
      expect(snapshot.worldbuilding["Faction"]).toBeUndefined();
      // The record line stays as written, for the health check to report.
      const character = snapshot.characters.find(
        (candidate) => candidate.name === "Ada",
      );
      expect(character?.relationships).toHaveLength(1);
    });

    it("brings a scene's overview level when a kind's notes leave its lists", async () => {
      const project = await service.createProject({ name: "Kind Overview" });
      await service.createWorldbuildingKind(project, "Faction");
      const hall = await service.createEntity(project.projectFile, {
        kind: "Faction",
        name: "The Hall",
      });
      // A link written with its folders says which note it means wherever it
      // stands, so the sweep takes it off a list of places as well.
      const scene = await service.createScene(project.projectFile, {
        title: "Meeting",
        locations: [`[[${linkTarget(hall.path)}|The Hall]]`, "the back room"],
      });
      const overview = (): string =>
        readMarkedSection(fakeVault.contents.get(scene.path) ?? "", "scene-fields") ?? "";
      expect(overview()).toContain("The Hall");

      await service.deleteWorldbuildingKind(project.projectFile, "Faction");

      const after = await service.loadProject(project.projectFile);
      expect(after.scenes[0]?.locations).toEqual(["the back room"]);
      expect(overview()).not.toContain("The Hall");
      expect(overview()).toContain("the back room");
      expect(await service.reconcileMemberFieldsBlock(after, scene.path)).toBe(false);
    });

    it("refuses a kind wearing the base machinery's own ids", async () => {
      const project = await service.createProject({ name: "Kind Reserved" });
      expect(
        await service.createWorldbuildingKind(project, "characters"),
      ).toEqual({ ok: false, code: "taken" });
      expect(await service.createWorldbuildingKind(project, "Scenes")).toEqual({
        ok: false,
        code: "taken",
      });
    });

    it("marks a fold-twin of a registered kind as unrepairable", async () => {
      const project = await service.createProject({ name: "Kind Twin" });
      await service.createWorldbuildingKind(project, "Faction");
      const folder = `${project.rootPath}/60_Worldbuilding/79_faction`;
      await fakeVault.createFolder(folder);
      await fakeVault.create(
        `${folder}/Shade.md`,
        [
          "---",
          "{",
          `  "snowflake-schema": ${SCHEMA_VERSION},`,
          '  "snowflake-document": "worldbuilding",',
          `  "snowflake-project-id": "${project.id}",`,
          '  "snowflake-entity-id": "entity-shade-1",',
          '  "snowflake-worldbuilding-kind": "faction",',
          '  "snowflake-name": "Shade",',
          '  "snowflake-rank": 1024,',
          '  "snowflake-description": ""',
          "}",
          "---",
          "# Shade",
          "",
        ].join("\n"),
      );
      const snapshot = await service.loadProject(project.projectFile);
      const issue = snapshot.structureIssues.find(
        (candidate) => candidate.code === "unregistered-worldbuilding-kind",
      );
      // Registering "faction" would collide with "Faction" under fold, so the
      // issue must not promise a repair the registration will refuse.
      expect(issue).toMatchObject({ field: "faction", repairable: false });
    });

    it("keeps a same-named outsider in a kind's deletion cost", async () => {
      const project = await service.createProject({ name: "Kind Namesake" });
      await service.createWorldbuildingKind(project, "Faction");
      const umbrella = await service.createEntity(project.projectFile, {
        kind: "Faction",
        name: "Umbrella",
      });
      await service.createEntity(project.projectFile, {
        kind: "Faction",
        name: "Shadow",
      });
      const mention: RecordLine = {
        label: {
          path: `${project.rootPath}/20_Character/21_Category/Ally/Ally`,
          display: "Ally",
        },
        value: "infiltrates",
        clauses: [
          {
            kind: "with",
            term: {
              kind: "link",
              path: linkTarget(umbrella.path),
              name: "Umbrella",
            },
          },
        ],
      };
      await service.createCharacter(project.projectFile, {
        name: "Shadow",
        relationships: [mention],
      });
      const cost = await service.worldbuildingKindUsage(
        project.projectFile,
        "Faction",
      );
      expect(cost.entityCount).toBe(2);
      // The character shares its name with a Faction entity; the report keeps
      // it anyway, because insiders are told apart by path, never by name.
      expect(cost.usage.records).toEqual(["Shadow"]);
    });

    it("keeps a kind's template choice, moving it with a rename", async () => {
      const project = await service.createProject({ name: "Kind Template" });
      await service.createWorldbuildingKind(project, "Faction");
      const sheet = `${project.rootPath}/80_Material/Faction Sheet.md`;
      await fakeVault.create(
        sheet,
        [
          "---",
          "{",
          `  "snowflake-schema": ${SCHEMA_VERSION},`,
          '  "snowflake-document": "material",',
          `  "snowflake-project-id": "${project.id}"`,
          "}",
          "---",
          "# Faction sheet",
          "",
          "### Banner",
          "",
          "What flies over them.",
          "",
          "### Seat",
          "",
        ].join("\n"),
      );
      await service.setKindTemplate(
        project.projectFile,
        "Faction",
        linkTarget(sheet),
      );
      expect(
        await service.kindTemplatePath(project.projectFile, "Faction"),
      ).toBe(linkTarget(sheet));
      expect(
        await service.kindTemplateFields(project.projectFile, "Faction"),
      ).toEqual([
        { title: "Banner", content: "What flies over them." },
        { title: "Seat", content: "" },
      ]);
      await service.renameWorldbuildingKind(
        project.projectFile,
        "Faction",
        "Empire",
      );
      expect(
        await service.kindTemplatePath(project.projectFile, "Empire"),
      ).toBe(linkTarget(sheet));
      expect(
        await service.kindTemplatePath(project.projectFile, "Faction"),
      ).toBeNull();
      await service.setKindTemplate(project.projectFile, "Empire", null);
      expect(
        await service.kindTemplatePath(project.projectFile, "Empire"),
      ).toBeNull();
    });

    it("keeps a kind's icon and sentence, and they follow the name", async () => {
      const project = await service.createProject({ name: "Kind Looks" });
      const made = await service.createWorldbuildingKind(project, "Faction", {
        icon: "flag",
        description: "Who marches together.",
      });
      expect(made.ok).toBe(true);
      const meta = (): Record<string, unknown> =>
        parseMarkdownFrontmatter(
          fakeVault.contents.get(project.projectFile) ?? "",
        ).frontmatter;
      expect(meta()["snowflake-kind-icons"]).toEqual({ Faction: "flag" });
      expect(meta()["snowflake-kind-descriptions"]).toEqual({
        Faction: "Who marches together.",
      });
      let snapshot = await service.loadProject(project.projectFile);
      expect(
        snapshot.worldbuildingKinds.find((kind) => kind.id === "Faction"),
      ).toMatchObject({ icon: "flag", description: "Who marches together." });
      // Built-ins never read the maps, whatever a hand-edit put there.
      expect(
        snapshot.worldbuildingKinds.find((kind) => kind.id === "time"),
      ).toMatchObject({ icon: null, description: null });

      await service.renameWorldbuildingKind(
        project.projectFile,
        "Faction",
        "Empire",
      );
      expect(meta()["snowflake-kind-icons"]).toEqual({ Empire: "flag" });
      snapshot = await service.loadProject(project.projectFile);
      expect(
        snapshot.worldbuildingKinds.find((kind) => kind.id === "Empire"),
      ).toMatchObject({ icon: "flag", description: "Who marches together." });

      await service.setKindAppearance(project.projectFile, "Empire", {
        icon: "crown",
        description: "",
      });
      snapshot = await service.loadProject(project.projectFile);
      expect(
        snapshot.worldbuildingKinds.find((kind) => kind.id === "Empire"),
      ).toMatchObject({ icon: "crown", description: null });

      await service.deleteWorldbuildingKind(project.projectFile, "Empire");
      expect(meta()["snowflake-kind-icons"]).toEqual({});
      expect(meta()["snowflake-kind-descriptions"]).toEqual({});
    });

    it("reports and repairs an unreadable per-kind map", async () => {
      const project = await service.createProject({ name: "Kind Looks Bad" });
      await service.createWorldbuildingKind(project, "Faction", {
        icon: "flag",
      });
      fakeVault.contents.set(
        project.projectFile,
        (fakeVault.contents.get(project.projectFile) ?? "").replace(
          '"Faction": "flag"',
          '"Faction": 7',
        ),
      );
      const snapshot = await service.loadProject(project.projectFile);
      const issue = snapshot.structureIssues.find(
        (candidate) =>
          candidate.code === "invalid-metadata-field" &&
          candidate.field === "snowflake-kind-icons",
      );
      expect(issue?.repairable).toBe(true);
      expect(
        snapshot.worldbuildingKinds.find((kind) => kind.id === "Faction"),
      ).toMatchObject({ icon: null });
      await service.repairMissingStructureItem(
        project.projectFile,
        project.projectFile,
        "snowflake-kind-icons",
      );
      const repaired = parseMarkdownFrontmatter(
        fakeVault.contents.get(project.projectFile) ?? "",
      ).frontmatter;
      expect(repaired["snowflake-kind-icons"]).toEqual({});
      expect(
        (await service.loadProject(project.projectFile)).structureIssues,
      ).toEqual([]);
    });
  });

  describe("custom-field templates", () => {
    it("scaffolds a template folder for every kind, new kinds included", async () => {
      const project = await service.createProject({ name: "Template Home" });
      const root = project.rootPath;
      for (const path of [
        `${root}/20_Character/24_Custom_Field`,
        `${root}/40_Scene/44_Custom_Field`,
        `${root}/60_Worldbuilding/61_Time/614_Custom_Field`,
        `${root}/60_Worldbuilding/62_Location/624_Custom_Field`,
        `${root}/60_Worldbuilding/63_Item/634_Custom_Field`,
      ]) {
        expect(fakeVault.nodes.has(path)).toBe(true);
      }
      await service.createWorldbuildingKind(project, "Faction");
      expect(
        fakeVault.nodes.has(
          `${root}/60_Worldbuilding/64_Faction/644_Custom_Field`,
        ),
      ).toBe(true);
    });

    it("reports a missing template folder and repair puts it back", async () => {
      const project = await service.createProject({ name: "Template Repair" });
      const path = `${project.rootPath}/20_Character/24_Custom_Field`;
      fakeVault.delete(path);
      const snapshot = await service.loadProject(project.projectFile);
      const issue = snapshot.structureIssues.find(
        (candidate) =>
          candidate.code === "missing-directory" && candidate.path === path,
      );
      expect(issue?.repairable).toBe(true);
      await service.repairMissingStructureItem(project.projectFile, path);
      expect(fakeVault.nodes.has(path)).toBe(true);
      expect(
        (await service.loadProject(project.projectFile)).structureIssues,
      ).toEqual([]);
    });

    it("writes a template note the canonical way and lists it", async () => {
      const project = await service.createProject({ name: "Template Write" });
      const saved = await service.saveCustomFieldTemplate(
        project.projectFile,
        "character",
        {
          name: "Combatant",
          description: "For anyone who fights.",
          fields: [
            { title: "Weapon", content: "" },
            { title: "Style", content: "How they move." },
          ],
        },
      );
      const path = `${project.rootPath}/20_Character/24_Custom_Field/Combatant.md`;
      expect(saved).toEqual({ ok: true, path });
      const content = fakeVault.contents.get(path) ?? "";
      const { frontmatter } = parseMarkdownFrontmatter(content);
      expect(frontmatter["snowflake-schema"]).toBe(SCHEMA_VERSION);
      expect(frontmatter["snowflake-document"]).toBe("template");
      expect(frontmatter["snowflake-template-type"]).toBe("custom-field");
      expect(String(frontmatter["snowflake-template-id"])).toMatch(
        /^field-template-/u,
      );
      expect(frontmatter["snowflake-description"]).toBe(
        "For anyone who fights.",
      );
      expect(readMarkedSection(content, "template-fields")).toBe(
        "### Weapon\n\n### Style\n\nHow they move.",
      );
      const listing = await service.listCustomFieldTemplates(
        project.projectFile,
      );
      expect(listing["character"]).toEqual([
        { name: "Combatant", description: "For anyone who fights.", path },
      ]);
      expect(listing["scene"]).toEqual([]);
      // The index runs a beat behind a write: it still says what the note
      // said before. Asked for the files, the listing says what the note says.
      fakeMetadataCache.behind.set(path, {
        ...frontmatter,
        "snowflake-description": "What the index last read.",
      });
      expect(
        (await service.listCustomFieldTemplates(project.projectFile))["character"],
      ).toEqual([{ name: "Combatant", description: "What the index last read.", path }]);
      expect(
        (await service.listCustomFieldTemplates(project.projectFile, { from: "files" }))["character"],
      ).toEqual([{ name: "Combatant", description: "For anyone who fights.", path }]);
      fakeMetadataCache.behind.delete(path);
      expect(
        await service.customFieldTemplateFields(
          project.projectFile,
          "character",
          "Combatant",
        ),
      ).toEqual([
        { title: "Weapon", content: "" },
        { title: "Style", content: "How they move." },
      ]);
    });

    it("refuses a taken or unsafe name unless an export overwrites", async () => {
      const project = await service.createProject({
        name: "Template Refusals",
      });
      const first = await service.saveCustomFieldTemplate(
        project.projectFile,
        "character",
        {
          name: "Combatant",
          description: "",
          fields: [{ title: "Weapon", content: "" }],
        },
      );
      expect(first.ok).toBe(true);
      const firstPath = first.ok ? first.path : "";
      const frontmatterOf = (): Record<string, unknown> =>
        parseMarkdownFrontmatter(fakeVault.contents.get(firstPath) ?? "")
          .frontmatter;
      expect("snowflake-description" in frontmatterOf()).toBe(false);
      const identity = frontmatterOf()["snowflake-template-id"];
      expect(
        await service.saveCustomFieldTemplate(project.projectFile, "character", {
          name: "combatant",
          description: "",
          fields: [],
        }),
      ).toEqual({ ok: false, code: "taken" });
      expect(
        await service.saveCustomFieldTemplate(project.projectFile, "character", {
          name: "Sliced/Name",
          description: "",
          fields: [],
        }),
      ).toEqual({ ok: false, code: "invalid-name" });
      // A name of dots alone is refused the same way, and not by a throw.
      expect(
        await service.saveCustomFieldTemplate(project.projectFile, "character", {
          name: "...",
          description: "",
          fields: [],
        }),
      ).toEqual({ ok: false, code: "invalid-name" });
      // An export lands on the standing note: identity kept, the rest replaced.
      const overwrite = await service.saveCustomFieldTemplate(
        project.projectFile,
        "character",
        {
          name: "combatant",
          description: "Sharper now.",
          fields: [{ title: "Stance", content: "Low." }],
        },
        { overwrite: true },
      );
      expect(overwrite).toEqual({ ok: true, path: firstPath });
      expect(frontmatterOf()["snowflake-template-id"]).toBe(identity);
      expect(frontmatterOf()["snowflake-description"]).toBe("Sharper now.");
      expect(
        readMarkedSection(fakeVault.contents.get(firstPath) ?? "", "template-fields"),
      ).toBe("### Stance\n\nLow.");
    });

    it("renames with the note and carries the kind default along", async () => {
      const project = await service.createProject({ name: "Template Rename" });
      const saved = await service.saveCustomFieldTemplate(
        project.projectFile,
        "location",
        {
          name: "Settlement",
          description: "",
          fields: [{ title: "Population", content: "" }],
        },
      );
      const savedPath = saved.ok ? saved.path : "";
      await service.setKindTemplate(
        project.projectFile,
        "location",
        linkTarget(savedPath),
      );
      const renamed = await service.saveCustomFieldTemplate(
        project.projectFile,
        "location",
        {
          name: "Town",
          description: "",
          fields: [{ title: "Population", content: "" }],
        },
        { previousName: "Settlement" },
      );
      const townPath = `${project.rootPath}/60_Worldbuilding/62_Location/624_Custom_Field/Town.md`;
      expect(renamed).toEqual({ ok: true, path: townPath });
      expect(fakeVault.contents.has(savedPath)).toBe(false);
      expect(
        await service.kindTemplatePath(project.projectFile, "location"),
      ).toBe(linkTarget(townPath));
      expect(
        await service.kindTemplateFields(project.projectFile, "location"),
      ).toEqual([{ title: "Population", content: "" }]);
      // Renaming onto another template is refused: replacing a second note
      // was never asked.
      await service.saveCustomFieldTemplate(project.projectFile, "location", {
        name: "Fort",
        description: "",
        fields: [],
      });
      expect(
        await service.saveCustomFieldTemplate(
          project.projectFile,
          "location",
          { name: "Fort", description: "", fields: [] },
          { previousName: "Town" },
        ),
      ).toEqual({ ok: false, code: "taken" });
    });

    it("deletes a template and clears every choice that named it", async () => {
      const project = await service.createProject({ name: "Template Delete" });
      const saved = await service.saveCustomFieldTemplate(
        project.projectFile,
        "scene",
        {
          name: "Battle",
          description: "",
          fields: [{ title: "Stakes", content: "" }],
        },
      );
      const savedPath = saved.ok ? saved.path : "";
      await service.setKindTemplate(
        project.projectFile,
        "scene",
        linkTarget(savedPath),
      );
      await service.deleteCustomFieldTemplate(
        project.projectFile,
        "scene",
        "Battle",
      );
      expect(fakeFileManager.trashCalls).toContain(savedPath);
      expect(
        await service.kindTemplatePath(project.projectFile, "scene"),
      ).toBeNull();
      expect(
        (await service.listCustomFieldTemplates(project.projectFile))["scene"],
      ).toEqual([]);
    });

    it("keeps template notes out of the member listings", async () => {
      const project = await service.createProject({
        name: "Template Invisible",
      });
      await service.saveCustomFieldTemplate(project.projectFile, "character", {
        name: "Combatant",
        description: "",
        fields: [{ title: "Weapon", content: "" }],
      });
      await service.saveCustomFieldTemplate(project.projectFile, "time", {
        name: "Era",
        description: "",
        fields: [{ title: "Span", content: "" }],
      });
      const snapshot = await service.loadProject(project.projectFile);
      expect(snapshot.characters).toEqual([]);
      expect(snapshot.worldbuilding["time"] ?? []).toEqual([]);
      expect(snapshot.structureIssues).toEqual([]);
    });

    it("restamps an old template note in the sweep", async () => {
      const project = await service.createProject({ name: "Template Stamp" });
      const path = `${project.rootPath}/40_Scene/44_Custom_Field/Old.md`;
      await fakeVault.create(
        path,
        [
          "---",
          "{",
          '  "snowflake-schema": 1,',
          '  "snowflake-document": "template",',
          '  "snowflake-template-type": "custom-field",',
          '  "snowflake-template-id": "field-template-old",',
          `  "snowflake-project-id": "${project.id}"`,
          "}",
          "---",
          "<!-- snowflake:section:template-fields:start -->",
          "### Kept",
          "<!-- snowflake:section:template-fields:end -->",
          "",
        ].join("\n"),
      );
      expect(await service.countOutdatedNotes(project.projectFile)).toBe(1);
      expect(await service.migrateMemberNotes(project.projectFile)).toEqual({
        migrated: 1,
        skipped: 0,
        created: [],
      });
      const { frontmatter } = parseMarkdownFrontmatter(
        fakeVault.contents.get(path) ?? "",
      );
      expect(frontmatter["snowflake-schema"]).toBe(SCHEMA_VERSION);
      expect(frontmatter["snowflake-template-id"]).toBe("field-template-old");
    });

    it("keeps a custom kind's template working through a kind rename", async () => {
      const project = await service.createProject({
        name: "Template Kind Rename",
      });
      await service.createWorldbuildingKind(project, "Faction");
      const saved = await service.saveCustomFieldTemplate(
        project.projectFile,
        "Faction",
        {
          name: "Order",
          description: "",
          fields: [{ title: "Creed", content: "" }],
        },
      );
      const savedPath = saved.ok ? saved.path : "";
      await service.setKindTemplate(
        project.projectFile,
        "Faction",
        linkTarget(savedPath),
      );
      const renamed = await service.renameWorldbuildingKind(
        project.projectFile,
        "Faction",
        "Guild",
      );
      expect(renamed.ok).toBe(true);
      const movedPath = `${project.rootPath}/60_Worldbuilding/64_Guild/644_Custom_Field/Order.md`;
      expect(fakeVault.contents.has(movedPath)).toBe(true);
      expect(
        await service.kindTemplatePath(project.projectFile, "Guild"),
      ).toBe(linkTarget(movedPath));
      expect(
        await service.kindTemplateFields(project.projectFile, "Guild"),
      ).toEqual([{ title: "Creed", content: "" }]);
    });
  });

  describe("custom fields on member notes", () => {
    it("stores the block after the prose section and round-trips it", async () => {
      const project = await service.createProject({ name: "Fields Store" });
      const character = await service.createCharacter(project.projectFile, {
        name: "Ada",
        characterProfile: "She writes in the margins of everything.",
        customFields: "### Eyes\n\nGrey.",
      });
      const content = fakeVault.contents.get(character.path) ?? "";
      expect(readMarkedSection(content, "custom-fields")).toBe(
        "### Eyes\n\nGrey.",
      );
      // The block stands after the profile prose, under the same heading.
      expect(content.indexOf("snowflake:section:custom-fields:start")).toBeGreaterThan(
        content.indexOf("snowflake:section:character-profile:start"),
      );
      expect(character.customFields).toBe("### Eyes\n\nGrey.");
      expect(character.characterProfile).toBe(
        "She writes in the margins of everything.",
      );
    });

    it("never reads the author's own prose as fields, H3 headings included", async () => {
      const project = await service.createProject({ name: "Fields Prose" });
      const entity = await service.createEntity(project.projectFile, {
        kind: "item",
        name: "Relic",
        notes: "### A heading the author wrote\n\nTheir own words.",
        customFields: "### Origin\n\nUnknown.",
      });
      expect(entity.notes).toBe(
        "### A heading the author wrote\n\nTheir own words.",
      );
      expect(entity.customFields).toBe("### Origin\n\nUnknown.");
      const updated = await service.updateEntity(
        project.projectFile,
        entity.entityId,
        {
          expectedRevision: entity.revision,
          customFields: "### Origin\n\nThe northern vaults.",
        },
      );
      expect(updated.notes).toBe(
        "### A heading the author wrote\n\nTheir own words.",
      );
      expect(updated.customFields).toBe("### Origin\n\nThe northern vaults.");
    });

    it("removes the deferred section when the last field leaves", async () => {
      const project = await service.createProject({ name: "Fields Leave" });
      const scene = await service.createScene(project.projectFile, {
        title: "Opening",
        customFields: "### Mood\n\nCold.",
      });
      expect(
        readMarkedSection(
          fakeVault.contents.get(scene.path) ?? "",
          "custom-fields",
        ),
      ).toBe("### Mood\n\nCold.");
      const cleared = await service.updateScene(
        project.projectFile,
        scene.sceneId,
        { expectedRevision: scene.revision, customFields: "" },
      );
      expect(cleared.customFields).toBe("");
      expect(
        readMarkedSection(
          fakeVault.contents.get(scene.path) ?? "",
          "custom-fields",
        ),
      ).toBeNull();
      // A fresh note never carries the block at all.
      const fresh = await service.createScene(project.projectFile, {
        title: "Second",
      });
      expect(
        readMarkedSection(
          fakeVault.contents.get(fresh.path) ?? "",
          "custom-fields",
        ),
      ).toBeNull();
    });
  });
});

describe("project series", () => {
  let service: SnowflakeProjectService;

  beforeEach(() => {
    const environment = createFakeEnvironment();
    service = new SnowflakeProjectService(
      environment.vault,
      environment.fileManager,
      environment.metadataCache,
    );
  });

  it("writes the series with the first note and reads it back on discovery", async () => {
    const book = await service.createProject({
      title: "Book One",
      locale: "en",
      series: { name: "Saga", book: 1 },
    });
    expect(book.series).toEqual({ name: "Saga", book: 1 });
    const frontmatter = await service.readManagedFrontmatter(book.projectFile);
    expect(frontmatter[FRONTMATTER_KEYS.series]).toBe("Saga");
    expect(frontmatter[FRONTMATTER_KEYS.seriesBook]).toBe(1);

    const lone = await service.createProject({ title: "Lone", locale: "zh-CN" });
    const lonely = await service.readManagedFrontmatter(lone.projectFile);
    expect(lonely).not.toHaveProperty(FRONTMATTER_KEYS.series);
    expect(lonely).not.toHaveProperty(FRONTMATTER_KEYS.seriesBook);

    const discovered = await service.discoverProjects();
    expect(discovered.map((project) => [project.title, project.series])).toEqual([
      ["Book One", { name: "Saga", book: 1 }],
      ["Lone", null],
    ]);
  });

  it("moves a project between series, drops the number alone, and takes it out", async () => {
    const project = await service.createProject({ title: "Book", locale: "en" });
    await service.setSeries(project.projectFile, { name: "Saga", book: 2 });
    expect((await service.loadProject(project.projectFile)).series).toEqual({
      name: "Saga",
      book: 2,
    });

    await service.setSeries(project.projectFile, { name: " Epic ", book: null });
    const unnumbered = await service.readManagedFrontmatter(project.projectFile);
    expect(unnumbered[FRONTMATTER_KEYS.series]).toBe("Epic");
    expect(unnumbered).not.toHaveProperty(FRONTMATTER_KEYS.seriesBook);

    await service.setSeries(project.projectFile, null);
    const cleared = await service.readManagedFrontmatter(project.projectFile);
    expect(cleared).not.toHaveProperty(FRONTMATTER_KEYS.series);
    expect(cleared).not.toHaveProperty(FRONTMATTER_KEYS.seriesBook);
    expect((await service.loadProject(project.projectFile)).series).toBeNull();
  });

  it("refuses a book number that is not a whole number above zero", async () => {
    const project = await service.createProject({ title: "Book", locale: "en" });
    await expect(
      service.setSeries(project.projectFile, { name: "Saga", book: 0 }),
    ).rejects.toThrow();
    await expect(
      service.setSeries(project.projectFile, { name: "Saga", book: 1.5 }),
    ).rejects.toThrow();
    expect((await service.loadProject(project.projectFile)).series).toBeNull();
  });

  it("reads a hand-edited note leniently: a bad number is no number, a bad name no series", async () => {
    const project = await service.createProject({ title: "Book", locale: "en" });
    await service.repository.updateFrontmatter(project.projectFile, {
      [FRONTMATTER_KEYS.series]: "Saga",
      [FRONTMATTER_KEYS.seriesBook]: "3",
    });
    expect((await service.loadProject(project.projectFile)).series).toEqual({
      name: "Saga",
      book: 3,
    });

    await service.repository.updateFrontmatter(project.projectFile, {
      [FRONTMATTER_KEYS.seriesBook]: 0,
    });
    expect((await service.loadProject(project.projectFile)).series).toEqual({
      name: "Saga",
      book: null,
    });

    await service.repository.updateFrontmatter(project.projectFile, {
      [FRONTMATTER_KEYS.series]: "   ",
      [FRONTMATTER_KEYS.seriesBook]: 2,
    });
    const loaded = await service.loadProject(project.projectFile);
    expect(loaded.series).toBeNull();
    expect(loaded.structureIssues).toEqual([]);
  });

  it("keeps the series on an archived project's ref", async () => {
    const project = await service.createProject({
      title: "Book",
      locale: "en",
      series: { name: "Saga", book: 1 },
    });
    const archived = await service.archiveProject(project.projectFile);
    expect(archived.series).toEqual({ name: "Saga", book: 1 });
    expect((await service.listArchivedProjects())[0]?.series).toEqual({
      name: "Saga",
      book: 1,
    });
  });
});

describe("batch seams", () => {
  let fakeVault: FakeVault;
  let service: SnowflakeProjectService;
  let project: ProjectSnapshot;
  let writes: Array<{ path: string; userInput: boolean }>;

  const stored = (path: string): Record<string, unknown> =>
    parseMarkdownFrontmatter(fakeVault.contents.get(path) ?? "").frontmatter;
  const statusRecord = (name: string): RecordLine => ({
    label: { path: `Def/World_Status/${name}/${name}`, display: name },
    value: "",
    clauses: [],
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
    writes = [];
    service.repository.onBodyWrite = (path, _before, _after, userInput) => {
      writes.push({ path, userInput });
    };
  });

  it("makes a character under the id and rank handed in, credited to the plugin", async () => {
    const ada = await service.createCharacterIn(
      project,
      {
        name: "Ada",
        color: "macaron-3",
        categoryPaths: ["Kin/Elf"],
        worldStatus: [statusRecord("Standing")],
        customFields: "- Eyes: grey",
      },
      { id: "character-ada", rank: 7000, userInput: false },
    );

    expect(ada.characterId).toBe("character-ada");
    expect(ada.rank).toBe(7000);
    expect(ada.hasStoredRank).toBe(true);
    expect(stored(ada.path)[FRONTMATTER_KEYS.sceneColor]).toBe("macaron-3");
    expect(stored(ada.path)[FRONTMATTER_KEYS.characterId]).toBe("character-ada");
    expect(ada.worldStatus).toHaveLength(1);
    expect(ada.customFields).toContain("Eyes: grey");
    // The note, its records and the vocabulary node its category needed all went by, none as the author's.
    expect(writes.length).toBeGreaterThanOrEqual(3);
    expect(writes.some((write) => write.path.endsWith("21_Category/Kin/Elf/Elf.md"))).toBe(true);
    expect(writes.every((write) => !write.userInput)).toBe(true);

    const loaded = await service.loadProject(project.projectFile);
    expect(loaded.structureIssues).toEqual([]);
    expect(loaded.characters.map((character) => [character.characterId, character.rank])).toEqual([
      ["character-ada", 7000],
    ]);
  });

  it("makes a scene and a worldbuilding note the same way, keeping record lines it cannot read", async () => {
    const dawn = await service.createSceneIn(
      project,
      {
        title: "Dawn",
        worldStatus: [],
        worldStatusUnrecognized: ["- Nobody wrote this one down"],
      },
      { id: "scene-dawn", rank: 3000, userInput: false },
    );
    expect(dawn.sceneId).toBe("scene-dawn");
    expect(dawn.rank).toBe(3000);
    expect(dawn.worldStatusUnrecognized).toEqual(["- Nobody wrote this one down"]);

    const harbor = await service.createEntityIn(
      project,
      {
        kind: "location",
        name: "Harbor",
        color: "macaron-5",
        relationshipsUnrecognized: ["- A line in no grammar"],
      },
      { id: "entity-harbor", rank: 2048, userInput: false },
    );
    expect(harbor.entityId).toBe("entity-harbor");
    expect(harbor.rank).toBe(2048);
    expect(stored(harbor.path)[FRONTMATTER_KEYS.sceneColor]).toBe("macaron-5");
    expect(harbor.relationshipsUnrecognized).toEqual(["- A line in no grammar"]);
    expect(writes.every((write) => !write.userInput)).toBe(true);

    // Without the options, the seams behave as the forms' saves do.
    writes.length = 0;
    const plain = await service.createCharacterIn(await service.loadProject(project.projectFile), {
      name: "Plain",
    });
    expect(plain.characterId).toMatch(/^character-/u);
    expect(plain.rank).toBe(1024);
    expect(FRONTMATTER_KEYS.sceneColor in stored(plain.path)).toBe(false);
    expect(writes.length).toBeGreaterThan(0);
    expect(writes.every((write) => write.userInput)).toBe(true);
  });

  it("rewrites notes through the loaded project, credited to the plugin, headings included", async () => {
    const bea = await service.createCharacter(project, { name: "Bea" });
    const dusk = await service.createScene(project, { title: "Dusk" });
    const harbor = await service.createEntity(project, { kind: "location", name: "Harbor" });
    writes.length = 0;

    const loaded = await service.loadProject(project.projectFile);
    const beatrix = await service.updateCharacterIn(
      loaded,
      bea.characterId,
      {
        expectedRevision: bea.revision,
        name: "Beatrix",
        motivation: "To sail.",
        categoryPaths: ["Kin/Dwarf"],
      },
      { userInput: false },
    );
    expect(beatrix.name).toBe("Beatrix");
    expect(beatrix.path).toMatch(/Beatrix\.md$/u);
    expect(beatrix.motivation).toBe("To sail.");
    expect(fakeVault.contents.get(beatrix.path)).toContain("# Beatrix");

    const night = await service.updateSceneIn(
      loaded,
      dusk.sceneId,
      { expectedRevision: dusk.revision, title: "Night", conflict: "The tide." },
      { userInput: false },
    );
    expect(night.title).toBe("Night");
    expect(night.conflict).toBe("The tide.");

    const port = await service.updateEntityIn(
      loaded,
      harbor.entityId,
      { expectedRevision: harbor.revision, description: "Where ships rest." },
      { userInput: false },
    );
    expect(port.description).toBe("Where ships rest.");

    expect(writes.length).toBeGreaterThanOrEqual(4);
    expect(writes.every((write) => !write.userInput)).toBe(true);
  });

  it("refuses the seams on a read-only project", async () => {
    const readOnly = { ...project, readOnly: true };
    await expect(
      service.ensureDefinitionPaths(readOnly, "character", "category", [], {
        replaceDescriptions: false,
      }),
    ).rejects.toBeInstanceOf(UnsupportedSchemaError);
  });

  it("raises vocabulary nodes with their descriptions, replacing one only when asked", async () => {
    const categoryRoot = `${project.rootPath}/20_Character/21_Category`;
    const descriptionOf = (taxonomy: string): unknown => {
      const leaf = taxonomy.split("/").pop() ?? taxonomy;
      return stored(`${categoryRoot}/${taxonomy}/${leaf}.md`)[FRONTMATTER_KEYS.description];
    };

    const first = await service.ensureDefinitionPaths(
      project,
      "character",
      "category",
      [
        { taxonomyPath: "Kin/Elf", description: "Pointed ears." },
        { taxonomyPath: "Kin", description: "Who one is born among." },
        { taxonomyPath: "", description: "" },
      ],
      { replaceDescriptions: false, userInput: false },
    );
    expect(first).toMatchObject({ created: ["Kin/Elf"], existing: ["Kin"], refused: [""] });
    expect(first.nodes.get("Kin/Elf")).toEqual({ taxonomyPath: "Kin/Elf", selfPath: `${categoryRoot}/Kin/Elf/Elf.md` });
    expect(descriptionOf("Kin/Elf")).toBe("Pointed ears.");
    // Kin stood, made on the way to Elf, and under skip it keeps what it has: nothing.
    expect(descriptionOf("Kin")).toBeUndefined();
    expect(writes.every((write) => !write.userInput)).toBe(true);

    const skipped = await service.ensureDefinitionPaths(
      project,
      "character",
      "category",
      [{ taxonomyPath: "kin/elf", description: "Ears to a point." }],
      { replaceDescriptions: false },
    );
    expect(skipped).toMatchObject({ created: [], existing: ["Kin/Elf"], refused: [] });
    // Asked for under another spelling, the node answers with the one it stands under.
    expect(skipped.nodes.get("kin/elf")).toEqual({ taxonomyPath: "Kin/Elf", selfPath: `${categoryRoot}/Kin/Elf/Elf.md` });
    expect(descriptionOf("Kin/Elf")).toBe("Pointed ears.");

    const replaced = await service.ensureDefinitionPaths(
      project,
      "character",
      "category",
      [
        { taxonomyPath: "Kin/Elf", description: "Ears to a point." },
        { taxonomyPath: "Kin", description: "Who one is born among." },
        { taxonomyPath: "Kin/Dwarf", description: "Of the deep halls." },
      ],
      { replaceDescriptions: true },
    );
    expect(replaced).toMatchObject({ created: ["Kin/Dwarf"], existing: ["Kin/Elf", "Kin"], refused: [] });
    expect(descriptionOf("Kin/Elf")).toBe("Ears to a point.");
    expect(descriptionOf("Kin")).toBe("Who one is born among.");
    expect(descriptionOf("Kin/Dwarf")).toBe("Of the deep halls.");
    expect(
      readMarkedSection(fakeVault.contents.get(`${categoryRoot}/Kin/Elf/Elf.md`) ?? "", "definition-fields"),
    ).toContain("Ears to a point.");
    expect((await service.loadProject(project.projectFile)).structureIssues).toEqual([]);
  });
});
