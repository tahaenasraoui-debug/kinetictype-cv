import React, { useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { UserProfile } from '../types';
import { formatHours } from '../utils/uiHelpers';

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
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  if (!isOpen) return null;

  const recentAll = user.sessions.slice(-30);
  const recentVision = user.sessions.filter((s) => s.hasVision).slice(-30);

  const renderSparkline = (values: number[], maxVal = 100, emptyText = 'Needs 2+ runs') => {
    if (values.length < 2) {
      return <div className="text-sm text-ash py-6">{emptyText}</div>;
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
          stroke="#59d499"
          strokeWidth={2}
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
      className="modal-backdrop"
    >
      <div className="modal-panel max-w-4xl space-y-6 max-h-[90vh] overflow-y-auto">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 id="progress-modal-title" className="text-lg font-semibold text-ink">
              Session history: {user.name}
            </h2>
            <p className="text-sm text-mute tabular-nums">
              {user.sessions.length} runs ({recentVision.length} with tracking) · Best{' '}
              {user.bestWpm} WPM · {formatHours(user.cumulativeSeconds)} practiced
            </p>
          </div>
          <div className="flex items-center gap-2">
            {(weakCharCount > 0 ||
              weakBigramCount > 0 ||
              Object.keys(user.keyStats ?? {}).length > 0) && (
              <button
                type="button"
                onClick={onResetWeaknesses}
                className="btn-secondary"
                title={`Clear key mastery, ${weakCharCount} weak characters and ${weakBigramCount} weak bigrams`}
              >
                Reset weaknesses
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close progress modal"
              className="btn-icon"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Flat 3-column trend strip separated by hairlines (no nested cards) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 border-y border-hairline py-4">
          <div>
            <div className="text-sm text-mute">Net WPM (all runs)</div>
            {renderSparkline(
              recentAll.map((s) => s.netWpm),
              120
            )}
          </div>
          <div>
            <div className="text-sm text-mute">Finger form (tracked)</div>
            {renderSparkline(
              recentVision.map((s) => s.formCompliancePct).filter((v): v is number => v !== null),
              100,
              'Needs 2+ tracked runs'
            )}
          </div>
          <div>
            <div className="text-sm text-mute">Travel efficiency (tracked)</div>
            {renderSparkline(
              recentVision.map((s) => s.efficiencyRatio).filter((v): v is number => v !== null),
              100,
              'Needs 2+ tracked runs'
            )}
          </div>
        </div>

        {user.sessions.length === 0 ? (
          <div className="py-10 text-center space-y-4">
            <p className="text-sm text-mute">
              No completed runs yet. Finish a typing drill to record your metrics here.
            </p>
            <button type="button" onClick={onClose} className="btn-primary">
              Start typing
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-hairline text-mute">
                <tr>
                  <th className="py-3 px-3 font-medium">Date</th>
                  <th className="py-3 px-3 font-medium">Mode</th>
                  <th className="py-3 px-3 font-medium">Tracking</th>
                  <th className="py-3 px-3 font-medium text-right">Net WPM</th>
                  <th className="py-3 px-3 font-medium text-right">Accuracy</th>
                  <th className="py-3 px-3 font-medium text-right">Form</th>
                  <th className="py-3 px-3 font-medium text-right">Efficiency</th>
                  <th className="py-3 px-3 font-medium text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline tabular-nums">
                {user.sessions
                  .slice()
                  .reverse()
                  .slice(0, 20)
                  .map((s) => {
                    const isSelected = selectedSessionId === s.id;
                    return (
                      <tr
                        key={s.id}
                        tabIndex={0}
                        onClick={() => setSelectedSessionId(isSelected ? null : s.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedSessionId(isSelected ? null : s.id);
                          }
                        }}
                        className={`cursor-pointer text-ink ${
                          isSelected ? 'bg-accent-soft' : 'hover:bg-elevated'
                        }`}
                      >
                        <td className="py-2.5 px-3 text-mute">
                          {new Date(s.timestamp).toLocaleDateString()}
                        </td>
                        <td className="py-2.5 px-3">{s.mode}</td>
                        <td className="py-2.5 px-3 text-mute">
                          {s.hasVision ? (s.isDemoVision ? 'Simulated' : 'Camera') : 'Keyboard'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-accent">
                          {s.netWpm}
                        </td>
                        <td className="py-2.5 px-3 text-right">{s.accuracyPct}%</td>
                        <td className="py-2.5 px-3 text-right">
                          {s.formCompliancePct !== null ? `${s.formCompliancePct}%` : 'N/A'}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {s.efficiencyRatio !== null ? `${s.efficiencyRatio}%` : 'N/A'}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteSession(s.id);
                            }}
                            aria-label={`Delete session ${s.id}`}
                            className="btn-icon hover:bg-danger-soft hover:text-danger"
                          >
                            <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
