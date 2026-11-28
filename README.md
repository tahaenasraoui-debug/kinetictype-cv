# KineticType CV

[![CI](https://github.com/tahaenasraoui-debug/kinetictype-cv/actions/workflows/ci.yml/badge.svg)](https://github.com/tahaenasraoui-debug/kinetictype-cv/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](LICENSE)

**Real-Time Computer Vision Touch-Typing Coach & Biomechanical Analytics Engine**

**Live App:** [https://tahaenasraoui-debug.github.io/kinetictype-cv/](https://tahaenasraoui-debug.github.io/kinetictype-cv/)

KineticType CV fuses 60 FPS MediaPipe hand-landmark tracking (`@mediapipe/tasks-vision`) with OS-level `keydown` telemetry to analyze *how* you type—detecting wrong-finger reaches, coaching opposite-hand Shift form, measuring fingertip travel efficiency, flagging home-row drift, and dynamically generating targeted weakness drills.

![KineticType CV Live Demo Arena](docs/arena-demo.png)

---

## Key Features

- **Zero-Hardware Interactive CV Demo Mode:** Try the full 10-finger computer vision pipeline immediately in any browser without a webcam via a simulated 21-landmark 60 FPS hand engine that responds to real keystrokes, draws motion trails, and demonstrates wrong-finger coaching & skeleton replays.
- **60 FPS MediaPipe Hand Tracking + CPU Fallback:** Tracks all 21 landmarks across both hands (`numHands: 2`) with automatic GPU → CPU delegate fallback, `requestVideoFrameCallback` sync, camera device selector, Mirror / 180° Flip / Swap L-R orientation controls, spatial duplicate-hand disambiguation, and deferred frame-bracketed ring-buffer interpolation.
- **Pure-TypeScript Projective Calibration Studio:**
  - Uses Direct Linear Transformation (DLT) solved via Gaussian elimination with partial pivoting (plus 6-point least-squares normal equations) to map webcam coordinates onto normalized 2D keyboard space $[0, 1] \times [0, 1]$ with zero OpenCV WASM bloat.
  - **4-Corner Drag & Auto-Detect:** One-click Sobel edge-gradient corner detection, draggable outer-corner pins, live $H^{-1}$ wireframe with highlighted `F`/`J` homing boxes, signed hover parallax compensation, and camera latency offset tuning.
  - **Guided 6-Key Press-to-Calibrate:** Press 6 physical keys (`1`, `=`, `Z`, `/`, `F`, `J` in your active layout) to solve an overdetermined homography straight from actual fingertip contact coordinates.
- **6 Keyboard Layouts & 3 Physical Geometry Presets:**
  - Switch per-profile between **QWERTY (ANSI)**, **QWERTY (ISO)**, **AZERTY (FR/MA)**, **QWERTZ (DE)**, **Colemak**, and **Dvorak** (with full L-shaped ISO Enter geometry, `Backquote` support, and `AltGr` character handling).
  - Match your bottom row with **Full / TKL**, **60% / 65%**, or **Mac Laptop** geometry presets.
- **60 FPS Canvas Overlay & 3-Line Auto-Scroll Arena:**
  - Static memoized SVG keycaps paired with a dedicated 60 FPS `<canvas>` layer for fingertip dots and fading motion trails—eliminating per-frame React root re-renders.
  - 3-line smooth auto-scrolling prompt viewport, infinite word streaming in timed modes, optional Punctuation/Numbers modifiers, Code Auto-Indent, `Ctrl+Backspace` word deletion, Shadow Pacemaker caret, and Zen Focus Mode.
- **Honest Post-Run Biomechanical Diagnostics:**
  - Separates Keystroke-Only runs (`N/A` for CV metrics) from CV-tracked runs so unmeasured metrics never pollute trends.
  - Tracks honest Backspace-proof accuracy, opposite-hand Shift compliance, actual Left vs. Right hand load, 10-finger performance & Same-Finger Bigram (SFB) matrix, keyboard-plane ulnar wrist alignment, and late-run fatigue spikes.
  - **Slow-Motion Mistake Skeleton Replay:** Projects your 21-landmark hand trajectories directly onto the 3:1 keyboard grid with `0.25×`/`0.5×`/`1×` playback controls, target key highlighting, and frame scrubber.
- **Adaptive Drills, Multi-Profile Persistence & Offline PWA:**
  - Exponential weakness decay on mastered characters/bigrams so **Weakness drills** adapt over time.
  - Per-profile layout & calibration storage, profile create/rename/delete, validated JSON backup export/import, and offline Service Worker caching.

---

## Visual Tour

### Projective Calibration Studio
![KineticType CV Calibration Studio](docs/calibration-studio.png)

### Post-Run 10-Finger Matrix & Mistake Skeleton Replay
![KineticType CV Analytics and Mistake Replay](docs/analytics-replay.png)

---

## Tech Stack

- **Framework:** React 19, TypeScript, Vite
- **Styling & Icons:** Tailwind CSS v4, Lucide React
- **Computer Vision:** `@mediapipe/tasks-vision` (`HandLandmarker` GPU with CPU fallback, lazily code-split)
- **Math & Geometry:** Custom 4-point & least-squares DLT 3×3 Homography Solver, Temporal Ring-Buffer Interpolation
- **Quality & Testing:** Vitest, Testing Library (jsdom), Oxlint, Prettier

---

## Project Structure

```text
kinetictype-cv/
├── index.html
├── package.json
├── vite.config.ts
├── docs/                          # README visual showcase screenshots
├── public/
│   ├── favicon.svg
│   ├── manifest.webmanifest       # PWA manifest
│   ├── og-preview.png             # Open Graph social preview card
│   └── sw.js                      # Offline-first Service Worker
└── src/
    ├── index.css
    ├── main.tsx                   # App entry & Service Worker registration
    ├── App.tsx                    # Top-level application orchestrator
    ├── App.test.tsx               # End-to-end jsdom UI & keystroke tests
    ├── types/
    │   └── index.ts               # Domain types for landmarks, layouts & telemetry
    ├── components/
    │   ├── AnalyticsReport.tsx    # Post-run diagnostics & 3:1 skeleton replay
    │   ├── CalibrationModal.tsx   # 4-corner drag, Guided 6-key & camera controls
    │   ├── CustomTextModal.tsx    # Custom drill text / snippet modal
    │   ├── HeaderBar.tsx          # Layout, profile, hours, audio & backup controls
    │   ├── ProfileModal.tsx       # Create, rename & delete typist profiles
    │   ├── ProgressModal.tsx      # Longitudinal CV-filtered trend charts & log
    │   ├── ToastBanner.tsx        # Backup & storage status notifications
    │   ├── TypingArena.tsx        # 3-line auto-scrolling prompt & live HUD
    │   ├── VirtualKeyboard.tsx    # Memoized SVG keys + 60 FPS canvas trail overlay
    │   └── WebcamPip.tsx          # In-flow hand tracking preview with skeleton overlay
    ├── hooks/
    │   ├── useHandTracker.ts      # MediaPipe HandLandmarker, device picker & Demo CV
    │   └── useTypingSession.ts    # Keystroke capture, Shift/AltGr & deferred CV fusion
    └── utils/
        ├── audioCoach.ts          # Procedural Web Audio tactile feedback synthesizer
        ├── constants.ts           # Shared MediaPipe version, skeleton edges & limits
        ├── demoHandSimulator.ts   # Zero-hardware 21-landmark hand motion simulator
        ├── drillGenerator.ts      # Weakness-weighted word, code & streaming generator
        ├── homography.ts          # DLT 3x3 solver, least-squares, H^-1 & auto-snap
        ├── qwertyLayout.ts        # ANSI, ISO, AZERTY, QWERTZ, Colemak & Dvorak maps
        ├── sensorFusion.ts        # Ring-buffer interpolation, z-plunge & ulnar angle
        ├── sessionAnalytics.ts    # Pure analytics engine & exponential decay
        └── storage.ts             # Multi-profile persistence, migration & validation
```

---

## Getting Started

### Prerequisites

- Node.js 22+
- A webcam positioned above/angled toward your physical keyboard *(optional—you can run **Simulate hands** with zero camera hardware or fall back to Keystroke-Only Mode)*

### Installation

```bash
git clone https://github.com/tahaenasraoui-debug/kinetictype-cv.git
cd kinetictype-cv
npm install
npm run dev
```

### Verification

```bash
npm run format:check
npm run lint
npm test
npm run build
```

### Calibration Guide

1. Click **Enable camera** (or **Simulate hands** to explore without hardware).
2. Open **Calibrate** (`Ctrl/Cmd + Shift + C`) and select your camera device, physical geometry preset, and Mirror / 180° / Swap L-R orientation if needed.
3. Either drag the 4 corner pins onto the outer edges of your 5-row typing block (or click **Auto-detect corners**), **or** switch to **Guided 6-key setup** and press the 6 highlighted keys directly.
4. Confirm the highlighted **F** and **J** wireframe boxes align with your physical homing keys, then click **Save calibration**.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Esc` or `Tab + Enter` | Instant restart (or close open modal) |
| `Ctrl/Cmd + Backspace` | Delete previous word |
| `Ctrl/Cmd + Shift + C` | Toggle Projective Calibration Studio |
| `Ctrl/Cmd + Shift + Z` | Toggle Zen Focus Mode |

---

## Contributing

Contributions, bug reports, and feature suggestions are welcome. For larger changes or new features, please open an issue first to discuss the approach before writing code.

1. Fork the repository and create a branch from `main` (e.g., `git checkout -b fix/short-description` or `feat/short-description`).
2. Keep pull requests focused on a single change and follow the existing code style.
3. Run the local checks before opening a PR:

   ```bash
   npm run format:check
   npm run lint
   npm test
   npm run build
   ```

4. Open a Pull Request describing what changed and why (include a screenshot or GIF for UI changes, and link any related issue).

When reporting bugs, please include steps to reproduce, expected vs. actual behavior, and your environment details (OS and browser version).

---

## License

[MIT](LICENSE) — Copyright (c) 2026 Mohamed Taha Enasraoui
