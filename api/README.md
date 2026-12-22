# Local API

A RESTful API for the Snowflake Method plugin, answered by the plugin itself on the computer it runs on. It is made for programs that work beside the author, such as an MCP server or a command line tool an AI agent drives. Those packages live outside this repository and call what is described here.

The contract is [`openapi.yaml`](openapi.yaml), an OpenAPI 3.1 document. It is the one source of truth. The routes, the checking of every call, the access classes and the document the API serves about itself are all read from it.

## Switching it on

The API is off until the author switches it on. It is a desktop feature. On a phone or a tablet there is no listener, no settings section and no command.

Open **Settings → Snowflake Method → Local API**.

| Setting | What it does |
| --- | --- |
| Status | Says the access level, then whether the listener is up, and why not where it is not. |
| Enable local API | Answers calls on `127.0.0.1` at the port below. Off by default. |
| Port | `27125` unless changed. Two vaults open at once need two ports. |
| Access | **Read only** (the default), **Read and write**, or **Read, write and delete**. |
| Access token | Made on this device and kept in Obsidian's keychain. Copy it for the caller. Making a new one ends the old one. Taking it out of the keychain ends it too, and stops the listener. |
| Command line bridge | Answers the same operations through Obsidian's own command line. Off by default. No token is asked there. |

The listener binds to `127.0.0.1` only. A call from a web page is refused, since a page always says where it comes from and the API takes no call that does.

## Calling it

### Over HTTP

Every call carries the token as a bearer token. The base address is `http://127.0.0.1:27125/v1`.

```bash
curl -H "Authorization: Bearer $SNOWFLAKE_TOKEN" http://127.0.0.1:27125/v1/projects
```

A body is JSON. A `PATCH` body is a JSON merge patch (RFC 7396).

```bash
curl -X POST -H "Authorization: Bearer $SNOWFLAKE_TOKEN" -H "Content-Type: application/json" -d '{"title":"Count the bells"}' http://127.0.0.1:27125/v1/projects/$PROJECT_ID/tasks
```

`GET /v1` and `GET /v1/ready` answer without a token, with nothing of the author's in them. With the token, `GET /v1` also says the access level and whether renames are possible, and `GET /v1/openapi.json` gives the contract as this build answers it, with the port in use.

### Through Obsidian's command line

One command reaches every operation by its name. Two switches have to be on for it: the **Command line bridge** in the plugin's settings, and **Command line interface** under **General** in Obsidian's own. While the second is off, Obsidian turns the command away itself, and the plugin's settings say so under the bridge.

```bash
obsidian snowflake-method:api op=listProjects
```

| Flag | What it carries |
| --- | --- |
| `op` | The operation's name, its `operationId` in the contract. |
| `params` | One JSON object of the address and query parameters, by their names in the contract. |
| `body` | The call's body as JSON. |
| `ifMatch` | The version a change is made against. |
| `pretty` | Indents the answer. |

A value that begins with `%` is read back out of percent-encoding first, which spares a caller its shell's quoting. The answer is always one JSON object: `{ok, status, operationId, etag, location, data}` when the call landed, and `{ok: false, status, operationId, error}` when it did not, where `error` is the same problem document HTTP gives. `params` and `body` together may be 128 KB at most. Send longer text over HTTP.

## How it behaves

**One call at a time.** Calls are answered in the order they come, reads among them. A read never sees half of a change. Where too many wait, a new one answers `503 busy` at once.

**Ids and addresses.** A project, a character, a scene, a worldbuilding note, a task, a thread, a revision and a sticky note each have a stable `id`. A manuscript note has none. It is addressed by its path inside the project, percent-encoded into one segment, such as `50_Manuscript%2FChapter%201.md`. Every note that is returned carries its `path` in the vault, for use with Obsidian's own command line.

**Versions.** A thing that is a note carries an `etag`. Send it back in `If-Match` to change or delete that thing. Where the note has changed since, the answer is `412` with the `etag` that stands, and nothing is written. `If-Match: *` takes whichever version stands.

**Lists.** `offset` and `limit` page a list. The default is 100 and the most is 500.

**Errors.** Every error is a problem document (RFC 9457) with a stable `code`. Branch on the code. The contract lists every code under `x-snowflake-problems`, and a problem's `title` and `status` are always the ones listed there. What a code adds of its own stands beside them under another name, such as `currentEtag` on a `concurrent-change` or `fieldTitle` on a `duplicate-field-title`. An `invalid-reference` says in `pointer` where the refused reference stands, as `/pov/character` or `/characters/0` in the body.

**Access.** Each operation needs one of the three levels, said in `x-snowflake-access`. A call above the author's level answers `403 access-denied` with what it needs. The level is asked again when a call's turn comes, so one that was waiting while the author lowered it is held to the new level.

## What to know before writing

**The author may be typing.** A manuscript note or a sticky note may be open in the plugin with words not yet saved. Those words are saved first. A change is then made only against that latest text, which is what `If-Match` is for. Once the change is sure to be made, the plugin's editor on that note closes. A call that is refused leaves the author writing where they were. So does one that meets words the plugin cannot save, on a full disk for one: it answers `409 editor-unsaved` and changes nothing.

**Word counts.** Text written through the API is not counted as the author's own typing, and the modification history files it as the plugin's. A note deleted through the API counts as words the project lost, as any deleted note does.

**Names.** A project, a character, a scene and a worldbuilding note keep the name they are sent, and are filed under what a file can be called: what a path cannot hold becomes a dash, and the dots at either end are left off. A manuscript note's name is its file's name, so it is kept in that form. A name of dots alone leaves nothing to file it under, and answers `422 invalid-name` before anything is written. A kind and a field template are sent a name a file can carry as it stands.

**A new note's fields.** A character, a scene or a worldbuilding note made without `customFields` begins with the fields of its kind's default field template, as the plugin's own form does. Send `customFields`, an empty list among them, and the note has exactly those.

**A new note's progress.** A character, a scene or a worldbuilding note made without `progressStatus` begins as `not-started`, as the plugin's own form begins one. Send `progressStatus`, null among its values, and the note has exactly that.

**Notes that are gone.** A note may still name one that was deleted: a scene seen through that character's eyes, a period that ends at that time, a line about that person. A read tells such a note by the name its link shows, with a null `id`. Sent back as it was read, the reference is taken where the note being changed still holds it in the same place, and its link is left as it is. A null `id` anywhere else answers `422 invalid-reference`.

**Renaming.** Obsidian rewrites the links to a note that takes another name. Where the author has Obsidian ask first, it opens a dialog and waits, and a caller cannot answer a dialog. While **Automatically update internal links** is off in Obsidian's **Files and links** settings, every change that would rename a note or a folder answers `409 link-updates-ask` before anything is written. `GET /v1` says which way it is set, in `canRename`.

**After a rename.** Obsidian may shorten a link it rewrites. The health check then reports `incomplete-link` as repairable, and `repairProject` writes the link back in full.

**Repairing.** `repairProject` puts back what a project is missing and changes nothing a note says. A scene keeps its times and places as it names them, notes and plain words alike. A note that was in order is told in `unchanged`.

**Older notes.** `getProjectHealth` counts the notes an older version wrote in `outdatedNotes`, the characters, scenes and worldbuilding notes that read `needsMigration` among them. `migrateProjectNotes` brings them up to date and says how many in `migrated`. A note whose section markers are damaged is passed over, counted in `skipped`, and still reads `needsMigration`. A scene that reads `needsMigration` may say its time and place in plain words, and each wording is given a note, listed in `created`. A scene that is up to date keeps its words.

**Proposing, not changing.** `createRevision` proposes a change to a passage without making it. The author sees it as a card beside the text and decides. It is the gentle way to suggest prose. `acceptRevision` makes the change a revision proposes, as the card's own button does.

**Finding and replacing.** `searchProject` looks for words as they are typed, never as an expression. In a manuscript note it looks in the whole text. In any other note it looks in each thing the note says, and names the field. `replaceInProject` changes the manuscript's notes only. Send `dryRun` first: the answer says how many places would change, and how many revisions and thread appearances would lose their passage.

**Formatting.** `formatManuscript` puts what stands between paragraphs in order, in the notes named or in the whole manuscript, as the Format button of the page's Typography panel does. It doubles every single line break between two lines of prose, which a Markdown reader would run together into one paragraph. It brings blank lines in a row down to one. It takes out the spaces a paragraph ends in, and the ones a blank line holds. Nothing inside a paragraph is changed, so the spaces a line opens with stay, and so does a row of spaces between two words. A heading, a list, a quote, a table, code and a break written on purpose keep theirs. Send `dryRun` first: the answer counts each kind of change, and how many revisions and thread appearances would lose their place.

**Moving a note.** `moveManuscriptNote` changes the reading order and nothing else. A numbered note keeps its name, so `renameManuscriptNote` is what puts the count right afterwards. The file explorer lists a project's manuscript notes in the order `listManuscriptNotes` tells, while the author has that switched on, so a note moved here moves there at once.

**First headings.** A manuscript may keep each note's name as the note's first heading. `renameManuscriptNote` and `splitManuscriptNote` take `heading`, which gives the renamed or the new note its name as that heading. `mergeManuscriptNoteWithNext` takes `removeHeading`, which leaves out the heading the later note opens with. Left out, each does what the plugin's own form opens on: a heading that says the note's name follows the name, and one the author wrote otherwise is left alone.

**Boards.** A timeline, a beat sheet and a freeform view name a note by its id, and a change is refused where an id names nothing the project has. A timeline, a view of the timelines, a beat sheet and a freeform view each go by a name no other of its kind has. What an operation makes is told by its id in the answer. Taking a scene off a board, or a time off a timeline, needs the delete level, though the note itself stands.

**Freeform steps.** `applyFreeformSteps` takes a list of steps and makes all of them or none. A step may give a new card, frame or line a name in `id`, so that a later step of the same call can speak of it. The name holds for that call alone. The answer says which id each was kept under. An id that names nothing on the view is refused where the step names it. A `delete` step needs the delete level, as taking a scene off any other board does.

**What a step can do.** Every change the view's own right-click menus make to what stands on it has a step. `add`, `add-frames` and `connect` put cards, frames and lines on the view. `place` moves and sizes them, and puts a card into a frame or takes it out. `display` shows a card another way. `restack` raises or lowers what lies over other things. `text` and `link` change what a text card or a link card says. `edit-frame` and `edit-edges` change a frame's title and tint, and a line's label, arrow and stroke. `reconnect` gives a line another end, or another side to leave or arrive by. A frame drawn round cards is two steps of one call: `add-frames` with a name in `id`, then `place` with that name as each card's `frameId`.

**Where a view opens.** `updateFreeformView` takes a `viewport` beside the name. It is where the view opens for a tab that has not been looking at it. A tab that has the view open keeps its own place, and writes that back as it leaves. A view read and sent back whole sets the place it was read with, so a caller that only renames one sends the name alone.

**The relationship graph.** Its lines are the notes' own relationships, so a line is changed where a note is changed. `getRelationshipGraphView` tells how the graph is set to be drawn, and `updateRelationshipGraphView` changes it: the kinds and labels that are hidden, the colour groups, how the picture is drawn, the forces, how far a local graph reaches, and how its timeline reads the lines. That is what the graph's own panel of controls sets. It is kept in the project, and a graph the author has open follows at once.

**Importing.** `inspectImport` says what another project of the vault has to bring, part by part, and `runImport` copies the parts named. Whatever a part cannot stand without comes with it. A link to a part that was not brought is dropped from the copy, and the answer says which. The other project is never changed.

**Exporting.** `exportManuscript` writes the manuscript, or one note of it, into the folder the author keeps exports in, or a folder below it, and nowhere else. It writes nothing into the folder of a project, this one or another. `format` names the kind of file: plain text, Markdown, a Word document, a PDF or pictures. The last three wear the page's dress, so `page.appearance` in the settings is where their font and spacing are set, and `paper` sets the paper of a Word document or a PDF. The foot of a PDF's pages says which page each is and of how many, as in `3/12`, at the right, unless the call says `pageNumbers: false`. Pictures are written a note at a time. A note is one picture as tall as its text, however long it is, unless the call or the author names an `imageHeight`. Every picture is then exactly that many pixels tall: a short note's is left empty under its text, and a note too long for one is cut into several, whose feet are numbered as a PDF's pages are. `imageHeight: null` asks for no height. A PDF and a picture carry two marks where the call or the author names them: `watermark`, a line of words laid across every page and picture, and `author`, a line at the foot of each, at the left. `watermarkStyle` sets the watermark's size, color, opacity, angle and density, and whatever it leaves out is as the author has it. Where the manuscript is written a note a file, each name begins with its note's place in four digits, as in `0001 Chapter 1.txt`, unless the call says `numbered: false`. A PDF is printed by the desktop's own shell, and the call answers `409 format-unavailable` where that cannot be reached. `exportCanvas` writes a canvas beside the board's own file. Neither writes over a file that already stands unless the call says `overwrite`. A note exported as pictures again may leave pictures of the earlier export that the new one does not write. They refuse the call the same way, and with `overwrite` they are moved to the trash once the new files are written.

**Pictures.** `addGalleryPictures` takes pictures that already stand in the vault, each by its path, and copies them into the gallery folder of the note's kind. The API carries no picture's bytes. `removeGalleryPicture` sends a picture's file to the trash only where it stands in a gallery folder and no other note shows it.

**Settings.** `getSettings` tells the author's settings that change what the API answers, what a session and an export fall back on, and how the manuscript's page looks. `updateSettings` changes five of them: how writing is counted, the daily goals, which notes a session counts, the words the author watches for, and the page. They hold for every project of the vault. The rest are the author's to set, the API's own switches among them.

**The page.** `page` in the settings is what the bar over the manuscript sets, in the stream and over a note that wears the same dress: typewriter scrolling, focus mode, the dress (font, sizes, width, spacing, indent, alignment, tint and guide lines) and the marks the page wears (mentions, watched words, dialogue and the author's own highlight rules). A page that is open follows a change at once. The bar's other buttons change the text itself, which a caller does by writing the note's body as Markdown.

**What is the screen's own.** Some of what a toolbar sets belongs to one open tab on one device, and has no address here: how the corkboard's cards are shown, gathered and filtered, the look of a timeline's or a beat sheet's pool and lanes, a freeform tab's minimap, its two snaps and its lock, undo and redo, what the author is searching for, and the note a local graph is drawn about. Many of the plugin's switches are also commands, and Obsidian's own command line runs a command by its id, as in `obsidian command id=snowflake-method:toggle-manuscript-contents`. `obsidian commands filter=snowflake-method` lists them.

**The timer.** `startWritingSession` starts the author's timer on a project and is refused while a session runs anywhere, since the author's own Start button would end it. `updateWritingSession` pauses the session, lets it run again, or changes its mode, as the timer's own menu does. A pomodoro's break ends on its own clock, so asking to resume during one answers `409 session-on-break`. `stopWritingSession` ends the session of the project it is asked of, and no other. A session counts what the author types, never what a caller writes.

**Mentions set aside.** A rule the author made about a mention has no id of its own, so `listMentionIgnores` tells each by an id worked out from what it says. `addMentionIgnore` takes the words letter for letter as `listNoteMentions` tells them.

**Deleting.** A deleted note goes where the author's Obsidian sends deleted files. A deleted task, thread or revision cannot be brought back. A character, a scene or a worldbuilding note that other notes name is refused with what names it, unless the call says `force=true`. A note that loses an entry that way is left whole, and its `etag` holds until it is next changed. A project is never deleted here. `archiveProject` puts it away and `restoreProject` brings it back.

**Reads that write.** A read changes nothing the author wrote. The plugin may still put three things right as it reads, as it does whenever it opens a project. A moved project has its link to the first manuscript note pointed at where that note stands. A record file that can no longer be read is set aside under a new name. Statistics and mentions are kept in a cache file of this device's own. `inspectImport` may put the plugin's record of earlier imports right where the two projects show it to be out of date.

## Operations

All 164 operations of the contract are answered: 61 read, 76 write and 27 delete.

A name marked ² needs the write level. A name marked ³ needs the delete level.

| Group | Operations |
| --- | --- |
| Service | `getApiRoot`, `getReadiness`, `getOpenApiDocument`, `getSettings`, `updateSettings` ² |
| Projects | `listProjects`, `createProject` ², `getProject`, `updateProject` ², `getProjectHealth`, `archiveProject` ², `restoreProject` ², `repairProject` ², `repairProjectIssue` ², `migrateProjectNotes` ², `searchProject`, `inspectImport`, `runImport` ² |
| Steps | `listSteps`, `getStep`, `setStepStatus` ², `getStepText`, `updateStepText` ² |
| Kinds | `listKinds`, `createKind` ², `getKind`, `updateKind` ², `deleteKind` ³ |
| Members | `listMembers`, `getMemberUsage`, `addGalleryPictures` ², `removeGalleryPicture` ³ |
| Characters | `listCharacters`, `createCharacter` ², `getCharacter`, `updateCharacter` ², `deleteCharacter` ³, `moveCharacter` ² |
| Scenes | `listScenes`, `createScene` ², `getScene`, `updateScene` ², `deleteScene` ³, `moveScene` ² |
| Entities | `listEntities`, `createEntity` ², `getEntity`, `updateEntity` ², `deleteEntity` ³, `moveEntity` ² |
| Vocabularies | `getVocabulary`, `getVocabularyTree`, `getDefinitionNode`, `createDefinitionNode` ², `updateDefinitionNode` ², `deleteDefinitionNode` ³ |
| Field templates | `listFieldTemplates`, `createFieldTemplate` ², `getFieldTemplate`, `updateFieldTemplate` ², `deleteFieldTemplate` ³ |
| Manuscript | `getManuscript`, `listManuscriptNotes`, `getManuscriptNote`, `planManuscriptNumbering`, `createManuscriptNote` ², `writeManuscriptNoteBody` ², `appendManuscriptNoteBody` ², `renameManuscriptNote` ², `moveManuscriptNote` ², `splitManuscriptNote` ², `mergeManuscriptNoteWithNext` ², `deleteManuscriptNote` ³, `replaceInProject` ², `formatManuscript` ², `exportManuscript` ² |
| Tasks | `listTasks`, `getTask`, `listDerivedTasks`, `createTask` ², `updateTask` ², `moveTask` ², `deleteTask` ³, `purgeArchivedTasks` ³ |
| Foreshadowing | `listForeshadowing`, `getForeshadowing`, `createForeshadowing` ², `updateForeshadowing` ², `addForeshadowingOccurrence` ², `updateForeshadowingOccurrence` ², `deleteForeshadowingOccurrence` ³, `deleteForeshadowing` ³ |
| Revisions | `listRevisions`, `getRevision`, `createRevision` ², `updateRevision` ², `acceptRevision` ², `discardRevision` ³ |
| Sticky notes | `listStickyNotes`, `getStickyNote`, `createStickyNote` ², `updateStickyNote` ², `deleteStickyNote` ³ |
| Statistics | `getWritingCounts`, `getProseStatistics`, `getWordFrequency`, `getSensitiveWords`, `getDialogue`, `listNoteDialogue` |
| Mentions | `getMentions`, `listNoteMentions`, `listMentionIgnores`, `addMentionIgnore` ², `removeMentionIgnore` ³ |
| Writing sessions | `listWritingDays`, `getWritingSpread`, `getWritingSession`, `startWritingSession` ², `updateWritingSession` ², `stopWritingSession` ² |
| History | `getHistory` |
| Timeline | `getTimeline`, `createTimeline` ², `updateTimeline` ², `deleteTimeline` ³, `addTimelineTime` ², `removeTimelineTime` ³, `addTimelineRow` ², `updateTimelineRow` ², `deleteTimelineRow` ³, `placeTimelineScene` ², `removeTimelineScene` ³, `createTimelineView` ², `updateTimelineView` ², `deleteTimelineView` ³ |
| Beat sheets | `listBeatSheets`, `getBeatSheet`, `createBeatSheet` ², `updateBeatSheet` ², `deleteBeatSheet` ³, `addBeatSheetAct` ², `updateBeatSheetAct` ², `deleteBeatSheetAct` ³, `addBeat` ², `updateBeat` ², `deleteBeat` ³, `addBeatRow` ², `updateBeatRow` ², `deleteBeatRow` ³, `placeBeatSheetScene` ², `removeBeatSheetScene` ³, `listBeatSheetTemplates`, `saveBeatSheetTemplate` ², `deleteBeatSheetTemplate` ³ |
| Freeform | `listFreeformViews`, `getFreeformView`, `createFreeformView` ², `updateFreeformView` ², `deleteFreeformView` ³, `applyFreeformSteps` ², `exportCanvas` ² |
| Relationship graph | `getRelationshipGraph`, `getRelationshipGraphView`, `updateRelationshipGraphView` ² |

Each operation says the round that built it in `x-snowflake-availability`. The contract may describe an operation before a build answers it, marked `planned` there. Such an operation answers `501 planned-operation` and is left out of the document the API serves. None is planned now.

Each operation also carries a tier in `x-snowflake-tier`: `core`, `extended` or `advanced`. A client that offers a short list of tools can start with the core ones.

## The folder

| Part | What it holds |
| --- | --- |
| `openapi.yaml` | The contract. The build turns it into JSON text, so no YAML is parsed in Obsidian. The text is read the first time the contract is wanted, which on a phone or a tablet is never. |
| `spec/` | Reading the contract: its operations, and the document the API serves. |
| `schema/` | Checking a call against the contract's shapes. |
| `dispatch.ts`, `queue.ts` | The path every call takes: found, allowed, checked, queued, answered. |
| `operations/` | The handlers, one file a group. |
| `dto/` | What the plugin's records look like to a caller. |
| `http/`, `cli/` | The two doors. Both hand a call to the same dispatcher. |
| `host.ts` | Everything the API asks of the plugin, by name. |

The code here imports no Node module and nothing of the plugin's screens. It reaches the plugin through `host.ts` alone, and reaches Node's `http` through the plugin's own desktop guard.

### Adding an operation

1. Describe it in `openapi.yaml`: its address, its shapes, `x-snowflake-access`, `x-snowflake-availability` and `x-snowflake-tier`.
2. Write its handler in `operations/` under the same name as its `operationId`.
3. If it changes something, give it a line in `tests/api/writes.test.ts`. That one line holds it to the access levels, the read-only and archived projects, and the rule that nothing is told as the author's typing.
4. Test what it does in `tests/api/`.

A test holds the handlers and the answered operations to the same list. An operation with no handler, or a handler with no operation, fails it.
