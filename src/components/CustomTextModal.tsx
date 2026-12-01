import React from 'react';
import { X } from 'lucide-react';

export interface CustomTextModalProps {
  isOpen: boolean;
  customText: string;
  onChangeCustomText: (text: string) => void;
  onClose: () => void;
  onLoadIntoArena: () => void;
}

export const CustomTextModal: React.FC<CustomTextModalProps> = ({
  isOpen,
  customText,
  onChangeCustomText,
  onClose,
  onLoadIntoArena,
}) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-modal-title"
      className="modal-backdrop"
    >
      <div className="modal-panel max-w-xl space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h3 id="custom-modal-title" className="text-base font-semibold text-ink">
            Custom text drill
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close custom text modal"
            className="btn-icon"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
        <textarea
          rows={6}
          autoFocus
          value={customText}
          onChange={(e) => onChangeCustomText(e.target.value)}
          placeholder="Paste code, shell commands, or prose to practice..."
          className="field w-full p-3 font-mono"
        />
        <div className="flex justify-end gap-2 text-sm">
          <button type="button" onClick={onClose} className="btn-ghost">
            Cancel
          </button>
          <button type="button" onClick={onLoadIntoArena} className="btn-primary">
            Load text
          </button>
        </div>
      </div>
    </div>
  );
};
