import { useEffect, useRef } from 'react';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

const getOpenDialog = () => document.querySelector<HTMLElement>('[role="dialog"]');

function getFocusable(dialog: HTMLElement): HTMLElement[] {
  return Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => el.checkVisibility?.() ?? true
  );
}

/**
 * Moves focus into whichever dialog is open, keeps Tab inside it, and gives focus back to the
 * control that opened it. Mouse users get focus back on the page so they can type straight away.
 *
 * @param dialogKey identifies the open dialog, or null when none is open
 */
export function useDialogFocus(dialogKey: string | null) {
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onKeyDown = () => {
      const active = document.activeElement;
      if (!(active instanceof HTMLElement) || active.closest('[role="dialog"]')) return;
      openerRef.current = active === document.body ? null : active;
    };
    const onPointerDown = (e: PointerEvent) => {
      const inDialog = e.target instanceof Element && e.target.closest('[role="dialog"]');
      if (!inDialog) openerRef.current = null;
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, []);

  useEffect(() => {
    if (dialogKey === null) return;
    const dialog = getOpenDialog();
    if (dialog && !dialog.contains(document.activeElement)) {
      dialog.tabIndex = -1;
      dialog.focus({ preventScroll: true });
    }

    const trapTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const current = getOpenDialog();
      if (!current) return;
      const focusable = getFocusable(current);
      if (focusable.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      const isOutside = !current.contains(active);
      if (e.shiftKey && (active === first || active === current || isOutside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || isOutside)) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', trapTab);
    return () => {
      window.removeEventListener('keydown', trapTab);
      if (openerRef.current?.isConnected) openerRef.current.focus({ preventScroll: true });
    };
  }, [dialogKey]);
}
