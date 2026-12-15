export const MOTION_TOKENS = {
  duration: {
    instant: 0.1,
    micro: 0.18,
    component: 0.32,
    reveal: 0.56,
    cinematic: 0.78,
  },
  stagger: {
    tight: 0.045,
    grid: 0.085,
  },
  ease: {
    cut: "power3.out",
    exit: "power2.in",
    linear: "none",
  },
} as const;

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  if (document.documentElement.dataset.reducedMotion === "true") return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
