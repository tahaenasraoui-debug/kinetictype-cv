import { describe, expect, it } from 'vitest';
import type { CalibrationFineTune, HandLandmarkFrame, Point3D } from '../types';
import { computeHomography } from './homography';
import { buildKeyboardKeys } from './qwertyLayout';
import {
  describeHandView,
  HandRingBuffer,
  assignHandLandmarks,
  classifyStrikingFinger,
  computeUlnarDeviationDeg,
  projectFingertips,
} from './sensorFusion';

function makeHand(tipOverrides: Partial<Record<number, Point3D>> = {}): Point3D[] {
  const pts: Point3D[] = Array.from({ length: 21 }, (_, idx) => ({
    x: 0.5,
    y: idx === 9 ? 0.5 : 0.7,
    z: 0,
  }));
  for (const [idxStr, pt] of Object.entries(tipOverrides)) {
    const idx = Number(idxStr);
    if (pt) pts[idx] = pt;
  }
  return pts;
}

const IDENTITY_H = computeHomography({
  topLeft: { x: 0, y: 0 },
  topRight: { x: 1, y: 0 },
  bottomRight: { x: 1, y: 1 },
  bottomLeft: { x: 0, y: 1 },
})!;

const ZERO_FINE_TUNE: CalibrationFineTune = {
  offsetX: 0,
  offsetY: 0,
  parallaxFactor: 0,
};

describe('HandRingBuffer', () => {
  it('handles empty buffer, eviction at maxCapacity, hasBracket, and clear()', () => {
    const buf = new HandRingBuffer(3);
    expect(buf.getLatest()).toBeNull();
    expect(buf.getLatestTimestamp()).toBeNull();
    expect(buf.hasBracket(100)).toBe(false);
    expect(buf.interpolateAt(100)).toBeNull();
    expect(buf.getRecentWindow(500, 1000)).toEqual([]);
    expect(buf.estimateZVelocities(100)).toEqual({});

    buf.push({ timestamp: 10, leftLandmarks: makeHand(), rightLandmarks: null });
    expect(buf.hasBracket(10)).toBe(false);
    buf.push({ timestamp: 20, leftLandmarks: makeHand(), rightLandmarks: null });
    buf.push({ timestamp: 30, leftLandmarks: makeHand(), rightLandmarks: null });
    buf.push({ timestamp: 40, leftLandmarks: makeHand(), rightLandmarks: null });

    expect(buf.getLatest()?.timestamp).toBe(40);
    expect(buf.getLatestTimestamp()).toBe(40);
    expect(buf.hasBracket(25)).toBe(true);
    expect(buf.hasBracket(45)).toBe(false);
    expect(buf.getRecentWindow(100, 100).map((f) => f.timestamp)).toEqual([20, 30, 40]);

    buf.clear();
    expect(buf.getLatest()).toBeNull();
  });

  it('interpolates landmarks temporally and clamps out-of-range timestamps', () => {
    const buf = new HandRingBuffer(10);
    const frameA: HandLandmarkFrame = {
      timestamp: 100,
      leftLandmarks: makeHand({ 8: { x: 0.2, y: 0.4, z: 0.0 } }),
      rightLandmarks: null,
    };
    const frameB: HandLandmarkFrame = {
      timestamp: 200,
      leftLandmarks: makeHand({ 8: { x: 0.6, y: 0.8, z: 0.08 } }),
      rightLandmarks: makeHand({ 8: { x: 0.7, y: 0.5, z: 0.02 } }),
    };

    buf.push(frameA);
    expect(buf.interpolateAt(150)?.timestamp).toBe(100);

    buf.push(frameB);
    expect(buf.interpolateAt(50)?.timestamp).toBe(100);
    expect(buf.interpolateAt(250)?.timestamp).toBe(200);

    const mid = buf.interpolateAt(125);
    expect(mid).not.toBeNull();
    expect(mid!.leftLandmarks![8].x).toBeCloseTo(0.3, 5);
    expect(mid!.leftLandmarks![8].y).toBeCloseTo(0.5, 5);
    expect(mid!.leftLandmarks![8].z).toBeCloseTo(0.02, 5);
    expect(mid!.rightLandmarks![8].x).toBeCloseTo(0.7, 5);
  });

  it('knows when its newest frame is too old to describe a keystroke', () => {
    const buf = new HandRingBuffer(10);
    expect(buf.isFreshAt(100)).toBe(false);
    buf.push({ timestamp: 1000, leftLandmarks: null, rightLandmarks: null });
    expect(buf.isFreshAt(1100)).toBe(true);
    expect(buf.isFreshAt(3000)).toBe(false);
  });

  it('estimates downward z-velocity over the 45ms window before targetTs', () => {
    const buf = new HandRingBuffer(10);
    buf.push({
      timestamp: 100,
      leftLandmarks: makeHand({ 8: { x: 0.3, y: 0.5, z: -0.02 } }),
      rightLandmarks: makeHand({ 12: { x: 0.6, y: 0.5, z: 0.0 } }),
    });
    buf.push({
      timestamp: 145,
      leftLandmarks: makeHand({ 8: { x: 0.3, y: 0.5, z: 0.03 } }),
      rightLandmarks: makeHand({ 12: { x: 0.6, y: 0.5, z: -0.01 } }),
    });

    const vels = buf.estimateZVelocities(145);
    expect(vels['L-Index']).toBeCloseTo(0.05, 5);
    expect(vels['R-Middle']).toBeCloseTo(-0.01, 5);
  });
});

describe('assignHandLandmarks', () => {
  it('applies mirrorX, flip180, and swapHands transformations', () => {
    const handA = makeHand({ 0: { x: 0.2, y: 0.8, z: 0 } });
    const handB = makeHand({ 0: { x: 0.8, y: 0.8, z: 0 } });

    const normal = assignHandLandmarks([handA, handB], ['Left', 'Right'], {
      mirrorX: false,
      flip180: false,
      swapHands: false,
    });
    expect(normal.leftLandmarks![0].x).toBeCloseTo(0.2, 5);
    expect(normal.rightLandmarks![0].x).toBeCloseTo(0.8, 5);

    const mirroredSwapped = assignHandLandmarks([handA, handB], ['Left', 'Right'], {
      mirrorX: true,
      flip180: false,
      swapHands: true,
    });
    expect(mirroredSwapped.leftLandmarks![0].x).toBeCloseTo(0.2, 5);
    expect(mirroredSwapped.rightLandmarks![0].x).toBeCloseTo(0.8, 5);

    const flipped = assignHandLandmarks([handA], ['Left'], {
      mirrorX: false,
      flip180: true,
      swapHands: false,
    });
    expect(flipped.leftLandmarks![0].x).toBeCloseTo(0.8, 5);
    expect(flipped.leftLandmarks![0].y).toBeCloseTo(0.2, 5);
    expect(flipped.leftLandmarks![0].z).toBeCloseTo(0, 5);
    expect(flipped.rightLandmarks).toBeNull();
  });

  it('disambiguates spatially by wrist X when MediaPipe assigns duplicate labels', () => {
    const leftSide = makeHand({ 0: { x: 0.25, y: 0.7, z: 0 } });
    const rightSide = makeHand({ 0: { x: 0.75, y: 0.7, z: 0 } });

    const assigned = assignHandLandmarks([rightSide, leftSide], ['Right', 'Right'], {
      mirrorX: false,
      flip180: false,
      swapHands: false,
    });
    expect(assigned.leftLandmarks).not.toBeNull();
    expect(assigned.rightLandmarks).not.toBeNull();
    expect(assigned.leftLandmarks![0].x).toBeCloseTo(0.25, 5);
    expect(assigned.rightLandmarks![0].x).toBeCloseTo(0.75, 5);
  });
});

describe('sensorFusion projection & classification', () => {
  const keys = buildKeyboardKeys('QWERTY_ANSI');
  const isoKeys = buildKeyboardKeys('QWERTY_ISO');
  const keyF = keys.find((k) => k.code === 'KeyF')!;
  const keySpace = keys.find((k) => k.code === 'Space')!;
  const isoEnter = isoKeys.find((k) => k.code === 'Enter')!;

  it('projects fingertips and detects wrong-finger strikes accurately', () => {
    const frame: HandLandmarkFrame = {
      timestamp: 200,
      leftLandmarks: makeHand({
        8: { x: 0.1, y: 0.5, z: 0 },
      }),
      rightLandmarks: makeHand({
        8: { x: keyF.x + keyF.w / 2, y: keyF.y + keyF.h / 2, z: 0 },
      }),
    };

    const projections = projectFingertips(frame, IDENTITY_H, ZERO_FINE_TUNE);
    expect(classifyStrikingFinger(keyF, projections)).toBe('R-Index');
  });

  it('uses z-velocity plunge bonus to break ties between nearby fingers', () => {
    const cx = keyF.x + keyF.w / 2;
    const cy = keyF.y + keyF.h / 2;
    const frame: HandLandmarkFrame = {
      timestamp: 200,
      leftLandmarks: makeHand({
        8: { x: cx + 0.01, y: cy, z: 0 },
        12: { x: cx, y: cy, z: 0 },
      }),
      rightLandmarks: null,
    };

    const projections = projectFingertips(frame, IDENTITY_H, ZERO_FINE_TUNE, {
      'L-Index': 0.04,
      'L-Middle': 0.0,
    });
    expect(classifyStrikingFinger(keyF, projections)).toBe('L-Index');
  });

  it('says whether the camera can see hands over the keyboard', () => {
    const over = makeHand({ 8: { x: 0.5, y: 0.5, z: 0 } });
    const off = Array.from({ length: 21 }, () => ({ x: 3, y: 3, z: 0 }));
    const view = (left: Point3D[] | null, right: Point3D[] | null) =>
      describeHandView(
        { timestamp: 0, leftLandmarks: left, rightLandmarks: right },
        IDENTITY_H,
        ZERO_FINE_TUNE
      );
    expect(view(null, null)).toBe('none');
    expect(view(over, null)).toBe('one');
    expect(view(over, over)).toBe('both');
    expect(view(off, off)).toBe('off-keyboard');
    expect(describeHandView(null, IDENTITY_H, ZERO_FINE_TUNE)).toBe('none');
  });

  it('reports no finger when no hand is visible', () => {
    expect(classifyStrikingFinger(keyF, [])).toBeNull();
  });

  it('reports no finger when every visible fingertip is far from the struck key', () => {
    const farAway = Object.fromEntries(
      [4, 8, 12, 16, 20].map((i) => [i, { x: 0.95, y: 0.9, z: 0 }])
    );
    const frame: HandLandmarkFrame = {
      timestamp: 200,
      leftLandmarks: makeHand(farAway),
      rightLandmarks: makeHand(farAway),
    };
    const projections = projectFingertips(frame, IDENTITY_H, ZERO_FINE_TUNE);
    expect(classifyStrikingFinger(keyF, projections)).toBeNull();
  });

  it('does not blame the visible hand for a key the hidden hand struck', () => {
    // Only the right hand is in frame, resting on J: one and a half keys from H, two from G.
    const keyG = keys.find((k) => k.code === 'KeyG')!;
    const keyJ = keys.find((k) => k.code === 'KeyJ')!;
    const onJ = { x: keyJ.x + keyJ.w / 2, y: keyJ.y + keyJ.h / 2, z: 0 };
    const frame: HandLandmarkFrame = {
      timestamp: 200,
      leftLandmarks: null,
      rightLandmarks: makeHand({ 4: onJ, 8: onJ, 12: onJ, 16: onJ, 20: onJ }),
    };
    const projections = projectFingertips(frame, IDENTITY_H, ZERO_FINE_TUNE);
    expect(classifyStrikingFinger(keyG, projections)).toBeNull();
    expect(classifyStrikingFinger(keyJ, projections)).not.toBeNull();
  });

  it('clamps horizontal distance inside the wide Spacebar span', () => {
    const frame: HandLandmarkFrame = {
      timestamp: 200,
      leftLandmarks: makeHand({
        4: { x: keySpace.x + 0.03, y: keySpace.y + keySpace.h / 2, z: 0 },
      }),
      rightLandmarks: makeHand({
        8: { x: keySpace.x + keySpace.w / 2, y: keySpace.y - 0.1, z: 0 },
      }),
    };

    const projections = projectFingertips(frame, IDENTITY_H, ZERO_FINE_TUNE);
    expect(classifyStrikingFinger(keySpace, projections)).toBe('L-Thumb');
  });

  it('detects strikes on both upper and lower halves of L-shaped ISO Enter', () => {
    const lowerX = isoEnter.isoLowerX! + isoEnter.isoLowerW! / 2;
    const lowerY = isoEnter.y + isoEnter.h * 0.75;
    const frame: HandLandmarkFrame = {
      timestamp: 200,
      leftLandmarks: null,
      rightLandmarks: makeHand({
        20: { x: lowerX, y: lowerY, z: 0 },
        8: { x: 0.55, y: 0.5, z: 0 },
      }),
    };

    const projections = projectFingertips(frame, IDENTITY_H, ZERO_FINE_TUNE);
    expect(classifyStrikingFinger(isoEnter, projections)).toBe('R-Pinky');
  });

  it('computes ulnar deviation angle in raw and calibrated keyboard plane', () => {
    expect(computeUlnarDeviationDeg(null)).toBeNull();
    expect(computeUlnarDeviationDeg([{ x: 0, y: 0, z: 0 }])).toBeNull();

    const straight = makeHand();
    straight[0] = { x: 0.5, y: 0.8, z: 0 };
    straight[9] = { x: 0.5, y: 0.5, z: 0 };
    expect(computeUlnarDeviationDeg(straight)).toBeCloseTo(0, 3);

    const angled = makeHand();
    angled[0] = { x: 0.5, y: 0.8, z: 0 };
    angled[9] = { x: 0.8, y: 0.5, z: 0 };
    expect(computeUlnarDeviationDeg(angled)).toBeCloseTo(45, 3);

    // Rotated camera quad where keyboard vertical tilts in camera space,
    // yet hand aligned straight up keyboard column should read 0 degrees!
    const tiltedH = computeHomography({
      topLeft: { x: 0.2, y: 0.1 },
      topRight: { x: 0.9, y: 0.3 },
      bottomRight: { x: 0.8, y: 0.9 },
      bottomLeft: { x: 0.1, y: 0.7 },
    })!;
    // In camera coords, midpoint of topLeft->topRight is (0.55, 0.2) and bottom midpoint is (0.45, 0.8)
    const alignedToTiltedKb = makeHand();
    alignedToTiltedKb[0] = { x: 0.45, y: 0.8, z: 0 };
    alignedToTiltedKb[9] = { x: 0.55, y: 0.2, z: 0 };
    expect(computeUlnarDeviationDeg(alignedToTiltedKb, tiltedH)).toBeCloseTo(0, 1);
  });
});
