# HeatWave API Contracts — MVP

**Version**: 1.0  
**Last Updated**: 2026-12-18  
**Base URL**: `https://<api-id>.appsync-api.<region>.amazonaws.com/graphql`  
**Auth**: Amazon Cognito User Pools (JWT in `Authorization` header)  
**Content-Type**: `application/json`

---

## Status Enums (Used Across All Operations)

### DonationStatus
```typescript
type DonationStatus =
  | "PENDING"           // Created, awaiting review/availability
  | "AVAILABLE"         // Ready for volunteer claim
  | "CLAIMED"           // Volunteer assigned, pickup not started
  | "PICKED_UP"         // Volunteer collected items (legacy, use INSPECTED)
  | "INSPECTED"         // Volunteer completed inspection, quantities recorded
  | "IN_INVENTORY"      // Accepted items created as inventory records
  | "RESERVED"          // Shelter reserved items for delivery
  | "DELIVERED"         // Items delivered to requesting shelter
  | "COMPLETED"         // Full lifecycle complete
  | "CANCELLED";        // Cancelled at any stage
```

### PickupStatus
```typescript
type PickupStatus =
  | "ASSIGNED"          // Volunteer claimed, OTP generated
  | "EN_ROUTE"          // Volunteer en route to donor
  | "ARRIVED"           // Volunteer at donor location
  | "COLLECTED"         // Items physically collected (legacy)
  | "INSPECTION_COMPLETE" // Inspection done, inventory created
  | "CANCELLED";
```

### InventoryReservationStatus
```typescript
type InventoryReservationStatus =
  | "REQUESTED"         // Shelter requested items
  | "CONFIRMED"         // Owning shelter confirmed reservation
  | "DISPATCHED"        // Volunteer dispatched with items
  | "DELIVERED"         // Items delivered, OTP verified
  | "COMPLETED"         // Delivery fully complete
  | "CANCELLED"         // Cancelled by either party
  | "REJECTED";         // Owning shelter rejected request
```

### DeliveryStatus
```typescript
type DeliveryStatus =
  | "DISPATCHED"        // Volunteer assigned, OTP generated
  | "EN_ROUTE"          // Volunteer en route to destination
  | "ARRIVED"           // Volunteer at destination shelter
  | "VERIFIED"          // OTP verified by receiving shelter
  | "COMPLETED"         // Delivery fully complete
  | "CANCELLED";
```

### RewardStatus
```typescript
type RewardStatus = "PENDING" | "AWARDED" | "REVOKED";
```

### UserRole
```typescript
type UserRole = "DONOR" | "VOLUNTEER" | "SHELTER" | "ADMIN";
```

### DonationCategory
```typescript
type DonationCategory = "CLOTHING" | "BLANKETS" | "FOOTWEAR" | "ACCESSORIES" | "CHILDREN_WEAR" | "OTHER";
```

### DonationCondition
```typescript
type DonationCondition = "NEW" | "LIKE_NEW" | "GOOD" | "FAIR" | "POOR";
```

### AgeGroup
```typescript
type AgeGroup = "INFANT" | "CHILD" | "TEEN" | "ADULT" | "SENIOR" | "ALL";
```

---

## Error Response Format

All mutations and queries return standardized errors:

```typescript
interface GraphQLError {
  message: string;
  extensions: {
    code: ErrorCode;
    statusCode: number;
  };
}

type ErrorCode =
  | "VALIDATION_ERROR"    // 400 - Invalid input parameters
  | "NOT_FOUND"           // 404 - Resource not found
  | "CONFLICT"            // 409 - Race condition / insufficient stock / invalid state transition
  | "UNAUTHORIZED"        // 401 - Invalid/expired OTP or insufficient permissions
  | "FORBIDDEN"           // 403 - User not authorized for this resource
  | "INTERNAL_ERROR";     // 500 - Server error
```

---

## 1. createDonation

### Overview
Creates a new donation record. Donation enters `PENDING` status and becomes `AVAILABLE` for volunteer claim.

### Operation Type
**GraphQL Mutation**

### Required Role
**DONOR** (own donations only) | **ADMIN** (all)

### Input Fields

```typescript
interface CreateDonationInput {
  donorId: string;                    // Required - Cognito sub of authenticated donor
  donorName: string;                  // Required - Full name of donor
  donorPhone: string;                 // Required - Contact phone (E.164 format)
  donorAddress: string;               // Required - Street address
  donorCity: string;                  // Required - City
  donorState: string;                 // Required - State (2-letter code)
  donorPostalCode: string;            // Required - ZIP/postal code
  donorLatitude?: number;             // Optional - Auto-geocoded if omitted
  donorLongitude?: number;            // Optional - Auto-geocoded if omitted
  category: DonationCategory;         // Required
  subCategory?: string;               // Optional - e.g., "Winter Coats"
  quantity: number;                   // Required - Must be >= 1
  condition: DonationCondition;       // Required
  ageGroup?: AgeGroup;                // Optional
  size?: string;                      // Optional - e.g., "M", "32x34", "One Size"
  description?: string;               // Optional - Free text description
  photos: string[];                   // Optional - Array of S3 keys (max 10)
  pickupInstructions?: string;        // Optional - Access codes, gate info, etc.
  preferredPickupDate?: string;       // Optional - YYYY-MM-DD
  preferredPickupTimeWindow?: string; // Optional - e.g., "10:00-14:00"
}
```

### Successful Response

```typescript
interface CreateDonationResponse {
  id: string;                         // UUID of created donation
  status: "PENDING";                  // Initial status
  createdAt: string;                  // ISO 8601 timestamp
}
```

### Error Responses

| Code | Condition |
|------|-----------|
| `VALIDATION_ERROR` | Missing required fields, invalid enum values, quantity < 1, invalid date format |
| `FORBIDDEN` | Caller is not DONOR or ADMIN, or donorId doesn't match authenticated user |
| `INTERNAL_ERROR` | Database write failure |

### Validation Rules

- `donorId` must match authenticated user's Cognito sub (unless ADMIN)
- `quantity` must be integer >= 1
- `category` must be valid `DonationCategory` enum
- `condition` must be valid `DonationCondition` enum
- `ageGroup` if provided must be valid `AgeGroup` enum
- `photos` array max 10 items, each must be valid S3 key format
- `preferredPickupDate` if provided must be >= today (YYYY-MM-DD)
- `preferredPickupTimeWindow` if provided must match HH:mm-HH:mm 24hr format

### Authorization

- DONOR: Can only create donations where `donorId` = authenticated user ID
- ADMIN: Can create donations for any donorId
- VOLUNTEER, SHELTER: **Forbidden**

### State Changes

- **Creates** new Donation record with status `PENDING`
- **Does not** change inventory (donation not yet picked up)

### Idempotency

**Required**. Client must provide `idempotencyKey` (UUID v4) in mutation variables. Backend deduplicates within 24 hours.

```graphql
mutation CreateDonation($input: CreateDonationInput!, $idempotencyKey: String!) {
  createDonation(input: $input, idempotencyKey: $idempotencyKey) { ... }
}
```

---

## 2. getAvailablePickups

### Overview
Returns donations with status `AVAILABLE` or `PENDING` that are near the volunteer's location and eligible for claim. Used by volunteers to find nearby pickups.

### Operation Type
**GraphQL Query** (Custom resolver)

### Required Role
**VOLUNTEER** | **ADMIN**

### Input Fields

```typescript
interface GetAvailablePickupsInput {
  latitude: number;           // Required - Volunteer current latitude
  longitude: number;          // Required - Volunteer current longitude
  radiusKm?: number;          // Optional - Search radius in km (default: 25, max: 100)
  category?: DonationCategory; // Optional - Filter by category
  condition?: DonationCondition; // Optional - Filter by condition
  limit?: number;             // Optional - Max results (default: 20, max: 50)
  nextToken?: string;         // Optional - Pagination token
}
```

### Successful Response

```typescript
interface AvailablePickup {
  id: string;                         // Donation ID
  donorName: string;                  // Donor full name
  donorPhone: string;                 // Donor phone
  donorAddress: string;               // Full address
  donorCity: string;
  donorState: string;
  donorPostalCode: string;
  donorLatitude?: number;
  donorLongitude?: number;
  category: DonationCategory;
  subCategory?: string;
  quantity: number;
  condition: DonationCondition;
  ageGroup?: AgeGroup;
  size?: string;
  description?: string;
  status: "AVAILABLE" | "PENDING";
  photos: string[];                   // S3 keys
  pickupInstructions?: string;
  preferredPickupDate?: string;
  preferredPickupTimeWindow?: string;
  distanceKm: number;                 // Calculated distance from volunteer
}

interface GetAvailablePickupsResponse {
  items: AvailablePickup[];
  nextToken?: string;
}
```

### Error Responses

| Code | Condition |
|------|-----------|
| `VALIDATION_ERROR` | Missing latitude/longitude, invalid radius, invalid enums |
| `FORBIDDEN` | Caller is not VOLUNTEER or ADMIN |
| `INTERNAL_ERROR` | Geospatial query failure |

### Validation Rules

- `latitude` must be -90 to 90
- `longitude` must be -180 to 180
- `radiusKm` if provided: 0.1 to 100
- `limit` if provided: 1 to 50

### Authorization

- VOLUNTEER: Can query any location
- ADMIN: Can query any location
- DONOR, SHELTER: **Forbidden**

### State Changes

- **None** — Read-only operation

### Idempotency

**Not required** — Read operation

---

## 3. claimPickup

### Overview
Volunteer claims an available donation. Atomically changes donation status from `AVAILABLE`/`PENDING` to `CLAIMED`, creates Pickup record with OTP for donor verification.

### Operation Type
**GraphQL Mutation** (Atomic transaction)

### Required Role
**VOLUNTEER** | **ADMIN**

### Input Fields

```typescript
interface ClaimPickupInput {
  donationId: string;               // Required - UUID of donation to claim
  volunteerId: string;              // Required - Cognito sub of authenticated volunteer
  volunteerName: string;            // Required - Full name of volunteer
  volunteerPhone: string;           // Required - Contact phone (E.164)
  idempotencyKey: string;           // Required - UUID v4 for deduplication
}
```

### Successful Response

```typescript
interface ClaimPickupResponse {
  // Pickup record
  id: string;                       // Pickup UUID
  donationId: string;
  volunteerId: string;
  volunteerName: string;
  volunteerPhone: string;
  status: "ASSIGNED";
  assignedAt: string;               // ISO 8601
  otpCode: string;                  // 6-digit code for donor verification
  otpExpiresAt: string;             // ISO 8601 (30 minutes from now)
  createdAt: string;
  updatedAt: string;
  // Donation snapshot
  donation: {
    id: string;
    status: "CLAIMED";
    claimedBy: string;
    claimedAt: string;
  };
}
```

### Error Responses

| Code | Condition |
|------|-----------|
| `VALIDATION_ERROR` | Missing required fields, invalid UUID format |
| `NOT_FOUND` | Donation not found |
| `CONFLICT` | Donation status not `AVAILABLE` or `PENDING`, or already claimed (race condition) |
| `FORBIDDEN` | Caller not VOLUNTEER/ADMIN, or volunteerId doesn't match authenticated user |
| `INTERNAL_ERROR` | Transaction failure |

### Validation Rules

- `donationId` must exist and have status `AVAILABLE` or `PENDING`
- `donationId` must not have `claimedBy` already set
- `volunteerId` must match authenticated user (unless ADMIN)
- `volunteerPhone` must be valid E.164 format
- `idempotencyKey` must be valid UUID v4

### Authorization

- VOLUNTEER: Can claim any available donation; `volunteerId` must = authenticated user
- ADMIN: Can claim on behalf of any volunteer
- DONOR, SHELTER: **Forbidden**

### State Changes

- **Donation**: `AVAILABLE`/`PENDING` → `CLAIMED` (sets `claimedBy`, `claimedAt`)
- **Creates** Pickup record with status `ASSIGNED`, generates OTP
- **Does not** change inventory

### Idempotency

**Required**. Uses `idempotencyKey` to prevent duplicate claims on network retry. Backend returns existing pickup if key matches recent request.

---

## 4. submitInspection

### Overview
Volunteer submits inspection results after collecting items. Records actual collected/accepted/rejected quantities, creates Inventory records for accepted items, updates Donation to `INSPECTED` status.

### Operation Type
**GraphQL Mutation** (Atomic transaction)

### Required Role
**VOLUNTEER** (own pickups only) | **ADMIN**

### Input Fields

```typescript
interface SubmitInspectionInput {
  pickupId: string;                                     // Required - Pickup UUID
  collectedQuantities: Record<string, Record<string, number>>;  // Required - { category: { size: qty } }
  acceptedQuantities: Record<string, Record<string, number>>;   // Required - Subset of collected
  rejectedQuantities: Record<string, Record<string, number>>;   // Required - Subset of collected
  rejectionReasons: string[];                           // Required - One per rejected category/size
  inspectionNotes?: string;                             // Optional - Free text
  inspectionPhotos: string[];                           // Optional - S3 keys (max 10)
}
```

**Quantity Format Example:**
```json
{
  "collectedQuantities": {
    "CLOTHING": { "M": 5, "L": 3 },
    "BLANKETS": { "ALL": 2 }
  },
  "acceptedQuantities": {
    "CLOTHING": { "M": 4, "L": 3 },
    "BLANKETS": { "ALL": 2 }
  },
  "rejectedQuantities": {
    "CLOTHING": { "M": 1 }
  },
  "rejectionReasons": ["CLOTHING:M - Stained"]
}
```

### Successful Response

```typescript
interface SubmitInspectionResponse {
  // Updated Pickup
  id: string;
  status: "INSPECTION_COMPLETE";
  collectedAt: string;
  collectedQuantities: Record<string, Record<string, number>>;
  acceptedQuantities: Record<string, Record<string, number>>;
  rejectedQuantities: Record<string, Record<string, number>>;
  rejectionReasons: string[];
  inspectionNotes?: string;
  inspectionPhotos: string[];
  inspectionCompletedAt: string;
  updatedAt: string;
  // Updated Donation
  donation: {
    id: string;
    status: "INSPECTED";
    actualQuantities: {
      collected: Record<string, Record<string, number>>;
      accepted: Record<string, Record<string, number>>;
      rejected: Record<string, Record<string, number>>;
    };
    inspectionNotes?: string;
    inspectionPhotos: string[];
    inspectedBy: string;
    inspectedAt: string;
    updatedAt: string;
  };
  // Created Inventory Items (one per accepted category/size)
  inventoryCreated: Array<{
    id: string;
    category: DonationCategory;
    subCategory?: string;
    condition: DonationCondition;
    ageGroup?: AgeGroup;
    size?: string;
    totalQuantity: number;
    availableQuantity: number;
    shelterId: string;
    shelterName: string;
  }>;
}
```

### Error Responses

| Code | Condition |
|------|-----------|
| `VALIDATION_ERROR` | Missing pickupId, quantities don't sum correctly, negative quantities |
| `NOT_FOUND` | Pickup not found, associated donation not found |
| `CONFLICT` | Pickup status not `ASSIGNED`, `EN_ROUTE`, or `ARRIVED` |
| `FORBIDDEN` | Caller not VOLUNTEER/ADMIN, or pickup.volunteerId ≠ authenticated user |
| `INTERNAL_ERROR` | Transaction failure |

### Validation Rules

- `pickupId` must exist with status `ASSIGNED`, `EN_ROUTE`, or `ARRIVED`
- `pickup.volunteerId` must match authenticated user (unless ADMIN)
- All quantity objects must have matching category/size keys
- For each category/size: `collected = accepted + rejected`
- All quantities must be integers >= 0
- `rejectionReasons` array length must match number of rejected category/size pairs
- `inspectionPhotos` max 10 items, valid S3 keys

### Authorization

- VOLUNTEER: Can only submit for own pickups (`pickup.volunteerId` = authenticated user)
- ADMIN: Can submit for any pickup
- DONOR, SHELTER: **Forbidden**

### State Changes

- **Pickup**: `ASSIGNED`/`EN_ROUTE`/`ARRIVED` → `INSPECTION_COMPLETE`
- **Donation**: `CLAIMED` → `INSPECTED` (sets `actualQuantities`, `inspectedBy`, `inspectedAt`)
- **Creates** Inventory records for each accepted category/size (status: available at donor location)
- **Inventory**: New records with `availableQuantity` = accepted quantity, `reservedQuantity` = 0

### Idempotency

**Not required** — Operation is naturally idempotent via pickupId (can only complete inspection once per pickup). Retrying with same data returns same result.

---

## 5. getAvailableInventory

### Overview
Returns inventory items with `availableQuantity > 0` at a shelter, optionally filtered. Used by shelters to browse what's available for reservation.

### Operation Type
**GraphQL Query** (Custom resolver)

### Required Role
**SHELTER** (own shelter by default) | **ADMIN** (all) | **VOLUNTEER** (read-only) | **DONOR** (own donations only)

### Input Fields

```typescript
interface GetAvailableInventoryInput {
  shelterId?: string;           // Optional - Defaults to caller's shelterId (SHELTER role)
  category?: DonationCategory;  // Optional
  condition?: DonationCondition; // Optional
  ageGroup?: AgeGroup;          // Optional
  size?: string;                // Optional
  limit?: number;               // Optional - Default: 50, max: 100
  nextToken?: string;           // Optional - Pagination
}
```

### Successful Response

```typescript
interface AvailableInventoryItem {
  id: string;                     // Inventory UUID
  shelterId: string;              // Owning shelter ID
  shelterName: string;            // Owning shelter name
  donationId?: string;            // Source donation ID (if from pickup)
  category: DonationCategory;
  subCategory?: string;
  condition: DonationCondition;
  ageGroup?: AgeGroup;
  size?: string;
  totalQuantity: number;
  availableQuantity: number;      // > 0 guaranteed
  reservedQuantity: number;
  unit: string;                   // "pieces"
  location?: string;              // Storage location within shelter
  receivedAt: string;             // ISO 8601
  createdAt: string;
  updatedAt: string;
}

interface GetAvailableInventoryResponse {
  items: AvailableInventoryItem[];
  nextToken?: string;
}
```

### Error Responses

| Code | Condition |
|------|-----------|
| `VALIDATION_ERROR` | Invalid enums, limit out of range |
| `FORBIDDEN` | SHELTER querying other shelter's inventory without ADMIN |
| `INTERNAL_ERROR` | Query failure |

### Validation Rules

- `shelterId` if provided must be valid UUID
- `limit` if provided: 1 to 100
- SHELTER role: `shelterId` defaults to authenticated user's shelterId; cannot query other shelters
- ADMIN: Can query any shelterId or omit for all

### Authorization

- SHELTER: Can only query own shelter's inventory (enforced by resolver)
- ADMIN: Can query any shelter
- VOLUNTEER: Read-only access to all (for delivery context)
- DONOR: Can only see inventory derived from own donations (`donation.donorId` = user)

### State Changes

- **None** — Read-only operation

### Idempotency

**Not required** — Read operation

---

## 6. createReservation

### Overview
Shelter requests items from another shelter's available inventory. Atomically reduces source inventory `availableQuantity`, increases `reservedQuantity`, creates InventoryReservation with status `REQUESTED`.

### Operation Type
**GraphQL Mutation** (Atomic transaction)

### Required Role
**SHELTER** (requesting shelter) | **ADMIN**

### Input Fields

```typescript
interface CreateReservationInput {
  inventoryId: string;              // Required - Source inventory UUID
  requestedByShelterId: string;     // Required - Cognito sub of requesting shelter
  requestedByShelterName: string;   // Required - Name of requesting shelter
  quantity: number;                 // Required - Must be >= 1 and <= availableQuantity
  notes?: string;                   // Optional - Reason for request
  idempotencyKey: string;           // Required - UUID v4 for deduplication
}
```

### Successful Response

```typescript
interface CreateReservationResponse {
  // Created Reservation
  id: string;                       // Reservation UUID
  inventoryId: string;
  shelterId: string;                // Owning shelter ID (source)
  requestedByShelterId: string;
  requestedByShelterName: string;
  quantity: number;
  status: "REQUESTED";
  requestedAt: string;              // ISO 8601
  notes?: string;
  createdAt: string;
  updatedAt: string;
  // Updated Inventory snapshot
  inventory: {
    id: string;
    availableQuantity: number;      // Reduced by quantity
    reservedQuantity: number;       // Increased by quantity
  };
}
```

### Error Responses

| Code | Condition |
|------|-----------|
| `VALIDATION_ERROR` | Missing fields, quantity < 1, invalid UUID |
| `NOT_FOUND` | Inventory not found |
| `CONFLICT` | Insufficient `availableQuantity` (race condition handled by condition expression) |
| `FORBIDDEN` | Caller not SHELTER/ADMIN, or `requestedByShelterId` ≠ authenticated user (unless ADMIN) |
| `INTERNAL_ERROR` | Transaction failure |

### Validation Rules

- `inventoryId` must exist with `availableQuantity >= quantity`
- `quantity` must be integer >= 1
- `requestedByShelterId` must match authenticated user's shelterId (unless ADMIN)
- `idempotencyKey` must be valid UUID v4
- Source inventory `shelterId` ≠ `requestedByShelterId` (cannot reserve from self)

### Authorization

- SHELTER: Can only create reservations where `requestedByShelterId` = authenticated user's shelterId
- ADMIN: Can create for any shelter
- DONOR, VOLUNTEER: **Forbidden**

### State Changes

- **Inventory**: `availableQuantity` -= quantity, `reservedQuantity` += quantity
- **Creates** InventoryReservation with status `REQUESTED`
- **Does not** change donation status

### Idempotency

**Required**. Uses `idempotencyKey` to prevent duplicate reservations on retry.

---

## 7. dispatchDelivery

### Overview
Assigns a volunteer to deliver a confirmed reservation. Creates Delivery record with OTP for receiving shelter verification. Reservation must be in `CONFIRMED` status.

### Operation Type
**GraphQL Mutation** (Atomic transaction)

### Required Role
**VOLUNTEER** | **SHELTER** (own shelter as source) | **ADMIN**

### Input Fields

```typescript
interface DispatchDeliveryInput {
  reservationId: string;            // Required - Reservation UUID (status must be CONFIRMED)
  volunteerId: string;              // Required - Cognito sub of volunteer
  volunteerName: string;            // Required - Full name
  volunteerPhone: string;           // Required - Contact phone (E.164)
  idempotencyKey: string;           // Required - UUID v4
}
```

### Successful Response

```typescript
interface DispatchDeliveryResponse {
  // Created Delivery
  id: string;                       // Delivery UUID
  reservationId: string;
  inventoryId: string;
  fromShelterId: string;            // Source shelter (owns inventory)
  fromShelterName: string;
  toShelterId: string;              // Destination shelter (requested reservation)
  toShelterName: string;
  volunteerId: string;
  volunteerName: string;
  volunteerPhone: string;
  quantity: number;                 // From reservation
  status: "DISPATCHED";
  dispatchedAt: string;             // ISO 8601
  otpCode: string;                  // 6-digit code for receiving shelter
  otpExpiresAt: string;             // ISO 8601 (60 minutes from now)
  createdAt: string;
  updatedAt: string;
  // Updated Reservation
  reservation: {
    id: string;
    status: "DISPATCHED";
    dispatchedAt: string;
    deliveryId: string;
    updatedAt: string;
  };
}
```

### Error Responses

| Code | Condition |
|------|-----------|
| `VALIDATION_ERROR` | Missing fields, invalid UUID, invalid phone |
| `NOT_FOUND` | Reservation not found, inventory not found |
| `CONFLICT` | Reservation status not `CONFIRMED` |
| `FORBIDDEN` | VOLUNTEER/SHELTER/ADMIN only; SHELTER must own source inventory |
| `INTERNAL_ERROR` | Transaction failure |

### Validation Rules

- `reservationId` must exist with status `CONFIRMED`
- `volunteerId` must be valid user with VOLUNTEER role
- `volunteerPhone` must be valid E.164 format
- `idempotencyKey` must be valid UUID v4
- SHELTER caller: must own the inventory (`inventory.shelterId` = caller's shelterId)

### Authorization

- VOLUNTEER: Can dispatch any confirmed reservation (self-assign)
- SHELTER: Can dispatch reservations where they own the source inventory
- ADMIN: Can dispatch any confirmed reservation
- DONOR: **Forbidden**

### State Changes

- **Reservation**: `CONFIRMED` → `DISPATCHED` (sets `dispatchedAt`, `deliveryId`)
- **Creates** Delivery record with status `DISPATCHED`, generates OTP
- **Does not** change inventory quantities (reserved stays reserved until delivery verified)

### Idempotency

**Required**. Uses `idempotencyKey` to prevent duplicate dispatches.

---

## 8. confirmDelivery

### Overview
Receiving shelter verifies delivery using OTP. Updates Delivery to `VERIFIED`, Reservation to `DELIVERED`, reduces source inventory `reservedQuantity`.

### Operation Type
**GraphQL Mutation** (Atomic transaction)

### Required Role
**SHELTER** (receiving shelter only) | **ADMIN**

### Input Fields

```typescript
interface ConfirmDeliveryInput {
  deliveryId: string;               // Required - Delivery UUID
  otpCode: string;                  // Required - 6-digit code from volunteer
  verificationPhotos: string[];     // Required - S3 keys (max 10, min 1)
  verificationNotes?: string;       // Optional
  gpsCoordinates: {                 // Required - Delivery location verification
    latitude: number;
    longitude: number;
  };
}
```

### Successful Response

```typescript
interface ConfirmDeliveryResponse {
  // Updated Delivery
  id: string;
  status: "VERIFIED";
  verifiedAt: string;               // ISO 8601
  verificationPhotos: string[];
  verificationNotes?: string;
  gpsCoordinates: { latitude: number; longitude: number };
  updatedAt: string;
  // Updated Reservation
  reservation: {
    id: string;
    status: "DELIVERED";
    deliveredAt: string;
    updatedAt: string;
  };
}
```

### Error Responses

| Code | Condition |
|------|-----------|
| `VALIDATION_ERROR` | Missing fields, invalid OTP format, invalid GPS coords, no photos |
| `NOT_FOUND` | Delivery not found, reservation not found, inventory not found |
| `CONFLICT` | Delivery status not `DISPATCHED`, `EN_ROUTE`, or `ARRIVED` |
| `UNAUTHORIZED` | Invalid OTP code or OTP expired (60 min TTL) |
| `FORBIDDEN` | Caller not receiving shelter (`delivery.toShelterId`) or ADMIN |
| `INTERNAL_ERROR` | Transaction failure |

### Validation Rules

- `deliveryId` must exist with status `DISPATCHED`, `EN_ROUTE`, or `ARRIVED`
- `otpCode` must match `delivery.otpCode` exactly
- `otpCode` must not be expired (`otpExpiresAt` > now)
- `verificationPhotos` must have 1-10 valid S3 keys
- `gpsCoordinates.latitude`: -90 to 90, `longitude`: -180 to 180
- Caller's shelterId must match `delivery.toShelterId` (unless ADMIN)

### Authorization

- SHELTER: Only the receiving shelter (`toShelterId`) can confirm
- ADMIN: Can confirm any delivery
- DONOR, VOLUNTEER, other SHELTERs: **Forbidden**

### State Changes

- **Delivery**: `DISPATCHED`/`EN_ROUTE`/`ARRIVED` → `VERIFIED` (sets `verifiedAt`, photos, notes, GPS)
- **Reservation**: `DISPATCHED` → `DELIVERED` (sets `deliveredAt`)
- **Inventory**: `reservedQuantity` -= delivery.quantity (availableQuantity unchanged)

### Idempotency

**Not required** — OTP verification is naturally single-use. Retrying with same OTP fails (OTP consumed/invalidated).

---

## 9. getRewardBalance

### Overview
Returns the authenticated donor's current reward points balance and lifetime donation count.

### Operation Type
**GraphQL Query**

### Required Role
**DONOR** (own profile) | **ADMIN** (any)

### Input Fields

```typescript
interface GetRewardBalanceInput {
  donorId?: string;   // Optional - Defaults to authenticated user (DONOR), required for ADMIN
}
```

### Successful Response

```typescript
interface GetRewardBalanceResponse {
  donorId: string;
  rewardPoints: number;         // Current balance
  totalDonations: number;       // Lifetime completed donations
  recentRewards: Array<{        // Last 10 rewards
    id: string;
    donationId: string;
    points: number;
    reason: string;
    awardedAt: string;
    status: "AWARDED";
  }>;
}
```

### Error Responses

| Code | Condition |
|------|-----------|
| `NOT_FOUND` | Donor profile not found |
| `FORBIDDEN` | DONOR querying other donor, or non-DONOR/ADMIN caller |
| `INTERNAL_ERROR` | Query failure |

### Validation Rules

- DONOR: `donorId` optional, defaults to authenticated user; cannot query others
- ADMIN: `donorId` required

### Authorization

- DONOR: Can only query own reward balance
- ADMIN: Can query any donor's balance
- VOLUNTEER, SHELTER: **Forbidden**

### State Changes

- **None** — Read-only operation

### Idempotency

**Not required** — Read operation

---

## 10. getDashboardSummary

### Overview
Returns a role-specific dashboard summary with counts and recent activity. Response shape varies by user role.

### Operation Type
**GraphQL Query** (Custom resolver with role-based logic)

### Required Role
**DONOR** | **VOLUNTEER** | **SHELTER** | **ADMIN**

### Input Fields

```typescript
interface GetDashboardSummaryInput {
  // No input required - uses authenticated user's role and ID
}
```

### Successful Response — By Role

#### DONOR Dashboard
```typescript
interface DonorDashboardSummary {
  role: "DONOR";
  stats: {
    totalDonations: number;
    pendingDonations: number;       // PENDING + AVAILABLE
    claimedDonations: number;       // CLAIMED + PICKED_UP
    inspectedDonations: number;     // INSPECTED + IN_INVENTORY
    completedDonations: number;     // DELIVERED + COMPLETED
    rewardPoints: number;
    recentDonations: Array<{        // Last 5
      id: string;
      category: DonationCategory;
      quantity: number;
      status: DonationStatus;
      createdAt: string;
    }>;
  };
}
```

#### VOLUNTEER Dashboard
```typescript
interface VolunteerDashboardSummary {
  role: "VOLUNTEER";
  stats: {
    activePickups: number;          // ASSIGNED + EN_ROUTE + ARRIVED
    completedPickups: number;       // INSPECTION_COMPLETE
    totalPickupsAllTime: number;
    availableNearby: number;        // AVAILABLE donations within 25km
    recentPickups: Array<{          // Last 5
      id: string;
      donationId: string;
      status: PickupStatus;
      donorName: string;
      assignedAt: string;
    }>;
  };
}
```

#### SHELTER Dashboard
```typescript
interface ShelterDashboardSummary {
  role: "SHELTER";
  stats: {
    inventoryItems: number;         // Total inventory records owned
    availableItems: number;         // availableQuantity > 0
    reservedItems: number;          // reservedQuantity > 0
    pendingReservations: number;    // REQUESTED reservations (incoming)
    activeReservations: number;     // CONFIRMED + DISPATCHED (outgoing)
    incomingDeliveries: number;     // DISPATCHED + EN_ROUTE + ARRIVED (to this shelter)
    recentInventory: Array<{        // Last 5 created
      id: string;
      category: DonationCategory;
      availableQuantity: number;
      receivedAt: string;
    }>;
    recentReservations: Array<{     // Last 5
      id: string;
      status: InventoryReservationStatus;
      requestedByShelterName: string;
      quantity: number;
      requestedAt: string;
    }>;
  };
}
```

#### ADMIN Dashboard
```typescript
interface AdminDashboardSummary {
  role: "ADMIN";
  stats: {
    totalUsers: number;
    totalDonations: number;
    totalPickups: number;
    totalInventoryItems: number;
    totalReservations: number;
    totalDeliveries: number;
    pendingDonations: number;
    availablePickups: number;
    systemHealth: "healthy" | "degraded" | "down";
  };
}
```

### Error Responses

| Code | Condition |
|------|-----------|
| `FORBIDDEN` | Unauthenticated request |
| `INTERNAL_ERROR` | Aggregation query failure |

### Authorization

- Each role receives only their designated dashboard shape
- ADMIN sees aggregate system stats

### State Changes

- **None** — Read-only operation

### Idempotency

**Not required** — Read operation

---

## Summary of State Transitions

| Operation | Donation Status | Pickup Status | Inventory | Reservation | Delivery |
|-----------|-----------------|---------------|-----------|-------------|----------|
| createDonation | PENDING → (AVAILABLE)* | — | — | — | — |
| claimPickup | AVAILABLE/PENDING → CLAIMED | Creates ASSIGNED | — | — | — |
| submitInspection | CLAIMED → INSPECTED | ASSIGNED/EN_ROUTE/ARRIVED → INSPECTION_COMPLETE | Creates (accepted qtys) | — | — |
| createReservation | — | — | available↓, reserved↑ | Creates REQUESTED | — |
| dispatchDelivery | — | — | — | CONFIRMED → DISPATCHED | Creates DISPATCHED |
| confirmDelivery | — | — | reserved↓ | DISPATCHED → DELIVERED | DISPATCHED/EN_ROUTE/ARRIVED → VERIFIED |

*Donation becomes AVAILABLE automatically after creation (or via admin review — **Temporary Mock**: currently transitions immediately to AVAILABLE)

---

## Idempotency Requirements Summary

| Operation | Idempotency Required? | Key Location |
|-----------|----------------------|--------------|
| createDonation | **Yes** | Mutation variable `idempotencyKey` |
| getAvailablePickups | No | — |
| claimPickup | **Yes** | Mutation variable `idempotencyKey` |
| submitInspection | No (natural) | — |
| getAvailableInventory | No | — |
| createReservation | **Yes** | Mutation variable `idempotencyKey` |
| dispatchDelivery | **Yes** | Mutation variable `idempotencyKey` |
| confirmDelivery | No (OTP single-use) | — |
| getRewardBalance | No | — |
| getDashboardSummary | No | — |

---

## Temporary Mock Functionality (Backend Not Yet Implemented)

> ⚠️ **Frontend developers: These operations have mock implementations or incomplete backend logic. Do not rely on production behavior.**

| Operation | Mock Status | Notes |
|-----------|-------------|-------|
| createDonation | Partial | Auto-transition PENDING→AVAILABLE is immediate (no admin review queue) |
| getAvailablePickups | Mock | Geospatial query uses simple bounding box, not true radius; distanceKm is approximate |
| getDashboardSummary | Mock | Aggregations are simulated; real implementation pending analytics pipeline |
| getRewardBalance | Mock | Recent rewards limited to last 10; pagination not implemented |
| confirmDelivery | Partial | GPS coordinate verification against shelter address not enforced |

---

## Frontend Integration Quick Reference

### Amplify Client Setup
```typescript
import { Amplify } from 'aws-amplify';
import { generateClient } from 'aws-amplify/api';
import outputs from './amplify_outputs.json';

Amplify.configure(outputs);
const client = generateClient();
```

### Example: Create Donation (with Idempotency)
```typescript
const idempotencyKey = crypto.randomUUID();
const donation = await client.mutations.createDonation({
  input: {
    donorId: user.userId,
    donorName: user.fullName,
    donorPhone: user.phone,
    donorAddress: "123 Main St",
    donorCity: "Seattle",
    donorState: "WA",
    donorPostalCode: "98101",
    category: "CLOTHING",
    quantity: 5,
    condition: "GOOD",
    photos: ["donations/abc123/photo1.jpg"],
  },
  idempotencyKey,
});
```

### Example: Claim Pickup (Volunteer)
```typescript
const idempotencyKey = crypto.randomUUID();
const result = await client.mutations.claimPickup({
  donationId: "donation-123",
  volunteerId: user.userId,
  volunteerName: user.fullName,
  volunteerPhone: user.phone,
  idempotencyKey,
});

if (result.data) {
  const { otpCode, otpExpiresAt } = result.data;
  // Show OTP to volunteer for donor verification
}
```

### Example: Submit Inspection
```typescript
const result = await client.mutations.submitPickupCollection({
  pickupId: "pickup-456",
  collectedQuantities: { CLOTHING: { M: 5, L: 3 } },
  acceptedQuantities: { CLOTHING: { M: 4, L: 3 } },
  rejectedQuantities: { CLOTHING: { M: 1 } },
  rejectionReasons: ["CLOTHING:M - Stained"],
  inspectionNotes: "Good condition overall",
  inspectionPhotos: ["pickups/pickup-456/photo1.jpg"],
});
```

### Example: Create Reservation (Shelter)
```typescript
const idempotencyKey = crypto.randomUUID();
const reservation = await client.mutations.reserveInventory({
  inventoryId: "inv-789",
  requestedByShelterId: user.shelterId,
  requestedByShelterName: user.shelterName,
  quantity: 10,
  notes: "Urgent need for winter coats",
  idempotencyKey,
});
```

### Example: Dispatch Delivery
```typescript
const idempotencyKey = crypto.randomUUID();
const delivery = await client.mutations.dispatchDelivery({
  reservationId: "res-101",
  volunteerId: user.userId,
  volunteerName: user.fullName,
  volunteerPhone: user.phone,
  idempotencyKey,
});
```

### Example: Confirm Delivery (Receiving Shelter)
```typescript
const result = await client.mutations.confirmDelivery({
  deliveryId: "del-202",
  otpCode: "123456",
  verificationPhotos: ["deliveries/del-202/photo1.jpg"],
  verificationNotes: "Received in good condition",
  gpsCoordinates: { latitude: 47.6062, longitude: -122.3321 },
});
```

---

## Review Checklist for Both Developers

- [ ] All 10 MVP operations documented with complete I/O types
- [ ] Status enums consistent across all operations
- [ ] Authorization rules match backend resolver logic
- [ ] Idempotency requirements clearly marked
- [ ] State changes explicitly listed per operation
- [ ] Error codes match backend implementation
- [ ] Mock functionality clearly flagged
- [ ] Frontend integration examples compile against types
- [ ] No invented functionality beyond backend implementation

---

**Document Owner**: Backend Team  
**Review Cadence**: Update on every schema/handler change  
**Next Review**: Before Sprint 2 kickoff