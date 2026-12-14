import React from 'react';
import { Coffee, ExternalLink, Heart, Server, ShieldCheck, Trophy, X } from 'lucide-react';

export interface SupportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SUPPORT_CHANNELS = [
  {
    name: 'Buy Me a Coffee',
    description: 'One-off coffee tip to keep servers fast and ad-free.',
    href:
      (import.meta.env.VITE_BUYMEACOFFEE_URL as string | undefined) || 'https://buymeacoffee.com',
  },
  {
    name: 'Ko-fi Tip Jar',
    description: 'Zero-platform-fee community tips for database & contest hosting.',
    href: (import.meta.env.VITE_KOFI_URL as string | undefined) || 'https://ko-fi.com',
  },
  {
    name: 'GitHub Sponsors',
    description: 'Monthly open-source sponsorship for KineticType CV.',
    href:
      (import.meta.env.VITE_GITHUB_SPONSORS_URL as string | undefined) ||
      'https://github.com/sponsors',
  },
];

export const SupportModal: React.FC<SupportModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Support KineticType CV"
      className="modal-backdrop"
      onClick={onClose}
    >
      <div className="modal-panel max-w-lg space-y-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Coffee className="w-5 h-5 text-accent shrink-0" strokeWidth={1.75} />
            <h2 className="text-lg font-semibold text-ink">Support KineticType CV</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close support dialog"
            className="btn-icon"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        <p className="text-sm text-body">
          KineticType CV is free, privacy-first, and runs computer-vision tracking locally in your
          browser. Community tips fund the cloud infrastructure with zero ads or tracking:
        </p>

        <ul className="space-y-2.5 text-sm text-mute border-y border-hairline py-4">
          <li className="flex items-center gap-2.5">
            <Server className="w-4 h-4 text-accent shrink-0" strokeWidth={1.75} />
            <span>Global +1 verified keystroke counters &amp; cross-device profile sync</span>
          </li>
          <li className="flex items-center gap-2.5">
            <Trophy className="w-4 h-4 text-accent shrink-0" strokeWidth={1.75} />
            <span>Codeforces-style Daily, Weekly &amp; Monthly multi-language contests</span>
          </li>
          <li className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-accent shrink-0" strokeWidth={1.75} />
            <span>Anti-cheat verification &amp; public-domain book catalog hosting</span>
          </li>
        </ul>

        <div className="space-y-2.5">
          {SUPPORT_CHANNELS.map((ch) => (
            <a
              key={ch.name}
              href={ch.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 p-3.5 rounded-lg border border-hairline-strong bg-elevated hover:bg-card transition-colors"
            >
              <div>
                <div className="text-sm font-medium text-ink flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 text-accent" strokeWidth={1.75} />
                  <span>{ch.name}</span>
                </div>
                <div className="text-xs text-mute mt-0.5">{ch.description}</div>
              </div>
              <ExternalLink className="w-4 h-4 text-mute shrink-0" strokeWidth={1.75} />
            </a>
          ))}
        </div>

        <div className="flex justify-end">
          <button type="button" onClick={onClose} className="btn-primary">
            Back to typing
          </button>
        </div>
      </div>
    </div>
  );
};
