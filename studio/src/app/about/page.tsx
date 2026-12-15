import type { Metadata } from "next";
import { AboutPageClient } from "@/components/AboutPageClient";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildWebPageJsonLd,
  serializeJsonLd,
} from "@/lib/seo";

const ABOUT_DESCRIPTION =
  "About Atideto Technologies — video editing and post-production in Salem, Tamil Nadu, India. Every frame has a purpose.";

export const metadata: Metadata = buildPageMetadata({
  title: "About",
  description: ABOUT_DESCRIPTION,
  path: "/about",
  image: "/media/about/about-studio-contact-sheet.webp",
  imageWidth: 718,
  imageHeight: 532,
  imageAlt: "Atideto Technologies studio visual contact sheet",
});

export default function AboutPage() {
  const pageJsonLd = buildWebPageJsonLd({
    type: "AboutPage",
    path: "/about",
    name: "About Atideto Technologies",
    description: ABOUT_DESCRIPTION,
  });
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "About", path: "/about" },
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
      <AboutPageClient />
    </>
  );
}
