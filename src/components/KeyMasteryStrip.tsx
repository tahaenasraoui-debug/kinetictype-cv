import React, { useMemo } from 'react';
import { Target } from 'lucide-react';
import type { KeyDef } from '../types';

export interface KeyMasteryStripProps {
  keys: KeyDef[];
  weakChars: Record<string, number>;
  sessionsCount: number;
  isZenActive: boolean;
  onPracticeWeakness: () => void;
}

const DEFAULT_LATIN_KEYS = 'abcdefghijklmnopqrstuvwxyz'.split('');

export const KeyMasteryStrip: React.FC<KeyMasteryStripProps> = ({
  keys,
  weakChars,
  sessionsCount,
  isZenActive,
  onPracticeWeakness,
}) => {
  const letters = useMemo(() => {
    const seen = new Set<string>();
    const extracted: string[] = [];
    for (const k of keys) {
      const ch = k.chars[0];
      if (!ch || ch.length !== 1 || /\s/.test(ch)) continue;
      if (/^[a-z]$/i.test(ch)) {
        const lower = ch.toLowerCase();
        if (!seen.has(lower)) {
          seen.add(lower);
          extracted.push(lower);
        }
      }
    }
    if (extracted.length >= 20) {
      return extracted.sort((a, b) => a.localeCompare(b));
    }
    return DEFAULT_LATIN_KEYS;
  }, [keys]);

  const weakCount = useMemo(
    () => letters.filter((ch) => (weakChars[ch] ?? 0) >= 1.2).length,
    [letters, weakChars]
  );

  return (
    <div
      aria-label="Key mastery strip"
      className={`flex flex-wrap items-center justify-between gap-2 border-y border-hairline/70 py-2.5 transition-opacity duration-200 ${
        isZenActive ? 'opacity-15 hover:opacity-100' : 'opacity-100'
      }`}
    >
      <div className="flex flex-wrap items-center gap-1">
        {letters.map((ch) => {
          const score = weakChars[ch] ?? 0;
          let cls = 'border-hairline text-mute bg-surface/60';
          let statusLabel = 'Unmeasured';

          if (score >= 1.5) {
            cls = 'border-danger-border text-danger bg-danger-soft font-semibold';
            statusLabel = `Needs drill (${score.toFixed(1)})`;
          } else if (score > 0.2) {
            cls = 'border-hairline-strong text-body bg-elevated';
            statusLabel = `Warming (${score.toFixed(1)})`;
          } else if (sessionsCount > 0) {
            cls = 'border-accent-border/70 text-accent bg-accent-soft/60';
            statusLabel = 'Consistent';
          }

          return (
            <button
              key={ch}
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onPracticeWeakness();
              }}
              title={`${ch.toUpperCase()} · ${statusLabel}`}
              className={`w-7 h-7 sm:w-6 sm:h-6 rounded-xs border font-mono text-xs leading-none inline-flex items-center justify-center cursor-pointer transition-colors hover:border-ink/60 ${cls}`}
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
        className="text-xs text-mute hover:text-ink inline-flex items-center gap-1.5 shrink-0 cursor-pointer px-2 py-1 rounded-md hover:bg-elevated"
      >
        <Target className="w-3.5 h-3.5 text-accent" strokeWidth={1.75} aria-hidden="true" />
        <span className="tabular-nums">
          {weakCount > 0 ? `${weakCount} weak key${weakCount === 1 ? '' : 's'}` : 'Weakness focus'}
        </span>
      </button>
    </div>
  );
};
