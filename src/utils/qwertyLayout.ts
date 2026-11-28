import type { FingerId, KeyDef, KeyboardGeometryPreset, KeyboardLayoutId } from '../types';

export const FINGER_COLORS: Record<
  FingerId,
  { hex: string; badge: string; text: string; border: string; bg: string }
> = {
  'L-Pinky': {
    hex: '#f43f5e',
    badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    text: 'text-rose-400',
    border: 'border-rose-500',
    bg: 'bg-rose-500',
  },
  'L-Ring': {
    hex: '#f59e0b',
    badge: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    text: 'text-amber-400',
    border: 'border-amber-500',
    bg: 'bg-amber-500',
  },
  'L-Middle': {
    hex: '#10b981',
    badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    text: 'text-emerald-400',
    border: 'border-emerald-500',
    bg: 'bg-emerald-500',
  },
  'L-Index': {
    hex: '#06b6d4',
    badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
    text: 'text-cyan-400',
    border: 'border-cyan-500',
    bg: 'bg-cyan-500',
  },
  'L-Thumb': {
    hex: '#a855f7',
    badge: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
    text: 'text-purple-400',
    border: 'border-purple-500',
    bg: 'bg-purple-500',
  },
  'R-Thumb': {
    hex: '#a855f7',
    badge: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
    text: 'text-purple-400',
    border: 'border-purple-500',
    bg: 'bg-purple-500',
  },
  'R-Index': {
    hex: '#3b82f6',
    badge: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
    text: 'text-blue-400',
    border: 'border-blue-500',
    bg: 'bg-blue-500',
  },
  'R-Middle': {
    hex: '#14b8a6',
    badge: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
    text: 'text-teal-400',
    border: 'border-teal-500',
    bg: 'bg-teal-500',
  },
  'R-Ring': {
    hex: '#eab308',
    badge: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40',
    text: 'text-yellow-400',
    border: 'border-yellow-500',
    bg: 'bg-yellow-500',
  },
  'R-Pinky': {
    hex: '#ec4899',
    badge: 'bg-pink-500/20 text-pink-300 border-pink-500/40',
    text: 'text-pink-400',
    border: 'border-pink-500',
    bg: 'bg-pink-500',
  },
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

export function buildKeyboardKeys(
  layout: KeyboardLayoutId,
  geometry: KeyboardGeometryPreset = 'STANDARD_ANSI'
): KeyDef[] {
  if (layout === 'DVORAK') {
    return buildDvorakKeys(geometry);
  }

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

export function findKeyForChar(keys: KeyDef[], char: string): KeyDef {
  const direct = keys.find((item) => item.chars.includes(char));
  if (direct) return direct;
  const lower = char.toLowerCase();
  const fallback = keys.find((item) => item.chars.includes(lower));
  return fallback ?? keys.find((item) => item.code === 'Space')!;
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

export function getHomeRowCenters(keys: KeyDef[]): Record<FingerId, { x: number; y: number }> {
  const byCode = (code: string) => {
    const key = keys.find((item) => item.code === code) ?? keys[0];
    return { x: key.x + key.w / 2, y: key.y + key.h / 2 };
  };

  const spaceKey = keys.find((item) => item.code === 'Space');
  const spaceY = spaceKey ? spaceKey.y + spaceKey.h / 2 : 4.5 * H;

  return {
    'L-Pinky': byCode('KeyA'),
    'L-Ring': byCode('KeyS'),
    'L-Middle': byCode('KeyD'),
    'L-Index': byCode('KeyF'),
    'L-Thumb': { x: 5.5 * U, y: spaceY },
    'R-Thumb': { x: 8.5 * U, y: spaceY },
    'R-Index': byCode('KeyJ'),
    'R-Middle': byCode('KeyK'),
    'R-Ring': byCode('KeyL'),
    'R-Pinky': byCode('Semicolon'),
  };
}
