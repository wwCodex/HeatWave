import { BackendFunctionGroup, DonationRecord } from '../../types/backend';
import { CreateDonationInput } from '../../types/heatwave';
import { ApiClient, BackendNotConfiguredError, heatWaveApiClient } from '../api';

/**
 * Donation & `donation-matching` Lambda group interface.
 * Exact Lambda operation names and payload field shapes must be aligned once
 * the Amplify Gen 2 `donation-matching` handler source is supplied.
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
      throw new BackendNotConfiguredError('donations.list', BackendFunctionGroup.DonationMatching);
    },

    async createDonation() {
      throw new BackendNotConfiguredError('donations.create', BackendFunctionGroup.DonationMatching);
    },

    async cancelDonation() {
      throw new BackendNotConfiguredError('donations.cancel', BackendFunctionGroup.DonationMatching);
    },

    async requestDonationMatch(donationId) {
      return client.invokeFunctionGroup<DonationRecord>({
        functionGroup: BackendFunctionGroup.DonationMatching,
        // Operation literal intentionally requires confirmation from backend handler source.
        operation: 'PENDING_BACKEND_OPERATION_DONATION_MATCH',
        payload: { donationId },
      });
    },
  };
}

export const donationService: DonationService = createDonationService();
