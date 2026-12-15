import type { Metadata } from "next";
import { PartnershipClient } from "@/components/PartnershipClient";
import { isValidServiceSlug } from "@/data/services";

export const metadata: Metadata = {
  title: "Partnership",
  description:
    "Explore project-based, ongoing, campaign bulk, and white-label post-production partnerships with Atideto Technologies.",
  alternates: {
    canonical: "/partnership",
  },
};

export default async function PartnershipPage({
  searchParams,
}: {
  searchParams: Promise<{ service?: string }>;
}) {
  const { service } = await searchParams;
  const initialServiceSlug = isValidServiceSlug(service) ? service : undefined;

  return <PartnershipClient initialServiceSlug={initialServiceSlug} />;
}
