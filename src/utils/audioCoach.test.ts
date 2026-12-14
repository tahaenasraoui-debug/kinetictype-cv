import { describe, expect, it } from 'vitest';
import { SOUND_PRESETS, audioCoach } from './audioCoach';
import { encodeMonoWav, trimSilenceFromPcm, validateAudioUpload } from './soundStorage';

describe('audioCoach & soundStorage', () => {
  it('exposes 7 distinct built-in mechanical/acoustic presets and safely no-ops without AudioContext', () => {
    expect(SOUND_PRESETS.length).toBeGreaterThanOrEqual(7);
    expect(SOUND_PRESETS.some((p) => p.id === 'mx_blue')).toBe(true);
    expect(SOUND_PRESETS.some((p) => p.id === 'topre')).toBe(true);

    expect(() =>
      audioCoach.playKeystroke(
        {
          mode: 'all',
          preset: 'holy_panda',
          volume: 0.7,
          pitchJitter: 0.04,
          customSoundId: null,
          customSoundName: null,
        },
        'KeyA'
      )
    ).not.toThrow();
  });

  it('trims silence from recorded voice/mic PCM and encodes a valid mono WAV header', async () => {
    const sampleRate = 8000;
    const pcm = new Float32Array(2000);
    // Silence [0..499], burst [500..700], silence [701..1999]
    for (let i = 500; i <= 700; i++) {
      pcm[i] = Math.sin((i - 500) * 0.25) * 0.25;
    }

    const trimmed = trimSilenceFromPcm(pcm, sampleRate, 0.02);
    expect(trimmed.length).toBeGreaterThan(200);
    expect(trimmed.length).toBeLessThan(800);

    const wav = encodeMonoWav(trimmed, sampleRate);
    expect(wav.type).toBe('audio/wav');
    const bytes = new Uint8Array(await wav.arrayBuffer());
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...bytes.slice(8, 12))).toBe('WAVE');
  });

  it('validates audio upload file sizes and types', () => {
    const valid = new File([new Uint8Array(128)], 'thock.mp3', { type: 'audio/mpeg' });
    expect(validateAudioUpload(valid).ok).toBe(true);

    const empty = new File([], 'empty.mp3', { type: 'audio/mpeg' });
    expect(validateAudioUpload(empty).ok).toBe(false);

    const badType = new File([new Uint8Array(32)], 'script.js', { type: 'application/javascript' });
    expect(validateAudioUpload(badType).ok).toBe(false);
  });
});
