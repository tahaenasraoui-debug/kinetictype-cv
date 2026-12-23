import type {
  BuiltInKeyboardLayoutId,
  CustomKeyboardLayout,
  FingerId,
  KeyDef,
  KeyboardGeometryPreset,
  KeyboardLayoutId,
  LayoutScale,
} from '../types';
import { SPLIT_PRESET_LAYOUTS, type SplitPresetId, normalizeCustomKeys } from './customLayouts';
import {
  ALL_REGIONAL_LAYOUT_IDS,
  buildRegionalKeyboardKeys,
  getRegionalLayoutLabel,
} from './regionalLayouts';

export interface LayoutMeta {
  id: KeyboardLayoutId;
  label: string;
}

export const BUILT_IN_STANDARD_LAYOUTS: readonly LayoutMeta[] = [
  { id: 'QWERTY_ANSI', label: 'QWERTY (ANSI)' },
  { id: 'QWERTY_ISO', label: 'QWERTY (ISO)' },
  { id: 'QWERTY_INTL', label: 'QWERTY (International)' },
  { id: 'AZERTY_FR', label: 'AZERTY (FR/MA)' },
  { id: 'QWERTZ_DE', label: 'QWERTZ (DE)' },
  { id: 'COLEMAK', label: 'Colemak' },
  { id: 'DVORAK', label: 'Dvorak' },
];

export const BUILT_IN_SPLIT_LAYOUTS: readonly LayoutMeta[] = [
  { id: 'SPLIT_CORNE_42', label: 'Corne 42 (split)' },
  { id: 'SPLIT_SOFLE_58', label: 'Sofle 58 (split)' },
  { id: 'SPLIT_ERGODOX_76', label: 'ErgoDox 76 (split)' },
  { id: 'ORTHO_PLANCK_48', label: 'Planck 48 (ortho)' },
];

export const ALL_BUILT_IN_LAYOUT_IDS: readonly BuiltInKeyboardLayoutId[] = Array.from(
  new Set<BuiltInKeyboardLayoutId>([
    'QWERTY_ANSI',
    'QWERTY_ISO',
    'QWERTY_INTL',
    'AZERTY_FR',
    'QWERTZ_DE',
    'COLEMAK',
    'DVORAK',
    ...ALL_REGIONAL_LAYOUT_IDS,
    'SPLIT_CORNE_42',
    'SPLIT_SOFLE_58',
    'SPLIT_ERGODOX_76',
    'ORTHO_PLANCK_48',
  ])
);

export const FINGER_COLORS: Record<FingerId, { hex: string }> = {
  'L-Pinky': { hex: '#d96b78' },
  'L-Ring': { hex: '#d49b4b' },
  'L-Middle': { hex: '#34b885' },
  'L-Index': { hex: '#4aa3b5' },
  'L-Thumb': { hex: '#7c8b9e' },
  'R-Thumb': { hex: '#7c8b9e' },
  'R-Index': { hex: '#5c8ec9' },
  'R-Middle': { hex: '#3caea3' },
  'R-Ring': { hex: '#c9a949' },
  'R-Pinky': { hex: '#c96b98' },
};

export const ALL_FINGERS: FingerId[] = [
  'L-Pinky',
  'L-Ring',
  'L-Middle',
  'L-Index',
  'L-Thumb',
  'R-Thumb',
  'R-Index',
  'R-Middle',
  'R-Ring',
  'R-Pinky',
];

const U = 1 / 15; // 15U standard keyboard width
const H = 0.2; // 5 rows

function k(
  code: string,
  label: string,
  chars: string[],
  xU: number,
  row: number,
  wU: number,
  finger: FingerId,
  shiftLabel?: string
): KeyDef {
  return {
    code,
    label,
    shiftLabel,
    chars,
    x: xU * U,
    y: row * H,
    w: wU * U,
    h: H,
    finger,
    row,
  };
}

function buildRow4(geometry: KeyboardGeometryPreset): KeyDef[] {
  if (geometry === 'COMPACT_65') {
    return [
      k('ControlLeft', 'Ctrl', [], 0, 4, 1.25, 'L-Pinky'),
      k('MetaLeft', 'Win', [], 1.25, 4, 1.25, 'L-Pinky'),
      k('AltLeft', 'Alt', [], 2.5, 4, 1.25, 'L-Thumb'),
      k('Space', 'Space', [' '], 3.75, 4, 6.25, 'R-Thumb'),
      k('AltRight', 'Alt', [], 10.0, 4, 1.0, 'R-Thumb'),
      k('Fn', 'Fn', [], 11.0, 4, 1.0, 'R-Pinky'),
      k('ControlRight', 'Ctrl', [], 12.0, 4, 1.0, 'R-Pinky'),
      k('ArrowLeft', '←', [], 13.0, 4, 1.0, 'R-Pinky'),
      k('ArrowRight', '→', [], 14.0, 4, 1.0, 'R-Pinky'),
    ];
  }

  if (geometry === 'MAC_LAPTOP') {
    return [
      k('Fn', 'fn', [], 0, 4, 1.0, 'L-Pinky'),
      k('ControlLeft', 'Ctrl', [], 1.0, 4, 1.0, 'L-Pinky'),
      k('AltLeft', 'Opt', [], 2.0, 4, 1.0, 'L-Thumb'),
      k('MetaLeft', 'Cmd', [], 3.0, 4, 1.25, 'L-Thumb'),
      k('Space', 'Space', [' '], 4.25, 4, 5.5, 'R-Thumb'),
      k('MetaRight', 'Cmd', [], 9.75, 4, 1.25, 'R-Thumb'),
      k('AltRight', 'Opt', [], 11.0, 4, 1.0, 'R-Thumb'),
      k('ArrowLeft', '←', [], 12.0, 4, 1.0, 'R-Pinky'),
      k('ArrowDown', '↓', [], 13.0, 4, 1.0, 'R-Pinky'),
      k('ArrowRight', '→', [], 14.0, 4, 1.0, 'R-Pinky'),
    ];
  }

  // STANDARD_ANSI: 3x 1.25U + 6.25U Space + 4x 1.25U = 15U
  return [
    k('ControlLeft', 'Ctrl', [], 0, 4, 1.25, 'L-Pinky'),
    k('MetaLeft', 'Win', [], 1.25, 4, 1.25, 'L-Pinky'),
    k('AltLeft', 'Alt', [], 2.5, 4, 1.25, 'L-Thumb'),
    k('Space', 'Space', [' '], 3.75, 4, 6.25, 'R-Thumb'),
    k('AltRight', 'Alt', [], 10.0, 4, 1.25, 'R-Thumb'),
    k('Fn', 'Fn', [], 11.25, 4, 1.25, 'R-Pinky'),
    k('ContextMenu', 'Menu', [], 12.5, 4, 1.25, 'R-Pinky'),
    k('ControlRight', 'Ctrl', [], 13.75, 4, 1.25, 'R-Pinky'),
  ];
}

function buildDvorakKeys(geometry: KeyboardGeometryPreset): KeyDef[] {
  const row0: KeyDef[] = [
    k('Backquote', '`', ['`', '~'], 0, 0, 1, 'L-Pinky', '~'),
    k('Digit1', '1', ['1', '!'], 1, 0, 1, 'L-Pinky', '!'),
    k('Digit2', '2', ['2', '@'], 2, 0, 1, 'L-Ring', '@'),
    k('Digit3', '3', ['3', '#'], 3, 0, 1, 'L-Middle', '#'),
    k('Digit4', '4', ['4', '$'], 4, 0, 1, 'L-Index', '$'),
    k('Digit5', '5', ['5', '%'], 5, 0, 1, 'L-Index', '%'),
    k('Digit6', '6', ['6', '^'], 6, 0, 1, 'R-Index', '^'),
    k('Digit7', '7', ['7', '&'], 7, 0, 1, 'R-Index', '&'),
    k('Digit8', '8', ['8', '*'], 8, 0, 1, 'R-Middle', '*'),
    k('Digit9', '9', ['9', '('], 9, 0, 1, 'R-Ring', '('),
    k('Digit0', '0', ['0', ')'], 10, 0, 1, 'R-Pinky', ')'),
    k('Minus', '[', ['[', '{'], 11, 0, 1, 'R-Pinky', '{'),
    k('Equal', ']', [']', '}'], 12, 0, 1, 'R-Pinky', '}'),
    k('Backspace', 'Bksp', [], 13, 0, 2, 'R-Pinky'),
  ];

  const row1: KeyDef[] = [
    k('Tab', 'Tab', ['\t'], 0, 1, 1.5, 'L-Pinky'),
    k('KeyQ', "'", ["'", '"'], 1.5, 1, 1, 'L-Pinky', '"'),
    k('KeyW', ',', [',', '<'], 2.5, 1, 1, 'L-Ring', '<'),
    k('KeyE', '.', ['.', '>'], 3.5, 1, 1, 'L-Middle', '>'),
    k('KeyR', 'P', ['p', 'P'], 4.5, 1, 1, 'L-Index'),
    k('KeyT', 'Y', ['y', 'Y'], 5.5, 1, 1, 'L-Index'),
    k('KeyY', 'F', ['f', 'F'], 6.5, 1, 1, 'R-Index'),
    k('KeyU', 'G', ['g', 'G'], 7.5, 1, 1, 'R-Index'),
    k('KeyI', 'C', ['c', 'C'], 8.5, 1, 1, 'R-Middle'),
    k('KeyO', 'R', ['r', 'R'], 9.5, 1, 1, 'R-Ring'),
    k('KeyP', 'L', ['l', 'L'], 10.5, 1, 1, 'R-Pinky'),
    k('BracketLeft', '/', ['/', '?'], 11.5, 1, 1, 'R-Pinky', '?'),
    k('BracketRight', '=', ['=', '+'], 12.5, 1, 1, 'R-Pinky', '+'),
    k('Backslash', '\\', ['\\', '|'], 13.5, 1, 1.5, 'R-Pinky', '|'),
  ];

  const row2: KeyDef[] = [
    k('CapsLock', 'Caps', [], 0, 2, 1.75, 'L-Pinky'),
    k('KeyA', 'A', ['a', 'A'], 1.75, 2, 1, 'L-Pinky'),
    k('KeyS', 'O', ['o', 'O'], 2.75, 2, 1, 'L-Ring'),
    k('KeyD', 'E', ['e', 'E'], 3.75, 2, 1, 'L-Middle'),
    k('KeyF', 'U', ['u', 'U'], 4.75, 2, 1, 'L-Index'),
    k('KeyG', 'I', ['i', 'I'], 5.75, 2, 1, 'L-Index'),
    k('KeyH', 'D', ['d', 'D'], 6.75, 2, 1, 'R-Index'),
    k('KeyJ', 'H', ['h', 'H'], 7.75, 2, 1, 'R-Index'),
    k('KeyK', 'T', ['t', 'T'], 8.75, 2, 1, 'R-Middle'),
    k('KeyL', 'N', ['n', 'N'], 9.75, 2, 1, 'R-Ring'),
    k('Semicolon', 'S', ['s', 'S'], 10.75, 2, 1, 'R-Pinky'),
    k('Quote', '-', ['-', '_'], 11.75, 2, 1, 'R-Pinky', '_'),
    k('Enter', 'Enter', ['\n'], 12.75, 2, 2.25, 'R-Pinky'),
  ];

  const row3: KeyDef[] = [
    k('ShiftLeft', 'Shift', [], 0, 3, 2.25, 'L-Pinky'),
    k('KeyZ', ';', [';', ':'], 2.25, 3, 1, 'L-Pinky', ':'),
    k('KeyX', 'Q', ['q', 'Q'], 3.25, 3, 1, 'L-Ring'),
    k('KeyC', 'J', ['j', 'J'], 4.25, 3, 1, 'L-Middle'),
    k('KeyV', 'K', ['k', 'K'], 5.25, 3, 1, 'L-Index'),
    k('KeyB', 'X', ['x', 'X'], 6.25, 3, 1, 'L-Index'),
    k('KeyN', 'B', ['b', 'B'], 7.25, 3, 1, 'R-Index'),
    k('KeyM', 'M', ['m', 'M'], 8.25, 3, 1, 'R-Index'),
    k('Comma', 'W', ['w', 'W'], 9.25, 3, 1, 'R-Middle'),
    k('Period', 'V', ['v', 'V'], 10.25, 3, 1, 'R-Ring'),
    k('Slash', 'Z', ['z', 'Z'], 11.25, 3, 1, 'R-Pinky'),
    k('ShiftRight', 'Shift', [], 12.25, 3, 2.75, 'R-Pinky'),
  ];

  return [...row0, ...row1, ...row2, ...row3, ...buildRow4(geometry)];
}

export function getKeyboardLayoutData(
  layout: KeyboardLayoutId,
  geometry: KeyboardGeometryPreset = 'STANDARD_ANSI',
  customLayouts: readonly CustomKeyboardLayout[] = []
): { keys: KeyDef[]; scale: LayoutScale; isSplit: boolean; name: string } {
  if (layout in SPLIT_PRESET_LAYOUTS) {
    const preset = SPLIT_PRESET_LAYOUTS[layout as SplitPresetId];
    const normalized = normalizeCustomKeys(preset.keys);
    return {
      keys: normalized.keys,
      scale: normalized.scale,
      isSplit: preset.isSplit,
      name: preset.name,
    };
  }

  const custom = customLayouts.find((c) => c.id === layout);
  if (custom) {
    const normalized = normalizeCustomKeys(custom.keys);
    return {
      keys: normalized.keys,
      scale: normalized.scale,
      isSplit: custom.isSplit,
      name: custom.name,
    };
  }

  const regionalKeys = buildRegionalKeyboardKeys(layout, geometry, buildRow4);
  if (regionalKeys) {
    return {
      keys: regionalKeys,
      scale: { cols: 15, rows: 5 },
      isSplit: false,
      name: getRegionalLayoutLabel(layout as BuiltInKeyboardLayoutId) ?? layout,
    };
  }

  const stdMeta = BUILT_IN_STANDARD_LAYOUTS.find((l) => l.id === layout);
  const resolvedLayout = stdMeta ? layout : 'QWERTY_ANSI';
  const keys =
    resolvedLayout === 'DVORAK'
      ? buildDvorakKeys(geometry)
      : buildStandardNonDvorakKeys(resolvedLayout, geometry);

  return {
    keys,
    scale: { cols: 15, rows: 5 },
    isSplit: false,
    name: stdMeta?.label ?? 'QWERTY (ANSI)',
  };
}

export function buildKeyboardKeys(
  layout: KeyboardLayoutId,
  geometry: KeyboardGeometryPreset = 'STANDARD_ANSI',
  customLayouts: readonly CustomKeyboardLayout[] = []
): KeyDef[] {
  return getKeyboardLayoutData(layout, geometry, customLayouts).keys;
}

function buildStandardNonDvorakKeys(
  layout: KeyboardLayoutId,
  geometry: KeyboardGeometryPreset
): KeyDef[] {
  const isAzerty = layout === 'AZERTY_FR';
  const isQwertz = layout === 'QWERTZ_DE';
  const isColemak = layout === 'COLEMAK';
  const isIso = layout === 'QWERTY_ISO' || isAzerty || isQwertz;

  const row0: KeyDef[] = [
    isAzerty
      ? k('Backquote', '²', ['²'], 0, 0, 1, 'L-Pinky')
      : isQwertz
        ? k('Backquote', '^', ['^', '°'], 0, 0, 1, 'L-Pinky', '°')
        : layout === 'QWERTY_ISO'
          ? k('Backquote', '`', ['`', '¬', '¦'], 0, 0, 1, 'L-Pinky', '¬')
          : k('Backquote', '`', ['`', '~'], 0, 0, 1, 'L-Pinky', '~'),
    k(
      'Digit1',
      isAzerty ? '&' : '1',
      isAzerty ? ['&', '1'] : ['1', '!'],
      1,
      0,
      1,
      'L-Pinky',
      isAzerty ? '1' : '!'
    ),
    k(
      'Digit2',
      isAzerty ? 'é' : '2',
      isAzerty ? ['é', '2', '~'] : isQwertz ? ['2', '"', '²'] : ['2', '@'],
      2,
      0,
      1,
      'L-Ring',
      isAzerty ? '2' : isQwertz ? '"' : '@'
    ),
    k(
      'Digit3',
      isAzerty ? '"' : '3',
      isAzerty ? ['"', '3', '#'] : isQwertz ? ['3', '§', '³'] : ['3', '#'],
      3,
      0,
      1,
      'L-Middle',
      isAzerty ? '3' : isQwertz ? '§' : '#'
    ),
    k(
      'Digit4',
      isAzerty ? "'" : '4',
      isAzerty ? ["'", '4', '{'] : ['4', '$'],
      4,
      0,
      1,
      'L-Index',
      isAzerty ? '4' : '$'
    ),
    k(
      'Digit5',
      isAzerty ? '(' : '5',
      isAzerty ? ['(', '5', '['] : ['5', '%'],
      5,
      0,
      1,
      'L-Index',
      isAzerty ? '5' : '%'
    ),
    k(
      'Digit6',
      isAzerty ? '-' : '6',
      isAzerty ? ['-', '6', '|'] : isQwertz ? ['6', '&'] : ['6', '^'],
      6,
      0,
      1,
      'R-Index',
      isAzerty ? '6' : isQwertz ? '&' : '^'
    ),
    k(
      'Digit7',
      isAzerty ? 'è' : '7',
      isAzerty ? ['è', '7', '`'] : isQwertz ? ['7', '/', '{'] : ['7', '&'],
      7,
      0,
      1,
      'R-Index',
      isAzerty ? '7' : isQwertz ? '/' : '&'
    ),
    k(
      'Digit8',
      isAzerty ? '_' : '8',
      isAzerty ? ['_', '8', '\\'] : isQwertz ? ['8', '(', '['] : ['8', '*'],
      8,
      0,
      1,
      'R-Middle',
      isAzerty ? '8' : isQwertz ? '(' : '*'
    ),
    k(
      'Digit9',
      isAzerty ? 'ç' : '9',
      isAzerty ? ['ç', '9', '^'] : isQwertz ? ['9', ')', ']'] : ['9', '('],
      9,
      0,
      1,
      'R-Ring',
      isAzerty ? '9' : isQwertz ? ')' : '('
    ),
    k(
      'Digit0',
      isAzerty ? 'à' : '0',
      isAzerty ? ['à', '0', '@'] : isQwertz ? ['0', '=', '}'] : ['0', ')'],
      10,
      0,
      1,
      'R-Pinky',
      isAzerty ? '0' : isQwertz ? '=' : ')'
    ),
    k(
      'Minus',
      isAzerty ? ')' : isQwertz ? 'ß' : '-',
      isAzerty ? [')', '°', ']'] : isQwertz ? ['ß', '?', '\\'] : ['-', '_'],
      11,
      0,
      1,
      'R-Pinky',
      isAzerty ? '°' : isQwertz ? '?' : '_'
    ),
    k(
      'Equal',
      isQwertz ? '´' : '=',
      isAzerty ? ['=', '+', '}'] : isQwertz ? ['´', '`'] : ['=', '+'],
      12,
      0,
      1,
      'R-Pinky',
      isQwertz ? '`' : '+'
    ),
    k('Backspace', 'Bksp', [], 13, 0, 2, 'R-Pinky'),
  ];

  const isoEnterKey: KeyDef = {
    code: 'Enter',
    label: 'Enter',
    chars: ['\n'],
    x: 13.5 * U,
    y: 1 * H,
    w: 1.5 * U,
    h: 2 * H,
    finger: 'R-Pinky',
    row: 1,
    isIsoEnter: true,
    isoLowerX: 13.75 * U,
    isoLowerW: 1.25 * U,
  };

  const row1: KeyDef[] = [
    k('Tab', 'Tab', ['\t'], 0, 1, 1.5, 'L-Pinky'),
    k('KeyQ', isAzerty ? 'A' : 'Q', isAzerty ? ['a', 'A'] : ['q', 'Q'], 1.5, 1, 1, 'L-Pinky'),
    k('KeyW', isAzerty ? 'Z' : 'W', isAzerty ? ['z', 'Z'] : ['w', 'W'], 2.5, 1, 1, 'L-Ring'),
    k('KeyE', isColemak ? 'F' : 'E', isColemak ? ['f', 'F'] : ['e', 'E'], 3.5, 1, 1, 'L-Middle'),
    k('KeyR', isColemak ? 'P' : 'R', isColemak ? ['p', 'P'] : ['r', 'R'], 4.5, 1, 1, 'L-Index'),
    k('KeyT', isColemak ? 'G' : 'T', isColemak ? ['g', 'G'] : ['t', 'T'], 5.5, 1, 1, 'L-Index'),
    k(
      'KeyY',
      isColemak ? 'J' : isQwertz ? 'Z' : 'Y',
      isColemak ? ['j', 'J'] : isQwertz ? ['z', 'Z'] : ['y', 'Y'],
      6.5,
      1,
      1,
      'R-Index'
    ),
    k('KeyU', isColemak ? 'L' : 'U', isColemak ? ['l', 'L'] : ['u', 'U'], 7.5, 1, 1, 'R-Index'),
    k('KeyI', isColemak ? 'U' : 'I', isColemak ? ['u', 'U'] : ['i', 'I'], 8.5, 1, 1, 'R-Middle'),
    k('KeyO', isColemak ? 'Y' : 'O', isColemak ? ['y', 'Y'] : ['o', 'O'], 9.5, 1, 1, 'R-Ring'),
    k(
      'KeyP',
      isColemak ? ';' : 'P',
      isColemak ? [';', ':'] : ['p', 'P'],
      10.5,
      1,
      1,
      'R-Pinky',
      isColemak ? ':' : undefined
    ),
    k(
      'BracketLeft',
      isAzerty ? '^' : isQwertz ? 'Ü' : '[',
      isAzerty ? ['^', '¨'] : isQwertz ? ['ü', 'Ü'] : ['[', '{'],
      11.5,
      1,
      1,
      'R-Pinky',
      isAzerty ? '¨' : isQwertz ? undefined : '{'
    ),
    k(
      'BracketRight',
      isAzerty ? '$' : isQwertz ? '+' : ']',
      isAzerty ? ['$', '£', '¤'] : isQwertz ? ['+', '*', '~'] : [']', '}'],
      12.5,
      1,
      1,
      'R-Pinky',
      isAzerty ? '£' : isQwertz ? '*' : '}'
    ),
    ...(isIso ? [isoEnterKey] : [k('Backslash', '\\', ['\\', '|'], 13.5, 1, 1.5, 'R-Pinky', '|')]),
  ];

  const row2: KeyDef[] = [
    k('CapsLock', isColemak ? 'Bksp' : 'Caps', [], 0, 2, 1.75, 'L-Pinky'),
    k('KeyA', isAzerty ? 'Q' : 'A', isAzerty ? ['q', 'Q'] : ['a', 'A'], 1.75, 2, 1, 'L-Pinky'),
    k('KeyS', isColemak ? 'R' : 'S', isColemak ? ['r', 'R'] : ['s', 'S'], 2.75, 2, 1, 'L-Ring'),
    k('KeyD', isColemak ? 'S' : 'D', isColemak ? ['s', 'S'] : ['d', 'D'], 3.75, 2, 1, 'L-Middle'),
    k('KeyF', isColemak ? 'T' : 'F', isColemak ? ['t', 'T'] : ['f', 'F'], 4.75, 2, 1, 'L-Index'),
    k('KeyG', isColemak ? 'D' : 'G', isColemak ? ['d', 'D'] : ['g', 'G'], 5.75, 2, 1, 'L-Index'),
    k('KeyH', 'H', ['h', 'H'], 6.75, 2, 1, 'R-Index'),
    k('KeyJ', isColemak ? 'N' : 'J', isColemak ? ['n', 'N'] : ['j', 'J'], 7.75, 2, 1, 'R-Index'),
    k('KeyK', isColemak ? 'E' : 'K', isColemak ? ['e', 'E'] : ['k', 'K'], 8.75, 2, 1, 'R-Middle'),
    k('KeyL', isColemak ? 'I' : 'L', isColemak ? ['i', 'I'] : ['l', 'L'], 9.75, 2, 1, 'R-Ring'),
    k(
      'Semicolon',
      isAzerty ? 'M' : isColemak ? 'O' : isQwertz ? 'Ö' : ';',
      isAzerty ? ['m', 'M'] : isColemak ? ['o', 'O'] : isQwertz ? ['ö', 'Ö'] : [';', ':'],
      10.75,
      2,
      1,
      'R-Pinky',
      isAzerty || isColemak || isQwertz ? undefined : ':'
    ),
    k(
      'Quote',
      isAzerty ? 'ù' : isQwertz ? 'Ä' : "'",
      isAzerty ? ['ù', '%'] : isQwertz ? ['ä', 'Ä'] : ["'", '"'],
      11.75,
      2,
      1,
      'R-Pinky',
      isAzerty ? '%' : isQwertz ? undefined : '"'
    ),
    ...(isIso
      ? [
          k(
            'Backslash',
            isAzerty ? '*' : '#',
            isAzerty ? ['*', 'µ'] : isQwertz ? ['#', "'"] : ['#', '~'],
            12.75,
            2,
            1,
            'R-Pinky',
            isAzerty ? 'µ' : isQwertz ? "'" : '~'
          ),
        ]
      : [k('Enter', 'Enter', ['\n'], 12.75, 2, 2.25, 'R-Pinky')]),
  ];

  const row3: KeyDef[] = isIso
    ? [
        k('ShiftLeft', 'Shift', [], 0, 3, 1.25, 'L-Pinky'),
        k(
          'IntlBackslash',
          '<',
          isQwertz ? ['<', '>', '|'] : layout === 'QWERTY_ISO' ? ['\\', '|', '<', '>'] : ['<', '>'],
          1.25,
          3,
          1,
          'L-Pinky',
          layout === 'QWERTY_ISO' ? '|' : '>'
        ),
        k(
          'KeyZ',
          isAzerty ? 'W' : isQwertz ? 'Y' : 'Z',
          isAzerty ? ['w', 'W'] : isQwertz ? ['y', 'Y'] : ['z', 'Z'],
          2.25,
          3,
          1,
          'L-Pinky'
        ),
        k('KeyX', 'X', ['x', 'X'], 3.25, 3, 1, 'L-Ring'),
        k('KeyC', 'C', ['c', 'C'], 4.25, 3, 1, 'L-Middle'),
        k('KeyV', 'V', ['v', 'V'], 5.25, 3, 1, 'L-Index'),
        k('KeyB', 'B', ['b', 'B'], 6.25, 3, 1, 'L-Index'),
        k('KeyN', 'N', ['n', 'N'], 7.25, 3, 1, 'R-Index'),
        k(
          'KeyM',
          isAzerty ? ',' : 'M',
          isAzerty ? [',', '?'] : ['m', 'M'],
          8.25,
          3,
          1,
          'R-Index',
          isAzerty ? '?' : undefined
        ),
        k(
          'Comma',
          isAzerty ? ';' : ',',
          isAzerty ? [';', '.'] : isQwertz ? [',', ';'] : [',', '<'],
          9.25,
          3,
          1,
          'R-Middle',
          isAzerty ? '.' : isQwertz ? ';' : '<'
        ),
        k(
          'Period',
          isAzerty ? ':' : '.',
          isAzerty ? [':', '/'] : isQwertz ? ['.', ':'] : ['.', '>'],
          10.25,
          3,
          1,
          'R-Ring',
          isAzerty ? '/' : isQwertz ? ':' : '>'
        ),
        k(
          'Slash',
          isAzerty ? '!' : isQwertz ? '-' : '/',
          isAzerty ? ['!', '§'] : isQwertz ? ['-', '_'] : ['/', '?'],
          11.25,
          3,
          1,
          'R-Pinky',
          isAzerty ? '§' : isQwertz ? '_' : '?'
        ),
        k('ShiftRight', 'Shift', [], 12.25, 3, 2.75, 'R-Pinky'),
      ]
    : [
        k('ShiftLeft', 'Shift', [], 0, 3, 2.25, 'L-Pinky'),
        k('KeyZ', 'Z', ['z', 'Z'], 2.25, 3, 1, 'L-Pinky'),
        k('KeyX', 'X', ['x', 'X'], 3.25, 3, 1, 'L-Ring'),
        k('KeyC', 'C', ['c', 'C'], 4.25, 3, 1, 'L-Middle'),
        k('KeyV', 'V', ['v', 'V'], 5.25, 3, 1, 'L-Index'),
        k('KeyB', 'B', ['b', 'B'], 6.25, 3, 1, 'L-Index'),
        k(
          'KeyN',
          isColemak ? 'K' : 'N',
          isColemak ? ['k', 'K'] : ['n', 'N'],
          7.25,
          3,
          1,
          'R-Index'
        ),
        k('KeyM', 'M', ['m', 'M'], 8.25, 3, 1, 'R-Index'),
        k('Comma', ',', [',', '<'], 9.25, 3, 1, 'R-Middle', '<'),
        k('Period', '.', ['.', '>'], 10.25, 3, 1, 'R-Ring', '>'),
        k('Slash', '/', ['/', '?'], 11.25, 3, 1, 'R-Pinky', '?'),
        k('ShiftRight', 'Shift', [], 12.25, 3, 2.75, 'R-Pinky'),
      ];

  return [...row0, ...row1, ...row2, ...row3, ...buildRow4(geometry)];
}

const HANGUL_COMPAT_INITIALS = [
  'ㄱ',
  'ㄲ',
  'ㄴ',
  'ㄷ',
  'ㄸ',
  'ㄹ',
  'ㅁ',
  'ㅂ',
  'ㅃ',
  'ㅅ',
  'ㅆ',
  'ㅇ',
  'ㅈ',
  'ㅉ',
  'ㅊ',
  'ㅋ',
  'ㅌ',
  'ㅍ',
  'ㅎ',
] as const;

export function findExactKeyMatchForChar(keys: KeyDef[], char: string): KeyDef | undefined {
  if (char === '\t') return findKeyByCode(keys, 'Tab');
  const direct = keys.find((item) => item.chars.includes(char));
  if (direct) return direct;

  const lower = char.toLowerCase();
  const caseFold = keys.find((item) => item.chars.includes(lower));
  if (caseFold) return caseFold;

  // Hangul syllable -> leading Jamo keycap match (Korean 2-Set)
  const cp = char.charCodeAt(0);
  if (cp >= 0xac00 && cp <= 0xd7a3) {
    const initialJamo = HANGUL_COMPAT_INITIALS[Math.floor((cp - 0xac00) / 588)];
    if (initialJamo) {
      const jamoKey = keys.find((item) => item.chars.includes(initialJamo));
      if (jamoKey) return jamoKey;
    }
  }

  // Strip combining marks (Latin accents, Hebrew/Yiddish nikud, Arabic harakat, Japanese dakuten)
  const stripped = char
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u0591-\u05c7\u064b-\u065f\u0670\u3099-\u309a]/g, '');
  if (stripped && stripped !== char) {
    const baseChar = stripped[0];
    const baseLower = baseChar.toLowerCase();
    const baseKey = keys.find(
      (item) => item.chars.includes(baseChar) || item.chars.includes(baseLower)
    );
    if (baseKey) return baseKey;
  }

  return undefined;
}

export function findKeyForChar(keys: KeyDef[], char: string): KeyDef {
  const matched = findExactKeyMatchForChar(keys, char);
  return matched ?? keys.find((item) => item.code === 'Space') ?? keys[0];
}

export function computeLayoutCoverageForLanguage(keys: KeyDef[], words: readonly string[]): number {
  let total = 0;
  let matched = 0;
  for (const word of words) {
    for (const ch of word) {
      if (!/\S/.test(ch)) continue;
      total += 1;
      if (findExactKeyMatchForChar(keys, ch)) matched += 1;
    }
  }
  return total === 0 ? 1 : matched / total;
}

export function findKeyByCode(keys: KeyDef[], code: string): KeyDef | undefined {
  return keys.find((item) => item.code === code);
}

/**
 * Returns the canonical opposite-hand Shift key expected when typing a shifted character, or null.
 */
export function getExpectedShiftHand(
  keyDef: KeyDef,
  char: string
): 'ShiftLeft' | 'ShiftRight' | null {
  if (char.length !== 1) return null;
  const isUppercase = char !== char.toLowerCase() && char === char.toUpperCase();
  const isSecondaryLayer =
    (keyDef.chars.length > 1 && keyDef.chars[1] === char) || keyDef.shiftLabel === char;
  if (!isUppercase && !isSecondaryLayer) return null;

  if (keyDef.finger.startsWith('L-')) return 'ShiftRight';
  if (keyDef.finger.startsWith('R-')) return 'ShiftLeft';
  return null;
}

const CANONICAL_HOME_CODE: Partial<Record<FingerId, string>> = {
  'L-Pinky': 'KeyA',
  'L-Ring': 'KeyS',
  'L-Middle': 'KeyD',
  'L-Index': 'KeyF',
  'R-Index': 'KeyJ',
  'R-Middle': 'KeyK',
  'R-Ring': 'KeyL',
  'R-Pinky': 'Semicolon',
};

function getCenterForFinger(keys: KeyDef[], finger: FingerId): { x: number; y: number } {
  const homing = keys.find((item) => item.isHoming && item.finger === finger);
  if (homing) return { x: homing.x + homing.w / 2, y: homing.y + homing.h / 2 };

  const canonicalCode = CANONICAL_HOME_CODE[finger];
  if (canonicalCode) {
    const canonical = keys.find((item) => item.code === canonicalCode);
    if (canonical) return { x: canonical.x + canonical.w / 2, y: canonical.y + canonical.h / 2 };
  }

  const assigned = keys.filter((item) => item.finger === finger);
  if (assigned.length > 0) {
    // Prefer middle/home-row alpha keys if available
    const sortedByRow = [...assigned].sort((a, b) => a.row - b.row);
    const pick = sortedByRow[Math.floor(sortedByRow.length / 2)];
    return { x: pick.x + pick.w / 2, y: pick.y + pick.h / 2 };
  }

  const first = keys[0];
  return first ? { x: first.x + first.w / 2, y: first.y + first.h / 2 } : { x: 0.5, y: 0.5 };
}

export function getHomeRowCenters(keys: KeyDef[]): Record<FingerId, { x: number; y: number }> {
  const spaceKey = keys.find((item) => item.code === 'Space');
  const spaceY = spaceKey ? spaceKey.y + spaceKey.h / 2 : 4.5 * H;
  const hasWideSingleSpace = Boolean(spaceKey && spaceKey.w > 0.25);

  const lThumbKeys = keys.filter((k) => k.finger === 'L-Thumb');
  const rThumbKeys = keys.filter((k) => k.finger === 'R-Thumb');

  const avgCenter = (arr: KeyDef[], fallback: { x: number; y: number }) => {
    if (arr.length === 0) return fallback;
    const sum = arr.reduce((acc, k) => ({ x: acc.x + k.x + k.w / 2, y: acc.y + k.y + k.h / 2 }), {
      x: 0,
      y: 0,
    });
    return { x: sum.x / arr.length, y: sum.y / arr.length };
  };

  return {
    'L-Pinky': getCenterForFinger(keys, 'L-Pinky'),
    'L-Ring': getCenterForFinger(keys, 'L-Ring'),
    'L-Middle': getCenterForFinger(keys, 'L-Middle'),
    'L-Index': getCenterForFinger(keys, 'L-Index'),
    'L-Thumb': hasWideSingleSpace
      ? { x: 5.5 * U, y: spaceY }
      : avgCenter(lThumbKeys, { x: 5.5 * U, y: spaceY }),
    'R-Thumb': hasWideSingleSpace
      ? { x: 8.5 * U, y: spaceY }
      : avgCenter(rThumbKeys, { x: 8.5 * U, y: spaceY }),
    'R-Index': getCenterForFinger(keys, 'R-Index'),
    'R-Middle': getCenterForFinger(keys, 'R-Middle'),
    'R-Ring': getCenterForFinger(keys, 'R-Ring'),
    'R-Pinky': getCenterForFinger(keys, 'R-Pinky'),
  };
}
