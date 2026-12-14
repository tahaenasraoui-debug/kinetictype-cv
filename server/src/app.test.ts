// @vitest-environment node
import { createHmac } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { getActiveContestDescriptor } from '../../src/utils/contestCore.ts';
import { createApiApp, type ApiAppInstance } from './app.ts';
import { RateLimiter } from './security.ts';
import { KineticTypeStore } from './store.ts';

interface TestServer {
  baseUrl: string;
  store: KineticTypeStore;
  close: () => Promise<void>;
}

async function startTestServer(opts?: {
  webhookSecret?: string;
  allowedOrigins?: string[];
  rateLimiter?: RateLimiter;
}): Promise<TestServer> {
  const store = new KineticTypeStore(':memory:');
  const app: ApiAppInstance = createApiApp({
    store,
    allowedOrigins: opts?.allowedOrigins ?? ['http://localhost:5173'],
    donationWebhookSecret: opts?.webhookSecret ?? 'test-webhook-secret-32-chars-minimum',
    rateLimiter: opts?.rateLimiter,
  });

  await new Promise<void>((resolve) => {
    app.server.listen(0, '127.0.0.1', resolve);
  });
  const addr = app.server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    store,
    close: async () => {
      app.cleanup();
      await new Promise<void>((resolve) => app.server.close(() => resolve()));
      store.close();
    },
  };
}

function extractSessionCookie(res: Response): string {
  const raw = res.headers.get('set-cookie') ?? '';
  const match = /^([^;]+)/.exec(raw);
  return match ? match[1] : '';
}

function makeValidTelemetry(count = 40, wpm = 90) {
  return {
    sessionId: '0193f1a2-test-session',
    mode: '30s' as const,
    language: 'en' as const,
    hasRealCamera: true,
    isDemoMode: false,
    keystrokeCount: count,
    trustedEventCount: count,
    visionTrackedCount: count,
    ikiStats: {
      meanMs: 135,
      stdDevMs: 28.4,
      minMs: 65,
      maxBurst500ms: 6,
    },
    totalFingerTravelKeys: 24.5,
    netWpm: wpm,
    durationSec: 20,
  };
}

describe('KineticType CV API & OWASP Top 10:2025 Security', () => {
  const servers: TestServer[] = [];

  afterEach(async () => {
    while (servers.length > 0) {
      const s = servers.pop();
      if (s) await s.close();
    }
  });

  it('enforces security headers, strict CORS allowlist, HttpOnly cookies, CSRF, and IDOR checks', async () => {
    const srv = await startTestServer();
    servers.push(srv);

    // 1. Security headers + CORS allowlist check (A02)
    const allowedRes = await fetch(`${srv.baseUrl}/v1/health`, {
      headers: { Origin: 'http://localhost:5173' },
    });
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(allowedRes.headers.get('x-frame-options')).toBe('DENY');
    expect(allowedRes.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(allowedRes.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    expect(allowedRes.headers.get('access-control-allow-credentials')).toBe('true');

    const evilRes = await fetch(`${srv.baseUrl}/v1/health`, {
      headers: { Origin: 'https://evil.example.com' },
    });
    expect(evilRes.headers.get('access-control-allow-origin')).toBeNull();

    // 2. Unauthenticated mutation rejected (A01)
    const unauthBatch = await fetch(`${srv.baseUrl}/v1/telemetry/batches`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'idem-unauth-1' },
      body: JSON.stringify(makeValidTelemetry()),
    });
    expect(unauthBatch.status).toBe(401);

    // 3. Register User A & inspect HttpOnly cookie (A07)
    const regA = await fetch(`${srv.baseUrl}/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle: 'alice_cv', password: 'StrongPassword!99' }),
    });
    expect(regA.status).toBe(201);
    const rawCookieHeader = regA.headers.get('set-cookie') ?? '';
    expect(rawCookieHeader).toContain('HttpOnly');
    expect(rawCookieHeader).toContain('SameSite=Lax');
    const cookieA = extractSessionCookie(regA);
    const bodyA = (await regA.json()) as { csrfToken: string; user: { id: string } };

    // 4. Missing CSRF token rejected (A07)
    const noCsrf = await fetch(`${srv.baseUrl}/v1/layouts/corne_a`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ name: 'Corne A', keys: [] }),
    });
    expect(noCsrf.status).toBe(403);

    // 5. User A creates layout; User B cannot overwrite it (IDOR A01)
    const saveA = await fetch(`${srv.baseUrl}/v1/layouts/corne_a`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieA,
        'X-CSRF-Token': bodyA.csrfToken,
      },
      body: JSON.stringify({ name: 'Corne A', source: 'zmk', isSplit: true, keys: [] }),
    });
    expect(saveA.status).toBe(200);

    const regB = await fetch(`${srv.baseUrl}/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle: 'bob_cv', password: 'AnotherPassword!88' }),
    });
    const cookieB = extractSessionCookie(regB);
    const bodyB = (await regB.json()) as { csrfToken: string };

    const idorAttempt = await fetch(`${srv.baseUrl}/v1/layouts/corne_a`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieB,
        'X-CSRF-Token': bodyB.csrfToken,
      },
      body: JSON.stringify({ name: 'Hijacked', keys: [] }),
    });
    expect(idorAttempt.status).toBe(403);

    // 6. SQL injection attempt inside handle cleanly rejected without DB error (A05)
    const sqliReg = await fetch(`${srv.baseUrl}/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle: "admin' OR '1'='1", password: 'Password123!' }),
    });
    expect(sqliReg.status).toBe(400);
  });

  it('enforces camera-only +1 leaderboard, macro rejection, idempotency, contests, and live percentile stats', async () => {
    const srv = await startTestServer();
    servers.push(srv);

    const reg = await fetch(`${srv.baseUrl}/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle: 'fast_typist', password: 'StrongPassword!123' }),
    });
    const cookie = extractSessionCookie(reg);
    const { csrfToken } = (await reg.json()) as { csrfToken: string };

    // 1. Reject Demo Mode & Keyboard-only runs
    const demoRes = await fetch(`${srv.baseUrl}/v1/telemetry/batches`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrfToken,
        'Idempotency-Key': 'batch-demo-001',
      },
      body: JSON.stringify({ ...makeValidTelemetry(), isDemoMode: true }),
    });
    expect(demoRes.status).toBe(422);
    const demoBody = (await demoRes.json()) as {
      accepted: boolean;
      verifiedDelta: number;
      flags: string[];
    };
    expect(demoBody.accepted).toBe(false);
    expect(demoBody.verifiedDelta).toBe(0);
    expect(demoBody.flags).toContain('demo_mode');

    // 2. Reject Robotic macro cadence
    const macroRes = await fetch(`${srv.baseUrl}/v1/telemetry/batches`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrfToken,
        'Idempotency-Key': 'batch-macro-001',
      },
      body: JSON.stringify({
        ...makeValidTelemetry(40, 290),
        ikiStats: { meanMs: 40, stdDevMs: 2.1, minMs: 39, maxBurst500ms: 35 },
        totalFingerTravelKeys: 0,
      }),
    });
    expect(macroRes.status).toBe(422);

    // 3. Accept legitimate camera run + idempotent replay does not double count
    const validPayload = makeValidTelemetry(45, 98);
    const okRes1 = await fetch(`${srv.baseUrl}/v1/telemetry/batches`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrfToken,
        'Idempotency-Key': 'batch-valid-001',
      },
      body: JSON.stringify(validPayload),
    });
    expect(okRes1.status).toBe(200);
    const ok1 = (await okRes1.json()) as {
      accepted: boolean;
      verifiedDelta: number;
      globalVerifiedKeystrokes: number;
    };
    expect(ok1.accepted).toBe(true);
    expect(ok1.verifiedDelta).toBe(45);
    expect(ok1.globalVerifiedKeystrokes).toBe(45);

    const okResReplay = await fetch(`${srv.baseUrl}/v1/telemetry/batches`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrfToken,
        'Idempotency-Key': 'batch-valid-001',
      },
      body: JSON.stringify(validPayload),
    });
    const replay = (await okResReplay.json()) as { globalVerifiedKeystrokes: number };
    expect(replay.globalVerifiedKeystrokes).toBe(45);

    // 4. Submit Codeforces-style Daily contest run
    const contest = getActiveContestDescriptor('daily', 'en');
    const submitRes = await fetch(
      `${srv.baseUrl}/v1/contests/${encodeURIComponent(contest.id)}/submit`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
          'X-CSRF-Token': csrfToken,
          'Idempotency-Key': 'contest-sub-001',
        },
        body: JSON.stringify({
          telemetry: makeValidTelemetry(55, 112),
          netWpm: 112,
          accuracyPct: 98,
          formCompliancePct: 96,
        }),
      }
    );
    expect(submitRes.status).toBe(200);
    const subJson = (await submitRes.json()) as {
      accepted: boolean;
      score: number;
      newEloRating: number;
    };
    expect(subJson.accepted).toBe(true);
    expect(subJson.score).toBeGreaterThan(100);
    expect(subJson.newEloRating).toBeGreaterThan(1200);

    // 5. Heartbeat + live stats + global leaderboard
    await fetch(`${srv.baseUrl}/v1/presence/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ clientId: 'client-1' }),
    });

    const statsRes = await fetch(`${srv.baseUrl}/v1/stats/live`, { headers: { Cookie: cookie } });
    const stats = (await statsRes.json()) as {
      onlineUsers: number;
      globalVerifiedKeystrokes: number;
      globalHoursPracticed: number;
      userTopPercentile: number | null;
    };
    expect(stats.onlineUsers).toBeGreaterThanOrEqual(1);
    expect(stats.globalVerifiedKeystrokes).toBe(100); // 45 + 55
    expect(stats.globalHoursPracticed).toBeGreaterThan(0);
    expect(stats.userTopPercentile).toBe(100);

    const lbRes = await fetch(`${srv.baseUrl}/v1/leaderboard/global?scope=keystrokes`);
    const lb = (await lbRes.json()) as {
      entries: Array<{ handle: string; verifiedKeystrokes: number }>;
    };
    expect(lb.entries[0].handle).toBe('fast_typist');
    expect(lb.entries[0].verifiedKeystrokes).toBe(100);
  });

  it('verifies HMAC-SHA256 donation webhooks fail-closed and rate-limits brute-force auth', async () => {
    const secret = 'super-secret-donation-hmac-key-2026';
    const srv = await startTestServer({ webhookSecret: secret });
    servers.push(srv);

    await fetch(`${srv.baseUrl}/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ handle: 'donor_hero', password: 'StrongPassword!777' }),
    });

    const payloadStr = JSON.stringify({
      eventId: 'evt_bmac_001',
      provider: 'buymeacoffee',
      userHandle: 'donor_hero',
      amountCents: 500,
      tier: 'Espresso Patron',
    });

    // Bad HMAC rejected (A08)
    const badSig = await fetch(`${srv.baseUrl}/v1/webhooks/donations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Signature': '0'.repeat(64),
      },
      body: payloadStr,
    });
    expect(badSig.status).toBe(401);

    // Valid HMAC accepted & upgrades supporter tier
    const validHmac = createHmac('sha256', secret).update(payloadStr, 'utf8').digest('hex');
    const goodSig = await fetch(`${srv.baseUrl}/v1/webhooks/donations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Signature': `sha256=${validHmac}`,
      },
      body: payloadStr,
    });
    expect(goodSig.status).toBe(200);
    const goodBody = (await goodSig.json()) as { upgradedHandle: string | null };
    expect(goodBody.upgradedHandle).toBe('donor_hero');

    // Rate limiting brute-force login attempts (A07), even when X-Forwarded-For is spoofed
    let got429 = false;
    for (let i = 0; i < 12; i++) {
      const loginTry = await fetch(`${srv.baseUrl}/v1/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': `198.51.100.${i + 1}`,
        },
        body: JSON.stringify({ handle: 'donor_hero', password: 'wrongpassword' }),
      });
      if (loginTry.status === 429) {
        got429 = true;
        break;
      }
    }
    expect(got429).toBe(true);
  });
});
