/**
 * Backend-aligned domain types for HeatWave AWS Amplify Gen 2 integration.
 *
 * IMPORTANT SOURCE-OF-TRUTH NOTE:
 * The AWS Amplify Gen 2 backend source files (e.g. amplify/data/resource.ts and
 * Lambda handlers) were NOT present in the project workspace at refactor time.
 * Only values explicitly confirmed in the refactor specification are encoded as
 * concrete constants below:
 *   - UserRole values: DONOR, VOLUNTEER, SHELTER, ADMIN
 *   - Lambda function groups: donation-matching, inventory-reservation,
 *     delivery-confirmation, rewards-processor
 *
 * Status strings for Donation, Pickup, Reservation, Delivery, Inventory,
 * ShelterVerification, and Reward are typed as extensible string contracts
 * (never guessed enum values) until the actual Amplify schema is provided.
 */

export enum UserRole {
  Donor = 'DONOR',
  Volunteer = 'VOLUNTEER',
  Shelter = 'SHELTER',
  Admin = 'ADMIN',
}

/**
 * Exact Lambda function groups documented for the HeatWave backend.
 */
export enum BackendFunctionGroup {
  DonationMatching = 'donation-matching',
  InventoryReservation = 'inventory-reservation',
  DeliveryConfirmation = 'delivery-confirmation',
  RewardsProcessor = 'rewards-processor',
}

/**
 * Exact Lambda operation names, verified from backend handler source
 * (amplify/functions/<group>/handler.ts). These match the `operation` field sent in
 * each POST request body.
 */
export const DonationMatchingOperation = {
  CreateDonation: 'createDonation',
  ClaimPickup: 'claimPickup',
  StartPickup: 'startPickup',
  ArrivePickup: 'arrivePickup',
  VerifyPickupOTP: 'verifyPickupOTP',
  SubmitPickupCollection: 'submitPickupCollection',
} as const;

export const InventoryReservationOperation = {
  ReserveInventory: 'reserveInventory',
  ConfirmReservation: 'confirmReservation',
  RejectReservation: 'rejectReservation',
} as const;

export const DeliveryConfirmationOperation = {
  DispatchDelivery: 'dispatchDelivery',
  MarkEnRoute: 'markEnRoute',
  MarkArrived: 'markArrived',
  ConfirmDelivery: 'confirmDelivery',
  CompleteDelivery: 'completeDelivery',
} as const;

export const RewardsProcessorOperation = {
  AwardRewardPoints: 'awardRewardPoints',
  CheckRewardEligibility: 'checkRewardEligibility',
} as const;

/**
 * Exact status enum values from the Amplify Gen 2 schema (amplify/data/resource.ts).
 * Replaces the previous extensible string contracts now that the backend
 * contract has been verified.
 */
export type DonationStatus =
  | 'PENDING'
  | 'AVAILABLE'
  | 'CLAIMED'
  | 'PICKED_UP'
  | 'INSPECTED'
  | 'IN_INVENTORY'
  | 'RESERVED'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED';

export type PickupStatus =
  | 'ASSIGNED'
  | 'EN_ROUTE'
  | 'ARRIVED'
  | 'COLLECTED'
  | 'INSPECTION_COMPLETE'
  | 'CANCELLED';

export type ReservationStatus =
  | 'REQUESTED'
  | 'CONFIRMED'
  | 'DISPATCHED'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REJECTED';

export type DeliveryStatus =
  | 'DISPATCHED'
  | 'EN_ROUTE'
  | 'ARRIVED'
  | 'VERIFIED'
  | 'COMPLETED'
  | 'CANCELLED';

export type RewardStatus = 'PENDING' | 'AWARDED' | 'REVOKED';

export type InventoryItemStatus = string;
export type ShelterVerificationStatus = string;

/**
 * Authenticated profile shape returned by the backend UserProfile model.
 * Never includes passwords, hashes, or raw auth tokens.
 */
export interface UserProfile {
  id: string;
  role: UserRole;
  fullName: string;
  email: string;
  phone: string;
  createdAt: string;
  updatedAt?: string;
  // Donor-specific fields (verify exact field names against UserProfile schema)
  pickupNeighborhood?: string;
  // Volunteer-specific fields (verify exact field names against Volunteer/UserProfile schema)
  serviceLocation?: string;
  vehicleCapacity?: string;
  volunteerProfileId?: string;
  // Shelter-specific fields (verify exact field names against Shelter/UserProfile schema)
  organizationName?: string;
  representativeName?: string;
  shelterAddress?: string;
  shelterId?: string;
}

export interface ShelterInventoryItem {
  id: string;
  shelterId: string;
  category: string;
  urgent: boolean;
  neededQty: number;
  currentQty: number;
  reservedQty?: number;
  status?: InventoryItemStatus;
  updatedAt?: string;
}

export interface ShelterRecord {
  id: string;
  organizationName: string;
  representativeName: string;
  address: string;
  phone: string;
  email: string;
  verificationStatus: ShelterVerificationStatus;
  submittedAt: string;
  capacityBeds: number;
  occupiedBeds: number;
  inventory: ShelterInventoryItem[];
}

export interface DonationRecord {
  id: string;
  donorId: string;
  donorName: string;
  neighborhood: string;
  pickupWindow: string;
  category: string;
  itemCount: number;
  notes: string;
  status: DonationStatus;
  createdAt: string;
  updatedAt?: string;
  matchedShelterId?: string;
  matchedShelterName?: string;
  activePickupId?: string;
  activeReservationId?: string;
  activeDeliveryId?: string;
  assignedVolunteerId?: string;
  assignedVolunteerName?: string;
}

export interface PickupRecord {
  id: string;
  donationId: string;
  volunteerId: string;
  volunteerName?: string;
  status: PickupStatus;
  claimedAt?: string;
  startedAt?: string;
  arrivedAt?: string;
  otpVerifiedAt?: string;
  inspectedAt?: string;
  inspectionAccepted?: boolean;
  inspectionNotes?: string;
  collectedItemCount?: number;
}

export interface ReservationRecord {
  id: string;
  donationId: string;
  shelterId: string;
  inventoryItemId?: string;
  reservedQty: number;
  status: ReservationStatus;
  createdAt: string;
  respondedAt?: string;
  rejectionReason?: string;
}

export interface DeliveryRecord {
  id: string;
  donationId: string;
  pickupId?: string;
  reservationId?: string;
  shelterId: string;
  volunteerId: string;
  status: DeliveryStatus;
  dispatchedAt?: string;
  enRouteAt?: string;
  arrivedAt?: string;
  otpConfirmedAt?: string;
  completedAt?: string;
}

export interface RewardRecord {
  id: string;
  userId: string;
  role: UserRole;
  points: number;
  reason: string;
  status: RewardStatus;
  referenceId?: string;
  createdAt: string;
}

export interface AdminInviteCodeRecord {
  code: string;
  createdAt: string;
  usedBy?: string;
  active: boolean;
}

/**
 * Formats an arbitrary backend status string into a clean human-readable label.
 * Explicit display overrides should be added once exact Amplify enum members
 * are verified from schema.ts.
 */
export function formatStatusLabel(status: string | undefined | null): string {
  if (!status) return 'Pending';
  const normalized = status.trim().replace(/[_-]+/g, ' ').toLowerCase();
  if (!normalized) return 'Pending';
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

/**
 * Semantic tone helper for status text coloring without coupling presentation
 * components to guessed backend enum literals.
 */
export type StatusTone = 'neutral' | 'info' | 'warning' | 'success' | 'danger';

export function getStatusTone(status: string | undefined | null): StatusTone {
  if (!status) return 'neutral';
  const upper = status.toUpperCase();
  if (
    upper.includes('COMPLET') ||
    upper.includes('DELIVER') ||
    upper.includes('APPROV') ||
    upper.includes('CONFIRM') ||
    upper.includes('VERIF') ||
    upper.includes('AWARD')
  ) {
    return 'success';
  }
  if (
    upper.includes('CANCEL') ||
    upper.includes('DECLIN') ||
    upper.includes('REJECT') ||
    upper.includes('FAIL') ||
    upper.includes('EXPIR')
  ) {
    return 'danger';
  }
  if (
    upper.includes('PEND') ||
    upper.includes('CLAIM') ||
    upper.includes('HOLD') ||
    upper.includes('RESERV') ||
    upper.includes('INSPECT')
  ) {
    return 'warning';
  }
  if (
    upper.includes('SCHED') ||
    upper.includes('MATCH') ||
    upper.includes('TRANSIT') ||
    upper.includes('ROUTE') ||
    upper.includes('DISPATCH') ||
    upper.includes('START') ||
    upper.includes('ARRIV')
  ) {
    return 'info';
  }
  return 'neutral';
}

export function getStatusToneClass(status: string | undefined | null): string {
  switch (getStatusTone(status)) {
    case 'success':
      return 'text-success dark:text-[#7CD6A8]';
    case 'danger':
      return 'text-error dark:text-[#FFB4AB]';
    case 'warning':
      return 'text-warning dark:text-[#F6C88A]';
    case 'info':
      return 'text-frost dark:text-[#8EC3E3]';
    default:
      return 'text-on-surface-variant dark:text-[#B4C8D6]';
  }
}

export function getRoleDisplayLabel(role: UserRole): string {
  switch (role) {
    case UserRole.Donor:
      return 'Donor';
    case UserRole.Volunteer:
      return 'Volunteer';
    case UserRole.Shelter:
      return 'Shelter';
    case UserRole.Admin:
      return 'Admin';
  }
}
