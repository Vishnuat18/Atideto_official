# Motion System & Engineering Contract (`MOTION_SYSTEM.md`)

## 1. Engine Selection
- **Primary Engine:** `gsap` (`ScrollTrigger`, `Flip`, `useGSAP` via `@gsap/react`) — single unified animation controller.
- **Selective 3D/Shader Layer:** `three` (vanilla Three.js inside one isolated `LivingFrame` component with clean disposal + static DOM fallback). Zero competing animation runtimes.
- **Simple Interactive States:** Native CSS transitions (`transform`, `opacity`, `clip-path`).

## 2. Motion Tokens (`src/motion/tokens.ts`)
- `--dur-instant`: `100ms` (button active press, keyboard focus ring)
- `--dur-micro`: `180ms` (link hover, filter toggle, playhead tap)
- `--dur-component`: `320ms` (nav drawer, preview swap, accordion disclosure)
- `--dur-reveal`: `560ms` (masked editorial image wipe & line reveal)
- `--dur-cinematic`: `780ms` (hero opening beat & route continuity)
- `--stagger-tight`: `45ms` (hero line cascade / 3-frame contact sheet)
- `--stagger-grid`: `85ms` (asymmetric project entrances)
- `--ease-cut`: `cubic-bezier(0.22, 1, 0.36, 1)` (`power3.out` — decisive editing cut that decelerates cleanly)
- `--ease-exit`: `cubic-bezier(0.55, 0, 1, 0.45)` (`power2.in`)

## 3. Engineering & Accessibility Contract
1. **No Hidden Content Trap:** Server-rendered HTML never defaults `.opacity-0` globally without JS/GSAP gate (`html[data-anim="ready"]` or `gsap.from()` inside `useGSAP` with safe revert). If JS fails or slow loads, every text and still remains visible.
2. **Lifecycle Isolation:** Every animation lives inside `useGSAP(..., { scope: containerRef })` or `gsap.matchMedia()`. Unmounts revert transforms cleanly; no orphan `ScrollTrigger` leaks across client navigation.
3. **Reduced Motion (`prefers-reduced-motion: reduce`) & Manual Toggle:** Strips parallax, scroll-scrubbing, pointer tilt, and kinetic cascades; preserves instant state transitions and all clickable/keyboard functionality.
4. **Zero Mobile Pinning Traps:** Native vertical scroll everywhere on `< 1024px` viewports; desktop uses smooth scrubbed depth only without freezing viewport scroll.
