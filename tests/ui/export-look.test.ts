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
			[PRESENTATION_PROPERTIES.titleAlign]: '',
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

	it('asks by drawing which named face draws each writing, and passes over one that leaves it to the family behind', () => {
		underTheme();
		// A pen that draws as a window does: a face that holds a character
		// draws it the same whatever stands behind it, and a face that does
		// not leaves it to the family behind, which draws it its own way.
		const holds: Record<string, string> = {
			Georgia: '',
			'Songti SC': '\u6c38\u3042',
			'Apple SD Gothic Neo': '\ud55c',
		};
		let font = '';
		let ink = 0;
		const asked: string[] = [];
		const pen = {
			clearRect: (): void => {
				ink = 0;
			},
			set font(value: string) {
				font = value;
			},
			fillText: (sample: string): void => {
				asked.push(font);
				const [face = '', behind = ''] = font
					.replace(/^\d+px /u, '')
					.split(', ')
					.map((part) => part.replace(/"/gu, ''));
				ink = (holds[face] ?? '').includes(sample) ? 1 : behind === 'serif' ? 2 : 3;
			},
			getImageData: (): { data: Uint8ClampedArray } => ({
				data: new Uint8ClampedArray([ink, ink, ink, 255]),
			}),
		};
		const said: string[] = [];
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
			this: HTMLCanvasElement,
		) {
			said.push(this.lang);
			return pen as never;
		});

		const look = measureExportLook(
			document,
			dress({ fontFamily: 'Georgia, Songti SC, Apple SD Gothic Neo, serif' }),
		);
		expect(look.faces).toEqual(['Georgia', 'Songti SC', 'Apple SD Gothic Neo']);
		expect(look.eastAsianFaces).toEqual({
			cjk: 'Songti SC',
			kana: 'Songti SC',
			hangul: 'Apple SD Gothic Neo',
		});
		// Each face was asked under one generic family and again under another,
		// on a canvas that says a language of the writing asked about.
		expect(asked.slice(0, 2)).toEqual(['32px "Georgia", serif', '32px "Georgia", sans-serif']);
		expect(said).toEqual(['zh-CN', 'ja', 'ko']);
		// A face that draws none of them leaves every writing to the device.
		expect(measureExportLook(document, dress({ fontFamily: 'Georgia' })).eastAsianFaces).toEqual({
			cjk: null,
			kana: null,
			hangul: null,
		});
		// No face named: nothing is drawn at all.
		asked.length = 0;
		expect(measureExportLook(document, dress()).eastAsianFaces).toEqual({
			cjk: null,
			kana: null,
			hangul: null,
		});
		expect(asked).toEqual([]);
		expect(document.body.childElementCount).toBe(0);
	});

	it('keeps the first face for every writing where the window cannot draw', () => {
		underTheme();
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
		const look = measureExportLook(document, dress({ fontFamily: 'Georgia, Songti SC' }));
		expect(look.eastAsianFaces).toEqual({ cjk: 'Georgia', kana: 'Georgia', hangul: 'Georgia' });
		expect(document.body.childElementCount).toBe(0);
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
