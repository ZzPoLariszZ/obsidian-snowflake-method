import {
	presentationStyle,
	resolveExportLook,
	type ExportLook,
	type ManuscriptPresentation,
	type MeasuredLook,
	type MeasuredText,
} from '../domain';

/** A length the window resolved to pixels, or null for anything else it said. */
function pixels(value: string): number | null {
	const said = value.trim();
	if (!said.endsWith('px')) return null;
	const parsed = Number.parseFloat(said);
	return Number.isFinite(parsed) ? parsed : null;
}

function read(win: Window, el: HTMLElement): MeasuredText {
	const style = win.getComputedStyle(el);
	const weight = Number.parseFloat(style.fontWeight);
	return {
		fontSize: pixels(style.fontSize),
		lineHeight: pixels(style.lineHeight),
		marginTop: pixels(style.marginTop),
		marginBottom: pixels(style.marginBottom),
		weight: Number.isFinite(weight) ? weight : null,
		italic: style.fontStyle === 'italic' || style.fontStyle.startsWith('oblique'),
	};
}

const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const;

/**
 * The look the dressed formats wear, measured in a window.
 *
 * A setting left at the theme's has no number of its own: the text's size,
 * its line and the column's width are whatever the theme says, and a
 * heading's size and weight are the theme's alone, since the settings say
 * nothing of headings. So a page is stood up out of sight under the classes
 * the stream's rendered half wears, with the settings' own properties on
 * it, and asked. What it answers is what the stream shows, with a theme, a
 * snippet and the app's own font settings all counted, and no rule of the
 * stylesheet is said a second time here.
 *
 * The page is taken down again before this answers, whatever happens.
 */
export function measureExportLook(
	doc: Document,
	presentation: ManuscriptPresentation,
): ExportLook {
	const win = doc.defaultView;
	if (win === null) return resolveExportLook(presentation, null);
	const sheet = doc.body.createDiv({
		cls: 'snowflake-method-export-probe snowflake-method-segment-body',
	});
	try {
		for (const [name, value] of Object.entries(presentationStyle(presentation).properties)) {
			if (value !== null) sheet.style.setProperty(name, value);
		}
		const column = sheet.createDiv({ cls: 'snowflake-method-export-probe-column' });
		const page = sheet.createDiv({
			cls: 'snowflake-method-segment-rendered markdown-rendered',
		});
		// A first paragraph nobody reads, so nothing that is read stands
		// first, where a theme takes the room above a block away.
		page.createEl('p', { text: 'Aa' });
		const headings = HEADINGS.map((tag) => page.createEl(tag, { text: 'Aa' }));
		const body = page.createEl('p', { text: 'Aa' });
		const bold = body.createEl('strong', { text: 'Aa' });
		const measured: MeasuredLook = {
			fontFamily: win.getComputedStyle(body).fontFamily,
			width: pixels(win.getComputedStyle(column).width),
			body: read(win, body),
			boldWeight: read(win, bold).weight,
			headings: headings.map((heading) => read(win, heading)),
		};
		return resolveExportLook(presentation, measured);
	} finally {
		sheet.remove();
	}
}
