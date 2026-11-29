import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { AnalyticsReport } from './components/AnalyticsReport';
import { CalibrationModal } from './components/CalibrationModal';
import { CustomTextModal } from './components/CustomTextModal';
import { HeaderBar } from './components/HeaderBar';
import { LayoutEditorModal } from './components/LayoutEditorModal';
import { ProfileModal } from './components/ProfileModal';
import { ProgressModal } from './components/ProgressModal';
import { ToastBanner, type ToastMessage } from './components/ToastBanner';
import { TypingArena } from './components/TypingArena';
import { VirtualKeyboard } from './components/VirtualKeyboard';
import { WebcamPip } from './components/WebcamPip';
import { useHandTracker } from './hooks/useHandTracker';
import { useTypingSession } from './hooks/useTypingSession';
import type {
  AudioMode,
  CalibrationFineTune,
  CalibrationQuad,
  CameraOrientation,
  CustomKeyboardLayout,
  DrillMode,
  DrillOptions,
  KeyboardGeometryPreset,
  KeyboardLayoutId,
  LanguageCode,
  SessionSummary,
} from './types';
import { computeHomography } from './utils/homography';
import { APITUBE_LANGUAGES, getWordsForLanguage } from './utils/languageWords';
import {
  computeLayoutCoverageForLanguage,
  getHomeRowCenters,
  getKeyboardLayoutData,
} from './utils/qwertyLayout';
import { LANGUAGE_DEFAULT_LAYOUT } from './utils/regionalLayouts';
import {
  type PersistedAppState,
  createDefaultProfile,
  deleteCustomLayout,
  deleteProfile,
  deleteProfileSession,
  loadPersistedState,
  renameProfile,
  resetProfileWeaknesses,
  savePersistedState,
  upsertCustomLayout,
  validateImportedState,
} from './utils/storage';

const DRILL_MODES: { id: DrillMode; label: string }[] = [
  { id: '15s', label: '15s' },
  { id: '30s', label: '30s' },
  { id: '60s', label: '60s' },
  { id: '50w', label: '50 words' },
  { id: 'weakness', label: 'Weakness drill' },
  { id: 'code_ts', label: 'TypeScript & Rust' },
  { id: 'code_py', label: 'Python' },
  { id: 'custom', label: 'Custom text' },
];

export function App() {
  const [persisted, setPersisted] = useState<PersistedAppState>(() => loadPersistedState());
  const activeUser = useMemo(
    () => persisted.users.find((u) => u.id === persisted.activeUserId) ?? persisted.users[0],
    [persisted]
  );

  // UI & Studio Toggles
  const [showCalibModal, setShowCalibModal] = useState(false);
  const [showProgressModal, setShowProgressModal] = useState(false);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showLayoutModal, setShowLayoutModal] = useState(false);
  const [showPip, setShowPip] = useState(true);
  const [showTrails, setShowTrails] = useState(true);
  const [zenMode, setZenMode] = useState(false);
  const [audioMode, setAudioMode] = useState<AudioMode>('alerts');
  const [pacerWpm, setPacerWpm] = useState<number>(0);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((kind: ToastMessage['kind'], text: string) => {
    setToast({ kind, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Derived per-profile layout, geometry & projective homography
  const layoutData = useMemo(
    () =>
      getKeyboardLayoutData(
        activeUser.layout,
        activeUser.geometryPreset,
        persisted.customLayouts ?? []
      ),
    [activeUser.layout, activeUser.geometryPreset, persisted.customLayouts]
  );
  const keys = layoutData.keys;
  const layoutScale = layoutData.scale;
  const homeCenters = useMemo(() => getHomeRowCenters(keys), [keys]);
  const homography = useMemo(
    () => computeHomography(activeUser.calibration),
    [activeUser.calibration]
  );

  const orientationRef = useRef<CameraOrientation>(activeUser.cameraOrientation);
  const homeCentersRef = useRef(homeCenters);
  const quadRef = useRef<CalibrationQuad>(activeUser.calibration);

  useEffect(() => {
    orientationRef.current = activeUser.cameraOrientation;
  }, [activeUser.cameraOrientation]);

  useEffect(() => {
    homeCentersRef.current = homeCenters;
  }, [homeCenters]);

  useEffect(() => {
    quadRef.current = activeUser.calibration;
  }, [activeUser.calibration]);

  // Hand Tracker (Webcam MediaPipe GPU/CPU + Interactive CV Demo Mode)
  const {
    status: trackerStatus,
    errorMsg: trackerError,
    fps,
    delegate,
    isDemoMode,
    devices,
    videoRef,
    ringBufferRef,
    latestFrameRef,
    startCamera,
    stopCamera,
    startDemoMode,
    stopDemoMode,
    notifyDemoKeystroke,
  } = useHandTracker({
    orientationRef,
    homeCentersRef,
    quadRef,
  });

  const isModalOpen =
    showCalibModal || showProgressModal || showCustomModal || showProfileModal || showLayoutModal;

  // Global Escape handler while any modal is open
  useEffect(() => {
    if (!isModalOpen) return;
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowCalibModal(false);
        setShowProgressModal(false);
        setShowCustomModal(false);
        setShowProfileModal(false);
        setShowLayoutModal(false);
      }
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [isModalOpen]);

  const handleSessionComplete = useCallback(
    (
      summary: SessionSummary,
      practicedSec: number,
      updatedWeakChars: Record<string, number>,
      updatedWeakBigrams: Record<string, number>
    ) => {
      setPersisted((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === prev.activeUserId
            ? {
                ...u,
                cumulativeSeconds: u.cumulativeSeconds + practicedSec,
                bestWpm: Math.max(u.bestWpm, summary.netWpm),
                sessions: [...u.sessions, summary],
                weakChars: updatedWeakChars,
                weakBigrams: updatedWeakBigrams,
              }
            : u
        ),
      }));
    },
    []
  );

  const handlePartialPractice = useCallback((practicedSec: number) => {
    setPersisted((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === prev.activeUserId
          ? { ...u, cumulativeSeconds: u.cumulativeSeconds + practicedSec }
          : u
      ),
    }));
  }, []);

  const {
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
  } = useTypingSession({
    activeUser,
    keys,
    layoutScale,
    homeCenters,
    homography,
    fineTune: activeUser.fineTune,
    latencyOffsetMs: activeUser.cameraOrientation.latencyOffsetMs,
    trackerStatus,
    isDemoMode,
    ringBufferRef,
    latestFrameRef,
    notifyDemoKeystroke,
    customText: persisted.customText,
    drillOptions: persisted.drillOptions,
    audioMode,
    isModalOpen,
    onToggleCalibration: () => setShowCalibModal((v) => !v),
    onToggleZen: () => setZenMode((v) => !v),
    onSessionComplete: handleSessionComplete,
    onPartialPractice: handlePartialPractice,
  });

  // Persist changes to localStorage (debounced during editing, flushed immediately on run end or unload)
  const prevPersistedRef = useRef<PersistedAppState | null>(null);
  const persistedRef = useRef(persisted);
  const pendingSaveRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);

  const flushPersistedState = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (pendingSaveRef.current) {
      const res = savePersistedState(persistedRef.current);
      pendingSaveRef.current = false;
      if (!res.ok) {
        showToast('error', res.error ?? 'Failed to persist local state');
      }
    }
  }, [showToast]);

  useEffect(() => {
    persistedRef.current = persisted;
    if (prevPersistedRef.current === null) {
      prevPersistedRef.current = persisted;
      return;
    }
    if (prevPersistedRef.current === persisted) {
      return;
    }
    prevPersistedRef.current = persisted;
    pendingSaveRef.current = true;
    if (runStatus === 'finished') {
      flushPersistedState();
      return;
    }
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      const res = savePersistedState(persistedRef.current);
      pendingSaveRef.current = false;
      saveTimerRef.current = null;
      if (!res.ok) {
        showToast('error', res.error ?? 'Browser storage quota exceeded');
      }
    }, 400);
  }, [persisted, runStatus, flushPersistedState, showToast]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushPersistedState();
      }
    };
    window.addEventListener('pagehide', flushPersistedState);
    window.addEventListener('beforeunload', flushPersistedState);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushPersistedState);
      window.removeEventListener('beforeunload', flushPersistedState);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      flushPersistedState();
    };
  }, [flushPersistedState]);

  const updateActiveUser = useCallback(
    (patch: {
      layout?: KeyboardLayoutId;
      geometryPreset?: KeyboardGeometryPreset;
      calibration?: CalibrationQuad;
      fineTune?: CalibrationFineTune;
      cameraOrientation?: CameraOrientation;
    }) => {
      setPersisted((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === prev.activeUserId ? { ...u, ...patch } : u)),
      }));
    },
    []
  );

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(persisted, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kinetictype-cv-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('success', 'Exported JSON backup');
  };

  const handleImportBackup = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as unknown;
        const result = validateImportedState(parsed);
        if (!result.ok) {
          showToast('error', result.error);
          return;
        }
        setPersisted(result.state);
        showToast('success', `Imported ${result.state.users.length} profile(s)`);
      } catch {
        showToast('error', 'Could not parse JSON backup file');
      }
    };
    reader.readAsText(file);
  };

  const toggleDrillOption = (key: 'includePunctuation' | 'includeNumbers' | 'autoIndentCode') => {
    const nextOpts: DrillOptions = {
      ...persisted.drillOptions,
      [key]: !persisted.drillOptions[key],
    };
    setPersisted((prev) => ({ ...prev, drillOptions: nextOpts }));
    resetTest(undefined, nextOpts);
  };

  const handleChangeLanguage = (language: LanguageCode) => {
    const nextOpts: DrillOptions = {
      ...persisted.drillOptions,
      language,
    };

    const isCustomUserLayout = (persisted.customLayouts ?? []).some(
      (c) => c.id === activeUser.layout
    );
    const prevDefaultLayout = LANGUAGE_DEFAULT_LAYOUT[persisted.drillOptions.language ?? 'en'];
    const defaultForLang = LANGUAGE_DEFAULT_LAYOUT[language];
    let nextLayoutId: KeyboardLayoutId | null = null;

    if (!isCustomUserLayout && activeUser.layout !== defaultForLang) {
      const langWords = getWordsForLanguage(language);
      const coverage = computeLayoutCoverageForLanguage(keys, langWords);
      const isSplitOrOrtho =
        activeUser.layout.startsWith('SPLIT_') || activeUser.layout.startsWith('ORTHO_');
      const needsLogographicBoard =
        (language === 'zh' && activeUser.layout !== 'CHINESE_BOPOMOFO') ||
        (language === 'ja' && activeUser.layout !== 'JAPANESE_JIS');
      const threshold = isSplitOrOrtho ? 0.5 : 0.99;

      if (
        activeUser.layout === prevDefaultLayout ||
        coverage < threshold ||
        needsLogographicBoard
      ) {
        nextLayoutId = defaultForLang;
      }
    }

    setPersisted((prev) => ({
      ...prev,
      drillOptions: nextOpts,
      users: nextLayoutId
        ? prev.users.map((u) => (u.id === prev.activeUserId ? { ...u, layout: nextLayoutId } : u))
        : prev.users,
    }));

    if (nextLayoutId) {
      const nextName = getKeyboardLayoutData(
        nextLayoutId,
        activeUser.geometryPreset,
        persisted.customLayouts ?? []
      ).name;
      showToast('success', `Switched layout to ${nextName}`);
    }

    resetTest(undefined, nextOpts);
  };

  const effectivePacerTarget = pacerWpm === -1 ? Math.max(40, activeUser.bestWpm) : pacerWpm;
  const pacerCharIndex =
    runStatus === 'running' && effectivePacerTarget > 0
      ? Math.min(promptText.length, Math.floor(((effectivePacerTarget * 5) / 60) * elapsedSec))
      : -1;

  const liveRunSec = runStatus === 'running' ? elapsedSec : 0;
  const isZenActive = zenMode && runStatus === 'running';
  const isCodeMode = mode === 'code_ts' || mode === 'code_py';
  const isWordMode = !isCodeMode && mode !== 'custom';
  const activeLanguage = persisted.drillOptions.language ?? 'en';

  return (
    <div className="min-h-screen bg-[#0d0f12] text-[#eef1f5] flex flex-col">
      <HeaderBar
        isZenActive={isZenActive}
        users={persisted.users}
        activeUser={activeUser}
        customLayouts={persisted.customLayouts ?? []}
        liveRunSec={liveRunSec}
        audioMode={audioMode}
        onChangeLayout={(layout) => updateActiveUser({ layout })}
        onOpenLayoutEditor={() => setShowLayoutModal(true)}
        onSelectUser={(activeUserId) => {
          setPersisted((prev) => ({ ...prev, activeUserId }));
        }}
        onOpenProfileModal={() => setShowProfileModal(true)}
        onOpenProgress={() => setShowProgressModal(true)}
        onCycleAudio={() =>
          setAudioMode((m) => (m === 'alerts' ? 'all' : m === 'all' ? 'muted' : 'alerts'))
        }
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
      />

      {/* Camera setup strip */}
      {trackerStatus !== 'active' && !isZenActive && (
        <div className="bg-[#14171c] border-b border-[#252b34] px-6 py-3">
          <div className="max-w-[960px] mx-auto flex flex-wrap items-center justify-between gap-4">
            {trackerStatus === 'loading' ? (
              <p className="text-sm text-[#9aa4b2] flex items-center gap-2 max-w-[65ch]">
                <Loader2 className="w-4 h-4 animate-spin text-[#10b981] shrink-0" />
                <span>Loading hand-tracking model</span>
              </p>
            ) : trackerError ? (
              <p className="text-sm text-[#fca5a5] bg-[#2b1518] border border-[#7f1d1d] rounded-lg px-3 py-1.5 flex items-center gap-2 max-w-[65ch]">
                <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>Keyboard-only mode: {trackerError}</span>
              </p>
            ) : (
              <p className="text-sm text-[#9aa4b2] max-w-[65ch]">
                Keyboard-only mode. Point a camera at your keys to track finger form, or simulate
                hands.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  startCamera();
                }}
                disabled={trackerStatus === 'loading'}
                className="h-10 px-4 rounded-lg bg-[#10b981] hover:bg-[#34d399] disabled:opacity-50 text-[#041f15] font-medium text-sm"
              >
                Enable camera
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setShowPip(true);
                  startDemoMode();
                }}
                className="h-10 px-4 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-[#eef1f5] font-medium text-sm"
              >
                Simulate hands
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setShowCalibModal(true);
                }}
                className="h-10 px-3 rounded-lg text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5] text-sm font-medium"
              >
                Calibrate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main content area */}
      <main className="flex-1 max-w-[960px] w-full mx-auto px-6 py-6 flex flex-col gap-8">
        {/* Mode & session controls grouped by whitespace */}
        <div
          className={`flex flex-wrap items-center justify-between gap-4 transition-opacity duration-200 ${
            isZenActive ? 'opacity-20 hover:opacity-100' : 'opacity-100'
          }`}
        >
          <div className="flex flex-wrap items-center gap-1">
            {DRILL_MODES.map((m) => {
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (m.id === 'custom') {
                      setShowCustomModal(true);
                    }
                    resetTest(m.id);
                  }}
                  className={`h-10 px-3 rounded-lg text-sm font-medium ${
                    active
                      ? 'bg-[#0f2922] text-[#86efac]'
                      : 'text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5]'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm">
            {isWordMode && (
              <>
                <select
                  aria-label="Word language"
                  value={activeLanguage}
                  onChange={(e) => {
                    const lang = e.target.value as LanguageCode;
                    e.currentTarget.blur();
                    handleChangeLanguage(lang);
                  }}
                  className="h-10 py-1.5 leading-6 px-3 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-sm text-[#eef1f5] max-w-[215px] truncate"
                >
                  {APITUBE_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code} className="bg-[#14171c]">
                      {lang.name === lang.nativeName
                        ? `${lang.name} (${lang.code})`
                        : `${lang.name} · ${lang.nativeName} (${lang.code})`}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    toggleDrillOption('includePunctuation');
                  }}
                  className={`h-10 px-3 rounded-lg border font-medium ${
                    persisted.drillOptions.includePunctuation
                      ? 'bg-[#0f2922] border-[#10b981] text-[#86efac]'
                      : 'bg-transparent border-[#3a4350] text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5]'
                  }`}
                >
                  Punctuation
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    toggleDrillOption('includeNumbers');
                  }}
                  className={`h-10 px-3 rounded-lg border font-medium ${
                    persisted.drillOptions.includeNumbers
                      ? 'bg-[#0f2922] border-[#10b981] text-[#86efac]'
                      : 'bg-transparent border-[#3a4350] text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5]'
                  }`}
                >
                  Numbers
                </button>
              </>
            )}

            {isCodeMode && (
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  toggleDrillOption('autoIndentCode');
                }}
                className={`h-10 px-3 rounded-lg border font-medium ${
                  persisted.drillOptions.autoIndentCode
                    ? 'bg-[#0f2922] border-[#10b981] text-[#86efac]'
                    : 'bg-transparent border-[#3a4350] text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5]'
                }`}
              >
                Auto-indent
              </button>
            )}

            <select
              aria-label="Shadow Pacemaker WPM"
              value={pacerWpm}
              onChange={(e) => {
                const val = Number(e.target.value);
                e.currentTarget.blur();
                setPacerWpm(val);
              }}
              className="min-h-10 py-2 leading-6 px-3 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-sm text-[#eef1f5] tabular-nums"
            >
              <option value={0} className="bg-[#14171c]">
                Pacer: off
              </option>
              <option value={-1} className="bg-[#14171c]">
                Pacer: PB ({activeUser.bestWpm || 40})
              </option>
              <option value={60} className="bg-[#14171c]">
                Pacer: 60 WPM
              </option>
              <option value={80} className="bg-[#14171c]">
                Pacer: 80 WPM
              </option>
              <option value={100} className="bg-[#14171c]">
                Pacer: 100 WPM
              </option>
              <option value={120} className="bg-[#14171c]">
                Pacer: 120 WPM
              </option>
            </select>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                setZenMode((z) => !z);
              }}
              className={`h-10 px-3 rounded-lg border font-medium ${
                zenMode
                  ? 'bg-[#0f2922] border-[#10b981] text-[#86efac]'
                  : 'bg-transparent border-[#3a4350] text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5]'
              }`}
            >
              Zen
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                setShowCalibModal(true);
              }}
              className="h-10 px-3 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-[#eef1f5] font-medium"
            >
              Calibrate
            </button>
          </div>
        </div>

        {/* Active typing arena OR post-run diagnostics */}
        {runStatus === 'finished' && lastSummary ? (
          <AnalyticsReport
            summary={lastSummary}
            mistakeRecords={mistakeRecords}
            keys={keys}
            layoutScale={layoutScale}
            homography={homography}
            fineTune={activeUser.fineTune}
            onTrainWeaknesses={() => resetTest('weakness')}
            onRestart={() => resetTest()}
          />
        ) : (
          <div className="flex flex-col gap-6">
            <TypingArena
              mode={mode}
              language={activeLanguage}
              promptText={promptText}
              typedText={typedText}
              elapsedSec={elapsedSec}
              liveWpm={liveWpm}
              liveAccuracy={liveAccuracy}
              liveFormScore={liveFormScore}
              liveShiftScore={liveShiftScore}
              pacerCharIndex={pacerCharIndex}
              autoIndentCode={persisted.drillOptions.autoIndentCode}
              onComposedInput={handleComposedInput}
              onRestart={() => resetTest()}
            />

            <div
              className={`transition-opacity duration-200 ${
                isZenActive ? 'opacity-20 hover:opacity-100' : 'opacity-100'
              }`}
            >
              <VirtualKeyboard
                keys={keys}
                layoutScale={layoutScale}
                nextKey={nextTargetKey}
                lastFlash={lastFlash}
                isVisionActive={trackerStatus === 'active'}
                homography={homography}
                fineTune={activeUser.fineTune}
                latestFrameRef={latestFrameRef}
                showTrails={showTrails}
                onToggleTrails={() => setShowTrails((v) => !v)}
              />
            </div>

            <WebcamPip
              trackerStatus={trackerStatus}
              fps={fps}
              delegate={delegate}
              isDemoMode={isDemoMode}
              isZenActive={isZenActive}
              showPip={showPip}
              onTogglePip={() => setShowPip((v) => !v)}
              onOpenCalibration={() => setShowCalibModal(true)}
              onStopTracker={isDemoMode ? stopDemoMode : stopCamera}
              videoRef={videoRef}
              latestFrameRef={latestFrameRef}
              orientation={activeUser.cameraOrientation}
              quad={activeUser.calibration}
            />
          </div>
        )}
      </main>

      {/* Hidden raw video element */}
      <video ref={videoRef} playsInline muted className="hidden" />

      {/* Dialogs & Toast */}
      <CalibrationModal
        isOpen={showCalibModal}
        onClose={() => setShowCalibModal(false)}
        videoRef={videoRef}
        trackerStatus={trackerStatus}
        isDemoMode={isDemoMode}
        devices={devices}
        onStartCamera={startCamera}
        onStartDemoMode={() => {
          setShowPip(true);
          startDemoMode();
        }}
        onDemoKeystroke={notifyDemoKeystroke}
        quad={activeUser.calibration}
        onChangeQuad={(calibration) => updateActiveUser({ calibration })}
        fineTune={activeUser.fineTune}
        onChangeFineTune={(fineTune) => updateActiveUser({ fineTune })}
        orientation={activeUser.cameraOrientation}
        onChangeOrientation={(cameraOrientation) => updateActiveUser({ cameraOrientation })}
        geometryPreset={activeUser.geometryPreset}
        onChangeGeometryPreset={(geometryPreset) => updateActiveUser({ geometryPreset })}
        keys={keys}
        layoutScale={layoutScale}
        latestFrameRef={latestFrameRef}
      />

      {showLayoutModal && (
        <LayoutEditorModal
          isOpen={showLayoutModal}
          onClose={() => setShowLayoutModal(false)}
          activeLayoutId={activeUser.layout}
          activeKeys={keys}
          activeScale={layoutScale}
          customLayouts={persisted.customLayouts ?? []}
          onSaveLayout={(saved: CustomKeyboardLayout) => {
            setPersisted((prev) => ({
              ...upsertCustomLayout(prev, saved),
              users: prev.users.map((u) =>
                u.id === prev.activeUserId ? { ...u, layout: saved.id } : u
              ),
            }));
            showToast('success', `Saved layout "${saved.name}"`);
          }}
          onDeleteLayout={(layoutId: string) => {
            setPersisted((prev) => deleteCustomLayout(prev, layoutId));
            showToast('success', 'Deleted custom layout');
          }}
          videoRef={videoRef}
          trackerStatus={trackerStatus}
          orientation={activeUser.cameraOrientation}
          quad={activeUser.calibration}
          fineTune={activeUser.fineTune}
          latestFrameRef={latestFrameRef}
        />
      )}

      <ProgressModal
        isOpen={showProgressModal}
        onClose={() => setShowProgressModal(false)}
        user={activeUser}
        onDeleteSession={(sessionId) =>
          setPersisted((prev) => deleteProfileSession(prev, activeUser.id, sessionId))
        }
        onResetWeaknesses={() => {
          setPersisted((prev) => resetProfileWeaknesses(prev, activeUser.id));
          showToast('success', 'Reset adaptive weakness history');
        }}
      />

      <ProfileModal
        isOpen={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        activeUser={activeUser}
        usersCount={persisted.users.length}
        onCreateProfile={(name) => {
          const created = createDefaultProfile(name, {
            layout: activeUser.layout,
            geometryPreset: activeUser.geometryPreset,
            calibration: activeUser.calibration,
            fineTune: activeUser.fineTune,
            cameraOrientation: activeUser.cameraOrientation,
          });
          setPersisted((prev) => ({
            ...prev,
            activeUserId: created.id,
            users: [...prev.users, created],
          }));
          showToast('success', `Created profile "${created.name}"`);
        }}
        onRenameProfile={(name) => {
          setPersisted((prev) => renameProfile(prev, activeUser.id, name));
          showToast('success', `Renamed profile to "${name}"`);
        }}
        onDeleteProfile={() => {
          setPersisted((prev) => deleteProfile(prev, activeUser.id));
          showToast('success', `Deleted profile "${activeUser.name}"`);
        }}
      />

      <CustomTextModal
        isOpen={showCustomModal}
        customText={persisted.customText}
        onChangeCustomText={(customText) => setPersisted((prev) => ({ ...prev, customText }))}
        onClose={() => setShowCustomModal(false)}
        onLoadIntoArena={() => {
          setShowCustomModal(false);
          resetTest('custom');
        }}
      />

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

export default App;
