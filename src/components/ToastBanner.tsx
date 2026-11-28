import React from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

export interface ToastMessage {
  kind: 'success' | 'error';
  text: string;
}

export interface ToastBannerProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export const ToastBanner: React.FC<ToastBannerProps> = ({ toast, onDismiss }) => {
  if (!toast) return null;

  return (
    <div
      role="status"
      className={`fixed bottom-4 left-4 z-50 max-w-sm px-4 py-3 rounded-xl border shadow-2xl flex items-center gap-2.5 text-xs ${
        toast.kind === 'success'
          ? 'bg-zinc-900 border-emerald-500/40 text-emerald-300'
          : 'bg-zinc-900 border-rose-500/40 text-rose-300'
      }`}
    >
      {toast.kind === 'success' ? (
        <CheckCircle2 className="w-4 h-4 shrink-0" />
      ) : (
        <AlertCircle className="w-4 h-4 shrink-0" />
      )}
      <span className="flex-1">{toast.text}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="p-0.5 text-zinc-400 hover:text-white"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
