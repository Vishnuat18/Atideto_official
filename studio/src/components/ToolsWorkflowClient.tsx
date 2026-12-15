"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  AudioWaveform,
  Box,
  ClipboardList,
  FileVideo,
  Film,
  Layers,
  MessageSquare,
  Palette,
  Repeat,
  Scissors,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { ATIDETO_BRAND, type ToolIconKey } from "@/data/brand";
import { MOTION_TOKENS, prefersReducedMotion } from "@/motion/tokens";
import styles from "./ToolsWorkflowClient.module.css";

gsap.registerPlugin(ScrollTrigger);

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Brief",
    detail: "Share footage, target ratio, and deadline.",
    Icon: ClipboardList,
  },
  {
    step: "02",
    title: "Cut",
    detail: "Shape the hook, pacing, and story arc.",
    Icon: Scissors,
  },
  {
    step: "03",
    title: "Grade & Motion",
    detail: "Balance color, titles, and vocal mix.",
    Icon: SlidersHorizontal,
  },
  {
    step: "04",
    title: "Review",
    detail: "Send timestamped notes for fast fixes.",
    Icon: MessageSquare,
  },
  {
    step: "05",
    title: "Export",
    detail: "Render 16:9, 9:16, and 4:5 with captions.",
    Icon: FileVideo,
  },
  {
    step: "06",
    title: "Deliver",
    detail: "One-off delivery or recurring pipeline.",
    Icon: Repeat,
  },
] as const;

function renderToolIcon(key: ToolIconKey) {
  switch (key) {
    case "film":
      return <Film size={22} strokeWidth={1.75} aria-hidden="true" />;
    case "palette":
      return <Palette size={22} strokeWidth={1.75} aria-hidden="true" />;
    case "sparkles":
      return <Sparkles size={22} strokeWidth={1.75} aria-hidden="true" />;
    case "waveform":
      return <AudioWaveform size={22} strokeWidth={1.75} aria-hidden="true" />;
    case "layers":
      return <Layers size={22} strokeWidth={1.75} aria-hidden="true" />;
    case "box":
      return <Box size={22} strokeWidth={1.75} aria-hidden="true" />;
  }
}

export function ToolsWorkflowClient() {
  const pageRef = useRef<HTMLDivElement>(null);
  const railFillRef = useRef<HTMLDivElement>(null);
  const [activeStep, setActiveStep] = useState(0);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;

      const mm = gsap.matchMedia();
      const ctx = gsap.context(() => {
        const introTl = gsap.timeline({ defaults: { ease: MOTION_TOKENS.ease.cut } });
        introTl
          .from("[data-wf-sweep]", { scaleX: 0, duration: 0.65 })
          .from(
            "[data-wf-title-line]",
            { yPercent: 108, duration: 0.52, stagger: 0.08 },
            "-=0.45"
          )
          .from(
            "[data-wf-fade]",
            { opacity: 0, y: 12, duration: 0.4, stagger: 0.06 },
            "-=0.25"
          );

        // Stagger tool cards safely (never permanently hidden on SSR/full-page screenshot)
        gsap.from("[data-tool-card]", {
          y: 22,
          opacity: 0.25,
          duration: 0.5,
          stagger: 0.07,
          ease: MOTION_TOKENS.ease.cut,
          immediateRender: false,
          scrollTrigger: {
            trigger: "[data-tools-grid]",
            start: "top 86%",
            once: true,
          },
        });

        // Subtle crisp tool icon pop on entrance (stays optically straight)
        gsap.from("[data-tool-badge]", {
          scale: 0.92,
          duration: 0.42,
          stagger: 0.05,
          ease: MOTION_TOKENS.ease.cut,
          immediateRender: false,
          scrollTrigger: {
            trigger: "[data-tools-grid]",
            start: "top 86%",
            once: true,
          },
        });

        // Scroll-linked cobalt timeline rail: horizontal on desktop, vertical on mobile
        if (railFillRef.current) {
          mm.add("(min-width: 960px)", () => {
            gsap.fromTo(
              railFillRef.current,
              { scaleX: 0, scaleY: 1 },
              {
                scaleX: 1,
                scaleY: 1,
                ease: "none",
                scrollTrigger: {
                  trigger: "[data-workflow-list]",
                  start: "top 82%",
                  end: "bottom 65%",
                  scrub: 0.35,
                },
              }
            );
          });
          mm.add("(max-width: 959px)", () => {
            gsap.fromTo(
              railFillRef.current,
              { scaleX: 1, scaleY: 0 },
              {
                scaleX: 1,
                scaleY: 1,
                ease: "none",
                scrollTrigger: {
                  trigger: "[data-workflow-list]",
                  start: "top 82%",
                  end: "bottom 65%",
                  scrub: 0.35,
                },
              }
            );
          });
        }

        // Workflow step node reveals
        gsap.from("[data-wf-step]", {
          x: -16,
          opacity: 0.25,
          duration: 0.46,
          stagger: 0.08,
          ease: MOTION_TOKENS.ease.cut,
          immediateRender: false,
          scrollTrigger: {
            trigger: "[data-workflow-list]",
            start: "top 82%",
            once: true,
          },
        });
      }, pageRef);

      return () => {
        mm.revert();
        ctx.revert();
      };
    },
    { scope: pageRef }
  );

  return (
    <div ref={pageRef} className={styles.page}>
      {/* Band 1: Minimal Dark Header */}
      <section className={styles.heroBand} aria-labelledby="workflow-hero-heading">
        <div className={styles.sweepLine} data-wf-sweep aria-hidden="true" />
        <div className="container">
          <span className={`type-mono ${styles.kicker}`} data-wf-fade>
            TOOLS &amp; WORKFLOW
          </span>

          <h1 id="workflow-hero-heading" className={`type-hero ${styles.heroTitle}`}>
            <span className={styles.lineMask}>
              <span className={styles.lineInner} data-wf-title-line>
                Built for speed.
              </span>
            </span>
            <span className={styles.lineMask}>
              <span className={styles.lineInner} data-wf-title-line>
                Cut with precision.
              </span>
            </span>
          </h1>

          <p className={`type-lead ${styles.heroLead}`} data-wf-fade>
            Our post-production stack and six-step delivery pipeline.
          </p>
        </div>
      </section>

      {/* Band 2: Light Paper Counterpoint — Tools Grid with Icons & Hover Motion */}
      <section className={styles.paperBand} aria-labelledby="tools-section-heading">
        <div className="container">
          <div className={styles.sectionHeader}>
            <div>
              <span className={`type-mono ${styles.kickerPaper}`}>01 · SOFTWARE STACK</span>
              <h2 id="tools-section-heading" className={`type-display ${styles.paperHeading}`}>
                Core tools.
              </h2>
            </div>
            <Link href="/work" className={styles.paperTopLink}>
              <span>View studies</span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>

          <div className={styles.toolsGrid} data-tools-grid>
            {ATIDETO_BRAND.confirmedTools.map((tool, idx) => (
              <article key={tool.name} className={styles.toolCard} data-tool-card>
                <div className={styles.toolCardTop}>
                  <div className={styles.toolBadge} data-tool-badge>
                    <span className={styles.toolIconWrap}>{renderToolIcon(tool.iconKey)}</span>
                    <span className={`type-mono ${styles.toolCode}`}>{tool.code}</span>
                  </div>
                  <span className={`type-mono ${styles.toolIndex}`}>0{idx + 1}</span>
                </div>

                <div className={styles.toolBody}>
                  <span className={`type-mono ${styles.toolDisc}`}>{tool.discipline}</span>
                  <h3 className={styles.toolName}>{tool.name}</h3>
                  <p className={styles.toolNote}>{tool.evidenceNote}</p>
                </div>

                <Link href={`/work/${tool.studySlug}`} className={styles.toolLink}>
                  <span>Watch linked study</span>
                  <ArrowUpRight size={15} className={styles.toolLinkArrow} aria-hidden="true" />
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Band 3: Dark Obsidian — Scroll-Animated 6-Step Delivery Pipeline */}
      <section className={styles.pipelineBand} aria-labelledby="pipeline-section-heading">
        <div className="container">
          <div className={styles.sectionHeaderDark}>
            <div>
              <span className={`type-mono ${styles.kicker}`}>02 · DELIVERY PIPELINE</span>
              <h2 id="pipeline-section-heading" className="type-display" style={{ margin: 0 }}>
                How we work.
              </h2>
            </div>
            <Link href="/services" className="link-cobalt">
              <span>All services</span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>

          <div className={styles.timelineWrap} data-workflow-list>
            <div className={styles.railTrack} aria-hidden="true">
              <div ref={railFillRef} className={styles.railFill} />
            </div>

            <ol className={styles.stepList}>
              {WORKFLOW_STEPS.map((item, idx) => {
                const Icon = item.Icon;
                const isActive = idx === activeStep;
                return (
                  <li key={item.step} className={styles.stepItem} data-wf-step>
                    <button
                      type="button"
                      className={`${styles.stepButton} ${isActive ? styles.stepActive : ""}`}
                      onMouseEnter={() => setActiveStep(idx)}
                      onFocus={() => setActiveStep(idx)}
                      onClick={() => setActiveStep(idx)}
                      aria-current={isActive ? "step" : undefined}
                    >
                      <span className={styles.stepNode}>
                        <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                      </span>

                      <span className={styles.stepContent}>
                        <span className={`type-mono ${styles.stepNum}`}>STEP {item.step}</span>
                        <span className={styles.stepTitle}>{item.title}</span>
                        <span className={styles.stepDetail}>{item.detail}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>

          <div className={styles.ctaRow}>
            <Link href="/contact" className="btn-primary">
              <span>Start a project</span>
              <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
            <Link href="/partnership" className="btn-ghost">
              <span>Partnership</span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
