# ATIDETO Technologies ERP — Finance Tracker Implementation Report

## 1. Implemented Routes

Protected mobile-first workspace routes mounted cleanly inside [src/App.tsx](file:///c%3A/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/App.tsx) via React lazy-loading (`CompanyFinanceWorkspace` -> [CompanyFinanceRouter.tsx](file:///c%3A/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/features/company-finance/CompanyFinanceRouter.tsx)) and guarded by `<ProtectedRoute requiredRole="finance">`:

- `/finance` — Redirects cleanly to `/finance/overview`
- `/finance/overview` — Primary financial overview dashboard ([FinanceOverviewPage.tsx](file:///c%3A/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/features/company-finance/pages/FinanceOverviewPage.tsx))
- `/finance/internships` — Internship batch payment overview ([InternshipBatchesPage.tsx](file:///c%3A/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/features/company-finance/pages/InternshipBatchesPage.tsx))
- `/finance/internships/:batchId` — Batch student payment roster using URL-encoded batch identifiers ([BatchStudentsPage.tsx](file:///c%3A/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/features/company-finance/pages/BatchStudentsPage.tsx))
- `/finance/expenses` — Segmented `[ My Expenses ] [ Company Expenses ]` workspace ([ExpensesPage.tsx](file:///c%3A/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/features/company-finance/pages/ExpensesPage.tsx))

Isolated layout handling: `isIsolatedPortal` in [src/App.tsx](file:///c%3A/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/App.tsx#L156-L163) includes `/finance`, hiding public marketing chrome (`Navigation`, `Footer`, `CookieBanner`, `FloatingLetsTalk`) so mobile bottom navigation renders unobstructed. Unauthenticated visits redirect to `/login` preserving `location` state and return automatically to the requested `/finance/...` route after login ([src/pages/Login.tsx](file:///c%3A/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/pages/Login.tsx)).

---

## 2. Completed Screens

- **Screen 1 — Financial Overview:** Answers received revenue, pending internship dues (explicitly labeled as an as-of batch balance rather than period earned revenue), active recorded expenses, member-wise spending breakdown (tappable drilldown), and provisional net cash position (`Received Revenue - Recorded Expenses`, distinguished clearly from approved-only ERP reporting). Supports Today, This Week, This Month (default), This Year, All Time, and Custom Date Range in `Asia/Kolkata` (`IST`), plus recent activity and quick-action launchers.
- **Screen 2 — Internship Payment Management:** Defaults to `Outstanding Payments` batches with switch to `All Batches`, month/enrollment filter, batch/college/domain search, and an informational banner surfacing unimported QR registrations (`qr_submissions` with `imported = 0`) as awaiting synchronization without creating duplicate students.
- **Screen 3 — Batch Student Payment List & Student Detail Drawer:** Shows Student Name, Student ID (`studentId`), Assigned Fee (or `Fee Not Set`), Confirmed Received, Outstanding Due, accessible Status Pill (`PaymentPill`), filter pills (`All Students`, `Pending`, `Partially Paid`, `Fully Paid`, `Fee Not Set`, `Waived`), search, and [StudentPaymentDetailSheet.tsx](file:///c%3A/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/features/company-finance/components/StudentPaymentDetailSheet.tsx) displaying payment transaction receipts, recording actor attribution, reversal actions (admin), and fee modification history.
- **Screen 4 — Record Student Payment:** Keyboard-safe mobile bottom sheet ([RecordPaymentSheet.tsx](file:///c%3A/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/features/company-finance/components/RecordPaymentSheet.tsx)) with student picker when opened from Overview quick action, `[Full Due]` / `[Custom Amount]` buttons, live Before -> After calculation preview, mandatory non-negative / non-overpayment validation, sticky submit CTA, and client idempotency key preservation across retries.
- **Screen 5 — Modify Assigned Student Fee (Admin Only):** Interactive sheet ([ModifyAssignedFeeSheet.tsx](file:///c%3A/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/features/company-finance/components/ModifyAssignedFeeSheet.tsx)) showing Original Fee -> Updated Fee preview, mandatory reason, optional fee waiver toggle, conditional resolution note when reducing assigned fee below collected amount (without generating fictional credits or erasing receipts), confirmation gate, and optimistic locking (`expectedVersion`).
- **Screen 6 — Expenses Management (`My Expenses` <-> `Company Expenses`):** Instant segmented toggle preserving the selected reporting period cleanly, reverse-chronological IST date-grouped entries, Company Member-wise summary cards, category progress bars, Member/Category/Status/Reason filters, and direct company expense separation (`DIRECT_COMPANY`).
- **Screen 7 & Section 17 — Quick Add Expense & Expense Detail/Modifications:** 4-field primary form (`Amount`, `Category` across 14 canonical categories, mandatory meaningful `Reason`, `Spending Date`) plus collapsible `Additional Details` (`Vendor`, `Method`, `Funding Source`, `Reimbursement Status`, optional `Supporting Receipt` PNG/JPG/WebP/PDF `<= 5 MB`, `Notes`). Detail drawer ([ExpenseDetailSheet.tsx](file:///c%3A/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/src/features/company-finance/components/ExpenseDetailSheet.tsx)) displays complete `finance_audit_logs` timeline plus admin Approve/Reject/Mark-Reimbursed/Void actions.

---

## 3. UI/UX Design Decisions

- **Design System:** Matches ATIDETO ERP light-surface typography and visual hierarchy (`#F7F8FA` background, `#FFFFFF` surface, `#17202D` primary ink/actions, `#667085` secondary labels, `#E5E7EB` hairline borders, `#167647` positive, `#9A650D` pending, `#B42318` negative). Tabular numerals (`tabular-nums`) keep all financial totals vertically aligned.
- **Accessible Statuses:** Payment and expense states pair distinct Lucide icons with text labels and border/background tint (`StatusPill`), avoiding color-only status indicators.
- **Mobile Ergonomics:** Primary touch targets maintain `>= 44px` height (verified `48px` nav targets in live viewport inspection); `MobileBottomSheet` pins form action footers cleanly with `pb-[max(0.75rem,env(safe-area-inset-bottom))]` above mobile keyboards and uses an opaque sibling backdrop overlay to avoid transparent frame flicker during sheet open transitions. Motion helpers respect `motion-reduce`.
- **Optional Receipt Policy Decision:** Preserving Phase 1 ERP behavior, supporting receipt uploads inside `QuickAddExpenseSheet` remain optional (`<= 5 MB`, PNG/JPG/WebP/PDF) inside collapsible `Additional Details`, preventing blocked routine field logging when Firebase Storage credentials/receipts are not attached while validating size/MIME strictly when attached.

---

## 4. Screenshots of Mobile and Desktop Layouts

Captured from live local Vite (`http://127.0.0.1:5173`) + MySQL Express API (`http://localhost:5000`) execution via Chromium Playwright after final fixes:

- Mobile Overview (`390x844`): [finance_mobile_overview.png](file:///C:/Users/KIRAN%20BALASO%20PATIL/.gemini/antigravity/brain/c15481d8-98a3-470d-a3fd-5644d1a52479/finance_mobile_overview.png)
- Mobile Quick Add Expense Bottom Sheet (`390x844`): [finance_mobile_add_expense.png](file:///C:/Users/KIRAN%20BALASO%20PATIL/.gemini/antigravity/brain/c15481d8-98a3-470d-a3fd-5644d1a52479/finance_mobile_add_expense.png)
- Mobile Company Expenses & Member Summary (`390x844`): [finance_mobile_expenses.png](file:///C:/Users/KIRAN%20BALASO%20PATIL/.gemini/antigravity/brain/c15481d8-98a3-470d-a3fd-5644d1a52479/finance_mobile_expenses.png)
- Mobile Internship Batches (`390x844`): [finance_mobile_internships.png](file:///C:/Users/KIRAN%20BALASO%20PATIL/.gemini/antigravity/brain/c15481d8-98a3-470d-a3fd-5644d1a52479/finance_mobile_internships.png)
- Mobile Record Student Payment Sheet with Preview (`390x844`): [finance_mobile_payment_sheet.png](file:///C:/Users/KIRAN%20BALASO%20PATIL/.gemini/antigravity/brain/c15481d8-98a3-470d-a3fd-5644d1a52479/finance_mobile_payment_sheet.png)
- Desktop Financial Overview (`1280x800`): [finance_desktop_overview.png](file:///C:/Users/KIRAN%20BALASO%20PATIL/.gemini/antigravity/brain/c15481d8-98a3-470d-a3fd-5644d1a52479/finance_desktop_overview.png)
- Desktop Two-Way Sync Inside Existing Admin ERP (`1280x800`): [finance_erp_sync.png](file:///C:/Users/KIRAN%20BALASO%20PATIL/.gemini/antigravity/brain/c15481d8-98a3-470d-a3fd-5644d1a52479/finance_erp_sync.png)

---

## 5. Component Architecture

```text
src/features/company-finance/
├── CompanyFinanceRouter.tsx        (Lazy route tree + cross-tab listener + global sheets)
├── components/
│   ├── CompanyFinanceLayout.tsx    (Responsive shell: desktop sidebar, mobile header & single bottom dock)
│   ├── MobileBottomSheet.tsx       (Keyboard-safe drawer / modal overlay)
│   ├── PeriodFilterBar.tsx         (IST timeframe presets + custom date inputs)
│   ├── QuickAddExpenseSheet.tsx    (Screen 7 quick creation & edit form)
│   ├── RecordPaymentSheet.tsx      (Screen 4 partial/full receipt collector)
│   ├── ModifyAssignedFeeSheet.tsx  (Screen 5 admin fee adjustment & waiver modal)
│   ├── StudentPaymentDetailSheet.tsx (Receipts + fee audit history + reversal trigger)
│   ├── ExpenseDetailSheet.tsx      (Section 17 details + audit log + approve/reject/void)
│   └── StateFeedback.tsx           (Skeleton, error/401/403 retry, accessible empty state, StatusPill)
├── pages/
│   ├── FinanceOverviewPage.tsx
│   ├── InternshipBatchesPage.tsx
│   ├── BatchStudentsPage.tsx
│   └── ExpensesPage.tsx
├── hooks/
│   └── useFinanceQueries.ts        (React Query queries/mutations scoped by actor key)
├── services/
│   └── financeService.ts           (Shared @/lib/financeApi adapters + optional receipt uploader)
├── validation/
│   └── financeSchemas.ts           (Paise parsing, payment/fee/expense validation helpers)
├── utilities/
│   └── formatters.ts               (IST ranges, INR formatters, accessible badge mappers)
└── types/
    └── finance.ts
```

---

## 6. API Integration

Consumes shared authenticated backend routes implemented in [server/finance/router.cjs](file:///c%3A/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/server/finance/router.cjs) & [server/finance/repository.cjs](file:///c%3A/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/server/finance/repository.cjs):
- `GET /api/finance/meta` — Timezone, 14 canonical expense categories, authenticated actor profile, computed capability flags (`permissions`), and bank-credential-stripped `members` list.
- `GET /api/finance/summary` — Authoritative IST period/all-time revenue, collections, pending balance, approved/pending/rejected expenses, and net totals.
- `GET /api/finance/activity` — Merged chronological feed of confirmed/reversed payments, recorded/reviewed expenses, and student fee changes.
- `GET /api/finance/batches` — Enrolled batches (with primary college/domain/outstanding counts) plus `awaitingSyncQrBatches`.
- `GET /api/finance/students` & `GET /api/finance/students/:studentId/payments`
- `POST /api/finance/payments`, `POST /api/finance/payments/:txnId/reverse`, `PUT /api/finance/students/:studentId/fee`
- `GET /api/finance/expenses` (with `scope=mine|company`, date, category, status, member, reason search), `POST /api/finance/expenses`, `PATCH /api/finance/expenses/:id`, `POST /api/finance/expenses/:id/review`, `DELETE /api/finance/expenses/:id`, `GET /api/finance/expenses/:id/history`, `GET /api/finance/expenses/member-summary`

---

## 7. Individual Expense Management

- `My Expenses` (default active toggle) fetches strictly `?scope=mine`, resolved server-side from the authenticated token (`spent_by_member_id` or `spent_by_email`) rather than trusting client-supplied identity strings.
- Shows member total (active non-rejected expenses), entry count, approval breakdown, reverse-chronological date groups, and allows members to edit/void only their own `pending_review` entries while keeping `approved` or `rejected` items locked cleanly.

---

## 8. Company Expense Management

- `Company Expenses` fetches `?scope=company` alongside `/api/finance/expenses/member-summary` and computes member-wise totals attributed to the member who incurred the spending (`spent_by_member_id`), distinct from who entered the record (`recorded_by_member_id`).
- Supports `DIRECT_COMPANY` expenses attributed to the company rather than an individual member, avoiding any double-counting between individual member totals and company totals, while retaining historical expenses incurred by inactive members.

---

## 9. Internship Payment Management

- Groups enrolled cohort students from `students` without duplicating student rows.
- Surfaces unimported QR intake rows separately (`awaitingSyncQrBatches` from `qr_submissions` where `imported = 0`).
- Enforces incremental append-only receipts in `payment_transactions`, maintaining partial receipt traceability (`₹600 + ₹200 + ₹200`), preventing overpayments/negative/zero/waived payments, and separating `Fee Not Set` students from overdue dues.

---

## 10. Financial Calculations

All KPI figures are derived server-side in integer **paise** ([server/finance/money.cjs](file:///c%3A/Users/KIRAN%20BALASO%20PATIL/Downloads/Atideto_official-main/server/finance/money.cjs) & `repository.cjs`):
- **Outstanding Due:** `SUM(GREATEST(0, assigned_fee_paise - paid_amount_paise))` where `fee_waived = 0 AND assigned_fee_paise IS NOT NULL`.
- **Received Revenue:** Confirmed verified internship receipts + client service revenue + other operating revenue (`certificate` revenue remains `₹0` unless independently charged to prevent double-counting), less reversals/refunds. Pending student balances never count as received revenue.
- **Recorded Expenses:** Approved + pending-review non-deleted company expenses. Rejected/voided expenses are tracked separately (`periodRejectedPaise`) and excluded from active spending totals. Reimbursing a member-personal expense updates `reimbursement_status` (`pending` -> `reimbursed`) cleanly without creating a second expense row.
- **Operational Net Position:** `periodVerifiedRevenuePaise - periodAllRecordedPaise` (provisional) and `periodVerifiedRevenuePaise - periodApprovedPaise` (approved-only ERP parity), explicitly labeled as non-audited operational net cash metrics.

---

## 11. Permission Implementation

- Server-side middleware (`authenticateWithDb`) and router checks (`getActorPermissions`) enforce:
  - Unauthenticated requests -> `401`
  - Student accounts without active staff membership -> `403`
  - Inactive/disabled staff rows (`is_active = 0` or suspended status) -> `403`
  - Read-only `viewer` role -> `403` on writes, `403` on `scope=company` / other-member itemized history
  - Non-admin `member` role -> `403` on member impersonation (`spentByMemberId` != self), `403` on fee edits, `403` on expense approve/reject, `403` on payment reversals, `403` on editing locked (`approved`/`rejected`) or other members' expenses
  - Zero banking credential exposure (`account_no`, `ifsc_code`, `upi_link`, `scanner_image` omitted in `listFinanceMembers`)
- Frontend route wrapper `<ProtectedRoute requiredRole="finance">` provides clean navigation guards without acting as the security authority.

---

## 12. Modified Files

**Created (Company Finance Workspace):**
- `src/features/company-finance/` (`CompanyFinanceRouter.tsx`, 8 components, 4 pages, `hooks/useFinanceQueries.ts`, `services/financeService.ts`, `validation/financeSchemas.ts`, `utilities/formatters.ts`, `types/finance.ts`)

**Updated (Phase 2 & 3 Backend, Routing, Sync & Integration):**
- `server/finance/money.cjs` — Canonical 14 expense categories + alias normalization (`normalizeExpenseCategory`)
- `server/finance/repository.cjs` — Batch college/domain/outstanding metadata, `listAwaitingSyncQrBatches`, anti-impersonation enforcement in `createExpense`, `DIRECT_COMPANY` & member-summary attribution, `listFinanceMembers`, `getExpenseHistory`, `getRecentFinanceActivity`, separated client/other/rejected KPI fields
- `server/finance/router.cjs` — Role capability flags in `/meta`, `/activity`, `/expenses/:id/history`, `scope=mine|company` server filtering and viewer access restrictions
- `server/finance/tests/finance.test.cjs` — Expanded test suite with Phase 2/3 tests 8, 9, and 10 (including live MySQL concurrency, QR awaiting-sync, attribution, reimbursement, and activity checks)
- `server/server.cjs` & `server/migrate.cjs` — Collation-safe cross-table SQL joins (`COLLATE utf8mb4_unicode_ci`) resolving `ER_CANT_AGGREGATE_2COLLATIONS` on `/api/payments` and staff/user backfill
- `src/lib/financeApi.ts` — Extended DTOs, cross-tab `broadcastFinanceMutation`, actor-scoped React Query keys, `/activity`, `/batches` awaiting-sync, `/expenses/:id/history`
- `src/components/layout/ProtectedRoute.tsx` — Added `'finance'` access guard preserving `state={{ from: location }}`
- `src/pages/Login.tsx` — Honored relative post-login return path (`resolveSafeReturnPath`) so `/finance` redirects return to `/finance` after login
- `src/App.tsx` — Lazy `/finance/*` routes, `isIsolatedPortal` isolation, automatic `['finance']` cache clear on auth state change
- `src/components/dashboard/AdminErpDashboard.tsx` & `src/components/dashboard/FinanceHub.tsx` — Direct `/finance` navigation entries in ERP sidebar, mobile drawer, and FinanceHub header
- `src/components/dashboard/admin/AdminErpContext.tsx` & `src/lib/qrStore.ts` — Bidirectional sync hooks (`atideto_finance_mutated`, `storage`, throttled `focus`, visible-tab 45s polling), guard against RTDB overwriting SQL finance state when authenticated, canonical `updateStudentAssignedFeeApi` sync in batch price updates, and QR import mutation broadcasts

---

## 13. Known Limitations

- `chrome_devtools` browser control could not attach because Chrome remote debugging (`DevToolsActivePort`) was unavailable on the local Windows host; automated Chromium Playwright testing ran headlessly instead. Physical-device soft keyboard resize behavior on iOS Safari / Android Chrome should be spot-checked on staging.
- Optional receipt upload integration targets Firebase Storage (`firebase/storage`); upload execution requires valid client Firebase Storage rules and active internet/Storage connectivity, so receipt file uploads were verified via TypeScript compilation & MIME/5MB validation logic rather than uploaded against live Storage buckets.
- Client CRM payment recording continues via `AdminRightDrawer` / `RevenueTab` inside `/admin` and feeds `/finance` overview totals (`Client Service Revenue`); a dedicated CRM invoice/payment form inside `/finance` itself was kept out of scope cleanly.
- No React component unit test runner (e.g., Vitest / Testing Library) exists in `package.json`; UI behaviors were verified via production builds, TypeScript static typing, backend integration tests, and Chromium Playwright E2E scripts.
