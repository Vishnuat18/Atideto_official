import type { Metadata } from "next";
import { WorkCatalogClient } from "@/components/WorkCatalogClient";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildWebPageJsonLd,
  buildWorkListJsonLd,
  serializeJsonLd,
} from "@/lib/seo";

const WORK_DESCRIPTION =
  "Browse 16:9 commercials, 9:16 Reels/Shorts, 4:5 product ads, multi-cam podcast cuts, and motion studio studies by Atideto Technologies.";

export const metadata: Metadata = buildPageMetadata({
  title: "Selected Work & Studio Studies",
  description: WORK_DESCRIPTION,
  path: "/work",
  image: "/media/editor-hero-desktop.webp",
  imageWidth: 1600,
  imageHeight: 900,
  imageAlt: "Atideto Technologies studio studies preview frame",
});

export default function WorkPage() {
  const pageJsonLd = buildWebPageJsonLd({
    type: "CollectionPage",
    path: "/work",
    name: "Selected Work & Studio Studies",
    description: WORK_DESCRIPTION,
  });
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Work", path: "/work" },
  ]);
  const listJsonLd = buildWorkListJsonLd();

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
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(listJsonLd) }}
      />
      <WorkCatalogClient />
    </>
  );
}
