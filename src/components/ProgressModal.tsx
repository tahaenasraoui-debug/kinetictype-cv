import React from 'react';
import { RotateCcw, Trash2, TrendingUp, X } from 'lucide-react';
import type { UserProfile } from '../types';

function formatHours(seconds: number): string {
  return `${(seconds / 3600).toFixed(2)} hrs`;
}

export interface ProgressModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserProfile;
  onDeleteSession: (sessionId: string) => void;
  onResetWeaknesses: () => void;
}

export const ProgressModal: React.FC<ProgressModalProps> = ({
  isOpen,
  onClose,
  user,
  onDeleteSession,
  onResetWeaknesses,
}) => {
  if (!isOpen) return null;

  const recentAll = user.sessions.slice(-30);
  const recentVision = user.sessions.filter((s) => s.hasVision).slice(-30);

  const renderSparkline = (
    values: number[],
    stroke: string,
    maxVal = 100,
    emptyText = 'Complete 2+ runs to plot trend'
  ) => {
    if (values.length < 2) {
      return <div className="text-xs text-zinc-500 py-6 text-center">{emptyText}</div>;
    }
    const max = Math.max(maxVal, ...values);
    const pts = values
      .map((v, i) => {
        const x = (i / (values.length - 1)) * 280 + 10;
        const y = 70 - (v / Math.max(1, max)) * 55;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    return (
      <svg viewBox="0 0 300 80" className="w-full h-20">
        <polyline
          points={pts}
          fill="none"
          stroke={stroke}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  };

  const weakCharCount = Object.keys(user.weakChars).length;
  const weakBigramCount = Object.keys(user.weakBigrams).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="progress-modal-title"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-4xl w-full p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="progress-modal-title"
              className="text-lg font-bold text-white flex items-center gap-2"
            >
              <TrendingUp className="w-5 h-5 text-cyan-400" />
              Longitudinal Progress — {user.name}
            </h2>
            <p className="text-xs text-zinc-400">
              {user.sessions.length} total sessions ({recentVision.length} CV tracked) • Best:{' '}
              {user.bestWpm} WPM • Trained: {formatHours(user.cumulativeSeconds)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {(weakCharCount > 0 || weakBigramCount > 0) && (
              <button
                type="button"
                onClick={onResetWeaknesses}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs text-amber-300 flex items-center gap-1.5"
                title={`Clear ${weakCharCount} weak chars & ${weakBigramCount} weak bigrams`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Weaknesses
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close progress modal"
              className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
            <div className="text-xs text-zinc-400">Net WPM Trend (All Runs)</div>
            {renderSparkline(
              recentAll.map((s) => s.netWpm),
              '#10b981',
              120
            )}
          </div>
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
            <div className="text-xs text-zinc-400">Form Compliance % (CV Runs Only)</div>
            {renderSparkline(
              recentVision.map((s) => s.formCompliancePct).filter((v): v is number => v !== null),
              '#22d3ee',
              100,
              'Complete 2+ CV/Demo runs to plot trend'
            )}
          </div>
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4">
            <div className="text-xs text-zinc-400">Travel Efficiency % (CV Runs Only)</div>
            {renderSparkline(
              recentVision.map((s) => s.efficiencyRatio).filter((v): v is number => v !== null),
              '#f59e0b',
              100,
              'Complete 2+ CV/Demo runs to plot trend'
            )}
          </div>
        </div>

        <div className="bg-zinc-950 border border-zinc-800 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-zinc-900 text-zinc-400 border-b border-zinc-800">
              <tr>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Mode</th>
                <th className="py-2.5 px-3">Tracker</th>
                <th className="py-2.5 px-3">Net WPM</th>
                <th className="py-2.5 px-3">Accuracy</th>
                <th className="py-2.5 px-3">Form</th>
                <th className="py-2.5 px-3">Efficiency</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70 font-mono">
              {user.sessions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-zinc-500 font-sans">
                    No runs completed yet. Finish a run to see longitudinal analytics.
                  </td>
                </tr>
              ) : (
                user.sessions
                  .slice()
                  .reverse()
                  .slice(0, 20)
                  .map((s) => (
                    <tr key={s.id} className="text-zinc-300">
                      <td className="py-2 px-3">{new Date(s.timestamp).toLocaleDateString()}</td>
                      <td className="py-2 px-3">{s.mode}</td>
                      <td className="py-2 px-3">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] ${
                            s.hasVision
                              ? s.isDemoVision
                                ? 'bg-purple-500/20 text-purple-300'
                                : 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          {s.hasVision ? (s.isDemoVision ? 'Demo' : 'CV') : 'Keys'}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-emerald-400 font-bold">{s.netWpm}</td>
                      <td className="py-2 px-3">{s.accuracyPct}%</td>
                      <td className="py-2 px-3 text-cyan-300">
                        {s.formCompliancePct !== null ? `${s.formCompliancePct}%` : 'N/A'}
                      </td>
                      <td className="py-2 px-3 text-amber-300">
                        {s.efficiencyRatio !== null ? `${s.efficiencyRatio}%` : 'N/A'}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteSession(s.id)}
                          aria-label={`Delete session ${s.id}`}
                          className="p-1 rounded text-zinc-500 hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
