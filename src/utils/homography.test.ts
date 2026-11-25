import { describe, expect, it } from 'vitest';
import type { CalibrationFineTune, CalibrationQuad, Point2D } from '../types';
import {
  applyHomography,
  autoDetectKeyboardQuad,
  computeHomography,
  invertHomography,
  type Matrix3x3,
} from './homography';

const UNIT_QUAD: CalibrationQuad = {
  topLeft: { x: 0, y: 0 },
  topRight: { x: 1, y: 0 },
  bottomRight: { x: 1, y: 1 },
  bottomLeft: { x: 0, y: 1 },
};

const PERSPECTIVE_QUAD: CalibrationQuad = {
  topLeft: { x: 0.14, y: 0.28 },
  topRight: { x: 0.86, y: 0.28 },
  bottomLeft: { x: 0.10, y: 0.78 },
  bottomRight: { x: 0.90, y: 0.78 },
};

function expectPointClose(actual: Point2D, expected: Point2D, precision = 5) {
  expect(actual.x).toBeCloseTo(expected.x, precision);
  expect(actual.y).toBeCloseTo(expected.y, precision);
}

describe('homography', () => {
  it('computes an identity transform for the unit square quad', () => {
    const H = computeHomography(UNIT_QUAD);
    expect(H).not.toBeNull();

    expectPointClose(applyHomography(H!, { x: 0, y: 0 }), { x: 0, y: 0 });
    expectPointClose(applyHomography(H!, { x: 1, y: 0 }), { x: 1, y: 0 });
    expectPointClose(applyHomography(H!, { x: 1, y: 1 }), { x: 1, y: 1 });
    expectPointClose(applyHomography(H!, { x: 0, y: 1 }), { x: 0, y: 1 });
    expectPointClose(applyHomography(H!, { x: 0.35, y: 0.72 }), { x: 0.35, y: 0.72 });
  });

  it('maps perspective quad corners and midpoints to normalized keyboard coordinates', () => {
    const H = computeHomography(PERSPECTIVE_QUAD);
    expect(H).not.toBeNull();

    expectPointClose(applyHomography(H!, PERSPECTIVE_QUAD.topLeft), { x: 0, y: 0 });
    expectPointClose(applyHomography(H!, PERSPECTIVE_QUAD.topRight), { x: 1, y: 0 });
    expectPointClose(applyHomography(H!, PERSPECTIVE_QUAD.bottomRight), { x: 1, y: 1 });
    expectPointClose(applyHomography(H!, PERSPECTIVE_QUAD.bottomLeft), { x: 0, y: 1 });

    expectPointClose(applyHomography(H!, { x: 0.5, y: 0.28 }), { x: 0.5, y: 0 });
    expectPointClose(applyHomography(H!, { x: 0.5, y: 0.78 }), { x: 0.5, y: 1 });
  });

  it('inverts a homography matrix and accurately round-trips points', () => {
    const H = computeHomography(PERSPECTIVE_QUAD);
    expect(H).not.toBeNull();
    const Hinv = invertHomography(H!);
    expect(Hinv).not.toBeNull();

    const samples: Point2D[] = [
      { x: 0.25, y: 0.4 },
      { x: 0.5, y: 0.52 },
      { x: 0.78, y: 0.65 },
      { x: 0.14, y: 0.28 },
    ];

    for (const pt of samples) {
      const forward = applyHomography(H!, pt);
      const back = applyHomography(Hinv!, forward);
      expectPointClose(back, pt);
    }
  });

  it('returns null for degenerate collinear quads and singular matrices', () => {
    const collinearQuad: CalibrationQuad = {
      topLeft: { x: 0.1, y: 0.5 },
      topRight: { x: 0.3, y: 0.5 },
      bottomRight: { x: 0.6, y: 0.5 },
      bottomLeft: { x: 0.9, y: 0.5 },
    };
    expect(computeHomography(collinearQuad)).toBeNull();

    const singular: Matrix3x3 = [1, 2, 3, 2, 4, 6, 0, 0, 0];
    expect(invertHomography(singular)).toBeNull();
  });

  it('applies fine-tune offsets and hover parallax only for negative zDepth', () => {
    const H = computeHomography(UNIT_QUAD)!;
    const fineTune: CalibrationFineTune = {
      offsetX: 0.02,
      offsetY: -0.01,
      parallaxFactor: 0.1,
    };

    const hovering = applyHomography(H, { x: 0.5, y: 0.5 }, fineTune, -0.2);
    expectPointClose(hovering, { x: 0.52, y: 0.51 });

    const pressed = applyHomography(H, { x: 0.5, y: 0.5 }, fineTune, 0.2);
    expectPointClose(pressed, { x: 0.52, y: 0.49 });
  });

  it('guards against zero projective denominator in applyHomography', () => {
    const zeroW: Matrix3x3 = [1, 0, 0, 0, 1, 0, 0, 0, 0];
    const mapped = applyHomography(zeroW, { x: 0, y: 0 });
    expect(Number.isFinite(mapped.x)).toBe(true);
    expect(Number.isFinite(mapped.y)).toBe(true);
  });

  it('returns null in autoDetectKeyboardQuad when video dimensions are empty', () => {
    const emptyVideo = { videoWidth: 0, videoHeight: 0 } as HTMLVideoElement;
    expect(autoDetectKeyboardQuad(emptyVideo)).toBeNull();
  });
});
