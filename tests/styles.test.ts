import { describe, expect, it } from 'vitest';

import engine from '@xyflow/react/dist/base.css?raw';

import styles from '../styles.css?raw';
import { FOCUS_FADE_PROPERTIES, PRESENTATION_PROPERTIES, TINT_REACH_CLASSES, TITLE_ALIGNED_CLASS } from '../src/domain';
import { RAIL_FLOOR, RAIL_ROOM, RAIL_TIGHT_MARGIN, RAIL_WIDTH } from '../src/ui/margin-room';
import { scopeCss } from './helpers/scope-css';

const SIDE = '(?:top|right|bottom|left)';

/**
 * The shorthands and what each one sets: a line of one of the names on the
 * right, after its shorthand in the same rule, changes part of what the
 * shorthand set. The physical names only. A logical one (`-inline`,
 * `-block`, `-start`, `-end`) is a property of its own in the rule and
 * changes nothing the shorthand wrote.
 */
const SHORTHAND_PARTS: Readonly<Record<string, RegExp>> = {
	border: new RegExp(`^border-(?:${SIDE}(?:-(?:width|style|color))?|width|style|color|image(?:-.+)?)$`, 'u'),
	'border-width': new RegExp(`^border-${SIDE}-width$`, 'u'),
	'border-style': new RegExp(`^border-${SIDE}-style$`, 'u'),
	'border-color': new RegExp(`^border-${SIDE}-color$`, 'u'),
	'border-top': /^border-top-(?:width|style|color)$/u,
	'border-right': /^border-right-(?:width|style|color)$/u,
	'border-bottom': /^border-bottom-(?:width|style|color)$/u,
	'border-left': /^border-left-(?:width|style|color)$/u,
	'border-radius': /^border-(?:top|bottom)-(?:left|right)-radius$/u,
	'border-image': /^border-image-.+$/u,
	margin: new RegExp(`^margin-${SIDE}$`, 'u'),
	padding: new RegExp(`^padding-${SIDE}$`, 'u'),
	inset: new RegExp(`^${SIDE}$`, 'u'),
	background: /^background-(?:color|image|position(?:-[xy])?|size|repeat|attachment|origin|clip)$/u,
	font: /^(?:font-(?:style|variant(?:-.+)?|weight|stretch|width|size|family)|line-height)$/u,
	animation: /^animation-.+$/u,
	transition: /^transition-.+$/u,
	outline: /^outline-(?:color|style|width)$/u,
	flex: /^flex-(?:grow|shrink|basis)$/u,
	'flex-flow': /^flex-(?:direction|wrap)$/u,
	gap: /^(?:row|column)-gap$/u,
	overflow: /^overflow-[xy]$/u,
	'text-decoration': /^text-decoration-(?:line|style|color|thickness)$/u,
	'list-style': /^list-style-(?:type|position|image)$/u,
	'grid-template': /^grid-template-(?:rows|columns|areas)$/u,
	'grid-area': /^grid-(?:row|column)(?:-(?:start|end))?$/u,
	'grid-row': /^grid-row-(?:start|end)$/u,
	'grid-column': /^grid-column-(?:start|end)$/u,
	'place-items': /^(?:align|justify)-items$/u,
	'place-content': /^(?:align|justify)-content$/u,
	'place-self': /^(?:align|justify)-self$/u,
	columns: /^column-(?:width|count)$/u,
	'column-rule': /^column-rule-(?:width|style|color)$/u,
	mask: /^mask-(?:image|mode|position|size|repeat|origin|clip|composite)$/u,
	'text-emphasis': /^text-emphasis-(?:style|color)$/u,
	container: /^container-(?:name|type)$/u,
	'scroll-margin': new RegExp(`^scroll-margin-${SIDE}$`, 'u'),
	'scroll-padding': new RegExp(`^scroll-padding-${SIDE}$`, 'u'),
};

/**
 * The rules that set a shorthand through a variable and then change part of
 * it, each told as its selector and the two lines at odds. Such a rule
 * cannot be written out again: the parts the shorthand still holds have no
 * value of their own until the variable is read, so the browser writes them
 * empty (`border-top-width: ;`) and they are dropped when the text is read
 * back.
 */
function lostWhenWrittenOut(css: string): string[] {
	const found: string[] = [];
	const bare = css.replace(/\/\*[\s\S]*?\*\//gu, ' ');
	// Every innermost block: a rule's own lines, however deep it is nested.
	for (const [, prelude = '', body = ''] of bare.matchAll(/([^{}]*)\{([^{}]*)\}/gu)) {
		const declared: [property: string, value: string][] = [];
		let depth = 0;
		let from = 0;
		for (let at = 0; at <= body.length; at += 1) {
			const character = body[at];
			if (character === '(') depth += 1;
			else if (character === ')') depth -= 1;
			if (at < body.length && (character !== ';' || depth !== 0)) continue;
			const line = body.slice(from, at);
			from = at + 1;
			const colon = line.indexOf(':');
			if (colon !== -1) declared.push([line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim()]);
		}
		declared.forEach(([whole, value], index) => {
			const parts = SHORTHAND_PARTS[whole];
			if (parts === undefined || !value.includes('var(')) return;
			for (const [part] of declared.slice(index + 1)) {
				if (parts.test(part)) found.push(`${prelude.trim().replace(/\s+/gu, ' ')} { ${whole}, then ${part} }`);
			}
		});
	}
	return found;
}

/**
 * What the shipped stylesheet may not contain. Nothing lints CSS here, so the
 * rules the plugin review holds this file to are kept by these tests.
 */
describe('styles.css', () => {
	/** What one rule says, found by the whole selector it is written under. */
	const declarations = (selector: string): string => {
		const found = styles
			.replace(/\/\*[\s\S]*?\*\//g, ' ')
			.split('}')
			.find((entry) =>
				(entry.split('{')[0] ?? '')
					.split(',')
					.map((one) => one.trim().replace(/\s+/gu, ' '))
					.includes(selector),
			);
		expect(found, selector).toBeDefined();
		return (found ?? '').split('{')[1] ?? '';
	};

	/**
	 * One workspace's own rules: from its banner to the next, or to the file's
	 * end. A workspace added under another must not be read as part of it.
	 */
	const section = (name: string): string => {
		const from = styles.indexOf(`/* == ${name} `);
		expect(from, name).toBeGreaterThan(-1);
		const next = styles.indexOf('/* == ', from + 1);
		return next === -1 ? styles.slice(from) : styles.slice(from, next);
	};

	/**
	 * From 1.15.1 the app starts under a picture of the workspace as it last
	 * stood, and makes the picture by writing every rule of every stylesheet
	 * out again. Ten rules here set a border or an animation whole through a
	 * variable and then changed one part of it, which is a rule that cannot
	 * be written out, so the picture drew them without it: the dashboard's
	 * rail with no border, its rows a pixel out until the picture was lifted,
	 * and the task lanes, the margin cards and the tab on show likewise.
	 */
	it('sets no shorthand through a variable and then part of it, which the app’s picture of the workspace cannot keep', () => {
		expect(lostWhenWrittenOut(styles)).toEqual([]);
		// The check itself, on the two shapes that were written and on what replaced them.
		expect(
			lostWhenWrittenOut(`
				.rail { border: 1px solid var(--edge); border-bottom: 0; }
				@media (prefers-reduced-motion: no-preference) {
					.spark { animation: spark var(--time, 3s) ease infinite; animation-delay: var(--wait, 0s); }
				}
				.tab { border-color: var(--edge); /* the accent */ border-top-color: var(--accent); }
			`),
		).toEqual([
			'.rail { border, then border-bottom }',
			'.spark { animation, then animation-delay }',
			'.tab { border-color, then border-top-color }',
		]);
		expect(
			lostWhenWrittenOut(`
				.rail { border-top: 1px solid var(--edge); border-right: 1px solid var(--edge); border-bottom: 0; border-left: 1px solid var(--edge); }
				.spark { animation: spark var(--time, 3s) ease var(--wait, 0s) infinite; }
				.tab { border-color: var(--accent) var(--edge) var(--edge); }
				.lane { border-width: 3px 1px 1px; border-style: solid; border-color: var(--status) var(--edge) var(--edge); }
				/* A shorthand with no variable keeps its parts, and one set last keeps all of its own. */
				.plain { border: 1px solid red; border-bottom: 0; }
				.last { border-left-color: red; border: 1px solid var(--edge); }
				/* A logical side is a property of its own, and a corner is no part of a border. */
				.logical { border: 1px solid var(--edge); border-inline-start-width: 3px; border-radius: 4px; }
				.corner { border-radius: var(--radius-m); border-end-start-radius: 0; }
			`),
		).toEqual([]);
	});

	it('keeps the modification history to theme tokens, and lets a day keep its one cell', () => {
		const history = section('Modification history');
		expect(history.includes('!important')).toBe(false);
		expect(history.includes(':has(')).toBe(false);
		expect(history).not.toMatch(/column-(gap|count|width)/u);
		expect(history).not.toMatch(/text-indent/u);
		expect(
			declarations(
				':where(.snowflake-method-table-wrap.is-stacked) .snowflake-method-table.snowflake-method-history-table tr.snowflake-method-history-day > td::before',
			),
		).toContain('content: none');
		// The arrows and the title are one piece of the range row that never
		// breaks: a narrow pane wraps the picks under them, and a narrower one
		// wraps the title between arrows that stay put.
		const nav = declarations('.snowflake-method-history-range-nav');
		expect(nav).toContain('display: flex');
		expect(nav).toContain('flex: 0 1 auto');
		expect(nav).toContain('min-width: 0');
		expect(nav).not.toContain('flex-wrap');
		expect(declarations('.snowflake-method-history-range')).toContain('flex-wrap: wrap');
		expect(declarations('.snowflake-method-history-range-heading')).toContain('min-width: 9em');
		expect(declarations('.snowflake-method-history-range-title')).not.toContain('white-space');
	});

	/**
	 * `:has()` asks what an element contains, which the browser re-checks
	 * broadly as the page changes. It was taken out once in 0.5.1 and grew
	 * back by 0.8.1, because nothing was watching. A class the plugin puts on
	 * the element says the same thing and costs nothing to check.
	 */
	/**
	 * At the app's own dialog width an English sentence of the dialog ran two
	 * words past its line and left them alone on the next one. The dialog
	 * takes the width its longest sentence asks for, within what the app
	 * allows a dialog, and a sentence that must break breaks evenly.
	 */
	it('lets the dialog before a recording grow to its longest sentence, and breaks one evenly where it must', () => {
		const dialog = declarations('.modal.snowflake-method-recording-confirm');
		expect(dialog).toContain('width: max-content');
		// Never narrower than a dialog is, nor than the window lets one be.
		expect(dialog).toContain('min-width: min(var(--dialog-width), var(--dialog-max-width))');
		// The app's own limit stands: nothing here lets it past the window.
		expect(dialog).not.toMatch(/(?:^|;)\s*max-width\s*:/u);
		// Nothing records on a phone or a tablet, so the dialog is never
		// opened there and no mobile rule is written for it.
		expect(section('Mobile')).not.toContain('snowflake-method-recording-confirm');
		expect(
			declarations('.snowflake-method-recording-confirm-notes .snowflake-method-history-notice-text'),
		).toContain('text-wrap: balance');
	});

	it('keeps the screen recording to theme tokens, with marks that never blink', () => {
		const recording = section('Screen recording');
		expect(recording.includes('!important')).toBe(false);
		expect(recording.includes(':has(')).toBe(false);
		expect(recording).not.toMatch(/column-(gap|count|width)/u);
		expect(recording).not.toMatch(/text-indent|text-decoration/u);
		// No color of its own: the theme's, in both of its looks.
		expect(recording.replace(/\/\*[\s\S]*?\*\//g, ' ')).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/iu);
		// The ribbon's button and the status bar's dot are the theme's red
		// while something records, and nothing in the section moves: the
		// page beside them is being written on.
		expect(
			declarations('.side-dock-ribbon-action.snowflake-method-recording-ribbon.is-recording'),
		).toContain('color: var(--text-error)');
		expect(
			declarations('.snowflake-method-recording-face.is-recording .snowflake-method-recording-dot'),
		).toContain('background: var(--text-error)');
		expect(recording).not.toMatch(/animation|transition|@keyframes/u);
		// A row drawn by hand folds with its section, one class deeper than its own display.
		expect(
			declarations(
				'.snowflake-method-settings .snowflake-method-settings-section.is-collapsed .setting-item.snowflake-method-settings-recording-bare',
			),
		).toContain('display: none');
		// The count's figure is said in the accent, as the note that invites is.
		expect(declarations('.snowflake-method-recording-countdown-number')).toContain('color: var(--interactive-accent)');
		expect(declarations('.snowflake-method-recording-countdown')).toContain('pointer-events: none');
		// Of Obsidian's field for a secret the password's row shows the button alone.
		expect(
			declarations(
				'.snowflake-method-settings .setting-item.snowflake-method-settings-recording-secret .setting-secret-value',
			),
		).toContain('display: none');
		// The tab is gone, and what was only its own went with it.
		expect(styles).not.toContain('snowflake-method-recording-panel');
		expect(styles).not.toContain('snowflake-method-tabs.is-crowded');
	});

	it('asks nothing about what an element contains', () => {
		const offenders = styles
			.split('\n')
			.map((line, index) => ({ line: line.trim(), number: index + 1 }))
			.filter((entry) => entry.line.includes(':has('));
		expect(offenders).toEqual([]);
	});

	/**
	 * A theme is the reader's choice, and `!important` overrules it. The file
	 * has never needed one, so a new one is a decision worth making on
	 * purpose rather than in passing.
	 */
	/** The cover must win over an element's own width, as the task lanes' `thin`. */
	it('hides every scrollbar under the body class, descendants included', () => {
		const scrollbars = section('Scrollbars');
		expect(scrollbars.includes('!important')).toBe(false);
		expect(declarations('body.snowflake-method-hide-scrollbars')).toContain('--scrollbar-native-width: none');
		expect(declarations('body.snowflake-method-hide-scrollbars *:not(.snowflake-method-scrollbar-probe)')).toContain('scrollbar-width: none');
		expect(declarations('body.snowflake-method-hide-scrollbars :not(.snowflake-method-scrollbar-probe)::-webkit-scrollbar')).toContain('display: none');
	});

	/**
	 * Obsidian draws every tooltip, the plugin's and the app's alike, as a
	 * `.tooltip` on the body of its window, so the one rule under the body
	 * class reaches them all, as Hider's does, but for the warning a section
	 * marker shows, which wears a class of its own, and the app's error
	 * messages, which it draws as the same element marked `mod-error`.
	 */
	it('hides every tooltip under the body class but the section markers’ warning and the app’s errors', () => {
		const tooltips = section('Tooltips');
		expect(tooltips.includes('!important')).toBe(false);
		expect(
			declarations(
				'body.snowflake-method-hide-tooltips .tooltip:not(.snowflake-method-boundary-tooltip):not(.mod-error)',
			),
		).toContain('display: none');
		expect(styles).not.toMatch(/hide-tooltips \.tooltip\s*\{/u);
		expect(styles).not.toMatch(/hide-tooltips \.tooltip:not\(\.snowflake-method-boundary-tooltip\)\s*\{/u);
	});

	/**
	 * The page's alignment reaches the multi-line fields only under the body
	 * class the plugin puts there, and only as far as the plugin's own
	 * dashboard and dialogs: a textarea of the app's or another plugin's is
	 * never moved by this file. The alignment itself rides the body beside
	 * the class, so centred, set to the right and justified are one rule.
	 */
	it('aligns the dashboard’s and the dialogs’ fields under the body class alone', () => {
		const fields = section('Field alignment');
		expect(fields.includes('!important')).toBe(false);
		expect(fields.includes(':has(')).toBe(false);
		for (const selector of [
			'body.snowflake-method-align-fields .snowflake-method-dashboard textarea',
			'body.snowflake-method-align-fields .snowflake-method-form-modal textarea',
			'body.snowflake-method-align-fields .snowflake-method-compact-form-modal textarea',
			'body.snowflake-method-align-fields textarea.snowflake-method-corkboard-recovered-text',
		]) {
			expect(declarations(selector)).toContain('text-align: var(--snowflake-method-field-align, start)');
		}
		// The prose boxes and the quoted paragraphs are aligned with them.
		expect(fields).toContain('body.snowflake-method-align-fields .snowflake-method-prose-box');
		expect(fields).toContain('body.snowflake-method-align-fields .snowflake-method-source-summary-content');
		// One rule for every alignment: no class is left that says only one.
		expect(styles).not.toContain('snowflake-method-justify-fields');
		expect(fields.replace(/\/\*[\s\S]*?\*\//g, ' ')).not.toMatch(/text-align: (?:justify|center|end)/u);
		// The indent, under its own body class: on the prose boxes alone,
		// for every paragraph and only where the browser can set every
		// paragraph in, and on the quoted paragraphs with a box before each.
		// A textarea sets its first line in and no other, so none wears it.
		expect(fields).toContain('@supports (text-indent: 1em each-line)');
		expect(fields).toContain('body.snowflake-method-indent-fields .snowflake-method-prose-box');
		expect(fields).toContain('text-indent: var(--snowflake-method-field-indent, 0) each-line');
		const rules = fields.replace(/\/\*[\s\S]*?\*\//g, ' ');
		expect(rules).not.toMatch(/textarea[^{]*\{[^}]*text-indent/u);
		expect(fields).toContain('body.snowflake-method-indent-fields .snowflake-method-source-summary-content');
		// The placeholder is the box's prompt, not a paragraph: flush.
		expect(rules).toMatch(/body\.snowflake-method-indent-fields \.snowflake-method-prose-box:empty \{\s*text-indent: 0;/u);
		// Every textarea rule in the section stands under a body class.
		const selectors = fields
			.replace(/\/\*[\s\S]*?\*\//g, ' ')
			.replace(/@supports[^{]*\{/g, ' ')
			.split('}')
			.map((entry) => entry.split('{')[0] ?? '')
			.flatMap((list) => list.split(','))
			.map((one) => one.trim())
			.filter((one) => one.includes('textarea'));
		expect(selectors.length).toBeGreaterThan(0);
		for (const selector of selectors) {
			expect(selector, selector).toMatch(/^body\.snowflake-method-align-fields /u);
		}
	});

	/**
	 * The titles sit where the typography says, wherever a heading is drawn:
	 * the stream's two halves, a dressed note's two views, and the note's
	 * name above its text. One variable for all of them, read only on a page
	 * that wears the class for titles that were moved, and no heading
	 * reached but the page's own.
	 */
	it('sits the titles where the typography says, in the stream and in a dressed note', () => {
		const rule = `text-align: var(${PRESENTATION_PROPERTIES.titleAlign}, start)`;
		const stream = `.snowflake-method-manuscript-view.${TITLE_ALIGNED_CLASS}`;
		const note = `.snowflake-method-note-dressed.${TITLE_ALIGNED_CLASS}`;
		for (const level of ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']) {
			expect(declarations(`${stream} .snowflake-method-segment-rendered.markdown-rendered > ${level}`)).toContain(rule);
			expect(declarations(`${note} .markdown-preview-section > div > ${level}`)).toContain(rule);
		}
		// The editors: the stream's own marks its heading lines itself, and
		// the app's editor marks its own.
		expect(declarations(`${stream} .snowflake-method-segment-body .cm-line.snowflake-method-heading-line`)).toContain(rule);
		expect(declarations(`${note} .markdown-source-view .cm-line.HyperMD-header`)).toContain(rule);
		expect(declarations(`${note} .inline-title`)).toContain(rule);
		// A paragraph keeps its own variable: a title's side is not the text's.
		for (const selector of [
			'.snowflake-method-segment-rendered.markdown-rendered > p',
			'.snowflake-method-segment-body .cm-line.snowflake-method-paragraph-line',
			'.snowflake-method-note-dressed .markdown-preview-section > div > p',
			'.snowflake-method-note-dressed .markdown-source-view .cm-line.snowflake-method-paragraph-line',
		]) {
			expect(declarations(selector)).toContain(`text-align: var(${PRESENTATION_PROPERTIES.align}, start)`);
		}
		// The picture of a note sits its headings by the same choice.
		expect(declarations('.snowflake-method-export-image-heading')).toContain(
			'text-align: var(--snowflake-method-image-title-align, start)',
		);
	});

	/**
	 * Titles left where they were are the theme's: a rule that said the start
	 * of the line of every heading outweighed a theme or a snippet that
	 * centres them, and moved its titles to the left with no setting touched.
	 * So nothing reads the titles' variable but under the class a page wears
	 * once its titles were moved.
	 */
	it('says nothing of where a title stands on a page whose titles were left alone', () => {
		const reading = styles
			.replace(/\/\*[\s\S]*?\*\//g, ' ')
			.split('}')
			.filter((entry) => (entry.split('{')[1] ?? '').includes(PRESENTATION_PROPERTIES.titleAlign))
			.flatMap((entry) => (entry.split('{')[0] ?? '').split(','))
			.map((one) => one.trim().replace(/\s+/gu, ' '));
		expect(reading.length).toBeGreaterThan(0);
		for (const selector of reading) {
			expect(selector, selector).toMatch(
				new RegExp(`^\\.snowflake-method-(?:manuscript-view|note-dressed)\\.${TITLE_ALIGNED_CLASS} `, 'u'),
			);
		}
	});

	/**
	 * How far focus mode steps the page back is the author's: the paragraphs
	 * around the one being written read their strength from the window's
	 * body, and everything else on the page keeps its distance from them,
	 * reckoned once on the two roots a page fades under.
	 */
	it('fades the page around the paragraph by the strength the author set, and the rest of it in step', () => {
		const flat = (selector: string): string => declarations(selector).replace(/\s+/gu, ' ');
		const strength = `var(${FOCUS_FADE_PROPERTIES.paragraphOpacity}, 0.35)`;
		const stream = '.snowflake-method-focus .snowflake-method-manuscript-stream.is-writing';
		const note = '.snowflake-method-note-focus .markdown-source-view';
		// The paragraphs themselves, in the stream and in a note of Obsidian's own.
		expect(flat(`${stream} .snowflake-method-segment.is-writing .cm-line`)).toContain(`opacity: ${strength};`);
		expect(flat(`${note} .cm-content:not(.cm-table-widget *) > *`)).toContain(`opacity: ${strength};`);

		// What keeps its distance from them, on both roots alike.
		const roots = flat('.snowflake-method-focus');
		expect(flat('.snowflake-method-note-focus')).toBe(roots);
		/** What a part stands at where the paragraphs stand at a strength, by the share the stylesheet gives it. */
		const standing = (part: string, paragraphs: number): number => {
			const share = new RegExp(
				`--snowflake-method-focus-${part}-opacity: calc\\( 1 - \\(1 - ${strength.replace(/[()]/gu, '\\$&')}\\) \\* (\\d+) / (\\d+) \\);`,
				'u',
			).exec(roots);
			expect(share, part).not.toBeNull();
			return 1 - ((1 - paragraphs) * Number(share?.[1])) / Number(share?.[2]);
		};
		// Where nothing was chosen each stands where it always stood.
		expect(standing('beside', 0.35)).toBeCloseTo(0.3, 10);
		expect(standing('chrome', 0.35)).toBeCloseTo(0.15, 10);
		expect(standing('touch-chrome', 0.35)).toBeCloseTo(0.6, 10);
		// Paragraphs left at full strength leave the whole page bright.
		for (const part of ['beside', 'chrome', 'touch-chrome']) expect(standing(part, 1)).toBe(1);
		// Fainter paragraphs take the rest further back, never nearer.
		for (const part of ['beside', 'chrome', 'touch-chrome']) {
			expect(standing(part, 0.2)).toBeLessThan(standing(part, 0.35));
			expect(standing(part, 0.6)).toBeGreaterThan(standing(part, 0.35));
		}

		// The notes beside the one in hand, the book's end, the wheel and a note's backlinks step back whole.
		const beside = 'opacity: var(--snowflake-method-focus-beside-opacity);';
		expect(flat(`${stream} .snowflake-method-segment:not(.is-writing)`)).toContain(beside);
		expect(flat(`${stream} .snowflake-method-manuscript-end`)).toContain(beside);
		expect(
			flat('.snowflake-method-focus .snowflake-method-contents-margin.is-writing .snowflake-method-contents-wheel'),
		).toContain(beside);
		expect(flat(`${note} .embedded-backlinks`)).toContain(beside);
		// The chrome of the note in hand all but disappears.
		const chrome = 'opacity: var(--snowflake-method-focus-chrome-opacity);';
		expect(flat(`${stream} .snowflake-method-segment.is-writing > .snowflake-method-segment-header`)).toContain(chrome);
		expect(flat(`${stream} .snowflake-method-segment.is-writing > .snowflake-method-segment-boundary`)).toContain(chrome);
		expect(flat(`${note} .inline-title`)).toContain(chrome);
		expect(flat(`${note} .metadata-container`)).toContain(chrome);
		// And less so where no pointer can bring it back.
		expect(styles).toMatch(
			/@media \(pointer: coarse\) \{[\s\S]*?> \.snowflake-method-segment-boundary \{\s*opacity: var\(--snowflake-method-focus-touch-chrome-opacity\);\s*\}\s*\}/u,
		);
		// Every one of them comes back whole under the pointer or the keys, as before.
		for (const selector of [
			`${stream} .snowflake-method-segment.is-writing > .snowflake-method-segment-header:hover`,
			`${stream} .snowflake-method-segment.is-writing > .snowflake-method-segment-boundary:focus-within`,
			`${note} .inline-title:hover`,
			`${note} .metadata-container:focus-within`,
		]) {
			expect(flat(selector), selector).toContain('opacity: 1;');
		}
		// No fade of the page is a number written down any more: each is read.
		const page = styles.slice(
			styles.indexOf('/* How far the page steps back is the author\'s to set'),
			styles.indexOf('/* Focus reaches past the page'),
		);
		expect(page.length).toBeGreaterThan(0);
		expect(page.replace(/\/\*[\s\S]*?\*\//gu, ' ')).not.toMatch(/opacity: 0\.\d/u);
	});

	/**
	 * The app around the page steps back by two measures the author sets,
	 * how strongly it shows and how bright it stays, and is given back whole
	 * under the pointer. Both reach its parts as one opacity, over a ground
	 * that is darkened only where the author dimmed the area, and no part
	 * that holds the app's own pieces is drawn through a filter.
	 */
	it('fades and dims the app around the page by what the author set, and gives it back under the pointer', () => {
		/** A rule's declarations on one line, a value broken over lines read as one that is not. */
		const flat = (selector: string): string =>
			declarations(selector).replace(/\s+/gu, ' ').replace(/\( /gu, '(').replace(/ \)/gu, ')');
		const drawn = `opacity: var(${FOCUS_FADE_PROPERTIES.areaOpacity}, 0.25);`;
		const area = [
			'body.snowflake-method-focus-app .workspace-ribbon',
			'body.snowflake-method-focus-app .workspace-tab-header-container',
			'body.snowflake-method-focus-app .workspace-split.mod-left-split',
			'body.snowflake-method-focus-app .workspace-split.mod-right-split',
			'body.snowflake-method-focus-app .workspace-split.mod-root .workspace-leaf:not(.snowflake-method-holds-page):not( .snowflake-method-holds-dashboard )',
			'body.snowflake-method-focus-app.snowflake-method-focus-dashboard .workspace-split.mod-root .workspace-leaf.snowflake-method-holds-dashboard:not( .snowflake-method-holds-page )',
		];
		for (const selector of area) {
			const faded = flat(selector);
			expect(faded, selector).toContain(drawn);
			// A filter would make the part the frame of whatever is fixed inside it.
			expect(faded, selector).not.toContain('filter');
			expect(faded, selector).toContain('transition: opacity 200ms ease-in-out;');
		}
		// What stands inside a faded part, or over one, keeps the strength alone.
		const inner = `opacity: var(${FOCUS_FADE_PROPERTIES.areaInnerOpacity}, var(${FOCUS_FADE_PROPERTIES.areaOpacity}, 0.25));`;
		const strips = ['left', 'right'].map(
			(side) => `body.snowflake-method-focus-app .workspace-split.mod-${side}-split .workspace-tab-header-container`,
		);
		const bar = 'body.snowflake-method-focus-app .status-bar';
		for (const strip of strips) {
			expect(flat(strip), strip).toContain(inner);
			expect(flat(strip), strip).not.toContain('filter');
		}
		expect(flat(bar)).toContain(inner);
		// The bar over a faded part takes the brightness as its own filter, and none where nothing was dimmed.
		expect(flat(bar)).toContain(`filter: var(${FOCUS_FADE_PROPERTIES.areaFilter}, none);`);
		expect(flat(bar)).toContain('transition: opacity 200ms ease-in-out, filter 200ms ease-in-out;');
		// Each comes back whole under the pointer, by a rule that outweighs its fade.
		for (const selector of [...area, ...strips, bar]) {
			const back = flat(`${selector}:hover`);
			expect(back, selector).toContain('opacity: 1;');
			expect(back, selector).toContain('filter: none;');
		}
		// Stilled under the fade's own selector, which is what gives the rule its weight.
		for (const selector of [...area, bar]) {
			expect(
				flat(selector.replace(/^body\./u, 'body.snowflake-method-reduce-motion.')),
				selector,
			).toContain('transition: none;');
		}
		// The ground is darkened where the author dimmed the area and nowhere else:
		// on the two containers that paint it, by black cast inward over their own ground.
		const ground = 'body.snowflake-method-focus-app.snowflake-method-focus-dim';
		expect(flat(ground)).toContain(
			`--snowflake-method-focus-area-ground: inset 0 0 0 100vmax rgb(0 0 0 / var(${FOCUS_FADE_PROPERTIES.areaShade}, 0));`,
		);
		const shade = 'box-shadow: var(--snowflake-method-focus-area-ground);';
		expect(flat(`${ground} .workspace`)).toContain(shade);
		expect(flat(`${ground} .workspace-split.mod-root`)).toContain(shade);
		// Nothing of theirs is replaced: a theme's ground stays under the black.
		expect(flat(`${ground} .workspace`)).not.toMatch(/background/u);
		// The lines between the panes would stand bright in the dark, and step back with a dimmed area only.
		const lines = `${ground} .workspace-split.mod-root .workspace-leaf-resize-handle`;
		expect(flat(lines)).toContain(drawn);
		expect(flat(`${lines}:hover`)).toContain('opacity: 1;');
		expect(flat(lines.replace(/^body\./u, 'body.snowflake-method-reduce-motion.'))).toContain('transition: none;');
		expect(styles).not.toMatch(
			/body\.snowflake-method-focus-app\s+\.workspace-split\.mod-root\s+\.workspace-leaf-resize-handle/u,
		);
		// On a mobile body only the panes step back, so only the box that holds a pane has a ground to darken.
		const mobile = 'body.is-mobile.snowflake-method-focus-app.snowflake-method-focus-dim';
		expect(flat(`${mobile} .workspace`)).toContain('box-shadow: none;');
		expect(flat(`${mobile} .workspace-split.mod-root`)).toContain('box-shadow: none;');
		expect(flat(`${mobile} .workspace-split.mod-root .workspace-tab-container`)).toContain(shade);
		// A drawer and a tab strip have no hover to come back by, and stay as they are.
		for (const part of [
			'.workspace-tab-header-container',
			'.workspace-split.mod-left-split .workspace-tab-header-container',
			'.workspace-split.mod-right-split .workspace-tab-header-container',
			'.workspace-split.mod-left-split',
			'.workspace-split.mod-right-split',
		]) {
			expect(flat(`body.is-mobile.snowflake-method-focus-app ${part}`), part).toContain('opacity: 1;');
		}
		// The brightness is a filter only on what stands over ground that is darkened already: this bar,
		// what stands in the page's margins (the wheel and the counts, the cards) and solo's one button.
		const bare = styles.replace(/\/\*[\s\S]*?\*\//gu, ' ');
		expect(bare.match(new RegExp(`var\\(${FOCUS_FADE_PROPERTIES.areaFilter}, none\\)`, 'gu'))).toHaveLength(4);
		expect(bare).not.toMatch(/filter: brightness\(var\(--snowflake-method-focus/u);
	});

	/**
	 * The page's own tab steps back with the rest, all of it but the column
	 * of text: the header above the page and the bar as parts of the area,
	 * the margins as ground darkened in two halves with the column standing
	 * out of them as a sheet with rounded corners, and what stands in the
	 * margins at the area's strength through its brightness. A margin is
	 * given back whole, by the side of the page that is in use.
	 */
	it('fades and dims the page’s own tab around a rounded sheet of text, and gives a margin back whole', () => {
		const tidy = (text: string): string => text.replace(/\s+/gu, ' ').replace(/\( /gu, '(').replace(/ \)/gu, ')');
		const flat = (selector: string): string => tidy(declarations(selector));
		/** Every rule written under a selector, in the order the stylesheet gives them. */
		const rules = (selector: string): string[] =>
			styles
				.replace(/\/\*[\s\S]*?\*\//gu, ' ')
				.split('}')
				.filter((entry) =>
					(entry.split('{')[0] ?? '')
						.split(',')
						.map((one) => one.trim().replace(/\s+/gu, ' '))
						.includes(selector),
				)
				.map((entry) => tidy(entry.split('{')[1] ?? ''));
		/** One property's layers as a rule gives them, split where a comma stands outside every bracket. */
		const layers = (rule: string, property: string): string[] => {
			const from = rule.indexOf(`${property}: `);
			expect(from, property).toBeGreaterThan(-1);
			const value = rule.slice(from + property.length + 2, rule.indexOf(';', from));
			const found: string[] = [];
			let depth = 0;
			let start = 0;
			for (let at = 0; at <= value.length; at += 1) {
				const character = value[at];
				if (character === '(') depth += 1;
				if (character === ')') depth -= 1;
				if (at < value.length && (character !== ',' || depth !== 0)) continue;
				found.push(value.slice(start, at).trim());
				start = at + 1;
			}
			return found;
		};
		const leaf = '.workspace-leaf.snowflake-method-holds-page';
		const on = `body.snowflake-method-focus-app ${leaf}`;
		const dim = `body.snowflake-method-focus-app.snowflake-method-focus-dim ${leaf}`;
		const drawn = `opacity: var(${FOCUS_FADE_PROPERTIES.areaOpacity}, 0.25);`;
		const inner = `opacity: var(${FOCUS_FADE_PROPERTIES.areaInnerOpacity}, var(${FOCUS_FADE_PROPERTIES.areaOpacity}, 0.25));`;
		const filter = `filter: var(${FOCUS_FADE_PROPERTIES.areaFilter}, none);`;
		// The header and the bar are parts of the area, drawn at its one opacity with no filter.
		const header = `${on} .view-header`;
		const bar = `body.snowflake-method-focus-app:not(.snowflake-method-solo) ${leaf} .snowflake-method-manuscript-toolbar`;
		for (const part of [header, bar]) {
			expect(flat(part), part).toContain(drawn);
			expect(flat(part), part).not.toContain('filter');
			expect(flat(part), part).toContain('transition: opacity 200ms ease-in-out;');
			expect(flat(`${part}:hover`), part).toContain('opacity: 1;');
			expect(flat(`${part}:focus-within`), part).toContain('opacity: 1;');
			expect(flat(part.replace(/^body\./u, 'body.snowflake-method-reduce-motion.')), part).toContain('transition: none;');
		}
		// The bar stays while the dress popover hangs from it, and solo is left to its own rules.
		expect(flat(`${bar}.is-held`)).toContain('opacity: 1;');
		expect(styles).not.toMatch(/body\.snowflake-method-focus-app\s+\.workspace-leaf\.snowflake-method-holds-page\s+\.snowflake-method-manuscript-toolbar/u);
		// Only the leaf is read: the class is on its tab group and splits too, which hold other panes.
		expect(styles).not.toMatch(/body\.snowflake-method-focus-app[^{},]*\s\.snowflake-method-holds-page\s+\.view-header/u);
		// Their ground is the box the leaf keeps its view in, painted as the page is and darkened where the area is dimmed.
		expect(flat(`${on} > .workspace-leaf-content`)).toContain(
			'background-color: var(--snowflake-method-manuscript-surface, var(--background-primary));',
		);
		const shade = 'box-shadow: var(--snowflake-method-focus-area-ground);';
		expect(flat(`${dim} > .workspace-leaf-content`)).toContain(shade);
		expect(flat(`${dim} .snowflake-method-manuscript-view.is-toolbar`)).toContain(shade);
		// The margins are bare ground: black at what the brightness leaves out, named once on the body.
		expect(flat('body.snowflake-method-focus-app.snowflake-method-focus-dim')).toContain(
			`--snowflake-method-focus-area-veil: rgb(0 0 0 / var(${FOCUS_FADE_PROPERTIES.areaDark}, 0));`,
		);
		// The column stands out of the margins as a sheet, on each scrolling box of the page: the stream,
		// the find bar over it, and a note's own box in either of its modes.
		const note = `${dim} > .snowflake-method-note-focus`;
		const stream = `${dim} .snowflake-method-manuscript-stream`;
		const search = `${dim} .snowflake-method-stream-search`;
		const boxes = [
			stream,
			search,
			`${note} .markdown-source-view.is-readable-line-width > .cm-editor > .cm-scroller`,
			`${note} .markdown-reading-view > .markdown-preview-view.is-readable-line-width`,
		];
		const measure = (name: string): string => `var(--snowflake-method-focus-sheet-${name})`;
		const twice = (name: string): string => `calc(${measure(name)} * 2)`;
		const half = (side: string): string =>
			`linear-gradient(var(--snowflake-method-focus-veil-${side}), var(--snowflake-method-focus-veil-${side}))`;
		for (const box of boxes) {
			const sheet = rules(box).find((rule) => rule.includes('background-image')) ?? '';
			expect(sheet, box).not.toBe('');
			// Half the column and the page's own margin to each side of the middle.
			expect(sheet, box).toContain(
				'--snowflake-method-focus-sheet-half: calc(var(--snowflake-method-manuscript-width, var(--file-line-width)) / 2 + var(--file-margins-x, var(--size-4-8)));',
			);
			expect(sheet, box).toContain('--snowflake-method-focus-sheet-corner: var(--radius-l);');
			// The sheet is the page's own ground, opaque, so its pieces may lie over one another.
			expect(sheet, box).toContain(
				'--snowflake-method-focus-sheet-ground: var(--snowflake-method-manuscript-surface, var(--background-primary));',
			);
			expect(sheet, box).toContain(
				`--snowflake-method-focus-sheet-round: radial-gradient(circle closest-side, ${measure('ground')} calc(100% - 0.5px), transparent calc(100% + 0.5px));`,
			);
			expect(sheet, box).toContain(
				`--snowflake-method-focus-sheet-flat: linear-gradient(${measure('ground')}, ${measure('ground')});`,
			);
			// A disc in each corner and two bars crossed, over the black's two halves.
			expect(layers(sheet, 'background-image'), box).toEqual([
				measure('round'),
				measure('round'),
				measure('round'),
				measure('round'),
				measure('flat'),
				measure('flat'),
				half('left'),
				half('right'),
			]);
			expect(layers(sheet, 'background-size'), box).toEqual([
				`${twice('head-corner')} ${twice('head-corner')}`,
				`${twice('head-corner')} ${twice('head-corner')}`,
				`${twice('foot-corner')} ${twice('foot-corner')}`,
				`${twice('foot-corner')} ${twice('foot-corner')}`,
				`${twice('half')} calc(100% + ${measure('head')} + ${measure('foot')} - ${measure('head-corner')} - ${measure('foot-corner')})`,
				`calc((${measure('half')} - ${measure('corner')}) * 2) 200vmax`,
				'200vmax 200vmax',
				'200vmax 200vmax',
			]);
			// The top and the foot are the box's own edges, its padding outside the room all this is measured in.
			expect(layers(sheet, 'background-position'), box).toEqual([
				`calc(50% - ${measure('half')} + ${measure('head-corner')}) calc(0% - ${measure('head')})`,
				`calc(50% + ${measure('half')} - ${measure('head-corner')}) calc(0% - ${measure('head')})`,
				`calc(50% - ${measure('half')} + ${measure('foot-corner')}) calc(100% + ${measure('foot')})`,
				`calc(50% + ${measure('half')} - ${measure('foot-corner')}) calc(100% + ${measure('foot')})`,
				`50% calc(0% - ${measure('head')} + ${measure('head-corner')})`,
				'50% 50%',
				'calc(50% - 100vmax) 50%',
				'calc(50% + 100vmax) 50%',
			]);
			expect(sheet, box).toContain('background-repeat: no-repeat;');
			// Measured in the room the column is centred in, which leaves out what a scrollbar keeps.
			expect(sheet, box).toContain('background-origin: content-box;');
			// A note's box keeps the app's margin above and below, and every corner is round until a box says otherwise.
			expect(sheet, box).toContain('--snowflake-method-focus-sheet-head: var(--file-margins-y, var(--size-4-8));');
			expect(sheet, box).toContain('--snowflake-method-focus-sheet-foot: var(--file-margins-y, var(--size-4-8));');
			expect(sheet, box).toContain(`--snowflake-method-focus-sheet-head-corner: ${measure('corner')};`);
			expect(sheet, box).toContain(`--snowflake-method-focus-sheet-foot-corner: ${measure('corner')};`);
			// Both halves are the area's black until a side is given back.
			for (const side of ['left', 'right']) {
				expect(sheet, box).toContain(`--snowflake-method-focus-veil-${side}: var(--snowflake-method-focus-area-veil);`);
			}
			// Nothing of the box's own ground is replaced.
			expect(sheet, box).not.toContain('background-color');
		}
		// The stream paints a ground of its own beneath, since the box around it is darkened for the bar.
		const lifted =
			'transition: --snowflake-method-focus-veil-left 200ms ease-in-out, --snowflake-method-focus-veil-right 200ms ease-in-out;';
		const [ground, , streamKeeps] = rules(stream);
		expect(ground).toContain('background-color: var(--snowflake-method-manuscript-surface);');
		// Each of the plugin's boxes says what it keeps above and below, after the rule they share:
		// the stream its head and the tail it is given, the find bar its own head and a square foot.
		expect(rules(stream)).toHaveLength(3);
		expect(streamKeeps).toContain('--snowflake-method-focus-sheet-head: var(--size-4-8);');
		expect(streamKeeps).toContain('--snowflake-method-focus-sheet-foot: var(--snowflake-method-manuscript-tail, 0px);');
		expect(streamKeeps).toContain(lifted);
		const [, searchKeeps] = rules(search);
		expect(rules(search)).toHaveLength(2);
		expect(searchKeeps).toContain('--snowflake-method-focus-sheet-head: var(--size-4-2);');
		// The bar's rows are wider than a very narrow column, and its part of the sheet is as wide as they are.
		expect(searchKeeps).toContain('--snowflake-method-focus-sheet-half: calc(var(--snowflake-method-search-measure) / 2);');
		// A square end has no corner and reaches far past its edge instead of to it.
		expect(searchKeeps).toContain('--snowflake-method-focus-sheet-foot-corner: 0px;');
		expect(searchKeeps).toContain('--snowflake-method-focus-sheet-foot: 100vmax;');
		expect(searchKeeps).toContain(lifted);
		// Under an open find bar the stream's top is square: the bar is the top of the sheet.
		const under = flat(`${search} ~ .snowflake-method-manuscript-stream`);
		expect(under).toContain('--snowflake-method-focus-sheet-head-corner: 0px;');
		expect(under).toContain('--snowflake-method-focus-sheet-head: 100vmax;');
		// The find bar's head is deeper on a phone or a tablet, and the sheet's top goes with it.
		// The line the app rules under the bar there would cross both margins undimmed, and is left unruled.
		const touch = flat(search.replace(/^body\./u, 'body.is-mobile.'));
		expect(touch).toContain('--snowflake-method-focus-sheet-head: var(--size-4-4);');
		expect(touch).toContain('border-bottom-color: transparent;');
		// Each half of the black is a registered colour, so that it can be lifted by degrees.
		const bare = styles.replace(/\/\*[\s\S]*?\*\//gu, ' ').replace(/\s+/gu, ' ');
		for (const side of ['left', 'right']) {
			expect(bare).toContain(
				`@property --snowflake-method-focus-veil-${side} { syntax: '<color>'; inherits: false; initial-value: transparent; }`,
			);
		}
		for (const box of [stream, search]) {
			expect(flat(box.replace(/^body\./u, 'body.snowflake-method-reduce-motion.')), box).toContain('transition: none;');
		}
		// What stands in the margins keeps the strength alone and takes the brightness as its own filter.
		const wheel = `${on} .snowflake-method-contents-wheel`;
		const card = `${on} .snowflake-method-rail-card`;
		for (const part of [wheel, `${on} .snowflake-method-milestone::before`, card]) {
			expect(flat(part), part).toContain(inner);
			expect(flat(part), part).toContain(filter);
		}
		expect(flat(wheel)).toContain('transition: opacity 200ms ease-in-out, filter 200ms ease-in-out;');
		// A card goes on gliding with its words: the fade is added to its own transitions.
		expect(flat(card)).toContain(
			'transition: top 250ms ease-out, border-color 150ms ease-out, box-shadow 150ms ease-out, opacity 200ms ease-in-out, filter 200ms ease-in-out;',
		);
		expect(flat(card.replace(/^body\./u, 'body.snowflake-method-reduce-motion.'))).toContain(
			'transition: top 250ms ease-out, border-color 150ms ease-out, box-shadow 150ms ease-out;',
		);
		expect(flat(wheel.replace(/^body\./u, 'body.snowflake-method-reduce-motion.'))).toContain('transition: none;');
		// While a note is written in, the wheel goes on stepping back with the neighbours where that is further.
		const writing = `${on} .snowflake-method-contents-margin.is-writing .snowflake-method-contents-wheel`;
		expect(flat(writing)).toContain(
			`opacity: min(var(${FOCUS_FADE_PROPERTIES.areaInnerOpacity}, var(${FOCUS_FADE_PROPERTIES.areaOpacity}, 0.25)), var(--snowflake-method-focus-beside-opacity));`,
		);
		// A margin comes back whole, by the side the view says is in use: that half of the black is
		// lifted on the stream and on the find bar over it...
		const view = '.snowflake-method-manuscript-view';
		for (const side of ['left', 'right']) {
			for (const box of ['.snowflake-method-manuscript-stream', '.snowflake-method-stream-search']) {
				const given = flat(`${dim} ${view}.is-${side}-lit ${box}`);
				expect(given, `${side} ${box}`).toContain(`--snowflake-method-focus-veil-${side}: transparent;`);
				expect(given, `${side} ${box}`).not.toContain(`--snowflake-method-focus-veil-${side === 'left' ? 'right' : 'left'}`);
			}
		}
		// ...and everything standing on that side comes back with it, by rules that outweigh the fades:
		// the wheel and the counts on the one, every card on the other. A card in hand comes back by itself.
		for (const back of [
			`${on} ${view}.is-left-lit .snowflake-method-contents-wheel`,
			`${on} ${view}.is-left-lit .snowflake-method-contents-margin.is-writing .snowflake-method-contents-wheel`,
			`${on} ${view}.is-left-lit .snowflake-method-milestone::before`,
			`${on} ${view}.is-right-lit .snowflake-method-rail-card`,
			`${card}.is-draft`,
			`${card}.is-editing`,
			`${card}.is-jumped`,
		]) {
			expect(flat(back), back).toContain('opacity: 1;');
			expect(flat(back), back).toContain('filter: none;');
		}
		// Nothing in a margin comes back alone under the pointer, and the wheel has no ground of its own to stand on.
		const block = styles.slice(styles.indexOf('/* The page\'s own tab steps back with the rest'), styles.indexOf('/* Solo: nothing but the page'));
		expect(block.length).toBeGreaterThan(0);
		expect(block).not.toMatch(/snowflake-method-(contents-wheel|rail-card|milestone)[^\s,{]*:(hover|focus-within)/u);
		expect(tidy(block.replace(/\/\*[\s\S]*?\*\//gu, ' '))).not.toContain(`${dim} .snowflake-method-contents-wheel`);
		// Beside a sheet the counts stand clear of it, a step past the page's own margin, and only
		// there: a page with no sheet keeps its counts where a narrow margin still holds them.
		expect(flat(`${dim} .snowflake-method-milestone::before`)).toContain(
			'right: calc(100% + var(--snowflake-method-page-margin, var(--size-4-8)) + var(--size-4-2));',
		);
		expect(styles).not.toMatch(/body\.snowflake-method-focus-dim\s/u);
		// The status bar lies over the column too, and is drawn there as its words alone.
		const status = flat('body.snowflake-method-focus-app.snowflake-method-focus-dim .status-bar:not(:hover)');
		expect(status).toContain('border-color: transparent;');
		expect(status).toContain('background-color: transparent;');
		// A finger has no hover to bring the header or the bar back by: they stay.
		for (const part of [header, bar]) {
			expect(flat(part.replace(/^body\./u, 'body.is-mobile.')), part).toContain('opacity: 1;');
		}
		// Told by classes and states alone.
		expect(block).not.toContain(':has(');
		expect(block).not.toContain('!important');
	});

	/**
	 * Solo puts the bar away with the rest: every button but the one that
	 * leads back out, which stays, faded. The bar keeps its room and comes
	 * back under the pointer or the keys, and stays while the dress popover
	 * hangs from it.
	 */
	it('puts the bar away in solo but for the way back out, and brings it back under the pointer or the keys', () => {
		const flat = (selector: string): string => declarations(selector).replace(/\s+/gu, ' ');
		const bar = 'body.snowflake-method-solo .snowflake-method-holds-page .snowflake-method-manuscript-toolbar';
		const away = `${bar}:not(:hover):not(:focus-within):not(.is-held)`;
		const buttons = flat(`${away} > *`);
		expect(buttons).toContain('opacity: 0;');
		// A button that is not seen is not pressed: the pointer there is over the bar.
		expect(buttons).toContain('pointer-events: none;');
		const out = flat(`${away} > .snowflake-method-toolbar-focus`);
		expect(out).toContain('opacity: 0.3;');
		expect(out).toContain('pointer-events: auto;');
		// The line under the bar goes with the buttons. Put away, the bar is ground of the faded area:
		// where the area is dimmed the bar and its line are darkened as the margins are, and the one
		// button takes the brightness as its filter.
		expect(flat(away)).toContain('border-bottom-color: var(--snowflake-method-focus-area-veil, transparent);');
		expect(flat(away)).toContain('box-shadow: inset 0 0 0 100vmax var(--snowflake-method-focus-area-veil, transparent);');
		expect(out).toContain(`filter: var(${FOCUS_FADE_PROPERTIES.areaFilter}, none);`);
		// Only what is drawn changes: the bar keeps its room, so the page under it never moves.
		for (const selector of [bar, `${bar} > *`, away, `${away} > *`, `${away} > .snowflake-method-toolbar-focus`]) {
			expect(flat(selector), selector).not.toMatch(
				/(?:^|[; ])(?:display|visibility|position|height|min-height|max-height|padding|margin|flex|transform)[a-z-]*:/u,
			);
		}
		// Both ways are a fade, stilled under Reduce animations by rules of the fades' own weight.
		expect(flat(`${bar} > *`)).toContain('transition: opacity 200ms ease-in-out, filter 200ms ease-in-out;');
		expect(flat(bar)).toContain('transition: border-color 200ms ease-in-out, box-shadow 200ms ease-in-out;');
		const still = bar.replace(/^body\./u, 'body.snowflake-method-reduce-motion.');
		expect(flat(still)).toContain('transition: none;');
		expect(flat(`${still} > *`)).toContain('transition: none;');
		// A note's bar is the stream's by its class, so the same rules put both away.
		expect(styles).not.toMatch(/body\.snowflake-method-solo[^{]*\.snowflake-method-note-toolbar/u);
		// Told by classes and states alone: nothing asks what the bar holds.
		const solo = styles.slice(styles.indexOf('/* Solo puts the bar away too'), styles.indexOf('/* Reduced motion stills every fade above'));
		expect(solo.length).toBeGreaterThan(0);
		expect(solo).not.toContain(':has(');
		expect(solo).not.toContain('!important');
	});

	/**
	 * A note of Obsidian's own wears the stream's dress from the same
	 * variables, under the one marker class the plugin puts on the leaf, with
	 * the theme's own values as fallback -- so a value left at the theme's
	 * renders exactly as the theme would, as the stream's rules promise.
	 */
	it('dresses a note of Obsidian’s own from the stream’s variables under the marker class', () => {
		const notes = section('Note typography');
		expect(notes.includes('!important')).toBe(false);
		expect(notes.includes(':has(')).toBe(false);
		expect(notes).not.toMatch(/text-indent/u);
		const typed = declarations(
			'.snowflake-method-note-dressed .markdown-source-view.mod-cm6 .cm-scroller',
		);
		expect(typed).toContain('font-family: var(--snowflake-method-manuscript-font, var(--font-text))');
		expect(typed).toContain('--snowflake-method-manuscript-line-height');
		expect(declarations('.snowflake-method-note-dressed .markdown-source-view')).toContain(
			'font-size: var(--snowflake-method-manuscript-font-size, var(--font-preferred-size))',
		);
		expect(declarations('.snowflake-method-note-dressed .markdown-preview-section > div > p')).toContain(
			'text-align: var(--snowflake-method-manuscript-align, start)',
		);
		expect(declarations('.snowflake-method-note-dressed .markdown-preview-section > div > p::before')).toContain(
			'width: var(--snowflake-method-manuscript-indent, 0)',
		);
		expect(declarations('.snowflake-method-note-dressed .markdown-source-view .cm-line.snowflake-method-paragraph-line')).toContain(
			'hyphens: var(--snowflake-method-manuscript-hyphens, manual)',
		);
		// The ground outweighs the app's own `.workspace-split.mod-root .view-content`,
		// and the header's its `.is-focused .workspace-leaf.mod-active .view-header`;
		// both under the stream's own name, which the bar above the note paints.
		expect(declarations('.snowflake-method-note-dressed.snowflake-method-note-dressed.snowflake-method-note-dressed .view-content')).toContain(
			'background-color: var(--snowflake-method-manuscript-surface)',
		);
		expect(declarations('.snowflake-method-note-dressed.snowflake-method-note-dressed.snowflake-method-note-dressed.snowflake-method-note-dressed .view-header')).toContain(
			'background-color: var(--snowflake-method-manuscript-surface)',
		);
		expect(declarations('body.theme-light .snowflake-method-note-dressed')).toContain(
			'--snowflake-method-manuscript-surface',
		);
		// The properties and the section markers keep the app's own type, and
		// the empty section's placeholder takes the prose's.
		const chrome = declarations('.snowflake-method-note-dressed .metadata-container');
		expect(chrome).toContain('font-size: var(--font-preferred-size)');
		expect(chrome).toContain('font-family: var(--font-text)');
		expect(chrome).toContain('line-height: var(--line-height-normal)');
		expect(declarations('.snowflake-method-note-dressed .snowflake-managed-section-placeholder')).toContain(
			'font-family: var(--snowflake-method-manuscript-font, var(--font-text))',
		);
		// What the theme paints a shade off the page is painted a shade off the
		// tint: the generated block, a file embed and, through the name the
		// app's own rules read, code inline and in blocks. Without a tint the
		// theme's own stand, through the fallbacks.
		expect(declarations('.snowflake-method-note-dressed .cm-line.snowflake-managed-generated-line')).toContain(
			'background-color: var(--snowflake-method-manuscript-surface-alt, var(--background-primary-alt))',
		);
		expect(declarations('.snowflake-method-note-dressed .file-embed')).toContain(
			'var(--snowflake-method-manuscript-surface-alt, var(--background-primary-alt))',
		);
		const code = declarations('.snowflake-method-note-dressed');
		expect(code).toContain('--code-background: var(');
		expect(code).toContain('--snowflake-method-theme-code-background');
		const alt = declarations('body.theme-light .snowflake-method-note-dressed');
		expect(alt).toContain('--snowflake-method-manuscript-surface-alt: color-mix(');
		expect(alt).toContain('var(--snowflake-method-manuscript-tint-light)');
		expect(declarations('body.theme-dark .snowflake-method-note-dressed')).toContain(
			'var(--snowflake-method-manuscript-tint-dark)',
		);
		// The grid lines are the stream's alone: a heading or a marker in a
		// note of the app's own sits at a pitch of its own, and rules through
		// it read as a mess, so no rule is drawn on a note at all.
		expect(notes).not.toMatch(/::after|mask-image|is-guide-/u);
		// Every rule in the section stands under the marker class or names it.
		const selectors = notes
			.replace(/\/\*[\s\S]*?\*\//g, ' ')
			.split('}')
			.map((entry) => entry.split('{')[0] ?? '')
			.flatMap((list) => list.split(','))
			.map((one) => one.trim())
			.filter((one) => one.length > 0);
		expect(selectors.length).toBeGreaterThan(0);
		for (const selector of selectors) {
			expect(selector, selector).toContain('.snowflake-method-note-dressed');
		}
	});

	/**
	 * The same paragraph breaks into the same rows in the stream and in a
	 * dressed note beside it: both editors let a space hang at a row's end
	 * rather than carry it to the next row, a table cell's editor keeping the
	 * app's own, and the stream's column is a note's -- the measure as a text
	 * column, inside the app's own margin across a note.
	 */
	it('breaks a paragraph into the same rows in the stream and in a dressed note', () => {
		expect(declarations('.snowflake-method-two-faces .cm-content.cm-lineWrapping')).toContain('white-space: pre-wrap');
		// The caret and selection the editor draws itself on WebKit wear the
		// theme's colours: the focused selection rule outweighs CodeMirror's
		// own, which weighs five classes and is mounted after every stylesheet.
		expect(declarations('.snowflake-method-two-faces .cm-editor > .cm-scroller > .cm-cursorLayer > .cm-cursor')).toContain(
			'border-left-color: var(--caret-color)',
		);
		expect(
			declarations(
				'.snowflake-method-two-faces .cm-editor.cm-focused > .cm-scroller > .cm-selectionLayer > .cm-selectionBackground',
			),
		).toContain('background-color: var(--text-selection)');
		expect(
			declarations('.snowflake-method-note-dressed .markdown-source-view.mod-cm6 .cm-content.cm-lineWrapping:not(.cm-table-widget *)'),
		).toContain('white-space: pre-wrap');
		const column = declarations('.snowflake-method-manuscript-end').replace(/\s+/gu, ' ');
		expect(column).toContain('--snowflake-method-page-margin: var(--file-margins-x, var(--size-4-8))');
		expect(column).toContain(
			'max-width: calc( var(--snowflake-method-manuscript-width, var(--file-line-width)) + var(--snowflake-method-page-margin) * 2 )',
		);
		expect(column).toContain('padding-inline: var(--snowflake-method-page-margin)');
		expect(styles).not.toContain('--snowflake-method-manuscript-box');
	});

	/**
	 * A column may be set far narrower than what stands over it. The find
	 * bar stacks over such a column as it does in a narrow pane, inside the
	 * column's own edges, and keeps the least the stacked bar needs over a
	 * column narrower still. A chapter's header gives its buttons a line of
	 * their own sooner than let them stand out past the column's end.
	 */
	it('keeps the find bar and a chapter’s header usable over a narrow column', () => {
		const tidy = (text: string): string => text.replace(/\s+/gu, ' ').replace(/\( /gu, '(').replace(/ \)/gu, ')');
		const bare = styles.replace(/\/\*[\s\S]*?\*\//gu, ' ');
		const bar = tidy(
			declarations(
				".workspace-leaf-content[data-type='snowflake-method-manuscript'] .document-search-container.snowflake-method-stream-search",
			),
		);
		// The rows are as wide as the chapters' column with its margins, or as the least the stacked bar needs.
		expect(bar).toContain(
			'--snowflake-method-search-measure: max(calc(var(--snowflake-method-manuscript-width, var(--file-line-width)) + var(--file-margins-x, var(--size-4-8)) * 2), 20rem);',
		);
		// The bar is padded in to them, short of the room a scrollbar takes, so the room inside is the rows' own...
		expect(bar).toContain(
			'padding-inline: max(0px, calc((100% - var(--snowflake-method-scrollbar-width, 0px) - var(--snowflake-method-search-measure)) / 2));',
		);
		expect(bar).toContain('scrollbar-gutter: stable;');
		// ...and that room is what the stacked layout is chosen by: a narrow column as much as a narrow pane.
		expect(bar).toContain('container: snowflake-method-search / inline-size;');
		expect(bare).toContain('@container snowflake-method-search (max-width: 30rem)');
		const row = '.snowflake-method-stream-search .document-search';
		/** Every rule a row of the bar is named in, in the stylesheet's order. */
		const rows = bare
			.split('}')
			.filter((entry) =>
				(entry.split('{')[0] ?? '')
					.split(',')
					.map((one) => one.trim().replace(/\s+/gu, ' '))
					.includes(row),
			)
			.map((entry) => tidy(entry.split('{')[1] ?? ''));
		// Both rows stand in the chapters' column, and then take the bar's measure in its place.
		const held = rows.findIndex((rule) =>
			rule.includes('max-width: calc(var(--snowflake-method-manuscript-width, var(--file-line-width)) + var(--snowflake-method-page-margin) * 2);'),
		);
		const kept = rows.findIndex((rule) => rule.includes('max-width: var(--snowflake-method-search-measure);'));
		expect(held).toBeGreaterThan(-1);
		expect(kept).toBeGreaterThan(held);
		expect(tidy(bare)).toContain(
			`${row}, .snowflake-method-stream-search .document-replace { max-width: var(--snowflake-method-search-measure); }`,
		);
		// A header breaks into lines only where the number and the buttons cannot share one: the path
		// grows from nothing to its own length, so a long path never asks for a line of its own.
		expect(tidy(declarations('.snowflake-method-segment-header'))).toContain('flex-wrap: wrap;');
		const path = tidy(declarations('.snowflake-method-segment-path'));
		expect(path).toContain('flex: 1 1 0;');
		expect(path).toContain('max-width: max-content;');
		expect(path).toContain('text-overflow: ellipsis;');
		// The buttons stay at the line's end, and wrap among themselves where one line cannot hold them.
		const actions = tidy(declarations('.snowflake-method-segment-actions'));
		expect(actions).toContain('flex-wrap: wrap;');
		expect(actions).toContain('justify-content: flex-end;');
		expect(actions).toContain('margin-inline-start: auto;');
	});

	/**
	 * Obsidian 1.16 gives its own replace row a spacer, for the toggle it
	 * added to its own find row. The stream's bar has a spacer of its own,
	 * which serves every version, and with the two the replace box stood a
	 * button and a gap out from under the find box.
	 */
	it('starts the stream’s replace box under its find box', () => {
		const bare = styles.replace(/\/\*[\s\S]*?\*\//gu, ' ').replace(/\s+/gu, ' ');
		// The bar's own spacer stands where the chevron stands in the row above.
		expect(bare).toContain('.snowflake-method-stream-search .snowflake-method-search-spacer { visibility: hidden; }');
		// The app's is taken out.
		expect(declarations('.snowflake-method-stream-search .document-replace::before')).toContain('content: none');
	});

	/**
	 * Obsidian 1.16 writes its own replace buttons out in words on a phone:
	 * `.is-phone .document-replace-buttons .document-search-button` loses the
	 * padding over and under it, and its `.svg-icon` is hidden for a label the
	 * app's buttons carry. The stream's buttons wear the same classes and carry
	 * an icon alone, so there they were empty and had no height.
	 */
	it('keeps the stream’s replace buttons their icons on a phone', () => {
		const tidy = (text: string): string => text.replace(/\s+/gu, ' ');
		const button = 'body.is-phone .snowflake-method-stream-search .document-replace-buttons .document-search-button';
		// The box every icon button of the app has, which the arrows over them keep on a phone.
		expect(tidy(declarations(button))).toContain('padding: var(--size-2-2) var(--size-2-3);');
		// The icon shows as it does in any flex button.
		expect(tidy(declarations(`${button} .svg-icon`))).toContain('display: block;');
		// Each outranks the app's rule, which is three classes deep on the button and four on its icon.
		const classes = (selector: string): number => selector.split('.').length - 1;
		expect(classes(button)).toBeGreaterThan(3);
		expect(classes(`${button} .svg-icon`)).toBeGreaterThan(4);
	});

	/**
	 * The stream derives the same shade off its tinted page for code and
	 * embeds, and takes the theme's code background down from the body first,
	 * so a leaf without a tint shows the theme's own.
	 */
	it('paints code a shade off the stream’s tinted page, and the theme’s own without one', () => {
		expect(styles).toContain('--snowflake-method-theme-code-background: var(--code-background)');
		const leaf = declarations(".workspace-leaf-content[data-type='snowflake-method-manuscript']");
		expect(leaf).toContain('--code-background: var(');
		expect(leaf).toContain('--snowflake-method-manuscript-surface-alt');
		expect(leaf).toContain('--snowflake-method-theme-code-background');
		const light = declarations("body.theme-light .workspace-leaf-content[data-type='snowflake-method-manuscript']");
		expect(light).toContain('--snowflake-method-manuscript-surface-alt: color-mix(');
		expect(light).toContain('var(--snowflake-method-manuscript-tint-light)');
		expect(declarations("body.theme-dark .workspace-leaf-content[data-type='snowflake-method-manuscript']")).toContain(
			'var(--snowflake-method-manuscript-tint-dark)',
		);
		expect(declarations(".workspace-leaf-content[data-type='snowflake-method-manuscript'] .file-embed")).toContain(
			'var(--snowflake-method-manuscript-surface-alt, var(--background-primary-alt))',
		);
	});

	/**
	 * A pane too narrow for a margin holds the cards back as it holds the
	 * milestone labels back, hidden rather than gone, and leaves only a
	 * proposal being written, or a card whose form is open, on view.
	 */
	it('holds the margin cards back in a tight pane, all but the ones being written', () => {
		expect(styles.includes('is-revision-overlay')).toBe(false);
		const held = '.is-revision-tight .snowflake-method-rail-card:not(.is-draft):not(.is-editing)';
		expect(declarations(held)).toContain('visibility: hidden');
		expect(declarations(held)).not.toContain('display');
		const rail = declarations('.is-revision-tight .snowflake-method-revision-rail');
		expect(rail).toContain('right: 0');
		expect(rail).toContain('left: auto');
		expect(declarations('.is-milestone-tight .snowflake-method-milestone::before')).toContain(
			'visibility: hidden',
		);
	});

	/**
	 * Before a pane is tight the rail narrows with the margin: the view
	 * publishes the margin it measured, the stylesheet takes it less the
	 * rail's room down to a floor, and the floor plus the room is the view's
	 * own threshold, so the two cannot drift apart. A narrow card breaks its
	 * row of answers rather than cutting one short.
	 */
	it('narrows the rail to the margin before holding it back', () => {
		expect(declarations('.snowflake-method-revision-rail')).toContain(
			`width: clamp(${String(RAIL_FLOOR)}px, calc(var(--snowflake-method-margin-room, 300px) - ${String(RAIL_ROOM)}px), ${String(RAIL_WIDTH)}px)`,
		);
		expect(RAIL_TIGHT_MARGIN).toBe(RAIL_FLOOR + RAIL_ROOM);
		expect(declarations('.snowflake-method-rail-actions')).toContain('flex-wrap: wrap');
		expect(declarations('.snowflake-method-rail-actions.is-balanced .snowflake-method-rail-action')).toContain(
			'min-width: max-content',
		);
		expect(declarations('.snowflake-method-rail-action')).not.toContain('text-overflow');
		// On mobile the answers keep the rail's own side padding, so three
		// still stand abreast in a card narrowed to the margin.
		expect(declarations('body.is-mobile .snowflake-method-rail-action')).toContain(
			'padding-inline: var(--size-4-2)',
		);
	});

	/**
	 * The wheel of chapters stands in the other margin by the rail's own
	 * figures, so the two cannot drift apart: as wide as a card, narrower
	 * down to the card's floor, with the rail's room to the pane's edge and
	 * to the column, and the lane the word milestones keep counted out of
	 * its width. Its box is placed by what the view measures of the page,
	 * shown only under the view's class. The wheel itself turns without
	 * script: the browser brings a row to rest in the middle, each row is
	 * drawn by its own place in the column, and the list reads the wheel's
	 * height from the wheel, however short the pane cut it.
	 */
	it('stands the wheel of chapters in the left margin by the rail\u2019s figures, and turns it without script', () => {
		const box = declarations('.snowflake-method-contents-margin');
		expect(box).toContain('position: absolute');
		expect(box).toContain('display: none');
		expect(box).toContain('top: var(--snowflake-method-stream-top, 0)');
		expect(box).toContain('left: var(--snowflake-method-stream-left, 0)');
		expect(box).toContain('width: var(--snowflake-method-margin-room, 0)');
		expect(box).toContain('height: var(--snowflake-method-stream-height, 0)');
		expect(box).toContain('justify-content: flex-end');
		expect(box).toContain('pointer-events: none');
		// The room the rail keeps: its gap from the column, with the lane
		// beside it, and its room to the pane's edge.
		expect(box).toMatch(
			/padding: var\(--size-4-8\) calc\(var\(--size-4-2\) \+ var\(--snowflake-method-contents-lane, 0px\)\)\s+var\(--size-4-8\) var\(--size-4-3\)/u,
		);
		// The lane's floor is read in the labels' own type, so the box wears it.
		expect(box).toContain('font-size: var(--font-ui-smaller)');
		expect(declarations('.snowflake-method-milestone::before')).toContain(
			'font-size: var(--font-ui-smaller)',
		);
		expect(declarations('.is-contents > .snowflake-method-contents-margin')).toContain('display: flex');
		const wheel = declarations('.snowflake-method-contents-wheel');
		expect(wheel).toContain(
			`width: clamp(${String(RAIL_FLOOR)}px, calc(var(--snowflake-method-margin-room, 300px) - ${String(RAIL_ROOM)}px - var(--snowflake-method-contents-lane, 0px)), ${String(RAIL_WIDTH)}px)`,
		);
		expect(wheel).toContain(
			'height: calc(var(--snowflake-method-contents-rows, 11) * var(--snowflake-method-contents-row))',
		);
		expect(wheel).toContain('max-height: 100%');
		expect(wheel).toContain('container-type: size');
		expect(wheel).toContain('pointer-events: auto');
		const list = declarations('.snowflake-method-contents-list');
		expect(list).toContain('padding: calc(50cqh - var(--snowflake-method-contents-row) / 2) 0');
		expect(list).toContain('scroll-snap-type: y mandatory');
		expect(list).toContain('overscroll-behavior: contain');
		expect(list).toContain('scrollbar-width: none');
		expect(list).toContain('mask-image: linear-gradient(to bottom, transparent, #000 50%, transparent)');
		const row = declarations('.snowflake-method-contents-row');
		expect(row).toContain('height: var(--snowflake-method-contents-row)');
		expect(row).toContain('scroll-snap-align: center');
		// Every row is laid out once: undrawn rows drawn again as they came
		// into sight halved the frame rate of a turn through a long book.
		expect(row).not.toContain('content-visibility');
		const name = declarations('.snowflake-method-contents-wheel button.snowflake-method-contents-item');
		expect(name).toContain('text-overflow: ellipsis');
		expect(name).toContain('white-space: nowrap');
		// The names start on one edge, the left, in the margin and the sidebar
		// alike, and a row grows smaller about the point its words start at,
		// the button's own inset, which keeps that edge straight. No rule of
		// the sidebar's sets them otherwise.
		expect(name).toContain('text-align: left');
		expect(name).toContain('padding: 0 var(--size-4-2)');
		expect(name).toContain('transform-origin: var(--size-4-2) 50%');
		expect(styles).not.toMatch(
			/\.snowflake-method-contents-view[^{]*\.snowflake-method-contents-item[^{]*\{/u,
		);
		expect(name).toContain('background-color: transparent');
		expect(name).toContain('box-shadow: none');
		expect(
			declarations('.snowflake-method-contents-wheel button.snowflake-method-contents-item.is-active'),
		).toContain('color: var(--text-accent)');
		// The focus ring is drawn inside the row, where the list cuts none of it off.
		expect(
			declarations('.snowflake-method-contents-wheel button.snowflake-method-contents-item:focus-visible'),
		).toContain('box-shadow: inset 0 0 0 2px var(--background-modifier-border-focus)');
		// Everything between the wheel's heading and the next keeps to what the
		// review allows: no named colour in a mask, no override, no question
		// about what an element holds.
		const from = styles.indexOf('/* --- The wheel of chapters ');
		const to = styles.indexOf('/* --- The margin cards in a sidebar ');
		expect(from).toBeGreaterThan(-1);
		expect(to).toBeGreaterThan(from);
		const rules = styles.slice(from, to).replace(/\/\*[\s\S]*?\*\//gu, ' ');
		expect(rules).not.toMatch(/[\s(,](?:black|white)[\s,;)]|!important|:has\(/u);
		// A row is drawn by its own travel through the column where the
		// browser can, six rows either side of the middle, and the mask is
		// then only the dissolve at the ends.
		expect(rules).toContain('@supports (animation-timeline: view())');
		expect(rules).toContain('animation: snowflake-method-contents-turn linear both');
		expect(rules).toContain('animation-timeline: view(block)');
		expect(rules).toMatch(
			/animation-range: cover calc\(50% - 6 \* var\(--snowflake-method-contents-row\)\)\s+cover calc\(50% \+ 6 \* var\(--snowflake-method-contents-row\)\)/u,
		);
		expect(rules).toContain('@keyframes snowflake-method-contents-turn');
		expect(rules).toContain(
			'mask-image: linear-gradient(to bottom, transparent, #000 18%, #000 82%, transparent)',
		);
		// With animations reduced, by the plugin or by the system, a row keeps
		// its size and only fades.
		expect(
			declarations(
				'.snowflake-method-reduce-motion .snowflake-method-contents-wheel button.snowflake-method-contents-item',
			),
		).toContain('animation-name: snowflake-method-contents-fade');
		expect(rules).toMatch(
			/@media \(prefers-reduced-motion: reduce\) \{\s*\.snowflake-method-contents-wheel button\.snowflake-method-contents-item \{\s*animation-name: snowflake-method-contents-fade;/u,
		);
		const fade = /@keyframes snowflake-method-contents-fade \{([\s\S]*?)\n\}/u.exec(rules)?.[1] ?? '';
		expect(fade).toContain('opacity');
		expect(fade).not.toContain('scale');
		// The bar's door is lit while the wheel stands in the margin.
		expect(declarations('.snowflake-method-toolbar-contents.is-active')).toContain(
			'color: var(--interactive-accent)',
		);
		// In focus mode the wheel steps back while a note is written in, and
		// returns under the pointer or the keys.
		expect(
			declarations(
				'.snowflake-method-focus .snowflake-method-contents-margin.is-writing .snowflake-method-contents-wheel',
			),
		).toContain('opacity: var(--snowflake-method-focus-beside-opacity)');
		expect(
			declarations(
				'.snowflake-method-focus .snowflake-method-contents-margin.is-writing .snowflake-method-contents-wheel:focus-within',
			),
		).toContain('opacity: 1');
		// The dots that say a row has a menu: at the row's end, inside the
		// column so the dissolve takes them with their row, faint until
		// pointed at, with the name cut short a little sooner beside them.
		expect(row).toContain('position: relative');
		const dots = declarations('.snowflake-method-contents-wheel .snowflake-method-contents-more');
		expect(dots).toContain('position: absolute');
		expect(dots).toContain('right: var(--size-2-1)');
		expect(dots).toContain('color: var(--text-faint)');
		expect(dots).toContain('--icon-size: var(--icon-xs)');
		expect(
			declarations('.snowflake-method-contents-wheel .snowflake-method-contents-more:hover'),
		).toContain('color: var(--text-normal)');
		expect(
			declarations(
				'.snowflake-method-contents-wheel .has-more > button.snowflake-method-contents-item',
			),
		).toContain('padding-right: calc(var(--size-4-2) + var(--size-4-6))');
		// Named for a screen reader in words out of sight: a label would be
		// shown as a tooltip, and the dots are the whole of the hint.
		const dotsName = declarations('.snowflake-method-contents-unseen');
		expect(dotsName).toContain('width: 1px');
		expect(dotsName).toContain('overflow: hidden');
		expect(dotsName).toContain('opacity: 0');
		// Not clipped: the review's scanner counts a clip path against the sheet.
		expect(dotsName).not.toContain('clip-path');
		// They come in softly, and at once with animations reduced.
		expect(dots).toContain('animation: snowflake-method-contents-more 150ms ease-out');
		expect(
			declarations(
				'.snowflake-method-reduce-motion .snowflake-method-contents-wheel .snowflake-method-contents-more',
			),
		).toContain('animation: none');
		expect(rules).toMatch(
			/@media \(prefers-reduced-motion: reduce\) \{\s*\.snowflake-method-contents-wheel \.snowflake-method-contents-more \{\s*animation: none;/u,
		);
		// A finger's rows are the app's finger tall, in the margin and the drawer.
		expect(declarations('body.is-mobile .snowflake-method-contents-wheel')).toContain(
			'--snowflake-method-contents-row: var(--touch-size-m, 2.75rem)',
		);
		// And a finger's dots are as tall as their row and as wide.
		const fingerDots = declarations(
			'body.is-mobile .snowflake-method-contents-wheel .snowflake-method-contents-more',
		);
		expect(fingerDots).toContain('width: var(--touch-size-m, 2.75rem)');
		expect(fingerDots).toContain('height: 100%');
		expect(
			declarations(
				'body.is-mobile .snowflake-method-contents-wheel .has-more > button.snowflake-method-contents-item',
			),
		).toContain('padding-right: var(--touch-size-m, 2.75rem)');
		// The sidebar holds the same wheel in the middle of its column, at the
		// width the margin cards' blocks take there.
		const view = declarations('.workspace-leaf-content .view-content.snowflake-method-contents-view');
		expect(view).toContain('flex-direction: column');
		expect(view).toContain('align-items: center');
		expect(view).toContain('justify-content: center');
		expect(view).toContain('overflow: hidden');
		expect(declarations('.snowflake-method-contents-view .snowflake-method-contents-wheel')).toContain(
			`width: clamp(${String(RAIL_FLOOR)}px, 100%, 20rem)`,
		);
	});

	/**
	 * The sidebar lists the same cards in the flow: no top, no glide, the
	 * stripe lit on a card whose words are on the screen, and the stream's
	 * door to it wearing the count of cards on the page.
	 */
	it('lists the margin cards in the sidebar as the rail draws them', () => {
		const list = declarations('.snowflake-method-revision-rail.is-list');
		expect(list).toContain('position: static');
		expect(list).toContain('flex-direction: column');
		expect(list).toContain('align-items: stretch');
		const listed = declarations('.snowflake-method-revision-rail.is-list .snowflake-method-rail-card');
		expect(listed).toContain('position: static');
		expect(listed).not.toContain('top ');
		expect(listed).toContain('width: 100%');
		expect(listed).toContain('box-sizing: border-box');
		// Each chapter's block stands centred, between the margin's floor and a
		// reading measure, however wide the sidebar.
		const chapter = declarations('.snowflake-method-margin-cards-chapter');
		expect(chapter).toContain(`width: clamp(${String(RAIL_FLOOR)}px, 100%, 20rem)`);
		expect(chapter).toContain('margin-inline: auto');
		// The caret's card wears a cursor at the head of its compass and no colour of its own.
		expect(declarations('.snowflake-method-rail-caret')).toContain('display: none');
		expect(
			declarations('.snowflake-method-rail-card.is-caret .snowflake-method-rail-caret'),
		).toContain('display: inline-flex');
		// The questions under a funnel answer take the rows' own spacing.
		expect(declarations('.snowflake-method-filter-branch')).toContain('display: contents');
		// The count stands beside the icon, never over it.
		const count = declarations('.snowflake-method-toolbar-count');
		expect(count).not.toContain('position');
		expect(count).toContain('font-size: var(--font-ui-smaller)');
		expect(declarations('.snowflake-method-toolbar-cards')).toContain('gap: var(--size-2-1)');
		expect(
			declarations('.snowflake-method-revision-rail.is-list .snowflake-method-revision-card.is-in-view'),
		).toContain('border-left-color: var(--color-yellow)');
		expect(
			declarations('.snowflake-method-revision-rail.is-list .snowflake-method-foreshadowing-card.is-in-view'),
		).toContain('border-left-color: var(--color-purple)');
		expect(declarations('.snowflake-method-toolbar-count.is-empty')).toContain('display: none');
		// The band stays put over a column that scrolls on its own, as the sticky board's does.
		const view = declarations(
			'.workspace-leaf-content .view-content.snowflake-method-margin-cards-view',
		);
		expect(view).toContain('flex-direction: column');
		expect(view).toContain('overflow: hidden');
		expect(declarations('.snowflake-method-margin-cards')).toContain('min-height: 0');
		expect(
			declarations('.snowflake-method-margin-cards-view .snowflake-method-sticky-scroll'),
		).toContain('overflow-y: scroll');
		expect(declarations('body.is-mobile .snowflake-method-margin-cards-view')).toContain(
			'--background-modifier-form-field',
		);
	});

	/**
	 * A dialog's text box grows and shrinks with its words from the floor
	 * its own rule gives it, without a handle, and the rule outweighs the
	 * compact forms' own by naming it again after it.
	 */
	it('fits the dialogs’ text boxes to their words', () => {
		const rules = styles
			.replace(/\/\*[\s\S]*?\*\//g, ' ')
			.replace(/\s+/gu, ' ')
			.split('}')
			.map((entry) => {
				const [head = '', body = ''] = entry.split('{');
				return { head: head.trim(), body };
			});
		const growing = rules.filter((rule) => rule.body.includes('field-sizing: content'));
		expect(growing).toHaveLength(1);
		const [grow] = growing;
		expect(grow?.head).toContain('.modal:is(.snowflake-method-form-modal, .snowflake-method-compact-form-modal) .modal-content textarea');
		expect(grow?.head).toContain('textarea.snowflake-method-corkboard-recovered-text');
		expect(grow?.body).toContain('resize: none');
		// The compact forms' rule, handle and all, comes first and is named
		// again by the growing rule after it, which so outweighs it.
		const compact = '.modal:is( .snowflake-method-project-modal, .snowflake-method-compact-form-modal ) .modal-content.snowflake-method-project-form textarea';
		const formRule = rules.findIndex((rule) => rule.head === compact && rule.body.includes('resize: vertical'));
		expect(formRule).toBeGreaterThan(-1);
		expect(grow?.head).toContain(compact);
		expect(rules.indexOf(grow!)).toBeGreaterThan(formRule);
	});

	/**
	 * The bar above a dressed note is the stream's bar, so the section owns
	 * no look of its own: only the room the leaf's content gives up, and only
	 * while the bar stands before it.
	 */
	it('dresses the prose box as the app dresses a textarea, and never stands the quoted text taller than the box', () => {
		const box = declarations(':where(.snowflake-method-prose-box)');
		expect(box).toContain('background: var(--background-modifier-form-field)');
		expect(box).toContain('white-space: pre-wrap');
		expect(box).toContain('overflow-y: auto');
		// Selectable, as the app makes its own editors: an older WebKit puts
		// no caret in text the body has made unselectable.
		expect(box).toContain('-webkit-user-select: text');
		expect(box).toContain('user-select: text');
		expect(declarations('.snowflake-method-prose-box:empty::before')).toContain('content: attr(data-placeholder)');
		expect(declarations('.snowflake-method-prose-box.is-disabled')).toContain('cursor: not-allowed');
		// The quote grows from the box's floor as the box does, no further than
		// its words, so the two share the panel's room and the quote is never
		// the taller; its body scrolls the rest. Nothing measures the frame.
		const quote = declarations('.snowflake-method-filling-panel .snowflake-method-source-summary');
		expect(quote).toContain('display: flex');
		expect(quote).toContain('flex-direction: column');
		expect(quote).toContain('flex: 1 1 calc(6 * 1.65 * var(--font-text-size) + 2 * var(--size-4-2))');
		expect(quote).toContain('min-height: 0');
		expect(quote).toContain('max-height: max-content');
		const quoteBody = declarations('.snowflake-method-filling-panel .snowflake-method-source-summary-body');
		expect(quoteBody).toContain('flex: 1 1 auto');
		expect(quoteBody).toContain('min-height: 0');
		expect(declarations('.snowflake-method-source-summary-body')).not.toContain('max-height:');
		expect(styles).not.toContain('--snowflake-method-frame-height');
		expect(declarations('.snowflake-method-source-summary-body')).toContain('overflow-y: auto');
		// Both hold the scrollbar's room on both edges, so neither jumps when
		// one of them scrolls and the other does not.
		expect(declarations('.snowflake-method-source-summary-body')).toContain('scrollbar-gutter: stable both-edges');
		expect(box).toContain('scrollbar-gutter: stable both-edges');
		expect(declarations('.snowflake-method-guided-section > p.snowflake-method-length-hint')).toContain('max-width: none');
		// Hidden bars leave the room as padding, a bar's native width, which
		// the hiding rule lets the plugin's probe go on measuring.
		expect(declarations('body.snowflake-method-hide-scrollbars .snowflake-method-prose-box')).toContain(
			'padding-inline: calc(var(--size-4-2) + var(--snowflake-method-scrollbar-native-width, 0px))',
		);
		expect(declarations('body.snowflake-method-hide-scrollbars .snowflake-method-source-summary-body')).toContain(
			'--snowflake-method-scrollbar-native-width',
		);
		// The quote's header stands where the hints' header above it does, the
		// same stripe and the same inset, so the icons and the names line up;
		// the bar's room is the body's alone.
		const header = declarations('.snowflake-method-source-summary-header');
		expect(header).toContain('padding-inline: var(--size-4-4)');
		expect(header).not.toContain('--snowflake-method-scrollbar-native-width');
		expect(declarations('.snowflake-method-writing-hints')).toContain('padding: var(--size-4-3) var(--size-4-4)');
		for (const box of ['.snowflake-method-writing-hints', '.snowflake-method-source-summary']) {
			expect(declarations(box), box).toContain('border-inline-start: 3px solid var(--interactive-accent)');
		}
		// A one-line field on the dashboard keeps the same room, a picker's
		// inner box for it; a search box is left alone, and no dialog rule
		// takes the room at all: a dialog keeps the app's spacing.
		const oneLine = declarations(".snowflake-method-dashboard input[type='text']:not(.snowflake-method-option-picker-input)");
		expect(oneLine).toContain('padding-inline: calc(var(--size-4-2) + var(--snowflake-method-scrollbar-native-width, 0px))');
		expect(declarations('.snowflake-method-dashboard .snowflake-method-option-picker-values')).toBe(oneLine);
		expect(styles).not.toMatch(/input\[type='search'\][^{]*\{[^}]*--snowflake-method-scrollbar-native-width/u);
		const rulesOnly = styles.replace(/\/\*[\s\S]*?\*\//g, ' ').split('}').map((entry) => entry.split('{'));
		for (const [selector = '', body = ''] of rulesOnly) {
			if (selector.includes('.modal') && body.includes('--snowflake-method-scrollbar-native-width')) {
				throw new Error(`a dialog rule keeps the scrollbar's room: ${selector.trim()}`);
			}
		}
		expect(declarations('body.snowflake-method-hide-scrollbars *:not(.snowflake-method-scrollbar-probe)')).toContain('scrollbar-width: none');
		expect(styles).toContain('body.snowflake-method-hide-scrollbars :not(.snowflake-method-scrollbar-probe)::-webkit-scrollbar');
		expect(declarations('.snowflake-method-source-summary-content')).toContain('font-size: var(--font-text-size)');
		// The paragraph box and the synopsis boxes take the column by one rule,
		// from a floor of six lines, and the sentence box of step 1 takes it
		// from two lines and a half. The description box inside step 2's
		// section shares the type and the six lines without taking a column.
		// The reasons box inside step 1's stands three lines and a half high and
		// scrolls past them; no rule gives the other four a height of their own.
		const floor = 'min-height: calc(6 * 1.65em + 2 * var(--size-4-2))';
		const stepBox = declarations('.snowflake-method-field .snowflake-method-synopsis-input');
		expect(stepBox).toContain('flex: 1 1 0');
		expect(stepBox).toContain(floor);
		expect(stepBox).toContain('resize: none');
		const sentenceBox = declarations('.snowflake-method-field .snowflake-method-one-sentence-summary-input');
		expect(sentenceBox).toContain('flex: 1 1 0');
		expect(sentenceBox).toContain('min-height: calc(2.5 * 1.65em + 2 * var(--size-4-1) + 2 * var(--input-border-width))');
		for (const line of ['font-size: var(--font-text-size)', 'line-height: 1.65', 'resize: none']) {
			expect(sentenceBox).toContain(line);
		}
		expect(declarations('.snowflake-method-field .snowflake-method-one-paragraph-summary-input')).toBe(stepBox);
		const sectionBox = declarations('.snowflake-method-field .snowflake-method-description-input');
		expect(sectionBox).not.toContain('flex:');
		for (const line of [floor, 'font-size: var(--font-text-size)', 'line-height: 1.65', 'resize: none']) {
			expect(stepBox).toContain(line);
			expect(sectionBox).toContain(line);
		}
		const reasonsBox = declarations('.snowflake-method-field .snowflake-method-audience-reasons-input');
		expect(reasonsBox).toContain('height: calc(3.5 * 1.65em + 2 * var(--size-4-1) + 2 * var(--input-border-width))');
		expect(reasonsBox).toContain('min-height: 0');
		expect(reasonsBox).not.toContain('flex:');
		for (const line of ['font-size: var(--font-text-size)', 'line-height: 1.65', 'resize: none']) {
			expect(reasonsBox).toContain(line);
		}
		expect(styles).not.toMatch(
			/snowflake-method-(?:one-(?:sentence|paragraph)-summary|description)-input[^{]*\{[^}]*(?<![-\w])height:/u,
		);
		expect(declarations('.snowflake-method-length-hint + .snowflake-method-actions')).toContain('margin-top: var(--size-4-4)');
	});

	/**
	 * The custom field pane's frame is drawn over its sections as the
	 * definition panes draw theirs over the trees, so their headings start on
	 * the same pixel; a pane too narrow for the definition panes' two columns
	 * lays its templates down the page as they lay their trees.
	 */
	it('frames the custom field pane as the definition panes are framed', () => {
		const frame = declarations('.snowflake-method-template-panel .snowflake-method-template-sections');
		expect(frame).toContain('border: 0');
		expect(frame).toContain('position: relative');
		const stroke = declarations('.snowflake-method-template-panel .snowflake-method-template-sections::after');
		expect(stroke).toContain('border: 1px solid var(--background-modifier-border)');
		expect(stroke).toContain('pointer-events: none');
		expect(stroke).toContain('z-index: 3');
		// The narrow block for this pane stands after the pane's own rules,
		// which an earlier block of the same weight would not outweigh.
		const query = '@container snowflake-dashboard (max-width: 60rem) {';
		const blocks: { start: number; body: string }[] = [];
		for (let at = styles.indexOf(query); at !== -1; at = styles.indexOf(query, at + 1)) {
			blocks.push({ start: at, body: styles.slice(at + query.length).split(/\n\}\n/u)[0] ?? '' });
		}
		const narrow = blocks.find((block) => block.body.includes('.snowflake-method-template-scroll {'));
		expect(narrow).toBeDefined();
		expect(styles.indexOf('.snowflake-method-template-scroll {')).toBeLessThan(narrow?.start ?? -1);
		expect(narrow?.body).toMatch(/\.snowflake-method-template-panel \.snowflake-method-template-sections \{[^}]*flex: 0 0 auto;[^}]*border: 1px solid/u);
		expect(narrow?.body).toMatch(/\.snowflake-method-template-panel \.snowflake-method-template-sections::after \{[^}]*content: none/u);
		expect(narrow?.body).toMatch(/\.snowflake-method-template-scroll \{[^}]*overflow-y: visible;[^}]*padding-inline-end: 0/u);
		// Stacked, nothing scrolls inside either pane, so each grows with its
		// content instead of keeping the window's height: a pane that kept it
		// closed its frame above its trees' end on a tablet and in a narrow
		// window. Each still fills a taller window, so it grows and never shrinks.
		expect(narrow?.body).toMatch(/\.snowflake-method-template-panel \{[^}]*flex: 1 0 auto/u);
		expect(styles.indexOf('.snowflake-method-template-panel {')).toBeLessThan(narrow?.start ?? -1);
		const stacked = blocks.find((block) => block.body.includes('.snowflake-method-definition-browser {'));
		expect(stacked).toBeDefined();
		expect(stacked?.body).toMatch(/\.snowflake-method-definition-panel \{[^}]*flex: 1 0 auto/u);
		expect(styles.indexOf('.snowflake-method-definition-panel {')).toBeLessThan(stacked?.start ?? -1);
		// The panes' own rules, read past the heading rule the first shares.
		expect(styles).toMatch(/\n\.snowflake-method-definition-panel \{[^}]*flex: 1 1 auto;/u);
		expect(styles).toMatch(/\n\.snowflake-method-template-panel \{[^}]*flex: 1 1 auto;/u);
	});

	it('gives the note toolbar its room without a look of its own', () => {
		const toolbar = section('Note toolbar');
		expect(toolbar.includes('!important')).toBe(false);
		expect(toolbar.includes(':has(')).toBe(false);
		const room = declarations('.snowflake-method-note-toolbar + .view-content');
		expect(room).toContain('flex: 1 1 auto');
		expect(room).toContain('min-height: 0');
		expect(room).toContain('height: auto');
		expect(toolbar).not.toMatch(/background|color:|font/u);
		// The header over the bar keeps the app's height over the stream and a
		// note alike, so the lines under the two bars stand level.
		expect(
			declarations(
				".workspace-leaf-content[data-type='snowflake-method-manuscript'] > .view-header",
			),
		).toContain('flex-shrink: 0');
		expect(declarations('.snowflake-method-note-dressed > .view-header')).toContain('flex-shrink: 0');
	});

	/**
	 * The typography's choice rows share the sliders' column, but the scope
	 * row above them keeps the width the app fits to the answer chosen, as the
	 * explorer's scope and the statistics' do: `width: auto` would size it to
	 * its longest answer instead, a gap before the chevron whenever a shorter
	 * one is chosen.
	 */
	it('leaves the typography scope at the width the app fits to its answer', () => {
		// The background scope's row too, which marks itself for it.
		const column = declarations(
			'.snowflake-method-typography-settings .setting-item:not(.snowflake-method-settings-dress + .setting-item):not(.snowflake-method-tint-scope-row) select.dropdown',
		);
		expect(column).toContain('width: var(--snowflake-method-presentation-control, 100px)');
		expect(styles).not.toMatch(/settings-dress\s*\+\s*\.setting-item\s+select\.dropdown\s*\{/u);
	});

	/**
	 * The typography panel's two dropdowns stand in the column its sliders
	 * end on, a hundred pixels wide. A touch screen's dropdown is set in
	 * larger type and padded for a finger, sixteen pixels before the words
	 * and thirty-two after, which left them fifty-two: Justified, sixty wide,
	 * read Justifie on a phone and on a tablet. Both boxes are widened there
	 * by what stands before a slider's rail, so they stay one width, end on
	 * the column and start where the reset buttons do.
	 */
	it("widens the typography panel's dropdowns on a touch screen, where a hundred pixels cut the answer short", () => {
		const mobile = declarations('body.is-mobile .snowflake-method-presentation-panel');
		expect(mobile).toMatch(
			/--snowflake-method-presentation-control: calc\(\s*100px \+ 2px \+ var\(--size-4-2\) \+ var\(--icon-s\) \+ 2 \* var\(--size-2-2\)\s*\);/u,
		);
		// Both dropdowns read the one measure, so they cannot come out two widths.
		expect(declarations('.snowflake-method-presentation-row select.dropdown')).toContain(
			'width: var(--snowflake-method-presentation-control, 100px)',
		);
		// The desktop's panel keeps the hundred pixels: nothing sets the measure on it without a touch screen's class.
		expect(styles).not.toMatch(/(?:^|\n)\.snowflake-method-presentation-panel \{[^}]*--snowflake-method-presentation-control/u);
		// The reset button is the width the measure adds: its symbol and its two paddings.
		const reset = declarations('.snowflake-method-presentation-row .snowflake-method-presentation-reset');
		expect(reset).toContain('--icon-size: var(--icon-s)');
		expect(reset).toContain('padding: var(--size-2-1) var(--size-2-2)');
	});

	/**
	 * The ground past the typography, read only under the classes the plugin
	 * puts on a window's body for a mode with a tint: over the whole app on
	 * the body itself, over the plugin alone on what it draws. Both rebuild
	 * the app's own palette from the tint, and the plugin's reach derives
	 * again what the app derives once on the body.
	 */
	it('carries the ground past the typography only under the body’s reach classes', () => {
		const scope = section('Background scope');
		const drawn = [
			".workspace-leaf-content[data-type='snowflake-method-manuscript']",
			".workspace-tab-header[data-type='snowflake-method-manuscript']",
			'.snowflake-method-note-dressed',
			'.snowflake-method-note-dressed-tab',
			".workspace-leaf-content[data-type^='snowflake-method-']",
			".workspace-tab-header[data-type^='snowflake-method-']",
			'.snowflake-method-dialog',
			'.snowflake-method-suggestions',
		];
		for (const target of drawn) expect(scope).toContain(target);
		for (const cls of Object.values(TINT_REACH_CLASSES)) expect(scope).toContain(cls);
		for (const mode of ['light', 'dark']) {
			expect(scope).toContain(`body.theme-${mode}.snowflake-method-tint-obsidian-${mode},`);
			expect(scope).toContain(`--snowflake-method-tint: var(--snowflake-method-manuscript-tint-${mode});`);
		}
		// Every tint read sits under a reach class: the body's own variables
		// are written only for a mode that has one.
		const blocks = scope.replace(/\/\*[\s\S]*?\*\//gu, ' ').split('}');
		for (const block of blocks.filter((one) => one.includes('--snowflake-method-manuscript-tint-'))) {
			expect(block).toMatch(/snowflake-method-tint-(?:typography|snowflake|obsidian)-(?:light|dark)/u);
		}
		// The app's ramp, rebuilt from the tint toward the text, and the names
		// the app paints by set from it.
		expect(scope).toContain('--color-base-00: var(--snowflake-method-tint);');
		expect(scope).toContain('--color-base-30: color-mix(in srgb, var(--snowflake-method-tint), var(--color-base-100) 12%);');
		expect(scope).toContain('--background-primary: var(--color-base-00);');
		expect(scope).toContain('--background-modifier-border: var(--color-base-30);');
		expect(scope).toContain('--text-faint: var(--color-base-50);');
		// The plugin's reach derives the app's derived names again, the
		// buttons on a Mac from the borders as the app has them there.
		expect(scope).toContain('--modal-background: var(--background-primary);');
		expect(scope).toContain('--tab-background-active: var(--background-primary);');
		// The names derived from those in turn: a table's header rule, an
		// embedded base, the rail's ink, the option pickers' group headings.
		expect(scope).toContain('--table-header-border-color: var(--table-border-color);');
		expect(scope).toContain('--bases-table-header-background: var(--background-primary);');
		expect(scope).toContain('--bases-table-group-background: var(--background-primary-alt);');
		expect(scope).toContain('--nav-item-color: var(--text-muted);');
		expect(scope).toContain('--snowflake-method-list-heading-rule: 1px solid var(--background-modifier-border);');
		expect(scope).toContain('--snowflake-method-list-heading-color: var(--text-muted);');
		expect(scope).toContain('body.mod-macos.theme-light.snowflake-method-tint-snowflake-light');
		expect(scope).toContain('--interactive-normal: var(--background-modifier-border);');
		// What Obsidian 1.16 began to derive on the body, where it reads the
		// app's own page: a switch's ground and a footnote's mark, and a
		// stepper's ground everywhere but on an iPhone or iPad, whose grey
		// shows any page through and is left alone.
		expect(scope).toContain('--toggle-background: var(--background-modifier-border-hover);');
		expect(scope).toContain('--footnote-ref-background: var(--background-primary-alt);');
		expect(scope).toContain('--footnote-ref-border-color: var(--background-modifier-border);');
		expect(scope).toContain('--footnote-ref-color: var(--text-muted);');
		for (const mode of ['light', 'dark']) {
			for (const reach of ['typography', 'snowflake']) {
				expect(scope).toContain(`body:not(.is-ios).theme-${mode}.snowflake-method-tint-${reach}-${mode}\n`);
			}
		}
		const stepper = scope.slice(scope.indexOf('body:not(.is-ios)'));
		expect(stepper).toContain('--stepper-background: var(--interactive-normal);');
		expect(stepper).toContain('--stepper-background-hover: var(--interactive-hover);');
		expect(scope.split('--stepper-background:').length - 1).toBe(1);
		for (const mode of ['light', 'dark']) {
			// A view in a sidebar paints the sidebar's ground the app leaves
			// outside it, but never over a translucent window's glass, which
			// the app paints beneath everything and lifts in full screen.
			for (const solid of [':not(.is-translucent)', '.is-fullscreen']) {
				expect(
					declarations(
						`body.theme-${mode}.snowflake-method-tint-snowflake-${mode}${solid} .mod-sidedock .workspace-leaf-content[data-type^='snowflake-method-']`,
					),
				).toContain('background-color: var(--background-secondary)');
			}
			// Over the whole app the glass is the tint, at the app's strength.
			expect(
				declarations(`body.theme-${mode}.snowflake-method-tint-obsidian-${mode}.is-translucent`).replace(/\s+/gu, ' '),
			).toContain(
				'--workspace-background-translucent: color-mix( in srgb, var(--snowflake-method-tint) 60%, transparent );',
			);
		}
		expect(scope).not.toMatch(/snowflake-method-tint-snowflake-(?:light|dark)\s+\.mod-sidedock/u);
	});

	/**
	 * Within the typography's reach the stream, a dressed note and the tabs
	 * over both take the whole rebuilt palette at every scope, so the line
	 * under their bar is the same line at every reach, and a tab joins its
	 * page whether the tabs are in a row or stacked.
	 */
	it('tints the stream, a dressed note and their tabs alike at every reach', () => {
		const scope = section('Background scope');
		for (const mode of ['light', 'dark']) {
			const typography = `body.theme-${mode}.snowflake-method-tint-typography-${mode}\n\t:is(\n\t\t.workspace-leaf-content[data-type='snowflake-method-manuscript'],\n\t\t.workspace-tab-header[data-type='snowflake-method-manuscript'],\n\t\t.snowflake-method-note-dressed,\n\t\t.snowflake-method-note-dressed-tab\n\t)`;
			// The ramp, the names painted by, the aliases and the buttons.
			expect(scope.split(typography).length - 1).toBe(4);
			expect(scope).toContain(`body.mod-macos.theme-${mode}.snowflake-method-tint-typography-${mode}`);
		}
		// A tab joins its page in a row by the active face, stacked by the ground.
		expect(scope).toContain('--tab-background-active: var(--background-primary);');
		expect(scope).toContain('--background-primary: var(--color-base-00);');
	});

	/**
	 * A locked section marker steps back to a quarter of its strength and
	 * comes back when pointed at or when the caret is on its line; an
	 * unlocked one is left alone, and the fade honours reduced motion.
	 */
	it('fades locked section markers until they are looked at', () => {
		// The marker's parts fade, never the line, whose background is a share
		// of the tint behind a plugin-written block in source mode.
		expect(declarations('.cm-line.snowflake-managed-boundary-line.is-locked > *')).toContain('opacity: 0.25');
		expect(styles).not.toMatch(/boundary-line\.is-locked\s*\{[^}]*opacity/u);
		expect(declarations('.cm-line.snowflake-managed-boundary-line.is-locked:hover > *')).toContain('opacity: 1');
		expect(declarations('.cm-line.snowflake-managed-boundary-line.is-locked.cm-active > *')).toContain('opacity: 1');
		expect(styles).not.toMatch(/boundary-line\.is-unlocked[^{]*\{[^}]*opacity/u);
		expect(
			declarations('.snowflake-method-reduce-motion .cm-line.snowflake-managed-boundary-line.is-locked > *'),
		).toContain('transition: none');
	});

	/**
	 * A row's split button is as wide as its word, and Edit's width at the
	 * least: Open is wider in English, and a fixed width cut it at both ends.
	 * The foreshadowing table's pair is the same button, not halves of its
	 * cell with the words adrift in them.
	 */
	it('fits a row\u2019s split button to its word, in every table', () => {
		const split = declarations('.snowflake-method-character-split-button');
		expect(split).toMatch(/(?:^|\s)width: auto;/u);
		expect(split).toContain('flex: 0 0 auto');
		expect(split).toContain('min-width: 4.75rem');
		expect(styles).not.toMatch(/foreshadowing-table[^{]*\.snowflake-method-character-split-button\s*\{/u);
		expect(styles).not.toMatch(/foreshadowing-table\.has-actions-column[^{]*\.snowflake-method-table-actions\s*\{/u);
	});

	/**
	 * The chevron's seam is a border of one width on every side, coloured on
	 * the seam's side alone: the app's superellipse corners bend a one-sided
	 * border into a wedge of page colour, a finger wide on a phone.
	 */
	it('draws the split button\u2019s seam as a uniform border coloured on one side', () => {
		const trigger = declarations('.snowflake-method-character-action-menu-trigger');
		expect(trigger).toContain('border: 1px solid transparent');
		expect(trigger).toContain('border-inline-start-color: var(--background-modifier-border-hover)');
		expect(trigger).not.toMatch(/border-inline-start: 1px/u);
	});

	/**
	 * A table becomes cards when its own frame is too narrow for it, not when
	 * the dashboard is: a table held at its floor in a narrower frame ran past
	 * the frame's edge. The floors are a property the frame reads, and the
	 * card rules key on the frame's word, weighing what they did before.
	 */
	it('stacks a table into cards by its own frame, at the table\u2019s own floor', () => {
		expect(styles).toMatch(/--snowflake-method-table-floor: 40rem;\s*min-width: var\(--snowflake-method-table-floor\);/u);
		expect(declarations('.snowflake-method-table.has-actions-column')).toContain('--snowflake-method-table-floor: 52rem');
		// The foreshadowing table's columns are slim enough to share the member
		// tables' floors, with the buttons and without.
		expect(declarations('.snowflake-method-table.snowflake-method-foreshadowing-table')).toContain(
			'--snowflake-method-table-floor: 52rem',
		);
		expect(
			declarations('.snowflake-method-table.snowflake-method-foreshadowing-table:not(.has-actions-column)'),
		).toContain('--snowflake-method-table-floor: 40rem');
		expect(styles).not.toMatch(/min-width: (?:40|52|60)rem;/u);
		expect(declarations('.snowflake-method-table-wrap:where(.is-stacked)')).toContain('border: 0');
		expect(declarations(':where(.snowflake-method-table-wrap.is-stacked) > .snowflake-method-table-head')).toContain(
			'display: none',
		);
		expect(declarations(':where(.snowflake-method-table-wrap.is-stacked) .snowflake-method-table td')).toContain(
			'display: grid',
		);
		// A card's labels share one column whatever room a cell keeps at its
		// end: a share of the card, which the cards' list measures.
		expect(declarations(':where(.snowflake-method-table-wrap.is-stacked) .snowflake-method-table td')).toContain(
			'grid-template-columns: minmax(7rem, 34cqi) minmax(0, 1fr)',
		);
		expect(declarations(':where(.snowflake-method-table-wrap.is-stacked) .snowflake-method-table tbody')).toContain(
			'container-type: inline-size',
		);
		expect(
			declarations(':where(.snowflake-method-table-wrap.is-stacked) .snowflake-method-table td:not(:last-child)'),
		).toContain('border-inline-end: 0');
		// Every line a cell holds keeps to the value column, one under another
		// and as close as the wide row's: the grid used to place a cell's second
		// child under the label. The row's menu is placed, not laid.
		expect(declarations(':where(.snowflake-method-table-wrap.is-stacked) .snowflake-method-table td')).toContain(
			'gap: 0 var(--size-4-2)',
		);
		expect(
			declarations(
				':where(.snowflake-method-table-wrap.is-stacked) .snowflake-method-table td > :where(:not(.snowflake-method-table-more))',
			),
		).toContain('grid-column: 2');
		expect(
			declarations(':where(.snowflake-method-table-wrap.is-stacked) .snowflake-method-table td.snowflake-method-member-categories'),
		).toContain('white-space: normal');
		// At its floor the foreshadowing description keeps room for a long
		// English word, 8.5rem, with the buttons' column and without it.
		const rem = (selector: string): number => Number(/(?:width|floor): ([\d.]+)rem/u.exec(declarations(selector))?.[1]);
		const fixed = ['name', 'related', 'role', 'place']
			.map((column) => rem(`col.snowflake-method-foreshadowing-column-${column}`))
			.reduce((sum, width) => sum + width, 0);
		// The buttons' column reads its width off the table, where the frame finds it.
		const buttons = Number(
			/--snowflake-method-table-actions-width: ([\d.]+)rem/u.exec(
				declarations('.snowflake-method-table.snowflake-method-foreshadowing-table'),
			)?.[1],
		);
		const floor = rem('.snowflake-method-table.snowflake-method-foreshadowing-table');
		const bare = rem('.snowflake-method-table.snowflake-method-foreshadowing-table:not(.has-actions-column)');
		expect(floor - fixed - buttons).toBeGreaterThanOrEqual(8.5);
		expect(bare - fixed).toBeGreaterThanOrEqual(8.5);
		const narrow = styles
			.replace(/\/\*[\s\S]*?\*\//gu, ' ')
			.split('@container snowflake-dashboard (max-width: 42rem) {')
			.slice(1)
			.map((block) => block.split(/\n\}\n/u)[0] ?? '');
		expect(narrow.length).toBeGreaterThan(0);
		for (const block of narrow) expect(block).not.toMatch(/\.snowflake-method-table(?:[\s.:{>]|-wrap|-head)/u);
	});

	/**
	 * An actions column is as wide as its first row's buttons need, in every
	 * language, so they stand the cell's padding from either edge; the floor
	 * grows by what it takes past the width the table says. The frame works
	 * both out from the two widths the table says, so the columns take their
	 * width from the table, and the table says both in plain rem or px, the
	 * only forms the frame reads. Held to eleven rems, French and German ran
	 * Delete past the column's edge and the English pair stood eight pixels
	 * off the frame's side; Delete itself is as wide as its word, four rems at
	 * the least, in the column too.
	 */
	it('fits an actions column to its buttons from the widths its table says', () => {
		const member = declarations('.snowflake-method-table.has-actions-column');
		expect(member).toContain('--snowflake-method-table-floor: 52rem');
		expect(member).toContain('--snowflake-method-table-actions-width: 11rem');
		expect(declarations('.snowflake-method-member-column-actions')).toContain(
			'width: var(--snowflake-method-table-actions-width)',
		);
		expect(declarations('.snowflake-method-table.snowflake-method-foreshadowing-table')).toContain(
			'--snowflake-method-table-actions-width: 12.5rem',
		);
		expect(declarations('col.snowflake-method-foreshadowing-column-actions')).toContain(
			'width: var(--snowflake-method-table-actions-width)',
		);
		expect(
			declarations('body.is-mobile .snowflake-method-table.snowflake-method-foreshadowing-table.has-actions-column'),
		).toContain('--snowflake-method-table-actions-width: 14rem');
		// The history's one button is fitted the same way, from sixteen rems.
		expect(declarations('.snowflake-method-table.snowflake-method-history-table.has-actions-column')).toContain(
			'--snowflake-method-table-actions-width: 16rem',
		);
		expect(declarations('col.snowflake-method-history-column-actions')).toContain(
			'width: var(--snowflake-method-table-actions-width)',
		);
		expect(styles).not.toContain('--snowflake-method-history-actions-width');
		const plain = styles.replace(/\/\*[\s\S]*?\*\//gu, ' ');
		// No rule holds a fitted column to a width of its own the frame cannot see.
		expect(plain).not.toMatch(
			/(?:member|foreshadowing|history)-column-actions\s*\{[^}]*(?:^|[\s;{])width:(?!\s*var\(--snowflake-method-table-actions-width\))/u,
		);
		const said = [...plain.matchAll(/--snowflake-method-table-(?:floor|actions-width):\s*([^;]+);/gu)].map(
			(match) => match[1]?.trim(),
		);
		expect(said.length).toBeGreaterThan(0);
		for (const value of said) expect(value).toMatch(/^\d+(?:\.\d+)?(?:rem|px)$/u);
		const remove = declarations('.snowflake-method-character-delete');
		expect(remove).toContain('width: auto');
		expect(remove).toContain('flex: 0 0 auto');
		expect(remove).toContain('min-width: 4rem');
		expect(
			declarations(
				'.snowflake-method-table.has-actions-column td:last-child > .snowflake-method-table-actions button.snowflake-method-character-delete',
			),
		).toContain('min-width: 4rem');
	});

	/**
	 * Folding the rail takes the words away and narrows it, and moves nothing
	 * else: the toggle, the headings and every row's frame, mark and count
	 * stand where they stood open. So the folded rules may not set the rail's
	 * padding, the toggle's place, the scroller's reach, a heading's columns
	 * or a row's padding and height; a row only lays its two marks at its
	 * ends, in the open row's own columns, and the folded rail is as wide as
	 * two circles and the open row's gap inside the two paddings and hairlines.
	 */
	it('folds the rail without moving its toggle, its headings or its rows', () => {
		const sheet = styles.replace(/\/\*[\s\S]*?\*\//gu, ' ');
		const folded = sheet
			.split('}')
			.map((entry) => entry.split('{'))
			.filter(([selector]) => (selector ?? '').includes('is-rail-compact'))
			.map(([selector, body]) => ({ selector: (selector ?? '').trim().replace(/\s+/gu, ' '), body: body ?? '' }));
		const still = [
			/\.snowflake-method-step-nav$/u,
			/\.snowflake-method-step-nav-head$/u,
			/\.snowflake-method-step-nav-scroll$/u,
			/button\.snowflake-method-rail-group-header$/u,
		];
		for (const { selector } of folded) {
			for (const pattern of still) expect(selector).not.toMatch(pattern);
		}
		const open = declarations('.snowflake-method-dashboard button.snowflake-method-step-button');
		expect(open).toContain('grid-template-columns: 1.75rem minmax(0, 1fr) 1.75rem');
		const row = declarations('.snowflake-method-dashboard:where(.is-rail-compact) button.snowflake-method-step-button');
		expect(row).toContain('grid-template-columns: 1.75rem 1.75rem');
		expect(row).toContain('justify-content: space-between');
		expect(row).not.toMatch(/padding|min-height|gap/u);
		expect(declarations(':where(.snowflake-method-dashboard.is-rail-compact) .snowflake-method-project-footer')).not.toContain(
			'margin',
		);
		// The folded control keeps its width: its rule stands level with the open
		// control's, which lets that one grow, and after it.
		const control = declarations('.snowflake-method-dashboard:where(.is-rail-compact) button.snowflake-method-project-control');
		expect(control).toContain('flex: 0 0 auto');
		expect(control).toContain('width: 1.875rem');
		// Two 28px circles and the open row's 8px gap, inside a row's 8px padding
		// and hairline on each side, inside the rail's own: 100px.
		expect(declarations(':where(.snowflake-method-dashboard.is-rail-compact) .snowflake-method-layout')).toContain(
			'grid-template-columns: 6.25rem minmax(0, 1fr)',
		);
		expect(6.25 * 16).toBe(28 + 8 + 28 + 2 * (8 + 1) + 2 * (8 + 1));
		// A workspace row keeps its sparkles' room folded, so the rows below it stay put.
		expect(declarations('.snowflake-method-dashboard button.snowflake-method-workspace-entry')).toContain('padding-block: 0.9rem');
		// The footer reaches the walls through the open rail's padding at every width.
		const narrow = sheet.split('@container snowflake-dashboard (max-width: 42rem) {')[1]?.split(/\n\}\n/u)[0] ?? '';
		expect(narrow).not.toContain('.snowflake-method-project-footer');
	});

	/**
	 * The footer at the rail's foot stands beside the app's own bar at the
	 * foot of the sidebar, where the vault is switched, and the two are read
	 * as one line across the window. At a fixed 26px row the footer came to
	 * 43px against the bar's 41.9, its rule a pixel higher. Its row is now
	 * worked out from what the app's bar is worked out from, so the two stay
	 * level under a theme with other sizes, and folded as open.
	 */
	it('stands the project footer as tall as the app\u2019s vault switcher, open and folded', () => {
		const flat = (rule: string): string => rule.replace(/\s+/gu, ' ');
		const footer = flat(declarations('.snowflake-method-project-footer'));
		// The switcher's name on the app's tight line with its padding, or the
		// bar's icons in theirs, whichever is the taller.
		expect(footer).toContain(
			'--snowflake-method-footer-row: max( calc( var(--size-4-1) * 2 + var(--vault-profile-font-size, var(--font-ui-small)) * var(--line-height-tight, 1.3) ), calc(var(--size-2-2) * 2 + var(--icon-s)) )',
		);
		// Around the row, what the app's bar has around its own.
		expect(footer).toContain('padding: var(--size-4-2)');
		expect(footer).toContain('border-top: 1px solid var(--background-modifier-border)');
		// The switcher takes the row open and folded, and the two buttons beside it.
		for (const selector of [
			'.snowflake-method-dashboard button.snowflake-method-project-control',
			'.snowflake-method-dashboard:where(.is-rail-compact) button.snowflake-method-project-control',
		]) {
			expect(declarations(selector), selector).toContain('height: var(--snowflake-method-footer-row, 1.625rem)');
		}
		const buttons = declarations(
			'.snowflake-method-dashboard .snowflake-method-project-footer button.snowflake-method-toolbar-button',
		);
		expect(buttons).toContain('height: var(--snowflake-method-footer-row)');
		expect(buttons).toContain('min-height: var(--snowflake-method-footer-row)');
		// The folded footer says nothing of a height of its own.
		expect(
			declarations(':where(.snowflake-method-dashboard.is-rail-compact) .snowflake-method-project-footer'),
		).not.toMatch(/height/u);
		// A finger's size still stands on a phone or a tablet, where no such bar is beside it.
		expect(declarations('body.is-mobile .snowflake-method-dashboard button.snowflake-method-project-control')).toContain(
			'height: var(--touch-size-m, 2.75rem)',
		);
		expect(declarations('body.is-mobile .snowflake-method-dashboard button.snowflake-method-toolbar-button')).toContain(
			'min-height: var(--touch-size-m, 2.75rem)',
		);
	});

	/**
	 * The rail's scrollbar stands outside it, just past its border in the gap
	 * before the main column: the scroller reaches through the end padding,
	 * the hairline and the bar's own width, and pads the rows back. So no bar
	 * changes the rail's padding, the rows' width or where the toggle stands,
	 * and the gap is never narrower than the bar and a little air.
	 */
	it('stands the rail\u2019s scrollbar outside its frame, in the gap before the main column', () => {
		const flat = (rule: string): string => rule.replace(/\s+/gu, ' ');
		const nav = declarations('.snowflake-method-step-nav');
		expect(nav).not.toContain('scrollbar-width');
		expect(nav).toContain('padding: var(--size-4-2) var(--size-4-2) 0');
		const scroller = flat(declarations('.snowflake-method-step-nav-scroll'));
		expect(scroller).toContain(
			'margin-inline-end: calc( -1 * (var(--size-4-2) + 1px + var(--snowflake-method-scrollbar-width, 0px)) )',
		);
		expect(scroller).toContain('padding-inline-end: calc(var(--size-4-2) + 1px)');
		expect(scroller).toContain('scrollbar-gutter: stable');
		expect(declarations('.snowflake-method-step-nav-head')).toContain('padding-inline-end: var(--size-4-2)');
		expect(declarations('.snowflake-method-step-nav-head')).not.toContain('scrollbar-width');
		expect(declarations('.snowflake-method-project-footer')).not.toContain('scrollbar-width');
		const gaps = styles
			.replace(/\/\*[\s\S]*?\*\//gu, ' ')
			.split('}')
			.filter((entry) => {
				const parts = entry.split('{');
				return (parts[parts.length - 2] ?? '').trim() === '.snowflake-method-layout';
			})
			.map((entry) => flat(/gap:([^;]+);/u.exec(entry)?.[1] ?? ''));
		expect(gaps).toEqual([
			' max( var(--size-4-5), calc(var(--snowflake-method-scrollbar-width, 0px) + var(--size-4-1)) )',
			' max( var(--size-4-3), calc(var(--snowflake-method-scrollbar-width, 0px) + var(--size-4-1)) )',
		]);
	});

	/**
	 * A rail row's circle at its end is the mark at its start over again: as
	 * large, and filled with no line round it, since a line drew it a size
	 * larger to the eye. Only there: the same circle on a board's lane or a
	 * card keeps its own size and its ring. A warning stands in a step's disc
	 * as its status would, tinted orange, its sign drawn as the marks' icons
	 * are. The link arrow stands alone with nothing behind it, which its own
	 * rule says later in the sheet at the same weight.
	 */
	it('draws a rail row\u2019s end circle as the mark at its start: as large, filled, with no line, a warning too', () => {
		const mark = declarations('.snowflake-method-step-number');
		const disc = declarations('.snowflake-method-step-button .snowflake-method-step-indicator');
		for (const side of ['width', 'height']) {
			const size = new RegExp(`${side}: ([\\d.]+rem)`, 'u');
			expect(size.exec(disc)?.[1]).toBe(size.exec(mark)?.[1]);
		}
		expect(disc).toContain('border: 0');
		expect(mark).toContain('background: var(--background-modifier-border)');
		expect(disc.replace(/\s+/gu, ' ')).toContain(
			'background: var( --snowflake-method-rail-disc, var(--background-modifier-border) )',
		);
		expect(declarations('.snowflake-method-step-indicator')).toContain('width: 1.25rem');
		expect(declarations('.snowflake-method-step-button .snowflake-method-step-indicator[data-digits=\'4\']')).toContain(
			'font-size: calc(var(--font-ui-smaller) * 0.75)',
		);
		const warning = '.snowflake-method-step-button .snowflake-method-step-indicator.has-managed-section-issue';
		expect(declarations(warning)).toContain('background: rgba(var(--color-orange-rgb), 0.15)');
		const sign = declarations(`${warning} svg`);
		const icon = declarations('.snowflake-method-worldbuilding-icon svg');
		for (const side of ['width: var(--icon-s)', 'height: var(--icon-s)']) {
			expect(sign).toContain(side);
			expect(icon).toContain(side);
		}
		expect(sign).toContain('stroke-width: var(--icon-s-stroke-width)');
		const discAt = styles.indexOf('.snowflake-method-step-button .snowflake-method-step-indicator {');
		const link = '.snowflake-method-step-indicator.snowflake-method-step-link-mark';
		expect(declarations(link)).toContain('background: transparent');
		expect(styles.indexOf(`${link} {`)).toBeGreaterThan(discAt);
		// A status mark takes the row's ink on its disc, over the status
		// colours set later at a lighter weight; a warning keeps its own.
		const status = '.snowflake-method-step-button .snowflake-method-step-indicator[data-status]:not(.has-managed-section-issue)';
		const flat = styles.replace(/\s+/gu, ' ');
		expect(flat).toContain(`${status} { color: inherit; }`);
		expect(flat.indexOf(`${status} {`)).toBeGreaterThan(
			flat.indexOf(".snowflake-method-step-indicator[data-status='skipped'] {"),
		);
		expect(flat).toContain(
			".snowflake-method-step-button .snowflake-method-step-indicator[data-status='not-started']::after { background: currentColor; }",
		);
	});

	/**
	 * The explorer section dresses Obsidian's own rows, where a colour of
	 * the plugin's own would clash with every theme: tokens alone, and
	 * nothing the explorer's own rules say is overruled.
	 */
	it('dresses the file explorer in the theme’s own tokens', () => {
		const explorer = section('File explorer');
		expect(explorer).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/iu);
		expect(explorer.includes('!important')).toBe(false);
		expect(explorer.includes(':has(')).toBe(false);
		expect(declarations('.nav-files-container .snowflake-method-explorer-count')).toContain('margin-inline-start: auto');
		expect(declarations('.nav-files-container .snowflake-method-explorer-count')).toContain('tabular-nums');
		expect(declarations('.nav-files-container .snowflake-method-explorer-count')).toContain('align-self: center');
		// Dressed as the app's own type tag, by the tag's variables.
		expect(declarations('.nav-files-container .snowflake-method-explorer-count')).toContain('color: var(--nav-tag-color)');
		expect(declarations('.nav-files-container .snowflake-method-explorer-count')).toContain('font-weight: var(--nav-tag-weight)');
		expect(declarations('.nav-files-container .snowflake-method-explorer-count')).toContain('background-color: var(--nav-tag-background)');
		expect(declarations('.nav-files-container .snowflake-method-explorer-count')).toContain('border-radius: var(--nav-tag-radius)');
		expect(declarations('.nav-files-container .snowflake-method-explorer-count')).toContain('font-size: 9px');
		expect(declarations('.nav-files-container .snowflake-method-explorer-count')).toContain('letter-spacing: 0.05em');
		expect(declarations('.nav-files-container .snowflake-method-explorer-count')).not.toContain('var(--font-monospace)');
		expect(declarations('.nav-files-container .snowflake-method-explorer-count')).toContain('padding: 0 var(--size-4-1)');
		expect(declarations('.snowflake-method-explorer-arranging .tree-item-self:not(.snowflake-method-explorer-row)')).toContain('pointer-events: none');
		expect(declarations('.snowflake-method-explorer-drag .tree-item-self:not(.snowflake-method-explorer-sibling)')).toContain('pointer-events: none');
		expect(declarations('.nav-files-container')).toContain('scrollbar-gutter: stable');
		expect(declarations('.snowflake-method-explorer-immersive .tree-item-self.snowflake-method-explorer-covered:not(.is-being-renamed) .tree-item-inner')).toContain('color: transparent');
		expect(declarations('.snowflake-method-explorer-immersive .tree-item-self.snowflake-method-explorer-covered .snowflake-method-explorer-count')).toContain('opacity: 0');
		expect(explorer.includes('animation')).toBe(false);
		expect(declarations('.nav-files-container .tree-item[data-snowflake-method-drop]::after')).toContain('var(--interactive-accent)');
		expect(declarations('.nav-files-container .tree-item[data-snowflake-method-drop]::after')).toContain('pointer-events: none');
	});

	/**
	 * A phone or a tablet draws the explorer's buttons in a drawer, which
	 * sizes a fade and the list's room for one line of them. Up to Obsidian
	 * 1.15 the app's own line stands there and the plugin's four take a
	 * second, so each measure grows by a line. From 1.16 the app keeps its own
	 * in a menu, marks the header for it and draws neither fade nor room, so
	 * the four bring both for the one line they are: the room on the list
	 * itself, which is what scrolls there, never on the box around it. Under
	 * the app's native toolbar the row stands clear of the strip the app keeps
	 * for it, the fade reaches on to the drawer's foot, and the list keeps the
	 * keyboard's room where that is the larger.
	 */
	it('sizes the drawer around the explorer’s tools for the lines of buttons it holds', () => {
		const explorer = section('File explorer');
		const head = '.nav-header.snowflake-method-explorer-with-buttons';
		const bare = '.nav-header.mod-no-buttons.snowflake-method-explorer-with-buttons';
		const flat = (css: string): string => css.replace(/\s+/gu, ' ');
		// Two lines, under the app's own.
		expect(
			declarations(`.is-mobile.is-floating-nav .workspace-drawer ${head}:not(.mod-no-buttons) > .nav-buttons-container::after`),
		).toContain('height: calc(72px + var(--touch-size-m) + var(--size-4-2))');
		expect(
			declarations(`.is-mobile.is-floating-nav.is-phone .workspace-drawer ${head}:not(.mod-no-buttons) > .nav-buttons-container::after`),
		).toContain('height: calc(120px + var(--touch-size-m) + var(--size-4-2))');
		expect(
			declarations(`.is-mobile.is-floating-nav.is-phone .workspace-drawer .workspace-leaf-content ${head}:not(.mod-no-buttons) ~ div:last-child`),
		).toContain('padding-bottom: calc(96px + var(--touch-size-m) + var(--size-4-2))');
		// No rule sizes for two lines without first asking whose line the other is.
		expect(explorer).not.toMatch(/explorer-with-buttons\s*(?:>|~)[^{]*\{[^}]*var\(--touch-size-m\)/u);
		// One line: the app's own fade, which it no longer draws for a header
		// whose buttons are in the menu.
		const fade = declarations(`.is-mobile.is-floating-nav .workspace-drawer ${bare} > .nav-buttons-container::after`);
		expect(fade).toContain("content: ''");
		expect(fade).toContain('position: absolute');
		expect(fade).toContain('inset: 0');
		expect(fade).toContain('width: calc(100% - var(--size-4-6))');
		expect(fade).toContain('height: 72px');
		expect(fade).toContain('background: linear-gradient(to bottom, var(--mobile-sidebar-background) 30%, transparent)');
		expect(fade).toContain('pointer-events: none');
		// The row's lift: nothing where the app draws its own bars, and the
		// height of the strip under the native toolbar where it does not.
		const lift = 'var(--snowflake-method-explorer-lift, 0px)';
		const strip = '--snowflake-method-explorer-lift: calc(var(--native-toolbar-clearance, 76px) + var(--size-4-2))';
		expect(declarations('body.is-sidebar-web-view.has-native-chrome.is-phone:not(.is-android) .workspace-drawer')).toContain(strip);
		expect(declarations('body.has-native-chrome.is-phone .workspace-drawer.is-docking')).toContain(strip);
		expect(
			declarations('body.is-sidebar-web-view.has-native-chrome.is-phone.is-android .workspace-drawer.has-native-bottom-bar'),
		).toContain('--snowflake-method-explorer-lift: calc(var(--safe-area-inset-bottom) + 72px + var(--size-4-2))');
		expect(declarations(`.is-phone .workspace-drawer ${bare} > .nav-buttons-container`)).toContain(`bottom: ${lift}`);
		const foot = flat(declarations(`.is-mobile.is-floating-nav.is-phone .workspace-drawer ${bare} > .nav-buttons-container::after`));
		expect(foot).toContain('top: auto');
		expect(foot).toContain(`bottom: calc(0px - ${lift})`);
		expect(foot).toContain(`height: calc(120px + ${lift})`);
		// Thirty in a hundred of the app's 120 pixels, kept as a length so the
		// lift can be added to it.
		expect(foot).toContain(`linear-gradient( to top, var(--mobile-sidebar-background) calc(36px + ${lift}), transparent )`);
		// The list's room, on the list.
		const list = `${bare} ~ .view-content > .nav-files-container`;
		expect(declarations(`.is-mobile.is-phone .workspace-drawer .workspace-leaf-content ${list}`)).toContain(
			`padding-bottom: calc(96px + ${lift})`,
		);
		expect(
			flat(
				declarations(
					`body.is-sidebar-web-view.has-native-chrome.is-phone:not(.is-android) .workspace-drawer .workspace-leaf-content ${list}`,
				),
			),
		).toContain(
			`padding-bottom: max( calc(96px + ${lift}), calc(var(--keyboard-height, 0px) + var(--mobile-toolbar-height, 0px) + var(--autoscroll-padding, 0px)) )`,
		);
		expect(explorer).not.toMatch(/mod-no-buttons[^{}]*~\s*\.view-content\s*\{/u);
	});

	it('leaves the theme its say', () => {
		expect(styles.includes('!important')).toBe(false);
	});

	/**
	 * A cell's foot keeps to itself until its own cell is asked for. It used to
	 * stay in sight wherever no row stood above it, which is one invitation
	 * beside a lone lane but the same invitation repeated through every empty
	 * cell once lanes stand side by side, so every foot now waits alike. Each
	 * way of asking must bring it back, or the foot a row drag lands on and the
	 * foot a scene is dropped onto would both be invisible while wanted.
	 */
	it('keeps every foot quiet until its own cell is asked for, and brings it back', () => {
		const timeline = section('Timeline');
		const feet = (opacity: string): string[] =>
			timeline
				.replace(/\/\*[\s\S]*?\*\//g, ' ')
				.split('}')
				.filter((rule) => new RegExp(`opacity:\\s*${opacity}\\s*;`).test(rule))
				.flatMap((rule) => (rule.split('{')[0] ?? '').split(','))
				.map((selector) => selector.trim())
				.filter((selector) => selector.includes('snowflake-method-timeline-subrow-input'));
		// Nothing narrows the dimming to some feet and not others.
		expect(feet('0')).toEqual([
			'.snowflake-method-timeline-subrow.is-trailing textarea.snowflake-method-timeline-subrow-input',
		]);
		const shown = feet('1').join(' ');
		for (const asking of [':hover', ':focus-within', '.is-time-drag', '.is-row-drag', '.is-scene-drag']) {
			expect(shown).toContain(asking);
		}
	});

	/**
	 * The stand-in bars are the scroller's only ones: its own are hidden both
	 * ways, since an Android tablet's web view older than Chromium 121 knows
	 * no scrollbar-width and drew them beside the stand-ins.
	 */
	it('hides the timeline scroller’s own bars both ways, so the stand-in bars are its only ones', () => {
		expect(declarations('.snowflake-method-timeline-scroll')).toContain('scrollbar-width: none');
		expect(declarations('.snowflake-method-timeline-scroll::-webkit-scrollbar')).toContain('display: none');
	});

	/** The selectors must also beat the hiding rules; a media query adds no specificity. */
	it('shows the timeline menus and add controls without hover on a coarse pointer', () => {
		const timeline = section('Timeline');
		const coarse = [...timeline.matchAll(/@media \(pointer: coarse\) \{([\s\S]*?)\n\}/g)];
		expect(coarse).toHaveLength(1);
		const shown = (coarse[0]?.[1] ?? '')
			.split('}')
			.filter((rule) => /opacity:\s*1\s*;/.test(rule))
			.flatMap((rule) => (rule.split('{')[0] ?? '').split(','))
			.map((selector) => selector.trim());
		expect(shown).toEqual([
			'.snowflake-method-timeline-subrow-text .clickable-icon.snowflake-method-timeline-subrow-more',
			'.snowflake-method-timeline .clickable-icon.snowflake-method-timeline-time-more',
			'.snowflake-method-timeline .clickable-icon.snowflake-method-timeline-seam-add',
			'.snowflake-method-timeline .clickable-icon.snowflake-method-timeline-cell-add',
			'.snowflake-method-timeline-subrow.is-trailing textarea.snowflake-method-timeline-subrow-input',
			'.snowflake-method-timeline button.snowflake-method-timeline-subrow-label.is-empty',
		]);
	});

	/**
	 * The way to delete a template stands beside the field that picks one. Awake
	 * it is red, in the theme's own token for an error and never a colour written
	 * into the file, so a theme that changes its red changes this one; asleep,
	 * for a preset that cannot go, it keeps the quiet of a control asleep.
	 */
	it('inks the template delete in the theme\u2019s own red, and only while it can be pressed', () => {
		const selector = '.snowflake-method-beat-sheet-template-line > .clickable-icon.snowflake-method-beat-sheet-template-delete';
		const awake = declarations(`${selector}:not(:disabled)`);
		expect(awake).toContain('color: var(--text-error)');
		expect(awake).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
		// The rule for the control in every state says nothing of its ink.
		expect(declarations(selector)).not.toMatch(/(?:^|;|\s)color:/);
	});

	/**
	 * The beat sheet wears the timeline's classes, so the timeline's rules dress
	 * it and its own section says only what an act adds. Three things hold that
	 * up. Nothing in it hides a control until hover, so it needs no block for a
	 * coarse pointer and none can be forgotten. Nothing in it is sticky but an
	 * act's head and its end, pinned at the field's edges as the time column
	 * is at the start of a row, since the parts that stuck inside a lane were
	 * taken out of the timeline for good. And an act's landing line is the
	 * timeline's own line, drawn again for the two elements the timeline has
	 * no name for.
	 */
	it('adds the acts to the timeline look and hides nothing a touch would need', () => {
		const sheet = section('Beat sheet').replace(/\/\*[\s\S]*?\*\//g, ' ');
		expect(sheet).not.toContain('@media');
		expect(sheet).not.toMatch(/opacity:\s*0\s*;/);
		expect(sheet).not.toMatch(/visibility:\s*hidden/);
		expect(sheet.match(/position: sticky/gu)).toHaveLength(1);
		const pinned = declarations('.snowflake-method-beat-sheet-act-head');
		expect(pinned).toContain('position: sticky');
		expect(pinned).toContain('background-color: var(--background-primary)');
		expect(pinned).toBe(declarations('.snowflake-method-beat-sheet-act-end'));
		expect(sheet).toMatch(/\.snowflake-method-beat-sheet-act-head \{[^}]*inset-inline-start: 0;[^}]*padding-inline-start: var\(--snowflake-method-beat-sheet-act-padding-start\)/u);
		expect(sheet).toMatch(/\.snowflake-method-beat-sheet-act-end \{[^}]*inset-inline-end: 0;[^}]*padding-inline-end: var\(--size-4-2\)/u);
		// The row itself carries no padding: it is the head's and the end's, so the pinned boxes cover it.
		expect(declarations('.snowflake-method-beat-sheet-act')).not.toContain('padding');
		const line = (selector: string): string[] =>
			declarations(selector)
				.split(';')
				.map((entry) => entry.trim())
				.filter((entry) => entry.length > 0);
		const timelineLine = line('.snowflake-method-timeline-row.is-drop-before::before');
		expect(timelineLine.length).toBeGreaterThan(0);
		expect(line('.snowflake-method-beat-sheet-act.is-drop-before::before')).toEqual(timelineLine);
		expect(line('.snowflake-method-beat-sheet-act-foot.is-drop-before::before')).toEqual(timelineLine);
		// The line is drawn from the element's own box, so both must be one.
		expect(declarations('.snowflake-method-beat-sheet-act')).toContain('position: relative');
		expect(declarations('.snowflake-method-beat-sheet-act-foot')).toContain('position: relative');
		// The symbols and the words stand together at the toolbar's end, in the end group every balanced
		// toolbar carries; no symbol of its own carries the margin that once sent the rest after it.
		expect(declarations('.snowflake-method-balanced-toolbar > .snowflake-method-toolbar-end')).toContain('justify-self: end');
		expect(styles).not.toContain('.snowflake-method-timeline-view-edit {');
		expect(styles).not.toContain('.snowflake-method-beat-sheet-export {');
		// The template field's description is two sentences the copy breaks onto two lines.
		expect(declarations('.snowflake-method-beat-sheet-template-setting .setting-item-description')).toContain('white-space: pre-line');
		// What a template's author wrote of it is set off as a quotation, by the app's own measures for one, and goes when there is none.
		const quote = declarations('.snowflake-method-beat-sheet-template-description');
		expect(quote).toContain('border-inline-start: var(--blockquote-border-thickness, 2px) solid');
		expect(quote).toContain('margin: 0');
		expect(quote).toContain('white-space: pre-wrap');
		expect(declarations('.snowflake-method-beat-sheet-template-description.is-hidden')).toContain('display: none');
	});

	/**
	 * An act's header is as wide as a beat's row at the least, or its rule would
	 * stop short of the rows once the field is too narrow and the table scrolls;
	 * and as tall as the head a timeline's lanes stand under, so the first act's
	 * rule runs level with the pool's. Each act's axis starts at its first node
	 * by a class the painter sets: the stylesheet may not ask which beat is
	 * first, since an act's header and foot stand between the rows. It runs on
	 * to the foot of the last beat's cell, as a timeline's does: stopped at the
	 * last node, the last beat's cell looked cut off from the rest.
	 */
	it('sizes an act from the timeline\u2019s own measures and starts each axis by the painter\u2019s word', () => {
		const act = declarations('.snowflake-method-beat-sheet-act');
		// The rows' floor: the time column, the gap and one lane, said once on the timeline.
		const floor = styles.match(/--snowflake-method-timeline-row-floor: calc\(([\s\S]*?)\n\t\);/u)?.[1] ?? '';
		for (const measure of [
			'var(--snowflake-method-timeline-time-width)',
			'var(--snowflake-method-timeline-lane-gap)',
			'var(--snowflake-method-timeline-lane-width)',
		]) {
			expect(floor, measure).toContain(measure);
		}
		expect(styles.match(/--snowflake-method-timeline-row-floor: calc\(/gu)).toHaveLength(1);
		expect(act).toContain('min-width: var(--snowflake-method-timeline-row-floor)');
		expect(act).toContain('min-height: var(--snowflake-method-timeline-head-height)');
		// A row alone with its lane is never narrower than its columns, so a pinned
		// time cell can travel the whole scroll within it, as the act's head can.
		const single = declarations(".snowflake-method-timeline[data-layout='single'] .snowflake-method-timeline-row");
		expect(single).toContain('min-width: var(--snowflake-method-timeline-row-floor)');
		expect(single).toContain('minmax(var(--snowflake-method-timeline-lane-width), 1fr)');
		const offset = 'var(--snowflake-method-timeline-node-offset)';
		expect(
			declarations('.snowflake-method-beat-sheet-beat.is-act-first .snowflake-method-timeline-axis::before'),
		).toContain(`inset-block-start: ${offset}`);
		const sheet = section('Beat sheet').replace(/\/\*[\s\S]*?\*\//g, ' ');
		// Nothing shortens the axis at its foot.
		expect(sheet).not.toContain('is-act-last');
		expect(sheet).not.toMatch(/axis::before\s*\{[^}]*inset-block-end/);
		expect(sheet).not.toMatch(/:(?:first|last|nth)-(?:of-type|child)/);
	});

	/**
	 * The timeline's own axis runs the whole of every cell. Two rules once
	 * trimmed it at the first and the last row by asking which row that was,
	 * and never matched one: a row stands among the table's head, its empty
	 * line and its tail, all boxes of one kind, so it is neither the first of
	 * its type nor the last. What they would have done had they matched is not
	 * what is wanted, so they are gone, and no rule asks a row its place again.
	 */
	it('runs a timeline\u2019s axis the whole of every cell, and asks no row whether it is the first or the last', () => {
		const timeline = section('Timeline').replace(/\/\*[\s\S]*?\*\//g, ' ');
		expect(declarations('.snowflake-method-timeline-axis::before')).toContain('inset-block: 0');
		expect(timeline).not.toMatch(/timeline-row:(?:first|last|nth)-(?:of-type|child)/);
		expect(timeline).not.toMatch(/timeline-axis::before\s*\{[^}]*inset-block-(?:start|end)/);
	});

	/**
	 * The line under an empty act starts under the act's words, and where those
	 * start is said once, from the header's own measures: written out again at
	 * the foot, it stayed put when a project that cannot be written hid the
	 * handle and the words moved. A folded column keeps the handles, the
	 * beats' with the acts', so the words stand over the beats' names either
	 * way, and the column is a handle wider than a timeline's folded one. The words' colour and size are set over the
	 * lane name's the button also wears, so their rule outweighs that one
	 * rather than merely following it in the file.
	 */
	it('starts the line under an act where the act\u2019s words start, handle or none, and sets the words over the lane name\u2019s by weight', () => {
		const start = 'var(--snowflake-method-beat-sheet-act-words-start)';
		expect(declarations('.snowflake-method-beat-sheet-act-foot .snowflake-method-character-empty')).toContain(`padding-inline: ${start}`);
		const stated = declarations('.snowflake-method-beat-sheet');
		expect(stated).toContain('--snowflake-method-beat-sheet-act-words-start:');
		expect(stated).toContain('var(--snowflake-method-corkboard-action-size)');
		// The padding before the handle is the pinned head's, and the gap after it the head's own.
		const head = declarations('.snowflake-method-beat-sheet-act-head');
		expect(head).toContain('gap: var(--snowflake-method-beat-sheet-act-gap)');
		expect(styles).toContain('.snowflake-method-beat-sheet-act-head {\n\tinset-inline-start: 0;\n\tpadding-inline-start: var(--snowflake-method-beat-sheet-act-padding-start);');
		// No handle, no room for one.
		expect(declarations('.snowflake-method-beat-sheet-act .snowflake-method-beat-sheet-act-handle:disabled')).toContain('display: none');
		const readOnly = declarations('.snowflake-method-beat-sheet.is-read-only');
		expect(readOnly).toContain('--snowflake-method-beat-sheet-act-words-start:');
		expect(readOnly).not.toContain('action-size');
		// Folded, the sheet keeps every handle it can be written with, and the handles' room with them.
		const foldedTimeline = declarations('.snowflake-method-timeline.is-time-collapsed');
		expect(foldedTimeline).toContain('--snowflake-method-timeline-time-folded-width: 10rem');
		expect(foldedTimeline).toContain('--snowflake-method-timeline-time-width: var(--snowflake-method-timeline-time-folded-width)');
		const foldedSheet = declarations('.snowflake-method-beat-sheet.is-time-collapsed');
		expect(foldedSheet).not.toContain('words-start');
		expect(foldedSheet.replace(/\s+/gu, ' ')).toContain(
			'--snowflake-method-timeline-time-width: calc( var(--snowflake-method-timeline-time-folded-width) + var(--snowflake-method-corkboard-action-size) + var(--size-2-1) )',
		);
		expect(
			declarations('.snowflake-method-beat-sheet.is-time-collapsed .snowflake-method-timeline-time-handle:enabled'),
		).toContain('display: flex');
		expect(styles).not.toContain('.snowflake-method-beat-sheet.is-time-collapsed .snowflake-method-beat-sheet-act-handle');
		const weight = (selector: string): number => (selector.match(/\./g) ?? []).length;
		const title = '.snowflake-method-beat-sheet .snowflake-method-beat-sheet-act button.snowflake-method-beat-sheet-act-title';
		const laneName = '.snowflake-method-timeline button.snowflake-method-timeline-lane-name';
		expect(declarations(title)).toContain('color: var(--text-accent)');
		expect(declarations(title)).toContain('font-size: var(--font-ui-medium)');
		expect(declarations(laneName)).toContain('color: var(--text-muted)');
		expect(weight(title)).toBeGreaterThan(weight(laneName));
	});

	/**
	 * A hyphenated name in element position is a custom element, and naming
	 * one ties the stylesheet to whatever library happens to draw it: the
	 * wikilink popup's group heading was `completion-section` in one
	 * CodeMirror and `li.cm-completionSection` in another, so the file named
	 * both and would have had to name the next. The plugin draws that heading
	 * itself now, and every element the file names is one the browser knows.
	 */
	/**
	 * A board that takes another surface's drop lights its whole field. The mark
	 * must add no box: the cards stand flush with both of the board's edges, so
	 * a border would move every one of them, and an inset shadow is painted
	 * under them and shows only in the gaps between. An outline turned inward
	 * takes no room and rounds with the radius, but it is painted with the
	 * board and not after it, so the room it draws in has to be made for it.
	 * This shipped as an inset shadow, square and buried, until the rule was
	 * read here.
	 */
	it('marks a board taking a whole drop without moving what stands on it', () => {
		const rule = styles
			.replace(/\/\*[\s\S]*?\*\//g, ' ')
			.split('}')
			.find((entry) => (entry.split('{')[0] ?? '').includes('.snowflake-method-corkboard.is-drop-target'));
		expect(rule).toBeDefined();
		const body = (rule ?? '').split('{')[1] ?? '';
		expect(body).toContain('outline: 2px dashed var(--interactive-accent)');
		expect(body).toContain('outline-offset: -2px');
		expect(body).toContain('border-radius:');
		expect(body).toContain('color-mix(in srgb, var(--interactive-accent) 8%, transparent)');
		expect(body).not.toContain('border:');
		expect(body).not.toContain('box-shadow');
		// The mark needs room of its own, and in one column a card is given the
		// canvas's whole width, so it is drawn under every card unless the board
		// comes in. The board's padding is the only inset the pool keeps: the head,
		// the band and the board each span the pool's whole width, so the rule under
		// the name and the mark below it run to the same two ends, and the cards
		// alone give up the room. Insetting the head and the band as well shipped,
		// and left the rule an inset short of the mark at either end.
		const inset = 'var(--snowflake-method-timeline-pool-inset)';
		// The padding sets the card's width as much as the mark's room: a card in
		// one column is given the canvas's whole width, so bringing the canvas down
		// to the pool's card width is what holds a card to the width set for it,
		// and sharing the rest between the sides is what centres it. The inset is
		// the floor, so the mark keeps room where a card would not fit.
		const board = declarations('.snowflake-method-timeline-pool .snowflake-method-corkboard');
		expect(board).toContain(`padding-inline: max(`);
		expect(board).toContain(inset);
		expect(board).toContain('(100% - var(--snowflake-method-timeline-pool-scene-width)) / 2');
		// The pool is one of its cards wide with that room on either side of it,
		// so the padding above has nothing to share out. Its card is the board's
		// own width until one is set, which a lane's is too, so a scene is the same
		// size in the pool as in a lane until either is changed. Sizing the pool by
		// its band instead cost it a further rem.
		const poolWidth = /--snowflake-method-timeline-pool-width:([^;]*);/.exec(styles)?.[1] ?? '';
		expect(poolWidth).toContain('var(--snowflake-method-timeline-pool-scene-width)');
		expect(poolWidth).toContain(`2 * ${inset}`);
		const frame = section('Timeline');
		expect(frame).toContain('--snowflake-method-timeline-pool-scene-width: var(--snowflake-method-corkboard-card-width);');
		expect(frame).toContain('--snowflake-method-timeline-scene-width: var(--snowflake-method-corkboard-card-width);');
		for (const spanning of [
			'.snowflake-method-timeline-pool-head',
			'.snowflake-method-timeline-pool .snowflake-method-prose-controls',
		]) {
			expect(declarations(spanning), spanning).not.toMatch(/(?:margin|padding|inset)-inline(?:-(?:start|end))?:/);
		}
		// The count circle is smaller than the icon button standing above it at the
		// same end, so it comes in by half the difference: what the eye pairs is the
		// count with the plus, not the ring's edge with the button's. The button is
		// the icon with Obsidian's own padding at either side, which is wider than
		// this plugin's action size: measuring it from that token left the two
		// middles two pixels apart.
		expect(declarations('.snowflake-method-timeline-pool-count')).toContain(
			'margin-inline-end: calc((var(--icon-s) + 2 * var(--size-2-3) - 1.25rem) / 2)',
		);
	});

	/**
	 * A group head is its name and a rule across whatever the name leaves. The
	 * name stood at its full width however narrow the board, so in the pool,
	 * which is one card wide, a linked chapter's name ran out over the cards and
	 * past the frame and pushed the rule off the end entirely.
	 */
	it('trims a group name to the board it heads', () => {
		const label = declarations('.snowflake-method-corkboard-group-label');
		expect(label).not.toContain('flex: 0 0');
		expect(label).toContain('min-width: 0');
		expect(label).toContain('white-space: nowrap');
		expect(label).toContain('overflow: hidden');
		expect(label).toContain('text-overflow: ellipsis');
		// A stub of rule is kept, so a head trimmed to the last letter still reads
		// as a head and not as a line of text that happens to stand above the cards.
		expect(declarations('.snowflake-method-corkboard-group-rule')).toMatch(/min-width:\s*var\(/);
	});

	/**
	 * The pool's band holds a field and five controls in one card's width. The
	 * count of what a search leaves standing has no room there: given it, the two
	 * numbers stack one above the other and push the band taller than the row it
	 * rides beside the workspace's own toolbar.
	 */
	it('leaves the pool band no count to stack', () => {
		expect(declarations('.snowflake-method-timeline-pool .snowflake-method-prose-state')).toContain(
			'display: none',
		);
	});

	/**
	 * The canvas is React Flow's, and a plugin's one stylesheet is all the app
	 * loads for it, so the library's own sheet is kept in this one. It is kept
	 * as the version installed ships it, with nothing changed but where it
	 * reaches: a library moved to another version without its sheet, or a rule
	 * of it mended by hand, is found here rather than on a canvas that draws
	 * its lines a little wrong.
	 */
	it('keeps the canvas engine\u2019s own stylesheet as the installed version ships it, and keeps it to the canvas', () => {
		const kept = section('Freeform engine');
		const scoped = scopeCss(engine, {
			under: '.snowflake-method-freeform-canvas',
			keyframes: 'snowflake-method-freeform-',
		});
		expect(scoped.length).toBeGreaterThan(engine.length);
		expect(kept.includes(scoped)).toBe(true);
		const selectors = [...kept.replace(/\/\*[\s\S]*?\*\//g, ' ').matchAll(/([^{}]+)\{/g)]
			.map((rule) => (rule[1] ?? '').trim())
			.filter((prelude) => !prelude.startsWith('@') && !/^(?:from|to|\d+%)$/.test(prelude))
			.flatMap((prelude) => prelude.split(',').map((selector) => selector.trim()));
		expect(selectors.length).toBeGreaterThan(100);
		expect(selectors.filter((selector) => !selector.startsWith('.snowflake-method-freeform-canvas '))).toEqual([]);
		const animations = [...kept.matchAll(/@keyframes\s+([\w-]+)/g)].map((match) => match[1]);
		expect(animations).toEqual(['snowflake-method-freeform-dashdraw']);
		expect(kept).not.toMatch(/animation:\s*dashdraw/);
	});

	/**
	 * The frame a freeform node is sized by is the app's own canvas's: bands
	 * along every side and squares on every corner, none of them drawn, each
	 * sized on the screen by the measure the engine writes of the zoom. The
	 * chosen node wears the app's ring, two pixels of the accent. The whole of
	 * a node is a handle a line may land on, which the engine's own indicator
	 * class lets be pressed only while a line is drawn, so no rule here says
	 * when it may be.
	 */
	it('frames a freeform node as the app\u2019s canvas does, seen nowhere, and rings the chosen one by two pixels', () => {
		const band = declarations('.snowflake-method-freeform-canvas .react-flow__resize-control.snowflake-method-freeform-resize-line');
		expect(band).toContain('background-color: transparent');
		expect(band).toContain('border: 0');
		expect(band).toContain('var(--snowflake-method-freeform-unzoom, 1)');
		const sides = declarations('.snowflake-method-freeform-canvas .react-flow__resize-control.line.right.snowflake-method-freeform-resize-line');
		expect(sides).toContain('width: var(--snowflake-method-freeform-reach)');
		expect(sides).toContain('transform: none');
		expect(declarations('.snowflake-method-freeform-canvas .react-flow__resize-control.handle.right.snowflake-method-freeform-resize-handle'))
			.toContain('right: calc(-1 * var(--snowflake-method-freeform-reach-out))');
		expect(declarations('.snowflake-method-freeform-canvas .snowflake-method-freeform-flow.is-connecting .react-flow__resize-control'))
			.toContain('pointer-events: none');
		const whole = declarations('.snowflake-method-freeform-canvas .react-flow__handle.snowflake-method-freeform-handle-body');
		expect(whole).toContain('inset: 0');
		expect(whole).not.toContain('pointer-events');
		for (const selector of ['.snowflake-method-freeform-face.is-selected', '.snowflake-method-freeform-face.is-frame.is-selected']) {
			expect(declarations(selector), selector).toContain('0 0 0 2px var(--interactive-accent)');
		}
		// The card kinds' rule names them inside :is(), which the splitter above cannot read: found by its text.
		const cards = '.snowflake-method-freeform-face:is(.is-scene, .is-card, .is-task, .is-foreshadowing, .is-revision, .is-sticky).is-selected {';
		const from = styles.indexOf(cards);
		expect(from).toBeGreaterThan(-1);
		expect(styles.slice(from, styles.indexOf('}', from))).toContain('box-shadow: 0 0 0 2px var(--interactive-accent)');
		// On the card inside a face the ring would be cut off at the face's edge, so the card wears the colour alone.
		const card = declarations('.snowflake-method-freeform-face.is-sticky.is-selected > .snowflake-method-sticky-card');
		expect(card).toContain('border-color: var(--interactive-accent)');
		expect(card).not.toContain('box-shadow');
	});

	it('picks a line\u2019s look by sight on one line with its name, every such row\u2019s looks one width', () => {
		const row = declarations('.modal.snowflake-method-compact-form-modal .modal-content.snowflake-method-project-form > .setting-item.snowflake-method-look-setting');
		expect(row).toContain('flex-direction: row');
		expect(row).toContain('align-items: center');
		const control = declarations('.snowflake-method-project-form > .snowflake-method-look-setting > .setting-item-control');
		expect(control).toContain('flex: 0 0 auto');
		expect(control).toContain('width: var(--snowflake-method-look-picker-width, 12rem)');
		expect(declarations('.snowflake-method-look-picker > button.snowflake-method-look-choice')).toContain('flex: 1 1 0');
		expect(declarations('.snowflake-method-look-picker > button.snowflake-method-look-choice.is-chosen')).toContain('background: var(--interactive-accent)');
		expect(declarations('.snowflake-method-look-glyph')).toContain('height: 2px');
		expect(declarations('.snowflake-method-look-glyph.is-line-dotted')).toContain('repeating-linear-gradient(to right, currentColor 0 2px, transparent 2px 5px)');
		expect(declarations('.snowflake-method-look-glyph.is-line-dash-dot')).toContain('currentColor 5px 12px');
		expect(declarations('.snowflake-method-freeform-canvas .snowflake-method-freeform-edge.is-dash-dot .react-flow__edge-path')).toContain('stroke-dasharray: 8 6 1 6');
		expect(declarations('.snowflake-method-look-glyph.is-arrow-start::before')).toContain('border-block: 4px solid transparent');
		expect(styles).toContain('inset-inline-start: -1px;\n\tborder-inline-end: 7px solid currentColor;');
		expect(styles).toContain('inset-inline-end: -1px;\n\tborder-inline-start: 7px solid currentColor;');
	});

	/**
	 * A dot a line starts from is shown as the pointer comes to its side, as
	 * the app's own canvas shows one, and not on a node merely under the
	 * pointer or chosen. A chosen node is drawn the same under a finger: no
	 * dots and no corner squares the desktop does not draw, only the dots
	 * and the corners reaching further for the finger, unseen.
	 */
	it('shows a freeform dot only as the pointer comes to its side, and all four of a chosen node under a finger', () => {
		expect(styles).not.toContain('.react-flow__node:hover .snowflake-method-freeform-handle');
		const fine = styles.slice(0, styles.indexOf('A finger needs more to take hold of than a pointer does'));
		expect(fine).not.toContain('.react-flow__node.selected .snowflake-method-freeform-handle');
		const shown = declarations('.snowflake-method-freeform-canvas .react-flow__resize-control.line.right:hover ~ .react-flow__handle-right.snowflake-method-freeform-handle.connectable::before');
		expect(shown).toContain('opacity: 1');
		expect(declarations('.snowflake-method-freeform-canvas .snowflake-method-freeform-handle.connectingto::before')).toContain('opacity: 1');
		const coarse = styles.slice(styles.indexOf('A finger needs more to take hold of than a pointer does'));
		const block = coarse.slice(0, coarse.indexOf('\n}'));
		expect(block).toContain('.snowflake-method-freeform-handle::before {\n\t\tinset: calc(-9px');
		expect(block).toContain('.react-flow__node.selected .snowflake-method-freeform-handle.connectable::before {\n\t\topacity: 1;');
		const corner = block.slice(block.indexOf('.react-flow__resize-control.handle.snowflake-method-freeform-resize-handle {'));
		expect(corner.slice(0, corner.indexOf('}'))).toContain('--snowflake-method-freeform-reach-in: calc(10px');
		expect(corner.slice(0, corner.indexOf('}'))).not.toMatch(/border|background/u);
	});

	/**
	 * Every workspace's toolbar is balanced about its search by one rule: two
	 * sides of one least width, the search between them up to its full width,
	 * and, told it is too narrow for that, each side its own width with the
	 * search in the middle of what is left.
	 */
	it('balances every toolbar about its search, and gives the balance up before the search', () => {
		const balanced = declarations('.snowflake-method-balanced-toolbar');
		expect(balanced).toContain('display: grid');
		expect(balanced).toContain('minmax(6rem, var(--snowflake-method-toolbar-search-width, 22rem))');
		expect(balanced).toContain('max(var(--snowflake-method-toolbar-start, 0px), var(--snowflake-method-toolbar-end, 0px))');
		expect(declarations('.snowflake-method-balanced-toolbar.is-cramped')).toContain('max-content minmax(6rem, 1fr) max-content');
		expect(declarations('.snowflake-method-balanced-toolbar.is-cramped > .snowflake-method-toolbar-search')).toContain('justify-self: center');
		for (const toolbar of ['.snowflake-method-timeline-toolbar', '.snowflake-method-freeform-toolbar']) {
			expect(declarations(toolbar), toolbar).toContain('--snowflake-method-toolbar-start:');
			expect(declarations(toolbar), toolbar).not.toContain('display:');
		}
		expect(declarations('.snowflake-method-corkboard-band.snowflake-method-balanced-toolbar')).toContain('--snowflake-method-toolbar-start: var(--snowflake-method-view-field-width)');
	});

	it('shows an entity card\'s picture in a fixed pane above the words, hidden under the two barer styles', () => {
		const pane = declarations('.snowflake-method-corkboard-picture');
		expect(pane).toContain('aspect-ratio: 1 / 1');
		expect(pane).toContain('flex: 0 0 auto');
		expect(pane).not.toContain('min-height');
		expect(pane).toContain('overflow: hidden');
		expect(pane).toContain('position: relative');
		expect(declarations('.snowflake-method-corkboard-picture-frame > img')).toContain('object-fit: contain');
		// The pane's buttons show under the pointer, the arrows a little see-through, and the landing mark carries on over the pane's ground.
		expect(declarations('.snowflake-method-corkboard-picture > .clickable-icon')).toContain('opacity: 0');
		expect(declarations('.snowflake-method-corkboard-picture:hover > .clickable-icon')).toContain('opacity: 0.7');
		expect(declarations('.snowflake-method-corkboard-card.is-drop-before > .snowflake-method-corkboard-picture::before')).toContain('inset-inline-start: 0');
		expect(styles).toMatch(/corkboard-picture::before \{\n\tcontent: '';\n\tposition: absolute;\n\tz-index: 1;\n\tinset-block: 0;\n\twidth: 3px;\n\tbackground-color: var\(--interactive-accent\);/u);
		expect(declarations('.snowflake-method-corkboard-picture::after')).toContain('height: 1px');
		// On the canvas a still title follows the node's own cursor, the hand that drags it.
		expect(styles).toMatch(/button\.snowflake-method-corkboard-title\[aria-disabled='true'\] \{\n\topacity: 1;\n\tcolor: var\(--text-normal\);\n\tcursor: inherit;/u);
		// The body is a prose box, so the field rules' alignment and indent reach it, and the card gives it no dress of its own.
		const body = declarations('.snowflake-method-scene-cards .snowflake-method-prose-box.snowflake-method-corkboard-body-text');
		expect(body).toContain('background: transparent');
		expect(body).toContain('border: 0');
		expect(body).toContain('scrollbar-gutter: auto');
		expect(styles).not.toMatch(/textarea\.snowflake-method-corkboard-body-text/u);
		expect(styles).toMatch(/\.snowflake-method-freeform-face:is\(\.is-scene, \.is-card\) \.snowflake-method-prose-box\.snowflake-method-corkboard-body-text \{\n\toverflow: hidden;\n\tpointer-events: none;/u);
		const hidden = styles
			.replace(/\/\*[\s\S]*?\*\//g, ' ')
			.split('}')
			.filter((entry) => (entry.split('{')[1] ?? '').includes('display: none'))
			.map((entry) => entry.split('{')[0] ?? '')
			.join('\n');
		for (const mode of ['compact', 'standard']) {
			expect(hidden).toContain(`.snowflake-method-scene-cards[data-mode='${mode}'] .snowflake-method-corkboard-picture`);
		}
		// The gallery style gives the words' room to the pane; a scene's fullest style keeps its links and no pane.
		expect(hidden).toContain(`.snowflake-method-scene-cards[data-mode='gallery'] .snowflake-method-corkboard-body`);
		expect(hidden).toContain(`.snowflake-method-scene-cards[data-mode='extended'] .is-scene-card .snowflake-method-corkboard-picture`);
		expect(declarations(`.snowflake-method-scene-cards[data-mode='gallery']`)).toContain('--snowflake-method-corkboard-card-height: 21rem');
		expect(declarations('.snowflake-method-corkboard-word')).toContain('text-overflow: ellipsis');
	});

	it("keeps a board's own sizes to the board: the type on its canvas's cards, the room between cards on each card", () => {
		// The type a board sets is read by its own canvas's cards alone, over the theme's small type every other card keeps.
		const shared = declarations('.snowflake-method-scene-cards .snowflake-method-prose-box.snowflake-method-corkboard-body-text');
		expect(shared).toContain('font-size: var(--font-ui-small)');
		expect(
			declarations('.snowflake-method-corkboard-canvas > .snowflake-method-corkboard-card .snowflake-method-prose-box.snowflake-method-corkboard-body-text'),
		).toContain('font-size: var(--snowflake-method-corkboard-text-size, var(--font-ui-small))');
		// Cards of a set width stand further apart than the gap: each card halves the room on either side, and a row's ends keep the gap.
		const bridge = declarations('.snowflake-method-corkboard-canvas > .snowflake-method-corkboard-card::before');
		expect(bridge).toMatch(/inset-inline-start: calc\(\s*-1 \* var\(--snowflake-method-corkboard-spread-start, var\(--snowflake-method-corkboard-gap\)\) \/ 2 - 1px\s*\)/u);
		expect(bridge).toMatch(/inset-inline-end: calc\(\s*-1 \* var\(--snowflake-method-corkboard-spread-end, var\(--snowflake-method-corkboard-gap\)\) \/ 2 - 1px\s*\)/u);
		expect(declarations('.snowflake-method-corkboard .snowflake-method-corkboard-insert-before')).toMatch(/--snowflake-method-corkboard-insert-gap: var\(\s*--snowflake-method-corkboard-spread-start,/u);
		expect(declarations('.snowflake-method-corkboard .snowflake-method-corkboard-insert-after')).toMatch(/--snowflake-method-corkboard-insert-gap: var\(\s*--snowflake-method-corkboard-spread-end,/u);
		// The button stands midway, but its unseen reach stays the gap's: the room between two cards is not one wide button.
		expect(declarations('.snowflake-method-corkboard .clickable-icon.snowflake-method-corkboard-insert')).toContain('--snowflake-method-corkboard-insert-reach: var(--snowflake-method-corkboard-gap)');
		expect(declarations('.snowflake-method-corkboard-insert::before')).toContain('var(--snowflake-method-corkboard-insert-reach)');
		expect(declarations('.snowflake-method-corkboard-insert::before')).not.toContain('insert-gap');
		// The canvas and the graph read none of a board's sizes, and no other workspace the room a board's cards stand apart by.
		for (const name of ['Freeform engine', 'Freeform workspace', 'Relationship graph']) {
			expect(section(name), name).not.toContain('--snowflake-method-corkboard-text-size');
		}
		for (const name of ['Timeline', 'Beat sheet', 'Freeform engine', 'Freeform workspace', 'Relationship graph']) {
			expect(section(name), name).not.toContain('--snowflake-method-corkboard-spread');
		}
		// The panel's rail: its words end the name's line, the rail has the row's width, and a measure with nothing to act on is put away.
		// The row wears none of the ground the app lays under a setting, which stood in the panel as a grey band about the rail.
		const row = declarations('.snowflake-method-filter-slider > .setting-item');
		expect(row).toContain('background: none');
		expect(row).toContain('border-radius: 0');
		expect(row).toContain('box-shadow: none');
		expect(declarations('.snowflake-method-filter-slider > .snowflake-method-filter-label')).toContain('justify-content: space-between');
		expect(declarations('.snowflake-method-filter-slider > .setting-item > .setting-item-info')).toContain('display: none');
		expect(declarations('.snowflake-method-filter-slider > .setting-item > .setting-item-control > input.slider')).toContain('flex: 1 1 auto');
		expect(declarations('.snowflake-method-filter-row.is-hidden')).toContain('display: none');
		expect(declarations('body.is-mobile .snowflake-method-filter-slider .snowflake-method-presentation-reset')).toContain('min-width: var(--touch-size-s, 2.5rem)');
	});

	it("dresses the lanes in what the workspace's own Display panel sets, apart from the pool's: a card's style, width and height, and the type of the lanes' words", () => {
		const timeline = section('Timeline');
		// The lanes' type is the workspace's own to write on its root, and the theme's small type until it does. It is
		// not the size a board writes for its cards: the pool's board is one, and its type is its own cards' alone.
		expect(timeline).toContain('--snowflake-method-timeline-text-size: var(--font-ui-small);');
		expect(timeline).not.toContain('--snowflake-method-timeline-text-size: var(--snowflake-method-corkboard-text-size');
		// The axis's node stands on the first line of the words beside it, whatever their size.
		expect(timeline).toMatch(
			/--snowflake-method-timeline-node-offset: calc\(\s*var\(--size-4-2\) \+ var\(--size-2-1\) \+ var\(--line-height-normal\) \* var\(--snowflake-method-timeline-text-size\) \/ 2\s*\);/u,
		);
		// The descriptions, the sub-descriptions shown and entered, and the text on a lane's card are set in it.
		expect(timeline).toMatch(
			/button\.snowflake-method-timeline-time-description \{\s*color: var\(--text-muted\);\s*font-family: var\(--font-text\);\s*font-size: var\(--snowflake-method-timeline-text-size\);/u,
		);
		expect(declarations('.snowflake-method-timeline button.snowflake-method-timeline-subrow-label')).toContain(
			'font-size: var(--snowflake-method-timeline-text-size)',
		);
		const entered = declarations('.snowflake-method-timeline textarea.snowflake-method-timeline-subrow-input');
		expect(entered).toContain('font-size: var(--snowflake-method-timeline-text-size)');
		expect(entered).toContain(
			'min-height: calc(2 * var(--line-height-normal) * var(--snowflake-method-timeline-text-size) + 2 * var(--size-2-1) + 2px)',
		);
		expect(
			declarations('.snowflake-method-timeline-scenes > .snowflake-method-corkboard-card .snowflake-method-prose-box.snowflake-method-corkboard-body-text'),
		).toContain('font-size: var(--snowflake-method-timeline-text-size)');
		// A time's or a beat's name keeps the theme's type: the first rule that names it sets the small size, and no later one another.
		expect(declarations('.snowflake-method-timeline button.snowflake-method-timeline-time-label')).toContain('font-size: var(--font-ui-small)');
		expect(timeline).not.toMatch(/time-label \{[^}]*font-size: var\(--snowflake-method-timeline-text-size\)/u);
		// A lane's card is one width in every layout, the lanes' own: the pool is as wide as its own card, set apart.
		expect(declarations('.snowflake-method-timeline-scenes > .snowflake-method-corkboard-card')).toContain(
			'width: var(--snowflake-method-timeline-scene-width)',
		);
		expect(timeline).not.toContain("[data-layout='single'] .snowflake-method-timeline-scenes > .snowflake-method-corkboard-card");
		expect(timeline).toMatch(/--snowflake-method-timeline-pool-width: calc\(\s*var\(--snowflake-method-timeline-pool-scene-width\)/u);
		// The style is worn by the lanes' own box, never by the workspace: a rule keyed on the workspace's root would
		// dress the pool's cards under it too, and the pool's board wears a style of its own.
		expect(timeline).not.toContain('.snowflake-method-timeline[data-mode=');
		// A set height is the standard card's: the extended card stands its links' row taller, and the styles with no text box keep theirs.
		expect(declarations(".snowflake-method-timeline-field[data-mode='standard']")).toContain(
			'--snowflake-method-corkboard-card-height: var(--snowflake-method-timeline-card-height, 15rem)',
		);
		expect(declarations(".snowflake-method-timeline-field[data-mode='extended']")).toContain(
			'--snowflake-method-corkboard-card-height: calc(var(--snowflake-method-timeline-card-height, 15rem) + 4rem)',
		);
		expect(
			declarations(".snowflake-method-timeline-field[data-mode='compact'] .snowflake-method-timeline-scenes > .snowflake-method-corkboard-card"),
		).toContain('height: auto');
		expect(timeline).not.toContain("[data-mode='gallery'] {\n\t--snowflake-method-corkboard-card-height");
		expect(timeline).not.toContain('!important');
	});

	it("lays a dropdown's row in the graph's controls out as a slider's, the name above and the box across the row, so every box is one width", () => {
		// Beside its name a box is as wide as the answer it holds, which the app fits it to: Latest stood 80 px wide over
		// At the start at 110. The panel has not the room for the widest answer beside the longest name, so the two could
		// not be made one width there without a name breaking in two.
		const row = declarations('.snowflake-method-graph-controls .setting-item.mod-dropdown');
		expect(row).toContain('flex-direction: column');
		expect(row).toContain('align-items: stretch');
		expect(row).not.toContain('align-items: center');
		expect(declarations('.snowflake-method-graph-controls .setting-item.mod-dropdown > .setting-item-info')).toContain('margin-inline-end: 0');
		// The app's own width for a dropdown is the answer's: `.setting-item-control select.dropdown`, two classes and a
		// tag, which this rule outranks without being marked important, so the app's measuring pass still sees the answer.
		const box = declarations('.snowflake-method-graph-controls .setting-item.mod-dropdown > .setting-item-control select.dropdown');
		expect(box).toContain('width: 100%');
		expect(box).not.toContain('!important');
	});

	it("stands the relationship graph's timeline under the ground, its points where the app's thumb stops", () => {
		// The stage is a column: the ground the graph and its panel stand on, then the strip.
		const stage = declarations('.snowflake-method-relationship-graph-stage');
		expect(stage).toContain('display: flex');
		expect(stage).toContain('flex-direction: column');
		const ground = declarations('.snowflake-method-relationship-graph-ground');
		expect(ground).toContain('position: relative');
		expect(ground).toContain('flex: 1 1 auto');
		expect(ground).toContain('min-height: 0');
		// The strip is out of sight until the toolbar's switch opens it, and its switch goes with the view that draws no graph.
		expect(declarations('.snowflake-method-relationship-graph-timeline')).toContain('display: none');
		expect(declarations('.snowflake-method-relationship-graph.is-timeline-open .snowflake-method-relationship-graph-timeline')).toContain('display: flex');
		expect(declarations('.snowflake-method-relationship-graph.is-scene-manuscript .snowflake-method-relationship-graph-timeline-toggle')).toContain('display: none');
		// Its name is a screen reader's alone, out of the row and out of sight: a label would be shown as a tooltip.
		const stripName = declarations('.snowflake-method-relationship-graph-timeline-name');
		expect(stripName).toContain('position: absolute');
		expect(stripName).toContain('width: 1px');
		expect(stripName).toContain('overflow: hidden');
		expect(stripName).toContain('opacity: 0');
		expect(stripName).not.toContain('clip-path');
		// The points stand in a box set in by half the app's own thumb either side, each by its share of the travel.
		const rail = declarations('.snowflake-method-relationship-graph-timeline-rail');
		expect(rail).toContain('margin-inline: calc(var(--slider-thumb-width, 18px) / 2)');
		expect(rail).toContain('pointer-events: none');
		expect(declarations('.snowflake-method-relationship-graph-timeline-tick')).toContain(
			'inset-inline-start: calc(100% * var(--snowflake-method-graph-timeline-at, 0))',
		);
		// The control stands over the points, on one row with them, as wide as the row.
		const range = declarations('.snowflake-method-relationship-graph-timeline .snowflake-method-relationship-graph-timeline-range');
		expect(range).toContain('z-index: 1');
		expect(range).toContain('width: 100%');
		expect(range).toContain('margin: 0');
		// The app's control is as tall as its track alone: a clear border above and below makes the whole row a press on the axis,
		// and the track is still drawn in the box between them.
		expect(range).toContain('height: var(--snowflake-method-graph-timeline-row)');
		expect(range).toContain('border-block: var(--snowflake-method-graph-timeline-reach) solid transparent');
		expect(range).toContain('background-clip: padding-box');
		// One name stands under the rail, the current time's: the room before it and after it is shared as its point divides the rail,
		// so it follows the thumb and never leaves the row. Nothing stands at the strip's end, and no name is written for another time.
		const caption = declarations('.snowflake-method-relationship-graph-timeline-caption');
		expect(caption).toContain('display: flex');
		expect(caption).toContain('min-width: 0');
		expect(declarations('.snowflake-method-relationship-graph-timeline-caption::before')).toContain(
			'flex-grow: var(--snowflake-method-graph-timeline-at, 0)',
		);
		expect(declarations('.snowflake-method-relationship-graph-timeline-caption::after')).toContain(
			'flex-grow: calc(1 - var(--snowflake-method-graph-timeline-at, 0))',
		);
		const name = declarations('.snowflake-method-relationship-graph-timeline-caption-name');
		expect(name).toContain('text-overflow: ellipsis');
		expect(name).toContain('min-width: 0');
		expect(styles).not.toContain('snowflake-method-relationship-graph-timeline-readout');
		expect(styles).not.toContain('snowflake-method-relationship-graph-timeline-label');
		// Points too close to tell apart are left out, and the axis is the track's.
		expect(
			declarations('.snowflake-method-relationship-graph-timeline-rail.is-dense .snowflake-method-relationship-graph-timeline-tick'),
		).toContain('display: none');
		const strip = section('Relationship graph');
		expect(strip).not.toContain('!important');
		expect(strip).not.toContain(':has(');
		// On a tablet the row and its three buttons take a finger.
		expect(declarations('body.is-mobile .snowflake-method-relationship-graph-timeline')).toContain('--snowflake-method-graph-timeline-row: var(--touch-size-s, 2.5rem)');
		expect(declarations('body.is-mobile .snowflake-method-relationship-graph-timeline-transport .clickable-icon')).toContain('min-width: var(--touch-size-s, 2.5rem)');
	});

	it('scopes a sheet without touching what its rules say', () => {
		const scoped = scopeCss(
			[
				'/* a note */',
				'.a, .b:hover,',
				'  svg.c > path {',
				'  color: red; /* kept */',
				'}',
				'@keyframes spin {',
				'  from { rotate: 0deg; }',
				'  50% { rotate: 180deg; }',
				'}',
				'.d { animation: spin 1s; animation-name: spinner; }',
				'@media (pointer: coarse) {',
				'  .e { width: 1px; }',
				'}',
				'',
			].join('\n'),
			{ under: '.scope', keyframes: 'mine-' },
		);
		expect(scoped).toBe([
			'/* a note */',
			'.scope .a,',
			'.scope .b:hover,',
			'.scope svg.c > path {',
			'  color: red; /* kept */',
			'}',
			'@keyframes mine-spin {',
			'  from { rotate: 0deg; }',
			'  50% { rotate: 180deg; }',
			'}',
			'.scope .d { animation: mine-spin 1s; animation-name: spinner; }',
			'@media (pointer: coarse) {',
			'  .scope .e { width: 1px; }',
			'}',
			'',
		].join('\n'));
	});

	it('names no element a browser would not know', () => {
		const bare = /(^|[\s>+~(,])([a-z][a-z\d]*(?:-[a-z\d]+)+)(?![-\w])/g;
		const offenders = [
			...styles.replace(/\/\*[\s\S]*?\*\//g, ' ').matchAll(/([^{}]+)\{/g),
		]
			.map((rule) => (rule[1] ?? '').trim())
			.filter((prelude) => !prelude.startsWith('@'))
			.flatMap((prelude) => [...prelude.matchAll(bare)].map((hit) => hit[2]));
		expect(offenders).toEqual([]);
	});

	/**
	 * The property that sets a first line in is flagged by the review's
	 * browser-support check, for keywords the manuscript never asks for but
	 * which the check cannot see past. The page and the editor both indent
	 * with a blank inline-block standing before the first line instead, the
	 * way the other writing plugins do, so the property never appears.
	 */
	/**
	 * A `column-*` property reads as CSS multicolumn to the plugin review, which
	 * calls that feature only partly supported, even where the property is a
	 * grid's own gap and nothing multicolumn is meant. The `gap` shorthand says
	 * the same thing without the word. Flagged against the timeline's shared row
	 * template, where the gap between lanes had been written as `column-gap`.
	 */
	it('sets a grid gap without naming a multicolumn property', () => {
		const named = styles
			.replace(/\/\*[\s\S]*?\*\//g, ' ')
			.split(/[{}]/)
			.flatMap((block) => block.split(';'))
			.map((entry) => entry.trim())
			.filter((entry) => /^(columns|column-gap|column-count|column-width|column-rule|column-span|column-fill)\s*:/.test(entry));
		expect(named).toEqual([]);
	});

	it('indents a first line without naming the flagged property, outside the fields', () => {
		// A textarea has no box to set a line in with, so the fields section
		// alone names text-indent; nowhere else does.
		const declarations = styles
			.replace(section('Field alignment'), ' ')
			.replace(/\/\*[\s\S]*?\*\//g, ' ');
		expect(declarations.includes('text-indent')).toBe(false);
		const spacers = styles.match(
			/::before\s*\{[^}]*width:\s*var\(--snowflake-method-manuscript-indent[^}]*\}/g,
		);
		// The stream's two faces, and the two faces of a note of Obsidian's
		// own wearing the same dress.
		expect(spacers?.length).toBe(4);
	});

	/**
	 * Obsidian marks every body child after the app container as ground the
	 * window cannot be dragged by, so that its menus and popups do not carry
	 * the tab strip's drag. The floating layer spans the window, and marked so
	 * it took every drag region with it: the window could not be moved while
	 * the plugin was on. The layer claims no region, the cards on it refuse
	 * the drag, and nothing of the plugin's ever claims a drag of its own.
	 */
	it('lets the window be dragged past the floating layer, and never by a floating card', () => {
		expect(
			declarations('body.is-frameless > .app-container ~ .snowflake-method-sticky-layer'),
		).toContain('-webkit-app-region: initial');
		expect(declarations('.snowflake-method-sticky-card.is-floating')).toContain(
			'-webkit-app-region: no-drag',
		);
		expect(styles).not.toMatch(/app-region:\s*drag/u);
	});

	/**
	 * Full screen puts the family strip, the leaf's header and the panel's
	 * frame away, the inset and the field's reach past the frame with it, by
	 * the class the view gives its leaf; on a tablet the group's tab bar goes
	 * too, by the class the view gives the group, while on the desktop the
	 * bar stays for the window's own controls.
	 */
	it('puts the chrome around a workspace away in full screen, and a tablet’s tab bar with it', () => {
		expect(declarations('.workspace-leaf-content.snowflake-method-full-screen > .view-header')).toContain('display: none');
		expect(declarations('.snowflake-method-full-screen .view-content.snowflake-method-story-structure > .snowflake-method-tabs')).toContain('display: none');
		expect(declarations('.workspace-leaf-content.snowflake-method-full-screen .view-content.snowflake-method-story-structure')).toContain('padding: 0');
		const panel = declarations('.snowflake-method-full-screen .snowflake-method-story-structure .snowflake-method-tab-panel');
		expect(panel).toContain('margin-top: 0');
		expect(panel).toContain('border: 0');
		expect(panel).toContain('border-radius: 0');
		expect(panel).toContain('--snowflake-method-tab-reach: 0px');
		// The field's reach past the frame is one measure, the gutter and the
		// border it crosses, read everywhere the field or a board's scroller
		// leans out, so full screen takes it away in one place.
		expect(declarations('.snowflake-method-tab-panel')).toContain('--snowflake-method-tab-reach: calc(var(--snowflake-method-tab-gutter) + 1px)');
		expect(styles.match(/var\(--snowflake-method-tab-gutter\)/gu)).toHaveLength(1);
		expect(styles.match(/var\(--snowflake-method-tab-reach\)/gu)).toHaveLength(11);
		expect(declarations('body.is-tablet .workspace-tabs.snowflake-method-full-screen-group > .workspace-tab-header-container')).toContain('display: none');
		expect(styles.replace(section('Mobile'), ' ')).not.toContain('snowflake-method-full-screen-group');
	});

	/**
	 * What the plugin does differently on a phone or a tablet stands in one
	 * section, under the body classes the app sets, so a desktop reader of
	 * the sheet never meets it unawares: every rule there is rooted at
	 * `body.is-mobile`, `body.is-phone` or `body.is-tablet`, or repeats, in a
	 * coarse-pointer block, a selector written earlier in the sheet, since a
	 * media query adds no specificity of its own. The app's phone and tablet
	 * classes appear nowhere else but the explorer's drawer rules, which came
	 * first. The section measures nothing by the window, which the keyboard
	 * shrinks without telling `vh`, and asks for no safe area the app does
	 * not name; the one rule the section reveals on a phone, the rail's
	 * stand-in, is hidden where it is drawn.
	 */
	/**
	 * Eight interface languages say the same thing at different lengths: the
	 * French for discarding a draft ran wider than a phone, Supprimer past a
	 * delete button held to four rems, German slider answers under their
	 * rails, and a phone cut every dialog title at one line.
	 */
	it('gives a longer language room to say its words whole', () => {
		// An action's label wraps inside its button before it runs past the pane.
		const action = declarations('.snowflake-method-actions > button');
		expect(action).toContain('max-width: 100%');
		expect(action).toContain('white-space: normal');
		expect(action).toContain('height: auto');
		expect(action).toContain('min-height: var(--input-height)');
		// The delete button is as wide as its word, and four rems at least, in a column too.
		const remove = declarations('.snowflake-method-character-delete');
		expect(remove).toContain('width: auto');
		expect(remove).toContain('min-width: 4rem');
		expect(
			declarations(
				'.snowflake-method-table.has-actions-column td:last-child > .snowflake-method-table-actions button.snowflake-method-character-delete',
			),
		).toContain('min-width: 4rem');
		// A slider's answer box is as wide as its widest answer, and never gives that up.
		const box = declarations('.snowflake-method-answer-box');
		expect(box).toContain('display: inline-grid');
		expect(box).toContain('flex: 0 0 auto');
		expect(declarations('.snowflake-method-answer-box > *')).toContain('grid-area: 1 / 1');
		expect(declarations('.snowflake-method-answer-room')).toContain('visibility: hidden');
		// The typography panel's slider rows keep the name whole and wrap the controls under it.
		expect(
			declarations('.snowflake-method-presentation-panel .snowflake-method-stop-slider-row'),
		).toContain('flex-wrap: wrap');
		const name = declarations(
			'.snowflake-method-presentation-panel .snowflake-method-stop-slider-row .setting-item-info',
		);
		expect(name).toContain('flex: 1 1 0');
		expect(name).toContain('min-width: min-content');
		expect(
			declarations('.snowflake-method-presentation-panel .snowflake-method-stop-slider-row .setting-item-name'),
		).toContain('word-break: keep-all');
		expect(
			declarations('.snowflake-method-presentation-panel .snowflake-method-stop-slider-row .setting-item-control'),
		).toContain('margin-inline-start: auto');
		expect(
			declarations('body.is-phone .snowflake-method-presentation-panel .snowflake-method-font-picker'),
		).toContain('max-width: none');
		// A dialog's title runs on to a second line on a phone instead of being cut.
		const title = declarations('body.is-phone .modal.snowflake-method-dialog .modal-title');
		expect(title).toContain('white-space: normal');
		expect(title).toContain('text-overflow: clip');
		// The prose cards' titles wrap, with the figures of a row kept level.
		const label = declarations('.snowflake-method-prose-summary-label');
		expect(label).not.toContain('nowrap');
		expect(label).not.toContain('ellipsis');
		expect(label).toContain('flex: 1 0 auto');
		expect(declarations('.snowflake-method-prose-summary-item')).toContain('flex-direction: column');
	});

	it('keeps the mobile rules to their section, rooted at the app’s body classes', () => {
		const mobile = section('Mobile').replace(/\/\*[\s\S]*?\*\//gu, ' ');
		const from = styles.indexOf('/* == Mobile ');
		const earlier = styles.slice(0, from).replace(/\/\*[\s\S]*?\*\//gu, ' ').replace(/\s+/gu, ' ');
		const coarse: string[] = [];
		const plain = mobile.replace(/@media \(pointer: coarse\) \{([\s\S]*?)\n\}/gu, (_match, block: string) => {
			coarse.push(block);
			return ' ';
		});
		expect(coarse.length).toBeGreaterThan(0);
		const selectors = (sheet: string): string[] =>
			[...sheet.matchAll(/([^{}]+)\{/gu)]
				.flatMap((rule) => (rule[1] ?? '').split(','))
				.map((one) => one.trim().replace(/\s+/gu, ' '))
				.filter((one) => one !== '');
		const rooted = selectors(plain);
		expect(rooted.length).toBeGreaterThan(20);
		for (const selector of rooted) {
			expect(selector, selector).toMatch(/^body\.is-(?:mobile|phone|tablet)\b/u);
		}
		for (const selector of coarse.flatMap(selectors)) {
			expect(earlier.includes(`${selector} {`) || earlier.includes(`${selector},`), selector).toBe(true);
		}
		expect(mobile).not.toMatch(/\d(?:vh|vw|dvh)\b|env\(|!important|:has\(|#[0-9a-f]{3}|rgb\(|position: sticky|@container/u);
		const elsewhere = styles.replace(section('Mobile'), ' ').replace(section('File explorer'), ' ');
		expect(elsewhere).not.toMatch(/is-phone|is-tablet/u);
		expect(declarations('.snowflake-method-rail-menu-row')).toContain('display: none');
		expect(declarations('body.is-phone .snowflake-method-dashboard.is-rail-hidden .snowflake-method-rail-menu-row')).toContain('display: flex');
		expect(declarations('body.is-phone .snowflake-method-dashboard.is-rail-hidden .snowflake-method-rail-menu-row')).toContain('gap: var(--size-4-1)');
		expect(declarations('body.is-phone .snowflake-method-dashboard.is-rail-hidden .snowflake-method-step-nav')).toContain('display: none');
		// The check's report entry keeps its copy and its buttons in one column
		// on a phone, the buttons under the copy at its start, and the inset
		// that mirrored the callout's icon goes with them.
		expect(declarations('body.is-phone .snowflake-method-repair-report-item')).toContain('grid-template-columns: minmax(0, 1fr)');
		expect(declarations('body.is-phone .snowflake-method-repair-report-item')).toContain('padding-inline-end: var(--size-4-3)');
		expect(declarations('body.is-phone .snowflake-method-repair-report-item-actions')).toContain('justify-content: flex-start');
		expect(declarations('body.is-mobile .snowflake-method-settings')).toMatch(
			/--background-modifier-form-field: color-mix\(\s*in srgb,\s*var\(--text-normal\) 10%,\s*transparent\s*\)/u,
		);
		expect(declarations('body.is-mobile .snowflake-method-settings .dropdown')).toContain(
			'background-color: var(--background-modifier-form-field)',
		);
		// The entity dialogs' custom field rows, status and relationship cards
		// stand on the same tone, as the user asked to see checked.
		expect(declarations('body.is-mobile .modal.snowflake-method-dialog')).toMatch(
			/--background-modifier-form-field: color-mix\(\s*in srgb,\s*var\(--text-normal\) 10%,\s*transparent\s*\)/u,
		);
		expect(declarations('body.is-mobile .modal.snowflake-method-dialog .dropdown')).toContain(
			'background-color: var(--background-modifier-form-field)',
		);
		// The chevron grown to a finger's size gets a column of that size, or it
		// spills past its wrapper under the button beside it.
		expect(declarations('body.is-mobile .snowflake-method-character-split-button')).toContain(
			'grid-template-columns: minmax(0, 1fr) var(--touch-size-m, 2.75rem)',
		);
		expect(declarations('body.is-mobile .snowflake-method-character-split-button:not(.snowflake-method-base-split-button)')).toContain(
			'min-width: calc(2.75rem + var(--touch-size-m, 2.75rem))',
		);
		// A week's two dates with the finger-wide arrows at the desktop's size
		// are a few pixels wider than a phone's row: the title takes the pane's
		// own size there and the arrows stand a touch closer.
		expect(declarations('body.is-phone .snowflake-method-history-range-nav')).toContain('gap: var(--size-4-1)');
		expect(declarations('body.is-phone .snowflake-method-history-range-title')).toContain('font-size: 1em');
		// The control band rides the strip's gap on the desktop. On a phone it
		// stands in the flow a touch under the strip, and a task tab's search
		// shares its row with the funnel alone.
		const band = declarations('body.is-phone .snowflake-method-prose-controls');
		expect(band).toContain('position: static');
		expect(band).toContain('flex-wrap: wrap');
		expect(band).toContain('margin-block-start: calc(var(--size-4-2) - var(--snowflake-method-tab-height, 2.75rem))');
		expect(declarations('body.is-phone .snowflake-method-sticky-board .snowflake-method-prose-controls')).toContain(
			'margin-block-end: 0',
		);
		expect(declarations('body.is-phone .snowflake-method-task-board .snowflake-method-prose-controls')).toContain(
			'--snowflake-method-band-beside: calc(var(--touch-size-s, 2.5rem) + var(--size-2-2))',
		);
		expect(declarations('body.is-phone .snowflake-method-sticky-board .snowflake-method-prose-controls')).toContain(
			'--snowflake-method-band-beside: calc(2 * (var(--touch-size-s, 2.5rem) + var(--size-2-2)))',
		);
		expect(declarations('body.is-phone .snowflake-method-prose-controls .search-input-container')).toContain(
			'flex: 1 1 calc(100% - var(--snowflake-method-band-beside, 0px))',
		);
		expect(declarations('body.is-phone .snowflake-method-tracking-panel .snowflake-method-prose-controls .search-input-container')).toContain(
			'flex: 1 1 50%',
		);
		expect(declarations('body.is-phone .snowflake-method-task-archive-actions')).toContain('flex-wrap: wrap');
		// One swipe is one lane on every phone: a lane takes the scroller's width, not a fixed 20rem.
		expect(declarations('body.is-phone .snowflake-method-task-lane')).toContain('flex-basis: 100%');
		expect(declarations('body.is-phone .snowflake-method-task-lane')).toContain('width: 100%');
		expect(declarations('body.is-phone .snowflake-method-task-lane')).toContain('scroll-snap-align: start');
		expect(declarations('body.is-phone .snowflake-method-settings .setting-item-control textarea')).toContain('min-width: 0');
		expect(declarations('body.is-tablet .snowflake-method-settings .setting-item-control textarea')).toContain(
			'min-width: var(--snowflake-method-settings-box)',
		);
		expect(declarations('body.is-phone .modal .snowflake-method-settings .setting-item.snowflake-method-settings-beside')).toContain(
			'flex-direction: row',
		);
		expect(declarations('body.is-phone .snowflake-method-settings .snowflake-method-font-picker')).toContain('max-width: none');
		expect(declarations('body.is-phone .snowflake-method-dashboard.is-rail-hidden .snowflake-method-layout')).toContain(
			'grid-template-columns: minmax(0, 1fr)',
		);
		expect(declarations('body.is-phone .modal.snowflake-method-dialog')).toContain(
			'max-height: calc(100% - var(--safe-area-inset-top, 0px) - var(--keyboard-height, 0px))',
		);
		expect(declarations('body.is-phone .snowflake-method-filter-panel')).toContain('inset: auto 0 var(--keyboard-height, 0px) 0');
		// A field's list opens upward from the foot of a sheet, in the sheet's
		// own layer: the app's notice layer, where it draws its lists, is under
		// the menus' layer the sheet stands in.
		expect(declarations('body.is-phone .snowflake-method-filter-panel')).toContain('z-index: var(--layer-menu)');
		expect(declarations('body.is-phone .suggestion-container.snowflake-method-option-picker-suggestions')).toContain(
			'z-index: var(--layer-menu)',
		);
		expect(declarations('body.is-phone .snowflake-method-sticky-layer')).toContain('display: none');
		// The stream's formatting bar scrolls sideways in one row on a phone
		// and on a tablet alike, its row centred by its end margins where it
		// fits, and no phone-only rule shadows the mobile one.
		expect(declarations('body.is-mobile .snowflake-method-manuscript-toolbar')).toContain('flex-wrap: nowrap');
		expect(declarations('body.is-mobile .snowflake-method-manuscript-toolbar')).toContain('justify-content: flex-start');
		expect(declarations('body.is-mobile .snowflake-method-manuscript-toolbar')).toContain('overflow-x: auto');
		expect(declarations('body.is-mobile .snowflake-method-manuscript-toolbar > :first-child')).toContain(
			'margin-inline-start: auto',
		);
		expect(declarations('body.is-mobile .snowflake-method-manuscript-toolbar > :last-child')).toContain('margin-inline-end: auto');
		expect(section('Mobile')).not.toContain('body.is-phone .snowflake-method-manuscript-toolbar');
		// The quote of the step before sets its words at the box's edges on
		// mobile too, where the app pads a field by a size-4-4 with no frame.
		expect(declarations('body.is-mobile .snowflake-method-source-summary-body')).toContain(
			'padding-inline: calc(var(--size-4-4) - 3px + var(--input-border-width, 0px)) var(--size-4-4)',
		);
		// A corkboard card in flight hides its side buttons and the gap's hit
		// area, so the picture a drag paints is the card alone on every platform.
		expect(declarations('.snowflake-method-corkboard-card.is-dragging > .snowflake-method-corkboard-insert')).toContain('display: none');
		expect(declarations('.snowflake-method-corkboard-canvas > .snowflake-method-corkboard-card.is-dragging::before')).toContain(
			'display: none',
		);
		expect(
			declarations("body.is-phone .mod-root .workspace-leaf-content[data-type^='snowflake-method-'] > .view-content"),
		).toContain('margin-bottom: max(0px, var(--view-bottom-spacing, 0px))');
		expect(declarations('.snowflake-method-diagnostics-report')).toContain('white-space: pre-wrap');
		// The dashboard scrolls as one page on a phone; on a tablet its column
		// scrolls, as on the desktop, beside a rail that keeps its own scroll,
		// and on both the frames run to their content. The workspace is not
		// offered on a phone: its ribbon action is away, a tab that opens all
		// the same shows its note, and no phone rule lays out a board of it.
		expect(declarations('body.is-phone .snowflake-method-dashboard .snowflake-method-layout')).toContain('flex: 0 0 auto');
		expect(declarations('body.is-phone .snowflake-method-dashboard .snowflake-method-main')).toContain('overflow-y: visible');
		expect(plain.replace(/\/\*[\s\S]*?\*\//gu, ' ')).not.toMatch(/body\.is-(?:mobile|tablet)[^{]*\.snowflake-method-main[\s,{]/u);
		expect(declarations('body.is-mobile .snowflake-method-dashboard .snowflake-method-table-body')).toContain('overflow: visible');
		// Two finger-sized chevrons abreast widen the foreshadowing table's
		// actions column by their growth, and its floor by the same, so the
		// description keeps its 8.5rem at the floor as on the desktop.
		const rem = (selector: string): number => Number(/(?:width|floor): ([\d.]+)rem/u.exec(declarations(selector))?.[1]);
		const actions = (selector: string): number =>
			Number(/--snowflake-method-table-actions-width: ([\d.]+)rem/u.exec(declarations(selector))?.[1]);
		const grown = 2 * (2.75 - 2);
		expect(
			actions('body.is-mobile .snowflake-method-table.snowflake-method-foreshadowing-table.has-actions-column') -
				actions('.snowflake-method-table.snowflake-method-foreshadowing-table'),
		).toBeCloseTo(grown);
		expect(
			rem('body.is-mobile .snowflake-method-table.snowflake-method-foreshadowing-table.has-actions-column') -
				rem('.snowflake-method-table.snowflake-method-foreshadowing-table'),
		).toBeCloseTo(grown);
		// The folded rail's footer keeps its three buttons abreast at the
		// desktop's width, inside the rail's hundred pixels, at the finger's height.
		const folded = declarations(
			'body.is-mobile .snowflake-method-dashboard.is-rail-compact button.snowflake-method-project-control',
		);
		expect(folded).toContain('width: 1.875rem');
		expect(folded).toContain('min-width: 1.875rem');
		expect(declarations('body.is-mobile .snowflake-method-dashboard button.snowflake-method-project-control')).not.toContain(
			'min-width',
		);
		expect(declarations('body.is-mobile .snowflake-method-dashboard button.snowflake-method-project-control')).toContain(
			'height: var(--touch-size-m, 2.75rem)',
		);
		// The tabbed panes end where their content ends, as the member panels do, so the field never runs out of its pane.
		expect(declarations('body.is-mobile .snowflake-method-dashboard .snowflake-method-panel.snowflake-method-statistics-pane')).toContain('flex: 0 0 auto');
		expect(declarations('body.is-mobile .snowflake-method-dashboard .snowflake-method-panel.snowflake-method-member-panel')).toContain('flex: 0 0 auto');
		expect(declarations('body.is-mobile .snowflake-method-dashboard .snowflake-method-field .snowflake-method-prose-box')).toContain(
			'overflow-y: visible',
		);
		// The quote of the step before grows with its words there as the box
		// under it does, so a swipe over it moves the page, not the quote. The
		// reasons box grows too, from three lines and a half on a tablet, the
		// sentence box of step 1 from two lines and a half there, and both from
		// the other boxes' floor on a phone.
		const mobileQuote = declarations('body.is-mobile .snowflake-method-dashboard .snowflake-method-filling-panel .snowflake-method-source-summary');
		expect(mobileQuote).toContain('flex: 0 0 auto');
		expect(mobileQuote).toContain('max-height: none');
		expect(declarations('body.is-mobile .snowflake-method-source-summary-body')).toContain('overflow-y: visible');
		expect(declarations('body.is-tablet .snowflake-method-dashboard .snowflake-method-field .snowflake-method-audience-reasons-input')).toContain(
			'min-height: calc(3.5 * 1.65em + 2 * var(--size-4-3) + 2 * var(--input-border-width))',
		);
		expect(declarations('body.is-tablet .snowflake-method-dashboard .snowflake-method-field .snowflake-method-one-sentence-summary-input')).toContain(
			'min-height: calc(2.5 * 1.65em + 2 * var(--size-4-3) + 2 * var(--input-border-width))',
		);
		for (const box of ['audience-reasons', 'one-sentence-summary']) {
			expect(declarations(`body.is-phone .snowflake-method-dashboard .snowflake-method-field .snowflake-method-${box}-input`), box).toContain(
				'min-height: calc(6 * 1.65em + 2 * var(--size-4-2))',
			);
		}
		// The panels' insets come in on both and a tab is as wide as its word,
		// in the workspace's strip too. A tablet keeps its bands over the
		// strip's gap in one row, in a field whose top inset gives them air
		// above and below.
		expect(declarations('body.is-mobile .snowflake-method-panel')).toContain('padding: var(--size-4-3)');
		expect(declarations('body.is-mobile .snowflake-method-panel')).toContain('--snowflake-method-tab-width: 7rem');
		expect(declarations('body.is-tablet .snowflake-method-story-structure')).toContain('--snowflake-method-tab-width: 7rem');
		expect(declarations('body.is-tablet .snowflake-method-tab-scroll')).toContain(
			'padding-block-start: calc(var(--snowflake-method-tab-height) + var(--size-4-2) + var(--size-4-3))',
		);
		expect(declarations('body.is-tablet .snowflake-method-timeline-toolbar')).toContain(
			'inset-block-start: calc(-1 * (var(--snowflake-method-tab-height, 2.75rem) + var(--size-4-3)))',
		);
		expect(declarations('body.is-tablet .snowflake-method-timeline-fold')).toContain(
			'inset-block-start: calc(-1 * (var(--snowflake-method-tab-height, 2.75rem) + var(--size-4-3)))',
		);
		// The workspace toolbars' actions stand in a group a tablet does not
		// show, listed by the More actions button at the group's end.
		expect(declarations('body.is-mobile .snowflake-method-toolbar-gathered')).toContain('display: none');
		expect(declarations('body.is-mobile .snowflake-method-toolbar-more.is-active')).toContain('color: var(--text-accent)');
		// The rail's fold stands centred on the counts' column, and a stuck
		// heading paints a pixel above itself.
		expect(declarations('body.is-mobile .snowflake-method-step-nav-head')).toContain(
			'padding-inline-end: calc(1px + var(--size-4-2) + 0.875rem - var(--touch-size-m, 2.75rem) / 2)',
		);
		expect(declarations('.snowflake-method-dashboard button.snowflake-method-rail-group-header')).toContain(
			'box-shadow: 0 -1px 0 var(--background-secondary)',
		);
		// The pool's band keeps its climb past the head, and the workspace keeps
		// the desktop's inset at both sides for the folds at its corners.
		expect(declarations('body.is-tablet .snowflake-method-timeline-pool .snowflake-method-prose-controls')).toContain(
			'inset-block-start: calc(-1 * (var(--snowflake-method-tab-height, 2.75rem) + var(--snowflake-method-timeline-head-height) + var(--size-4-3)))',
		);
		expect(declarations('body.is-tablet .snowflake-method-story-structure .snowflake-method-tab-scroll')).toContain(
			'padding-inline-start: var(--snowflake-method-tab-height)',
		);
		expect(declarations('body.is-tablet .snowflake-method-story-structure .snowflake-method-tab-scroll.is-self-scrolling')).toContain(
			'padding-inline-end: calc(var(--snowflake-method-tab-height) + var(--snowflake-method-tab-reach))',
		);
		// The counts stand centred on the buttons under them: the trees' row
		// menus at the row-more size, the pool's count for the finger-wide add.
		expect(declarations('body.is-mobile .snowflake-method-dashboard .snowflake-method-definition-more')).toContain(
			'width: var(--snowflake-row-more)',
		);
		expect(declarations('body.is-mobile .snowflake-method-dashboard .snowflake-method-definition-more')).toContain(
			'margin-block: calc((1.75rem - var(--snowflake-row-more)) / 2)',
		);
		expect(declarations('body.is-mobile .snowflake-method-timeline-pool-count')).toContain(
			'margin-inline-end: calc((var(--touch-size-s, 2.5rem) - 1.25rem) / 2)',
		);
		// A tablet's board toolbars: one width for the view field and the search.
		expect(declarations('body.is-tablet .snowflake-method-story-structure .snowflake-method-balanced-toolbar')).toContain(
			'--snowflake-method-toolbar-start: 12rem',
		);
		expect(declarations('body.is-tablet .snowflake-method-story-structure .snowflake-method-balanced-toolbar')).toContain(
			'--snowflake-method-toolbar-search-width: 16rem',
		);
		// A tablet's settings page: every control on the number boxes' column.
		expect(declarations('body.is-tablet .snowflake-method-settings .setting-item-control select.dropdown')).toContain(
			'width: max(var(--snowflake-method-settings-box), var(--dropdown-fitted-width, 0px))',
		);
		expect(declarations('body.is-tablet .snowflake-method-settings')).toContain(
			'--snowflake-method-presentation-control: var(--snowflake-method-settings-box)',
		);
		expect(declarations("body.is-tablet .snowflake-method-settings .setting-item-control input[type='range']")).toContain(
			'width: var(--snowflake-method-settings-box)',
		);
		expect(declarations('body.is-tablet .snowflake-method-settings .snowflake-method-font-picker')).toContain(
			'max-width: var(--snowflake-method-settings-box)',
		);
		// A slider's row holds to that column too: the value and its button on one line, the rail under them.
		for (const row of ['.snowflake-method-stop-slider-row', '.snowflake-method-focus-row']) {
			const control = declarations(`body.is-tablet .snowflake-method-settings ${row} .setting-item-control`);
			expect(control).toContain('flex: 0 0 var(--snowflake-method-settings-box)');
			expect(control).toContain('flex-wrap: wrap');
			expect(control).toContain('width: var(--snowflake-method-settings-box)');
			const answer = declarations(`body.is-tablet .snowflake-method-settings ${row} .snowflake-method-answer-box`);
			expect(answer).toContain('flex: 1 1 0');
			expect(answer).toContain('min-width: 0');
			expect(answer).toContain('text-align: start');
			const rail = declarations(`body.is-tablet .snowflake-method-settings ${row} input[type='range']`);
			expect(rail).toContain('flex: 0 0 100%');
			expect(rail).toContain('margin-inline: 0');
		}
		// A color's row keeps to it on one line, its button after the well.
		expect(
			declarations('body.is-tablet .snowflake-method-settings .snowflake-method-color-well-row .setting-item-control'),
		).toContain('flex: 0 0 var(--snowflake-method-settings-box)');
		expect(
			declarations('body.is-tablet .snowflake-method-settings .snowflake-method-color-well-row .snowflake-method-color-well'),
		).toContain('flex: 1 1 0');
		expect(
			declarations(
				'body.is-tablet .snowflake-method-settings .snowflake-method-color-well-row .snowflake-method-presentation-reset',
			),
		).toContain('order: 1');
		// The desktop's two pixel nudge of the typography dropdowns is taken back, where a dropdown is painted to its edge.
		expect(
			declarations('body.is-tablet .snowflake-method-typography-settings .setting-item select.dropdown'),
		).toContain('margin-inline-end: 0');
		// A card's standing keeps the card's ground on a phone.
		expect(declarations('body.is-mobile .snowflake-method-scene-cards select.snowflake-method-corkboard-status-select')).toContain(
			'background-color: transparent',
		);
		expect(declarations('body.is-phone .snowflake-method-workspace-ribbon')).toContain('display: none');
		expect(declarations('.snowflake-method-notice-pane')).toContain('display: flex');
		expect(plain.replace(/\/\*[\s\S]*?\*\//gu, ' ')).not.toMatch(
			/body\.is-phone[^{]*snowflake-method-(?:timeline|beat-sheet|freeform|relationship-graph|graph-controls|corkboard)/u,
		);
	});
});
