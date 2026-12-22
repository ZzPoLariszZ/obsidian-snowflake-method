import {
	fontFamilyValue,
	namedFontFaces,
	presentationStyle,
	resolveExportLook,
	type EastAsianScript,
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

/** One character of each writing set a character at a time, and a language written in it. */
const SAMPLES: Readonly<Record<EastAsianScript, { sample: string; lang: string }>> = {
	cjk: { sample: '\u6c38', lang: 'zh-CN' },
	kana: { sample: '\u3042', lang: 'ja' },
	hangul: { sample: '\ud55c', lang: 'ko' },
};
/** The side of the square a sample is drawn in, and the size it is drawn at. */
const TILE = 32;

/**
 * The first named face that draws each writing's characters itself, or null
 * for a writing none of them draws, where the page takes whatever the
 * device has.
 *
 * A window never says which faces it holds, so each is asked by drawing. A
 * character is drawn under the face with one generic family behind it, and
 * again with another behind it. Where the two drawings differ, it was the
 * family behind that drew, and the face has no such character.
 *
 * Each writing is drawn on a canvas of its own that says a language written
 * in it. A generic family is a different face for each language, and with
 * no language said, a device draws a missing character the same way behind
 * every face it holds, so nothing would ever differ. A device that draws
 * both families with one face shows no difference either, and the first
 * named face is kept there, as it is where nothing can be drawn.
 */
function drawnFaces(
	sheet: HTMLElement,
	faces: readonly string[],
): Record<EastAsianScript, string | null> | null {
	if (faces.length === 0) return { cjk: null, kana: null, hangul: null };
	let blind = false;
	const first = (script: EastAsianScript): string | null => {
		const { sample, lang } = SAMPLES[script];
		const canvas = sheet.createEl('canvas', { attr: { lang } });
		canvas.width = TILE * 2;
		canvas.height = TILE * 2;
		const pen = canvas.getContext('2d', { willReadFrequently: true });
		if (pen === null) {
			blind = true;
			return null;
		}
		const drawing = (face: string, behind: string): Uint8ClampedArray => {
			pen.clearRect(0, 0, canvas.width, canvas.height);
			pen.font = `${String(TILE)}px ${fontFamilyValue(face)}, ${behind}`;
			pen.fillText(sample, TILE / 2, TILE * 1.5);
			return pen.getImageData(0, 0, canvas.width, canvas.height).data;
		};
		const draws = (face: string): boolean => {
			const one = drawing(face, 'serif');
			const other = drawing(face, 'sans-serif');
			return one.every((value, index) => value === other[index]);
		};
		return faces.find(draws) ?? null;
	};
	const found = { cjk: first('cjk'), kana: first('kana'), hangul: first('hangul') };
	return blind ? null : found;
}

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
			eastAsianFaces: drawnFaces(sheet, namedFontFaces(presentation.fontFamily)),
		};
		return resolveExportLook(presentation, measured);
	} finally {
		sheet.remove();
	}
}
