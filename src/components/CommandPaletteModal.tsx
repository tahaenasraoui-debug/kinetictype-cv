import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Camera,
  Code2,
  Coffee,
  Command,
  EyeOff,
  Globe2,
  History,
  Keyboard,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  User,
  UserCheck,
  Volume2,
  X,
} from 'lucide-react';
import type { ContestCadence, DrillMode, SoundPresetId, ThemePackId } from '../types';
import { SOUND_PRESETS } from '../utils/audioCoach';
import { CODE_MODES } from '../utils/drillGenerator';
import { OPEN_SOURCE_BOOKS } from '../utils/openSourceBooks';
import { THEME_PACKS } from '../utils/themePacks';

export interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  isCloudEnabled: boolean;
  onSelectDrillMode: (mode: DrillMode) => void;
  onSelectTheme: (themeId: ThemePackId) => void;
  onSelectBook: (bookId: string) => void;
  onSelectContest: (cadence: ContestCadence) => void;
  onSelectSoundPreset: (preset: Exclude<SoundPresetId, 'custom'>) => void;
  onOpenSoundStudio: () => void;
  onOpenLayoutStudio: () => void;
  onOpenImportLayout: () => void;
  onOpenCalibration: () => void;
  onOpenHistory: () => void;
  onOpenProfiles: () => void;
  onOpenCompetitions: () => void;
  onOpenLeaderboard: () => void;
  onOpenAccount: () => void;
  onOpenSupport: () => void;
  onToggleZen: () => void;
}

const CLOUD_COMMAND_IDS = new Set(['comp-lb', 'comp-account']);

interface PaletteCommand {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  run: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  isCloudEnabled,
  onSelectDrillMode,
  onSelectTheme,
  onSelectBook,
  onSelectContest,
  onSelectSoundPreset,
  onOpenSoundStudio,
  onOpenLayoutStudio,
  onOpenImportLayout,
  onOpenCalibration,
  onOpenHistory,
  onOpenProfiles,
  onOpenCompetitions,
  onOpenLeaderboard,
  onOpenAccount,
  onOpenSupport,
  onToggleZen,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const allCommands = useMemo<PaletteCommand[]>(() => {
    const cmds: PaletteCommand[] = [
      {
        id: 'mode-15s',
        group: 'Practice',
        label: 'Timed 15s Sprint',
        hint: 'Words',
        icon: <Keyboard className="w-4 h-4 text-accent" strokeWidth={1.75} />,
        run: () => onSelectDrillMode('15s'),
      },
      {
        id: 'mode-30s',
        group: 'Practice',
        label: 'Timed 30s Standard',
        hint: 'Words',
        icon: <Keyboard className="w-4 h-4 text-accent" strokeWidth={1.75} />,
        run: () => onSelectDrillMode('30s'),
      },
      {
        id: 'mode-60s',
        group: 'Practice',
        label: 'Timed 60s Endurance',
        hint: 'Words',
        icon: <Keyboard className="w-4 h-4 text-accent" strokeWidth={1.75} />,
        run: () => onSelectDrillMode('60s'),
      },
      {
        id: 'mode-weakness',
        group: 'Practice',
        label: 'Adaptive Weakness Drill',
        hint: 'Targets weak keys & bigrams',
        icon: <Sparkles className="w-4 h-4 text-accent" strokeWidth={1.75} />,
        run: () => onSelectDrillMode('weakness'),
      },
      {
        id: 'mode-custom',
        group: 'Practice',
        label: 'Custom Text Snippet',
        hint: 'Paste prose or code',
        icon: <Keyboard className="w-4 h-4 text-mute" strokeWidth={1.75} />,
        run: () => onSelectDrillMode('custom'),
      },
      ...THEME_PACKS.map((t) => ({
        id: `theme-${t.id}`,
        group: 'Themes',
        label: `Theme: ${t.name}`,
        hint: t.description,
        icon: <Sparkles className="w-4 h-4 text-mute" strokeWidth={1.75} />,
        run: () => onSelectTheme(t.id),
      })),
      ...CODE_MODES.map((c) => ({
        id: `code-${c.id}`,
        group: 'Code',
        label: `Code: ${c.label}`,
        hint: 'Syntax & indentation',
        icon: <Code2 className="w-4 h-4 text-mute" strokeWidth={1.75} />,
        run: () => onSelectDrillMode(c.id),
      })),
      ...OPEN_SOURCE_BOOKS.map((b) => ({
        id: `book-${b.id}`,
        group: 'Open-Source Books',
        label: `Book: ${b.title}`,
        hint: `${b.author} (${b.language.toUpperCase()})`,
        icon: <BookOpen className="w-4 h-4 text-mute" strokeWidth={1.75} />,
        run: () => onSelectBook(b.id),
      })),
      {
        id: 'sound-studio',
        group: 'Sound Engine',
        label: 'Open Sound Studio (Presets, MP3, Mic)',
        hint: 'Custom audio',
        icon: <Volume2 className="w-4 h-4 text-accent" strokeWidth={1.75} />,
        run: onOpenSoundStudio,
      },
      ...SOUND_PRESETS.map((p) => ({
        id: `sound-${p.id}`,
        group: 'Sound Engine',
        label: `Switch Sound: ${p.name}`,
        hint: p.feel,
        icon: <Volume2 className="w-4 h-4 text-mute" strokeWidth={1.75} />,
        run: () => onSelectSoundPreset(p.id),
      })),
      {
        id: 'ws-import',
        group: 'Workspace',
        label: 'Import Keyboard (VIA / Vial / ZMK / KLE)',
        hint: 'Drag & drop or URL',
        icon: <SlidersHorizontal className="w-4 h-4 text-accent" strokeWidth={1.75} />,
        run: onOpenImportLayout,
      },
      {
        id: 'ws-studio',
        group: 'Workspace',
        label: 'Open Visual Layout Studio',
        icon: <SlidersHorizontal className="w-4 h-4 text-mute" strokeWidth={1.75} />,
        run: onOpenLayoutStudio,
      },
      {
        id: 'ws-calib',
        group: 'Workspace',
        label: 'Projective Camera Calibration',
        hint: 'Ctrl+Shift+C',
        icon: <Camera className="w-4 h-4 text-mute" strokeWidth={1.75} />,
        run: onOpenCalibration,
      },
      {
        id: 'ws-zen',
        group: 'Workspace',
        label: 'Toggle Zen Focus Mode',
        hint: 'Ctrl+Shift+Z',
        icon: <EyeOff className="w-4 h-4 text-mute" strokeWidth={1.75} />,
        run: onToggleZen,
      },
      {
        id: 'ws-history',
        group: 'Workspace',
        label: 'Practice History & Trends',
        icon: <History className="w-4 h-4 text-mute" strokeWidth={1.75} />,
        run: onOpenHistory,
      },
      {
        id: 'ws-profiles',
        group: 'Workspace',
        label: 'Manage Typist Profiles',
        icon: <UserCheck className="w-4 h-4 text-mute" strokeWidth={1.75} />,
        run: onOpenProfiles,
      },
      {
        id: 'ws-support',
        group: 'Community',
        label: 'Support This Project',
        icon: <Coffee className="w-4 h-4 text-accent" strokeWidth={1.75} />,
        run: onOpenSupport,
      },
      {
        id: 'comp-board',
        group: 'Compete',
        label: 'Open Codeforces-Style Competitions',
        hint: 'Daily / Weekly / Monthly',
        icon: <Trophy className="w-4 h-4 text-accent" strokeWidth={1.75} />,
        run: onOpenCompetitions,
      },
      {
        id: 'comp-daily',
        group: 'Compete',
        label: 'Contest: Daily Sprint (Div. 3)',
        icon: <Trophy className="w-4 h-4 text-mute" strokeWidth={1.75} />,
        run: () => onSelectContest('daily'),
      },
      {
        id: 'comp-weekly',
        group: 'Compete',
        label: 'Contest: Weekly Round (Div. 2)',
        icon: <Trophy className="w-4 h-4 text-mute" strokeWidth={1.75} />,
        run: () => onSelectContest('weekly'),
      },
      {
        id: 'comp-monthly',
        group: 'Compete',
        label: 'Contest: Monthly Championship (Div. 1)',
        icon: <Trophy className="w-4 h-4 text-mute" strokeWidth={1.75} />,
        run: () => onSelectContest('monthly'),
      },
      {
        id: 'comp-lb',
        group: 'Compete',
        label: 'Worldwide +1 Keystroke Leaderboard',
        icon: <Globe2 className="w-4 h-4 text-accent" strokeWidth={1.75} />,
        run: onOpenLeaderboard,
      },
      {
        id: 'comp-account',
        group: 'Workspace',
        label: 'Cloud Account (Sign in / Rating / Sync)',
        icon: <User className="w-4 h-4 text-mute" strokeWidth={1.75} />,
        run: onOpenAccount,
      },
    ];
    return isCloudEnabled ? cmds : cmds.filter((c) => !CLOUD_COMMAND_IDS.has(c.id));
  }, [
    isCloudEnabled,
    onOpenAccount,
    onOpenCalibration,
    onOpenCompetitions,
    onOpenHistory,
    onOpenImportLayout,
    onOpenLayoutStudio,
    onOpenLeaderboard,
    onOpenProfiles,
    onOpenSoundStudio,
    onOpenSupport,
    onSelectBook,
    onSelectContest,
    onSelectDrillMode,
    onSelectSoundPreset,
    onSelectTheme,
    onToggleZen,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allCommands.slice(0, 14);
    return allCommands
      .filter(
        (c) =>
          c.label.toLowerCase().includes(q) ||
          c.group.toLowerCase().includes(q) ||
          (c.hint?.toLowerCase().includes(q) ?? false)
      )
      .slice(0, 18);
  }, [allCommands, query]);

  useEffect(() => {
    if (!isOpen) return;
    const t = window.setTimeout(() => inputRef.current?.focus(), 10);
    return () => window.clearTimeout(t);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleClose = () => {
    setQuery('');
    setSelectedIdx(0);
    onClose();
  };

  const safeIdx = filtered.length > 0 ? Math.min(selectedIdx, filtered.length - 1) : 0;

  const execute = (cmd?: PaletteCommand) => {
    if (!cmd) return;
    handleClose();
    cmd.run();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      className="modal-backdrop items-start pt-16 sm:pt-24"
      onClick={handleClose}
    >
      <div
        className="modal-panel max-w-xl p-0 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSelectedIdx((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSelectedIdx((i) =>
              filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0
            );
          } else if (e.key === 'Enter') {
            e.preventDefault();
            execute(filtered[safeIdx]);
          }
        }}
      >
        <div className="flex items-center gap-3 px-4 border-b border-hairline">
          <Search className="w-4 h-4 text-mute shrink-0" strokeWidth={1.75} />
          <input
            ref={inputRef}
            type="text"
            aria-label="Search commands, books, themes, code modes, or switch sounds"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIdx(0);
            }}
            placeholder="Type a mode, book, code language, switch sound, or action…"
            className="w-full h-12 bg-transparent text-ink text-sm placeholder:text-ash focus:outline-none"
          />
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close command palette"
            className="btn-icon h-8 w-8"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-hairline/50">
          {filtered.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-mute">
              No matching command. Try “Rust”, “Alice”, “Topre”, or “Import”.
            </p>
          ) : (
            filtered.map((cmd, idx) => {
              const active = idx === safeIdx;
              return (
                <button
                  key={cmd.id}
                  type="button"
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={() => execute(cmd)}
                  className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    active ? 'bg-elevated text-ink' : 'text-body hover:bg-elevated/60'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="shrink-0">{cmd.icon}</span>
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{cmd.label}</div>
                      {cmd.hint && <div className="text-xs text-ash truncate">{cmd.hint}</div>}
                    </div>
                  </div>
                  <span className="text-xs text-mute shrink-0">{cmd.group}</span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-hairline bg-canvas/60 flex items-center justify-between text-xs text-ash">
          <span className="inline-flex items-center gap-1.5">
            <Command className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Obsidian-style quick switcher</span>
          </span>
          <span>↑↓ navigate · ↵ run · Esc close</span>
        </div>
      </div>
    </div>
  );
};
