import {
	setIcon,
	setTooltip,
	type App,
	type ColorComponent,
	type DropdownComponent,
	type ExtraButtonComponent,
	type Setting,
	type SliderComponent,
	type ToggleComponent,
} from 'obsidian';

import { fontFamilyValue, nearestStop } from '../domain';
import {
	fontFamilyRenders,
	loadLocalFontFamilies,
	localFontFamilies,
} from './font-families';
import { buildOptionField, type PickerOption } from './option-picker';

/**
 * The controls that dress the manuscript page, built the same way wherever
 * they are offered: in the settings tab, and in the popover the stream opens
 * over the manuscript itself. Each is told the value in force and whom to
 * tell when the author picks another, and hands back a way to show a value
 * that changed elsewhere — so the two places never disagree.
 */
export interface ControlHandle<T> {
	/** Shows a value that changed elsewhere. A repeat changes nothing. */
	sync(value: T): void;
	/** Takes down whatever the control leaves outside its own row. */
	destroy?(): void;
}

export interface StopSliderSpec {
	/** The values the handle stops at, in order. */
	stops: readonly number[];
	value: number;
	/** What the button beside the slider puts back: the theme's own, or none. */
	resetValue: number;
	resetLabel: string;
	/**
	 * The theme variable the stylesheet falls back to while the setting is the
	 * theme's own, if it has one. Read to place the handle, never to store.
	 */
	themeVar?: string;
	/**
	 * What the surface is already doing while the setting is at rest, where
	 * no theme variable says it: a width shared out by a layout, a height a
	 * style holds. Read to place the handle, never to store.
	 */
	rest?: () => number;
	/** Names the rail where the row's own name is not written beside it. */
	label?: string;
	/** Where the value in words is written, when it is not beside the slider. */
	valueHost?: HTMLElement;
	/** The stop in words, for the value beside the slider. */
	format(value: number): string;
	onPick(value: number): void;
}

/**
 * A slider over a list of stops rather than a range: the handle moves by
 * index, and the value beside it is written in words rather than as the
 * index. Answered while the handle moves, so the page follows the drag.
 *
 * The rail is real values from end to end. What the theme would do is not a
 * stop but the button on the slider's left, which puts the setting back to
 * it -- and while the setting is there, the handle waits at the stop nearest
 * what the theme is already doing, so a drag starts from what is on the page.
 */
/** Numbers written without a unit, which are already what they measure. */
const BARE_NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)$/u;

/**
 * What a theme's own variable comes to, in the units the stops are written in.
 *
 * A custom property holds a sequence of tokens rather than a length, so
 * `getPropertyValue` hands back `40rem` exactly as the theme wrote it and
 * reading a number off the front of that gives 40 -- a plausible-looking
 * figure that is six stops from where the page actually is, and no arithmetic
 * afterwards can tell it was wrong. A unitless value (a line height) is its own
 * answer; anything else is handed to the browser to work out, against the very
 * element the manuscript is measured beside, which is the only thing that knows
 * what one rem or one percent is worth here.
 */
function themeVarValue(el: HTMLElement, name: string): number | null {
	const raw = el.win.getComputedStyle(el).getPropertyValue(name).trim();
	if (raw.length === 0) return null;
	if (BARE_NUMBER.test(raw)) return Number.parseFloat(raw);
	const probe = el.createDiv({ cls: 'snowflake-method-length-probe' });
	probe.style.setProperty('width', raw);
	const width = probe.getBoundingClientRect().width;
	probe.detach();
	return width > 0 ? width : null;
}

/** Past this many answers alike but for their figures, ten stand in for them all. */
const ALIKE_ANSWERS = 10;

/**
 * The answers a box keeps room for. A rail that moves without steps answers
 * with every number it passes, a thousand of them for a width in pixels,
 * and they differ in nothing but their figures. The widest answer such a
 * rail can give is no wider than one written with the font's widest figure
 * throughout, whichever figure that is. So where more answers than ten are
 * alike but for their figures, ten stand in for all of them, each written
 * with one figure throughout, and the box is as wide as the widest of the
 * ten. Fewer are laid as they are.
 */
export function answerRooms(answers: readonly string[]): string[] {
	const alike = new Map<string, string[]>();
	for (const answer of new Set(answers)) {
		const shape = answer.replace(/\d/gu, '0');
		const same = alike.get(shape);
		if (same === undefined) alike.set(shape, [answer]);
		else same.push(answer);
	}
	const rooms: string[] = [];
	for (const [shape, same] of alike) {
		if (same.length <= ALIKE_ANSWERS) {
			rooms.push(...same);
			continue;
		}
		for (let figure = 0; figure <= 9; figure += 1) {
			rooms.push(shape.replace(/0/gu, String(figure)));
		}
	}
	return rooms;
}

/**
 * Where a control's answer in words is written: a box as wide as the widest
 * answer the control can give, in whatever language the page speaks. Every
 * answer is laid unseen in the one cell the answer on show stands in, so the
 * words never run out of their box into the button and the rail beside it,
 * and nothing beside it moves as the handle goes from a short answer to a
 * long one. Hands back the element the answer on show is written into.
 */
export function answerBox(
	host: HTMLElement,
	cls: string,
	answers: readonly string[],
): HTMLElement {
	const box = host.createSpan({ cls: `${cls} snowflake-method-answer-box` });
	for (const answer of answerRooms(answers)) {
		box.createSpan({
			cls: 'snowflake-method-answer-room',
			text: answer,
			attr: { 'aria-hidden': 'true' },
		});
	}
	return box.createSpan({ cls: 'snowflake-method-answer' });
}

export function addStopSlider(
	setting: Setting,
	spec: StopSliderSpec,
): ControlHandle<number> {
	setting.settingEl.addClass('snowflake-method-presentation-row');
	setting.settingEl.addClass('snowflake-method-stop-slider-row');
	// What the theme would do reads as the button's answer, every stop as its own.
	const value = answerBox(spec.valueHost ?? setting.controlEl, 'snowflake-method-presentation-value', [
		spec.format(spec.resetValue),
		...spec.stops.map((stop) => spec.format(stop)),
	]);
	const first = spec.stops[0] ?? 0;
	// A setting of zero is the theme's own wherever zero is not itself a stop:
	// no indent is a real value, no font size is not.
	const atTheme = (stop: number): boolean => stop <= 0 && !spec.stops.includes(0);
	const themeStop = (): number => {
		if (spec.rest !== undefined) {
			const standing = spec.rest();
			if (Number.isFinite(standing) && standing > 0) return standing;
		}
		if (spec.themeVar === undefined) return first;
		const measured = themeVarValue(setting.settingEl, spec.themeVar);
		return measured ?? first;
	};
	const indexOf = (stop: number): number =>
		nearestStop(spec.stops, atTheme(stop) ? themeStop() : stop);
	let current = spec.value;
	let slider: SliderComponent | null = null;
	let reset: ExtraButtonComponent | null = null;
	// Raised while the handle is being put somewhere rather than dragged
	// there, so showing a value that changed elsewhere never reads as a pick.
	let quiet = false;
	const put = (stop: number): void => {
		if (slider === null) return;
		const index = indexOf(stop);
		if (slider.getValue() === index) return;
		quiet = true;
		slider.setValue(index);
		quiet = false;
	};
	const show = (stop: number): void => {
		current = stop;
		// A value stored outside the stops reads as the stop it snaps to, and
		// is not written back until the handle moves.
		const words = spec.format(atTheme(stop) ? stop : (spec.stops[indexOf(stop)] ?? stop));
		value.setText(words);
		// The rail's own value is a stop's place in the list; the words are what it means.
		slider?.sliderEl.setAttribute('aria-valuetext', words);
		// Nothing to put back while the measure is already where the button
		// would take it, and the app dims an icon that says it is disabled.
		const spent = stop === spec.resetValue;
		if (reset !== null) {
			reset.setDisabled(spent);
			reset.extraSettingsEl.setAttribute('aria-disabled', String(spent));
		}
	};
	setting.addExtraButton((component) => {
		reset = component;
		component.extraSettingsEl.addClass('snowflake-method-presentation-reset');
		component
			.setIcon('rotate-ccw')
			.setTooltip(spec.resetLabel)
			.onClick(() => {
				if (current === spec.resetValue) return;
				show(spec.resetValue);
				put(spec.resetValue);
				spec.onPick(spec.resetValue);
			});
	});
	setting.addSlider((component) => {
		slider = component;
		if (spec.label !== undefined) component.sliderEl.setAttribute('aria-label', spec.label);
		component
			.setLimits(0, spec.stops.length - 1, 1)
			.setValue(indexOf(spec.value))
			.setInstant(true)
			.setDisplayFormat((index) => spec.format(spec.stops[index] ?? first))
			.onChange((index) => {
				if (quiet) return;
				const stop = spec.stops[index];
				if (stop === undefined) return;
				show(stop);
				spec.onPick(stop);
			});
	});
	show(spec.value);
	return {
		sync: (next) => {
			show(next);
			put(next);
		},
	};
}

export interface TintSwatchesSpec {
	/** '' for the theme's own, else a lowercase hex color. */
	value: string;
	presets: readonly { hex: string; label: string }[];
	labels: { themeDefault: string; custom: string };
	onPick(value: string): void;
}

/**
 * The page's ground for one mode: the theme's own, the tints, and any
 * color. Round swatches for the first, and past a divider, the system's
 * color picker as a chip of its own shape -- so the one control that opens
 * onto every color is not read as a sixth tint. Whichever is in force is
 * marked, and the chip shows the spectrum until it is the one chosen.
 */
export function addTintSwatches(
	setting: Setting,
	spec: TintSwatchesSpec,
): ControlHandle<string> {
	setting.settingEl.addClass('snowflake-method-presentation-row');
	const strip = setting.controlEl.createDiv({
		cls: 'snowflake-method-tint-swatches',
		attr: { role: 'radiogroup' },
	});
	const swatches: { value: string; el: HTMLButtonElement }[] = [];
	const swatch = (value: string, label: string, hex: string | null): void => {
		const el = strip.createEl('button', {
			cls: 'snowflake-method-tint-swatch',
			attr: { type: 'button', role: 'radio', 'aria-label': label },
		});
		if (hex === null) el.addClass('is-theme');
		else el.setCssProps({ '--snowflake-method-swatch': hex });
		setTooltip(el, label);
		el.addEventListener('click', () => {
			spec.onPick(value);
		});
		swatches.push({ value, el });
	};
	swatch('', spec.labels.themeDefault, null);
	for (const preset of spec.presets) swatch(preset.hex, preset.label, preset.hex);
	strip.createSpan({ cls: 'snowflake-method-tint-divider' });
	const custom = strip.createDiv({ cls: 'snowflake-method-tint-custom' });
	let picker: ColorComponent | null = null;
	setting.addColorPicker((component) => {
		picker = component;
		// The picker has to hold some color; while the page is on a swatch it
		// holds the first tint, out of sight behind the chip's spectrum and
		// ready to be taken somewhere else.
		component
			.setValue(spec.value.length > 0 ? spec.value : (spec.presets[0]?.hex ?? '#ffffff'))
			.onChange((hex) => {
				spec.onPick(hex.toLowerCase());
			});
	});
	// The component keeps its input to itself; it is the last thing added to
	// the row, and it goes into the chip at the end of the strip.
	const added = setting.controlEl.lastElementChild;
	const pickerEl = added?.instanceOf(HTMLInputElement) === true ? added : null;
	if (pickerEl !== null) {
		custom.appendChild(pickerEl);
		pickerEl.addClass('snowflake-method-tint-picker');
		pickerEl.setAttribute('aria-label', spec.labels.custom);
		setTooltip(pickerEl, spec.labels.custom);
	}
	const mark = (current: string): void => {
		const onSwatch = swatches.some((entry) => entry.value === current);
		for (const entry of swatches) {
			const chosen = entry.value === current;
			entry.el.toggleClass('is-selected', chosen);
			entry.el.setAttribute('aria-checked', String(chosen));
		}
		custom.toggleClass('is-selected', !onSwatch);
		custom.toggleClass('is-empty', onSwatch);
		if (
			picker !== null &&
			!onSwatch &&
			current.length > 0 &&
			picker.getValue() !== current
		) {
			picker.setValue(current);
		}
	};
	mark(spec.value);
	return { sync: mark };
}

export interface ColorChipSpec {
	/** '' while no color is picked; else a lowercase hex color. */
	value: string;
	label: string;
	onPick(value: string): void;
}

/**
 * The tint strip's chip alone, for a row that offers any color and nothing
 * else: the spectrum shows through until a color is picked, and the color
 * itself from then on. Same shape, same cloth, no swatches before it.
 */
export function addColorChip(
	setting: Setting,
	spec: ColorChipSpec,
): ControlHandle<string> {
	const chip = setting.controlEl.createDiv({
		cls: 'snowflake-method-tint-custom',
	});
	let picker: ColorComponent | null = null;
	setting.addColorPicker((component) => {
		picker = component;
		// The picker has to hold some color even while none is picked; a
		// neutral grey waits out of sight behind the spectrum.
		component
			.setValue(spec.value.length > 0 ? spec.value : '#888888')
			.onChange((hex) => {
				spec.onPick(hex.toLowerCase());
			});
	});
	// The component keeps its input to itself; it is the last thing added to
	// the row, and it goes into the chip.
	const added = setting.controlEl.lastElementChild;
	const pickerEl = added?.instanceOf(HTMLInputElement) === true ? added : null;
	if (pickerEl !== null) {
		chip.appendChild(pickerEl);
		pickerEl.addClass('snowflake-method-tint-picker');
		pickerEl.setAttribute('aria-label', spec.label);
		setTooltip(pickerEl, spec.label);
	}
	const mark = (current: string): void => {
		const chosen = current.length > 0;
		chip.toggleClass('is-selected', chosen);
		chip.toggleClass('is-empty', !chosen);
		if (picker !== null && chosen && picker.getValue() !== current) {
			picker.setValue(current);
		}
	};
	mark(spec.value);
	return { sync: mark };
}

/** How many rows have been given an id to be named by, for the next one's. */
let namedRows = 0;

/**
 * Names a control by the name its row already shows. A label of its own
 * would say the words twice to a screen reader, and the app raises a
 * tooltip over anything that carries one, which only repeats what stands
 * beside the control.
 */
export function nameControl(setting: Setting, control: Element | null): void {
	if (control === null) return;
	if (setting.nameEl.id.length === 0) {
		namedRows += 1;
		setting.nameEl.id = `snowflake-method-row-name-${String(namedRows)}`;
	}
	control.setAttribute('aria-labelledby', setting.nameEl.id);
}

export interface OptionalNumberSpec {
	/** The number the box opens with, or null for the empty box. */
	value: number | null;
	min: number;
	max: number;
	/** How far an arrow moves the number. */
	step: number;
	/** What the empty box says of itself. */
	placeholder: string;
}

/** A box for a number that may be left empty, as whoever reads it holds it. */
export interface OptionalNumberHandle {
	inputEl: HTMLInputElement;
	/**
	 * What stands in the box, as it was typed. Undefined where the page
	 * says the box holds something that is no number: it answers that as
	 * an empty box, which here means something else.
	 */
	typed(): string | undefined;
	/** Puts a number in the box, or empties it. */
	show(value: number | null): void;
}

/**
 * A row's one whole number, where leaving the box empty is an answer of
 * its own and not a number missing: the placeholder says what the empty
 * box asks for. It is the app's own box of numbers, so it sits among the
 * rows of a settings page and of a dialog as theirs do. The row's name
 * names the box. What is typed is whoever reads it to judge.
 */
export function addOptionalNumber(setting: Setting, spec: OptionalNumberSpec): OptionalNumberHandle {
	const input = setting.controlEl.createEl('input', {
		attr: {
			type: 'number',
			inputmode: 'numeric',
			min: String(spec.min),
			max: String(spec.max),
			step: String(spec.step),
			placeholder: spec.placeholder,
		},
	});
	nameControl(setting, input);
	const show = (value: number | null): void => {
		input.value = value === null ? '' : String(value);
	};
	show(spec.value);
	return {
		inputEl: input,
		typed: () => {
			// A page off the app has no word on what a box holds.
			const validity: ValidityState | undefined = input.validity;
			return validity?.badInput === true ? undefined : input.value;
		},
		show,
	};
}

export interface ColorWellSpec {
	/** A lowercase hex color: the row always has one. */
	value: string;
	/** The color the button beside the well puts back. */
	resetValue: string;
	resetLabel: string;
	/** Answers while the picker is turned, not only once a color is settled on. */
	live?: boolean;
	onPick(value: string): void;
}

/**
 * A row's one color, where there is always one: the button that puts it
 * back, as a slider's row has one, then a well as wide as a rail, which
 * opens the system's picker. Among slider rows it stands as one of them,
 * its button in their column and its well under their rails. The row's
 * name names the well.
 */
export function addColorWell(setting: Setting, spec: ColorWellSpec): ControlHandle<string> {
	setting.settingEl.addClass('snowflake-method-presentation-row');
	setting.settingEl.addClass('snowflake-method-color-well-row');
	let current = spec.value;
	let reset: ExtraButtonComponent | null = null;
	let input: HTMLInputElement | null = null;
	const show = (color: string): void => {
		current = color;
		if (input !== null && input.value !== color) input.value = color;
		// Nothing to put back while the color is the one the button would give.
		const spent = color === spec.resetValue;
		if (reset !== null) {
			reset.setDisabled(spent);
			reset.extraSettingsEl.setAttribute('aria-disabled', String(spent));
		}
	};
	const pick = (color: string): void => {
		if (color === current) return;
		show(color);
		spec.onPick(color);
	};
	setting.addExtraButton((component) => {
		reset = component;
		component.extraSettingsEl.addClass('snowflake-method-presentation-reset');
		component
			.setIcon('rotate-ccw')
			.setTooltip(spec.resetLabel)
			.onClick(() => {
				pick(spec.resetValue);
			});
	});
	const well = setting.controlEl.createDiv({
		cls: 'snowflake-method-tint-custom snowflake-method-color-well',
	});
	const picker = well.createEl('input', {
		cls: 'snowflake-method-tint-picker',
		attr: { type: 'color' },
	});
	picker.value = spec.value;
	input = picker;
	nameControl(setting, picker);
	const turned = (): void => {
		pick(picker.value.toLowerCase());
	};
	// A system's picker says a color as it is turned, and again as it closes.
	if (spec.live === true) picker.addEventListener('input', turned);
	picker.addEventListener('change', turned);
	show(spec.value);
	return { sync: show };
}

export interface FontFamilySpec {
	value: string;
	/** The first row of the list, and what an unset field reads as. */
	themeLabel: string;
	placeholder: string;
	/** Names the field for the screen reader and the chevron. */
	label: string;
	/** The faces set lately, newest first, offered above the rest. */
	recent: () => readonly string[];
	/** The two headings the list is offered under. */
	sections: { recent: string; all: string };
	/** Offers to take a name the machine has no font for, as typed. */
	useLabel(typed: string): string;
	/** Says what is wrong with a face this machine does not have. */
	missingLabel(family: string): string;
	onPick(value: string): void;
}

/**
 * The font, picked from what the machine has rather than spelled out: the
 * theme's own first, then every family installed, filtered by whatever is
 * typed into the box. Built from the picker every other field of this plugin
 * uses, so it opens, filters and reads the same way they do.
 *
 * A face the list does not have is still offered as typed, from the row at
 * the foot of the list, but only when this machine can actually set text in
 * it: the browser's list is taken once per session and misses a font
 * installed since, and on a phone there is no list at all. A name nothing
 * would render is not offered, because a font the machine does not have is
 * a setting that does nothing.
 */
export function addFontFamilyPicker(
	app: App,
	setting: Setting,
	spec: FontFamilySpec,
): ControlHandle<string> {
	setting.settingEl.addClass('snowflake-method-presentation-row');
	const host = setting.controlEl.createDiv({
		cls: 'snowflake-method-font-picker',
	});
	// The answer lands in the module and the list reads it when opened, so a
	// field built before the machine answers fills itself in by the time it is
	// asked. Nothing waits on it.
	const win = setting.settingEl.win;
	void loadLocalFontFamilies(win);
	// Asked again on the way in only when nothing came of the first ask: the
	// browser lists a machine's fonts only for a window its owner has just
	// acted in, so a field built without that -- a panel opened by a command, a
	// page drawn on load -- may have been refused, and reaching for the field is
	// the author acting. A list already in hand is not asked for again, since
	// the browser would only hand back the same one.
	host.addEventListener('pointerdown', () => {
		void loadLocalFontFamilies(win);
	});
	let current = spec.value;
	const options = (): PickerOption[] => {
		const installed = localFontFamilies();
		// The theme's own opens the list, unheaded: it is what the manuscript
		// wears until something else is chosen, not one of the machine's faces.
		const rows: PickerOption[] = [{ value: '', label: spec.themeLabel }];
		for (const face of spec.recent()) {
			rows.push({ value: face, label: face, section: spec.sections.recent });
		}
		for (const family of installed) {
			rows.push({ value: family, label: family, section: spec.sections.all });
		}
		// Whatever the setting holds stays on offer, so the field can always
		// show what it is holding.
		if (current.length > 0 && !rows.some((row) => row.value === current)) {
			rows.push({ value: current, label: current, section: spec.sections.all });
		}
		// And it is marked wherever it happens to stand. Choosing a face puts it
		// at the head of the recent list, so the face in force is almost always
		// in that list rather than on a row of its own -- marking only the row of
		// its own left a machine that lacks the face naming it in plain type,
		// while the manuscript quietly wore the theme's, with nothing saying why.
		if (current.length > 0 && !fontFamilyRenders(win, current)) {
			for (const row of rows) {
				if (row.value === current) row.missing = true;
			}
		}
		return rows;
	};
	const field = buildOptionField(app, host, {
		options,
		label: spec.label,
		placeholder: spec.placeholder,
		emptyPlaceholder: spec.placeholder,
		missingLabel: (face) => spec.missingLabel(face),
		// Every name is written in its own face, in the list and in the box, so
		// the list is a specimen sheet rather than a column of names.
		dress: (el, option) => {
			const face = fontFamilyValue(option?.value ?? '');
			if (face.length === 0) el.style.removeProperty('font-family');
			else el.style.setProperty('font-family', face);
		},
		create: {
			label: (typed) => spec.useLabel(typed),
			offers: (typed) => fontFamilyRenders(win, typed),
			run: (typed) => Promise.resolve({ value: typed, label: typed }),
		},
		value: () => current,
		choose: (value) => {
			current = value;
			spec.onPick(value);
		},
	});
	return {
		sync: (next) => {
			if (next === current) return;
			current = next;
			// The field reads the value back through the same path it shows one
			// on a pick, so the box, its dress and its mark all follow.
			field.refresh();
		},
		destroy: () => {
			field.destroy();
		},
	};
}

export interface ChoicePickerSpec<T extends string> {
	value: T;
	/** The choices in order, each with the words it is offered by. */
	options: readonly { value: T; label: string }[];
	onPick(value: T): void;
}

/** One of a few named choices, from a list: the guide style, the alignment. */
export function addChoicePicker<T extends string>(
	setting: Setting,
	spec: ChoicePickerSpec<T>,
): ControlHandle<T> {
	setting.settingEl.addClass('snowflake-method-presentation-row');
	const known = new Set<string>(spec.options.map((option) => option.value));
	let dropdown: DropdownComponent | null = null;
	setting.addDropdown((component) => {
		dropdown = component;
		for (const option of spec.options) {
			component.addOption(option.value, option.label);
		}
		component.setValue(spec.value).onChange((picked) => {
			if (known.has(picked)) spec.onPick(picked as T);
		});
	});
	return {
		sync: (next) => {
			if (dropdown !== null && dropdown.getValue() !== next) {
				dropdown.setValue(next);
			}
		},
	};
}

export interface RowInfoSpec {
	/** Names the button, for a screen reader and for the hint a pointer raises. */
	label: string;
	/** What the row does, a sentence to a line: each line of the words is drawn as one. */
	text: string;
}

let rowInfoCount = 0;

/**
 * A button after a row's name that says what the row does: a click unfolds
 * the words under the row, and another folds them away. For a row whose
 * name cannot say it all, in a panel that keeps every row to one line, and
 * a click rather than a hover, which a finger does not have. The words are
 * a line of the row's own, under its name and its control alike, so they
 * have the row's whole measure and the control stays where it stood. They
 * are dressed as the app dresses a description, and the row is scrolled
 * into sight when they open under the foot of a panel.
 */
export function addRowInfo(setting: Setting, spec: RowInfoSpec): void {
	const row = setting.settingEl;
	row.addClass('snowflake-method-presentation-info-row');
	rowInfoCount += 1;
	const about = row.createDiv({
		cls: 'setting-item-description snowflake-method-presentation-info-text',
	});
	// A sentence a line, as the words are written.
	for (const line of spec.text.split('\n')) about.createDiv({ text: line });
	about.id = `snowflake-method-row-info-${String(rowInfoCount)}`;
	const button = setting.nameEl.createEl('button', {
		cls: 'clickable-icon snowflake-method-presentation-info',
		attr: {
			type: 'button',
			'aria-label': spec.label,
			'aria-expanded': 'false',
			'aria-controls': about.id,
		},
	});
	setIcon(button, 'info');
	setTooltip(button, spec.label);
	button.addEventListener('click', () => {
		const open = button.getAttribute('aria-expanded') !== 'true';
		button.setAttribute('aria-expanded', open ? 'true' : 'false');
		row.toggleClass('is-open', open);
		// The row, not the words alone: its foot comes into sight with them.
		if (open) row.scrollIntoView({ block: 'nearest' });
	});
}

export interface ToggleSpec {
	value: boolean;
	onPick(value: boolean): void;
}

/** On or off. */
export function addToggleControl(
	setting: Setting,
	spec: ToggleSpec,
): ControlHandle<boolean> {
	setting.settingEl.addClass('snowflake-method-presentation-row');
	let toggle: ToggleComponent | null = null;
	setting.addToggle((component) => {
		toggle = component;
		component.setValue(spec.value).onChange((on) => {
			spec.onPick(on);
		});
	});
	return {
		sync: (next) => {
			if (toggle !== null && toggle.getValue() !== next) toggle.setValue(next);
		},
	};
}
