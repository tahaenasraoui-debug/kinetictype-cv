import { MAX_CUSTOM_SOUND_BYTES } from './constants';

const DB_NAME = 'kinetictype-cv-audio';
const STORE_NAME = 'custom_sounds';
const DB_VERSION = 1;

const ALLOWED_AUDIO_EXTENSIONS = ['.mp3', '.wav', '.ogg', '.m4a', '.webm'];

export interface StoredCustomSound {
  id: string;
  name: string;
  blob: Blob;
}

export function validateAudioUpload(file: File): { ok: true } | { ok: false; error: string } {
  if (file.size <= 0) {
    return { ok: false, error: 'Selected audio file is empty.' };
  }
  if (file.size > MAX_CUSTOM_SOUND_BYTES) {
    return {
      ok: false,
      error: `Audio file exceeds the ${Math.round(MAX_CUSTOM_SOUND_BYTES / (1024 * 1024))} MB limit.`,
    };
  }
  const lowerName = file.name.toLowerCase();
  const hasAllowedExt = ALLOWED_AUDIO_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  const hasAudioMime = file.type.startsWith('audio/') || file.type === 'video/webm';
  if (!hasAudioMime && !hasAllowedExt) {
    return { ok: false, error: 'Unsupported audio format. Use MP3, WAV, OGG, or M4A.' };
  }
  return { ok: true };
}

export function trimSilenceFromPcm(
  samples: Float32Array,
  sampleRate: number,
  threshold = 0.02
): Float32Array {
  if (samples.length === 0 || sampleRate <= 0) return new Float32Array(0);

  let start = -1;
  let end = -1;
  for (let i = 0; i < samples.length; i++) {
    if (Math.abs(samples[i]) >= threshold) {
      if (start === -1) start = i;
      end = i;
    }
  }
  if (start === -1 || end < start) return new Float32Array(0);

  const prePad = Math.floor(sampleRate * 0.004);
  const postPad = Math.floor(sampleRate * 0.025);
  const maxKeystrokeSamples = Math.floor(sampleRate * 0.35);

  const sliceStart = Math.max(0, start - prePad);
  const sliceEnd = Math.min(samples.length, end + postPad + 1, sliceStart + maxKeystrokeSamples);
  const out = samples.slice(sliceStart, sliceEnd);

  // Normalize peak cleanly to 0.85 to avoid clipping
  let peak = 0;
  for (let i = 0; i < out.length; i++) {
    const abs = Math.abs(out[i]);
    if (abs > peak) peak = abs;
  }
  if (peak > 1e-4) {
    const scale = Math.min(8, 0.85 / peak);
    for (let i = 0; i < out.length; i++) {
      out[i] *= scale;
    }
  }
  return out;
}

export function encodeMonoWav(samples: Float32Array, sampleRate: number): Blob {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function openAudioDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveCustomSoundBlob(id: string, name: string, blob: Blob): Promise<boolean> {
  const db = await openAudioDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({ id, name, blob } satisfies StoredCustomSound);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function loadCustomSoundBlob(id: string): Promise<StoredCustomSound | null> {
  const db = await openAudioDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        db.close();
        const res = req.result as StoredCustomSound | undefined;
        resolve(res && res.blob instanceof Blob ? res : null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function deleteCustomSoundBlob(id: string): Promise<void> {
  const db = await openAudioDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
