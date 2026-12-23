import React from 'react';
import { Award, Clock, Globe2, Trophy, Users } from 'lucide-react';
import type { CloudUser, LiveStatsResponse } from '../utils/apiClient';
import { formatHours } from '../utils/uiHelpers';

export interface GlobalStatsBarProps {
  isCloudEnabled: boolean;
  liveStats: LiveStatsResponse | null;
  cloudUser: CloudUser | null;
  localVerifiedKeys: number;
  localUserSeconds: number;
  localAllUsersSeconds: number;
  isZenActive: boolean;
  onOpenLeaderboard: () => void;
  onOpenCompetitions: () => void;
  onOpenAccount: () => void;
}

export const GlobalStatsBar: React.FC<GlobalStatsBarProps> = ({
  isCloudEnabled,
  liveStats,
  cloudUser,
  localVerifiedKeys,
  localUserSeconds,
  localAllUsersSeconds,
  isZenActive,
  onOpenLeaderboard,
  onOpenCompetitions,
  onOpenAccount,
}) => {
  if (!isCloudEnabled) {
    return (
      <footer
        aria-label="Global stats bar"
        className={`kt-footer border-t border-hairline bg-surface/80 px-4 sm:px-6 py-3 transition-opacity duration-200 ${
          isZenActive ? 'opacity-20 hover:opacity-100' : 'opacity-100'
        }`}
      >
        <div className="max-w-[960px] mx-auto flex flex-wrap items-center justify-between gap-x-5 gap-y-2 text-xs text-mute tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>
              <strong className="text-ink font-medium">{formatHours(localUserSeconds)}</strong>{' '}
              practiced
              {localVerifiedKeys > 0 &&
                `, ${localVerifiedKeys.toLocaleString()} keystrokes tracked by camera`}
            </span>
          </span>
          <span>Saved in this browser. Nothing is uploaded.</span>
        </div>
      </footer>
    );
  }

  const isOnline = liveStats !== null;
  const globalKeys = liveStats?.globalVerifiedKeystrokes ?? localVerifiedKeys;
  const globalHoursSec = liveStats ? liveStats.globalHoursPracticed * 3600 : localAllUsersSeconds;
  const userHoursSec =
    liveStats?.userHoursPracticed !== null && liveStats?.userHoursPracticed !== undefined
      ? Math.max(liveStats.userHoursPracticed * 3600, localUserSeconds)
      : localUserSeconds;

  return (
    <footer
      aria-label="Global stats bar"
      className={`kt-footer border-t border-hairline bg-surface/80 px-4 sm:px-6 py-3 transition-opacity duration-200 ${
        isZenActive ? 'opacity-20 hover:opacity-100' : 'opacity-100'
      }`}
    >
      <div className="max-w-[960px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-mute">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${isOnline ? 'bg-accent' : 'bg-ash'}`}
              aria-hidden="true"
            />
            <Users className="w-3.5 h-3.5 text-mute" strokeWidth={1.75} />
            <span>{isOnline ? `${liveStats.onlineUsers} online` : 'Local mode'}</span>
          </span>

          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="inline-flex items-center gap-1.5 hover:text-ink cursor-pointer"
            title="Worldwide +1 camera-verified keystroke leaderboard"
          >
            <Globe2 className="w-3.5 h-3.5 text-accent" strokeWidth={1.75} />
            <span>
              <strong className="text-ink font-medium">{globalKeys.toLocaleString()}</strong> +1
              verified keys
            </span>
          </button>

          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-mute" strokeWidth={1.75} />
            <span>
              You <strong className="text-ink font-medium">{formatHours(userHoursSec)}</strong> ·
              Everyone{' '}
              <strong className="text-ink font-medium">{formatHours(globalHoursSec)}</strong>
            </span>
          </span>

          <button
            type="button"
            onClick={cloudUser ? onOpenLeaderboard : onOpenAccount}
            className="inline-flex items-center gap-1.5 hover:text-ink cursor-pointer"
          >
            <Award className="w-3.5 h-3.5 text-accent" strokeWidth={1.75} />
            <span>
              {liveStats?.userTopPercentile !== null && liveStats?.userTopPercentile !== undefined
                ? `Top ${liveStats.userTopPercentile}% (#${liveStats.userRank})`
                : cloudUser
                  ? `${cloudUser.eloRating} ${cloudUser.ratingTier}`
                  : 'Sign in for global percentile'}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="btn-ghost h-8 px-2.5 text-xs"
          >
            Leaderboard
          </button>
          <button
            type="button"
            onClick={onOpenCompetitions}
            className="btn-secondary h-8 px-2.5 text-xs"
          >
            <Trophy className="w-3.5 h-3.5 text-accent" strokeWidth={1.75} />
            <span>Compete</span>
          </button>
        </div>
      </div>
    </footer>
  );
};
