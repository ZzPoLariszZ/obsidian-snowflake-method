import { Setting } from 'obsidian';
import { describe, expect, it, vi } from 'vitest';

import { wholeStops } from '../../src/domain';
import { addColorWell, addRowInfo, addStopSlider, answerRooms, nameControl } from '../../src/ui/presentation-controls';
import { CorkboardDom, type CorkboardElement } from '../helpers/corkboard-dom';

/** The fake's controls, as a test moves them. */
interface Moved {
	disabled: boolean;
	getValue(): unknown;
	change(value: number): void;
	click(): void;
}

function rail(value: number, rest?: () => number, stops: readonly number[] = [208, 256, 320]) {
	const dom = new CorkboardDom();
	const host = dom.container.createDiv();
	const name = dom.container.createDiv();
	const onPick = vi.fn();
	const setting = new Setting(host as unknown as HTMLElement);
	const handle = addStopSlider(setting, {
		stops,
		value,
		resetValue: 0,
		resetLabel: 'Reset to default',
		label: 'Card width',
		valueHost: name as unknown as HTMLElement,
		format: (stop) => (stop === 0 ? 'Automatic' : `${String(stop)} px`),
		onPick,
		...(rest === undefined ? {} : { rest }),
	});
	// The button that puts the measure back is added before the rail, which it stands on the left of.
	const [reset, slider] = setting.components as unknown as Moved[];
	if (reset === undefined || slider === undefined) throw new Error('the row has no rail');
	const words = (): string | null => {
		const written: CorkboardElement | null = name.querySelector('.snowflake-method-answer');
		return written === null ? null : written.textContent;
	};
	return { handle, onPick, reset, slider, words, row: host, name };
}

describe('a slider over a list of stops', () => {
	it('waits at the stop nearest what the surface already draws while the measure is its own', () => {
		const view = rail(0, () => 300);
		expect(view.slider.getValue()).toBe(2);
		expect(view.words()).toBe('Automatic');
		expect(view.reset.disabled).toBe(true);
		// With nothing to say where the surface stands, the handle waits at the first stop.
		expect(rail(0).slider.getValue()).toBe(0);
		expect(rail(0, () => Number.NaN).slider.getValue()).toBe(0);
		// The value is written where the row asked, not beside the rail.
		expect(view.row.querySelector('.snowflake-method-presentation-value')).toBeNull();
	});

	it('answers each stop the handle reaches, in words, and offers the way back', () => {
		const view = rail(256);
		expect(view.slider.getValue()).toBe(1);
		expect(view.words()).toBe('256 px');
		expect(view.reset.disabled).toBe(false);
		view.slider.change(2);
		expect(view.onPick).toHaveBeenLastCalledWith(320);
		expect(view.words()).toBe('320 px');
		view.slider.change(0);
		expect(view.onPick).toHaveBeenLastCalledWith(208);
		expect(view.onPick).toHaveBeenCalledTimes(2);
	});

	it("puts the surface's own measure back from the button, the handle going to where the surface stands", () => {
		const view = rail(208, () => 250);
		view.reset.click();
		expect(view.onPick).toHaveBeenCalledExactlyOnceWith(0);
		expect(view.words()).toBe('Automatic');
		expect(view.slider.getValue()).toBe(1);
		expect(view.reset.disabled).toBe(true);
		// Nothing to put back twice.
		view.reset.click();
		expect(view.onPick).toHaveBeenCalledOnce();
	});

	it('keeps room for its longest answer, whichever answer is on show', () => {
		const view = rail(256);
		const box = view.name.querySelector('.snowflake-method-presentation-value');
		expect(box?.classList.contains('snowflake-method-answer-box')).toBe(true);
		// Every answer the rail can give, the theme's own first, stands unseen in the box.
		const rooms = view.name.querySelectorAll('.snowflake-method-answer-room');
		expect(rooms.map((room) => room.textContent)).toEqual(['Automatic', '208 px', '256 px', '320 px']);
		expect(rooms.every((room) => room.getAttribute('aria-hidden') === 'true')).toBe(true);
		// The answer on show is written beside them, never over them.
		view.slider.change(2);
		expect(view.words()).toBe('320 px');
		expect(view.name.querySelectorAll('.snowflake-method-answer-room')).toHaveLength(4);
	});

	it('shows a measure that changed elsewhere without taking it for a pick', () => {
		const view = rail(208);
		view.handle.sync(320);
		expect(view.slider.getValue()).toBe(2);
		expect(view.words()).toBe('320 px');
		expect(view.onPick).not.toHaveBeenCalled();
		// A measure between two stops reads as the nearer one.
		view.handle.sync(300);
		expect(view.words()).toBe('320 px');
	});
});

describe('a rail that moves without steps', () => {
	/** A width's rail: every pixel from the narrowest column to the widest the rail reaches. */
	const pixels = wholeStops(120, 1200);

	it('stops at every whole number between its ends, each its own place and its own answer', () => {
		const view = rail(700, undefined, pixels);
		// The handle's place is the value's own among the stops, which here is how far it is from the first.
		expect(view.slider.getValue()).toBe(580);
		expect(view.words()).toBe('700 px');
		view.slider.change(581);
		expect(view.onPick).toHaveBeenLastCalledWith(701);
		expect(view.words()).toBe('701 px');
		view.slider.change(0);
		expect(view.onPick).toHaveBeenLastCalledWith(120);
		view.slider.change(1080);
		expect(view.onPick).toHaveBeenLastCalledWith(1200);
		expect(view.words()).toBe('1200 px');
		// A measure kept past the rail's end reads as the end until the handle moves.
		view.handle.sync(1600);
		expect([view.slider.getValue(), view.words()]).toEqual([1080, '1200 px']);
		expect(view.onPick).toHaveBeenCalledTimes(3);
	});

	it('waits where the surface stands while the measure is its own, to the pixel', () => {
		const view = rail(0, () => 733, pixels);
		expect([view.slider.getValue(), view.words(), view.reset.disabled]).toEqual([613, 'Automatic', true]);
	});

	it('keeps room for its widest answer in ten answers a shape, not one a stop', () => {
		const view = rail(700, undefined, pixels);
		const rooms = view.name.querySelectorAll('.snowflake-method-answer-room').map((room) => room.textContent);
		// The theme's own, then three figures and four, each written with one figure throughout.
		expect(rooms).toHaveLength(21);
		expect(rooms[0]).toBe('Automatic');
		expect(rooms.slice(1, 11)).toEqual([
			'000 px', '111 px', '222 px', '333 px', '444 px', '555 px', '666 px', '777 px', '888 px', '999 px',
		]);
		expect(rooms.slice(11)).toEqual([
			'0000 px', '1111 px', '2222 px', '3333 px', '4444 px', '5555 px', '6666 px', '7777 px', '8888 px', '9999 px',
		]);
	});
});

describe('the answers a box keeps room for', () => {
	it('are the answers themselves while few are alike', () => {
		expect(answerRooms(['Automatic', '208 px', '256 px', '320 px'])).toEqual(['Automatic', '208 px', '256 px', '320 px']);
		// Said twice, an answer is one room.
		expect(answerRooms(['Off', 'On', 'Off'])).toEqual(['Off', 'On']);
		// Ten alike are still few.
		const ten = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19].map((value) => `${String(value)}%`);
		expect(answerRooms(ten)).toEqual(ten);
		expect(answerRooms([])).toEqual([]);
	});

	it('give way to ten a shape where more are alike but for their figures', () => {
		const hundredth = wholeStops(0, 100).map((value) => `${String(value)}%`);
		const rooms = answerRooms(['Theme default', ...hundredth]);
		// One figure is ten answers and kept, two figures are ninety and give way, and 100% stands alone.
		expect(rooms.slice(0, 11)).toEqual(['Theme default', '0%', '1%', '2%', '3%', '4%', '5%', '6%', '7%', '8%', '9%']);
		expect(rooms.slice(11, 21)).toEqual(['00%', '11%', '22%', '33%', '44%', '55%', '66%', '77%', '88%', '99%']);
		expect(rooms.slice(21)).toEqual(['100%']);
		// No room is wider than the widest figure written throughout, so none is missing.
		expect(rooms).toHaveLength(22);
		// A sign, a point and a unit are part of the shape and stay where they were.
		const turns = wholeStops(-90, -70).map((value) => `${String(value)}.5°`);
		expect(answerRooms(turns)).toEqual([
			'-00.0°', '-11.1°', '-22.2°', '-33.3°', '-44.4°', '-55.5°', '-66.6°', '-77.7°', '-88.8°', '-99.9°',
		]);
	});
});

describe('a control named by its row', () => {
	function row(name: string) {
		const dom = new CorkboardDom();
		const host = dom.container.createDiv();
		const setting = new Setting(host as unknown as HTMLElement).setName(name);
		const control = (): CorkboardElement => host.createEl('input');
		const named = (): string => (setting.nameEl as unknown as CorkboardElement).id;
		return { setting, control, named };
	}

	it('points at the row’s name, which is given an id the first time it is asked for one', () => {
		const one = row('Watermark opacity');
		expect(one.named()).toBe('');
		const rail = one.control();
		nameControl(one.setting, rail as unknown as Element);
		expect(one.named()).toMatch(/^snowflake-method-row-name-\d+$/u);
		expect(rail.getAttribute('aria-labelledby')).toBe(one.named());
		// A second control of the row is named by the same words, under the same id.
		const kept = one.named();
		const box = one.control();
		nameControl(one.setting, box as unknown as Element);
		expect([one.named(), box.getAttribute('aria-labelledby')]).toEqual([kept, kept]);
		// Another row's name is another id.
		const other = row('Watermark density');
		nameControl(other.setting, other.control() as unknown as Element);
		expect(other.named()).not.toBe(kept);
		// Nothing is named where a row drew no control, and the name is left as it was.
		const bare = row('Location');
		nameControl(bare.setting, null);
		expect(bare.named()).toBe('');
	});

	it('says nothing by a label of its own, which the app would raise as a hint over the control', () => {
		const one = row('Image height');
		const box = one.control();
		nameControl(one.setting, box as unknown as Element);
		expect(box.getAttribute('aria-label')).toBeNull();
	});
});

describe('a color well with the way back beside it', () => {
	function well(value: string, live?: boolean) {
		const dom = new CorkboardDom();
		const host = dom.container.createDiv();
		const onPick = vi.fn();
		const setting = new Setting(host as unknown as HTMLElement).setName('Watermark color');
		const handle = addColorWell(setting, {
			value,
			resetValue: '#000000',
			resetLabel: 'Reset to default',
			onPick,
			...(live === undefined ? {} : { live }),
		});
		const [reset] = setting.components as unknown as Moved[];
		const row: CorkboardElement | null = host.querySelector('.setting-item');
		const box: CorkboardElement | null = host.querySelector('.snowflake-method-color-well');
		const picker: CorkboardElement | null = host.querySelector('.snowflake-method-tint-picker');
		if (reset === undefined || row === null || box === null || picker === null) throw new Error('the row has no well');
		/** The picker as a hand turns it: `input` while it moves, `change` once a color is settled on. */
		const turn = (color: string, event: 'input' | 'change'): void => {
			picker.value = color;
			picker.dispatch(event);
		};
		return { handle, onPick, reset, row, box, picker, turn, setting };
	}

	it('stands on the color it was given, named by its row, in the dress the page’s own wells wear', () => {
		const view = well('#c0392b');
		expect(view.picker.value).toBe('#c0392b');
		expect(view.picker.getAttribute('type')).toBe('color');
		expect(view.picker.parent).toBe(view.box);
		expect(view.box.classes.has('snowflake-method-tint-custom')).toBe(true);
		// The row is laid out as a measure's row is, and marked as the one that holds a well.
		expect(view.row.classes.has('snowflake-method-presentation-row')).toBe(true);
		expect(view.row.classes.has('snowflake-method-color-well-row')).toBe(true);
		// Named by the row's own words and by no label of its own.
		const name = (view.setting.nameEl as unknown as CorkboardElement).id;
		expect(name).not.toBe('');
		expect([view.picker.getAttribute('aria-labelledby'), view.picker.getAttribute('aria-label')]).toEqual([name, null]);
		// The way back is ready, since the color is not the one it would put back.
		expect(view.reset.disabled).toBe(false);
		// On the color it would put back there is nothing to put back.
		expect(well('#000000').reset.disabled).toBe(true);
	});

	it('answers a color once it is settled on, in small letters, and says nothing while the picker turns', () => {
		const view = well('#000000');
		view.turn('#C0392B', 'input');
		expect(view.onPick).not.toHaveBeenCalled();
		expect(view.reset.disabled).toBe(true);
		view.turn('#C0392B', 'change');
		expect(view.onPick).toHaveBeenCalledExactlyOnceWith('#c0392b');
		expect(view.reset.disabled).toBe(false);
		// The same color settled on again is no new answer.
		view.turn('#c0392b', 'change');
		expect(view.onPick).toHaveBeenCalledOnce();
	});

	it('follows the picker as it turns where it is asked to, a color an answer', () => {
		const view = well('#000000', true);
		view.turn('#112233', 'input');
		view.turn('#445566', 'input');
		expect(view.onPick.mock.calls).toEqual([['#112233'], ['#445566']]);
		// Settling on the color it already answered says nothing more.
		view.turn('#445566', 'change');
		expect(view.onPick).toHaveBeenCalledTimes(2);
	});

	it('puts the color back from the button, the well showing it at once', () => {
		const view = well('#c0392b');
		view.reset.click();
		expect(view.onPick).toHaveBeenCalledExactlyOnceWith('#000000');
		expect(view.picker.value).toBe('#000000');
		expect(view.reset.disabled).toBe(true);
		// Nothing to put back twice.
		view.reset.click();
		expect(view.onPick).toHaveBeenCalledOnce();
	});

	it('shows a color that changed elsewhere without taking it for a pick', () => {
		const view = well('#000000');
		view.handle.sync('#336699');
		expect(view.picker.value).toBe('#336699');
		expect(view.reset.disabled).toBe(false);
		expect(view.onPick).not.toHaveBeenCalled();
		// Shown back on the color it would put back, the way back is spent again.
		view.handle.sync('#000000');
		expect([view.picker.value, view.reset.disabled]).toEqual(['#000000', true]);
		// And a pick of the color now on show is still no answer.
		view.turn('#000000', 'change');
		expect(view.onPick).not.toHaveBeenCalled();
	});
});

describe('the button that says what a row does', () => {
	function told() {
		const dom = new CorkboardDom();
		const host = dom.container.createDiv();
		const setting = new Setting(host as unknown as HTMLElement).setName('One-click formatting');
		addRowInfo(setting, { label: 'What it does', text: 'Doubles single line breaks.\nRemoves spare blank lines.' });
		const row: CorkboardElement | null = host.querySelector('.setting-item');
		const button: CorkboardElement | null = host.querySelector('.snowflake-method-presentation-info');
		const about: CorkboardElement | null = host.querySelector('.snowflake-method-presentation-info-text');
		if (row === null || button === null || about === null) throw new Error('the row drew no button');
		const scrolls = (): number => dom.operations.filter((operation) => operation.kind === 'scroll').length;
		return { row, button, about, scrolls };
	}

	it('stands in the row’s name, folded, and names the words it unfolds', () => {
		const { row, button, about } = told();
		expect(button.parent?.classes.has('setting-item-name')).toBe(true);
		expect(button.getAttribute('type')).toBe('button');
		expect(button.getAttribute('aria-label')).toBe('What it does');
		expect(button.getAttribute('aria-expanded')).toBe('false');
		// The words wait in a line of the row's own, dressed as a description, which the button points at.
		// A sentence a line, each line of the words a line of its own.
		expect(about.children.map((line) => line.textContent)).toEqual([
			'Doubles single line breaks.',
			'Removes spare blank lines.',
		]);
		expect(about.parent).toBe(row);
		expect(about.classes.has('setting-item-description')).toBe(true);
		expect(button.getAttribute('aria-controls')).toBe((about as unknown as { id: string }).id);
		expect(row.classes.has('snowflake-method-presentation-info-row')).toBe(true);
		expect(row.classes.has('is-open')).toBe(false);
	});

	it('unfolds the words on a click and brings them into sight, and folds them on the next', () => {
		const { row, button, scrolls } = told();
		button.click();
		expect(button.getAttribute('aria-expanded')).toBe('true');
		expect(row.classes.has('is-open')).toBe(true);
		expect(scrolls()).toBe(1);
		button.click();
		expect(button.getAttribute('aria-expanded')).toBe('false');
		expect(row.classes.has('is-open')).toBe(false);
		// Folding moves nothing.
		expect(scrolls()).toBe(1);
	});

	it('gives each row’s words a name of their own', () => {
		const first = told();
		const second = told();
		expect(first.button.getAttribute('aria-controls')).not.toBe(second.button.getAttribute('aria-controls'));
	});
});
