import React, { useMemo } from 'react';
import { Target, X } from 'lucide-react';
import type { KeyDef, KeyStat } from '../types';
import { type MasteryLevel, getKeyMastery, getPracticeLetters } from '../utils/keyMastery';

export interface KeyMasteryStripProps {
  keys: KeyDef[];
  keyStats: Record<string, KeyStat>;
  focusKey: string | null;
  isZenActive: boolean;
  onPracticeKey: (letter: string) => void;
  onPracticeWeakness: () => void;
}

const LEVELS: Record<MasteryLevel, { label: string; className: string }> = {
  unmeasured: { label: 'not measured yet', className: 'border-hairline text-mute bg-surface/60' },
  weak: {
    label: 'weak',
    className: 'border-danger-border text-danger bg-danger-soft font-semibold',
  },
  learning: { label: 'improving', className: 'border-hairline-strong text-body bg-elevated' },
  solid: {
    label: 'solid',
    className: 'border-accent-border/70 text-accent bg-accent-soft/60',
  },
};

export const KeyMasteryStrip: React.FC<KeyMasteryStripProps> = ({
  keys,
  keyStats,
  focusKey,
  isZenActive,
  onPracticeKey,
  onPracticeWeakness,
}) => {
  const letters = useMemo(() => getPracticeLetters(keys), [keys]);
  const weakCount = useMemo(
    () => letters.filter((ch) => getKeyMastery(keyStats[ch]).level === 'weak').length,
    [letters, keyStats]
  );

  return (
    <div
      role="group"
      aria-label="Key mastery strip"
      className={`max-sm:order-last flex flex-wrap items-center justify-between gap-2 border-y border-hairline/70 py-2.5 transition-opacity duration-200 ${
        isZenActive ? 'opacity-15 hover:opacity-100' : 'opacity-100'
      }`}
    >
      <div className="flex flex-wrap items-center gap-1">
        {letters.map((ch) => {
          const { level, accuracyPct, avgMs } = getKeyMastery(keyStats[ch]);
          const upper = ch.toUpperCase();
          const detail =
            accuracyPct === null
              ? LEVELS[level].label
              : `${LEVELS[level].label}, ${accuracyPct}% accurate${avgMs ? `, ${avgMs} ms` : ''}`;
          const isFocused = ch === focusKey;

          return (
            <button
              key={ch}
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onPracticeKey(ch);
              }}
              title={`${upper}: ${detail}. Click to drill it.`}
              aria-label={`Practice ${upper}, ${detail}`}
              aria-pressed={isFocused}
              className={`kt-mastery-key rounded-xs border font-mono text-xs leading-none inline-flex items-center justify-center cursor-pointer transition-colors hover:border-ink/60 ${
                LEVELS[level].className
              } ${isFocused ? 'ring-2 ring-accent' : ''}`}
            >
              {ch}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.currentTarget.blur();
          onPracticeWeakness();
        }}
        className="text-xs text-mute hover:text-ink inline-flex items-center gap-1.5 shrink-0 cursor-pointer px-2 min-h-8 rounded-md hover:bg-elevated"
      >
        {focusKey ? (
          <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Target className="w-3.5 h-3.5 text-accent" strokeWidth={1.75} aria-hidden="true" />
        )}
        <span className="tabular-nums">
          {focusKey
            ? `Drilling ${focusKey.toUpperCase()}: back to all weak keys`
            : weakCount > 0
              ? `Drill ${weakCount} weak key${weakCount === 1 ? '' : 's'}`
              : 'Weakness focus'}
        </span>
      </button>
    </div>
  );
};
