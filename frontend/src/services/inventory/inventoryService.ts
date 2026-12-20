import { ShelterInventoryItem } from '../../types/backend';
import { ApiClient, BackendNotConfiguredError, heatWaveApiClient } from '../api';

export interface UpdateInventoryQuantityInput {
  shelterId: string;
  inventoryItemId: string;
  delta: number;
}

export interface ToggleInventoryUrgencyInput {
  shelterId: string;
  inventoryItemId: string;
  urgent: boolean;
}

/**
 * Shelter Inventory read & mutation contract.
 * Map to actual Amplify Inventory model queries/mutations once schema.ts is provided.
 */
export interface InventoryService {
  listShelterInventory(shelterId: string): Promise<ShelterInventoryItem[]>;
  updateQuantity(input: UpdateInventoryQuantityInput): Promise<ShelterInventoryItem>;
  setUrgency(input: ToggleInventoryUrgencyInput): Promise<ShelterInventoryItem>;
}

export function createInventoryService(_client: ApiClient = heatWaveApiClient): InventoryService {
  return {
    async listShelterInventory() {
      throw new BackendNotConfiguredError('inventory.listByShelter');
    },
    async updateQuantity() {
      throw new BackendNotConfiguredError('inventory.updateQuantity');
    },
    async setUrgency() {
      throw new BackendNotConfiguredError('inventory.setUrgency');
    },
  };
}

export const inventoryService: InventoryService = createInventoryService();
