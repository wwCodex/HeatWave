import { BackendFunctionGroup, InventoryReservationOperation, ReservationRecord } from '../../types/backend';
import { ApiClient, BackendNotConfiguredError, heatWaveApiClient } from '../api';

export interface CreateReservationInput {
  donationId: string;
  shelterId: string;
  inventoryItemId?: string;
  reservedQty: number;
  // Backend-required field not previously in the frontend input:
  requestedByShelterName: string;
  // Auth-derived (requestedByShelterId = authenticated user's id for SHELTER role).
  // Provided by the workspace hook from the current session.
  requestedByShelterId?: string;
}

export interface RejectReservationInput {
  reservationId: string;
  reason: string;
  // Auth-derived (shelterId = authenticated user's id for SHELTER role).
  // Provided by the workspace hook from the current session.
  shelterId?: string;
}

/**
 * Reservation & `inventory-reservation` Lambda group interface.
 * Operation names and argument fields verified against the
 * `inventory-reservation` handler source.
 */
export interface ReservationService {
  listReservations(filters?: { shelterId?: string; donationId?: string }): Promise<ReservationRecord[]>;
  reserveInventory(input: CreateReservationInput): Promise<ReservationRecord>;
  confirmReservation(reservationId: string, shelterId: string): Promise<ReservationRecord>;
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
        operation: InventoryReservationOperation.ReserveInventory,
        payload: {
          // Backend argument names verified from handler source:
          inventoryId: input.inventoryItemId,
          requestedByShelterId: input.requestedByShelterId,
          requestedByShelterName: input.requestedByShelterName,
          quantity: input.reservedQty,
        },
      });
    },

    async confirmReservation(reservationId, shelterId) {
      return client.invokeFunctionGroup<ReservationRecord>({
        functionGroup: BackendFunctionGroup.InventoryReservation,
        operation: InventoryReservationOperation.ConfirmReservation,
        payload: { reservationId, shelterId },
      });
    },

    async rejectReservation(input) {
      return client.invokeFunctionGroup<ReservationRecord>({
        functionGroup: BackendFunctionGroup.InventoryReservation,
        operation: InventoryReservationOperation.RejectReservation,
        payload: { reservationId: input.reservationId, shelterId: input.shelterId },
      });
    },
  };
}

export const reservationService: ReservationService = createReservationService();
