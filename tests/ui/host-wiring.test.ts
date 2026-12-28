import { describe, expect, it } from 'vitest';

import main from '../../src/main.ts?raw';

/**
 * What the plugin's start-up wires, read off its source. The hooks
 * themselves are tested where they can be called; that they are hung on
 * the app at all is only said here, and a hook left unwired fails nothing
 * else: every typed word waiting on a timer would be lost at a quit with
 * the rest of the suite green.
 */
describe('what the plugin hangs on the app as it starts', () => {
	it('settles for a quit and for going out of sight once the layout is ready', () => {
		expect(main).toContain('\t\t\tthis.registerVaultListeners();\n\t\t\tthis.registerSettling();\n');
		expect(main).toContain("this.app.workspace.on('quit', (tasks) => {\n\t\t\t\tholdQuit(tasks, this.settleForQuit(), window);");
		expect(main).toContain("this.registerDomEvent(this.app.workspace.containerEl.win, 'pagehide', (event) => {");
		expect(main).toContain('if (doc.hidden && !this.pageLeaving) this.settleOutOfSight();');
	});

	it('counts the vault\u2019s changes from the moment the project service is made', () => {
		expect(main).toContain('this.register(this.watchVault());');
	});

	it('saves the explorer\u2019s own choices without counting them as a change to what a dashboard draws', () => {
		for (const choice of [
			'saveOrders: (next) => {\n\t\t\t\tthis.settings.explorerOrders = next;\n\t\t\t\tthis.armSettingsSave();',
			'saveToggle: (key, value) => {\n\t\t\t\tthis.settings[key] = value;\n\t\t\t\tthis.armSettingsSave();',
			'saveFolds: (paths) => {\n\t\t\t\tthis.settings.explorerImmersiveFolds = [...paths];\n\t\t\t\tthis.armSettingsSave();',
			'if (foldsMoved) this.settings.explorerImmersiveFolds = folds;\n\t\tthis.armSettingsSave();',
		]) {
			expect(main).toContain(choice);
		}
	});

	it('writes a note made beside another into the order its folder was dragged into, and has the rows sorted again', () => {
		// A record left as it was means the folder was never arranged, or the
		// place means nothing there: nothing is saved and nothing sorted. A
		// note that stood in the folder already is taken from where it stood,
		// so it is never named twice.
		expect(main).toContain(
			'\t\tthis.projects.manuscript.onSegmentPlaced = (path, place, standing) => {\n' +
				'\t\t\tconst orders = (standing ? moveInOrders : placeInOrders)(this.settings.explorerOrders, path, place);\n' +
				'\t\t\tif (orders === this.settings.explorerOrders) return;\n' +
				'\t\t\tthis.settings.explorerOrders = orders;\n' +
				'\t\t\tthis.armSettingsSave();\n' +
				'\t\t\tthis.explorer?.ordersChanged();\n' +
				'\t\t};',
		);
	});

	it('tells the sessions and the history of a note taken into a project where it lay', () => {
		// The sessions read it afresh, so its first keystroke is not credited
		// with the whole note, and the history says it came by the plugin's hand.
		expect(main).toContain(
			'\t\tthis.projects.repository.onManagedFileAdopted = (path, content) => {\n' +
				'\t\t\tthis.sessions.noteAdopted(path);\n' +
				'\t\t\tthis.history.noteCreated(path, content, false);\n' +
				'\t\t};',
		);
	});

	it('hands the app its panes drawn, for the picture of the last session to wait on', () => {
		// The layout's callback ends by handing back the dashboards drawn and
		// the streams read: the app, from 1.15.1, lifts its picture only then.
		expect(main).toContain(
			'\t\t\tconst dashboards = this.drawDashboardsOnShow();\n',
		);
		expect(main).toContain(
			'\t\t\treturn Promise.all([dashboards, this.streamsOnShowRead()]).then(\n\t\t\t\t() => undefined,\n\t\t\t\t() => undefined,\n\t\t\t);\n\t\t});\n\t}\n\n\tonunload(): void {',
		);
		// The project in front is made the current one behind the dashboards alone.
		expect(main).toContain(
			'\t\t\tvoid dashboards\n\t\t\t\t.then(() => this.activateProjectLeaf(this.app.workspace.getMostRecentLeaf()))\n',
		);
	});

	it('draws the dressed exports, and tells a caller the author\u2019s choices as they stand', () => {
		// The service says what stands in a Word file and never touches a
		// window: without this line every such export is refused.
		expect(main).toContain('this.projects.exporter.rich = this.richExportPort();');
		// The local API writes every format the plugin does, so a call that
		// names none is told the author's own, whichever it is.
		expect(main).toContain('exportDefaults: () => this.exportOptions(),');
		// What prints a PDF is asked for at each export and not kept, so a
		// phone answers that it has none, and a print that gave no file is
		// a failure the author is told of, never an empty file.
		expect(main).toContain(
			'\t\t\tget pdf() {\n\t\t\t\tconst parts = shell();\n\t\t\t\treturn parts === null ? null : print(parts);\n\t\t\t},',
		);
		expect(main).toContain("if (printed === null) throw new Error('The sheet could not be printed.');");
		// The margin is said in inches, as the print reads it, from the paper the sheet was cut for.
		expect(main).toContain('PAPER_SHEETS[paper].margin / 25.4,');
		// A picture is drawn in the main window's page under the look every
		// dressed file wears, on a canvas no larger than this device's holds:
		// a phone's engine answers a canvas too large with an empty one. A
		// taller picture is written a strip at a time, to no more than one
		// file may hold on this device, and squeezed by the platform's stream.
		expect(main).toContain(
			'\t\tthis.pictures ??= imageDrawer({\n\t\t\tdoc: () => this.app.workspace.containerEl.doc,\n\t\t\tlook: () => this.exportLook(),\n\t\t\tlimits: () => (isMobileDevice() ? IMAGE_LIMITS.mobile : IMAGE_LIMITS.desktop),\n\t\t\tfile: () => (isMobileDevice() ? IMAGE_FILE_LIMITS.mobile : IMAGE_FILE_LIMITS.desktop),\n\t\t\tsqueezer: pngSqueezer,\n\t\t});',
		);
		// The one drawer writes the files and shows them first, so what the
		// dialog shows is what is written.
		expect(main).toContain('\t\t\timages: this.pictureDrawer(),');
		expect(main).toContain('previewImageExport(this.app, t, this.pictureDrawer(), {');
		// The height the author asks every picture to be, or none, goes
		// with every export, and so do the two marks and how the watermark
		// is set.
		for (const line of [
			'imageHeight: this.settings.exportImageHeight,',
			'watermark: this.settings.exportWatermark,',
			'author: this.settings.exportAuthor,',
			'watermarkStyle: exportWatermarkStyle(this.settings),',
		]) {
			expect(main, line).toContain(`\t\t\t${line}`);
		}
		// A PDF's watermark is part of its sheet, and its author's line and
		// its page's number are the print's own footer: nothing of a sheet
		// stands in a margin.
		expect(main).toContain(
			'\t\t\t\t\texportSheet(document, look, paper, marks.watermark, marks.style),\n\t\t\t\t\tPAPER_SHEETS[paper].margin / 25.4,\n\t\t\t\t\texportSheetFooter(marks, look, paper),',
		);
		// Whether the pages are numbered goes with every export, as the author has it.
		expect(main).toContain('\t\t\tpageNumbers: this.settings.exportPageNumbers,');
		// Pictures are looked at before they are written: closing the dialog
		// writes nothing, and what it answered is what the export goes by.
		expect(main).toContain(
			"\t\tif (options.format === 'png') {\n\t\t\tconst chosen = await this.chooseImageExport(project, scope, options, t);\n\t\t\tif (chosen === null) return;\n\t\t\toptions = chosen;\n\t\t} else if (options.format === 'pdf') {\n\t\t\tconst chosen = await this.choosePdfExport(project, scope, options, t);\n\t\t\tif (chosen === null) return;\n\t\t\toptions = chosen;\n\t\t}",
		);
		// The pages of a PDF are printed for the dialog by the print that
		// writes the file, and read by the app's own reader. A device with
		// nothing to print with is not asked: the export goes on, to say so.
		expect(main).toContain(
			'\t\tconst print = this.richExportPort().pdf;\n\t\tif (print === null) return options;',
		);
		expect(main).toContain('\t\t\t{ print, read: readPdf },');
		// What they exported with is kept as the settings, and saved only
		// where it differs from what stood: the marks by the one keeper both
		// dialogs share, and each dialog's own choices beside them.
		expect(main).toContain(
			'\t\t\tsameWatermarkStyle(exportWatermarkStyle(settings), choice.watermarkStyle)\n\t\t) {\n\t\t\treturn false;\n\t\t}',
		);
		expect(main.split('const marked = this.keepExportMarks(choice);').length - 1).toBe(2);
		// The pictures of a cut note are numbered by the switch a PDF's pages are, so the pictures' dialog keeps it too.
		expect(main).toContain(
			'\t\t\tmarked ||\n\t\t\tsettings.exportImageHeight !== choice.imageHeight ||\n\t\t\tsettings.exportPageNumbers !== choice.pageNumbers\n\t\t) {\n\t\t\tsettings.exportImageHeight = choice.imageHeight;\n\t\t\tsettings.exportPageNumbers = choice.pageNumbers;\n\t\t\tthis.armSettingsSave();\n\t\t}\n\t\treturn { ...options, ...choice };',
		);
		// Each dialog is handed every document the export would draw, as the
		// service lists them, and is not opened where there is none.
		expect(main.split('\t\t\tdocuments = await this.projects.exporter.shown(project, scope, options);').length - 1).toBe(2);
		expect(main.split('\t\tif (documents.length === 0) return options;').length - 1).toBe(2);
		expect(main).toContain(
			'\t\t\tmarked ||\n\t\t\tsettings.exportPaperSize !== choice.paper ||\n\t\t\tsettings.exportPageNumbers !== choice.pageNumbers\n\t\t) {\n\t\t\tsettings.exportPaperSize = choice.paper;\n\t\t\tsettings.exportPageNumbers = choice.pageNumbers;\n\t\t\tthis.armSettingsSave();\n\t\t}\n\t\treturn { ...options, ...choice };',
		);
		expect(main.split('\t\t\tthis.armSettingsSave();\n\t\t}\n\t\treturn { ...options, ...choice };').length - 1).toBe(2);
		// A caller of the local API is shown nothing: its export is planned
		// from what it named and never passes either dialog.
		expect(main.split('this.chooseImageExport(').length - 1).toBe(1);
		expect(main.split('this.choosePdfExport(').length - 1).toBe(1);
		// The pictures are counted while the files are planned, so a page
		// that cannot lay a note out is said, and not thrown at nobody.
		expect(main).toContain(
			"\t\t\tif (options.format === 'png') {\n\t\t\t\tconsole.error('Snowflake: an export could not be laid out', error);\n\t\t\t\tnew Notice(t('errors.exportFailed'));\n\t\t\t\treturn;\n\t\t\t}",
		);
	});

	it('hears the index read a note again, for the snapshots and for the dashboards', () => {
		for (const event of ['changed', 'deleted']) {
			expect(main).toContain(
				`this.app.metadataCache.on('${event}', (file) => {\n\t\t\t\tthis.projects.indexMoved(file.path);\n\t\t\t\tthis.touchDashboardData();`,
			);
		}
	});
});

/**
 * What the plugin does as it is switched off, read off its source for the
 * same reason: the unload reaches every service the plugin has and cannot be
 * called here, and a step left out of it fails nothing else.
 */
describe('what the plugin does as it goes', () => {
	it('takes its marks off the app\u2019s own containers last of all', () => {
		// Last, after every listener is off and every view has gone, so
		// nothing can lay a mark again behind it.
		const from = main.indexOf('\tonunload(): void {');
		const to = main.indexOf('\tasync onExternalSettingsChange(): Promise<void> {');
		expect(from).toBeGreaterThan(-1);
		expect(to).toBeGreaterThan(from);
		expect(main.slice(from, to).trimEnd().endsWith('\t\tthis.unmarkModeContainers();\n\t}')).toBe(true);
	});
});
