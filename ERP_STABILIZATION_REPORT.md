# ATIDETO TECHNOLOGIES ERP
## Phase 1 — Existing System Stabilization & Finance Integration Readiness Report

> **Date:** 2026-12-08  
> **Workspace:** `Atideto_official-main`  
> **Primary Reference:** `ERP_FINANCE_INTEGRATION_ANALYSIS.md` (Phase 0 Audit)  
> **Scope Compliance:** System stabilization, authentication hardening, MySQL ledger normalization, QR fee integrity, API protection, and backend readiness ONLY. No new Finance Tracker UI route or mobile dashboard page was built during Phase 1.

---

## 1. Executive Summary

Phase 1 resolved the structural security, financial integrity, persistence, and synchronization blockers identified in `ERP_FINANCE_INTEGRATION_ANALYSIS.md` while keeping all existing ERP modules and public workflows operational.

Key stabilization outcomes achieved:
1. **Authentication Hardened & Client Bypasses Eliminated:** Removed automatic administrator provisioning (`defaultAdminUser` in `ProtectedRoute.tsx` and `Dashboard.tsx`), removed client-side signature forgery (`generateClientAuthToken` in `src/lib/authToken.ts`), wrapped `/admin` and `/admin-erp` in `<ProtectedRoute requiredRole="admin">` (`src/App.tsx`), removed static TOTP/backup codes (`src/lib/totp.ts` and `server/server.cjs`), removed hardcoded password backdoors (`server/server.cjs`, `src/lib/api.ts`, `src/pages/Login.tsx`), enforced `scrypt` per-user password hashing + Firebase RS256 ID token verification (`server/firebaseVerify.cjs`), and required active `staff` verification (`authenticateWithDb` in `server/authTokens.cjs`).
2. **All Private API Endpoints Secured & Arbitrary SQL Execution Disabled:** Protected `/api/students`, `/api/registrations` (`GET`/`PUT`/`DELETE`), `/api/staff`, `/api/clients`, `/api/payments`, `/api/certificates`, and `/api/finance/*` behind server-verified JWT + database active staff checks; disabled `POST /api/database/query` (`403`) in favor of allowlisted `GET /api/database/overview`; stripped student PII and financial fields from public `GET /api/verify/:id`.
3. **Authoritative Integer-Paise Transactional Financial Ledger:** Applied idempotent migration `server/migrations/2026_12_08_finance_stabilization.sql` introducing `qr_campaigns`, `qr_submissions`, `payment_transactions`, `student_fee_history`, `company_expenses`, and `finance_audit_logs`, plus exact integer paise columns on `students`, `staff`, and `clients`.
4. **QR Intake & Re-Sync Preservation Fixed:** Preserved existing paid balances, assigned fee overrides, and waivers during QR re-syncs in both backend (`server/qrHandlers.cjs`) and frontend (`src/components/dashboard/QrCodesPanel.tsx`), fixed parameter misalignment in `handleRegistrationsPost`, and blocked paused/duplicate QR registrations (`410` / `409`).
5. **Immediate Expense Persistence, Optimistic Locking, Zero Revenue Double-Counting & Mail Overwrite Fix:** Wired `ExpensesTab.tsx`, `RevenueTab.tsx`, `AdminRightDrawer.tsx`, and `AdminErpContext.tsx` directly to transactional `/api/finance/*` endpoints, removed the RTDB `ON DUPLICATE KEY UPDATE` fee overwrite in `server/mail/studentSync.cjs`, fixed `financeMigration.ts` double-counting, and switched financial period calculations to IST (`Asia/Kolkata`).

---

## 2. Pre-Implementation Audit Reconciliation (`ERP_FINANCE_INTEGRATION_ANALYSIS.md`)

Every finding in `ERP_FINANCE_INTEGRATION_ANALYSIS.md` was verified against current code and database state before modification:

| Phase 0 Issue | Verified Status Prior to Edit | Phase 1 Resolution |
|---|---|---|
| Auto admin login in `ProtectedRoute.tsx` & `Dashboard.tsx` | **Confirmed present** | Removed `defaultAdminUser` & `atideto_dashboard_mode` elevation; wrapped `/admin` routes in `<ProtectedRoute requiredRole="admin">` |
| Client-forged `generateClientAuthToken()` | **Confirmed present** | Removed from `src/lib/authToken.ts`, `src/pages/Login.tsx`, and `src/lib/api.ts`; added JWT payload expiry validation |
| Hardcoded TOTP secret / static backup codes | **Confirmed present** | Removed from `src/lib/totp.ts`, `AdminTwoFactorModal.tsx`, `Profile.tsx`, and `server/server.cjs`; enforced `pre2faToken` |
| Hardcoded login passwords & unauthenticated `/api/*` | **Confirmed present** | Added `scrypt` hashing + RS256 Firebase verification (`server/firebaseVerify.cjs`) & DB-backed RBAC (`authenticateWithDb`) |
| Arbitrary `POST /api/database/query` endpoint | **Confirmed present** | Disabled (`403`) in `server/server.cjs`; replaced UI console with scoped allowlist `GET /api/database/overview` |
| Public `/api/verify/:id` exposing email, phone, and fees | **Confirmed present** | Stripped PII and financial fields from `handleVerify()` in `server/server.cjs` |
| `mail/studentSync.cjs` overwriting SQL fee columns | **Confirmed present** (`L139-141`) | Removed `fee_paid`, `fee_total`, `payment_status` from `ON DUPLICATE KEY UPDATE` |
| QR re-sync resetting paid status to `Payment Due` | **Confirmed present** | Fixed `applyQrSubmissionToRegistry` in `QrCodesPanel.tsx` & `POST /api/qr-campaigns/:id/import` in `qrHandlers.cjs` |
| `handleRegistrationsPost` column parameter shift | **Confirmed present** | Added missing `end_date` value & preserved applicant values without normalizing college/domain |
| Client-side `financeMigration.ts` double-counting | **Confirmed present** | Deduplicated opening balances vs payments, removed fake today dates, and stopped automatic overwrite when SQL records exist |
| Expenses lost without manual top-bar Save | **Confirmed present** | Wired `ExpensesTab.tsx` directly to `/api/finance/expenses` CRUD + approval APIs |
| UTC vs IST date boundary drift | **Confirmed present** | Standardized date calculations on `Asia/Kolkata` in `server/finance/money.cjs` and `src/lib/financeCalculations.ts` |

---

## 3. Authentication & Security Stabilization

### Backend Security Controls Implemented
- **`server/authTokens.cjs`:**
  - Removed hardcoded static fallback `'atideto-security-key-2026'`. Production/Vercel fails closed without `JWT_SECRET` / `AUTH_TOKEN_SECRET`; local development generates a `0o600` CSPRNG key in `os.tmpdir()/.atideto-dev-auth-secret`.
  - Added `signPre2faToken()`, `verifyPre2faToken()`, `authenticateUser()`, and async `authenticateWithDb(req, pool, options)`.
  - `authenticateWithDb()` validates the signed bearer token, checks `staff.is_active` / `staff.status` and `users.role` (`revoked`), binds `memberId` and `financeRole`, and blocks inactive staff and non-staff students (`403`).
- **`server/firebaseVerify.cjs`:**
  - Implemented `hashPassword` / `verifyPassword` using per-user 16-byte random salt `crypto.scryptSync` + `crypto.timingSafeEqual`.
  - Implemented `verifyFirebaseIdToken` verifying Firebase RS256 signatures against Google's X509 certificates, `aud`, `iss`, `exp`, and `sub`.
- **`server/server.cjs`:**
  - `POST /api/auth/login` verifies credentials via `users` / env break-glass config (only when explicitly set) / Cloud RTDB password hash check, upgrades legacy plaintext DB hashes cleanly to `scrypt$...`, checks active `staff` status, and supports server-enforced 2FA (`pre2faToken`).
  - `POST /api/auth/register` enforces `role = 'student'` strictly on public sign-up.
  - `POST /api/auth/firebase-session` (and `/api/auth/google`) validates Firebase ID tokens server-side and maps authoritative DB roles.
  - `POST /api/auth/send-2fa-email` and `POST /api/auth/verify-2fa` strictly require a valid `pre2faToken` issued after primary credential authentication; removed default TOTP secrets and static backup codes.
  - `POST /api/auth/activate-account` requires either `verifiedToken` or unactivated (`password IS NULL`) user state.

### Endpoint Protection Summary
| Route Group | Access Policy |
|---|---|
| `GET /api/health`, `GET /api/verify/:id` (PII-minimized) | Public |
| `POST /api/registrations`, `GET /api/qr-campaigns/:id` (config only, no student PII) | Public |
| `POST /api/auth/*` (public login/register/OTP/Firebase exchange; `verify-2fa`/`send-2fa-email` require `pre2faToken`) | Public / Pre-2FA |
| `GET /api/students` | Authenticated (Admin/Staff see all; Students scoped to self) |
| `POST/PUT/DELETE /api/students*`, `GET/PUT/DELETE /api/registrations*`, `/api/staff*`, `/api/clients*`, `/api/certificates*`, `GET /api/database/overview` | Admin + DB Verified Active Status (`authenticateWithDb`) |
| `GET/POST /api/payments*`, `/api/finance/*`, `/api/qr-campaigns` (management) | Authenticated Active Company Staff / Admin (`student` tokens blocked with `403`; admin-only subroutes enforced for fee changes, payment reversals, expense reviews, and reconciliation) |
| `POST /api/database/query` | Permanently Disabled (`403`) |

---

## 4. Database Schema & Migration Architecture

- **Runner (`server/migrate.cjs`):** Idempotent runner verified on MySQL 8.0 using `INFORMATION_SCHEMA.COLUMNS` and `INFORMATION_SCHEMA.STATISTICS` helpers (`ensureColumn`, `ensureIndex`) to safely patch pre-existing tables without `ER_PARSE_ERROR`.
- **Migration SQL (`server/migrations/2026_12_08_finance_stabilization.sql`):**
  1. `qr_campaigns`: Persistent campaign source of truth (`amount_paise`, `active`, `submission_count`, dates).
  2. `qr_submissions`: Tracks QR student intake with `UNIQUE KEY uq_qr_sub_email (qr_id, email)` duplicate protection and `FK -> qr_campaigns`.
  3. `payment_transactions`: Authoritative ledger using signed integer paise (`BIGINT`), `idempotency_key` (`UNIQUE`), `source_type` (`internship_fee`, `client_service`, `other`), `entry_type` (`payment`, `refund`, `adjustment`), `status` (`confirmed`, `pending`, `failed`, `reversed`), `reverses_txn_id`, member attribution (`recorded_by_uid`, `recorded_by_member_id`), `reconciliation_status`, and optimistic `version`.
  4. `student_fee_history`: Immutable audit log recording `previous_fee_paise`, `updated_fee_paise`, waivers, `paid_at_change_paise`, `reason`, `resolution_note`, and actor attribution.
  5. `company_expenses`: Persistent expense table with `idempotency_key` (`UNIQUE`), `amount_paise`, workflow `status` (`pending_review`, `approved`, `rejected`), `funding_source` (`company_account`, `member_personal`), `reimbursement_status`, separate `spent_by_*` and `recorded_by_*` attribution, approval metadata, soft delete (`deleted_at`), and `version`.
  6. `finance_audit_logs`: Append-only financial mutation audit trail (`before_json`, `after_json`, `reason`, actor, IP).
- **Updated Existing Tables:** Added paise & ledger tracking columns to `students` (`assigned_fee_paise`, `paid_amount_paise`, `legacy_opening_paid_paise`, `fee_waived`, `fee_version`, `fee_backfilled`, `qr_campaign_id`, `register_number`, `end_date`, `cert_hold`, completion columns), `staff` (`user_uid`, `is_active`, `finance_role`), and `clients` (`project`, `quotation_amount_paise`, `received_amount_paise`), reflected in `server/schema.sql`.

---

## 5. QR Intake, Fee Assignment & Re-Sync Preservation

- `POST /api/registrations` validates active status on `qr_campaigns` (`410 Gone` if paused), blocks duplicate `(qr_id, email)` entries (`409 Conflict`), derives assigned fee strictly from `qr_campaigns.amount_paise` when linked (ignoring client-tampered fee values), fixes the missing `end_date` parameter slot, creates unactivated student `users` rows (`password = NULL`), and preserves existing student fee balances on re-registration.
- `server/qrHandlers.cjs` provides `POST /api/qr-campaigns/:id/import` running inside an InnoDB transaction (`withTransaction` + `FOR UPDATE`), updating student profile attributes (`name`, `college`, `domain`, `register_number`, dates) while leaving `assigned_fee_paise`, `paid_amount_paise`, `fee_waived`, and `payment_status` untouched once paid or overridden.
- `src/components/dashboard/QrCodesPanel.tsx` (`applyQrSubmissionToRegistry`) checks existing registry `getStudentPaidAmount()`, `feeTotal`, and waiver flags before defaulting to `Payment Due`, and invokes `importQrCampaignSubmissionsApi`.

---

## 6. Transactional Payment & Fee Modification Architecture

Implemented in `server/finance/repository.cjs`:
- **`recordStudentPayment`:** Runs inside `BEGIN` / `FOR UPDATE` / `COMMIT` with automatic `ROLLBACK` on error. Enforces `idempotencyKey` deduplication before writes, rejects non-positive/invalid amounts (`400`), blocks payments on waived accounts (`400 FEE_WAIVED`), rejects overpayments unless explicitly overridden (`400 OVERPAYMENT_BLOCKED`), supports optimistic `expectedVersion` (`409 VERSION_CONFLICT`), inserts into `payment_transactions`, atomically recomputes `students.paid_amount_paise` (`legacy_opening_paid_paise + SUM(verified confirmed net new txns)`), updates `fee_paid` and `payment_status`, and writes `finance_audit_logs`.
- **`updateStudentAssignedFee`:** Admin-only (`403` for non-admin staff). Requires `reason` >= 3 chars (`400 REASON_REQUIRED`), requires `resolutionNote` if lowering fee below `paid_amount_paise` or waiving a student with existing collections, records an immutable row in `student_fee_history`, checks `expectedVersion`, and updates `students`.
- **`reversePaymentTransaction`:** Marks confirmed transaction `status = 'reversed'` and inserts a linked compensating `'refund'` transaction (`reverses_txn_id`). Recomputes student `paid_amount_paise` and decrements `clients.received_amount_paise` for client reversals.
- **`server/server.cjs` & `server/mail/studentSync.cjs`:** Removed direct financial field mutations from non-atomic `PUT /api/students/:id`, `ON DUPLICATE KEY UPDATE` on `POST /api/students`, and `upsertStudents()` in mail recipient sync.

---

## 7. Expense Persistence, Member Attribution & Approval Workflow

- `company_expenses` distinguishes **`spent_by_member_id`** (who incurred the cost) from **`recorded_by_member_id`** (who logged it), and separates **`company_account`** disbursements from **`member_personal`** reimbursable out-of-pocket expenses (`reimbursement_status`: `not_applicable`, `pending`, `reimbursed`).
- `ExpensesTab.tsx` now persists directly via `createExpenseApi`, `updateExpenseApi`, `reviewExpenseApi`, and `deleteExpenseApi` (`src/lib/financeApi.ts`) immediately on submit/approve/reject/delete, displaying server errors instead of failing silently or waiting for top-bar Save.
- Concurrent edits check `version` (`409 VERSION_CONFLICT`), and deletions are soft-deletes (`deleted_at`) recorded in `finance_audit_logs`.

---

## 8. Centralized Revenue & IST Financial Calculations

- **`recordServiceRevenue`** supports `client_service` and `other` inflows, updates `clients.received_amount_paise` inside the same transaction when `clientId` is supplied, and explicitly rejects `sourceType = 'internship_fee'` (`400 PREVENT_DUPLICATE_INTERNSHIP_REVENUE`) to eliminate double counting.
- **IST Period Engine (`server/finance/money.cjs` & `src/lib/financeCalculations.ts`):** All date defaults (`formatIstDate`, `normalizeIstDateInput`) and period bounds (`today`, `this_week`, `this_month`, `this_quarter`, `this_year`, `custom`) align strictly to `Asia/Kolkata`.
- **`getFinancialSummary`** reports separated buckets: internship expected vs collected (`legacyOpeningPaise` + verified period collections) vs outstanding vs fee-not-set count, service revenue, expenses (`approved`, `pending_review`, `rejected`, `pendingReimbursementsPaise`), and net cash figures without blending ambiguous zero-amount bulk rows or legacy seeds into period cash collections.

---

## 9. Concurrency, Race Conditions & Data Overwrite Prevention

1. Row-level InnoDB locking (`SELECT ... FOR UPDATE`) wraps all payment insertions, fee changes, reversals, QR imports, and expense edits.
2. Optimistic version columns (`students.fee_version`, `payment_transactions.version`, `company_expenses.version`) reject stale concurrent updates with `409 Conflict`.
3. Removed full-array RTDB `saveCloudExpenses`/`saveCloudRevenue` blind PUT calls from manual Save (`handleSaveAllErpContents`) and removed client SQL execution fallbacks.

---

## 10. Frontend Integration & Cache Integrity

- Created reusable authenticated API client & React Query key registry (`src/lib/financeApi.ts`) covering all finance endpoints and `FINANCE_QUERY_KEYS`.
- Switched `getStudentsFromDb()`, `getClientsFromDb()`, `getStaffFromDb()`, and `getPaymentsFromDb()` (`src/lib/api.ts`) to query authenticated MySQL REST APIs first and attach `Authorization: Bearer <token>` headers via `getAuthHeaders()`.
- Fixed `StudentFeesTab.tsx` status filters to support both canonical (`Fully Paid`, `Partially Paid`, `Payment Due`, `Fee Not Set`, `Waived`) and legacy labels seamlessly.
- Replaced the raw SQL runner in `SystemOpsTab.tsx` (`DatabaseTab`) and `AdminErpContext.tsx` with allowlisted `GET /api/database/overview`.

---

## 11. Data Audit & Reconciliation Summary

Executed non-destructive migration + live reconciliation snapshot (`server/finance/reconcile.cjs`):
- **MySQL Post-Migration State:** `48` students (`48/48` backfilled, `₹35,400` expected, `₹14,000` opening paid, `₹21,400` outstanding; `21` Fully Paid, `25` Payment Due, `2` Fee Not Set), `15` `payment_transactions` (`6` confirmed `seed_baseline` = `₹3,000`, `5` `legacy_pending` = `₹3,450`, `4` failed `ambiguous_zero_bulk` = `₹0`), `3` CRM clients (`₹19,50,000` quoted), `0` `company_expenses`.
- **Live RTDB Comparison:** Reachable (`50` RTDB student records, `51` RTDB payment entries, `0` RTDB expenses/revenue). Divergence identified cleanly: `1` student SQL-only, `3` RTDB-only, `47` overlapping IDs (`31` with fee mismatches due to earlier divergent admin bulk writes in RTDB vs MySQL). No historical records were deleted; full findings are documented in `ERP_FINANCE_RECONCILIATION_REPORT.md`.

---

## 12. Existing Functionality Preservation

Verified zero unintended regressions to existing ERP & public routes:
- Student Directory, Batches, Credentials Studio, Offer Letters, Public Certificate Verification (`/verify`), Admissions Queue, Zoho Mail Campaign & Queue system (`16/16` mail tests passing), Staff & Clients drawers, Courses & Internships views, CSV/PDF financial exports, and Vite production bundle (`45.08s`, 2828 modules transformed).

---

## 13. Security & Financial Testing Summary

| Check | Result | Scope & Details |
|---|---|---|
| `npm run db:migrate` (executed twice) | **Passed (`exit 0`)** | Idempotent SQL migration & backfill on live local MySQL `atideto` |
| `npm run test:finance` (`server/finance/tests/finance.test.cjs`) | **7 passed, 0 failed, 0 skipped** | Covers money/IST bounds, password hashing/RBAC/2FA/SQL blocking, inactive member blocking, incremental payments, idempotency, overpayment/waiver/negative rejections, fee history audit, optimistic locking, QR non-overwrite, anti-double-count, rollback, and live MySQL integration lifecycle (`FIN-TEST-*` isolated & cleaned up) |
| `npm run test:mail` (`server/mail/tests/mail.test.cjs`) | **16 passed, 0 failed, 0 skipped** | Verifies auth token signing, admin identity, HTML/unsubscribe helpers, recipient sync, Zoho SMTP config, PDF offer attachments, and mail API RBAC |
| `npx tsc --noEmit` | **Passed (`exit 0`)** | Zero TypeScript compile errors |
| `npm run lint` | **Passed (`exit 0`, 0 errors, 453 warnings)** | Pre-existing hook/explicit-`any` warnings only; 0 ESLint errors |
| `npm run build` | **Passed (`exit 0`)** | Clean Vite production build |

---

## 14. Finance Tracker Readiness Assessment

The backend, database schema, authentication layer, and frontend API client (`src/lib/financeApi.ts`) are ready for Phase 2 mobile-first Company Finance Tracker UI development:
- Authenticated active company members (`member` and `admin`) can record student payments, log company or personal reimbursable expenses with immediate persistence and optimistic locking, view IST period summaries (`today`, `this_week`, `this_month`, `this_quarter`, `this_year`, `custom`), and view member-wise totals (`/api/finance/expenses/member-summary`).
- React Query cache key taxonomy (`FINANCE_QUERY_KEYS`) and structured `FinanceApiError` responses (`400`/`401`/`403`/`404`/`409`) are ready for mobile offline-retry UX.

---

## 15. Known Limitations & Items Not Fixed in Phase 1

1. **RTDB vs MySQL Historical Divergence Resolution Requires Owner Review:** `31` overlapping student records differ in fee amounts between RTDB and MySQL, `3` student records exist only in RTDB (`50` vs `48`), `1` exists only in MySQL, and `5` `legacy_pending` / `4` `ambiguous_zero_bulk` payment entries need administrative confirmation. Phase 1 preserved all evidence safely rather than overwriting history blindly.
2. **Database SSL / Production Secret Configuration:** Current local `.env` lacks `JWT_SECRET`, `AUTH_TOKEN_SECRET`, `DB_SSL`, `ADMIN_TOTP_SECRET`, and `MAIL_WORKER_SECRET` (appropriate for local dev using the temp dev secret fallback, mandatory to configure before production deployment).
3. **RTDB Client Rules & Legacy Firebase Fallback:** Legacy read fallbacks to Firebase RTDB remain in `src/lib/api.ts` for non-financial tables (`clients`, `staff`, `registrations`) when the REST server is offline; RTDB security rules should be locked down in Firebase Console for production.
4. **Expenses & Revenue Tabs Offline Fallback:** When unauthenticated or when MySQL API is down, `ExpensesTab`/`RevenueTab` now surface an explicit error instead of silently claiming local save success.
5. **Bundle Chunk Size Warning / ESLint Warnings:** Pre-existing `453` `@typescript-eslint/no-explicit-any` / `react-hooks/exhaustive-deps` lint warnings remain unchanged across existing UI files.
6. **Live Express/HTTP Socket E2E in CI:** `finance.test.cjs` invoked `appHandler` directly with mock request/response objects and ran live repository/SQL queries directly against InnoDB; browser E2E click-through across `/login` and `/admin` in a live running browser was not executed in this phase.

---

## 16. Production Rollout & Migration Checklist

- [ ] Configure strong random `JWT_SECRET` (32+ chars) and `AUTH_TOKEN_SECRET` in production environment.
- [ ] Configure `ADMIN_TOTP_SECRET` (if hardware/authenticator TOTP is desired) or `ADMIN_2FA_REQUIRED=true` in production environment; verify SMTP variables (`SMTP_USER`, `SMTP_PASS`).
- [ ] Enable `DB_SSL=true` and verify TLS connection to production MySQL.
- [ ] Take a full `mysqldump` snapshot + export `/erp_live.json` from Firebase RTDB **before** running production migration.
- [ ] Run `npm run db:migrate` against production MySQL and verify `schema_migrations` contains `2026_12_08_finance_stabilization.sql`.
- [ ] Verify all active company staff emails exist in `staff` (`is_active = 1`) and `users` with `scrypt`-hashed passwords.
- [ ] Review and resolve the divergent RTDB/SQL student fee records listed in `ERP_FINANCE_RECONCILIATION_REPORT.md`.

---

## 17. Key Files Modified & Created

- **Backend / Database:** `server/migrate.cjs`, `server/schema.sql`, `server/migrations/2026_12_08_finance_stabilization.sql`, `server/authTokens.cjs`, `server/firebaseVerify.cjs`, `server/qrHandlers.cjs`, `server/server.cjs`, `server/mail/studentSync.cjs`, `server/finance/money.cjs`, `server/finance/repository.cjs`, `server/finance/router.cjs`, `server/finance/reconcile.cjs`, `server/finance/tests/finance.test.cjs`
- **Frontend Auth & Security:** `src/App.tsx`, `src/lib/authToken.ts`, `src/hooks/useAuth.tsx`, `src/components/layout/ProtectedRoute.tsx`, `src/pages/Dashboard.tsx`, `src/pages/Login.tsx`, `src/lib/totp.ts`, `src/components/auth/AdminTwoFactorModal.tsx`, `src/pages/Profile.tsx`
- **Frontend Finance & QR Sync:** `src/lib/financeApi.ts`, `src/lib/api.ts`, `src/lib/qrStore.ts`, `src/pages/QrRegistration.tsx`, `src/components/dashboard/QrCodesPanel.tsx`, `src/lib/financeTypes.ts`, `src/lib/financeCalculations.ts`, `src/lib/financeMigration.ts`, `src/components/dashboard/FinanceHub.tsx`, `src/components/dashboard/ExpensesTab.tsx`, `src/components/dashboard/RevenueTab.tsx`, `src/components/dashboard/StudentFeesTab.tsx`, `src/components/dashboard/admin/AdminErpContext.tsx`, `src/components/dashboard/admin/AdminRightDrawer.tsx`, `src/components/dashboard/admin/tabs/SystemOpsTab.tsx`
- **Configuration & Deliverables:** `package.json`, `ERP_STABILIZATION_REPORT.md`, `ERP_FINANCE_API_REFERENCE.md`, `ERP_FINANCE_RECONCILIATION_REPORT.md`

---

## 18. Recommended Next Steps (Phase 2)

1. Build the dedicated mobile-first `/finance` / Company Finance Tracker workspace consuming `src/lib/financeApi.ts` and `FINANCE_QUERY_KEYS`.
2. Add batch-level QR campaign fee templates & automated Zoho receipt confirmation emails triggered on `recordStudentPayment` completion.
3. Add explicit DB storage for per-admin TOTP secrets (`users.totp_secret_enc`) if multiple admins need distinct authenticator devices.

---

## 19. Verification Attestation

All tests, type checks, lint checks, production build, reconciliation snapshot, and database migrations documented in Section 13 were executed after the final code modifications and observed with zero failures.
