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
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-xl w-full p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 id="custom-modal-title" className="text-base font-bold text-white">
            Custom Text / Code Drill
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close custom text modal"
            className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <textarea
          rows={6}
          autoFocus
          value={customText}
          onChange={(e) => onChangeCustomText(e.target.value)}
          placeholder="Paste any code snippet, shell command sequence, or prose..."
          className="w-full p-3 rounded-xl bg-zinc-950 border border-zinc-700 font-mono text-xs text-zinc-100 focus:outline-none focus:border-cyan-400"
        />
        <div className="flex justify-end gap-2 text-xs">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onLoadIntoArena}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
          >
            Load Into Arena
          </button>
        </div>
      </div>
    </div>
  );
};
