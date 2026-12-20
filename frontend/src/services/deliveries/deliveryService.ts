import { BackendFunctionGroup, DeliveryConfirmationOperation, DeliveryRecord } from '../../types/backend';
import { ApiClient, BackendNotConfiguredError, heatWaveApiClient } from '../api';

export interface DispatchDeliveryInput {
  donationId: string;
  pickupId: string;
  reservationId: string;
  shelterId: string;
  // Auth-derived (volunteerId/Name/Phone = authenticated user's profile for VOLUNTEER role).
  // Provided by the workspace hook from the current session.
  volunteerId?: string;
  volunteerName?: string;
  volunteerPhone?: string;
}

export interface ConfirmDeliveryOtpInput {
  deliveryId: string;
  otpCode: string;
}

/**
 * Multi-step Delivery & `delivery-confirmation` Lambda group interface.
 * Enforces every required transition (never skips directly to delivered):
 *   dispatch -> en-route -> arrival -> delivery OTP confirm -> completion
 * Operation names and argument fields verified against the
 * `delivery-confirmation` handler source.
 */
export interface DeliveryService {
  listDeliveries(filters?: { shelterId?: string; volunteerId?: string }): Promise<DeliveryRecord[]>;
  dispatchDelivery(input: DispatchDeliveryInput): Promise<DeliveryRecord>;
  markEnRoute(deliveryId: string, volunteerId: string): Promise<DeliveryRecord>;
  confirmArrival(deliveryId: string, volunteerId: string): Promise<DeliveryRecord>;
  confirmDeliveryOtp(input: ConfirmDeliveryOtpInput): Promise<DeliveryRecord>;
  completeDelivery(deliveryId: string): Promise<DeliveryRecord>;
}

export function createDeliveryService(client: ApiClient = heatWaveApiClient): DeliveryService {
  return {
    async listDeliveries() {
      throw new BackendNotConfiguredError(
        'deliveries.list',
        BackendFunctionGroup.DeliveryConfirmation
      );
    },

    async dispatchDelivery(input) {
      return client.invokeFunctionGroup<DeliveryRecord>({
        functionGroup: BackendFunctionGroup.DeliveryConfirmation,
        operation: DeliveryConfirmationOperation.DispatchDelivery,
        payload: {
          reservationId: input.reservationId,
          volunteerId: input.volunteerId,
          volunteerName: input.volunteerName,
          volunteerPhone: input.volunteerPhone,
        },
      });
    },

    async markEnRoute(deliveryId, volunteerId) {
      return client.invokeFunctionGroup<DeliveryRecord>({
        functionGroup: BackendFunctionGroup.DeliveryConfirmation,
        operation: DeliveryConfirmationOperation.MarkEnRoute,
        payload: { deliveryId, volunteerId },
      });
    },

    async confirmArrival(deliveryId, volunteerId) {
      return client.invokeFunctionGroup<DeliveryRecord>({
        functionGroup: BackendFunctionGroup.DeliveryConfirmation,
        operation: DeliveryConfirmationOperation.MarkArrived,
        payload: { deliveryId, volunteerId },
      });
    },

    async confirmDeliveryOtp(input) {
      return client.invokeFunctionGroup<DeliveryRecord>({
        functionGroup: BackendFunctionGroup.DeliveryConfirmation,
        operation: DeliveryConfirmationOperation.ConfirmDelivery,
        payload: { deliveryId: input.deliveryId, otpCode: input.otpCode },
      });
    },

    async completeDelivery(deliveryId) {
      return client.invokeFunctionGroup<DeliveryRecord>({
        functionGroup: BackendFunctionGroup.DeliveryConfirmation,
        operation: DeliveryConfirmationOperation.CompleteDelivery,
        payload: { deliveryId },
      });
    },
  };
}

export const deliveryService: DeliveryService = createDeliveryService();
