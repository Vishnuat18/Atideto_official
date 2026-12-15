"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ATIDETO_BRAND } from "@/data/brand";
import styles from "./SiteFooter.module.css";

export function SiteFooter() {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem("atideto-reduced-motion");
    if (saved === "true") {
      document.documentElement.dataset.reducedMotion = "true";
      setReduced(true);
    } else if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setReduced(true);
    }
  }, []);

  function toggleMotion() {
    const next = !reduced;
    setReduced(next);
    if (next) {
      document.documentElement.dataset.reducedMotion = "true";
      window.localStorage.setItem("atideto-reduced-motion", "true");
    } else {
      delete document.documentElement.dataset.reducedMotion;
      window.localStorage.setItem("atideto-reduced-motion", "false");
    }
    window.dispatchEvent(new CustomEvent("atideto:motion-change", { detail: { reduced: next } }));
  }

  return (
    <footer className={styles.footer}>
      <div className="container">
        <div className={styles.topGrid}>
          <div className={styles.brandCol}>
            <Link href="/" className={styles.brandRow}>
              <img
                src={ATIDETO_BRAND.logoEmblemPath}
                alt=""
                width={26}
                height={24}
              />
              <span>{ATIDETO_BRAND.name}</span>
            </Link>
            <p style={{ margin: 0 }}>
              Video editing, color grading, and motion post-production — {ATIDETO_BRAND.location}.
            </p>
          </div>

          <div>
            <p className={`type-mono ${styles.colHeading}`}>PORTFOLIO</p>
            <ul className={styles.linkList}>
              <li>
                <Link href="/work" className={styles.footerLink}>Work</Link>
              </li>
              <li>
                <Link href="/services" className={styles.footerLink}>Services</Link>
              </li>
              <li>
                <Link href="/workflow" className={styles.footerLink}>Tools &amp; Workflow</Link>
              </li>
              <li>
                <Link href="/partnership" className={styles.footerLink}>Partnership</Link>
              </li>
              <li>
                <Link href="/about" className={styles.footerLink}>About</Link>
              </li>
              <li>
                <Link href="/contact" className={styles.footerLink}>Contact</Link>
              </li>
            </ul>
          </div>

          <div>
            <p className={`type-mono ${styles.colHeading}`}>DIRECT CHANNELS</p>
            <ul className={styles.linkList}>
              <li>
                <a href={`mailto:${ATIDETO_BRAND.email}`} className={styles.footerLink}>
                  {ATIDETO_BRAND.email}
                </a>
              </li>
              <li>
                <a href={ATIDETO_BRAND.phoneHref} className={styles.footerLink}>
                  {ATIDETO_BRAND.phone}
                </a>
              </li>
              <li>
                <a
                  href={ATIDETO_BRAND.clientConnectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.footerLink}
                >
                  Client Connect Portal <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  href={ATIDETO_BRAND.officialSite}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.footerLink}
                >
                  atideto.in <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className={styles.bottomBar}>
          <span>© 2026 {ATIDETO_BRAND.name}. Concept studio studies clearly labeled.</span>
          <div className={styles.bottomRight}>
            <Link href="/privacy" className={styles.footerLink}>Privacy Policy</Link>
            <button
              type="button"
              onClick={toggleMotion}
              className={styles.motionToggle}
              aria-pressed={reduced}
            >
              <span>MOTION:</span>
              <strong>{reduced ? "REDUCED" : "STANDARD"}</strong>
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
