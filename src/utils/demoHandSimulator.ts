import type {
  CalibrationQuad,
  FingerId,
  HandLandmarkFrame,
  KeyDef,
  Point2D,
  Point3D,
} from '../types';
import { applyHomography, computeHomography, invertHomography } from './homography';

const ADJACENT_WRONG_FINGER: Partial<Record<FingerId, FingerId>> = {
  'L-Middle': 'L-Index',
  'L-Ring': 'L-Middle',
  'L-Pinky': 'L-Ring',
  'R-Middle': 'R-Index',
  'R-Ring': 'R-Middle',
  'R-Pinky': 'R-Ring',
  'L-Index': 'R-Index',
  'R-Index': 'L-Index',
};

interface FingerKinematics {
  pos: Point2D;
  z: number;
  target: Point2D;
  targetHoldUntil: number;
}

export class DemoHandSimulator {
  private fingers: Record<FingerId, FingerKinematics>;
  private strikeCount = 0;

  constructor(homeCenters: Record<FingerId, Point2D>) {
    this.fingers = {
      'L-Pinky': {
        pos: { ...homeCenters['L-Pinky'] },
        z: -0.02,
        target: { ...homeCenters['L-Pinky'] },
        targetHoldUntil: 0,
      },
      'L-Ring': {
        pos: { ...homeCenters['L-Ring'] },
        z: -0.02,
        target: { ...homeCenters['L-Ring'] },
        targetHoldUntil: 0,
      },
      'L-Middle': {
        pos: { ...homeCenters['L-Middle'] },
        z: -0.02,
        target: { ...homeCenters['L-Middle'] },
        targetHoldUntil: 0,
      },
      'L-Index': {
        pos: { ...homeCenters['L-Index'] },
        z: -0.02,
        target: { ...homeCenters['L-Index'] },
        targetHoldUntil: 0,
      },
      'L-Thumb': {
        pos: { ...homeCenters['L-Thumb'] },
        z: -0.02,
        target: { ...homeCenters['L-Thumb'] },
        targetHoldUntil: 0,
      },
      'R-Thumb': {
        pos: { ...homeCenters['R-Thumb'] },
        z: -0.02,
        target: { ...homeCenters['R-Thumb'] },
        targetHoldUntil: 0,
      },
      'R-Index': {
        pos: { ...homeCenters['R-Index'] },
        z: -0.02,
        target: { ...homeCenters['R-Index'] },
        targetHoldUntil: 0,
      },
      'R-Middle': {
        pos: { ...homeCenters['R-Middle'] },
        z: -0.02,
        target: { ...homeCenters['R-Middle'] },
        targetHoldUntil: 0,
      },
      'R-Ring': {
        pos: { ...homeCenters['R-Ring'] },
        z: -0.02,
        target: { ...homeCenters['R-Ring'] },
        targetHoldUntil: 0,
      },
      'R-Pinky': {
        pos: { ...homeCenters['R-Pinky'] },
        z: -0.02,
        target: { ...homeCenters['R-Pinky'] },
        targetHoldUntil: 0,
      },
    };
  }

  /**
   * Simulates a physical key strike (occasionally using an adjacent wrong finger to
   * demonstrate live biomechanical coaching, trails, and skeleton mistake replays).
   */
  triggerStrike(
    keyDef: KeyDef,
    homeCenters: Record<FingerId, Point2D>,
    now: number,
    simulateOccasionalMistake = true
  ): FingerId {
    this.strikeCount += 1;
    let chosenFinger = keyDef.finger;

    if (
      simulateOccasionalMistake &&
      keyDef.code !== 'Space' &&
      this.strikeCount % 6 === 4 &&
      ADJACENT_WRONG_FINGER[keyDef.finger]
    ) {
      chosenFinger = ADJACENT_WRONG_FINGER[keyDef.finger]!;
    }

    const kx = keyDef.x + keyDef.w / 2;
    const ky = keyDef.isIsoEnter ? keyDef.y + keyDef.h * 0.35 : keyDef.y + keyDef.h / 2;

    // Release previous fingers back toward home row so consecutive strikes stay unambiguous
    (Object.keys(this.fingers) as FingerId[]).forEach((fId) => {
      if (fId !== chosenFinger) {
        this.fingers[fId].targetHoldUntil = 0;
        this.fingers[fId].target = { ...homeCenters[fId] };
        this.fingers[fId].pos = {
          x: this.fingers[fId].pos.x + (homeCenters[fId].x - this.fingers[fId].pos.x) * 0.55,
          y: this.fingers[fId].pos.y + (homeCenters[fId].y - this.fingers[fId].pos.y) * 0.55,
        };
        this.fingers[fId].z = -0.022;
      }
    });

    const fk = this.fingers[chosenFinger];
    fk.pos = { x: kx, y: ky };
    fk.target = { x: kx, y: ky };
    fk.z = 0.038;
    fk.targetHoldUntil = now + 150;

    return chosenFinger;
  }

  step(
    now: number,
    homeCenters: Record<FingerId, Point2D>,
    quad: CalibrationQuad
  ): HandLandmarkFrame {
    const t = now * 0.0025;
    (Object.keys(this.fingers) as FingerId[]).forEach((fId, idx) => {
      const fk = this.fingers[fId];
      if (now > fk.targetHoldUntil) {
        const home = homeCenters[fId];
        fk.target = {
          x: home.x + Math.sin(t + idx * 0.7) * 0.004,
          y: home.y + Math.cos(t * 1.1 + idx * 0.9) * 0.006,
        };
        fk.z += (-0.022 - fk.z) * 0.22;
      }
      fk.pos = {
        x: fk.pos.x + (fk.target.x - fk.pos.x) * 0.28,
        y: fk.pos.y + (fk.target.y - fk.pos.y) * 0.28,
      };
    });

    const H = computeHomography(quad);
    const Hinv = H ? invertHomography(H) : null;

    const toCamera = (kbX: number, kbY: number, z: number): Point3D => {
      const mapped = Hinv ? applyHomography(Hinv, { x: kbX, y: kbY }) : { x: kbX, y: kbY };
      return { x: mapped.x, y: mapped.y, z };
    };

    const buildHand = (side: 'Left' | 'Right'): Point3D[] => {
      const pinky = this.fingers[side === 'Left' ? 'L-Pinky' : 'R-Pinky'];
      const ring = this.fingers[side === 'Left' ? 'L-Ring' : 'R-Ring'];
      const middle = this.fingers[side === 'Left' ? 'L-Middle' : 'R-Middle'];
      const index = this.fingers[side === 'Left' ? 'L-Index' : 'R-Index'];
      const thumb = this.fingers[side === 'Left' ? 'L-Thumb' : 'R-Thumb'];

      const wristX =
        side === 'Left'
          ? (homeCenters['L-Middle'].x + homeCenters['L-Index'].x) * 0.5 - 0.01
          : (homeCenters['R-Middle'].x + homeCenters['R-Index'].x) * 0.5 + 0.01;
      const wristY = 1.18;

      const lerpPt = (a: Point2D, b: Point2D, alpha: number, z: number): Point3D =>
        toCamera(a.x + (b.x - a.x) * alpha, a.y + (b.y - a.y) * alpha, z);

      const wrist = { x: wristX, y: wristY };
      const thumbCmc = { x: wristX + (side === 'Left' ? 0.04 : -0.04), y: 1.08 };
      const indexMcp = { x: homeCenters[side === 'Left' ? 'L-Index' : 'R-Index'].x, y: 0.87 };
      const middleMcp = { x: homeCenters[side === 'Left' ? 'L-Middle' : 'R-Middle'].x, y: 0.86 };
      const ringMcp = { x: homeCenters[side === 'Left' ? 'L-Ring' : 'R-Ring'].x, y: 0.88 };
      const pinkyMcp = { x: homeCenters[side === 'Left' ? 'L-Pinky' : 'R-Pinky'].x, y: 0.91 };

      return [
        toCamera(wrist.x, wrist.y, 0), // 0: wrist
        // Thumb (1..4)
        toCamera(thumbCmc.x, thumbCmc.y, -0.01),
        lerpPt(thumbCmc, thumb.pos, 0.35, thumb.z * 0.4),
        lerpPt(thumbCmc, thumb.pos, 0.72, thumb.z * 0.75),
        toCamera(thumb.pos.x, thumb.pos.y, thumb.z),
        // Index (5..8)
        toCamera(indexMcp.x, indexMcp.y, -0.03),
        lerpPt(indexMcp, index.pos, 0.4, index.z * 0.4),
        lerpPt(indexMcp, index.pos, 0.75, index.z * 0.75),
        toCamera(index.pos.x, index.pos.y, index.z),
        // Middle (9..12)
        toCamera(middleMcp.x, middleMcp.y, -0.035),
        lerpPt(middleMcp, middle.pos, 0.4, middle.z * 0.4),
        lerpPt(middleMcp, middle.pos, 0.75, middle.z * 0.75),
        toCamera(middle.pos.x, middle.pos.y, middle.z),
        // Ring (13..16)
        toCamera(ringMcp.x, ringMcp.y, -0.03),
        lerpPt(ringMcp, ring.pos, 0.4, ring.z * 0.4),
        lerpPt(ringMcp, ring.pos, 0.75, ring.z * 0.75),
        toCamera(ring.pos.x, ring.pos.y, ring.z),
        // Pinky (17..20)
        toCamera(pinkyMcp.x, pinkyMcp.y, -0.025),
        lerpPt(pinkyMcp, pinky.pos, 0.4, pinky.z * 0.4),
        lerpPt(pinkyMcp, pinky.pos, 0.75, pinky.z * 0.75),
        toCamera(pinky.pos.x, pinky.pos.y, pinky.z),
      ];
    };

    return {
      timestamp: now,
      leftLandmarks: buildHand('Left'),
      rightLandmarks: buildHand('Right'),
    };
  }
}
