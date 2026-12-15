import nodemailer from "nodemailer";

const ZOHO_REGIONS = new Set(["in", "com", "eu", "com.au", "jp", "ca"]);

export const DEFAULT_PROPOSAL_RECIPIENTS = [
  "kiranpatil@atideto.in",
  "kiranbalasopatil33@gmail.com",
] as const;

export interface ProposalEmailPayload {
  name: string;
  email: string;
  company: string;
  serviceLabel: string;
  partnershipLabel: string;
  referenceUrl: string;
  brief: string;
  submittedAt: string;
}

interface SmtpConfig {
  isZoho: boolean;
  host: string;
  primaryPort: number;
  secure: boolean;
  user: string;
  userDomain: string;
  pass: string;
  from: string;
  recipients: string[];
  configured: boolean;
}

function isPlaceholder(value: string): boolean {
  const clean = value.trim().toLowerCase();
  if (!clean) return true;
  return (
    clean.startsWith("your_") ||
    clean.startsWith("replace_with_") ||
    clean.includes("your_zoho_") ||
    clean.includes("your_email@") ||
    clean === "changeme"
  );
}

function pickEnv(...names: string[]): string {
  for (const name of names) {
    const raw = process.env[name];
    if (raw === undefined || raw === null) continue;
    const trimmed = String(raw).trim();
    if (trimmed && !isPlaceholder(trimmed)) return trimmed;
  }
  return "";
}

function resolveZohoHost(): string {
  const explicitHost = pickEnv("ZOHO_SMTP_HOST", "SMTP_HOST");
  if (explicitHost) return explicitHost;

  const regionRaw = String(process.env.ZOHO_REGION || "in").trim().toLowerCase();
  const region = ZOHO_REGIONS.has(regionRaw) ? regionRaw : "in";
  const accountType = String(process.env.ZOHO_ACCOUNT_TYPE || "").trim().toLowerCase();
  const prefix =
    accountType === "pro" || accountType === "org" || accountType === "organization"
      ? "smtppro"
      : "smtp";
  return `${prefix}.zoho.${region}`;
}

function resolveRecipients(): string[] {
  const raw = pickEnv("PROPOSAL_RECIPIENTS");
  if (!raw) return [...DEFAULT_PROPOSAL_RECIPIENTS];
  const parsed = raw
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(entry));
  return parsed.length > 0 ? Array.from(new Set(parsed)) : [...DEFAULT_PROPOSAL_RECIPIENTS];
}

export function getSmtpConfig(): SmtpConfig {
  const user = pickEnv("ZOHO_MAIL_USER", "SMTP_USER");
  const host = resolveZohoHost();
  const rawPass = pickEnv("ZOHO_MAIL_PASS", "SMTP_PASS");
  const pass = host.toLowerCase().includes("gmail") ? rawPass.replace(/\s+/g, "") : rawPass;
  const primaryPort = Number(pickEnv("ZOHO_SMTP_PORT", "SMTP_PORT")) || 465;
  const secureEnv = pickEnv("ZOHO_SMTP_SECURE", "SMTP_SECURE").toLowerCase();
  const secure = secureEnv ? secureEnv === "true" : primaryPort === 465;
  const explicitFrom = pickEnv("ZOHO_MAIL_FROM", "SMTP_FROM");
  const isZoho = host.toLowerCase().includes("zoho.");
  const userDomain = user.includes("@") ? user.split("@").pop()!.toLowerCase() : "atideto.in";

  return {
    isZoho,
    host,
    primaryPort,
    secure,
    user,
    userDomain,
    pass,
    from: explicitFrom || `"Atideto Studio" <${user || "no-reply@atideto.in"}>`,
    recipients: resolveRecipients(),
    configured: Boolean(user && pass),
  };
}

export function isZohoSmtpConfigured(): boolean {
  return getSmtpConfig().configured;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeHttpUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : "";
  } catch {
    return "";
  }
}

function buildTransport(config: SmtpConfig, port: number, secure: boolean, requireTLS: boolean) {
  return nodemailer.createTransport({
    name: config.userDomain || "atideto.in",
    host: config.host,
    port,
    secure,
    requireTLS,
    auth: { user: config.user, pass: config.pass },
    tls: {
      rejectUnauthorized: process.env.SMTP_TLS_REJECT_UNAUTHORIZED !== "false",
      minVersion: "TLSv1.2",
    },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 25000,
    pool: false,
  });
}

function buildProposalSubject(payload: ProposalEmailPayload): string {
  const cleanName = payload.company || payload.name;
  const service = payload.serviceLabel || "Video Editing";
  return `New Editor Proposal — ${service} (${cleanName})`.replace(/[\r\n]+/g, " ").slice(0, 160);
}

function buildProposalText(payload: ProposalEmailPayload): string {
  const safeRef = sanitizeHttpUrl(payload.referenceUrl);
  return [
    "New Project Proposal — Atideto Editor Portfolio",
    "=================================================",
    `Name: ${payload.name}`,
    `Email: ${payload.email}`,
    `Company / Channel: ${payload.company || "Not provided"}`,
    `Editing Service: ${payload.serviceLabel || "Not specified"}`,
    `Working Arrangement: ${payload.partnershipLabel || "Not specified"}`,
    `Reference / Footage URL: ${safeRef || "Not provided"}`,
    `Submitted At: ${payload.submittedAt}`,
    "",
    "Project Brief:",
    payload.brief,
  ].join("\n");
}

function buildProposalHtml(payload: ProposalEmailPayload): string {
  const safeRef = sanitizeHttpUrl(payload.referenceUrl);
  const row = (label: string, valueHtml: string) =>
    `<tr><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#475569;font-size:13px;font-weight:600;width:180px;vertical-align:top;">${escapeHtml(
      label
    )}</td><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:13px;">${valueHtml}</td></tr>`;

  return `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
      <div style="background:#07080b;color:#ffffff;padding:18px 24px;">
        <div style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#6ea4ff;margin-bottom:4px;">Atideto Editor Portfolio</div>
        <h1 style="margin:0;font-size:18px;font-weight:700;">New Project Proposal Received</h1>
      </div>
      <div style="padding:20px 24px;">
        <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;">
          ${row("Name", escapeHtml(payload.name))}
          ${row("Client Email", `<a href="mailto:${escapeHtml(payload.email)}" style="color:#0284c7;text-decoration:none;">${escapeHtml(payload.email)}</a>`)}
          ${row("Company / Channel", escapeHtml(payload.company || "Not provided"))}
          ${row("Editing Service", escapeHtml(payload.serviceLabel || "Not specified"))}
          ${row("Working Arrangement", escapeHtml(payload.partnershipLabel || "Not specified"))}
          ${row(
            "Reference / Footage",
            safeRef
              ? `<a href="${escapeHtml(safeRef)}" style="color:#0284c7;text-decoration:underline;word-break:break-all;">${escapeHtml(safeRef)}</a>`
              : "Not provided"
          )}
          ${row("Submitted At", escapeHtml(payload.submittedAt))}
        </table>
        <div style="margin-top:20px;padding:14px 16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#475569;margin-bottom:6px;">Project Brief</div>
          <div style="font-size:14px;line-height:1.6;color:#0f172a;white-space:pre-wrap;">${escapeHtml(payload.brief)}</div>
        </div>
        <p style="margin:18px 0 0;font-size:12px;color:#64748b;">Reply directly to this email to respond to ${escapeHtml(payload.name)} (${escapeHtml(payload.email)}).</p>
      </div>
    </div>
  </body>
</html>`;
}

export async function sendProposalEmail(payload: ProposalEmailPayload): Promise<{
  messageId: string;
  accepted: string[];
  rejected: string[];
}> {
  const config = getSmtpConfig();
  if (!config.configured) {
    const err = new Error("Zoho Mail SMTP is not configured.");
    (err as Error & { code?: string }).code = "SMTP_NOT_CONFIGURED";
    throw err;
  }

  const mailOptions = {
    from: config.from,
    to: config.recipients,
    envelope: config.user.includes("@")
      ? { from: config.user, to: config.recipients }
      : undefined,
    replyTo: payload.email,
    subject: buildProposalSubject(payload),
    text: buildProposalText(payload),
    html: buildProposalHtml(payload),
  };

  let info;
  try {
    const primaryRequireTls = !config.secure && config.primaryPort === 587;
    info = await buildTransport(
      config,
      config.primaryPort,
      config.secure,
      primaryRequireTls
    ).sendMail(mailOptions);
  } catch {
    const fallbackPort = config.primaryPort === 587 ? 465 : 587;
    const fallbackSecure = fallbackPort === 465;
    info = await buildTransport(
      config,
      fallbackPort,
      fallbackSecure,
      !fallbackSecure
    ).sendMail(mailOptions);
  }

  const accepted = Array.isArray(info.accepted) ? info.accepted.map(String) : [];
  const rejected = Array.isArray(info.rejected) ? info.rejected.map(String) : [];
  if (accepted.length === 0) {
    throw new Error(`SMTP rejected all recipients (${info.response || "no response"}).`);
  }

  return {
    messageId: String(info.messageId || ""),
    accepted,
    rejected,
  };
}
