# ATIDETO TECHNOLOGIES ERP
## Finance Data Audit & Non-Destructive Reconciliation Report (Phase 1)

> **Audit & Execution Date:** 2026-12-08  
> **Privacy Guarantee:** Zero credentials, connection secrets, or student PII are included in this report.

---

## 1. Historical Data Sources Audited

Prior to Phase 1 stabilization, financial and cohort states existed across multiple unsynchronized stores:

1. **MySQL Database (`atideto` schema on configured host):**
   - `users` (`28` rows)
   - `staff` (`7` rows — matched by email with `users`)
   - `students` (`48` cohort records containing string fees `fee_paid` / `fee_total` and legacy `payment_status`)
   - `registrations` (`4` application rows)
   - `clients` (`3` B2B CRM accounts with quoted contract values `₹4,50,000`, `₹6,80,000`, `₹8,20,000`; `0` collected cash rows)
   - `payments` (`15` legacy payment records)
   - `certificates` (`20` certificate records)
2. **Firebase Realtime Database (`/erp_live/*`):**
   - `/erp_live/students`: `50` records (legacy total expected `₹33,400`, total paid `₹5,500`; breakdown: `25` Payment Due, `12` Partial Paid, `5` Paid in Full, `8` Pending Admin Decision)
   - `/erp_live/payments`: `51` records totaling `₹3,61,700` across seed client/bulk entries (`21 × ₹400 Admin Bulk Update`, `19 × ₹700 Admin Bulk Update`, `1 × ₹0 Admin Bulk Update`, and `10 × ₹34,000` legacy seed payments)
   - `/erp_live/expenses`: `null` (`0` persisted records)
   - `/erp_live/revenue`: `null` (`0` persisted records)
   - `/erp_live/clients`: `null`
   - `/erp_live/qrCampaigns`: `null`
   - `/erp_live/staff`: `0`
3. **Browser `localStorage` Caches (`ExpensesTab` / `RevenueTab`):** Client-only temporary stores triggered by manual `Save` or initial `migrateHistoricalData()` execution.

---

## 2. Identified Duplicates, Anomalies & Root Causes

1. **RTDB vs MySQL Student Divergence:**
   - Cross-store ID matching (`reconcile.cjs`): `47` overlapping student IDs, `1` student present only in MySQL (`48` total in SQL), `3` present only in RTDB (`50` total in RTDB).
   - **31 overlapping students** showed different paid balances (`feeMismatchCount: 31`) between MySQL (`₹14,000` paid across `21` Fully Paid students) and RTDB (`₹5,500` paid across `12` Partial Paid + `5` Paid in Full students). Root cause: Admin bulk fee mutations persisted to Cloud RTDB while `PUT /api/students` / `POST /api/payments` failed auth/connectivity or later got overwritten by `mail/studentSync.cjs` (`ON DUPLICATE KEY UPDATE fee_paid, fee_total, payment_status`).
2. **Double-Counting in `src/lib/financeMigration.ts`:**
   - `migrateHistoricalData()` generated `source: 'internship'` revenue items BOTH from `paymentsList` AND again from `students.feePaid` (using `s.issueDate || today`), doubling internship revenue and fabricating cash dates.
3. **Unlinked Legacy Payment Records (`payments` table):**
   - All `15` legacy rows in `payments` lacked foreign key student IDs:
     - `6 × ₹500` confirmed seed entries (`TXN-MCE-2026-*`, `₹3,000`) — subset of the `21` Fully Paid SQL students (`₹14,000`).
     - `5` pending entries (`₹650`/`₹700`, total `₹3,450`).
     - `4` zero-amount `TXN-BULK-*` entries (`₹0`) inserted when bulk fee updates recorded `feePaid = '₹0'`.

---

## 3. Non-Destructive Backfill & Migration Logic (`server/migrate.cjs`)

Executed cleanly via `npm run db:migrate` (verified idempotent across repeated runs with `exit 0`):

1. **Students Backfill (`students`):**
   - Parsed `fee_total` into nullable integer `assigned_fee_paise` (`NULL` preserved for `To Be Decided by Admin` / `Pending Admin Decision`).
   - Parsed `fee_paid` into `paid_amount_paise` and preserved that historical balance inside **`legacy_opening_paid_paise`** (never fabricating synthetic cash dates).
   - Marked `fee_backfilled = 1` so subsequent runs do not clobber live transactional balances.
2. **Legacy Payments Import (`payments -> payment_transactions`):**
   - Imported idempotently using `INSERT IGNORE` and unique `idempotency_key = 'legacy-pay-' || txn_id`:
     - `TXN-(MCE|MEC)-2026-*` (`6` rows) tagged `is_legacy_seed = 1`, `status = 'confirmed'`, `reconciliation_status = 'seed_baseline'` (`300000` paise).
     - Legacy pending rows (`5` rows) tagged `status = 'pending'`, `reconciliation_status = 'legacy_pending'` (`345000` paise).
     - Zero-amount `TXN-BULK-*` (`4` rows) tagged `status = 'failed'`, `entry_type = 'adjustment'`, `reconciliation_status = 'ambiguous_zero_bulk'` (`0` paise).
3. **Zero Double-Counting Accounting Invariant:**
   - `students.paid_amount_paise` is defined deterministically as:  
     `legacy_opening_paid_paise + SUM(payment_transactions WHERE status = 'confirmed' AND reconciliation_status = 'verified' AND entry_type IN ('payment','adjustment')) - SUM(refunds)`.
   - Because legacy `seed_baseline` rows carry `reconciliation_status = 'seed_baseline'`, they remain auditable in `payment_transactions` **without** double-counting against `legacy_opening_paid_paise`.
   - New collections via `/api/finance/payments` carry `reconciliation_status = 'verified'` and contribute directly to both `paid_amount_paise` and IST period cash collection summaries.

---

## 4. Verified Post-Migration Reconciliation Snapshot

Generated directly by `server/finance/reconcile.cjs` against live local MySQL (`atideto`) & live RTDB after Phase 1 stabilization:

| Domain | Metric | Observed Value |
|---|---|---|
| **MySQL Students (`students`)** | Total Records / Backfilled | `48` / `48` (`100%`) |
| | Assigned Expected Tuition (`fee_waived = 0`) | `3,540,000` paise (`₹35,400`) |
| | Opening & Collected Paid (`paid_amount_paise`) | `1,400,000` paise (`₹14,000`) |
| | Legacy Opening Component | `1,400,000` paise (`₹14,000`) |
| | Verified New Post-Migration Cash | `0` paise (`₹0`) |
| | Remaining Receivable (`outstandingPaise`) | `2,140,000` paise (`₹21,400`) |
| | Derived Status Breakdown | `Fully Paid`: `21`, `Payment Due`: `25`, `Fee Not Set`: `2`, `Waived`: `0` |
| **Ledger (`payment_transactions`)** | Total Migrated Rows | `15` (from `15` legacy `payments`) |
| | Confirmed Legacy Seed (`seed_baseline`) | `6` rows (`300,000` paise / `₹3,000`) |
| | Pending Legacy (`legacy_pending`) | `5` rows (`345,000` paise / `₹3,450`) |
| | Zero Bulk Adjustments (`ambiguous_zero_bulk`) | `4` rows (`0` paise) |
| **CRM Clients (`clients`)** | Total Accounts / Total Quoted Contract Value | `3` accounts / `195,000,000` paise (`₹19,50,000`) |
| | Verified Received Service Cash | `0` paise (`₹0`) |
| **Company Expenses (`company_expenses`)** | Active Rows | `0` (`₹0`) |
| **Live RTDB Delta Check** | Reachable / Students / Payments | `true` / `50` students / `51` payments / `0` expenses & revenue |
| | Cross-Store Comparison | `47` ID overlap (`31` fee mismatches), `1` SQL-only, `3` RTDB-only |

---

## 5. Pending Owner Review & Ambiguous Items (Preserved Safely)

No historical records were deleted automatically. Before Phase 2 go-live or production database cutover, the company team should review:

1. **Resolve the `31` SQL vs RTDB Student Balance Mismatches & `3` RTDB-only / `1` SQL-only Student Records:** Confirm whether RTDB's `12` Partial Paid + `5` Paid in Full entries represent newer offline admin edits or stale test data, then settle/adjust genuine offline payments via `POST /api/finance/payments` (with actual payment dates) or adjust fees via `PUT /api/finance/students/:id/fee`.
2. **Clarify `5` `legacy_pending` Payment Rows (`₹3,450`):** Confirm whether these student payments settled via cash/UPI or were superseded by later payments.
3. **Confirm Historical Client Collections:** The `3` CRM clients carry `₹19,50,000` in quoted contracts (`quotation_amount_paise`) and `₹0` received cash (`received_amount_paise`) in SQL, whereas RTDB `/erp_live/payments` holds `10 × ₹34,000` (`₹3,40,000`) historical seed payment items. Any genuine received client tranches should be posted cleanly via `POST /api/finance/revenue` (`sourceType: 'client_service'`).
4. **Lock RTDB Write Rules & Enable Production Environment Secrets:** Configure Firebase Realtime Database rules so client browsers cannot read/write sensitive ERP nodes directly without server API mediation, and set `JWT_SECRET`, `AUTH_TOKEN_SECRET`, `DB_SSL=true`, and optional `ADMIN_TOTP_SECRET` in production before running `npm run db:migrate`.
