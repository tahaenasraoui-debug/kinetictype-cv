import React, { useEffect, useState } from 'react';
import { Globe2, Heart, Loader2, ShieldCheck, X } from 'lucide-react';
import {
  type CloudUser,
  type LeaderboardRow,
  type LiveStatsResponse,
  fetchGlobalLeaderboard,
  isTestRuntime,
} from '../utils/apiClient';
import { formatHours } from '../utils/uiHelpers';

export interface LeaderboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  cloudUser: CloudUser | null;
  liveStats: LiveStatsResponse | null;
  localVerifiedKeys: number;
}

type LeaderboardScope = 'keystrokes' | 'wpm' | 'rating';

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  isOpen,
  onClose,
  cloudUser,
  liveStats,
  localVerifiedKeys,
}) => {
  const [scope, setScope] = useState<LeaderboardScope>('keystrokes');
  const [loadedScope, setLoadedScope] = useState<LeaderboardScope | null>(null);
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || isTestRuntime()) return;
    let active = true;
    void fetchGlobalLeaderboard(scope, 0, 25).then((res) => {
      if (!active) return;
      setLoadedScope(scope);
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      setErrorMsg(null);
      setRows(res.data.entries);
      setNextCursor(res.data.nextCursor);
    });
    return () => {
      active = false;
    };
  }, [isOpen, scope]);

  const handleLoadMore = async () => {
    if (nextCursor === null || isTestRuntime()) return;
    setLoadingMore(true);
    const res = await fetchGlobalLeaderboard(scope, nextCursor, 25);
    setLoadingMore(false);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setErrorMsg(null);
    setRows((prev) => [...prev, ...res.data.entries]);
    setNextCursor(res.data.nextCursor);
  };

  if (!isOpen) return null;

  const isLoading = !isTestRuntime() && loadedScope !== scope && !errorMsg;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Worldwide leaderboard"
      className="modal-backdrop"
      onClick={onClose}
    >
      <div
        className="modal-panel max-w-3xl space-y-5 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Globe2 className="w-5 h-5 text-accent shrink-0" strokeWidth={1.75} />
            <div>
              <h2 className="text-lg font-semibold text-ink">Worldwide +1 Leaderboard</h2>
              <p className="text-xs text-mute mt-0.5 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-accent" strokeWidth={1.75} />
                <span>
                  Camera-only verification active · Simulated hands and macros are excluded
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close leaderboard"
            className="btn-icon"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Summary strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-y border-hairline py-3.5 text-xs tabular-nums">
          <div>
            <div className="text-mute">Global +1 Keystrokes</div>
            <div className="text-base font-semibold text-accent mt-0.5">
              {(liveStats?.globalVerifiedKeystrokes ?? localVerifiedKeys).toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-mute">Online Now</div>
            <div className="text-base font-semibold text-ink mt-0.5">
              {liveStats ? liveStats.onlineUsers : 1}
            </div>
          </div>
          <div>
            <div className="text-mute">Everyone Practiced</div>
            <div className="text-base font-semibold text-ink mt-0.5">
              {formatHours((liveStats?.globalHoursPracticed ?? 0) * 3600)}
            </div>
          </div>
          <div>
            <div className="text-mute">Your Standing</div>
            <div className="text-base font-semibold text-ink mt-0.5">
              {liveStats?.userTopPercentile !== null && liveStats?.userTopPercentile !== undefined
                ? `Top ${liveStats.userTopPercentile}%`
                : cloudUser
                  ? `${cloudUser.verifiedKeystrokes.toLocaleString()} keys`
                  : `${localVerifiedKeys.toLocaleString()} local`}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['keystrokes', 'Verified +1 Keys'],
              ['wpm', 'Top WPM'],
              ['rating', 'Contest Rating'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setScope(id)}
              className={scope === id ? 'btn-tab-active' : 'btn-tab'}
            >
              {label}
            </button>
          ))}
        </div>

        {errorMsg ? (
          <div className="p-4 rounded-lg border border-hairline-strong bg-elevated text-sm text-mute space-y-1">
            <p className="text-ink font-medium">Backend leaderboard offline</p>
            <p className="text-xs">
              Start the local API (`npm run server:dev`) to view live worldwide standings. Your
              local camera-verified total ({localVerifiedKeys.toLocaleString()} keys) is saved
              locally.
            </p>
          </div>
        ) : isLoading && rows.length === 0 ? (
          <div className="py-10 flex items-center justify-center gap-2 text-sm text-mute">
            <Loader2 className="w-4 h-4 animate-spin text-accent" />
            <span>Loading worldwide rankings…</span>
          </div>
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-mute">
            No camera-verified runs recorded on the global board yet. Enable your webcam and be
            first!
          </p>
        ) : (
          <div className="border border-hairline rounded-lg overflow-hidden">
            <table className="w-full text-left text-sm tabular-nums">
              <thead className="bg-elevated text-xs text-mute border-b border-hairline">
                <tr>
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Typist</th>
                  <th className="py-2.5 px-3 text-right">+1 Keys</th>
                  <th className="py-2.5 px-3 text-right">Best WPM</th>
                  <th className="py-2.5 px-3 text-right">Rating</th>
                  <th className="py-2.5 px-3 text-right">Hours</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {rows.map((r) => (
                  <tr
                    key={r.userId}
                    className={
                      r.userId === cloudUser?.id ? 'bg-accent-soft/30' : 'hover:bg-elevated/40'
                    }
                  >
                    <td className="py-2.5 px-3 font-mono text-xs text-mute">{r.rank}</td>
                    <td className="py-2.5 px-3">
                      <span className="font-mono font-medium text-ink">@{r.handle}</span>
                      {r.supporterTier && (
                        <span className="ml-2 inline-flex items-center gap-1 text-xs text-accent">
                          <Heart className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                          {r.supporterTier}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-accent">
                      {r.verifiedKeystrokes.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right text-ink">{r.bestWpm}</td>
                    <td className="py-2.5 px-3 text-right text-mute">
                      {r.eloRating} · {r.ratingTier}
                    </td>
                    <td className="py-2.5 px-3 text-right text-mute">
                      {formatHours(r.hoursPracticed * 3600)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {nextCursor !== null && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => void handleLoadMore()}
              disabled={loadingMore}
              className="btn-secondary"
            >
              Load more
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
