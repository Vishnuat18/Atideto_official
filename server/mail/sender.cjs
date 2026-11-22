const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');
const repo = require('./repository.cjs');
const { renderEmailHtml, renderEmailText } = require('./html.cjs');
const { applyVariables, buildRecipientVariables, sampleVariables } = require('./personalize.cjs');
const { buildUnsubscribeUrl } = require('./unsubscribe.cjs');

let primaryTransport = null;
let fallbackTransport = null;
let workerTimer = null;
let processing = false;

function smtpConfig() {
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = String(process.env.SMTP_PASS || '').replace(/\s+/g, '');
  const host = String(process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const primaryPort = Number(process.env.SMTP_PORT) || 465;
  const secure = process.env.SMTP_SECURE === 'true' || primaryPort === 465;
  return {
    user,
    pass,
    host,
    primaryPort,
    secure,
    configured: Boolean(user && pass),
    from: process.env.SMTP_FROM || `"Atideto Technologies" <${user || 'no-reply@atideto.in'}>`
  };
}

function isProviderConfigured() {
  return smtpConfig().configured;
}

function getProviderStatus() {
  const config = smtpConfig();
  return {
    configured: config.configured,
    host: config.configured ? config.host : '',
    port: config.configured ? config.primaryPort : null,
    from: config.configured ? config.from : '',
    mode: 'smtp'
  };
}

function buildTransport(port, secure, requireTls) {
  const config = smtpConfig();
  return nodemailer.createTransport({
    host: config.host,
    port,
    secure,
    requireTLS: requireTls,
    auth: { user: config.user, pass: config.pass },
    tls: { rejectUnauthorized: process.env.SMTP_TLS_REJECT_UNAUTHORIZED !== 'false' },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
    pool: true,
    maxConnections: 2,
    maxMessages: 50
  });
}

function getPrimaryTransport() {
  if (!primaryTransport) {
    const config = smtpConfig();
    primaryTransport = buildTransport(config.primaryPort, config.secure, false);
  }
  return primaryTransport;
}

function getFallbackTransport() {
  if (!fallbackTransport) fallbackTransport = buildTransport(587, false, true);
  return fallbackTransport;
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
    contentDisposition: 'inline'
  }];
}

async function sendWithFallback(message) {
  try {
    return await getPrimaryTransport().sendMail(message);
  } catch (primaryError) {
    try {
      return await getFallbackTransport().sendMail(message);
    } catch (fallbackError) {
      const error = new Error(fallbackError.message || primaryError.message || 'SMTP delivery failed');
      error.code = fallbackError.code || primaryError.code;
      error.responseCode = fallbackError.responseCode || primaryError.responseCode;
      throw error;
    }
  }
}

async function dispatchCampaignMail({ to, subject, html, text }) {
  const config = smtpConfig();
  if (!config.configured) {
    const error = new Error('SMTP is not configured. Set SMTP_USER and SMTP_PASS in the server environment.');
    error.code = 'SMTP_NOT_CONFIGURED';
    throw error;
  }
  const info = await sendWithFallback({
    from: config.from,
    to,
    subject,
    html,
    text,
    attachments: logoAttachment()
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
  isProviderConfigured,
  getProviderStatus,
  dispatchCampaignMail,
  processMailQueue,
  startMailWorker,
  sendTestEmail
};
