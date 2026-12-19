import { useMemo, useState } from 'react';
import { DonationRecord, DonationStatus, UserAccount } from '../../types/heatwave';

interface VolunteerDashboardProps {
  user: UserAccount;
  donations: DonationRecord[];
  onClaimPickup: (donationId: string) => void;
  onAdvanceStatus: (donationId: string, nextStatus: DonationStatus) => void;
}

export function VolunteerDashboard({
  user,
  donations,
  onClaimPickup,
  onAdvanceStatus,
}: VolunteerDashboardProps) {
  const [tab, setTab] = useState<'open' | 'active' | 'completed'>('open');

  const openPickups = useMemo(
    () => donations.filter((d) => d.status === DonationStatus.Scheduled),
    [donations]
  );

  const myActive = useMemo(
    () =>
      donations.filter(
        (d) =>
          (d.status === DonationStatus.Claimed || d.status === DonationStatus.InTransit) &&
          (d.volunteerId === user.id || d.volunteerName === user.fullName)
      ),
    [donations, user]
  );

  const myCompleted = useMemo(
    () =>
      donations.filter(
        (d) =>
          d.status === DonationStatus.Delivered &&
          (d.volunteerId === user.id || d.volunteerName === user.fullName)
      ),
    [donations, user]
  );

  const displayed = tab === 'open' ? openPickups : tab === 'active' ? myActive : myCompleted;

  return (
    <div className="flex flex-col gap-6">
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-surface dark:bg-[#162936] rounded-2xl p-5 border border-outline-variant dark:border-[#2A4354]">
          <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
            Open pickups nearby
          </p>
          <p className="font-headline text-headline-lg text-frost dark:text-[#6EA1C0] tabular-nums mt-1">
            {openPickups.length}
          </p>
        </div>
        <div className="bg-surface dark:bg-[#162936] rounded-2xl p-5 border border-outline-variant dark:border-[#2A4354]">
          <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
            On your active route
          </p>
          <p className="font-headline text-headline-lg text-warning dark:text-[#F6C88A] tabular-nums mt-1">
            {myActive.length}
          </p>
        </div>
        <div className="bg-surface dark:bg-[#162936] rounded-2xl p-5 border border-outline-variant dark:border-[#2A4354]">
          <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
            Completed deliveries
          </p>
          <p className="font-headline text-headline-lg text-success dark:text-[#7CD6A8] tabular-nums mt-1">
            {myCompleted.length}
          </p>
        </div>
      </section>

      <section className="bg-surface dark:bg-[#162936] rounded-2xl border border-outline-variant dark:border-[#2A4354] p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline text-headline-md text-the-gorge dark:text-[#EAF2F7]">
              Courier dispatch
            </h2>
            <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
              {user.serviceLocation || 'All neighborhoods'} ·{' '}
              {user.vehicleCapacity || 'SUV / Hatchback (up to 35 items)'}
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-surface-container-low dark:bg-[#12222D] rounded-lg">
            <button
              type="button"
              onClick={() => setTab('open')}
              className={`px-3 py-1.5 rounded-md font-label text-label-md transition-colors whitespace-nowrap ${
                tab === 'open'
                  ? 'bg-surface dark:bg-[#1A3A4F] text-the-gorge dark:text-[#EAF2F7] shadow-sm'
                  : 'text-on-surface-variant dark:text-[#96B0C2]'
              }`}
            >
              Open ({openPickups.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('active')}
              className={`px-3 py-1.5 rounded-md font-label text-label-md transition-colors whitespace-nowrap ${
                tab === 'active'
                  ? 'bg-surface dark:bg-[#1A3A4F] text-the-gorge dark:text-[#EAF2F7] shadow-sm'
                  : 'text-on-surface-variant dark:text-[#96B0C2]'
              }`}
            >
              My route ({myActive.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('completed')}
              className={`px-3 py-1.5 rounded-md font-label text-label-md transition-colors whitespace-nowrap ${
                tab === 'completed'
                  ? 'bg-surface dark:bg-[#1A3A4F] text-the-gorge dark:text-[#EAF2F7] shadow-sm'
                  : 'text-on-surface-variant dark:text-[#96B0C2]'
              }`}
            >
              Delivered ({myCompleted.length})
            </button>
          </div>
        </div>

        {displayed.length === 0 ? (
          <div className="py-10 text-center text-on-surface-variant dark:text-[#B4C8D6] font-body text-body-md">
            {tab === 'open'
              ? 'All current pickup requests have been claimed.'
              : tab === 'active'
              ? 'Claim an open pickup to add it to your route.'
              : 'Completed deliveries will appear here.'}
          </div>
        ) : (
          <div className="divide-y divide-outline-variant dark:divide-[#2A4354]">
            {displayed.map((don) => (
              <article
                key={don.id}
                className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex flex-col gap-1">
                  <h3 className="font-title text-title-md text-the-gorge dark:text-[#EAF2F7]">
                    {don.category}
                  </h3>
                  <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
                    <span className="tabular-nums">{don.itemCount} items</span>
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    <span>{don.neighborhood}</span>
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    <span>{don.pickupWindow}</span>
                  </p>
                  <p className="font-body text-label-md text-on-surface-variant dark:text-[#96B0C2]">
                    Donor: {don.donorName} → {don.shelterName || 'Verified shelter'}
                  </p>
                  <p className="font-body text-body-md text-on-surface-variant dark:text-[#96B0C2] mt-0.5">
                    {don.notes}
                  </p>
                </div>

                <div className="shrink-0 flex items-center gap-2">
                  {don.status === DonationStatus.Scheduled && (
                    <button
                      type="button"
                      onClick={() => onClaimPickup(don.id)}
                      className="min-h-[42px] px-4 rounded-lg bg-frost text-on-frost font-label text-label-md hover:bg-mountains transition-colors whitespace-nowrap"
                    >
                      Claim pickup
                    </button>
                  )}
                  {don.status === DonationStatus.Claimed && (
                    <button
                      type="button"
                      onClick={() => onAdvanceStatus(don.id, DonationStatus.InTransit)}
                      className="min-h-[42px] px-4 rounded-lg bg-mountains text-white font-label text-label-md hover:bg-frost transition-colors whitespace-nowrap"
                    >
                      Mark picked up
                    </button>
                  )}
                  {don.status === DonationStatus.InTransit && (
                    <button
                      type="button"
                      onClick={() => onAdvanceStatus(don.id, DonationStatus.Delivered)}
                      className="min-h-[42px] px-4 rounded-lg bg-success text-on-success font-label text-label-md hover:opacity-90 transition-opacity whitespace-nowrap"
                    >
                      Confirm delivery
                    </button>
                  )}
                  {don.status === DonationStatus.Delivered && (
                    <span className="font-label text-label-md text-success dark:text-[#7CD6A8]">
                      Delivered
                    </span>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
