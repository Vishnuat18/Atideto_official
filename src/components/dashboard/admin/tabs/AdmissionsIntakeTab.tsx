import React, { Suspense } from 'react';
import { Check, Loader2, Trash2, X } from 'lucide-react';
import BatchGroupCards from '@/components/dashboard/BatchGroupCards';
import { useAdminErp } from '../AdminErpContext';
import {
  ErpPageHeader,
  PaginationControls,
  StudentFilterToolbar,
} from '../ErpSharedUi';
import { lazyWithRetry } from '@/utils/lazyWithRetry';

const QrCodesPanel = lazyWithRetry(() => import('@/components/dashboard/QrCodesPanel'));

export default function AdmissionsIntakeTab() {
  const {
    activeTab,
    setActiveTab,
    filteredRegistrations,
    registrationBatchGroups,
    handleApproveRegistration,
    handleRejectRegistration,
    handleDeleteRegistration,
    handleUpdateBatch,
    setRightPanel,
    paginateList,
    setCurrentPage,
  } = useAdminErp();

  const isQrMode = activeTab === 'qr-codes';
  const paginatedRegs = paginateList(filteredRegistrations);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <ErpPageHeader
        title="Admissions & QR Intake"
        point={
          isQrMode
            ? 'Campus QR campaigns & offer dispatch'
            : `${filteredRegistrations.length} website submissions`
        }
        actions={
          <>
            <div className="inline-flex h-9 items-center rounded-lg border border-neutral-200 bg-neutral-100/70 p-0.5">
              <button
                type="button"
                onClick={() => setActiveTab('qr-codes')}
                className={`h-7 rounded-md px-3 text-xs transition cursor-pointer ${
                  isQrMode
                    ? 'bg-white text-neutral-950 font-medium shadow-2xs'
                    : 'text-neutral-500 hover:text-neutral-950'
                }`}
              >
                QR Campaigns
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('registrations')}
                className={`h-7 rounded-md px-3 text-xs transition cursor-pointer ${
                  !isQrMode
                    ? 'bg-white text-neutral-950 font-medium shadow-2xs'
                    : 'text-neutral-500 hover:text-neutral-950'
                }`}
              >
                Website Queue ({filteredRegistrations.length})
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                setRightPanel({
                  isOpen: true,
                  type: 'add-student',
                  title: 'Enroll Candidate',
                })
              }
              className="h-9 rounded-lg bg-neutral-950 px-3.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
            >
              + Enroll
            </button>
          </>
        }
      />

      {isQrMode ? (
        <Suspense
          fallback={
            <div className="flex items-center justify-center gap-2 rounded-xl border border-neutral-200/80 bg-white p-12 text-xs text-neutral-500">
              <Loader2 size={15} className="animate-spin" />
              <span>Loading QR campaigns...</span>
            </div>
          }
        >
          <QrCodesPanel embedded />
        </Suspense>
      ) : (
        <>
          <StudentFilterToolbar
            isRegistrationTab
            showCollege
            showDomain
            showStatus
            showGradYear
            countLabel="submissions"
          />

          {registrationBatchGroups.length > 0 && (
            <BatchGroupCards
              batches={registrationBatchGroups}
              studentLabel="candidate"
              onUpdateBatch={handleUpdateBatch}
              onOpenStudent={(studentId) => {
                const found = filteredRegistrations.find(
                  (r) => (r.regId || r.id) === studentId
                );
                if (found) {
                  setRightPanel({
                    isOpen: true,
                    type: 'student-report',
                    title: found.studentName || found.name || 'Candidate',
                    data: {
                      ...found,
                      id: found.studentId || found.regId || found.id,
                      studentId: found.studentId || found.regId || found.id,
                      name: found.studentName || found.name || 'Candidate',
                      domain: found.domain || found.courseInterest || found.course || '',
                      course: found.course || found.domain || found.courseInterest || '',
                      registerNumber:
                        found.registerNumber ||
                        found.registerNo ||
                        found.studentId ||
                        found.regId ||
                        found.id,
                    },
                  });
                }
              }}
            />
          )}

          <div className="overflow-hidden rounded-xl border border-neutral-200/80 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-neutral-100 text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                    <th className="py-3 px-4">Candidate</th>
                    <th className="py-3 px-3">Contact</th>
                    <th className="py-3 px-3">Institution</th>
                    <th className="py-3 px-3">Track</th>
                    <th className="py-3 px-3">Stage</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 text-xs">
                  {paginatedRegs.items.map((reg) => {
                    const regId = reg.regId || reg.id;
                    const name = reg.studentName || reg.student_name || reg.name || 'Candidate';
                    const stepStatus = reg.stepStatus || reg.status || 'Pending Verification';
                    const isApproved = stepStatus.toLowerCase().includes('approved');
                    const isRejected = stepStatus.toLowerCase().includes('rejected');

                    return (
                      <tr key={regId} className="hover:bg-neutral-50/70 transition">
                        <td className="py-3 px-4">
                          <div className="font-medium text-neutral-950">{name}</div>
                          <div className="text-[11px] font-mono text-neutral-400">{regId}</div>
                        </td>
                        <td className="py-3 px-3 text-neutral-600">
                          <div className="truncate max-w-[180px]">{reg.email || '—'}</div>
                          <div className="text-[11px] text-neutral-400">{reg.phone || '—'}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-medium text-neutral-800 truncate max-w-[200px]">
                            {reg.college || '—'}
                          </div>
                          <div className="text-[11px] text-neutral-400 truncate max-w-[200px]">
                            {reg.degree || '—'}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-neutral-700">
                          {reg.domain || reg.courseInterest || 'Full Stack Web Development'}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-medium ${
                              isApproved
                                ? 'bg-emerald-50 text-emerald-700'
                                : isRejected
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {stepStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            {!isApproved && (
                              <button
                                type="button"
                                onClick={() => handleApproveRegistration(reg)}
                                className="h-7 rounded-md bg-neutral-950 px-2.5 text-[11px] font-medium text-white hover:bg-neutral-800 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Check size={12} />
                                <span>Approve</span>
                              </button>
                            )}
                            {!isRejected && (
                              <button
                                type="button"
                                onClick={() => handleRejectRegistration(reg)}
                                className="h-7 rounded-md border border-neutral-200 bg-white px-2 text-[11px] font-medium text-neutral-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 inline-flex items-center gap-1 cursor-pointer"
                              >
                                <X size={12} />
                                <span>Reject</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteRegistration(reg)}
                              className="h-7 w-7 rounded-md text-neutral-400 hover:bg-rose-50 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
                              title="Delete"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {paginatedRegs.items.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-neutral-400">
                        No website intake submissions match this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <PaginationControls
            total={paginatedRegs.total}
            page={paginatedRegs.page}
            totalPages={paginatedRegs.totalPages}
            startIndex={paginatedRegs.startIndex}
            endIndex={paginatedRegs.endIndex}
            onPageChange={setCurrentPage}
          />
        </>
      )}
    </div>
  );
}
