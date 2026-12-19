import { ReactNode } from 'react';
import { SUBTLE_SNOW_BG_URL, WINTER_SHELTER_HERO_URL } from '../data/store';
import { ThemeSnowControls } from './ThemeSnowControls';

interface AuthShellProps {
  children: ReactNode;
  backLabel?: string;
  onBack?: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  hideSnow: boolean;
  onToggleSnow: () => void;
  verifiedShelterCount: number;
  deliveredItemsCount: number;
  openPickupCount: number;
}

export function AuthShell({
  children,
  backLabel,
  onBack,
  isDark,
  onToggleTheme,
  hideSnow,
  onToggleSnow,
  verifiedShelterCount,
  deliveredItemsCount,
  openPickupCount,
}: AuthShellProps) {
  return (
    <div className="relative min-h-screen w-full bg-snowflake dark:bg-[#0E1B24] text-the-gorge dark:text-[#EAF2F7] transition-colors duration-200">
      {/* Subtle Background Winter Illustration */}
      <img
        src={SUBTLE_SNOW_BG_URL}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="fixed inset-0 w-full h-full object-cover opacity-30 dark:opacity-10 pointer-events-none select-none"
      />

      <div className="relative z-10 min-h-screen w-full lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(440px,1fr)] lg:items-stretch">
        {/* Desktop Editorial Winter Panel */}
        <aside className="hidden lg:flex relative flex-col justify-between p-12 overflow-hidden bg-[#1E3743] text-white">
          <img
            src={WINTER_SHELTER_HERO_URL}
            alt="Timber community shelter glowing warmly in winter twilight"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-80"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#0E1B24]/95 via-[#1E3743]/55 to-[#0E1B24]/50"
          />

          <div className="relative z-10 flex items-center gap-3">
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/15 backdrop-blur-sm border border-white/20">
              <span className="material-symbols-outlined text-[22px] text-white" aria-hidden="true">
                thermostat
              </span>
            </span>
            <span className="font-headline text-headline-md tracking-tight text-white">
              HeatWave
            </span>
          </div>

          <div className="relative z-10 max-w-lg flex flex-col gap-6">
            <h2 className="font-display text-display-lg text-white text-balance">
              Warmth delivered to neighbors who need it tonight.
            </h2>
            <p className="font-body text-body-lg text-white/85 leading-relaxed max-w-md">
              Connect winter clothing donors, neighborhood couriers, and verified shelters in one calm dispatch workspace.
            </p>

            <div className="grid grid-cols-3 gap-6 pt-6 border-t border-white/20">
              <div>
                <p className="font-headline text-headline-md text-white tabular-nums">
                  {verifiedShelterCount}
                </p>
                <p className="font-body text-body-md text-white/75 mt-1">
                  Verified shelters
                </p>
              </div>
              <div>
                <p className="font-headline text-headline-md text-white tabular-nums">
                  {deliveredItemsCount}
                </p>
                <p className="font-body text-body-md text-white/75 mt-1">
                  Items delivered
                </p>
              </div>
              <div>
                <p className="font-headline text-headline-md text-white tabular-nums">
                  {openPickupCount}
                </p>
                <p className="font-body text-body-md text-white/75 mt-1">
                  Open pickups
                </p>
              </div>
            </div>
          </div>
        </aside>

        {/* Right / Mobile Primary Column (exact Stitch 390px-440px rhythm) */}
        <main className="relative w-full max-w-[430px] mx-auto min-h-screen flex flex-col px-page-margin py-gutter-xl gap-gutter-lg lg:max-w-[460px] lg:py-10 lg:px-8 lg:justify-center">
          {/* Contextual Header */}
          <header className="relative z-10 flex items-center justify-between gap-3">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                aria-label={backLabel || 'Go back'}
                className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-surface dark:bg-[#162936] text-the-gorge dark:text-[#EAF2F7] border border-outline-variant dark:border-[#2A4354] shadow-sm transition-transform duration-100 ease-out active:scale-95 hover:bg-frost-tint dark:hover:bg-[#1A3A4F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frost"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  arrow_back
                </span>
              </button>
            ) : (
              <div className="flex items-center gap-2 lg:invisible">
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-frost text-on-frost">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    thermostat
                  </span>
                </span>
                <span className="font-headline text-title-lg text-the-gorge dark:text-[#EAF2F7]">
                  HeatWave
                </span>
              </div>
            )}

            <ThemeSnowControls
              isDark={isDark}
              onToggleTheme={onToggleTheme}
              hideSnow={hideSnow}
              onToggleSnow={onToggleSnow}
            />
          </header>

          {children}
        </main>
      </div>
    </div>
  );
}
