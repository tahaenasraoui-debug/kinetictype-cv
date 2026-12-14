import React, { useEffect, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';
import type {
  CalibrationFineTune,
  FingerId,
  HandLandmarkFrame,
  KeyDef,
  LayoutScale,
  Point2D,
} from '../types';
import type { Matrix3x3 } from '../utils/homography';
import { ALL_FINGERS, FINGER_COLORS } from '../utils/qwertyLayout';
import { projectFingertips } from '../utils/sensorFusion';
import { computeKeyboardSvgHeight } from '../utils/uiHelpers';

const SVG_W = 900;

interface StaticKeyGridProps {
  keys: KeyDef[];
  svgH: number;
  nextKey: KeyDef | null;
  lastFlash: {
    code: string;
    isFingerCorrect: boolean;
    message: string | null;
  } | null;
}

const StaticKeyGrid = React.memo<StaticKeyGridProps>(({ keys, svgH, nextKey, lastFlash }) => {
  return (
    <svg
      viewBox={`0 0 ${SVG_W} ${svgH}`}
      className="w-full h-auto select-none overflow-visible block"
      role="img"
      aria-label="Interactive biomechanical virtual keyboard"
    >
      <defs>
        <linearGradient id="kt-keycap" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#18191c" />
          <stop offset="100%" stopColor="#101114" />
        </linearGradient>
      </defs>
      {keys.map((key, idx) => {
        const x = key.x * SVG_W + 2;
        const y = key.y * svgH + 2;
        const w = Math.max(8, key.w * SVG_W - 4);
        const h = Math.max(8, key.h * svgH - 4);
        const cx = x + w / 2;
        const cy = y + h / 2;
        const isTarget = nextKey
          ? nextKey.id && key.id
            ? nextKey.id === key.id
            : nextKey.code === key.code
          : false;
        const isFlashed = lastFlash?.code === key.code;
        const fingerColor = FINGER_COLORS[key.finger].hex;
        const isHoming = key.isHoming ?? (key.code === 'KeyF' || key.code === 'KeyJ');
        const reactKey = key.id ?? `${key.code}_${key.x}_${key.y}_${idx}`;

        let fill = 'url(#kt-keycap)';
        let stroke = '#282b2e';
        let strokeWidth = 1.1;

        if (isFlashed) {
          fill = lastFlash!.isFingerCorrect ? '#0e261c' : '#2b1417';
          stroke = lastFlash!.isFingerCorrect ? '#59d499' : '#ff6161';
          strokeWidth = 2;
        } else if (isTarget) {
          fill = '#0e261c';
          stroke = '#59d499';
          strokeWidth = 2.2;
        }

        if (key.isIsoEnter && key.isoLowerX !== undefined && key.isoLowerW !== undefined) {
          const ux1 = x;
          const ux2 = x + w;
          const uy1 = y;
          const midY = (key.y + key.h * 0.5) * svgH - 2;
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
            <g key={reactKey}>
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
                opacity={isTarget ? 0.95 : 0.6}
              />
              <text
                x={(ux1 + ux2) / 2 + 4}
                y={uy1 + (midY - uy1) / 2 + 4}
                textAnchor="middle"
                fill={isTarget ? '#f4f4f6' : '#cdcdcd'}
                fontSize="11"
                fontWeight={isTarget ? '600' : '500'}
                fontFamily="'JetBrains Mono', Inter, system-ui, sans-serif"
              >
                {key.label}
              </text>
            </g>
          );
        }

        const rotateTransform = key.rotation ? `rotate(${key.rotation} ${cx} ${cy})` : undefined;

        return (
          <g key={reactKey} transform={rotateTransform}>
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
            {!isTarget && !isFlashed && w > 14 && (
              <line
                x1={x + 5}
                y1={y + 1.2}
                x2={x + w - 5}
                y2={y + 1.2}
                stroke="rgba(255,255,255,0.06)"
                strokeWidth={1}
              />
            )}
            <rect
              x={x + 6}
              y={y + h - 4}
              width={Math.max(4, w - 12)}
              height={2}
              rx={1}
              fill={fingerColor}
              opacity={isTarget ? 0.95 : 0.6}
            />
            {key.shiftLabel && (
              <text
                x={x + 7}
                y={y + 15}
                fill="#6a6b6c"
                fontSize="10"
                fontFamily="'JetBrains Mono', Inter, system-ui, sans-serif"
              >
                {key.shiftLabel}
              </text>
            )}
            <text
              x={cx}
              y={cy + 4}
              textAnchor="middle"
              fill={isTarget ? '#f4f4f6' : '#cdcdcd'}
              fontSize={key.label.length > 3 ? '10' : key.label.length > 2 ? '11' : '13'}
              fontWeight={isTarget ? '600' : '500'}
              fontFamily="'JetBrains Mono', Inter, system-ui, sans-serif"
            >
              {key.label}
            </text>
            {isHoming && (
              <line
                x1={cx - 7}
                y1={y + h - 9}
                x2={cx + 7}
                y2={y + h - 9}
                stroke="#9c9c9d"
                strokeWidth={1.6}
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
  layoutScale?: LayoutScale;
  nextKey: KeyDef | null;
  lastFlash: {
    code: string;
    isFingerCorrect: boolean;
    message: string | null;
  } | null;
  isVisionActive: boolean;
  homography: Matrix3x3 | null;
  fineTune: CalibrationFineTune;
  latestFrameRef: React.RefObject<HandLandmarkFrame | null>;
  showTrails: boolean;
  onToggleTrails: () => void;
  onOpenImportLayout?: () => void;
}

export const VirtualKeyboard: React.FC<VirtualKeyboardProps> = ({
  keys,
  layoutScale = { cols: 15, rows: 5 },
  nextKey,
  lastFlash,
  isVisionActive,
  homography,
  fineTune,
  latestFrameRef,
  showTrails,
  onToggleTrails,
  onOpenImportLayout,
}) => {
  const svgH = computeKeyboardSvgHeight(layoutScale, SVG_W);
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
    const dpr = 2;

    const drawOverlay = () => {
      ctx.clearRect(0, 0, SVG_W * dpr, svgH * dpr);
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
              ctx.lineWidth = (1.5 + (i / pts.length) * 1.4) * dpr;
              ctx.beginPath();
              ctx.moveTo(pts[i - 1].x * SVG_W * dpr, pts[i - 1].y * svgH * dpr);
              ctx.lineTo(pts[i].x * SVG_W * dpr, pts[i].y * svgH * dpr);
              ctx.stroke();
            }
            ctx.restore();
          }
        } else {
          trailsRef.current = {};
        }

        for (const p of projs) {
          const cx = Math.max(6, Math.min(SVG_W - 6, p.normX * SVG_W)) * dpr;
          const cy = Math.max(6, Math.min(svgH - 6, p.normY * svgH)) * dpr;
          const color = FINGER_COLORS[p.finger].hex;

          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, 5.5 * dpr, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.globalAlpha = 0.92;
          ctx.fill();
          ctx.lineWidth = 1.8 * dpr;
          ctx.strokeStyle = '#07080a';
          ctx.globalAlpha = 1;
          ctx.stroke();

          const label = p.finger.replace('-', '');
          ctx.font = `600 ${8.5 * dpr}px "JetBrains Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.lineJoin = 'round';
          ctx.lineWidth = 3 * dpr;
          ctx.strokeStyle = '#0d0d0f';
          ctx.strokeText(label, cx, cy - 8.5 * dpr);
          ctx.fillStyle = '#f4f4f6';
          ctx.fillText(label, cx, cy - 8.5 * dpr);
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(drawOverlay);
    };

    rafId = requestAnimationFrame(drawOverlay);
    return () => cancelAnimationFrame(rafId);
  }, [isVisionActive, homography, fineTune, showTrails, latestFrameRef, svgH]);

  return (
    <section
      aria-label="Virtual keyboard"
      className="w-full bg-surface border border-hairline rounded-xl p-3.5 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="text-sm text-mute flex items-center gap-2">
          {nextKey ? (
            <span>
              Next key: <code className="kbd text-ink">{nextKey.label}</code> · {nextKey.finger}
            </span>
          ) : (
            <span>Keymap</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {lastFlash?.message && (
            <span className="px-3 py-1.5 rounded-lg bg-danger-soft border border-danger-border text-danger text-sm flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>{lastFlash.message}</span>
            </span>
          )}
          {onOpenImportLayout && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenImportLayout();
              }}
              className="btn-secondary px-3"
            >
              Import VIA/Vial/ZMK
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleTrails();
            }}
            className={showTrails ? 'btn-toggle-active' : 'btn-toggle'}
          >
            {showTrails ? 'Motion trails: on' : 'Motion trails: off'}
          </button>
        </div>
      </div>

      <div className="relative w-full">
        <StaticKeyGrid keys={keys} svgH={svgH} nextKey={nextKey} lastFlash={lastFlash} />
        <canvas
          ref={canvasRef}
          width={SVG_W * 2}
          height={svgH * 2}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
      </div>

      <div className="mt-3 pt-3 border-t border-hairline flex flex-wrap items-center justify-start gap-x-4 gap-y-2 text-xs text-mute">
        {ALL_FINGERS.filter((f) => f !== 'L-Thumb').map((f) => (
          <span key={f} className="flex items-center gap-1.5">
            <span
              className="w-2.5 h-1.5 rounded-xs inline-block"
              style={{ backgroundColor: FINGER_COLORS[f].hex }}
            />
            {f === 'R-Thumb' ? 'Thumbs (Space)' : f}
          </span>
        ))}
      </div>
    </section>
  );
};
