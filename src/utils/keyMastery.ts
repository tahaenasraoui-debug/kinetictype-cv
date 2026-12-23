import type { KeyDef, KeyStat, KeystrokeEventRecord } from '../types';

export type MasteryLevel = 'unmeasured' | 'weak' | 'learning' | 'solid';

export interface KeyMastery {
  level: MasteryLevel;
  accuracyPct: number | null;
  avgMs: number | null;
}

const MIN_SAMPLES = 5;
const WEAK_BELOW_PCT = 90;
const SOLID_FROM_PCT = 97;

/** Once a key has this many samples, halve them so recent practice outweighs old mistakes. */
const MAX_SAMPLES = 120;

/** Longer gaps are pauses, not the time it took to find the key. */
const MAX_LATENCY_MS = 2000;

const LETTER = /^\p{L}$/u;

/** The lowercase letter printed on a key, or null for symbols, digits and Space. */
function letterOfKey(key: KeyDef): string | null {
  const letter = key.chars[0]?.toLowerCase() ?? '';
  return LETTER.test(letter) ? letter : null;
}

export function getPracticeLetters(keys: KeyDef[]): string[] {
  const letters = new Set<string>();
  for (const key of keys) {
    const letter = letterOfKey(key);
    if (letter) letters.add(letter);
  }
  return [...letters].sort((a, b) => a.localeCompare(b));
}

export function updateKeyStats(
  prev: Record<string, KeyStat>,
  records: KeystrokeEventRecord[]
): Record<string, KeyStat> {
  const next = { ...prev };
  for (const record of records) {
    const letter = letterOfKey(record.keyDef);
    if (!letter) continue;

    let { hits, misses, totalMs } = next[letter] ?? { hits: 0, misses: 0, totalMs: 0 };
    if (hits + misses >= MAX_SAMPLES) {
      hits /= 2;
      misses /= 2;
      totalMs /= 2;
    }
    if (record.isCharCorrect) {
      hits += 1;
      totalMs += Math.min(MAX_LATENCY_MS, record.interKeyMs);
    } else {
      misses += 1;
    }
    next[letter] = { hits, misses, totalMs };
  }
  return next;
}

export function getKeyMastery(stat: KeyStat | undefined): KeyMastery {
  const samples = stat ? stat.hits + stat.misses : 0;
  if (!stat || samples < MIN_SAMPLES) {
    return { level: 'unmeasured', accuracyPct: null, avgMs: null };
  }
  const accuracyPct = Math.round((stat.hits / samples) * 100);
  return {
    level:
      accuracyPct < WEAK_BELOW_PCT ? 'weak' : accuracyPct < SOLID_FROM_PCT ? 'learning' : 'solid',
    accuracyPct,
    avgMs: stat.hits > 0 ? Math.round(stat.totalMs / stat.hits) : null,
  };
}
