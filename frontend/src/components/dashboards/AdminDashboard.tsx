import { useState } from 'react';
import { formatShortDate } from '../../data/store';
import {
  AdminInviteCodeRecord,
  DonationRecord,
  ShelterRecord,
  ShelterVerificationStatus,
  formatStatusLabel,
  getStatusTone,
  getStatusToneClass,
} from '../../types/heatwave';

interface AdminDashboardProps {
  shelters: ShelterRecord[];
  donations: DonationRecord[];
  inviteCodes: AdminInviteCodeRecord[];
  isBusy?: boolean;
  onSetShelterStatus: (
    shelterId: string,
    status: ShelterVerificationStatus
  ) => Promise<unknown> | void;
  onGenerateInviteCode: () => Promise<unknown> | void;
}

export function AdminDashboard({
  shelters,
  donations,
  inviteCodes,
  isBusy = false,
  onSetShelterStatus,
  onGenerateInviteCode,
}: AdminDashboardProps) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const pendingShelters = shelters.filter(
    (s) => getStatusTone(s.verificationStatus) === 'warning'
  );
  const approvedShelters = shelters.filter(
    (s) => getStatusTone(s.verificationStatus) === 'success'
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

          {shelters.length === 0 ? (
            <p className="py-8 text-center font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
              Connect the HeatWave backend and sign in as an administrator to review shelter verification requests.
            </p>
          ) : (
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
                      <span className={`font-semibold ${getStatusToneClass(s.verificationStatus)}`}>
                        {formatStatusLabel(s.verificationStatus)}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {getStatusTone(s.verificationStatus) !== 'success' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onSetShelterStatus(s.id, 'APPROVED')}
                        className="min-h-[38px] px-3.5 rounded-lg bg-success text-on-success font-label text-label-md hover:opacity-90 transition-opacity disabled:opacity-60"
                      >
                        Approve
                      </button>
                    )}
                    {getStatusTone(s.verificationStatus) === 'warning' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onSetShelterStatus(s.id, 'DECLINED')}
                        className="min-h-[38px] px-3.5 rounded-lg border border-outline-variant dark:border-[#2A4354] text-error dark:text-[#FFB4AB] font-label text-label-md hover:bg-error-tint dark:hover:bg-[#3A1919] transition-colors disabled:opacity-60"
                      >
                        Decline
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Admin Invite Codes */}
        <section className="bg-surface dark:bg-[#162936] rounded-2xl border border-outline-variant dark:border-[#2A4354] p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-headline-md text-the-gorge dark:text-[#EAF2F7]">
              Invite codes
            </h2>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onGenerateInviteCode()}
              className="px-3.5 py-2 rounded-lg bg-frost text-on-frost font-label text-label-md hover:bg-mountains transition-colors whitespace-nowrap disabled:opacity-60"
            >
              Generate code
            </button>
          </div>

          {inviteCodes.length === 0 ? (
            <p className="py-8 text-center font-body text-body-md text-on-surface-variant dark:text-[#B4C8D6]">
              Invite codes are issued exclusively by the backend once configured.
            </p>
          ) : (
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
          )}
        </section>
      </div>
    </div>
  );
}
