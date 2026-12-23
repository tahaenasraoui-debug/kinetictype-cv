import { useCallback, useEffect, useRef, useState } from 'react';
import type { HandLandmarker as HandLandmarkerType } from '@mediapipe/tasks-vision';
import type {
  CalibrationQuad,
  CameraOrientation,
  FingerId,
  HandLandmarkFrame,
  KeyDef,
  Point2D,
  Point3D,
} from '../types';
import { MEDIAPIPE_WASM_VERSION } from '../utils/constants';
import { DemoHandSimulator } from '../utils/demoHandSimulator';
import { HandRingBuffer, assignHandLandmarks } from '../utils/sensorFusion';

/** Consecutive failed detections before tracking is declared broken (about half a second). */
const MAX_DETECT_FAILURES = 30;

const CAMERA_ERRORS: Record<string, string> = {
  NotAllowedError: 'Camera access is blocked. Allow it in your browser’s site settings.',
  NotFoundError: 'No camera found. Connect one and try again.',
  NotReadableError: 'Another app is using the camera. Close it and try again.',
};

function describeCameraError(err: unknown): string {
  // DOMException is not an Error instance in every browser, so read the fields directly
  const { name = '', message = '' } = (err ?? {}) as { name?: string; message?: string };
  return CAMERA_ERRORS[name] ?? (message || 'The camera could not be started.');
}

export type TrackerStatus = 'idle' | 'loading' | 'active' | 'fallback';

export interface UseHandTrackerOptions {
  orientationRef: React.RefObject<CameraOrientation>;
  homeCentersRef: React.RefObject<Record<FingerId, Point2D>>;
  quadRef: React.RefObject<CalibrationQuad>;
}

export function useHandTracker({ orientationRef, homeCentersRef, quadRef }: UseHandTrackerOptions) {
  const [status, setStatus] = useState<TrackerStatus>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fps, setFps] = useState<number>(0);
  const [delegate, setDelegate] = useState<'GPU' | 'CPU' | null>(null);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const landmarkerRef = useRef<HandLandmarkerType | null>(null);
  const landmarkerDelegateRef = useRef<'GPU' | 'CPU'>('GPU');
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const rvfcRef = useRef<number | null>(null);
  const demoRafRef = useRef<number | null>(null);
  const demoSimRef = useRef<DemoHandSimulator | null>(null);
  const ringBufferRef = useRef<HandRingBuffer>(new HandRingBuffer(180));
  const latestFrameRef = useRef<HandLandmarkFrame | null>(null);
  const isMountedRef = useRef<boolean>(true);
  const startSeqRef = useRef<number>(0);

  const refreshDevices = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const list = await navigator.mediaDevices.enumerateDevices();
      if (!isMountedRef.current) return;
      setDevices(list.filter((d) => d.kind === 'videoinput'));
    } catch {
      // Ignore permission/device enumeration failures
    }
  }, []);

  useEffect(() => {
    const md = navigator.mediaDevices;
    if (!md) return;
    const syncDevices = () => {
      void refreshDevices();
    };
    syncDevices();
    md.addEventListener?.('devicechange', syncDevices);
    return () => {
      md.removeEventListener?.('devicechange', syncDevices);
    };
  }, [refreshDevices]);

  const createFpsMeter = useCallback((startTs: number) => {
    let frameCounter = 0;
    let lastFpsTs = startTs;
    return (now: number) => {
      frameCounter += 1;
      if (now - lastFpsTs >= 1000) {
        setFps(Math.round((frameCounter * 1000) / (now - lastFpsTs)));
        frameCounter = 0;
        lastFpsTs = now;
      }
    };
  }, []);

  const releaseLoopsAndStream = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (demoRafRef.current !== null) {
      cancelAnimationFrame(demoRafRef.current);
      demoRafRef.current = null;
    }
    if (rvfcRef.current !== null) {
      const video = videoRef.current;
      if (video && typeof video.cancelVideoFrameCallback === 'function') {
        video.cancelVideoFrameCallback(rvfcRef.current);
      }
      rvfcRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    demoSimRef.current = null;
  }, []);

  const stopCamera = useCallback(() => {
    startSeqRef.current += 1;
    releaseLoopsAndStream();
    latestFrameRef.current = null;
    ringBufferRef.current.clear();
    setIsDemoMode(false);
    setDelegate(null);
    setStatus('idle');
    setFps(0);
  }, [releaseLoopsAndStream]);

  const failCamera = useCallback(
    (message: string) => {
      stopCamera();
      setErrorMsg(message);
      setStatus('fallback');
    },
    [stopCamera]
  );

  const startDemoMode = useCallback(() => {
    startSeqRef.current += 1;
    const seq = startSeqRef.current;
    releaseLoopsAndStream();
    ringBufferRef.current.clear();

    const sim = new DemoHandSimulator(homeCentersRef.current);
    demoSimRef.current = sim;
    const now = performance.now();
    const initialFrame = sim.step(now, homeCentersRef.current, quadRef.current);
    ringBufferRef.current.push(initialFrame);
    latestFrameRef.current = initialFrame;

    setIsDemoMode(true);
    setDelegate(null);
    setErrorMsg(null);
    setStatus('active');
    setFps(60);

    const recordDemoFrame = createFpsMeter(now);

    const tickDemo = () => {
      if (!isMountedRef.current || startSeqRef.current !== seq || !demoSimRef.current) return;
      const t = performance.now();
      const frame = demoSimRef.current.step(t, homeCentersRef.current, quadRef.current);
      ringBufferRef.current.push(frame);
      latestFrameRef.current = frame;
      recordDemoFrame(t);

      demoRafRef.current = requestAnimationFrame(tickDemo);
    };

    demoRafRef.current = requestAnimationFrame(tickDemo);
  }, [createFpsMeter, homeCentersRef, quadRef, releaseLoopsAndStream]);

  const notifyDemoKeystroke = useCallback(
    (keyDef: KeyDef) => {
      if (!demoSimRef.current) return;
      const now = performance.now();
      demoSimRef.current.triggerStrike(keyDef, homeCentersRef.current, now, true);
      const strikeFrame = demoSimRef.current.step(now, homeCentersRef.current, quadRef.current);
      ringBufferRef.current.push(strikeFrame);
      latestFrameRef.current = strikeFrame;
    },
    [homeCentersRef, quadRef]
  );

  const startCamera = useCallback(
    async (overrideDeviceId?: string | null) => {
      const startSeq = ++startSeqRef.current;
      releaseLoopsAndStream();
      ringBufferRef.current.clear();
      latestFrameRef.current = null;
      setIsDemoMode(false);
      setStatus('loading');
      setErrorMsg(null);

      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Webcam API unavailable in this browser context.');
        }

        const deviceId =
          overrideDeviceId !== undefined ? overrideDeviceId : orientationRef.current.deviceId;
        const videoConstraints: MediaTrackConstraints = {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 60 },
          ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
        };

        const requestStream = (video: MediaTrackConstraints) =>
          navigator.mediaDevices.getUserMedia({ video, audio: false });
        const stream = await requestStream(videoConstraints).catch((err: unknown) => {
          // The remembered camera may have been replaced; any other camera beats none
          const name = (err as { name?: string } | null)?.name;
          if (!deviceId || (name !== 'OverconstrainedError' && name !== 'NotFoundError')) throw err;
          const { deviceId: _missing, ...anyCamera } = videoConstraints;
          return requestStream(anyCamera);
        });

        if (!isMountedRef.current || startSeq !== startSeqRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        stream.getVideoTracks()[0]?.addEventListener('ended', () => {
          if (startSeq === startSeqRef.current) {
            failCamera('The camera was disconnected. Reconnect it, then enable it again.');
          }
        });
        void refreshDevices();

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        if (!isMountedRef.current || startSeq !== startSeqRef.current) {
          releaseLoopsAndStream();
          return;
        }

        if (!landmarkerRef.current) {
          const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
          const vision = await FilesetResolver.forVisionTasks(
            `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_WASM_VERSION}/wasm`
          );

          const modelAssetPath =
            'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

          const createWithDelegate = (targetDelegate: 'GPU' | 'CPU') =>
            HandLandmarker.createFromOptions(vision, {
              baseOptions: { modelAssetPath, delegate: targetDelegate },
              runningMode: 'VIDEO',
              numHands: 2,
              minHandDetectionConfidence: 0.55,
              minHandPresenceConfidence: 0.55,
              minTrackingConfidence: 0.55,
            });

          let activeDelegate: 'GPU' | 'CPU' = 'GPU';
          let landmarker: HandLandmarkerType;
          try {
            landmarker = await createWithDelegate('GPU');
          } catch {
            activeDelegate = 'CPU';
            landmarker = await createWithDelegate('CPU');
          }

          if (!isMountedRef.current || startSeq !== startSeqRef.current) {
            landmarker.close();
            releaseLoopsAndStream();
            return;
          }
          landmarkerRef.current = landmarker;
          landmarkerDelegateRef.current = activeDelegate;
        }
        setDelegate(landmarkerDelegateRef.current);

        if (!isMountedRef.current || startSeq !== startSeqRef.current) {
          releaseLoopsAndStream();
          return;
        }

        setStatus('active');

        let lastVideoTime = -1;
        let detectFailures = 0;
        const recordCameraFrame = createFpsMeter(performance.now());

        const processFrame = () => {
          const video = videoRef.current;
          const detector = landmarkerRef.current;
          if (!video || !detector || video.readyState < 2) return;

          const now = performance.now();
          if (video.currentTime === lastVideoTime) return;
          lastVideoTime = video.currentTime;

          let res: ReturnType<HandLandmarkerType['detectForVideo']>;
          try {
            res = detector.detectForVideo(video, now);
            detectFailures = 0;
          } catch {
            // One bad frame is survivable; a run of them means the detector itself is lost
            detectFailures += 1;
            if (detectFailures >= MAX_DETECT_FAILURES) {
              landmarkerRef.current = null;
              try {
                detector.close();
              } catch {
                // A lost GPU context can make close() throw too; there is nothing left to free
              }
              failCamera('Hand tracking stopped working. Enable the camera to restart it.');
            }
            return;
          }
          const landmarksList: Point3D[][] = (res.landmarks ?? []).map((lmList) =>
            lmList.map((p) => ({ x: p.x, y: p.y, z: p.z }))
          );
          const handednessLabels = (res.handednesses ?? []).map(
            (h) => h?.[0]?.categoryName ?? 'Right'
          );

          const { leftLandmarks, rightLandmarks } = assignHandLandmarks(
            landmarksList,
            handednessLabels,
            orientationRef.current
          );

          const frame: HandLandmarkFrame = {
            timestamp: now,
            leftLandmarks,
            rightLandmarks,
          };
          ringBufferRef.current.push(frame);
          latestFrameRef.current = frame;
          recordCameraFrame(now);
        };

        const videoEl = videoRef.current;
        if (videoEl && typeof videoEl.requestVideoFrameCallback === 'function') {
          const onVideoFrame = () => {
            if (!isMountedRef.current || startSeq !== startSeqRef.current) return;
            processFrame();
            rvfcRef.current = videoEl.requestVideoFrameCallback(onVideoFrame);
          };
          rvfcRef.current = videoEl.requestVideoFrameCallback(onVideoFrame);
        } else {
          const detectLoop = () => {
            if (!isMountedRef.current || startSeq !== startSeqRef.current) return;
            processFrame();
            rafRef.current = requestAnimationFrame(detectLoop);
          };
          rafRef.current = requestAnimationFrame(detectLoop);
        }
      } catch (err) {
        releaseLoopsAndStream();
        if (!isMountedRef.current || startSeq !== startSeqRef.current) return;
        setErrorMsg(describeCameraError(err));
        setDelegate(null);
        setStatus('fallback');
      }
    },
    [createFpsMeter, failCamera, orientationRef, refreshDevices, releaseLoopsAndStream]
  );

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      releaseLoopsAndStream();
      if (landmarkerRef.current) {
        landmarkerRef.current.close();
        landmarkerRef.current = null;
      }
    };
  }, [releaseLoopsAndStream]);

  return {
    status,
    errorMsg,
    fps,
    delegate,
    isDemoMode,
    devices,
    videoRef,
    ringBufferRef,
    latestFrameRef,
    startCamera,
    stopCamera,
    startDemoMode,
    notifyDemoKeystroke,
  };
}
