# Website Security Audit (OWASP Top 10:2025) — KineticType CV Baseline

- **Target:** `kinetictype-cv` (Client-side React 19 / TypeScript / Vite / Tailwind v4 PWA)
- **Scope:** Defensive source-code and dependency audit of the existing client application before expanding media uploads, URL imports, and Phase C backend APIs.
- **Methodology:** Read-only source inspection + `npm audit --omit=dev` (non-destructive).

---

## Executive Summary & Clean Checks

- **Dependencies (`A03:2025`):** `npm audit --omit=dev` reported **0 vulnerabilities**.
- **DOM XSS (`A05:2025`):** Zero uses of `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, `eval`, or `new Function` in `src/`. React JSX escaping covers prompt/layout/user strings.
- **Hardcoded Secrets (`A04:2025`):** Zero API keys, database URLs, or signing secrets exist in `src/`, `public/`, or `index.html`.

---

## Confirmed Findings

### 1. `[Medium] Plain HTTP & Unbounded Arbitrary URL Fetch in Layout Importer (A01 / A08 / A10:2025)`
- **Location:**
  - `src/utils/layoutImporters.ts:1432-1451` (`normalizeImportUrl`)
  - `src/components/LayoutEditorModal.tsx:551-576` (`handleFetchUrl`)
- **Why It's Vulnerable:**
  `normalizeImportUrl` explicitly permits unencrypted `http:` URLs (`parsed.protocol !== 'http:' && parsed.protocol !== 'https:'`) and performs no hostname filtering, allowing a pasted or crafted URL to target `localhost`, `127.0.0.1`, or LAN RFC-1918 addresses from the user's browser (client-side local network probing / mixed-content downgrade). In `handleFetchUrl`, `fetch(normalized)` runs with default `credentials` behavior, no `AbortController` timeout, and no `Content-Length` / response size limit—allowing a slow or multi-hundred-MB response to stall or exhaust browser memory.
- **Exact Fix:**
  ```ts
  // src/utils/layoutImporters.ts
  const PRIVATE_HOST_RE =
    /^(localhost|0\.0\.0\.0|\[?::1\]?|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/i;

  if (parsed.protocol !== 'https:') return null;
  if (
    PRIVATE_HOST_RE.test(parsed.hostname) ||
    parsed.hostname.endsWith('.localhost') ||
    parsed.hostname.endsWith('.local')
  ) {
    return null;
  }
  ```
  And in `LayoutEditorModal.tsx`: enforce `credentials: 'omit'`, a 10s `AbortController` timeout, and a `2 * 1024 * 1024` byte limit. *(Remediated in Phase 3 of this sprint.)*

---

### 2. `[Medium] Unbounded Backup/Layout File Reads & Unsafe Object Spread in State Restore (A08 / A10:2025)`
- **Location:**
  - `src/App.tsx:334-351` (`handleImportBackup`)
  - `src/components/LayoutEditorModal.tsx:246-253` (`readFileAsText`)
  - `src/utils/storage.ts:95, 164-165` (`normalizeSession`, `normalizeProfile`)
- **Why It's Vulnerable:**
  Neither `handleImportBackup` nor `readFileAsText` checks `file.size` before reading the entire file into memory via `FileReader.readAsText(file)`. Furthermore, in `storage.ts`, `normalizeProfile` shallow-spreads untrusted JSON maps (`{ ...u.weakChars }`, `{ ...u.weakBigrams }`) without stripping `__proto__`, `constructor`, or `prototype` keys or validating numeric values (`NaN`, `Infinity`, non-numbers), and `normalizeSession` spreads `...(s as SessionSummary)` verbatim.
- **Exact Fix:**
  Enforce `MAX_IMPORT_FILE_BYTES = 2 * 1024 * 1024` before reading files, add `sanitizeNumericMap()` in `src/utils/storage.ts` rejecting forbidden keys (`__proto__`, `constructor`, `prototype`) and non-finite/negative values, and explicitly whitelist `SessionSummary` fields or strip forbidden keys during `normalizeSession`. *(Remediated in Phase 3 of this sprint.)*

---

### 3. `[Medium] Missing Referrer Policy & Production CSP Header Guidance (A02:2025)`
- **Location:** `index.html:1-40`
- **Why It's Vulnerable:**
  `index.html` lacks a `referrer` policy (`strict-origin-when-cross-origin`) and the static GitHub Pages host (`vite.config.ts:6`) does not emit `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, or `frame-ancestors 'none'` HTTP headers unless set at the CDN/edge layer (or CSP meta fallback where supported).
- **Exact Fix:**
  1. Add `<meta name="referrer" content="strict-origin-when-cross-origin" />` to `index.html` *(remediated in Phase 3)*.
  2. Configure the Phase C edge/reverse-proxy (Cloudflare / Nginx / Fastify Helmet) to emit:
     ```text
     Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval' https://cdn.jsdelivr.net; connect-src 'self' https://cdn.jsdelivr.net https://storage.googleapis.com https://api.kinetictype.dev; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob:; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'
     Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
     X-Content-Type-Options: nosniff
     Permissions-Policy: camera=(self), microphone=(self)
     ```

---

### 4. `[Low] Missing .env* Exclusions in .gitignore (A04:2025)`
- **Location:** `.gitignore:1-24`
- **Why It's Vulnerable:**
  `.gitignore` ignores `*.local` (`line 13`) but does not explicitly exclude `.env`, `.env.development`, `.env.production`, or `.env.*`. Once backend API keys, OAuth secrets, database URLs, or webhook secrets are added in Phase C, a misnamed `.env` file could be staged accidentally.
- **Exact Fix:**
  Append `.env`, `.env.*`, and `!.env.example` to `.gitignore`. *(Remediated in Phase 3.)*

---

### 5. `[Low] Service Worker Broad Host Allowlist for Opaque Caching (A03 / A08:2025)`
- **Location:** `public/sw.js:3-8, 34-47`
- **Why It's Vulnerable:**
  `CACHE_FIRST_HOSTS` caches any GET response (including `opaque` responses) matching `cdn.jsdelivr.net`, `storage.googleapis.com`, `fonts.googleapis.com`, or `fonts.gstatic.com` without path prefix checks. Additionally, `cdn.jsdelivr.net` loads `@mediapipe/tasks-vision` WASM without Subresource Integrity inside dynamic WASM worker imports.
- **Exact Fix:**
  Restrict `cdn.jsdelivr.net` caching to `/npm/@mediapipe/tasks-vision@` and `storage.googleapis.com` to `/mediapipe-models/hand_landmarker/` in `public/sw.js`, and pin exact MediaPipe release assets (self-hosted under `/wasm/` when moving off GitHub Pages to a custom CDN/container).

---

## Ship / No-Ship Summary

- **Current Client-Only PWA:** **SHIP** (after Phase 3 hardening patches for `normalizeImportUrl`, file size caps, prototype-safe state normalization, `referrer` meta, and `.gitignore` `.env*` rules—already 0 npm runtime vulnerabilities and 0 DOM XSS sinks).
- **Global `+1` Leaderboard & Contests (Phase C):** **NO-SHIP** until backend enforces server-side OAuth/HttpOnly sessions, CSRF protection, `Idempotency-Key` deduplication, strict rate limits, and server-side anti-cheat anomaly rejection (never trusting client flags alone).
- **User Soundpacks & Donation Webhooks (Phase C):** **NO-SHIP** until uploaded audio goes through server-side magic-byte/duration verification + non-executable `Content-Disposition: attachment` object storage, and donation webhooks verify provider HMAC-SHA256 signatures before mutating supporter badges.
