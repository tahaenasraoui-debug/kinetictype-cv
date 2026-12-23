import type {
  CalibrationFineTune,
  CameraOrientation,
  FingerId,
  FingertipProjection,
  HandLandmarkFrame,
  KeyDef,
  LayoutScale,
  Point3D,
} from '../types';
import { type Matrix3x3, applyHomography } from './homography';

const FINGERTIP_MAP: { index: number; left: FingerId; right: FingerId }[] = [
  { index: 4, left: 'L-Thumb', right: 'R-Thumb' },
  { index: 8, left: 'L-Index', right: 'R-Index' },
  { index: 12, left: 'L-Middle', right: 'R-Middle' },
  { index: 16, left: 'L-Ring', right: 'R-Ring' },
  { index: 20, left: 'L-Pinky', right: 'R-Pinky' },
];

/** A frame older than this cannot describe where the hands were at a keystroke. */
const MAX_FRAME_AGE_MS = 250;

/** How far (in key units) a fingertip may sit from the key's edge and still have struck it. */
const MAX_STRIKE_GAP_KEYS = 1.5;

/** Stricter limit when the hand that should have struck the key is out of view. */
const MAX_STRIKE_GAP_OTHER_HAND_KEYS = 0.5;

export class HandRingBuffer {
  private frames: HandLandmarkFrame[] = [];
  private maxCapacity: number;

  constructor(maxCapacity = 180) {
    this.maxCapacity = maxCapacity;
  }

  push(frame: HandLandmarkFrame): void {
    this.frames.push(frame);
    if (this.frames.length > this.maxCapacity) {
      this.frames.shift();
    }
  }

  clear(): void {
    this.frames = [];
  }

  getLatest(): HandLandmarkFrame | null {
    return this.frames.length > 0 ? this.frames[this.frames.length - 1] : null;
  }

  getLatestTimestamp(): number | null {
    return this.frames.length > 0 ? this.frames[this.frames.length - 1].timestamp : null;
  }

  isFreshAt(targetTs: number): boolean {
    const latest = this.getLatestTimestamp();
    return latest !== null && targetTs - latest <= MAX_FRAME_AGE_MS;
  }

  hasBracket(targetTs: number): boolean {
    if (this.frames.length < 2) return false;
    return (
      this.frames[0].timestamp <= targetTs &&
      this.frames[this.frames.length - 1].timestamp >= targetTs
    );
  }

  getRecentWindow(windowMs: number, endTimestamp: number): HandLandmarkFrame[] {
    const startTs = endTimestamp - windowMs;
    return this.frames.filter((f) => f.timestamp >= startTs && f.timestamp <= endTimestamp);
  }

  /**
   * Temporally interpolates all 21 landmarks for both hands to the exact target timestamp.
   */
  interpolateAt(targetTs: number): HandLandmarkFrame | null {
    if (this.frames.length === 0) return null;
    if (this.frames.length === 1) return this.frames[0];

    let afterIdx = this.frames.findIndex((f) => f.timestamp >= targetTs);
    if (afterIdx === -1) return this.frames[this.frames.length - 1];
    if (afterIdx === 0) return this.frames[0];

    const f0 = this.frames[afterIdx - 1];
    const f1 = this.frames[afterIdx];
    const dt = f1.timestamp - f0.timestamp;
    const alpha = dt > 1e-4 ? Math.max(0, Math.min(1, (targetTs - f0.timestamp) / dt)) : 0;

    return {
      timestamp: targetTs,
      leftLandmarks: lerpLandmarks(f0.leftLandmarks, f1.leftLandmarks, alpha),
      rightLandmarks: lerpLandmarks(f0.rightLandmarks, f1.rightLandmarks, alpha),
    };
  }

  /**
   * Computes downward z-velocity (positive = plunging toward keycap) right before targetTs.
   */
  estimateZVelocities(targetTs: number): Partial<Record<FingerId, number>> {
    const fNow = this.interpolateAt(targetTs);
    const fPrev = this.interpolateAt(targetTs - 45);
    if (!fNow || !fPrev) return {};

    const out: Partial<Record<FingerId, number>> = {};
    for (const item of FINGERTIP_MAP) {
      if (fNow.leftLandmarks && fPrev.leftLandmarks) {
        out[item.left] = fNow.leftLandmarks[item.index].z - fPrev.leftLandmarks[item.index].z;
      }
      if (fNow.rightLandmarks && fPrev.rightLandmarks) {
        out[item.right] = fNow.rightLandmarks[item.index].z - fPrev.rightLandmarks[item.index].z;
      }
    }
    return out;
  }
}

function lerpLandmarks(a: Point3D[] | null, b: Point3D[] | null, alpha: number): Point3D[] | null {
  if (!a && !b) return null;
  if (!a) return b;
  if (!b) return a;
  return a.map((pt, i) => ({
    x: pt.x + (b[i].x - pt.x) * alpha,
    y: pt.y + (b[i].y - pt.y) * alpha,
    z: pt.z + (b[i].z - pt.z) * alpha,
  }));
}

export function orientLandmarks(
  landmarks: Point3D[],
  orientation: Pick<CameraOrientation, 'mirrorX' | 'flip180'>
): Point3D[] {
  return landmarks.map((p) => {
    let x = orientation.flip180 ? 1 - p.x : p.x;
    if (orientation.mirrorX) x = 1 - x;
    const y = orientation.flip180 ? 1 - p.y : p.y;
    return { x, y, z: p.z };
  });
}

/**
 * Assigns MediaPipe hands to Left/Right slots with orientation transforms and
 * spatial X disambiguation when MediaPipe outputs duplicate handedness labels.
 */
export function assignHandLandmarks(
  landmarksList: Point3D[][],
  handednessLabels: string[],
  orientation: Pick<CameraOrientation, 'mirrorX' | 'flip180' | 'swapHands'>
): { leftLandmarks: Point3D[] | null; rightLandmarks: Point3D[] | null } {
  if (landmarksList.length === 0) {
    return { leftLandmarks: null, rightLandmarks: null };
  }

  const transformed = landmarksList.slice(0, 2).map((lm, idx) => ({
    lm: orientLandmarks(lm, orientation),
    rawLabel: handednessLabels[idx] === 'Left' ? 'Left' : 'Right',
  }));

  if (transformed.length === 1) {
    const isLeft = orientation.swapHands
      ? transformed[0].rawLabel !== 'Left'
      : transformed[0].rawLabel === 'Left';
    return isLeft
      ? { leftLandmarks: transformed[0].lm, rightLandmarks: null }
      : { leftLandmarks: null, rightLandmarks: transformed[0].lm };
  }

  const [first, second] = transformed;
  if (first.rawLabel !== second.rawLabel) {
    const firstIsLeft = orientation.swapHands
      ? first.rawLabel !== 'Left'
      : first.rawLabel === 'Left';
    return firstIsLeft
      ? { leftLandmarks: first.lm, rightLandmarks: second.lm }
      : { leftLandmarks: second.lm, rightLandmarks: first.lm };
  }

  // Duplicate-hand disambiguation: assign smaller wrist X to Left, larger wrist X to Right.
  const firstWristX = first.lm[0]?.x ?? 0.5;
  const secondWristX = second.lm[0]?.x ?? 0.5;
  const [smaller, larger] =
    firstWristX <= secondWristX ? [first.lm, second.lm] : [second.lm, first.lm];
  return orientation.swapHands
    ? { leftLandmarks: larger, rightLandmarks: smaller }
    : { leftLandmarks: smaller, rightLandmarks: larger };
}

export function projectFingertips(
  frame: HandLandmarkFrame,
  H: Matrix3x3,
  fineTune: CalibrationFineTune,
  zVelocities: Partial<Record<FingerId, number>> = {}
): FingertipProjection[] {
  const projections: FingertipProjection[] = [];

  for (const item of FINGERTIP_MAP) {
    if (frame.leftLandmarks?.[item.index]) {
      const lm = frame.leftLandmarks[item.index];
      const mapped = applyHomography(H, { x: lm.x, y: lm.y }, fineTune, lm.z);
      projections.push({
        finger: item.left,
        hand: 'Left',
        normX: mapped.x,
        normY: mapped.y,
        z: lm.z,
        zVelocity: zVelocities[item.left] ?? 0,
      });
    }
    if (frame.rightLandmarks?.[item.index]) {
      const lm = frame.rightLandmarks[item.index];
      const mapped = applyHomography(H, { x: lm.x, y: lm.y }, fineTune, lm.z);
      projections.push({
        finger: item.right,
        hand: 'Right',
        normX: mapped.x,
        normY: mapped.y,
        z: lm.z,
        zVelocity: zVelocities[item.right] ?? 0,
      });
    }
  }

  return projections;
}

export type HandView = 'none' | 'off-keyboard' | 'one' | 'both';

/** Summarizes whether the camera can see hands, and whether they are over the calibrated keys. */
export function describeHandView(
  frame: HandLandmarkFrame | null,
  H: Matrix3x3 | null,
  fineTune: CalibrationFineTune
): HandView {
  if (!frame || !H || (!frame.leftLandmarks && !frame.rightLandmarks)) return 'none';
  const margin = 0.15;
  const isOverKeys = (n: number) => n >= -margin && n <= 1 + margin;
  const handsOverKeys = new Set(
    projectFingertips(frame, H, fineTune)
      .filter((p) => isOverKeys(p.normX) && isOverKeys(p.normY))
      .map((p) => p.hand)
  );
  if (handsOverKeys.size === 0) return 'off-keyboard';
  return handsOverKeys.size === 2 ? 'both' : 'one';
}

/**
 * Fuses 2D key-center distance (in key-width units) with downward z-dip velocity
 * to identify which physical finger struck the target key.
 *
 * Returns null when no visible fingertip is close enough to have struck it. Callers must treat
 * that as unmeasured, never as a correct strike.
 */
export function classifyStrikingFinger(
  targetKey: KeyDef,
  projections: FingertipProjection[],
  layoutScale: LayoutScale = { cols: 15, rows: 5 }
): FingerId | null {
  if (projections.length === 0) return null;

  const cx = targetKey.x + targetKey.w / 2;
  const cy = targetKey.y + targetKey.h / 2;
  const keyUnitW = 1 / Math.max(1, layoutScale.cols);
  const keyUnitH = 1 / Math.max(1, layoutScale.rows);

  let best: FingertipProjection = projections[0];
  let bestCost = Infinity;

  for (const p of projections) {
    let distKeys: number;

    if (
      targetKey.isIsoEnter &&
      targetKey.isoLowerX !== undefined &&
      targetKey.isoLowerW !== undefined
    ) {
      const upperCx = targetKey.x + targetKey.w / 2;
      const upperCy = targetKey.y + targetKey.h * 0.25;
      const lowerCx = targetKey.isoLowerX + targetKey.isoLowerW / 2;
      const lowerCy = targetKey.y + targetKey.h * 0.75;
      const dUpper = Math.hypot((p.normX - upperCx) / keyUnitW, (p.normY - upperCy) / keyUnitH);
      const dLower = Math.hypot((p.normX - lowerCx) / keyUnitW, (p.normY - lowerCy) / keyUnitH);
      distKeys = Math.min(dUpper, dLower);
    } else {
      // Spacebar spans a wide horizontal bar; clamp X distance inside spacebar bounds
      const dx =
        targetKey.code === 'Space' && targetKey.w > 0.25
          ? Math.max(0, Math.abs(p.normX - cx) - targetKey.w * 0.42) / keyUnitW
          : (p.normX - cx) / keyUnitW;
      const dy = (p.normY - cy) / keyUnitH;
      distKeys = Math.hypot(dx, dy);
    }

    // Reward downward plunging z-velocity
    const zPlungeBonus = Math.min(0.45, Math.max(-0.2, p.zVelocity * 18));
    const cost = distKeys - zPlungeBonus;

    if (cost < bestCost) {
      bestCost = cost;
      best = p;
    }
  }

  const expectedHand = targetKey.finger.startsWith('L-') ? 'Left' : 'Right';
  const isThumbKey = targetKey.finger.endsWith('Thumb');
  const expectedHandVisible = isThumbKey || projections.some((p) => p.hand === expectedHand);
  const maxGap = expectedHandVisible ? MAX_STRIKE_GAP_KEYS : MAX_STRIKE_GAP_OTHER_HAND_KEYS;
  const gapX = Math.max(0, Math.abs(best.normX - cx) - targetKey.w / 2) / keyUnitW;
  const gapY = Math.max(0, Math.abs(best.normY - cy) - targetKey.h / 2) / keyUnitH;

  return Math.hypot(gapX, gapY) <= maxGap ? best.finger : null;
}

/**
 * Computes ulnar deviation angle (degrees) between wrist (0) and middle MCP (9).
 * When homography H is supplied, projects into the calibrated keyboard plane and scales
 * to physical key-grid aspect ratio so tilted cameras don't register false ulnar bend.
 */
export function computeUlnarDeviationDeg(
  landmarks: Point3D[] | null,
  H?: Matrix3x3 | null,
  layoutScale: LayoutScale = { cols: 15, rows: 5 }
): number | null {
  if (!landmarks || landmarks.length < 21) return null;
  const wristRaw = landmarks[0];
  const midRaw = landmarks[9];

  let vX: number;
  let vY: number;

  if (H) {
    const wristKb = applyHomography(H, wristRaw);
    const midKb = applyHomography(H, midRaw);
    vX = (midKb.x - wristKb.x) * layoutScale.cols;
    vY = (midKb.y - wristKb.y) * layoutScale.rows;
  } else {
    vX = midRaw.x - wristRaw.x;
    vY = midRaw.y - wristRaw.y;
  }

  const angleRad = Math.atan2(Math.abs(vX), Math.max(1e-4, Math.abs(vY)));
  return (angleRad * 180) / Math.PI;
}
