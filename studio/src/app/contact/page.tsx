import type { Metadata } from "next";
import { ContactComposer } from "@/components/sections/ContactComposer";
import { isValidServiceSlug } from "@/data/services";
import { isValidPartnershipId } from "@/data/partnerships";

export const metadata: Metadata = {
  title: "Contact & Project Brief",
  description:
    "Send a video editing brief directly to Atideto Technologies via our validated form, verified email atidetotechnologies@gmail.com, or +91 6379000598.",
  alternates: {
    canonical: "/contact",
  },
};

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ service?: string; partnership?: string }>;
}) {
  const { service, partnership } = await searchParams;
  const safeService = isValidServiceSlug(service) ? service : "";
  const safePartnership = isValidPartnershipId(partnership) ? partnership : "";

  return (
    <ContactComposer
      compact={false}
      headingLevel="h1"
      defaultService={safeService}
      defaultPartnership={safePartnership}
    />
  );
}
