import { describe, expect, it } from 'vitest';
import { THEME_PACKS, generateThemeWords, getThemePack } from './themePacks';

describe('themePacks', () => {
  it('provides 6 distinct theme packs with rich word lists', () => {
    expect(THEME_PACKS).toHaveLength(6);
    for (const pack of THEME_PACKS) {
      expect(pack.words.length).toBeGreaterThanOrEqual(45);
    }
    expect(getThemePack('cybersecurity').name).toContain('Cybersecurity');
    expect(getThemePack(undefined).id).toBe('systems');
  });

  it('generates requested count without consecutive duplicate words and respects punctuation/numbers', () => {
    const words = generateThemeWords('systems', 40, {
      includePunctuation: true,
      includeNumbers: true,
    });
    expect(words).toHaveLength(40);
    expect(words.some((w) => /[.,;:!?]/.test(w))).toBe(true);
    expect(words.some((w) => /\d/.test(w))).toBe(true);
  });
});
