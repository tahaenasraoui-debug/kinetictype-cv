import type { AudioMode, SoundPresetId, SoundSettings } from '../types';

export interface SoundPresetDefinition {
  id: Exclude<SoundPresetId, 'custom'>;
  name: string;
  feel: string;
  description: string;
}

export const SOUND_PRESETS: SoundPresetDefinition[] = [
  {
    id: 'coach',
    name: 'Classic Coach',
    feel: 'Minimal',
    description: 'Clean studio click designed to keep cadence focus without acoustic clutter.',
  },
  {
    id: 'mx_blue',
    name: 'Cherry MX Blue',
    feel: 'Clicky',
    description: 'Crisp high-frequency click-jacket snap followed by a bright bottom-out.',
  },
  {
    id: 'mx_brown',
    name: 'Cherry MX Brown',
    feel: 'Tactile',
    description: 'Balanced mid-range bump with a soft muted housing return.',
  },
  {
    id: 'gateron_black',
    name: 'Gateron Ink Black',
    feel: 'Linear Thock',
    description: 'Deep, lubricated linear bottom-out with subdued top-out resonance.',
  },
  {
    id: 'holy_panda',
    name: 'Holy Panda',
    feel: 'Poppy Tactile',
    description: 'Snappy, marbly tactile bump with a crisp mid-high housing snap.',
  },
  {
    id: 'topre',
    name: 'Topre 45g',
    feel: 'Electro-Capacitive',
    description: 'Warm, cushioned rubber-dome thock with round low-end body.',
  },
  {
    id: 'typewriter',
    name: 'Mechanical Typewriter',
    feel: 'Vintage',
    description: 'Sharp metallic hammer strike with a subtle carriage bell chime on Enter.',
  },
];

interface SynthProfile {
  oscType: OscillatorType;
  startFreq: number;
  endFreq: number;
  freqDur: number;
  gainPeak: number;
  decayDur: number;
  clickGain: number;
  clickFilterFreq: number;
}

const SYNTH_PROFILES: Record<Exclude<SoundPresetId, 'custom'>, SynthProfile> = {
  coach: {
    oscType: 'triangle',
    startFreq: 520,
    endFreq: 180,
    freqDur: 0.025,
    gainPeak: 0.05,
    decayDur: 0.028,
    clickGain: 0,
    clickFilterFreq: 2000,
  },
  mx_blue: {
    oscType: 'square',
    startFreq: 1450,
    endFreq: 340,
    freqDur: 0.018,
    gainPeak: 0.04,
    decayDur: 0.024,
    clickGain: 0.09,
    clickFilterFreq: 4200,
  },
  mx_brown: {
    oscType: 'triangle',
    startFreq: 420,
    endFreq: 145,
    freqDur: 0.028,
    gainPeak: 0.055,
    decayDur: 0.032,
    clickGain: 0.035,
    clickFilterFreq: 2100,
  },
  gateron_black: {
    oscType: 'sine',
    startFreq: 240,
    endFreq: 78,
    freqDur: 0.042,
    gainPeak: 0.09,
    decayDur: 0.048,
    clickGain: 0.022,
    clickFilterFreq: 950,
  },
  holy_panda: {
    oscType: 'triangle',
    startFreq: 680,
    endFreq: 160,
    freqDur: 0.03,
    gainPeak: 0.075,
    decayDur: 0.038,
    clickGain: 0.05,
    clickFilterFreq: 2700,
  },
  topre: {
    oscType: 'sine',
    startFreq: 290,
    endFreq: 92,
    freqDur: 0.048,
    gainPeak: 0.095,
    decayDur: 0.055,
    clickGain: 0.015,
    clickFilterFreq: 1100,
  },
  typewriter: {
    oscType: 'sawtooth',
    startFreq: 980,
    endFreq: 220,
    freqDur: 0.032,
    gainPeak: 0.045,
    decayDur: 0.04,
    clickGain: 0.1,
    clickFilterFreq: 3600,
  },
};

function keyRoleScale(keyCode?: string): { freqMult: number; gainMult: number; isEnter: boolean } {
  if (keyCode === 'Space' || keyCode === 'SpaceLeft') {
    return { freqMult: 0.72, gainMult: 1.2, isEnter: false };
  }
  if (keyCode === 'Enter') {
    return { freqMult: 0.82, gainMult: 1.15, isEnter: true };
  }
  if (keyCode === 'Backspace' || keyCode === 'ShiftLeft' || keyCode === 'ShiftRight') {
    return { freqMult: 0.86, gainMult: 1.08, isEnter: false };
  }
  return { freqMult: 1, gainMult: 1, isEnter: false };
}

class AudioCoachEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private customBuffer: AudioBuffer | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.03);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private playTone(
    ctx: AudioContext,
    startAt: number,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    freqDur: number,
    peakGain: number,
    gainDur: number,
    stopDur: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), startAt);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startAt + freqDur);
    gain.gain.setValueAtTime(Math.max(0.001, peakGain), startAt);
    gain.gain.exponentialRampToValueAtTime(0.0005, startAt + gainDur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startAt);
    osc.stop(startAt + stopDur);
  }

  private playNoiseBurst(
    ctx: AudioContext,
    startAt: number,
    filterFreq: number,
    peakGain: number
  ): void {
    if (
      typeof ctx.createBiquadFilter !== 'function' ||
      typeof ctx.createBufferSource !== 'function'
    ) {
      return;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, startAt);
    filter.Q.setValueAtTime(1.6, startAt);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.001, peakGain), startAt);
    gain.gain.exponentialRampToValueAtTime(0.0005, startAt + 0.028);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(startAt);
  }

  async loadCustomAudioBlob(blob: Blob): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx || typeof ctx.decodeAudioData !== 'function') return false;
    try {
      const arrayBuf = await blob.arrayBuffer();
      this.customBuffer = await ctx.decodeAudioData(arrayBuf.slice(0));
      return true;
    } catch {
      return false;
    }
  }

  clearCustomAudio(): void {
    this.customBuffer = null;
  }

  hasCustomAudio(): boolean {
    return this.customBuffer !== null;
  }

  playKeystroke(settings: SoundSettings, keyCode?: string, forcePreview = false): void {
    if (!forcePreview && settings.mode !== 'all') return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const vol = Math.min(1, Math.max(0, settings.volume));
    if (vol <= 0.001) return;

    const jitter = (Math.random() * 2 - 1) * Math.min(0.2, Math.max(0, settings.pitchJitter));
    const role = keyRoleScale(keyCode);

    if (settings.preset === 'custom' && this.customBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.customBuffer;
      src.playbackRate.value = Math.max(0.65, Math.min(1.5, role.freqMult + jitter));
      const gain = ctx.createGain();
      gain.gain.value = vol * role.gainMult;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start(now, 0, Math.min(0.4, this.customBuffer.duration));
      return;
    }

    const profileKey = settings.preset === 'custom' ? 'coach' : settings.preset;
    const prof = SYNTH_PROFILES[profileKey] ?? SYNTH_PROFILES.coach;
    const pitchMult = Math.max(0.6, role.freqMult * (1 + jitter));

    this.playTone(
      ctx,
      now,
      prof.oscType,
      prof.startFreq * pitchMult,
      prof.endFreq * pitchMult,
      prof.freqDur,
      prof.gainPeak * vol * role.gainMult,
      prof.decayDur,
      prof.decayDur + 0.01
    );

    if (prof.clickGain > 0) {
      this.playNoiseBurst(
        ctx,
        now,
        prof.clickFilterFreq * pitchMult,
        prof.clickGain * vol * role.gainMult
      );
    }

    if (profileKey === 'typewriter' && role.isEnter) {
      this.playTone(ctx, now + 0.015, 'sine', 1960, 1920, 0.14, 0.045 * vol, 0.16, 0.18);
    }
  }

  playCorrectClick(mode: AudioMode): void {
    if (mode !== 'all') return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playTone(ctx, ctx.currentTime, 'triangle', 520, 180, 0.025, 0.04, 0.028, 0.03);
  }

  playWrongFingerAlert(mode: AudioMode, volume = 0.7): void {
    if (mode === 'muted') return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const scaled = 0.075 * Math.min(1, Math.max(0.1, volume));
    for (const offset of [0, 0.065]) {
      this.playTone(ctx, now + offset, 'sawtooth', 165, 110, 0.05, scaled, 0.055, 0.06);
    }
  }
}

export const audioCoach = new AudioCoachEngine();
