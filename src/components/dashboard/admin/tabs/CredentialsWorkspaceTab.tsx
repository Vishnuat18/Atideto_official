import React, { useMemo } from 'react';
import { ExternalLink, FileArchive, Lock, Unlock } from 'lucide-react';
import { useAllThreeCertificatesDownload } from '@/components/certificates/useAllThreeCertificatesDownload';
import { toggleStudentCertificateHold } from '@/lib/certificateStore';
import {
  type AdminTab,
  type CredCompletionField,
  STATUS_FIELD_META,
  deriveCredentialGeneratorConfig,
  useAdminErp,
} from '../AdminErpContext';
import {
  ErpPageHeader,
  ErpStatTile,
  PaginationControls,
  StudentFilterToolbar,
} from '../ErpSharedUi';

const CRED_MODES: { id: AdminTab; label: string; field?: CredCompletionField }[] = [
  { id: 'certificates', label: 'All' },
  { id: 'cert-course', label: 'Course', field: 'courseCompletionStatus' },
  { id: 'cert-internship', label: 'Internship', field: 'internshipCompletionStatus' },
  { id: 'cert-attendance', label: 'Attendance', field: 'attendanceCertificateStatus' },
  { id: 'cert-project', label: 'Project', field: 'projectCompletionStatus' },
];

function countIssuedForField(students: any[], field: CredCompletionField): number {
  return students.filter((s) => {
    const v = s[field];
    return (
      v === 'completed' ||
      v === 'certified' ||
      v === 'accepted' ||
      v === 'verified' ||
      v === 'sent' ||
      v === 'generated'
    );
  }).length;
}

export default function CredentialsWorkspaceTab() {
  const {
    activeTab,
    setActiveTab,
    students,
    setStudents,
    filteredStudents,
    paginateList,
    setCurrentPage,
    selectedStudentIds,
    setSelectedStudentIds,
    toggleSelectStudent,
    toggleSelectAllStudents,
    bulkCertStatusChoice,
    setBulkCertStatusChoice,
    handleBulkCertificateStatusUpdate,
    handleUpdateCompletionStatus,
    setRightPanel,
  } = useAdminErp();

  const { exportingStudentId, downloadAllThreeForStudent, AllThreeExportHost } =
    useAllThreeCertificatesDownload();

  const isOfferLettersView = activeTab === 'offer-letters';
  const activeMeta = STATUS_FIELD_META[activeTab as keyof typeof STATUS_FIELD_META] || null;
  const paginated = paginateList(filteredStudents);

  const liveCounts = useMemo(
    () => ({
      offerSent: students.filter((s) => s.offerLetterStatus === 'sent').length,
      offerAccepted: students.filter((s) => s.offerLetterStatus === 'accepted').length,
      offerPending: students.filter(
        (s) =>
          !s.offerLetterStatus ||
          s.offerLetterStatus === 'not_started' ||
          s.offerLetterStatus === 'draft'
      ).length,
      course: countIssuedForField(students, 'courseCompletionStatus'),
      internship: countIssuedForField(students, 'internshipCompletionStatus'),
      attendance: countIssuedForField(students, 'attendanceCertificateStatus'),
      project: countIssuedForField(students, 'projectCompletionStatus'),
    }),
    [students]
  );

  const openGenerator = (st: any, overrideTab?: string) => {
    const cfg = deriveCredentialGeneratorConfig(overrideTab || activeTab);
    setRightPanel({
      isOpen: true,
      type: cfg.type,
      mode: cfg.mode,
      certVariant: cfg.certVariant,
      title: st.name,
      data: st,
    });
  };

  if (isOfferLettersView) {
    const offerMeta = STATUS_FIELD_META['offer-letters'];
    return (
      <div className="mx-auto max-w-6xl space-y-5">
        {AllThreeExportHost}
        <ErpPageHeader
          title="Offer Letters"
          point={`${liveCounts.offerSent + liveCounts.offerAccepted} dispatched of ${students.length}`}
          actions={
            <button
              type="button"
              onClick={() => setActiveTab('qr-codes')}
              className="h-9 rounded-lg bg-neutral-950 px-3.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
            >
              QR Bulk Dispatch
            </button>
          }
        />

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <ErpStatTile label="Cohort" value={students.length} />
          <ErpStatTile label="Sent" value={liveCounts.offerSent} tone="amber" />
          <ErpStatTile label="Accepted" value={liveCounts.offerAccepted} tone="emerald" />
          <ErpStatTile label="Pending" value={liveCounts.offerPending} />
        </div>

        <StudentFilterToolbar
          showBatch
          showCollege
          showDomain
          showStatus={false}
          showGradYear={false}
          countLabel="recipients"
        />

        {selectedStudentIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-950/15 bg-white px-4 py-3 shadow-2xs">
            <div className="flex items-center gap-2.5 text-xs font-medium text-neutral-800">
              <span className="flex h-6 min-w-6 items-center justify-center rounded-md bg-neutral-950 px-1.5 text-xs font-semibold tabular-nums text-white">
                {selectedStudentIds.length}
              </span>
              <span>Update offer status</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={bulkCertStatusChoice}
                onChange={(e) => setBulkCertStatusChoice(e.target.value)}
                className="h-8 rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-900"
              >
                <option value="">Choose status...</option>
                {offerMeta.options.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!bulkCertStatusChoice}
                onClick={() => handleBulkCertificateStatusUpdate('offerLetterStatus')}
                className="h-8 rounded-lg bg-neutral-950 px-3 text-xs font-medium text-white disabled:opacity-40 cursor-pointer"
              >
                Apply
              </button>
              <button
                type="button"
                onClick={() => setSelectedStudentIds([])}
                className="h-8 rounded-lg px-2.5 text-xs font-medium text-neutral-500 hover:text-neutral-950 cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>
        )}

        <div className="overflow-hidden rounded-xl border border-neutral-200/80 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-neutral-100 text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                  <th className="py-3 pl-4 pr-2 w-8">
                    <input
                      type="checkbox"
                      checked={
                        filteredStudents.length > 0 &&
                        filteredStudents.every((s) => selectedStudentIds.includes(s.id))
                      }
                      onChange={() => toggleSelectAllStudents(filteredStudents)}
                      className="h-4 w-4 rounded accent-neutral-950 cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-3">Offer No</th>
                  <th className="py-3 px-3">Candidate</th>
                  <th className="py-3 px-3">Domain &amp; Tenure</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Studio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 text-xs">
                {paginated.items.map((st) => {
                  const isSelected = selectedStudentIds.includes(st.id);
                  const currentStatus = st.offerLetterStatus || 'not_started';
                  return (
                    <tr
                      key={st.id}
                      className={`hover:bg-neutral-50/70 transition ${
                        isSelected ? 'bg-neutral-100/70' : ''
                      }`}
                    >
                      <td className="py-3 pl-4 pr-2">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectStudent(st.id)}
                          className="h-4 w-4 rounded accent-neutral-950 cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-3 font-mono font-medium text-neutral-900">
                        {st.offerNo || `ATD-OFL-${String(st.id).slice(-4)}`}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-neutral-950">{st.name}</div>
                        <div className="text-[11px] text-neutral-400">{st.email || '—'}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-neutral-800 truncate max-w-[200px]">
                          {st.domain || st.course}
                        </div>
                        <div className="text-[11px] text-neutral-400 tabular-nums">
                          {st.startDate || '2026-09-14'} → {st.endDate || '2026-10-14'} (
                          {st.duration || '30 Days'})
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <select
                          value={currentStatus}
                          onChange={(e) =>
                            handleUpdateCompletionStatus(st.id, 'offerLetterStatus', e.target.value)
                          }
                          className="h-7 rounded-md border border-neutral-200 bg-white px-2 text-[11px] font-medium text-neutral-800 cursor-pointer focus:border-neutral-950 focus:outline-none"
                        >
                          {offerMeta.options.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openGenerator(st, 'offer-letters')}
                          className="h-7 rounded-md bg-neutral-950 px-2.5 text-[11px] font-medium text-white hover:bg-neutral-800 cursor-pointer"
                        >
                          Offer Studio
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <PaginationControls
          total={paginated.total}
          page={paginated.page}
          totalPages={paginated.totalPages}
          startIndex={paginated.startIndex}
          endIndex={paginated.endIndex}
          onPageChange={setCurrentPage}
        />
      </div>
    );
  }

  const resolvedCredTab: AdminTab =
    activeTab === 'document-generator' ? 'certificates' : activeTab;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {AllThreeExportHost}
      <ErpPageHeader
        title="Certificates Studio"
        point="Issue, verify & batch-export credentials"
        actions={
          <a
            href="/verify"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
          >
            <span>Verify Portal</span>
            <ExternalLink size={12} />
          </a>
        }
      />

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        {CRED_MODES.map((m) => {
          const isCurrent = resolvedCredTab === m.id;
          const count =
            m.field === 'courseCompletionStatus'
              ? liveCounts.course
              : m.field === 'internshipCompletionStatus'
              ? liveCounts.internship
              : m.field === 'attendanceCertificateStatus'
              ? liveCounts.attendance
              : m.field === 'projectCompletionStatus'
              ? liveCounts.project
              : students.length;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setActiveTab(m.id)}
              className={`rounded-xl border px-3.5 py-3 text-left transition cursor-pointer ${
                isCurrent
                  ? 'border-neutral-950 bg-neutral-950 text-white'
                  : 'border-neutral-200/80 bg-white text-neutral-800 hover:border-neutral-400'
              }`}
            >
              <div
                className={`text-[11px] font-medium uppercase tracking-wider ${
                  isCurrent ? 'text-neutral-300' : 'text-neutral-500'
                }`}
              >
                {m.label}
              </div>
              <div className="mt-1 font-heading text-xl font-semibold tabular-nums">{count}</div>
            </button>
          );
        })}
      </div>

      <StudentFilterToolbar
        showBatch
        showCollege
        showDomain
        showCertStatus
        showStatus={false}
        showGradYear={false}
        countLabel="records"
      />

      {selectedStudentIds.length > 0 && activeMeta && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-950/15 bg-white px-4 py-3 shadow-2xs">
          <div className="flex items-center gap-2 text-xs font-medium text-neutral-800">
            <span className="flex h-6 min-w-6 items-center justify-center rounded-md bg-neutral-950 px-1.5 text-xs font-semibold tabular-nums text-white">
              {selectedStudentIds.length}
            </span>
            <span>Set {activeMeta.label} status</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {activeMeta.options.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setBulkCertStatusChoice(opt.value)}
                className={`h-7 rounded-md border px-2.5 text-[11px] font-medium transition cursor-pointer ${
                  bulkCertStatusChoice === opt.value
                    ? 'border-neutral-950 bg-neutral-950 text-white'
                    : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400'
                }`}
              >
                {opt.label}
              </button>
            ))}
            <button
              type="button"
              disabled={!bulkCertStatusChoice}
              onClick={() => handleBulkCertificateStatusUpdate()}
              className="h-7 rounded-md bg-emerald-600 px-3 text-[11px] font-medium text-white disabled:opacity-40 cursor-pointer"
            >
              Apply
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedStudentIds([]);
                setBulkCertStatusChoice('');
              }}
              className="h-7 px-2 text-[11px] font-medium text-neutral-500 hover:text-neutral-950 cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-neutral-200/80 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-neutral-100 text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                <th className="py-3 pl-4 pr-2 w-8">
                  <input
                    type="checkbox"
                    checked={
                      filteredStudents.length > 0 &&
                      filteredStudents.every((s) => selectedStudentIds.includes(s.id))
                    }
                    onChange={() => toggleSelectAllStudents(filteredStudents)}
                    className="h-4 w-4 rounded accent-neutral-950 cursor-pointer"
                  />
                </th>
                <th className="py-3 px-3">Candidate</th>
                <th className="py-3 px-3">Credential ID</th>
                <th className="py-3 px-3">
                  {activeMeta ? activeMeta.label : 'Readiness'}
                </th>
                <th className="py-3 px-3">Hold</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 text-xs">
              {paginated.items.map((st) => {
                const isSelected = selectedStudentIds.includes(st.id);
                const credId =
                  resolvedCredTab === 'cert-attendance'
                    ? st.attendanceCertId || st.certId || st.id
                    : st.certId || st.id;
                const doneCount = [
                  st.courseCompletionStatus,
                  st.internshipCompletionStatus,
                  st.attendanceCertificateStatus,
                  st.projectCompletionStatus,
                ].filter(
                  (v) =>
                    v === 'completed' ||
                    v === 'certified' ||
                    v === 'verified' ||
                    v === 'generated'
                ).length;

                return (
                  <tr
                    key={st.id}
                    className={`hover:bg-neutral-50/70 transition ${
                      isSelected ? 'bg-neutral-100/70' : ''
                    }`}
                  >
                    <td className="py-3 pl-4 pr-2">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectStudent(st.id)}
                        className="h-4 w-4 rounded accent-neutral-950 cursor-pointer"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-neutral-950">{st.name}</div>
                      <div className="text-[11px] text-neutral-400 truncate max-w-[200px]">
                        {st.college} · {st.domain || st.course}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono font-medium text-neutral-800">{credId}</td>
                    <td className="py-3 px-3">
                      {activeMeta ? (
                        <select
                          value={st[activeMeta.field] || 'not_started'}
                          onChange={(e) =>
                            handleUpdateCompletionStatus(st.id, activeMeta.field, e.target.value)
                          }
                          className="h-7 rounded-md border border-neutral-200 bg-white px-2 text-[11px] font-medium text-neutral-800 cursor-pointer"
                        >
                          {activeMeta.options.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="rounded-md bg-neutral-100 px-2 py-0.5 text-[11px] font-medium tabular-nums text-neutral-700">
                          {doneCount} / 4 issued
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => {
                          const updated = toggleStudentCertificateHold(st.id, !st.certHold);
                          setStudents(updated);
                        }}
                        className={`inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium cursor-pointer ${
                          st.certHold
                            ? 'border-rose-200 bg-rose-50 text-rose-700'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {st.certHold ? <Lock size={10} /> : <Unlock size={10} />}
                        <span>{st.certHold ? 'Held' : 'Active'}</span>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={exportingStudentId === st.id}
                          onClick={() => downloadAllThreeForStudent(st)}
                          className="h-7 rounded-md border border-neutral-200 bg-white px-2 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                        >
                          <FileArchive size={11} />
                          <span>{exportingStudentId === st.id ? '...' : 'All 4'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openGenerator(st)}
                          className="h-7 rounded-md bg-neutral-950 px-2.5 text-[11px] font-medium text-white hover:bg-neutral-800 cursor-pointer"
                        >
                          Studio
                        </button>
                        <a
                          href={`/studentverify/${encodeURIComponent(st.certId || st.id)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-7 w-7 rounded-md text-neutral-400 hover:bg-neutral-100 hover:text-neutral-950 inline-flex items-center justify-center"
                          title="Verify link"
                        >
                          <ExternalLink size={12} />
                        </a>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <PaginationControls
        total={paginated.total}
        page={paginated.page}
        totalPages={paginated.totalPages}
        startIndex={paginated.startIndex}
        endIndex={paginated.endIndex}
        onPageChange={setCurrentPage}
      />
    </div>
  );
}
