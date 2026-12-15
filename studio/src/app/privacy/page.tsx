import type { Metadata } from "next";
import Link from "next/link";
import { ATIDETO_BRAND } from "@/data/brand";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildWebPageJsonLd,
  serializeJsonLd,
} from "@/lib/seo";

const PRIVACY_DESCRIPTION =
  "How Atideto Technologies handles client enquiry briefs and reference URLs.";

export const metadata: Metadata = buildPageMetadata({
  title: "Privacy Notice",
  description: PRIVACY_DESCRIPTION,
  path: "/privacy",
});

export default function PrivacyPage() {
  const pageJsonLd = buildWebPageJsonLd({
    type: "WebPage",
    path: "/privacy",
    name: "Privacy Notice",
    description: PRIVACY_DESCRIPTION,
  });
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Privacy Notice", path: "/privacy" },
  ]);

  return (
    <section className="container" style={{ paddingBlock: "clamp(48px, 6vw, 88px) clamp(72px, 9vw, 128px)", maxWidth: "780px" }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(pageJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }}
      />
      <span className="type-mono" style={{ color: "var(--accent-bright)", display: "block", marginBottom: "8px" }}>
        PRIVACY &amp; ENQUIRY HANDLING
      </span>
      <h1 className="type-hero" style={{ margin: "0 0 24px" }}>
        Privacy Notice
      </h1>

      <div style={{ display: "flex", flexDirection: "column", gap: "18px", color: "var(--text-secondary)" }}>
        <p style={{ margin: 0 }}>
          Operated by <strong>{ATIDETO_BRAND.name}</strong> ({ATIDETO_BRAND.location}). No ad trackers or data selling.
        </p>
        <p style={{ margin: 0 }}>
          Brief details are used only to reply to your project enquiry. Preview forms without a webhook open a direct email link to{" "}
          <a href={`mailto:${ATIDETO_BRAND.email}`} style={{ color: "var(--accent-link)", textDecoration: "underline" }}>
            {ATIDETO_BRAND.email}
          </a>
          .
        </p>
        <p style={{ margin: 0 }}>
          Questions or removal requests:{" "}
          <a href={`mailto:${ATIDETO_BRAND.email}`} style={{ color: "var(--accent-link)", textDecoration: "underline" }}>
            {ATIDETO_BRAND.email}
          </a>{" "}
          · {ATIDETO_BRAND.phone}.
        </p>
      </div>

      <div style={{ marginTop: "32px" }}>
        <Link href="/contact" className="btn-ghost">
          Return to Contact
        </Link>
      </div>
    </section>
  );
}
