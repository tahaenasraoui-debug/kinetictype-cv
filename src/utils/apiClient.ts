import type {
  BookProgressEntry,
  ContestCadence,
  ContestDescriptor,
  CustomKeyboardLayout,
  LanguageCode,
  RatingTier,
} from '../types';
import type { TelemetryBatchPayload } from './antiCheat';

export interface CloudUser {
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

export interface LiveStatsResponse {
  onlineUsers: number;
  globalVerifiedKeystrokes: number;
  globalHoursPracticed: number;
  userHoursPracticed: number | null;
  userVerifiedKeystrokes: number | null;
  userTopPercentile: number | null;
  userRank: number | null;
  totalRankedUsers: number;
}

export interface LeaderboardRow {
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

export interface ContestStandingRow {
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

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string };

const PENDING_BATCHES_KEY = 'kinetictype_cv_pending_batches_v1';
const CLIENT_ID_KEY = 'kinetictype_cv_client_id_v1';

let activeCsrfToken: string | null = null;

export function isTestRuntime(): boolean {
  if (import.meta.env.MODE === 'test') return true;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return true;
  return false;
}

/**
 * Whether this build has an API to talk to. The public site is static, so accounts and
 * leaderboards stay hidden there. Dev builds always count: Vite proxies /v1 to the local API.
 */
export function isCloudConfigured(): boolean {
  return Boolean(import.meta.env.VITE_API_BASE_URL) || import.meta.env.DEV;
}

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL as string | undefined;
  return configured ? configured.replace(/\/+$/, '') : '';
}

export function getOrCreateClientId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) return existing;
    const generated = `kt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(CLIENT_ID_KEY, generated);
    return generated;
  } catch {
    return `kt_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `idem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

async function apiFetch<T>(
  path: string,
  init: RequestInit & { idempotencyKey?: string } = {}
): Promise<ApiResult<T>> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);
  try {
    const headers = new Headers(init.headers);
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (activeCsrfToken && init.method && init.method !== 'GET') {
      headers.set('X-CSRF-Token', activeCsrfToken);
    }
    if (init.idempotencyKey) {
      headers.set('Idempotency-Key', init.idempotencyKey);
    }

    const res = await fetch(`${getApiBaseUrl()}${path}`, {
      ...init,
      headers,
      credentials: 'include',
      signal: controller.signal,
    });

    const text = await res.text();
    let parsed: Record<string, unknown> = {};
    if (text) {
      try {
        parsed = JSON.parse(text) as Record<string, unknown>;
      } catch {
        parsed = {};
      }
    }

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error:
          typeof parsed.message === 'string'
            ? parsed.message
            : `Request failed (HTTP ${res.status})`,
      };
    }

    return { ok: true, data: parsed as T };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : 'Backend unreachable',
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function fetchAuthMe(): Promise<
  ApiResult<{ user: CloudUser | null; csrfToken: string | null }>
> {
  const res = await apiFetch<{ user: CloudUser | null; csrfToken: string | null }>('/v1/auth/me');
  if (res.ok) {
    activeCsrfToken = res.data.csrfToken;
  }
  return res;
}

export async function registerAccount(
  handle: string,
  password: string
): Promise<ApiResult<{ user: CloudUser; csrfToken: string }>> {
  const res = await apiFetch<{ user: CloudUser; csrfToken: string }>('/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify({ handle, password }),
  });
  if (res.ok) {
    activeCsrfToken = res.data.csrfToken;
  }
  return res;
}

export async function loginAccount(
  handle: string,
  password: string
): Promise<ApiResult<{ user: CloudUser; csrfToken: string }>> {
  const res = await apiFetch<{ user: CloudUser; csrfToken: string }>('/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ handle, password }),
  });
  if (res.ok) {
    activeCsrfToken = res.data.csrfToken;
  }
  return res;
}

export async function logoutAccount(): Promise<ApiResult<{ ok: boolean }>> {
  const res = await apiFetch<{ ok: boolean }>('/v1/auth/logout', { method: 'POST' });
  if (res.ok) {
    activeCsrfToken = null;
  }
  return res;
}

export async function sendHeartbeat(): Promise<ApiResult<{ onlineUsers: number }>> {
  return apiFetch<{ onlineUsers: number }>('/v1/presence/heartbeat', {
    method: 'POST',
    body: JSON.stringify({ clientId: getOrCreateClientId() }),
  });
}

export async function fetchLiveStats(): Promise<ApiResult<LiveStatsResponse>> {
  return apiFetch<LiveStatsResponse>('/v1/stats/live');
}

export async function submitTelemetryBatch(
  payload: TelemetryBatchPayload,
  layoutId: string,
  idempotencyKey = newIdempotencyKey()
): Promise<
  ApiResult<{
    accepted: boolean;
    verifiedDelta: number;
    flags: string[];
    userVerifiedKeystrokes: number;
    globalVerifiedKeystrokes: number;
  }>
> {
  return apiFetch('/v1/telemetry/batches', {
    method: 'POST',
    idempotencyKey,
    body: JSON.stringify({ ...payload, layoutId }),
  });
}

export async function syncPracticeHours(
  durationSec: number
): Promise<ApiResult<{ userHoursPracticed: number; globalHoursPracticed: number }>> {
  return apiFetch('/v1/practice/hours', {
    method: 'POST',
    body: JSON.stringify({ durationSec }),
  });
}

export async function fetchGlobalLeaderboard(
  scope: 'keystrokes' | 'wpm' | 'rating',
  cursor = 0,
  limit = 25
): Promise<ApiResult<{ entries: LeaderboardRow[]; nextCursor: number | null }>> {
  return apiFetch(
    `/v1/leaderboard/global?scope=${encodeURIComponent(scope)}&cursor=${cursor}&limit=${limit}`
  );
}

export async function fetchCurrentContests(lang: LanguageCode): Promise<
  ApiResult<{
    contests: ContestDescriptor[];
    standingsByContest: Record<string, ContestStandingRow[]>;
  }>
> {
  return apiFetch(`/v1/contests/current?lang=${encodeURIComponent(lang)}`);
}

export async function fetchContestStandings(
  contestId: string,
  limit = 50
): Promise<ApiResult<{ contestId: string; standings: ContestStandingRow[] }>> {
  return apiFetch(`/v1/contests/${encodeURIComponent(contestId)}/standings?limit=${limit}`);
}

export async function submitContestRun(
  contestId: string,
  body: {
    telemetry: TelemetryBatchPayload;
    netWpm: number;
    accuracyPct: number;
    formCompliancePct: number | null;
    cadence?: ContestCadence;
  }
): Promise<
  ApiResult<{
    accepted: boolean;
    flags: string[];
    score: number;
    ratingDelta: number;
    newEloRating: number;
    ratingTier: RatingTier;
  }>
> {
  return apiFetch(`/v1/contests/${encodeURIComponent(contestId)}/submit`, {
    method: 'POST',
    idempotencyKey: newIdempotencyKey(),
    body: JSON.stringify(body),
  });
}

export async function fetchBookProgressFromCloud(): Promise<
  ApiResult<{ progress: Record<string, BookProgressEntry> }>
> {
  return apiFetch('/v1/books/progress');
}

export async function syncBookProgressToCloud(
  bookId: string,
  entry: BookProgressEntry
): Promise<ApiResult<{ progress: BookProgressEntry }>> {
  return apiFetch(`/v1/books/${encodeURIComponent(bookId)}/progress`, {
    method: 'PUT',
    body: JSON.stringify(entry),
  });
}

export async function fetchCustomLayoutsFromCloud(): Promise<
  ApiResult<{ layouts: CustomKeyboardLayout[] }>
> {
  return apiFetch('/v1/layouts');
}

export async function syncCustomLayoutToCloud(
  layout: CustomKeyboardLayout
): Promise<ApiResult<{ ok: boolean; id: string }>> {
  return apiFetch(`/v1/layouts/${encodeURIComponent(layout.id)}`, {
    method: 'PUT',
    body: JSON.stringify(layout),
  });
}

interface PendingBatchItem {
  idempotencyKey: string;
  layoutId: string;
  payload: TelemetryBatchPayload;
}

export function enqueuePendingBatch(payload: TelemetryBatchPayload, layoutId: string): void {
  try {
    const raw = localStorage.getItem(PENDING_BATCHES_KEY);
    const list: PendingBatchItem[] = raw ? (JSON.parse(raw) as PendingBatchItem[]) : [];
    const next = [...list.slice(-49), { idempotencyKey: newIdempotencyKey(), layoutId, payload }];
    localStorage.setItem(PENDING_BATCHES_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors on offline queue
  }
}

export async function flushPendingBatches(): Promise<number> {
  try {
    const raw = localStorage.getItem(PENDING_BATCHES_KEY);
    if (!raw) return 0;
    const list = JSON.parse(raw) as PendingBatchItem[];
    if (!Array.isArray(list) || list.length === 0) return 0;

    const remaining: PendingBatchItem[] = [];
    let flushedDelta = 0;

    for (const item of list) {
      const res = await submitTelemetryBatch(item.payload, item.layoutId, item.idempotencyKey);
      if (res.ok) {
        flushedDelta += res.data.verifiedDelta;
      } else if (res.status === 0 || res.status >= 500) {
        remaining.push(item);
      }
    }

    localStorage.setItem(PENDING_BATCHES_KEY, JSON.stringify(remaining));
    return flushedDelta;
  } catch {
    return 0;
  }
}
