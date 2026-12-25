// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

// The real plugin dresses a document's body; nothing of Obsidian's is
// reached beyond what the module needs to load.
vi.mock('obsidian', async (importOriginal) => {
	const runtime = await importOriginal<typeof import('../helpers/obsidian-runtime')>();
	return {
		...runtime,
		Plugin: class {},
		ItemView: class {},
		MarkdownView: class {},
		FuzzySuggestModal: class extends runtime.Modal {},
		SuggestModal: class extends runtime.Modal {},
	};
});

import styles from '../../styles.css?raw';
import SnowflakeMethodPlugin from '../../src/main';
import { MANUSCRIPT_TEXT_ALIGNS, type ManuscriptTextAlign } from '../../src/domain';
import { DEFAULT_SETTINGS } from '../../src/settings';

const ALIGN_FIELDS_CLASS = 'snowflake-method-align-fields';
const FIELD_ALIGN_PROPERTY = '--snowflake-method-field-align';
const INDENT_FIELDS_CLASS = 'snowflake-method-indent-fields';
const FIELD_INDENT_PROPERTY = '--snowflake-method-field-indent';

/** Dresses the document's body for a text alignment, as every window's is. */
function dress(textAlign: ManuscriptTextAlign, firstLineIndent = 0): HTMLElement {
	const plugin = Object.create(SnowflakeMethodPlugin.prototype) as {
		applyBodyPreferencesToDocument(targetDocument: Document): void;
	};
	Object.assign(plugin, {
		settings: {
			...DEFAULT_SETTINGS,
			manuscriptTextAlign: textAlign,
			manuscriptFirstLineIndent: firstLineIndent,
		},
		dressedDocuments: new Set<Document>(),
	});
	plugin.applyBodyPreferencesToDocument(document);
	return document.body;
}

/**
 * The text's alignment reaches the fields of the dashboard and the dialogs
 * from the window's body: a class that says there is one, and the alignment
 * itself beside it, in the stylesheet's own word.
 */
describe('the text alignment on a window’s body', () => {
	afterEach(() => {
		document.body.className = '';
		document.body.removeAttribute('style');
	});

	it('says nothing at the start of the line, which is a field’s own', () => {
		const body = dress('start');
		expect(body.classList.contains(ALIGN_FIELDS_CLASS)).toBe(false);
		expect(body.style.getPropertyValue(FIELD_ALIGN_PROPERTY)).toBe('');
	});

	it('says the middle, the far side and justified, each in the stylesheet’s word', () => {
		for (const align of ['center', 'end', 'justify'] as const) {
			const body = dress(align);
			expect(body.classList.contains(ALIGN_FIELDS_CLASS), align).toBe(true);
			expect(body.style.getPropertyValue(FIELD_ALIGN_PROPERTY)).toBe(align);
		}
	});

	it('covers every alignment the settings offer', () => {
		for (const align of MANUSCRIPT_TEXT_ALIGNS) {
			const body = dress(align);
			expect(body.classList.contains(ALIGN_FIELDS_CLASS)).toBe(align !== 'start');
		}
	});

	it('takes both off again when the text goes back to the start of the line', () => {
		dress('center');
		const body = dress('start');
		expect(body.classList.contains(ALIGN_FIELDS_CLASS)).toBe(false);
		expect(body.style.getPropertyValue(FIELD_ALIGN_PROPERTY)).toBe('');
	});

	it('is read by the stylesheet under the same two names', () => {
		expect(styles).toContain(`body.${ALIGN_FIELDS_CLASS} .snowflake-method-prose-box`);
		expect(styles).toContain(`text-align: var(${FIELD_ALIGN_PROPERTY}, start)`);
	});

	it('sets a box in only where the page is set in', () => {
		// At the start of the line and justified, a box wears the page's indent.
		for (const align of ['start', 'justify'] as const) {
			const body = dress(align, 2);
			expect(body.classList.contains(INDENT_FIELDS_CLASS), align).toBe(true);
			expect(body.style.getPropertyValue(FIELD_INDENT_PROPERTY)).toBe('2em');
		}
		// Centred or set to the far side, the page takes none and neither does
		// a box: the class and the measure are both gone, as at an indent of
		// nothing.
		for (const align of ['center', 'end'] as const) {
			const body = dress(align, 2);
			expect(body.classList.contains(INDENT_FIELDS_CLASS), align).toBe(false);
			expect(body.style.getPropertyValue(FIELD_INDENT_PROPERTY)).toBe('');
		}
		// And it comes back with the alignment, the setting having kept its number.
		expect(dress('justify', 2).style.getPropertyValue(FIELD_INDENT_PROPERTY)).toBe('2em');
	});
});
