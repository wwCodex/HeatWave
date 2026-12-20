import { CSSProperties, useEffect, useMemo, useState } from 'react';
import { WINTER_LOADER_VISTA_URL } from '../data/store';

interface WinterLoadingScreenProps {
  onComplete: () => void;
  hideSnow: boolean;
  durationMs?: number;
}

interface LoaderFlake {
  id: number;
  size: number;
  left: string;
  duration: string;
  delay: string;
  drift: string;
  opacity: string;
  blur: string;
}

const LOADING_PHASES = [
  'Gathering shelter availability',
  'Mapping winter courier routes',
  'Preparing warmth dispatch',
];

export function WinterLoadingScreen({
  onComplete,
  hideSnow,
  durationMs = 2400,
}: WinterLoadingScreenProps) {
  const [progress, setProgress] = useState(0);
  const [isExiting, setIsExiting] = useState(false);

  const flakes = useMemo<LoaderFlake[]>(() => {
    return Array.from({ length: 34 }, (_, i) => {
      const seedA = Math.sin((i + 1) * 19.317) * 43758.5453;
      const randA = seedA - Math.floor(seedA);
      const seedB = Math.sin((i + 1) * 63.726) * 43758.5453;
      const randB = seedB - Math.floor(seedB);
      const seedC = Math.sin((i + 1) * 91.532) * 43758.5453;
      const randC = seedC - Math.floor(seedC);
      const isForeground = i % 5 === 0;
      const size = isForeground ? 4.5 + randA * 3.5 : 1.8 + randA * 2.6;
      const duration = isForeground ? 6 + randB * 3.5 : 9 + randB * 6;
      return {
        id: i,
        size,
        left: `${(randC * 100).toFixed(2)}%`,
        duration: `${duration.toFixed(2)}s`,
        delay: `${(-randA * duration).toFixed(2)}s`,
        drift: `${((randB - 0.5) * 46).toFixed(1)}px`,
        opacity: isForeground
          ? (0.45 + randC * 0.3).toFixed(2)
          : (0.28 + randC * 0.45).toFixed(2),
        blur: isForeground ? '1.2px' : '0px',
      };
    });
  }, []);

  useEffect(() => {
    let rafId = 0;
    let exitTimer = 0;
    const startTime = performance.now();

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const effectiveDuration = prefersReduced ? 650 : durationMs;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const rawRatio = Math.min(1, elapsed / effectiveDuration);
      // Smooth ease-out curve for organic winter arrival feel.
      const eased = 1 - Math.pow(1 - rawRatio, 2.2);
      setProgress(Math.round(eased * 100));

      if (rawRatio < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setIsExiting(true);
        exitTimer = window.setTimeout(onComplete, 520);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(exitTimer);
    };
  }, [durationMs, onComplete]);

  const handleSkip = () => {
    if (isExiting) return;
    setProgress(100);
    setIsExiting(true);
    window.setTimeout(onComplete, 260);
  };

  const phaseIndex = progress < 38 ? 0 : progress < 78 ? 1 : 2;
  const phaseText = LOADING_PHASES[phaseIndex];

  return (
    <div
      id="winter-loading-screen"
      role="status"
      aria-live="polite"
      aria-label="Loading HeatWave"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-between px-6 py-10 overflow-hidden bg-gradient-to-b from-[#0E1B24] via-[#1C3648] to-[#0B161E] text-white transition-all duration-500 ease-out ${
        isExiting ? 'opacity-0 scale-[1.02] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Full-bleed Winter Dawn Valley Backdrop */}
      <img
        src={WINTER_LOADER_VISTA_URL}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="loader-vista-img absolute inset-0 w-full h-full object-cover object-center select-none pointer-events-none"
      />

      {/* Measured Contrast Scrim for Crisp Typography */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-[#09141C]/58 via-[#0E1F2B]/38 to-[#071118]/82 pointer-events-none"
      />

      {/* Subtle Soft Horizon Mist Drift */}
      <div
        aria-hidden="true"
        className="frost-mist-layer absolute inset-x-[-10%] bottom-[-8%] h-[42vh] bg-gradient-to-t from-[#C7DFEE]/18 via-[#9CC2D9]/8 to-transparent blur-2xl pointer-events-none"
      />

      {/* Ambient Depth Snowfall */}
      {!hideSnow && (
        <div
          aria-hidden="true"
          className="absolute inset-0 overflow-hidden pointer-events-none"
        >
          {flakes.map((flake) => (
            <span
              key={flake.id}
              className="loader-snowflake"
              style={
                {
                  width: `${flake.size.toFixed(2)}px`,
                  height: `${flake.size.toFixed(2)}px`,
                  left: flake.left,
                  filter: flake.blur === '0px' ? undefined : `blur(${flake.blur})`,
                  '--lsnow-duration': flake.duration,
                  '--lsnow-delay': flake.delay,
                  '--lsnow-drift': flake.drift,
                  '--lsnow-opacity': flake.opacity,
                } as CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* Top quiet utility row */}
      <div className="relative z-10 w-full max-w-5xl flex items-center justify-end">
        <button
          type="button"
          onClick={handleSkip}
          className="px-3.5 py-2 rounded-lg text-sm font-medium text-white/80 hover:text-white hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 whitespace-nowrap"
        >
          Skip
        </button>
      </div>

      {/* Centered Emblem & Editorial Wordmark */}
      <div className="relative z-10 flex flex-col items-center text-center max-w-md gap-6">
        <div className="relative flex items-center justify-center w-24 h-24">
          {/* Outer delicate frost orbit ring */}
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            className="frost-orbit-ring absolute inset-0 w-full h-full text-white/45"
          >
            <circle
              cx="50"
              cy="50"
              r="46"
              fill="none"
              stroke="currentColor"
              strokeWidth="0.9"
              strokeDasharray="4 6"
            />
            <circle cx="50" cy="4" r="2" fill="currentColor" opacity="0.9" />
            <circle cx="50" cy="96" r="1.4" fill="currentColor" opacity="0.6" />
          </svg>

          {/* Frosted glass inner crest */}
          <div className="emblem-breathe flex items-center justify-center w-[68px] h-[68px] rounded-2xl bg-white/14 backdrop-blur-md border border-white/28 shadow-[0_12px_32px_rgba(6,16,24,0.4)]">
            <svg
              aria-hidden="true"
              viewBox="0 0 36 36"
              className="w-9 h-9 text-white"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {/* Six-point minimal Nordic frost crystal */}
              <line x1="18" y1="4" x2="18" y2="32" />
              <line x1="5.9" y1="11" x2="30.1" y2="25" />
              <line x1="30.1" y1="11" x2="5.9" y2="25" />
              <polyline points="14.5,7.5 18,10.5 21.5,7.5" />
              <polyline points="14.5,28.5 18,25.5 21.5,28.5" />
              <polyline points="8.2,15.8 11.7,14.5 10.6,10.9" />
              <polyline points="25.4,25.1 24.3,21.5 27.8,20.2" />
              <polyline points="27.8,15.8 24.3,14.5 25.4,10.9" />
              <polyline points="10.6,25.1 11.7,21.5 8.2,20.2" />
              {/* Warm amber hearth core */}
              <circle cx="18" cy="18" r="2.7" fill="#F6C88A" stroke="none" />
            </svg>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <h1 className="font-display text-[42px] sm:text-[50px] leading-none tracking-[-0.03em] font-bold text-white text-balance">
            HeatWave
          </h1>
          <p className="font-body text-[15px] sm:text-[16px] leading-relaxed text-white/82 text-balance max-w-xs mx-auto">
            Warmth delivered to neighbors who need it tonight.
          </p>
        </div>

        {/* Hairline Progress Track */}
        <div className="w-64 sm:w-72 flex flex-col gap-2.5 mt-2">
          <div className="relative h-[3px] w-full rounded-full bg-white/22 overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#B4D7EC] via-white to-[#F6C88A] transition-[width] duration-150 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[13px] text-white/78">
            <span className="truncate">{phaseText}</span>
            <span className="font-mono tabular-nums text-white/92 shrink-0 ml-3">
              {progress}%
            </span>
          </div>
        </div>
      </div>

      {/* Quiet bottom spacing / anchor */}
      <div className="relative z-10 text-[13px] text-white/60">
        Winter shelter &amp; warmth coordination
      </div>
    </div>
  );
}
