import { describe, expect, it } from 'vitest';
import type { KeystrokeEventRecord } from '../types';
import { getKeyMastery, getPracticeLetters, updateKeyStats } from './keyMastery';
import { generateMoreWords } from './drillGenerator';
import { buildKeyboardKeys, findKeyForChar, getKeyboardLayoutData } from './qwertyLayout';

const KEYS = buildKeyboardKeys('QWERTY_ANSI');

function strike(char: string, isCharCorrect = true, interKeyMs = 150): KeystrokeEventRecord {
  const keyDef = findKeyForChar(KEYS, char);
  return {
    timestamp: 0,
    expectedChar: char,
    typedChar: isCharCorrect ? char : '?',
    isCharCorrect,
    keyDef,
    expectedFinger: keyDef.finger,
    detectedFinger: keyDef.finger,
    isFingerCorrect: true,
    hasVision: false,
    travelDistanceKeys: 0,
    optimalDistanceKeys: 0,
    interKeyMs,
    isSameFingerBigram: false,
  };
}

const repeat = (n: number, make: () => KeystrokeEventRecord) => Array.from({ length: n }, make);

describe('key mastery', () => {
  it('stays unmeasured until a key has been struck five times', () => {
    const four = updateKeyStats(
      {},
      repeat(4, () => strike('k'))
    );
    expect(getKeyMastery(four.k).level).toBe('unmeasured');
    expect(getKeyMastery(undefined).level).toBe('unmeasured');
    const five = updateKeyStats(four, [strike('k')]);
    expect(getKeyMastery(five.k)).toMatchObject({ level: 'solid', accuracyPct: 100, avgMs: 150 });
  });

  it('grades by accuracy and counts capitals toward the same key', () => {
    const stats = updateKeyStats({}, [
      ...repeat(8, () => strike('a')),
      ...repeat(2, () => strike('A', false)),
      ...repeat(19, () => strike('b')),
      strike('b', false),
    ]);
    expect(getKeyMastery(stats.a)).toMatchObject({ level: 'weak', accuracyPct: 80 });
    expect(getKeyMastery(stats.b)).toMatchObject({ level: 'learning', accuracyPct: 95 });
  });

  it('lets recent practice outweigh old mistakes', () => {
    const old = updateKeyStats(
      {},
      repeat(100, () => strike('e', false))
    );
    let now = old;
    for (let run = 0; run < 10; run++) {
      now = updateKeyStats(
        now,
        repeat(50, () => strike('e'))
      );
    }
    expect(getKeyMastery(now.e).level).toBe('solid');
  });

  it('lists the letters of the active script', () => {
    expect(getPracticeLetters(KEYS)).toEqual('abcdefghijklmnopqrstuvwxyz'.split(''));
    const greek = getPracticeLetters(getKeyboardLayoutData('GREEK_EL', 'STANDARD_ANSI', []).keys);
    expect(greek).toContain('λ');
    expect(greek).not.toContain('l');
  });
});

describe('single-key drill', () => {
  it('fills most of the drill with words containing the chosen key', () => {
    const words = generateMoreWords(400, 'weakness', {}, {}, { language: 'en', focusKey: 'v' });
    const share = words.filter((w) => w.includes('v')).length / words.length;
    expect(share).toBeGreaterThan(0.6);
    expect(share).toBeLessThan(0.95);
  });

  it('falls back to normal words when no word uses the key', () => {
    const words = generateMoreWords(20, 'weakness', {}, {}, { language: 'el', focusKey: 'q' });
    expect(words).toHaveLength(20);
  });
});
