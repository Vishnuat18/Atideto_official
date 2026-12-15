const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');
const repo = require('./repository.cjs');
const { renderEmailHtml, renderEmailText } = require('./html.cjs');
const { applyVariables, buildRecipientVariables, sampleVariables } = require('./personalize.cjs');
const { buildUnsubscribeUrl } = require('./unsubscribe.cjs');

let primaryTransport = null;
let fallbackTransport = null;
let cachedTransportKey = '';
let workerTimer = null;
let processing = false;

const ZOHO_REGIONS = new Set(['in', 'com', 'eu', 'com.au', 'jp', 'ca']);

function isPlaceholder(value) {
  const clean = String(value || '').trim().toLowerCase();
  if (!clean) return true;
  return (
    clean.startsWith('your_') ||
    clean.startsWith('replace_with_') ||
    clean.includes('your_zoho_') ||
    clean.includes('your_email@') ||
    clean === 'changeme'
  );
}

function pickEnv(...names) {
  for (const name of names) {
    const raw = process.env[name];
    if (raw === undefined || raw === null) continue;
    const trimmed = String(raw).trim();
    if (trimmed && !isPlaceholder(trimmed)) return trimmed;
  }
  return '';
}

function resolveZohoHost() {
  const explicitHost = pickEnv('ZOHO_SMTP_HOST', 'SMTP_HOST');
  if (explicitHost) return explicitHost;

  const regionRaw = String(process.env.ZOHO_REGION || 'in').trim().toLowerCase();
  const region = ZOHO_REGIONS.has(regionRaw) ? regionRaw : 'in';
  const accountType = String(process.env.ZOHO_ACCOUNT_TYPE || '').trim().toLowerCase();
  const prefix = accountType === 'pro' || accountType === 'org' || accountType === 'organization'
    ? 'smtppro'
    : 'smtp';
  return `${prefix}.zoho.${region}`;
}

function smtpConfig() {
  const user = pickEnv('ZOHO_MAIL_USER', 'SMTP_USER');
  const host = resolveZohoHost();
  const rawPass = pickEnv('ZOHO_MAIL_PASS', 'SMTP_PASS');
  const pass = host.toLowerCase().includes('gmail')
    ? rawPass.replace(/\s+/g, '')
    : rawPass;
  const primaryPort = Number(pickEnv('ZOHO_SMTP_PORT', 'SMTP_PORT')) || 465;
  const secureEnv = pickEnv('ZOHO_SMTP_SECURE', 'SMTP_SECURE').toLowerCase();
  const secure = secureEnv ? secureEnv === 'true' : primaryPort === 465;
  const explicitFrom = pickEnv('ZOHO_MAIL_FROM', 'SMTP_FROM');
  const replyTo = pickEnv('ZOHO_MAIL_REPLY_TO', 'SMTP_REPLY_TO');
  const isZoho = host.toLowerCase().includes('zoho.');
  const userDomain = user.includes('@') ? user.split('@').pop().toLowerCase() : 'atideto.in';

  return {
    provider: isZoho ? 'zoho' : 'smtp',
    isZoho,
    user,
    userDomain,
    pass,
    host,
    primaryPort,
    secure,
    configured: Boolean(user && pass),
    from: explicitFrom || `"Atideto Technologies" <${user || 'no-reply@atideto.in'}>`,
    replyTo
  };
}

function isProviderConfigured() {
  return smtpConfig().configured;
}

function getProviderStatus() {
  const config = smtpConfig();
  return {
    configured: config.configured,
    provider: config.provider,
    host: config.configured ? config.host : '',
    port: config.configured ? config.primaryPort : null,
    from: config.configured ? config.from : '',
    user: config.configured ? config.user : '',
    mode: config.isZoho ? 'zoho-smtp' : 'smtp'
  };
}

function ensureTransportCache(config) {
  const key = `${config.host}|${config.primaryPort}|${config.secure}|${config.user}|${config.pass}`;
  if (cachedTransportKey !== key) {
    primaryTransport = null;
    fallbackTransport = null;
    cachedTransportKey = key;
  }
}

function buildTransport(config, port, secure, requireTls) {
  const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
  return nodemailer.createTransport({
    name: config.userDomain || 'atideto.in',
    host: config.host,
    port,
    secure,
    requireTLS: requireTls,
    auth: { user: config.user, pass: config.pass },
    tls: {
      rejectUnauthorized: process.env.SMTP_TLS_REJECT_UNAUTHORIZED !== 'false',
      minVersion: 'TLSv1.2'
    },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 25000,
    ...(isServerless ? { pool: false } : { pool: true, maxConnections: 2, maxMessages: 50 })
  });
}

function getPrimaryTransport() {
  const config = smtpConfig();
  ensureTransportCache(config);
  if (!primaryTransport) {
    const requireTls = !config.secure && config.primaryPort === 587;
    primaryTransport = buildTransport(config, config.primaryPort, config.secure, requireTls);
  }
  return primaryTransport;
}

function getFallbackTransport() {
  const config = smtpConfig();
  ensureTransportCache(config);
  if (!fallbackTransport) {
    if (config.primaryPort === 587) {
      fallbackTransport = buildTransport(config, 465, true, false);
    } else {
      fallbackTransport = buildTransport(config, 587, false, true);
    }
  }
  return fallbackTransport;
}

function enhanceSmtpError(error, config) {
  if (!error) return new Error('SMTP delivery failed');
  const message = String(error.message || '');
  const responseCode = Number(error.responseCode) || 0;
  if (config && config.isZoho) {
    if (responseCode === 535 || /535\b|Authentication Failed/i.test(message)) {
      const enriched = new Error(
        `Zoho Mail authentication failed for ${config.user} on ${config.host}. Verify your Zoho App-Specific Password and data center host (e.g. smtp.zoho.in vs smtp.zoho.com or smtppro.zoho.in).`
      );
      enriched.code = error.code || 'EAUTH';
      enriched.responseCode = 535;
      return enriched;
    }
    if (responseCode === 553 || /553\b|Relaying disallowed/i.test(message)) {
      const enriched = new Error(
        `Zoho Mail rejected the sender address (${config.from}). Ensure SMTP_FROM uses ${config.user} or a verified Zoho Mail alias.`
      );
      enriched.code = error.code || 'SMTP_REJECTED';
      enriched.responseCode = 553;
      return enriched;
    }
  }
  return error;
}

function logoAttachment() {
  const candidates = [
    path.resolve(__dirname, '../../src/assets/atideto/email-logo.png'),
    path.resolve(__dirname, '../../src/assets/atideto/logo.png'),
    path.resolve(__dirname, '../../src/assets/atideto/atideto.png')
  ];
  const logoPath = candidates.find((candidate) => fs.existsSync(candidate));
  if (!logoPath) return [];
  return [{
    filename: path.basename(logoPath),
    path: logoPath,
    cid: 'atideto-logo',
    contentType: 'image/png',
    contentDisposition: 'inline'
  }];
}

async function sendWithFallback(message) {
  const config = smtpConfig();
  try {
    return await getPrimaryTransport().sendMail(message);
  } catch (primaryError) {
    try {
      return await getFallbackTransport().sendMail(message);
    } catch (fallbackError) {
      const base = fallbackError || primaryError;
      const error = enhanceSmtpError(
        new Error(base.message || primaryError.message || 'SMTP delivery failed'),
        config
      );
      error.code = error.code || base.code || primaryError.code;
      error.responseCode = error.responseCode || base.responseCode || primaryError.responseCode;
      throw error;
    }
  }
}

async function verifyConnection() {
  const config = smtpConfig();
  if (!config.configured) {
    return {
      ok: false,
      error: 'Zoho Mail SMTP is not configured. Set SMTP_USER and SMTP_PASS in the server environment.'
    };
  }
  try {
    await getPrimaryTransport().verify();
    return { ok: true, host: config.host, port: config.primaryPort, from: config.from };
  } catch (primaryError) {
    try {
      await getFallbackTransport().verify();
      return {
        ok: true,
        host: config.host,
        port: config.primaryPort === 587 ? 465 : 587,
        from: config.from
      };
    } catch (fallbackError) {
      const enriched = enhanceSmtpError(fallbackError || primaryError, config);
      return { ok: false, error: enriched.message };
    }
  }
}

async function dispatchMail({ to, subject, html, text, attachments = [], replyTo, includeLogo = true }) {
  const config = smtpConfig();
  if (!config.configured) {
    const error = new Error(
      'Zoho Mail SMTP is not configured. Set SMTP_USER and SMTP_PASS (and SMTP_HOST if not smtp.zoho.in) in the server environment.'
    );
    error.code = 'SMTP_NOT_CONFIGURED';
    throw error;
  }

  const combinedAttachments = [
    ...(includeLogo ? logoAttachment() : []),
    ...(Array.isArray(attachments) ? attachments : [])
  ];

  const resolvedReplyTo = replyTo || config.replyTo || (config.user.includes('@') ? config.user : undefined);
  const envelope = config.user.includes('@') && typeof to === 'string' && to.includes('@')
    ? { from: config.user, to: to.trim() }
    : undefined;

  const info = await sendWithFallback({
    from: config.from,
    to,
    ...(envelope ? { envelope } : {}),
    ...(resolvedReplyTo ? { replyTo: resolvedReplyTo } : {}),
    subject,
    html,
    text,
    attachments: combinedAttachments
  });
  const accepted = Array.isArray(info.accepted) ? info.accepted.length : 0;
  const rejected = Array.isArray(info.rejected) ? info.rejected.length : 0;
  if (rejected > 0 && accepted === 0) {
    const error = new Error(`SMTP rejected the recipient: ${String(info.response || 'no response')}`);
    error.code = 'SMTP_REJECTED';
    error.responseCode = 550;
    throw error;
  }
  return {
    messageId: info.messageId || '',
    response: info.response || '',
    accepted,
    rejected
  };
}

async function dispatchCampaignMail(payload) {
  return dispatchMail(payload);
}

function isRetryableError(error) {
  if (!error) return true;
  const code = String(error.code || '').toUpperCase();
  if (['SMTP_NOT_CONFIGURED', 'SMTP_REJECTED'].includes(code)) return false;
  if (['EENVELOPE', 'EINVALID', 'EMESSAGE'].includes(code)) return false;
  const responseCode = Number(error.responseCode) || 0;
  if (responseCode >= 500 && responseCode < 600) return false;
  if (responseCode >= 400 && responseCode < 500) return true;
  return true;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function sendOneRecipient(pool, campaign, recipientRow) {
  const suppressed = await repo.isSuppressed(pool, recipientRow.email);
  if (suppressed) {
    await repo.markRecipientSkipped(pool, recipientRow.id, 'Recipient is on the suppression list.');
    await repo.addEvent(pool, campaign.id, recipientRow.id, 'skipped_unsubscribed', recipientRow.email);
    return { status: 'unsubscribed' };
  }

  const variables = buildRecipientVariables(recipientRow);
  const subject = applyVariables(campaign.subject, variables);
  const unsubscribeUrl = buildUnsubscribeUrl(recipientRow.email, campaign.id);
  const html = renderEmailHtml({
    subject,
    content: campaign.content,
    unsubscribeUrl,
    variables
  });
  const text = renderEmailText({
    subject,
    content: campaign.content,
    unsubscribeUrl,
    variables
  });

  try {
    const result = await dispatchCampaignMail({
      to: recipientRow.email,
      subject,
      html,
      text
    });
    await repo.markRecipientAccepted(pool, recipientRow.id, result.messageId, result.response);
    await repo.addEvent(pool, campaign.id, recipientRow.id, 'accepted', result.messageId);
    return { status: 'accepted' };
  } catch (error) {
    const retryable = isRetryableError(error);
    await repo.markRecipientFailed(pool, recipientRow.id, error.message, retryable);
    await repo.addEvent(pool, campaign.id, recipientRow.id, 'failed', `${retryable ? 'retryable' : 'permanent'}: ${error.message}`);
    return { status: 'failed', retryable, error: error.message };
  }
}

async function processMailQueue(pool, options = {}) {
  if (processing) return { skipped: true, reason: 'Worker is already processing a batch.' };
  await repo.ensureMailSchema(pool);
  if (!isProviderConfigured()) {
    return { skipped: true, reason: 'SMTP is not configured.' };
  }

  const dailyLimit = Number(process.env.MAIL_DAILY_LIMIT) || 0;
  if (dailyLimit > 0) {
    const sentToday = await repo.getTodayAcceptedCount(pool);
    if (sentToday >= dailyLimit) {
      return { skipped: true, reason: `Daily send limit of ${dailyLimit} has been reached.` };
    }
  }

  processing = true;
  const summary = { campaigns: 0, accepted: 0, failed: 0, unsubscribed: 0, skipped: 0 };
  try {
    const limit = Math.min(100, Math.max(1, Number(options.limit) || Number(process.env.MAIL_BATCH_SIZE) || 25));
    const delayMs = Math.min(5000, Math.max(0, Number(process.env.MAIL_SEND_DELAY_MS) || 350));
    const campaignIds = options.campaignId
      ? [Number(options.campaignId)]
      : await repo.getReadyCampaignIds(pool, 5);

    for (const campaignId of campaignIds) {
      const campaign = await repo.getCampaign(pool, campaignId);
      if (!campaign || !['queued', 'sending'].includes(campaign.status)) continue;
      summary.campaigns += 1;
      const recipientIds = await repo.getRecipientsForProcessing(pool, campaignId, limit);

      for (const recipientId of recipientIds) {
        if (dailyLimit > 0) {
          const sentToday = await repo.getTodayAcceptedCount(pool);
          if (sentToday >= dailyLimit) {
            summary.skipped += 1;
            break;
          }
        }
        const claimed = await repo.claimRecipient(pool, recipientId);
        if (!claimed) {
          summary.skipped += 1;
          continue;
        }
        const recipientRow = await repo.getRecipient(pool, recipientId);
        if (!recipientRow) {
          summary.skipped += 1;
          continue;
        }
        const result = await sendOneRecipient(pool, campaign, recipientRow);
        if (result.status === 'accepted') summary.accepted += 1;
        else if (result.status === 'failed') summary.failed += 1;
        else if (result.status === 'unsubscribed') summary.unsubscribed += 1;
        if (delayMs > 0) await sleep(delayMs);
      }

      await repo.refreshCampaignStatus(pool, campaignId);
    }

    return { skipped: false, ...summary };
  } catch (error) {
    console.error('[MAIL-WORKER] Batch error:', error.message);
    return { skipped: false, ...summary, error: error.message };
  } finally {
    processing = false;
  }
}

function startMailWorker(pool) {
  if (process.env.MAIL_WORKER_ENABLED === 'false') {
    console.log('[MAIL-WORKER] Disabled by MAIL_WORKER_ENABLED=false.');
    return;
  }
  if (workerTimer) return;
  const intervalMs = Math.max(3000, Number(process.env.MAIL_WORKER_INTERVAL_MS) || 5000);
  workerTimer = setInterval(() => {
    processMailQueue(pool).catch((error) => console.warn('[MAIL-WORKER]', error.message));
  }, intervalMs);
  if (typeof workerTimer.unref === 'function') workerTimer.unref();
  console.log(`[MAIL-WORKER] Background queue worker started (${intervalMs}ms interval).`);
}

async function sendTestEmail({ to, subject, content, variables }) {
  const resolvedVariables = variables || sampleVariables({ email: to });
  const resolvedSubject = applyVariables(subject, resolvedVariables);
  const unsubscribeUrl = buildUnsubscribeUrl(to, null);
  const html = renderEmailHtml({
    subject: resolvedSubject,
    content,
    unsubscribeUrl,
    variables: resolvedVariables
  });
  const text = renderEmailText({ subject: resolvedSubject, content, unsubscribeUrl, variables: resolvedVariables });
  return dispatchCampaignMail({ to, subject: resolvedSubject, html, text });
}

module.exports = {
  smtpConfig,
  isProviderConfigured,
  getProviderStatus,
  verifyConnection,
  dispatchMail,
  dispatchCampaignMail,
  processMailQueue,
  startMailWorker,
  sendTestEmail
};
