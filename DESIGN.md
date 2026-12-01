---
version: 1.0
name: KineticType-CV-Design-System
description: >
  A Raycast-inspired dark command-palette design system for a real-time
  computer-vision touch-typing coach. Sits on an obsidian 4-step surface ladder
  (#07080a -> #0d0d0f -> #141517 -> #1a1b1e) with hairline 1px borders, IBM Plex Sans
  typography using clean tabular figures, JetBrains Mono for keycaps and typing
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
  ash: "#6a6b6c"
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
typography:
  metric-display:
    fontFamily: IBM Plex Sans
    fontSize: 30px
    fontWeight: 600
    lineHeight: 1.0
    fontFeature: '"calt", "kern", "liga", "ss03", "tnum"'
  heading-md:
    fontFamily: IBM Plex Sans
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.25
    fontFeature: '"calt", "kern", "liga", "ss03"'
  body-md:
    fontFamily: IBM Plex Sans
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: '"calt", "kern", "liga", "ss03"'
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

KineticType CV treats the typing workspace as a high-contrast instrument panel:

- **Obsidian surface ladder:** `{colors.canvas}` (`#07080a`) carries the open typing prompt directly on canvas; `{colors.surface}` (`#0d0d0f`) frames the sticky top bar, virtual keyboard chassis, and dialogs; `{colors.elevated}` (`#141517`) and `{colors.card}` (`#1a1b1e`) carry interactive controls and hover states without drop shadows on flat cards.
- **Scarce white primary CTA:** `{colors.primary}` (`#ffffff`) with `#07080a` ink appears at most once per viewport (`Enable camera`, `Practice weak keys`, modal save buttons).
- **Single biomechanical accent:** `{colors.accent}` (`#59d499`) marks the live typing caret, target key highlight, fingertip overlay accents, and active option pills. `{colors.danger}` (`#ff6161`) is reserved for wrong-finger alerts, typos, and destructive actions.
- **Tactile keycap bevels:** Virtual keyboard caps use a subtle top-to-bottom fill gradient (`{colors.keycap-top}` -> `{colors.keycap-bottom}`) with a hairline inner top highlight so keys separate crisply from the chassis while keeping finger-assignment color bars readable.

## Typography & Restraint

- **Inter (`calt`, `kern`, `liga`, `ss03`):** Used for all UI controls, labels, tables, and headings in sentence case. Numeric counters always apply `tabular-nums`.
- **JetBrains Mono:** Used exclusively for typing prompts, SVG keycap legends, keycodes, import payloads, and `.kbd` shortcut hint chips.
- **Touch & click targets:** Interactive buttons, tabs, selects, and inputs enforce a `40px` (`h-10` / `min-h-10`) minimum height, explicit `:focus-visible` outlines, and `prefers-reduced-motion` safety.
