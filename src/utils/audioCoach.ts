import type { AudioMode } from '../types';

class AudioCoachEngine {
  private ctx: AudioContext | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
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
    osc.frequency.setValueAtTime(startFreq, startAt);
    osc.frequency.exponentialRampToValueAtTime(endFreq, startAt + freqDur);
    gain.gain.setValueAtTime(peakGain, startAt);
    gain.gain.exponentialRampToValueAtTime(0.001, startAt + gainDur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startAt);
    osc.stop(startAt + stopDur);
  }

  playCorrectClick(mode: AudioMode): void {
    if (mode !== 'all') return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playTone(ctx, ctx.currentTime, 'triangle', 520, 180, 0.025, 0.04, 0.028, 0.03);
  }

  playWrongFingerAlert(mode: AudioMode): void {
    if (mode === 'muted') return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const offset of [0, 0.065]) {
      this.playTone(ctx, now + offset, 'sawtooth', 165, 110, 0.05, 0.075, 0.055, 0.06);
    }
  }
}

export const audioCoach = new AudioCoachEngine();
