import React, { useRef } from 'react';
import {
  Coffee,
  Command,
  Download,
  Globe2,
  Settings2,
  SlidersHorizontal,
  Trophy,
  Upload,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CustomKeyboardLayout, KeyboardLayoutId, SoundSettings, UserProfile } from '../types';
import type { CloudUser } from '../utils/apiClient';
import { SOUND_PRESETS } from '../utils/audioCoach';
import { BUILT_IN_SPLIT_LAYOUTS, BUILT_IN_STANDARD_LAYOUTS } from '../utils/qwertyLayout';
import { REGIONAL_LAYOUT_GROUPS } from '../utils/regionalLayouts';
import { formatHours } from '../utils/uiHelpers';

export interface HeaderBarProps {
  isZenActive: boolean;
  users: UserProfile[];
  activeUser: UserProfile;
  customLayouts: CustomKeyboardLayout[];
  liveRunSec: number;
  soundSettings: SoundSettings;
  cloudUser: CloudUser | null;
  onChangeLayout: (layout: KeyboardLayoutId) => void;
  onOpenLayoutEditor: () => void;
  onOpenImportLayout: () => void;
  onSelectUser: (userId: string) => void;
  onOpenProfileModal: () => void;
  onOpenProgress: () => void;
  onOpenSoundStudio: () => void;
  onOpenCommandPalette: () => void;
  onOpenCompetitions: () => void;
  onOpenLeaderboard: () => void;
  onOpenAccount: () => void;
  onOpenSupport: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  isZenActive,
  users,
  activeUser,
  customLayouts,
  liveRunSec,
  soundSettings,
  cloudUser,
  onChangeLayout,
  onOpenLayoutEditor,
  onOpenImportLayout,
  onSelectUser,
  onOpenProfileModal,
  onOpenProgress,
  onOpenSoundStudio,
  onOpenCommandPalette,
  onOpenCompetitions,
  onOpenLeaderboard,
  onOpenAccount,
  onOpenSupport,
  onExportBackup,
  onImportBackup,
}) => {
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const totalAllUsersSec = users.reduce((acc, u) => acc + u.cumulativeSeconds, 0);
  const totalVerifiedKeys = users.reduce((acc, u) => acc + (u.verifiedKeystrokes ?? 0), 0);
  const activePresetLabel =
    soundSettings.mode === 'muted'
      ? 'Muted'
      : soundSettings.preset === 'custom' && soundSettings.customSoundName
        ? 'Custom'
        : (SOUND_PRESETS.find((p) => p.id === soundSettings.preset)?.name.split(' ')[0] ??
          soundSettings.mode);

  return (
    <header
      className={`border-b border-hairline bg-surface sticky top-0 z-30 kt-zen-fade ${
        isZenActive ? 'opacity-20 hover:opacity-100' : 'opacity-100'
      }`}
    >
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
        {/* Brand, layout & profile selectors */}
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-2 text-base font-semibold tracking-tight text-ink mr-1 shrink-0">
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect
                x="1.5"
                y="1.5"
                width="13"
                height="13"
                rx="3"
                stroke="#f4f4f6"
                strokeWidth="1.4"
              />
              <line
                x1="5"
                y1="11"
                x2="11"
                y2="11"
                stroke="#59d499"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
            <span>KineticType</span>
          </span>

          <div className="flex items-center gap-1">
            <select
              aria-label="Keyboard Layout"
              value={activeUser.layout}
              onChange={(e) => {
                const val = e.target.value;
                e.currentTarget.blur();
                if (val === '__IMPORT_LAYOUT__') {
                  onOpenImportLayout();
                  return;
                }
                if (val === '__EDIT_LAYOUT__') {
                  onOpenLayoutEditor();
                  return;
                }
                onChangeLayout(val as KeyboardLayoutId);
              }}
              className="field max-w-[148px] truncate"
            >
              <optgroup label="Standard">
                {BUILT_IN_STANDARD_LAYOUTS.map((l) => (
                  <option key={l.id} value={l.id} className="bg-surface">
                    {l.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="European">
                {REGIONAL_LAYOUT_GROUPS.european.map((l) => (
                  <option key={l.id} value={l.id} className="bg-surface">
                    {l.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="RTL scripts">
                {REGIONAL_LAYOUT_GROUPS.rtl.map((l) => (
                  <option key={l.id} value={l.id} className="bg-surface">
                    {l.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Cyrillic, Greek & Caucasus">
                {REGIONAL_LAYOUT_GROUPS.cyrillicGreek.map((l) => (
                  <option key={l.id} value={l.id} className="bg-surface">
                    {l.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Asian & Indic">
                {REGIONAL_LAYOUT_GROUPS.asianIndic.map((l) => (
                  <option key={l.id} value={l.id} className="bg-surface">
                    {l.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Split & ortho">
                {BUILT_IN_SPLIT_LAYOUTS.map((l) => (
                  <option key={l.id} value={l.id} className="bg-surface">
                    {l.label}
                  </option>
                ))}
              </optgroup>
              {customLayouts.length > 0 && (
                <optgroup label="Custom">
                  {customLayouts.map((cl) => (
                    <option key={cl.id} value={cl.id} className="bg-surface">
                      {cl.name}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Import & edit">
                <option value="__IMPORT_LAYOUT__" className="bg-surface">
                  Import VIA / Vial / ZMK…
                </option>
                <option value="__EDIT_LAYOUT__" className="bg-surface">
                  Open Layout studio…
                </option>
              </optgroup>
            </select>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenLayoutEditor();
              }}
              title="Layout studio: edit, import VIA/Vial/ZMK, or scan"
              aria-label="Edit keyboard layouts"
              className="btn-icon"
            >
              <SlidersHorizontal className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>

          <div className="flex items-center gap-1">
            <select
              aria-label="Active User Profile"
              value={activeUser.id}
              onChange={(e) => {
                const nextId = e.target.value;
                e.currentTarget.blur();
                onSelectUser(nextId);
              }}
              className="field max-w-[120px] truncate"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id} className="bg-surface">
                  {u.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenProfileModal();
              }}
              title="Manage typist profiles"
              aria-label="Manage typist profiles"
              className="btn-icon"
            >
              <Settings2 className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Practice duration, command palette, history, sound studio, support & backup */}
        <div className="flex flex-wrap items-center gap-1">
          <span
            className="hidden xl:inline text-xs text-mute tabular-nums whitespace-nowrap mr-1"
            title={`All local profiles: ${formatHours(totalAllUsersSec + liveRunSec)} · Camera-verified keystrokes: ${totalVerifiedKeys}`}
          >
            {formatHours(activeUser.cumulativeSeconds + liveRunSec)} practiced
          </span>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenCommandPalette();
            }}
            title="Command palette (Ctrl/Cmd + K)"
            aria-label="Open command palette"
            className="btn-ghost px-2"
          >
            <Command className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden sm:inline text-xs font-mono">K</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenProgress();
            }}
            className="btn-ghost text-ink"
          >
            History
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenSoundStudio();
            }}
            title="Keyboard Sound Studio (presets, MP3 import, mic clip)"
            aria-label={`Sound studio: ${activePresetLabel}`}
            className="btn-ghost"
          >
            {soundSettings.mode === 'muted' ? (
              <VolumeX className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4 text-accent" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span className="hidden md:inline">{activePresetLabel}</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenCompetitions();
            }}
            title="Daily, Weekly & Monthly Competitions"
            aria-label="Open competitions"
            className="btn-icon"
          >
            <Trophy className="w-4 h-4 text-accent" strokeWidth={1.75} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenLeaderboard();
            }}
            title="Worldwide +1 Leaderboard"
            aria-label="Open worldwide leaderboard"
            className="btn-icon"
          >
            <Globe2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenAccount();
            }}
            title={cloudUser ? `Signed in as @${cloudUser.handle}` : 'Cloud Account'}
            aria-label="Open cloud account"
            className="btn-ghost px-2"
          >
            <User className="w-4 h-4 text-accent" strokeWidth={1.75} aria-hidden="true" />
            {cloudUser && (
              <span className="hidden lg:inline font-mono text-xs">@{cloudUser.handle}</span>
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenSupport();
            }}
            title="Buy us a coffee / Donation jar"
            aria-label="Support KineticType CV"
            className="btn-icon"
          >
            <Coffee className="w-4 h-4 text-accent" strokeWidth={1.75} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onExportBackup();
            }}
            title="Export JSON backup"
            aria-label="Export JSON backup"
            className="btn-icon"
          >
            <Download className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              importInputRef.current?.click();
            }}
            title="Import JSON backup"
            aria-label="Import JSON backup"
            className="btn-icon"
          >
            <Upload className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportBackup(f);
              e.target.value = '';
            }}
            className="hidden"
          />
        </div>
      </div>
    </header>
  );
};
