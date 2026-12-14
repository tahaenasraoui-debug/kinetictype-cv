import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DrillMode } from '../types';
import { CODE_MODES, generateMoreWords, generateTypingPrompt } from './drillGenerator';

describe('drillGenerator', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns trimmed custom text or helpful fallback prompt in custom mode', () => {
    expect(generateTypingPrompt('custom', {}, {}, '  const x = 42;  ')).toBe('const x = 42;');
    const emptyFallback = generateTypingPrompt('custom', {}, {}, '   ');
    expect(emptyFallback.length).toBeGreaterThan(20);
  });

  it('returns valid code snippets for code_ts and code_py modes', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const tsSnippet = generateTypingPrompt('code_ts');
    const pySnippet = generateTypingPrompt('code_py');

    expect(tsSnippet).toContain('solveHomography');
    expect(pySnippet).toContain('def compute_wpm');
  });

  it('offers multiple distinct code snippets across random draws', () => {
    const tsSet = new Set<string>();
    const pySet = new Set<string>();
    for (let i = 0; i < 10; i++) {
      vi.spyOn(Math, 'random').mockReturnValueOnce(i / 10);
      tsSet.add(generateTypingPrompt('code_ts'));
      vi.spyOn(Math, 'random').mockReturnValueOnce(i / 10);
      pySet.add(generateTypingPrompt('code_py'));
    }
    expect(tsSet.size).toBeGreaterThanOrEqual(8);
    expect(pySet.size).toBeGreaterThanOrEqual(8);
  });

  it.each<[DrillMode, number]>([
    ['15s', 40],
    ['30s', 75],
    ['60s', 130],
    ['50w', 50],
    ['weakness', 50],
  ])('generates expected word count for %s mode', (mode, expectedWords) => {
    const prompt = generateTypingPrompt(mode);
    const words = prompt.split(' ');
    expect(words).toHaveLength(expectedWords);
    expect(words.every((w) => w.length > 0)).toBe(true);
  });

  it('avoids identical consecutive words and supports streaming more words', () => {
    const words = generateMoreWords(60, '30s', {}, {}, {}, 'the');
    expect(words).toHaveLength(60);
    expect(words[0]).not.toBe('the');
    for (let i = 1; i < words.length; i++) {
      expect(words[i]).not.toBe(words[i - 1]);
    }
  });

  it('supports punctuation and numbers drill options', () => {
    const prompt = generateTypingPrompt('50w', {}, {}, '', {
      includePunctuation: true,
      includeNumbers: true,
    });
    expect(/[.,;:!?"]/.test(prompt)).toBe(true);
    expect(/\d/.test(prompt)).toBe(true);
  });

  it('heavily prioritizes words containing weak characters and weak bigrams in weakness mode', () => {
    const prompt = generateTypingPrompt('weakness', { z: 5000 }, { qu: 5000 });
    const words = prompt.split(' ');
    const matching = words.filter((w) => w.includes('z') || w.includes('qu'));

    expect(matching.length).toBeGreaterThan(40);
  });

  it('generates prompts for all 8 coding languages, themes, and open-source books', () => {
    for (const cm of CODE_MODES) {
      const codePrompt = generateTypingPrompt(cm.id);
      expect(codePrompt.trim().length).toBeGreaterThan(20);
    }

    const themePrompt = generateTypingPrompt('theme', {}, {}, '', { themeId: 'cybersecurity' });
    expect(themePrompt.split(' ')).toHaveLength(50);

    const bookPrompt = generateTypingPrompt('book', {}, {}, '', {
      bookId: 'alice',
      bookChapterIndex: 0,
    });
    expect(bookPrompt).toContain('Alice was beginning');
  });
});
