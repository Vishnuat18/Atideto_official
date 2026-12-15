"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import type { ServiceOffering } from "@/data/services";
import { STUDIO_PROJECTS } from "@/data/projects";
import { MOTION_TOKENS, prefersReducedMotion } from "@/motion/tokens";
import styles from "./ServiceDetailClient.module.css";

gsap.registerPlugin(ScrollTrigger);

interface RelatedServiceLink {
  slug: string;
  index: string;
  title: string;
  shortTag: string;
}

interface ServiceDetailClientProps {
  service: ServiceOffering;
  relatedServices: RelatedServiceLink[];
}

export function ServiceDetailClient({ service, relatedServices }: ServiceDetailClientProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [selectedStyleIdx, setSelectedStyleIdx] = useState(0);

  const activeStyle = service.styles[selectedStyleIdx] ?? service.styles[0];
  const activeProject = activeStyle?.projectSlug
    ? STUDIO_PROJECTS.find((p) => p.slug === activeStyle.projectSlug)
    : undefined;

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;

      const ctx = gsap.context(() => {
        const heroTl = gsap.timeline({ defaults: { ease: MOTION_TOKENS.ease.cut } });
        heroTl
          .from("[data-sd-title]", {
            yPercent: 108,
            duration: 0.56,
            stagger: 0.06,
          })
          .from(
            "[data-sd-hero-fade]",
            {
              opacity: 0,
              y: 12,
              duration: 0.42,
              stagger: 0.06,
            },
            "-=0.32"
          )
          .from(
            "[data-sd-hero-media]",
            {
              opacity: 0,
              y: 18,
              duration: 0.62,
            },
            "-=0.45"
          );

        // One-time subtle reveal on craft items
        gsap.from("[data-sd-craft]", {
          y: 12,
          opacity: 0.25,
          duration: 0.36,
          stagger: 0.06,
          ease: MOTION_TOKENS.ease.cut,
          immediateRender: false,
          scrollTrigger: {
            trigger: "#craft",
            start: "top 85%",
            once: true,
          },
        });

        // Thin workflow connector line draws once on entry
        gsap.from("[data-sd-connector]", {
          scaleX: 0,
          duration: 0.6,
          ease: MOTION_TOKENS.ease.cut,
          immediateRender: false,
          scrollTrigger: {
            trigger: "#workflow",
            start: "top 84%",
            once: true,
          },
        });

        gsap.from("[data-sd-step]", {
          y: 12,
          opacity: 0.25,
          duration: 0.36,
          stagger: 0.07,
          ease: MOTION_TOKENS.ease.cut,
          immediateRender: false,
          scrollTrigger: {
            trigger: "#workflow",
            start: "top 82%",
            once: true,
          },
        });
      }, rootRef);

      return () => ctx.revert();
    },
    { scope: rootRef }
  );

  return (
    <div ref={rootRef} className={styles.page}>
      {/* SECTION A — Service-specific hero */}
      <section className={styles.heroSection} aria-labelledby="service-hero-title">
        <div className="container">
          <nav className={styles.breadcrumb} aria-label="Breadcrumb" data-sd-hero-fade>
            <Link href="/services" className={styles.breadcrumbLink}>
              Services
            </Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page" className={styles.breadcrumbCurrent}>
              {service.title}
            </span>
          </nav>

          <div className={styles.heroGrid}>
            <div className={styles.heroCopy}>
              <span className={`type-mono ${styles.kicker}`} data-sd-hero-fade>
                {service.index} · {service.title.toUpperCase()}
              </span>

              <h1 id="service-hero-title" className={`type-hero ${styles.heroTitle}`}>
                <span className={styles.titleMask}>
                  <span className={styles.titleInner} data-sd-title>
                    {service.heroHeadline}
                  </span>
                </span>
              </h1>

              <p className={`type-lead ${styles.heroLead}`} data-sd-hero-fade>
                {service.heroDescription}
              </p>

              <div className={styles.heroActions} data-sd-hero-fade>
                <a href="#styles" className="btn-primary">
                  <span>Explore styles</span>
                  <ArrowDown size={16} aria-hidden="true" />
                </a>
                <Link href={`/contact?service=${service.slug}`} className="btn-ghost">
                  <span>Start a project</span>
                  <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className={styles.heroMediaWrap} data-sd-hero-media>
              <img
                src={service.previewImage}
                alt={service.previewAlt}
                width={1280}
                height={720}
                className={styles.heroImg}
              />
              {service.mediaIsIllustrative && (
                <span className={`type-mono ${styles.mediaCaption}`}>
                  Illustrative studio visual
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION B — Editing styles */}
      <section id="styles" className={styles.stylesSection} aria-labelledby="styles-heading">
        <div className="container">
          <div className={styles.sectionHead}>
            <span className={`type-mono ${styles.kicker}`}>EDITING STYLES</span>
            <h2 id="styles-heading" className="type-display" style={{ margin: 0 }}>
              Output styles.
            </h2>
          </div>

          <div className={styles.stylesLayout}>
            <div className={styles.stylesList} role="list">
              {service.styles.map((style, idx) => {
                const active = idx === selectedStyleIdx;
                const linkedProject = style.projectSlug
                  ? STUDIO_PROJECTS.find((p) => p.slug === style.projectSlug)
                  : undefined;

                return (
                  <div key={style.title} className={styles.styleItem} role="listitem">
                    <button
                      type="button"
                      className={`${styles.styleBtn} ${active ? styles.styleBtnActive : ""}`}
                      onMouseEnter={() => setSelectedStyleIdx(idx)}
                      onFocus={() => setSelectedStyleIdx(idx)}
                      onClick={() => setSelectedStyleIdx(idx)}
                      aria-expanded={active}
                    >
                      <span className={`type-mono ${styles.styleNum}`}>0{idx + 1}</span>
                      <span className={styles.styleTitle}>{style.title}</span>
                    </button>

                    {/* Mobile & Tablet inline readable content (never requires hover) */}
                    <div className={styles.styleMobileBody}>
                      <p className={styles.styleDesc}>{style.description}</p>
                      {linkedProject && (
                        <Link href={`/work/${linkedProject.slug}`} className="link-cobalt">
                          <span>View study: {linkedProject.title}</span>
                          <ArrowUpRight size={15} aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <aside className={styles.stylePreview} aria-live="polite">
              <div key={activeStyle.title} className={styles.previewInner}>
                <span className={`type-mono ${styles.previewLabel}`}>
                  STYLE 0{selectedStyleIdx + 1}
                </span>
                <h3 className={styles.previewTitle}>{activeStyle.title}</h3>
                <p className={styles.previewDesc}>{activeStyle.description}</p>

                {activeProject ? (
                  <div className={styles.previewSample}>
                    <img
                      src={activeProject.poster}
                      alt={activeProject.posterAlt}
                      width={640}
                      height={360}
                      className={styles.sampleImg}
                    />
                    <div className={styles.sampleMeta}>
                      <span className={`type-mono ${styles.sampleTag}`}>
                        {activeProject.status}
                      </span>
                      <Link href={`/work/${activeProject.slug}`} className="link-cobalt">
                        <span>Open study: {activeProject.title}</span>
                        <ArrowUpRight size={15} aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className={styles.previewTextOnly}>
                    <span className={`type-mono ${styles.sampleTag}`}>
                      Scoped to your supplied footage and references
                    </span>
                  </div>
                )}
              </div>
            </aside>
          </div>
        </div>
      </section>

      {/* SECTION C — Craft and specialized tools */}
      <section id="craft" className={styles.craftSection} aria-labelledby="craft-heading">
        <div className="container">
          <div className={styles.sectionHead}>
            <span className={`type-mono ${styles.kicker}`}>CRAFT &amp; TOOLS</span>
            <h2 id="craft-heading" className="type-display" style={{ margin: 0 }}>
              The craft behind the edit.
            </h2>
          </div>

          <div className={styles.craftGrid}>
            {service.craft.map((item, idx) => (
              <div key={item.title} className={styles.craftItem} data-sd-craft>
                <span className={`type-mono ${styles.craftNum}`}>0{idx + 1}</span>
                <h3 className={styles.craftTitle}>{item.title}</h3>
                <p className={styles.craftDesc}>{item.description}</p>
              </div>
            ))}
          </div>

          <div className={styles.toolsRow}>
            <span className={`type-mono ${styles.toolsLabel}`}>CONFIRMED TOOLS</span>
            <ul className={styles.toolsList} aria-label="Confirmed software tools for this service">
              {service.verifiedTools.map((tool) => (
                <li key={tool} className={styles.toolChip}>
                  {tool}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* SECTION D — How we work */}
      <section id="workflow" className={styles.workflowSection} aria-labelledby="workflow-heading">
        <div className="container">
          <div className={styles.sectionHead}>
            <span className={`type-mono ${styles.kicker}`}>HOW WE WORK</span>
            <h2 id="workflow-heading" className="type-display" style={{ margin: 0 }}>
              Simple four-step handoff.
            </h2>
          </div>

          <div className={styles.connectorWrap} aria-hidden="true">
            <div className={styles.connectorLine} data-sd-connector />
          </div>

          <ol className={styles.workflowGrid}>
            {service.workflow.map((step) => (
              <li key={step.step} className={styles.workflowStep} data-sd-step>
                <span className={`type-mono ${styles.stepNum}`}>{step.step}</span>
                <h3 className={styles.stepTitle}>{step.title}</h3>
                <p className={styles.stepDesc}>{step.description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* SECTION E — Final enquiry + related services */}
      <section className={styles.closingSection} aria-labelledby="closing-heading">
        <div className="container">
          <div className={styles.closingGrid}>
            <div className={styles.closingMain}>
              <h2 id="closing-heading" className={`type-display ${styles.closingHeadline}`}>
                {service.closingHeadline}
              </h2>

              <div className={styles.closingActions}>
                <Link href={`/contact?service=${service.slug}`} className="btn-primary">
                  <span>Start a project</span>
                  <ArrowUpRight size={17} aria-hidden="true" />
                </Link>
              </div>

              <p className={styles.partnershipNote}>
                Looking for ongoing or agency support?{" "}
                <Link
                  href={`/partnership?service=${service.slug}`}
                  className={styles.partnershipLink}
                >
                  Explore partnerships
                </Link>
              </p>
            </div>

            <div className={styles.relatedBlock}>
              <span className={`type-mono ${styles.relatedLabel}`}>RELATED SERVICES</span>
              <ul className={styles.relatedList}>
                {relatedServices.map((rel) => (
                  <li key={rel.slug}>
                    <Link href={`/services/${rel.slug}`} className={styles.relatedLink}>
                      <span className={`type-mono ${styles.relatedNum}`}>{rel.index}</span>
                      <span className={styles.relatedName}>{rel.title}</span>
                      <ArrowUpRight size={16} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
