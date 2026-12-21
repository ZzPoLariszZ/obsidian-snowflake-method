// @vitest-environment happy-dom

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { installObsidianDom } from '../helpers/obsidian-dom';

interface OpenedDialog {
	modalEl: HTMLElement;
	contentEl: HTMLElement;
	close(): void;
}

const { opened } = vi.hoisted(() => ({ opened: [] as unknown[] }));

vi.mock('obsidian', async (importOriginal) => {
	const runtime = await importOriginal<typeof import('../helpers/obsidian-runtime')>();
	class Modal extends runtime.Modal {
		// On the page from the start: a dialog is made to be opened.
		modalEl = document.body.createDiv();
		titleEl = this.modalEl.createDiv();
		contentEl = this.modalEl.createDiv();
		setTitle(title: string): this {
			this.titleEl.textContent = title;
			return this;
		}
		onOpen(): void {}
		onClose(): void {}
		open(): void {
			opened.push(this);
			this.onOpen();
		}
		close(): void {
			this.onClose();
			this.modalEl.remove();
		}
	}
	interface TextLike {
		inputEl: HTMLInputElement;
		setPlaceholder(value: string): TextLike;
		setValue(value: string): TextLike;
		onChange(handler: (value: string) => void): TextLike;
	}
	/** A row with a real field in it, typed into as the app's is. */
	class Setting {
		readonly settingEl: HTMLElement;
		constructor(container: HTMLElement) {
			this.settingEl = container.createDiv({ cls: 'setting-item' });
		}
		setName(name: string): this {
			this.settingEl.setAttribute('data-name', name);
			return this;
		}
		addText(build: (component: TextLike) => void): this {
			const inputEl = this.settingEl.createEl('input');
			const component: TextLike = {
				inputEl,
				setPlaceholder: () => component,
				setValue: (value) => {
					inputEl.value = value;
					return component;
				},
				onChange: (handler) => {
					inputEl.addEventListener('input', () => {
						handler(inputEl.value);
					});
					return component;
				},
			};
			build(component);
			return this;
		}
	}
	/** A yes or no with a real box to press, which flips and says so as the app's does. */
	class ToggleComponent {
		readonly toggleEl: HTMLElement;
		private value = false;
		private handler: ((value: boolean) => void) | null = null;
		constructor(container: HTMLElement) {
			this.toggleEl = container.createDiv({ cls: 'checkbox-container' });
			this.toggleEl.addEventListener('click', () => {
				this.setValue(!this.value);
				this.handler?.(this.value);
			});
		}
		setValue(value: boolean): this {
			this.value = value;
			this.toggleEl.classList.toggle('is-enabled', value);
			return this;
		}
		onChange(handler: (value: boolean) => void): this {
			this.handler = handler;
			return this;
		}
	}
	return {
		...runtime,
		Modal,
		Setting,
		ToggleComponent,
		FuzzySuggestModal: class extends Modal {},
		SuggestModal: class extends Modal {},
		Notice: class {},
	};
});

import type { App } from 'obsidian';

import {
	confirmSegmentDelete,
	confirmSegmentMerge,
	promptForSegmentTitle,
	type SegmentMergeChoice,
	type SegmentTitleChoice,
	type Translate,
} from '../../src/ui/modals';

const app = {} as App;
/** Each string as its key and what it was given, so a test reads which sentence was said. */
const t: Translate = (key, vars) =>
	vars === undefined ? key : `${key} ${JSON.stringify(vars)}`;

async function settle(): Promise<void> {
	for (let turn = 0; turn < 40; turn += 1) await Promise.resolve();
}

const dialog = (): OpenedDialog => {
	const last = opened[opened.length - 1];
	if (last === undefined) throw new Error('No dialog was opened.');
	return last as OpenedDialog;
};

/** The yes or no rows a dialog drew, each as its words and whether it stands on. */
const ticks = (): { text: string; on: boolean; press(): void }[] =>
	[...dialog().contentEl.querySelectorAll<HTMLElement>('.snowflake-method-renumber-row')].map(
		(row) => {
			const box = row.querySelector<HTMLElement>('.checkbox-container');
			if (box === null) throw new Error('The row has no toggle.');
			return {
				text: row.querySelector('.snowflake-method-renumber-label')?.textContent ?? '',
				on: box.classList.contains('is-enabled'),
				press: () => {
					box.click();
				},
			};
		},
	);

const button = (cls: string): HTMLButtonElement => {
	const found = dialog().modalEl.querySelector<HTMLButtonElement>(`button.${cls}`);
	if (found === null) throw new Error(`The dialog has no ${cls} button.`);
	return found;
};

const type = (value: string): void => {
	const inputs = dialog().contentEl.querySelectorAll('input');
	const input = inputs[inputs.length - 1];
	if (input === undefined) throw new Error('The form has no field.');
	input.value = value;
	input.dispatchEvent(new Event('input'));
};

beforeAll(() => {
	installObsidianDom(window);
});

afterEach(() => {
	for (const each of opened.splice(0)) (each as OpenedDialog).modalEl.remove();
});

describe('the heading tick on a split', () => {
	/** Opens the naming form and answers with what it was submitted with, or null when it closed unanswered. */
	const naming = (
		heading: { opening: string | null; on: boolean } | undefined,
		followers = 0,
	): { answer: Promise<SegmentTitleChoice | null> } => {
		let chosen: SegmentTitleChoice | null = null;
		const answer = promptForSegmentTitle(
			app,
			t,
			{
				preset: '',
				numbering: followers > 0 ? { head: 'Chapter 4', followers } : null,
				...(heading === undefined ? {} : { heading }),
			},
			async (choice) => {
				chosen = choice;
				return 'made.md';
			},
		).then(() => chosen);
		return { answer };
	};

	it('offers the name as a heading where the text going has none, on as it was handed in', async () => {
		const { answer } = naming({ opening: null, on: true });
		expect(ticks().map(({ text, on }) => ({ text, on }))).toEqual([
			{ text: 'manuscript.splitAddHeading', on: true },
		]);
		type('The Storm');
		button('mod-cta').click();
		expect(await answer).toEqual({ title: 'The Storm', renumber: false, heading: true });
	});

	it('offers to write over the heading the text going opens with, and names it', async () => {
		const { answer } = naming({ opening: 'A Cold Morning', on: false });
		const [tick] = ticks();
		expect(tick?.text).toBe('manuscript.splitReplaceHeading {"heading":"A Cold Morning"}');
		expect(tick?.on).toBe(false);
		type('The Storm');
		button('mod-cta').click();
		expect((await answer)?.heading).toBe(false);
	});

	it('answers with what the author set the tick to, by the box or by its words', async () => {
		const first = naming({ opening: null, on: true });
		ticks()[0]?.press();
		type('The Storm');
		button('mod-cta').click();
		expect((await first.answer)?.heading).toBe(false);

		const second = naming({ opening: 'A Cold Morning', on: false });
		dialog()
			.contentEl.querySelector<HTMLElement>('.snowflake-method-renumber-label')
			?.click();
		type('The Storm');
		button('mod-cta').click();
		expect((await second.answer)?.heading).toBe(true);
	});

	it('stands ahead of the row about the notes after it', async () => {
		const { answer } = naming({ opening: null, on: false }, 2);
		expect(ticks().map(({ text }) => text)).toEqual([
			'manuscript.splitAddHeading',
			'manuscript.renumberFollowers {"count":2}',
		]);
		type('The Storm');
		button('mod-cta').click();
		expect(await answer).toEqual({
			title: 'Chapter 4 The Storm',
			renumber: true,
			heading: false,
		});
	});

	it('is not asked of a note made empty, which answers no', async () => {
		const { answer } = naming(undefined);
		expect(ticks()).toEqual([]);
		type('The Storm');
		button('mod-cta').click();
		expect(await answer).toEqual({ title: 'The Storm', renumber: false, heading: false });
	});
});

describe('the heading tick on a merge', () => {
	const merging = (
		heading: { text: string; matches: boolean } | null | undefined,
		followers = 0,
	): Promise<SegmentMergeChoice | null> =>
		confirmSegmentMerge(app, t, {
			kept: 'Chapter 3',
			removed: 'Chapter 4',
			followers,
			...(heading === undefined ? {} : { heading }),
		});

	it('offers to leave out a heading that still says the note’s name, and starts on', async () => {
		const answer = merging({ text: 'Chapter 4', matches: true });
		expect(ticks().map(({ text, on }) => ({ text, on }))).toEqual([
			{ text: 'manuscript.mergeDropHeading {"removed":"Chapter 4"}', on: true },
		]);
		button('mod-destructive').click();
		expect(await answer).toEqual({ renumber: false, heading: true });
	});

	it('shows a heading the author wrote, and keeps it unless they say otherwise', async () => {
		const kept = merging({ text: 'The Storm', matches: false });
		expect(ticks().map(({ text, on }) => ({ text, on }))).toEqual([
			{ text: 'manuscript.mergeDropOtherHeading {"heading":"The Storm"}', on: false },
		]);
		button('mod-destructive').click();
		expect(await kept).toEqual({ renumber: false, heading: false });

		const dropped = merging({ text: 'The Storm', matches: false });
		ticks()[0]?.press();
		button('mod-destructive').click();
		expect(await dropped).toEqual({ renumber: false, heading: true });
	});

	it('stands ahead of the row about the notes after it, each answered on its own', async () => {
		const answer = merging({ text: 'Chapter 4', matches: true }, 3);
		expect(ticks().map(({ text }) => text)).toEqual([
			'manuscript.mergeDropHeading {"removed":"Chapter 4"}',
			'manuscript.renumberFollowersDown {"count":3}',
		]);
		ticks()[0]?.press();
		button('mod-destructive').click();
		expect(await answer).toEqual({ renumber: true, heading: false });
	});

	it('is not asked where the note going opens with no heading', async () => {
		const answer = merging(null);
		expect(ticks()).toEqual([]);
		button('mod-destructive').click();
		expect(await answer).toEqual({ renumber: false, heading: false });
	});

	it('answers nothing where the author steps back', async () => {
		const answer = merging({ text: 'Chapter 4', matches: true });
		button('mod-cancel').click();
		expect(await answer).toBeNull();
	});

	it('is never asked of a delete, which takes the whole note', async () => {
		const answer = confirmSegmentDelete(app, t, { name: 'Chapter 4', followers: 0 });
		expect(ticks()).toEqual([]);
		button('mod-destructive').click();
		await settle();
		expect(await answer).toEqual({ renumber: false, heading: false });
	});
});
