const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const path = require('node:path');
const fs = require('node:fs');

process.env.DISABLE_RTDB_SYNC = 'true';

// Load .env cleanly if present so live DB tests run automatically when configured locally
const envPath = path.resolve(__dirname, '../../../.env');
if (fs.existsSync(envPath)) {
  try {
    fs.readFileSync(envPath, 'utf8')
      .split('\n')
      .forEach((line) => {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith('#') && trimmed.includes('=')) {
          const idx = trimmed.indexOf('=');
          const key = trimmed.slice(0, idx).trim();
          let val = trimmed.slice(idx + 1).trim();
          if (/^"[^"]*"$/.test(val) || /^'[^']*'$/.test(val)) val = val.slice(1, -1);
          if (!process.env[key]) process.env[key] = val;
        }
      });
  } catch {
    /* ignore */
  }
}

const {
  signAuthToken,
  signPre2faToken,
  authenticateWithDb,
  verifyTokenPayload,
} = require('../../authTokens.cjs');
const { hashPassword, verifyPassword } = require('../../firebaseVerify.cjs');
const money = require('../money.cjs');
const repo = require('../repository.cjs');
const { handleFinanceRoutes } = require('../router.cjs');
const { handleQrRoutes } = require('../../qrHandlers.cjs');
const appHandler = require('../../server.cjs');

function createMockReq({ method = 'GET', url = '/', headers = {}, body = undefined } = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.url = url;
  req.headers = headers;
  req.socket = { remoteAddress: '127.0.0.1' };
  if (body !== undefined) {
    req.body = body;
  }
  return req;
}

function createMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    headersSent: false,
    setHeader(k, v) {
      this.headers[k] = v;
    },
    writeHead(code, hdrs = {}) {
      this.statusCode = code;
      Object.assign(this.headers, hdrs);
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      this.headersSent = true;
      return this;
    },
    end(payload) {
      if (typeof payload === 'string') {
        try {
          this.body = JSON.parse(payload);
        } catch {
          this.body = payload;
        }
      }
      this.headersSent = true;
    },
  };
}

/**
 * In-memory stateful transactional mock pool simulating InnoDB FOR UPDATE,
 * rollback on error, student ledger, transactions, fee history, expenses, and audit logs.
 */
function createStatefulFinanceMockPool() {
  const state = {
    staff: [
      {
        emp_id: 'EMP-01',
        user_uid: 'EMP-01',
        name: 'Active Founder',
        email: 'sam@atideto.in',
        status: 'Active',
        is_active: 1,
        finance_role: 'admin',
      },
      {
        emp_id: 'EMP-MEM-1',
        user_uid: 'EMP-MEM-1',
        name: 'Active Member',
        email: 'member@partner.org',
        status: 'Active',
        is_active: 1,
        finance_role: 'member',
        account_no: 'SECRET-ACC-111',
        ifsc_code: 'SECRET-IFSC',
        upi_link: 'upi://secret',
      },
      {
        emp_id: 'EMP-MEM-2',
        user_uid: 'EMP-MEM-2',
        name: 'Member Two',
        email: 'member2@partner.org',
        status: 'Active',
        is_active: 1,
        finance_role: 'member',
      },
      {
        emp_id: 'EMP-VIEWER',
        user_uid: 'EMP-VIEWER',
        name: 'Restricted Viewer',
        email: 'viewer@partner.org',
        status: 'Active',
        is_active: 1,
        finance_role: 'viewer',
      },
      {
        emp_id: 'EMP-INACTIVE',
        user_uid: 'EMP-INACTIVE',
        name: 'Suspended Member',
        email: 'inactive@atideto.in',
        status: 'Inactive',
        is_active: 0,
        finance_role: 'member',
      },
    ],
    users: [],
    students: [
      {
        id: 1,
        student_id: 'STU-100',
        register_number: 'REG-100',
        name: 'Ananya S',
        email: 'ananya@college.edu',
        phone: '9876543210',
        college: 'Mahendra Engineering College',
        batch: '2026-MEC',
        course: 'AI & ML',
        domain: 'AI & ML',
        qr_campaign_id: 'qr-test-1',
        assigned_fee_paise: 100000, // ₹1,000
        paid_amount_paise: 0,
        legacy_opening_paid_paise: 0,
        fee_waived: 0,
        fee_version: 1,
        fee_backfilled: 1,
        fee_paid: '₹0',
        fee_total: '₹1,000',
        payment_status: 'Payment Due',
        enrolled_date: '2026-12-01',
        cert_hold: 0,
      },
      {
        id: 2,
        student_id: 'STU-WAIVED',
        register_number: 'REG-101',
        name: 'Karthik R',
        email: 'karthik@college.edu',
        phone: '9876543211',
        college: 'Mahendra Engineering College',
        batch: '2026-MEC',
        course: 'Web Dev',
        domain: 'Web Dev',
        qr_campaign_id: null,
        assigned_fee_paise: 100000,
        paid_amount_paise: 0,
        legacy_opening_paid_paise: 0,
        fee_waived: 1,
        fee_version: 1,
        fee_backfilled: 1,
        fee_paid: '₹0',
        fee_total: 'Fee Waived',
        payment_status: 'Waived',
        enrolled_date: '2026-12-01',
        cert_hold: 0,
      },
    ],
    payment_transactions: [],
    student_fee_history: [],
    company_expenses: [],
    finance_audit_logs: [],
    clients: [
      {
        client_id: 'CLT-1',
        name: 'Arrox Solutions',
        quotation_amount_paise: 50000000,
        received_amount_paise: 0,
      },
    ],
    qr_campaigns: [
      {
        id: 'qr-test-1',
        college_name: 'Mahendra College of Engineering',
        label: 'CSE Batch',
        amount_paise: 100000,
        active: 1,
        submission_count: 1,
      },
    ],
    qr_submissions: [
      {
        id: 'sub-1',
        qr_id: 'qr-test-1',
        full_name: 'Ananya S',
        email: 'ananya@college.edu',
        phone: '9876543210',
        college_name: 'Mahendra College of Engineering',
        domain: 'AI & ML',
        attendance_pct: 100,
        amount_paise: 100000,
        student_id: 'STU-100',
        imported: 1,
        submitted_at: '2026-12-01T10:00:00.000Z',
      },
    ],
  };

  let failNextAuditInsert = false;

  const execQueryOnSnapshot = (snap, sql, params = []) => {
    const q = sql.replace(/\s+/g, ' ').trim();

    if (/SELECT .* FROM staff WHERE LOWER/i.test(q)) {
      const email = String(params[0] || '').toLowerCase().trim();
      return [snap.staff.filter((s) => s.email.toLowerCase() === email)];
    }
    if (/SELECT emp_id, name, email, role, department, status, is_active, finance_role FROM staff/i.test(q)) {
      return [snap.staff];
    }
    if (/SELECT emp_id, name, email FROM staff WHERE emp_id = \?/i.test(q)) {
      return [snap.staff.filter((s) => s.emp_id === params[0])];
    }
    if (/SELECT .* FROM users WHERE LOWER/i.test(q)) {
      const email = String(params[0] || '').toLowerCase().trim();
      return [snap.users.filter((u) => u.email.toLowerCase() === email)];
    }
    if (/SELECT .* FROM payment_transactions WHERE idempotency_key = \?/i.test(q)) {
      return [snap.payment_transactions.filter((t) => t.idempotency_key === params[0])];
    }
    if (/SELECT .* FROM payment_transactions WHERE txn_id = \?/i.test(q)) {
      return [snap.payment_transactions.filter((t) => t.txn_id === params[0])];
    }
    if (/SELECT entry_type, amount_paise FROM payment_transactions/i.test(q)) {
      return [
        snap.payment_transactions.filter(
          (t) =>
            t.student_id === params[0] &&
            t.source_type === 'internship_fee' &&
            t.status === 'confirmed' &&
            t.reconciliation_status === 'verified'
        ),
      ];
    }
    if (/SELECT \* FROM payment_transactions WHERE student_id = \?/i.test(q)) {
      return [snap.payment_transactions.filter((t) => t.student_id === params[0])];
    }
    if (/SELECT \* FROM student_fee_history WHERE student_id = \?/i.test(q)) {
      return [snap.student_fee_history.filter((h) => h.student_id === params[0])];
    }
    if (/SELECT .* FROM students WHERE student_id = \?/i.test(q)) {
      return [snap.students.filter((s) => s.student_id === params[0])];
    }
    if (/SELECT \* FROM students/i.test(q)) {
      return [snap.students];
    }
    if (/UPDATE students SET paid_amount_paise = \?, fee_paid = \?, payment_status = \?/i.test(q)) {
      const target = snap.students.find((s) => s.student_id === params[3]);
      if (target) {
        target.paid_amount_paise = params[0];
        target.fee_paid = params[1];
        target.payment_status = params[2];
        target.fee_version += 1;
      }
      return [{ affectedRows: target ? 1 : 0 }];
    }
    if (/UPDATE students SET assigned_fee_paise = \?, fee_total = \?, fee_waived = \?, payment_status = \?/i.test(q)) {
      const target = snap.students.find((s) => s.student_id === params[4]);
      if (target) {
        target.assigned_fee_paise = params[0];
        target.fee_total = params[1];
        target.fee_waived = params[2];
        target.payment_status = params[3];
        target.fee_version += 1;
      }
      return [{ affectedRows: target ? 1 : 0 }];
    }
    if (/INSERT INTO payment_transactions .* VALUES .* 'internship_fee'.* 'payment'/i.test(q)) {
      const dup = snap.payment_transactions.find((t) => t.idempotency_key === params[1]);
      if (dup) throw Object.assign(new Error('Duplicate entry'), { code: 'ER_DUP_ENTRY' });
      snap.payment_transactions.push({
        id: snap.payment_transactions.length + 1,
        txn_id: params[0],
        idempotency_key: params[1],
        source_type: 'internship_fee',
        student_id: params[2],
        client_id: null,
        qr_campaign_id: params[3],
        entry_type: 'payment',
        amount_paise: params[4],
        method: params[5],
        status: 'confirmed',
        payment_date: params[6],
        payer_name: params[7],
        reference_no: params[8],
        notes: params[9],
        proof_url: params[10],
        reverses_txn_id: null,
        recorded_by_uid: params[11],
        recorded_by_member_id: params[12],
        recorded_by_name: params[13],
        recorded_by_email: params[14],
        is_legacy_seed: 0,
        reconciliation_status: 'verified',
        version: 1,
      });
      return [{ affectedRows: 1 }];
    }
    if (/INSERT INTO payment_transactions .* 'refund'/i.test(q)) {
      snap.payment_transactions.push({
        id: snap.payment_transactions.length + 1,
        txn_id: params[0],
        idempotency_key: params[1],
        source_type: params[2],
        student_id: params[3],
        client_id: params[4],
        qr_campaign_id: params[5],
        entry_type: 'refund',
        amount_paise: params[6],
        method: params[7],
        status: 'confirmed',
        payment_date: params[8],
        payer_name: params[9],
        reference_no: params[10],
        notes: params[11],
        reverses_txn_id: params[12],
        recorded_by_uid: params[13],
        recorded_by_member_id: params[14],
        recorded_by_name: params[15],
        recorded_by_email: params[16],
        is_legacy_seed: 0,
        reconciliation_status: params[17],
        version: 1,
      });
      return [{ affectedRows: 1 }];
    }
    if (/INSERT INTO payment_transactions \( txn_id, idempotency_key, source_type, client_id/i.test(q)) {
      snap.payment_transactions.push({
        id: snap.payment_transactions.length + 1,
        txn_id: params[0],
        idempotency_key: params[1],
        source_type: params[2],
        student_id: null,
        client_id: params[3],
        entry_type: 'payment',
        amount_paise: params[4],
        method: params[5],
        status: params[6],
        payment_date: params[7],
        payer_name: params[8],
        reference_no: params[9],
        notes: params[10],
        proof_url: params[11],
        recorded_by_uid: params[12],
        recorded_by_member_id: params[13],
        recorded_by_name: params[14],
        recorded_by_email: params[15],
        is_legacy_seed: 0,
        reconciliation_status: 'verified',
        version: 1,
      });
      return [{ affectedRows: 1 }];
    }
    if (/UPDATE payment_transactions SET status = 'reversed'/i.test(q)) {
      const t = snap.payment_transactions.find((r) => r.txn_id === params[0]);
      if (t) {
        t.status = 'reversed';
        t.version += 1;
      }
      return [{ affectedRows: t ? 1 : 0 }];
    }
    if (/SELECT \* FROM clients WHERE client_id = \?/i.test(q)) {
      return [snap.clients.filter((c) => c.client_id === params[0])];
    }
    if (/UPDATE clients SET received_amount_paise/i.test(q)) {
      const c = snap.clients.find((x) => x.client_id === params[1]);
      if (c) {
        c.received_amount_paise = Math.max(0, c.received_amount_paise + (q.includes('-') ? -params[0] : params[0]));
      }
      return [{ affectedRows: c ? 1 : 0 }];
    }
    if (/INSERT INTO student_fee_history/i.test(q)) {
      snap.student_fee_history.push({
        id: snap.student_fee_history.length + 1,
        student_id: params[0],
        previous_fee_paise: params[1],
        updated_fee_paise: params[2],
        previous_waived: params[3],
        updated_waived: params[4],
        paid_at_change_paise: params[5],
        reason: params[6],
        resolution_note: params[7],
        changed_by_email: params[10],
        changed_by_name: params[11],
      });
      return [{ affectedRows: 1 }];
    }
    if (/INSERT INTO company_expenses/i.test(q)) {
      snap.company_expenses.push({
        id: snap.company_expenses.length + 1,
        expense_id: params[0],
        idempotency_key: params[1],
        title: params[2],
        category: params[3],
        description: params[4],
        expense_date: params[5],
        amount_paise: params[6],
        status: params[7],
        funding_source: params[8],
        reimbursement_status: params[9],
        spent_by_member_id: params[10],
        spent_by_name: params[11],
        spent_by_email: params[12],
        recorded_by_uid: params[13],
        recorded_by_member_id: params[14],
        recorded_by_name: params[15],
        recorded_by_email: params[16],
        approved_by_member_id: params[17],
        approved_by_email: params[18],
        approved_at: params[19],
        vendor: params[20],
        method: params[21],
        txn_ref: params[22],
        notes: params[23],
        proof_url: params[24],
        proof_name: params[25],
        proof_type: params[26],
        is_legacy_seed: 0,
        version: 1,
        deleted_at: null,
      });
      return [{ affectedRows: 1 }];
    }
    if (/SELECT id, action, actor_member_id, actor_email, actor_name/i.test(q)) {
      const eid = params[0];
      return [
        snap.finance_audit_logs
          .filter((l) => l.entity_type === 'company_expense' && l.entity_id === eid)
          .reverse(),
      ];
    }
    if (/FROM company_expenses WHERE deleted_at IS NULL/i.test(q) && !/SUM\(/i.test(q)) {
      let list = snap.company_expenses.filter((e) => e.deleted_at === null);
      let pIdx = 0;
      if (/AND status = \?/i.test(q)) {
        const val = params[pIdx++];
        list = list.filter((e) => e.status === val);
      }
      if (/AND category = \?/i.test(q)) {
        const val = params[pIdx++];
        list = list.filter((e) => e.category === val);
      }
      if (/AND spent_by_member_id = \?/i.test(q)) {
        const val = params[pIdx++];
        list = list.filter((e) => e.spent_by_member_id === val);
      } else if (/spent_by_member_id = 'DIRECT_COMPANY'/i.test(q)) {
        list = list.filter(
          (e) => !e.spent_by_member_id || e.spent_by_member_id === 'DIRECT_COMPANY'
        );
      }
      if (/AND LOWER\(spent_by_email\) = LOWER\(\?\)/i.test(q)) {
        const val = String(params[pIdx++] || '').toLowerCase();
        list = list.filter((e) => String(e.spent_by_email || '').toLowerCase() === val);
      }
      if (/AND funding_source = \?/i.test(q)) {
        const val = params[pIdx++];
        list = list.filter((e) => e.funding_source === val);
      }
      if (/AND expense_date >= \?/i.test(q)) {
        const val = params[pIdx++];
        list = list.filter((e) => e.expense_date >= val);
      }
      if (/AND expense_date <= \?/i.test(q)) {
        const val = params[pIdx++];
        list = list.filter((e) => e.expense_date <= val);
      }
      return [list];
    }
    if (/GROUP BY COALESCE\(NULLIF\(spent_by_member_id/i.test(q)) {
      let active = snap.company_expenses.filter((e) => e.deleted_at === null);
      if (params.length === 2) {
        active = active.filter((e) => e.expense_date >= params[0] && e.expense_date <= params[1]);
      }
      const grouped = new Map();
      for (const e of active) {
        const mid = e.spent_by_member_id || 'DIRECT_COMPANY';
        const cur = grouped.get(mid) || {
          member_id: mid,
          member_name: e.spent_by_name,
          member_email: e.spent_by_email,
          total_count: 0,
          approved_paise: 0,
          pending_paise: 0,
          rejected_paise: 0,
          recorded_paise: 0,
          company_account_paise: 0,
          pending_reimbursement_paise: 0,
          reimbursed_paise: 0,
        };
        cur.total_count += 1;
        if (e.status === 'approved') cur.approved_paise += e.amount_paise;
        if (e.status === 'pending_review') cur.pending_paise += e.amount_paise;
        if (e.status === 'rejected') cur.rejected_paise += e.amount_paise;
        if (e.status !== 'rejected') {
          cur.recorded_paise += e.amount_paise;
          if (e.funding_source === 'company_account') cur.company_account_paise += e.amount_paise;
          if (e.funding_source === 'member_personal' && e.reimbursement_status === 'pending')
            cur.pending_reimbursement_paise += e.amount_paise;
          if (e.funding_source === 'member_personal' && e.reimbursement_status === 'reimbursed')
            cur.reimbursed_paise += e.amount_paise;
        }
        grouped.set(mid, cur);
      }
      return [Array.from(grouped.values())];
    }
    if (/SELECT \* FROM company_expenses WHERE idempotency_key = \?/i.test(q)) {
      return [snap.company_expenses.filter((e) => e.idempotency_key === params[0])];
    }
    if (/SELECT \* FROM company_expenses WHERE expense_id = \?/i.test(q)) {
      return [snap.company_expenses.filter((e) => e.expense_id === params[0] && e.deleted_at === null)];
    }
    if (/UPDATE company_expenses SET title = \?/i.test(q)) {
      const exp = snap.company_expenses.find((e) => e.expense_id === params[14]);
      if (exp) {
        exp.title = params[0];
        exp.category = params[1];
        exp.description = params[2];
        exp.expense_date = params[3];
        exp.amount_paise = params[4];
        exp.funding_source = params[5];
        exp.reimbursement_status = params[6];
        exp.version += 1;
      }
      return [{ affectedRows: exp ? 1 : 0 }];
    }
    if (/UPDATE company_expenses SET status = \?/i.test(q)) {
      const exp = snap.company_expenses.find((e) => e.expense_id === params[6]);
      if (exp) {
        exp.status = params[0];
        exp.reimbursement_status = params[1];
        exp.approved_by_member_id = params[2];
        exp.approved_by_email = params[3];
        exp.rejection_reason = params[5];
        exp.version += 1;
      }
      return [{ affectedRows: exp ? 1 : 0 }];
    }
    if (/UPDATE company_expenses SET deleted_at = \?/i.test(q)) {
      const exp = snap.company_expenses.find((e) => e.expense_id === params[1]);
      if (exp) exp.deleted_at = params[0];
      return [{ affectedRows: exp ? 1 : 0 }];
    }
    if (/INSERT INTO finance_audit_logs/i.test(q)) {
      if (failNextAuditInsert) {
        failNextAuditInsert = false;
        throw new Error('SIMULATED_AUDIT_FAILURE');
      }
      snap.finance_audit_logs.push({
        entity_type: params[0],
        entity_id: params[1],
        action: params[2],
        reason: params[9],
      });
      return [{ affectedRows: 1 }];
    }
    if (/SELECT \* FROM qr_campaigns WHERE id = \?/i.test(q)) {
      return [snap.qr_campaigns.filter((c) => c.id === params[0])];
    }
    if (/SELECT \* FROM qr_submissions WHERE qr_id = \?/i.test(q)) {
      return [snap.qr_submissions.filter((s) => s.qr_id === params[0])];
    }
    if (/SELECT \* FROM students WHERE \(student_id = \?/i.test(q)) {
      const match = snap.students.find(
        (s) => s.student_id === params[0] || s.email.toLowerCase() === String(params[2]).toLowerCase()
      );
      return [match ? [match] : []];
    }
    if (/UPDATE students SET name = \?, phone =/i.test(q)) {
      const st = snap.students.find((s) => s.student_id === params[19]);
      if (st) {
        st.name = params[0];
        st.college = params[2];
        // Note: intentionally mimics SQL CASE keeping assigned_fee_paise & payment_status intact
      }
      return [{ affectedRows: 1 }];
    }
    if (/UPDATE qr_submissions SET imported = 1/i.test(q)) {
      return [{ affectedRows: 1 }];
    }
    if (/COUNT\(\*\) AS total_students/i.test(q)) {
      const feeNotSet = snap.students.filter((s) => s.assigned_fee_paise === null && !s.fee_waived).length;
      const waived = snap.students.filter((s) => s.fee_waived).length;
      const expected = snap.students.reduce((sum, s) => sum + (s.fee_waived ? 0 : s.assigned_fee_paise || 0), 0);
      const paid = snap.students.reduce((sum, s) => sum + s.paid_amount_paise, 0);
      const opening = snap.students.reduce((sum, s) => sum + s.legacy_opening_paid_paise, 0);
      const outstanding = snap.students.reduce(
        (sum, s) => sum + (!s.fee_waived && s.assigned_fee_paise !== null ? Math.max(0, s.assigned_fee_paise - s.paid_amount_paise) : 0),
        0
      );
      return [[{
        total_students: snap.students.length,
        fee_not_set_count: feeNotSet,
        waived_count: waived,
        expected_paise: expected,
        collected_total_paise: paid,
        legacy_opening_paise: opening,
        outstanding_paise: outstanding,
      }]];
    }
    if (/period_internship_verified_paise/i.test(q)) {
      const [s1, e1, s2, e2, s3, e3, s4, e4] = params;
      const verifiedTxns = snap.payment_transactions.filter(
        (t) => t.status === 'confirmed' && t.reconciliation_status === 'verified'
      );
      const sumFn = (arr) => arr.reduce((s, t) => s + (t.entry_type === 'refund' ? -t.amount_paise : t.amount_paise), 0);
      return [[{
        period_internship_verified_paise: sumFn(verifiedTxns.filter((t) => t.source_type === 'internship_fee' && t.payment_date >= s1 && t.payment_date <= e1)),
        period_service_verified_paise: sumFn(verifiedTxns.filter((t) => t.source_type !== 'internship_fee' && t.payment_date >= s2 && t.payment_date <= e2)),
        period_client_service_paise: sumFn(verifiedTxns.filter((t) => t.source_type === 'client_service' && t.payment_date >= s3 && t.payment_date <= e3)),
        period_other_revenue_paise: sumFn(verifiedTxns.filter((t) => t.source_type === 'other' && t.payment_date >= s4 && t.payment_date <= e4)),
        all_time_service_verified_paise: sumFn(verifiedTxns.filter((t) => t.source_type !== 'internship_fee')),
        all_time_client_service_paise: sumFn(verifiedTxns.filter((t) => t.source_type === 'client_service')),
        all_time_other_revenue_paise: sumFn(verifiedTxns.filter((t) => t.source_type === 'other')),
        pending_txns_paise: 0,
      }]];
    }
    if (/period_approved_paise/i.test(q)) {
      const [s1, e1, s2, e2, s3, e3, s4, e4] = params;
      const active = snap.company_expenses.filter((e) => !e.deleted_at);
      return [[{
        period_approved_paise: active.filter((e) => e.status === 'approved' && e.expense_date >= s1 && e.expense_date <= e1).reduce((s, e) => s + e.amount_paise, 0),
        period_pending_paise: active.filter((e) => e.status === 'pending_review' && e.expense_date >= s2 && e.expense_date <= e2).reduce((s, e) => s + e.amount_paise, 0),
        period_rejected_paise: active.filter((e) => e.status === 'rejected' && e.expense_date >= s3 && e.expense_date <= e3).reduce((s, e) => s + e.amount_paise, 0),
        period_all_recorded_paise: active.filter((e) => e.status !== 'rejected' && e.expense_date >= s4 && e.expense_date <= e4).reduce((s, e) => s + e.amount_paise, 0),
        all_time_approved_paise: active.filter((e) => e.status === 'approved').reduce((s, e) => s + e.amount_paise, 0),
        all_time_pending_paise: active.filter((e) => e.status === 'pending_review').reduce((s, e) => s + e.amount_paise, 0),
        all_time_rejected_paise: active.filter((e) => e.status === 'rejected').reduce((s, e) => s + e.amount_paise, 0),
        all_time_recorded_paise: active.filter((e) => e.status !== 'rejected').reduce((s, e) => s + e.amount_paise, 0),
        pending_reimbursements_paise: active.filter((e) => e.status !== 'rejected' && e.funding_source === 'member_personal' && e.reimbursement_status === 'pending').reduce((s, e) => s + e.amount_paise, 0),
      }]];
    }
    return [[]];
  };

  let workingState = state;
  let backupSnapshot = null;

  return {
    state: () => workingState,
    setFailNextAudit: (v) => {
      failNextAuditInsert = v;
    },
    async query(sql, params) {
      return execQueryOnSnapshot(workingState, sql, params);
    },
    async getConnection() {
      return {
        async beginTransaction() {
          backupSnapshot = JSON.parse(JSON.stringify(workingState));
        },
        async query(sql, params) {
          return execQueryOnSnapshot(workingState, sql, params);
        },
        async commit() {
          backupSnapshot = null;
        },
        async rollback() {
          if (backupSnapshot) {
            workingState = backupSnapshot;
            backupSnapshot = null;
          }
        },
        release() {},
      };
    },
  };
}

test('1. Money helpers, paise precision, status derivation, and IST calendar bounds', () => {
  assert.equal(money.parseStrictPositivePaise(1000), 100000);
  assert.equal(money.parseStrictPositivePaise('₹1,250.50'), 125050);
  assert.equal(money.parseStrictPositivePaise(-500), null);
  assert.equal(money.parseStrictPositivePaise(0), null);
  assert.equal(money.parseStrictPositivePaise('NaN'), null);
  assert.equal(money.parseStrictPositivePaise('abc'), null);

  assert.equal(
    money.derivePaymentStatus({ assignedFeePaise: null, paidAmountPaise: 0, feeWaived: false }),
    'Fee Not Set'
  );
  assert.equal(
    money.derivePaymentStatus({ assignedFeePaise: 100000, paidAmountPaise: 0, feeWaived: false }),
    'Payment Due'
  );
  assert.equal(
    money.derivePaymentStatus({ assignedFeePaise: 100000, paidAmountPaise: 40000, feeWaived: false }),
    'Partially Paid'
  );
  assert.equal(
    money.derivePaymentStatus({ assignedFeePaise: 100000, paidAmountPaise: 100000, feeWaived: false }),
    'Fully Paid'
  );
  assert.equal(
    money.derivePaymentStatus({ assignedFeePaise: 100000, paidAmountPaise: 0, feeWaived: true }),
    'Waived'
  );

  // IST midnight check: 2026-12-08T18:45:00.000Z is 2026-12-09 00:15 IST!
  assert.equal(money.formatIstDate('2026-12-08T18:45:00.000Z'), '2026-12-09');
  // 2026-12-08T18:00:00.000Z is 2026-12-08 23:30 IST!
  assert.equal(money.formatIstDate('2026-12-08T18:00:00.000Z'), '2026-12-08');
});

test('2. Password hashing, forged client token rejection, and raw SQL disabling', async () => {
  const hash = hashPassword('MySecurePass!99');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(verifyPassword('MySecurePass!99', hash), true);
  assert.equal(verifyPassword('WrongPass', hash), false);

  // Forged signature adhering only to regex is rejected cryptographically
  const forged = 'eyJ0eXAiOiJhdXRoIiwicm9sZSI6ImFkbWluIn0.' + 'a'.repeat(64);
  assert.equal(verifyTokenPayload(forged), null);

  // Unauthenticated /api/students -> 401
  const resStu = createMockRes();
  await appHandler(createMockReq({ method: 'GET', url: '/api/students' }), resStu);
  assert.equal(resStu.statusCode, 401);

  // Unauthenticated /api/staff -> 401
  const resStaff = createMockRes();
  await appHandler(createMockReq({ method: 'GET', url: '/api/staff' }), resStaff);
  assert.equal(resStaff.statusCode, 401);

  // Disabled POST /api/database/query -> 403
  const adminToken = signAuthToken({ uid: 'EMP-01', email: 'sam@atideto.in', role: 'admin', name: 'Sam' });
  const resRawSql = createMockRes();
  await appHandler(
    createMockReq({
      method: 'POST',
      url: '/api/database/query',
      headers: { authorization: `Bearer ${adminToken}` },
      body: { query: 'SELECT * FROM users' },
    }),
    resRawSql
  );
  assert.equal(resRawSql.statusCode, 403);

  // Pre-2FA verification rejects missing/forged pre2faToken & rejects static secret
  const res2fa = createMockRes();
  await appHandler(
    createMockReq({
      method: 'POST',
      url: '/api/auth/verify-2fa',
      body: { email: 'admin@atideto.in', method: 'totp', code: '123456' },
    }),
    res2fa
  );
  assert.equal(res2fa.statusCode, 401);

  const preToken = signPre2faToken({ uid: 'EMP-01', email: 'sam@atideto.in', role: 'admin' });
  const resBackup = createMockRes();
  await appHandler(
    createMockReq({
      method: 'POST',
      url: '/api/auth/verify-2fa',
      body: { pre2faToken: preToken, method: 'backup', code: '8F4K-92MN' },
    }),
    resBackup
  );
  assert.equal(resBackup.statusCode, 400);
});

test('3. Finance RBAC: blocks unauthenticated, students, and inactive company members', async () => {
  const pool = createStatefulFinanceMockPool();

  // Unauthenticated -> 401
  const unauthRes = createMockRes();
  await handleFinanceRoutes(
    createMockReq({ method: 'GET', url: '/api/finance/summary' }),
    unauthRes,
    pool
  );
  assert.equal(unauthRes.statusCode, 401);

  // Student -> 403
  const stuToken = signAuthToken({ uid: 'STU-100', email: 'ananya@college.edu', role: 'student', name: 'Ananya' });
  const stuRes = createMockRes();
  await handleFinanceRoutes(
    createMockReq({
      method: 'GET',
      url: '/api/finance/summary',
      headers: { authorization: `Bearer ${stuToken}` },
    }),
    stuRes,
    pool
  );
  assert.equal(stuRes.statusCode, 403);

  // Inactive company staff -> 403 even if token wasn't expired yet
  const inactiveToken = signAuthToken({
    uid: 'EMP-INACTIVE',
    email: 'inactive@atideto.in',
    role: 'admin',
    name: 'Suspended',
  });
  const inactRes = createMockRes();
  await handleFinanceRoutes(
    createMockReq({
      method: 'POST',
      url: '/api/finance/expenses',
      headers: { authorization: `Bearer ${inactiveToken}` },
      body: { title: 'Test', category: 'Other', description: 'Should block', amount: 100 },
    }),
    inactRes,
    pool
  );
  assert.equal(inactRes.statusCode, 403);

  // Active non-admin staff member CAN record expense, CANNOT change student assigned fee
  const memberToken = signAuthToken({
    uid: 'EMP-MEM-1',
    email: 'member@partner.org',
    role: 'staff',
    name: 'Active Member',
  });
  const memFeeRes = createMockRes();
  await handleFinanceRoutes(
    createMockReq({
      method: 'PUT',
      url: '/api/finance/students/STU-100/fee',
      headers: { authorization: `Bearer ${memberToken}` },
      body: { assignedFeeInr: 500, reason: 'Unauthorized' },
    }),
    memFeeRes,
    pool
  );
  assert.equal(memFeeRes.statusCode, 403);

  const memExpRes = createMockRes();
  await handleFinanceRoutes(
    createMockReq({
      method: 'POST',
      url: '/api/finance/expenses',
      headers: { authorization: `Bearer ${memberToken}` },
      body: {
        title: 'Team Travel',
        category: 'Transportation',
        description: 'College onboarding visit',
        amount: 350,
        fundingSource: 'member_personal',
      },
    }),
    memExpRes,
    pool
  );
  assert.equal(memExpRes.statusCode, 201);
  assert.equal(memExpRes.body.expense.spentByMemberId, 'EMP-MEM-1');
  assert.equal(memExpRes.body.expense.reimbursementStatus, 'pending');
  assert.equal(memExpRes.body.expense.status, 'pending_review');
});

test('4. Incremental payments, idempotency, overpayment/waived/negative rejections, and fee history audit', async () => {
  const pool = createStatefulFinanceMockPool();
  const actor = { uid: 'EMP-01', memberId: 'EMP-01', email: 'sam@atideto.in', name: 'Sam', role: 'admin' };

  // Negative/zero rejection
  await assert.rejects(
    () => repo.recordStudentPayment(pool, { studentId: 'STU-100', amountInr: -100 }, actor),
    (err) => err.code === 'INVALID_PAYMENT_AMOUNT' && err.status === 400
  );

  // Waived rejection
  await assert.rejects(
    () => repo.recordStudentPayment(pool, { studentId: 'STU-WAIVED', amountInr: 200 }, actor),
    (err) => err.code === 'FEE_WAIVED' && err.status === 400
  );

  // Partial payment 1: ₹400 on ₹1,000 with idempotencyKey
  const key1 = 'idemp-pay-400';
  const p1 = await repo.recordStudentPayment(
    pool,
    { studentId: 'STU-100', amountInr: 400, method: 'UPI', idempotencyKey: key1, paymentDate: '2026-12-08' },
    actor
  );
  assert.equal(p1.idempotentReplay, false);
  assert.equal(p1.student.paidAmountPaise, 40000);
  assert.equal(p1.student.paymentStatus, 'Partially Paid');
  assert.equal(p1.student.outstandingPaise, 60000);

  // Duplicate retry with same idempotencyKey MUST replay without double-charging!
  const p1Replay = await repo.recordStudentPayment(
    pool,
    { studentId: 'STU-100', amountInr: 400, method: 'UPI', idempotencyKey: key1, paymentDate: '2026-12-08' },
    actor
  );
  assert.equal(p1Replay.idempotentReplay, true);
  assert.equal(p1Replay.student.paidAmountPaise, 40000);

  // Overpayment > remaining ₹600 blocked
  await assert.rejects(
    () => repo.recordStudentPayment(pool, { studentId: 'STU-100', amountInr: 700 }, actor),
    (err) => err.code === 'OVERPAYMENT_BLOCKED' && err.status === 400
  );

  // Lowering fee below already paid ₹400 without resolutionNote blocked
  await assert.rejects(
    () => repo.updateStudentAssignedFee(pool, 'STU-100', { assignedFeeInr: 300, reason: 'Discount' }, actor),
    (err) => err.code === 'FEE_BELOW_PAID_REQUIRES_RESOLUTION' && err.status === 400
  );

  // Partial payment 2: remaining ₹600 -> Fully Paid
  const p2 = await repo.recordStudentPayment(
    pool,
    { studentId: 'STU-100', amountInr: 600, method: 'Cash', paymentDate: '2026-12-08' },
    actor
  );
  assert.equal(p2.student.paidAmountPaise, 100000);
  assert.equal(p2.student.paymentStatus, 'Fully Paid');
  assert.equal(p2.student.outstandingPaise, 0);

  // Reversing second payment returns student to Partially Paid cleanly
  const rev = await repo.reversePaymentTransaction(
    pool,
    p2.transaction.txnId,
    { reason: 'Bounced entry' },
    actor
  );
  assert.equal(rev.student.paidAmountPaise, 40000);
  assert.equal(rev.student.paymentStatus, 'Partially Paid');

  // Modifying fee with reason preserves fee history
  const mod = await repo.updateStudentAssignedFee(
    pool,
    'STU-100',
    { assignedFeeInr: 800, reason: 'Approved merit scholarship ₹200', expectedVersion: rev.student.feeVersion },
    actor
  );
  assert.equal(mod.assignedFeePaise, 80000);
  assert.equal(mod.outstandingPaise, 40000);
  assert.equal(pool.state().student_fee_history.length, 1);

  // Optimistic locking blocks stale concurrent version
  await assert.rejects(
    () =>
      repo.updateStudentAssignedFee(
        pool,
        'STU-100',
        { assignedFeeInr: 900, reason: 'Stale write', expectedVersion: 1 },
        actor
      ),
    (err) => err.code === 'VERSION_CONFLICT' && err.status === 409
  );
});

test('5. QR re-sync never overwrites paid student balances & generic revenue blocks double-counting', async () => {
  const pool = createStatefulFinanceMockPool();
  const actor = { uid: 'EMP-01', memberId: 'EMP-01', email: 'sam@atideto.in', name: 'Sam', role: 'admin' };

  // Mark student STU-100 as paid ₹1,000
  await repo.recordStudentPayment(
    pool,
    { studentId: 'STU-100', amountInr: 1000, method: 'UPI', paymentDate: '2026-12-08' },
    actor
  );
  assert.equal(pool.state().students[0].payment_status, 'Fully Paid');

  // Admin clicks "Sync All / Import" again for qr-test-1
  const adminToken = signAuthToken({ uid: 'EMP-01', email: 'sam@atideto.in', role: 'admin', name: 'Sam' });
  const importRes = createMockRes();
  await handleQrRoutes(
    createMockReq({
      method: 'POST',
      url: '/api/qr-campaigns/qr-test-1/import',
      headers: { authorization: `Bearer ${adminToken}` },
      body: {},
    }),
    importRes,
    '/api/qr-campaigns/qr-test-1/import',
    'POST',
    {
      sendJson: (r, code, data) => r.status(code).json(data),
      parseBody: async (r) => r.body || {},
      getPool: () => pool,
    }
  );
  assert.equal(importRes.statusCode, 200);
  assert.equal(importRes.body.preservedFinancialsCount, 1);
  // Paid balance & status MUST remain intact!
  assert.equal(pool.state().students[0].paid_amount_paise, 100000);
  assert.equal(pool.state().students[0].payment_status, 'Fully Paid');

  // Generic revenue endpoint MUST reject 'internship_fee' to guarantee zero double-counting
  await assert.rejects(
    () =>
      repo.recordServiceRevenue(
        pool,
        { sourceType: 'internship_fee', payerName: 'Dup Student', amountInr: 1000 },
        actor
      ),
    (err) => err.code === 'PREVENT_DUPLICATE_INTERNSHIP_REVENUE' && err.status === 400
  );

  // Client service revenue updates client received_amount_paise & summary without touching internship totals
  await repo.recordServiceRevenue(
    pool,
    { sourceType: 'client_service', clientId: 'CLT-1', payerName: 'Arrox Solutions', amountInr: 50000, paymentDate: '2026-12-08' },
    actor
  );
  const summary = await repo.getFinancialSummary(pool, { period: 'custom', dateFrom: '2026-12-01', dateTo: '2026-12-31' });
  assert.equal(summary.internship.collectedAllTimePaise, 100000);
  assert.equal(summary.serviceRevenue.allTimeVerifiedPaise, 5000000);
  assert.equal(summary.totals.allTimeVerifiedRevenuePaise, 5100000);
});

test('6. SQL transaction rollback leaves student paid state unchanged on failure', async () => {
  const pool = createStatefulFinanceMockPool();
  const actor = { uid: 'EMP-01', memberId: 'EMP-01', email: 'sam@atideto.in', name: 'Sam', role: 'admin' };

  pool.setFailNextAudit(true);
  await assert.rejects(
    () => repo.recordStudentPayment(pool, { studentId: 'STU-100', amountInr: 500, paymentDate: '2026-12-08' }, actor),
    (err) => err.message === 'SIMULATED_AUDIT_FAILURE'
  );

  assert.equal(pool.state().students[0].paid_amount_paise, 0);
  assert.equal(pool.state().students[0].payment_status, 'Payment Due');
  assert.equal(pool.state().payment_transactions.length, 0);
});

test('7. Live MySQL Integration Lifecycle (isolated test IDs with full cleanup)', async (t) => {
  const mysql = require('mysql2/promise');
  let livePool = null;
  try {
    livePool = mysql.createPool({
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'atideto',
      waitForConnections: true,
      connectionLimit: 3,
      connectTimeout: 2000,
    });
    await livePool.query('SELECT 1');
  } catch {
    t.skip('Local MySQL server unreachable; live integration test skipped');
    return;
  }

  const testStudentId = `FIN-TEST-STU-${Date.now()}`;
  const testExpenseKey = `FIN-TEST-EXP-${Date.now()}`;
  const actor = { uid: 'EMP-01', memberId: 'EMP-01', email: 'sam@atideto.in', name: 'Sam Absihek', role: 'admin' };

  try {
    await livePool.query(
      `INSERT INTO students (
        student_id, name, email, phone, college, course, domain,
        fee_paid, fee_total, assigned_fee_paise, paid_amount_paise, legacy_opening_paid_paise,
        fee_waived, fee_version, fee_backfilled, payment_status
      ) VALUES (?, 'Phase1 Test Student', ?, '9999999999', 'Test College', 'Full Stack', 'Full Stack',
        '₹0', '₹1,000', 100000, 0, 0, 0, 1, 1, 'Payment Due')`,
      [testStudentId, `${testStudentId.toLowerCase()}@test.local`]
    );

    const resPay = await repo.recordStudentPayment(
      livePool,
      {
        studentId: testStudentId,
        amountInr: 450,
        method: 'UPI',
        idempotencyKey: `live-${testStudentId}`,
        paymentDate: '2026-12-08',
      },
      actor
    );
    assert.equal(resPay.student.paidAmountPaise, 45000);
    assert.equal(resPay.student.paymentStatus, 'Partially Paid');

    const resExp = await repo.createExpense(
      livePool,
      {
        title: 'Live Integration Test Expense',
        category: 'Software Subscriptions',
        description: 'Temp verification row',
        amount: 250,
        date: '2026-12-08',
        idempotencyKey: testExpenseKey,
      },
      actor
    );
    assert.equal(resExp.expense.amountPaise, 25000);

    // Concurrent optimistic lock test on live InnoDB row
    await assert.rejects(
      () =>
        repo.updateExpense(
          livePool,
          resExp.expense.expenseId,
          { title: 'Stale', expectedVersion: 999 },
          actor
        ),
      (err) => err.code === 'VERSION_CONFLICT'
    );
  } finally {
    await livePool.query(`DELETE FROM payment_transactions WHERE student_id = ?`, [testStudentId]);
    await livePool.query(`DELETE FROM student_fee_history WHERE student_id = ?`, [testStudentId]);
    await livePool.query(`DELETE FROM company_expenses WHERE idempotency_key = ?`, [testExpenseKey]);
    await livePool.query(`DELETE FROM finance_audit_logs WHERE entity_id = ? OR reason LIKE '%Temp verification%'`, [testStudentId]);
    await livePool.query(`DELETE FROM students WHERE student_id = ?`, [testStudentId]);
    await livePool.end();
  }
});

async function routeFinance(pool, { method = 'GET', url = '/api/finance/summary', token = '', body = undefined }) {
  const res = createMockRes();
  await handleFinanceRoutes(
    createMockReq({
      method,
      url,
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body,
    }),
    res,
    pool
  );
  return res;
}

test('8. Phase 2 Member attribution, anti-impersonation 403, My/Company toggle & viewer permissions', async () => {
  const pool = createStatefulFinanceMockPool();
  const m1Token = signAuthToken({ uid: 'EMP-MEM-1', email: 'member@partner.org', role: 'staff', name: 'Active Member' });
  const m2Token = signAuthToken({ uid: 'EMP-MEM-2', email: 'member2@partner.org', role: 'staff', name: 'Member Two' });
  const viewerToken = signAuthToken({ uid: 'EMP-VIEWER', email: 'viewer@partner.org', role: 'staff', name: 'Restricted Viewer' });
  const adminToken = signAuthToken({ uid: 'EMP-01', email: 'sam@atideto.in', role: 'admin', name: 'Active Founder' });

  // Staff banking credentials must NEVER leak via /api/finance/meta
  const metaRes = await routeFinance(pool, { method: 'GET', url: '/api/finance/meta', token: m1Token });
  assert.equal(metaRes.statusCode, 200);
  const mem1Meta = metaRes.body.members.find((m) => m.memberId === 'EMP-MEM-1');
  assert.ok(mem1Meta);
  assert.equal(mem1Meta.account_no, undefined);
  assert.equal(mem1Meta.ifsc_code, undefined);
  assert.equal(mem1Meta.upi_link, undefined);

  // Non-admin member impersonation MUST return 403
  const spoofRes = await routeFinance(pool, {
    method: 'POST',
    url: '/api/finance/expenses',
    token: m1Token,
    body: {
      title: 'Snacks',
      category: 'Food & Snacks',
      description: 'Team snacks',
      amount: 350,
      date: '2026-12-08',
      spentByMemberId: 'EMP-MEM-2',
    },
  });
  assert.equal(spoofRes.statusCode, 403);

  // Member 1 records ₹350, Member 2 records ₹500, Admin records ₹400 Direct Company Expense
  const e1 = await routeFinance(pool, {
    method: 'POST',
    url: '/api/finance/expenses',
    token: m1Token,
    body: { title: 'Team snacks', category: 'Food & Snacks', description: 'Internship team snacks', amount: 350, date: '2026-12-08' },
  });
  assert.equal(e1.statusCode, 201);
  assert.equal(e1.body.expense.spentByMemberId, 'EMP-MEM-1');

  const e2 = await routeFinance(pool, {
    method: 'POST',
    url: '/api/finance/expenses',
    token: m2Token,
    body: { title: 'Software', category: 'Software Subscriptions', description: 'Client dev tool', amount: 500, date: '2026-12-08' },
  });
  assert.equal(e2.statusCode, 201);
  assert.equal(e2.body.expense.spentByMemberId, 'EMP-MEM-2');

  const eDirect = await routeFinance(pool, {
    method: 'POST',
    url: '/api/finance/expenses',
    token: adminToken,
    body: {
      title: 'Office Wifi',
      category: 'Infrastructure & Lab',
      description: 'Office broadband bill',
      amount: 400,
      date: '2026-12-08',
      spentByMemberId: 'DIRECT_COMPANY',
    },
  });
  assert.equal(eDirect.statusCode, 201);
  assert.equal(eDirect.body.expense.spentByMemberId, 'DIRECT_COMPANY');

  // Toggle check: My Expenses vs Company Expenses
  const myRes = await routeFinance(pool, { method: 'GET', url: '/api/finance/expenses?scope=mine', token: m1Token });
  assert.equal(myRes.statusCode, 200);
  assert.equal(myRes.body.expenses.length, 1);
  assert.equal(myRes.body.expenses[0].amountPaise, 35000);

  const compRes = await routeFinance(pool, { method: 'GET', url: '/api/finance/expenses?scope=company', token: m1Token });
  assert.equal(compRes.statusCode, 200);
  assert.equal(compRes.body.expenses.length, 3);

  const memSumRes = await routeFinance(pool, { method: 'GET', url: '/api/finance/expenses/member-summary', token: m1Token });
  assert.equal(memSumRes.statusCode, 200);
  const totalCompany = memSumRes.body.members.reduce((s, m) => s + m.recordedPaise, 0);
  assert.equal(totalCompany, 125000); // ₹350 + ₹500 + ₹400 = ₹1,250

  // Restricted viewer cannot mutate expenses OR access Company Expenses / another member's history
  const viewerPost = await routeFinance(pool, {
    method: 'POST',
    url: '/api/finance/expenses',
    token: viewerToken,
    body: { title: 'Test', category: 'Office Supplies', description: 'Blocked viewer write', amount: 100, date: '2026-12-08' },
  });
  assert.equal(viewerPost.statusCode, 403);

  const viewerCompany = await routeFinance(pool, {
    method: 'GET',
    url: '/api/finance/expenses?scope=company',
    token: viewerToken,
  });
  assert.equal(viewerCompany.statusCode, 403);
});

test('9. Phase 2 Expense approval/rejection exclusion, single-count reimbursement & audit history', async () => {
  const pool = createStatefulFinanceMockPool();
  const m1Token = signAuthToken({ uid: 'EMP-MEM-1', email: 'member@partner.org', role: 'staff', name: 'Active Member' });
  const adminToken = signAuthToken({ uid: 'EMP-01', email: 'sam@atideto.in', role: 'admin', name: 'Active Founder' });

  // Blank/whitespace reason rejected -> 400
  const blankRes = await routeFinance(pool, {
    method: 'POST',
    url: '/api/finance/expenses',
    token: m1Token,
    body: { title: '   ', category: 'Office Supplies', description: '   ', amount: 150, date: '2026-12-08' },
  });
  assert.equal(blankRes.statusCode, 400);

  // Member personal expense ₹500 + reimbursement cycle MUST count only 1x
  const personalRes = await routeFinance(pool, {
    method: 'POST',
    url: '/api/finance/expenses',
    token: m1Token,
    body: {
      title: 'Domain renewal',
      category: 'Domains & Security',
      description: 'Renewed company domain',
      amount: 500,
      date: '2026-12-08',
      fundingSource: 'member_personal',
    },
  });
  assert.equal(personalRes.statusCode, 201);
  const expId = personalRes.body.expense.expenseId;

  // Non-admin cannot approve expenses -> 403
  const memApprove = await routeFinance(pool, {
    method: 'POST',
    url: `/api/finance/expenses/${encodeURIComponent(expId)}/review`,
    token: m1Token,
    body: { status: 'approved' },
  });
  assert.equal(memApprove.statusCode, 403);

  // Admin approves & marks reimbursed
  const approveRes = await routeFinance(pool, {
    method: 'POST',
    url: `/api/finance/expenses/${encodeURIComponent(expId)}/review`,
    token: adminToken,
    body: { status: 'approved', reimbursementStatus: 'reimbursed' },
  });
  assert.equal(approveRes.statusCode, 200);
  assert.equal(approveRes.body.expense.status, 'approved');
  assert.equal(approveRes.body.expense.reimbursementStatus, 'reimbursed');

  // Approved expense is locked for member edit -> 403
  const memberLockedEdit = await routeFinance(pool, {
    method: 'PATCH',
    url: `/api/finance/expenses/${encodeURIComponent(expId)}`,
    token: m1Token,
    body: { amount: 600 },
  });
  assert.equal(memberLockedEdit.statusCode, 403);

  // Admin records another expense and rejects it -> must NOT appear in active expenses!
  const rejCreate = await routeFinance(pool, {
    method: 'POST',
    url: '/api/finance/expenses',
    token: adminToken,
    body: {
      title: 'Invalid bill',
      category: 'Other Company Expenses',
      description: 'Duplicate supplier quote',
      amount: 900,
      date: '2026-12-08',
    },
  });
  await routeFinance(pool, {
    method: 'POST',
    url: `/api/finance/expenses/${encodeURIComponent(rejCreate.body.expense.expenseId)}/review`,
    token: adminToken,
    body: { status: 'rejected', rejectionReason: 'Duplicate quote' },
  });

  const sumRes = await routeFinance(pool, {
    method: 'GET',
    url: '/api/finance/summary?period=custom&dateFrom=2026-12-01&dateTo=2026-12-31',
    token: adminToken,
  });
  assert.equal(sumRes.statusCode, 200);
  assert.equal(sumRes.body.expenses.periodApprovedPaise, 50000);
  assert.equal(sumRes.body.expenses.periodAllRecordedPaise, 50000);
  assert.equal(sumRes.body.expenses.periodRejectedPaise, 90000);

  // Expense modification history endpoint returns audit logs
  const histRes = await routeFinance(pool, {
    method: 'GET',
    url: `/api/finance/expenses/${encodeURIComponent(expId)}/history`,
    token: m1Token,
  });
  assert.equal(histRes.statusCode, 200);
  assert.equal(histRes.body.history.length, 2);
});

test('10. Live MySQL Phase 2/3 E2E: Concurrent race, QR awaiting-sync, Overview math & Activity feed', async (t) => {
  const mysql = require('mysql2/promise');
  let livePool = null;
  try {
    livePool = mysql.createPool({
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'atideto',
      waitForConnections: true,
      connectionLimit: 5,
      connectTimeout: 2000,
    });
    await livePool.query('SELECT 1');
  } catch {
    t.skip('Local MySQL server unreachable; live E2E integration skipped');
    return;
  }

  const stamp = Date.now();
  const sId = `FT2-STU-${stamp}`;
  const qrId = `FT2-QR-${stamp}`;
  const subId = `FT2-SUB-${stamp}`;
  const expIdA = `FT2-EXPA-${stamp}`;
  const expIdB = `FT2-EXPB-${stamp}`;
  const m1Actor = { uid: 'FT2-M1', memberId: 'FT2-MEM-1', email: 'm1@test.local', name: 'Member A', role: 'staff', financeRole: 'member' };
  const adminActor = { uid: 'FT2-ADM', memberId: 'FT2-ADMIN', email: 'admin@atideto.in', name: 'Admin', role: 'admin', financeRole: 'admin' };

  try {
    await livePool.query(
      `INSERT INTO qr_campaigns (id, college_name, label, amount_paise, start_date, active) VALUES (?, 'Phase2 Test College', 'Dec Batch', 100000, '2026-12-08', 1)`,
      [qrId]
    );
    await livePool.query(
      `INSERT INTO qr_submissions (id, qr_id, full_name, email, phone, college_name, domain, amount_paise, imported, submitted_at)
       VALUES (?, ?, 'Awaiting Sync Student', ?, '9000000001', 'Phase2 Test College', 'AI', 100000, 0, '2026-12-08T10:00:00Z')`,
      [subId, qrId, `${subId.toLowerCase()}@test.local`]
    );

    const awaiting = await repo.listAwaitingSyncQrBatches(livePool);
    assert.ok(awaiting.some((q) => q.qrId === qrId && q.awaitingCount === 1));

    await livePool.query(
      `INSERT INTO students (
        student_id, name, email, phone, college, batch, course, domain,
        fee_paid, fee_total, assigned_fee_paise, paid_amount_paise, legacy_opening_paid_paise,
        fee_waived, fee_version, fee_backfilled, payment_status
      ) VALUES (?, 'Concurrent Test Student', ?, '9000000002', 'Phase2 Test College', 'FT2-BATCH', 'AI', 'AI',
        '₹0', '₹1,000', 100000, 0, 0, 0, 1, 1, 'Payment Due')`,
      [sId, `${sId.toLowerCase()}@test.local`]
    );

    const [p1, p2] = await Promise.allSettled([
      repo.recordStudentPayment(
        livePool,
        { studentId: sId, amountInr: 1000, method: 'UPI', paymentDate: '2026-12-08', expectedVersion: 1, idempotencyKey: `race1-${stamp}` },
        m1Actor
      ),
      repo.recordStudentPayment(
        livePool,
        { studentId: sId, amountInr: 1000, method: 'Cash', paymentDate: '2026-12-08', expectedVersion: 1, idempotencyKey: `race2-${stamp}` },
        adminActor
      ),
    ]);
    assert.equal([p1, p2].filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal([p1, p2].filter((r) => r.status === 'rejected').length, 1);

    const hist = await repo.getStudentPaymentHistory(livePool, sId);
    assert.equal(hist.student.paidAmountPaise, 100000);
    assert.equal(hist.student.paymentStatus, 'Fully Paid');

    const [eA, eB] = await Promise.all([
      repo.createExpense(
        livePool,
        { title: 'Snacks', category: 'Food & Snacks', description: 'Team meetup', amount: 350, date: '2026-12-08', idempotencyKey: expIdA },
        m1Actor
      ),
      repo.createExpense(
        livePool,
        { title: 'SSL Cert', category: 'Domains & Security', description: 'TLS renewal', amount: 500, date: '2026-12-08', idempotencyKey: expIdB },
        adminActor
      ),
    ]);
    assert.equal(eA.expense.amountPaise + eB.expense.amountPaise, 85000);

    const activity = await repo.getRecentFinanceActivity(livePool, { limit: 20 });
    assert.ok(activity.some((a) => a.entityId === sId));
    assert.ok(activity.some((a) => a.entityId === eA.expense.expenseId));

    const batches = await repo.listBatches(livePool);
    const ftBatch = batches.find((b) => b.batch === 'FT2-BATCH');
    assert.ok(ftBatch);
    assert.equal(ftBatch.collectedPaise, 100000);
    assert.equal(ftBatch.outstandingPaise, 0);
  } finally {
    await livePool.query(`DELETE FROM payment_transactions WHERE student_id = ?`, [sId]);
    await livePool.query(`DELETE FROM student_fee_history WHERE student_id = ?`, [sId]);
    await livePool.query(`DELETE FROM company_expenses WHERE idempotency_key IN (?, ?)`, [expIdA, expIdB]);
    await livePool.query(`DELETE FROM finance_audit_logs WHERE entity_id = ? OR reason IN ('Team meetup', 'TLS renewal')`, [sId]);
    await livePool.query(`DELETE FROM students WHERE student_id = ?`, [sId]);
    await livePool.query(`DELETE FROM qr_submissions WHERE id = ?`, [subId]);
    await livePool.query(`DELETE FROM qr_campaigns WHERE id = ?`, [qrId]);
    await livePool.end();
  }
});

test('11. Phase 4 Regression (Mock): CORS PATCH, decimals, IST timezone, softDelete version conflict & idempotency mismatch', async () => {
  // 1. CORS preflight advertises PATCH for expense & QR status updates
  const optRes = createMockRes();
  await appHandler(
    createMockReq({ method: 'OPTIONS', url: '/api/finance/expenses/EXP-1' }),
    optRes
  );
  assert.equal(optRes.statusCode, 204);
  assert.match(String(optRes.headers['Access-Control-Allow-Methods'] || ''), /\bPATCH\b/);

  // 2. Decimal fee parsing preserves paise without 100x integer-stripping bug
  assert.equal(money.parseStrictPositivePaise('1,250.50'), 125050);
  assert.equal(money.parseOptionalRupeesToPaise('₹ 1,250.50'), 125050);

  // 3. Asia/Kolkata normalization maps UTC evening timestamps cleanly to next IST calendar date
  assert.equal(money.normalizeIstDateInput('2026-12-08T20:00:00.000Z', false), '2026-12-09');

  // 4. Repository idempotency conflict & softDelete expectedVersion enforcement
  const pool = createStatefulFinanceMockPool();
  const adminToken = signAuthToken({
    uid: 'EMP-01',
    email: 'sam@atideto.in',
    role: 'admin',
    name: 'Sam',
  });

  // Payment idempotency reuse across different amount -> 409 IDEMPOTENCY_KEY_CONFLICT
  const pOk = await routeFinance(pool, {
    method: 'POST',
    url: '/api/finance/payments',
    token: adminToken,
    body: {
      studentId: 'STU-100',
      amountInr: 100,
      method: 'UPI',
      paymentDate: '2026-12-08',
      idempotencyKey: 'phase4-pay-key-1',
    },
  });
  assert.equal(pOk.statusCode, 201);

  const pConflict = await routeFinance(pool, {
    method: 'POST',
    url: '/api/finance/payments',
    token: adminToken,
    body: {
      studentId: 'STU-100',
      amountInr: 250,
      method: 'UPI',
      paymentDate: '2026-12-08',
      idempotencyKey: 'phase4-pay-key-1',
    },
  });
  assert.equal(pConflict.statusCode, 409);

  // Expense idempotency mismatch -> 409
  const eOk = await routeFinance(pool, {
    method: 'POST',
    url: '/api/finance/expenses',
    token: adminToken,
    body: {
      title: 'Test Fiber',
      category: 'Infrastructure & Lab',
      description: 'Lab router',
      amount: 500,
      date: '2026-12-08',
      idempotencyKey: 'phase4-exp-key-1',
    },
  });
  assert.equal(eOk.statusCode, 201);
  const expId = eOk.body.expense.expenseId;

  const eConflict = await routeFinance(pool, {
    method: 'POST',
    url: '/api/finance/expenses',
    token: adminToken,
    body: {
      title: 'Test Fiber',
      category: 'Infrastructure & Lab',
      description: 'Lab router',
      amount: 999,
      date: '2026-12-08',
      idempotencyKey: 'phase4-exp-key-1',
    },
  });
  assert.equal(eConflict.statusCode, 409);

  // Update bumps version -> DELETE with stale expectedVersion 1 -> 409, matching version 2 -> 200
  await routeFinance(pool, {
    method: 'PATCH',
    url: `/api/finance/expenses/${encodeURIComponent(expId)}`,
    token: adminToken,
    body: { amount: 550, expectedVersion: 1 },
  });
  const delStale = await routeFinance(pool, {
    method: 'DELETE',
    url: `/api/finance/expenses/${encodeURIComponent(expId)}`,
    token: adminToken,
    body: { reason: 'Stale test', expectedVersion: 1 },
  });
  assert.equal(delStale.statusCode, 409);

  const delOk = await routeFinance(pool, {
    method: 'DELETE',
    url: `/api/finance/expenses/${encodeURIComponent(expId)}`,
    token: adminToken,
    body: { reason: 'Valid delete', expectedVersion: 2 },
  });
  assert.equal(delOk.statusCode, 200);
});

test('12. Live MySQL Phase 4 Regression: Registration privilege block, QR batch fallback & Reversal ledger accuracy', async (t) => {
  const mysql = require('mysql2/promise');
  let livePool = null;
  try {
    livePool = mysql.createPool({
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'atideto',
      waitForConnections: true,
      connectionLimit: 5,
      connectTimeout: 2000,
    });
    await livePool.query('SELECT 1');
  } catch {
    t.skip('Local MySQL server unreachable; live Phase 4 regression skipped');
    return;
  }

  const stamp = Date.now();
  const admUid = `FT4-ADM-${stamp}`;
  const admEmpId = `FT4-EMP-${stamp}`;
  const admEmail = `ft4-adm-${stamp}@atideto.in`;
  const newRegId = `FT4-REG-${stamp}`;
  const newStuEmail = `ft4-new-${stamp}@test.local`;
  const qrId = `FT4-QR-${stamp}`;
  const subId = `FT4-SUB-${stamp}`;
  const subEmail = `ft4-qrstu-${stamp}@test.local`;
  const revStuId = `FT4-REVSTU-${stamp}`;
  const seedTxnId = `FT4-SEED-${stamp}`;
  const adminToken = signAuthToken({
    uid: admUid,
    memberId: admEmpId,
    email: admEmail,
    role: 'admin',
    name: 'Temp Admin',
  });
  const adminActor = {
    uid: admUid,
    memberId: admEmpId,
    email: admEmail,
    name: 'Temp Admin',
    role: 'admin',
    financeRole: 'admin',
  };

  try {
    // Seed temporary admin user + active staff rows so real appHandler auth & public registration blocks test live MySQL
    await livePool.query(
      `INSERT INTO users (uid, name, email, password, role, provider) VALUES (?, 'Temp Admin', ?, 'hashed', 'admin', 'sql')`,
      [admUid, admEmail]
    );
    await livePool.query(
      `INSERT INTO staff (emp_id, name, email, role, department, status, is_active, finance_role) VALUES (?, 'Temp Admin', ?, 'Admin', 'Administration', 'active', 1, 'admin')`,
      [admEmpId, admEmail]
    );

    const hijackRes = createMockRes();
    await appHandler(
      createMockReq({
        method: 'POST',
        url: '/api/registrations',
        body: { studentName: 'Attacker', email: admEmail, college: 'Fake College' },
      }),
      hijackRes
    );
    assert.equal(hijackRes.statusCode, 409);
    assert.equal(hijackRes.body.token, undefined);

    // Brand-new public student registration: NEVER returns token & uses non-hardcoded batch fallback
    const newRegRes = createMockRes();
    await appHandler(
      createMockReq({
        method: 'POST',
        url: '/api/registrations',
        body: {
          regId: newRegId,
          studentName: 'Phase4 Public Student',
          email: newStuEmail,
          college: 'National Engineering College',
          course: 'Full Stack Web Development',
        },
      }),
      newRegRes
    );
    assert.equal(newRegRes.statusCode, 200);
    assert.equal(newRegRes.body.token, undefined);
    const createdStudentId = newRegRes.body.studentId;
    const [createdRows] = await livePool.query(
      `SELECT batch FROM students WHERE student_id = ? LIMIT 1`,
      [createdStudentId]
    );
    assert.equal(createdRows[0].batch, 'National Engineering College');

    // Duplicate unauthenticated registration with same email -> 409 (no overwrite)
    const dupRes = createMockRes();
    await appHandler(
      createMockReq({
        method: 'POST',
        url: '/api/registrations',
        body: {
          studentName: 'Overwritten Name',
          email: newStuEmail,
          college: 'Spoofed College',
        },
      }),
      dupRes
    );
    assert.equal(dupRes.statusCode, 409);

    // QR import with empty academic_batch uses campaign.label (NEVER '2026-MEC')
    await livePool.query(
      `INSERT INTO qr_campaigns (id, college_name, label, amount_paise, start_date, active)
       VALUES (?, 'Government College of Engineering', 'Cybersecurity Cohort 2026', 150000, '2026-12-08', 1)`,
      [qrId]
    );
    await livePool.query(
      `INSERT INTO qr_submissions (id, qr_id, full_name, email, phone, college_name, domain, amount_paise, imported, submitted_at)
       VALUES (?, ?, 'QR Fallback Student', ?, '9000000099', 'Government College of Engineering', 'AI & ML', 150000, 0, '2026-12-08T10:00:00Z')`,
      [subId, qrId, subEmail]
    );

    const qrImportRes = createMockRes();
    await appHandler(
      createMockReq({
        method: 'POST',
        url: `/api/qr-campaigns/${encodeURIComponent(qrId)}/import`,
        headers: { authorization: `Bearer ${adminToken}` },
        body: { submissionIds: [subId] },
      }),
      qrImportRes
    );
    assert.equal(qrImportRes.statusCode, 200);
    const [qrStuRows] = await livePool.query(
      `SELECT batch FROM students WHERE LOWER(TRIM(email)) = ? LIMIT 1`,
      [subEmail]
    );
    assert.equal(qrStuRows[0].batch, 'Cybersecurity Cohort 2026');

    // Legacy seed payment reversal must NEVER create positive confirmed revenue
    await livePool.query(
      `INSERT INTO students (
        student_id, name, email, phone, college, batch, course, domain,
        fee_paid, fee_total, assigned_fee_paise, paid_amount_paise, legacy_opening_paid_paise,
        fee_waived, fee_version, fee_backfilled, payment_status
      ) VALUES (?, 'Reversal Student', ?, '9000000088', 'Phase4 College', 'FT4-BATCH', 'AI', 'AI',
        '₹2,000', '₹5,000', 500000, 200000, 200000, 0, 1, 1, 'Partially Paid')`,
      [revStuId, `ft4-rev-${stamp}@test.local`]
    );
    await livePool.query(
      `INSERT INTO payment_transactions (
        txn_id, idempotency_key, source_type, student_id, entry_type,
        amount_paise, method, status, payment_date, payer_name,
        recorded_by_uid, recorded_by_email, is_legacy_seed, reconciliation_status
      ) VALUES (?, ?, 'internship_fee', ?, 'payment', 200000, 'UPI', 'confirmed', '2026-12-08', 'Reversal Student', ?, 'admin@atideto.in', 1, 'seed_baseline')`,
      [seedTxnId, `seed-k-${stamp}`, revStuId, admUid]
    );

    const revSeed = await repo.reversePaymentTransaction(
      livePool,
      seedTxnId,
      { reason: 'Testing seed reversal', expectedVersion: 1 },
      adminActor
    );
    assert.equal(revSeed.student.paidAmountPaise, 0);

    const newPay = await repo.recordStudentPayment(
      livePool,
      {
        studentId: revStuId,
        amountInr: 1000,
        method: 'UPI',
        paymentDate: '2026-12-08',
        idempotencyKey: `rev-new-${stamp}`,
      },
      adminActor
    );
    const revNew = await repo.reversePaymentTransaction(
      livePool,
      newPay.transaction.txnId,
      { reason: 'Testing normal reversal' },
      adminActor
    );
    assert.equal(revNew.student.paidAmountPaise, 0);

    // Check /api/payments maps refund entries with status 'Refund', NOT 'Success'
    const payApiRes = createMockRes();
    await appHandler(
      createMockReq({
        method: 'GET',
        url: '/api/payments',
        headers: { authorization: `Bearer ${adminToken}` },
      }),
      payApiRes
    );
    assert.equal(payApiRes.statusCode, 200);
    const revStudentTxns = (payApiRes.body.payments || []).filter((p) => p.studentId === revStuId);
    assert.ok(revStudentTxns.every((p) => p.status !== 'Success'));
  } finally {
    await livePool.query(`DELETE FROM payment_transactions WHERE student_id = ? OR txn_id = ?`, [revStuId, seedTxnId]);
    await livePool.query(`DELETE FROM student_fee_history WHERE student_id = ?`, [revStuId]);
    await livePool.query(`DELETE FROM finance_audit_logs WHERE entity_id IN (?, ?, ?) OR reason IN ('Testing seed reversal', 'Testing normal reversal')`, [revStuId, seedTxnId, qrId]);
    await livePool.query(`DELETE FROM students WHERE LOWER(TRIM(email)) IN (?, ?) OR student_id = ?`, [newStuEmail, subEmail, revStuId]);
    await livePool.query(`DELETE FROM registrations WHERE reg_id = ?`, [newRegId]);
    await livePool.query(`DELETE FROM users WHERE LOWER(TRIM(email)) IN (?, ?, ?) OR uid = ?`, [admEmail, newStuEmail, subEmail, admUid]);
    await livePool.query(`DELETE FROM staff WHERE emp_id = ?`, [admEmpId]);
    await livePool.query(`DELETE FROM qr_submissions WHERE id = ?`, [subId]);
    await livePool.query(`DELETE FROM qr_campaigns WHERE id = ?`, [qrId]);
    await appHandler.closePool?.();
    await livePool.end();
  }
});

test('13. Live MySQL Batch Fee Update: updates entire ERP batch, preserves waived & paid balances, enforces RBAC', async (t) => {
  const mysql = require('mysql2/promise');
  let livePool = null;
  try {
    livePool = mysql.createPool({
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'atideto',
      waitForConnections: true,
      connectionLimit: 5,
      connectTimeout: 2000,
    });
    await livePool.query('SELECT 1');
  } catch {
    t.skip('Local MySQL server unreachable; batch fee live test skipped');
    return;
  }

  const stamp = Date.now();
  const batchName = `FT4-BFEE-${stamp}`;
  const s1 = `FT4-BS1-${stamp}`;
  const s2 = `FT4-BS2-${stamp}`;
  const s3Waived = `FT4-BS3-${stamp}`;
  const admUid = `FT4-BADM-${stamp}`;
  const admEmpId = `FT4-BEMP-${stamp}`;
  const admEmail = `ft4-badm-${stamp}@atideto.in`;
  const staffUid = `FT4-BMEM-${stamp}`;
  const staffEmpId = `FT4-BMEMP-${stamp}`;
  const staffEmail = `ft4-bmem-${stamp}@atideto.in`;

  const adminToken = signAuthToken({
    uid: admUid,
    memberId: admEmpId,
    email: admEmail,
    role: 'admin',
    name: 'Batch Admin',
  });
  const staffToken = signAuthToken({
    uid: staffUid,
    memberId: staffEmpId,
    email: staffEmail,
    role: 'staff',
    name: 'Batch Staff',
  });

  try {
    await livePool.query(
      `INSERT INTO users (uid, name, email, password, role, provider) VALUES (?, 'Batch Admin', ?, 'h', 'admin', 'sql'), (?, 'Batch Staff', ?, 'h', 'staff', 'sql')`,
      [admUid, admEmail, staffUid, staffEmail]
    );
    await livePool.query(
      `INSERT INTO staff (emp_id, name, email, role, department, status, is_active, finance_role) VALUES (?, 'Batch Admin', ?, 'Admin', 'Management', 'active', 1, 'admin'), (?, 'Batch Staff', ?, 'Staff', 'Ops', 'active', 1, 'member')`,
      [admEmpId, admEmail, staffEmpId, staffEmail]
    );
    await livePool.query(
      `INSERT INTO students (
        student_id, name, email, phone, college, batch, course, domain,
        fee_paid, fee_total, assigned_fee_paise, paid_amount_paise, legacy_opening_paid_paise,
        fee_waived, fee_version, fee_backfilled, payment_status
      ) VALUES
      (?, 'Batch Stu Unpaid', ?, '9000000101', 'Test College', ?, 'AI', 'AI', '₹0', '₹2,000', 200000, 0, 0, 0, 1, 1, 'Payment Due'),
      (?, 'Batch Stu Paid1500', ?, '9000000102', 'Test College', ?, 'AI', 'AI', '₹1,500', '₹2,000', 200000, 150000, 150000, 0, 1, 1, 'Partially Paid'),
      (?, 'Batch Stu Waived', ?, '9000000103', 'Test College', ?, 'AI', 'AI', '₹0', 'Fee Waived', NULL, 0, 0, 1, 1, 1, 'Waived')`,
      [s1, `${s1.toLowerCase()}@t.local`, batchName, s2, `${s2.toLowerCase()}@t.local`, batchName, s3Waived, `${s3Waived.toLowerCase()}@t.local`, batchName]
    );

    // Non-admin staff rejected with 403
    const forbiddenRes = await routeFinance(livePool, {
      method: 'PATCH',
      url: `/api/finance/batches/${encodeURIComponent(batchName)}/fee`,
      token: staffToken,
      body: { assignedFeeInr: 3500 },
    });
    assert.equal(forbiddenRes.statusCode, 403);

    // Admin updates entire batch total payment to 3500
    const upRes = await routeFinance(livePool, {
      method: 'PATCH',
      url: `/api/finance/batches/${encodeURIComponent(batchName)}/fee`,
      token: adminToken,
      body: { assignedFeeInr: 3500 },
    });
    assert.equal(upRes.statusCode, 200);
    assert.equal(upRes.body.updatedCount, 2);
    assert.equal(upRes.body.skippedWaivedCount, 1);

    const [rowsAfterUp] = await livePool.query(
      `SELECT student_id, assigned_fee_paise, paid_amount_paise, fee_total, fee_waived, payment_status FROM students WHERE student_id IN (?, ?, ?) ORDER BY student_id`,
      [s1, s2, s3Waived]
    );
    assert.equal(Number(rowsAfterUp[0].assigned_fee_paise), 350000);
    assert.equal(rowsAfterUp[0].fee_total, '₹3,500');
    assert.equal(Number(rowsAfterUp[1].paid_amount_paise), 150000);
    assert.equal(rowsAfterUp[1].payment_status, 'Partially Paid');
    assert.equal(Boolean(rowsAfterUp[2].fee_waived), true);
    assert.equal(rowsAfterUp[2].payment_status, 'Waived');

    // Check listBatches reflects uniform perStudentFeePaise === 350000
    const batches = await repo.listBatches(livePool);
    const bSummary = batches.find((b) => b.batch === batchName);
    assert.ok(bSummary);
    assert.equal(bSummary.perStudentFeePaise, 350000);

    // Lowering below paid amount (1500) without resolutionNote returns 400
    const belowPaidBlocked = await routeFinance(livePool, {
      method: 'PATCH',
      url: `/api/finance/batches/${encodeURIComponent(batchName)}/fee`,
      token: adminToken,
      body: { assignedFeeInr: 1000 },
    });
    assert.equal(belowPaidBlocked.statusCode, 400);

    // Providing resolutionNote proceeds while preserving 150000 paid_amount_paise -> Overpaid/Fully Paid
    const belowPaidOk = await routeFinance(livePool, {
      method: 'PATCH',
      url: `/api/finance/batches/${encodeURIComponent(batchName)}/fee`,
      token: adminToken,
      body: { assignedFeeInr: 1000, resolutionNote: 'Batch fee reduction approved' },
    });
    assert.equal(belowPaidOk.statusCode, 200);
    const [paidRowAfterDown] = await livePool.query(
      `SELECT assigned_fee_paise, paid_amount_paise, payment_status FROM students WHERE student_id = ? LIMIT 1`,
      [s2]
    );
    assert.equal(Number(paidRowAfterDown[0].assigned_fee_paise), 100000);
    assert.equal(Number(paidRowAfterDown[0].paid_amount_paise), 150000);
    assert.equal(paidRowAfterDown[0].payment_status, 'Fully Paid');
  } finally {
    await livePool.query(`DELETE FROM student_fee_history WHERE student_id IN (?, ?, ?)`, [s1, s2, s3Waived]);
    await livePool.query(`DELETE FROM finance_audit_logs WHERE entity_id = ?`, [batchName]);
    await livePool.query(`DELETE FROM students WHERE student_id IN (?, ?, ?)`, [s1, s2, s3Waived]);
    await livePool.query(`DELETE FROM users WHERE uid IN (?, ?)`, [admUid, staffUid]);
    await livePool.query(`DELETE FROM staff WHERE emp_id IN (?, ?)`, [admEmpId, staffEmpId]);
    await livePool.end();
  }
});
