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
          ? 'bg-[#0f2922] border-[#14532d] text-[#86efac]'
          : 'bg-[#2b1518] border-[#7f1d1d] text-[#fca5a5]'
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
        className="h-10 w-10 -mr-2 rounded-lg opacity-80 hover:opacity-100 flex items-center justify-center shrink-0"
      >
        <X className="w-4 h-4" strokeWidth={1.75} />
      </button>
    </div>
  );
};
