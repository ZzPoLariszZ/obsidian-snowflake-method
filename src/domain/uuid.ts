/**
 * What an identifier is drawn from: the device's own generator, as much of
 * it as the device has. Both members are optional because both are missing
 * somewhere: `randomUUID` arrived with Chromium 92 and Safari 15.4, so an
 * older phone, tablet or desktop shell has `crypto` without it, and a test
 * or a worker may have no `crypto` at all.
 */
export interface UuidSource {
	randomUUID?: () => string;
	getRandomValues?: (bytes: Uint8Array<ArrayBuffer>) => unknown;
}

/** The device's generator, or nothing where the device has none. */
function deviceSource(): UuidSource | undefined {
	return typeof crypto === 'undefined' ? undefined : crypto;
}

/**
 * A random identifier in the standard's fourth version, such as
 * `3b241101-e2bb-4255-8caf-4136c566a962`.
 *
 * The device's own call where it has one. Where it has not, the same shape
 * is built here from sixteen random bytes, so an identifier minted on an
 * old device reads like any other and nothing downstream has to tell them
 * apart. Calling `crypto.randomUUID()` outright threw on those devices, and
 * since the writing sessions and the history both mint one while the
 * dashboard opens, the dashboard never opened there.
 *
 * The bytes come from `getRandomValues`, which every device the app runs on
 * has. `Math.random` is the last resort and is only reached with no `crypto`
 * at all: these identifiers name records, they guard nothing.
 */
export function randomUuid(source: UuidSource | undefined = deviceSource()): string {
	if (typeof source?.randomUUID === 'function') return source.randomUUID();
	const bytes = new Uint8Array(16);
	if (typeof source?.getRandomValues === 'function') {
		source.getRandomValues(bytes);
	} else {
		for (let at = 0; at < bytes.length; at += 1) {
			bytes[at] = Math.floor(Math.random() * 256);
		}
	}
	// The two marks the standard asks of a random identifier: its version in
	// the seventh byte's high half, its variant in the ninth byte's top bits.
	bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
	bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
	const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
	return [
		hex.slice(0, 8),
		hex.slice(8, 12),
		hex.slice(12, 16),
		hex.slice(16, 20),
		hex.slice(20),
	].join('-');
}
