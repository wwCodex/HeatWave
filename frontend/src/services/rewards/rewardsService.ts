import { BackendFunctionGroup, RewardRecord } from '../../types/backend';
import { ApiClient, BackendNotConfiguredError, heatWaveApiClient } from '../api';

/**
 * Rewards & `rewards-processor` Lambda group interface.
 * Exact Lambda operation names and reward calculation payloads must be aligned
 * once the Amplify Gen 2 `rewards-processor` handler source is supplied.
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
        operation: 'PENDING_BACKEND_OPERATION_REWARD_PROCESS',
        payload: { referenceId },
      });
    },
  };
}

export const rewardsService: RewardsService = createRewardsService();
