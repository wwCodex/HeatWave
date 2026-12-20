import { BackendFunctionGroup, RewardsProcessorOperation, RewardRecord } from '../../types/backend';
import { ApiClient, BackendNotConfiguredError, heatWaveApiClient } from '../api';

/**
 * Rewards & `rewards-processor` Lambda group interface.
 * Operation names and payload fields verified against the
 * `rewards-processor` handler source.
 *
 * Note: `awardRewardPoints` is ADMIN-only per the backend contract. A
 * donor-initiated "request reward" flow is not supported by the backend;
 * `listRewardsForUser` reads via the Amplify Data API (not via these Lambda routes).
 */
export interface RewardsService {
  listRewardsForUser(userId: string): Promise<RewardRecord[]>;
  requestRewardProcessing(referenceId: string): Promise<RewardRecord>;
}

export function createRewardsService(client: ApiClient = heatWaveApiClient): RewardsService {
  return {
    async listRewardsForUser() {
      throw new BackendNotConfiguredError(
        'rewards.listForUser',
        BackendFunctionGroup.RewardsProcessor
      );
    },

    async requestRewardProcessing(referenceId) {
      return client.invokeFunctionGroup<RewardRecord>({
        functionGroup: BackendFunctionGroup.RewardsProcessor,
        operation: RewardsProcessorOperation.AwardRewardPoints,
        payload: { referenceId },
      });
    },
  };
}

export const rewardsService: RewardsService = createRewardsService();
