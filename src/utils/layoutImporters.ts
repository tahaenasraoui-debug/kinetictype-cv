import type { CustomKeyDef, CustomKeyboardLayout } from '../types';
import {
  SPLIT_PRESET_LAYOUTS,
  assignFingersByGeometry,
  cloneCustomKeys,
  detectSplitGapCenter,
  validateCustomLayout,
} from './customLayouts';

export type DetectedImportFormat = 'via' | 'vial' | 'zmk' | 'kle' | 'info_json' | 'kinetictype';

export type LayoutImportResult =
  | {
      ok: true;
      layout: Omit<CustomKeyboardLayout, 'id' | 'createdAt' | 'updatedAt'>;
      detectedFormat: DetectedImportFormat;
      warnings: string[];
    }
  | { ok: false; error: string };

interface ResolvedKey {
  code: string;
  label: string;
  shiftLabel?: string;
  chars: string[];
  isTransparent?: boolean;
  isNone?: boolean;
}

const KEYCODE_TABLE: Record<string, ResolvedKey> = {
  // Navigation / whitespace / modifiers
  SPC: { code: 'Space', label: 'Space', chars: [' '] },
  SPACE: { code: 'Space', label: 'Space', chars: [' '] },
  BSPC: { code: 'Backspace', label: 'Bksp', chars: [] },
  BACKSPACE: { code: 'Backspace', label: 'Bksp', chars: [] },
  ENT: { code: 'Enter', label: 'Enter', chars: ['\n'] },
  ENTER: { code: 'Enter', label: 'Enter', chars: ['\n'] },
  RET: { code: 'Enter', label: 'Enter', chars: ['\n'] },
  RETURN: { code: 'Enter', label: 'Enter', chars: ['\n'] },
  TAB: { code: 'Tab', label: 'Tab', chars: ['\t'] },
  ESC: { code: 'Escape', label: 'Esc', chars: [] },
  ESCAPE: { code: 'Escape', label: 'Esc', chars: [] },
  DEL: { code: 'Delete', label: 'Del', chars: [] },
  DELETE: { code: 'Delete', label: 'Del', chars: [] },
  CAPS: { code: 'CapsLock', label: 'Caps', chars: [] },
  CAPSLOCK: { code: 'CapsLock', label: 'Caps', chars: [] },
  LSFT: { code: 'ShiftLeft', label: 'Shift', chars: [] },
  LSHIFT: { code: 'ShiftLeft', label: 'Shift', chars: [] },
  LSHFT: { code: 'ShiftLeft', label: 'Shift', chars: [] },
  RSFT: { code: 'ShiftRight', label: 'Shift', chars: [] },
  RSHIFT: { code: 'ShiftRight', label: 'Shift', chars: [] },
  RSHFT: { code: 'ShiftRight', label: 'Shift', chars: [] },
  LCTL: { code: 'ControlLeft', label: 'Ctrl', chars: [] },
  LCTRL: { code: 'ControlLeft', label: 'Ctrl', chars: [] },
  RCTL: { code: 'ControlRight', label: 'Ctrl', chars: [] },
  RCTRL: { code: 'ControlRight', label: 'Ctrl', chars: [] },
  LALT: { code: 'AltLeft', label: 'Alt', chars: [] },
  RALT: { code: 'AltRight', label: 'Alt', chars: [] },
  ALGR: { code: 'AltRight', label: 'AltGr', chars: [] },
  LGUI: { code: 'MetaLeft', label: 'Gui', chars: [] },
  LCMD: { code: 'MetaLeft', label: 'Cmd', chars: [] },
  LWIN: { code: 'MetaLeft', label: 'Win', chars: [] },
  RGUI: { code: 'MetaRight', label: 'Gui', chars: [] },
  RCMD: { code: 'MetaRight', label: 'Cmd', chars: [] },
  RWIN: { code: 'MetaRight', label: 'Win', chars: [] },
  LEFT: { code: 'ArrowLeft', label: '←', chars: [] },
  RIGHT: { code: 'ArrowRight', label: '→', chars: [] },
  UP: { code: 'ArrowUp', label: '↑', chars: [] },
  DOWN: { code: 'ArrowDown', label: '↓', chars: [] },
  HOME: { code: 'Home', label: 'Home', chars: [] },
  END: { code: 'End', label: 'End', chars: [] },
  PGUP: { code: 'PageUp', label: 'PgUp', chars: [] },
  PG_UP: { code: 'PageUp', label: 'PgUp', chars: [] },
  PGDN: { code: 'PageDown', label: 'PgDn', chars: [] },
  PG_DN: { code: 'PageDown', label: 'PgDn', chars: [] },
  TRNS: { code: 'FnTrans', label: '▽', chars: [], isTransparent: true },
  TRANS: { code: 'FnTrans', label: '▽', chars: [], isTransparent: true },
  NO: { code: 'FnNone', label: '—', chars: [], isNone: true },
  NONE: { code: 'FnNone', label: '—', chars: [], isNone: true },

  // Punctuation & symbols
  MINS: { code: 'Minus', label: '-', shiftLabel: '_', chars: ['-', '_'] },
  MINUS: { code: 'Minus', label: '-', shiftLabel: '_', chars: ['-', '_'] },
  EQL: { code: 'Equal', label: '=', shiftLabel: '+', chars: ['=', '+'] },
  EQUAL: { code: 'Equal', label: '=', shiftLabel: '+', chars: ['=', '+'] },
  LBRC: { code: 'BracketLeft', label: '[', shiftLabel: '{', chars: ['[', '{'] },
  LBKT: { code: 'BracketLeft', label: '[', shiftLabel: '{', chars: ['[', '{'] },
  RBRC: { code: 'BracketRight', label: ']', shiftLabel: '}', chars: [']', '}'] },
  RBKT: { code: 'BracketRight', label: ']', shiftLabel: '}', chars: [']', '}'] },
  BSLS: { code: 'Backslash', label: '\\', shiftLabel: '|', chars: ['\\', '|'] },
  BSLH: { code: 'Backslash', label: '\\', shiftLabel: '|', chars: ['\\', '|'] },
  BACKSLASH: { code: 'Backslash', label: '\\', shiftLabel: '|', chars: ['\\', '|'] },
  SCLN: { code: 'Semicolon', label: ';', shiftLabel: ':', chars: [';', ':'] },
  SEMI: { code: 'Semicolon', label: ';', shiftLabel: ':', chars: [';', ':'] },
  SEMICOLON: { code: 'Semicolon', label: ';', shiftLabel: ':', chars: [';', ':'] },
  QUOT: { code: 'Quote', label: "'", shiftLabel: '"', chars: ["'", '"'] },
  SQT: { code: 'Quote', label: "'", shiftLabel: '"', chars: ["'", '"'] },
  APOS: { code: 'Quote', label: "'", shiftLabel: '"', chars: ["'", '"'] },
  SINGLE_QUOTE: { code: 'Quote', label: "'", shiftLabel: '"', chars: ["'", '"'] },
  GRV: { code: 'Backquote', label: '`', shiftLabel: '~', chars: ['`', '~'] },
  GRAVE: { code: 'Backquote', label: '`', shiftLabel: '~', chars: ['`', '~'] },
  COMM: { code: 'Comma', label: ',', shiftLabel: '<', chars: [',', '<'] },
  COMMA: { code: 'Comma', label: ',', shiftLabel: '<', chars: [',', '<'] },
  DOT: { code: 'Period', label: '.', shiftLabel: '>', chars: ['.', '>'] },
  PERIOD: { code: 'Period', label: '.', shiftLabel: '>', chars: ['.', '>'] },
  SLSH: { code: 'Slash', label: '/', shiftLabel: '?', chars: ['/', '?'] },
  FSLH: { code: 'Slash', label: '/', shiftLabel: '?', chars: ['/', '?'] },
  SLASH: { code: 'Slash', label: '/', shiftLabel: '?', chars: ['/', '?'] },
  NUBS: { code: 'IntlBackslash', label: '<', shiftLabel: '>', chars: ['<', '>'] },
  NON_US_BSLH: { code: 'IntlBackslash', label: '<', shiftLabel: '>', chars: ['<', '>'] },

  // Shifted symbols
  EXLM: { code: 'Digit1', label: '!', chars: ['!'] },
  EXCL: { code: 'Digit1', label: '!', chars: ['!'] },
  AT: { code: 'Digit2', label: '@', chars: ['@'] },
  HASH: { code: 'Digit3', label: '#', chars: ['#'] },
  DLR: { code: 'Digit4', label: '$', chars: ['$'] },
  DLLR: { code: 'Digit4', label: '$', chars: ['$'] },
  PERC: { code: 'Digit5', label: '%', chars: ['%'] },
  PRCNT: { code: 'Digit5', label: '%', chars: ['%'] },
  CIRC: { code: 'Digit6', label: '^', chars: ['^'] },
  CARET: { code: 'Digit6', label: '^', chars: ['^'] },
  AMPR: { code: 'Digit7', label: '&', chars: ['&'] },
  AMPS: { code: 'Digit7', label: '&', chars: ['&'] },
  ASTR: { code: 'Digit8', label: '*', chars: ['*'] },
  STAR: { code: 'Digit8', label: '*', chars: ['*'] },
  ASTRK: { code: 'Digit8', label: '*', chars: ['*'] },
  LPRN: { code: 'Digit9', label: '(', chars: ['('] },
  LPAR: { code: 'Digit9', label: '(', chars: ['('] },
  RPRN: { code: 'Digit0', label: ')', chars: [')'] },
  RPAR: { code: 'Digit0', label: ')', chars: [')'] },
  UNDS: { code: 'Minus', label: '_', chars: ['_'] },
  UNDER: { code: 'Minus', label: '_', chars: ['_'] },
  PLUS: { code: 'Equal', label: '+', chars: ['+'] },
  LCBR: { code: 'BracketLeft', label: '{', chars: ['{'] },
  RCBR: { code: 'BracketRight', label: '}', chars: ['}'] },
  PIPE: { code: 'Backslash', label: '|', chars: ['|'] },
  COLN: { code: 'Semicolon', label: ':', chars: [':'] },
  COLON: { code: 'Semicolon', label: ':', chars: [':'] },
  DQUO: { code: 'Quote', label: '"', chars: ['"'] },
  DQT: { code: 'Quote', label: '"', chars: ['"'] },
  TILD: { code: 'Backquote', label: '~', chars: ['~'] },
  TILDE: { code: 'Backquote', label: '~', chars: ['~'] },
  LABK: { code: 'Comma', label: '<', chars: ['<'] },
  LT_SYM: { code: 'Comma', label: '<', chars: ['<'] },
  RABK: { code: 'Period', label: '>', chars: ['>'] },
  GT_SYM: { code: 'Period', label: '>', chars: ['>'] },
  QUES: { code: 'Slash', label: '?', chars: ['?'] },
  QMARK: { code: 'Slash', label: '?', chars: ['?'] },
};

const DIGIT_SHIFT = [')', '!', '@', '#', '$', '%', '^', '&', '*', '('];

function splitTopLevelArgs(argsStr: string): string[] {
  const args: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < argsStr.length; i++) {
    const ch = argsStr[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) {
      args.push(argsStr.slice(start, i).trim());
      start = i + 1;
    }
  }
  args.push(argsStr.slice(start).trim());
  return args.filter(Boolean);
}

export function resolveKeycode(rawInput: string): ResolvedKey {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { code: 'FnEmpty', label: '', chars: [], isTransparent: true };
  }

  // Handle wrapped QMK/Vial macros like LT(1, KC_SPC), MT(MOD_LSFT, KC_A), LCTL_T(KC_F), S(KC_1)
  const fnMatch = /^([A-Za-z0-9_]+)\((.+)\)$/.exec(trimmed);
  if (fnMatch) {
    const wrapper = fnMatch[1].toUpperCase();
    const args = splitTopLevelArgs(fnMatch[2]);
    if (
      (wrapper === 'MT' || wrapper === 'LT' || wrapper === 'LM' || wrapper === 'SH_T') &&
      args.length >= 2
    ) {
      return resolveKeycode(args[args.length - 1]);
    }
    if (
      wrapper.endsWith('_T') ||
      wrapper === 'S' ||
      wrapper === 'LSFT' ||
      wrapper === 'RSFT' ||
      wrapper === 'LCTL' ||
      wrapper === 'RCTL' ||
      wrapper === 'LALT' ||
      wrapper === 'RALT' ||
      wrapper === 'ALGR' ||
      wrapper === 'LGUI' ||
      wrapper === 'RGUI'
    ) {
      const inner = resolveKeycode(args[args.length - 1]);
      if ((wrapper === 'S' || wrapper === 'LSFT' || wrapper === 'RSFT') && inner.shiftLabel) {
        return {
          code: inner.code,
          label: inner.shiftLabel,
          chars: [inner.shiftLabel],
        };
      }
      return inner;
    }
    if (
      wrapper === 'MO' ||
      wrapper === 'TO' ||
      wrapper === 'TG' ||
      wrapper === 'DF' ||
      wrapper === 'OSL' ||
      wrapper === 'TT'
    ) {
      const layerNum = args[0] ?? '';
      return { code: `Fn${layerNum}`, label: `L${layerNum}`, chars: [] };
    }
  }

  // Strip KC_ / NUMBER_ prefix
  let norm = trimmed.toUpperCase();
  if (norm === 'LT') norm = 'LT_SYM';
  if (norm === 'GT') norm = 'GT_SYM';
  if (norm.startsWith('KC_')) {
    norm = norm.slice(3);
  } else if (norm.startsWith('NUMBER_')) {
    norm = norm.slice(7);
  }

  if (KEYCODE_TABLE[norm]) {
    return KEYCODE_TABLE[norm];
  }

  // Single letter A..Z
  if (/^[A-Z]$/.test(norm)) {
    const lower = norm.toLowerCase();
    return { code: `Key${norm}`, label: norm, chars: [lower, norm] };
  }

  // Digits N0..N9 (ZMK) or 0..9
  const digitMatch = /^N?([0-9])$/.exec(norm);
  if (digitMatch) {
    const d = digitMatch[1];
    const shift = DIGIT_SHIFT[Number(d)];
    return { code: `Digit${d}`, label: d, shiftLabel: shift, chars: [d, shift] };
  }

  // Function keys F1..F24
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(norm)) {
    return { code: norm, label: norm, chars: [] };
  }

  // Compact readable fallback label
  const short = norm.length > 5 ? norm.slice(0, 5) : norm;
  return { code: `Key_${norm}`, label: short, chars: [] };
}

function resolvePlainLabel(rawLabel: string): ResolvedKey {
  const clean = rawLabel.trim();
  if (!clean) return { code: 'Space', label: '', chars: [] };
  if (/^\d+,\d+$/.test(clean)) {
    return { code: `Mat_${clean}`, label: clean, chars: [] };
  }
  if (clean.length === 1) {
    const up = clean.toUpperCase();
    const lo = clean.toLowerCase();
    if (/^[A-Z]$/.test(up)) {
      return { code: `Key${up}`, label: up, chars: [lo, up] };
    }
    if (/^[0-9]$/.test(clean)) {
      const shift = DIGIT_SHIFT[Number(clean)];
      return { code: `Digit${clean}`, label: clean, shiftLabel: shift, chars: [clean, shift] };
    }
    const symMatch = Object.values(KEYCODE_TABLE).find((k) => k.label === clean);
    if (symMatch) return symMatch;
    return { code: `Char_${clean.charCodeAt(0)}`, label: clean, chars: [clean] };
  }

  const lower = clean.toLowerCase();
  if (lower.includes('shift') || lower === 'shft') return KEYCODE_TABLE.LSFT;
  if (lower.includes('space') || lower === 'spc') return KEYCODE_TABLE.SPC;
  if (lower.includes('back') || lower === 'bksp' || lower === 'bs') return KEYCODE_TABLE.BSPC;
  if (lower.includes('enter') || lower === 'return' || lower === 'ret' || lower === 'ent') {
    return KEYCODE_TABLE.ENT;
  }
  if (lower === 'tab') return KEYCODE_TABLE.TAB;
  if (lower.startsWith('esc')) return KEYCODE_TABLE.ESC;
  if (lower.includes('ctrl') || lower.includes('control')) return KEYCODE_TABLE.LCTL;
  if (lower.includes('alt') || lower === 'opt') return KEYCODE_TABLE.LALT;
  if (
    lower.includes('win') ||
    lower.includes('cmd') ||
    lower.includes('gui') ||
    lower === 'super'
  ) {
    return KEYCODE_TABLE.LGUI;
  }
  if (lower.includes('caps')) return KEYCODE_TABLE.CAPS;
  if (lower === 'del' || lower === 'delete') return KEYCODE_TABLE.DEL;

  return resolveKeycode(clean);
}

interface KleState {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  rx: number;
  ry: number;
}

export function parseKleRows(rows: unknown[]): CustomKeyDef[] {
  const keys: CustomKeyDef[] = [];
  const state: KleState = { x: 0, y: 0, w: 1, h: 1, r: 0, rx: 0, ry: 0 };
  let keyCounter = 0;

  for (const row of rows) {
    if (!Array.isArray(row)) continue;

    let pendingW = 1;
    let pendingH = 1;

    for (const item of row) {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const obj = item as Record<string, unknown>;
        if (typeof obj.rx === 'number' && Number.isFinite(obj.rx)) {
          state.rx = obj.rx;
          state.x = state.rx;
          state.y = state.ry;
        }
        if (typeof obj.ry === 'number' && Number.isFinite(obj.ry)) {
          state.ry = obj.ry;
          state.y = state.ry;
        }
        if (typeof obj.r === 'number' && Number.isFinite(obj.r)) {
          state.r = obj.r;
        }
        if (typeof obj.x === 'number' && Number.isFinite(obj.x)) {
          state.x += obj.x;
        }
        if (typeof obj.y === 'number' && Number.isFinite(obj.y)) {
          state.y += obj.y;
        }
        if (typeof obj.w === 'number' && Number.isFinite(obj.w) && obj.w > 0) {
          pendingW = obj.w;
        }
        if (typeof obj.h === 'number' && Number.isFinite(obj.h) && obj.h > 0) {
          pendingH = obj.h;
        }
        continue;
      }

      if (typeof item === 'string') {
        const lines = item.split('\n');
        // VIA optional layout convention puts "opt,choice" in legend 3/4/5+; skip non-default choices
        const optionTag = lines.find((l, idx) => idx > 0 && /^\d+,\d+$/.test(l.trim()));
        if (optionTag) {
          const [, choiceStr] = optionTag.trim().split(',');
          if (choiceStr !== '0') {
            state.x += pendingW;
            pendingW = 1;
            pendingH = 1;
            continue;
          }
        }

        // Choose most informative legend: KLE puts top-left at index 0, bottom/center elsewhere
        const primary = lines[0]?.trim() ?? '';
        const secondary =
          lines
            .slice(1)
            .map((l) => l.trim())
            .find((l) => l && !/^\d+,\d+$/.test(l)) ?? '';
        const isMatrixOnly = /^\d+,\d+$/.test(primary);
        const legend = !isMatrixOnly && primary ? primary : secondary || primary;
        const resolved = resolvePlainLabel(legend);

        // Dual legend e.g. "!\n1" in standard KLE
        let finalResolved = resolved;
        if (
          !isMatrixOnly &&
          primary &&
          lines[4] &&
          lines[4].trim() &&
          lines[4].trim().length === 1
        ) {
          const baseChar = lines[4].trim();
          const resBase = resolvePlainLabel(baseChar);
          if (primary.length === 1 && primary !== baseChar) {
            finalResolved = {
              code: resBase.code,
              label: resBase.label,
              shiftLabel: primary,
              chars: [baseChar, primary],
            };
          }
        }

        let x = state.x;
        let y = state.y;
        if (Math.abs(state.r) > 0.01) {
          const rad = (state.r * Math.PI) / 180;
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);
          const cx = state.x + pendingW / 2 - state.rx;
          const cy = state.y + pendingH / 2 - state.ry;
          const rotCx = state.rx + cx * cos - cy * sin;
          const rotCy = state.ry + cx * sin + cy * cos;
          x = rotCx - pendingW / 2;
          y = rotCy - pendingH / 2;
        }

        keys.push({
          id: `kle_${keyCounter++}`,
          code: finalResolved.code,
          label: finalResolved.label,
          shiftLabel: finalResolved.shiftLabel,
          chars: finalResolved.chars,
          x: Number(x.toFixed(3)),
          y: Number(y.toFixed(3)),
          w: Number(pendingW.toFixed(3)),
          h: Number(pendingH.toFixed(3)),
          rotation: Math.abs(state.r) > 0.01 ? Number(state.r.toFixed(1)) : undefined,
          finger: 'L-Index',
          row: Math.max(0, Math.round(y)),
          isHoming: finalResolved.code === 'KeyF' || finalResolved.code === 'KeyJ',
        });

        state.x += pendingW;
        pendingW = 1;
        pendingH = 1;
      }
    }

    state.y += 1;
    state.x = state.rx;
  }

  return keys;
}

function mapBindingsOntoTemplate(
  resolvedKeys: ResolvedKey[],
  templateKeys: CustomKeyDef[]
): CustomKeyDef[] {
  const cloned = cloneCustomKeys(templateKeys);
  return cloned.map((k, idx) => {
    const r = resolvedKeys[idx];
    if (!r) return k;
    return {
      ...k,
      code: r.code,
      label: r.label,
      shiftLabel: r.shiftLabel,
      chars: r.chars,
      isHoming: r.code === 'KeyF' || r.code === 'KeyJ',
    };
  });
}

function buildGridFromResolvedRows(
  rows: Array<
    Array<{ key: ResolvedKey; x?: number; y?: number; w?: number; h?: number; rotation?: number }>
  >,
  idPrefix: string
): CustomKeyDef[] {
  const out: CustomKeyDef[] = [];
  let counter = 0;

  const isUniformSplit =
    rows.length > 0 &&
    rows.slice(0, Math.max(1, rows.length - 1)).every((r) => r.length >= 10 && r.length % 2 === 0);

  rows.forEach((rowItems, rIdx) => {
    const halfIdx = isUniformSplit ? Math.floor(rowItems.length / 2) : -1;
    let cursorX = 0;
    if (isUniformSplit && rows[0] && rowItems.length < rows[0].length) {
      // Center narrower thumb row around split gap
      const maxCols = rows[0].length + 2;
      cursorX = Math.max(0, (maxCols - rowItems.length) / 2);
    }

    rowItems.forEach((item, cIdx) => {
      if (isUniformSplit && cIdx === halfIdx) {
        cursorX += 2;
      }
      const w = item.w ?? 1;
      const h = item.h ?? 1;
      const x = item.x ?? cursorX;
      const y = item.y ?? rIdx;
      out.push({
        id: `${idPrefix}_${counter++}`,
        code: item.key.code,
        label: item.key.label,
        shiftLabel: item.key.shiftLabel,
        chars: item.key.chars,
        x,
        y,
        w,
        h,
        rotation: item.rotation,
        finger: 'L-Index',
        row: Math.max(0, Math.round(y)),
        isHoming: item.key.code === 'KeyF' || item.key.code === 'KeyJ',
      });
      cursorX += w;
    });
  });

  return out;
}

function extractPhysicalInfoArray(
  jsonObj: Record<string, unknown>
): Array<{ x: number; y: number; w?: number; h?: number; r?: number }> | null {
  const layouts = jsonObj.layouts;
  if (!layouts || typeof layouts !== 'object') return null;
  for (const val of Object.values(layouts as Record<string, unknown>)) {
    if (val && typeof val === 'object' && Array.isArray((val as Record<string, unknown>).layout)) {
      const arr = (val as Record<string, unknown>).layout as Array<Record<string, unknown>>;
      const parsed = arr
        .filter((k) => k && typeof k.x === 'number' && typeof k.y === 'number')
        .map((k) => ({
          x: k.x as number,
          y: k.y as number,
          w: typeof k.w === 'number' ? k.w : 1,
          h: typeof k.h === 'number' ? k.h : 1,
          r: typeof k.r === 'number' ? k.r : undefined,
        }));
      if (parsed.length > 0) return parsed;
    }
  }
  return null;
}

function shouldReverseRightHalf(rightRowSlice: ResolvedKey[], explicitReverse?: boolean): boolean {
  if (explicitReverse !== undefined) return explicitReverse;
  // Heuristic: if right half starts with Pinky punctuation/P/'/'/' at idx 0 instead of Y/H/N,
  // it is ordered outer->inner (reversed relative to left-to-right visual order).
  const firstCode = rightRowSlice[0]?.code;
  const lastCode = rightRowSlice[rightRowSlice.length - 1]?.code;
  const rightOuter = new Set([
    'KeyP',
    'Semicolon',
    'Quote',
    'Slash',
    'Backspace',
    'ShiftRight',
    'Minus',
    'Equal',
  ]);
  const rightInner = new Set(['KeyY', 'KeyH', 'KeyN', 'Digit6', 'KeyU', 'KeyJ', 'KeyM']);
  if (rightOuter.has(firstCode) && rightInner.has(lastCode)) return true;
  return false;
}

function parseVialMatrixLayer0(layer0: unknown[][], reverseRightHalf?: boolean): CustomKeyDef[] {
  const cleanedRows = layer0.map((row) =>
    Array.isArray(row)
      ? row
          .filter((cell): cell is string => typeof cell === 'string' && cell !== '-1')
          .map((kc) => resolveKeycode(kc))
      : []
  );

  const flatAll = cleanedRows.flat();
  const isEvenSplitMatrix =
    cleanedRows.length >= 6 &&
    cleanedRows.length % 2 === 0 &&
    cleanedRows.every((r) => r.length <= 7);

  if (isEvenSplitMatrix) {
    const half = cleanedRows.length / 2;
    const leftRows = cleanedRows.slice(0, half);
    const rightRowsRaw = cleanedRows.slice(half);
    const sampleRow = rightRowsRaw[1] ?? rightRowsRaw[0] ?? [];
    const reverse = shouldReverseRightHalf(sampleRow, reverseRightHalf);
    const rightRows = reverse ? rightRowsRaw.map((r) => [...r].reverse()) : rightRowsRaw;

    // Exact match for Corne 42 or Sofle 58 preserves sculpted thumb angles & stagger!
    if (flatAll.length === 42) {
      const ordered42 = [
        ...leftRows.slice(0, 3).flat(),
        ...(leftRows[3] ?? []),
        ...rightRows.slice(0, 3).flat(),
        ...(rightRows[3] ?? []),
      ];
      // Reorder from column-major template order to row-major for Corne 42 if needed
      const corne = SPLIT_PRESET_LAYOUTS.SPLIT_CORNE_42.keys;
      const byRowOrder = [
        ...corne.filter((k) => !k.id.includes('LT') && !k.id.includes('RT') && k.row === 0),
        ...corne.filter((k) => !k.id.includes('LT') && !k.id.includes('RT') && k.row === 1),
        ...corne.filter((k) => !k.id.includes('LT') && !k.id.includes('RT') && k.row === 2),
        ...corne.filter((k) => k.id.includes('LT')),
        ...corne.filter((k) => k.id.includes('RT')),
      ];
      const leftAlpha = leftRows.slice(0, 3).flat();
      const rightAlpha = rightRows.slice(0, 3).flat();
      const seq = [
        ...leftAlpha.slice(0, 6),
        ...rightAlpha.slice(0, 6),
        ...leftAlpha.slice(6, 12),
        ...rightAlpha.slice(6, 12),
        ...leftAlpha.slice(12, 18),
        ...rightAlpha.slice(12, 18),
        ...(leftRows[3] ?? []),
        ...(rightRows[3] ?? []),
      ];
      if (byRowOrder.length === seq.length) {
        return mapBindingsOntoTemplate(seq, byRowOrder);
      }
      if (ordered42.length === corne.length) {
        return mapBindingsOntoTemplate(ordered42, corne);
      }
    }

    const mergedRows: Array<Array<{ key: ResolvedKey }>> = [];
    for (let r = 0; r < half; r++) {
      mergedRows.push([...(leftRows[r] ?? []), ...(rightRows[r] ?? [])].map((key) => ({ key })));
    }
    return buildGridFromResolvedRows(mergedRows, 'vil');
  }

  return buildGridFromResolvedRows(
    cleanedRows.filter((r) => r.length > 0).map((r) => r.map((key) => ({ key }))),
    'vil'
  );
}

function stripDevicetreeComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}

function resolveZmkBindingGroup(tokens: string[]): ResolvedKey | null {
  if (tokens.length === 0) return null;
  const behavior = tokens[0].toLowerCase();
  if (behavior === '&trans') return KEYCODE_TABLE.TRNS;
  if (behavior === '&none') return KEYCODE_TABLE.NO;
  if (behavior === '&kp' && tokens[1]) return resolveKeycode(tokens[1]);
  if (
    (behavior === '&mt' ||
      behavior === '&lt' ||
      behavior === '&hm' ||
      behavior === '&hml' ||
      behavior === '&hmr' ||
      behavior === '&ht' ||
      behavior === '&bhm') &&
    tokens.length >= 2
  ) {
    return resolveKeycode(tokens[tokens.length - 1]);
  }
  if (behavior === '&mo' || behavior === '&to' || behavior === '&tog' || behavior === '&sl') {
    return { code: `Fn${tokens[1] ?? ''}`, label: `L${tokens[1] ?? ''}`, chars: [] };
  }
  if (behavior === '&caps_word') return { code: 'CapsLock', label: 'CapsW', chars: [] };
  if (behavior.startsWith('&bt') || behavior.startsWith('&out') || behavior.startsWith('&rgb')) {
    return { code: 'FnUtil', label: behavior.slice(1, 5).toUpperCase(), chars: [] };
  }
  return { code: `Fn_${behavior.slice(1)}`, label: behavior.slice(1, 5), chars: [] };
}

function parseZmkBindingsRows(block: string): ResolvedKey[][] {
  const rawLines = block.split('\n');
  const rows: ResolvedKey[][] = [];

  for (const line of rawLines) {
    const cleanLine = line.trim();
    if (!cleanLine) continue;
    const words = cleanLine.split(/\s+/).filter(Boolean);
    const groups: string[][] = [];
    for (const w of words) {
      if (w.startsWith('&')) {
        groups.push([w]);
      } else if (groups.length > 0) {
        groups[groups.length - 1].push(w);
      }
    }
    const rowResolved = groups
      .map(resolveZmkBindingGroup)
      .filter((k): k is ResolvedKey => k !== null);
    if (rowResolved.length > 0) {
      rows.push(rowResolved);
    }
  }

  return rows;
}

function orderSplitPresetRowMajor(keys: CustomKeyDef[]): CustomKeyDef[] {
  const rows = Array.from(new Set(keys.map((k) => k.row))).sort((a, b) => a - b);
  return rows.flatMap((r) => keys.filter((k) => k.row === r).sort((a, b) => a.x - b.x));
}

export function importKeyboardLayout(
  rawText: string,
  options?: {
    filename?: string;
    secondaryInfoJson?: string;
    reverseRightHalf?: boolean;
  }
): LayoutImportResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: 'Paste or upload a VIA, Vial (.vil), ZMK (.keymap), or KLE file first.',
    };
  }

  const baseName = options?.filename
    ? options.filename.replace(/\.[^.]+$/, '').slice(0, 40)
    : 'Imported layout';
  const warnings: string[] = [];

  // Optional physical info.json (used alongside ZMK .keymap or standalone)
  let infoPositions: Array<{ x: number; y: number; w?: number; h?: number; r?: number }> | null =
    null;
  if (options?.secondaryInfoJson?.trim()) {
    try {
      const parsedInfo = JSON.parse(options.secondaryInfoJson) as Record<string, unknown>;
      infoPositions = extractPhysicalInfoArray(parsedInfo);
    } catch {
      warnings.push('Could not parse optional info.json; inferred row geometry instead.');
    }
  }

  // Try JSON formats first (KineticType / KLE / VIA / Vial / QMK or ZMK info.json)
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;

      // Raw KLE JSON array
      if (Array.isArray(parsed)) {
        const kleKeys = parseKleRows(parsed);
        if (kleKeys.length === 0) {
          return { ok: false, error: 'KLE JSON array contained no valid key definitions.' };
        }
        const splitInfo = detectSplitGapCenter(kleKeys);
        return {
          ok: true,
          detectedFormat: 'kle',
          warnings,
          layout: {
            name: baseName || 'KLE layout',
            source: 'kle',
            isSplit: splitInfo.isSplit,
            keys: assignFingersByGeometry(kleKeys, splitInfo.isSplit),
          },
        };
      }

      if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;

        // Native KineticType custom layout JSON
        const nativeCheck = validateCustomLayout(obj);
        if (nativeCheck) {
          return {
            ok: true,
            detectedFormat: 'kinetictype',
            warnings,
            layout: {
              name: nativeCheck.name,
              source: nativeCheck.source,
              isSplit: nativeCheck.isSplit,
              keys: nativeCheck.keys,
            },
          };
        }

        // Vial .vil file: { version, layout: [layer0[][], ...] }
        if (Array.isArray(obj.layout) && Array.isArray(obj.layout[0])) {
          const layer0 = obj.layout[0] as unknown[][];
          let vilKeys: CustomKeyDef[];
          if (obj.layouts && typeof obj.layouts === 'object') {
            const embeddedKle = (obj.layouts as Record<string, unknown>).keymap;
            vilKeys = Array.isArray(embeddedKle)
              ? parseKleRows(embeddedKle)
              : parseVialMatrixLayer0(layer0, options?.reverseRightHalf);
          } else {
            vilKeys = parseVialMatrixLayer0(layer0, options?.reverseRightHalf);
          }
          if (vilKeys.length === 0) {
            return { ok: false, error: 'Vial .vil file had no readable keys in Layer 0.' };
          }
          const splitInfo = detectSplitGapCenter(vilKeys);
          return {
            ok: true,
            detectedFormat: 'vial',
            warnings,
            layout: {
              name: (typeof obj.name === 'string' && obj.name.trim()) || baseName || 'Vial keymap',
              source: 'vial',
              isSplit: splitInfo.isSplit,
              keys: assignFingersByGeometry(vilKeys, splitInfo.isSplit),
            },
          };
        }

        // VIA definition with layouts.keymap KLE array
        if (obj.layouts && typeof obj.layouts === 'object') {
          const layoutsObj = obj.layouts as Record<string, unknown>;
          if (Array.isArray(layoutsObj.keymap)) {
            const viaKeys = parseKleRows(layoutsObj.keymap);
            if (viaKeys.length > 0) {
              const splitInfo = detectSplitGapCenter(viaKeys);
              return {
                ok: true,
                detectedFormat: 'via',
                warnings,
                layout: {
                  name:
                    (typeof obj.name === 'string' && obj.name.trim()) || baseName || 'VIA layout',
                  source: 'via',
                  isSplit: splitInfo.isSplit,
                  keys: assignFingersByGeometry(viaKeys, splitInfo.isSplit),
                },
              };
            }
          }

          // QMK / ZMK info.json
          const infoArr = extractPhysicalInfoArray(obj);
          if (infoArr) {
            const infoKeys: CustomKeyDef[] = infoArr.map((p, idx) => ({
              id: `info_${idx}`,
              code: `Key_${idx}`,
              label: `${idx + 1}`,
              chars: [],
              x: p.x,
              y: p.y,
              w: p.w ?? 1,
              h: p.h ?? 1,
              rotation: p.r,
              finger: 'L-Index',
              row: Math.max(0, Math.round(p.y)),
            }));
            const splitInfo = detectSplitGapCenter(infoKeys);
            warnings.push(
              'info.json defines physical key positions only — bind key letters in the Visual editor or pair with a ZMK .keymap.'
            );
            return {
              ok: true,
              detectedFormat: 'info_json',
              warnings,
              layout: {
                name:
                  (typeof obj.name === 'string' && obj.name.trim()) ||
                  baseName ||
                  'Hardware info.json',
                source: 'via',
                isSplit: splitInfo.isSplit,
                keys: assignFingersByGeometry(infoKeys, splitInfo.isSplit),
              },
            };
          }
        }

        // VIA backup JSON: { name, layers: [string[]] }
        if (Array.isArray(obj.layers) && Array.isArray(obj.layers[0])) {
          const layer0 = (obj.layers[0] as unknown[]).map((kc) =>
            typeof kc === 'string' ? resolveKeycode(kc) : KEYCODE_TABLE.TRNS
          );
          let mapped: CustomKeyDef[];
          if (layer0.length === 42) {
            mapped = mapBindingsOntoTemplate(
              layer0,
              orderSplitPresetRowMajor(SPLIT_PRESET_LAYOUTS.SPLIT_CORNE_42.keys)
            );
          } else if (layer0.length === 58) {
            mapped = mapBindingsOntoTemplate(
              layer0,
              orderSplitPresetRowMajor(SPLIT_PRESET_LAYOUTS.SPLIT_SOFLE_58.keys)
            );
          } else if (layer0.length === 48) {
            mapped = mapBindingsOntoTemplate(
              layer0,
              orderSplitPresetRowMajor(SPLIT_PRESET_LAYOUTS.ORTHO_PLANCK_48.keys)
            );
          } else {
            const cols = layer0.length % 12 === 0 ? 12 : layer0.length % 10 === 0 ? 10 : 12;
            const chunked: Array<Array<{ key: ResolvedKey }>> = [];
            for (let i = 0; i < layer0.length; i += cols) {
              chunked.push(layer0.slice(i, i + cols).map((key) => ({ key })));
            }
            mapped = buildGridFromResolvedRows(chunked, 'via');
          }
          const splitInfo = detectSplitGapCenter(mapped);
          return {
            ok: true,
            detectedFormat: 'via',
            warnings,
            layout: {
              name: (typeof obj.name === 'string' && obj.name.trim()) || baseName || 'VIA keymap',
              source: 'via',
              isSplit: splitInfo.isSplit,
              keys: assignFingersByGeometry(mapped, splitInfo.isSplit),
            },
          };
        }
      }
    } catch {
      return {
        ok: false,
        error: 'Invalid JSON syntax. Check commas or brackets in your VIA/Vial/KLE file.',
      };
    }
  }

  // ZMK .keymap devicetree parser
  if (/bindings\s*=\s*</i.test(trimmed) || /&kp\s+/i.test(trimmed)) {
    const clean = stripDevicetreeComments(trimmed);
    const bindingsMatch = /bindings\s*=\s*<([\s\S]*?)>\s*;/i.exec(clean);
    const body = bindingsMatch ? bindingsMatch[1] : clean;
    const rows = parseZmkBindingsRows(body);
    const flat = rows.flat();
    if (flat.length === 0) {
      return {
        ok: false,
        error: 'Found a ZMK bindings block, but no valid &kp/&mt/&lt bindings inside.',
      };
    }

    let zmkKeys: CustomKeyDef[];
    if (infoPositions && infoPositions.length > 0) {
      zmkKeys = infoPositions.map((p, idx) => {
        const res = flat[idx] ?? KEYCODE_TABLE.TRNS;
        return {
          id: `zmk_${idx}`,
          code: res.code,
          label: res.label,
          shiftLabel: res.shiftLabel,
          chars: res.chars,
          x: p.x,
          y: p.y,
          w: p.w ?? 1,
          h: p.h ?? 1,
          rotation: p.r,
          finger: 'L-Index',
          row: Math.max(0, Math.round(p.y)),
          isHoming: res.code === 'KeyF' || res.code === 'KeyJ',
        };
      });
      if (infoPositions.length !== flat.length) {
        warnings.push(
          `info.json has ${infoPositions.length} positions while keymap has ${flat.length} bindings.`
        );
      }
    } else if (flat.length === 42) {
      zmkKeys = mapBindingsOntoTemplate(
        flat,
        orderSplitPresetRowMajor(SPLIT_PRESET_LAYOUTS.SPLIT_CORNE_42.keys)
      );
    } else if (flat.length === 58) {
      zmkKeys = mapBindingsOntoTemplate(
        flat,
        orderSplitPresetRowMajor(SPLIT_PRESET_LAYOUTS.SPLIT_SOFLE_58.keys)
      );
    } else if (flat.length === 76) {
      zmkKeys = mapBindingsOntoTemplate(
        flat,
        orderSplitPresetRowMajor(SPLIT_PRESET_LAYOUTS.SPLIT_ERGODOX_76.keys)
      );
    } else if (flat.length === 48) {
      zmkKeys = mapBindingsOntoTemplate(
        flat,
        orderSplitPresetRowMajor(SPLIT_PRESET_LAYOUTS.ORTHO_PLANCK_48.keys)
      );
    } else {
      zmkKeys = buildGridFromResolvedRows(
        rows.map((r) => r.map((key) => ({ key }))),
        'zmk'
      );
    }

    const splitInfo = detectSplitGapCenter(zmkKeys);
    return {
      ok: true,
      detectedFormat: 'zmk',
      warnings,
      layout: {
        name: baseName && baseName !== 'Imported layout' ? baseName : 'ZMK keymap',
        source: 'zmk',
        isSplit: splitInfo.isSplit,
        keys: assignFingersByGeometry(zmkKeys, splitInfo.isSplit),
      },
    };
  }

  return {
    ok: false,
    error:
      'Unrecognized format. Supported: VIA definition/backup JSON, Vial .vil, QMK/ZMK info.json, Keyboard Layout Editor JSON, or ZMK .keymap.',
  };
}

export function exportCustomLayoutJson(layout: CustomKeyboardLayout): string {
  return JSON.stringify(
    {
      format: 'kinetictype-layout',
      ...layout,
    },
    null,
    2
  );
}
