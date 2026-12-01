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
      className={`fixed bottom-4 left-4 z-50 max-w-sm px-4 py-2.5 rounded-xl border shadow-xl flex items-center gap-3 text-sm ${
        toast.kind === 'success'
          ? 'bg-[#0e261c] border-accent-border text-accent'
          : 'bg-[#2b1417] border-danger-border text-danger'
      }`}
    >
      {toast.kind === 'success' ? (
        <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
      ) : (
        <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
      )}
      <span className="flex-1">{toast.text}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="btn-icon -mr-2 opacity-80 hover:opacity-100"
      >
        <X className="w-4 h-4" strokeWidth={1.75} />
      </button>
    </div>
  );
};
