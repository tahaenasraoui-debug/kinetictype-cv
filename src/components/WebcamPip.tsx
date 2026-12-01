import React, { useEffect, useRef } from 'react';
import { Minimize2, X } from 'lucide-react';
import type { CalibrationQuad, CameraOrientation, HandLandmarkFrame } from '../types';
import { drawHandSkeleton, drawOrientedVideoFrame } from '../utils/uiHelpers';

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
            drawOrientedVideoFrame(ctx, video, w, h, orientation);
          } else {
            ctx.fillStyle = '#07080a';
            ctx.fillRect(0, 0, w, h);
            ctx.beginPath();
            ctx.moveTo(quad.topLeft.x * w, quad.topLeft.y * h);
            ctx.lineTo(quad.topRight.x * w, quad.topRight.y * h);
            ctx.lineTo(quad.bottomRight.x * w, quad.bottomRight.y * h);
            ctx.lineTo(quad.bottomLeft.x * w, quad.bottomLeft.y * h);
            ctx.closePath();
            ctx.strokeStyle = 'rgba(89, 212, 153, 0.45)';
            ctx.lineWidth = 1;
            ctx.stroke();
          }

          const frame = latestFrameRef.current;
          if (frame) {
            drawHandSkeleton(ctx, frame, w, h, { lineWidth: 1.6, tipRadius: 2.5 });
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

  const statusText = isDemoMode
    ? `Simulated hands · ${fps} fps`
    : `Camera · ${fps} fps${delegate ? ` (${delegate})` : ''}`;

  return (
    <aside
      aria-label="Hand tracking preview"
      className={`w-full bg-surface border border-hairline rounded-xl ${
        showPip
          ? 'p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4'
          : 'px-4 py-2.5 flex flex-wrap items-center justify-between gap-3'
      }`}
    >
      <div className={showPip ? 'flex flex-col gap-3 min-w-0' : 'contents'}>
        <span className={`text-sm tabular-nums ${showPip ? 'text-ink' : 'text-mute'}`}>
          {statusText}
        </span>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenCalibration();
            }}
            className="btn-secondary"
          >
            Calibrate
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePip();
            }}
            title={showPip ? 'Minimize preview' : undefined}
            aria-label={showPip ? 'Minimize PiP preview' : undefined}
            className={showPip ? 'btn-ghost' : 'btn-secondary'}
          >
            {showPip && <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.75} />}
            {showPip ? 'Hide preview' : 'Show preview'}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onStopTracker();
            }}
            title={isDemoMode ? 'Stop simulated hands' : 'Stop camera'}
            aria-label={isDemoMode ? 'Stop simulated hands' : 'Stop camera'}
            className="btn-ghost hover:bg-danger-soft hover:text-danger"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Stop</span>
          </button>
        </div>
      </div>
      {showPip && (
        <canvas
          ref={canvasRef}
          width={320}
          height={180}
          className="w-full sm:w-56 h-32 rounded-lg border border-hairline bg-canvas object-cover block shrink-0"
        />
      )}
    </aside>
  );
};
