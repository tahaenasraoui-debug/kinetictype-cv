import { useCallback, useEffect, useState } from 'react';
import {
  type CloudUser,
  type LiveStatsResponse,
  fetchAuthMe,
  fetchLiveStats,
  flushPendingBatches,
  isCloudConfigured,
  isTestRuntime,
  sendHeartbeat,
} from '../utils/apiClient';

const POLL_MS = 20_000;
const MAX_POLL_MS = 5 * 60_000;

/** Doubles the wait after each failed poll so an unreachable API is not hammered. */
export function nextPollDelayMs(consecutiveFailures: number): number {
  return Math.min(MAX_POLL_MS, POLL_MS * 2 ** consecutiveFailures);
}

/** Signed-in user plus live community stats. Makes no requests unless an API is configured. */
export function useCloudSession() {
  const isEnabled = isCloudConfigured();
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [liveStats, setLiveStats] = useState<LiveStatsResponse | null>(null);

  const refreshLiveStats = useCallback(async () => {
    const res = await fetchLiveStats();
    setLiveStats(res.ok ? res.data : null);
    return res.ok;
  }, []);

  const refreshUser = useCallback(async () => {
    const res = await fetchAuthMe();
    if (res.ok) setCloudUser(res.data.user);
    return res.ok ? res.data.user : null;
  }, []);

  useEffect(() => {
    if (!isEnabled || isTestRuntime()) return;
    let active = true;
    let timer: number | undefined;
    let failures = 0;
    let hasRestoredSession = false;

    const poll = async () => {
      let isReachable = true;
      if (document.visibilityState === 'visible') {
        await sendHeartbeat();
        if (!active) return;
        isReachable = await refreshLiveStats();
        if (active && isReachable && !hasRestoredSession) {
          hasRestoredSession = true;
          if (await refreshUser()) void flushPendingBatches();
        }
      }
      if (!active) return;
      failures = isReachable ? 0 : failures + 1;
      timer = window.setTimeout(() => void poll(), nextPollDelayMs(failures));
    };

    void poll();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isEnabled, refreshLiveStats, refreshUser]);

  return { isEnabled, cloudUser, setCloudUser, liveStats, refreshLiveStats, refreshUser };
}
