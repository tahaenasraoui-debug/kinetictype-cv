import type { ContestCadence, ContestDescriptor, LanguageCode } from '../types';
import {
  computeContestRatingDelta,
  computeContestScore,
  generateDeterministicContestPrompt,
  getActiveContestDescriptor,
  getAllActiveContests,
  getRatingTier,
} from './contestCore';
import { getWordsForLanguage } from './languageWords';

export {
  computeContestRatingDelta,
  computeContestScore,
  getActiveContestDescriptor,
  getAllActiveContests,
  getRatingTier,
};

export function generateContestPrompt(
  cadence: ContestCadence,
  language: LanguageCode,
  now = new Date()
): { descriptor: ContestDescriptor; prompt: string } {
  const words = getWordsForLanguage(language);
  return generateDeterministicContestPrompt(cadence, language, words, now);
}
