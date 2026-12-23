import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CalibrationFineTune,
  DrillMode,
  DrillOptions,
  FingerId,
  HandLandmarkFrame,
  KeyDef,
  KeystrokeEventRecord,
  LayoutScale,
  Point2D,
  SessionSummary,
  SoundSettings,
  UserProfile,
} from '../types';
import {
  type TelemetryBatchPayload,
  buildTelemetryBatchPayload,
  evaluateRunAntiCheat,
} from '../utils/antiCheat';
import { audioCoach } from '../utils/audioCoach';
import { getActiveContestDescriptor } from '../utils/contestEngine';
import {
  generateMoreWords,
  generateTypingPrompt,
  isCodeDrillMode,
  isTimedDrillMode,
} from '../utils/drillGenerator';
import type { Matrix3x3 } from '../utils/homography';
import { updateKeyStats } from '../utils/keyMastery';
import {
  findExactKeyMatchForChar,
  findKeyByCode,
  findKeyForChar,
  getExpectedShiftHand,
} from '../utils/qwertyLayout';
import {
  HandRingBuffer,
  classifyStrikingFinger,
  computeUlnarDeviationDeg,
  projectFingertips,
} from '../utils/sensorFusion';
import { computeSessionSummary } from '../utils/sessionAnalytics';
import type { TrackerStatus } from './useHandTracker';

export type RunStatus = 'ready' | 'running' | 'finished';

export interface FlashFeedback {
  code: string;
  isFingerCorrect: boolean;
  message: string | null;
}

interface PendingRefinement {
  timerId: number;
  refine: () => void;
}

export interface UseTypingSessionOptions {
  activeUser: UserProfile;
  keys: KeyDef[];
  layoutScale?: LayoutScale;
  homeCenters: Record<FingerId, Point2D>;
  homography: Matrix3x3 | null;
  fineTune: CalibrationFineTune;
  latencyOffsetMs: number;
  trackerStatus: TrackerStatus;
  isDemoMode: boolean;
  ringBufferRef: React.RefObject<HandRingBuffer>;
  latestFrameRef: React.RefObject<HandLandmarkFrame | null>;
  notifyDemoKeystroke: (keyDef: KeyDef) => void;
  customText: string;
  drillOptions: DrillOptions;
  soundSettings: SoundSettings;
  isModalOpen: boolean;
  onToggleCalibration: () => void;
  onToggleZen: () => void;
  onSessionComplete: (
    summary: SessionSummary,
    practicedSec: number,
    adaptive: Pick<UserProfile, 'weakChars' | 'weakBigrams' | 'keyStats'>,
    telemetryBatch?: TelemetryBatchPayload
  ) => void;
  onPartialPractice: (practicedSec: number) => void;
}

const EMPTY_LIVE_STATS = {
  charCorrect: 0,
  rawTotal: 0,
  rawCorrect: 0,
  visionTotal: 0,
  visionCorrect: 0,
  shiftTotal: 0,
  shiftCorrect: 0,
};

const FORM_FIELD_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const ACTIVATABLE_SELECTOR = 'button, a[href], summary, [role="button"]';

/** Keys pressed just after a run ends are leftover typing, not intent to scroll or click. */
const FINISH_GRACE_MS = 700;

function acceptsLineBreaks(m: DrillMode): boolean {
  return isCodeDrillMode(m) || m === 'custom';
}

function isTimedMode(m: DrillMode): boolean {
  return isTimedDrillMode(m);
}

export function useTypingSession({
  activeUser,
  keys,
  layoutScale = { cols: 15, rows: 5 },
  homeCenters,
  homography,
  fineTune,
  latencyOffsetMs,
  trackerStatus,
  isDemoMode,
  ringBufferRef,
  latestFrameRef,
  notifyDemoKeystroke,
  customText,
  drillOptions,
  soundSettings,
  isModalOpen,
  onToggleCalibration,
  onToggleZen,
  onSessionComplete,
  onPartialPractice,
}: UseTypingSessionOptions) {
  const [mode, setMode] = useState<DrillMode>('30s');
  const [promptText, setPromptText] = useState<string>(() =>
    generateTypingPrompt(
      '30s',
      activeUser.weakChars,
      activeUser.weakBigrams,
      customText,
      drillOptions
    )
  );
  const [typedText, setTypedText] = useState<string>('');
  const [runStatus, setRunStatus] = useState<RunStatus>('ready');
  const [startTimeMs, setStartTimeMs] = useState<number | null>(null);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [liveStats, setLiveStats] = useState(EMPTY_LIVE_STATS);
  const [lastFlash, setLastFlash] = useState<FlashFeedback | null>(null);
  const [lastSummary, setLastSummary] = useState<SessionSummary | null>(null);
  const [mistakeRecords, setMistakeRecords] = useState<KeystrokeEventRecord[]>([]);

  const charRecordsRef = useRef<KeystrokeEventRecord[]>([]);
  const rawRecordsRef = useRef<KeystrokeEventRecord[]>([]);
  const promptTextRef = useRef<string>(promptText);
  const typedTextRef = useRef<string>(typedText);
  const runStatusRef = useRef<RunStatus>('ready');
  const startTimeMsRef = useRef<number | null>(null);
  const lastFingerPosRef = useRef<Partial<Record<FingerId, Point2D>>>({});
  const lastKeystrokeTsRef = useRef<number | null>(null);
  const lastFingerUsedRef = useRef<FingerId | null>(null);
  const lastShiftCodeRef = useRef<'ShiftLeft' | 'ShiftRight' | null>(null);
  const homeDriftSamplesRef = useRef<number[]>([]);
  const ulnarSamplesRef = useRef<number[]>([]);
  const tabPressedAtRef = useRef<number>(-Infinity);
  const finishedAtRef = useRef<number>(-Infinity);
  const pendingRefinementsRef = useRef<Set<PendingRefinement>>(new Set());
  const prevUserIdRef = useRef<string>(activeUser.id);

  useEffect(() => {
    promptTextRef.current = promptText;
  }, [promptText]);

  useEffect(() => {
    typedTextRef.current = typedText;
  }, [typedText]);

  const syncLiveStats = useCallback(() => {
    let charCorrect = 0;
    for (const r of charRecordsRef.current) {
      if (r.isCharCorrect && !r.isAutoInserted) charCorrect += 1;
    }

    const raw = rawRecordsRef.current;
    let rawCorrect = 0;
    let visionTotal = 0;
    let visionCorrect = 0;
    let shiftTotal = 0;
    let shiftCorrect = 0;
    for (const r of raw) {
      if (r.isCharCorrect) rawCorrect += 1;
      if (r.hasVision) {
        visionTotal += 1;
        if (r.isFingerCorrect) visionCorrect += 1;
      }
      if (r.shiftExpected && r.shiftUsed) {
        shiftTotal += 1;
        if (r.isShiftHandCorrect) shiftCorrect += 1;
      }
    }
    setLiveStats({
      charCorrect,
      rawTotal: raw.length,
      rawCorrect,
      visionTotal,
      visionCorrect,
      shiftTotal,
      shiftCorrect,
    });
  }, []);

  const clearPendingRefinements = useCallback((runFlush: boolean) => {
    pendingRefinementsRef.current.forEach((item) => {
      window.clearTimeout(item.timerId);
      if (runFlush) {
        item.refine();
      }
    });
    pendingRefinementsRef.current.clear();
  }, []);

  const applyFreshRunState = useCallback(
    (targetMode: DrillMode, targetOptions: DrillOptions) => {
      const freshPrompt = generateTypingPrompt(
        targetMode,
        activeUser.weakChars,
        activeUser.weakBigrams,
        customText,
        targetOptions
      );
      promptTextRef.current = freshPrompt;
      typedTextRef.current = '';
      setPromptText(freshPrompt);
      setTypedText('');
      runStatusRef.current = 'ready';
      setRunStatus('ready');
      startTimeMsRef.current = null;
      setStartTimeMs(null);
      setElapsedSec(0);
      setLastSummary(null);
      setMistakeRecords([]);
      setLastFlash(null);
      charRecordsRef.current = [];
      rawRecordsRef.current = [];
      setLiveStats(EMPTY_LIVE_STATS);
      lastFingerPosRef.current = {};
      lastKeystrokeTsRef.current = null;
      lastFingerUsedRef.current = null;
      lastShiftCodeRef.current = null;
      homeDriftSamplesRef.current = [];
      ulnarSamplesRef.current = [];
    },
    [activeUser.weakBigrams, activeUser.weakChars, customText]
  );

  useEffect(() => {
    return () => clearPendingRefinements(false);
  }, [clearPendingRefinements]);

  // Regenerate arena prompt when switching active profile
  useEffect(() => {
    if (prevUserIdRef.current === activeUser.id) return;
    prevUserIdRef.current = activeUser.id;
    clearPendingRefinements(false);
    applyFreshRunState(mode, drillOptions);
  }, [activeUser.id, applyFreshRunState, clearPendingRefinements, drillOptions, mode]);

  // Clear flash pill after brief pulse
  useEffect(() => {
    if (!lastFlash) return;
    const timer = window.setTimeout(() => {
      setLastFlash((prev) => (prev === lastFlash ? null : prev));
    }, 420);
    return () => window.clearTimeout(timer);
  }, [lastFlash]);

  // Active-run ergonomic & home-row drift sampler (0 overhead when idle or camera off)
  useEffect(() => {
    if (runStatus !== 'running' || trackerStatus !== 'active' || !homography) return;

    const interval = window.setInterval(() => {
      const frame = latestFrameRef.current;
      if (!frame) return;

      const projs = projectFingertips(frame, homography, fineTune);
      const now = performance.now();

      if (lastKeystrokeTsRef.current && now - lastKeystrokeTsRef.current > 400) {
        const keyUnitW = 1 / Math.max(1, layoutScale.cols);
        const keyUnitH = 1 / Math.max(1, layoutScale.rows);
        for (const finger of ['L-Index', 'R-Index'] as const) {
          const idxProj = projs.find((p) => p.finger === finger);
          if (idxProj) {
            homeDriftSamplesRef.current.push(
              Math.hypot(
                (idxProj.normX - homeCenters[finger].x) / keyUnitW,
                (idxProj.normY - homeCenters[finger].y) / keyUnitH
              )
            );
          }
        }
      }

      const lUlnar = computeUlnarDeviationDeg(frame.leftLandmarks, homography, layoutScale);
      const rUlnar = computeUlnarDeviationDeg(frame.rightLandmarks, homography, layoutScale);
      if (lUlnar !== null) ulnarSamplesRef.current.push(lUlnar);
      if (rUlnar !== null) ulnarSamplesRef.current.push(rUlnar);
    }, 60);

    return () => window.clearInterval(interval);
  }, [runStatus, trackerStatus, homography, fineTune, homeCenters, latestFrameRef, layoutScale]);

  const finishRun = useCallback(
    (finalDurationSec: number) => {
      if (runStatusRef.current === 'finished') return;
      runStatusRef.current = 'finished';
      finishedAtRef.current = performance.now();
      setRunStatus('finished');

      // Synchronously flush any buffered 50ms CV interpolations before computing analytics
      clearPendingRefinements(true);

      const rawRecs = rawRecordsRef.current;
      const charRecs = charRecordsRef.current;
      const hasVision = rawRecs.some((r) => r.hasVision);
      const safeElapsed = Math.max(0, finalDurationSec);

      const { summary, updatedWeakChars, updatedWeakBigrams } = computeSessionSummary({
        mode,
        layout: activeUser.layout,
        durationSec: safeElapsed,
        hasVision,
        isDemoVision: isDemoMode,
        rawRecords: rawRecs,
        finalCharRecords: charRecs,
        homeDriftSamples: homeDriftSamplesRef.current,
        ulnarSamples: ulnarSamplesRef.current,
        prevWeakChars: activeUser.weakChars,
        prevWeakBigrams: activeUser.weakBigrams,
      });

      const hasRealCamera = trackerStatus === 'active' && !isDemoMode;
      const antiCheat = evaluateRunAntiCheat({
        hasRealCamera,
        isDemoMode,
        rawRecords: rawRecs,
        netWpm: summary.netWpm,
      });

      const activeLang = drillOptions.language ?? 'en';
      const activeCadence = drillOptions.contestCadence ?? 'daily';
      const contestDesc =
        mode === 'contest' ? getActiveContestDescriptor(activeCadence, activeLang) : null;

      const telemetryBatch = buildTelemetryBatchPayload({
        sessionId: summary.id,
        mode,
        language: activeLang,
        hasRealCamera,
        isDemoMode,
        rawRecords: rawRecs,
        netWpm: summary.netWpm,
        durationSec: safeElapsed,
      });

      const enrichedSummary: SessionSummary = {
        ...summary,
        antiCheat,
        verifiedKeystrokesDelta: antiCheat.verifiedKeystrokes,
        ...(mode === 'book'
          ? {
              bookId: drillOptions.bookId,
              bookChapterIndex: drillOptions.bookChapterIndex ?? 0,
            }
          : {}),
        ...(contestDesc
          ? {
              contestId: contestDesc.id,
              contestCadence: contestDesc.cadence,
              language: activeLang,
            }
          : {}),
      };

      setLastSummary(enrichedSummary);
      setMistakeRecords(rawRecs.filter((r) => r.hasVision && !r.isFingerCorrect));
      syncLiveStats();

      onSessionComplete(
        enrichedSummary,
        safeElapsed,
        {
          weakChars: updatedWeakChars,
          weakBigrams: updatedWeakBigrams,
          keyStats: updateKeyStats(activeUser.keyStats ?? {}, rawRecs),
        },
        telemetryBatch
      );
    },
    [
      activeUser,
      clearPendingRefinements,
      drillOptions.bookChapterIndex,
      drillOptions.bookId,
      drillOptions.contestCadence,
      drillOptions.language,
      isDemoMode,
      mode,
      onSessionComplete,
      syncLiveStats,
      trackerStatus,
    ]
  );

  const resetTest = useCallback(
    (overrideMode?: DrillMode, overrideOptions?: DrillOptions) => {
      clearPendingRefinements(false);

      if (runStatusRef.current === 'running' && startTimeMsRef.current !== null) {
        const practicedSec = Math.max(0, (performance.now() - startTimeMsRef.current) / 1000);
        if (practicedSec > 0) {
          onPartialPractice(practicedSec);
        }
      }

      const targetMode = overrideMode ?? mode;
      const targetOptions = overrideOptions ?? drillOptions;
      if (overrideMode) setMode(overrideMode);
      applyFreshRunState(targetMode, targetOptions);
    },
    [applyFreshRunState, clearPendingRefinements, drillOptions, mode, onPartialPractice]
  );

  // Live timer
  useEffect(() => {
    if (runStatus !== 'running' || startTimeMs === null) return;
    const timedLimit = mode === '15s' ? 15 : mode === '30s' ? 30 : mode === '60s' ? 60 : null;

    const interval = window.setInterval(() => {
      const now = performance.now();
      const sec = (now - startTimeMs) / 1000;
      setElapsedSec(sec);

      if (timedLimit !== null && sec >= timedLimit) {
        window.clearInterval(interval);
        finishRun(timedLimit);
      }
    }, 200);

    return () => window.clearInterval(interval);
  }, [runStatus, startTimeMs, mode, finishRun]);

  const commitTypedChar = useCallback(
    (typedChar: string, code: string, shiftKey: boolean, isTrusted = true) => {
      if (runStatusRef.current === 'finished') return;

      const now = performance.now();
      const effectiveStart = startTimeMsRef.current ?? now;
      if (runStatusRef.current === 'ready' && startTimeMsRef.current === null) {
        runStatusRef.current = 'running';
        startTimeMsRef.current = now;
        setRunStatus('running');
        setStartTimeMs(now);
        // Space must reach the prompt, not a control that still holds focus
        const focused = document.activeElement;
        if (focused instanceof HTMLElement && focused.matches(ACTIVATABLE_SELECTOR)) {
          focused.blur();
        }
      }

      const currentPrompt = promptTextRef.current;
      const targetIdx = charRecordsRef.current.length;
      if (targetIdx >= currentPrompt.length) return;

      const expectedChar = currentPrompt[targetIdx];
      const isCharCorrect = typedChar === expectedChar;
      const expectedKey = findKeyForChar(keys, expectedChar);
      const actualKey = isCharCorrect
        ? expectedKey
        : ((code ? findKeyByCode(keys, code) : undefined) ?? findKeyForChar(keys, typedChar));
      const evalKey = actualKey;
      const expectedFinger = evalKey.finger;

      if (isDemoMode && trackerStatus === 'active') {
        notifyDemoKeystroke(evalKey);
      }

      const visionTs = isDemoMode ? now : now - latencyOffsetMs;
      const hasVision = trackerStatus === 'active' && Boolean(homography);
      const prevPosSnapshot = { ...lastFingerPosRef.current };

      const evaluateVisionAt = (
        ts: number
      ): {
        hasFrame: boolean;
        detectedFinger: FingerId;
        isFingerCorrect: boolean;
        fingerPos: Point2D;
        travelDistanceKeys: number;
        replayFrames?: HandLandmarkFrame[];
      } => {
        const unmeasured = {
          hasFrame: false,
          detectedFinger: expectedFinger,
          isFingerCorrect: true,
          fingerPos: {
            x: evalKey.x + evalKey.w / 2,
            y: evalKey.y + evalKey.h / 2,
          },
          travelDistanceKeys: 0,
        };
        const interpFrame = ringBufferRef.current.isFreshAt(ts)
          ? ringBufferRef.current.interpolateAt(ts)
          : null;
        if (!hasVision || !interpFrame || !homography) return unmeasured;

        const zVels = ringBufferRef.current.estimateZVelocities(ts);
        const projections = projectFingertips(interpFrame, homography, fineTune, zVels);
        const detected = classifyStrikingFinger(evalKey, projections, layoutScale);
        if (detected === null) return unmeasured;
        const matchProj = projections.find((p) => p.finger === detected);
        const fingerPos: Point2D = matchProj
          ? { x: matchProj.normX, y: matchProj.normY }
          : { x: evalKey.x + evalKey.w / 2, y: evalKey.y + evalKey.h / 2 };

        const isSpaceLike =
          evalKey.code === 'Space' || evalKey.code === 'SpaceLeft' || evalKey.chars.includes(' ');
        const isCorrectFinger =
          detected === expectedFinger ||
          (isSpaceLike && (detected === 'L-Thumb' || detected === 'R-Thumb'));

        const prevPos = prevPosSnapshot[detected] ?? homeCenters[detected];
        const travel = Math.hypot(
          (fingerPos.x - prevPos.x) * layoutScale.cols,
          (fingerPos.y - prevPos.y) * layoutScale.rows
        );

        const replayFrames = !isCorrectFinger
          ? ringBufferRef.current.getRecentWindow(1400, now)
          : undefined;

        return {
          hasFrame: true,
          detectedFinger: detected,
          isFingerCorrect: isCorrectFinger,
          fingerPos,
          travelDistanceKeys: travel,
          replayFrames,
        };
      };

      const initialEval = evaluateVisionAt(visionTs);
      const homeAnchor = homeCenters[expectedFinger];
      const optimalDistanceKeys = Math.hypot(
        (evalKey.x + evalKey.w / 2 - homeAnchor.x) * layoutScale.cols,
        (evalKey.y + evalKey.h / 2 - homeAnchor.y) * layoutScale.rows
      );

      lastFingerPosRef.current[initialEval.detectedFinger] = initialEval.fingerPos;

      const interKeyMs =
        lastKeystrokeTsRef.current !== null ? now - lastKeystrokeTsRef.current : 140;
      lastKeystrokeTsRef.current = now;

      const isSameFingerBigram =
        lastFingerUsedRef.current !== null &&
        lastFingerUsedRef.current === initialEval.detectedFinger &&
        expectedChar !== ' ';
      lastFingerUsedRef.current = initialEval.detectedFinger;

      // Shift coaching
      const shiftExpected = getExpectedShiftHand(evalKey, typedChar);
      const shiftUsed = shiftKey ? lastShiftCodeRef.current : null;
      const isShiftHandCorrect =
        shiftExpected && shiftUsed ? shiftExpected === shiftUsed : undefined;

      // Tactile Audio Coaching + Visual Flash
      if (!initialEval.hasFrame || initialEval.isFingerCorrect) {
        audioCoach.playKeystroke(soundSettings, evalKey.code);
        const shiftWarning =
          isShiftHandCorrect === false && shiftExpected
            ? `Tip: use ${shiftExpected === 'ShiftLeft' ? 'Left' : 'Right'} Shift`
            : null;
        setLastFlash({
          code: evalKey.code,
          isFingerCorrect: true,
          message: shiftWarning,
        });
      } else {
        audioCoach.playWrongFingerAlert(soundSettings.mode, soundSettings.volume);
        setLastFlash({
          code: evalKey.code,
          isFingerCorrect: false,
          message: `Used ${initialEval.detectedFinger} instead of ${expectedFinger}`,
        });
      }

      const record: KeystrokeEventRecord = {
        timestamp: now,
        expectedChar,
        typedChar,
        isCharCorrect,
        keyDef: expectedKey,
        actualKeyDef: actualKey,
        expectedFinger,
        detectedFinger: initialEval.detectedFinger,
        isFingerCorrect: initialEval.isFingerCorrect,
        hasVision: initialEval.hasFrame,
        travelDistanceKeys: initialEval.travelDistanceKeys,
        optimalDistanceKeys: optimalDistanceKeys,
        interKeyMs,
        isSameFingerBigram,
        shiftExpected,
        shiftUsed,
        isShiftHandCorrect,
        isTrusted,
        replayFrames: initialEval.replayFrames,
      };

      // Schedule deferred bracketed interpolation for live webcam frames
      if (hasVision && !isDemoMode) {
        const pendingItem: PendingRefinement = {
          timerId: 0,
          refine: () => {
            if (!ringBufferRef.current.hasBracket(visionTs)) return;
            const refined = evaluateVisionAt(visionTs);
            record.detectedFinger = refined.detectedFinger;
            record.isFingerCorrect = refined.isFingerCorrect;
            record.travelDistanceKeys = refined.travelDistanceKeys;
            record.replayFrames = refined.replayFrames;
            record.hasVision = refined.hasFrame;
          },
        };
        pendingItem.timerId = window.setTimeout(
          () => {
            pendingRefinementsRef.current.delete(pendingItem);
            pendingItem.refine();
            if (runStatusRef.current === 'running') {
              syncLiveStats();
            }
          },
          Math.max(45, latencyOffsetMs + 25)
        );
        pendingRefinementsRef.current.add(pendingItem);
      }

      charRecordsRef.current.push(record);
      rawRecordsRef.current.push(record);

      let nextTyped = typedTextRef.current + typedChar;

      // Auto-indent leading whitespace on newline in code modes
      if (
        typedChar === '\n' &&
        isCharCorrect &&
        drillOptions.autoIndentCode &&
        isCodeDrillMode(mode)
      ) {
        let cursor = targetIdx + 1;
        while (cursor < currentPrompt.length && /[ \t]/.test(currentPrompt[cursor])) {
          const indentChar = currentPrompt[cursor];
          const spaceKey = findKeyForChar(keys, indentChar);
          const indentRec: KeystrokeEventRecord = {
            timestamp: now,
            expectedChar: indentChar,
            typedChar: indentChar,
            isCharCorrect: true,
            isAutoInserted: true,
            keyDef: spaceKey,
            actualKeyDef: spaceKey,
            expectedFinger: spaceKey.finger,
            detectedFinger: spaceKey.finger,
            isFingerCorrect: true,
            hasVision: false,
            travelDistanceKeys: 0,
            optimalDistanceKeys: 0,
            interKeyMs: 0,
            isSameFingerBigram: false,
          };
          charRecordsRef.current.push(indentRec);
          nextTyped += indentChar;
          cursor += 1;
        }
      }

      typedTextRef.current = nextTyped;
      setTypedText(nextTyped);
      syncLiveStats();

      // Stream additional words in timed modes so fast typists never hit an empty buffer
      if (isTimedMode(mode) && currentPrompt.length - nextTyped.length < 120) {
        const tailWords = currentPrompt.trimEnd().split(/\s+/);
        const lastWord = tailWords[tailWords.length - 1] ?? '';
        const extra = generateMoreWords(
          40,
          mode,
          activeUser.weakChars,
          activeUser.weakBigrams,
          drillOptions,
          lastWord
        ).join(' ');
        const extended = `${currentPrompt} ${extra}`;
        promptTextRef.current = extended;
        setPromptText(extended);
      }

      if (!isTimedMode(mode) && charRecordsRef.current.length >= promptTextRef.current.length) {
        finishRun((now - effectiveStart) / 1000);
      }
    },
    [
      activeUser.weakBigrams,
      activeUser.weakChars,
      drillOptions,
      fineTune,
      finishRun,
      homeCenters,
      homography,
      isDemoMode,
      keys,
      latencyOffsetMs,
      layoutScale,
      mode,
      notifyDemoKeystroke,
      ringBufferRef,
      soundSettings,
      syncLiveStats,
      trackerStatus,
    ]
  );

  const handleComposedInput = useCallback(
    (text: string) => {
      if (isModalOpen || runStatusRef.current === 'finished' || !text) return;
      for (const ch of Array.from(text)) {
        commitTypedChar(ch, '', false);
      }
    },
    [commitTypedChar, isModalOpen]
  );

  // Global Keyboard Listener
  useEffect(() => {
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === lastShiftCodeRef.current) {
        lastShiftCodeRef.current = null;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isModalOpen || e.isComposing || e.key === 'Process' || e.key === 'Dead') return;

      const targetEl = e.target as HTMLElement | null;
      const isTypingSink = Boolean(targetEl?.dataset?.typingSink);
      if (
        !isTypingSink &&
        targetEl &&
        (FORM_FIELD_TAGS.has(targetEl.tagName) || targetEl.isContentEditable)
      ) {
        return;
      }

      const isActivationKey = e.key === ' ' || e.key === 'Enter';
      if (
        isActivationKey &&
        runStatusRef.current !== 'running' &&
        targetEl instanceof Element &&
        targetEl.closest(ACTIVATABLE_SELECTOR)
      ) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.shiftKey) {
        const lower = e.key.toLowerCase();
        if (lower === 'c') {
          e.preventDefault();
          onToggleCalibration();
          return;
        }
        if (lower === 'z') {
          e.preventDefault();
          onToggleZen();
          return;
        }
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        resetTest();
        return;
      }

      // Tab belongs to the browser except mid-run, where it types a tab or arms Tab+Enter restart
      if (e.key === 'Tab') {
        if (runStatusRef.current !== 'running' || e.shiftKey) return;
        e.preventDefault();
        const nextChar = promptTextRef.current[charRecordsRef.current.length];
        if (nextChar === '\t' && acceptsLineBreaks(mode)) {
          commitTypedChar('\t', e.code, false, e.isTrusted);
          return;
        }
        tabPressedAtRef.current = performance.now();
        return;
      }

      if (e.key === 'Enter' && performance.now() - tabPressedAtRef.current < 800) {
        e.preventDefault();
        tabPressedAtRef.current = -Infinity;
        resetTest();
        return;
      }

      if (runStatusRef.current === 'finished') {
        if (isActivationKey && performance.now() - finishedAtRef.current < FINISH_GRACE_MS) {
          e.preventDefault();
        }
        return;
      }

      // Track active Shift key side for Shift-hand coaching
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        lastShiftCodeRef.current = e.code;
        return;
      }

      // Backspace & Ctrl/Alt+Backspace word deletion (keeps rawRecordsRef append-only)
      if (e.key === 'Backspace') {
        e.preventDefault();
        const currentTyped = typedTextRef.current;
        if (currentTyped.length === 0) return;

        let removeCount = 1;
        if (e.ctrlKey || e.altKey) {
          let idx = currentTyped.length;
          while (idx > 0 && /\s/.test(currentTyped[idx - 1])) idx -= 1;
          while (idx > 0 && !/\s/.test(currentTyped[idx - 1])) idx -= 1;
          removeCount = Math.max(1, currentTyped.length - idx);
        }

        for (let i = 0; i < removeCount; i++) {
          const popped = charRecordsRef.current.pop();
          if (popped) popped.wasBackspaced = true;
        }

        const nextTyped = currentTyped.slice(0, currentTyped.length - removeCount);
        typedTextRef.current = nextTyped;
        setTypedText(nextTyped);
        syncLiveStats();

        const prevRecord = charRecordsRef.current[charRecordsRef.current.length - 1];
        lastFingerUsedRef.current = prevRecord ? prevRecord.detectedFinger : null;
        lastKeystrokeTsRef.current = prevRecord ? prevRecord.timestamp : null;
        return;
      }

      // Allow AltGr / Option-produced characters (e.g., AZERTY { } [ ] | \ @ #), block pure shortcuts
      const isAltGraph = typeof e.getModifierState === 'function' && e.getModifierState('AltGraph');
      if (e.metaKey || (e.ctrlKey && !e.altKey && !isAltGraph)) {
        return;
      }

      let typedChar = '';
      if (e.key === 'Enter' && acceptsLineBreaks(mode)) {
        typedChar = '\n';
      } else if (e.key.length === 1) {
        typedChar = e.key;
      } else {
        return;
      }

      e.preventDefault();
      commitTypedChar(typedChar, e.code, e.shiftKey, e.isTrusted);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    commitTypedChar,
    isModalOpen,
    mode,
    onToggleCalibration,
    onToggleZen,
    resetTest,
    syncLiveStats,
  ]);

  const liveWpm = useMemo(() => {
    if (elapsedSec < 0.5) return 0;
    return Math.round(liveStats.charCorrect / 5 / (elapsedSec / 60));
  }, [elapsedSec, liveStats.charCorrect]);

  const liveAccuracy = useMemo(() => {
    if (liveStats.rawTotal === 0) return 100;
    return Math.round((liveStats.rawCorrect / liveStats.rawTotal) * 100);
  }, [liveStats]);

  const liveFormScore = useMemo(() => {
    if (liveStats.visionTotal === 0) return null;
    return Math.round((liveStats.visionCorrect / liveStats.visionTotal) * 100);
  }, [liveStats]);

  const liveShiftScore = useMemo(() => {
    if (liveStats.shiftTotal === 0) return null;
    return Math.round((liveStats.shiftCorrect / liveStats.shiftTotal) * 100);
  }, [liveStats]);

  const nextTargetKey = useMemo(() => {
    if (runStatus === 'finished' || typedText.length >= promptText.length) return null;
    return findExactKeyMatchForChar(keys, promptText[typedText.length]) ?? null;
  }, [runStatus, typedText.length, promptText, keys]);

  return {
    mode,
    promptText,
    typedText,
    runStatus,
    elapsedSec,
    liveWpm,
    liveAccuracy,
    liveFormScore,
    liveShiftScore,
    nextTargetKey,
    lastFlash,
    lastSummary,
    mistakeRecords,
    resetTest,
    handleComposedInput,
  };
}
