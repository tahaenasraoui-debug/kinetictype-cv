import React, { useEffect, useRef } from 'react';
import { Keyboard } from 'lucide-react';
import type { CalibrationFineTune, FingerId, HandLandmarkFrame, KeyDef, Point2D } from '../types';
import type { Matrix3x3 } from '../utils/homography';
import { ALL_FINGERS, FINGER_COLORS } from '../utils/qwertyLayout';
import { projectFingertips } from '../utils/sensorFusion';

const SVG_W = 900;
const SVG_H = 300;

interface StaticKeyGridProps {
  keys: KeyDef[];
  nextKey: KeyDef | null;
  lastFlash: {
    code: string;
    isFingerCorrect: boolean;
    message: string | null;
  } | null;
}

const StaticKeyGrid = React.memo<StaticKeyGridProps>(({ keys, nextKey, lastFlash }) => {
  return (
    <svg
      viewBox={`0 0 ${SVG_W} ${SVG_H}`}
      className="w-full h-auto select-none overflow-visible block"
      role="img"
      aria-label="Interactive biomechanical virtual keyboard"
    >
      {keys.map((key) => {
        const x = key.x * SVG_W + 2;
        const y = key.y * SVG_H + 2;
        const w = key.w * SVG_W - 4;
        const h = key.h * SVG_H - 4;
        const isTarget = nextKey?.code === key.code;
        const isFlashed = lastFlash?.code === key.code;
        const fingerColor = FINGER_COLORS[key.finger].hex;
        const isHoming = key.code === 'KeyF' || key.code === 'KeyJ';

        let fill = '#18181b';
        let stroke = '#27272a';
        let strokeWidth = 1.2;

        if (isFlashed) {
          fill = lastFlash!.isFingerCorrect
            ? 'rgba(16, 185, 129, 0.35)'
            : 'rgba(244, 63, 94, 0.40)';
          stroke = lastFlash!.isFingerCorrect ? '#10b981' : '#f43f5e';
          strokeWidth = 2.2;
        } else if (isTarget) {
          fill = `${fingerColor}33`;
          stroke = fingerColor;
          strokeWidth = 2.4;
        }

        if (key.isIsoEnter && key.isoLowerX !== undefined && key.isoLowerW !== undefined) {
          const ux1 = x;
          const ux2 = x + w;
          const uy1 = y;
          const midY = (key.y + key.h * 0.5) * SVG_H - 2;
          const lx1 = key.isoLowerX * SVG_W + 2;
          const ly2 = y + h;
          const r = 6;
          const d = [
            `M ${ux1 + r} ${uy1}`,
            `L ${ux2 - r} ${uy1}`,
            `Q ${ux2} ${uy1} ${ux2} ${uy1 + r}`,
            `L ${ux2} ${ly2 - r}`,
            `Q ${ux2} ${ly2} ${ux2 - r} ${ly2}`,
            `L ${lx1 + r} ${ly2}`,
            `Q ${lx1} ${ly2} ${lx1} ${ly2 - r}`,
            `L ${lx1} ${midY}`,
            `L ${ux1 + r} ${midY}`,
            `Q ${ux1} ${midY} ${ux1} ${midY - r}`,
            `L ${ux1} ${uy1 + r}`,
            `Q ${ux1} ${uy1} ${ux1 + r} ${uy1}`,
            'Z',
          ].join(' ');

          return (
            <g key={`${key.code}_${key.x}`}>
              <path
                d={d}
                fill={fill}
                stroke={stroke}
                strokeWidth={strokeWidth}
                strokeLinejoin="round"
              />
              <rect
                x={lx1 + 6}
                y={ly2 - 5}
                width={Math.max(4, ux2 - lx1 - 12)}
                height={2}
                rx={1}
                fill={fingerColor}
                opacity={isTarget ? 0.95 : 0.45}
              />
              <text
                x={(ux1 + ux2) / 2 + 4}
                y={uy1 + (midY - uy1) / 2 + 4}
                textAnchor="middle"
                fill={isTarget ? '#ffffff' : '#d4d4d8'}
                fontSize="11"
                fontWeight={isTarget ? '700' : '500'}
                fontFamily="JetBrains Mono, monospace"
              >
                {key.label}
              </text>
            </g>
          );
        }

        return (
          <g key={`${key.code}_${key.x}`}>
            <rect
              x={x}
              y={y}
              width={w}
              height={h}
              rx={6}
              fill={fill}
              stroke={stroke}
              strokeWidth={strokeWidth}
            />
            <rect
              x={x + 6}
              y={y + h - 4}
              width={Math.max(4, w - 12)}
              height={2}
              rx={1}
              fill={fingerColor}
              opacity={isTarget ? 0.95 : 0.45}
            />
            {key.shiftLabel && (
              <text
                x={x + 7}
                y={y + 15}
                fill="#71717a"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {key.shiftLabel}
              </text>
            )}
            <text
              x={x + w / 2}
              y={y + h / 2 + 4}
              textAnchor="middle"
              fill={isTarget ? '#ffffff' : '#d4d4d8'}
              fontSize={key.label.length > 2 ? '11' : '13'}
              fontWeight={isTarget ? '700' : '500'}
              fontFamily="JetBrains Mono, monospace"
            >
              {key.label}
            </text>
            {isHoming && (
              <line
                x1={x + w / 2 - 7}
                y1={y + h - 9}
                x2={x + w / 2 + 7}
                y2={y + h - 9}
                stroke="#a1a1aa"
                strokeWidth={1.8}
                strokeLinecap="round"
              />
            )}
          </g>
        );
      })}
    </svg>
  );
});

StaticKeyGrid.displayName = 'StaticKeyGrid';

export interface VirtualKeyboardProps {
  keys: KeyDef[];
  nextKey: KeyDef | null;
  lastFlash: {
    code: string;
    isFingerCorrect: boolean;
    message: string | null;
  } | null;
  isVisionActive: boolean;
  isDemoMode: boolean;
  homography: Matrix3x3 | null;
  fineTune: CalibrationFineTune;
  latestFrameRef: React.RefObject<HandLandmarkFrame | null>;
  showTrails: boolean;
  onToggleTrails: () => void;
}

export const VirtualKeyboard: React.FC<VirtualKeyboardProps> = ({
  keys,
  nextKey,
  lastFlash,
  isVisionActive,
  isDemoMode,
  homography,
  fineTune,
  latestFrameRef,
  showTrails,
  onToggleTrails,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const trailsRef = useRef<Partial<Record<FingerId, Point2D[]>>>({});

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!isVisionActive || !homography) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      trailsRef.current = {};
      return;
    }

    let rafId: number;
    const dpr = 2; // crisp 1800x600 internal canvas

    const drawOverlay = () => {
      ctx.clearRect(0, 0, SVG_W * dpr, SVG_H * dpr);
      const frame = latestFrameRef.current;
      if (frame) {
        const projs = projectFingertips(frame, homography, fineTune);
        if (showTrails) {
          for (const p of projs) {
            const arr = trailsRef.current[p.finger] ?? [];
            arr.push({ x: p.normX, y: p.normY });
            if (arr.length > 18) arr.shift();
            trailsRef.current[p.finger] = arr;
          }

          for (const fId of ALL_FINGERS) {
            const pts = trailsRef.current[fId];
            if (!pts || pts.length < 2) continue;
            const hex = FINGER_COLORS[fId].hex;
            ctx.save();
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            for (let i = 1; i < pts.length; i++) {
              const alpha = (i / pts.length) * 0.65;
              ctx.strokeStyle = hex;
              ctx.globalAlpha = alpha;
              ctx.lineWidth = (1.5 + (i / pts.length) * 1.6) * dpr;
              ctx.beginPath();
              ctx.moveTo(pts[i - 1].x * SVG_W * dpr, pts[i - 1].y * SVG_H * dpr);
              ctx.lineTo(pts[i].x * SVG_W * dpr, pts[i].y * SVG_H * dpr);
              ctx.stroke();
            }
            ctx.restore();
          }
        } else {
          trailsRef.current = {};
        }

        for (const p of projs) {
          const cx = Math.max(6, Math.min(SVG_W - 6, p.normX * SVG_W)) * dpr;
          const cy = Math.max(6, Math.min(SVG_H - 6, p.normY * SVG_H)) * dpr;
          const color = FINGER_COLORS[p.finger].hex;

          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, 7 * dpr, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.globalAlpha = 0.88;
          ctx.fill();
          ctx.lineWidth = 2 * dpr;
          ctx.strokeStyle = '#09090b';
          ctx.globalAlpha = 1;
          ctx.stroke();

          ctx.font = `700 ${9 * dpr}px "JetBrains Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.fillStyle = color;
          ctx.fillText(p.finger.replace('-', ''), cx, cy - 10 * dpr);
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(drawOverlay);
    };

    rafId = requestAnimationFrame(drawOverlay);
    return () => cancelAnimationFrame(rafId);
  }, [isVisionActive, homography, fineTune, showTrails, latestFrameRef]);

  return (
    <div className="w-full max-w-3xl mx-auto bg-zinc-900/80 border border-zinc-800 rounded-2xl p-3.5 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-zinc-300 flex items-center gap-1.5">
            <Keyboard className="w-3.5 h-3.5 text-cyan-400" />
            Live Biomechanical Keymap
            {isVisionActive && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-mono text-emerald-300">
                {isDemoMode ? 'DEMO CV' : '60 FPS CANVAS'}
              </span>
            )}
          </span>
          {nextKey && (
            <span className="px-2 py-0.5 rounded-md bg-zinc-800 border border-zinc-700 text-zinc-300 font-mono">
              Target: <strong className="text-white">{nextKey.label}</strong> ({nextKey.finger})
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {lastFlash?.message && (
            <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 font-medium animate-pulse">
              {lastFlash.message}
            </span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleTrails();
            }}
            className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition ${
              showTrails
                ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                : 'bg-zinc-800 border-zinc-700 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {showTrails ? 'Trails: ON' : 'Trails: OFF'}
          </button>
        </div>
      </div>

      <div className="relative w-full">
        <StaticKeyGrid keys={keys} nextKey={nextKey} lastFlash={lastFlash} />
        <canvas
          ref={canvasRef}
          width={SVG_W * 2}
          height={SVG_H * 2}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
      </div>

      <div className="mt-2.5 pt-2 border-t border-zinc-800/80 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-zinc-400">
        {ALL_FINGERS.filter((f) => f !== 'L-Thumb').map((f) => (
          <span key={f} className="flex items-center gap-1">
            <span
              className="w-2 h-2 rounded-full inline-block"
              style={{ backgroundColor: FINGER_COLORS[f].hex }}
            />
            {f === 'R-Thumb' ? 'Thumbs (Space)' : f}
          </span>
        ))}
      </div>
    </div>
  );
};
