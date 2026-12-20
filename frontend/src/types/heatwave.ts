export {
  BackendFunctionGroup,
  UserRole,
  formatStatusLabel,
  getRoleDisplayLabel,
  getStatusTone,
  getStatusToneClass,
} from './backend';

export type {
  AdminInviteCodeRecord,
  DeliveryRecord,
  DeliveryStatus,
  DonationRecord,
  DonationStatus,
  InventoryItemStatus,
  PickupRecord,
  PickupStatus,
  ReservationRecord,
  ReservationStatus,
  RewardRecord,
  RewardStatus,
  ShelterInventoryItem,
  ShelterRecord,
  ShelterVerificationStatus,
  StatusTone,
  UserProfile,
} from './backend';

export type { WorkflowStepId, WorkflowStepSpec } from './workflow';
export { MULTI_STEP_WORKFLOW_SPEC } from './workflow';

import { UserRole } from './backend';

export enum AppScreen {
  Registration = 'registration',
  RoleSelection = 'role-selection',
  Login = 'login',
  Dashboard = 'dashboard',
}

/**
 * Transient registration form payload passed to AuthService.register.
 * Password is never stored in React app state, context, or localStorage.
 */
export interface RegistrationPayload {
  role: UserRole;
  fullName: string;
  email: string;
  phone: string;
  password: string;
  pickupNeighborhood?: string;
  serviceLocation?: string;
  vehicleCapacity?: string;
  organizationName?: string;
  representativeName?: string;
  shelterAddress?: string;
  inviteCode?: string;
}

export interface CreateDonationInput {
  neighborhood: string;
  pickupWindow: string;
  category: string;
  itemCount: number;
  notes: string;
  shelterId: string;
  // Backend-required field not previously in the frontend input:
  condition: string;
  // Auth-derived (donorId = authenticated user's Cognito sub). Provided by the
  // workspace hook from the current session; optional here so existing callers
  // are not forced to pass it directly.
  donorId?: string;
}

export interface PublicImpactMetrics {
  verifiedShelterCount: number | null;
  deliveredItemsCount: number | null;
  openPickupCount: number | null;
}

export const VEHICLE_CAPACITY_OPTIONS = [
  'Compact Car (up to 15 items)',
  'SUV / Hatchback (up to 35 items)',
  'Cargo Van (40+ items)',
] as const;

export const ITEM_CATEGORY_OPTIONS = [
  'Insulated Winter Coats',
  'Wool Blankets & Bedding',
  'Thermal Boots & Socks',
  'Gloves, Scarves & Hats',
  'Mixed Warmth Kits',
] as const;

export const NEIGHBORHOOD_OPTIONS = [
  'Cedar Hills, Sector 4',
  'Northside & Pine Ridge',
  'Riverbend District',
  'Oakwood Commons',
  'Harborview Terrace',
] as const;

export const ROLE_META: Record<
  UserRole,
  {
    label: string;
    shortLabel: string;
    submitLabel: string;
    nameLabel: string;
    icon: string;
    tagline: string;
    description: string;
  }
> = {
  [UserRole.Donor]: {
    label: 'Donor',
    shortLabel: 'Donor',
    submitLabel: 'Create Donor Account',
    nameLabel: 'Full name',
    icon: 'volunteer_activism',
    tagline: 'Share winter coats, blankets & gear',
    description: 'Schedule porch pickups in minutes and follow every coat until it reaches a verified local shelter.',
  },
  [UserRole.Volunteer]: {
    label: 'Volunteer',
    shortLabel: 'Volunteer',
    submitLabel: 'Create Volunteer Account',
    nameLabel: 'Full name',
    icon: 'local_shipping',
    tagline: 'Run neighborhood pickup routes',
    description: 'Claim pickup requests that fit your vehicle capacity and deliver warmth straight to shelter teams.',
  },
  [UserRole.Shelter]: {
    label: 'Shelter',
    shortLabel: 'Shelter',
    submitLabel: 'Register Shelter',
    nameLabel: 'Coordinator full name',
    icon: 'home_work',
    tagline: 'Publish live winter supply needs',
    description: 'Request urgent cold-weather essentials, confirm incoming deliveries, and coordinate with verified couriers.',
  },
  [UserRole.Admin]: {
    label: 'Admin',
    shortLabel: 'Admin',
    submitLabel: 'Request Admin Access',
    nameLabel: 'Administrator name',
    icon: 'shield_person',
    tagline: 'Verify shelters & guide operations',
    description: 'Review pending shelter applications, monitor citywide donation flows, and issue administrator invite codes.',
  },
};
