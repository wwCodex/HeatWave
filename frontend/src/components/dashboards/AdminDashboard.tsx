import { useState } from 'react';
import { formatShortDate } from '../../data/store';
import {
  DonationRecord,
  InviteCode,
  ShelterRecord,
  ShelterVerificationStatus,
} from '../../types/heatwave';

interface AdminDashboardProps {
  shelters: ShelterRecord[];
  donations: DonationRecord[];
  inviteCodes: InviteCode[];
  onSetShelterStatus: (shelterId: string, status: ShelterVerificationStatus) => void;
  onGenerateInviteCode: () => void;
}

export function AdminDashboard({
  shelters,
  donations,
  inviteCodes,
  onSetShelterStatus,
  onGenerateInviteCode,
}: AdminDashboardProps) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const pendingShelters = shelters.filter(
    (s) => s.status === ShelterVerificationStatus.Pending
  );
  const approvedShelters = shelters.filter(
    (s) => s.status === ShelterVerificationStatus.Approved
  );

  const handleCopy = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode(null), 2000);
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-surface dark:bg-[#162936] rounded-2xl p-5 border border-outline-variant dark:border-[#2A4354]">
          <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
            Pending verifications
          </p>
          <p className="font-headline text-headline-lg text-warning dark:text-[#F6C88A] tabular-nums mt-1">
            {pendingShelters.length}
          </p>
        </div>
        <div className="bg-surface dark:bg-[#162936] rounded-2xl p-5 border border-outline-variant dark:border-[#2A4354]">
          <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
            Approved shelters
          </p>
          <p className="font-headline text-headline-lg text-success dark:text-[#7CD6A8] tabular-nums mt-1">
            {approvedShelters.length}
          </p>
        </div>
        <div className="bg-surface dark:bg-[#162936] rounded-2xl p-5 border border-outline-variant dark:border-[#2A4354]">
          <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
            Tracked dispatches
          </p>
          <p className="font-headline text-headline-lg text-frost dark:text-[#6EA1C0] tabular-nums mt-1">
            {donations.length}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.9fr)] gap-6 items-start">
        {/* Shelter Verification Queue */}
        <section className="bg-surface dark:bg-[#162936] rounded-2xl border border-outline-variant dark:border-[#2A4354] p-5 flex flex-col gap-4">
          <h2 className="font-headline text-headline-md text-the-gorge dark:text-[#EAF2F7]">
            Shelter verification directory
          </h2>

          <div className="divide-y divide-outline-variant dark:divide-[#2A4354]">
            {shelters.map((s) => (
              <article
                key={s.id}
                className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <h3 className="font-title text-title-md text-the-gorge dark:text-[#EAF2F7]">
                    {s.organizationName}
                  </h3>
                  <p className="font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6] mt-0.5">
                    <span>{s.representativeName}</span>
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    <span>{s.address}</span>
                  </p>
                  <p className="font-body text-label-md text-on-surface-variant dark:text-[#96B0C2] mt-0.5">
                    {s.email} · Submitted {formatShortDate(s.submittedAt)} · Status:{' '}
                    <span
                      className={`font-semibold capitalize ${
                        s.status === ShelterVerificationStatus.Approved
                          ? 'text-success dark:text-[#7CD6A8]'
                          : s.status === ShelterVerificationStatus.Pending
                          ? 'text-warning dark:text-[#F6C88A]'
                          : 'text-error dark:text-[#FFB4AB]'
                      }`}
                    >
                      {s.status}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {s.status !== ShelterVerificationStatus.Approved && (
                    <button
                      type="button"
                      onClick={() =>
                        onSetShelterStatus(s.id, ShelterVerificationStatus.Approved)
                      }
                      className="min-h-[38px] px-3.5 rounded-lg bg-success text-on-success font-label text-label-md hover:opacity-90 transition-opacity"
                    >
                      Approve
                    </button>
                  )}
                  {s.status === ShelterVerificationStatus.Pending && (
                    <button
                      type="button"
                      onClick={() =>
                        onSetShelterStatus(s.id, ShelterVerificationStatus.Declined)
                      }
                      className="min-h-[38px] px-3.5 rounded-lg border border-outline-variant dark:border-[#2A4354] text-error dark:text-[#FFB4AB] font-label text-label-md hover:bg-error-tint dark:hover:bg-[#3A1919] transition-colors"
                    >
                      Decline
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Admin Invite Codes */}
        <section className="bg-surface dark:bg-[#162936] rounded-2xl border border-outline-variant dark:border-[#2A4354] p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-headline-md text-the-gorge dark:text-[#EAF2F7]">
              Invite codes
            </h2>
            <button
              type="button"
              onClick={onGenerateInviteCode}
              className="px-3.5 py-2 rounded-lg bg-frost text-on-frost font-label text-label-md hover:bg-mountains transition-colors whitespace-nowrap"
            >
              Generate code
            </button>
          </div>

          <div className="divide-y divide-outline-variant dark:divide-[#2A4354]">
            {inviteCodes.map((ic) => (
              <div
                key={ic.code}
                className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
              >
                <div>
                  <p className="font-mono text-body-md font-semibold text-the-gorge dark:text-[#EAF2F7]">
                    {ic.code}
                  </p>
                  <p className="font-body text-label-sm text-on-surface-variant dark:text-[#96B0C2]">
                    {ic.active
                      ? `Active · Issued ${formatShortDate(ic.createdAt)}`
                      : `Used by ${ic.usedBy || 'Admin'}`}
                  </p>
                </div>
                {ic.active && (
                  <button
                    type="button"
                    onClick={() => handleCopy(ic.code)}
                    className="font-label text-label-md text-frost dark:text-[#6EA1C0] hover:underline whitespace-nowrap"
                  >
                    {copiedCode === ic.code ? 'Copied' : 'Copy'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
