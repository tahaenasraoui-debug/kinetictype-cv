import { describe, expect, it } from 'vitest';
import { detectKeycapsFromGrayscale } from './keyboardScanner';

function buildSyntheticKeyboardImage(
  width: number,
  height: number,
  rows: number,
  cols: number,
  splitGapFraction = 0
): Float32Array {
  const gray = new Float32Array(width * height).fill(210); // light switch-plate gaps

  const gapHalfPx = Math.round((splitGapFraction * width) / 2);
  const center = Math.round(width / 2);

  for (let y = 0; y < height; y++) {
    const rowIdx = Math.floor((y * rows) / height);
    const yInRow = y - (rowIdx * height) / rows;
    const rowH = height / rows;
    const isHorizGap = yInRow < 2 || yInRow > rowH - 2;

    for (let x = 0; x < width; x++) {
      if (gapHalfPx > 0 && Math.abs(x - center) <= gapHalfPx) {
        gray[y * width + x] = 25; // quiet flat center desk surface
        continue;
      }
      if (isHorizGap) continue;

      const colW = width / cols;
      const xInCol = x % colW;
      const isVertGap = xInCol < 2 || xInCol > colW - 2;
      if (!isVertGap) {
        gray[y * width + x] = 45; // dark keycap top
      }
    }
  }

  return gray;
}

describe('keyboardScanner', () => {
  it('segments a 5-row ortholinear/standard keyboard grid from grayscale contrast', () => {
    const img = buildSyntheticKeyboardImage(360, 120, 5, 12, 0);
    const res = detectKeycapsFromGrayscale(img, 360, 120, {
      expectedRows: 'auto',
      detectSplit: true,
      sensitivity: 0.6,
    });

    expect(res.detectedRows).toBe(5);
    expect(res.isSplit).toBe(false);
    expect(res.keys.length).toBeGreaterThanOrEqual(45);
    expect(res.keys.some((k) => k.finger === 'L-Pinky')).toBe(true);
    expect(res.keys.some((k) => k.finger === 'R-Pinky')).toBe(true);
  });

  it('detects a central split gap on split keyboards and assigns left/right halves', () => {
    const img = buildSyntheticKeyboardImage(360, 120, 4, 14, 0.16);
    const res = detectKeycapsFromGrayscale(img, 360, 120, {
      expectedRows: 4,
      detectSplit: true,
      sensitivity: 0.65,
    });

    expect(res.detectedRows).toBe(4);
    expect(res.isSplit).toBe(true);
    expect(res.keys.length).toBeGreaterThanOrEqual(32);

    const minRightX = Math.min(
      ...res.keys.filter((k) => k.finger.startsWith('R-')).map((k) => k.x)
    );
    const maxLeftEnd = Math.max(
      ...res.keys.filter((k) => k.finger.startsWith('L-')).map((k) => k.x + k.w)
    );
    expect(minRightX).toBeGreaterThan(maxLeftEnd);
  });
});
