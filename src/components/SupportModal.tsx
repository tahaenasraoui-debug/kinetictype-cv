import React from 'react';
import { Coffee, ExternalLink, X } from 'lucide-react';

export interface SupportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const REPO_URL = 'https://github.com/tahaenasraoui-debug/kinetictype-cv';

/** Donation pages appear only when the build is given their address. */
function getSupportLinks() {
  const buyMeACoffee = import.meta.env.VITE_BUYMEACOFFEE_URL as string | undefined;
  const koFi = import.meta.env.VITE_KOFI_URL as string | undefined;
  const sponsors = import.meta.env.VITE_GITHUB_SPONSORS_URL as string | undefined;
  return [
    { name: 'Buy Me a Coffee', description: 'Send a one-off tip.', href: buyMeACoffee },
    { name: 'Ko-fi', description: 'Send a one-off tip.', href: koFi },
    {
      name: 'GitHub Sponsors',
      description: 'Sponsor development each month.',
      href: sponsors,
    },
    {
      name: 'Star the project on GitHub',
      description: 'Helps other typists find it.',
      href: REPO_URL,
    },
    {
      name: 'Report a problem or suggest an idea',
      description: 'Bug reports with your keyboard and browser help most.',
      href: `${REPO_URL}/issues/new`,
    },
  ].filter((link): link is typeof link & { href: string } => Boolean(link.href));
}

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
      <div className="modal-panel max-w-lg space-y-5" onClick={(e) => e.stopPropagation()}>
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
          KineticType CV is free and open source. Hand tracking runs on your device, and camera
          video never leaves it.
        </p>

        <ul className="divide-y divide-hairline border-y border-hairline">
          {getSupportLinks().map((link) => (
            <li key={link.name}>
              <a
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 py-3 px-2 -mx-2 rounded-lg hover:bg-elevated transition-colors"
              >
                <span>
                  <span className="block text-sm font-medium text-ink">{link.name}</span>
                  <span className="block text-xs text-mute mt-0.5">{link.description}</span>
                </span>
                <ExternalLink className="w-4 h-4 text-mute shrink-0" strokeWidth={1.75} />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
