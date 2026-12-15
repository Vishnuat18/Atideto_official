"use client";

import { useRef } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { PARTNERSHIP_MODELS } from "@/data/partnerships";
import { MOTION_TOKENS, prefersReducedMotion } from "@/motion/tokens";
import styles from "./PartnershipClient.module.css";

gsap.registerPlugin(ScrollTrigger);

interface PartnershipClientProps {
  /** Validated service slug preserved when arriving from a service detail page */
  initialServiceSlug?: string;
}

export function PartnershipClient({ initialServiceSlug }: PartnershipClientProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const publishedModels = PARTNERSHIP_MODELS.filter((m) => m.published);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;

      const ctx = gsap.context(() => {
        const introTl = gsap.timeline({ defaults: { ease: MOTION_TOKENS.ease.cut } });
        introTl
          .from("[data-p-title]", {
            yPercent: 105,
            duration: 0.52,
          })
          .from(
            "[data-p-fade]",
            {
              opacity: 0,
              y: 10,
              duration: 0.32,
              stagger: 0.07,
            },
            "-=0.28"
          );

        gsap.from("[data-p-row]", {
          opacity: 0.25,
          y: 10,
          duration: 0.32,
          stagger: 0.06,
          ease: MOTION_TOKENS.ease.cut,
          immediateRender: false,
          scrollTrigger: {
            trigger: "#models",
            start: "top 86%",
            once: true,
          },
        });
      }, rootRef);

      return () => ctx.revert();
    },
    { scope: rootRef }
  );

  function buildContactHref(partnershipId?: string): string {
    const params = new URLSearchParams();
    if (initialServiceSlug) params.set("service", initialServiceSlug);
    if (partnershipId) params.set("partnership", partnershipId);
    const qs = params.toString();
    return qs ? `/contact?${qs}` : "/contact";
  }

  return (
    <div ref={rootRef} className={styles.page}>
      {/* SECTION P1 — Concise Text-First Introductory Hero */}
      <section className={styles.heroSection} aria-labelledby="partnership-hero-heading">
        <div className="container">
          <span className={`type-mono ${styles.kicker}`} data-p-fade>
            PARTNERSHIP
          </span>

          <h1 id="partnership-hero-heading" className={`type-hero ${styles.heroTitle}`}>
            <span className={styles.titleMask}>
              <span className={styles.titleInner} data-p-title>
                Work with us.
              </span>
            </span>
          </h1>

          <p className={`type-lead ${styles.heroLead}`} data-p-fade>
            From a single edit to ongoing production support, choose a way of working that fits your project.
          </p>

          <a href="#models" className={styles.anchorLink} data-p-fade>
            <span>Explore partnership options</span>
            <ArrowDown size={15} aria-hidden="true" />
          </a>
        </div>
      </section>

      {/* SECTION P2 — Engagement Models (Editorial Hairline Rows) */}
      <section id="models" className={styles.modelsSection} aria-labelledby="models-heading">
        <div className="container">
          <h2 id="models-heading" className={`type-display ${styles.modelsHeading}`}>
            Find the right way to work together.
          </h2>

          <div className={styles.modelsList}>
            {publishedModels.map((model) => (
              <article key={model.id} className={styles.modelRow} data-p-row>
                <div className={styles.modelTitleCol}>
                  <span className={`type-mono ${styles.modelNum}`}>{model.index}</span>
                  <h3 className={styles.modelName}>{model.name}</h3>
                </div>

                <div className={styles.modelBodyCol}>
                  <p className={styles.modelDesc}>{model.description}</p>

                  <p className={styles.bestFor}>
                    <span className={`type-mono ${styles.bestForLabel}`}>BEST FOR</span>{" "}
                    <span>{model.bestFor}</span>
                  </p>

                  <ul className={styles.detailsList}>
                    {model.collaborationDetails.map((detail) => (
                      <li key={detail}>{detail}</li>
                    ))}
                  </ul>

                  <Link href={buildContactHref(model.id)} className={styles.modelCta}>
                    <span>{model.ctaLabel}</span>
                    <ArrowUpRight size={16} className={styles.ctaArrow} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION P3 — Neutral Final CTA */}
      <section className={styles.closingSection} aria-labelledby="partnership-closing-heading">
        <div className="container">
          <div className={styles.closingWrap}>
            <h2 id="partnership-closing-heading" className={`type-display ${styles.closingTitle}`}>
              Tell us what you need.
            </h2>

            <p className={`type-lead ${styles.closingLead}`}>
              Share your project, expected volume and deadline. We can discuss the scope and the most suitable working arrangement.
            </p>

            <div className={styles.closingActions}>
              <Link href={buildContactHref()} className="btn-primary">
                <span>Start a conversation</span>
                <ArrowUpRight size={17} aria-hidden="true" />
              </Link>
              <Link href="/services" className={styles.quietLink}>
                Explore our editing services
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
