"use client";

import { useRef } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { ATIDETO_BRAND } from "@/data/brand";
import { MOTION_TOKENS, prefersReducedMotion } from "@/motion/tokens";
import styles from "./AboutPageClient.module.css";

gsap.registerPlugin(ScrollTrigger);

const PRINCIPLES = [
  {
    number: "01",
    title: "Clarity first",
    copy: "Understand the message and audience before making creative choices.",
  },
  {
    number: "02",
    title: "Care in the details",
    copy: "Give pacing, composition, sound and visual consistency the attention they deserve.",
  },
  {
    number: "03",
    title: "Honest collaboration",
    copy: "Set clear expectations, invite feedback and represent our work accurately.",
  },
] as const;

export function AboutPageClient() {
  const rootRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;

      const ctx = gsap.context(() => {
        // One restrained hero timeline (~850ms total)
        const tl = gsap.timeline({ defaults: { ease: MOTION_TOKENS.ease.cut } });

        tl.from("[data-about-label]", { opacity: 0, y: 8, duration: 0.32 })
          .from(
            "[data-about-h1-line]",
            { yPercent: 108, duration: 0.52, stagger: 0.07 },
            "-=0.2"
          )
          .from(
            "[data-about-hero-body]",
            { opacity: 0, y: 8, duration: 0.36, stagger: 0.07 },
            "-=0.28"
          )
          .from(
            "[data-about-frame-main]",
            { opacity: 0, y: 18, rotate: -2, scale: 0.98, duration: 0.68, ease: "power3.out" },
            "-=0.55"
          )
          .from(
            "[data-about-frame-portrait]",
            { opacity: 0, y: 14, rotate: 1.5, duration: 0.58, ease: "power3.out" },
            "-=0.52"
          )
          .from(
            "[data-about-filmstrip]",
            { opacity: 0, y: 16, rotate: -1, duration: 0.56, ease: "power3.out" },
            "-=0.54"
          )
          .from(
            "[data-about-playhead]",
            { scaleX: 0, duration: 0.4, ease: "power2.out" },
            "-=0.25"
          );

        // Section B — Studio reveal
        gsap.from("[data-about-studio]", {
          opacity: 0.2,
          y: 12,
          duration: 0.45,
          stagger: 0.08,
          ease: MOTION_TOKENS.ease.cut,
          immediateRender: false,
          scrollTrigger: {
            trigger: "#the-studio",
            start: "top 85%",
            once: true,
          },
        });

        // Section C — Principles stagger
        gsap.from("[data-about-principle]", {
          opacity: 0.2,
          y: 10,
          duration: 0.34,
          stagger: 0.06,
          ease: MOTION_TOKENS.ease.cut,
          immediateRender: false,
          scrollTrigger: {
            trigger: "#what-we-believe",
            start: "top 84%",
            once: true,
          },
        });

        // Section D — Closing invitation
        gsap.from("[data-about-closing]", {
          opacity: 0.2,
          y: 8,
          duration: 0.36,
          ease: MOTION_TOKENS.ease.cut,
          immediateRender: false,
          scrollTrigger: {
            trigger: "#about-closing",
            start: "top 88%",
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
      {/* SECTION A — Hero: Identity and craft */}
      <section className={styles.heroSection} aria-labelledby="about-hero-heading">
        <div className="container">
          <div className={styles.heroGrid}>
            <div className={styles.heroCopy}>
              <span className={`type-mono ${styles.label}`} data-about-label>
                ABOUT ATIDETO
              </span>

              <h1 id="about-hero-heading" className={`type-hero ${styles.heroTitle}`}>
                <span className={styles.lineMask}>
                  <span className={styles.lineInner} data-about-h1-line>
                    Every frame
                  </span>
                </span>
                <span className={styles.lineMask}>
                  <span className={styles.lineInner} data-about-h1-line>
                    has a purpose.
                  </span>
                </span>
              </h1>

              <p className={styles.heroBody} data-about-hero-body>
                We are {ATIDETO_BRAND.name}, a creative technology company in {ATIDETO_BRAND.location}. Our video editing and post-production work brings footage, sound and motion together to tell stories with clarity and intention.
              </p>

              <div className={styles.heroActions} data-about-hero-body>
                <Link href="/work" className="btn-primary">
                  <span>Explore our work</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link href="/contact" className={styles.secondaryLink}>
                  <span>Start a project</span>
                  <ArrowUpRight size={15} className={styles.arrow} aria-hidden="true" />
                </Link>
              </div>
            </div>

            <figure className={styles.heroArtFigure}>
              <div className={styles.artStage} aria-hidden="true">
                {/* Layer 1: Analog 35mm contact strip behind both frames */}
                <img
                  src="/media/about/about-hero-filmstrip.webp"
                  alt=""
                  width={900}
                  height={240}
                  className={styles.filmstripLayer}
                  data-about-filmstrip
                />

                {/* Layer 2: Main slightly tilted landscape film frame */}
                <img
                  src="/media/about/about-hero-frame-main.webp"
                  alt=""
                  width={1000}
                  height={720}
                  className={styles.mainFrameLayer}
                  data-about-frame-main
                />

                {/* Layer 3: Smaller overlapping portrait film frame */}
                <img
                  src="/media/about/about-hero-frame-portrait.webp"
                  alt=""
                  width={560}
                  height={720}
                  className={styles.portraitFrameLayer}
                  data-about-frame-portrait
                />

                {/* Layer 4: Slim cobalt editing playhead line & tick marks */}
                <div className={styles.playheadRule} data-about-playhead>
                  <span className={styles.playheadTick} />
                  <span className={styles.playheadCap} />
                </div>
              </div>
              <figcaption className={`type-mono ${styles.artCaption}`}>
                Studio visual study.
              </figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* SECTION B — Who we are / what we do now */}
      <section id="the-studio" className={styles.studioSection} aria-labelledby="studio-heading">
        <div className="container">
          <div className={styles.studioGrid}>
            <div className={styles.studioCopy} data-about-studio>
              <span className={`type-mono ${styles.label}`}>THE STUDIO</span>
              <h2 id="studio-heading" className={`type-display ${styles.sectionTitle}`}>
                From footage to a finished story.
              </h2>
              <p className={styles.bodyCopy}>
                We focus on the space between recording and the final screen. From creator content and brand videos to motion graphics and color grading, our work is about shaping the message, finding the right pace and refining the details that make a video feel complete.
              </p>
              <p className={styles.bodyCopy}>
                We work with creators, brands and agencies looking for thoughtful post-production support, with the scope shaped around each project.
              </p>
              <Link href="/services" className={styles.inlineLink}>
                <span>Explore our services</span>
                <ArrowUpRight size={15} className={styles.arrow} aria-hidden="true" />
              </Link>
            </div>

            <div className={styles.studioArtWrap} data-about-studio>
              <img
                src="/media/about/about-studio-contact-sheet.webp"
                alt=""
                width={960}
                height={700}
                loading="lazy"
                className={styles.contactSheetImg}
              />
            </div>
          </div>
        </div>
      </section>

      {/* SECTION C — Our direction and standards */}
      <section
        id="what-we-believe"
        className={styles.believeSection}
        aria-labelledby="believe-heading"
      >
        <div className="container">
          <div className={styles.believeGrid}>
            <div className={styles.goalCol}>
              <span className={`type-mono ${styles.label}`}>WHAT WE BELIEVE</span>
              <h2 id="believe-heading" className={`type-display ${styles.sectionTitle}`}>
                Make good work. Build lasting trust.
              </h2>
              <p className={styles.bodyCopy}>
                Our goal is to become a dependable creative partner for people and businesses that value thoughtful storytelling, consistent visual quality and a collaborative way of working.
              </p>
              <p className={styles.trustNote}>
                Concept and studio studies are clearly identified in our portfolio.{" "}
                <Link href="/workflow" className={styles.trustLink}>
                  See how we work
                </Link>
              </p>
            </div>

            <div className={styles.principlesCol}>
              <h3 className={`type-mono ${styles.principlesSubhead}`}>
                WHAT GUIDES OUR WORK
              </h3>
              <ol className={styles.principlesList}>
                {PRINCIPLES.map((item) => (
                  <li key={item.number} className={styles.principleRow} data-about-principle>
                    <span className={`type-mono ${styles.principleNum}`}>{item.number}</span>
                    <div className={styles.principleBody}>
                      <strong className={styles.principleTitle}>{item.title}</strong>
                      <p className={styles.principleCopy}>{item.copy}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION D — Closing invitation */}
      <section
        id="about-closing"
        className={styles.closingSection}
        aria-labelledby="about-closing-heading"
      >
        <div className="container">
          <div className={styles.closingBox} data-about-closing>
            <div className={styles.closingPlayhead} aria-hidden="true" />
            <div className={styles.closingInner}>
              <div className={styles.closingText}>
                <h2 id="about-closing-heading" className={`type-display ${styles.closingTitle}`}>
                  Let’s make something worth watching.
                </h2>
                <p className={styles.closingBody}>
                  Tell us what you are working on, what you want to communicate and what a successful video looks like to you.
                </p>
              </div>
              <div className={styles.closingActions}>
                <Link href="/contact" className="btn-primary">
                  <span>Start a project</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link href="/partnership" className={styles.secondaryLink}>
                  <span>Explore partnerships</span>
                  <ArrowUpRight size={15} className={styles.arrow} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
