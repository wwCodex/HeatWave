import { BackendFunctionGroup, UserRole } from './backend';

/**
 * Multi-step backend lifecycle checkpoints required before HeatWave can go live.
 * Used to keep the frontend honest: no single-click shortcut directly marks a
 * donation as delivered.
 */
export type WorkflowStepId =
  | 'pickup_claim'
  | 'pickup_start'
  | 'pickup_arrival'
  | 'pickup_otp_verify'
  | 'collection_inspection'
  | 'inventory_reserve'
  | 'reservation_confirm_or_reject'
  | 'delivery_dispatch'
  | 'delivery_en_route'
  | 'delivery_arrival'
  | 'delivery_otp_confirm'
  | 'delivery_complete';

export interface WorkflowStepSpec {
  id: WorkflowStepId;
  label: string;
  actor: UserRole;
  functionGroup?: BackendFunctionGroup;
  requiresUiInput: boolean;
  missingUiGap?: string;
}

export const MULTI_STEP_WORKFLOW_SPEC: readonly WorkflowStepSpec[] = [
  {
    id: 'pickup_claim',
    label: 'Claim pickup',
    actor: UserRole.Volunteer,
    functionGroup: BackendFunctionGroup.DonationMatching,
    requiresUiInput: false,
  },
  {
    id: 'pickup_start',
    label: 'Start pickup route',
    actor: UserRole.Volunteer,
    requiresUiInput: false,
    missingUiGap: 'Volunteer dashboard needs a Start pickup action distinct from pickup claim.',
  },
  {
    id: 'pickup_arrival',
    label: 'Confirm arrival at donor',
    actor: UserRole.Volunteer,
    requiresUiInput: false,
    missingUiGap: 'Volunteer dashboard needs an Arrived at donor step before OTP verification.',
  },
  {
    id: 'pickup_otp_verify',
    label: 'Verify pickup OTP',
    actor: UserRole.Volunteer,
    requiresUiInput: true,
    missingUiGap: 'No OTP input field exists on VolunteerDashboard (and no OTP display exists on DonorDashboard).',
  },
  {
    id: 'collection_inspection',
    label: 'Inspect collected items',
    actor: UserRole.Volunteer,
    requiresUiInput: true,
    missingUiGap: 'No inspection checklist, collected quantity adjustment, or accept/reject notes form exists.',
  },
  {
    id: 'inventory_reserve',
    label: 'Reserve shelter inventory',
    actor: UserRole.Volunteer,
    functionGroup: BackendFunctionGroup.InventoryReservation,
    requiresUiInput: true,
    missingUiGap: 'No UI exists to request/allocate an inventory reservation against shelter stock.',
  },
  {
    id: 'reservation_confirm_or_reject',
    label: 'Confirm or reject reservation',
    actor: UserRole.Shelter,
    functionGroup: BackendFunctionGroup.InventoryReservation,
    requiresUiInput: true,
    missingUiGap: 'ShelterDashboard has no reservation queue or confirm/reject buttons with rejection reason input.',
  },
  {
    id: 'delivery_dispatch',
    label: 'Dispatch delivery',
    actor: UserRole.Volunteer,
    functionGroup: BackendFunctionGroup.DeliveryConfirmation,
    requiresUiInput: false,
    missingUiGap: 'VolunteerDashboard lacks a Dispatch delivery step after reservation confirmation.',
  },
  {
    id: 'delivery_en_route',
    label: 'Mark en route to shelter',
    actor: UserRole.Volunteer,
    functionGroup: BackendFunctionGroup.DeliveryConfirmation,
    requiresUiInput: false,
    missingUiGap: 'VolunteerDashboard lacks an En route tracking transition.',
  },
  {
    id: 'delivery_arrival',
    label: 'Confirm arrival at shelter',
    actor: UserRole.Volunteer,
    functionGroup: BackendFunctionGroup.DeliveryConfirmation,
    requiresUiInput: false,
    missingUiGap: 'VolunteerDashboard lacks an Arrived at shelter confirmation step.',
  },
  {
    id: 'delivery_otp_confirm',
    label: 'Confirm delivery OTP',
    actor: UserRole.Shelter,
    functionGroup: BackendFunctionGroup.DeliveryConfirmation,
    requiresUiInput: true,
    missingUiGap: 'No delivery OTP input/verification flow exists on VolunteerDashboard or ShelterDashboard.',
  },
  {
    id: 'delivery_complete',
    label: 'Complete delivery & process rewards',
    actor: UserRole.Shelter,
    functionGroup: BackendFunctionGroup.RewardsProcessor,
    requiresUiInput: false,
    missingUiGap: 'No rewards summary view exists on DonorDashboard or VolunteerDashboard.',
  },
];
