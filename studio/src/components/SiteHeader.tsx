"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { ATIDETO_BRAND } from "@/data/brand";
import styles from "./SiteHeader.module.css";

const NAV_LINKS = [
  { href: "/work", label: "Work", code: "01" },
  { href: "/services", label: "Services", code: "02" },
  { href: "/workflow", label: "Workflow", code: "03" },
  { href: "/partnership", label: "Partnership", code: "04" },
  { href: "/about", label: "About", code: "05" },
  { href: "/contact", label: "Contact", code: "06" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    closeButtonRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [menuOpen]);

  return (
    <>
      <header className={styles.header}>
        <div className={`container ${styles.inner}`}>
          <Link href="/" className={styles.brand} aria-label="Atideto Technologies Home">
            <img
              src={ATIDETO_BRAND.logoEmblemPath}
              alt=""
              width={28}
              height={26}
              className={styles.emblem}
            />
            <span className={styles.brandText}>{ATIDETO_BRAND.name}</span>
          </Link>

          <nav className={styles.navDesktop} aria-label="Primary navigation">
            {NAV_LINKS.map((item) => {
              const isActive =
                pathname === item.href ||
                (item.href !== "/" && pathname?.startsWith(`${item.href}/`));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`${styles.navLink} ${isActive ? styles.navLinkActive : ""}`}
                  aria-current={isActive ? "page" : undefined}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <button
            ref={menuButtonRef}
            type="button"
            className={styles.menuButton}
            aria-label="Open navigation menu"
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation-drawer"
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </header>

      {menuOpen && (
        <div
          id="mobile-navigation-drawer"
          className={styles.drawerBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div className={styles.drawerHeader}>
            <Link href="/" className={styles.brand} onClick={() => setMenuOpen(false)}>
              <img
                src={ATIDETO_BRAND.logoEmblemPath}
                alt=""
                width={28}
                height={26}
                className={styles.emblem}
              />
              <span className={styles.brandText}>{ATIDETO_BRAND.name}</span>
            </Link>
            <button
              ref={closeButtonRef}
              type="button"
              className={styles.menuButton}
              aria-label="Close navigation menu"
              onClick={() => {
                setMenuOpen(false);
                menuButtonRef.current?.focus();
              }}
            >
              <X size={20} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <nav className={styles.drawerNav} aria-label="Mobile site pages">
            <Link
              href="/"
              className={`${styles.drawerLink} ${pathname === "/" ? styles.drawerLinkActive : ""}`}
              onClick={() => setMenuOpen(false)}
            >
              <span>Screening Room</span>
              <span className="type-mono">00</span>
            </Link>
            {NAV_LINKS.map((item) => {
              const isActive =
                pathname === item.href ||
                (item.href !== "/" && pathname?.startsWith(`${item.href}/`));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`${styles.drawerLink} ${isActive ? styles.drawerLinkActive : ""}`}
                  onClick={() => setMenuOpen(false)}
                >
                  <span>{item.label}</span>
                  <span className="type-mono">{item.code}</span>
                </Link>
              );
            })}
          </nav>

          <div className={styles.drawerFooter}>
            <a href={`mailto:${ATIDETO_BRAND.email}`}>{ATIDETO_BRAND.email}</a>
            <span>{ATIDETO_BRAND.location}</span>
          </div>
        </div>
      )}
    </>
  );
}
