import { describe, expect, it } from 'vitest';
import { DemoHandSimulator } from './demoHandSimulator';
import { computeHomography } from './homography';
import { buildKeyboardKeys, findKeyByCode, getHomeRowCenters } from './qwertyLayout';
import { classifyStrikingFinger, projectFingertips } from './sensorFusion';
import { DEFAULT_FINE_TUNE, DEFAULT_QUAD } from './storage';

describe('DemoHandSimulator', () => {
  const keys = buildKeyboardKeys('QWERTY_ANSI');
  const homeCenters = getHomeRowCenters(keys);
  const H = computeHomography(DEFAULT_QUAD)!;

  it('produces valid 21-point landmarks for both hands inside the calibrated keyboard frame', () => {
    const sim = new DemoHandSimulator(homeCenters);
    const frame = sim.step(1000, homeCenters, DEFAULT_QUAD);

    expect(frame.leftLandmarks).toHaveLength(21);
    expect(frame.rightLandmarks).toHaveLength(21);

    const projections = projectFingertips(frame, H, {
      ...DEFAULT_FINE_TUNE,
      parallaxFactor: 0,
    });
    expect(projections).toHaveLength(10);
  });

  it('moves the striking finger directly onto the struck key and simulates occasional mistakes', () => {
    const sim = new DemoHandSimulator(homeCenters);
    const keyE = findKeyByCode(keys, 'KeyE')!;

    const detectedFingers: string[] = [];
    for (let i = 0; i < 8; i++) {
      const chosen = sim.triggerStrike(keyE, homeCenters, 1000 + i * 100, true);
      const frame = sim.step(1000 + i * 100, homeCenters, DEFAULT_QUAD);
      const projections = projectFingertips(frame, H, {
        ...DEFAULT_FINE_TUNE,
        parallaxFactor: 0,
      });
      const classified = classifyStrikingFinger(keyE, projections);
      expect(classified).toBe(chosen);
      detectedFingers.push(chosen);
    }

    // Strike #4 triggers an adjacent wrong-finger reach (L-Index on E instead of L-Middle)
    expect(detectedFingers.some((f) => f === 'L-Middle')).toBe(true);
    expect(detectedFingers.some((f) => f !== 'L-Middle')).toBe(true);
  });
});
