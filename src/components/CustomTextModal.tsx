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
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
    >
      <div className="bg-[#14171c] border border-[#3a4350] rounded-xl max-w-xl w-full p-6 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between gap-4">
          <h3 id="custom-modal-title" className="text-base font-semibold text-[#eef1f5]">
            Custom text drill
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close custom text modal"
            className="h-10 w-10 rounded-lg text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5] flex items-center justify-center"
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
          className="w-full p-3 rounded-lg bg-[#1c2026] border border-[#3a4350] font-mono text-sm text-[#eef1f5] placeholder:text-[#7f8a99]"
        />
        <div className="flex justify-end gap-2 text-sm">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-lg text-[#9aa4b2] hover:bg-[#1c2026] hover:text-[#eef1f5] font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onLoadIntoArena}
            className="h-10 px-4 rounded-lg bg-[#10b981] hover:bg-[#34d399] text-[#041f15] font-medium"
          >
            Load text
          </button>
        </div>
      </div>
    </div>
  );
};
