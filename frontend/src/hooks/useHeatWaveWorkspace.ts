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
      runAction(() => pickupService.claimPickup(donationId), 'Pickup claimed.'),
    [runAction]
  );

  const startPickup = useCallback(
    (pickupId: string) =>
      runAction(() => pickupService.startPickup(pickupId), 'Pickup route started.'),
    [runAction]
  );

  const confirmPickupArrival = useCallback(
    (pickupId: string) =>
      runAction(() => pickupService.confirmPickupArrival(pickupId), 'Arrival confirmed.'),
    [runAction]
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
      runAction(() => reservationService.confirmReservation(reservationId), 'Reservation confirmed.'),
    [runAction]
  );

  const rejectReservation = useCallback(
    (input: RejectReservationInput) =>
      runAction(() => reservationService.rejectReservation(input), 'Reservation rejected.'),
    [runAction]
  );

  // Multi-step delivery operations (no direct shortcut to delivered)
  const dispatchDelivery = useCallback(
    (input: DispatchDeliveryInput) =>
      runAction(() => deliveryService.dispatchDelivery(input), 'Delivery dispatched.'),
    [runAction]
  );

  const markDeliveryEnRoute = useCallback(
    (deliveryId: string) =>
      runAction(() => deliveryService.markEnRoute(deliveryId), 'Marked en route.'),
    [runAction]
  );

  const confirmDeliveryArrival = useCallback(
    (deliveryId: string) =>
      runAction(() => deliveryService.confirmArrival(deliveryId), 'Delivery arrival confirmed.'),
    [runAction]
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
