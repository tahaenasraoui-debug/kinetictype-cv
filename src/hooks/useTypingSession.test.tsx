// @vitest-environment jsdom
import { act, cleanup, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DrillMode, HandLandmarkFrame, SessionSummary } from '../types';
import { computeHomography } from '../utils/homography';
import { buildKeyboardKeys, getHomeRowCenters } from '../utils/qwertyLayout';
import { HandRingBuffer } from '../utils/sensorFusion';
import {
  DEFAULT_DRILL_OPTIONS,
  DEFAULT_QUAD,
  DEFAULT_SOUND_SETTINGS,
  createDefaultProfile,
} from '../utils/storage';
import { type UseTypingSessionOptions, useTypingSession } from './useTypingSession';

const KEYS = buildKeyboardKeys('QWERTY_ANSI');

function setup(overrides: Partial<UseTypingSessionOptions> = {}, startMode: DrillMode = 'custom') {
  const onSessionComplete = vi.fn();
  const options: UseTypingSessionOptions = {
    activeUser: createDefaultProfile('Tester'),
    keys: KEYS,
    homeCenters: getHomeRowCenters(KEYS),
    homography: computeHomography(DEFAULT_QUAD),
    fineTune: { offsetX: 0, offsetY: 0, parallaxFactor: 0 },
    latencyOffsetMs: 0,
    trackerStatus: 'idle',
    isDemoMode: false,
    ringBufferRef: { current: new HandRingBuffer() },
    latestFrameRef: { current: null },
    notifyDemoKeystroke: () => {},
    customText: 'hi there',
    drillOptions: { ...DEFAULT_DRILL_OPTIONS },
    soundSettings: { ...DEFAULT_SOUND_SETTINGS, mode: 'muted' },
    isModalOpen: false,
    onToggleCalibration: () => {},
    onToggleZen: () => {},
    onSessionComplete,
    onPartialPractice: () => {},
    ...overrides,
  };
  const view = renderHook(() => useTypingSession(options));
  act(() => view.result.current.resetTest(startMode));
  const summary = () => onSessionComplete.mock.calls[0]?.[0] as SessionSummary;
  return { ...view, summary };
}

function type(text: string, target: Element | Window = window) {
  for (const ch of text) {
    const key = ch === '\n' ? 'Enter' : ch === '\t' ? 'Tab' : ch;
    fireEvent.keyDown(target, { key });
  }
}

describe('useTypingSession finger tracking', () => {
  afterEach(() => {
    cleanup();
    document.body.replaceChildren();
  });

  it('leaves finger form unmeasured when the camera sees no hands', () => {
    const buffer = new HandRingBuffer();
    const emptyFrame = (): HandLandmarkFrame => ({
      timestamp: performance.now(),
      leftLandmarks: null,
      rightLandmarks: null,
    });
    const { result, summary } = setup({
      trackerStatus: 'active',
      ringBufferRef: { current: buffer },
    });
    for (const ch of 'hi there') {
      buffer.push(emptyFrame());
      type(ch);
    }
    expect(result.current.runStatus).toBe('finished');
    expect(result.current.liveFormScore).toBeNull();
    expect(summary().formCompliancePct).toBeNull();
    expect(summary().antiCheat?.eligibleForGlobalLeaderboard).toBe(false);
    // The camera was on, so the report must not blame a missing camera
    expect(summary().antiCheat?.flags).toContain('low_cv_coverage');
    expect(summary().antiCheat?.flags).not.toContain('no_camera');
  });
});

describe('useTypingSession drills', () => {
  afterEach(cleanup);

  it('lets a tab-indented snippet be completed by typing it', () => {
    const { result, summary } = setup({
      customText: 'if x {\n\treturn\n}',
      drillOptions: { ...DEFAULT_DRILL_OPTIONS, autoIndentCode: false },
    });
    type('if x {\n\treturn\n}');
    expect(result.current.runStatus).toBe('finished');
    expect(summary().errorKeystrokes).toBe(0);
  });

  it('auto-indents tabs as well as spaces in code drills', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { result } = setup({}, 'code_go');
    const firstLine = result.current.promptText.split('\n')[0];
    type(`${firstLine}\n`);
    expect(result.current.promptText).toContain('\n\t');
    expect(result.current.typedText).toBe(`${firstLine}\n\t`);
    vi.restoreAllMocks();
  });
});

describe('useTypingSession keyboard access', () => {
  afterEach(() => {
    cleanup();
    document.body.replaceChildren();
  });

  const pressTab = () => fireEvent.keyDown(document.body, { key: 'Tab' });

  it('lets Tab move focus before a run, and keeps it for quick restart during one', () => {
    const { result } = setup();
    // fireEvent returns false when the handler called preventDefault
    expect(pressTab()).toBe(true);
    type('hi');
    expect(result.current.runStatus).toBe('running');
    expect(pressTab()).toBe(false);
    fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(result.current.runStatus).toBe('ready');
    expect(result.current.typedText).toBe('');
  });

  it('leaves Space and letters alone on focused controls', () => {
    const { result } = setup();
    const button = document.body.appendChild(document.createElement('button'));
    const select = document.body.appendChild(document.createElement('select'));
    button.focus();
    expect(fireEvent.keyDown(button, { key: ' ' })).toBe(true);
    select.focus();
    expect(fireEvent.keyDown(select, { key: 'h' })).toBe(true);
    expect(result.current.runStatus).toBe('ready');
  });

  it('starts a run from a focused button and hands the keyboard to the prompt', () => {
    const { result } = setup();
    const button = document.body.appendChild(document.createElement('button'));
    button.focus();
    type('h', button);
    expect(result.current.typedText).toBe('h');
    expect(document.activeElement).not.toBe(button);
  });
});
