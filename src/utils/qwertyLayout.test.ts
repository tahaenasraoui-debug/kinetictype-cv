import { describe, expect, it } from 'vitest';
import type { KeyboardGeometryPreset, KeyboardLayoutId } from '../types';
import {
  ALL_FINGERS,
  FINGER_COLORS,
  buildKeyboardKeys,
  findKeyByCode,
  findKeyForChar,
  getExpectedShiftHand,
  getHomeRowCenters,
} from './qwertyLayout';

const ALL_LAYOUTS: KeyboardLayoutId[] = [
  'QWERTY_ANSI',
  'QWERTY_ISO',
  'AZERTY_FR',
  'QWERTZ_DE',
  'COLEMAK',
  'DVORAK',
];

const ALL_GEOMETRIES: KeyboardGeometryPreset[] = ['STANDARD_ANSI', 'COMPACT_65', 'MAC_LAPTOP'];

describe('qwertyLayout', () => {
  it('defines all 10 fingers and matching color palettes', () => {
    expect(ALL_FINGERS).toHaveLength(10);
    expect(new Set(ALL_FINGERS).size).toBe(10);
    for (const finger of ALL_FINGERS) {
      expect(FINGER_COLORS[finger].hex).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it.each(ALL_LAYOUTS)(
    'builds 5 full-width rows normalized to [0, 1] including L-shaped ISO Enter for %s',
    (layout) => {
      const keys = buildKeyboardKeys(layout);
      expect(keys.length).toBeGreaterThan(55);

      for (let row = 0; row < 5; row++) {
        const rowKeys = keys.filter((k) => k.row === row);
        expect(rowKeys.length).toBeGreaterThan(0);

        const isoLowerFill =
          row === 2
            ? keys
                .filter((k) => k.row === 1 && k.isIsoEnter && k.isoLowerW !== undefined)
                .reduce((acc, k) => acc + (k.isoLowerW ?? 0), 0)
            : 0;
        const totalWidth = rowKeys.reduce((acc, k) => acc + k.w, 0) + isoLowerFill;
        expect(totalWidth).toBeCloseTo(1, 5);

        for (const key of rowKeys) {
          expect(key.x).toBeGreaterThanOrEqual(0);
          expect(key.x + key.w).toBeLessThanOrEqual(1.0001);
          expect(key.y).toBeCloseTo(row * 0.2, 5);
          if (key.isIsoEnter) {
            expect(key.h).toBeCloseTo(0.4, 5);
            expect(key.isoLowerX).toBeGreaterThan(key.x);
            expect(key.isoLowerW).toBeCloseTo(1.25 / 15, 5);
          } else {
            expect(key.h).toBeCloseTo(0.2, 5);
          }
        }
      }
    }
  );

  it.each(ALL_GEOMETRIES)('builds valid full-width row 4 for geometry preset %s', (geometry) => {
    const keys = buildKeyboardKeys('QWERTY_ANSI', geometry);
    const row4 = keys.filter((k) => k.row === 4);
    const totalWidth = row4.reduce((acc, k) => acc + k.w, 0);
    expect(totalWidth).toBeCloseTo(1, 5);
    expect(row4.some((k) => k.code === 'Space')).toBe(true);
  });

  it('distinguishes ANSI, ISO, AZERTY, QWERTZ, Colemak, and Dvorak key positions', () => {
    const ansi = buildKeyboardKeys('QWERTY_ANSI');
    const iso = buildKeyboardKeys('QWERTY_ISO');
    const azerty = buildKeyboardKeys('AZERTY_FR');
    const qwertz = buildKeyboardKeys('QWERTZ_DE');
    const colemak = buildKeyboardKeys('COLEMAK');
    const dvorak = buildKeyboardKeys('DVORAK');

    expect(ansi.some((k) => k.code === 'IntlBackslash')).toBe(false);
    expect(iso.some((k) => k.code === 'IntlBackslash')).toBe(true);
    expect(iso.filter((k) => k.code === 'Enter')).toHaveLength(1);
    expect(iso.find((k) => k.code === 'Enter')?.isIsoEnter).toBe(true);

    expect(findKeyForChar(ansi, 'q').code).toBe('KeyQ');
    expect(findKeyForChar(azerty, 'a').code).toBe('KeyQ');
    expect(findKeyForChar(azerty, 'q').code).toBe('KeyA');
    expect(findKeyForChar(azerty, 'z').code).toBe('KeyW');
    expect(findKeyForChar(azerty, 'w').code).toBe('KeyZ');
    expect(findKeyForChar(azerty, 'm').code).toBe('Semicolon');
    expect(findKeyForChar(azerty, '?').code).toBe('KeyM');
    expect(findKeyForChar(ansi, '?').code).toBe('Slash');

    expect(findKeyForChar(qwertz, 'z').code).toBe('KeyY');
    expect(findKeyForChar(qwertz, 'y').code).toBe('KeyZ');
    expect(findKeyForChar(colemak, 't').code).toBe('KeyF');
    expect(findKeyForChar(colemak, 'n').code).toBe('KeyJ');
    expect(findKeyForChar(dvorak, 'e').code).toBe('KeyD');
    expect(findKeyForChar(dvorak, 'h').code).toBe('KeyJ');
  });

  it('maps Backquote (` and ~) to L-Pinky and resolves whitespace/fallback characters', () => {
    const ansi = buildKeyboardKeys('QWERTY_ANSI');

    expect(findKeyForChar(ansi, '`')).toMatchObject({ code: 'Backquote', finger: 'L-Pinky' });
    expect(findKeyForChar(ansi, '~')).toMatchObject({ code: 'Backquote', finger: 'L-Pinky' });
    expect(findKeyForChar(ansi, 'F')).toMatchObject({ code: 'KeyF', finger: 'L-Index' });
    expect(findKeyForChar(ansi, 'J')).toMatchObject({ code: 'KeyJ', finger: 'R-Index' });
    expect(findKeyForChar(ansi, ' ').code).toBe('Space');
    expect(findKeyForChar(ansi, '\n').code).toBe('Enter');
    expect(findKeyForChar(ansi, '\t').code).toBe('Tab');
    expect(findKeyForChar(ansi, '€').code).toBe('Space');
    expect(findKeyByCode(ansi, 'KeyF')?.finger).toBe('L-Index');
    expect(findKeyByCode(ansi, 'NonExistent')).toBeUndefined();
  });

  it('computes expected opposite-hand Shift key for shifted characters', () => {
    const ansi = buildKeyboardKeys('QWERTY_ANSI');
    const keyF = findKeyByCode(ansi, 'KeyF')!;
    const keyJ = findKeyByCode(ansi, 'KeyJ')!;
    const key1 = findKeyByCode(ansi, 'Digit1')!;

    expect(getExpectedShiftHand(keyF, 'F')).toBe('ShiftRight');
    expect(getExpectedShiftHand(keyF, 'f')).toBeNull();
    expect(getExpectedShiftHand(keyJ, 'J')).toBe('ShiftLeft');
    expect(getExpectedShiftHand(key1, '!')).toBe('ShiftRight');
    expect(getExpectedShiftHand(key1, '1')).toBeNull();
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
