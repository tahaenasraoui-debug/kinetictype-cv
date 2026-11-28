export const MEDIAPIPE_WASM_VERSION = '1.2.3';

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

export const CALIBRATION_GUIDED_KEYS = [
  'Digit1',
  'Equal',
  'KeyZ',
  'Slash',
  'KeyF',
  'KeyJ',
] as const;
