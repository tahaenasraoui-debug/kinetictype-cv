import type {
  CalibrationQuad,
  FingerId,
  HandLandmarkFrame,
  KeyDef,
  Point2D,
  Point3D,
} from '../types';
import { applyHomography, computeHomography, invertHomography } from './homography';
import { ALL_FINGERS } from './qwertyLayout';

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
    this.fingers = Object.fromEntries(
      ALL_FINGERS.map((f) => [
        f,
        {
          pos: { ...homeCenters[f] },
          z: -0.02,
          target: { ...homeCenters[f] },
          targetHoldUntil: 0,
        },
      ])
    ) as Record<FingerId, FingerKinematics>;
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
    ALL_FINGERS.forEach((fId) => {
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
    ALL_FINGERS.forEach((fId, idx) => {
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

    const lerpPt = (a: Point2D, b: Point2D, alpha: number, z: number): Point3D =>
      toCamera(a.x + (b.x - a.x) * alpha, a.y + (b.y - a.y) * alpha, z);

    const fingerChain = (
      base: Point2D,
      fk: FingerKinematics,
      baseZ: number,
      midA = 0.4,
      midB = 0.75
    ): Point3D[] => [
      toCamera(base.x, base.y, baseZ),
      lerpPt(base, fk.pos, midA, fk.z * 0.4),
      lerpPt(base, fk.pos, midB, fk.z * 0.75),
      toCamera(fk.pos.x, fk.pos.y, fk.z),
    ];

    const buildHand = (side: 'Left' | 'Right'): Point3D[] => {
      const pfx = side === 'Left' ? 'L' : 'R';
      const wristX =
        side === 'Left'
          ? (homeCenters['L-Middle'].x + homeCenters['L-Index'].x) * 0.5 - 0.01
          : (homeCenters['R-Middle'].x + homeCenters['R-Index'].x) * 0.5 + 0.01;
      const thumbCmc = { x: wristX + (side === 'Left' ? 0.04 : -0.04), y: 1.08 };

      return [
        toCamera(wristX, 1.18, 0),
        ...fingerChain(thumbCmc, this.fingers[`${pfx}-Thumb`], -0.01, 0.35, 0.72),
        ...fingerChain(
          { x: homeCenters[`${pfx}-Index`].x, y: 0.87 },
          this.fingers[`${pfx}-Index`],
          -0.03
        ),
        ...fingerChain(
          { x: homeCenters[`${pfx}-Middle`].x, y: 0.86 },
          this.fingers[`${pfx}-Middle`],
          -0.035
        ),
        ...fingerChain(
          { x: homeCenters[`${pfx}-Ring`].x, y: 0.88 },
          this.fingers[`${pfx}-Ring`],
          -0.03
        ),
        ...fingerChain(
          { x: homeCenters[`${pfx}-Pinky`].x, y: 0.91 },
          this.fingers[`${pfx}-Pinky`],
          -0.025
        ),
      ];
    };

    return {
      timestamp: now,
      leftLandmarks: buildHand('Left'),
      rightLandmarks: buildHand('Right'),
    };
  }
}
