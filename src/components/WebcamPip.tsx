import React, { useEffect, useRef } from 'react';
import { Eye, Minimize2, X } from 'lucide-react';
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
            ctx.fillStyle = '#09090b';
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
              ctx.strokeStyle = hIdx === 0 ? '#38bdf8' : '#a78bfa';
              ctx.lineWidth = 1.6;
              for (const [a, b] of HAND_CONNECTIONS) {
                ctx.beginPath();
                ctx.moveTo(hand[a].x * w, hand[a].y * h);
                ctx.lineTo(hand[b].x * w, hand[b].y * h);
                ctx.stroke();
              }
              [4, 8, 12, 16, 20].forEach((tipIdx) => {
                ctx.beginPath();
                ctx.arc(hand[tipIdx].x * w, hand[tipIdx].y * h, 2.8, 0, Math.PI * 2);
                ctx.fillStyle = '#f43f5e';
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
      <button
        type="button"
        onClick={(e) => {
          e.currentTarget.blur();
          onTogglePip();
        }}
        className="fixed bottom-4 right-4 z-40 px-3 py-1.5 rounded-full bg-zinc-900 border border-zinc-700 hover:border-emerald-500/50 text-xs font-mono text-emerald-400 shadow-xl flex items-center gap-2"
      >
        <Eye className="w-3.5 h-3.5" />
        Show {isDemoMode ? 'Demo CV' : 'Cam'} ({fps} FPS)
      </button>
    );
  }

  return (
    <div className="fixed bottom-3 right-3 z-40 w-52 bg-zinc-900/95 border border-zinc-700 rounded-2xl overflow-hidden shadow-2xl">
      <div className="px-2.5 py-1 bg-zinc-950/90 border-b border-zinc-800 flex items-center justify-between text-[10px]">
        <span className="flex items-center gap-1.5 text-emerald-400 font-mono font-semibold">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          {isDemoMode
            ? `CV DEMO • ${fps} FPS`
            : `CV LIVE • ${fps} FPS${delegate ? ` (${delegate})` : ''}`}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenCalibration();
            }}
            className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 hover:text-white"
          >
            Calib
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePip();
            }}
            title="Minimize PiP preview (keeps tracking active)"
            aria-label="Minimize PiP preview"
            className="p-0.5 text-zinc-400 hover:text-cyan-300"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onStopTracker();
            }}
            title={isDemoMode ? 'Stop CV Demo' : 'Stop Camera'}
            aria-label={isDemoMode ? 'Stop CV Demo' : 'Stop Camera'}
            className="p-0.5 text-zinc-400 hover:text-rose-400"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <canvas ref={canvasRef} width={320} height={180} className="w-full h-28 object-cover" />
    </div>
  );
};
