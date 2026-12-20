const crypto = require('crypto');
const { authenticateWithDb } = require('./authTokens.cjs');
const {
  parseOptionalRupeesToPaise,
  paiseToRupees,
  formatPaiseToInr,
  derivePaymentStatus,
  formatIstDate,
} = require('./finance/money.cjs');
const { withTransaction } = require('./finance/repository.cjs');
const { syncStudentsFeesToRtdb } = require('./finance/studentFeeSync.cjs');
const { calculateWorkingDays } = require('./attendanceHolidays.cjs');

function mapCampaignRow(r) {
  const amountPaise =
    r.amount_paise !== null && r.amount_paise !== undefined ? Number(r.amount_paise) : null;
  return {
    id: r.id,
    collegeName: r.college_name,
    label: r.label || '',
    amount: amountPaise !== null ? paiseToRupees(amountPaise) : null,
    amountPaise,
    startDate: r.start_date || '',
    endDate: r.end_date || '',
    duration: r.duration || '',
    active: Boolean(r.active),
    expiresAt: r.expires_at || null,
    archivedAt: r.archived_at || null,
    submissionCount: Number(r.submission_count || 0),
    createdByUid: r.created_by_uid || null,
    createdByMemberId: r.created_by_member_id || null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapSubmissionRow(r) {
  const amountPaise =
    r.amount_paise !== null && r.amount_paise !== undefined ? Number(r.amount_paise) : null;
  return {
    id: r.id,
    qrId: r.qr_id,
    fullName: r.full_name,
    gender: r.gender || '',
    email: r.email,
    countryCode: r.country_code || '+91',
    phone: r.phone,
    collegeName: r.college_name,
    degree: r.degree || '',
    department: r.department || '',
    registerNo: r.register_no || '',
    academicBatch: r.academic_batch || '',
    domain: r.domain,
    mode: r.mode || 'Industrial Hybrid',
    startDate: r.start_date || '',
    endDate: r.end_date || '',
    duration: r.duration || '',
    attendancePct: Number(r.attendance_pct ?? 100),
    amount: amountPaise !== null ? paiseToRupees(amountPaise) : null,
    amountPaise,
    studentId: r.student_id || null,
    imported: Boolean(r.imported),
    offerNo: r.offer_no || null,
    offerLetterSent: Boolean(r.offer_letter_sent),
    offerLetterSentAt: r.offer_letter_sent_at || null,
    submittedAt: r.submitted_at,
  };
}

/**
 * Handles /api/qr-campaigns/* routes with strict public/admin separation.
 * Public: GET /api/qr-campaigns/:id (safe campaign configuration ONLY — zero student PII).
 * Authenticated Admin/Staff: list, create/update, toggle active, import to students, delete.
 */
async function handleQrRoutes(req, res, pathname, method, { sendJson, parseBody, getPool }) {
  if (!pathname.startsWith('/api/qr-campaigns')) {
    return false;
  }

  const pool = getPool();
  const pathParts = pathname.replace(/^\/api\/qr-campaigns\/?/, '').split('/').filter(Boolean);
  const campaignId = pathParts[0] ? decodeURIComponent(pathParts[0]) : null;
  const subAction = pathParts[1] || null;

  try {
    // Public metadata read for QR registration form (NO submissions or PII)
    if (campaignId && !subAction && method === 'GET') {
      const [rows] = await pool.query(`SELECT * FROM qr_campaigns WHERE id = ? LIMIT 1`, [
        campaignId,
      ]);
      if (!rows.length) {
        sendJson(res, 404, { success: false, error: 'QR registration campaign not found.' });
        return true;
      }
      sendJson(res, 200, { success: true, campaign: mapCampaignRow(rows[0]) });
      return true;
    }

    // All other /api/qr-campaigns operations require authenticated active company staff / admin
    const auth = await authenticateWithDb(req, pool, {
      requireAdmin: method !== 'GET',
      requireActiveStaff: true,
    });
    if (!auth.ok) {
      sendJson(res, auth.status, { success: false, error: auth.error });
      return true;
    }

    const actor = auth.user;

    if (!campaignId && method === 'GET') {
      const [campaigns] = await pool.query(`SELECT * FROM qr_campaigns ORDER BY created_at DESC`);
      const [submissions] = await pool.query(
        `SELECT * FROM qr_submissions ORDER BY created_at DESC`
      );
      sendJson(res, 200, {
        success: true,
        campaigns: campaigns.map(mapCampaignRow),
        submissions: submissions.map(mapSubmissionRow),
      });
      return true;
    }

    if (!campaignId && method === 'POST') {
      const body = (await parseBody(req)) || {};
      const id =
        String(body.id || '').trim() ||
        `qr-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
      const collegeName = String(body.collegeName || body.college_name || '').trim();
      if (!collegeName) {
        sendJson(res, 400, { success: false, error: 'College name is required.' });
        return true;
      }

      const amountPaise =
        body.amountPaise !== undefined && body.amountPaise !== null
          ? Number(body.amountPaise)
          : parseOptionalRupeesToPaise(body.amount);

      await pool.query(
        `INSERT INTO qr_campaigns (
          id, college_name, label, amount_paise, start_date, end_date, duration,
          active, created_by_uid, created_by_member_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          college_name = VALUES(college_name),
          label = VALUES(label),
          amount_paise = VALUES(amount_paise),
          start_date = VALUES(start_date),
          end_date = VALUES(end_date),
          duration = VALUES(duration),
          active = VALUES(active)`,
        [
          id,
          collegeName,
          body.label ? String(body.label).trim() : null,
          amountPaise,
          body.startDate || null,
          body.endDate || null,
          body.duration || null,
          body.active === false ? 0 : 1,
          actor.uid || null,
          actor.memberId || null,
        ]
      );

      const [saved] = await pool.query(`SELECT * FROM qr_campaigns WHERE id = ? LIMIT 1`, [id]);
      sendJson(res, 200, { success: true, campaign: mapCampaignRow(saved[0]) });
      return true;
    }

    if (campaignId && subAction === 'status' && (method === 'PATCH' || method === 'PUT')) {
      const body = (await parseBody(req)) || {};
      const active = body.active ? 1 : 0;
      const [result] = await pool.query(
        `UPDATE qr_campaigns SET active = ? WHERE id = ?`,
        [active, campaignId]
      );
      if (!result.affectedRows) {
        sendJson(res, 404, { success: false, error: 'QR campaign not found.' });
        return true;
      }
      sendJson(res, 200, { success: true, id: campaignId, active: Boolean(active) });
      return true;
    }

    // Transactional, non-clobbering import of QR campaign submissions into students
    if (campaignId && subAction === 'import' && method === 'POST') {
      const body = (await parseBody(req)) || {};
      const targetSubIds = Array.isArray(body.submissionIds)
        ? body.submissionIds.map((s) => String(s || '').trim()).filter(Boolean)
        : null;

      const summary = await withTransaction(pool, async (conn) => {
        const [campRows] = await conn.query(`SELECT * FROM qr_campaigns WHERE id = ? LIMIT 1`, [
          campaignId,
        ]);
        if (!campRows.length) {
          throw Object.assign(new Error('QR campaign not found.'), { status: 404 });
        }
        const campaign = campRows[0];

        const [subs] = await conn.query(
          `SELECT * FROM qr_submissions WHERE qr_id = ? FOR UPDATE`,
          [campaignId]
        );
        const toProcess = targetSubIds
          ? subs.filter((s) => targetSubIds.includes(s.id))
          : subs;

        let importedCount = 0;
        let updatedProfileCount = 0;
        let preservedFinancialsCount = 0;
        const affectedStudentIds = [];

        for (const sub of toProcess) {
          const emailLower = String(sub.email || '').toLowerCase().trim();
          const campaignFeePaise =
            campaign.amount_paise !== null && campaign.amount_paise !== undefined
              ? Number(campaign.amount_paise)
              : sub.amount_paise !== null && sub.amount_paise !== undefined
              ? Number(sub.amount_paise)
              : null;

          // Match existing student by student_id OR (email + qr_campaign_id) OR email
          const [existingRows] = await conn.query(
            `SELECT * FROM students
             WHERE (student_id = ? AND ? IS NOT NULL)
                OR LOWER(TRIM(email)) = ?
             ORDER BY CASE WHEN qr_campaign_id = ? THEN 0 ELSE 1 END
             LIMIT 1 FOR UPDATE`,
            [sub.student_id, sub.student_id, emailLower, campaignId]
          );

          if (existingRows.length > 0) {
            const st = existingRows[0];
            // CRITICAL INVARIANT: NEVER overwrite assigned_fee_paise, paid_amount_paise,
            // fee_waived, or payment_status on an existing student with paid/custom fee state!
            const hasPaidOrCustomFee =
              Number(st.paid_amount_paise || 0) > 0 ||
              Boolean(st.fee_waived) ||
              (st.assigned_fee_paise !== null && st.assigned_fee_paise !== undefined);

            if (hasPaidOrCustomFee) {
              preservedFinancialsCount += 1;
            }

            const effStartDate = sub.start_date || st.start_date || formatIstDate();
            const effEndDate = sub.end_date || st.end_date || null;
            const effCollege = sub.college_name || st.college || '';
            const effDuration = sub.duration || st.internship_duration || '3 Months';
            const effAttendance = Number(sub.attendance_pct ?? st.attendance ?? 100);
            const subWorkCalc = calculateWorkingDays({
              startDate: effStartDate,
              endDate: effEndDate,
              duration: effDuration,
              collegeName: effCollege,
              attendancePct: effAttendance,
            });

            await conn.query(
              `UPDATE students
               SET name = ?,
                   phone = COALESCE(NULLIF(?, ''), phone),
                   college = ?,
                   degree = COALESCE(NULLIF(?, ''), degree),
                   department = COALESCE(NULLIF(?, ''), department),
                   register_number = COALESCE(NULLIF(?, ''), register_number),
                   academic_batch = COALESCE(NULLIF(?, ''), academic_batch),
                   batch = COALESCE(NULLIF(TRIM(batch), ''), ?),
                   course = ?,
                   domain = ?,
                   mode = COALESCE(NULLIF(?, ''), mode),
                   start_date = COALESCE(NULLIF(?, ''), start_date),
                   end_date = COALESCE(NULLIF(?, ''), end_date),
                   internship_duration = COALESCE(NULLIF(?, ''), internship_duration),
                   attendance = ?,
                   total_working_days = ?,
                   present_days = ?,
                   holiday_calendar = ?,
                   qr_campaign_id = COALESCE(qr_campaign_id, ?),
                   assigned_fee_paise = CASE
                     WHEN assigned_fee_paise IS NULL AND fee_waived = 0 THEN ?
                     ELSE assigned_fee_paise
                   END,
                   fee_total = CASE
                     WHEN assigned_fee_paise IS NULL AND fee_waived = 0 AND ? IS NOT NULL THEN ?
                     ELSE fee_total
                   END,
                   payment_status = CASE
                     WHEN assigned_fee_paise IS NULL AND fee_waived = 0 AND ? IS NOT NULL AND paid_amount_paise = 0 THEN 'Payment Due'
                     ELSE payment_status
                   END
               WHERE student_id = ?`,
              [
                sub.full_name,
                sub.phone,
                sub.college_name,
                sub.degree,
                sub.department,
                sub.register_no,
                sub.academic_batch,
                sub.academic_batch || campaign.label || sub.college_name || 'Unassigned Batch',
                sub.domain,
                sub.domain,
                sub.mode,
                sub.start_date,
                sub.end_date,
                sub.duration,
                effAttendance,
                subWorkCalc.hasValidRange ? subWorkCalc.totalWorkingDays : null,
                subWorkCalc.hasValidRange ? subWorkCalc.presentDays : null,
                subWorkCalc.calendarType,
                campaignId,
                campaignFeePaise,
                campaignFeePaise,
                campaignFeePaise !== null ? formatPaiseToInr(campaignFeePaise) : null,
                campaignFeePaise,
                st.student_id,
              ]
            );

            await conn.query(
              `UPDATE qr_submissions SET imported = 1, student_id = ? WHERE id = ?`,
              [st.student_id, sub.id]
            );
            affectedStudentIds.push(st.student_id);
            updatedProfileCount += 1;
          } else {
            const newStudentId =
              sub.student_id ||
              `STD-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
            const certId = `ATD-INT-2026-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
            const offerNo =
              sub.offer_no || `ATD-OFL-2026-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
            const attId = `ATD-ATT-2026-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
            const initialStatus = derivePaymentStatus({
              assignedFeePaise: campaignFeePaise,
              paidAmountPaise: 0,
              feeWaived: false,
            });
            const feeTotalLabel =
              campaignFeePaise === null
                ? 'To Be Decided by Admin'
                : formatPaiseToInr(campaignFeePaise);

            const insertWorkCalc = calculateWorkingDays({
              startDate: sub.start_date || formatIstDate(),
              endDate: sub.end_date || null,
              duration: sub.duration || '3 Months',
              collegeName: sub.college_name,
              attendancePct: Number(sub.attendance_pct ?? 100),
            });

            await conn.query(
              `INSERT INTO students (
                student_id, register_number, name, email, phone, college, degree, department,
                grad_year, academic_batch, gender, course, domain, mode, start_date, end_date,
                batch, qr_campaign_id, status, internship_status, internship_duration, mentor,
                attendance, total_working_days, present_days, holiday_calendar, score, enrolled_date, fee_paid, fee_total, assigned_fee_paise,
                paid_amount_paise, legacy_opening_paid_paise, fee_waived, fee_version,
                fee_backfilled, payment_status, cert_id, offer_no, attendance_cert_id,
                issue_date, cert_generated, sent_to_administration
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', 'Active Industrial Track', ?, 'Karthik Ramanathan (AI & Web Lead)', ?, ?, ?, ?, 95, ?, '₹0', ?, ?, 0, 0, 0, 1, 1, ?, ?, ?, ?, ?, 0, 1)`,
              [
                newStudentId,
                sub.register_no || null,
                sub.full_name,
                emailLower,
                sub.phone || '',
                sub.college_name,
                sub.degree || 'B.Tech',
                sub.department || null,
                (String(sub.academic_batch || '').match(/\b(20\d{2})\b/) || [])[1] || '2027',
                sub.academic_batch || null,
                sub.gender || null,
                sub.domain,
                sub.domain,
                sub.mode || 'Industrial Hybrid',
                sub.start_date || formatIstDate(),
                sub.end_date || null,
                sub.academic_batch || campaign.label || sub.college_name || 'Unassigned Batch',
                campaignId,
                sub.duration || '3 Months',
                Number(sub.attendance_pct ?? 100),
                insertWorkCalc.hasValidRange ? insertWorkCalc.totalWorkingDays : null,
                insertWorkCalc.hasValidRange ? insertWorkCalc.presentDays : null,
                insertWorkCalc.calendarType,
                formatIstDate(sub.submitted_at || new Date()),
                feeTotalLabel,
                campaignFeePaise,
                initialStatus,
                certId,
                offerNo,
                attId,
                sub.end_date || sub.start_date || formatIstDate(),
              ]
            );

            await conn.query(
              `UPDATE qr_submissions SET imported = 1, student_id = ?, offer_no = ? WHERE id = ?`,
              [newStudentId, offerNo, sub.id]
            );
            affectedStudentIds.push(newStudentId);
            importedCount += 1;
          }
        }

        return {
          campaignId,
          processedCount: toProcess.length,
          importedCount,
          updatedProfileCount,
          preservedFinancialsCount,
          affectedStudentIds,
        };
      });

      let rtdbSync = { synced: true, updated: 0 };
      if (summary.affectedStudentIds.length > 0) {
        const uniqueIds = Array.from(new Set(summary.affectedStudentIds));
        const placeholders = uniqueIds.map(() => '?').join(', ');
        const [syncedRows] = await pool.query(
          `SELECT student_id, email, fee_total, fee_paid, assigned_fee_paise,
                  paid_amount_paise, legacy_opening_paid_paise, fee_waived, fee_version, payment_status
           FROM students WHERE student_id IN (${placeholders})`,
          uniqueIds
        );
        rtdbSync = await syncStudentsFeesToRtdb(syncedRows);
      }

      const { affectedStudentIds: _omit, ...publicSummary } = summary;
      sendJson(res, 200, { success: true, ...publicSummary, rtdbSync });
      return true;
    }

    if (campaignId && !subAction && method === 'DELETE') {
      await pool.query(`DELETE FROM qr_campaigns WHERE id = ?`, [campaignId]);
      sendJson(res, 200, { success: true, id: campaignId });
      return true;
    }

    sendJson(res, 404, { success: false, error: 'QR campaign route not found.' });
    return true;
  } catch (err) {
    const status = err && err.status ? Number(err.status) : 500;
    sendJson(res, status, { success: false, error: err.message || 'QR operation failed.' });
    return true;
  }
}

module.exports = {
  handleQrRoutes,
  mapCampaignRow,
  mapSubmissionRow,
};
