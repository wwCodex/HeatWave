import { BackendFunctionGroup, ReservationRecord } from '../../types/backend';
import { ApiClient, BackendNotConfiguredError, heatWaveApiClient } from '../api';

export interface CreateReservationInput {
  donationId: string;
  shelterId: string;
  inventoryItemId?: string;
  reservedQty: number;
}

export interface RejectReservationInput {
  reservationId: string;
  reason: string;
}

/**
 * Reservation & `inventory-reservation` Lambda group interface.
 * Exact Lambda operation names and argument fields must be confirmed from the
 * Amplify Gen 2 `inventory-reservation` handler source.
 */
export interface ReservationService {
  listReservations(filters?: { shelterId?: string; donationId?: string }): Promise<ReservationRecord[]>;
  reserveInventory(input: CreateReservationInput): Promise<ReservationRecord>;
  confirmReservation(reservationId: string): Promise<ReservationRecord>;
  rejectReservation(input: RejectReservationInput): Promise<ReservationRecord>;
}

export function createReservationService(
  client: ApiClient = heatWaveApiClient
): ReservationService {
  return {
    async listReservations() {
      throw new BackendNotConfiguredError(
        'reservations.list',
        BackendFunctionGroup.InventoryReservation
      );
    },

    async reserveInventory(input) {
      return client.invokeFunctionGroup<ReservationRecord>({
        functionGroup: BackendFunctionGroup.InventoryReservation,
        operation: 'PENDING_BACKEND_OPERATION_RESERVATION_CREATE',
        payload: input,
      });
    },

    async confirmReservation(reservationId) {
      return client.invokeFunctionGroup<ReservationRecord>({
        functionGroup: BackendFunctionGroup.InventoryReservation,
        operation: 'PENDING_BACKEND_OPERATION_RESERVATION_CONFIRM',
        payload: { reservationId },
      });
    },

    async rejectReservation(input) {
      return client.invokeFunctionGroup<ReservationRecord>({
        functionGroup: BackendFunctionGroup.InventoryReservation,
        operation: 'PENDING_BACKEND_OPERATION_RESERVATION_REJECT',
        payload: input,
      });
    },
  };
}

export const reservationService: ReservationService = createReservationService();
