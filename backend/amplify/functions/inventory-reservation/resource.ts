import { defineFunction } from "@aws-amplify/backend";

export const inventoryReservation = defineFunction({
  name: "inventory-reservation",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 30,
  memoryMB: 256,
  environment: {
    INVENTORY_TABLE_NAME: "${Inventory.tableName}",
    RESERVATION_TABLE_NAME: "${InventoryReservation.tableName}",
    AUDIT_TABLE_NAME: "${AuditEvent.tableName}",
  },
});