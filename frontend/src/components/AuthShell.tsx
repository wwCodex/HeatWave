import { ReactNode } from 'react';
import {
  WINTER_BG_DARK_URL,
  WINTER_BG_LIGHT_URL,
  WINTER_SHELTER_HERO_URL,
} from '../data/store';
import { ThemeSnowControls } from './ThemeSnowControls';

interface AuthShellProps {
  children: ReactNode;
  backLabel?: string;
  onBack?: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  hideSnow: boolean;
  onToggleSnow: () => void;
  verifiedShelterCount: number | null;
  deliveredItemsCount: number | null;
  openPickupCount: number | null;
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
    <div className="relative min-h-screen w-full bg-gradient-to-b from-[#E6F1FA] via-[#F1F5F8] to-[#DCEAF4] dark:from-[#0C1821] dark:via-[#11222E] dark:to-[#0A151D] text-the-gorge dark:text-[#EAF2F7] transition-colors duration-300 overflow-x-hidden">
      {/* Full-viewport Aesthetic Winter Background (adapts seamlessly to Light & Dark mode) */}
      <div className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden" aria-hidden="true">
        <img
          src={WINTER_BG_LIGHT_URL}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-bottom transition-opacity duration-500 opacity-100 dark:opacity-0"
        />
        <img
          src={WINTER_BG_DARK_URL}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500 opacity-0 dark:opacity-100"
        />
        {/* Measured frost scrim for crisp readability while letting winter scenery shine */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#F5F9FC]/68 via-[#EAF3FA]/36 to-[#E1EEF7]/18 dark:from-[#081219]/58 dark:via-[#0D1C26]/38 dark:to-[#071118]/58" />
        {/* Delicate bottom horizon mist for visual cohesion on mobile & desktop */}
        <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-white/25 dark:from-[#08131B]/55 to-transparent" />
      </div>

      <div className="relative z-10 min-h-screen w-full lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(440px,1fr)] lg:items-stretch">
        {/* Desktop Editorial Winter Panel */}
        <aside className="hidden lg:flex relative flex-col justify-between p-12 overflow-hidden bg-[#1E3743] text-white border-r border-white/25 dark:border-[#6EA1C0]/20">
          <img
            src={WINTER_SHELTER_HERO_URL}
            alt="Timber community shelter glowing warmly in winter twilight"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-85"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#0B1720]/95 via-[#18313D]/52 to-[#0C1923]/48"
          />

          <div className="relative z-10 flex items-center gap-3">
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/15 backdrop-blur-sm border border-white/25">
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
                  {verifiedShelterCount ?? '—'}
                </p>
                <p className="font-body text-body-md text-white/75 mt-1">
                  Verified shelters
                </p>
              </div>
              <div>
                <p className="font-headline text-headline-md text-white tabular-nums">
                  {deliveredItemsCount ?? '—'}
                </p>
                <p className="font-body text-body-md text-white/75 mt-1">
                  Items delivered
                </p>
              </div>
              <div>
                <p className="font-headline text-headline-md text-white tabular-nums">
                  {openPickupCount ?? '—'}
                </p>
                <p className="font-body text-body-md text-white/75 mt-1">
                  Open pickups
                </p>
              </div>
            </div>
          </div>
        </aside>

        {/* Right / Mobile Primary Column over Winter Landscape */}
        <main className="relative w-full max-w-[440px] mx-auto min-h-screen flex flex-col px-page-margin py-gutter-xl gap-gutter-lg lg:max-w-[470px] lg:py-10 lg:px-8 lg:justify-center">
          {/* Subtle local light halo behind heading on desktop light/dark modes for guaranteed AA contrast */}
          <div
            aria-hidden="true"
            className="hidden lg:block pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-[82%] rounded-[36px] bg-white/18 dark:bg-[#08131B]/28 blur-3xl -z-10"
          />

          {/* Contextual Header */}
          <header className="relative z-10 flex items-center justify-between gap-3">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                aria-label={backLabel || 'Go back'}
                className="winter-glass-chip inline-flex items-center justify-center w-11 h-11 rounded-full text-the-gorge dark:text-[#EAF2F7] shadow-sm transition-transform duration-100 ease-out active:scale-95 hover:bg-white/95 dark:hover:bg-[#1A3A4F]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frost"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  arrow_back
                </span>
              </button>
            ) : (
              <div className="flex items-center gap-2 lg:invisible">
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-frost text-on-frost shadow-sm">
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
