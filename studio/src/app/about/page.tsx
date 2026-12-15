import type { Metadata } from "next";
import { ATIDETO_BRAND } from "@/data/brand";
import { AboutPageClient } from "@/components/AboutPageClient";

export const metadata: Metadata = {
  title: "About",
  description:
    "About Atideto Technologies — video editing and post-production in Salem, Tamil Nadu, India. Every frame has a purpose.",
  alternates: {
    canonical: "/about",
  },
};

export default function AboutPage() {
  const orgJsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: ATIDETO_BRAND.name,
    url: ATIDETO_BRAND.officialSite,
    email: ATIDETO_BRAND.email,
    telephone: ATIDETO_BRAND.phone,
    address: {
      "@type": "PostalAddress",
      addressLocality: "Salem",
      addressRegion: "Tamil Nadu",
      addressCountry: "IN",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }}
      />
      <AboutPageClient />
    </>
  );
}
