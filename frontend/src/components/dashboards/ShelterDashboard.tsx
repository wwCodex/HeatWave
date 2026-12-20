import {
  DonationRecord,
  ReservationRecord,
  ShelterRecord,
  UserProfile,
  formatStatusLabel,
  getStatusTone,
} from '../../types/heatwave';

interface ShelterDashboardProps {
  user: UserProfile | null;
  shelter: ShelterRecord | undefined;
  donations: DonationRecord[];
  reservations: ReservationRecord[];
  isBusy?: boolean;
  onToggleNeedUrgent: (shelterId: string, inventoryItemId: string, urgent: boolean) => Promise<unknown> | void;
  onUpdateNeedQty: (shelterId: string, inventoryItemId: string, delta: number) => Promise<unknown> | void;
  onUpdateBeds: (shelterId: string, delta: number) => Promise<unknown> | void;
  onConfirmReservation: (reservationId: string) => Promise<unknown> | void;
  onRejectReservation: (input: { reservationId: string; reason: string }) => Promise<unknown> | void;
}

export function ShelterDashboard({
  user,
  shelter,
  donations,
  reservations,
  isBusy = false,
  onToggleNeedUrgent,
  onUpdateNeedQty,
  onUpdateBeds,
  onConfirmReservation,
  onRejectReservation,
}: ShelterDashboardProps) {
  if (!shelter) {
    return (
      <section className="bg-surface dark:bg-[#162936] rounded-2xl border border-outline-variant dark:border-[#2A4354] p-8 text-center">
        <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
          {user
            ? `No shelter record is linked to ${user.email}. Register a shelter account to manage supply needs.`
            : 'Connect the HeatWave backend and sign in as a shelter coordinator to manage inventory, bed capacity, and reservation approvals.'}
        </p>
      </section>
    );
  }

  const verificationTone = getStatusTone(shelter.verificationStatus);
  const incoming = donations.filter(
    (d) => d.matchedShelterId === shelter.id && getStatusTone(d.status) !== 'success' && getStatusTone(d.status) !== 'danger'
  );
  const delivered = donations.filter(
    (d) => d.matchedShelterId === shelter.id && getStatusTone(d.status) === 'success'
  );
  const shelterReservations = reservations.filter((r) => r.shelterId === shelter.id);
  const openBeds = Math.max(0, shelter.capacityBeds - shelter.occupiedBeds);

  return (
    <div className="flex flex-col gap-6">
      {verificationTone === 'warning' && (
        <div
          role="status"
          className="rounded-2xl bg-warning-tint dark:bg-[#3A2811] text-warning dark:text-[#F6C88A] p-5 flex items-start gap-3 border border-warning/20"
        >
          <span className="material-symbols-outlined text-[24px] shrink-0" aria-hidden="true">
            hourglass_top
          </span>
          <div>
            <h2 className="font-headline text-title-lg">Pending Admin Approval</h2>
            <p className="font-body text-body-md mt-1">
              {shelter.organizationName} is currently in verification review. Once an Administrator approves your application in the Admin workspace, donors can dispatch deliveries directly here.
            </p>
          </div>
        </div>
      )}

      {verificationTone === 'danger' && (
        <div
          role="status"
          className="rounded-2xl bg-error-tint dark:bg-[#3A1919] text-error dark:text-[#FFB4AB] p-5 flex items-start gap-3 border border-error/20"
        >
          <span className="material-symbols-outlined text-[24px] shrink-0" aria-hidden="true">
            block
          </span>
          <div>
            <h2 className="font-headline text-title-lg">Verification Declined</h2>
            <p className="font-body text-body-md mt-1">
              Please review your shelter address and representative details with an Administrator.
            </p>
          </div>
        </div>
      )}

      {/* Shelter Overview KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-surface dark:bg-[#162936] rounded-2xl p-5 border border-outline-variant dark:border-[#2A4354]">
          <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
            Verification status
          </p>
          <p className="font-headline text-headline-md text-the-gorge dark:text-[#EAF2F7] mt-1">
            {formatStatusLabel(shelter.verificationStatus)}
          </p>
          <p className="font-body text-label-md text-on-surface-variant dark:text-[#96B0C2] mt-1">
            {shelter.address}
          </p>
        </div>

        <div className="bg-surface dark:bg-[#162936] rounded-2xl p-5 border border-outline-variant dark:border-[#2A4354] flex items-start justify-between gap-3">
          <div>
            <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
              Open beds tonight
            </p>
            <p className="font-headline text-headline-lg text-frost dark:text-[#6EA1C0] tabular-nums mt-1">
              {openBeds}
            </p>
            <p className="font-body text-label-md text-on-surface-variant dark:text-[#96B0C2] tabular-nums">
              {shelter.occupiedBeds} / {shelter.capacityBeds} occupied
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onUpdateBeds(shelter.id, 1)}
              aria-label="Increase occupied beds"
              className="w-8 h-8 rounded-lg border border-outline-variant dark:border-[#2A4354] hover:bg-frost-tint dark:hover:bg-[#1A3A4F] flex items-center justify-center disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onUpdateBeds(shelter.id, -1)}
              aria-label="Decrease occupied beds"
              className="w-8 h-8 rounded-lg border border-outline-variant dark:border-[#2A4354] hover:bg-frost-tint dark:hover:bg-[#1A3A4F] flex items-center justify-center disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">remove</span>
            </button>
          </div>
        </div>

        <div className="bg-surface dark:bg-[#162936] rounded-2xl p-5 border border-outline-variant dark:border-[#2A4354]">
          <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
            Incoming / Received
          </p>
          <p className="font-headline text-headline-lg text-success dark:text-[#7CD6A8] tabular-nums mt-1">
            {incoming.length} / {delivered.length}
          </p>
          <p className="font-body text-label-md text-on-surface-variant dark:text-[#96B0C2] mt-1">
            Dispatches linked to your hub
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-6 items-start">
        {/* Live Winter Supply Needs */}
        <section className="bg-surface dark:bg-[#162936] rounded-2xl border border-outline-variant dark:border-[#2A4354] p-5 flex flex-col gap-4">
          <h2 className="font-headline text-headline-md text-the-gorge dark:text-[#EAF2F7]">
            Winter supply needs
          </h2>

          <div className="divide-y divide-outline-variant dark:divide-[#2A4354]">
            {shelter.inventory.map((item) => {
              const pct = Math.min(
                100,
                item.neededQty > 0 ? Math.round((item.currentQty / item.neededQty) * 100) : 0
              );
              return (
                <div key={item.id} className="py-4 first:pt-1 last:pb-1 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-title text-title-md text-the-gorge dark:text-[#EAF2F7]">
                        {item.category}
                      </p>
                      <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6] tabular-nums">
                        {item.currentQty} on hand · {item.neededQty} target
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onToggleNeedUrgent(shelter.id, item.id, !item.urgent)}
                      className={`px-3 py-1.5 rounded-lg font-label text-label-md transition-colors whitespace-nowrap disabled:opacity-60 ${
                        item.urgent
                          ? 'bg-warning-tint dark:bg-[#3A2811] text-warning dark:text-[#F6C88A]'
                          : 'bg-surface-container-low dark:bg-[#12222D] text-on-surface-variant dark:text-[#B4C8D6]'
                      }`}
                    >
                      {item.urgent ? 'Urgent' : 'Standard'}
                    </button>
                  </div>

                  <div className="h-2 w-full rounded-full bg-surface-container dark:bg-[#12222D] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        item.urgent ? 'bg-warning' : 'bg-frost'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onUpdateNeedQty(shelter.id, item.id, -5)}
                      className="px-2.5 py-1 rounded-md border border-outline-variant dark:border-[#2A4354] font-label text-label-md hover:bg-frost-tint dark:hover:bg-[#1A3A4F] disabled:opacity-60"
                    >
                      -5
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onUpdateNeedQty(shelter.id, item.id, 5)}
                      className="px-2.5 py-1 rounded-md border border-outline-variant dark:border-[#2A4354] font-label text-label-md hover:bg-frost-tint dark:hover:bg-[#1A3A4F] disabled:opacity-60"
                    >
                      +5
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Incoming Deliveries & Pending Reservations */}
        <section className="bg-surface dark:bg-[#162936] rounded-2xl border border-outline-variant dark:border-[#2A4354] p-5 flex flex-col gap-4">
          <h2 className="font-headline text-headline-md text-the-gorge dark:text-[#EAF2F7]">
            Incoming deliveries
          </h2>

          {incoming.length === 0 && shelterReservations.length === 0 ? (
            <p className="py-8 text-center font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
              No active deliveries en route right now.
            </p>
          ) : (
            <div className="divide-y divide-outline-variant dark:divide-[#2A4354]">
              {shelterReservations.map((res) => (
                <div key={res.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-title text-title-md text-the-gorge dark:text-[#EAF2F7]">
                      Reservation · {res.reservedQty} items
                    </p>
                    <p className="font-body text-label-md text-on-surface-variant dark:text-[#96B0C2] mt-0.5">
                      {formatStatusLabel(res.status)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onConfirmReservation(res.id)}
                      className="px-3 py-1.5 rounded-lg bg-success text-on-success font-label text-label-md hover:opacity-90 disabled:opacity-60"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        onRejectReservation({
                          reservationId: res.id,
                          reason: 'Capacity unavailable',
                        })
                      }
                      className="px-3 py-1.5 rounded-lg border border-outline-variant dark:border-[#2A4354] text-error dark:text-[#FFB4AB] font-label text-label-md hover:bg-error-tint dark:hover:bg-[#3A1919] disabled:opacity-60"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}

              {incoming.map((don) => (
                <div key={don.id} className="py-3 first:pt-0 last:pb-0">
                  <p className="font-title text-title-md text-the-gorge dark:text-[#EAF2F7]">
                    {don.category}
                  </p>
                  <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6] mt-0.5">
                    <span className="tabular-nums">{don.itemCount} items</span>
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    <span>{don.donorName}</span>
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    <span>{formatStatusLabel(don.status)}</span>
                  </p>
                  <p className="font-body text-label-md text-on-surface-variant dark:text-[#96B0C2] mt-0.5">
                    {don.pickupWindow}
                    {don.assignedVolunteerName
                      ? ` · Courier: ${don.assignedVolunteerName}`
                      : ' · Awaiting courier'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
