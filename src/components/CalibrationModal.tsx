import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import type {
  CalibrationFineTune,
  CalibrationQuad,
  CameraOrientation,
  HandLandmarkFrame,
  KeyDef,
  KeyboardGeometryPreset,
  LayoutScale,
  Point2D,
} from '../types';
import { CALIBRATION_GUIDED_KEYS, FINGER_TO_LANDMARK } from '../utils/constants';
import { getRotatedKeyCorners } from '../utils/customLayouts';
import {
  applyHomography,
  autoDetectKeyboardQuad,
  computeHomography,
  computeHomographyFromPoints,
  invertHomography,
  quadFromHomography,
} from '../utils/homography';
import { findKeyByCode } from '../utils/qwertyLayout';
import { DEFAULT_FINE_TUNE, DEFAULT_QUAD, cloneQuad } from '../utils/storage';
import { drawHandSkeleton, drawOrientedVideoFrame } from '../utils/uiHelpers';

export interface CalibrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  trackerStatus: string;
  isDemoMode: boolean;
  devices: MediaDeviceInfo[];
  onStartCamera: (deviceId?: string | null) => void;
  onStartDemoMode: () => void;
  onDemoKeystroke?: (keyDef: KeyDef) => void;
  quad: CalibrationQuad;
  onChangeQuad: (q: CalibrationQuad) => void;
  fineTune: CalibrationFineTune;
  onChangeFineTune: (ft: CalibrationFineTune) => void;
  orientation: CameraOrientation;
  onChangeOrientation: (o: CameraOrientation) => void;
  geometryPreset: KeyboardGeometryPreset;
  onChangeGeometryPreset: (g: KeyboardGeometryPreset) => void;
  keys: KeyDef[];
  layoutScale?: LayoutScale;
  latestFrameRef: React.RefObject<HandLandmarkFrame | null>;
}

export const CalibrationModal: React.FC<CalibrationModalProps> = ({
  isOpen,
  onClose,
  videoRef,
  trackerStatus,
  isDemoMode,
  devices,
  onStartCamera,
  onStartDemoMode,
  onDemoKeystroke,
  quad,
  onChangeQuad,
  fineTune,
  onChangeFineTune,
  orientation,
  onChangeOrientation,
  geometryPreset,
  onChangeGeometryPreset,
  keys,
  layoutScale = { cols: 15, rows: 5 },
  latestFrameRef,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [draggingCorner, setDraggingCorner] = useState<keyof CalibrationQuad | null>(null);
  const [showWireframe, setShowWireframe] = useState(true);
  const [calibTab, setCalibTab] = useState<'corners' | 'guided'>('corners');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [guidedStep, setGuidedStep] = useState(0);
  const [guidedPairs, setGuidedPairs] = useState<{ src: Point2D; dst: Point2D }[]>([]);

  const guidedSequence = useMemo(() => {
    const std = CALIBRATION_GUIDED_KEYS.map((code) => findKeyByCode(keys, code)).filter(
      (k): k is KeyDef => Boolean(k)
    );
    if (std.length === CALIBRATION_GUIDED_KEYS.length) return std;
    if (keys.length === 0) return [];

    const byDist = (tx: number, ty: number, candidates = keys) =>
      [...candidates].sort(
        (a, b) =>
          Math.hypot(a.x + a.w / 2 - tx, a.y + a.h / 2 - ty) -
          Math.hypot(b.x + b.w / 2 - tx, b.y + b.h / 2 - ty)
      )[0];

    const picks = [
      byDist(0.08, 0.1),
      byDist(0.92, 0.1),
      byDist(0.1, 0.9),
      byDist(0.9, 0.9),
      keys.find((k) => k.isHoming && k.finger === 'L-Index') ?? byDist(0.32, 0.5),
      keys.find((k) => k.isHoming && k.finger === 'R-Index') ?? byDist(0.68, 0.5),
    ].filter((k): k is KeyDef => Boolean(k));

    const seen = new Set<string>();
    return picks.filter((k) => {
      const id = k.id ?? k.code;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }, [keys]);

  // Canvas preview loop (video + H^-1 wireframe + quad + 21-point skeletons)
  useEffect(() => {
    if (!isOpen) return;
    let rafId: number;

    const renderOverlay = () => {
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
          }

          const H = computeHomography(quad);
          const Hinv = H ? invertHomography(H) : null;
          if (showWireframe && Hinv) {
            for (const key of keys) {
              const isHoming = key.isHoming ?? (key.code === 'KeyF' || key.code === 'KeyJ');
              const isGuidedActive =
                calibTab === 'guided' && guidedSequence[guidedStep]?.code === key.code;

              const projectPt = (pt: Point2D) => applyHomography(Hinv, pt);

              if (key.isIsoEnter && key.isoLowerX !== undefined && key.isoLowerW !== undefined) {
                const midY = key.y + key.h * 0.5;
                const pts = [
                  { x: key.x - fineTune.offsetX, y: key.y - fineTune.offsetY },
                  { x: key.x + key.w - fineTune.offsetX, y: key.y - fineTune.offsetY },
                  { x: key.x + key.w - fineTune.offsetX, y: key.y + key.h - fineTune.offsetY },
                  { x: key.isoLowerX - fineTune.offsetX, y: key.y + key.h - fineTune.offsetY },
                  { x: key.isoLowerX - fineTune.offsetX, y: midY - fineTune.offsetY },
                  { x: key.x - fineTune.offsetX, y: midY - fineTune.offsetY },
                ].map(projectPt);

                ctx.beginPath();
                ctx.moveTo(pts[0].x * w, pts[0].y * h);
                for (let idx = 1; idx < pts.length; idx++) {
                  ctx.lineTo(pts[idx].x * w, pts[idx].y * h);
                }
                ctx.closePath();
              } else {
                const rawCorners = getRotatedKeyCorners(key, layoutScale).map((pt) =>
                  projectPt({ x: pt.x - fineTune.offsetX, y: pt.y - fineTune.offsetY })
                );

                ctx.beginPath();
                ctx.moveTo(rawCorners[0].x * w, rawCorners[0].y * h);
                ctx.lineTo(rawCorners[1].x * w, rawCorners[1].y * h);
                ctx.lineTo(rawCorners[2].x * w, rawCorners[2].y * h);
                ctx.lineTo(rawCorners[3].x * w, rawCorners[3].y * h);
                ctx.closePath();
              }

              ctx.strokeStyle =
                isGuidedActive || isHoming ? '#59d499' : 'rgba(156, 156, 157, 0.32)';
              ctx.lineWidth = isGuidedActive ? 2.5 : isHoming ? 1.8 : 1;
              ctx.stroke();

              if (isGuidedActive) {
                ctx.fillStyle = 'rgba(89, 212, 153, 0.25)';
                ctx.fill();
              } else if (isHoming) {
                ctx.fillStyle = 'rgba(89, 212, 153, 0.14)';
                ctx.fill();
              }
            }
          }

          // Quad boundary
          ctx.beginPath();
          ctx.moveTo(quad.topLeft.x * w, quad.topLeft.y * h);
          ctx.lineTo(quad.topRight.x * w, quad.topRight.y * h);
          ctx.lineTo(quad.bottomRight.x * w, quad.bottomRight.y * h);
          ctx.lineTo(quad.bottomLeft.x * w, quad.bottomLeft.y * h);
          ctx.closePath();
          ctx.strokeStyle = '#59d499';
          ctx.lineWidth = 2;
          ctx.stroke();

          // 21-point hand skeletons
          const frame = latestFrameRef.current;
          if (frame) {
            drawHandSkeleton(ctx, frame, w, h, {
              lineWidth: 2,
              tipRadius: 4.5,
              jointRadius: 2.2,
            });
          }
        }
      }
      rafId = requestAnimationFrame(renderOverlay);
    };

    rafId = requestAnimationFrame(renderOverlay);
    return () => cancelAnimationFrame(rafId);
  }, [
    isOpen,
    videoRef,
    isDemoMode,
    orientation,
    quad,
    fineTune,
    keys,
    showWireframe,
    latestFrameRef,
    calibTab,
    guidedSequence,
    guidedStep,
    layoutScale,
  ]);

  // Guided Press-to-Calibrate keyboard capture
  useEffect(() => {
    if (!isOpen || calibTab !== 'guided') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.repeat) return;
      const expectedKey = guidedSequence[guidedStep];
      if (!expectedKey) return;

      if (e.code !== expectedKey.code) {
        setStatusMsg(`Expected [${expectedKey.label}] (${expectedKey.code}), pressed ${e.code}`);
        return;
      }

      e.preventDefault();
      if (isDemoMode) {
        onDemoKeystroke?.(expectedKey);
      }

      const frame = latestFrameRef.current;
      if (!frame) {
        setStatusMsg('No hand skeleton visible. Enable your camera or simulate hands first.');
        return;
      }

      const tipMeta = FINGER_TO_LANDMARK[expectedKey.finger];
      const hand = tipMeta.side === 'left' ? frame.leftLandmarks : frame.rightLandmarks;
      const tip = hand?.[tipMeta.index];
      if (!tip) {
        setStatusMsg(
          `Could not see your ${tipMeta.side} hand for [${expectedKey.label}]. Keep both hands in frame.`
        );
        return;
      }

      const dstPt: Point2D = {
        x: expectedKey.x + expectedKey.w / 2,
        y: expectedKey.y + expectedKey.h / 2,
      };
      const nextPairs = [...guidedPairs, { src: { x: tip.x, y: tip.y }, dst: dstPt }];

      if (nextPairs.length >= guidedSequence.length) {
        const H = computeHomographyFromPoints(
          nextPairs.map((p) => p.src),
          nextPairs.map((p) => p.dst)
        );
        const solvedQuad = H ? quadFromHomography(H) : null;
        if (solvedQuad) {
          onChangeQuad(solvedQuad);
          onChangeFineTune({ ...fineTune, offsetX: 0, offsetY: 0 });
          setStatusMsg('Calibrated 6-point homography. Verify F and J alignment below.');
          setGuidedPairs([]);
          setGuidedStep(0);
          setCalibTab('corners');
        } else {
          setStatusMsg('Solved homography was degenerate. Retry pressing all 6 keys.');
          setGuidedPairs([]);
          setGuidedStep(0);
        }
      } else {
        setGuidedPairs(nextPairs);
        setGuidedStep((s) => s + 1);
        setStatusMsg(
          `Captured [${expectedKey.label}] (${nextPairs.length}/${guidedSequence.length})`
        );
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isOpen,
    calibTab,
    guidedSequence,
    guidedStep,
    guidedPairs,
    isDemoMode,
    onDemoKeystroke,
    latestFrameRef,
    onChangeQuad,
    onChangeFineTune,
    fineTune,
  ]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingCorner || !containerRef.current || calibTab !== 'corners') return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = Math.max(0.01, Math.min(0.99, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0.01, Math.min(0.99, (e.clientY - rect.top) / rect.height));
    onChangeQuad({ ...quad, [draggingCorner]: { x, y } });
  };

  const handleAutoSnap = () => {
    if (!videoRef.current || trackerStatus !== 'active' || isDemoMode) {
      setStatusMsg('Start a live webcam feed first to auto-detect physical keyboard edges.');
      return;
    }
    const detected = autoDetectKeyboardQuad(videoRef.current, orientation);
    if (detected) {
      onChangeQuad(detected);
      setStatusMsg('Snapped to outer keyboard edges. Fine-tune pins if needed.');
    } else {
      setStatusMsg('Could not detect clear bezel contrast. Drag corner pins manually.');
    }
  };

  if (!isOpen) return null;

  const cornersMeta: { key: keyof CalibrationQuad; label: string }[] = [
    { key: 'topLeft', label: 'Top-left' },
    { key: 'topRight', label: 'Top-right' },
    { key: 'bottomLeft', label: 'Bottom-left' },
    { key: 'bottomRight', label: 'Bottom-right' },
  ];

  const topWidth = Math.hypot(quad.topRight.x - quad.topLeft.x, quad.topRight.y - quad.topLeft.y);
  const bottomWidth = Math.hypot(
    quad.bottomRight.x - quad.bottomLeft.x,
    quad.bottomRight.y - quad.bottomLeft.y
  );
  const perspectiveRatio = topWidth / Math.max(0.05, bottomWidth);
  const currentGuidedKey = guidedSequence[guidedStep];

  const orientationToggles: Array<{ key: 'mirrorX' | 'flip180' | 'swapHands'; label: string }> = [
    { key: 'mirrorX', label: 'Mirror' },
    { key: 'flip180', label: 'Rotate 180°' },
    { key: 'swapHands', label: 'Swap hands' },
  ];

  const fineTuneSliders = [
    {
      label: 'Horizontal offset',
      value: fineTune.offsetX,
      display: `${(fineTune.offsetX * 100).toFixed(1)}%`,
      min: -0.05,
      max: 0.05,
      step: 0.002,
      onChange: (val: number) => onChangeFineTune({ ...fineTune, offsetX: val }),
    },
    {
      label: 'Vertical offset',
      value: fineTune.offsetY,
      display: `${(fineTune.offsetY * 100).toFixed(1)}%`,
      min: -0.05,
      max: 0.05,
      step: 0.002,
      onChange: (val: number) => onChangeFineTune({ ...fineTune, offsetY: val }),
    },
    {
      label: 'Hover parallax',
      value: fineTune.parallaxFactor,
      display: `${(fineTune.parallaxFactor * 100).toFixed(0)}%`,
      min: -0.15,
      max: 0.15,
      step: 0.01,
      onChange: (val: number) => onChangeFineTune({ ...fineTune, parallaxFactor: val }),
    },
    {
      label: 'Camera latency',
      value: orientation.latencyOffsetMs,
      display: `${orientation.latencyOffsetMs} ms`,
      min: 0,
      max: 150,
      step: 5,
      onChange: (val: number) =>
        onChangeOrientation({ ...orientation, latencyOffsetMs: Math.round(val) }),
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="calib-modal-title"
      className="modal-backdrop"
    >
      <div className="modal-panel max-w-4xl p-5 space-y-3 max-h-[94vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 id="calib-modal-title" className="text-lg font-semibold text-ink">
              Calibrate keyboard alignment
            </h2>
            <p className="text-sm text-mute max-w-[65ch]">
              Drag the 4 handles to the outer corners of your 5-row keyboard block, then verify the
              highlighted <kbd className="kbd">F</kbd> and <kbd className="kbd">J</kbd> homing keys
              match.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close calibration modal"
            className="btn-icon"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Tabs & Camera Orientation Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setCalibTab('corners')}
              className={calibTab === 'corners' ? 'btn-tab-active px-3' : 'btn-tab px-3'}
            >
              Corner handles
            </button>
            <button
              type="button"
              onClick={() => {
                setCalibTab('guided');
                setGuidedStep(0);
                setGuidedPairs([]);
                setStatusMsg(null);
              }}
              className={calibTab === 'guided' ? 'btn-tab-active px-3' : 'btn-tab px-3'}
            >
              Guided 6-key setup
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Camera Device"
              value={orientation.deviceId ?? ''}
              onChange={(e) => {
                const nextId = e.target.value || null;
                onChangeOrientation({ ...orientation, deviceId: nextId });
                if (trackerStatus === 'active' && !isDemoMode) {
                  onStartCamera(nextId);
                }
              }}
              className="field max-w-[170px]"
            >
              <option value="" className="bg-surface">
                Default camera
              </option>
              {devices.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId} className="bg-surface">
                  {d.label || `Camera ${idx + 1}`}
                </option>
              ))}
            </select>

            <select
              aria-label="Keyboard Physical Geometry Preset"
              value={geometryPreset}
              onChange={(e) => onChangeGeometryPreset(e.target.value as KeyboardGeometryPreset)}
              className="field"
            >
              <option value="STANDARD_ANSI" className="bg-surface">
                Full / TKL
              </option>
              <option value="COMPACT_65" className="bg-surface">
                60% / 65%
              </option>
              <option value="MAC_LAPTOP" className="bg-surface">
                Mac laptop
              </option>
            </select>

            {orientationToggles.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => onChangeOrientation({ ...orientation, [key]: !orientation[key] })}
                className={orientation[key] ? 'btn-toggle-active' : 'btn-toggle'}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Sub-Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            {(trackerStatus !== 'active' || isDemoMode) && (
              <button
                type="button"
                onClick={() => onStartCamera(orientation.deviceId)}
                className="btn-secondary px-3"
              >
                Enable camera
              </button>
            )}
            {trackerStatus !== 'active' && (
              <button type="button" onClick={onStartDemoMode} className="btn-secondary px-3">
                Simulate hands
              </button>
            )}
            {calibTab === 'corners' && (
              <button type="button" onClick={handleAutoSnap} className="btn-secondary px-3">
                Auto-detect corners
              </button>
            )}
            <button type="button" onClick={() => setShowWireframe((v) => !v)} className="btn-ghost">
              {showWireframe ? 'Hide grid' : 'Show grid'}
            </button>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 text-sm ${
              perspectiveRatio > 0.72 ? 'text-accent' : 'text-danger'
            }`}
          >
            {perspectiveRatio > 0.72 ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            )}
            <span>{perspectiveRatio > 0.72 ? 'Overhead angle' : 'Steep angle'}</span>
          </span>
        </div>

        {/* Guided 6-key prompt */}
        {calibTab === 'guided' && currentGuidedKey && (
          <div className="p-3 rounded-lg bg-[#0e261c] border border-accent-border flex flex-wrap items-center justify-between gap-3 text-sm">
            <div className="text-accent tabular-nums">
              Step {guidedStep + 1} of {guidedSequence.length}: Press{' '}
              <code className="font-mono font-semibold text-ink">[{currentGuidedKey.label}]</code>{' '}
              with {currentGuidedKey.finger}
            </div>
            <div className="flex items-center gap-1.5">
              {guidedSequence.map((gk, idx) => (
                <span
                  key={gk.code}
                  className={`px-2 py-1 rounded-md font-mono text-xs border ${
                    idx < guidedStep
                      ? 'bg-accent-soft border-accent-border text-accent'
                      : idx === guidedStep
                        ? 'bg-primary border-primary text-on-primary font-semibold'
                        : 'bg-surface border-hairline text-ash'
                  }`}
                >
                  {gk.label}
                </span>
              ))}
            </div>
          </div>
        )}

        {statusMsg && (
          <div className="text-sm px-3 py-2 rounded-lg bg-elevated border border-hairline-strong text-ink">
            {statusMsg}
          </div>
        )}

        {/* Interactive canvas + corner handles */}
        <div
          ref={containerRef}
          onPointerMove={handlePointerMove}
          onPointerUp={() => setDraggingCorner(null)}
          onPointerLeave={() => setDraggingCorner(null)}
          className="relative w-full max-w-[560px] mx-auto aspect-video bg-canvas rounded-lg overflow-hidden border border-hairline select-none touch-none"
        >
          <canvas ref={canvasRef} width={960} height={540} className="w-full h-full object-fill" />

          {calibTab === 'corners' &&
            cornersMeta.map(({ key, label }) => {
              const pt = quad[key];
              return (
                <div
                  key={key}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDraggingCorner(key);
                  }}
                  style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 cursor-grab active:cursor-grabbing"
                >
                  <div className="w-6 h-6 rounded-full bg-[#0e261c] border-2 border-accent flex items-center justify-center">
                    <div className="w-2 h-2 rounded-full bg-ink" />
                  </div>
                  <span className="mt-1 block px-1.5 py-0.5 rounded-md bg-surface border border-hairline-strong text-[11px] text-ink whitespace-nowrap">
                    {label}
                  </span>
                </div>
              );
            })}
        </div>

        {/* Flat 4-column sliders separated by hairline */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 border-t border-hairline pt-4 text-sm">
          {fineTuneSliders.map((s) => (
            <label key={s.label} className="block space-y-1">
              <div className="flex justify-between text-mute">
                <span>{s.label}</span>
                <span className="tabular-nums text-ink">{s.display}</span>
              </div>
              <input
                type="range"
                min={s.min}
                max={s.max}
                step={s.step}
                value={s.value}
                onChange={(e) => s.onChange(parseFloat(e.target.value))}
                className="w-full"
              />
            </label>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={() => {
              onChangeQuad(cloneQuad(DEFAULT_QUAD));
              onChangeFineTune({ ...DEFAULT_FINE_TUNE });
              setStatusMsg('Reset corner handles and sliders to default values.');
            }}
            className="btn-ghost px-4"
          >
            Reset defaults
          </button>
          <button type="button" onClick={onClose} className="btn-primary px-5">
            Save calibration
          </button>
        </div>
      </div>
    </div>
  );
};
