import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { SERVICE_OFFERINGS } from "@/data/services";
import styles from "./services.module.css";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildServicesListJsonLd,
  buildWebPageJsonLd,
  serializeJsonLd,
} from "@/lib/seo";

const SERVICES_DESCRIPTION =
  "Explore nine specialized post-production services from Atideto Technologies: Reels, YouTube, product videos, social ads, corporate films, podcasts, motion VFX, AI-assisted video, and short film editing.";

export const metadata: Metadata = buildPageMetadata({
  title: "Video Editing Services",
  description: SERVICES_DESCRIPTION,
  path: "/services",
  image: "/media/og-share.jpg",
  imageWidth: 1200,
  imageHeight: 630,
  imageAlt: "Atideto Technologies — Video editing services",
});

export default function ServicesPage() {
  const pageJsonLd = buildWebPageJsonLd({
    type: "CollectionPage",
    path: "/services",
    name: "Video Editing Services",
    description: SERVICES_DESCRIPTION,
  });
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Services", path: "/services" },
  ]);
  const listJsonLd = buildServicesListJsonLd();

  return (
    <section className={`container ${styles.section}`}>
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
      <header className={styles.header}>
        <span className="type-mono" style={{ color: "var(--accent-bright)", display: "block", marginBottom: "8px" }}>
          SERVICES · 01–09
        </span>
        <h1 className="type-hero" style={{ margin: "0 0 12px" }}>
          Editing services.
        </h1>
        <p className="type-lead" style={{ maxWidth: "540px", margin: 0 }}>
          Choose a service to view output styles, craft focus and how we work.
        </p>
      </header>

      <div className={styles.grid}>
        {SERVICE_OFFERINGS.map((service) => (
          <Link key={service.slug} href={`/services/${service.slug}`} className={styles.card}>
            <div>
              <img
                src={service.previewImage}
                alt={service.previewAlt}
                width={640}
                height={360}
                className={styles.thumb}
              />
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                <span className="type-mono" style={{ color: "var(--accent-bright)" }}>{service.index}</span>
                <span className="type-mono" style={{ color: "var(--text-muted)" }}>{service.shortTag}</span>
              </div>
              <h2 className="type-h2" style={{ margin: "0 0 8px" }}>{service.title}</h2>
              <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.9375rem", lineHeight: 1.5 }}>
                {service.summary}
              </p>
            </div>

            <span className="link-cobalt" style={{ minHeight: "36px" }}>
              <span>Explore service</span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
