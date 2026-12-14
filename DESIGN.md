---
version: 1.1
name: KineticType-CV-Design-System
tokens: design-tokens.json
description: >
  An Obsidian + Keybr hybrid dark-mode instrument panel design system for a
  real-time computer-vision touch-typing coach. Sits on an obsidian 4-step
  surface ladder (#07080a -> #0d0d0f -> #141517 -> #1a1b1e) with hairline 1px
  borders, IBM Plex Sans UI typography, JetBrains Mono for keycaps and typing
  prompts, one crisp white primary CTA per view, and a single biomechanical
  emerald accent (#59d499).
colors:
  canvas: "#07080a"
  surface: "#0d0d0f"
  elevated: "#141517"
  card: "#1a1b1e"
  hairline: "#242728"
  hairline-strong: "#323538"
  ink: "#f4f4f6"
  body: "#cdcdcd"
  mute: "#9c9c9d"
  ash: "#828487"
  primary: "#ffffff"
  primary-hover: "#e8e8e8"
  on-primary: "#07080a"
  accent: "#59d499"
  accent-soft: "rgba(89, 212, 153, 0.14)"
  accent-border: "rgba(89, 212, 153, 0.38)"
  danger: "#ff6161"
  danger-soft: "rgba(255, 97, 97, 0.14)"
  danger-border: "rgba(255, 97, 97, 0.38)"
  keycap-top: "#18191c"
  keycap-bottom: "#101114"
  keycap-stroke: "#282b2e"
  scrim: "rgba(0, 0, 0, 0.8)"
  shadow-modal: "rgba(0, 0, 0, 0.72)"
typography:
  metric-display:
    fontFamily: IBM Plex Sans
    fontSize: 30px
    fontWeight: 600
    lineHeight: 1.0
    fontFeature: '"calt", "kern", "liga", "tnum"'
  heading-md:
    fontFamily: IBM Plex Sans
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.25
    fontFeature: '"calt", "kern", "liga"'
  body-md:
    fontFamily: IBM Plex Sans
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: '"calt", "kern", "liga"'
  prompt-text:
    fontFamily: JetBrains Mono
    fontSize: 28px
    fontWeight: 400
    lineHeight: 1.65
  kbd-chip:
    fontFamily: JetBrains Mono
    fontSize: 12px
    fontWeight: 500
    lineHeight: 1.2
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  xxl: 32px
rounded:
  xs: 4px
  sm: 6px
  md: 8px
  lg: 12px
motion:
  ease-out-expo: "cubic-bezier(0.22, 1, 0.36, 1)"
  duration-press: 90ms
  duration-hover: 150ms
  duration-overlay: 180ms
components:
  btn-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    height: 40px
    rounded: "{rounded.md}"
  btn-secondary:
    backgroundColor: "{colors.elevated}"
    borderColor: "{colors.hairline-strong}"
    textColor: "{colors.ink}"
    height: 40px
    rounded: "{rounded.md}"
  field:
    backgroundColor: "{colors.elevated}"
    borderColor: "{colors.hairline-strong}"
    textColor: "{colors.ink}"
    minHeight: 40px
    rounded: "{rounded.md}"
  modal-panel:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.hairline-strong}"
    rounded: "{rounded.lg}"
---

# KineticType CV Design System

## Overview

KineticType CV treats the typing workspace as a high-contrast instrument panel (see W3C DTCG tokens in [design-tokens.json](design-tokens.json)):

- **Obsidian + Keybr Hybrid Ergonomics:** Combines Obsidian's keyboard-first workspace feel (`Ctrl/Cmd + K` command palette, quiet collapsible utility chrome, 4-step obsidian surface ladder `#07080a` → `#1a1b1e`) with Keybr's (`keybr.com`) distraction-free typing ribbon and compact per-key mastery strip (`KeyMasteryStrip`).
- **Unified Practice & Studio Chrome:** Top-level mode bar cleanly separates `Words`, `Themes`, `Code` (8 languages), `Books` (open-source public-domain chapters), `Compete` (Daily/Weekly/Monthly rounds), and `Custom text`, complemented by `SoundStudioModal`, `CompetitionsModal`, `LeaderboardModal`, `AccountModal`, and `SupportModal`.
- **Scarce white primary CTA:** `{colors.primary}` (`#ffffff`) with `#07080a` ink appears at most once per viewport (`Enable camera`, modal save buttons).
- **Single biomechanical accent:** `{colors.accent}` (`#59d499`) marks the live typing caret, target key highlight, fingertip overlay accents, and active option pills. `{colors.danger}` (`#ff6161`) is reserved for wrong-finger alerts, typos, and destructive actions.
- **Tactile keycap bevels:** Virtual keyboard caps use a subtle top-to-bottom fill gradient (`{colors.keycap-top}` -> `{colors.keycap-bottom}`) with a hairline inner top highlight so keys separate crisply from the chassis while keeping finger-assignment color bars readable.

## Typography & Accessibility

- **IBM Plex Sans (`calt`, `kern`, `liga`):** Paired with `JetBrains Mono` for crisp technical UI chrome, headings, tables, and `tabular-nums` metrics.
- **JetBrains Mono:** Used exclusively for typing prompts, SVG keycap legends, keycodes, import payloads, handles, and `.kbd` shortcut hint chips.
- **WCAG AA Contrast & Touch Targets:** `ash` (`#828487`) exceeds 4.5:1 against `#141517` and `#07080a`; controls enforce `40px` height on desktop (`44px` via `@media (pointer: coarse)` on touch screens), `16px` input font-size on coarse/mobile viewports to prevent iOS Safari zoom, visible `:focus-visible` rings, `scroll-padding-top` clearance under the sticky header, and `prefers-reduced-motion` safety.
- **Motion System:** Crisp `90ms` tactile press feedback (`scale(0.97)`), `150ms` hover states, and `180ms` exponential ease-out (`cubic-bezier(0.22, 1, 0.36, 1)`) modal entrances that degrade to instant color/focus states under `prefers-reduced-motion`.
