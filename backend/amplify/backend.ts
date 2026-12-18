import { defineBackend } from "@aws-amplify/backend";
import { auth } from "./auth/resource";
import { data } from "./data/resource";
import { storage } from "./storage/resource";
import { donationMatching } from "./functions/donation-matching/resource";
import { inventoryReservation } from "./functions/inventory-reservation/resource";
import { deliveryConfirmation } from "./functions/delivery-confirmation/resource";
import { rewardsProcessor } from "./functions/rewards-processor/resource";

export const backend = defineBackend({
  auth,
  data,
  storage,
  donationMatching,
  inventoryReservation,
  deliveryConfirmation,
  rewardsProcessor,
});