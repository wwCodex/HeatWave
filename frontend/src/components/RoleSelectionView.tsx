import { ROLE_META, UserRole } from '../types/heatwave';
import { AuthShell } from './AuthShell';

interface RoleSelectionViewProps {
  selectedRole: UserRole;
  onChooseRole: (role: UserRole) => void;
  onGoToLogin: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  hideSnow: boolean;
  onToggleSnow: () => void;
  verifiedShelterCount: number;
  deliveredItemsCount: number;
  openPickupCount: number;
}

const ROLE_ORDER: UserRole[] = [
  UserRole.Donor,
  UserRole.Volunteer,
  UserRole.Shelter,
  UserRole.Admin,
];

export function RoleSelectionView({
  selectedRole,
  onChooseRole,
  onGoToLogin,
  isDark,
  onToggleTheme,
  hideSnow,
  onToggleSnow,
  verifiedShelterCount,
  deliveredItemsCount,
  openPickupCount,
}: RoleSelectionViewProps) {
  return (
    <AuthShell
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
          Choose your role
        </h1>
        <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6] text-pretty">
          Select how you help move warmth across the neighborhood this winter.
        </p>
      </section>

      <section className="flex flex-col gap-gutter-12" aria-label="Available HeatWave roles">
        {ROLE_ORDER.map((role) => {
          const meta = ROLE_META[role];
          const isSelected = selectedRole === role;
          return (
            <button
              key={role}
              type="button"
              onClick={() => onChooseRole(role)}
              className={`w-full text-left rounded-2xl p-gutter-md bg-surface dark:bg-[#162936] border transition-all duration-150 flex items-start gap-gutter-md hover:bg-frost-tint/60 dark:hover:bg-[#1A3A4F]/70 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frost ${
                isSelected
                  ? 'border-frost dark:border-[#6EA1C0] shadow-sm'
                  : 'border-outline-variant dark:border-[#2A4354]'
              }`}
            >
              <span
                className={`inline-flex items-center justify-center w-11 h-11 rounded-xl shrink-0 ${
                  isSelected
                    ? 'bg-frost text-on-frost'
                    : 'bg-frost-tint dark:bg-[#1A3A4F] text-frost dark:text-[#6EA1C0]'
                }`}
              >
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  {meta.icon}
                </span>
              </span>
              <span className="flex-1 min-w-0">
                <span className="flex items-center justify-between gap-2">
                  <span className="font-headline text-title-lg text-the-gorge dark:text-[#EAF2F7]">
                    {meta.label}
                  </span>
                  <span
                    className="material-symbols-outlined text-on-surface-variant dark:text-[#96B0C2] text-[20px]"
                    aria-hidden="true"
                  >
                    arrow_forward
                  </span>
                </span>
                <span className="block font-label text-label-md text-frost dark:text-[#6EA1C0] mt-0.5">
                  {meta.tagline}
                </span>
                <span className="block font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6] mt-1">
                  {meta.description}
                </span>
              </span>
            </button>
          );
        })}
      </section>

      <footer className="text-center pb-gutter-sm">
        <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
          Already registered?{' '}
          <button
            type="button"
            onClick={onGoToLogin}
            className="font-label text-label-lg text-frost dark:text-[#6EA1C0] hover:underline"
          >
            Log in
          </button>
        </p>
      </footer>
    </AuthShell>
  );
}
