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
	return {
		...runtime,
		Modal,
		FuzzySuggestModal: class extends Modal {},
		SuggestModal: class extends Modal {},
		Notice: class {},
	};
});

import type { App } from 'obsidian';

import { confirmExportReplace, type Translate } from '../../src/ui/modals';

const app = {} as App;
/** Each string as its key and what it was given, so a test reads which sentence was said. */
const t: Translate = (key, vars) =>
	vars === undefined ? key : `${key} ${JSON.stringify(vars)}`;

async function settle(): Promise<void> {
	for (let turn = 0; turn < 40; turn += 1) await Promise.resolve();
}

const dialog = (): OpenedDialog => {
	const last = opened[opened.length - 1];
	if (last === undefined) throw new Error('no dialog is open');
	return last as OpenedDialog;
};
/** What the dialog says, a sentence or a path to a row, top to bottom. */
const said = (): string[] =>
	[...dialog().contentEl.querySelectorAll('p, li')].map((el) => el.textContent ?? '');
const button = (which: 'yes' | 'cancel'): HTMLButtonElement => {
	const buttons = dialog().contentEl.querySelectorAll<HTMLButtonElement>(
		'.snowflake-method-modal-actions button',
	);
	const found = which === 'yes' ? buttons[1] : buttons[0];
	if (found === undefined) throw new Error('the dialog drew no buttons');
	return found;
};

beforeAll(() => {
	installObsidianDom(window);
});

afterEach(() => {
	for (const each of opened.splice(0)) (each as OpenedDialog).modalEl.remove();
});

describe('the question before an export writes over files', () => {
	it('names the files that stand and says they are written over, as it does where nothing is left over', () => {
		void confirmExportReplace(app, t, ['Out/Novel.txt']);
		expect(said()).toEqual([
			'modal.exportReplace.question {"count":1}',
			'Out/Novel.txt',
			'modal.exportReplace.consequence',
		]);
	});

	it('names the images an earlier export left, alone, and says where they go', () => {
		void confirmExportReplace(app, t, [], ['Out/Novel/Draft - 3.png', 'Out/Novel/Draft - 4.png']);
		expect(said()).toEqual([
			'modal.exportReplace.leftover {"count":2}',
			'Out/Novel/Draft - 3.png',
			'Out/Novel/Draft - 4.png',
			'modal.exportReplace.leftoverConsequence',
		]);
	});

	it('names both, each under its own sentence, and closes with what happens to each', () => {
		void confirmExportReplace(
			app,
			t,
			['Out/Novel/Draft - 1.png', 'Out/Novel/Draft - 2.png'],
			['Out/Novel/Draft - 3.png'],
		);
		expect(said()).toEqual([
			'modal.exportReplace.question {"count":2}',
			'Out/Novel/Draft - 1.png',
			'Out/Novel/Draft - 2.png',
			'modal.exportReplace.leftover {"count":1}',
			'Out/Novel/Draft - 3.png',
			'modal.exportReplace.bothConsequence',
		]);
	});

	it('names the first eight of a long list and counts the rest', () => {
		const left = Array.from({ length: 11 }, (_, at) => `Out/Novel/Draft - ${String(at + 1)}.png`);
		void confirmExportReplace(app, t, [], left);
		expect(said()).toEqual([
			'modal.exportReplace.leftover {"count":11}',
			...left.slice(0, 8),
			'modal.exportReplace.more {"count":3}',
			'modal.exportReplace.leftoverConsequence',
		]);
	});

	it('answers yes to its button and no to being closed any other way', async () => {
		const agreed = confirmExportReplace(app, t, [], ['Out/Novel/Draft - 3.png']);
		button('yes').click();
		await settle();
		await expect(agreed).resolves.toBe(true);
		const declined = confirmExportReplace(app, t, [], ['Out/Novel/Draft - 3.png']);
		button('cancel').click();
		await settle();
		await expect(declined).resolves.toBe(false);
		const closed = confirmExportReplace(app, t, ['Out/Novel.txt']);
		dialog().close();
		await settle();
		await expect(closed).resolves.toBe(false);
	});
});
