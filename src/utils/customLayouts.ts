import type {
  CustomKeyDef,
  CustomKeyboardLayout,
  CustomLayoutSource,
  FingerId,
  KeyDef,
  LayoutScale,
  Point2D,
} from '../types';

const FINGERS_SET = new Set<FingerId>([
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
]);

function ck(
  id: string,
  code: string,
  label: string,
  chars: string[],
  x: number,
  y: number,
  row: number,
  finger: FingerId,
  opts?: {
    w?: number;
    h?: number;
    rotation?: number;
    shiftLabel?: string;
    isHoming?: boolean;
  }
): CustomKeyDef {
  return {
    id,
    code,
    label,
    chars,
    x,
    y,
    w: opts?.w ?? 1,
    h: opts?.h ?? 1,
    rotation: opts?.rotation,
    shiftLabel: opts?.shiftLabel,
    finger,
    row,
    isHoming: opts?.isHoming,
  };
}

function buildCorne42Keys(): CustomKeyDef[] {
  const leftStagger = [0.35, 0.2, 0.06, 0, 0.12, 0.24];
  const rightStagger = [0.24, 0.12, 0, 0.06, 0.2, 0.35];

  const leftCols: Array<{
    finger: FingerId;
    rows: Array<{
      code: string;
      label: string;
      chars: string[];
      shiftLabel?: string;
      isHoming?: boolean;
    }>;
  }> = [
    {
      finger: 'L-Pinky',
      rows: [
        { code: 'Tab', label: 'Tab', chars: ['\t'] },
        { code: 'ControlLeft', label: 'Ctrl', chars: [] },
        { code: 'ShiftLeft', label: 'Shift', chars: [] },
      ],
    },
    {
      finger: 'L-Pinky',
      rows: [
        { code: 'KeyQ', label: 'Q', chars: ['q', 'Q'] },
        { code: 'KeyA', label: 'A', chars: ['a', 'A'] },
        { code: 'KeyZ', label: 'Z', chars: ['z', 'Z'] },
      ],
    },
    {
      finger: 'L-Ring',
      rows: [
        { code: 'KeyW', label: 'W', chars: ['w', 'W'] },
        { code: 'KeyS', label: 'S', chars: ['s', 'S'] },
        { code: 'KeyX', label: 'X', chars: ['x', 'X'] },
      ],
    },
    {
      finger: 'L-Middle',
      rows: [
        { code: 'KeyE', label: 'E', chars: ['e', 'E'] },
        { code: 'KeyD', label: 'D', chars: ['d', 'D'] },
        { code: 'KeyC', label: 'C', chars: ['c', 'C'] },
      ],
    },
    {
      finger: 'L-Index',
      rows: [
        { code: 'KeyR', label: 'R', chars: ['r', 'R'] },
        { code: 'KeyF', label: 'F', chars: ['f', 'F'], isHoming: true },
        { code: 'KeyV', label: 'V', chars: ['v', 'V'] },
      ],
    },
    {
      finger: 'L-Index',
      rows: [
        { code: 'KeyT', label: 'T', chars: ['t', 'T'] },
        { code: 'KeyG', label: 'G', chars: ['g', 'G'] },
        { code: 'KeyB', label: 'B', chars: ['b', 'B'] },
      ],
    },
  ];

  const rightCols: typeof leftCols = [
    {
      finger: 'R-Index',
      rows: [
        { code: 'KeyY', label: 'Y', chars: ['y', 'Y'] },
        { code: 'KeyH', label: 'H', chars: ['h', 'H'] },
        { code: 'KeyN', label: 'N', chars: ['n', 'N'] },
      ],
    },
    {
      finger: 'R-Index',
      rows: [
        { code: 'KeyU', label: 'U', chars: ['u', 'U'] },
        { code: 'KeyJ', label: 'J', chars: ['j', 'J'], isHoming: true },
        { code: 'KeyM', label: 'M', chars: ['m', 'M'] },
      ],
    },
    {
      finger: 'R-Middle',
      rows: [
        { code: 'KeyI', label: 'I', chars: ['i', 'I'] },
        { code: 'KeyK', label: 'K', chars: ['k', 'K'] },
        { code: 'Comma', label: ',', chars: [',', '<'], shiftLabel: '<' },
      ],
    },
    {
      finger: 'R-Ring',
      rows: [
        { code: 'KeyO', label: 'O', chars: ['o', 'O'] },
        { code: 'KeyL', label: 'L', chars: ['l', 'L'] },
        { code: 'Period', label: '.', chars: ['.', '>'], shiftLabel: '>' },
      ],
    },
    {
      finger: 'R-Pinky',
      rows: [
        { code: 'KeyP', label: 'P', chars: ['p', 'P'] },
        { code: 'Semicolon', label: ';', chars: [';', ':'], shiftLabel: ':' },
        { code: 'Slash', label: '/', chars: ['/', '?'], shiftLabel: '?' },
      ],
    },
    {
      finger: 'R-Pinky',
      rows: [
        { code: 'Backspace', label: 'Bksp', chars: [] },
        { code: 'Quote', label: "'", chars: ["'", '"'], shiftLabel: '"' },
        { code: 'Escape', label: 'Esc', chars: [] },
      ],
    },
  ];

  const keys: CustomKeyDef[] = [];
  leftCols.forEach((col, cIdx) => {
    col.rows.forEach((cell, rIdx) => {
      keys.push(
        ck(
          `corne_L_${cIdx}_${rIdx}`,
          cell.code,
          cell.label,
          cell.chars,
          cIdx,
          rIdx + leftStagger[cIdx],
          rIdx,
          col.finger,
          { shiftLabel: cell.shiftLabel, isHoming: cell.isHoming }
        )
      );
    });
  });

  // Left 3-key angled thumb cluster
  keys.push(ck('corne_LT_0', 'MetaLeft', 'Gui', [], 3.5, 3.35, 3, 'L-Thumb'));
  keys.push(ck('corne_LT_1', 'AltLeft', 'Lwr', [], 4.55, 3.45, 3, 'L-Thumb', { rotation: 10 }));
  keys.push(
    ck('corne_LT_2', 'SpaceLeft', 'Spc', [' '], 5.65, 3.6, 3, 'L-Thumb', { h: 1.35, rotation: 20 })
  );

  // Right half starts after 2.5U center split gap
  const rightOffset = 8.5;
  rightCols.forEach((col, cIdx) => {
    col.rows.forEach((cell, rIdx) => {
      keys.push(
        ck(
          `corne_R_${cIdx}_${rIdx}`,
          cell.code,
          cell.label,
          cell.chars,
          rightOffset + cIdx,
          rIdx + rightStagger[cIdx],
          rIdx,
          col.finger,
          { shiftLabel: cell.shiftLabel, isHoming: cell.isHoming }
        )
      );
    });
  });

  // Right 3-key angled thumb cluster
  keys.push(
    ck('corne_RT_0', 'Space', 'Space', [' '], 7.85, 3.6, 3, 'R-Thumb', { h: 1.35, rotation: -20 })
  );
  keys.push(ck('corne_RT_1', 'AltRight', 'Rse', [], 8.95, 3.45, 3, 'R-Thumb', { rotation: -10 }));
  keys.push(ck('corne_RT_2', 'Enter', 'Ent', ['\n'], 10.0, 3.35, 3, 'R-Thumb'));

  return keys;
}

function buildSofle58Keys(): CustomKeyDef[] {
  const leftStagger = [0.35, 0.2, 0.06, 0, 0.12, 0.24];
  const rightStagger = [0.24, 0.12, 0, 0.06, 0.2, 0.35];

  const leftCols: Array<{
    finger: FingerId;
    rows: Array<{
      code: string;
      label: string;
      chars: string[];
      shiftLabel?: string;
      isHoming?: boolean;
    }>;
  }> = [
    {
      finger: 'L-Pinky',
      rows: [
        { code: 'Backquote', label: '`', chars: ['`', '~'], shiftLabel: '~' },
        { code: 'Tab', label: 'Tab', chars: ['\t'] },
        { code: 'CapsLock', label: 'Caps', chars: [] },
        { code: 'ShiftLeft', label: 'Shift', chars: [] },
      ],
    },
    {
      finger: 'L-Pinky',
      rows: [
        { code: 'Digit1', label: '1', chars: ['1', '!'], shiftLabel: '!' },
        { code: 'KeyQ', label: 'Q', chars: ['q', 'Q'] },
        { code: 'KeyA', label: 'A', chars: ['a', 'A'] },
        { code: 'KeyZ', label: 'Z', chars: ['z', 'Z'] },
      ],
    },
    {
      finger: 'L-Ring',
      rows: [
        { code: 'Digit2', label: '2', chars: ['2', '@'], shiftLabel: '@' },
        { code: 'KeyW', label: 'W', chars: ['w', 'W'] },
        { code: 'KeyS', label: 'S', chars: ['s', 'S'] },
        { code: 'KeyX', label: 'X', chars: ['x', 'X'] },
      ],
    },
    {
      finger: 'L-Middle',
      rows: [
        { code: 'Digit3', label: '3', chars: ['3', '#'], shiftLabel: '#' },
        { code: 'KeyE', label: 'E', chars: ['e', 'E'] },
        { code: 'KeyD', label: 'D', chars: ['d', 'D'] },
        { code: 'KeyC', label: 'C', chars: ['c', 'C'] },
      ],
    },
    {
      finger: 'L-Index',
      rows: [
        { code: 'Digit4', label: '4', chars: ['4', '$'], shiftLabel: '$' },
        { code: 'KeyR', label: 'R', chars: ['r', 'R'] },
        { code: 'KeyF', label: 'F', chars: ['f', 'F'], isHoming: true },
        { code: 'KeyV', label: 'V', chars: ['v', 'V'] },
      ],
    },
    {
      finger: 'L-Index',
      rows: [
        { code: 'Digit5', label: '5', chars: ['5', '%'], shiftLabel: '%' },
        { code: 'KeyT', label: 'T', chars: ['t', 'T'] },
        { code: 'KeyG', label: 'G', chars: ['g', 'G'] },
        { code: 'KeyB', label: 'B', chars: ['b', 'B'] },
      ],
    },
  ];

  const rightCols: typeof leftCols = [
    {
      finger: 'R-Index',
      rows: [
        { code: 'Digit6', label: '6', chars: ['6', '^'], shiftLabel: '^' },
        { code: 'KeyY', label: 'Y', chars: ['y', 'Y'] },
        { code: 'KeyH', label: 'H', chars: ['h', 'H'] },
        { code: 'KeyN', label: 'N', chars: ['n', 'N'] },
      ],
    },
    {
      finger: 'R-Index',
      rows: [
        { code: 'Digit7', label: '7', chars: ['7', '&'], shiftLabel: '&' },
        { code: 'KeyU', label: 'U', chars: ['u', 'U'] },
        { code: 'KeyJ', label: 'J', chars: ['j', 'J'], isHoming: true },
        { code: 'KeyM', label: 'M', chars: ['m', 'M'] },
      ],
    },
    {
      finger: 'R-Middle',
      rows: [
        { code: 'Digit8', label: '8', chars: ['8', '*'], shiftLabel: '*' },
        { code: 'KeyI', label: 'I', chars: ['i', 'I'] },
        { code: 'KeyK', label: 'K', chars: ['k', 'K'] },
        { code: 'Comma', label: ',', chars: [',', '<'], shiftLabel: '<' },
      ],
    },
    {
      finger: 'R-Ring',
      rows: [
        { code: 'Digit9', label: '9', chars: ['9', '('], shiftLabel: '(' },
        { code: 'KeyO', label: 'O', chars: ['o', 'O'] },
        { code: 'KeyL', label: 'L', chars: ['l', 'L'] },
        { code: 'Period', label: '.', chars: ['.', '>'], shiftLabel: '>' },
      ],
    },
    {
      finger: 'R-Pinky',
      rows: [
        { code: 'Digit0', label: '0', chars: ['0', ')'], shiftLabel: ')' },
        { code: 'KeyP', label: 'P', chars: ['p', 'P'] },
        { code: 'Semicolon', label: ';', chars: [';', ':'], shiftLabel: ':' },
        { code: 'Slash', label: '/', chars: ['/', '?'], shiftLabel: '?' },
      ],
    },
    {
      finger: 'R-Pinky',
      rows: [
        { code: 'Backspace', label: 'Bksp', chars: [] },
        { code: 'BracketLeft', label: '[', chars: ['[', '{'], shiftLabel: '{' },
        { code: 'Quote', label: "'", chars: ["'", '"'], shiftLabel: '"' },
        { code: 'ShiftRight', label: 'Shift', chars: [] },
      ],
    },
  ];

  const keys: CustomKeyDef[] = [];
  leftCols.forEach((col, cIdx) => {
    col.rows.forEach((cell, rIdx) => {
      keys.push(
        ck(
          `sofle_L_${cIdx}_${rIdx}`,
          cell.code,
          cell.label,
          cell.chars,
          cIdx,
          rIdx + leftStagger[cIdx],
          rIdx,
          col.finger,
          { shiftLabel: cell.shiftLabel, isHoming: cell.isHoming }
        )
      );
    });
  });

  // Left 5 bottom/thumb keys
  keys.push(ck('sofle_LB_0', 'ControlLeft', 'Ctrl', [], 1.0, 4.2, 4, 'L-Pinky'));
  keys.push(ck('sofle_LB_1', 'MetaLeft', 'Gui', [], 2.0, 4.06, 4, 'L-Ring'));
  keys.push(ck('sofle_LB_2', 'AltLeft', 'Alt', [], 3.0, 4.0, 4, 'L-Thumb'));
  keys.push(ck('sofle_LB_3', 'FnLeft', 'Lwr', [], 4.0, 4.15, 4, 'L-Thumb', { rotation: 8 }));
  keys.push(
    ck('sofle_LB_4', 'SpaceLeft', 'Spc', [' '], 5.1, 4.35, 4, 'L-Thumb', {
      h: 1.35,
      rotation: 18,
    })
  );

  // Right half
  const rightOffset = 8.5;
  rightCols.forEach((col, cIdx) => {
    col.rows.forEach((cell, rIdx) => {
      keys.push(
        ck(
          `sofle_R_${cIdx}_${rIdx}`,
          cell.code,
          cell.label,
          cell.chars,
          rightOffset + cIdx,
          rIdx + rightStagger[cIdx],
          rIdx,
          col.finger,
          { shiftLabel: cell.shiftLabel, isHoming: cell.isHoming }
        )
      );
    });
  });

  // Right 5 bottom/thumb keys
  keys.push(
    ck('sofle_RB_0', 'Space', 'Space', [' '], 7.9, 4.35, 4, 'R-Thumb', {
      h: 1.35,
      rotation: -18,
    })
  );
  keys.push(ck('sofle_RB_1', 'FnRight', 'Rse', [], 9.0, 4.15, 4, 'R-Thumb', { rotation: -8 }));
  keys.push(ck('sofle_RB_2', 'Enter', 'Ent', ['\n'], 10.0, 4.0, 4, 'R-Thumb'));
  keys.push(
    ck('sofle_RB_3', 'Minus', '-', ['-', '_'], 11.0, 4.06, 4, 'R-Ring', { shiftLabel: '_' })
  );
  keys.push(
    ck('sofle_RB_4', 'Equal', '=', ['=', '+'], 12.0, 4.2, 4, 'R-Pinky', { shiftLabel: '+' })
  );

  return keys;
}

function buildErgodox76Keys(): CustomKeyDef[] {
  const leftStagger = [0.25, 0.12, 0, 0.08, 0.2];
  const rightStagger = [0.2, 0.08, 0, 0.12, 0.25];
  const keys: CustomKeyDef[] = [];

  // Left outer 1.5U column
  const leftOuter = [
    { code: 'Equal', label: '=', chars: ['=', '+'], shiftLabel: '+' },
    { code: 'Tab', label: 'Tab', chars: ['\t'] },
    { code: 'CapsLock', label: 'Caps', chars: [] },
    { code: 'ShiftLeft', label: 'Shift', chars: [] },
  ];
  leftOuter.forEach((cell, r) => {
    keys.push(
      ck(`ergo_LO_${r}`, cell.code, cell.label, cell.chars, 0, r + 0.25, r, 'L-Pinky', {
        w: 1.5,
        shiftLabel: cell.shiftLabel,
      })
    );
  });

  // Left main 5 columns x 4 rows
  const leftCols: Array<{
    finger: FingerId;
    rows: Array<{
      code: string;
      label: string;
      chars: string[];
      shiftLabel?: string;
      isHoming?: boolean;
    }>;
  }> = [
    {
      finger: 'L-Pinky',
      rows: [
        { code: 'Digit1', label: '1', chars: ['1', '!'], shiftLabel: '!' },
        { code: 'KeyQ', label: 'Q', chars: ['q', 'Q'] },
        { code: 'KeyA', label: 'A', chars: ['a', 'A'] },
        { code: 'KeyZ', label: 'Z', chars: ['z', 'Z'] },
      ],
    },
    {
      finger: 'L-Ring',
      rows: [
        { code: 'Digit2', label: '2', chars: ['2', '@'], shiftLabel: '@' },
        { code: 'KeyW', label: 'W', chars: ['w', 'W'] },
        { code: 'KeyS', label: 'S', chars: ['s', 'S'] },
        { code: 'KeyX', label: 'X', chars: ['x', 'X'] },
      ],
    },
    {
      finger: 'L-Middle',
      rows: [
        { code: 'Digit3', label: '3', chars: ['3', '#'], shiftLabel: '#' },
        { code: 'KeyE', label: 'E', chars: ['e', 'E'] },
        { code: 'KeyD', label: 'D', chars: ['d', 'D'] },
        { code: 'KeyC', label: 'C', chars: ['c', 'C'] },
      ],
    },
    {
      finger: 'L-Index',
      rows: [
        { code: 'Digit4', label: '4', chars: ['4', '$'], shiftLabel: '$' },
        { code: 'KeyR', label: 'R', chars: ['r', 'R'] },
        { code: 'KeyF', label: 'F', chars: ['f', 'F'], isHoming: true },
        { code: 'KeyV', label: 'V', chars: ['v', 'V'] },
      ],
    },
    {
      finger: 'L-Index',
      rows: [
        { code: 'Digit5', label: '5', chars: ['5', '%'], shiftLabel: '%' },
        { code: 'KeyT', label: 'T', chars: ['t', 'T'] },
        { code: 'KeyG', label: 'G', chars: ['g', 'G'] },
        { code: 'KeyB', label: 'B', chars: ['b', 'B'] },
      ],
    },
  ];
  leftCols.forEach((col, c) => {
    col.rows.forEach((cell, r) => {
      keys.push(
        ck(
          `ergo_L_${c}_${r}`,
          cell.code,
          cell.label,
          cell.chars,
          1.5 + c,
          r + leftStagger[c],
          r,
          col.finger,
          { shiftLabel: cell.shiftLabel, isHoming: cell.isHoming }
        )
      );
    });
  });

  // Left inner 3 keys
  keys.push(
    ck('ergo_LI_0', 'Backquote', '`', ['`', '~'], 6.5, 0.3, 0, 'L-Index', { shiftLabel: '~' })
  );
  keys.push(
    ck('ergo_LI_1', 'BracketLeft', '[', ['[', '{'], 6.5, 1.3, 1, 'L-Index', {
      h: 1.4,
      shiftLabel: '{',
    })
  );
  keys.push(
    ck('ergo_LI_2', 'Backslash', '\\', ['\\', '|'], 6.5, 2.75, 3, 'L-Index', {
      h: 1.4,
      shiftLabel: '|',
    })
  );

  // Left bottom 5 keys
  [
    { code: 'ControlLeft', label: 'Ctrl', x: 0.5, f: 'L-Pinky' as FingerId },
    { code: 'MetaLeft', label: 'Gui', x: 1.5, f: 'L-Pinky' as FingerId },
    { code: 'AltLeft', label: 'Alt', x: 2.5, f: 'L-Ring' as FingerId },
    { code: 'ArrowLeft', label: '←', x: 3.5, f: 'L-Middle' as FingerId },
    { code: 'ArrowRight', label: '→', x: 4.5, f: 'L-Index' as FingerId },
  ].forEach((b, idx) => {
    keys.push(ck(`ergo_LB_${idx}`, b.code, b.label, [], b.x, 4.3, 4, b.f));
  });

  // Left 6-key thumb cluster
  keys.push(ck('ergo_LT_0', 'Escape', 'Esc', [], 6.5, 4.4, 4, 'L-Thumb', { rotation: 16 }));
  keys.push(ck('ergo_LT_1', 'FnLeft', 'Fn', [], 7.55, 4.65, 4, 'L-Thumb', { rotation: 16 }));
  keys.push(
    ck('ergo_LT_2', 'Backspace', 'Bksp', [], 5.65, 5.2, 5, 'L-Thumb', { h: 1.6, rotation: 16 })
  );
  keys.push(
    ck('ergo_LT_3', 'Delete', 'Del', [], 6.75, 5.45, 5, 'L-Thumb', { h: 1.6, rotation: 16 })
  );
  keys.push(ck('ergo_LT_4', 'Home', 'Hm', [], 7.8, 5.65, 5, 'L-Thumb', { rotation: 16 }));
  keys.push(ck('ergo_LT_5', 'End', 'End', [], 7.5, 6.7, 5, 'L-Thumb', { rotation: 16 }));

  // Right half (starts at x = 9.5)
  const rightBase = 9.5;
  keys.push(
    ck('ergo_RI_0', 'Minus', '-', ['-', '_'], rightBase, 0.3, 0, 'R-Index', { shiftLabel: '_' })
  );
  keys.push(
    ck('ergo_RI_1', 'BracketRight', ']', [']', '}'], rightBase, 1.3, 1, 'R-Index', {
      h: 1.4,
      shiftLabel: '}',
    })
  );
  keys.push(
    ck('ergo_RI_2', 'IntlBackslash', '~', ['~'], rightBase, 2.75, 3, 'R-Index', { h: 1.4 })
  );

  const rightCols: typeof leftCols = [
    {
      finger: 'R-Index',
      rows: [
        { code: 'Digit6', label: '6', chars: ['6', '^'], shiftLabel: '^' },
        { code: 'KeyY', label: 'Y', chars: ['y', 'Y'] },
        { code: 'KeyH', label: 'H', chars: ['h', 'H'] },
        { code: 'KeyN', label: 'N', chars: ['n', 'N'] },
      ],
    },
    {
      finger: 'R-Index',
      rows: [
        { code: 'Digit7', label: '7', chars: ['7', '&'], shiftLabel: '&' },
        { code: 'KeyU', label: 'U', chars: ['u', 'U'] },
        { code: 'KeyJ', label: 'J', chars: ['j', 'J'], isHoming: true },
        { code: 'KeyM', label: 'M', chars: ['m', 'M'] },
      ],
    },
    {
      finger: 'R-Middle',
      rows: [
        { code: 'Digit8', label: '8', chars: ['8', '*'], shiftLabel: '*' },
        { code: 'KeyI', label: 'I', chars: ['i', 'I'] },
        { code: 'KeyK', label: 'K', chars: ['k', 'K'] },
        { code: 'Comma', label: ',', chars: [',', '<'], shiftLabel: '<' },
      ],
    },
    {
      finger: 'R-Ring',
      rows: [
        { code: 'Digit9', label: '9', chars: ['9', '('], shiftLabel: '(' },
        { code: 'KeyO', label: 'O', chars: ['o', 'O'] },
        { code: 'KeyL', label: 'L', chars: ['l', 'L'] },
        { code: 'Period', label: '.', chars: ['.', '>'], shiftLabel: '>' },
      ],
    },
    {
      finger: 'R-Pinky',
      rows: [
        { code: 'Digit0', label: '0', chars: ['0', ')'], shiftLabel: ')' },
        { code: 'KeyP', label: 'P', chars: ['p', 'P'] },
        { code: 'Semicolon', label: ';', chars: [';', ':'], shiftLabel: ':' },
        { code: 'Slash', label: '/', chars: ['/', '?'], shiftLabel: '?' },
      ],
    },
  ];
  rightCols.forEach((col, c) => {
    col.rows.forEach((cell, r) => {
      keys.push(
        ck(
          `ergo_R_${c}_${r}`,
          cell.code,
          cell.label,
          cell.chars,
          rightBase + 1 + c,
          r + rightStagger[c],
          r,
          col.finger,
          { shiftLabel: cell.shiftLabel, isHoming: cell.isHoming }
        )
      );
    });
  });

  // Right outer 1.5U column
  const rightOuter = [
    { code: 'Backspace', label: 'Bksp', chars: [] },
    { code: 'Backslash', label: '|', chars: ['|'] },
    { code: 'Quote', label: "'", chars: ["'", '"'], shiftLabel: '"' },
    { code: 'ShiftRight', label: 'Shift', chars: [] },
  ];
  rightOuter.forEach((cell, r) => {
    keys.push(
      ck(`ergo_RO_${r}`, cell.code, cell.label, cell.chars, rightBase + 6, r + 0.25, r, 'R-Pinky', {
        w: 1.5,
        shiftLabel: cell.shiftLabel,
      })
    );
  });

  // Right bottom 5 keys
  [
    { code: 'ArrowUp', label: '↑', x: rightBase + 2, f: 'R-Index' as FingerId },
    { code: 'ArrowDown', label: '↓', x: rightBase + 3, f: 'R-Middle' as FingerId },
    { code: 'BracketLeft', label: '[', x: rightBase + 4, f: 'R-Ring' as FingerId },
    { code: 'BracketRight', label: ']', x: rightBase + 5, f: 'R-Pinky' as FingerId },
    { code: 'ControlRight', label: 'Ctrl', x: rightBase + 6, f: 'R-Pinky' as FingerId },
  ].forEach((b, idx) => {
    keys.push(ck(`ergo_RB_${idx}`, b.code, b.label, [], b.x, 4.3, 4, b.f));
  });

  // Right 6-key thumb cluster
  keys.push(
    ck('ergo_RT_0', 'FnRight', 'Fn', [], rightBase - 1.05, 4.65, 4, 'R-Thumb', { rotation: -16 })
  );
  keys.push(
    ck('ergo_RT_1', 'AltRight', 'Alt', [], rightBase, 4.4, 4, 'R-Thumb', { rotation: -16 })
  );
  keys.push(
    ck('ergo_RT_2', 'PageUp', 'PgUp', [], rightBase - 1.3, 5.65, 5, 'R-Thumb', { rotation: -16 })
  );
  keys.push(
    ck('ergo_RT_3', 'PageDown', 'PgDn', [], rightBase - 1.0, 6.7, 5, 'R-Thumb', { rotation: -16 })
  );
  keys.push(
    ck('ergo_RT_4', 'Enter', 'Ent', ['\n'], rightBase - 0.2, 5.45, 5, 'R-Thumb', {
      h: 1.6,
      rotation: -16,
    })
  );
  keys.push(
    ck('ergo_RT_5', 'Space', 'Space', [' '], rightBase + 0.9, 5.2, 5, 'R-Thumb', {
      h: 1.6,
      rotation: -16,
    })
  );

  return keys;
}

function buildPlanck48Keys(): CustomKeyDef[] {
  const matrix: Array<
    Array<{
      code: string;
      label: string;
      chars: string[];
      finger: FingerId;
      shiftLabel?: string;
      isHoming?: boolean;
    }>
  > = [
    [
      { code: 'Tab', label: 'Tab', chars: ['\t'], finger: 'L-Pinky' },
      { code: 'KeyQ', label: 'Q', chars: ['q', 'Q'], finger: 'L-Pinky' },
      { code: 'KeyW', label: 'W', chars: ['w', 'W'], finger: 'L-Ring' },
      { code: 'KeyE', label: 'E', chars: ['e', 'E'], finger: 'L-Middle' },
      { code: 'KeyR', label: 'R', chars: ['r', 'R'], finger: 'L-Index' },
      { code: 'KeyT', label: 'T', chars: ['t', 'T'], finger: 'L-Index' },
      { code: 'KeyY', label: 'Y', chars: ['y', 'Y'], finger: 'R-Index' },
      { code: 'KeyU', label: 'U', chars: ['u', 'U'], finger: 'R-Index' },
      { code: 'KeyI', label: 'I', chars: ['i', 'I'], finger: 'R-Middle' },
      { code: 'KeyO', label: 'O', chars: ['o', 'O'], finger: 'R-Ring' },
      { code: 'KeyP', label: 'P', chars: ['p', 'P'], finger: 'R-Pinky' },
      { code: 'Backspace', label: 'Bksp', chars: [], finger: 'R-Pinky' },
    ],
    [
      { code: 'Escape', label: 'Esc', chars: [], finger: 'L-Pinky' },
      { code: 'KeyA', label: 'A', chars: ['a', 'A'], finger: 'L-Pinky' },
      { code: 'KeyS', label: 'S', chars: ['s', 'S'], finger: 'L-Ring' },
      { code: 'KeyD', label: 'D', chars: ['d', 'D'], finger: 'L-Middle' },
      { code: 'KeyF', label: 'F', chars: ['f', 'F'], finger: 'L-Index', isHoming: true },
      { code: 'KeyG', label: 'G', chars: ['g', 'G'], finger: 'L-Index' },
      { code: 'KeyH', label: 'H', chars: ['h', 'H'], finger: 'R-Index' },
      { code: 'KeyJ', label: 'J', chars: ['j', 'J'], finger: 'R-Index', isHoming: true },
      { code: 'KeyK', label: 'K', chars: ['k', 'K'], finger: 'R-Middle' },
      { code: 'KeyL', label: 'L', chars: ['l', 'L'], finger: 'R-Ring' },
      { code: 'Semicolon', label: ';', chars: [';', ':'], finger: 'R-Pinky', shiftLabel: ':' },
      { code: 'Quote', label: "'", chars: ["'", '"'], finger: 'R-Pinky', shiftLabel: '"' },
    ],
    [
      { code: 'ShiftLeft', label: 'Shift', chars: [], finger: 'L-Pinky' },
      { code: 'KeyZ', label: 'Z', chars: ['z', 'Z'], finger: 'L-Pinky' },
      { code: 'KeyX', label: 'X', chars: ['x', 'X'], finger: 'L-Ring' },
      { code: 'KeyC', label: 'C', chars: ['c', 'C'], finger: 'L-Middle' },
      { code: 'KeyV', label: 'V', chars: ['v', 'V'], finger: 'L-Index' },
      { code: 'KeyB', label: 'B', chars: ['b', 'B'], finger: 'L-Index' },
      { code: 'KeyN', label: 'N', chars: ['n', 'N'], finger: 'R-Index' },
      { code: 'KeyM', label: 'M', chars: ['m', 'M'], finger: 'R-Index' },
      { code: 'Comma', label: ',', chars: [',', '<'], finger: 'R-Middle', shiftLabel: '<' },
      { code: 'Period', label: '.', chars: ['.', '>'], finger: 'R-Ring', shiftLabel: '>' },
      { code: 'Slash', label: '/', chars: ['/', '?'], finger: 'R-Pinky', shiftLabel: '?' },
      { code: 'Enter', label: 'Enter', chars: ['\n'], finger: 'R-Pinky' },
    ],
    [
      { code: 'ControlLeft', label: 'Ctrl', chars: [], finger: 'L-Pinky' },
      { code: 'AltLeft', label: 'Alt', chars: [], finger: 'L-Pinky' },
      { code: 'MetaLeft', label: 'Gui', chars: [], finger: 'L-Ring' },
      { code: 'FnLeft', label: 'Lwr', chars: [], finger: 'L-Thumb' },
      { code: 'SpaceLeft', label: 'Spc', chars: [' '], finger: 'L-Thumb' },
      { code: 'Space', label: 'Space', chars: [' '], finger: 'R-Thumb' },
      { code: 'FnRight', label: 'Rse', chars: [], finger: 'R-Thumb' },
      { code: 'ArrowLeft', label: '←', chars: [], finger: 'R-Index' },
      { code: 'ArrowDown', label: '↓', chars: [], finger: 'R-Middle' },
      { code: 'ArrowUp', label: '↑', chars: [], finger: 'R-Ring' },
      { code: 'ArrowRight', label: '→', chars: [], finger: 'R-Pinky' },
      { code: 'ShiftRight', label: 'Shift', chars: [], finger: 'R-Pinky' },
    ],
  ];

  const keys: CustomKeyDef[] = [];
  matrix.forEach((rowItems, rIdx) => {
    rowItems.forEach((cell, cIdx) => {
      keys.push(
        ck(
          `planck_${rIdx}_${cIdx}`,
          cell.code,
          cell.label,
          cell.chars,
          cIdx,
          rIdx,
          rIdx,
          cell.finger,
          {
            shiftLabel: cell.shiftLabel,
            isHoming: cell.isHoming,
          }
        )
      );
    });
  });
  return keys;
}

export type SplitPresetId =
  'SPLIT_CORNE_42' | 'SPLIT_SOFLE_58' | 'SPLIT_ERGODOX_76' | 'ORTHO_PLANCK_48';

export const SPLIT_PRESET_LAYOUTS: Record<SplitPresetId, CustomKeyboardLayout> = {
  SPLIT_CORNE_42: {
    id: 'SPLIT_CORNE_42',
    name: 'Corne 42 (split)',
    source: 'preset',
    isSplit: true,
    keys: buildCorne42Keys(),
    createdAt: 0,
    updatedAt: 0,
  },
  SPLIT_SOFLE_58: {
    id: 'SPLIT_SOFLE_58',
    name: 'Sofle 58 (split)',
    source: 'preset',
    isSplit: true,
    keys: buildSofle58Keys(),
    createdAt: 0,
    updatedAt: 0,
  },
  SPLIT_ERGODOX_76: {
    id: 'SPLIT_ERGODOX_76',
    name: 'ErgoDox 76 (split)',
    source: 'preset',
    isSplit: true,
    keys: buildErgodox76Keys(),
    createdAt: 0,
    updatedAt: 0,
  },
  ORTHO_PLANCK_48: {
    id: 'ORTHO_PLANCK_48',
    name: 'Planck 48 (ortho)',
    source: 'preset',
    isSplit: false,
    keys: buildPlanck48Keys(),
    createdAt: 0,
    updatedAt: 0,
  },
};

export function cloneCustomKeys(keys: CustomKeyDef[]): CustomKeyDef[] {
  return keys.map((k) => ({ ...k, chars: [...k.chars] }));
}

export function getEditorTemplateKeys(
  template: 'corne' | 'sofle' | 'ergodox' | 'planck' | 'blank'
): { keys: CustomKeyDef[]; isSplit: boolean; name: string } {
  if (template === 'corne') {
    return {
      keys: cloneCustomKeys(SPLIT_PRESET_LAYOUTS.SPLIT_CORNE_42.keys),
      isSplit: true,
      name: 'Custom Corne',
    };
  }
  if (template === 'sofle') {
    return {
      keys: cloneCustomKeys(SPLIT_PRESET_LAYOUTS.SPLIT_SOFLE_58.keys),
      isSplit: true,
      name: 'Custom Sofle',
    };
  }
  if (template === 'ergodox') {
    return {
      keys: cloneCustomKeys(SPLIT_PRESET_LAYOUTS.SPLIT_ERGODOX_76.keys),
      isSplit: true,
      name: 'Custom ErgoDox',
    };
  }
  if (template === 'planck') {
    return {
      keys: cloneCustomKeys(SPLIT_PRESET_LAYOUTS.ORTHO_PLANCK_48.keys),
      isSplit: false,
      name: 'Custom Ortho',
    };
  }
  return {
    keys: [
      ck('blank_1', 'KeyF', 'F', ['f', 'F'], 2, 1, 1, 'L-Index', { isHoming: true }),
      ck('blank_2', 'KeyJ', 'J', ['j', 'J'], 5, 1, 1, 'R-Index', { isHoming: true }),
      ck('blank_3', 'Space', 'Space', [' '], 3, 2.5, 2, 'R-Thumb', { w: 2 }),
    ],
    isSplit: false,
    name: 'Custom layout',
  };
}

export function standardKeysToCustomKeys(
  keys: KeyDef[],
  scale: LayoutScale = { cols: 15, rows: 5 }
): CustomKeyDef[] {
  return keys.map((k, idx) => ({
    id: k.id ?? `std_${k.code}_${idx}`,
    code: k.code,
    label: k.label,
    shiftLabel: k.shiftLabel,
    chars: [...k.chars],
    x: Number((k.x * scale.cols).toFixed(3)),
    y: Number((k.y * scale.rows).toFixed(3)),
    w: Number((k.w * scale.cols).toFixed(3)),
    h: Number((k.h * scale.rows).toFixed(3)),
    rotation: k.rotation,
    finger: k.finger,
    row: k.row,
    isHoming: k.isHoming ?? (k.code === 'KeyF' || k.code === 'KeyJ'),
  }));
}

function getKeyRotatedBoundsU(k: CustomKeyDef): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
  if (!k.rotation || Math.abs(k.rotation) < 0.01) {
    return { minX: k.x, maxX: k.x + k.w, minY: k.y, maxY: k.y + k.h };
  }
  const rad = (k.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const cx = k.x + k.w / 2;
  const cy = k.y + k.h / 2;
  const hw = k.w / 2;
  const hh = k.h / 2;
  const corners = [
    { dx: -hw, dy: -hh },
    { dx: hw, dy: -hh },
    { dx: hw, dy: hh },
    { dx: -hw, dy: hh },
  ];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const c of corners) {
    const px = cx + c.dx * cos - c.dy * sin;
    const py = cy + c.dx * sin + c.dy * cos;
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  return { minX, maxX, minY, maxY };
}

export function normalizeCustomKeys(rawKeys: CustomKeyDef[]): {
  keys: KeyDef[];
  scale: LayoutScale;
} {
  if (rawKeys.length === 0) {
    return { keys: [], scale: { cols: 15, rows: 5 } };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let hasRotation = false;

  for (const k of rawKeys) {
    if (k.rotation && Math.abs(k.rotation) > 0.01) hasRotation = true;
    const b = getKeyRotatedBoundsU(k);
    if (b.minX < minX) minX = b.minX;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxY > maxY) maxY = b.maxY;
  }

  const pad = hasRotation ? 0.12 : 0;
  minX -= pad;
  maxX += pad;
  minY -= pad;
  maxY += pad;

  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);

  const keys: KeyDef[] = rawKeys.map((k) => ({
    id: k.id,
    code: k.code,
    label: k.label,
    shiftLabel: k.shiftLabel,
    chars: k.chars,
    x: (k.x - minX) / spanX,
    y: (k.y - minY) / spanY,
    w: k.w / spanX,
    h: k.h / spanY,
    rotation: k.rotation,
    finger: k.finger,
    row: k.row,
    isHoming: k.isHoming,
  }));

  return {
    keys,
    scale: { cols: spanX, rows: spanY },
  };
}

export function getRotatedKeyCorners(key: KeyDef, scale: LayoutScale): Point2D[] {
  const xU = key.x * scale.cols;
  const yU = key.y * scale.rows;
  const wU = key.w * scale.cols;
  const hU = key.h * scale.rows;
  if (!key.rotation || Math.abs(key.rotation) < 0.01) {
    return [
      { x: key.x, y: key.y },
      { x: key.x + key.w, y: key.y },
      { x: key.x + key.w, y: key.y + key.h },
      { x: key.x, y: key.y + key.h },
    ];
  }

  const cxU = xU + wU / 2;
  const cyU = yU + hU / 2;
  const rad = (key.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const hw = wU / 2;
  const hh = hU / 2;

  return [
    { dx: -hw, dy: -hh },
    { dx: hw, dy: -hh },
    { dx: hw, dy: hh },
    { dx: -hw, dy: hh },
  ].map(({ dx, dy }) => ({
    x: (cxU + dx * cos - dy * sin) / scale.cols,
    y: (cyU + dx * sin + dy * cos) / scale.rows,
  }));
}

export function detectSplitGapCenter(keys: CustomKeyDef[]): { isSplit: boolean; splitX: number } {
  if (keys.length < 4) return { isSplit: false, splitX: 0 };

  let minX = Infinity;
  let maxX = -Infinity;
  for (const k of keys) {
    if (k.x < minX) minX = k.x;
    if (k.x + k.w > maxX) maxX = k.x + k.w;
  }
  const totalW = maxX - minX;
  const midFallback = minX + totalW / 2;

  // Sweep candidate split lines across center region [0.3, 0.7] to find a clean gap
  const intervals = keys.map((k) => ({ s: k.x, e: k.x + k.w })).sort((a, b) => a.s - b.s);

  const merged: Array<{ s: number; e: number }> = [];
  for (const iv of intervals) {
    const last = merged[merged.length - 1];
    if (!last || iv.s > last.e + 0.05) {
      merged.push({ ...iv });
    } else {
      last.e = Math.max(last.e, iv.e);
    }
  }

  let bestGap = 0;
  let bestMid = midFallback;
  for (let i = 1; i < merged.length; i++) {
    const gap = merged[i].s - merged[i - 1].e;
    const gapMid = (merged[i - 1].e + merged[i].s) / 2;
    const relMid = (gapMid - minX) / Math.max(1, totalW);
    if (relMid >= 0.28 && relMid <= 0.72 && gap > bestGap) {
      bestGap = gap;
      bestMid = gapMid;
    }
  }

  return {
    isSplit: bestGap >= 1.1,
    splitX: bestMid,
  };
}

export function assignFingersByGeometry(
  keys: CustomKeyDef[],
  isSplitHint?: boolean
): CustomKeyDef[] {
  if (keys.length === 0) return keys;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const k of keys) {
    const cx = k.x + k.w / 2;
    const cy = k.y + k.h / 2;
    if (cx < minX) minX = cx;
    if (cx > maxX) maxX = cx;
    if (cy < minY) minY = cy;
    if (cy > maxY) maxY = cy;
  }

  const hasThumbRow = maxY - minY >= 2.2;
  const gapInfo = detectSplitGapCenter(keys);
  const splitX = gapInfo.isSplit || isSplitHint ? gapInfo.splitX : (minX + maxX) / 2;

  const isThumbCandidate = (k: CustomKeyDef) => {
    const cy = k.y + k.h / 2;
    const isBottomBand = hasThumbRow && cy >= maxY - 1.15;
    const isWideSpace = k.code === 'Space' || k.code === 'SpaceLeft' || k.w >= 2.25;
    const isAngledThumb = Math.abs(k.rotation ?? 0) >= 8 && isBottomBand;
    return isWideSpace || isAngledThumb;
  };

  const leftAll = keys.filter((k) => k.x + k.w / 2 <= splitX);
  const rightAll = keys.filter((k) => k.x + k.w / 2 > splitX);

  const leftMain = leftAll.filter((k) => !isThumbCandidate(k));
  const rightMain = rightAll.filter((k) => !isThumbCandidate(k));
  const leftRef = leftMain.length > 0 ? leftMain : leftAll;
  const rightRef = rightMain.length > 0 ? rightMain : rightAll;

  const leftMinX = leftRef.reduce((acc, k) => Math.min(acc, k.x + k.w / 2), Infinity);
  const leftMaxX = leftRef.reduce((acc, k) => Math.max(acc, k.x + k.w / 2), -Infinity);
  const leftSpan = Math.max(1, Number.isFinite(leftMaxX - leftMinX) ? leftMaxX - leftMinX : 1);

  const rightMinX = rightRef.reduce((acc, k) => Math.min(acc, k.x + k.w / 2), Infinity);
  const rightMaxX = rightRef.reduce((acc, k) => Math.max(acc, k.x + k.w / 2), -Infinity);
  const rightSpan = Math.max(1, Number.isFinite(rightMaxX - rightMinX) ? rightMaxX - rightMinX : 1);

  return keys.map((k) => {
    const cx = k.x + k.w / 2;
    const cy = k.y + k.h / 2;
    const isLeft = cx <= splitX;
    const isBottomBand = hasThumbRow && cy >= maxY - 1.15;
    const isInnerBottom =
      isBottomBand &&
      (isLeft
        ? cx >= leftMaxX - Math.min(2.6, leftSpan * 0.45)
        : cx <= rightMinX + Math.min(2.6, rightSpan * 0.45));

    if (isThumbCandidate(k) || isInnerBottom) {
      return { ...k, finger: isLeft ? 'L-Thumb' : 'R-Thumb' };
    }

    if (isLeft) {
      const t = (cx - leftMinX) / leftSpan;
      let finger: FingerId = 'L-Index';
      if (t < 0.34) finger = 'L-Pinky';
      else if (t < 0.52) finger = 'L-Ring';
      else if (t < 0.7) finger = 'L-Middle';
      return { ...k, finger };
    }

    const t = (cx - rightMinX) / rightSpan;
    let finger: FingerId = 'R-Index';
    if (t >= 0.66) finger = 'R-Pinky';
    else if (t >= 0.48) finger = 'R-Ring';
    else if (t >= 0.3) finger = 'R-Middle';
    return { ...k, finger };
  });
}

const VALID_SOURCES = new Set<CustomLayoutSource>([
  'preset',
  'editor',
  'via',
  'vial',
  'zmk',
  'kle',
  'scan',
]);

export function validateCustomLayout(raw: unknown): CustomKeyboardLayout | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<CustomKeyboardLayout>;
  if (
    typeof obj.id !== 'string' ||
    !obj.id.trim() ||
    typeof obj.name !== 'string' ||
    !obj.name.trim()
  ) {
    return null;
  }
  if (!Array.isArray(obj.keys) || obj.keys.length === 0) return null;

  const validKeys: CustomKeyDef[] = [];
  for (let i = 0; i < obj.keys.length; i++) {
    const k = obj.keys[i] as Partial<CustomKeyDef> | undefined;
    if (
      !k ||
      typeof k.code !== 'string' ||
      typeof k.label !== 'string' ||
      typeof k.x !== 'number' ||
      !Number.isFinite(k.x) ||
      typeof k.y !== 'number' ||
      !Number.isFinite(k.y) ||
      typeof k.w !== 'number' ||
      !Number.isFinite(k.w) ||
      k.w <= 0 ||
      typeof k.h !== 'number' ||
      !Number.isFinite(k.h) ||
      k.h <= 0
    ) {
      continue;
    }
    const finger = k.finger && FINGERS_SET.has(k.finger) ? k.finger : 'L-Index';
    const chars = Array.isArray(k.chars)
      ? k.chars.filter((c): c is string => typeof c === 'string')
      : [];
    validKeys.push({
      id: typeof k.id === 'string' && k.id ? k.id : `${obj.id}_${i}`,
      code: k.code,
      label: k.label,
      shiftLabel: typeof k.shiftLabel === 'string' ? k.shiftLabel : undefined,
      chars,
      x: k.x,
      y: k.y,
      w: k.w,
      h: k.h,
      rotation:
        typeof k.rotation === 'number' && Number.isFinite(k.rotation) ? k.rotation : undefined,
      finger,
      row: typeof k.row === 'number' && Number.isFinite(k.row) ? k.row : Math.round(k.y),
      isHoming: Boolean(k.isHoming),
    });
  }

  if (validKeys.length === 0) return null;
  const now = Date.now();
  return {
    id: obj.id.trim(),
    name: obj.name.trim(),
    source: obj.source && VALID_SOURCES.has(obj.source) ? obj.source : 'editor',
    isSplit: Boolean(obj.isSplit),
    keys: validKeys,
    createdAt:
      typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) ? obj.createdAt : now,
    updatedAt:
      typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : now,
  };
}
