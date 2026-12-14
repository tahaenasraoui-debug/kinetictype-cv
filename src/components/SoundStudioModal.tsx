import React, { useEffect, useRef, useState } from 'react';
import { Mic, Play, Square, Trash2, Upload, Volume2, X } from 'lucide-react';
import type { AudioMode, SoundPresetId, SoundSettings } from '../types';
import { SOUND_PRESETS, audioCoach } from '../utils/audioCoach';
import {
  deleteCustomSoundBlob,
  encodeMonoWav,
  saveCustomSoundBlob,
  trimSilenceFromPcm,
  validateAudioUpload,
} from '../utils/soundStorage';

export interface SoundStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: SoundSettings;
  onChangeSettings: (next: SoundSettings) => void;
}

type StudioTab = 'presets' | 'import' | 'mic';

export const SoundStudioModal: React.FC<SoundStudioModalProps> = ({
  isOpen,
  onClose,
  settings,
  onChangeSettings,
}) => {
  const [tab, setTab] = useState<StudioTab>('presets');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  useEffect(() => {
    if (!isOpen) {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const setMode = (mode: AudioMode) => onChangeSettings({ ...settings, mode });

  const selectPreset = (preset: SoundPresetId) => {
    const next: SoundSettings = {
      ...settings,
      preset,
      mode: settings.mode === 'muted' ? 'all' : settings.mode,
    };
    onChangeSettings(next);
    audioCoach.playKeystroke(next, 'KeyF', true);
  };

  const applyCustomBlob = async (blob: Blob, label: string) => {
    const loaded = await audioCoach.loadCustomAudioBlob(blob);
    if (!loaded) {
      setErrorMsg('Browser could not decode this audio clip.');
      return;
    }
    const id = 'user_custom_key_sound';
    await saveCustomSoundBlob(id, label, blob);
    const next: SoundSettings = {
      ...settings,
      preset: 'custom',
      mode: 'all',
      customSoundId: id,
      customSoundName: label,
    };
    onChangeSettings(next);
    setErrorMsg(null);
    setStatusMsg(`Loaded "${label}" as your active keystroke sound.`);
    audioCoach.playKeystroke(next, 'KeyF', true);
  };

  const handleImportFile = async (file: File) => {
    const check = validateAudioUpload(file);
    if (!check.ok) {
      setErrorMsg(check.error);
      return;
    }
    await applyCustomBlob(file, file.name);
  };

  const handleRemoveCustom = async () => {
    if (settings.customSoundId) {
      await deleteCustomSoundBlob(settings.customSoundId);
    }
    audioCoach.clearCustomAudio();
    onChangeSettings({
      ...settings,
      preset: settings.preset === 'custom' ? 'coach' : settings.preset,
      customSoundId: null,
      customSoundName: null,
    });
    setStatusMsg('Removed custom keystroke audio.');
  };

  const startMicRecording = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('Microphone recording is unavailable in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        setIsRecording(false);

        const rawBlob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (!AudioCtx) {
            await applyCustomBlob(rawBlob, 'Mic recording');
            return;
          }
          const ctx = new AudioCtx();
          const decoded = await ctx.decodeAudioData(await rawBlob.arrayBuffer());
          const trimmed = trimSilenceFromPcm(decoded.getChannelData(0), decoded.sampleRate);
          await ctx.close().catch(() => {});

          if (trimmed.length < 64) {
            setErrorMsg(
              'No clear sound detected above silence threshold. Try speaking or tapping closer.'
            );
            return;
          }
          const wavBlob = encodeMonoWav(trimmed, decoded.sampleRate);
          await applyCustomBlob(wavBlob, 'Custom mic clip');
        } catch {
          setErrorMsg(
            'Could not process microphone recording. Try importing a WAV or MP3 instead.'
          );
        }
      };

      recorder.start();
      setIsRecording(true);
    } catch {
      setErrorMsg('Microphone permission denied or unavailable.');
    }
  };

  const stopMicRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sound studio"
      className="modal-backdrop"
      onClick={onClose}
    >
      <div
        className="modal-panel max-w-2xl space-y-6 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-ink">Keyboard Sound Studio</h2>
            <p className="text-sm text-mute mt-0.5">
              Choose mechanical switch acoustics, import an MP3/WAV click, or craft one with your
              mic.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sound studio"
            className="btn-icon"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Feedback mode & sliders */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-y border-hairline py-4">
          <div className="space-y-1.5">
            <span className="text-xs text-mute">Audio mode</span>
            <div className="flex items-center gap-1">
              {(['alerts', 'all', 'muted'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={
                    settings.mode === m
                      ? 'btn-toggle-active px-2.5 text-xs'
                      : 'btn-toggle px-2.5 text-xs'
                  }
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <label className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-mute">
              <span>Volume</span>
              <span className="tabular-nums text-ink">{Math.round(settings.volume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.volume}
              onChange={(e) => onChangeSettings({ ...settings, volume: Number(e.target.value) })}
              className="w-full"
            />
          </label>

          <label className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-mute">
              <span>Key pitch variation</span>
              <span className="tabular-nums text-ink">
                ±{Math.round(settings.pitchJitter * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={0.15}
              step={0.01}
              value={settings.pitchJitter}
              onChange={(e) =>
                onChangeSettings({ ...settings, pitchJitter: Number(e.target.value) })
              }
              className="w-full"
            />
          </label>
        </div>

        {/* Studio tabs */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('presets')}
            className={tab === 'presets' ? 'btn-tab-active' : 'btn-tab'}
          >
            <Volume2 className="w-4 h-4" strokeWidth={1.75} />
            <span>Switch presets</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('import')}
            className={tab === 'import' ? 'btn-tab-active' : 'btn-tab'}
          >
            <Upload className="w-4 h-4" strokeWidth={1.75} />
            <span>Import MP3 / WAV</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('mic')}
            className={tab === 'mic' ? 'btn-tab-active' : 'btn-tab'}
          >
            <Mic className="w-4 h-4" strokeWidth={1.75} />
            <span>Record with mic</span>
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-danger-soft border border-danger-border text-sm text-danger">
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div className="p-3 rounded-lg bg-accent-soft border border-accent-border text-sm text-accent">
            {statusMsg}
          </div>
        )}

        {tab === 'presets' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {SOUND_PRESETS.map((preset) => {
              const active = settings.preset === preset.id;
              return (
                <div
                  key={preset.id}
                  className={`p-3.5 rounded-lg border flex items-start justify-between gap-3 ${
                    active
                      ? 'border-accent-border bg-accent-soft/40'
                      : 'border-hairline-strong bg-elevated/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectPreset(preset.id)}
                    className="text-left flex-1 cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-ink">{preset.name}</span>
                      <span className="text-xs text-accent">{preset.feel}</span>
                    </div>
                    <p className="text-xs text-mute mt-1">{preset.description}</p>
                  </button>
                  <button
                    type="button"
                    aria-label={`Preview ${preset.name}`}
                    onClick={() =>
                      audioCoach.playKeystroke({ ...settings, preset: preset.id }, 'KeyF', true)
                    }
                    className="btn-icon h-9 w-9 border border-hairline-strong"
                  >
                    <Play className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'import' && (
          <div className="space-y-4">
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) void handleImportFile(f);
              }}
              className="border border-dashed border-hairline-strong rounded-lg p-6 text-center space-y-3 bg-canvas/60"
            >
              <Upload className="w-6 h-6 text-accent mx-auto" strokeWidth={1.75} />
              <p className="text-sm text-body">
                Drop an MP3, WAV, OGG, or M4A keystroke sound clip here (max 5 MB).
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-secondary"
              >
                Choose audio file
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".mp3,.wav,.ogg,.m4a,.webm,audio/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImportFile(f);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </div>

            {settings.customSoundName && (
              <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-hairline-strong bg-elevated">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-ink truncate">
                    Active custom clip: {settings.customSoundName}
                  </div>
                  <div className="text-xs text-mute">Stored locally in IndexedDB</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      audioCoach.playKeystroke({ ...settings, preset: 'custom' }, 'KeyF', true)
                    }
                    className="btn-secondary"
                  >
                    <Play className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>Preview</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRemoveCustom()}
                    className="btn-danger"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'mic' && (
          <div className="space-y-4">
            <p className="text-sm text-mute">
              Tap your desk, say a sharp percussive syllable, or record a switch up close. Silence
              at the start and end is trimmed automatically so every keystroke stays snappy.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {!isRecording ? (
                <button
                  type="button"
                  onClick={() => void startMicRecording()}
                  className="btn-primary"
                >
                  <Mic className="w-4 h-4" strokeWidth={1.75} />
                  <span>Start recording</span>
                </button>
              ) : (
                <button type="button" onClick={stopMicRecording} className="btn-danger">
                  <Square className="w-4 h-4" strokeWidth={1.75} />
                  <span>Stop &amp; trim clip</span>
                </button>
              )}

              {settings.customSoundName && (
                <button
                  type="button"
                  onClick={() =>
                    audioCoach.playKeystroke({ ...settings, preset: 'custom' }, 'KeyF', true)
                  }
                  className="btn-secondary"
                >
                  <Play className="w-4 h-4" strokeWidth={1.75} />
                  <span>Preview active clip</span>
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2 border-t border-hairline">
          <button type="button" onClick={onClose} className="btn-primary">
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
