# Regression Test Report (`studio/`)

All checks below were executed directly against the rebuilt production `studio/` bundle (`NEXT_PUBLIC_SITE_URL=https://studio.atideto.in`).

## Build & Static Analysis
- `npm run typecheck` (`tsc --noEmit`): **exit `0`**, `0` errors
- `npm run lint` (`next lint`): **exit `0`**, **`No ESLint warnings or errors`**
- `npm run build` (`next build`, Next.js `15.5.29`): **exit `0`**, compiled in `5.9s`, `29/29` static/SSG routes generated (`/work` remained static `○`, `13.7 kB`)

## Crawl, Link, Asset & Metadata Verification (All 23 Routes)
- **HTTP status**: `23 / 23` returned `200`
- **Redirects & 404**: `/editors` -> `308 /about`, `/editors/assembly-and-pacing` -> `308 /work`, `/missing-study-route` -> `404`
- **Internal links checked**: `45`, broken: **`0`**
- **Runtime assets checked (images, videos, posters, captions)**: `30`, broken: **`0`**
- **Missing `rel="canonical"`**: **`0`**
- **Missing `og:url`**: **`0`**
- **Missing JSON-LD**: **`0`**
- **Duplicate `<title>` / `<meta name="description">`**: **`0` / `0`**
- **Twitter card matches route OG title & description**: **`23 / 23`**
- **Leftover `localhost` URLs in canonicals / OG / JSON-LD / sitemap**: **`0`**
- **SSR checks (`ssrHasH1`, `ssrHasCanonical`, `ssrHasJsonLd`)**: **`23 / 23` passed**
- **Horizontal overflow (`1440×900`)**: **`0` routes**
- **Console / page errors**: **`0`**
- **`/robots.txt`**: HTTP `200`, allows search/retrieval crawlers, disallows `/api/`, includes `Host` & `Sitemap`
- **`/sitemap.xml`**: HTTP `200`, `23` `<url>` entries, `6` `<video:video>` entries, `17` `<image:image>` entries, `8,713` bytes, `0` `localhost` URLs
- **Media headers**: `.mp4` (`video/mp4`), `.vtt` (`text/vtt; charset=UTF-8`), `.webp` (`image/webp`), all serving `Cache-Control: public, max-age=604800, stale-while-revalidate=86400`

## Functional Playwright Checks
- **`/work?service=reels-shorts`**: `SHOWING 1 STUDY · FILTER: REELS-SHORTS`, `1` card rendered (verifies client-side query sync works cleanly without `useSearchParams()` bailout).
- **`/partnership?service=product-ads` -> `Discuss a campaign`**: navigated to `/contact?service=product-ads&partnership=campaign-bulk` with both dropdowns preselected (`product-ads`, `campaign-bulk`).
- **Showreel modal**: opened cleanly and loaded `/media/videos/showreel-master.mp4`.
- **Mobile navigation drawer (`390×844`)**: opened cleanly with `0` `/editors` links.

## Visual Spot-Check (Before vs After Screenshots)
- Visually inspected `desktop_work.png` (before vs after), `desktop_home.png` (after), and `mobile_about.png` (after) — layout, typography, colors, images, header, and footer match the baseline identically. *(Pre-existing fixed `PLAYHEAD 00:00:00:00` overlay appears identically in both before and after full-page Playwright captures.)*
