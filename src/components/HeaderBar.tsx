import React, { useRef } from 'react';
import { Download, Settings2, SlidersHorizontal, Upload, Volume2, VolumeX } from 'lucide-react';
import type { AudioMode, CustomKeyboardLayout, KeyboardLayoutId, UserProfile } from '../types';
import { BUILT_IN_SPLIT_LAYOUTS, BUILT_IN_STANDARD_LAYOUTS } from '../utils/qwertyLayout';
import { REGIONAL_LAYOUT_GROUPS } from '../utils/regionalLayouts';
import { formatHours } from '../utils/uiHelpers';

export interface HeaderBarProps {
  isZenActive: boolean;
  users: UserProfile[];
  activeUser: UserProfile;
  customLayouts: CustomKeyboardLayout[];
  liveRunSec: number;
  audioMode: AudioMode;
  onChangeLayout: (layout: KeyboardLayoutId) => void;
  onOpenLayoutEditor: () => void;
  onOpenImportLayout: () => void;
  onSelectUser: (userId: string) => void;
  onOpenProfileModal: () => void;
  onOpenProgress: () => void;
  onCycleAudio: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  isZenActive,
  users,
  activeUser,
  customLayouts,
  liveRunSec,
  audioMode,
  onChangeLayout,
  onOpenLayoutEditor,
  onOpenImportLayout,
  onSelectUser,
  onOpenProfileModal,
  onOpenProgress,
  onCycleAudio,
  onExportBackup,
  onImportBackup,
}) => {
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const totalAllUsersSec = users.reduce((acc, u) => acc + u.cumulativeSeconds, 0);

  return (
    <header
      className={`border-b border-hairline bg-surface sticky top-0 z-30 transition-opacity duration-200 ${
        isZenActive ? 'opacity-20 hover:opacity-100' : 'opacity-100'
      }`}
    >
      <div className="max-w-[960px] mx-auto px-6 py-2.5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-3 text-sm">
        {/* Brand, layout & profile selectors */}
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 min-w-0">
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
              className="field max-w-[155px] truncate"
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
              className="field max-w-[135px] truncate"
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

        {/* Practice duration, history, audio & backup */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className="hidden sm:inline text-sm text-mute tabular-nums whitespace-nowrap mr-1"
            title={`All profiles: ${formatHours(totalAllUsersSec + liveRunSec)}`}
          >
            {formatHours(activeUser.cumulativeSeconds + liveRunSec)} practiced
          </span>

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
              onCycleAudio();
            }}
            title="Cycle audio feedback: alerts only, all clicks, or muted"
            aria-label={`Audio: ${audioMode}`}
            className="btn-ghost"
          >
            {audioMode === 'muted' ? (
              <VolumeX className="w-4 h-4" strokeWidth={1.75} />
            ) : (
              <Volume2 className="w-4 h-4 text-accent" strokeWidth={1.75} />
            )}
            <span>{audioMode}</span>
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
            <Download className="w-4 h-4" strokeWidth={1.75} />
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
            <Upload className="w-4 h-4" strokeWidth={1.75} />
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
