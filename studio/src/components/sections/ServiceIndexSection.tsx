"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { SERVICE_OFFERINGS } from "@/data/services";
import styles from "./ServiceIndexSection.module.css";

export function ServiceIndexSection() {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const activeService = SERVICE_OFFERINGS[selectedIndex];

  return (
    <section className={styles.section} aria-labelledby="services-index-heading">
      <div className="container">
        <div className={styles.headerRow}>
          <div>
            <span className={`type-mono ${styles.kicker}`}>01 · SERVICES</span>
            <h2 id="services-index-heading" className="type-display" style={{ margin: 0 }}>
              Editing services.
            </h2>
          </div>

          <Link href="/services" className="link-cobalt">
            <span>All 9 services</span>
            <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>

        <div className={styles.layout}>
          <div className={styles.indexList} role="list">
            {SERVICE_OFFERINGS.map((service, idx) => {
              const active = idx === selectedIndex;
              return (
                <div key={service.slug} className={styles.serviceItem} role="listitem">
                  <button
                    type="button"
                    className={`${styles.serviceRowBtn} ${active ? styles.serviceRowActive : ""}`}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onFocus={() => setSelectedIndex(idx)}
                    onClick={() => setSelectedIndex(idx)}
                    aria-expanded={active}
                  >
                    <span className={`type-mono ${styles.serviceNum}`}>{service.index}</span>
                    <span className={styles.serviceTitle}>{service.title}</span>
                    <span className={`type-mono ${styles.serviceTag}`}>{service.shortTag}</span>
                  </button>

                  {active && (
                    <div className={styles.mobileDisclosure}>
                      <img
                        src={service.previewImage}
                        alt={service.previewAlt}
                        width={720}
                        height={450}
                        style={{
                          width: "100%",
                          height: "auto",
                          display: "block",
                          aspectRatio: "16 / 10",
                          objectFit: "cover",
                          borderRadius: "var(--radius-frame)",
                          border: "1px solid var(--border-subtle)",
                          flexShrink: 0,
                        }}
                      />
                      <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.9375rem" }}>
                        {service.summary}
                      </p>
                      <Link href={`/services/${service.slug}`} className="link-cobalt">
                        <span>Explore {service.title}</span>
                        <ArrowUpRight size={16} aria-hidden="true" />
                      </Link>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <aside className={styles.desktopPreview} aria-live="polite">
            <div className={styles.previewFrame}>
              <img
                src={activeService.previewImage}
                alt={activeService.previewAlt}
                width={760}
                height={475}
                className={styles.previewImg}
              />
            </div>

            <div>
              <span
                className="type-mono"
                style={{ color: "var(--accent-bright)", display: "block", marginBottom: "6px" }}
              >
                {activeService.index} · {activeService.shortTag.toUpperCase()}
              </span>
              <p style={{ margin: 0, color: "var(--text-primary)" }}>{activeService.summary}</p>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                paddingTop: "10px",
                borderTop: "1px solid var(--border-subtle)",
              }}
            >
              <Link href={`/services/${activeService.slug}`} className="btn-primary">
                <span>Explore service</span>
                <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
              {activeService.featuredProjectSlug && (
                <Link href={`/work/${activeService.featuredProjectSlug}`} className="link-cobalt">
                  <span>Watch study</span>
                </Link>
              )}
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
