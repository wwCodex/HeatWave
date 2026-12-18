# HeatWave Backend API Contract

## Overview
This document defines the GraphQL API operations, data models, and integration contracts for the HeatWave donation coordination platform.

**Base URL**: `https://<api-id>.appsync-api.<region>.amazonaws.com/graphql`
**Authorization**: Amazon Cognito User Pools (JWT in `Authorization` header)

---

## Data Models

### UserProfile
```typescript
interface UserProfile {
  userId: string;                    // Cognito sub
  email: string;
  role: "DONOR" | "VOLUNTEER" | "SHELTER" | "ADMIN";
  fullName?: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  latitude?: number;
  longitude?: number;
  // Shelter fields
  shelterName?: string;
  shelterCapacity?: number;
  shelterContactPerson?: string;
  shelterContactPhone?: string;
  // Volunteer fields
  vehicleType?: string;
  vehicleCapacity?: string;
  availability?: Record<string, unknown>;
  // Donor fields
  totalDonations: number;
  rewardPoints: number;
  isActive: boolean;
  createdAt: string;  // ISO 8601
  updatedAt: string;
}
```

### Donation
```typescript
interface Donation {
  id: string;
  donorId: string;
  donorName: string;
  donorPhone: string;
  donorAddress: string;
  donorCity: string;
  donorState: string;
  donorPostalCode: string;
  donorLatitude?: number;
  donorLongitude?: number;
  category: "CLOTHING" | "BLANKETS" | "FOOTWEAR" | "ACCESSORIES" | "CHILDREN_WEAR" | "OTHER";
  subCategory?: string;
  quantity: number;
  condition: "NEW" | "LIKE_NEW" | "GOOD" | "FAIR" | "POOR";
  ageGroup?: "INFANT" | "CHILD" | "TEEN" | "ADULT" | "SENIOR" | "ALL";
  size?: string;
  description?: string;
  status: "PENDING" | "AVAILABLE" | "CLAIMED" | "PICKED_UP" | "INSPECTED" | "IN_INVENTORY" | "RESERVED" | "DELIVERED" | "COMPLETED" | "CANCELLED";
  photos: string[];  // S3 keys
  pickupInstructions?: string;
  preferredPickupDate?: string;  // YYYY-MM-DD
  preferredPickupTimeWindow?: string;  // "10:00-14:00"
  claimedBy?: string;
  claimedAt?: string;
  pickedUpBy?: string;
  pickedUpAt?: string;
  actualQuantities?: {
    collected: Record<string, Record<string, number>>;
    accepted: Record<string, Record<string, number>>;
    rejected: Record<string, Record<string, number>>;
  };
  inspectionNotes?: string;
  inspectionPhotos: string[];
  inspectedBy?: string;
  inspectedAt?: string;
  createdAt: string;
  updatedAt: string;
}
```

### Pickup
```typescript
interface Pickup {
  id: string;
  donationId: string;
  volunteerId: string;
  volunteerName: string;
  volunteerPhone: string;
  status: "ASSIGNED" | "EN_ROUTE" | "ARRIVED" | "COLLECTED" | "INSPECTION_COMPLETE" | "CANCELLED";
  assignedAt: string;
  startedAt?: string;
  arrivedAt?: string;
  collectedAt?: string;
  inspectionCompletedAt?: string;
  collectedQuantities?: Record<string, Record<string, number>>;
  acceptedQuantities?: Record<string, Record<string, number>>;
  rejectedQuantities?: Record<string, Record<string, number>>;
  rejectionReasons?: string[];
  inspectionNotes?: string;
  inspectionPhotos: string[];
  otpCode?: string;
  otpExpiresAt?: string;
  createdAt: string;
  updatedAt: string;
}
```

### Inventory
```typescript
interface Inventory {
  id: string;
  shelterId: string;
  shelterName: string;
  donationId?: string;
  category: "CLOTHING" | "BLANKETS" | "FOOTWEAR" | "ACCESSORIES" | "CHILDREN_WEAR" | "OTHER";
  subCategory?: string;
  condition: "NEW" | "LIKE_NEW" | "GOOD" | "FAIR" | "POOR";
  ageGroup?: "INFANT" | "CHILD" | "TEEN" | "ADULT" | "SENIOR" | "ALL";
  size?: string;
  totalQuantity: number;
  availableQuantity: number;
  reservedQuantity: number;
  unit: string;  // "pieces"
  location?: string;
  receivedAt: string;
  createdAt: string;
  updatedAt: string;
}
```

### InventoryReservation
```typescript
interface InventoryReservation {
  id: string;
  inventoryId: string;
  shelterId: string;  // Shelter owning the inventory
  requestedByShelterId: string;
  requestedByShelterName: string;
  quantity: number;
  status: "REQUESTED" | "CONFIRMED" | "DISPATCHED" | "DELIVERED" | "COMPLETED" | "CANCELLED" | "REJECTED";
  requestedAt: string;
  confirmedAt?: string;
  dispatchedAt?: string;
  deliveredAt?: string;
  completedAt?: string;
  deliveryId?: string;
  otpCode?: string;
  otpExpiresAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}
```

### Delivery
```typescript
interface Delivery {
  id: string;
  reservationId: string;
  inventoryId: string;
  fromShelterId: string;
  fromShelterName: string;
  toShelterId: string;
  toShelterName: string;
  volunteerId?: string;
  volunteerName?: string;
  volunteerPhone?: string;
  quantity: number;
  status: "DISPATCHED" | "EN_ROUTE" | "ARRIVED" | "VERIFIED" | "COMPLETED" | "CANCELLED";
  dispatchedAt?: string;
  arrivedAt?: string;
  verifiedAt?: string;
  completedAt?: string;
  otpCode?: string;
  otpExpiresAt?: string;
  verificationPhotos: string[];
  verificationNotes?: string;
  gpsCoordinates?: { latitude: number; longitude: number };
  createdAt: string;
  updatedAt: string;
}
```

### Reward
```typescript
interface Reward {
  id: string;
  donorId: string;
  donationId: string;
  points: number;
  reason: string;
  awardedBy: string;
  awardedAt: string;
  status: "PENDING" | "AWARDED" | "REVOKED";
}
```

### AuditEvent
```typescript
interface AuditEvent {
  id: string;
  eventType: "DONATION_CREATED" | "DONATION_STATUS_CHANGED" | "PICKUP_CLAIMED" | "PICKUP_STARTED" | "PICKUP_COLLECTED" | "DONATION_INSPECTED" | "INVENTORY_CREATED" | "INVENTORY_RESERVED" | "INVENTORY_STATUS_CHANGED" | "DELIVERY_DISPATCHED" | "DELIVERY_VERIFIED" | "DELIVERY_COMPLETED" | "REWARD_AWARDED" | "REWARD_REVOKED" | "USER_ROLE_CHANGED";
  entityId: string;
  entityType: "DONATION" | "PICKUP" | "INVENTORY" | "INVENTORY_RESERVATION" | "DELIVERY" | "REWARD" | "USER_PROFILE";
  userId: string;
  userRole: string;
  previousState: Record<string, unknown>;
  newState: Record<string, unknown>;
  metadata: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  timestamp: string;
}
```

---

## GraphQL Operations

### Queries

#### Get User Profile
```graphql
query GetUserProfile($userId: ID!) {
  getUserProfile(userId: $userId) {
    userId
    email
    role
    fullName
    phone
    # ... all fields
  }
}
```

#### List Donations (with filters)
```graphql
query ListDonations(
  $filter: DonationFilter
  $limit: Int
  $nextToken: String
) {
  listDonations(filter: $filter, limit: $limit, nextToken: $nextToken) {
    items { ... }
    nextToken
  }
}

input DonationFilter {
  donorId: ID
  status: String
  category: String
  donorCity: String
  donorState: String
}
```

#### Get Nearby Donations (Custom Query - Volunteer)
```graphql
query GetNearbyDonations(
  $latitude: Float!
  $longitude: Float!
  $radiusKm: Float
  $status: String
  $category: String
) {
  getNearbyDonations(
    latitude: $latitude
    longitude: $longitude
    radiusKm: $radiusKm
    status: $status
    category: $category
  ) {
    id
    donorName
    donorAddress
    donorCity
    donorState
    category
    quantity
    condition
    status
    donorLatitude
    donorLongitude
    preferredPickupDate
    preferredPickupTimeWindow
  }
}
```

#### Get Available Inventory (Custom Query - Shelter)
```graphql
query GetAvailableInventory(
  $shelterId: ID
  $category: String
  $condition: String
  $ageGroup: String
  $size: String
) {
  getAvailableInventory(
    shelterId: $shelterId
    category: $category
    condition: $condition
    ageGroup: $ageGroup
    size: $size
  ) {
    id
    category
    subCategory
    condition
    ageGroup
    size
    totalQuantity
    availableQuantity
    reservedQuantity
    shelterName
  }
}
```

#### Get Audit Events
```graphql
query GetAuditEvents($entityType: String!, $entityId: ID!) {
  getAuditEvents(entityType: $entityType, entityId: $entityId) {
    id
    eventType
    entityId
    entityType
    userId
    userRole
    previousState
    newState
    metadata
    timestamp
  }
}
```

### Mutations

#### Create Donation (Donor)
```graphql
mutation CreateDonation($input: CreateDonationInput!) {
  createDonation(input: $input) {
    id
    status
    createdAt
  }
}

input CreateDonationInput {
  donorId: ID!
  donorName: String!
  donorPhone: String!
  donorAddress: String!
  donorCity: String!
  donorState: String!
  donorPostalCode: String!
  donorLatitude: Float
  donorLongitude: Float
  category: DonationCategory!
  subCategory: String
  quantity: Int!
  condition: DonationCondition!
  ageGroup: AgeGroup
  size: String
  description: String
  photos: [String]
  pickupInstructions: String
  preferredPickupDate: AWSDate
  preferredPickupTimeWindow: String
}
```

#### Claim Pickup (Volunteer) - **Atomic Operation**
```graphql
mutation ClaimPickup($donationId: ID!, $volunteerId: ID!, $volunteerName: String!, $volunteerPhone: String!) {
  claimPickup(
    donationId: $donationId
    volunteerId: $volunteerId
    volunteerName: $volunteerName
    volunteerPhone: $volunteerPhone
  ) {
    id
    donationId
    volunteerId
    status
    otpCode
    otpExpiresAt
    assignedAt
    donation {
      id
      status
      claimedBy
      claimedAt
    }
  }
}
```
**Returns**: Pickup object with OTP for verification
**Errors**: 
- 404: Donation not found
- 409: Donation not available or already claimed (race condition handled atomically)

#### Submit Pickup Collection (Volunteer)
```graphql
mutation SubmitPickupCollection($input: SubmitPickupCollectionInput!) {
  submitPickupCollection(input: $input) {
    id
    status
    collectedAt
    inspectionCompletedAt
    donation {
      id
      status
      actualQuantities
    }
  }
}

input SubmitPickupCollectionInput {
  pickupId: ID!
  collectedQuantities: JSON!  # { category: { size: qty } }
  acceptedQuantities: JSON!
  rejectedQuantities: JSON!
  rejectionReasons: [String]
  inspectionNotes: String
  inspectionPhotos: [String]
}
```

#### Reserve Inventory (Shelter) - **Atomic Operation**
```graphql
mutation ReserveInventory($input: ReserveInventoryInput!) {
  reserveInventory(input: $input) {
    id
    inventoryId
    quantity
    status
    requestedAt
    inventory {
      id
      availableQuantity
      reservedQuantity
    }
  }
}

input ReserveInventoryInput {
  inventoryId: ID!
  requestedByShelterId: ID!
  requestedByShelterName: String!
  quantity: Int!
  notes: String
}
```
**Errors**:
- 404: Inventory not found
- 409: Insufficient available quantity

#### Dispatch Delivery (Volunteer/Shelter)
```graphql
mutation DispatchDelivery($reservationId: ID!, $volunteerId: ID!, $volunteerName: String!, $volunteerPhone: String!) {
  dispatchDelivery(
    reservationId: $reservationId
    volunteerId: $volunteerId
    volunteerName: $volunteerName
    volunteerPhone: $volunteerPhone
  ) {
    id
    reservationId
    status
    otpCode
    otpExpiresAt
    dispatchedAt
  }
}
```

#### Confirm Delivery (Shelter) - **OTP Verified**
```graphql
mutation ConfirmDelivery($input: ConfirmDeliveryInput!) {
  confirmDelivery(input: $input) {
    id
    status
    verifiedAt
    reservation {
      id
      status
    }
  }
}

input ConfirmDeliveryInput {
  deliveryId: ID!
  otpCode: String!
  verificationPhotos: [String]
  verificationNotes: String
  gpsCoordinates: JSON  # { latitude: Float, longitude: Float }
}
```

#### Complete Delivery (Shelter)
```graphql
mutation CompleteDelivery($deliveryId: ID!) {
  completeDelivery(deliveryId: $deliveryId) {
    id
    status
    completedAt
  }
}
```

#### Award Reward Points (Admin/System Only)
```graphql
mutation AwardRewardPoints($input: AwardRewardPointsInput!) {
  awardRewardPoints(input: $input) {
    id
    points
    status
    awardedAt
    donorProfile {
      rewardPoints
      totalDonations
    }
  }
}

input AwardRewardPointsInput {
  donorId: ID!
  donationId: ID!
  points: Int!
  reason: String!
}
```

---

## Authorization Rules

| Operation | DONOR | VOLUNTEER | SHELTER | ADMIN |
|-----------|-------|-----------|---------|-------|
| Create Donation | ✓ Own | - | - | ✓ All |
| Read Donation | ✓ Own | ✓ Available | ✓ All | ✓ All |
| Update Donation | ✓ Own (limited) | ✓ Claimed | - | ✓ All |
| Claim Pickup | - | ✓ | - | ✓ |
| Submit Collection | - | ✓ Own | - | ✓ |
| Create Inventory | - | ✓ (from pickup) | ✓ Own | ✓ |
| Read Inventory | ✓ Own donations | ✓ All | ✓ Own | ✓ All |
| Reserve Inventory | - | - | ✓ | ✓ |
| Dispatch Delivery | - | ✓ | ✓ From shelter | ✓ |
| Confirm Delivery | - | - | ✓ To shelter | ✓ |
| Award Rewards | - | - | - | ✓ Only |

---

## S3 Storage Paths

| Entity | Path Pattern | Access |
|--------|-------------|--------|
| Donation Photos | `donations/{donationId}/{filename}` | Donor: RW, Others: R |
| Pickup Photos | `pickups/{pickupId}/{filename}` | Volunteer: RW, Others: R |
| Delivery Photos | `deliveries/{deliveryId}/{filename}` | Volunteer/Shelter: RW, Others: R |
| Profile Photos | `profile/{userId}/{filename}` | Owner: RW, Others: R |

---

## Error Response Format

All mutations return standardized error responses:

```json
{
  "errors": [
    {
      "message": "Human-readable error message",
      "extensions": {
        "code": "ERROR_CODE",
        "statusCode": 400
      }
    }
  ],
  "data": null
}
```

### Common Error Codes

| Code | HTTP Status | Description |
|------|-------------|-------------|
| `VALIDATION_ERROR` | 400 | Invalid input parameters |
| `NOT_FOUND` | 404 | Resource not found |
| `CONFLICT` | 409 | Race condition / insufficient stock / invalid state transition |
| `UNAUTHORIZED` | 401 | Invalid/expired OTP or insufficient permissions |
| `FORBIDDEN` | 403 | User not authorized for this resource |
| `INTERNAL_ERROR` | 500 | Server error |

---

## Idempotency

For operations that may be retried (network issues), clients should include an `idempotencyKey` in mutation variables:

```graphql
mutation ClaimPickup($donationId: ID!, $volunteerId: ID!, $idempotencyKey: String!) {
  claimPickup(
    donationId: $donationId
    volunteerId: $volunteerId
    volunteerName: $volunteerName
    volunteerPhone: $volunteerPhone
    idempotencyKey: $idempotencyKey
  ) { ... }
}
```

The backend will deduplicate requests with the same key within 24 hours.

---

## WebSocket Subscriptions (Real-time)

```graphql
subscription OnDonationCreated {
  onDonationCreated {
    id
    donorName
    category
    quantity
    status
    donorCity
    donorState
  }
}

subscription OnPickupAssigned($volunteerId: ID!) {
  onPickupAssigned(volunteerId: $volunteerId) {
    id
    donationId
    status
    assignedAt
  }
}

subscription OnDeliveryStatusChanged($shelterId: ID!) {
  onDeliveryStatusChanged(shelterId: $shelterId) {
    id
    reservationId
    status
    fromShelterName
    toShelterName
  }
}
```

---

## Frontend Integration Guide

### Amplify Configuration
```typescript
import { Amplify } from 'aws-amplify';
import { generateClient } from 'aws-amplify/api';
import outputs from './amplify_outputs.json';

Amplify.configure(outputs);
const client = generateClient();
```

### Example: Create Donation
```typescript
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
  }
});
```

### Example: Claim Pickup (Volunteer)
```typescript
const result = await client.mutations.claimPickup({
  donationId: "donation-123",
  volunteerId: user.userId,
  volunteerName: user.fullName,
  volunteerPhone: user.phone,
});

if (result.data) {
  const { otpCode, otpExpiresAt } = result.data;
  // Show OTP to volunteer for donor verification
}
```

---

## Deployment

```bash
# Install dependencies
cd backend
npm install

# Generate backend artifacts
npm run amplify:generate

# Deploy to sandbox (development)
npm run amplify:sandbox

# Deploy to production
npm run amplify:deploy
```

### Environment Variables (Auto-generated by Amplify)
- `AWS_REGION`
- `TABLE_NAME` (Donation)
- `PICKUP_TABLE_NAME`
- `INVENTORY_TABLE_NAME`
- `RESERVATION_TABLE_NAME`
- `DELIVERY_TABLE_NAME`
- `REWARD_TABLE_NAME`
- `USER_PROFILE_TABLE_NAME`
- `AUDIT_TABLE_NAME`