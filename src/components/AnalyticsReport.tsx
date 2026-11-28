import React, { useEffect, useState } from 'react';
import { Activity, BarChart3, Flame, Hand, Pause, Play, RotateCcw, Zap } from 'lucide-react';
import type {
  CalibrationFineTune,
  FingerId,
  KeyDef,
  KeystrokeEventRecord,
  Point3D,
  SessionSummary,
} from '../types';
import { HAND_CONNECTIONS } from '../utils/constants';
import { applyHomography, type Matrix3x3 } from '../utils/homography';
import { ALL_FINGERS, FINGER_COLORS } from '../utils/qwertyLayout';

const FINGER_TO_LANDMARK: Record<FingerId, { side: 'left' | 'right'; index: number }> = {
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

export interface AnalyticsReportProps {
  summary: SessionSummary;
  mistakeRecords: KeystrokeEventRecord[];
  keys: KeyDef[];
  homography: Matrix3x3 | null;
  fineTune: CalibrationFineTune;
  onTrainWeaknesses: () => void;
  onRestart: () => void;
}

export const AnalyticsReport: React.FC<AnalyticsReportProps> = ({
  summary,
  mistakeRecords,
  keys,
  homography,
  fineTune,
  onTrainWeaknesses,
  onRestart,
}) => {
  const [selectedMistakeIdx, setSelectedMistakeIdx] = useState(0);
  const [replayFrameIdx, setReplayFrameIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<0.25 | 0.5 | 1>(0.5);

  const activeMistake = mistakeRecords[selectedMistakeIdx] ?? null;
  const replayFrames = activeMistake?.replayFrames ?? [];

  useEffect(() => {
    if (!isPlaying || replayFrames.length <= 1) return;
    const intervalMs = playbackSpeed === 0.25 ? 240 : playbackSpeed === 0.5 ? 120 : 60;
    const timer = window.setInterval(() => {
      setReplayFrameIdx((prev) => (prev + 1) % replayFrames.length);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, playbackSpeed, replayFrames.length]);

  const clampedIdx = replayFrames.length > 0 ? replayFrameIdx % replayFrames.length : 0;
  const currentReplayFrame = replayFrames.length > 0 ? replayFrames[clampedIdx] : null;

  const totalHandStrikes = Math.max(1, summary.leftHandStrikes + summary.rightHandStrikes);
  const leftShare = Math.round((summary.leftHandStrikes / totalHandStrikes) * 100);
  const rightShare = 100 - leftShare;

  const mapReplayPoint = (pt: Point3D) =>
    homography ? applyHomography(homography, pt, fineTune, pt.z) : { x: pt.x, y: pt.y };

  const activeTargetKey = activeMistake
    ? (activeMistake.actualKeyDef ?? activeMistake.keyDef)
    : null;

  return (
    <div className="w-full max-w-5xl mx-auto space-y-5 pb-28 animate-fadeIn">
      {/* Run Mode Badge */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded-full border font-mono font-medium ${
              summary.hasVision
                ? summary.isDemoVision
                  ? 'bg-purple-500/15 border-purple-500/40 text-purple-300'
                  : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-zinc-800 border-zinc-700 text-zinc-400'
            }`}
          >
            {summary.hasVision
              ? summary.isDemoVision
                ? 'Demo CV Mode Diagnostics'
                : 'Live Webcam CV Diagnostics'
              : 'Keystroke-Only Mode (Camera Off)'}
          </span>
          {summary.shiftCompliancePct !== null && (
            <span className="px-2.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-mono">
              Opposite-Hand Shift: {summary.shiftCompliancePct}%
            </span>
          )}
        </div>
        <span className="text-zinc-500 font-mono">
          {summary.totalKeystrokes} keystrokes • {summary.errorKeystrokes} errors •{' '}
          {summary.durationSec}s
        </span>
      </div>

      {/* Top KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
          <div className="text-xs text-zinc-400">Net WPM</div>
          <div className="text-3xl font-bold font-mono text-emerald-400 mt-1">{summary.netWpm}</div>
          <div className="text-[11px] text-zinc-500 mt-0.5">Raw: {summary.rawWpm} WPM</div>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
          <div className="text-xs text-zinc-400">Accuracy</div>
          <div className="text-3xl font-bold font-mono text-white mt-1">{summary.accuracyPct}%</div>
          <div className="text-[11px] text-zinc-500 mt-0.5">Honest keystroke rate</div>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
          <div className="text-xs text-zinc-400">Form Compliance</div>
          <div
            className={`text-3xl font-bold font-mono mt-1 ${
              summary.formCompliancePct === null ? 'text-zinc-500' : 'text-cyan-400'
            }`}
          >
            {summary.formCompliancePct === null ? 'N/A' : `${summary.formCompliancePct}%`}
          </div>
          <div className="text-[11px] text-zinc-500 mt-0.5">
            {summary.formCompliancePct === null
              ? 'Requires Webcam / Demo CV'
              : 'Canonical finger match'}
          </div>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
          <div className="text-xs text-zinc-400">Rhythm Consistency</div>
          <div className="text-3xl font-bold font-mono text-purple-400 mt-1">
            {summary.rhythmConsistencyPct}%
          </div>
          <div className="text-[11px] text-zinc-500 mt-0.5">Cadence smoothness</div>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
          <div className="text-xs text-zinc-400">Travel Efficiency</div>
          <div
            className={`text-3xl font-bold font-mono mt-1 ${
              summary.efficiencyRatio === null ? 'text-zinc-500' : 'text-amber-400'
            }`}
          >
            {summary.efficiencyRatio === null ? 'N/A' : `${summary.efficiencyRatio}%`}
          </div>
          <div className="text-[11px] text-zinc-500 mt-0.5">
            {summary.efficiencyRatio === null
              ? 'Requires Webcam / Demo CV'
              : `${summary.totalTravelKeys.toFixed(1)}u vs ${summary.optimalTravelKeys.toFixed(1)}u opt`}
          </div>
        </div>
      </div>

      {/* Middle Diagnostics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Flame className="w-4 h-4 text-rose-400" />
            Top 3 Biomechanical Bottlenecks
          </h3>
          {!summary.hasVision ? (
            <p className="text-xs text-zinc-400 bg-zinc-950/80 border border-zinc-800 rounded-xl p-3">
              Camera tracking was off during this run. Enable Webcam CV or CV Demo Mode to isolate
              wrong-finger habits.
            </p>
          ) : summary.badHabits.length === 0 ? (
            <p className="text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3">
              Zero wrong-finger violations detected on this run. Clean touch-typing form!
            </p>
          ) : (
            <div className="space-y-2.5">
              {summary.badHabits.map((hb, idx) => (
                <div
                  key={`${hb.keyLabel}_${idx}`}
                  className="p-3 rounded-xl bg-zinc-950/80 border border-zinc-800 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-mono font-bold text-white">
                      Key [{hb.keyLabel}]{' '}
                      {hb.commonWrongFinger && (
                        <span className="text-rose-400 font-normal">
                          — used {hb.commonWrongFinger} instead of {hb.expectedFinger}
                        </span>
                      )}
                    </div>
                    <div className="text-zinc-400 mt-0.5">
                      Wrong finger: {hb.wrongFingerCount}x • Avg latency:{' '}
                      {Math.round(hb.avgLatencyMs)}ms
                    </div>
                  </div>
                  <span className="px-2 py-1 rounded bg-rose-500/15 text-rose-300 font-mono font-semibold">
                    #{idx + 1}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Hand className="w-4 h-4 text-cyan-400" />
            {summary.hasVision ? 'Actual Hand Load (CV)' : 'Prompt Hand Split (Keys Only)'}
          </h3>
          <div>
            <div className="flex justify-between text-xs text-zinc-400 mb-1.5">
              <span>Left Hand ({leftShare}%)</span>
              <span>Right Hand ({rightShare}%)</span>
            </div>
            <div className="w-full h-3 rounded-full bg-zinc-800 overflow-hidden flex">
              <div className="bg-cyan-500 h-full" style={{ width: `${leftShare}%` }} />
              <div className="bg-purple-500 h-full" style={{ width: `${rightShare}%` }} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
              <div className="text-zinc-400">Left Avg Latency</div>
              <div className="text-lg font-mono font-bold text-cyan-300 mt-0.5">
                {Math.round(summary.leftAvgLatencyMs)} ms
              </div>
              <div className="text-zinc-500">{summary.leftHandStrikes} strikes</div>
            </div>
            <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
              <div className="text-zinc-400">Right Avg Latency</div>
              <div className="text-lg font-mono font-bold text-purple-300 mt-0.5">
                {Math.round(summary.rightAvgLatencyMs)} ms
              </div>
              <div className="text-zinc-500">{summary.rightHandStrikes} strikes</div>
            </div>
          </div>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-400" />
            Posture, Drift & Fatigue Guard
          </h3>
          <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between text-xs">
            <span className="text-zinc-400">Idle Home-Row Drift (F/J)</span>
            <span className="font-mono font-bold text-white">
              {summary.avgHomeRowDriftKeys !== null
                ? `${summary.avgHomeRowDriftKeys.toFixed(2)} key-widths`
                : 'N/A (Camera Off)'}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between text-xs">
            <span className="text-zinc-400">Wrist Alignment Score</span>
            <span
              className={`font-mono font-bold ${
                summary.ergonomicScorePct !== null ? 'text-emerald-400' : 'text-zinc-500'
              }`}
            >
              {summary.ergonomicScorePct !== null
                ? `${summary.ergonomicScorePct}%`
                : 'N/A (Camera Off)'}
            </span>
          </div>
          <div
            className={`p-3 rounded-xl border text-xs ${
              !summary.hasVision
                ? 'bg-zinc-950 border-zinc-800 text-zinc-400'
                : summary.fatigueSpikeDetected
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                  : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
            }`}
          >
            {!summary.hasVision
              ? 'Ergonomic drift & fatigue detection require live or demo hand tracking.'
              : summary.fatigueSpikeDetected
                ? 'Late-run travel & error drift detected — relax shoulders and reset index fingers on F & J.'
                : 'Steady ergonomic posture maintained across the entire run.'}
          </div>
        </div>
      </div>

      {/* 10-Finger Performance Matrix */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
        <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-cyan-400" />
          10-Finger Performance & Same-Finger Bigram (SFB) Matrix
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-5 md:grid-cols-10 gap-2 text-xs">
          {ALL_FINGERS.map((fId) => {
            const st = summary.fingerBreakdown[fId];
            const compliance =
              st.strikes > 0 ? Math.round((st.correctStrikes / st.strikes) * 100) : 100;
            const avgMs = st.strikes > 0 ? Math.round(st.totalLatencyMs / st.strikes) : 0;
            return (
              <div
                key={fId}
                className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col justify-between"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[11px] text-zinc-200">{fId}</span>
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: FINGER_COLORS[fId].hex }}
                  />
                </div>
                <div className="mt-2 space-y-0.5 font-mono text-[11px]">
                  <div className="text-zinc-300">{st.strikes} hits</div>
                  <div className="text-zinc-400">{avgMs > 0 ? `${avgMs}ms` : '—'}</div>
                  <div className={compliance < 85 ? 'text-rose-400' : 'text-emerald-400'}>
                    {compliance}% {summary.hasVision ? 'form' : 'acc'}
                  </div>
                  {st.sfbCount > 0 && (
                    <div className="text-amber-400 text-[10px]">{st.sfbCount} SFB</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Upgraded Slow-Motion Mistake Skeleton Replay */}
      {mistakeRecords.length > 0 && activeMistake && activeTargetKey && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex flex-col md:flex-row items-stretch justify-between gap-5">
          <div className="space-y-3 flex-1">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Play className="w-4 h-4 text-rose-400" />
              Slow-Motion Mistake Skeleton Replay
            </h3>
            <p className="text-xs text-zinc-400">
              Inspect your 21-landmark hand trajectory mapped onto the keyboard grid right before
              striking <strong className="text-white font-mono">[{activeTargetKey.label}]</strong>{' '}
              with <strong className="text-rose-400">{activeMistake.detectedFinger}</strong> instead
              of <strong className="text-emerald-400">{activeMistake.expectedFinger}</strong>.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {mistakeRecords.slice(0, 8).map((m, idx) => {
                const mk = m.actualKeyDef ?? m.keyDef;
                return (
                  <button
                    key={`${m.timestamp}_${idx}`}
                    type="button"
                    onClick={() => {
                      setSelectedMistakeIdx(idx);
                      setReplayFrameIdx(0);
                    }}
                    className={`px-2.5 py-1 rounded-lg font-mono text-xs border ${
                      selectedMistakeIdx === idx
                        ? 'bg-rose-500/20 border-rose-500/50 text-rose-200'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {mk.label} ({m.detectedFinger})
                  </button>
                );
              })}
            </div>

            {replayFrames.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 pt-2 text-xs">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 flex items-center gap-1"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {isPlaying ? 'Pause' : 'Play'}
                </button>
                <div className="flex items-center gap-1 bg-zinc-950 border border-zinc-800 rounded-lg p-0.5">
                  {([0.25, 0.5, 1] as const).map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setPlaybackSpeed(spd)}
                      className={`px-2 py-0.5 rounded font-mono ${
                        playbackSpeed === spd
                          ? 'bg-cyan-500/20 text-cyan-300'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {spd}×
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 flex-1 min-w-[140px]">
                  <input
                    type="range"
                    aria-label="Replay frame scrubber"
                    min={0}
                    max={Math.max(0, replayFrames.length - 1)}
                    value={clampedIdx}
                    onChange={(e) => {
                      setIsPlaying(false);
                      setReplayFrameIdx(parseInt(e.target.value, 10));
                    }}
                    className="w-full accent-rose-400"
                  />
                  <span className="font-mono text-zinc-400 whitespace-nowrap">
                    {clampedIdx + 1}/{replayFrames.length}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="w-full md:w-[440px] h-56 bg-zinc-950 border border-zinc-800 rounded-xl p-2 flex flex-col items-center justify-center relative shrink-0">
            {currentReplayFrame ? (
              <svg
                viewBox="-35 -25 970 420"
                preserveAspectRatio="xMidYMid meet"
                className="w-full h-full"
              >
                {/* Background Keyboard Grid (3:1 physical aspect: 900x300) */}
                {keys.map((k) => {
                  const isTarget = k.code === activeTargetKey.code;
                  const fill = isTarget ? 'rgba(16, 185, 129, 0.3)' : '#18181b';
                  const stroke = isTarget ? '#10b981' : '#27272a';
                  const sw = isTarget ? 2.4 : 1.1;

                  if (k.isIsoEnter && k.isoLowerX !== undefined && k.isoLowerW !== undefined) {
                    const ux1 = k.x * 900 + 2;
                    const ux2 = (k.x + k.w) * 900 - 2;
                    const uy1 = k.y * 300 + 2;
                    const midY = (k.y + k.h * 0.5) * 300 - 2;
                    const lx1 = k.isoLowerX * 900 + 2;
                    const ly2 = (k.y + k.h) * 300 - 2;
                    const d = `M ${ux1} ${uy1} L ${ux2} ${uy1} L ${ux2} ${ly2} L ${lx1} ${ly2} L ${lx1} ${midY} L ${ux1} ${midY} Z`;
                    return (
                      <path
                        key={`${k.code}_${k.x}`}
                        d={d}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={sw}
                      />
                    );
                  }

                  return (
                    <rect
                      key={`${k.code}_${k.x}`}
                      x={k.x * 900 + 2}
                      y={k.y * 300 + 2}
                      width={Math.max(4, k.w * 900 - 4)}
                      height={Math.max(8, k.h * 300 - 4)}
                      rx={5}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={sw}
                    />
                  );
                })}

                {/* Projected 21-Landmark Hand Skeletons */}
                {[
                  { side: 'left' as const, hand: currentReplayFrame.leftLandmarks },
                  { side: 'right' as const, hand: currentReplayFrame.rightLandmarks },
                ].map(({ side, hand }) => {
                  if (!hand) return null;
                  const mapped = hand.map(mapReplayPoint);
                  const expectedMeta = FINGER_TO_LANDMARK[activeMistake.expectedFinger];
                  const detectedMeta = FINGER_TO_LANDMARK[activeMistake.detectedFinger];

                  return (
                    <g key={side}>
                      {HAND_CONNECTIONS.map(([a, b], cIdx) => (
                        <line
                          key={cIdx}
                          x1={mapped[a].x * 900}
                          y1={mapped[a].y * 300}
                          x2={mapped[b].x * 900}
                          y2={mapped[b].y * 300}
                          stroke={side === 'left' ? '#38bdf8' : '#a78bfa'}
                          strokeOpacity={0.85}
                          strokeWidth={3}
                        />
                      ))}
                      {[4, 8, 12, 16, 20].map((tipIdx) => {
                        const isExpectedTip =
                          expectedMeta.side === side && expectedMeta.index === tipIdx;
                        const isDetectedTip =
                          detectedMeta.side === side && detectedMeta.index === tipIdx;
                        return (
                          <g key={tipIdx}>
                            <circle
                              cx={mapped[tipIdx].x * 900}
                              cy={mapped[tipIdx].y * 300}
                              r={isExpectedTip || isDetectedTip ? 9 : 5}
                              fill={
                                isDetectedTip ? '#f43f5e' : isExpectedTip ? '#10b981' : '#e4e4e7'
                              }
                              stroke="#09090b"
                              strokeWidth={2}
                            />
                          </g>
                        );
                      })}
                    </g>
                  );
                })}
              </svg>
            ) : (
              <span className="text-xs text-zinc-500 text-center px-3">
                No replay frames captured for this keystroke.
              </span>
            )}
            <div className="absolute top-2 right-2 flex items-center gap-2 text-[10px] font-mono bg-zinc-900/90 px-2 py-0.5 rounded border border-zinc-800">
              <span className="text-emerald-400">● Expected</span>
              <span className="text-rose-400">● Detected</span>
            </div>
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={onTrainWeaknesses}
          className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-zinc-950 font-bold text-sm shadow-lg shadow-emerald-500/20 flex items-center gap-2 transition"
        >
          <Zap className="w-4 h-4" />
          Train My Weaknesses
        </button>
        <button
          type="button"
          onClick={onRestart}
          className="px-5 py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-semibold text-sm flex items-center gap-2 transition"
        >
          <RotateCcw className="w-4 h-4" />
          Next Run (Tab + Enter)
        </button>
      </div>
    </div>
  );
};
