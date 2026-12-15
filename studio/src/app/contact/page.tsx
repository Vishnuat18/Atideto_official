import type { Metadata } from "next";
import { ContactComposer } from "@/components/sections/ContactComposer";
import { isValidServiceSlug } from "@/data/services";
import { isValidPartnershipId } from "@/data/partnerships";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildWebPageJsonLd,
  serializeJsonLd,
} from "@/lib/seo";

const CONTACT_DESCRIPTION =
  "Send a video editing brief directly to Atideto Technologies via our validated form, verified email kiranpatil@atideto.in, or +91 8610641610.";

export const metadata: Metadata = buildPageMetadata({
  title: "Contact & Project Brief",
  description: CONTACT_DESCRIPTION,
  path: "/contact",
  image: "/media/og-share.jpg",
  imageWidth: 1200,
  imageHeight: 630,
  imageAlt: "Contact Atideto Technologies for video editing",
});

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ service?: string; partnership?: string }>;
}) {
  const { service, partnership } = await searchParams;
  const safeService = isValidServiceSlug(service) ? service : "";
  const safePartnership = isValidPartnershipId(partnership) ? partnership : "";

  const pageJsonLd = buildWebPageJsonLd({
    type: "ContactPage",
    path: "/contact",
    name: "Contact & Project Brief",
    description: CONTACT_DESCRIPTION,
  });
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Contact", path: "/contact" },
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
      <ContactComposer
        compact={false}
        headingLevel="h1"
        defaultService={safeService}
        defaultPartnership={safePartnership}
      />
    </>
  );
}
