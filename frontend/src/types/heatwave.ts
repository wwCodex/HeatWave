export enum UserRole {
  Donor = 'donor',
  Volunteer = 'volunteer',
  Shelter = 'shelter',
  Admin = 'admin',
}

export enum AppScreen {
  Registration = 'registration',
  RoleSelection = 'role-selection',
  Login = 'login',
  Dashboard = 'dashboard',
}

export enum DonationStatus {
  Scheduled = 'scheduled',
  Claimed = 'claimed',
  InTransit = 'in_transit',
  Delivered = 'delivered',
  Cancelled = 'cancelled',
}

export enum ShelterVerificationStatus {
  Pending = 'pending',
  Approved = 'approved',
  Declined = 'declined',
}

export interface UserAccount {
  id: string;
  role: UserRole;
  fullName: string;
  email: string;
  phone: string;
  password: string;
  createdAt: string;
  // Donor-specific
  pickupNeighborhood?: string;
  // Volunteer-specific
  serviceLocation?: string;
  vehicleCapacity?: string;
  // Shelter-specific
  organizationName?: string;
  representativeName?: string;
  shelterAddress?: string;
  shelterId?: string;
  // Admin-specific
  inviteCodeUsed?: string;
}

export interface ShelterNeed {
  id: string;
  category: string;
  urgent: boolean;
  neededQty: number;
  currentQty: number;
}

export interface ShelterRecord {
  id: string;
  organizationName: string;
  representativeName: string;
  address: string;
  phone: string;
  email: string;
  status: ShelterVerificationStatus;
  submittedAt: string;
  capacityBeds: number;
  occupiedBeds: number;
  needs: ShelterNeed[];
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
  volunteerId?: string;
  volunteerName?: string;
  shelterId?: string;
  shelterName?: string;
}

export interface InviteCode {
  code: string;
  createdAt: string;
  usedBy?: string;
  active: boolean;
}

export interface HeatWaveState {
  users: UserAccount[];
  shelters: ShelterRecord[];
  donations: DonationRecord[];
  inviteCodes: InviteCode[];
  currentUserId: string | null;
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
