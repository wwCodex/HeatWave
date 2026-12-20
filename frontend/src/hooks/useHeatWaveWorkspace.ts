import { useCallback, useState } from 'react';
import {
  authService,
  deliveryService,
  donationService,
  getUserFacingErrorMessage,
  inventoryService,
  pickupService,
  reservationService,
  rewardsService,
  shelterService,
} from '../services';
import { useAuthSession } from './useAuthSession';
import type {
  ConfirmDeliveryOtpInput,
  CreateReservationInput,
  DispatchDeliveryInput,
  RejectReservationInput,
  SubmitCollectionInspectionInput,
  VerifyPickupOtpInput,
} from '../services';
import {
  AdminInviteCodeRecord,
  CreateDonationInput,
  DeliveryRecord,
  DonationRecord,
  PickupRecord,
  PublicImpactMetrics,
  ReservationRecord,
  RewardRecord,
  ShelterRecord,
  ShelterVerificationStatus,
} from '../types/heatwave';

interface UseHeatWaveWorkspaceOptions {
  onNotify: (message: string) => void;
}

const EMPTY_PUBLIC_METRICS: PublicImpactMetrics = {
  verifiedShelterCount: null,
  deliveredItemsCount: null,
  openPickupCount: null,
};

/**
 * Coordinates frontend domain state with the typed backend service layer.
 * Starts empty (zero seeded mock business records). Every mutating action
 * invokes its corresponding service and surfaces BackendNotConfiguredError
 * honestly when endpoints are not yet configured.
 */
export function useHeatWaveWorkspace({ onNotify }: UseHeatWaveWorkspaceOptions) {
  const { currentUser } = useAuthSession();
  const [shelters] = useState<ShelterRecord[]>([]);
  const [donations] = useState<DonationRecord[]>([]);
  const [pickups] = useState<PickupRecord[]>([]);
  const [reservations] = useState<ReservationRecord[]>([]);
  const [deliveries] = useState<DeliveryRecord[]>([]);
  const [rewards] = useState<RewardRecord[]>([]);
  const [inviteCodes] = useState<AdminInviteCodeRecord[]>([]);
  const [publicMetrics] = useState<PublicImpactMetrics>(EMPTY_PUBLIC_METRICS);
  const [isBackendBusy, setIsBackendBusy] = useState(false);

  const runAction = useCallback(
    async <T,>(action: () => Promise<T>, successMessage?: string): Promise<T | null> => {
      setIsBackendBusy(true);
      try {
        const result = await action();
        if (successMessage) {
          onNotify(successMessage);
        }
        return result;
      } catch (error) {
        onNotify(getUserFacingErrorMessage(error));
        return null;
      } finally {
        setIsBackendBusy(false);
      }
    },
    [onNotify]
  );

  // Donation operations
  const createDonation = useCallback(
    (input: CreateDonationInput) =>
      runAction(() => donationService.createDonation(input), 'Pickup request submitted.'),
    [runAction]
  );

  const cancelDonation = useCallback(
    (donationId: string) =>
      runAction(() => donationService.cancelDonation(donationId), 'Pickup request cancelled.'),
    [runAction]
  );

  // Multi-step pickup operations
  const claimPickup = useCallback(
    (donationId: string) =>
      runAction(
        () =>
          pickupService.claimPickup(
            donationId,
            currentUser?.id ?? '',
            currentUser?.fullName ?? '',
            currentUser?.phone ?? ''
          ),
        'Pickup claimed.'
      ),
    [runAction, currentUser]
  );

  const startPickup = useCallback(
    (pickupId: string) =>
      runAction(
        () => pickupService.startPickup(pickupId, currentUser?.id ?? ''),
        'Pickup route started.'
      ),
    [runAction, currentUser]
  );

  const confirmPickupArrival = useCallback(
    (pickupId: string) =>
      runAction(
        () => pickupService.confirmPickupArrival(pickupId, currentUser?.id ?? ''),
        'Arrival confirmed.'
      ),
    [runAction, currentUser]
  );

  const verifyPickupOtp = useCallback(
    (input: VerifyPickupOtpInput) =>
      runAction(() => pickupService.verifyPickupOtp(input), 'Pickup OTP verified.'),
    [runAction]
  );

  const submitCollectionInspection = useCallback(
    (input: SubmitCollectionInspectionInput) =>
      runAction(
        () => pickupService.submitCollectionInspection(input),
        'Collection inspection submitted.'
      ),
    [runAction]
  );

  // Inventory & Reservation operations
  const updateInventoryQuantity = useCallback(
    (shelterId: string, inventoryItemId: string, delta: number) =>
      runAction(() =>
        inventoryService.updateQuantity({ shelterId, inventoryItemId, delta })
      ),
    [runAction]
  );

  const setInventoryUrgency = useCallback(
    (shelterId: string, inventoryItemId: string, urgent: boolean) =>
      runAction(() =>
        inventoryService.setUrgency({ shelterId, inventoryItemId, urgent })
      ),
    [runAction]
  );

  const reserveInventory = useCallback(
    (input: CreateReservationInput) =>
      runAction(() => reservationService.reserveInventory(input), 'Reservation requested.'),
    [runAction]
  );

  const confirmReservation = useCallback(
    (reservationId: string) =>
      runAction(
        () =>
          reservationService.confirmReservation(
            reservationId,
            currentUser?.shelterId ?? ''
          ),
        'Reservation confirmed.'
      ),
    [runAction, currentUser]
  );

  const rejectReservation = useCallback(
    (input: RejectReservationInput) =>
      runAction(() => reservationService.rejectReservation(input), 'Reservation rejected.'),
    [runAction]
  );

  // Multi-step delivery operations (no direct shortcut to delivered)
  const dispatchDelivery = useCallback(
    (input: DispatchDeliveryInput) =>
      runAction(
        () =>
          deliveryService.dispatchDelivery({
            ...input,
            volunteerId: input.volunteerId ?? currentUser?.id ?? '',
            volunteerName: input.volunteerName ?? currentUser?.fullName ?? '',
            volunteerPhone: input.volunteerPhone ?? currentUser?.phone ?? '',
          }),
        'Delivery dispatched.'
      ),
    [runAction, currentUser]
  );

  const markDeliveryEnRoute = useCallback(
    (deliveryId: string) =>
      runAction(
        () => deliveryService.markEnRoute(deliveryId, currentUser?.id ?? ''),
        'Marked en route.'
      ),
    [runAction, currentUser]
  );

  const confirmDeliveryArrival = useCallback(
    (deliveryId: string) =>
      runAction(
        () => deliveryService.confirmArrival(deliveryId, currentUser?.id ?? ''),
        'Delivery arrival confirmed.'
      ),
    [runAction, currentUser]
  );

  const confirmDeliveryOtp = useCallback(
    (input: ConfirmDeliveryOtpInput) =>
      runAction(() => deliveryService.confirmDeliveryOtp(input), 'Delivery OTP confirmed.'),
    [runAction]
  );

  const completeDelivery = useCallback(
    (deliveryId: string) =>
      runAction(() => deliveryService.completeDelivery(deliveryId), 'Delivery completed.'),
    [runAction]
  );

  // Rewards operations
  const requestRewardProcessing = useCallback(
    (referenceId: string) =>
      runAction(() => rewardsService.requestRewardProcessing(referenceId)),
    [runAction]
  );

  // Shelter & Admin operations
  const updateOccupiedBeds = useCallback(
    (shelterId: string, delta: number) =>
      runAction(() => shelterService.updateOccupiedBeds(shelterId, delta)),
    [runAction]
  );

  const setShelterVerificationStatus = useCallback(
    (shelterId: string, status: ShelterVerificationStatus) =>
      runAction(
        () => shelterService.setVerificationStatus(shelterId, status),
        `Shelter status updated.`
      ),
    [runAction]
  );

  const issueAdminInviteCode = useCallback(
    () => runAction(() => authService.issueAdminInviteCode(), 'Invite code issued.'),
    [runAction]
  );

  return {
    shelters,
    donations,
    pickups,
    reservations,
    deliveries,
    rewards,
    inviteCodes,
    publicMetrics,
    isBackendBusy,
    // Donations
    createDonation,
    cancelDonation,
    // Pickups
    claimPickup,
    startPickup,
    confirmPickupArrival,
    verifyPickupOtp,
    submitCollectionInspection,
    // Inventory
    updateInventoryQuantity,
    setInventoryUrgency,
    // Reservations
    reserveInventory,
    confirmReservation,
    rejectReservation,
    // Deliveries
    dispatchDelivery,
    markDeliveryEnRoute,
    confirmDeliveryArrival,
    confirmDeliveryOtp,
    completeDelivery,
    // Rewards
    requestRewardProcessing,
    // Shelters & Admin
    updateOccupiedBeds,
    setShelterVerificationStatus,
    issueAdminInviteCode,
  };
}
