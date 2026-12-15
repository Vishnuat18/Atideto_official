"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import { Flip } from "gsap/Flip";
import { STUDIO_PROJECTS, type ServiceSlug } from "@/data/projects";
import { SERVICE_OFFERINGS, isValidServiceSlug } from "@/data/services";
import { MOTION_TOKENS, prefersReducedMotion } from "@/motion/tokens";
import styles from "./WorkCatalogClient.module.css";

gsap.registerPlugin(Flip);

export function WorkCatalogClient() {
  const router = useRouter();
  const gridRef = useRef<HTMLDivElement>(null);
  const flipStateRef = useRef<ReturnType<typeof Flip.getState> | null>(null);

  const [activeFilter, setActiveFilter] = useState<string>("all");

  useEffect(() => {
    const syncFromLocation = () => {
      const params = new URLSearchParams(window.location.search);
      setActiveFilter(params.get("service") || "all");
    };
    syncFromLocation();
    window.addEventListener("popstate", syncFromLocation);
    return () => window.removeEventListener("popstate", syncFromLocation);
  }, []);

  const filteredProjects = useMemo(() => {
    if (activeFilter === "all") return STUDIO_PROJECTS;
    return STUDIO_PROJECTS.filter((p) => p.serviceSlugs.includes(activeFilter as ServiceSlug));
  }, [activeFilter]);

  function selectFilter(next: string) {
    if (gridRef.current && !prefersReducedMotion()) {
      flipStateRef.current = Flip.getState("[data-catalog-card]");
    }
    setActiveFilter(next);
    const params = new URLSearchParams(window.location.search);
    if (next === "all") {
      params.delete("service");
    } else {
      params.set("service", next);
    }
    const qs = params.toString();
    router.replace(qs ? `/work?${qs}` : "/work", { scroll: false });
  }

  useEffect(() => {
    const state = flipStateRef.current;
    if (!state || prefersReducedMotion()) {
      flipStateRef.current = null;
      return;
    }
    flipStateRef.current = null;
    Flip.from(state, {
      duration: MOTION_TOKENS.duration.component,
      ease: MOTION_TOKENS.ease.cut,
      stagger: 0.03,
      absolute: false,
      onEnter: (els) => gsap.fromTo(els, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.3 }),
    });
  }, [activeFilter]);

  return (
    <section className={styles.pageSection}>
      <div className="container">
        <header className={styles.header}>
          <span className="type-mono" style={{ color: "var(--accent-bright)", display: "block", marginBottom: "8px" }}>
            WORK
          </span>
          <h1 className="type-hero" style={{ margin: "0 0 12px" }}>
            Studio studies.
          </h1>
          <p className="type-lead" style={{ maxWidth: "520px", margin: 0 }}>
            Service-aligned editing samples across video, audio, and motion.
          </p>
        </header>

        <div className={styles.filterRow} role="group" aria-label="Filter studies by editing service">
          <button
            type="button"
            className={`${styles.filterBtn} ${activeFilter === "all" ? styles.filterBtnActive : ""}`}
            onClick={() => selectFilter("all")}
            aria-pressed={activeFilter === "all"}
          >
            All Studies ({STUDIO_PROJECTS.length})
          </button>
          {SERVICE_OFFERINGS.map((service) => (
            <button
              key={service.slug}
              type="button"
              className={`${styles.filterBtn} ${activeFilter === service.slug ? styles.filterBtnActive : ""}`}
              onClick={() => selectFilter(service.slug)}
              aria-pressed={activeFilter === service.slug}
            >
              {service.title}
            </button>
          ))}
        </div>

        <p className={`type-mono ${styles.statusText}`} role="status" aria-live="polite">
          SHOWING {filteredProjects.length} {filteredProjects.length === 1 ? "STUDY" : "STUDIES"}
          {activeFilter !== "all" ? ` · FILTER: ${activeFilter.toUpperCase()}` : ""}
        </p>

        <div ref={gridRef} className={styles.grid}>
          {filteredProjects.length === 0 ? (
            <div
              style={{
                gridColumn: "1 / -1",
                padding: "32px 24px",
                background: "var(--bg-slate)",
                border: "1px solid var(--border-subtle)",
                borderRadius: "var(--radius-frame)",
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                gap: "12px",
              }}
            >
              <p style={{ margin: 0, color: "var(--text-primary)", fontSize: "1.0625rem" }}>
                No public concept study published for this filter yet.
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}>
                {isValidServiceSlug(activeFilter) ? (
                  <>
                    <Link href={`/services/${activeFilter}`} className="btn-primary">
                      Explore service details
                    </Link>
                    <Link href={`/contact?service=${activeFilter}`} className="btn-ghost">
                      Request a sample edit
                    </Link>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => selectFilter("all")}
                  >
                    Show all studies
                  </button>
                )}
              </div>
            </div>
          ) : (
            filteredProjects.map((project) => {
            const thumbClass =
              project.aspectRatio === "9:16"
                ? styles.thumbPortrait
                : project.aspectRatio === "4:5"
                  ? styles.thumbProduct
                  : "";

            return (
              <Link
                key={project.slug}
                href={`/work/${project.slug}`}
                className={styles.card}
                data-catalog-card
                data-flip-id={project.slug}
              >
                <div className={`${styles.thumbWrap} ${thumbClass}`}>
                  <img
                    src={project.poster}
                    alt={project.posterAlt}
                    width={project.slug === "cinema-brand-cut" ? 1600 : 1280}
                    height={project.slug === "cinema-brand-cut" ? 900 : 720}
                    style={{ objectPosition: project.focalPoint }}
                    className={styles.thumbImg}
                  />
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "12px" }}>
                  <h2 className="type-h3" style={{ margin: 0 }}>{project.title}</h2>
                  <span className="type-mono" style={{ color: "var(--text-muted)" }}>{project.timecode}</span>
                </div>
                <span style={{ fontSize: "0.875rem", color: "var(--accent-link)" }}>{project.categoryLabel}</span>
                <p style={{ margin: 0, fontSize: "0.9375rem", color: "var(--text-secondary)" }}>
                  {project.subtitle}
                </p>
              </Link>
            );
          })
          )}
        </div>
      </div>
    </section>
  );
}
