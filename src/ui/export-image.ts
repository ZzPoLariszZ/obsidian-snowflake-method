import {
	AUTHOR_INK,
	AUTHOR_SIZE,
	IMAGE_GROUND,
	IMAGE_INK,
	IMAGE_REACH_EM,
	IMAGE_SCALE,
	IMAGE_STRIP,
	IMAGE_STRIP_GUARD,
	STRETCH_SLACK,
	cutImageRows,
	dressedLead,
	drawUnits,
	exportLanguageTag,
	graphemeSpans,
	imageFits,
	imageHeight,
	imageMargin,
	imageRoom,
	imageRows,
	isDrawnApart,
	isOpeningMark,
	isPunctuation,
	lineBands,
	onOneLine,
	ownBox,
	pageNumberText,
	pictureSpan,
	pngFile,
	pngRows,
	stretchBefore,
	trimmedShift,
	sameWatermarkStyle,
	watermarkGrid,
	watermarkInk,
	watermarkTiles,
	type DrawUnit,
	type ExportDocument,
	type ExportLook,
	type ImageBand,
	type ImageBlock,
	type ImageBox,
	type ImageDress,
	type ImageLimits,
	type PageMarks,
	type PngSqueezer,
	type StandsBefore,
	type WatermarkGrid,
} from '../domain';

/**
 * A document as pictures.
 *
 * Nothing in a page can be told to become an image, so a picture is drawn
 * by hand in two steps. The note is first laid out in the page itself, out
 * of sight: a sheet as wide as the text column, dressed by the look, with
 * the page's own engine breaking the lines, spacing a justified one and
 * choosing a font for every character. The sheet is then asked where each
 * word fell, and the words are drawn on a canvas at those places, in the
 * same fonts.
 *
 * So whatever the page can show, the picture shows, a font from a theme or
 * a snippet included, and the same code draws on a desktop, a tablet and a
 * phone. What the two engines the app runs on do differently is met here:
 *
 * - A word broken over two lines is drawn in the pieces the page made of
 *   it, with the hyphen the page added, which is no part of the text.
 * - Where two marks meet and the page sets one in half its square, a
 *   canvas would draw it whole, so a mark that opens is drawn back to where
 *   its ink stands on the page.
 * - A justified line shares its spare room out among its characters, and
 *   moves one along inside its box where what stands before it took no
 *   share. The page answers with the box alone, so the share is reckoned
 *   from how much wider than its character the box stands. For a mark,
 *   which may stand in half its square, the page is asked a second time
 *   how wide it stands with nothing stretched.
 * - A baseline is measured and never reckoned: a mark of no size stands on
 *   it in a line of each kind of text, and says where it is. It is then
 *   drawn on a whole pixel of the canvas, where a page sets it.
 * - One engine answers to a fraction of a pixel and the other in whole
 *   pixels, so on the second a word may stand up to a pixel from where
 *   the page has it.
 *
 * A note is one picture however long it is. One a canvas can hold is
 * drawn on a canvas and made a file by the page. A taller one is drawn a
 * strip at a time on a canvas of an ordinary size, and its file is written
 * by hand from the strips, each drawn from the same places on the same
 * whole pixels, so no seam shows where two of them meet.
 *
 * Where the author would sooner have several pictures than one tall one,
 * a note too long for one picture of the height they asked for is cut as
 * a book is into pages: every picture is that very height, each filled to
 * the last line it holds, and the last is left empty under its text. A
 * note that fits one such picture is left as tall as its text. A picture
 * taller than a canvas is written in strips here too, so the height holds
 * on every device that can write one, and on another the pictures are as
 * tall as a canvas.
 *
 * A note kept whole is cut all the same where it is taller than a canvas
 * on a device with nothing to write a tall file with, or past what a
 * picture's file may hold at all: between two paragraphs, into pictures
 * each as tall as its text. How many pictures a note makes is told from
 * the lines alone, which is quick, so the files can be named before
 * anything is drawn.
 *
 * Three marks may be drawn on a picture with its text. A watermark is the
 * same few words laid across the whole picture, leaning, under the text
 * and light enough to read through. The author's line stands in the
 * border under the text, at the text's left edge, and at its right edge a
 * picture of a note cut to a height says which it is and of how many, as
 * the foot of a page does. None takes any room, so a picture is as large
 * with them as without, and a note is cut in the same places.
 */

const ROOT = 'snowflake-method-export-image';
const PROPERTY = '--snowflake-method-image-';

/** How long the fonts a sheet asks for are waited on before it is measured as it stands. */
const FONT_WAIT_MS = 3000;

/**
 * What draws a document as pictures. The dress says whether a long note is
 * cut into several and how tall each of them is, and what is drawn on each
 * with its text. The two calls for one document are told the same height.
 */
export interface ImageDrawer {
	/** How many pictures the document takes. */
	count(document: ExportDocument, dress: ImageDress): Promise<number>;
	/** One of them, by its place, of as many as `count` said. */
	draw(document: ExportDocument, index: number, count: number, dress: ImageDress): Promise<ArrayBuffer>;
	/**
	 * The document's pictures as they would be written, to be looked at
	 * before any is: cut into pictures of the height given, or kept whole
	 * for none.
	 */
	preview(document: ExportDocument, height: number | null): Promise<ImagePreview>;
}

/**
 * A document's pictures laid out and not yet written. A picture may be far
 * taller than anything that can be held as pixels, so it is never drawn
 * whole: whoever shows it asks for the stretch in view. The marks are told
 * at each drawing, since they take no room and the same layout serves any.
 */
export interface ImagePreview {
	/** Each picture's size, in its own pixels. */
	readonly pictures: readonly { width: number; height: number }[];
	/**
	 * Draws the rows of one picture from `top` for `tall` onto a canvas of
	 * the caller's, which is made as large as the stretch. No more rows than
	 * one strip holds are drawn at a time.
	 */
	paint(index: number, top: number, tall: number, onto: HTMLCanvasElement, marks: PageMarks): void;
	/** Gives up what the preview holds. Nothing is drawn after. */
	release(): void;
}

export interface ImageDrawerDeps {
	/** The page the sheet is stood up in. */
	doc: () => Document;
	/** The look, read when a document is laid out. */
	look: () => ExportLook;
	/** What a canvas can hold on this device. */
	limits: () => ImageLimits;
	/** What one picture's file may hold on this device, where a note is kept whole. */
	file: () => ImageLimits;
	/**
	 * Opens what squeezes a picture written a strip at a time, or answers
	 * null where this device has nothing that does. No picture is then
	 * taller than a canvas.
	 */
	squeezer: () => PngSqueezer | null;
}

/** A length as the styles say it, to a thousandth of a pixel. */
const px = (value: number): string => `${String(Math.round(value * 1000) / 1000)}px`;

/** How one stretch of text is set: its place among the headings, nought for a paragraph, and its dress. */
interface FaceSpec {
	level: number;
	bold: boolean;
	italic: boolean;
}

/** A kind of text as a canvas is told it, and how far under the top of its letters its baseline lies. */
interface Face {
	font: string;
	rise: number;
}

/** A text of the sheet, the kind of text it is, and which of its block's lines it stands on, as the author broke them. */
interface StoodText {
	node: Text;
	face: string;
	line: number;
}

interface StoodBlock {
	heading: boolean;
	/** One line of it. */
	lineHeight: number;
	/** Whether wide spaces of the author's own stand before its first words. */
	led: boolean;
	texts: StoodText[];
}

/** One call to the canvas: the words, where they begin, and the baseline they sit on. */
interface Stroke {
	text: string;
	x: number;
	y: number;
	font: string;
}

/** One picture of a document: the stretch of the column it shows, and what is drawn in it. */
interface Piece extends ImageBand {
	strokes: Stroke[];
}

interface Layout {
	/** The picture's width and the border around its text, in CSS pixels. */
	width: number;
	margin: number;
	/** How far from its baseline anything drawn may stand, in CSS pixels. */
	reach: number;
	/** The text's own size and family, which a mark is set by. */
	size: number;
	family: string;
	/**
	 * How tall every picture is, in its own pixels, where the note is cut
	 * to a height the author asked for. Null where each picture is as tall
	 * as its text.
	 */
	fixed: number | null;
	pieces: Piece[];
}

const faceKey = (spec: FaceSpec): string =>
	`${String(spec.level)}${spec.bold ? 'b' : ''}${spec.italic ? 'i' : ''}`;

/** A heading's level as the look counts them, and nought for a paragraph. */
function levelOf(kind: 'heading' | 'paragraph', level: number): number {
	return kind === 'heading' ? Math.min(6, Math.max(1, Math.round(level))) : 0;
}

/**
 * An empty sheet, out of sight, in the document's language: what the
 * note is stood up in, and what a canvas stands in while it is drawn on,
 * since a canvas takes the language of where it stands and a font draws
 * some characters differently for one language than for another.
 */
function standRoot(doc: Document, document: ExportDocument): HTMLElement {
	const root = doc.body.createDiv({ cls: ROOT });
	const language = exportLanguageTag(document.language, document.script);
	if (language !== null) root.setAttribute('lang', language);
	return root;
}

/** One block of the sheet, empty, dressed for its level. */
function standBlock(parent: HTMLElement, look: ExportLook, level: number): HTMLElement {
	const el = parent.createDiv({ cls: `${ROOT}-block` });
	const heading = level > 0 ? look.headings[level - 1] : undefined;
	if (heading === undefined) return el;
	el.addClass(`${ROOT}-heading`);
	const set = (name: string, value: string): void => {
		el.style.setProperty(`${PROPERTY}heading-${name}`, value);
	};
	set('size', px(heading.fontSize));
	set('line', px(heading.lineHeight));
	set('weight', String(Math.round(heading.weight)));
	set('style', heading.italic ? 'italic' : 'normal');
	set('before', px(heading.before));
	// Under a heading the page keeps the heading's own room, and the
	// paragraph below keeps its gap above itself. The two fall into one
	// another, so the heading is given the whole of the larger.
	set('after', px(heading.after + look.paragraphGap));
	return el;
}

/** Words in one dress, and the text node that holds them. */
function standRun(parent: HTMLElement, spec: FaceSpec, words: string): Text {
	const span = parent.createSpan({ cls: `${ROOT}-run` });
	if (spec.bold) span.addClass(`${ROOT}-bold`);
	if (spec.italic) span.addClass(`${ROOT}-italic`);
	const node = parent.doc.createTextNode(words);
	span.append(node);
	return node;
}

/**
 * The document stood up in the sheet as the look sets it: a block for each
 * heading and paragraph, a break where the author broke a line, and the
 * words in runs. Nothing stands between two notes, since a picture is of
 * one note.
 */
function standSheet(
	root: HTMLElement,
	document: ExportDocument,
	look: ExportLook,
): { blocks: StoodBlock[]; faces: Map<string, FaceSpec> } {
	const set = (name: string, value: string): void => {
		root.style.setProperty(`${PROPERTY}${name}`, value);
	};
	set('width', px(look.width));
	set('font', look.fontFamily);
	set('size', px(look.fontSize));
	set('line', px(look.lineHeight));
	set('gap', px(look.paragraphGap));
	set('indent', `${String(look.indent)}em`);
	set('align', look.justify ? 'justify' : 'start');
	set('hyphens', look.hyphenate ? 'auto' : 'manual');
	set('bold', String(Math.round(look.boldWeight)));
	const blocks: StoodBlock[] = [];
	const faces = new Map<string, FaceSpec>();
	for (const note of document.notes) {
		for (const block of note.blocks) {
			const level = levelOf(block.kind, block.level);
			const el = standBlock(root, look, level);
			if (blocks.length === 0) el.addClass(`${ROOT}-first`);
			const texts: StoodText[] = [];
			let led = false;
			block.lines.forEach((line, at) => {
				if (at > 0) el.createEl('br');
				// The wide spaces an author sets a line in with are kept, as typed.
				const lead = dressedLead(line.lead);
				if (lead.length > 0) {
					el.append(el.doc.createTextNode(lead));
					led ||= at === 0;
				}
				for (const run of line.runs) {
					if (run.text.length === 0) continue;
					const spec = { level, bold: run.bold === true, italic: run.italic === true };
					const face = faceKey(spec);
					faces.set(face, spec);
					texts.push({ node: standRun(el, spec, run.text), face, line: at });
				}
			});
			blocks.push({
				heading: level > 0,
				lineHeight: look.headings[level - 1]?.lineHeight ?? look.lineHeight,
				led,
				texts,
			});
		}
	}
	return { blocks, faces };
}

/**
 * Waits for the fonts the sheet asks for. Measuring it lays it out, which
 * is what sends for a font nothing on the page has used yet, and a sheet
 * measured before its font came would be drawn in the font that did.
 */
async function settled(doc: Document, root: HTMLElement): Promise<void> {
	root.getBoundingClientRect();
	const fonts = (doc as { fonts?: FontFaceSet }).fonts;
	const win = doc.defaultView;
	if (fonts === undefined || win === null) return;
	await Promise.race([
		fonts.ready.then(() => undefined),
		new Promise<void>((resolve) => {
			win.setTimeout(resolve, FONT_WAIT_MS);
		}),
	]);
}

/** Where the page says a stretch of a text stands, counted from a corner. */
function boxesOf(
	range: Range,
	node: Text,
	start: number,
	end: number,
	origin: { left: number; top: number },
): ImageBox[] {
	range.setStart(node, start);
	range.setEnd(node, end);
	return Array.from(range.getClientRects(), (rect) => ({
		left: rect.left - origin.left,
		right: rect.right - origin.left,
		top: rect.top - origin.top,
		bottom: rect.bottom - origin.top,
	}));
}

/** A canvas's font set, or a plain one of the same size where the canvas will not read what it is told. */
function fontFor(pen: CanvasRenderingContext2D, look: ExportLook, spec: FaceSpec): string {
	const heading = spec.level > 0 ? look.headings[spec.level - 1] : undefined;
	const size = px(heading?.fontSize ?? look.fontSize);
	const weight = String(Math.round(spec.bold ? look.boldWeight : (heading?.weight ?? 400)));
	const leaning = spec.italic || (heading?.italic ?? false) ? 'italic ' : '';
	return readableFont(
		pen,
		`${leaning}${weight} ${size} ${look.fontFamily}`,
		`${leaning}${weight} ${size} sans-serif`,
	);
}

/** A font as a canvas is told it, or the plain one where the canvas will not read it. */
function readableFont(pen: CanvasRenderingContext2D, wanted: string, plain: string): string {
	// A font the canvas cannot read leaves the one before it standing.
	const marker = '7px monospace';
	pen.font = marker;
	pen.font = wanted;
	return pen.font === marker ? plain : wanted;
}

/**
 * Each kind of text the sheet holds, as a canvas is told it, with its
 * baseline measured: a line of that kind is stood up under the note, a
 * mark of no size at its end, which stands on the baseline, and the
 * distance down to it from the top of the letters is read.
 */
function measureFaces(
	root: HTMLElement,
	look: ExportLook,
	specs: ReadonlyMap<string, FaceSpec>,
	range: Range,
	pen: CanvasRenderingContext2D,
): Map<string, Face> {
	const origin = { left: 0, top: 0 };
	const faces = new Map<string, Face>();
	for (const [key, spec] of specs) {
		const line = standBlock(root, look, spec.level);
		const node = standRun(line, spec, 'x');
		const mark = line.createSpan({ cls: `${ROOT}-mark` });
		const top = boxesOf(range, node, 0, node.length, origin)[0]?.top;
		const rise = top === undefined ? 0 : mark.getBoundingClientRect().bottom - top;
		faces.set(key, { font: fontFor(pen, look, spec), rise });
		line.remove();
	}
	return faces;
}

/** The hyphen a font draws at a line's end: the proper one where the page used it, the keyboard's where not. */
function hyphenFor(pen: CanvasRenderingContext2D, font: string, width: number): string {
	pen.font = font;
	const proper = pen.measureText('\u2010').width;
	const plain = pen.measureText('-').width;
	return Math.abs(proper - width) <= Math.abs(plain - width) ? '\u2010' : '-';
}

/**
 * A word the page broke over two lines or more, in the pieces it made of
 * it. Each character is asked for by itself and the pieces are put
 * together again line by line, so each is drawn whole and keeps its font's
 * own spacing. A hyphen the page added is drawn where the page says it
 * stands. An engine that does not answer for the hyphen apart counts it
 * with the letters before it, and there the piece stands wider on the page
 * than its letters are, by a hyphen, which is then drawn after them.
 */
function brokenWord(
	range: Range,
	text: StoodText,
	unit: DrawUnit,
	face: Face,
	origin: { left: number; top: number },
	pen: CanvasRenderingContext2D,
): Stroke[] {
	const words = text.node.data;
	const parts: { text: string; first: ImageBox; last: ImageBox }[] = [];
	const hyphens: ImageBox[] = [];
	for (const span of graphemeSpans(words.slice(unit.start, unit.end))) {
		const from = unit.start + span.start;
		const to = unit.start + span.end;
		const letter = words.slice(from, to);
		const found = ownBox(boxesOf(range, text.node, from, to, origin));
		const open = parts[parts.length - 1];
		if (found === null) {
			// Nothing to see, but it may shape the letters beside it.
			if (open !== undefined) open.text += letter;
			continue;
		}
		for (const added of found.added) {
			const known = hyphens.some(
				(hyphen) => onOneLine(hyphen, added) && Math.abs(hyphen.left - added.left) < 0.5,
			);
			if (!known) hyphens.push(added);
		}
		if (open !== undefined && onOneLine(open.first, found.own)) {
			open.text += letter;
			open.last = found.own;
		} else {
			parts.push({ text: letter, first: found.own, last: found.own });
		}
	}
	const strokes: Stroke[] = parts.map((part) => ({
		text: part.text,
		x: part.first.left,
		y: part.first.top + face.rise,
		font: face.font,
	}));
	for (const hyphen of hyphens) {
		strokes.push({
			text: hyphenFor(pen, face.font, hyphen.right - hyphen.left),
			x: hyphen.left,
			y: hyphen.top + face.rise,
			font: face.font,
		});
	}
	parts.slice(0, -1).forEach((part) => {
		if (hyphens.some((hyphen) => onOneLine(hyphen, part.first))) return;
		pen.font = face.font;
		const drawn = pen.measureText(part.text).width;
		const over = part.last.right - part.first.left - drawn;
		if (over <= pen.measureText('-').width / 2) return;
		strokes.push({
			text: hyphenFor(pen, face.font, over),
			x: part.first.left + drawn,
			y: part.first.top + face.rise,
			font: face.font,
		});
	});
	return strokes;
}

/** A word or a character of the sheet as the page set it. */
interface Placed {
	text: StoodText;
	unit: DrawUnit;
	piece: string;
	/** A character or a mark that is drawn by itself. */
	apart: boolean;
	/** One character and no more, which a justified line may have moved inside its box. */
	single: boolean;
	/** Every box the page answers for it, which say what line it begins on and what line it ends on. */
	boxes: ImageBox[];
	/** The box it is drawn at, or null for a word the page broke over two lines. */
	own: ImageBox | null;
	/** What a broken word draws, piece by piece. */
	broken: Stroke[] | null;
	/** Whether something that is not drawn, a space, parts it from what was placed before it. */
	gap: boolean;
	/** How wide it stands where no line is stretched, where the page was asked. */
	natural: number | null;
}

/**
 * Everything one block draws, as the page set it: each word and each
 * character with the boxes the page answers for it. A word the page broke
 * is taken apart here and now, while the sheet stands as the page drew it.
 */
function placeBlock(
	range: Range,
	block: StoodBlock,
	faces: ReadonlyMap<string, Face>,
	origin: { left: number; top: number },
	pen: CanvasRenderingContext2D,
): Placed[] {
	const placed: Placed[] = [];
	let gap = block.led;
	for (const text of block.texts) {
		const face = faces.get(text.face);
		if (face === undefined) continue;
		const words = text.node.data;
		let end = 0;
		for (const unit of drawUnits(words)) {
			gap ||= unit.start > end;
			end = unit.end;
			const piece = words.slice(unit.start, unit.end);
			const boxes = boxesOf(range, text.node, unit.start, unit.end, origin);
			// Nothing to see, so whatever stood before it stands before the next.
			if (boxes.length === 0) continue;
			const apart = isDrawnApart(piece);
			const own = apart ? (ownBox(boxes)?.own ?? null) : boxes.length === 1 ? (boxes[0] ?? null) : null;
			placed.push({
				text,
				unit,
				piece,
				apart,
				single: apart || graphemeSpans(piece).length === 1,
				boxes,
				own,
				broken: own === null ? brokenWord(range, text, unit, face, origin, pen) : null,
				gap,
				natural: null,
			});
			gap = false;
		}
		gap ||= end < words.length;
	}
	return placed;
}

/**
 * Asks the page once more how wide each mark stands with no line
 * stretched. On a justified line a box is wider than what stands in it by
 * its share of the line's spare room, and only its width with that share
 * taken away tells a mark set in half its square from one set whole. The
 * lines break where they broke before: a line is stretched after it is
 * broken.
 */
function askNaturals(
	root: HTMLElement,
	range: Range,
	placed: readonly (readonly Placed[])[],
	origin: { left: number; top: number },
): void {
	root.addClass(`${ROOT}-unstretched`);
	for (const block of placed) {
		for (const unit of block) {
			if (!unit.apart || !isPunctuation(unit.piece)) continue;
			const { node } = unit.text;
			const own = ownBox(boxesOf(range, node, unit.unit.start, unit.unit.end, origin))?.own;
			if (own !== undefined) unit.natural = own.right - own.left;
		}
	}
}

/** The box something placed begins with, on the line it begins on, or the one it ends with, on the line it ends on. */
function edgeBox(unit: Placed, edge: 'first' | 'last'): ImageBox | undefined {
	if (unit.own !== null) return unit.own;
	let found: ImageBox | undefined;
	for (const box of unit.boxes) {
		if (found === undefined) found = box;
		else if (onOneLine(box, found)) {
			if (edge === 'first' ? box.left < found.left : box.right > found.right) found = box;
		} else if (edge === 'first' ? box.top < found.top : box.top > found.top) found = box;
	}
	return found;
}

/**
 * Everything one block draws: each word and each character at its place.
 * `boxed` says the block is a paragraph, whose first line begins after the
 * box that indents it, and `stretched` that its lines are justified.
 */
function strokesOf(
	placed: readonly Placed[],
	boxed: boolean,
	stretched: boolean,
	faces: ReadonlyMap<string, Face>,
	pen: CanvasRenderingContext2D,
	alone: Map<string, number>,
): Stroke[] {
	/** How wide a canvas draws something by itself. */
	const widthOf = (piece: string, font: string): number => {
		const key = `${font}\n${piece}`;
		let width = alone.get(key);
		if (width === undefined) {
			pen.font = font;
			width = pen.measureText(piece).width;
			alone.set(key, width);
		}
		return width;
	};
	/** How much wider than itself something stands on its line. */
	const stretchOf = (unit: Placed): number => {
		const face = faces.get(unit.text.face);
		if (unit.own === null || face === undefined) return 0;
		return unit.own.right - unit.own.left - (unit.natural ?? widthOf(unit.piece, face.font));
	};
	const strokes: Stroke[] = [];
	placed.forEach((unit, at) => {
		if (unit.broken !== null) {
			strokes.push(...unit.broken);
			return;
		}
		const face = faces.get(unit.text.face);
		const own = unit.own;
		if (face === undefined || own === null) return;
		let x = own.left;
		if (unit.apart && isOpeningMark(unit.piece)) {
			x -= trimmedShift(unit.natural ?? own.right - own.left, widthOf(unit.piece, face.font));
		}
		const stretch = stretched && unit.single ? stretchOf(unit) : 0;
		if (stretch > STRETCH_SLACK) {
			const before = placed[at - 1];
			const after = placed[at + 1];
			const tail = before === undefined ? undefined : edgeBox(before, 'last');
			const head = after === undefined ? undefined : edgeBox(after, 'first');
			let stands: StandsBefore;
			if (before === undefined) {
				// A paragraph's first words stand right after the box that indents it.
				stands = unit.gap ? 'gap' : boxed && unit.text.line === 0 ? 'plain' : 'nothing';
			} else if (tail === undefined || !onOneLine(tail, own)) stands = 'nothing';
			else if (unit.gap) stands = 'gap';
			else stands = stretchOf(before) > STRETCH_SLACK ? 'stretched' : 'plain';
			x += stretchBefore(stretch, stands, head === undefined || !onOneLine(own, head));
		}
		strokes.push({ text: unit.piece, x, y: own.top + face.rise, font: face.font });
	});
	return strokes;
}

/**
 * A document laid out: the pictures it is cut into, and, where they are
 * asked for, what each draws. The sheet is taken down again before this
 * answers, whatever happens.
 */
async function layOut(
	doc: Document,
	document: ExportDocument,
	look: ExportLook,
	limits: ImageLimits,
	tallest: number | null,
	drawn: boolean,
): Promise<Layout> {
	const root = standRoot(doc, document);
	try {
		const { blocks, faces: specs } = standSheet(root, document, look);
		await settled(doc, root);
		const range = doc.createRange();
		const corner = root.getBoundingClientRect();
		const origin = { left: corner.left, top: corner.top };
		const measured: ImageBlock[] = blocks.map((block) => ({
			heading: block.heading,
			lines: lineBands(
				block.texts.flatMap((text) => boxesOf(range, text.node, 0, text.node.length, origin)),
				block.lineHeight,
			),
		}));
		const rows = imageRows(measured);
		if (rows.length === 0) throw new Error('The note could not be laid out.');
		const margin = imageMargin(look.fontSize);
		const width = look.width + 2 * margin;
		const largest = Math.max(look.fontSize, ...look.headings.map((level) => level.fontSize));
		const reach = Math.ceil(largest * IMAGE_REACH_EM);
		const room = imageRoom(limits, width, margin, tallest);
		const whole = cutImageRows(rows, room);
		// A note too long for one picture of the height asked for is cut as a
		// book is into pages. One that fits is left as tall as its text.
		const paged = tallest !== null && whole.length > 1;
		const starts = paged ? cutImageRows(rows, room, true) : whole;
		const pieces = starts.map((start, index): Piece => {
			const last = (starts[index + 1] ?? rows.length) - 1;
			return { ...pictureSpan(rows[start]?.top ?? 0, rows[last]?.bottom ?? 0), strokes: [] };
		});
		// A line taller than the room would be cut off by a height held to, so
		// none is held for it. A stretch is widened to whole pixels, which may
		// carry it a part of one past the room.
		const fixed =
			paged && pieces.every((piece) => piece.bottom - piece.top <= room + 1)
				? imageHeight(limits, width, tallest)
				: null;
		const laid = { width, margin, reach, size: look.fontSize, family: look.fontFamily, fixed, pieces };
		if (!drawn) return laid;
		const pen = root.createEl('canvas').getContext('2d');
		if (pen === null) throw new Error('This page has no canvas to draw on.');
		const faces = measureFaces(root, look, specs, range, pen);
		const placed = blocks.map((block) => placeBlock(range, block, faces, origin, pen));
		if (look.justify) askNaturals(root, range, placed, origin);
		const alone = new Map<string, number>();
		blocks.forEach((block, at) => {
			const strokes = strokesOf(placed[at] ?? [], !block.heading, look.justify, faces, pen, alone);
			for (const stroke of strokes) pieceAt(pieces, stroke.y)?.strokes.push(stroke);
		});
		return laid;
	} finally {
		root.remove();
	}
}

/** The picture a baseline falls in: the one whose stretch holds it, or the nearest. */
function pieceAt(pieces: readonly Piece[], y: number): Piece | undefined {
	let nearest: Piece | undefined;
	let least = Number.POSITIVE_INFINITY;
	for (const piece of pieces) {
		if (y >= piece.top && y <= piece.bottom) return piece;
		const away = y < piece.top ? piece.top - y : y - piece.bottom;
		if (away < least) {
			least = away;
			nearest = piece;
		}
	}
	return nearest;
}

/**
 * How large one picture is, in canvas pixels: the height held to where a
 * note is cut to one, and otherwise as tall as its text and the border
 * above and below it.
 */
function pieceSize(layout: Layout, piece: Piece): { width: number; height: number } {
	return {
		width: Math.round(layout.width * IMAGE_SCALE),
		height: layout.fixed ?? Math.round((piece.bottom - piece.top + 2 * layout.margin) * IMAGE_SCALE),
	};
}

/** What is drawn on one picture besides its text, planned once for the picture. */
interface PlannedMarks {
	/**
	 * The watermark's words, the font and the ink they are drawn in, how
	 * far the pen is turned for them, and the grid they are laid on.
	 */
	watermark: { text: string; font: string; ink: string; turn: number; grid: WatermarkGrid } | null;
	/**
	 * The author's line and its font, with where it begins and how high its
	 * middle stands, in the picture's own pixels, and how wide it may run,
	 * in CSS pixels.
	 */
	author: { text: string; font: string; x: number; y: number; room: number } | null;
	/**
	 * Which picture of how many this is, in the author's line's own font,
	 * with where it ends and how high its middle stands, in the picture's
	 * own pixels.
	 */
	number: { text: string; font: string; x: number; y: number } | null;
}

/** Which of a document's pictures one is, counted from nought, and of how many. */
interface Place {
	index: number;
	count: number;
}

/** A canvas's font for a mark: the text's own family, upright and of a plain weight. */
function markFont(pen: CanvasRenderingContext2D, family: string, size: number): string {
	return readableFont(pen, `400 ${px(size)} ${family}`, `400 ${px(size)} sans-serif`);
}

/**
 * The marks of one picture so large, in its own pixels. A watermark's grid
 * is laid by how wide the canvas itself draws the words. The foot stands
 * at the middle of the picture's bottom border, on a whole pixel, however
 * far over it the text ends: the author's line from the text's left edge,
 * and against its right edge which picture this is, where the note is cut
 * into pictures of one height and they are numbered. The line is left the
 * room the number does not take, with a gap between the two.
 */
function planMarks(
	pen: CanvasRenderingContext2D,
	layout: Layout,
	size: { width: number; height: number },
	dress: ImageDress,
	place: Place,
): PlannedMarks {
	let watermark: PlannedMarks['watermark'] = null;
	if (dress.watermark.length > 0) {
		const { style } = dress;
		const font = markFont(pen, layout.family, style.size);
		pen.font = font;
		watermark = {
			text: dress.watermark,
			font,
			ink: watermarkInk(style),
			// A canvas turns clockwise for a positive angle, and a watermark
			// leans up to the right for one.
			turn: (-style.rotation * Math.PI) / 180,
			grid: watermarkGrid(pen.measureText(dress.watermark).width, style),
		};
	}
	const footSize = layout.size * AUTHOR_SIZE;
	const y = Math.round(size.height - (layout.margin * IMAGE_SCALE) / 2);
	let number: PlannedMarks['number'] = null;
	let taken = 0;
	if (dress.pageNumbers && layout.fixed !== null && place.count > 1) {
		const font = markFont(pen, layout.family, footSize);
		const text = pageNumberText(place.index + 1, place.count);
		pen.font = font;
		// The gap a PDF's foot keeps between its two ends.
		taken = pen.measureText(text).width + footSize * 2;
		number = { text, font, x: Math.round((layout.width - layout.margin) * IMAGE_SCALE), y };
	}
	let author: PlannedMarks['author'] = null;
	if (dress.author.length > 0) {
		author = {
			text: dress.author,
			font: markFont(pen, layout.family, footSize),
			x: Math.round(layout.margin * IMAGE_SCALE),
			y,
			room: Math.max(1, layout.width - 2 * layout.margin - taken),
		};
	}
	return { watermark, author, number };
}

/**
 * The watermark over one stretch of a picture: the rows from `top` for
 * `tall`, in the picture's own pixels. The pen draws in CSS pixels, with
 * the stretch's first row at its origin. Each word's middle stands on a
 * whole pixel of the picture, and a stretch begins on one, so a word two
 * stretches both draw is drawn the same in each.
 */
function layWatermark(
	pen: CanvasRenderingContext2D,
	marks: PlannedMarks,
	width: number,
	top: number,
	tall: number,
): void {
	const mark = marks.watermark;
	if (mark === null) return;
	pen.save();
	pen.fillStyle = mark.ink;
	pen.font = mark.font;
	pen.textAlign = 'center';
	pen.textBaseline = 'middle';
	const tiles = watermarkTiles(mark.grid, width, top / IMAGE_SCALE, (top + tall) / IMAGE_SCALE);
	for (const tile of tiles) {
		pen.save();
		pen.translate(
			Math.round(tile.x * IMAGE_SCALE) / IMAGE_SCALE,
			(Math.round(tile.y * IMAGE_SCALE) - top) / IMAGE_SCALE,
		);
		pen.rotate(mark.turn);
		pen.fillText(mark.text, 0, 0);
		pen.restore();
	}
	pen.restore();
}

/**
 * The picture's foot over one stretch of it, where the stretch is near
 * enough to show any of it: the author's line from the left and the
 * picture's number from the right. A line too long for the room it is
 * left is drawn narrower, and never past it.
 */
function layFoot(
	pen: CanvasRenderingContext2D,
	marks: PlannedMarks,
	top: number,
	tall: number,
	reach: number,
): void {
	const near = (y: number): boolean => y >= top - reach && y <= top + tall + reach;
	const { author, number } = marks;
	if ((author === null || !near(author.y)) && (number === null || !near(number.y))) return;
	pen.save();
	pen.fillStyle = AUTHOR_INK;
	pen.textBaseline = 'middle';
	if (author !== null && near(author.y)) {
		pen.font = author.font;
		pen.textAlign = 'left';
		pen.fillText(author.text, author.x / IMAGE_SCALE, (author.y - top) / IMAGE_SCALE, author.room);
	}
	if (number !== null && near(number.y)) {
		pen.font = number.font;
		pen.textAlign = 'right';
		pen.fillText(number.text, number.x / IMAGE_SCALE, (number.y - top) / IMAGE_SCALE);
	}
	pen.restore();
}

/** One picture drawn and made a file. */
async function drawPiece(
	doc: Document,
	document: ExportDocument,
	layout: Layout,
	piece: Piece,
	dress: ImageDress,
	place: Place,
): Promise<ArrayBuffer> {
	const host = standRoot(doc, document);
	try {
		const canvas = host.createEl('canvas');
		const size = pieceSize(layout, piece);
		canvas.width = size.width;
		canvas.height = size.height;
		const pen = canvas.getContext('2d');
		if (pen === null) throw new Error('This page has no canvas to draw on.');
		const marks = planMarks(pen, layout, size, dress, place);
		pen.fillStyle = IMAGE_GROUND;
		pen.fillRect(0, 0, canvas.width, canvas.height);
		pen.scale(IMAGE_SCALE, IMAGE_SCALE);
		// Under the text, so every letter stands whole over it.
		layWatermark(pen, marks, layout.width, 0, size.height);
		pen.fillStyle = IMAGE_INK;
		pen.textBaseline = 'alphabetic';
		pen.textAlign = 'left';
		let font = '';
		for (const stroke of piece.strokes) {
			if (stroke.font !== font) {
				font = stroke.font;
				pen.font = font;
			}
			// A page sets every baseline on a whole pixel. One engine's canvas
			// does so too and the other's does not, so it is done here for both.
			const y = Math.round((layout.margin + stroke.y - piece.top) * IMAGE_SCALE) / IMAGE_SCALE;
			pen.fillText(stroke.text, layout.margin + stroke.x, y);
		}
		layFoot(pen, marks, 0, size.height, layout.reach * IMAGE_SCALE);
		const blob = await new Promise<Blob | null>((resolve) => {
			canvas.toBlob(resolve, 'image/png');
		});
		// A phone counts every canvas against one small store until its size is given back.
		canvas.width = 0;
		canvas.height = 0;
		// No file is better than an empty one: the export says it failed.
		if (blob === null) throw new Error('The picture could not be made a file.');
		return await blob.arrayBuffer();
	} finally {
		host.remove();
	}
}

/**
 * What draws any stretch of one picture on a canvas kept for it: the rows
 * from `top` for `tall`, in the picture's own pixels, which then stand on
 * the canvas under its spare rows. The canvas is as wide as the picture
 * and at least as tall as the stretch and the spare rows above and below.
 *
 * Every word is drawn from the place and on the whole pixel it would have
 * in one picture, the stretch's own top taken away, and a word near the
 * stretch's edge is drawn too, so two stretches that meet show the two
 * halves of one letter. The marks are drawn by the same rule: the
 * watermark's words that could reach the stretch, from the picture's own
 * grid and each on its whole pixel, and the picture's foot where it is
 * near.
 */
function stretchPainter(
	canvas: HTMLCanvasElement,
	pen: CanvasRenderingContext2D,
	layout: Layout,
	piece: Piece,
	dress: ImageDress,
	place: Place,
): (top: number, tall: number) => void {
	const marks = planMarks(pen, layout, pieceSize(layout, piece), dress, place);
	// Each word with the row of the picture its baseline is drawn on, top
	// to bottom. A page sets every baseline on a whole pixel, as one
	// picture does, and a stretch begins on one, so a baseline is on a
	// whole pixel of every stretch that draws it.
	const words = piece.strokes
		.map((stroke) => ({
			stroke,
			row: Math.round((layout.margin + stroke.y - piece.top) * IMAGE_SCALE),
		}))
		.sort((a, b) => a.row - b.row);
	const reach = layout.reach * IMAGE_SCALE;
	return (top, tall) => {
		pen.setTransform(1, 0, 0, 1, 0, 0);
		pen.fillStyle = IMAGE_GROUND;
		pen.fillRect(0, 0, canvas.width, canvas.height);
		// The stretch's own top row stands under the spare rows.
		pen.setTransform(IMAGE_SCALE, 0, 0, IMAGE_SCALE, 0, IMAGE_STRIP_GUARD);
		layWatermark(pen, marks, layout.width, top, tall);
		pen.fillStyle = IMAGE_INK;
		pen.textBaseline = 'alphabetic';
		pen.textAlign = 'left';
		// The first word near enough to show. The words stand by their rows.
		let first = 0;
		let past = words.length;
		while (first < past) {
			const middle = Math.floor((first + past) / 2);
			if ((words[middle]?.row ?? 0) < top - reach) first = middle + 1;
			else past = middle;
		}
		// The pen may have drawn for another picture since, so its font is told afresh.
		let font = '';
		for (let at = first; at < words.length; at += 1) {
			const word = words[at];
			if (word === undefined || word.row > top + tall + reach) break;
			if (word.stroke.font !== font) {
				font = word.stroke.font;
				pen.font = font;
			}
			pen.fillText(
				word.stroke.text,
				layout.margin + word.stroke.x,
				(word.row - top) / IMAGE_SCALE,
			);
		}
		layFoot(pen, marks, top, tall, reach);
	};
}

/**
 * One picture taller than a canvas, drawn a strip at a time and made a
 * file by hand. One canvas of an ordinary size is drawn on again for each
 * strip and read, and what it shows is handed on to be squeezed before the
 * next is drawn, so no more than a strip is ever held as pixels.
 *
 * A word near a strip's edge is drawn in both strips. The canvas is a few
 * rows taller than the strip above and below, and those rows are drawn on
 * and not read, so no letter is read from where it ran off a canvas. So
 * the strips meet without a seam, in the text and in the marks alike.
 */
async function drawTall(
	doc: Document,
	document: ExportDocument,
	layout: Layout,
	piece: Piece,
	squeezer: PngSqueezer,
	dress: ImageDress,
	place: Place,
): Promise<ArrayBuffer> {
	const host = standRoot(doc, document);
	const canvas = host.createEl('canvas');
	try {
		const { width, height } = pieceSize(layout, piece);
		canvas.width = width;
		canvas.height = Math.min(IMAGE_STRIP, height) + 2 * IMAGE_STRIP_GUARD;
		// Read after every strip, so the canvas is kept where reading is quick.
		const pen = canvas.getContext('2d', { willReadFrequently: true });
		if (pen === null) throw new Error('This page has no canvas to draw on.');
		const paint = stretchPainter(canvas, pen, layout, piece, dress, place);
		for (let top = 0; top < height; top += IMAGE_STRIP) {
			const tall = Math.min(IMAGE_STRIP, height - top);
			paint(top, tall);
			const shown = pen.getImageData(0, IMAGE_STRIP_GUARD, width, tall);
			await squeezer.write(pngRows(shown.data, width, tall));
		}
		return pngFile(width, height, await squeezer.finish()).buffer;
	} catch (error) {
		squeezer.cancel();
		throw error;
	} finally {
		// A phone counts every canvas against one small store until its size is given back.
		canvas.width = 0;
		canvas.height = 0;
		host.remove();
	}
}

/**
 * What draws documents as pictures in a page. A document's pictures are
 * drawn one after another, so the last document laid out is kept until its
 * last picture is drawn, and a note is measured once however many it makes.
 */
export function imageDrawer(deps: ImageDrawerDeps): ImageDrawer {
	let held: { source: ExportDocument; height: number | null; layout: Layout } | null = null;
	// Whether this device can write a picture a strip at a time. Asked once,
	// of the very thing that would do it, and what was opened to ask is
	// given up unused.
	let strips: boolean | null = null;
	const canStrip = (): boolean => {
		if (strips === null) {
			const asked = deps.squeezer();
			asked?.cancel();
			strips = asked !== null;
		}
		return strips;
	};
	/**
	 * What one picture may hold: a file's worth where a tall one can be
	 * written in strips, and a canvas's where it cannot. So a height the
	 * author asked for is held to wherever a file that tall can be written.
	 */
	const room = (): ImageLimits => (canStrip() ? deps.file() : deps.limits());
	return {
		async count(document, dress) {
			const { height } = dress;
			const layout = await layOut(deps.doc(), document, deps.look(), room(), height, false);
			return layout.pieces.length;
		},
		async draw(document, index, count, dress) {
			const doc = deps.doc();
			const { height } = dress;
			// The marks take no room, so one layout serves whatever is drawn on it.
			if (held?.source !== document || held.height !== height) {
				held = null;
				held = {
					source: document,
					height,
					layout: await layOut(doc, document, deps.look(), room(), height, true),
				};
			}
			const { layout } = held;
			if (index >= count - 1) held = null;
			const piece = layout.pieces[index];
			// The files were named for the pictures counted. A page that has
			// changed since, a font arrived or a setting moved, would put
			// other words in them, so nothing is drawn.
			if (piece === undefined || layout.pieces.length !== count) {
				held = null;
				throw new Error('The note no longer fits the pictures planned for it.');
			}
			// A picture a canvas can hold is drawn on one, and a taller one is
			// written in strips. A device with nothing to write strips with
			// was laid out for a canvas, and draws on one whatever comes.
			const size = pieceSize(layout, piece);
			const place = { index, count };
			if (!canStrip() || imageFits(deps.limits(), size.width, size.height)) {
				return drawPiece(doc, document, layout, piece, dress, place);
			}
			const squeezer = deps.squeezer();
			if (squeezer === null) throw new Error('The picture could not be made a file.');
			return drawTall(doc, document, layout, piece, squeezer, dress, place);
		},
		async preview(document, height) {
			const doc = deps.doc();
			const layout = await layOut(doc, document, deps.look(), room(), height, true);
			return previewOf(doc, document, layout);
		},
	};
}

/**
 * A layout's pictures, each drawn a stretch at a time on one canvas kept
 * for the purpose and copied to the caller's. The canvas stands in a root
 * of the document's own language, as every canvas of an export does, so
 * the same faces are chosen as the files will have.
 */
function previewOf(doc: Document, document: ExportDocument, layout: Layout): ImagePreview {
	const pictures = layout.pieces.map((piece) => pieceSize(layout, piece));
	const host = standRoot(doc, document);
	const canvas = host.createEl('canvas');
	canvas.width = Math.max(1, ...pictures.map((picture) => picture.width));
	canvas.height =
		Math.min(IMAGE_STRIP, Math.max(1, ...pictures.map((picture) => picture.height))) +
		2 * IMAGE_STRIP_GUARD;
	const pen = canvas.getContext('2d', { willReadFrequently: true });
	let held: { index: number; marks: PageMarks; paint: (top: number, tall: number) => void } | null =
		null;
	let released = false;
	return {
		pictures,
		paint(index, top, tall, onto, marks) {
			const piece = layout.pieces[index];
			const size = pictures[index];
			if (released || pen === null || piece === undefined || size === undefined) return;
			const from = Math.max(0, Math.min(size.height, Math.floor(top)));
			const rows = Math.max(0, Math.min(IMAGE_STRIP, Math.floor(tall), size.height - from));
			if (rows === 0) return;
			// One picture is drawn stretch after stretch, so what was planned
			// for it is kept until another picture or other marks are asked for.
			if (
				held?.index !== index ||
				held.marks.watermark !== marks.watermark ||
				held.marks.author !== marks.author ||
				held.marks.pageNumbers !== marks.pageNumbers ||
				!sameWatermarkStyle(held.marks.style, marks.style)
			) {
				held = {
					index,
					marks: { ...marks, style: { ...marks.style } },
					// The height is the layout's by now: a painter reads only the marks.
					paint: stretchPainter(
						canvas,
						pen,
						layout,
						piece,
						{ height: null, ...marks },
						{ index, count: layout.pieces.length },
					),
				};
			}
			held.paint(from, rows);
			onto.width = size.width;
			onto.height = rows;
			onto
				.getContext('2d')
				?.drawImage(canvas, 0, IMAGE_STRIP_GUARD, size.width, rows, 0, 0, size.width, rows);
		},
		release() {
			if (released) return;
			released = true;
			held = null;
			// A phone counts every canvas against one small store until its size is given back.
			canvas.width = 0;
			canvas.height = 0;
			host.remove();
		},
	};
}
