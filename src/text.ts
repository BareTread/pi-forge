/**
 * Display-width-aware text measurement and clipping.
 *
 * Pi hands header components a `width` in terminal *columns* and expects each
 * returned line to fit. Counting JavaScript string units instead of columns
 * gets this wrong twice over: a surrogate pair counts as 2 when it occupies 1
 * or 2 cells, and a CJK character counts as 1 when it occupies 2. Either way
 * the header overflows, the terminal soft-wraps, and every line below it
 * shifts — the one failure mode that visibly breaks the whole frame.
 *
 * `displayWidth` implements the East Asian Width rules Pi's own TUI uses, plus
 * an opt-in Ambiguous-as-wide mode for terminals configured that way.
 */

/** East Asian Wide + Fullwidth ranges — always two cells. */
const WIDE_RANGES: ReadonlyArray<readonly [number, number]> = [
	[0x1100, 0x115f],
	[0x2e80, 0x303e],
	[0x3041, 0x33ff],
	[0x3400, 0x4dbf],
	[0x4e00, 0x9fff],
	[0xa000, 0xa4cf],
	[0xa960, 0xa97f],
	[0xac00, 0xd7a3],
	[0xf900, 0xfaff],
	[0xfe10, 0xfe19],
	[0xfe30, 0xfe6f],
	[0xff00, 0xff60],
	[0xffe0, 0xffe6],
	[0x1b000, 0x1b001],
	[0x1f200, 0x1f251],
	[0x1f300, 0x1f9ff],
	[0x20000, 0x2fffd],
	[0x30000, 0x3fffd],
];

/**
 * East Asian Ambiguous ranges, restricted to the blocks a terminal UI actually
 * draws from: Latin-1 punctuation, Greek (π), arrows, math operators, box
 * drawing, block elements, and geometric shapes.
 */
const AMBIGUOUS_RANGES: ReadonlyArray<readonly [number, number]> = [
	[0x00a1, 0x00a1],
	[0x00a4, 0x00a4],
	[0x00a7, 0x00a8],
	[0x00aa, 0x00aa],
	[0x00ad, 0x00ae],
	[0x00b0, 0x00b4],
	[0x00b6, 0x00ba],
	[0x00bc, 0x00bf],
	[0x00c6, 0x00c6],
	[0x00d0, 0x00d0],
	[0x00d7, 0x00d8],
	[0x00de, 0x00e1],
	[0x00e6, 0x00e6],
	[0x00e8, 0x00ea],
	[0x00ec, 0x00ed],
	[0x00f0, 0x00f0],
	[0x00f2, 0x00f3],
	[0x00f7, 0x00fa],
	[0x00fc, 0x00fc],
	[0x00fe, 0x00fe],
	[0x0391, 0x03c9],
	[0x0401, 0x0451],
	[0x2010, 0x2027],
	[0x2030, 0x205e],
	[0x2074, 0x208e],
	[0x2100, 0x2189],
	[0x2190, 0x2199],
	[0x21d2, 0x21d4],
	[0x2200, 0x22ff],
	[0x2312, 0x2312],
	[0x2460, 0x24ff],
	[0x2500, 0x254b],
	[0x2550, 0x2573],
	[0x2580, 0x258f],
	[0x2592, 0x2595],
	[0x25a0, 0x25a1],
	[0x25a3, 0x25a9],
	[0x25b2, 0x25b3],
	[0x25b6, 0x25b7],
	[0x25bc, 0x25bd],
	[0x25c0, 0x25c1],
	[0x25c6, 0x25c8],
	[0x25cb, 0x25cb],
	[0x25ce, 0x25d1],
	[0x25e2, 0x25e5],
	[0x25ef, 0x25ef],
	[0x2605, 0x2606],
	[0x2609, 0x2609],
	[0x260e, 0x260f],
	[0x2614, 0x2615],
	[0x261c, 0x261c],
	[0x261e, 0x261e],
	[0x2640, 0x2640],
	[0x2642, 0x2642],
	[0x2660, 0x266f],
];

/** Zero-width: combining marks, joiners, variation selectors. */
const ZERO_WIDTH_RANGES: ReadonlyArray<readonly [number, number]> = [
	[0x0300, 0x036f],
	[0x0483, 0x0489],
	[0x0591, 0x05bd],
	[0x0610, 0x061a],
	[0x064b, 0x065f],
	[0x0670, 0x0670],
	[0x06d6, 0x06dc],
	[0x0e31, 0x0e31],
	[0x0e34, 0x0e3a],
	[0x0e47, 0x0e4e],
	[0x200b, 0x200f],
	[0x2028, 0x202e],
	[0x20d0, 0x20f0],
	[0xfe00, 0xfe0f],
	[0xfe20, 0xfe2f],
	[0xfeff, 0xfeff],
	[0x1f3fb, 0x1f3ff],
	[0xe0100, 0xe01ef],
];

function inRanges(cp: number, ranges: ReadonlyArray<readonly [number, number]>): boolean {
	let lo = 0;
	let hi = ranges.length - 1;
	while (lo <= hi) {
		const mid = (lo + hi) >> 1;
		const [start, end] = ranges[mid];
		if (cp < start) hi = mid - 1;
		else if (cp > end) lo = mid + 1;
		else return true;
	}
	return false;
}

export interface WidthOptions {
	/** Render East Asian Ambiguous characters as two cells. */
	ambiguousWide?: boolean;
}

/** Terminal columns occupied by a single code point. */
export function codePointWidth(cp: number, options: WidthOptions = {}): number {
	if (cp === 0x200d) return 0; // zero-width joiner
	if (cp < 0x20 || (cp >= 0x7f && cp < 0xa0)) return 0; // control characters
	if (inRanges(cp, ZERO_WIDTH_RANGES)) return 0;
	if (inRanges(cp, WIDE_RANGES)) return 2;
	if (options.ambiguousWide && inRanges(cp, AMBIGUOUS_RANGES)) return 2;
	return 1;
}

const ANSI_PATTERN = /^\x1b(?:\[[0-?]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\)|[@-Z\\-_])/;

/** Length of the escape sequence starting at `index`, or 0 if there is none. */
function ansiLengthAt(text: string, index: number): number {
	if (text[index] !== "\x1b") return 0;
	const match = ANSI_PATTERN.exec(text.slice(index));
	return match ? match[0].length : 0;
}

/** Terminal columns occupied by `text`, ignoring ANSI escape sequences. */
export function displayWidth(text: string, options: WidthOptions = {}): number {
	let width = 0;
	let i = 0;
	while (i < text.length) {
		const skip = ansiLengthAt(text, i);
		if (skip > 0) {
			i += skip;
			continue;
		}
		const cp = text.codePointAt(i);
		if (cp === undefined) break;
		width += codePointWidth(cp, options);
		i += cp > 0xffff ? 2 : 1;
	}
	return width;
}

/**
 * Truncate `text` to `maxWidth` terminal columns, preserving every ANSI escape
 * sequence so colour state (and the trailing reset) survives the cut.
 *
 * A double-width character that would straddle the boundary is dropped rather
 * than half-drawn — terminals disagree about what a clipped wide cell looks
 * like, and none of the answers are good.
 */
export function clipToWidth(text: string, maxWidth: number, options: WidthOptions = {}): string {
	if (maxWidth <= 0) {
		// Keep the escapes so the caller's colour state stays balanced.
		let escapes = "";
		let i = 0;
		while (i < text.length) {
			const skip = ansiLengthAt(text, i);
			if (skip > 0) {
				escapes += text.slice(i, i + skip);
				i += skip;
			} else {
				i += 1;
			}
		}
		return escapes;
	}

	let used = 0;
	let out = "";
	let i = 0;
	while (i < text.length) {
		const skip = ansiLengthAt(text, i);
		if (skip > 0) {
			out += text.slice(i, i + skip);
			i += skip;
			continue;
		}
		const cp = text.codePointAt(i);
		if (cp === undefined) break;
		const size = cp > 0xffff ? 2 : 1;
		const cellWidth = codePointWidth(cp, options);
		if (used + cellWidth > maxWidth) {
			// Skip the character but keep scanning for escapes, so a reset that
			// lives past the cut still lands in the output.
			i += size;
			continue;
		}
		out += text.slice(i, i + size);
		used += cellWidth;
		i += size;
	}
	return out;
}

/** Pad `text` with spaces to `width` terminal columns. Never truncates. */
export function padToWidth(text: string, width: number, options: WidthOptions = {}): string {
	const gap = width - displayWidth(text, options);
	return gap > 0 ? text + " ".repeat(gap) : text;
}

/**
 * Strip control characters that would terminate or corrupt an OSC sequence.
 *
 * The terminal title is built from the session name and the working directory,
 * both of which are arbitrary strings. A BEL or ESC in either one ends the OSC
 * early and dumps the remainder onto the screen as literal text.
 */
export function sanitizeTitle(text: string): string {
	// biome-ignore lint/suspicious/noControlCharactersInRegex: stripping control characters is the point
	return text.replace(/[\x00-\x1f\x7f]/g, "").trim();
}
