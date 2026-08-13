/**
 * Terminal capability detection for the Forge atmosphere.
 *
 * The atmosphere writes raw escape sequences into surfaces Pi renders for it
 * (working-indicator frames, header lines, the OSC title). Pi cannot colour
 * those for us, so we have to know exactly what the terminal underneath can do
 * — and, critically, we have to reach the *same* answer Pi reached for the
 * theme. A header that renders 24-bit copper while the theme renders 256-colour
 * copper is worse than either one alone.
 *
 * So colour depth is resolved from Pi's own `Theme.getColorMode()` whenever a
 * Theme is in hand, and only falls back to environment sniffing when it is not.
 * Everything else (Unicode coverage, ambiguous-width policy, motion, title
 * animation) has no Pi-side equivalent and is detected here.
 *
 * Every axis has an explicit `PI_FORGE_*` override, because no amount of
 * sniffing beats a user who knows their terminal.
 */

/** Colour depth the atmosphere will render at. */
export type ColorTier = "truecolor" | "ansi256" | "ansi16" | "none";

/** Glyph repertoire the atmosphere will draw with. */
export type GlyphTier = "unicode" | "ascii";

/**
 * How much the atmosphere is allowed to move.
 * - `full`: ignition, animated ember, animated title.
 * - `reduced`: no ignition sequence, single-frame ember, static title.
 * - `off`: no ignition, no ember frames at all, static title.
 */
export type MotionTier = "full" | "reduced" | "off";

export interface Capabilities {
	color: ColorTier;
	glyphs: GlyphTier;
	motion: MotionTier;
	/**
	 * Whether the terminal renders East-Asian *Ambiguous* characters two cells
	 * wide. The ember ramp deliberately avoids Ambiguous glyphs entirely, but the
	 * header's block mark and `·` separators are Ambiguous, so clipping has to
	 * know.
	 */
	ambiguousWide: boolean;
	/** Whether to write the terminal title at all. */
	title: boolean;
	/** Whether the title may animate, as opposed to being set once per state. */
	animateTitle: boolean;
	/** Human-readable reason for each decision, for `/forge-atmosphere doctor`. */
	why: Record<keyof Omit<Capabilities, "why">, string>;
}

export interface DetectOptions {
	env?: NodeJS.ProcessEnv;
	/**
	 * Pi's resolved colour mode for the active theme (`Theme.getColorMode()`).
	 * When present this is authoritative for truecolor-vs-256, so the atmosphere
	 * and the theme can never disagree.
	 */
	themeColorMode?: "truecolor" | "256color";
	/** Whether stdout is a TTY. Defaults to `process.stdout.isTTY`. */
	isTTY?: boolean;
	/** Platform, for Windows-console special cases. Defaults to `process.platform`. */
	platform?: NodeJS.Platform;
}

/**
 * TERM names that are 256-colour capable without saying "256" in the name.
 * Anything not on this list and without a `256`/`direct`/`truecolor` marker is
 * assumed to be an 8/16-colour terminal (`linux`, `xterm`, `vt100`, `ansi`, …),
 * where 256-colour SGR is simply dropped and the whole ramp collapses.
 */
const TERM_256_NAMES = [
	"alacritty",
	"contour",
	"foot",
	"ghostty",
	"kitty",
	"konsole",
	"mintty",
	"rio",
	"st",
	"terminator",
	"termite",
	"wezterm",
	"xterm-kitty",
];

/** Locale prefixes whose users conventionally run ambiguous-width-as-wide fonts. */
const CJK_LOCALES = ["ja", "ko", "zh"];

function normalize(value: string | undefined): string {
	return value?.trim().toLowerCase() ?? "";
}

/** no-color.org: any non-empty value disables colour. */
function noColorRequested(env: NodeJS.ProcessEnv): boolean {
	return typeof env.NO_COLOR === "string" && env.NO_COLOR !== "";
}

function forceColorTier(env: NodeJS.ProcessEnv): ColorTier | undefined {
	const raw = normalize(env.FORCE_COLOR);
	if (raw === "") return undefined;
	if (raw === "0" || raw === "false") return "none";
	if (raw === "1" || raw === "true") return "ansi16";
	if (raw === "2") return "ansi256";
	if (raw === "3") return "truecolor";
	return undefined;
}

function overrideColorTier(env: NodeJS.ProcessEnv): ColorTier | undefined {
	switch (normalize(env.PI_FORGE_COLOR)) {
		case "truecolor":
		case "24bit":
			return "truecolor";
		case "256":
		case "ansi256":
			return "ansi256";
		case "16":
		case "ansi16":
			return "ansi16";
		case "none":
		case "off":
			return "none";
		default:
			return undefined;
	}
}

/**
 * Environment-only colour detection. Deliberately mirrors the terminal list Pi
 * itself uses so the fallback path lands on the same answer Pi would.
 */
function detectColorFromEnv(env: NodeJS.ProcessEnv, platform: NodeJS.Platform): ColorTier {
	const term = normalize(env.TERM);
	const colorTerm = normalize(env.COLORTERM);
	const termProgram = normalize(env.TERM_PROGRAM);
	const terminalEmulator = normalize(env.TERMINAL_EMULATOR);

	if (colorTerm === "truecolor" || colorTerm === "24bit") return "truecolor";
	if (term.includes("direct")) return "truecolor";

	// Terminals that are truecolor-capable but routinely ship without COLORTERM.
	// Windows Terminal and JetBrains are the two that bit us in practice.
	if (env.WT_SESSION || env.KITTY_WINDOW_ID || env.WEZTERM_PANE || env.GHOSTTY_RESOURCES_DIR) return "truecolor";
	if (env.ITERM_SESSION_ID || env.WARP_SESSION_ID) return "truecolor";
	if (termProgram === "vscode" || termProgram === "wezterm" || termProgram === "ghostty") return "truecolor";
	if (termProgram === "kitty" || termProgram === "warpterminal" || termProgram === "alacritty") return "truecolor";
	if (terminalEmulator === "jetbrains-jediterm") return "truecolor";
	if (platform === "win32") return "truecolor";

	if (term.includes("256")) return "ansi256";
	if (TERM_256_NAMES.some((name) => term === name || term.startsWith(`${name}-`) || term.startsWith(`${name}+`))) {
		return "ansi256";
	}
	// Apple Terminal is 256-colour only and says so via neither TERM nor COLORTERM.
	if (termProgram === "apple_terminal") return "ansi256";

	// Everything else — `linux`, bare `xterm`, `vt100`, `screen`, `ansi` — gets
	// the 16-colour ramp, which those terminals can actually render.
	return "ansi16";
}

function detectColor(
	env: NodeJS.ProcessEnv,
	platform: NodeJS.Platform,
	isTTY: boolean,
	themeColorMode: DetectOptions["themeColorMode"],
): { tier: ColorTier; why: string } {
	const override = overrideColorTier(env);
	if (override) return { tier: override, why: "PI_FORGE_COLOR override" };

	const forced = forceColorTier(env);
	if (forced) return { tier: forced, why: "FORCE_COLOR override" };

	if (noColorRequested(env)) return { tier: "none", why: "NO_COLOR is set" };
	if (normalize(env.TERM) === "dumb") return { tier: "none", why: "TERM=dumb" };
	if (!isTTY) return { tier: "none", why: "stdout is not a TTY" };

	const fromEnv = detectColorFromEnv(env, platform);

	// Pi's Theme is authoritative on truecolor-vs-256: matching it exactly is
	// what keeps the header ember and the theme's copper the same copper. It has
	// no opinion below 256, so a 16-colour verdict from the environment still
	// wins — Pi would emit unusable 256-colour SGR there either way.
	if (themeColorMode === "truecolor") return { tier: "truecolor", why: "Pi theme color mode is truecolor" };
	if (themeColorMode === "256color") {
		if (fromEnv === "ansi16" || fromEnv === "none") {
			return { tier: "ansi16", why: "Pi theme is 256-color but TERM only advertises 16" };
		}
		return { tier: "ansi256", why: "Pi theme color mode is 256color" };
	}

	return { tier: fromEnv, why: `detected from TERM/COLORTERM (${normalize(env.TERM) || "unset"})` };
}

function detectGlyphs(env: NodeJS.ProcessEnv, platform: NodeJS.Platform): { tier: GlyphTier; why: string } {
	const override = normalize(env.PI_FORGE_UNICODE);
	if (override === "ascii") return { tier: "ascii", why: "PI_FORGE_UNICODE=ascii" };
	if (override === "unicode") return { tier: "unicode", why: "PI_FORGE_UNICODE=unicode" };

	if (normalize(env.TERM) === "dumb") return { tier: "ascii", why: "TERM=dumb" };

	const locale = normalize(env.LC_ALL) || normalize(env.LC_CTYPE) || normalize(env.LANG);
	if (/utf-?8/.test(locale)) return { tier: "unicode", why: `locale ${locale} is UTF-8` };

	// Windows consoles and every terminal that identifies itself by name are
	// UTF-8 regardless of what the POSIX locale variables say — an unset LANG
	// over SSH is the common case, not a signal.
	if (platform === "win32") return { tier: "unicode", why: "Windows console" };
	if (env.WT_SESSION || env.KITTY_WINDOW_ID || env.WEZTERM_PANE || env.GHOSTTY_RESOURCES_DIR) {
		return { tier: "unicode", why: "known UTF-8 terminal" };
	}
	if (env.ITERM_SESSION_ID || env.WARP_SESSION_ID || normalize(env.TERM_PROGRAM)) {
		return { tier: "unicode", why: "known UTF-8 terminal" };
	}
	if (TERM_256_NAMES.some((name) => normalize(env.TERM).startsWith(name))) {
		return { tier: "unicode", why: "known UTF-8 terminal" };
	}

	// A bare `LANG=C`/`POSIX`/unset environment is the container and cron case,
	// where block glyphs come out as mojibake.
	return { tier: "ascii", why: `no UTF-8 locale (${locale || "unset"})` };
}

function detectAmbiguousWide(env: NodeJS.ProcessEnv): { wide: boolean; why: string } {
	const override = normalize(env.PI_FORGE_AMBIGUOUS);
	if (override === "wide") return { wide: true, why: "PI_FORGE_AMBIGUOUS=wide" };
	if (override === "narrow") return { wide: false, why: "PI_FORGE_AMBIGUOUS=narrow" };

	const locale = normalize(env.LC_ALL) || normalize(env.LC_CTYPE) || normalize(env.LANG);
	if (CJK_LOCALES.some((prefix) => locale.startsWith(prefix))) {
		return { wide: true, why: `CJK locale ${locale}` };
	}
	return { wide: false, why: "default (matches Pi's own width model)" };
}

function detectMotion(env: NodeJS.ProcessEnv, color: ColorTier, isTTY: boolean): { tier: MotionTier; why: string } {
	const override = normalize(env.PI_FORGE_MOTION);
	if (override === "off" || override === "none") return { tier: "off", why: "PI_FORGE_MOTION=off" };
	if (override === "reduced") return { tier: "reduced", why: "PI_FORGE_MOTION=reduced" };
	if (override === "full") return { tier: "full", why: "PI_FORGE_MOTION=full" };

	if (!isTTY) return { tier: "off", why: "stdout is not a TTY" };
	if (normalize(env.TERM) === "dumb") return { tier: "off", why: "TERM=dumb" };
	if (color === "none") return { tier: "reduced", why: "colour is disabled" };
	// Repainting a frame every ~90ms over a high-latency link is worse than a
	// still image, and CI logs do not want 14 frames per spinner cycle.
	if (env.CI) return { tier: "reduced", why: "CI environment" };
	if (env.SSH_CONNECTION && !env.TMUX) return { tier: "reduced", why: "remote SSH session" };
	return { tier: "full", why: "local interactive terminal" };
}

function detectTitle(
	env: NodeJS.ProcessEnv,
	motion: MotionTier,
	isTTY: boolean,
): { title: boolean; animate: boolean; titleWhy: string; animateWhy: string } {
	const override = normalize(env.PI_FORGE_TITLE);
	if (override === "off" || override === "none") {
		return { title: false, animate: false, titleWhy: "PI_FORGE_TITLE=off", animateWhy: "title is off" };
	}

	const term = normalize(env.TERM);
	if (!isTTY) return { title: false, animate: false, titleWhy: "stdout is not a TTY", animateWhy: "title is off" };
	if (term === "dumb") return { title: false, animate: false, titleWhy: "TERM=dumb", animateWhy: "title is off" };
	if (term.startsWith("linux") || term.startsWith("vt")) {
		return { title: false, animate: false, titleWhy: `${term} has no window title`, animateWhy: "title is off" };
	}

	const staticOnly = override === "static";
	if (staticOnly) return { title: true, animate: false, titleWhy: "enabled", animateWhy: "PI_FORGE_TITLE=static" };

	// GNU screen surfaces the OSC title as the *window name* in its status line.
	// Animating it turns the status bar into a strobe, so screen gets a title
	// but never a moving one.
	if (term.startsWith("screen") && !env.TMUX) {
		return { title: true, animate: false, titleWhy: "enabled", animateWhy: "GNU screen renders the title in its status line" };
	}
	if (motion !== "full") {
		return { title: true, animate: false, titleWhy: "enabled", animateWhy: `motion is ${motion}` };
	}
	return { title: true, animate: true, titleWhy: "enabled", animateWhy: "motion is full" };
}

export function detectCapabilities(options: DetectOptions = {}): Capabilities {
	const env = options.env ?? process.env;
	const platform = options.platform ?? process.platform;
	const isTTY = options.isTTY ?? Boolean(process.stdout.isTTY);

	const color = detectColor(env, platform, isTTY, options.themeColorMode);
	const glyphs = detectGlyphs(env, platform);
	const ambiguous = detectAmbiguousWide(env);
	const motion = detectMotion(env, color.tier, isTTY);
	const title = detectTitle(env, motion.tier, isTTY);

	return {
		color: color.tier,
		glyphs: glyphs.tier,
		motion: motion.tier,
		ambiguousWide: ambiguous.wide,
		title: title.title,
		animateTitle: title.animate,
		why: {
			color: color.why,
			glyphs: glyphs.why,
			motion: motion.why,
			ambiguousWide: ambiguous.why,
			title: title.titleWhy,
			animateTitle: title.animateWhy,
		},
	};
}
