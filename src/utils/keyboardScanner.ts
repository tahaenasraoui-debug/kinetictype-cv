import type { CalibrationQuad, CameraOrientation, CustomKeyDef } from '../types';
import { assignFingersByGeometry } from './customLayouts';
import { applyHomography, computeHomography, invertHomography } from './homography';

export interface ScanOptions {
  expectedRows: 'auto' | 3 | 4 | 5 | 6;
  sensitivity: number; // 0.2 .. 1.0 (higher = finds weaker keycap seams)
  detectSplit: boolean;
}

const DEFAULT_SCAN_OPTIONS: ScanOptions = {
  expectedRows: 'auto',
  sensitivity: 0.6,
  detectSplit: true,
};

interface TemplateCell {
  code: string;
  label: string;
  shiftLabel?: string;
  chars: string[];
}

const ROW_STARTERS: TemplateCell[][] = [
  [
    { code: 'Backquote', label: '`', shiftLabel: '~', chars: ['`', '~'] },
    { code: 'Digit1', label: '1', shiftLabel: '!', chars: ['1', '!'] },
    { code: 'Digit2', label: '2', shiftLabel: '@', chars: ['2', '@'] },
    { code: 'Digit3', label: '3', shiftLabel: '#', chars: ['3', '#'] },
    { code: 'Digit4', label: '4', shiftLabel: '$', chars: ['4', '$'] },
    { code: 'Digit5', label: '5', shiftLabel: '%', chars: ['5', '%'] },
    { code: 'Digit6', label: '6', shiftLabel: '^', chars: ['6', '^'] },
    { code: 'Digit7', label: '7', shiftLabel: '&', chars: ['7', '&'] },
    { code: 'Digit8', label: '8', shiftLabel: '*', chars: ['8', '*'] },
    { code: 'Digit9', label: '9', shiftLabel: '(', chars: ['9', '('] },
    { code: 'Digit0', label: '0', shiftLabel: ')', chars: ['0', ')'] },
    { code: 'Minus', label: '-', shiftLabel: '_', chars: ['-', '_'] },
    { code: 'Equal', label: '=', shiftLabel: '+', chars: ['=', '+'] },
    { code: 'Backspace', label: 'Bksp', chars: [] },
  ],
  [
    { code: 'Tab', label: 'Tab', chars: ['\t'] },
    { code: 'KeyQ', label: 'Q', chars: ['q', 'Q'] },
    { code: 'KeyW', label: 'W', chars: ['w', 'W'] },
    { code: 'KeyE', label: 'E', chars: ['e', 'E'] },
    { code: 'KeyR', label: 'R', chars: ['r', 'R'] },
    { code: 'KeyT', label: 'T', chars: ['t', 'T'] },
    { code: 'KeyY', label: 'Y', chars: ['y', 'Y'] },
    { code: 'KeyU', label: 'U', chars: ['u', 'U'] },
    { code: 'KeyI', label: 'I', chars: ['i', 'I'] },
    { code: 'KeyO', label: 'O', chars: ['o', 'O'] },
    { code: 'KeyP', label: 'P', chars: ['p', 'P'] },
    { code: 'BracketLeft', label: '[', shiftLabel: '{', chars: ['[', '{'] },
    { code: 'BracketRight', label: ']', shiftLabel: '}', chars: [']', '}'] },
    { code: 'Backslash', label: '\\', shiftLabel: '|', chars: ['\\', '|'] },
  ],
  [
    { code: 'CapsLock', label: 'Caps', chars: [] },
    { code: 'KeyA', label: 'A', chars: ['a', 'A'] },
    { code: 'KeyS', label: 'S', chars: ['s', 'S'] },
    { code: 'KeyD', label: 'D', chars: ['d', 'D'] },
    { code: 'KeyF', label: 'F', chars: ['f', 'F'] },
    { code: 'KeyG', label: 'G', chars: ['g', 'G'] },
    { code: 'KeyH', label: 'H', chars: ['h', 'H'] },
    { code: 'KeyJ', label: 'J', chars: ['j', 'J'] },
    { code: 'KeyK', label: 'K', chars: ['k', 'K'] },
    { code: 'KeyL', label: 'L', chars: ['l', 'L'] },
    { code: 'Semicolon', label: ';', shiftLabel: ':', chars: [';', ':'] },
    { code: 'Quote', label: "'", shiftLabel: '"', chars: ["'", '"'] },
    { code: 'Enter', label: 'Enter', chars: ['\n'] },
  ],
  [
    { code: 'ShiftLeft', label: 'Shift', chars: [] },
    { code: 'KeyZ', label: 'Z', chars: ['z', 'Z'] },
    { code: 'KeyX', label: 'X', chars: ['x', 'X'] },
    { code: 'KeyC', label: 'C', chars: ['c', 'C'] },
    { code: 'KeyV', label: 'V', chars: ['v', 'V'] },
    { code: 'KeyB', label: 'B', chars: ['b', 'B'] },
    { code: 'KeyN', label: 'N', chars: ['n', 'N'] },
    { code: 'KeyM', label: 'M', chars: ['m', 'M'] },
    { code: 'Comma', label: ',', shiftLabel: '<', chars: [',', '<'] },
    { code: 'Period', label: '.', shiftLabel: '>', chars: ['.', '>'] },
    { code: 'Slash', label: '/', shiftLabel: '?', chars: ['/', '?'] },
    { code: 'ShiftRight', label: 'Shift', chars: [] },
  ],
  [
    { code: 'ControlLeft', label: 'Ctrl', chars: [] },
    { code: 'MetaLeft', label: 'Gui', chars: [] },
    { code: 'AltLeft', label: 'Alt', chars: [] },
    { code: 'Space', label: 'Space', chars: [' '] },
    { code: 'AltRight', label: 'Alt', chars: [] },
    { code: 'Fn', label: 'Fn', chars: [] },
    { code: 'ControlRight', label: 'Ctrl', chars: [] },
  ],
];

export function rectifySourceToGrayscale(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  quad: CalibrationQuad,
  outW = 360,
  outH = 120,
  orientation?: Pick<CameraOrientation, 'mirrorX' | 'flip180'>
): Float32Array | null {
  const srcW =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
        ? source.naturalWidth || source.width
        : source.width;
  const srcH =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
        ? source.naturalHeight || source.height
        : source.height;

  if (!srcW || !srcH) return null;

  const capCanvas = document.createElement('canvas');
  capCanvas.width = Math.min(960, srcW);
  capCanvas.height = Math.round((capCanvas.width * srcH) / srcW);
  const ctx = capCanvas.getContext('2d');
  if (!ctx) return null;

  ctx.save();
  if (orientation?.flip180) {
    ctx.translate(capCanvas.width, capCanvas.height);
    ctx.scale(-1, -1);
  }
  if (orientation?.mirrorX) {
    ctx.translate(capCanvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0, capCanvas.width, capCanvas.height);
  ctx.restore();

  const img = ctx.getImageData(0, 0, capCanvas.width, capCanvas.height).data;
  const H = computeHomography(quad);
  const Hinv = H ? invertHomography(H) : null;
  if (!Hinv) return null;

  const cw = capCanvas.width;
  const ch = capCanvas.height;
  const gray = new Float32Array(outW * outH);

  for (let y = 0; y < outH; y++) {
    const ny = (y + 0.5) / outH;
    for (let x = 0; x < outW; x++) {
      const nx = (x + 0.5) / outW;
      const pt = applyHomography(Hinv, { x: nx, y: ny });
      const sx = Math.max(0, Math.min(cw - 1.001, pt.x * cw));
      const sy = Math.max(0, Math.min(ch - 1.001, pt.y * ch));
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const fx = sx - x0;
      const fy = sy - y0;

      const sampleLum = (px: number, py: number) => {
        const idx = (py * cw + px) * 4;
        return 0.299 * img[idx] + 0.587 * img[idx + 1] + 0.114 * img[idx + 2];
      };

      const l00 = sampleLum(x0, y0);
      const l10 = sampleLum(x0 + 1, y0);
      const l01 = sampleLum(x0, y0 + 1);
      const l11 = sampleLum(x0 + 1, y0 + 1);
      const top = l00 + (l10 - l00) * fx;
      const bot = l01 + (l11 - l01) * fx;
      gray[y * outW + x] = top + (bot - top) * fy;
    }
  }

  return gray;
}

function chooseTemplateCell(
  rowIndex: number,
  totalRows: number,
  colRatio: number,
  isSpaceCandidate: boolean
): TemplateCell {
  if (isSpaceCandidate) {
    return { code: 'Space', label: 'Space', chars: [' '] };
  }
  // Map 4 rows to QWERTY..Bottom, 5 rows to Num..Bottom, 3 rows to Top/Home/Bottom alpha
  let mappedRowIdx = rowIndex;
  if (totalRows <= 3) {
    mappedRowIdx = Math.min(3, rowIndex + 1);
  } else if (totalRows === 4) {
    mappedRowIdx = rowIndex + 1;
  } else if (totalRows === 6) {
    mappedRowIdx = rowIndex === 0 ? 0 : Math.min(4, rowIndex - 1);
  }
  const templateRow = ROW_STARTERS[Math.max(0, Math.min(ROW_STARTERS.length - 1, mappedRowIdx))];
  const idx = Math.max(
    0,
    Math.min(templateRow.length - 1, Math.round(colRatio * (templateRow.length - 1)))
  );
  return templateRow[idx];
}

function segmentBandHorizontal(
  colEdge: Float32Array,
  xStart: number,
  xEnd: number,
  unitPx: number,
  sensitivity: number
): Array<{ x0: number; x1: number }> {
  const span = xEnd - xStart;
  if (span < unitPx * 1.4) {
    return [{ x0: xStart, x1: xEnd }];
  }

  // Compute baseline energy inside band
  let sum = 0;
  let maxVal = 0;
  for (let x = xStart + 2; x < xEnd - 2; x++) {
    sum += colEdge[x];
    if (colEdge[x] > maxVal) maxVal = colEdge[x];
  }
  const mean = sum / Math.max(1, span - 4);
  const threshold = mean + (maxVal - mean) * (1 - sensitivity) * 0.52;

  const seams: number[] = [xStart];
  const minStep = Math.max(4, Math.round(unitPx * 0.65));

  let cursor = xStart;
  while (xEnd - cursor > unitPx * 1.35) {
    const searchFrom = Math.min(xEnd - minStep, cursor + minStep);
    const searchTo = Math.min(xEnd - minStep, Math.round(cursor + unitPx * 2.5));
    let bestX = Math.min(xEnd - minStep, Math.round(cursor + unitPx));
    let bestScore = -1;

    for (let x = searchFrom; x <= searchTo; x++) {
      // Score prefers strong edge peak near expected integer multiple of unitPx
      const distUnits = (x - cursor) / unitPx;
      const nearestInt = Math.max(1, Math.round(distUnits));
      const alignBonus = 1 - Math.min(0.4, Math.abs(distUnits - nearestInt) * 0.6);
      const score = colEdge[x] * alignBonus;
      if (score > bestScore && colEdge[x] >= threshold * 0.72) {
        bestScore = score;
        bestX = x;
      }
    }

    seams.push(bestX);
    cursor = bestX;
  }
  seams.push(xEnd);

  const cells: Array<{ x0: number; x1: number }> = [];
  for (let i = 1; i < seams.length; i++) {
    cells.push({ x0: seams[i - 1], x1: seams[i] });
  }
  return cells;
}

export function detectKeycapsFromGrayscale(
  gray: Float32Array,
  width: number,
  height: number,
  options?: Partial<ScanOptions>
): { keys: CustomKeyDef[]; isSplit: boolean; detectedRows: number } {
  const opts: ScanOptions = { ...DEFAULT_SCAN_OPTIONS, ...options };
  const sensitivity = Math.max(0.15, Math.min(1, opts.sensitivity));

  const gxMap = new Float32Array(width * height);
  const gyMap = new Float32Array(width * height);
  const rowEdge = new Float32Array(height);
  const colActivity = new Float32Array(width);

  for (let y = 1; y < height - 1; y++) {
    let rowSumY = 0;
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const gx =
        -gray[(y - 1) * width + (x - 1)] +
        gray[(y - 1) * width + (x + 1)] +
        -2 * gray[y * width + (x - 1)] +
        2 * gray[y * width + (x + 1)] +
        -gray[(y + 1) * width + (x - 1)] +
        gray[(y + 1) * width + (x + 1)];
      const gy =
        -gray[(y - 1) * width + (x - 1)] -
        2 * gray[(y - 1) * width + x] -
        gray[(y - 1) * width + (x + 1)] +
        gray[(y + 1) * width + (x - 1)] +
        2 * gray[(y + 1) * width + x] +
        gray[(y + 1) * width + (x + 1)];
      const ax = Math.abs(gx);
      const ay = Math.abs(gy);
      gxMap[idx] = ax;
      gyMap[idx] = ay;
      rowSumY += ay;
      colActivity[x] += ax;
    }
    rowEdge[y] = rowSumY / Math.max(1, width - 2);
  }

  // Smooth horizontal row-edge profile slightly
  const smoothedRow = new Float32Array(height);
  for (let y = 1; y < height - 1; y++) {
    smoothedRow[y] = (rowEdge[y - 1] + 2 * rowEdge[y] + rowEdge[y + 1]) / 4;
  }

  // Determine row count R in [3, 4, 5, 6]
  let detectedRows = 5;
  if (opts.expectedRows === 'auto') {
    let bestScore = -Infinity;
    for (const candidate of [3, 4, 5, 6]) {
      let seamStrength = 0;
      for (let r = 1; r < candidate; r++) {
        const yTarget = Math.round((r * height) / candidate);
        let localPeak = 0;
        for (let dy = -3; dy <= 3; dy++) {
          const yy = Math.max(1, Math.min(height - 2, yTarget + dy));
          if (smoothedRow[yy] > localPeak) localPeak = smoothedRow[yy];
        }
        seamStrength += localPeak;
      }
      const avgSeam = seamStrength / (candidate - 1);
      // Slight preference toward standard 4-5 row counts unless 3/6 boundaries are decisively sharper
      const prior = candidate === 5 ? 1.06 : candidate === 4 ? 1.02 : 0.94;
      if (avgSeam * prior > bestScore) {
        bestScore = avgSeam * prior;
        detectedRows = candidate;
      }
    }
  } else {
    detectedRows = opts.expectedRows;
  }

  // Refine row boundary Y positions around evenly spaced anchors
  const rowBounds: number[] = [0];
  for (let r = 1; r < detectedRows; r++) {
    const nominal = Math.round((r * height) / detectedRows);
    const searchRad = Math.max(3, Math.round(height / (detectedRows * 4)));
    let bestY = nominal;
    let bestVal = -1;
    for (let y = nominal - searchRad; y <= nominal + searchRad; y++) {
      if (y > rowBounds[rowBounds.length - 1] + 6 && y < height - 6 && smoothedRow[y] > bestVal) {
        bestVal = smoothedRow[y];
        bestY = y;
      }
    }
    rowBounds.push(bestY);
  }
  rowBounds.push(height);

  // Detect central split gap if enabled
  let isSplit = false;
  let splitStartPx = Math.round(width * 0.45);
  let splitEndPx = Math.round(width * 0.55);

  if (opts.detectSplit) {
    const actSamples = Array.from(colActivity).sort((a, b) => a - b);
    const medianAct = actSamples[Math.floor(actSamples.length * 0.65)] || 1;
    const quietThreshold = medianAct * 0.34;
    const xSearchStart = Math.round(width * 0.32);
    const xSearchEnd = Math.round(width * 0.68);

    let runStart = -1;
    let bestLen = 0;
    let bestS = splitStartPx;
    let bestE = splitEndPx;
    for (let x = xSearchStart; x <= xSearchEnd; x++) {
      if (colActivity[x] < quietThreshold) {
        if (runStart === -1) runStart = x;
      } else if (runStart !== -1) {
        const len = x - runStart;
        if (len > bestLen) {
          bestLen = len;
          bestS = runStart;
          bestE = x;
        }
        runStart = -1;
      }
    }
    if (runStart !== -1) {
      const len = xSearchEnd - runStart;
      if (len > bestLen) {
        bestLen = len;
        bestS = runStart;
        bestE = xSearchEnd;
      }
    }

    if (bestLen >= Math.max(12, width * 0.08)) {
      isSplit = true;
      splitStartPx = bestS;
      splitEndPx = bestE;
    }
  }

  // Nominal 1U pixel width based on ~14-15U keyboard width (or ~12U if 3/4 rows without split)
  const estCols = isSplit ? 14.5 : detectedRows <= 4 ? 12 : 15;
  const nominalUnitPx = Math.max(10, width / estCols);
  const rawBoxes: Array<{
    x0: number;
    x1: number;
    row: number;
    isHalfLeft: boolean;
  }> = [];

  for (let r = 0; r < detectedRows; r++) {
    const y0 = rowBounds[r];
    const y1 = rowBounds[r + 1];
    const rowEdgeHoriz = new Float32Array(width);
    const iy0 = y0 + Math.max(1, Math.floor((y1 - y0) * 0.18));
    const iy1 = y1 - Math.max(1, Math.floor((y1 - y0) * 0.18));
    for (let x = 1; x < width - 1; x++) {
      let s = 0;
      for (let y = iy0; y < iy1; y++) {
        s += gxMap[y * width + x];
      }
      rowEdgeHoriz[x] = s / Math.max(1, iy1 - iy0);
    }

    if (isSplit) {
      const leftCells = segmentBandHorizontal(
        rowEdgeHoriz,
        0,
        splitStartPx,
        nominalUnitPx,
        sensitivity
      );
      const rightCells = segmentBandHorizontal(
        rowEdgeHoriz,
        splitEndPx,
        width,
        nominalUnitPx,
        sensitivity
      );
      leftCells.forEach((c) => rawBoxes.push({ ...c, row: r, isHalfLeft: true }));
      rightCells.forEach((c) => rawBoxes.push({ ...c, row: r, isHalfLeft: false }));
    } else {
      const cells = segmentBandHorizontal(rowEdgeHoriz, 0, width, nominalUnitPx, sensitivity);
      cells.forEach((c) =>
        rawBoxes.push({ ...c, row: r, isHalfLeft: (c.x0 + c.x1) / 2 < width / 2 })
      );
    }
  }

  // Convert pixel boxes to clean U coordinates snapped to 0.25U
  const sortedWidths = rawBoxes.map((b) => b.x1 - b.x0).sort((a, b) => a - b);
  const medianW = sortedWidths[Math.floor(sortedWidths.length * 0.45)] || nominalUnitPx;
  const unitPx = Math.max(8, medianW);

  const keys: CustomKeyDef[] = rawBoxes.map((box, idx) => {
    const rowTotalBoxes = rawBoxes.filter((b) => b.row === box.row);
    const posInRow = rowTotalBoxes.indexOf(box);
    const colRatio = rowTotalBoxes.length > 1 ? posInRow / (rowTotalBoxes.length - 1) : 0.5;
    const xU = Number((Math.round((box.x0 / unitPx) * 4) / 4).toFixed(2));
    const wU = Math.max(
      0.75,
      Number((Math.round(((box.x1 - box.x0) / unitPx) * 4) / 4).toFixed(2))
    );
    const isBottomRow = box.row === detectedRows - 1;
    const isSpaceCandidate =
      isBottomRow && (wU >= 2.25 || (!isSplit && colRatio >= 0.3 && colRatio <= 0.6));
    const cell = chooseTemplateCell(box.row, detectedRows, colRatio, isSpaceCandidate);

    return {
      id: `scan_${idx}`,
      code: cell.code,
      label: cell.label,
      shiftLabel: cell.shiftLabel,
      chars: cell.chars,
      x: xU,
      y: box.row,
      w: wU,
      h: 1,
      finger: 'L-Index',
      row: box.row,
      isHoming: cell.code === 'KeyF' || cell.code === 'KeyJ',
    };
  });

  return {
    keys: assignFingersByGeometry(keys, isSplit),
    isSplit,
    detectedRows,
  };
}
