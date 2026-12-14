import type { FingerId } from '../types';

export const MEDIAPIPE_WASM_VERSION = '1.2.3';

export const FINGER_TO_LANDMARK: Record<FingerId, { side: 'left' | 'right'; index: number }> = {
  'L-Thumb': { side: 'left', index: 4 },
  'L-Index': { side: 'left', index: 8 },
  'L-Middle': { side: 'left', index: 12 },
  'L-Ring': { side: 'left', index: 16 },
  'L-Pinky': { side: 'left', index: 20 },
  'R-Thumb': { side: 'right', index: 4 },
  'R-Index': { side: 'right', index: 8 },
  'R-Middle': { side: 'right', index: 12 },
  'R-Ring': { side: 'right', index: 16 },
  'R-Pinky': { side: 'right', index: 20 },
};

export const HAND_CONNECTIONS: [number, number][] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [0, 17],
  [17, 18],
  [18, 19],
  [19, 20],
];

export const MAX_SESSIONS_PER_USER = 200;

export const MAX_IMPORT_FILE_BYTES = 2 * 1024 * 1024;

export const MAX_CUSTOM_SOUND_BYTES = 5 * 1024 * 1024;

export const CALIBRATION_GUIDED_KEYS = [
  'Digit1',
  'Equal',
  'KeyZ',
  'Slash',
  'KeyF',
  'KeyJ',
] as const;
