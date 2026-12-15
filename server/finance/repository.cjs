const crypto = require('crypto');
const {
  formatIstDate,
  normalizeIstDateInput,
  getIstPeriodBounds,
  parseStrictPositivePaise,
  parseOptionalRupeesToPaise,
  paiseToRupees,
  formatPaiseToInr,
  derivePaymentStatus,
  computeOutstandingPaise,
  normalizeExpenseCategory,
} = require('./money.cjs');

class FinanceError extends Error {
  constructor(message, status = 400, code = 'FINANCE_ERROR', details = null) {
    super(message);
    this.name = 'FinanceError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function withTransaction(pool, fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      // Ignore secondary rollback errors
    }
    throw err;
  } finally {
    conn.release();
  }
}

async function appendAuditLog(conn, entry) {
  const safeStringify = (obj) => {
    if (obj === null || obj === undefined) return null;
    try {
      return JSON.stringify(obj);
    } catch {
      return null;
    }
  };
  await conn.query(
    `INSERT INTO finance_audit_logs (
      entity_type, entity_id, action,
      actor_uid, actor_member_id, actor_email, actor_name,
      before_json, after_json, reason, ip_address
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.entityType,
      String(entry.entityId || ''),
      entry.action,
      String(entry.actor?.uid || ''),
      entry.actor?.memberId || null,
      String(entry.actor?.email || ''),
      String(entry.actor?.name || ''),
      safeStringify(entry.before),
      safeStringify(entry.after),
      entry.reason ? String(entry.reason).slice(0, 500) : null,
      entry.ipAddress ? String(entry.ipAddress).slice(0, 64) : null,
    ]
  );
}

function mapStudentFinanceRow(row) {
  const assignedPaise =
    row.assigned_fee_paise !== null && row.assigned_fee_paise !== undefined
      ? Number(row.assigned_fee_paise)
      : parseOptionalRupeesToPaise(row.fee_total);
  const paidPaise = Math.max(0, Number(row.paid_amount_paise || 0));
  const legacyOpeningPaise = Math.max(0, Number(row.legacy_opening_paid_paise || 0));
  const feeWaived = Boolean(row.fee_waived);
  const paymentStatus = derivePaymentStatus({
    assignedFeePaise: assignedPaise,
    paidAmountPaise: paidPaise,
    feeWaived,
  });
  const outstandingPaise = computeOutstandingPaise({
    assignedFeePaise: assignedPaise,
    paidAmountPaise: paidPaise,
    feeWaived,
  });

  return {
    studentId: row.student_id,
    registerNumber: row.register_number || null,
    name: row.name,
    email: row.email,
    phone: row.phone || '',
    college: row.college || '',
    batch: row.batch || '',
    course: row.course || '',
    domain: row.domain || '',
    qrCampaignId: row.qr_campaign_id || null,
    assignedFeePaise: assignedPaise,
    assignedFeeInr: paiseToRupees(assignedPaise),
    assignedFeeFormatted:
      assignedPaise === null ? 'To Be Decided by Admin' : formatPaiseToInr(assignedPaise),
    paidAmountPaise: paidPaise,
    paidAmountInr: paiseToRupees(paidPaise),
    paidAmountFormatted: formatPaiseToInr(paidPaise),
    legacyOpeningPaidPaise: legacyOpeningPaise,
    outstandingPaise,
    outstandingInr: paiseToRupees(outstandingPaise),
    outstandingFormatted: formatPaiseToInr(outstandingPaise),
    feeWaived,
    feeVersion: Number(row.fee_version || 1),
    paymentStatus,
    enrolledDate: row.enrolled_date || '',
    certHold: Boolean(row.cert_hold),
  };
}

function mapTransactionRow(row) {
  return {
    id: row.id ? Number(row.id) : undefined,
    txnId: row.txn_id,
    idempotencyKey: row.idempotency_key || null,
    sourceType: row.source_type,
    studentId: row.student_id || null,
    clientId: row.client_id || null,
    qrCampaignId: row.qr_campaign_id || null,
    entryType: row.entry_type,
    amountPaise: Number(row.amount_paise || 0),
    amountInr: paiseToRupees(row.amount_paise || 0),
    amountFormatted: formatPaiseToInr(row.amount_paise || 0),
    method: row.method || 'UPI',
    status: row.status,
    paymentDate: row.payment_date,
    payerName: row.payer_name || '',
    referenceNo: row.reference_no || '',
    notes: row.notes || '',
    proofUrl: row.proof_url || null,
    reversesTxnId: row.reverses_txn_id || null,
    recordedByUid: row.recorded_by_uid || '',
    recordedByMemberId: row.recorded_by_member_id || null,
    recordedByName: row.recorded_by_name || '',
    recordedByEmail: row.recorded_by_email || '',
    isLegacySeed: Boolean(row.is_legacy_seed),
    reconciliationStatus: row.reconciliation_status || 'verified',
    version: Number(row.version || 1),
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
}

function mapExpenseRow(row) {
  return {
    id: row.expense_id,
    expenseId: row.expense_id,
    idempotencyKey: row.idempotency_key || null,
    title: row.title,
    category: row.category,
    description: row.description,
    date: row.expense_date,
    expenseDate: row.expense_date,
    amountPaise: Number(row.amount_paise || 0),
    amount: paiseToRupees(row.amount_paise || 0),
    amountFormatted: formatPaiseToInr(row.amount_paise || 0),
    status: row.status,
    fundingSource: row.funding_source || 'company_account',
    reimbursementStatus: row.reimbursement_status || 'not_applicable',
    spentByMemberId: row.spent_by_member_id || null,
    spentByName: row.spent_by_name || '',
    spentByEmail: row.spent_by_email || '',
    recordedByUid: row.recorded_by_uid || '',
    recordedByMemberId: row.recorded_by_member_id || null,
    recordedByName: row.recorded_by_name || '',
    recordedByEmail: row.recorded_by_email || '',
    approvedByMemberId: row.approved_by_member_id || null,
    approvedByEmail: row.approved_by_email || null,
    approvedAt: row.approved_at || null,
    rejectionReason: row.rejection_reason || null,
    vendor: row.vendor || '',
    method: row.method || 'UPI',
    txnRef: row.txn_ref || '',
    notes: row.notes || '',
    proofUrl: row.proof_url || null,
    proofName: row.proof_name || null,
    proofType: row.proof_type || null,
    isLegacySeed: Boolean(row.is_legacy_seed),
    version: Number(row.version || 1),
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  };
}

/**
 * Recomputes authoritative paid_amount_paise and payment_status for a locked student row.
 * Formula guarantees zero double-counting of legacy seed rows vs opening balance:
 *   paid = legacy_opening_paid_paise + SUM(confirmed verified post-migration txns)
 */
async function recomputeStudentLedgerState(conn, studentRow) {
  const [rows] = await conn.query(
    `SELECT entry_type, amount_paise
     FROM payment_transactions
     WHERE student_id = ?
       AND source_type = 'internship_fee'
       AND status = 'confirmed'
       AND reconciliation_status = 'verified'`,
    [studentRow.student_id]
  );

  let netVerifiedNewPaise = 0;
  for (const r of rows) {
    const amt = Number(r.amount_paise || 0);
    if (r.entry_type === 'refund') netVerifiedNewPaise -= Math.abs(amt);
    else netVerifiedNewPaise += amt;
  }

  const opening = Math.max(0, Number(studentRow.legacy_opening_paid_paise || 0));
  const newPaidPaise = Math.max(0, opening + netVerifiedNewPaise);
  const assignedPaise =
    studentRow.assigned_fee_paise !== null && studentRow.assigned_fee_paise !== undefined
      ? Number(studentRow.assigned_fee_paise)
      : null;
  const feeWaived = Boolean(studentRow.fee_waived);
  const derivedStatus = derivePaymentStatus({
    assignedFeePaise: assignedPaise,
    paidAmountPaise: newPaidPaise,
    feeWaived,
  });

  await conn.query(
    `UPDATE students
     SET paid_amount_paise = ?,
         fee_paid = ?,
         payment_status = ?,
         fee_version = fee_version + 1,
         fee_backfilled = 1
     WHERE student_id = ?`,
    [newPaidPaise, formatPaiseToInr(newPaidPaise), derivedStatus, studentRow.student_id]
  );

  return {
    paidAmountPaise: newPaidPaise,
    paymentStatus: derivedStatus,
    assignedFeePaise: assignedPaise,
    feeWaived,
  };
}

async function listBatches(pool) {
  const [rows] = await pool.query(
    `SELECT
       COALESCE(NULLIF(TRIM(batch), ''), 'Unassigned Batch') AS batch,
       MAX(NULLIF(TRIM(college), '')) AS primary_college,
       COUNT(DISTINCT NULLIF(TRIM(college), '')) AS college_count,
       MAX(NULLIF(TRIM(domain), '')) AS primary_domain,
       MAX(enrolled_date) AS latest_enrolled_date,
       COUNT(*) AS student_count,
       SUM(CASE WHEN assigned_fee_paise IS NULL AND fee_waived = 0 THEN 1 ELSE 0 END) AS fee_not_set_count,
       SUM(CASE WHEN fee_waived = 1 THEN 1 ELSE 0 END) AS waived_count,
       SUM(CASE WHEN fee_waived = 0 AND assigned_fee_paise IS NOT NULL AND paid_amount_paise >= assigned_fee_paise THEN 1 ELSE 0 END) AS paid_count,
       SUM(CASE WHEN fee_waived = 0 AND assigned_fee_paise IS NOT NULL AND paid_amount_paise < assigned_fee_paise THEN 1 ELSE 0 END) AS outstanding_count,
       SUM(CASE WHEN fee_waived = 0 THEN COALESCE(assigned_fee_paise, 0) ELSE 0 END) AS expected_paise,
       SUM(paid_amount_paise) AS collected_paise,
       MIN(CASE WHEN fee_waived = 0 THEN assigned_fee_paise ELSE NULL END) AS min_fee_paise,
       MAX(CASE WHEN fee_waived = 0 THEN assigned_fee_paise ELSE NULL END) AS max_fee_paise
     FROM students
     GROUP BY COALESCE(NULLIF(TRIM(batch), ''), 'Unassigned Batch')
     ORDER BY latest_enrolled_date DESC, batch ASC`
  );
  return rows.map((r) => {
    const minFee = r.min_fee_paise !== null && r.min_fee_paise !== undefined ? Number(r.min_fee_paise) : null;
    const maxFee = r.max_fee_paise !== null && r.max_fee_paise !== undefined ? Number(r.max_fee_paise) : null;
    return {
      batch: r.batch,
      college:
        Number(r.college_count || 0) > 1
          ? `${r.primary_college || 'Multiple Colleges'} (+${Number(r.college_count) - 1})`
          : r.primary_college || 'Unassigned College',
      collegeCount: Number(r.college_count || 0),
      domain: r.primary_domain || 'Internship Track',
      latestEnrolledDate: r.latest_enrolled_date || '',
      studentCount: Number(r.student_count || 0),
      feeNotSetCount: Number(r.fee_not_set_count || 0),
      waivedCount: Number(r.waived_count || 0),
      paidCount: Number(r.paid_count || 0),
      outstandingCount: Number(r.outstanding_count || 0),
      expectedPaise: Number(r.expected_paise || 0),
      collectedPaise: Number(r.collected_paise || 0),
      outstandingPaise: Math.max(
        0,
        Number(r.expected_paise || 0) - Number(r.collected_paise || 0)
      ),
      perStudentFeePaise:
        Number(r.fee_not_set_count || 0) === 0 && minFee !== null && minFee === maxFee
          ? minFee
          : null,
    };
  });
}

async function listAwaitingSyncQrBatches(pool) {
  try {
    const [rows] = await pool.query(
      `SELECT
         s.qr_id,
         MAX(s.college_name) AS college_name,
         MAX(c.label) AS batch_label,
         MAX(s.domain) AS domain,
         MAX(c.amount_paise) AS amount_paise,
         MAX(c.start_date) AS start_date,
         COUNT(*) AS awaiting_count
       FROM qr_submissions s
       LEFT JOIN qr_campaigns c ON c.id = s.qr_id
       WHERE s.imported = 0 AND (s.student_id IS NULL OR s.student_id = '')
       GROUP BY s.qr_id
       ORDER BY MAX(s.submitted_at) DESC`
    );
    return Array.isArray(rows)
      ? rows.map((r) => ({
          qrId: r.qr_id,
          collegeName: r.college_name || '',
          batchLabel: r.batch_label || 'QR Intake Campaign',
          domain: r.domain || '',
          amountPaise: r.amount_paise !== null && r.amount_paise !== undefined ? Number(r.amount_paise) : null,
          startDate: r.start_date || '',
          awaitingCount: Number(r.awaiting_count || 0),
        }))
      : [];
  } catch {
    return [];
  }
}

async function listStudentFeeLedgers(pool, filters = {}) {
  const where = [];
  const params = [];

  if (filters.batch) {
    where.push('batch = ?');
    params.push(String(filters.batch).trim());
  }
  if (filters.college) {
    where.push('college = ?');
    params.push(String(filters.college).trim());
  }
  if (filters.status) {
    where.push('payment_status = ?');
    params.push(String(filters.status).trim());
  }
  if (filters.qrCampaignId) {
    where.push('qr_campaign_id = ?');
    params.push(String(filters.qrCampaignId).trim());
  }
  if (filters.search) {
    const q = `%${String(filters.search).trim().toLowerCase()}%`;
    where.push(
      '(LOWER(name) LIKE ? OR LOWER(student_id) LIKE ? OR LOWER(email) LIKE ? OR LOWER(COALESCE(register_number, "")) LIKE ?)'
    );
    params.push(q, q, q, q);
  }

  const sql = `
    SELECT student_id, register_number, name, email, phone, college, batch,
           course, domain, qr_campaign_id, fee_paid, fee_total,
           assigned_fee_paise, paid_amount_paise, legacy_opening_paid_paise,
           fee_waived, fee_version, payment_status, enrolled_date, cert_hold
    FROM students
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY enrolled_date DESC, id DESC
  `;
  const [rows] = await pool.query(sql, params);
  return rows.map(mapStudentFinanceRow);
}

async function getStudentPaymentHistory(pool, studentId) {
  const [studentRows] = await pool.query(
    `SELECT student_id, register_number, name, email, phone, college, batch,
            course, domain, qr_campaign_id, fee_paid, fee_total,
            assigned_fee_paise, paid_amount_paise, legacy_opening_paid_paise,
            fee_waived, fee_version, payment_status, enrolled_date, cert_hold
     FROM students WHERE student_id = ? LIMIT 1`,
    [studentId]
  );
  if (!studentRows.length) {
    throw new FinanceError('Student record not found.', 404, 'STUDENT_NOT_FOUND');
  }
  const [txns] = await pool.query(
    `SELECT * FROM payment_transactions
     WHERE student_id = ?
     ORDER BY payment_date DESC, id DESC`,
    [studentId]
  );
  const [feeHistory] = await pool.query(
    `SELECT * FROM student_fee_history
     WHERE student_id = ?
     ORDER BY created_at DESC, id DESC`,
    [studentId]
  );
  return {
    student: mapStudentFinanceRow(studentRows[0]),
    transactions: txns.map(mapTransactionRow),
    feeHistory: feeHistory.map((h) => ({
      id: Number(h.id),
      studentId: h.student_id,
      previousFeePaise: h.previous_fee_paise !== null ? Number(h.previous_fee_paise) : null,
      updatedFeePaise: h.updated_fee_paise !== null ? Number(h.updated_fee_paise) : null,
      previousWaived: Boolean(h.previous_waived),
      updatedWaived: Boolean(h.updated_waived),
      paidAtChangePaise: Number(h.paid_at_change_paise || 0),
      reason: h.reason,
      resolutionNote: h.resolution_note || null,
      changedByEmail: h.changed_by_email,
      changedByName: h.changed_by_name,
      createdAt: h.created_at,
    })),
  };
}

async function recordStudentPayment(pool, payload, actor, ipAddress = '') {
  const studentId = String(payload.studentId || payload.student_id || '').trim();
  if (!studentId) {
    throw new FinanceError('studentId is required.', 400, 'VALIDATION_ERROR');
  }

  const amountPaise =
    payload.amountPaise !== undefined && payload.amountPaise !== null
      ? Number.isInteger(Number(payload.amountPaise)) && Number(payload.amountPaise) > 0
        ? Number(payload.amountPaise)
        : null
      : parseStrictPositivePaise(payload.amountInr !== undefined ? payload.amountInr : payload.amount);

  if (!amountPaise || amountPaise <= 0) {
    throw new FinanceError(
      'Payment amount must be a valid positive number.',
      400,
      'INVALID_PAYMENT_AMOUNT'
    );
  }

  const method = String(payload.method || 'UPI').trim() || 'UPI';
  const paymentDate = normalizeIstDateInput(payload.paymentDate || payload.date, true);
  const referenceNo = payload.referenceNo ? String(payload.referenceNo).trim() : null;
  const notes = payload.notes ? String(payload.notes).trim() : null;
  const proofUrl = payload.proofUrl ? String(payload.proofUrl).trim() : null;
  const allowOverpayment = Boolean(payload.allowOverpayment);
  const expectedVersion =
    payload.expectedVersion !== undefined && payload.expectedVersion !== null
      ? Number(payload.expectedVersion)
      : null;

  const rawIdemp = String(
    payload.idempotencyKey || payload.idempotency_key || ''
  ).trim();
  const idempotencyKey =
    rawIdemp || `pay-auto-${crypto.randomUUID()}`;

  return withTransaction(pool, async (conn) => {
    // 1. Check idempotency key FIRST before locking/mutating
    if (rawIdemp) {
      const [existingByKey] = await conn.query(
        `SELECT * FROM payment_transactions WHERE idempotency_key = ? LIMIT 1`,
        [rawIdemp]
      );
      if (existingByKey.length > 0) {
        const prev = existingByKey[0];
        if (String(prev.student_id || '') !== studentId || Number(prev.amount_paise) !== amountPaise) {
          throw new FinanceError(
            'Idempotency key was already used for a different student or payment amount.',
            409,
            'IDEMPOTENCY_KEY_CONFLICT'
          );
        }
        const [stu] = await conn.query(
          `SELECT * FROM students WHERE student_id = ? LIMIT 1`,
          [studentId]
        );
        return {
          idempotentReplay: true,
          transaction: mapTransactionRow(prev),
          student: stu.length ? mapStudentFinanceRow(stu[0]) : null,
        };
      }
    }

    // 2. Lock student row FOR UPDATE
    const [stuRows] = await conn.query(
      `SELECT * FROM students WHERE student_id = ? FOR UPDATE`,
      [studentId]
    );
    if (!stuRows.length) {
      throw new FinanceError('Student record not found.', 404, 'STUDENT_NOT_FOUND');
    }
    const student = stuRows[0];

    if (expectedVersion !== null && Number(student.fee_version || 1) !== expectedVersion) {
      throw new FinanceError(
        'Student fee record was modified by another user. Refresh before retrying.',
        409,
        'VERSION_CONFLICT',
        { expectedVersion, actualVersion: Number(student.fee_version || 1) }
      );
    }

    if (Boolean(student.fee_waived)) {
      throw new FinanceError(
        'Cannot record payment for a fee-waived student unless waiver is removed first.',
        400,
        'FEE_WAIVED'
      );
    }

    const assignedPaise =
      student.assigned_fee_paise !== null && student.assigned_fee_paise !== undefined
        ? Number(student.assigned_fee_paise)
        : null;
    const currentPaidPaise = Math.max(0, Number(student.paid_amount_paise || 0));

    if (
      assignedPaise !== null &&
      assignedPaise >= 0 &&
      currentPaidPaise + amountPaise > assignedPaise &&
      !allowOverpayment
    ) {
      throw new FinanceError(
        `Payment exceeds remaining balance (${formatPaiseToInr(
          Math.max(0, assignedPaise - currentPaidPaise)
        )}). Confirm overpayment override if intentional.`,
        400,
        'OVERPAYMENT_BLOCKED',
        {
          assignedFeePaise: assignedPaise,
          currentPaidPaise,
          attemptedAmountPaise: amountPaise,
          remainingPaise: Math.max(0, assignedPaise - currentPaidPaise),
        }
      );
    }

    const txnId =
      payload.txnId && String(payload.txnId).trim()
        ? String(payload.txnId).trim()
        : `TXN-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    try {
      await conn.query(
        `INSERT INTO payment_transactions (
          txn_id, idempotency_key, source_type, student_id, qr_campaign_id,
          entry_type, amount_paise, method, status, payment_date, payer_name,
          reference_no, notes, proof_url,
          recorded_by_uid, recorded_by_member_id, recorded_by_name, recorded_by_email,
          is_legacy_seed, reconciliation_status
        ) VALUES (?, ?, 'internship_fee', ?, ?, 'payment', ?, ?, 'confirmed', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'verified')`,
        [
          txnId,
          idempotencyKey,
          studentId,
          student.qr_campaign_id || null,
          amountPaise,
          method,
          paymentDate,
          student.name || '',
          referenceNo,
          notes,
          proofUrl,
          String(actor?.uid || ''),
          actor?.memberId || null,
          String(actor?.name || actor?.email || ''),
          String(actor?.email || ''),
        ]
      );
    } catch (err) {
      if (err && err.code === 'ER_DUP_ENTRY' && rawIdemp) {
        const [raceWinner] = await conn.query(
          `SELECT * FROM payment_transactions WHERE idempotency_key = ? LIMIT 1`,
          [rawIdemp]
        );
        if (raceWinner.length) {
          return {
            idempotentReplay: true,
            transaction: mapTransactionRow(raceWinner[0]),
            student: mapStudentFinanceRow(student),
          };
        }
      }
      throw err;
    }

    await recomputeStudentLedgerState(conn, student);

    const [updatedStuRows] = await conn.query(
      `SELECT * FROM students WHERE student_id = ? LIMIT 1`,
      [studentId]
    );
    const [createdTxnRows] = await conn.query(
      `SELECT * FROM payment_transactions WHERE txn_id = ? LIMIT 1`,
      [txnId]
    );

    const updatedStudent = mapStudentFinanceRow(updatedStuRows[0]);
    const createdTxn = mapTransactionRow(createdTxnRows[0]);

    await appendAuditLog(conn, {
      entityType: 'payment_transaction',
      entityId: txnId,
      action: 'PAYMENT_RECORDED',
      actor,
      before: {
        studentId,
        paidAmountPaise: currentPaidPaise,
        paymentStatus: student.payment_status,
      },
      after: {
        txnId,
        amountPaise,
        newPaidAmountPaise: updatedStudent.paidAmountPaise,
        newPaymentStatus: updatedStudent.paymentStatus,
      },
      reason: notes || `Payment via ${method}`,
      ipAddress,
    });

    return {
      idempotentReplay: false,
      transaction: createdTxn,
      student: updatedStudent,
    };
  });
}

async function updateStudentAssignedFee(pool, studentId, payload, actor, ipAddress = '') {
  const cleanId = String(studentId || '').trim();
  if (!cleanId) {
    throw new FinanceError('studentId is required.', 400, 'VALIDATION_ERROR');
  }

  const feeWaived = Boolean(payload.feeWaived);
  const reason = String(payload.reason || '').trim();
  if (reason.length < 3) {
    throw new FinanceError(
      'A modification reason (at least 3 characters) is required when changing assigned fee or waiver status.',
      400,
      'REASON_REQUIRED'
    );
  }

  let newFeePaise = null;
  if (!feeWaived) {
    if (payload.assignedFeePaise !== undefined && payload.assignedFeePaise !== null && payload.assignedFeePaise !== '') {
      const parsed = Number(payload.assignedFeePaise);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 10_000_000_000) {
        throw new FinanceError('Invalid assignedFeePaise value.', 400, 'INVALID_FEE_AMOUNT');
      }
      newFeePaise = parsed;
    } else if (payload.assignedFeeInr !== undefined && payload.assignedFeeInr !== null && String(payload.assignedFeeInr).trim() !== '') {
      const parsed = parseOptionalRupeesToPaise(payload.assignedFeeInr);
      if (parsed === null && !/tbd|decided|not set|pending/i.test(String(payload.assignedFeeInr))) {
        throw new FinanceError('Invalid rupee amount for assigned fee.', 400, 'INVALID_FEE_AMOUNT');
      }
      newFeePaise = parsed;
    }
  }

  const resolutionNote = payload.resolutionNote ? String(payload.resolutionNote).trim() : '';
  const expectedVersion =
    payload.expectedVersion !== undefined && payload.expectedVersion !== null
      ? Number(payload.expectedVersion)
      : null;

  return withTransaction(pool, async (conn) => {
    const [stuRows] = await conn.query(
      `SELECT * FROM students WHERE student_id = ? FOR UPDATE`,
      [cleanId]
    );
    if (!stuRows.length) {
      throw new FinanceError('Student record not found.', 404, 'STUDENT_NOT_FOUND');
    }
    const student = stuRows[0];

    if (expectedVersion !== null && Number(student.fee_version || 1) !== expectedVersion) {
      throw new FinanceError(
        'Student fee record was modified by another user. Refresh before retrying.',
        409,
        'VERSION_CONFLICT',
        { expectedVersion, actualVersion: Number(student.fee_version || 1) }
      );
    }

    const paidPaise = Math.max(0, Number(student.paid_amount_paise || 0));
    if (!feeWaived && newFeePaise !== null && newFeePaise < paidPaise && !resolutionNote) {
      throw new FinanceError(
        `New fee (${formatPaiseToInr(newFeePaise)}) is lower than already collected amount (${formatPaiseToInr(
          paidPaise
        )}). Provide an explicit resolutionNote (credit/refund handling) to proceed without silent balance loss.`,
        400,
        'FEE_BELOW_PAID_REQUIRES_RESOLUTION',
        { newFeePaise, paidAmountPaise: paidPaise }
      );
    }

    if (feeWaived && paidPaise > 0 && !resolutionNote) {
      throw new FinanceError(
        `Student already paid ${formatPaiseToInr(
          paidPaise
        )}. Provide a resolutionNote explaining refund/credit handling before waiving the fee.`,
        400,
        'WAIVER_WITH_PAID_REQUIRES_RESOLUTION'
      );
    }

    const prevFeePaise =
      student.assigned_fee_paise !== null && student.assigned_fee_paise !== undefined
        ? Number(student.assigned_fee_paise)
        : null;
    const prevWaived = Boolean(student.fee_waived);
    const derivedStatus = derivePaymentStatus({
      assignedFeePaise: feeWaived ? prevFeePaise : newFeePaise,
      paidAmountPaise: paidPaise,
      feeWaived,
    });
    const feeTotalLabel = feeWaived
      ? 'Fee Waived'
      : newFeePaise === null
      ? 'To Be Decided by Admin'
      : formatPaiseToInr(newFeePaise);

    await conn.query(
      `UPDATE students
       SET assigned_fee_paise = ?,
           fee_total = ?,
           fee_waived = ?,
           payment_status = ?,
           fee_version = fee_version + 1,
           fee_backfilled = 1
       WHERE student_id = ?`,
      [feeWaived ? prevFeePaise : newFeePaise, feeTotalLabel, feeWaived ? 1 : 0, derivedStatus, cleanId]
    );

    await conn.query(
      `INSERT INTO student_fee_history (
        student_id, previous_fee_paise, updated_fee_paise,
        previous_waived, updated_waived, paid_at_change_paise,
        reason, resolution_note,
        changed_by_uid, changed_by_member_id, changed_by_email, changed_by_name
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        cleanId,
        prevFeePaise,
        feeWaived ? prevFeePaise : newFeePaise,
        prevWaived ? 1 : 0,
        feeWaived ? 1 : 0,
        paidPaise,
        reason,
        resolutionNote || null,
        String(actor?.uid || ''),
        actor?.memberId || null,
        String(actor?.email || ''),
        String(actor?.name || actor?.email || ''),
      ]
    );

    const [updatedRows] = await conn.query(
      `SELECT * FROM students WHERE student_id = ? LIMIT 1`,
      [cleanId]
    );
    const updated = mapStudentFinanceRow(updatedRows[0]);

    await appendAuditLog(conn, {
      entityType: 'student_fee',
      entityId: cleanId,
      action: 'ASSIGNED_FEE_UPDATED',
      actor,
      before: {
        assignedFeePaise: prevFeePaise,
        feeWaived: prevWaived,
        paidAmountPaise: paidPaise,
      },
      after: {
        assignedFeePaise: updated.assignedFeePaise,
        feeWaived: updated.feeWaived,
        paymentStatus: updated.paymentStatus,
      },
      reason: `${reason}${resolutionNote ? ` | Resolution: ${resolutionNote}` : ''}`,
      ipAddress,
    });

    return updated;
  });
}

async function updateBatchAssignedFee(pool, batchName, payload, actor, ipAddress = '') {
  const cleanBatch = String(batchName || '').trim();
  if (!cleanBatch) {
    throw new FinanceError('Batch name is required.', 400, 'VALIDATION_ERROR');
  }

  const feeWaived = Boolean(payload.feeWaived);
  const includeWaived = Boolean(payload.includeWaived);
  const reason =
    String(payload.reason || '').trim() || 'Batch total payment updated in ERP';
  const resolutionNote = payload.resolutionNote ? String(payload.resolutionNote).trim() : '';

  let newFeePaise = null;
  if (!feeWaived) {
    if (
      payload.assignedFeePaise !== undefined &&
      payload.assignedFeePaise !== null &&
      payload.assignedFeePaise !== ''
    ) {
      const parsed = Number(payload.assignedFeePaise);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 10_000_000_000) {
        throw new FinanceError('Invalid assignedFeePaise value.', 400, 'INVALID_FEE_AMOUNT');
      }
      newFeePaise = parsed;
    } else if (
      payload.assignedFeeInr !== undefined &&
      payload.assignedFeeInr !== null &&
      String(payload.assignedFeeInr).trim() !== ''
    ) {
      const parsed = parseOptionalRupeesToPaise(payload.assignedFeeInr);
      if (parsed === null && !/tbd|decided|not set|pending/i.test(String(payload.assignedFeeInr))) {
        throw new FinanceError('Invalid rupee amount for batch fee.', 400, 'INVALID_FEE_AMOUNT');
      }
      newFeePaise = parsed;
    } else {
      throw new FinanceError('Enter a valid total payment amount for the batch.', 400, 'INVALID_FEE_AMOUNT');
    }
  }

  return withTransaction(pool, async (conn) => {
    const [stuRows] = await conn.query(
      `SELECT * FROM students
       WHERE COALESCE(NULLIF(TRIM(batch), ''), 'Unassigned Batch') = ?
       FOR UPDATE`,
      [cleanBatch]
    );
    if (!stuRows.length) {
      throw new FinanceError(`No students found in batch "${cleanBatch}".`, 404, 'BATCH_NOT_FOUND');
    }

    const targetRows = includeWaived
      ? stuRows
      : stuRows.filter((s) => !Boolean(s.fee_waived));
    const skippedWaivedCount = stuRows.length - targetRows.length;

    if (!targetRows.length) {
      return {
        batch: cleanBatch,
        updatedCount: 0,
        skippedWaivedCount,
        students: [],
      };
    }

    const belowPaidRows = !feeWaived && newFeePaise !== null
      ? targetRows.filter((s) => Math.max(0, Number(s.paid_amount_paise || 0)) > newFeePaise)
      : [];
    const paidWhenWaivedRows = feeWaived
      ? targetRows.filter((s) => Math.max(0, Number(s.paid_amount_paise || 0)) > 0)
      : [];

    if ((belowPaidRows.length > 0 || paidWhenWaivedRows.length > 0) && !resolutionNote) {
      const conflictCount = feeWaived ? paidWhenWaivedRows.length : belowPaidRows.length;
      const maxPaidPaise = Math.max(
        ...(feeWaived ? paidWhenWaivedRows : belowPaidRows).map((s) =>
          Math.max(0, Number(s.paid_amount_paise || 0))
        )
      );
      throw new FinanceError(
        `${conflictCount} student${conflictCount > 1 ? 's' : ''} in ${cleanBatch} already paid up to ${formatPaiseToInr(
          maxPaidPaise
        )}. Confirm adjustment to apply this change without erasing existing receipts.`,
        400,
        'FEE_BELOW_PAID_REQUIRES_RESOLUTION',
        { belowPaidCount: conflictCount, maxPaidPaise }
      );
    }

    const updatedIds = [];
    for (const st of targetRows) {
      const paidPaise = Math.max(0, Number(st.paid_amount_paise || 0));
      const prevFeePaise =
        st.assigned_fee_paise !== null && st.assigned_fee_paise !== undefined
          ? Number(st.assigned_fee_paise)
          : null;
      const prevWaived = Boolean(st.fee_waived);
      const nextAssignedPaise = feeWaived ? prevFeePaise : newFeePaise;
      const derivedStatus = derivePaymentStatus({
        assignedFeePaise: nextAssignedPaise,
        paidAmountPaise: paidPaise,
        feeWaived,
      });
      const feeTotalLabel = feeWaived
        ? 'Fee Waived'
        : nextAssignedPaise === null
        ? 'To Be Decided by Admin'
        : formatPaiseToInr(nextAssignedPaise);

      await conn.query(
        `UPDATE students
         SET assigned_fee_paise = ?,
             fee_total = ?,
             fee_waived = ?,
             payment_status = ?,
             fee_version = fee_version + 1,
             fee_backfilled = 1
         WHERE student_id = ?`,
        [nextAssignedPaise, feeTotalLabel, feeWaived ? 1 : 0, derivedStatus, st.student_id]
      );

      await conn.query(
        `INSERT INTO student_fee_history (
          student_id, previous_fee_paise, updated_fee_paise,
          previous_waived, updated_waived, paid_at_change_paise,
          reason, resolution_note,
          changed_by_uid, changed_by_member_id, changed_by_email, changed_by_name
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          st.student_id,
          prevFeePaise,
          nextAssignedPaise,
          prevWaived ? 1 : 0,
          feeWaived ? 1 : 0,
          paidPaise,
          reason,
          resolutionNote || null,
          String(actor?.uid || ''),
          actor?.memberId || null,
          String(actor?.email || ''),
          String(actor?.name || actor?.email || ''),
        ]
      );
      updatedIds.push(st.student_id);
    }

    const [updatedRows] = await conn.query(
      `SELECT * FROM students WHERE student_id IN (?)`,
      [updatedIds]
    );

    await appendAuditLog(conn, {
      entityType: 'student_batch',
      entityId: cleanBatch,
      action: 'BATCH_ASSIGNED_FEE_UPDATED',
      actor,
      before: { studentCount: stuRows.length },
      after: {
        updatedCount: targetRows.length,
        skippedWaivedCount,
        assignedFeePaise: newFeePaise,
        feeWaived,
      },
      reason: `${reason}${resolutionNote ? ` | Resolution: ${resolutionNote}` : ''}`,
      ipAddress,
    });

    return {
      batch: cleanBatch,
      updatedCount: targetRows.length,
      skippedWaivedCount,
      students: updatedRows.map(mapStudentFinanceRow),
    };
  });
}

async function reversePaymentTransaction(pool, txnId, payload, actor, ipAddress = '') {
  const cleanTxnId = String(txnId || '').trim();
  const reason = String(payload.reason || '').trim();
  if (!cleanTxnId) {
    throw new FinanceError('Transaction ID is required.', 400, 'VALIDATION_ERROR');
  }
  if (reason.length < 3) {
    throw new FinanceError('A reversal reason is required.', 400, 'REASON_REQUIRED');
  }

  return withTransaction(pool, async (conn) => {
    const [txnRows] = await conn.query(
      `SELECT * FROM payment_transactions WHERE txn_id = ? FOR UPDATE`,
      [cleanTxnId]
    );
    if (!txnRows.length) {
      throw new FinanceError('Payment transaction not found.', 404, 'TXN_NOT_FOUND');
    }
    const original = txnRows[0];

    if (original.status === 'reversed') {
      throw new FinanceError('Transaction has already been reversed.', 409, 'ALREADY_REVERSED');
    }
    if (original.status !== 'confirmed') {
      throw new FinanceError(
        `Only confirmed transactions can be reversed (current status: ${original.status}).`,
        400,
        'INVALID_REVERSAL_STATE'
      );
    }
    if (original.entry_type === 'refund') {
      throw new FinanceError('Cannot reverse a refund entry directly.', 400, 'INVALID_REVERSAL_STATE');
    }

    await conn.query(
      `UPDATE payment_transactions
       SET status = 'reversed', version = version + 1
       WHERE txn_id = ?`,
      [cleanTxnId]
    );

    const reversalTxnId = `REV-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    // If the original transaction belonged to legacy opening balance (`is_legacy_seed = 1`),
    // mark the linked refund `reconciliation_status = 'verified'` so recomputation subtracts it
    // cleanly from `legacy_opening_paid_paise`. Otherwise mark `reversal_pair` since original became `'reversed'`.
    const reversalReconStatus =
      Number(original.is_legacy_seed) === 1 || original.reconciliation_status === 'seed_baseline'
        ? 'verified'
        : 'reversal_pair';

    await conn.query(
      `INSERT INTO payment_transactions (
        txn_id, idempotency_key, source_type, student_id, client_id, qr_campaign_id,
        entry_type, amount_paise, method, status, payment_date, payer_name,
        reference_no, notes, reverses_txn_id,
        recorded_by_uid, recorded_by_member_id, recorded_by_name, recorded_by_email,
        is_legacy_seed, reconciliation_status
      ) VALUES (?, ?, ?, ?, ?, ?, 'refund', ?, ?, 'confirmed', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [
        reversalTxnId,
        `rev-of-${cleanTxnId}`,
        original.source_type,
        original.student_id || null,
        original.client_id || null,
        original.qr_campaign_id || null,
        Number(original.amount_paise || 0),
        original.method || 'Reversal',
        normalizeIstDateInput(payload.reversalDate, true),
        original.payer_name || '',
        cleanTxnId,
        `Reversal of ${cleanTxnId}: ${reason}`,
        cleanTxnId,
        String(actor?.uid || ''),
        actor?.memberId || null,
        String(actor?.name || actor?.email || ''),
        String(actor?.email || ''),
        reversalReconStatus,
      ]
    );

    let updatedStudent = null;
    if (original.source_type === 'internship_fee' && original.student_id) {
      const [stuRows] = await conn.query(
        `SELECT * FROM students WHERE student_id = ? FOR UPDATE`,
        [original.student_id]
      );
      if (stuRows.length) {
        await recomputeStudentLedgerState(conn, stuRows[0]);
        const [reloaded] = await conn.query(
          `SELECT * FROM students WHERE student_id = ? LIMIT 1`,
          [original.student_id]
        );
        updatedStudent = mapStudentFinanceRow(reloaded[0]);
      }
    } else if (original.source_type === 'client_service' && original.client_id) {
      await conn.query(
        `UPDATE clients
         SET received_amount_paise = GREATEST(0, received_amount_paise - ?)
         WHERE client_id = ?`,
        [Number(original.amount_paise || 0), original.client_id]
      );
    }

    const [revRows] = await conn.query(
      `SELECT * FROM payment_transactions WHERE txn_id = ? LIMIT 1`,
      [reversalTxnId]
    );

    await appendAuditLog(conn, {
      entityType: 'payment_transaction',
      entityId: cleanTxnId,
      action: 'PAYMENT_REVERSED',
      actor,
      before: { status: original.status, amountPaise: Number(original.amount_paise || 0) },
      after: { status: 'reversed', reversalTxnId },
      reason,
      ipAddress,
    });

    return {
      reversedTxnId: cleanTxnId,
      reversalTransaction: mapTransactionRow(revRows[0]),
      student: updatedStudent,
    };
  });
}

async function listRevenueEntries(pool, filters = {}) {
  const where = [];
  const params = [];

  if (filters.sourceType) {
    where.push('source_type = ?');
    params.push(String(filters.sourceType));
  }
  if (filters.status) {
    where.push('status = ?');
    params.push(String(filters.status));
  }
  if (filters.studentId) {
    where.push('student_id = ?');
    params.push(String(filters.studentId));
  }
  if (filters.clientId) {
    where.push('client_id = ?');
    params.push(String(filters.clientId));
  }
  if (filters.dateFrom) {
    where.push('payment_date >= ?');
    params.push(normalizeIstDateInput(filters.dateFrom, false));
  }
  if (filters.dateTo) {
    where.push('payment_date <= ?');
    params.push(normalizeIstDateInput(filters.dateTo, false));
  }
  if (!filters.includeReversalPairs) {
    where.push("reconciliation_status != 'reversal_pair'");
  }

  const sql = `
    SELECT * FROM payment_transactions
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY payment_date DESC, id DESC
  `;
  const [rows] = await pool.query(sql, params);
  return rows.map(mapTransactionRow);
}

async function recordServiceRevenue(pool, payload, actor, ipAddress = '') {
  const sourceType = String(payload.sourceType || 'client_service').trim();
  if (!['client_service', 'other'].includes(sourceType)) {
    throw new FinanceError(
      'Student internship revenue is automatically sourced from student payments. Only client_service or other non-internship revenue may be recorded here.',
      400,
      'PREVENT_DUPLICATE_INTERNSHIP_REVENUE'
    );
  }

  const amountPaise =
    payload.amountPaise !== undefined && payload.amountPaise !== null
      ? Number.isInteger(Number(payload.amountPaise)) && Number(payload.amountPaise) > 0
        ? Number(payload.amountPaise)
        : null
      : parseStrictPositivePaise(payload.amountInr !== undefined ? payload.amountInr : payload.amount);

  if (!amountPaise || amountPaise <= 0) {
    throw new FinanceError('Revenue amount must be positive.', 400, 'INVALID_REVENUE_AMOUNT');
  }

  const clientId = payload.clientId ? String(payload.clientId).trim() : null;
  const payerName = String(payload.payerName || payload.clientName || '').trim();
  if (!payerName && !clientId) {
    throw new FinanceError('payerName or clientId is required.', 400, 'VALIDATION_ERROR');
  }

  const paymentDate = normalizeIstDateInput(payload.paymentDate || payload.date, true);
  const method = String(payload.method || 'Bank Transfer').trim();
  const status = ['confirmed', 'pending'].includes(payload.status) ? payload.status : 'confirmed';
  const referenceNo = payload.referenceNo ? String(payload.referenceNo).trim() : null;
  const notes = payload.notes ? String(payload.notes).trim() : null;
  const proofUrl = payload.proofUrl ? String(payload.proofUrl).trim() : null;
  const rawIdemp = String(payload.idempotencyKey || '').trim();
  const idempotencyKey = rawIdemp || `rev-auto-${crypto.randomUUID()}`;

  return withTransaction(pool, async (conn) => {
    if (rawIdemp) {
      const [existing] = await conn.query(
        `SELECT * FROM payment_transactions WHERE idempotency_key = ? LIMIT 1`,
        [rawIdemp]
      );
      if (existing.length) {
        return { idempotentReplay: true, transaction: mapTransactionRow(existing[0]) };
      }
    }

    let resolvedPayerName = payerName;
    if (clientId) {
      const [cliRows] = await conn.query(
        `SELECT * FROM clients WHERE client_id = ? FOR UPDATE`,
        [clientId]
      );
      if (!cliRows.length) {
        throw new FinanceError('Referenced client account not found.', 404, 'CLIENT_NOT_FOUND');
      }
      resolvedPayerName = resolvedPayerName || cliRows[0].name;
      if (status === 'confirmed') {
        await conn.query(
          `UPDATE clients SET received_amount_paise = received_amount_paise + ? WHERE client_id = ?`,
          [amountPaise, clientId]
        );
      }
    }

    const txnId = `REVTXN-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    await conn.query(
      `INSERT INTO payment_transactions (
        txn_id, idempotency_key, source_type, client_id, entry_type,
        amount_paise, method, status, payment_date, payer_name,
        reference_no, notes, proof_url,
        recorded_by_uid, recorded_by_member_id, recorded_by_name, recorded_by_email,
        is_legacy_seed, reconciliation_status
      ) VALUES (?, ?, ?, ?, 'payment', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'verified')`,
      [
        txnId,
        idempotencyKey,
        sourceType,
        clientId,
        amountPaise,
        method,
        status,
        paymentDate,
        resolvedPayerName,
        referenceNo,
        notes,
        proofUrl,
        String(actor?.uid || ''),
        actor?.memberId || null,
        String(actor?.name || actor?.email || ''),
        String(actor?.email || ''),
      ]
    );

    const [created] = await conn.query(
      `SELECT * FROM payment_transactions WHERE txn_id = ? LIMIT 1`,
      [txnId]
    );

    await appendAuditLog(conn, {
      entityType: 'service_revenue',
      entityId: txnId,
      action: 'SERVICE_REVENUE_RECORDED',
      actor,
      before: null,
      after: { txnId, sourceType, clientId, amountPaise, status },
      reason: notes || `Service revenue from ${resolvedPayerName}`,
      ipAddress,
    });

    return { idempotentReplay: false, transaction: mapTransactionRow(created[0]) };
  });
}

async function listExpenses(pool, filters = {}) {
  const where = ['deleted_at IS NULL'];
  const params = [];

  if (filters.status) {
    where.push('status = ?');
    params.push(String(filters.status));
  }
  if (filters.category) {
    where.push('category = ?');
    params.push(normalizeExpenseCategory(filters.category));
  }
  if (filters.spentByMemberId) {
    if (String(filters.spentByMemberId) === 'DIRECT_COMPANY') {
      where.push("(spent_by_member_id IS NULL OR spent_by_member_id = '' OR spent_by_member_id = 'DIRECT_COMPANY')");
    } else {
      where.push('spent_by_member_id = ?');
      params.push(String(filters.spentByMemberId));
    }
  }
  if (filters.spentByEmail && !filters.spentByMemberId) {
    where.push('LOWER(spent_by_email) = LOWER(?)');
    params.push(String(filters.spentByEmail).trim());
  }
  if (filters.fundingSource) {
    where.push('funding_source = ?');
    params.push(String(filters.fundingSource));
  }
  if (filters.dateFrom) {
    where.push('expense_date >= ?');
    params.push(normalizeIstDateInput(filters.dateFrom, false));
  }
  if (filters.dateTo) {
    where.push('expense_date <= ?');
    params.push(normalizeIstDateInput(filters.dateTo, false));
  }
  if (filters.search) {
    const q = `%${String(filters.search).trim().toLowerCase()}%`;
    where.push(
      '(LOWER(title) LIKE ? OR LOWER(description) LIKE ? OR LOWER(COALESCE(vendor, "")) LIKE ? OR LOWER(category) LIKE ?)'
    );
    params.push(q, q, q, q);
  }

  const sql = `
    SELECT * FROM company_expenses
    WHERE ${where.join(' AND ')}
    ORDER BY expense_date DESC, id DESC
  `;
  const [rows] = await pool.query(sql, params);
  return rows.map(mapExpenseRow);
}

async function createExpense(pool, payload, actor, ipAddress = '') {
  const rawDescription = String(payload.description || payload.reason || '').trim();
  const rawTitle = String(payload.title || '').trim();
  const description = rawDescription || rawTitle;
  if (!description || !description.trim()) {
    throw new FinanceError('Expense reason is required and cannot be blank.', 400, 'VALIDATION_ERROR');
  }
  const category = normalizeExpenseCategory(payload.category || 'Other Company Expenses');
  const title = rawTitle || description.slice(0, 120) || category;

  const amountPaise =
    payload.amountPaise !== undefined && payload.amountPaise !== null
      ? Number.isInteger(Number(payload.amountPaise)) && Number(payload.amountPaise) > 0
        ? Number(payload.amountPaise)
        : null
      : parseStrictPositivePaise(payload.amount !== undefined ? payload.amount : payload.amountInr);

  if (!amountPaise || amountPaise <= 0) {
    throw new FinanceError('Expense amount must be greater than zero.', 400, 'INVALID_EXPENSE_AMOUNT');
  }

  const expenseDate = normalizeIstDateInput(payload.date || payload.expenseDate, true);
  const fundingSource = ['company_account', 'member_personal'].includes(payload.fundingSource)
    ? payload.fundingSource
    : 'company_account';
  const reimbursementStatus =
    fundingSource === 'member_personal'
      ? ['pending', 'reimbursed'].includes(payload.reimbursementStatus)
        ? payload.reimbursementStatus
        : 'pending'
      : 'not_applicable';

  const isAdmin = String(actor?.role || '').toLowerCase() === 'admin' || actor?.financeRole === 'admin';
  const initialStatus =
    isAdmin && payload.autoApprove === true ? 'approved' : 'pending_review';

  // Enforce strict server-side member attribution: non-admins can NEVER spoof another member
  let spentByMemberId = actor?.memberId || null;
  let spentByName = String(actor?.name || actor?.email || '').trim();
  let spentByEmail = String(actor?.email || '').trim();

  const requestedMemberId = payload.spentByMemberId ? String(payload.spentByMemberId).trim() : '';
  const requestedEmail = payload.spentByEmail ? String(payload.spentByEmail).trim().toLowerCase() : '';
  const actorEmailLower = String(actor?.email || '').trim().toLowerCase();

  if (!isAdmin) {
    if (
      (requestedMemberId && requestedMemberId !== String(actor?.memberId || '')) ||
      (requestedEmail && requestedEmail !== actorEmailLower)
    ) {
      throw new FinanceError(
        'Members cannot record expenses attributed to another company member.',
        403,
        'MEMBER_IMPERSONATION_FORBIDDEN'
      );
    }
  } else if (requestedMemberId === 'DIRECT_COMPANY') {
    spentByMemberId = 'DIRECT_COMPANY';
    spentByName = 'Direct Company Expense';
    spentByEmail = '';
  } else if (requestedMemberId && requestedMemberId !== String(actor?.memberId || '')) {
    const [targetStaff] = await pool.query(
      `SELECT emp_id, name, email FROM staff WHERE emp_id = ? LIMIT 1`,
      [requestedMemberId]
    );
    if (Array.isArray(targetStaff) && targetStaff.length > 0) {
      spentByMemberId = targetStaff[0].emp_id;
      spentByName = String(targetStaff[0].name || targetStaff[0].email || '').trim();
      spentByEmail = String(targetStaff[0].email || '').trim();
    } else {
      spentByMemberId = requestedMemberId;
      spentByName = String(payload.spentByName || requestedMemberId).trim();
      spentByEmail = String(payload.spentByEmail || '').trim();
    }
  }

  const rawIdemp = String(payload.idempotencyKey || '').trim();
  const idempotencyKey = rawIdemp || `exp-auto-${crypto.randomUUID()}`;
  const expenseId =
    payload.id && String(payload.id).trim()
      ? String(payload.id).trim()
      : `EXP-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  return withTransaction(pool, async (conn) => {
    if (rawIdemp) {
      const [existing] = await conn.query(
        `SELECT * FROM company_expenses WHERE idempotency_key = ? LIMIT 1`,
        [rawIdemp]
      );
      if (existing.length) {
        const prev = existing[0];
        if (
          Number(prev.amount_paise) !== amountPaise ||
          String(prev.expense_date) !== expenseDate
        ) {
          throw new FinanceError(
            'Idempotency key was already used for a different expense payload.',
            409,
            'IDEMPOTENCY_KEY_CONFLICT'
          );
        }
        return { idempotentReplay: true, expense: mapExpenseRow(prev) };
      }
    }

    await conn.query(
      `INSERT INTO company_expenses (
        expense_id, idempotency_key, title, category, description, expense_date,
        amount_paise, status, funding_source, reimbursement_status,
        spent_by_member_id, spent_by_name, spent_by_email,
        recorded_by_uid, recorded_by_member_id, recorded_by_name, recorded_by_email,
        approved_by_member_id, approved_by_email, approved_at,
        vendor, method, txn_ref, notes, proof_url, proof_name, proof_type
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        expenseId,
        idempotencyKey,
        title || description,
        category,
        description || title,
        expenseDate,
        amountPaise,
        initialStatus,
        fundingSource,
        reimbursementStatus,
        spentByMemberId,
        spentByName,
        spentByEmail,
        String(actor?.uid || ''),
        actor?.memberId || null,
        String(actor?.name || actor?.email || ''),
        String(actor?.email || ''),
        initialStatus === 'approved' ? actor?.memberId || null : null,
        initialStatus === 'approved' ? actor?.email || null : null,
        initialStatus === 'approved' ? new Date() : null,
        payload.vendor ? String(payload.vendor).trim() : null,
        payload.method ? String(payload.method).trim() : 'UPI',
        payload.txnRef ? String(payload.txnRef).trim() : null,
        payload.notes ? String(payload.notes).trim() : null,
        payload.proofUrl ? String(payload.proofUrl).trim() : null,
        payload.proofName ? String(payload.proofName).trim() : null,
        payload.proofType ? String(payload.proofType).trim() : null,
      ]
    );

    const [created] = await conn.query(
      `SELECT * FROM company_expenses WHERE expense_id = ? LIMIT 1`,
      [expenseId]
    );

    await appendAuditLog(conn, {
      entityType: 'company_expense',
      entityId: expenseId,
      action: 'EXPENSE_CREATED',
      actor,
      before: null,
      after: { expenseId, amountPaise, status: initialStatus, spentByMemberId },
      reason: description,
      ipAddress,
    });

    return { idempotentReplay: false, expense: mapExpenseRow(created[0]) };
  });
}

async function updateExpense(pool, expenseId, payload, actor, ipAddress = '') {
  const cleanId = String(expenseId || '').trim();
  if (!cleanId) throw new FinanceError('expenseId is required.', 400, 'VALIDATION_ERROR');

  const isAdmin = String(actor?.role || '').toLowerCase() === 'admin' || actor?.financeRole === 'admin';
  const expectedVersion =
    payload.expectedVersion !== undefined && payload.expectedVersion !== null
      ? Number(payload.expectedVersion)
      : null;

  return withTransaction(pool, async (conn) => {
    const [rows] = await conn.query(
      `SELECT * FROM company_expenses WHERE expense_id = ? AND deleted_at IS NULL FOR UPDATE`,
      [cleanId]
    );
    if (!rows.length) {
      throw new FinanceError('Expense record not found.', 404, 'EXPENSE_NOT_FOUND');
    }
    const existing = rows[0];

    if (expectedVersion !== null && Number(existing.version || 1) !== expectedVersion) {
      throw new FinanceError(
        'Expense was modified concurrently by another user. Refresh before saving.',
        409,
        'VERSION_CONFLICT',
        { expectedVersion, actualVersion: Number(existing.version || 1) }
      );
    }

    const isOwner =
      (actor?.email &&
        (existing.recorded_by_email.toLowerCase() === actor.email.toLowerCase() ||
          existing.spent_by_email.toLowerCase() === actor.email.toLowerCase())) ||
      (actor?.memberId &&
        (existing.recorded_by_member_id === actor.memberId ||
          existing.spent_by_member_id === actor.memberId));

    if (!isAdmin) {
      if (!isOwner) {
        throw new FinanceError('You can only edit your own expense entries.', 403, 'FORBIDDEN');
      }
      if (existing.status !== 'pending_review') {
        throw new FinanceError(
          'Approved or rejected expenses can only be edited by an administrator.',
          403,
          'LOCKED_EXPENSE'
        );
      }
    }

    let nextAmountPaise = Number(existing.amount_paise);
    if (payload.amountPaise !== undefined || payload.amount !== undefined || payload.amountInr !== undefined) {
      const parsed =
        payload.amountPaise !== undefined && payload.amountPaise !== null
          ? Number.isInteger(Number(payload.amountPaise)) && Number(payload.amountPaise) > 0
            ? Number(payload.amountPaise)
            : null
          : parseStrictPositivePaise(payload.amount !== undefined ? payload.amount : payload.amountInr);
      if (!parsed) {
        throw new FinanceError('Expense amount must be positive.', 400, 'INVALID_EXPENSE_AMOUNT');
      }
      nextAmountPaise = parsed;
    }

    const nextFunding = ['company_account', 'member_personal'].includes(payload.fundingSource)
      ? payload.fundingSource
      : existing.funding_source;
    const nextReimb =
      nextFunding === 'member_personal'
        ? ['pending', 'reimbursed'].includes(payload.reimbursementStatus)
          ? payload.reimbursementStatus
          : existing.reimbursement_status === 'not_applicable'
          ? 'pending'
          : existing.reimbursement_status
        : 'not_applicable';

  const nextTitle = payload.title !== undefined ? String(payload.title).trim() : existing.title;
  const nextCategory =
    payload.category !== undefined ? normalizeExpenseCategory(payload.category) : existing.category;
  const nextDesc =
    payload.description !== undefined || payload.reason !== undefined
      ? String(payload.description !== undefined ? payload.description : payload.reason).trim()
      : existing.description;
  if (!nextDesc || !nextDesc.trim()) {
    throw new FinanceError('Expense reason cannot be blank.', 400, 'VALIDATION_ERROR');
  }
    const nextDate =
      payload.date !== undefined || payload.expenseDate !== undefined
        ? normalizeIstDateInput(payload.date || payload.expenseDate, true)
        : existing.expense_date;

    await conn.query(
      `UPDATE company_expenses
       SET title = ?,
           category = ?,
           description = ?,
           expense_date = ?,
           amount_paise = ?,
           funding_source = ?,
           reimbursement_status = ?,
           vendor = ?,
           method = ?,
           txn_ref = ?,
           notes = ?,
           proof_url = ?,
           proof_name = ?,
           proof_type = ?,
           version = version + 1
       WHERE expense_id = ?`,
      [
        nextTitle,
        nextCategory,
        nextDesc,
        nextDate,
        nextAmountPaise,
        nextFunding,
        nextReimb,
        payload.vendor !== undefined ? String(payload.vendor || '').trim() || null : existing.vendor,
        payload.method !== undefined ? String(payload.method || 'UPI').trim() : existing.method,
        payload.txnRef !== undefined ? String(payload.txnRef || '').trim() || null : existing.txn_ref,
        payload.notes !== undefined ? String(payload.notes || '').trim() || null : existing.notes,
        payload.proofUrl !== undefined ? payload.proofUrl || null : existing.proof_url,
        payload.proofName !== undefined ? payload.proofName || null : existing.proof_name,
        payload.proofType !== undefined ? payload.proofType || null : existing.proof_type,
        cleanId,
      ]
    );

    const [updatedRows] = await conn.query(
      `SELECT * FROM company_expenses WHERE expense_id = ? LIMIT 1`,
      [cleanId]
    );

    await appendAuditLog(conn, {
      entityType: 'company_expense',
      entityId: cleanId,
      action: 'EXPENSE_UPDATED',
      actor,
      before: { amountPaise: Number(existing.amount_paise), category: existing.category },
      after: { amountPaise: nextAmountPaise, category: nextCategory },
      reason: payload.reason || 'Expense updated',
      ipAddress,
    });

    return mapExpenseRow(updatedRows[0]);
  });
}

async function reviewExpense(pool, expenseId, payload, actor, ipAddress = '') {
  const cleanId = String(expenseId || '').trim();
  const nextStatus = payload.status;
  if (!['approved', 'rejected', 'pending_review'].includes(nextStatus)) {
    throw new FinanceError('Invalid review status.', 400, 'INVALID_STATUS');
  }
  if (nextStatus === 'rejected' && !String(payload.rejectionReason || payload.reason || '').trim()) {
    throw new FinanceError('Rejection reason is required.', 400, 'REASON_REQUIRED');
  }

  return withTransaction(pool, async (conn) => {
    const [rows] = await conn.query(
      `SELECT * FROM company_expenses WHERE expense_id = ? AND deleted_at IS NULL FOR UPDATE`,
      [cleanId]
    );
    if (!rows.length) {
      throw new FinanceError('Expense record not found.', 404, 'EXPENSE_NOT_FOUND');
    }
    const existing = rows[0];
    if (
      payload.expectedVersion !== undefined &&
      payload.expectedVersion !== null &&
      Number(existing.version || 1) !== Number(payload.expectedVersion)
    ) {
      throw new FinanceError('Expense version conflict. Refresh first.', 409, 'VERSION_CONFLICT');
    }

    const nextReimb =
      payload.reimbursementStatus &&
      existing.funding_source === 'member_personal' &&
      ['pending', 'reimbursed'].includes(payload.reimbursementStatus)
        ? payload.reimbursementStatus
        : existing.reimbursement_status;

    await conn.query(
      `UPDATE company_expenses
       SET status = ?,
           reimbursement_status = ?,
           approved_by_member_id = ?,
           approved_by_email = ?,
           approved_at = ?,
           rejection_reason = ?,
           version = version + 1
       WHERE expense_id = ?`,
      [
        nextStatus,
        nextReimb,
        nextStatus === 'approved' ? actor?.memberId || null : null,
        nextStatus === 'approved' ? actor?.email || null : null,
        nextStatus === 'approved' ? new Date() : null,
        nextStatus === 'rejected'
          ? String(payload.rejectionReason || payload.reason || '').trim()
          : null,
        cleanId,
      ]
    );

    const [updatedRows] = await conn.query(
      `SELECT * FROM company_expenses WHERE expense_id = ? LIMIT 1`,
      [cleanId]
    );

    await appendAuditLog(conn, {
      entityType: 'company_expense',
      entityId: cleanId,
      action: `EXPENSE_${nextStatus.toUpperCase()}`,
      actor,
      before: { status: existing.status },
      after: { status: nextStatus, reimbursementStatus: nextReimb },
      reason: payload.rejectionReason || payload.reason || `Expense marked ${nextStatus}`,
      ipAddress,
    });

    return mapExpenseRow(updatedRows[0]);
  });
}

async function softDeleteExpense(
  pool,
  expenseId,
  actor,
  reasonOrOptions = 'Deleted by user',
  ipAddress = ''
) {
  const cleanId = String(expenseId || '').trim();
  const isAdmin = String(actor?.role || '').toLowerCase() === 'admin' || actor?.financeRole === 'admin';
  const reason =
    typeof reasonOrOptions === 'object' && reasonOrOptions !== null
      ? String(reasonOrOptions.reason || 'Deleted by user').trim()
      : String(reasonOrOptions || 'Deleted by user').trim();
  const expectedVersionRaw =
    typeof reasonOrOptions === 'object' &&
    reasonOrOptions !== null &&
    reasonOrOptions.expectedVersion !== undefined &&
    reasonOrOptions.expectedVersion !== null &&
    String(reasonOrOptions.expectedVersion).trim() !== ''
      ? Number(reasonOrOptions.expectedVersion)
      : null;

  return withTransaction(pool, async (conn) => {
    const [rows] = await conn.query(
      `SELECT * FROM company_expenses WHERE expense_id = ? AND deleted_at IS NULL FOR UPDATE`,
      [cleanId]
    );
    if (!rows.length) {
      throw new FinanceError('Expense record not found.', 404, 'EXPENSE_NOT_FOUND');
    }
    const existing = rows[0];
    if (
      expectedVersionRaw !== null &&
      Number.isInteger(expectedVersionRaw) &&
      Number(existing.version || 1) !== expectedVersionRaw
    ) {
      throw new FinanceError(
        'This expense was updated by another user. Refresh before deleting.',
        409,
        'VERSION_CONFLICT',
        { currentVersion: Number(existing.version || 1) }
      );
    }
    const isOwner =
      (actor?.email &&
        (existing.recorded_by_email.toLowerCase() === actor.email.toLowerCase() ||
          existing.spent_by_email.toLowerCase() === actor.email.toLowerCase())) ||
      (actor?.memberId &&
        (existing.recorded_by_member_id === actor.memberId ||
          existing.spent_by_member_id === actor.memberId));

    if (!isAdmin && (!isOwner || existing.status !== 'pending_review')) {
      throw new FinanceError('Insufficient privileges to delete this expense.', 403, 'FORBIDDEN');
    }

    await conn.query(
      `UPDATE company_expenses SET deleted_at = ?, version = version + 1 WHERE expense_id = ?`,
      [new Date(), cleanId]
    );

    await appendAuditLog(conn, {
      entityType: 'company_expense',
      entityId: cleanId,
      action: 'EXPENSE_SOFT_DELETED',
      actor,
      before: { status: existing.status, amountPaise: Number(existing.amount_paise) },
      after: { deleted: true },
      reason,
      ipAddress,
    });

    return { deleted: true, expenseId: cleanId };
  });
}

async function getMemberExpenseSummary(pool, filters = {}) {
  const bounds = filters.period
    ? getIstPeriodBounds(filters.period, filters.dateFrom, filters.dateTo)
    : filters.dateFrom || filters.dateTo
    ? {
        start: normalizeIstDateInput(filters.dateFrom, false) || '2020-01-01',
        end: normalizeIstDateInput(filters.dateTo, false) || formatIstDate(),
      }
    : null;

  const where = ['deleted_at IS NULL'];
  const params = [];
  if (bounds) {
    where.push('expense_date >= ? AND expense_date <= ?');
    params.push(bounds.start, bounds.end);
  }

  const [rows] = await pool.query(
    `SELECT
       COALESCE(NULLIF(spent_by_member_id, ''), 'DIRECT_COMPANY') AS member_id,
       MAX(spent_by_name) AS member_name,
       MAX(spent_by_email) AS member_email,
       COUNT(*) AS total_count,
       SUM(CASE WHEN status = 'approved' THEN amount_paise ELSE 0 END) AS approved_paise,
       SUM(CASE WHEN status = 'pending_review' THEN amount_paise ELSE 0 END) AS pending_paise,
       SUM(CASE WHEN status = 'rejected' THEN amount_paise ELSE 0 END) AS rejected_paise,
       SUM(CASE WHEN status != 'rejected' THEN amount_paise ELSE 0 END) AS recorded_paise,
       SUM(CASE WHEN status != 'rejected' AND funding_source = 'company_account' THEN amount_paise ELSE 0 END) AS company_account_paise,
       SUM(CASE WHEN status != 'rejected' AND funding_source = 'member_personal' AND reimbursement_status = 'pending' THEN amount_paise ELSE 0 END) AS pending_reimbursement_paise,
       SUM(CASE WHEN status != 'rejected' AND funding_source = 'member_personal' AND reimbursement_status = 'reimbursed' THEN amount_paise ELSE 0 END) AS reimbursed_paise
     FROM company_expenses
     WHERE ${where.join(' AND ')}
     GROUP BY COALESCE(NULLIF(spent_by_member_id, ''), 'DIRECT_COMPANY')
     ORDER BY recorded_paise DESC, approved_paise DESC`,
    params
  );

  return rows.map((r) => ({
    memberId: r.member_id,
    memberName:
      r.member_id === 'DIRECT_COMPANY'
        ? 'Direct Company Expense'
        : r.member_name || r.member_email || r.member_id,
    memberEmail: r.member_email || '',
    totalCount: Number(r.total_count || 0),
    recordedPaise: Number(r.recorded_paise || 0),
    approvedPaise: Number(r.approved_paise || 0),
    pendingPaise: Number(r.pending_paise || 0),
    rejectedPaise: Number(r.rejected_paise || 0),
    companyAccountPaise: Number(r.company_account_paise || 0),
    pendingReimbursementPaise: Number(r.pending_reimbursement_paise || 0),
    reimbursedPaise: Number(r.reimbursed_paise || 0),
  }));
}

async function listFinanceMembers(pool) {
  try {
    const [rows] = await pool.query(
      `SELECT emp_id, name, email, role, department, status, is_active, finance_role
       FROM staff
       ORDER BY name ASC`
    );
    return Array.isArray(rows)
      ? rows.map((s) => ({
          memberId: s.emp_id,
          name: s.name,
          email: s.email,
          role: s.role,
          department: s.department,
          isActive: Boolean(s.is_active) && !['inactive', 'disabled', 'suspended', 'removed'].includes(String(s.status || '').toLowerCase()),
          financeRole: s.finance_role || 'member',
        }))
      : [];
  } catch {
    return [];
  }
}

async function getExpenseHistory(pool, expenseId) {
  const cleanId = String(expenseId || '').trim();
  const [rows] = await pool.query(
    `SELECT * FROM company_expenses WHERE expense_id = ? AND deleted_at IS NULL LIMIT 1`,
    [cleanId]
  );
  if (!rows.length) {
    throw new FinanceError('Expense record not found.', 404, 'EXPENSE_NOT_FOUND');
  }
  let logs = [];
  try {
    const [auditRows] = await pool.query(
      `SELECT id, action, actor_member_id, actor_email, actor_name, before_json, after_json, reason, created_at
       FROM finance_audit_logs
       WHERE entity_type = 'company_expense' AND entity_id = ?
       ORDER BY created_at DESC, id DESC`,
      [cleanId]
    );
    logs = Array.isArray(auditRows)
      ? auditRows.map((l) => {
          const safeParse = (s) => {
            if (!s) return null;
            try { return JSON.parse(s); } catch { return null; }
          };
          return {
            id: Number(l.id),
            action: l.action,
            actorMemberId: l.actor_member_id || null,
            actorEmail: l.actor_email || '',
            actorName: l.actor_name || l.actor_email || 'System',
            before: safeParse(l.before_json),
            after: safeParse(l.after_json),
            reason: l.reason || '',
            createdAt: l.created_at,
          };
        })
      : [];
  } catch {
    logs = [];
  }
  return {
    expense: mapExpenseRow(rows[0]),
    history: logs,
  };
}

async function getRecentFinanceActivity(pool, filters = {}) {
  const limit = Math.min(Math.max(Number(filters.limit || 25), 1), 100);
  const period = filters.period || null;
  const bounds = period ? getIstPeriodBounds(period, filters.dateFrom, filters.dateTo) : null;

  const payWhere = ["reconciliation_status = 'verified'"];
  const payParams = [];
  if (bounds) {
    payWhere.push('payment_date >= ? AND payment_date <= ?');
    payParams.push(bounds.start, bounds.end);
  }

  const expWhere = ['deleted_at IS NULL'];
  const expParams = [];
  if (bounds) {
    expWhere.push('expense_date >= ? AND expense_date <= ?');
    expParams.push(bounds.start, bounds.end);
  }

  const [payRows] = await pool.query(
    `SELECT txn_id, source_type, student_id, payer_name, amount_paise, entry_type, status,
            method, payment_date, recorded_by_name, recorded_by_email, created_at
     FROM payment_transactions
     WHERE ${payWhere.join(' AND ')}
     ORDER BY created_at DESC, id DESC
     LIMIT ?`,
    [...payParams, limit]
  );

  const [expRows] = await pool.query(
    `SELECT expense_id, title, category, description, amount_paise, status, funding_source,
            reimbursement_status, expense_date, spent_by_name, spent_by_email,
            recorded_by_name, approved_by_email, approved_at, created_at, updated_at
     FROM company_expenses
     WHERE ${expWhere.join(' AND ')}
     ORDER BY updated_at DESC, id DESC
     LIMIT ?`,
    [...expParams, limit]
  );

  let feeRows = [];
  try {
    const [fRows] = await pool.query(
      `SELECT id, student_id, previous_fee_paise, updated_fee_paise, reason,
              changed_by_name, changed_by_email, created_at
       FROM student_fee_history
       ORDER BY created_at DESC, id DESC
       LIMIT ?`,
      [limit]
    );
    feeRows = Array.isArray(fRows) ? fRows : [];
  } catch {
    feeRows = [];
  }

  const events = [];
  for (const r of payRows) {
    const isReversal = r.entry_type === 'refund' || r.status === 'reversed';
    events.push({
      id: `pay-${r.txn_id}`,
      kind: isReversal ? 'payment_reversed' : r.source_type === 'internship_fee' ? 'student_payment' : 'service_revenue',
      title: isReversal
        ? `Payment reversal (${r.payer_name || 'Student'})`
        : r.source_type === 'internship_fee'
        ? `Student payment · ${r.payer_name || r.student_id}`
        : `Service revenue · ${r.payer_name || 'Client'}`,
      subtitle: `${r.method || 'UPI'} · Recorded by ${r.recorded_by_name || r.recorded_by_email || 'Team'}`,
      amountPaise: Number(r.amount_paise || 0),
      businessDate: r.payment_date,
      status: r.status,
      actorName: r.recorded_by_name || r.recorded_by_email || '',
      entityId: r.student_id || r.txn_id,
      occurredAt: r.created_at || r.payment_date,
    });
  }

  for (const e of expRows) {
    events.push({
      id: `exp-${e.expense_id}`,
      kind: e.status === 'approved' ? 'expense_approved' : e.status === 'rejected' ? 'expense_rejected' : 'expense_recorded',
      title: `${e.category} · ${e.description || e.title}`,
      subtitle: `Spent by ${e.spent_by_name || e.spent_by_email || 'Member'}`,
      amountPaise: Number(e.amount_paise || 0),
      businessDate: e.expense_date,
      status: e.status,
      actorName: e.spent_by_name || e.recorded_by_name || '',
      entityId: e.expense_id,
      occurredAt: e.updated_at || e.created_at || e.expense_date,
    });
  }

  for (const f of feeRows) {
    events.push({
      id: `fee-${f.id}`,
      kind: 'fee_modified',
      title: `Assigned fee updated (${f.student_id})`,
      subtitle: f.reason || 'Fee adjustment',
      amountPaise: Number(f.updated_fee_paise || 0),
      businessDate: String(f.created_at || '').slice(0, 10) || formatIstDate(),
      status: 'updated',
      actorName: f.changed_by_name || f.changed_by_email || '',
      entityId: f.student_id,
      occurredAt: f.created_at,
    });
  }

  events.sort((a, b) => new Date(b.occurredAt || b.businessDate).getTime() - new Date(a.occurredAt || a.businessDate).getTime());
  return events.slice(0, limit);
}

async function getFinancialSummary(pool, filters = {}) {
  const period = filters.period || 'this_month';
  const bounds = getIstPeriodBounds(period, filters.dateFrom, filters.dateTo);

  const [studentTotals] = await pool.query(
    `SELECT
       COUNT(*) AS total_students,
       SUM(CASE WHEN assigned_fee_paise IS NULL AND fee_waived = 0 THEN 1 ELSE 0 END) AS fee_not_set_count,
       SUM(CASE WHEN fee_waived = 1 THEN 1 ELSE 0 END) AS waived_count,
       SUM(CASE WHEN fee_waived = 0 THEN COALESCE(assigned_fee_paise, 0) ELSE 0 END) AS expected_paise,
       SUM(paid_amount_paise) AS collected_total_paise,
       SUM(legacy_opening_paid_paise) AS legacy_opening_paise,
       SUM(CASE WHEN fee_waived = 0 AND assigned_fee_paise IS NOT NULL THEN GREATEST(0, assigned_fee_paise - paid_amount_paise) ELSE 0 END) AS outstanding_paise
     FROM students`
  );

  const [txnAgg] = await pool.query(
    `SELECT
       SUM(CASE WHEN source_type = 'internship_fee' AND status = 'confirmed' AND reconciliation_status = 'verified' AND payment_date >= ? AND payment_date <= ?
           THEN CASE WHEN entry_type = 'refund' THEN -amount_paise ELSE amount_paise END ELSE 0 END) AS period_internship_verified_paise,
       SUM(CASE WHEN source_type IN ('client_service', 'other') AND status = 'confirmed' AND reconciliation_status = 'verified' AND payment_date >= ? AND payment_date <= ?
           THEN CASE WHEN entry_type = 'refund' THEN -amount_paise ELSE amount_paise END ELSE 0 END) AS period_service_verified_paise,
       SUM(CASE WHEN source_type = 'client_service' AND status = 'confirmed' AND reconciliation_status = 'verified' AND payment_date >= ? AND payment_date <= ?
           THEN CASE WHEN entry_type = 'refund' THEN -amount_paise ELSE amount_paise END ELSE 0 END) AS period_client_service_paise,
       SUM(CASE WHEN source_type = 'other' AND status = 'confirmed' AND reconciliation_status = 'verified' AND payment_date >= ? AND payment_date <= ?
           THEN CASE WHEN entry_type = 'refund' THEN -amount_paise ELSE amount_paise END ELSE 0 END) AS period_other_revenue_paise,
       SUM(CASE WHEN source_type IN ('client_service', 'other') AND status = 'confirmed' AND reconciliation_status = 'verified'
           THEN CASE WHEN entry_type = 'refund' THEN -amount_paise ELSE amount_paise END ELSE 0 END) AS all_time_service_verified_paise,
       SUM(CASE WHEN source_type = 'client_service' AND status = 'confirmed' AND reconciliation_status = 'verified'
           THEN CASE WHEN entry_type = 'refund' THEN -amount_paise ELSE amount_paise END ELSE 0 END) AS all_time_client_service_paise,
       SUM(CASE WHEN source_type = 'other' AND status = 'confirmed' AND reconciliation_status = 'verified'
           THEN CASE WHEN entry_type = 'refund' THEN -amount_paise ELSE amount_paise END ELSE 0 END) AS all_time_other_revenue_paise,
       SUM(CASE WHEN status = 'pending' THEN amount_paise ELSE 0 END) AS pending_txns_paise
     FROM payment_transactions`,
    [bounds.start, bounds.end, bounds.start, bounds.end, bounds.start, bounds.end, bounds.start, bounds.end]
  );

  const [expAgg] = await pool.query(
    `SELECT
       SUM(CASE WHEN status = 'approved' AND expense_date >= ? AND expense_date <= ? THEN amount_paise ELSE 0 END) AS period_approved_paise,
       SUM(CASE WHEN status = 'pending_review' AND expense_date >= ? AND expense_date <= ? THEN amount_paise ELSE 0 END) AS period_pending_paise,
       SUM(CASE WHEN status = 'rejected' AND expense_date >= ? AND expense_date <= ? THEN amount_paise ELSE 0 END) AS period_rejected_paise,
       SUM(CASE WHEN status != 'rejected' AND expense_date >= ? AND expense_date <= ? THEN amount_paise ELSE 0 END) AS period_all_recorded_paise,
       SUM(CASE WHEN status = 'approved' THEN amount_paise ELSE 0 END) AS all_time_approved_paise,
       SUM(CASE WHEN status = 'pending_review' THEN amount_paise ELSE 0 END) AS all_time_pending_paise,
       SUM(CASE WHEN status = 'rejected' THEN amount_paise ELSE 0 END) AS all_time_rejected_paise,
       SUM(CASE WHEN status != 'rejected' THEN amount_paise ELSE 0 END) AS all_time_recorded_paise,
       SUM(CASE WHEN status != 'rejected' AND funding_source = 'member_personal' AND reimbursement_status = 'pending' THEN amount_paise ELSE 0 END) AS pending_reimbursements_paise
     FROM company_expenses
     WHERE deleted_at IS NULL`,
    [bounds.start, bounds.end, bounds.start, bounds.end, bounds.start, bounds.end, bounds.start, bounds.end]
  );

  const st = studentTotals[0] || {};
  const tx = txnAgg[0] || {};
  const ex = expAgg[0] || {};

  const internshipExpectedPaise = Number(st.expected_paise || 0);
  const internshipCollectedAllTimePaise = Number(st.collected_total_paise || 0);
  const internshipOutstandingPaise = Number(st.outstanding_paise || 0);
  const serviceAllTimePaise = Number(tx.all_time_service_verified_paise || 0);
  const clientServiceAllTimePaise = Number(tx.all_time_client_service_paise || 0);
  const otherRevenueAllTimePaise = Number(tx.all_time_other_revenue_paise || 0);

  const periodInternshipPaise =
    period === 'all_time'
      ? internshipCollectedAllTimePaise
      : Number(tx.period_internship_verified_paise || 0);
  const periodServicePaise = Number(tx.period_service_verified_paise || 0);
  const periodClientServicePaise = Number(tx.period_client_service_paise || 0);
  const periodOtherRevenuePaise = Number(tx.period_other_revenue_paise || 0);
  const periodApprovedExpPaise = Number(ex.period_approved_paise || 0);
  const periodAllRecordedExpPaise = Number(ex.period_all_recorded_paise || 0);
  const allTimeApprovedExpPaise = Number(ex.all_time_approved_paise || 0);

  const combinedRevenueAllTimePaise = internshipCollectedAllTimePaise + serviceAllTimePaise;
  const periodTotalRevenuePaise = periodInternshipPaise + periodServicePaise;

  return {
    timezone: 'Asia/Kolkata',
    period,
    dateRange: bounds,
    internship: {
      totalStudents: Number(st.total_students || 0),
      feeNotSetCount: Number(st.fee_not_set_count || 0),
      waivedCount: Number(st.waived_count || 0),
      expectedTotalPaise: internshipExpectedPaise,
      collectedAllTimePaise: internshipCollectedAllTimePaise,
      legacyOpeningPaise: Number(st.legacy_opening_paise || 0),
      periodVerifiedCollectionsPaise: periodInternshipPaise,
      outstandingTotalPaise: internshipOutstandingPaise,
    },
    serviceRevenue: {
      periodVerifiedPaise: periodServicePaise,
      allTimeVerifiedPaise: serviceAllTimePaise,
      periodClientServicePaise,
      allTimeClientServicePaise: clientServiceAllTimePaise,
      periodOtherOperatingPaise: periodOtherRevenuePaise,
      allTimeOtherOperatingPaise: otherRevenueAllTimePaise,
      independentCertificatePaise: 0,
    },
    expenses: {
      periodApprovedPaise: periodApprovedExpPaise,
      periodPendingReviewPaise: Number(ex.period_pending_paise || 0),
      periodRejectedPaise: Number(ex.period_rejected_paise || 0),
      periodAllRecordedPaise: periodAllRecordedExpPaise,
      allTimeApprovedPaise: allTimeApprovedExpPaise,
      allTimePendingReviewPaise: Number(ex.all_time_pending_paise || 0),
      allTimeRejectedPaise: Number(ex.all_time_rejected_paise || 0),
      allTimeRecordedPaise: Number(ex.all_time_recorded_paise || 0),
      pendingReimbursementsPaise: Number(ex.pending_reimbursements_paise || 0),
    },
    totals: {
      periodVerifiedRevenuePaise: periodTotalRevenuePaise,
      allTimeVerifiedRevenuePaise: combinedRevenueAllTimePaise,
      pendingTransactionsPaise: Number(tx.pending_txns_paise || 0),
      periodNetAfterApprovedExpensesPaise: periodTotalRevenuePaise - periodApprovedExpPaise,
      periodNetIncludingPendingExpensesPaise: periodTotalRevenuePaise - periodAllRecordedExpPaise,
      allTimeNetAfterApprovedExpensesPaise: combinedRevenueAllTimePaise - allTimeApprovedExpPaise,
      allTimeNetIncludingPendingExpensesPaise:
        combinedRevenueAllTimePaise - Number(ex.all_time_recorded_paise || 0),
    },
  };
}

module.exports = {
  FinanceError,
  withTransaction,
  listBatches,
  listAwaitingSyncQrBatches,
  listStudentFeeLedgers,
  getStudentPaymentHistory,
  recordStudentPayment,
  updateStudentAssignedFee,
  updateBatchAssignedFee,
  reversePaymentTransaction,
  listRevenueEntries,
  recordServiceRevenue,
  listExpenses,
  createExpense,
  updateExpense,
  reviewExpense,
  softDeleteExpense,
  getMemberExpenseSummary,
  listFinanceMembers,
  getExpenseHistory,
  getRecentFinanceActivity,
  getFinancialSummary,
};
