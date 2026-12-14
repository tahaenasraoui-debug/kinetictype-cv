import React, { useState } from 'react';
import { Award, Heart, Loader2, LogOut, ShieldCheck, User, X } from 'lucide-react';
import type { CloudUser } from '../utils/apiClient';
import { loginAccount, logoutAccount, registerAccount } from '../utils/apiClient';
import { formatHours } from '../utils/uiHelpers';

export interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  cloudUser: CloudUser | null;
  onAuthChanged: (user: CloudUser | null) => void;
}

export const AccountModal: React.FC<AccountModalProps> = ({
  isOpen,
  onClose,
  cloudUser,
  onAuthChanged,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [handle, setHandle] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    const fn = mode === 'register' ? registerAccount : loginAccount;
    const res = await fn(handle.trim(), password);
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setPassword('');
    onAuthChanged(res.data.user);
    onClose();
  };

  const handleSignOut = async () => {
    setSubmitting(true);
    await logoutAccount();
    setSubmitting(false);
    onAuthChanged(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Account"
      className="modal-backdrop"
      onClick={onClose}
    >
      <div className="modal-panel max-w-md space-y-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <User className="w-5 h-5 text-accent" strokeWidth={1.75} />
            <h2 className="text-lg font-semibold text-ink">
              {cloudUser ? 'Cloud Account' : 'Sign in or Register'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="btn-icon"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {cloudUser ? (
          <div className="space-y-4">
            <div className="p-4 rounded-lg border border-hairline-strong bg-elevated space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-base font-semibold text-ink font-mono">
                  @{cloudUser.handle}
                </span>
                <span className="text-xs px-2 py-0.5 rounded-md bg-accent-soft text-accent border border-accent-border tabular-nums">
                  {cloudUser.eloRating} · {cloudUser.ratingTier}
                </span>
              </div>
              {cloudUser.supporterTier && (
                <div className="text-xs text-accent inline-flex items-center gap-1">
                  <Heart className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{cloudUser.supporterTier}</span>
                </div>
              )}
              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-hairline text-xs tabular-nums">
                <div>
                  <div className="text-mute">+1 Verified Keys</div>
                  <div className="text-ink font-semibold mt-0.5">
                    {cloudUser.verifiedKeystrokes.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-mute">Best WPM</div>
                  <div className="text-ink font-semibold mt-0.5">{cloudUser.bestWpm}</div>
                </div>
                <div>
                  <div className="text-mute">Practiced</div>
                  <div className="text-ink font-semibold mt-0.5">
                    {formatHours(cloudUser.cumulativeSeconds)}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={submitting}
                className="btn-danger"
              >
                <LogOut className="w-4 h-4" strokeWidth={1.75} />
                <span>Sign out</span>
              </button>
              <button type="button" onClick={onClose} className="btn-primary">
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                }}
                className={mode === 'login' ? 'btn-tab-active flex-1' : 'btn-tab flex-1'}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMsg(null);
                }}
                className={mode === 'register' ? 'btn-tab-active flex-1' : 'btn-tab flex-1'}
              >
                Create account
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-lg bg-danger-soft border border-danger-border text-sm text-danger">
                {errorMsg}
              </div>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs text-mute">Handle (3-24 letters, numbers, _, -)</span>
              <input
                type="text"
                required
                minLength={3}
                maxLength={24}
                autoComplete="username"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="kinetic_typist"
                className="field w-full font-mono"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs text-mute">Password (min 8 characters)</span>
              <input
                type="password"
                required
                minLength={8}
                maxLength={128}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="field w-full"
              />
            </label>

            <p className="text-xs text-ash flex items-start gap-2">
              <ShieldCheck
                className="w-4 h-4 text-accent shrink-0 mt-0.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>
                Only camera-verified runs submit +1 keystrokes globally. Raw webcam frames stay
                strictly in your browser.
              </span>
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button type="button" onClick={onClose} className="btn-ghost">
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="btn-primary">
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Award className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>
                  {submitting
                    ? mode === 'register'
                      ? 'Creating account…'
                      : 'Signing in…'
                    : mode === 'register'
                      ? 'Create account'
                      : 'Sign in'}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
