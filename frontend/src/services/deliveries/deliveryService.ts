import { BackendFunctionGroup, DeliveryRecord } from '../../types/backend';
import { ApiClient, BackendNotConfiguredError, heatWaveApiClient } from '../api';

export interface DispatchDeliveryInput {
  donationId: string;
  pickupId: string;
  reservationId: string;
  shelterId: string;
}

export interface ConfirmDeliveryOtpInput {
  deliveryId: string;
  otpCode: string;
}

/**
 * Multi-step Delivery & `delivery-confirmation` Lambda group interface.
 * Enforces every required transition (never skips directly to delivered):
 *   dispatch -> en-route -> arrival -> delivery OTP confirm -> completion
 */
export interface DeliveryService {
  listDeliveries(filters?: { shelterId?: string; volunteerId?: string }): Promise<DeliveryRecord[]>;
  dispatchDelivery(input: DispatchDeliveryInput): Promise<DeliveryRecord>;
  markEnRoute(deliveryId: string): Promise<DeliveryRecord>;
  confirmArrival(deliveryId: string): Promise<DeliveryRecord>;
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
        operation: 'PENDING_BACKEND_OPERATION_DELIVERY_DISPATCH',
        payload: input,
      });
    },

    async markEnRoute(deliveryId) {
      return client.invokeFunctionGroup<DeliveryRecord>({
        functionGroup: BackendFunctionGroup.DeliveryConfirmation,
        operation: 'PENDING_BACKEND_OPERATION_DELIVERY_EN_ROUTE',
        payload: { deliveryId },
      });
    },

    async confirmArrival(deliveryId) {
      return client.invokeFunctionGroup<DeliveryRecord>({
        functionGroup: BackendFunctionGroup.DeliveryConfirmation,
        operation: 'PENDING_BACKEND_OPERATION_DELIVERY_ARRIVAL',
        payload: { deliveryId },
      });
    },

    async confirmDeliveryOtp(input) {
      return client.invokeFunctionGroup<DeliveryRecord>({
        functionGroup: BackendFunctionGroup.DeliveryConfirmation,
        operation: 'PENDING_BACKEND_OPERATION_DELIVERY_OTP_CONFIRM',
        payload: input,
      });
    },

    async completeDelivery(deliveryId) {
      return client.invokeFunctionGroup<DeliveryRecord>({
        functionGroup: BackendFunctionGroup.DeliveryConfirmation,
        operation: 'PENDING_BACKEND_OPERATION_DELIVERY_COMPLETE',
        payload: { deliveryId },
      });
    },
  };
}

export const deliveryService: DeliveryService = createDeliveryService();
