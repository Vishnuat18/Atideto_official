import { NextResponse } from "next/server";
import { ATIDETO_BRAND } from "@/data/brand";
import { SERVICE_OFFERINGS, isValidServiceSlug } from "@/data/services";
import { PARTNERSHIP_MODELS, isValidPartnershipId } from "@/data/partnerships";
import { isZohoSmtpConfigured, sendProposalEmail } from "@/lib/zohoMailer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ContactPayload {
  name?: string;
  email?: string;
  company?: string;
  service?: string;
  partnership?: string;
  brief?: string;
  referenceUrl?: string;
  honeypot?: string;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ContactPayload;

    // Silent drop if bot filled honeypot
    if (body.honeypot && body.honeypot.trim().length > 0) {
      return NextResponse.json(
        { delivered: false, mode: "error", message: "Invalid request." },
        { status: 400 }
      );
    }

    const name = (body.name || "").trim();
    const email = (body.email || "").trim();
    const brief = (body.brief || "").trim();
    const referenceUrl = (body.referenceUrl || "").trim();

    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || brief.length < 12) {
      return NextResponse.json(
        { delivered: false, mode: "error", message: "Missing or invalid required fields." },
        { status: 400 }
      );
    }

    if (referenceUrl && !/^https?:\/\/.+/i.test(referenceUrl)) {
      return NextResponse.json(
        {
          delivered: false,
          mode: "error",
          message: "Reference URL must start with http:// or https://.",
        },
        { status: 400 }
      );
    }

    const safeService = isValidServiceSlug(body.service) ? body.service : "";
    const safePartnership = isValidPartnershipId(body.partnership) ? body.partnership : "";
    const serviceLabel =
      SERVICE_OFFERINGS.find((s) => s.slug === safeService)?.title || "Not specified";
    const partnershipLabel =
      PARTNERSHIP_MODELS.find((m) => m.id === safePartnership)?.name || "Not specified";
    const submittedAt = new Date().toISOString();

    const payload = {
      name,
      email,
      company: (body.company || "").trim(),
      service: safeService,
      serviceLabel,
      partnership: safePartnership,
      partnershipLabel,
      referenceUrl,
      brief,
      submittedAt,
    };

    if (isZohoSmtpConfigured()) {
      try {
        const result = await sendProposalEmail(payload);
        return NextResponse.json(
          {
            delivered: true,
            mode: "zoho-smtp",
            messageId: result.messageId,
            acceptedCount: result.accepted.length,
          },
          { status: 200 }
        );
      } catch (smtpError) {
        const detail =
          smtpError instanceof Error ? smtpError.message : "SMTP delivery failed.";
        console.error("[studio/api/contact] Zoho SMTP delivery error:", detail);
        return NextResponse.json(
          {
            delivered: false,
            mode: "direct-fallback",
            message: `We could not deliver your proposal automatically right now. Please send it directly to ${ATIDETO_BRAND.email}.`,
          },
          { status: 502 }
        );
      }
    }

    const webhookUrl = process.env.CONTACT_WEBHOOK_URL?.trim();
    if (!webhookUrl) {
      return NextResponse.json(
        {
          delivered: false,
          mode: "direct-fallback",
          message: `Online form delivery endpoint is not configured on this preview build. Click below to send your pre-filled brief directly to ${ATIDETO_BRAND.email} or use atideto.in/client-connect.`,
        },
        { status: 200 }
      );
    }

    const upstream = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!upstream.ok) {
      return NextResponse.json(
        {
          delivered: false,
          mode: "direct-fallback",
          message: `Brief relay returned HTTP ${upstream.status}. Please send directly to ${ATIDETO_BRAND.email}.`,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ delivered: true, mode: "accepted" }, { status: 200 });
  } catch {
    return NextResponse.json(
      { delivered: false, mode: "error", message: "Invalid JSON payload." },
      { status: 400 }
    );
  }
}
