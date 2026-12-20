'use strict';

const {
  parseOptionalRupeesToPaise,
  formatPaiseToInr,
  derivePaymentStatus,
} = require('./money.cjs');

function getRtdbBase(options = {}) {
  const raw =
    options.rtdbBaseUrl ||
    process.env.VITE_FIREBASE_DATABASE_URL ||
    process.env.FIREBASE_DATABASE_URL ||
    'https://nitha-8f9f4-default-rtdb.firebaseio.com';
  return String(raw).replace(/\/+$/, '') + '/erp_live';
}

function isRtdbSyncDisabled(options = {}) {
  return Boolean(options.skipRtdb) || process.env.DISABLE_RTDB_SYNC === 'true';
}

/**
 * Normalizes a MySQL student row or mapped StudentFinanceLedgerDto into the
 * exact fee projection stored in Firebase RTDB (`erp_live/students/{key}`).
 */
function buildStudentFeeProjection(student) {
  if (!student) return null;
  const studentId = String(student.studentId ?? student.student_id ?? student.id ?? '').trim();
  const email = String(student.email || '').trim().toLowerCase();

  const rawAssigned =
    student.assignedFeePaise !== undefined
      ? student.assignedFeePaise
      : student.assigned_fee_paise !== undefined
      ? student.assigned_fee_paise
      : parseOptionalRupeesToPaise(student.feeTotal ?? student.fee_total);
  const assignedFeePaise =
    rawAssigned !== null && rawAssigned !== undefined ? Number(rawAssigned) : null;

  const rawPaid =
    student.paidAmountPaise !== undefined
      ? student.paidAmountPaise
      : student.paid_amount_paise !== undefined
      ? student.paid_amount_paise
      : parseOptionalRupeesToPaise(student.feePaid ?? student.fee_paid) ?? 0;
  const paidAmountPaise = Math.max(0, Number(rawPaid || 0));

  const rawOpening =
    student.legacyOpeningPaidPaise !== undefined
      ? student.legacyOpeningPaidPaise
      : student.legacy_opening_paid_paise !== undefined
      ? student.legacy_opening_paid_paise
      : 0;
  const legacyOpeningPaidPaise = Math.max(0, Number(rawOpening || 0));

  const feeWaived = Boolean(
    student.feeWaived !== undefined ? student.feeWaived : student.fee_waived
  );
  const feeVersion = Number(student.feeVersion ?? student.fee_version ?? 1);

  const feeTotal = feeWaived
    ? 'Fee Waived'
    : assignedFeePaise === null
    ? 'To Be Decided by Admin'
    : formatPaiseToInr(assignedFeePaise);
  const feePaid = formatPaiseToInr(paidAmountPaise);
  const paymentStatus = derivePaymentStatus({
    assignedFeePaise,
    paidAmountPaise,
    feeWaived,
  });

  return {
    studentId,
    email,
    patch: {
      assignedFeePaise,
      paidAmountPaise,
      legacyOpeningPaidPaise,
      feeWaived,
      feeVersion,
      feeTotal,
      feePaid,
      paymentStatus,
      feeUpdatedAt: Date.now(),
    },
  };
}

function feeProjectionMatchesRtdb(existingRtdb, patch) {
  if (!existingRtdb) return false;
  const existingAssigned =
    existingRtdb.assignedFeePaise !== undefined ? existingRtdb.assignedFeePaise : null;
  const existingPaid =
    existingRtdb.paidAmountPaise !== undefined ? existingRtdb.paidAmountPaise : undefined;
  const existingOpening =
    existingRtdb.legacyOpeningPaidPaise !== undefined
      ? existingRtdb.legacyOpeningPaidPaise
      : undefined;
  const existingWaived =
    existingRtdb.feeWaived !== undefined ? Boolean(existingRtdb.feeWaived) : undefined;
  const existingVersion =
    existingRtdb.feeVersion !== undefined ? Number(existingRtdb.feeVersion) : undefined;

  return (
    existingAssigned === patch.assignedFeePaise &&
    existingPaid === patch.paidAmountPaise &&
    existingOpening === patch.legacyOpeningPaidPaise &&
    existingWaived === patch.feeWaived &&
    existingVersion === patch.feeVersion &&
    String(existingRtdb.feeTotal || '') === patch.feeTotal &&
    String(existingRtdb.feePaid || '') === patch.feePaid &&
    String(existingRtdb.paymentStatus || '') === patch.paymentStatus
  );
}

function detectFeeConflict(existingRtdb, patch) {
  if (!existingRtdb) return null;
  const rtdbPaidRupees = parseOptionalRupeesToPaise(existingRtdb.feePaid) ?? 0;
  const rtdbPaidPaise =
    existingRtdb.paidAmountPaise !== undefined && existingRtdb.paidAmountPaise !== null
      ? Number(existingRtdb.paidAmountPaise)
      : rtdbPaidRupees;

  const rtdbTotalPaise =
    existingRtdb.assignedFeePaise !== undefined && existingRtdb.assignedFeePaise !== null
      ? Number(existingRtdb.assignedFeePaise)
      : parseOptionalRupeesToPaise(existingRtdb.feeTotal);

  if (rtdbPaidPaise > patch.paidAmountPaise) {
    return {
      reason: 'rtdb_paid_higher_than_mysql',
      mysqlPaidPaise: patch.paidAmountPaise,
      rtdbPaidPaise,
      mysqlFeeTotal: patch.feeTotal,
      rtdbFeeTotal: existingRtdb.feeTotal || null,
    };
  }
  if (
    patch.assignedFeePaise === 0 &&
    !patch.feeWaived &&
    rtdbTotalPaise !== null &&
    rtdbTotalPaise > 0
  ) {
    return {
      reason: 'mysql_zero_fee_vs_rtdb_nonzero_fee',
      mysqlAssignedFeePaise: patch.assignedFeePaise,
      rtdbAssignedFeePaise: rtdbTotalPaise,
      mysqlFeeTotal: patch.feeTotal,
      rtdbFeeTotal: existingRtdb.feeTotal || null,
    };
  }
  return null;
}

async function fetchRtdbWithTimeout(fetchImpl, url, init = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Patches ONLY fee fields onto matching records in Firebase RTDB (`erp_live/students/{key}`),
 * preserving all unrelated non-financial fields and never overwriting the whole students array.
 */
async function syncStudentsFeesToRtdb(students, options = {}) {
  if (isRtdbSyncDisabled(options)) {
    return { synced: false, skipped: true, reason: 'rtdb_sync_disabled', matched: 0, updated: 0, unchanged: 0, missingIds: [], conflicts: [] };
  }
  const list = Array.isArray(students) ? students.filter(Boolean) : [];
  if (list.length === 0) {
    return { synced: true, matched: 0, updated: 0, unchanged: 0, missingIds: [], conflicts: [] };
  }

  const fetchImpl = options.fetchImpl || global.fetch;
  if (typeof fetchImpl !== 'function') {
    return { synced: false, skipped: true, reason: 'fetch_unavailable', matched: 0, updated: 0, unchanged: 0, missingIds: [], conflicts: [] };
  }

  const rtdbBase = getRtdbBase(options);
  const skipConflicts = Boolean(options.skipConflicts);
  const excludeSet = new Set(
    (options.excludeStudentIds || []).map((id) => String(id).trim().toLowerCase())
  );

  try {
    const getRes = await fetchRtdbWithTimeout(
      fetchImpl,
      `${rtdbBase}/students.json?_t=${Date.now()}`,
      { headers: { Accept: 'application/json' } }
    );
    if (!getRes.ok) {
      throw new Error(`RTDB GET students failed with HTTP ${getRes.status}`);
    }
    const raw = await getRes.json();
    const entries = Object.entries(raw || {}).filter(([, val]) => Boolean(val));

    const byId = new Map();
    const byEmail = new Map();
    for (const [key, val] of entries) {
      for (const candidate of [val.studentId, val.id]) {
        const clean = String(candidate || '').trim().toLowerCase();
        if (clean && !byId.has(clean)) byId.set(clean, { key, val });
      }
      const em = String(val.email || '').trim().toLowerCase();
      if (em) {
        if (!byEmail.has(em)) byEmail.set(em, []);
        byEmail.get(em).push({ key, val });
      }
    }

    let matched = 0;
    let updated = 0;
    let unchanged = 0;
    const missingIds = [];
    const conflicts = [];
    const patchedKeys = new Set();

    // Sort so when two MySQL rows share a single RTDB entry (duplicate email),
    // the higher feeVersion (or higher paidAmountPaise) wins deterministically.
    const projections = list
      .map(buildStudentFeeProjection)
      .filter((p) => p && p.studentId && !excludeSet.has(p.studentId.toLowerCase()))
      .sort((a, b) => {
        if (b.patch.feeVersion !== a.patch.feeVersion) return b.patch.feeVersion - a.patch.feeVersion;
        return b.patch.paidAmountPaise - a.patch.paidAmountPaise;
      });

    for (const proj of projections) {
      const idKey = proj.studentId.toLowerCase();
      let target = byId.get(idKey) || null;
      if (!target && proj.email) {
        const emailMatches = byEmail.get(proj.email) || [];
        if (emailMatches.length === 1) {
          target = emailMatches[0];
        }
      }

      if (!target) {
        missingIds.push(proj.studentId);
        continue;
      }

      // Skip secondary duplicate MySQL row that maps to an already-patched RTDB key
      if (patchedKeys.has(target.key)) {
        continue;
      }
      patchedKeys.add(target.key);
      matched += 1;

      if (skipConflicts) {
        const conflict = detectFeeConflict(target.val, proj.patch);
        if (conflict) {
          conflicts.push({ studentId: proj.studentId, rtdbKey: target.key, ...conflict });
          continue;
        }
      }

      if (feeProjectionMatchesRtdb(target.val, proj.patch)) {
        unchanged += 1;
        continue;
      }

      const patchRes = await fetchRtdbWithTimeout(
        fetchImpl,
        `${rtdbBase}/students/${encodeURIComponent(target.key)}.json`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(proj.patch),
        }
      );
      if (!patchRes.ok) {
        throw new Error(`RTDB PATCH students/${target.key} failed with HTTP ${patchRes.status}`);
      }
      updated += 1;
    }

    if (updated > 0) {
      await fetchRtdbWithTimeout(
        fetchImpl,
        `${rtdbBase}/meta.json`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lastSync: Date.now(),
            lastUpdatedEntity: 'students_fees',
            syncOrigin: 'mysql-finance-api',
          }),
        }
      ).catch(() => null);
    }

    return {
      synced: true,
      totalMysql: projections.length,
      totalRtdb: entries.length,
      matched,
      updated,
      unchanged,
      missingIds,
      conflicts,
    };
  } catch (err) {
    console.warn('[FEE-SYNC] RTDB student fee sync notice:', err.message);
    return {
      synced: false,
      error: err.message,
      matched: 0,
      updated: 0,
      unchanged: 0,
      missingIds: [],
      conflicts: [],
    };
  }
}

/**
 * Mirrors an immutable payment or reversal transaction into `erp_live/finance_transactions/{txnId}`
 * without modifying the legacy `erp_live/payments` array.
 */
async function syncPaymentProjectionToRtdb(txn, options = {}) {
  if (isRtdbSyncDisabled(options) || !txn || !txn.txnId) {
    return { synced: false, skipped: true };
  }
  const fetchImpl = options.fetchImpl || global.fetch;
  if (typeof fetchImpl !== 'function') {
    return { synced: false, skipped: true };
  }
  const rtdbBase = getRtdbBase(options);
  try {
    const res = await fetchRtdbWithTimeout(
      fetchImpl,
      `${rtdbBase}/finance_transactions/${encodeURIComponent(String(txn.txnId))}.json`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...txn,
          syncedAt: Date.now(),
        }),
      }
    );
    return { synced: res.ok, status: res.status };
  } catch (err) {
    console.warn('[FEE-SYNC] RTDB txn projection notice:', err.message);
    return { synced: false, error: err.message };
  }
}

async function markReversedInRtdb(txnId, reversalTxnId, options = {}) {
  if (isRtdbSyncDisabled(options) || !txnId) {
    return { synced: false, skipped: true };
  }
  const fetchImpl = options.fetchImpl || global.fetch;
  if (typeof fetchImpl !== 'function') {
    return { synced: false, skipped: true };
  }
  const rtdbBase = getRtdbBase(options);
  try {
    const res = await fetchRtdbWithTimeout(
      fetchImpl,
      `${rtdbBase}/finance_transactions/${encodeURIComponent(String(txnId))}.json`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'reversed',
          reversedByTxnId: reversalTxnId || null,
          syncedAt: Date.now(),
        }),
      }
    );
    return { synced: res.ok, status: res.status };
  } catch (err) {
    console.warn('[FEE-SYNC] RTDB reversal marker notice:', err.message);
    return { synced: false, error: err.message };
  }
}

async function syncAllMysqlFeesToRtdb(pool, options = {}) {
  const [rows] = await pool.query(
    `SELECT student_id, register_number, email, fee_total, fee_paid,
            assigned_fee_paise, paid_amount_paise, legacy_opening_paid_paise,
            fee_waived, fee_version, payment_status
     FROM students
     ORDER BY fee_version DESC, paid_amount_paise DESC, id ASC`
  );
  return syncStudentsFeesToRtdb(rows, options);
}

module.exports = {
  buildStudentFeeProjection,
  feeProjectionMatchesRtdb,
  detectFeeConflict,
  syncStudentsFeesToRtdb,
  syncPaymentProjectionToRtdb,
  markReversedInRtdb,
  syncAllMysqlFeesToRtdb,
};
