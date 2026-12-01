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
      className="modal-backdrop"
    >
      <div className="modal-panel max-w-md space-y-6">
        <div className="flex items-center justify-between gap-4">
          <h3 id="profile-modal-title" className="text-base font-semibold text-ink">
            Typist profiles
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile modal"
            className="btn-icon"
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
          <label className="block text-sm text-mute">
            New profile (keeps its own layout and calibration)
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              autoFocus
              placeholder="Desk mechanical 65% (work setup)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="field flex-1"
            />
            <button type="submit" className="btn-primary shrink-0">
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
          className="space-y-2 pt-4 border-t border-hairline"
        >
          <label className="block text-sm text-mute">
            Rename active profile ({activeUser.layout})
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={renameVal}
              onChange={(e) => setRenameVal(e.target.value)}
              className="field flex-1"
            />
            <button type="submit" className="btn-secondary shrink-0">
              Rename
            </button>
          </div>
        </form>

        {/* Delete active profile */}
        <div className="pt-4 border-t border-hairline flex items-center justify-between gap-4 text-sm">
          <span className="text-ash">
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
            className="btn-danger shrink-0"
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
