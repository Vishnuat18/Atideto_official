import { NextResponse } from "next/server";
import { ATIDETO_BRAND } from "@/data/brand";
import { isValidServiceSlug } from "@/data/services";
import { isValidPartnershipId } from "@/data/partnerships";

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
      return NextResponse.json({ delivered: false, mode: "error", message: "Invalid request." }, { status: 400 });
    }

    const name = (body.name || "").trim();
    const email = (body.email || "").trim();
    const brief = (body.brief || "").trim();

    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || brief.length < 12) {
      return NextResponse.json(
        { delivered: false, mode: "error", message: "Missing or invalid required fields." },
        { status: 400 }
      );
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

    const safeService = isValidServiceSlug(body.service) ? body.service : "";
    const safePartnership = isValidPartnershipId(body.partnership) ? body.partnership : "";

    const upstream = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        email,
        company: (body.company || "").trim(),
        service: safeService,
        partnership: safePartnership,
        referenceUrl: (body.referenceUrl || "").trim(),
        brief,
        submittedAt: new Date().toISOString(),
      }),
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
