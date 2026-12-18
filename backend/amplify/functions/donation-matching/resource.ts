import { defineFunction } from "@aws-amplify/backend";

export const donationMatching = defineFunction({
  name: "donation-matching",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 30,
  memoryMB: 256,
  environment: {
    TABLE_NAME: "${Donation.tableName}",
    PICKUP_TABLE_NAME: "${Pickup.tableName}",
    INVENTORY_TABLE_NAME: "${Inventory.tableName}",
    AUDIT_TABLE_NAME: "${AuditEvent.tableName}",
  },
});