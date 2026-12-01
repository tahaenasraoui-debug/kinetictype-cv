import React, { useEffect, useMemo, useRef } from 'react';
import { RefreshCw } from 'lucide-react';
import type { DrillMode, LanguageCode } from '../types';
import { getLanguageDefinition } from '../utils/languageWords';

export interface TypingArenaProps {
  mode: DrillMode;
  language?: LanguageCode;
  promptText: string;
  typedText: string;
  elapsedSec: number;
  liveWpm: number;
  liveAccuracy: number;
  liveFormScore: number | null;
  liveShiftScore: number | null;
  pacerCharIndex: number;
  autoIndentCode: boolean;
  onComposedInput?: (text: string) => void;
  onRestart: () => void;
}

export const TypingArena: React.FC<TypingArenaProps> = ({
  mode,
  language = 'en',
  promptText,
  typedText,
  elapsedSec,
  liveWpm,
  liveAccuracy,
  liveFormScore,
  liveShiftScore,
  pacerCharIndex,
  autoIndentCode,
  onComposedInput,
  onRestart,
}) => {
  const promptChars = useMemo(() => promptText.split(''), [promptText]);
  const activeCharRef = useRef<HTMLSpanElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const imeInputRef = useRef<HTMLInputElement | null>(null);

  const isCodeOrCustom = mode === 'code_ts' || mode === 'code_py' || mode === 'custom';
  const langDef = useMemo(() => getLanguageDefinition(language), [language]);
  const isNonLatin = !isCodeOrCustom && langDef.script !== 'latin';
  const promptDir = isCodeOrCustom ? 'ltr' : langDef.dir;

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    if (typedText.length === 0) {
      track.style.transform = 'translateY(0px)';
      return;
    }
    const el = activeCharRef.current;
    if (!el) return;
    const lineHeightPx = isCodeOrCustom ? 29 : isNonLatin ? 49 : 46;
    const targetTop = Math.max(0, el.offsetTop - lineHeightPx);
    track.style.transform = `translateY(-${targetTop}px)`;
  }, [typedText.length, promptText, isCodeOrCustom, isNonLatin]);

  return (
    <section aria-label="Typing arena" className="flex flex-col gap-5">
      {/* Live metrics grouped by space */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-8">
          <div>
            <div className="text-xs text-mute">WPM</div>
            <div className="text-[30px] leading-none font-semibold tabular-nums text-accent mt-1">
              {liveWpm}
            </div>
          </div>
          <div>
            <div className="text-xs text-mute">Accuracy</div>
            <div className="text-[30px] leading-none font-semibold tabular-nums text-ink mt-1">
              {liveAccuracy}%
            </div>
          </div>
          <div
            title={
              liveFormScore === null
                ? 'Enable camera or simulate hands to measure finger form'
                : 'Canonical finger match rate'
            }
          >
            <div className="text-xs text-mute">Finger form</div>
            <div
              className={`text-[30px] leading-none font-semibold tabular-nums mt-1 ${
                liveFormScore === null ? 'text-ash' : 'text-ink'
              }`}
            >
              {liveFormScore === null ? 'N/A' : `${liveFormScore}%`}
            </div>
          </div>
          {liveShiftScore !== null && (
            <div>
              <div className="text-xs text-mute">Shift form</div>
              <div className="text-[30px] leading-none font-semibold tabular-nums text-ink mt-1">
                {liveShiftScore}%
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-base font-medium tabular-nums text-mute">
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
            title="Restart run (Esc or Tab+Enter)"
            aria-label="Restart typing run"
            className="btn-secondary w-10 px-0 text-mute hover:text-ink"
          >
            <RefreshCw className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {/* Box-free typing prompt directly on canvas */}
      <div
        className="border-y border-hairline py-7 cursor-text"
        onClick={() => imeInputRef.current?.focus()}
      >
        <input
          ref={imeInputRef}
          type="text"
          data-typing-sink="true"
          aria-label="Typing input for IME and dead keys"
          onCompositionEnd={(e) => {
            const committed = e.data;
            if (committed) onComposedInput?.(committed);
            e.currentTarget.value = '';
          }}
          onInput={(e) => {
            const nativeEvt = e.nativeEvent as InputEvent | undefined;
            if (!nativeEvt?.isComposing) {
              e.currentTarget.value = '';
            }
          }}
          className="sr-only"
        />
        <div
          dir={promptDir}
          className={`overflow-hidden ${isCodeOrCustom ? 'h-[9rem]' : 'h-[8.7rem]'} relative w-full max-w-[68ch] ${
            promptDir === 'rtl' ? 'ml-auto' : ''
          }`}
        >
          <div
            ref={trackRef}
            className={`select-none transition-transform duration-180 ease-[cubic-bezier(0.2,0,0,1)] ${
              isCodeOrCustom
                ? 'font-mono text-lg leading-[1.6] whitespace-pre-wrap'
                : isNonLatin
                  ? 'font-sans text-2xl sm:text-[28px] leading-[1.75]'
                  : 'font-mono text-2xl sm:text-[28px] leading-[1.65]'
            }`}
          >
            {promptChars.map((char, idx) => {
              const isTyped = idx < typedText.length;
              const isCorrect = isTyped && typedText[idx] === char;
              const isCurrent = idx === typedText.length;
              const isPacer = idx === pacerCharIndex;

              let cls = 'text-ash';
              if (isTyped) {
                cls = isCorrect ? 'text-ink' : 'text-danger bg-danger-soft rounded-xs';
              }

              const displayChar = char === '\n' ? '↵\n' : char;

              return (
                <span
                  key={idx}
                  ref={isCurrent ? activeCharRef : undefined}
                  className={`${isCurrent || isPacer ? 'relative ' : ''}${cls}`}
                >
                  {isCurrent && (
                    <span className="absolute -start-[1px] top-1 bottom-1 w-[2px] rounded-full bg-accent" />
                  )}
                  {isPacer && (
                    <span
                      title="Shadow pacemaker"
                      className="absolute -start-[1px] top-1 bottom-1 w-[2px] rounded-full bg-mute"
                    />
                  )}
                  {displayChar}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      <p className="text-sm text-ash flex flex-wrap items-center gap-x-1.5 gap-y-1">
        {typedText.length === 0 && <span>Start typing to begin ·</span>}
        {langDef.usesIme && !isCodeOrCustom && <span>Click prompt to use OS IME ·</span>}
        <span>
          Press <kbd className="kbd">Esc</kbd> to restart ·
        </span>
        <span>
          <kbd className="kbd">Ctrl+Backspace</kbd> deletes a word
        </span>
        {isCodeOrCustom && autoIndentCode && <span>· Auto-indent on</span>}
      </p>
    </section>
  );
};
