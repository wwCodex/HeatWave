import { useCallback, useEffect, useState } from 'react';
import { DashboardShell } from './components/DashboardShell';
import { AdminDashboard } from './components/dashboards/AdminDashboard';
import { DonorDashboard } from './components/dashboards/DonorDashboard';
import { ShelterDashboard } from './components/dashboards/ShelterDashboard';
import { VolunteerDashboard } from './components/dashboards/VolunteerDashboard';
import { LoginView } from './components/LoginView';
import { RegistrationView } from './components/RegistrationView';
import { RoleSelectionView } from './components/RoleSelectionView';
import { SnowfallOverlay } from './components/SnowfallOverlay';
import { WinterLoadingScreen } from './components/WinterLoadingScreen';
import { purgeLegacyMockBusinessStorage } from './data/store';
import { useAuthSession, useHeatWaveWorkspace, useUiPreferences } from './hooks';
import { AppScreen, RegistrationPayload, UserRole } from './types/heatwave';

function readInitialRoleFromUrl(): UserRole {
  try {
    const param = new URLSearchParams(window.location.search).get('role')?.toUpperCase();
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
  const { isDark, toggleTheme, hideSnow, toggleSnow } = useUiPreferences();
  const { currentUser, isAuthenticating, signIn, register, signOut } = useAuthSession();

  const [screen, setScreen] = useState<AppScreen>(AppScreen.Registration);
  const [selectedRole, setSelectedRole] = useState<UserRole>(() => readInitialRoleFromUrl());
  const [previewRole, setPreviewRole] = useState<UserRole>(() => readInitialRoleFromUrl());
  const [showLoader, setShowLoader] = useState<boolean>(true);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    purgeLegacyMockBusinessStorage();
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 4200);
  }, []);

  const workspace = useHeatWaveWorkspace({ onNotify: showToast });

  const handleRegister = async (payload: RegistrationPayload): Promise<string | null> => {
    const result = await register(payload);
    if (result.error) {
      return result.error;
    }
    if (result.requiresVerification) {
      showToast('Account created. Please verify your email or phone to continue.');
      setScreen(AppScreen.Login);
      return null;
    }
    setScreen(AppScreen.Dashboard);
    showToast(`Welcome to HeatWave, ${payload.fullName}.`);
    return null;
  };

  const handleLogin = async (email: string, password: string): Promise<string | null> => {
    const error = await signIn(email, password);
    if (error) {
      return error;
    }
    setScreen(AppScreen.Dashboard);
    return null;
  };

  const handlePreviewWorkspace = (role: UserRole) => {
    setPreviewRole(role);
    setScreen(AppScreen.Dashboard);
  };

  const handleSignOut = async () => {
    await signOut();
    setScreen(AppScreen.Login);
  };

  const activeDashboardRole: UserRole = currentUser ? currentUser.role : previewRole;

  const sharedAuthProps = {
    isDark,
    onToggleTheme: toggleTheme,
    hideSnow,
    onToggleSnow: toggleSnow,
    verifiedShelterCount: workspace.publicMetrics.verifiedShelterCount,
    deliveredItemsCount: workspace.publicMetrics.deliveredItemsCount,
    openPickupCount: workspace.publicMetrics.openPickupCount,
  };

  return (
    <>
      {showLoader && (
        <WinterLoadingScreen
          hideSnow={hideSnow}
          onComplete={() => setShowLoader(false)}
        />
      )}

      <SnowfallOverlay hidden={hideSnow || showLoader} />

      {screen === AppScreen.Registration && (
        <RegistrationView
          selectedRole={selectedRole}
          onSelectRole={setSelectedRole}
          onSubmit={handleRegister}
          isSubmitting={isAuthenticating}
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
          onLogin={handleLogin}
          isSubmitting={isAuthenticating}
          onPreviewWorkspace={handlePreviewWorkspace}
          onGoToRegistration={() => setScreen(AppScreen.Registration)}
          {...sharedAuthProps}
        />
      )}

      {screen === AppScreen.Dashboard && (
        <DashboardShell
          user={currentUser}
          activeRole={activeDashboardRole}
          onSignOut={handleSignOut}
          onGoToRegistration={() => setScreen(AppScreen.Registration)}
          onGoToLogin={() => setScreen(AppScreen.Login)}
          onSelectPreviewRole={(role) => {
            if (!currentUser) {
              setPreviewRole(role);
            }
          }}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          hideSnow={hideSnow}
          onToggleSnow={toggleSnow}
        >
          {activeDashboardRole === UserRole.Donor && (
            <DonorDashboard
              user={currentUser}
              donations={workspace.donations}
              shelters={workspace.shelters}
              isBusy={workspace.isBackendBusy}
              onCreateDonation={workspace.createDonation}
              onCancelDonation={workspace.cancelDonation}
            />
          )}

          {activeDashboardRole === UserRole.Volunteer && (
            <VolunteerDashboard
              user={currentUser}
              donations={workspace.donations}
              pickups={workspace.pickups}
              deliveries={workspace.deliveries}
              isBusy={workspace.isBackendBusy}
              onClaimPickup={workspace.claimPickup}
              onStartPickup={workspace.startPickup}
              onConfirmPickupArrival={workspace.confirmPickupArrival}
              onVerifyPickupOtp={workspace.verifyPickupOtp}
              onSubmitCollectionInspection={workspace.submitCollectionInspection}
              onDispatchDelivery={workspace.dispatchDelivery}
              onMarkDeliveryEnRoute={workspace.markDeliveryEnRoute}
              onConfirmDeliveryArrival={workspace.confirmDeliveryArrival}
              onConfirmDeliveryOtp={workspace.confirmDeliveryOtp}
              onCompleteDelivery={workspace.completeDelivery}
            />
          )}

          {activeDashboardRole === UserRole.Shelter && (
            <ShelterDashboard
              user={currentUser}
              shelter={
                currentUser?.shelterId
                  ? workspace.shelters.find((s) => s.id === currentUser.shelterId)
                  : undefined
              }
              donations={workspace.donations}
              reservations={workspace.reservations}
              isBusy={workspace.isBackendBusy}
              onToggleNeedUrgent={workspace.setInventoryUrgency}
              onUpdateNeedQty={workspace.updateInventoryQuantity}
              onUpdateBeds={workspace.updateOccupiedBeds}
              onConfirmReservation={workspace.confirmReservation}
              onRejectReservation={workspace.rejectReservation}
            />
          )}

          {activeDashboardRole === UserRole.Admin && (
            <AdminDashboard
              shelters={workspace.shelters}
              donations={workspace.donations}
              inviteCodes={workspace.inviteCodes}
              isBusy={workspace.isBackendBusy}
              onSetShelterStatus={workspace.setShelterVerificationStatus}
              onGenerateInviteCode={workspace.issueAdminInviteCode}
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
