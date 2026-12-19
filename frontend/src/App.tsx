import { useEffect, useMemo, useState } from 'react';
import { DashboardShell } from './components/DashboardShell';
import { AdminDashboard } from './components/dashboards/AdminDashboard';
import { DonorDashboard } from './components/dashboards/DonorDashboard';
import { ShelterDashboard } from './components/dashboards/ShelterDashboard';
import { VolunteerDashboard } from './components/dashboards/VolunteerDashboard';
import { LoginView } from './components/LoginView';
import { RegistrationPayload, RegistrationView } from './components/RegistrationView';
import { RoleSelectionView } from './components/RoleSelectionView';
import { SnowfallOverlay } from './components/SnowfallOverlay';
import {
  generateInviteCode,
  loadHeatWaveState,
  saveHeatWaveState,
  SNOW_STORAGE_KEY,
  THEME_STORAGE_KEY,
} from './data/store';
import {
  AppScreen,
  DonationStatus,
  HeatWaveState,
  ShelterVerificationStatus,
  UserAccount,
  UserRole,
} from './types/heatwave';

function readInitialTheme(): boolean {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
  } catch {
    return false;
  }
}

function readInitialHideSnow(): boolean {
  try {
    return localStorage.getItem(SNOW_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function readInitialRoleFromUrl(): UserRole {
  try {
    const param = new URLSearchParams(window.location.search).get('role');
    if (
      param === UserRole.Donor ||
      param === UserRole.Volunteer ||
      param === UserRole.Shelter ||
      param === UserRole.Admin
    ) {
      return param;
    }
  } catch {
    // Fallback to donor.
  }
  return UserRole.Donor;
}

export default function App() {
  const [state, setState] = useState<HeatWaveState>(() => loadHeatWaveState());
  const [screen, setScreen] = useState<AppScreen>(() => {
    const loaded = loadHeatWaveState();
    return loaded.currentUserId ? AppScreen.Dashboard : AppScreen.Registration;
  });
  const [selectedRole, setSelectedRole] = useState<UserRole>(() => readInitialRoleFromUrl());
  const [isDark, setIsDark] = useState<boolean>(() => readInitialTheme());
  const [hideSnow, setHideSnow] = useState<boolean>(() => readInitialHideSnow());
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    saveHeatWaveState(state);
  }, [state]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage error.
    }
  }, [isDark]);

  useEffect(() => {
    try {
      localStorage.setItem(SNOW_STORAGE_KEY, hideSnow ? '1' : '0');
    } catch {
      // Ignore storage error.
    }
  }, [hideSnow]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  const currentUser: UserAccount | null = useMemo(
    () => state.users.find((u) => u.id === state.currentUserId) ?? null,
    [state.users, state.currentUserId]
  );

  const verifiedShelterCount = useMemo(
    () =>
      state.shelters.filter((s) => s.status === ShelterVerificationStatus.Approved).length,
    [state.shelters]
  );
  const deliveredItemsCount = useMemo(
    () =>
      state.donations
        .filter((d) => d.status === DonationStatus.Delivered)
        .reduce((sum, d) => sum + d.itemCount, 0),
    [state.donations]
  );
  const openPickupCount = useMemo(
    () => state.donations.filter((d) => d.status === DonationStatus.Scheduled).length,
    [state.donations]
  );

  const handleRegister = (payload: RegistrationPayload): string | null => {
    const duplicate = state.users.find(
      (u) => u.email.toLowerCase() === payload.email.toLowerCase()
    );
    if (duplicate) {
      return 'An account with this email already exists. Please log in instead.';
    }

    if (payload.role === UserRole.Admin) {
      const codeMatch = state.inviteCodes.find(
        (ic) => ic.active && ic.code.toUpperCase() === (payload.inviteCode || '').toUpperCase()
      );
      if (!codeMatch) {
        return 'Invalid or already used administrator invite code. Try HW-ADMIN-7421.';
      }
    }

    const today = new Date().toISOString().slice(0, 10);
    const newUserId = `user-${Date.now()}`;
    let createdShelterId: string | undefined;

    setState((prev) => {
      let nextShelters = prev.shelters;
      let nextCodes = prev.inviteCodes;

      if (payload.role === UserRole.Shelter) {
        createdShelterId = `shelter-${Date.now()}`;
        nextShelters = [
          {
            id: createdShelterId,
            organizationName: payload.organizationName || payload.fullName,
            representativeName: payload.representativeName || payload.fullName,
            address: payload.shelterAddress || 'Address pending confirmation',
            phone: payload.phone,
            email: payload.email,
            status: ShelterVerificationStatus.Pending,
            submittedAt: today,
            capacityBeds: 40,
            occupiedBeds: 18,
            needs: [
              { id: `n-${Date.now()}-1`, category: 'Insulated Winter Coats', urgent: true, neededQty: 25, currentQty: 5 },
              { id: `n-${Date.now()}-2`, category: 'Wool Blankets & Bedding', urgent: true, neededQty: 30, currentQty: 8 },
            ],
          },
          ...prev.shelters,
        ];
      }

      if (payload.role === UserRole.Admin && payload.inviteCode) {
        nextCodes = prev.inviteCodes.map((ic) =>
          ic.code.toUpperCase() === payload.inviteCode?.toUpperCase()
            ? { ...ic, active: false, usedBy: payload.fullName }
            : ic
        );
      }

      const newUser: UserAccount = {
        id: newUserId,
        role: payload.role,
        fullName: payload.fullName,
        email: payload.email,
        phone: payload.phone,
        password: payload.password,
        createdAt: today,
        pickupNeighborhood: payload.pickupNeighborhood,
        serviceLocation: payload.serviceLocation,
        vehicleCapacity: payload.vehicleCapacity,
        organizationName: payload.organizationName,
        representativeName: payload.representativeName,
        shelterAddress: payload.shelterAddress,
        shelterId: createdShelterId,
        inviteCodeUsed: payload.inviteCode,
      };

      return {
        ...prev,
        users: [...prev.users, newUser],
        shelters: nextShelters,
        inviteCodes: nextCodes,
        currentUserId: newUserId,
      };
    });

    setScreen(AppScreen.Dashboard);
    showToast(
      payload.role === UserRole.Shelter
        ? 'Shelter registered and sent for Admin verification.'
        : `Welcome to HeatWave, ${payload.fullName}.`
    );
    return null;
  };

  const handleLogin = (email: string, password: string): string | null => {
    const user = state.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    if (!user) {
      return 'No account found for that email address. Try creating one or use a quick role below.';
    }
    if (user.password !== password) {
      return 'Incorrect password. Demo accounts use "password123".';
    }
    setState((prev) => ({ ...prev, currentUserId: user.id }));
    setScreen(AppScreen.Dashboard);
    showToast(`Signed in as ${user.fullName}.`);
    return null;
  };

  const handleQuickLogin = (userId: string) => {
    const target = state.users.find((u) => u.id === userId);
    if (!target) return;
    setState((prev) => ({ ...prev, currentUserId: target.id }));
    setScreen(AppScreen.Dashboard);
  };

  const handleSwitchRoleUser = (role: UserRole) => {
    const target = state.users.find((u) => u.role === role);
    if (target) {
      setState((prev) => ({ ...prev, currentUserId: target.id }));
      setScreen(AppScreen.Dashboard);
    } else {
      setSelectedRole(role);
      setScreen(AppScreen.Registration);
    }
  };

  const handleSignOut = () => {
    setState((prev) => ({ ...prev, currentUserId: null }));
    setScreen(AppScreen.Login);
  };

  const handleCreateDonation = (input: {
    neighborhood: string;
    pickupWindow: string;
    category: string;
    itemCount: number;
    notes: string;
    shelterId: string;
  }) => {
    if (!currentUser) return;
    const shelter = state.shelters.find((s) => s.id === input.shelterId);
    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      donations: [
        {
          id: `don-${Date.now()}`,
          donorId: currentUser.id,
          donorName: currentUser.fullName,
          neighborhood: input.neighborhood,
          pickupWindow: input.pickupWindow,
          category: input.category,
          itemCount: input.itemCount,
          notes: input.notes,
          status: DonationStatus.Scheduled,
          createdAt: today,
          shelterId: shelter?.id,
          shelterName: shelter?.organizationName,
        },
        ...prev.donations,
      ],
    }));
    showToast('Pickup request posted for nearby volunteers.');
  };

  const handleCancelDonation = (donationId: string) => {
    setState((prev) => ({
      ...prev,
      donations: prev.donations.map((d) =>
        d.id === donationId ? { ...d, status: DonationStatus.Cancelled } : d
      ),
    }));
    showToast('Pickup request cancelled.');
  };

  const handleClaimPickup = (donationId: string) => {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      donations: prev.donations.map((d) =>
        d.id === donationId
          ? {
              ...d,
              status: DonationStatus.Claimed,
              volunteerId: currentUser.id,
              volunteerName: currentUser.fullName,
            }
          : d
      ),
    }));
    showToast('Pickup added to your route.');
  };

  const handleAdvanceStatus = (donationId: string, nextStatus: DonationStatus) => {
    setState((prev) => {
      const target = prev.donations.find((d) => d.id === donationId);
      const nextDonations = prev.donations.map((d) =>
        d.id === donationId ? { ...d, status: nextStatus } : d
      );
      let nextShelters = prev.shelters;
      if (target && nextStatus === DonationStatus.Delivered && target.shelterId) {
        nextShelters = prev.shelters.map((s) => {
          if (s.id !== target.shelterId) return s;
          return {
            ...s,
            needs: s.needs.map((n) =>
              n.category === target.category
                ? { ...n, currentQty: n.currentQty + target.itemCount }
                : n
            ),
          };
        });
      }
      return {
        ...prev,
        donations: nextDonations,
        shelters: nextShelters,
      };
    });
    showToast(
      nextStatus === DonationStatus.Delivered
        ? 'Delivery confirmed. Shelter stock updated.'
        : 'Marked as picked up and in transit.'
    );
  };

  const handleToggleNeedUrgent = (shelterId: string, needId: string) => {
    setState((prev) => ({
      ...prev,
      shelters: prev.shelters.map((s) =>
        s.id !== shelterId
          ? s
          : {
              ...s,
              needs: s.needs.map((n) => (n.id === needId ? { ...n, urgent: !n.urgent } : n)),
            }
      ),
    }));
  };

  const handleUpdateNeedQty = (shelterId: string, needId: string, delta: number) => {
    setState((prev) => ({
      ...prev,
      shelters: prev.shelters.map((s) =>
        s.id !== shelterId
          ? s
          : {
              ...s,
              needs: s.needs.map((n) =>
                n.id === needId ? { ...n, currentQty: Math.max(0, n.currentQty + delta) } : n
              ),
            }
      ),
    }));
  };

  const handleUpdateBeds = (shelterId: string, delta: number) => {
    setState((prev) => ({
      ...prev,
      shelters: prev.shelters.map((s) =>
        s.id !== shelterId
          ? s
          : {
              ...s,
              occupiedBeds: Math.max(0, Math.min(s.capacityBeds, s.occupiedBeds + delta)),
            }
      ),
    }));
  };

  const handleSetShelterStatus = (
    shelterId: string,
    status: ShelterVerificationStatus
  ) => {
    setState((prev) => ({
      ...prev,
      shelters: prev.shelters.map((s) => (s.id === shelterId ? { ...s, status } : s)),
    }));
    showToast(`Shelter marked as ${status}.`);
  };

  const handleGenerateInviteCode = () => {
    const code = generateInviteCode();
    const today = new Date().toISOString().slice(0, 10);
    setState((prev) => ({
      ...prev,
      inviteCodes: [{ code, createdAt: today, active: true }, ...prev.inviteCodes],
    }));
    showToast(`Issued new invite code ${code}.`);
  };

  const sharedAuthProps = {
    isDark,
    onToggleTheme: () => setIsDark((d) => !d),
    hideSnow,
    onToggleSnow: () => setHideSnow((h) => !h),
    verifiedShelterCount,
    deliveredItemsCount,
    openPickupCount,
  };

  return (
    <>
      <SnowfallOverlay hidden={hideSnow} />

      {screen === AppScreen.Registration && (
        <RegistrationView
          selectedRole={selectedRole}
          onSelectRole={setSelectedRole}
          onSubmit={handleRegister}
          onGoToRoleSelection={() => setScreen(AppScreen.RoleSelection)}
          onGoToLogin={() => setScreen(AppScreen.Login)}
          {...sharedAuthProps}
        />
      )}

      {screen === AppScreen.RoleSelection && (
        <RoleSelectionView
          selectedRole={selectedRole}
          onChooseRole={(role) => {
            setSelectedRole(role);
            setScreen(AppScreen.Registration);
          }}
          onGoToLogin={() => setScreen(AppScreen.Login)}
          {...sharedAuthProps}
        />
      )}

      {screen === AppScreen.Login && (
        <LoginView
          demoUsers={state.users}
          onLogin={handleLogin}
          onQuickLogin={handleQuickLogin}
          onGoToRegistration={() => setScreen(AppScreen.Registration)}
          {...sharedAuthProps}
        />
      )}

      {screen === AppScreen.Dashboard && currentUser && (
        <DashboardShell
          user={currentUser}
          onSignOut={handleSignOut}
          onGoToRegistration={() => setScreen(AppScreen.Registration)}
          onSwitchRoleUser={handleSwitchRoleUser}
          isDark={isDark}
          onToggleTheme={() => setIsDark((d) => !d)}
          hideSnow={hideSnow}
          onToggleSnow={() => setHideSnow((h) => !h)}
        >
          {currentUser.role === UserRole.Donor && (
            <DonorDashboard
              user={currentUser}
              donations={state.donations}
              shelters={state.shelters}
              onCreateDonation={handleCreateDonation}
              onCancelDonation={handleCancelDonation}
            />
          )}

          {currentUser.role === UserRole.Volunteer && (
            <VolunteerDashboard
              user={currentUser}
              donations={state.donations}
              onClaimPickup={handleClaimPickup}
              onAdvanceStatus={handleAdvanceStatus}
            />
          )}

          {currentUser.role === UserRole.Shelter && (
            <ShelterDashboard
              user={currentUser}
              shelter={state.shelters.find((s) => s.id === currentUser.shelterId)}
              donations={state.donations}
              onToggleNeedUrgent={handleToggleNeedUrgent}
              onUpdateNeedQty={handleUpdateNeedQty}
              onUpdateBeds={handleUpdateBeds}
            />
          )}

          {currentUser.role === UserRole.Admin && (
            <AdminDashboard
              shelters={state.shelters}
              donations={state.donations}
              inviteCodes={state.inviteCodes}
              onSetShelterStatus={handleSetShelterStatus}
              onGenerateInviteCode={handleGenerateInviteCode}
            />
          )}
        </DashboardShell>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-xl bg-the-gorge dark:bg-[#EAF2F7] text-white dark:text-[#0E1B24] font-label text-label-md shadow-lg max-w-[90vw] text-center"
        >
          {toast}
        </div>
      )}
    </>
  );
}
