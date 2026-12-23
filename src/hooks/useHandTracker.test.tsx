// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildKeyboardKeys, getHomeRowCenters } from '../utils/qwertyLayout';
import { DEFAULT_CAMERA_ORIENTATION, DEFAULT_QUAD } from '../utils/storage';
import { useHandTracker } from './useHandTracker';

vi.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: { forVisionTasks: async () => ({}) },
  HandLandmarker: {
    createFromOptions: async () => ({ close: () => {}, detectForVideo: () => ({ landmarks: [] }) }),
  },
}));

class FakeTrack extends EventTarget {
  stop = vi.fn();
}

let track: FakeTrack;
const getUserMedia = vi.fn();

function setup(deviceId: string | null = null) {
  return renderHook(() =>
    useHandTracker({
      orientationRef: { current: { ...DEFAULT_CAMERA_ORIENTATION, deviceId } },
      homeCentersRef: { current: getHomeRowCenters(buildKeyboardKeys('QWERTY_ANSI')) },
      quadRef: { current: DEFAULT_QUAD },
    })
  );
}

describe('useHandTracker camera lifecycle', () => {
  beforeEach(() => {
    vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1);
    getUserMedia.mockReset().mockImplementation(async () => {
      track = new FakeTrack();
      return { getTracks: () => [track], getVideoTracks: () => [track] };
    });
    vi.stubGlobal('navigator', {
      userAgent: 'test',
      mediaDevices: { getUserMedia, enumerateDevices: async () => [] },
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('falls back to keyboard-only with a reason when the camera is unplugged', async () => {
    const { result } = setup();
    await act(() => result.current.startCamera());
    expect(result.current.status).toBe('active');
    act(() => {
      track.dispatchEvent(new Event('ended'));
    });
    expect(result.current.status).toBe('fallback');
    expect(result.current.errorMsg).toMatch(/disconnected/i);
    expect(result.current.latestFrameRef.current).toBeNull();
  });

  it('still reports the GPU/CPU delegate after stopping and restarting', async () => {
    const { result } = setup();
    await act(() => result.current.startCamera());
    expect(result.current.delegate).toBe('GPU');
    act(() => result.current.stopCamera());
    await act(() => result.current.startCamera());
    expect(result.current.delegate).toBe('GPU');
  });

  it('uses another camera when the remembered one is gone', async () => {
    getUserMedia.mockRejectedValueOnce(new DOMException('', 'OverconstrainedError'));
    const { result } = setup('old-camera');
    await act(() => result.current.startCamera());
    expect(result.current.status).toBe('active');
    expect(getUserMedia).toHaveBeenCalledTimes(2);
  });

  it('explains a blocked camera in plain words', async () => {
    getUserMedia.mockRejectedValueOnce(new DOMException('', 'NotAllowedError'));
    const { result } = setup();
    await act(() => result.current.startCamera());
    expect(result.current.status).toBe('fallback');
    expect(result.current.errorMsg).toMatch(/blocked/i);
  });
});
