import { describe, expect, it } from 'vitest';
import { APITUBE_LANGUAGES } from './languageWords';
import {
  ALL_BUILT_IN_LAYOUT_IDS,
  findExactKeyMatchForChar,
  getHomeRowCenters,
  getKeyboardLayoutData,
} from './qwertyLayout';
import { LANGUAGE_DEFAULT_LAYOUT } from './regionalLayouts';

describe('regionalLayouts & 60-language keyboard coverage', () => {
  it('builds all 53 built-in layouts cleanly with valid normalized bounds and home centers', () => {
    expect(ALL_BUILT_IN_LAYOUT_IDS).toHaveLength(53);

    for (const id of ALL_BUILT_IN_LAYOUT_IDS) {
      const { keys, scale, name } = getKeyboardLayoutData(id);
      expect(name.length).toBeGreaterThan(0);
      expect(keys.length).toBeGreaterThanOrEqual(42);
      expect(scale.cols).toBeGreaterThanOrEqual(12);
      expect(scale.rows).toBeGreaterThanOrEqual(4);

      for (const k of keys) {
        expect(k.x).toBeGreaterThanOrEqual(-0.05);
        expect(k.x + k.w).toBeLessThanOrEqual(1.05);
        expect(k.y).toBeGreaterThanOrEqual(-0.05);
        expect(k.y + k.h).toBeLessThanOrEqual(1.05);
      }

      const centers = getHomeRowCenters(keys);
      for (const center of Object.values(centers)) {
        expect(center.x).toBeGreaterThan(0);
        expect(center.x).toBeLessThan(1);
        expect(center.y).toBeGreaterThan(0);
        expect(center.y).toBeLessThan(1);
      }
    }
  });

  it('maps every one of the 60 APITube languages to a valid built-in keyboard layout', () => {
    const builtInSet = new Set<string>(ALL_BUILT_IN_LAYOUT_IDS);
    for (const lang of APITUBE_LANGUAGES) {
      const mappedId = LANGUAGE_DEFAULT_LAYOUT[lang.code];
      expect(mappedId).toBeDefined();
      expect(builtInSet.has(mappedId)).toBe(true);
    }
  });

  it('covers 100% of characters in all 58 non-logographic language word banks on their regional layout', () => {
    const failures: string[] = [];

    for (const lang of APITUBE_LANGUAGES) {
      if (lang.code === 'zh' || lang.code === 'ja') continue;
      const layoutId = LANGUAGE_DEFAULT_LAYOUT[lang.code];
      const { keys } = getKeyboardLayoutData(layoutId);

      const missingChars = new Set<string>();
      for (const word of lang.words) {
        for (const ch of word) {
          if (!/\S/.test(ch)) continue;
          if (!findExactKeyMatchForChar(keys, ch)) {
            missingChars.add(ch);
          }
        }
      }

      if (missingChars.size > 0) {
        failures.push(`${lang.code} (${layoutId}) missing: ${Array.from(missingChars).join(', ')}`);
      }
    }

    expect(failures).toEqual([]);
  });
});
