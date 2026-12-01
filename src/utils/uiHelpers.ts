import type { CameraOrientation, HandLandmarkFrame, LayoutScale } from '../types';
import { HAND_CONNECTIONS } from './constants';

const FINGERTIP_INDICES = new Set([4, 8, 12, 16, 20]);

export function formatHours(seconds: number): string {
  return `${(seconds / 3600).toFixed(2)} h`;
}

export function downloadJsonFile(filename: string, jsonText: string): void {
  const blob = new Blob([jsonText], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function computeKeyboardSvgHeight(
  scale: LayoutScale,
  svgW = 900,
  minH = 210,
  maxH = 440
): number {
  return Math.max(minH, Math.min(maxH, Math.round((svgW * scale.rows) / Math.max(1, scale.cols))));
}

export function drawOrientedVideoFrame(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  w: number,
  h: number,
  orientation: Pick<CameraOrientation, 'flip180' | 'mirrorX'>
): void {
  ctx.save();
  if (orientation.flip180) {
    ctx.translate(w, h);
    ctx.scale(-1, -1);
  }
  if (orientation.mirrorX) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0, w, h);
  ctx.restore();
}

export function drawHandSkeleton(
  ctx: CanvasRenderingContext2D,
  frame: HandLandmarkFrame,
  w: number,
  h: number,
  opts?: { lineWidth?: number; tipRadius?: number; jointRadius?: number }
): void {
  const lineWidth = opts?.lineWidth ?? 1.8;
  const tipRadius = opts?.tipRadius ?? 4;
  const jointRadius = opts?.jointRadius ?? 0;

  [frame.leftLandmarks, frame.rightLandmarks].forEach((hand, hIdx) => {
    if (!hand) return;
    ctx.strokeStyle = hIdx === 0 ? '#cdcdcd' : '#6a6b6c';
    ctx.lineWidth = lineWidth;
    for (const [a, b] of HAND_CONNECTIONS) {
      ctx.beginPath();
      ctx.moveTo(hand[a].x * w, hand[a].y * h);
      ctx.lineTo(hand[b].x * w, hand[b].y * h);
      ctx.stroke();
    }

    hand.forEach((pt, idx) => {
      const isTip = FINGERTIP_INDICES.has(idx);
      if (!isTip && jointRadius <= 0) return;
      ctx.beginPath();
      ctx.arc(pt.x * w, pt.y * h, isTip ? tipRadius : jointRadius, 0, Math.PI * 2);
      ctx.fillStyle = isTip ? '#59d499' : '#f4f4f6';
      ctx.fill();
    });
  });
}
