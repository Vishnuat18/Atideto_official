const {
  parseOptionalRupeesToPaise,
  paiseToRupees,
  formatPaiseToInr,
  derivePaymentStatus,
  formatIstDate,
} = require('./finance/money.cjs');
const { resolveStudentWorkingDays } = require('./attendanceHolidays.cjs');

const RTDB_BASE =
  (process.env.VITE_FIREBASE_DATABASE_URL || 'https://nitha-8f9f4-default-rtdb.firebaseio.com').replace(/\/+$/, '') +
  '/erp_live';

let lastSyncCompletedAt = 0;
let activeSyncPromise = null;

function asList(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter(Boolean);
  if (typeof raw === 'object') return Object.values(raw).filter(Boolean);
  return [];
}

async function fetchRtdbJson(path) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${RTDB_BASE}${path}.json`, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function toMysqlDateString(val, fallback = null) {
  if (!val) return fallback;
  const s = String(val).trim();
  if (!s) return fallback;
  const parsed = new Date(s);
  if (Number.isNaN(parsed.getTime())) return fallback;
  return parsed.toISOString().slice(0, 19).replace('T', ' ');
}

function clipStr(val, maxLen) {
  if (val === undefined || val === null) return '';
  const s = String(val).trim();
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function normalizeGradYear(val, fallbackBatch = '') {
  const raw = String(val || fallbackBatch || '').trim();
  const fourDigit = raw.match(/\b(20\d{2})\b/);
  if (fourDigit) return fourDigit[1];
  return clipStr(raw, 10) || null;
}

/**
 * Strictly non-destructive additive sync from Firebase RTDB (/erp_live) into local MySQL.
 * Preserves all confirmed MySQL financial ledger rows & fee balances while importing
 * remote QR campaigns, QR submissions, registrations, missing students, and clients.
 */
async function syncCloudToMysql(pool, { force = false } = {}) {
  if (!pool) return { skipped: true, reason: 'no_pool' };
  const now = Date.now();
  if (!force && now - lastSyncCompletedAt < 30000) {
    return { skipped: true, reason: 'recent_sync' };
  }
  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  activeSyncPromise = (async () => {
    const summary = {
      qrCampaignsAdded: 0,
      qrSubmissionsAdded: 0,
      registrationsAdded: 0,
      studentsAdded: 0,
      studentsEnriched: 0,
      clientsAdded: 0,
      staffAdded: 0,
    };

    try {
      const [rawCampaigns, rawSubmissions, rawRegs, rawStudents, rawClients, rawStaff] = await Promise.all([
        fetchRtdbJson('/qrCampaigns'),
        fetchRtdbJson('/qrSubmissions'),
        fetchRtdbJson('/registrations'),
        fetchRtdbJson('/students'),
        fetchRtdbJson('/clients'),
        fetchRtdbJson('/staff'),
      ]);

      // 1. Ensure QR Campaigns exist (including orphan buckets present inside qrSubmissions)
      const campaignsById = new Map();
      for (const c of asList(rawCampaigns)) {
        if (c && c.id) campaignsById.set(String(c.id).trim(), c);
      }

      const submissionEntries = [];
      if (rawSubmissions && typeof rawSubmissions === 'object') {
        for (const [bucketKey, bucketVal] of Object.entries(rawSubmissions)) {
          const qrId = String(bucketKey || '').trim();
          if (!qrId) continue;
          const subs = asList(bucketVal);
          for (const sub of subs) {
            if (!sub || (!sub.id && !sub.email && !sub.fullName)) continue;
            submissionEntries.push({ qrId, sub });
          }
          if (!campaignsById.has(qrId) && subs.length > 0) {
            const first = subs[0];
            campaignsById.set(qrId, {
              id: qrId,
              collegeName: first.collegeName || 'Imported QR Batch',
              label: first.academicBatch || '',
              amount: first.amount ?? null,
              startDate: first.startDate || '',
              endDate: first.endDate || '',
              duration: first.duration || '',
              createdAt: first.submittedAt || new Date().toISOString(),
              submissionCount: subs.length,
              active: true,
            });
          }
        }
      }

      const [existingCampRows] = await pool.query('SELECT id FROM qr_campaigns');
      const existingCampIds = new Set(existingCampRows.map((r) => String(r.id)));
      for (const [id, c] of campaignsById.entries()) {
        const subCount = submissionEntries.filter((e) => e.qrId === id).length;
        if (!existingCampIds.has(id)) {
          const amountPaise = parseOptionalRupeesToPaise(c.amount);
          await pool.query(
            `INSERT IGNORE INTO qr_campaigns (
              id, college_name, label, amount_paise, start_date, end_date, duration, active, submission_count, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, NOW()))`,
            [
              id,
              String(c.collegeName || 'Unknown College').trim(),
              String(c.label || '').trim() || null,
              amountPaise,
              c.startDate || null,
              c.endDate || null,
              c.duration || null,
              c.active !== false ? 1 : 0,
              Math.max(Number(c.submissionCount) || 0, subCount),
              toMysqlDateString(c.createdAt),
            ]
          );
          existingCampIds.add(id);
          summary.qrCampaignsAdded++;
        } else if (subCount > 0) {
          await pool.query(
            'UPDATE qr_campaigns SET submission_count = GREATEST(submission_count, ?) WHERE id = ?',
            [subCount, id]
          );
        }
      }

      // 2. Import QR Submissions & track campaign lookup for student attribution
      const [existingSubRows] = await pool.query('SELECT id FROM qr_submissions');
      const existingSubIds = new Set(existingSubRows.map((r) => String(r.id)));
      const qrLookupByStudentId = new Map();
      const qrLookupByRegNo = new Map();
      const qrLookupByEmail = new Map();

      for (const { qrId, sub } of submissionEntries) {
        const sid = String(sub.studentId || '').trim().toLowerCase();
        const rno = String(sub.registerNo || '').trim().toLowerCase();
        const em = String(sub.email || '').trim().toLowerCase();
        if (sid) qrLookupByStudentId.set(sid, qrId);
        if (rno) qrLookupByRegNo.set(rno, qrId);
        if (em) qrLookupByEmail.set(em, qrId);

        const subId = String(sub.id || `sub-${qrId}-${rno || em}`).trim();
        if (!subId || existingSubIds.has(subId)) continue;
        const amountPaise = parseOptionalRupeesToPaise(sub.amount);
        await pool.query(
          `INSERT IGNORE INTO qr_submissions (
            id, qr_id, full_name, gender, email, country_code, phone,
            college_name, degree, department, register_no, academic_batch,
            domain, mode, start_date, end_date, duration, attendance_pct,
            amount_paise, student_id, imported, offer_no, offer_letter_sent,
            offer_letter_sent_at, submitted_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            clipStr(subId, 128),
            clipStr(qrId, 128),
            clipStr(sub.fullName || 'Student', 255),
            clipStr(sub.gender, 50) || null,
            clipStr(String(sub.email || '').toLowerCase(), 255),
            clipStr(sub.countryCode || '+91', 20),
            clipStr(sub.phone || '', 50),
            clipStr(sub.collegeName || '', 255),
            clipStr(sub.degree, 255) || null,
            clipStr(sub.department, 255) || null,
            clipStr(sub.registerNo, 100) || null,
            clipStr(sub.academicBatch, 100) || null,
            clipStr(sub.domain || 'Industrial Internship', 255),
            clipStr(sub.mode || 'Industrial Hybrid', 100),
            clipStr(sub.startDate, 50) || null,
            clipStr(sub.endDate, 50) || null,
            clipStr(sub.duration, 100) || null,
            Number(sub.attendancePct ?? 100),
            amountPaise,
            clipStr(sub.studentId, 64) || null,
            sub.imported ? 1 : 0,
            clipStr(sub.offerNo, 100) || null,
            sub.offerLetterSent ? 1 : 0,
            toMysqlDateString(sub.offerLetterSentAt),
            clipStr(sub.submittedAt, 50) || null,
          ]
        );
        existingSubIds.add(subId);
        summary.qrSubmissionsAdded++;
      }

      // 3. Import Missing Registrations
      const [existingRegRows] = await pool.query('SELECT reg_id FROM registrations');
      const existingRegIds = new Set(existingRegRows.map((r) => String(r.reg_id || '').trim().toLowerCase()).filter(Boolean));
      for (const r of asList(rawRegs)) {
        const regId = clipStr(r.regId || r.reg_id || r.id || '', 50);
        if (!regId || existingRegIds.has(regId.toLowerCase())) continue;
        try {
          await pool.query(
            `INSERT INTO registrations (
              reg_id, student_name, email, phone, college, degree, grad_year,
              course_interest, domain, mode, step_status, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, NOW()))`,
            [
              regId,
              clipStr(r.studentName || r.student_name || r.name || 'Student', 255),
              clipStr(String(r.email || '').toLowerCase(), 255),
              clipStr(r.phone || '', 50),
              clipStr(r.college || '', 255),
              clipStr(r.degree, 255) || null,
              normalizeGradYear(r.gradYear || r.grad_year, r.academicBatch || r.academic_batch),
              clipStr(r.courseInterest || r.course_interest || r.domain || '', 255),
              clipStr(r.domain || r.courseInterest || r.course_interest || '', 255),
              clipStr(r.mode || 'Industrial Hybrid', 50),
              clipStr(r.stepStatus || r.step_status || 'Submitted (Step 4/4)', 50),
              r.notes ? String(r.notes) : null,
              toMysqlDateString(r.createdAt || r.created_at),
            ]
          );
          existingRegIds.add(regId.toLowerCase());
          summary.registrationsAdded++;
        } catch (regErr) {
          console.warn(`[CLOUD-SYNC] Skipped registration ${regId}:`, regErr.message);
        }
      }

      // 4. Add Missing Students & Non-Destructively Enrich Blank Non-Financial Fields
      const [existingStuRows] = await pool.query(
        'SELECT student_id, register_number, LOWER(TRIM(email)) AS email FROM students'
      );
      const existingStuById = new Set(existingStuRows.map((r) => String(r.student_id || '').trim().toLowerCase()).filter(Boolean));
      const existingStuByReg = new Set(existingStuRows.map((r) => String(r.register_number || '').trim().toLowerCase()).filter(Boolean));

      for (const s of asList(rawStudents)) {
        const sid = String(s.studentId || s.id || s.registerNumber || '').trim();
        if (!sid) continue;
        const sidKey = sid.toLowerCase();
        const regKey = String(s.registerNumber || '').trim().toLowerCase();
        const emailKey = String(s.email || '').trim().toLowerCase();
        const matchedQrId =
          String(s.qrCampaignId || '').trim() ||
          qrLookupByStudentId.get(sidKey) ||
          (regKey ? qrLookupByRegNo.get(regKey) : null) ||
          (emailKey ? qrLookupByEmail.get(emailKey) : null) ||
          null;

        const existsInSql = existingStuById.has(sidKey) || (regKey && existingStuByReg.has(regKey));
        if (!existsInSql) {
          const parsedTotal = parseOptionalRupeesToPaise(s.assignedFeePaise !== undefined ? s.assignedFeePaise / 100 : s.feeTotal);
          const assignedPaise = Number.isFinite(parsedTotal) && parsedTotal >= 0 ? parsedTotal : null;
          const paidPaise = 0; // Never fabricate unverified RTDB cash payments into SQL ledger
          const feeTotalLabel = assignedPaise !== null ? formatPaiseToInr(assignedPaise) : 'To Be Decided by Admin';
          const payStatus = derivePaymentStatus({ assignedFeePaise: assignedPaise, paidAmountPaise: paidPaise, feeWaived: false });

          const syncWorkCalc = resolveStudentWorkingDays({
            startDate: s.startDate || '2026-09-14',
            endDate: s.endDate || '2026-10-14',
            duration: s.duration || '30 Days',
            collegeName: s.college || '',
            attendancePct: Number(s.attendance ?? 100),
            totalWorkingDays: s.totalWorkingDays,
            presentDays: s.presentDays,
            holidayCalendar: s.holidayCalendar,
            customWorkingDays: s.customWorkingDays,
          });
          await pool.query(
            `INSERT IGNORE INTO students (
              student_id, register_number, name, email, phone, college, degree, department,
              grad_year, academic_batch, gender, course, domain, project, mode, start_date, end_date,
              batch, qr_campaign_id, status, internship_status, internship_duration, mentor,
              attendance, total_working_days, present_days, holiday_calendar, score, enrolled_date, fee_paid, fee_total, assigned_fee_paise,
              paid_amount_paise, legacy_opening_paid_paise, fee_waived, fee_version, fee_backfilled,
              payment_status, cert_id, offer_no, attendance_cert_id, issue_date,
              cert_generated, cert_hold, sent_to_administration, tools, area
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 1, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              clipStr(sid, 50),
              clipStr(s.registerNumber, 100) || null,
              clipStr(s.name || 'Student', 255),
              clipStr(emailKey, 255),
              clipStr(s.phone || '', 50),
              clipStr(s.college || '', 255),
              clipStr(s.degree || 'B.Tech Information Technology', 255),
              clipStr(s.department, 255) || null,
              normalizeGradYear(s.gradYear, s.academicBatch) || '2027',
              clipStr(s.academicBatch, 100) || null,
              clipStr(s.gender, 50) || null,
              clipStr(s.course || s.domain || 'Full Stack Web Development', 255),
              clipStr(s.domain || s.course || 'Full Stack Web Development', 255),
              clipStr(s.project, 255) || null,
              clipStr(s.mode || 'Offline', 100),
              clipStr(s.startDate || '2026-09-14', 50),
              clipStr(s.endDate || '2026-10-14', 50),
              clipStr(s.academicBatch || s.batch || s.college || 'Unassigned Batch', 50),
              clipStr(matchedQrId, 128) || null,
              clipStr(s.status || 'active', 50),
              clipStr(s.internshipStatus || 'Active Industrial Track', 100),
              clipStr(s.duration || '30 Days', 50),
              clipStr(s.mentor || 'Atideto Internship Team', 255),
              Number(s.attendance ?? 100),
              syncWorkCalc.totalWorkingDays > 0 ? syncWorkCalc.totalWorkingDays : null,
              syncWorkCalc.totalWorkingDays > 0 ? syncWorkCalc.presentDays : null,
              syncWorkCalc.calendarType,
              Number(s.score ?? 95),
              formatIstDate(),
              '₹0',
              clipStr(feeTotalLabel, 50),
              assignedPaise,
              paidPaise,
              clipStr(payStatus, 50),
              clipStr(s.certId, 100) || null,
              clipStr(s.offerNo, 100) || null,
              clipStr(s.attendanceCertId, 100) || null,
              clipStr(s.issueDate || s.endDate || s.startDate, 50) || null,
              s.certGenerated ? 1 : 0,
              s.certHold ? 1 : 0,
              s.sentToAdministration !== false ? 1 : 0,
              JSON.stringify(Array.isArray(s.tools) ? s.tools : ['React', 'Node.js', 'Express', 'MongoDB']),
              JSON.stringify(Array.isArray(s.area) ? s.area : ['Full Stack', 'Web Development']),
            ]
          );
          existingStuById.add(sidKey);
          summary.studentsAdded++;
        } else {
          // Fill ONLY empty non-financial profile & QR linkage columns (never overwrite confirmed SQL balances or edited values)
          const [upd] = await pool.query(
            `UPDATE students
             SET end_date = COALESCE(NULLIF(TRIM(end_date), ''), ?),
                 project = COALESCE(NULLIF(TRIM(project), ''), ?),
                 department = COALESCE(NULLIF(TRIM(department), ''), ?),
                 academic_batch = COALESCE(NULLIF(TRIM(academic_batch), ''), ?),
                 gender = COALESCE(NULLIF(TRIM(gender), ''), ?),
                 mode = COALESCE(NULLIF(TRIM(mode), ''), ?),
                 qr_campaign_id = COALESCE(NULLIF(TRIM(qr_campaign_id), ''), ?),
                 issue_date = COALESCE(NULLIF(TRIM(issue_date), ''), ?),
                 cert_id = COALESCE(NULLIF(TRIM(cert_id), ''), ?),
                 offer_no = COALESCE(NULLIF(TRIM(offer_no), ''), ?),
                 attendance_cert_id = COALESCE(NULLIF(TRIM(attendance_cert_id), ''), ?)
             WHERE (LOWER(student_id) = ? OR LOWER(COALESCE(register_number, '')) = ?)`,
            [
              s.endDate || null,
              s.project || null,
              s.department || null,
              s.academicBatch || null,
              s.gender || null,
              s.mode || null,
              matchedQrId,
              s.issueDate || null,
              s.certId || null,
              s.offerNo || null,
              s.attendanceCertId || null,
              sidKey,
              regKey || sidKey,
            ]
          );
          if (upd && upd.affectedRows > 0) summary.studentsEnriched++;
        }
      }

      // Also link any SQL student still missing qr_campaign_id from submission lookups
      for (const [stuKey, qrId] of qrLookupByStudentId.entries()) {
        await pool.query(
          "UPDATE students SET qr_campaign_id = ? WHERE LOWER(student_id) = ? AND (qr_campaign_id IS NULL OR TRIM(qr_campaign_id) = '')",
          [qrId, stuKey]
        );
      }

      // 5. Import Missing Clients (preserving distinct names even if seed ID collides)
      const [existingClientRows] = await pool.query('SELECT client_id, LOWER(TRIM(name)) AS name FROM clients');
      const existingClientNames = new Set(existingClientRows.map((r) => r.name));
      const existingClientIds = new Set(existingClientRows.map((r) => String(r.client_id || '').trim().toLowerCase()));
      for (const c of asList(rawClients)) {
        const name = String(c.name || '').trim();
        if (!name || existingClientNames.has(name.toLowerCase())) continue;
        let cid = String(c.clientId || c.client_id || `CLT-CLOUD-${c.id || Date.now()}`).trim();
        if (existingClientIds.has(cid.toLowerCase())) {
          cid = `CLT-CLOUD-${String(c.id || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '')}`;
        }
        const contractVal = c.contractValue || c.contract_value || '₹0';
        const quotePaise =
          c.quotationAmountPaise !== undefined && c.quotationAmountPaise !== null
            ? Number(c.quotationAmountPaise)
            : c.quotation_amount_paise !== undefined && c.quotation_amount_paise !== null
            ? Number(c.quotation_amount_paise)
            : parseOptionalRupeesToPaise(contractVal) ?? 0;
        await pool.query(
          `INSERT INTO clients (
            client_id, name, industry, contact_person, email, phone, project,
            mou_status, active_projects, contract_value, quotation_amount_paise, pipeline_status, tools, area
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            cid,
            name,
            c.industry || 'Technology',
            c.contactPerson || c.contact_person || '',
            c.email || '',
            c.phone || '',
            c.project || null,
            c.mouStatus || c.mou_status || 'Pending',
            Number(c.activeProjects ?? c.active_projects) || 1,
            contractVal,
            quotePaise,
            c.pipelineStatus || c.pipeline_status || 'Active',
            JSON.stringify(Array.isArray(c.tools) ? c.tools : ['Enterprise Software']),
            JSON.stringify(Array.isArray(c.area) ? c.area : ['Technology']),
          ]
        );
        existingClientNames.add(name.toLowerCase());
        existingClientIds.add(cid.toLowerCase());
        summary.clientsAdded++;
      }

      // 6. Import Missing Staff Members
      const [existingStaffRows] = await pool.query('SELECT emp_id, LOWER(TRIM(email)) AS email FROM staff');
      const existingStaffEmails = new Set(existingStaffRows.map((r) => r.email).filter(Boolean));
      const existingStaffIds = new Set(existingStaffRows.map((r) => String(r.emp_id || '').trim().toLowerCase()).filter(Boolean));
      for (const m of asList(rawStaff)) {
        const email = String(m.email || '').toLowerCase().trim();
        const empId = String(m.empId || m.emp_id || m.id || '').trim();
        if ((email && existingStaffEmails.has(email)) || (empId && existingStaffIds.has(empId.toLowerCase()))) continue;
        if (!m.name) continue;
        const resolvedEmpId = empId || `EMP-${Date.now().toString(36).toUpperCase()}`;
        await pool.query(
          `INSERT IGNORE INTO staff (
            emp_id, name, email, phone, role, department, status, is_active, finance_role
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            resolvedEmpId,
            String(m.name).trim(),
            email,
            m.phone || '',
            m.role || 'Team Member',
            m.department || 'Operations',
            m.status || 'Active',
            m.isActive === false ? 0 : 1,
            ['admin', 'member', 'viewer'].includes(m.financeRole || m.finance_role) ? (m.financeRole || m.finance_role) : 'member',
          ]
        );
        if (email) existingStaffEmails.add(email);
        existingStaffIds.add(resolvedEmpId.toLowerCase());
        summary.staffAdded++;
      }

      lastSyncCompletedAt = Date.now();
      return { success: true, summary };
    } catch (err) {
      console.warn('[CLOUD-SYNC] Sync error:', err.message);
      return { success: false, error: err.message, summary };
    } finally {
      activeSyncPromise = null;
    }
  })();

  return activeSyncPromise;
}

module.exports = {
  syncCloudToMysql,
};
