import {
  DonationRecord,
  DonationStatus,
  HeatWaveState,
  InviteCode,
  ShelterRecord,
  ShelterVerificationStatus,
  UserAccount,
  UserRole,
} from '../types/heatwave';

const STORAGE_KEY = 'heatwave_app_state_v1';
export const THEME_STORAGE_KEY = 'heatwave_theme';
export const SNOW_STORAGE_KEY = 'heatwave_hide_snow';

const SEED_SHELTERS: ShelterRecord[] = [
  {
    id: 'shelter-northside',
    organizationName: 'Northside Winter Shelter',
    representativeName: 'Elena Rostova',
    address: '920 Pine Ridge Blvd',
    phone: '+1 (555) 480-2214',
    email: 'elena@northsideshelter.org',
    status: ShelterVerificationStatus.Approved,
    submittedAt: '2026-11-12',
    capacityBeds: 85,
    occupiedBeds: 72,
    needs: [
      { id: 'n-1', category: 'Insulated Winter Coats', urgent: true, neededQty: 40, currentQty: 14 },
      { id: 'n-2', category: 'Wool Blankets & Bedding', urgent: true, neededQty: 60, currentQty: 22 },
      { id: 'n-3', category: 'Thermal Boots & Socks', urgent: false, neededQty: 30, currentQty: 21 },
      { id: 'n-4', category: 'Gloves, Scarves & Hats', urgent: false, neededQty: 50, currentQty: 38 },
    ],
  },
  {
    id: 'shelter-riverbend',
    organizationName: 'Riverbend Warming Hub',
    representativeName: 'Marcus Chen',
    address: '412 Riverbend Way',
    phone: '+1 (555) 319-7740',
    email: 'm.chen@riverbendhub.org',
    status: ShelterVerificationStatus.Approved,
    submittedAt: '2026-11-18',
    capacityBeds: 60,
    occupiedBeds: 51,
    needs: [
      { id: 'n-5', category: 'Insulated Winter Coats', urgent: false, neededQty: 25, currentQty: 18 },
      { id: 'n-6', category: 'Wool Blankets & Bedding', urgent: true, neededQty: 45, currentQty: 11 },
      { id: 'n-7', category: 'Thermal Boots & Socks', urgent: true, neededQty: 35, currentQty: 9 },
      { id: 'n-8', category: 'Gloves, Scarves & Hats', urgent: false, neededQty: 40, currentQty: 29 },
    ],
  },
  {
    id: 'shelter-pinecrest',
    organizationName: 'Pine Crest Family Refuge',
    representativeName: 'Hannah Alvarez',
    address: '1504 Oakwood Ave',
    phone: '+1 (555) 602-8831',
    email: 'hannah@pinecrestrefuge.org',
    status: ShelterVerificationStatus.Pending,
    submittedAt: '2026-12-16',
    capacityBeds: 48,
    occupiedBeds: 34,
    needs: [
      { id: 'n-9', category: 'Insulated Winter Coats', urgent: true, neededQty: 30, currentQty: 6 },
      { id: 'n-10', category: 'Wool Blankets & Bedding', urgent: true, neededQty: 40, currentQty: 10 },
      { id: 'n-11', category: 'Mixed Warmth Kits', urgent: false, neededQty: 20, currentQty: 8 },
    ],
  },
];

const SEED_USERS: UserAccount[] = [
  {
    id: 'user-donor-1',
    role: UserRole.Donor,
    fullName: 'Maya Lin',
    email: 'maya.lin@community.org',
    phone: '+1 (555) 234-8910',
    password: 'password123',
    pickupNeighborhood: 'Cedar Hills, Sector 4',
    createdAt: '2026-11-28',
  },
  {
    id: 'user-vol-1',
    role: UserRole.Volunteer,
    fullName: 'Daniel Brooks',
    email: 'daniel.brooks@heatwave.org',
    phone: '+1 (555) 891-4420',
    password: 'password123',
    serviceLocation: 'Northside & Cedar Hills',
    vehicleCapacity: 'SUV / Hatchback (up to 35 items)',
    createdAt: '2026-11-20',
  },
  {
    id: 'user-shelter-1',
    role: UserRole.Shelter,
    fullName: 'Elena Rostova',
    email: 'elena@northsideshelter.org',
    phone: '+1 (555) 480-2214',
    password: 'password123',
    organizationName: 'Northside Winter Shelter',
    representativeName: 'Elena Rostova',
    shelterAddress: '920 Pine Ridge Blvd',
    shelterId: 'shelter-northside',
    createdAt: '2026-11-12',
  },
  {
    id: 'user-admin-1',
    role: UserRole.Admin,
    fullName: 'Priya Nair',
    email: 'admin@heatwave.org',
    phone: '+1 (555) 700-1002',
    password: 'password123',
    inviteCodeUsed: 'HW-ADMIN-2026',
    createdAt: '2026-10-05',
  },
];

const SEED_DONATIONS: DonationRecord[] = [
  {
    id: 'don-101',
    donorId: 'user-donor-1',
    donorName: 'Maya Lin',
    neighborhood: 'Cedar Hills, Sector 4',
    pickupWindow: 'Today, 4:00 PM – 6:00 PM',
    category: 'Insulated Winter Coats',
    itemCount: 8,
    notes: 'Adult L/XL waterproof parkas in two navy totes on the front porch.',
    status: DonationStatus.Scheduled,
    createdAt: '2026-12-18',
    shelterId: 'shelter-northside',
    shelterName: 'Northside Winter Shelter',
  },
  {
    id: 'don-102',
    donorId: 'user-donor-1',
    donorName: 'Maya Lin',
    neighborhood: 'Cedar Hills, Sector 4',
    pickupWindow: 'Tomorrow, 10:00 AM – 12:00 PM',
    category: 'Wool Blankets & Bedding',
    itemCount: 12,
    notes: 'Freshly laundered heavy wool blankets and flannel sheets.',
    status: DonationStatus.Claimed,
    createdAt: '2026-12-17',
    volunteerId: 'user-vol-1',
    volunteerName: 'Daniel Brooks',
    shelterId: 'shelter-riverbend',
    shelterName: 'Riverbend Warming Hub',
  },
  {
    id: 'don-103',
    donorId: 'donor-ext-1',
    donorName: 'Samir Patel',
    neighborhood: 'Oakwood Commons',
    pickupWindow: 'Today, 2:00 PM – 5:00 PM',
    category: 'Thermal Boots & Socks',
    itemCount: 14,
    notes: 'New thermal wool socks and gently worn insulated snow boots.',
    status: DonationStatus.Scheduled,
    createdAt: '2026-12-18',
    shelterId: 'shelter-riverbend',
    shelterName: 'Riverbend Warming Hub',
  },
  {
    id: 'don-104',
    donorId: 'donor-ext-2',
    donorName: 'Claire Bennett',
    neighborhood: 'Northside & Pine Ridge',
    pickupWindow: 'Today, 1:00 PM – 3:00 PM',
    category: 'Mixed Warmth Kits',
    itemCount: 22,
    notes: 'Office drive kits: gloves, beanies, thermal layers, and hand warmers.',
    status: DonationStatus.InTransit,
    createdAt: '2026-12-17',
    volunteerId: 'user-vol-1',
    volunteerName: 'Daniel Brooks',
    shelterId: 'shelter-northside',
    shelterName: 'Northside Winter Shelter',
  },
  {
    id: 'don-105',
    donorId: 'user-donor-1',
    donorName: 'Maya Lin',
    neighborhood: 'Cedar Hills, Sector 4',
    pickupWindow: 'Delivered Dec 14',
    category: 'Gloves, Scarves & Hats',
    itemCount: 18,
    notes: 'Hand-knit wool scarves and fleece-lined gloves.',
    status: DonationStatus.Delivered,
    createdAt: '2026-12-14',
    volunteerId: 'user-vol-1',
    volunteerName: 'Daniel Brooks',
    shelterId: 'shelter-northside',
    shelterName: 'Northside Winter Shelter',
  },
];

const SEED_INVITE_CODES: InviteCode[] = [
  { code: 'HW-ADMIN-2026', createdAt: '2026-10-01', usedBy: 'Priya Nair', active: false },
  { code: 'HW-ADMIN-7421', createdAt: '2026-12-10', active: true },
  { code: 'HW-ADMIN-9084', createdAt: '2026-12-15', active: true },
];

export function createSeedState(): HeatWaveState {
  return {
    users: SEED_USERS,
    shelters: SEED_SHELTERS,
    donations: SEED_DONATIONS,
    inviteCodes: SEED_INVITE_CODES,
    currentUserId: null,
  };
}

export function loadHeatWaveState(): HeatWaveState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedState();
    const parsed = JSON.parse(raw) as Partial<HeatWaveState>;
    if (!parsed.users || !parsed.shelters || !parsed.donations || !parsed.inviteCodes) {
      return createSeedState();
    }
    return {
      users: parsed.users,
      shelters: parsed.shelters,
      donations: parsed.donations,
      inviteCodes: parsed.inviteCodes,
      currentUserId: parsed.currentUserId ?? null,
    };
  } catch {
    return createSeedState();
  }
}

export function saveHeatWaveState(state: HeatWaveState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

export function generateInviteCode(): string {
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `HW-ADMIN-${digits}`;
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export const SUBTLE_SNOW_BG_URL = '/src/assets/images/subtle_snow_bg_1797658136477.jpg';
export const WINTER_SHELTER_HERO_URL = '/src/assets/images/winter_shelter_hero_1797658137122.jpg';
export const WARM_COATS_PACK_URL = '/src/assets/images/warm_coats_pack_1797658137262.jpg';
