const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { calculateWorkingDays } = require('./attendanceHolidays.cjs');

const envPath = path.resolve(__dirname, '../.env');
if (fs.existsSync(envPath)) {
  fs.readFileSync(envPath, 'utf8').split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) return;
    const eqIdx = trimmed.indexOf('=');
    const key = trimmed.slice(0, eqIdx).trim();
    const value = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[key]) process.env[key] = value;
  });
}

function parseRupeeToPaise(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? Math.round(val * 100) : null;
  }
  const str = String(val).trim();
  if (!str) return null;
  if (/to be decided|tbd|pending|not set|n\/a/i.test(str) && !/\d/.test(str)) return null;
  const cleaned = str.replace(/[^0-9.]/g, '');
  if (!cleaned) return null;
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? Math.round(num * 100) : null;
}

function formatPaiseToInr(paise) {
  if (paise === null || paise === undefined) return 'To Be Decided by Admin';
  const rupees = Math.round(Number(paise) / 100);
  return `₹${rupees.toLocaleString('en-IN')}`;
}

async function columnExists(connection, database, table, column) {
  const [rows] = await connection.query(
    `SELECT COUNT(*) AS cnt
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [database, table, column]
  );
  return Number(rows[0]?.cnt || 0) > 0;
}

async function indexExists(connection, database, table, indexName) {
  const [rows] = await connection.query(
    `SELECT COUNT(*) AS cnt
     FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND INDEX_NAME = ?`,
    [database, table, indexName]
  );
  return Number(rows[0]?.cnt || 0) > 0;
}

async function ensureColumn(connection, database, table, column, ddl) {
  const exists = await columnExists(connection, database, table, column);
  if (!exists) {
    console.log(`[DB-MIGRATE] Adding column ${table}.${column}...`);
    await connection.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${ddl}`);
  }
}

async function ensureIndex(connection, database, table, indexName, columnsSql) {
  const exists = await indexExists(connection, database, table, indexName);
  if (!exists) {
    console.log(`[DB-MIGRATE] Adding index ${indexName} on ${table}...`);
    await connection.query(`CREATE INDEX \`${indexName}\` ON \`${table}\` (${columnsSql})`);
  }
}

async function applyColumnAndBackfillUpgrades(connection, database) {
  // 1. Repair schema drift & add financial columns on students (non-destructive)
  const studentColumns = [
    ['register_number', 'VARCHAR(100) NULL AFTER `student_id`'],
    ['department', 'VARCHAR(255) NULL AFTER `degree`'],
    ['academic_batch', 'VARCHAR(100) NULL AFTER `grad_year`'],
    ['gender', 'VARCHAR(50) NULL AFTER `academic_batch`'],
    ['project', 'VARCHAR(255) NULL AFTER `domain`'],
    ['mode', 'VARCHAR(100) NULL AFTER `domain`'],
    ['end_date', 'VARCHAR(50) NULL AFTER `start_date`'],
    ['cert_hold', 'TINYINT(1) NOT NULL DEFAULT 0 AFTER `cert_generated`'],
    ['qr_campaign_id', 'VARCHAR(128) NULL AFTER `batch`'],
    ['assigned_fee_paise', 'BIGINT NULL AFTER `fee_total`'],
    ['paid_amount_paise', 'BIGINT NOT NULL DEFAULT 0 AFTER `assigned_fee_paise`'],
    ['legacy_opening_paid_paise', 'BIGINT NOT NULL DEFAULT 0 AFTER `paid_amount_paise`'],
    ['fee_waived', 'TINYINT(1) NOT NULL DEFAULT 0 AFTER `legacy_opening_paid_paise`'],
    ['fee_version', 'INT UNSIGNED NOT NULL DEFAULT 1 AFTER `fee_waived`'],
    ['fee_backfilled', 'TINYINT(1) NOT NULL DEFAULT 0 AFTER `fee_version`'],
    ['offer_letter_status', 'VARCHAR(50) NULL'],
    ['offer_letter_date', 'VARCHAR(50) NULL'],
    ['course_completion_status', 'VARCHAR(50) NULL'],
    ['course_completion_date', 'VARCHAR(50) NULL'],
    ['internship_completion_status', 'VARCHAR(50) NULL'],
    ['internship_completion_date', 'VARCHAR(50) NULL'],
    ['attendance_certificate_status', 'VARCHAR(50) NULL'],
    ['attendance_certificate_date', 'VARCHAR(50) NULL'],
    ['project_completion_status', 'VARCHAR(50) NULL'],
    ['project_completion_date', 'VARCHAR(50) NULL'],
    ['total_working_days', 'INT NULL AFTER `attendance`'],
    ['present_days', 'INT NULL AFTER `total_working_days`'],
    ['holiday_calendar', 'VARCHAR(50) NULL AFTER `present_days`'],
  ];

  for (const [col, ddl] of studentColumns) {
    await ensureColumn(connection, database, 'students', col, ddl);
  }
  await ensureIndex(connection, database, 'students', 'idx_students_qr_campaign', '`qr_campaign_id`');
  await ensureIndex(connection, database, 'students', 'idx_students_payment_status', '`payment_status`');

  // 1b. Attendance working-day metadata on certificates (non-destructive)
  const certColumns = [
    ['start_date', 'VARCHAR(50) NULL AFTER `issue_date`'],
    ['end_date', 'VARCHAR(50) NULL AFTER `start_date`'],
    ['total_working_days', 'INT NULL AFTER `duration`'],
    ['present_days', 'INT NULL AFTER `total_working_days`'],
    ['holiday_calendar', 'VARCHAR(50) NULL AFTER `present_days`'],
  ];
  for (const [col, ddl] of certColumns) {
    await ensureColumn(connection, database, 'certificates', col, ddl);
  }

  // 2. Company Member identity links on staff & users
  await ensureColumn(connection, database, 'staff', 'user_uid', 'VARCHAR(128) NULL AFTER `emp_id`');
  await ensureColumn(connection, database, 'staff', 'is_active', 'TINYINT(1) NOT NULL DEFAULT 1 AFTER `status`');
  await ensureColumn(
    connection,
    database,
    'staff',
    'finance_role',
    "ENUM('admin','member','viewer') NOT NULL DEFAULT 'admin' AFTER `is_active`"
  );
  await ensureColumn(
    connection,
    database,
    'staff',
    'updated_at',
    'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'
  );
  await ensureIndex(connection, database, 'staff', 'idx_staff_email', '`email`');

  // Backfill staff.is_active & user_uid safely
  await connection.query(
    `UPDATE staff s
     LEFT JOIN users u ON LOWER(TRIM(u.email)) COLLATE utf8mb4_unicode_ci = LOWER(TRIM(s.email)) COLLATE utf8mb4_unicode_ci
     SET
       s.user_uid = COALESCE(s.user_uid, u.uid),
       s.is_active = CASE
         WHEN LOWER(COALESCE(s.status, 'Active')) IN ('inactive', 'disabled', 'suspended', 'removed') THEN 0
         ELSE 1
       END`
  );

  // 3. Client billing columns
  await ensureColumn(connection, database, 'clients', 'project', 'VARCHAR(255) NULL AFTER `phone`');
  await ensureColumn(connection, database, 'clients', 'quotation_amount_paise', 'BIGINT NULL AFTER `contract_value`');
  await ensureColumn(connection, database, 'clients', 'received_amount_paise', 'BIGINT NOT NULL DEFAULT 0 AFTER `quotation_amount_paise`');

  // 4. Non-destructive one-time numeric backfill for students not yet backfilled
  const [studentsToBackfill] = await connection.query(
    `SELECT student_id, fee_total, fee_paid, payment_status
     FROM students
     WHERE fee_backfilled = 0`
  );
  for (const row of studentsToBackfill) {
    const statusLower = String(row.payment_status || '').toLowerCase();
    const isWaived = statusLower.includes('waived') ? 1 : 0;
    const assignedPaise = isWaived ? 0 : parseRupeeToPaise(row.fee_total);
    const paidPaise = parseRupeeToPaise(row.fee_paid) || 0;

    let normalizedStatus = row.payment_status || 'Pending Admin Decision';
    if (isWaived) normalizedStatus = 'Waived';
    else if (assignedPaise === null) normalizedStatus = paidPaise > 0 ? 'Partial Paid' : 'Fee Not Set';
    else if (paidPaise >= assignedPaise && assignedPaise > 0) normalizedStatus = 'Paid in Full';
    else if (paidPaise > 0) normalizedStatus = 'Partial Paid';
    else if (assignedPaise === 0) normalizedStatus = 'Paid in Full';
    else normalizedStatus = 'Payment Due';

    await connection.query(
      `UPDATE students
       SET
         assigned_fee_paise = ?,
         paid_amount_paise = ?,
         legacy_opening_paid_paise = ?,
         fee_waived = ?,
         fee_total = CASE
           WHEN ? IS NOT NULL THEN ?
           ELSE COALESCE(NULLIF(TRIM(fee_total), ''), 'To Be Decided by Admin')
         END,
         fee_paid = ?,
         payment_status = ?,
         fee_backfilled = 1
       WHERE student_id = ? AND fee_backfilled = 0`,
      [
        assignedPaise,
        paidPaise,
        paidPaise,
        isWaived,
        assignedPaise,
        assignedPaise !== null ? formatPaiseToInr(assignedPaise) : null,
        formatPaiseToInr(paidPaise),
        normalizedStatus,
        row.student_id,
      ]
    );
  }

  // 5. Non-destructive idempotent import of existing legacy payments rows into payment_transactions
  const [legacyPayments] = await connection.query(
    `SELECT txn_id, student_name, amount, method, status, course, date FROM payments`
  );
  for (const p of legacyPayments) {
    const idempKey = `legacy-pay-${p.txn_id}`;
    const paise = parseRupeeToPaise(p.amount) ?? 0;
    const rawStatus = String(p.status || '').toLowerCase();
    const isZeroBulk = paise === 0 && /^TXN-BULK-/i.test(String(p.txn_id || ''));
    let status = 'confirmed';
    let entryType = 'payment';
    let reconStatus = 'legacy_recorded';
    let isSeed = 0;

    if (isZeroBulk) {
      status = 'failed';
      entryType = 'adjustment';
      reconStatus = 'ambiguous_zero_bulk';
    } else if (rawStatus.includes('pending')) {
      status = 'pending';
      reconStatus = 'legacy_pending';
    } else if (/^TXN-(MCE|MEC)-2026-/i.test(String(p.txn_id || ''))) {
      isSeed = 1;
      reconStatus = 'seed_baseline';
    }

    const [matchedStudent] = await connection.query(
      `SELECT student_id FROM students WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) LIMIT 1`,
      [p.student_name || '']
    );
    const linkedStudentId = matchedStudent[0]?.student_id || null;

    await connection.query(
      `INSERT IGNORE INTO payment_transactions (
        txn_id, idempotency_key, source_type, student_id, entry_type,
        amount_paise, method, status, payment_date, payer_name,
        notes, recorded_by_uid, recorded_by_email, recorded_by_name,
        is_legacy_seed, reconciliation_status
      ) VALUES (?, ?, 'internship_fee', ?, ?, ?, ?, ?, ?, ?, ?, 'system-migration', 'system@atideto.in', 'Migration Import', ?, ?)`,
      [
        p.txn_id,
        idempKey,
        linkedStudentId,
        entryType,
        paise,
        p.method || 'Legacy Transfer',
        status,
        p.date || new Date().toISOString().slice(0, 10),
        p.student_name || '',
        `Imported from legacy payments table (${p.course || 'Internship Track'})`,
        isSeed,
        reconStatus,
      ]
    );
  }

  // 6. Recalculate & backfill attendance working days for all students (Sundays + official holidays)
  // Never modifies start_date, end_date, attendance percentage, or any financial column.
  const [allStudents] = await connection.query(
    `SELECT student_id, college, start_date, end_date, internship_duration, attendance,
            total_working_days, present_days, holiday_calendar
     FROM students`
  );
  let studentsAttendanceUpdated = 0;
  for (const st of allStudents) {
    const calc = calculateWorkingDays({
      startDate: st.start_date,
      endDate: st.end_date,
      duration: st.internship_duration,
      collegeName: st.college,
      attendancePct: st.attendance,
    });
    if (!calc.hasValidRange) continue;
    if (
      st.total_working_days !== calc.totalWorkingDays ||
      st.present_days !== calc.presentDays ||
      st.holiday_calendar !== calc.calendarType
    ) {
      await connection.query(
        `UPDATE students
         SET total_working_days = ?, present_days = ?, holiday_calendar = ?
         WHERE student_id = ?`,
        [calc.totalWorkingDays, calc.presentDays, calc.calendarType, st.student_id]
      );
      studentsAttendanceUpdated += 1;
    }
  }
  console.log(`[DB-MIGRATE] Attendance working days synced for ${studentsAttendanceUpdated}/${allStudents.length} student(s).`);

  // 7. Backfill certificates working days from linked student row (preferring non-null end_date)
  const [allCerts] = await connection.query(
    `SELECT id, cert_id, college, issue_date, duration,
            start_date, end_date, total_working_days, present_days, holiday_calendar
     FROM certificates`
  );
  let certsAttendanceUpdated = 0;
  for (const cert of allCerts) {
    const [matched] = await connection.query(
      `SELECT college, start_date, end_date, internship_duration, attendance
       FROM students
       WHERE cert_id = ?
       ORDER BY (end_date IS NOT NULL AND TRIM(end_date) <> '') DESC, id ASC
       LIMIT 1`,
      [cert.cert_id]
    );
    const linked = matched[0];
    const startDate = linked?.start_date || cert.start_date || cert.issue_date;
    const endDate = linked?.end_date || cert.end_date || null;
    const duration = linked?.internship_duration || cert.duration;
    const college = linked?.college || cert.college;
    const attendancePct = linked ? linked.attendance : 100;

    const calc = calculateWorkingDays({
      startDate,
      endDate,
      duration,
      collegeName: college,
      attendancePct,
    });
    if (!calc.hasValidRange) continue;

    if (
      cert.start_date !== calc.startDate ||
      cert.end_date !== calc.endDate ||
      cert.total_working_days !== calc.totalWorkingDays ||
      cert.present_days !== calc.presentDays ||
      cert.holiday_calendar !== calc.calendarType
    ) {
      await connection.query(
        `UPDATE certificates
         SET start_date = ?, end_date = ?, total_working_days = ?, present_days = ?, holiday_calendar = ?
         WHERE id = ?`,
        [
          calc.startDate,
          calc.endDate,
          calc.totalWorkingDays,
          calc.presentDays,
          calc.calendarType,
          cert.id,
        ]
      );
      certsAttendanceUpdated += 1;
    }
  }
  console.log(`[DB-MIGRATE] Attendance working days synced for ${certsAttendanceUpdated}/${allCerts.length} certificate(s).`);
}

async function getConfig() {
  const database = process.env.DB_NAME || 'atideto';
  if (process.env.DATABASE_URL) {
    const url = new URL(process.env.DATABASE_URL);
    return {
      database: url.pathname.replace(/^\/+/, '') || database,
      config: {
        host: url.hostname,
        port: Number(url.port) || 3306,
        user: decodeURIComponent(url.username),
        password: decodeURIComponent(url.password),
        database: url.pathname.replace(/^\/+/, '') || database,
        ssl: url.searchParams.get('ssl') === 'true' ? { rejectUnauthorized: false } : undefined,
        multipleStatements: true,
      },
    };
  }
  return {
    database,
    config: {
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database,
      ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
      multipleStatements: true,
    },
  };
}

async function runMigrations(externalConnection = null, externalDbName = null) {
  const { database, config } = await getConfig();
  const dbName = externalDbName || database;
  const ownsConn = !externalConnection;
  const connection = externalConnection || (await mysql.createConnection(config));

  try {
    await connection.query(`
      CREATE TABLE IF NOT EXISTS \`schema_migrations\` (
        \`id\` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        \`filename\` VARCHAR(255) NOT NULL UNIQUE,
        \`applied_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    const migrationsDir = path.join(__dirname, 'migrations');
    const files = fs.existsSync(migrationsDir)
      ? fs.readdirSync(migrationsDir).filter((file) => file.endsWith('.sql')).sort()
      : [];

    for (const file of files) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      console.log(`[DB-MIGRATE] Applying ${file}...`);
      await connection.query(sql);
      await connection.query(
        'INSERT IGNORE INTO schema_migrations (filename) VALUES (?)',
        [file]
      );
    }

    await applyColumnAndBackfillUpgrades(connection, dbName);
    console.log('[DB-MIGRATE] All schema migrations & safe backfills completed.');
  } finally {
    if (ownsConn) {
      await connection.end();
    }
  }
}

if (require.main === module) {
  runMigrations().catch((error) => {
    console.error('[DB-MIGRATE-ERROR]', error.message);
    process.exit(1);
  });
}

module.exports = { runMigrations, parseRupeeToPaise, formatPaiseToInr };
