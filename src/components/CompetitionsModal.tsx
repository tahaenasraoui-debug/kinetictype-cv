import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, ShieldCheck, Trophy, X } from 'lucide-react';
import type { ContestCadence, LanguageCode } from '../types';
import { type ContestStandingRow, fetchCurrentContests, isTestRuntime } from '../utils/apiClient';
import { getAllActiveContests } from '../utils/contestEngine';
import { APITUBE_LANGUAGES } from '../utils/languageWords';

export interface CompetitionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isCloudEnabled: boolean;
  language: LanguageCode;
  activeCadence: ContestCadence;
  onChangeLanguage: (language: LanguageCode) => void;
  onEnterContest: (cadence: ContestCadence, language: LanguageCode) => void;
}

export const CompetitionsModal: React.FC<CompetitionsModalProps> = ({
  isOpen,
  onClose,
  isCloudEnabled,
  language,
  activeCadence,
  onChangeLanguage,
  onEnterContest,
}) => {
  const [standingsByContest, setStandingsByContest] = useState<
    Record<string, ContestStandingRow[]>
  >({});

  const contests = useMemo(() => getAllActiveContests(language), [language]);

  useEffect(() => {
    if (!isOpen || !isCloudEnabled || isTestRuntime()) return;
    let mounted = true;
    void fetchCurrentContests(language).then((res) => {
      if (mounted && res.ok) {
        setStandingsByContest(res.data.standingsByContest);
      }
    });
    return () => {
      mounted = false;
    };
  }, [isOpen, isCloudEnabled, language]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Competitions"
      className="modal-backdrop"
      onClick={onClose}
    >
      <div
        className="modal-panel max-w-3xl space-y-5 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-accent shrink-0" strokeWidth={1.75} />
            <div>
              <h2 className="text-lg font-semibold text-ink">
                Codeforces-Style Language Competitions
              </h2>
              <p className="text-xs text-mute mt-0.5">
                Shared deterministic prompts per round · Escalating difficulty from Div. 3 to Div. 1
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close competitions"
            className="btn-icon"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-hairline py-3.5">
          <label className="flex min-w-0 max-w-full items-center gap-2 text-sm">
            <span className="text-mute">Contest language:</span>
            <select
              aria-label="Contest language"
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
              className="field min-w-0 flex-1 max-w-[240px]"
            >
              {APITUBE_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="bg-surface">
                  {l.name === l.nativeName
                    ? `${l.name} (${l.code})`
                    : `${l.name} · ${l.nativeName} (${l.code})`}
                </option>
              ))}
            </select>
          </label>

          <span className="text-xs text-accent inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>
              {isCloudEnabled
                ? 'Ranked standings require physical webcam tracking'
                : 'Everyone gets the same text. Results stay in your history.'}
            </span>
          </span>
        </div>

        <div className="space-y-3">
          {contests.map((contest) => {
            const topStandings = standingsByContest[contest.id] ?? [];
            const isSelected = activeCadence === contest.cadence;
            return (
              <div
                key={contest.id}
                className={`p-4 rounded-lg border space-y-3 ${
                  isSelected
                    ? 'border-accent-border bg-accent-soft/20'
                    : 'border-hairline-strong bg-elevated/60'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono px-2 py-0.5 rounded-xs bg-surface border border-hairline-strong text-accent">
                        {contest.division}
                      </span>
                      <h3 className="text-base font-semibold text-ink">{contest.title}</h3>
                      <span className="text-xs font-mono text-mute">{contest.periodKey}</span>
                    </div>
                    <p className="text-xs text-mute">
                      {contest.wordCount} words · {contest.difficultySummary}
                    </p>
                    <p className="text-xs text-ash inline-flex items-center gap-1 tabular-nums">
                      <Calendar className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                      <span>Closes {contest.endsAt.slice(0, 10)} UTC</span>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onEnterContest(contest.cadence, language);
                      onClose();
                    }}
                    className="btn-primary"
                  >
                    Enter {contest.title}
                  </button>
                </div>

                {topStandings.length > 0 && (
                  <div className="border-t border-hairline pt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
                    <span className="text-mute">Top entries:</span>
                    {topStandings.slice(0, 3).map((row) => (
                      <span key={row.userId} className="text-body font-mono">
                        #{row.rank} @{row.handle} ({row.bestNetWpm} WPM · {row.bestScore} pts)
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
