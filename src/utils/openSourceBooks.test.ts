import { describe, expect, it } from 'vitest';
import {
  OPEN_SOURCE_BOOKS,
  getBookById,
  getBookChapter,
  normalizeBookText,
} from './openSourceBooks';

describe('openSourceBooks', () => {
  it('normalizes curly quotes, em dashes, ellipses, and line breaks', () => {
    const raw = '“Hello,”\nsaid\u2014the\u2013cat\u2026\n\n‘yes’';
    expect(normalizeBookText(raw)).toBe(`"Hello," said-the-cat... 'yes'`);
  });

  it('provides public-domain books with valid non-empty chapters across languages', () => {
    expect(OPEN_SOURCE_BOOKS.length).toBeGreaterThanOrEqual(7);
    for (const book of OPEN_SOURCE_BOOKS) {
      expect(book.chapters.length).toBeGreaterThanOrEqual(2);
      for (const ch of book.chapters) {
        expect(ch.title.length).toBeGreaterThan(3);
        expect(ch.text.length).toBeGreaterThan(150);
      }
    }
  });

  it('clamps chapter indices and falls back cleanly on unknown book ids', () => {
    const unknown = getBookById('does-not-exist');
    expect(unknown.id).toBe(OPEN_SOURCE_BOOKS[0].id);

    const clampedHigh = getBookChapter('alice', 999);
    expect(clampedHigh.chapterIndex).toBe(clampedHigh.book.chapters.length - 1);

    const clampedNeg = getBookChapter('pride', -5);
    expect(clampedNeg.chapterIndex).toBe(0);
    expect(clampedNeg.book.id).toBe('pride');
  });
});
