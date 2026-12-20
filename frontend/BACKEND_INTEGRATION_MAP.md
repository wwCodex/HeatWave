# HeatWave — Backend Integration Map

Status: **Awaiting AWS Amplify Gen 2 Backend Contract**

This specification maps every frontend service interface currently implemented in `src/services/` to the exact AWS Amplify Gen 2 backend contract details required before live wiring.

Rules observed in this document:
- **Zero invented contracts:** Unknown routes, Lambda operation names, enum literals, request fields, and response fields are marked `PENDING BACKEND CONTRACT`.
- **No mock responses or fake auth:** All unconfigured methods throw `BackendNotConfiguredError` via `src/services/api/client.ts`.
- **No AWS credentials in browser code:** Authenticated calls flow strictly through `ApiClient` using `VITE_HEATWAVE_API_BASE_URL` and an in-memory bearer token provider (`useAuthSession`).

---

## 1. Confirmed Baseline (Only Verified Values)

| Item | Verified Value | Source |
| :--- | :--- | :--- |
| Role enum (`UserRole`) | `DONOR`, `VOLUNTEER`, `SHELTER`, `ADMIN` | User specification |
| Lambda function group 1 | `donation-matching` | User specification |
| Lambda function group 2 | `inventory-reservation` | User specification |
| Lambda function group 3 | `delivery-confirmation` | User specification |
| Lambda function group 4 | `rewards-processor` | User specification |
| Client API base URL env var | `VITE_HEATWAVE_API_BASE_URL` (empty placeholder in `.env.example`) | Frontend config (`src/services/api/config.ts`) |
| Client UI-only `localStorage` keys | `heatwave_theme`, `heatwave_hide_snow` | `src/data/store.ts` / `src/hooks/useUiPreferences.ts` |

### Contract Placeholders Awaiting Backend Source (`src/types/backend.ts`)

| Type / Constant | Current Frontend Type | Required Backend Source |
| :--- | :--- | :--- |
| `DonationStatus` | `string` (extensible) | Exact enum literals from Amplify schema — `PENDING BACKEND CONTRACT` |
| `PickupStatus` | `string` (extensible) | Exact enum literals from Amplify schema — `PENDING BACKEND CONTRACT` |
| `ReservationStatus` | `string` (extensible) | Exact enum literals from Amplify schema — `PENDING BACKEND CONTRACT` |
| `DeliveryStatus` | `string` (extensible) | Exact enum literals from Amplify schema — `PENDING BACKEND CONTRACT` |
| `InventoryItemStatus` | `string` (extensible) | Exact enum literals from Amplify schema — `PENDING BACKEND CONTRACT` |
| `ShelterVerificationStatus` | `string` (extensible; `AdminDashboard.tsx` currently passes provisional `'APPROVED'` / `'DECLINED'` strings on button clicks) | Exact enum literals from Amplify schema — `PENDING BACKEND CONTRACT` |
| `RewardStatus` | `string` (extensible) | Exact enum literals from Amplify schema — `PENDING BACKEND CONTRACT` |
| `HeatWaveApiConfig.functionGroupPaths` | `{}` (empty) | Published HTTPS paths for each of the 4 Lambda function groups — `PENDING BACKEND CONTRACT` |

---

## 2. Central HTTP Client Configuration (`src/services/api/`)

| File | Responsibility | Backend Requirement |
| :--- | :--- | :--- |
| `src/services/api/config.ts` | Reads `VITE_HEATWAVE_API_BASE_URL`, validates `http:`/`https:` scheme, holds `functionGroupPaths` | Deployed HTTPS API base URL & relative paths per function group — `PENDING BACKEND CONTRACT` |
| `src/services/api/client.ts` | Sends JSON HTTP requests, enforces same-origin check, attaches `Authorization: Bearer <token>` from JS memory, wraps `{ operation, payload }` for `invokeFunctionGroup` | Exact request envelope shape, header conventions, CORS policy, and error JSON schema — `PENDING BACKEND CONTRACT` |
| `src/services/api/errors.ts` | Exposes `BackendNotConfiguredError` and `ApiRequestError` | Standard backend error code & message format — `PENDING BACKEND CONTRACT` |

---

## 3. Authentication & Admin Invite Operations (`AuthService`)

Source: `src/services/auth/authService.ts`

### 3.1 `signIn(credentials)`
- **Current frontend input:** `{ email: string; password: string }`
- **Current frontend return:** `Promise<AuthSession>` (`{ profile: UserProfile; accessToken: string | null }`)
- **Backend Lambda group:** None (Cognito / Amplify Auth) — `PENDING BACKEND CONTRACT`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Public (unauthenticated); returns session token held strictly in memory
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (confirm Cognito username format, SRP/Hosted UI vs custom auth flow)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (confirm token type, expiration, refresh handling, linked `UserProfile` lookup)

### 3.2 `register(payload)`
- **Current frontend input:** `RegistrationPayload` (`role`, `fullName`, `email`, `phone`, `password`, optional `pickupNeighborhood`, `serviceLocation`, `vehicleCapacity`, `organizationName`, `representativeName`, `shelterAddress`, `inviteCode`)
- **Current frontend return:** `Promise<{ profile: UserProfile | null; requiresVerification: boolean }>`
- **Backend Lambda group:** `PENDING BACKEND CONTRACT` (confirm whether post-confirmation trigger or explicit API creates `UserProfile`, `Shelter`, and `Volunteer` records)
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Public for `DONOR`/`VOLUNTEER`/`SHELTER`; server-side invite code validation required for `ADMIN` — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (confirm exact `UserProfile`, `Shelter`, `Volunteer`, and admin invite field names)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (confirm whether email/SMS verification step is required before first sign-in)

### 3.3 `signOut()`
- **Current frontend input:** None
- **Current frontend return:** `Promise<void>`
- **Backend Lambda group:** None (Cognito / Amplify Auth) — `PENDING BACKEND CONTRACT`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Authenticated bearer session (global or local revocation) — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT`
- **Expected backend response fields:** `PENDING BACKEND CONTRACT`

### 3.4 `getCurrentSession()`
- **Current frontend input:** None
- **Current frontend return:** `Promise<AuthSession | null>`
- **Backend Lambda group:** None (Amplify Auth / session bootstrap) — `PENDING BACKEND CONTRACT`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Existing valid Cognito / backend session (if cookie or SDK-managed) — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT`
- **Expected backend response fields:** `PENDING BACKEND CONTRACT`

### 3.5 `fetchUserProfile(userId)`
- **Current frontend input:** `userId: string`
- **Current frontend return:** `Promise<UserProfile>`
- **Backend Lambda group:** `PENDING BACKEND CONTRACT`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Authenticated user (`self` or `ADMIN`) — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (confirm whether keyed by Cognito `sub`, `owner`, or `id`)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (confirm exact field names on `UserProfile`, linked `shelterId`, and `volunteerProfileId`)

### 3.6 `listAdminInviteCodes()`
- **Current frontend input:** None
- **Current frontend return:** `Promise<AdminInviteCodeRecord[]>`
- **Backend Lambda group:** `PENDING BACKEND CONTRACT`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** `ADMIN` only — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT`
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (confirm whether invite codes exist in the backend schema at all, and whether plaintext codes or masked records are returned)

### 3.7 `issueAdminInviteCode()`
- **Current frontend input:** None
- **Current frontend return:** `Promise<AdminInviteCodeRecord>`
- **Backend Lambda group:** `PENDING BACKEND CONTRACT`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** `ADMIN` only — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT`
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (code expiration, single-use flag, issuer reference)

---

## 4. Donation Operations (`DonationService`)

Source: `src/services/donations/donationService.ts`  
Function group: `donation-matching`

### 4.1 `listDonations(filters?)`
- **Current frontend input:** `{ donorId?: string; shelterId?: string; volunteerId?: string }`
- **Current frontend return:** `Promise<DonationRecord[]>`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Authenticated (`DONOR`, `VOLUNTEER`, `SHELTER`, or `ADMIN` — confirm row-level visibility rules) — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (filter params, pagination cursor, sort order)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (exact `Donation` model fields, enum status, nested IDs/labels)

### 4.2 `createDonation(input)`
- **Current frontend input:** `CreateDonationInput` (`neighborhood`, `pickupWindow`, `category`, `itemCount`, `notes`, `shelterId`)
- **Current frontend return:** `Promise<DonationRecord>`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** `DONOR` (verify whether donor identity is derived server-side from auth context) — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (confirm item structure, address/geolocation coords, pickup window format, whether `shelterId` is caller-selected or assigned by `donation-matching`)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (created `Donation` ID, initial status enum, donor pickup OTP if generated at creation)

### 4.3 `cancelDonation(donationId)`
- **Current frontend input:** `donationId: string`
- **Current frontend return:** `Promise<DonationRecord>`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Owning `DONOR` or `ADMIN` — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (confirm allowed cancellable statuses, optional cancellation reason)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (updated status enum, side effects on linked pickup/reservation)

### 4.4 `requestDonationMatch(donationId)`
- **Current frontend input:** `donationId: string`
- **Current frontend placeholder operation:** `PENDING_BACKEND_OPERATION_DONATION_MATCH`
- **Function group:** `donation-matching`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (exact operation name and argument interface in `donation-matching` handler)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (matched shelter/volunteer IDs, updated status enum, match score/ranking if applicable)

---

## 5. Pickup Operations (`PickupService`)

Source: `src/services/pickups/pickupService.ts`  
Function group for claim: `donation-matching` (confirm exact group for each transition below)

### 5.1 `listPickups(filters?)`
- **Current frontend input:** `{ donationId?: string; volunteerId?: string }`
- **Current frontend return:** `Promise<PickupRecord[]>`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Authenticated (`VOLUNTEER`, `DONOR`, `SHELTER`, or `ADMIN`) — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT`
- **Expected backend response fields:** `PENDING BACKEND CONTRACT`

### 5.2 `claimPickup(donationId)`
- **Current frontend input:** `donationId: string`
- **Current frontend placeholder operation:** `PENDING_BACKEND_OPERATION_PICKUP_CLAIM`
- **Function group:** `donation-matching` (verify against handler source)
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** `VOLUNTEER` — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (exact operation name, `volunteerId` derivation, concurrency/optimistic lock fields)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (created/updated `Pickup` record and status enum)

### 5.3 `startPickup(pickupId)`
- **Current frontend input:** `pickupId: string`
- **Current frontend return:** `Promise<PickupRecord>`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Assigned `VOLUNTEER` — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (exact transition operation name, optional location/timestamp)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (updated `Pickup` status enum, `startedAt`)

### 5.4 `confirmPickupArrival(pickupId)`
- **Current frontend input:** `pickupId: string`
- **Current frontend return:** `Promise<PickupRecord>`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Assigned `VOLUNTEER` — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (confirm whether GPS coordinates or geofence check is required)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (updated `Pickup` status enum, `arrivedAt`, OTP dispatch metadata if triggered on arrival)

### 5.5 `verifyPickupOtp(input)`
- **Current frontend input:** `VerifyPickupOtpInput` (`{ pickupId: string; otpCode: string }`)
- **Current frontend return:** `Promise<PickupRecord>`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Assigned `VOLUNTEER` — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (exact OTP field name, code length/format, retry limit error semantics)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (updated `Pickup` status enum, `otpVerifiedAt`)

### 5.6 `submitCollectionInspection(input)`
- **Current frontend input:** `SubmitCollectionInspectionInput` (`{ pickupId: string; accepted: boolean; collectedItemCount: number; notes?: string }`)
- **Current frontend return:** `Promise<PickupRecord>`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Assigned `VOLUNTEER` — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (condition checklist schema, photo proof requirement if any, rejection reason enum)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (updated `Pickup` status enum, `inspectedAt`, whether reservation is triggered automatically or requires separate call)

---

## 6. Inventory Operations (`InventoryService`)

Source: `src/services/inventory/inventoryService.ts`

### 6.1 `listShelterInventory(shelterId)`
- **Current frontend input:** `shelterId: string`
- **Current frontend return:** `Promise<ShelterInventoryItem[]>`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Authenticated (`SHELTER`, `ADMIN`, or public/authenticated read for matching) — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT`
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (exact `Inventory` model fields: available vs reserved vs incoming quantities, category enums, status enum)

### 6.2 `updateQuantity(input)`
- **Current frontend input:** `UpdateInventoryQuantityInput` (`{ shelterId: string; inventoryItemId: string; delta: number }`)
- **Current frontend return:** `Promise<ShelterInventoryItem>`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Owning `SHELTER` coordinator or `ADMIN` — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (confirm delta vs absolute quantity semantics and optimistic concurrency/version check)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (updated `Inventory` record)

### 6.3 `setUrgency(input)`
- **Current frontend input:** `ToggleInventoryUrgencyInput` (`{ shelterId: string; inventoryItemId: string; urgent: boolean }`)
- **Current frontend return:** `Promise<ShelterInventoryItem>`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Owning `SHELTER` coordinator or `ADMIN` — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (confirm boolean `urgent` vs priority enum)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (updated `Inventory` record)

---

## 7. Reservation Operations (`ReservationService`)

Source: `src/services/reservations/reservationService.ts`  
Function group: `inventory-reservation`

### 7.1 `listReservations(filters?)`
- **Current frontend input:** `{ shelterId?: string; donationId?: string }`
- **Current frontend return:** `Promise<ReservationRecord[]>`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Authenticated (`SHELTER`, `VOLUNTEER`, `ADMIN`) — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT`
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (exact `Reservation` fields, status enum, expiry timestamp if any)

### 7.2 `reserveInventory(input)`
- **Current frontend input:** `CreateReservationInput` (`{ donationId: string; shelterId: string; inventoryItemId?: string; reservedQty: number }`)
- **Current frontend placeholder operation:** `PENDING_BACKEND_OPERATION_RESERVATION_CREATE`
- **Function group:** `inventory-reservation`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** `PENDING BACKEND CONTRACT` (confirm whether triggered by `VOLUNTEER`, system workflow, or `SHELTER`)
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (exact operation name and argument interface in `inventory-reservation` handler)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (created `Reservation`, reserved quantity lock, status enum, expiration time)

### 7.3 `confirmReservation(reservationId)`
- **Current frontend input:** `reservationId: string`
- **Current frontend placeholder operation:** `PENDING_BACKEND_OPERATION_RESERVATION_CONFIRM`
- **Function group:** `inventory-reservation`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Owning `SHELTER` coordinator (verify exact group auth rule) — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (exact operation name and argument interface)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (updated `Reservation` status enum, `respondedAt`, downstream delivery eligibility)

### 7.4 `rejectReservation(input)`
- **Current frontend input:** `RejectReservationInput` (`{ reservationId: string; reason: string }`)
- **Current frontend placeholder operation:** `PENDING_BACKEND_OPERATION_RESERVATION_REJECT`
- **Function group:** `inventory-reservation`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Owning `SHELTER` coordinator — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (exact operation name, reason string vs enum, inventory release behavior)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (updated `Reservation` status enum, `respondedAt`, `rejectionReason`)

---

## 8. Delivery Operations (`DeliveryService`)

Source: `src/services/deliveries/deliveryService.ts`  
Function group: `delivery-confirmation`

### 8.1 `listDeliveries(filters?)`
- **Current frontend input:** `{ shelterId?: string; volunteerId?: string }`
- **Current frontend return:** `Promise<DeliveryRecord[]>`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Authenticated (`VOLUNTEER`, `SHELTER`, `DONOR`, or `ADMIN` — confirm visibility) — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT`
- **Expected backend response fields:** `PENDING BACKEND CONTRACT`

### 8.2 `dispatchDelivery(input)`
- **Current frontend input:** `DispatchDeliveryInput` (`{ donationId: string; pickupId: string; reservationId: string; shelterId: string }`)
- **Current frontend placeholder operation:** `PENDING_BACKEND_OPERATION_DELIVERY_DISPATCH`
- **Function group:** `delivery-confirmation`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Assigned `VOLUNTEER` (verify prerequisite confirmed reservation check) — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (exact operation name and argument interface in `delivery-confirmation` handler)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (created `Delivery` record and status enum, `dispatchedAt`)

### 8.3 `markEnRoute(deliveryId)`
- **Current frontend input:** `deliveryId: string`
- **Current frontend placeholder operation:** `PENDING_BACKEND_OPERATION_DELIVERY_EN_ROUTE`
- **Function group:** `delivery-confirmation`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Assigned `VOLUNTEER` — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (exact operation name, optional ETA/coordinates)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (updated `Delivery` status enum, `enRouteAt`)

### 8.4 `confirmArrival(deliveryId)`
- **Current frontend input:** `deliveryId: string`
- **Current frontend placeholder operation:** `PENDING_BACKEND_OPERATION_DELIVERY_ARRIVAL`
- **Function group:** `delivery-confirmation`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Assigned `VOLUNTEER` — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (exact operation name, optional geolocation verification)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (updated `Delivery` status enum, `arrivedAt`)

### 8.5 `confirmDeliveryOtp(input)`
- **Current frontend input:** `ConfirmDeliveryOtpInput` (`{ deliveryId: string; otpCode: string }`)
- **Current frontend placeholder operation:** `PENDING_BACKEND_OPERATION_DELIVERY_OTP_CONFIRM`
- **Function group:** `delivery-confirmation`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Confirm actor (`VOLUNTEER` entering shelter's OTP vs `SHELTER` confirming receipt) — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (exact operation name, OTP field name, optional received quantity confirmation)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (updated `Delivery` status enum, `otpConfirmedAt`)

### 8.6 `completeDelivery(deliveryId)`
- **Current frontend input:** `deliveryId: string`
- **Current frontend placeholder operation:** `PENDING_BACKEND_OPERATION_DELIVERY_COMPLETE`
- **Function group:** `delivery-confirmation`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** `PENDING BACKEND CONTRACT` (confirm whether triggered automatically after OTP confirmation or explicitly by `SHELTER` / `VOLUNTEER`)
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (exact operation name and argument interface)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (final `Delivery` status enum, `completedAt`, whether `rewards-processor` runs asynchronously or synchronously)

---

## 9. Reward Operations (`RewardsService`)

Source: `src/services/rewards/rewardsService.ts`  
Function group: `rewards-processor`

### 9.1 `listRewardsForUser(userId)`
- **Current frontend input:** `userId: string`
- **Current frontend return:** `Promise<RewardRecord[]>`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Owning user (`DONOR` / `VOLUNTEER`) or `ADMIN` — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT`
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (exact `Reward` model fields, point/badge schema, status enum, balance summary)

### 9.2 `requestRewardProcessing(referenceId)`
- **Current frontend input:** `referenceId: string`
- **Current frontend placeholder operation:** `PENDING_BACKEND_OPERATION_REWARD_PROCESS`
- **Function group:** `rewards-processor`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Confirm whether callable from frontend or internal server-side event/trigger only — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (exact operation name, idempotency key, donation/delivery reference field)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (awarded `Reward` record and status enum)

---

## 10. Shelter Profile & Verification Operations (`ShelterService`)

Source: `src/services/shelters/shelterService.ts`

### 10.1 `listShelters()`
- **Current frontend input:** None
- **Current frontend return:** `Promise<ShelterRecord[]>`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Confirm role visibility (`ADMIN` sees all; `DONOR`/`VOLUNTEER` see verified only) — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT`
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (exact `Shelter` model fields, `verificationStatus` enum, nested inventory relation)

### 10.2 `getShelterById(shelterId)`
- **Current frontend input:** `shelterId: string`
- **Current frontend return:** `Promise<ShelterRecord>`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Authenticated (`SHELTER` owner, `ADMIN`, or verified shelter lookup) — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT`
- **Expected backend response fields:** `PENDING BACKEND CONTRACT`

### 10.3 `getPublicImpactMetrics()`
- **Current frontend input:** None
- **Current frontend return:** `Promise<PublicImpactMetrics>` (`{ verifiedShelterCount: number | null; deliveredItemsCount: number | null; openPickupCount: number | null }`)
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Public (unauthenticated) read for the Auth/Registration hero counters — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT`
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (confirm whether aggregate endpoint exists or if counters should stay hidden/optional pre-login)

### 10.4 `updateOccupiedBeds(shelterId, delta)`
- **Current frontend input:** `shelterId: string`, `delta: number`
- **Current frontend return:** `Promise<ShelterRecord>`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** Owning `SHELTER` coordinator or `ADMIN` — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (delta vs absolute occupied count, server-side min/max bounds against `capacityBeds`)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (updated `Shelter` record)

### 10.5 `setVerificationStatus(shelterId, status)`
- **Current frontend input:** `shelterId: string`, `status: ShelterVerificationStatus`
- **Current frontend return:** `Promise<ShelterRecord>`
- **API route / method:** `PENDING BACKEND CONTRACT`
- **Auth requirement:** `ADMIN` only — `PENDING BACKEND CONTRACT`
- **Required backend request fields:** `PENDING BACKEND CONTRACT` (exact `ShelterVerificationStatus` enum literal — replace provisional `'APPROVED'` / `'DECLINED'` strings in `AdminDashboard.tsx` once confirmed — and optional review notes)
- **Expected backend response fields:** `PENDING BACKEND CONTRACT` (updated `Shelter` record, reviewer audit metadata)

---

## 11. Backend Source Checklist Needed for Exact Injection

Once provided, every `PENDING BACKEND CONTRACT` entry above can be replaced 1:1 with zero guesswork:

1. `amplify/data/resource.ts` (or equivalent GraphQL/data schema) — exact models, fields, secondary indexes, auth rules, and enum literals.
2. `amplify/auth/resource.ts` — Cognito attributes, sign-in method, groups (`DONOR`, `VOLUNTEER`, `SHELTER`, `ADMIN`), and post-confirmation triggers.
3. Lambda handler source files & request/response TypeScript types for:
   - `donation-matching`
   - `inventory-reservation`
   - `delivery-confirmation`
   - `rewards-processor`
4. Published API endpoint configuration (`amplify_outputs.json` or HTTPS API Gateway / BFF routes and CORS configuration).
5. OTP ownership & display rules (who views pickup OTP, who enters pickup OTP, who views delivery OTP, who enters delivery OTP).
6. Missing UI input gaps tracked in `src/types/workflow.ts` (`MULTI_STEP_WORKFLOW_SPEC`): donor pickup OTP display, volunteer inventory reservation trigger & inspection notes/rejection reason, shelter reservation rejection reason input & delivery OTP display, and Donor/Volunteer rewards summary panel.
