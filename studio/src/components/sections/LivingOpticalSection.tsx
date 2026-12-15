"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import * as THREE from "three";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { prefersReducedMotion } from "@/motion/tokens";
import styles from "./LivingOpticalSection.module.css";

gsap.registerPlugin(ScrollTrigger);

export function LivingOpticalSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const bgRef = useRef<HTMLImageElement>(null);
  const fgRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [webglReady, setWebglReady] = useState(false);

  // Subtle Selective Three.js Optical Beam Shader (with complete WebGL disposal & DOM fallback)
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: false,
        powerPreference: "low-power",
      });
    } catch {
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(dpr);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const uniforms = {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0.5, 0.5) },
    };

    const material = new THREE.ShaderMaterial({
      transparent: true,
      uniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec2 uPointer;
        varying vec2 vUv;
        void main() {
          float diag = abs((vUv.x - 0.55) * 0.8 + (vUv.y - 0.55) * 0.6);
          float shimmer = exp(-diag * 9.0) * (0.28 + 0.12 * sin(uTime * 1.15 + vUv.y * 5.0));
          float pointerGlow = exp(-distance(vUv, uPointer) * 3.8) * 0.24;
          vec3 cobalt = vec3(0.21, 0.33, 0.97);
          vec3 sky = vec3(0.18, 0.66, 1.0);
          vec3 col = mix(cobalt, sky, clamp(vUv.y + pointerGlow, 0.0, 1.0));
          gl_FragColor = vec4(col, clamp(shimmer + pointerGlow, 0.0, 0.55));
        }
      `,
    });

    const geometry = new THREE.PlaneGeometry(2, 2);
    const quad = new THREE.Mesh(geometry, material);
    scene.add(quad);

    const syncSize = () => {
      if (!renderer || !stage) return;
      const { width, height } = stage.getBoundingClientRect();
      if (width > 0 && height > 0) {
        renderer.setSize(width, height, false);
      }
    };
    syncSize();
    setWebglReady(true);

    let active = true;
    let inView = false;
    let rafId = 0;

    const observer = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? false;
      },
      { threshold: 0.05 }
    );
    observer.observe(stage);

    const onPointer = (e: PointerEvent) => {
      const rect = stage.getBoundingClientRect();
      uniforms.uPointer.value.set(
        (e.clientX - rect.left) / Math.max(rect.width, 1),
        1 - (e.clientY - rect.top) / Math.max(rect.height, 1)
      );
    };
    stage.addEventListener("pointermove", onPointer);
    window.addEventListener("resize", syncSize);

    const clock = new THREE.Clock();
    const renderLoop = () => {
      if (!active) return;
      if (inView && !document.hidden) {
        uniforms.uTime.value = clock.getElapsedTime();
        renderer?.render(scene, camera);
      }
      rafId = requestAnimationFrame(renderLoop);
    };
    rafId = requestAnimationFrame(renderLoop);

    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      observer.disconnect();
      stage.removeEventListener("pointermove", onPointer);
      window.removeEventListener("resize", syncSize);
      geometry.dispose();
      material.dispose();
      renderer?.dispose();
    };
  }, []);

  // Registered Multi-Plane Depth Parallax (Overscan 4% prevents edge exposure)
  useGSAP(
    () => {
      if (prefersReducedMotion()) return;
      const bg = bgRef.current;
      const fg = fgRef.current;
      const stage = stageRef.current;
      if (!bg || !fg || !stage) return;

      const ctx = gsap.context(() => {
        gsap.fromTo(
          bg,
          { yPercent: -2.5 },
          {
            yPercent: 2.5,
            ease: "none",
            scrollTrigger: {
              trigger: stage,
              start: "top bottom",
              end: "bottom top",
              scrub: true,
            },
          }
        );

        gsap.fromTo(
          fg,
          { yPercent: 3.5, scale: 1.0 },
          {
            yPercent: -3.5,
            scale: 1.03,
            ease: "none",
            scrollTrigger: {
              trigger: stage,
              start: "top bottom",
              end: "bottom top",
              scrub: true,
            },
          }
        );
      }, sectionRef);

      const isFine = window.matchMedia("(pointer: fine)").matches;
      if (!isFine) return () => ctx.revert();

      const fgX = gsap.quickTo(fg, "x", { duration: 0.5, ease: "power3.out" });
      const bgX = gsap.quickTo(bg, "x", { duration: 0.65, ease: "power3.out" });

      const onMove = (e: PointerEvent) => {
        const rect = stage.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        fgX(nx * -22);
        bgX(nx * 7);
      };

      const onLeave = () => {
        fgX(0);
        bgX(0);
      };

      stage.addEventListener("pointermove", onMove);
      stage.addEventListener("pointerleave", onLeave);

      return () => {
        stage.removeEventListener("pointermove", onMove);
        stage.removeEventListener("pointerleave", onLeave);
        ctx.revert();
      };
    },
    { scope: sectionRef }
  );

  return (
    <section ref={sectionRef} className={styles.section} aria-labelledby="living-optical-heading">
      <div className="container">
        <div className={styles.layout}>
          <div className={styles.mediaColumn}>
            <div ref={stageRef} className={styles.stage}>
              <img
                ref={bgRef}
                src="/media/vanguard-bg.webp"
                alt="Dark soundstage wall illuminated by diagonal cobalt projection beam"
                width={1440}
                height={810}
                className={styles.bgLayer}
              />
              <img
                ref={fgRef}
                src="/media/vanguard-fg.webp"
                alt="Separated anodized cinema lens ring and refractive cobalt glass prism"
                width={1440}
                height={810}
                className={styles.fgLayer}
              />
              {webglReady && <canvas ref={canvasRef} className={styles.canvasOverlay} aria-hidden="true" />}

              <div className={styles.hudCorner}>
                <span className={`type-mono ${styles.hudTag}`}>02 · MOTION &amp; DEPTH</span>
                <span className={`type-mono ${styles.hudTag}`}>
                  {webglReady ? "2-PLATE + SHADER" : "2-PLATE STATIC"}
                </span>
              </div>
            </div>
            <div className={`type-mono ${styles.mobileHudStrip}`}>
              <span>02 · MOTION &amp; DEPTH</span>
              <span>{webglReady ? "2-PLATE + SHADER" : "2-PLATE STATIC"}</span>
            </div>
          </div>

          <div className={styles.copyCol}>
            <span className="type-mono" style={{ color: "var(--accent-bright)" }}>
              02 · MOTION &amp; DEPTH
            </span>
            <h2 id="living-optical-heading" className="type-display" style={{ margin: 0 }}>
              Layered optical motion.
            </h2>
            <p className="type-lead" style={{ margin: 0 }}>
              Alpha-isolated plates and scroll depth built for clean transitions.
            </p>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "18px", paddingTop: "8px" }}>
              <Link href="/workflow" className="btn-primary">
                <span>Tools &amp; Workflow</span>
                <ArrowUpRight size={17} aria-hidden="true" />
              </Link>
              <Link href="/work/prism-optical" className="link-cobalt">
                <span>Prism study</span>
                <ArrowUpRight size={17} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
