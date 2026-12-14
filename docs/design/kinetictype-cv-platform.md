# Design: KineticType CV Cloud Platform & Competitive Arena

A reasoning-driven architecture write-up structured around `system-design-skills` (`requirements-scoping`, `back-of-the-envelope`, `api-design`, `data-storage`, `caching`, `sharded-counters`, `messaging-streaming`, `task-scheduling`, `consistency-coordination`, `blob-store`, `resilience-failure`, `observability`, `architecture-diagram`).

---

## 1. Problem & Scope

KineticType CV transitions from an offline-only browser PWA into a full-stack touch-typing platform featuring a **camera-only `+1` global keystroke leaderboard with macro detection**, **Codeforces-style Daily/Weekly/Monthly per-language competitions**, **live online presence & percentile stats**, **open-source book typing progress sync**, **custom mechanical/MP3/voice sound settings**, and a **donation jar**.

### Functional Requirements
1. **Accounts & Sync:** OAuth login (GitHub / Google) with seamless migration of local `localStorage` profiles, custom keyboard layouts, calibration metadata, and book chapter progress.
2. **Camera-Only `+1` Global Keystroke Leaderboard:** Real-time verified keystroke counter (`+1` per accepted physical webcam keystroke) gated strictly on live MediaPipe CV tracking + server-verified anti-cheat dynamics (excluding Keystroke-Only mode and `DemoHandSimulator`).
3. **Codeforces-Style Contests:** Deterministic **Daily**, **Weekly**, and **Monthly** competitions segmented by language (`60` languages) and escalating difficulty tiers (vocabulary rarity, punctuation density, symbols, mixed case), with CV-verified standings and Elo-like ratings.
4. **Live Community Telemetry:** Online typists count, user top percentile (`Top X%`), personal cumulative hours practiced, and global hours practiced across all users.
5. **Open-Source Books & Custom Content:** Browsable public-domain book catalog with normalized chapters and cross-device bookmark/completion sync.
6. **Support / Donation Jar:** Webhook-verified supporter badge attribution from external tip providers (Buy Me a Coffee / Ko-fi / GitHub Sponsors / Stripe).

### Non-Functional Constraints
- **Scale Target:**
  - *Launch (Phase C1):* **10,000 DAU**, ~500 peak concurrent active typists.
  - *Growth (Phase C2):* **100,000 DAU**, ~5,000 peak concurrent active typists.
- **Latency:** Read APIs `p99 < 150 ms`; verified telemetry batch ingest `p99 < 250 ms`.
- **Availability:** `99.9%` (`~8.77 h/year` downtime budget); local offline typing practice continues at `100%` client availability via the existing PWA Service Worker even during total backend outages.
- **Consistency:**
  - *Global `+1` keystrokes, online count, global hours:* Eventual consistency (`≤ 5 s` lag) is acceptable.
  - *Contest standings & rating updates:* Strong consistency at contest freeze/finalization; idempotent run submission (`Idempotency-Key`).
  - *User profile / book bookmarks:* Read-your-writes consistency.
- **Privacy & Security Hard Constraint:** Raw webcam video frames and full MediaPipe landmark arrays **never** leave the user's browser. Only compact derived CV summary metrics and keystroke timing statistics travel to the backend.

### Explicitly Out of Scope (v1)
- Server-side video streaming or server-side MediaPipe inference.
- Multi-region active-active database writes (single primary region + global CDN edge read caching in v1).
- Synchronous 1v1 real-time PvP race rooms (contests are asynchronous/windowed within Daily/Weekly/Monthly intervals).

---

## 2. Scale Estimates (BOTEC)

*Verified with `back-of-the-envelope/scripts/botec.py`.*

### Assumptions
- **Client Telemetry Batching:** During active camera-tracked typing, the client aggregates verified keystrokes and sends a `1 KB` compact proof batch every ~10 seconds (or on run end), averaging `100` write batches per active user per day (instead of ~6,000 raw per-keystroke HTTP requests/user/day).
- **Peak Multipliers:** `5×` for normal typing write bursts; `10×` for contest finish read spikes (`50` leaderboard/stats reads per DAU per day @ `4 KB`).
- **Session Summaries:** Average `5` completed runs per DAU per day (`~300 B` summary row in SQL).

### Capacity Table

| Workload | Launch (10K DAU) | Growth (100K DAU) | Architectural Implication |
| :--- | :--- | :--- | :--- |
| **Telemetry Batch Writes** | `12` avg / **`58` peak QPS** | `116` avg / **`579` peak QPS** | Single Postgres node handles `~1,000` simple QPS; Redis absorbs hot `+1` increments + idempotency before batching to Postgres |
| **Raw Unbatched Keystrokes (Anti-Pattern)** | `~3,350` req/s @ 500 concurrent | `~33,500` req/s @ 5K concurrent | Proves why **client 10s batching + Redis striped counters** is mandatory to prevent 60× write amplification |
| **Ingress Write Bandwidth** | `59.3 KB/s` peak | `592.6 KB/s` peak | Easily served behind a single L7 load balancer / edge gateway |
| **Raw Batch Storage Growth** | `1.0 GB/day` (`373.8 GB/yr`) | `10.2 GB/day` (`3.7 TB/yr`) | Hot batch audit logs retained `30 days` in Postgres (`~306 GB` at 100K DAU), compacted nightly to R2/S3 Parquet; only `typing_runs` (`~55 GB/yr`) stay permanently in SQL |
| **Leaderboard & Stats Reads** | `6` avg / `58` peak QPS | `58` avg / **`579` peak QPS** (`2.4 MB/s`) | Redis `ZSET` (`<1 ms` reads) + 2–5s CDN/memory micro-caching prevents DB read saturation during contest end |
| **Working Set in RAM** | `< 200 MB` (active leaderboards, online presence, session tokens) | `< 1.5 GB` | Fits comfortably in a single `2–4 GB` Redis instance |

---

## 3. API (Entry Points)

All endpoints sit behind TLS 1.3 (`HTTPS`), require `Accept: application/json`, use `HttpOnly; Secure; SameSite=Lax` session cookies + CSRF header on mutations, and enforce per-IP + per-user Redis token-bucket rate limits.

### Auth & Profile Sync
- **`POST /v1/auth/oauth/:provider`** (`github` | `google`): PKCE code exchange → sets `HttpOnly` session cookie; returns `{ userId, handle, verifiedKeystrokes, rating }`.
- **`POST /v1/profile/sync`**: Uploads migrated `localStorage` calibration metadata, custom layouts (`≤ 2 MB`), and book bookmarks; returns server-canonical state.

### Camera-Only `+1` Telemetry Ingestion
- **`POST /v1/telemetry/batches`**
  - **Headers:** `Idempotency-Key: <uuidv7>`
  - **Rate limit:** `15 req/min/user` (10s batch cadence + run flush headroom)
  - **Request:**
    ```json
    {
      "sessionId": "0193f1a2-...",
      "mode": "30s",
      "language": "en",
      "hasRealCamera": true,
      "isDemoMode": false,
      "keystrokeCount": 42,
      "trustedEventCount": 42,
      "visionTrackedCount": 40,
      "ikiStats": { "meanMs": 148.2, "stdDevMs": 31.4, "minMs": 34.0, "maxBurst500ms": 6 },
      "totalFingerTravelKeys": 28.4,
      "netWpm": 81,
      "durationSec": 10.0
    }
    ```
  - **Response (`200 OK`):**
    ```json
    {
      "accepted": true,
      "verifiedDelta": 42,
      "flags": [],
      "confidenceScore": 0.98,
      "userVerifiedKeystrokes": 18492,
      "globalVerifiedKeystrokes": 429104812
    }
    ```
  - *Failure behavior:* Returns `422` (`eligible: false`, `verifiedDelta: 0`, `flags: [...]`) if `isDemoMode === true`, `!hasRealCamera`, `visionCoverage < 0.75`, `trustedEventCount < keystrokeCount`, `ikiStdDevMs < 8` (over ≥25 intervals), `maxBurst500ms > 28`, or `totalFingerTravelKeys === 0`.

### Leaderboards, Presence & Global Stats
- **`GET /v1/leaderboard/global?scope=keystrokes|wpm|rating&lang=all&cursor=<opaque>&limit=50`**
  - Cursor-paginated (`keyset` on `(score DESC, user_id ASC)` via Redis `ZREVRANGE` + hydrated profile cache).
- **`GET /v1/stats/live`** (plus optional **`GET /v1/stats/stream`** SSE every 3s)
  - **Response (`200 OK`):**
    ```json
    {
      "onlineUsers": 342,
      "globalVerifiedKeystrokes": 429104812,
      "globalHoursPracticed": 194820.4,
      "userHoursPracticed": 42.6,
      "userTopPercentile": 8.4
    }
    ```

### Codeforces-Style Competitions
- **`GET /v1/contests/current?cadence=daily|weekly|monthly&lang=en`**
  - Returns active contest metadata, tier rules (word difficulty tier + punctuation/symbol weight), `startsAt`, `endsAt`, and deterministic `promptSeed` so every entrant in `(contestId, language)` types the exact same challenge.
- **`POST /v1/contests/:contestId/submit`** (requires `Idempotency-Key`, active window, and camera-only CV pass) → scores entry by `(netWpm, accuracyPct, formCompliancePct)` and inserts into contest leaderboard; Elo rating updates run atomically when contest closes.

### Books & Donations
- **`GET /v1/books`** / **`PUT /v1/books/:bookId/progress`**: Signed CDN URLs or static JSON/txt chapters from R2; `PUT` saves `{ chapterIndex, completedChapters, lastTypedChars }` with monotonic timestamp conflict resolution.
- **`POST /v1/webhooks/donations`**: Verifies provider `HMAC-SHA256` signature (`X-Webhook-Signature`), deduplicates `providerEventId`, and activates cosmetic supporter flair.

---

## 4. High-Level Design

```text
[Browser PWA + Local MediaPipe CV]
   ├── (static assets / books / WASM) ──► [Cloudflare CDN / R2 Object Storage]
   └── (HTTPS / SSE via Cloudflare WAF) ──► [Modular Monolith API (Fastify/Hono)]
                                                 ├──► [Redis 7: Striped +1 Counters, Presence, ZSET Leaderboards, Rate Limits]
                                                 ├──► [PostgreSQL 16: Users, Runs, Contests, Ratings, Book Progress]
                                                 └──► [Async Worker / Cron: Flush Counters, Contest Scoring, Percentile Snapshots, Batch Archival → R2]
```

*(See interactive self-contained diagram: [kinetictype-cv-architecture.html](kinetictype-cv-architecture.html).)*

### Component Justification (Tied to §1–§2)
- **Browser PWA + Client MediaPipe CV (`Frontend`):** Satisfies privacy hard constraint (raw webcam frames stay local) and preserves `100%` offline typing availability.
- **Cloudflare CDN + WAF (`Edge`):** Absorbs `579+` peak read QPS for books, static bundle, and cached live stats (`<150 ms` p99), while enforcing TLS 1.3 and DDoS/bot rate limits before origin.
- **Modular Monolith API (`Backend`):** Single deployable TypeScript service with clean internal modules (`auth`, `telemetry`, `contests`, `books`, `donations`). Handles `579` peak write QPS on 1–2 stateless containers without distributed-tracing or microservice network overhead.
- **Redis 7 (`Cache & Sharded Counters`):** Eliminates Postgres hot-row lock contention on global `+1` counter updates via 16 striped keys (`counter:global:keystrokes:{0..15}`), serves `ZSET` leaderboards and `ZREMRANGEBYSCORE` 60-second sliding-window online presence in `<1 ms`, and backs API rate limiters + idempotency keys.
- **PostgreSQL 16 (`Primary Store`):** ACID transactions for OAuth users, `typing_runs`, contest registrations/finalized ratings, and `book_progress`. Partitioned `verified_batches` table on `created_at` with 30-day retention keeps hot DB disk bounded under `350 GB` at 100K DAU.
- **R2 / S3 Object Storage (`Blob Store`):** Stores normalized open-source book chapters, archived telemetry Parquet snapshots (preventing `3.7 TB/yr` SQL bloat), and future moderated community soundpacks.
- **Background Worker / Scheduler (`Async`):** Flushes Redis counter deltas to Postgres every `5 s`, generates deterministic Daily/Weekly/Monthly prompts ahead of round start, computes contest Elo deltas at round close, and updates `user_percentile` buckets every `5 min`.

### Coverage Sweep
- **Media / Blobs:** Handled by R2/S3 (books & archived batches) + client IndexedDB (`soundStorage.ts` for private custom MP3/mic sounds so user voice clips never need server upload in v1).
- **Unique IDs:** Client/API `UUIDv7` (time-sortable, low B-tree page-split overhead in Postgres).
- **Search:** Postgres `pg_trgm` / FTS indexes over `books` (`title`, `author`, `language`) and `custom_layouts` (`name`, `source`); dedicated Elasticsearch/OpenSearch explicitly deferred until catalog exceeds 100K items.
- **Logs & Observability:** Structured JSON logs with `requestId` correlation, OpenTelemetry RED metrics (Rate, Errors, Duration) per route, plus `anti_cheat_reject_rate` and `redis_flush_lag_ms` alerts.

---

## 5. Data Model

### PostgreSQL 16 (Primary Relational Store)
- **`users`**: `id (UUID PK)`, `oauth_provider`, `oauth_sub (UNIQUE)`, `handle (UNIQUE)`, `verified_keystrokes (BIGINT DEFAULT 0)`, `cumulative_seconds (BIGINT DEFAULT 0)`, `elo_rating (INT DEFAULT 1200)`, `supporter_tier (TEXT)`, `created_at`.
- **`typing_runs`**: `id (UUIDv7 PK)`, `user_id (FK)`, `mode`, `language`, `layout_id`, `net_wpm`, `accuracy_pct`, `form_compliance_pct`, `has_real_camera (BOOL)`, `verified_keystrokes_delta (INT)`, `duration_sec`, `created_at`.
  - Index: `(user_id, created_at DESC)`, `(language, net_wpm DESC) WHERE has_real_camera = true`.
- **`verified_batches`** *(range-partitioned monthly by `created_at`, 30-day hot retention)*: `idempotency_key (UUID PK)`, `user_id (FK)`, `session_id`, `accepted (BOOL)`, `verified_delta (INT)`, `iki_std_dev_ms`, `max_burst_500ms`, `vision_coverage_pct`, `flags (TEXT[])`, `created_at`.
- **`global_counters`**: `key (TEXT PK — e.g. 'verified_keystrokes', 'practiced_seconds')`, `value (BIGINT)`, `updated_at`.
- **`contests`**: `id (UUID PK)`, `cadence ('daily'|'weekly'|'monthly')`, `language`, `difficulty_tier`, `prompt_seed`, `starts_at`, `ends_at`, `status ('scheduled'|'active'|'finalized')`.
- **`contest_entries`**: `(contest_id, user_id) PK`, `best_net_wpm`, `accuracy_pct`, `form_compliance_pct`, `rank`, `rating_delta`, `submitted_at`.
  - Index: `(contest_id, best_net_wpm DESC, accuracy_pct DESC, submitted_at ASC)`.
- **`book_progress`**: `(user_id, book_id) PK`, `chapter_index`, `completed_chapters (INT[])`, `last_typed_chars`, `updated_at`.
- **`custom_layouts`**: `id (UUID PK)`, `user_id (FK)`, `name`, `source`, `is_split`, `keys_json (JSONB)`, `is_public (BOOL)`, `updated_at`.

### Redis 7 (Hot Counters, Presence & Leaderboards)
- `counter:global:keystrokes:{0..15}` → `INCRBY` striped counters summed + flushed every `5 s` to `global_counters`.
- `presence:online` (`ZSET`, member = `userId`/`anonSessionId`, score = `unixMs`) → `ZCOUNT` over `[now-60000, +inf]` gives live online count.
- `lb:global:keystrokes` / `lb:global:rating` (`ZSET`) → `ZREVRANK` + `ZCARD` computes live `userTopPercentile` in `O(log N)`.
- `idemp:{userId}:{idempotencyKey}` (`STRING`, TTL `24 h`) → prevents double-counting on client retries.

---

## 6. Key Decisions & Trade-Offs

| Decision | Solves | Worsens | Change it when… |
| :--- | :--- | :--- | :--- |
| **1. Client-side 10s telemetry batching + Redis striped counters** | Eliminates `~33.5k` per-keystroke HTTP req/s and SQL row-lock bottlenecks on global `+1` counter | Adds up to `5–10 s` eventual consistency lag on worldwide totals | Sub-second live key-by-key streaming is explicitly required for 1v1 duels (switch to WebSocket delta frames) |
| **2. Camera-only anti-cheat via compact CV/IKI proofs (never upload video)** | Preserves user webcam privacy, avoids GB/min video ingress bandwidth, still blocks macros & Demo mode | Determined attacker with a physical hardware macro + fake hand video could forge local signals | Anomaly logs show hardware spoofing > `0.5%` of top-100 runs (add periodic signed optical challenge/pose nonce checks) |
| **3. Modular Monolith API (Fastify/Hono) instead of Microservices** | Fastest iteration for 1–3 engineers, zero cross-service RPC latency or distributed Saga complexity | All modules scale together on one deploy artifact | Write QPS exceeds `5,000 QPS` or contest worker CPU spikes starve API threads (split `telemetry-ingest` & `contest-worker` containers first) |
| **4. 30-day Postgres partition retention + R2 Parquet archival for raw batches** | Prevents `3.7 TB/yr` SQL disk growth at 100K DAU while keeping full replay/audit capability in cheap R2 | Auditing batches older than 30 days requires querying archived Parquet instead of live SQL | Compliance or ML training requires multi-year interactive SQL queries (route to ClickHouse / DuckDB over R2) |
| **5. Redis `ZSET` for global rankings & live online presence** | Sub-millisecond `Top X%` percentile lookups and leaderboard paging without `COUNT(*)` SQL scans | Extra stateful Redis dependency + memory footprint (`~1.5 GB` at 100K active ranked users) | Ranked population exceeds `10M` users in RAM (move cold percentiles to periodic Postgres window queries, keep top 100K in Redis) |
| **6. Client-side IndexedDB for custom MP3/mic soundpacks in v1** | Zero server audio storage cost and zero moderation/copyright exposure on personal voice recordings | Custom uploaded sounds don't roam automatically across devices without manual export | Community soundpack sharing launches in v2 (add R2 presigned upload + magic-byte validation + non-executable MIME policy) |

---

## 7. Failure Modes & Degradation

| Dependency / Scenario | Impact Without Mitigation | Degradation & Recovery Path | User Experience |
| :--- | :--- | :--- | :--- |
| **Redis unavailable / restarted** | Rate limits, live online count, and `+1` counter increments fail | Fail-open read fallback to Postgres `global_counters` (cached in API memory for `15 s`); rebuild `lb:*` ZSETs asynchronously from Postgres `users` + `typing_runs` | Typing and saving runs continue uninterrupted; header shows cached global stats and `"Live sync paused"` |
| **PostgreSQL primary failover / timeout** | Login, contest submit, and sync requests error `5xx` | Client queues signed telemetry batches in `localStorage`/IndexedDB with **exponential backoff + jitter** (`2s..60s`) and replays with original `Idempotency-Key`; read endpoints serve stale CDN/Redis leaderboard | Offline typing + local analytics + books work 100% locally; queued `+1` keystrokes sync automatically upon recovery |
| **MediaPipe CDN (`cdn.jsdelivr.net`) unreachable** | Webcam tracking fails to initialize | Service Worker serves cached WASM/model offline; otherwise gracefully falls back to Keystroke-Only mode (excluded from global `+1` leaderboard) | User receives `"Camera tracking unavailable — Keystroke-only mode active"` banner |
| **Contest end thundering herd** | `5,000+` users finish contest simultaneously → DB lock & `GET /standings` spike | Submission uses `Idempotency-Key` + jittered submit (`0–1500 ms`); standings reads served exclusively from Redis `ZSET` cached for `3 s` at CDN | Smooth finish screen; provisional rank displays immediately, finalized Elo updates within ~10s |
| **Bot / macro flood on `/v1/telemetry/batches`** | Fake `+1` keystroke inflation and DB bloat | Edge WAF + Redis token bucket (`15 req/min/user`) drops excess (`429`); anti-cheat scores anomalies before any Redis increment; repeat offenders flagged for shadow-quarantine | Legitimate camera users unaffected; anomalous batches return `accepted: false` without incrementing global score |

---

## 8. Scale Evolution

- **Current Design Bottleneck:** Single-region PostgreSQL primary write capacity (`~1,000` SQL write transactions/sec) and single Redis node memory (`~2–4 GB`).
- **At 10× Growth (100K → 1M DAU, ~5.8K peak batch writes/s):**
  1. Add a **PostgreSQL read replica** dedicated to `/v1/leaderboard` hydration, `/v1/books`, and analytics exports.
  2. Insert **Kafka / SQS / NATS JetStream** between `POST /v1/telemetry/batches` and Postgres `typing_runs` persistence so write bursts flatten smoothly without dropping requests.
  3. Split `telemetry-ingest` into its own horizontally autoscaled service while keeping `contests` + `auth` on the core API.
  4. Move MediaPipe WASM + model bundles onto first-party CDN (`cdn.kinetictype.dev`) for guaranteed availability and SRI control.
- **Signals to Trigger Evolution:** Postgres primary CPU > `65%` sustained, p99 batch ingest > `200 ms`, or Redis memory utilization > `70%`.

---

## 9. Open Questions

1. **Hosting Stack Preference (Founder Decision Point):** Edge-first low-ops (**Cloudflare Workers + Neon/Supabase Postgres + Upstash Redis + R2**) vs. Container stack (**Fly.io / Railway / Hetzner VPS + Dockerized Fastify + Postgres 16 + Redis 7**)?
2. **OAuth Providers:** Launch with **GitHub + Google** OAuth only, or also support Discord / passkeys?
3. **Donation Provider:** Which tip jar platform URL(s) should be wired into `SupportModal.tsx` (`Buy Me a Coffee`, `Ko-fi`, `GitHub Sponsors`, or `Stripe`)?

---

### Validation Gate
- [x] Every row in §6 Key decisions has a **non-empty "Worsens"** and a concrete breaking point.
- [x] §2 estimates carry **units** and state their assumptions (and match `botec.py` output).
- [x] §7 names a **degradation path** for each critical dependency (not just "retry").
- [x] Each component in §4 ties to a **requirement or number** in §1–§2.
- [x] Coverage sweep ran: media, IDs, search, logs, and SLOs each addressed or explicitly deferred.
