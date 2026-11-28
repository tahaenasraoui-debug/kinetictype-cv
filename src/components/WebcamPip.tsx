import React, { useEffect, useRef } from 'react';
import { Minimize2, X } from 'lucide-react';
import type { CalibrationQuad, CameraOrientation, HandLandmarkFrame } from '../types';
import { HAND_CONNECTIONS } from '../utils/constants';

export interface WebcamPipProps {
  trackerStatus: string;
  fps: number;
  delegate: 'GPU' | 'CPU' | null;
  isDemoMode: boolean;
  isZenActive: boolean;
  showPip: boolean;
  onTogglePip: () => void;
  onOpenCalibration: () => void;
  onStopTracker: () => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  latestFrameRef: React.RefObject<HandLandmarkFrame | null>;
  orientation: CameraOrientation;
  quad: CalibrationQuad;
}

export const WebcamPip: React.FC<WebcamPipProps> = ({
  trackerStatus,
  fps,
  delegate,
  isDemoMode,
  isZenActive,
  showPip,
  onTogglePip,
  onOpenCalibration,
  onStopTracker,
  videoRef,
  latestFrameRef,
  orientation,
  quad,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (trackerStatus !== 'active' || !showPip || isZenActive) return;

    let rafId: number;
    const draw = () => {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          if (!isDemoMode && video && video.readyState >= 2) {
            ctx.save();
            if (orientation.flip180) {
              ctx.translate(w, h);
              ctx.scale(-1, -1);
            }
            if (orientation.mirrorX) {
              ctx.translate(w, 0);
              ctx.scale(-1, 1);
            }
            ctx.drawImage(video, 0, 0, w, h);
            ctx.restore();
          } else {
            ctx.fillStyle = '#0d0f12';
            ctx.fillRect(0, 0, w, h);
            ctx.beginPath();
            ctx.moveTo(quad.topLeft.x * w, quad.topLeft.y * h);
            ctx.lineTo(quad.topRight.x * w, quad.topRight.y * h);
            ctx.lineTo(quad.bottomRight.x * w, quad.bottomRight.y * h);
            ctx.lineTo(quad.bottomLeft.x * w, quad.bottomLeft.y * h);
            ctx.closePath();
            ctx.strokeStyle = 'rgba(16, 185, 129, 0.45)';
            ctx.lineWidth = 1;
            ctx.stroke();
          }

          const frame = latestFrameRef.current;
          if (frame) {
            [frame.leftLandmarks, frame.rightLandmarks].forEach((hand, hIdx) => {
              if (!hand) return;
              ctx.strokeStyle = hIdx === 0 ? '#cbd5e1' : '#64748b';
              ctx.lineWidth = 1.6;
              for (const [a, b] of HAND_CONNECTIONS) {
                ctx.beginPath();
                ctx.moveTo(hand[a].x * w, hand[a].y * h);
                ctx.lineTo(hand[b].x * w, hand[b].y * h);
                ctx.stroke();
              }
              [4, 8, 12, 16, 20].forEach((tipIdx) => {
                ctx.beginPath();
                ctx.arc(hand[tipIdx].x * w, hand[tipIdx].y * h, 2.5, 0, Math.PI * 2);
                ctx.fillStyle = '#10b981';
                ctx.fill();
              });
            });
          }
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [
    trackerStatus,
    showPip,
    isZenActive,
    isDemoMode,
    videoRef,
    latestFrameRef,
    orientation,
    quad,
  ]);

  if (trackerStatus !== 'active' || isZenActive) return null;

  if (!showPip) {
    return (
      <aside
        aria-label="Hand tracking preview"
        className="w-full bg-[#14171c] border border-[#252b34] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
      >
        <span className="text-sm text-[#9aa4b2] tabular-nums">
          {isDemoMode
            ? `Simulated hands · ${fps} fps`
            : `Camera · ${fps} fps${delegate ? ` (${delegate})` : ''}`}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenCalibration();
            }}
            className="h-10 px-3.5 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-sm font-medium text-[#eef1f5]"
          >
            Calibrate
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePip();
            }}
            className="h-10 px-3.5 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-sm font-medium text-[#eef1f5]"
          >
            Show preview
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onStopTracker();
            }}
            title={isDemoMode ? 'Stop simulated hands' : 'Stop camera'}
            aria-label={isDemoMode ? 'Stop simulated hands' : 'Stop camera'}
            className="h-10 px-3 rounded-lg text-[#9aa4b2] hover:bg-[#2b1518] hover:text-[#fca5a5] text-sm font-medium flex items-center gap-1.5"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            Stop
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Hand tracking preview"
      className="w-full bg-[#14171c] border border-[#252b34] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="flex flex-col gap-3 min-w-0">
        <div className="text-sm text-[#eef1f5] tabular-nums">
          {isDemoMode
            ? `Simulated hands · ${fps} fps`
            : `Camera · ${fps} fps${delegate ? ` (${delegate})` : ''}`}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenCalibration();
            }}
            className="h-10 px-3.5 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-sm font-medium text-[#eef1f5]"
          >
            Calibrate
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePip();
            }}
            title="Minimize preview"
            aria-label="Minimize PiP preview"
            className="h-10 px-3 rounded-lg text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5] text-sm font-medium flex items-center gap-1.5"
          >
            <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.75} />
            Hide preview
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onStopTracker();
            }}
            title={isDemoMode ? 'Stop simulated hands' : 'Stop camera'}
            aria-label={isDemoMode ? 'Stop simulated hands' : 'Stop camera'}
            className="h-10 px-3 rounded-lg text-[#9aa4b2] hover:bg-[#2b1518] hover:text-[#fca5a5] text-sm font-medium flex items-center gap-1.5"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            Stop
          </button>
        </div>
      </div>
      <canvas
        ref={canvasRef}
        width={320}
        height={180}
        className="w-full sm:w-56 h-32 rounded-lg border border-[#252b34] bg-[#0d0f12] object-cover block shrink-0"
      />
    </aside>
  );
};
