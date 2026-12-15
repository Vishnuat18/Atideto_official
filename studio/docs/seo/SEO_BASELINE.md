# SEO Baseline — Atideto Editor Portfolio (`studio/`)

- **Scope**: Exclusively `studio/` (Next.js `15.5.29` App Router video editing & post-production portfolio). The main Atideto Technologies Vite app was not modified.
- **Snapshot artifact**: `studio/docs/seo/CONTENT_PROTECTION_BASELINE.json`
- **Captured at**: `2026-12-15` (pre-change production build tested with `NEXT_PUBLIC_SITE_URL=https://studio.atideto.in` on `http://127.0.0.1:3188`).
- **Actual production domain note**: The portfolio is configured for a Vercel subdomain via `NEXT_PUBLIC_SITE_URL` / `VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL` (`studio/src/lib/siteUrl.ts`). `https://studio.atideto.in` was used as the test origin during local inspection; confirm the final bound subdomain in Vercel before submitting properties to Search Console or Bing Webmaster Tools.

## Architecture Snapshot
- **Framework**: Next.js `15.5.29`, React `19.1.0`, TypeScript `5.8.3`
- **Styling**: Pure CSS Modules + CSS custom properties (no Tailwind in `studio/`; isolated via `studio/postcss.config.cjs`)
- **Animation**: GSAP `3.13.0` (`ScrollTrigger`, `Flip`, `@gsap/react`), selective Three.js (`LivingOpticalSection.tsx`) with DOM fallback and `prefers-reduced-motion` support
- **Hosting target**: Vercel (Next.js preset, Root Directory `studio`)
- **Routes audited (`23` canonical indexable routes)**:
  - `/`
  - `/work`, `/work/cinema-brand-cut`, `/work/editing-bay-pacing`, `/work/multi-format-ads`, `/work/product-optic-grade`, `/work/podcast-studio-mix`, `/work/prism-optical`
  - `/services`, `/services/reels-shorts`, `/services/youtube-editing`, `/services/product-ads`, `/services/social-ads`, `/services/brand-films`, `/services/podcast-repurposing`, `/services/motion-graphics`, `/services/ai-assisted-video`, `/services/short-film-editing`
  - `/workflow`, `/partnership`, `/about`, `/contact`, `/privacy`
- **Legacy redirects**: `/editors` -> `308 /about`, `/editors/assembly-and-pacing` -> `308 /work`
- **Not found**: `/missing-study-route` -> `404`
- **Media baseline**: `20` image files (`.webp`/`.png`/`.jpg`), `14` `.mp4` videos (`H.264`, silent visual demonstrations), `7` English WebVTT caption tracks (`/media/captions/*.vtt`).
- **Analytics & verification**: No analytics script, cookie banner, Google Search Console token, Bing verification token, or IndexNow key was configured in `studio/`.

## Key Baseline Gaps Found
- `10 / 23` routes missing `rel="canonical"` (`/`, `/work`, all 6 `/work/[slug]`, `/workflow`, `/privacy`).
- `23 / 23` routes missing `og:url`.
- `23 / 23` routes inherited the homepage `twitter:title` (`Atideto Technologies — Cut for Motion`) and default OG image on Twitter cards.
- `16 / 23` routes had zero JSON-LD structured data.
- All 6 `/work/[slug]` `VideoObject` entries used relative `thumbnailUrl` and `contentUrl` and omitted `duration`, `encodingFormat`, `width`, `height`, and `caption`.
- `/work` statically bailed out via `useSearchParams()` + `<Suspense>`, shipping `Loading studio index...` (`ssrH1: false`, `htmlB: 15421`, lab `CLS: 1.0249`).
- Static build without `NEXT_PUBLIC_SITE_URL` baked `http://localhost:3000` into `robots.txt`, `sitemap.xml`, and `og:image` on static routes.
- `robots.txt` did not disallow `/api/` or explicitly name search/retrieval bots.
- `sitemap.xml` lacked `<video:video>` and `<image:image>` tags.
- Media headers served `Cache-Control: public, max-age=0` on `.mp4`, `.vtt`, and `.webp`.
