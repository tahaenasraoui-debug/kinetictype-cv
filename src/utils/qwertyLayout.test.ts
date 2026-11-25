import { describe, expect, it } from 'vitest';
import type { KeyboardLayoutId } from '../types';
import {
  ALL_FINGERS,
  FINGER_COLORS,
  buildKeyboardKeys,
  findKeyForChar,
  getHomeRowCenters,
} from './qwertyLayout';

describe('qwertyLayout', () => {
  it('defines all 10 fingers and matching color palettes', () => {
    expect(ALL_FINGERS).toHaveLength(10);
    expect(new Set(ALL_FINGERS).size).toBe(10);
    for (const finger of ALL_FINGERS) {
      expect(FINGER_COLORS[finger].hex).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it.each<KeyboardLayoutId>(['QWERTY_ANSI', 'QWERTY_ISO', 'AZERTY_FR'])(
    'builds 5 full-width rows normalized to [0, 1] for %s',
    (layout) => {
      const keys = buildKeyboardKeys(layout);
      expect(keys.length).toBeGreaterThan(55);

      for (let row = 0; row < 5; row++) {
        const rowKeys = keys.filter((k) => k.row === row);
        expect(rowKeys.length).toBeGreaterThan(0);
        const totalWidth = rowKeys.reduce((acc, k) => acc + k.w, 0);
        expect(totalWidth).toBeCloseTo(1, 5);
        for (const key of rowKeys) {
          expect(key.x).toBeGreaterThanOrEqual(0);
          expect(key.x + key.w).toBeLessThanOrEqual(1.0001);
          expect(key.y).toBeCloseTo(row * 0.2, 5);
          expect(key.h).toBeCloseTo(0.2, 5);
        }
      }
    }
  );

  it('distinguishes ANSI, ISO, and AZERTY key positions and finger zones', () => {
    const ansi = buildKeyboardKeys('QWERTY_ANSI');
    const iso = buildKeyboardKeys('QWERTY_ISO');
    const azerty = buildKeyboardKeys('AZERTY_FR');

    expect(ansi.some((k) => k.code === 'IntlBackslash')).toBe(false);
    expect(iso.some((k) => k.code === 'IntlBackslash')).toBe(true);

    expect(findKeyForChar(ansi, 'q').code).toBe('KeyQ');
    expect(findKeyForChar(azerty, 'a').code).toBe('KeyQ');
    expect(findKeyForChar(azerty, 'q').code).toBe('KeyA');
    expect(findKeyForChar(azerty, 'z').code).toBe('KeyW');
    expect(findKeyForChar(azerty, 'w').code).toBe('KeyZ');
    expect(findKeyForChar(azerty, 'm').code).toBe('Semicolon');
    expect(findKeyForChar(azerty, '?').code).toBe('KeyM');
    expect(findKeyForChar(ansi, '?').code).toBe('Slash');
  });

  it('resolves shifted, whitespace, case-insensitive, and fallback characters', () => {
    const ansi = buildKeyboardKeys('QWERTY_ANSI');

    expect(findKeyForChar(ansi, 'F')).toMatchObject({ code: 'KeyF', finger: 'L-Index' });
    expect(findKeyForChar(ansi, 'J')).toMatchObject({ code: 'KeyJ', finger: 'R-Index' });
    expect(findKeyForChar(ansi, ' ').code).toBe('Space');
    expect(findKeyForChar(ansi, '\n').code).toBe('Enter');
    expect(findKeyForChar(ansi, '\t').code).toBe('Tab');
    expect(findKeyForChar(ansi, '€').code).toBe('Space');
  });

  it('computes home-row centers anchored on F and J', () => {
    const ansi = buildKeyboardKeys('QWERTY_ANSI');
    const centers = getHomeRowCenters(ansi);
    const keyF = ansi.find((k) => k.code === 'KeyF')!;
    const keyJ = ansi.find((k) => k.code === 'KeyJ')!;

    expect(centers['L-Index'].x).toBeCloseTo(keyF.x + keyF.w / 2, 5);
    expect(centers['L-Index'].y).toBeCloseTo(keyF.y + keyF.h / 2, 5);
    expect(centers['R-Index'].x).toBeCloseTo(keyJ.x + keyJ.w / 2, 5);
    expect(centers['R-Index'].y).toBeCloseTo(keyJ.y + keyJ.h / 2, 5);

    for (const finger of ALL_FINGERS) {
      expect(centers[finger].x).toBeGreaterThan(0);
      expect(centers[finger].x).toBeLessThan(1);
    }
  });
});
