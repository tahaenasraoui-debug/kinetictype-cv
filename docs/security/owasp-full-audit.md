# KineticType CV — Full-Stack Website Security Audit (OWASP Top 10:2025)

**Date:** 2026-12-14
**Scope:** Full-stack audit of `kinetictype-cv` covering both the React/Vite client (`src/`, `index.html`, `public/sw.js`) and the Node HTTP + SQLite API (`server/src/*`, `.env.example`, `docker-compose.yml`), plus passive local HTTP header/CORS inspection (`curl -sS -i http://127.0.0.1:8799/v1/health`) and `npm audit --omit=dev`.
**Predecessor:** [owasp-baseline-audit.md](owasp-baseline-audit.md)

---

## Passive Live HTTP Inspection (`127.0.0.1:8799/v1/health`)

Executed non-destructive header and CORS probes against a temporary in-memory API instance (`HOST=127.0.0.1 PORT=8799 SQLITE_PATH=:memory: node server/src/index.ts`) immediately terminated after capture:

```http
=== Probe 1: Origin: http://localhost:5173 ===
HTTP/1.1 200 OK
Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Cache-Control: no-store
Access-Control-Allow-Origin: http://localhost:5173
Access-Control-Allow-Credentials: true
Access-Control-Allow-Headers: Content-Type, X-CSRF-Token, Idempotency-Key
Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS
Vary: Origin
Content-Type: application/json; charset=utf-8

{"ok":true,"service":"kinetictype-cv-api"}

=== Probe 2: Origin: https://evil.example.com ===
HTTP/1.1 200 OK
Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Cache-Control: no-store
Content-Type: application/json; charset=utf-8

{"ok":true,"service":"kinetictype-cv-api"}
```

Disallowed origins receive **zero** `Access-Control-Allow-*` headers and never trigger a wildcard `*` response alongside credentials.

---

## Verified Security Controls by OWASP Top 10:2025 Category

### A01:2025 — Broken Access Control & SSRF
- **Server-Side Authentication Enforcement:** All state-mutating user routes (`/v1/auth/logout`, `/v1/telemetry/batches`, `/v1/practice/hours`, `/v1/contests/:id/submit`, `/v1/books/progress`, `/v1/books/:id/progress`, `/v1/layouts`, `/v1/layouts/:id`) fail closed with HTTP `401 unauthorized` when `session` is absent (`server/src/app.ts:182-411`).
- **Object-Level Authorization (IDOR Check):** `upsertCustomLayout()` queries `SELECT user_id FROM custom_layouts WHERE id = ?` and returns `403 forbidden` whenever `String(existing.user_id) !== userId` (`server/src/store.ts:817-831`), verified in `server/src/app.test.ts`.
- **Book Progress Scoping:** Reads and writes scope exclusively by `session.user.id` (`server/src/app.ts:365-396`, `server/src/store.ts:768-808`).
- **SSRF Mitigation (Client Import):** Remote keyboard layout imports use `normalizeImportUrl()` enforcing `https:` only and blocking `localhost`, `.local`, `.internal`, IPv6, and private RFC1918/link-local IPv4 ranges, with `credentials: 'omit'` and an `AbortController` 10s timeout.

### A02:2025 — Security Misconfiguration
- **Security Headers & Strict CORS Allowlist:** `applySecurityHeaders()` (`server/src/security.ts:104-128`) emits strict `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cache-Control: no-store`, conditional HSTS when TLS is active, and origin-checked CORS (`app.ts:76-82`).
- **Safe Error Handling:** Top-level error handler maps `HttpError` to JSON error codes and catches unexpected errors with a generic `500 internal_error` response without leaking stack traces (`server/src/app.ts:480-490`).
- **Service Worker API Bypass & Secret Exclusion:** `public/sw.js` bypasses `/v1/` requests so dynamic API/auth/SSE responses are never cached; `.gitignore` excludes `.env*`, `data/`, and `*.sqlite*`.

### A03:2025 — Software Supply Chain & Dependencies
- **`npm audit --omit=dev`:** Executed cleanly on `2026-12-14` -> **`found 0 vulnerabilities`**.
- **Zero New Backend Runtime Dependencies:** `server/src/` uses Node v26 built-ins (`node:http`, `node:crypto`, `node:sqlite` `DatabaseSync`) with zero third-party web framework, ORM, or JWT packages added to `dependencies`.

### A04:2025 — Cryptographic Failures & Secrets
- **Password Hashing:** `hashPassword()` generates a fresh 16-byte random salt per user and hashes with `scryptSync(..., 64)` (`server/src/security.ts:15-19`); `verifyPassword()` compares digests with `timingSafeEqual` (`server/src/security.ts:21-34`).
- **Opaque Session Tokens:** `createSession()` creates 32-byte random base64url tokens (`generateOpaqueToken`) and stores only their SHA-256 hex digest (`sha256Hex`) in SQLite (`server/src/store.ts:244-255`).

### A05:2025 — Injection, Prototype Pollution & XSS
- **Parameterized SQL:** All SQLite statements in `server/src/store.ts` use prepared positional `?` parameters (`this.db.prepare(...).run/get/all(...)`); zero string interpolation of user input in SQL.
- **Anti-Cheat Authority:** `+1` global keystrokes and contest entries are evaluated server-side by `verifyServerTelemetry()` (`server/src/antiCheatServer.ts:31-125`), enforcing `hasRealCamera && !isDemoMode`, CV coverage >= `75%`, `isTrusted`, WPM/burst/cadence/travel sanity bounds, and atomic idempotency keys (`requireIdempotencyKey`, `server/src/app.ts:62-72`).
- **XSS & Prototype Pollution:** React escapes JSX text everywhere (zero `dangerouslySetInnerHTML`, `innerHTML`, or `eval`), and `storage.ts` strips `__proto__`, `constructor`, and `prototype` keys on persisted JSON loads.

### A07:2025 — Authentication, Sessions & CSRF
- **Cookie Security:** `buildSessionCookie()` sets `HttpOnly`, `SameSite=Lax`, `Path=/`, explicit `Max-Age`, and `Secure` when `isSecureCookie` is enabled (`server/src/security.ts:85-102`).
- **Synchronizer CSRF Token:** Mutating authenticated routes (`logout`, `telemetry/batches`, `practice/hours`, `contests/*/submit`, `books/*/progress`, `layouts/*`) call `requireCsrf(req, session.csrfToken)` using `timingSafeEqual` via `safeEqual()` (`server/src/app.ts:55-60`, `server/src/security.ts:44-49`), paired automatically with `X-CSRF-Token` headers in `src/utils/apiClient.ts:108-110`.

### A08 & A10:2025 — Data Integrity & Exceptional Conditions
- **Fail-Closed Donation Webhooks:** `POST /v1/webhooks/donations` returns `503 webhook_unconfigured` if `DONATION_WEBHOOK_SECRET` is unset and verifies `X-Webhook-Signature` via `verifyWebhookHmac()` (constant-time SHA-256 HMAC over raw request body bytes, `server/src/security.ts:51-64`, `server/src/app.ts:444-477`).
- **Bounded Payloads:** `readRawBody()` enforces strict byte limits (`65,536` bytes default, `262,144` bytes for layout JSON, failing with `413 payload_too_large`) (`server/src/security.ts:130-159`), matching client-side `2 MB` layout and `5 MB` audio caps.

---

## Confirmed Findings (Low Severity — Remediated for Single-Node Deployment)

No **Critical**, **High**, or **Medium** vulnerabilities were found. Both **Low** deployment hardening findings were remediated cleanly:

### 1. `[Low — Remediated] Unconditional Trust of X-Forwarded-For in Rate Limiter (A07 / A02)`
- **Location:** [app.ts](../../server/src/app.ts#L43-L51) and [index.ts](../../server/src/index.ts#L21-L31)
- **Fix Applied:** `getClientIp(req, trustProxy)` ignores `X-Forwarded-For` unless `TRUST_PROXY=true` is explicitly configured in [index.ts](../../server/src/index.ts#L29). Verified in [app.test.ts](../../server/src/app.test.ts#L357-L374) that spoofing rotating `X-Forwarded-For` headers still triggers HTTP `429` brute-force protection.

### 2. `[Low — Remediated for Single Node] Process-Local Rate Limiter Bucket Map (A07 / A10)`
- **Location:** [security.ts](../../server/src/security.ts#L181-L210)
- **Fix Applied:** `RateLimiter.consume()` prunes expired timestamps and empty keys whenever `this.buckets.size > 1000`, preventing unbounded memory growth on single-node SQLite deployments. When scaling out horizontally across multiple API replicas, replace the in-memory `RateLimiter` with Redis `INCR` / sliding-window `ZSET` as specified in [kinetictype-cv-platform.md](../design/kinetictype-cv-platform.md).

---

## Ship / No-Ship Summary

- **VERDICT: SHIP READY (Zero Critical / Zero High / Zero Medium Findings)** for single-node HTTPS deployment and open-source release once production environment variables (`COOKIE_SECURE=true`, `TRUST_PROXY` behind TLS proxy, explicit `ALLOWED_ORIGINS`, and `DONATION_WEBHOOK_SECRET`) are configured.
- **Verified Automated & Live Checks:** `oxlint` (`0 warnings, 0 errors` on 72 files), Vitest (`19` test files, `104` passing tests including OWASP integration & spoofed `X-Forwarded-For` tests in [app.test.ts](../../server/src/app.test.ts)), `tsc -b && vite build`, `npm audit --omit=dev` (`0` vulnerabilities), and live `curl -sS -i` header/CORS probes all passed.
- **Multi-Replica Scale Note:** Swap process-local `RateLimiter` and SQLite `presence` to Redis `ZSET` before running multiple backend instances behind a load balancer.
