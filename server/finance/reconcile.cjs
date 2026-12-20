const {
  parseOptionalRupeesToPaise,
  formatPaiseToInr,
  derivePaymentStatus,
} = require('./money.cjs');

/**
 * Generates an anonymized, PII-free financial reconciliation snapshot
 * comparing MySQL authoritative tables (`students`, `payment_transactions`,
 * legacy `payments`, `clients`, `company_expenses`) and optional RTDB snapshot.
 */
async function generateReconciliationSnapshot(pool, options = {}) {
  const includeRtdb = options.includeRtdb === true;
  const rtdbBaseUrl = String(
    options.rtdbBaseUrl ||
      process.env.VITE_FIREBASE_DATABASE_URL ||
      process.env.FIREBASE_DATABASE_URL ||
      'https://nitha-8f9f4-default-rtdb.firebaseio.com'
  ).replace(/\/+$/, '');

  const [studentRows] = await pool.query(
    `SELECT student_id, email, college, batch, fee_paid, fee_total, payment_status,
            assigned_fee_paise, paid_amount_paise, legacy_opening_paid_paise,
            fee_waived, fee_version, fee_backfilled
     FROM students`
  );

  const [txnRows] = await pool.query(
    `SELECT txn_id, source_type, student_id, client_id, entry_type,
            amount_paise, status, payment_date, is_legacy_seed, reconciliation_status
     FROM payment_transactions`
  );

  const [legacyPayRows] = await pool.query(
    `SELECT txn_id, amount, status, date FROM payments`
  );

  const [clientRows] = await pool.query(
    `SELECT client_id, mou_status, contract_value, quotation_amount_paise, received_amount_paise
     FROM clients`
  );

  const [expenseRows] = await pool.query(
    `SELECT expense_id, category, status, funding_source, reimbursement_status,
            amount_paise, is_legacy_seed, deleted_at
     FROM company_expenses
     WHERE deleted_at IS NULL`
  );

  let expectedPaise = 0;
  let paidPaise = 0;
  let legacyOpeningPaise = 0;
  let outstandingPaise = 0;
  let feeNotSetCount = 0;
  let waivedCount = 0;
  const byPaymentStatus = {};

  for (const s of studentRows) {
    const assigned =
      s.assigned_fee_paise !== null && s.assigned_fee_paise !== undefined
        ? Number(s.assigned_fee_paise)
        : parseOptionalRupeesToPaise(s.fee_total);
    const paid = Number(s.paid_amount_paise || 0);
    const opening = Number(s.legacy_opening_paid_paise || 0);
    const waived = Boolean(s.fee_waived);
    const derived = derivePaymentStatus({
      assignedFeePaise: assigned,
      paidAmountPaise: paid,
      feeWaived: waived,
    });
    byPaymentStatus[derived] = (byPaymentStatus[derived] || 0) + 1;

    if (waived) {
      waivedCount += 1;
    } else if (assigned === null) {
      feeNotSetCount += 1;
    } else {
      expectedPaise += assigned;
      outstandingPaise += Math.max(0, assigned - paid);
    }
    paidPaise += paid;
    legacyOpeningPaise += opening;
  }

  const txnSummaryByBucket = {};
  let verifiedNewInternshipCashPaise = 0;
  let verifiedClientServiceCashPaise = 0;
  for (const t of txnRows) {
    const key = `${t.source_type}:${t.reconciliation_status}:${t.status}`;
    if (!txnSummaryByBucket[key]) {
      txnSummaryByBucket[key] = { count: 0, amountPaise: 0 };
    }
    txnSummaryByBucket[key].count += 1;
    txnSummaryByBucket[key].amountPaise += Number(t.amount_paise || 0);

    if (t.reconciliation_status === 'verified' && t.status === 'confirmed') {
      const signed =
        t.entry_type === 'refund'
          ? -Math.abs(Number(t.amount_paise || 0))
          : Number(t.amount_paise || 0);
      if (t.source_type === 'internship_fee') {
        verifiedNewInternshipCashPaise += signed;
      } else {
        verifiedClientServiceCashPaise += signed;
      }
    }
  }

  const legacyZeroAmountCount = legacyPayRows.filter(
    (p) => (parseOptionalRupeesToPaise(p.amount) || 0) === 0
  ).length;

  let clientsContractTotalPaise = 0;
  let clientsReceivedPaise = 0;
  for (const c of clientRows) {
    const quote =
      c.quotation_amount_paise !== null && c.quotation_amount_paise !== undefined
        ? Number(c.quotation_amount_paise)
        : parseOptionalRupeesToPaise(c.contract_value) || 0;
    clientsContractTotalPaise += quote;
    clientsReceivedPaise += Number(c.received_amount_paise || 0);
  }

  let approvedExpensesPaise = 0;
  let pendingExpensesPaise = 0;
  for (const e of expenseRows) {
    if (e.status === 'approved') approvedExpensesPaise += Number(e.amount_paise || 0);
    else if (e.status === 'pending_review') pendingExpensesPaise += Number(e.amount_paise || 0);
  }

  let rtdbComparison = null;
  if (includeRtdb) {
    try {
      const res = await fetch(`${rtdbBaseUrl}/erp_live.json`, {
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const live = (await res.json()) || {};
        const rtdbStudents = Array.isArray(live.students)
          ? live.students.filter(Boolean)
          : Object.values(live.students || {});
        const rtdbPayments = Array.isArray(live.payments)
          ? live.payments.filter(Boolean)
          : Object.values(live.payments || {});

        const sqlById = new Map(studentRows.map((r) => [String(r.student_id).trim().toLowerCase(), r]));
        const sqlByEmail = new Map();
        for (const r of studentRows) {
          const em = String(r.email || '').trim().toLowerCase();
          if (em) {
            if (!sqlByEmail.has(em)) sqlByEmail.set(em, []);
            sqlByEmail.get(em).push(r);
          }
        }
        const rtdbById = new Set(
          rtdbStudents.map((r) => String(r.studentId || r.id || '').trim().toLowerCase()).filter(Boolean)
        );
        const rtdbEmails = new Set(
          rtdbStudents.map((r) => String(r.email || '').trim().toLowerCase()).filter(Boolean)
        );
        let onlyInSql = 0;
        let onlyInRtdb = 0;
        let overlap = 0;
        let feeMismatchCount = 0;

        for (const s of studentRows) {
          const sid = String(s.student_id || '').trim().toLowerCase();
          const em = String(s.email || '').trim().toLowerCase();
          if (!rtdbById.has(sid) && (!em || !rtdbEmails.has(em))) onlyInSql += 1;
        }
        for (const r of rtdbStudents) {
          const id = String(r.studentId || r.id || '').trim().toLowerCase();
          const em = String(r.email || '').trim().toLowerCase();
          const emailHits = em ? sqlByEmail.get(em) || [] : [];
          const sqlMatch = sqlById.get(id) || (emailHits.length === 1 ? emailHits[0] : null);
          if (!sqlMatch) {
            onlyInRtdb += 1;
            continue;
          }
          overlap += 1;
          const rtdbPaid =
            r.paidAmountPaise !== undefined && r.paidAmountPaise !== null
              ? Number(r.paidAmountPaise)
              : parseOptionalRupeesToPaise(r.feePaid) || 0;
          const rtdbAssigned =
            r.assignedFeePaise !== undefined
              ? r.assignedFeePaise
              : parseOptionalRupeesToPaise(r.feeTotal);
          const sqlAssigned =
            sqlMatch.assigned_fee_paise !== null && sqlMatch.assigned_fee_paise !== undefined
              ? Number(sqlMatch.assigned_fee_paise)
              : null;
          const sqlWaived = Boolean(sqlMatch.fee_waived);
          const rtdbWaived = Boolean(r.feeWaived);
          const derivedStatus = derivePaymentStatus({
            assignedFeePaise: sqlAssigned,
            paidAmountPaise: Number(sqlMatch.paid_amount_paise || 0),
            feeWaived: sqlWaived,
          });
          if (
            Number(sqlMatch.paid_amount_paise || 0) !== rtdbPaid ||
            sqlAssigned !== rtdbAssigned ||
            sqlWaived !== rtdbWaived ||
            String(r.paymentStatus || '') !== derivedStatus
          ) {
            feeMismatchCount += 1;
          }
        }

        rtdbComparison = {
          reachable: true,
          rtdbStudentCount: rtdbStudents.length,
          rtdbPaymentCount: rtdbPayments.length,
          rtdbExpenseCount: Array.isArray(live.expenses)
            ? live.expenses.length
            : Object.keys(live.expenses || {}).length,
          rtdbRevenueCount: Array.isArray(live.revenue)
            ? live.revenue.length
            : Object.keys(live.revenue || {}).length,
          onlyInSql,
          onlyInRtdb,
          overlap,
          feeMismatchCount,
        };
      } else {
        rtdbComparison = { reachable: false, status: res.status };
      }
    } catch (err) {
      rtdbComparison = {
        reachable: false,
        error: err instanceof Error ? err.message : 'RTDB unreachable',
      };
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    students: {
      totalCount: studentRows.length,
      backfilledCount: studentRows.filter((s) => Boolean(s.fee_backfilled)).length,
      feeNotSetCount,
      waivedCount,
      expectedPaise,
      expectedFormatted: formatPaiseToInr(expectedPaise),
      paidPaise,
      paidFormatted: formatPaiseToInr(paidPaise),
      legacyOpeningPaise,
      verifiedNewCashPaise: verifiedNewInternshipCashPaise,
      outstandingPaise,
      outstandingFormatted: formatPaiseToInr(outstandingPaise),
      byPaymentStatus,
    },
    transactions: {
      totalRows: txnRows.length,
      legacyPaymentsRows: legacyPayRows.length,
      legacyZeroAmountCount,
      verifiedNewInternshipCashPaise,
      verifiedClientServiceCashPaise,
      byBucket: txnSummaryByBucket,
    },
    clients: {
      totalClients: clientRows.length,
      contractQuotationTotalPaise: clientsContractTotalPaise,
      receivedTotalPaise: clientsReceivedPaise,
    },
    expenses: {
      activeCount: expenseRows.length,
      approvedPaise: approvedExpensesPaise,
      pendingReviewPaise: pendingExpensesPaise,
    },
    rtdbComparison,
  };
}

module.exports = {
  generateReconciliationSnapshot,
};
