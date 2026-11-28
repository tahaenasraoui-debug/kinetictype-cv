import React, { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import type { UserProfile } from '../types';

export interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeUser: UserProfile;
  usersCount: number;
  onCreateProfile: (name: string) => void;
  onRenameProfile: (name: string) => void;
  onDeleteProfile: () => void;
}

const ProfileModalBody: React.FC<Omit<ProfileModalProps, 'isOpen'>> = ({
  onClose,
  activeUser,
  usersCount,
  onCreateProfile,
  onRenameProfile,
  onDeleteProfile,
}) => {
  const [newName, setNewName] = useState('');
  const [renameVal, setRenameVal] = useState(activeUser.name);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
    >
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-md w-full p-5 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 id="profile-modal-title" className="text-base font-bold text-white">
            Manage Typist Profiles
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile modal"
            className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Create New Profile */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newName.trim()) return;
            onCreateProfile(newName.trim());
            setNewName('');
            onClose();
          }}
          className="space-y-2"
        >
          <label className="block text-xs font-medium text-zinc-400">
            Create New Profile (each stores its own layout & calibration)
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              autoFocus
              placeholder="e.g., Taha (Mechanical 65%)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-sm text-white focus:outline-none focus:border-emerald-400"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Create
            </button>
          </div>
        </form>

        {/* Rename Active Profile */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!renameVal.trim()) return;
            onRenameProfile(renameVal.trim());
            onClose();
          }}
          className="space-y-2 pt-3 border-t border-zinc-800"
        >
          <label className="block text-xs font-medium text-zinc-400">
            Rename Active Profile ({activeUser.layout})
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={renameVal}
              onChange={(e) => setRenameVal(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-sm text-white focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-xs font-semibold flex items-center gap-1"
            >
              <Pencil className="w-3.5 h-3.5" />
              Rename
            </button>
          </div>
        </form>

        {/* Delete Active Profile */}
        <div className="pt-3 border-t border-zinc-800 flex items-center justify-between text-xs">
          <span className="text-zinc-500">
            {usersCount <= 1
              ? 'At least one profile is required.'
              : 'Deleting removes local history for this profile.'}
          </span>
          <button
            type="button"
            disabled={usersCount <= 1}
            onClick={() => {
              onDeleteProfile();
              onClose();
            }}
            className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-40 border border-rose-500/30 text-rose-300 font-medium flex items-center gap-1"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete Profile
          </button>
        </div>
      </div>
    </div>
  );
};

export const ProfileModal: React.FC<ProfileModalProps> = ({ isOpen, ...rest }) => {
  if (!isOpen) return null;
  return <ProfileModalBody key={rest.activeUser.id} {...rest} />;
};
