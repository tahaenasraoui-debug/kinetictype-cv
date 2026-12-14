import type {
  AntiCheatFlag,
  AntiCheatVerdict,
  DrillMode,
  KeystrokeEventRecord,
  LanguageCode,
} from '../types';

export interface EvaluateAntiCheatInput {
  hasRealCamera: boolean;
  isDemoMode: boolean;
  rawRecords: KeystrokeEventRecord[];
  netWpm: number;
}

export interface TelemetryBatchPayload {
  sessionId: string;
  mode: DrillMode;
  language: LanguageCode;
  hasRealCamera: boolean;
  isDemoMode: boolean;
  keystrokeCount: number;
  trustedEventCount: number;
  visionTrackedCount: number;
  ikiStats: {
    meanMs: number;
    stdDevMs: number | null;
    minMs: number;
    maxBurst500ms: number;
  };
  totalFingerTravelKeys: number;
  netWpm: number;
  durationSec: number;
}

function computeIkiStdDev(records: KeystrokeEventRecord[]): {
  meanMs: number;
  stdDevMs: number | null;
  minMs: number;
} {
  const intervals = records
    .slice(1)
    .map((r) => r.interKeyMs)
    .filter((ms) => Number.isFinite(ms) && ms > 0 && ms <= 2000);

  if (intervals.length === 0) {
    return { meanMs: 0, stdDevMs: null, minMs: 0 };
  }

  const meanMs = intervals.reduce((acc, v) => acc + v, 0) / intervals.length;
  const minMs = intervals.reduce((min, v) => Math.min(min, v), intervals[0]);
  if (intervals.length < 4) {
    return { meanMs, stdDevMs: null, minMs };
  }

  const variance =
    intervals.reduce((acc, v) => acc + Math.pow(v - meanMs, 2), 0) / intervals.length;
  return { meanMs, stdDevMs: Math.round(Math.sqrt(variance) * 100) / 100, minMs };
}

function computeMaxBurst500ms(records: KeystrokeEventRecord[]): number {
  let left = 0;
  let maxBurst = 0;
  for (let right = 0; right < records.length; right++) {
    while (records[right].timestamp - records[left].timestamp > 500) {
      left += 1;
    }
    maxBurst = Math.max(maxBurst, right - left + 1);
  }
  return maxBurst;
}

export function evaluateRunAntiCheat(input: EvaluateAntiCheatInput): AntiCheatVerdict {
  const { hasRealCamera, isDemoMode, rawRecords, netWpm } = input;
  const flags: AntiCheatFlag[] = [];

  if (isDemoMode) {
    flags.push('demo_mode');
  } else if (!hasRealCamera) {
    flags.push('no_camera');
  }

  const total = rawRecords.length;
  const visionRecords = rawRecords.filter((r) => r.hasVision);
  const visionCoveragePct = total > 0 ? Math.round((visionRecords.length / total) * 100) : 0;

  if (hasRealCamera && !isDemoMode && total > 0 && visionCoveragePct < 75) {
    flags.push('low_cv_coverage');
  }

  const untrustedCount = rawRecords.filter((r) => r.isTrusted === false).length;
  if (untrustedCount > 0) {
    flags.push('untrusted_events');
  }

  if (total >= 20 && netWpm > 260) {
    flags.push('superhuman_wpm');
  }

  const iki = computeIkiStdDev(rawRecords);
  if (total >= 25 && iki.stdDevMs !== null && iki.stdDevMs < 8) {
    flags.push('robotic_cadence');
  }

  const maxBurst = computeMaxBurst500ms(rawRecords);
  if (maxBurst > 28) {
    flags.push('burst_anomaly');
  }

  const totalTravel = visionRecords.reduce((acc, r) => acc + r.travelDistanceKeys, 0);
  if (hasRealCamera && !isDemoMode && visionRecords.length >= 20 && totalTravel === 0) {
    flags.push('static_hands');
  }

  const eligibleForGlobalLeaderboard =
    flags.length === 0 && total > 0 && hasRealCamera && !isDemoMode;
  const penalty = flags.length * 0.25;
  const confidenceScore = eligibleForGlobalLeaderboard
    ? Math.max(0.8, Math.min(1, visionCoveragePct / 100))
    : Math.max(0, Math.round((1 - penalty) * 100) / 100);

  return {
    eligibleForGlobalLeaderboard,
    verifiedKeystrokes: eligibleForGlobalLeaderboard ? total : 0,
    flags,
    confidenceScore,
    ikiStdDevMs: iki.stdDevMs,
    visionCoveragePct,
  };
}

export function buildTelemetryBatchPayload(params: {
  sessionId: string;
  mode: DrillMode;
  language: LanguageCode;
  hasRealCamera: boolean;
  isDemoMode: boolean;
  rawRecords: KeystrokeEventRecord[];
  netWpm: number;
  durationSec: number;
}): TelemetryBatchPayload {
  const { rawRecords } = params;
  const iki = computeIkiStdDev(rawRecords);
  return {
    sessionId: params.sessionId,
    mode: params.mode,
    language: params.language,
    hasRealCamera: params.hasRealCamera,
    isDemoMode: params.isDemoMode,
    keystrokeCount: rawRecords.length,
    trustedEventCount: rawRecords.filter((r) => r.isTrusted !== false).length,
    visionTrackedCount: rawRecords.filter((r) => r.hasVision).length,
    ikiStats: {
      meanMs: Math.round(iki.meanMs * 10) / 10,
      stdDevMs: iki.stdDevMs,
      minMs: Math.round(iki.minMs * 10) / 10,
      maxBurst500ms: computeMaxBurst500ms(rawRecords),
    },
    totalFingerTravelKeys:
      Math.round(rawRecords.reduce((acc, r) => acc + r.travelDistanceKeys, 0) * 10) / 10,
    netWpm: params.netWpm,
    durationSec: params.durationSec,
  };
}
