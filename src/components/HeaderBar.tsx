import React, { useRef } from 'react';
import { Download, Settings2, SlidersHorizontal, Upload, Volume2, VolumeX } from 'lucide-react';
import type { AudioMode, CustomKeyboardLayout, KeyboardLayoutId, UserProfile } from '../types';
import { BUILT_IN_SPLIT_LAYOUTS, BUILT_IN_STANDARD_LAYOUTS } from '../utils/qwertyLayout';
import { REGIONAL_LAYOUT_GROUPS } from '../utils/regionalLayouts';

function formatHours(seconds: number): string {
  return `${(seconds / 3600).toFixed(2)} h`;
}

export interface HeaderBarProps {
  isZenActive: boolean;
  users: UserProfile[];
  activeUser: UserProfile;
  customLayouts: CustomKeyboardLayout[];
  liveRunSec: number;
  audioMode: AudioMode;
  onChangeLayout: (layout: KeyboardLayoutId) => void;
  onOpenLayoutEditor: () => void;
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
      className={`border-b border-[#252b34] bg-[#14171c] sticky top-0 z-30 transition-opacity duration-200 ${
        isZenActive ? 'opacity-20 hover:opacity-100' : 'opacity-100'
      }`}
    >
      <div className="max-w-[960px] mx-auto px-6 py-3 flex flex-wrap lg:flex-nowrap items-center justify-between gap-4 text-sm">
        {/* Brand, layout & profile selectors */}
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-base font-semibold tracking-tight text-[#eef1f5] mr-1">
            KineticType
          </span>

          <div className="flex items-center gap-1">
            <select
              aria-label="Keyboard Layout"
              value={activeUser.layout}
              onChange={(e) => {
                const nextLayout = e.target.value as KeyboardLayoutId;
                e.currentTarget.blur();
                onChangeLayout(nextLayout);
              }}
              className="min-h-10 py-2 leading-6 px-3 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-sm text-[#eef1f5] max-w-[175px]"
            >
              <optgroup label="Standard">
                {BUILT_IN_STANDARD_LAYOUTS.map((l) => (
                  <option key={l.id} value={l.id} className="bg-[#14171c]">
                    {l.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="European">
                {REGIONAL_LAYOUT_GROUPS.european.map((l) => (
                  <option key={l.id} value={l.id} className="bg-[#14171c]">
                    {l.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="RTL scripts">
                {REGIONAL_LAYOUT_GROUPS.rtl.map((l) => (
                  <option key={l.id} value={l.id} className="bg-[#14171c]">
                    {l.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Cyrillic, Greek & Caucasus">
                {REGIONAL_LAYOUT_GROUPS.cyrillicGreek.map((l) => (
                  <option key={l.id} value={l.id} className="bg-[#14171c]">
                    {l.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Asian & Indic">
                {REGIONAL_LAYOUT_GROUPS.asianIndic.map((l) => (
                  <option key={l.id} value={l.id} className="bg-[#14171c]">
                    {l.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Split & ortho">
                {BUILT_IN_SPLIT_LAYOUTS.map((l) => (
                  <option key={l.id} value={l.id} className="bg-[#14171c]">
                    {l.label}
                  </option>
                ))}
              </optgroup>
              {customLayouts.length > 0 && (
                <optgroup label="Custom">
                  {customLayouts.map((cl) => (
                    <option key={cl.id} value={cl.id} className="bg-[#14171c]">
                      {cl.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenLayoutEditor();
              }}
              title="Edit, import, or scan keyboard layouts"
              aria-label="Edit keyboard layouts"
              className="h-10 w-10 rounded-lg bg-transparent hover:bg-[#1c2026] text-[#9aa4b2] hover:text-[#eef1f5] flex items-center justify-center"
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
              className="min-h-10 py-2 leading-6 px-3 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-sm text-[#eef1f5] max-w-[160px]"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id} className="bg-[#14171c]">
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
              className="h-10 w-10 rounded-lg bg-transparent hover:bg-[#1c2026] text-[#9aa4b2] hover:text-[#eef1f5] flex items-center justify-center"
            >
              <Settings2 className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Practice duration, history, audio & backup */}
        <div className="flex items-center gap-2">
          <span
            className="hidden sm:inline text-sm text-[#9aa4b2] tabular-nums mr-2"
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
            className="h-10 px-3 rounded-lg text-sm font-medium text-[#eef1f5] hover:bg-[#1c2026]"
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
            className="h-10 px-3 rounded-lg text-sm font-medium text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5] flex items-center gap-2"
          >
            {audioMode === 'muted' ? (
              <VolumeX className="w-4 h-4" strokeWidth={1.75} />
            ) : (
              <Volume2 className="w-4 h-4 text-[#10b981]" strokeWidth={1.75} />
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
            className="h-10 w-10 rounded-lg text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5] flex items-center justify-center"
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
            className="h-10 w-10 rounded-lg text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5] flex items-center justify-center"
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
