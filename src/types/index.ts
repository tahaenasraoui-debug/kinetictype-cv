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

export type KeyboardLayoutId =
  'QWERTY_ANSI' | 'QWERTY_ISO' | 'AZERTY_FR' | 'QWERTZ_DE' | 'COLEMAK' | 'DVORAK';

export type KeyboardGeometryPreset = 'STANDARD_ANSI' | 'COMPACT_65' | 'MAC_LAPTOP';

export type DrillMode =
  '15s' | '30s' | '60s' | '50w' | 'weakness' | 'code_ts' | 'code_py' | 'custom';

export type AudioMode = 'all' | 'alerts' | 'muted';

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
}

export interface KeyDef {
  code: string;
  label: string;
  shiftLabel?: string;
  chars: string[];
  x: number; // left edge in normalized [0, 1]
  y: number; // top edge in normalized [0, 1]
  w: number; // width in normalized [0, 1]
  h: number; // height in normalized [0, 1]
  finger: FingerId;
  row: number;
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
}

export interface UserProfile {
  id: string;
  name: string;
  createdAt: number;
  cumulativeSeconds: number;
  bestWpm: number;
  layout: KeyboardLayoutId;
  geometryPreset: KeyboardGeometryPreset;
  calibration: CalibrationQuad;
  fineTune: CalibrationFineTune;
  cameraOrientation: CameraOrientation;
  sessions: SessionSummary[];
  weakChars: Record<string, number>;
  weakBigrams: Record<string, number>;
}
