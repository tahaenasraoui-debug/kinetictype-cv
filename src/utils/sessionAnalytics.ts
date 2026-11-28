import type {
  BadHabitItem,
  DrillMode,
  FingerId,
  FingerStat,
  KeyboardLayoutId,
  KeystrokeEventRecord,
  SessionSummary,
} from '../types';
import { ALL_FINGERS } from './qwertyLayout';

export interface ComputeSessionSummaryInput {
  mode: DrillMode;
  layout: KeyboardLayoutId;
  durationSec: number;
  hasVision: boolean;
  isDemoVision?: boolean;
  rawRecords: KeystrokeEventRecord[];
  finalCharRecords: KeystrokeEventRecord[];
  homeDriftSamples: number[];
  ulnarSamples: number[];
  prevWeakChars: Record<string, number>;
  prevWeakBigrams: Record<string, number>;
}

export interface ComputeSessionSummaryOutput {
  summary: SessionSummary;
  updatedWeakChars: Record<string, number>;
  updatedWeakBigrams: Record<string, number>;
}

function decayWeaknessMap(prev: Record<string, number>): Record<string, number> {
  const next: Record<string, number> = {};
  for (const [key, val] of Object.entries(prev)) {
    const decayed = Math.round((val * 0.85 - 0.15) * 100) / 100;
    if (decayed >= 0.2) {
      next[key] = decayed;
    }
  }
  return next;
}

export function computeSessionSummary(
  input: ComputeSessionSummaryInput
): ComputeSessionSummaryOutput {
  const {
    mode,
    layout,
    durationSec,
    hasVision,
    isDemoVision,
    rawRecords,
    finalCharRecords,
    homeDriftSamples,
    ulnarSamples,
    prevWeakChars,
    prevWeakBigrams,
  } = input;

  const safeDur = Math.max(1, durationSec);
  const totalKeystrokes = rawRecords.length;
  const rawCorrectChars = rawRecords.filter((r) => r.isCharCorrect).length;
  const errorKeystrokes = totalKeystrokes - rawCorrectChars;
  const finalCorrectChars = finalCharRecords.filter((r) => r.isCharCorrect).length;

  const rawWpm = Math.round(totalKeystrokes / 5 / (safeDur / 60));
  const netWpm = Math.round(finalCorrectChars / 5 / (safeDur / 60));
  const accuracyPct =
    totalKeystrokes > 0 ? Math.round((rawCorrectChars / totalKeystrokes) * 100) : 100;

  // Opposite-hand Shift compliance (only scored when physical ShiftLeft/ShiftRight events were observed)
  const shiftRecords = rawRecords.filter(
    (r) =>
      r.shiftExpected !== null &&
      r.shiftExpected !== undefined &&
      r.shiftUsed !== null &&
      r.shiftUsed !== undefined
  );
  const shiftCompliancePct =
    shiftRecords.length > 0
      ? Math.round(
          (shiftRecords.filter((r) => r.isShiftHandCorrect).length / shiftRecords.length) * 100
        )
      : null;

  // Rhythm consistency from inter-key latency standard deviation
  const latencies = rawRecords.slice(1).map((r) => Math.min(1200, r.interKeyMs));
  const meanLat =
    latencies.length > 0 ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 150;
  const stdLat =
    latencies.length > 1
      ? Math.sqrt(
          latencies.reduce((acc, v) => acc + Math.pow(v - meanLat, 2), 0) / latencies.length
        )
      : 0;
  const cv = meanLat > 0 ? stdLat / meanLat : 0;
  const rhythmConsistencyPct = Math.max(0, Math.min(100, Math.round((1 - cv * 0.85) * 100)));

  // Vision-only metrics (never fabricated when camera/demo is off)
  const visionRecords = hasVision ? rawRecords.filter((r) => r.hasVision) : [];
  const formCompliancePct =
    hasVision && visionRecords.length > 0
      ? Math.round(
          (visionRecords.filter((r) => r.isFingerCorrect).length / visionRecords.length) * 100
        )
      : hasVision
        ? 100
        : null;

  const totalTravelKeys = hasVision
    ? visionRecords.reduce((acc, r) => acc + r.travelDistanceKeys, 0)
    : 0;
  const optimalTravelKeys = hasVision
    ? visionRecords.reduce((acc, r) => acc + r.optimalDistanceKeys, 0)
    : 0;
  const efficiencyRatio =
    hasVision && totalTravelKeys > 0
      ? Math.min(100, Math.round((optimalTravelKeys / totalTravelKeys) * 100))
      : hasVision
        ? 100
        : null;

  const avgHomeRowDriftKeys =
    hasVision && homeDriftSamples.length > 0
      ? homeDriftSamples.reduce((a, b) => a + b, 0) / homeDriftSamples.length
      : null;

  const avgUlnar =
    hasVision && ulnarSamples.length > 0
      ? ulnarSamples.reduce((a, b) => a + b, 0) / ulnarSamples.length
      : null;
  const ergonomicScorePct =
    avgUlnar !== null
      ? Math.max(50, Math.min(100, Math.round(100 - Math.max(0, avgUlnar - 12) * 2.2)))
      : null;

  const half = Math.floor(visionRecords.length / 2);
  const earlyTravel =
    hasVision && half > 3
      ? visionRecords.slice(0, half).reduce((a, r) => a + r.travelDistanceKeys, 0) / half
      : 0;
  const lateTravel =
    hasVision && half > 3
      ? visionRecords.slice(half).reduce((a, r) => a + r.travelDistanceKeys, 0) /
        Math.max(1, visionRecords.length - half)
      : 0;
  const fatigueSpikeDetected = hasVision && half > 5 && lateTravel > earlyTravel * 1.28;

  // 10-Finger Breakdown (grouped by target canonical finger) + Actual Hand Balance
  const fingerBreakdown = {} as Record<FingerId, FingerStat>;
  for (const f of ALL_FINGERS) {
    fingerBreakdown[f] = {
      finger: f,
      strikes: 0,
      correctStrikes: 0,
      totalLatencyMs: 0,
      totalTravelKeys: 0,
      sfbCount: 0,
    };
  }

  let leftHandStrikes = 0;
  let rightHandStrikes = 0;
  let leftLatSum = 0;
  let rightLatSum = 0;

  for (const r of rawRecords) {
    const evalKey = r.actualKeyDef ?? r.keyDef;
    const canonicalFinger = evalKey.finger;
    const fb = fingerBreakdown[canonicalFinger];
    fb.strikes += 1;
    if (r.hasVision && r.isFingerCorrect) {
      fb.correctStrikes += 1;
    } else if (!r.hasVision && r.isCharCorrect) {
      fb.correctStrikes += 1;
    }
    fb.totalLatencyMs += r.interKeyMs;
    fb.totalTravelKeys += r.hasVision ? r.travelDistanceKeys : 0;
    if (r.isSameFingerBigram) fb.sfbCount += 1;

    const handFinger = r.hasVision ? r.detectedFinger : canonicalFinger;
    if (handFinger.startsWith('L-')) {
      leftHandStrikes += 1;
      leftLatSum += r.interKeyMs;
    } else {
      rightHandStrikes += 1;
      rightLatSum += r.interKeyMs;
    }
  }

  // Bad habit aggregation (only when vision tracking is active)
  const keyAgg = new Map<
    string,
    {
      keyLabel: string;
      char: string;
      expectedFinger: FingerId;
      wrongCounts: Partial<Record<FingerId, number>>;
      wrongTotal: number;
      latSum: number;
      travelSum: number;
      count: number;
    }
  >();

  const updatedWeakChars = decayWeaknessMap(prevWeakChars);
  const updatedWeakBigrams = decayWeaknessMap(prevWeakBigrams);

  rawRecords.forEach((r, idx) => {
    if (r.hasVision) {
      const targetKey = r.actualKeyDef ?? r.keyDef;
      const k = targetKey.label;
      const entry = keyAgg.get(k) ?? {
        keyLabel: k,
        char: r.expectedChar,
        expectedFinger: targetKey.finger,
        wrongCounts: {},
        wrongTotal: 0,
        latSum: 0,
        travelSum: 0,
        count: 0,
      };
      entry.count += 1;
      entry.latSum += r.interKeyMs;
      entry.travelSum += r.travelDistanceKeys;
      if (!r.isFingerCorrect) {
        entry.wrongTotal += 1;
        entry.wrongCounts[r.detectedFinger] = (entry.wrongCounts[r.detectedFinger] ?? 0) + 1;
      }
      keyAgg.set(k, entry);
    }

    const ch = r.expectedChar.toLowerCase();
    const hasMistake = !r.isCharCorrect || (r.hasVision && !r.isFingerCorrect);
    if (/[a-z]/.test(ch)) {
      if (hasMistake) {
        updatedWeakChars[ch] = Math.round(((updatedWeakChars[ch] ?? 0) + 1.5) * 100) / 100;
      } else if (updatedWeakChars[ch] !== undefined) {
        const cooled = Math.round((updatedWeakChars[ch] - 0.1) * 100) / 100;
        if (cooled < 0.2) delete updatedWeakChars[ch];
        else updatedWeakChars[ch] = cooled;
      }
    }

    if (idx > 0) {
      const bg = (rawRecords[idx - 1].expectedChar + r.expectedChar).toLowerCase();
      if (/^[a-z]{2}$/.test(bg)) {
        const isSlowBigram = r.interKeyMs > Math.max(320, meanLat * 1.65);
        if (hasMistake || isSlowBigram) {
          updatedWeakBigrams[bg] = Math.round(((updatedWeakBigrams[bg] ?? 0) + 1.5) * 100) / 100;
        } else if (updatedWeakBigrams[bg] !== undefined) {
          const cooled = Math.round((updatedWeakBigrams[bg] - 0.1) * 100) / 100;
          if (cooled < 0.2) delete updatedWeakBigrams[bg];
          else updatedWeakBigrams[bg] = cooled;
        }
      }
    }
  });

  const badHabits: BadHabitItem[] = hasVision
    ? Array.from(keyAgg.values())
        .map((item) => {
          let commonWrongFinger: FingerId | null = null;
          let maxWrong = 0;
          for (const [f, cnt] of Object.entries(item.wrongCounts) as [FingerId, number][]) {
            if (cnt > maxWrong) {
              maxWrong = cnt;
              commonWrongFinger = f;
            }
          }
          const avgLatencyMs = item.latSum / Math.max(1, item.count);
          const avgTravelKeys = item.travelSum / Math.max(1, item.count);
          const score = item.wrongTotal * 300 + avgLatencyMs + avgTravelKeys * 80;
          return {
            keyLabel: item.keyLabel,
            char: item.char,
            expectedFinger: item.expectedFinger,
            commonWrongFinger,
            wrongFingerCount: item.wrongTotal,
            avgLatencyMs,
            avgTravelKeys,
            score,
          };
        })
        .filter((h) => h.wrongFingerCount > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 3)
    : [];

  const summary: SessionSummary = {
    id: `run_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
    mode,
    layout,
    durationSec: Math.round(safeDur),
    hasVision,
    isDemoVision: hasVision && Boolean(isDemoVision),
    totalKeystrokes,
    errorKeystrokes,
    netWpm,
    rawWpm,
    accuracyPct,
    formCompliancePct,
    shiftCompliancePct,
    rhythmConsistencyPct,
    totalTravelKeys,
    optimalTravelKeys,
    efficiencyRatio,
    avgHomeRowDriftKeys,
    leftHandStrikes,
    rightHandStrikes,
    leftAvgLatencyMs: leftHandStrikes > 0 ? leftLatSum / leftHandStrikes : 0,
    rightAvgLatencyMs: rightHandStrikes > 0 ? rightLatSum / rightHandStrikes : 0,
    ergonomicScorePct,
    fatigueSpikeDetected,
    fingerBreakdown,
    badHabits,
    weakChars: Object.keys(updatedWeakChars),
    weakBigrams: Object.keys(updatedWeakBigrams),
  };

  return {
    summary,
    updatedWeakChars,
    updatedWeakBigrams,
  };
}
