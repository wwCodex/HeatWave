# HeatWave Backend

AWS Amplify Gen 2 backend for the HeatWave winter clothing and blanket donation coordination platform.

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
                        AWS Amplify Gen 2                          
├─────────────────────────────────────────────────────────────────┤
  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐            
  │   Auth       │  │   Data       │  │  Storage     │            
  │  (Cognito)   │  │  (AppSync)   │  │    (S3)      │            
  └──────────────┘  └──────────────┘  └──────────────┘            
         │                  │                  │                   
         │                  ▼                  │                   
         │         ┌──────────────┐            │                   
         │         │  Lambda      │            │                   
         │         │  Functions   │            │                   
         │         └──────────────┘            │                   
         │                  │                  │                   
         ▼                  ▼                  ▼                   
  ┌──────────────────────────────────────────────────────────┐   
  │                    DynamoDB Tables                        │   
  └──────────────────────────────────────────────────────────┘   
```

## Data Models

| Model | Purpose | Key Features |
|-------|---------|--------------|
| `UserProfile` | Extended user info + role | Role-based access, shelter/volunteer/donor fields |
| `Donation` | Donated items | Status workflow, photos, pickup details |
| `Pickup` | Volunteer pickup assignments | Atomic claiming, OTP verification, inspection |
| `Inventory` | Shelter stock | Quantity tracking, reservations |
| `InventoryReservation` | Inter-shelter transfers | Atomic reservation, status workflow |
| `Delivery` | Item delivery tracking | OTP confirmation, GPS verification |
| `Reward` | Donor points | Backend-only awarding after verification |
| `AuditEvent` | Immutable audit log | All critical events tracked |

## Lambda Functions

| Function | Operations | Purpose |
|----------|------------|---------|
| `donation-matching` | `claimPickup`, `submitPickupCollection` | Atomic pickup claiming, collection submission |
| `inventory-reservation` | `reserveInventory` | Atomic inventory reservation |
| `delivery-confirmation` | `dispatchDelivery`, `confirmDelivery`, `completeDelivery` | Delivery workflow with OTP |
| `rewards-processor` | `awardRewardPoints`, `checkRewardEligibility` | Secure reward point awarding |

## Prerequisites

- Node.js 20+
- AWS CLI configured with appropriate credentials
- Amplify CLI: `npm install -g @aws-amplify/backend-cli`

## Quick Start

### 1. Install Dependencies
```bash
cd backend
npm install
```

### 2. TypeScript Type Check
```bash
npm run build
```

### 3. Run Tests
```bash
npm test
```

### 4. Deploy to Sandbox (Development)
```bash
npm run amplify:sandbox
```
This creates a personal sandbox environment. The CLI will output an `amplify_outputs.json` file for frontend integration.

### 5. Deploy to Production
```bash
npm run amplify:deploy
```

## Project Structure

```
backend/
├── amplify/
│   ├── backend.ts              # Main backend definition
│   ├── auth/
│   │   └── resource.ts         # Cognito auth configuration
│   ├── data/
│   │   └── resource.ts         # GraphQL schema + custom operations
│   ├── storage/
│   │   └── resource.ts         # S3 storage configuration
│   └── functions/
│       ├── donation-matching/
│       │   ├── resource.ts
│       │   └── handler.ts      # claimPickup, submitPickupCollection
│       ├── inventory-reservation/
│       │   ├── resource.ts
│       │   └── handler.ts      # reserveInventory
│       ├── delivery-confirmation/
│       │   ├── resource.ts
│       │   └── handler.ts      # dispatch/confirm/complete delivery
│       └── rewards-processor/
│           ├── resource.ts
│           └── handler.ts      # awardRewardPoints
├── docs/
│   └── api-contract.md         # Full API documentation
├── tests/
│   ├── donation-matching.test.ts
│   ├── inventory-reservation.test.ts
│   ├── delivery-confirmation.test.ts
│   └── rewards-processor.test.ts
├── package.json
├── tsconfig.json
└── README.md
```

## Key Implementation Details

### Atomic Operations (Race Condition Prevention)

All critical operations use DynamoDB Transactions with Condition Expressions:

**Pickup Claiming** (`donation-matching/handler.ts`):
```typescript
ConditionExpression: "attribute_not_exists(claimedBy) AND (#status = :available OR #status = :pending)"
```

**Inventory Reservation** (`inventory-reservation/handler.ts`):
```typescript
ConditionExpression: "availableQuantity >= :requestedQty"
```

### OTP Verification Flow

1. **Dispatch**: System generates 6-digit OTP, expires in 1 hour
2. **Confirm**: Receiving shelter provides OTP + photos + GPS
3. **Complete**: Final confirmation after verification

### Reward Points Security

- Only `ADMIN` group can call `awardRewardPoints`
- Frontend **cannot** directly award points
- Points awarded only after: donation inspected + pickup inspection complete
- Idempotency: Duplicate awards prevented by checking existing reward record

### Audit Trail

Every critical operation writes to `AuditEvent` table:
- Previous state + new state captured
- User ID, role, timestamp, IP, user agent
- Entity type + ID for traceability

## Frontend Integration

### Amplify Client Setup
```typescript
import { Amplify } from 'aws-amplify';
import { generateClient } from 'aws-amplify/api';
import outputs from './amplify_outputs.json';

Amplify.configure(outputs);
export const client = generateClient();
```

### Example: Create Donation
```typescript
const result = await client.mutations.createDonation({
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

## Environment Variables (Auto-configured by Amplify)

| Variable | Description |
|----------|-------------|
| `AWS_REGION` | AWS region |
| `TABLE_NAME` | Donation table |
| `PICKUP_TABLE_NAME` | Pickup table |
| `INVENTORY_TABLE_NAME` | Inventory table |
| `RESERVATION_TABLE_NAME` | InventoryReservation table |
| `DELIVERY_TABLE_NAME` | Delivery table |
| `REWARD_TABLE_NAME` | Reward table |
| `USER_PROFILE_TABLE_NAME` | UserProfile table |
| `AUDIT_TABLE_NAME` | AuditEvent table |

## Testing

### Run All Tests
```bash
npm test
```

### Run Specific Test File
```bash
npx vitest run tests/donation-matching.test.ts
```

### Watch Mode
```bash
npm run test:watch
```

## API Contract

See [docs/api-contract.md](docs/api-contract.md) for complete GraphQL schema, operations, authorization rules, and error codes.

## Deployment Checklist

- [ ] All tests pass
- [ ] TypeScript compiles without errors
- [ ] Amplify sandbox deployment successful
- [ ] Frontend can connect using generated `amplify_outputs.json`
- [ ] S3 buckets accessible for photo uploads
- [ ] Cognito user groups created (DONOR, VOLUNTEER, SHELTER, ADMIN)
- [ ] Custom domain configured (production)

## Troubleshooting

### "TransactionCanceledException" in tests
This is expected behavior for race condition handling. The functions return 409 with user-friendly messages.

### "AccessDenied" on S3 uploads
Check storage/resource.ts access patterns match your frontend upload paths.

### Cognito group not assigned
Users must be added to groups via Amplify Console or admin API after signup.

## License

MIT - Hackathon project