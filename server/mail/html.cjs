const { applyVariables, personalizeBlock } = require('./personalize.cjs');

const BLOCK_TYPES = new Set(['text', 'image', 'button', 'video', 'document', 'divider']);

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cleanText(value, maxLength = 5000) {
  return String(value == null ? '' : value)
    .replace(/\u0000/g, '')
    .slice(0, maxLength);
}

function normalizeAlign(value, fallback = 'left') {
  const align = String(value || '').toLowerCase();
  return ['left', 'center', 'right'].includes(align) ? align : fallback;
}

function safeUrl(value, options = {}) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const lower = raw.toLowerCase();
  if (options.allowContact && (lower.startsWith('mailto:') || lower.startsWith('tel:'))) {
    return raw.replace(/[\r\n]/g, '');
  }
  if (options.allowDataImage && /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(raw)) {
    return raw.replace(/\s+/g, '');
  }
  if (!/^https?:\/\//i.test(raw)) return '';
  try {
    const parsed = new URL(raw);
    if (!['http:', 'https:'].includes(parsed.protocol)) return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

function isSafeImageUrl(value) {
  return Boolean(safeUrl(value));
}

function normalizeBlocks(content) {
  let blocks = [];
  if (Array.isArray(content)) blocks = content;
  else if (content && Array.isArray(content.blocks)) blocks = content.blocks;
  return blocks
    .filter((block) => block && typeof block === 'object' && BLOCK_TYPES.has(String(block.type)))
    .slice(0, 60);
}

function renderTextBlock(block) {
  const heading = cleanText(block.heading, 300).trim();
  const body = cleanText(block.body, 10000);
  const align = normalizeAlign(block.align);
  const fontSize = Math.min(22, Math.max(12, Number(block.fontSize) || 16));
  const color = /^#[0-9a-f]{6}$/i.test(String(block.color || '')) ? block.color : '#334155';
  const weight = block.bold ? '700' : '400';
  const fontStyle = block.italic ? 'italic' : 'normal';
  const decoration = block.underline ? 'underline' : 'none';

  const headingHtml = heading
    ? `<h2 style="margin:0 0 14px 0;font-family:Arial,Helvetica,sans-serif;font-size:24px;line-height:1.3;font-weight:800;color:#0F172A;text-align:${align};">${escapeHtml(heading)}</h2>`
    : '';

  const bodyHtml = body
    ? `<p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:${fontSize}px;line-height:1.7;color:${color};font-weight:${weight};font-style:${fontStyle};text-decoration:${decoration};text-align:${align};">${escapeHtml(body).replace(/\r\n/g, '\n').replace(/\n/g, '<br />')}</p>`
    : '';

  if (!headingHtml && !bodyHtml) return '';
  return `<tr><td style="padding:0 0 22px 0;">${headingHtml}${bodyHtml}</td></tr>`;
}

function renderImageBlock(block) {
  const src = safeUrl(block.url);
  if (!src || !isSafeImageUrl(src)) return '';
  const alt = escapeHtml(cleanText(block.alt, 300) || 'Atideto email image');
  const caption = cleanText(block.caption, 500).trim();
  const align = normalizeAlign(block.align, 'center');
  const link = safeUrl(block.linkUrl);
  const width = Math.min(560, Math.max(120, Number(block.width) || 560));
  const image = `<img src="${escapeHtml(src)}" alt="${alt}" width="${width}" style="display:block;width:100%;max-width:${width}px;height:auto;border:0;outline:none;text-decoration:none;border-radius:10px;margin:0 auto;" />`;
  const linked = link ? `<a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;">${image}</a>` : image;
  const captionHtml = caption
    ? `<div style="margin-top:8px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:#64748B;text-align:${align};">${escapeHtml(caption)}</div>`
    : '';
  return `<tr><td style="padding:0 0 22px 0;text-align:${align};">${linked}${captionHtml}</td></tr>`;
}

function renderButtonBlock(block) {
  const label = cleanText(block.text, 120).trim();
  const href = safeUrl(block.url, { allowContact: true });
  if (!label || !href) return '';
  const align = normalizeAlign(block.align, 'center');
  const style = String(block.style || 'primary').toLowerCase();
  let bg = '#0052FF';
  let color = '#FFFFFF';
  let border = '#0052FF';
  if (style === 'secondary') {
    bg = '#0A1938';
    border = '#0A1938';
  } else if (style === 'outline') {
    bg = '#FFFFFF';
    color = '#0052FF';
  }
  return `<tr><td style="padding:2px 0 24px 0;text-align:${align};">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="${align}" style="border-collapse:separate;">
      <tr>
        <td align="center" bgcolor="${bg}" style="border-radius:8px;border:2px solid ${border};">
          <a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 26px;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:700;line-height:1.2;color:${color};text-decoration:none;border-radius:6px;">${escapeHtml(label)}</a>
        </td>
      </tr>
    </table>
  </td></tr>`;
}

function renderVideoBlock(block) {
  const videoUrl = safeUrl(block.videoUrl);
  if (!videoUrl) return '';
  const title = cleanText(block.title, 250).trim();
  const thumbnail = safeUrl(block.thumbnailUrl);
  const align = normalizeAlign(block.align, 'center');
  const titleHtml = title
    ? `<div style="margin:0 0 10px 0;font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:1.4;font-weight:700;color:#0F172A;text-align:${align};">${escapeHtml(title)}</div>`
    : '';
  const media = thumbnail
    ? `<a href="${escapeHtml(videoUrl)}" target="_blank" rel="noopener noreferrer" style="text-decoration:none;display:block;">
        <img src="${escapeHtml(thumbnail)}" alt="${escapeHtml(title || 'Watch video')}" width="560" style="display:block;width:100%;max-width:560px;height:auto;border:0;border-radius:10px;margin:0 auto;" />
        <div style="margin-top:10px;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:700;color:#0052FF;text-align:${align};">Watch Video</div>
      </a>`
    : `<a href="${escapeHtml(videoUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:18px 28px;background:#0A1938;color:#FFFFFF;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:700;text-decoration:none;border-radius:10px;">Watch Video</a>`;
  return `<tr><td style="padding:0 0 22px 0;text-align:${align};">${titleHtml}${media}</td></tr>`;
}

function renderDocumentBlock(block) {
  const href = safeUrl(block.url);
  if (!href) return '';
  const title = cleanText(block.title || block.fileName || 'Campaign document', 250).trim();
  const label = cleanText(block.text, 120).trim() || 'Download document';
  const fileName = cleanText(block.fileName, 250).trim();
  const align = normalizeAlign(block.align, 'center');
  const fileSize = Number(block.fileSize) || 0;
  const sizeLabel = fileSize > 0
    ? `${Math.max(0.1, fileSize / (1024 * 1024)).toFixed(1)} MB`
    : '';
  const meta = [fileName, sizeLabel].filter(Boolean).join(' - ');
  return `<tr><td style="padding:0 0 24px 0;text-align:${align};">
    <div style="font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:1.4;font-weight:700;color:#0F172A;margin:0 0 8px 0;">${escapeHtml(title)}</div>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="${align}" style="border-collapse:separate;">
      <tr>
        <td align="center" bgcolor="#0052FF" style="border-radius:8px;border:2px solid #0052FF;">
          <a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 26px;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:700;line-height:1.2;color:#FFFFFF;text-decoration:none;border-radius:6px;">${escapeHtml(label)}</a>
        </td>
      </tr>
    </table>
    ${meta ? `<div style="margin-top:8px;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.5;color:#64748B;">${escapeHtml(meta)}</div>` : ''}
  </td></tr>`;
}

function renderDividerBlock(block) {
  const color = /^#[0-9a-f]{6}$/i.test(String(block.color || '')) ? block.color : '#E2E8F0';
  return `<tr><td style="padding:4px 0 26px 0;"><div style="height:1px;line-height:1px;font-size:1px;background:${color};">&nbsp;</div></td></tr>`;
}

function renderBlock(block) {
  switch (block.type) {
    case 'text':
      return renderTextBlock(block);
    case 'image':
      return renderImageBlock(block);
    case 'button':
      return renderButtonBlock(block);
    case 'video':
      return renderVideoBlock(block);
    case 'document':
      return renderDocumentBlock(block);
    case 'divider':
      return renderDividerBlock(block);
    default:
      return '';
  }
}

function renderEmailHtml(options = {}) {
  const variables = options.variables;
  const subject = applyVariables(cleanText(options.subject, 255).trim(), variables).trim() || 'Atideto Technologies';
  const blocks = normalizeBlocks(options.content).map((block) => personalizeBlock(block, variables));
  const renderedBlocks = blocks.map(renderBlock).filter(Boolean).join('');
  const logoUrl = safeUrl(options.logoUrl, { allowDataImage: true }) || 'cid:atideto-logo';
  const contactEmail = cleanText(
    options.contactEmail || process.env.MAIL_CONTACT_EMAIL || process.env.ZOHO_MAIL_USER || process.env.SMTP_USER || 'contact@atideto.in',
    200
  ).trim();
  const website = safeUrl(options.websiteUrl || process.env.MAIL_WEBSITE_URL || 'https://www.atideto.in');
  const unsubscribeUrl = cleanText(options.unsubscribeUrl || '', 1200).trim();
  const year = new Date().getFullYear();

  const websiteHtml = website
    ? `<a href="${escapeHtml(website)}" target="_blank" rel="noopener noreferrer" style="color:#9CC8FF;text-decoration:underline;">${escapeHtml(website.replace(/^https?:\/\//i, ''))}</a>`
    : '';
  const contactHtml = contactEmail
    ? `<a href="mailto:${escapeHtml(contactEmail)}" style="color:#9CC8FF;text-decoration:underline;">${escapeHtml(contactEmail)}</a>`
    : '';
  const unsubscribeHtml = unsubscribeUrl
    ? `<p style="margin:14px 0 0 0;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.6;color:#94A3B8;text-align:center;">
        You are receiving this email from Atideto Technologies.
        <a href="${escapeHtml(unsubscribeUrl)}" style="color:#9CC8FF;text-decoration:underline;">Unsubscribe</a>
      </p>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <title>${escapeHtml(subject)}</title>
  <style>
    @media only screen and (max-width: 620px) {
      .mail-card { width: 100% !important; border-radius: 0 !important; }
      .mail-pad { padding-left: 20px !important; padding-right: 20px !important; }
      .mail-header-pad { padding: 24px 20px !important; }
      .mail-logo { width: 52px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#F4F7FB;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="#F4F7FB" style="background-color:#F4F7FB;margin:0;padding:0;width:100%;">
    <tr>
      <td align="center" style="padding:32px 14px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" class="mail-card" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:14px;overflow:hidden;border:1px solid #E2E8F0;">
          <tr>
            <td class="mail-header-pad" bgcolor="#FFFFFF" style="padding:24px 34px;background-color:#FFFFFF;border-bottom:3px solid #0052FF;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td valign="middle" style="padding-right:14px;">
                    <img src="${escapeHtml(logoUrl)}" alt="Atideto Technologies" width="46" height="42" class="mail-logo" style="display:block;width:46px;height:42px;border:0;outline:none;text-decoration:none;" />
                  </td>
                  <td valign="middle">
                    <div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:800;letter-spacing:0.6px;text-transform:uppercase;color:#0A1938;">Atideto Technologies</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td class="mail-pad" style="padding:34px 36px 10px 36px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                ${renderedBlocks}
              </table>
            </td>
          </tr>
          <tr>
            <td class="mail-pad" style="padding:0 36px 30px 36px;">
              <div style="height:1px;line-height:1px;font-size:1px;background:#E2E8F0;">&nbsp;</div>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 36px;background-color:#0A1938;">
              <p style="margin:0 0 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:700;color:#FFFFFF;">Atideto Technologies</p>
              <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.7;color:#CBD5E1;">
                ${contactHtml ? `Email: ${contactHtml}` : ''}
                ${contactHtml && websiteHtml ? ' &nbsp;|&nbsp; ' : ''}
                ${websiteHtml ? `Website: ${websiteHtml}` : ''}
              </p>
              <p style="margin:14px 0 0 0;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.6;color:#94A3B8;text-align:center;">
                &copy; ${year} Atideto Technologies. All rights reserved.
              </p>
              ${unsubscribeHtml}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function renderEmailText(options = {}) {
  const variables = options.variables;
  const blocks = normalizeBlocks(options.content).map((block) => personalizeBlock(block, variables));
  const lines = [];
  const push = (value) => {
    const text = cleanText(value, 10000).trim();
    if (text) lines.push(text);
  };

  blocks.forEach((block) => {
    if (block.type === 'text') {
      push(block.heading);
      push(block.body);
    } else if (block.type === 'image') {
      if (block.url) push(`[Image] ${block.alt || block.caption || 'View image'} ${block.linkUrl || block.url}`);
    } else if (block.type === 'button') {
      if (block.text && block.url) push(`${block.text}: ${block.url}`);
    } else if (block.type === 'video') {
      if (block.videoUrl) push(`${block.title || 'Watch video'}: ${block.videoUrl}`);
    } else if (block.type === 'document') {
      if (block.url) push(`[Document] ${block.title || block.fileName || 'Download'}: ${block.url}`);
    } else if (block.type === 'divider') {
      lines.push('----------------------------------------');
    }
  });

  const contactEmail = process.env.MAIL_CONTACT_EMAIL || process.env.ZOHO_MAIL_USER || process.env.SMTP_USER || 'contact@atideto.in';
  const website = process.env.MAIL_WEBSITE_URL || 'https://www.atideto.in';
  lines.push('');
  lines.push('Atideto Technologies');
  lines.push(`Email: ${contactEmail}`);
  lines.push(`Website: ${website}`);
  if (options.unsubscribeUrl) lines.push(`Unsubscribe: ${options.unsubscribeUrl}`);
  return lines.join('\n');
}

module.exports = {
  BLOCK_TYPES,
  escapeHtml,
  cleanText,
  safeUrl,
  normalizeBlocks,
  renderEmailHtml,
  renderEmailText
};
