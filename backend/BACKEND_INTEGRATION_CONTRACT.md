# HeatWave Backend Integration Contract

**Source of truth:** All details below are extracted verbatim from the current backend source in `e:/HeatWave/backend/`. No deployment was performed, no HTTP routes were invented, and no business logic was modified.

**Generated:** 2026-12-20

---

## 1. Infrastructure & HTTP Endpoint Availability

### 1.1 `amplify/backend.ts`

The backend assembly file wires together:

```ts
export const backend = defineBackend({
  auth,
  data,
  storage,
  donationMatching,
  inventoryReservation,
  deliveryConfirmation,
  rewardsProcessor,
});
```

It then grants two least-privilege data-table permissions:

```ts
backend.data.resources.tables["UserProfile"].grantReadData(backend.deliveryConfirmation.resources.lambda);
backend.data.resources.tables["UserProfile"].grantReadData(backend.donationMatching.resources.lambda);
```

### 1.2 HTTP Endpoint Status

**No API Gateway HTTP API, REST API, or Lambda function URL is defined anywhere in `backend.ts`.** The four Lambda functions are registered solely as Amplify Gen 2 `defineFunction` resources (runtime 20, 30s timeout, 256 MB). They are invoked via the `processEvent(event)` pattern (APIGatewayProxyHandler-shaped) but are **not exposed through any HTTP endpoint** in the current infrastructure.

| Lambda | HTTP endpoint? | Invocation mechanism |
|---|---|---|
| donation-matching | NOT EXPOSED | Direct Lambda / event only |
| inventory-reservation | NOT EXPOSED | Direct Lambda / event only |
| delivery-confirmation | NOT EXPOSED | Direct Lambda / event only |
| rewards-processor | NOT EXPOSED | Direct Lambda / event only |

**Missing infrastructure for integration:** An API Gateway (HTTP or REST) resource, route definitions, and integration mappings must be added before a frontend can call these operations over HTTP. The handlers expect `APIGatewayProxyEvent` (with `requestContext.authorizer.claims` from a Cognito authorizer), so an HTTP API with a Cognito User Pools authorizer is the expected front door.

---

## 2. Authentication Contract

### 2.1 Cognito Configuration (`amplify/auth/resource.ts`)

```ts
export const auth = defineAuth({
  loginWith: {
    email: {
      verificationEmailStyle: "CODE",
      verificationEmailSubject: "Welcome to HeatWave - Verify your email",
      verificationEmailBody: (createCode: () => string) => `Your HeatWave verification code is ${createCode()}`,
    },
  },
  userAttributes: {
    preferredUsername: {
      required: false,
      mutable: true,
    },
  },
  groups: ["DONOR", "VOLUNTEER", "SHELTER", "ADMIN"],
  accountRecovery: "EMAIL_ONLY",
});
```

### 2.2 Authorizer Claims Extraction (`amplify/functions/shared/auth.ts`)

`extractAuthContext(event)` reads:

| Claim | Usage |
|---|---|
| `claims.sub` | `userId` (required; 401 if missing) |
| `claims.email` | `email` (defaults to `""`) |
| `claims["cognito:groups"]` | `roles` array — comma-separated string or array |

Returns `AuthenticatedUser`:
```ts
{ userId: string; email: string; roles: UserRole[]; isAdmin: boolean }
```

Where `UserRole = "DONOR" | "VOLUNTEER" | "SHELTER" | "ADMIN"` and `isAdmin = roles.includes("ADMIN")`.

**Required token type:** Cognito User Pools JWT via API Gateway authorizer (`event.requestContext.authorizer.claims`). No bearer-token/JWT verification happens inside the Lambda; the authorizer must validate the token first.

### 2.3 Identity / Authorization Helpers

| Helper | Required roles | Additional check |
|---|---|---|
| `requireRole(auth, roles)` | any of `roles` | 403 if none |
| `requireVolunteerIdentity(auth, volunteerId)` | VOLUNTEER or ADMIN | `auth.user.userId === volunteerId` unless admin |
| `requireShelterIdentity(auth, shelterId)` | SHELTER or ADMIN | `auth.user.userId === shelterId` unless admin |
| `requireDonorIdentity(auth, donorId?)` | DONOR or ADMIN | if `donorId` given, `auth.user.userId === donorId` unless admin |
| `requireOwnership(auth, resourceUserId)` | authenticated | `auth.user.userId === resourceUserId` unless admin |

### 2.4 Profile Provisioning

The `UserProfile` model exists (fields include `userId`, `email`, `role`, `shelterId`, `isActive`, `rewardPoints`, `totalDonations`, etc.) and its authorization allows `allow.authenticated().to(["create"])` — an authenticated user can create their own profile. **However, there is no Cognito post-confirmation trigger, Lambda, or signup flow shown in the source that automatically provisions a `UserProfile` record on registration.** Public registration is supported by Cognito (email + verification code), but the `UserProfile` row must be created separately (no automated provisioning was found in the inspected source).

---

## 3. Exact Lambda Contracts

Each Lambda follows the same entry pattern:

```ts
export async function processEvent(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult>
```

- Body: `JSON.parse(event.body || "{}")` → `{ operation: string, arguments: {...} }`
- Auth: `extractAuthContext(event)` → 401 if no user
- Unknown `operation` → 400 `Unknown operation: <op>`
- `TransactionCanceledException` → 409 (concurrent modification)
- All other errors → 500 `Internal server error`

### 3.1 donation-matching

Resource env bindings: `TABLE_NAME` (Donation), `USER_PROFILE_TABLE_NAME` (UserProfile), `PICKUP_TABLE_NAME` (Pickup), `INVENTORY_TABLE_NAME` (Inventory), `AUDIT_TABLE_NAME` (AuditEvent).

| # | Operation | Required args | Optional args | Required roles | Identity requirement | Lifecycle preconditions |
|---|---|---|---|---|---|---|
| 1 | `createDonation` | `donorId`, `category`, `quantity`, `condition` | `subCategory`, `ageGroup`, `size`, `donorName`, `donorPhone`, `description`, `pickupInstructions`, `preferredPickupDate`, `preferredPickupTimeWindow`, `photos` | DONOR or ADMIN | `donorId === auth.user.userId` unless admin | quantity must be positive integer; category/condition/ageGroup must be valid enums |
| 2 | `claimPickup` | `donationId`, `volunteerId`, `volunteerName`, `volunteerPhone` | — | VOLUNTEER or ADMIN | `volunteerId === auth.user.userId` unless admin | donation.status must be "AVAILABLE" or "PENDING"; `donation.claimedBy` must be unset |
| 3 | `startPickup` | `pickupId`, `volunteerId` | — | VOLUNTEER or ADMIN | `volunteerId === auth.user.userId` unless admin; `pickup.volunteerId === volunteerId` | pickup.status must be "ASSIGNED" |
| 4 | `arrivePickup` | `pickupId`, `volunteerId` | — | VOLUNTEER or ADMIN | `volunteerId === auth.user.userId` unless admin; `pickup.volunteerId === volunteerId` | pickup.status must be "EN_ROUTE" |
| 5 | `verifyPickupOTP` | `pickupId`, `otpCode` | — | DONOR or ADMIN | donor must own `pickup.donationId` (`donation.donorId === auth.user.userId`) | pickup.status must be "ARRIVED"; `pickup.otpCode === otpCode`; not locked |
| 6 | `submitPickupCollection` | `pickupId` | `shelterId`, `collectedQuantities`, `acceptedQuantities`, `rejectedQuantities`, `rejectionReasons`, `inspectionNotes`, `inspectionPhotos` | VOLUNTEER or ADMIN | `auth.user.userId === pickup.volunteerId` unless admin; volunteer profile `shelterId` must exist; client `shelterId` (if given) must match profile `shelterId` | pickup.status === "ARRIVED" && `pickup.otpVerified === true`; donation.status === "CLAIMED"; shelterProfile must be role "SHELTER" and `isActive !== false` |

**DDB commands per operation (in order):**

- `createDonation`: `TransactWriteItems` (Put Donation `attribute_not_exists(id)` + AuditEvent Put)
- `claimPickup`: `GetItem` (donation) → `TransactWriteItems` (Update donation conditional `attribute_not_exists(claimedBy) AND (#status = :available OR :pending)`; Put Pickup `attribute_not_exists(id)`; 2× AuditEvent)
- `startPickup`: `GetItem` (pickup) → `TransactWriteItems` (Update pickup `#status = :assigned`; AuditEvent)
- `arrivePickup`: `GetItem` (pickup) → `TransactWriteItems` (Update pickup `#status = :en_route`; AuditEvent)
- `verifyPickupOTP`: `GetItem` (pickup) → `GetItem` (donation) → [on mismatch] `UpdateItem` (otpAttempts counter, conditional) [+ optional second `UpdateItem` lock] → [on match] `TransactWriteItems` (Update pickup `REMOVE otpCode ...` conditional `#status = :arrived AND attribute_exists(otpCode) AND otpCode = :otpCode`; AuditEvent)
- `submitPickupCollection`: `GetItem` (pickup) → [replay] `GetItem` (donation) → `GetItem` (volunteer profile) → `GetItem` (donation) → `GetItem` (shelter profile) → `TransactWriteItems` (Update pickup `#status = :arrived AND otpVerified = :verified`; Update donation `#status = :claimed`; 2× AuditEvent; per accepted qty: Put Inventory `attribute_not_exists(id)` + AuditEvent)

**Error responses (donation-matching):**
- 400 `Missing required fields`
- 404 `Donation not found` / `Pickup not found` / `Associated donation not found`
- 403 `Forbidden: ...` (volunteer/donor/shelter identity mismatches, shelter not authorised)
- 409 `Donation cannot be claimed. Current status: ...` / `Donation already claimed by another volunteer` / `Pickup cannot be started. ...` / `Pickup cannot be marked arrived. ...` / `Pickup must be arrived before OTP verification. ...` / `Invalid OTP code` / `OTP code has expired` / `Pickup handoff must be verified before collection` / `Donation is not in a collectable state. Current status: ...` / `Destination inventory identity conflict` / transaction conflict `... concurrent modification ...`
- 429 `Too many failed OTP attempts. Pickup locked. Try again later.`

**Success response (submitPickupCollection):** `{ ...updatedPickup, donation: updatedDonation }` with `status: "INSPECTION_COMPLETE"` / `donation.status: "INSPECTED"`.

---

### 3.2 inventory-reservation

Resource env bindings: `INVENTORY_TABLE_NAME` (Inventory), `RESERVATION_TABLE_NAME` (InventoryReservation), `AUDIT_TABLE_NAME` (AuditEvent).

| # | Operation | Required args | Optional args | Required roles | Identity requirement | Lifecycle preconditions |
|---|---|---|---|---|---|---|
| 1 | `reserveInventory` | `inventoryId`, `requestedByShelterId`, `requestedByShelterName`, `quantity` | `notes` | SHELTER or ADMIN | `requestedByShelterId === auth.user.userId` unless admin | inventory.availableQuantity >= quantity |
| 2 | `confirmReservation` | `reservationId`, `shelterId` | — | SHELTER or ADMIN | `shelterId === auth.user.userId` unless admin; `reservation.shelterId === shelterId` | reservation.status === "REQUESTED" |
| 3 | `rejectReservation` | `reservationId`, `shelterId` | — | SHELTER or ADMIN | `shelterId === auth.user.userId` unless admin; `reservation.shelterId === shelterId` | reservation.status === "REQUESTED" |

**DDB commands:**

- `reserveInventory`: `GetItem` (inventory) → `TransactWriteItems` (Update inventory `availableQuantity = availableQuantity - :qty, reservedQuantity = reservedQuantity + :qty` conditional `availableQuantity >= :requestedQty`; Put Reservation `attribute_not_exists(id)`; 2× AuditEvent)
- `confirmReservation`: `GetItem` (reservation) → `TransactWriteItems` (Update reservation `#status = :requested` conditional; AuditEvent `RESERVATION_CONFIRMED`)
- `rejectReservation`: `GetItem` (reservation) → `TransactWriteItems` (Update reservation `#status = :requested` conditional; Update inventory `reservedQuantity = reservedQuantity - :qty, availableQuantity = availableQuantity + :qty` conditional `reservedQuantity >= :reservedQty`; AuditEvent `RESERVATION_REJECTED`)

**Error responses:**
- 400 `Missing or invalid required fields` / `Missing required fields`
- 404 `Inventory item not found` / `Reservation not found`
- 403 `Forbidden: Only the source shelter can confirm/reject this reservation` / shelter identity mismatch
- 409 `Insufficient available quantity. ...` / `Reservation cannot be confirmed/rejected. Current status: ...` / transaction conflict `Insufficient inventory available. ...`
- 200 success returns `{ ...reservationItem, inventory: updatedInventory }` (reserve) or `{ ...updatedReservation }` (confirm/reject) with status `REQUESTED`/`CONFIRMED`/`REJECTED`.

---

### 3.3 delivery-confirmation

Resource env bindings: `DELIVERY_TABLE_NAME` (Delivery), `USER_PROFILE_TABLE_NAME` (UserProfile), `RESERVATION_TABLE_NAME` (InventoryReservation), `INVENTORY_TABLE_NAME` (Inventory), `AUDIT_TABLE_NAME` (AuditEvent).

| # | Operation | Required args | Optional args | Required roles | Identity requirement | Lifecycle preconditions |
|---|---|---|---|---|---|---|
| 1 | `dispatchDelivery` | `reservationId`, `volunteerId`, `volunteerName`, `volunteerPhone` | — | VOLUNTEER or ADMIN | `volunteerId === auth.user.userId` unless admin; volunteer profile `shelterId === reservation.shelterId` | reservation.status === "CONFIRMED" |
| 2 | `confirmDelivery` | `deliveryId`, `otpCode` | `verificationPhotos`, `verificationNotes`, `gpsCoordinates` | SHELTER (via `requireShelterIdentity` on `delivery.toShelterId`) | caller must be receiving shelter (`delivery.toShelterId`) | delivery.status ∈ {DISPATCHED, EN_ROUTE, ARRIVED}; not locked; `delivery.otpCode === otpCode`; not expired |
| 3 | `completeDelivery` | `deliveryId` | — | SHELTER (via `requireShelterIdentity` on `delivery.toShelterId`) | caller must be receiving shelter | delivery.status === "VERIFIED"; reservation.status === "DELIVERED" |
| 4 | `markEnRoute` | `deliveryId`, `volunteerId` | — | VOLUNTEER or ADMIN | `volunteerId === auth.user.userId` unless admin; `delivery.volunteerId === volunteerId` | delivery.status === "DISPATCHED" |
| 5 | `markArrived` | `deliveryId`, `volunteerId` | — | VOLUNTEER or ADMIN | `volunteerId === auth.user.userId` unless admin; `delivery.volunteerId === volunteerId` | delivery.status === "EN_ROUTE" |

**DDB commands:**

- `dispatchDelivery`: `GetItem` (reservation) → `GetItem` (volunteer profile) → `GetItem` (source inventory) → `GetItem` (destination inventory, consistent) → `TransactWriteItems` (Update reservation `#status = :confirmed`; Put Delivery `attribute_not_exists(id)`; [optional] Put destination Inventory `attribute_not_exists(id)`; 2× AuditEvent) — with one retry on destination-inventory create race
- `confirmDelivery`: `GetItem` (delivery) → [on OTP fail] `UpdateItem` (otpAttempts counter, conditional) [+ optional lock UpdateItem] → `GetItem` (reservation) → `GetItem` (inventory) → [if no `destinationInventoryId`] `QueryCommand` on `donationId` index → `TransactWriteItems` (Update delivery conditional `#status IN (...) AND attribute_exists(otpCode) AND otpCode = :otpCode` `REMOVE otpCode`; Update reservation `#status = :status` → `DELIVERED`; Update source inventory `reservedQuantity = reservedQuantity - :qty` conditional `reservedQuantity >= :qty`; Update destination inventory `availableQuantity = availableQuantity + :qty` conditional `attribute_exists(id) AND shelterId = :toShelterId`; 4× AuditEvent)
- `completeDelivery`: `GetItem` (delivery) → `GetItem` (reservation) → `TransactWriteItems` (Update delivery `#status = :verified`; Update reservation `#status = :delivered` → `COMPLETED`; 2× AuditEvent)
- `markEnRoute`: `GetItem` (delivery) → `TransactWriteItems` (Update delivery `#status = :dispatched` → `EN_ROUTE`; AuditEvent `DELIVERY_EN_ROUTE`)
- `markArrived`: `GetItem` (delivery) → `TransactWriteItems` (Update delivery `#status = :en_route` → `ARRIVED`; AuditEvent `DELIVERY_ARRIVED`)

**Error responses:**
- 400 `Missing required fields`
- 401 `Invalid OTP code` / `OTP code has expired`
- 403 `Forbidden: Volunteer has no shelter affiliation` / `Forbidden: Volunteer not affiliated with this shelter` / `Forbidden: You are not assigned to this delivery`
- 404 `Reservation not found` / `Delivery not found` / `Associated reservation not found` / `Inventory item not found` / `Destination inventory not found for this delivery` / `Ambiguous: multiple destination inventory records found for this delivery`
- 409 `Reservation must be confirmed before dispatch. ...` / `Delivery cannot be confirmed. Current status: ...` / `Delivery must be dispatched/en route before marking ...` / `Delivery must be verified before completion. ...` / `Reservation must be delivered before completion. ...` / transaction conflict `Operation failed due to concurrent modification. ...`
- 429 `Too many failed OTP attempts. Delivery locked. Try again later.`

**Status ordering (delivery lifecycle):** `DISPATCHED → EN_ROUTE → ARRIVED → VERIFIED → COMPLETED`. `confirmDelivery` accepts DISPATCHED/EN_ROUTE/ARRIVED and sets VERIFIED. `completeDelivery` requires VERIFIED and sets COMPLETED (and requires reservation DELIVERED).

---

### 3.4 rewards-processor

Resource env bindings: `REWARD_TABLE_NAME` (Reward), `USER_PROFILE_TABLE_NAME` (UserProfile), `DONATION_TABLE_NAME` (Donation), `PICKUP_TABLE_NAME` (Pickup), `AUDIT_TABLE_NAME` (AuditEvent).

| # | Operation | Required args | Optional args | Required roles | Identity requirement | Lifecycle preconditions |
|---|---|---|---|---|---|---|
| 1 | `awardRewardPoints` | `donorId`, `donationId`, `points`, `reason` | — | ADMIN only | none beyond ADMIN role | donation.status ∈ {INSPECTED, IN_INVENTORY, DELIVERED, COMPLETED}; `donation.donorId === donorId`; pickup exists with status `INSPECTION_COMPLETE`; no existing AWARDED reward for `reward#${donationId}` |
| 2 | `checkRewardEligibility` | `donationId` | — | DONOR (owner), SHELTER (owner? no — 403), VOLUNTEER (403), ADMIN | donor: `donation.donorId === auth.user.userId`; admin: any | eligibility = donation inspected-ish AND pickup `INSPECTION_COMPLETE` AND reward not `AWARDED` |

**DDB commands:**

- `awardRewardPoints`: `GetItem` (donation) → `Query` (pickup by `byDonation` index) → `GetItem` (reward `reward#${donationId}`, consistent) → `GetItem` (profile) → `TransactWriteItems` (Put Reward `attribute_not_exists(id)`; Update profile `rewardPoints = if_not_exists(rewardPoints,:zero)+:points, totalDonations = if_not_exists(totalDonations,:zero)+:1`; 2× AuditEvent)
- `checkRewardEligibility`: `GetItem` (donation) → `Query` (pickup `byDonation`) → `Query` (reward `byDonation`) → 200 response

**Error responses:**
- 400 `Missing or invalid required fields` (missing fields, non-integer, NaN, points <= 0)
- 403 `Forbidden: Requires one of roles: ADMIN` (award) / `Donation does not belong to this donor` / eligibility `Forbidden: You can only check eligibility for your own donations`
- 404 `Donation not found` / `Donor profile not found`
- 409 `Donation must be inspected before rewards can be awarded. Current status: ...` / `No pickup record found for this donation` / `Pickup inspection not complete. Current status: ...` / `Reward already awarded for this donation` / `Reward already exists for this donation` / transaction conflict `Reward already awarded for this donation`
- 200 success returns `{ ...rewardItem, donorProfile: updatedProfile }` with `status: "AWARDED"`, `id: "reward#<donationId>"`.

---

## 4. Exact Data Model Contracts

All models from `amplify/data/resource.ts`. `a.id()` = string ID; `a.datetime()` = ISO string.

### 4.1 UserProfile

| Field | Type | Notes |
|---|---|---|
| userId | id (PK) | = Cognito `sub`; owner = Cognito sub |
| email | email | |
| role | enum | DONOR, VOLUNTEER, SHELTER, ADMIN |
| shelterId | id | server-trusted shelter affiliation |
| fullName, phone, address, city, state, postalCode | string | |
| latitude, longitude | float | |
| shelterName | string | |
| shelterCapacity | integer | |
| shelterContactPerson, shelterContactPhone | string | |
| vehicleType, vehicleCapacity | string | |
| availability | json | |
| totalDonations | integer | |
| rewardPoints | integer | |
| isActive | boolean | |
| createdAt, updatedAt | datetime | |

**Auth:** owner read/update; authenticated create; ADMIN full; VOLUNTEER/SHELTER read.
**Indexes:** none.

### 4.2 Donation

| Field | Type | Notes |
|---|---|---|
| id | id (PK) | |
| donorId | id | owner-defined; donor sets/reads only; ADMIN create/update |
| donorName, donorPhone, donorAddress, donorCity, donorState, donorPostalCode | string | |
| donorLatitude, donorLongitude | float | |
| category | enum | CLOTHING, BLANKETS, FOOTWEAR, ACCESSORIES, CHILDREN_WEAR, OTHER |
| subCategory | string | |
| quantity | integer | |
| condition | enum | NEW, LIKE_NEW, GOOD, FAIR, POOR |
| ageGroup | enum | INFANT, CHILD, TEEN, ADULT, SENIOR, ALL |
| size | string | |
| description | string | |
| photos | string[] | |
| pickupInstructions | string | |
| preferredPickupDate | date | |
| preferredPickupTimeWindow | string | |
| status | enum | PENDING, AVAILABLE, CLAIMED, PICKED_UP, INSPECTED, IN_INVENTORY, RESERVED, DELIVERED, COMPLETED, CANCELLED |
| claimedBy, pickedUpBy | id | |
| claimedAt, pickedUpAt | datetime | |
| actualQuantities | json | |
| inspectionNotes | string | |
| inspectionPhotos | string[] | |
| inspectedBy | id | |
| inspectedAt | datetime | |
| createdAt, updatedAt | datetime | |

**Auth:** ownerDefinedIn("donorId") read/create; VOLUNTEER/SHELTER read; ADMIN full.
**Indexes:** `donorId`.

### 4.3 Pickup

| Field | Type | Notes |
|---|---|---|
| id | id (PK) | |
| donationId | id | |
| volunteerId | id | owner-defined; assigned volunteer reads only |
| volunteerName, volunteerPhone | string | |
| status | enum | ASSIGNED, EN_ROUTE, ARRIVED, COLLECTED, INSPECTION_COMPLETE, CANCELLED |
| assignedAt, startedAt, arrivedAt, collectedAt, inspectionCompletedAt | datetime | |
| collectedQuantities, acceptedQuantities, rejectedQuantities | json | |
| rejectionReasons | string[] | |
| inspectionNotes | string | |
| inspectionPhotos | string[] | |
| otpCode | string | server-managed; owner read only |
| otpExpiresAt, otpLockedUntil | datetime | |
| otpAttempts | integer | |
| otpVerified | boolean | server-managed; owner read only |
| createdAt, updatedAt | datetime | |

**Auth:** ownerDefinedIn("volunteerId") read only; ADMIN full.
**Indexes:** `donationId`.

### 4.4 Inventory

| Field | Type | Notes |
|---|---|---|
| id | id (PK) | |
| shelterId | id | owner-defined; owning shelter reads only |
| shelterName | string | |
| donationId | id | |
| category, condition, ageGroup | enum | same as Donation |
| subCategory, size, unit, location | string | |
| totalQuantity, availableQuantity, reservedQuantity | integer | quantity accounting server-only |
| receivedAt, createdAt, updatedAt | datetime | |

**Auth:** ownerDefinedIn("shelterId") read; SHELTER/VOLUNTEER read; ADMIN full.
**Indexes:** `donationId`.

### 4.5 InventoryReservation

| Field | Type | Notes |
|---|---|---|
| id | id (PK) | |
| inventoryId | id | |
| shelterId | id | source/inventory-owning shelter |
| requestedByShelterId | id | requesting shelter |
| requestedByShelterName | string | |
| quantity | integer | |
| status | enum | REQUESTED, CONFIRMED, DISPATCHED, DELIVERED, COMPLETED, CANCELLED, REJECTED |
| requestedAt, confirmedAt, dispatchedAt, deliveredAt, completedAt | datetime | |
| deliveryId | id | |
| otpCode, otpExpiresAt | string/datetime | |
| notes | string | |
| createdAt, updatedAt | datetime | |

**Auth:** ownerDefinedIn("shelterId") read; ownerDefinedIn("requestedByShelterId") read; SHELTER/VOLUNTEER read; ADMIN full.
**Indexes:** `inventoryId`, `requestedByShelterId`.

### 4.6 Delivery

| Field | Type | Notes |
|---|---|---|
| id | id (PK) | |
| reservationId, inventoryId | id | |
| fromShelterId, fromShelterName | id/string | source shelter |
| toShelterId, toShelterName | id/string | destination shelter |
| destinationInventoryId | id | server-trusted; resolved at dispatch, credited at confirm |
| volunteerId, volunteerName, volunteerPhone | id/string | assigned volunteer |
| quantity | integer | |
| status | enum | DISPATCHED, EN_ROUTE, ARRIVED, VERIFIED, COMPLETED, CANCELLED |
| dispatchedAt, arrivedAt | datetime | |
| verifiedAt, completedAt | datetime | server-set; owner read only |
| otpCode, otpExpiresAt | string/datetime | server-managed |
| otpAttempts | integer | |
| otpLockedUntil | datetime | |
| verificationPhotos | string[] | |
| verificationNotes | string | |
| gpsCoordinates | json | |
| createdAt, updatedAt | datetime | |

**Auth:** ownerDefinedIn("volunteerId") read; ownerDefinedIn("fromShelterId") read; ownerDefinedIn("toShelterId") read; ADMIN full.
**Indexes:** `reservationId`, `volunteerId`.

### 4.7 Reward

| Field | Type | Notes |
|---|---|---|
| id | id (PK) | deterministic: `reward#<donationId>` |
| donorId, donationId | id | |
| points | integer | |
| reason | string | |
| awardedBy | id | |
| awardedAt | datetime | |
| status | enum | PENDING, AWARDED, REVOKED |
| createdAt, updatedAt | datetime | |

**Auth:** ownerDefinedIn("donorId") read; ADMIN full (create/update/delete) — **donors cannot create rewards**.
**Indexes:** `donationId`, `donorId`.

### 4.8 AuditEvent

| Field | Type | Notes |
|---|---|---|
| id | id (PK) | |
| eventType | enum | DONATION_CREATED, DONATION_STATUS_CHANGED, PICKUP_CLAIMED, PICKUP_STARTED, PICKUP_ARRIVED, PICKUP_OTP_VERIFIED, PICKUP_COLLECTED, DONATION_INSPECTED, INVENTORY_CREATED, INVENTORY_RESERVED, INVENTORY_STATUS_CHANGED, DELIVERY_DISPATCHED, DELIVERY_EN_ROUTE, DELIVERY_ARRIVED, DELIVERY_VERIFIED, DELIVERY_COMPLETED, REWARD_AWARDED, REWARD_REVOKED, USER_ROLE_CHANGED |
| entityType | enum | DONATION, PICKUP, INVENTORY, INVENTORY_RESERVATION, DELIVERY, REWARD, USER_PROFILE |
| entityId, userId | id | |
| userRole | string | |
| previousState, newState, metadata | json | |
| ipAddress, userAgent | string | |
| timestamp | datetime | sort key for indexes |

**Auth:** ADMIN read only; no client create (system/Lambda writes only).
**Indexes:** `entityId` (sort `timestamp`), `userId` (sort `timestamp`), `eventType` (sort `timestamp`).

### 4.9 Shelter

**No `Shelter` model exists in the schema.** Shelter identity is carried by `UserProfile` (role `SHELTER`, `shelterId`, `shelterName`, `isActive`). The frontend's `ShelterService` maps to `UserProfile` + shelter-scoped `Inventory`/`InventoryReservation`/`Delivery` operations.

---

## 5. Unsupported Frontend Operations

Based on the source, the following frontend service methods have **no corresponding backend operation** and should be marked `NOT IMPLEMENTED` in `BACKEND_INTEGRATION_MAP.md`:

| Frontend service | Likely method | Reason |
|---|---|---|
| AuthService | `register`, `confirmSignup`, `login`, `logout`, `resendCode` | No auth Lambda/handlers; Cognito handles these directly via Amplify Auth client, not via backend Lambda |
| AuthService | `createUserProfile` / profile provisioning hook | No post-confirmation trigger or Lambda that writes `UserProfile` on signup |
| DonationService | any method beyond create | Donation lifecycle (claim/inspect) is via donation-matching Lambda, not a Donation CRUD API |
| PickupService | `startPickup`, `arrivePickup`, `verifyPickupOTP`, `submitCollection` | These are donation-matching Lambda operations, not standalone Pickup CRUD |
| InventoryService | `createInventory`, quantity adjustments | Inventory is created server-side by donation-matching/delivery-confirmation; no client inventory-write Lambda |
| ReservationService | `confirmReservation`, `rejectReservation` | These are inventory-reservation Lambda operations |
| DeliveryService | `dispatchDelivery`, `markEnRoute`, `markArrived`, `confirmDelivery`, `completeDelivery` | These are delivery-confirmation Lambda operations |
| RewardsService | `awardRewardPoints`, `checkRewardEligibility` | These are rewards-processor Lambda operations |

**All mutation paths go through the four Lambdas via `operation` + `arguments` in the request body**, not through direct Data API model CRUD (client write access is revoked on Donation, Pickup, Inventory, InventoryReservation, Delivery per field-level auth).

---

## 6. Missing Infrastructure for Integration

1. **API Gateway resource** — HTTP API or REST API must be added to `backend.ts` (currently none defined).
2. **Routes + integrations** — each Lambda needs a route (e.g., `POST /donations`, `POST /pickups`, etc.) mapping body `operation`/`arguments` to the handler.
3. **Cognito authorizer attachment** — routes must use the Cognito User Pools authorizer so `event.requestContext.authorizer.claims` is populated.
4. **UserProfile provisioning** — no automatic profile creation on signup; frontend or a post-confirmation trigger must create the `UserProfile` row before shelter/volunteer operations that read `shelterId`.
5. **No direct Data API writes for clients** — field-level auth already locks sensitive fields; all mutations route through Lambdas.

---

## 7. Summary Table

| Contract area | Status |
|---|---|
| Lambda operation contracts | 16 operations across 4 Lambdas (fully documented above) |
| Data models | 8 models + enums + field-level auth + secondary indexes |
| Authentication | Cognito User Pools, 4 groups, JWT authorizer claims |
| HTTP endpoints | **None exist** — API Gateway must be added |
| Profile provisioning | **Not automated** — no post-confirmation trigger |
| Shelter model | **Does not exist** — use `UserProfile` role `SHELTER` |
