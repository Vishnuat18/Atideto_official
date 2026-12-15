# ATIDETO TECHNOLOGIES ERP & COMPANY FINANCE TRACKER — PHASE 4 BUG FIX REPORT

**Date:** December 8, 2026

---

## 1. Security & Privilege Hardening

### 1.1 `POST /api/registrations` Privilege Escalation & Overwrite Block (P0)
- **Root Cause:** `handleRegistrationsPost` in `server/server.cjs` queried `users WHERE LOWER(TRIM(email)) = ?` and unconditionally signed `token: signAuthToken(userRecord)` in HTTP `200`, allowing any unauthenticated caller submitting an admin/staff/existing student email to receive a valid JWT and mutate `students` metadata.
- **Fix:**
  - Inspected `users` and `students` prior to writes.
  - Rejected company accounts (`role !== 'student'`) with HTTP `409`.
  - Rejected activated student accounts or duplicate non-admin unauthenticated registrations with HTTP `409`.
  - Restricted `UPDATE students` inside `handleRegistrationsPost` exclusively to authenticated admin callers (`isAdminCaller`).
  - Completely removed `token` from the `POST /api/registrations` JSON response (verified zero frontend callers depended on `.token` from registration).
- **Files:** `server/server.cjs`.

### 1.2 Secret Comment Scrub & Logout Query Cache Purge (P1)
- **Root Cause:** Legacy cleartext database password comment remained in `src/lib/api.ts:2`, and `AdminErpContext.handleLogout` cleared auth storage without dispatching `atideto_auth_change` to wipe cached `/finance` React Query state.
- **Fix:** Scrubbed the comment in `src/lib/api.ts` and dispatched `new Event('atideto_auth_change')` in `AdminErpContext.tsx`.

### 1.3 CORS `PATCH` Method Support (P1)
- **Root Cause:** `setCorsHeaders` in `server/server.cjs` advertised `GET, POST, PUT, DELETE, OPTIONS`, omitting `PATCH` used by `/api/finance/expenses/:id` and `/api/qr-campaigns/:id/status`.
- **Fix:** Updated `Access-Control-Allow-Methods` to `'GET, POST, PUT, PATCH, DELETE, OPTIONS'`.

---

## 2. Financial Integrity & Ledger Accuracy

### 2.1 Reversed Payment & Legacy Seed Refund Accuracy (P0)
- **Root Cause:** Reversing a payment sets the original transaction `status = 'reversed'` and inserts a compensating `'refund'` transaction (`reconciliation_status = 'reversal_pair'`, or `'verified'` when reversing a legacy `seed_baseline` payment). Both `GET /api/payments` and `AdminErpContext.tsx` treated confirmed `'refund'` entries with positive `amountPaise` as positive revenue (`'Success'` / `'confirmed'`).
- **Fix:**
  - `server/server.cjs` (`handlePaymentsGet`): Mapped `entry_type === 'refund'` to `status: 'Refund'` and `status === 'reversed'` to `status: 'Reversed'`, including `reversesTxnId`.
  - `src/components/dashboard/admin/AdminErpContext.tsx`: Excluded `reversal_pair`, `ambiguous_zero_bulk`, and linked reversal refund rows (`entryType === 'refund' && reversesTxnId`) from `revenueList`, mapping any remaining `'refund'` entry to `'refunded'`.
  - `src/lib/financeCalculations.ts`: Hardened `calculateRevenueTotals` to exclude `entryType === 'refund'`, `reversal_pair`, and `ambiguous_zero_bulk` from `confirmed`.

### 2.2 Eliminate Authenticated Client-Side Revenue Fabrication (P1)
- **Root Cause:** `RevenueTab.tsx` (`syncClientPayments`) auto-generated `REV-CLT-*` confirmed revenue entries from `crmClients`, and `FinanceHub.tsx` ran `migrateHistoricalData()` whenever `revenueList.length === 0`.
- **Fix:** Guarded both `syncClientPayments` (`RevenueTab.tsx`) and `migrateHistoricalData` (`FinanceHub.tsx`) with `!hasAuthToken()` so authenticated SQL sessions never fabricate client-only revenue.

### 2.3 Decimal Fee Parsing & Student Portal Fee States (P1)
- **Root Cause:** `parseCurrencyNumber` (`src/lib/certificateStore.ts`) and fee parsing in `StudentBlackWhiteDashboard.tsx` stripped non-digits (`parseInt(str.replace(/[^0-9]/g, ''), 10)`), converting `₹1,250.50` into `₹1,25,050`, ignoring `assignedFeePaise` / `paidAmountPaise` / `feeWaived`, and rendering `"Tax Invoice Cleared"` unconditionally.
- **Fix:** Replaced digit stripping with `Number.parseFloat(String(val).replace(/[^0-9.-]/g, ''))` and updated `StudentBlackWhiteDashboard.tsx` to read paise fields first, honor `feeWaived` (`Waived`) and unassigned fees (`Fee Not Set`), and show accurate due balance subtitles.

### 2.4 Optimistic Locking on Expense Voiding & Idempotency Key Conflict Guard (P1)
- **Root Cause:** `softDeleteExpense` ignored `expectedVersion`, and `recordStudentPayment` / `createExpense` returned idempotent replay even when the caller reused an `idempotencyKey` with a different student ID, amount, or date.
- **Fix:**
  - Updated `softDeleteExpense` (`server/finance/repository.cjs`), `DELETE /api/finance/expenses/:id` (`server/finance/router.cjs`), `deleteExpenseApi` (`src/lib/financeApi.ts`), `useDeleteExpenseMutation`, and `ExpenseDetailSheet.tsx` to pass and enforce `expectedVersion` (`409 VERSION_CONFLICT`).
  - Added payload consistency validation in `recordStudentPayment` (same `studentId` and `amountPaise`) and `createExpense` (same `amountPaise` and `expenseDate`), throwing `409 IDEMPOTENCY_KEY_CONFLICT` on mismatch.

---

## 3. Synchronization, Timezones & Reporting Fixes

### 3.1 Non-Hardcoded Batch Fallbacks in QR & Public Registration (P1)
- **Fix:** Updated `server/qrHandlers.cjs` and `server/server.cjs` so empty `academic_batch` resolves via `sub.academic_batch || campaign.label || collegeName || 'Unassigned Batch'` instead of hardcoded `'2026-MEC'` or `'2026-WEB'`.

### 3.2 IST Report Filtering, `all_time` Preset & Terminology (P1)
- **Fix:**
  - Replaced local `new Date(r.date)` / `endDate.setHours(23,59,59,999)` filtering in `src/lib/financeReports.ts` with IST `YYYY-MM-DD` comparisons and `Asia/Kolkata` date formatting (`formatIstReportDate`), plus filtered `reversal_pair` / `ambiguous_zero_bulk`.
  - Added `'all_time'` to `DATE_PRESETS` (`src/lib/financeTypes.ts`) and `getPeriodBounds` / `getPeriodLabel` (`src/lib/financeCalculations.ts`).
  - Updated report/KPI titles to clarify `"Operational Cash Flow Summary (Un-audited)"` / `"Operational Net Cash"` across `financeReports.ts`, `ProfitReportTab.tsx`, and `FinanceOverview.tsx`.
