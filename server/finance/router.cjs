const { authenticateWithDb } = require('../authTokens.cjs');
const { generateReconciliationSnapshot } = require('./reconcile.cjs');
const { CANONICAL_EXPENSE_CATEGORIES } = require('./money.cjs');
const repo = require('./repository.cjs');
const {
  syncStudentsFeesToRtdb,
  syncPaymentProjectionToRtdb,
  markReversedInRtdb,
  syncAllMysqlFeesToRtdb,
} = require('./studentFeeSync.cjs');

function getActorPermissions(actor) {
  const roleLower = String(actor?.role || '').toLowerCase();
  const financeRole = String(actor?.financeRole || (roleLower === 'admin' ? 'admin' : 'viewer')).toLowerCase();
  const isAdmin = roleLower === 'admin' || financeRole === 'admin';
  const isViewer = !isAdmin && financeRole === 'viewer';
  const canWrite = !isViewer && (isAdmin || financeRole === 'member');
  const canViewCompanyExpenses = isAdmin || financeRole === 'member';
  return {
    isAdmin,
    isViewer,
    canWrite,
    canViewCompanyExpenses,
    canViewMemberDetails: canViewCompanyExpenses,
    canRecordPayment: canWrite,
    canModifyStudentFee: isAdmin,
    canApproveExpenses: isAdmin,
    canReversePayments: isAdmin,
    canCreateExpense: canWrite,
  };
}

function makeResponder(res, sendJsonFn) {
  return (status, data) => {
    if (typeof sendJsonFn === 'function') {
      return sendJsonFn(res, status, data);
    }
    if (typeof res.status === 'function' && typeof res.json === 'function') {
      return res.status(status).json(data);
    }
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
  };
}

function sendFinanceError(respond, err) {
  const status = err && err.status ? Number(err.status) : 500;
  const code = (err && err.code) || 'FINANCE_ERROR';
  const payload = {
    error: (err && err.message) || 'Internal financial processing error.',
    code,
  };
  if (err && err.details) {
    payload.details = err.details;
  }
  return respond(status, payload);
}

function getClientIp(req) {
  const fwd = req && req.headers ? req.headers['x-forwarded-for'] : '';
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return (req && req.socket && req.socket.remoteAddress) || '';
}

async function handleFinanceRoutes(req, res, pool, helpers = {}) {
  const rawUrl = String(req.url || '/');
  const [pathnamePart, searchPart = ''] = rawUrl.split('?');
  const method = String(req.method || 'GET').toUpperCase();
  const query = Object.fromEntries(new URLSearchParams(searchPart));
  const respond = makeResponder(res, helpers.sendJson);
  const ip = getClientIp(req);

  // Check if path matches /api/finance/*
  if (!pathnamePart.startsWith('/api/finance')) {
    return false;
  }

  let body = {};
  if (req.body && typeof req.body === 'object') {
    body = req.body;
  } else if (typeof helpers.parseBody === 'function' && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    body = (await helpers.parseBody(req)) || {};
  }

  // Strictly require an authenticated active company member or admin on ALL finance endpoints
  const isAdminOnlyPath =
    /^\/api\/finance\/students\/[^/]+\/fee$/.test(pathnamePart) ||
    /^\/api\/finance\/batches\/[^/]+\/fee$/.test(pathnamePart) ||
    /^\/api\/finance\/payments\/[^/]+\/reverse$/.test(pathnamePart) ||
    /^\/api\/finance\/expenses\/[^/]+\/(review|approve|reject)$/.test(pathnamePart) ||
    pathnamePart === '/api/finance/reconciliation' ||
    pathnamePart === '/api/finance/sync-fees';

  const auth = await authenticateWithDb(req, pool, {
    requireAdmin: isAdminOnlyPath,
    requireActiveStaff: true,
  });

  if (!auth.ok) {
    respond(auth.status, { error: auth.error });
    return true;
  }

  const actor = auth.user;

  // Defense in depth: never allow student tokens without an active company member record
  if (actor.role === 'student' && !actor.memberId) {
    respond(403, { error: 'Student accounts do not have company finance access.' });
    return true;
  }

  if (actor.financeRole === 'viewer' && method !== 'GET') {
    respond(403, { error: 'Viewer finance role has read-only access.' });
    return true;
  }

  try {
    const permissions = getActorPermissions(actor);

    // 1. Metadata, Categories & Safe Member Directory (zero banking PII)
    if (pathnamePart === '/api/finance/meta' && method === 'GET') {
      const members = permissions.canViewCompanyExpenses
        ? await repo.listFinanceMembers(pool)
        : [
            {
              memberId: actor.memberId || 'SELF',
              name: actor.name || actor.email,
              email: actor.email,
              role: actor.role,
              department: 'Finance',
              isActive: true,
              financeRole: actor.financeRole,
            },
          ];
      respond(200, {
        timezone: 'Asia/Kolkata',
        categories: CANONICAL_EXPENSE_CATEGORIES,
        actor: {
          memberId: actor.memberId,
          email: actor.email,
          name: actor.name,
          role: actor.role,
          financeRole: actor.financeRole,
        },
        permissions,
        members,
      });
      return true;
    }

    // 2. Summary & Reports (IST boundaries)
    if (pathnamePart === '/api/finance/summary' && method === 'GET') {
      const summary = await repo.getFinancialSummary(pool, {
        period: query.period || 'this_month',
        dateFrom: query.dateFrom,
        dateTo: query.dateTo,
      });
      respond(200, summary);
      return true;
    }

    // 2b. Recent Financial Activity feed (role-filtered)
    if (pathnamePart === '/api/finance/activity' && method === 'GET') {
      const rawActivity = await repo.getRecentFinanceActivity(pool, query);
      const activity = permissions.canViewCompanyExpenses
        ? rawActivity
        : rawActivity.filter((ev) => ev.kind === 'student_payment' || ev.kind === 'service_revenue');
      respond(200, { activity });
      return true;
    }

    // 3. Batches overview + awaiting-sync QR submissions
    if (pathnamePart === '/api/finance/batches' && method === 'GET') {
      const [batches, awaitingSyncQrBatches] = await Promise.all([
        repo.listBatches(pool),
        repo.listAwaitingSyncQrBatches(pool),
      ]);
      respond(200, { batches, awaitingSyncQrBatches });
      return true;
    }

    // 4. Student Fee Ledger list
    if (pathnamePart === '/api/finance/students' && method === 'GET') {
      const students = await repo.listStudentFeeLedgers(pool, query);
      respond(200, { students });
      return true;
    }

    // 5. Student payment & fee modification history
    const stuPayMatch = pathnamePart.match(/^\/api\/finance\/students\/([^/]+)\/payments$/);
    if (stuPayMatch && method === 'GET') {
      const studentId = decodeURIComponent(stuPayMatch[1]);
      const data = await repo.getStudentPaymentHistory(pool, studentId);
      respond(200, data);
      return true;
    }

    // 6. Update student assigned fee / waiver (Admin only)
    const stuFeeMatch = pathnamePart.match(/^\/api\/finance\/students\/([^/]+)\/fee$/);
    if (stuFeeMatch && (method === 'PUT' || method === 'PATCH')) {
      if (actor.role !== 'admin') {
        respond(403, { error: 'Only administrators may modify assigned student fees.' });
        return true;
      }
      const studentId = decodeURIComponent(stuFeeMatch[1]);
      const updated = await repo.updateStudentAssignedFee(pool, studentId, body, actor, ip);
      const rtdbSync = await syncStudentsFeesToRtdb([updated]);
      respond(200, { success: true, student: updated, rtdbSync });
      return true;
    }

    // 6b. Update total assigned fee for an entire ERP batch (Admin only)
    const batchFeeMatch = pathnamePart.match(/^\/api\/finance\/batches\/([^/]+)\/fee$/);
    if (batchFeeMatch && (method === 'PUT' || method === 'PATCH')) {
      if (actor.role !== 'admin') {
        respond(403, { error: 'Only administrators may update batch total fees.' });
        return true;
      }
      const batchName = decodeURIComponent(batchFeeMatch[1]);
      const result = await repo.updateBatchAssignedFee(pool, batchName, body, actor, ip);
      const rtdbSync = await syncStudentsFeesToRtdb(result.students || []);
      respond(200, { success: true, ...result, rtdbSync });
      return true;
    }

    // 7. Record student internship payment (Idempotent & Transactional)
    if (pathnamePart === '/api/finance/payments' && method === 'POST') {
      const result = await repo.recordStudentPayment(pool, body, actor, ip);
      let rtdbSync = { synced: false, skipped: true };
      if (!result.idempotentReplay && result.student) {
        const [stuSync] = await Promise.all([
          syncStudentsFeesToRtdb([result.student]),
          result.transaction ? syncPaymentProjectionToRtdb(result.transaction) : Promise.resolve(null),
        ]);
        rtdbSync = stuSync;
      }
      respond(result.idempotentReplay ? 200 : 201, {
        success: true,
        ...result,
        rtdbSync,
      });
      return true;
    }

    // 8. List all payment/revenue transactions
    if (pathnamePart === '/api/finance/payments' && method === 'GET') {
      const transactions = await repo.listRevenueEntries(pool, query);
      respond(200, { transactions });
      return true;
    }

    // 9. Reverse / refund a confirmed transaction
    const revTxnMatch = pathnamePart.match(/^\/api\/finance\/payments\/([^/]+)\/reverse$/);
    if (revTxnMatch && method === 'POST') {
      const txnId = decodeURIComponent(revTxnMatch[1]);
      const result = await repo.reversePaymentTransaction(pool, txnId, body, actor, ip);
      const [stuSync] = await Promise.all([
        result.student ? syncStudentsFeesToRtdb([result.student]) : Promise.resolve({ synced: true, skipped: true }),
        markReversedInRtdb(txnId, result.reversalTransaction?.txnId || null),
        result.reversalTransaction ? syncPaymentProjectionToRtdb(result.reversalTransaction) : Promise.resolve(null),
      ]);
      respond(200, { success: true, ...result, rtdbSync: stuSync });
      return true;
    }

    // 10. Non-internship / client service revenue endpoints
    if (pathnamePart === '/api/finance/revenue' && method === 'GET') {
      const entries = await repo.listRevenueEntries(pool, {
        ...query,
        sourceType: query.sourceType || undefined,
      });
      respond(200, { entries });
      return true;
    }

    if (pathnamePart === '/api/finance/revenue' && method === 'POST') {
      const result = await repo.recordServiceRevenue(pool, body, actor, ip);
      respond(result.idempotentReplay ? 200 : 201, {
        success: true,
        ...result,
      });
      return true;
    }

    // 11. Member-wise Expense Summary
    if (pathnamePart === '/api/finance/expenses/member-summary' && method === 'GET') {
      if (!permissions.canViewCompanyExpenses) {
        const selfSummary = await repo.getMemberExpenseSummary(pool, query);
        const filtered = selfSummary.filter(
          (m) =>
            (actor.memberId && m.memberId === actor.memberId) ||
            (actor.email && String(m.memberEmail || '').toLowerCase() === actor.email.toLowerCase())
        );
        respond(200, { members: filtered });
        return true;
      }
      const summary = await repo.getMemberExpenseSummary(pool, query);
      respond(200, { members: summary });
      return true;
    }

    // 12. Expenses CRUD + Modification History + Approval Workflow
    const expHistoryMatch = pathnamePart.match(/^\/api\/finance\/expenses\/([^/]+)\/history$/);
    if (expHistoryMatch && method === 'GET') {
      const expenseId = decodeURIComponent(expHistoryMatch[1]);
      const detail = await repo.getExpenseHistory(pool, expenseId);
      const isSelf =
        (actor.memberId && detail.expense.spentByMemberId === actor.memberId) ||
        (actor.email && String(detail.expense.spentByEmail || '').toLowerCase() === actor.email.toLowerCase());
      if (!permissions.canViewCompanyExpenses && !isSelf) {
        respond(403, { error: 'Insufficient permissions to inspect another member\'s expense history.' });
        return true;
      }
      respond(200, detail);
      return true;
    }

    if (pathnamePart === '/api/finance/expenses' && method === 'GET') {
      const scope = String(query.scope || '').toLowerCase();
      const effectiveQuery = { ...query };
      if (scope === 'mine') {
        if (actor.memberId) {
          effectiveQuery.spentByMemberId = actor.memberId;
        } else {
          effectiveQuery.spentByEmail = actor.email;
        }
      } else if (!permissions.canViewCompanyExpenses) {
        if (
          scope === 'company' ||
          (query.spentByMemberId && query.spentByMemberId !== actor.memberId) ||
          (query.spentByEmail && String(query.spentByEmail).toLowerCase() !== actor.email.toLowerCase())
        ) {
          respond(403, { error: 'Insufficient permissions to view company-wide or other members\' expenses.' });
          return true;
        }
        if (actor.memberId) effectiveQuery.spentByMemberId = actor.memberId;
        else effectiveQuery.spentByEmail = actor.email;
      }
      const expenses = await repo.listExpenses(pool, effectiveQuery);
      respond(200, { expenses });
      return true;
    }

    if (pathnamePart === '/api/finance/expenses' && method === 'POST') {
      const result = await repo.createExpense(pool, body, actor, ip);
      respond(result.idempotentReplay ? 200 : 201, {
        success: true,
        ...result,
      });
      return true;
    }

    const expReviewMatch = pathnamePart.match(/^\/api\/finance\/expenses\/([^/]+)\/(review|approve|reject)$/);
    if (expReviewMatch && method === 'POST') {
      if (actor.role !== 'admin') {
        respond(403, { error: 'Only administrators may approve or reject expenses.' });
        return true;
      }
      const expenseId = decodeURIComponent(expReviewMatch[1]);
      const actionVerb = expReviewMatch[2];
      const nextStatus =
        actionVerb === 'approve'
          ? 'approved'
          : actionVerb === 'reject'
          ? 'rejected'
          : body.status;
      const expense = await repo.reviewExpense(
        pool,
        expenseId,
        { ...body, status: nextStatus },
        actor,
        ip
      );
      respond(200, { success: true, expense });
      return true;
    }

    const expItemMatch = pathnamePart.match(/^\/api\/finance\/expenses\/([^/]+)$/);
    if (expItemMatch && (method === 'PUT' || method === 'PATCH')) {
      const expenseId = decodeURIComponent(expItemMatch[1]);
      const expense = await repo.updateExpense(pool, expenseId, body, actor, ip);
      respond(200, { success: true, expense });
      return true;
    }

    if (expItemMatch && method === 'DELETE') {
      const expenseId = decodeURIComponent(expItemMatch[1]);
      const result = await repo.softDeleteExpense(
        pool,
        expenseId,
        actor,
        {
          reason: body.reason || query.reason || 'Deleted via finance API',
          expectedVersion:
            body.expectedVersion !== undefined ? body.expectedVersion : query.expectedVersion,
        },
        ip
      );
      respond(200, { success: true, ...result });
      return true;
    }

    // 13. Non-destructive reconciliation snapshot
    if (pathnamePart === '/api/finance/reconciliation' && method === 'GET') {
      const report = await generateReconciliationSnapshot(pool, {
        includeRtdb: query.includeRtdb === '1' || query.includeRtdb === 'true',
      });
      respond(200, report);
      return true;
    }

    // 14. Authoritative MySQL -> RTDB student fee sync (Admin only)
    if (pathnamePart === '/api/finance/sync-fees' && method === 'POST') {
      const syncResult = await syncAllMysqlFeesToRtdb(pool, {
        skipConflicts: body.force !== true,
      });
      respond(syncResult.synced ? 200 : 502, {
        success: Boolean(syncResult.synced),
        ...syncResult,
      });
      return true;
    }

    respond(404, { error: 'Finance API route not found.' });
    return true;
  } catch (err) {
    sendFinanceError(respond, err);
    return true;
  }
}

module.exports = {
  handleFinanceRoutes,
};
