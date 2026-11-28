import React, { useEffect, useMemo, useRef } from 'react';
import { RefreshCw } from 'lucide-react';
import type { DrillMode } from '../types';

export interface TypingArenaProps {
  mode: DrillMode;
  promptText: string;
  typedText: string;
  elapsedSec: number;
  liveWpm: number;
  liveAccuracy: number;
  liveFormScore: number | null;
  liveShiftScore: number | null;
  pacerCharIndex: number;
  autoIndentCode: boolean;
  onRestart: () => void;
}

export const TypingArena: React.FC<TypingArenaProps> = ({
  mode,
  promptText,
  typedText,
  elapsedSec,
  liveWpm,
  liveAccuracy,
  liveFormScore,
  liveShiftScore,
  pacerCharIndex,
  autoIndentCode,
  onRestart,
}) => {
  const promptChars = useMemo(() => promptText.split(''), [promptText]);
  const activeCharRef = useRef<HTMLSpanElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);

  const isCodeOrCustom = mode === 'code_ts' || mode === 'code_py' || mode === 'custom';

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    if (typedText.length === 0) {
      track.style.transform = 'translateY(0px)';
      return;
    }
    const el = activeCharRef.current;
    if (!el) return;
    const lineHeightPx = isCodeOrCustom ? 30 : 40;
    const targetTop = Math.max(0, el.offsetTop - lineHeightPx);
    track.style.transform = `translateY(-${targetTop}px)`;
  }, [typedText.length, promptText, isCodeOrCustom]);

  return (
    <div className="space-y-3">
      {/* Live HUD Readouts */}
      <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-3 px-2">
        <div className="flex flex-wrap items-center gap-6 font-mono">
          <div>
            <span className="text-[11px] uppercase tracking-wider text-zinc-500 block">
              Live WPM
            </span>
            <span className="text-2xl font-bold text-emerald-400">{liveWpm}</span>
          </div>
          <div>
            <span className="text-[11px] uppercase tracking-wider text-zinc-500 block">
              Accuracy
            </span>
            <span className="text-2xl font-bold text-white">{liveAccuracy}%</span>
          </div>
          <div
            title={
              liveFormScore === null
                ? 'Enable Webcam CV or CV Demo Mode to measure finger form'
                : 'Canonical finger match rate'
            }
          >
            <span className="text-[11px] uppercase tracking-wider text-zinc-500 block">
              Form Score
            </span>
            <span
              className={`text-2xl font-bold ${
                liveFormScore === null ? 'text-zinc-500' : 'text-cyan-400'
              }`}
            >
              {liveFormScore === null ? 'N/A' : `${liveFormScore}%`}
            </span>
          </div>
          {liveShiftScore !== null && (
            <div>
              <span className="text-[11px] uppercase tracking-wider text-zinc-500 block">
                Shift Form
              </span>
              <span className="text-2xl font-bold text-purple-400">{liveShiftScore}%</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 font-mono text-sm">
          <span className="text-zinc-400">
            {mode === '15s' || mode === '30s' || mode === '60s'
              ? `${Math.max(
                  0,
                  Math.ceil((mode === '15s' ? 15 : mode === '30s' ? 30 : 60) - elapsedSec)
                )}s`
              : `${typedText.length}/${promptText.length}`}
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            title="Restart Run (Esc or Tab+Enter)"
            aria-label="Restart typing run"
            className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-white transition"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 3-Line Auto-Scrolling Monospace Typing Prompt */}
      <div className="max-w-4xl mx-auto bg-zinc-900/50 border border-zinc-800/90 rounded-2xl p-4 sm:p-5 shadow-inner relative">
        <div className={`overflow-hidden ${isCodeOrCustom ? 'h-[8.5rem]' : 'h-[6.5rem]'} relative`}>
          <div
            ref={trackRef}
            className={`font-mono leading-relaxed select-none transition-transform duration-150 ease-out ${
              isCodeOrCustom
                ? 'text-base sm:text-lg whitespace-pre-wrap'
                : 'text-xl sm:text-2xl tracking-wide'
            }`}
          >
            {promptChars.map((char, idx) => {
              const isTyped = idx < typedText.length;
              const isCorrect = isTyped && typedText[idx] === char;
              const isCurrent = idx === typedText.length;
              const isPacer = idx === pacerCharIndex;

              let cls = 'text-zinc-500';
              if (isTyped) {
                cls = isCorrect ? 'text-zinc-100' : 'text-rose-400 bg-rose-500/20 rounded';
              }

              const displayChar = char === '\n' ? '↵\n' : char;

              return (
                <span
                  key={idx}
                  ref={isCurrent ? activeCharRef : undefined}
                  className={`relative ${cls}`}
                >
                  {isCurrent && (
                    <span className="absolute -left-[1px] top-0.5 bottom-0.5 w-[2.5px] bg-emerald-400 animate-pulse rounded-full" />
                  )}
                  {isPacer && (
                    <span
                      title="Shadow Pacemaker"
                      className="absolute -left-[1px] top-0.5 bottom-0.5 w-[2px] bg-purple-400/70 rounded-full"
                    />
                  )}
                  {displayChar}
                </span>
              );
            })}
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-zinc-800/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 font-mono">
          <span>
            Start typing immediately — timer triggers on first keystroke
            {isCodeOrCustom && autoIndentCode ? ' • Auto-indent ON' : ''}
          </span>
          <span>Esc or Tab+Enter to restart • Ctrl+Bksp word delete</span>
        </div>
      </div>
    </div>
  );
};
