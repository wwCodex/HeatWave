import { FormEvent, useState } from 'react';
import {
  ROLE_META,
  UserRole,
  VEHICLE_CAPACITY_OPTIONS,
} from '../types/heatwave';
import { AuthShell } from './AuthShell';

export interface RegistrationPayload {
  role: UserRole;
  fullName: string;
  email: string;
  phone: string;
  password: string;
  pickupNeighborhood?: string;
  serviceLocation?: string;
  vehicleCapacity?: string;
  organizationName?: string;
  representativeName?: string;
  shelterAddress?: string;
  inviteCode?: string;
}

interface RegistrationViewProps {
  selectedRole: UserRole;
  onSelectRole: (role: UserRole) => void;
  onSubmit: (payload: RegistrationPayload) => string | null;
  onGoToRoleSelection: () => void;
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

const inputClass =
  'w-full rounded-DEFAULT bg-surface-container-low dark:bg-[#12222D] text-the-gorge dark:text-[#EAF2F7] border border-outline-variant dark:border-[#2A4354] px-gutter-md py-gutter-12 font-body text-body-md placeholder:text-outline dark:placeholder:text-[#7E96A8] focus:border-frost dark:focus:border-[#6EA1C0] focus:ring-2 focus:ring-frost-tint dark:focus:ring-[#1A3A4F] focus:outline-none transition-colors';

export function RegistrationView({
  selectedRole,
  onSelectRole,
  onSubmit,
  onGoToRoleSelection,
  onGoToLogin,
  isDark,
  onToggleTheme,
  hideSnow,
  onToggleSnow,
  verifiedShelterCount,
  deliveredItemsCount,
  openPickupCount,
}: RegistrationViewProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Donor field
  const [pickupNeighborhood, setPickupNeighborhood] = useState('');

  // Volunteer fields
  const [serviceLocation, setServiceLocation] = useState('');
  const [vehicleCapacity, setVehicleCapacity] = useState<string>(VEHICLE_CAPACITY_OPTIONS[0]);

  // Shelter fields
  const [organizationName, setOrganizationName] = useState('');
  const [representativeName, setRepresentativeName] = useState('');
  const [shelterAddress, setShelterAddress] = useState('');

  // Admin field
  const [inviteCode, setInviteCode] = useState('');

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const meta = ROLE_META[selectedRole];

  const handleFormSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!fullName.trim()) {
      setErrorMessage(`Please enter your ${meta.nameLabel.toLowerCase()}.`);
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    if (!phone.trim()) {
      setErrorMessage('Please enter a mobile number for pickup coordination.');
      return;
    }
    if (selectedRole === UserRole.Shelter) {
      if (!organizationName.trim()) {
        setErrorMessage('Please enter your shelter organization name.');
        return;
      }
      if (!shelterAddress.trim()) {
        setErrorMessage('Please enter the shelter street address.');
        return;
      }
    }
    if (selectedRole === UserRole.Admin && !inviteCode.trim()) {
      setErrorMessage('Please enter an administrator invite code (e.g. HW-ADMIN-7421).');
      return;
    }
    if (password.length < 8) {
      setErrorMessage('Please create a password with at least 8 characters.');
      return;
    }

    const resultError = onSubmit({
      role: selectedRole,
      fullName: fullName.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      password,
      pickupNeighborhood: pickupNeighborhood.trim() || 'Cedar Hills, Sector 4',
      serviceLocation: serviceLocation.trim() || 'Northside & Cedar Hills',
      vehicleCapacity,
      organizationName: organizationName.trim(),
      representativeName: representativeName.trim() || fullName.trim(),
      shelterAddress: shelterAddress.trim(),
      inviteCode: inviteCode.trim().toUpperCase(),
    });

    if (resultError) {
      setErrorMessage(resultError);
    }
  };

  return (
    <AuthShell
      backLabel="Back to Role Selection"
      onBack={onGoToRoleSelection}
      isDark={isDark}
      onToggleTheme={onToggleTheme}
      hideSnow={hideSnow}
      onToggleSnow={onToggleSnow}
      verifiedShelterCount={verifiedShelterCount}
      deliveredItemsCount={deliveredItemsCount}
      openPickupCount={openPickupCount}
    >
      {/* Title */}
      <section className="flex flex-col gap-gutter-xs">
        <h1 className="font-headline text-headline-lg-mobile text-the-gorge dark:text-[#EAF2F7] text-balance">
          Create your account
        </h1>
        <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6] text-pretty">
          Fields adapt automatically to your selected HeatWave role.
        </p>
      </section>

      {/* Adaptive Role Switcher */}
      <section
        aria-label="Role selector"
        role="tablist"
        className="grid grid-cols-4 gap-gutter-xs bg-surface dark:bg-[#162936] p-gutter-xs rounded-xl border border-outline-variant dark:border-[#2A4354]"
      >
        {ROLE_ORDER.map((role) => {
          const active = selectedRole === role;
          return (
            <button
              key={role}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                onSelectRole(role);
                setErrorMessage(null);
              }}
              className={`min-h-[38px] py-gutter-sm rounded-lg font-label text-label-md transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frost ${
                active
                  ? 'bg-frost text-on-frost shadow-sm'
                  : 'text-on-surface-variant dark:text-[#B4C8D6] hover:bg-frost-tint dark:hover:bg-[#1A3A4F]'
              }`}
            >
              {ROLE_META[role].shortLabel}
            </button>
          );
        })}
      </section>

      {/* Form Card */}
      <section className="bg-surface dark:bg-[#162936] rounded-2xl p-gutter-lg border border-outline-variant dark:border-[#2A4354] shadow-sm flex flex-col gap-gutter-md">
        <form onSubmit={handleFormSubmit} className="flex flex-col gap-gutter-md" noValidate>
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

          {/* Full Name */}
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-the-gorge dark:text-[#EAF2F7]">
              {meta.nameLabel}
            </span>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder={
                selectedRole === UserRole.Shelter
                  ? 'Elena Rostova'
                  : selectedRole === UserRole.Admin
                  ? 'Priya Nair'
                  : 'Maya Lin'
              }
              autoComplete="name"
              className={inputClass}
            />
          </label>

          {/* Email */}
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

          {/* Phone */}
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-the-gorge dark:text-[#EAF2F7]">
              Mobile number
            </span>
            <input
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+1 (555) 234-8910"
              autoComplete="tel"
              className={inputClass}
            />
          </label>

          {/* Role-Adaptive Fields */}
          {selectedRole === UserRole.Donor && (
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-the-gorge dark:text-[#EAF2F7]">
                Default pickup neighborhood
              </span>
              <input
                type="text"
                value={pickupNeighborhood}
                onChange={(e) => setPickupNeighborhood(e.target.value)}
                placeholder="Cedar Hills, Sector 4"
                className={inputClass}
              />
            </label>
          )}

          {selectedRole === UserRole.Volunteer && (
            <div className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-the-gorge dark:text-[#EAF2F7]">
                  Service location / neighborhood
                </span>
                <input
                  type="text"
                  value={serviceLocation}
                  onChange={(e) => setServiceLocation(e.target.value)}
                  placeholder="Northside & Cedar Hills"
                  className={inputClass}
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-the-gorge dark:text-[#EAF2F7]">
                  Vehicle type &amp; capacity
                </span>
                <select
                  value={vehicleCapacity}
                  onChange={(e) => setVehicleCapacity(e.target.value)}
                  className={inputClass}
                >
                  {VEHICLE_CAPACITY_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {selectedRole === UserRole.Shelter && (
            <div className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-the-gorge dark:text-[#EAF2F7]">
                  Organization name
                </span>
                <input
                  type="text"
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  placeholder="Northside Winter Shelter"
                  className={inputClass}
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-the-gorge dark:text-[#EAF2F7]">
                  Representative name
                </span>
                <input
                  type="text"
                  value={representativeName}
                  onChange={(e) => setRepresentativeName(e.target.value)}
                  placeholder="Elena Rostova"
                  className={inputClass}
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-the-gorge dark:text-[#EAF2F7]">
                  Shelter street address
                </span>
                <input
                  type="text"
                  value={shelterAddress}
                  onChange={(e) => setShelterAddress(e.target.value)}
                  placeholder="920 Pine Ridge Blvd"
                  className={inputClass}
                />
              </label>
              <div className="rounded-DEFAULT bg-warning-tint dark:bg-[#3A2811] text-warning dark:text-[#F6C88A] p-gutter-12 flex items-start gap-gutter-sm">
                <span
                  className="material-symbols-outlined text-title-md shrink-0"
                  aria-hidden="true"
                >
                  hourglass_top
                </span>
                <span className="font-body text-body-md">
                  Pending Approval: Shelters enter verification review by an Admin before receiving deliveries.
                </span>
              </div>
            </div>
          )}

          {selectedRole === UserRole.Admin && (
            <div className="flex flex-col gap-gutter-xs">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-the-gorge dark:text-[#EAF2F7]">
                  Administrator invite code
                </span>
                <input
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="HW-ADMIN-XXXX"
                  className={`${inputClass} uppercase font-mono`}
                />
              </label>
              <p className="font-body text-label-sm text-on-surface-variant dark:text-[#96B0C2]">
                Active demo invite code:{' '}
                <button
                  type="button"
                  onClick={() => setInviteCode('HW-ADMIN-7421')}
                  className="font-mono font-semibold text-frost dark:text-[#6EA1C0] hover:underline"
                >
                  HW-ADMIN-7421
                </button>
              </p>
            </div>
          )}

          {/* Password */}
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-the-gorge dark:text-[#EAF2F7]">
              Create password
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
                placeholder="At least 8 characters"
                autoComplete="new-password"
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

          {/* Primary Action */}
          <button
            type="submit"
            className="w-full min-h-[48px] mt-gutter-xs inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-lg bg-frost text-on-frost font-label text-label-lg shadow-sm transition-transform duration-100 ease-out active:scale-[0.98] hover:bg-mountains focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-frost"
          >
            <span>{meta.submitLabel}</span>
          </button>
        </form>
      </section>

      <footer className="text-center pb-gutter-sm">
        <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
          Already have an account?{' '}
          <button
            type="button"
            onClick={onGoToLogin}
            className="font-label text-label-lg text-frost dark:text-[#6EA1C0] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-frost rounded-sm"
          >
            Log in
          </button>
        </p>
      </footer>
    </AuthShell>
  );
}
