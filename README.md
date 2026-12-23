# KineticType CV

[![CI](https://github.com/tahaenasraoui-debug/kinetictype-cv/actions/workflows/ci.yml/badge.svg)](https://github.com/tahaenasraoui-debug/kinetictype-cv/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](LICENSE)

**Live App:** [https://tahaenasraoui-debug.github.io/kinetictype-cv/](https://tahaenasraoui-debug.github.io/kinetictype-cv/)

Real-time browser touch-typing coach combining 60 FPS MediaPipe hand tracking (`@mediapipe/tasks-vision`), **53 built-in standard, regional, script, and split keyboard layouts**, **60 languages** with RTL and OS IME support, and an interactive **Layout studio** (Visual editor, VIA / Vial `.vil` / ZMK `.keymap` importer, and keyboard scanner).

![KineticType CV Interactive Feature Tour](docs/demo.gif)

### Responsive Verification Previews

![KineticType CV Desktop & Mobile Preview](docs/assets/demo.gif)

| Desktop (1440×900) | Mobile (390×844) |
| :---: | :---: |
| ![Desktop](docs/assets/desktop.png) | ![Mobile](docs/assets/mobile.png) |

## Key Features

- **Zero-Hardware Interactive CV Demo Mode:** Try the full 10-finger computer vision pipeline immediately in any browser without a webcam via a simulated 21-landmark 60 FPS hand engine that responds to real keystrokes, draws motion trails, and demonstrates wrong-finger coaching & skeleton replays.
- **60 FPS MediaPipe Hand Tracking + CPU Fallback:** Tracks all 21 landmarks across both hands (`numHands: 2`) with automatic GPU → CPU delegate fallback, `requestVideoFrameCallback` sync, camera device selector, Mirror / 180° Flip / Swap L-R orientation controls, spatial duplicate-hand disambiguation, and deferred frame-bracketed ring-buffer interpolation.
- **Pure-TypeScript Projective Calibration Studio:**
  - Uses Direct Linear Transformation (DLT) solved via Gaussian elimination with partial pivoting (plus 6-point least-squares normal equations) to map webcam coordinates onto normalized 2D keyboard space $[0, 1] \times [0, 1]$ without OpenCV WASM.
  - **4-Corner Drag & Auto-Detect:** One-click Sobel edge-gradient corner detection, draggable outer-corner pins, live $H^{-1}$ wireframe with highlighted `F`/`J` homing boxes, signed hover parallax compensation, and camera latency offset tuning.
  - **Guided 6-Key Press-to-Calibrate:** Press 6 physical keys (`1`, `=`, `Z`, `/`, `F`, `J` in your active layout) to solve an overdetermined homography straight from actual fingertip contact coordinates.
- **53 Built-In Standard, Regional, Script & Split Keyboards + Custom Studio:**
  - Switch per-profile across **53 built-in layouts** spanning **Standard** (QWERTY ANSI/ISO/Intl, AZERTY, QWERTZ, Colemak, Dvorak), **European** (Spanish, Portuguese, Italian, Nordic, Turkish Q, Polish, Czech, Hungarian, etc.), **RTL Scripts** (Arabic 101, Hebrew, Persian, Urdu, Yiddish), **Cyrillic / Greek / Caucasus**, **Asian & Indic** (JIS Kana, Korean 2-Set, Bopomofo, Thai Kedmanee, Hindi/Bengali/Gujarati/Kannada/Tamil/Telugu InScript), and **Split & Ortho** (**Corne 42**, **Sofle 58**, **ErgoDox 76**, **Planck 48**), with smart auto-matching when switching languages.
  - Match your bottom row with **Full / TKL**, **60% / 65%**, or **Mac Laptop** geometry presets.
  - Open **Layout studio** to drag-and-drop edit custom keymaps, import **VIA / Vial (`.vil`) / ZMK (`.keymap` + `info.json`) / KLE JSON** layouts, or scan your physical keyboard from a camera frame, uploaded photo, or live fingertip taps.
- **60 Languages & Adaptive Word Drills:**
  - Practice typing words across all **60 APITube News API languages** (`af`..`yi`, including RTL rendering for Arabic/Hebrew/Persian/Urdu/Yiddish and OS IME composition support for CJK and accented scripts), or switch into TypeScript/Rust, Python, and custom snippets.
- **60 FPS Canvas Overlay & 3-Line Auto-Scroll Arena:**
  - Static memoized SVG keycaps paired with a dedicated 60 FPS `<canvas>` layer for fingertip dots and fading motion trails—eliminating per-frame React root re-renders.
  - 3-line smooth auto-scrolling prompt viewport, infinite word streaming in timed modes, optional Punctuation/Numbers modifiers, Code Auto-Indent, `Ctrl+Backspace` word deletion, Shadow Pacemaker caret, and Zen Focus Mode.
- **Post-Run Diagnostics:**
  - Scores a finger only when the camera saw it: hidden, off-keyboard or stale hands are reported as not seen, never as correct.
  - Separates Keystroke-Only runs (`N/A` for CV metrics) from CV-tracked runs so unmeasured metrics never pollute trends.
  - Tracks Backspace-proof accuracy, opposite-hand Shift compliance, actual Left vs. Right hand load, 10-finger performance & Same-Finger Bigram (SFB) matrix, keyboard-plane ulnar wrist alignment, and late-run fatigue spikes.
  - **Slow-Motion Mistake Skeleton Replay:** Projects your 21-landmark hand trajectories directly onto the 3:1 keyboard grid with `0.25×`/`0.5×`/`1×` playback controls, target key highlighting, and frame scrubber.
- **Adaptive Drills, Multi-Profile Persistence & Offline PWA:**
  - Exponential weakness decay on mastered characters/bigrams so **Weakness drills** adapt over time.
  - Per-profile layout & calibration storage, profile create/rename/delete, validated JSON backup export/import (in the profile dialog), and a precached Service Worker so typing works offline after one visit (with `/v1/` API bypass).
- **Obsidian + Keybr Hybrid Design (`DESIGN.md`):**
  - Quiet obsidian surfaces (`#07080a`–`#1a1b1e`) paired with crisp emerald (`#59d499`) focus accents, a **Keybr-style Per-Key Mastery Strip** (`KeyMasteryStrip`) that rates a key only after 5 measured strokes and drills any key you click, and an **Obsidian-style `Ctrl/Cmd + K` Command Palette**.
- **Rich Practice Modes (Words, Themes, 8 Coding Languages, Open-Source Books & Compete):**
  - **2-Tier Practice Bar** unifying **Words** (`15s` / `30s` / `60s`, `50 words`, `Weakness drill`, `60` languages, Punctuation/Numbers), **Themes** (`6` curated domain packs), **Code** (`TypeScript`, `Python`, `Rust`, `JavaScript`, `Go`, `C++`, `SQL`, `Bash`), **Books** (`7` public-domain classics with chapter bookmarks & cloud sync), **Compete**, and **Custom text**.
- **Custom Keyboard Sound Studio:**
  - `7` mechanical switch & typewriter synthesis presets (`Classic Coach`, `Cherry MX Blue`, `Cherry MX Brown`, `Gateron Ink Black`, `Holy Panda`, `Topre 45g`, `Mechanical Typewriter`), per-key Space/Enter/Backspace tuning, **MP3/WAV/OGG file import** persisted in IndexedDB, and **microphone recording** with automatic PCM silence trimming.
- **Worldwide `+1` Camera-Only Leaderboard, Contests & Live Global Stats** *(needs the API; hidden unless `VITE_API_BASE_URL` is set at build time)*:
  - **Camera-Only Anti-Cheat & `+1` Global Counter:** Excludes Keystroke-Only runs and simulated hands (`demo_mode`), checks trusted events, CV coverage (`>= 75%`), IKI cadence, burst anomalies, WPM bounds, and physical finger travel before crediting global `+1` keystrokes via striped counters and idempotency keys.
  - **Codeforces-Style Competitions:** Deterministic **Daily (`Div. 3`)**, **Weekly (`Div. 2`)**, and **Monthly (`Div. 1`)** rounds per language with escalating lexical rarity, punctuation/digits, and Elo rating updates.
  - **Live Telemetry Ribbon & Donation Jar:** Real-time **Online users**, **Global `+1` keys**, **Personal & Everyone Hours Practiced**, **Top global percentile (`Top X%`)**, plus an optional donation dialog (links appear when `VITE_BUYMEACOFFEE_URL`, `VITE_KOFI_URL` or `VITE_GITHUB_SPONSORS_URL` is set) & fail-closed HMAC-SHA256 webhook attribution endpoint.

## Screenshots

### Typing Arena & Simulated Hands
![KineticType CV Typing Arena and Simulated Hands](docs/arena-demo.png)

### 60 Languages & Auto-Matched Regional Layouts (Arabic RTL + Arabic 101)
![KineticType CV Arabic RTL and Arabic 101 Layout](docs/arabic-rtl.png)

### Ergonomic Split Keyboards & Visual Layout Studio
![KineticType CV Corne 42 Split Keyboard](docs/split-corne.png)

![KineticType CV Visual Layout Studio](docs/layout-studio.png)

### VIA / Vial / ZMK Importer
![KineticType CV VIA Vial ZMK Importer](docs/layout-import.png)

### Projective Calibration Studio
![KineticType CV Calibration Studio](docs/calibration-studio.png)

### Post-Run Diagnostics & Mistake Trajectory Replay
![KineticType CV Analytics and Mistake Replay](docs/analytics-replay.png)

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React
- **Computer Vision:** `@mediapipe/tasks-vision` (`HandLandmarker` GPU with CPU fallback, lazily code-split)
- **Backend & Persistence:** Node.js built-in HTTP server + `node:sqlite` (`DatabaseSync`), Server-Sent Events (`/v1/stats/stream`), PostgreSQL 16 schema & Docker Compose runtime
- **Security (OWASP Top 10:2025):** `scrypt` password hashing (`timingSafeEqual`), `HttpOnly; SameSite=Lax` cookies, synchronizer `X-CSRF-Token`, fail-closed HMAC-SHA256 webhooks, strict CORS allowlist & CSP headers
- **Math & Geometry:** Custom 4-point & least-squares DLT 3×3 Homography Solver, Temporal Ring-Buffer Interpolation
- **Quality & Testing:** Vitest (`23` test files, `135` tests), Testing Library (jsdom), Oxlint, Prettier

## Project Structure

```text
kinetictype-cv/
├── index.html
├── package.json
├── vite.config.ts                 # Vite build + /v1 API dev proxy
├── docker-compose.yml             # API container orchestration
├── DESIGN.md                      # Obsidian + Keybr design system spec
├── docs/
│   ├── design/                    # System design spec & interactive SVG diagram
│   └── security/                  # OWASP Top 10:2025 security audit reports
├── public/
│   ├── favicon.svg
│   ├── manifest.webmanifest       # PWA manifest
│   ├── og-preview.png             # Open Graph social preview card
│   └── sw.js                      # Offline Service Worker (with /v1/ bypass)
├── server/
│   ├── Dockerfile
│   ├── db/schema.sql              # PostgreSQL 16 reference DDL
│   └── src/                       # Zero-dependency Node HTTP + node:sqlite API
│       ├── antiCheatServer.ts     # Camera-only & macro telemetry gatekeeper
│       ├── app.ts                 # /v1/* HTTP & SSE router
│       ├── app.test.ts            # API integration & OWASP security tests
│       ├── index.ts               # Server entrypoint
│       ├── security.ts            # scrypt, sessions, CSRF, HMAC, headers, limits
│       └── store.ts               # SQLite store, striped counters & Elo logic
└── src/
    ├── index.css
    ├── main.tsx                   # App entry & Service Worker registration
    ├── App.tsx                    # Top-level application orchestrator
    ├── App.test.tsx               # End-to-end jsdom UI & integration tests
    ├── types/
    │   └── index.ts               # Domain types for landmarks, layouts & contests
    ├── components/
    │   ├── AccountModal.tsx       # Register/Sign in, rating tier & supporter status
    │   ├── AnalyticsReport.tsx    # Post-run diagnostics & skeleton replay
    │   ├── CalibrationModal.tsx   # 4-corner drag, Guided 6-key & camera controls
    │   ├── CommandPaletteModal.tsx# Obsidian-style Ctrl/Cmd + K quick switcher
    │   ├── CompetitionsModal.tsx  # Daily / Weekly / Monthly rounds & standings
    │   ├── CustomTextModal.tsx    # Custom drill text / snippet modal
    │   ├── GlobalStatsBar.tsx     # Local practice totals, or live global stats
    │   ├── HeaderBar.tsx          # Layout, profile, audio, competitions & links
    │   ├── KeyMasteryStrip.tsx    # Keybr-inspired live per-key mastery bar
    │   ├── LayoutEditorModal.tsx  # Visual editor, VIA/Vial/ZMK importer & scanner
    │   ├── LeaderboardModal.tsx   # Worldwide +1 Keys / WPM / Rating leaderboard
    │   ├── ProfileModal.tsx       # Create, rename, back up & delete profiles
    │   ├── ProgressModal.tsx      # Longitudinal CV-filtered trend charts & log
    │   ├── SoundStudioModal.tsx   # 7 switch presets, MP3 import & mic recorder
    │   ├── SupportModal.tsx       # Buy Me a Coffee / donation jar
    │   ├── ToastBanner.tsx        # Backup & storage status notifications
    │   ├── TypingArena.tsx        # 3-line RTL/LTR prompt, IME sink & live HUD
    │   ├── VirtualKeyboard.tsx    # Memoized SVG keys + 60 FPS canvas trail overlay
    │   └── WebcamPip.tsx          # In-flow hand tracking preview with skeleton overlay
    ├── hooks/
    │   ├── useCloudSession.ts     # Account & live stats polling, off without an API
    │   ├── useDialogFocus.ts      # Dialog focus trap & focus return
    │   ├── useHandView.ts         # What the camera can currently see
    │   ├── useHandTracker.ts      # MediaPipe HandLandmarker, device picker & Demo CV
    │   └── useTypingSession.ts    # Keystroke capture, IME/AltGr & deferred CV fusion
    └── utils/
        ├── antiCheat.ts           # Camera-only client telemetry & macro detector
        ├── apiClient.ts           # Typed /v1/* client + CSRF + offline batch queue
        ├── audioCoach.ts          # Switch synthesis & custom audio playback
        ├── constants.ts           # Shared MediaPipe version, skeleton edges & limits
        ├── contestCore.ts         # Deterministic contest generator & Elo math
        ├── contestEngine.ts       # 60-language contest binding
        ├── customLayouts.ts       # Split/ortho presets, geometry finger assignment
        ├── demoHandSimulator.ts   # Zero-hardware 21-landmark hand motion simulator
        ├── drillGenerator.ts      # 8 coding langs, themes, books, contests & drills
        ├── homography.ts          # DLT 3x3 solver, least-squares, H^-1 & auto-snap
        ├── keyMastery.ts          # Per-key accuracy & mastery thresholds
        ├── keyboardScanner.ts     # Photo/frame perspective rectify & keycap detector
        ├── languageWords.ts       # Offline word banks for all 60 APITube languages
        ├── layoutImporters.ts     # VIA, Vial .vil, ZMK .keymap & KLE JSON parsers
        ├── openSourceBooks.ts     # Public-domain books & normalized chapters
        ├── qwertyLayout.ts        # Standard, regional, split & custom layout resolution
        ├── regionalLayouts.ts     # 43 international & script physical layouts
        ├── sensorFusion.ts        # Ring-buffer interpolation, z-plunge & ulnar angle
        ├── sessionAnalytics.ts    # Pure analytics engine & exponential decay
        ├── soundStorage.ts        # IndexedDB sound clips, silence trim & WAV encoder
        ├── storage.ts             # Sanitized multi-profile, book & layout storage
        ├── themePacks.ts          # 6 curated vocabulary theme packs
        └── uiHelpers.ts           # Formatting helpers for hours & telemetry
```

## Architecture & Security Docs

- **Design System:** [DESIGN.md](DESIGN.md)
- **System Design & Sizing (10K → 100K DAU):** [docs/design/kinetictype-cv-platform.md](docs/design/kinetictype-cv-platform.md) & [docs/design/kinetictype-cv-architecture.html](docs/design/kinetictype-cv-architecture.html)
- **Full-Stack OWASP Top 10:2025 Security Audit:** [docs/security/owasp-full-audit.md](docs/security/owasp-full-audit.md)

## Getting Started

### Prerequisites

- Node.js 24+ (v26 recommended for built-in `node:sqlite`)
- A webcam positioned above/angled toward your physical keyboard *(optional—you can run **Try Camera-Free Demo** with zero camera hardware or fall back to Keystroke-Only Mode)*

### Installation

```bash
git clone https://github.com/tahaenasraoui-debug/kinetictype-cv.git
cd kinetictype-cv
npm install
npm run dev
```

### Running the Full-Stack API Locally (Optional)

To enable the live worldwide `+1` keystroke leaderboard, Codeforces-style competitions, online user presence, global practice hours, and cloud sync locally:

```bash
# Terminal 1: start the zero-dependency Node API on port 8787
npm run server:dev

# Terminal 2: start Vite dev server (proxies /v1/* to localhost:8787)
npm run dev
```

Production builds hide accounts, leaderboards and contests, and make no API requests, unless you set the API address:

```bash
VITE_API_BASE_URL=https://api.example.com npm run build   # use / for the same origin
```

Or run via Docker:

```bash
docker compose up --build
```

### Verification

```bash
npm run format:check
npm run lint
npm test
npm run build
npm audit --omit=dev
```

### Calibration Guide

1. Click **Enable camera** (or **Simulate hands** to explore without hardware).
2. Open **Calibrate** (`Ctrl/Cmd + Shift + C`) and select your camera device, physical geometry preset, and Mirror / 180° / Swap L-R orientation if needed.
3. Either drag the 4 corner pins onto the outer edges of your 5-row typing block (or click **Auto-detect corners**), **or** switch to **Guided 6-key setup** and press the 6 highlighted keys directly.
4. Confirm the highlighted **F** and **J** wireframe boxes align with your physical homing keys, then click **Save calibration**.

### Custom & Split Layouts Guide

1. Choose from **53 built-in layouts** in the header selector (**Standard**, **European**, **RTL scripts**, **Cyrillic, Greek & Caucasus**, **Asian & Indic**, and **Split & ortho** such as Corne 42, Sofle 58, ErgoDox 76, and Planck 48).
2. Switch **Word language** among all **60 supported languages**; the matching regional or script layout auto-selects when needed (while keeping explicit ergonomic choices like Dvorak or Corne 42 on compatible scripts).
3. Click the **Edit keyboard layouts** icon beside the layout selector to open **Layout studio**, where you can drag-and-drop edit keys on a `0.25u` grid, paste or upload **VIA JSON / Vial `.vil` / ZMK `.keymap` + `info.json` / KLE JSON** files, or scan a keyboard from a photo, camera frame, or live fingertip taps.

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl/Cmd + K` | Open Obsidian-style Command Palette |
| `Esc` or `Tab + Enter` | Instant restart (or close open modal) |
| `Tab` | Move focus when not typing; types a tab where a code or custom prompt has one |
| `Ctrl/Cmd + Backspace` | Delete previous word |
| `Ctrl/Cmd + Shift + C` | Toggle Projective Calibration Studio |
| `Ctrl/Cmd + Shift + Z` | Toggle Zen Focus Mode |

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

## License

[MIT](LICENSE) — Copyright (c) 2026 Mohamed Taha Enasraoui
