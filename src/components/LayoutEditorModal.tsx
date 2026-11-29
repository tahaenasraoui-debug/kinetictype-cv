import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, Plus, Trash2, Upload, X } from 'lucide-react';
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
import { computeHomography } from '../utils/homography';
import { detectKeycapsFromGrayscale, rectifySourceToGrayscale } from '../utils/keyboardScanner';
import { exportCustomLayoutJson, importKeyboardLayout } from '../utils/layoutImporters';
import { ALL_FINGERS, FINGER_COLORS } from '../utils/qwertyLayout';
import { projectFingertips } from '../utils/sensorFusion';
import { DEFAULT_QUAD } from '../utils/storage';

type EditorTab = 'visual' | 'import' | 'scan';

export interface LayoutEditorModalProps {
  isOpen: boolean;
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
  const svgH = Math.max(
    160,
    Math.min(340, Math.round((svgW * scale.rows) / Math.max(1, scale.cols)))
  );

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
              fill="#1c2026"
              stroke="#313944"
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
              fill="#cbd5e1"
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

export const LayoutEditorModal: React.FC<LayoutEditorModalProps> = ({
  isOpen,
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
  const [activeTab, setActiveTab] = useState<EditorTab>('visual');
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

  // Scan tab state
  const [scanImageUrl, setScanImageUrl] = useState<string | null>(null);
  const [scanQuad, setScanQuad] = useState<CalibrationQuad>(() => ({
    topLeft: { ...DEFAULT_QUAD.topLeft },
    topRight: { ...DEFAULT_QUAD.topRight },
    bottomLeft: { ...DEFAULT_QUAD.bottomLeft },
    bottomRight: { ...DEFAULT_QUAD.bottomRight },
  }));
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
    });
  }, [importRaw, importFilename, secondaryInfoRaw, reverseRightOverride]);

  const updateSelectedKey = (patch: Partial<CustomKeyDef>) => {
    if (!selectedKeyId) return;
    setDraftKeys((prev) => prev.map((k) => (k.id === selectedKeyId ? { ...k, ...patch } : k)));
  };

  const handleLoadTemplate = (tpl: string) => {
    if (tpl === 'active') {
      const converted = standardKeysToCustomKeys(activeKeys, activeScale);
      setEditingId(null);
      setDraftName('Custom QWERTY');
      setDraftSplit(false);
      setDraftKeys(converted);
      setSelectedKeyId(converted[0]?.id ?? null);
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
      setEditingId(null);
      setDraftName(res.name);
      setDraftSource('editor');
      setDraftSplit(res.isSplit);
      setDraftKeys(res.keys);
      setSelectedKeyId(res.keys[0]?.id ?? null);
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
    ctx.save();
    if (orientation.flip180) {
      ctx.translate(cap.width, cap.height);
      ctx.scale(-1, -1);
    }
    if (orientation.mirrorX) {
      ctx.translate(cap.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, cap.width, cap.height);
    ctx.restore();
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="layout-editor-title"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
    >
      <div className="bg-[#14171c] border border-[#252b34] rounded-xl w-full max-w-5xl max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252b34] pb-4">
          <div className="space-y-1">
            <h2 id="layout-editor-title" className="text-lg font-semibold text-[#eef1f5]">
              Layout studio
            </h2>
            <p className="text-sm text-[#9aa4b2]">
              Build split or custom keymaps visually, import VIA / Vial / ZMK files, or scan a
              keyboard.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close layout studio"
            className="h-10 w-10 rounded-lg text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5] flex items-center justify-center"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#252b34] pb-3">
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
              className={`h-10 px-4 rounded-lg text-sm font-medium ${
                activeTab === t.id
                  ? 'bg-[#0f2922] text-[#86efac]'
                  : 'text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5]'
              }`}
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
                          const cloned = cloneCustomKeys(found.keys);
                          setEditingId(found.id);
                          setDraftName(found.name);
                          setDraftSource(found.source);
                          setDraftSplit(found.isSplit);
                          setDraftKeys(cloned);
                          setSelectedKeyId(cloned[0]?.id ?? null);
                        }
                      }}
                      className="min-h-10 py-2 leading-6 px-3 rounded-lg bg-[#1c2026] border border-[#3a4350] text-sm text-[#eef1f5]"
                    >
                      <option value="">New custom draft</option>
                      {customLayouts.map((cl) => (
                        <option key={cl.id} value={cl.id} className="bg-[#14171c]">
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
                        className="h-10 w-10 rounded-lg text-[#9aa4b2] hover:bg-[#2b1518] hover:text-[#fca5a5] flex items-center justify-center"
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
                  className="min-h-10 py-2 leading-6 px-3 rounded-lg bg-[#1c2026] border border-[#3a4350] text-sm text-[#eef1f5]"
                >
                  <option value="">Load starter template…</option>
                  <option value="corne">Corne 42 (split)</option>
                  <option value="sofle">Sofle 58 (split)</option>
                  <option value="ergodox">ErgoDox 76 (split)</option>
                  <option value="planck">Planck 48 (ortho)</option>
                  <option value="active">Clone active layout</option>
                  <option value="blank">Minimal 3-key starter</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleApplySplitGap}
                  className="h-10 px-3 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-sm text-[#eef1f5]"
                >
                  Add split gap (+1u)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCaptureMode((m) => (m === 'sequential' ? 'none' : 'sequential'))
                  }
                  className={`h-10 px-3 rounded-lg border text-sm font-medium ${
                    captureMode === 'sequential'
                      ? 'bg-[#0f2922] border-[#10b981] text-[#86efac]'
                      : 'bg-transparent border-[#3a4350] text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5]'
                  }`}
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
                    const blob = new Blob([json], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `${draftName.toLowerCase().replace(/\s+/g, '-') || 'custom-layout'}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  title="Download custom layout JSON"
                  className="h-10 px-3 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-sm text-[#eef1f5] flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" strokeWidth={1.75} />
                  <span>Export JSON</span>
                </button>
              </div>
            </div>

            {/* Interactive SVG Canvas + Fixed-Width Inspector Sidebar */}
            <div className="flex flex-col lg:flex-row gap-6 items-start">
              <div className="flex-1 min-w-0 w-full space-y-2">
                <div className="bg-[#0d0f12] border border-[#252b34] rounded-lg p-3">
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
                            fill={isSel ? '#0f2922' : '#1c2026'}
                            stroke={isSel ? '#10b981' : '#313944'}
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
                            fill={isSel ? '#eef1f5' : '#cbd5e1'}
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
                <p className="text-xs text-[#9aa4b2]">
                  Click a keycap to edit or drag it onto the 0.25u grid. Keycaps snap cleanly across
                  split halves.
                </p>
              </div>

              {/* Fixed-width right sidebar inspector */}
              <aside className="w-full lg:w-72 shrink-0 border-t lg:border-t-0 lg:border-l border-[#252b34] pt-4 lg:pt-0 lg:pl-5 space-y-4 text-sm">
                <div className="space-y-3">
                  <label className="block space-y-1">
                    <span className="text-xs text-[#9aa4b2]">Layout name</span>
                    <input
                      type="text"
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg bg-[#1c2026] border border-[#3a4350] text-[#eef1f5]"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-sm text-[#9aa4b2] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftSplit}
                      onChange={(e) => setDraftSplit(e.target.checked)}
                      className="accent-emerald-500"
                    />
                    <span>Split keyboard geometry</span>
                  </label>
                </div>

                {selectedKey ? (
                  <div className="border-t border-[#252b34] pt-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#eef1f5]">Selected key</span>
                      <button
                        type="button"
                        onClick={() => setCaptureMode((m) => (m === 'single' ? 'none' : 'single'))}
                        className={`h-8 px-2.5 rounded-md border text-xs font-medium ${
                          captureMode === 'single'
                            ? 'bg-[#0f2922] border-[#10b981] text-[#86efac]'
                            : 'bg-[#1c2026] border-[#3a4350] text-[#eef1f5]'
                        }`}
                      >
                        {captureMode === 'single' ? 'Press key…' : 'Capture key'}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="text-xs text-[#9aa4b2]">Label</span>
                        <input
                          type="text"
                          value={selectedKey.label}
                          onChange={(e) => updateSelectedKey({ label: e.target.value })}
                          className="w-full h-10 px-2.5 rounded-lg bg-[#1c2026] border border-[#3a4350] text-[#eef1f5] font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-xs text-[#9aa4b2]">Event code</span>
                        <input
                          type="text"
                          value={selectedKey.code}
                          onChange={(e) => updateSelectedKey({ code: e.target.value })}
                          className="w-full h-10 px-2.5 rounded-lg bg-[#1c2026] border border-[#3a4350] text-[#eef1f5] font-mono text-xs"
                        />
                      </label>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-xs text-[#9aa4b2]">Characters (comma separated)</span>
                      <input
                        type="text"
                        value={formatCharsInput(selectedKey.chars)}
                        onChange={(e) =>
                          updateSelectedKey({ chars: parseCharsInput(e.target.value) })
                        }
                        placeholder="e.g. f,F or space"
                        className="w-full h-10 px-2.5 rounded-lg bg-[#1c2026] border border-[#3a4350] text-[#eef1f5] font-mono text-xs"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-xs text-[#9aa4b2]">Assigned finger</span>
                      <select
                        value={selectedKey.finger}
                        onChange={(e) => updateSelectedKey({ finger: e.target.value as FingerId })}
                        className="w-full min-h-10 py-2 leading-6 px-2.5 rounded-lg bg-[#1c2026] border border-[#3a4350] text-[#eef1f5]"
                      >
                        {ALL_FINGERS.map((f) => (
                          <option key={f} value={f} className="bg-[#14171c]">
                            {f}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="grid grid-cols-2 gap-2 tabular-nums">
                      <label className="space-y-1">
                        <span className="text-xs text-[#9aa4b2]">X (u)</span>
                        <input
                          type="number"
                          step={0.25}
                          value={selectedKey.x}
                          onChange={(e) => updateSelectedKey({ x: Number(e.target.value) || 0 })}
                          className="w-full h-10 px-2.5 rounded-lg bg-[#1c2026] border border-[#3a4350] text-[#eef1f5]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-xs text-[#9aa4b2]">Y (u)</span>
                        <input
                          type="number"
                          step={0.25}
                          value={selectedKey.y}
                          onChange={(e) => {
                            const val = Number(e.target.value) || 0;
                            updateSelectedKey({ y: val, row: Math.round(val) });
                          }}
                          className="w-full h-10 px-2.5 rounded-lg bg-[#1c2026] border border-[#3a4350] text-[#eef1f5]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-xs text-[#9aa4b2]">Width</span>
                        <input
                          type="number"
                          step={0.25}
                          min={0.5}
                          value={selectedKey.w}
                          onChange={(e) =>
                            updateSelectedKey({ w: Math.max(0.5, Number(e.target.value) || 1) })
                          }
                          className="w-full h-10 px-2.5 rounded-lg bg-[#1c2026] border border-[#3a4350] text-[#eef1f5]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-xs text-[#9aa4b2]">Height</span>
                        <input
                          type="number"
                          step={0.25}
                          min={0.5}
                          value={selectedKey.h}
                          onChange={(e) =>
                            updateSelectedKey({ h: Math.max(0.5, Number(e.target.value) || 1) })
                          }
                          className="w-full h-10 px-2.5 rounded-lg bg-[#1c2026] border border-[#3a4350] text-[#eef1f5]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-xs text-[#9aa4b2]">Angle (°)</span>
                        <input
                          type="number"
                          step={2}
                          value={selectedKey.rotation ?? 0}
                          onChange={(e) => {
                            const r = Number(e.target.value) || 0;
                            updateSelectedKey({ rotation: r === 0 ? undefined : r });
                          }}
                          className="w-full h-10 px-2.5 rounded-lg bg-[#1c2026] border border-[#3a4350] text-[#eef1f5]"
                        />
                      </label>
                      <label className="flex items-center gap-2 pt-5 text-xs text-[#9aa4b2] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedKey.isHoming)}
                          onChange={(e) => updateSelectedKey({ isHoming: e.target.checked })}
                          className="accent-emerald-500"
                        />
                        <span>Homing key</span>
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleAddKey}
                        className="h-10 px-3 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-xs font-medium text-[#eef1f5] flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                        Add
                      </button>
                      <button
                        type="button"
                        onClick={handleDuplicateKey}
                        className="h-10 px-3 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-xs font-medium text-[#eef1f5]"
                      >
                        Duplicate
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteKey}
                        disabled={draftKeys.length <= 1}
                        className="h-10 px-3 rounded-lg text-xs font-medium text-[#fca5a5] hover:bg-[#2b1518] disabled:opacity-40"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#9aa4b2]">Select a keycap on the canvas to edit.</p>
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
                <label className="h-10 px-4 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-sm font-medium text-[#eef1f5] inline-flex items-center gap-2 cursor-pointer">
                  <Upload className="w-4 h-4" strokeWidth={1.75} />
                  <span>Upload VIA / .vil / .keymap</span>
                  <input
                    type="file"
                    accept=".json,.vil,.keymap,.txt"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setImportFilename(f.name);
                      const reader = new FileReader();
                      reader.onload = () => setImportRaw(String(reader.result ?? ''));
                      reader.readAsText(f);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>

                <label className="h-10 px-3 rounded-lg border border-[#3a4350] hover:bg-[#1c2026] text-sm text-[#9aa4b2] hover:text-[#eef1f5] inline-flex items-center gap-2 cursor-pointer">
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
                      setSecondaryInfoName(f.name);
                      const reader = new FileReader();
                      reader.onload = () => setSecondaryInfoRaw(String(reader.result ?? ''));
                      reader.readAsText(f);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              <label className="flex items-center gap-2 text-sm text-[#9aa4b2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(reverseRightOverride)}
                  onChange={(e) => setReverseRightOverride(e.target.checked ? true : undefined)}
                  className="accent-emerald-500"
                />
                <span>Force reverse right half (.vil)</span>
              </label>
            </div>

            <textarea
              aria-label="Paste VIA, Vial, KLE JSON, or ZMK keymap"
              rows={7}
              value={importRaw}
              onChange={(e) => setImportRaw(e.target.value)}
              placeholder="Paste VIA definition/backup JSON, Vial .vil, Keyboard Layout Editor JSON, QMK info.json, or a ZMK .keymap bindings block..."
              className="w-full p-3 rounded-lg bg-[#0d0f12] border border-[#3a4350] text-sm font-mono text-[#eef1f5] focus:outline-none focus:border-[#10b981]"
            />

            {parsedImportResult && !parsedImportResult.ok && (
              <div className="p-3 rounded-lg bg-[#2b1518] border border-[#7f1d1d] text-sm text-[#fca5a5] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>{parsedImportResult.error}</span>
              </div>
            )}

            {parsedImportResult && parsedImportResult.ok && (
              <div className="space-y-3 border-t border-[#252b34] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-sm text-[#86efac] flex items-center gap-2 tabular-nums">
                    <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                    <span>
                      Parsed {parsedImportResult.detectedFormat.toUpperCase()} layout ·{' '}
                      {parsedImportResult.layout.keys.length} keys
                      {parsedImportResult.layout.isSplit ? ' · Split' : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const l = parsedImportResult.layout;
                      const cloned = cloneCustomKeys(l.keys);
                      setEditingId(null);
                      setDraftName(l.name);
                      setDraftSource(l.source);
                      setDraftSplit(l.isSplit);
                      setDraftKeys(cloned);
                      setSelectedKeyId(cloned[0]?.id ?? null);
                      setActiveTab('visual');
                    }}
                    className="h-10 px-4 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-sm font-medium text-[#eef1f5]"
                  >
                    Load into visual editor
                  </button>
                </div>

                {parsedImportResult.warnings.length > 0 && (
                  <p className="text-xs text-[#9aa4b2]">{parsedImportResult.warnings.join(' ')}</p>
                )}

                <div className="bg-[#0d0f12] border border-[#252b34] rounded-lg p-3">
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
                className="h-10 px-4 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-sm font-medium text-[#eef1f5]"
              >
                Capture camera frame
              </button>
              <label className="h-10 px-4 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-sm font-medium text-[#eef1f5] inline-flex items-center gap-2 cursor-pointer">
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
                className="min-h-10 py-2 leading-6 px-3 rounded-lg bg-[#1c2026] border border-[#3a4350] text-sm text-[#eef1f5]"
              >
                <option value="auto">Rows: Auto</option>
                <option value="3">3 rows (30%/40%)</option>
                <option value="4">4 rows (40%/Ortho)</option>
                <option value="5">5 rows (60%/65%)</option>
                <option value="6">6 rows (75%/TKL)</option>
              </select>

              <label className="flex items-center gap-2 text-sm text-[#9aa4b2] cursor-pointer">
                <input
                  type="checkbox"
                  checked={scanDetectSplit}
                  onChange={(e) => setScanDetectSplit(e.target.checked)}
                  className="accent-emerald-500"
                />
                <span>Detect split gap</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-[#9aa4b2]">
                <span>Sensitivity</span>
                <input
                  type="range"
                  min={0.2}
                  max={0.95}
                  step={0.05}
                  value={scanSensitivity}
                  onChange={(e) => setScanSensitivity(parseFloat(e.target.value))}
                  className="w-24 accent-emerald-500"
                />
              </label>

              {scanImageUrl && (
                <button
                  type="button"
                  onClick={handleDetectKeysFromPhoto}
                  className="h-10 px-4 rounded-lg bg-[#0f2922] border border-[#10b981] text-[#86efac] text-sm font-medium"
                >
                  Detect keys
                </button>
              )}
            </div>

            {scanNotice && <p className="text-sm text-[#9aa4b2]">{scanNotice}</p>}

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
                className="relative max-w-[600px] mx-auto aspect-video bg-[#0d0f12] border border-[#252b34] rounded-lg overflow-hidden select-none touch-none"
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
                    fill="rgba(16, 185, 129, 0.08)"
                    stroke="#10b981"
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
                      className="absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#10b981] border-2 border-[#0d0f12] cursor-grab"
                    />
                  );
                })}
              </div>
            )}

            {/* Live fingertip tap scan */}
            <div className="border-t border-[#252b34] pt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-sm font-medium text-[#eef1f5]">Fingertip tap scan</div>
                <p className="text-xs text-[#9aa4b2]">
                  While camera tracking or simulated hands is running, record each physical keypress
                  at your projected fingertip coordinates.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRecordingTaps((r) => !r)}
                  className={`h-10 px-4 rounded-lg border text-sm font-medium ${
                    recordingTaps
                      ? 'bg-[#0f2922] border-[#10b981] text-[#86efac]'
                      : 'bg-[#1c2026] border-[#3a4350] text-[#eef1f5]'
                  }`}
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
                      const split = detectSplitGapCenter(withFingers).isSplit;
                      setEditingId(null);
                      setDraftName('Tapped scan layout');
                      setDraftSource('scan');
                      setDraftSplit(split);
                      setDraftKeys(withFingers);
                      setSelectedKeyId(withFingers[0]?.id ?? null);
                      setRecordingTaps(false);
                      setActiveTab('visual');
                    }}
                    className="h-10 px-3 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-sm text-[#eef1f5]"
                  >
                    Use {tappedKeys.length} tapped keys
                  </button>
                )}
              </div>
            </div>

            {scannedResult && scannedResult.keys.length > 0 && (
              <div className="space-y-3 border-t border-[#252b34] pt-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-[#eef1f5] tabular-nums">
                    Scanned grid: {scannedResult.keys.length} keys
                    {scannedResult.isSplit ? ' · Split' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const cloned = cloneCustomKeys(scannedResult.keys);
                      setEditingId(null);
                      setDraftName(
                        scannedResult.isSplit ? 'Scanned split keyboard' : 'Scanned keyboard'
                      );
                      setDraftSource('scan');
                      setDraftSplit(scannedResult.isSplit);
                      setDraftKeys(cloned);
                      setSelectedKeyId(cloned[0]?.id ?? null);
                      setActiveTab('visual');
                    }}
                    className="h-10 px-4 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-sm font-medium text-[#eef1f5]"
                  >
                    Load scanned keys into editor
                  </button>
                </div>
                <div className="bg-[#0d0f12] border border-[#252b34] rounded-lg p-3">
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
        <div className="border-t border-[#252b34] pt-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-[#9aa4b2] tabular-nums">
            {draftKeys.length} keys{draftSplit ? ' · Split' : ''}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-lg text-sm font-medium text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveAndUse}
              disabled={draftKeys.length === 0}
              className="h-10 px-4 rounded-lg bg-[#10b981] hover:bg-[#34d399] disabled:opacity-50 text-[#041f15] font-medium text-sm"
            >
              Save &amp; use layout
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
