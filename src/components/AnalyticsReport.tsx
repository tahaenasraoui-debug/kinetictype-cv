import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Pause, Play } from 'lucide-react';
import type {
  CalibrationFineTune,
  KeyDef,
  KeystrokeEventRecord,
  LayoutScale,
  Point3D,
  SessionSummary,
} from '../types';
import { FINGER_TO_LANDMARK, HAND_CONNECTIONS } from '../utils/constants';
import { applyHomography, type Matrix3x3 } from '../utils/homography';
import { ALL_FINGERS, FINGER_COLORS } from '../utils/qwertyLayout';
import { computeKeyboardSvgHeight } from '../utils/uiHelpers';

export interface AnalyticsReportProps {
  summary: SessionSummary;
  isCloudEnabled: boolean;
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
  isCloudEnabled,
  mistakeRecords,
  keys,
  layoutScale = { cols: 15, rows: 5 },
  homography,
  fineTune,
  onTrainWeaknesses,
  onRestart,
}) => {
  const svgH = computeKeyboardSvgHeight(layoutScale, 900);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const [selectedMistakeIdx, setSelectedMistakeIdx] = useState(0);
  const [replayFrameIdx, setReplayFrameIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<0.25 | 0.5 | 1>(0.5);

  // The arena just disappeared: announce the result, and make "Start next run" the next Tab stop
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, []);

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

  const wasCameraOff = summary.antiCheat?.flags.includes('no_camera') ?? true;
  const unmeasuredReason = wasCameraOff ? 'Camera off' : 'Hands not seen';

  const trackingSource = summary.hasVision
    ? summary.isDemoVision
      ? 'Simulated hands'
      : `Camera saw ${summary.antiCheat?.visionCoveragePct ?? 0}% of keystrokes`
    : wasCameraOff
      ? 'Keyboard only'
      : 'Camera on, but it saw no hands';

  return (
    <div className="w-full space-y-8 pb-12">
      {/* Run summary header + primary CTA */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="text-xl font-semibold text-ink outline-none"
          >
            Run summary: {summary.totalKeystrokes} keystrokes in {summary.durationSec}s
          </h1>
          <p className="text-sm text-mute max-w-[65ch] tabular-nums">
            {trackingSource} · {summary.errorKeystrokes}{' '}
            {summary.errorKeystrokes === 1 ? 'error' : 'errors'}
            {summary.shiftCompliancePct !== null
              ? ` · Opposite-hand Shift: ${summary.shiftCompliancePct}%`
              : ''}
            {summary.antiCheat
              ? summary.antiCheat.eligibleForGlobalLeaderboard
                ? ` · +${summary.antiCheat.verifiedKeystrokes} camera-verified keystrokes`
                : isCloudEnabled
                  ? ' · Not ranked: rankings need the camera to see your hands'
                  : ''
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={onRestart} className="btn-primary">
            Start next run
          </button>
          <button type="button" onClick={onTrainWeaknesses} className="btn-secondary">
            Practice weak keys
          </button>
        </div>
      </div>

      {/* Flat horizontal metric strip */}
      <div className="border-y border-hairline py-6 grid grid-cols-2 sm:grid-cols-5 gap-6">
        <div>
          <div className="text-sm text-mute">Net WPM</div>
          <div className="text-[30px] leading-none font-semibold tabular-nums text-accent mt-1">
            {summary.netWpm}
          </div>
          <div className="text-xs text-ash tabular-nums mt-1">Raw {summary.rawWpm} WPM</div>
        </div>
        <div>
          <div className="text-sm text-mute">Accuracy</div>
          <div className="text-[30px] leading-none font-semibold tabular-nums text-ink mt-1">
            {summary.accuracyPct}%
          </div>
          <div className="text-xs text-ash mt-1">Keystroke precision</div>
        </div>
        <div>
          <div className="text-sm text-mute">Finger form</div>
          <div
            className={`text-[30px] leading-none font-semibold tabular-nums mt-1 ${
              summary.formCompliancePct === null ? 'text-ash' : 'text-ink'
            }`}
          >
            {summary.formCompliancePct === null ? 'N/A' : `${summary.formCompliancePct}%`}
          </div>
          <div className="text-xs text-ash mt-1">
            {summary.formCompliancePct === null ? unmeasuredReason : 'Canonical finger match'}
          </div>
        </div>
        <div>
          <div className="text-sm text-mute">Rhythm</div>
          <div className="text-[30px] leading-none font-semibold tabular-nums text-ink mt-1">
            {summary.rhythmConsistencyPct}%
          </div>
          <div className="text-xs text-ash mt-1">Cadence stability</div>
        </div>
        <div>
          <div className="text-sm text-mute">Travel efficiency</div>
          <div
            className={`text-[30px] leading-none font-semibold tabular-nums mt-1 ${
              summary.efficiencyRatio === null ? 'text-ash' : 'text-ink'
            }`}
          >
            {summary.efficiencyRatio === null ? 'N/A' : `${summary.efficiencyRatio}%`}
          </div>
          <div className="text-xs text-ash tabular-nums mt-1">
            {summary.efficiencyRatio === null
              ? unmeasuredReason
              : `${summary.totalTravelKeys.toFixed(1)}u vs ${summary.optimalTravelKeys.toFixed(1)}u`}
          </div>
        </div>
      </div>

      {/* Asymmetric two-column diagnostics: flat details left, focal replay right */}
      <div className="grid grid-cols-1 md:grid-cols-[1fr_1.35fr] gap-8 items-start">
        <div className="space-y-8">
          {/* Frequent wrong-finger keys */}
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-ink">Frequent wrong-finger keys</h2>
            {!summary.hasVision ? (
              <p className="text-sm text-mute max-w-[65ch]">
                No finger was measured in this run. Turn on the camera and keep both hands in view,
                or simulate hands to see how it works.
              </p>
            ) : summary.badHabits.length === 0 ? (
              <div className="p-3 rounded-lg bg-[#0e261c] border border-accent-border text-accent text-sm flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>All strikes matched the canonical touch-typing finger</span>
              </div>
            ) : (
              <ul className="divide-y divide-hairline border-t border-hairline">
                {summary.badHabits.map((hb, idx) => (
                  <li
                    key={`${hb.keyLabel}_${idx}`}
                    className="py-3 flex items-center justify-between gap-4 text-sm"
                  >
                    <div>
                      <div className="text-ink">
                        <code className="font-mono font-medium">[{hb.keyLabel}]</code>
                        {hb.commonWrongFinger && (
                          <span className="text-danger ml-2">
                            used {hb.commonWrongFinger} instead of {hb.expectedFinger}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-mute mt-0.5 tabular-nums">
                        {hb.wrongFingerCount}{' '}
                        {hb.wrongFingerCount === 1 ? 'mismatch' : 'mismatches'}
                      </div>
                    </div>
                    <span className="text-sm text-mute tabular-nums shrink-0">
                      {Math.round(hb.avgLatencyMs)} ms avg
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Hand load and posture */}
          <section className="space-y-4">
            <h2 className="text-base font-semibold text-ink">Hand load and posture</h2>

            <div className="space-y-2">
              <div className="flex justify-between text-xs text-mute tabular-nums">
                <span>
                  Left hand {leftShare}% ({summary.leftHandStrikes} hits ·{' '}
                  {Math.round(summary.leftAvgLatencyMs)} ms)
                </span>
                <span>
                  Right hand {rightShare}% ({summary.rightHandStrikes} hits ·{' '}
                  {Math.round(summary.rightAvgLatencyMs)} ms)
                </span>
              </div>
              <div className="w-full h-2 rounded-sm bg-hairline overflow-hidden flex">
                <div className="bg-accent h-full" style={{ width: `${leftShare}%` }} />
                <div className="bg-ash h-full" style={{ width: `${rightShare}%` }} />
              </div>
            </div>

            <dl className="divide-y divide-hairline border-t border-hairline text-sm">
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="text-mute">Home-row drift (F/J)</dt>
                <dd className="text-ink font-medium tabular-nums">
                  {summary.avgHomeRowDriftKeys !== null
                    ? `${summary.avgHomeRowDriftKeys.toFixed(2)} key-widths`
                    : 'N/A'}
                </dd>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="text-mute">Wrist alignment</dt>
                <dd className="text-ink font-medium tabular-nums">
                  {summary.ergonomicScorePct !== null ? `${summary.ergonomicScorePct}%` : 'N/A'}
                </dd>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="text-mute">Fatigue check</dt>
                <dd className="flex items-center gap-1.5">
                  {!summary.hasVision ? (
                    <span className="text-ash">N/A</span>
                  ) : summary.fatigueSpikeDetected ? (
                    <span className="text-danger flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                      <span>Late-run drift detected</span>
                    </span>
                  ) : (
                    <span className="text-accent flex items-center gap-1.5">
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
        <section className="bg-surface border border-hairline rounded-xl p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-ink">Wrong-finger trajectory replay</h2>
            <p className="text-sm text-mute max-w-[65ch]">
              {mistakeRecords.length > 0 && activeMistake && activeTargetKey ? (
                <>
                  Projected 21-point hand path before striking{' '}
                  <code className="font-mono text-ink">[{activeTargetKey.label}]</code> with{' '}
                  <span className="text-danger">{activeMistake.detectedFinger}</span> instead of{' '}
                  <span className="text-accent">{activeMistake.expectedFinger}</span>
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
                      className={
                        active
                          ? 'btn-danger font-mono px-3'
                          : 'btn-secondary font-mono px-3 text-mute hover:text-ink'
                      }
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
                    className="btn-secondary px-3"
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
                        className={
                          playbackSpeed === spd
                            ? 'btn-tab-active px-3 tabular-nums'
                            : 'btn-tab px-3 tabular-nums'
                        }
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
                      className="w-full"
                    />
                    <span className="text-xs text-mute tabular-nums whitespace-nowrap">
                      {clampedIdx + 1}/{replayFrames.length}
                    </span>
                  </div>
                </div>
              )}

              <div className="w-full bg-canvas border border-hairline rounded-lg p-3 space-y-2">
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
                        const fill = isTarget ? '#0e261c' : '#141517';
                        const stroke = isTarget ? '#59d499' : '#282b2e';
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
                                stroke={side === 'left' ? '#cdcdcd' : '#6a6b6c'}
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
                                      ? '#ff6161'
                                      : isExpectedTip
                                        ? '#59d499'
                                        : '#f4f4f6'
                                  }
                                  stroke="#07080a"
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
                  <div className="aspect-[970/420] flex items-center justify-center text-sm text-ash">
                    No trajectory frames were buffered for this keystroke
                  </div>
                )}

                <div className="flex items-center gap-4 text-xs text-mute mt-2 px-1">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-1.5 rounded-xs bg-accent inline-block" />
                    Expected finger
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-1.5 rounded-xs bg-danger inline-block" />
                    Detected finger
                  </span>
                </div>
              </div>
            </>
          ) : (
            <div className="py-12 border border-dashed border-hairline rounded-lg text-center text-sm text-ash">
              {summary.hasVision
                ? 'No wrong-finger mistakes recorded in this run'
                : wasCameraOff
                  ? 'Enable camera tracking or simulate hands to record skeleton replays'
                  : 'Keep both hands in the camera view to record skeleton replays'}
            </div>
          )}
        </section>
      </div>

      {/* Per-finger performance table */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-ink">Per-finger breakdown</h2>
        <div className="overflow-x-auto border-t border-hairline">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-hairline text-mute">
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
            <tbody className="divide-y divide-hairline tabular-nums">
              {ALL_FINGERS.map((fId) => {
                const st = summary.fingerBreakdown[fId];
                const compliance =
                  st.strikes > 0 ? Math.round((st.correctStrikes / st.strikes) * 100) : 100;
                const avgMs = st.strikes > 0 ? Math.round(st.totalLatencyMs / st.strikes) : 0;
                const lowScore = st.strikes > 0 && compliance < 85;
                return (
                  <tr key={fId} className="hover:bg-elevated focus-within:bg-elevated">
                    <td className="py-3 px-3 text-ink">
                      <span className="flex items-center gap-2 font-medium">
                        <span
                          className="w-2.5 h-1.5 rounded-xs inline-block shrink-0"
                          style={{ backgroundColor: FINGER_COLORS[fId].hex }}
                        />
                        {fId}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right text-ink">{st.strikes}</td>
                    <td className="py-3 px-3 text-right text-mute">
                      {avgMs > 0 ? `${avgMs} ms` : '-'}
                    </td>
                    <td className="py-3 px-3 text-right">
                      {lowScore ? (
                        <span className="inline-flex items-center justify-end gap-1 text-danger">
                          <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.75} />
                          <span>{compliance}%</span>
                        </span>
                      ) : (
                        <span className="text-ink">{compliance}%</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right text-mute">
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
