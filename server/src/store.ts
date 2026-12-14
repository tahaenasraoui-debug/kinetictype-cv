import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type { BookProgressEntry, ContestDescriptor, RatingTier } from '../../src/types/index.ts';
import {
  computeContestRatingDelta,
  computeContestScore,
  getRatingTier,
} from '../../src/utils/contestCore.ts';
import {
  type ServerAntiCheatResult,
  type ServerTelemetryInput,
  verifyServerTelemetry,
} from './antiCheatServer.ts';
import { generateOpaqueToken, hashPassword, sha256Hex, verifyPassword } from './security.ts';

export interface PublicUser {
  id: string;
  handle: string;
  verifiedKeystrokes: number;
  cumulativeSeconds: number;
  bestWpm: number;
  eloRating: number;
  ratingTier: RatingTier;
  supporterTier: string | null;
  createdAt: number;
}

export interface LiveStatsSnapshot {
  onlineUsers: number;
  globalVerifiedKeystrokes: number;
  globalHoursPracticed: number;
  userHoursPracticed: number | null;
  userVerifiedKeystrokes: number | null;
  userTopPercentile: number | null;
  userRank: number | null;
  totalRankedUsers: number;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  handle: string;
  verifiedKeystrokes: number;
  bestWpm: number;
  eloRating: number;
  ratingTier: RatingTier;
  hoursPracticed: number;
  supporterTier: string | null;
}

export interface ContestStandingEntry {
  rank: number;
  userId: string;
  handle: string;
  bestScore: number;
  bestNetWpm: number;
  accuracyPct: number;
  formCompliancePct: number | null;
  ratingDelta: number;
  eloRating: number;
  ratingTier: RatingTier;
  submittedAt: number;
}

export class KineticTypeStore {
  private db: DatabaseSync;
  private stripedKeystrokes = new Array<number>(16).fill(0);
  private presence = new Map<string, number>();

  constructor(sqlitePath = ':memory:') {
    this.db = new DatabaseSync(sqlitePath);
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA journal_mode = WAL;

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        handle TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        verified_keystrokes INTEGER NOT NULL DEFAULT 0,
        cumulative_seconds REAL NOT NULL DEFAULT 0,
        best_wpm INTEGER NOT NULL DEFAULT 0,
        elo_rating INTEGER NOT NULL DEFAULT 1200,
        supporter_tier TEXT,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        csrf_token TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS global_counters (
        key TEXT PRIMARY KEY,
        value REAL NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS typing_runs (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        mode TEXT NOT NULL,
        language TEXT NOT NULL,
        layout_id TEXT NOT NULL,
        net_wpm INTEGER NOT NULL,
        accuracy_pct INTEGER NOT NULL,
        form_compliance_pct INTEGER,
        has_real_camera INTEGER NOT NULL DEFAULT 0,
        verified_keystrokes_delta INTEGER NOT NULL DEFAULT 0,
        duration_sec REAL NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS verified_batches (
        idempotency_key TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        session_id TEXT NOT NULL,
        accepted INTEGER NOT NULL,
        verified_delta INTEGER NOT NULL,
        iki_std_dev_ms REAL,
        max_burst_500ms INTEGER NOT NULL,
        vision_coverage_pct REAL NOT NULL,
        flags_json TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS contest_entries (
        contest_id TEXT NOT NULL,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        cadence TEXT NOT NULL,
        language TEXT NOT NULL,
        best_score REAL NOT NULL,
        best_net_wpm INTEGER NOT NULL,
        accuracy_pct INTEGER NOT NULL,
        form_compliance_pct INTEGER,
        rating_delta INTEGER NOT NULL DEFAULT 0,
        submitted_at INTEGER NOT NULL,
        PRIMARY KEY (contest_id, user_id)
      );

      CREATE TABLE IF NOT EXISTS contest_submissions_idemp (
        idempotency_key TEXT PRIMARY KEY,
        contest_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        response_json TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS book_progress (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        book_id TEXT NOT NULL,
        chapter_index INTEGER NOT NULL DEFAULT 0,
        completed_chapters_json TEXT NOT NULL DEFAULT '[]',
        last_typed_chars INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, book_id)
      );

      CREATE TABLE IF NOT EXISTS custom_layouts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        source TEXT NOT NULL,
        is_split INTEGER NOT NULL DEFAULT 0,
        layout_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS donation_events (
        provider_event_id TEXT PRIMARY KEY,
        provider TEXT NOT NULL,
        user_handle TEXT,
        amount_cents INTEGER NOT NULL,
        tier TEXT NOT NULL,
        received_at INTEGER NOT NULL
      );
    `);

    const seed = this.db.prepare(
      'INSERT OR IGNORE INTO global_counters (key, value, updated_at) VALUES (?, 0, ?)'
    );
    const now = Date.now();
    seed.run('verified_keystrokes', now);
    seed.run('practiced_seconds', now);
  }

  close(): void {
    this.flushStripedCounters();
    this.db.close();
  }

  private toPublicUser(row: Record<string, unknown>): PublicUser {
    const elo = Number(row.elo_rating ?? 1200);
    return {
      id: String(row.id),
      handle: String(row.handle),
      verifiedKeystrokes: Number(row.verified_keystrokes ?? 0),
      cumulativeSeconds: Number(row.cumulative_seconds ?? 0),
      bestWpm: Number(row.best_wpm ?? 0),
      eloRating: elo,
      ratingTier: getRatingTier(elo),
      supporterTier: row.supporter_tier ? String(row.supporter_tier) : null,
      createdAt: Number(row.created_at ?? 0),
    };
  }

  registerUser(handle: string, password: string): PublicUser {
    const normalized = handle.trim();
    const id = randomUUID();
    const now = Date.now();
    const pwdHash = hashPassword(password);
    this.db
      .prepare(
        `INSERT INTO users (id, handle, password_hash, created_at)
         VALUES (?, ?, ?, ?)`
      )
      .run(id, normalized, pwdHash, now);

    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<
      string,
      unknown
    >;
    return this.toPublicUser(row);
  }

  authenticateUser(handle: string, password: string): PublicUser | null {
    const row = this.db
      .prepare('SELECT * FROM users WHERE LOWER(handle) = LOWER(?)')
      .get(handle.trim()) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (!verifyPassword(password, String(row.password_hash ?? ''))) {
      return null;
    }
    return this.toPublicUser(row);
  }

  createSession(
    userId: string,
    ttlMs = 7 * 24 * 60 * 60 * 1000
  ): {
    token: string;
    csrfToken: string;
    expiresAt: number;
  } {
    const token = generateOpaqueToken(32);
    const csrfToken = generateOpaqueToken(24);
    const tokenHash = sha256Hex(token);
    const now = Date.now();
    const expiresAt = now + ttlMs;
    this.db
      .prepare(
        `INSERT INTO sessions (token_hash, user_id, csrf_token, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(tokenHash, userId, csrfToken, expiresAt, now);
    return { token, csrfToken, expiresAt };
  }

  getSessionByToken(token: string | undefined): {
    user: PublicUser;
    csrfToken: string;
  } | null {
    if (!token) return null;
    const tokenHash = sha256Hex(token);
    const now = Date.now();
    const row = this.db
      .prepare(
        `SELECT s.csrf_token, s.expires_at, u.*
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`
      )
      .get(tokenHash) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (Number(row.expires_at ?? 0) <= now) {
      this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
      return null;
    }
    return {
      user: this.toPublicUser(row),
      csrfToken: String(row.csrf_token),
    };
  }

  revokeSession(token: string | undefined): void {
    if (!token) return;
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256Hex(token));
  }

  recordHeartbeat(clientKey: string, now = Date.now()): number {
    this.presence.set(clientKey, now);
    const cutoff = now - 60_000;
    for (const [k, ts] of this.presence.entries()) {
      if (ts < cutoff) this.presence.delete(k);
    }
    return this.presence.size;
  }

  flushStripedCounters(): void {
    let delta = 0;
    for (let i = 0; i < this.stripedKeystrokes.length; i++) {
      delta += this.stripedKeystrokes[i];
      this.stripedKeystrokes[i] = 0;
    }
    if (delta > 0) {
      this.db
        .prepare('UPDATE global_counters SET value = value + ?, updated_at = ? WHERE key = ?')
        .run(delta, Date.now(), 'verified_keystrokes');
    }
  }

  private getPendingStripedKeystrokes(): number {
    let total = 0;
    for (const val of this.stripedKeystrokes) total += val;
    return total;
  }

  ingestTelemetryBatch(
    userId: string,
    idempotencyKey: string,
    payload: ServerTelemetryInput,
    layoutId = 'QWERTY_ANSI'
  ): ServerAntiCheatResult & {
    userVerifiedKeystrokes: number;
    globalVerifiedKeystrokes: number;
  } {
    const existing = this.db
      .prepare('SELECT * FROM verified_batches WHERE idempotency_key = ?')
      .get(idempotencyKey) as Record<string, unknown> | undefined;

    if (existing) {
      const userRow = this.db
        .prepare('SELECT verified_keystrokes FROM users WHERE id = ?')
        .get(userId) as Record<string, unknown> | undefined;
      const globalRow = this.db
        .prepare('SELECT value FROM global_counters WHERE key = ?')
        .get('verified_keystrokes') as Record<string, unknown>;
      return {
        accepted: Boolean(existing.accepted),
        verifiedDelta: Number(existing.verified_delta ?? 0),
        flags: JSON.parse(String(existing.flags_json ?? '[]')),
        visionCoveragePct: Number(existing.vision_coverage_pct ?? 0),
        confidenceScore: existing.accepted ? 1 : 0,
        userVerifiedKeystrokes: Number(userRow?.verified_keystrokes ?? 0),
        globalVerifiedKeystrokes:
          Number(globalRow?.value ?? 0) + this.getPendingStripedKeystrokes(),
      };
    }

    const verdict = verifyServerTelemetry(payload);
    const now = Date.now();
    const safeDur = Math.max(0, Math.min(3600, payload.durationSec || 0));

    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db
        .prepare(
          `INSERT INTO verified_batches (
            idempotency_key, user_id, session_id, accepted, verified_delta,
            iki_std_dev_ms, max_burst_500ms, vision_coverage_pct, flags_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          idempotencyKey,
          userId,
          payload.sessionId,
          verdict.accepted ? 1 : 0,
          verdict.verifiedDelta,
          payload.ikiStats?.stdDevMs ?? null,
          payload.ikiStats?.maxBurst500ms ?? 0,
          verdict.visionCoveragePct,
          JSON.stringify(verdict.flags),
          now
        );

      if (verdict.accepted && verdict.verifiedDelta > 0) {
        const stripe =
          Math.abs(payload.sessionId.charCodeAt(0) || 0) % this.stripedKeystrokes.length;
        this.stripedKeystrokes[stripe] += verdict.verifiedDelta;

        this.db
          .prepare(
            `UPDATE users
             SET verified_keystrokes = verified_keystrokes + ?,
                 cumulative_seconds = cumulative_seconds + ?,
                 best_wpm = MAX(best_wpm, ?)
             WHERE id = ?`
          )
          .run(verdict.verifiedDelta, safeDur, Math.max(0, Math.round(payload.netWpm)), userId);

        this.db
          .prepare('UPDATE global_counters SET value = value + ?, updated_at = ? WHERE key = ?')
          .run(safeDur, now, 'practiced_seconds');

        this.db
          .prepare(
            `INSERT INTO typing_runs (
              id, user_id, mode, language, layout_id, net_wpm, accuracy_pct,
              form_compliance_pct, has_real_camera, verified_keystrokes_delta, duration_sec, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
          )
          .run(
            randomUUID(),
            userId,
            payload.mode,
            payload.language,
            layoutId,
            Math.max(0, Math.round(payload.netWpm)),
            100,
            Math.round(verdict.visionCoveragePct),
            verdict.verifiedDelta,
            safeDur,
            now
          );
      }

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    const userRow = this.db
      .prepare('SELECT verified_keystrokes FROM users WHERE id = ?')
      .get(userId) as Record<string, unknown>;
    const globalRow = this.db
      .prepare('SELECT value FROM global_counters WHERE key = ?')
      .get('verified_keystrokes') as Record<string, unknown>;

    return {
      ...verdict,
      userVerifiedKeystrokes: Number(userRow.verified_keystrokes ?? 0),
      globalVerifiedKeystrokes: Number(globalRow?.value ?? 0) + this.getPendingStripedKeystrokes(),
    };
  }

  recordPracticeHours(
    userId: string,
    durationSec: number
  ): {
    userHoursPracticed: number;
    globalHoursPracticed: number;
  } {
    const safeSec = Math.max(1, Math.min(3600, durationSec));
    const now = Date.now();
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db
        .prepare('UPDATE users SET cumulative_seconds = cumulative_seconds + ? WHERE id = ?')
        .run(safeSec, userId);
      this.db
        .prepare('UPDATE global_counters SET value = value + ?, updated_at = ? WHERE key = ?')
        .run(safeSec, now, 'practiced_seconds');
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    const u = this.db.prepare('SELECT cumulative_seconds FROM users WHERE id = ?').get(userId) as
      Record<string, unknown> | undefined;
    const g = this.db
      .prepare('SELECT value FROM global_counters WHERE key = ?')
      .get('practiced_seconds') as Record<string, unknown> | undefined;
    return {
      userHoursPracticed: Math.round((Number(u?.cumulative_seconds ?? 0) / 3600) * 100) / 100,
      globalHoursPracticed: Math.round((Number(g?.value ?? 0) / 3600) * 100) / 100,
    };
  }

  getLiveStats(userId?: string, now = Date.now()): LiveStatsSnapshot {
    const cutoff = now - 60_000;
    let onlineUsers = 0;
    for (const [k, ts] of this.presence.entries()) {
      if (ts < cutoff) this.presence.delete(k);
      else onlineUsers += 1;
    }

    const keysRow = this.db
      .prepare('SELECT value FROM global_counters WHERE key = ?')
      .get('verified_keystrokes') as Record<string, unknown> | undefined;
    const secRow = this.db
      .prepare('SELECT value FROM global_counters WHERE key = ?')
      .get('practiced_seconds') as Record<string, unknown> | undefined;

    const globalVerifiedKeystrokes =
      Number(keysRow?.value ?? 0) + this.getPendingStripedKeystrokes();
    const globalHoursPracticed = Math.round((Number(secRow?.value ?? 0) / 3600) * 100) / 100;

    const totalRow = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM users WHERE verified_keystrokes > 0')
      .get() as Record<string, unknown>;
    const totalRankedUsers = Number(totalRow?.cnt ?? 0);

    let userHoursPracticed: number | null = null;
    let userVerifiedKeystrokes: number | null = null;
    let userTopPercentile: number | null = null;
    let userRank: number | null = null;

    if (userId) {
      const userRow = this.db
        .prepare('SELECT cumulative_seconds, verified_keystrokes FROM users WHERE id = ?')
        .get(userId) as Record<string, unknown> | undefined;
      if (userRow) {
        userHoursPracticed =
          Math.round((Number(userRow.cumulative_seconds ?? 0) / 3600) * 100) / 100;
        userVerifiedKeystrokes = Number(userRow.verified_keystrokes ?? 0);
        if (userVerifiedKeystrokes > 0 && totalRankedUsers > 0) {
          const aboveRow = this.db
            .prepare('SELECT COUNT(*) AS cnt FROM users WHERE verified_keystrokes > ?')
            .get(userVerifiedKeystrokes) as Record<string, unknown>;
          userRank = Number(aboveRow?.cnt ?? 0) + 1;
          userTopPercentile = Math.max(0.1, Math.round((userRank / totalRankedUsers) * 1000) / 10);
        }
      }
    }

    return {
      onlineUsers,
      globalVerifiedKeystrokes,
      globalHoursPracticed,
      userHoursPracticed,
      userVerifiedKeystrokes,
      userTopPercentile,
      userRank,
      totalRankedUsers,
    };
  }

  getGlobalLeaderboard(
    scope: 'keystrokes' | 'wpm' | 'rating',
    cursor = 0,
    limit = 25
  ): { entries: LeaderboardEntry[]; nextCursor: number | null } {
    const safeOffset = Math.max(0, Math.floor(cursor));
    const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
    const orderBy =
      scope === 'wpm'
        ? 'best_wpm DESC, verified_keystrokes DESC, id ASC'
        : scope === 'rating'
          ? 'elo_rating DESC, verified_keystrokes DESC, id ASC'
          : 'verified_keystrokes DESC, best_wpm DESC, id ASC';

    const rows = this.db
      .prepare(
        `SELECT id, handle, verified_keystrokes, best_wpm, elo_rating, cumulative_seconds, supporter_tier
         FROM users
         ORDER BY ${orderBy}
         LIMIT ? OFFSET ?`
      )
      .all(safeLimit + 1, safeOffset) as Record<string, unknown>[];

    const hasMore = rows.length > safeLimit;
    const slice = hasMore ? rows.slice(0, safeLimit) : rows;

    const entries: LeaderboardEntry[] = slice.map((r, idx) => {
      const elo = Number(r.elo_rating ?? 1200);
      return {
        rank: safeOffset + idx + 1,
        userId: String(r.id),
        handle: String(r.handle),
        verifiedKeystrokes: Number(r.verified_keystrokes ?? 0),
        bestWpm: Number(r.best_wpm ?? 0),
        eloRating: elo,
        ratingTier: getRatingTier(elo),
        hoursPracticed: Math.round((Number(r.cumulative_seconds ?? 0) / 3600) * 100) / 100,
        supporterTier: r.supporter_tier ? String(r.supporter_tier) : null,
      };
    });

    return {
      entries,
      nextCursor: hasMore ? safeOffset + safeLimit : null,
    };
  }

  submitContestEntry(params: {
    userId: string;
    idempotencyKey: string;
    contest: ContestDescriptor;
    telemetry: ServerTelemetryInput;
    netWpm: number;
    accuracyPct: number;
    formCompliancePct: number | null;
  }): {
    accepted: boolean;
    flags: string[];
    score: number;
    ratingDelta: number;
    newEloRating: number;
    ratingTier: RatingTier;
  } {
    const existing = this.db
      .prepare('SELECT response_json FROM contest_submissions_idemp WHERE idempotency_key = ?')
      .get(params.idempotencyKey) as Record<string, unknown> | undefined;

    if (existing) {
      return JSON.parse(String(existing.response_json));
    }

    const telemetryRes = this.ingestTelemetryBatch(
      params.userId,
      `contest_${params.idempotencyKey}`,
      params.telemetry
    );

    const userRow = this.db
      .prepare('SELECT elo_rating FROM users WHERE id = ?')
      .get(params.userId) as Record<string, unknown>;
    const currentRating = Number(userRow?.elo_rating ?? 1200);

    if (!telemetryRes.accepted) {
      const rejectedResp = {
        accepted: false,
        flags: telemetryRes.flags,
        score: 0,
        ratingDelta: 0,
        newEloRating: currentRating,
        ratingTier: getRatingTier(currentRating),
      };
      this.db
        .prepare(
          `INSERT INTO contest_submissions_idemp (idempotency_key, contest_id, user_id, response_json, created_at)
           VALUES (?, ?, ?, ?, ?)`
        )
        .run(
          params.idempotencyKey,
          params.contest.id,
          params.userId,
          JSON.stringify(rejectedResp),
          Date.now()
        );
      return rejectedResp;
    }

    const safeWpm = Math.max(0, Math.min(260, Math.round(params.netWpm)));
    const safeAcc = Math.max(0, Math.min(100, Math.round(params.accuracyPct)));
    const safeForm =
      params.formCompliancePct !== null
        ? Math.max(0, Math.min(100, Math.round(params.formCompliancePct)))
        : null;
    const score = computeContestScore(safeWpm, safeAcc, safeForm);

    const avgRow = this.db
      .prepare('SELECT AVG(best_score) AS avg_score FROM contest_entries WHERE contest_id = ?')
      .get(params.contest.id) as Record<string, unknown> | undefined;
    const fieldAvg = Number(avgRow?.avg_score ?? 65) || 65;

    const prevEntry = this.db
      .prepare(
        'SELECT best_score, rating_delta FROM contest_entries WHERE contest_id = ? AND user_id = ?'
      )
      .get(params.contest.id, params.userId) as Record<string, unknown> | undefined;

    let ratingDelta = 0;
    let newEloRating = currentRating;
    const now = Date.now();

    this.db.exec('BEGIN IMMEDIATE');
    try {
      if (!prevEntry) {
        ratingDelta = computeContestRatingDelta(currentRating, score, fieldAvg);
        newEloRating = Math.max(400, currentRating + ratingDelta);
        this.db
          .prepare('UPDATE users SET elo_rating = ? WHERE id = ?')
          .run(newEloRating, params.userId);
        this.db
          .prepare(
            `INSERT INTO contest_entries (
              contest_id, user_id, cadence, language, best_score, best_net_wpm,
              accuracy_pct, form_compliance_pct, rating_delta, submitted_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            params.contest.id,
            params.userId,
            params.contest.cadence,
            params.contest.language,
            score,
            safeWpm,
            safeAcc,
            safeForm,
            ratingDelta,
            now
          );
      } else if (score > Number(prevEntry.best_score ?? 0)) {
        ratingDelta = Number(prevEntry.rating_delta ?? 0);
        this.db
          .prepare(
            `UPDATE contest_entries
             SET best_score = ?, best_net_wpm = ?, accuracy_pct = ?, form_compliance_pct = ?, submitted_at = ?
             WHERE contest_id = ? AND user_id = ?`
          )
          .run(score, safeWpm, safeAcc, safeForm, now, params.contest.id, params.userId);
      } else {
        ratingDelta = Number(prevEntry.rating_delta ?? 0);
      }

      const acceptedResp = {
        accepted: true,
        flags: [] as string[],
        score,
        ratingDelta,
        newEloRating,
        ratingTier: getRatingTier(newEloRating),
      };
      this.db
        .prepare(
          `INSERT INTO contest_submissions_idemp (idempotency_key, contest_id, user_id, response_json, created_at)
           VALUES (?, ?, ?, ?, ?)`
        )
        .run(
          params.idempotencyKey,
          params.contest.id,
          params.userId,
          JSON.stringify(acceptedResp),
          now
        );
      this.db.exec('COMMIT');
      return acceptedResp;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  getContestStandings(contestId: string, limit = 50): ContestStandingEntry[] {
    const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
    const rows = this.db
      .prepare(
        `SELECT ce.*, u.handle, u.elo_rating
         FROM contest_entries ce
         JOIN users u ON u.id = ce.user_id
         WHERE ce.contest_id = ?
         ORDER BY ce.best_score DESC, ce.best_net_wpm DESC, ce.submitted_at ASC
         LIMIT ?`
      )
      .all(contestId, safeLimit) as Record<string, unknown>[];

    return rows.map((r, idx) => {
      const elo = Number(r.elo_rating ?? 1200);
      return {
        rank: idx + 1,
        userId: String(r.user_id),
        handle: String(r.handle),
        bestScore: Number(r.best_score ?? 0),
        bestNetWpm: Number(r.best_net_wpm ?? 0),
        accuracyPct: Number(r.accuracy_pct ?? 0),
        formCompliancePct:
          r.form_compliance_pct !== null && r.form_compliance_pct !== undefined
            ? Number(r.form_compliance_pct)
            : null,
        ratingDelta: Number(r.rating_delta ?? 0),
        eloRating: elo,
        ratingTier: getRatingTier(elo),
        submittedAt: Number(r.submitted_at ?? 0),
      };
    });
  }

  getBookProgress(userId: string): Record<string, BookProgressEntry> {
    const rows = this.db
      .prepare('SELECT * FROM book_progress WHERE user_id = ?')
      .all(userId) as Record<string, unknown>[];
    const out: Record<string, BookProgressEntry> = {};
    for (const r of rows) {
      out[String(r.book_id)] = {
        chapterIndex: Number(r.chapter_index ?? 0),
        completedChapters: JSON.parse(String(r.completed_chapters_json ?? '[]')),
        lastTypedChars: Number(r.last_typed_chars ?? 0),
        updatedAt: Number(r.updated_at ?? 0),
      };
    }
    return out;
  }

  upsertBookProgress(userId: string, bookId: string, entry: BookProgressEntry): BookProgressEntry {
    const safeIdx = Math.max(0, Math.floor(entry.chapterIndex));
    const safeCompleted = Array.isArray(entry.completedChapters)
      ? entry.completedChapters.filter((n) => Number.isInteger(n) && n >= 0).slice(0, 200)
      : [];
    const safeChars = Math.max(0, Math.floor(entry.lastTypedChars));
    const now = Date.now();
    this.db
      .prepare(
        `INSERT INTO book_progress (user_id, book_id, chapter_index, completed_chapters_json, last_typed_chars, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (user_id, book_id) DO UPDATE SET
           chapter_index = excluded.chapter_index,
           completed_chapters_json = excluded.completed_chapters_json,
           last_typed_chars = excluded.last_typed_chars,
           updated_at = excluded.updated_at`
      )
      .run(userId, bookId, safeIdx, JSON.stringify(safeCompleted), safeChars, now);
    return {
      chapterIndex: safeIdx,
      completedChapters: safeCompleted,
      lastTypedChars: safeChars,
      updatedAt: now,
    };
  }

  listCustomLayouts(userId: string): unknown[] {
    const rows = this.db
      .prepare('SELECT layout_json FROM custom_layouts WHERE user_id = ? ORDER BY updated_at DESC')
      .all(userId) as Record<string, unknown>[];
    return rows.map((r) => JSON.parse(String(r.layout_json)));
  }

  upsertCustomLayout(
    userId: string,
    layoutId: string,
    payload: { name: string; source: string; isSplit: boolean; layoutJson: unknown }
  ): { ok: true } | { ok: false; status: number; error: string } {
    const existing = this.db
      .prepare('SELECT user_id FROM custom_layouts WHERE id = ?')
      .get(layoutId) as Record<string, unknown> | undefined;
    if (existing && String(existing.user_id) !== userId) {
      return {
        ok: false,
        status: 403,
        error: 'Cannot modify a custom layout owned by another user.',
      };
    }
    const now = Date.now();
    this.db
      .prepare(
        `INSERT INTO custom_layouts (id, user_id, name, source, is_split, layout_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET
           name = excluded.name,
           source = excluded.source,
           is_split = excluded.is_split,
           layout_json = excluded.layout_json,
           updated_at = excluded.updated_at`
      )
      .run(
        layoutId,
        userId,
        payload.name,
        payload.source,
        payload.isSplit ? 1 : 0,
        JSON.stringify(payload.layoutJson),
        now
      );
    return { ok: true };
  }

  recordDonationWebhook(params: {
    providerEventId: string;
    provider: string;
    userHandle: string | null;
    amountCents: number;
    tier: string;
  }): { duplicate: boolean; upgradedHandle: string | null } {
    const existing = this.db
      .prepare('SELECT provider_event_id FROM donation_events WHERE provider_event_id = ?')
      .get(params.providerEventId);
    if (existing) {
      return { duplicate: true, upgradedHandle: null };
    }

    const now = Date.now();
    let upgradedHandle: string | null = null;
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db
        .prepare(
          `INSERT INTO donation_events (provider_event_id, provider, user_handle, amount_cents, tier, received_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(
          params.providerEventId,
          params.provider,
          params.userHandle,
          Math.max(0, Math.round(params.amountCents)),
          params.tier,
          now
        );

      if (params.userHandle) {
        const res = this.db
          .prepare('UPDATE users SET supporter_tier = ? WHERE LOWER(handle) = LOWER(?)')
          .run(params.tier, params.userHandle.trim());
        if (Number(res.changes ?? 0) > 0) {
          upgradedHandle = params.userHandle.trim();
        }
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return { duplicate: false, upgradedHandle };
  }
}
