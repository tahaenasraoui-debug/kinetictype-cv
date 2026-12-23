export type FingerId =
  | 'L-Pinky'
  | 'L-Ring'
  | 'L-Middle'
  | 'L-Index'
  | 'L-Thumb'
  | 'R-Thumb'
  | 'R-Index'
  | 'R-Middle'
  | 'R-Ring'
  | 'R-Pinky';

export type BuiltInKeyboardLayoutId =
  | 'QWERTY_ANSI'
  | 'QWERTY_ISO'
  | 'QWERTY_INTL'
  | 'AZERTY_FR'
  | 'QWERTZ_DE'
  | 'COLEMAK'
  | 'DVORAK'
  | 'ALBANIAN_SQ'
  | 'AZERBAIJANI_AZ'
  | 'BALKAN_QWERTZ'
  | 'CZECH_CS'
  | 'NORDIC_DA_NO'
  | 'ESTONIAN_ET'
  | 'HUNGARIAN_HU'
  | 'ICELANDIC_IS'
  | 'ITALIAN_IT'
  | 'LATVIAN_LV'
  | 'LITHUANIAN_LT'
  | 'MALTESE_MT'
  | 'POLISH_PL'
  | 'PORTUGUESE_PT'
  | 'ROMANIAN_RO'
  | 'SLOVAK_SK'
  | 'SPANISH_ES'
  | 'NORDIC_SV_FI'
  | 'TURKISH_Q'
  | 'VIETNAMESE_VI'
  | 'ARABIC_101'
  | 'HEBREW_HE'
  | 'PERSIAN_FA'
  | 'URDU_UR'
  | 'YIDDISH_YI'
  | 'ARMENIAN_HY'
  | 'BELARUSIAN_BY'
  | 'BULGARIAN_BG'
  | 'GEORGIAN_KA'
  | 'GREEK_EL'
  | 'MACEDONIAN_MK'
  | 'SERBIAN_SR'
  | 'BENGALI_INSCRIPT'
  | 'CHINESE_BOPOMOFO'
  | 'GUJARATI_INSCRIPT'
  | 'HINDI_INSCRIPT'
  | 'JAPANESE_JIS'
  | 'KANNADA_INSCRIPT'
  | 'KOREAN_2SET'
  | 'TAMIL_INSCRIPT'
  | 'TELUGU_INSCRIPT'
  | 'THAI_KEDMANEE'
  | 'SPLIT_CORNE_42'
  | 'SPLIT_SOFLE_58'
  | 'SPLIT_ERGODOX_76'
  | 'ORTHO_PLANCK_48';

export type KeyboardLayoutId = BuiltInKeyboardLayoutId | (string & {});

export type KeyboardGeometryPreset = 'STANDARD_ANSI' | 'COMPACT_65' | 'MAC_LAPTOP';

export type LanguageCode =
  | 'af'
  | 'sq'
  | 'ar'
  | 'hy'
  | 'az'
  | 'eu'
  | 'by'
  | 'bn'
  | 'bs'
  | 'bg'
  | 'ca'
  | 'zh'
  | 'hr'
  | 'cs'
  | 'da'
  | 'nl'
  | 'en'
  | 'et'
  | 'fi'
  | 'fr'
  | 'ka'
  | 'de'
  | 'el'
  | 'gu'
  | 'he'
  | 'hi'
  | 'hu'
  | 'is'
  | 'id'
  | 'ga'
  | 'it'
  | 'ja'
  | 'kn'
  | 'ko'
  | 'la'
  | 'lv'
  | 'lt'
  | 'mk'
  | 'ms'
  | 'mt'
  | 'no'
  | 'fa'
  | 'pl'
  | 'pt'
  | 'ro'
  | 'sr'
  | 'sk'
  | 'sl'
  | 'es'
  | 'sw'
  | 'sv'
  | 'ta'
  | 'te'
  | 'th'
  | 'tr'
  | 'un'
  | 'ur'
  | 'vi'
  | 'cy'
  | 'yi';

export type DrillMode =
  | '15s'
  | '30s'
  | '60s'
  | '50w'
  | 'weakness'
  | 'theme'
  | 'code_ts'
  | 'code_py'
  | 'code_rust'
  | 'code_js'
  | 'code_go'
  | 'code_cpp'
  | 'code_sql'
  | 'code_bash'
  | 'book'
  | 'contest'
  | 'custom';

export type PracticeCategory = 'words' | 'themes' | 'code' | 'books' | 'contest' | 'custom';

export type ContestCadence = 'daily' | 'weekly' | 'monthly';

export type ContestDivision = 'Div. 3' | 'Div. 2' | 'Div. 1';

export type RatingTier =
  'Newbie' | 'Pupil' | 'Specialist' | 'Expert' | 'Candidate Master' | 'Master' | 'Grandmaster';

export interface ContestDescriptor {
  id: string;
  cadence: ContestCadence;
  division: ContestDivision;
  title: string;
  language: LanguageCode;
  periodKey: string;
  startsAt: string;
  endsAt: string;
  difficultySummary: string;
  wordCount: number;
  punctuationRate: number;
  numberRate: number;
  seed: number;
}

export type ThemePackId =
  'systems' | 'cybersecurity' | 'philosophy' | 'science' | 'literature' | 'daily';

export type AudioMode = 'all' | 'alerts' | 'muted';

export type SoundPresetId =
  | 'coach'
  | 'mx_blue'
  | 'mx_brown'
  | 'gateron_black'
  | 'holy_panda'
  | 'topre'
  | 'typewriter'
  | 'custom';

export interface SoundSettings {
  mode: AudioMode;
  preset: SoundPresetId;
  volume: number;
  pitchJitter: number;
  customSoundId: string | null;
  customSoundName: string | null;
}

export interface BookProgressEntry {
  chapterIndex: number;
  completedChapters: number[];
  lastTypedChars: number;
  updatedAt: number;
}

export type AntiCheatFlag =
  | 'no_camera'
  | 'demo_mode'
  | 'low_cv_coverage'
  | 'untrusted_events'
  | 'superhuman_wpm'
  | 'robotic_cadence'
  | 'burst_anomaly'
  | 'static_hands';

export interface AntiCheatVerdict {
  eligibleForGlobalLeaderboard: boolean;
  verifiedKeystrokes: number;
  flags: AntiCheatFlag[];
  confidenceScore: number;
  ikiStdDevMs: number | null;
  visionCoveragePct: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface Point3D extends Point2D {
  z: number;
}

export interface CalibrationQuad {
  topLeft: Point2D; // Outer top-left corner of keyboard grid
  topRight: Point2D; // Outer top-right corner of keyboard grid
  bottomLeft: Point2D; // Outer bottom-left corner of keyboard grid
  bottomRight: Point2D; // Outer bottom-right corner of keyboard grid
}

export interface CalibrationFineTune {
  offsetX: number; // normalized nudge [-0.05, 0.05]
  offsetY: number; // normalized nudge [-0.05, 0.05]
  parallaxFactor: number; // [-0.15, 0.15] signed hover parallax compensation
}

export interface CameraOrientation {
  mirrorX: boolean;
  flip180: boolean;
  swapHands: boolean;
  latencyOffsetMs: number;
  deviceId: string | null;
}

export interface DrillOptions {
  includePunctuation: boolean;
  includeNumbers: boolean;
  autoIndentCode: boolean;
  language?: LanguageCode;
  themeId?: ThemePackId;
  bookId?: string;
  bookChapterIndex?: number;
  contestCadence?: ContestCadence;
  /** Letter the weakness drill concentrates on, when the typist picked one. */
  focusKey?: string | null;
}

export interface KeyDef {
  id?: string;
  code: string;
  label: string;
  shiftLabel?: string;
  chars: string[];
  x: number; // left edge in normalized [0, 1]
  y: number; // top edge in normalized [0, 1]
  w: number; // width in normalized [0, 1]
  h: number; // height in normalized [0, 1]
  rotation?: number; // degrees clockwise around key center
  finger: FingerId;
  row: number;
  isHoming?: boolean;
  isIsoEnter?: boolean;
  isoLowerX?: number;
  isoLowerW?: number;
}

export interface HandLandmarkFrame {
  timestamp: number;
  leftLandmarks: Point3D[] | null;
  rightLandmarks: Point3D[] | null;
}

export interface FingertipProjection {
  finger: FingerId;
  hand: 'Left' | 'Right';
  normX: number;
  normY: number;
  z: number;
  zVelocity: number;
}

export interface KeystrokeEventRecord {
  timestamp: number;
  expectedChar: string;
  typedChar: string;
  isCharCorrect: boolean;
  keyDef: KeyDef;
  actualKeyDef?: KeyDef;
  expectedFinger: FingerId;
  detectedFinger: FingerId;
  isFingerCorrect: boolean;
  hasVision: boolean;
  travelDistanceKeys: number;
  optimalDistanceKeys: number;
  interKeyMs: number;
  isSameFingerBigram: boolean;
  shiftExpected?: 'ShiftLeft' | 'ShiftRight' | null;
  shiftUsed?: 'ShiftLeft' | 'ShiftRight' | null;
  isShiftHandCorrect?: boolean;
  wasBackspaced?: boolean;
  isTrusted?: boolean;
  /** Inserted by auto-indent, so it must not count toward typing speed. */
  isAutoInserted?: boolean;
  ulnarAngleDeg?: number;
  replayFrames?: HandLandmarkFrame[];
}

export interface FingerStat {
  finger: FingerId;
  strikes: number;
  correctStrikes: number;
  totalLatencyMs: number;
  totalTravelKeys: number;
  sfbCount: number;
}

export interface BadHabitItem {
  keyLabel: string;
  char: string;
  expectedFinger: FingerId;
  commonWrongFinger: FingerId | null;
  wrongFingerCount: number;
  avgLatencyMs: number;
  avgTravelKeys: number;
  score: number;
}

export interface SessionSummary {
  id: string;
  timestamp: number;
  mode: DrillMode;
  layout: KeyboardLayoutId;
  durationSec: number;
  hasVision: boolean;
  isDemoVision?: boolean;
  totalKeystrokes: number;
  errorKeystrokes: number;
  netWpm: number;
  rawWpm: number;
  accuracyPct: number;
  formCompliancePct: number | null;
  shiftCompliancePct: number | null;
  rhythmConsistencyPct: number;
  totalTravelKeys: number;
  optimalTravelKeys: number;
  efficiencyRatio: number | null;
  avgHomeRowDriftKeys: number | null;
  leftHandStrikes: number;
  rightHandStrikes: number;
  leftAvgLatencyMs: number;
  rightAvgLatencyMs: number;
  ergonomicScorePct: number | null;
  fatigueSpikeDetected: boolean;
  fingerBreakdown: Record<FingerId, FingerStat>;
  badHabits: BadHabitItem[];
  weakChars: string[];
  weakBigrams: string[];
  antiCheat?: AntiCheatVerdict;
  verifiedKeystrokesDelta?: number;
  bookId?: string;
  bookChapterIndex?: number;
  contestId?: string;
  contestCadence?: ContestCadence;
  language?: LanguageCode;
}

/** Rolling per-letter totals; may be fractional because old samples are halved. */
export interface KeyStat {
  hits: number;
  misses: number;
  totalMs: number;
}

export interface UserProfile {
  id: string;
  name: string;
  createdAt: number;
  cumulativeSeconds: number;
  verifiedKeystrokes?: number;
  bestWpm: number;
  layout: KeyboardLayoutId;
  geometryPreset: KeyboardGeometryPreset;
  calibration: CalibrationQuad;
  fineTune: CalibrationFineTune;
  cameraOrientation: CameraOrientation;
  sessions: SessionSummary[];
  weakChars: Record<string, number>;
  weakBigrams: Record<string, number>;
  keyStats?: Record<string, KeyStat>;
  bookProgress?: Record<string, BookProgressEntry>;
}

export type CustomLayoutSource = 'preset' | 'editor' | 'via' | 'vial' | 'zmk' | 'kle' | 'scan';

export type LayoutEditorTab = 'visual' | 'import' | 'scan';

export interface CustomKeyDef {
  id: string;
  code: string;
  label: string;
  shiftLabel?: string;
  chars: string[];
  x: number; // key-unit coordinates (U)
  y: number;
  w: number;
  h: number;
  rotation?: number; // degrees clockwise around key center
  finger: FingerId;
  row: number;
  isHoming?: boolean;
}

export interface CustomKeyboardLayout {
  id: string;
  name: string;
  source: CustomLayoutSource;
  isSplit: boolean;
  keys: CustomKeyDef[];
  createdAt: number;
  updatedAt: number;
}

export interface LayoutScale {
  cols: number;
  rows: number;
}
