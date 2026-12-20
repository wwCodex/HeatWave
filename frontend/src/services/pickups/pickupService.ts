import { BackendFunctionGroup, DonationMatchingOperation, PickupRecord } from '../../types/backend';
import { ApiClient, BackendNotConfiguredError, heatWaveApiClient } from '../api';

export interface VerifyPickupOtpInput {
  pickupId: string;
  otpCode: string;
}

export interface SubmitCollectionInspectionInput {
  pickupId: string;
  accepted: boolean;
  collectedItemCount: number;
  notes?: string;
  // Auth-derived (shelterId = authenticated user's id for SHELTER role).
  // Provided by the workspace hook from the current session.
  shelterId?: string;
}

/**
 * Multi-step Pickup workflow interface.
 * Covers every required transition (no single-click completion shortcut):
 *   claim -> start -> arrival -> OTP verification -> collection inspection
 * Operation names and argument fields verified against the
 * `donation-matching` handler source.
 */
export interface PickupService {
  listPickups(filters?: { donationId?: string; volunteerId?: string }): Promise<PickupRecord[]>;
  claimPickup(donationId: string, volunteerId: string, volunteerName: string, volunteerPhone: string): Promise<PickupRecord>;
  startPickup(pickupId: string, volunteerId: string): Promise<PickupRecord>;
  confirmPickupArrival(pickupId: string, volunteerId: string): Promise<PickupRecord>;
  verifyPickupOtp(input: VerifyPickupOtpInput): Promise<PickupRecord>;
  submitCollectionInspection(input: SubmitCollectionInspectionInput): Promise<PickupRecord>;
}

export function createPickupService(client: ApiClient = heatWaveApiClient): PickupService {
  return {
    async listPickups() {
      throw new BackendNotConfiguredError('pickups.list');
    },

    async claimPickup(donationId, volunteerId, volunteerName, volunteerPhone) {
      return client.invokeFunctionGroup<PickupRecord>({
        functionGroup: BackendFunctionGroup.DonationMatching,
        operation: DonationMatchingOperation.ClaimPickup,
        payload: { donationId, volunteerId, volunteerName, volunteerPhone },
      });
    },

    async startPickup(pickupId, volunteerId) {
      return client.invokeFunctionGroup<PickupRecord>({
        functionGroup: BackendFunctionGroup.DonationMatching,
        operation: DonationMatchingOperation.StartPickup,
        payload: { pickupId, volunteerId },
      });
    },

    async confirmPickupArrival(pickupId, volunteerId) {
      return client.invokeFunctionGroup<PickupRecord>({
        functionGroup: BackendFunctionGroup.DonationMatching,
        operation: DonationMatchingOperation.ArrivePickup,
        payload: { pickupId, volunteerId },
      });
    },

    async verifyPickupOtp(input) {
      return client.invokeFunctionGroup<PickupRecord>({
        functionGroup: BackendFunctionGroup.DonationMatching,
        operation: DonationMatchingOperation.VerifyPickupOTP,
        payload: { pickupId: input.pickupId, otpCode: input.otpCode },
      });
    },

    async submitCollectionInspection(input) {
      return client.invokeFunctionGroup<PickupRecord>({
        functionGroup: BackendFunctionGroup.DonationMatching,
        operation: DonationMatchingOperation.SubmitPickupCollection,
        payload: {
          pickupId: input.pickupId,
          shelterId: input.shelterId,
          accepted: input.accepted,
          collectedItemCount: input.collectedItemCount,
          notes: input.notes,
        },
      });
    },
  };
}

export const pickupService: PickupService = createPickupService();
