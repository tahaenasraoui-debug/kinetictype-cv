// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

  it('shows N/A for Finger form in keyboard-only mode and tracks typing + Ctrl+Backspace + AltGr', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByText('KineticType')).toBeInTheDocument();
    expect(screen.getByText('N/A')).toBeInTheDocument();

    // Load a custom snippet containing AltGr character '{'
    await user.click(screen.getByRole('button', { name: /Custom text/i }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    const textarea = screen.getByPlaceholderText(/Paste code, shell commands, or prose/i);
    await user.clear(textarea);
    fireEvent.change(textarea, { target: { value: 'let { a }' } });
    await user.click(screen.getByRole('button', { name: /Load text/i }));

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

  it('supports simulated hand tracking end-to-end from live Finger form to Post-Run Summary', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Custom text/i }));
    const textarea = screen.getByPlaceholderText(/Paste code, shell commands, or prose/i);
    fireEvent.change(textarea, { target: { value: 'hello world' } });
    await user.click(screen.getByRole('button', { name: /Load text/i }));

    await user.click(screen.getByRole('button', { name: /Simulate hands/i }));
    expect(screen.getByText(/Simulated hands/i)).toBeInTheDocument();

    // Type 10 chars (before completing the 11-char prompt) to inspect live Finger form
    const text = 'hello world';
    for (let i = 0; i < text.length - 1; i++) {
      fireEvent.keyDown(window, { key: text[i] });
    }
    expect(screen.queryByText('N/A')).not.toBeInTheDocument();

    // Complete final char -> transitions to AnalyticsReport
    fireEvent.keyDown(window, { key: text[text.length - 1] });
    expect(screen.getByText(/Run summary/i)).toBeInTheDocument();
    expect(screen.getByText(/Wrong-finger trajectory replay/i)).toBeInTheDocument();
  });

  it('opens accessible Calibration, History, and Profile modals and closes on Escape', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getAllByRole('button', { name: /^Calibrate$/i })[0]);
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /History/i }));
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Manage typist profiles/i }));
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('switches word languages including RTL Arabic and supports split/custom ZMK layouts via Layout studio', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Switch word language to Arabic -> auto-switches keyboard layout to ARABIC_101 & RTL
    const langSelect = screen.getByLabelText('Word language') as HTMLSelectElement;
    const layoutSelect = screen.getByLabelText('Keyboard Layout') as HTMLSelectElement;
    expect(langSelect.options).toHaveLength(60);
    await user.selectOptions(langSelect, 'ar');
    expect(langSelect.value).toBe('ar');
    expect(layoutSelect.value).toBe('ARABIC_101');
    expect(document.querySelector('[dir="rtl"]')).toBeInTheDocument();

    // Switch to French -> auto-switches to AZERTY_FR in LTR
    await user.selectOptions(langSelect, 'fr');
    expect(document.querySelector('[dir="ltr"]')).toBeInTheDocument();
    expect(layoutSelect.value).toBe('AZERTY_FR');

    // Switch back to English -> auto-switches back to QWERTY_ANSI
    await user.selectOptions(langSelect, 'en');
    expect(layoutSelect.value).toBe('QWERTY_ANSI');

    // Switch built-in layout to Corne 42 split
    await user.selectOptions(layoutSelect, 'SPLIT_CORNE_42');
    expect(layoutSelect.value).toBe('SPLIT_CORNE_42');

    // Open Layout studio, import a ZMK keymap, load into editor, and save
    await user.click(screen.getByRole('button', { name: /Edit keyboard layouts/i }));
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    await user.click(screen.getByRole('button', { name: /Import VIA \/ Vial \/ ZMK/i }));

    const importBox = screen.getByLabelText(/Paste VIA, Vial, KLE JSON, or ZMK keymap/i);
    fireEvent.change(importBox, {
      target: {
        value: `bindings = < &kp Q &kp W &kp F &kp P &kp J &kp L &kp U &kp Y >;`,
      },
    });
    await user.click(screen.getByRole('button', { name: /Load into visual editor/i }));

    const nameInput = screen.getByLabelText(/Layout name/i);
    fireEvent.change(nameInput, { target: { value: 'My ZMK Split' } });
    await user.click(screen.getByRole('button', { name: /Save & use layout/i }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(layoutSelect.options[layoutSelect.selectedIndex].textContent).toBe('My ZMK Split');
  });

  it('opens VIA/Vial/ZMK import directly from main button and layout dropdown and saves without detour', async () => {
    const user = userEvent.setup();
    render(<App />);

    const layoutSelect = screen.getByLabelText('Keyboard Layout') as HTMLSelectElement;

    // 1. Visible button on VirtualKeyboard opens Layout studio directly on the Import tab
    await user.click(screen.getByRole('button', { name: 'Import VIA/Vial/ZMK' }));
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByLabelText(/Paste VIA, Vial, KLE JSON, or ZMK keymap/i)).toBeInTheDocument();

    // Load ZMK sample, switch to Layer 1, rename, and save directly without Load into visual editor
    await user.click(screen.getByRole('button', { name: /Try ZMK \.keymap sample/i }));
    const layerSelect = screen.getByLabelText(/Import layer/i) as HTMLSelectElement;
    expect(layerSelect.options).toHaveLength(2);
    await user.selectOptions(layerSelect, '1');
    expect(layerSelect.value).toBe('1');

    const importedNameInput = screen.getByLabelText(/Imported layout name/i);
    fireEvent.change(importedNameInput, { target: { value: 'Corne Lower ZMK' } });
    await user.click(screen.getByRole('button', { name: /Save & use layout/i }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(layoutSelect.options[layoutSelect.selectedIndex].textContent).toBe('Corne Lower ZMK');
    const savedLayoutId = layoutSelect.value;

    // 2. Selecting "Import VIA / Vial / ZMK…" from the Keyboard Layout dropdown opens Import tab directly
    await user.selectOptions(layoutSelect, '__IMPORT_LAYOUT__');
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByLabelText(/Paste VIA, Vial, KLE JSON, or ZMK keymap/i)).toBeInTheDocument();
    expect(layoutSelect.value).toBe(savedLayoutId);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('supports Themes, 8 Code languages, Open-Source Books, Sound Studio, Command Palette, and Support modal', async () => {
    const user = userEvent.setup();
    render(<App />);

    // 1. Themes mode
    await user.click(screen.getByRole('button', { name: /^Themes$/i }));
    const themeSelect = screen.getByLabelText('Theme pack') as HTMLSelectElement;
    await user.selectOptions(themeSelect, 'cybersecurity');
    expect(screen.getByText(/Theme · Cybersecurity & Hardening/i)).toBeInTheDocument();

    // 2. Code mode (Rust)
    await user.click(screen.getByRole('button', { name: /^Code$/i }));
    await user.click(screen.getByRole('button', { name: /^Rust$/i }));
    expect(screen.getByText(/Rust snippet/i)).toBeInTheDocument();

    // 3. Open-source Books mode
    await user.click(screen.getByRole('button', { name: /^Books$/i }));
    const bookSelect = screen.getByLabelText('Open-source book') as HTMLSelectElement;
    await user.selectOptions(bookSelect, 'pride');
    expect(screen.getByText(/Pride and Prejudice · Chapter I/i)).toBeInTheDocument();

    // 4. Command palette via Ctrl+K
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.getByRole('dialog', { name: /Command palette/i })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // 5. Sound Studio preset switch
    await user.click(screen.getByRole('button', { name: /Sound studio/i }));
    expect(screen.getByRole('dialog', { name: /Sound studio/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Crisp high-frequency click-jacket/i }));
    await user.click(screen.getByRole('button', { name: /^Done$/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sound studio: Cherry/i })).toBeInTheDocument();

    // 6. Support modal lists only donation pages this build was given
    vi.stubEnv('VITE_BUYMEACOFFEE_URL', 'https://buymeacoffee.com/example');
    await user.click(screen.getByRole('button', { name: /Support KineticType CV/i }));
    expect(screen.getByRole('dialog', { name: /Support KineticType CV/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Buy Me a Coffee/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Ko-fi/i })).not.toBeInTheDocument();
    vi.unstubAllEnvs();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('supports Phase 3 competitions, leaderboard, account modal, and global stats bar', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Global stats bar should be visible without N/A fallbacks
    const statsBar = screen.getByRole('contentinfo', { name: /Global stats bar/i });
    expect(statsBar).toBeInTheDocument();
    expect(statsBar).toHaveTextContent(/\+1 verified keys/i);
    expect(statsBar).toHaveTextContent(/Everyone/i);
    expect(within(statsBar).queryByText('N/A')).not.toBeInTheDocument();

    // Switch to Compete category & choose Weekly Div. 2
    await user.click(screen.getAllByRole('button', { name: /^Compete$/i })[0]);
    await user.click(screen.getByRole('button', { name: /Weekly · Div\. 2/i }));
    expect(screen.getByText(/Div\. 2 · Weekly Round/i)).toBeInTheDocument();

    // Open Competitions modal and enter Monthly Championship
    await user.click(screen.getByRole('button', { name: /Open competitions/i }));
    expect(screen.getByRole('dialog', { name: /Competitions/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Enter Monthly Championship/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText(/Div\. 1 · Monthly Championship/i)).toBeInTheDocument();

    // Open Worldwide Leaderboard modal
    await user.click(screen.getByRole('button', { name: /Open worldwide leaderboard/i }));
    expect(screen.getByRole('dialog', { name: /Worldwide leaderboard/i })).toBeInTheDocument();
    expect(screen.getByText(/Worldwide \+1 Leaderboard/i)).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Open Cloud Account modal
    await user.click(screen.getByRole('button', { name: /Open cloud account/i }));
    expect(screen.getByRole('dialog', { name: /Account/i })).toBeInTheDocument();
    expect(screen.getByText(/Sign in or Register/i)).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('hides sign-in and leaderboards, and claims nothing global, when no API is configured', async () => {
    vi.stubEnv('DEV', false);
    const user = userEvent.setup();
    render(<App />);

    expect(screen.queryByRole('button', { name: /leaderboard/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /account|sign in/i })).not.toBeInTheDocument();
    const statsBar = screen.getByRole('contentinfo', { name: /Global stats bar/i });
    expect(statsBar).not.toHaveTextContent(/Everyone|online|percentile/i);
    expect(statsBar).toHaveTextContent(/Saved in this browser/i);

    // Contest prompts still work as local practice, without promising a ranking
    await user.click(screen.getByRole('button', { name: /Open competitions/i }));
    const dialog = screen.getByRole('dialog', { name: /Competitions/i });
    expect(dialog).not.toHaveTextContent(/Ranked standings/i);

    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    await user.type(screen.getByRole('textbox', { name: /Search commands/i }), 'leaderboard');
    expect(screen.getByText(/No matching command/i)).toBeInTheDocument();
    vi.unstubAllEnvs();
  });

  it('moves focus into dialogs, keeps Tab inside, and returns focus on close', async () => {
    const user = userEvent.setup();
    render(<App />);

    const history = screen.getByRole('button', { name: /^History$/i });
    history.focus();
    await user.keyboard('{Enter}');
    const dialog = screen.getByRole('dialog');
    await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement));
    for (let i = 0; i < 6; i++) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(history).toHaveFocus();
  });

  it('puts "Start next run" first after a run so Tab then Enter restarts', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Custom text/i }));
    fireEvent.change(screen.getByPlaceholderText(/Paste code, shell commands, or prose/i), {
      target: { value: 'hi' },
    });
    await user.click(screen.getByRole('button', { name: /Load text/i }));
    fireEvent.keyDown(window, { key: 'h' });
    fireEvent.keyDown(window, { key: 'i' });

    expect(screen.getByRole('heading', { name: /Run summary/i })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: /Start next run/i })).toHaveFocus();
  });

  it('drills a single key when it is clicked in the mastery strip', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /^Practice V\b/i }));
    expect(screen.getByText(/Drilling V/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Weakness drill$/i }));
    expect(screen.queryByText(/Drilling V/i)).not.toBeInTheDocument();
  });

  it('accepts text from on-screen keyboards that send no usable key events', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Custom text/i }));
    fireEvent.change(screen.getByPlaceholderText(/Paste code, shell commands, or prose/i), {
      target: { value: 'hi there' },
    });
    await user.click(screen.getByRole('button', { name: /Load text/i }));
    const sink = screen.getByLabelText(/Typing input/i);
    fireEvent.keyDown(sink, { key: 'Unidentified' });
    fireEvent.input(sink, { target: { value: 'h' }, inputType: 'insertText', data: 'h' });
    expect(screen.getByText('1/8')).toBeInTheDocument();
  });
});
