import React, { Suspense, useMemo } from 'react';
import { Download, Loader2, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { isStudentCertIssued } from '@/lib/studentSorting';
import { useAdminErp } from '../AdminErpContext';
import { ErpPageHeader, ErpStatTile, StudentFilterToolbar } from '../ErpSharedUi';
import { escapeHtml, exportRowsToCsv, openPrintableHtmlWindow } from '../csvExport';
import { lazyWithRetry } from '@/utils/lazyWithRetry';

const GraphicalRepresentationAnalytics = lazyWithRetry(
  () => import('@/components/dashboard/GraphicalRepresentationAnalytics')
);

export default function ReportsAnalyticsTab() {
  const {
    students,
    filteredStudents,
    coursesList,
    internshipsList,
    crmClients,
    staffMembers,
    paymentsList,
  } = useAdminErp();

  const stats = useMemo(() => {
    const list = filteredStudents.length > 0 ? filteredStudents : students;
    const n = list.length || 1;
    const avgAtt = Math.round(list.reduce((sum, s) => sum + (Number(s.attendance) || 0), 0) / n);
    const avgScore = Math.round(list.reduce((sum, s) => sum + (Number(s.score) || 0), 0) / n);
    const passing = list.filter(
      (s) => (Number(s.attendance) || 0) >= 85 && (Number(s.score) || 0) >= 70
    ).length;
    const passRate = `${((passing / n) * 100).toFixed(1)}%`;
    const certified = list.filter((s) => isStudentCertIssued(s)).length;
    const completionRate = `${((certified / n) * 100).toFixed(1)}%`;

    const byDomain = new Map<
      string,
      { domain: string; count: number; totalAtt: number; totalScore: number }
    >();
    list.forEach((s) => {
      const dom = String(s.domain || s.course || 'General Track').trim();
      const entry = byDomain.get(dom) || { domain: dom, count: 0, totalAtt: 0, totalScore: 0 };
      entry.count += 1;
      entry.totalAtt += Number(s.attendance) || 0;
      entry.totalScore += Number(s.score) || 0;
      byDomain.set(dom, entry);
    });

    return {
      total: list.length,
      avgAtt,
      avgScore,
      passRate,
      completionRate,
      domainBreakdown: Array.from(byDomain.values()).sort((a, b) => b.count - a.count),
    };
  }, [filteredStudents, students]);

  const handleExportCsv = () => {
    const target = filteredStudents.length > 0 ? filteredStudents : students;
    exportRowsToCsv(
      `atideto-cohort-dossier-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Student ID',
        'Name',
        'College',
        'Domain',
        'Attendance %',
        'Score',
        'Offer No',
        'Cert ID',
        'Payment Status',
        'Fee Paid',
      ],
      target.map((s) => [
        s.id,
        s.name,
        s.college,
        s.domain || s.course,
        s.attendance ?? 95,
        s.score ?? 95,
        s.offerNo || '',
        s.certId || '',
        s.paymentStatus || '',
        s.feePaid || '₹0',
      ])
    );
    toast.success(`Exported CSV (${target.length} rows)`);
  };

  const handlePrintPdfDossier = () => {
    const target = filteredStudents.length > 0 ? filteredStudents : students;
    const rowsHtml = target
      .slice(0, 120)
      .map(
        (s) => `
      <tr>
        <td>${escapeHtml(s.id)}</td>
        <td><strong>${escapeHtml(s.name)}</strong></td>
        <td>${escapeHtml(s.college)}</td>
        <td>${escapeHtml(s.domain || s.course)}</td>
        <td>${escapeHtml(s.attendance ?? 95)}%</td>
        <td>${escapeHtml(s.score ?? 95)}</td>
        <td>${escapeHtml(s.paymentStatus || 'Pending')}</td>
      </tr>`
      )
      .join('');

    const opened = openPrintableHtmlWindow(
      'Atideto Cohort Dossier',
      `
        <div class="doc-header">
          <div>
            <div class="brand">ATIDETO TECHNOLOGIES</div>
            <div class="sub">Cohort Academic Dossier</div>
          </div>
          <div class="meta">
            <div><strong>Candidates:</strong> ${stats.total}</div>
            <div><strong>Avg Attendance:</strong> ${stats.avgAtt}%</div>
          </div>
        </div>
        <div class="kpi-grid">
          <div class="kpi"><div class="kpi-label">Attendance</div><div class="kpi-val">${stats.avgAtt}%</div></div>
          <div class="kpi"><div class="kpi-label">Score</div><div class="kpi-val">${stats.avgScore}/100</div></div>
          <div class="kpi"><div class="kpi-label">Pass Rate</div><div class="kpi-val">${stats.passRate}</div></div>
          <div class="kpi"><div class="kpi-label">Certified</div><div class="kpi-val">${stats.completionRate}</div></div>
        </div>
        <table>
          <thead>
            <tr>
              <th>ID</th><th>Candidate</th><th>College</th><th>Domain</th><th>Att %</th><th>Score</th><th>Fee Status</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      `
    );
    if (!opened) toast.error('Allow pop-ups to print/save PDF dossier');
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <ErpPageHeader
        title="Reports & Analytics"
        point={`${stats.total} records analyzed`}
        actions={
          <>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              <Download size={13} />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={handlePrintPdfDossier}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
            >
              <Printer size={13} />
              <span>Print Dossier</span>
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <ErpStatTile label="Mean Attendance" value={`${stats.avgAtt}%`} />
        <ErpStatTile label="Avg Score" value={`${stats.avgScore}/100`} />
        <ErpStatTile label="Pass Rate" value={stats.passRate} tone="emerald" />
        <ErpStatTile label="Certified" value={stats.completionRate} />
      </div>

      <StudentFilterToolbar
        showBatch
        showCollege
        showDomain
        showStatus
        showGradYear
        countLabel="records"
      />

      <Suspense
        fallback={
          <div className="flex items-center justify-center gap-2 rounded-xl border border-neutral-200/80 bg-white p-10 text-xs text-neutral-500">
            <Loader2 size={15} className="animate-spin" />
            <span>Loading analytics...</span>
          </div>
        }
      >
        <GraphicalRepresentationAnalytics
          currentPane="reports"
          students={filteredStudents}
          courses={coursesList}
          internships={internshipsList}
          clients={crmClients}
          staff={staffMembers}
          payments={paymentsList}
        />
      </Suspense>

      <div className="overflow-hidden rounded-xl border border-neutral-200/80 bg-white">
        <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
            Domain Breakdown
          </h2>
          <button
            type="button"
            onClick={handleExportCsv}
            className="text-xs font-medium text-neutral-500 hover:text-neutral-950 cursor-pointer"
          >
            CSV ↓
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-neutral-100 text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                <th className="py-2.5 px-4">Domain</th>
                <th className="py-2.5 px-3 text-right">Candidates</th>
                <th className="py-2.5 px-3 text-right">Avg Attendance</th>
                <th className="py-2.5 px-4 text-right">Avg Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {stats.domainBreakdown.map((row) => (
                <tr key={row.domain} className="hover:bg-neutral-50/70">
                  <td className="py-2.5 px-4 font-medium text-neutral-950">{row.domain}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-neutral-700">
                    {row.count}
                  </td>
                  <td className="py-2.5 px-3 text-right font-medium tabular-nums text-emerald-700">
                    {Math.round(row.totalAtt / row.count)}%
                  </td>
                  <td className="py-2.5 px-4 text-right font-medium tabular-nums text-neutral-900">
                    {Math.round(row.totalScore / row.count)} / 100
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
