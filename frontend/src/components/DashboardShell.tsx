import { ReactNode } from 'react';
import { SUBTLE_SNOW_BG_URL } from '../data/store';
import { ROLE_META, UserProfile, UserRole } from '../types/heatwave';
import { ThemeSnowControls } from './ThemeSnowControls';

interface DashboardShellProps {
  user: UserProfile | null;
  activeRole: UserRole;
  onSignOut: () => void;
  onGoToRegistration: () => void;
  onGoToLogin: () => void;
  onSelectPreviewRole: (role: UserRole) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  hideSnow: boolean;
  onToggleSnow: () => void;
  children: ReactNode;
}

const ROLE_SWITCH_ORDER: UserRole[] = [
  UserRole.Donor,
  UserRole.Volunteer,
  UserRole.Shelter,
  UserRole.Admin,
];

export function DashboardShell({
  user,
  activeRole,
  onSignOut,
  onGoToRegistration,
  onGoToLogin,
  onSelectPreviewRole,
  isDark,
  onToggleTheme,
  hideSnow,
  onToggleSnow,
  children,
}: DashboardShellProps) {
  const roleMeta = ROLE_META[activeRole];
  const isAuthenticated = user !== null;

  return (
    <div className="relative min-h-screen w-full bg-snowflake dark:bg-[#0E1B24] text-the-gorge dark:text-[#EAF2F7] transition-colors duration-200">
      <img
        src={SUBTLE_SNOW_BG_URL}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="fixed inset-0 w-full h-full object-cover opacity-20 dark:opacity-10 pointer-events-none select-none"
      />

      {/* Clean Single-Row Top Bar */}
      <header className="sticky top-0 z-30 bg-surface/90 dark:bg-[#12222D]/90 backdrop-blur-md border-b border-outline-variant dark:border-[#2A4354]">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onGoToRegistration}
            className="flex items-center gap-2 font-headline text-title-lg tracking-tight text-the-gorge dark:text-[#EAF2F7] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frost rounded-md"
          >
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-frost text-on-frost">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                thermostat
              </span>
            </span>
            <span>HeatWave</span>
          </button>

          <nav
            aria-label="Workspace navigation"
            className="hidden md:flex items-center gap-5 text-label-lg font-label text-on-surface-variant dark:text-[#B4C8D6]"
          >
            {ROLE_SWITCH_ORDER.map((r) => {
              const active = r === activeRole;
              const disabled = isAuthenticated && r !== user.role;
              return (
                <button
                  key={r}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectPreviewRole(r)}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                    active
                      ? 'border-frost dark:border-[#6EA1C0] text-the-gorge dark:text-[#EAF2F7]'
                      : disabled
                      ? 'border-transparent opacity-40 cursor-not-allowed'
                      : 'border-transparent hover:text-the-gorge dark:hover:text-[#EAF2F7]'
                  }`}
                >
                  {ROLE_META[r].label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeSnowControls
              isDark={isDark}
              onToggleTheme={onToggleTheme}
              hideSnow={hideSnow}
              onToggleSnow={onToggleSnow}
              compact
            />
            {isAuthenticated ? (
              <button
                type="button"
                onClick={onSignOut}
                className="h-9 px-3 rounded-full bg-surface-container-low dark:bg-[#162936] border border-outline-variant dark:border-[#2A4354] text-the-gorge dark:text-[#EAF2F7] font-label text-label-md hover:bg-frost-tint dark:hover:bg-[#1A3A4F] transition-colors whitespace-nowrap shrink-0"
              >
                Sign out
              </button>
            ) : (
              <button
                type="button"
                onClick={onGoToLogin}
                className="h-9 px-3 rounded-full bg-surface-container-low dark:bg-[#162936] border border-outline-variant dark:border-[#2A4354] text-the-gorge dark:text-[#EAF2F7] font-label text-label-md hover:bg-frost-tint dark:hover:bg-[#1A3A4F] transition-colors whitespace-nowrap shrink-0"
              >
                Log in
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-6xl mx-auto px-5 py-6 md:py-8 flex flex-col gap-6 pb-20 md:pb-12">
        {/* Compact Profile Context Strip */}
        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
              <span>{roleMeta.label} workspace</span>
              <span aria-hidden="true" className="mx-2">
                ·
              </span>
              <span>
                {user ? user.email : 'UI preview · Backend connection required'}
              </span>
            </p>
            <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-the-gorge dark:text-[#EAF2F7] mt-1">
              {user ? user.fullName : `${roleMeta.label} dashboard preview`}
            </h1>
          </div>
          <button
            type="button"
            onClick={onGoToRegistration}
            className="self-start sm:self-auto font-label text-label-md text-frost dark:text-[#6EA1C0] hover:underline whitespace-nowrap"
          >
            {isAuthenticated ? 'Register another account' : 'Back to registration'}
          </button>
        </section>

        {children}
      </main>

      {/* Mobile Bottom Role Navigation (Compact <= 64px) */}
      <nav
        aria-label="Mobile workspace navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-surface/95 dark:bg-[#12222D]/95 backdrop-blur-md border-t border-outline-variant dark:border-[#2A4354] grid grid-cols-4 h-16"
      >
        {ROLE_SWITCH_ORDER.map((r) => {
          const active = r === activeRole;
          const disabled = isAuthenticated && r !== user.role;
          return (
            <button
              key={r}
              type="button"
              disabled={disabled}
              onClick={() => onSelectPreviewRole(r)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active
                  ? 'text-frost dark:text-[#6EA1C0]'
                  : disabled
                  ? 'text-on-surface-variant/40 cursor-not-allowed'
                  : 'text-on-surface-variant dark:text-[#96B0C2]'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[20px] ${active ? 'icon-filled' : ''}`}
                aria-hidden="true"
              >
                {ROLE_META[r].icon}
              </span>
              <span>{ROLE_META[r].shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
