'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildStudentFeeProjection,
  syncStudentsFeesToRtdb,
  syncPaymentProjectionToRtdb,
  markReversedInRtdb,
} = require('../studentFeeSync.cjs');

function createMockRtdbFetch(initialData = {}) {
  const store = JSON.parse(JSON.stringify(initialData));
  const calls = [];

  async function fetchImpl(url, init = {}) {
    const method = (init.method || 'GET').toUpperCase();
    const u = new URL(url);
    const path = u.pathname.replace(/^\/erp_live/, '').replace(/\.json$/, '');
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ method, path, body });

    if (method === 'GET' && path === '/students') {
      return {
        ok: true,
        status: 200,
        json: async () => JSON.parse(JSON.stringify(store.students || {})),
      };
    }

    if (method === 'PATCH' && path.startsWith('/students/')) {
      const key = decodeURIComponent(path.replace('/students/', ''));
      store.students = store.students || {};
      store.students[key] = { ...(store.students[key] || {}), ...body };
      return { ok: true, status: 200, json: async () => store.students[key] };
    }

    if (method === 'PATCH' && path === '/meta') {
      store.meta = { ...(store.meta || {}), ...body };
      return { ok: true, status: 200, json: async () => store.meta };
    }

    if (method === 'PUT' && path.startsWith('/finance_transactions/')) {
      const key = decodeURIComponent(path.replace('/finance_transactions/', ''));
      store.finance_transactions = store.finance_transactions || {};
      store.finance_transactions[key] = body;
      return { ok: true, status: 200, json: async () => body };
    }

    if (method === 'PATCH' && path.startsWith('/finance_transactions/')) {
      const key = decodeURIComponent(path.replace('/finance_transactions/', ''));
      store.finance_transactions = store.finance_transactions || {};
      store.finance_transactions[key] = { ...(store.finance_transactions[key] || {}), ...body };
      return { ok: true, status: 200, json: async () => store.finance_transactions[key] };
    }

    return { ok: false, status: 404, json: async () => null };
  }

  return { store, calls, fetchImpl };
}

test('buildStudentFeeProjection normalizes MySQL rows and camelCase DTOs consistently', () => {
  const fromMysql = buildStudentFeeProjection({
    student_id: 'STU-1',
    email: 'A@Example.com',
    assigned_fee_paise: 100000,
    paid_amount_paise: 60000,
    legacy_opening_paid_paise: 20000,
    fee_waived: 0,
    fee_version: 3,
  });
  assert.equal(fromMysql.studentId, 'STU-1');
  assert.equal(fromMysql.email, 'a@example.com');
  assert.equal(fromMysql.patch.feeTotal, '₹1,000');
  assert.equal(fromMysql.patch.feePaid, '₹600');
  assert.equal(fromMysql.patch.paymentStatus, 'Partially Paid');
  assert.equal(fromMysql.patch.feeVersion, 3);

  const waived = buildStudentFeeProjection({
    studentId: 'STU-2',
    assignedFeePaise: 80000,
    paidAmountPaise: 0,
    feeWaived: true,
    feeVersion: 2,
  });
  assert.equal(waived.patch.feeTotal, 'Fee Waived');
  assert.equal(waived.patch.paymentStatus, 'Waived');

  const unset = buildStudentFeeProjection({
    studentId: 'STU-3',
    assignedFeePaise: null,
    paidAmountPaise: 0,
    feeWaived: false,
    feeVersion: 1,
  });
  assert.equal(unset.patch.feeTotal, 'To Be Decided by Admin');
  assert.equal(unset.patch.paymentStatus, 'Fee Not Set');
});

test('syncStudentsFeesToRtdb patches only fee fields, preserves profile data, and is idempotent', async () => {
  const mock = createMockRtdbFetch({
    students: {
      '0': {
        id: 'STU-1',
        name: 'AARTHI K',
        email: 'aarthi@example.com',
        startDate: '2026-11-28',
        endDate: '2026-12-14',
        totalWorkingDays: 14,
        feeTotal: '₹800',
        feePaid: '₹0',
        paymentStatus: 'Payment Due',
      },
    },
  });

  const first = await syncStudentsFeesToRtdb(
    [
      {
        studentId: 'STU-1',
        email: 'aarthi@example.com',
        assignedFeePaise: 80000,
        paidAmountPaise: 50000,
        legacyOpeningPaidPaise: 0,
        feeWaived: false,
        feeVersion: 2,
      },
    ],
    { fetchImpl: mock.fetchImpl, rtdbBaseUrl: 'https://mock.firebaseio.com' }
  );

  assert.equal(first.synced, true);
  assert.equal(first.updated, 1);
  assert.equal(first.unchanged, 0);
  // Non-financial fields remain untouched
  assert.equal(mock.store.students['0'].name, 'AARTHI K');
  assert.equal(mock.store.students['0'].startDate, '2026-11-28');
  assert.equal(mock.store.students['0'].totalWorkingDays, 14);
  // Fee fields updated cleanly
  assert.equal(mock.store.students['0'].feePaid, '₹500');
  assert.equal(mock.store.students['0'].feeTotal, '₹800');
  assert.equal(mock.store.students['0'].assignedFeePaise, 80000);
  assert.equal(mock.store.students['0'].paidAmountPaise, 50000);
  assert.equal(mock.store.students['0'].paymentStatus, 'Partially Paid');
  assert.equal(mock.store.meta.lastUpdatedEntity, 'students_fees');
  // Never performs a PUT on /students
  assert.equal(mock.calls.some((c) => c.method === 'PUT' && c.path === '/students'), false);

  const patchCountAfterFirst = mock.calls.filter((c) => c.method === 'PATCH' && c.path === '/students/0').length;
  const second = await syncStudentsFeesToRtdb(
    [
      {
        studentId: 'STU-1',
        email: 'aarthi@example.com',
        assignedFeePaise: 80000,
        paidAmountPaise: 50000,
        legacyOpeningPaidPaise: 0,
        feeWaived: false,
        feeVersion: 2,
      },
    ],
    { fetchImpl: mock.fetchImpl, rtdbBaseUrl: 'https://mock.firebaseio.com' }
  );
  assert.equal(second.updated, 0);
  assert.equal(second.unchanged, 1);
  assert.equal(
    mock.calls.filter((c) => c.method === 'PATCH' && c.path === '/students/0').length,
    patchCountAfterFirst
  );
});

test('skipConflicts protects higher RTDB paid balances and non-zero totals while force overrides', async () => {
  const mock = createMockRtdbFetch({
    students: {
      '0': {
        id: 'SWETHA',
        email: 'swetha@example.com',
        feeTotal: '₹500',
        feePaid: '₹500',
        paymentStatus: 'Paid in Full',
      },
      '1': {
        id: 'YOGESH',
        email: 'yogesh@example.com',
        feeTotal: '₹700',
        feePaid: '₹0',
        paymentStatus: 'Payment Due',
      },
      '2': {
        id: 'SURESH',
        email: 'suresh@example.com',
        feeTotal: '₹700',
        feePaid: '₹0',
        paymentStatus: 'Payment Due',
      },
    },
  });

  const mysqlRows = [
    { student_id: 'SWETHA', email: 'swetha@example.com', assigned_fee_paise: 50000, paid_amount_paise: 0, fee_waived: 0, fee_version: 1 },
    { student_id: 'YOGESH', email: 'yogesh@example.com', assigned_fee_paise: 0, paid_amount_paise: 0, fee_waived: 0, fee_version: 1 },
    { student_id: 'SURESH', email: 'suresh@example.com', assigned_fee_paise: 70000, paid_amount_paise: 70000, fee_waived: 0, fee_version: 1 },
  ];

  const safe = await syncStudentsFeesToRtdb(mysqlRows, {
    fetchImpl: mock.fetchImpl,
    rtdbBaseUrl: 'https://mock.firebaseio.com',
    skipConflicts: true,
  });

  assert.equal(safe.updated, 1);
  assert.equal(safe.conflicts.length, 2);
  assert.equal(mock.store.students['0'].feePaid, '₹500'); // protected!
  assert.equal(mock.store.students['1'].feeTotal, '₹700'); // protected!
  assert.equal(mock.store.students['2'].feePaid, '₹700'); // synced!
  assert.equal(mock.store.students['2'].paymentStatus, 'Fully Paid');
});

test('duplicate email MySQL rows pick highest feeVersion deterministically and fail-safe on RTDB error', async () => {
  const mock = createMockRtdbFetch({
    students: {
      '0': {
        id: '612523205084',
        email: 'skesanjaykumar322@gmail.com',
        feeTotal: '₹700',
        feePaid: '₹0',
        paymentStatus: 'Payment Due',
      },
    },
  });

  const res = await syncStudentsFeesToRtdb(
    [
      { student_id: '612523205084', email: 'skesanjaykumar322@gmail.com', assigned_fee_paise: 70000, paid_amount_paise: 0, fee_waived: 0, fee_version: 1 },
      { student_id: '621523205084', email: 'skesanjaykumar322@gmail.com', assigned_fee_paise: 70000, paid_amount_paise: 70000, fee_waived: 0, fee_version: 2 },
    ],
    { fetchImpl: mock.fetchImpl, rtdbBaseUrl: 'https://mock.firebaseio.com' }
  );

  assert.equal(res.synced, true);
  assert.equal(res.updated, 1);
  assert.equal(mock.store.students['0'].paidAmountPaise, 70000);
  assert.equal(mock.store.students['0'].feeVersion, 2);

  // Payment projection and reversal marker use keyed paths, never array overwrite
  const pRes = await syncPaymentProjectionToRtdb(
    { txnId: 'TXN-TEST-1', amountPaise: 50000, status: 'confirmed' },
    { fetchImpl: mock.fetchImpl, rtdbBaseUrl: 'https://mock.firebaseio.com' }
  );
  assert.equal(pRes.synced, true);
  assert.equal(mock.store.finance_transactions['TXN-TEST-1'].status, 'confirmed');

  const rRes = await markReversedInRtdb('TXN-TEST-1', 'REV-TEST-1', {
    fetchImpl: mock.fetchImpl,
    rtdbBaseUrl: 'https://mock.firebaseio.com',
  });
  assert.equal(rRes.synced, true);
  assert.equal(mock.store.finance_transactions['TXN-TEST-1'].status, 'reversed');
  assert.equal(mock.store.finance_transactions['TXN-TEST-1'].reversedByTxnId, 'REV-TEST-1');

  // Failing fetch returns { synced: false } gracefully without throwing
  const failRes = await syncStudentsFeesToRtdb(
    [{ studentId: 'STU-X', assignedFeePaise: 10000, paidAmountPaise: 0, feeVersion: 1 }],
    {
      fetchImpl: async () => ({ ok: false, status: 503, json: async () => null }),
      rtdbBaseUrl: 'https://mock.firebaseio.com',
    }
  );
  assert.equal(failRes.synced, false);
  assert.match(failRes.error, /503/);
});
