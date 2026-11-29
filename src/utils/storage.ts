import type {
  BuiltInKeyboardLayoutId,
  CalibrationFineTune,
  CalibrationQuad,
  CameraOrientation,
  CustomKeyboardLayout,
  DrillOptions,
  KeyboardGeometryPreset,
  KeyboardLayoutId,
  SessionSummary,
  UserProfile,
} from '../types';
import { MAX_SESSIONS_PER_USER } from './constants';
import { validateCustomLayout } from './customLayouts';
import { isValidLanguageCode } from './languageWords';

const STORAGE_KEY = 'kinetictype_cv_state_v2';

export interface PersistedAppState {
  activeUserId: string;
  users: UserProfile[];
  customText: string;
  drillOptions: DrillOptions;
  customLayouts?: CustomKeyboardLayout[];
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
};

const VALID_LAYOUTS = new Set<string>([
  'QWERTY_ANSI',
  'QWERTY_ISO',
  'AZERTY_FR',
  'QWERTZ_DE',
  'COLEMAK',
  'DVORAK',
  'SPLIT_CORNE_42',
  'SPLIT_SOFLE_58',
  'SPLIT_ERGODOX_76',
  'ORTHO_PLANCK_48',
] satisfies BuiltInKeyboardLayoutId[]);

const VALID_GEOMETRIES = new Set<KeyboardGeometryPreset>([
  'STANDARD_ANSI',
  'COMPACT_65',
  'MAC_LAPTOP',
]);

function cloneQuad(quad: CalibrationQuad): CalibrationQuad {
  return {
    topLeft: { ...quad.topLeft },
    topRight: { ...quad.topRight },
    bottomLeft: { ...quad.bottomLeft },
    bottomRight: { ...quad.bottomRight },
  };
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
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<SessionSummary>;
  if (typeof s.id !== 'string' || typeof s.timestamp !== 'number') return null;
  return {
    ...(s as SessionSummary),
    hasVision: typeof s.hasVision === 'boolean' ? s.hasVision : true,
    totalKeystrokes: typeof s.totalKeystrokes === 'number' ? s.totalKeystrokes : 0,
    errorKeystrokes: typeof s.errorKeystrokes === 'number' ? s.errorKeystrokes : 0,
    shiftCompliancePct:
      typeof s.shiftCompliancePct === 'number' || s.shiftCompliancePct === null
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
    offsetX:
      typeof u.fineTune?.offsetX === 'number' && Number.isFinite(u.fineTune.offsetX)
        ? u.fineTune.offsetX
        : fallbackFineTune.offsetX,
    offsetY:
      typeof u.fineTune?.offsetY === 'number' && Number.isFinite(u.fineTune.offsetY)
        ? u.fineTune.offsetY
        : fallbackFineTune.offsetY,
    parallaxFactor:
      typeof u.fineTune?.parallaxFactor === 'number' && Number.isFinite(u.fineTune.parallaxFactor)
        ? u.fineTune.parallaxFactor
        : fallbackFineTune.parallaxFactor,
  };
  const cameraOrientation: CameraOrientation = {
    mirrorX: Boolean(u.cameraOrientation?.mirrorX),
    flip180: Boolean(u.cameraOrientation?.flip180),
    swapHands: Boolean(u.cameraOrientation?.swapHands),
    latencyOffsetMs:
      typeof u.cameraOrientation?.latencyOffsetMs === 'number' &&
      Number.isFinite(u.cameraOrientation.latencyOffsetMs)
        ? u.cameraOrientation.latencyOffsetMs
        : DEFAULT_CAMERA_ORIENTATION.latencyOffsetMs,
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
    cumulativeSeconds:
      typeof u.cumulativeSeconds === 'number' && Number.isFinite(u.cumulativeSeconds)
        ? u.cumulativeSeconds
        : 0,
    bestWpm: typeof u.bestWpm === 'number' && Number.isFinite(u.bestWpm) ? u.bestWpm : 0,
    layout,
    geometryPreset,
    calibration,
    fineTune,
    cameraOrientation,
    sessions,
    weakChars: u.weakChars && typeof u.weakChars === 'object' ? { ...u.weakChars } : {},
    weakBigrams: u.weakBigrams && typeof u.weakBigrams === 'object' ? { ...u.weakBigrams } : {},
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
      },
      customLayouts,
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
    users: state.users.map((u) => (u.id === userId ? { ...u, weakChars: {}, weakBigrams: {} } : u)),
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
