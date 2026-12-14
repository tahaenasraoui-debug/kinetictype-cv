import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { ContestCadence, LanguageCode } from '../../src/types/index.ts';
import { getActiveContestDescriptor, getAllActiveContests } from '../../src/utils/contestCore.ts';
import type { ServerTelemetryInput } from './antiCheatServer.ts';
import {
  HttpError,
  RateLimiter,
  applySecurityHeaders,
  buildSessionCookie,
  parseCookies,
  readJsonBody,
  safeEqual,
  verifyWebhookHmac,
} from './security.ts';
import { KineticTypeStore } from './store.ts';

const SESSION_COOKIE = 'kt_session';
const SESSION_TTL_SEC = 7 * 24 * 60 * 60;
const HANDLE_RE = /^[a-zA-Z0-9_-]{3,24}$/;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const VALID_CADENCES = new Set<ContestCadence>(['daily', 'weekly', 'monthly']);

export interface AppConfig {
  store: KineticTypeStore;
  allowedOrigins?: string[];
  isSecureCookie?: boolean;
  trustProxy?: boolean;
  donationWebhookSecret?: string;
  rateLimiter?: RateLimiter;
}

export interface ApiAppInstance {
  server: Server;
  cleanup: () => void;
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

function getClientIp(req: IncomingMessage, trustProxy: boolean): string {
  if (trustProxy) {
    const fwd = req.headers['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd.trim()) {
      return fwd.split(',')[0].trim();
    }
  }
  return req.socket.remoteAddress ?? '127.0.0.1';
}

function getHeaderString(req: IncomingMessage, name: string): string {
  const val = req.headers[name.toLowerCase()];
  return typeof val === 'string' ? val : '';
}

function requireCsrf(req: IncomingMessage, expectedCsrf: string): void {
  const provided = getHeaderString(req, 'x-csrf-token');
  if (!provided || !safeEqual(provided, expectedCsrf)) {
    throw new HttpError(403, 'csrf_invalid', 'Missing or invalid CSRF token.');
  }
}

function requireIdempotencyKey(req: IncomingMessage): string {
  const key = getHeaderString(req, 'idempotency-key').trim();
  if (key.length < 8 || key.length > 128) {
    throw new HttpError(
      400,
      'missing_idempotency_key',
      'Idempotency-Key header (8..128 chars) is required.'
    );
  }
  return key;
}

export function createApiApp(config: AppConfig): ApiAppInstance {
  const store = config.store;
  const allowedOrigins = new Set(
    config.allowedOrigins ?? [
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'https://tahaenasraoui-debug.github.io',
    ]
  );
  const isSecure = config.isSecureCookie ?? false;
  const trustProxy = config.trustProxy ?? false;
  const limiter = config.rateLimiter ?? new RateLimiter();
  const activeSseTimers = new Set<ReturnType<typeof setInterval>>();

  const flushTimer = setInterval(() => {
    store.flushStripedCounters();
  }, 5000);
  flushTimer.unref?.();

  const server = createServer(async (req, res) => {
    const requestOrigin = getHeaderString(req, 'origin') || undefined;
    applySecurityHeaders(res, requestOrigin, allowedOrigins, isSecure);

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    const clientIp = getClientIp(req, trustProxy);
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const path = url.pathname;
    const method = req.method ?? 'GET';

    try {
      if (!limiter.consume(`general:${clientIp}`, 120, 60_000)) {
        throw new HttpError(429, 'rate_limited', 'Too many requests. Slow down.');
      }

      // 1. Health
      if (method === 'GET' && path === '/v1/health') {
        sendJson(res, 200, { ok: true, service: 'kinetictype-cv-api' });
        return;
      }

      // 2. Auth: Register / Login / Logout / Me
      if (method === 'POST' && path === '/v1/auth/register') {
        if (!limiter.consume(`auth:${clientIp}`, 10, 60_000)) {
          throw new HttpError(429, 'rate_limited', 'Too many auth attempts.');
        }
        const { data } = await readJsonBody<{ handle?: string; password?: string }>(req);
        const handle = typeof data.handle === 'string' ? data.handle.trim() : '';
        const password = typeof data.password === 'string' ? data.password : '';
        if (!HANDLE_RE.test(handle)) {
          throw new HttpError(
            400,
            'invalid_handle',
            'Handle must be 3-24 characters (letters, numbers, _, -).'
          );
        }
        if (password.length < 8 || password.length > 128) {
          throw new HttpError(
            400,
            'invalid_password',
            'Password must be between 8 and 128 characters.'
          );
        }
        let user;
        try {
          user = store.registerUser(handle, password);
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          if (msg.includes('UNIQUE')) {
            throw new HttpError(409, 'handle_taken', 'That handle is already registered.');
          }
          throw err;
        }
        const sess = store.createSession(user.id, SESSION_TTL_SEC * 1000);
        res.setHeader(
          'Set-Cookie',
          buildSessionCookie(SESSION_COOKIE, sess.token, SESSION_TTL_SEC, isSecure)
        );
        sendJson(res, 201, { user, csrfToken: sess.csrfToken });
        return;
      }

      if (method === 'POST' && path === '/v1/auth/login') {
        if (!limiter.consume(`auth:${clientIp}`, 10, 60_000)) {
          throw new HttpError(429, 'rate_limited', 'Too many login attempts.');
        }
        const { data } = await readJsonBody<{ handle?: string; password?: string }>(req);
        const handle = typeof data.handle === 'string' ? data.handle.trim() : '';
        const password = typeof data.password === 'string' ? data.password : '';
        const user = store.authenticateUser(handle, password);
        if (!user) {
          throw new HttpError(401, 'invalid_credentials', 'Invalid handle or password.');
        }
        const sess = store.createSession(user.id, SESSION_TTL_SEC * 1000);
        res.setHeader(
          'Set-Cookie',
          buildSessionCookie(SESSION_COOKIE, sess.token, SESSION_TTL_SEC, isSecure)
        );
        sendJson(res, 200, { user, csrfToken: sess.csrfToken });
        return;
      }

      const cookies = parseCookies(req.headers.cookie);
      const session = store.getSessionByToken(cookies[SESSION_COOKIE]);

      if (method === 'POST' && path === '/v1/auth/logout') {
        if (!session) {
          throw new HttpError(401, 'unauthorized', 'Not signed in.');
        }
        requireCsrf(req, session.csrfToken);
        store.revokeSession(cookies[SESSION_COOKIE]);
        res.setHeader('Set-Cookie', buildSessionCookie(SESSION_COOKIE, '', 0, isSecure));
        sendJson(res, 200, { ok: true });
        return;
      }

      if (method === 'GET' && path === '/v1/auth/me') {
        if (!session) {
          sendJson(res, 200, { user: null, csrfToken: null });
          return;
        }
        sendJson(res, 200, { user: session.user, csrfToken: session.csrfToken });
        return;
      }

      // 3. Live presence, online count, top percentile & global hours
      if (method === 'POST' && path === '/v1/presence/heartbeat') {
        const { data } = await readJsonBody<{ clientId?: string }>(req);
        const clientId =
          typeof data.clientId === 'string' && SAFE_ID_RE.test(data.clientId)
            ? data.clientId
            : clientIp;
        const key = session ? `u:${session.user.id}` : `a:${clientId}`;
        const onlineUsers = store.recordHeartbeat(key);
        sendJson(res, 200, { onlineUsers });
        return;
      }

      if (method === 'GET' && path === '/v1/stats/live') {
        sendJson(res, 200, store.getLiveStats(session?.user.id));
        return;
      }

      if (method === 'GET' && path === '/v1/stats/stream') {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        const push = () => {
          const snap = store.getLiveStats(session?.user.id);
          res.write(`data: ${JSON.stringify(snap)}\n\n`);
        };
        push();
        const timer = setInterval(push, 5000);
        activeSseTimers.add(timer);
        req.on('close', () => {
          clearInterval(timer);
          activeSseTimers.delete(timer);
        });
        return;
      }

      // 4. Camera-only +1 Keystroke Telemetry & Practice Hours
      if (method === 'POST' && path === '/v1/telemetry/batches') {
        if (!session) {
          throw new HttpError(401, 'unauthorized', 'Sign in to submit +1 global keystrokes.');
        }
        requireCsrf(req, session.csrfToken);
        if (!limiter.consume(`telemetry:${session.user.id}`, 20, 60_000)) {
          throw new HttpError(429, 'rate_limited', 'Telemetry submission limit exceeded.');
        }
        const idempotencyKey = requireIdempotencyKey(req);
        const { data } = await readJsonBody<ServerTelemetryInput & { layoutId?: string }>(req);
        const result = store.ingestTelemetryBatch(
          session.user.id,
          idempotencyKey,
          data,
          typeof data.layoutId === 'string' ? data.layoutId : 'QWERTY_ANSI'
        );
        const status = result.accepted ? 200 : 422;
        sendJson(res, status, result);
        return;
      }

      if (method === 'POST' && path === '/v1/practice/hours') {
        if (!session) {
          throw new HttpError(401, 'unauthorized', 'Sign in to sync practice hours.');
        }
        requireCsrf(req, session.csrfToken);
        const { data } = await readJsonBody<{ durationSec?: number }>(req);
        const durationSec = Number(data.durationSec ?? 0);
        if (!Number.isFinite(durationSec) || durationSec <= 0) {
          throw new HttpError(400, 'invalid_duration', 'durationSec must be a positive number.');
        }
        const stats = store.recordPracticeHours(session.user.id, durationSec);
        sendJson(res, 200, stats);
        return;
      }

      // 5. Worldwide Leaderboard
      if (method === 'GET' && path === '/v1/leaderboard/global') {
        const rawScope = url.searchParams.get('scope') ?? 'keystrokes';
        const scope =
          rawScope === 'wpm' || rawScope === 'rating' ? rawScope : ('keystrokes' as const);
        const cursor = Number(url.searchParams.get('cursor') ?? '0') || 0;
        const limit = Number(url.searchParams.get('limit') ?? '25') || 25;
        sendJson(res, 200, store.getGlobalLeaderboard(scope, cursor, limit));
        return;
      }

      // 6. Codeforces-Style Daily / Weekly / Monthly Competitions
      if (method === 'GET' && path === '/v1/contests/current') {
        const lang = (url.searchParams.get('lang') ?? 'en') as LanguageCode;
        const rawCadence = url.searchParams.get('cadence');
        if (rawCadence && VALID_CADENCES.has(rawCadence as ContestCadence)) {
          const contest = getActiveContestDescriptor(rawCadence as ContestCadence, lang);
          const standings = store.getContestStandings(contest.id, 25);
          sendJson(res, 200, { contests: [contest], standings });
          return;
        }
        const contests = getAllActiveContests(lang);
        const standingsByContest = Object.fromEntries(
          contests.map((c) => [c.id, store.getContestStandings(c.id, 20)])
        );
        sendJson(res, 200, { contests, standingsByContest });
        return;
      }

      const standingsMatch = /^\/v1\/contests\/([^/]+)\/standings$/.exec(path);
      if (method === 'GET' && standingsMatch) {
        const contestId = decodeURIComponent(standingsMatch[1]);
        const limit = Number(url.searchParams.get('limit') ?? '50') || 50;
        sendJson(res, 200, {
          contestId,
          standings: store.getContestStandings(contestId, limit),
        });
        return;
      }

      const submitMatch = /^\/v1\/contests\/([^/]+)\/submit$/.exec(path);
      if (method === 'POST' && submitMatch) {
        if (!session) {
          throw new HttpError(401, 'unauthorized', 'Sign in to submit contest entries.');
        }
        requireCsrf(req, session.csrfToken);
        if (!limiter.consume(`contests:${session.user.id}`, 15, 60_000)) {
          throw new HttpError(429, 'rate_limited', 'Contest submission limit exceeded.');
        }
        const idempotencyKey = requireIdempotencyKey(req);
        const contestId = decodeURIComponent(submitMatch[1]);
        const parts = contestId.split(':');
        if (parts.length !== 3 || !VALID_CADENCES.has(parts[0] as ContestCadence)) {
          throw new HttpError(400, 'invalid_contest_id', 'Invalid contest identifier.');
        }
        const cadence = parts[0] as ContestCadence;
        const lang = parts[2] as LanguageCode;
        const expectedContest = getActiveContestDescriptor(cadence, lang);
        if (expectedContest.id !== contestId) {
          throw new HttpError(409, 'contest_window_closed', 'This contest round is not active.');
        }

        const { data } = await readJsonBody<{
          telemetry?: ServerTelemetryInput;
          netWpm?: number;
          accuracyPct?: number;
          formCompliancePct?: number | null;
        }>(req);

        if (!data.telemetry) {
          throw new HttpError(400, 'missing_telemetry', 'Camera telemetry payload is required.');
        }

        const result = store.submitContestEntry({
          userId: session.user.id,
          idempotencyKey,
          contest: expectedContest,
          telemetry: data.telemetry,
          netWpm: Number(data.netWpm ?? 0),
          accuracyPct: Number(data.accuracyPct ?? 0),
          formCompliancePct:
            typeof data.formCompliancePct === 'number' ? data.formCompliancePct : null,
        });

        sendJson(res, result.accepted ? 200 : 422, result);
        return;
      }

      // 7. Book Progress Cloud Sync (ownership scoped by session.user.id)
      if (method === 'GET' && path === '/v1/books/progress') {
        if (!session) {
          throw new HttpError(401, 'unauthorized', 'Sign in to load synced book progress.');
        }
        sendJson(res, 200, { progress: store.getBookProgress(session.user.id) });
        return;
      }

      const bookMatch = /^\/v1\/books\/([^/]+)\/progress$/.exec(path);
      if (method === 'PUT' && bookMatch) {
        if (!session) {
          throw new HttpError(401, 'unauthorized', 'Sign in to save book progress.');
        }
        requireCsrf(req, session.csrfToken);
        const bookId = decodeURIComponent(bookMatch[1]);
        if (!SAFE_ID_RE.test(bookId)) {
          throw new HttpError(400, 'invalid_book_id', 'Invalid book ID.');
        }
        const { data } = await readJsonBody<{
          chapterIndex?: number;
          completedChapters?: number[];
          lastTypedChars?: number;
        }>(req);
        const saved = store.upsertBookProgress(session.user.id, bookId, {
          chapterIndex: Number(data.chapterIndex ?? 0),
          completedChapters: Array.isArray(data.completedChapters) ? data.completedChapters : [],
          lastTypedChars: Number(data.lastTypedChars ?? 0),
          updatedAt: Date.now(),
        });
        sendJson(res, 200, { progress: saved });
        return;
      }

      // 8. Custom Layouts Sync (strict IDOR check)
      if (method === 'GET' && path === '/v1/layouts') {
        if (!session) {
          throw new HttpError(401, 'unauthorized', 'Sign in to load synced custom layouts.');
        }
        sendJson(res, 200, { layouts: store.listCustomLayouts(session.user.id) });
        return;
      }

      const layoutMatch = /^\/v1\/layouts\/([^/]+)$/.exec(path);
      if (method === 'PUT' && layoutMatch) {
        if (!session) {
          throw new HttpError(401, 'unauthorized', 'Sign in to save custom layouts.');
        }
        requireCsrf(req, session.csrfToken);
        const layoutId = decodeURIComponent(layoutMatch[1]);
        if (!SAFE_ID_RE.test(layoutId)) {
          throw new HttpError(400, 'invalid_layout_id', 'Invalid layout ID.');
        }
        const { data } = await readJsonBody<{
          name?: string;
          source?: string;
          isSplit?: boolean;
          keys?: unknown[];
        }>(req, 262_144);
        if (typeof data.name !== 'string' || !data.name.trim() || !Array.isArray(data.keys)) {
          throw new HttpError(
            400,
            'invalid_layout',
            'Layout payload requires name and keys array.'
          );
        }
        const resSave = store.upsertCustomLayout(session.user.id, layoutId, {
          name: data.name.trim().slice(0, 80),
          source: typeof data.source === 'string' ? data.source.slice(0, 32) : 'editor',
          isSplit: Boolean(data.isSplit),
          layoutJson: { ...data, id: layoutId },
        });
        if (!resSave.ok) {
          throw new HttpError(resSave.status, 'forbidden', resSave.error);
        }
        sendJson(res, 200, { ok: true, id: layoutId });
        return;
      }

      // 9. Donation Jar Webhook (fail-closed HMAC-SHA256)
      if (method === 'POST' && path === '/v1/webhooks/donations') {
        const secret = config.donationWebhookSecret ?? '';
        if (!secret) {
          throw new HttpError(
            503,
            'webhook_unconfigured',
            'Donation webhook secret is not configured.'
          );
        }
        const { rawBody, data } = await readJsonBody<{
          eventId?: string;
          provider?: string;
          userHandle?: string;
          amountCents?: number;
          tier?: string;
        }>(req);
        const signature = getHeaderString(req, 'x-webhook-signature');
        if (!verifyWebhookHmac(rawBody, signature, secret)) {
          throw new HttpError(401, 'invalid_signature', 'Invalid webhook HMAC signature.');
        }
        const eventId = typeof data.eventId === 'string' ? data.eventId.trim() : '';
        if (!eventId) {
          throw new HttpError(400, 'invalid_event', 'eventId is required.');
        }
        const out = store.recordDonationWebhook({
          providerEventId: eventId,
          provider: typeof data.provider === 'string' ? data.provider.slice(0, 32) : 'custom',
          userHandle: typeof data.userHandle === 'string' ? data.userHandle : null,
          amountCents: Number(data.amountCents ?? 0),
          tier: typeof data.tier === 'string' ? data.tier.slice(0, 32) : 'Coffee Supporter',
        });
        sendJson(res, 200, { ok: true, ...out });
        return;
      }

      throw new HttpError(404, 'not_found', `Route ${method} ${path} not found.`);
    } catch (err) {
      if (err instanceof HttpError) {
        sendJson(res, err.status, { error: err.code, message: err.message });
        return;
      }
      console.error(
        '[kinetictype-api] unexpected error:',
        err instanceof Error ? err.message : err
      );
      sendJson(res, 500, { error: 'internal_error', message: 'Unexpected server error.' });
    }
  });

  const cleanup = () => {
    clearInterval(flushTimer);
    for (const timer of activeSseTimers) {
      clearInterval(timer);
    }
    activeSseTimers.clear();
    store.flushStripedCounters();
  };

  return { server, cleanup };
}
