import { FormEvent, useState } from 'react';
import { ROLE_META, UserRole } from '../types/heatwave';
import { AuthShell } from './AuthShell';

interface LoginViewProps {
  onLogin: (email: string, password: string) => Promise<string | null>;
  isSubmitting?: boolean;
  onPreviewWorkspace: (role: UserRole) => void;
  onGoToRegistration: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  hideSnow: boolean;
  onToggleSnow: () => void;
  verifiedShelterCount: number | null;
  deliveredItemsCount: number | null;
  openPickupCount: number | null;
}

const PREVIEW_ROLES: UserRole[] = [
  UserRole.Donor,
  UserRole.Volunteer,
  UserRole.Shelter,
  UserRole.Admin,
];

const inputClass =
  'w-full rounded-DEFAULT bg-white/80 dark:bg-[#0D1C26]/75 text-the-gorge dark:text-[#EAF2F7] border border-[#CFDCE7] dark:border-[#345064] px-gutter-md py-gutter-12 font-body text-body-md placeholder:text-outline dark:placeholder:text-[#7E96A8] focus:border-frost dark:focus:border-[#6EA1C0] focus:ring-2 focus:ring-frost-tint dark:focus:ring-[#1A3A4F] focus:outline-none transition-colors';

export function LoginView({
  onLogin,
  isSubmitting = false,
  onPreviewWorkspace,
  onGoToRegistration,
  isDark,
  onToggleTheme,
  hideSnow,
  onToggleSnow,
  verifiedShelterCount,
  deliveredItemsCount,
  openPickupCount,
}: LoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!email.trim() || !password) {
      setErrorMessage('Please enter both your email address and password.');
      return;
    }
    const err = await onLogin(email.trim().toLowerCase(), password);
    if (err) {
      setErrorMessage(err);
    } else {
      setPassword('');
    }
  };

  return (
    <AuthShell
      backLabel="Back to Registration"
      onBack={onGoToRegistration}
      isDark={isDark}
      onToggleTheme={onToggleTheme}
      hideSnow={hideSnow}
      onToggleSnow={onToggleSnow}
      verifiedShelterCount={verifiedShelterCount}
      deliveredItemsCount={deliveredItemsCount}
      openPickupCount={openPickupCount}
    >
      <section className="flex flex-col gap-gutter-xs">
        <h1 className="font-headline text-headline-lg-mobile text-the-gorge dark:text-white text-balance">
          Welcome back
        </h1>
        <p className="font-body text-body-md text-[#2C4756] dark:text-[#CDE0EC] text-pretty">
          Sign in to continue coordinating winter warmth with HeatWave.
        </p>
      </section>

      <section className="winter-glass-card rounded-2xl p-gutter-lg flex flex-col gap-gutter-md">
        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md" noValidate>
          {errorMessage && (
            <div
              role="alert"
              className="rounded-DEFAULT bg-error-tint dark:bg-[#3A1919] text-error dark:text-[#FFB4AB] p-gutter-12 flex items-start gap-gutter-sm"
            >
              <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                error
              </span>
              <span className="font-body text-body-md">{errorMessage}</span>
            </div>
          )}

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-the-gorge dark:text-[#EAF2F7]">
              Email address
            </span>
            <div className="relative flex items-center">
              <span
                className="material-symbols-outlined absolute left-gutter-md text-on-surface-variant dark:text-[#96B0C2] pointer-events-none"
                aria-hidden="true"
              >
                mail
              </span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="maya.lin@community.org"
                inputMode="email"
                autoComplete="email"
                className={`${inputClass} pl-11`}
              />
            </div>
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-the-gorge dark:text-[#EAF2F7]">
              Password
            </span>
            <div className="relative flex items-center">
              <span
                className="material-symbols-outlined absolute left-gutter-md text-on-surface-variant dark:text-[#96B0C2] pointer-events-none"
                aria-hidden="true"
              >
                lock
              </span>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                className={`${inputClass} pl-11 pr-11`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2 inline-flex items-center justify-center w-9 h-9 rounded-full text-on-surface-variant dark:text-[#96B0C2] hover:bg-frost-tint dark:hover:bg-[#1A3A4F] transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  {showPassword ? 'visibility_off' : 'visibility'}
                </span>
              </button>
            </div>
          </label>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full min-h-[48px] mt-gutter-xs inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-lg bg-frost text-on-frost font-label text-label-lg shadow-sm transition-transform duration-100 ease-out active:scale-[0.98] hover:bg-mountains disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-frost"
          >
            {isSubmitting ? 'Signing in...' : 'Log in to HeatWave'}
          </button>
        </form>
      </section>

      {/* Unauthenticated UI Layout Preview (does not sign in or bypass auth) */}
      <section className="flex flex-col gap-gutter-sm">
        <p className="font-label text-label-md text-the-gorge/85 dark:text-[#D4E6F2] text-center">
          Preview dashboard layout (unauthenticated)
        </p>
        <div className="grid grid-cols-2 gap-gutter-sm">
          {PREVIEW_ROLES.map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => onPreviewWorkspace(role)}
              className="winter-glass-chip rounded-xl p-gutter-12 text-left hover:bg-white/95 dark:hover:bg-[#1A3A4F]/90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frost"
            >
              <span className="flex items-center gap-2 font-label text-label-md text-the-gorge dark:text-[#EAF2F7]">
                <span
                  className="material-symbols-outlined text-[18px] text-frost dark:text-[#8EC3E3]"
                  aria-hidden="true"
                >
                  {ROLE_META[role].icon}
                </span>
                {ROLE_META[role].label}
              </span>
              <span className="block font-body text-label-sm text-on-surface-variant dark:text-[#B4C8D6] truncate mt-0.5">
                UI preview only
              </span>
            </button>
          ))}
        </div>
      </section>

      <footer className="text-center pb-gutter-sm">
        <p className="font-body text-body-md text-the-gorge dark:text-[#EAF2F7]">
          New to HeatWave?{' '}
          <button
            type="button"
            onClick={onGoToRegistration}
            className="font-label text-label-lg text-frost dark:text-[#8EC3E3] hover:underline"
          >
            Create account
          </button>
        </p>
      </footer>
    </AuthShell>
  );
}
