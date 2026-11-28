import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Crosshair,
  Eye,
  EyeOff,
  FileCode2,
  Gauge,
  Hash,
  Sliders,
  Sparkles,
  Type,
} from 'lucide-react';
import { AnalyticsReport } from './components/AnalyticsReport';
import { CalibrationModal } from './components/CalibrationModal';
import { CustomTextModal } from './components/CustomTextModal';
import { HeaderBar } from './components/HeaderBar';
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
  DrillMode,
  DrillOptions,
  KeyboardGeometryPreset,
  KeyboardLayoutId,
  SessionSummary,
} from './types';
import { computeHomography } from './utils/homography';
import { buildKeyboardKeys, getHomeRowCenters } from './utils/qwertyLayout';
import {
  type PersistedAppState,
  createDefaultProfile,
  deleteProfile,
  deleteProfileSession,
  loadPersistedState,
  renameProfile,
  resetProfileWeaknesses,
  savePersistedState,
  validateImportedState,
} from './utils/storage';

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
  const keys = useMemo(
    () => buildKeyboardKeys(activeUser.layout, activeUser.geometryPreset),
    [activeUser.layout, activeUser.geometryPreset]
  );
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

  const isModalOpen = showCalibModal || showProgressModal || showCustomModal || showProfileModal;

  // Global Escape handler while any modal is open
  useEffect(() => {
    if (!isModalOpen) return;
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowCalibModal(false);
        setShowProgressModal(false);
        setShowCustomModal(false);
        setShowProfileModal(false);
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
  } = useTypingSession({
    activeUser,
    keys,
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
        showToast('error', res.error ?? 'Failed to persist local state.');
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
        showToast('error', res.error ?? 'Browser storage quota exceeded.');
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

  // Profile field updaters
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

  // Export / Import JSON Backup with strict validation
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
    showToast('success', 'Exported KineticType CV backup JSON.');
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
        showToast('success', `Imported ${result.state.users.length} profile(s) cleanly.`);
      } catch {
        showToast('error', 'Could not parse JSON backup file.');
      }
    };
    reader.readAsText(file);
  };

  const toggleDrillOption = (key: keyof DrillOptions) => {
    const nextOpts: DrillOptions = {
      ...persisted.drillOptions,
      [key]: !persisted.drillOptions[key],
    };
    setPersisted((prev) => ({ ...prev, drillOptions: nextOpts }));
    resetTest(undefined, nextOpts);
  };

  // Shadow Pacemaker Caret Position
  const effectivePacerTarget = pacerWpm === -1 ? Math.max(40, activeUser.bestWpm) : pacerWpm;
  const pacerCharIndex =
    runStatus === 'running' && effectivePacerTarget > 0
      ? Math.min(promptText.length, Math.floor(((effectivePacerTarget * 5) / 60) * elapsedSec))
      : -1;

  const liveRunSec = runStatus === 'running' ? elapsedSec : 0;
  const isZenActive = zenMode && runStatus === 'running';
  const isCodeMode = mode === 'code_ts' || mode === 'code_py';
  const isWordMode = !isCodeMode && mode !== 'custom';

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <HeaderBar
        isZenActive={isZenActive}
        users={persisted.users}
        activeUser={activeUser}
        liveRunSec={liveRunSec}
        audioMode={audioMode}
        onChangeLayout={(layout) => updateActiveUser({ layout })}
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

      {/* Keystroke-Only / Webcam CV + Zero-Hardware Demo Banner */}
      {trackerStatus !== 'active' && !isZenActive && (
        <div className="bg-zinc-900/70 border-b border-zinc-800 px-4 py-2">
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-zinc-300">
              <CameraOff className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                {trackerStatus === 'loading'
                  ? 'Initializing MediaPipe HandLandmarker (60 FPS)...'
                  : trackerError
                    ? `Keystroke-Only Mode (${trackerError}).`
                    : 'Keystroke-Only Mode — point your webcam at the keyboard or try Demo CV Mode without a camera.'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  startCamera();
                }}
                disabled={trackerStatus === 'loading'}
                className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold flex items-center gap-1.5 transition"
              >
                <Camera className="w-3.5 h-3.5" />
                Enable Webcam CV
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setShowPip(true);
                  startDemoMode();
                }}
                className="px-3 py-1 rounded-lg bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/40 text-purple-200 font-semibold flex items-center gap-1.5 transition"
              >
                <Sparkles className="w-3.5 h-3.5 text-purple-300" />
                Try CV Demo Mode
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setShowCalibModal(true);
                }}
                className="px-3 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 flex items-center gap-1.5"
              >
                <Crosshair className="w-3.5 h-3.5 text-cyan-400" />
                Calibrate Corners
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-3 flex flex-col justify-between gap-3">
        {/* Mode Bar & Vision Controls */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 transition-opacity duration-300 ${
            isZenActive ? 'opacity-15 hover:opacity-100' : 'opacity-100'
          }`}
        >
          {/* Drill Modes */}
          <div className="flex flex-wrap items-center gap-1 bg-zinc-900 border border-zinc-800 p-1 rounded-xl text-xs">
            {(
              [
                { id: '15s', label: '15s' },
                { id: '30s', label: '30s' },
                { id: '60s', label: '60s' },
                { id: '50w', label: '50 words' },
                { id: 'weakness', label: 'AI Weakness Drill' },
                { id: 'code_ts', label: 'Code: TS/Rust' },
                { id: 'code_py', label: 'Code: Python' },
                { id: 'custom', label: 'Custom Text' },
              ] as { id: DrillMode; label: string }[]
            ).map((m) => (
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
                className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1 ${
                  mode === m.id
                    ? 'bg-zinc-800 text-emerald-400 shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {m.id === 'weakness' && <Sparkles className="w-3 h-3 text-cyan-400" />}
                {(m.id === 'code_ts' || m.id === 'code_py') && (
                  <FileCode2 className="w-3 h-3 text-purple-400" />
                )}
                {m.label}
              </button>
            ))}
          </div>

          {/* Modifiers, Shadow Pacer, Zen Mode & Calibration */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {isWordMode && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    toggleDrillOption('includePunctuation');
                  }}
                  className={`px-2.5 py-1.5 rounded-xl border font-medium flex items-center gap-1 ${
                    persisted.drillOptions.includePunctuation
                      ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Type className="w-3 h-3" />
                  Punctuation
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    toggleDrillOption('includeNumbers');
                  }}
                  className={`px-2.5 py-1.5 rounded-xl border font-medium flex items-center gap-1 ${
                    persisted.drillOptions.includeNumbers
                      ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Hash className="w-3 h-3" />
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
                className={`px-2.5 py-1.5 rounded-xl border font-medium ${
                  persisted.drillOptions.autoIndentCode
                    ? 'bg-purple-500/15 border-purple-500/40 text-purple-300'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Auto-Indent: {persisted.drillOptions.autoIndentCode ? 'ON' : 'OFF'}
              </button>
            )}

            <div className="flex items-center gap-1.5 bg-zinc-900 border border-zinc-800 rounded-xl px-2.5 py-1.5">
              <Gauge className="w-3.5 h-3.5 text-purple-400" />
              <span className="text-zinc-400">Pacer:</span>
              <select
                aria-label="Shadow Pacemaker WPM"
                value={pacerWpm}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  e.currentTarget.blur();
                  setPacerWpm(val);
                }}
                className="bg-transparent text-zinc-200 font-mono focus:outline-none"
              >
                <option value={0} className="bg-zinc-900">
                  Off
                </option>
                <option value={-1} className="bg-zinc-900">
                  PB ({activeUser.bestWpm || 40})
                </option>
                <option value={60} className="bg-zinc-900">
                  60 WPM
                </option>
                <option value={80} className="bg-zinc-900">
                  80 WPM
                </option>
                <option value={100} className="bg-zinc-900">
                  100 WPM
                </option>
                <option value={120} className="bg-zinc-900">
                  120 WPM
                </option>
              </select>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                setZenMode((z) => !z);
              }}
              className={`px-3 py-1.5 rounded-xl border font-medium flex items-center gap-1.5 ${
                zenMode
                  ? 'bg-purple-500/20 border-purple-500/40 text-purple-300'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {zenMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              Zen
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                setShowCalibModal(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 font-medium flex items-center gap-1.5"
            >
              <Sliders className="w-3.5 h-3.5 text-emerald-400" />
              Calibrate
            </button>
          </div>
        </div>

        {/* Active Typing Arena OR Post-Run Analytics */}
        {runStatus === 'finished' && lastSummary ? (
          <AnalyticsReport
            summary={lastSummary}
            mistakeRecords={mistakeRecords}
            keys={keys}
            homography={homography}
            fineTune={activeUser.fineTune}
            onTrainWeaknesses={() => resetTest('weakness')}
            onRestart={() => resetTest()}
          />
        ) : (
          <div className="space-y-4 my-auto">
            <TypingArena
              mode={mode}
              promptText={promptText}
              typedText={typedText}
              elapsedSec={elapsedSec}
              liveWpm={liveWpm}
              liveAccuracy={liveAccuracy}
              liveFormScore={liveFormScore}
              liveShiftScore={liveShiftScore}
              pacerCharIndex={pacerCharIndex}
              autoIndentCode={persisted.drillOptions.autoIndentCode}
              onRestart={() => resetTest()}
            />

            <div
              className={`transition-opacity duration-300 ${
                isZenActive ? 'opacity-20 hover:opacity-100' : 'opacity-100'
              }`}
            >
              <VirtualKeyboard
                keys={keys}
                nextKey={nextTargetKey}
                lastFlash={lastFlash}
                isVisionActive={trackerStatus === 'active'}
                isDemoMode={isDemoMode}
                homography={homography}
                fineTune={activeUser.fineTune}
                latestFrameRef={latestFrameRef}
                showTrails={showTrails}
                onToggleTrails={() => setShowTrails((v) => !v)}
              />
            </div>
          </div>
        )}
      </main>

      {/* Hidden Raw Video + Picture-in-Picture Live Skeleton Feed */}
      <video ref={videoRef} playsInline muted className="hidden" />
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

      {/* Modals & Notifications */}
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
        latestFrameRef={latestFrameRef}
      />

      <ProgressModal
        isOpen={showProgressModal}
        onClose={() => setShowProgressModal(false)}
        user={activeUser}
        onDeleteSession={(sessionId) =>
          setPersisted((prev) => deleteProfileSession(prev, activeUser.id, sessionId))
        }
        onResetWeaknesses={() => {
          setPersisted((prev) => resetProfileWeaknesses(prev, activeUser.id));
          showToast('success', 'Reset adaptive weakness history for active profile.');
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
          showToast('success', `Created profile "${created.name}".`);
        }}
        onRenameProfile={(name) => {
          setPersisted((prev) => renameProfile(prev, activeUser.id, name));
          showToast('success', `Renamed profile to "${name}".`);
        }}
        onDeleteProfile={() => {
          setPersisted((prev) => deleteProfile(prev, activeUser.id));
          showToast('success', `Deleted profile "${activeUser.name}".`);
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
