import { describe, expect, it } from 'vitest';
import {
  computeContestRatingDelta,
  computeContestScore,
  generateContestPrompt,
  getAllActiveContests,
  getRatingTier,
} from './contestEngine';

describe('contestEngine', () => {
  it('generates identical deterministic contest prompts for the same UTC day/week/month and language', () => {
    const fixedDate = new Date('2026-12-14T12:00:00Z');
    const a = generateContestPrompt('daily', 'en', fixedDate);
    const b = generateContestPrompt('daily', 'en', new Date('2026-12-14T23:45:00Z'));

    expect(a.descriptor.id).toBe('daily:2026-12-14:en');
    expect(a.descriptor.id).toBe(b.descriptor.id);
    expect(a.prompt).toBe(b.prompt);

    const fr = generateContestPrompt('weekly', 'fr', fixedDate);
    expect(fr.descriptor.division).toBe('Div. 2');
    expect(fr.prompt.split(' ')).toHaveLength(65);
  });

  it('escalates word count and punctuation density from Daily (Div. 3) to Monthly (Div. 1)', () => {
    const fixedDate = new Date('2026-12-14T12:00:00Z');
    const contests = getAllActiveContests('en', fixedDate);
    expect(contests.map((c) => c.division)).toEqual(['Div. 3', 'Div. 2', 'Div. 1']);
    expect(contests[0].wordCount).toBeLessThan(contests[1].wordCount);
    expect(contests[1].wordCount).toBeLessThan(contests[2].wordCount);
    expect(contests[0].punctuationRate).toBeLessThan(contests[2].punctuationRate);
  });

  it('computes Codeforces rating tiers, contest scores, and bounded Elo deltas', () => {
    expect(getRatingTier(1150)).toBe('Newbie');
    expect(getRatingTier(1450)).toBe('Specialist');
    expect(getRatingTier(2450)).toBe('Grandmaster');

    const strong = computeContestScore(100, 99, 98);
    const sloppy = computeContestScore(100, 75, 50);
    expect(strong).toBeGreaterThan(sloppy);

    const deltaUp = computeContestRatingDelta(1200, strong, 70);
    const deltaDown = computeContestRatingDelta(2000, 20, 80);
    expect(deltaUp).toBeGreaterThan(0);
    expect(deltaDown).toBeLessThan(0);
    expect(deltaUp).toBeLessThanOrEqual(120);
    expect(deltaDown).toBeGreaterThanOrEqual(-60);
  });
});
