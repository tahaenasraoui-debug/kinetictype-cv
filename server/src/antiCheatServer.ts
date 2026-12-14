import type { AntiCheatFlag, DrillMode, LanguageCode } from '../../src/types/index.ts';

export interface ServerTelemetryInput {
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

export interface ServerAntiCheatResult {
  accepted: boolean;
  verifiedDelta: number;
  flags: AntiCheatFlag[];
  visionCoveragePct: number;
  confidenceScore: number;
}

export function verifyServerTelemetry(input: ServerTelemetryInput): ServerAntiCheatResult {
  const flags: AntiCheatFlag[] = [];

  if (input.isDemoMode) {
    flags.push('demo_mode');
  } else if (!input.hasRealCamera) {
    flags.push('no_camera');
  }

  const keystrokeCount =
    Number.isInteger(input.keystrokeCount) &&
    input.keystrokeCount > 0 &&
    input.keystrokeCount <= 5000
      ? input.keystrokeCount
      : 0;
  const trustedCount =
    Number.isInteger(input.trustedEventCount) && input.trustedEventCount >= 0
      ? input.trustedEventCount
      : 0;
  const visionCount =
    Number.isInteger(input.visionTrackedCount) && input.visionTrackedCount >= 0
      ? input.visionTrackedCount
      : 0;
  const durationSec =
    typeof input.durationSec === 'number' &&
    Number.isFinite(input.durationSec) &&
    input.durationSec > 0
      ? input.durationSec
      : 0;

  if (keystrokeCount === 0 || durationSec === 0) {
    return {
      accepted: false,
      verifiedDelta: 0,
      flags: flags.length > 0 ? flags : ['no_camera'],
      visionCoveragePct: 0,
      confidenceScore: 0,
    };
  }

  const visionCoveragePct = Math.round(
    (Math.min(keystrokeCount, visionCount) / keystrokeCount) * 100
  );
  if (input.hasRealCamera && !input.isDemoMode && visionCoveragePct < 75) {
    flags.push('low_cv_coverage');
  }

  if (trustedCount < keystrokeCount) {
    flags.push('untrusted_events');
  }

  const derivedKeysPerSec = keystrokeCount / Math.max(0.25, durationSec);
  if (
    (keystrokeCount >= 20 && input.netWpm > 260) ||
    (durationSec >= 2 && derivedKeysPerSec > 26)
  ) {
    flags.push('superhuman_wpm');
  }

  const stdDevMs = input.ikiStats?.stdDevMs;
  if (
    keystrokeCount >= 25 &&
    typeof stdDevMs === 'number' &&
    Number.isFinite(stdDevMs) &&
    stdDevMs < 8
  ) {
    flags.push('robotic_cadence');
  }

  const maxBurst = input.ikiStats?.maxBurst500ms ?? 0;
  if (maxBurst > 28) {
    flags.push('burst_anomaly');
  }

  if (
    input.hasRealCamera &&
    !input.isDemoMode &&
    visionCount >= 20 &&
    (!Number.isFinite(input.totalFingerTravelKeys) || input.totalFingerTravelKeys <= 0)
  ) {
    flags.push('static_hands');
  }

  const accepted = flags.length === 0 && input.hasRealCamera && !input.isDemoMode;
  const confidenceScore = accepted
    ? Math.max(0.8, Math.min(1, visionCoveragePct / 100))
    : Math.max(0, Math.round((1 - flags.length * 0.25) * 100) / 100);

  return {
    accepted,
    verifiedDelta: accepted ? keystrokeCount : 0,
    flags,
    visionCoveragePct,
    confidenceScore,
  };
}
