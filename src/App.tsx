import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { AccountModal } from './components/AccountModal';
import { AnalyticsReport } from './components/AnalyticsReport';
import { CalibrationModal } from './components/CalibrationModal';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { CompetitionsModal } from './components/CompetitionsModal';
import { CustomTextModal } from './components/CustomTextModal';
import { GlobalStatsBar } from './components/GlobalStatsBar';
import { HeaderBar } from './components/HeaderBar';
import { KeyMasteryStrip } from './components/KeyMasteryStrip';
import { LayoutEditorModal } from './components/LayoutEditorModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { ProfileModal } from './components/ProfileModal';
import { ProgressModal } from './components/ProgressModal';
import { SoundStudioModal } from './components/SoundStudioModal';
import { SupportModal } from './components/SupportModal';
import { ToastBanner, type ToastMessage } from './components/ToastBanner';
import { TypingArena } from './components/TypingArena';
import { VirtualKeyboard } from './components/VirtualKeyboard';
import { WebcamPip } from './components/WebcamPip';
import { useHandTracker } from './hooks/useHandTracker';
import { useTypingSession } from './hooks/useTypingSession';
import type {
  BookProgressEntry,
  CalibrationFineTune,
  CalibrationQuad,
  CameraOrientation,
  ContestCadence,
  CustomKeyboardLayout,
  DrillMode,
  DrillOptions,
  KeyboardGeometryPreset,
  KeyboardLayoutId,
  LanguageCode,
  LayoutEditorTab,
  PracticeCategory,
  SessionSummary,
  SoundPresetId,
  SoundSettings,
  ThemePackId,
} from './types';
import type { TelemetryBatchPayload } from './utils/antiCheat';
import {
  type CloudUser,
  type LiveStatsResponse,
  enqueuePendingBatch,
  fetchAuthMe,
  fetchBookProgressFromCloud,
  fetchCustomLayoutsFromCloud,
  fetchLiveStats,
  flushPendingBatches,
  isTestRuntime,
  sendHeartbeat,
  submitContestRun,
  submitTelemetryBatch,
  syncBookProgressToCloud,
  syncCustomLayoutToCloud,
  syncPracticeHours,
} from './utils/apiClient';
import { audioCoach } from './utils/audioCoach';
import { MAX_IMPORT_FILE_BYTES } from './utils/constants';
import { getActiveContestDescriptor } from './utils/contestEngine';
import {
  CODE_MODES,
  type CodeDrillMode,
  getCategoryForDrillMode,
  isCodeDrillMode,
} from './utils/drillGenerator';
import { computeHomography } from './utils/homography';
import { APITUBE_LANGUAGES, getWordsForLanguage } from './utils/languageWords';
import { OPEN_SOURCE_BOOKS, getBookChapter } from './utils/openSourceBooks';
import {
  computeLayoutCoverageForLanguage,
  getHomeRowCenters,
  getKeyboardLayoutData,
} from './utils/qwertyLayout';
import { LANGUAGE_DEFAULT_LAYOUT } from './utils/regionalLayouts';
import { loadCustomSoundBlob } from './utils/soundStorage';
import {
  DEFAULT_SOUND_SETTINGS,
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
import { THEME_PACKS, getThemePack } from './utils/themePacks';
import { downloadJsonFile } from './utils/uiHelpers';

const WORD_MODES: { id: DrillMode; label: string }[] = [
  { id: '15s', label: '15s' },
  { id: '30s', label: '30s' },
  { id: '60s', label: '60s' },
  { id: '50w', label: '50 words' },
  { id: 'weakness', label: 'Weakness drill' },
];

const PRACTICE_CATEGORIES: { id: PracticeCategory; label: string }[] = [
  { id: 'words', label: 'Words' },
  { id: 'themes', label: 'Themes' },
  { id: 'code', label: 'Code' },
  { id: 'books', label: 'Books' },
  { id: 'contest', label: 'Compete' },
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
  const [showSoundModal, setShowSoundModal] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [showLeaderboardModal, setShowLeaderboardModal] = useState(false);
  const [showCompetitionsModal, setShowCompetitionsModal] = useState(false);
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [liveStats, setLiveStats] = useState<LiveStatsResponse | null>(null);
  const [layoutModalTab, setLayoutModalTab] = useState<LayoutEditorTab | null>(null);
  const showLayoutModal = layoutModalTab !== null;
  const [showPip, setShowPip] = useState(true);
  const [showTrails, setShowTrails] = useState(true);
  const [zenMode, setZenMode] = useState(false);
  const [pacerWpm, setPacerWpm] = useState<number>(0);
  const [lastWordMode, setLastWordMode] = useState<DrillMode>('30s');
  const [lastCodeMode, setLastCodeMode] = useState<CodeDrillMode>('code_ts');
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const soundSettings = persisted.soundSettings ?? DEFAULT_SOUND_SETTINGS;
  const updateSoundSettings = useCallback((next: SoundSettings) => {
    setPersisted((prev) => ({ ...prev, soundSettings: next }));
  }, []);

  useEffect(() => {
    const soundId = soundSettings.customSoundId;
    if (!soundId) return;
    let active = true;
    void loadCustomSoundBlob(soundId).then((stored) => {
      if (active && stored) {
        void audioCoach.loadCustomAudioBlob(stored.blob);
      }
    });
    return () => {
      active = false;
    };
  }, [soundSettings.customSoundId]);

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
    notifyDemoKeystroke,
  } = useHandTracker({
    orientationRef,
    homeCentersRef,
    quadRef,
  });

  const isModalOpen =
    showCalibModal ||
    showProgressModal ||
    showCustomModal ||
    showProfileModal ||
    showSoundModal ||
    showCommandPalette ||
    showSupportModal ||
    showAccountModal ||
    showLeaderboardModal ||
    showCompetitionsModal ||
    showLayoutModal;

  // Global Escape handler while any modal is open
  useEffect(() => {
    if (!isModalOpen) return;
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowCalibModal(false);
        setShowProgressModal(false);
        setShowCustomModal(false);
        setShowProfileModal(false);
        setShowSoundModal(false);
        setShowCommandPalette(false);
        setShowSupportModal(false);
        setShowAccountModal(false);
        setShowLeaderboardModal(false);
        setShowCompetitionsModal(false);
        setLayoutModalTab(null);
      }
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [isModalOpen]);

  // Background cloud session restore, presence heartbeat & live global stats polling
  useEffect(() => {
    if (isTestRuntime()) return;
    let active = true;
    const syncLive = async () => {
      await sendHeartbeat();
      const [meRes, statsRes] = await Promise.all([fetchAuthMe(), fetchLiveStats()]);
      if (!active) return;
      if (meRes.ok) {
        setCloudUser(meRes.data.user);
        if (meRes.data.user) {
          void flushPendingBatches();
        }
      }
      if (statsRes.ok) {
        setLiveStats(statsRes.data);
      }
    };
    void syncLive();
    const timer = window.setInterval(() => {
      void sendHeartbeat();
      void fetchLiveStats().then((r) => {
        if (active && r.ok) setLiveStats(r.data);
      });
    }, 20_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  // Pull & merge synced book progress and custom layouts when signed in
  useEffect(() => {
    const userId = cloudUser?.id;
    if (!userId || isTestRuntime()) return;
    let active = true;
    void Promise.all([fetchBookProgressFromCloud(), fetchCustomLayoutsFromCloud()]).then(
      ([bookRes, layoutRes]) => {
        if (!active) return;
        const cloudBooks = bookRes.ok ? bookRes.data.progress : null;
        const cloudLayouts = layoutRes.ok ? layoutRes.data.layouts : null;
        if (!cloudBooks && (!cloudLayouts || cloudLayouts.length === 0)) return;

        setPersisted((prev) => {
          const nextLayouts = [...(prev.customLayouts ?? [])];
          if (cloudLayouts) {
            const seenIds = new Set(nextLayouts.map((l) => l.id));
            for (const cl of cloudLayouts) {
              if (cl && typeof cl.id === 'string' && !seenIds.has(cl.id)) {
                nextLayouts.push(cl);
                seenIds.add(cl.id);
              }
            }
          }

          const nextUsers = cloudBooks
            ? prev.users.map((u) => {
                if (u.id !== prev.activeUserId) return u;
                const merged: Record<string, BookProgressEntry> = { ...(u.bookProgress ?? {}) };
                for (const [bookId, remoteEntry] of Object.entries(cloudBooks)) {
                  const localEntry = merged[bookId];
                  if (!localEntry || remoteEntry.updatedAt > localEntry.updatedAt) {
                    merged[bookId] = remoteEntry;
                  }
                }
                return { ...u, bookProgress: merged };
              })
            : prev.users;

          return {
            ...prev,
            customLayouts: nextLayouts,
            users: nextUsers,
          };
        });
      }
    );
    return () => {
      active = false;
    };
  }, [cloudUser?.id]);

  // Global Ctrl/Cmd + K shortcut for Obsidian-style command palette
  useEffect(() => {
    const onPaletteShortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette((v) => !v);
      }
    };
    window.addEventListener('keydown', onPaletteShortcut);
    return () => window.removeEventListener('keydown', onPaletteShortcut);
  }, []);

  const handleSessionComplete = useCallback(
    (
      summary: SessionSummary,
      practicedSec: number,
      updatedWeakChars: Record<string, number>,
      updatedWeakBigrams: Record<string, number>,
      telemetryBatch?: TelemetryBatchPayload
    ) => {
      let updatedBookEntry: BookProgressEntry | null = null;
      if (summary.bookId !== undefined) {
        const chapterIdx = summary.bookChapterIndex ?? 0;
        const existing: BookProgressEntry = activeUser.bookProgress?.[summary.bookId] ?? {
          chapterIndex: chapterIdx,
          completedChapters: [],
          lastTypedChars: 0,
          updatedAt: Date.now(),
        };
        const completed = existing.completedChapters.includes(chapterIdx)
          ? existing.completedChapters
          : [...existing.completedChapters, chapterIdx];
        updatedBookEntry = {
          chapterIndex: chapterIdx,
          completedChapters: completed,
          lastTypedChars: summary.totalKeystrokes,
          updatedAt: Date.now(),
        };
      }

      setPersisted((prev) => ({
        ...prev,
        users: prev.users.map((u) => {
          if (u.id !== prev.activeUserId) return u;
          let nextBookProgress = u.bookProgress ?? {};
          if (summary.bookId !== undefined && updatedBookEntry) {
            nextBookProgress = {
              ...nextBookProgress,
              [summary.bookId]: updatedBookEntry,
            };
          }
          return {
            ...u,
            cumulativeSeconds: u.cumulativeSeconds + practicedSec,
            verifiedKeystrokes:
              (u.verifiedKeystrokes ?? 0) + (summary.verifiedKeystrokesDelta ?? 0),
            bestWpm: Math.max(u.bestWpm, summary.netWpm),
            sessions: [...u.sessions, summary],
            weakChars: updatedWeakChars,
            weakBigrams: updatedWeakBigrams,
            bookProgress: nextBookProgress,
          };
        }),
      }));

      if (!isTestRuntime() && cloudUser) {
        if (summary.bookId && updatedBookEntry) {
          void syncBookProgressToCloud(summary.bookId, updatedBookEntry);
        }
        if (summary.contestId && telemetryBatch) {
          void submitContestRun(summary.contestId, {
            telemetry: telemetryBatch,
            netWpm: summary.netWpm,
            accuracyPct: summary.accuracyPct,
            formCompliancePct: summary.formCompliancePct,
            cadence: summary.contestCadence,
          }).then((res) => {
            if (res.ok && res.data.accepted) {
              showToast(
                'success',
                `Contest ranked: ${res.data.score} pts (Rating ${res.data.newEloRating} ${res.data.ratingTier})`
              );
              void fetchAuthMe().then((me) => {
                if (me.ok) setCloudUser(me.data.user);
              });
              void fetchLiveStats().then((r) => {
                if (r.ok) setLiveStats(r.data);
              });
            }
          });
        } else if (telemetryBatch && summary.antiCheat?.eligibleForGlobalLeaderboard) {
          void submitTelemetryBatch(telemetryBatch, summary.layout).then((res) => {
            if (!res.ok && (res.status === 0 || res.status >= 500)) {
              enqueuePendingBatch(telemetryBatch, summary.layout);
              return;
            }
            if (res.ok && res.data.accepted) {
              void fetchAuthMe().then((me) => {
                if (me.ok) setCloudUser(me.data.user);
              });
              void fetchLiveStats().then((r) => {
                if (r.ok) setLiveStats(r.data);
              });
            }
          });
        } else if (practicedSec > 0) {
          void syncPracticeHours(practicedSec).then(() => {
            void fetchLiveStats().then((r) => {
              if (r.ok) setLiveStats(r.data);
            });
          });
        }
      }
    },
    [activeUser.bookProgress, cloudUser, showToast]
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
    soundSettings,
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
    downloadJsonFile(
      `kinetictype-cv-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(persisted, null, 2)
    );
    showToast('success', 'Exported JSON backup');
  };

  const handleImportBackup = (file: File) => {
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      showToast('error', 'Backup file exceeds the 2 MB import limit');
      return;
    }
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
  const activeCategory = getCategoryForDrillMode(mode);
  const isCodeMode = isCodeDrillMode(mode);
  const activeLanguage = persisted.drillOptions.language ?? 'en';
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const activeThemeId = persisted.drillOptions.themeId ?? 'systems';
  const activeContestCadence = persisted.drillOptions.contestCadence ?? 'daily';
  const activeBookInfo = useMemo(
    () =>
      getBookChapter(
        persisted.drillOptions.bookId ?? 'alice',
        persisted.drillOptions.bookChapterIndex ?? 0
      ),
    [persisted.drillOptions.bookChapterIndex, persisted.drillOptions.bookId]
  );

  const selectDrillMode = (nextMode: DrillMode) => {
    if (getCategoryForDrillMode(nextMode) === 'words') {
      setLastWordMode(nextMode);
    } else if (isCodeDrillMode(nextMode)) {
      setLastCodeMode(nextMode);
    }
    if (nextMode === 'custom') {
      setShowCustomModal(true);
    }
    resetTest(nextMode);
  };

  const selectThemePack = (themeId: ThemePackId) => {
    const nextOpts: DrillOptions = { ...persisted.drillOptions, themeId };
    setPersisted((prev) => ({ ...prev, drillOptions: nextOpts }));
    resetTest('theme', nextOpts);
  };

  const selectBookOrChapter = (bookId: string, chapterIndex: number) => {
    const nextOpts: DrillOptions = {
      ...persisted.drillOptions,
      bookId,
      bookChapterIndex: chapterIndex,
    };
    setPersisted((prev) => ({ ...prev, drillOptions: nextOpts }));
    resetTest('book', nextOpts);
  };

  const selectContest = (cadence: ContestCadence, languageOverride?: LanguageCode) => {
    const lang = languageOverride ?? activeLanguage;
    const nextOpts: DrillOptions = {
      ...persisted.drillOptions,
      language: lang,
      contestCadence: cadence,
    };
    setPersisted((prev) => ({ ...prev, drillOptions: nextOpts }));
    resetTest('contest', nextOpts);
  };

  const contextLabel = useMemo(() => {
    if (mode === 'book') {
      return `${activeBookInfo.book.title} · ${activeBookInfo.chapter.title}`;
    }
    if (mode === 'theme') {
      return `Theme · ${getThemePack(activeThemeId).name}`;
    }
    if (mode === 'contest') {
      const c = getActiveContestDescriptor(activeContestCadence, activeLanguage);
      return `${c.division} · ${c.title} (${c.periodKey} · ${c.language.toUpperCase()})`;
    }
    if (isCodeMode) {
      const codeName = CODE_MODES.find((c) => c.id === mode)?.label ?? 'Code';
      return `${codeName} snippet`;
    }
    return null;
  }, [activeBookInfo, activeContestCadence, activeLanguage, activeThemeId, isCodeMode, mode]);

  const completedChaptersForBook =
    activeUser.bookProgress?.[activeBookInfo.book.id]?.completedChapters ?? [];
  const localVerifiedKeys = persisted.users.reduce(
    (acc, u) => acc + (u.verifiedKeystrokes ?? 0),
    0
  );
  const localAllUsersSeconds = persisted.users.reduce((acc, u) => acc + u.cumulativeSeconds, 0);

  return (
    <div className="min-h-dvh bg-canvas text-ink flex flex-col">
      <HeaderBar
        isZenActive={isZenActive}
        users={persisted.users}
        activeUser={activeUser}
        customLayouts={persisted.customLayouts ?? []}
        liveRunSec={liveRunSec}
        soundSettings={soundSettings}
        cloudUser={cloudUser}
        onChangeLayout={(layout) => updateActiveUser({ layout })}
        onOpenLayoutEditor={() => setLayoutModalTab('visual')}
        onOpenImportLayout={() => setLayoutModalTab('import')}
        onSelectUser={(activeUserId) => {
          setPersisted((prev) => ({ ...prev, activeUserId }));
        }}
        onOpenProfileModal={() => setShowProfileModal(true)}
        onOpenProgress={() => setShowProgressModal(true)}
        onOpenSoundStudio={() => setShowSoundModal(true)}
        onOpenCommandPalette={() => setShowCommandPalette(true)}
        onOpenCompetitions={() => setShowCompetitionsModal(true)}
        onOpenLeaderboard={() => setShowLeaderboardModal(true)}
        onOpenAccount={() => setShowAccountModal(true)}
        onOpenSupport={() => setShowSupportModal(true)}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
      />

      {/* Camera setup strip */}
      {trackerStatus !== 'active' && !isZenActive && (
        <div className="bg-surface border-b border-hairline px-4 sm:px-6 py-3">
          <div className="max-w-[960px] mx-auto flex flex-wrap items-center justify-between gap-4">
            {trackerStatus === 'loading' ? (
              <p className="text-sm text-mute flex items-center gap-2 max-w-[65ch]">
                <Loader2
                  className={`w-4 h-4 ${prefersReducedMotion ? '' : 'animate-spin'} text-accent shrink-0`}
                />
                <span>Loading hand-tracking model</span>
              </p>
            ) : trackerError ? (
              <p className="text-sm text-danger bg-danger-soft border border-danger-border rounded-lg px-3 py-1.5 flex items-center gap-2 max-w-[65ch]">
                <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>Keyboard-only mode: {trackerError}</span>
              </p>
            ) : (
              <p className="text-sm text-mute max-w-[65ch]">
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
                className="btn-primary"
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
                className="btn-secondary"
              >
                Simulate hands
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main content area */}
      <main className="flex-1 max-w-[960px] w-full mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
        {/* 2-tier Obsidian + Keybr practice controls */}
        <div
          className={`space-y-3 kt-zen-fade ${
            isZenActive ? 'opacity-20 hover:opacity-100' : 'opacity-100'
          }`}
        >
          {/* Tier 1: Practice categories + global utilities */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1">
              {PRACTICE_CATEGORIES.map((cat) => {
                const active = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      if (cat.id === 'words') {
                        selectDrillMode(activeCategory === 'words' ? mode : lastWordMode);
                      } else if (cat.id === 'themes') {
                        resetTest('theme');
                      } else if (cat.id === 'code') {
                        selectDrillMode(isCodeMode ? mode : lastCodeMode);
                      } else if (cat.id === 'books') {
                        resetTest('book');
                      } else if (cat.id === 'contest') {
                        resetTest('contest');
                      } else {
                        selectDrillMode('custom');
                      }
                    }}
                    className={active ? 'btn-tab-active px-3' : 'btn-tab px-3'}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-sm">
              <select
                aria-label="Shadow Pacemaker WPM"
                value={pacerWpm}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  e.currentTarget.blur();
                  setPacerWpm(val);
                }}
                className="field tabular-nums"
              >
                <option value={0} className="bg-surface">
                  Pacer: off
                </option>
                <option value={-1} className="bg-surface">
                  Pacer: PB ({activeUser.bestWpm || 40})
                </option>
                <option value={60} className="bg-surface">
                  Pacer: 60 WPM
                </option>
                <option value={80} className="bg-surface">
                  Pacer: 80 WPM
                </option>
                <option value={100} className="bg-surface">
                  Pacer: 100 WPM
                </option>
                <option value={120} className="bg-surface">
                  Pacer: 120 WPM
                </option>
              </select>

              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setZenMode((z) => !z);
                }}
                className={zenMode ? 'btn-toggle-active' : 'btn-toggle'}
              >
                Zen
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setShowCalibModal(true);
                }}
                className="btn-secondary px-3"
              >
                Calibrate
              </button>
            </div>
          </div>

          {/* Tier 2: Sub-controls for the selected category */}
          {activeCategory !== 'custom' && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              {activeCategory === 'words' && (
                <>
                  <div className="flex flex-wrap items-center gap-1">
                    {WORD_MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          selectDrillMode(m.id);
                        }}
                        className={mode === m.id ? 'btn-toggle-active' : 'btn-toggle'}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Word language"
                      value={activeLanguage}
                      onChange={(e) => {
                        const lang = e.target.value as LanguageCode;
                        e.currentTarget.blur();
                        handleChangeLanguage(lang);
                      }}
                      className="field h-10 py-1.5 max-w-[215px] truncate"
                    >
                      {APITUBE_LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.code} className="bg-surface">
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
                      className={
                        persisted.drillOptions.includePunctuation
                          ? 'btn-toggle-active'
                          : 'btn-toggle'
                      }
                    >
                      Punctuation
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        toggleDrillOption('includeNumbers');
                      }}
                      className={
                        persisted.drillOptions.includeNumbers ? 'btn-toggle-active' : 'btn-toggle'
                      }
                    >
                      Numbers
                    </button>
                  </div>
                </>
              )}

              {activeCategory === 'themes' && (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Theme pack"
                      value={activeThemeId}
                      onChange={(e) => {
                        e.currentTarget.blur();
                        selectThemePack(e.target.value as ThemePackId);
                      }}
                      className="field"
                    >
                      {THEME_PACKS.map((tp) => (
                        <option key={tp.id} value={tp.id} className="bg-surface">
                          {tp.name}
                        </option>
                      ))}
                    </select>
                    <span className="text-xs text-mute hidden sm:inline">
                      {getThemePack(activeThemeId).description}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        toggleDrillOption('includePunctuation');
                      }}
                      className={
                        persisted.drillOptions.includePunctuation
                          ? 'btn-toggle-active'
                          : 'btn-toggle'
                      }
                    >
                      Punctuation
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        toggleDrillOption('includeNumbers');
                      }}
                      className={
                        persisted.drillOptions.includeNumbers ? 'btn-toggle-active' : 'btn-toggle'
                      }
                    >
                      Numbers
                    </button>
                  </div>
                </>
              )}

              {activeCategory === 'code' && (
                <>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {CODE_MODES.map((cm) => (
                      <button
                        key={cm.id}
                        type="button"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          selectDrillMode(cm.id);
                        }}
                        className={mode === cm.id ? 'btn-toggle-active' : 'btn-toggle'}
                      >
                        {cm.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      toggleDrillOption('autoIndentCode');
                    }}
                    className={
                      persisted.drillOptions.autoIndentCode ? 'btn-toggle-active' : 'btn-toggle'
                    }
                  >
                    Auto-indent
                  </button>
                </>
              )}

              {activeCategory === 'books' && (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Open-source book"
                      value={activeBookInfo.book.id}
                      onChange={(e) => {
                        e.currentTarget.blur();
                        const savedIdx =
                          activeUser.bookProgress?.[e.target.value]?.chapterIndex ?? 0;
                        selectBookOrChapter(e.target.value, savedIdx);
                      }}
                      className="field max-w-[260px]"
                    >
                      {OPEN_SOURCE_BOOKS.map((b) => (
                        <option key={b.id} value={b.id} className="bg-surface">
                          {b.title} · {b.author} ({b.language.toUpperCase()})
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Book chapter"
                      value={activeBookInfo.chapterIndex}
                      onChange={(e) => {
                        e.currentTarget.blur();
                        selectBookOrChapter(activeBookInfo.book.id, Number(e.target.value));
                      }}
                      className="field max-w-[260px]"
                    >
                      {activeBookInfo.book.chapters.map((ch, idx) => (
                        <option key={ch.title} value={idx} className="bg-surface">
                          {completedChaptersForBook.includes(idx) ? `✓ ${ch.title}` : ch.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <span className="text-xs text-mute tabular-nums">
                    {completedChaptersForBook.length}/{activeBookInfo.book.chapters.length} chapters
                    completed
                  </span>
                </>
              )}

              {activeCategory === 'contest' && (
                <>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        ['daily', 'Daily · Div. 3'],
                        ['weekly', 'Weekly · Div. 2'],
                        ['monthly', 'Monthly · Div. 1'],
                      ] as const
                    ).map(([cad, label]) => (
                      <button
                        key={cad}
                        type="button"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          selectContest(cad);
                        }}
                        className={
                          activeContestCadence === cad ? 'btn-toggle-active' : 'btn-toggle'
                        }
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Word language"
                      value={activeLanguage}
                      onChange={(e) => {
                        const lang = e.target.value as LanguageCode;
                        e.currentTarget.blur();
                        handleChangeLanguage(lang);
                      }}
                      className="field h-10 py-1.5 max-w-[190px] truncate"
                    >
                      {APITUBE_LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.code} className="bg-surface">
                          {lang.name} ({lang.code})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setShowCompetitionsModal(true);
                      }}
                      className="btn-secondary"
                    >
                      Standings &amp; rules
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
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
            onTrainWeaknesses={() => selectDrillMode('weakness')}
            onRestart={() => resetTest()}
          />
        ) : (
          <div className="flex flex-col gap-5">
            <KeyMasteryStrip
              keys={keys}
              weakChars={activeUser.weakChars}
              sessionsCount={activeUser.sessions.length}
              isZenActive={isZenActive}
              onPracticeWeakness={() => selectDrillMode('weakness')}
            />

            <TypingArena
              mode={mode}
              language={activeLanguage}
              contextLabel={contextLabel}
              isCameraVerified={trackerStatus === 'active' && !isDemoMode}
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
              className={`kt-zen-fade ${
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
                onOpenImportLayout={() => setLayoutModalTab('import')}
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
              onStopTracker={stopCamera}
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

      <GlobalStatsBar
        liveStats={liveStats}
        cloudUser={cloudUser}
        localVerifiedKeys={localVerifiedKeys}
        localUserSeconds={activeUser.cumulativeSeconds + liveRunSec}
        localAllUsersSeconds={localAllUsersSeconds + liveRunSec}
        isZenActive={isZenActive}
        onOpenLeaderboard={() => setShowLeaderboardModal(true)}
        onOpenCompetitions={() => setShowCompetitionsModal(true)}
        onOpenAccount={() => setShowAccountModal(true)}
      />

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

      {layoutModalTab !== null && (
        <LayoutEditorModal
          isOpen={true}
          initialTab={layoutModalTab}
          onClose={() => setLayoutModalTab(null)}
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
            if (cloudUser && !isTestRuntime()) {
              void syncCustomLayoutToCloud(saved);
            }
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

      <SoundStudioModal
        isOpen={showSoundModal}
        onClose={() => setShowSoundModal(false)}
        settings={soundSettings}
        onChangeSettings={updateSoundSettings}
      />

      <CommandPaletteModal
        isOpen={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        onSelectDrillMode={selectDrillMode}
        onSelectTheme={selectThemePack}
        onSelectBook={(bookId) => {
          const savedIdx = activeUser.bookProgress?.[bookId]?.chapterIndex ?? 0;
          selectBookOrChapter(bookId, savedIdx);
        }}
        onSelectContest={(cadence) => selectContest(cadence)}
        onSelectSoundPreset={(preset: Exclude<SoundPresetId, 'custom'>) => {
          const next: SoundSettings = {
            ...soundSettings,
            preset,
            mode: soundSettings.mode === 'muted' ? 'all' : soundSettings.mode,
          };
          updateSoundSettings(next);
          audioCoach.playKeystroke(next, 'KeyF', true);
          showToast('success', `Switch sound: ${preset}`);
        }}
        onOpenSoundStudio={() => setShowSoundModal(true)}
        onOpenLayoutStudio={() => setLayoutModalTab('visual')}
        onOpenImportLayout={() => setLayoutModalTab('import')}
        onOpenCalibration={() => setShowCalibModal(true)}
        onOpenHistory={() => setShowProgressModal(true)}
        onOpenProfiles={() => setShowProfileModal(true)}
        onOpenCompetitions={() => setShowCompetitionsModal(true)}
        onOpenLeaderboard={() => setShowLeaderboardModal(true)}
        onOpenAccount={() => setShowAccountModal(true)}
        onOpenSupport={() => setShowSupportModal(true)}
        onToggleZen={() => setZenMode((z) => !z)}
      />

      <AccountModal
        isOpen={showAccountModal}
        onClose={() => setShowAccountModal(false)}
        cloudUser={cloudUser}
        onAuthChanged={(user) => {
          setCloudUser(user);
          if (!isTestRuntime()) {
            if (user) void flushPendingBatches();
            void fetchLiveStats().then((r) => {
              if (r.ok) setLiveStats(r.data);
            });
          }
        }}
      />

      <LeaderboardModal
        isOpen={showLeaderboardModal}
        onClose={() => setShowLeaderboardModal(false)}
        cloudUser={cloudUser}
        liveStats={liveStats}
        localVerifiedKeys={localVerifiedKeys}
      />

      <CompetitionsModal
        isOpen={showCompetitionsModal}
        onClose={() => setShowCompetitionsModal(false)}
        language={activeLanguage}
        activeCadence={activeContestCadence}
        onChangeLanguage={handleChangeLanguage}
        onEnterContest={(cadence, lang) => selectContest(cadence, lang)}
      />

      <SupportModal isOpen={showSupportModal} onClose={() => setShowSupportModal(false)} />

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

export default App;
