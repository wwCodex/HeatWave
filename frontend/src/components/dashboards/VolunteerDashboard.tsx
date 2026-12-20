import { useMemo, useState } from 'react';
import {
  DeliveryRecord,
  DonationRecord,
  PickupRecord,
  UserProfile,
  formatStatusLabel,
  getStatusTone,
} from '../../types/heatwave';

interface VolunteerDashboardProps {
  user: UserProfile | null;
  donations: DonationRecord[];
  pickups: PickupRecord[];
  deliveries: DeliveryRecord[];
  isBusy?: boolean;
  onClaimPickup: (donationId: string) => Promise<unknown> | void;
  onStartPickup: (pickupId: string) => Promise<unknown> | void;
  onConfirmPickupArrival: (pickupId: string) => Promise<unknown> | void;
  onVerifyPickupOtp: (input: { pickupId: string; otpCode: string }) => Promise<unknown> | void;
  onSubmitCollectionInspection: (input: {
    pickupId: string;
    accepted: boolean;
    collectedItemCount: number;
    notes?: string;
  }) => Promise<unknown> | void;
  onDispatchDelivery: (input: {
    donationId: string;
    pickupId: string;
    reservationId: string;
    shelterId: string;
  }) => Promise<unknown> | void;
  onMarkDeliveryEnRoute: (deliveryId: string) => Promise<unknown> | void;
  onConfirmDeliveryArrival: (deliveryId: string) => Promise<unknown> | void;
  onConfirmDeliveryOtp: (input: { deliveryId: string; otpCode: string }) => Promise<unknown> | void;
  onCompleteDelivery: (deliveryId: string) => Promise<unknown> | void;
}

/**
 * Volunteer courier workspace preserving the approved layout.
 * Direct single-click "Mark delivered" shortcuts have been removed in favor of
 * explicit multi-step pickup and delivery lifecycle callbacks.
 */
export function VolunteerDashboard({
  user,
  donations,
  pickups,
  deliveries,
  isBusy = false,
  onClaimPickup,
  onStartPickup,
  onConfirmPickupArrival,
  onVerifyPickupOtp,
  onSubmitCollectionInspection,
  onDispatchDelivery,
  onMarkDeliveryEnRoute,
  onConfirmDeliveryArrival,
  onConfirmDeliveryOtp,
  onCompleteDelivery,
}: VolunteerDashboardProps) {
  const [tab, setTab] = useState<'open' | 'active' | 'completed'>('open');
  const [otpDrafts, setOtpDrafts] = useState<Record<string, string>>({});
  const [inspectionQtyDrafts, setInspectionQtyDrafts] = useState<Record<string, number>>({});

  const openDonations = useMemo(
    () => donations.filter((d) => !d.activePickupId && getStatusTone(d.status) === 'info'),
    [donations]
  );

  const myActiveDonations = useMemo(() => {
    if (!user) return [];
    return donations.filter(
      (d) =>
        d.assignedVolunteerId === user.id &&
        getStatusTone(d.status) !== 'success' &&
        getStatusTone(d.status) !== 'danger'
    );
  }, [donations, user]);

  const myCompletedDonations = useMemo(() => {
    if (!user) return [];
    return donations.filter(
      (d) => d.assignedVolunteerId === user.id && getStatusTone(d.status) === 'success'
    );
  }, [donations, user]);

  const pickupByDonationId = useMemo(() => {
    const map = new Map<string, PickupRecord>();
    for (const p of pickups) {
      map.set(p.donationId, p);
    }
    return map;
  }, [pickups]);

  const deliveryByDonationId = useMemo(() => {
    const map = new Map<string, DeliveryRecord>();
    for (const del of deliveries) {
      map.set(del.donationId, del);
    }
    return map;
  }, [deliveries]);

  const displayed =
    tab === 'open'
      ? openDonations
      : tab === 'active'
      ? myActiveDonations
      : myCompletedDonations;

  return (
    <div className="flex flex-col gap-6">
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-surface dark:bg-[#162936] rounded-2xl p-5 border border-outline-variant dark:border-[#2A4354]">
          <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
            Open pickups nearby
          </p>
          <p className="font-headline text-headline-lg text-frost dark:text-[#6EA1C0] tabular-nums mt-1">
            {openDonations.length}
          </p>
        </div>
        <div className="bg-surface dark:bg-[#162936] rounded-2xl p-5 border border-outline-variant dark:border-[#2A4354]">
          <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
            On your active route
          </p>
          <p className="font-headline text-headline-lg text-warning dark:text-[#F6C88A] tabular-nums mt-1">
            {myActiveDonations.length}
          </p>
        </div>
        <div className="bg-surface dark:bg-[#162936] rounded-2xl p-5 border border-outline-variant dark:border-[#2A4354]">
          <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
            Completed deliveries
          </p>
          <p className="font-headline text-headline-lg text-success dark:text-[#7CD6A8] tabular-nums mt-1">
            {myCompletedDonations.length}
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
              {user?.serviceLocation || 'Service area from profile'} ·{' '}
              {user?.vehicleCapacity || 'Vehicle capacity from profile'}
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
              Open ({openDonations.length})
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
              My route ({myActiveDonations.length})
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
              Delivered ({myCompletedDonations.length})
            </button>
          </div>
        </div>

        {displayed.length === 0 ? (
          <div className="py-10 text-center text-on-surface-variant dark:text-[#B4C8D6] font-body text-body-md">
            {!user
              ? 'Connect the HeatWave backend and sign in as a volunteer to load matched pickups and multi-step OTP/inspection routes.'
              : tab === 'open'
              ? 'No open pickup requests are currently available.'
              : tab === 'active'
              ? 'Claim an open pickup to start the verified pickup and delivery workflow.'
              : 'Completed deliveries will appear here.'}
          </div>
        ) : (
          <div className="divide-y divide-outline-variant dark:divide-[#2A4354]">
            {displayed.map((don) => {
              const pickup = pickupByDonationId.get(don.id);
              const delivery = deliveryByDonationId.get(don.id);
              const otpValue = otpDrafts[don.id] || '';
              const inspectedQty = inspectionQtyDrafts[don.id] ?? don.itemCount;

              return (
                <article
                  key={don.id}
                  className="py-4 first:pt-1 last:pb-1 flex flex-col gap-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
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
                        Donor: {don.donorName} → {don.matchedShelterName || 'Verified shelter'} ·{' '}
                        {formatStatusLabel(don.status)}
                      </p>
                      <p className="font-body text-body-md text-on-surface-variant dark:text-[#96B0C2] mt-0.5">
                        {don.notes}
                      </p>
                    </div>

                    <div className="shrink-0 flex flex-wrap items-center gap-2">
                      {tab === 'open' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onClaimPickup(don.id)}
                          className="min-h-[42px] px-4 rounded-lg bg-frost text-on-frost font-label text-label-md hover:bg-mountains transition-colors whitespace-nowrap disabled:opacity-60"
                        >
                          Claim pickup
                        </button>
                      )}

                      {tab === 'active' && pickup && !pickup.startedAt && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onStartPickup(pickup.id)}
                          className="min-h-[42px] px-4 rounded-lg bg-mountains text-white font-label text-label-md hover:bg-frost transition-colors whitespace-nowrap disabled:opacity-60"
                        >
                          Start pickup
                        </button>
                      )}

                      {tab === 'active' && pickup?.startedAt && !pickup.arrivedAt && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onConfirmPickupArrival(pickup.id)}
                          className="min-h-[42px] px-4 rounded-lg bg-mountains text-white font-label text-label-md hover:bg-frost transition-colors whitespace-nowrap disabled:opacity-60"
                        >
                          Mark arrived
                        </button>
                      )}

                      {tab === 'active' &&
                        pickup?.inspectedAt &&
                        !delivery &&
                        don.activeReservationId &&
                        don.matchedShelterId && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              onDispatchDelivery({
                                donationId: don.id,
                                pickupId: pickup.id,
                                reservationId: don.activeReservationId!,
                                shelterId: don.matchedShelterId!,
                              })
                            }
                            className="min-h-[42px] px-4 rounded-lg bg-frost text-on-frost font-label text-label-md hover:bg-mountains transition-colors whitespace-nowrap disabled:opacity-60"
                          >
                            Dispatch delivery
                          </button>
                        )}

                      {tab === 'active' && delivery && !delivery.enRouteAt && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onMarkDeliveryEnRoute(delivery.id)}
                          className="min-h-[42px] px-4 rounded-lg bg-mountains text-white font-label text-label-md hover:bg-frost transition-colors whitespace-nowrap disabled:opacity-60"
                        >
                          Mark en route
                        </button>
                      )}

                      {tab === 'active' && delivery?.enRouteAt && !delivery.arrivedAt && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onConfirmDeliveryArrival(delivery.id)}
                          className="min-h-[42px] px-4 rounded-lg bg-mountains text-white font-label text-label-md hover:bg-frost transition-colors whitespace-nowrap disabled:opacity-60"
                        >
                          Confirm shelter arrival
                        </button>
                      )}

                      {tab === 'active' && delivery?.otpConfirmedAt && !delivery.completedAt && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onCompleteDelivery(delivery.id)}
                          className="min-h-[42px] px-4 rounded-lg bg-success text-on-success font-label text-label-md hover:opacity-90 transition-opacity whitespace-nowrap disabled:opacity-60"
                        >
                          Complete delivery
                        </button>
                      )}

                      {tab === 'completed' && (
                        <span className="font-label text-label-md text-success dark:text-[#7CD6A8]">
                          {formatStatusLabel(don.status)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Multi-step OTP & inspection controls rendered when active backend step requires input */}
                  {tab === 'active' && pickup?.arrivedAt && !pickup.otpVerifiedAt && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline-variant/60 dark:border-[#2A4354]/60">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={otpValue}
                        onChange={(e) =>
                          setOtpDrafts((prev) => ({ ...prev, [don.id]: e.target.value }))
                        }
                        placeholder="Enter pickup OTP"
                        className="w-44 rounded-lg bg-surface-container-low dark:bg-[#12222D] text-the-gorge dark:text-[#EAF2F7] border border-outline-variant dark:border-[#2A4354] px-3 py-2 font-mono text-body-md"
                      />
                      <button
                        type="button"
                        disabled={isBusy || !otpValue.trim()}
                        onClick={() =>
                          onVerifyPickupOtp({ pickupId: pickup.id, otpCode: otpValue.trim() })
                        }
                        className="min-h-[40px] px-3.5 rounded-lg bg-frost text-on-frost font-label text-label-md hover:bg-mountains disabled:opacity-60"
                      >
                        Verify pickup OTP
                      </button>
                    </div>
                  )}

                  {tab === 'active' && pickup?.otpVerifiedAt && !pickup.inspectedAt && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline-variant/60 dark:border-[#2A4354]/60">
                      <input
                        type="number"
                        min={0}
                        value={inspectedQty}
                        onChange={(e) =>
                          setInspectionQtyDrafts((prev) => ({
                            ...prev,
                            [don.id]: Number(e.target.value),
                          }))
                        }
                        className="w-24 rounded-lg bg-surface-container-low dark:bg-[#12222D] text-the-gorge dark:text-[#EAF2F7] border border-outline-variant dark:border-[#2A4354] px-3 py-2 font-body text-body-md tabular-nums"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          onSubmitCollectionInspection({
                            pickupId: pickup.id,
                            accepted: true,
                            collectedItemCount: Math.max(0, inspectedQty),
                          })
                        }
                        className="min-h-[40px] px-3.5 rounded-lg bg-success text-on-success font-label text-label-md hover:opacity-90 disabled:opacity-60"
                      >
                        Accept collection
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          onSubmitCollectionInspection({
                            pickupId: pickup.id,
                            accepted: false,
                            collectedItemCount: 0,
                          })
                        }
                        className="min-h-[40px] px-3.5 rounded-lg border border-outline-variant dark:border-[#2A4354] text-error dark:text-[#FFB4AB] font-label text-label-md hover:bg-error-tint dark:hover:bg-[#3A1919] disabled:opacity-60"
                      >
                        Reject collection
                      </button>
                    </div>
                  )}

                  {tab === 'active' && delivery?.arrivedAt && !delivery.otpConfirmedAt && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-outline-variant/60 dark:border-[#2A4354]/60">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={otpValue}
                        onChange={(e) =>
                          setOtpDrafts((prev) => ({ ...prev, [don.id]: e.target.value }))
                        }
                        placeholder="Enter delivery OTP"
                        className="w-44 rounded-lg bg-surface-container-low dark:bg-[#12222D] text-the-gorge dark:text-[#EAF2F7] border border-outline-variant dark:border-[#2A4354] px-3 py-2 font-mono text-body-md"
                      />
                      <button
                        type="button"
                        disabled={isBusy || !otpValue.trim()}
                        onClick={() =>
                          onConfirmDeliveryOtp({ deliveryId: delivery.id, otpCode: otpValue.trim() })
                        }
                        className="min-h-[40px] px-3.5 rounded-lg bg-success text-on-success font-label text-label-md hover:opacity-90 disabled:opacity-60"
                      >
                        Confirm delivery OTP
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
