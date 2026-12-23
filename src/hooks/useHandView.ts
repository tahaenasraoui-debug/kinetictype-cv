import { useEffect, useState } from 'react';
import type { CalibrationFineTune, HandLandmarkFrame } from '../types';
import type { Matrix3x3 } from '../utils/homography';
import { type HandView, describeHandView } from '../utils/sensorFusion';

const CHECK_EVERY_MS = 400;

/** What the camera can currently see, or null while no real camera is running. */
export function useHandView(
  isCameraActive: boolean,
  latestFrameRef: React.RefObject<HandLandmarkFrame | null>,
  homography: Matrix3x3 | null,
  fineTune: CalibrationFineTune
): HandView | null {
  const [view, setView] = useState<HandView | null>(null);

  useEffect(() => {
    if (!isCameraActive) return;
    const timer = window.setInterval(() => {
      setView(describeHandView(latestFrameRef.current, homography, fineTune));
    }, CHECK_EVERY_MS);
    return () => {
      window.clearInterval(timer);
      setView(null);
    };
  }, [isCameraActive, latestFrameRef, homography, fineTune]);

  return view;
}
