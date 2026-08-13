# Terminal compatibility audit

Findings from auditing `pi-forge` 0.6.0 against Pi's actual rendering internals
(`@earendil-works/pi-coding-agent` 0.84.1, `@mariozechner/pi-coding-agent` 0.73.1)
and against the terminals people run Pi in.

Everything below is either verified against Pi's source or computed. Items marked
**FIXED** landed on this branch; the rest are drafted as the next wins, with the
groundwork in `src/`.

---

## 1. Colour: the atmosphere and the theme disagree about the terminal — FIXED (partly)

This is the headline finding, and it answers the "does foot work the same?" question.

Pi resolves the theme's colour depth itself, in `pi-tui`'s `detectCapabilities()`,
and exposes the verdict as `Theme.getColorMode()` → `"truecolor" | "256color"`.
The atmosphere ignores that and re-derives its own answer in `hasTruecolor()`,
from a different set of rules. **The two disagree in a long list of real
terminals**, and when they disagree the header ember and the theme's copper are
literally different colours on screen.

| Environment | Pi's theme renders | Atmosphere renders | |
|---|---|---|---|
| **foot**, local (`TERM=foot`, `COLORTERM=truecolor`) | truecolor | truecolor | ✅ match |
| **foot over SSH** (`COLORTERM` stripped, `TERM=foot` survives) | **256** | **truecolor** | ❌ mismatch |
| **kitty over SSH** (`TERM=xterm-kitty`, no `KITTY_WINDOW_ID`) | **256** | **truecolor** | ❌ mismatch |
| **alacritty over SSH** (`TERM=alacritty`, no `TERM_PROGRAM`) | **256** | **truecolor** | ❌ mismatch |
| **Windows Terminal** (`WT_SESSION`, no `COLORTERM`) | **truecolor** | **256** | ❌ mismatch |
| **JetBrains** (`TERMINAL_EMULATOR=jetbrains-jediterm`) | **truecolor** | **256** | ❌ mismatch |
| **Windows console** (`platform === "win32"`) | **truecolor** | **256** | ❌ mismatch |
| ghostty, iTerm2, VS Code, Konsole, GNOME/VTE, wezterm, Warp | truecolor | truecolor | ✅ match |
| Apple Terminal | 256 | 256 | ✅ match |
| tmux | `COLORTERM` hint only | `COLORTERM` hint only | ✅ match |

So: **foot is fine locally and wrong over SSH**, and it is wrong in the direction
that is hardest to notice — the atmosphere renders *richer* than the theme, so the
header looks right in isolation and subtly clashes with everything Pi draws.

**The fix is to delete the second detector.** `ctx.ui.theme.getColorMode()` is
available on both the old and new packages, and the header factory is handed a
`Theme` directly. Taking the colour depth from Pi means the two can never drift,
including for terminals Pi adds support for later. `src/capabilities.ts` does
this, with env sniffing kept only as the fallback when no `Theme` is in hand
(the working-indicator frames and the title are built outside the header factory).

### 1a. The 256-colour ramp was broken — **FIXED**

Independently of the above, the 256-colour fallback table was wrong. Nearest-match
in CIELAB against the xterm-256 palette:

| # | step | wanted | old → | ΔE² | new → | ΔE² |
|---|---|---|---|---|---|---|
| 0 | cold iron | `#403d38` | 237 `#3a3a3a` | 15 | 237 | 15 |
| 1 | warming graphite | `#5e5244` | 239 `#4e4e4e` | 113 | **240** `#585858` | 110 |
| 2 | deep copper | `#5f321c` | **237 `#3a3a3a`** | **846** | **52** `#5f0000` | 523 |
| 3 | dim copper | `#a0603a` | 131 `#af5f5f` | 425 | **130** `#af5f00` | 634 |
| 4 | copper core | `#d06a32` | 167 `#d75f5f` | 729 | **166** `#d75f00` | **293** |
| 5 | hot copper | `#f0975f` | 209 `#ff875f` | 202 | **215** `#ffaf5f` | 174 |
| 6 | white-hot | `#ffdcae` | 223 `#ffd7af` | 13 | 223 | 13 |

Two real defects:

- **Step 2 mapped to 237 — the exact same gray as step 0.** Two of the seven
  temperature steps were indistinguishable, so in every 256-colour terminal the
  ramp read gray → gray → gray → dull red instead of iron → graphite → copper.
- **Steps 3 and 4 landed on 131/167, which are salmon/pink**, not copper. Step 4
  is the theme's `accent` (`#d06a32`) — the single most-used colour in the theme
  was rendering pink for everyone on Apple Terminal or any SSH session with
  `COLORTERM` stripped.

The new table is monotonic in lightness apart from the deliberate 1→2 dip the
truecolor ramp also has, and all seven entries are distinct.

### 1b. Missing tiers — drafted

`NO_COLOR`, `FORCE_COLOR`, `TERM=dumb`, and non-TTY output are all unhandled: the
extension emits SGR unconditionally. And there is no 16-colour tier, so
`TERM=linux` (the Linux VT), bare `TERM=xterm`, `vt100`, and `ansi` receive
256-colour SGR they cannot parse — the escapes are dropped and the entire
temperature system collapses to default foreground.

`src/capabilities.ts` adds `truecolor | ansi256 | ansi16 | none` with a verified
16-colour ramp, honours `NO_COLOR`/`FORCE_COLOR`, and adds `PI_FORGE_COLOR` as an
explicit override.

---

## 2. The spinner jitters on ambiguous-width terminals — drafted

The working-indicator ramp is `· ◇ ◆ ✦`. Their East Asian Width classes:

| glyph | code point | EAW class | narrow | ambiguous-as-wide |
|---|---|---|---|---|
| `·` | U+00B7 | **Ambiguous** | 1 | **2** |
| `◇` | U+25C7 | **Ambiguous** | 1 | **2** |
| `◆` | U+25C6 | **Ambiguous** | 1 | **2** |
| `✦` | U+2726 | Neutral | 1 | 1 |

Pi measures all four as 1 column (`get-east-asian-width` treats Ambiguous as
narrow). On a terminal configured for ambiguous-as-wide — common for CJK users,
and an option in iTerm2, xterm (`-cjk_width`), and foot
(`tweak.grapheme-width-method`) — three of the four render two cells wide and one
renders one cell. **The spinner changes width mid-animation while Pi believes it
is constant**, so the row jitters and the layout drifts.

The fix costs nothing visually: pick a ramp that is uniform in width class.
`∙ ▪ ✧ ✦` (U+2219, U+25AA, U+2727, U+2726) are **all Neutral**, so they are one
cell in every terminal, and they read as the same faint-dot → solid → spark →
white-hot progression. The title anchor `⚒` (U+2692) is already Neutral and can
stay.

---

## 3. `clipAnsi` counts the wrong thing — drafted

`clipAnsi()` counts JavaScript string units, not terminal columns. It is wrong in
both directions:

- a CJK character counts 1 but occupies 2 → the header **overflows and soft-wraps**,
  shifting every line below it;
- an astral character (emoji) counts 2 but occupies 1–2 → premature truncation,
  and it can be cut between surrogates, emitting a lone surrogate.

This is reachable through ordinary use: the header prints `cwd` and the session
name, both arbitrary user strings. A project directory with a CJK or emoji name
breaks the header frame.

`src/text.ts` replaces it with `displayWidth`/`clipToWidth` implementing the EAW
rules Pi's own TUI uses, with opt-in ambiguous-as-wide, plus `sanitizeTitle` —
see §5.

---

## 4. Unicode is assumed — drafted

The mark is drawn from `█ ▌ ─`, the ramp from `· ◇ ◆ ✦`, the title from `⚒`. There
is no check that the terminal can render any of it. In a `LANG=C` / unset-locale
environment — containers, cron, CI, and SSH sessions that do not forward locale —
every one of those becomes mojibake.

`src/capabilities.ts` detects UTF-8 from `LC_ALL`/`LC_CTYPE`/`LANG`, treats
self-identifying terminals (`WT_SESSION`, `KITTY_WINDOW_ID`, `TERM_PROGRAM`, …) as
UTF-8 regardless of locale so the common unset-`LANG`-over-SSH case is not
over-degraded, and exposes an `ascii` tier. Because the mark is generated from
`glyphs.block` / `glyphs.halfBlock` / `glyphs.rule`, the ASCII fallback
(`#`, `|`, `-`) is a substitution, not a second code path.

---

## 5. The terminal title — drafted

Three separate issues.

**Untrusted text goes into an OSC sequence unescaped.** `forgeTitle()` interpolates
the session name and `cwd` basename straight into `\x1b]0;…\x07`. A `\x07` or
`\x1b` in either — a session name is user-supplied, and directory names can contain
anything — terminates the sequence early and dumps the rest onto the screen as
literal text. `sanitizeTitle()` in `src/text.ts` strips `\x00-\x1f` and `\x7f`.

**The animation rate is high for what it costs.** `startTitleSpinner` writes an OSC
title every `intervalMs * 2` — 140–240 ms, so 4–7 writes/second, for the whole
duration of every turn. That is fine locally and expensive elsewhere: tmux
re-renders its status bar on each pane-title change, GNOME/KDE taskbars get a
title-change event per frame, and over SSH it is a continuous trickle of writes.
Worth throttling, and worth deduping identical titles (currently a repeated frame
still writes).

**Some terminals should not get an animated title at all.** GNU `screen` surfaces
the OSC title as the window name in its status line, so animating it strobes the
status bar. `TERM=linux` and `vt*` have no window title. Neither is special-cased.
`detectTitle()` in `src/capabilities.ts` handles all three, plus `PI_FORGE_TITLE=off|static`.

---

## 6. The theme gate misses several ways of selecting a theme — drafted

`getActiveTheme()` walks `.pi/settings.json` files and string-compares `theme`
against `"forge"`. Pi resolves the active theme in ways this cannot see:

- **`auto` themes.** Pi supports `"light/dark"` as a theme setting
  (`parseAutoThemeSetting`). Anyone with `"theme": "light/forge"` — forge as their
  dark theme — has `getActiveTheme()` return `"light/forge"`, which never equals
  `"forge"`. **The extension silently never activates for them**, and there is no
  way to tell why.
- **The `--theme` CLI flag**, which is not in any settings file.
- **Runtime theme switches**, since the gate runs once at module load.

`ctx.ui.theme.name` is the resolved active theme name and is available on both
package versions. Reading it in `session_start` fixes all three.

Two smaller things in the same area:

- The gate `return`s before `pi.registerCommand`, so when it is wrong
  `/forge-atmosphere` **does not exist** — there is no way to turn the atmosphere
  on, and no way to ask why it is off. The command should register unconditionally.
- `agentAborted()` scans every message in the agent run for a failed
  `stopReason`. Once a turn errors and retries, the error hiss plays for the rest
  of the run. Checking the last assistant message only is both cheaper and correct.

---

## 7. Theme completeness and contrast — FIXED

**Two colour keys were missing** against Pi 0.84's theme schema (53 keys; forge
defined 51), so both fell back to Pi's built-in dark theme and rendered
off-palette:

- `thinkingMax` — the theme covered `off` → `xhigh` but not `max`, even though the
  extension's `HEAT_PROFILES` already has a `max` entry. Now `whiteHot`, matching
  that profile's ceiling of 6.
- `scrollbarThumb` — now `dimmer`.

**Contrast**, computed for all 45 foreground roles against the background each is
actually drawn on:

- `thinkingLow` (`wheatDeep` `#715b34`) was **2.88:1** — the only text role below
  the 3:1 UI-component threshold. Lifted to `#87703f` → **3.91:1**.
- `borderMuted` `#1a1e22` was 1.11:1 *and* blue-dominant (R26 G30 B34), the one
  surface still on the cool axis after 0.4.0 warmed the neutrals. It is also
  `mdCodeBlockBorder`, so fenced code blocks had no visible frame. Now `#2c2724` →
  1.26:1, warm, and in the same family as `border` (1.17:1).

Everything else clears its threshold: 36 of 45 roles at AA (≥4.5:1), the rest
decorative hairlines by design (`mdHr` 1.74:1, `border` 1.17:1).

---

## 8. Packaging: the peer dependency points at a deprecated package — drafted

`@mariozechner/pi-coding-agent` is **deprecated** ("please use
`@earendil-works/pi-coding-agent` going forward") and frozen at 0.73.1; current Pi
is `@earendil-works/pi-coding-agent` 0.84.1. `peerDependencies` still names only
the old scope.

Runtime is unaffected — every import in the extension is `import type`, which is
erased before jiti ever sees it — but the peer dependency is unsatisfiable for
anyone on current Pi, and the package cannot be typechecked against the Pi they
actually run.

The extension API is a clean superset across the two versions (0.84 adds
`project_trust`, `session_info_changed`, `agent_settled`, `registerProvider`,
`registerMarkdownTransformer`; nothing this package uses was removed or changed),
so moving the type imports to the new scope and declaring both scopes as optional
peers is safe.

Worth picking up while there: **`session_info_changed`** (0.84) fires on session
rename. The title is currently only recomputed as a side effect of animation, so
after a rename it stays stale until the next turn.

---

## Overrides

Recognised by `src/capabilities.ts`, all optional:

| variable | values | |
|---|---|---|
| `PI_FORGE_COLOR` | `truecolor` `256` `16` `none` | force colour depth |
| `PI_FORGE_UNICODE` | `unicode` `ascii` | force glyph repertoire |
| `PI_FORGE_AMBIGUOUS` | `wide` `narrow` | ambiguous-width policy |
| `PI_FORGE_MOTION` | `full` `reduced` `off` | animation budget |
| `PI_FORGE_TITLE` | `off` `static` | terminal title behaviour |

Standard variables honoured: `NO_COLOR`, `FORCE_COLOR`, `TERM=dumb`, `CI`.
