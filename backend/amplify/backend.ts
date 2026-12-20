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

// C1/C2: least-privilege read access to the UserProfile table so the
// delivery-confirmation and donation-matching functions can read volunteer /
// shelter profiles (server-trusted shelter affiliation). References resolve to
// the physical UserProfile table at deploy time; no resource identifiers guessed.
backend.data.resources.tables["UserProfile"].grantReadData(backend.deliveryConfirmation.resources.lambda);
backend.data.resources.tables["UserProfile"].grantReadData(backend.donationMatching.resources.lambda);
