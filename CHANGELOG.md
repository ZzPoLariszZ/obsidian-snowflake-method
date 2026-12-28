<a id="english"></a>

# Changelog

**English** · **[简体中文](#简体中文)**

All notable changes to this project are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0]

### Added

- **Title alignment.** **Typography** has a new **Title alignment** row above **Text alignment**, with **Left**, **Center** and **Right**. It aligns the headings in the manuscript stream and in notes under the typography scope. At **Left** the headings stay where your theme puts them. **Text alignment** now offers **Center** and **Right** beside **Left** and **Justified**. A centered or right-aligned paragraph takes no first-line indent. Text boxes in the dashboard and its dialogs follow the text alignment. Exports to Word, PDF and images follow both.
- **Focus mode strength.** Three sliders under **Focus mode** set how far it fades things. **Faded paragraph opacity** is for the paragraphs around the one you're writing. **Faded area opacity** and **Faded area brightness** are for everything around the text. With the brightness under 100%, that area darkens and the text stays on a bright sheet with rounded corners. Word milestones then stand just outside the sheet. Each slider moves one percent at a time.
- **A place for imported notes.** **Import into manuscript stream** used to copy notes to the end of the manuscript. Its dialog now has a **Place** row: **At the start**, **At the end**, or after any note of the stream, which you can find by typing. It starts on **At the end**. **What comes** counts the notes by what they are, and what's left behind. A folder's project records, such as character and scene notes, come only once you turn on the switch that offers them. **Update chapter numbers** is offered while a **Numbering style** is set and your chapter numbers run without a gap. It gives the new notes the next numbers and moves the later chapters up.
- **Move in manuscript stream.** The import used to skip a note that was already in the stream. Now you can pick such notes in the file explorer, and the entry reads **Move in manuscript stream**. Each one goes to the place you choose as the same note, so its revisions, foreshadowing and links come along. A note you put in the manuscript folder by hand, which the stream doesn't list yet, joins the stream as itself and isn't copied. A folder you pick still leaves the stream's own notes where they are. Notes from anywhere else are copied as before, and their originals stay.

### Changed

- **Content width** now goes down to 120 pixels and moves one pixel at a time. Its slider used to stop at 480 and move in steps of 40 or 80. Over a narrow column, the manuscript stream's find bar puts its options and arrows on a second row, as it does in a narrow pane. Over a very narrow one, the buttons above each chapter move to a line of their own.
- **Watermark opacity** now moves one percent at a time. It used to move in fives.
- A floating sticky note's **Transparency** is now called **Opacity**, the word the other sliders use. Its slider now moves one percent at a time. It used to move in tens.
- In focus mode, the header, the toolbar and the margins of the page you're writing in now fade with the rest of Obsidian, so only the text stays bright. Point at the header or the toolbar to bring it back. Point at the contents wheel, or at a revision or foreshadowing card, and that whole margin comes back. On a touch screen, tap the wheel or a card.
- Focus mode's **solo** level now hides the toolbar too. Only the focus mode button stays, faded. Point at the toolbar to bring it back.
- Through the Local API, `getSettings` now tells the title alignment as `titleAlign`, and `updateSettings` sets it to `start`, `center` or `end`. `textAlign` takes `center` and `end` as well, and `contentWidth` goes down to 120.
- **Import into manuscript stream** now shows on every folder and on every Markdown or plain-text note in the file explorer. It was left out wherever the selection had nothing to bring, so it looked missing inside the project you were writing. The dialog now says what a selection holds, even when that's nothing.
- A new manuscript note is now made in the folder of the note it's placed beside. That goes for **Insert a note after this one**, **Insert a note before this one**, a split, and an import placed after a note. Before, the file always went straight into the manuscript folder, even when its neighbor sat in a subfolder. In a folder you arranged in arrange mode, it takes the row beside its neighbor. Through the Local API, `createManuscriptNote` after a note and `splitManuscriptNote` do the same.
- The writing count in the status bar now counts a sticky note while you're writing in it, and the words you select there. That goes for a floating sticky note, the sticky notes sidebar and the dashboard. Before, the status bar went on counting the note or the manuscript stream behind it, and a selection in a sticky note wasn't counted.
- While the dashboard, the manuscript stream or the visualization workspace is the active tab, Obsidian no longer shows the note you had open before. Its word count, backlinks and properties leave the status bar. The sidebar panes that follow the open note, such as **Backlinks**, **Outline** and **File properties**, are empty. All of them return when you go back to a note. Obsidian's commands for the current file, such as **Delete current file**, aren't offered on those tabs. Before, they acted on the earlier note.

### Fixed

- The dashboard now opens on older devices. It failed there with `crypto.randomUUID is not a function`, which an older system doesn't provide.
- After you change the font size or the content width, the manuscript stream now checks the room in its margins at once. Before, the cards and the contents wheel kept their old layout until you resized the pane.
- On Obsidian 1.16, the **Replace** box in the manuscript stream's find bar started further right than the find box above it. The two boxes now start at the same place.
- On a phone with Obsidian 1.16, the manuscript stream's find bar showed no **Replace** or **Replace all** button. Obsidian 1.16 writes its own two buttons out in words on a phone and hides their icons, and the stream's buttons have icons only. They now keep their icons.
- On Obsidian 1.16, a folder in a note's breadcrumb, the path above the note, offers the plugin's entries again when you right-click it. They are **Import into manuscript stream** and arrange mode's move entries. That version gave the breadcrumb's menu a name of its own, and the plugin answered only the file explorer's.
- In the modification history, a note that takes back a name it had before is now read as one note. Its earlier changes used to be listed under the name in between, apart from the rest. That happened to a note you renamed and then renamed back, and to a chapter that got an old number back.
- Renumbering now updates the heading of a chapter whose file you named with a full-width space, two spaces in a row or a square bracket. Before, that heading kept its old number even though it said the note's name.
- When renaming chapters for new numbers stops partway, for example at a file that can't be renamed, the chapters already renamed now get their old names back. Before, the manuscript was left half renumbered.
- Clicking the words of a chapter in the manuscript stream, or of a sticky note, could bring back words you had selected there earlier. That happened when the click landed just where the earlier selection ended, and the next key you typed replaced those words. The click now only puts the cursor there.
- In the manuscript stream, a chapter you switch to reading and back with the button above it comes back with the words you had selected. The status bar showed the chapter's whole count over them. It now counts the selected words.

## [1.0.1]

### Added

- **Shortcuts in a phone's file explorer.** With **Native interface** on, Obsidian 1.16 shows no ribbon on a phone. The plugin's buttons in the file explorer now start with a snowflake there. Tap it for **Open dashboard**, **Open manuscript stream** or **New sticky note**. **Add these to the bottom bar** adds the three to the bar at the bottom of the screen, after the buttons already there. Those that don't fit are listed under the bar's last button. The entry goes away once the bar holds all three. On a folding iPhone, Obsidian doesn't let you change that bar, so the entry isn't offered. The snowflake is hidden while **Enhancement scope** is **Off**.

### Changed

- Every command now has an icon. Nearly all had none, so on a phone they showed as question marks on the bottom bar and on the toolbar above the keyboard.
- With words selected in the manuscript stream, **Copy** now comes first in the right-click menu. It used to come at the end.

### Fixed

- On Obsidian 1.16, the file explorer enhancement works in full again. Obsidian changed its file explorer in that version, and the plugin could no longer find the rows. The immersive mode and word count buttons were missing, no word counts showed, and numbering prefixes weren't hidden.
- On Obsidian 1.16, the manuscript stream's right-click menu starts with the plugin's entries again. That version adds Obsidian's own entries to the menu, from **Open in new tab** to **Delete file**. They came first and pushed the plugin's to the end. Now they come after.
- On a phone with Obsidian 1.16, the file explorer's list now runs down to the plugin's buttons at its foot and fades out there. Before, it stopped short of them with a hard edge.
- With Obsidian 1.16's **Native interface** on, the plugin's buttons in a phone's file explorer now stand above Obsidian's toolbar at the foot of the sidebar. Before, they were drawn behind it, where a tap couldn't reach them.
- On Obsidian 1.16, an off switch and a footnote mark now take a shade of your background color while **Background scope** is **Typography scope** or **Snowflake interface**. Before, they kept the theme's own gray.
- On a phone or a tablet, the toolbar of a project note now starts with the writing count and the writing session, as the manuscript stream's does. Before, they stood at its far end, off the screen on a phone until you swiped along the bar. **Selection actions** now stands beside them.
- On a folding iPhone with Obsidian 1.16, **New sticky note** made the note and showed nothing while the phone was unfolded. The plugin took the wide screen for a tablet's and floated the note, and a phone hides floating notes. The note now opens in the sticky notes sidebar, as on any phone.
- Pressing Escape in the dashboard, the manuscript stream or the visualization workspace no longer jumps to the last note you edited. It did right after the view opened, and when the key closed the stream's **Typography** panel. In full screen, that Escape now leaves full screen instead.

## [1.0.0]

### Added

- **Reading order in the file explorer.** A project's manuscript notes now list in the file explorer in the order the manuscript stream reads them. Obsidian sorts by name, which puts `第十章` before `第二章`. A folder of chapters stands where its first chapter does. A note with no place in the manuscript yet, or a file that isn't a note, comes after them in Obsidian's order. An order you dragged in arrange mode still wins, and a row's menu there now offers **Use reading order again**. **Sort manuscript notes in reading order**, under **File explorer** in the settings, turns it off. It's on by default.
- **One-click formatting.** A manuscript pasted from elsewhere often has one line break between paragraphs, which Markdown doesn't read as a new paragraph, and extra blank lines and spaces. The **Typography** panel in the manuscript stream now has a **One-click formatting** row with a **Format** button. It turns each single line break between two lines of text into a paragraph break, including those typed with Shift+Enter. It cuts blank lines in a row down to one, and removes the spaces left at the end of a paragraph and on blank lines. Nothing inside a paragraph changes, so the spaces at the start of a line and between words stay. Headings, lists, quotes, tables and code are left alone. The info button after the row's name says what it does. A dialog first counts each kind of change, and you choose **This note** or **Whole manuscript**. It also counts the revisions and foreshadowing marks the changes would break. The notes are saved straight away, and Undo takes the change back only in the note you're writing in.
- **First heading on split and merge.** Splitting a note now has a switch, **Add the name as the first heading**, so the new note opens with its name as other chapters do. Where the text you're moving already opens with a heading, the switch replaces that heading with the name instead. It starts on when the note you're splitting still has its own name as its heading and the moved text has none. Merging has a switch to remove the first heading of the note that joins, so that heading doesn't end up in the middle of the text. It starts on when the heading still says the note's name, and off where you wrote another.
- **Export to Word, PDF and images.** **Export format** now offers **Word (.docx)**, **PDF (.pdf)** and **Image (.png)** beside plain text and Markdown. Every export button and command follows it, for the whole manuscript, one note or the words you selected. The new formats follow your **Typography** settings: font, size, line height, first-line indent, paragraph spacing and alignment. Headings stay headings, and bold and italics are kept. Word and PDF files use the **Paper size** you choose: A4, Letter, A5 or B5. In a single file, **Between notes** can start each note on a **New page**. An image holds one whole note on a light page, its text as wide as your **Content width**. Only a very long note is cut between paragraphs into numbered images: one taller than 200,000 pixels on the desktop, and sooner on a phone. **Image height**, under **Export** in the settings, gives every image one height instead, from 1,000 to 16,000 pixels. A note shorter than that is padded with blank space. A longer one is split into several images, each filled to its last line like the pages of a book. The box is empty by default, which fits each image to its note. The pages of a PDF are numbered at the bottom right, such as 3/12, and so are the images of a split note. **Page numbers** turns the numbers off. When a note is exported again and takes fewer images than before, the dialog that asks before replacing files also lists the images left over from the earlier export. They're moved to the trash once you agree. PDF is made on the desktop only.
- **Watermark and author attribution.** PDF and image exports can carry two marks, both set under **Export** in the settings. **Watermark** tiles a line of text across each page or image, under the text. Five more rows set its font size, color, opacity, rotation and density. They show only while a watermark is set. **Author attribution** adds a line at the bottom left of each page or image. Each mark is one line of up to 80 characters, and both are empty by default. Word and plain text files carry neither.
- **Export preview.** Exporting as an image or a PDF now opens a dialog first. It shows the images or pages as they'll be saved, beside the choices that change them. For an image they are **Image height** and **Page numbers**. For a PDF they are **Paper size** and **Page numbers**. Both have **Author attribution** and the watermark with its five settings. The preview follows each change, and nothing is saved until you press **Export**. What you export with is kept as your settings, and **Cancel** changes nothing. An export of the whole manuscript previews all of it. Each note or file is drawn as you scroll to it, so a long manuscript opens at once.
- **Numbering prefixes on exported files.** When the manuscript is exported as one file per note, each file name starts with the note's place in the manuscript, so the folder lists in reading order. **Add numbering prefixes**, under **Export** in the settings, turns the number off. Each file is then named after its note, as it is when you export that note on its own. It's on by default.
- **The new manuscript tools in the Local API.** `exportManuscript` now writes Word, PDF and images as well. `format` takes `docx`, `pdf` and `png`, `separator` takes `page`, and a new `paper` names the paper size. A new `numbered` says whether the files of a one-file-per-note export start with their numbers. A new `imageHeight` gives every image one height, padding a short note and splitting a long one, and `null` asks for one image a note. `watermark` and `author` set the two marks of a PDF or an image, and `watermarkStyle` sets the watermark's size, color, opacity, rotation and density. `pageNumbers` says whether a PDF's pages and the images of a split note are numbered. A call that names no format gets the one you export in, and `getSettings` now tells the paper size, the page numbers, the numbering, the image height and the marks too. Where the desktop can't print a PDF, the call is refused with `409 format-unavailable` and nothing is written. A call that would leave images of an earlier export beside the new ones is refused with `409 path-conflict`, as it is where a file already exists. With `overwrite` it moves them to the trash. A new operation, `formatManuscript`, does what the **Format** button does, in the notes a call names or in the whole manuscript. With `dryRun` it only counts the changes of each kind, and the marks they would break. `splitManuscriptNote` takes `heading`, and `mergeManuscriptNoteWithNext` takes `removeHeading`. The contract now has 164 operations.

### Changed

- The export buttons and commands no longer say "as plain text", now that they write the format you chose. The commands are **Export the manuscript** and **Export the current manuscript note**. Hotkeys you set for them still work.
- **Preserve first-line indentation** and **Preserve extra paragraph spacing** now show only while **Export format** is plain text or Markdown. The other formats take both from **Typography**.
- Files exported one per note are now numbered with four digits, as in `0001 Chapter 1.txt`, where they had three. An earlier export's files keep their three-digit names and aren't replaced. Delete them, or export into another folder.
- Through the Local API, a split or a merge that doesn't say what to do with the first heading now does what the plugin's own dialog starts on. A split gives the new note its name as its first heading, where the note being split still opens under its own name and the text that moves has no heading. A merge leaves out the first heading of the note that joins, where it still says that note's name. Send `heading: false` or `removeHeading: false` to keep the text as it stood.

### Fixed

- Repairing a project through the Local API no longer empties the **Time** and **Location** of every scene. The repair still expected one line of words there, as scenes had before they named notes, and cleared a list. It also replaced the name a character's link shows with the file's name. Both are now left as they stand.
- A note that names a deleted note can be saved through the Local API again. A scene whose point-of-view character was deleted reads back with that character's name and no `id`. So does a relationship with someone who's gone. Sending that back was refused. It's now kept just as the note holds it.
- **Update notes in older format** no longer turns the plain words in a scene's **Time** or **Location** into notes when the scene is already up to date. Only a scene from an older format gets notes for them. Through the Local API, `migrateProjectNotes` now lists the notes it makes in `created`. The `outdatedNotes` count there now includes characters, scenes and worldbuilding notes, as the dashboard's does.
- Saving a scene no longer changes the name it shows for a deleted character. Where the name held something a file name can't, such as a colon, the scene showed the file's name afterwards.
- The Local API's error for two fields with the same title now carries its own title. The answer used to put the field's title there. That title is now in `fieldTitle`.
- **Update notes in older format** no longer marks a note it skipped as up to date. A character or a scene with damaged section markers was passed over, yet its format version was raised, so it was never offered again. An older scene could show an empty conflict that way. It now keeps the version it had, and it still counts as outdated until you repair it.
- A scene's overview now keeps the name its link shows for a deleted character. Where the name held something a file name can't, such as a colon, saving the scene put the file's name there. The Local API now reads a scene's point of view and its characters by that name too. It used to give the file's name.
- Deleting a note with `force=true` through the Local API now brings the overview of each scene that named it up to date at once. Before, the scene still listed the deleted character, time or place in its overview for a moment. The plugin then rewrote it, and the `etag` a caller had just read went stale though nothing had changed.
- A character, a scene or a worldbuilding note made through the Local API now starts as **Not started**, as one made in the plugin's forms does. Before, it had no progress status unless the call set one, and a list filtered to `not-started` left it out. Sending `null` still makes a note with none.
- The Local API's error for a point of view that isn't a character now points at `/pov/character`. It used to point at `/pov/character/0`, a place the body doesn't have.
- On a tablet, a slider row on the settings page no longer squeezes its name. In portrait, the name of a row such as **Font size** had almost no width left. Each slider now keeps to the width the other controls have, with its value above the rail. The dropdowns under **Typography** line up with them too.

## [0.34.0]

### Added

- **Local API.** Programs on your computer can now read and write your Snowflake projects. The plugin answers them itself. It's off until you switch it on in the plugin's settings, under **Local API**, and it runs on the desktop only. It answers on this computer and nowhere else, and a program that calls it must send an access token made on your device. You choose how far a caller may go: **Read only**, **Read and write**, or **Read, write and delete**. A caller can read everything in a project. It can change the steps, characters, scenes, worldbuilding, manuscript, tasks, foreshadowing, revisions, sticky notes, timelines, beat sheets and freeform views. It can search a project, find and replace in the manuscript, and bring parts in from another project. It can export the manuscript, save a view as an Obsidian Canvas, and start or stop a writing session. It can also set how the relationship graph is drawn, how the manuscript's page looks, your word count rule and your daily goals. What it writes never counts as your typing, and the modification history files it as the plugin's. If you're writing in a chapter when a change to it arrives, your unsaved words are saved first. The change goes through only if it was made from that latest text and your words were saved. Otherwise it's refused, and your editor stays open. Renaming through the API needs **Automatically update internal links** on in Obsidian's settings. With the **Command line bridge** on, the same calls also work through Obsidian's command line, with no token. That needs Obsidian's own **Command line interface** on as well, and the plugin's settings warn you when it's off. The contract is an OpenAPI document, `api/openapi.yaml`, with a guide beside it.
- **Edit entity from a mention.** A mention's menu now offers **Edit entity** right after **Open entity**. It opens the entity's own form over the page, so you can change a character, a scene or a worldbuilding note without leaving the chapter. Click a plain name while reading the manuscript stream, or right-click a name while writing. Notes in your projects that use the typography offer it too.

### Changed

- Entity tracking, prose analysis and an import no longer slow down while Obsidian's window is minimized. Obsidian slows the timers of a hidden window, and the plugin used to wait on one between notes.

### Fixed

- Renaming, archiving or restoring a project no longer leaves a folder under its old name. The modification history took the move for every note leaving the project, wrote each down as deleted, and filed that where the project used to stand.
- A project that was moved, archived or deleted while Obsidian was closed no longer comes back as a folder under its old name. The plugin used to file what it still held for the project there. That could be the words you wrote that day outside a session, or a session that was cut short. Stopping a session after its project was trashed did the same. Such a record is now let go with its project.
- On a phone, the **Archive** in the project manager now has room to show its projects. Before, an opened archive had almost no height, so there was next to nothing to scroll. The two lists now take up to half the dialog, and a narrow window on the desktop gets the same.
- Renaming a character, a scene or a worldbuilding note to a name made only of dots, such as `...`, no longer leaves the note half renamed. The name was saved before the file's rename failed. It's now refused before anything is saved. The field template dialog says so too, where it used to do nothing.
- In the health check, **Repair** on a row now mends that row's own problem. Where one note had two problems, such as a category that's missing and one shown under an old name, either button mended the first.
- Words the plugin writes into a note you have open in an editor are no longer counted as yours. A note's overview is rewritten a moment after its properties change, and those words were added to your count at the next key you pressed.
- Merging two manuscript notes and starting a writing session right after no longer takes words off the day's count. The words that moved into the first note were still waiting to be counted, and starting the session dropped them.

## [0.33.1]

### Changed

- In the **Screen recording** settings, a warning under **macOS native** now gives each sentence a line of its own. Before, a sentence could break in the middle beside the **Open system settings** button.

### Fixed

- On a macOS earlier than 26, macOS's own recorder now records until you stop it. Before, every start ended at once with **The recorder stopped as soon as it started.** Each try also left a video a fraction of a second long, which you can delete.
- Stopping a recording there no longer shows that same error. The video was saved all along, and the plugin now says so.
- **Obsidian only** with **macOS native** now needs macOS 26 or later. On an older macOS the recorder filmed the whole screen instead of Obsidian alone. The start is now refused with a message, and the settings warn as soon as you choose it. Choose **Current screen** there, or record with OBS Studio.

## [0.33.0]

### Added

- **Six more languages.** The plugin now speaks Traditional Chinese, Japanese, Korean, French, German and Spanish, as well as English and Simplified Chinese. Each can be chosen for the interface and for a project, as before. A project in a new language names its folders and files in that language, and its starter notes, fields and tables are in it too. The beat sheet presets, the vocabulary a character tree starts with and the first view of the freeform canvas and the timeline come in the project's language. Word frequency leaves out the project language's function words along with the English ones. An exported Japanese or Korean manuscript indents each paragraph by one character, where Chinese takes two. Numbers follow the interface language too. A goal of 4,000 words reads 4.000 in German and 4 000 in French, and German, French and Spanish write decimals with a comma.
- **German, French and Spanish quotes.** Dialogue rules now know „ “, « » and » «. The dialogue highlight and the dialogue share in prose analysis now work for German, French and Spanish manuscripts. Each style has its own switch, on by default. Before, the closing mark of a German „quote“ was read as an opening one, and the narration after it counted as dialogue.
- **Screen recording.** A new button in the ribbon records the screen while you write. Press it to start, and press it again to stop. If someone later asks whether AI wrote your novel, the video shows how the words came to be. A dialog first says what a recording shows and costs, and can be told not to ask again. The window then counts 3, 2, 1, and **Esc** cancels. It uses macOS's own recorder on a Mac, or OBS Studio on Windows, macOS and Linux. Its choices are in the plugin's settings, under **Screen recording**. With OBS, **Set up OBS Studio** walks you through the one switch it needs, and **Test connection** shows what it will record. After that, the plugin opens OBS itself and puts back every setting it borrows. Recordings are saved **In the vault** unless you choose **Outside the vault**. In the Vault they go to **Snowflake Recordings** beside your projects unless you name another folder, and sync carries them unless you exclude them. **What to record** starts at **Obsidian only**, and offers **Current screen**, **All screens** and, with OBS, **As set in OBS Studio**. With **All screens**, macOS's recorder saves a file for each screen and OBS fits them all into one video. **Obsidian only** takes in tabs you moved into windows of their own. There macOS's recorder saves a file for each window, and OBS on a Mac shows the one you are working in. With OBS, **Video quality** starts at **1080p**. It also offers **2K**, **720p**, **Native** for the full size up to 4096 pixels a side, and **As set in OBS Studio**. A recording is kept even if Obsidian quits or crashes. While one runs, the button turns red and a clock in the status bar counts the time. The **Start screen recording**, **Stop screen recording** and **Open screen recording settings** commands do the same from the Command palette. It is desktop only, and its settings stay on the device.

### Changed

- With the interface language set to follow Obsidian, Obsidian in Traditional Chinese, Japanese, Korean, French, German or Spanish now gets the plugin in that language. Before, Traditional Chinese got Simplified Chinese and the others got English. The default project language follows Obsidian the same way.
- The dialog that adds a note to the manuscript is now titled **Add manuscript note**, like the plugin's other dialogs that add something. It said **New manuscript note**.
- Step 9's hints are now titled **Hints for scene planning**, after the step they belong to. They said **Hints for scene list**, like step 8's.
- In Simplified Chinese, a few things went by two names and now go by one. The trash is always **回收站**, never 废纸篓. Goals and statistics for the manuscript alone say **仅正文**, not 仅正文稿. An entity's kind says **种类**, not 类型. A book's place in its series is **册次**, where 册数 meant how many books there are. A few hints read more naturally too.
- Moving between steps and panes on the dashboard now shows the pane the moment you tap. Before, every tap rebuilt the dashboard from the whole project, and in a project of thousands of notes that took a second or more on a phone. The project is now read again only when something has changed, and only after the pane is on screen.
- Saving a note no longer makes the dashboard read the whole project twice at once. It reads it once, so typing in a large project with the dashboard open is much lighter.

### Fixed

- On a phone or a tablet, what you type is now saved as soon as you switch to another app. That covers the manuscript stream, sticky notes, the cards on the visualization workspace, your settings and the writing session's count. Before, they waited for a pause in your typing, and a system that closes an app in the background could take the last words with it.
- Quitting Obsidian no longer stops on **Saving...** for three seconds every time. The plugin used to hold back every quit, with or without anything to save. A quit now closes at once when nothing is waiting to be written, and otherwise waits only until it is.
- The dashboard no longer goes blank for a moment each time Obsidian opens. Since 1.15.1, Obsidian shows the workspace as you left it while it starts, and the dashboard was still empty when that view was taken away. It is now drawn before then, without waiting for every other project in the vault to be read first. Its rail no longer moves by a pixel at that moment either.
- On a phone, a dialog's title now runs on to a second line when it is too long for one. Before, it was cut short, so a question such as **Turn off managed boundary protection?** lost its last word.
- The titles on the prose analysis cards now wrap instead of ending in an ellipsis. On a phone or in a narrow pane, **Reading time per chapter** read "Reading time p…".
- A slider's answer in words, such as **Theme default**, now keeps the room its longest answer needs. On a phone it ran into the reset button beside it.
- The **Actions** column in the dashboard's tables now fits its buttons in every language, with the same room before and after them. Before, the buttons stood further from the table's edge than from the column's start, and in French and German **Delete** was cut off.
- Changing **Interface language** now redraws everything the plugin has open, along with tab titles and the ribbon's tooltips. Before, the **Data statistics** and **Task management** tabs, the manuscript stream's toolbar and the sidebars' titles kept the old language until they were opened again.
- The project switcher at the foot of the dashboard's rail is now as tall as Obsidian's vault switcher beside it, so the lines above the two stand level. It was a pixel taller.

## [0.32.0]

### Added

- **Card sizes on the corkboard.** **Display** now has three sliders: **Card width**, **Card height** and **Font size**. Width and height run from 240 to 720 px and the font size from 12 to 36 px, a pixel at a time. A width you set is exact, and the spare room is shared between the cards, so each row still reaches both edges. The height and the font size change only the card's text box: a scene's conflict, a character's one-sentence storyline or another note's description. The board follows each slider as you drag. **Confirm** keeps the new sizes, and Escape or a click outside puts the old ones back. **Reset to default** beside a slider returns it to **Automatic**, the size the board picks itself. Each view keeps its own sizes, and a new tab opens with the ones you last confirmed. **Compact** and **Gallery** cards have no text box, so the height and font size sliders are hidden for them.
- **Display on the timeline and the beat sheet.** A new **Display** button on both toolbars holds the card style and the same three sliders for the scene cards on the lanes. The scene pool keeps a card style and sizes of its own, set from **Display** on the pool's band. A scene can be a compact card in the pool and a full one once it's placed. On the toolbar's panel the font size also sets the descriptions and the sub-descriptions, so it's offered for every card style. The toolbar's button works while the pool is folded away, and each workspace keeps both looks with the tab. On a tablet it's under **More actions**.
- **A timeline under the relationship graph.** **Show timeline** on the **Entity ↔ Entity** toolbar opens a strip with a point for every Time note, in the Time table's order. The name of the time you're on shows under the thumb. A relationship whose **When** names one of those times is drawn only while it stands. Drag the thumb, press a point, or use the step buttons or the arrow keys to move through the times. **Play** runs on from the time you're on. It brings lines in one at a time and fades out the ones that end, as the time-lapse of Obsidian's own graph does. A relationship dated by a period lasts from the period's start to its end. For one dated by a point, **Dated lines** in the panel's new **Timeline** section decides. **Latest** ends it when the same note records a later relationship with the same target, and **From then on** keeps it to the end. **Undated lines** places the relationships with no time, along with the notes that have no dated relationship. **At the start** draws them at every time. **At the end** holds them back until the last time, where a time-lapse brings them in last. Where no relationship in sight names a time, the strip says so and its buttons and thumb are disabled. With **Reduce animations** on, **Play** shows each time whole and the thumb steps instead of gliding. On a tablet a finger anywhere on the strip's row moves the thumb, and the button is under **More actions**.
- **Contents wheel in the manuscript stream.** A wheel of chapter names now stands in the stream's left margin. The chapter you're reading sits in the middle, highlighted. The names above and below fade and shrink with distance, and dissolve at the top and bottom. It shows as many chapters on each side as **Notes to keep loaded** keeps. The wheel follows you as you read. Scroll it to browse without moving the page: a name always comes to rest in the middle, and the wheel glides back when the pointer leaves. Click a name to jump to the start of that chapter, even one the stream hasn't loaded. From the keyboard, Tab reaches the wheel, the arrow keys walk it, Enter jumps and Escape leaves. The **Contents** button on the toolbar, before **Margin cards**, shows or hides it. So do **Show contents in the margin** in the settings and the **Toggle contents in the manuscript** command. It starts shown. Where the margin is too narrow for it, on a phone or in a narrow pane, the button opens the same wheel in a new **Contents** sidebar. The **Open contents sidebar** command opens it too. With word milestones on, the wheel stands clear of their labels. In focus mode it fades with the other chapters while you write. With **Reduce animations** on, it moves at once and its names keep their size.
- **Rename and delete chapters from the contents wheel.** Right-click a name on the wheel, or long-press it on a touch screen, and choose **Rename…** or **Delete**. Dots appear beside the name under the pointer, and beside the current chapter on a touch screen. A click on them opens the same menu. With the keys on a name, F2 renames and Delete deletes. The rename dialog asks for the new name and has a switch to rename the note's first heading too. The switch starts on when the heading still says the old name, and off when you wrote a different heading. Keep the name and turn the switch on to bring a heading back in step. Deleting asks first, then moves the note to the trash. With chapter numbering on, it can also move the later numbers down by one. While you write, the wheel marks the chapter you're writing in for as long as that chapter is on the page. Renaming the chapter you're writing in keeps the editor open, with the cursor where it was.

### Changed

- On the timeline and the beat sheet, **Cards** under the scene pool's **Display** now sets the pool's cards alone. The cards on the lanes follow the toolbar's **Display**, and they start with the style they already had.
- In the relationship graph's panel, a dropdown now sits under its name and spans the row. Every dropdown there is the same width, and **Line labels** no longer wraps beside a long answer.
- A chapter added in the manuscript stream now always opens at the top of the page. Before, the page stayed still when the new chapter was already in view and moved only when it was not.

### Fixed

- In the relationship graph, every letter you typed in the search made the dimmed lines flash back to full strength for about half a second. They now stay dim while you type.
- On a phone or a tablet, **Text alignment** and **Grid lines** in the **Typography** panel cut their answer short, so **Justified** read as "Justifie". Both dropdowns are wider there now.
- In the manuscript stream, deleting the chapter you were in from the file explorer could take the chapter before it off the page. The stream lost its place and showed the start of the book. It now stays on the chapter beside the one that went.
- Renaming a chapter from the file explorer no longer moves the page, even when you are reading the book's last chapter.

## [0.31.0]

### Added

- **Phones and tablets.** The plugin now lays itself out for Obsidian on iOS and Android. On a phone, the dashboard's rail becomes a **Steps** button. It lists the rail's rows in a sheet, from the steps to the worldbuilding kinds and the creation tools, with your projects after them. **New project** and **Check** sit beside the button. The dashboard scrolls as one page, with its tables and synopsis boxes at full length. Dialogs open at full width above the keyboard, and panels such as the filter open from the bottom of the screen. The task board shows one column per swipe, and the formatting bar scrolls in one row. Obsidian hides the status bar on mobile, so the writing count and the writing session appear on the toolbars of the stream and of your project notes. A long press opens the menus a right-click opens on the desktop, on the freeform canvas and the relationship graph too. In the stream a long press selects text as usual, and the toolbar's **Selection actions** button opens the plugin's menu for the selection. On a phone the revision and foreshadowing cards are read in the **Margin cards** sidebar, since the margin beside the stream is too narrow. Anything you can drag also has a menu. Grips on records, custom fields, rules and timeline lanes open a **Reorder** menu, and a task card's menu moves it up or down its column. Tablets keep the desktop layout, with controls sized for a finger.
- A **Margin cards** sidebar lists the revision and foreshadowing cards of the chapters on the stream's page. They stand in reading order under each chapter's title, with the same buttons as in the margin. Accept, reject, edit and delete work as they do beside the prose, and **Show in text** brings a card's words onto the screen. Open it with the **Margin cards** button on the stream's toolbar, which shows how many cards are on the page, or the **Open margin card sidebar** command. On a phone, or in a pane too narrow for the margin, this is where you read and answer the cards. A jump from the dashboard's Revision or Foreshadowing tab opens it on that card. A search box and the funnel sit above the list, as in the sticky notes sidebar. The funnel asks for the kind of card first. Then it asks what the dashboard's table asks: type and anchor for revisions, and status, role and anchor for foreshadowing. Its count shows how many cards match. The card for the words under the cursor is marked and kept in view. With the cursor in a card's words, the toolbar's button opens the sidebar on that card. The sidebar uses the current project's language, like the statistics and sticky notes sidebars.
- A **Full screen** button sits beside **Refresh** on every view of the visualization workspace. It hides the view's tab strip, the tab's header and the panel's frame, and on the desktop it folds both sidebars, so the board fills the window. On a tablet it hides Obsidian's tab bar too. Press the button again, or Escape, to bring everything back.
- A search button on the manuscript stream's toolbar, beside **Selection actions**, opens the find bar, as Ctrl+F (Cmd+F on a Mac) does. It works while you're only reading the stream, on the desktop, a phone or a tablet.
- **Show mobile diagnostics.** On a phone or tablet, this command shows what the device reports to the plugin about itself. **Copy report** puts it on the clipboard for a bug report, and **Record touches** adds your next twenty seconds of touches to it.

### Changed

- The visualization workspace isn't offered on a phone. Its commands, its ribbon icon and the dashboard's **Open workspace** button, menu item and hint are hidden there. A workspace tab kept from a larger screen shows a short note and a button back to the dashboard. A phone's screen leaves no useful room for the corkboard, freeform canvas, timeline, beat sheet and relationship graph. The dashboard's tables still hold the scenes and characters. Tablets keep the whole workspace.
- On a phone, floating sticky notes open in the sticky notes sidebar instead. Tablets keep the floating notes, inside the screen's safe area and above the keyboard.
- The settings **Open notes beside the dashboard**, **Hide scrollbars** and **Hide tooltips**, and their commands, are hidden on mobile and have no effect there. Obsidian has no split panes on mobile, scroll indicators take no room and are the only sign of more below, and nothing hovers. Focus mode's **solo** level works as **deep** there. A phone's browser has no full screen, and solo would hide the tab header, the only way to switch tabs on a phone.
- On mobile, the modification history looks for changes every fifteen minutes instead of every five. A look that falls due while the app is in the background waits for the next one.
- The relationship graph's **Entity ↔ Entity** view now says **No relationships** in the same line every board uses when it's empty. It used to say so in a sentence of its own.
- With no project open, the visualization workspace now says so on a pane like the **Scene ↔ Manuscript** view's, with **Open project manager** under the words. It used to say so in a muted line under the tabs. A project whose story structure can't be read shows the same pane.
- **Hide tooltips** and the file explorer's **Immersive mode** now start off. Both used to start on. A vault that already uses the plugin keeps its saved values. Turn them off in the settings, or with their commands, if you want the new defaults.
- The dashboard's one-sentence and one-paragraph summary boxes now work like the plot and long synopsis boxes of steps 4 and 6, so the four steps read alike. On the desktop they fill the column's height, and none of them has a resize handle. On a phone or a tablet they grow with their words. Each is at least six lines tall, or two and a half for the one-sentence summary on the desktop and a tablet. The two boxes inside those steps' sections use the same type and have no handle either. The step 2 description grows with its words from six lines. The box for the reasons your readers would enjoy the story, in step 1, is three and a half lines tall on the desktop and scrolls inside. On a tablet it grows from three and a half lines, and on a phone from six.
- On the desktop, the quote from the previous step, above each step's box, is never taller than the box. A long quote and the box share the room equally, and a short quote leaves the rest to the box. The quote used to scroll only after a third of the window, so it could stand taller than the box below it.
- A worldbuilding kind's **Open workspace** button now opens the visualization workspace, with the corkboard on that kind's view, as a character step's button opens the character view. It used to open the kind's base. The base is now in the button's menu, under the five visualizations and beside **Restore base**. On a phone, where the workspace isn't offered, the button still opens the base.

### Fixed

- The relationship graph could open with no node in sight on a view saved in a wider window, since a narrower canvas shows only one corner of it. When a saved view shows none of the nodes, the graph now fits them on screen instead. The saved view itself is kept.
- On a phone or a tablet, Obsidian draws form fields with no border, only four percent darker than the background. Inside the plugin's cards, panes, settings and dialogs, you couldn't tell a field from what it stood on. Every field, box and dropdown in the plugin now gets a light tint of the text color, darker in the light theme and lighter in the dark.
- On a phone, the plugin's settings page had several layout faults. The word lists ran past their card, and two typography dropdowns cut their answers short. The custom color chip shrank to a sliver beside the swatches, and the highlight options' gear sat alone under its description. Each box now fills its row as Obsidian's own do, the swatches stay round, and the gear sits beside its name.
- The custom field pane's kind headings and rows sat a pixel further in on every side than those of the category, world status and relationship panes. Its frame was a border around them, while the other three draw theirs over the trees. It's drawn the same way now. In a pane too narrow for two columns, the custom field pane also lays its templates down the page, as the other panes lay their trees. It used to scroll them inside a frame of its own.
- In a pane too narrow for its columns, the custom field pane's template rows stack into cards. Those cards now label their fields, as the character and scene cards do. The name used to sit in the value column beside an empty label, above an unlabeled blank line for the description.
- On a Mac, the app gives buttons rounded superellipse corners. A split button's seam, between its word and its chevron, showed a wedge of page color beside it. It was two pixels wide on the desktop and a finger wide on a phone, because the chevron's border ran along one side only. The border now runs around all four sides, colored only on the seam's side, so the seam is a plain line.
- In a table stacked into cards, a character, scene or entity with several categories showed the second one under the **Category** label and the rest beside it. Each line of the cell took the next free place in the card's grid of labels and values. The lines now all sit in the value column, one under another.
- On a phone, the modification history's forward arrow wrapped onto a row of its own, beside the **Today** button and the range chooser. A week's two dates with the arrows were a few pixels wider than the row. The arrows and the title now stay together, and the other controls wrap below them. On a phone the title uses the pane's own text size and the arrows sit a little closer, so a week's dates fit on one line. In an even narrower pane, the title wraps at its separator while the arrows stay put.
- On a phone, the search field under a pane's tab strip filled the gap between the strip and the content. On the desktop that row sits in the gap at the strip's height, and a finger-sized field took all of it. Its focus ring overlapped the strip above and the first card below. The row now sits a little below the strip, and the content follows with the pane's usual spacing.
- On a phone, the search field on the task, foreshadowing, revision and sticky note tabs was a sliver. It shared one row with the funnel, refresh and add buttons. The search and the funnel now take the first row, with the sticky notes' sort beside them, and the other buttons go on a row below. The task archive's controls wrap the same way.
- On a phone, a long press on the stream's words opened the stream's right-click menu over the system's selection and edit menu. Holding selected words to drag them opened it in the middle of the drag, because Obsidian treats a long press as a right-click. On a phone or a tablet, a long press anywhere on the stream is now left to the system. The toolbar's **Selection actions** button is the way to the menu there. It sits beside the writing session at the start of the bar, so swiping back along the bar brings it into view. A mouse's right button on a tablet still opens the menu, and nothing changes on the desktop. A mention in a note's reading view answers a long press the same way.
- On a phone with typewriter scrolling on, dragging a selection's handles in the stream scrolled the page under the finger, and the selection grew with it. The stream mistook the handles for the arrow keys moving the cursor. Moving the handles, or tapping to place the cursor, now leaves the page where it is. Typing and the arrow keys still bring the line to the middle.
- On a phone, the manuscript stream's find bar sat under a blank band as tall as the app's header. The app pads a note's find bar by the header's height, and the stream's bar took the same padding, though its toolbar already clears the header. The bar is now only as tall as its rows.
- On a phone, each entry in the **Check** report squeezed its text into a narrow column beside its **Repair** button. The button now sits under the text, which takes the dialog's full width.
- On a phone, the quote from the previous step, above each step's box, scrolled inside its own height. A swipe over it moved the quote instead of the page. The quote now grows with its words there, and the page scrolls past it.
- On a tablet, the dashboard's main column now scrolls as one page, while the rail keeps its own scroll and stays put, as on the desktop. The summary and synopsis boxes of steps 1, 2, 4 and 6 grow with their words. A step's table runs down the column under its header, and the quote from the previous step grows with its words too.
- On a tablet, the row of search, funnel and buttons under a tab strip was cramped, with no space above or below it. This showed in the dashboard and the visualization workspace alike. The row now sits a little below the strip, with the column's usual spacing above the content. Tabs are as wide as their words there, as on a phone, so a tablet held upright shows every tab instead of clipping the last.
- On a tablet, each board's toolbar in the visualization workspace crowded its search with a row of icons and words. The search shrank to a sliver, or the bar scrolled. Every action except **Refresh** now sits in a **More actions** menu at the end of the bar, each with its icon and name. The search gets the room. The desktop keeps its row.
- On a tablet, the dashboard rail's finger-sized fold button sat a few pixels off the column of counts below it. A row scrolling under a pinned group heading could also show as a dotted line just above the heading. The button is now centered on that column, and a pinned heading covers the pixel above it.
- On a tablet, the scene pool's search and buttons in the timeline and beat sheet had slipped down over the pool's header, covering its name and count. The two fold buttons at the workspace's corners were cut off at the window's edges too. The row sits beside the tab strip again, as on the desktop, and the workspace keeps the desktop's side margins, so the fold buttons show whole.
- On a tablet, the counts in the dashboard's vocabulary trees (category, world status, relationship, custom field) sat a few pixels off the row menus below them. The scene pool's count was off its add button in the same way. Each was centered for a button of another width. The trees' row menus are now finger-sized like the tables' menus, and the pool's count is centered on its finger-wide button.
- On a tablet, the view field at the start of every board's toolbar kept the desktop's width, a wide box for two words. The search beside it grew to match. The field is now narrower and the search a little wider, on every board alike.
- On a tablet, each dropdown on the settings page took the width of its own answer, so the controls ended at a dozen different places. Every dropdown, slider and the font list now line up with the number boxes. A dropdown widens only for an answer that wouldn't fit.
- On a phone or tablet, the progress status on a scene card showed the gray box of a mobile dropdown. It's a plain word again, as on the desktop.
- On a phone or tablet, tapping a board's view field selected its text. The system's edit menu covered the list of views, and the keyboard came up for a field nobody types in. A field that only offers a fixed list now takes no typing there: a tap opens the list, with nothing selected and no keyboard. A field that searches a long list, or can create a new entry, keeps its keyboard, and the first letter typed replaces the shown value. The list also used to show only the view already chosen, because the app reads the field again half a second after a tap. It now lists every view until you type.
- In Chinese, tables of things headed their first column with **姓名**, the word for a person's name. This showed in the worldbuilding kind tables, custom kinds included, the custom field templates and the mention tracking's kind sections. They now say **名称**, a thing's name. **姓名** stays with the characters, in their table and in the tracking's character section. English says **Name** in both places.
- In a table stacked into cards, a cell with more than one line put every second line under the label. The mention tracking's counts and first and last mentions took turns under **Count** and **First / last mention**. Every line of every cell now stays in the value column, spaced as in the wide table. The fix for the categories above now holds for every table.
- In a pane too narrow for two columns, a vocabulary pane's inspector sits above its trees. Choosing an entry pushed the tapped row down as the inspector grew to fit it, by about a quarter of a phone's screen the first time. The row now stays where it was, because the page scrolls by however much the inspector grew or shrank. On a phone this showed on the first kind you tapped, usually the characters.
- On some Android tablets, the timeline and the beat sheet showed two scrollbars along an edge. The web view there is older than Chromium 121 and ignores `scrollbar-width`, so the native bars showed beside the plugin's own. The native bars are now hidden the WebKit way as well.
- On a phone or a tablet, tapping the freeform canvas's empty background didn't deselect the chosen node. The canvas treats a finger there as the start of a pan. A tap now deselects, as a click does on the desktop.
- On a phone or a tablet, a chosen node on the freeform canvas showed four corner squares the desktop never draws, and its four dots were desktop-sized. The squares are gone. A finger can't hover to reveal a dot, so a chosen node shows all four, a little larger than on the desktop. A line can start from any of them. You still resize the node from its corners, as before.
- On a tablet, the scene pool beside a timeline or beat sheet put its search and five buttons in one row wider than the pool. The last ones were out of reach. The pool now keeps the search and **Refresh**, and gathers the display, order, filter and add buttons under **More actions**, as the board toolbars do on a tablet.
- On a tablet or a phone, holding a finger on a draggable card started a drag and opened its menu at once. This affected corkboard cards, timeline rows and scene cards, beat sheet acts and beats, and task cards. The browser answers a long press on a draggable item with both. If the finger holds still, the menu stays. The menu now closes as soon as the finger moves off with the card, and no menu opens during a drag.
- When the beat sheet scrolls sideways in a narrow field, an act's handle, title, plus and menu scrolled away, while the beats' names stayed in view. The act's title is now pinned at the start and its two buttons at the end, like the beats' names, with the act's line running between them.
- Folding the beat column hid the beats' handles but not the acts', so an act's title sat a handle's width to the right of its beats' names. The folded column now keeps the handles and their room. The names line up under the act's title, folded or not, and beats and acts can be dragged either way.
- When the timeline or the beat sheet scrolls sideways, the time column stayed pinned for only one screen of scrolling and then scrolled away with the lane. Each row was only as wide as the field, while its columns ran on past it. A row is now as wide as its columns, so the time column stays pinned all the way, like the act's title.
- On a tablet or a phone, the Data statistics and Task management panes kept the column's height while the content under their tabs ran on down the page. The pane's bottom edge crossed the content, whose own frame closed below the pane. Both panes now grow with their content, as the other steps' panes do, and the column scrolls them as one.
- On a tablet, the foreshadowing table's **Edit** and **Delete** buttons ran past the table's frame in English. Their chevrons had grown to finger size, but the column kept the desktop's width. On a phone or a tablet the column is now wider to fit them. The table also turns into cards a little sooner, so the description keeps its room.
- On a tablet, the folded rail's three finger-sized buttons ran past both of its edges: the project switcher, the add button and the check button. Folded, they now keep the desktop's width at finger height, centered with even gaps. On every platform, the switcher had also stretched into spare room and sat nearer the edge than the others. It keeps its width now.
- On a tablet, and in a dashboard narrower than about 960 pixels on the desktop, the category, world status, relationship and custom field panes kept the window's height. Their trees ran on down the page, and the pane's frame closed above the end of the trees. Stacked, a pane now grows with its trees, and still fills a taller window.
- On a tablet held upright, and in any pane under 968 pixels wide, the revision and foreshadowing cards never showed beside the prose. A card needed a 300-pixel margin, and the margin there is 226. The cards now narrow with the margin, from 260 pixels down to 192, so they show in any margin of 212 pixels or more. Their buttons wrap to a second row when a card is too narrow for one.
- On an iPhone or iPad, the cursor in the manuscript stream sat too high on every wrapped line, reaching into the gap above the words. Only a paragraph's first line showed it in place. WebKit draws the cursor from the bottom of the line above, and the stream's line spacing leaves a gap. The stream now draws its own cursor there, as Obsidian's own editor does everywhere.
- On a tablet, the manuscript stream's toolbar wrapped onto a second row in a narrow pane, such as a split view or a tablet held upright. With the keyboard up, the two rows took much of the page. The bar now scrolls sideways in one row, as on a phone, and stays centered wherever it fits.
- On an iPad, dragging a corkboard card showed a picture of the first card, whichever card you lifted, though the right card landed where you dropped it. The board placed cards with a transform, which WebKit ignores when it paints a dragged item. Cards are now placed directly, so the picture is the card you lifted. The two insert buttons at its sides no longer show in the picture either.
- On a phone or a tablet, the quote from the previous step started its text seven pixels left of the box below it. It also ran eight pixels past it on the right. The quote kept the desktop's padding, while the app pads fields more there and draws no border. The quote's text now lines up with the box's, as on the desktop.

## [0.30.0]

### Added

- **Import into manuscript stream.** Right-click a file or folder in Obsidian's file explorer, or several selected at once, and the plugin's section offers **Import into manuscript stream**. The Markdown and plain-text notes among them are copied to the end of the current project's manuscript as new notes named after their files. They come in the order the explorer shows them, folders included. A dialog says how many notes come, how many files are skipped, and that the import can't be undone. Notes already in the stream and the project's own records are left out. The originals stay where they are.

### Changed

- Mod+Enter (Cmd+Enter on a Mac) saves the dashboard's boxes of steps 1, 2, 4 and 6 from the keyboard, as it submits the plugin's dialogs. A save now says so in a notice, as creating does: the dashboard names the step, and the character, scene and entity dialogs name what they saved.

### Fixed

- Pressing Escape to take back a half-typed word in a Chinese input method closed the plugin's dialogs, and on the dashboard it moved the focus into the note open beside it. An Escape struck while an input method is composing now belongs to the composition alone: dialogs stay open, the plugin's views keep the focus, and the card bodies, searches, hung panels and sticky notes that answer Escape or Enter leave a composing key to the input method. An Escape that nothing in the dashboard, the stream or the story structure answered also stays in that view, where Obsidian used to move the focus to the last edited note. A view docked at a side keeps Obsidian's return to the editor.
- With the plugin on, the Obsidian window could not be moved by its tab strip under the hidden title bar that is Obsidian's default. Obsidian marks every element after the app container in a window's body as ground the window cannot be dragged by, and the plugin's floating sticky-note layer, which spans the whole window and is made at every start, took the tab strip's drag with it. The layer now claims no region of its own, as Obsidian's modal container does, and only a floating card itself refuses the drag.

## [0.29.0]

### Added

- **Modification history.** The Data statistics pane has a fourth tab, which reads each day's work back. It merges three records: the versions Obsidian's File recovery keeps as you edit, your writing sessions, and the notes, tasks, foreshadowing and revisions the plugin changed for you. A day, a week or a month lists every happening by day: "Edited the scene “Twelve”", "Created the character “Ada”", "Moved the task “Outline act two” to Done". A note's name opens it, and **Open File recovery** opens Obsidian's own dialog for that note, from the row or from the note's file menu. The versions are read on this device from when the plugin first reads them, and only each version's time and word count are kept, never the text. They are stored per device and per month under `70_Tool/71_Data_Statistics/714_Modification_History/`, beside a ledger of the plugin's own changes. A gear beside the filter opens File recovery's settings, and when the core plugin is off, a callout says so and opens the Core plugins settings. The command **Open modification history** opens the tab, and the setting **Read File recovery snapshots** turns the reading off.

### Changed

- The settings **Week starts on** and **Date format** moved to the top of Data statistics, since the modification history follows them as the writing sessions do.
- **独立作品.** The Chinese interface now calls a project outside a series 独立作品, a standalone work, in the create form's series field and in the project manager, where it said 不属于系列 and 无系列. The English words stay.

## [0.28.0]

### Added

- **Import from project.** The project switcher's **Import from project** copies any part of another project's design into the current one. That covers the step texts, characters, scenes, worldbuilding notes, vocabularies, field templates, pictures, tasks, foreshadowing, revisions, sticky notes, freeform views, timelines and beat sheets. The manuscript comes too when you tick it. The dialog lists the source's parts as groups that open to single notes, with a search box. A note whose name is already taken is skipped, or replaced when you choose so. Every import is confirmed first, since it can't be undone, and a source in the other language is pointed out when chosen. The footer counts what will come over and names the linked notes that aren't ticked, with **Select them** to tick them. Copies are new notes in this project's folders and language, with every link pointed at the copies. A book in Chinese can import from one in English or the other way round. Words brought in are never counted as writing. A report lists what was skipped, dropped or failed, and the create form's **Start from** opens the dialog over a new project.
- **Series and Update from series.** A project can be put in a series with a book number, from the create form or the project manager's menu. Each copy remembers its source, so **Update from series** brings a sibling book's changes into the notes that haven't been edited here. It lists the ones edited on both sides for you to tick, offers what is new in the sibling and shows what the sibling no longer has. It runs in either direction: the book imported from takes back what a sibling changed in its copies. Chapters, pictures and tool records are brought once.

### Changed

- The project switcher and the project manager group the projects by series, with the book number before each title. Every item of the switcher now carries an icon. In the manager each series folds like the archive. The archive groups its projects by series too, so an archived book still shows which series it belongs to.
- On the character steps the panel's button is now **Open workspace**, opening the corkboard's character view. **Open base** moved into its menu, as on the scene steps.

## [0.27.0]

### Added

- **Relationship graph.** The Visualization workspace has a fifth tab, with two views of the project. **Entity ↔ Entity** draws every character and worldbuilding note as a disc colored by kind. Every relationship recorded in a note's form becomes a line from that note to its target. The relationship's word is written on the line, with an arrow for its direction. The vocabulary notes themselves never appear. Scenes join when **Scenes** is turned on under Filters, and a target no note answers to shows as a faint disc of its own. Hover lights up a disc's lines and dims the rest. Drag, pan and wheel zoom work as in Obsidian's graph, and every gesture has a menu item or a key. A disc opens the note's form, or the note with Ctrl or Cmd held, and a line opens the holder's form at that relationship's card. The panel in the corner holds Filters, Groups, Display, Forces and Local graph. The search box lights up the notes that match by name, `kind:` or `relationship:` and dims the rest, and Enter steps through them. Everything but the positions is kept in `70_Tool/73_Visualization/735_Relationship_Graph/relationship-graph.json`, made when first needed. The command **Open relationship graph workspace** opens the tab. With 2,300 notes and 10,000 relationships the picture settles in about eight seconds and then stays still.
- **Scene ↔ Manuscript.** The second view opens Obsidian's own graph in a tab of its own, set to the project. Only the scene and manuscript notes are shown, scenes in orange and chapters in blue. An arrow runs from each scene to the chapters it links to. Bases, canvases, tags, attachments and unresolved links are hidden. Settings changed in that tab are kept in the same file and applied next time, and **Reset to project defaults** lets them go. Obsidian keeps one set of graph settings for every graph tab, so yours are set aside while the project's tab is open and put back when it closes. The command **Open scenes and manuscript graph** opens the tab straight away.

### Fixed

- Clicking past the end of a paragraph in the manuscript stream puts the caret at the end of that paragraph. The click used to be read as the first letter of the next paragraph, so the caret went there. The page then jumped by a row and a gap to bring that row up to the pointer. A click past an emphasised or linked last word lands after its closing marks, and a click at the end of a wrapped row keeps that row. The sticky note cards open the same way.

## [0.26.0]

### Added

- **A gallery on every character, scene and worldbuilding note.** The three forms have a new **Gallery** field before the custom fields, showing the pictures in a row with one in front. **Add**, beside the field's name, brings in pictures from the vault or from your computer or phone. Each is copied into the kind's gallery folder, such as `20_Character/25_Gallery`, unless it's already there. The note keeps the links in a new `snowflake-gallery` property. Click, swipe or press the arrow keys to bring another picture to the front, and once there are three or more, the row loops around. The star on the front picture makes it the main one, kept as `snowflake-gallery-main`, and the bin takes it off. A picture taken off goes to the trash, unless another note still links to it. Deleting a note offers to trash the pictures only it used. A picture whose file is gone says so in the field, and the Bases views show both properties as columns.
- **More views on the corkboard.** A field at the start of the bar chooses what the board shows, as on the other workspaces. Besides **Scene view**, there's **Character view** and a view for each worldbuilding kind, including the ones you add. Their cards work like scene cards. You edit the name, status, text and tint in place, drag to reorder, and add a note with **+** or the add button. The text is a character's one-sentence storyline or a note's description. The foot names a character's role, a time's point or period, or another note's categories. Search, the funnel and **Display** follow the kind, so you can also group and filter characters by role, and times by point or period. The tab stays on the view you chose, and each view keeps its own card size, grouping and direction. A view of a kind the project no longer has falls back to Scene view.
- **A gallery card style.** **Display** on the corkboard offers **Gallery** between Standard and Extended. The card then shows its head, the note's main picture and its foot, without the text. A note without pictures shows its kind's icon instead. A character's or worldbuilding note's **Extended** card shows the picture above the text, while a scene's keeps its links. Hover over a picture to page through the note's gallery, star the main picture or take one off.
- **Entity cards on the freeform canvas.** A character or worldbuilding note placed on the canvas is now the corkboard's card, with its kind named at the foot. Its menu adds **Gallery** and **Extended**, which show the main picture, and a scene card there gains **Gallery** too. The tint and the status are still set on the card, and the words are edited in the note.
- **Add to existing entity as alias.** The right-click menu has a new entry under Add as entity. It asks for a kind and then a note, and adds the selected words to that note's aliases. If the note already goes by those words, even with other capitals, nothing changes.

### Changed

- **卡片看板.** The corkboard's Chinese name is now 卡片看板, card board, since it shows characters and worldbuilding as well as scenes. The English name stays Corkboard.
- **Unsaved card text.** The dialog that keeps a card's text when it can't be saved is now called **Unsaved card text**. It names the box each text came from, such as the conflict or the description.
- **仓库.** The Chinese interface now says 仓库 for the vault, Obsidian's own word for it, where it said Vault.
- **Card text follows the typography.** The text on every card now follows the typography's alignment and first-line indent, as the dashboard's boxes do. Selected words on a card get the same right-click menu as well.
- **Add revision, Add foreshadowing.** The two entries of the stream's right-click menu say Add, as the entries beside them do, where they said Create.

### Fixed

- A card on the freeform canvas can be dragged by its name. The name was a disabled button, which swallowed the press, so only the rest of the card moved the node. The pointer shows the hand over the name now, as over the rest of the card.

## [0.25.1]

### Fixed

- The plugin's page in the Obsidian community directory now shows the whole README. The page leaves out the Buy Me a Coffee and Ko-fi links, and the gap they left broke the folded support section. Everything after it, from the feature list to the Chinese half, was hidden inside that section.
- Obsidian's automated review no longer reports an unneeded type cast in the find bar's code. The review checks the code with TypeScript 6.0, and the plugin is now built and checked with the same version. Nothing changes in how the plugin works.

## [0.25.0]

### Added

- **Typography beyond the manuscript stream.** A new **Typography scope** setting chooses where the manuscript's typography applies: the manuscript stream alone, your Snowflake projects, or the whole vault. The default is Snowflake projects, so the notes of your projects wear it when you open them in a normal tab. The font, size, line height, column width, paragraph spacing, first-line indent, alignment, hyphenation and background tint all follow, in the editor and in reading view alike. The properties and the section markers keep the app's own size, the grid lines stay in the manuscript stream, and an empty section's placeholder takes the typography. The same toolbar stands above such a note. It has undo and redo, the heading levels, the inline marks, the typography popover and the highlight menu. It also has an export button for that note, typewriter scrolling and focus mode. Enter starts a new paragraph there too when that setting is on, and the background tint covers the note's header. The manuscript stream always wears them.
- **Marks in your project's notes.** A project note that uses the typography now shows the manuscript stream's marks, in the editor and in reading view. They cover entity mentions, sensitive words, dialogue and your custom highlight rules. The highlight menu above the note sets them, as it does in the stream. Right-click a marked name to turn it into a link, open its note or ignore it. In reading view, a click does the same. A character's own note doesn't mark that character's name. Outside a project, the highlight button is grayed out.
- **Focus mode in your project's notes.** The toolbar above a project note that uses the typography now has the focus mode button, after typewriter scrolling. It works as in the manuscript stream. Everything but the paragraph you're writing fades, and so do the note's title and properties and the rest of Obsidian. Deep fades the dashboard too, and solo shows only that note, in full screen. The commands that set focus mode work there as well. Outside a project, the button is grayed out.
- **The background can reach further.** A new **Background scope** setting, just above the two background colors, chooses where the color goes. **Typography scope** is the default and keeps it to the manuscript stream and the notes the typography reaches. **Snowflake interface** also covers the dashboard, the other views and their tabs, and the plugin's dialogs and popovers. **Whole app** covers all of Obsidian, including the sidebars and the settings window. Borders, buttons, code blocks and faint text take matching shades, so everything keeps its contrast on the new color.
- **Write the synopses in the dashboard.** Step 4 and step 6 now have a text box of their own, like steps 1 and 2, bound to the plot synopsis and the long synopsis notes. The box fills the rest of the window, and **Open** still takes you to the note in the editor.
- **Hide tooltips.** A new setting under General hides every tooltip in every Obsidian window, and it's on by default. The one on a section marker still shows, because it warns you not to edit or delete the marker. Screen readers still read each label. To bring the tooltips back, turn the setting off or use the new **Toggle tooltips** command.
- **Turn off the file explorer enhancement.** **Enhancement scope** has a new **Off** choice. It takes away the four buttons at the top of the file explorer and everything they do, so the explorer shows your files just as Obsidian does. The rest of the section's settings and the four commands are hidden while it's off. Your order and your other choices are kept, and they come back when you pick a scope again.
- **Search and replace in the manuscript stream.** Press Ctrl+F, or Cmd+F on a Mac, in the manuscript stream to search the whole manuscript, including the chapters the stream hasn't loaded yet. The bar looks like Obsidian's own above a note. It counts the matches, tints every one and outlines the one you're on, and Enter and Shift+Enter move between them. Three buttons inside the box turn on Match case, Match whole word and Use regular expression. The arrow at the left, or Ctrl+Alt+F, opens the replace row, to replace one match or all of them. In the note you're writing in, Undo takes a replacement back. Replace all asks first when it reaches other notes, since they're saved straight away. Replacing text a revision or foreshadowing marks asks first too, since the mark would lose its place. While the bar is open, focus mode stops fading the page. Two new commands open the bar from the palette.
- **More in the right-click menu.** Select words in the manuscript stream, in one of your project's notes, or in a text box of the dashboard or a dialog, then right-click them. **Add as entity** asks which kind of note to make, from characters, scenes and your worldbuilding kinds. That kind's form then opens with the words as its name. **Add as sticky note** makes a sticky note that holds the words. The same menu exports the selected words as plain text, to a new numbered excerpt file each time. In a note it also exports the note, and in the manuscript stream the whole manuscript. In a text box the menu keeps Cut, Copy and Paste at its top.

### Changed

- **Text boxes follow the alignment and the indent.** The multi-line boxes in the dashboard and in the plugin's dialogs follow the typography's alignment. The dashboard's boxes also follow its first-line indent, with every paragraph set in and the placeholder left flush. The text quoted from the earlier step is set the same way, and scrolls once it would take more than a third of the window. The dashboard's boxes and the quote keep a scrollbar's width of room at both edges whether a bar is showing, absent or hidden, so nothing shifts.
- **Every summary box shows its length.** The running word or character count that step 1 shows now stands under the boxes of steps 2, 4 and 6 too.
- **One-line fields line up with the text boxes.** The dashboard's one-line fields keep the same room at their edges as its text boxes. The words in every field of a step now start at the same place.
- **Dialog text boxes fit their words.** The multi-line boxes in the plugin's dialogs grow and shrink with what they hold, instead of scrolling inside a fixed height.
- **Enhancement scope.** The **Scope** setting in the **File explorer** section is now called **Enhancement scope**, named like **Typography scope** and **Statistics scope**.
- **Typography has a section of its own.** The typography settings, from **Typography scope** down to the two background colors, used to sit at the end of the **Manuscript stream** section. They now have their own **Typography** section just above it, since they reach notes and the rest of the app as well as the stream.
- **Hide scrollbars.** The **Hide scrollbar** setting is now called **Hide scrollbars**, to match **Hide tooltips** beside it.
- **Turning off boundary protection asks first.** Switching off **Protect managed boundaries** now asks you to confirm, in the settings or with the **Toggle managed boundary protection** command. Turning it off leaves the section markers in every note open to edits. Turning it back on doesn't ask.
- **Clearer section markers.** Hovering a section marker now says plainly what it is and what to avoid, whether it's locked or unlocked. The right-click items that unlock and lock one note's markers now stand under a Snowflake Method heading and say they reach only that note. The unlock dialog says the markers lock again when you close the note, and the setting says it covers every note.
- **Quieter section markers.** A locked section marker now shows at a quarter of its strength, so it stays out of the way while you write. It comes back to full strength when you point at it, which also shows its warning, or when the caret is on its line. An unlocked marker always shows at full strength.
- **Open, everywhere.** Every button and menu item that opens a note now says **Open**, one word like **Edit** beside it. The freeform canvas, the sticky notes and the button under the step 4 and step 6 text boxes used to say Open note.
- **Foreshadowing buttons match the other tables.** On the Foreshadowing tab, **Edit** and **Delete** in the actions column are now the same size as the buttons in the character and scene tables. They used to stretch across the whole cell.
- **A slimmer foreshadowing table.** On the Foreshadowing tab, the name, related and position columns are narrower, and the description takes the room they gave up. The table now stays a table in a narrower pane before it turns into cards, and long words still fit without breaking.
- **No more dashes in the Foreshadowing table.** A thread that isn't in the manuscript yet, or has nothing related, used to show a dash in those cells. They're now left blank, as in the other tables.
- **The rail's scrollbar stands outside it.** When scrollbars are shown, the dashboard rail's scrollbar now sits just past its right edge, in the gap before the main area. The rail keeps the same padding with or without one, and its rows are never narrowed by it.
- **Matching circles in the rail.** The circle at the end of each rail row, for a step's progress or a count, now matches the number circle at its start. It's the same size and filled the same way, where it used to be a smaller outlined ring. A step's progress tints it green, blue or yellow, and a step that needs repair shows its warning sign on an orange one. The folded rail is a little wider to hold both.
- **The background color reaches the tabs and the lines.** The tabs above the manuscript stream and above a note that uses the typography now take the background color while their page is in front. Stacked tabs do too. Inside those pages, borders, buttons, fields and faint text take matching shades of the color. The line under the toolbar no longer shows white on a tinted page.
- **Typewriter scrolling centers the line.** The line you're writing now sits with its middle on the middle of the page, in the manuscript stream and in a note alike. In the stream it used to sit half a line lower.
- **The file explorer buttons stay together.** The plugin's four buttons still follow the file explorer's own buttons on one line when the sidebar is wide enough. When it isn't, all four move to a line of their own below, instead of splitting across two lines. On a phone or tablet, the one line was too long for the sidebar, so the buttons at each end were cut off. There the four now always have a line of their own, and every button shows.
- **One word for entities in Chinese.** The Chinese interface now calls them 实体 everywhere. The timeline's bound entity, the related entities in the foreshadowing dialog, and the messages about a name already in use said 对象 or 条目 before.

### Fixed

- **The manuscript stream keeps its place when its tab moves.** Dragging the stream's tab into another pane used to scroll it back to the top, and so did splitting it or moving it to a new window. It now stays where you were reading, and a split copy opens at the same place.
- **Code follows the background tint.** Code blocks, inline code and file embeds in the manuscript stream used to keep the theme's own background on a tinted page. They now take a slightly darker or lighter shade of the tint, and so do the generated field blocks in dressed notes. Without a tint, nothing changes.
- **Revision and foreshadowing cards no longer cover the text in a narrow pane.** When the pane is too narrow for a margin, the cards used to lie over the right edge of the prose. They are now held back, as the word milestones are, and come back as soon as the pane is wide enough. A jump from the Revision or Foreshadowing tab still brings the words on screen and flashes them. A proposal you are writing still opens its card over the edge, so you can finish it.
- **Tooltips show once.** Hovering a section marker in the editor, or a button on a revision or foreshadowing card, used to show two tooltips, the app's and then the browser's. Only the app's shows now, so the new setting hides it too. The full names shown on hover in the project list and the foreshadowing table use the app's tooltip as well.
- **Open fits its button.** With the actions column shown, the **Open** button on the rows of steps 5, 7 and 9 was too narrow. It cut its word off at both ends. It's now as wide as the word needs.
- **Tables stay inside their frame.** A table used to turn into cards only once the whole dashboard was narrow. In a pane wider than that but still too narrow for the table, it ran past the edge of its frame and hid its last columns. That happened most with the actions column shown and on the Foreshadowing tab. Now a table turns into cards as soon as its frame is too narrow for it, and back into a table when there's room again.
- **Card fields line up.** In a narrow pane, the last field of each card used to start a little to the left of the others when the actions column was hidden. On the Foreshadowing tab, the Position field also drew a stray line at its right edge. Every value in a card now starts at the same place.
- **The rail folds in place.** When you folded the dashboard's rail down to its numbers and icons, what was left shifted. The rows moved up a little, and the frame around the current step started further from its number. The button at the top and the arrow above each group sat a little to the left. Now folding only takes the words away, and everything else stays where it was.
- **The stream sets its lines as a note does.** With the column width left at Obsidian's, the manuscript stream's text was a little narrower than a note's. In a narrow pane, its side margins were smaller too. Both now match a note's, so a paragraph breaks into the same lines in the stream and in a note beside it.
- **Reduce animations stills the focus fades.** With **Reduce animations** on, focus mode still faded the page in and out, in the manuscript stream and across the app. The fades now happen at once.

## [0.24.0]

### Added

- **A tidy file explorer.** A new button at the top of Obsidian's file explorer hides the plugin's own files and folders. The system folder, the JSON records and the sticky notes are tucked away. It also drops the numbering prefixes, so `50_Manuscript` shows as Manuscript. Nothing is renamed on disk, and when you rename something, the box shows its real name. In the settings you can add more files and folders to hide.
- **Immersive mode.** A second button shows only the project you're working on. Every other row is hidden under a faint bar, and the other folders fold away. When you switch to another project's dashboard, workspace or manuscript, the view follows you. Turn it off and the folders go back to how you left them. It's on by default, and it can't be on at the same time as arrange mode.
- **Arrange mode.** A third button lets you drag files and folders into whatever order you like inside their folder. Each row also gets a handle with **Move up**, **Move down** and the other move actions. It's handy on a touch screen. Your order is saved in the plugin's settings and stays put through renames and moves. Press Escape or the button again when you're done. Outside arrange mode, dragging moves files as usual.
- **Word counts in the file explorer.** A fourth button shows the word count beside every note and folder. It uses the counting rule you picked for the statistics, and a folder adds up everything inside it, subfolders too. Notes the plugin makes, like templates and sticky notes, aren't counted, so the totals only show your own writing. You can turn the counts off for notes or for folders in the settings.
- **File explorer settings.** A new section right after General holds the settings for the four buttons. Choose whether they work in your Snowflake projects or the whole Vault, what the tidy view hides, and where word counts show. Each button also has a command, so you can run it from the command palette or give it a hotkey.
- **Hide scrollbar.** A new setting under General hides every scrollbar in every Obsidian window, and it's on by default. Scrolling still works the same with the mouse wheel, the trackpad or the keyboard. To bring the bars back, turn the setting off or use the new **Toggle scrollbars** command.
- **Ctrl+Enter in dialogs.** In any dialog that creates or saves, Ctrl+Enter, or Cmd+Enter on a Mac, clicks the main button. It works wherever the cursor is. That covers the forms for projects, characters, scenes, tasks, foreshadowing, timelines, beat sheets, freeform, kinds, categories, templates and highlight rules. Enter and Shift+Enter keep doing what they did, like starting a new line in a text box.

### Changed

- The last hint under the scene list in Step 8 now opens the **Visualization workspace**, so you can try the corkboard, freeform, timeline and beat sheet from there. It used to create an empty Obsidian Canvas.

## [0.23.0]

### Added

- **Export as Obsidian Canvas.** The freeform canvas, the timeline and the beat sheet each have a new button at the end of their toolbar. It writes the view you're looking at as an Obsidian Canvas file next to the workspace's own file: `732_Freeform/<view name>.canvas`, `733_Timeline/<view name>.canvas` or `734_Beat_Sheet/<sheet name>.canvas`. Notes become file cards and keep their colors. Frames, timelines and acts become groups. Typed text, sub-descriptions and beats become text cards. The toolbar's display switches, which hide the words, stack the scenes or reverse the order, change only the screen. The canvas always writes the words, puts the scenes beside them and keeps the stored order. Tasks, foreshadowing and revisions are not notes, so each becomes a text card that names it, and every line between cards is kept with its arrows and label. The canvas opens as soon as it's written. If a file of that name is already there and differs, you're asked before it's replaced. If it says the same, nothing is written and the canvas just opens. The plugin never reads the file back, so you can rearrange it in Canvas or delete it without touching the workspace.

### Changed

- The freeform toolbar's **Add view** button now wears a grid symbol, so only the canvas export beside it wears Obsidian's canvas symbol.

### Fixed

- A name that begins with a dot now loses the dot when it becomes a file name. Obsidian never shows a file named that way, so a note or a canvas with such a name could be written and never found again.

## [0.22.1]

### Fixed

- Every item in the freeform menus now shows a symbol in menus that Obsidian draws itself, as on Windows and Linux. The node menu's **Auto**, **Compact**, **Standard** and **Extended** items had no symbol, so their words came after an empty gap. **Snap to grid**, in the settings menu and the right-click menu, named a symbol that Obsidian doesn't have, so it showed none. **Snap to grid** and **Snap to objects** now use the same symbols as Obsidian's own Canvas.
- The progress status list on a card now shows each status in its own color. On Windows and Linux, the open list used to show every option in the color of the status already chosen. This applies to the cards in every tab of the visualization workspace, not only Freeform.

## [0.22.0]

### Added

- **The freeform canvas** is the last of the visualization workspace's four views, and the one with no grid at all. Each **view** is a blank canvas, and a project can have as many as you like. Pick one in the field at the start of the toolbar. Create views with **Add view**, and rename or delete them with the pencil. To open the canvas from the command palette, use **Open freeform workspace**. A project starts with a view named **Main**, which is saved the first time you place something on it.
- **Anything in the project as a card.** Characters, scenes, times, places, items, custom kinds, tasks, foreshadowing, revisions and sticky notes can all go on the canvas. Each shows as the card its own workspace draws, with its kind and color at the bottom. Double-click a card to open the note or record behind it. Beside them you can add **text** typed in place, **any file** of the project and **web links**. Pictures, video and sound show as themselves. A web link shows its address and fetches nothing. **Add node** lets you pick things by kind and name, and a strip of quick adds along the bottom has one for each kind. If you type a name into the form that no note has yet, the note is created on the spot.
- **Connections and frames.** Draw a line from one card to another to connect them. A line can have an arrow at neither end, at one end or at both. Its stroke can be solid, dashed, dotted or dash-dot, and you can put a label on it. A **frame** holds whatever you drop into it, and takes it along when you move the frame. A frame can have a color and a title. **Fit to contents** redraws a frame around what it holds.
- **The app's own gestures.** Drag to move and resize. The wheel pans, and the wheel with Ctrl or Cmd held zooms. Space or the middle button pans too. Dragging across empty canvas draws a selection box. Nodes snap to a dot grid and to each other. The controls in the corner zoom, fit and reset the view, and undo and redo every change. The minimap keeps the whole canvas in view, and the search finds a card by its words. Copy, cut, paste and duplicate work on cards as they do on text. Anything you can do with a gesture, you can also do another way. Use the arrow keys and **Size and position** to move and resize. Use **Connect to** and **Change start** or **Change end** for lines, **Move to frame** for frames, and the menus for the rest.
- **The views live in files of their own** under `732_Freeform`, one `freeform-view-<id>.json` for each view. A file holds where things are on the canvas and the text you type on it, never the words of your notes. Each file is read the same way as the timeline file. An entry that can't be read is set aside rather than dropped. A file from a newer version of the plugin is left as it is. A damaged file is kept, and a fresh one is started beside it. Deleting the last view leaves `freeform.json` next to where the views were. The project then opens with no views, rather than a fresh Main.
- **Search on the timeline and the beat sheet**. The search box is in the middle of their toolbars, and works as it does on the corkboard. Matches are counted, Enter steps through them, and everything else fades.
- **A tint on characters and worldbuilding notes**, chosen from the card's palette on the canvas. It's saved in the note under the same key a scene's color already uses.

### Changed

- The workspace's tab strip is complete. **Freeform**, between Corkboard and Timeline, used to read Planning stage….
- Every workspace toolbar has the same layout: the view field at the start, the search in the middle and the tools at the end. A toolbar too narrow for all of it scrolls rather than hiding anything.
- A new project is created with a `732_Freeform` folder. The health check offers to put it back, as it does for the other tool folders.

## [0.21.0]

### Added

- **The beat sheet** is the third of the visualization workspace's views. It asks what each scene is for in the shape of the story. A sheet is made of **acts**, with **beats** under them. Each act is numbered by its place, and has a label if you give it one. Each beat has a name and a description, kept in the sheet itself, since a beat has no note behind it. A project can have as many sheets as you like, and shows one at a time. You pick which one in the field at the start of the toolbar. On the toolbar, **Add beat sheet** creates a sheet and **Add act** creates an act. The pencil renames or deletes the sheet you're viewing. **Open beat sheet workspace** opens the tab from the command palette.
- **Templates** to start a sheet from. **Blank**, **Three Act**, **Kishōtenketsu**, **Story Circle**, **Save the Cat**, **Hero's Journey** and **Romancing the Beat** are built in. Each comes with its acts, its beats and a line on what every beat is there to do. They're written in the project's own language. Before you make a sheet, the form shows how many acts and beats your pick holds. **Export as template** in the toolbar saves the sheet you're viewing as a template of your own. It keeps the acts, the beats and their descriptions, and leaves out the sub-descriptions and the scenes. Saving a template under a name already in use replaces the older one. You delete your own templates from the same form.
- **Sub-descriptions and scenes under every beat**, exactly as under a time on a timeline. You write sub-descriptions a line at a time at the foot of a beat, and edit them in place. The **scene pool** beside the sheet holds every scene the sheet hasn't placed yet. A scene can have only one place on a sheet. Flat or stacked scenes, the eye that hides the sub-descriptions, and the two corner folds all work as they do on the timeline. The sheet also has a switch of its own that shows the last act first, without renumbering anything.
- **Every drag has a twin that is not a drag.** An act moves by its handle, or with Move up, Move down and **Insert act after**. A beat moves by its handle to any place in any act, even an empty one. It also moves with Move up and Move down, which cross an act's edge, and with **Move to act** and **Insert beat after**. A sub-description moves within its beat, or to another beat with **Move to beat**. A scene moves with **Move to sub-description**, or goes back to the pool with **Remove from this beat sheet**. If an action would lose words or placements, you're asked first and told what would go with it.
- **The beat sheets live in one file** under the project's visualization folder, `734_Beat_Sheet/beat-sheet.json`. The project's own templates are kept beside them. The file holds the scenes' ids, never their names. It's read the same way as the timeline file. An entry it can't read is set aside rather than dropped. A file from a newer version of the plugin is left as it is. A damaged file is kept, and a fresh one is started beside it.

### Changed

- In the workspace's tab strip, **Beat sheet** is now ready beside Corkboard and Timeline. Only Freeform still reads Planning stage….
- An empty scene pool now reads **Every scene is placed**, on a timeline and a beat sheet alike. It used to name the timeline.
- The health check treats every folder under `70_Tool` the same way. The three statistics folders used to be reported as damage when they were missing. That put a project made before them in the red, and stopped its steps from being reconciled. The six folders beside them were only offered as repairs. All nine are created with a new project, and put back by whatever writes into them. So all nine are now offered with a Repair button, and none of them marks the project. The entry reads **This project folder does not exist**. That's true of a folder that was removed, and of one that never existed. It used to say the folder had not been created yet.

### Fixed

- Words typed at the foot of a time that has since left the timeline are no longer refused with a message about the project. The message now says the time is gone, and the words are kept for you to copy.
- If saving a scene card on a timeline is refused while the plugin is unloading, its words now go to the console. A corkboard card already worked this way. Before, the timeline card opened a dialog that nothing owned.
- A timeline whose file couldn't be reached at the first read no longer stays empty until you reopen the tab. The failed read is forgotten, and the next one starts fresh.

## [0.20.3]

### Fixed

- The scene pool's top bar no longer shows how many scenes are left after a search or a filter. The two numbers had no room beside the field and the controls. So they stacked one above the other, and pushed the bar out of line with the toolbar beside it. The count above the cards still shows how many scenes are in the pool.
- A group's name is now trimmed to the width of the board it heads. Hovering over a trimmed name shows all of it. A linked chapter's name is wider than the scene pool, so it ran out over the cards and past the pool's edge.

## [0.20.2]

### Fixed

- The scene pool is now one scene card wide. A card there is as wide as it is on a timeline, so a scene neither grows nor shrinks as you drag it between them. The pool's search field, its name and its count all line up at the same two edges. So does the frame it shows when a scene comes back. The pool was widened in 0.20.1 to give that frame room. That left the top bar out of line with the name below it. The workspace again folds the time column and the pool at the window width it used before that.
- The pool's search field no longer shows what it searches inside the box, since there's no room for those words beside its controls. Hovering over it still tells you, and a screen reader still reads it out.

## [0.20.1]

### Fixed

- The input at the foot of each cell now waits until you need it. It used to show wherever no row was above it. Beside a single timeline, that's one invitation. Once timelines are side by side, the same invitation repeats through every empty cell. Each input now stays hidden until the pointer or the keyboard is in its own cell, or a drag is under way. It shows during a drag since you can drop a row or a scene on it. An input under rows already worked this way. Its wording still follows the rows above it. On a touch screen every input stays visible, as the other controls there do.
- The scene pool's mark for a scene coming back is now a rounded dashed frame with room of its own. It's drawn over a faint wash, in the accent color the lanes and their cells already use. It used to be an inset shadow, square at the corners and painted under the cards. The cards reach the board's sides, so down each side the frame only showed in the gaps between them. The pool is wider by the room the frame takes, so a card is as wide as it was. The workspace now folds the time column and the pool on its own at a window one rem wider than before.
- The gap between lanes is now set with the gap shorthand, not with the property for the inline axis alone. The community review's browser-support check reports that property as multicolumn. The two set the same gap, and the rows have no gap of their own, so nothing moves.

## [0.20.0]

### Added

- **The timeline** is the second of the visualization workspace's views. It asks when a scene happens, rather than what order it's read in. Each **timeline** is a column of its own, with a name. It's tied to a character or a worldbuilding note when it follows one. So a story can have one timeline for the world, and one for each person moving through it. A **view** decides which timelines appear side by side, and in what order. A project can have as many views as you have ways of reading the story. On the toolbar, **Add timeline** creates a timeline and **Add view** creates a view. A view's own form renames it and orders its timelines by their handles. It also adds and removes timelines, and deletes the view itself. **Open timeline workspace** opens the tab from the command palette.
- **One shared time column** runs down the left. It's drawn from the Time notes the project already has. Each time shows the main description written on its note, rather than a copy in the timeline. Every timeline crossing it meets those times on the same rows, so you can read two timelines against each other at a glance. A node on the axis marks each time a timeline actually reaches. Add a time to a timeline from the timeline's header, or from the plus in an empty cell. A time can be inserted before or after another, and ordered by dragging or from its menu. Removing a time removes the rows it holds. Clicking a description opens the Time note's own form at that field. A time whose note is gone shows as Missing time note, and can only be removed.
- **Sub-descriptions** are written a line at a time inside a cell, for what one timeline does at one time. The input at the end adds a line, and keeps the focus there for the next. An existing line is edited in place. Its menu moves it up or down, or to another time. The menu can also remove it, and asks first if it holds scenes. If a save is refused, the words it would have lost are kept at the foot of the cell. Where the row still exists, they're held for your next edit. Where it doesn't, they're shown for you to copy.
- **The scene pool** beside the lanes is the corkboard itself, in a single column. It holds every scene the active timeline hasn't placed yet, and has its own search, funnel, display and order. Drag a card from the pool onto a sub-description to place it, and drag it back to return it. A scene can have only one place on a timeline, so placing it again moves it rather than copying it. Every drag also has an action that isn't a drag: **Move to sub-description**, **Move to time**, **Move to position** and the ones next to them. So you can send a time, a row or a scene where it belongs from a menu alone.
- **Flat or stacked scenes**, set for each view. Flat lays every card out along the row. Stacked keeps one card in front, with a counter and arrows to step through the rest. A view opens flat with one timeline and stacked with several, until you set it otherwise. The toolbar can also hide the sub-descriptions to leave just the cards, and show the latest times first. It can fold the time column and the pool away into their corners too. A window too narrow to hold both folds them for you.
- **The timelines live in one file** under the project's visualization folder. It holds only identities: the ids of the scenes and the entities. Their names and descriptions are never in it, and stay on the notes they belong to. The file is read the same way as the task, foreshadowing and revision files. An entry it can't read is set aside rather than dropped. A file from a newer version of the plugin is left as it is. A damaged file is kept, and a fresh one is started beside it.

### Changed

- The workspace's tab strip now reads **Corkboard**, **Freeform**, **Timeline** and **Beat sheet**. Timeline has moved ahead of Beat sheet now that it's built, and **Plotline** has left the strip.
- Every scene card has a **grip** at its top center. It shows while the pointer is on the card or while the card is being dragged. A card that can't be dragged at all has no grip. The corkboard's cards have it too, since the corkboard, the timeline's lanes and the pool now share one card.

### Fixed

- If saving a scene is refused while the plugin is unloading, its words now go to the console. They're no longer gathered into a dialog that would outlive the workspace it belongs to. If the workspace is only closed, the dialog still appears as it did.
- Draft recovery no longer writes into a card that's gone. A card taken off the screen while its save was in progress is skipped. So is one whose scene has since been deleted. Neither is taken as a stand-in for the card that was actually edited.

## [0.19.0]

### Added

- **The visualization workspace** is a tab of its own, with one family of views over the scenes you plan in steps 8 and 9. **Corkboard** is the first of them. **Freeform**, **Beat sheet**, **Timeline** and **Plotline** are beside it in the strip, and each reads Planning stage… until its turn comes. Open it from the link row at the foot of the dashboard's Creation tools, or from the orbit icon in the ribbon. You can also use **Open visualization workspace** or **Open corkboard workspace** in the command palette. It follows the current project, the way the statistics and sticky note views do. A strip tab opened with Cmd or Ctrl held appears beside the others, rather than replacing them.
- **The corkboard** lays every scene out as a card in narrative order, numbered from one. The card is where you work, rather than something to click through on the way to a form. Edit the name in place. An empty name is refused, and so is one another scene already uses. The point of view and the progress status are dropdowns. A point of view whose note is gone stays as a choice of its own, rather than being quietly dropped. The conflict is a text box, saved when you leave it or press Mod+Enter. A swatch tints the card in one of the eight macaron colors the sticky notes use, or in none. Every save goes through one queue, so two edits made at the same moment both land. After each save, a card takes the version that save returns, not the one it was drawn from.
- **Order is what the board is for.** While the board is in plain order, dragging a card moves the scene, and only the ranks around it are rewritten. A **+** between two cards inserts a scene at exactly that point, and **Add scene** puts one at the end. The card's menu has Move up, Move down, **Move to position** and **Move after**, to do the same without a mouse. The direction button shows the whole board in **Reversed order**. There, moving a scene up moves it later in the story. Searching, filtering or grouping hides the actions that move a scene relative to its neighbors. The ones that name a target stay.
- **Search, filter and group the board.** The search box narrows the board to a name. The funnel narrows it by progress, category, point of view, time, location, cast, color or linked manuscript. **Display** sets the cards to Compact, Standard or Extended. It also groups them by any of those same eight fields, with a heading over each group. Every card keeps its narrative number. The card size, the grouping and the direction are remembered for each project across restarts. Only the cards in view are drawn, so a board of three thousand scenes scrolls just as a board of five does.
- **Two fields for every scene**: **Color** and **Linked manuscript**. The color is stored as `snowflake-color`. The links are stored as `snowflake-linked-manuscript`, exactly as you spell them, with subpaths and aliases kept. Both join the scene form after Events, and both can narrow the scene table and the board from the funnel. A card lists the chapters its scene belongs to, and each one opens the chapter it names. When a link would take you somewhere worth going, the form's button offers **Save scene and open {name}**.
- **A scene range in the funnel**, from a smallest to a largest scene number. It narrows the table and the board to one stretch of the story. The actions that move a scene relative to its neighbors stay where they are. **Insert scene before** joins the existing action that inserts a scene after a row.
- **Unsaved scene text is kept** when a card's save is refused. It's gathered into a dialog you can copy from, rather than dropped when the board closes.
- Two sidebar commands now name the sidebar they open: **Open sticky note sidebar** and **Open writing session sidebar**.

### Fixed

- An edit to a member now lands in the project whose dashboard opened it, whichever project became current while its dialog was open. This covers renaming or deleting a category, adding a category path and saving a custom field template. It also covers editing a character, a scene or a worldbuilding note, and the dialogs behind Move to position and Move after. Each now keeps the project it was opened from. Before this, clicking into another project while one of them was open sent the save to that project instead. Where that project had a note of the same name, this happened silently.
- The plugin now refuses to save a note whose managed section markers are damaged, rather than writing over it. This applies to characters, scenes and worldbuilding notes alike. Saving one used to write a fresh heading and markers below the old ones. That left your prose stranded outside any managed section, and the health issue went with it. So the checker then reported the project as healthy. The health report no longer offers **Edit** for such a note either, and offers **Open** instead.
- The scene table's time, location and category filters are now cleared when the note behind the chosen answer is renamed or deleted. The point of view and cast filters already worked this way. A stale answer used to leave an empty table, under a funnel row that looked as if nothing had been asked.
- The project switcher's damage mark now agrees with the health checker. A record line the checker calls informational no longer raises the mark. A damaged worldbuilding note, which the mark used to miss entirely, now raises it.

## [0.18.1]

### Added

- A button at the top of the dashboard's rail folds the rail down to its marks, however wide the pane is. A pane too narrow for the step names already folded the rail on its own. Now you can fold it at any width. The words go, and the marks and their counts stay. The same button opens the rail out again. Each dashboard remembers its own choice across restarts. **Toggle the dashboard rail** does the same from the command palette. It's only offered where there's room for the words to come back.
- A sticky note's float button now closes an open panel as well as opening one. Click it on the dashboard's card or the sidebar's compact card while the note is already floating in that window. That closes the panel, and every card showing the note updates to match.

### Fixed

- A four-digit count now stays inside its circle rather than spilling past it, wherever a circle is drawn. That covers the rail's kinds and vocabularies, and the entity tracking folds. It also covers the task board's columns, derived cards and archive, and the archives of the sticky notes and the project manager. Before, only the rail's own counts shrank at all, and only at a size that three digits had already outgrown.
- The reading in the middle of the writing stages ring now stays inside the ring's hole. A focus time of a hundred hours or more runs to nine or ten characters. It now shrinks by just enough to stay clear of the ring.

## [0.18.0]

### Added

- **Tasks** is the last of the four Task management tabs. It's a board of six columns: To do, In progress, Blocked, In review, Done and Cancelled. Your own tasks are cards you write. Each has a title no other task uses, a description, a priority from Low to Urgent and a due date. It also lists the characters, scenes and worldbuilding notes it's about. Each of those is tracked by its identity rather than its title, so renaming a note never loses the link. **Add task** on the tab and **New task** in the command palette open the form. Drag a card within its column to reorder it, or into another column to change its status. Its menu has **Edit**, a move to any other column for when a drag won't do, **Archive** and **Delete**. An urgent task has a stripe down its edge. A due date already past turns red, as a look rather than a status. A task in Done or Cancelled is never overdue. The plugin fills in the rest of the board itself. These cards are worked out fresh on every read, and never written into the file. Your daily, weekly and monthly writing goals get cards that move from To do through In progress to Done as the words land. Foreshadowing threads still under way get cards, and so do occurrences whose chapter no longer matches them. So do revisions still open, and revisions whose words have changed underneath them. The same goes for mentions no single entity can claim, the sensitive words you've listed, and sticky notes waiting to be read. Each of these cards goes in the column its count puts it in. It opens the tab it was counted from, narrowed to what it counted. It goes away when there's nothing left to count. **Toggle derived tasks on the task board** hides them all. The bar above the board searches every card, and narrows the columns by kind, by priority and by due date. **Archived** is a folded section underneath, with a search and a funnel of its own. Every card in it has **Restore** and **Delete**, and you can empty the whole section after a confirmation. Your own tasks live in one file under the project's task management folder. It's beside the revisions and the foreshadowing, and read by the same rules. The board keeps up with your writing as it happens. A word counted, a foreshadowing resolved, a revision accepted, a note archived or midnight starting a new day all reach it without a refresh.
- The **Revision** tab has a funnel beside its search. It narrows the table to one type of proposal, whether replace, insert or delete, or to the conflicts alone. A conflicting row's chapter name is now a link, just as on a row without a conflict. There's no passage left to flash, so the link opens the chapter the words were lost in. It also lights up the card pinned at the top of its margin.

### Changed

- The Chinese interface no longer uses 未解决 or 待定 where it can say what actually happened. A mention that several entities could match is now 有歧义的提及. A foreshadowing occurrence whose marked words are gone is 锚点失效, and is put back with 重新锚定锚点失效的伏笔落点. A revision whose words changed underneath was already 冲突, and stays so. Both tables label the funnel row 锚点. English is unchanged.

## [0.17.0]

### Added

- **Foreshadowing** follows one thread from its plant to its payoff. Click into a chapter of the manuscript stream and select the words that plant the thread. Then choose **Create foreshadowing** from the right-click menu, and the selection becomes the thread's first occurrence. Later passages join the same thread through **Add to existing foreshadowing**. Each is marked as a plant, a reinforcement or the payoff. The thread itself is planned, active, resolved or abandoned. A thread has a name no other thread uses, and a description. It also lists the characters, scenes and worldbuilding notes it's about. Each is tracked by its identity rather than its title, so renaming a note never loses the link. Every occurrence is marked in the prose, and has a card in the margin the revisions already use. The card shows its role, the thread's status, name and description, the marked words and a note of your own. **Open**, **Edit** and **Delete** are at the bottom. Arrows on the card step from one occurrence to the next through the whole manuscript. An occurrence follows its words as you write above and around them, and when a chapter is split or merged. If you rewrite the words directly, the occurrence becomes unresolved rather than lost. **Relink to unresolved foreshadowing** then puts it back on the passage that replaced them. The **Foreshadowing** tab of Task management gives every occurrence a row. You can search it by name, and narrow it by status, by role or to the unresolved alone. Its position column jumps to where the words are. The threads live in one shared file under the project's task management folder. It's beside the revisions, and read by the same rules. **Add foreshadowing** opens the form from the command palette.
- **Sticky notes** are short Markdown files for what doesn't belong in a record: an idea, a reminder or a question to come back to. **New sticky note** in the command palette, the sticker in the ribbon and **Add sticky note** on the dashboard each create one. The new note opens, ready to write in. A note has two faces. Click its prose to write in it with the plugin's own editor, and press Escape to read it back as rendered Markdown. One file shows three ways at once. It's a card in the **Sticky notes** tab of Task management, and a compact card in a sidebar of its own. It's also a floating panel over the workspace. Only one of them can be written in at a time. If you start writing in another, the note moves over to it, with what you typed already saved. You can drag a floating panel by its header, resize it from any edge and pin it in place. It can also thin out to let the page show through. Its position, its size, whether it's pinned, how transparent it is and which face it shows are remembered on that device. They're never written into the note. Focus mode never fades a panel, not even in solo. Moving to another project puts the old project's panels away and brings back the new one's. Eight colors tell the notes apart. On every board you can search their words, filter by color and sort them by age. **Archive** moves a note into a folded section under the dashboard's board, and closes all of its panels. There it can be read, restored or deleted. You can also empty the whole section at once, after a confirmation. Each note is its own file under the project's task management folder. The health check reads it as it reads every other managed note. **Open sticky notes** opens the sidebar from the command palette.

### Changed

- The **Foreshadowing** and **Sticky notes** tabs of Task management now hold what 0.15.0 named them for. That leaves **Tasks** as the only one still in the planning stage.

### Fixed

- A revision card with its form open keeps what you typed through every refresh of the margin. It stays in place for its record, even once the chapter no longer matches its words. It shows the new text the moment a save lands, rather than the old text until the next read. Its two faces are placed afresh when it switches between them, so the taller one no longer covers the cards below.
- Splitting a chapter now moves the revisions that go to the new note before it levels the ones that stay. Leveling first could re-anchor a revision in the tail onto the head's copy of the same words. That happened wherever one phrase appeared in both halves.
- When one entity's name is written inside another's, they're now marked in the right order, with the containing name first. An unrelated mention earlier in the same line could take the place the containing name needed. The name inside it was then drawn over the top.
- Clicking into a chapter to write in it puts the line you clicked back where it was. It's measured from the top of that row, rather than from the height of the pointer within it.
- The dashboard no longer takes the cursor out of what you're typing in it when it refreshes. That holds whether the refresh came from a writing record landing or the health verdict changing. Whatever had the focus and is still on the page gets it back.
- A card you jump to from a table keeps its highlight while the pointer rests on it. A conflicting revision's own frame was the more specific rule, and took the color back.

## [0.16.0]

### Added

- **Word milestones** mark the running count in the margin. Beside the line that reaches each interval, a small label gives the count reached there. The interval is five hundred words by default, and the count uses the same rule as the status bar. **Milestone mode** counts across the whole manuscript in reading order, or starts again at every chapter. The labels follow the writing. As a chapter grows, its marks move. When counting across the whole manuscript, the marks of every chapter after it move too. **Show word milestones** turns them on. A pane too narrow for the labels holds them back rather than drawing them over the prose.
- **Automatic chapter numbers**: a new chapter is numbered from the one before it. **Numbering style** offers Chinese numerals (第一章), Chinese with Arabic numerals (第 1 章) and English (Chapter 1). It also takes rules of your own, written in a simplified format such as `第{nnnn}章` or `Chapter {n}:`, or as a regular expression. One rule runs at a time. With a style on, the naming form has two fields: the number, already filled in, and the name you came to type. When numbered chapters follow, it also has a switch that moves each of them up by one. Merging a numbered chapter into the one before it offers the reverse. The chapters after it move down by one, so the count closes over the gap. The renames are settled before anything is written, and refused as a whole if a name is taken. A chapter whose heading you rewrote keeps that heading. A chapter the rule doesn't read stays where it is. A number keeps the spelling its title already has, so `第十章` becomes `第十一章` and `Chapter 0009` becomes `Chapter 0010`.
- **Plain-text export** writes the manuscript out with every Markdown and Obsidian mark removed. Headings become their words, and links their text. Comments and block ids are gone, and HTML entities become the characters they stand for. The export button in the stream's toolbar writes the whole book. It can be one file, with a blank line, a line of dashes or three asterisks between chapters. Or it can be one file per chapter, in a folder numbered in reading order. Every chapter's header has a button that exports the chapter alone, and another that copies it to the clipboard as the same text. Each line of prose is a paragraph. The **Export** settings decide whether it's indented or stripped of its indent, and whether blank lines between paragraphs are kept or dropped. The indent is two ideographic spaces in a Chinese project and two em spaces otherwise, unless you typed one yourself. Files go to `Snowflake Export` beside the projects, unless **Export folder** names another. They never go inside a project. They end in `.txt` or `.md`, with the same text inside either way. A file already there is written over only after you agree. Unsaved typing is saved first. Three commands do the same from the command palette.

### Changed

- The focus mode slider has a reset button like the other sliders. The settings page keeps its controls to one width. A number box and a folder field are the same width. A long description wraps rather than squeezing its control. A row with only a name sits level with its control.

## [0.15.0]

### Added

- **Revisions** are changes proposed beside the manuscript before they're made. Click into a chapter, select the words in question and choose **Create revision** from the right-click menu. The selection becomes a replacement, or a deletion if you leave the proposed text empty. With just a cursor and nothing selected, you get an insertion at that point. The words a proposal would take out are struck through in place. An insertion is marked by a bar where it goes. But the chapter itself doesn't change, and nothing is counted, analyzed or tracked until the proposal is accepted. Each proposal is a card in the margin to the right of the chapter. It holds the type, the original text, the proposed text and a comment. **Accept** writes the change into the chapter as your own edit, so you can undo it and it counts as writing. **Reject** removes the proposal and leaves the text as it was. **Edit** changes the proposed text or the comment. A deletion you give words to becomes a replacement again. The arrows on a card step from one proposal to the next through the whole manuscript. A proposal follows its words as you write above and around them, and when a chapter is split or merged. If you change a proposal's words directly, it shows as a conflict, to be discarded rather than applied. Two proposals can't cover the same words. The proposals live in one shared file under the project's task management folder. The file travels with the vault. If it won't parse, it's set aside rather than read. If a newer version of the plugin wrote it, it's left alone.
- **Task management** is a new dashboard pane for the work around the writing. Its **Revision** tab lists every open proposal with its type, original text, proposed text, comment and place. You can search by any of them. Clicking the place jumps to where the proposal is in the manuscript. A conflicting proposal shows its conflict there, with a discard button. The **Tasks**, **Foreshadowing** and **Sticky notes** tabs are named ahead of what they'll hold.
- The health check now knows about a folder the plugin only creates once it has something to put there. The revisions folder in a project made before this version is one example. The health check offers to create it now, as advice, rather than reporting the project as damaged.

### Changed

- The ignore rules written while tracking entities now live in the entity tracking folder. The prose statistics cache now lives in the prose analysis folder. Each is beside the tab that shows it. A file left where an older version kept it is still read there. It moves to its new place the first time it's written, and the health check offers to move it for you.

### Fixed

- A chapter opened for editing is laid out in full from its first frame. CodeMirror lays out only the visible stretch, and estimates the rest from lines of Latin letters. So a Chinese chapter collapsed to a fraction of its height, and grew back in waves as you scrolled. Lines you never scrolled near kept the wrong height for good.
- Closing the manuscript stream now closes every editor with it. An editor the cleanup missed kept listening to the window, and logged a layout error on every resize until the window closed.
- A chapter's length in prose analysis is now counted the same way as in the status bar. That's words or CJK characters, with headings treated as you've set. So a chapter has the same length wherever it's shown, and the dialogue share is worked out against that same length.
- Two lines of speech with narration between them now count as two pieces of dialogue. They used to close into one word across the gap, which left the dialogue share short. The share can also no longer exceed the whole.

## [0.14.0]

### Added

- **Entity tracking** follows the cast through the draft. It finds every character, scene, time, location, item and kind of your own that the manuscript names. It doesn't matter whether you wrote it as a link or as plain text. The **Entity tracking** tab in Data statistics gives each one a row. The row shows how often it's mentioned, and how many of those mentions are already links. It also shows the first and last chapter to name it, and a distribution that reads the whole book as one line. Open a row to see every mention, grouped by chapter with the sentence around it. Choose one to jump to that spot in the manuscript. In the stream itself, a mention is marked in place. Right-click a plain name to turn it into a link, or to leave it alone just here, in this chapter, or anywhere it appears. **Highlight mentions** sets whether to mark the first mention of each member, only the mentions not yet written as links, or all of them. Entities stay unmarked until you choose one.
- **Prose analysis** reads the draft back as prose. The top of the tab shows total reading time, reading time per chapter, sentences per chapter and words per sentence. It also shows the share of the writing that is dialogue. Under them, every chapter has a row of its own, which you can search by title and narrow by length. **Word frequency** counts and ranks the words themselves, with a word cloud of the ones you lean on. Stopwords and the names of your own members stay out of the count until you ask for them. Chinese is read as words rather than as single characters. **Reading speed, words per minute** and **Reading speed, CJK characters per minute** set the speed the reading times assume. **Custom stopwords** adds your own to the built-in lists.
- **Sensitive words** are the terms you'd rather catch early. List them under **Custom sensitive words**, one per line. They're marked in the manuscript, and counted in entity tracking beside the members. A term written in Latin letters is found in lower case, capitalized and in capitals alike.
- **Dialogue** is told apart from narration by the quote marks around it. Curly quotes, straight quotes, corner brackets and white corner brackets each have their own switch. Dialogue is counted per chapter and across the whole manuscript. **Show dialogue** either marks the quoted stretches or fades everything around them.
- **Custom highlight rules** mark your own patterns in the manuscript. A rule is literal text or a regular expression, and holds as many patterns as you like. It's drawn in the color and decoration you choose. The rules only change how the text looks. They're never counted and never written into your notes. **Toggle custom highlights** turns the whole set off and on from the command palette.

### Changed

- The settings page is now folded into card sections, each opening to show what it holds. The four families of highlighting are set together behind one menu, rather than scattered down the page.
- The custom field pane now has a frame of its own, and scrolls inside it. It ends with a tail line, as the other rail panes do.

### Fixed

- Clicking prose that contains a link now puts the cursor in the words you clicked. The spot used to be looked up in the text as written. So every link before the click pushed the cursor further off, by the length of the address it hides.
- Table headers now stay aligned with their bodies after the system switches between light and dark mode. The scrollbar width the layout reserves was measured once and never checked again.
- A manuscript stream or dashboard hidden behind another tab now refreshes when it comes back into view. It no longer shows what it held when it was covered.

## [0.13.1]

### Changed

- The first line of a paragraph is now indented by a blank box as wide as the indent. It no longer uses the CSS property made for the job. The community review's browser-support check flags that property for keywords no manuscript uses. Measured against the property at the manuscript's own settings, both methods put every character in the same place. They also break lines in the same places and leave the same flush right edge. With no indent set, no line moves.
- The wikilink popup now draws its own group headings. It no longer styles whichever element the CodeMirror underneath would have drawn them as. They look exactly as they did, and they'll keep looking that way when that element changes again.

## [0.13.0]

### Added

- **Manuscript typography**, so you can set up the page yourself. You choose the font family, font size, line height, content width, paragraph spacing, first-line indent, text alignment and automatic hyphenation. You also get a background tint for light and dark mode, and grid lines to write along. Reading and writing share one set of measurements, so a chapter is laid out the same whether you're reading it or writing in it. Any measurement you leave at the theme's value keeps following the theme. The **Typography** button in the manuscript toolbar opens the same controls right over the page. That way you see each change where it lands, not in a settings window somewhere else. Your reading position holds while the page changes shape under it. Each mode has four tints plus a custom color. In light mode they're Sage green, Parchment beige, Mist blue and Mist pink. In dark mode they're Midnight blue, Slate gray, Plum purple and Indigo blue.
- **Writing in the manuscript**, with the tools prose needs. A toolbar over the stream has undo and redo, heading levels one through six, bold, italic, strikethrough, underline and highlight. Press Cmd or Ctrl with B for bold, or with I for italic. Typing `[[` suggests the project's own members: characters, scenes, times, locations, items and every kind of your own. Each one appears under the heading of its group. An alias is listed under the name it belongs to, so you can still tell apart two members who share one. Brackets, quotes and Markdown emphasis markers close themselves as you type them, in full width as well as half width. Enter puts in the blank line a Markdown paragraph needs, and Shift+Enter still gives a plain line break. This only happens in prose, so lists, quotes, tables and code keep the Enter they expect. **Auto-pair brackets and quotes**, **Auto-pair Markdown syntax** and **Enter starts a new paragraph** each turn off their own part of this.

### Changed

- The space between paragraphs is now measured in lines, and it's set to one line. Nothing changes in the editor, since a blank line there was always one line high. The reading view grows to match it. For a manuscript left at the theme's own spacing, that's a wider gap than before. **Paragraph spacing** sets it anywhere from a quarter of a line to three lines, on the page and in the editor alike.
- Manuscript prose is justified unless you choose otherwise. **Text alignment** also offers left alignment. **Automatic hyphenation** is off by default. It breaks long words at line ends, using the browser's dictionary for the project's language. An existing manuscript that has never had its alignment set will show as justified after you upgrade.

### Fixed

- Pressing Enter on the blank line under a table now starts a paragraph instead of a soft break. The line that ended the table was read as one of its rows, so whatever you wrote there ended up stuck to the paragraph below it.
- A formatting command puts in a pair of markers. Typing a space between them no longer takes the closing marker with it. Bold or italic turned on with nothing selected used to last only until the next keystroke. A space would then take it apart.
- A chapter now opens with its typography in place. Clicking deep into a long chapter used to show its lines unaligned and unindented for a moment, until the page's own typography caught up.
- Text kept after a save conflict is now actually written. When a note had changed elsewhere, the notice promised that your words here were kept. But writing them was left to a timer. That timer never fired if the chapter left the loaded window first.
- Your reading position holds when a chapter goes back to prose, and while the typography changes under it. Leaving an editor when you were a page into a chapter used to carry you a long way off. That's because what was held was the chapter's own top, not the words in front of you.
- Cmd or Ctrl with B, I and E now act on the manuscript only while the caret is in it. Pressed while a slider or field in the typography popover had focus, they used to reach the chapter behind the panel.
- Table headers line up with their table bodies, and a dialog's fields line up with its header and footer. The layout reserves room for the scrollbar. Its width was measured before there was a window to measure it in, and never again, so it stayed at zero.
- The character and scene forms that the command palette opens are now the dashboard's own, with every field they have there. They no longer move the page to a step nobody asked for.
- A picker's arrow keys move through its list from the moment it opens. Its create row is styled like the rest of the list. A font your computer can't display is marked as missing instead of being offered.
- The wikilink popup's group headings are styled like every other list's headings. A link's kind is separated from its name by a character that no name can contain.
- Only one editor is open at a time, and it reads from the project the page is actually showing.
- A typography slider updates the page as it moves, and writes the file once it comes to rest. It no longer writes on every step of the drag.
- Letter case in a name is handled the same way, whatever locale your computer runs in.
- Code fences, tables and blocks nested inside other blocks are read the way the page reads them. That holds both for what counts as writing and for what Enter does.

## [0.12.0]

### Added

- Writing counts without a timer. Words you write while no session is running are recorded on the day you wrote them. So a morning spent in the manuscript belongs to that day, whether or not you started a session for it. Each day's count is kept per project and per device, in a file of its own beside the session records. It's included in today's words, the recent trend, the annual contribution, the calendar, and the daily, weekly and monthly goals. Focus, idle and total time, the session count, pace, the hours of the day and the writing stages still come only from sessions. That's because a day of writing with no timer behind it has no time to report. **Track writing count outside sessions** decides whether any of this is recorded, and there's a command of the same name. Turning it off stops the recording, not the archive, so the days already recorded are still read.
- Words you write while a session is paused, or during a pomodoro break, are recorded the same way. The timer stays frozen, and the session still reports no time for them. So pausing to think, or letting a break run on, no longer leaves that writing uncounted.

### Changed

- Whether a change counts as writing now depends on where it came from, not on which part of a note it landed in. Text you type into a form, a dashboard panel or a rendered field block is counted when it's saved. That means a character's motivation counts the same as a paragraph of the manuscript. A note rewritten by the plugin itself, by a migration, by a repair or by sync only sets a new baseline. That rewrite isn't credited to anyone, which keeps another device's writing out of this device's day. The note totals on display are unchanged, and they still leave out blocks the plugin wrote.

## [0.11.0]

### Added

- The status bar counts the writing in front of you. That's the note you're writing, the text you've selected, or the marked section your caret is in. It counts what the page shows, not the Markdown underneath. So syntax, blocks the plugin wrote and the note's own title stay out of the number. Its tooltip breaks the total into words, characters with and without spaces, non-Asian words and Asian characters. **Word count rule** chooses whose counting method to follow: MS Word, Jinjiang or Qidian. **Count headings** decides whether heading lines count as writing. **Count project words** reports the count for the whole project and for the manuscript alone.
- Writing sessions, timed three ways. A session runs as a stopwatch, as a countdown, or as a pomodoro that alternates work with breaks. You start it from the status bar or the command palette, or it starts by itself when focus mode opens. A session splits its time into focus, idle and paused time. Every number comes from timestamps, not from how many timer ticks happened to fire. So a laptop closed for two hours is classified exactly like two hours watched second by second. Words are credited note by note, against the count each note had when the session began. Whatever changes while a session is paused sets a new baseline, and isn't credited to the session.
- **Data statistics**, a dashboard pane that shows a project in numbers. Its **Writing sessions** tab opens with the day's goal, the focus timer and today's summary. Further down, it looks back over time. There's a recent trend over 7 to 180 days, a year of shaded days and a calendar. There are also weekly and monthly goals, which scale with the number of days in each period. You can see the hours of the day your writing actually happened in. You can also see how the time was split between planning, drafting, revision and proofreading. Every figure covers one project, in the scope you choose: the whole project or the manuscript alone. The daily goal keeps a scope of its own, so changing what the charts show never moves the goalposts.
- **Open writing statistics** shows a sidebar with the day's goal, timer and summary. It keeps the numbers beside your writing instead of under it. Eight more commands start a session with any of the three timers, pause or stop the one that's running, and switch the scope the figures cover.
- Eleven settings under **Writing sessions**. They range from the count rule and the timer a new session starts with, to how long a silence lasts before focus turns to idle. They also cover a daily goal for the project and another for the manuscript, the day a week begins on, and how dates are written.
- Sessions are stored in the project itself, in one JSON file per month for each device, under `70_Tool/71_Data_Statistics/711_Writing_Session`. Two installations never write the same file, so sync has nothing to merge. A session cut short by a crash or by quitting is finished and filed the next time the plugin loads.

### Changed

- The length hint under the one-sentence summary now follows the **Word count rule**, and says whether it's counting words or characters. The number under the field and the number in the status bar are worked out the same way.

## [0.10.0]

### Added

- Projects can be archived. **Archive project** in the project manager's row menu moves the whole folder into `Snowflake Archive`. That folder is next to your projects, not inside one of them. The manager gets an **Archive** section at the bottom of its list, showing what's in that folder. Nothing in your notes changes and no link is left broken, because everything a project refers to moves inside its own folder. Restore brings a project back where it came from. If its old name has been taken since, it gets a free one. Moving a folder in or out with the file explorer does the same thing. So the archive is just a place, not a special mechanism.
- Worldbuilding and the vocabularies now work from the command palette. **Add worldbuilding note** and **Open worldbuilding base** first ask which kind you mean. Then they do for that kind what the character and scene commands have always done for those two, custom kinds included. **Create worldbuilding kind** opens the dialog that adds a kind. **Add category**, **Add world status** and **Add relationship** each ask which kind the entry belongs to, then add it there. The commands ask for the kind instead of using a fixed one. That's because a project's kinds are its own, and you can create and delete them while it's open.
- Freeform mode, as a setting and as the command **Toggle freeform mode**. When it's on, the dashboard puts away the ten steps and their progress, and keeps the places you write in. Characters and scenes join the worldbuilding list in the rail, each with its own icon and count. Their panes drop the step number, the status and the hints, and read as plain lists of notes. Turning it off brings the method back exactly as it was, because the mode only changes what's drawn. While the steps are put away, the **Open manuscript stream** command still opens the manuscript stream.

### Changed

- A long member form keeps its title and its buttons within reach. The dialog no longer scrolls as a whole. The title row and the progress status stay at the top, and the Cancel and Create buttons stay at the bottom. Only the fields between them move. The scrollbar runs in the dialog's own margin, so the fields still end at the same edge as the title above and the buttons below.
- The definition tree and the custom field tables now call their menu action **Open** instead of Open note, as every member row already did.

### Fixed

- A form dialog too tall for the window can be scrolled again. The project and rename dialogs had kept a style rule that stopped their fields from shrinking. In a short window, that left the last fields and the buttons under them out of reach, with no scrollbar to be found.
- A focused field shows its full focus ring. The dialog's scrolling area used to clip the side of the ring nearest the fields' own edge.
- Changing the project root while the manager is open now reloads the archive too. It used to keep showing the previous root's archived projects. Restoring one of those rows would have moved that project into the new root.
- The plugin now notices a project you drag into or out of `Snowflake Archive` by hand. Dragging one out used to leave it missing from every list until something unrelated woke the plugin up. Dragging one in left an open manuscript tab writing into a project that was no longer there.
- Archiving or restoring from the manager no longer redraws the lists from a reading of the vault taken before the folder moved. That could show a project as both archived and active at once.
- In the vocabulary trees and the custom field tables, the count above a list of rows now lines up with the row menus below it.

## [0.9.0]

### Added

- Custom fields on any member note. A field is a title plus whatever you write under it. You add and reorder fields as cards in the member's form, and they're kept in their own section of the note. The plugin never writes into them and doesn't read them for anything else. That leaves them free to hold whatever your story needs that the built-in fields don't cover.
- Worldbuilding kinds of your own. Every project starts with three: time, location and item. From the rail you can add up to thirty-two more. A kind could be a faction, a language, a piece of technology, or whatever else your story keeps track of. Each kind you add gets its own folder, rail pane, table, Bases view and three vocabularies. It also gets a Lucide icon you choose by name, and a sentence saying what it's for. Renaming one moves its folder and rewrites every link into it. Deleting one tells you what it will cost before anything is removed.
- Custom field templates, one folder per kind. A template is a note that holds a set of fields. It's kept in a fourth folder beside the kind's three vocabularies. The new **Custom field** pane in the rail lists the templates for each kind, so you can add, edit and delete them. Any member form can export the fields you just typed as a template. If that would replace a template with the same name, it tells you first. The template you choose in a form becomes that kind's default. A new note of that kind then opens with those fields already in place. A note that already has fields keeps them, and only gains the ones it was missing.

### Changed

- Notes now use schema 3. The blue **Older project format** notice and its **Update** button bring earlier notes up to date in one pass, as they always have.
- A relationship record now names the note it's with. The form won't save one without a target. It marks the card in question, so you can find it in a long form. Records written before this rule are read and shown exactly as they were. The form asks for the missing target the next time that note is saved.
- You now write a record's value in a field that wraps and can be dragged taller. It's the same field a custom field's content uses. A record is one line in the note, so any line breaks you type are read back as spaces when it's saved.

## [0.8.1]

### Changed

- After a search that found nothing, a line closes off the vocabulary browser. That line now takes its style from a class the plugin puts on the browser. It no longer uses a selector that checks what the browser contains. Nothing looks or behaves differently. The `:has()` selector this replaces is the kind the plugin review warns about, because the browser re-checks it broadly as the page changes.

## [0.8.0]

### Added

- Worldbuilding notes: time, location and item join characters and scenes as members of a project. Each kind has its own folder, its own table in the dashboard's new rail group and its own Bases view. The form is the same one every other member uses. An entity has aliases, categories, a progress status and a description. Its note reads like any other: properties at the top, a generated overview in the body, and your prose below.
- World status and relationships, written as record lines on any member. Each line has a label from a vocabulary, linked terms for who, where and when, and free text after them. You edit them as cards in the member form. The pickers there create anything that doesn't exist yet. The lines are stored as ordinary Markdown callouts, which read the same with the plugin off.
- Three vocabularies for every kind, built up as folder trees: categories, world statuses and relationships. Every entry is a folder holding a note named after it. So links to entries resolve like any other link, and the graph shows each entry under its own name. Three rail panes let you browse the vocabularies across all five kinds. You can fold and search the trees, and read one entry beside them along with everything that uses it. You can also add children, rename an entry with every reference rewritten, and delete one after being told what it will cost.
- A character's role is now one of its categories. Major, Supporting and Minor are set up for you in the project's language. Deeper entries are yours to shape, so elves can go under Race/Elf and houses under Houses/Major. An entry deeper in the tree that only shares a role's name is never read as the role. The character base groups by the role link.
- A scene's time and place are now notes instead of plain words. You pick them the way you pick its cast, and you can create them from the field when they don't exist yet.
- The health check follows every note a project refers to. It reports a vocabulary entry whose note is gone, and a link to an entry that isn't there. It also reports display text that a rename left behind, and a record line that points at nothing. Each repair fixes exactly what its report counted, nothing more.
- One blue notice, **Older project format**, appears next to the newer format warning whenever any note was written by an older release. That covers characters, scenes, entities, summaries, synopses, manuscript notes, materials and archives. Its **Update** button brings all of them up to date in one pass, and tells you what it skipped. The command **Update notes in older format** does the same from the command palette. Running either one again changes nothing.
- The plugin's own files look after themselves. As soon as a dashboard shows the project, missing system templates are created and outdated ones are replaced. This happens silently, because those files are generated. The set now includes 061, the worldbuilding template it had been missing. Your notes only ever change when you press the **Update** button.
- Tables can show a progress status and an actions column, each with its own setting and command. Another setting chooses whether a note created from a picker field opens its form first or is created directly.

### Changed

- Notes now use schema 2. A character's role moved from the old type key into its category links. Member properties appear in one standard order for each kind. The overview ends with the progress status, and record sections come right below it as titled callouts.
- **Write field overviews into character and scene notes** is now **Update notes in older format**. It's still the same command, so any hotkey bound to it keeps working.
- While nothing in the project has changed, repeated project loads are served from one snapshot. With three hundred characters and three thousand scenes, every form, pane and refresh used to cost a third of a second. Now each costs about a millisecond, and only a real change costs one rebuild.
- Each member row's actions are gathered into one menu, and you choose what a table's rows show.

### Fixed

- A record line the plugin can't read is kept exactly as written and reported as informational. It's never rewritten. Half-linked spans, plain-text terms and connector words inside values all stay as you wrote them.
- Renaming a vocabulary entry rewrites every reference to it, in properties and record lines alike. Both the link targets and the displayed names are updated. Unrelated notes that just share a name are left alone, because a bare name only matches where its kind agrees.
- The migration reads exactly what 0.7.0 wrote. The base role sheets are converted from their 0.7.0 forms, and every note the migration passes through is stamped. Nothing depends on formats that only development builds ever produced.
- Repairs report what they did, not what they tried. A repair that changed nothing says so, and the health check's counts hold up when you look again.

## [0.7.0]

### Added

- Character and scene notes show their fields in the note body, as an overview above your writing. The labels and values are in the project's language, and the point of view and the cast are links. The whole block is generated from the note's own properties. It's ordinary Markdown, so it reads the same in reading view, live preview and source mode. It also stays readable with the plugin turned off. The Properties panel cuts long key names short and shows them in English whatever the project's language. The overview is the answer to that.
- The overview keeps itself up to date. Editing a field in the dashboard or in the Properties panel rewrites it. Text typed into the block is changed back to match the properties. The editor refuses edits inside the block, and tells you where to make them instead.
- Existing notes get their overview when you ask for it. A line above the character and scene tables counts the notes written before this release. It can add the overview to all of them at once. The command **Write field overviews into character and scene notes** does the same for the current project. Until then, those notes keep working from their properties, and none of them is reported as damaged.
- The generated base views grow. Opening one adds a column for any property the notes have that the base doesn't list yet. That includes a property you add yourself. The columns and views you arranged stay as they were.
- **Restore base**, in the menu next to **Open base**, rewrites a base from the current template. It asks first, because the views and arrangements added in that file are replaced.

### Changed

- A scene's conflict is now stored as a property instead of a section of prose. That's what lets the scene table, the search, the base views and the overview all show the same thing. A scene written before this keeps reading its conflict from where it was, until the overview is added to it.
- The scene base lists the conflict, and translates the two points of view that don't name a character. The character base's **All Characters** view lists every field of the sheet, not just four of them. A base made before this gets all of it through **Restore base**.
- New character notes give their step 3 section the heading **One-Paragraph Storyline**, since that's what the step writes there. Notes you already have keep their current heading.
- Opening a step note from a table highlights the overview beside the prose that step fills in.

### Fixed

- You can repair a note that's open in an editor without turning boundary protection off first. The protection is meant for what a person types, but it used to refuse the plugin's own writes as well. That left the editor showing the old text, which it could save back over the repair.
- Opening a step note from the dashboard brings its section to the middle of the page. Obsidian restores a note's own scroll position just after it opens. The centering used to happen before that, and was then undone by it.

## [0.6.0]

### Added

- The character and scene tables scroll through the whole list, drawing only the rows in view. That way, three hundred characters or three thousand scenes cost the dashboard nothing. Steps that share a table also share its scroll position. Moving between steps 3, 5 and 7, or between 8 and 9, keeps the same rows on screen.
- A search box and a filter above each table. You can search characters by name, type and storyline. You can search scenes by name, point of view, time, location, conflict and cast. The filter narrows the characters to one type, or the scenes to one point of view. A count shows how much of the list is left. Dragging is paused while the list is filtered, because the rows in between are hidden.
- Every row's menu can move it exactly. The options are **Move up**, **Move down**, **Move to position…** by number, and **Move after…**, which finds the destination by name. **Insert character after** and **Insert scene after** put a new entry right below the row instead of at the end of the list. All of these work over any distance, and keep working while a filter is on.
- The character table now numbers its rows, as the scene table always has.

### Changed

- Both tables use the same columns and reach the bottom of the window. They show storylines and conflicts in full instead of cutting them to one line. The scrollbar runs beside the table, under its header, not over the rows.
- Opening a project reuses the notes it has already read, as long as their files haven't changed. It also lets go of whatever a rename or a delete leaves behind. With three thousand scenes, a dashboard that took a second to open now opens in a tenth of a second.

### Fixed

- When the arrow keys take you into a long chapter, the divider you cross now holds still until the chapter has finished measuring itself. A chapter that has only just loaded adjusts its line heights for a moment. Where you landed used to drift along with them.

## [0.5.1]

### Changed

- Focus mode fades and hides parts of the app. The styles that do this now follow classes the plugin puts on each pane, not selectors that check what a pane contains. Nothing looks or behaves differently. The `:has()` selectors this replaces are the kind the plugin review warns about, because the browser re-checks them broadly as the page changes.

## [0.5.0]

### Added

- Typewriter scrolling: the line you're writing stays in the middle of the page, and the page moves under it. A mouse click still leaves the words you clicked under the pointer, and centering takes over at your first keystroke. It's on by default, with a button in every chapter's header and a command to turn it off and on.
- Focus mode: while you write, everything except the paragraph you're writing fades. That covers the rest of the note, the neighboring notes and the rest of the app. It has four levels, and each one reaches further than the last. With **on**, the dashboard stays bright. With **deep**, it fades with everything else. With **solo**, you see nothing but the manuscript, in full screen. Note paths and order numbers are hidden, and the side panes are folded away. The button in every chapter's header steps through the levels, and four commands in the command palette set each one directly. The slider under **Manuscript stream** explains each level as you choose it. Leaving the stream restores the app, and coming back restores the mode.
- The arrow keys move from one note into the next. Press up or down on a note's first or last line, or left or right at its first or last character. The caret then crosses the divider into the neighboring note. The divider you cross stays exactly where it was on screen.

### Fixed

- If the caret has scrolled off the page, pressing an arrow key brings the page back to it in one measured move. The editor used to respond with its own scrolling, worked out against a page the sliding window had already changed. A single press could throw you across several notes.
- Scrolling far enough to slide the window no longer takes the keyboard away from the note you're writing. Only the notes that actually changed places move now, so the editor holding your caret is never lifted out of the page while you write.

### Changed

- The settings under **Manuscript stream** have shorter names and one-line descriptions, and the two sliders now look alike.

## [0.4.1]

### Fixed

- Clicking a word in the manuscript puts the caret in that word, even when there's Markdown syntax between the words you clicked. The page shows prose without its emphasis marks, heading marks, link targets or the newline of a soft break. So any passage that crossed one of them couldn't be found in the file. The caret was then placed by the height of the click instead. The longer the chapter, the further from the word it landed, and it was worst at the end of a chapter. Now the words are matched against the file with its syntax set aside. That puts the caret on the character you clicked.
- Clicking beside a short stretch of bold, or a link, no longer sends the page to the top of the note. The words used for the search stopped at the edge of whatever you clicked. A stretch too short to search for left nothing to go on.
- In a chapter that repeats a sentence, the caret goes to the copy you clicked, not the first one in the note.
- The line between two notes offers what the manuscript allows now, not what it allowed when that line was first drawn. A one-note project that had gained a second note kept saying there was nothing to merge. That lasted until the stream was closed and opened again. And the name a merge offered stayed the name that note had when the line was drawn.
- The line above the first note now offers to insert one, just like the line below every other note. It was the only line in a manuscript that offered nothing.
- The last seven tooltips drawn by the browser are now the plugin's own. They cover a note's path in the manuscript and the note offered on step 10. They also cover a character's name and one-sentence storyline, a scene's name and conflict, and the tags in a picker.

### Changed

- The type checker now holds the source to the language version the plugin states. A Node type declaration had been letting it use a method newer than that version. Code using that method would have compiled and shipped without any warning. Nothing behaves differently.

## [0.4.0]

### Added

- The manuscript stream: read and write a whole draft as one continuous page, while every chapter stays its own Markdown note. Click a chapter and it becomes an editor, with the caret in the word you clicked. Move to another, and the first one is typeset prose again. The line naming the chapter you're in stays at the top of the page until the next chapter reaches it.
- A project's manuscript is made up of the notes it has, not one note called Draft. Each note records its place in `snowflake-manuscript-sequence`, so moving or renaming a note never changes where it's read. An existing project needs nothing done to it: a single draft note is a manuscript of one.
- Insert a note before or after the one you're reading, split the one you're writing in at the caret, or merge the next one into it. Merging asks first, because it's the only one of the three that removes a note.
- Ways in from wherever you are. **Open manuscript stream** on step 10 takes you back to the note you last wrote in. You can also use the command palette, or the right-click menu of any manuscript note in the file explorer.
- Ten commands for the manuscript. They open and close the stream, move to the next or previous note, and return to where the stream was opened. They also insert a note on either side, split at the cursor, and toggle what each note's line shows. Seven of them are offered only while a manuscript stream is the current view. The command that opens the stream is available once a project has been opened, and the two toggles are always available.
- Three settings under **Manuscript stream**. One sets how many notes are kept on each side of the one you're reading. The other two choose whether a note shows its file path and its stored order number.
- The health check reports manuscript positions that are missing, unreadable or shared by two notes. It fixes all three the same way. It keeps the order the manuscript reads in now, and writes that order down properly. Nothing below the frontmatter is touched.

### Changed

- Tooltips are now Obsidian's own throughout, instead of the browser's.

### Fixed

- One tooltip where two used to appear. Seventeen controls had both an accessible label and a browser title, so Obsidian's tooltip and the browser's were drawn on top of each other. These were the project switcher, the step buttons, the health check, the table markers and warnings, the toolbar buttons, the project manager's controls, and the dashboard's own tab.

## [0.3.2]

### Fixed

- Renaming a project no longer breaks its links. When Obsidian renames a folder, it rewrites every link inside it, shortening each one and dropping the `.md`. But the plugin was still reading the stored text as a file path. So the draft was reported missing, even though it was right where the link said. Opening a scene cleared its point of view and emptied its cast, and both were lost on save. Links are now followed the way Obsidian follows them.
- A scene now names characters from its own project. A second project with a character of the same name used to capture the first project's scenes. That's because a shortened link stops being unique the moment the name is used again.
- A project folder renamed outside the plugin is now reported instead of going unnoticed. A repair brings the folder back to the project's name. To keep the new folder name, rename the project itself.
- When a character's or scene's file name or heading no longer matches its stored name, you're told which of the two it is. Its row in the table is marked too.
- The draft's heading no longer includes the project name. Nothing kept that name up to date when the project was renamed.

### Added

- The health check names each way a stored link can be wrong, and fixes each one differently. It catches a path typed as plain text where a wikilink belongs, and a link shortened until it depends on a name staying unique. It also catches a link that opens a note in another project, and a link to a note that no longer exists. A link that still has a file extension is caught too.

### Changed

- Links are written the way Obsidian writes them, without the `.md` it never shows. The draft link uses the note's name as its display text, like every other link. Existing projects keep their stored links, and both forms are read.
- Because the draft template changed, existing projects report that template as out of date once. Repairing it takes a click and changes nothing you wrote.

## [0.3.1]

### Fixed

- Removed a use of a JavaScript method newer than the language version this plugin targets. The value it returned had no resolved type. Nothing behaves differently. The source now type-checks against the target it states.

## [0.3.0]

### Added

- Type-to-filter pickers for a scene's point of view and its cast. Typing narrows the characters on offer. If the project doesn't have a character yet, you can create it straight from the field without leaving the scene form.
- An add row at the end of the character and scene tables. You can add the next one right where you stopped reading, instead of using the button above a long list.
- Duplicate names are refused. A character, a scene or a project can't take a name that another of its kind already has. The form tells you so under the field as you type the name. Names that differ only in capitalization or spacing count as the same, because the note file names do too.

### Changed

- When Obsidian starts or the plugin reloads, the dashboard opens on the first step that isn't finished. Within a session, it stays on whichever step you last chose.
- **Rename project** now uses the **Create project** dialog without its language field, instead of a layout of its own.
- The project root folder is now the same field on the settings page and in the project manager.

### Fixed

- Scroll position and expanded sections are kept after a refresh. The dashboard no longer jumps back to the top when a project changes underneath it.
- Deleting a character that scenes still refer to now lists those scenes first. It also takes the character out of their casts, instead of leaving links that lead nowhere.
- Every panel that scrolls keeps space for the scrollbar, whether or not one is showing. So adding the character that first fills a panel no longer narrows everything already in it.
- A table cell has room for the paragraph it can hold.
- A narrow dashboard no longer shows a horizontal scrollbar a few pixels wide.
- Opening another project's dashboard no longer shows the previous project for a moment first.
- Suggestion lists show every match instead of stopping at fifty. They take the width of the field they belong to. They close when the window or a pane is resized, instead of staying where the field used to be.

## [0.2.0]

### Added

- Bases views for characters and scenes. Every project sets up `Characters.base` and `Scenes.base` in its character and scene folders. They're filtered to that project and sorted in the order the dashboard keeps. Existing projects get them at their next health check.
- **Open base** on the character and scene panels, next to **Add character** and **Add scene**. If a base has been deleted, it's written again when you open it.
- **Open character base** and **Open scene base** commands.
- A health check for a missing base, which you can repair from the health checker.

### Changed

- The character type column is shown in the project's language. The stored value stays in one standard form, so notes remain portable.

## [0.1.1]

### Fixed

- Renaming a character or scene now renames its note file and updates the note heading, so the dashboard, the file explorer, and the note itself agree.
- Renaming a character now refreshes the links to it in scenes. A point-of-view or cast entry then shows the new name instead of the old one.

### Added

- A health check for a note whose file name or heading no longer matches the name stored in it. You can repair it from the health checker.

## [0.1.0]

- Initial public release.

<a id="简体中文"></a>

# 更新日志

**[English](#english)** · **简体中文**

本文件记录本项目的所有重要变更。

格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循[语义化版本](https://semver.org/lang/zh-CN/spec/v2.0.0.html)。

## [1.1.0]

### 新增

- **标题对齐。** **排版**里在**文本对齐**上方新增了**标题对齐**一行，可以选**左对齐**、**居中对齐**或**右对齐**。它决定正文流和排版范围内的笔记里标题的对齐方式。选**左对齐**时，标题留在主题安排的位置。**文本对齐**在**左对齐**和**两端对齐**之外，新增了**居中对齐**和**右对齐**。居中或右对齐的段落不带首行缩进。工作台和对话框里的文本框跟随文本对齐，导出 Word、PDF 和图片时两项都会跟随。
- **专注模式的强度。** **专注模式**下方新增三个滑块，决定淡化到什么程度。**淡化段落不透明度**管的是正在写的段落以外的段落。**淡化区域不透明度**和**淡化区域亮度**管的是正文以外的一切。亮度低于 100% 时，这片区域会变暗，正文留在一张圆角的亮色纸面上，字数里程碑则标在纸面外侧。三个滑块都可以逐个百分点调整。
- **导入位置。** **导入正文流**以前只把笔记复制到正文末尾。现在对话框里多了**位置**一行，可以选**正文流开头**、**正文流末尾**，或者正文流里任意一篇笔记之后，输入文字就能找到那一篇。默认仍是**正文流末尾**。**导入内容**按笔记的种类分别计数，不会导入的也一并列出。文件夹里的项目记录，比如角色和场景笔记，要打开对应的开关才会一起导入。已选**编号样式**，而且章节编号连续时，对话框会提供**更新章节编号**。它让新笔记接着前面的编号往下编，后面的章节依次顺延。
- **在正文流中移动。** 以前，导入时会跳过已经在正文流里的笔记。现在在文件列表里选中这样的笔记，菜单里的这一项会变成**在正文流中移动**。笔记会移到你选的位置，仍是原来那一篇，修订、伏笔和链接都跟着它。你自己放进正文文件夹、正文流还没有收录的笔记，会直接加入正文流，不另行复制。选中文件夹时，其中属于正文流的笔记仍留在原位。其他地方的笔记照旧复制，原文件保持不变。

### 变更

- **正文宽度**现在最小可以调到 120 像素，并且可以逐像素调整。以前滑块最小是 480，每次只能调 40 或 80 像素。正文较窄时，正文流的查找栏会把选项和箭头放到第二行，和窗格较窄时一样。正文非常窄时，每章上方的按钮会另起一行。
- **水印不透明度**现在可以逐个百分点调整。以前每次只能调 5%。
- 悬浮便签的**透明度**现在改叫**不透明度**，和其他滑块的叫法一致。它的滑块现在可以逐个百分点调整，以前每次只能调 10%。
- 专注模式下，正在写的页面的标题栏、工具栏和页边现在也会和 Obsidian 的其余部分一起淡化，只有正文保持明亮。鼠标移到标题栏或工具栏上，它就会恢复。移到目录滚轮上，或者移到修订或伏笔卡片上，那一侧的页边会整个恢复。在触屏上，轻点滚轮或卡片即可。
- 专注模式的**仅正文**一档现在连工具栏也会收起，只留下淡化的专注模式按钮。鼠标移到工具栏上，它就会恢复。
- 通过本地接口，`getSettings` 现在会给出标题对齐 `titleAlign`，`updateSettings` 可以把它设为 `start`、`center` 或 `end`。`textAlign` 也接受 `center` 和 `end`，`contentWidth` 最小可以设为 120。
- 文件列表里的每个文件夹、每篇 Markdown 笔记和每个纯文本文件，现在右键菜单里都有**导入正文流**。以前，选中的内容里没有可导入的笔记时，这一项不会出现，所以在正在写的项目里看起来像是不见了。现在对话框会说明选中的内容里有什么，没有可导入的也会说明。
- 新的正文笔记现在建在相邻笔记所在的文件夹里。**在这一篇之后插入笔记**、**在这一篇之前插入笔记**、拆分笔记，以及导入到某篇笔记之后，都是如此。以前，新文件总是直接建在正文文件夹下，即使相邻的笔记在子文件夹里。如果你在排列模式里排过这个文件夹，新笔记会排在相邻笔记旁边。通过本地接口用 `createManuscriptNote` 在某篇笔记之后新建，或者用 `splitManuscriptNote` 拆分，结果也一样。
- 状态栏的字数现在会统计正在写的便签，以及你在便签里选中的文字。悬浮便签、便签侧边栏和工作台上的便签都是如此。以前，状态栏统计的仍是便签后面的笔记或正文流，便签里选中的文字不会计数。
- 当前标签页是工作台、正文流或可视化工作区时，Obsidian 不再显示之前打开的那篇笔记。状态栏不再显示它的字数、反向链接和属性。侧边栏里跟随当前笔记的面板，比如**反向链接**、**大纲**和**笔记属性**，会变成空的。回到笔记后，它们都会恢复。Obsidian 针对当前文件的命令，比如**删除当前文件**，在这些标签页上也不再出现。以前，它们操作的是之前那篇笔记。

### 修复

- 工作台现在可以在较旧的设备上打开。以前会报错 `crypto.randomUUID is not a function`，因为较旧的系统不提供这个函数。
- 更改字号或正文宽度后，正文流会立刻重新检查页边的空间。以前，卡片和目录滚轮要等调整窗格大小后才会更新位置。
- 在 Obsidian 1.16 上，正文流查找栏里的**替换**框比上方的查找框更靠右。现在两个框的起点对齐了。
- 在手机上使用 Obsidian 1.16 时，正文流的查找栏里看不到**替换**和**全部替换**按钮。Obsidian 1.16 在手机上把自己的这两个按钮改成文字并隐藏图标，而正文流的按钮只有图标。现在它们保留图标。
- 在 Obsidian 1.16 上，右键笔记上方路径里的文件夹，菜单里重新有了插件的选项：**导入正文流**，以及排列模式下的移动选项。这一版给这个菜单另起了名称，而插件只认文件列表的菜单。
- 在修改历史里，笔记改回以前用过的名称后，现在仍算作同一篇笔记。以前，它更早的改动会记在中间用过的那个名称下，和其余的分开。改名后又改回去的笔记，以及重新拿回旧编号的章节，都遇到过这个问题。
- 重新编号时，文件名里带全角空格、连续两个空格或方括号的章节，标题现在也会跟着更新。以前，即使标题写的就是笔记的名称，它也保留旧编号。
- 给章节重新编号时，如果中途停下，比如遇到无法重命名的文件，已经改名的章节现在会恢复原来的名称。以前，正文会停在只改了一半编号的状态。
- 在正文流里点击某一章的文字，或点击便签的文字时，之前在那里选中的文字有时会重新被选中。点击的位置恰好是上次选中结束的地方时会这样，接着按下的键就会替换掉这些文字。现在点击只会把光标放在那里。
- 在正文流里，用一章上方的按钮把它切到阅读状态再切回来时，之前选中的文字仍是选中的。状态栏却显示整章的字数。现在它会统计选中的文字。

## [1.0.1]

### 新增

- **手机文件列表里的快捷入口。** 开启**原生界面**后，Obsidian 1.16 在手机上不显示功能区。这时，插件在文件列表里的那排按钮以一个雪花按钮开头。点它可以选择**打开工作台**、**打开正文流**或**新建便签**。**添加到底部导航栏**会把这三项加到屏幕底部的导航栏上，排在已有的按钮后面。放不下的会列在导航栏最后一个按钮里。三项都在导航栏上之后，这一项就不再出现。折叠屏 iPhone 上的导航栏不能自行调整，所以那里不提供这一项。**增强范围**为**关闭**时，雪花按钮不显示。

### 变更

- 每条命令现在都有图标。以前绝大多数命令没有图标，在手机上放到底部导航栏或键盘上方的工具栏里，就只显示一个问号。
- 在正文流里选中文字后，**复制**现在排在右键菜单的第一项。以前它排在最后。

### 修复

- 在 Obsidian 1.16 上，文件列表增强恢复正常。Obsidian 在这一版改动了文件列表，插件因此找不到列表里的各行。沉浸模式和字数两个按钮不见了，字数不显示，编号前缀也没有隐藏。
- 在 Obsidian 1.16 上，正文流的右键菜单重新以插件的选项开头。这一版把 Obsidian 自己的选项也加进了这个菜单，从**在新标签页中打开**到**删除文件**。以前它们排在最前面，把插件的选项挤到了末尾。现在它们排在后面。
- 在装有 Obsidian 1.16 的手机上，文件列表现在一直排到底部插件的按钮处，并在那里渐渐隐去。以前它还没到按钮就被齐齐截断了。
- 开启 Obsidian 1.16 的**原生界面**后，手机文件列表里插件的按钮现在位于侧边栏底部 Obsidian 工具栏的上方。以前它们被挡在工具栏后面，点不到。
- 在 Obsidian 1.16 上，**背景范围**为**排版范围**或**雪花界面**时，关闭状态的开关和脚注标记现在会换成与背景颜色相配的深浅。以前它们仍是主题自己的灰色。
- 在手机和平板上，项目笔记的工具栏现在和正文流的一样，以字数和写作时段开头。以前它们排在工具栏末尾，在手机上要把工具栏划到头才看得到。**选中文字操作**现在也在它们旁边。
- 在装有 Obsidian 1.16 的折叠屏 iPhone 上，屏幕展开时，**新建便签**会建好便签，却什么都不显示。插件把展开后的宽屏当成了平板，让便签浮动，而手机上不显示浮动便签。现在和其他手机一样，便签会在便签侧边栏中打开。
- 在工作台、正文流或可视化工作区里按 Escape，不再跳到最近编辑的笔记。以前，刚打开视图时，或者这一下 Escape 关掉了正文流的**排版**面板时，就会跳走。全屏时，这样的 Escape 现在会退出全屏。

## [1.0.0]

### 新增

- **文件列表里的阅读顺序。** 项目的正文笔记现在在文件列表里按正文流的阅读顺序排列。Obsidian 按名称排序，会把 `第十章` 排在 `第二章` 前面。装着章节的文件夹，排在它第一章所在的位置。还没有排进正文的笔记，以及不是笔记的文件，排在它们后面，仍按 Obsidian 的顺序。你在排列模式里拖出的顺序依然优先，那里每一行的菜单里多了**恢复阅读顺序**。在设置的**文件列表**一节关掉**按阅读顺序排列正文笔记**，就回到按名称排序。它默认开启。
- **一键排版。** 从别处粘贴来的正文，段落之间往往只有一个换行，Markdown 不会把它当作另起一段，还常常带着多余的空行和空格。正文流的**排版**面板里多了一行**一键排版**，带一个**排版**按钮。它把两行文字之间的每个单个换行变成段落之间的空行，用 Shift+回车输入的换行也算在内。连续的空行只留一行，段落末尾和空行里的空格也会删除。段落内部不作改动，行首和词语之间的空格都会保留。标题、列表、引用、表格和代码保持不变。点名称后面的说明按钮，可以看到它会做什么。排版前会先弹出对话框，分别数出每一类更改有多少处，由你选择**当前笔记**还是**整部正文**。它还会数出排版会破坏多少处修订和伏笔标记。笔记会立即保存，只有正在书写的那一篇可以撤销。
- **拆分与合并时的首个一级标题。** 拆分笔记时多了一个开关：**将名称添加为首个一级标题**。新笔记就和其他章节一样，以自己的名称开头。如果移走的文字本身以标题开头，开关会改为用名称替换这个标题。被拆分的笔记仍以自己的名称作标题、移走的文字又没有标题时，开关默认打开。合并时也多了一个开关，可以删除被并入笔记的首个一级标题，免得它留在正文中间。标题仍与笔记名称一致时，开关默认打开。标题是你另写的，开关默认关闭。
- **导出为 Word、PDF 和图片。** **导出格式**在纯文本和 Markdown 之外，新增了 **Word**（.docx）、**PDF**（.pdf）和**图片**（.png）。所有导出按钮和命令都按它导出，无论是整部正文、一篇笔记，还是选中的文字。三种新格式遵循你的**排版**设置：字体、字号、行高、首行缩进、段间距和文本对齐。标题仍是标题，粗体和斜体也会保留。Word 和 PDF 使用你选的**纸张大小**：A4、Letter、A5 或 B5。导出为一个文件时，**笔记之间**可以选**另起一页**。一篇笔记导出为一张完整的图片，页面是浅色的，文字宽度就是你的**正文宽度**。只有特别长的笔记才会在段落之间分成带编号的多张：在桌面端是高度超过 200,000 像素的笔记，在手机上会更早。在设置的**导出**一节填写**图片高度**，每张图片就都是这个高度，可设为 1,000 到 16,000 像素。笔记不足这个高度就留白。超过就拆分成多张，每张像书页一样排满到最后一行。它默认留空，每张图片的高度随笔记而定。PDF 每页的右下角有页码，例如 3/12，拆分后的每张图片也一样。**页码**一项可以关掉它。再次导出一篇笔记时，图片可能比上次少。替换文件前的确认对话框也会列出上次导出留下、这次不再需要的图片，确认后它们会被移至回收站。PDF 只能在桌面端导出。
- **水印和作者署名。** 导出 PDF 和图片时可以带上两种标记，都在设置的**导出**一节里设置。**水印**把一行文字平铺在每页或每张图片上，位于正文下方。另有五行设置水印的字号、颜色、不透明度、旋转角度和密度，只有填了水印才会显示。**作者署名**在每页或每张图片的左下角加一行文字。两种标记都只有一行，最多 80 个字符，默认都为空。Word 和纯文本文件不带这两种标记。
- **导出预览。** 导出为图片或 PDF 时，现在会先打开一个对话框。它按保存后的样子显示图片或页面，旁边是会改变它们的选项。图片的选项是**图片高度**和**页码**。PDF 的选项是**纸张大小**和**页码**。两者都有**作者署名**，以及水印和它的五项设置。每改一项，预览都会跟着变，按下**导出**之前不会保存任何文件。导出时用的选项会保存为你的设置，按**取消**则什么都不改。导出整部正文时，预览会显示全部内容。每篇笔记或每个文件滚动到时才生成，所以很长的正文也能立刻打开。
- **导出文件的编号前缀。** 每篇笔记各导出一个文件时，文件名前会按阅读顺序加上编号，导出文件夹里的文件也就按这个顺序排列。在设置的**导出**一节关掉**添加编号前缀**，就不再加编号。这时每个文件以笔记的名称命名，和单独导出这篇笔记时一样。它默认开启。
- **本地接口支持新的正文工具。** `exportManuscript` 现在也能导出 Word、PDF 和图片。`format` 可以是 `docx`、`pdf` 和 `png`，`separator` 可以是 `page`，新增的 `paper` 指定纸张大小。新增的 `numbered` 决定每篇笔记各导出一个文件时，文件名是否以编号开头。新增的 `imageHeight` 让每张图片都是同一个高度，笔记不足就留白，超过就拆分，传 `null` 则每篇笔记一张图片。`watermark` 和 `author` 设置 PDF 或图片上的两种标记，`watermarkStyle` 设置水印的字号、颜色、不透明度、旋转角度和密度。`pageNumbers` 决定 PDF 和拆分后的图片是否显示页码。调用时不指定格式，就按你设置的导出格式导出，`getSettings` 现在也会给出纸张大小、页码、编号前缀、图片高度和两种标记的设置。桌面端无法打印 PDF 时，调用会被拒绝，返回 `409 format-unavailable`，不会写入任何文件。调用会在新图片旁留下上次导出的图片时，会被拒绝并返回 `409 path-conflict`，和文件已经存在时一样。带上 `overwrite`，这些图片会被移至回收站。新增的操作 `formatManuscript` 对指定的笔记或整部正文做**排版**按钮所做的事。带上 `dryRun` 时，它只数出每一类更改的数量，以及排版会破坏多少处标记。`splitManuscriptNote` 多了 `heading`，`mergeManuscriptNoteWithNext` 多了 `removeHeading`。接口约定现在共有 164 个操作。

### 变更

- 导出按钮和命令的名称里不再有“为纯文本”，因为它们现在按你选的格式导出。两条命令现在叫**导出全篇正文**和**导出当前正文笔记**。为它们设置的快捷键仍然有效。
- **保留首行缩进**和**保留段落间空行**现在只在**导出格式**为纯文本或 Markdown 时显示。其他格式的缩进和段间距都取自**排版**设置。
- 每篇笔记各导出一个文件时，文件名前的编号现在是四位，例如 `0001 第一章.txt`，以前是三位。以前导出的文件仍是三位编号，不会被替换。可以删掉它们，或者导出到另一个文件夹。
- 通过本地接口拆分或合并笔记时，如果调用没有说明怎样处理首个一级标题，现在按插件对话框里开关的默认状态处理。拆分时，被拆分的笔记仍以自己的名称作标题、移走的文字又没有标题，新笔记就以自己的名称作首个一级标题。合并时，被并入笔记的首个一级标题仍与它的名称一致，就会被删除。发送 `heading: false` 或 `removeHeading: false`，文字就保持原样。

### 修复

- 通过本地接口修复项目时，不会再清空每个场景的**时间**和**地点**。修复以前仍把这两项当作一行文字，就像场景改用笔记记录它们之前那样，遇到列表就清空了。它还会把角色链接显示的名字换成文件名。现在两者都保持原样。
- 提到已删除笔记的笔记，又可以通过本地接口保存了。视点人物已被删除的场景，读出来时只有这个角色的名字，没有 `id`。与已删除角色的关系也是这样。以前把读到的内容原样发回会被拒绝，现在它会按笔记里原有的样子保留。
- 场景已是当前格式时，**更新旧格式的笔记**不会再把它**时间**或**地点**里的文字变成笔记。只有旧格式的场景才会为这些文字创建笔记。通过本地接口调用时，`migrateProjectNotes` 现在会在 `created` 里列出它创建的笔记。那里的 `outdatedNotes` 也和工作台一样，把角色、场景和世界观笔记算在内。
- 保存场景时，不会再改掉其中已删除角色显示的名字。名字里有文件名不能用的字符时（比如冒号），场景以前会改为显示文件名。
- 本地接口在两个字段标题相同时返回的错误，现在带的是它自己的标题。以前这里放的是字段的标题，现在那个标题放在 `fieldTitle` 里。
- **更新旧格式的笔记**不会再把它跳过的笔记当作已更新。区段标记受损的角色或场景会被跳过，但它的格式版本以前照样被提高，之后就不会再被处理。旧格式场景的冲突也可能因此显示为空。现在这样的笔记会保留原来的格式版本，在你修复它之前仍算作旧格式的笔记。
- 场景的概览现在会保留链接为已删除角色显示的名字。名字里有文件名不能用的字符时（比如冒号），以前保存场景后概览里会换成文件名。本地接口读取场景的视点人物和出场人物时，现在给出的也是这个名字，以前给出的是文件名。
- 通过本地接口用 `force=true` 删除笔记后，提到它的场景会立刻更新概览。以前，场景的概览里还会暂时留着被删除的角色、时间或地点。插件稍后才重写概览，调用方刚读到的 `etag` 也就随之失效，其实什么都没有改。
- 通过本地接口创建的角色、场景和世界观笔记，现在和插件表单里创建的一样，进度状态是**未开始**。以前，调用时不指定进度状态，笔记就没有进度状态，按 `not-started` 筛选的列表也会漏掉它。发送 `null` 仍然会创建没有进度状态的笔记。
- 视点人物不是角色时，本地接口返回的错误现在指向 `/pov/character`。以前指向的是 `/pov/character/0`，而请求体里并没有这个位置。
- 在平板上，设置页里带滑块的行不会再把名称挤窄。竖屏时，**字号**这类行的名称几乎没有宽度。现在每个滑块都和其他控件一样宽，数值显示在滑轨上方。**排版**一节的下拉框也和它们对齐了。

## [0.34.0]

### 新增

- **本地接口。** 本机上的程序现在可以读写你的雪花写作项目，应答它们的是插件自己。在插件设置的**本地接口**一节里开启之前，它一直是关闭的，而且只在桌面端运行。它只在本机应答，调用它的程序必须带上在你设备上生成的访问令牌。调用方能做到哪一步由你决定：**只读**、**读写**，或**读写和删除**。调用方可以读取项目里的全部内容，也可以修改步骤、角色、场景、世界观、正文、任务、伏笔、修订、便签、时间线、节拍表和自由画布。它可以在项目里搜索，在正文里查找替换，从另一个项目导入内容。它可以导出正文，把一个视图存成 Obsidian 白板，也可以开始和结束写作时段。它还能调整关系图的显示方式、正文页面的样子、你的字数统计规则和每日目标。它写下的文字不会算作你的输入，修改历史也会把这些改动记在插件名下。如果改动到来时你正在写那一章，你还没保存的文字会先保存。只有当改动基于这份最新的文字，而且你的文字已经存好，改动才会生效。否则改动会被拒绝，你的编辑器也保持打开。通过本地接口重命名，需要在 Obsidian 的设置里开启**始终更新内部链接**。打开**命令行桥接**后，同样的调用也可以通过 Obsidian 的命令行发出，而且不需要令牌。这还需要开启 Obsidian 自己的**命令行界面**，没开时插件的设置会提醒你。接口约定是一份 OpenAPI 文档 `api/openapi.yaml`，旁边附有使用说明。
- **从提及处编辑实体。** 提及的菜单里，**打开实体**后面多了一项**编辑实体**。它会在当前页面上打开这个实体自己的表单，不用离开章节就能修改角色、场景或世界观笔记。在正文流里阅读时点击未链接的名字，或在写作时右键点击名字，都能看到这一项。用上排版的项目笔记也一样。

### 变更

- Obsidian 窗口最小化时，实体追踪、正文分析和导入不再变慢。Obsidian 会放慢隐藏窗口里的定时器，而插件以前每处理几篇笔记都要等一次定时器。

### 修复

- 重命名、归档或恢复项目后，不会再留下一个旧名字的文件夹。修改历史以前把这次移动当成项目里的每篇笔记都离开了项目，把它们逐一记为已删除，还把记录写到了项目原来的位置。
- 在 Obsidian 关闭期间被移动、归档或删除的项目，不会再以一个旧名字的文件夹回来。插件以前会把手里还没存下的记录写到项目原来的位置：当天没开写作时段时写下的字数，或者一个被中断的写作时段。项目被移进回收站之后再停止时段，也会这样。现在这样的记录会随项目一起放弃。
- 在手机上，项目管理器里的**归档**现在有地方显示归档的项目了。以前展开归档后几乎没有高度，里面的项目几乎滚动不出来。现在两个列表最多占对话框的一半，桌面端的窄窗口也是如此。
- 把角色、场景或世界观笔记改名为只有句点的名字（比如 `...`）时，不会再只改了一半。以前名字会先存进笔记，随后文件改名失败。现在会在保存任何内容之前拒绝。自定义字段模板的对话框也会给出提示，以前它毫无反应。
- 健康检查里，每一行的**修复**现在只修这一行的问题。以前一篇笔记同时有两个问题时（一个分类不存在，另一个分类还显示着旧名字），点哪一行的按钮修的都是第一个。
- 插件自己写进笔记的字，在笔记开着编辑器时不会再算成你写的。笔记的属性改动后，它的概览会稍后重写一次，以前这些字会在你按下一个键时计入你的字数。
- 合并两篇正文笔记后马上开始写作时段，当天的字数不会再被扣掉。并入前一篇的字当时还在等待计数，时段一开始就把它们丢掉了。

## [0.33.1]

### 变更

- **屏幕录制**设置里，**macOS 原生**下方的警告现在每句话各占一行。以前一句话可能在**打开系统设置**按钮旁从中间断开。

### 修复

- 在早于 macOS 26 的系统上，macOS 自带的录屏工具现在会一直录到你停止为止。以前每次开始都会立刻结束，并提示**录制工具刚启动就停止了。** 每次尝试还会留下一段不到一秒的视频，可以直接删掉。
- 在这些系统上停止录制时，不再出现同样的错误提示。视频其实一直都保存了下来，插件现在会如实告知。
- 使用 **macOS 原生**录制**仅 Obsidian**，现在需要 macOS 26 或更高版本。在更早的系统上，录屏工具录下的是整个屏幕，而不只是 Obsidian。现在插件会拒绝开始并给出提示，在设置里选中这一项时也会立刻显示警告。这时请改选**当前屏幕**，或改用 OBS Studio 录制。

## [0.33.0]

### 新增

- **新增六种语言。** 除了英文和简体中文，插件现在还支持繁体中文、日文、韩文、法文、德文和西班牙文。界面和项目都可以选择这些语言，用法和以前一样。用新语言创建的项目，文件夹和文件名都用这种语言，初始笔记、字段和表格也是。节拍表预设、角色词表的初始条目，以及自由画布和时间线的第一个视图，都会使用项目的语言。词频统计除了略去英文停用词，也会略去项目语言自己的停用词。导出日文或韩文正文时，每段缩进一个字，中文仍是两个字。数字也按界面语言书写：4,000 字的目标在德文里写作 4.000，在法文里写作 4 000，德文、法文和西班牙文的小数也用逗号。
- **德文、法文和西班牙文的引号。** 对话规则现在也认得 „ “、« » 和 » «，正文流中的对话高亮和正文分析里的对话占比，在德文、法文和西班牙文的正文中也能正确工作。每种样式都有自己的开关，默认开启。以前德文 „引语“ 的结束引号会被当成开头，后面的叙述也被算作对话。
- **屏幕录制。** 功能区里新增一个按钮，在你写作时录下屏幕：按一下开始，再按一下停止。日后有人怀疑小说由 AI 生成，这段视频能说明文字是怎样写出来的。开始之前，对话框会先说明录屏的用途与风险，勾选**不再询问**就不再弹出。随后窗口中央倒数 3、2、1，期间按 **Esc** 可取消。Mac 上可以用 macOS 自带的录屏工具，Windows、macOS 和 Linux 上可以用 OBS Studio。各项选择都在插件设置的**屏幕录制**一节。使用 OBS 时，**配置 OBS Studio** 带你打开它需要的开关，**测试连接**会显示将要录下的画面。之后插件会替你打开 OBS，停止后还原借用过的设置。**录屏保存位置**默认是**仓库之内**，也可选**仓库之外**。保存在仓库里时，录屏放在项目旁的 **Snowflake Recordings**，也可另指定文件夹，同步会带上它们（除非明确排除）。**录制内容**默认是**仅 Obsidian**，也可选**当前屏幕**、**所有屏幕**，使用 OBS 时还有**按 OBS Studio 中的设置**。选**所有屏幕**时，macOS 自带的工具为每个屏幕各存一个文件，OBS 则把它们拼进同一段视频。**仅 Obsidian**也会录下移到独立窗口里的标签页：macOS 自带的工具为每个窗口各存一个文件，Mac 上的 OBS 则跟随你在用的窗口。使用 OBS 时，**视频质量**默认是 **1080p**，也可选 **2K**、**720p**、**原生**（按原本大小录制，每边最多 4096 像素）或**按 OBS Studio 中的设置**。即使 Obsidian 中途退出或崩溃，录屏也会保留。录制期间按钮变红，状态栏显示已录时长。命令面板里的**开始屏幕录制**、**停止屏幕录制**和**打开屏幕录制设置**也能做同样的事。它只在桌面端提供，设置只保存在本设备。

### 变更

- 界面语言设为跟随 Obsidian 时，如果 Obsidian 使用繁体中文、日文、韩文、法文、德文或西班牙文，插件现在也会使用同一种语言。以前繁体中文显示为简体中文，其他语言显示为英文。默认项目语言也同样跟随 Obsidian。
- 在正文中添加笔记的对话框，标题现在是**添加正文笔记**，和插件里其他添加内容的对话框一致。以前是**新建正文笔记**。
- 第九步的提示，标题现在是**场景规划提示**，与所在的步骤一致。以前和第八步一样，是**场景列表提示**。
- 简体中文界面中，有几样东西以前有两个名字，现在只用一个：回收站不再写作废纸篓，目标和统计中的仅正文不再写作仅正文稿，实体的种类不再写作类型，书在系列中的位置改称**册次**（册数指的是一共有几册）。几条提示也改得更通顺了。
- 在工作台上切换步骤和面板，现在一点就能看到。以前每点一次都要根据整个项目把工作台重建一遍，几千篇笔记的项目在手机上要等一秒以上。现在只有项目有了变化才会重读，而且是在面板显示出来之后。
- 保存笔记时，工作台不会再同时把整个项目读两遍，只读一遍。开着工作台在大项目里打字时，插件的负担轻了许多。

### 修复

- 在手机或平板上，切换到其他应用时，你写下的内容现在会立刻保存，包括正文流、便签、可视化工作区里的卡片、插件设置和写作时段的字数。以前这些都要等你停笔片刻才保存，系统在后台关掉应用时，最后写下的几个字可能随之丢失。
- 退出 Obsidian 时，不会再每次都在 **Saving...** 画面上停三秒。以前不管有没有要保存的内容，插件都会让每次退出等着。现在没有要写入的内容就立刻关闭，有的话也只等到写完为止。
- 每次打开 Obsidian 时，工作台不会再闪现一下空白。从 1.15.1 起，Obsidian 启动时会先显示你上次离开时的工作区，而这幅画面撤掉时工作台还没有内容。现在工作台会在此之前画好，也不必先等仓库里其他项目全部读完。导航栏在那一刻也不再移动一个像素。
- 在手机上，对话框标题太长时现在会换到第二行。以前过长的标题会被截断，提问的后半句会看不到。
- 正文分析卡片上的标题现在会换行，不再以省略号结尾。以前在手机上或较窄的窗格里，较长的标题会被截断，例如英文的 Reading time per chapter。
- 滑块旁用文字显示的数值，现在会预留出最长那个值所需的宽度。以前在手机上，较长的值会压到旁边的重置按钮，例如英文的 Theme default。
- 工作台表格的**操作**列现在会按按钮的实际宽度调整，每种语言下按钮前后的留白都一样。以前按钮离表格边缘比离这一列的起始处更远，法文和德文的**删除**按钮还会被截断。
- 更改**界面语言**后，插件打开的所有内容现在都会重新绘制，标签页标题和功能区按钮的提示也一样。以前**数据统计**和**任务管理**的标签页、正文流的工具栏和侧边栏的标题会保留原来的语言，直到重新打开。
- 工作台导航栏底部的项目切换器，现在和旁边 Obsidian 的仓库切换器一样高，两者上方的分隔线对齐了。以前它高出一个像素。

## [0.32.0]

### 新增

- **卡片看板的卡片大小。** **显示**里新增三个滑块：**卡片宽度**、**卡片高度**和**字号**。宽度和高度从 240 到 720 像素，字号从 12 到 36 像素，每次一个像素。设定的宽度是精确的，多出来的空间平分在卡片之间，所以每一行仍然顶到两边。高度和字号只改变卡片上的文本框，也就是场景的冲突、角色的一句话故事概述，或者其他笔记的描述。拖动滑块时，看板会跟着变化。点**确定**保留新的大小，按 Escape 或点面板外面则恢复原样。滑块旁的**恢复默认**会回到**自动**，也就是看板自己选的大小。每个视图各自记住自己的大小，新开的标签页沿用你上次确定的那一组。**紧凑**和**图库**卡片没有文本框，所以这两种样式下不显示高度和字号滑块。
- **时间线和节拍表的显示。** 两处工具栏上新增**显示**按钮，里面是卡片样式和同样的三个滑块，调整的是时间线上的场景卡片。场景池有自己的卡片样式和大小，在场景池工具栏的**显示**里设置。同一个场景在池里可以是紧凑的卡片，放上时间线后再显示全部内容。在工具栏的面板里，字号还会改变描述和子描述，所以不管卡片是哪种样式，都可以调整它。场景池收起时，工具栏上的按钮照样可用，两个工作区各自随标签页记住这两组设置。在平板上，它收在**更多操作**里。
- **关系图下方的时间轴。** **实体 ↔ 实体**工具栏上的**显示时间轴**会打开一条时间轴，每篇时间笔记占一个点，顺序和时间表格一致。滑块下方写着当前时间的名称。关系的**时间**一栏填了其中某个时间时，连线只在关系成立的那段时间里出现。拖动滑块、点轴上的某个点，或者用步进按钮和方向键，都能在各个时间之间移动。**播放**会从当前时间一路播下去。连线逐条出现，结束的连线渐渐淡出，就像 Obsidian 自带关系图谱的生长动画。以时间段标注的关系，从时间段的开始持续到结束。以时间点标注的关系，由面板里新增的**时间轴**一节的**带时间的连线**决定。选**仅最新**时，同一篇笔记对同一个对象记下更晚的关系后，旧的那条就结束，选**此后保留**则一直留到最后。**无时间的连线**决定没有填时间的关系放在哪里，没有任何带时间关系的笔记也跟着它走。选**从开始起**时，它们在每个时间都显示。选**结束之后**时，它们要到最后一个时间才出现，播放时也排在最后。看到的关系都没有填时间时，时间轴会写明这一点，按钮和滑块也都不可用。打开**减少动画**时，**播放**会让每个时间的连线一次出现，滑块逐点前进而不滑动。在平板上，手指落在时间轴那一行的任何位置都能移动滑块，按钮则收在**更多操作**里。
- **正文流的目录滚轮。** 正文流左侧的页边现在有一列章节名，像滚轮一样转动。正在读的那一章停在中间并高亮。上下的章节名离得越远越淡、越小，到顶端和底端渐渐隐去。上下各显示多少章，跟**保持载入的笔记数**一致。阅读时滚轮会跟着你走。滚动它可以翻看全书而不移动正文：总有一个章节名停在正中，指针移开后滚轮会滑回当前章节。点击章节名会跳到那一章的开头，还没载入的章节也一样。用键盘时，按 Tab 进入滚轮，方向键上下移动，回车跳转，Esc 离开。工具栏上**页边卡片**前面的**目录**按钮可以显示或隐藏它。设置里的**在页边显示目录**和**切换正文中的目录**命令也可以。它默认显示。在手机上或窗格较窄、页边放不下时，这个按钮改为在新的**目录**侧边栏里打开同一个滚轮，**打开目录侧边栏**命令也能打开它。开启字数里程碑时，滚轮会给里程碑的标注让出位置。在专注模式下写作时，它会和其他章节一起变淡。开启**减少动画**时，滚轮直接到位，章节名不再缩小。
- **在目录滚轮上重命名和删除章节。** 右键点击滚轮上的章节名，或在触屏上长按它，选择**重命名…** 或**删除**。指针停在章节名上时，旁边会出现三个点，触屏上这三个点显示在当前章节旁边。点击它也能打开同一个菜单。键盘焦点在某个章节名上时，按 F2 重命名，按 Delete 删除。重命名对话框里填写新名称，并有一个开关，可以同时重命名笔记的首个一级标题。标题仍与旧名称一致时，开关默认打开。标题是你另写的，开关默认关闭。名称不变而打开开关，就能让标题重新与名称一致。删除前会先询问，确认后笔记移入回收站。开启章节编号时，还可以把其后各章的编号减一。写作时，只要正在写的那一章还在页面上，滚轮就标出这一章。重命名正在写的那一章时，编辑器不会关闭，光标也留在原处。

### 变更

- 在时间线和节拍表上，场景池**显示**里的**卡片**现在只改变场景池里的卡片。时间线上的卡片改由工具栏的**显示**设置，并沿用它们原来的样式。
- 在关系图的控制面板里，下拉框现在排在名称下方，占满一整行。那里的下拉框宽度全都一样，**连线标签**这个名称也不再因为选项太长而换行。
- 在正文流里新增的一章，现在总是出现在页面顶部。以前新的一章已经在视野里时页面不动，不在视野里时才会移动。

### 修复

- 在关系图的搜索框里每输入一个字，变暗的连线都会闪回原来的亮度，约半秒后才暗下去。现在输入时它们一直保持暗淡。
- 在手机和平板上，**排版**面板里的**文本对齐**和**网格线**显示不全，**两端对齐**会被截掉一部分。这两个下拉框在那里已经加宽。
- 在正文流里，从文件列表删除正在读的那一章时，它前面的一章有时也会从页面上消失。正文流丢了位置，显示成全书的开头。现在它会停在被删章节旁边的那一章。
- 从文件列表重命名章节不会再让页面移动，正在读全书最后一章时也一样。

## [0.31.0]

### 新增

- **手机和平板。** 插件现在会为 iOS 和 Android 版的 Obsidian 调整版面。手机上，工作台的导航栏变成一个**步骤**按钮。点开后以底部菜单列出导航栏的各行，从各个步骤到世界观种类和创作工具，后面是你的项目。**新建项目**和**检查**按钮就在它旁边。工作台作为一整页滚动，表格和梗概框按内容完整展开。对话框占满屏幕宽度并停在键盘上方，筛选等面板改为从屏幕底部弹出。任务看板每次滑动显示一列，格式栏收成一行横向滚动。Obsidian 在移动端隐藏了状态栏，所以字数和写作时段显示在正文流和项目笔记的工具栏上。长按可以打开桌面端用右键打开的菜单，在自由画布和关系图上也一样。在正文流里长按照常选择文字，工具栏的**选中文字操作**按钮会为选中的文字打开插件的菜单。手机上正文流旁的页边太窄，修订和伏笔卡片改在**页边卡片**侧边栏里查看。凡是能拖动的，也都能用菜单完成。记录、自定义字段、规则和时间线列表上的拖动把手会打开**调整顺序**菜单，任务卡片的菜单可以把它在本列内上移或下移。平板保持桌面端的版面，控件放大到适合手指的尺寸。
- 新增**页边卡片**侧边栏，列出正文流页面上各章的修订与伏笔卡片。卡片按阅读顺序排在各章标题下，按钮和页边的一样。接受、拒绝、编辑与删除的作用和正文旁完全相同，**在正文中显示**会把卡片对应的文字带到屏幕上。可以用正文流工具栏的**页边卡片**按钮打开它，按钮上标着页面上卡片的数量，也可以用**打开页边卡片侧边栏**命令。在手机上，或者窗格窄到页边放不下卡片时，就在这里阅读和处理卡片。从工作台的修订或伏笔标签页跳转到某张卡片时，也会在这里打开它。列的上方有搜索框和筛选按钮，和便签侧边栏一样。筛选先问卡片的类型，再问工作台表格里的那几个问题：修订问类型和锚点，伏笔问状态、环节和锚点。筛选按钮旁标着符合条件的卡片数量。光标所在文字对应的卡片会带上记号，并保持在视野内。光标停在某张卡片的文字里时，按工具栏的这个按钮会直接在侧边栏里打开那张卡片。侧边栏的文字随当前项目的语言，与写作统计和便签侧边栏一致。
- 可视化工作区每个视图的**刷新**按钮旁新增**全屏**按钮。它会收起视图标签栏、页头和面板边框，桌面端还会折叠两侧边栏，让看板占满窗口。平板上还会一并收起 Obsidian 的标签页栏。再按一次按钮或按 Escape 键即可恢复。
- 正文流工具栏上的**选中文字操作**旁边新增了一个查找按钮，作用和按 Ctrl+F（Mac 上是 Cmd+F）一样，会打开查找栏。只读正文时它也可用，桌面端和手机、平板上都一样。
- **显示移动端诊断。** 在手机或平板上，这条命令会显示设备向插件报告的信息。**复制报告**会把它放到剪贴板上，方便提交问题，**记录触摸**会把接下来二十秒的触摸附进报告。

### 变更

- 手机上不提供可视化工作区。它的命令、功能区图标，以及工作台上的**打开工作区**按钮、菜单项和提示都不再出现。在更大屏幕上留下的工作区标签页会显示一段说明和回到工作台的按钮。手机屏幕留不出值得探索卡片看板、自由画布、时间线、节拍表和关系图的空间。场景和角色仍在工作台的表格里。平板保留完整的工作区。
- 手机上，浮动便签改为在便签侧边栏中打开。平板上仍然浮动，并保持在安全区之内、键盘之上。
- 设置**在工作台旁打开笔记**、**隐藏滚动条**和**隐藏工具提示**及对应的命令在移动端隐藏，在那里也不起作用。移动端的 Obsidian 没有分栏，滚动条不占位置，而且是下面还有内容的唯一提示，也没有鼠标悬停。专注模式的**仅正文**一档在移动端按**深度**执行。手机浏览器没有全屏，而仅正文会收起标签页标题栏，那是手机上切换标签页的唯一方式。
- 在移动端，修改历史每十五分钟而不是每五分钟查看一次改动。应用在后台时到期的那一次会等到下一次。
- 关系图的**实体 ↔ 实体**视图在没有关系时显示**暂无关系**，样式和其他看板的空状态提示一致。之前是单独的一句说明。
- 可视化工作区在没有打开项目时，改用和**场景 ↔ 正文**页面一样的提示面板，文字下方有**打开项目管理器**按钮。之前是标签下的一行灰色斜体说明。项目的故事结构无法读取时也显示同样的面板。
- **隐藏工具提示**和文件列表的**沉浸模式**现在默认关闭，此前两者默认开启。已经装有插件的仓库沿用保存过的设置。想改用新的默认值，可以在设置里或用对应命令关掉它们。
- 工作台上一句话概述和一段式梗概的文本框改成了与第 4、6 步情节大纲和长篇大纲相同的文本框，四个步骤看起来一致。桌面端它们占满整列高度，这些文本框都不带拖拽手柄。手机和平板上它们随文字伸展。最低高度为六行，桌面端和平板上一句话概述的文本框为两行半。这几步折叠区里的两个文本框也用同样的字号，同样不带手柄。第 2 步的简介从六行起随文字伸展。第 1 步里填写目标读者喜欢这类故事的理由的文本框，在桌面端高三行半，内容更多时在框内滚动。平板上它从三行半起随文字伸展，手机上从六行起。
- 桌面端每一步文本框上方引用的上一步内容，现在不会比下方的文本框高。引用较长时与文本框平分空间，引用较短时其余空间都留给文本框。此前引用超过窗口三分之一高度才滚动，可能比下方的文本框还高。
- 世界观种类的**打开工作区**按钮现在打开可视化工作区，卡片看板直接停在该种类的视图上，和角色步骤的按钮打开角色视图一样。这个按钮以前打开的是该种类的数据库。数据库现在放在按钮的菜单里，列在五个可视化之后、**重置数据库**旁边。在不提供工作区的手机上，按钮仍然打开数据库。

### 修复

- 关系图在更宽的窗口里保存的视野下打开时，可能一个节点都看不到，因为较窄的画布只显示它的一角。现在保存的视野里看不到任何节点时，关系图会改为让所有节点适配屏幕。项目里保存的视野保持不变。
- 在手机和平板上，Obsidian 的输入框没有边框，颜色只比底色深百分之四。插件的卡片、页面、设置和对话框里，输入框都与底色分不开。现在插件里的每个输入框、文本框和下拉框都铺上一层淡淡的文字颜色，浅色主题下更深，深色主题下更浅。
- 手机上的插件设置页有几处排版问题。词表超出了所在卡片，排版的两个下拉框短于自己的选项。自定义颜色块在色样旁被挤成一条细线，高亮选项的齿轮孤零零地立在说明下面。现在每个框都像 Obsidian 自己的一样填满整行，色样保持圆形，齿轮立在名称旁边。
- 自定义字段页里各类的标题和行，比类别、世界状态和关系三页的四边都多缩进一个像素。它的边框画在内容外围，而那三页的边框画在树的上方。现在画法相同。窗格窄到放不下两栏时，自定义字段页也像那三页排树一样，把模板排在页面上。此前它们在自己的框里滚动。
- 窗格窄到放不下各列时，自定义字段页的模板行会叠成卡片。这些卡片现在像角色和场景的卡片一样标出各字段的名称。此前名称立在空标签旁的取值栏里，描述则是下面一行没有名称的空行。
- 在 Mac 上，应用把按钮的圆角画成超椭圆。拆分按钮的文字和下拉箭头之间的分隔线旁，会多出一块页面底色的楔形，桌面端两个像素宽，手机上有一指宽。原因是箭头半边的边框只画在一侧。现在边框四边都画，只在分隔线一侧上色，分隔线就是一条普通的线。
- 表格叠成卡片后，带有多个类别的角色、场景或实体会把第二个类别显示在**类别**标签下面，其余的又排在旁边。单元格里的每一行都占了卡片标签和取值网格中的下一个空位。现在这些行全都排在取值栏里，一行接一行。
- 在手机上，修改历史里向后翻的箭头会单独换到一行，和**今天**按钮、范围选择器排在一起。一周的两个日期加上箭头，比这一行宽出几个像素。现在箭头和标题不会分开，其余控件换到它们下面。手机上标题改用窗格本身的字号，箭头也靠得更近，一周的日期能排在一行里。窗格更窄时，标题会在分隔处换行，箭头留在原处。
- 在手机上，窗格标签栏下方的搜索框占满了标签栏和内容之间的整条空隙。桌面端这一行就立在空隙里，与标签栏同高，而放大到手指大小的搜索框把它占满了。搜索框的焦点边框会压到上面的标签栏和下面的第一张卡片。现在这一行在标签栏下方留出一点间距，内容再以窗格本身的间距跟在后面。
- 在手机上，任务、伏笔、修订和便签标签页的搜索框被挤成一条细线，因为它和筛选、刷新、添加按钮挤在同一行。现在搜索框和筛选按钮占第一行，便签的排序按钮也在这一行，其余按钮排在下面一行。任务归档的那行控件也同样换行。
- 在手机上，长按正文流里的文字，会在系统自己的选择和编辑菜单之上打开正文流的右键菜单。按住已选中的文字准备拖动时，菜单也会在拖动中途弹出，因为 Obsidian 把长按当作右键。现在在手机和平板上，正文流里的长按一律交给系统处理，工具栏的**选中文字操作**按钮是在那里打开这个菜单的入口。这个按钮在工具栏开头的写作时段旁边，工具栏横向滚动后，划回开头就能找到它。平板上用鼠标右键仍能打开菜单，桌面端没有变化。笔记阅读视图里的提及对长按的处理相同。
- 在手机上开着打字机滚动时，拖动正文流里选区两端的手柄，页面会在手指下面滚动，选区也随之扩大。正文流把手柄的移动误当成了用方向键移动光标。现在拖动手柄或轻点放置光标都不会滚动页面。打字和方向键仍会把当前行带回页面中部。
- 在手机上，正文流的查找栏上方空出一条和应用标题栏一样高的空白。应用会给笔记的查找栏加上标题栏高度的内边距，正文流的查找栏也得到了同样的内边距，尽管它的工具栏已经避开了标题栏。现在查找栏只占它各行需要的高度。
- 在手机上，**检查**报告里的每一条，文字都被挤在**修复**按钮旁边很窄的一栏里。现在按钮立在文字下方，文字占满对话框的宽度。
- 在手机上，每一步文本框上方引用的上一步内容，原本在自己的固定高度里滚动。手指在上面滑动时，动的是引用而不是页面。现在手机上引用随文字伸展，页面从它上面滚过。
- 在平板上，工作台的内容栏现在整页滚动，导航栏和桌面端一样保留自己的滚动，内容滚动时它不动。第 1、2、4、6 步的概述和大纲文本框随文字伸展。各步骤的表格在表头之下顺着内容栏延伸，上一步内容的引用也随文字伸展。
- 在平板上，标签栏下方由搜索框、筛选和按钮组成的那一行太挤，上下都没有留白，工作台和可视化工作区都是如此。现在这一行离标签栏有一点距离，离下方的内容有一栏的间距。标签栏里的标签也和手机上一样按文字宽度排列，竖持平板时每个标签都能看全，不再截掉最后一个。
- 在平板上，可视化工作区每个看板的工具栏在搜索框旁边排着一行图标和文字按钮，搜索框只剩一条缝，或者整条工具栏要横向滚动。现在除**刷新**外的所有操作都收进工具栏末端的**更多操作**菜单，每一项带着自己的图标和名称，搜索框就有了空间。桌面端仍是一行按钮。
- 在平板上，工作台导航栏手指大小的折叠按钮，和它下方那列数字圆圈错开了几个像素。分组标题吸顶时，滑到它下面的那一行会在标题上方露出一条虚线。现在按钮对准那一列的中心，吸顶的标题会盖住上方的那一个像素。
- 在平板上，时间线和节拍表里场景池的搜索框和按钮落到了场景池的表头上，压住了名称和数量。工作区两角的折叠按钮也被窗口边缘截掉。现在这一行和桌面端一样回到标签栏旁边，工作区两侧保留桌面端的留白，折叠按钮完整显示。
- 在平板上，工作台词汇树（类别、世界状态、关系、自定义字段）里的数量圆圈，和下方各行的更多按钮差了几个像素。场景池的数量圆圈和它的添加按钮也没有对齐。它们各自按另一种宽度的按钮居中。现在词汇树各行的更多按钮放大到和表格里一样的手指大小，场景池的数量按手指宽的按钮居中。
- 在平板上，每个看板工具栏开头的视图选择框沿用了桌面端的宽度，两个字占了一个很宽的框。旁边的搜索框也跟着变宽。现在每个看板上选择框都窄一些，搜索框宽一些。
- 在平板上，设置页里的下拉框各自按自己答案的宽度排列，控件的右边参差不齐。现在每个下拉框、滑块和字体列表都和数字框对齐。只有答案放不下时，下拉框才会加宽。
- 在手机和平板上，场景卡片上的进度带着移动端下拉框的灰色底框。现在和桌面端一样只显示文字。
- 在手机和平板上，点看板的视图选择框会选中里面的文字。系统的编辑菜单盖在视图列表上，还会为一个不需要输入的框弹出键盘。现在只从固定列表里选的框不再接受输入：一点就打开列表，不选中文字，也不弹出键盘。需要搜索长列表或可以新建条目的框仍然弹出键盘，输入的第一个字会替换掉显示的值。另外，列表以前只列出当前的视图，因为触屏上应用会在点按半秒后再读一次输入框。现在在输入文字之前始终列出全部视图。
- 中文界面里，列出事物的表格都把第一列标为**姓名**，这是指人的名字。世界观各类的表格（含自定义种类）、自定义字段模板和提及追踪里各类的分区都是如此。现在这些表格标为**名称**，**姓名**只留给角色，角色表和提及追踪的角色分区照旧。英文两处都是 Name。
- 表格叠成卡片后，单元格里有多行内容时，每隔一行就会排到标签下面。提及追踪的计数和首次、末次提及就轮流落在**计数**和**首次 / 末次提及**标签下。现在每个单元格的每一行都留在取值列里，行距和宽表格一样。上面对类别做的修正现在对所有表格生效。
- 窗格窄到只剩一列时，词汇页的检视面板立在各类的树上方。选中一个条目时，面板随内容增高，把刚点的那一行往下推，第一次约有手机屏幕的四分之一。现在这一行会留在原处，因为页面会按面板增减的高度相应滚动。在手机上，这个问题出现在最先点的那一类上，通常是角色。
- 在部分安卓平板上，时间线和节拍表的同一条边上出现了两条滚动条。那里的 WebView 早于 Chromium 121，不认识 `scrollbar-width`，于是自带的滚动条和插件绘制的滚动条同时出现。现在自带的滚动条也用 WebKit 的方式隐藏了。
- 在手机或平板上，点击自由画布的空白处不会取消节点的选中。画布把手指在空白处的操作当作平移的开始。现在点击空白处会取消选中，和桌面端的鼠标点击一样。
- 在手机或平板上，自由画布中选中的节点会显示四个角上的方块，而桌面端从不绘制它们，四个圆点也只有桌面端的大小。现在方块不再出现。手指没有悬停可以让圆点浮现，所以选中的节点会显示全部四个圆点，比桌面端略大，从任何一个都能拉出连线。仍然可以从四角调整节点大小，和以前一样。
- 在平板上，时间线和节拍表旁边的场景池把搜索框和五个按钮排成一行，比场景池本身还宽，最后几个按钮够不到。现在场景池只保留搜索框和**刷新**，把显示、顺序、筛选和添加按钮收进**更多操作**里，和平板上各看板的工具栏一样。
- 在平板或手机上，长按可拖动的卡片会在开始拖动的同时打开它的菜单，因为浏览器对可拖动元素的长按会同时给出这两种回应。卡片看板的卡片、时间线的时间行和场景卡片、节拍表的幕和节拍、任务卡片都是如此。现在手指按住不动时菜单照常打开，手指带着卡片一动菜单就会关闭，拖动进行中也不会再打开菜单。
- 节拍表在窄窗格里横向滚动时，幕的拖动柄、名称、加号和菜单会滚走，而节拍的名称却留在原处。现在幕的名称固定在起始处，两个按钮固定在末端，和节拍的名称一样，幕的横线从它们之间穿过。
- 收起节拍列时，节拍的拖动柄会收起，幕的拖动柄却留着，于是幕的名称比节拍的名称向右错开了一个拖动柄的宽度。现在收起的节拍列保留各个拖动柄和它们的位置。无论收起与否，节拍的名称都在幕的名称下方对齐，节拍和幕也都能拖动。
- 时间线或节拍表横向滚动时，时间列只在一个屏幕宽度之内保持固定，之后就随泳道一起滚走。原因是每一行只有窗格那么宽，而它的各列却延伸到了窗格之外。现在行和它的各列一样宽，时间列一直固定到滚动的尽头，和幕的名称一样。
- 在平板和手机上，数据统计和任务管理两步的面板被限制在栏的高度内，而标签页下方的内容却顺着页面向下延伸。面板的底边横穿内容，内容自己的边框又在面板之外收口。现在这两个面板随内容增高，和其他步骤的面板一样，栏把它们当作一页一起滚动。
- 在平板上，英文界面里伏笔表格的**编辑**和**删除**按钮超出了表格边框。文字旁的下拉箭头放大到了手指大小，操作列却还是桌面端的宽度。现在在手机和平板上，操作列加宽到放得下它们，表格也会稍早一点叠成卡片，给描述留足空间。
- 在平板上，收起的导航栏底部有项目切换、添加项目和检查三个按钮，放大到手指大小后超出了导航栏的左右两边。现在收起时它们保持桌面端的宽度和手指高度，居中排列，间距均匀。此外在所有平台上，项目切换按钮原本会占掉多出的空间，比另外两个更靠近边框，现在它保持自己的宽度。
- 在平板上，以及桌面端窄于约 960 像素的工作台里，类别、世界状态、关系和自定义字段四个面板保持着窗口的高度，而面板里的树沿页面向下延伸。面板的边框在树结束之前就闭合了。现在单列排布时面板随树一起增高，窗口更高时仍然填满窗口。
- 在竖持的平板上，以及任何窄于 968 像素的窗格里，修订和伏笔卡片不会显示在正文旁。一张卡片需要 300 像素的页边，而那里的页边只有 226 像素。现在卡片会随页边收窄，从 260 像素宽缩到 192 像素，页边有 212 像素以上就能显示。卡片窄到放不下一排按钮时，按钮会折成两行。
- 在 iPhone 和 iPad 上，正文流里的光标在每个折行上都偏高，伸进上方的行距里，只有段落首行的光标位置正常。WebKit 从上一行的底部开始画光标，而正文流的行距在两行之间留有空隙。现在正文流在这些设备上自己绘制光标，与 Obsidian 自带的编辑器一样。
- 在平板上，分屏或竖持时窗格较窄，正文流的工具栏会折成两行，键盘弹出后两行占去不少页面。现在工具栏在那里像手机上一样横向滚动成一行，放得下时仍然居中。
- 在 iPad 上，无论提起卡片看板上的哪一张卡片，拖动时浮起的图像都是第一张卡片，尽管正确的卡片会落在放下的位置。看板用变换来放置卡片，而 WebKit 绘制被拖动的元素时不计变换。现在卡片直接放在各自的位置上，浮起的图像就是你提起的那张卡片。两侧的插入按钮也不再出现在图像里。
- 在手机或平板上，上一步内容的引用比下方输入框的文字左边多出七像素、右边多出八像素。引用沿用了桌面的内边距，而移动端的输入框内边距更宽，也没有边框。现在引用的文字与输入框对齐，和桌面一样。

## [0.30.0]

### 新增

- **导入正文流。** 在 Obsidian 的文件列表中右键一个文件或文件夹，或同时选中的多个，插件的菜单区会出现 **导入正文流**。其中的 Markdown 笔记和纯文本文件会复制到当前项目正文流的末尾，成为以文件名命名的新笔记，顺序与文件列表中显示的一致，文件夹内的也会一并带入。对话框会说明将导入几篇笔记、跳过几个文件，以及此操作无法撤销。已在正文流中的笔记和项目自己的记录会被跳过。原文件保持不变。

### 变更

- 在工作台第 1、2、4、6 步的文本框里按 Mod+Enter（Mac 上为 Cmd+Enter）即可保存，与插件对话框的提交方式一致。保存成功后会像创建成功一样弹出通知：工作台会说明保存的是第几步，角色、场景和实体的编辑对话框会说明保存了什么。

### 修复

- 在中文输入法里按 Escape 撤回尚未上屏的拼音时，插件的对话框会被关闭，在工作台上焦点还会跳进旁边打开的笔记。现在，输入法组合期间按下的 Escape 只属于输入法：对话框保持打开，插件的视图保留焦点，卡片正文、搜索框、悬挂面板和便签等响应 Escape 或 Enter 的地方，也会把组合期间的按键留给输入法。工作台、正文流和故事结构里无人响应的 Escape 现在也留在该视图内，此前 Obsidian 会把焦点移到最近编辑的笔记。停靠在侧栏的视图仍沿用 Obsidian 返回编辑器的习惯。
- 启用插件后，Obsidian 窗口拖不动了。Obsidian 把窗口 body 里应用容器之后的每个元素都标成不能用来拖动窗口的区域，而插件的便签浮层每次启动都会建立、铺满整个窗口，于是把标签栏的拖动区域全部抵消。现在浮层不再声明任何区域，与 Obsidian 自己的对话框容器一致，只有浮着的便签卡片本身拒绝拖动窗口。

## [0.29.0]

### 新增

- **修改历史。** 数据统计面板多了第四个标签页，按日回看做过的事。它把三份记录合在一起：Obsidian 的文件恢复在你编辑时保留的版本、你的写作时段，以及插件替你改动过的笔记、任务、伏笔和修订。选一天、一周或一个月，就能按日看到发生了什么：“修改了场景‘十二’”“创建了角色‘阿达’”“将任务‘第二幕大纲’移到已完成”。点笔记名可以打开它，**打开文件恢复**会为这篇笔记打开 Obsidian 自己的对话框，在行里和笔记的文件菜单里都能找到。版本从插件第一次读到它们时开始在本设备上记录，只保存每个版本的时间和字数，从不保存正文。它们按设备、按月存在 `70_工具/71_数据统计/714_修改历史/` 下，旁边是插件自身改动的记录。筛选旁边的齿轮打开文件恢复的设置，核心插件关闭时，标签页里会提示，并能打开核心插件设置。命令**打开修改历史**打开这一页，设置**读取文件恢复快照**可以关掉读取。

### 变更

- 设置**每周起始日**和**日期格式**移到了数据统计的最前面，修改历史和写作时段一样遵循它们。
- **独立作品。** 不属于任何系列的项目，在新建表单的系列字段和项目管理器里现在叫独立作品，原来分别写的是“不属于系列”和“无系列”。

## [0.28.0]

### 新增

- **从项目导入。** 项目切换器里的**从项目导入**可以把另一个项目的任意设计内容复制到当前项目：步骤文本、角色、场景、世界观笔记、词汇表、字段模板、图片、任务、伏笔、修订、便签、自由画布、时间线、节拍表，勾选后还有正文。对话框把来源项目的内容分组列出，每组可以展开到单篇笔记，还有搜索框。同名笔记会跳过，也可以选择替换。导入前会先确认，因为无法撤销，选中另一种语言的项目时也会先提醒。页脚会数出将导入的内容，并指出链接到了却没有勾选的笔记，点**选择它们**即可勾上。副本是这个项目文件夹里的新笔记，使用这个项目的语言，链接都指向副本，中文项目和英文项目之间也能互相导入。导入的字数不计入写作统计。导入后的报告会列出跳过、丢弃和失败的内容，创建表单里的**起始项目**会在新项目上直接打开这个对话框。
- **系列与从系列更新。** 项目可以在创建表单或项目管理器的菜单里加入一个系列并编上册数。每个副本都记得自己的来源，所以**从系列更新**能把姊妹卷的改动带进这里没有改过的笔记，把两边都改过的笔记列出来由你勾选，还会列出姊妹卷里新增的内容和已经没有的内容。两个方向都行：被导入的一册也能收回姊妹卷在副本里的改动。章节、图片和工具记录只导入一次。

### 变更

- 项目切换器和项目管理器按系列归组，标题前标出册数，切换器的每一项现在都带有图标。管理器里每个系列都能像归档区一样折叠，归档区也按系列归组，归档的书仍能看出属于哪个系列。
- 角色步骤的面板按钮改为**打开工作区**，会打开卡片看板的角色视图，**打开数据库**移到了它的菜单里，和场景步骤一样。

## [0.27.0]

### 新增

- **关系图。** 可视化工作区多了第五个标签页，提供项目的两个视图。**实体 ↔ 实体**视图把每篇角色和世界观笔记画成一个圆点，按种类着色。在笔记表单里记下的每条关系，都成为从这篇笔记指向对象的一条连线，关系的名称写在线上，箭头标出方向。关系词表里的笔记本身不会出现在图里。在筛选里打开**场景**，场景才会加入。找不到对应笔记的对象，会显示成一个浅色的圆点。把鼠标停在圆点上，它的连线会亮起来，其余的则变暗。拖动、平移和滚轮缩放都和 Obsidian 的关系图谱一样，每个手势都有对应的菜单项或按键。点一下圆点打开这篇笔记的表单，按住 Ctrl 或 Cmd 再点则打开笔记。点一下连线，会打开持有这条关系的笔记的表单，并翻到那条关系的卡片。角落里的面板有筛选、颜色组、外观、力度和局部关系图，搜索框可以按名称查找，也可以用 `kind:` 和 `relationship:`。除了圆点的位置，这些设置都记在 `70_工具/73_可视化/735_关系图/relationship-graph.json` 里，首次需要时才会创建。命令**打开关系图工作区**可以直接打开这个标签页。在 2300 篇笔记、10000 条关系的项目里，图在大约八秒内稳定下来，之后不再移动。
- **场景 ↔ 正文。** 第二个视图会在单独的标签页里打开 Obsidian 自带的关系图谱，并设置为本项目：只显示场景和正文笔记，场景是橙色，章节是蓝色，每个场景都有一条带箭头的线指向它关联的章节。Bases、画布、标签、附件和无法解析的链接都会隐藏。你在那个标签页里改动的设置记在同一个文件里，下次打开时照旧，**恢复项目默认设置**则把它们清掉。Obsidian 的所有关系图谱标签页共用一组设置，所以本项目的标签页打开期间，你自己的设置会先收起来，关闭后再放回去。命令**打开场景与正文关系图**可以直接打开那个标签页。

### 修复

- 在正文流里点击一段末尾之后的位置，光标会落在这一段的末尾。以前这一下会被当作下一段的第一个字，光标跑到那里，页面也跟着跳动一行加一个段距，好把那一行拉到指针下面。点在带强调或链接的最后一个词后面，光标会落在收尾符号之后。点在换行处的行尾，光标留在这一行。便签卡片也是如此。

## [0.26.0]

### 新增

- **每篇角色、场景和世界观笔记都可以带图库。** 三类表单在自定义字段之前新增**图库**字段，图片排成一排，当前的一张在最前面。字段名称旁的**添加**可以从仓库，或者从电脑、手机里选取图片。图片会复制到该种类的图库文件夹，比如 `20_角色/25_图库`，已经在那里的就不再复制。链接记在笔记新增的 `snowflake-gallery` 属性里。点击、滑动或者按左右方向键，就能把另一张换到前面，图片有三张或更多时，这一排会循环。最前面那张上的星号把它设为主图，记在 `snowflake-gallery-main` 里，垃圾桶则把它拿掉。拿掉的图片会移到回收站，除非还有其他笔记链接到它。删除笔记时，会提出把只有这篇笔记用到的图片一并移到回收站。文件已经不在的图片，字段里会写明。Bases 视图会把这两个属性显示为列。
- **卡片看板有了更多视图。** 工具栏开头新增一个选择框，和其他工作区上的一样，决定看板上摆的是什么。除了**场景视图**，还有**角色视图**，每类世界观也各有一个视图，你自建的种类也不例外。这些卡片的用法和场景卡片一样：名称、进度、文字和颜色都直接在卡片上编辑，拖动可以调整次序，**+** 和添加按钮用来新建笔记。卡片上的文字，角色是一句话故事概述，其他笔记是描述。底部写着角色类型、时间点或时间段，其他笔记则写类别。搜索、漏斗和**显示**都按种类调整，角色还能按角色类型分组和筛选，时间还能按时间点或时间段。标签页会停在你选的视图上，每个视图各自记住卡片大小、分组和方向。项目里已经没有的种类，会退回场景视图。
- **图库这一档卡片样式。** 卡片看板的**显示**在标准和扩展之间新增**图库**：卡片只留标题栏、笔记的主图和底部，不放文字。没有图片的笔记显示这一类的图标。角色和世界观笔记的**扩展**卡片把主图放在文字上方，场景的扩展卡片则仍然放出关联正文。把鼠标停在图片上，就能翻看笔记的图库、设定主图或者拿掉一张。
- **自由画布上的实体卡片。** 放到画布上的角色和世界观笔记，现在就是卡片看板上的卡片，底部写着它的种类。它们的菜单新增**图库**和**扩展**，会显示笔记的主图，画布上的场景卡片也多了**图库**。颜色和进度仍然在卡片上设置，文字在笔记里改。
- **加入已有实体作为别名。** 右键菜单在添加为实体下面多了这一项。它先问种类，再选一篇笔记，把选中的文字加进这篇笔记的别名。笔记已经用这几个字作名称或别名时，即使大小写不同，也不会重复添加。

### 变更

- **卡片看板。** 场景看板改名为卡片看板，因为它摆的不再只是场景，还有角色和世界观。英文名仍是 Corkboard。
- **未保存的卡片文字。** 卡片上的文字无法保存时，保留它的对话框现在叫**未保存的卡片文字**，并写明每段文字来自哪个文本框，比如冲突或描述。
- **仓库。** 界面里原来写 Vault 的地方，现在都用 Obsidian 自己的叫法“仓库”。
- **卡片文字跟随排版。** 每张卡片上的文字现在都跟随排版里的对齐方式和首行缩进，和工作台里的文本框一样。在卡片上选中文字后，右键菜单也和别处一样。
- **添加修订、添加伏笔。** 正文流右键菜单里的这两项改说添加，和旁边几项一致，原来是新建。

### 修复

- 自由画布上的卡片可以按住名称拖动了。名称原本是一个禁用的按钮，会吞掉按下的动作，所以只有卡片的其他部分能拖动节点。现在鼠标停在名称上也会显示抓手。

## [0.25.1]

### 修复

- 插件在 Obsidian 社区网站上的介绍页，现在会显示完整的 README。这个页面会去掉 Buy Me a Coffee 和 Ko-fi 的链接，留下的空缺打乱了可折叠的支持一节。之后的全部内容，从功能列表到中文部分，都被收进了这一节里。
- Obsidian 的自动审查不再报告查找栏代码中一处多余的类型断言。审查使用 TypeScript 6.0 检查代码，插件现在也用同一版本构建和检查。插件的功能和用法都没有变化。

## [0.25.0]

### 新增

- **排版不再只属于正文流。** 排版一节的顶部新增**排版范围**设置，用来选择正文的排版用在哪里：只用于正文流，或者也用于雪花项目或整个仓库。默认是雪花项目，所以在普通标签页中打开项目里的笔记，也会使用这套排版。字体、字号、行高、正文宽度、段间距、首行缩进、对齐方式、连字符和背景底色都会跟随，编辑视图和阅读视图都一样。属性和区段标记保持 Obsidian 自己的大小，网格线只留在正文流里，空白章节的占位提示则采用这套排版。这样的笔记上方也有同一条工具栏，包括撤销与重做、标题级别、行内标记、排版弹窗、高亮菜单、导出这篇笔记的按钮、打字机滚动和专注模式。开启相应设置后，在这些笔记里按 Enter 也会另起一段，背景底色也会盖住笔记的标题栏。正文流始终使用这套排版。
- **项目笔记里的标记。** 用上排版的项目笔记，在编辑视图和阅读视图里都会显示正文流的标记：实体提及、敏感词、对话和自定义高亮规则。笔记上方的高亮菜单用来设置它们，和正文流里一样。右键点击标出的名字，可以转成链接、打开它的笔记或忽略它，阅读视图里直接点击也可以。角色自己的笔记不会标出这个角色的名字。不属于任何项目的笔记，高亮按钮显示为灰色。
- **项目笔记里的专注模式。** 用上排版的项目笔记，上方工具栏在打字机滚动之后新增了专注模式按钮，用法和正文流里一样。正在写的段落以外的一切都会淡化，笔记的标题和属性、Obsidian 的其他部分也一样。「深度」一档还会淡化工作台，「仅正文」一档会全屏只显示这篇笔记。设置专注模式的命令在这里也能用。不属于任何项目的笔记，这个按钮显示为灰色。
- **背景颜色可以铺得更远。** 两项背景颜色的上方新增**背景范围**设置，用来选择颜色铺到哪里。默认是**排版范围**，颜色只用于正文流和排版用到的笔记。选**雪花界面**，颜色还会铺满工作台、其他视图和它们的标签页，以及插件的对话框和弹窗。选**整个 Obsidian**，颜色会铺满整个应用，包括侧边栏和设置窗口。边框、按钮、代码块和浅色文字都会换成相配的深浅，在新的底色上保持原有的对比。
- **在工作台里写大纲。** 第四步和第六步现在也有自己的文本框，和第一、二步一样，分别对应情节大纲和长篇大纲两篇笔记。文本框会填满窗口剩余的高度，想在编辑器里写，仍然可以点**打开**。
- **隐藏工具提示。** “通用”里新增一项设置，默认开启，会隐藏 Obsidian 每个窗口里的所有工具提示。区段标记上的提示仍会显示，因为它提醒你不要编辑或删除这个标记。屏幕阅读器仍能读到每个标签。想让工具提示回来，关掉这一项，或者使用新的**切换工具提示**命令。
- **可以关闭文件列表增强。** **增强范围**新增了**关闭**选项。选中后，文件列表顶部的四个按钮和它们的所有效果都会消失，文件列表和 Obsidian 原本的样子一样。关闭期间，这一节的其他设置和四个命令都会隐藏。你排好的顺序和其他选择都会保留，重新选择范围后就会回来。
- **在正文流中查找和替换。** 在正文流里按 Ctrl+F（Mac 上是 Cmd+F），就能在整部正文中查找，正文流还没有载入的章节也包括在内。查找栏的样子和 Obsidian 在笔记上方的查找栏一样，会显示匹配的数量，给每一处匹配着色，并给当前这一处加上外框，按 Enter 和 Shift+Enter 在匹配之间移动。输入框里的三个按钮分别用来区分大小写、全字匹配和使用正则表达式。点左侧的箭头或按 Ctrl+Alt+F 可以打开替换栏，替换一处或全部替换。在正在写的笔记里，替换可以撤销。全部替换涉及其他笔记时会先请你确认，因为那些笔记会立即保存。替换修订或伏笔标记的文字时也会先请你确认，因为标记会因此失效。查找栏打开期间，专注模式不再淡化页面。命令面板里也新增了两条打开查找栏的命令。
- **右键菜单更丰富了。** 在正文流、项目的笔记，或工作台和对话框的文本框里选中文字，再点击右键。**添加为实体**会先问要建哪一类实体，可以是角色、场景，也可以是你的任一类世界观，然后打开这一类的表单，并把选中的文字填作名称。**添加为便签**会新建一张写着这些文字的便签。同一个菜单还能把选中的文字导出为纯文本，每次都写进一个新的带编号的节选文件。在笔记里还能导出本篇笔记，在正文流里还能导出整部正文。在文本框里，菜单顶部仍有剪切、复制和粘贴。

### 变更

- **文本框跟随对齐方式和首行缩进。** 工作台和插件对话框里的多行文本框会跟随排版的对齐方式。工作台里的文本框还会跟随首行缩进，每个段落的首行都会缩进，占位提示则保持顶格。引用自上一步的文字也这样排，超过窗口三分之一高度时改为滚动显示。在工作台里，无论滚动条显示、不需要还是被隐藏，文本框和引用的两侧都留出同样的滚动条宽度，文字不会跳动。
- **每个梗概文本框都显示长度。** 第一步显示的字数统计，现在也出现在第二、四、六步的文本框下方。
- **单行输入框与多行文本框对齐。** 工作台里的单行输入框，两侧也留出和多行文本框一样的空间，同一步骤里每个输入框的文字都从同一处开始。
- **对话框文本框随内容伸缩。** 插件对话框里的多行文本框会随内容变高或变矮，不再在固定高度里滚动。
- **增强范围。** 设置里**文件列表**一节的**作用范围**改名为**增强范围**，和**排版范围**、**数据统计范围**的叫法一致。
- **排版有了自己的一节。** 排版设置，从**排版范围**到两项背景颜色，以前放在**正文流**一节的末尾。现在它们在正文流上方单独的**排版**一节里，因为这些设置除了正文流，也会用到笔记和应用的其他地方。
- **关闭边界保护前会先确认。** 在设置里关闭**保护托管区段边界**，或者用**切换托管区段边界保护**命令关闭时，现在会先请你确认，因为这会让所有笔记里的区段标记都可能被改动。重新开启则不需要确认。
- **区段标记的说明更清楚。** 鼠标停在区段标记上时，提示会直接说明它是什么、应该避免什么，锁定和解锁时都一样。右键菜单里解锁和锁定单篇笔记标记的选项，现在放在“雪花写作法”标题下，并写明只作用于这篇笔记。解锁对话框会说明关闭笔记后标记会自动重新锁定，设置项则写明它作用于所有笔记。
- **更安静的区段标记。** 锁定的区段标记现在只以四分之一的浓度显示，写作时不再显眼。鼠标指向它时会恢复完整显示并出现警告提示，光标移到它所在的行时也会恢复。解锁的标记始终完整显示。
- **统一叫“打开”。** 所有用来打开笔记的按钮和菜单项现在都叫**打开**，和旁边的**编辑**一样简短。自由画布、便签，以及第四步和第六步文本框下方的按钮，以前写的是“打开笔记”。
- **伏笔表格的按钮与其他表格一致。** 伏笔标签页操作列里的**编辑**和**删除**按钮，现在和角色、场景表格里的按钮一样大，不再撑满整个单元格。
- **更紧凑的伏笔表格。** 伏笔标签页的名称、关联与定位三列变窄了，让出的空间留给描述。窗格更窄时，表格也能保持表格的样子，之后才改为卡片，长单词仍能完整显示。
- **伏笔表格不再显示横线。** 还没有写进正文的伏笔，或者没有关联内容的伏笔，以前会在这些格子里显示一条横线。现在它们和其他表格一样留空。
- **导航栏的滚动条移到外侧。** 显示滚动条时，工作台导航栏的滚动条现在位于它的右边框外侧，在它和主区域之间的空隙里。无论有没有滚动条，导航栏的内边距都不变，各行也不会因此变窄。
- **导航栏里的圆圈统一了。** 导航栏每一行末尾表示进度或数量的圆圈，现在和行首的编号圆圈一致：大小相同，也同样是实心的，不再是较小的空心圆环。步骤的进度会把它染成绿色、蓝色或黄色，需要修复的步骤则在橙色的圆圈里显示警告标志。收起后的导航栏略微加宽，以便放下这两个圆圈。
- **标签页和线条也随背景颜色变化。** 正文流上方的标签页，以及使用这套排版的笔记上方的标签页，在页面位于前台时也会换成背景颜色，堆叠的标签页也一样。在这些页面里，边框、按钮、输入框和浅色文字都会换成相配的深浅，工具栏下方的线条不会再在有底色的页面上显出白色。
- **打字机滚动让当前行居中。** 正在写的这一行现在以它的中线对齐页面的正中，正文流和笔记里都一样。在正文流里，它以前要低半行。
- **文件列表的按钮不再拆开。** 侧边栏够宽时，插件的四个按钮仍然接在文件列表自带按钮的后面，排成一行。不够宽时，四个按钮会一起移到下方单独的一行，不再被拆到两行里。在手机和平板上，原来那一行对侧边栏来说太长，两端的按钮会被截掉。现在四个按钮在那里总是单独一行，每个按钮都能完整显示。
- **「实体」的说法统一了。** 中文界面里，实体现在一律称作「实体」。时间线的绑定实体、伏笔对话框里的关联实体，以及名称已被使用时的提示，以前说的是「对象」或「条目」。

### 修复

- **正文流的标签页移动后不再回到顶部。** 把正文流的标签页拖到另一个窗格、向右或向下拆分，或者移到新窗口，以前都会让它滚回顶部。现在它会停在你正在读的地方，拆分出来的副本也会打开在同一处。
- **代码跟随背景底色。** 正文流里的代码块、行内代码和文件嵌入，以前在有底色的页面上仍保留主题自己的背景。现在它们改用比底色稍深或稍浅的颜色，使用这套排版的笔记里由插件生成的字段块也一样。没有设置底色时，一切照旧。
- **修订卡片和伏笔卡片在窄窗格里不再盖住正文。** 窗格窄到放不下页边时，卡片以前会压在正文右侧边缘上。现在它们会像字数里程碑一样先收起来，窗格一够宽就回来。从修订或伏笔标签页跳转时，仍然会把对应的文字带到屏幕上并闪烁提示。正在撰写的修订提案仍会在边缘上打开它的卡片，让你能写完它。
- **工具提示只出现一次。** 以前把鼠标停在编辑器里的区段标记上，或者修订卡片、伏笔卡片的按钮上，会先后出现两个工具提示，一个是 Obsidian 的，一个是浏览器的。现在只出现 Obsidian 的那个，新设置也能把它隐藏。项目列表和伏笔表格里悬停显示的完整名称，也改用 Obsidian 的工具提示。
- **“打开”按钮显示完整。** 显示操作列时，第五、七、九步各行的**打开**按钮在英文界面下太窄，单词两端会被截掉。现在按钮会按文字需要的宽度显示。
- **表格不再超出边框。** 以前只有整个工作台变窄时，表格才会改为卡片显示。窗格比这宽、却仍放不下整张表格时，表格就会超出边框，遮住最后几列。显示操作列时和伏笔标签页里最常这样。现在只要边框放不下表格，表格就会改为卡片显示，空间足够时再变回表格。
- **卡片里的字段对齐了。** 窗格较窄并隐藏操作列时，每张卡片的最后一个字段以前会比其他字段稍微靠左。伏笔标签页的卡片里，定位一栏右侧还会多出一条竖线。现在卡片里的每个值都从同一处开始。
- **导航栏收起时不再移位。** 以前把工作台的导航栏收成编号和图标时，剩下的部分会跟着移动：每一行都略微上移，当前步骤的边框离编号更远，顶部的按钮和每组上方的箭头也稍微偏左。现在收起只会去掉文字，其他一切都留在原处。
- **正文流的版面与笔记一致。** 正文宽度跟随主题时，正文流的文字以前比笔记略窄，窗格较窄时两侧的边距也比笔记小。现在两者都和笔记一样，同一段文字在正文流里和在旁边的笔记里，会在同样的位置换行。
- **减少动画也会停下专注模式的淡入淡出。** 以前开启**减少动画**后，专注模式在正文流和整个应用里仍会让页面慢慢淡入淡出。现在淡化会立即完成。

## [0.24.0]

### 新增

- **整洁的文件列表。** Obsidian 文件列表顶部新增一个按钮，可以隐藏插件自己存放的文件和文件夹，比如系统文件夹、JSON 记录和便签。名称上的编号前缀也会去掉，`50_正文` 就显示为 正文。磁盘上的文件不会被重命名，重命名时输入框里显示的仍是原名。在设置里还可以添加更多要隐藏的文件和文件夹。
- **沉浸模式。** 第二个按钮只显示你正在写的项目，其他行都被一道淡淡的横条盖住，其他文件夹也会折叠起来。切换到另一个项目的工作台、工作区或正文流时，显示会跟着切换。关掉后，文件夹会回到你离开时的样子。沉浸模式默认开启，不能和排列模式同时开启。
- **排列模式。** 第三个按钮让你在文件夹内把文件和文件夹拖成任意顺序。每一行还会多出一个抓手，点开就有**上移**、**下移**等移动操作，在触屏上也很方便。排好的顺序保存在插件设置里，重命名和移动后依然有效。排好后按 Escape 或再按一次按钮即可退出。不在排列模式时，拖动文件和以前一样是移动文件。
- **文件列表中的字数。** 第四个按钮在每篇笔记和每个文件夹旁显示字数，按你在数据统计里选的计数规则计算。文件夹的字数包括其中所有内容，子文件夹也算在内。插件生成的笔记，比如模板和便签，不计入字数，所以总数只算你自己写的内容。在设置里可以分别关闭笔记和文件夹的字数。
- **文件列表设置。** 设置里新增一节，紧跟在“通用”之后，存放这四个按钮的设置。你可以选择它们只在雪花项目内生效还是在整个仓库内生效，整理视图隐藏哪些内容，以及在哪里显示字数。每个按钮也都有对应的命令，可以从命令面板运行，或者设置快捷键。
- **隐藏滚动条。** “通用”里新增一项设置，默认开启，会隐藏 Obsidian 每个窗口里的所有滚动条。用鼠标滚轮、触控板或键盘滚动都和以前一样。想让滚动条回来，关掉这一项，或者使用新的**切换滚动条**命令。
- **对话框支持 Ctrl+Enter。** 在任何用于创建或保存的对话框里，按 Ctrl+Enter（Mac 上是 Cmd+Enter）都相当于点击主按钮，无论光标在哪里。项目、角色、场景、任务、伏笔、时间线、节拍表、自由画布、种类、分类、模板和高亮规则的表单都适用。单独按 Enter 和 Shift+Enter 的作用和以前一样，比如在文本框里换行。

### 变更

- 第 8 步场景列表下的最后一条提示，现在会打开**可视化工作区**，从那里可以试试场景看板、自由画布、时间线和节拍表。以前它会新建一个空的 Obsidian 白板。

## [0.23.0]

### 新增

- **导出为 Obsidian 白板。** 自由画布、时间线与节拍表的工具栏末尾各多了一个按钮，会把当前视图导出为 Obsidian 白板文件，放在工作区自己的文件旁边：`732_自由画布/<视图名称>.canvas`、`733_时间线/<视图名称>.canvas` 或 `734_节拍表/<节拍表名称>.canvas`。笔记会变成文件卡片，并保留各自的颜色。分组、时间线与幕会变成白板的分组。画布上输入的文字、子描述与节拍则变成文本卡片。工具栏上隐藏子描述、堆叠场景与倒序这几个开关只改变屏幕上的显示。白板里始终写出子描述，把场景放在它们旁边，并保持原本的顺序。任务、伏笔与修订不是笔记，所以各自变成一张写着名称的文本卡片，卡片之间的连线连同箭头与标签都会保留。写入后白板会立即打开。如果同名文件已经存在且内容不同，会先征求你的同意再替换。内容相同时不会重复写入，只会直接打开白板。插件不会读取这个文件，你可以在白板里随意编辑或删除它，工作区不受影响。

### 变更

- 自由画布工具栏的**添加视图**按钮改用网格图标，旁边的白板导出按钮则用 Obsidian 白板自己的图标。

### 修复

- 以点开头的名称在变成文件名时会去掉开头的点。Obsidian 不会显示这样命名的文件，之前这样的笔记或白板写入后就再也找不到了。

## [0.22.1]

### 修复

- 在 Obsidian 自己绘制的菜单里，例如 Windows 和 Linux 上，自由画布的每个菜单项现在都会显示图标。节点菜单中的**自动**、**紧凑**、**标准**与**扩展**原本没有图标，文字前面空着一块。设置菜单和右键菜单里的**对齐网格**，用的是 Obsidian 没有的图标，所以什么也不显示。现在**对齐网格**与**对齐对象**使用和 Obsidian 白板相同的图标。
- 卡片上的进度下拉列表，现在每个状态都显示自己的颜色。在 Windows 和 Linux 上，展开的列表以前会把所有选项都显示成当前所选状态的颜色。可视化工作区所有标签页里的卡片都是如此，不只是自由画布。

## [0.22.0]

### 新增

- **自由画布**是可视化工作区四个视图中的最后一个，也是唯一没有网格的视图。每个**视图**都是一块空白画布，一个项目想建几个都可以。在工具栏开头的选择框里切换视图，用**添加视图**创建，用铅笔按钮重命名或删除。也可以在命令面板中用**打开自由画布工作区**打开它。项目一开始有一个名为**主视图**的视图，等你第一次往上面放东西时，它才会写入文件。
- **项目里的任何东西都能摆成卡片。** 角色、场景、时间、地点、物品与自定义种类，还有任务、伏笔、修订与便签，都能放上画布。它们在画布上的卡片，和在各自工作区里的一样，底部标着种类与颜色。双击卡片，就会打开它背后的笔记或记录。画布上还能放就地输入的**文本**和项目里的**任意文件**，图片、视频与音频会按原样显示。**网页链接**也能放，但只显示网址，不会抓取任何内容。**添加节点**按种类和名称挑选要放的东西。底部的快速添加栏里，每一种都有自己的添加按钮。在表单里输入一个还没有笔记的名称，就能当场建出这篇笔记。
- **连线与分组。** 从一张卡片拉到另一张，就连上了一条线。箭头可以两端都没有，也可以只在一端，或者两端都有。线型有实线、虚线、点线与点划线，线上还能写标签。**分组**会把放进去的卡片收在一起，移动分组时，里面的卡片也跟着走。分组可以着色、加标题。**贴合内容**会让分组重新围住里面的卡片。
- **应用本身的手势。** 拖动就能移动和调整大小。滚轮平移画布，按住 Ctrl 或 Cmd 再滚动则是缩放。用空格或中键也能平移。在空白处拖动可以框选。卡片会吸附到点阵，也会吸附到其他卡片。角落的控制按钮可以缩放、总览与重置，还能撤销与重做每一步。小地图让你随时看到全局。搜索可以按文字找到卡片。复制、剪切、粘贴与创建副本，对卡片同样有效。每个手势都有不用手势的做法。移动和调整大小可以用方向键或**大小与位置**。连线可以用**连接到**、**更改起点**与**更改终点**，分组可以用**移入分组**。其余操作都在菜单里。
- **视图各自保存在自己的文件里**，位于 `732_自由画布` 之下，每个视图一个 `freeform-view-<id>.json`。文件记录每样东西摆在哪里，以及你在画布上输入的文字，从不保存笔记的内容。读取方式与时间线文件相同：读不懂的条目会放在一旁，不会丢弃。更新版本插件写入的文件会原样保留。损坏的文件会另存一份，再从头开始。删除最后一个视图后，`freeform.json` 仍会留在原处。这样再打开项目时，就不会又出现一个全新的主视图。
- **时间线与节拍表上的搜索**，位于各自工具栏的中间。用法和场景看板一样：会显示匹配的数量，按 Enter 逐个跳转，其余内容会淡去。
- **角色与世界观笔记的颜色**，保存在笔记里，和场景的颜色用同一个键。颜色可以在画布上卡片的色板中选择。

### 变更

- 工作区的标签条已经齐全：**自由画布**位于场景看板与时间线之间，此前那里写着「规划阶段…」。
- 每个工作区的工具栏都采用同一种布局：视图选择框在开头，搜索在中间，工具在末尾。工具栏放不下时会横向滚动，不会隐藏任何东西。
- 新项目会建出 `732_自由画布` 文件夹。健康检查也会像对待其他工具文件夹那样，提议把它补回来。

## [0.21.0]

### 新增

- **节拍表**是可视化工作区中做好的第三个视图，关注的是每个场景在故事结构中起什么作用。一张节拍表由**幕**组成，幕按次序自动编号，也可以再加一个标签。幕下面是**节拍**。节拍背后没有笔记，所以它的名称与描述都保存在节拍表里。一个项目可以保存任意多张节拍表，每次显示一张，在工具栏开头的选择框中切换。用工具栏上的**添加节拍表**与**添加幕**来创建它们，用铅笔按钮重命名或删除当前的节拍表。命令面板中的**打开节拍表工作区**可以直接打开这个标签页。
- 创建节拍表时可以选择**模板**。内置的有**空白**、**三幕式**、**起承转合**、**故事圈**、**救猫咪**、**英雄之旅**和**言情节拍**。每个模板都带着幕和节拍，还有一句说明，讲每个节拍用来做什么。这些内容以项目自身的语言写入。在你选定之前，表单会显示所选模板包含多少幕、多少节拍。工具栏上的**导出为模板**会把当前节拍表保存为你自己的模板。模板会保留幕、节拍及其描述，不包含子描述和场景。与已有模板同名时，会替换旧的模板。自定义模板可以在同一个表单中删除。
- **每个节拍之下都可以写子描述、放入场景**，和时间线上某个时间之下完全一样。子描述在节拍末尾逐行添加，可以就地编辑。旁边的**场景池**里，是这张节拍表还没有放入的场景。同一个场景在一张节拍表中只占一个位置。平铺或堆叠场景、隐藏子描述的眼睛按钮，以及两个角落的折叠按钮，都和时间线相同。节拍表还有一个自己的开关，可以让最后一幕排在前面，而且不改变任何编号。
- **每一种拖动都有对应的菜单操作。** 幕可以拖动手柄来移动，也可以用上移、下移和**在后面插入幕**。节拍可以拖到任意一幕的任意位置，空的幕也可以。节拍还可以用上移、下移（可以跨过幕的边界）、**移动到幕**和**在后面插入节拍**。子描述可以在节拍内移动，也可以用**移动到节拍**移到别的节拍下。场景可以用**移动到子描述**移动，或者用**从此节拍表移除**放回场景池。凡是会丢失文字或场景位置的操作，都会先询问你，并说明会一并移除什么。
- **节拍表保存在一个文件里**，位于项目的可视化文件夹下：`734_节拍表/beat-sheet.json`。项目自己的模板也保存在这个文件里。文件只保存场景的 ID，不保存场景的名称。读取方式与时间线文件相同：无法读取的条目会单独保留，不会丢弃。由更新版本插件写下的文件会保持原样。损坏的文件会另存一份，然后重新开始。

### 变更

- 工作区的标签条上，**节拍表**已经和场景看板、时间线一样可以使用，只剩自由画布仍写着「规划阶段…」。
- 场景池为空时，时间线和节拍表都显示**所有场景都已放入**，不再提到时间线。
- 健康检查现在对 `70_工具` 下的所有文件夹一视同仁。以前，三个数据统计文件夹缺失时会被报告为损坏。比它们更早创建的项目因此显示为需要修复，步骤状态也不再同步。而旁边的六个文件夹缺失时，只是一条提示。这九个文件夹都会随新项目一起创建，有内容写入时也会自动重建。所以现在它们全部只作为提示，并附带修复按钮，不会再把项目标记为损坏。条目的文字改为**该项目文件夹不存在**。无论文件夹是被删除了，还是从未创建过，这句话都成立。以前的说法是文件夹尚未创建。

### 修复

- 在时间线上某个时间的末尾输入文字时，如果这个时间已被移出时间线，不会再提示项目拒绝写入。现在的提示会说明该时间已不在时间线中，输入的文字也会保留下来，供你复制。
- 插件卸载过程中，如果时间线上场景卡片的写入被拒绝，文字会写到控制台，和场景看板上的卡片一样。不会再弹出一个无人管理的对话框。
- 如果第一次读取时无法访问时间线文件，时间线不会再一直空着，非要重新打开标签页才恢复。失败的那次读取会被丢弃，下一次会重新读取。

## [0.20.3]

### 修复

- 场景池的工具栏不再显示筛选结果的数量。一张卡片宽的工具栏，放不下「1 / 5」这样的两个数字。它们会上下堆叠，把工具栏撑高，和旁边的工具栏错开。场景池标题右侧的计数，仍会显示池中还没放入时间线的场景数量。
- 分组标题过长时会被截断，并以省略号结尾。把指针停在标题上，可以看到完整的标题。以前标题不会截断。按关联正文分组时，章节名比场景池还宽，会盖住卡片，并超出场景池的边界。

## [0.20.2]

### 修复

- 场景池收窄到一张场景卡片的宽度。池中的卡片和时间线上的场景卡片一样宽，拖动时大小不再变化。搜索框、「场景池」标题、右侧的计数，以及拖回场景时出现的高亮框，现在左右两端都对齐了。0.20.1 为了给高亮框留出空隙而加宽了场景池，结果搜索框和下方的标题错开了。工作区自动收起时间列与场景池时的窗口宽度，也恢复为 0.20.1 之前的数值。
- 场景池的搜索框里不再显示提示文字，因为一张卡片宽的工具栏已经放不下这几个字。把指针停在搜索框上，仍会说明它的用途，屏幕阅读器也仍会读出来。

## [0.20.1]

### 修复

- 单元格底部那个添加子描述的输入框，现在只在指针停在该单元格上，或焦点落入该单元格时才显示。拖动进行时它也会显示，因为子描述行和场景都可以放到它上面。以前只要单元格里还没有子描述，这个输入框就一直显示着。只有一条时间线时，这句提示是有用的。但多条时间线并排时，每个空单元格都会显示同一句提示，反而成了干扰。现在不论上方有没有子描述，显示规则都一样。输入框里的提示文字，仍会随上方是否已有子描述而变化。在触摸屏上，这些输入框始终显示，和那里的其他控件一致。
- 把场景拖回场景池时出现的高亮框，现在是带圆角的虚线框，四周留有空隙，还有一层同色的淡淡底色。它用的是时间线各列和单元格已有的强调色。以前它是直角的内阴影，而且被卡片遮住。卡片正好紧贴面板两侧，所以左右两边只能从卡片之间的缝隙里看到它。场景池相应加宽了，加宽的幅度正好是让出的这部分空隙，所以卡片宽度不变。场景池变宽后，工作区自动收起时间列与场景池时的窗口宽度，也相应提高了 1rem。
- 时间线各列之间的间距改用 gap 简写属性来写，不再单独使用 column-gap。社区审核的浏览器兼容性检查会把 column-gap 判定为多栏布局。两种写法设定的间距完全相同，行与行之间原本也没有间距，所以显示效果没有任何变化。

## [0.20.0]

### 新增

- **时间线**是可视化工作区中做好的第二个视图。它关注的不是场景的阅读顺序，而是场景发生的时间。每条**时间线**自成一列，有自己的名称，也可以绑定到某个角色或世界观笔记。**视图**决定显示哪几条时间线，以及它们的排列顺序。一个项目可以建立任意多个视图。在工具栏上，用**添加时间线**和**添加视图**来添加它们。在视图的表单里，可以重命名视图，用拖动手柄调整其中时间线的顺序，添加或移除时间线，也可以删除视图本身。命令面板中的**打开时间线工作区**可以直接打开这个标签页。
- 左侧是所有时间线**共用的时间列**，内容来自项目中已有的时间笔记。主描述保存在笔记里，不会复制到时间线中。每条时间线都和这些时间按行对齐，所以可以直接横向比较。轴线上的节点，标出每条时间线实际涉及的时间。时间可以从时间线的表头添加，也可以点击空单元格中的加号添加。时间还可以插入到另一个时间之前或之后，并用拖动或菜单调整顺序。移除某个时间时，它在这条时间线上的子描述会一并移除。点击描述，会打开该时间笔记的表单，并定位到描述字段。笔记已被删除的时间会显示为「时间笔记已缺失」，只能移除。
- **子描述**在单元格中逐行书写，记录某条时间线在某个时间发生了什么。在末尾的输入框中输入并确认，就能添加一行。焦点会留在原处，方便你接着写下一行。已有的行可以就地编辑。行的菜单可以上移、下移、移动到其他时间，也可以移除这一行。如果行中已放入场景，移除前会再确认一次。子描述无法写入时，原本会丢失的文字会保留下来。该行还在的话，文字会保留到下次编辑。该行已经不在的话，文字会显示出来，供你自己复制。
- 右侧的**场景池**是单列的场景看板，里面是当前时间线还没有放置的全部场景。它的搜索、筛选、显示与排序都和看板相同。把卡片从池中拖到某条子描述上就能放置，拖回池中就能收回。一个场景在同一条时间线上只占一个位置，所以再次放置是移动，而不是复制。这些操作都不必依赖拖动，**移动到子描述**、**移动到时间**、**移动到位置**等菜单项也能做到。
- 场景的展示方式可以按视图设为**平铺**或**堆叠**。平铺会把每张卡片依次排开。堆叠只显示最前面的一张，并配有计数和左右箭头，可以逐张查看。视图中只有一条时间线时默认平铺，有多条时默认堆叠，手动设置之后以设置为准。在工具栏上，还可以隐藏子描述，只看卡片。也可以让最晚的时间排在最前，或者收起时间列与场景池。窗口宽度容不下两者时，它们会自动收起。
- 时间线**保存在一个文件中**，位于项目的可视化文件夹下。文件里只记录标识，也就是场景与实体的 id。它们的名称与描述不会记进来，仍保存在各自的笔记里。这个文件的读取规则和任务、伏笔、修订的文件一致：无法读取的条目会原样保留，不会丢弃。由更新版本的插件写入的文件会保持原样。已损坏的文件会另存备份，然后重新开始记录。

### 变更

- 工作区的标签条现在依次是**场景看板**、**自由画布**、**时间线**与**节拍表**。时间线已经做好，所以排到了节拍表之前。**情节线**已从标签条中移除。
- 每张场景卡片的顶部中央都有一个**拖动手柄**。指针移到卡片上，或者正在拖动卡片时，它就会显示。卡片不能拖动时则不显示。场景看板中的卡片也是如此，因为场景看板、时间线的各列和场景池现在共用同一种卡片。

### 修复

- 插件正在卸载时，如果场景的文字写入失败，这些文字会输出到控制台。不会再弹出一个在工作区关闭后仍留在屏幕上的对话框。如果只是关闭工作区，仍会像以前一样弹出对话框。
- 未保存的文字不会再被写回已经不存在的卡片。写入过程中被移除的卡片，以及所属场景已被删除的卡片，都会被跳过。它们不会再被当成你当初正在编辑的那张卡片。

## [0.19.0]

### 新增

- **可视化工作区**在自己的标签页中打开。里面是一组视图，看的都是同一批场景，也就是你在第八步与第九步规划的那些场景。**场景看板**是其中第一个做好的视图。**自由画布**、**节拍表**、**时间线**与**情节线**排在标签条上，轮到它们之前都写着「规划阶段…」。入口有三处：工作台创作工具一组末尾的链接行、功能区中的行星图标，以及命令面板中的**打开可视化工作区**与**打开场景看板工作区**。它和数据统计、便签一样，跟随当前项目。按住 Cmd 或 Ctrl 点击标签条上的标签，会在旁边另开一个，而不是替换当前这个。
- **场景看板**把每个场景摆成一张卡片，按叙事顺序编号。你直接在卡片上操作，不必再点进表单。名称可以就地编辑，空名称和已被其他场景占用的名称都会被拒绝。视点人物与进度是下拉框。如果某个视点人物的笔记已经不在，它会作为一个单独的选项保留，不会悄悄消失。冲突写在一个文本框里，移开焦点或按 Mod+Enter 即可保存。色板可以给卡片涂上便签所用的八种马卡龙颜色之一，也可以不着色。所有写入都走同一条队列，所以接连做的两次修改都会保存下来。每次写入后，卡片会采用这次写入返回的版本号，而不是绘制这一帧时的版本号。
- **看板就是用来排次序的。** 看板按普通顺序排列时，拖动卡片就能移动场景，只会重写它周围的排序值。两张卡片之间的 **+** 会恰好在那个位置插入场景，**添加场景**则加在末尾。卡片自己的菜单里还有上移、下移、**移动到位置**与**移动到某项之后**，不用鼠标也能做同样的事。方向按钮可以把整块看板切换为**倒序**，这时上移会让场景在故事中更靠后。一旦开始搜索、筛选或分组，依赖相邻关系的操作就会收起，只留下明确指定目标的那些。
- **搜索、筛选与分组。** 搜索框按名称筛选，漏斗按进度、类别、视点人物、时间、地点、人物、颜色或关联正文筛选。**显示**可以把卡片设为紧凑、标准或扩展，也可以按上述八项中的任意一项分组。每组上方会显示标题，每张卡片仍保留自己的叙事编号。卡片大小、分组与方向按项目分别记住，重启后依然有效。只有视野之内的卡片才会被绘制，所以三千个场景的看板和五个场景的一样流畅。
- **每个场景新增两个字段**：**颜色**存为 `snowflake-color`，**关联正文**存为 `snowflake-linked-manuscript`。关联的正文笔记按你写的原样保存，子路径与别名都会保留。两个字段都排在场景表单的事件之后，也都可以在漏斗中筛选场景表格与看板。卡片会列出该场景所属的章节，点击即可打开对应的那一章。当链接指向值得一去的地方时，表单的按钮会提供**保存场景并打开{name}**。
- **漏斗中新增场景范围**，可以填写最小与最大场景序号，把表格与看板收窄到故事的某一段。这不会影响依赖相邻关系的操作。新增的**在其前插入场景**，与原有的向后插入并列。
- **未保存的场景文字会被保留**：卡片的写入被拒绝时，这些文字会汇总到一个窗口里供你复制，不会随看板一同消失。
- 两条侧边栏命令现在会说明打开的是哪个侧边栏：**打开便签侧边栏**与**打开写作时段侧边栏**。

### 修复

- 编辑成员时，改动会保存到打开对话框的那个工作台所属的项目。对话框开着时，无论哪个项目成了当前项目，都不影响这一点。重命名或删除类别、添加类别路径、保存自定义字段模板的对话框，现在都会记住打开它们时的项目。编辑角色、场景或世界观笔记的对话框，以及移动到位置与移动到某项之后背后的对话框，也是如此。以前对话框开着时点进另一个项目，写入就会落到那个项目上。如果那里恰好有同名笔记，这次写入还不会有任何提示。
- 托管区段标记受损的笔记，插件现在会拒绝写入，而不是覆盖它。角色、场景与世界观笔记都是如此。以前保存这类笔记时，会在旧标记下方另写一份标题与标记，把你的正文留在所有托管区段之外。那条健康问题也随之被抹去，于是检查器接着报告项目一切正常。健康报告也不再为这类笔记提供**编辑**，改为提供**打开**。
- 筛选答案所依据的笔记被重命名或删除时，场景表格的时间、地点与类别筛选会被清除，和视点人物、人物筛选一样。以前留下的失效答案会让表格空无一物，而那一行漏斗看上去却像什么都没筛选。
- 项目切换器上的受损标记，现在与健康检查器的结论一致。检查器视为提示的记录行，不再点亮这个标记。受损的世界观笔记以前被这个标记完全忽略，现在会点亮它。

## [0.18.1]

### 新增

- 工作台的导航栏可以用栏首的按钮收起，分栏多宽都可以。分栏窄到放不下步骤名称时，导航栏本来就会自动收成一列图标。现在任何宽度下，你都可以主动把它收起：文字隐去，图标与数目留下。再点一次按钮，即可重新展开。每个工作台各自记住自己的选择，重启之后依然有效。命令面板中的**切换工作台导航栏**也能做同样的事。这条命令只在有空间重新显示文字时才会出现。
- 便签的悬浮按钮现在既能让面板浮起，也能把它收起。便签已经在本窗口悬浮时，点击工作台卡片或侧栏紧凑卡片上的这个按钮，就会关掉那个面板。显示这张便签的每一张卡片都会随之更新。

### 修复

- 四位数的计数现在会留在圆圈之内，不再溢出。每一处画着圆圈的地方都是如此，包括导航栏中的种类与词表、实体追踪的折叠区，以及任务看板的列、派生卡片与归档。便签的归档和项目管理器中的归档也一样。以前只有导航栏中的计数会缩小，而缩小后的尺寸连三位数都已经装不下。
- 写作阶段圆环正中的读数，现在始终留在圆环中间的空当里。专注时长累计到一百小时以上时，读数会长到九个甚至十个字符。这时字号会恰好缩小一点，不再压到圆环上。

## [0.18.0]

### 新增

- **任务**是任务管理四个标签页中的最后一个。它是一块看板，共有六列：待处理、进行中、阻塞中、待检查、已完成与已取消。你自己的任务是一张张卡片，写着标题、描述、从低到紧急的优先级和截止日期，标题不能与其他任务重名。卡片还记着任务涉及的角色、场景与世界观笔记。这些笔记按各自的身份而不是标题来识别，所以重命名笔记不会丢掉关联。标签页上的**添加任务**和命令面板中的**新建任务**都会打开表单。卡片可以在同一列中拖动排序，也可以拖到另一列来改变状态。卡片的菜单里有**编辑**、**归档**与**删除**，不方便拖动时，也可以用菜单移到其他任意一列。紧急的任务，卡片左侧会多一道竖条。已经过期的截止日期会变红，但这只是外观，不是状态。已完成或已取消的任务从不算作过期。看板的另一半由插件自己填上，每次读取时都重新算出，从不写进文件。其中有每日、每周与每月的写作目标，它们会随着你写下的字数，从待处理经进行中走到已完成。还有仍在进行的伏笔线索，以及所在章节已对不上的落点。还有尚待处理的修订，以及底下文字已被改动的修订。另外还有无法归到某一个实体名下的提及、你列出的敏感词，以及等着查看的便签。这些卡片会放在各自数目所对应的那一列。点击一张，就会打开它所统计的那个标签页，并按它统计的内容筛选好。数目归零时，卡片会自动消失。命令面板中的**切换任务看板中的派生任务**可以把它们全部收起。看板上方的搜索会搜遍每一张卡片，也可以按类型、优先级与截止日期筛选。**已归档**折叠在看板下方，有自己的搜索与筛选。其中每张卡片都带着**恢复**与**删除**，确认一次之后，也可以清空整个折叠区。你自己的任务存放在项目任务管理文件夹下的一个文件里，和修订、伏笔放在一起，读写规则也相同。看板也跟得上正在进行的写作。记下一笔字数、回收一处伏笔、接受一处修订、归档一张便签，或是过了午夜换了一天，都会自动反映在看板上，无需手动刷新。
- **修订**标签页的搜索旁多了一个筛选。你可以只看某一种修订：替换、插入或删除，也可以只看有冲突的修订。有冲突的那一行，章节名现在也和正常行一样是链接。那段文字已经无处可跳，所以点击后会打开文字所在的那一章，并高亮页边顶端固定的那张卡片。

### 变更

- 中文界面不再用「未解决」或「待定」来称呼本可以说清楚的事情。可能对应多个实体的提及，现在称为**有歧义的提及**。所标文字已经不在的伏笔落点，称为**锚点失效**，可以通过**重新锚定锚点失效的伏笔落点**接回。底下文字已被改动过的修订，原本就叫**冲突**，保持不变。两张表格的筛选行都改称**锚点**。英文表述不变。

## [0.17.0]

### 新增

- **伏笔**，顺着一条线索，从埋设一路跟到回收。在正文流中点进一章，选中埋下线索的文字，在右键菜单里选择**新建伏笔**。所选文字就成为这条线索的第一处落点。之后的段落可以用**加入已有伏笔**并入同一条线索。每一处落点标为埋设、强化或回收，线索本身则处于计划中、进行中、已回收或已放弃。每条线索有一个名称和一段描述，名称不能与其他线索重名。线索还记着它写到的角色、场景与世界观笔记。这些笔记按各自的身份而不是标题来识别，所以重命名笔记不会丢掉关联。每一处落点都会在正文原处标出，并在页边留下一张卡片，和修订用的是同一片页边。卡片上写着环节、伏笔的状态、名称与描述、所标的文字，以及你自己的备注。卡片底部有**打开**、**编辑**与**删除**。卡片上的箭头可以在整部正文的落点之间逐一跳转。落点会跟着它所标的文字走。你在它前后继续写作，甚至拆分或合并章节，它都不会走失。如果你直接改写了那段文字，落点只会变为未解决，不会丢失。用**重新锚定未解决的落点**，就能把它接到替换后的段落上。在任务管理的**伏笔**标签页中，每一处落点各占一行。可以按名称搜索，也可以按状态、环节筛选，或者只看未解决的落点。定位一栏可以跳到文字所在的地方。所有线索都存放在项目任务管理文件夹下的一个共享文件里，和修订放在一起，读写规则也相同。命令面板中的**添加伏笔**可以直接打开表单。
- **便签**，一篇短短的 Markdown 文件，用来放不必写进记录的东西：一个想法、一句提醒，或者一个稍后再回来想的问题。命令面板中的**新建便签**、功能区的便签图标，以及工作台上的**添加便签**，都会新建一张便签并立刻打开。你可以直接书写。每张便签都有两面。点击正文，就能用插件自带的编辑器书写，按 Escape 则回到渲染后的 Markdown。同一个文件会同时以三种样子出现：任务管理**便签**标签页中的卡片、独立侧栏中的紧凑卡片，以及浮在工作区上方的面板。同一时刻只有一处可以书写。在别处开始书写时，会先保存已写的内容，再把便签交接过去。悬浮面板可以拖动标题栏来移动，可以从任意边缘缩放，也可以固定位置。面板还可以调淡，让底下的页面透出来。面板停在哪里、多大、是否固定、多透明、显示哪一面，都按设备记住，不会写进笔记。专注模式从不淡化悬浮面板，仅正文一档也是如此。切换到另一个项目时，会收起原项目的面板，并取回新项目的面板。八种颜色方便你一眼分辨便签。每块面板都可以搜索便签的文字、按颜色筛选、按新旧排序。**归档**会把便签收进工作台面板下方的折叠区，同时关闭它的所有悬浮面板。在折叠区里可以阅读、恢复或删除便签，确认一次之后，也可以清空整个折叠区。每张便签都是一个独立的文件，存放在项目的任务管理文件夹下。健康检查会像检查其他受管理的笔记一样检查它。命令面板中的**打开便签**可以打开侧栏。

### 变更

- 任务管理的**伏笔**与**便签**标签页，现在有了 0.15.0 为它们预留的内容。只剩**任务**仍处于规划阶段。

### 修复

- 修订卡片的表单打开时，页边每次刷新都会保留你已经输入的内容。即使章节已对不上它所指的文字，卡片也仍会为这条修订留在原处。保存完成的那一刻，卡片就会显示新的文字，不必等到下一次读取。卡片在两面之间切换时也会重新排布，下方的卡片不会再被变高的那一张盖住。
- 拆分章节时，会先把要迁往新笔记的修订带走，再校准留下的修订。如果先校准，只要同一段话在前后两半中都出现过，后半部分的修订就会错误地锚定到前半部分的同一段文字上。
- 一个实体的名称包含在另一个名称之中时，标记顺序不再出错，外层的名称会先标出。以前同一行中较早的一处无关提及，可能占去外层名称所需的位置，里面的名称就被画到了外层名称上面。
- 点进一章开始书写时，你点击的那一行会回到原处。位置按这一行的顶端计算，而不是按指针在行内的高度。
- 工作台刷新时，不再把光标从你正在输入的地方带走。无论刷新是因为写入了一条写作记录，还是健康检查的结论有了变化，都是如此。原先拥有焦点、且仍在页面上的元素，会重新获得焦点。
- 从表格跳转到的卡片，在指针停在它上面时仍会保持高亮。以前处于冲突状态的修订，自身的样式规则更具体，会把颜色抢回去。

## [0.16.0]

### 新增

- **字数里程碑**，在页边标出累计字数。字数每达到一个间隔，那一行旁边就会出现一个小标签，写着到这里为止的字数。默认每五百字一处，计数规则与状态栏相同。**里程碑模式**可以在整部正文中按阅读顺序连续累计，也可以每章重新计数。标签会跟着写作移动：一章变长，它的里程碑也随之移动。在整部正文模式下，后面每一章的里程碑也会一起移动。用**显示字数里程碑**开启。窗格太窄、放不下标签时，标签会收起来，不会画在正文上面。
- **自动章节编号**，新章节会接着前一章编号。**编号样式**提供中文数字（第一章）、中文加阿拉伯数字（第 1 章）和英文（Chapter 1）。你也可以写自己的规则，用简化格式（如`第{nnnn}章`或`Chapter {n}:`）或正则表达式书写，同一时间只有一条规则生效。开启样式后，命名表单有两个字段：编号已经填好，名称由你来写。如果后面还有带编号的章节，还会有一个开关，把它们各顺延一号。把带编号的一章并入前一章时，会给出相反的选项：把后面的章节各减一号，让编号重新连续。所有重命名都会在写入之前先核对，只要有名称被占用，就整批拒绝。标题被你改写过的章节，会保留你的标题。规则读不出编号的章节，则保持不变。编号沿用标题原有的写法：`第十章`到`第十一章`，`Chapter 0009`到`Chapter 0010`。
- **纯文本导出**，把正文去掉所有 Markdown 与 Obsidian 标记后导出。标题只留文字，链接只留显示文本，注释与块 ID 一并去除，HTML 实体还原成它所代表的字符。正文流工具栏的导出按钮会导出整部正文。可以合成一个文件，章节之间用空行、一行短横线或三个星号分隔。也可以每章一个文件，放在按阅读顺序编号的文件夹里。每一章的标题栏都有一个按钮，只导出这一章。还有一个按钮，把同样的文本复制到剪贴板。每一行文字都是一个段落。中文项目用两个全角空格缩进，其他项目用两个 em 空格缩进。你自己打了缩进的话会保留，也可以一律去掉缩进。段落之间的空行保留还是去掉，按**导出**设置来定。文件默认保存到项目旁边的 `Snowflake Export`。你也可以在**导出文件夹**里另外指定，但不能放在项目里面。扩展名为 `.txt` 或 `.md`，两者内容相同。目标位置已有文件时，只有你同意后才会覆盖。未保存的输入会先保存。命令面板里也有对应的三条命令。

### 变更

- 专注模式的滑块和其他滑块一样，有了复位按钮。设置页面的控件也统一了宽度：数字框与文件夹框一样宽，过长的说明会换行，不会挤压控件。只有名称的一行，会与它的控件对齐。

## [0.15.0]

### 新增

- **修订**，先在正文旁提出改动，再决定要不要落笔。点进一章，选中要改的文字，在右键菜单里选择**新建修订**。所选文字会成为一处替换，建议文本留空则成为一处删除。如果只放一个光标，就会在那里插入。将被改掉的文字会在原处划去，插入的位置用一道竖线标出。但这一章本身不会改变，在接受之前也不计入字数、分析与追踪。每一处修订都是章节右侧页边上的一张卡片，写着类型、原文、建议文本与备注。**接受**会把改动作为你自己的编辑写进这一章，所以可以撤销，也计入写作字数。**拒绝**会移除修订，正文保持原样。**编辑**可以修改建议文本与备注。一处删除填上文字后，又会变回替换。卡片上的箭头可以在整部正文的修订之间逐一跳转。修订会跟着它所指的文字走，你在它前后继续写作，或者拆分、合并章节，它都不会走失。如果你直接改动了它所指的文字，它会被标为冲突，只能丢弃，不能应用。两处修订不能覆盖同一段文字。所有修订都保存在项目任务管理文件夹下的同一个共享文件里，跟着仓库走。文件无法解析时，会被另存起来，而不会被读取。由更新版本的插件写入的文件，则会原样保留。
- **任务管理**，工作台新增的一个面板，用来打理写作之外的事务。其中的**修订**标签页列出每一处未处理的修订，包括类型、原文、建议文本、备注与位置。你可以按其中任何一项搜索。点击位置，就会跳到这处修订在正文中的所在之处。发生冲突的修订会在这里标出冲突，并附有丢弃按钮。**任务**、**伏笔**与**便签**三个标签页先占好了位置，等着放进各自的内容。
- 有些文件夹，插件只在第一次有东西要放进去时才会创建，比如本版本之前创建的项目里的修订文件夹。健康检查现在认得这类文件夹，会以提示而不是受损的方式，提供立即创建的选项。

### 变更

- 实体追踪时写下的忽略规则，现在放在实体追踪文件夹里。正文统计缓存放在正文分析文件夹里。这样每个文件都和显示它的标签页放在一起。旧版本留在原处的文件，仍会在原处读取，第一次写入时再搬回自己的位置。健康检查也可以替你搬过去。

### 修复

- 打开编辑的一章，从第一帧起就会完整排版。CodeMirror 只排版可见的部分，其余部分的高度按拉丁字母的行来估算。所以一章中文会先缩成实际高度的一小部分，再随着阅读一波波长回来。而读者从没滚动到附近的那些行，会一直保持错误的高度。
- 关闭正文流时，会把每一个编辑器一并拆除。以前拆除时漏掉的编辑器会一直监听窗口，每次调整窗口大小都会记录一次排版错误，直到窗口关闭。
- 正文分析中一章的篇幅，现在和状态栏按同样的规则计数，按词或按字来算。标题是否计入，也遵从你的设置。所以一章的长度无论在哪里引用，都是同一个数。对话占比也以这个长度为分母。
- 中间隔着叙述的两句对话，现在会算作两段对话，不再在间隙处并成一个词。以前对话占比因此偏低。现在占比也不会再超过整体。

## [0.14.0]

### 新增

- **实体追踪**，从头到尾追踪书中出场的人与物。正文写到的每一个角色、场景、时间、地点、物品以及你自建的种类，都会在原处被找出来，写成链接还是纯文本都一样。数据统计中的**实体追踪**标签页为它们各列一行。每一行显示被提及的次数、其中已经是链接的次数，以及首次与末次提及的章节。还有一条分布线，把整本书显示成一行。展开一行，就能看到每一处提及，按章节归在一起，并附上前后的句子。点击其中一处，就会跳到正文里的那个位置。在正文中，提及会在原处标出。右键可以把纯文本的名字转成链接，也可以只在此处、在本章或在所有出现的地方忽略它。**高亮提及**决定标出哪些提及：每位成员的首次提及、还没写成链接的提及，或者全部。实体的标记默认关闭，你选定一种之后才会出现。
- **正文分析**，把草稿当作正文来读。标签页的最上方列出总阅读时间、每章阅读时间、每章句数、每句字数，以及对话在全部文字中的占比。下面每一章各占一行，可以按标题搜索，也可以按篇幅筛选。**词频**会统计词语并排出名次，还有一片由你最常用的词组成的词云。停用词与你自己的成员名称默认不计入，需要时再勾选。中文按词来统计，而不是逐字来数。阅读时间按什么速度估算，由两项设置决定：**阅读速度（词/分钟）**，以及**阅读速度（字/分钟）**。**自定义停用词**可以在内置词表之外，加上你自己的停用词。
- **敏感词**，那些你希望早点发现的词。在**自定义敏感词**中每行写一个，它们就会在正文中标出，并在实体追踪里和成员一起计数。用拉丁字母写的词，小写、首字母大写和全大写的写法都能找到。
- **对话**，靠包裹它的引号与叙述区分开来。弯引号、直引号、直角引号与双直角引号各有各的开关。对话会按章和全书分别计数。**对话呈现**可以标出引号里的段落，也可以把对话周围的一切淡去。
- **自定义高亮规则**，用你自己的样式标记正文。一条规则可以是文本，也可以是正则表达式，可以带任意多个模式，并用你选定的颜色与装饰显示。这些规则只管外观，从不计数，也从不写进你的笔记。在命令面板中用**切换自定义高亮**，可以一次开关整组规则。

### 变更

- 设置页分成了一张张可折叠的卡片式分区，每个分区展开后是它自己的设置。四类高亮也集中到一个菜单里一起设置，不再散落在整页各处。
- 自定义字段面板有了自己的边框，内容在框内滚动，最下方有一条尾线，和侧栏其他面板一致。

### 修复

- 点击含有链接的正文时，光标会落在你点的那几个字上。以前查找位置时用的是写下的原文。所以点击处之前的每一个链接，都会把光标往后推，推远的距离正是链接所藏地址的长度。
- 系统在浅色与深色模式之间切换后，表头依然与表身对齐。以前版面为滚动条预留的宽度只测量过一次，之后再也没有重新测量。
- 被其他标签页遮住的正文流或工作台，重新露出时会刷新，不再显示它被遮住时的内容。

## [0.13.1]

### 变更

- 段落的首行缩进，现在由一个与缩进等宽的空盒子撑出来，不再使用以缩进命名的那个 CSS 属性。社区审查的浏览器兼容检查会因为几个关键字报告这个属性，而正文从不使用这些关键字。在正文自己的设置下与该属性逐项比对，两种做法让每个字都落在同一位置。它们在同样的地方换行，右端也同样对齐。缩进保持为零时，也不会挪动任何一行。
- 双链浮层里的分组标题，现在由插件自己绘制，不再去修饰底下的 CodeMirror 恰好画出的那个元素。标题的样子和以前完全一样，以后那个元素再有变化，样子也不会变。

## [0.13.0]

### 新增

- **正文排版**，版面由你来定。字体、字号、行高、正文宽度、段间距、首行缩进、文本对齐与自动连字符，都可以自己选。浅色与深色模式各有自己的背景底色，还有可以照着写的网格线。阅读与写作用的是同一套排版，所以无论你是在读一章还是在写一章，版面都一样。凡是你留给主题的项，仍旧由主题决定。正文工具栏里的**排版**按钮，会直接在正文上方打开同样的这些控件。改动在哪里生效，你就在哪里看到，不必去别的设置窗口。版面重新排布时，阅读位置也会稳住。每种模式各有四种底色和一个自定义颜色。浅色模式下是鼠尾草绿、羊皮纸黄、薄雾蓝与薄雾粉，深色模式下是午夜蓝、石板灰、梅紫与靛蓝。
- **在正文里写作**，配齐散文需要的工具。正文流上方的工具栏提供撤销与重做、一到六级标题、加粗、斜体、删除线、下划线和高亮。其中加粗和斜体也能用键盘完成，按 Cmd 或 Ctrl 加 B、I 即可。输入 `[[` 会列出本项目自己的成员：角色、场景、时间、地点、物品，以及你自建的每一个种类。它们各自归在所属分组的标题下面。别名列在它所属的名字下面，所以两个成员即使共用一个别名，也分辨得清。括号、引号和 Markdown 强调标记在输入时会自动补全另一半，全角和半角都一样。回车会补上 Markdown 段落需要的空行，Shift+回车则保留普通换行。这只在散文中生效，列表、引用、表格和代码里的回车照旧按各自的方式工作。**自动配对括号与引号**、**自动配对 Markdown 语法**与**回车开始新段落**各管其中一部分，可以分别关掉。

### 变更

- 段落之间的间距现在以行为单位，默认是一行。编辑器里没有变化，因为那里的空行本来就是一行高。阅读视图的间距则随之加大，对沿用主题间距的正文来说，这个间隙比以前更宽。**段间距**可以设在四分之一行到三行之间，页面和编辑器保持一致。
- 正文默认两端对齐，**文本对齐**里也可以选左对齐。**自动连字符**默认关闭，开启后会按项目语言，用浏览器的词典在行末断开长单词。升级之后，从未设过对齐方式的已有正文，会显示为两端对齐。

### 修复

- 在表格下方的空行上按回车，现在开始的是新段落，而不是段内换行。那一行本是结束表格的空行，此前却被当成了表格的一行。于是写在那里的文字，会和下方的段落粘在一起。
- 在格式命令放下的一对标记中间输入空格，不会再把收尾的标记一起带走。此前在没有选中文字时开启的加粗或斜体，只能撑到下一次按键，接着一个空格就会把它拆散。
- 一章打开时，就已经是排好版的样子。此前点进一篇长章节的深处，会先画出几行没有对齐、没有缩进的文字，过一会儿页面自己的排版才跟上来。
- 保存冲突后保留下来的文字，现在会真正写入。一篇笔记在别处被改动时，提示会说这里的文字将被保留，但此前真正的写入交给了一个计时器。如果这一章先离开了已载入的范围，这个计时器就永远不会触发。
- 一章回到阅读状态时，以及排版发生变化时，阅读位置都能稳住。此前从一章的中途离开编辑器，会把你带到很远的地方，因为当时稳住的是这一章的顶端，而不是你眼前的文字。
- Cmd 或 Ctrl 加 B、I、E，只在光标位于正文中时才对正文起作用。此前焦点落在排版浮层的滑块或输入框上时，这些按键会越过面板，作用到后面的章节上。
- 表格的表头与表体重新对齐，对话框的字段也和它的页眉、页脚对齐了。版面会为滚动条预留宽度。此前这个宽度是在还没有窗口可量时量的，之后再也没有重量过，所以一直是零。
- 从命令面板打开的角色与场景表单，现在就是工作台用的那一份，字段一个不少。它也不会再把页面带到你没打算去的步骤。
- 选择器的列表一打开，方向键就能在其中移动。新建行的样式与列表其余部分一致。本机无法使用的字体会被标为缺失，而不是照常列出供你选择。
- 双链浮层的分组标题，样式与其他列表的标题一致。链接的种类与名称之间，用一个名称里不可能出现的字符隔开。
- 同一时间只会打开一个编辑器，它的内容来自页面真正在显示的那个项目。
- 拖动排版滑块时，版面会即时变化，等滑块停稳后才写入文件，不再在拖动的每一步都写一次。
- 无论电脑使用哪种区域设置，名称的折叠方式都一样。
- 围栏代码、表格，以及嵌套在其他区块里的区块，现在都按页面理解它们的方式来处理。计入写作字数时是这样，回车的行为也是这样。

## [0.12.0]

### 新增

- 没有计时，字数照样算。没有写作时段在进行时，你写下的字数会记在写下的那一天。所以在正文里写了一个早上，不管有没有为它开启时段，都算在那一天。每一天按项目和设备各存一份记录，放在时段记录旁边。这些字数会汇入今日字数、近期趋势、年度贡献、日历，以及每日、每周和每月目标。专注、摸鱼、总时长、时段数、写作速度、一天中的时辰分布和写作阶段，仍然只来自时段。毕竟没有计时的一天，本来就没有时间可报。**在写作时段之外记录字数**决定这些记不记，另有一条同名命令。关闭它只会停止记录，已有的档案不受影响，已经记下的日子照常可读。
- 写作时段暂停期间，以及番茄钟休息期间写下的字数，也会这样记下来。计时仍然冻结，这些字数也不会算进时段的时长。所以停下来想一想，或者让休息多持续一会儿，其间写下的字都不会再漏记。

### 变更

- 一处改动算不算写作，现在看它从哪里来，而不是看它落在笔记的哪个部分。在表单、工作台面板或渲染出的字段区块里输入的文字，会在保存时计入。所以角色的动机和正文里的一段话分量相同。由插件自身、迁移、修复或同步重写的笔记，只会重设基准，不计给任何人。正是这一点，让别的设备上的写作不会算进这台设备的当天字数。界面上显示的笔记字数不变，仍然不计插件写入的区块。

## [0.11.0]

### 新增

- 状态栏会统计你眼前的文字：正在写的笔记、你选中的一段，或者光标所在的标记区段。它统计的是页面上显示的内容，而不是底下的 Markdown。所以语法、插件写入的区块和笔记自己的标题都不计入。悬停提示会把总数拆成字数、含空格与不含空格的字符数、非亚洲语言单词数和亚洲语言字符数。**字数统计规则**决定按哪一种算法计数：微软 Word、晋江或起点。**标题计入字数**决定标题行算不算写作。**统计项目字数**会给出两个数字，一个是整个项目的，一个是仅正文稿的。
- 写作时段有三种计时方式：正计时、倒计时，或者工作与休息交替的番茄钟。你可以从状态栏或命令面板开启时段，也可以让它在进入专注模式时自动开始。时段把自己的时间分为专注、摸鱼和暂停。所有数字都由时间戳算出，而不是数计时器跳了多少下。所以合上电脑的两小时，和逐秒盯着的两小时，判定结果完全一样。字数按笔记逐篇计入，以每篇笔记在时段开始时的字数为基准。暂停期间发生的改动只会重设基准，不计入这个时段的成绩。
- **数据统计**是工作台里的一个面板，用数据回看你的项目。其中的**写作时段**标签页，开头是当天的目标、专注计时和今日总结。往下依次是最近 7 到 180 天的趋势、整年的贡献格和日历。接着是每周与每月目标，它们会随各自周期的天数伸缩。你还能看到写作真正发生在一天中的哪些时辰，以及时间在构思、初稿、修改与校对之间怎样分配。每份读数都只针对一个项目，范围由你选择：整个项目，或者仅正文稿。每日目标则有自己的范围，所以改变图表显示的内容，不会挪动目标本身。
- **打开写作统计**会把当天的目标、计时和总结放进一个独立的侧栏，让数据就在正文旁边，而不是压在下面。另外还有八条命令。它们可以用三种计时中的任意一种开始时段，暂停或停止正在进行的时段，以及切换读数所用的统计范围。
- **写作时段**分组下有十一项设置。其中有字数统计规则、新时段默认的计时方式，以及多久没有编辑就从专注转为摸鱼。还有整个项目与仅正文稿各自的每日目标，以及每周从哪一天开始、日期如何书写。
- 时段记录保存在项目自己的目录里，位于 `70_工具/71_数据统计/711_写作时段` 之下，每台设备每月一个 JSON 文件。两处安装永远不会写入同一个文件，所以同步时没有什么需要合并。被崩溃或退出打断的时段，会在插件下次载入时补完并归档。

### 变更

- 一句话概述下方的长度提示，现在遵循**字数统计规则**。它得出数字的方式，和状态栏里的数字相同。

## [0.10.0]

### 新增

- 项目可以归档了。在项目管理器的行内菜单中选择**归档项目**，整个文件夹就会移入 `Snowflake Archive`。这个文件夹与各个项目并列，而不在任何项目之内。管理器列表底部也新增了**归档**分区，用来存放归档的项目。笔记本身没有任何改动，也不会留下断链，因为项目引用的一切都在它自己的文件夹里。恢复会把项目送回原处，如果原来的名称已被占用，会为它另取一个未被使用的名称。用文件管理器手动移入或移出，效果完全相同。归档只是一个位置，而不是一套机制。
- 世界观和词表现在也能从命令面板使用了。**添加世界观笔记**和**打开世界观数据库**会先问你要哪个种类。然后对你选的那一类，做角色与场景那两条命令一直在做的事，自建种类同样适用。**创建世界观种类**会打开添加种类的对话框。**添加类别**、**添加世界状态**和**添加关系**会先问清条目属于哪一类，再把它添加到那里。这些命令会先问种类，而不是写死某一类，因为每个项目都有自己的种类，打开期间也可以随时增删。
- 自由模式，有一项设置和**切换自由模式**命令。开启后，工作台会收起十个步骤和进度，只保留你真正写入的内容。角色和场景会并入侧栏的世界观列表，各有自己的图标和计数。它们的面板也去掉了步骤编号、状态和提示，读起来就是两份普通的笔记清单。关闭后，这套方法会原样回来，因为这个模式只改变呈现方式。步骤收起期间，正文流仍可以用**打开正文流**命令打开。

### 变更

- 较长的成员表单，标题和按钮始终触手可及。对话框不再整体滚动：标题行和进度状态固定在顶部，取消和创建按钮固定在底部，只有中间的字段会移动。滚动条位于对话框自己的留白里，所以字段的右边界仍与上方的标题、下方的按钮对齐。
- 词表树和自定义字段表格里的菜单项改为**打开**，不再叫打开笔记，与各成员行的说法一致。

### 修复

- 高度超出窗口的表单对话框，又可以滚动了。项目对话框和重命名对话框此前保留了一条规则，让字段无法收缩。窗口较矮时，最后几个字段和下方的按钮都够不着，也找不到滚动条。
- 获得焦点的字段，现在能画出完整的边框光晕。此前对话框的滚动区，会裁掉光晕靠近字段边界的那一侧。
- 管理器打开时更改项目根目录，归档列表也会一起重新载入。此前列表仍显示上一个根目录里的归档项目，恢复其中一项，还会把项目移进新的根目录。
- 手动把项目拖入或拖出 `Snowflake Archive`，插件都能察觉。此前把项目拖出后，它会从各处的列表中消失，直到别的操作唤醒插件。而拖入时，已打开的正文标签页还会继续写入一个已经不在原处的项目。
- 在管理器中归档或恢复后，不会再用移动之前读到的项目列表来重绘。此前这可能让同一个项目同时出现在归档和活动两处。
- 列表上方的计数与下方各行的菜单按钮，现在对齐在同一条竖线上，词表树和自定义字段表格都是如此。

## [0.9.0]

### 新增

- 任何成员笔记都可以带上自定义字段。每个字段由一个标题和你写在下面的内容组成。字段在成员表单里以卡片的形式添加和排序，存放在笔记自己的区段里。插件不会往里面写任何东西，也不会拿它们做别的事。所以这个故事需要、而内置字段没有的一切，都可以放在这里。
- 世界观种类可以自己建了。每个项目自带时间、地点和物品三类，侧栏里还可以再添加最多三十二类。门派、语言、某项技术，凡是这个故事还要记住的，都可以。每个自建种类都有自己的文件夹、侧栏面板、表格、数据库视图和三份词表。它的图标按名称从 Lucide 中挑选，另有一句话说明它的用途。重命名种类会移动它的文件夹，并改写指向它的所有链接。删除前会先说明这样做的代价。
- 自定义字段模板，每类成员各有一个文件夹。模板是一篇存放一组字段的笔记，放在该种类三份词表旁边的第四个文件夹里。侧栏新增的**自定义字段**面板按种类列出模板，可以在这里添加、编辑和删除。任何成员表单都能把刚刚填好的字段导出为模板，如果会替换同名模板，会先告诉你。在表单中选定的模板会记为该种类的默认值，之后新建这类笔记时，字段就已经就位。已有字段的笔记则保留原有内容，只补上缺少的那些。

### 变更

- 笔记升至 schema 3。蓝色的**较旧的项目格式**提示和它的**更新**按钮，仍会一次把早先的笔记更新到当前版本。
- 关系记录现在必须写明它指向的笔记。缺少对象时，表单不会保存，并会标出缺少对象的那张卡片，方便你在长表单里找到。此前写下的记录，读取和显示都和从前一样。只有在下次保存那篇笔记时，表单才会要求补上缺少的对象。
- 记录的值现在写在一个可以换行、可以拉高的字段里，和自定义字段的内容用的是同一种字段。记录在笔记中只占一行，所以你输入的换行，保存时会读作空格。

## [0.8.1]

### 变更

- 词表搜索没有结果时，分隔线会收起。控制这一点的样式，现在依据插件给浏览区加上的类，不再用检查浏览区内容的选择器。外观和行为都没有任何变化。被替换的 `:has()` 选择器，正是插件审查会警告的那一类，因为页面一有变化，浏览器就要大范围地重新检查它。

## [0.8.0]

### 新增

- 世界观笔记：时间、地点和物品加入角色与场景的行列，成为项目的成员。每一类都有自己的文件夹、数据库视图，以及工作台侧栏新分组里的一张表格。表单则和其他成员一样。条目可以有别名、类别、进度状态和描述。它的笔记也和其他笔记一样：属性在上，生成的概览在正文里，你的文字在其后。
- 任何成员都可以书写状态与关系记录行。每一行以词表中的标签开头，用链接写出对象、地点、时间和起止，后面是自由的文字。记录行在表单里以卡片编辑，选择器可以当场创建还不存在的对象。它们保存为普通的 Markdown 标注块，停用插件后读起来也一模一样。
- 每一类成员都有三份词表：类别、状态和关系，以文件夹树的形式逐层扩展。每个词条都是一个文件夹，里面有一篇与它同名的笔记。因此指向词条的链接和其他链接一样可以解析，关系图里的词条也以自己的名字出现。侧栏的三个词表面板，可以跨全部五类成员浏览词表。你可以折叠和搜索，在树旁完整阅读一个词条，并看到用到它的一切。你还可以添加子项，重命名时会改写所有引用，删除前会先说明代价。
- 角色的定位现在是它的一个类别。主角、配角和次要角色会按项目语言预置，更深层的词条由你自己决定。把精灵放进「种族／精灵」，把家族放进「家族／主角」，都不会被当作定位来读取。角色数据库按定位链接分组。
- 场景的时间和地点现在是笔记，不再是文字。选择方式和出场角色一样，还不存在的可以就地创建。
- 健康检查会顺着项目提到的每一篇笔记查下去。词条的笔记不见了、链接指向不存在的词条、重命名后留下的旧显示名、指向空处的记录行，都会分别报告。每一项修复只修补报告里数出的那些问题，不多也不少。
- 蓝色提示「较旧的项目格式」位于较新格式警告的旁边。只要有任何笔记出自旧版本，它就会出现，无论是角色、场景、世界观条目、概述与大纲、正文笔记，还是素材与存档。它的「更新」按钮会一次把这些笔记全部更新到当前版本，并说明跳过了什么。命令「更新旧格式的笔记」在命令面板中做同样的事，重复运行也不会改变任何东西。
- 插件自己的文件，由插件自己维护。工作台显示项目的那一刻，缺失的系统模板会静默补建，过期的会静默替换，因为它们本来就是生成的。整套模板现在也包含了此前缺失的 061 世界观模板。只有在你点了「更新」按钮之后，你的笔记才会改变。
- 表格可以显示进度状态和操作列，两者各有一项设置和一条命令。另有一项设置，决定从字段新建笔记时，是先打开表单还是直接创建。

### 变更

- 笔记使用架构 2。角色定位从旧的类型键移入了类别链接，成员属性按每类固定的顺序排列。概览以进度状态结尾，记录区段作为带标题的标注块，紧跟在概览下方。
- 「将字段概览写入角色与场景笔记」更名为「更新旧格式的笔记」。命令的标识没有变，所以绑定过的快捷键照常可用。
- 项目没有变化时，重复的项目加载会直接使用同一份快照。在三百个角色、三千个场景的规模下，以前表单、面板和刷新每次都要花三分之一秒，现在只需约一毫秒。只有真正发生变化时，才需要重建一次。
- 成员行的操作收进了一个菜单，表格每一行显示什么，由你来选择。

### 修复

- 插件读不懂的记录行会原样保留，作为提示性报告列出，绝不改写。只有一端是链接的起止、纯文字的词项、值里出现的连接词，都保持你写下的样子。
- 重命名词条时，会改写每一处引用，包括属性和记录行里的目标与显示名。只是同名的无关笔记不会受到波及，因为不带路径的名称只在种类相符的地方匹配。
- 迁移只读取 0.7.0 写下的内容。数据库里的定位表，按它在 0.7.0 中的拼写来改写。迁移经过的每篇笔记都会盖上版本戳。任何逻辑都不依赖只有开发版本才产生过的格式。
- 修复报告的就是它实际做了的事。一项修复如果什么都没做成，会如实说明。健康检查的计数也经得起复查。

## [0.7.0]

### 新增

- 角色笔记和场景笔记会在正文中显示自己的字段，作为写作区上方的一份概览。标签和取值都使用项目语言，视点人物和出场角色是链接。整块内容由笔记自己的属性生成。它是普通的 Markdown，在阅读视图、实时预览和源码模式下看起来都一样，停用插件后也依然可读。属性面板会截断过长的键名，而且不论项目用什么语言，都只显示英文。这份概览正是为了解决这个问题。
- 概览会自动保持最新。在工作台或属性面板里修改字段，都会重写概览。直接在块内输入的文字，会按属性中的内容还原。编辑器会拒绝块内的编辑，并提示你应该去哪里修改。
- 已有的笔记可以按需加上概览。角色表和场景表上方会出现一行提示，统计此前写下的笔记有多少篇，并能一次为它们全部加上概览。命令「将字段概览写入角色与场景笔记」也能为当前项目做同样的事。在此之前，这些笔记照常依据属性工作，也不会被报告为损坏。
- 生成的数据库视图会自动扩充。打开数据库时，笔记里有而数据库还没列出的属性，都会新增一列，你自己添加的属性也一样。你排好的列和视图会保持原样。
- 「打开数据库」旁的菜单里新增了「重置数据库」，它会按当前模板重写这个数据库。重写前会先询问，因为文件中新增的视图和排列会被替换。

### 变更

- 场景的冲突改为存放在属性里，不再是正文中的一个区段。这样，场景表、搜索、数据库视图和概览显示的才是同一份内容。在此之前写下的场景，仍从原处读取冲突，直到为它添加概览为止。
- 场景数据库新增了冲突列，并翻译了两种不指向具体角色的视点。角色数据库的「全部角色」视图会列出角色表的全部字段，不再只有四项。此前建好的数据库，可以通过「重置数据库」获得这些改动。
- 新建角色笔记的第三步区段，标题改为「第三步 · 一段式故事梗概」，与这一步写入的内容一致。已经写下的笔记保留原有标题。
- 从表格打开步骤笔记时，除了这一步所填的正文，概览也会一并高亮。

### 修复

- 修复正在编辑器中打开的笔记时，不必先关闭边界保护。这项保护针对的是手动输入，此前却连插件自己的写入也一起拒绝。结果编辑器仍显示旧内容，还可能把旧内容写回去，盖过修复的结果。
- 从工作台打开步骤笔记时，对应的区段会移到页面中部。Obsidian 会在笔记打开后，随即恢复它自己的滚动位置。此前的居中发生在这之前，所以被这次滚动带走了。

## [0.6.0]

### 新增

- 角色表和场景表可以滚动整份列表，只绘制视野内的行。即使有三百个角色或三千个场景，工作台也毫无负担。共用同一张表的步骤，也共用同一个滚动位置。在第 3、5、7 步之间，或第 8、9 步之间切换，屏幕上仍是同样的那几行。
- 每张表上方新增了搜索框和筛选器。角色可以按姓名、类型和一句话故事概述查找，场景可以按名称、视点、时间、地点、冲突和出场角色查找。筛选器可以把角色限定为某一类型，或把场景限定为某一视点。右侧的计数会显示列表还剩多少条。筛选生效时，拖动会暂停，因为中间的行都被隐藏了。
- 每一行的菜单都能精确地移动这一行。菜单里有「上移」「下移」、按序号移动的「移动到位置…」，以及按名称查找目标的「移动到某项之后…」。「在其后插入角色」和「在其后插入场景」会把新条目放在这一行下方，而不是列表末尾。这些操作不受距离限制，筛选时也照常可用。
- 角色表也有了顺序列，与场景表一致。

### 变更

- 两张表使用同一套列宽，并占满窗口剩余的高度。一句话故事概述和冲突会完整显示，不再截成一行。滚动条位于表格旁边、表头下方，不再压在行上。
- 打开项目时，文件没有变化的笔记会沿用已解析的结果。笔记被重命名或删除后，旧的结果也会随之丢弃。在三千个场景的规模下，原本要一秒才能打开的工作台，现在只要十分之一秒。

### 修复

- 用方向键走进较长的章节时，你跨过的那条线会保持不动，直到这一章完成自身的测量。刚载入的章节会在片刻间修正各行的高度，此前落点会随之漂移。

## [0.5.1]

### 变更

- 专注模式会淡化或隐藏应用的部分界面。实现这些效果的样式，现在依据插件给每个窗格加上的类，不再用检查窗格内容的选择器。外观和行为都没有任何变化。被替换的 `:has()` 选择器，正是插件审查会警告的那一类，因为页面一有变化，浏览器就要大范围地重新检查它们。

## [0.5.0]

### 新增

- 打字机滚动：你正在写的那一行始终停在页面中部，移动的是页面。用鼠标点击时，你点的词仍会留在指针下方，从第一次按键起才开始居中。它默认开启，每一章的标题栏里都有它的按钮，也可以用命令开关。
- 专注模式：写作时，除了你正在写的段落，其余一切都会淡化。淡化的范围包括这篇笔记的其余部分、相邻的笔记，以及应用的其余界面。四档逐级加深：「开」让工作台保持明亮，「深度」让工作台也一起淡化。「仅正文」会全屏只显示正文，隐藏笔记路径和顺序编号，并收起两侧面板。每一章标题栏里的按钮可以逐档切换，四条命令可以直接设为某一档。**正文流**设置中的滑杆，会在你选择时说明每一档的含义。离开正文流时，应用会恢复原样，回来时专注模式也随之恢复。
- 方向键可以从一篇笔记走进下一篇。在第一行或最后一行按上下键，或在第一个或最后一个字符处按左右键，光标就会越过分隔线，进入相邻的笔记。你跨过的那条线，在屏幕上保持不动。

### 修复

- 光标被滚出页面后再按方向键，页面会量好距离，一次回到光标处。此前编辑器按自己的推算滚动，可滑动窗口早已改变了页面。结果按一下键，就可能把你甩过好几篇笔记。
- 即使滚动到让窗口滑动的程度，键盘也不会再脱离你正在写的笔记。现在只有真正换了位置的笔记才会移动，光标所在的编辑器不会在写作途中被移出页面。

### 变更

- **正文流**下的设置更简洁了：名称更短，每条描述一句话、占一行，两个滑杆的样式也一致了。

## [0.4.1]

### 修复

- 点击正文中的某个词，光标会落在这个词上，即使所点的词之间夹着 Markdown 语法也一样。正文显示在页面上时，不带强调标记、标题标记和链接地址，也不带软换行的换行符。所以凡是跨过这些内容的片段，都无法在文件中找到，只能改按点击的高度来放置光标。章节越长，落点离那个词就越远，在一章的结尾处最为明显。现在会先撇开语法，再把这些词与原文比对，光标就落在被点中的那个字上。
- 在一小段加粗文字或链接旁边点击，不会再把页面甩到笔记顶端。此前用于查找的词，只截取到所点内容的边界，而一小段内容太短，便无从查起。
- 如果一章中有重复出现的句子，会取你点中的那一处，而不是笔记中的第一处。
- 两篇笔记之间的那条线，现在提供的是此刻正文允许的操作，而不是画线时允许的操作。此前，如果项目原本只有一篇笔记，后来又新增了第二篇，那条线仍会提示没有可合并的内容。要关掉正文流再重新打开，它才会更新。合并时给出的名称，也停留在画线那一刻那篇笔记的名字。
- 第一篇笔记上方的那条线也可以插入笔记了，和其他每篇笔记下方的线一样。此前，它是正文中唯一什么都不提供的线。
- 最后七处由浏览器绘制的悬浮提示，改用了插件自己的提示。它们是正文中笔记的路径、第十步给出的那篇笔记、角色的名称与一句话故事线、场景的名称与冲突，以及选择器中的标签。

### 变更

- 类型检查现在会让源码守住插件所声明的语言版本。此前，一处 Node 类型声明让源码用上了高于该版本的方法。这类用法本会毫无提示地通过编译，并随插件发布。行为没有任何变化。

## [0.4.0]

### 新增

- 正文流：你可以把整部初稿当作连续的一页来读写，而每一章仍是独立的 Markdown 笔记。点击某一章，它就会就地变成编辑器，光标落在你点的那个词上。转到另一章时，前一章又变回排版后的正文。写着当前章名的那一行会一直停在页首，直到下一章把它顶走。
- 项目的正文由它实际拥有的笔记组成，不再是一篇名为「初稿」的笔记。每篇笔记用 `snowflake-manuscript-sequence` 记录自己的位置，因此移动或重命名笔记，都不会改变它的阅读顺序。已有项目无需任何改动：只有一篇初稿的项目，就是由一篇笔记构成的正文。
- 你可以在正在读的这一章前后插入新的一章，也可以在光标处把正在写的一章拆成两章，或者把下一章并入这一章。合并前会先询问，因为三者之中只有它会让一篇笔记消失。
- 随处都能打开：第十步的**打开正文流**会带你回到上次写作的那篇笔记。也可以从命令面板打开，或在文件列表中右键任意一篇正文笔记。
- 十条正文命令。它们可以打开与关闭正文流、前往下一篇或上一篇，或回到正文流打开时所在的笔记。还可以在前后插入笔记、在光标处拆分，以及切换每篇笔记那一行显示的内容。其中七条只在当前视图是正文流时提供。打开正文流的命令在打开过项目之后即可使用，两条切换命令则随时可用。
- **正文流**下的三项设置：正在读的那一篇每侧各保留多少篇笔记，是否显示笔记的文件路径，以及是否显示它所存的顺序编号。
- 健康检查会报告缺失、无法读取或被两篇笔记共用的正文位置。这三种问题的修复方式相同：保留正文当前的阅读顺序，并把它妥善写下来。frontmatter 以下的内容不会被改动。

### 变更

- 整个插件的悬浮提示，都改用 Obsidian 自己的提示，不再用浏览器的。

### 修复

- 原本会同时出现两个悬浮提示，现在只剩一个。此前有十七处控件同时设置了无障碍标签和浏览器 title，导致 Obsidian 的提示和浏览器的提示叠在一起。这些控件是项目切换器、各步骤按钮、健康检查、表格中的标记与警告，以及工具栏按钮。另外还有项目管理器中的控件，和工作台自身的标签页。

## [0.3.2]

### 修复

- 重命名项目后，它的链接不会再失效。Obsidian 会重写被重命名文件夹里的所有链接，把链接缩短，并去掉 `.md`。但插件仍把所存的文本当作文件路径来读。于是初稿明明就在链接所指的位置，却被报告为缺失。打开场景时，视点人物和人物列表都会被清空，保存后两者一并丢失。现在链接会按 Obsidian 的方式解析。
- 场景只会指向本项目中的角色。此前，只要另一个项目用了同名角色，它就会「抢走」原项目场景中的链接。这是因为名称一旦被重复使用，缩短形式的链接就不再唯一了。
- 在插件之外重命名项目文件夹，不会再悄无声息。这种情况会被报告出来，并可以一键把文件夹改回项目名称。如果想保留新的文件夹名称，请改为重命名项目本身。
- 角色或场景的文件名或标题与所存名称不一致时，会明确指出是文件名还是标题，并在表格中标出对应的行。
- 初稿标题不再包含项目名称，因为项目重命名时，并没有任何机制会同步更新它。

### 新增

- 健康检查会分别指出所存链接可能出现的每一种问题，并分别修复。有的路径本应是 wiki 链接，却写成了纯文本。有的链接被缩短到要依赖名称的唯一性。有的链接会打开其他项目的笔记，有的指向已不存在的笔记，还有的仍带有文件扩展名。

### 变更

- 链接按 Obsidian 的写法写入，不再带有它从不显示的 `.md`。初稿链接也和其他链接一样，用笔记名称作为显示文本。已有项目中所存的链接保持原样，两种写法都能读取。
- 由于初稿模板有了变化，已有项目会提示一次「模板已过期」。修复只需点一下，也不会改动你写下的任何内容。

## [0.3.1]

### 修复

- 移除了一处 JavaScript 方法调用。这个方法高于本插件的目标语言版本，会让调用的返回值无法解析出类型。行为没有任何变化。源码现在可以在所声明的目标版本下通过类型检查。

## [0.3.0]

### 新增

- 场景的视点人物和人物字段，改为输入即筛选的选择器。输入时，候选角色的范围会随之缩小。如果项目中还没有这个角色，也可以直接在字段里创建，不用离开场景表单。
- 角色表和场景表的末尾新增了添加行。读到列表末尾时，可以直接在那里继续添加，不必回到长列表上方的按钮。
- 拒绝重名。角色、场景和项目都不能使用同类中已有的名称，输入时，字段下方就会给出说明。仅在大小写或空格上不同的名称，会被视为同一个名称，因为笔记文件名也是如此。

### 变更

- 启动 Obsidian 或重新加载插件后，工作台会定位到第一个尚未完成的步骤。同一次使用期间，它会停留在你最后选择的步骤。
- **重命名项目**与**创建项目**使用同一套对话框，只是少了语言字段，不再另用一套布局。
- 设置页与项目管理器中的项目根目录使用同一个字段。

### 修复

- 刷新后，滚动位置和展开的区段都会保留。项目在后台发生变化时，工作台不再跳回顶部。
- 删除仍被场景引用的角色时，会先列出这些场景，再把该角色从它们的人物列表中移除，不再留下无法解析的链接。
- 每个可滚动的面板都会预留滚动条的宽度，无论滚动条是否显示。所以添加第一个撑满面板的角色时，面板里已有的内容不会再被压窄。
- 表格单元格会为它能容纳的段落留出空间。
- 窄工作台不再出现只有几像素宽的横向滚动条。
- 打开其他项目的工作台时，不再先短暂显示上一个项目。
- 建议列表会列出全部匹配项，不再止于五十条。列表的宽度与所属字段一致。窗口或分栏调整大小时，列表会关闭，而不是停留在字段原来的位置。

## [0.2.0]

### 新增

- 角色与场景的 Bases 视图。每个项目都会在角色和场景文件夹中生成 `角色总览.base` 与 `场景总览.base`。它们只筛选本项目的笔记，并按工作台维护的顺序排序。已有项目会在下次健康检查时补齐。
- 角色和场景面板中新增了**打开数据库**按钮，就在**添加角色**与**添加场景**旁边。如果数据库文件已被删除，打开时会重新生成。
- 新增**打开角色数据库**与**打开场景数据库**命令。
- 新增缺少数据库的健康检查项，可以在健康检查器中修复。

### 变更

- 角色类型列按项目语言显示。笔记中保存的仍是统一的取值，所以笔记依然可以移植。

## [0.1.1]

### 修复

- 重命名角色或场景时，笔记文件会一起重命名，笔记标题也会更新。这样工作台、文件列表和笔记本身就能保持一致。
- 重命名角色时，场景中保存的相关链接会一并刷新。视点人物和人物条目会显示新名称，而不是旧名称。

### 新增

- 新增一个健康检查项：笔记的文件名或标题与笔记中保存的名称不一致时，可以在健康检查器中修复。

## [0.1.0]

- 首个公开发布版本。
