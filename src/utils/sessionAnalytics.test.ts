import { describe, expect, it } from 'vitest';
import type { KeystrokeEventRecord } from '../types';
import { buildKeyboardKeys, findKeyForChar } from './qwertyLayout';
import { computeSessionSummary } from './sessionAnalytics';

const KEYS = buildKeyboardKeys('QWERTY_ANSI');

function makeRecord(
  char: string,
  overrides: Partial<KeystrokeEventRecord> = {}
): KeystrokeEventRecord {
  const keyDef = findKeyForChar(KEYS, char);
  return {
    timestamp: 1000,
    expectedChar: char,
    typedChar: char,
    isCharCorrect: true,
    keyDef,
    actualKeyDef: keyDef,
    expectedFinger: keyDef.finger,
    detectedFinger: keyDef.finger,
    isFingerCorrect: true,
    hasVision: true,
    travelDistanceKeys: 1.0,
    optimalDistanceKeys: 0.9,
    interKeyMs: 140,
    isSameFingerBigram: false,
    ...overrides,
  };
}

describe('sessionAnalytics', () => {
  it('returns null for CV-only metrics in Keystroke-Only mode instead of fabricating 100%', () => {
    const rawRecords = [
      makeRecord('f', { hasVision: false }),
      makeRecord('j', { hasVision: false }),
      makeRecord('a', { hasVision: false, isCharCorrect: false, typedChar: 's' }),
      makeRecord('a', { hasVision: false }),
    ];
    const finalCharRecords = [rawRecords[0], rawRecords[1], rawRecords[3]];

    const { summary } = computeSessionSummary({
      mode: '30s',
      layout: 'QWERTY_ANSI',
      durationSec: 10,
      hasVision: false,
      rawRecords,
      finalCharRecords,
      homeDriftSamples: [],
      ulnarSamples: [],
      prevWeakChars: {},
      prevWeakBigrams: {},
    });

    expect(summary.hasVision).toBe(false);
    expect(summary.formCompliancePct).toBeNull();
    expect(summary.efficiencyRatio).toBeNull();
    expect(summary.avgHomeRowDriftKeys).toBeNull();
    expect(summary.ergonomicScorePct).toBeNull();
    expect(summary.fatigueSpikeDetected).toBe(false);
    expect(summary.badHabits).toEqual([]);
    // Honest accuracy reflects the backspaced error (3/4 = 75%)
    expect(summary.totalKeystrokes).toBe(4);
    expect(summary.errorKeystrokes).toBe(1);
    expect(summary.accuracyPct).toBe(75);
  });

  it('scores finger form as unmeasured, not perfect, when tracking saw no strike', () => {
    const rawRecords = [makeRecord('f', { hasVision: false })];
    const { summary } = computeSessionSummary({
      mode: '30s',
      layout: 'QWERTY_ANSI',
      durationSec: 5,
      hasVision: true,
      rawRecords,
      finalCharRecords: rawRecords,
      homeDriftSamples: [],
      ulnarSamples: [],
      prevWeakChars: {},
      prevWeakBigrams: {},
    });
    expect(summary.formCompliancePct).toBeNull();
    expect(summary.efficiencyRatio).toBeNull();
  });

  it('does not credit auto-inserted indentation as typed speed', () => {
    const typed = Array.from({ length: 50 }, () => makeRecord('f'));
    const indent = Array.from({ length: 50 }, () => makeRecord(' ', { isAutoInserted: true }));
    const { summary } = computeSessionSummary({
      mode: 'code_py',
      layout: 'QWERTY_ANSI',
      durationSec: 60,
      hasVision: false,
      rawRecords: typed,
      finalCharRecords: [...typed, ...indent],
      homeDriftSamples: [],
      ulnarSamples: [],
      prevWeakChars: {},
      prevWeakBigrams: {},
    });
    expect(summary.netWpm).toBe(10);
  });

  it('tracks weak letters in every script, not only a-z', () => {
    const miss = (char: string) => makeRecord(char, { isCharCorrect: false, typedChar: 'x' });
    const rawRecords = [miss('س'), miss('ж'), miss('ñ'), miss('क'), miss('7')];
    const { updatedWeakChars } = computeSessionSummary({
      mode: '30s',
      layout: 'QWERTY_ANSI',
      durationSec: 5,
      hasVision: false,
      rawRecords,
      finalCharRecords: rawRecords,
      homeDriftSamples: [],
      ulnarSamples: [],
      prevWeakChars: {},
      prevWeakBigrams: {},
    });
    expect(Object.keys(updatedWeakChars).sort()).toEqual(['ñ', 'ж', 'س', 'क'].sort());
  });

  it('computes hand balance from detectedFinger in CV mode and identifies bad habits', () => {
    // Expected right-hand key 'j' struck by left index finger 'L-Index'
    const rawRecords = [
      makeRecord('j', { detectedFinger: 'L-Index', isFingerCorrect: false }),
      makeRecord('k', { detectedFinger: 'L-Index', isFingerCorrect: false }),
      makeRecord('f', { detectedFinger: 'L-Index', isFingerCorrect: true }),
    ];

    const { summary } = computeSessionSummary({
      mode: '30s',
      layout: 'QWERTY_ANSI',
      durationSec: 5,
      hasVision: true,
      rawRecords,
      finalCharRecords: rawRecords,
      homeDriftSamples: [0.25, 0.35],
      ulnarSamples: [10, 14],
      prevWeakChars: {},
      prevWeakBigrams: {},
    });

    expect(summary.formCompliancePct).toBe(33);
    expect(summary.leftHandStrikes).toBe(3);
    expect(summary.rightHandStrikes).toBe(0);
    expect(summary.avgHomeRowDriftKeys).toBeCloseTo(0.3, 5);
    expect(summary.ergonomicScorePct).toBe(100);
    expect(summary.badHabits[0].expectedFinger).toBe('R-Index');
    expect(summary.badHabits[0].commonWrongFinger).toBe('L-Index');
  });

  it('tracks opposite-hand Shift compliance only when Shift key presses are observed', () => {
    const rawRecords = [
      makeRecord('F', {
        shiftExpected: 'ShiftRight',
        shiftUsed: 'ShiftRight',
        isShiftHandCorrect: true,
      }),
      makeRecord('J', {
        shiftExpected: 'ShiftLeft',
        shiftUsed: 'ShiftRight',
        isShiftHandCorrect: false,
      }),
    ];

    const { summary } = computeSessionSummary({
      mode: '50w',
      layout: 'QWERTY_ANSI',
      durationSec: 5,
      hasVision: false,
      rawRecords,
      finalCharRecords: rawRecords,
      homeDriftSamples: [],
      ulnarSamples: [],
      prevWeakChars: {},
      prevWeakBigrams: {},
    });

    expect(summary.shiftCompliancePct).toBe(50);

    const noShiftEvents = computeSessionSummary({
      mode: '50w',
      layout: 'QWERTY_ANSI',
      durationSec: 5,
      hasVision: false,
      rawRecords: [makeRecord('T', { shiftExpected: 'ShiftRight', shiftUsed: null })],
      finalCharRecords: [makeRecord('T')],
      homeDriftSamples: [],
      ulnarSamples: [],
      prevWeakChars: {},
      prevWeakBigrams: {},
    });
    expect(noShiftEvents.summary.shiftCompliancePct).toBeNull();
  });

  it('applies exponential decay to previously weak chars & bigrams when mastered', () => {
    const rawRecords = [
      makeRecord('z', { hasVision: true, isCharCorrect: true, isFingerCorrect: true }),
      makeRecord('q', { hasVision: true, isCharCorrect: true, isFingerCorrect: true }),
    ];

    const { updatedWeakChars, updatedWeakBigrams } = computeSessionSummary({
      mode: 'weakness',
      layout: 'QWERTY_ANSI',
      durationSec: 5,
      hasVision: true,
      rawRecords,
      finalCharRecords: rawRecords,
      homeDriftSamples: [],
      ulnarSamples: [],
      prevWeakChars: { z: 2.0, x: 0.25 },
      prevWeakBigrams: { qu: 1.0 },
    });

    expect(updatedWeakChars.z).toBeLessThan(2.0);
    expect(updatedWeakChars.x).toBeUndefined(); // decayed below 0.2 threshold
    expect(updatedWeakBigrams.qu).toBeLessThan(1.0);
  });

  it('detects late-run fatigue spike when second-half travel exceeds early-half by >28%', () => {
    const early = Array.from({ length: 6 }, () => makeRecord('f', { travelDistanceKeys: 1.0 }));
    const late = Array.from({ length: 6 }, () => makeRecord('f', { travelDistanceKeys: 2.0 }));
    const rawRecords = [...early, ...late];

    const { summary } = computeSessionSummary({
      mode: '60s',
      layout: 'QWERTY_ANSI',
      durationSec: 30,
      hasVision: true,
      rawRecords,
      finalCharRecords: rawRecords,
      homeDriftSamples: [],
      ulnarSamples: [],
      prevWeakChars: {},
      prevWeakBigrams: {},
    });

    expect(summary.fatigueSpikeDetected).toBe(true);
  });
});
