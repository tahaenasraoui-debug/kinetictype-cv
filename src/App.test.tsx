// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import pkg from '../package.json';
import { App } from './App';
import { MEDIAPIPE_WASM_VERSION } from './utils/constants';

function installCanvasMock() {
  const noop = vi.fn();
  const ctxMock = {
    clearRect: noop,
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    drawImage: noop,
    fillRect: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    stroke: noop,
    fill: noop,
    arc: noop,
    fillText: noop,
    getImageData: () => ({ data: new Uint8ClampedArray(160 * 120 * 4) }),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    ctxMock as unknown as CanvasRenderingContext2D
  );
}

describe('KineticType CV App integration', () => {
  beforeEach(() => {
    localStorage.clear();
    installCanvasMock();
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('keeps MEDIAPIPE_WASM_VERSION synchronized with package.json', () => {
    expect(pkg.dependencies['@mediapipe/tasks-vision']).toBe(MEDIAPIPE_WASM_VERSION);
  });

  it('shows N/A for Form Score in Keystroke-Only mode and tracks typing + Ctrl+Backspace + AltGr', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByText('KineticType')).toBeInTheDocument();
    expect(screen.getByText('N/A')).toBeInTheDocument();

    // Load a custom snippet containing AltGr character '{'
    await user.click(screen.getByRole('button', { name: /Custom Text/i }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    const textarea = screen.getByPlaceholderText(/Paste any code snippet/i);
    await user.clear(textarea);
    fireEvent.change(textarea, { target: { value: 'let { a }' } });
    await user.click(screen.getByRole('button', { name: /Load Into Arena/i }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('0/9')).toBeInTheDocument();

    // Type 'let ' then delete 'let ' with Ctrl+Backspace
    for (const ch of ['l', 'e', 't', ' ']) {
      fireEvent.keyDown(window, { key: ch, code: `Key${ch.toUpperCase()}` });
    }
    expect(screen.getByText('4/9')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Backspace', ctrlKey: true });
    expect(screen.getByText('0/9')).toBeInTheDocument();

    // Type 'let {' where '{' is typed via AltGr (ctrlKey + altKey)
    for (const ch of ['l', 'e', 't', ' ']) {
      fireEvent.keyDown(window, { key: ch });
    }
    fireEvent.keyDown(window, {
      key: '{',
      code: 'Digit4',
      ctrlKey: true,
      altKey: true,
    });
    expect(screen.getByText('5/9')).toBeInTheDocument();
  });

  it('supports Demo CV Mode end-to-end from live Form Score to Post-Run Analytics Report', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Custom Text/i }));
    const textarea = screen.getByPlaceholderText(/Paste any code snippet/i);
    fireEvent.change(textarea, { target: { value: 'hello world' } });
    await user.click(screen.getByRole('button', { name: /Load Into Arena/i }));

    await user.click(screen.getByRole('button', { name: /Try CV Demo Mode/i }));
    expect(screen.getByText(/DEMO CV/i)).toBeInTheDocument();
    expect(screen.getByText(/CV DEMO/i)).toBeInTheDocument();

    // Type 10 chars (before completing the 11-char prompt) to inspect live Form Score
    const text = 'hello world';
    for (let i = 0; i < text.length - 1; i++) {
      fireEvent.keyDown(window, { key: text[i] });
    }
    expect(screen.queryByText('N/A')).not.toBeInTheDocument();

    // Complete final char -> transitions to AnalyticsReport
    fireEvent.keyDown(window, { key: text[text.length - 1] });
    expect(screen.getByText(/Demo CV Mode Diagnostics/i)).toBeInTheDocument();
    expect(screen.getByText(/Slow-Motion Mistake Skeleton Replay/i)).toBeInTheDocument();
  });

  it('opens accessible Calibration, Progress, and Profile modals and closes on Escape', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /^Calibrate$/i }));
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Progress/i }));
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Manage typist profiles/i }));
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
