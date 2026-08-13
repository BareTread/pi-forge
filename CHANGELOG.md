# Changelog

## Unreleased

Terminal compatibility audit — see [TERMINALS.md](TERMINALS.md) for the full findings.

Fixed:

- **Repair the 256-colour ember ramp.** Step 2 (deep copper) mapped to xterm-256 entry 237 — the exact same gray as step 0 (cold iron) — collapsing two of the seven temperature steps, and steps 3/4 mapped to the 131/167 salmons rather than copper. Step 4 is the theme's `accent`, so the theme's primary colour rendered pink in every 256-colour terminal (Apple Terminal, and any SSH session where `COLORTERM` is stripped). The new table is CIELAB-nearest, hand-corrected for distinctness and hue family.
- **Add the two theme keys missing against Pi's schema.** `thinkingMax` (now `whiteHot`, matching the `max` heat profile's ceiling) and `scrollbarThumb` (now `dimmer`) were both falling back to Pi's built-in dark theme and rendering off-palette.
- **Lift `thinkingLow` to a legible contrast.** `wheatDeep` `#715b34` was 2.88:1 on the body background — the only text role below the 3:1 threshold. Now `#87703f` (3.91:1).
- **Warm and lift `borderMuted`.** `#1a1e22` was 1.11:1 and blue-dominant, the last surface still on the cool axis after 0.4.0 warmed the neutrals; as `mdCodeBlockBorder` it also left fenced code blocks with no visible frame. Now `#2c2724`.

Groundwork (not yet wired into the extension):

- `src/capabilities.ts` — terminal capability detection across colour depth (`truecolor`/`ansi256`/`ansi16`/`none`), Unicode coverage, ambiguous-width policy, motion budget, and title behaviour. Honours `NO_COLOR`, `FORCE_COLOR`, `TERM=dumb`, `CI`, and adds `PI_FORGE_*` overrides.
- `src/text.ts` — display-width-aware measurement and clipping (replacing `clipAnsi`, which counts string units rather than terminal columns) and `sanitizeTitle` for OSC-safe title text.

## 0.6.0

- Scale the heat-track ember ramp ceiling and cool rate with the session's thinking level (via `thinking_level_select` / `getThinkingLevel`).
- Add an error-hiss title-only beat on turn-level failure (error/aborted) — no widget, no layout claim.
- Detect COLORTERM/TERM and fall back to nearest xterm-256 for the ember ramp so truecolor colors stay correct in 256-color terminals.
- Document the SSH washed-out-colors fix (`export COLORTERM=truecolor`) in the README.

## 0.5.0

- Resolve the terminal title through a two-beat quench on agent end before settling at clean rest.
- Move syntax numbers from error-red hot iron to their own white-hot peak.
- Move Markdown links from wheat to cool steel.
- Rename the header tagline to `heat · hammer · hold`, naming the motion curve.

## 0.4.1

- Replace the package gallery demo with the new npm-hosted MP4 preview and generated PNG fallback.
- Point `pi.video` and `pi.image` at versioned npm asset URLs so the Pi package catalog can load the same assets published with the package.

## 0.4.0

- **Unify all motion under one temperature system**: a single 7-step ramp (cold iron → graphite → deep copper → dim → core → hot → white-hot) now drives every animated surface, so the header, working ember, and title pulse read as one material responding to one fire.
- **Ignition header**: on session start the π maker's-mark heats from cold graphite up through copper, overshoots to a white-hot strike, and settles into its resting gradient — a ~1.2s overshoot-and-settle sequence whose timer stops permanently afterwards (zero idle cost). The resting glyph now carries a real heat treatment: white-hot eyes, a crown gradient hottest at the center where the hammer lands, and legs cooling toward the feet.
- **Heat line**: a new stepped copper hairline under the wordmark — hot at the left, cooling to the right — that participates in the ignition and gives the header its letterhead structure.
- **Asymmetric working ember**: the working indicator is rebuilt around strike physics — 4 fast frames up to a white-hot peak, 7 slow frames cooling through copper into steel, 3 cold rest beats (14 frames @ 90ms). A strike is sudden; cooling is not.
- **Forging vocabulary**: the working message now walks a real forging sequence one stage per turn — heating the stock… → drawing out… → upsetting… → punching… → shaping… → planishing… → annealing… → quenching… (`tempering…` stays reserved for collapsed thinking).
- **Width safety**: header lines are now ANSI-aware clipped to the terminal width, so ultra-narrow terminals never overflow the component contract.
- Theme: warm the last neutral gray (`bgPending` #151515 → #171513) so every dark surface leans graphite-warm, and move `mdHr` from near-invisible `border` to `copperDeep` so markdown rules read as faint warm hairlines that echo the heat line.
- Visual-only refinements; no prompts, tools, model, thinking, or workflow changes.

## 0.3.0

- Give types their own hue: `syntaxType` moves off the copper trio to a new `typePatina` (#8bb89a) — oxidized-copper green, kept distinct from the diff-added/success `oxide` so types finally separate from copper keywords and functions.
- Lift the genuinely-faint tiers for legibility: `steelDim` (#475867 → #5a6e80) so footer `think:off` and quote borders are readable, and `dim` (#5e5a53 → #706b62) so header labels and minimal-thinking text are no longer near-invisible.
- Punch up the working pulse: the ember now flashes white-hot at the strike — an 11-frame ramp with a new `copperWhite` peak (`◇ ◇ ◆ ◆ ✦ ✦ ✦ ◆ ◆ ◇ ◇`) — instead of topping out at the same copper twice.
- Rebuild the terminal-title pulse around a fixed `⚒` anchor: instead of the hammer rotating in and out among the spark glyphs (which read as a random flicker), the hammer now stays put and only the spark beside it animates — strike → ember → cool → a held rest beat — at a slower, deliberate 300ms cadence.
- Visual-only refinements; no prompts, tools, model, thinking, or workflow changes.

## 0.2.0

- Rebalance the syntax hierarchy so molten copper leads: calm the over-bright cool strings (steelBright → steel) and lift the faintest tokens for legibility — punctuation, link URLs, and diff context now share a new `dimText` tier, and comments move to a readable aged-bronze `commentText`.
- Smooth and unify the forge-breathing motion: the working pulse becomes a 10-frame symmetric ember ramp (`◇ ◇ ◆ ◆ ✦ ✦ ◆ ◆ ◇ ◇`), and the terminal-title pulse shares its glyph set (`⚒ ✦ ◆ ◇`, strike → spark → ember → cool) at a calmer cadence.
- Visual-only refinements; no prompts, tools, model, thinking, or workflow changes.

## 0.1.1

- Use a GitHub raw MP4 URL as the primary Pi gallery preview, matching other video-preview Pi packages.
- Add a PNG fallback/static preview image for README and gallery compatibility.

## 0.1.0

- Add `forge` Pi theme.
- Add Forge-gated visual atmosphere extension.
- Add custom header, diamond/spark working pulse, title pulse, and `tempering…` collapsed-thinking label.
- Add `/forge-atmosphere [on|off]` command.
- Add MP4 gallery preview metadata.
- Keep footer, prompts, tools, model settings, and workflow untouched.
