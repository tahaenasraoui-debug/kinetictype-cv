import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Crosshair,
  FlipHorizontal2,
  Hand,
  RotateCw,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import type {
  CalibrationFineTune,
  CalibrationQuad,
  CameraOrientation,
  FingerId,
  HandLandmarkFrame,
  KeyDef,
  KeyboardGeometryPreset,
  Point2D,
} from '../types';
import { CALIBRATION_GUIDED_KEYS, HAND_CONNECTIONS } from '../utils/constants';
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

  const guidedSequence = useMemo(
    () =>
      CALIBRATION_GUIDED_KEYS.map((code) => findKeyByCode(keys, code)).filter((k): k is KeyDef =>
        Boolean(k)
      ),
    [keys]
  );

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
            ctx.fillStyle = '#09090b';
            ctx.fillRect(0, 0, w, h);
          }

          const H = computeHomography(quad);
          const Hinv = H ? invertHomography(H) : null;
          if (showWireframe && Hinv) {
            for (const key of keys) {
              const isHoming = key.code === 'KeyF' || key.code === 'KeyJ';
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
                const corners = [
                  { x: key.x - fineTune.offsetX, y: key.y - fineTune.offsetY },
                  { x: key.x + key.w - fineTune.offsetX, y: key.y - fineTune.offsetY },
                  { x: key.x + key.w - fineTune.offsetX, y: key.y + key.h - fineTune.offsetY },
                  { x: key.x - fineTune.offsetX, y: key.y + key.h - fineTune.offsetY },
                ].map(projectPt);

                ctx.beginPath();
                ctx.moveTo(corners[0].x * w, corners[0].y * h);
                ctx.lineTo(corners[1].x * w, corners[1].y * h);
                ctx.lineTo(corners[2].x * w, corners[2].y * h);
                ctx.lineTo(corners[3].x * w, corners[3].y * h);
                ctx.closePath();
              }

              ctx.strokeStyle = isGuidedActive
                ? '#10b981'
                : isHoming
                  ? '#22d3ee'
                  : 'rgba(161, 161, 170, 0.42)';
              ctx.lineWidth = isGuidedActive ? 2.8 : isHoming ? 2 : 1;
              ctx.stroke();

              if (isGuidedActive) {
                ctx.fillStyle = 'rgba(16, 185, 129, 0.32)';
                ctx.fill();
              } else if (isHoming) {
                ctx.fillStyle = 'rgba(34, 211, 238, 0.22)';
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
              ctx.strokeStyle = hIdx === 0 ? '#38bdf8' : '#a78bfa';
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
                ctx.arc(pt.x * w, pt.y * h, isTip ? 5 : 2.5, 0, Math.PI * 2);
                ctx.fillStyle = isTip ? '#f43f5e' : '#ffffff';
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
  ]);

  // Guided Press-to-Calibrate keyboard capture
  useEffect(() => {
    if (!isOpen || calibTab !== 'guided') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.repeat) return;
      const expectedKey = guidedSequence[guidedStep];
      if (!expectedKey) return;

      if (e.code !== expectedKey.code) {
        setStatusMsg(`Expected [${expectedKey.label}] (${expectedKey.code}), pressed ${e.code}.`);
        return;
      }

      e.preventDefault();
      if (isDemoMode) {
        onDemoKeystroke?.(expectedKey);
      }

      const frame = latestFrameRef.current;
      if (!frame) {
        setStatusMsg('No hand skeleton visible. Enable Webcam or CV Demo Mode first.');
        return;
      }

      const tipMeta = FINGER_TO_TIP_IDX[expectedKey.finger];
      const hand = tipMeta.side === 'left' ? frame.leftLandmarks : frame.rightLandmarks;
      const tip = hand?.[tipMeta.index];
      if (!tip) {
        setStatusMsg(
          `Could not see your ${tipMeta.side} hand for [${expectedKey.label}]. Keep hands in frame.`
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
          setStatusMsg(
            'Calibrated 6-point homography from physical keystrokes! Verify F & J alignment.'
          );
          setGuidedPairs([]);
          setGuidedStep(0);
          setCalibTab('corners');
        } else {
          setStatusMsg(
            'Solved homography was degenerate — please retry pressing the 6 spread keys.'
          );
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
      setStatusMsg('Snapped to outer keyboard bezel edges. Fine-tune pins if needed.');
    } else {
      setStatusMsg('Could not detect clear bezel contrast — drag pins manually.');
    }
  };

  if (!isOpen) return null;

  const cornersMeta: { key: keyof CalibrationQuad; label: string }[] = [
    { key: 'topLeft', label: 'TL Outer [~/Esc]' },
    { key: 'topRight', label: 'TR Outer [Bksp]' },
    { key: 'bottomLeft', label: 'BL Outer [L-Ctrl]' },
    { key: 'bottomRight', label: 'BR Outer [R-Ctrl]' },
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
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-4xl w-full p-4 sm:p-5 shadow-2xl space-y-3 max-h-[94vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="calib-modal-title"
              className="text-lg font-bold text-white flex items-center gap-2"
            >
              <Crosshair className="w-5 h-5 text-emerald-400" />
              Projective Keyboard Calibration Studio
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Align the 4 corner handles to the{' '}
              <strong className="text-zinc-200">outer edges</strong> of your 5-row typing block (
              <code className="text-zinc-200">~</code> top-left,{' '}
              <code className="text-zinc-200">Bksp</code> top-right,{' '}
              <code className="text-zinc-200">L-Ctrl</code> bottom-left,{' '}
              <code className="text-zinc-200">R-Ctrl</code> bottom-right). Verify cyan{' '}
              <strong className="text-cyan-300">F</strong> &{' '}
              <strong className="text-cyan-300">J</strong> boxes align with your physical homing
              keys.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close calibration modal"
            className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switch & Camera Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1 bg-zinc-950 border border-zinc-800 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setCalibTab('corners')}
              className={`px-3 py-1 rounded-lg font-medium transition ${
                calibTab === 'corners'
                  ? 'bg-zinc-800 text-emerald-400'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              4-Corner Drag
            </button>
            <button
              type="button"
              onClick={() => {
                setCalibTab('guided');
                setGuidedStep(0);
                setGuidedPairs([]);
                setStatusMsg(null);
              }}
              className={`px-3 py-1 rounded-lg font-medium flex items-center gap-1.5 transition ${
                calibTab === 'guided'
                  ? 'bg-zinc-800 text-cyan-400'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Target className="w-3.5 h-3.5" />
              Guided 6-Key Calibrate
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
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
              className="bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1 text-zinc-200 text-xs max-w-[170px]"
            >
              <option value="">Default Camera</option>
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
              className="bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1 text-zinc-200 text-xs"
            >
              <option value="STANDARD_ANSI">Full / TKL</option>
              <option value="COMPACT_65">60% / 65%</option>
              <option value="MAC_LAPTOP">Mac Laptop</option>
            </select>

            <button
              type="button"
              onClick={() => onChangeOrientation({ ...orientation, mirrorX: !orientation.mirrorX })}
              className={`px-2 py-1 rounded-lg border flex items-center gap-1 ${
                orientation.mirrorX
                  ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300'
                  : 'bg-zinc-800 border-zinc-700 text-zinc-400'
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
              Mirror
            </button>
            <button
              type="button"
              onClick={() => onChangeOrientation({ ...orientation, flip180: !orientation.flip180 })}
              className={`px-2 py-1 rounded-lg border flex items-center gap-1 ${
                orientation.flip180
                  ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300'
                  : 'bg-zinc-800 border-zinc-700 text-zinc-400'
              }`}
            >
              <RotateCw className="w-3.5 h-3.5" />
              180°
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeOrientation({ ...orientation, swapHands: !orientation.swapHands })
              }
              className={`px-2 py-1 rounded-lg border flex items-center gap-1 ${
                orientation.swapHands
                  ? 'bg-purple-500/20 border-purple-500/40 text-purple-300'
                  : 'bg-zinc-800 border-zinc-700 text-zinc-400'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
              Swap L/R
            </button>
          </div>
        </div>

        {/* Sub-Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {(trackerStatus !== 'active' || isDemoMode) && (
              <button
                type="button"
                onClick={() => onStartCamera(orientation.deviceId)}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium flex items-center gap-1.5"
              >
                <Camera className="w-3.5 h-3.5" />
                Enable Webcam Feed
              </button>
            )}
            {trackerStatus !== 'active' && (
              <button
                type="button"
                onClick={onStartDemoMode}
                className="px-3 py-1.5 rounded-lg bg-purple-500/15 border border-purple-500/40 text-purple-300 hover:bg-purple-500/25 font-medium"
              >
                Try Demo CV Hands
              </button>
            )}
            {calibTab === 'corners' && (
              <button
                type="button"
                onClick={handleAutoSnap}
                className="px-3 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/25 font-medium flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Auto-Detect Corners
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowWireframe((v) => !v)}
              className="px-3 py-1.5 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-300 hover:text-white"
            >
              {showWireframe ? 'Hide H⁻¹ Wireframe' : 'Show H⁻¹ Wireframe'}
            </button>
          </div>

          <span
            className={`px-2.5 py-1 rounded-md border font-medium ${
              perspectiveRatio > 0.72
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
            }`}
          >
            {perspectiveRatio > 0.72 ? 'Optimal Overhead Angle' : 'Steep Angle — Parallax Active'}
          </span>
        </div>

        {/* Guided Press-to-Calibrate Prompt Banner */}
        {calibTab === 'guided' && currentGuidedKey && (
          <div className="p-3 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <span className="text-cyan-300 font-semibold">
                Step {guidedStep + 1} / {guidedSequence.length}:
              </span>{' '}
              <span className="text-zinc-200">
                Press <strong className="font-mono text-white">[{currentGuidedKey.label}]</strong>{' '}
                with your <strong className="text-emerald-300">{currentGuidedKey.finger}</strong>
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {guidedSequence.map((gk, idx) => (
                <span
                  key={gk.code}
                  className={`px-2 py-0.5 rounded font-mono text-[11px] border ${
                    idx < guidedStep
                      ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                      : idx === guidedStep
                        ? 'bg-cyan-500/25 border-cyan-400 text-white font-bold'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-500'
                  }`}
                >
                  {gk.label}
                </span>
              ))}
            </div>
          </div>
        )}

        {statusMsg && (
          <div className="text-xs px-3 py-1.5 rounded-lg bg-zinc-800/90 border border-zinc-700 text-cyan-300">
            {statusMsg}
          </div>
        )}

        {/* Interactive Video + Draggable Pins */}
        <div
          ref={containerRef}
          onPointerMove={handlePointerMove}
          onPointerUp={() => setDraggingCorner(null)}
          onPointerLeave={() => setDraggingCorner(null)}
          className="relative w-full max-w-[660px] mx-auto aspect-video bg-zinc-950 rounded-xl overflow-hidden border border-zinc-800 select-none touch-none"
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
                  className="absolute -translate-x-1/2 -translate-y-1/2 cursor-grab active:cursor-grabbing group"
                >
                  <div className="w-6 h-6 rounded-full bg-emerald-500/30 border-2 border-emerald-400 flex items-center justify-center shadow-lg group-hover:scale-110 transition">
                    <div className="w-2 h-2 rounded-full bg-white" />
                  </div>
                  <span className="mt-1 block px-1.5 py-0.5 rounded bg-zinc-950/90 border border-zinc-700 text-[10px] font-mono text-emerald-300 whitespace-nowrap">
                    {label}
                  </span>
                </div>
              );
            })}
        </div>

        {/* Fine-Tuning, Signed Parallax & Latency Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-zinc-950/70 border border-zinc-800 rounded-xl p-3 text-xs">
          <label className="block">
            <div className="flex justify-between text-zinc-400 mb-1">
              <span>F/J Horizontal Nudge</span>
              <span className="font-mono text-zinc-200">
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
              className="w-full accent-cyan-400"
            />
          </label>
          <label className="block">
            <div className="flex justify-between text-zinc-400 mb-1">
              <span>F/J Vertical Nudge</span>
              <span className="font-mono text-zinc-200">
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
              className="w-full accent-cyan-400"
            />
          </label>
          <label className="block">
            <div className="flex justify-between text-zinc-400 mb-1">
              <span>Hover Parallax (Signed)</span>
              <span className="font-mono text-zinc-200">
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
              className="w-full accent-emerald-400"
            />
          </label>
          <label className="block">
            <div className="flex justify-between text-zinc-400 mb-1">
              <span>Camera Latency Offset</span>
              <span className="font-mono text-zinc-200">{orientation.latencyOffsetMs} ms</span>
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
              className="w-full accent-purple-400"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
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
              setStatusMsg('Reset quad and fine-tuning sliders to default.');
            }}
            className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-medium"
          >
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center gap-2"
          >
            <Check className="w-4 h-4" />
            Save Calibration & Resume
          </button>
        </div>
      </div>
    </div>
  );
};
