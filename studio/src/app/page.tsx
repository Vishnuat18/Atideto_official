import type { Metadata } from "next";
import { HeroScreeningRoom } from "@/components/sections/HeroScreeningRoom";
import { ServiceIndexSection } from "@/components/sections/ServiceIndexSection";
import { LivingOpticalSection } from "@/components/sections/LivingOpticalSection";
import { ContactComposer } from "@/components/sections/ContactComposer";
import { ATIDETO_BRAND } from "@/data/brand";
import { buildPageMetadata, buildWebPageJsonLd, serializeJsonLd } from "@/lib/seo";

const HOME_DESCRIPTION =
  "Commercial video editing, short-form retention cuts, color grading, and motion post-production by Atideto Technologies in Salem, Tamil Nadu, India.";

export const metadata: Metadata = buildPageMetadata({
  title: `${ATIDETO_BRAND.name} — Video Editing & Post-Production`,
  absoluteTitle: true,
  description: HOME_DESCRIPTION,
  path: "/",
  image: "/media/og-share.jpg",
  imageWidth: 1200,
  imageHeight: 630,
  imageAlt: "Atideto Technologies — Video editing & post-production",
});

export default function HomePage() {
  const pageJsonLd = buildWebPageJsonLd({
    type: "WebPage",
    path: "/",
    name: `${ATIDETO_BRAND.name} — Video Editing & Post-Production`,
    description: HOME_DESCRIPTION,
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(pageJsonLd) }}
      />
      <HeroScreeningRoom />
      <ServiceIndexSection />
      <LivingOpticalSection />
      <ContactComposer compact={true} />
    </>
  );
}
