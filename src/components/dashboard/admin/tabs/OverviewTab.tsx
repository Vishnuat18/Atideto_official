import React, { useMemo } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { getStudentDueAmount, isStudentCertIssued } from '@/lib/studentSorting';
import { useAdminErp } from '../AdminErpContext';
import { ErpPageHeader, ErpStatTile } from '../ErpSharedUi';

export default function OverviewTab() {
  const {
    students,
    registrationsList,
    crmClients,
    staffMembers,
    setActiveTab,
    setQuickTaskFilter,
    resetAllStudentFilters,
    setRightPanel,
  } = useAdminErp();

  const metrics = useMemo(() => {
    const pendingRegs = registrationsList.filter((r) =>
      String(r.stepStatus || r.status || 'Pending Verification')
        .toLowerCase()
        .includes('pending')
    ).length;
    const feePending = students.filter((s) => getStudentDueAmount(s) > 0).length;
    const certsPending = students.filter((s) => !isStudentCertIssued(s) && !s.certHold).length;
    const lowAttendance = students.filter((s) => (s.attendance ?? 95) < 90).length;
    const offerSent = students.filter(
      (s) => s.offerLetterStatus === 'sent' || s.offerLetterStatus === 'accepted'
    ).length;

    return {
      totalStudents: students.length,
      pendingRegs,
      feePending,
      certsPending,
      lowAttendance,
      offerSent,
      crmCount: crmClients.length,
      staffCount: staffMembers.length,
    };
  }, [students, registrationsList, crmClients, staffMembers]);

  const recentStudents = useMemo(() => students.slice(0, 7), [students]);

  const attentionItems = [
    {
      label: 'Website Intake Queue',
      meta: 'Pending verification',
      count: metrics.pendingRegs,
      tone: metrics.pendingRegs > 0 ? 'amber' : 'emerald',
      onClick: () => {
        resetAllStudentFilters();
        setActiveTab('registrations');
      },
    },
    {
      label: 'Student Fee Balances Due',
      meta: 'Pending settlement',
      count: metrics.feePending,
      tone: metrics.feePending > 0 ? 'rose' : 'emerald',
      onClick: () => setActiveTab('student-payments'),
    },
    {
      label: 'Credentials Pending Issuance',
      meta: 'Awaiting release',
      count: metrics.certsPending,
      tone: metrics.certsPending > 0 ? 'neutral' : 'emerald',
      onClick: () => {
        resetAllStudentFilters();
        setQuickTaskFilter('cert-pending');
        setActiveTab('certificates');
      },
    },
    {
      label: 'Attendance Below 90%',
      meta: 'Requires review',
      count: metrics.lowAttendance,
      tone: metrics.lowAttendance > 0 ? 'amber' : 'emerald',
      onClick: () => {
        resetAllStudentFilters();
        setQuickTaskFilter('low-attendance');
        setActiveTab('attendance');
      },
    },
  ] as const;

  const pillCls: Record<string, string> = {
    amber: 'bg-amber-50 text-amber-700 border-amber-200',
    rose: 'bg-rose-50 text-rose-700 border-rose-200',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    neutral: 'bg-neutral-100 text-neutral-700 border-neutral-200',
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <ErpPageHeader
        title="Overview"
        point={`${metrics.totalStudents} students · ${metrics.crmCount} clients · ${metrics.staffCount} team`}
        actions={
          <>
            <button
              type="button"
              onClick={() => setActiveTab('qr-codes')}
              className="h-8 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              QR Campaigns
            </button>
            <button
              type="button"
              onClick={() =>
                setRightPanel({
                  isOpen: true,
                  type: 'add-student',
                  title: 'Enroll Candidate',
                })
              }
              className="h-8 rounded-lg bg-neutral-950 px-3 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
            >
              + Enroll Student
            </button>
          </>
        }
      />

      {/* Core Metrics */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <ErpStatTile
          label="Students"
          value={metrics.totalStudents}
          point="Cohort registry"
          onClick={() => {
            resetAllStudentFilters();
            setActiveTab('all-students');
          }}
        />
        <ErpStatTile
          label="Offers Dispatched"
          value={metrics.offerSent}
          point={`Of ${metrics.totalStudents} total`}
          tone={metrics.offerSent > 0 ? 'emerald' : 'neutral'}
          onClick={() => setActiveTab('offer-letters')}
        />
        <ErpStatTile
          label="CRM Clients"
          value={metrics.crmCount}
          point="Active engagements"
          onClick={() => setActiveTab('clients')}
        />
        <ErpStatTile
          label="Team"
          value={metrics.staffCount}
          point="Founders & mentors"
          onClick={() => setActiveTab('staff')}
        />
      </div>

      {/* Action Queue + Recent Cohort */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-xl border border-neutral-200/80 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              Attention Required
            </h2>
          </div>
          <div className="divide-y divide-neutral-100">
            {attentionItems.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-neutral-50 cursor-pointer group"
              >
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-neutral-900">{item.label}</div>
                  <div className="text-[11.5px] text-neutral-400">{item.meta}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-xs font-semibold tabular-nums ${
                      pillCls[item.tone]
                    }`}
                  >
                    {item.count}
                  </span>
                  <ArrowUpRight
                    size={14}
                    className="text-neutral-300 group-hover:text-neutral-900 transition"
                  />
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-neutral-200/80 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              Recent Candidates
            </h2>
            <button
              type="button"
              onClick={() => {
                resetAllStudentFilters();
                setActiveTab('all-students');
              }}
              className="text-xs font-medium text-neutral-500 hover:text-neutral-950 cursor-pointer"
            >
              View all →
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-neutral-100 text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                  <th className="py-2.5 px-4">Candidate</th>
                  <th className="py-2.5 px-3">Track</th>
                  <th className="py-2.5 px-3 text-right">Attendance</th>
                  <th className="py-2.5 px-4 text-right">Fee Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {recentStudents.map((st) => {
                  const att = st.attendance ?? 95;
                  const due = getStudentDueAmount(st);
                  return (
                    <tr
                      key={st.id}
                      onClick={() =>
                        setRightPanel({
                          isOpen: true,
                          type: 'student-report',
                          title: st.name,
                          data: st,
                        })
                      }
                      className="hover:bg-neutral-50/80 cursor-pointer transition"
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-neutral-950 truncate max-w-[180px]">
                          {st.name}
                        </div>
                        <div className="text-[11px] text-neutral-400 truncate max-w-[180px]">
                          {st.college || st.id}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-neutral-600 truncate max-w-[160px]">
                        {st.domain || st.course || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-medium tabular-nums text-neutral-900">
                        {att}%
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <span
                          className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-medium ${
                            due > 0
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {due > 0 ? `Due ₹${due.toLocaleString('en-IN')}` : 'Cleared'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {recentStudents.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-neutral-400">
                      No candidates registered yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
