import type {
  CharacterType,
  EntityKindId,
  MacaronColor,
  ProgressStatus,
  ProjectLanguage,
  ProjectWorldbuildingKind,
  StepFingerprintMap,
  StepId,
  StepStatus,
  StepStatusMap,
  TimeKind,
  WorldbuildingKind,
  WorldbuildingKindId,
} from "../domain";
import type { ManagedFrontmatter } from "../repository";
import type {
  ManagedSectionsInspection,
  MarkerIssueCode,
  RecordLine,
} from "../templates";

export const DEFAULT_PROJECT_ROOT = "Snowflake Projects";

/**
 * Where archived projects go: one folder beside the project folders, so the
 * one-level discovery scan never reads into it. Unlocalized like the default
 * root above, because it must be found again whatever language the vault
 * later runs in.
 */
export const PROJECT_ARCHIVE_FOLDER = "Snowflake Archive";

/** The archive folder under one configured project root. */
export function projectArchiveRoot(rootPath: string): string {
  return rootPath.length === 0
    ? PROJECT_ARCHIVE_FOLDER
    : `${rootPath}/${PROJECT_ARCHIVE_FOLDER}`;
}

/**
 * Where exported manuscripts go unless the reader names a folder: beside the
 * projects, like the archive, and unlocalized for the same reason. Discovery
 * looks one level down for a project file and finds none there.
 */
export const PROJECT_EXPORT_FOLDER = "Snowflake Export";

/** The export folder under one configured project root. */
export function projectExportRoot(rootPath: string): string {
  return rootPath.length === 0
    ? PROJECT_EXPORT_FOLDER
    : `${rootPath}/${PROJECT_EXPORT_FOLDER}`;
}

/**
 * Where screen recordings go when the author keeps them in the Vault: beside
 * the projects, like the archive and the exports, and unlocalized for the
 * same reason. A recording belongs to no project, so there is one folder
 * for all of them.
 */
export const PROJECT_RECORDING_FOLDER = "Snowflake Recordings";

/** The recordings folder under one configured project root. */
export function projectRecordingRoot(rootPath: string): string {
  return rootPath.length === 0
    ? PROJECT_RECORDING_FOLDER
    : `${rootPath}/${PROJECT_RECORDING_FOLDER}`;
}

export const PROJECT_DIRECTORY_KEYS = [
  "system",
  "summaries",
  "characters",
  "synopses",
  "scenes",
  "draft",
  "worldbuilding",
  "writingSessions",
  "manuscriptAnalysis",
  "mentionIndex",
  "modificationHistory",
  "tasks",
  "foreshadowing",
  "revisions",
  "stickyNotes",
  "freeform",
  "timeline",
  "beatSheet",
  "relationshipGraph",
  "imports",
  "materials",
  "archive",
] as const;

export type ProjectDirectoryKey = (typeof PROJECT_DIRECTORY_KEYS)[number];

export interface ProjectPathLayout {
  projectFileName: string;
  directories: Readonly<Record<ProjectDirectoryKey, string>>;
  /** Kind subfolders inside the worldbuilding directory. */
  worldbuildingKinds: Readonly<Record<WorldbuildingKind, string>>;
  draftFileName: string;
}

export const PROJECT_PATH_LAYOUTS: Readonly<Record<ProjectLanguage, ProjectPathLayout>> = {
  en: {
    projectFileName: "001_Project_Metadata.md",
    directories: {
      system: "00_System",
      summaries: "10_Summary",
      characters: "20_Character",
      synopses: "30_Synopsis",
      scenes: "40_Scene",
      draft: "50_Manuscript",
      worldbuilding: "60_Worldbuilding",
      // One key for the whole chain: ensureFolder builds every level, and a
      // single entry keeps the id-recovery walk from visiting 70_Tool three
      // times over.
      writingSessions: "70_Tool/71_Data_Statistics/711_Writing_Session",
      // Three sibling data folders: the reader's own analysis choices, the
      // per-device mention index cache beside them, and the modification
      // history's monthly records, filed per device like the sessions.
      manuscriptAnalysis: "70_Tool/71_Data_Statistics/712_Prose_Analysis",
      mentionIndex: "70_Tool/71_Data_Statistics/713_Entity_Tracking",
      modificationHistory: "70_Tool/71_Data_Statistics/714_Modification_History",
      // The task-management chain, one entry per tenant like the statistics
      // chain above: the task file, the foreshadowing file, the revision
      // file and the sticky notes, each in its own folder.
      tasks: "70_Tool/72_Task_Management/721_Task",
      foreshadowing: "70_Tool/72_Task_Management/722_Foreshadowing",
      revisions: "70_Tool/72_Task_Management/723_Revision",
      stickyNotes: "70_Tool/72_Task_Management/724_Sticky_Note",
      // The visualization chain, one entry per tenant like the two above:
      // the freeform views, the timeline file, the beat sheet file and the
      // relationship graph's file, each in a folder of its own, numbered by
      // their places in the workspace's strip. The corkboard stands first
      // there and keeps no file, so the chain starts at the second.
      freeform: "70_Tool/73_Visualization/732_Freeform",
      timeline: "70_Tool/73_Visualization/733_Timeline",
      beatSheet: "70_Tool/73_Visualization/734_Beat_Sheet",
      relationshipGraph: "70_Tool/73_Visualization/735_Relationship_Graph",
      // The import chain: one file saying where imported parts came from.
      imports: "70_Tool/74_Import",
      materials: "80_Material",
      archive: "90_Archive",
    },
    worldbuildingKinds: {
      time: "61_Time",
      location: "62_Location",
      item: "63_Item",
    },
    draftFileName: "Draft.md",
  },
  "zh-CN": {
    projectFileName: "001_项目元数据.md",
    directories: {
      system: "00_系统",
      summaries: "10_概述",
      characters: "20_角色",
      synopses: "30_大纲",
      scenes: "40_场景",
      draft: "50_正文",
      worldbuilding: "60_世界观",
      writingSessions: "70_工具/71_数据统计/711_写作时段",
      manuscriptAnalysis: "70_工具/71_数据统计/712_正文分析",
      mentionIndex: "70_工具/71_数据统计/713_实体追踪",
      modificationHistory: "70_工具/71_数据统计/714_修改历史",
      tasks: "70_工具/72_任务管理/721_任务",
      foreshadowing: "70_工具/72_任务管理/722_伏笔",
      revisions: "70_工具/72_任务管理/723_修订",
      stickyNotes: "70_工具/72_任务管理/724_便签",
      freeform: "70_工具/73_可视化/732_自由画布",
      timeline: "70_工具/73_可视化/733_时间线",
      beatSheet: "70_工具/73_可视化/734_节拍表",
      relationshipGraph: "70_工具/73_可视化/735_关系图",
      imports: "70_工具/74_导入",
      materials: "80_素材",
      archive: "90_存档",
    },
    worldbuildingKinds: {
      time: "61_时间",
      location: "62_地点",
      item: "63_物品",
    },
    draftFileName: "初稿.md",
  },
  "zh-TW": {
    projectFileName: "001_專案中繼資料.md",
    directories: {
      system: "00_系統",
      summaries: "10_概述",
      characters: "20_角色",
      synopses: "30_大綱",
      scenes: "40_場景",
      draft: "50_正文",
      worldbuilding: "60_世界觀",
      writingSessions: "70_工具/71_資料統計/711_寫作時段",
      manuscriptAnalysis: "70_工具/71_資料統計/712_正文分析",
      mentionIndex: "70_工具/71_資料統計/713_實體追蹤",
      modificationHistory: "70_工具/71_資料統計/714_修改歷史",
      tasks: "70_工具/72_任務管理/721_任務",
      foreshadowing: "70_工具/72_任務管理/722_伏筆",
      revisions: "70_工具/72_任務管理/723_修訂",
      stickyNotes: "70_工具/72_任務管理/724_便利貼",
      freeform: "70_工具/73_視覺化/732_自由畫布",
      timeline: "70_工具/73_視覺化/733_時間線",
      beatSheet: "70_工具/73_視覺化/734_節拍表",
      relationshipGraph: "70_工具/73_視覺化/735_關係圖",
      imports: "70_工具/74_匯入",
      materials: "80_素材",
      archive: "90_封存",
    },
    worldbuildingKinds: {
      time: "61_時間",
      location: "62_地點",
      item: "63_物品",
    },
    draftFileName: "初稿.md",
  },
  ja: {
    projectFileName: "001_プロジェクトメタデータ.md",
    directories: {
      system: "00_システム",
      summaries: "10_概要",
      characters: "20_キャラクター",
      synopses: "30_あらすじ",
      scenes: "40_シーン",
      draft: "50_原稿",
      worldbuilding: "60_世界観",
      writingSessions: "70_ツール/71_統計データ/711_執筆セッション",
      manuscriptAnalysis: "70_ツール/71_統計データ/712_文章分析",
      mentionIndex: "70_ツール/71_統計データ/713_エンティティ追跡",
      modificationHistory: "70_ツール/71_統計データ/714_変更履歴",
      tasks: "70_ツール/72_タスク管理/721_タスク",
      foreshadowing: "70_ツール/72_タスク管理/722_伏線",
      revisions: "70_ツール/72_タスク管理/723_修正",
      stickyNotes: "70_ツール/72_タスク管理/724_付箋",
      freeform: "70_ツール/73_可視化/732_フリーキャンバス",
      timeline: "70_ツール/73_可視化/733_タイムライン",
      beatSheet: "70_ツール/73_可視化/734_ビートシート",
      relationshipGraph: "70_ツール/73_可視化/735_相関図",
      imports: "70_ツール/74_インポート",
      materials: "80_資料",
      archive: "90_アーカイブ",
    },
    worldbuildingKinds: {
      time: "61_時間",
      location: "62_場所",
      item: "63_アイテム",
    },
    draftFileName: "初稿.md",
  },
  // Korean writes its words apart, so its names join them with underscores,
  // as the English names do.
  ko: {
    projectFileName: "001_프로젝트_메타데이터.md",
    directories: {
      system: "00_시스템",
      summaries: "10_요약",
      characters: "20_캐릭터",
      synopses: "30_시놉시스",
      scenes: "40_장면",
      draft: "50_원고",
      worldbuilding: "60_세계관",
      writingSessions: "70_도구/71_데이터_통계/711_집필_세션",
      manuscriptAnalysis: "70_도구/71_데이터_통계/712_원고_분석",
      mentionIndex: "70_도구/71_데이터_통계/713_엔티티_추적",
      modificationHistory: "70_도구/71_데이터_통계/714_변경_기록",
      tasks: "70_도구/72_작업_관리/721_작업",
      foreshadowing: "70_도구/72_작업_관리/722_복선",
      revisions: "70_도구/72_작업_관리/723_수정안",
      stickyNotes: "70_도구/72_작업_관리/724_스티커_메모",
      freeform: "70_도구/73_시각화/732_자유_캔버스",
      timeline: "70_도구/73_시각화/733_타임라인",
      beatSheet: "70_도구/73_시각화/734_비트_시트",
      relationshipGraph: "70_도구/73_시각화/735_관계도",
      imports: "70_도구/74_가져오기",
      materials: "80_자료",
      archive: "90_아카이브",
    },
    worldbuildingKinds: {
      time: "61_시간",
      location: "62_장소",
      item: "63_아이템",
    },
    draftFileName: "초고.md",
  },
  fr: {
    projectFileName: "001_Métadonnées_du_projet.md",
    directories: {
      system: "00_Système",
      summaries: "10_Résumé",
      characters: "20_Personnage",
      synopses: "30_Synopsis",
      scenes: "40_Scène",
      draft: "50_Manuscrit",
      worldbuilding: "60_Univers",
      writingSessions: "70_Outil/71_Statistiques/711_Session_d'écriture",
      manuscriptAnalysis: "70_Outil/71_Statistiques/712_Analyse_du_texte",
      mentionIndex: "70_Outil/71_Statistiques/713_Suivi_des_entités",
      modificationHistory: "70_Outil/71_Statistiques/714_Historique_des_modifications",
      tasks: "70_Outil/72_Gestion_des_tâches/721_Tâche",
      foreshadowing: "70_Outil/72_Gestion_des_tâches/722_Préfiguration",
      revisions: "70_Outil/72_Gestion_des_tâches/723_Révision",
      stickyNotes: "70_Outil/72_Gestion_des_tâches/724_Pense-bête",
      freeform: "70_Outil/73_Visualisation/732_Toile_libre",
      timeline: "70_Outil/73_Visualisation/733_Chronologie",
      beatSheet: "70_Outil/73_Visualisation/734_Trame_narrative",
      relationshipGraph: "70_Outil/73_Visualisation/735_Graphe_des_relations",
      imports: "70_Outil/74_Import",
      materials: "80_Documentation",
      archive: "90_Archives",
    },
    worldbuildingKinds: {
      time: "61_Temps",
      location: "62_Lieu",
      item: "63_Objet",
    },
    draftFileName: "Brouillon.md",
  },
  de: {
    projectFileName: "001_Projektmetadaten.md",
    directories: {
      system: "00_System",
      summaries: "10_Zusammenfassung",
      characters: "20_Figur",
      synopses: "30_Synopsis",
      scenes: "40_Szene",
      draft: "50_Manuskript",
      worldbuilding: "60_Weltenbau",
      writingSessions: "70_Werkzeug/71_Statistik/711_Schreibsitzung",
      manuscriptAnalysis: "70_Werkzeug/71_Statistik/712_Textanalyse",
      mentionIndex: "70_Werkzeug/71_Statistik/713_Entitäten-Tracking",
      modificationHistory: "70_Werkzeug/71_Statistik/714_Änderungsverlauf",
      tasks: "70_Werkzeug/72_Aufgabenverwaltung/721_Aufgabe",
      foreshadowing: "70_Werkzeug/72_Aufgabenverwaltung/722_Vorausdeutung",
      revisions: "70_Werkzeug/72_Aufgabenverwaltung/723_Überarbeitung",
      stickyNotes: "70_Werkzeug/72_Aufgabenverwaltung/724_Haftnotiz",
      freeform: "70_Werkzeug/73_Visualisierung/732_Freie_Leinwand",
      timeline: "70_Werkzeug/73_Visualisierung/733_Zeitleiste",
      beatSheet: "70_Werkzeug/73_Visualisierung/734_Beat_Sheet",
      relationshipGraph: "70_Werkzeug/73_Visualisierung/735_Beziehungsgraph",
      imports: "70_Werkzeug/74_Import",
      materials: "80_Material",
      archive: "90_Archiv",
    },
    worldbuildingKinds: {
      time: "61_Zeit",
      location: "62_Ort",
      item: "63_Gegenstand",
    },
    draftFileName: "Entwurf.md",
  },
  es: {
    projectFileName: "001_Metadatos_del_proyecto.md",
    directories: {
      system: "00_Sistema",
      summaries: "10_Resumen",
      characters: "20_Personaje",
      synopses: "30_Sinopsis",
      scenes: "40_Escena",
      draft: "50_Manuscrito",
      worldbuilding: "60_Construcción_de_mundos",
      writingSessions: "70_Herramienta/71_Estadísticas/711_Sesión_de_escritura",
      manuscriptAnalysis: "70_Herramienta/71_Estadísticas/712_Análisis_del_texto",
      mentionIndex: "70_Herramienta/71_Estadísticas/713_Seguimiento_de_entidades",
      modificationHistory: "70_Herramienta/71_Estadísticas/714_Historial_de_cambios",
      tasks: "70_Herramienta/72_Gestión_de_tareas/721_Tarea",
      foreshadowing: "70_Herramienta/72_Gestión_de_tareas/722_Presagio",
      revisions: "70_Herramienta/72_Gestión_de_tareas/723_Revisión",
      stickyNotes: "70_Herramienta/72_Gestión_de_tareas/724_Nota_adhesiva",
      freeform: "70_Herramienta/73_Visualización/732_Lienzo_libre",
      timeline: "70_Herramienta/73_Visualización/733_Línea_de_tiempo",
      beatSheet: "70_Herramienta/73_Visualización/734_Escaleta",
      relationshipGraph: "70_Herramienta/73_Visualización/735_Mapa_de_relaciones",
      imports: "70_Herramienta/74_Importación",
      materials: "80_Material",
      archive: "90_Archivo",
    },
    worldbuildingKinds: {
      time: "61_Tiempo",
      location: "62_Lugar",
      item: "63_Objeto",
    },
    draftFileName: "Borrador.md",
  },
};

/** A project as the kind lookups need it: where it is and what kinds it has. */
export interface KindScope {
  rootPath: string;
  locale: ProjectLanguage;
  worldbuildingKinds: readonly ProjectWorldbuildingKind[];
}

/**
 * The folder name of one worldbuilding kind: the registered descriptor's when
 * the project lists the kind, and the layout's own for a built-in id even
 * when the descriptor list is not at hand. An unregistered custom id has no
 * folder to name.
 */
export function worldbuildingKindFolderName(
  scope: KindScope,
  kind: WorldbuildingKindId,
): string | null {
  const registered = scope.worldbuildingKinds.find(
    (candidate) => candidate.id === kind,
  );
  if (registered !== undefined) return registered.folderName;
  const layout = getProjectPathLayout(scope.locale);
  return kind in layout.worldbuildingKinds
    ? layout.worldbuildingKinds[kind as WorldbuildingKind]
    : null;
}

/** The vault path of a project's worldbuilding kind folder. */
export function worldbuildingKindFolder(
  scope: KindScope,
  kind: WorldbuildingKindId,
): string {
  const layout = getProjectPathLayout(scope.locale);
  const folderName = worldbuildingKindFolderName(scope, kind);
  if (folderName === null) {
    throw new Error(`Unknown worldbuilding kind "${kind}".`);
  }
  return `${scope.rootPath}/${layout.directories.worldbuilding}/${folderName}`;
}

/**
 * The project-relative folder an entity kind's notes live in, which is also
 * where the kind's own definition files sit.
 */
export function entityKindFolder(
  scope: KindScope,
  kind: EntityKindId,
): string {
  const layout = getProjectPathLayout(scope.locale);
  if (kind === "character") return layout.directories.characters;
  if (kind === "scene") return layout.directories.scenes;
  const folderName = worldbuildingKindFolderName(scope, kind);
  if (folderName === null) {
    throw new Error(`Unknown worldbuilding kind "${kind}".`);
  }
  return `${layout.directories.worldbuilding}/${folderName}`;
}

export function getProjectPathLayout(language: ProjectLanguage): ProjectPathLayout {
  return PROJECT_PATH_LAYOUTS[language];
}

export function getProjectMetadataRelativePath(language: ProjectLanguage): string {
  const layout = getProjectPathLayout(language);
  return `${layout.directories.system}/${layout.projectFileName}`;
}

export { FRONTMATTER_KEYS } from "../domain";

export type ProjectLocator = string | ProjectRef | ProjectSnapshot;

/**
 * Where a project stands among the books of a series: the series by name,
 * and the book's number in it when the author gave one. Standing together
 * shares nothing by itself; what the books share, they import from one
 * another, and the series is how the dialogs know which to offer first.
 */
export interface ProjectSeries {
  name: string;
  book: number | null;
}

export interface ProjectRef {
  projectFile: string;
  rootPath: string;
  id: string;
  title: string;
  locale: ProjectLanguage;
  readOnly: boolean;
  /** The series the project is a book of, or null for one on its own. */
  series: ProjectSeries | null;
  /**
   * Every worldbuilding kind the project has, built-ins first, then the
   * registered custom kinds in registry order. Read off the metadata note, so
   * a ref carries it wherever the ref goes.
   */
  worldbuildingKinds: ProjectWorldbuildingKind[];
}

export interface ProjectLinks {
  draft: string | null;
}

/**
 * One kind's bucket of a snapshot. The map holds a row for every kind the
 * project lists, so an empty answer means an id from somewhere else — a pane
 * left open on a kind since deleted, say — and the caller reads that as no
 * entities rather than as a crash.
 */
export function entitiesOf(
  project: Pick<ProjectSnapshot, "worldbuilding">,
  kind: WorldbuildingKindId,
): WorldbuildingRecord[] {
  return project.worldbuilding[kind] ?? [];
}

/**
 * The name a scene's own link shows for the note at a path, where it shows
 * one. Asked of the scene's own names alone, so a path that happens to spell
 * a word every object answers to is no name.
 */
export function shownCastName(
  scene: Pick<SceneRecord, "castNames">,
  path: string,
): string | undefined {
  const names = scene.castNames;
  return names !== undefined && Object.prototype.hasOwnProperty.call(names, path)
    ? names[path]
    : undefined;
}

export interface ProjectSnapshot extends ProjectRef {
  steps: StepStatusMap;
  links: ProjectLinks;
  reviewedFingerprints: StepFingerprintMap;
  currentFingerprints: StepFingerprintMap;
  needsReview: StepId[];
  schemaVersion: number | null;
  characters: CharacterRecord[];
  scenes: SceneRecord[];
  /** One bucket per kind the project has, keyed by kind id. */
  worldbuilding: Record<WorldbuildingKindId, WorldbuildingRecord[]>;
  artifacts: Partial<Record<StepId, ArtifactSnapshot>>;
  structureIssues: ProjectStructureIssue[];
}

export const PROJECT_STRUCTURE_ISSUE_CODES = [
  "missing-metadata-field",
  "invalid-metadata-field",
  "missing-directory",
  "missing-artifact",
  "missing-system-template",
  "invalid-system-template",
  "missing-base",
  // One code per kind of name, because the sentence that explains the drift
  // has to say which name it means and where that name is changed.
  "mismatched-character-title",
  "mismatched-scene-title",
  "mismatched-entity-title",
  "mismatched-project-folder",
  "invalid-artifact-metadata",
  // One per reference nothing can be done about automatically: which note
  // takes the place of the one that went is the author's decision, and a
  // record line is a sentence they wrote.
  "dangling-scene-pov",
  "dangling-time-span",
  "dangling-record-link",
  // One per thing that can be wrong with a stored link, because each is mended
  // a different way: written out in full, or taken off the list.
  "unlinked-path",
  "incomplete-link",
  "foreign-link",
  "missing-link",
  "extension-in-link",
  // One per way a manuscript can lose its order, because a note carrying no
  // position, a note carrying nonsense, and two notes claiming the same place
  // are three different sentences with three different repairs.
  "missing-manuscript-sequence",
  "invalid-manuscript-sequence",
  "duplicate-manuscript-sequence",
  // One per thing that can be wrong around a definition tree: a node folder
  // without the note its links resolve to, a link naming a node that is not
  // there, and a link whose displayed name a folder rename left behind.
  "missing-definition-node",
  "unresolved-definition-link",
  "stale-definition-alias",
  // A statistics file still standing in the folder an older build filed it
  // in. The plugin reads it where it stands and moves it in its own time, so
  // this is an offer rather than damage: repairing here moves it now.
  "misfiled-statistics-file",
  // Notes carry a worldbuilding kind the registry does not list, which a
  // hand-restored backup or a hand-edited registry can leave behind. The
  // repair registers the kind and ensures its folder, so the notes come back
  // into the fold instead of standing invisible.
  "unregistered-worldbuilding-kind",
  // A folder the plugin builds for itself the moment it has something to put
  // in it. Absent, nothing is wrong and nothing is waiting: this is an offer
  // to tidy the tree now, not damage to be repaired before work can go on.
  "missing-on-demand-directory",
] as const;

export type ProjectStructureIssueCode =
  (typeof PROJECT_STRUCTURE_ISSUE_CODES)[number];

/**
 * The issues that are an offer rather than damage. The plugin reads what they
 * name perfectly well and would put it right in its own time; the health
 * report lists them so the author may do it now instead, and they must not
 * put the project's health in the red for a file that is only where an older
 * build kept it.
 */
export const ADVISORY_STRUCTURE_ISSUE_CODES: ReadonlySet<ProjectStructureIssueCode> =
  new Set<ProjectStructureIssueCode>([
    "misfiled-statistics-file",
    "missing-on-demand-directory",
  ]);

/**
 * The directories a project can stand without: every folder of the tool
 * chain, and nothing else.
 *
 * This is not a list of what creation leaves out. A new project is built with
 * all of them, as it is with every other folder of the layout. It is a list
 * of the folders whose absence costs nothing: each holds only what its own
 * writer puts there -- the sessions, the two statistics caches and the
 * modification history's records, the task,
 * foreshadowing and revision files, the sticky notes, the freeform views,
 * the timeline, the beat sheet, the relationship graph and the import
 * record -- and each of those writers ensures its chain on the way to a
 * write, so an absent folder is back the moment there is something to keep
 * in it. No step reads one, and no note is filed by one.
 *
 * Demanding any of them would mark as damaged every project made before its
 * feature. A project from 0.7.0 has no tool chain at all, and would open in
 * the red, its steps no longer reconciled, over folders nothing is waiting
 * for. The 711-713 folders were once told as damage on the ground that they
 * are part of the shape a project is built with; so are the rest, and all
 * thirteen are made, written and put back the same way, so all thirteen
 * are told the same way.
 */
export const ON_DEMAND_DIRECTORY_KEYS: ReadonlySet<ProjectDirectoryKey> =
  new Set<ProjectDirectoryKey>([
    "writingSessions",
    "manuscriptAnalysis",
    "mentionIndex",
    "modificationHistory",
    "tasks",
    "foreshadowing",
    "revisions",
    "stickyNotes",
    "freeform",
    "timeline",
    "beatSheet",
    "relationshipGraph",
    "imports",
  ]);

/** A project-level contract problem that exists before marker inspection. */
export interface ProjectStructureIssue {
  code: ProjectStructureIssueCode;
  path: string;
  stepIds: StepId[];
  field?: string;
  /**
   * One value the sentence itself needs: a count, a document type, the name a
   * note should be filed under. Never a list — what the report names, it names
   * in `names`.
   */
  expected?: string;
  /**
   * What the issue found, one entry to a line. Written as the path inside the
   * project wherever the project knows one, so two notes sharing a name are
   * told apart, and as the link stored it when it names nothing the project
   * can place.
   */
  names?: string[];
  canOpen: boolean;
  /** True only when the issue has a deterministic, content-preserving fix. */
  repairable: boolean;
  /**
   * Whether the issue is damage, or an offer the report lists and nothing
   * else acts on. Set once where the issue is found, from its code, so every
   * reader -- the health flag, the report, the reconciliation, a step's own
   * warning -- asks the issue rather than a set of codes.
   */
  blocking: boolean;
}

/**
 * Which notes name one member, split because deleting it costs each kind
 * something different: an entry in a list can simply go, a field holding one
 * note leaves the note that holds it needing a decision only the author can
 * make, and a record line is a sentence the author wrote about the two of
 * them. A note in more than one of those appears in each.
 */
export interface MemberUsage {
  /** Notes listing it among others, which lose the entry and nothing else. */
  listed: string[];
  /** Notes naming it where only one note fits: a point of view, a period end. */
  needsDecision: string[];
  /** Notes whose world status or relationships mention it. */
  records: string[];
}

/**
 * The same three lists with each note by where it stands in the vault, for a
 * reader that tells notes apart by more than their titles. Each note is
 * there once, in the order the project lists it.
 */
export interface MemberUsagePaths {
  listed: string[];
  needsDecision: string[];
  records: string[];
}

/**
 * Which notes use one definition node directly, split because removing the
 * node costs each something different: a category entry in a list can simply
 * go, while a record line is a sentence the author wrote under that label.
 */
export interface DefinitionNodeUsage {
  /** Display names of notes categorized under the node itself. */
  listed: string[];
  /** Display names of notes whose record lines carry the node as a label. */
  records: string[];
}

/**
 * One node of a definition tree, in the order the tree is read: depth first,
 * siblings by folded name. A node exists because its folder does; the two
 * flags carry the ways it can half-exist — a folder without the note its
 * links resolve to, and a path members reference that no folder spells.
 */
export interface DefinitionNodeInfo {
  /** The taxonomy path below the tree root, `Race/Elf`. */
  taxonomyPath: string;
  /** The last segment, which is the folder's own name. */
  name: string;
  /** How many segments the path has; 1 directly under the root. */
  depth: number;
  /** Vault path of the node's folder, standing or not. */
  folderPath: string;
  /** Vault path of the node's `_self.md`. */
  selfPath: string;
  /** What the node's note says it means; empty while it says nothing. */
  description: string;
  /** The folder stands but its `_self.md` is not there. */
  missingSelf: boolean;
  /** Members reference the path but no folder spells it. */
  missing: boolean;
  /** The notes naming this very node, not its children. */
  usage: DefinitionNodeUsage;
}

/** One kind's tree of one vocabulary: where it roots, and every node in order. */
export interface DefinitionTreeInfo {
  /** Vault path of the tree's root folder, which may not exist yet. */
  rootPath: string;
  nodes: DefinitionNodeInfo[];
}

/** One vocabulary across every entity kind of the project, keyed by kind id. */
export type DefinitionForest = Record<EntityKindId, DefinitionTreeInfo>;

/** One custom-field template as the tables list it. */
export interface CustomFieldTemplateInfo {
  /** The note's own name, which is the template's. */
  name: string;
  /** The sentence its frontmatter holds; empty while it holds none. */
  description: string;
  /** Vault path of the template note. */
  path: string;
}

/**
 * Whose words a write carries. A write through the plugin's own screens is
 * the author's typing, and is counted towards their writing. One that says
 * false is somebody else's: a tool's through the local API, or the plugin's
 * own housekeeping. The note is then read afresh and nothing is credited.
 */
export interface WriteOrigin {
  userInput?: boolean;
}

export interface CreateProjectOptions extends WriteOrigin {
  name?: string;
  title?: string;
  rootPath?: string;
  locale?: ProjectLanguage;
  language?: ProjectLanguage;
  /** The series the new project is born into, written with its first note. */
  series?: ProjectSeries | null;
}

export interface RepairResult {
  project: ProjectSnapshot;
  created: string[];
  repaired: string[];
  unchanged: string[];
  conflicts: Array<{ path: string; reason: string }>;
  sectionResults: RepairSectionResult[];
}

export interface RepairSectionResult {
  path: string;
  sectionId: string;
  status: "unchanged" | "conflict";
  code?: MarkerIssueCode;
  reason?: string;
  markerSectionId?: string;
  relatedSectionId?: string;
}

export interface CharacterInput {
  name: string;
  type?: CharacterType;
  aliases?: string[];
  /** Category paths beyond the role, `Character/Race/Elf`; links are built here. */
  categoryPaths?: string[];
  progressStatus?: ProgressStatus | null;
  oneSentenceStoryline?: string;
  motivation?: string;
  goal?: string;
  conflict?: string;
  growth?: string;
  worldStatus?: RecordLine[];
  relationships?: RecordLine[];
  /** Record lines the plugin could not read, kept word for word under the parsed ones. */
  worldStatusUnrecognized?: string[];
  relationshipsUnrecognized?: string[];
  oneParagraphStoryline?: string;
  characterSynopsis?: string;
  characterProfile?: string;
  customFields?: string;
  /** The card's tint; absent or null for none. */
  color?: MacaronColor | null;
  /** Picture links as raw wikilinks, kept exactly as given. */
  gallery?: string[];
  /** The main picture, one of `gallery`'s entries; null for none. Absent leaves it as it is. */
  galleryMain?: string | null;
}

export interface CharacterPatch {
  /** Revision shown to the editor before the user began changing fields. */
  expectedRevision: string;
  /** The card's tint, null to take it off. Absent leaves the note as it is. */
  color?: MacaronColor | null;
  name?: string;
  /** The part the character plays, null to take it off. Absent leaves it as it is. */
  type?: CharacterType | null;
  aliases?: string[];
  categoryPaths?: string[];
  progressStatus?: ProgressStatus | null;
  oneSentenceStoryline?: string;
  motivation?: string;
  goal?: string;
  conflict?: string;
  growth?: string;
  worldStatus?: RecordLine[];
  relationships?: RecordLine[];
  oneParagraphStoryline?: string;
  characterSynopsis?: string;
  characterProfile?: string;
  customFields?: string;
  /** Picture links as raw wikilinks, kept exactly as given. */
  gallery?: string[];
  /** The main picture, one of `gallery`'s entries; null for none. Absent leaves it as it is. */
  galleryMain?: string | null;
}

export interface CharacterRecord {
  id: string;
  characterId: string;
  projectId: string;
  path: string;
  name: string;
  /** Sparse ordering value used by the character table. */
  rank: number;
  /** False when `rank` is the fallback because the note stores no usable rank. */
  hasStoredRank: boolean;
  /**
   * The role, read from the category links first, the legacy key second, and
   * null when the character has been given neither.
   */
  type: CharacterType | null;
  /** Null while the note has never chosen a progress status. */
  progressStatus: ProgressStatus | null;
  aliases: string[];
  /** Category links exactly as stored, `[[…/Full/Path/_self|Full/Path]]`. */
  categories: string[];
  oneSentenceStoryline: string;
  motivation: string;
  goal: string;
  conflict: string;
  growth: string;
  /** Null while the note wears no colour, or names one this build does not know. */
  color: MacaronColor | null;
  /** Picture links exactly as stored, `[[…/25_Gallery/portrait.png]]`; empty while the note has none. */
  gallery: string[];
  /** The list entry shown first, or null while none is chosen. */
  galleryMain: string | null;
  /** Record lines from the note's body sections. */
  worldStatus: RecordLine[];
  relationships: RecordLine[];
  worldStatusUnrecognized: string[];
  relationshipsUnrecognized: string[];
  oneParagraphStoryline: string;
  characterSynopsis: string;
  characterProfile: string;
  /** The custom-fields block as stored; empty while the note carries none. */
  customFields: string;
  sectionHealth: ManagedSectionsInspection;
  /** True while the note predates the generated fields block. */
  unmigrated: boolean;
  /** Stable fingerprint of the complete managed Markdown note. */
  revision: string;
  readOnly: boolean;
}

export interface SceneInput {
  title: string;
  povPath?: string | null;
  aliases?: string[];
  categoryPaths?: string[];
  progressStatus?: ProgressStatus | null;
  times?: string[];
  locations?: string[];
  characters?: string[];
  conflict?: string;
  worldStatus?: RecordLine[];
  relationships?: RecordLine[];
  /** Record lines the plugin could not read, kept word for word under the parsed ones. */
  worldStatusUnrecognized?: string[];
  relationshipsUnrecognized?: string[];
  events?: string;
  planning?: string;
  customFields?: string;
  /** The board tint, null to take it off. Absent leaves the note as it is. */
  color?: MacaronColor | null;
  /** Manuscript links as raw wikilinks, kept exactly as given. */
  linkedManuscript?: string[];
  /** Picture links as raw wikilinks, kept exactly as given. */
  gallery?: string[];
  /** The main picture, one of `gallery`'s entries; null for none. Absent leaves it as it is. */
  galleryMain?: string | null;
}

/** A position, or a relative destination resolved against the latest persisted order. */
export type SceneMoveTarget = number | ((orderIds: readonly string[]) => number | null);

/** The same for a character or a worldbuilding note, resolved against its kind's persisted order. */
export type MemberMoveTarget = SceneMoveTarget;

/** The exact content revisions on either side of one successful rank write. */
export interface RankRevisionChange {
  id: string;
  before: string;
  after: string;
}

export interface ScenePatch {
  /** Revision shown to the editor before the user began changing fields. */
  expectedRevision: string;
  title?: string;
  povPath?: string | null;
  aliases?: string[];
  categoryPaths?: string[];
  progressStatus?: ProgressStatus | null;
  times?: string[];
  locations?: string[];
  characters?: string[];
  conflict?: string;
  worldStatus?: RecordLine[];
  relationships?: RecordLine[];
  events?: string;
  planning?: string;
  customFields?: string;
  /** The board tint, null to take it off. Absent leaves the note as it is. */
  color?: MacaronColor | null;
  /** Manuscript links as raw wikilinks, kept exactly as given. */
  linkedManuscript?: string[];
  /** Picture links as raw wikilinks, kept exactly as given. */
  gallery?: string[];
  /** The main picture, one of `gallery`'s entries; null for none. Absent leaves it as it is. */
  galleryMain?: string | null;
}

export interface SceneRecord {
  id: string;
  sceneId: string;
  projectId: string;
  path: string;
  title: string;
  rank: number;
  /** False when `rank` is the fallback because the note stores no usable rank. */
  hasStoredRank: boolean;
  /** Null while the note has never chosen a progress status. */
  progressStatus: ProgressStatus | null;
  aliases: string[];
  /** Category links exactly as stored, `[[…/Full/Path/_self|Full/Path]]`. */
  categories: string[];
  povPath: string | null;
  /** Time notes the scene happens in, as stored links or plain words. */
  times: string[];
  /** Places the scene happens in, as stored links or plain words. */
  locations: string[];
  characters: string[];
  /**
   * The name each link of the point of view and the cast shows, by the path
   * the scene is read as naming. Once a character's note is gone, it is all
   * that still says what they were called, since a file's name cannot always
   * spell a name. Absent while no link shows one.
   */
  castNames?: Readonly<Record<string, string>>;
  conflict: string;
  /** Null while the note wears no colour, or names one this build does not know. */
  color: MacaronColor | null;
  /** Manuscript links exactly as stored, subpaths and aliases kept. */
  linkedManuscript: string[];
  /** Picture links exactly as stored, `[[…/25_Gallery/portrait.png]]`; empty while the note has none. */
  gallery: string[];
  /** The list entry shown first, or null while none is chosen. */
  galleryMain: string | null;
  worldStatus: RecordLine[];
  relationships: RecordLine[];
  worldStatusUnrecognized: string[];
  relationshipsUnrecognized: string[];
  events: string;
  planning: string;
  /** The custom-fields block as stored; empty while the note carries none. */
  customFields: string;
  sectionHealth: ManagedSectionsInspection;
  /** True while the note lacks the fields block or still holds the legacy conflict section. */
  unmigrated: boolean;
  /** Stable fingerprint of the complete managed Markdown note. */
  revision: string;
  readOnly: boolean;
}

/**
 * A worldbuilding entity's structured record. Frontmatter carries what a
 * single value or a single link can hold; the record sections carry the
 * compounds, read back through the codec from the plugin's own lines.
 */
export interface WorldbuildingRecord {
  id: string;
  entityId: string;
  projectId: string;
  path: string;
  kind: WorldbuildingKindId;
  name: string;
  rank: number;
  /** False when `rank` is the fallback because the note stores no usable rank. */
  hasStoredRank: boolean;
  /** Null while the note has never chosen a progress status. */
  progressStatus: ProgressStatus | null;
  aliases: string[];
  /** Category links exactly as stored, `[[…/Full/Path/_self|Full/Path]]`. */
  categories: string[];
  description: string;
  timeKind: TimeKind | null;
  /** Raw stored term, a wikilink or plain text; empty when absent. */
  timeStart: string;
  timeEnd: string;
  /** Null while the note wears no colour, or names one this build does not know. */
  color: MacaronColor | null;
  /** Picture links exactly as stored, `[[…/25_Gallery/portrait.png]]`; empty while the note has none. */
  gallery: string[];
  /** The list entry shown first, or null while none is chosen. */
  galleryMain: string | null;
  worldStatus: RecordLine[];
  relationships: RecordLine[];
  /**
   * Lines in each record section the grammar does not cover, kept verbatim
   * per section so a rewrite re-emits them where they were found.
   */
  worldStatusUnrecognized: string[];
  relationshipsUnrecognized: string[];
  notes: string;
  /** The custom-fields block as stored; empty while the note carries none. */
  customFields: string;
  sectionHealth: ManagedSectionsInspection;
  /** True while the note carries an older release's schema stamp. */
  unmigrated: boolean;
  /** Stable fingerprint of the complete managed Markdown note. */
  revision: string;
  readOnly: boolean;
}

export interface EntityInput {
  kind: WorldbuildingKindId;
  name: string;
  aliases?: string[];
  /** Category paths chosen in the picker, `Time/Era`; links are built here. */
  categoryPaths?: string[];
  progressStatus?: ProgressStatus | null;
  description?: string;
  timeKind?: TimeKind | null;
  timeStart?: string;
  timeEnd?: string;
  worldStatus?: RecordLine[];
  relationships?: RecordLine[];
  /** Record lines the plugin could not read, kept word for word under the parsed ones. */
  worldStatusUnrecognized?: string[];
  relationshipsUnrecognized?: string[];
  notes?: string;
  customFields?: string;
  /** The card's tint; absent or null for none. */
  color?: MacaronColor | null;
  /** Picture links as raw wikilinks, kept exactly as given. */
  gallery?: string[];
  /** The main picture, one of `gallery`'s entries; null for none. Absent leaves it as it is. */
  galleryMain?: string | null;
}

/**
 * How a batch makes a note: under an id and a rank chosen up front, so a
 * link to a note not yet made can be written right the first time, and
 * credited to the plugin rather than the author where `userInput` is false.
 * Everything absent is what a form's save does.
 */
export interface BatchWriteOptions {
  id?: string;
  rank?: number;
  /** Whether the words written count as the author's; true unless said otherwise. */
  userInput?: boolean;
}

/** How a batch rewrites a note: credited to the plugin where `userInput` is false. */
export interface BatchUpdateOptions {
  userInput?: boolean;
}

export interface EntityPatch {
  /** Revision shown to the editor before the user began changing fields. */
  expectedRevision: string;
  /** The card's tint, null to take it off. Absent leaves the note as it is. */
  color?: MacaronColor | null;
  name?: string;
  aliases?: string[];
  categoryPaths?: string[];
  progressStatus?: ProgressStatus | null;
  description?: string;
  timeKind?: TimeKind | null;
  timeStart?: string;
  timeEnd?: string;
  worldStatus?: RecordLine[];
  relationships?: RecordLine[];
  notes?: string;
  customFields?: string;
  /** Picture links as raw wikilinks, kept exactly as given. */
  gallery?: string[];
  /** The main picture, one of `gallery`'s entries; null for none. Absent leaves it as it is. */
  galleryMain?: string | null;
}

export interface ArtifactSnapshot {
  path: string;
  content: string;
  revision: string;
  frontmatter: ManagedFrontmatter;
  readOnly: boolean;
}

export interface ProjectFrontmatterPatch {
  title?: string;
  locale?: ProjectLanguage;
  steps?: Partial<Record<StepId, StepStatus>>;
  draftPath?: string | null;
  reviewedFingerprints?: StepFingerprintMap;
}
