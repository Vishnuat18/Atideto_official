# Implementation Plan (`IMPLEMENTATION_PLAN.md`)

## Stack Decision
- **Framework:** Next.js 16 (App Router, React 19, TypeScript) — crisp SSR HTML for instant LCP, native dynamic routing (`/work/[slug]`, `/services/[slug]`, `/editors/[slug]`), built-in `next/image`, metadata/SEO, sitemap/robots, and optional Netlify Next.js runtime / static deploy portability.
- **Styling:** Disciplined CSS architecture (`tokens.css`, `typography.css`, `layout.css`, modular component CSS / Tailwind v4 utility layer) with zero bloated UI component dependencies.
- **Animation:** `gsap` (`ScrollTrigger`, `Flip`) + `@gsap/react` (`useGSAP`) + selective `three` for **Chapter 05 Living Optical Composition** (clean GPU cleanup + static fallback).
- **Media Pipeline:** `image-generator` (Nano Banana) + `sharp` (WebP/AVIF/focal crops + pixel-registered LUT grading stages) + `ffmpeg-static` (H.264 MP4 + VP9 WebM video loops & showreel cuts + `.vtt` WebVTT subtitles).

## Route Map
- `/` — Cinematic Homepage (Chapters 00–08)
- `/work` — Filterable Project Index (URL-synced category filter + format badges)
- `/work/[slug]` — Full Case Study with custom accessible Media Player, editing decisions, deliverables & tools
- `/services` — Complete Capabilities Directory
- `/services/[slug]` — Outreach-ready Service Landing Page with direct relevant samples & CTA
- `/editors` & `/editors/[slug]` — Studio Craft Roster (honestly scoped, zero fabricated faces)
- `/about` — Atideto Technologies Post-Production Practice (Salem, Tamil Nadu)
- `/contact` — Validated Enquiry Brief + direct verified email (`atidetotechnologies@gmail.com`) & `+91 6379000598` + `atideto.in/client-connect`
- `/privacy` — Concise Privacy & Enquiry Data Retention Notice
- `/not-found` — Custom Screening-Room 404 page
