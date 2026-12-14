import type {
  ContestCadence,
  ContestDescriptor,
  ContestDivision,
  LanguageCode,
  RatingTier,
} from '../types/index.ts';

interface CadenceProfile {
  division: ContestDivision;
  title: string;
  wordCount: number;
  punctuationRate: number;
  numberRate: number;
  rarityBias: number; // >= 1 selects longer / harder words more often
  difficultySummary: string;
}

const CADENCE_PROFILES: Record<ContestCadence, CadenceProfile> = {
  daily: {
    division: 'Div. 3',
    title: 'Daily Sprint',
    wordCount: 45,
    punctuationRate: 0.18,
    numberRate: 0.06,
    rarityBias: 1.4,
    difficultySummary: 'Balanced vocabulary · light punctuation & numbers',
  },
  weekly: {
    division: 'Div. 2',
    title: 'Weekly Round',
    wordCount: 65,
    punctuationRate: 0.32,
    numberRate: 0.12,
    rarityBias: 2.2,
    difficultySummary: 'Longer words · quotes, mixed case & symbols',
  },
  monthly: {
    division: 'Div. 1',
    title: 'Monthly Championship',
    wordCount: 90,
    punctuationRate: 0.45,
    numberRate: 0.2,
    rarityBias: 3.1,
    difficultySummary: 'Hardest vocabulary · dense punctuation, brackets & digits',
  },
};

const LIGHT_PUNCTUATION = [',', '.', ';', ':', '!', '?'];
const HEAVY_PUNCTUATION = [',', '.', ';', ':', '!', '?', '—', '...'];

export function hashString32(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getIsoWeekKey(date: Date): { key: string; start: Date; end: Date } {
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  const monday = new Date(utc);
  monday.setUTCDate(utc.getUTCDate() - (dayNum - 1));
  const thursday = new Date(monday);
  thursday.setUTCDate(monday.getUTCDate() + 3);
  const weekYear = thursday.getUTCFullYear();
  const yearStart = new Date(Date.UTC(weekYear, 0, 1));
  const weekNo = Math.ceil(((thursday.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  const nextMonday = new Date(monday);
  nextMonday.setUTCDate(monday.getUTCDate() + 7);
  return {
    key: `${weekYear}-W${String(weekNo).padStart(2, '0')}`,
    start: monday,
    end: nextMonday,
  };
}

function getContestWindow(
  cadence: ContestCadence,
  now: Date
): { periodKey: string; startsAt: string; endsAt: string } {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate();

  if (cadence === 'daily') {
    const start = new Date(Date.UTC(y, m, d));
    const end = new Date(Date.UTC(y, m, d + 1));
    const periodKey = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return { periodKey, startsAt: start.toISOString(), endsAt: end.toISOString() };
  }

  if (cadence === 'weekly') {
    const iso = getIsoWeekKey(now);
    return {
      periodKey: iso.key,
      startsAt: iso.start.toISOString(),
      endsAt: iso.end.toISOString(),
    };
  }

  const start = new Date(Date.UTC(y, m, 1));
  const end = new Date(Date.UTC(y, m + 1, 1));
  const periodKey = `${y}-${String(m + 1).padStart(2, '0')}`;
  return { periodKey, startsAt: start.toISOString(), endsAt: end.toISOString() };
}

export function getActiveContestDescriptor(
  cadence: ContestCadence,
  language: LanguageCode,
  now = new Date()
): ContestDescriptor {
  const profile = CADENCE_PROFILES[cadence];
  const window = getContestWindow(cadence, now);
  const id = `${cadence}:${window.periodKey}:${language}`;
  return {
    id,
    cadence,
    division: profile.division,
    title: profile.title,
    language,
    periodKey: window.periodKey,
    startsAt: window.startsAt,
    endsAt: window.endsAt,
    difficultySummary: profile.difficultySummary,
    wordCount: profile.wordCount,
    punctuationRate: profile.punctuationRate,
    numberRate: profile.numberRate,
    seed: hashString32(id),
  };
}

export function getAllActiveContests(
  language: LanguageCode,
  now = new Date()
): ContestDescriptor[] {
  return (['daily', 'weekly', 'monthly'] as const).map((cadence) =>
    getActiveContestDescriptor(cadence, language, now)
  );
}

export function generateDeterministicContestPrompt(
  cadence: ContestCadence,
  language: LanguageCode,
  words: readonly string[],
  now = new Date()
): { descriptor: ContestDescriptor; prompt: string } {
  const descriptor = getActiveContestDescriptor(cadence, language, now);
  const profile = CADENCE_PROFILES[cadence];
  const rng = mulberry32(descriptor.seed);

  const safeWords = words.length > 0 ? words : ['kinetic', 'typing', 'vision', 'accuracy'];
  const weighted = safeWords.map((word) => ({
    word,
    weight: Math.pow(Math.max(1, word.length), profile.rarityBias),
  }));
  const totalWeight = weighted.reduce((acc, item) => acc + item.weight, 0);

  const output: string[] = [];
  let prevRaw = '';
  for (let i = 0; i < descriptor.wordCount; i++) {
    let picked = weighted[0].word;
    for (let attempt = 0; attempt < 4; attempt++) {
      let r = rng() * totalWeight;
      for (const item of weighted) {
        r -= item.weight;
        if (r <= 0) {
          picked = item.word;
          break;
        }
      }
      if (picked !== prevRaw) break;
    }
    prevRaw = picked;

    let token = picked;
    const roll = rng();

    if (roll < descriptor.numberRate && i > 0) {
      const num = Math.floor(rng() * (cadence === 'monthly' ? 9800 : 890) + 10);
      token = rng() < 0.45 ? String(num) : `${token}-${num}`;
    } else if (token.length > 0) {
      if (rng() < descriptor.punctuationRate * 0.65) {
        const upper = token[0].toUpperCase();
        if (upper !== token[0]) {
          token = upper + token.slice(1);
        }
      }
      const puncRoll = rng();
      if (puncRoll < descriptor.punctuationRate) {
        if (cadence === 'monthly' && puncRoll < descriptor.punctuationRate * 0.28) {
          token = rng() < 0.5 ? `"${token}"` : `(${token})`;
        } else {
          const table = cadence === 'daily' ? LIGHT_PUNCTUATION : HEAVY_PUNCTUATION;
          const p = table[Math.floor(rng() * table.length)];
          token = `${token}${p === '—' ? ',' : p === '...' ? '...' : p}`;
        }
      }
    }
    output.push(token);
  }

  return {
    descriptor,
    prompt: output.join(' '),
  };
}

export function getRatingTier(rating: number): RatingTier {
  if (rating >= 2400) return 'Grandmaster';
  if (rating >= 2100) return 'Master';
  if (rating >= 1900) return 'Candidate Master';
  if (rating >= 1600) return 'Expert';
  if (rating >= 1400) return 'Specialist';
  if (rating >= 1200) return 'Pupil';
  return 'Newbie';
}

export function computeContestScore(
  netWpm: number,
  accuracyPct: number,
  formCompliancePct: number | null
): number {
  const safeWpm = Math.max(0, netWpm);
  const accFactor = Math.pow(Math.max(0, Math.min(100, accuracyPct)) / 100, 1.35);
  const formBonus =
    formCompliancePct !== null ? 1 + Math.max(0, Math.min(100, formCompliancePct)) * 0.0015 : 1;
  return Math.round(safeWpm * accFactor * formBonus * 100) / 100;
}

export function computeContestRatingDelta(
  currentRating: number,
  score: number,
  fieldAvgScore: number
): number {
  const baseline = Math.max(20, fieldAvgScore);
  const perfRatio = (score - baseline) / baseline;
  const expectedOffset = (currentRating - 1200) / 1200;
  const rawDelta = Math.round((perfRatio - expectedOffset * 0.35) * 48 + 6);
  return Math.max(-60, Math.min(120, rawDelta));
}
