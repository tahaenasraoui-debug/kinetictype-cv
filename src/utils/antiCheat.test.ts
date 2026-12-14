import { describe, expect, it } from 'vitest';
import type { KeyDef, KeystrokeEventRecord } from '../types';
import { buildTelemetryBatchPayload, evaluateRunAntiCheat } from './antiCheat';

const SAMPLE_KEY: KeyDef = {
  code: 'KeyF',
  label: 'F',
  chars: ['f', 'F'],
  x: 0.25,
  y: 0.4,
  w: 0.06,
  h: 0.18,
  finger: 'L-Index',
  row: 2,
};

function makeRecords(
  count: number,
  opts?: {
    hasVision?: boolean;
    isTrusted?: boolean;
    ikiFn?: (idx: number) => number;
    travel?: number;
    stepMs?: number;
  }
): KeystrokeEventRecord[] {
  const records: KeystrokeEventRecord[] = [];
  let ts = 1000;
  for (let i = 0; i < count; i++) {
    const iki = opts?.ikiFn ? opts.ikiFn(i) : 110 + ((i * 29) % 75);
    ts += opts?.stepMs ?? iki;
    records.push({
      timestamp: ts,
      expectedChar: 'f',
      typedChar: 'f',
      isCharCorrect: true,
      keyDef: SAMPLE_KEY,
      expectedFinger: 'L-Index',
      detectedFinger: 'L-Index',
      isFingerCorrect: true,
      hasVision: opts?.hasVision ?? true,
      travelDistanceKeys: opts?.travel ?? 0.6,
      optimalDistanceKeys: 0.5,
      interKeyMs: iki,
      isSameFingerBigram: false,
      isTrusted: opts?.isTrusted ?? true,
    });
  }
  return records;
}

describe('antiCheat', () => {
  it('accepts natural human typing with active physical camera tracking (+1 per key)', () => {
    const records = makeRecords(35);
    const verdict = evaluateRunAntiCheat({
      hasRealCamera: true,
      isDemoMode: false,
      rawRecords: records,
      netWpm: 92,
    });

    expect(verdict.eligibleForGlobalLeaderboard).toBe(true);
    expect(verdict.verifiedKeystrokes).toBe(35);
    expect(verdict.flags).toEqual([]);
    expect(verdict.visionCoveragePct).toBe(100);
  });

  it('rejects keyboard-only mode and simulated demo hands', () => {
    const records = makeRecords(30, { hasVision: false });
    const noCam = evaluateRunAntiCheat({
      hasRealCamera: false,
      isDemoMode: false,
      rawRecords: records,
      netWpm: 80,
    });
    expect(noCam.eligibleForGlobalLeaderboard).toBe(false);
    expect(noCam.verifiedKeystrokes).toBe(0);
    expect(noCam.flags).toContain('no_camera');

    const demo = evaluateRunAntiCheat({
      hasRealCamera: true,
      isDemoMode: true,
      rawRecords: makeRecords(30),
      netWpm: 80,
    });
    expect(demo.eligibleForGlobalLeaderboard).toBe(false);
    expect(demo.verifiedKeystrokes).toBe(0);
    expect(demo.flags).toContain('demo_mode');
  });

  it('flags robotic macro cadence, bursts, untrusted synthetic events, and static hands', () => {
    const macroRecords = makeRecords(30, {
      ikiFn: () => 50,
      stepMs: 10,
      isTrusted: false,
      travel: 0,
    });
    const verdict = evaluateRunAntiCheat({
      hasRealCamera: true,
      isDemoMode: false,
      rawRecords: macroRecords,
      netWpm: 290,
    });

    expect(verdict.eligibleForGlobalLeaderboard).toBe(false);
    expect(verdict.verifiedKeystrokes).toBe(0);
    expect(verdict.flags).toEqual(
      expect.arrayContaining([
        'untrusted_events',
        'superhuman_wpm',
        'robotic_cadence',
        'burst_anomaly',
        'static_hands',
      ])
    );

    const payload = buildTelemetryBatchPayload({
      sessionId: 'sess-1',
      mode: '30s',
      language: 'en',
      hasRealCamera: true,
      isDemoMode: false,
      rawRecords: macroRecords,
      netWpm: 290,
      durationSec: 5,
    });
    expect(payload.keystrokeCount).toBe(30);
    expect(payload.trustedEventCount).toBe(0);
  });
});
