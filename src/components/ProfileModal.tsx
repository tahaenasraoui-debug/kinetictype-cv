import React, { useState } from 'react';
import { X } from 'lucide-react';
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
      <div className="bg-[#14171c] border border-[#3a4350] rounded-xl max-w-md w-full p-6 space-y-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4">
          <h3 id="profile-modal-title" className="text-base font-semibold text-[#eef1f5]">
            Typist profiles
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile modal"
            className="h-10 w-10 rounded-lg text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5] flex items-center justify-center"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Create new profile */}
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
          <label className="block text-sm text-[#9aa4b2]">
            New profile (keeps its own layout and calibration)
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              autoFocus
              placeholder="Desk mechanical 65% — work setup"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="flex-1 h-10 px-3 rounded-lg bg-[#1c2026] border border-[#3a4350] text-sm text-[#eef1f5] placeholder:text-[#7f8a99]"
            />
            <button
              type="submit"
              className="h-10 px-4 rounded-lg bg-[#10b981] hover:bg-[#34d399] text-[#041f15] text-sm font-medium shrink-0"
            >
              Create profile
            </button>
          </div>
        </form>

        {/* Rename active profile */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!renameVal.trim()) return;
            onRenameProfile(renameVal.trim());
            onClose();
          }}
          className="space-y-2 pt-4 border-t border-[#252b34]"
        >
          <label className="block text-sm text-[#9aa4b2]">
            Rename active profile ({activeUser.layout})
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={renameVal}
              onChange={(e) => setRenameVal(e.target.value)}
              className="flex-1 h-10 px-3 rounded-lg bg-[#1c2026] border border-[#3a4350] text-sm text-[#eef1f5]"
            />
            <button
              type="submit"
              className="h-10 px-4 rounded-lg bg-[#1c2026] hover:bg-[#252b34] border border-[#3a4350] text-[#eef1f5] text-sm font-medium shrink-0"
            >
              Rename
            </button>
          </div>
        </form>

        {/* Delete active profile */}
        <div className="pt-4 border-t border-[#252b34] flex items-center justify-between gap-4 text-sm">
          <span className="text-[#7f8a99]">
            {usersCount <= 1
              ? 'At least 1 profile must remain.'
              : 'Deletes local history for this profile.'}
          </span>
          <button
            type="button"
            disabled={usersCount <= 1}
            onClick={() => {
              onDeleteProfile();
              onClose();
            }}
            className="h-10 px-4 rounded-lg bg-[#2b1518] hover:bg-[#3f1d22] disabled:opacity-40 border border-[#7f1d1d] text-[#fca5a5] font-medium shrink-0"
          >
            Delete profile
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
