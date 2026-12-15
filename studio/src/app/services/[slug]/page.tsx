import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SERVICE_OFFERINGS } from "@/data/services";
import { ServiceDetailClient } from "@/components/ServiceDetailClient";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildServiceJsonLd,
  serializeJsonLd,
} from "@/lib/seo";

export function generateStaticParams() {
  return SERVICE_OFFERINGS.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const service = SERVICE_OFFERINGS.find((s) => s.slug === slug);
  if (!service) return { title: "Service Not Found" };

  return buildPageMetadata({
    title: service.title,
    description: service.heroDescription,
    path: `/services/${service.slug}`,
    image: service.previewImage,
    imageWidth: service.slug === "brand-films" ? 1600 : 1280,
    imageHeight: service.slug === "brand-films" ? 900 : 720,
    imageAlt: service.previewAlt,
  });
}

export default async function ServiceDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const service = SERVICE_OFFERINGS.find((s) => s.slug === slug);
  if (!service) notFound();

  const relatedServices = service.relatedServiceSlugs
    .map((relSlug) => SERVICE_OFFERINGS.find((s) => s.slug === relSlug))
    .filter((s): s is NonNullable<typeof s> => Boolean(s))
    .map((s) => ({
      slug: s.slug,
      index: s.index,
      title: s.title,
      shortTag: s.shortTag,
    }));

  const serviceJsonLd = buildServiceJsonLd(service);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Services", path: "/services" },
    { name: service.title, path: `/services/${service.slug}` },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(serviceJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }}
      />
      <ServiceDetailClient service={service} relatedServices={relatedServices} />
    </>
  );
}
