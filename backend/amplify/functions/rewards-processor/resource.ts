import { defineFunction } from "@aws-amplify/backend";

export const rewardsProcessor = defineFunction({
  name: "rewards-processor",
  entry: "./handler.ts",
  runtime: 20,
  timeoutSeconds: 30,
  memoryMB: 256,
  environment: {
    REWARD_TABLE_NAME: "${Reward.tableName}",
    USER_PROFILE_TABLE_NAME: "${UserProfile.tableName}",
    DONATION_TABLE_NAME: "${Donation.tableName}",
    PICKUP_TABLE_NAME: "${Pickup.tableName}",
    AUDIT_TABLE_NAME: "${AuditEvent.tableName}",
  },
});