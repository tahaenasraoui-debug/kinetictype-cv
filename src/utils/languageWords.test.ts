import { describe, expect, it } from 'vitest';
import type { LanguageCode } from '../types';
import { generateMoreWords, generateTypingPrompt } from './drillGenerator';
import {
  APITUBE_LANGUAGES,
  getLanguageDefinition,
  getWordsForLanguage,
  isValidLanguageCode,
} from './languageWords';

const EXPECTED_APITUBE_CODES: LanguageCode[] = [
  'af',
  'sq',
  'ar',
  'hy',
  'az',
  'eu',
  'by',
  'bn',
  'bs',
  'bg',
  'ca',
  'zh',
  'hr',
  'cs',
  'da',
  'nl',
  'en',
  'et',
  'fi',
  'fr',
  'ka',
  'de',
  'el',
  'gu',
  'he',
  'hi',
  'hu',
  'is',
  'id',
  'ga',
  'it',
  'ja',
  'kn',
  'ko',
  'la',
  'lv',
  'lt',
  'mk',
  'ms',
  'mt',
  'no',
  'fa',
  'pl',
  'pt',
  'ro',
  'sr',
  'sk',
  'sl',
  'es',
  'sw',
  'sv',
  'ta',
  'te',
  'th',
  'tr',
  'un',
  'ur',
  'vi',
  'cy',
  'yi',
];

describe('languageWords (APITube 60 languages)', () => {
  it('supports every APITube language code including by and un while rejecting be', () => {
    expect(APITUBE_LANGUAGES).toHaveLength(60);
    const actualCodes = new Set(APITUBE_LANGUAGES.map((l) => l.code));
    expect(actualCodes.size).toBe(60);

    for (const code of EXPECTED_APITUBE_CODES) {
      expect(actualCodes.has(code)).toBe(true);
      expect(isValidLanguageCode(code)).toBe(true);
    }

    expect(isValidLanguageCode('be')).toBe(false);
    expect(getLanguageDefinition('by').name).toBe('Belarusian');
    expect(getLanguageDefinition('un').code).toBe('un');
  });

  it('provides at least 50 unique single-token words for every language', () => {
    for (const def of APITUBE_LANGUAGES) {
      expect(def.words.length).toBeGreaterThanOrEqual(50);
      const unique = new Set(def.words);
      expect(unique.size).toBe(def.words.length);
      for (const word of def.words) {
        expect(word.trim().length).toBeGreaterThan(0);
        expect(/\s/.test(word)).toBe(false);
      }
    }
  });

  it('sets RTL direction and IME hints accurately', () => {
    for (const rtl of ['ar', 'he', 'fa', 'ur', 'yi'] as const) {
      expect(getLanguageDefinition(rtl).dir).toBe('rtl');
    }
    expect(getLanguageDefinition('en').dir).toBe('ltr');
    expect(getLanguageDefinition('zh').usesIme).toBe(true);
    expect(getLanguageDefinition('ja').usesIme).toBe(true);
    expect(getLanguageDefinition('ko').usesIme).toBe(true);
  });

  it('generates typing prompts and streams words using the selected language bank', () => {
    const frenchPrompt = generateTypingPrompt('50w', {}, {}, '', { language: 'fr' });
    const frenchSet = new Set(getWordsForLanguage('fr'));
    const frenchWords = frenchPrompt.split(' ');
    expect(frenchWords).toHaveLength(50);
    expect(frenchWords.every((w) => frenchSet.has(w))).toBe(true);

    const arabicMore = generateMoreWords(20, '30s', {}, {}, { language: 'ar' });
    const arabicSet = new Set(getWordsForLanguage('ar'));
    expect(arabicMore).toHaveLength(20);
    expect(arabicMore.every((w) => arabicSet.has(w))).toBe(true);
  });
});
