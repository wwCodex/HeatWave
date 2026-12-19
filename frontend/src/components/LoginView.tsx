import { FormEvent, useState } from 'react';
import { ROLE_META, UserAccount } from '../types/heatwave';
import { AuthShell } from './AuthShell';

interface LoginViewProps {
  demoUsers: UserAccount[];
  onLogin: (email: string, password: string) => string | null;
  onQuickLogin: (userId: string) => void;
  onGoToRegistration: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  hideSnow: boolean;
  onToggleSnow: () => void;
  verifiedShelterCount: number;
  deliveredItemsCount: number;
  openPickupCount: number;
}

const inputClass =
  'w-full rounded-DEFAULT bg-surface-container-low dark:bg-[#12222D] text-the-gorge dark:text-[#EAF2F7] border border-outline-variant dark:border-[#2A4354] px-gutter-md py-gutter-12 font-body text-body-md placeholder:text-outline dark:placeholder:text-[#7E96A8] focus:border-frost dark:focus:border-[#6EA1C0] focus:ring-2 focus:ring-frost-tint dark:focus:ring-[#1A3A4F] focus:outline-none transition-colors';

export function LoginView({
  demoUsers,
  onLogin,
  onQuickLogin,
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

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!email.trim() || !password) {
      setErrorMessage('Please enter both your email address and password.');
      return;
    }
    const err = onLogin(email.trim().toLowerCase(), password);
    if (err) setErrorMessage(err);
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
        <h1 className="font-headline text-headline-lg-mobile text-the-gorge dark:text-[#EAF2F7] text-balance">
          Welcome back
        </h1>
        <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6] text-pretty">
          Sign in to continue coordinating winter warmth with HeatWave.
        </p>
      </section>

      <section className="bg-surface dark:bg-[#162936] rounded-2xl p-gutter-lg border border-outline-variant dark:border-[#2A4354] shadow-sm flex flex-col gap-gutter-md">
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
            className="w-full min-h-[48px] mt-gutter-xs inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-lg bg-frost text-on-frost font-label text-label-lg shadow-sm transition-transform duration-100 ease-out active:scale-[0.98] hover:bg-mountains focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-frost"
          >
            Log in to HeatWave
          </button>
        </form>
      </section>

      {/* Quick Workspace Switcher */}
      <section className="flex flex-col gap-gutter-sm">
        <p className="font-label text-label-md text-on-surface-variant dark:text-[#B4C8D6] text-center">
          Or explore a pre-loaded role workspace
        </p>
        <div className="grid grid-cols-2 gap-gutter-sm">
          {demoUsers.slice(0, 4).map((u) => (
            <button
              key={u.id}
              type="button"
              onClick={() => onQuickLogin(u.id)}
              className="rounded-xl p-gutter-12 bg-surface dark:bg-[#162936] border border-outline-variant dark:border-[#2A4354] text-left hover:bg-frost-tint dark:hover:bg-[#1A3A4F] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frost"
            >
              <span className="flex items-center gap-2 font-label text-label-md text-the-gorge dark:text-[#EAF2F7]">
                <span
                  className="material-symbols-outlined text-[18px] text-frost dark:text-[#6EA1C0]"
                  aria-hidden="true"
                >
                  {ROLE_META[u.role].icon}
                </span>
                {ROLE_META[u.role].label}
              </span>
              <span className="block font-body text-label-sm text-on-surface-variant dark:text-[#96B0C2] truncate mt-0.5">
                {u.fullName}
              </span>
            </button>
          ))}
        </div>
      </section>

      <footer className="text-center pb-gutter-sm">
        <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
          New to HeatWave?{' '}
          <button
            type="button"
            onClick={onGoToRegistration}
            className="font-label text-label-lg text-frost dark:text-[#6EA1C0] hover:underline"
          >
            Create account
          </button>
        </p>
      </footer>
    </AuthShell>
  );
}
