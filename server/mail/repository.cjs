const crypto = require('crypto');

const schemaReadyPools = new WeakSet();

function safeJsonParse(value, fallback) {
  if (value == null || value === '') return fallback;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function jsonStringify(value) {
  try {
    return JSON.stringify(value == null ? null : value);
  } catch {
    return null;
  }
}

function toIso(value) {
  if (!value) return null;
  try {
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  } catch {
    return null;
  }
}

function generateCampaignCode() {
  const time = Date.now().toString(36).toUpperCase();
  const random = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `MAIL-${time}-${random}`;
}

function campaignRowToDto(row, options = {}) {
  if (!row) return null;
  const includeContent = options.includeContent !== false;
  const selectedCategories = String(row.selected_categories || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return {
    id: Number(row.id),
    campaignCode: row.campaign_code,
    campaignName: row.campaign_name,
    subject: row.subject,
    category: row.category,
    status: row.status,
    recipientCount: Number(row.recipient_count) || 0,
    selectedCategories,
    filters: safeJsonParse(row.filters_json, {}),
    createdBy: row.created_by || '',
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    queuedAt: toIso(row.queued_at),
    sentAt: toIso(row.sent_at),
    lastError: row.last_error || '',
    ...(includeContent
      ? {
          content: safeJsonParse(row.content_json, { blocks: [] }),
          audience: safeJsonParse(row.audience_json, null),
          generatedHtml: row.generated_html || '',
          generatedText: row.generated_text || ''
        }
      : {})
  };
}

function recipientRowToDto(row) {
  return {
    id: Number(row.id),
    recipientType: row.recipient_type,
    recipientRef: row.recipient_ref || '',
    name: row.name || '',
    email: row.email || '',
    department: row.department || '',
    roleOrCourse: row.role_or_course || '',
    batch: row.batch || '',
    status: row.status,
    providerMessageId: row.provider_message_id || '',
    errorMessage: row.error_message || '',
    attempts: Number(row.attempts) || 0,
    sentAt: toIso(row.sent_at),
    lastAttemptAt: toIso(row.last_attempt_at)
  };
}

async function ensureMailSchema(pool) {
  if (schemaReadyPools.has(pool)) return;
  const statements = [
    `CREATE TABLE IF NOT EXISTS mail_campaigns (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      campaign_code VARCHAR(64) NOT NULL UNIQUE,
      campaign_name VARCHAR(255) NOT NULL,
      subject VARCHAR(255) NOT NULL,
      category VARCHAR(64) NOT NULL DEFAULT 'custom',
      status ENUM('draft','queued','sending','sent','partial','failed','scheduled','cancelled') NOT NULL DEFAULT 'draft',
      content_json LONGTEXT NULL,
      audience_json LONGTEXT NULL,
      generated_html LONGTEXT NULL,
      generated_text LONGTEXT NULL,
      recipient_count INT UNSIGNED NOT NULL DEFAULT 0,
      selected_categories VARCHAR(255) NULL,
      filters_json LONGTEXT NULL,
      created_by VARCHAR(255) NOT NULL DEFAULT '',
      idempotency_key VARCHAR(128) NULL,
      queued_at DATETIME NULL,
      sent_at DATETIME NULL,
      last_error TEXT NULL,
      deleted_at DATETIME NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      KEY idx_mail_campaigns_status (status, created_at),
      KEY idx_mail_campaigns_deleted (deleted_at),
      UNIQUE KEY uq_mail_campaigns_idempotency (idempotency_key)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS mail_campaign_recipients (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      campaign_id BIGINT UNSIGNED NOT NULL,
      recipient_type VARCHAR(32) NOT NULL DEFAULT 'user',
      recipient_ref VARCHAR(128) NULL,
      name VARCHAR(255) NULL,
      email VARCHAR(320) NOT NULL,
      department VARCHAR(255) NULL,
      role_or_course VARCHAR(255) NULL,
      batch VARCHAR(100) NULL,
      status ENUM('pending','queued','sending','accepted','failed','skipped','unsubscribed') NOT NULL DEFAULT 'queued',
      provider_message_id VARCHAR(255) NULL,
      provider_response TEXT NULL,
      error_message TEXT NULL,
      retryable TINYINT(1) NOT NULL DEFAULT 1,
      attempts INT UNSIGNED NOT NULL DEFAULT 0,
      next_attempt_at DATETIME NULL,
      last_attempt_at DATETIME NULL,
      sent_at DATETIME NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_mail_campaign_email (campaign_id, email),
      KEY idx_mail_recipient_status (campaign_id, status),
      KEY idx_mail_recipient_worker (status, next_attempt_at),
      CONSTRAINT fk_mail_recipient_campaign FOREIGN KEY (campaign_id) REFERENCES mail_campaigns (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS mail_suppressions (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      email VARCHAR(320) NOT NULL UNIQUE,
      reason VARCHAR(255) NOT NULL DEFAULT 'unsubscribed',
      source_campaign_id BIGINT UNSIGNED NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS mail_campaign_events (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      campaign_id BIGINT UNSIGNED NOT NULL,
      recipient_id BIGINT UNSIGNED NULL,
      event_type VARCHAR(64) NOT NULL,
      detail TEXT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_mail_events_campaign (campaign_id, created_at),
      CONSTRAINT fk_mail_event_campaign FOREIGN KEY (campaign_id) REFERENCES mail_campaigns (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
    `CREATE TABLE IF NOT EXISTS mail_assets (
      id VARCHAR(48) PRIMARY KEY,
      file_name VARCHAR(255) NOT NULL,
      mime_type VARCHAR(120) NOT NULL,
      size_bytes INT UNSIGNED NOT NULL,
      data LONGBLOB NOT NULL,
      created_by VARCHAR(320) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
  ];

  for (const statement of statements) {
    await pool.query(statement);
  }
  schemaReadyPools.add(pool);
}

async function createCampaign(pool, data) {
  const campaignCode = data.campaignCode || generateCampaignCode();
  const [result] = await pool.query(
    `INSERT INTO mail_campaigns
      (campaign_code, campaign_name, subject, category, status, content_json, audience_json,
       generated_html, generated_text, recipient_count, selected_categories, filters_json, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      campaignCode,
      String(data.campaignName || '').slice(0, 255),
      String(data.subject || '').slice(0, 255),
      String(data.category || 'custom').slice(0, 64),
      data.status || 'draft',
      jsonStringify(data.content || { blocks: [] }),
      jsonStringify(data.audience || null),
      data.generatedHtml || null,
      data.generatedText || null,
      Number(data.recipientCount) || 0,
      Array.isArray(data.selectedCategories) ? data.selectedCategories.join(',') : '',
      jsonStringify(data.filters || {}),
      String(data.createdBy || '').slice(0, 255)
    ]
  );
  return getCampaign(pool, result.insertId);
}

async function updateCampaign(pool, id, data) {
  const fields = [];
  const params = [];
  const add = (column, value) => {
    fields.push(`${column} = ?`);
    params.push(value);
  };

  if (data.campaignName !== undefined) add('campaign_name', String(data.campaignName || '').slice(0, 255));
  if (data.subject !== undefined) add('subject', String(data.subject || '').slice(0, 255));
  if (data.category !== undefined) add('category', String(data.category || 'custom').slice(0, 64));
  if (data.status !== undefined) add('status', data.status);
  if (data.content !== undefined) add('content_json', jsonStringify(data.content));
  if (data.audience !== undefined) add('audience_json', jsonStringify(data.audience));
  if (data.generatedHtml !== undefined) add('generated_html', data.generatedHtml);
  if (data.generatedText !== undefined) add('generated_text', data.generatedText);
  if (data.recipientCount !== undefined) add('recipient_count', Number(data.recipientCount) || 0);
  if (data.selectedCategories !== undefined) add('selected_categories', Array.isArray(data.selectedCategories) ? data.selectedCategories.join(',') : '');
  if (data.filters !== undefined) add('filters_json', jsonStringify(data.filters));
  if (data.idempotencyKey !== undefined) add('idempotency_key', data.idempotencyKey || null);
  if (data.queuedAt !== undefined) add('queued_at', data.queuedAt);
  if (data.sentAt !== undefined) add('sent_at', data.sentAt);
  if (data.lastError !== undefined) add('last_error', data.lastError);
  if (data.deletedAt !== undefined) add('deleted_at', data.deletedAt);

  if (fields.length === 0) return getCampaign(pool, id);
  params.push(id);
  await pool.query(`UPDATE mail_campaigns SET ${fields.join(', ')} WHERE id = ?`, params);
  return getCampaign(pool, id);
}

async function getCampaign(pool, id, options = {}) {
  const [rows] = await pool.query(
    `SELECT * FROM mail_campaigns WHERE id = ? ${options.includeDeleted ? '' : 'AND deleted_at IS NULL'} LIMIT 1`,
    [id]
  );
  return rows.length > 0 ? campaignRowToDto(rows[0], options) : null;
}

async function listCampaigns(pool, options = {}) {
  const page = Math.max(1, Number(options.page) || 1);
  const pageSize = Math.min(100, Math.max(5, Number(options.pageSize) || 10));
  const offset = (page - 1) * pageSize;
  const where = ['deleted_at IS NULL'];
  const params = [];

  if (options.status && String(options.status) !== 'all') {
    where.push('status = ?');
    params.push(String(options.status));
  }
  if (options.search) {
    where.push('(campaign_name LIKE ? OR subject LIKE ? OR campaign_code LIKE ?)');
    const term = `%${String(options.search).trim()}%`;
    params.push(term, term, term);
  }

  const whereSql = `WHERE ${where.join(' AND ')}`;
  const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM mail_campaigns ${whereSql}`, params);
  const [rows] = await pool.query(
    `SELECT id, campaign_code, campaign_name, subject, category, status, recipient_count,
            selected_categories, created_by, created_at, updated_at, queued_at, sent_at, last_error
     FROM mail_campaigns ${whereSql}
     ORDER BY created_at DESC
     LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]
  );

  return {
    campaigns: rows.map((row) => campaignRowToDto(row, { includeContent: false })),
    total: Number(countRows[0] && countRows[0].total) || 0,
    page,
    pageSize
  };
}

async function getStats(pool) {
  const [rows] = await pool.query(
    `SELECT
       SUM(CASE WHEN status IN ('sent','partial') THEN 1 ELSE 0 END) AS sent_campaigns,
       SUM(CASE WHEN status IN ('sent','partial') THEN recipient_count ELSE 0 END) AS sent_recipients,
       SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS drafts,
       SUM(CASE WHEN status IN ('queued','sending') THEN 1 ELSE 0 END) AS active_campaigns,
       SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed_campaigns
     FROM mail_campaigns
     WHERE deleted_at IS NULL`
  );
  const row = rows[0] || {};
  const [recentRows] = await pool.query(
    `SELECT id, campaign_code, campaign_name, subject, category, status, recipient_count,
            created_at, sent_at
     FROM mail_campaigns
     WHERE deleted_at IS NULL AND status IN ('sent','partial')
     ORDER BY COALESCE(sent_at, created_at) DESC
     LIMIT 5`
  );

  const [acceptedRows] = await pool.query(
    `SELECT COUNT(*) AS accepted FROM mail_campaign_recipients WHERE status = 'accepted'`
  );

  return {
    sentCampaigns: Number(row.sent_campaigns) || 0,
    sentRecipients: Number(row.sent_recipients) || 0,
    drafts: Number(row.drafts) || 0,
    activeCampaigns: Number(row.active_campaigns) || 0,
    failedCampaigns: Number(row.failed_campaigns) || 0,
    acceptedEmails: Number(acceptedRows[0] && acceptedRows[0].accepted) || 0,
    recentSent: recentRows.map((item) => campaignRowToDto(item, { includeContent: false }))
  };
}

async function duplicateCampaign(pool, id, createdBy) {
  const source = await getCampaign(pool, id);
  if (!source) return null;
  return createCampaign(pool, {
    campaignName: `${source.campaignName} (Copy)`.slice(0, 255),
    subject: source.subject,
    category: source.category,
    content: source.content,
    audience: source.audience,
    selectedCategories: source.selectedCategories,
    filters: source.filters,
    createdBy
  });
}

async function deleteCampaign(pool, id) {
  const campaign = await getCampaign(pool, id);
  if (!campaign) return false;
  if (campaign.status === 'draft') {
    await pool.query('DELETE FROM mail_campaigns WHERE id = ?', [id]);
  } else {
    await pool.query('UPDATE mail_campaigns SET deleted_at = NOW() WHERE id = ?', [id]);
  }
  return true;
}

async function replaceRecipients(pool, campaignId, recipients) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.query('DELETE FROM mail_campaign_recipients WHERE campaign_id = ?', [campaignId]);
    const chunkSize = 250;
    for (let index = 0; index < recipients.length; index += chunkSize) {
      const chunk = recipients.slice(index, index + chunkSize);
      const placeholders = chunk.map(() => '(?,?,?,?,?,?,?,?,?,?)').join(',');
      const params = [];
      chunk.forEach((recipient) => {
        params.push(
          campaignId,
          recipient.recipientType || 'user',
          recipient.recipientRef || null,
          recipient.name || null,
          recipient.email,
          recipient.department || null,
          recipient.roleOrCourse || null,
          recipient.batch || null,
          'queued',
          1
        );
      });
      await connection.query(
        `INSERT INTO mail_campaign_recipients
          (campaign_id, recipient_type, recipient_ref, name, email, department, role_or_course, batch, status, retryable)
         VALUES ${placeholders}
         ON DUPLICATE KEY UPDATE
           name = VALUES(name), department = VALUES(department), role_or_course = VALUES(role_or_course),
           batch = VALUES(batch), status = 'queued', error_message = NULL, retryable = 1`,
        params
      );
    }
    await connection.commit();
  } catch (error) {
    try { await connection.rollback(); } catch { /* ignore */ }
    throw error;
  } finally {
    connection.release();
  }
}

async function getCampaignRecipients(pool, campaignId, options = {}) {
  const page = Math.max(1, Number(options.page) || 1);
  const pageSize = Math.min(100, Math.max(5, Number(options.pageSize) || 25));
  const offset = (page - 1) * pageSize;
  const where = ['campaign_id = ?'];
  const params = [campaignId];
  if (options.status && options.status !== 'all') {
    where.push('status = ?');
    params.push(options.status);
  }
  const whereSql = `WHERE ${where.join(' AND ')}`;
  const [countRows] = await pool.query(`SELECT COUNT(*) AS total FROM mail_campaign_recipients ${whereSql}`, params);
  const [rows] = await pool.query(
    `SELECT * FROM mail_campaign_recipients ${whereSql} ORDER BY name ASC, id ASC LIMIT ? OFFSET ?`,
    [...params, pageSize, offset]
  );
  return {
    recipients: rows.map(recipientRowToDto),
    total: Number(countRows[0] && countRows[0].total) || 0,
    page,
    pageSize
  };
}

async function getCampaignStatusCounts(pool, campaignId) {
  const maxRetries = Math.max(1, Number(process.env.MAIL_MAX_RETRIES) || 3);
  const [rows] = await pool.query(
    `SELECT status, COUNT(*) AS total,
            SUM(CASE WHEN status = 'failed' AND retryable = 1 AND attempts < ? THEN 1 ELSE 0 END) AS retryable_failed
     FROM mail_campaign_recipients
     WHERE campaign_id = ?
     GROUP BY status`,
    [maxRetries, campaignId]
  );
  const counts = {
    pending: 0,
    queued: 0,
    sending: 0,
    accepted: 0,
    failed: 0,
    skipped: 0,
    unsubscribed: 0,
    retryableFailed: 0
  };
  rows.forEach((row) => {
    counts[row.status] = Number(row.total) || 0;
    counts.retryableFailed += Number(row.retryable_failed) || 0;
  });
  const total = Object.values(counts).reduce((sum, value) => sum + value, 0) - counts.retryableFailed;
  const remaining = counts.pending + counts.queued + counts.sending + counts.retryableFailed;
  return { counts, total, remaining };
}

async function refreshCampaignStatus(pool, campaignId) {
  const status = await getCampaignStatusCounts(pool, campaignId);
  const campaign = await getCampaign(pool, campaignId);
  if (!campaign) return status;
  const processed = status.counts.accepted + status.counts.failed + status.counts.skipped + status.counts.unsubscribed;
  let nextStatus = campaign.status;
  if (status.remaining > 0) {
    nextStatus = status.counts.accepted > 0 ? 'sending' : 'queued';
  } else if (processed > 0) {
    if (status.counts.accepted === 0) nextStatus = 'failed';
    else if (status.counts.failed > 0) nextStatus = 'partial';
    else nextStatus = 'sent';
  }
  const updates = { status: nextStatus, recipientCount: status.total };
  if (['sent', 'partial', 'failed'].includes(nextStatus)) updates.sentAt = new Date();
  await updateCampaign(pool, campaignId, updates);
  return { ...status, campaignStatus: nextStatus };
}

async function getRecipientsForProcessing(pool, campaignId, limit) {
  const [rows] = await pool.query(
    `SELECT id FROM mail_campaign_recipients
     WHERE campaign_id = ?
       AND attempts < ?
       AND (
         status = 'queued'
         OR (status = 'failed' AND retryable = 1 AND (next_attempt_at IS NULL OR next_attempt_at <= NOW()))
       )
     ORDER BY id ASC
     LIMIT ?`,
    [campaignId, Math.max(1, Number(process.env.MAIL_MAX_RETRIES) || 3), limit]
  );
  return rows.map((row) => Number(row.id));
}

async function claimRecipient(pool, recipientId) {
  const [result] = await pool.query(
    `UPDATE mail_campaign_recipients
     SET status = 'sending', attempts = attempts + 1, last_attempt_at = NOW()
     WHERE id = ? AND attempts < ?
       AND (
         status = 'queued'
         OR (status = 'failed' AND retryable = 1 AND (next_attempt_at IS NULL OR next_attempt_at <= NOW()))
       )`,
    [recipientId, Math.max(1, Number(process.env.MAIL_MAX_RETRIES) || 3)]
  );
  return result.affectedRows === 1;
}

async function getRecipient(pool, recipientId) {
  const [rows] = await pool.query('SELECT * FROM mail_campaign_recipients WHERE id = ? LIMIT 1', [recipientId]);
  return rows.length > 0 ? rows[0] : null;
}

async function markRecipientAccepted(pool, recipientId, messageId, providerResponse) {
  await pool.query(
    `UPDATE mail_campaign_recipients
     SET status = 'accepted', provider_message_id = ?, provider_response = ?,
         error_message = NULL, retryable = 0, sent_at = NOW()
     WHERE id = ?`,
    [messageId || null, providerResponse || null, recipientId]
  );
}

async function markRecipientFailed(pool, recipientId, errorMessage, retryable) {
  const [rows] = await pool.query('SELECT attempts FROM mail_campaign_recipients WHERE id = ? LIMIT 1', [recipientId]);
  const attempts = Math.max(1, Number(rows[0] && rows[0].attempts) || 1);
  const delaySeconds = Math.min(3600, 30 * Math.pow(2, Math.max(0, attempts - 1)));
  await pool.query(
    `UPDATE mail_campaign_recipients
     SET status = 'failed', error_message = ?, retryable = ?,
         next_attempt_at = DATE_ADD(NOW(), INTERVAL ? SECOND)
     WHERE id = ?`,
    [String(errorMessage || '').slice(0, 2000), retryable ? 1 : 0, delaySeconds, recipientId]
  );
}

async function markRecipientSkipped(pool, recipientId, reason) {
  await pool.query(
    `UPDATE mail_campaign_recipients
     SET status = 'unsubscribed', error_message = ?, retryable = 0
     WHERE id = ?`,
    [String(reason || 'Recipient unsubscribed').slice(0, 2000), recipientId]
  );
}

async function retryFailedRecipients(pool, campaignId) {
  const [result] = await pool.query(
    `UPDATE mail_campaign_recipients
     SET status = 'queued', attempts = 0, next_attempt_at = NULL, error_message = NULL
     WHERE campaign_id = ? AND status = 'failed' AND retryable = 1`,
    [campaignId]
  );
  return result.affectedRows || 0;
}

async function getReadyCampaignIds(pool, limit) {
  const [rows] = await pool.query(
    `SELECT DISTINCT c.id
     FROM mail_campaigns c
     INNER JOIN mail_campaign_recipients r ON r.campaign_id = c.id
     WHERE c.deleted_at IS NULL
       AND c.status IN ('queued','sending')
       AND r.attempts < ?
       AND (
         r.status = 'queued'
         OR (r.status = 'failed' AND r.retryable = 1 AND (r.next_attempt_at IS NULL OR r.next_attempt_at <= NOW()))
       )
     ORDER BY c.id ASC
     LIMIT ?`,
    [Math.max(1, Number(process.env.MAIL_MAX_RETRIES) || 3), limit]
  );
  return rows.map((row) => Number(row.id));
}

async function addSuppression(pool, email, reason, campaignId) {
  await pool.query(
    `INSERT INTO mail_suppressions (email, reason, source_campaign_id)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE reason = VALUES(reason), source_campaign_id = VALUES(source_campaign_id)`,
    [String(email || '').toLowerCase().trim(), String(reason || 'unsubscribed').slice(0, 255), campaignId || null]
  );
}

async function isSuppressed(pool, email) {
  try {
    const [rows] = await pool.query('SELECT id FROM mail_suppressions WHERE email = ? LIMIT 1', [String(email || '').toLowerCase().trim()]);
    return rows.length > 0;
  } catch {
    return false;
  }
}

async function addEvent(pool, campaignId, recipientId, eventType, detail) {
  try {
    await pool.query(
      'INSERT INTO mail_campaign_events (campaign_id, recipient_id, event_type, detail) VALUES (?, ?, ?, ?)',
      [campaignId, recipientId || null, String(eventType || '').slice(0, 64), String(detail || '').slice(0, 4000)]
    );
  } catch {
    /* audit logging must never block sending */
  }
}

async function getTodayAcceptedCount(pool) {
  try {
    const [rows] = await pool.query(
      `SELECT COUNT(*) AS total FROM mail_campaign_recipients
       WHERE status = 'accepted' AND DATE(sent_at) = CURDATE()`
    );
    return Number(rows[0] && rows[0].total) || 0;
  } catch {
    return 0;
  }
}

module.exports = {
  safeJsonParse,
  generateCampaignCode,
  campaignRowToDto,
  recipientRowToDto,
  ensureMailSchema,
  createCampaign,
  updateCampaign,
  getCampaign,
  listCampaigns,
  getStats,
  duplicateCampaign,
  deleteCampaign,
  replaceRecipients,
  getCampaignRecipients,
  getCampaignStatusCounts,
  refreshCampaignStatus,
  getRecipientsForProcessing,
  claimRecipient,
  getRecipient,
  markRecipientAccepted,
  markRecipientFailed,
  markRecipientSkipped,
  retryFailedRecipients,
  getReadyCampaignIds,
  addSuppression,
  isSuppressed,
  addEvent,
  getTodayAcceptedCount
};
