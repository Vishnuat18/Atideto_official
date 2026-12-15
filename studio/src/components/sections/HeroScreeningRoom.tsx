"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Play } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { HERO_ROTATING_DISCIPLINES, HERO_SEQUENCE_BEATS } from "@/data/projects";
import { MOTION_TOKENS, prefersReducedMotion } from "@/motion/tokens";
import { ShowreelModal } from "@/components/ShowreelModal";
import { ViewportVideo } from "@/components/ViewportVideo";
import styles from "./HeroScreeningRoom.module.css";

gsap.registerPlugin(ScrollTrigger);

const HEADLINE_LINES = ["Cut for", "motion."];

export function HeroScreeningRoom() {
  const sectionRef = useRef<HTMLElement>(null);
  const desktopStageRef = useRef<HTMLDivElement>(null);
  const mobileStageRef = useRef<HTMLDivElement>(null);
  const copyColRef = useRef<HTMLDivElement>(null);
  const playBtnRef = useRef<HTMLButtonElement>(null);
  const tickerWordRef = useRef<HTMLSpanElement>(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const [disciplineIndex, setDisciplineIndex] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalSeek, setModalSeek] = useState(0);

  const activeBeat = HERO_SEQUENCE_BEATS[activeIndex];

  // Live kinetic cycling service phrase in Hero
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const timer = window.setInterval(() => {
      setDisciplineIndex((prev) => (prev + 1) % HERO_ROTATING_DISCIPLINES.length);
    }, 2400);
    return () => window.clearInterval(timer);
  }, []);

  // Animate each discipline swap with crisp upward mask cut
  useEffect(() => {
    const el = tickerWordRef.current;
    if (!el || prefersReducedMotion()) return;
    gsap.fromTo(
      el,
      { yPercent: 105, opacity: 0.2 },
      { yPercent: 0, opacity: 1, duration: 0.42, ease: MOTION_TOKENS.ease.cut }
    );
  }, [disciplineIndex]);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;

      const ctx = gsap.context(() => {
        const tl = gsap.timeline({ defaults: { ease: MOTION_TOKENS.ease.cut } });

        tl.from("[data-hero-sweep]", {
          scaleX: 0,
          duration: 0.65,
        })
          .from(
            "[data-hero-kicker]",
            {
              opacity: 0,
              letterSpacing: "0.22em",
              y: 8,
              duration: 0.48,
            },
            "-=0.45"
          )
          .from(
            "[data-hero-char]",
            {
              yPercent: 112,
              rotateZ: 2.5,
              duration: 0.58,
              stagger: 0.032,
            },
            "-=0.35"
          )
          .from(
            "[data-hero-fade]",
            {
              opacity: 0,
              y: 14,
              duration: 0.44,
              stagger: 0.07,
            },
            "-=0.3"
          )
          .from(
            "[data-hero-rule]",
            {
              scaleX: 0,
              duration: 0.55,
            },
            "-=0.25"
          );

        // Scroll-linked subtle opposing drift between headline and cinema frame
        if (desktopStageRef.current) {
          gsap.fromTo(
            desktopStageRef.current,
            { scale: 1, yPercent: 0 },
            {
              scale: 1.07,
              yPercent: -6,
              ease: "none",
              scrollTrigger: {
                trigger: sectionRef.current,
                start: "top top",
                end: "bottom top",
                scrub: 0.5,
              },
            }
          );
        }

        if (copyColRef.current) {
          gsap.fromTo(
            copyColRef.current,
            { y: 0 },
            {
              y: -26,
              ease: "none",
              scrollTrigger: {
                trigger: sectionRef.current,
                start: "top top",
                end: "bottom top",
                scrub: 0.5,
              },
            }
          );
        }
      }, sectionRef);

      const stageEl = desktopStageRef.current;
      const section = sectionRef.current;
      const isFinePointer = window.matchMedia("(pointer: fine)").matches;

      if (!stageEl || !section || !isFinePointer) {
        return () => ctx.revert();
      }

      const moveX = gsap.quickTo(stageEl, "x", { duration: 0.5, ease: "power3.out" });
      const onMove = (e: PointerEvent) => {
        const rect = section.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        moveX(nx * -16);
      };
      const onLeave = () => moveX(0);

      section.addEventListener("pointermove", onMove);
      section.addEventListener("pointerleave", onLeave);

      return () => {
        section.removeEventListener("pointermove", onMove);
        section.removeEventListener("pointerleave", onLeave);
        ctx.revert();
      };
    },
    { scope: sectionRef }
  );

  function openReelAt(seconds: number) {
    setModalSeek(seconds);
    setModalOpen(true);
  }

  return (
    <>
      <section ref={sectionRef} className={styles.hero} aria-labelledby="hero-title">
        <div className={styles.topSweep} data-hero-sweep aria-hidden="true" />

        <div className="container">
          <div className={styles.stage}>
            {/* Mobile Art-Directed Portrait Moving Frame */}
            <div ref={mobileStageRef} className={styles.visualMobile}>
              <ViewportVideo
                src={activeBeat.loopVideo}
                poster={activeIndex === 0 ? "/media/editor-hero-mobile.webp" : activeBeat.image}
                alt={`Atideto post-production — ${activeBeat.label}`}
                width={activeIndex === 0 ? 900 : 1280}
                height={activeIndex === 0 ? 1125 : 720}
                priorityPoster={true}
                className={styles.heroImg}
              />
              <div className={styles.mobileScrim} aria-hidden="true" />
            </div>

            {/* Desktop Wide Split Composition */}
            <div ref={desktopStageRef} className={styles.visualDesktop}>
              <ViewportVideo
                src={activeBeat.loopVideo}
                poster={activeBeat.image}
                alt={`Atideto Screening Room — ${activeBeat.label}`}
                width={activeIndex === 0 ? 1600 : 1280}
                height={activeIndex === 0 ? 900 : 720}
                priorityPoster={true}
                className={styles.heroImg}
              />
              <div className={styles.desktopScrim} aria-hidden="true" />
            </div>

            <div ref={copyColRef} className={styles.copyCol}>
              <span className={`type-mono ${styles.kicker}`} data-hero-kicker>
                <span className={styles.liveDot} aria-hidden="true" />
                ATIDETO POST-PRODUCTION
              </span>

              <h1 id="hero-title" className={`type-hero ${styles.headline}`} aria-label="Cut for motion.">
                {HEADLINE_LINES.map((line, lineIdx) => (
                  <span key={line} className={styles.headlineLineMask} aria-hidden="true">
                    {line.split("").map((char, charIdx) => (
                      <span
                        key={`${lineIdx}-${charIdx}`}
                        className={styles.headlineChar}
                        data-hero-char
                      >
                        {char === " " ? "\u00A0" : char}
                      </span>
                    ))}
                  </span>
                ))}
              </h1>

              <div className={styles.tickerRow} data-hero-fade>
                <span className={styles.tickerPrefix}>Editing for</span>
                <span className={styles.tickerViewport} aria-live="polite">
                  <span ref={tickerWordRef} className={styles.tickerWord}>
                    {HERO_ROTATING_DISCIPLINES[disciplineIndex]}
                  </span>
                </span>
              </div>

              <div className={styles.accentRule} data-hero-rule aria-hidden="true" />

              <div className={styles.actionsRow} data-hero-fade>
                <button
                  ref={playBtnRef}
                  type="button"
                  className={styles.playTrigger}
                  onClick={() => openReelAt(activeBeat.seekSeconds)}
                >
                  <span className={styles.playTri} aria-hidden="true">
                    <Play size={13} fill="currentColor" />
                  </span>
                  <span>Play reel</span>
                </button>

                <Link href="/work" className="btn-ghost">
                  <span>View work</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>

          {/* Minimal 3-Frame Timecode Switcher */}
          <div className={styles.stripSection} aria-label="Showreel cut frame selector">
            <div className={styles.stripGrid}>
              {HERO_SEQUENCE_BEATS.map((beat, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={beat.id}
                    type="button"
                    className={`${styles.stripFrameBtn} ${isActive ? styles.stripFrameActive : ""}`}
                    onClick={() => setActiveIndex(idx)}
                    aria-pressed={isActive}
                  >
                    <span className={styles.stripThumbWrap}>
                      <img
                        src={beat.image}
                        alt={`${beat.label} (${beat.timecode})`}
                        width={480}
                        height={270}
                        className={styles.stripThumb}
                      />
                    </span>
                    <span className={styles.stripRule} aria-hidden="true" />
                    <span className={styles.stripMeta}>
                      <span className={`type-mono ${styles.stripTime}`}>
                        <span className={styles.stripTimeDesktop}>{beat.timecode}</span>
                        <span className={styles.stripTimeMobile}>{beat.timecode.slice(3)}</span>
                      </span>
                      <span className={styles.stripLabel}>{beat.label}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <ShowreelModal
        open={modalOpen}
        initialSeekSeconds={modalSeek}
        onClose={() => setModalOpen(false)}
        restoreFocusTo={playBtnRef.current}
      />
    </>
  );
}
