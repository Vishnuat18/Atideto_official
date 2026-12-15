/**
 * Lightweight CSV and Printable HTML Dossier / Receipt / Charter utilities.
 * Zero heavy dependencies; triggers real browser downloads or clean print-to-PDF dialogs.
 */

export function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  return `"${str.replace(/"/g, '""')}"`;
}

export function exportRowsToCsv(filename: string, headers: string[], rows: unknown[][]): void {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  const csvContent = '\uFEFF' + [headerLine, ...bodyLines].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function openPrintableHtmlWindow(title: string, bodyHtml: string): boolean {
  const popup = window.open('', '_blank', 'width=900,height=720');
  if (!popup) return false;
  popup.document.open();
  popup.document.write(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 32px;
      line-height: 1.5;
    }
    .doc-shell {
      max-width: 820px;
      margin: 0 auto;
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      padding: 28px;
    }
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 16px;
      margin-bottom: 20px;
    }
    .brand { font-size: 18px; font-weight: 800; letter-spacing: -0.02em; }
    .sub { font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: 0.08em; }
    .meta { text-align: right; font-size: 12px; color: #475569; }
    table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 12px; }
    th, td { border: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; }
    th { background: #f8fafc; font-weight: 700; text-transform: uppercase; font-size: 10px; color: #475569; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 16px 0; }
    .kpi { border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; background: #f8fafc; }
    .kpi-label { font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: 700; }
    .kpi-val { font-size: 18px; font-weight: 800; color: #0f172a; margin-top: 2px; }
    .footer-note { margin-top: 24px; padding-top: 12px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
    .no-print { margin-bottom: 16px; display: flex; justify-content: flex-end; gap: 8px; }
    .btn { background: #0f172a; color: #fff; border: 0; border-radius: 8px; padding: 8px 14px; font-size: 12px; font-weight: 700; cursor: pointer; }
    @media print { .no-print { display: none; } body { padding: 0; } .doc-shell { border: none; } }
  </style>
</head>
<body>
  <div class="doc-shell">
    <div class="no-print">
      <button class="btn" onclick="window.print()">Print / Save PDF</button>
    </div>
    ${bodyHtml}
    <div class="footer-note">
      <span>Atideto Technologies • Zyrflow Technologies Pvt. Ltd.</span>
      <span>Generated ${escapeHtml(new Date().toLocaleDateString('en-IN'))}</span>
    </div>
  </div>
</body>
</html>`);
  popup.document.close();
  return true;
}

export function printStudentFeeReceipt(student: {
  id: string;
  name: string;
  email?: string;
  college?: string;
  domain?: string;
  course?: string;
  batch?: string;
  feeTotal?: string;
  feePaid?: string;
  feePending?: string;
  feeStatus?: string;
  paymentRef?: string;
}): boolean {
  return openPrintableHtmlWindow(
    `Fee Receipt — ${student.name}`,
    `
      <div class="doc-header">
        <div>
          <div class="brand">ATIDETO TECHNOLOGIES</div>
          <div class="sub">Official Internship &amp; Training Fee Receipt</div>
        </div>
        <div class="meta">
          <div><strong>Receipt Ref:</strong> ${escapeHtml(student.paymentRef || `RCP-${student.id}`)}</div>
          <div><strong>Student ID:</strong> ${escapeHtml(student.id)}</div>
        </div>
      </div>
      <table>
        <tbody>
          <tr><th>Candidate Name</th><td>${escapeHtml(student.name)}</td><th>Email</th><td>${escapeHtml(student.email || '—')}</td></tr>
          <tr><th>Institution</th><td>${escapeHtml(student.college || '—')}</td><th>Batch</th><td>${escapeHtml(student.batch || '—')}</td></tr>
          <tr><th>Program / Domain</th><td colspan="3">${escapeHtml(student.domain || student.course || '—')}</td></tr>
        </tbody>
      </table>
      <div class="kpi-grid" style="grid-template-columns: repeat(3, 1fr);">
        <div class="kpi"><div class="kpi-label">Total Fee</div><div class="kpi-val">${escapeHtml(student.feeTotal || '₹0')}</div></div>
        <div class="kpi"><div class="kpi-label">Amount Paid</div><div class="kpi-val" style="color:#059669">${escapeHtml(student.feePaid || '₹0')}</div></div>
        <div class="kpi"><div class="kpi-label">Balance Due</div><div class="kpi-val" style="color:#d97706">${escapeHtml(student.feePending || '₹0')}</div></div>
      </div>
      <p style="font-size:12px;color:#334155;">Payment Ledger Status: <strong>${escapeHtml(student.feeStatus || 'Pending')}</strong></p>
    `
  );
}
