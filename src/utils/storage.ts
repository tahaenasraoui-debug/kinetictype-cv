import type {
  AudioMode,
  BookProgressEntry,
  CalibrationFineTune,
  CalibrationQuad,
  CameraOrientation,
  ContestCadence,
  CustomKeyboardLayout,
  DrillOptions,
  KeyboardGeometryPreset,
  KeyboardLayoutId,
  KeyStat,
  SessionSummary,
  SoundPresetId,
  SoundSettings,
  ThemePackId,
  UserProfile,
} from '../types';
import { MAX_SESSIONS_PER_USER } from './constants';
import { validateCustomLayout } from './customLayouts';
import { isValidLanguageCode } from './languageWords';
import { ALL_BUILT_IN_LAYOUT_IDS } from './qwertyLayout';

const STORAGE_KEY = 'kinetictype_cv_state_v2';

export interface PersistedAppState {
  activeUserId: string;
  users: UserProfile[];
  customText: string;
  drillOptions: DrillOptions;
  customLayouts?: CustomKeyboardLayout[];
  soundSettings?: SoundSettings;
}

export const DEFAULT_QUAD: CalibrationQuad = {
  topLeft: { x: 0.14, y: 0.28 },
  topRight: { x: 0.86, y: 0.28 },
  bottomLeft: { x: 0.1, y: 0.78 },
  bottomRight: { x: 0.9, y: 0.78 },
};

export const DEFAULT_FINE_TUNE: CalibrationFineTune = {
  offsetX: 0,
  offsetY: 0,
  parallaxFactor: 0.04,
};

export const DEFAULT_CAMERA_ORIENTATION: CameraOrientation = {
  mirrorX: false,
  flip180: false,
  swapHands: false,
  latencyOffsetMs: 55,
  deviceId: null,
};

export const DEFAULT_DRILL_OPTIONS: DrillOptions = {
  includePunctuation: false,
  includeNumbers: false,
  autoIndentCode: true,
  language: 'en',
  themeId: 'systems',
  bookId: 'alice',
  bookChapterIndex: 0,
  contestCadence: 'daily',
};

const VALID_CONTEST_CADENCES = new Set<ContestCadence>(['daily', 'weekly', 'monthly']);

export const DEFAULT_SOUND_SETTINGS: SoundSettings = {
  mode: 'alerts',
  preset: 'coach',
  volume: 0.7,
  pitchJitter: 0.04,
  customSoundId: null,
  customSoundName: null,
};

const VALID_THEME_IDS = new Set<ThemePackId>([
  'systems',
  'cybersecurity',
  'philosophy',
  'science',
  'literature',
  'daily',
]);

const VALID_AUDIO_MODES = new Set<AudioMode>(['all', 'alerts', 'muted']);

const VALID_SOUND_PRESETS = new Set<SoundPresetId>([
  'coach',
  'mx_blue',
  'mx_brown',
  'gateron_black',
  'holy_panda',
  'topre',
  'typewriter',
  'custom',
]);

const VALID_LAYOUTS = new Set<string>(ALL_BUILT_IN_LAYOUT_IDS);

const VALID_GEOMETRIES = new Set<KeyboardGeometryPreset>([
  'STANDARD_ANSI',
  'COMPACT_65',
  'MAC_LAPTOP',
]);

export function cloneQuad(quad: CalibrationQuad): CalibrationQuad {
  return {
    topLeft: { ...quad.topLeft },
    topRight: { ...quad.topRight },
    bottomLeft: { ...quad.bottomLeft },
    bottomRight: { ...quad.bottomRight },
  };
}

const finiteNum = (val: unknown, fallback: number): number =>
  typeof val === 'number' && Number.isFinite(val) ? val : fallback;

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_WEAKNESS_MAP_ENTRIES = 500;
const SINGLE_LETTER = /^\p{L}$/u;

function stripForbiddenKeys<T extends Record<string, unknown>>(obj: T): T {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (!FORBIDDEN_KEYS.has(k)) {
      clean[k] = v;
    }
  }
  return clean as T;
}

function sanitizeNumericMap(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  let count = 0;
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(key) || key.length === 0 || key.length > 16) continue;
    if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) continue;
    out[key] = val;
    count += 1;
    if (count >= MAX_WEAKNESS_MAP_ENTRIES) break;
  }
  return out;
}

function sanitizeKeyStats(raw: unknown): Record<string, KeyStat> {
  const out: Record<string, KeyStat> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, val] of Object.entries(raw).slice(0, MAX_WEAKNESS_MAP_ENTRIES)) {
    if (!SINGLE_LETTER.test(key) || !val || typeof val !== 'object') continue;
    const stat = val as Partial<KeyStat>;
    out[key] = {
      hits: Math.max(0, finiteNum(stat.hits, 0)),
      misses: Math.max(0, finiteNum(stat.misses, 0)),
      totalMs: Math.max(0, finiteNum(stat.totalMs, 0)),
    };
  }
  return out;
}

function sanitizeBookProgress(raw: unknown): Record<string, BookProgressEntry> {
  const out: Record<string, BookProgressEntry> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  let count = 0;
  for (const [bookId, val] of Object.entries(raw as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(bookId) || bookId.length === 0 || bookId.length > 64) continue;
    if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
    const entry = val as Partial<BookProgressEntry>;
    const completedChapters = Array.isArray(entry.completedChapters)
      ? entry.completedChapters
          .filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0)
          .slice(0, 200)
      : [];
    out[bookId] = {
      chapterIndex: Math.max(0, Math.floor(finiteNum(entry.chapterIndex, 0))),
      completedChapters,
      lastTypedChars: Math.max(0, Math.floor(finiteNum(entry.lastTypedChars, 0))),
      updatedAt: Math.max(0, finiteNum(entry.updatedAt, Date.now())),
    };
    count += 1;
    if (count >= 100) break;
  }
  return out;
}

function normalizeSoundSettings(raw: unknown): SoundSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_SOUND_SETTINGS };
  }
  const s = raw as Partial<SoundSettings>;
  const mode = s.mode && VALID_AUDIO_MODES.has(s.mode) ? s.mode : DEFAULT_SOUND_SETTINGS.mode;
  const preset =
    s.preset && VALID_SOUND_PRESETS.has(s.preset) ? s.preset : DEFAULT_SOUND_SETTINGS.preset;
  const volume = Math.min(1, Math.max(0, finiteNum(s.volume, DEFAULT_SOUND_SETTINGS.volume)));
  const pitchJitter = Math.min(
    0.2,
    Math.max(0, finiteNum(s.pitchJitter, DEFAULT_SOUND_SETTINGS.pitchJitter))
  );
  const customSoundId =
    typeof s.customSoundId === 'string' && s.customSoundId.trim() ? s.customSoundId : null;
  const customSoundName =
    typeof s.customSoundName === 'string' && s.customSoundName.trim()
      ? s.customSoundName.slice(0, 80)
      : null;
  return { mode, preset, volume, pitchJitter, customSoundId, customSoundName };
}

function isValidQuad(q: unknown): q is CalibrationQuad {
  if (!q || typeof q !== 'object') return false;
  const quad = q as Record<string, unknown>;
  return ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'].every((k) => {
    const pt = quad[k] as Record<string, unknown> | undefined;
    return (
      Boolean(pt) &&
      typeof pt === 'object' &&
      typeof pt!.x === 'number' &&
      Number.isFinite(pt!.x) &&
      typeof pt!.y === 'number' &&
      Number.isFinite(pt!.y)
    );
  });
}

function normalizeSession(raw: unknown): SessionSummary | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const s = stripForbiddenKeys(raw as Record<string, unknown>) as Partial<SessionSummary>;
  if (
    typeof s.id !== 'string' ||
    typeof s.timestamp !== 'number' ||
    !Number.isFinite(s.timestamp)
  ) {
    return null;
  }
  return {
    ...(s as SessionSummary),
    hasVision: typeof s.hasVision === 'boolean' ? s.hasVision : true,
    totalKeystrokes: finiteNum(s.totalKeystrokes, 0),
    errorKeystrokes: finiteNum(s.errorKeystrokes, 0),
    netWpm: finiteNum(s.netWpm, 0),
    rawWpm: finiteNum(s.rawWpm, 0),
    accuracyPct: finiteNum(s.accuracyPct, 0),
    durationSec: finiteNum(s.durationSec, 0),
    shiftCompliancePct:
      typeof s.shiftCompliancePct === 'number' && Number.isFinite(s.shiftCompliancePct)
        ? s.shiftCompliancePct
        : null,
  };
}

function isKnownLayout(layout: unknown, customLayoutIds: Set<string>): layout is KeyboardLayoutId {
  return typeof layout === 'string' && (VALID_LAYOUTS.has(layout) || customLayoutIds.has(layout));
}

function normalizeProfile(
  raw: unknown,
  fallbackLayout: KeyboardLayoutId,
  fallbackQuad: CalibrationQuad,
  fallbackFineTune: CalibrationFineTune,
  customLayoutIds: Set<string>
): UserProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const u = raw as Partial<UserProfile>;
  if (typeof u.id !== 'string' || !u.id.trim() || typeof u.name !== 'string' || !u.name.trim()) {
    return null;
  }
  const layout = isKnownLayout(u.layout, customLayoutIds) ? u.layout : fallbackLayout;
  const geometryPreset =
    u.geometryPreset && VALID_GEOMETRIES.has(u.geometryPreset) ? u.geometryPreset : 'STANDARD_ANSI';
  const calibration = isValidQuad(u.calibration)
    ? cloneQuad(u.calibration)
    : cloneQuad(fallbackQuad);
  const fineTune: CalibrationFineTune = {
    offsetX: finiteNum(u.fineTune?.offsetX, fallbackFineTune.offsetX),
    offsetY: finiteNum(u.fineTune?.offsetY, fallbackFineTune.offsetY),
    parallaxFactor: finiteNum(u.fineTune?.parallaxFactor, fallbackFineTune.parallaxFactor),
  };
  const cameraOrientation: CameraOrientation = {
    mirrorX: Boolean(u.cameraOrientation?.mirrorX),
    flip180: Boolean(u.cameraOrientation?.flip180),
    swapHands: Boolean(u.cameraOrientation?.swapHands),
    latencyOffsetMs: finiteNum(
      u.cameraOrientation?.latencyOffsetMs,
      DEFAULT_CAMERA_ORIENTATION.latencyOffsetMs
    ),
    deviceId:
      typeof u.cameraOrientation?.deviceId === 'string' ? u.cameraOrientation.deviceId : null,
  };
  const sessions = Array.isArray(u.sessions)
    ? u.sessions
        .map(normalizeSession)
        .filter((s): s is SessionSummary => s !== null)
        .slice(-MAX_SESSIONS_PER_USER)
    : [];

  return {
    id: u.id,
    name: u.name.trim(),
    createdAt: typeof u.createdAt === 'number' ? u.createdAt : Date.now(),
    cumulativeSeconds: finiteNum(u.cumulativeSeconds, 0),
    verifiedKeystrokes: Math.max(0, Math.floor(finiteNum(u.verifiedKeystrokes, 0))),
    bestWpm: finiteNum(u.bestWpm, 0),
    layout,
    geometryPreset,
    calibration,
    fineTune,
    cameraOrientation,
    sessions,
    weakChars: sanitizeNumericMap(u.weakChars),
    weakBigrams: sanitizeNumericMap(u.weakBigrams),
    keyStats: sanitizeKeyStats(u.keyStats),
    bookProgress: sanitizeBookProgress(u.bookProgress),
  };
}

export function createDefaultProfile(
  name: string,
  overrides?: Partial<
    Pick<
      UserProfile,
      'layout' | 'geometryPreset' | 'calibration' | 'fineTune' | 'cameraOrientation'
    >
  >
): UserProfile {
  return {
    id: `user_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim() || 'Typist',
    createdAt: Date.now(),
    cumulativeSeconds: 0,
    verifiedKeystrokes: 0,
    bestWpm: 0,
    layout: overrides?.layout ?? 'QWERTY_ANSI',
    geometryPreset: overrides?.geometryPreset ?? 'STANDARD_ANSI',
    calibration: overrides?.calibration
      ? cloneQuad(overrides.calibration)
      : cloneQuad(DEFAULT_QUAD),
    fineTune: overrides?.fineTune ? { ...overrides.fineTune } : { ...DEFAULT_FINE_TUNE },
    cameraOrientation: overrides?.cameraOrientation
      ? { ...overrides.cameraOrientation }
      : { ...DEFAULT_CAMERA_ORIENTATION },
    sessions: [],
    weakChars: {},
    weakBigrams: {},
    keyStats: {},
    bookProgress: {},
  };
}

export function validateImportedState(
  raw: unknown
): { ok: true; state: PersistedAppState } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Backup file must contain a JSON object.' };
  }

  const parsed = raw as Record<string, unknown>;
  if (!Array.isArray(parsed.users) || parsed.users.length === 0) {
    return { ok: false, error: 'Backup contains no valid typist profiles.' };
  }

  const customLayouts: CustomKeyboardLayout[] = Array.isArray(parsed.customLayouts)
    ? parsed.customLayouts
        .map(validateCustomLayout)
        .filter((l): l is CustomKeyboardLayout => l !== null)
    : [];
  const customLayoutIds = new Set(customLayouts.map((l) => l.id));

  const legacyLayout = isKnownLayout(parsed.layout, customLayoutIds)
    ? parsed.layout
    : 'QWERTY_ANSI';
  const legacyQuad = isValidQuad(parsed.calibration) ? parsed.calibration : DEFAULT_QUAD;
  const legacyFineTune =
    parsed.fineTune && typeof parsed.fineTune === 'object'
      ? { ...DEFAULT_FINE_TUNE, ...(parsed.fineTune as Partial<CalibrationFineTune>) }
      : DEFAULT_FINE_TUNE;

  const users = parsed.users
    .map((u) => normalizeProfile(u, legacyLayout, legacyQuad, legacyFineTune, customLayoutIds))
    .filter((u): u is UserProfile => u !== null);

  if (users.length === 0) {
    return { ok: false, error: 'Profiles in backup failed validation.' };
  }

  const requestedActive =
    typeof parsed.activeUserId === 'string' ? parsed.activeUserId : users[0].id;
  const activeUserId = users.some((u) => u.id === requestedActive) ? requestedActive : users[0].id;

  const rawOpts =
    parsed.drillOptions && typeof parsed.drillOptions === 'object'
      ? (parsed.drillOptions as Partial<DrillOptions>)
      : {};

  return {
    ok: true,
    state: {
      activeUserId,
      users,
      customText: typeof parsed.customText === 'string' ? parsed.customText : '',
      drillOptions: {
        includePunctuation: Boolean(rawOpts.includePunctuation),
        includeNumbers: Boolean(rawOpts.includeNumbers),
        autoIndentCode:
          rawOpts.autoIndentCode !== undefined
            ? Boolean(rawOpts.autoIndentCode)
            : DEFAULT_DRILL_OPTIONS.autoIndentCode,
        language: isValidLanguageCode(rawOpts.language)
          ? rawOpts.language
          : DEFAULT_DRILL_OPTIONS.language,
        themeId:
          rawOpts.themeId && VALID_THEME_IDS.has(rawOpts.themeId)
            ? rawOpts.themeId
            : DEFAULT_DRILL_OPTIONS.themeId,
        bookId:
          typeof rawOpts.bookId === 'string' && rawOpts.bookId.trim()
            ? rawOpts.bookId
            : DEFAULT_DRILL_OPTIONS.bookId,
        bookChapterIndex: Math.max(
          0,
          Math.floor(
            finiteNum(rawOpts.bookChapterIndex, DEFAULT_DRILL_OPTIONS.bookChapterIndex ?? 0)
          )
        ),
        contestCadence:
          rawOpts.contestCadence && VALID_CONTEST_CADENCES.has(rawOpts.contestCadence)
            ? rawOpts.contestCadence
            : DEFAULT_DRILL_OPTIONS.contestCadence,
        focusKey:
          typeof rawOpts.focusKey === 'string' && SINGLE_LETTER.test(rawOpts.focusKey)
            ? rawOpts.focusKey
            : null,
      },
      customLayouts,
      soundSettings: normalizeSoundSettings(parsed.soundSettings),
    },
  };
}

export function loadPersistedState(): PersistedAppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      const validated = validateImportedState(parsed);
      if (validated.ok) return validated.state;
    }
  } catch {
    // Fallback to clean default state
  }

  const starter = createDefaultProfile('Default Typist');
  return {
    activeUserId: starter.id,
    users: [starter],
    customText: '',
    drillOptions: { ...DEFAULT_DRILL_OPTIONS },
    customLayouts: [],
    soundSettings: { ...DEFAULT_SOUND_SETTINGS },
  };
}

export function savePersistedState(state: PersistedAppState): { ok: boolean; error?: string } {
  try {
    const bounded: PersistedAppState = {
      ...state,
      customLayouts: state.customLayouts ?? [],
      users: state.users.map((u) => ({
        ...u,
        sessions:
          u.sessions.length > MAX_SESSIONS_PER_USER
            ? u.sessions.slice(-MAX_SESSIONS_PER_USER)
            : u.sessions,
      })),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bounded));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to save to browser storage.',
    };
  }
}

export function renameProfile(
  state: PersistedAppState,
  userId: string,
  newName: string
): PersistedAppState {
  const trimmed = newName.trim();
  if (!trimmed) return state;
  return {
    ...state,
    users: state.users.map((u) => (u.id === userId ? { ...u, name: trimmed } : u)),
  };
}

export function deleteProfile(state: PersistedAppState, userId: string): PersistedAppState {
  if (state.users.length <= 1) return state;
  const remaining = state.users.filter((u) => u.id !== userId);
  if (remaining.length === state.users.length) return state;
  return {
    ...state,
    users: remaining,
    activeUserId: state.activeUserId === userId ? remaining[0].id : state.activeUserId,
  };
}

export function resetProfileWeaknesses(
  state: PersistedAppState,
  userId: string
): PersistedAppState {
  return {
    ...state,
    users: state.users.map((u) =>
      u.id === userId ? { ...u, weakChars: {}, weakBigrams: {}, keyStats: {} } : u
    ),
  };
}

export function deleteProfileSession(
  state: PersistedAppState,
  userId: string,
  sessionId: string
): PersistedAppState {
  return {
    ...state,
    users: state.users.map((u) => {
      if (u.id !== userId) return u;
      const sessions = u.sessions.filter((s) => s.id !== sessionId);
      const bestWpm = sessions.reduce((best, s) => Math.max(best, s.netWpm), 0);
      return { ...u, sessions, bestWpm };
    }),
  };
}

export function upsertCustomLayout(
  state: PersistedAppState,
  layout: CustomKeyboardLayout
): PersistedAppState {
  const current = state.customLayouts ?? [];
  const exists = current.some((l) => l.id === layout.id);
  const nextLayouts = exists
    ? current.map((l) => (l.id === layout.id ? layout : l))
    : [...current, layout];
  return {
    ...state,
    customLayouts: nextLayouts,
  };
}

export function deleteCustomLayout(state: PersistedAppState, layoutId: string): PersistedAppState {
  const nextLayouts = (state.customLayouts ?? []).filter((l) => l.id !== layoutId);
  return {
    ...state,
    customLayouts: nextLayouts,
    users: state.users.map((u) => (u.layout === layoutId ? { ...u, layout: 'QWERTY_ANSI' } : u)),
  };
}
