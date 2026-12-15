# ATIDETO Technologies ERP — Finance Tracker Synchronization Report

## 1. Authoritative Financial Source

Both the existing ATIDETO Admin ERP and the `/finance` mobile workspace share one canonical server backend (`/api/finance/*` and authenticated MySQL endpoints in `server/`) backed by local/staging InnoDB database tables:
- `students` — Master candidate registry storing `assigned_fee_paise`, `paid_amount_paise`, `legacy_opening_paid_paise`, `fee_waived`, `fee_version`, and derived `payment_status`.
- `payment_transactions` — Append-only cash ledger storing internship fee receipts, client service revenue, other operating revenue, and reversal/refund pairs with `idempotency_key` deduplication.
- `company_expenses` — Normalized operational expense table storing `spent_by_member_id` (or `'DIRECT_COMPANY'`), `recorded_by_member_id`, `funding_source`, `reimbursement_status`, `status` (`pending_review`, `approved`, `rejected`), optimistic lock `version`, and soft-delete marker `deleted_at`.
- `student_fee_history` — Audit trail capturing every fee modification, waiver toggle, resolution note, actor, and timestamp without touching prior payment receipts.
- `finance_audit_logs` — Cross-entity immutable modification log queried by `/api/finance/expenses/:id/history` and financial audit reviews.

---

## 2. Existing ERP Integration Points

Updated and connected without altering unrelated cohort operations:
- [AdminErpContext.tsx](file:///c:/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/components/dashboard/admin/AdminErpContext.tsx):
  - Authoritative SQL synchronization in `syncAllDataFromDb` fetches `/api/students`, `/api/payments`, `/api/finance/expenses`, and `/api/finance/revenue`.
  - Fixed RTDB realtime listener (`subscribeToCloudSync`) so legacy RTDB `payments`/`expenses`/`revenue` snapshots are ignored whenever an authenticated MySQL session token is active (`if (!hasAuthToken())`), preventing stale RTDB state from overwriting SQL data.
  - Updated `handleUpdateBatch` so batch fee edits invoke canonical `updateStudentAssignedFeeApi` per affected student alongside non-fee metadata updates and emit cross-tab sync broadcasts.
  - Added listeners for `'atideto_finance_mutated'`, `'storage'` (`atideto_finance_sync_ts`), throttled window `'focus'`, and 45s visible-tab polling so updates made in `/finance` propagate into `/admin` automatically.
- [AdminErpDashboard.tsx](file:///c:/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/components/dashboard/AdminErpDashboard.tsx) & [FinanceHub.tsx](file:///c:/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/components/dashboard/FinanceHub.tsx):
  - Added direct React Router links (`Finance Tracker` in sidebar/mobile drawer and `Mobile Tracker` pill in `FinanceHub`) to `/finance`.
- [ExpensesTab.tsx](file:///c:/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/components/dashboard/ExpensesTab.tsx), [RevenueTab.tsx](file:///c:/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/components/dashboard/RevenueTab.tsx), [AdminRightDrawer.tsx](file:///c:/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/components/dashboard/admin/AdminRightDrawer.tsx):
  - Persist through `financeApi.ts` canonical endpoints (`createExpenseApi`, `updateExpenseApi`, `reviewExpenseApi`, `deleteExpenseApi`, `recordStudentPaymentApi`, `updateStudentAssignedFeeApi`, `recordServiceRevenueApi`), which automatically emit `broadcastFinanceMutation(...)`.

---

## 3. Finance Tracker Integration Points

- [useFinanceQueries.ts](file:///c:/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/features/company-finance/hooks/useFinanceQueries.ts) wraps all React Query calls and mutations with:
  - `refetchOnWindowFocus: true`, `refetchOnReconnect: true`, `refetchInterval: 45_000` (`refetchIntervalInBackground: false`)
  - Targeted cache invalidation per mutation (`useFinanceInvalidator`)
  - Global cross-tab/cross-route sync (`useFinanceCrossTabSync`) listening to `'atideto_finance_mutated'`, `'storage'`, and `'atideto_auth_change'`
- [financeApi.ts](file:///c:/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/lib/financeApi.ts) broadcasts every successful financial write via `broadcastFinanceMutation(...)`.

---

## 4. QR Registration Integration

- Public QR submission endpoints store rows cleanly in `qr_campaigns` and `qr_submissions` (`server/qrHandlers.cjs`).
- Importing QR submissions (`importQrCampaignSubmissionsApi` in [src/lib/qrStore.ts](file:///c:/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/lib/qrStore.ts)) persists SQL `students` rows using configured campaign fees while preserving pre-existing `assigned_fee_paise` overrides and confirmed `paid_amount_paise` balances (`preservedFinancialsCount`), and triggers `broadcastFinanceMutation('qr_imported')`.
- Submissions in `qr_submissions` where `imported = 0 AND (student_id IS NULL OR student_id = '')` are queried cleanly via `listAwaitingSyncQrBatches` and displayed in `/finance/internships` as `QR Registrations Awaiting ERP Sync` without fabricating duplicate student records or revenue entries.

---

## 5. Student Payment Synchronization

- Direction 1 (`/finance` -> ERP): Recording a partial or full payment in `RecordPaymentSheet` writes atomically inside an InnoDB transaction (`recordStudentPayment`), updates `students.paid_amount_paise` & `payment_status`, increments `fee_version`, broadcasts `payment_recorded`, and invalidates summary/batches/students/activity caches. `AdminErpContext` receives the event (via DOM event, `storage` sync, focus, or visible-tab poll) and updates ERP Student Directory & Finance Hub ledgers cleanly.
- Direction 2 (ERP -> `/finance`): Updating bulk student fees/payments in `StudentFeesTab` or `AdminRightDrawer` triggers the same `updateStudentAssignedFeeApi` / `recordStudentPaymentApi` backend flow and invalidates `/finance` React Query caches immediately upon return or across open browser tabs.

---

## 6. Expense Synchronization

- Verified interactively in headless Chromium E2E:
  1. Recording ₹350 (`Food & Snacks` · `"Browser E2E snacks test"`) inside mobile `/finance/expenses` persisted immediately to MySQL `company_expenses` and rendered on reload and inside ERP `/admin` -> `Finance Hub` -> `Expenses` without manual sync.
  2. Approving that same expense inside ERP `/admin` (`reviewExpenseApi`) immediately synchronized back into `/finance/expenses` displaying the `Approved` status pill when navigating back via `Mobile Tracker`.

---

## 7. Multi-User Concurrency Results

- Verified with simultaneous `Promise.allSettled` execution against local InnoDB (`test #10` in [finance.test.cjs](file:///c:/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/server/finance/tests/finance.test.cjs)):
  - Row locking (`SELECT ... FOR UPDATE`) plus optimistic `fee_version` checks ensure that when two authorized company members attempt to collect the same student's ₹1,000 remaining due concurrently with `expectedVersion = 1`, **exactly one** collection succeeds (`paid_amount_paise = 100000`, `fee_version = 2`) and the stale second write is rejected cleanly (`VERSION_CONFLICT` / overpayment guard), leaving paid balance at ₹1,000 rather than ₹2,000.
  - Simultaneous multi-member expense inserts (`Member A ₹350` + `Member B ₹500`) both persist cleanly with isolated original attribution (`spent_by_member_id`) and company total increasing accurately by ₹850.

---

## 8. Duplicate Transaction Prevention

- Client mutation layers (`RecordPaymentSheet`, `QuickAddExpenseSheet`) generate a stable UUID-backed `idempotencyKey` (`generateIdempotencyKey`) once per transaction intent and reuse that key across retry attempts on ambiguous network failures.
- Server tables enforce `UNIQUE KEY` constraints on `payment_transactions.idempotency_key` and `company_expenses.idempotency_key`, returning HTTP `200` (`idempotentReplay: true`) with the already-committed record instead of inserting duplicate rows.
- Double-submit prevention disables confirm buttons (`mutation.isPending`) throughout active network flight.

---

## 9. Cache Invalidation

- `FINANCE_QUERY_KEYS` in [src/lib/financeApi.ts](file:///c:/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/lib/financeApi.ts) namespaces every protected React Query key by `getFinanceActorScope()` (`memberId:email`) so one member's cached dataset is never read under another session.
- Signing out (`handleLogout`) and `atideto_auth_change` events in both [src/App.tsx](file:///c:/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/App.tsx) and [useFinanceQueries.ts](file:///c:/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/features/company-finance/hooks/useFinanceQueries.ts) invoke `queryClient.removeQueries({ queryKey: ['finance'] })` immediately.
- Mutations invalidate only affected finance subkeys (`summary`, `activity`, `batches`, `students`, `expenses`, `memberSummary`, item history) rather than flushing unrelated public/catalogue queries.

---

## 10. Data Consistency Verification

- Live MySQL collation verification uncovered and resolved `ER_CANT_AGGREGATE_2COLLATIONS` on `GET /api/payments` (`LEFT JOIN students s ON s.student_id COLLATE utf8mb4_unicode_ci = pt.student_id COLLATE utf8mb4_unicode_ci` in [server/server.cjs](file:///c:/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/server/server.cjs#L2243-L2249) and [server/migrate.cjs](file:///c:/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/server/migrate.cjs#L129-L131)).
- Verified integer paise parity across Summary KPI tiles, Revenue Breakdown, Expense Policy Breakdown, Batch Cards, and ERP `ExpensesTab` & `StudentFeesTab` with zero HTTP `500` errors during browser E2E execution.

---

## 11. Actual Synchronization Behavior

- Within the same browser origin/device: cross-route updates propagate near-instantly via custom DOM `atideto_finance_mutated` events and React Query invalidation; across separate tabs in the same browser via `localStorage` `storage` events (`atideto_finance_sync_ts`).
- Across separate devices/phones (where browser storage events are separate): synchronization occurs immediately on screen/route navigation, browser window focus (`refetchOnWindowFocus: true`), network reconnect, explicit refresh tap, or up to a `45s` visible-tab polling window (no WebSockets introduced).

---

## 12. Remaining Integration Risks

- Legacy ERP batch editing (`AdminErpContext.handleUpdateBatch`) still syncs per-student fee updates sequentially over `updateStudentAssignedFeeApi` per batch member; very large batches (`100+` students) should eventually be backed by a transactional server bulk-fee endpoint to improve speed and atomicity.
- Client CRM updates (`AdminRightDrawer` direct student fee/payment actions work via canonical SQL endpoints cleanly; general CRM `updateClientInDb` project status/quotation edits do not automatically create revenue entries until a verified `recordServiceRevenueApi` transaction is recorded, which avoids fake anticipated revenue, though staff must remember to log actual receipts via Client Payment recording).
- Multi-device updates do not push sub-second server-sent events; two concurrent screens can show values up to `45s` stale between interactions until focus/refresh, mitigated safely on write by server-side `FOR UPDATE` locking and `expectedVersion` (`409 VERSION_CONFLICT`) guards.
