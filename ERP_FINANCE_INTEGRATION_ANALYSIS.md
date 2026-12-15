# ATIDETO TECHNOLOGIES ERP — Phase 0: Existing ERP Analysis for Company Finance Tracker Integration

> **Document Status:** Phase 0 Architecture & Codebase Analysis (Read-Only Assessment)  
> **Target Deliverable:** `ERP_FINANCE_INTEGRATION_ANALYSIS.md`  
> **Scope Constraint:** Confirmed existing implementation facts are strictly separated from proposed architectural recommendations and unresolved business decisions. No existing source files, routes, schemas, APIs, or production records were modified during this analysis.

---

## 1. Executive Summary

The existing ATIDETO Technologies ERP already contains substantial financial, student, internship, and QR-registration infrastructure—far more than a greenfield codebase—while also containing critical architectural splits that must be resolved before or during integration of a mobile-first **Company Finance Tracker**.

### Confirmed Current State
- **Existing Finance UI Exists:** `src/components/dashboard/FinanceHub.tsx` already exposes 5 sub-tabs (`overview`, `student-fees`, `revenue`, `expenses`, `profit`) backed by `FinanceOverview.tsx`, `StudentFeesTab.tsx`, `RevenueTab.tsx`, `ExpensesTab.tsx`, `ProfitReportTab.tsx`, plus calculation/report helpers in `src/lib/financeTypes.ts`, `src/lib/financeCalculations.ts`, `src/lib/financeMigration.ts`, and `src/lib/financeReports.ts`.
- **Hybrid Persistence Split (RTDB Primary vs. MySQL Secondary vs. `localStorage`):** Cross-device reads and writes prioritize Firebase Realtime Database (`https://<project>.firebaseio.com/erp_live/*.json` via unauthenticated REST `GET`/`PUT` in `src/lib/cloudSync.ts` and `src/lib/qrStore.ts`), backed up by `localStorage` mirrors and an optional custom Node.js `http` API (`server/server.cjs`) connecting to MySQL (`server/schema.sql`).
- **Four Separate Financial State Stores with Drift Risk:** Student fee balances live inside `StudentCohortRecord` (`feeTotal`, `feePaid`, `paymentStatus`), historical payment entries live in `payments` (`/erp_live/payments.json` and MySQL `payments`), curated finance revenue entries live in `revenueList` (`/erp_live/revenue.json`), and expenses live in two places (`INITIAL_EXPENSES_LIST`/`expensesList` legacy vs. `expenseList` at `/erp_live/expenses.json`).
- **Critical Mobile Persistence Gap Confirmed:** Mutations in `ExpensesTab.tsx` and `RevenueTab.tsx` only update React state (`setExpenseList`, `setRevenueList`) in `AdminErpContext.tsx`. Unlike `updateStudentInDb` or `recordPaymentInDb`, `expenseList` and `revenueList` are **only** persisted to `localStorage` and Firebase RTDB when the user clicks the top-bar **Save** button (`handleSaveAllErpContents` in `AdminErpContext.tsx`).
- **Critical Backend Security Gap Confirmed:** Only `/api/mail/*` enforces signed bearer-token authentication (`authenticateAdmin` / `authenticateWorker` in `server/authTokens.cjs`). All core ERP endpoints in `server/server.cjs` (`/api/students`, `/api/payments`, `/api/staff`, `/api/clients`, `/api/registrations`, `/api/database/query`) execute without server-side auth middleware, and client-side `/admin` & `/admin-erp` routes auto-provision a default admin user in `localStorage` when opened unauthenticated (`src/pages/Dashboard.tsx`, `src/components/layout/ProtectedRoute.tsx`).

### Integration Feasibility Verdict
Integrating the **Company Finance Tracker (Module A: Internship Payments + Module B: Company & Member Expenses + Centralized Overview)** is **FEASIBLE AND HIGHLY REUSABLE**, provided **P0** server-side persistence/auth/concurrency gaps and Ledger Source-of-Truth unification are addressed first rather than layering a fifth disconnected frontend state tree on top of Firebase RTDB `PUT` array overwrites.

---

## 2. Existing ERP Architecture

The application is a single-page React client (`src/`) built with Vite (`vite.config.ts`) that serves public marketing pages, QR registration forms, credential verification portals, a Student Portal (`StudentBlackWhiteDashboard.tsx`), and an Admin ERP Workspace (`AdminErpDashboard.tsx`) from one `BrowserRouter` (`src/App.tsx`).

In production (`vercel.json`), non-API routes rewrite to `/index.html`, while `/api/*` routes rewrite to Vercel serverless adapter `api/index.cjs` wrapping `server/server.cjs`. In local development (`vite.config.ts`), Vite proxies `/api` to `http://localhost:5000` and auto-spawns `node server/server.cjs` if port `5000` is unreachable.

Most live ERP data does **not** treat MySQL as primary: `src/lib/api.ts` and `src/lib/qrStore.ts` read from Firebase RTDB (`/erp_live/*`) first, fall back to `/api/*` (MySQL) only when cloud collections are empty/unavailable, and fall back to browser `localStorage` offline. Expense receipt attachments upload directly from the browser to Firebase Storage (`finance/proofs/<expenseId>/...`) via the Firebase Web SDK (`src/components/dashboard/ExpensesTab.tsx`).

```mermaid
flowchart TD
    UserBrowser["Browser / Mobile SPA (React 18 + Vite)"]
    Router["React Router v6 (src/App.tsx)"]
    AdminERP["Admin ERP Shell (AdminErpDashboard + AdminErpContext)"]
    FinanceUI["Existing FinanceHub (Overview, StudentFees, Revenue, Expenses, Profit)"]
    QrPublic["Public QR Intake (/join/:qrId - QrRegistration.tsx)"]
    StudentPortal["Student Portal (/dashboard - StudentBlackWhiteDashboard.tsx)"]
    VerifyPortal["Public Verify (/studentverify/:id, /verify/:id - StudentVerify.tsx)"]

    ApiClient["API & Sync Layer (src/lib/api.ts + qrStore.ts + mailApi.ts)"]
    LocalStorage["Browser localStorage (atideto_* caches & finalized payments)"]
    CloudSync["Cloud Sync Engine (src/lib/cloudSync.ts - 30s Meta Polling)"]

    RTDB["Firebase Realtime Database (/erp_live/*.json REST API)"]
    FBStorage["Firebase Cloud Storage (finance/proofs/*)"]
    NodeServer["Node.js HTTP Server (server/server.cjs & api/index.cjs)"]
    MailModule["Zoho Mail & Campaign Worker (server/mail/router.cjs + sender.cjs)"]
    MySQL["MySQL Database (atideto schema - server/schema.sql)"]

    UserBrowser --> Router
    Router --> AdminERP
    Router --> QrPublic
    Router --> StudentPortal
    Router --> VerifyPortal
    AdminERP --> FinanceUI

    AdminERP --> ApiClient
    FinanceUI -->|Receipt upload| FBStorage
    QrPublic --> ApiClient
    VerifyPortal --> ApiClient
    StudentPortal --> ApiClient

    ApiClient --> CloudSync
    ApiClient --> LocalStorage
    ApiClient -->|REST /api/*| NodeServer
    CloudSync -->|REST GET/PUT| RTDB

    NodeServer --> MailModule
    NodeServer --> MySQL
    MailModule --> MySQL
```

---

## 3. Frontend and Backend Technology Stack

| Layer | Technology & Version (`package.json` / Source) | Observed Usage in Codebase |
| --- | --- | --- |
| **Frontend Core** | React `^18.3.1`, TypeScript `^5.5.3`, Vite `^5.4.1` (`@vitejs/plugin-react-swc` `^3.5.0`) | Strict SPA in `src/App.tsx`; lazy-loaded route & tab chunks via `React.lazy` + `Suspense`. |
| **Routing** | `react-router-dom` `^6.26.2` | `BrowserRouter` in `src/App.tsx`; Admin ERP tabs sync via URL query param `?tab=` (`AdminErpContext.tsx` `L550-559`, `L748-750`). |
| **State Management** | React Context + `useState`/`useMemo`/`useCallback` (`AdminErpContext.tsx`), `@tanstack/react-query` `^5.56.2` | `QueryClientProvider` wraps app (`src/App.tsx` `staleTime: 5m`, `retry: 1`), though ERP modules primarily use `AdminErpContext` + custom `window` events (`atideto-students-updated`, `atideto_payment_update`, `atideto-clients-updated`) rather than React Query hooks. (`@reduxjs/toolkit` and `zustand` are installed in `package.json` but unused in ERP modules.) |
| **Styling & Design System** | `tailwindcss` `^3.4.11`, `tailwind-merge` `^2.5.2`, `lucide-react` `^0.462.0`, `sonner` `^1.5.0`, Radix UI primitives (`@radix-ui/*`) | Two-font system in `src/index.css` & `tailwind.config.ts`: `Plus Jakarta Sans` (`font-heading`) and `Inter` (`font-sans`, `font-mono`). Admin ERP uses light neutral slate/white/black aesthetic (`bg-[#FAFAFA]`, `border-neutral-200/80`, `bg-neutral-950` active pills). Note: `html` sets `zoom: 0.9` on desktop, reset to `zoom: 1` for `max-width: 640px` and `[data-slot="dashboard"]`. |
| **Validation & Forms** | Native controlled React inputs/HTML5 `required`/`min` + custom `validate()` functions | `react-hook-form` and `zod` are in `package.json`, but `ExpensesTab.tsx`, `RevenueTab.tsx`, `AdminRightDrawer.tsx`, and `QrRegistration.tsx` implement manual validation checks and controlled state. |
| **Data Viz & Exports** | `recharts` `^2.12.7`, `chart.js` `^4.5.0`, `jspdf` `^3.0.3`, `html2canvas` `^1.4.1`, `xlsx` `^0.18.5`, `qrcode` `^1.5.4` | Financial PDF/CSV exports (`src/lib/financeReports.ts`, `src/components/dashboard/admin/csvExport.ts`), printable HTML receipts (`printStudentFeeReceipt`), QR poster canvas rendering (`src/lib/qrPoster.ts`). |
| **Backend Runtime** | Pure Node.js `http` module (`server/server.cjs`, no Express/Fastify framework) wrapped by `api/index.cjs` for Vercel | Single-file custom router (`appHandler` in `server/server.cjs` `L1847-1960`) with manual CORS headers, gzip compression (`zlib`), and custom JSON body parser (`parseBody`). |
| **Database Driver** | `mysql2` `^3.24.6` (`mysql2/promise` pool) | Raw parameterized SQL strings via `pool.query(...)` and direct query execution at `POST /api/database/query` (`server/server.cjs` `L1828-1842`). No ORM (no Prisma/Sequelize/TypeORM/Drizzle). |
| **Cloud & Auth SDKs** | `firebase` `^12.15.0` (Auth, Firestore, Storage) + direct `fetch` to Firebase RTDB REST endpoints | Google OAuth via `firebase/auth`; receipt files via `firebase/storage`; ERP collections via Firebase RTDB REST (`cloudSync.ts`, `qrStore.ts`). |
| **Email & Worker** | `nodemailer` `^10.2.0` (`server/mail/sender.cjs`) | Background Zoho SMTP polling loop (`startMailWorker(getPool())`) inside `server/server.cjs` (`L1969`), transactional SQL queue in `mail_campaigns` / `mail_campaign_recipients`. |
| **Test Infrastructure** | Node built-in test runner (`node --test server/mail/tests/mail.test.cjs`) | Covers mail token signing, HTML rendering, recipient resolution, and mail router (`package.json` `L13`). Zero frontend unit/integration tests or finance tests exist. |

---

## 4. Existing Database Architecture

The ERP currently operates across **three storage layers** rather than a single unified database:

### Layer A: MySQL (`atideto` schema — `server/schema.sql` & `server/migrate.cjs`)
Initialized via `mysql2/promise` connection pool (`server/server.cjs` `L98-119`), configured via `DATABASE_URL` or `DB_HOST`/`DB_PORT`/`DB_USER`/`DB_PASSWORD`/`DB_NAME`.
- **Defined Core Tables (`server/schema.sql`):** `users`, `students`, `registrations`, `courses`, `internships`, `staff`, `clients`, `tasks`, `certificates`, `payments`, `system_settings`.
- **Mail Subsystem Tables (`server/schema.sql` & `server/migrations/2026_11_01_mail_campaigns.sql`):** `mail_campaigns`, `mail_campaign_recipients`, `mail_suppressions`, `mail_campaign_events`, `mail_assets`.
- **Schema Drift Observed in `server/server.cjs`:** `server/server.cjs` reads and writes `students.end_date` (`L1056`, `L1205`, `L1355`, `L1441`) and `students.cert_hold` (`L1072`, `L1358`, `L1442`), neither of which appears in `CREATE TABLE students` inside `server/schema.sql` (`L24-58`). Additionally, `api.ts` (`L922`, `L959-968`) expects snake_case optional columns (`register_number`, `offer_letter_status`, etc.) that are absent from `schema.sql`.
- **Missing Tables in MySQL:** There are **no tables** in `schema.sql` for `qr_campaigns`, `qr_submissions`, `expenses`, `revenue`, `member_capital`, or `payment_audit_logs`.

### Layer B: Firebase Realtime Database (`/erp_live/*.json` — Primary Multi-Device Store)
Used by `src/lib/cloudSync.ts`, `src/lib/qrStore.ts`, and `server/server.cjs` (`L582-661`):
- `/erp_live/students.json` — Array/object of `StudentCohortRecord`
- `/erp_live/registrations.json` — Array of website/QR registrations
- `/erp_live/clients.json` — Array of CRM clients
- `/erp_live/staff.json` — Array of founders/employees & payout bank/UPI metadata
- `/erp_live/payments.json` — Array of legacy/manual payment entries (`paymentsList`)
- `/erp_live/expenses.json` — Array of `ExpenseRecord` (`expenseList`)
- `/erp_live/revenue.json` — Array of `RevenueRecord` (`revenueList`)
- `/erp_live/qrCampaigns/{qrId}.json` — Individual `QrCampaign` objects
- `/erp_live/qrSubmissions/{qrId}/{subId}.json` — Individual `QrSubmission` objects
- `/erp_live/users/{encodedEmail}.json` & `/erp_live/otps/{encodedEmail}.json` — Password-reset & fallback login state
- `/erp_live/meta.json` — `{ lastSync, lastUpdatedEntity, syncOrigin, syncedBy }` polled every 30s (`subscribeToCloudSync`)

### Layer C: Browser `localStorage` Caches & Overrides (`src/lib/certificateStore.ts`, `AdminErpContext.tsx`, `qrStore.ts`)
- Holds `atideto_cohort_students_v12`, `atideto_finalized_payments_v1`, `atideto_qr_campaigns`, `atideto_qr_submissions_<qrId>`, `atideto_payments`, `atideto_expenses` (legacy), `atideto_revenue`, `atideto_expenses_new`, `finance_migrated`, `atideto_staff`, `atideto_clients_v1`, `atideto_sql_user`, `atideto_auth_token`.
- **Note on Seed Merge:** `getStoredStudents()` (`certificateStore.ts` `L1959`) and `getFinalizedPayments()` (`L1432`) always merge browser storage with hardcoded baseline arrays (`CANONICAL_COHORT_STUDENTS`, `BASELINE_FINALIZED_PAYMENTS`), meaning hardcoded sample records can reappear unless carefully managed.

---

## 5. Internship Management Workflow

Confirmed implementation across `src/components/dashboard/admin/tabs/InternshipsWorkspaceTab.tsx`, `src/components/dashboard/admin/tabs/AdmissionsIntakeTab.tsx`, `src/components/dashboard/BatchGroupCards.tsx`, `src/components/dashboard/admin/AdminErpContext.tsx`, and `server/schema.sql`:

1. **Catalogue Tracks (`internshipsList`):** Initialized in `AdminErpContext.tsx` from `localStorage` (`atideto_internships_catalogue`) or fallback `INITIAL_INTERNSHIPS_LIST` (`erpSeedData.ts`). Viewed/edited in `InternshipsWorkspaceTab.tsx` under the **Tracks** sub-tab (`handleUpdateInternshipTrack`, `internship-edit` drawer). **Confirmed Limitation:** These track templates exist only in frontend state/`localStorage`—neither `cloudSync.ts` nor `server/server.cjs` exposes active REST sync for `/api/internships` (despite `internships` existing in `schema.sql` `L96`).
2. **Dynamic Batch Derivation (Not a Database Table):** "Batches" are **not** stored as normalized entities with a `batch_id`. Instead, `groupStudentsIntoBatches()` (`BatchGroupCards.tsx` `L112-186`) and `groupRegistrationsIntoBatches()` (`L199+`) dynamically group flat student/registration arrays at runtime by normalized `college`, `academicBatch`, `startDate`, `endDate`, and `duration` (`${collegeKey}::${label}::${start}::${end}::${dur}`).
3. **Batch Operations:** `AdmissionsIntakeTab` and `InternshipsWorkspaceTab` support:
   - `handleUpdateBatch` (`AdminErpContext.tsx` `L1605-1636`): Applies `batchLabel`, `startDate`, `endDate`, `duration`, and `price` (formatted to INR string `feeTotal`) across an array of `studentIds`.
   - `BulkScheduleBar` / `handleBulkScheduleUpdate` (`ErpSharedUi.tsx` `L581+`, `AdminErpContext.tsx` `L1558+`): Updates dates/duration/domain on selected students. (Importantly, auto-syncing duration from date changes was previously disabled so duration remains user-controlled.)

---

## 6. QR Code Registration Workflow

Tracing every step through `src/components/dashboard/QrCodesPanel.tsx`, `src/lib/qrStore.ts`, `src/lib/qrPoster.ts`, `src/pages/QrRegistration.tsx`, `src/components/dashboard/SendQrOfferLettersModal.tsx`, `src/lib/api.ts`, and `src/lib/certificateStore.ts`:

### Explicit Answers to the 14 QR Lifecycle Questions

1. **Where internship QR codes are generated:** In `QrCodesPanel.tsx` (`handleCreate` `L610-637`), invoking `createQrCampaign()` (`qrStore.ts` `L376-401`) which creates a unique slug ID via `generateQrId(collegeName)` (`L114-121`) and encodes `/join/${qrId}` into a scannable QR image (`createQrDataUrl`) and downloadable PNG poster (`buildQrPosterDataUrl`, `qrPoster.ts`).
2. **How internship fees are entered during QR creation:** Optional numeric field `Internship amount (₹)` (`createForm.amount`, `<input type="number" min="0" step="1">` at `QrCodesPanel.tsx` `L1370-1385`). Parsed via `Number(input.amount)`—if `> 0`, stored on the campaign; otherwise `undefined`.
3. **Where the configured fee is stored:** Stored as `amount?: number` on `QrCampaign` in Firebase RTDB `/erp_live/qrCampaigns/${qrId}.json` and local mirror `localStorage['atideto_qr_campaigns']` (`qrStore.ts`). Also rendered on posters (`Internship Fee: ₹...`, `qrPoster.ts` `L112-116`) and the public form header badge (`QrRegistration.tsx` `L368-372`).
4. **How QR codes are associated with internships or batches:** Loosely by metadata strings only (`collegeName`, optional `label`, `startDate`, `endDate`, `duration`), **not** via an `internshipId` or `batchId` foreign key. `SEED_QR_CAMPAIGNS` hardcodes one CSE MCE campaign (`qrStore.ts` `L132-147`).
5. **How students register using the QR code:** Scanning opens public route `/join/:qrId` (`QrRegistration.tsx`), which loads `getQrCampaign(qrId)` and pre-fills `collegeName`, `startDate`, `endDate`, and `duration` (`L167-182`). On submit (`handleSubmit` `L215-301`), it performs two writes:
   - Primary awaited write: `submitQrForm(...)` -> writes `QrSubmission` (including `amount: campaign?.amount`, generated `studentId: "AT-STU-2026-<stamp>"`, `imported: false`) to Firebase RTDB `/erp_live/qrSubmissions/${qrId}/${subId}.json` and increments `campaign.submissionCount`.
   - Secondary non-awaited best-effort write: `submitRegistrationToDb(...)` (`api.ts` `L1245`) -> inserts into `registrations` (`RTDB` + MySQL `/api/registrations`) AND immediately adds/upserts the student into `students`! **Note:** Because `submitRegistrationToDb` runs unawaited in the background (`QrRegistration.tsx` `L275-300`), the student record may already exist in `atideto_cohort_students_v12` / MySQL even before Admin clicks "Import" in `QrCodesPanel`!
6. **How registered students are associated with the internship:** Through copied string attributes (`college`, `academicBatch`, `domain`, `startDate`, `endDate`, `duration`) onto `StudentCohortRecord`—there is **no** `qrId` column on `StudentCohortRecord` (`certificateStore.ts` `L4-57`) or in MySQL `students` (`schema.sql` `L24-58`).
7. **Whether the student receives an individual fee field:** **Yes.** Each `QrSubmission` receives `amount?: number` (`QrRegistration.tsx` `L252`), and each `StudentCohortRecord` receives individual string fields `feeTotal`, `feePaid`, and `paymentStatus`.
8. **Whether fees are stored as fixed values or dynamically retrieved:** **Fixed snapshot copy.** At import (`toStudentRecord` / `applyQrSubmissionToRegistry` in `QrCodesPanel.tsx` `L200-310`) or submission (`submitRegistrationToDb` `L1265-1273`), the numeric `amount` is converted into a formatted INR string (e.g., `"₹1,000"` or `"To Be Decided by Admin"`) and written directly onto `student.feeTotal`. Nothing queries `qrCampaigns.amount` dynamically afterwards.
9. **Whether different QR codes can have different fees:** **Yes.** Each `QrCampaign` stores its own independent `amount` (`qrStore.ts` `L16`).
10. **Whether individual students can have different fees:** **Yes.** Admins can override individual fees in `AdminRightDrawer.tsx` (`edit-student` `L1159-1207`), via `BulkPaymentBar` on 1+ students (`AdminErpContext.tsx` `L1454`), or during Batch Import (`QrCodesPanel.tsx` `L717-785`).
11. **Whether changing the QR code fee affects existing students:** First, `QrCodesPanel.tsx` has **no Edit Campaign modal/action** to change a `QrCampaign`'s `amount` after creation (only Create and Delete exist). Second, if edited directly in Firebase RTDB or overridden during Batch Import modal (`handleConfirmBatchImport` `L772-793`), re-running "Sync All to ERP" (`applyQrSubmissionToRegistry` `L307-310`) **overwrites `feeTotal` AND resets `paymentStatus = 'Payment Due'`** across submissions in that campaign unless safeguarded! (While preserving `feePaid` on `exactPatch`, `paymentStatus` gets overwritten to `'Payment Due'` whenever `hasFee` is true at `L309`—a subtle regression risk!)
12. **Whether duplicate student registrations are prevented:** **NOT prevented at QR submission time, PARTIALLY deduplicated at student import.** `submitQrForm()` (`qrStore.ts` `L474`) generates a new `sub-${timestamp}` on every click, allowing the same email/register number to submit multiple times in `qrSubmissions`. Downstream `applyQrSubmissionToRegistry` -> `addStudentToRegistry` (`certificateStore.ts` `L1992-2011`) and `deduplicateAndMergeStudents` (`L1655+`) match and merge existing students by `id`, `studentId`, `email`, or real `registerNumber`.
13. **What happens when a QR code expires or becomes inactive:** **NOT enforced on submit.** While `QrCampaign` defines `active: boolean` and displays `Live` / `Paused` badges (`QrCodesPanel.tsx` `L1189-1201`), there is no UI toggle to pause a campaign and **no expiration date field** (`expiresAt`). Worse, `QrRegistration.tsx` (`L162-167`) only sets `notFound = true` when `!found` (deleted/non-existent), **not** when `found.active === false`!
14. **Whether deleted or archived internships retain historical student and payment information:**
    - Deleting a QR campaign (`deleteQrCampaign`, `qrStore.ts` `L403-414`) permanently removes `/qrCampaigns/${qrId}` and `/qrSubmissions/${qrId}` (there is no archive/soft-delete), **but already-imported students remain** in `/erp_live/students.json` and `payments` with their `feeTotal`/`feePaid` snapshot. However, because `StudentCohortRecord` lacks a `qrId` foreign key, grouping students back to the deleted QR campaign later is lost.
    - Deleting a student (`handleStudentsDelete` `server.cjs:1523`, `deleteStudentFromRegistry` `certificateStore.ts:2378`) removes the student record itself, **but leaves orphan rows** in MySQL `payments` and `revenueList` because no foreign key cascades exist (`payments` only stores `student_name` text).

### Confirmed QR Registration Data Flow

```mermaid
flowchart LR
    C1["Admin Opens QrCodesPanel -> + New QR Code"] -->|"collegeName, label, amount (INR), dates, duration"| C2["createQrCampaign() writes /erp_live/qrCampaigns/:qrId.json"]
    C2 -->|"Poster PNG / Link /join/:qrId"| S1["Student Opens /join/:qrId (QrRegistration.tsx)"]
    S1 -->|"Reads campaign & shows fee badge"| S2["Student Submits Application Form"]
    S2 -->|"1. Awaited write"| S3["submitQrForm() -> /erp_live/qrSubmissions/:qrId/:subId.json (amount copied)"]
    S2 -->|"2. Best-effort async"| S4["submitRegistrationToDb() -> /erp_live/registrations & /api/registrations -> students upsert"]
    S3 -->|"Admin clicks Import / Batch Import"| S5["applyQrSubmissionToRegistry() -> feeTotal='₹X', feePaid='₹0', paymentStatus='Payment Due'"]
    S5 -->|"persistRegistry() + syncStudentToSqlApi()"| S6["Saved to localStorage, RTDB /erp_live/students.json & POST /api/students"]
    S6 -->|"Read by FinanceHub & Student Directory"| E1["Displayed in StudentFeesTab, AdminErpDashboard & StudentBlackWhiteDashboard"]
```

---

## 7. Student Fee Assignment Workflow

Student fees are assigned through four entry paths, all terminating on string attributes on `StudentCohortRecord` (`feeTotal`, `feePaid`, `paymentStatus`):

| Assignment Path | Source Code Location | Fee Format & Defaults Applied | Downstream Persistence |
| --- | --- | --- | --- |
| **1. QR Campaign Creation -> Import** | `QrCodesPanel.tsx` (`toStudentRecord` `L200-240`, `applyQrSubmissionToRegistry` `L277-310`, `handleConfirmBatchImport` `L772-793`) | Numeric `amount` -> `₹X,XXX` (`paymentStatus = 'Payment Due'`), or `'To Be Decided by Admin'` (`'Pending Admin Decision'`). `feePaid = '₹0'`. | `localStorage` (`atideto_cohort_students_v12`), `saveCloudStudents`, `syncStudentToSqlApi` (`POST /api/students`). |
| **2. Direct QR Form Async Registration** | `QrRegistration.tsx` (`L275-300`) -> `api.ts` (`submitRegistrationToDb` `L1265-1329`) | Same derivation from `data.amount` into `'₹X,XXX'` / `'Payment Due'`. | `addStudentToRegistry`, `saveCloudRegistrations`, `POST /api/registrations` (which also inserts into MySQL `students` & `users`). |
| **3. Send Offer Letters Auto-Sync** | `SendQrOfferLettersModal.tsx` (`syncStudentRegistryAfterSend` `L340-415`) | Reads `sub.amount ?? campaign.amount`; if unimported and `syncToRegistry` is set, sets `feePaid = '₹0'`, `feeTotal`, `paymentStatus`. | `saveStoredStudents`. |
| **4. Manual / Bulk Admin Assignment** | `AdminRightDrawer.tsx` (`add-student` `L895-922`, `edit-student` `L928-954`), `AdminErpContext.tsx` (`handleBulkPaymentUpdate` `L1454`, `handleUpdateBatch` `L1605`) | Free-text INR strings (`editStudentForm.feeTotal`) or Batch `price` -> normalized to `'₹X,XXX'`. | `saveFinalizedPayment` + `updateStudentInDb` / `updateStudentsBulkInDb` -> RTDB + `PUT /api/students/:id`. |

**Critical Observation:** None of these paths store an integer/decimal numeric fee in the database. `feeTotal` and `feePaid` are stored everywhere as display strings (including currency symbols, commas, and prose like `"To Be Decided by Admin"` or `"100% Full Paid"`), requiring regex parsing (`parseCurrencyNumber` in `certificateStore.ts` `L1105` & `FinanceOverview.tsx` `L260`) on every calculation.

---

## 8. Existing Payment Management

### Explicit Capability Audit (Section 6 Checklist)

| # | Question | Status | Verified Implementation Evidence |
| --- | --- | --- | --- |
| 1 | **Source of truth for assigned student fee?** | **PARTIALLY IMPLEMENTED (Fragmented)** | Stored on `StudentCohortRecord.feeTotal` across RTDB `/erp_live/students.json` + `localStorage['atideto_cohort_students_v12']` + `localStorage['atideto_finalized_payments_v1']` + MySQL `students.fee_total`. Cloud RTDB wins on reload (`getStudentsFromDb` `api.ts:899`). |
| 2 | **Source of truth for received payments?** | **PARTIALLY IMPLEMENTED (Fragmented across 3 disconnected lists)** | (a) Student-level `student.feePaid` cumulative string; (b) `paymentsList` in `/erp_live/payments.json` & MySQL `payments` (`handlePaymentsPost` `server.cjs:1763`); (c) `revenueList` in `/erp_live/revenue.json` (`RevenueTab.tsx`). Updating `student.feePaid` via `edit-student` (`AdminRightDrawer.tsx:937-951`) does **NOT** insert a row into `paymentsList` OR `revenueList`! Updating via `handleBulkPaymentUpdate` (`AdminErpContext.tsx:1534`) records into `paymentsList`, **still NOT** `revenueList`! |
| 3 | **Is payment status stored or dynamically calculated?** | **PARTIALLY IMPLEMENTED (Both—inconsistently)** | Explicitly stored as free-text string `student.paymentStatus` (`'Paid in Full'`, `'Partial Paid'`, `'Payment Due'`, `'Pending Admin Decision'`, `'Waived'`). `StudentFeesTab.tsx` (`L46-48`, `L241-243`) and `StudentBlackWhiteDashboard.tsx` (`L2264-2267`) mix string checks (`.includes('full')`, `.includes('due')`) with calculated `due = Math.max(0, total - paid)`. Note: If `feePaid` is edited in `AdminRightDrawer.tsx` without changing the `paymentStatus` dropdown, the stored status text becomes stale! |
| 4 | **Can the current system support partial payments?** | **PARTIALLY IMPLEMENTED** | `AdminRightDrawer` (`L1175-1205`) lets admin type a partial `feePaid` string and select `'Partial Paid'`; `BulkPaymentBar` has `'Partial Paid (50%)'` (`ErpSharedUi.tsx:794`); `getStudentDueAmount()` (`studentSorting.ts:138-145`) computes `total - paid`. However, recording a **new installment** overwrites the total `feePaid` string directly rather than summing incremental payment transactions! |
| 5 | **Can a student make multiple payments?** | **NOT IMPLEMENTED (Ledger-Linked)** | There is no student-facing payment gateway checkout wired in ERP and no installment-sum trigger: while `payments` table (`schema.sql:180`) can hold multiple rows matching a text `student_name`, there is **no `student_id` foreign key**, no UI showing per-student payment installment history, and editing `feePaid` requires manually adding the new rupee figure in one string field. |
| 6 | **Can an authorized member edit a student's assigned fee?** | **IMPLEMENTED (Frontend) / UNPROTECTED (Backend)** | Admins can edit `feeTotal` individually (`AdminRightDrawer.tsx:1164`), in bulk (`BulkPaymentBar`), or per batch (`handleUpdateBatch`). Backend `PUT /api/students/:id` accepts edits without authentication (`server.cjs:1467`). |
| 7 | **Are payment updates recorded with the user's identity?** | **PARTIALLY IMPLEMENTED** | `RevenueRecord.createdBy` and `ExpenseRecord.submittedBy` / `approvedBy` record `currentUserEmail` (`FinanceHub.tsx:275`), though this comes from client prop state (`displayEmail`—defaulting to hardcoded fallback if logged in unauthenticated via `/admin`). Neither `StudentCohortRecord`, `FinalizedPaymentRecord`, MySQL `students`, nor MySQL `payments` (`txn_id, student_name, amount, method, status, course, date`) records `recorded_by` / `updated_by`. |
| 8 | **Is there a historical record of payment modifications?** | **NOT IMPLEMENTED** | `edit-student` (`AdminRightDrawer.tsx:937-951`) mutates `students` and `atideto_finalized_payments_v1` in place (`updatedAt` only). `updateStudentInDb` and `PUT /api/students/:id` overwrite `fee_paid`/`fee_total`/`payment_status` with zero immutable change history or prior-value log. |
| 9 | **Does the ERP already contain a payment management API?** | **PARTIALLY IMPLEMENTED** | `GET /api/payments` and `POST /api/payments` exist (`server.cjs:1753-1785`), plus `PUT /api/students/:id` and `PUT /api/students/bulk`. However, `/api/payments` only accepts `INSERT` (no `PUT`, `DELETE`, filtering, balance calculation, FK `student_id`, idempotency key, or `students.fee_paid` synchronization). |
| 10 | **Can an additional frontend module reuse the existing API?** | **PARTIALLY IMPLEMENTED** | A new module can read students/payments via `getStudentsFromDb()`, `getPaymentsFromDb()`, `updateStudentInDb()`, and `recordPaymentInDb()`, **but** those endpoints lack atomic transactions, auth middleware, installment aggregation, and expense CRUD (`expenses` and `revenue` have **zero** MySQL REST endpoints!). |
| 11 | **What existing functionality depends on payment status?** | **IMPLEMENTED** | (a) `StudentFeesTab.tsx` KPI totals, Paid/Pending filter pills, CSV export & printable `Receipt` (`csvExport.ts`); (b) `AdminErpContext.tsx` `quickTaskFilter === 'payment-due'` & `availablePaymentStatuses` in Student Directory; (c) `StudentBlackWhiteDashboard.tsx` (`L1218-1225`, `L2264-2392`) student "Tuition & Invoices" tab & Overview balance card; (d) `StudentVerify.tsx` (`L298-300`); (e) `financeMigration.ts` (`L48-66`). Note: `certHold` (`toggleStudentCertificateHold`) is **manual**, NOT automatically locked by payment due (`AdminRightDrawer.tsx:950`, `CredentialsWorkspaceTab.tsx:482`). |

### Existing Student Payment Data Flow

```mermaid
flowchart LR
    U1["Path A: Student Row Edit (AdminRightDrawer)"] -->|"Overwrites feePaid, feeTotal, paymentStatus"| U2["updateStudentInDb() + saveFinalizedPayment()"]
    B1["Path B: Bulk Settlement (BulkPaymentBar -> handleBulkPaymentUpdate)"] -->|"Batch updates students + calls recordPaymentInDb()"| U2
    B1 -->|"Only Path B appends to paymentsList"| P1["payments (/erp_live/payments.json + POST /api/payments)"]
    D1["Path C: Add Payment Drawer (AdminRightDrawer add-payment)"] -->|"Calls recordPaymentInDb() ONLY — does NOT update student.feePaid"| P1

    U2 --> ST["students (/erp_live/students.json + PUT /api/students/:id + localStorage)"]

    ST -->|"Read independently"| SP["Student Portal (StudentBlackWhiteDashboard.tsx)"]
    ST -->|"Read independently"| SF["StudentFeesTab.tsx & Overview"]
    P1 -->|"Read only on first-time migration"| FM["financeMigration.ts (sets finance_migrated='true')"]
    ST -->|"Read only on first-time migration"| FM
    FM -->|"One-time seed into"| RV["revenueList (/erp_live/revenue.json - requires top-bar Save)"]
```

---

## 9. Authentication and Company Members

### Existing Auth Architecture (`src/hooks/useAuth.tsx`, `src/pages/Login.tsx`, `src/lib/api.ts`, `server/server.cjs`, `server/authTokens.cjs`)
- **Hybrid 4-Tier Authentication:**
  1. **Backend Node SQL Login (`POST /api/auth/login`):** Checks `ADMIN_EMAIL`, hardcoded `BUILTIN_STAFF` array (8 founder/member records + main admin email), MySQL `users` table, MySQL `students` table (auto-provisioning SQL user if matched), and Firebase RTDB `/erp_live/users/{key}.json`. Issues an HMAC-SHA256 bearer token (`signAuthToken`, 8-hour TTL by default).
  2. **Admin 2FA (`POST /api/auth/verify-2fa`, `handleSend2faEmail`):** Supports RFC 6238 TOTP (`secret` env var), email 6-digit passcodes (via Zoho SMTP), and single-use backup codes.
  3. **Password Reset (`send-otp`, `verify-otp`, `reset-password`):** Dual stateless HMAC reset tokens + Firebase RTDB `/erp_live/otps` persistence.
  4. **Firebase Auth (`Login.tsx`):** Email/password, Google OAuth, GitHub OAuth via Firebase Web SDK (`firebase/auth`), listening in `useAuth.tsx`.

### Critical Company Member & Role Findings
- **Company Member Identification:** Company members exist across three disconnected places:
  1. `ADMIN_EMAILS` hardcoded list (9 entries + `@atideto.in` domain suffix check in `checkIsAdmin` — `src/hooks/useAuth.tsx` and `isAdminIdentity` in `server/authTokens.cjs:66-73`).
  2. `BUILTIN_STAFF` hardcoded list of 8 member objects (`EMP-01`..`EMP-08` in `server/server.cjs:230-239` & `BUILTIN_ADMIN_LIST` in `src/lib/api.ts:181-191`).
  3. `staff` MySQL table (`schema.sql:111-133`) and `staffMembers` React state (`INITIAL_STAFF_MEMBERS` in `erpSeedData.ts:190-198` & `/erp_live/staff.json`), which already holds rich payout metadata (`emp_id`, `name`, `email`, `phone`, `role`, `department`, `status`, `account_holder`, `account_no`, `ifsc_code`, `branch`, `upi_link`, `scanner_image`).
- **Role Granularity:** Only binary roles exist: `'admin'` vs `'student'`. There are no fine-grained permissions (e.g., Founder vs Ops vs Accountant vs Expense Submitter-Only). Any `@atideto.in` user or `ADMIN_EMAILS` match passes `checkIsAdmin` and gets full Admin ERP privileges.
- **Zero Backend Enforcement Outside Mails:** `server/authTokens.cjs` `authenticateAdmin(req)` is **only** invoked in `server/mail/router.cjs` (`handleMailRoutes`). No `/api/students`, `/api/payments`, `/api/staff`, `/api/clients`, `/api/registrations`, or `/api/database/query` handler verifies a token!
- **Client Auth Auto-Bypass on `/admin`:** Opening `/admin` or `/admin-erp` in `src/App.tsx` (`L138-139`, outside `<ProtectedRoute>`) causes `Dashboard.tsx` (`L93-100`) to synthesize a default `'usr-admin-01'` object into `localStorage` automatically, and `generateClientAuthToken()` (`src/lib/authToken.ts:12-40`) creates a deterministic client-side hex signature for offline use (which the server's HMAC verification rejects on `/api/mail`, though ERP endpoints never check it).
- **Inactive / Removed Members:** `staff.status` exists as a display string (`'Active'`) in `OrganizationTabs.tsx` (`StaffTab`), and deleting staff removes the row (`DELETE /api/staff/:id`), but neither login (`BUILTIN_STAFF` / `checkIsAdmin`) nor token validation checks `staff.status === 'Active'`. Because `ExpenseRecord.submittedBy` stores email strings cleanly, historical text attribution survives if a staff row is deleted—though a proper foreign key (`member_uid` / `emp_id`) with soft-deactivation (`is_active = 0`) is needed for relational integrity.
- **Recommended Auth Integration Approach:** Reuse the existing ERP login (`/login` + HMAC `Authorization: Bearer` token from `server/authTokens.cjs`) mapped cleanly to an active `staff` / `users` member identity (`uid`, `emp_id`, `email`, `name`, `role`), while disabling client auto-admin bypass on `/admin` and protecting all `/api/finance/*` and ERP mutation endpoints with `authenticateAdmin` / role checks.

---

## 10. Existing Revenue and Expense Functionality

The codebase already includes a structured Finance Hub (`src/components/dashboard/FinanceHub.tsx`) built independently from the older `paymentsList`/`expensesList` seed arrays:

### What Exists Today
1. **Types & Categories (`src/lib/financeTypes.ts`):**
   - `RevenueRecord`: `id`, `date`, `source` (`'internship' | 'service'`), `referenceId`, `payer`, `amount` (number), `method`, `status` (`'confirmed' | 'pending' | 'failed' | 'refunded'`), `txnRef`, `notes`, `createdBy`, `createdAt`, `proofUrl`.
   - `ExpenseRecord`: `id`, `title`, `category`, `description`, `date`, `amount` (number), `status` (`'pending_review' | 'approved' | 'rejected'`), `proofUrl`, `proofName`, `proofType`, `vendor`, `method`, `txnRef`, `notes`, `submittedBy`, `submittedAt`, `approvedBy`, `approvedAt`, `rejectionReason`.
   - Existing `EXPENSE_CATEGORIES` (7 items): `'Cloud Hosting'`, `'Software Licenses'`, `'Domains & Security'`, `'Honorariums & Stipends'`, `'Infrastructure & Lab'`, `'Marketing & Outreach'`, `'Other'`.
   - `DATE_PRESETS`: `today`, `this_week`, `this_month`, `this_quarter`, `this_year`, `custom`.
2. **Calculations (`src/lib/financeCalculations.ts`):**
   - `calculateRevenueTotals`: sums `status === 'confirmed'` within date window (`filterByPeriod`) by `'internship'` and `'service'`; aggregates `refunded`.
   - `calculateExpenseTotals`: sums `status === 'approved'` within date window, groups `byCategory`, tracks `pending` & `rejected`.
   - `calculateProfit`: `netProfit = totalRevenue - approvedExpenses`.
   - `formatCurrency`: `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })`.
3. **UI Components:**
   - `FinanceOverview.tsx`: 4 KPI cards (`Total Revenue`, `Approved Expenses`, `Net Profit`, `Revenue Share`), progress bars for `Revenue by Source` & `Expenses by Category`, and `Recent Transactions` (10 items).
   - `StudentFeesTab.tsx`: KPI totals (`Fees Collected` & `Outstanding Dues`), CSV export (`exportRowsToCsv`), printable receipt (`printStudentFeeReceipt`), All/Paid/Pending filter pills, search, pagination, and `BulkPaymentBar`.
   - `RevenueTab.tsx`: Auto-syncs CRM clients (`syncClientPayments()` on mount compares `crmClients[].receivedAmount` against `revenueList`), add/edit/delete revenue drawer, status inline switcher, PDF + CSV export.
   - `ExpensesTab.tsx`: Submit expense drawer requiring **mandatory** receipt file upload (`PDF`, `JPG`, `PNG <= 5MB`) to Firebase Storage (`finance/proofs/${expenseId}/...`), inline Approve (`pending_review` -> `approved`), Reject (via browser `prompt()`), Resubmit (`rejected` -> `pending_review`), Proof Viewer modal (`<img>` / `<iframe>`), PDF + CSV export.
   - `ProfitReportTab.tsx`: P&L summary statement, Excluded from Profit banner (pending/rejected/refunded), PDF + CSV export.
4. **Migration Helper (`src/lib/financeMigration.ts`):** Runs once per browser when `!localStorage.getItem('finance_migrated')`, sweeping `paymentsList`, `students[].feePaid`, `crmClients[].receivedAmount`, and `expensesList` into `revenueList` and `expenseList`.

### Critical Weaknesses Found in Existing Finance Hub
- **No Auto-Persistence on Mutations:** Creating, editing, approving, rejecting, or deleting an expense (`ExpensesTab.tsx:226-271`) or revenue (`RevenueTab.tsx:225-247`) updates React state **only**—never calling `saveCloudExpenses`, `saveCloudRevenue`, or `localStorage.setItem`. Changes are silently lost unless the user manually clicks the top-bar **Save** button in `AdminErpDashboard.tsx` (`handleSaveAllErpContents`).
- **Two Unsynchronized Expense Stores:** `erpSeedData.ts` defines `INITIAL_EXPENSES_LIST` (`expensesList` stored in `atideto_expenses`), while `ExpensesTab` manages `expenseList` (`atideto_expenses_new` -> `/erp_live/expenses.json`).
- **Double-Counting Risk in Migration & Overview:** `migrateHistoricalData` (`financeMigration.ts:23-86`) ingests BOTH `paymentsList` (which includes `RCPT-ARX-01`, `RCPT-ARX-02`, `RCPT-MEC-BATCH`) AND `crmClients[].receivedAmount` AND `students[].feePaid` into `revenueList`, inflating initial revenue! Furthermore, `FinanceOverview.tsx` displays `revenueTotals.total` (from `revenueList`) alongside `Student Fees / CRM` (computed live from `students[]` & `crmClients[]`), causing figures on the same dashboard to disagree whenever `students` or `payments` update outside `RevenueTab`.
- **Missing Member-Wise Expense Semantics:** Existing `ExpenseRecord` lacks `spentBy` distinct from `submittedBy` (proxy/data entry vs spender), `fundedBy` (`company_account` vs `member_personal`), `reimbursementStatus`, and member-wise filtering in `ExpensesTab.tsx`. Missing categories requested by business: `Transportation`, `Food and snacks`, `Client meetings`, `Hardware and equipment`, `Office supplies`, `Internship operations`, `Certificate preparation`.
- **Mandatory Receipt Blocks Quick Mobile Entry:** `ExpensesTab.tsx` (`L192-195`) hard-blocks submitting any new expense without uploading a receipt file, conflicting with the proposed optional-receipt quick mobile expense flow (e.g., INR 350 snacks).
- **Period Default Excludes Prior-Month Transactions & Timezone Edge Case:** `FinanceHub.tsx` defaults `datePreset` to `'this_month'` (hiding prior-month migrated/seeded records unless the user switches preset), and `formatDateForInput` uses `.toISOString().split('T')[0]` (UTC date rather than IST `Asia/Kolkata`).

---

## 11. API Endpoint Inventory

### A. Node.js Server Endpoints (`server/server.cjs` & `server/mail/router.cjs`)

| Endpoint | Methods | Purpose | Backend Auth Enforced? | Data Store Touched |
| --- | --- | --- | --- | --- |
| `/api/health` | `GET` | Health probe | No (Public) | None |
| `/api/database/status` | `GET` | MySQL liveness & `SHOW TABLES` | **No** (Exposes DB details) | MySQL |
| `/api/database/query` | `POST` | **Executes arbitrary SQL strings** sent in JSON body (`handleQueryPost` `L1828`) | **No (CRITICAL RISK)** | MySQL (Full read/write) |
| `/api/auth/login` | `POST` | Email/password login + HMAC token issue | Public endpoint | MySQL (`users`, `students`), RTDB `users`, Built-in lists |
| `/api/auth/activate-account` | `POST` | Set student SQL password (`studentId`/`email`) | Public (no OTP check!) | MySQL (`students`, `users`) |
| `/api/auth/verify-2fa` | `POST` | TOTP / Email OTP / Backup code check | Public MFA endpoint | In-memory + token |
| `/api/auth/send-2fa-email` | `POST` | Emails 6-digit 2FA code via Zoho | **No rate limit / pre-auth** | Zoho SMTP + memory Map |
| `/api/auth/send-otp`, `/verify-otp`, `/reset-password` | `POST` | 4-digit OTP password reset flow | HMAC reset tokens | MySQL `users`, RTDB `otps`/`users` |
| `/api/verify/:id` | `GET` | Public certificate/student verification lookup | No (Public) | MySQL `students`, `certificates` (and RTDB via frontend `api.ts`) |
| `/api/students`, `/api/students/bulk`, `/api/students/:id` | `GET`, `POST`, `PUT`, `DELETE` | Student CRUD & bulk updates (incl. fees, dates, `certHold`) | **No** | MySQL `students`, `users`, `registrations` |
| `/api/registrations`, `/api/registrations/:id` | `GET`, `POST`, `PUT`, `DELETE` | Public 4-step/QR intake + upsert student + user | **No** (`GET`/`PUT`/`DELETE` unprotected) | MySQL `registrations`, `students`, `users` |
| `/api/staff`, `/api/staff/:id` | `GET`, `POST`, `PUT`, `DELETE` | Team/founders & bank/UPI/QR payout CRUD | **No (CRITICAL PII/BANK RISK)** | MySQL `staff` |
| `/api/clients`, `/api/clients/:id` | `GET`, `POST`, `PUT`, `DELETE` | Corporate CRM clients CRUD | **No** | MySQL `clients` |
| `/api/payments` | `GET`, `POST` | List or append flat `payments` row (`txn_id`, `student_name`, `amount`...) | **No** | MySQL `payments` (Note: `PUT`/`DELETE` absent) |
| `/api/certificates` | `GET`, `POST` | List or upsert certificate records | **No** | MySQL `certificates` |
| `/api/mail/*` (`stats`, `recipients`, `campaigns/*`, `assets/*`, `worker/run`, `unsubscribe`) | `GET`, `POST`, `PUT`, `PATCH`, `DELETE` | Full Zoho campaign system | **Yes** (`authenticateAdmin` / `authenticateWorker`, except public asset GET & HMAC-token unsubscribe) | MySQL (`mail_*`, `students`, `staff`, `registrations`) + RTDB |

### B. Direct Client Firebase RTDB REST Collections (`src/lib/cloudSync.ts`, `src/lib/qrStore.ts`)
- `/erp_live/students.json`, `/erp_live/registrations.json`, `/erp_live/clients.json`, `/erp_live/staff.json`, `/erp_live/payments.json`, `/erp_live/expenses.json`, `/erp_live/revenue.json`, `/erp_live/meta.json`
- `/erp_live/qrCampaigns/{qrId}.json`, `/erp_live/qrSubmissions/{qrId}/{subId}.json`
- `/erp_live/users/{key}.json`, `/erp_live/otps/{key}.json`
- **Important:** **Zero** backend REST endpoints exist in `server/server.cjs` for `/api/expenses`, `/api/revenue`, `/api/qr-campaigns`, `/api/qr-submissions`, `/api/internships`, or `/api/courses`.

---

## 12. Relevant Database Models and Relationships

### Current Storage Topology & Schema Characteristics
- **No Enforced Foreign Keys in ERP Tables:** Only the `mail_*` tables (`fk_mail_recipient_campaign`, `fk_mail_event_campaign`) enforce foreign key constraints with `ON DELETE CASCADE`. The core ERP tables (`users`, `students`, `registrations`, `staff`, `clients`, `payments`, `certificates`) are **completely flat and unlinked** at the SQL level:
  - `payments.student_name` is a plain `VARCHAR(255)`—not a FK to `students.student_id`. Name typos or duplicates break joins.
  - Monetary amounts (`students.fee_total`, `students.fee_paid`, `payments.amount`, `clients.contract_value`) are stored as formatted `VARCHAR(50)` strings (e.g., `"₹34,000"`), preventing SQL `SUM()`, `>= 0` constraints, or indexed numeric reporting.
  - `students` lacks `qr_id` / `qr_campaign_id` referencing a QR campaign.
- **Indexes Currently Defined (`server/schema.sql`):**
  - `users`: PK `id`, UNIQUE `uid`, UNIQUE `email`
  - `students`: PK `id`, UNIQUE `student_id`, KEY `idx_students_email(email)`
  - `registrations`: PK `id`, UNIQUE `reg_id`, KEY `idx_registrations_email(email)`
  - `staff`: PK `id`, UNIQUE `emp_id`
  - `clients`: PK `id`, UNIQUE `client_id`
  - `payments`: PK `id`, UNIQUE `txn_id` (no index on `student_name`, `date`, or `status`)
  - `certificates`: PK `id`, UNIQUE `cert_id`

```mermaid
erDiagram
    USERS {
        int id PK
        string uid UK
        string name
        string email UK
        string role
        string provider
    }
    STAFF {
        int id PK
        string emp_id UK
        string name
        string email
        string role
        string status
        string account_no
        string upi_link
    }
    QR_CAMPAIGNS_RTDB {
        string id PK
        string collegeName
        string label
        number amount
        string startDate
        string endDate
        string duration
        boolean active
    }
    QR_SUBMISSIONS_RTDB {
        string id PK
        string qrId
        string studentId
        string fullName
        string email
        number amount
        boolean imported
        string submittedAt
    }
    STUDENTS {
        int id PK
        string student_id UK
        string name
        string email
        string college
        string domain
        string start_date
        string fee_total
        string fee_paid
        string payment_status
        string cert_id
        boolean cert_hold
    }
    PAYMENTS {
        int id PK
        string txn_id UK
        string student_name
        string amount
        string method
        string status
        string course
        string date
    }
    CLIENTS {
        int id PK
        string client_id UK
        string name
        string contract_value
        string pipeline_status
    }
    EXPENSES_RTDB {
        string id PK
        string title
        string category
        number amount
        string date
        string status
        string submittedBy
        string approvedBy
        string proofUrl
    }
    REVENUE_RTDB {
        string id PK
        string date
        string source
        string referenceId
        string payer
        number amount
        string status
        string createdBy
    }

    QR_CAMPAIGNS_RTDB ||--o{ QR_SUBMISSIONS_RTDB : "collects via qrId"
    QR_SUBMISSIONS_RTDB }o..|| STUDENTS : "soft-links studentId on import"
    STUDENTS }o..o{ PAYMENTS : "weakly matches student_name text"
    USERS }o..o| STUDENTS : "shares email text"
    USERS }o..o| STAFF : "shares email text"
    STAFF }o..o{ EXPENSES_RTDB : "submittedBy/approvedBy email text"
    CLIENTS }o..o{ REVENUE_RTDB : "referenceId auto-syncs service revenue"
```

---

## 13. Source Code Reference Map

| Module | File Path | Function/Model | Responsibility | Reusable? | Integration Notes |
| --- | --- | --- | --- | --- | --- |
| **App Routing** | `src/App.tsx` | `App`, `AppShell`, routes | Top-level SPA router; `/admin`, `/admin-erp`, `/dashboard`, `/join/:qrId`, `/verify/:id`, `/studentverify/:id`. | **Yes** | Add dedicated mobile-first Finance Tracker route inside `<ProtectedRoute requiredRole="admin">` and/or hook into ERP tabs. |
| **Route Auth Guard** | `src/components/layout/ProtectedRoute.tsx` | `ProtectedRoute` | Checks `useAuth` & `localStorage['atideto_sql_user']`. | **Extend** | Currently auto-writes default admin user if role/mode is `'admin'`—must disable fallback auto-login for secure Finance Tracker. |
| **Auth State Hook** | `src/hooks/useAuth.tsx` | `useAuth`, `checkIsAdmin`, `User` | Resolves current SQL/Firebase user + admin flag via `@atideto.in` or `ADMIN_EMAILS`. | **Yes** | Reuse user `{ uid, name, email, role }`; correlate `email` to `staff` `emp_id` for member attribution. |
| **Client Auth Token** | `src/lib/authToken.ts` | `getAuthHeaders`, `generateClientAuthToken`, `storeAuthToken` | Reads/stores bearer token in `atideto_auth_token`. | **Extend** | Remove insecure `generateClientAuthToken` pseudo-signature; send genuine server HMAC tokens on all `/api/*` requests. |
| **Server Token Guard** | `server/authTokens.cjs` | `signAuthToken`, `authenticateAdmin`, `isAdminIdentity` | HMAC-SHA256 bearer verification & admin check. | **Yes** | Currently wired only in `server/mail/router.cjs`—apply across all ERP & new Finance endpoints. |
| **ERP Shell** | `src/components/dashboard/AdminErpDashboard.tsx` | `AdminErpShell`, `SIDEBAR_GROUPS`, Mobile Drawer, Bottom Dock | Desktop sidebar, responsive hamburger drawer, mobile 5-button bottom dock (`Finance` -> `finance-hub`), top-bar Save/Sync. | **Yes** | Finance nav items already map cleanly to FinanceHub; keep mobile bottom dock alignment. |
| **ERP Global Context** | `src/components/dashboard/admin/AdminErpContext.tsx` | `AdminErpProvider`, `useAdminErp`, `handleBulkPaymentUpdate`, `handleUpdateBatch`, `handleSaveAllErpContents`, `syncAllDataFromDb` | Central state container & 30s cloud sync consumer for `students`, `paymentsList`, `revenueList`, `expenseList`, `staffMembers`, `crmClients`. | **Extend** | Fix missing auto-persistence on `expenseList`/`revenueList` updates; unify payment writes across ledgers. |
| **Shared UI Kit** | `src/components/dashboard/admin/ErpSharedUi.tsx` | `ErpPageHeader`, `ErpStatTile`, `StudentFilterToolbar`, `BulkPaymentBar`, `PaginationControls`, `ViewSwitcher` | Minimal slate/white ERP widgets, responsive stat grids & toolbars. | **Yes** | Directly reusable for Overview & Student Fees views on mobile and desktop. |
| **Right Action Drawer** | `src/components/dashboard/admin/AdminRightDrawer.tsx` | `AdminRightDrawer` (`edit-student`, `add-payment`, `add-staff`/`edit-staff`, `add-client`/`edit-client`) | Slide-over forms for student fee edits, manual payment append, staff bank/UPI editing, client billing. | **Extend** | `edit-student` & `add-payment` must update unified payment transactions rather than drifting from `revenueList` and `paymentsList`. |
| **Internship Workspace** | `src/components/dashboard/admin/tabs/InternshipsWorkspaceTab.tsx` | `InternshipsWorkspaceTab` | Cohort allocations & domain track catalogue. | **Yes (Read)** | No rebuild needed; keep internship management untouched. |
| **Batch Grouping** | `src/components/dashboard/BatchGroupCards.tsx` | `groupStudentsIntoBatches`, `BatchGroup`, `BatchUpdatePayload` | Dynamically groups students by college, batch label, dates, and fee. | **Yes** | Reusable directly in Finance Tracker to list Internship Batches on mobile without new batch DB tables. |
| **QR Campaign Store** | `src/lib/qrStore.ts` | `QrCampaign`, `QrSubmission`, `fetchQrCampaigns`, `submitQrForm`, `markQrSubmissionImported` | RTDB + `localStorage` CRUD for QR campaigns and submissions. | **Yes** | Preserves per-campaign `amount` (`₹`); should later add `active` enforcement and campaign fee edit warnings. |
| **QR Intake Admin UI** | `src/components/dashboard/QrCodesPanel.tsx` | `QrCodesPanel`, `toStudentRecord`, `applyQrSubmissionToRegistry` | Generates QR codes, sets fee, imports/re-syncs submissions to `StudentCohortRecord`. | **Extend (Minor)** | Guard `applyQrSubmissionToRegistry` so re-syncing does not clobber already-settled `paymentStatus` or paid fees! |
| **Public QR Form** | `src/pages/QrRegistration.tsx` | `QrRegistration`, `handleSubmit` | Public student intake `/join/:qrId` attaching `campaign.amount` & pushing to `qrSubmissions` + `registrations`. | **Yes** | Enforce `campaign.active` check before allowing submissions if campaigns can be paused. |
| **Student Registry Store** | `src/lib/certificateStore.ts` | `StudentCohortRecord`, `FinalizedPaymentRecord`, `saveFinalizedPayment`, `deduplicateAndMergeStudents`, `toggleStudentCertificateHold`, `parseCurrencyNumber` | Core `localStorage` cache, document ID generator (`ATD-INT`/`ATD-OFL`/`ATD-ATT`), fee currency parser, cert hold flag. | **Extend** | Remove hardcoded baseline payment overrides once database ledger is authoritative; guard against `paymentStatus` stale strings. |
| **Student Sorting & Fee Math** | `src/lib/studentSorting.ts` | `getStudentPaidAmount`, `getStudentDueAmount`, `sortStudentsList` | Computes numeric `feePaid` and `feeTotal - feePaid` due amounts & sort orders. | **Yes** | Reusable helper logic; supplement with backend integer/paise calculations. |
| **API Client** | `src/lib/api.ts` | `getStudentsFromDb`, `updateStudentInDb`, `updateStudentsBulkInDb`, `recordPaymentInDb`, `getPaymentsFromDb`, `getStaffFromDb`, `verifyCertificateFromDb` | Orchestrates Cloud RTDB -> Node REST -> `localStorage` fallback chain. | **Extend** | Replace RTDB-first full-array overwrites with transactional API calls `/api/finance/*` when backend is authoritative. |
| **Cloud Sync Engine** | `src/lib/cloudSync.ts` | `fetchCloud*`, `saveCloudExpenses`, `saveCloudRevenue`, `saveCloudPayments`, `subscribeToCloudSync` | Unauthenticated RTDB REST `GET`/`PUT` and 30s `meta.json` polling listener. | **Refactor/Replace for Finance** | Whole-array `PUT` causes silent overwrite conflicts under concurrent mobile usage; key by ID or move to MySQL API. |
| **Finance Hub & Tabs** | `src/components/dashboard/FinanceHub.tsx`, `FinanceOverview.tsx`, `StudentFeesTab.tsx`, `RevenueTab.tsx`, `ExpensesTab.tsx`, `ProfitReportTab.tsx` | `FinanceHub`, `FinanceOverview`, `StudentFeesTab`, `RevenueTab`, `ExpensesTab`, `ProfitReportTab` | Existing 5-tab financial UI with date filters, KPIs, student fee table, revenue & expense CRUD, Firebase proof upload, PDF/CSV export. | **Extend** | Unify data source, add mobile card layouts (replacing `min-w-[900px]` table), add member/category fields, optional receipt proof, instant auto-persist. |
| **Finance Domain Logic** | `src/lib/financeTypes.ts`, `financeCalculations.ts`, `financeMigration.ts`, `financeReports.ts` | `RevenueRecord`, `ExpenseRecord`, `calculateRevenueTotals`, `calculateExpenseTotals`, `calculateProfit`, `migrateHistoricalData`, `generateProfitReport` | Types, period aggregations, jsPDF/CSV report builders. | **Extend** | Add missing expense categories, member spender/funding/reimbursement fields, cash vs expected revenue separation, IST timezone dates, idempotent migration. |
| **Certificate & Student Portals** | `src/components/dashboard/admin/tabs/CredentialsWorkspaceTab.tsx`, `src/components/dashboard/StudentBlackWhiteDashboard.tsx`, `src/pages/StudentVerify.tsx` | `CredentialsWorkspaceTab`, `StudentBlackWhiteDashboard`, `StudentVerify` | Credentials issuance, manual `certHold` toggle, student Tuition/Certificates view, public verify page. | **Yes** | Reads `student.feePaid`, `feeTotal`, `paymentStatus`, `certHold`—ensuring single-source fee updates keeps all 3 automatically synchronized. |
| **Team & Bank Info** | `src/components/dashboard/admin/tabs/OrganizationTabs.tsx` | `StaffTab`, `ClientsTab` | Displays staff (`EMP-*`), payout account/UPI info, CRM clients. | **Yes** | Staff IDs/UPI info can directly support expense spender selection & future reimbursement payouts. |
| **Backend Server & Schema** | `server/server.cjs`, `server/schema.sql`, `server/migrate.cjs` | `appHandler`, `handlePaymentsPost`, `handleStudentsPut`, `handleStudentsBulkPut`, `handleQueryPost`, MySQL tables | Node HTTP router, raw `mysql2` pool, table DDL & migrations. | **Extend / Secure** | Add auth middleware, SQL transactions, new normalized financial tables (`internship_fee_ledgers`, `payment_transactions`, `company_expenses`, `finance_audit_logs`), repair `students` schema drift (`end_date`, `cert_hold`), restrict `/api/database/query`. |

---

## 14. Current Financial Data Limitations

### A. Financial Classification Audit (Section 9 Requirements)

| Financial Concept | Current ERP Support | Technical Location & Behavior | Gaps & Business Rule Check |
| --- | --- | --- | --- |
| **Expected Internship Revenue** | **PARTIALLY SUPPORTED** | Sum of `student.feeTotal` across cohort (`StudentFeesTab.tsx` only computes `paidSum` & `dueSum`, not combined total contract value cleanly if `"To Be Decided by Admin"` is present). | Needs numeric integer storage + batch/cohort roll-ups (`SUM(assigned_fee)`). |
| **Received Internship Payments** | **PARTIALLY SUPPORTED** | Tracked separately in `student.feePaid`, `payments` ledger, and `revenueList` (`source === 'internship'`). | **CRITICAL:** Editing student fee doesn't create `revenueList` entry; `migrateHistoricalData` double-counts if `paymentsList` and `students` overlap! |
| **Pending Internship Payments** | **SUPPORTED (Calculated Client-Side)** | `getStudentDueAmount(s)` (`studentSorting.ts:138`) computes `Math.max(0, total - paid)`. Correctly **excluded** from `calculateRevenueTotals` (`status === 'confirmed'`). | Works reliably once `feeTotal`/`feePaid` are numeric and kept accurate. |
| **Certificate Revenue** | **NOT IMPLEMENTED** | Only `RevenueSource = 'internship' | 'service'` exists (`financeTypes.ts:1`). No separate certificate fee workflow. | Requires business clarification: are certificate fees separate or bundled into internship fees? |
| **Client Service Revenue** | **SUPPORTED (`RevenueTab`)** | `crmClients[].receivedAmount` auto-syncs into `RevenueRecord` (`source: 'service'`, `RevenueTab.tsx:79-121`). | Sync matches by heuristic (`referenceId === c.id && Math.abs(r.amount - received) < 1`), which breaks on partial incremental CRM payments! |
| **Company Expenses** | **PARTIALLY SUPPORTED (`ExpensesTab`)** | `ExpenseRecord` (`status: 'approved' | 'pending_review' | 'rejected'`). Stored in React state + RTDB `/erp_live/expenses.json` + legacy `atideto_expenses`. | Missing auto-save on mutation, missing member attribution, missing several real categories (`Food and snacks`, `Transportation`, `Client meetings`, etc.). |
| **Member-Funded Company Expenses** | **NOT IMPLEMENTED** | `ExpenseRecord.submittedBy` only tracks who typed the form, not whose money paid (`company` vs `member_wallet`) or whether paid from pocket. | Essential for multi-founder/team startups; needs `paid_by_member_id` & `funding_source`. |
| **Company-Funded Expenses** | **IMPLICIT ONLY** | `method` (`'Corporate Card'`, `'Bank Transfer'`, `'UPI'`) implies company payment without explicit flag. | Must distinguish company-account spend from personal member spend so reimbursements don't double-count! |
| **Reimbursements** | **NOT IMPLEMENTED** | No `reimbursement_status` (`not_required`, `pending`, `reimbursed`), payout reference, or reimbursement date. | **Accounting Rule Risk:** Paying back a member must settle liability without counting the expense twice in Profit/Loss! |
| **Member Capital Contributions** | **NOT IMPLEMENTED** | No capital/equity/loan table or type; entering founder cash infusion via `RevenueTab` would falsely inflate operating revenue & profit! | Must NEVER classify capital inflow as sales revenue. Requires explicit Equity/Contribution ledger or cash-pool separation. |
| **Refunds** | **PARTIALLY SUPPORTED** | `RevenueStatus` includes `'refunded'` (`financeTypes.ts:2`). `calculateRevenueTotals` separates `refunded` from `confirmed`, **but** `calculateProfit` (`L150`) does NOT link refunds to a specific student's `feePaid`/`paymentStatus` (`netProfit = confirmedTotal - approvedExpenses` ignores `refunded`). | Needs reversal/credit transaction linked to student ledger so refund reduces `feePaid` and recalculates `due` & `netCash`. |

### B. Verification of Proposed Overview Formula (Section 9 Numerical Example)
With normalized student ledgers + cash transactions + company expenses:
- **Expected Internship Revenue:** `SUM(assigned_fee_paise)` across active non-waived students (e.g., `INR 25,000`).
- **Received Internship Revenue:** `SUM(verified_cash_payments) - SUM(refunds)` (e.g., `INR 20,000`). **Pending fees are strictly excluded.**
- **Pending Internship Revenue:** `SUM(MAX(0, assigned_fee - net_paid))` (e.g., `INR 5,000`), verifying `Expected (25,000) = Received (20,000) + Pending (5,000)` unless individual discounts/overpayments exist.
- **Recorded Company Expenses:** `SUM(approved company expenses)` where a single underlying expense row counts **once** regardless of subsequent reimbursement (`INR 4,000`).
- **Net Cash Surplus After Expenses (Cash Basis):** `Received Internship Revenue (20,000) - Recorded Company Expenses (4,000) = INR 16,000` (distinct from accrual revenue, service revenue, and member capital balance!). Today's `FinanceOverview.tsx` mixes `revenueList` (`confirmed` service + migrated batches) with `approvedExpenses`, and would miscalculate if pending dues or capital injections entered the same model.

---

## 15. Finance Tracker Integration Opportunities

The planned **Company Finance Tracker** (Module A: Internship Payments + Module B: Company & Member Expenses + Centralized Overview) maps onto the existing ERP as follows:

- **Reusing Without Rebuilding:**
  - **QR Campaigns & Student Admission:** Keep `QrCodesPanel.tsx`, `qrStore.ts`, and `QrRegistration.tsx` completely intact for creating campaigns, collecting student data, and importing to `students`.
  - **Batch Grouping Logic:** Reuse `groupStudentsIntoBatches()` (`BatchGroupCards.tsx`) to populate the "Select Internship Batch" mobile screen automatically.
  - **Authentication Foundation:** Reuse `Login.tsx`, `useAuth.tsx`, and `server/authTokens.cjs` HMAC tokens.
  - **Visual Design System & Shared Widgets:** Reuse Tailwind neutral palette tokens, `ErpPageHeader`, `ErpStatTile`, `PaginationControls`, INR formatters (`formatCurrency` in `financeCalculations.ts`), PDF/CSV generators (`financeReports.ts`), and `lucide-react` icons.
  - **Firebase Storage Proof Upload:** Reuse `ExpensesTab.tsx`'s `uploadBytesResumable` helper for optional mobile camera/gallery receipt attachments.
- **Extending Rather Than Replacing:**
  - Connect **FinanceHub** (`AdminErpDashboard`) and any dedicated mobile Finance Tracker route (`/finance` or `/admin?tab=finance-hub`) to the **same backend API & database ledger** so changes in either screen reflect identically across desktop ERP, Student Portal, and mobile Tracker.

```mermaid
flowchart TD
    MobileUser["Company Member (Mobile Phone)"]
    DesktopAdmin["Admin User (Desktop ERP /admin)"]

    MobileRoute["Dedicated Mobile-First Finance View (/admin?tab=finance-hub or /finance)"]
    ExistingFinance["Existing FinanceHub Tabs (Overview, StudentFees, Revenue, Expenses, Profit)"]
    StudentMgmt["Existing Student & QR Modules (QrCodesPanel, StudentsDirectory, AdminRightDrawer)"]

    AuthGuard["ProtectedRoute + Verified HMAC Bearer Auth"]
    FinanceApi["Unified Node.js Finance API (/api/finance/* + secured /api/students & /api/payments)"]
    TxLayer["MySQL InnoDB Transaction Manager (beginTransaction / commit / rollback)"]

    StudentsTbl["MySQL students (authoritative summary cached + RTDB mirror update)"]
    PayLedgerTbl["MySQL payment_transactions (immutable receipts, partial/refund, idempotency_key)"]
    ExpTbl["MySQL company_expenses (member spender, funding_source, optional receipt URL)"]
    AuditTbl["MySQL finance_audit_logs (who, what, old_val, new_val, timestamp)"]

    MobileUser --> MobileRoute
    DesktopAdmin --> ExistingFinance
    DesktopAdmin --> StudentMgmt

    MobileRoute --> AuthGuard
    ExistingFinance --> AuthGuard
    StudentMgmt --> AuthGuard

    AuthGuard --> FinanceApi
    FinanceApi --> TxLayer
    TxLayer --> StudentsTbl
    TxLayer --> PayLedgerTbl
    TxLayer --> ExpTbl
    TxLayer --> AuditTbl
```

---

## 16. Recommended Source of Truth

**Recommendation:** Adopt **MySQL (InnoDB via Node.js `/api/*`) as the authoritative Financial Source of Truth**, using Firebase RTDB only as an optional **real-time notification/read mirror** (never as an unauthenticated client-writable master array for money).

### Architectural Justification
1. **ACID Transactions Already Available:** `mysql2/promise` already runs InnoDB in this repo (`server/schema.sql`, and `server/mail/repository.cjs:347` already demonstrates `beginTransaction`/`commit`/`rollback`). Ledger appends (creating a `payment_transactions` row + recomputing `students.fee_paid` + writing an `audit_log`) **must** be atomic—something Firebase RTDB full-array HTTP `PUT` cannot guarantee.
2. **Preventing Lost Updates Under Concurrency:** Right now, `saveCloudExpenses` and `saveCloudRevenue` (`cloudSync.ts:367,397`) execute `PUT /erp_live/expenses.json` overwriting the whole array. Two mobile members editing within 30 seconds silently overwrite each other. Row-level SQL `INSERT`/`UPDATE` with optimistic locking/version checks (`updated_at` / `version`) eliminates array-overwrite data loss.
3. **Server-Side Validation & Authorization:** Only the Node/MySQL backend executes trusted business logic (`amount > 0`, overpayment prevention, `authenticateAdmin` user attribution from verified JWT/HMAC token rather than trusting client JSON).
4. **No Separate Database Introduced:** Reuses the existing `atideto` MySQL database (`server/schema.sql` + `server/migrate.cjs`), honoring Phase 0/Phase 1 constraints without introducing Postgres/Supabase/MongoDB alongside MySQL.
5. **Compatibility Note:** If the ERP is deployed serverless (e.g., Vercel) where cloud MySQL latency/availability matters, `DATABASE_URL` / cloud MySQL (`DB_SSL=true` is already coded in `server/server.cjs:110` and `migrate.cjs:28`!) serves as the shared production instance. Firebase Storage (`finance/proofs/*`) stays as the blob store for optional receipt photos/PDFs, storing only the validated HTTPS URL in MySQL.

---

## 17. Data Synchronization Strategy

### Scenario Analysis: Four Members Simultaneously Using Mobile Tracker & Desktop ERP
> *Member A records an INR 600 partial payment on mobile while Member B views the same student in Desktop ERP.*

#### Why Current Mechanism Fails This Scenario
1. `ExpensesTab` and `RevenueTab` do not auto-save to RTDB at all until the top-bar `Save` button is pressed.
2. `saveCloudStudents` / `saveCloudPayments` overwrite whole JSON arrays (`PUT`), causing Member A and Member B to overwrite each other's unrelated edits if both press save/submit concurrently.
3. Updating `student.feePaid` leaves `paymentsList` and `revenueList` stale, so Member B on `FinanceOverview` or `StudentFeesTab` sees mismatched totals.

#### Recommended Simplest Reliable Sync Approach (No WebSockets or Microservices Needed)
1. **Single Write Path (Transactional Command Endpoints):**
   - Both the mobile Finance Tracker and Desktop ERP `AdminRightDrawer` / `StudentFeesTab` call the same API endpoints (`POST /api/finance/payments`, `PATCH /api/finance/students/:id/fee`, `POST /api/finance/expenses`).
   - Inside one MySQL transaction (`conn.beginTransaction()`): lock student row (`SELECT ... FOR UPDATE`), validate `amount > 0`, insert immutable `payment_transactions` row keyed by `client_idempotency_key` (`UNIQUE`), recompute `fee_paid` and derived `payment_status` server-side from the transaction sum, update `students` cached summary, insert `finance_audit_logs`, and `COMMIT`.
2. **Idempotent Submissions & Double-Tap Protection:**
   - Mobile UI generates a UUID `idempotencyKey` per form session (`crypto.randomUUID()`), disables the Submit button while pending, and sends `idempotencyKey` in the `POST` body. Retrying a flaky mobile 4G/5G request returns the original saved transaction (`200`) instead of charging/recording twice!
3. **Cache Invalidation & Refetch (`@tanstack/react-query` Already Installed!):**
   - Rather than ad-hoc `window` events + manual arrays, use the existing `QueryClientProvider` (`src/App.tsx`): every successful mutation invalidates `['finance', 'overview']`, `['students']`, and `['expenses']`, immediately refreshing local UI.
   - To notify Member B's open Desktop ERP tab without heavy WebSockets: keep the lightweight 30-second `/erp_live/meta.json` ping (written by the server or mutation hook) OR simply use `refetchOnWindowFocus: true` / 20–30s polling interval on active Finance queries when the tab is visible (`document.visibilityState === 'visible'`), ensuring Member B sees Member A's update automatically within seconds.
4. **Offline / Network Failure Handling on Mobile:**
   - Do **not** silently spoof success with a fake local payment when the server fails. Show clear error feedback with retry preserving form values (and reusing the same `idempotencyKey` on retry).

---

## 18. Mobile UX Integration Recommendations

### 1. Alignment with Existing ERP Navigation
`AdminErpDashboard.tsx` already has a fixed **Mobile Bottom Dock** (`lg:hidden fixed bottom-0`, `L555-581`) with 5 tabs (`Overview`, `Students`, `Admissions`, `Credentials`, `Finance` -> `finance-hub`), plus a slide-in mobile drawer (`L504-546`). `FinanceHub.tsx` already routes `Overview`, `Student Fees`, `Revenue`, `Expenses`, `Profit` cleanly. Therefore, placing **`Company Finance` (`Overview`, `Internship Payments`, `Expenses`)** right under the existing `Finance` bottom-dock item (or as a dedicated mobile-optimized view toggled from `/admin?tab=finance-hub` or `/finance`) matches existing conventions seamlessly.

### 2. Mobile Blockers Identified in Current ERP Components
- **Wide Non-Responsive Tables:** `ExpensesTab.tsx` (`L379`) uses `min-w-[900px]`, `StudentBlackWhiteDashboard.tsx` uses `min-w-[760px]`, and `StudentFeesTab.tsx` (`L216`) renders a 7-column `<table>` with no mobile card view (`AdminErpContext` already supports `getViewMode(..., 'grid')` on <768px for Students/Staff, **but `StudentFeesTab` and `ExpensesTab` do not use card lists on mobile!**). Horizontal scrolling inside tables makes one-handed mobile updates frustrating.
- **Native Browser `prompt()` / `confirm()`:** `ExpensesTab.tsx` (`L247`, `L267`) and `RevenueTab.tsx` (`L238`) use blocking `window.prompt()` and `window.confirm()`, which behave poorly in mobile WebViews and PWAs. Replace with accessible React confirmation sheets/modals (`@radix-ui/react-dialog` / `vaul` bottom drawer—both already installed in `package.json`!).
- **Mandatory File Upload & Complex Form (`ExpensesTab.tsx`):** Currently requires Expense ID manual/prefilled input, Title, Category, Business Purpose textarea, Date, Amount, Vendor, Payment Method, **Mandatory File Proof (`L192`)**, Status dropdown, and Notes (`L538-730`)—11 fields to record a ₹350 snack purchase!
- **Top-Bar `Save` Dependency:** Mobile users expect pressing **"Save Expense"** or **"Confirm Payment"** inside the drawer to persist immediately to the database—never requiring a second tap on a tiny top-bar `Save` button (`AdminErpDashboard.tsx:391`).
- **Numeric Input UX:** Add `inputMode="decimal"` / `inputMode="numeric"` on mobile amount inputs so iOS/Android launch the numeric keypad cleanly, plus quick-amount chips (e.g., Full Due / 50% / Custom for student fees).
- **Period Filter & Currency Formatting:** Keep `INR` `en-IN` formatting (`formatCurrency` in `financeCalculations.ts`), add quick presets (`Today`, `This Month`, `All Time`, `Custom`), and ensure `100dvh` bottom-safe padding above the `h-14` mobile bottom dock (`pb-20`).
- **Accessibility & Feedback:** Ensure ≥44px touch targets on mobile list rows and action buttons (current Finance buttons use `h-7`/`h-8` — 28–32px, too small for thumb taps), clear `Loader2` disabled submit states, actionable error messages, and empty states with a single primary CTA.

---

## 19. Security and Data Integrity Findings

| Area | Existing Protections | Missing Protections & Risks | Severity |
| --- | --- | --- | --- |
| **Authentication & Route Guard** | `ProtectedRoute` + `Login.tsx` with SQL/RTDB/Firebase Auth & 2FA endpoints (`/api/auth/*`). | Opening `/admin` or `/admin-erp` auto-logs in as default `'usr-admin-01'` in `localStorage` (`Dashboard.tsx:93-100`). `ProtectedRoute.tsx:39-47` also auto-writes default admin. | **CRITICAL (P0)** |
| **Token Signing & Forgery** | `server/authTokens.cjs` implements real HMAC-SHA256 tokens verified on `/api/mail/*`. | `generateClientAuthToken()` (`src/lib/authToken.ts:12-40`) manufactures a fake deterministic signature client-side; `server/authTokens.cjs` also falls back to a hardcoded string secret if `JWT_SECRET` env var is unset. | **CRITICAL (P0)** |
| **Backend Endpoint Authorization** | `/api/mail/*` checks `authenticateAdmin` / `authenticateWorker` (`server/mail/router.cjs`). | `/api/students`, `/api/students/bulk`, `/api/payments`, `/api/staff` (exposes bank account numbers, IFSC codes, UPI QR images!), `/api/clients`, `/api/registrations`, `/api/certificates`, and `POST /api/database/query` (arbitrary raw SQL execution!) have **ZERO authentication or RBAC checks**. | **CRITICAL (P0)** |
| **Firebase RTDB & Storage Exposure** | Client uploads scoped under `finance/proofs/{id}/`. | Client `cloudSync.ts` & `qrStore.ts` fetch/overwrite `/erp_live/*.json` with plain unauthenticated HTTP `GET`/`PUT` (no `?auth=` ID token). Live Firebase Console Security Rules could not be verified from repo alone. | **HIGH (P0)** |
| **Hardcoded Fallback Credentials** | Optional env var overrides (`ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_TOTP_SECRET`, `DB_PASSWORD`). | `server/server.cjs` & `src/lib/api.ts` embed fallback passwords for admin, built-in staff, and students, plus a fallback base32 TOTP secret and static backup codes in source code (`server.cjs:206-241, 377-378`; `seed.cjs` stores plaintext passwords). | **CRITICAL (P0)** |
| **Monetary Validation & Overpayment** | `ExpensesTab` & `RevenueTab` check `amount > 0` in UI before submit. | Backend `/api/payments` (`server.cjs:1763`) and `/api/students/:id` perform **no** server validation: negative strings, non-numeric text, `NaN`, or `feePaid > feeTotal` are accepted unconditionally. No overpayment check or rounding control. | **HIGH (P0)** |
| **Concurrent Updates & Transactions** | Only `mail_campaign_recipients` uses SQL transactions (`server/mail/repository.cjs:347`). | Full-array Firebase RTDB `PUT` (`saveCloudStudents`, `saveCloudExpenses`, `saveCloudRevenue`, `saveCloudPayments`) overwrites concurrent changes silently. MySQL ERP endpoints use no transactions. | **HIGH (P0)** |
| **Financial Precision & Formatting** | `financeTypes.ts` stores `amount` as JS `number` cleanly. | Student & Payment MySQL tables store amounts as formatted `VARCHAR(50)` strings (`"₹34,000"`). Regex stripping can misparse malformed strings; integer paise (`BIGINT`/`INT`) or `DECIMAL(12,2)` is required. | **MEDIUM (P1)** |
| **Audit Trails & Soft Delete** | `ExpenseRecord` stores `submittedBy`/`submittedAt` & `approvedBy`/`approvedAt`. | **Zero** immutable financial audit log (`audit_logs`); deleting an expense/revenue/student hard-deletes rows (`DELETE FROM students` / `filter()`), erasing history; `students.fee_paid` changes leave zero history. | **HIGH (P0)** |
| **Receipt Upload Security** | `ExpensesTab` validates MIME type (`pdf`, `jpg`, `png`) & size (`<= 5MB`) client-side (`L132-143`). | No server-side signature/MIME check, no malware/content-type enforcement on upload URL, `proofUrl` rendered raw in `<iframe>`/`<img>` (`L507-516`), and no cleanup of orphaned files in Storage when an expense is deleted. | **MEDIUM (P1)** |
| **Student PII Protection** | `/api/verify/:id` expects a certificate/student ID query param. | `GET /api/students`, `GET /api/registrations`, `POST /api/database/query`, and unauthenticated `/erp_live/students.json` expose all students' emails, phones, register numbers, and fee statuses without auth. | **HIGH (P0)** |

---

## 20. Feature Capability Matrix

| Capability | Classification | Source Code Reference / Notes |
| --- | --- | --- |
| View internship batches from ERP | **IMPLEMENTED** | `groupStudentsIntoBatches()` in `src/components/dashboard/BatchGroupCards.tsx` (`L112-186`). |
| View students & assigned fee per batch | **IMPLEMENTED** | `BatchGroupCards.tsx` + `StudentFeesTab.tsx` (`Students` array & `feeTotal`). |
| Search students & filter by Paid/Due status | **IMPLEMENTED** | `StudentFeesTab.tsx` (`L37-60`) & `AdminErpContext.tsx` (`filterPayment`). |
| Record full student payment | **PARTIALLY IMPLEMENTED** | `AdminRightDrawer.tsx` (`edit-student`) & `BulkPaymentBar`; updates `students` + `FinalizedPayments`, **does not** keep `payments` and `revenueList` synchronized cleanly. |
| Record partial student payment & view pending due | **PARTIALLY IMPLEMENTED** | Can set `feePaid` string & `'Partial Paid'`; `getStudentDueAmount` calculates remaining balance, but no installment ledger or add-to-paid workflow exists. |
| Multiple installment payments per student | **NOT IMPLEMENTED** | No `student_id`-linked `payment_transactions` table or installment history UI per student. |
| Authorized edit of student's assigned fee | **PARTIALLY IMPLEMENTED** | Editable in UI (`AdminRightDrawer`, `BulkPaymentBar`, `BatchGroupCards`), **not** authorized/audited on backend. |
| Correct / reverse / refund incorrect payment entries | **NOT IMPLEMENTED** | `RevenueStatus` has `'refunded'` label only (`financeTypes.ts`); no student-linked payment correction/reversal workflow with audit log. |
| Bidirectional sync (Tracker <-> ERP <-> Student Portal) | **NOT IMPLEMENTED** | `revenueList`, `paymentsList`, and `students.feePaid` are currently three separate state arrays with manual migration/sync gaps. |
| QR campaign fee configuration & propagation | **IMPLEMENTED** | `QrCodesPanel.tsx` (`createForm.amount`), `qrStore.ts` (`QrCampaign.amount`), `QrRegistration.tsx`. |
| Duplicate QR submission blocking & campaign expiry | **NOT IMPLEMENTED** | Neither `QrCampaign.active === false` nor duplicate email/regNo checks block `/join/:qrId` submissions (`QrRegistration.tsx`). |
| Quick mobile expense recording (optional receipt) | **NOT IMPLEMENTED** | `ExpensesTab.tsx` enforces 11-field desktop form + **mandatory** file proof upload (`L192-195`). |
| Instant auto-save of expenses/revenue on submit | **NOT IMPLEMENTED** | `ExpensesTab` & `RevenueTab` mutate local React state only; persistence waits for manual top-bar **Save** click (`AdminErpContext.tsx:1903`). |
| Requested expense categories (Snacks, Transport, etc.) | **PARTIALLY IMPLEMENTED** | Only 7 tech/infra categories exist (`financeTypes.ts:79-87`); misses `Food and snacks`, `Transportation`, `Client meetings`, `Hardware and equipment`, `Office supplies`, `Internship operations`, `Certificate preparation`. |
| Member-wise & company-wide expense tracking | **PARTIALLY IMPLEMENTED** | `submittedBy` exists (UI column), **missing** `spentBy` member FK/filter, company vs member-funded distinction, and member-wise breakdown summaries. |
| Edit authorized expense entries & view history | **PARTIALLY IMPLEMENTED** | Edit modal exists (`ExpensesTab.tsx:113`), **no** ownership authorization check or edit history audit log. |
| Monthly & yearly financial reports (PDF / CSV) | **IMPLEMENTED** | `financeReports.ts` + `financeCalculations.ts` date presets (`today`..`this_year`..`custom`) + Profit Report export. |
| Centralized Overview (Expected vs Received vs Pending vs Expenses) | **PARTIALLY IMPLEMENTED** | `FinanceOverview.tsx` shows Revenue, Approved Expenses, Net Profit & Shares, **but** mixes `revenueList` with live `students`/`crmClients` sums and omits Expected/Pending pipeline KPIs & member capital boundaries. |
| Live Firebase RTDB / Storage Security Rules & Prod MySQL State | **UNABLE TO VERIFY** | Rules live in Firebase Console outside repo; live MySQL instance & production host `.env` values are external and not inspected here. |

---

## 21. Gap Analysis

| Requirement | Existing Support | Missing Capability | Required Change | Risk | Priority |
| --- | --- | --- | --- | --- | --- |
| **Server-Side Auth & RBAC on All ERP/Finance APIs** | `server/authTokens.cjs` HMAC verifier used on `/api/mail/*` | Middleware missing on `/api/students`, `/api/payments`, `/api/staff`, `/api/database/query`; client auto-admin bypass on `/admin`; hardcoded passwords/TOTP defaults | **Extend existing functionality** + **Refactor only if necessary** | Exposed PII/bank data & unauthorized fee/expense tampering | **P0** |
| **Normalized MySQL Ledger Schema & Migration** | `students` & flat `payments` in `schema.sql` (`migrate.cjs` runner exists) | Missing `payment_transactions` (linked by `student_id`, decimal/paise, `idempotency_key`), `company_expenses`, `finance_audit_logs`, `students` schema drift (`end_date`, `cert_hold`) | **Add new functionality** (New SQL migration file via `server/migrate.cjs`) | Double-counting, lost updates, text-string parsing bugs | **P0** |
| **Single Source of Truth & Payment Roll-up API** | `POST /api/payments`, `PUT /api/students/:id` | Transactional endpoint recording payment -> updating `students.fee_paid`/`payment_status` -> logging audit entry -> appearing in `FinanceOverview` without RTDB full-array `PUT` overwrite | **Extend existing functionality** & **Add new functionality** | Finance Tracker & ERP showing conflicting student balances | **P0** |
| **Immediate Expense Persistence & Concurrency** | `ExpensesTab.tsx`, `expenseList` in `AdminErpContext` | Mutations currently live only in React memory until top-bar `Save` is clicked; RTDB `PUT` overwrites array concurrently | **Extend existing functionality** (Persist directly to MySQL `/api/finance/expenses`) | Silent expense data loss on mobile close/reload | **P0** |
| **Company Member Attribution & Permission Model** | `staff` table (`emp_id`, UPI/bank details), `users` (`uid`, `email`), `ADMIN_EMAILS` | Linking authenticated `user`/`staff` `emp_id` to payments/expenses (`spent_by`, `recorded_by`, `updated_by`), handling deactivated members | **Extend existing functionality** | Cannot verify who paid/edited an entry or filter member-wise reliably | **P0** |
| **Expense Model Extensions & Optional Receipt** | `ExpenseRecord`, Firebase Storage upload helper in `ExpensesTab.tsx` | Missing 6+ requested categories (`Food and snacks`, `Transportation`, `Client meetings`, etc.), `spentBy` vs `submittedBy`, `fundingSource` (`company` vs `member`), reimbursement tracking, optional proof mode | **Extend existing functionality** | Fails basic mobile entry (INR 350 snacks without receipt fails validation) | **P1** |
| **Mobile-First Single-Hand Finance UI** | `AdminErpDashboard` bottom dock, `ErpSharedUi` | Mobile card views replacing `min-w-[900px]` tables, numeric `inputMode`, bottom-sheet drawer confirmation replacing `window.prompt/confirm`, `>=44px` tap targets, quick Add Expense & Student Pay flows | **Extend existing functionality** / **Add new functionality** (Dedicated mobile view) | Poor mobile adoption / mis-taps during field updates | **P1** |
| **QR Re-Sync Payment Preservation** | `QrCodesPanel.tsx` `applyQrSubmissionToRegistry` | Re-running QR Sync resets `paymentStatus` back to `'Payment Due'` even if student already paid; missing QR `active` block on submit | **Refactor only if necessary** (Minor surgical fix) | Importing/syncing a QR batch accidentally reverts paid students | **P1** |
| **Reimbursements, Capital Contributions, Discounts, Cert Revenue Rules** | `financeTypes.ts` (`'refunded'` status only) | Accounting rules for member reimbursements, capital infusions vs revenue, explicit discounts, and separate certificate fees | **Requires business clarification** + **Add new functionality** | Misstated company profit / double-counted reimbursements | **P1** |
| **Receipt Storage Cleanup & Orphan Handling** | `uploadBytesResumable` in `ExpensesTab.tsx` | Deleting expense orphans blob in Firebase Storage; server-side MIME/size validation | **Extend existing functionality** | Storage bloat & unvalidated URLs | **P2** |

### Categorized Summary of Change Scope
- **Do NOT Rebuild (Reuse Directly):** `QrCodesPanel` / `qrStore` / `qrPoster`, `QrRegistration`, `InternshipsWorkspaceTab`, `BatchGroupCards.groupStudentsIntoBatches`, `formatCurrency` / `financeReports` PDF/CSV exports, `CredentialsWorkspaceTab`, `StudentVerify`, `StudentBlackWhiteDashboard`, `ErpSharedUi` headers/stat tiles/pagination, `server/mail/*`.
- **Minor Adjustments Needed:** Make `proofFile` optional in `ExpensesTab`, replace `window.prompt/confirm`, expand `EXPENSE_CATEGORIES`, guard `applyQrSubmissionToRegistry` against resetting settled `paymentStatus`, enforce `campaign.active` check on `/join/:qrId`, switch `formatDateForInput` to local/IST date.
- **Substantial Architectural Work Needed:** Securing `/api/database/query` and all ERP API endpoints + removing `/admin` client bypass; migrating financial storage from full-array RTDB `PUT` + manual top-bar `Save` into transactional MySQL ledger tables; connecting `edit-student`, `BulkPaymentBar`, and Finance Tracker to a single idempotent payment-ledger pipeline; mobile-first card-based Tracker views & one-hand flows.

---

## 22. Risks and Potential Regressions

1. **Silent Data Loss Risk During Hybrid Transition:** Keeping `cloudSync.ts` (`saveCloudStudents`, `saveCloudExpenses`) pushing whole arrays from Desktop ERP alongside a new MySQL-backed Finance API would allow Desktop **Save** clicks or 30s polling to overwrite newer mobile payments/expenses. **Mitigation:** Financial tables must transition cleanly to MySQL single-source endpoints (with RTDB stripped of direct client-write authority for finance collections).
2. **QR Re-Sync Regression (`QrCodesPanel.tsx`):** Clicking **"Sync All to ERP"** (`L715-734`) currently writes `exactPatch.paymentStatus = 'Payment Due'` (`L309`) for any campaign with `amount > 0`. If students already paid via Finance Tracker, clicking QR Sync resets their status!
3. **Migration Double-Counting Regression (`financeMigration.ts`):** If `localStorage.getItem('finance_migrated')` is cleared on a new browser/mobile phone, `FinanceHub.tsx` (`L112`) re-runs `migrateHistoricalData`, re-importing `paymentsList` + `students.feePaid` + `crmClients.receivedAmount` into `revenueList` and overwriting clean records on the next save.
4. **Student Portal & Verification Breakage (`StudentBlackWhiteDashboard.tsx` & `StudentVerify.tsx`):** Both screens read `feeTotal`, `feePaid`, `paymentStatus`, and `certHold` from `/erp_live/students.json` and `/api/verify/:id`. Any new payment ledger MUST synchronously keep `students.fee_paid`, `students.payment_status`, and (when synced) the RTDB mirror updated—otherwise students see stale dues!
5. **Dual-Schema Production Failures:** Running new migrations assuming `schema.sql` matches production MySQL will fail if `end_date` and `cert_hold` alter scripts aren't idempotent (`ADD COLUMN IF NOT EXISTS` or metadata checks matching MySQL 5.7/8 compatibility).
6. **Hardcoded Baseline Reappearance (`certificateStore.ts`):** `getFinalizedPayments()` merges `BASELINE_FINALIZED_PAYMENTS` on every read, and `getStoredStudents()` merges `CANONICAL_COHORT_STUDENTS`. New deletions or fee changes must not be silently overridden by hardcoded constants.

---

## 23. Recommended Implementation Sequence

1. **Phase 1 — Database Schema, Security Hardening & Source-of-Truth API (Backend Foundation):**
   - Audit live MySQL `students` columns (`end_date`, `cert_hold`, etc.) and add non-destructive idempotent SQL migrations via `server/migrate.cjs` introducing `payment_transactions`, `company_expenses`, `finance_audit_logs` (with numeric decimal/paise columns and `idempotency_key`).
   - Protect all ERP endpoints (`/api/students`, `/api/payments`, `/api/staff`, `/api/clients`, `/api/registrations`, `/api/finance/*`), remove unauthenticated access to `/api/database/query`, disable `/admin` unauthenticated auto-login bypass & insecure client token spoofing, and remove hardcoded fallback passwords from runtime paths.
   - Implement transactional `mysql2` endpoints (`POST /api/finance/payments`, `PATCH /api/finance/students/:id/fee`, `POST /api/finance/payments/:id/correct`, `GET/POST/PATCH /api/finance/expenses`) that atomically update `students` cached totals and mirror/notify cleanly without full-array `PUT` races.
2. **Phase 2 — Unified Data Access Layer & Existing ERP Reconciliation (Frontend Wiring):**
   - Wire existing `StudentFeesTab.tsx`, `AdminRightDrawer.tsx` (`edit-student`, `add-payment`), `AdminErpContext.tsx` (`handleBulkPaymentUpdate`), `ExpensesTab.tsx`, and `FinanceOverview.tsx` to read/write through the unified Finance API via TanStack Query (`useQuery`/`useMutation` with cache invalidation) so mutations persist immediately on submit without manual top-bar **Save**.
   - Guard `QrCodesPanel` re-sync against overwriting settled `paymentStatus`; deprecate `financeMigration.ts` duplicate sweeps once MySQL holds the one-time migrated baseline.
3. **Phase 3 — Mobile-First Company Finance Tracker UI (Overview, Internship Payments, Expenses):**
   - Implement dedicated mobile-first workflows under `Company Finance -> Overview | Internship Payments | Expenses` (`BatchGroupCards` selector -> searchable Student list -> one-tap Full/Partial payment sheet with `inputMode="decimal"`; plus 4-field Quick Add Expense sheet with optional receipt photo upload and member-wise / category / date filters).
4. **Phase 4 — Verification & Cross-Device E2E Validation:**
   - Add automated Node API tests (transactions, idempotency, RBAC, negative/overpayment rejection) alongside desktop/mobile multi-user concurrency verification against Student Portal (`StudentBlackWhiteDashboard`) and Verification (`StudentVerify`).

---

## 24. Unresolved Business Questions

Please clarify the following before finalizing Phase 1 database columns and accounting rules:

1. **Company Member Access Scope & Permissions:**
   - Can **all** company members approve/reject or edit expenses, or can standard members only submit/edit their **own** expenses while Founders/Admins approve and manage student fee overrides/corrections?
   - Should deactivated/former staff lose access immediately while keeping historical expense & payment attribution intact?
2. **Expense Funding & Reimbursements:**
   - When a member pays out-of-pocket (e.g., INR 350 snacks), should the Finance Tracker explicitly track **`Paid From` (`Company Account` vs `Member Personal`)** and **`Reimbursement Status` (`Pending` vs `Reimbursed`)**?
   - Should member **capital contributions / founder infusions** be tracked as a separate ledger category (never counted as operating revenue)?
3. **Approval Workflow vs Immediate Recording:**
   - On mobile, should new company expenses count immediately in **Recorded Expenses** (faster, fewer steps for small trusted team) OR require an `Approve` step like current `ExpensesTab` (`pending_review` -> `approved`)?
4. **Overpayments, Discounts, & Fee Overrides:**
   - Should the system allow `feePaid > feeTotal` (or block overpayment cleanly on the server)?
   - Should fee discounts be recorded explicitly (e.g., `original_fee`, `discount_amount`, `discount_reason`) rather than silently overwriting `feeTotal`?
5. **Certificate Fees & Refunds vs Internship Fees:**
   - Are certificate fees always included inside internship fees, or should Certificate Revenue exist as a distinct revenue stream?
   - When a student withdraws/receives a refund, should the refund reverse part of `feePaid`, update `paymentStatus`, and deduct from cash receipts?
6. **Legacy Seed & Historical Data Reconciliation:**
   - Which existing records represent real transactions vs sample/demo seed data (`CANONICAL_COHORT_STUDENTS` / `INITIAL_PAYMENTS_LIST` / `INITIAL_EXPENSES_LIST`) that should be purged or preserved in the authoritative database?
7. **Receipt Policy:**
   - Confirm that receipt attachments are **optional** for small expenses (or below a threshold like INR 500) so mobile quick-add works without blocking submission.
8. **Target Deployment Environment:**
   - Confirm whether production runs on Vercel serverless + managed Cloud MySQL (requiring `DATABASE_URL`) or a persistent Node/VPS host with local MySQL—this dictates whether MySQL + Firebase RTDB sync notifications or direct HTTP polling alone are optimal.

---

## 25. Areas That Could Not Be Verified

1. **Firebase Realtime Database & Storage Security Rules:** Firebase Console rules (configured RTDB instance & Storage bucket rules) are managed outside the git repository; therefore whether RTDB `/erp_live/*` enforces read/write authentication rules at the server level could not be verified directly (though client code sends unauthenticated REST requests).
2. **Live Running MySQL Database State & Table Columns:** Without executing queries against the deployed production/local MySQL server (avoiding modifying/probing live production state), it cannot be confirmed whether `ALTER TABLE students ADD COLUMN end_date / cert_hold ...` was manually executed on the live database beyond what `server/schema.sql` shows.
3. **Production Hosting Environment Variables (`.env` / Vercel Env):** Live production settings (`JWT_SECRET`, `DB_HOST`, `DATABASE_URL`, `SMTP_USER`, `VITE_API_URL`) were intentionally not inspected or tested live to preserve environment confidentiality and zero-mutation rules.
4. **Zoho SMTP Live Delivery:** `server/mail/tests/mail.test.cjs` was observed in source, and SMTP delivery relies on runtime credentials not exercised in this read-only phase.

---

## 26. Final Integration Feasibility Assessment

Integrating the **Company Finance Tracker** into ATIDETO Technologies ERP is **architecturally sound and achievable without rebuilding existing internship, QR registration, batch grouping, or authentication foundations**, **provided** the integration is built around a **single transactional source of truth in MySQL** behind authenticated API routes rather than continuing the existing pattern of disconnected `localStorage` caches and full-array Firebase RTDB `PUT` overwrites.

By fixing the **P0** security boundaries (disabling client auto-admin bypass, enforcing `authenticateAdmin` across `/api/*`, removing raw unauthenticated `/api/database/query`), consolidating payment receipts into `payment_transactions` + `students` roll-ups, and decoupling quick mobile `company_expenses` persistence from the desktop top-bar `Save` button, both the existing desktop ERP and the new mobile-first Finance Tracker will remain 100% synchronized, auditable, and concurrency-safe.
