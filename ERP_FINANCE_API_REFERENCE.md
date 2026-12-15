# ATIDETO TECHNOLOGIES ERP
## Finance, Auth & QR Intake Backend API Reference (Phase 1)

> **Base Prefix:** `/api`  
> **Currency Unit (Internal DB & Accounting):** Signed Integer **Paise** (`1 INR = 100 paise`)  
> **Timezone Standard:** `Asia/Kolkata` (`IST`, UTC+05:30)  
> **Content-Type:** `application/json`

---

## 1. Authentication & Authorization Rules

All private endpoints require a valid server-signed HMAC-SHA256 bearer token:
```http
Authorization: Bearer <token>
```

### Roles & Resolution (`server/authTokens.cjs`)
Every protected request passes through `authenticateUser` / `authenticateAdmin` / `authenticateWithDb(req, pool, options)`:
1. Verifies HMAC-SHA256 signature and `exp` timestamp.
2. Resolves caller email against MySQL `staff` (`is_active`, `status`, `finance_role`, `emp_id`) and `users.role`.
3. Immediately denies requests (`403`) if:
   - `staff.is_active === 0` or `staff.status` is `Inactive` / `Disabled` / `Suspended` / `Removed`.
   - `users.role === 'revoked'`.
   - Caller is a `student` without an active company member record accessing `/api/finance/*`.
   - Caller has `finance_role = 'viewer'` performing non-`GET` writes (`403`).

### Authentication Endpoints
| Method & Path | Auth Required | Purpose & Rules |
|---|---|---|
| `POST /api/auth/login` | Public | Verifies email + password against `users` (`scrypt`), optional env admin vars, or RTDB hash. Rejects inactive staff (`403`). Returns `{ token, user }` or `{ requires2fa: true, pre2faToken, methods }` when 2FA is enforced. |
| `POST /api/auth/register` | Public | Public self-registration strictly locked to `role = 'student'` (`201`). Returns `409` if passworded account exists. |
| `POST /api/auth/firebase-session` (alias `/api/auth/google`) | Public | Verifies Firebase RS256 `idToken` against Google public X509 certificates; maps DB `staff`/`users` role; issues signed server `token` (or `pre2faToken`). |
| `POST /api/auth/send-2fa-email` | **`pre2faToken`** | Dispatches 6-digit single-use passcode to verified `pre2faToken.email` (`5m` TTL, stored in memory + Cloud RTDB). |
| `POST /api/auth/verify-2fa` | **`pre2faToken`** | Verifies `method: 'totp' | 'email'` (`ADMIN_TOTP_SECRET` env required for TOTP) and promotes session to full `token`. |
| `POST /api/auth/send-otp`, `/verify-otp`, `/reset-password` | Public / Signed Reset Token | 4-digit password reset flow; resets hash password using `scrypt`. |
| `POST /api/auth/activate-account` | Student OTP / Unactivated Only | Activates student login with `scrypt` password; blocked (`403`) if already activated without `verifiedToken`. |

---

## 2. Finance API Endpoints (`/api/finance/*`)

Implemented in `server/finance/router.cjs` and `server/finance/repository.cjs`.

### `GET /api/finance/meta`
- **Access:** Active Company Staff (`member` / `admin` / `viewer`)
- **Returns:** `{ timezone: 'Asia/Kolkata', categories: string[], actor: { memberId, email, name, role, financeRole } }`

### `GET /api/finance/summary`
- **Access:** Active Company Staff (`member` / `admin` / `viewer`)
- **Query Params:**
  - `period`: `'today' | 'this_week' | 'this_month' | 'this_quarter' | 'this_year' | 'all_time' | 'custom'` (default `'this_month'`)
  - `dateFrom`, `dateTo`: `YYYY-MM-DD` (used when `period=custom`)
- **Response:**
  - `timezone`: `'Asia/Kolkata'`
  - `dateRange`: `{ start, end }`
  - `internship`: `{ totalStudents, feeNotSetCount, waivedCount, expectedTotalPaise, collectedAllTimePaise, legacyOpeningPaise, periodVerifiedCollectionsPaise, outstandingTotalPaise }`
  - `serviceRevenue`: `{ periodVerifiedPaise, allTimeVerifiedPaise }`
  - `expenses`: `{ periodApprovedPaise, periodPendingReviewPaise, periodAllRecordedPaise, allTimeApprovedPaise, allTimePendingReviewPaise, allTimeRecordedPaise, pendingReimbursementsPaise }`
  - `totals`: `{ periodVerifiedRevenuePaise, allTimeVerifiedRevenuePaise, pendingTransactionsPaise, periodNetAfterApprovedExpensesPaise, allTimeNetAfterApprovedExpensesPaise, allTimeNetIncludingPendingExpensesPaise }`

### `GET /api/finance/batches`
- **Access:** Active Company Staff
- **Returns:** Per-batch student counts, `feeNotSetCount`, `expectedPaise`, `collectedPaise`, `outstandingPaise`.

### `GET /api/finance/students`
- **Access:** Active Company Staff
- **Query Filters:** `batch`, `college`, `status`, `qrCampaignId`, `search`
- **Returns:** `{ students: StudentFinanceLedgerDto[] }` containing `assignedFeePaise`, `paidAmountPaise`, `legacyOpeningPaidPaise`, `outstandingPaise`, `feeWaived`, `feeVersion`, `paymentStatus`, etc.

### `GET /api/finance/students/:studentId/payments`
- **Access:** Active Company Staff
- **Returns:** `{ student, transactions, feeHistory }` ordered newest first.

### `PUT /api/finance/students/:studentId/fee`
- **Access:** **Admin Only** (`403` for non-admin staff)
- **Request Body:**
  ```json
  {
    "assignedFeeInr": 1000,
    "feeWaived": false,
    "reason": "Scholarship adjustment approved",
    "resolutionNote": "Optional; REQUIRED if updatedFee < alreadyPaid or waiving paid student",
    "expectedVersion": 1
  }
  ```
- **Validation Rules:**
  - `reason` required (`>= 3` characters) (`400 REASON_REQUIRED`).
  - Checks `expectedVersion` (`409 VERSION_CONFLICT`).
  - Blocks reducing fee below `paid_amount_paise` (or waiving a student with `paid_amount_paise > 0`) unless `resolutionNote` is provided (`400 FEE_BELOW_PAID_REQUIRES_RESOLUTION`).
  - Writes immutable `student_fee_history` row & `finance_audit_logs`.

### `POST /api/finance/payments`
- **Access:** Active Company Staff / Admin (non-viewer)
- **Request Body:**
  ```json
  {
    "studentId": "STD-100",
    "amountInr": 400,
    "method": "UPI",
    "paymentDate": "2026-12-08",
    "referenceNo": "UTR123456",
    "notes": "First installment",
    "allowOverpayment": false,
    "expectedVersion": 1,
    "idempotencyKey": "pay-uuid-v4"
  }
  ```
- **Rules & Idempotency:**
  - `amountInr` / `amountPaise` must be strictly `> 0` and `<= 100,000,000 INR` (`400 INVALID_PAYMENT_AMOUNT`).
  - Rejects duplicate `idempotencyKey` retries cleanly with `200 { idempotentReplay: true, transaction, student }` without double-charging.
  - Blocks payments on waived students (`400 FEE_WAIVED`).
  - Blocks payments exceeding `assigned_fee_paise - paid_amount_paise` unless `allowOverpayment: true` (`400 OVERPAYMENT_BLOCKED`).
  - Locks `students` row `FOR UPDATE`, inserts `payment_transactions` (`reconciliation_status = 'verified'`), recomputes `paid_amount_paise` and `payment_status`, increments `fee_version`, and logs audit trail atomically.

### `POST /api/finance/payments/:txnId/reverse`
- **Access:** **Admin Only** (`403` for non-admin)
- **Request Body:** `{ "reason": "Duplicate or bounced transfer", "reversalDate": "2026-12-08" }`
- **Behavior:** Inside transaction, checks `status === 'confirmed'`, marks original `status = 'reversed'`, inserts linked compensating `'refund'` row (`reverses_txn_id`), recomputes student paid balance (or decrements `clients.received_amount_paise`), and writes `finance_audit_logs`.

### `GET /api/finance/revenue` & `POST /api/finance/revenue`
- **Access:** Active Company Staff / Admin (non-viewer for POST)
- **`POST` Body:** `{ sourceType: 'client_service' | 'other', clientId?, payerName, amountInr, method?, status?: 'confirmed' | 'pending', paymentDate?, referenceNo?, notes?, idempotencyKey? }`
- **Double-Count Prevention:** Explicitly rejects `sourceType: 'internship_fee'` (`400 PREVENT_DUPLICATE_INTERNSHIP_REVENUE`). Updates `clients.received_amount_paise` transactionally when `clientId` + `confirmed` are present.

### Expenses Endpoints
| Method & Path | Access | Behavior & Rules |
|---|---|---|
| `GET /api/finance/expenses` | Active Staff / Admin | Filters: `status`, `category`, `spentByMemberId`, `fundingSource`, `dateFrom`, `dateTo`. Excludes `deleted_at IS NOT NULL`. |
| `POST /api/finance/expenses` | Active Staff / Admin | Immediate DB creation with `idempotencyKey`, positive `amount_paise`, `fundingSource` (`company_account` / `member_personal`), `reimbursementStatus`, `spentByMemberId`. Admins may pass `autoApprove: true`; members default to `pending_review`. |
| `PATCH` / `PUT /api/finance/expenses/:id` | Owner (`pending_review`) or Admin | Enforces optimistic `expectedVersion` (`409 VERSION_CONFLICT`). |
| `POST /api/finance/expenses/:id/review` (`/approve` / `/reject`) | **Admin Only** | Updates `status` (`approved`, `rejected`, `pending_review`), `reimbursementStatus`, requires `rejectionReason` when rejecting. |
| `DELETE /api/finance/expenses/:id` | Owner (`pending_review`) or Admin | Soft-deletes (`deleted_at`) + audit log entry. |
| `GET /api/finance/expenses/member-summary` | Active Staff / Admin | Groups active expenses by `spent_by_member_id` (approved, pending, rejected, company account, pending reimbursement, reimbursed). |

### `GET /api/finance/reconciliation`
- **Access:** **Admin Only**
- **Query Params:** `?includeRtdb=1`
- **Returns:** Non-sensitive anonymized aggregate counts comparing `students`, `payment_transactions`, legacy `payments`, `clients`, `company_expenses`, and optionally RTDB.

---

## 3. QR Campaign, Scoped DB & Legacy Resource Rules

- **`GET /api/qr-campaigns/:id` (Public):** Returns campaign metadata (`collegeName`, `label`, `amount`, `amountPaise`, `active`, dates, `submissionCount`) — zero student PII.
- **`GET / POST /api/qr-campaigns`, `PATCH /api/qr-campaigns/:id/status`, `POST /api/qr-campaigns/:id/import`, `DELETE /api/qr-campaigns/:id`:** Require authenticated active staff / admin; `import` runs transactionally without resetting existing paid/waived/custom student fees.
- **`POST /api/registrations`:** Enforces active campaign check (`410` if closed), `(qr_id, email)` duplicate check (`409`), and authoritative `qr_campaigns.amount_paise`.
- **`GET /api/database/overview?table=<allowlisted>`:** Admin-only safe inspector replacing disabled `POST /api/database/query` (`403`).
- **`GET/POST /api/payments`:** Proxies transparently to `payment_transactions` ledger & `recordStudentPayment` / `recordServiceRevenue`.

---

## 4. Canonical Payment Status Rules

Derived exclusively by `derivePaymentStatus({ assignedFeePaise, paidAmountPaise, feeWaived })`:
1. **`Waived`** — `feeWaived === true`
2. **`Fee Not Set`** — `assignedFeePaise === null` and `paidAmountPaise === 0`
3. **`Fully Paid`** — `assignedFeePaise !== null` and (`assignedFeePaise === 0` or `paidAmountPaise >= assignedFeePaise`)
4. **`Partially Paid`** — `paidAmountPaise > 0` and (`assignedFeePaise === null` or `paidAmountPaise < assignedFeePaise`)
5. **`Payment Due`** — `assignedFeePaise > 0` and `paidAmountPaise === 0`
