import { BackendFunctionGroup, PickupRecord } from '../../types/backend';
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
}

/**
 * Multi-step Pickup workflow interface.
 * Covers every required transition (no single-click completion shortcut):
 *   claim -> start -> arrival -> OTP verification -> collection inspection
 */
export interface PickupService {
  listPickups(filters?: { donationId?: string; volunteerId?: string }): Promise<PickupRecord[]>;
  claimPickup(donationId: string): Promise<PickupRecord>;
  startPickup(pickupId: string): Promise<PickupRecord>;
  confirmPickupArrival(pickupId: string): Promise<PickupRecord>;
  verifyPickupOtp(input: VerifyPickupOtpInput): Promise<PickupRecord>;
  submitCollectionInspection(input: SubmitCollectionInspectionInput): Promise<PickupRecord>;
}

export function createPickupService(client: ApiClient = heatWaveApiClient): PickupService {
  return {
    async listPickups() {
      throw new BackendNotConfiguredError('pickups.list');
    },

    async claimPickup(donationId) {
      return client.invokeFunctionGroup<PickupRecord>({
        functionGroup: BackendFunctionGroup.DonationMatching,
        operation: 'PENDING_BACKEND_OPERATION_PICKUP_CLAIM',
        payload: { donationId },
      });
    },

    async startPickup() {
      throw new BackendNotConfiguredError('pickups.start');
    },

    async confirmPickupArrival() {
      throw new BackendNotConfiguredError('pickups.confirmArrival');
    },

    async verifyPickupOtp() {
      throw new BackendNotConfiguredError('pickups.verifyOtp');
    },

    async submitCollectionInspection() {
      throw new BackendNotConfiguredError('pickups.submitInspection');
    },
  };
}

export const pickupService: PickupService = createPickupService();
