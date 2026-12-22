/**
 * Obsidian as the tests of a dialog need it: a dialog that is on the page
 * from the start and is kept in a list as it opens, and a settings row with
 * real controls a test can press, type in, pick from and move. A test hands
 * it the stand-in the rest of the suite runs on, and gets that back with
 * the two classes put in.
 */

import type * as Runtime from './obsidian-runtime';

export function dialogRuntime(runtime: typeof Runtime, opened: unknown[]): Record<string, unknown> {
	class Modal extends runtime.Modal {
		// On the page from the start: a dialog is made to be opened.
		modalEl = document.body.createDiv({ cls: 'modal' });
		titleEl = this.modalEl.createDiv({ cls: 'modal-title' });
		contentEl = this.modalEl.createDiv({ cls: 'modal-content' });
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
	/** A row as the app lays one out, with real controls a test can press, type in and move. */
	class Setting {
		readonly settingEl: HTMLElement;
		readonly infoEl: HTMLElement;
		readonly nameEl: HTMLElement;
		readonly descEl: HTMLElement;
		readonly controlEl: HTMLElement;
		constructor(container: HTMLElement) {
			this.settingEl = container.createDiv({ cls: 'setting-item' });
			this.infoEl = this.settingEl.createDiv({ cls: 'setting-item-info' });
			this.nameEl = this.infoEl.createDiv({ cls: 'setting-item-name' });
			this.descEl = this.infoEl.createDiv({ cls: 'setting-item-description' });
			this.controlEl = this.settingEl.createDiv({ cls: 'setting-item-control' });
		}
		setName(name: string): this {
			this.nameEl.textContent = name;
			return this;
		}
		addToggle(build: (component: unknown) => void): this {
			const toggleEl = this.controlEl.createDiv({ cls: 'checkbox-container' });
			const box = toggleEl.createEl('input', { attr: { type: 'checkbox' } });
			let handler = (_on: boolean): void => undefined;
			const component = {
				toggleEl,
				setValue: (on: boolean) => {
					box.checked = on;
					toggleEl.classList.toggle('is-enabled', on);
					return component;
				},
				getValue: (): boolean => box.checked,
				onChange: (next: (on: boolean) => void) => {
					handler = next;
					return component;
				},
			};
			// The switch is pressed on its holder, as the app's is.
			toggleEl.addEventListener('click', () => {
				component.setValue(!box.checked);
				handler(box.checked);
			});
			build(component);
			return this;
		}
		addText(build: (component: unknown) => void): this {
			const inputEl = this.controlEl.createEl('input', { attr: { type: 'text' } });
			const component = {
				inputEl,
				setValue: (value: string) => {
					inputEl.value = value;
					return component;
				},
				getValue: (): string => inputEl.value,
			};
			build(component);
			return this;
		}
		addExtraButton(build: (component: unknown) => void): this {
			const extraSettingsEl = this.controlEl.createDiv({ cls: 'clickable-icon extra-setting-button' });
			let handler = (): void => undefined;
			const component = {
				extraSettingsEl,
				disabled: false,
				setIcon: () => component,
				setTooltip: (label: string) => {
					extraSettingsEl.setAttribute('aria-label', label);
					return component;
				},
				onClick: (next: () => void) => {
					handler = next;
					return component;
				},
				setDisabled: (disabled: boolean) => {
					component.disabled = disabled;
					extraSettingsEl.classList.toggle('is-disabled', disabled);
					return component;
				},
			};
			extraSettingsEl.addEventListener('click', () => {
				if (!component.disabled) handler();
			});
			build(component);
			return this;
		}
		addDropdown(build: (component: unknown) => void): this {
			const selectEl = this.controlEl.createEl('select', { cls: 'dropdown' });
			let handler = (_value: string): void => undefined;
			const component = {
				selectEl,
				addOption: (value: string, label: string) => {
					selectEl.createEl('option', { text: label, attr: { value } });
					return component;
				},
				setValue: (value: string) => {
					selectEl.value = value;
					return component;
				},
				getValue: (): string => selectEl.value,
				onChange: (next: (value: string) => void) => {
					handler = next;
					return component;
				},
			};
			// An answer picked from the list is said by the list itself.
			selectEl.addEventListener('change', () => {
				handler(selectEl.value);
			});
			build(component);
			return this;
		}
		addSlider(build: (component: unknown) => void): this {
			const sliderEl = this.controlEl.createEl('input', { cls: 'slider', attr: { type: 'range' } });
			let handler = (_value: number): void => undefined;
			const component = {
				sliderEl,
				setLimits: (min: number, max: number, step: number) => {
					sliderEl.min = String(min);
					sliderEl.max = String(max);
					sliderEl.step = String(step);
					return component;
				},
				setValue: (value: number) => {
					sliderEl.value = String(value);
					return component;
				},
				getValue: (): number => Number(sliderEl.value),
				setInstant: () => component,
				setDisplayFormat: () => component,
				setDynamicTooltip: () => component,
				onChange: (next: (value: number) => void) => {
					handler = next;
					return component;
				},
			};
			// The rail answers as its handle moves, which is how the dialog's rails are set.
			sliderEl.addEventListener('input', () => {
				handler(Number(sliderEl.value));
			});
			build(component);
			return this;
		}
	}
	return { ...runtime, Modal, Setting };
}
