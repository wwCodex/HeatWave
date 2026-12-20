import { BackendFunctionGroup, DonationMatchingOperation, DonationRecord } from '../../types/backend';
import { CreateDonationInput } from '../../types/heatwave';
import { ApiClient, BackendNotConfiguredError, heatWaveApiClient } from '../api';

/**
 * Donation & `donation-matching` Lambda group interface.
 * Operation names and payload field shapes verified against the
 * `donation-matching` handler source.
 */
export interface DonationService {
  listDonations(filters?: { donorId?: string; shelterId?: string; volunteerId?: string }): Promise<DonationRecord[]>;
  createDonation(input: CreateDonationInput): Promise<DonationRecord>;
  cancelDonation(donationId: string): Promise<DonationRecord>;
  requestDonationMatch(donationId: string): Promise<DonationRecord>;
}

export function createDonationService(client: ApiClient = heatWaveApiClient): DonationService {
  return {
    async listDonations() {
      throw new BackendNotConfiguredError('donations.list');
    },

    async createDonation(input) {
      return client.invokeFunctionGroup<DonationRecord>({
        functionGroup: BackendFunctionGroup.DonationMatching,
        operation: DonationMatchingOperation.CreateDonation,
        payload: {
          donorId: input.donorId,
          category: input.category,
          quantity: input.itemCount,
          condition: input.condition,
          subCategory: undefined,
          size: undefined,
          donorName: undefined,
          donorPhone: undefined,
          description: input.notes,
          pickupInstructions: undefined,
          preferredPickupDate: undefined,
          preferredPickupTimeWindow: input.pickupWindow,
          photos: undefined,
        },
      });
    },

    async cancelDonation() {
      throw new BackendNotConfiguredError(
        'donations.cancel',
        BackendFunctionGroup.DonationMatching,
        'No cancelDonation operation exists in the donation-matching handler.'
      );
    },

    async requestDonationMatch() {
      throw new BackendNotConfiguredError(
        'donations.match',
        BackendFunctionGroup.DonationMatching,
        'No donation-match operation exists in the donation-matching handler.'
      );
    },
  };
}

export const donationService: DonationService = createDonationService();
