import { ShelterRecord, ShelterVerificationStatus } from '../../types/backend';
import { PublicImpactMetrics } from '../../types/heatwave';
import { ApiClient, BackendNotConfiguredError, heatWaveApiClient } from '../api';

/**
 * Shelter directory, verification, and bed capacity contract.
 * Admin approval/decline mutations must execute server-side with ADMIN auth.
 */
export interface ShelterService {
  listShelters(): Promise<ShelterRecord[]>;
  getShelterById(shelterId: string): Promise<ShelterRecord>;
  getPublicImpactMetrics(): Promise<PublicImpactMetrics>;
  updateOccupiedBeds(shelterId: string, delta: number): Promise<ShelterRecord>;
  setVerificationStatus(
    shelterId: string,
    status: ShelterVerificationStatus
  ): Promise<ShelterRecord>;
}

export function createShelterService(_client: ApiClient = heatWaveApiClient): ShelterService {
  return {
    async listShelters() {
      throw new BackendNotConfiguredError('shelters.list');
    },
    async getShelterById() {
      throw new BackendNotConfiguredError('shelters.getById');
    },
    async getPublicImpactMetrics() {
      throw new BackendNotConfiguredError('shelters.publicImpactMetrics');
    },
    async updateOccupiedBeds() {
      throw new BackendNotConfiguredError('shelters.updateOccupiedBeds');
    },
    async setVerificationStatus() {
      throw new BackendNotConfiguredError('admin.setShelterVerificationStatus');
    },
  };
}

export const shelterService: ShelterService = createShelterService();
