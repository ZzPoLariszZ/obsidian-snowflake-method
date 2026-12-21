// @vitest-environment happy-dom

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import {
	DEFAULT_MANUSCRIPT_PRESENTATION,
	PRESENTATION_PROPERTIES,
	type ManuscriptPresentation,
} from '../../src/domain';
import { measureExportLook } from '../../src/ui/export-look';
import { installObsidianDom } from '../helpers/obsidian-dom';

const dress = (over: Partial<ManuscriptPresentation> = {}): ManuscriptPresentation => ({
	...DEFAULT_MANUSCRIPT_PRESENTATION,
	...over,
});

/** What a window would say of each kind of element under a theme, by its tag or its class. */
const THEME: Record<string, Partial<CSSStyleDeclaration>> = {
	P: { fontFamily: '"Theme Sans", sans-serif', fontSize: '17px', lineHeight: '27.2px', marginTop: '27.2px', marginBottom: '0px', fontWeight: '400', fontStyle: 'normal' },
	H1: { fontSize: '34px', lineHeight: '40.8px', marginTop: '42.5px', marginBottom: '0px', fontWeight: '700', fontStyle: 'normal' },
	H2: { fontSize: '28px', lineHeight: '33.6px', marginTop: '33.6px', marginBottom: '0px', fontWeight: '680', fontStyle: 'italic' },
	H3: { fontSize: '24px', lineHeight: '31.2px', marginTop: '31.2px', marginBottom: '0px', fontWeight: '500', fontStyle: 'normal' },
	H4: { fontSize: '20px', lineHeight: 'normal', marginTop: 'auto', marginBottom: '0px', fontWeight: 'bold', fontStyle: 'normal' },
	H5: { fontSize: '18px', lineHeight: '27px', marginTop: '27px', marginBottom: '0px', fontWeight: '620', fontStyle: 'normal' },
	H6: { fontSize: '17px', lineHeight: '25.5px', marginTop: '25.5px', marginBottom: '0px', fontWeight: '600', fontStyle: 'normal' },
	STRONG: { fontSize: '17px', lineHeight: '27.2px', marginTop: '0px', marginBottom: '0px', fontWeight: '650', fontStyle: 'normal' },
	column: { width: '680px' },
};

describe('measuring the look of a dressed export', () => {
	/** The measuring page as it stood when the window was asked, for what it wore. */
	let seen: { classes: string[]; properties: Record<string, string>; tags: string[] } | null;

	beforeAll(() => {
		installObsidianDom(window);
	});

	afterEach(() => {
		vi.restoreAllMocks();
		seen = null;
	});

	function underTheme(): void {
		seen = null;
		vi.spyOn(window, 'getComputedStyle').mockImplementation((element: Element) => {
			const sheet = element.closest<HTMLElement>('.snowflake-method-export-probe');
			if (sheet !== null && seen === null) {
				const page = sheet.querySelector('.snowflake-method-segment-rendered');
				seen = {
					classes: [...sheet.classList, '>', ...(page?.classList ?? [])],
					properties: Object.fromEntries(
						Object.values(PRESENTATION_PROPERTIES).map((name) => [
							name,
							sheet.style.getPropertyValue(name),
						]),
					),
					tags: [...(page?.children ?? [])].map((child) => child.tagName),
				};
			}
			const said = element.classList.contains('snowflake-method-export-probe-column')
				? THEME.column
				: THEME[element.tagName];
			return (said ?? {}) as CSSStyleDeclaration;
		});
	}

	it('asks a page that wears what the stream wears, and takes it down again', () => {
		underTheme();
		const look = measureExportLook(document, dress({ fontFamily: 'Songti SC', firstLineIndent: 2 }));
		// Out of sight, under the stream's own classes, with the settings' own properties.
		expect(seen?.classes).toEqual([
			'snowflake-method-export-probe',
			'snowflake-method-segment-body',
			'>',
			'snowflake-method-segment-rendered',
			'markdown-rendered',
		]);
		expect(seen?.properties).toEqual({
			[PRESENTATION_PROPERTIES.font]: '"Songti SC", var(--font-text)',
			[PRESENTATION_PROPERTIES.fontSize]: '',
			[PRESENTATION_PROPERTIES.lineHeight]: '',
			[PRESENTATION_PROPERTIES.width]: '',
			[PRESENTATION_PROPERTIES.paragraphSpacing]: '1',
			[PRESENTATION_PROPERTIES.indent]: '2em',
			[PRESENTATION_PROPERTIES.align]: 'justify',
			[PRESENTATION_PROPERTIES.hyphens]: '',
			[PRESENTATION_PROPERTIES.tintLight]: '',
			[PRESENTATION_PROPERTIES.tintDark]: '',
		});
		// A paragraph stands first, so no heading is the first child a theme takes the room above from.
		expect(seen?.tags).toEqual(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'P']);
		expect(document.querySelector('.snowflake-method-export-probe')).toBeNull();
		expect(document.body.childElementCount).toBe(0);

		expect(look.fontFamily).toBe('"Theme Sans", sans-serif');
		expect(look.faces).toEqual(['Songti SC']);
		expect(look.fontSize).toBe(17);
		expect(look.lineHeight).toBe(27.2);
		expect(look.paragraphGap).toBe(27.2);
		expect(look.width).toBe(680);
		expect(look.indent).toBe(2);
		expect(look.headings.map((heading) => heading.fontSize)).toEqual([34, 28, 24, 20, 18, 17]);
		expect(look.headings.map((heading) => heading.bold)).toEqual([true, true, false, true, true, true]);
		// A weight said in a word is no number, and is read as the theme's own for that level.
		expect(look.headings.map((heading) => heading.weight)).toEqual([700, 680, 500, 640, 620, 600]);
		// Bold words are as heavy as a bold word on that page is.
		expect(look.boldWeight).toBe(650);
		expect(look.headings.map((heading) => heading.italic)).toEqual([false, true, false, false, false, false]);
		expect(look.headings[0]).toMatchObject({ lineHeight: 40.8, before: 42.5, after: 0 });
		// A line the theme leaves to the font, and room it leaves to the page, are counted as Obsidian's own.
		expect(look.headings[3]?.lineHeight).toBeCloseTo(28, 6);
		expect(look.headings[3]?.before).toBeCloseTo(28, 6);
	});

	it('answers Obsidian\'s own theme where the window says nothing', () => {
		vi.spyOn(window, 'getComputedStyle').mockImplementation(
			() => ({ fontFamily: '', fontSize: '', lineHeight: '', marginTop: '', marginBottom: '', fontWeight: '', fontStyle: '', width: '' }) as CSSStyleDeclaration,
		);
		const look = measureExportLook(document, dress());
		expect([look.fontFamily, look.fontSize, look.lineHeight, look.width]).toEqual(['sans-serif', 16, 24, 700]);
		expect(look.boldWeight).toBe(600);
		expect(look.headings[0]?.fontSize).toBeCloseTo(25.888, 6);
		expect(document.body.childElementCount).toBe(0);
	});

	it('takes the page down even when the window fails it', () => {
		vi.spyOn(window, 'getComputedStyle').mockImplementation(() => {
			throw new Error('no styles here');
		});
		expect(() => measureExportLook(document, dress())).toThrow('no styles here');
		expect(document.body.childElementCount).toBe(0);
	});
});
