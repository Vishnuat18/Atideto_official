# ATIDETO TECHNOLOGIES — Video Editing & Post-Production Portfolio

Cinematic portfolio and capability showcase for **Atideto Technologies** (`https://www.atideto.in/`), built against the selected **01 · The Screening Room** creative direction from `Atideto_Design_Review.zip`.

## Quick Start
```bash
npm install
npm run dev
```
Open `http://localhost:3000`.

## Production Verification
```bash
npm run typecheck
npm run build
npm run test:e2e
```

## Architecture Overview
- **Framework:** Next.js 15 App Router, React 19, TypeScript
- **Design System:** `src/styles/tokens.css`, `src/styles/globals.css` (60–30–10 obsidian/slate-paper/cobalt system, `Barlow Condensed` + `Plus Jakarta Sans` + `IBM Plex Mono`)
- **Interactive Modules:**
  - `HeroScreeningRoom` — Immediate `▶ Play reel` dialog & 3-frame SMPTE contact sheet (`00:00:00:00`–`00:00:24:08`)
  - `FeaturedWorkShowcase` — Asymmetric multi-ratio work cadence (`16:9`, `9:16`, `4:5`) with muted hover loops
  - `SpliceScrubSection` — 5-stage pixel-registered transformation scrubber & raw/final A/B split wipe
  - `ServiceIndexSection` — Interactive editorial capabilities directory (`01`–`08`) with desktop preview & mobile disclosures
  - `LivingOpticalSection` — 2-plate parallax depth stage + selective Three.js GLSL shader with static fallback
  - `CraftPaperInterlude` — Light editorial counterpoint proving tools (`Premiere Pro`, `DaVinci Resolve`, `After Effects`, `Audition`, `Photoshop`, `Blender`) & 6-stage delivery workflow
  - `ContactComposer` — Validated enquiry form with honest `/api/contact` handling and pre-filled `mailto:atidetotechnologies@gmail.com` fallback
- **Documentation:** See `docs/` (`MASTER_BRIEF.md`, `BRAND_EVIDENCE.md`, `SELECTED_DESIGN.md`, `QA_REPORT.md`, `PERFORMANCE_REPORT.md`, `ASSET_MANIFEST.csv`, `LICENSE_REGISTER.md`, `DEPLOYMENT_GUIDE.md`).
