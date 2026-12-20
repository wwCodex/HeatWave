import { defineFunction } from "@aws-amplify/backend";

export const deliveryConfirmation = defineFunction({
  name: "delivery-confirmation",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 30,
  memoryMB: 256,
  environment: {
    DELIVERY_TABLE_NAME: "${Delivery.tableName}",
    USER_PROFILE_TABLE_NAME: "${UserProfile.tableName}",
    RESERVATION_TABLE_NAME: "${InventoryReservation.tableName}",
    INVENTORY_TABLE_NAME: "${Inventory.tableName}",
    AUDIT_TABLE_NAME: "${AuditEvent.tableName}",
  },
});