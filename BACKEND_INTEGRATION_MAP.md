# HeatWave — Backend Integration Map (verified copy)

**Source of truth:** backend source read verbatim from `e:/HeatWave/backend/` (amplify/data/resource.ts, amplify/backend.ts, amplify/auth/resource.ts, amplify/functions/shared/auth.ts, and all 8 Lambda handler/resource files). No frontend source code was modified. No deployment was performed. No HTTP routes were invented.

**Generated:** 2026-12-20

---

## Status

**Backend contract extracted and verified.** Every `PENDING BACKEND CONTRACT` entry in `frontend/BACKEND_INTEGRATION_MAP.md` is replaced below with the exact backend operation, or marked `NOT IMPLEMENTED` where no backend operation exists.

Independent verification: a 5-agent extraction workflow re-read the same backend sources and confirmed the inventory-reservation, donation-matching createDonation, delivery-confirmation dispatchDelivery, and rewards-processor awardRewardPoints contracts against this map (see journal `C:\Users\Utsab Ghosal\.claude\projects\e--HeatWave\1535e52e-a1d5-47e5-800e-a1b055894cea\subagents\workflows\wf_9f69b5cc-c44\journal.jsonl`).

---

## Rules observed in this map

- **Zero invented contracts:** Unknown routes, Lambda operation names, enum literals, request fields, and response fields are either taken verbatim from backend source or marked `NOT IMPLEMENTED`.
- **Lambda invocation shape:** All four Lambdas accept `APIGatewayProxyEvent` bodies of the form `{ operation: "<OperationId>", arguments: {...} }` and return `{ statusCode, body }`. Auth context comes from `event.requestContext.authorizer.claims` (Cognito User Pools authorizer).
- **No AWS credentials in browser code:** This map documents backend contracts only; it does not add frontend wiring or credentials.
- **No HTTP endpoints exist yet:** `amplify/backend.ts` defines only four `defineFunction` Lambda resources — no API Gateway HTTP/REST API, no function URLs, no routes. Every "IMPLEMENTED" mapping below is invocable only via direct Lambda/event invocation until an API Gateway front door is added.

---

## 1. Verified baseline

| Item | Verified value | Source |
|---|---|---|
| User roles | `DONOR`, `VOLUNTEER`, `SHELTER`, `ADMIN` | amplify/auth/resource.ts |
| Cognito sign-in | email + CODE verification | amplify/auth/resource.ts |
| Account recovery | EMAIL_ONLY | amplify/auth/resource.ts |
| Lambda group 1 | `donation-matching` | amplify/backend.ts |
| Lambda group 2 | `inventory-reservation` | amplify/backend.ts |
| Lambda group 3 | `delivery-confirmation` | amplify/backend.ts |
| Lambda group 4 | `rewards-processor` | amplify/backend.ts |
| HTTP endpoints | **None defined** | amplify/backend.ts |
| Data API client writes | Revoked for Donation/Pickup/Inventory/InventoryReservation/Delivery (field-level auth) | amplify/data/resource.ts |

### Donation.status enum
`PENDING`, `AVAILABLE`, `CLAIMED`, `PICKED_UP`, `INSPECTED`, `IN_INVENTORY`, `RESERVED`, `DELIVERED`, `COMPLETED`, `CANCELLED`

### Pickup.status enum
`ASSIGNED`, `EN_ROUTE`, `ARRIVED`, `COLLECTED`, `INSPECTION_COMPLETE`, `CANCELLED`

### InventoryReservation.status enum
`REQUESTED`, `CONFIRMED`, `DISPATCHED`, `DELIVERED`, `COMPLETED`, `CANCELLED`, `REJECTED`

### Delivery.status enum
`DISPATCHED`, `EN_ROUTE`, `ARRIVED`, `VERIFIED`, `COMPLETED`, `CANCELLED`

### Reward.status enum
`PENDING`, `AWARDED`, `REVOKED`

### AuditEvent.eventType enum
`DONATION_CREATED`, `DONATION_STATUS_CHANGED`, `PICKUP_CLAIMED`, `PICKUP_STARTED`, `PICKUP_ARRIVED`, `PICKUP_OTP_VERIFIED`, `PICKUP_COLLECTED`, `DONATION_INSPECTED`, `INVENTORY_CREATED`, `INVENTORY_RESERVED`, `INVENTORY_STATUS_CHANGED`, `DELIVERY_DISPATCHED`, `DELIVERY_EN_ROUTE`, `DELIVERY_ARRIVED`, `DELIVERY_VERIFIED`, `DELIVERY_COMPLETED`, `REWARD_AWARDED`, `REWARD_REVOKED`, `USER_ROLE_CHANGED`

### Donation.category enum
`CLOTHING`, `BLANKETS`, `FOOTWEAR`, `ACCESSORIES`, `CHILDREN_WEAR`, `OTHER`

### Donation.condition enum
`NEW`, `LIKE_NEW`, `GOOD`, `FAIR`, `POOR`

### Donation.ageGroup enum
`INFANT`, `CHILD`, `TEEN`, `ADULT`, `SENIOR`, `ALL`

---

## 2. Authentication contract (AuthService)

Cognito User Pools handles sign-up/sign-in/sign-out/session outside the backend Lambdas. There is **no post-confirmation trigger**; `UserProfile` rows are not auto-provisioned on registration.

| Frontend method | Backend mapping | Status | Notes |
|---|---|---|---|
| `signIn(credentials)` | Cognito sign-in (Amplify Auth client) — no backend Lambda | NOT IMPLEMENTED (as Lambda op) | Handled by Cognito, not by any of the 4 Lambdas |
| `register(payload)` | Cognito sign-up (Amplify Auth client) — no backend Lambda | NOT IMPLEMENTED (as Lambda op) | No post-confirmation trigger creates `UserProfile`; profile row must be created separately |
| `signOut()` | Cognito sign-out (Amplify Auth client) — no backend Lambda | NOT IMPLEMENTED (as Lambda op) | |
| `getCurrentSession()` | Amplify Auth session — no backend Lambda | NOT IMPLEMENTED (as Lambda op) | |
| `fetchUserProfile(userId)` | Amplify Data API `getUserProfile` read (id = Cognito `sub`) | Supported via Data API (not a Lambda op) | Auth: owner (self) or ADMIN; no dedicated Lambda |
| `listAdminInviteCodes()` | No invite-code model exists in schema | NOT IMPLEMENTED | No `AdminInviteCode` model |
| `issueAdminInviteCode()` | No invite-code model exists in schema | NOT IMPLEMENTED | No `AdminInviteCode` model |

Token type for Lambda invocation: Cognito User Pools JWT via API Gateway authorizer; claims extracted via `extractAuthContext` (`claims.sub` → userId, `claims.email`, `claims["cognito:groups"]` → roles array).

---

## 3. Donation operations (DonationService) — function group `donation-matching`

| Frontend method | Backend mapping | Status | Required args (backend) | Required roles | Identity requirement |
|---|---|---|---|---|---|
| `listDonations(filters?)` | Amplify Data API query on `Donation` model (index `donorId`) | Supported via Data API (not a Lambda op) | — | owner (donorId) read; VOLUNTEER/SHELTER read; ADMIN full | donor owns row unless ADMIN |
| `createDonation(input)` | `donation-matching` Lambda operation `createDonation` | IMPLEMENTED | `donorId`, `category`, `quantity`, `condition` | DONOR or ADMIN | `donorId === auth.user.userId` unless ADMIN |
| `cancelDonation(donationId)` | No cancel operation in `donation-matching` handler | NOT IMPLEMENTED | — | — | — |
| `requestDonationMatch(donationId)` | No match operation in `donation-matching` handler | NOT IMPLEMENTED | — | — | — |

Field note: frontend `createDonation` input (`neighborhood`, `pickupWindow`, `category`, `itemCount`, `notes`, `shelterId`) does not 1:1 match backend args (`donorId`, `category`, `quantity`, `condition`, optional `subCategory`, `size`, `donorName`, `donorPhone`, `description`, `pickupInstructions`, `preferredPickupDate`, `preferredPickupTimeWindow`, `photos`). `shelterId` is not a createDonation argument; `donorId` is derived server-side from auth context.

---

## 4. Pickup operations (PickupService) — function group `donation-matching`

| Frontend method | Backend mapping | Status | Required args (backend) | Required roles | Identity requirement |
|---|---|---|---|---|---|
| `listPickups(filters?)` | Amplify Data API query on `Pickup` model (index `donationId`) | Supported via Data API (not a Lambda op) | — | owner (volunteerId) read only; ADMIN full | volunteer owns row unless ADMIN |
| `claimPickup(donationId)` | `donation-matching` Lambda operation `claimPickup` | IMPLEMENTED | `donationId`, `volunteerId`, `volunteerName`, `volunteerPhone` | VOLUNTEER or ADMIN | `volunteerId === auth.user.userId` unless ADMIN; donation.status must be `AVAILABLE`/`PENDING`; `claimedBy` must be unset |
| `startPickup(pickupId)` | `donation-matching` Lambda operation `startPickup` | IMPLEMENTED | `pickupId`, `volunteerId` | VOLUNTEER or ADMIN | `volunteerId === auth.user.userId` unless ADMIN; pickup.volunteerId must match; status must be `ASSIGNED` |
| `confirmPickupArrival(pickupId)` | `donation-matching` Lambda operation `arrivePickup` | IMPLEMENTED | `pickupId`, `volunteerId` | VOLUNTEER or ADMIN | `volunteerId === auth.user.userId` unless ADMIN; pickup.volunteerId must match; status must be `EN_ROUTE` |
| `verifyPickupOtp(input)` | `donation-matching` Lambda operation `verifyPickupOTP` | IMPLEMENTED | `pickupId`, `otpCode` | DONOR or ADMIN | caller must own `pickup.donationId` (`donation.donorId === auth.user.userId`) |
| `submitCollectionInspection(input)` | `donation-matching` Lambda operation `submitPickupCollection` | IMPLEMENTED | `pickupId` (optional `shelterId`, `collectedQuantities`, `acceptedQuantities`, `rejectedQuantities`, `rejectionReasons`, `inspectionNotes`, `inspectionPhotos`) | VOLUNTEER or ADMIN | caller === pickup.volunteerId unless ADMIN; volunteer profile `shelterId` must exist; client `shelterId` (if given) must match profile `shelterId`; status must be `ARRIVED` with `otpVerified === true` |

Auth note: backend `verifyPickupOTP` requires `DONOR` (donation owner), whereas the frontend annotates `VOLUNTEER` — reconcile before wiring.

---

## 5. Inventory operations (InventoryService)

| Frontend method | Backend mapping | Status | Notes |
|---|---|---|---|
| `listShelterInventory(shelterId)` | Amplify Data API query/read on `Inventory` model (filter by `shelterId`) | Supported via Data API (not a Lambda op) | Auth: owning shelter reads; SHELTER/VOLUNTEER read; ADMIN full |
| `updateQuantity(input)` | No inventory quantity-update Lambda operation | NOT IMPLEMENTED | Quantity changes occur server-side inside `reserveInventory`, `confirmReservation`, `rejectReservation`, `dispatchDelivery`, `confirmDelivery` |
| `setUrgency(input)` | No `urgent`/`priority` field on `Inventory` model | NOT IMPLEMENTED | No such field or operation exists |

---

## 6. Reservation operations (ReservationService) — function group `inventory-reservation`

| Frontend method | Backend mapping | Status | Required args (backend) | Required roles | Identity requirement |
|---|---|---|---|---|---|
| `listReservations(filters?)` | Amplify Data API query on `InventoryReservation` (indexes `inventoryId`, `requestedByShelterId`) | Supported via Data API (not a Lambda op) | — | owner shelterId/requestedByShelterId read; ADMIN full | — |
| `reserveInventory(input)` | `inventory-reservation` Lambda operation `reserveInventory` | IMPLEMENTED | `inventoryId`, `requestedByShelterId`, `requestedByShelterName`, `quantity` (optional `notes`) | SHELTER or ADMIN | `requestedByShelterId === auth.user.userId` unless ADMIN; `inventory.availableQuantity >= quantity` |
| `confirmReservation(reservationId)` | `inventory-reservation` Lambda operation `confirmReservation` | IMPLEMENTED | `reservationId`, `shelterId` | SHELTER or ADMIN | `shelterId === auth.user.userId` unless ADMIN; `reservation.shelterId === shelterId`; status must be `REQUESTED` |
| `rejectReservation(input)` | `inventory-reservation` Lambda operation `rejectReservation` | IMPLEMENTED | `reservationId`, `shelterId` (optional `reason` not a backend field; use `notes`) | SHELTER or ADMIN | `shelterId === auth.user.userId` unless ADMIN; `reservation.shelterId === shelterId`; status must be `REQUESTED` |

Field note: frontend `reserveInventory` input passes `donationId`; backend requires `inventoryId`. Frontend `rejectReservation` input includes `reason`; backend accepts `notes` only (no rejection-reason field on the reservation model).

---

## 7. Delivery operations (DeliveryService) — function group `delivery-confirmation`

| Frontend method | Backend mapping | Status | Required args (backend) | Required roles | Identity requirement |
|---|---|---|---|---|---|
| `listDeliveries(filters?)` | Amplify Data API query on `Delivery` (indexes `reservationId`, `volunteerId`) | Supported via Data API (not a Lambda op) | — | owner (volunteerId/fromShelterId/toShelterId) read; ADMIN full | — |
| `dispatchDelivery(input)` | `delivery-confirmation` Lambda operation `dispatchDelivery` | IMPLEMENTED | `reservationId`, `volunteerId`, `volunteerName`, `volunteerPhone` | VOLUNTEER or ADMIN | `volunteerId === auth.user.userId` unless ADMIN; volunteer profile `shelterId === reservation.shelterId`; reservation.status must be `CONFIRMED` |
| `markEnRoute(deliveryId)` | `delivery-confirmation` Lambda operation `markEnRoute` | IMPLEMENTED | `deliveryId`, `volunteerId` | VOLUNTEER or ADMIN | `volunteerId === auth.user.userId` unless ADMIN; delivery.volunteerId must match; status must be `DISPATCHED` |
| `confirmArrival(deliveryId)` | `delivery-confirmation` Lambda operation `markArrived` | IMPLEMENTED | `deliveryId`, `volunteerId` | VOLUNTEER or ADMIN | `volunteerId === auth.user.userId` unless ADMIN; delivery.volunteerId must match; status must be `EN_ROUTE` |
| `confirmDeliveryOtp(input)` | `delivery-confirmation` Lambda operation `confirmDelivery` | IMPLEMENTED | `deliveryId`, `otpCode` (optional `verificationPhotos`, `verificationNotes`, `gpsCoordinates`) | SHELTER (via `requireShelterIdentity` on `delivery.toShelterId`) | caller must be the receiving shelter (`delivery.toShelterId`); status ∈ {DISPATCHED, EN_ROUTE, ARRIVED}; OTP must match |
| `completeDelivery(deliveryId)` | `delivery-confirmation` Lambda operation `completeDelivery` | IMPLEMENTED | `deliveryId` | SHELTER (via `requireShelterIdentity` on `delivery.toShelterId`) | caller must be receiving shelter; status must be `VERIFIED`; reservation.status must be `DELIVERED` |

Auth note: backend `confirmDelivery`/`completeDelivery` require the receiving `SHELTER` (`toShelterId`), not the volunteer; frontend annotations should be reconciled.

---

## 8. Reward operations (RewardsService) — function group `rewards-processor`

| Frontend method | Backend mapping | Status | Required args (backend) | Required roles | Identity requirement |
|---|---|---|---|---|---|
| `listRewardsForUser(userId)` | Amplify Data API query on `Reward` (indexes `donationId`, `donorId`) | Supported via Data API (not a Lambda op) | — | owner (donorId) read; ADMIN full | donor owns row unless ADMIN |
| `requestRewardProcessing(referenceId)` | `rewards-processor` Lambda operation `awardRewardPoints` | IMPLEMENTED (ADMIN only) | `donorId`, `donationId`, `points`, `reason` | ADMIN only | none beyond ADMIN role; donation.donorId must equal donorId; donation.status ∈ {INSPECTED, IN_INVENTORY, DELIVERED, COMPLETED}; pickup status must be `INSPECTION_COMPLETE`; no existing AWARDED reward (`reward#${donationId}`) |
| — | `rewards-processor` Lambda operation `checkRewardEligibility` (no frontend equivalent) | IMPLEMENTED (backend-only) | `donationId` | DONOR (owner) or ADMIN | donor owns donation unless ADMIN |

Field note: frontend passes only `referenceId`; backend requires `donorId`, `donationId`, `points`, `reason`. `awardRewardPoints` is ADMIN-only — a donor-initiated "request reward" flow is not supported by the backend.

---

## 9. Shelter profile & verification operations (ShelterService)

No `Shelter` model exists in the backend schema. Shelter identity is carried by `UserProfile` (role `SHELTER`, fields `shelterId`, `shelterName`, `isActive`, `shelterCapacity`, etc.).

| Frontend method | Backend mapping | Status | Notes |
|---|---|---|---|
| `listShelters()` | No `Shelter` model; Data API query `UserProfile` where role = `SHELTER` (partial) | NOT IMPLEMENTED (as Shelter op) | Partial: Data API can list `UserProfile` records, but no `Shelter` record type exists |
| `getShelterById(shelterId)` | Data API `getUserProfile` by id (partial) | NOT IMPLEMENTED (as Shelter op) | Partial only: returns `UserProfile`, no `verificationStatus` |
| `getPublicImpactMetrics()` | No aggregate endpoint exists | NOT IMPLEMENTED | No counter/aggregate query in schema or Lambdas |
| `updateOccupiedBeds(shelterId, delta)` | No such field or operation | NOT IMPLEMENTED | `UserProfile` has `shelterCapacity` but no `occupiedBeds` |
| `setVerificationStatus(shelterId, status)` | No `verificationStatus` field on `UserProfile` | NOT IMPLEMENTED | Provisional `'APPROVED'`/`'DECLINED'` strings in `AdminDashboard.tsx` have no backend counterpart |

---

## 10. NOT IMPLEMENTED summary

| Frontend service | Methods with no backend counterpart |
|---|---|
| AuthService | `signIn`, `register` (profile provisioning), `signOut`, `getCurrentSession`, `listAdminInviteCodes`, `issueAdminInviteCode` |
| DonationService | `cancelDonation`, `requestDonationMatch` |
| InventoryService | `updateQuantity`, `setUrgency` |
| ReservationService | (all mutation methods IMPLEMENTED via `inventory-reservation`) |
| DeliveryService | (all mutation methods IMPLEMENTED via `delivery-confirmation`) |
| RewardsService | donor-initiated reward request (`awardRewardPoints` is ADMIN-only) |
| ShelterService | `listShelters`, `getShelterById`, `getPublicImpactMetrics`, `updateOccupiedBeds`, `setVerificationStatus` |

Read/list operations (`listDonations`, `listPickups`, `listReservations`, `listDeliveries`, `listRewardsForUser`, `fetchUserProfile`) are supported via the Amplify Data API, not via Lambda.

---

## 11. Missing infrastructure for integration

1. **API Gateway front door:** `amplify/backend.ts` defines no HTTP API, REST API, or function URL. Add an API Gateway (HTTP or REST) with routes per Lambda, each mapping a POST body `{ operation, arguments }` to the corresponding Lambda.
2. **Cognito authorizer on routes:** routes must attach the Cognito User Pools authorizer so `event.requestContext.authorizer.claims` is populated (claims: `sub`, `email`, `cognito:groups`).
3. **UserProfile provisioning:** no post-confirmation trigger or Lambda creates a `UserProfile` row on signup; frontend registration must create the profile row separately (or add a trigger).
4. **`Shelter` model:** absent; shelter operations read `UserProfile` with role `SHELTER`.
5. **Direct Data API writes are locked:** field-level authorization revokes client writes on Donation, Pickup, Inventory, InventoryReservation, Delivery — all mutations must route through the four Lambdas.

---

## 12. Contract document

Full Lambda-by-Lambda, field-by-field, error-by-error contracts are in `backend/BACKEND_INTEGRATION_CONTRACT.md` (exact operation IDs, request/response structures, required/optional args, error structures, Cognito roles, identity requirements, lifecycle preconditions, DDB commands per operation).
