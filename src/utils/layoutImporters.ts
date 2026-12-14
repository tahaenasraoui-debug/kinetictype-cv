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
      layerCount: number;
      layerNames: string[];
      selectedLayerIndex: number;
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
  NO: { code: 'FnNone', label: '-', chars: [], isNone: true },
  NONE: { code: 'FnNone', label: '-', chars: [], isNone: true },
  GESC: { code: 'Escape', label: 'Esc', chars: [] },
  QK_GESC: { code: 'Escape', label: 'Esc', chars: [] },
  QK_BOOT: { code: 'FnBoot', label: 'Boot', chars: [] },
  BOOTLOADER: { code: 'FnBoot', label: 'Boot', chars: [] },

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

  // Handle wrapped QMK/Vial/ZMK macros like ANY(...), LT(1, KC_SPC), LT1(KC_SPC), MT(MOD_LSFT, KC_A), LCTL_T(KC_F), LS(N1), OSM(MOD_LSFT), TD(0)
  const fnMatch = /^([A-Za-z0-9_]+)\((.+)\)$/.exec(trimmed);
  if (fnMatch) {
    const wrapper = fnMatch[1].toUpperCase();
    const args = splitTopLevelArgs(fnMatch[2]);
    if (wrapper === 'ANY' && fnMatch[2].trim()) {
      return resolveKeycode(fnMatch[2]);
    }
    if (wrapper === 'OSM') {
      const inner = (args[0] ?? '').toUpperCase();
      if (inner.includes('SFT') || inner.includes('SHIFT')) return KEYCODE_TABLE.LSFT;
      if (inner.includes('CTL') || inner.includes('CTRL')) return KEYCODE_TABLE.LCTL;
      if (inner.includes('ALT')) return KEYCODE_TABLE.LALT;
      if (inner.includes('GUI') || inner.includes('CMD') || inner.includes('WIN')) {
        return KEYCODE_TABLE.LGUI;
      }
      return { code: 'FnOSM', label: 'OSM', chars: [] };
    }
    if (wrapper === 'TD') {
      const tdIdx = args[0] ?? '';
      return { code: `FnTD_${tdIdx}`, label: `TD${tdIdx}`, chars: [] };
    }
    if (
      (wrapper === 'MT' ||
        wrapper === 'LT' ||
        /^LT\d+$/.test(wrapper) ||
        wrapper === 'LM' ||
        wrapper === 'SH_T') &&
      args.length >= 1
    ) {
      return resolveKeycode(args[args.length - 1]);
    }
    if (
      wrapper.endsWith('_T') ||
      wrapper === 'S' ||
      wrapper === 'LS' ||
      wrapper === 'RS' ||
      wrapper === 'LC' ||
      wrapper === 'RC' ||
      wrapper === 'LA' ||
      wrapper === 'RA' ||
      wrapper === 'LG' ||
      wrapper === 'RG' ||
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
      if (
        (wrapper === 'S' ||
          wrapper === 'LS' ||
          wrapper === 'RS' ||
          wrapper === 'LSFT' ||
          wrapper === 'RSFT') &&
        inner.shiftLabel
      ) {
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

interface KleParsedKey extends CustomKeyDef {
  matrixPos?: [number, number];
}

function parseKleRowsWithMatrix(rows: unknown[]): KleParsedKey[] {
  const keys: KleParsedKey[] = [];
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
        const matrixMatch = /^(\d+),(\d+)$/.exec(primary);
        const matrixPos: [number, number] | undefined = matrixMatch
          ? [Number(matrixMatch[1]), Number(matrixMatch[2])]
          : undefined;
        const secondary =
          lines
            .slice(1)
            .map((l) => l.trim())
            .find((l) => l && !/^\d+,\d+$/.test(l)) ?? '';
        const isMatrixOnly = Boolean(matrixPos);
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
          matrixPos,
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

export function parseKleRows(rows: unknown[]): CustomKeyDef[] {
  return parseKleRowsWithMatrix(rows).map((k) => {
    const copy = { ...k };
    delete copy.matrixPos;
    return copy;
  });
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

interface InfoKeyPosition {
  x: number;
  y: number;
  w?: number;
  h?: number;
  r?: number;
}

function mapInfoPositionsToKeys(
  positions: InfoKeyPosition[],
  idPrefix: string,
  resolveKey: (idx: number) => Pick<CustomKeyDef, 'code' | 'label' | 'shiftLabel' | 'chars'>
): CustomKeyDef[] {
  return positions.map((p, idx) => {
    const res = resolveKey(idx);
    return {
      id: `${idPrefix}_${idx}`,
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
}

function extractPhysicalInfoArray(jsonObj: Record<string, unknown>): InfoKeyPosition[] | null {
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

function orderSplitPresetRowMajor(keys: CustomKeyDef[]): CustomKeyDef[] {
  const rows = Array.from(new Set(keys.map((k) => k.row))).sort((a, b) => a - b);
  return rows.flatMap((r) => keys.filter((k) => k.row === r).sort((a, b) => a.x - b.x));
}

function buildCorne36Template(): CustomKeyDef[] {
  const base = orderSplitPresetRowMajor(SPLIT_PRESET_LAYOUTS.SPLIT_CORNE_42.keys).filter(
    (k) => !k.id.startsWith('corne_L_0_') && !k.id.startsWith('corne_R_5_')
  );
  const minX = Math.min(...base.map((k) => k.x));
  return base.map((k) => ({
    ...k,
    id: k.id.replace('corne_', 'corne36_'),
    x: Number((k.x - minX).toFixed(3)),
  }));
}

function buildSweep34Template(): CustomKeyDef[] {
  return buildCorne36Template()
    .filter((k) => k.id !== 'corne36_LT_0' && k.id !== 'corne36_RT_2')
    .map((k) => ({
      ...k,
      id: k.id.replace('corne36_', 'sweep34_'),
    }));
}

function buildAnsi61Template(): CustomKeyDef[] {
  const rows: Array<Array<{ w: number; id: string }>> = [
    [
      ...Array.from({ length: 13 }, (_, c) => ({ w: 1, id: `ansi_0_${c}` })),
      { w: 2, id: 'ansi_0_13' },
    ],
    [
      { w: 1.5, id: 'ansi_1_0' },
      ...Array.from({ length: 12 }, (_, c) => ({ w: 1, id: `ansi_1_${c + 1}` })),
      { w: 1.5, id: 'ansi_1_13' },
    ],
    [
      { w: 1.75, id: 'ansi_2_0' },
      ...Array.from({ length: 11 }, (_, c) => ({ w: 1, id: `ansi_2_${c + 1}` })),
      { w: 2.25, id: 'ansi_2_12' },
    ],
    [
      { w: 2.25, id: 'ansi_3_0' },
      ...Array.from({ length: 10 }, (_, c) => ({ w: 1, id: `ansi_3_${c + 1}` })),
      { w: 2.75, id: 'ansi_3_11' },
    ],
    [
      { w: 1.25, id: 'ansi_4_0' },
      { w: 1.25, id: 'ansi_4_1' },
      { w: 1.25, id: 'ansi_4_2' },
      { w: 6.25, id: 'ansi_4_3' },
      { w: 1.25, id: 'ansi_4_4' },
      { w: 1.25, id: 'ansi_4_5' },
      { w: 1.25, id: 'ansi_4_6' },
      { w: 1.25, id: 'ansi_4_7' },
    ],
  ];

  const out: CustomKeyDef[] = [];
  rows.forEach((rowItems, y) => {
    let x = 0;
    rowItems.forEach((item) => {
      out.push({
        id: item.id,
        code: 'KeyA',
        label: '',
        chars: [],
        x,
        y,
        w: item.w,
        h: 1,
        finger: 'L-Index',
        row: y,
      });
      x = Number((x + item.w).toFixed(3));
    });
  });
  return out;
}

function mapFlatBindingsToTemplate(
  flat: ResolvedKey[],
  fallbackRows: () => CustomKeyDef[]
): CustomKeyDef[] {
  if (flat.length === 34) {
    return mapBindingsOntoTemplate(flat, buildSweep34Template());
  }
  if (flat.length === 36) {
    return mapBindingsOntoTemplate(flat, buildCorne36Template());
  }
  if (flat.length === 42) {
    return mapBindingsOntoTemplate(
      flat,
      orderSplitPresetRowMajor(SPLIT_PRESET_LAYOUTS.SPLIT_CORNE_42.keys)
    );
  }
  if (flat.length === 48) {
    return mapBindingsOntoTemplate(
      flat,
      orderSplitPresetRowMajor(SPLIT_PRESET_LAYOUTS.ORTHO_PLANCK_48.keys)
    );
  }
  if (flat.length === 58) {
    return mapBindingsOntoTemplate(
      flat,
      orderSplitPresetRowMajor(SPLIT_PRESET_LAYOUTS.SPLIT_SOFLE_58.keys)
    );
  }
  if (flat.length === 61) {
    return mapBindingsOntoTemplate(flat, buildAnsi61Template());
  }
  if (flat.length === 76) {
    return mapBindingsOntoTemplate(
      flat,
      orderSplitPresetRowMajor(SPLIT_PRESET_LAYOUTS.SPLIT_ERGODOX_76.keys)
    );
  }
  return fallbackRows();
}

function mapKleWithMatrixBindings(
  kleKeys: KleParsedKey[],
  lookupKeycode: (row: number, col: number) => string | undefined
): CustomKeyDef[] {
  const out: CustomKeyDef[] = [];
  for (const k of kleKeys) {
    const cleanKey: CustomKeyDef = { ...k };
    delete (cleanKey as Partial<KleParsedKey>).matrixPos;
    if (k.matrixPos) {
      const rawKc = lookupKeycode(k.matrixPos[0], k.matrixPos[1]);
      if (rawKc === '-1') continue;
      if (typeof rawKc === 'string') {
        const res = resolveKeycode(rawKc);
        out.push({
          ...cleanKey,
          code: res.code,
          label: res.label,
          shiftLabel: res.shiftLabel,
          chars: res.chars,
          isHoming: res.code === 'KeyF' || res.code === 'KeyJ',
        });
        continue;
      }
    }
    out.push(cleanKey);
  }
  return out;
}

function interleaveSplitHalves(
  leftRows: ResolvedKey[][],
  rightRows: ResolvedKey[][]
): ResolvedKey[] {
  const alphaRowsCount = leftRows.length - 1;
  const seq: ResolvedKey[] = [];
  for (let r = 0; r < alphaRowsCount; r++) {
    seq.push(...(leftRows[r] ?? []), ...(rightRows[r] ?? []));
  }
  seq.push(...(leftRows[alphaRowsCount] ?? []), ...(rightRows[alphaRowsCount] ?? []));
  return seq;
}

function parseVialMatrixLayer(layer: unknown[][], reverseRightHalf?: boolean): CustomKeyDef[] {
  const cleanedRows = layer.map((row) =>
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

    if (flatAll.length === 42 && half === 4) {
      const seq = interleaveSplitHalves(leftRows, rightRows);
      const corneByRow = orderSplitPresetRowMajor(SPLIT_PRESET_LAYOUTS.SPLIT_CORNE_42.keys);
      if (seq.length === corneByRow.length) {
        return mapBindingsOntoTemplate(seq, corneByRow);
      }
    }
    if (flatAll.length === 36 && half === 4) {
      const seq = interleaveSplitHalves(leftRows, rightRows);
      const corne36 = buildCorne36Template();
      if (seq.length === corne36.length) {
        return mapBindingsOntoTemplate(seq, corne36);
      }
    }
    if (flatAll.length === 34 && half === 4) {
      const seq = interleaveSplitHalves(leftRows, rightRows);
      const sweep34 = buildSweep34Template();
      if (seq.length === sweep34.length) {
        return mapBindingsOntoTemplate(seq, sweep34);
      }
    }
    if (flatAll.length === 58 && half === 5) {
      const seq = interleaveSplitHalves(leftRows, rightRows);
      const sofleByRow = orderSplitPresetRowMajor(SPLIT_PRESET_LAYOUTS.SPLIT_SOFLE_58.keys);
      if (seq.length === sofleByRow.length) {
        return mapBindingsOntoTemplate(seq, sofleByRow);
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

function collapseParenWhitespace(line: string): string {
  let out = '';
  let depth = 0;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '(') {
      depth += 1;
      out += ch;
    } else if (ch === ')') {
      depth = Math.max(0, depth - 1);
      out += ch;
    } else if (depth > 0 && /\s/.test(ch)) {
      continue;
    } else {
      out += ch;
    }
  }
  return out;
}

function resolveZmkBindingGroup(tokens: string[]): ResolvedKey | null {
  if (tokens.length === 0) return null;
  const behavior = tokens[0].toLowerCase();
  if (behavior === '&trans') return KEYCODE_TABLE.TRNS;
  if (behavior === '&none') return KEYCODE_TABLE.NO;
  if ((behavior === '&kp' || behavior === '&sk') && tokens[1]) return resolveKeycode(tokens[1]);
  if (behavior === '&key_repeat') return { code: 'FnRepeat', label: 'Rep', chars: [] };
  if (behavior === '&bootloader') return { code: 'FnBoot', label: 'Boot', chars: [] };
  if (behavior === '&studio_unlock') return { code: 'FnUnlock', label: 'Unlk', chars: [] };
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
  if (
    behavior.startsWith('&bt') ||
    behavior.startsWith('&out') ||
    behavior.startsWith('&rgb') ||
    behavior.startsWith('&ext_power') ||
    behavior.startsWith('&msc') ||
    behavior.startsWith('&mmv')
  ) {
    return { code: 'FnUtil', label: behavior.slice(1, 5).toUpperCase(), chars: [] };
  }
  if (tokens.length === 3) {
    const tap = resolveKeycode(tokens[2]);
    if (tap.chars.length > 0 || !tap.code.startsWith('Key_')) {
      return tap;
    }
  }
  return { code: `Fn_${behavior.slice(1)}`, label: behavior.slice(1, 5), chars: [] };
}

function parseZmkBindingsRows(block: string): ResolvedKey[][] {
  const rawLines = block.split('\n');
  const rows: ResolvedKey[][] = [];

  for (const line of rawLines) {
    const collapsed = collapseParenWhitespace(line.trim());
    if (!collapsed) continue;
    const words = collapsed.split(/\s+/).filter(Boolean);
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

function findMatchingBraceEnd(src: string, openBraceIdx: number): number {
  let depth = 0;
  for (let i = openBraceIdx; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function extractZmkKeymapLayers(cleanSrc: string): Array<{ name: string; bindingsBody: string }> {
  const layers: Array<{ name: string; bindingsBody: string }> = [];

  // Locate keymap { ... } block first so earlier behaviors/macros/combos blocks are ignored
  const keymapMatches: Array<{ body: string; hasCompatible: boolean }> = [];
  const keymapRe = /\bkeymap\b\s*\{/g;
  let kmMatch: RegExpExecArray | null;
  while ((kmMatch = keymapRe.exec(cleanSrc)) !== null) {
    const openIdx = cleanSrc.indexOf('{', kmMatch.index);
    const closeIdx = openIdx >= 0 ? findMatchingBraceEnd(cleanSrc, openIdx) : -1;
    if (closeIdx > openIdx) {
      const body = cleanSrc.slice(openIdx + 1, closeIdx);
      keymapMatches.push({
        body,
        hasCompatible: /compatible\s*=\s*"zmk,keymap"/i.test(body),
      });
    }
  }

  const chosenKeymap =
    keymapMatches.find((m) => m.hasCompatible)?.body ?? keymapMatches[0]?.body ?? null;

  if (chosenKeymap !== null) {
    let i = 0;
    let stmtStart = 0;
    while (i < chosenKeymap.length) {
      const ch = chosenKeymap[i];
      if (ch === ';') {
        stmtStart = i + 1;
        i += 1;
        continue;
      }
      if (ch === '{') {
        const header = chosenKeymap.slice(stmtStart, i).trim();
        const closeIdx = findMatchingBraceEnd(chosenKeymap, i);
        if (closeIdx < 0) break;
        const nodeBody = chosenKeymap.slice(i + 1, closeIdx);
        const bindingsMatch = /\bbindings\s*=\s*<([^>;]*)>\s*;/i.exec(nodeBody);
        if (bindingsMatch && bindingsMatch[1].trim()) {
          const displayName =
            /\bdisplay-name\s*=\s*"([^"]+)"/i.exec(nodeBody)?.[1] ??
            /\blabel\s*=\s*"([^"]+)"/i.exec(nodeBody)?.[1] ??
            (header || `Layer ${layers.length}`);
          layers.push({
            name: displayName.trim(),
            bindingsBody: bindingsMatch[1],
          });
        }
        i = closeIdx + 1;
        stmtStart = i;
        continue;
      }
      i += 1;
    }
  }

  if (layers.length > 0) {
    return layers;
  }

  // Fallback for raw `bindings = < ... >;` snippets without a surrounding `keymap { ... }`
  const bareBindingsRe = /\bbindings\s*=\s*<([^>;]*)>\s*;/gi;
  let bMatch: RegExpExecArray | null;
  while ((bMatch = bareBindingsRe.exec(cleanSrc)) !== null) {
    const body = bMatch[1].trim();
    if (!body) continue;
    layers.push({
      name: `Layer ${layers.length}`,
      bindingsBody: body,
    });
  }

  return layers;
}

export function importKeyboardLayout(
  rawText: string,
  options?: {
    filename?: string;
    secondaryInfoJson?: string;
    reverseRightHalf?: boolean;
    layerIndex?: number;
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

  // Optional physical info.json or VIA definition JSON
  let secondaryParsed: Record<string, unknown> | null = null;
  let infoPositions: InfoKeyPosition[] | null = null;
  if (options?.secondaryInfoJson?.trim()) {
    try {
      const parsedInfo = JSON.parse(options.secondaryInfoJson) as Record<string, unknown>;
      if (parsedInfo && typeof parsedInfo === 'object') {
        secondaryParsed = parsedInfo;
        infoPositions = extractPhysicalInfoArray(parsedInfo);
      }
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
          layerCount: 1,
          layerNames: ['Layer 0'],
          selectedLayerIndex: 0,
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
            layerCount: 1,
            layerNames: ['Layer 0'],
            selectedLayerIndex: 0,
            layout: {
              name: nativeCheck.name,
              source: nativeCheck.source,
              isSplit: nativeCheck.isSplit,
              keys: nativeCheck.keys,
            },
          };
        }

        // Vial .vil file: { version, layout: [layer0[][], layer1[][], ...] }
        if (Array.isArray(obj.layout) && Array.isArray(obj.layout[0])) {
          const layers = obj.layout.filter((l): l is unknown[][] => Array.isArray(l));
          const layerCount = layers.length;
          const layerNames = layers.map((_, idx) => `Layer ${idx}`);
          const selectedLayerIndex = Math.max(
            0,
            Math.min(options?.layerIndex ?? 0, layerCount - 1)
          );
          const layerMatrix = layers[selectedLayerIndex];

          const embeddedLayouts =
            obj.layouts && typeof obj.layouts === 'object'
              ? (obj.layouts as Record<string, unknown>)
              : secondaryParsed?.layouts && typeof secondaryParsed.layouts === 'object'
                ? (secondaryParsed.layouts as Record<string, unknown>)
                : null;
          const embeddedKle =
            embeddedLayouts && Array.isArray(embeddedLayouts.keymap)
              ? embeddedLayouts.keymap
              : null;

          let vilKeys: CustomKeyDef[];
          if (embeddedKle) {
            const kleWithMatrix = parseKleRowsWithMatrix(embeddedKle);
            const hasMatrixCoords = kleWithMatrix.some((k) => k.matrixPos !== undefined);
            if (hasMatrixCoords) {
              vilKeys = mapKleWithMatrixBindings(kleWithMatrix, (r, c) => {
                const cell = layerMatrix[r]?.[c];
                return typeof cell === 'string' ? cell : undefined;
              });
            } else {
              vilKeys = parseVialMatrixLayer(layerMatrix, options?.reverseRightHalf);
            }
          } else {
            vilKeys = parseVialMatrixLayer(layerMatrix, options?.reverseRightHalf);
          }

          if (vilKeys.length === 0) {
            return {
              ok: false,
              error: `Vial .vil file had no readable keys in Layer ${selectedLayerIndex}.`,
            };
          }
          const splitInfo = detectSplitGapCenter(vilKeys);
          return {
            ok: true,
            detectedFormat: 'vial',
            warnings,
            layerCount,
            layerNames,
            selectedLayerIndex,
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
                layerCount: 1,
                layerNames: ['Layer 0'],
                selectedLayerIndex: 0,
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
            const infoKeys = mapInfoPositionsToKeys(infoArr, 'info', (idx) => ({
              code: `Key_${idx}`,
              label: `${idx + 1}`,
              chars: [],
            }));
            const splitInfo = detectSplitGapCenter(infoKeys);
            warnings.push(
              'info.json defines physical key positions only; bind key letters in the Visual editor or pair with a ZMK .keymap.'
            );
            return {
              ok: true,
              detectedFormat: 'info_json',
              warnings,
              layerCount: 1,
              layerNames: ['Layer 0'],
              selectedLayerIndex: 0,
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

        // VIA backup JSON: { name, layers: [string[], string[], ...] }
        if (Array.isArray(obj.layers) && Array.isArray(obj.layers[0])) {
          const layers = obj.layers.filter((l): l is unknown[] => Array.isArray(l));
          const layerCount = layers.length;
          const layerNames = layers.map((_, idx) => `Layer ${idx}`);
          const selectedLayerIndex = Math.max(
            0,
            Math.min(options?.layerIndex ?? 0, layerCount - 1)
          );
          const rawLayer = layers[selectedLayerIndex];
          const resolvedLayer = rawLayer.map((kc) =>
            typeof kc === 'string' ? resolveKeycode(kc) : KEYCODE_TABLE.TRNS
          );

          let mapped: CustomKeyDef[] | null = null;

          // Check paired VIA definition (with layouts.keymap + matrix.cols) or physical info.json
          const secLayouts =
            secondaryParsed?.layouts && typeof secondaryParsed.layouts === 'object'
              ? (secondaryParsed.layouts as Record<string, unknown>)
              : null;
          if (secLayouts && Array.isArray(secLayouts.keymap)) {
            const kleKeys = parseKleRowsWithMatrix(secLayouts.keymap);
            if (kleKeys.some((k) => k.matrixPos !== undefined)) {
              const secMatrix =
                secondaryParsed?.matrix && typeof secondaryParsed.matrix === 'object'
                  ? (secondaryParsed.matrix as Record<string, unknown>)
                  : null;
              const matrixCols =
                typeof secMatrix?.cols === 'number' && secMatrix.cols > 0
                  ? secMatrix.cols
                  : Math.max(...kleKeys.map((k) => (k.matrixPos?.[1] ?? 0) + 1));
              mapped = mapKleWithMatrixBindings(kleKeys, (r, c) => {
                const idx = r * matrixCols + c;
                const val = rawLayer[idx];
                return typeof val === 'string' ? val : undefined;
              });
            }
          }

          if (!mapped && infoPositions && infoPositions.length > 0) {
            mapped = mapInfoPositionsToKeys(
              infoPositions,
              'via_info',
              (idx) => resolvedLayer[idx] ?? KEYCODE_TABLE.TRNS
            );
          }

          if (!mapped) {
            // Handle 4x12 matrix-padded VIA Corne backup (6 KC_NO placeholders in thumb outer slots)
            const cornePaddingSlots = [36, 37, 38, 45, 46, 47];
            const effectiveBindings =
              resolvedLayer.length === 48 &&
              cornePaddingSlots.every((slot) => resolvedLayer[slot]?.isNone)
                ? resolvedLayer.filter((_, idx) => !cornePaddingSlots.includes(idx))
                : resolvedLayer;

            mapped = mapFlatBindingsToTemplate(effectiveBindings, () => {
              const cols =
                effectiveBindings.length % 12 === 0
                  ? 12
                  : effectiveBindings.length % 10 === 0
                    ? 10
                    : 12;
              const chunked: Array<Array<{ key: ResolvedKey }>> = [];
              for (let i = 0; i < effectiveBindings.length; i += cols) {
                chunked.push(effectiveBindings.slice(i, i + cols).map((key) => ({ key })));
              }
              return buildGridFromResolvedRows(chunked, 'via');
            });
          }

          const splitInfo = detectSplitGapCenter(mapped);
          return {
            ok: true,
            detectedFormat: 'via',
            warnings,
            layerCount,
            layerNames,
            selectedLayerIndex,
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
    const extractedLayers = extractZmkKeymapLayers(clean);
    const layerBodies =
      extractedLayers.length > 0 ? extractedLayers : [{ name: 'Layer 0', bindingsBody: clean }];
    const layerCount = layerBodies.length;
    const layerNames = layerBodies.map((l) => l.name);
    const selectedLayerIndex = Math.max(0, Math.min(options?.layerIndex ?? 0, layerCount - 1));
    const chosenLayer = layerBodies[selectedLayerIndex];

    const rows = parseZmkBindingsRows(chosenLayer.bindingsBody);
    const flat = rows.flat();
    if (flat.length === 0) {
      return {
        ok: false,
        error: 'Found a ZMK bindings block, but no valid &kp/&mt/&lt bindings inside.',
      };
    }

    let zmkKeys: CustomKeyDef[];
    if (infoPositions && infoPositions.length > 0) {
      zmkKeys = mapInfoPositionsToKeys(
        infoPositions,
        'zmk',
        (idx) => flat[idx] ?? KEYCODE_TABLE.TRNS
      );
      if (infoPositions.length !== flat.length) {
        warnings.push(
          `info.json has ${infoPositions.length} positions while keymap has ${flat.length} bindings.`
        );
      }
    } else {
      zmkKeys = mapFlatBindingsToTemplate(flat, () =>
        buildGridFromResolvedRows(
          rows.map((r) => r.map((key) => ({ key }))),
          'zmk'
        )
      );
    }

    const splitInfo = detectSplitGapCenter(zmkKeys);
    return {
      ok: true,
      detectedFormat: 'zmk',
      warnings,
      layerCount,
      layerNames,
      selectedLayerIndex,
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

const PRIVATE_OR_LOCAL_HOST_RE =
  /^(localhost|0\.0\.0\.0|\[?::1\]?|\[?::\]?|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|\[?(fc|fd|fe80)[0-9a-f:]*\]?)$/i;

export function normalizeImportUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') {
    return null;
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    PRIVATE_OR_LOCAL_HOST_RE.test(host) ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return null;
  }
  if (host === 'github.com') {
    const match = /^\/([^/]+)\/([^/]+)\/blob\/(.+)$/.exec(parsed.pathname);
    if (match) {
      return `https://raw.githubusercontent.com/${match[1]}/${match[2]}/${match[3]}${parsed.search}`;
    }
  }
  return parsed.toString();
}

export const IMPORT_SAMPLES: Record<
  'via' | 'vial' | 'zmk',
  { label: string; filename: string; content: string }
> = {
  via: {
    label: 'Try VIA sample',
    filename: 'corne_via_sample.json',
    content: JSON.stringify(
      {
        name: 'Corne 42 VIA',
        layers: [
          [
            'KC_TAB',
            'KC_Q',
            'KC_W',
            'KC_E',
            'KC_R',
            'KC_T',
            'KC_Y',
            'KC_U',
            'KC_I',
            'KC_O',
            'KC_P',
            'KC_BSPC',
            'KC_LCTL',
            'ANY(LGUI_T(KC_A))',
            'KC_S',
            'KC_D',
            'KC_F',
            'KC_G',
            'KC_H',
            'KC_J',
            'KC_K',
            'KC_L',
            'KC_SCLN',
            'KC_QUOT',
            'KC_LSFT',
            'KC_Z',
            'KC_X',
            'KC_C',
            'KC_V',
            'KC_B',
            'KC_N',
            'KC_M',
            'KC_COMM',
            'KC_DOT',
            'KC_SLSH',
            'KC_ESC',
            'KC_LGUI',
            'MO(1)',
            'KC_SPC',
            'KC_ENT',
            'MO(1)',
            'KC_RALT',
          ],
          [
            'KC_GRV',
            'KC_1',
            'KC_2',
            'KC_3',
            'KC_4',
            'KC_5',
            'KC_6',
            'KC_7',
            'KC_8',
            'KC_9',
            'KC_0',
            'KC_BSPC',
            'KC_LCTL',
            'KC_MINS',
            'KC_EQL',
            'KC_LBRC',
            'KC_RBRC',
            'KC_BSLS',
            'KC_LEFT',
            'KC_DOWN',
            'KC_UP',
            'KC_RGHT',
            'KC_SCLN',
            'KC_QUOT',
            'KC_LSFT',
            'KC_EXLM',
            'KC_AT',
            'KC_HASH',
            'KC_DLR',
            'KC_PERC',
            'KC_CIRC',
            'KC_AMPR',
            'KC_ASTR',
            'KC_LPRN',
            'KC_RPRN',
            'KC_DEL',
            'KC_TRNS',
            'KC_TRNS',
            'KC_SPC',
            'KC_ENT',
            'KC_TRNS',
            'KC_TRNS',
          ],
        ],
      },
      null,
      2
    ),
  },
  vial: {
    label: 'Try Vial .vil sample',
    filename: 'corne_vial_sample.vil',
    content: JSON.stringify(
      {
        name: 'Corne Vial Sample',
        version: 1,
        uid: 4242,
        layout: [
          [
            ['KC_TAB', 'KC_Q', 'KC_W', 'KC_E', 'KC_R', 'KC_T'],
            ['KC_LCTL', 'LGUI_T(KC_A)', 'KC_S', 'KC_D', 'LCTL_T(KC_F)', 'KC_G'],
            ['KC_LSFT', 'KC_Z', 'KC_X', 'KC_C', 'KC_V', 'KC_B'],
            ['-1', '-1', '-1', 'KC_LGUI', 'MO(1)', 'LT1(KC_SPC)'],
            ['KC_BSPC', 'KC_P', 'KC_O', 'KC_I', 'KC_U', 'KC_Y'],
            ['KC_QUOT', 'KC_SCLN', 'KC_L', 'KC_K', 'KC_J', 'KC_H'],
            ['KC_ESC', 'KC_SLSH', 'KC_DOT', 'KC_COMM', 'KC_M', 'KC_N'],
            ['KC_ENT', 'LT(1, KC_SPC)', 'MO(1)', '-1', '-1', '-1'],
          ],
          [
            ['KC_GRV', 'KC_1', 'KC_2', 'KC_3', 'KC_4', 'KC_5'],
            ['KC_LCTL', 'KC_MINS', 'KC_EQL', 'KC_LBRC', 'KC_RBRC', 'KC_BSLS'],
            ['KC_LSFT', 'KC_F1', 'KC_F2', 'KC_F3', 'KC_F4', 'KC_F5'],
            ['-1', '-1', '-1', 'KC_TRNS', 'KC_TRNS', 'KC_SPC'],
            ['KC_BSPC', 'KC_0', 'KC_9', 'KC_8', 'KC_7', 'KC_6'],
            ['KC_QUOT', 'KC_SCLN', 'KC_RIGHT', 'KC_UP', 'KC_DOWN', 'KC_LEFT'],
            ['KC_DEL', 'KC_RPRN', 'KC_LPRN', 'KC_ASTR', 'KC_AMPR', 'KC_CIRC'],
            ['KC_ENT', 'KC_TRNS', 'KC_TRNS', '-1', '-1', '-1'],
          ],
        ],
      },
      null,
      2
    ),
  },
  zmk: {
    label: 'Try ZMK .keymap sample',
    filename: 'corne_zmk_sample.keymap',
    content: `/ {
  behaviors {
    hml: home_row_left {
      compatible = "zmk,behavior-hold-tap";
      #binding-cells = <2>;
      bindings = <&kp>, <&kp>;
    };
  };

  keymap {
    compatible = "zmk,keymap";

    default_layer {
      display-name = "Base";
      bindings = <
        &kp TAB   &kp Q &kp W &kp E &kp R &kp T   &kp Y &kp U &kp I     &kp O   &kp P    &kp BSPC
        &kp LCTRL &hml LGUI A &kp S &kp D &kp F &kp G   &kp H &kp J &kp K &kp L   &kp SEMI &kp SQT
        &kp LSHFT &kp Z &kp X &kp C &kp V &kp B   &kp N &kp M &kp COMMA &kp DOT &kp FSLH &kp ESC
                        &kp LGUI &mo 1 &kp SPACE  &kp RET &lt 1 SPC &kp RALT
      >;
    };

    lower_layer {
      display-name = "Lower";
      bindings = <
        &kp GRAVE &kp N1   &kp N2 &kp N3   &kp N4   &kp N5     &kp N6    &kp N7   &kp N8   &kp N9    &kp N0   &kp BSPC
        &kp LCTRL &kp MINUS &kp EQUAL &kp LBKT &kp RBKT &kp BSLH &kp LEFT &kp DOWN &kp UP   &kp RIGHT &kp SEMI &kp SQT
        &kp LSHFT &kp LS(N1) &kp AT &kp HASH &kp DLLR &kp PRCNT &kp CARET &kp AMPS &kp ASTRK &kp LPAR &kp RPAR &kp DEL
                        &trans &trans &kp SPACE  &kp RET &trans &trans
      >;
    };
  };
};`,
  },
};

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
