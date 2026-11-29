import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import type {
  CalibrationFineTune,
  CalibrationQuad,
  CameraOrientation,
  FingerId,
  HandLandmarkFrame,
  KeyDef,
  KeyboardGeometryPreset,
  LayoutScale,
  Point2D,
} from '../types';
import { CALIBRATION_GUIDED_KEYS, HAND_CONNECTIONS } from '../utils/constants';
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
import { DEFAULT_FINE_TUNE, DEFAULT_QUAD } from '../utils/storage';

const FINGER_TO_TIP_IDX: Record<FingerId, { side: 'left' | 'right'; index: number }> = {
  'L-Thumb': { side: 'left', index: 4 },
  'L-Index': { side: 'left', index: 8 },
  'L-Middle': { side: 'left', index: 12 },
  'L-Ring': { side: 'left', index: 16 },
  'L-Pinky': { side: 'left', index: 20 },
  'R-Thumb': { side: 'right', index: 4 },
  'R-Index': { side: 'right', index: 8 },
  'R-Middle': { side: 'right', index: 12 },
  'R-Ring': { side: 'right', index: 16 },
  'R-Pinky': { side: 'right', index: 20 },
};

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

              ctx.strokeStyle = isGuidedActive
                ? '#10b981'
                : isHoming
                  ? '#34d399'
                  : 'rgba(154, 164, 178, 0.35)';
              ctx.lineWidth = isGuidedActive ? 2.5 : isHoming ? 1.8 : 1;
              ctx.stroke();

              if (isGuidedActive) {
                ctx.fillStyle = 'rgba(16, 185, 129, 0.25)';
                ctx.fill();
              } else if (isHoming) {
                ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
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
          ctx.strokeStyle = '#10b981';
          ctx.lineWidth = 2;
          ctx.stroke();

          // 21-point hand skeletons
          const frame = latestFrameRef.current;
          if (frame) {
            [frame.leftLandmarks, frame.rightLandmarks].forEach((hand, hIdx) => {
              if (!hand) return;
              ctx.strokeStyle = hIdx === 0 ? '#cbd5e1' : '#64748b';
              ctx.lineWidth = 2;
              for (const [a, b] of HAND_CONNECTIONS) {
                ctx.beginPath();
                ctx.moveTo(hand[a].x * w, hand[a].y * h);
                ctx.lineTo(hand[b].x * w, hand[b].y * h);
                ctx.stroke();
              }
              hand.forEach((pt, idx) => {
                const isTip = [4, 8, 12, 16, 20].includes(idx);
                ctx.beginPath();
                ctx.arc(pt.x * w, pt.y * h, isTip ? 4.5 : 2.2, 0, Math.PI * 2);
                ctx.fillStyle = isTip ? '#10b981' : '#e2e8f0';
                ctx.fill();
              });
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

      const tipMeta = FINGER_TO_TIP_IDX[expectedKey.finger];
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="calib-modal-title"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
    >
      <div className="bg-[#14171c] border border-[#3a4350] rounded-xl max-w-4xl w-full p-5 shadow-2xl space-y-3 max-h-[94vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 id="calib-modal-title" className="text-lg font-semibold text-[#eef1f5]">
              Calibrate keyboard alignment
            </h2>
            <p className="text-sm text-[#9aa4b2] max-w-[65ch]">
              Drag the 4 handles to the outer corners of your 5-row keyboard block, then verify the
              highlighted <code className="font-mono text-[#eef1f5]">F</code> and{' '}
              <code className="font-mono text-[#eef1f5]">J</code> homing keys match.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close calibration modal"
            className="h-10 w-10 rounded-lg text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5] flex items-center justify-center shrink-0"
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
              className={`h-10 px-3 rounded-lg font-medium ${
                calibTab === 'corners'
                  ? 'bg-[#0f2922] text-[#86efac]'
                  : 'text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5]'
              }`}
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
              className={`h-10 px-3 rounded-lg font-medium ${
                calibTab === 'guided'
                  ? 'bg-[#0f2922] text-[#86efac]'
                  : 'text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5]'
              }`}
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
              className="min-h-10 py-2 leading-6 px-3 rounded-lg bg-[#1c2026] border border-[#3a4350] text-sm text-[#eef1f5] max-w-[170px]"
            >
              <option value="">Default camera</option>
              {devices.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `Camera ${idx + 1}`}
                </option>
              ))}
            </select>

            <select
              aria-label="Keyboard Physical Geometry Preset"
              value={geometryPreset}
              onChange={(e) => onChangeGeometryPreset(e.target.value as KeyboardGeometryPreset)}
              className="min-h-10 py-2 leading-6 px-3 rounded-lg bg-[#1c2026] border border-[#3a4350] text-sm text-[#eef1f5]"
            >
              <option value="STANDARD_ANSI">Full / TKL</option>
              <option value="COMPACT_65">60% / 65%</option>
              <option value="MAC_LAPTOP">Mac laptop</option>
            </select>

            <button
              type="button"
              onClick={() => onChangeOrientation({ ...orientation, mirrorX: !orientation.mirrorX })}
              className={`h-10 px-3 rounded-lg border font-medium ${
                orientation.mirrorX
                  ? 'bg-[#0f2922] border-[#10b981] text-[#86efac]'
                  : 'bg-transparent border-[#3a4350] text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5]'
              }`}
            >
              Mirror
            </button>
            <button
              type="button"
              onClick={() => onChangeOrientation({ ...orientation, flip180: !orientation.flip180 })}
              className={`h-10 px-3 rounded-lg border font-medium ${
                orientation.flip180
                  ? 'bg-[#0f2922] border-[#10b981] text-[#86efac]'
                  : 'bg-transparent border-[#3a4350] text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5]'
              }`}
            >
              Rotate 180°
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeOrientation({ ...orientation, swapHands: !orientation.swapHands })
              }
              className={`h-10 px-3 rounded-lg border font-medium ${
                orientation.swapHands
                  ? 'bg-[#0f2922] border-[#10b981] text-[#86efac]'
                  : 'bg-transparent border-[#3a4350] text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5]'
              }`}
            >
              Swap hands
            </button>
          </div>
        </div>

        {/* Sub-Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            {(trackerStatus !== 'active' || isDemoMode) && (
              <button
                type="button"
                onClick={() => onStartCamera(orientation.deviceId)}
                className="h-10 px-3 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-[#eef1f5] font-medium"
              >
                Enable camera
              </button>
            )}
            {trackerStatus !== 'active' && (
              <button
                type="button"
                onClick={onStartDemoMode}
                className="h-10 px-3 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-[#eef1f5] font-medium"
              >
                Simulate hands
              </button>
            )}
            {calibTab === 'corners' && (
              <button
                type="button"
                onClick={handleAutoSnap}
                className="h-10 px-3 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-[#eef1f5] font-medium"
              >
                Auto-detect corners
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowWireframe((v) => !v)}
              className="h-10 px-3 rounded-lg text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5] font-medium"
            >
              {showWireframe ? 'Hide grid' : 'Show grid'}
            </button>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 text-sm ${
              perspectiveRatio > 0.72 ? 'text-[#86efac]' : 'text-[#fca5a5]'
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
          <div className="p-3 rounded-lg bg-[#0f2922] border border-[#14532d] flex flex-wrap items-center justify-between gap-3 text-sm">
            <div className="text-[#86efac] tabular-nums">
              Step {guidedStep + 1} of {guidedSequence.length}: Press{' '}
              <code className="font-mono font-semibold text-[#eef1f5]">
                [{currentGuidedKey.label}]
              </code>{' '}
              with {currentGuidedKey.finger}
            </div>
            <div className="flex items-center gap-1.5">
              {guidedSequence.map((gk, idx) => (
                <span
                  key={gk.code}
                  className={`px-2 py-1 rounded-md font-mono text-xs border ${
                    idx < guidedStep
                      ? 'bg-[#0f2922] border-[#10b981] text-[#86efac]'
                      : idx === guidedStep
                        ? 'bg-[#10b981] border-[#10b981] text-[#041f15] font-semibold'
                        : 'bg-[#14171c] border-[#252b34] text-[#7f8a99]'
                  }`}
                >
                  {gk.label}
                </span>
              ))}
            </div>
          </div>
        )}

        {statusMsg && (
          <div className="text-sm px-3 py-2 rounded-lg bg-[#1c2026] border border-[#3a4350] text-[#eef1f5]">
            {statusMsg}
          </div>
        )}

        {/* Interactive canvas + corner handles */}
        <div
          ref={containerRef}
          onPointerMove={handlePointerMove}
          onPointerUp={() => setDraggingCorner(null)}
          onPointerLeave={() => setDraggingCorner(null)}
          className="relative w-full max-w-[560px] mx-auto aspect-video bg-[#0d0f12] rounded-lg overflow-hidden border border-[#252b34] select-none touch-none"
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
                  <div className="w-6 h-6 rounded-full bg-[#0f2922] border-2 border-[#10b981] flex items-center justify-center">
                    <div className="w-2 h-2 rounded-full bg-[#eef1f5]" />
                  </div>
                  <span className="mt-1 block px-1.5 py-0.5 rounded-md bg-[#14171c] border border-[#3a4350] text-[11px] text-[#eef1f5] whitespace-nowrap">
                    {label}
                  </span>
                </div>
              );
            })}
        </div>

        {/* Flat 4-column sliders separated by hairline */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 border-t border-[#252b34] pt-4 text-sm">
          <label className="block space-y-1">
            <div className="flex justify-between text-[#9aa4b2]">
              <span>Horizontal offset</span>
              <span className="tabular-nums text-[#eef1f5]">
                {(fineTune.offsetX * 100).toFixed(1)}%
              </span>
            </div>
            <input
              type="range"
              min={-0.05}
              max={0.05}
              step={0.002}
              value={fineTune.offsetX}
              onChange={(e) =>
                onChangeFineTune({ ...fineTune, offsetX: parseFloat(e.target.value) })
              }
              className="w-full accent-emerald-500"
            />
          </label>
          <label className="block space-y-1">
            <div className="flex justify-between text-[#9aa4b2]">
              <span>Vertical offset</span>
              <span className="tabular-nums text-[#eef1f5]">
                {(fineTune.offsetY * 100).toFixed(1)}%
              </span>
            </div>
            <input
              type="range"
              min={-0.05}
              max={0.05}
              step={0.002}
              value={fineTune.offsetY}
              onChange={(e) =>
                onChangeFineTune({ ...fineTune, offsetY: parseFloat(e.target.value) })
              }
              className="w-full accent-emerald-500"
            />
          </label>
          <label className="block space-y-1">
            <div className="flex justify-between text-[#9aa4b2]">
              <span>Hover parallax</span>
              <span className="tabular-nums text-[#eef1f5]">
                {(fineTune.parallaxFactor * 100).toFixed(0)}%
              </span>
            </div>
            <input
              type="range"
              min={-0.15}
              max={0.15}
              step={0.01}
              value={fineTune.parallaxFactor}
              onChange={(e) =>
                onChangeFineTune({ ...fineTune, parallaxFactor: parseFloat(e.target.value) })
              }
              className="w-full accent-emerald-500"
            />
          </label>
          <label className="block space-y-1">
            <div className="flex justify-between text-[#9aa4b2]">
              <span>Camera latency</span>
              <span className="tabular-nums text-[#eef1f5]">{orientation.latencyOffsetMs} ms</span>
            </div>
            <input
              type="range"
              min={0}
              max={150}
              step={5}
              value={orientation.latencyOffsetMs}
              onChange={(e) =>
                onChangeOrientation({
                  ...orientation,
                  latencyOffsetMs: parseInt(e.target.value, 10),
                })
              }
              className="w-full accent-emerald-500"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={() => {
              onChangeQuad({
                topLeft: { ...DEFAULT_QUAD.topLeft },
                topRight: { ...DEFAULT_QUAD.topRight },
                bottomLeft: { ...DEFAULT_QUAD.bottomLeft },
                bottomRight: { ...DEFAULT_QUAD.bottomRight },
              });
              onChangeFineTune({ ...DEFAULT_FINE_TUNE });
              setStatusMsg('Reset corner handles and sliders to default values.');
            }}
            className="h-10 px-4 rounded-lg text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5] text-sm font-medium"
          >
            Reset defaults
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-5 rounded-lg bg-[#10b981] hover:bg-[#34d399] text-[#041f15] text-sm font-medium"
          >
            Save calibration
          </button>
        </div>
      </div>
    </div>
  );
};
