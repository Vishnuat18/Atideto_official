const { escapeHtml, cleanText, safeUrl } = require('./html.cjs');
const { applyVariables } = require('./personalize.cjs');

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

function formatDisplayDate(isoDate) {
  const clean = String(isoDate || '').trim();
  if (!clean) return 'To be confirmed';
  const parts = clean.split('-');
  if (parts.length === 3) {
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    const d = parseInt(parts[2], 10);
    if (y && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${String(d).padStart(2, '0')} ${MONTHS[m - 1]} ${y}`;
    }
  }
  return clean;
}

function buildOfferVariables(payload) {
  const studentName = cleanText(payload.studentName || 'Candidate', 200).trim() || 'Candidate';
  const parts = studentName.split(/\s+/).filter(Boolean);
  const domain = cleanText(payload.domain || 'Full Stack Web Development', 200).trim();
  const college = cleanText(payload.collegeName || '', 250).trim();
  const duration = cleanText(payload.duration || '30 Days', 100).trim();
  const startDate = formatDisplayDate(payload.startDate);
  const endDate = formatDisplayDate(payload.endDate);
  const issueDate = formatDisplayDate(payload.issueDate || new Date().toISOString().slice(0, 10));
  const mode = cleanText(payload.mode || 'Industrial Hybrid', 100).trim();
  const offerNo = cleanText(payload.offerLetterNo || '', 100).trim();
  const email = cleanText(payload.email || '', 320).trim().toLowerCase();

  return {
    name: studentName,
    first_name: parts[0] || studentName,
    last_name: parts.slice(1).join(' '),
    email,
    college,
    domain,
    course: domain,
    duration,
    start_date: startDate,
    end_date: endDate,
    mode,
    offer_no: offerNo,
    issue_date: issueDate
  };
}

const DEFAULT_SUBJECT = 'Internship Offer Letter (${offer_no}) – ${name} | Atideto Technologies';
const DEFAULT_MESSAGE = [
  'We are pleased to offer you an internship position in ${domain} with Atideto Technologies (issued in association with Zyrflow Technologies Pvt. Ltd.).',
  '',
  'Your official Internship Offer Letter is attached to this email as a PDF document. Please review the internship schedule and details below and retain the attached letter for your academic and college records.'
].join('\n');

function buildOfferLetterEmail(payload = {}) {
  const variables = buildOfferVariables(payload);
  const rawSubject = cleanText(payload.subject, 255).trim() || DEFAULT_SUBJECT;
  const rawMessage = cleanText(payload.message, 6000).trim() || DEFAULT_MESSAGE;
  const subject = applyVariables(rawSubject, variables).trim() || `Internship Offer Letter | Atideto Technologies`;
  const message = applyVariables(rawMessage, variables).trim();

  const salutation = cleanText(payload.salutation || '', 20).trim();
  const greetingName = salutation ? `${salutation} ${variables.name}` : variables.name;
  const pdfFilename = cleanText(payload.pdfFilename || '', 200).trim();

  const logoUrl = safeUrl(payload.logoUrl, { allowDataImage: true }) || 'cid:atideto-logo';
  const contactEmail = cleanText(
    payload.contactEmail || process.env.MAIL_CONTACT_EMAIL || process.env.ZOHO_MAIL_USER || process.env.SMTP_USER || 'admin@atideto.in',
    200
  ).trim();
  const year = new Date().getFullYear();

  const messageHtml = escapeHtml(message)
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map(
      (para) =>
        `<p style="margin:0 0 14px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,Helvetica,sans-serif;font-size:14.5px;line-height:1.65;color:#1E293B;">${para.replace(/\n/g, '<br />')}</p>`
    )
    .join('');

  const detailRows = [
    variables.offer_no ? ['Offer Letter No.', variables.offer_no] : null,
    ['Candidate Name', variables.name],
    variables.college ? ['Institution', variables.college] : null,
    ['Internship Domain', variables.domain],
    ['Duration', variables.duration],
    ['Start Date', variables.start_date],
    ['End Date', variables.end_date],
    ['Mode', variables.mode],
    ['Issue Date', variables.issue_date]
  ].filter(Boolean);

  const rowsHtml = detailRows
    .map(
      ([label, value], idx) => `
      <tr>
        <td style="padding:9px 14px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,Helvetica,sans-serif;font-size:12.5px;font-weight:600;color:#475569;width:38%;background-color:#F8FAFC;${idx > 0 ? 'border-top:1px solid #E2E8F0;' : ''}">${escapeHtml(label)}</td>
        <td style="padding:9px 14px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,Helvetica,sans-serif;font-size:13px;font-weight:600;color:#0F172A;background-color:#FFFFFF;${idx > 0 ? 'border-top:1px solid #E2E8F0;' : ''}">${escapeHtml(value)}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F4F6F9;-webkit-text-size-adjust:100%;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="#F4F6F9" style="background-color:#F4F6F9;margin:0;padding:0;width:100%;">
    <tr>
      <td align="center" style="padding:28px 14px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:10px;overflow:hidden;border:1px solid #E2E8F0;">
          <tr>
            <td bgcolor="#FFFFFF" style="padding:22px 30px;background-color:#FFFFFF;border-bottom:2px solid #0052FF;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td valign="middle" style="width:46px;padding-right:14px;">
                    <img src="${escapeHtml(logoUrl)}" alt="Atideto Technologies" width="46" height="42" style="display:block;width:46px;height:42px;border:0;outline:none;text-decoration:none;" />
                  </td>
                  <td valign="middle">
                    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,Helvetica,sans-serif;font-size:17px;font-weight:700;color:#0F172A;line-height:1.25;">Atideto Technologies</div>
                    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,Helvetica,sans-serif;font-size:11.5px;font-weight:500;color:#64748B;line-height:1.3;margin-top:2px;">Internship &amp; Training Division</div>
                  </td>
                  <td valign="middle" align="right" style="text-align:right;">
                    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,Helvetica,sans-serif;font-size:11px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;color:#0052FF;">Offer Letter</div>
                    ${variables.offer_no ? `<div style="font-family:Consolas,Menlo,Monaco,monospace;font-size:11px;font-weight:600;color:#475569;margin-top:3px;">${escapeHtml(variables.offer_no)}</div>` : ''}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td bgcolor="#FFFFFF" style="padding:28px 30px 24px 30px;background-color:#FFFFFF;">
              <p style="margin:0 0 16px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,Helvetica,sans-serif;font-size:15px;font-weight:600;color:#0F172A;">
                Dear ${escapeHtml(greetingName)},
              </p>
              ${messageHtml}
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:18px 0 20px 0;border:1px solid #E2E8F0;border-radius:8px;border-collapse:separate;overflow:hidden;">
                ${rowsHtml}
              </table>
              ${pdfFilename ? `<p style="margin:0 0 18px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:#475569;">Attached PDF: <strong style="color:#0F172A;">${escapeHtml(pdfFilename)}</strong></p>` : ''}
              <p style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,Helvetica,sans-serif;font-size:14px;line-height:1.65;color:#1E293B;">
                Best regards,<br />
                <strong style="color:#0F172A;">Atideto Internship Team</strong><br />
                <span style="font-size:12.5px;color:#475569;">Atideto Technologies · Coimbatore &amp; Salem, Tamil Nadu</span>
              </p>
            </td>
          </tr>
          <tr>
            <td bgcolor="#F8FAFC" style="padding:16px 30px;background-color:#F8FAFC;border-top:1px solid #E2E8F0;">
              <p style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,Helvetica,sans-serif;font-size:11.5px;line-height:1.6;color:#64748B;">
                Atideto Technologies · Training Partner for Zyrflow Technologies Pvt. Ltd.${contactEmail ? ` · Reply to <a href="mailto:${escapeHtml(contactEmail)}" style="color:#0052FF;text-decoration:none;">${escapeHtml(contactEmail)}</a>` : ''}
              </p>
              <p style="margin:4px 0 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,Helvetica,sans-serif;font-size:11px;color:#94A3B8;">
                &copy; ${year} Atideto Technologies. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textLines = [
    `Dear ${greetingName},`,
    '',
    message,
    '',
    'Internship Details:',
    ...detailRows.map(([label, value]) => `- ${label}: ${value}`),
    pdfFilename ? `\nAttached Offer Letter PDF: ${pdfFilename}` : '',
    '',
    'Best regards,',
    'Atideto Internship Team',
    'Atideto Technologies (Coimbatore & Salem, Tamil Nadu)',
    contactEmail ? `Email: ${contactEmail}` : ''
  ].filter((line, index, arr) => !(line === '' && arr[index - 1] === ''));

  return {
    subject,
    html,
    text: textLines.join('\n'),
    variables
  };
}

const MAX_PDF_BYTES = 4 * 1024 * 1024;

function decodePdfAttachment(pdfBase64, pdfFilename, fallbackStudentName) {
  if (!pdfBase64 || typeof pdfBase64 !== 'string') return null;
  const cleaned = pdfBase64.replace(/^data:application\/pdf(?:;[^,]+)*;base64,/i, '').replace(/\s+/g, '');
  if (!cleaned) return null;
  const buffer = Buffer.from(cleaned, 'base64');
  if (!buffer.length) {
    const err = new Error('Offer letter PDF attachment is empty.');
    err.statusCode = 400;
    throw err;
  }
  if (buffer.length > MAX_PDF_BYTES) {
    const err = new Error('Offer letter PDF attachment exceeds the 4 MB limit.');
    err.statusCode = 413;
    throw err;
  }
  if (buffer.slice(0, 5).toString('ascii') !== '%PDF-') {
    const err = new Error('Invalid PDF attachment data.');
    err.statusCode = 400;
    throw err;
  }
  const safeBase = String(pdfFilename || `ATIDETO_OfferLetter_${fallbackStudentName || 'Candidate'}.pdf`)
    .replace(/[^A-Za-z0-9_.-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 140) || 'ATIDETO_OfferLetter.pdf';
  const filename = safeBase.toLowerCase().endsWith('.pdf') ? safeBase : `${safeBase}.pdf`;
  return {
    filename,
    content: buffer,
    contentType: 'application/pdf'
  };
}

module.exports = {
  DEFAULT_SUBJECT,
  DEFAULT_MESSAGE,
  formatDisplayDate,
  buildOfferVariables,
  buildOfferLetterEmail,
  decodePdfAttachment
};
