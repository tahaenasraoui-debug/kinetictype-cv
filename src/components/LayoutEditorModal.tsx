import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CalibrationFineTune,
  CalibrationQuad,
  CameraOrientation,
  CustomKeyDef,
  CustomKeyboardLayout,
  CustomLayoutSource,
  FingerId,
  HandLandmarkFrame,
  KeyDef,
  KeyboardLayoutId,
  LayoutEditorTab,
  LayoutScale,
  Point2D,
} from '../types';
import {
  SPLIT_PRESET_LAYOUTS,
  type SplitPresetId,
  assignFingersByGeometry,
  cloneCustomKeys,
  detectSplitGapCenter,
  getEditorTemplateKeys,
  normalizeCustomKeys,
  standardKeysToCustomKeys,
} from '../utils/customLayouts';
import { MAX_IMPORT_FILE_BYTES } from '../utils/constants';
import { computeHomography } from '../utils/homography';
import { detectKeycapsFromGrayscale, rectifySourceToGrayscale } from '../utils/keyboardScanner';
import {
  IMPORT_SAMPLES,
  exportCustomLayoutJson,
  importKeyboardLayout,
  normalizeImportUrl,
} from '../utils/layoutImporters';
import { ALL_FINGERS, FINGER_COLORS } from '../utils/qwertyLayout';
import { projectFingertips } from '../utils/sensorFusion';
import { DEFAULT_QUAD, cloneQuad } from '../utils/storage';
import {
  computeKeyboardSvgHeight,
  downloadJsonFile,
  drawOrientedVideoFrame,
} from '../utils/uiHelpers';

export interface LayoutEditorModalProps {
  isOpen: boolean;
  initialTab?: LayoutEditorTab;
  onClose: () => void;
  activeLayoutId: KeyboardLayoutId;
  activeKeys: KeyDef[];
  activeScale: LayoutScale;
  customLayouts: CustomKeyboardLayout[];
  onSaveLayout: (layout: CustomKeyboardLayout) => void;
  onDeleteLayout: (layoutId: string) => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  trackerStatus: string;
  orientation: CameraOrientation;
  quad: CalibrationQuad;
  fineTune: CalibrationFineTune;
  latestFrameRef: React.RefObject<HandLandmarkFrame | null>;
}

const CHAR_ESCAPE_MAP: Record<string, string[]> = {
  ',': [','],
  ' ': [' '],
  space: [' '],
  tab: ['\t'],
  enter: ['\n'],
};

function formatCharsInput(chars: string[]): string {
  if (chars.length === 1 && chars[0] === ' ') return 'space';
  if (chars.length === 1 && chars[0] === '\n') return 'enter';
  if (chars.length === 1 && chars[0] === '\t') return 'tab';
  if (chars.length === 2 && chars[0] === ',') return `,${chars[1]}`;
  return chars.join(',');
}

function parseCharsInput(raw: string): string[] {
  const lower = raw.trim().toLowerCase();
  if (!raw) return [];
  if (CHAR_ESCAPE_MAP[lower]) return CHAR_ESCAPE_MAP[lower];
  if (raw === ',') return [','];
  if (raw === ',<') return [',', '<'];
  return raw
    .split(',')
    .map((part) => (part === '' ? '' : part))
    .filter((p) => p.length > 0);
}

function keyEventToDef(e: KeyboardEvent): {
  code: string;
  label: string;
  chars: string[];
} {
  if (e.key === ' ') return { code: 'Space', label: 'Space', chars: [' '] };
  if (e.key === 'Enter') return { code: 'Enter', label: 'Enter', chars: ['\n'] };
  if (e.key === 'Tab') return { code: 'Tab', label: 'Tab', chars: ['\t'] };
  if (e.key === 'Backspace') return { code: 'Backspace', label: 'Bksp', chars: [] };
  if (e.key === 'Escape') return { code: 'Escape', label: 'Esc', chars: [] };
  if (e.key === 'Shift') return { code: e.code, label: 'Shift', chars: [] };
  if (e.key === 'Control') return { code: e.code, label: 'Ctrl', chars: [] };
  if (e.key === 'Alt') return { code: e.code, label: 'Alt', chars: [] };
  if (e.key === 'Meta') return { code: e.code, label: 'Gui', chars: [] };

  if (e.key.length === 1) {
    const up = e.key.toUpperCase();
    const lo = e.key.toLowerCase();
    const chars = up !== lo ? [lo, up] : [e.key];
    return {
      code: e.code || `Char_${e.key.charCodeAt(0)}`,
      label: up,
      chars,
    };
  }

  return {
    code: e.code,
    label: e.code.slice(0, 5),
    chars: [],
  };
}

interface MiniLayoutPreviewProps {
  keys: CustomKeyDef[];
  ariaLabel: string;
}

const MiniLayoutPreview: React.FC<MiniLayoutPreviewProps> = ({ keys, ariaLabel }) => {
  const { keys: normKeys, scale } = useMemo(() => normalizeCustomKeys(keys), [keys]);
  const svgW = 720;
  const svgH = computeKeyboardSvgHeight(scale, svgW, 160, 340);

  return (
    <svg
      viewBox={`0 0 ${svgW} ${svgH}`}
      className="w-full h-auto max-h-56 block select-none"
      role="img"
      aria-label={ariaLabel}
    >
      {normKeys.map((k, idx) => {
        const x = k.x * svgW + 2;
        const y = k.y * svgH + 2;
        const w = Math.max(6, k.w * svgW - 4);
        const h = Math.max(6, k.h * svgH - 4);
        const cx = x + w / 2;
        const cy = y + h / 2;
        return (
          <g
            key={k.id ?? `${k.code}_${idx}`}
            transform={k.rotation ? `rotate(${k.rotation} ${cx} ${cy})` : undefined}
          >
            <rect
              x={x}
              y={y}
              width={w}
              height={h}
              rx={4}
              fill="#141517"
              stroke="#282b2e"
              strokeWidth={1.1}
            />
            <rect
              x={x + 4}
              y={y + h - 4}
              width={Math.max(4, w - 8)}
              height={2}
              rx={1}
              fill={FINGER_COLORS[k.finger].hex}
              opacity={0.7}
            />
            <text
              x={cx}
              y={cy + 3.5}
              textAnchor="middle"
              fill="#cdcdcd"
              fontSize={k.label.length > 3 ? '9' : '11'}
              fontFamily="JetBrains Mono, monospace"
            >
              {k.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

function buildInitialEditorDraft(
  activeLayoutId: KeyboardLayoutId,
  customLayouts: CustomKeyboardLayout[],
  activeKeys: KeyDef[],
  activeScale: LayoutScale
): {
  editingId: string | null;
  name: string;
  source: CustomLayoutSource;
  isSplit: boolean;
  keys: CustomKeyDef[];
  selectedKeyId: string | null;
} {
  const existing = customLayouts.find((l) => l.id === activeLayoutId);
  if (existing) {
    const cloned = cloneCustomKeys(existing.keys);
    return {
      editingId: existing.id,
      name: existing.name,
      source: existing.source,
      isSplit: existing.isSplit,
      keys: cloned,
      selectedKeyId: cloned[0]?.id ?? null,
    };
  }
  if (activeLayoutId in SPLIT_PRESET_LAYOUTS) {
    const preset = SPLIT_PRESET_LAYOUTS[activeLayoutId as SplitPresetId];
    const cloned = cloneCustomKeys(preset.keys);
    return {
      editingId: null,
      name: `${preset.name} custom`,
      source: 'preset',
      isSplit: preset.isSplit,
      keys: cloned,
      selectedKeyId: cloned[0]?.id ?? null,
    };
  }
  const converted = standardKeysToCustomKeys(activeKeys, activeScale);
  return {
    editingId: null,
    name: 'Custom QWERTY',
    source: 'editor',
    isSplit: false,
    keys: converted,
    selectedKeyId: converted[0]?.id ?? null,
  };
}

function readFileAsText(file: File): Promise<string> {
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    return Promise.reject(
      new Error(
        `File "${file.name}" exceeds the ${Math.round(MAX_IMPORT_FILE_BYTES / (1024 * 1024))} MB import limit.`
      )
    );
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsText(file);
  });
}

function looksLikePhysicalInfoJson(filename: string, text: string): boolean {
  if (!filename.toLowerCase().endsWith('.json')) return false;
  if (/info\.json$/i.test(filename)) return true;
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    const obj = parsed as Record<string, unknown>;
    return Boolean(obj.layouts && !Array.isArray(obj.layout) && !Array.isArray(obj.layers));
  } catch {
    return false;
  }
}

export const LayoutEditorModal: React.FC<LayoutEditorModalProps> = ({
  isOpen,
  initialTab = 'visual',
  onClose,
  activeLayoutId,
  activeKeys,
  activeScale,
  customLayouts,
  onSaveLayout,
  onDeleteLayout,
  videoRef,
  trackerStatus,
  orientation,
  quad,
  fineTune,
  latestFrameRef,
}) => {
  const [initialDraft] = useState(() =>
    buildInitialEditorDraft(activeLayoutId, customLayouts, activeKeys, activeScale)
  );
  const [activeTab, setActiveTab] = useState<LayoutEditorTab>(initialTab);
  const [editingId, setEditingId] = useState<string | null>(initialDraft.editingId);
  const [draftName, setDraftName] = useState(initialDraft.name);
  const [draftSource, setDraftSource] = useState<CustomLayoutSource>(initialDraft.source);
  const [draftSplit, setDraftSplit] = useState(initialDraft.isSplit);
  const [draftKeys, setDraftKeys] = useState<CustomKeyDef[]>(initialDraft.keys);
  const [selectedKeyId, setSelectedKeyId] = useState<string | null>(initialDraft.selectedKeyId);
  const [captureMode, setCaptureMode] = useState<'none' | 'single' | 'sequential'>('none');

  // Import tab state
  const [importRaw, setImportRaw] = useState('');
  const [importFilename, setImportFilename] = useState<string | undefined>(undefined);
  const [secondaryInfoRaw, setSecondaryInfoRaw] = useState('');
  const [secondaryInfoName, setSecondaryInfoName] = useState<string | undefined>(undefined);
  const [reverseRightOverride, setReverseRightOverride] = useState<boolean | undefined>(undefined);
  const [importLayerIndex, setImportLayerIndex] = useState(0);
  const [importNameOverride, setImportNameOverride] = useState<string | null>(null);
  const [importUrl, setImportUrl] = useState('');
  const [isFetchingUrl, setIsFetchingUrl] = useState(false);
  const [urlFetchError, setUrlFetchError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Scan tab state
  const [scanImageUrl, setScanImageUrl] = useState<string | null>(null);
  const [scanQuad, setScanQuad] = useState<CalibrationQuad>(() => cloneQuad(DEFAULT_QUAD));
  const [scanDraggingCorner, setScanDraggingCorner] = useState<keyof CalibrationQuad | null>(null);
  const [scanRowsOpt, setScanRowsOpt] = useState<'auto' | 3 | 4 | 5 | 6>('auto');
  const [scanDetectSplit, setScanDetectSplit] = useState(true);
  const [scanSensitivity, setScanSensitivity] = useState(0.6);
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const [scannedResult, setScannedResult] = useState<{
    keys: CustomKeyDef[];
    isSplit: boolean;
    detectedRows: number;
  } | null>(null);
  const [recordingTaps, setRecordingTaps] = useState(false);
  const [tappedKeys, setTappedKeys] = useState<CustomKeyDef[]>([]);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragStateRef = useRef<{
    id: string;
    startU: Point2D;
    keyOrigX: number;
    keyOrigY: number;
  } | null>(null);
  const scanContainerRef = useRef<HTMLDivElement | null>(null);
  const scanImgRef = useRef<HTMLImageElement | null>(null);

  const selectedKey = useMemo(
    () => draftKeys.find((k) => k.id === selectedKeyId) ?? null,
    [draftKeys, selectedKeyId]
  );

  // SVG bounding coordinates in U units for Visual Editor canvas
  const editorBounds = useMemo(() => {
    if (draftKeys.length === 0) {
      return { minX: 0, minY: 0, spanX: 15, spanY: 5, svgW: 840, svgH: 280 };
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const k of draftKeys) {
      minX = Math.min(minX, k.x);
      maxX = Math.max(maxX, k.x + k.w);
      minY = Math.min(minY, k.y);
      maxY = Math.max(maxY, k.y + k.h);
    }
    const padX = 0.75;
    const padY = 0.75;
    const bx = minX - padX;
    const by = minY - padY;
    const spanX = Math.max(8, maxX - minX + padX * 2);
    const spanY = Math.max(4, maxY - minY + padY * 2);
    const svgW = 840;
    const svgH = Math.max(220, Math.min(460, Math.round((svgW * spanY) / spanX)));
    return { minX: bx, minY: by, spanX, spanY, svgW, svgH };
  }, [draftKeys]);

  const clientToUnitCoords = useCallback(
    (clientX: number, clientY: number): Point2D => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, y: 0 };
      const rect = svg.getBoundingClientRect();
      const relX = (clientX - rect.left) / Math.max(1, rect.width);
      const relY = (clientY - rect.top) / Math.max(1, rect.height);
      return {
        x: editorBounds.minX + relX * editorBounds.spanX,
        y: editorBounds.minY + relY * editorBounds.spanY,
      };
    },
    [editorBounds]
  );

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    const cur = clientToUnitCoords(e.clientX, e.clientY);
    const dx = cur.x - drag.startU.x;
    const dy = cur.y - drag.startU.y;
    const snappedX = Math.max(0, Number((Math.round((drag.keyOrigX + dx) * 4) / 4).toFixed(2)));
    const snappedY = Math.max(0, Number((Math.round((drag.keyOrigY + dy) * 4) / 4).toFixed(2)));
    setDraftKeys((prev) =>
      prev.map((k) =>
        k.id === drag.id ? { ...k, x: snappedX, y: snappedY, row: Math.round(snappedY) } : k
      )
    );
  };

  // Live sequential / single key capture listener
  useEffect(() => {
    if (!isOpen || activeTab !== 'visual' || captureMode === 'none') return;

    const orderedKeys = [...draftKeys].sort((a, b) =>
      Math.abs(a.y - b.y) > 0.45 ? a.y - b.y : a.x - b.x
    );

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCaptureMode('none');
        return;
      }
      if (!selectedKeyId) return;
      e.preventDefault();
      e.stopPropagation();

      const info = keyEventToDef(e);
      setDraftKeys((prev) =>
        prev.map((k) =>
          k.id === selectedKeyId
            ? {
                ...k,
                code: info.code,
                label: info.label,
                chars: info.chars,
                shiftLabel: info.chars[1],
                isHoming: info.code === 'KeyF' || info.code === 'KeyJ',
              }
            : k
        )
      );

      if (captureMode === 'single') {
        setCaptureMode('none');
      } else {
        const curIdx = orderedKeys.findIndex((k) => k.id === selectedKeyId);
        const nextKey = orderedKeys[curIdx + 1];
        if (nextKey) {
          setSelectedKeyId(nextKey.id);
        } else {
          setCaptureMode('none');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, activeTab, captureMode, selectedKeyId, draftKeys]);

  // Live fingertip tap scan listener
  useEffect(() => {
    if (!isOpen || activeTab !== 'scan' || !recordingTaps) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.repeat) return;
      const frame = latestFrameRef.current;
      const H = computeHomography(quad);
      if (!frame || !H) {
        setScanNotice('No hand tracking frame available. Enable camera or simulate hands first.');
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      const info = keyEventToDef(e);
      const projections = projectFingertips(frame, H, fineTune);
      if (projections.length === 0) return;

      // Pick fingertip with deepest downward plunge (largest z or zVelocity)
      const striker = [...projections].sort((a, b) => b.z - a.z)[0];
      const uX = Number((Math.round(Math.max(0, striker.normX) * 15 * 4) / 4).toFixed(2));
      const uY = Number((Math.round(Math.max(0, striker.normY) * 5 * 4) / 4).toFixed(2));

      setTappedKeys((prev) => {
        const filtered = prev.filter((k) => k.code !== info.code);
        const next: CustomKeyDef = {
          id: `tap_${Date.now()}_${filtered.length}`,
          code: info.code,
          label: info.label,
          shiftLabel: info.chars[1],
          chars: info.chars,
          x: uX,
          y: uY,
          w: info.code === 'Space' ? 2 : 1,
          h: 1,
          finger: striker.finger,
          row: Math.max(0, Math.round(uY)),
          isHoming: info.code === 'KeyF' || info.code === 'KeyJ',
        };
        return [...filtered, next];
      });
      setScanNotice(`Recorded [${info.label}] with ${striker.finger} at (${uX}u, ${uY}u)`);
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, activeTab, recordingTaps, latestFrameRef, quad, fineTune]);

  const parsedImportResult = useMemo(() => {
    if (!importRaw.trim()) return null;
    return importKeyboardLayout(importRaw, {
      filename: importFilename,
      secondaryInfoJson: secondaryInfoRaw || undefined,
      reverseRightHalf: reverseRightOverride,
      layerIndex: importLayerIndex,
    });
  }, [importRaw, importFilename, secondaryInfoRaw, reverseRightOverride, importLayerIndex]);

  const applyPrimaryImportText = useCallback((rawText: string, filename?: string) => {
    setImportRaw(rawText);
    setImportFilename(filename);
    setImportLayerIndex(0);
    setImportNameOverride(null);
    setUrlFetchError(null);
  }, []);

  const handleLoadFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      try {
        if (files.length === 1) {
          const f = files[0];
          const text = await readFileAsText(f);
          applyPrimaryImportText(text, f.name);
          return;
        }

        const loaded = await Promise.all(
          files.slice(0, 2).map(async (f) => ({
            name: f.name,
            text: await readFileAsText(f),
          }))
        );
        const [first, second] = loaded;
        const firstIsInfo = looksLikePhysicalInfoJson(first.name, first.text);
        const secondIsInfo = looksLikePhysicalInfoJson(second.name, second.text);

        if (firstIsInfo && !secondIsInfo) {
          setSecondaryInfoName(first.name);
          setSecondaryInfoRaw(first.text);
          applyPrimaryImportText(second.text, second.name);
        } else if (secondIsInfo && !firstIsInfo) {
          setSecondaryInfoName(second.name);
          setSecondaryInfoRaw(second.text);
          applyPrimaryImportText(first.text, first.name);
        } else {
          applyPrimaryImportText(first.text, first.name);
        }
      } catch (err) {
        setUrlFetchError(err instanceof Error ? err.message : 'Failed to load selected file.');
      }
    },
    [applyPrimaryImportText]
  );

  const handleFetchUrl = async () => {
    const normalized = normalizeImportUrl(importUrl);
    if (!normalized) {
      setUrlFetchError('Enter a valid public https:// or GitHub file URL.');
      return;
    }
    setIsFetchingUrl(true);
    setUrlFetchError(null);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch(normalized, {
        credentials: 'omit',
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const contentLen = Number(response.headers.get('content-length') ?? '0');
      if (Number.isFinite(contentLen) && contentLen > MAX_IMPORT_FILE_BYTES) {
        throw new Error('Remote layout file exceeds the 2 MB size limit.');
      }
      const text = await response.text();
      if (text.length > MAX_IMPORT_FILE_BYTES) {
        throw new Error('Remote layout file exceeds the 2 MB size limit.');
      }
      const rawBasename = new URL(normalized).pathname.split('/').pop();
      applyPrimaryImportText(text, rawBasename || 'imported_keymap');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setUrlFetchError('Request timed out after 10s.');
      } else {
        setUrlFetchError(
          err instanceof Error
            ? `Could not fetch file: ${err.message}`
            : 'Could not fetch file from URL (check CORS or raw link).'
        );
      }
    } finally {
      window.clearTimeout(timeoutId);
      setIsFetchingUrl(false);
    }
  };

  const updateSelectedKey = (patch: Partial<CustomKeyDef>) => {
    if (!selectedKeyId) return;
    setDraftKeys((prev) => prev.map((k) => (k.id === selectedKeyId ? { ...k, ...patch } : k)));
  };

  const loadDraftIntoEditor = useCallback(
    (opts: {
      id?: string | null;
      name: string;
      source?: CustomLayoutSource;
      isSplit: boolean;
      keys: CustomKeyDef[];
      switchToVisual?: boolean;
    }) => {
      setEditingId(opts.id ?? null);
      setDraftName(opts.name);
      if (opts.source !== undefined) setDraftSource(opts.source);
      setDraftSplit(opts.isSplit);
      setDraftKeys(opts.keys);
      setSelectedKeyId(opts.keys[0]?.id ?? null);
      if (opts.switchToVisual) setActiveTab('visual');
    },
    []
  );

  const handleLoadTemplate = (tpl: string) => {
    if (tpl === 'active') {
      loadDraftIntoEditor({
        name: 'Custom QWERTY',
        isSplit: false,
        keys: standardKeysToCustomKeys(activeKeys, activeScale),
      });
      return;
    }
    if (
      tpl === 'corne' ||
      tpl === 'sofle' ||
      tpl === 'ergodox' ||
      tpl === 'planck' ||
      tpl === 'blank'
    ) {
      const res = getEditorTemplateKeys(tpl);
      loadDraftIntoEditor({
        name: res.name,
        source: 'editor',
        isSplit: res.isSplit,
        keys: res.keys,
      });
    }
  };

  const handleApplySplitGap = () => {
    const gap = detectSplitGapCenter(draftKeys);
    setDraftKeys((prev) =>
      assignFingersByGeometry(
        prev.map((k) =>
          k.x + k.w / 2 > gap.splitX ? { ...k, x: Number((k.x + 1).toFixed(2)) } : k
        ),
        true
      )
    );
    setDraftSplit(true);
  };

  const handleAddKey = () => {
    const last = selectedKey ?? draftKeys[draftKeys.length - 1];
    const newId = `k_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nextX = last ? Number((last.x + last.w).toFixed(2)) : 0;
    const nextY = last ? last.y : 0;
    const newKey: CustomKeyDef = {
      id: newId,
      code: 'KeyA',
      label: 'New',
      chars: [],
      x: nextX,
      y: nextY,
      w: 1,
      h: 1,
      finger: last?.finger ?? 'L-Index',
      row: Math.round(nextY),
    };
    setDraftKeys((prev) => [...prev, newKey]);
    setSelectedKeyId(newId);
  };

  const handleDuplicateKey = () => {
    if (!selectedKey) return;
    const newId = `k_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const dup: CustomKeyDef = {
      ...selectedKey,
      id: newId,
      chars: [...selectedKey.chars],
      x: Number((selectedKey.x + selectedKey.w).toFixed(2)),
    };
    setDraftKeys((prev) => [...prev, dup]);
    setSelectedKeyId(newId);
  };

  const handleDeleteKey = () => {
    if (!selectedKeyId || draftKeys.length <= 1) return;
    const idx = draftKeys.findIndex((k) => k.id === selectedKeyId);
    const remaining = draftKeys.filter((k) => k.id !== selectedKeyId);
    setDraftKeys(remaining);
    setSelectedKeyId(remaining[Math.max(0, idx - 1)]?.id ?? null);
  };

  const handleCaptureCameraFrame = () => {
    const video = videoRef.current;
    if (!video || trackerStatus !== 'active' || !video.videoWidth) {
      setScanNotice('Enable your camera first to capture a live frame, or upload a photo.');
      return;
    }
    const cap = document.createElement('canvas');
    cap.width = video.videoWidth;
    cap.height = video.videoHeight;
    const ctx = cap.getContext('2d');
    if (!ctx) return;
    drawOrientedVideoFrame(ctx, video, cap.width, cap.height, orientation);
    setScanImageUrl(cap.toDataURL('image/png'));
    setScanNotice('Captured frame. Drag the 4 corner pins to fit your keyboard outer edges.');
  };

  const handleUploadScanPhoto = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setScanImageUrl(reader.result);
        setScanNotice(
          'Loaded image. Drag the 4 corner pins onto your keyboard bezel, then click Detect keys.'
        );
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDetectKeysFromPhoto = () => {
    const img = scanImgRef.current;
    if (!img || !scanImageUrl) {
      setScanNotice('Upload a keyboard photo or capture a camera frame first.');
      return;
    }
    const gray = rectifySourceToGrayscale(img, scanQuad, 360, 120);
    if (!gray) {
      setScanNotice('Could not rectify image corners. Try spreading the 4 pins cleanly.');
      return;
    }
    const result = detectKeycapsFromGrayscale(gray, 360, 120, {
      expectedRows: scanRowsOpt,
      sensitivity: scanSensitivity,
      detectSplit: scanDetectSplit,
    });
    setScannedResult(result);
    setScanNotice(
      `Detected ${result.keys.length} keys across ${result.detectedRows} rows${result.isSplit ? ' (split gap found)' : ''}.`
    );
  };

  const handleSaveAndUse = () => {
    if (activeTab === 'import') {
      if (
        !parsedImportResult ||
        !parsedImportResult.ok ||
        parsedImportResult.layout.keys.length === 0
      ) {
        return;
      }
      const now = Date.now();
      const chosenName = (importNameOverride ?? parsedImportResult.layout.name).trim();
      const layout: CustomKeyboardLayout = {
        id: `custom_${now}_${Math.random().toString(36).slice(2, 6)}`,
        name: chosenName || 'Imported layout',
        source: parsedImportResult.layout.source,
        isSplit: parsedImportResult.layout.isSplit,
        keys: cloneCustomKeys(parsedImportResult.layout.keys),
        createdAt: now,
        updatedAt: now,
      };
      onSaveLayout(layout);
      onClose();
      return;
    }

    if (draftKeys.length === 0) return;
    const now = Date.now();
    const layout: CustomKeyboardLayout = {
      id: editingId ?? `custom_${now}_${Math.random().toString(36).slice(2, 6)}`,
      name: draftName.trim() || 'Custom layout',
      source: draftSource,
      isSplit: draftSplit,
      keys: cloneCustomKeys(draftKeys),
      createdAt: (editingId && customLayouts.find((l) => l.id === editingId)?.createdAt) || now,
      updatedAt: now,
    };
    onSaveLayout(layout);
    onClose();
  };

  if (!isOpen) return null;

  const isEditingSaved = Boolean(editingId && customLayouts.some((l) => l.id === editingId));
  const canSaveActiveTab =
    activeTab === 'import'
      ? Boolean(parsedImportResult?.ok && parsedImportResult.layout.keys.length > 0)
      : draftKeys.length > 0;

  const keyGeomFields = selectedKey
    ? [
        {
          label: 'X (u)',
          value: selectedKey.x,
          step: 0.25,
          onChange: (val: number) => updateSelectedKey({ x: val }),
        },
        {
          label: 'Y (u)',
          value: selectedKey.y,
          step: 0.25,
          onChange: (val: number) => updateSelectedKey({ y: val, row: Math.round(val) }),
        },
        {
          label: 'Width',
          value: selectedKey.w,
          step: 0.25,
          min: 0.5,
          onChange: (val: number) => updateSelectedKey({ w: Math.max(0.5, val || 1) }),
        },
        {
          label: 'Height',
          value: selectedKey.h,
          step: 0.25,
          min: 0.5,
          onChange: (val: number) => updateSelectedKey({ h: Math.max(0.5, val || 1) }),
        },
        {
          label: 'Angle (°)',
          value: selectedKey.rotation ?? 0,
          step: 2,
          onChange: (val: number) => updateSelectedKey({ rotation: val === 0 ? undefined : val }),
        },
      ]
    : [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="layout-editor-title"
      className="modal-backdrop"
    >
      <div className="modal-panel max-w-5xl max-h-[90vh] overflow-y-auto space-y-5 border-hairline">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-4">
          <div className="space-y-1">
            <h2 id="layout-editor-title" className="text-lg font-semibold text-ink">
              Layout studio
            </h2>
            <p className="text-sm text-mute">
              Build split or custom keymaps visually, import VIA / Vial / ZMK files, or scan a
              keyboard.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close layout studio"
            className="btn-icon"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-hairline pb-3">
          {(
            [
              { id: 'visual', label: 'Visual editor' },
              { id: 'import', label: 'Import VIA / Vial / ZMK' },
              { id: 'scan', label: 'Scan keyboard' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={activeTab === t.id ? 'btn-tab-active px-4' : 'btn-tab px-4'}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: VISUAL EDITOR */}
        {activeTab === 'visual' && (
          <div className="space-y-4">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {customLayouts.length > 0 && (
                  <div className="flex items-center gap-1">
                    <select
                      aria-label="Saved custom layouts"
                      value={editingId ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) {
                          setEditingId(null);
                          return;
                        }
                        const found = customLayouts.find((l) => l.id === val);
                        if (found) {
                          loadDraftIntoEditor({
                            id: found.id,
                            name: found.name,
                            source: found.source,
                            isSplit: found.isSplit,
                            keys: cloneCustomKeys(found.keys),
                          });
                        }
                      }}
                      className="field"
                    >
                      <option value="" className="bg-surface">
                        New custom draft
                      </option>
                      {customLayouts.map((cl) => (
                        <option key={cl.id} value={cl.id} className="bg-surface">
                          {cl.name} ({cl.keys.length})
                        </option>
                      ))}
                    </select>
                    {isEditingSaved && editingId && (
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteLayout(editingId);
                          setEditingId(null);
                        }}
                        title="Delete saved layout"
                        aria-label="Delete saved layout"
                        className="btn-icon hover:bg-danger-soft hover:text-danger"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.75} />
                      </button>
                    )}
                  </div>
                )}

                <select
                  aria-label="Starter template"
                  value=""
                  onChange={(e) => {
                    if (e.target.value) handleLoadTemplate(e.target.value);
                  }}
                  className="field"
                >
                  <option value="" className="bg-surface">
                    Load starter template…
                  </option>
                  <option value="corne" className="bg-surface">
                    Corne 42 (split)
                  </option>
                  <option value="sofle" className="bg-surface">
                    Sofle 58 (split)
                  </option>
                  <option value="ergodox" className="bg-surface">
                    ErgoDox 76 (split)
                  </option>
                  <option value="planck" className="bg-surface">
                    Planck 48 (ortho)
                  </option>
                  <option value="active" className="bg-surface">
                    Clone active layout
                  </option>
                  <option value="blank" className="bg-surface">
                    Minimal 3-key starter
                  </option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={handleApplySplitGap} className="btn-secondary px-3">
                  Add split gap (+1u)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCaptureMode((m) => (m === 'sequential' ? 'none' : 'sequential'))
                  }
                  className={captureMode === 'sequential' ? 'btn-toggle-active' : 'btn-toggle'}
                >
                  {captureMode === 'sequential'
                    ? 'Capturing sequence (Esc stops)'
                    : 'Sequential capture'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const json = exportCustomLayoutJson({
                      id: editingId ?? 'draft',
                      name: draftName,
                      source: draftSource,
                      isSplit: draftSplit,
                      keys: draftKeys,
                      createdAt: Date.now(),
                      updatedAt: Date.now(),
                    });
                    downloadJsonFile(
                      `${draftName.toLowerCase().replace(/\s+/g, '-') || 'custom-layout'}.json`,
                      json
                    );
                  }}
                  title="Download custom layout JSON"
                  className="btn-secondary px-3 gap-1.5"
                >
                  <Download className="w-4 h-4" strokeWidth={1.75} />
                  <span>Export JSON</span>
                </button>
              </div>
            </div>

            {/* Interactive SVG Canvas + Fixed-Width Inspector Sidebar */}
            <div className="flex flex-col lg:flex-row gap-6 items-start">
              <div className="flex-1 min-w-0 w-full space-y-2">
                <div className="bg-canvas border border-hairline rounded-lg p-3">
                  <svg
                    ref={svgRef}
                    viewBox={`0 0 ${editorBounds.svgW} ${editorBounds.svgH}`}
                    className="w-full h-auto block select-none cursor-default touch-none"
                    onPointerMove={handleSvgPointerMove}
                    onPointerUp={() => {
                      dragStateRef.current = null;
                    }}
                    onPointerLeave={() => {
                      dragStateRef.current = null;
                    }}
                    role="img"
                    aria-label="Interactive custom keyboard editor"
                  >
                    {draftKeys.map((k) => {
                      const scaleU = editorBounds.svgW / editorBounds.spanX;
                      const x = (k.x - editorBounds.minX) * scaleU + 2;
                      const y = (k.y - editorBounds.minY) * scaleU + 2;
                      const w = Math.max(10, k.w * scaleU - 4);
                      const h = Math.max(10, k.h * scaleU - 4);
                      const cx = x + w / 2;
                      const cy = y + h / 2;
                      const isSel = k.id === selectedKeyId;
                      return (
                        <g
                          key={k.id}
                          transform={k.rotation ? `rotate(${k.rotation} ${cx} ${cy})` : undefined}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setSelectedKeyId(k.id);
                            dragStateRef.current = {
                              id: k.id,
                              startU: clientToUnitCoords(e.clientX, e.clientY),
                              keyOrigX: k.x,
                              keyOrigY: k.y,
                            };
                          }}
                          className="cursor-grab active:cursor-grabbing"
                        >
                          <rect
                            x={x}
                            y={y}
                            width={w}
                            height={h}
                            rx={5}
                            fill={isSel ? '#0e261c' : '#141517'}
                            stroke={isSel ? '#59d499' : '#282b2e'}
                            strokeWidth={isSel ? 2.2 : 1.1}
                          />
                          <rect
                            x={x + 5}
                            y={y + h - 4}
                            width={Math.max(4, w - 10)}
                            height={2}
                            rx={1}
                            fill={FINGER_COLORS[k.finger].hex}
                          />
                          <text
                            x={cx}
                            y={cy + 4}
                            textAnchor="middle"
                            fill={isSel ? '#f4f4f6' : '#cdcdcd'}
                            fontSize={k.label.length > 3 ? '9' : '11'}
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {k.label}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
                <p className="text-xs text-mute">
                  Click a keycap to edit or drag it onto the 0.25u grid. Keycaps snap cleanly across
                  split halves.
                </p>
              </div>

              {/* Fixed-width right sidebar inspector */}
              <aside className="w-full lg:w-72 shrink-0 border-t lg:border-t-0 lg:border-l border-hairline pt-4 lg:pt-0 lg:pl-5 space-y-4 text-sm">
                <div className="space-y-3">
                  <label className="block space-y-1">
                    <span className="text-xs text-mute">Layout name</span>
                    <input
                      type="text"
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      className="field w-full"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-sm text-mute cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftSplit}
                      onChange={(e) => setDraftSplit(e.target.checked)}
                    />
                    <span>Split keyboard geometry</span>
                  </label>
                </div>

                {selectedKey ? (
                  <div className="border-t border-hairline pt-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-ink">Selected key</span>
                      <button
                        type="button"
                        onClick={() => setCaptureMode((m) => (m === 'single' ? 'none' : 'single'))}
                        className={
                          captureMode === 'single'
                            ? 'btn-toggle-active h-8 px-2.5 text-xs rounded-md'
                            : 'btn-secondary h-8 px-2.5 text-xs rounded-md'
                        }
                      >
                        {captureMode === 'single' ? 'Press key…' : 'Capture key'}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="text-xs text-mute">Label</span>
                        <input
                          type="text"
                          value={selectedKey.label}
                          onChange={(e) => updateSelectedKey({ label: e.target.value })}
                          className="field w-full px-2.5 font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-xs text-mute">Event code</span>
                        <input
                          type="text"
                          value={selectedKey.code}
                          onChange={(e) => updateSelectedKey({ code: e.target.value })}
                          className="field w-full px-2.5 font-mono text-xs"
                        />
                      </label>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-xs text-mute">Characters (comma separated)</span>
                      <input
                        type="text"
                        value={formatCharsInput(selectedKey.chars)}
                        onChange={(e) =>
                          updateSelectedKey({ chars: parseCharsInput(e.target.value) })
                        }
                        placeholder="e.g. f,F or space"
                        className="field w-full px-2.5 font-mono text-xs"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-xs text-mute">Assigned finger</span>
                      <select
                        value={selectedKey.finger}
                        onChange={(e) => updateSelectedKey({ finger: e.target.value as FingerId })}
                        className="field w-full px-2.5"
                      >
                        {ALL_FINGERS.map((f) => (
                          <option key={f} value={f} className="bg-surface">
                            {f}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="grid grid-cols-2 gap-2 tabular-nums">
                      {keyGeomFields.map((gf) => (
                        <label key={gf.label} className="space-y-1">
                          <span className="text-xs text-mute">{gf.label}</span>
                          <input
                            type="number"
                            step={gf.step}
                            min={gf.min}
                            value={gf.value}
                            onChange={(e) => gf.onChange(Number(e.target.value) || 0)}
                            className="field w-full px-2.5"
                          />
                        </label>
                      ))}
                      <label className="flex items-center gap-2 pt-5 text-xs text-mute cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedKey.isHoming)}
                          onChange={(e) => updateSelectedKey({ isHoming: e.target.checked })}
                        />
                        <span>Homing key</span>
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleAddKey}
                        className="btn-secondary px-3 text-xs gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                        Add
                      </button>
                      <button
                        type="button"
                        onClick={handleDuplicateKey}
                        className="btn-secondary px-3 text-xs"
                      >
                        Duplicate
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteKey}
                        disabled={draftKeys.length <= 1}
                        className="btn-ghost px-3 text-xs text-danger hover:bg-danger-soft hover:text-danger"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-mute">Select a keycap on the canvas to edit.</p>
                )}
              </aside>
            </div>
          </div>
        )}

        {/* TAB 2: IMPORT VIA / VIAL / ZMK */}
        {activeTab === 'import' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <label className="btn-secondary px-4 cursor-pointer">
                  <Upload className="w-4 h-4" strokeWidth={1.75} />
                  <span>Upload VIA / .vil / .keymap</span>
                  <input
                    type="file"
                    multiple
                    accept=".json,.vil,.keymap,.dtsi,.txt"
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        void handleLoadFiles(e.target.files);
                      }
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>

                <label className="btn-toggle cursor-pointer">
                  <span>
                    {secondaryInfoName
                      ? `info.json: ${secondaryInfoName}`
                      : 'Optional physical info.json'}
                  </span>
                  <input
                    type="file"
                    accept=".json"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      void readFileAsText(f)
                        .then((text) => {
                          setSecondaryInfoName(f.name);
                          setSecondaryInfoRaw(text);
                          setUrlFetchError(null);
                        })
                        .catch((err) => {
                          setUrlFetchError(
                            err instanceof Error ? err.message : 'Failed to load info.json.'
                          );
                        });
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>

                {importRaw.trim() && (
                  <button
                    type="button"
                    onClick={() => applyPrimaryImportText('', undefined)}
                    className="btn-ghost"
                  >
                    Clear
                  </button>
                )}
              </div>

              <label className="flex items-center gap-2 text-sm text-mute cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(reverseRightOverride)}
                  onChange={(e) => setReverseRightOverride(e.target.checked ? true : undefined)}
                />
                <span>Force reverse right half (.vil)</span>
              </label>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleFetchUrl();
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <input
                type="url"
                aria-label="Import from URL or GitHub link"
                value={importUrl}
                onChange={(e) => {
                  setImportUrl(e.target.value);
                  if (urlFetchError) setUrlFetchError(null);
                }}
                placeholder="https://github.com/user/zmk-config/blob/main/config/corne.keymap"
                className="field flex-1 min-w-[240px] bg-canvas"
              />
              <button
                type="submit"
                disabled={isFetchingUrl || !importUrl.trim()}
                className="btn-secondary px-4"
              >
                {isFetchingUrl && <Loader2 className="w-4 h-4 motion-reduce:animate-none" />}
                <span>{isFetchingUrl ? 'Fetching…' : 'Fetch'}</span>
              </button>
            </form>

            {urlFetchError && (
              <div className="p-3 rounded-lg bg-danger-soft border border-danger-border text-sm text-danger flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>{urlFetchError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {(['via', 'vial', 'zmk'] as const).map((sampleKey) => {
                  const sample = IMPORT_SAMPLES[sampleKey];
                  return (
                    <button
                      key={sampleKey}
                      type="button"
                      onClick={() => applyPrimaryImportText(sample.content, sample.filename)}
                      className="btn-toggle"
                    >
                      {sample.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-ash mr-0.5">Quick presets:</span>
                {(
                  [
                    ['SPLIT_CORNE_42', 'Corne 42'],
                    ['SPLIT_SOFLE_58', 'Sofle 58'],
                    ['SPLIT_ERGODOX_76', 'ErgoDox 76'],
                    ['ORTHO_PLANCK_48', 'Planck 48'],
                  ] as const
                ).map(([presetId, label]) => (
                  <button
                    key={presetId}
                    type="button"
                    onClick={() =>
                      applyPrimaryImportText(
                        exportCustomLayoutJson(SPLIT_PRESET_LAYOUTS[presetId]),
                        `${presetId.toLowerCase()}.json`
                      )
                    }
                    className="btn-ghost h-8 px-2 text-xs"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingFile(false);
                if (e.dataTransfer.files?.length) {
                  void handleLoadFiles(e.dataTransfer.files);
                }
              }}
              className={`rounded-lg border p-2 kt-drop-border ${
                isDraggingFile ? 'border-accent bg-accent-soft/20' : 'border-hairline bg-surface/40'
              }`}
            >
              <div className="flex items-center justify-between px-1 pb-2 text-xs text-mute">
                <span>
                  {isDraggingFile
                    ? 'Drop keyboard file(s) to parse immediately…'
                    : 'Drag & drop VIA JSON, Vial .vil, KLE JSON, or ZMK .keymap + info.json together'}
                </span>
                <span className="text-ash tabular-nums">Max 2 MB</span>
              </div>
              <textarea
                aria-label="Paste VIA, Vial, KLE JSON, or ZMK keymap"
                rows={7}
                value={importRaw}
                onChange={(e) => {
                  setImportRaw(e.target.value);
                  setImportLayerIndex(0);
                  setImportNameOverride(null);
                }}
                placeholder="Paste or drop VIA definition/backup JSON, Vial .vil, Keyboard Layout Editor JSON, QMK info.json, or ZMK .keymap..."
                className="field w-full p-3 bg-canvas font-mono block"
              />
            </div>

            {parsedImportResult && !parsedImportResult.ok && (
              <div className="p-3 rounded-lg bg-danger-soft border border-danger-border text-sm text-danger space-y-1">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                  <span>{parsedImportResult.error}</span>
                </div>
                <p className="text-xs text-body pl-6">
                  Tip: For ZMK boards with non-standard matrices, drop both <code>.keymap</code> and{' '}
                  <code>info.json</code> together, or start from a Quick preset above.
                </p>
              </div>
            )}

            {parsedImportResult && parsedImportResult.ok && (
              <div className="space-y-3 border-t border-hairline pt-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-sm text-accent flex items-center gap-2 tabular-nums">
                    <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                    <span>
                      Parsed {parsedImportResult.detectedFormat.toUpperCase()} layout ·{' '}
                      {parsedImportResult.layout.keys.length} keys
                      {parsedImportResult.layout.isSplit ? ' · Split' : ''}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      aria-label="Imported layout name"
                      value={importNameOverride ?? parsedImportResult.layout.name}
                      onChange={(e) => setImportNameOverride(e.target.value)}
                      placeholder="Layout name"
                      className="field w-48"
                    />

                    {parsedImportResult.layerCount > 1 && (
                      <select
                        aria-label="Import layer"
                        value={parsedImportResult.selectedLayerIndex}
                        onChange={(e) => setImportLayerIndex(Number(e.target.value))}
                        className="field tabular-nums"
                      >
                        {parsedImportResult.layerNames.map((name, idx) => (
                          <option key={idx} value={idx} className="bg-surface">
                            {name.toLowerCase().startsWith('layer ')
                              ? name
                              : `Layer ${idx}: ${name}`}
                          </option>
                        ))}
                      </select>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        const l = parsedImportResult.layout;
                        loadDraftIntoEditor({
                          name: (importNameOverride ?? l.name).trim() || l.name,
                          source: l.source,
                          isSplit: l.isSplit,
                          keys: cloneCustomKeys(l.keys),
                          switchToVisual: true,
                        });
                      }}
                      className="btn-secondary px-4"
                    >
                      Load into visual editor
                    </button>
                  </div>
                </div>

                {parsedImportResult.warnings.length > 0 && (
                  <p className="text-xs text-mute">{parsedImportResult.warnings.join(' ')}</p>
                )}

                <div className="bg-canvas border border-hairline rounded-lg p-3">
                  <MiniLayoutPreview
                    keys={parsedImportResult.layout.keys}
                    ariaLabel="Imported keyboard layout preview"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: SCAN KEYBOARD */}
        {activeTab === 'scan' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleCaptureCameraFrame}
                className="btn-secondary px-4"
              >
                Capture camera frame
              </button>
              <label className="btn-secondary px-4 cursor-pointer">
                <Upload className="w-4 h-4" strokeWidth={1.75} />
                <span>Upload keyboard photo</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadScanPhoto(f);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>

              <select
                aria-label="Expected keyboard rows"
                value={scanRowsOpt}
                onChange={(e) => {
                  const val = e.target.value;
                  setScanRowsOpt(val === 'auto' ? 'auto' : (Number(val) as 3 | 4 | 5 | 6));
                }}
                className="field"
              >
                <option value="auto" className="bg-surface">
                  Rows: Auto
                </option>
                <option value="3" className="bg-surface">
                  3 rows (30%/40%)
                </option>
                <option value="4" className="bg-surface">
                  4 rows (40%/Ortho)
                </option>
                <option value="5" className="bg-surface">
                  5 rows (60%/65%)
                </option>
                <option value="6" className="bg-surface">
                  6 rows (75%/TKL)
                </option>
              </select>

              <label className="flex items-center gap-2 text-sm text-mute cursor-pointer">
                <input
                  type="checkbox"
                  checked={scanDetectSplit}
                  onChange={(e) => setScanDetectSplit(e.target.checked)}
                />
                <span>Detect split gap</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-mute">
                <span>Sensitivity</span>
                <input
                  type="range"
                  min={0.2}
                  max={0.95}
                  step={0.05}
                  value={scanSensitivity}
                  onChange={(e) => setScanSensitivity(parseFloat(e.target.value))}
                  className="w-24"
                />
              </label>

              {scanImageUrl && (
                <button
                  type="button"
                  onClick={handleDetectKeysFromPhoto}
                  className="btn-toggle-active px-4"
                >
                  Detect keys
                </button>
              )}
            </div>

            {scanNotice && <p className="text-sm text-mute">{scanNotice}</p>}

            {scanImageUrl && (
              <div
                ref={scanContainerRef}
                onPointerMove={(e) => {
                  if (!scanDraggingCorner || !scanContainerRef.current) return;
                  const rect = scanContainerRef.current.getBoundingClientRect();
                  const x = Math.max(0.01, Math.min(0.99, (e.clientX - rect.left) / rect.width));
                  const y = Math.max(0.01, Math.min(0.99, (e.clientY - rect.top) / rect.height));
                  setScanQuad((q) => ({ ...q, [scanDraggingCorner]: { x, y } }));
                }}
                onPointerUp={() => setScanDraggingCorner(null)}
                onPointerLeave={() => setScanDraggingCorner(null)}
                className="relative max-w-[600px] mx-auto aspect-video bg-canvas border border-hairline rounded-lg overflow-hidden select-none touch-none"
              >
                <img
                  ref={scanImgRef}
                  src={scanImageUrl}
                  alt="Keyboard snapshot for scanning"
                  className="w-full h-full object-fill block pointer-events-none"
                />
                <svg
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                >
                  <polygon
                    points={[
                      `${scanQuad.topLeft.x * 100},${scanQuad.topLeft.y * 100}`,
                      `${scanQuad.topRight.x * 100},${scanQuad.topRight.y * 100}`,
                      `${scanQuad.bottomRight.x * 100},${scanQuad.bottomRight.y * 100}`,
                      `${scanQuad.bottomLeft.x * 100},${scanQuad.bottomLeft.y * 100}`,
                    ].join(' ')}
                    fill="rgba(89, 212, 153, 0.08)"
                    stroke="#59d499"
                    strokeWidth="0.6"
                  />
                </svg>
                {(['topLeft', 'topRight', 'bottomLeft', 'bottomRight'] as const).map((corner) => {
                  const pt = scanQuad[corner];
                  return (
                    <button
                      key={corner}
                      type="button"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setScanDraggingCorner(corner);
                      }}
                      aria-label={`Scan corner ${corner}`}
                      style={{ left: `${pt.x * 100}%`, top: `${pt.y * 100}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-accent border-2 border-canvas cursor-grab"
                    />
                  );
                })}
              </div>
            )}

            {/* Live fingertip tap scan */}
            <div className="border-t border-hairline pt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-sm font-medium text-ink">Fingertip tap scan</div>
                <p className="text-xs text-mute">
                  While camera tracking or simulated hands is running, record each physical keypress
                  at your projected fingertip coordinates.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRecordingTaps((r) => !r)}
                  className={recordingTaps ? 'btn-toggle-active px-4' : 'btn-secondary px-4'}
                >
                  {recordingTaps
                    ? `Recording taps (${tappedKeys.length})`
                    : `Record fingertip taps (${tappedKeys.length})`}
                </button>
                {tappedKeys.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const withFingers = assignFingersByGeometry(tappedKeys);
                      loadDraftIntoEditor({
                        name: 'Tapped scan layout',
                        source: 'scan',
                        isSplit: detectSplitGapCenter(withFingers).isSplit,
                        keys: withFingers,
                        switchToVisual: true,
                      });
                      setRecordingTaps(false);
                    }}
                    className="btn-secondary px-3"
                  >
                    Use {tappedKeys.length} tapped keys
                  </button>
                )}
              </div>
            </div>

            {scannedResult && scannedResult.keys.length > 0 && (
              <div className="space-y-3 border-t border-hairline pt-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-ink tabular-nums">
                    Scanned grid: {scannedResult.keys.length} keys
                    {scannedResult.isSplit ? ' · Split' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      loadDraftIntoEditor({
                        name: scannedResult.isSplit ? 'Scanned split keyboard' : 'Scanned keyboard',
                        source: 'scan',
                        isSplit: scannedResult.isSplit,
                        keys: cloneCustomKeys(scannedResult.keys),
                        switchToVisual: true,
                      });
                    }}
                    className="btn-secondary px-4"
                  >
                    Load scanned keys into editor
                  </button>
                </div>
                <div className="bg-canvas border border-hairline rounded-lg p-3">
                  <MiniLayoutPreview
                    keys={scannedResult.keys}
                    ariaLabel="Scanned keyboard preview"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Footer CTA */}
        <div className="border-t border-hairline pt-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-mute tabular-nums">
            {activeTab === 'import'
              ? parsedImportResult?.ok
                ? `${parsedImportResult.layout.keys.length} keys${parsedImportResult.layout.isSplit ? ' · Split' : ''} · ${parsedImportResult.detectedFormat.toUpperCase()}`
                : 'Upload, paste, or fetch a VIA, Vial, or ZMK file'
              : `${draftKeys.length} keys${draftSplit ? ' · Split' : ''}`}
          </span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="btn-ghost px-4">
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveAndUse}
              disabled={!canSaveActiveTab}
              className="btn-primary"
            >
              Save &amp; use layout
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
