import type { Metadata } from "next";
import { ATIDETO_BRAND } from "@/data/brand";
import { STUDIO_PROJECTS, type StudyProject } from "@/data/projects";
import { SERVICE_OFFERINGS, type ServiceOffering } from "@/data/services";
import { getSiteUrl } from "./siteUrl";

/**
 * Verified commit date for studio assets and initial routes (git commit 84337d1,
 * plus 18f73b1 for updated contact details). Kept static — never computed with
 * `new Date()` per build — so search engines see truthful lastmod signals.
 */
export const ROUTE_LAST_MODIFIED: Record<string, string> = {
  "/": "2026-12-15",
  "/work": "2026-12-15",
  "/services": "2026-12-15",
  "/workflow": "2026-12-15",
  "/partnership": "2026-12-15",
  "/about": "2026-12-15",
  "/contact": "2026-12-15",
  "/privacy": "2026-12-15",
};

/**
 * Actual media properties measured via ffmpeg-static & sharp on disk.
 * Never fabricate durations, resolutions, or upload dates.
 */
export interface VerifiedVideoMeta {
  durationSeconds: number;
  isoDuration: string;
  width: number;
  height: number;
  uploadDate: string;
  encodingFormat: "video/mp4";
}

export const VERIFIED_VIDEO_META: Record<string, VerifiedVideoMeta> = {
  "cinema-brand-cut": {
    durationSeconds: 6,
    isoDuration: "PT6S",
    width: 1280,
    height: 720,
    uploadDate: "2026-12-15",
    encodingFormat: "video/mp4",
  },
  "editing-bay-pacing": {
    durationSeconds: 6,
    isoDuration: "PT6S",
    width: 1280,
    height: 720,
    uploadDate: "2026-12-15",
    encodingFormat: "video/mp4",
  },
  "multi-format-ads": {
    durationSeconds: 6,
    isoDuration: "PT6S",
    width: 1280,
    height: 720,
    uploadDate: "2026-12-15",
    encodingFormat: "video/mp4",
  },
  "product-optic-grade": {
    durationSeconds: 6,
    isoDuration: "PT6S",
    width: 1280,
    height: 720,
    uploadDate: "2026-12-15",
    encodingFormat: "video/mp4",
  },
  "podcast-studio-mix": {
    durationSeconds: 6,
    isoDuration: "PT6S",
    width: 1280,
    height: 720,
    uploadDate: "2026-12-15",
    encodingFormat: "video/mp4",
  },
  "prism-optical": {
    durationSeconds: 10,
    isoDuration: "PT10S",
    width: 1280,
    height: 720,
    uploadDate: "2026-12-15",
    encodingFormat: "video/mp4",
  },
};

export function absoluteUrl(path: string): string {
  const base = getSiteUrl();
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalized === "/" ? "" : normalized}`;
}

export function getEntityIds() {
  const base = getSiteUrl();
  return {
    base,
    organizationId: `${base}/#organization`,
    websiteId: `${base}/#website`,
  };
}

/**
 * Safely serializes JSON-LD to embed inside `<script type="application/ld+json">`
 * without risking `</script>` breakout.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

interface PageMetadataOptions {
  /** Page-level title (template appends ` | Atideto Technologies` unless `absoluteTitle` is true). */
  title: string;
  absoluteTitle?: boolean;
  description: string;
  path: string;
  image?: string;
  imageWidth?: number;
  imageHeight?: number;
  imageAlt?: string;
  type?: "website" | "article";
  noIndex?: boolean;
}

export function buildPageMetadata({
  title,
  absoluteTitle = false,
  description,
  path,
  image = "/media/og-share.jpg",
  imageWidth = 1200,
  imageHeight = 630,
  imageAlt = `${ATIDETO_BRAND.name} — Video editing & post-production`,
  type = "website",
  noIndex = false,
}: PageMetadataOptions): Metadata {
  const canonicalUrl = absoluteUrl(path);
  const socialTitle = absoluteTitle ? title : `${title} | ${ATIDETO_BRAND.name}`;
  const ogImageUrl = absoluteUrl(image);

  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: {
      canonical: path,
    },
    ...(noIndex
      ? {
          robots: {
            index: false,
            follow: true,
          },
        }
      : {}),
    openGraph: {
      type,
      locale: "en_IN",
      siteName: ATIDETO_BRAND.name,
      title: socialTitle,
      description,
      url: canonicalUrl,
      images: [
        {
          url: ogImageUrl,
          width: imageWidth,
          height: imageHeight,
          alt: imageAlt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description,
      images: [
        {
          url: ogImageUrl,
          alt: imageAlt,
        },
      ],
    },
  };
}

export function buildOrganizationJsonLd() {
  const { base, organizationId } = getEntityIds();
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": organizationId,
    name: ATIDETO_BRAND.name,
    alternateName: ATIDETO_BRAND.shortName,
    url: base,
    description:
      "Video editing, color grading, and motion post-production studio in Salem, Tamil Nadu, India.",
    logo: {
      "@type": "ImageObject",
      url: absoluteUrl(ATIDETO_BRAND.logoEmblemFallback),
      width: 192,
      height: 176,
    },
    email: ATIDETO_BRAND.email,
    telephone: ATIDETO_BRAND.phone,
    address: {
      "@type": "PostalAddress",
      addressLocality: "Salem",
      addressRegion: "Tamil Nadu",
      addressCountry: "IN",
    },
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer service",
      email: ATIDETO_BRAND.email,
      telephone: ATIDETO_BRAND.phone,
      url: absoluteUrl("/contact"),
      availableLanguage: "English",
    },
    sameAs: [ATIDETO_BRAND.officialSite],
  };
}

export function buildWebSiteJsonLd() {
  const { base, organizationId, websiteId } = getEntityIds();
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": websiteId,
    name: `${ATIDETO_BRAND.name} — Video Editing & Post-Production`,
    url: base,
    inLanguage: "en",
    publisher: { "@id": organizationId },
  };
}

export interface BreadcrumbItem {
  name: string;
  path: string;
}

export function buildBreadcrumbJsonLd(items: BreadcrumbItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export function buildWebPageJsonLd(opts: {
  type?: "WebPage" | "AboutPage" | "ContactPage" | "CollectionPage";
  path: string;
  name: string;
  description: string;
}) {
  const { organizationId, websiteId } = getEntityIds();
  const pageUrl = absoluteUrl(opts.path);
  return {
    "@context": "https://schema.org",
    "@type": opts.type || "WebPage",
    "@id": `${pageUrl}#webpage`,
    url: pageUrl,
    name: opts.name,
    description: opts.description,
    inLanguage: "en",
    isPartOf: { "@id": websiteId },
    about: { "@id": organizationId },
  };
}

export function buildServicesListJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Atideto Technologies Video Editing Services",
    itemListElement: SERVICE_OFFERINGS.map((service, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: service.title,
      url: absoluteUrl(`/services/${service.slug}`),
    })),
  };
}

export function buildServiceJsonLd(service: ServiceOffering) {
  const { organizationId } = getEntityIds();
  const serviceUrl = absoluteUrl(`/services/${service.slug}`);
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${serviceUrl}#service`,
    name: service.title,
    serviceType: service.title,
    description: service.heroDescription,
    url: serviceUrl,
    image: absoluteUrl(service.previewImage),
    provider: { "@id": organizationId },
    availableChannel: {
      "@type": "ServiceChannel",
      serviceUrl: absoluteUrl(`/contact?service=${service.slug}`),
    },
  };
}

export function buildWorkListJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Atideto Technologies Studio Studies",
    itemListElement: STUDIO_PROJECTS.map((project, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: `${project.title} (${project.status})`,
      url: absoluteUrl(`/work/${project.slug}`),
    })),
  };
}

export function buildVideoObjectJsonLd(project: StudyProject) {
  const { organizationId } = getEntityIds();
  const meta = VERIFIED_VIDEO_META[project.slug];
  const pageUrl = absoluteUrl(`/work/${project.slug}`);

  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    "@id": `${pageUrl}#video`,
    name: project.title,
    description: `${project.subtitle} (${project.status} — ${project.categoryLabel})`,
    url: pageUrl,
    thumbnailUrl: [absoluteUrl(project.poster)],
    contentUrl: absoluteUrl(project.fullVideo),
    caption: absoluteUrl(project.captionsUrl),
    inLanguage: "en",
    isFamilyFriendly: true,
    ...(meta
      ? {
          uploadDate: meta.uploadDate,
          duration: meta.isoDuration,
          encodingFormat: meta.encodingFormat,
          width: meta.width,
          height: meta.height,
        }
      : {}),
    creator: { "@id": organizationId },
    publisher: { "@id": organizationId },
  };
}
