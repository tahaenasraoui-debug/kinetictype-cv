import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Pause, Play } from 'lucide-react';
import type {
  CalibrationFineTune,
  FingerId,
  KeyDef,
  KeystrokeEventRecord,
  LayoutScale,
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
  layoutScale?: LayoutScale;
  homography: Matrix3x3 | null;
  fineTune: CalibrationFineTune;
  onTrainWeaknesses: () => void;
  onRestart: () => void;
}

export const AnalyticsReport: React.FC<AnalyticsReportProps> = ({
  summary,
  mistakeRecords,
  keys,
  layoutScale = { cols: 15, rows: 5 },
  homography,
  fineTune,
  onTrainWeaknesses,
  onRestart,
}) => {
  const svgH = Math.max(
    210,
    Math.min(440, Math.round((900 * layoutScale.rows) / Math.max(1, layoutScale.cols)))
  );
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

  const trackingSource = summary.hasVision
    ? summary.isDemoVision
      ? 'Simulated hands'
      : 'Camera tracking'
    : 'Keyboard only';

  return (
    <div className="w-full space-y-8 pb-12">
      {/* Run summary header + primary CTA */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold text-[#eef1f5]">
            Run summary — {summary.totalKeystrokes} keystrokes in {summary.durationSec}s
          </h1>
          <p className="text-sm text-[#9aa4b2] max-w-[65ch] tabular-nums">
            {trackingSource} · {summary.errorKeystrokes}{' '}
            {summary.errorKeystrokes === 1 ? 'error' : 'errors'}
            {summary.shiftCompliancePct !== null
              ? ` · Opposite-hand Shift: ${summary.shiftCompliancePct}%`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onTrainWeaknesses}
            className="h-10 px-4 rounded-lg bg-[#10b981] hover:bg-[#34d399] text-[#041f15] font-medium text-sm"
          >
            Practice weak keys
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="h-10 px-4 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-[#eef1f5] font-medium text-sm"
          >
            Start next run
          </button>
        </div>
      </div>

      {/* Flat horizontal metric strip */}
      <div className="border-y border-[#252b34] py-6 grid grid-cols-2 sm:grid-cols-5 gap-6">
        <div>
          <div className="text-sm text-[#9aa4b2]">Net WPM</div>
          <div className="text-[32px] leading-tight font-semibold tabular-nums text-[#10b981] mt-1">
            {summary.netWpm}
          </div>
          <div className="text-xs text-[#7f8a99] tabular-nums mt-1">Raw {summary.rawWpm} WPM</div>
        </div>
        <div>
          <div className="text-sm text-[#9aa4b2]">Accuracy</div>
          <div className="text-[32px] leading-tight font-semibold tabular-nums text-[#eef1f5] mt-1">
            {summary.accuracyPct}%
          </div>
          <div className="text-xs text-[#7f8a99] mt-1">Keystroke precision</div>
        </div>
        <div>
          <div className="text-sm text-[#9aa4b2]">Finger form</div>
          <div
            className={`text-[32px] leading-tight font-semibold tabular-nums mt-1 ${
              summary.formCompliancePct === null ? 'text-[#7f8a99]' : 'text-[#eef1f5]'
            }`}
          >
            {summary.formCompliancePct === null ? 'N/A' : `${summary.formCompliancePct}%`}
          </div>
          <div className="text-xs text-[#7f8a99] mt-1">
            {summary.formCompliancePct === null ? 'Camera off' : 'Canonical finger match'}
          </div>
        </div>
        <div>
          <div className="text-sm text-[#9aa4b2]">Rhythm</div>
          <div className="text-[32px] leading-tight font-semibold tabular-nums text-[#eef1f5] mt-1">
            {summary.rhythmConsistencyPct}%
          </div>
          <div className="text-xs text-[#7f8a99] mt-1">Cadence stability</div>
        </div>
        <div>
          <div className="text-sm text-[#9aa4b2]">Travel efficiency</div>
          <div
            className={`text-[32px] leading-tight font-semibold tabular-nums mt-1 ${
              summary.efficiencyRatio === null ? 'text-[#7f8a99]' : 'text-[#eef1f5]'
            }`}
          >
            {summary.efficiencyRatio === null ? 'N/A' : `${summary.efficiencyRatio}%`}
          </div>
          <div className="text-xs text-[#7f8a99] tabular-nums mt-1">
            {summary.efficiencyRatio === null
              ? 'Camera off'
              : `${summary.totalTravelKeys.toFixed(1)}u vs ${summary.optimalTravelKeys.toFixed(1)}u`}
          </div>
        </div>
      </div>

      {/* Asymmetric two-column diagnostics: flat details left, focal replay right */}
      <div className="grid grid-cols-1 md:grid-cols-[1fr_1.35fr] gap-8 items-start">
        <div className="space-y-8">
          {/* Frequent wrong-finger keys */}
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-[#eef1f5]">Frequent wrong-finger keys</h2>
            {!summary.hasVision ? (
              <p className="text-sm text-[#9aa4b2] max-w-[65ch]">
                Hand tracking was off for this run. Enable your camera or simulate hands to measure
                finger selection.
              </p>
            ) : summary.badHabits.length === 0 ? (
              <div className="p-3 rounded-lg bg-[#0f2922] border border-[#14532d] text-[#86efac] text-sm flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>All strikes matched the canonical touch-typing finger</span>
              </div>
            ) : (
              <ul className="divide-y divide-[#252b34] border-t border-[#252b34]">
                {summary.badHabits.map((hb, idx) => (
                  <li
                    key={`${hb.keyLabel}_${idx}`}
                    className="py-3 flex items-center justify-between gap-4 text-sm"
                  >
                    <div>
                      <div className="text-[#eef1f5]">
                        <code className="font-mono font-medium">[{hb.keyLabel}]</code>
                        {hb.commonWrongFinger && (
                          <span className="text-[#fca5a5] ml-2">
                            used {hb.commonWrongFinger} instead of {hb.expectedFinger}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#9aa4b2] mt-0.5 tabular-nums">
                        {hb.wrongFingerCount}{' '}
                        {hb.wrongFingerCount === 1 ? 'mismatch' : 'mismatches'}
                      </div>
                    </div>
                    <span className="text-sm text-[#9aa4b2] tabular-nums shrink-0">
                      {Math.round(hb.avgLatencyMs)} ms avg
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Hand load and posture */}
          <section className="space-y-4">
            <h2 className="text-base font-semibold text-[#eef1f5]">Hand load and posture</h2>

            <div className="space-y-2">
              <div className="flex justify-between text-xs text-[#9aa4b2] tabular-nums">
                <span>
                  Left hand {leftShare}% ({summary.leftHandStrikes} hits ·{' '}
                  {Math.round(summary.leftAvgLatencyMs)} ms)
                </span>
                <span>
                  Right hand {rightShare}% ({summary.rightHandStrikes} hits ·{' '}
                  {Math.round(summary.rightAvgLatencyMs)} ms)
                </span>
              </div>
              <div className="w-full h-2 rounded-sm bg-[#252b34] overflow-hidden flex">
                <div className="bg-[#10b981] h-full" style={{ width: `${leftShare}%` }} />
                <div className="bg-[#64748b] h-full" style={{ width: `${rightShare}%` }} />
              </div>
            </div>

            <dl className="divide-y divide-[#252b34] border-t border-[#252b34] text-sm">
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="text-[#9aa4b2]">Home-row drift (F/J)</dt>
                <dd className="text-[#eef1f5] font-medium tabular-nums">
                  {summary.avgHomeRowDriftKeys !== null
                    ? `${summary.avgHomeRowDriftKeys.toFixed(2)} key-widths`
                    : 'N/A'}
                </dd>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="text-[#9aa4b2]">Wrist alignment</dt>
                <dd className="text-[#eef1f5] font-medium tabular-nums">
                  {summary.ergonomicScorePct !== null ? `${summary.ergonomicScorePct}%` : 'N/A'}
                </dd>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="text-[#9aa4b2]">Fatigue check</dt>
                <dd className="flex items-center gap-1.5">
                  {!summary.hasVision ? (
                    <span className="text-[#7f8a99]">N/A</span>
                  ) : summary.fatigueSpikeDetected ? (
                    <span className="text-[#fca5a5] flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                      <span>Late-run drift detected</span>
                    </span>
                  ) : (
                    <span className="text-[#86efac] flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                      <span>Steady posture</span>
                    </span>
                  )}
                </dd>
              </div>
            </dl>
          </section>
        </div>

        {/* Focal visual: Slow-motion trajectory replay */}
        <section className="bg-[#14171c] border border-[#252b34] rounded-xl p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#eef1f5]">
              Wrong-finger trajectory replay
            </h2>
            <p className="text-sm text-[#9aa4b2] max-w-[65ch]">
              {mistakeRecords.length > 0 && activeMistake && activeTargetKey ? (
                <>
                  Projected 21-point hand path before striking{' '}
                  <code className="font-mono text-[#eef1f5]">[{activeTargetKey.label}]</code> with{' '}
                  <span className="text-[#fca5a5]">{activeMistake.detectedFinger}</span> instead of{' '}
                  <span className="text-[#86efac]">{activeMistake.expectedFinger}</span>
                </>
              ) : (
                'Frame-by-frame hand posture leading into any mismatched finger strike.'
              )}
            </p>
          </div>

          {mistakeRecords.length > 0 && activeMistake && activeTargetKey ? (
            <>
              <div className="flex flex-wrap gap-2">
                {mistakeRecords.slice(0, 8).map((m, idx) => {
                  const mk = m.actualKeyDef ?? m.keyDef;
                  const active = selectedMistakeIdx === idx;
                  return (
                    <button
                      key={`${m.timestamp}_${idx}`}
                      type="button"
                      onClick={() => {
                        setSelectedMistakeIdx(idx);
                        setReplayFrameIdx(0);
                      }}
                      className={`h-10 px-3 rounded-lg font-mono text-sm border ${
                        active
                          ? 'bg-[#2b1518] border-[#7f1d1d] text-[#fca5a5]'
                          : 'bg-[#1c2026] border-[#3a4350] text-[#9aa4b2] hover:bg-[#252b34] hover:text-[#eef1f5]'
                      }`}
                    >
                      {mk.label} ({m.detectedFinger})
                    </button>
                  );
                })}
              </div>

              {replayFrames.length > 0 && (
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <button
                    type="button"
                    onClick={() => setIsPlaying((p) => !p)}
                    className="h-10 px-3 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-[#eef1f5] flex items-center gap-2"
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4" strokeWidth={1.75} />
                    ) : (
                      <Play className="w-4 h-4" strokeWidth={1.75} />
                    )}
                    <span>{isPlaying ? 'Pause' : 'Play'}</span>
                  </button>

                  <div className="flex items-center gap-1">
                    {([0.25, 0.5, 1] as const).map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => setPlaybackSpeed(spd)}
                        className={`h-10 px-3 rounded-lg text-sm tabular-nums ${
                          playbackSpeed === spd
                            ? 'bg-[#0f2922] text-[#86efac]'
                            : 'text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5]'
                        }`}
                      >
                        {spd}×
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-3 flex-1 min-w-[140px]">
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
                      className="w-full accent-emerald-500"
                    />
                    <span className="text-xs text-[#9aa4b2] tabular-nums whitespace-nowrap">
                      {clampedIdx + 1}/{replayFrames.length}
                    </span>
                  </div>
                </div>
              )}

              <div className="w-full bg-[#0d0f12] border border-[#252b34] rounded-lg p-3 space-y-2">
                {currentReplayFrame ? (
                  <div className="w-full" style={{ aspectRatio: `970 / ${svgH + 140}` }}>
                    <svg
                      viewBox={`-35 -25 970 ${svgH + 140}`}
                      preserveAspectRatio="xMidYMid meet"
                      className="w-full h-full block"
                      role="img"
                      aria-label="Hand skeleton replay on keyboard grid"
                    >
                      {keys.map((k, idx) => {
                        const isTarget =
                          k.id && activeTargetKey.id
                            ? k.id === activeTargetKey.id
                            : k.code === activeTargetKey.code;
                        const fill = isTarget ? '#0f2922' : '#1c2026';
                        const stroke = isTarget ? '#10b981' : '#313944';
                        const sw = isTarget ? 2.4 : 1.1;
                        const reactKey = k.id ?? `${k.code}_${k.x}_${k.y}_${idx}`;

                        if (
                          k.isIsoEnter &&
                          k.isoLowerX !== undefined &&
                          k.isoLowerW !== undefined
                        ) {
                          const ux1 = k.x * 900 + 2;
                          const ux2 = (k.x + k.w) * 900 - 2;
                          const uy1 = k.y * svgH + 2;
                          const midY = (k.y + k.h * 0.5) * svgH - 2;
                          const lx1 = k.isoLowerX * 900 + 2;
                          const ly2 = (k.y + k.h) * svgH - 2;
                          const d = `M ${ux1} ${uy1} L ${ux2} ${uy1} L ${ux2} ${ly2} L ${lx1} ${ly2} L ${lx1} ${midY} L ${ux1} ${midY} Z`;
                          return (
                            <path
                              key={reactKey}
                              d={d}
                              fill={fill}
                              stroke={stroke}
                              strokeWidth={sw}
                            />
                          );
                        }

                        const rx = k.x * 900 + 2;
                        const ry = k.y * svgH + 2;
                        const rw = Math.max(4, k.w * 900 - 4);
                        const rh = Math.max(8, k.h * svgH - 4);
                        const rcx = rx + rw / 2;
                        const rcy = ry + rh / 2;

                        return (
                          <rect
                            key={reactKey}
                            x={rx}
                            y={ry}
                            width={rw}
                            height={rh}
                            rx={5}
                            fill={fill}
                            stroke={stroke}
                            strokeWidth={sw}
                            transform={
                              k.rotation ? `rotate(${k.rotation} ${rcx} ${rcy})` : undefined
                            }
                          />
                        );
                      })}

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
                                y1={mapped[a].y * svgH}
                                x2={mapped[b].x * 900}
                                y2={mapped[b].y * svgH}
                                stroke={side === 'left' ? '#cbd5e1' : '#64748b'}
                                strokeWidth={2.8}
                              />
                            ))}
                            {[4, 8, 12, 16, 20].map((tipIdx) => {
                              const isExpectedTip =
                                expectedMeta.side === side && expectedMeta.index === tipIdx;
                              const isDetectedTip =
                                detectedMeta.side === side && detectedMeta.index === tipIdx;
                              return (
                                <circle
                                  key={tipIdx}
                                  cx={mapped[tipIdx].x * 900}
                                  cy={mapped[tipIdx].y * svgH}
                                  r={isExpectedTip || isDetectedTip ? 9 : 4.5}
                                  fill={
                                    isDetectedTip
                                      ? '#ef4444'
                                      : isExpectedTip
                                        ? '#10b981'
                                        : '#e2e8f0'
                                  }
                                  stroke="#0d0f12"
                                  strokeWidth={2}
                                />
                              );
                            })}
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                ) : (
                  <div className="aspect-[970/420] flex items-center justify-center text-sm text-[#7f8a99]">
                    No trajectory frames were buffered for this keystroke
                  </div>
                )}

                <div className="flex items-center gap-4 text-xs text-[#9aa4b2] mt-2 px-1">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-1.5 rounded-xs bg-[#10b981] inline-block" />
                    Expected finger
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-1.5 rounded-xs bg-[#ef4444] inline-block" />
                    Detected finger
                  </span>
                </div>
              </div>
            </>
          ) : (
            <div className="py-12 border border-dashed border-[#252b34] rounded-lg text-center text-sm text-[#7f8a99]">
              {summary.hasVision
                ? 'No wrong-finger mistakes recorded in this run'
                : 'Enable camera tracking or simulate hands to record skeleton replays'}
            </div>
          )}
        </section>
      </div>

      {/* Per-finger performance table */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[#eef1f5]">Per-finger breakdown</h2>
        <div className="overflow-x-auto border-t border-[#252b34]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#252b34] text-[#9aa4b2]">
              <tr>
                <th className="py-3 px-3 font-medium">Finger</th>
                <th className="py-3 px-3 font-medium text-right">Strikes</th>
                <th className="py-3 px-3 font-medium text-right">Avg latency</th>
                <th className="py-3 px-3 font-medium text-right">
                  {summary.hasVision ? 'Form' : 'Accuracy'}
                </th>
                <th className="py-3 px-3 font-medium text-right">Same-finger bigrams</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#252b34] tabular-nums">
              {ALL_FINGERS.map((fId) => {
                const st = summary.fingerBreakdown[fId];
                const compliance =
                  st.strikes > 0 ? Math.round((st.correctStrikes / st.strikes) * 100) : 100;
                const avgMs = st.strikes > 0 ? Math.round(st.totalLatencyMs / st.strikes) : 0;
                const lowScore = st.strikes > 0 && compliance < 85;
                return (
                  <tr key={fId} className="hover:bg-[#1c2026] focus-within:bg-[#1c2026]">
                    <td className="py-3 px-3 text-[#eef1f5]">
                      <span className="flex items-center gap-2 font-medium">
                        <span
                          className="w-2.5 h-1.5 rounded-xs inline-block shrink-0"
                          style={{ backgroundColor: FINGER_COLORS[fId].hex }}
                        />
                        {fId}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right text-[#eef1f5]">{st.strikes}</td>
                    <td className="py-3 px-3 text-right text-[#9aa4b2]">
                      {avgMs > 0 ? `${avgMs} ms` : '—'}
                    </td>
                    <td className="py-3 px-3 text-right">
                      {lowScore ? (
                        <span className="inline-flex items-center justify-end gap-1 text-[#fca5a5]">
                          <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.75} />
                          <span>{compliance}%</span>
                        </span>
                      ) : (
                        <span className="text-[#eef1f5]">{compliance}%</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right text-[#9aa4b2]">
                      {st.sfbCount > 0 ? st.sfbCount : '0'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
