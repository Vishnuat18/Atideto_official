const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { authenticateAdmin, authenticateWorker } = require('../authTokens.cjs');
const repo = require('./repository.cjs');
const recipientService = require('./recipients.cjs');
const studentSync = require('./studentSync.cjs');
const sender = require('./sender.cjs');
const { renderEmailHtml, renderEmailText, normalizeBlocks, escapeHtml } = require('./html.cjs');
const { buildRecipientVariables, sampleVariables } = require('./personalize.cjs');
const { verifyUnsubscribeToken, buildUnsubscribeUrl } = require('./unsubscribe.cjs');
const { buildOfferLetterEmail, decodePdfAttachment } = require('./offerLetter.cjs');

const PREVIEW_LOGO_CANDIDATES = [
  path.resolve(__dirname, '../../src/assets/atideto/email-logo.png'),
  path.resolve(__dirname, '../../src/assets/atideto/logo.png')
];
let previewLogoCache;

function previewLogoUrl() {
  if (previewLogoCache !== undefined) return previewLogoCache;
  try {
    const logoPath = PREVIEW_LOGO_CANDIDATES.find((candidate) => fs.existsSync(candidate));
    previewLogoCache = logoPath
      ? `data:image/png;base64,${fs.readFileSync(logoPath).toString('base64')}`
      : '';
  } catch {
    previewLogoCache = '';
  }
  return previewLogoCache;
}

const ASSET_MIME_BY_EXTENSION = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  m4v: 'video/x-m4v',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  csv: 'text/csv',
  zip: 'application/zip',
  rtf: 'application/rtf',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odp: 'application/vnd.oasis.opendocument.presentation'
};
const ASSET_MAX_BYTES = Number(process.env.MAIL_ASSET_MAX_BYTES) || 30 * 1024 * 1024;

function readRequestBody(req, maxBytes) {
  if (Buffer.isBuffer(req.body)) return Promise.resolve(req.body);
  if (typeof req.body === 'string') return Promise.resolve(Buffer.from(req.body));
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let failed = false;
    const onData = (chunk) => {
      if (failed) return;
      total += chunk.length;
      if (total > maxBytes) {
        failed = true;
        req.off('data', onData);
        req.resume();
        const error = new Error(`File is too large. Maximum size is ${Math.floor(maxBytes / (1024 * 1024))} MB.`);
        error.statusCode = 413;
        reject(error);
        return;
      }
      chunks.push(chunk);
    };
    req.on('data', onData);
    req.on('end', () => {
      if (!failed) resolve(Buffer.concat(chunks));
    });
    req.on('error', reject);
  });
}

function publicAssetBaseUrl(req) {
  const configured = String(process.env.MAIL_APP_URL || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\//i.test(configured)) return configured;
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:5000').split(',')[0].trim();
  return `${proto}://${host}`;
}

function sendAsset(res, asset) {
  const fileName = String(asset.file_name || 'asset').replace(/["\\\r\n]/g, '_').slice(0, 180);
  const headers = {
    'Content-Type': asset.mime_type,
    'Content-Length': String(asset.size_bytes),
    'Content-Disposition': `inline; filename="${fileName}"`,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Access-Control-Allow-Origin': '*',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'X-Content-Type-Options': 'nosniff'
  };
  if (typeof res.status === 'function' && typeof res.send === 'function') {
    res.status(200).set(headers).send(asset.data);
    return;
  }
  if (!res.headersSent && typeof res.writeHead === 'function') res.writeHead(200, headers);
  res.end(asset.data);
}

const ALLOWED_CATEGORIES = new Set([
  'festival',
  'announcement',
  'invitation',
  'academic',
  'placement',
  'general',
  'custom'
]);

const ALLOWED_STATUSES = new Set([
  'all',
  'draft',
  'queued',
  'sending',
  'sent',
  'partial',
  'failed',
  'scheduled',
  'cancelled'
]);

function clean(value, maxLength = 5000) {
  return String(value == null ? '' : value).replace(/\u0000/g, '').slice(0, maxLength);
}

function normalizeCategory(value) {
  const category = String(value || '').toLowerCase().trim();
  return ALLOWED_CATEGORIES.has(category) ? category : 'custom';
}

function normalizeContent(value) {
  if (!value) return { blocks: [] };
  if (Array.isArray(value)) return { blocks: normalizeBlocks(value) };
  if (value && typeof value === 'object') return { blocks: normalizeBlocks(value) };
  return { blocks: [] };
}

function hasSendableContent(content) {
  const blocks = normalizeBlocks(content);
  return blocks.some((block) => {
    if (block.type === 'text') return Boolean(String(block.heading || '').trim() || String(block.body || '').trim());
    if (block.type === 'image') return Boolean(block.url);
    if (block.type === 'button') return Boolean(block.text && block.url);
    if (block.type === 'video') return Boolean(block.videoUrl);
    if (block.type === 'document') return Boolean(block.url);
    if (block.type === 'divider') return true;
    return false;
  });
}

function buildAudience(input) {
  if (!input || typeof input !== 'object') return null;
  return {
    categories: recipientService.normalizeCategories(input.categories),
    filters: input.filters && typeof input.filters === 'object' ? input.filters : {},
    selectionMode: String(input.selectionMode || 'all').toLowerCase() === 'manual' ? 'manual' : 'all',
    includedEmails: Array.isArray(input.includedEmails) ? input.includedEmails : [],
    excludedEmails: Array.isArray(input.excludedEmails) ? input.excludedEmails : [],
    extraEmails: Array.isArray(input.extraEmails) ? input.extraEmails : []
  };
}

function sendHtml(res, statusCode, html) {
  if (typeof res.status === 'function' && typeof res.send === 'function') {
    res.status(statusCode).set('Content-Type', 'text/html; charset=utf-8').send(html);
    return;
  }
  if (!res.headersSent && typeof res.writeHead === 'function') {
    res.writeHead(statusCode, {
      'Content-Type': 'text/html; charset=utf-8',
      'Access-Control-Allow-Origin': process.env.CORS_ORIGIN || '*',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src * data:; base-uri 'none'; form-action 'self'"
    });
  }
  if (typeof res.end === 'function') res.end(html);
}

function renderUnsubscribePage({ ok, message, email }) {
  const color = ok ? '#0F9D58' : '#D2042D';
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${ok ? 'Unsubscribed' : 'Unsubscribe failed'} | Atideto Technologies</title></head>
<body style="margin:0;background:#F4F7FB;font-family:Arial,Helvetica,sans-serif;color:#0F172A;">
  <div style="max-width:520px;margin:64px auto;padding:0 20px;">
    <div style="background:#fff;border:1px solid #E2E8F0;border-radius:14px;padding:36px;text-align:center;">
      <div style="display:inline-block;padding:8px 14px;border-radius:999px;background:${color};color:#fff;font-size:12px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;">${ok ? 'Unsubscribed' : 'Failed'}</div>
      <h1 style="font-size:22px;margin:22px 0 12px;">${escapeHtml(message)}</h1>
      ${email ? `<p style="font-size:13px;color:#64748B;line-height:1.7;margin:0;">${escapeHtml(email)}</p>` : ''}
      <p style="font-size:13px;color:#64748B;line-height:1.7;margin:22px 0 0;">Atideto Technologies</p>
    </div>
  </div>
</body></html>`;
}

async function handleUnsubscribe(pool, req, res, parsedUrl) {
  try {
    const token = parsedUrl.searchParams.get('token') || '';
    const payload = verifyUnsubscribeToken(token);
    if (!payload) {
      sendHtml(res, 400, renderUnsubscribePage({
        ok: false,
        message: 'This unsubscribe link is invalid or has expired.'
      }));
      return true;
    }
    await repo.ensureMailSchema(pool);
    await repo.addSuppression(pool, payload.email, 'unsubscribed', payload.campaignId || null);
    if (payload.campaignId) {
      await pool.query(
        `UPDATE mail_campaign_recipients
         SET status = 'unsubscribed', retryable = 0, error_message = 'Recipient unsubscribed'
         WHERE campaign_id = ? AND LOWER(email) = LOWER(?) AND status IN ('pending','queued','failed')`,
        [payload.campaignId, payload.email]
      );
      await repo.addEvent(pool, payload.campaignId, null, 'unsubscribe', payload.email);
    }
    sendHtml(res, 200, renderUnsubscribePage({
      ok: true,
      message: 'You have been removed from future Atideto emails.',
      email: payload.email
    }));
    return true;
  } catch (error) {
    sendHtml(res, 500, renderUnsubscribePage({
      ok: false,
      message: 'We could not process this unsubscribe request. Please try again later.'
    }));
    return true;
  }
}

async function ensureCloudStudentsSynced(pool) {
  try {
    const result = await studentSync.syncStudentsFromCloud(pool);
    if (!result.skipped) {
      console.log(
        `[MAIL-SYNC] Cloud students synced: ${result.synced} (${result.inserted} new, ${result.updated} updated)`
      );
    }
  } catch (error) {
    console.warn(`[MAIL-SYNC] Cloud student sync skipped: ${error.message}`);
  }
}

function requireAdmin(req, res, sendJson) {
  const auth = authenticateAdmin(req);
  if (!auth.ok) {
    sendJson(res, auth.status || 401, { success: false, error: auth.error });
    return null;
  }
  return auth;
}

function parsePagination(parsedUrl, defaultPageSize = 25) {
  return {
    page: Math.max(1, Number(parsedUrl.searchParams.get('page')) || 1),
    pageSize: Math.min(100, Math.max(5, Number(parsedUrl.searchParams.get('pageSize')) || defaultPageSize))
  };
}

async function handleMailRoutes(req, res, parsedUrl, method, deps) {
  const { sendJson, parseBody, getPool } = deps;
  const pathname = parsedUrl.pathname;
  if (!pathname.startsWith('/api/mail')) return false;

  const relativePath = pathname.replace(/^\/api\/mail\/?/, '').replace(/\/+$/, '');
  const parts = relativePath ? relativePath.split('/') : [];
  const resource = parts[0] || '';
  const resourceId = parts[1] || '';
  const action = parts[2] || '';

  if (resource === 'unsubscribe') {
    return await handleUnsubscribe(getPool(), req, res, parsedUrl);
  }

  // Stateless Zoho Mail endpoints (do not depend on MySQL availability)
  if (resource === 'provider-status' && method === 'GET') {
    const auth = requireAdmin(req, res, sendJson);
    if (!auth) return true;
    const status = sender.getProviderStatus();
    const shouldVerify = ['1', 'true', 'yes'].includes(
      String(parsedUrl.searchParams.get('verify') || '').toLowerCase()
    );
    if (shouldVerify) {
      const check = await sender.verifyConnection();
      status.verified = check.ok;
      status.verifyError = check.ok ? '' : check.error || 'Zoho Mail verification failed.';
    }
    sendJson(res, 200, { success: true, provider: status });
    return true;
  }

  if (resource === 'render' && method === 'POST') {
    const auth = requireAdmin(req, res, sendJson);
    if (!auth) return true;
    if (Number(req.headers['content-length'] || 0) > 1_000_000) {
      sendJson(res, 413, { success: false, error: 'Request body is too large.' });
      return true;
    }
    try {
      const body = await parseBody(req);
      const subject = clean(body.subject, 255).trim() || 'Atideto Technologies';
      const content = normalizeContent(body.content);
      const variables = body.variables && typeof body.variables === 'object' ? body.variables : sampleVariables();
      const html = renderEmailHtml({
        subject,
        content,
        unsubscribeUrl: buildUnsubscribeUrl('preview@example.com', 0),
        variables,
        logoUrl: previewLogoUrl()
      });
      const text = renderEmailText({
        subject,
        content,
        unsubscribeUrl: buildUnsubscribeUrl('preview@example.com', 0),
        variables
      });
      sendJson(res, 200, { success: true, html, text });
    } catch (error) {
      sendJson(res, error.statusCode || 500, { success: false, error: error.message || 'Render failed.' });
    }
    return true;
  }

  if (resource === 'test' && method === 'POST') {
    const auth = requireAdmin(req, res, sendJson);
    if (!auth) return true;
    if (Number(req.headers['content-length'] || 0) > 1_000_000) {
      sendJson(res, 413, { success: false, error: 'Request body is too large.' });
      return true;
    }
    try {
      if (!sender.isProviderConfigured()) {
        sendJson(res, 503, {
          success: false,
          error: 'Zoho Mail SMTP is not configured. Add SMTP_USER and SMTP_PASS (and SMTP_HOST) to the server environment.'
        });
        return true;
      }
      const body = await parseBody(req);
      const content = normalizeContent(body.content && body.content.blocks && body.content.blocks.length > 0
        ? body.content
        : {
            blocks: [
              {
                type: 'text',
                heading: 'Test email from Atideto ERP',
                body: 'This is a test email sent via Zoho Mail from the Atideto ERP. If you can read this, the Zoho Mail SMTP integration is working.'
              },
              { type: 'button', text: 'Open Atideto', url: process.env.MAIL_WEBSITE_URL || 'https://www.atideto.in', style: 'primary', align: 'center' }
            ]
          });
      const to = auth.user.email;
      const variables = buildRecipientVariables({
        name: auth.user.name,
        email: to,
        recipient_type: 'administrators'
      });
      const result = await sender.sendTestEmail({
        to,
        subject: clean(body.subject, 255).trim() || 'Atideto ERP - Zoho Mail Delivery Test',
        content,
        variables
      });
      sendJson(res, 200, {
        success: true,
        messageId: result.messageId,
        response: result.response,
        accepted: result.accepted,
        rejected: result.rejected
      });
    } catch (error) {
      sendJson(res, error.statusCode || 500, { success: false, error: error.message || 'Test email failed.' });
    }
    return true;
  }

  if (resource === 'offer-letters' && resourceId === 'send' && method === 'POST') {
    const auth = requireAdmin(req, res, sendJson);
    if (!auth) return true;
    if (Number(req.headers['content-length'] || 0) > 4_500_000) {
      sendJson(res, 413, { success: false, error: 'Offer letter payload is too large (max 4.5 MB).' });
      return true;
    }
    try {
      if (!sender.isProviderConfigured()) {
        sendJson(res, 503, {
          success: false,
          error: 'Zoho Mail SMTP is not configured. Add your Zoho Mail SMTP_USER and SMTP_PASS in the server environment before sending offer letters.'
        });
        return true;
      }
      const body = await parseBody(req);
      const email = recipientService.normalizeEmail(body.email);
      if (!recipientService.isValidEmail(email)) {
        sendJson(res, 400, { success: false, error: 'A valid recipient email address is required.' });
        return true;
      }
      const pdfAttachment = decodePdfAttachment(
        body.pdfBase64,
        body.pdfFilename,
        body.studentName
      );
      if (!pdfAttachment) {
        sendJson(res, 400, { success: false, error: 'Offer letter PDF attachment is required.' });
        return true;
      }
      const rendered = buildOfferLetterEmail({
        studentName: body.studentName,
        email,
        collegeName: body.collegeName,
        domain: body.domain,
        duration: body.duration,
        startDate: body.startDate,
        endDate: body.endDate,
        mode: body.mode,
        offerLetterNo: body.offerLetterNo,
        issueDate: body.issueDate,
        salutation: body.salutation,
        subject: body.subject,
        message: body.message,
        pdfFilename: pdfAttachment.filename
      });
      const result = await sender.dispatchMail({
        to: email,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        attachments: [pdfAttachment]
      });
      sendJson(res, 200, {
        success: true,
        email,
        offerLetterNo: clean(body.offerLetterNo, 100).trim(),
        messageId: result.messageId,
        response: result.response,
        accepted: result.accepted,
        rejected: result.rejected
      });
    } catch (error) {
      sendJson(res, error.statusCode || 500, {
        success: false,
        error: error.message || 'Could not send offer letter email.'
      });
    }
    return true;
  }

  let pool;
  try {
    pool = getPool();
    await repo.ensureMailSchema(pool);
  } catch (error) {
    sendJson(res, 503, { success: false, error: `Mail database is unavailable: ${error.message}` });
    return true;
  }

  if (resource === 'assets' && resourceId && method === 'GET') {
    try {
      const [rows] = await pool.query(
        'SELECT id, file_name, mime_type, size_bytes, data FROM mail_assets WHERE id = ? LIMIT 1',
        [resourceId]
      );
      if (!rows.length) {
        sendJson(res, 404, { success: false, error: 'Asset not found.' });
        return true;
      }
      sendAsset(res, rows[0]);
    } catch (error) {
      sendJson(res, 500, { success: false, error: 'Asset could not be loaded.' });
    }
    return true;
  }

  if (resource === 'worker' && resourceId === 'process' && method === 'POST') {
    const workerAuth = authenticateWorker(req);
    if (!workerAuth.ok) {
      sendJson(res, 401, { success: false, error: workerAuth.error });
      return true;
    }
    const body = await parseBody(req).catch(() => ({}));
    const result = await sender.processMailQueue(pool, {
      campaignId: body.campaignId ? Number(body.campaignId) : null,
      limit: body.limit ? Number(body.limit) : undefined
    });
    sendJson(res, 200, { success: true, result });
    return true;
  }

  const auth = requireAdmin(req, res, sendJson);
  if (!auth) return true;

  if (resource === 'assets' && !resourceId && method === 'POST') {
    const contentLength = Number(req.headers['content-length'] || 0);
    if (contentLength > ASSET_MAX_BYTES) {
      sendJson(res, 413, {
        success: false,
        error: `File is too large. Maximum size is ${Math.floor(ASSET_MAX_BYTES / (1024 * 1024))} MB.`
      });
      return true;
    }
    const rawFileName = path.basename(clean(parsedUrl.searchParams.get('fileName'), 255).replace(/\\/g, '/'));
    const extension = String(rawFileName.split('.').pop() || '').toLowerCase();
    const mimeType = ASSET_MIME_BY_EXTENSION[extension];
    if (!rawFileName || !mimeType) {
      sendJson(res, 400, {
        success: false,
        error: 'Unsupported file type. Upload a PNG, JPG, GIF, WebP, MP4, WebM, PDF, Office, TXT, CSV, ZIP, RTF, ODT, ODS, or ODP file.'
      });
      return true;
    }
    try {
      const data = await readRequestBody(req, ASSET_MAX_BYTES);
      if (!data.length) {
        sendJson(res, 400, { success: false, error: 'The uploaded file is empty.' });
        return true;
      }
      const id = crypto.randomBytes(18).toString('hex');
      const fileName = rawFileName.slice(0, 255);
      await pool.query(
        `INSERT INTO mail_assets (id, file_name, mime_type, size_bytes, data, created_by)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [id, fileName, mimeType, data.length, data, auth.user.email || null]
      );
      sendJson(res, 200, {
        success: true,
        asset: {
          id,
          url: `${publicAssetBaseUrl(req)}/api/mail/assets/${id}`,
          fileName,
          mimeType,
          size: data.length
        }
      });
    } catch (error) {
      sendJson(res, error.statusCode || 500, {
        success: false,
        error: error.statusCode ? error.message : 'The file could not be uploaded.'
      });
    }
    return true;
  }

  if (Number(req.headers['content-length'] || 0) > 1_000_000) {
    sendJson(res, 413, { success: false, error: 'Request body is too large.' });
    return true;
  }

  try {
    if (resource === 'stats' && method === 'GET') {
      const stats = await repo.getStats(pool);
      sendJson(res, 200, { success: true, stats });
      return true;
    }

    if (resource === 'recipient-filters' && method === 'GET') {
      await ensureCloudStudentsSynced(pool);
      const filters = await recipientService.getRecipientFilters(pool);
      sendJson(res, 200, { success: true, filters });
      return true;
    }

    if (resource === 'recipients' && resourceId === 'resolve' && method === 'POST') {
      await ensureCloudStudentsSynced(pool);
      const body = await parseBody(req);
      const resolved = await recipientService.resolveRecipients(pool, buildAudience(body.audience || body));
      sendJson(res, 200, {
        success: true,
        total: resolved.total,
        byCategory: resolved.byCategory,
        sample: resolved.recipients.slice(0, 10),
        audience: resolved.audience
      });
      return true;
    }

    if (resource === 'recipients' && method === 'GET') {
      await ensureCloudStudentsSynced(pool);
      const filters = {};
      [
        'studentDepartment',
        'studentCourse',
        'studentGradYear',
        'studentBatch',
        'studentStatus',
        'staffDepartment',
        'staffRole',
        'staffStatus'
      ].forEach((key) => {
        filters[key] = parsedUrl.searchParams.get(key) || '';
      });
      const audience = {
        categories: parsedUrl.searchParams.get('categories') || 'students',
        filters,
        selectionMode: 'all',
        excludedEmails: (parsedUrl.searchParams.get('excludedEmails') || '')
          .split(',')
          .map((email) => email.trim())
          .filter(Boolean),
        extraEmails: (parsedUrl.searchParams.get('extraEmails') || '')
          .split(',')
          .map((email) => email.trim())
          .filter(Boolean)
      };
      const result = await recipientService.listRecipients(pool, {
        ...audience,
        search: parsedUrl.searchParams.get('search') || '',
        ...parsePagination(parsedUrl, 25)
      });
      sendJson(res, 200, { success: true, ...result });
      return true;
    }

    if (resource === 'campaigns' && !resourceId) {
      if (method === 'GET') {
        const status = String(parsedUrl.searchParams.get('status') || 'all');
        const result = await repo.listCampaigns(pool, {
          status: ALLOWED_STATUSES.has(status) ? status : 'all',
          search: parsedUrl.searchParams.get('search') || '',
          ...parsePagination(parsedUrl, 10)
        });
        sendJson(res, 200, { success: true, ...result });
        return true;
      }
      if (method === 'POST') {
        const body = await parseBody(req);
        const campaignName = clean(body.campaignName || body.campaign_name, 255).trim();
        const subject = clean(body.subject, 255).trim();
        if (!campaignName) {
          sendJson(res, 400, { success: false, error: 'Campaign name is required.' });
          return true;
        }
        const content = normalizeContent(body.content);
        const audience = buildAudience(body.audience);
        const variables = sampleVariables();
        const html = renderEmailHtml({ subject: subject || campaignName, content, unsubscribeUrl: '', variables, logoUrl: previewLogoUrl() });
        const text = renderEmailText({ subject: subject || campaignName, content, unsubscribeUrl: '', variables });
        const campaign = await repo.createCampaign(pool, {
          campaignName,
          subject: subject || campaignName,
          category: normalizeCategory(body.category),
          content,
          audience,
          generatedHtml: html,
          generatedText: text,
          selectedCategories: audience ? audience.categories : [],
          filters: audience ? audience.filters : {},
          createdBy: auth.user.email
        });
        sendJson(res, 200, { success: true, campaign });
        return true;
      }
    }

    if (resource === 'campaigns' && resourceId) {
      const campaignId = Number(resourceId);
      if (!Number.isFinite(campaignId) || campaignId <= 0) {
        sendJson(res, 400, { success: false, error: 'Invalid campaign id.' });
        return true;
      }

      if (!action && method === 'GET') {
        const campaign = await repo.getCampaign(pool, campaignId);
        if (!campaign) {
          sendJson(res, 404, { success: false, error: 'Campaign not found.' });
          return true;
        }
        const status = await repo.getCampaignStatusCounts(pool, campaignId);
        sendJson(res, 200, { success: true, campaign, status });
        return true;
      }

      if (!action && method === 'PUT') {
        const existing = await repo.getCampaign(pool, campaignId);
        if (!existing) {
          sendJson(res, 404, { success: false, error: 'Campaign not found.' });
          return true;
        }
        if (existing.status !== 'draft') {
          sendJson(res, 409, { success: false, error: 'Only draft campaigns can be edited.' });
          return true;
        }
        const body = await parseBody(req);
        const campaignName = body.campaignName !== undefined
          ? clean(body.campaignName, 255).trim()
          : existing.campaignName;
        if (!campaignName) {
          sendJson(res, 400, { success: false, error: 'Campaign name is required.' });
          return true;
        }
        const subject = body.subject !== undefined ? clean(body.subject, 255).trim() : existing.subject;
        const content = body.content !== undefined ? normalizeContent(body.content) : existing.content;
        const audience = body.audience !== undefined ? buildAudience(body.audience) : existing.audience;
        const category = body.category !== undefined ? normalizeCategory(body.category) : existing.category;
        const variables = sampleVariables();
        const html = renderEmailHtml({ subject: subject || campaignName, content, unsubscribeUrl: '', variables, logoUrl: previewLogoUrl() });
        const text = renderEmailText({ subject: subject || campaignName, content, unsubscribeUrl: '', variables });
        const campaign = await repo.updateCampaign(pool, campaignId, {
          campaignName,
          subject: subject || campaignName,
          category,
          content,
          audience,
          generatedHtml: html,
          generatedText: text,
          selectedCategories: audience ? audience.categories : [],
          filters: audience ? audience.filters : {}
        });
        sendJson(res, 200, { success: true, campaign });
        return true;
      }

      if (!action && method === 'DELETE') {
        const deleted = await repo.deleteCampaign(pool, campaignId);
        if (!deleted) {
          sendJson(res, 404, { success: false, error: 'Campaign not found.' });
          return true;
        }
        sendJson(res, 200, { success: true });
        return true;
      }

      if (action === 'duplicate' && method === 'POST') {
        const campaign = await repo.duplicateCampaign(pool, campaignId, auth.user.email);
        if (!campaign) {
          sendJson(res, 404, { success: false, error: 'Campaign not found.' });
          return true;
        }
        sendJson(res, 200, { success: true, campaign });
        return true;
      }

      if (action === 'status' && method === 'GET') {
        const campaign = await repo.getCampaign(pool, campaignId);
        if (!campaign) {
          sendJson(res, 404, { success: false, error: 'Campaign not found.' });
          return true;
        }
        const status = await repo.getCampaignStatusCounts(pool, campaignId);
        sendJson(res, 200, {
          success: true,
          campaignStatus: campaign.status,
          recipientCount: campaign.recipientCount,
          ...status
        });
        return true;
      }

      if (action === 'recipients' && method === 'GET') {
        const result = await repo.getCampaignRecipients(pool, campaignId, {
          status: parsedUrl.searchParams.get('status') || 'all',
          ...parsePagination(parsedUrl, 25)
        });
        sendJson(res, 200, { success: true, ...result });
        return true;
      }

      if (action === 'retry-failed' && method === 'POST') {
        const campaign = await repo.getCampaign(pool, campaignId);
        if (!campaign) {
          sendJson(res, 404, { success: false, error: 'Campaign not found.' });
          return true;
        }
        const queued = await repo.retryFailedRecipients(pool, campaignId);
        if (queued > 0) {
          await repo.updateCampaign(pool, campaignId, { status: 'queued', lastError: null });
          await repo.addEvent(pool, campaignId, null, 'retry_requested', `${queued} recipients`);
        }
        sendJson(res, 200, { success: true, queued });
        return true;
      }

      if (action === 'send' && method === 'POST') {
        const body = await parseBody(req);
        const campaign = await repo.getCampaign(pool, campaignId);
        if (!campaign) {
          sendJson(res, 404, { success: false, error: 'Campaign not found.' });
          return true;
        }
        if (campaign.status !== 'draft') {
          sendJson(res, 409, {
            success: false,
            error: 'This campaign has already been queued or sent. Use Duplicate to create a new campaign.'
          });
          return true;
        }
        if (!String(campaign.subject || '').trim()) {
          sendJson(res, 400, { success: false, error: 'Email subject is required before sending.' });
          return true;
        }
        if (!hasSendableContent(campaign.content)) {
          sendJson(res, 400, { success: false, error: 'Add at least one content block before sending.' });
          return true;
        }
        if (!sender.isProviderConfigured()) {
          sendJson(res, 503, {
            success: false,
            error: 'Zoho Mail provider is not configured. Add SMTP_USER and SMTP_PASS (and SMTP_HOST) to the server environment before sending.'
          });
          return true;
        }

        const dailyLimit = Number(process.env.MAIL_DAILY_LIMIT) || 0;
        if (dailyLimit > 0) {
          const sentToday = await repo.getTodayAcceptedCount(pool);
          if (sentToday >= dailyLimit) {
            sendJson(res, 429, {
              success: false,
              error: `The daily send limit of ${dailyLimit} has been reached. Try again tomorrow or increase MAIL_DAILY_LIMIT.`
            });
            return true;
          }
        }

        const audience = body.audience ? buildAudience(body.audience) : campaign.audience;
        if (!audience) {
          sendJson(res, 400, { success: false, error: 'Recipient audience is required.' });
          return true;
        }
        if (audience.selectionMode === 'manual' && audience.includedEmails.length === 0 && audience.extraEmails.length === 0) {
          sendJson(res, 400, { success: false, error: 'Select at least one recipient before sending.' });
          return true;
        }

        await ensureCloudStudentsSynced(pool);
        const resolved = await recipientService.resolveRecipients(pool, audience);
        if (resolved.total === 0) {
          sendJson(res, 400, { success: false, error: 'No valid recipients match the selected audience.' });
          return true;
        }

        const idempotencyKey = clean(body.idempotencyKey, 128).trim() || `send-${campaignId}-${Date.now()}`;
        const variables = sampleVariables();
        const html = renderEmailHtml({ subject: campaign.subject, content: campaign.content, unsubscribeUrl: '', variables, logoUrl: previewLogoUrl() });
        const text = renderEmailText({ subject: campaign.subject, content: campaign.content, unsubscribeUrl: '', variables });

        await repo.replaceRecipients(pool, campaignId, resolved.recipients);
        const updated = await repo.updateCampaign(pool, campaignId, {
          status: 'queued',
          audience,
          selectedCategories: audience.categories,
          filters: audience.filters,
          recipientCount: resolved.total,
          generatedHtml: html,
          generatedText: text,
          idempotencyKey,
          queuedAt: new Date(),
          lastError: null
        });
        await repo.addEvent(pool, campaignId, null, 'queued', `${resolved.total} recipients`);

        sendJson(res, 200, {
          success: true,
          campaign: updated,
          queued: resolved.total,
          byCategory: resolved.byCategory,
          message: 'Campaign queued. Delivery is processed by the background mail worker.'
        });
        return true;
      }
    }

    sendJson(res, 404, { success: false, error: 'Mail route not found or method unsupported.' });
    return true;
  } catch (error) {
    console.error('[MAIL-API]', error.message);
    sendJson(res, error.statusCode || 500, { success: false, error: error.message || 'Mail operation failed.' });
    return true;
  }
}

module.exports = { handleMailRoutes };

