/**
 * A small Obsidian element surface for the actual corkboard renderer. Layout
 * and animation frames are supplied explicitly; card construction, event
 * wiring, windowing and content writes all run through production code.
 */
// A prose box tells a text node by the DOM's own constant, which a runtime
// without a DOM does not define; the boards' cards hold their words in one.
// A class, so that an `instanceof Node` asked of a fake element answers
// false rather than throwing.
if (typeof (globalThis as { Node?: unknown }).Node === 'undefined') {
	Object.assign(globalThis, { Node: class { static readonly TEXT_NODE = 3; } });
}

/** A text node of the fake: what a prose box reads its words off. */
export interface CorkboardTextNode {
	nodeType: 3;
	nodeName: '#text';
	nodeValue: string;
}

export class CorkboardDom {
	width = 1_000;
	height = 600;
	/** How wide a scroller's content runs; no wider than the window unless a test says. */
	scrollWidth = 0;
	geometryReads = 0;
	readonly operations: {
		kind: 'read' | 'style' | 'scroll';
		target: CorkboardElement;
		property: string;
	}[] = [];
	private sequence = 0;
	/** The time a flushed frame is told it is drawn at, in ms; a test moves it to let time pass. */
	clock = 0;
	readonly frames = new Map<number, (now: number) => void>();
	/** Interval callbacks, run by hand with tick(). */
	readonly intervals = new Map<number, () => void>();
	readonly windowListeners = new Map<string, { listener: unknown; capture: boolean }[]>();
	readonly observers: { notify(): void; disconnected: boolean }[] = [];
	readonly doc: {
		activeElement: CorkboardElement | null;
		body: CorkboardElement | null;
		documentElement: CorkboardElement | null;
		defaultView: CorkboardDom['win'];
	};
	readonly win;
	readonly container: CorkboardElement;

	constructor() {
		const observers = this.observers;
		this.win = {
			requestAnimationFrame: (callback: (now: number) => void): number => {
				const id = ++this.sequence;
				this.frames.set(id, callback);
				return id;
			},
			cancelAnimationFrame: (id: number): void => { this.frames.delete(id); },
			getComputedStyle: (element: CorkboardElement) => {
				this.geometryReads++;
				this.operations.push({ kind: 'read', target: element, property: 'computedStyle' });
				return { fontSize: '16px', borderTopWidth: '1px', borderBottomWidth: '1px', columnGap: '12px', getPropertyValue: (): string => '' };
			},
			setTimeout: (callback: () => void): number => {
				const id = ++this.sequence;
				this.frames.set(id, callback);
				return id;
			},
			clearTimeout: (id: number): void => { this.frames.delete(id); },
			setInterval: (callback: () => void): number => {
				const id = ++this.sequence;
				this.intervals.set(id, callback);
				return id;
			},
			clearInterval: (id: number): void => { this.intervals.delete(id); },
			addEventListener: (type: string, listener: unknown, capture = false): void => {
				this.windowListeners.set(type, [...this.windowListeners.get(type) ?? [], { listener, capture }]);
			},
			removeEventListener: (type: string, listener: unknown, capture = false): void => {
				this.windowListeners.set(type, (this.windowListeners.get(type) ?? []).filter(
					(entry) => entry.listener !== listener || entry.capture !== capture,
				));
			},
			ResizeObserver: class {
				disconnected = false;
				constructor(private callback: () => void) { observers.push(this); }
				observe(): void {}
				disconnect(): void { this.disconnected = true; }
				notify(): void { if (!this.disconnected) this.callback(); }
			},
		};
		this.doc = { activeElement: null, body: null, documentElement: null, defaultView: this.win };
		this.container = new CorkboardElement(this, 'div');
		this.doc.body = this.container;
		this.doc.documentElement = this.container;
	}

	/** Every standing interval fired once, as a minute passing would. */
	tick(): void {
		for (const callback of [...this.intervals.values()]) callback();
	}

	flushFrame(): void {
		const callbacks = [...this.frames.values()];
		this.frames.clear();
		for (const callback of callbacks) callback(this.clock);
	}

	/** Time passed, then the frames owed drawn at the new time. */
	advance(ms: number): void {
		this.clock += ms;
		this.flushFrame();
	}

	dispatchWindow(type: string): void {
		for (const { listener } of this.windowListeners.get(type) ?? []) {
			if (typeof listener === 'function') {
				(listener as (event: { type: string }) => void)({ type });
			}
		}
	}

	resize(width: number, height = this.height): void {
		this.width = width;
		this.height = height;
		for (const observer of this.observers) observer.notify();
	}
}

interface ElementSpec {
	cls?: string;
	text?: string;
	/** What an option or a field holds, as the app's own helper takes it. */
	value?: string;
	attr?: Record<string, string>;
}

type DomEvent = {
	target: CorkboardElement;
	preventDefault(): void;
	stopPropagation(): void;
};

/** An element's children: an array, with the collection's item() the virtual table reads rows by. */
type ChildList = CorkboardElement[] & { item(index: number): CorkboardElement | null };

const childList = (): ChildList => {
	const list: CorkboardElement[] = [];
	// Not enumerable: a test comparing children to a plain array still matches.
	Object.defineProperty(list, 'item', {
		value: (index: number): CorkboardElement | null => list[index] ?? null,
		enumerable: false,
	});
	return list as ChildList;
};

export class CorkboardElement {
	readonly children: ChildList = childList();
	readonly dataset: Record<string, string> = {};
	readonly styles: Record<string, string> = {};
	readonly classList = { contains: (name: string): boolean => this.classes.has(name) };
	readonly classes = new Set<string>();
	readonly attributes = new Map<string, string>();
	readonly listeners = new Map<string, ((event: DomEvent) => void)[]>();
	parent: CorkboardElement | null = null;
	/** The element's id, empty until it is given one, as the app's own elements have it. */
	id = '';
	textContent = '';
	readonly nodeType = 1;
	get nodeName(): string { return this.tag.toUpperCase(); }
	/** The element's own text as one text node, then its children: what a prose box reads its words off. */
	get childNodes(): (CorkboardTextNode | CorkboardElement)[] {
		const text: CorkboardTextNode[] =
			this.textContent === '' ? [] : [{ nodeType: 3, nodeName: '#text', nodeValue: this.textContent }];
		return [...text, ...this.children];
	}
	get firstChild(): CorkboardTextNode | CorkboardElement | null { return this.childNodes[0] ?? null; }
	value = '';
	/** An option's standing in its list. */
	selected = false;
	/** The classes as one string, read and written as the app's own elements are. */
	get className(): string { return [...this.classes].join(' '); }
	set className(value: string) {
		this.classes.clear();
		for (const cls of value.split(' ').filter(Boolean)) this.classes.add(cls);
	}
	disabled = false;
	/** A box's two states, as the app sets them; the fake never flips them on a click. */
	checked = false;
	indeterminate = false;
	tabIndex = -1;
	readOnly = false;
	scrollLeft = 0;
	/** A box's own size, for the few places that sum boxes; a test sets what it needs. */
	offsetWidth = 0;
	offsetHeight = 0;
	private top = 0;
	textWrites = 0;
	attributeWrites = 0;
	styleWrites = 0;
	readonly windowMigrationListeners = new Set<(win: CorkboardDom['win']) => unknown>();

	constructor(private currentDom: CorkboardDom, readonly tag: string) {}
	get dom(): CorkboardDom { return this.currentDom; }
	get doc(): CorkboardDom['doc'] { return this.dom.doc; }
	get ownerDocument(): CorkboardDom['doc'] { return this.doc; }
	get parentElement(): CorkboardElement | null { return this.parent; }
	get win(): CorkboardDom['win'] { return this.dom.win; }
	onWindowMigrated(listener: (win: CorkboardDom['win']) => unknown): () => void {
		this.windowMigrationListeners.add(listener);
		return () => { this.windowMigrationListeners.delete(listener); };
	}
	/** Models Obsidian adopting a view's existing DOM into a pop-out window. */
	migrateTo(destination: CorkboardDom): void {
		destination.container.insertBefore(this, null);
		const adopted: CorkboardElement[] = [];
		const adopt = (element: CorkboardElement): void => {
			element.currentDom = destination;
			adopted.push(element);
			for (const child of element.children) adopt(child);
		};
		adopt(this);
		for (const element of adopted) {
			for (const listener of element.windowMigrationListeners) listener(destination.win);
		}
	}
	private readGeometry(property: string): void {
		this.dom.geometryReads++;
		this.dom.operations.push({ kind: 'read', target: this, property });
	}
	get clientWidth(): number { this.readGeometry('clientWidth'); return this.dom.width; }
	get clientHeight(): number { this.readGeometry('clientHeight'); return this.dom.height; }
	get scrollTop(): number { this.readGeometry('scrollTop'); return this.top; }
	set scrollTop(top: number) {
		this.dom.operations.push({ kind: 'scroll', target: this, property: 'scrollTop' });
		this.top = top;
	}
	get scrollWidth(): number { this.readGeometry('scrollWidth'); return Math.max(this.dom.width, this.dom.scrollWidth); }
	get scrollHeight(): number {
		this.readGeometry('scrollHeight');
		const content = Math.max(0, ...this.children.map((child) => Number.parseFloat(child.styles.height ?? '0')));
		// The stylesheet gives the corkboard scroller 8px padding at either end.
		return Math.max(this.dom.height, content + 16);
	}
	get isConnected(): boolean { return this === this.dom.container || this.parent?.isConnected === true; }

	private create(tag: string, spec: ElementSpec): CorkboardElement {
		const child = new CorkboardElement(this.dom, tag);
		for (const cls of (spec.cls ?? '').split(' ').filter(Boolean)) child.classes.add(cls);
		for (const [key, value] of Object.entries(spec.attr ?? {})) child.setAttribute(key, value);
		if (spec.text !== undefined) child.setText(spec.text);
		if (spec.value !== undefined) child.value = spec.value;
		child.parent = this;
		this.children.push(child);
		return child;
	}
	createEl(tag: string, spec: ElementSpec = {}): CorkboardElement { return this.create(tag, spec); }
	createDiv(spec: ElementSpec = {}): CorkboardElement { return this.create('div', spec); }
	createSpan(spec: ElementSpec = {}): CorkboardElement { return this.create('span', spec); }
	/** A range control's own limits, as the page keeps them: words, whatever was written. */
	max = '';
	step = '';
	setText(text: string): void { this.textWrites++; this.textContent = text; }
	setAttribute(key: string, value: string): void {
		this.attributeWrites++;
		this.attributes.set(key, value);
		if (key.startsWith('data-')) this.dataset[key.slice(5)] = value;
	}
	getAttribute(key: string): string | null { return this.attributes.get(key) ?? null; }
	removeAttribute(key: string): void { this.attributeWrites++; this.attributes.delete(key); }
	addClass(...names: string[]): void { for (const name of names) this.classes.add(name); }
	removeClass(...names: string[]): void { for (const name of names) this.classes.delete(name); }
	toggleClass(name: string, on: boolean): void { if (on) this.classes.add(name); else this.classes.delete(name); }
	setCssStyles(styles: Record<string, string>): void {
		this.styleWrites++;
		for (const property of Object.keys(styles)) this.dom.operations.push({ kind: 'style', target: this, property });
		Object.assign(this.styles, styles);
	}
	setCssProps(styles: Record<string, string>): void { this.setCssStyles(styles); }
	/** Where a box stands across the page, for the few places that read it; a test sets what it needs. */
	box: { left: number; width: number } | null = null;
	/**
	 * Every box is one row high, stacked under its siblings, so a list measures as rows of 37; across, it
	 * starts at the page's edge and is as wide as the page unless a test has said where it stands.
	 */
	getBoundingClientRect(): { top: number; height: number; left?: number; width?: number } {
		this.readGeometry('getBoundingClientRect');
		const at = this.parent === null ? 0 : this.parent.children.indexOf(this);
		return { top: Math.max(0, at) * 37, height: 37, left: this.box?.left ?? 0, width: this.box?.width ?? this.dom.width };
	}
	matches(selector: string): boolean {
		// A class or several joined, a tag, or a comma-separated list of either, as the boards ask.
		return selector.split(',').some((part) => {
			const one = part.trim();
			if (!one.startsWith('.')) return this.tag === one;
			return one.slice(1).split('.').every((cls) => this.classes.has(cls));
		});
	}
	querySelector(selector: string): CorkboardElement | null { return this.querySelectorAll(selector)[0] ?? null; }
	querySelectorAll(selector: string): CorkboardElement[] {
		return this.children.flatMap((child) => [
			...(child.matches(selector) ? [child] : []),
			...child.querySelectorAll(selector),
		]);
	}
	closest(selector: string): CorkboardElement | null {
		return this.matches(selector) ? this : this.parent?.closest(selector) ?? null;
	}
	contains(element: CorkboardElement): boolean { return this === element || this.children.some((child) => child.contains(element)); }
	addEventListener(type: string, callback: (event: DomEvent) => void): void {
		this.listeners.set(type, [...this.listeners.get(type) ?? [], callback]);
	}
	removeEventListener(type: string, callback: (event: DomEvent) => void): void {
		this.listeners.set(type, (this.listeners.get(type) ?? []).filter((listener) => listener !== callback));
	}
	dispatch(type: string): void {
		for (const listener of this.listeners.get(type) ?? []) {
			listener({ target: this, preventDefault: () => undefined, stopPropagation: () => undefined });
		}
	}
	/** The app's own press of a button: its click listeners, unless it is disabled. */
	click(): void { if (!this.disabled) this.dispatch('click'); }
	focus(): void { this.doc.activeElement = this; }
	/** Recorded as a scroll of the element, for a test to see what was brought into sight. */
	scrollIntoView(): void { this.dom.operations.push({ kind: 'scroll', target: this, property: 'scrollIntoView' }); }
	blur(): void { if (this.doc.activeElement === this) this.doc.activeElement = this.doc.body; }
	select(): void {}
	/** An event the code under test makes itself, taken by its type: the fake keeps no event objects. */
	dispatchEvent(event: { type: string }): boolean { this.dispatch(event.type); return true; }
	setSelectionRange(): void {}
	remove(): void {
		if (this.parent === null) return;
		this.parent.children.splice(this.parent.children.indexOf(this), 1);
		if (this.doc.activeElement !== null && this.contains(this.doc.activeElement)) this.doc.activeElement = this.doc.body;
		this.parent = null;
	}
	empty(): void { for (const child of [...this.children]) child.remove(); }
	insertBefore(child: CorkboardElement, before: CorkboardElement | null): void {
		child.remove();
		child.parent = this;
		this.children.splice(before === null ? this.children.length : this.children.indexOf(before), 0, child);
	}
}
