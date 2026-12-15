import type { Metadata } from "next";
import { PartnershipClient } from "@/components/PartnershipClient";
import { isValidServiceSlug } from "@/data/services";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildWebPageJsonLd,
  serializeJsonLd,
} from "@/lib/seo";

const PARTNERSHIP_DESCRIPTION =
  "Explore project-based, ongoing, campaign bulk, and white-label post-production partnerships with Atideto Technologies.";

export const metadata: Metadata = buildPageMetadata({
  title: "Partnership",
  description: PARTNERSHIP_DESCRIPTION,
  path: "/partnership",
  image: "/media/og-share.jpg",
  imageWidth: 1200,
  imageHeight: 630,
  imageAlt: "Atideto Technologies — Post-production partnership options",
});

export default async function PartnershipPage({
  searchParams,
}: {
  searchParams: Promise<{ service?: string }>;
}) {
  const { service } = await searchParams;
  const initialServiceSlug = isValidServiceSlug(service) ? service : undefined;

  const pageJsonLd = buildWebPageJsonLd({
    type: "WebPage",
    path: "/partnership",
    name: "Partnership",
    description: PARTNERSHIP_DESCRIPTION,
  });
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Partnership", path: "/partnership" },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(pageJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }}
      />
      <PartnershipClient initialServiceSlug={initialServiceSlug} />
    </>
  );
}
