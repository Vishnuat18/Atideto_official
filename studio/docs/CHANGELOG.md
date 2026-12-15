# Changelog (`CHANGELOG.md`)

## 2.0.0 — 2026-12-15
- **9 Canonical Services:** Consolidated `src/data/services.ts` to 9 unique services (added `Short Film Editing`), mapped to 9 unique post-production images (3 new Nano Banana plates converted to WebP: `service-reels-169.webp`, `service-ai-169.webp`, `service-short-film-169.webp`).
- **5-Section Service Detail Template:** Rebuilt `/services/[slug]` (`ServiceDetailClient`) to strictly five sections A–E per `ATIDETO_SERVICE_AND_PARTNERSHIP_UPDATE.md` — removed embedded lead forms, standalone featured galleries, FAQs, and partnership card lists.
- **Dedicated Partnership Page:** Created `/partnership` (`PartnershipClient`) with strictly 3 text-first sections (P1–P3) and 4 consolidated models (`project-based`, `ongoing`, `campaign-bulk`, `white-label`). Omitted conditional `dedicated` model pending owner verification.
- **Editor Cleanup & Redirects:** Deleted `/editors`, `/editors/[slug]`, and `src/data/editors.ts`; updated `SiteHeader`, `SiteFooter`, `ToolsWorkflowClient`, and `sitemap.ts`; added permanent redirects (`/editors` → `/about`, `/editors/:slug` → `/work`) in `next.config.ts`.
- **Contact Preselection:** Added validated optional `Working arrangement` select and `?service=` + `?partnership=` preselection in `/contact` and `/api/contact`.
- **Services Index Polish:** Switched `/services` to a balanced 3×3 desktop grid (`services.module.css`) removing the 4-column orphan card.

## 1.0.0 — 2026-12-13
- **Selected Direction:** Adopted **01 · The Screening Room** (`design_review/mockups/01-screening-room.png`) per owner direction.
- **Documentation Suite:** Authored complete design, brand evidence, color contrast, typography, storyboard, motion, plugin capability, content, asset manifest, and license documentation in `docs/`.
- **Asset Production:** Generated 10 cohesive art-directed stills via Nano Banana, processed optimized WebP derivatives + C++ Gaussian-sealed alpha foreground layer (`vanguard-fg.webp`) + pixel-registered 5-stage Splice Scrub plates via `sharp`, and encoded 14 playable H.264 MP4 study clips + 7 `.vtt` caption files via `ffmpeg-static`.
- **Application Build:** Implemented Next.js 15 App Router + TypeScript portfolio across 32 static/SSG routes (`/`, `/work`, `/work/[slug]`, `/services`, `/services/[slug]`, `/editors`, `/editors/[slug]`, `/about`, `/contact`, `/privacy`, `/api/contact`, `sitemap.xml`, `robots.txt`).
- **QA & Refinements:** Fixed `/contact` semantic `<h1>`, desktop fold height for 3-frame contact sheet visibility, below-fold GSAP `immediateRender: false` visibility, pixel-exact A/B split alignment, WebVTT non-overlapping boundaries, constrained `9:16`/`4:5` video player framing, and favicon (`src/app/icon.png`). Verified 7/7 Playwright E2E tests and inspected desktop/mobile screenshots.
