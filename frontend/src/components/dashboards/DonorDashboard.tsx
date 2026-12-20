import { FormEvent, useMemo, useState } from 'react';
import { formatShortDate, WARM_COATS_PACK_URL } from '../../data/store';
import {
  CreateDonationInput,
  DonationRecord,
  ITEM_CATEGORY_OPTIONS,
  NEIGHBORHOOD_OPTIONS,
  ShelterRecord,
  UserProfile,
  formatStatusLabel,
  getStatusTone,
  getStatusToneClass,
} from '../../types/heatwave';

interface DonorDashboardProps {
  user: UserProfile | null;
  donations: DonationRecord[];
  shelters: ShelterRecord[];
  isBusy?: boolean;
  onCreateDonation: (input: CreateDonationInput) => Promise<unknown> | void;
  onCancelDonation: (donationId: string) => Promise<unknown> | void;
}

const inputClass =
  'w-full rounded-DEFAULT bg-surface-container-low dark:bg-[#12222D] text-the-gorge dark:text-[#EAF2F7] border border-outline-variant dark:border-[#2A4354] px-gutter-md py-gutter-12 font-body text-body-md focus:border-frost dark:focus:border-[#6EA1C0] focus:ring-2 focus:ring-frost-tint dark:focus:ring-[#1A3A4F] focus:outline-none';

export function DonorDashboard({
  user,
  donations,
  shelters,
  isBusy = false,
  onCreateDonation,
  onCancelDonation,
}: DonorDashboardProps) {
  const approvedShelters = useMemo(
    () => shelters.filter((s) => getStatusTone(s.verificationStatus) === 'success'),
    [shelters]
  );

  const [category, setCategory] = useState<string>(ITEM_CATEGORY_OPTIONS[0]);
  const [itemCount, setItemCount] = useState(6);
  const [condition, setCondition] = useState<string>('Good');
  const [neighborhood, setNeighborhood] = useState<string>(
    user?.pickupNeighborhood || NEIGHBORHOOD_OPTIONS[0]
  );
  const [pickupWindow, setPickupWindow] = useState('Tomorrow, 4:00 PM – 6:00 PM');
  const [shelterId, setShelterId] = useState(approvedShelters[0]?.id || '');
  const [notes, setNotes] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'delivered'>('all');

  const myDonations = useMemo(() => {
    if (!user) return donations;
    return donations.filter((d) => d.donorId === user.id);
  }, [donations, user]);

  const filtered = useMemo(() => {
    if (filter === 'active') {
      return myDonations.filter((d) => {
        const tone = getStatusTone(d.status);
        return tone === 'info' || tone === 'warning';
      });
    }
    if (filter === 'delivered') {
      return myDonations.filter((d) => getStatusTone(d.status) === 'success');
    }
    return myDonations;
  }, [myDonations, filter]);

  const totalItemsDonated = myDonations
    .filter((d) => getStatusTone(d.status) !== 'danger')
    .reduce((sum, d) => sum + d.itemCount, 0);
  const activeCount = myDonations.filter((d) => {
    const tone = getStatusTone(d.status);
    return tone === 'info' || tone === 'warning';
  }).length;
  const deliveredCount = myDonations.filter(
    (d) => getStatusTone(d.status) === 'success'
  ).length;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onCreateDonation({
      neighborhood: neighborhood.trim() || NEIGHBORHOOD_OPTIONS[0],
      pickupWindow: pickupWindow.trim() || 'Tomorrow, 4:00 PM – 6:00 PM',
      category,
      itemCount: Math.max(1, Number(itemCount) || 1),
      condition,
      notes: notes.trim() || 'Clean, folded winter items placed by the front entrance.',
      shelterId,
    });
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-surface dark:bg-[#162936] rounded-2xl p-5 border border-outline-variant dark:border-[#2A4354]">
          <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
            Total items shared
          </p>
          <p className="font-headline text-headline-lg text-the-gorge dark:text-[#EAF2F7] tabular-nums mt-1">
            {totalItemsDonated}
          </p>
        </div>
        <div className="bg-surface dark:bg-[#162936] rounded-2xl p-5 border border-outline-variant dark:border-[#2A4354]">
          <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
            Active pickups
          </p>
          <p className="font-headline text-headline-lg text-frost dark:text-[#6EA1C0] tabular-nums mt-1">
            {activeCount}
          </p>
        </div>
        <div className="bg-surface dark:bg-[#162936] rounded-2xl p-5 border border-outline-variant dark:border-[#2A4354]">
          <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
            Completed deliveries
          </p>
          <p className="font-headline text-headline-lg text-success dark:text-[#7CD6A8] tabular-nums mt-1">
            {deliveredCount}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-6 items-start">
        {/* Schedule Donation Form */}
        <section className="bg-surface dark:bg-[#162936] rounded-2xl border border-outline-variant dark:border-[#2A4354] overflow-hidden">
          <div className="relative h-40 overflow-hidden bg-the-gorge">
            <img
              src={WARM_COATS_PACK_URL}
              alt="Neatly folded winter coats, knit scarves, and blankets ready for pickup"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#0E1B24]/85 via-[#0E1B24]/30 to-transparent"
            />
            <div className="absolute bottom-4 left-5 right-5">
              <h2 className="font-headline text-headline-md text-white">
                Schedule a pickup
              </h2>
              <p className="font-body text-body-md text-white/80">
                A verified volunteer courier claims it directly.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-the-gorge dark:text-[#EAF2F7]">
                Winter item category
              </span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={inputClass}
              >
                {ITEM_CATEGORY_OPTIONS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-the-gorge dark:text-[#EAF2F7]">
                  Item count
                </span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={itemCount}
                  onChange={(e) => setItemCount(Number(e.target.value))}
                  className={`${inputClass} tabular-nums`}
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-the-gorge dark:text-[#EAF2F7]">
                  Destination shelter
                </span>
                <select
                  value={shelterId}
                  onChange={(e) => setShelterId(e.target.value)}
                  className={inputClass}
                >
                  {approvedShelters.length === 0 ? (
                    <option value="">Awaiting backend shelters</option>
                  ) : (
                    approvedShelters.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.organizationName}
                      </option>
                    ))
                  )}
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-the-gorge dark:text-[#EAF2F7]">
                Item condition
              </span>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value)}
                className={inputClass}
              >
                <option value="Good">Good</option>
                <option value="Fair">Fair</option>
                <option value="New">New</option>
              </select>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-the-gorge dark:text-[#EAF2F7]">
                Pickup neighborhood
              </span>
              <input
                type="text"
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                placeholder="Cedar Hills, Sector 4"
                className={inputClass}
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-the-gorge dark:text-[#EAF2F7]">
                Preferred pickup window
              </span>
              <input
                type="text"
                value={pickupWindow}
                onChange={(e) => setPickupWindow(e.target.value)}
                placeholder="Tomorrow, 4:00 PM – 6:00 PM"
                className={inputClass}
              />
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-the-gorge dark:text-[#EAF2F7]">
                Courier notes
              </span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Sizes, bags/totes count, porch access..."
                className={inputClass}
              />
            </label>

            <button
              type="submit"
              disabled={isBusy}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-lg bg-frost text-on-frost font-label text-label-lg hover:bg-mountains transition-colors active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              Request volunteer pickup
            </button>
          </form>
        </section>

        {/* Donation History */}
        <section className="bg-surface dark:bg-[#162936] rounded-2xl border border-outline-variant dark:border-[#2A4354] p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-headline text-headline-md text-the-gorge dark:text-[#EAF2F7]">
              Your donations
            </h2>
            <div className="flex items-center gap-1 p-1 bg-surface-container-low dark:bg-[#12222D] rounded-lg">
              {(['all', 'active', 'delivered'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-3 py-1.5 rounded-md font-label text-label-md capitalize transition-colors ${
                    filter === tab
                      ? 'bg-surface dark:bg-[#1A3A4F] text-the-gorge dark:text-[#EAF2F7] shadow-sm'
                      : 'text-on-surface-variant dark:text-[#96B0C2] hover:text-the-gorge dark:hover:text-[#EAF2F7]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="py-10 text-center text-on-surface-variant dark:text-[#B4C8D6] font-body text-body-md">
              {user
                ? 'No donations in this view yet. Schedule a pickup to get started.'
                : 'Connect the HeatWave backend and sign in to view live donor pickups and reward history.'}
            </div>
          ) : (
            <div className="divide-y divide-outline-variant dark:divide-[#2A4354]">
              {filtered.map((don) => (
                <article key={don.id} className="py-4 first:pt-1 last:pb-1 flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-title text-title-md text-the-gorge dark:text-[#EAF2F7]">
                        {don.category}
                      </h3>
                      <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6] mt-0.5">
                        <span className="tabular-nums">{don.itemCount} items</span>
                        <span aria-hidden="true" className="mx-1.5">·</span>
                        <span>{don.neighborhood}</span>
                        <span aria-hidden="true" className="mx-1.5">·</span>
                        <span>{formatShortDate(don.createdAt)}</span>
                      </p>
                    </div>
                    <span className={`font-label text-label-md shrink-0 ${getStatusToneClass(don.status)}`}>
                      {formatStatusLabel(don.status)}
                    </span>
                  </div>

                  <p className="font-body text-body-md text-on-surface-variant dark:text-[#96B0C2]">
                    {don.notes}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-body-md">
                    <span className="font-body text-label-md text-on-surface-variant dark:text-[#B4C8D6]">
                      {don.matchedShelterName || 'Assigned shelter'} · {don.pickupWindow}
                      {don.assignedVolunteerName ? ` · Courier: ${don.assignedVolunteerName}` : ''}
                    </span>

                    {getStatusTone(don.status) === 'info' && (
                      <button
                        type="button"
                        onClick={() => onCancelDonation(don.id)}
                        className="font-label text-label-md text-error dark:text-[#FFB4AB] hover:underline"
                      >
                        Cancel pickup
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
