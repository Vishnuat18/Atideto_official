import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SERVICE_OFFERINGS } from "@/data/services";
import { ServiceDetailClient } from "@/components/ServiceDetailClient";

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

  return {
    title: service.title,
    description: service.heroDescription,
    alternates: {
      canonical: `/services/${service.slug}`,
    },
    openGraph: {
      title: `${service.title} | Atideto Technologies`,
      description: service.heroDescription,
      images: [{ url: service.previewImage }],
    },
  };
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

  return <ServiceDetailClient service={service} relatedServices={relatedServices} />;
}
