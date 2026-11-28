import React, { useRef } from 'react';
import {
  Clock,
  Download,
  Settings2,
  TrendingUp,
  Upload,
  User,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AudioMode, KeyboardLayoutId, UserProfile } from '../types';

function formatHours(seconds: number): string {
  return `${(seconds / 3600).toFixed(2)} hrs`;
}

export interface HeaderBarProps {
  isZenActive: boolean;
  users: UserProfile[];
  activeUser: UserProfile;
  liveRunSec: number;
  audioMode: AudioMode;
  onChangeLayout: (layout: KeyboardLayoutId) => void;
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
  liveRunSec,
  audioMode,
  onChangeLayout,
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
      className={`border-b border-zinc-800/90 bg-zinc-900/90 backdrop-blur sticky top-0 z-30 transition-opacity duration-300 ${
        isZenActive ? 'opacity-20 hover:opacity-100' : 'opacity-100'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 py-2 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 text-xs">
        {/* Brand + Layout Switcher */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 font-bold text-sm text-white">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-400 to-cyan-500 text-zinc-950 flex items-center justify-center font-mono font-black">
              KT
            </div>
            <span>
              KineticType <span className="text-cyan-400">CV</span>
            </span>
          </div>

          <select
            aria-label="Keyboard Layout"
            value={activeUser.layout}
            onChange={(e) => {
              const nextLayout = e.target.value as KeyboardLayoutId;
              e.currentTarget.blur();
              onChangeLayout(nextLayout);
            }}
            className="bg-zinc-800 border border-zinc-700 rounded-lg px-2 py-1 text-zinc-200 font-mono text-xs focus:outline-none focus:border-cyan-400"
          >
            <option value="QWERTY_ANSI">QWERTY (ANSI)</option>
            <option value="QWERTY_ISO">QWERTY (ISO)</option>
            <option value="AZERTY_FR">AZERTY (FR/MA)</option>
            <option value="QWERTZ_DE">QWERTZ (DE)</option>
            <option value="COLEMAK">Colemak</option>
            <option value="DVORAK">Dvorak</option>
          </select>
        </div>

        {/* Multi-User Profile Switcher & Cumulative Practice Hours */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-zinc-800/90 border border-zinc-700 rounded-xl px-2.5 py-1">
            <User className="w-3.5 h-3.5 text-emerald-400" />
            <select
              aria-label="Active User Profile"
              value={activeUser.id}
              onChange={(e) => {
                const nextId = e.target.value;
                e.currentTarget.blur();
                onSelectUser(nextId);
              }}
              className="bg-transparent text-zinc-100 font-medium focus:outline-none max-w-[130px]"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id} className="bg-zinc-900">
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
              title="Manage profiles (create, rename, delete)"
              aria-label="Manage typist profiles"
              className="p-0.5 rounded hover:bg-zinc-700 text-zinc-300"
            >
              <Settings2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div
            className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-zinc-800/60 border border-zinc-800 text-zinc-300"
            title="Local typist profiles stored in browser"
          >
            <Users className="w-3.5 h-3.5 text-cyan-400" />
            <span>
              <strong className="text-white font-mono">{users.length}</strong>{' '}
              {users.length === 1 ? 'Profile' : 'Profiles'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-zinc-800/60 border border-zinc-800 text-zinc-300 font-mono">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <span>
              You:{' '}
              <strong className="text-white">
                {formatHours(activeUser.cumulativeSeconds + liveRunSec)}
              </strong>
            </span>
            <span className="text-zinc-600">|</span>
            <span className="hidden sm:inline">
              Total:{' '}
              <strong className="text-cyan-300">
                {formatHours(totalAllUsersSec + liveRunSec)}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenProgress();
              }}
              className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 flex items-center gap-1"
            >
              <TrendingUp className="w-3.5 h-3.5 text-cyan-400" />
              <span>Progress</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onCycleAudio();
              }}
              title="Cycle Audio Coaching (Alerts Only / All Clicks / Muted)"
              className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 flex items-center gap-1"
            >
              {audioMode === 'muted' ? (
                <VolumeX className="w-3.5 h-3.5 text-zinc-500" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span className="capitalize">{audioMode}</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onExportBackup();
              }}
              title="Export JSON Backup"
              aria-label="Export JSON Backup"
              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-300"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                importInputRef.current?.click();
              }}
              title="Import JSON Backup"
              aria-label="Import JSON Backup"
              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-300"
            >
              <Upload className="w-3.5 h-3.5" />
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
      </div>
    </header>
  );
};
