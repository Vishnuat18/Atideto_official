# Development Status (`DEVELOPMENT_STATUS.md`)

**Last Updated:** 2026-12-15  
**Current Phase:** V4 Service-Detail (5-Section A–E), Partnership Page & Editor Removal Complete

## Completed Work
- Maintained **01 · The Screening Room** visual identity (`#07080B`, `#121722`, `#ECEFF4`, `#3653F8` / `#2EA8FF`, `Barlow Condensed`, `Plus Jakarta Sans`, `IBM Plex Mono`).
- Streamlined homepage to `HeroScreeningRoom` (kinetic character/ticker animations) → `ServiceIndexSection` (`01`) → `LivingOpticalSection` (`02`) → `ContactComposer` (`03`).
- Moved tools & delivery workflow to dedicated `/workflow` route with icons and scroll-linked progress rail.
- Updated canonical service catalog (`src/data/services.ts`) to **9 non-duplicated services**, adding **Short Film Editing** (`/services/short-film-editing`), with **9 unique service-specific images** (generated `service-reels-169.webp`, `service-ai-169.webp`, and `service-short-film-169.webp` via Nano Banana alongside existing post-production plates).
- Rebuilt `/services/[slug]` via shared `ServiceDetailClient` to strictly **5 sections (A–E)**: Hero, Editing styles, Craft & confirmed tools, 4-step workflow, Final enquiry + related services.
- Added dedicated text-first `/partnership` page (`PartnershipClient`) with strictly **3 sections (P1–P3)** and 4 consolidated engagement models (`project-based`, `ongoing`, `campaign-bulk`, `white-label`); omitted `Dedicated editing support` until operationally confirmed as distinct reserved capacity.
- Removed `/editors`, `/editors/[slug]`, `src/data/editors.ts`, and all public/sitemap editor links; configured permanent redirects in `next.config.ts` (`/editors` → `/about`, `/editors/:slug` → `/work`).
- Updated `/contact` and `/api/contact` with validated, editable `service` and `partnership` query-parameter preselection.
- Switched `/services` index grid to a balanced 3×3 desktop layout (`services.module.css`).

## Verification Status
- `npm run lint`: Passed (0 errors, 0 warnings)
- `npm run typecheck`: Passed (exit 0)
- `npm run build` (`NODE_OPTIONS=--dns-result-order=ipv4first`): Passed (`30/30` routes)
- `npx playwright test`: `7/7` passed across 22 routes (desktop/mobile visual screenshots inspected in `qa_screenshots/v4/`).

## Remaining Owner Confirmations
- Confirm whether `Dedicated editing support` (reserved capacity distinct from `Ongoing editing partnership`) should be published on `/partnership`.
- Confirm whether CapCut / Illustrator / Fusion or specific AI tools are officially used before listing them in `verifiedTools`.
- Replace `Concept / Studio Study` demo entries with client-approved project footage when available.
- Optionally set `CONTACT_WEBHOOK_URL` for live server-side contact relay.
