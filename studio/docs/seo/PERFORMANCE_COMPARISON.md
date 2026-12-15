# Performance Comparison (`studio/`)

> **Measurement Note**: All timings below are **single-run headless Chromium laboratory measurements** captured against a local production build (`next start`) on `127.0.0.1` (`1440×900` viewport). They are **not** real-user field Core Web Vitals (CrUX) and do **not** measure real-user `INP`.

| Route | SSR `<h1>` (Before -> After) | Raw HTML Bytes (Before -> After) | Lab `CLS` (Before -> After) | Lab `FCP` ms (Before -> After) | Lab `LCP` ms (Before -> After) | Transfer KB (After) |
|---|---|---|---|---|---|---:|
| `/` | `true -> true` | `39,029 -> 44,264` | `0.0013 -> 0.0013` | `1244 -> 208` | `1244 -> 208` | (warm run) |
| `/work` | **`false -> true`** | **`15,421 -> 31,071`** | **`1.0249 -> 0`** | `40 -> 60` | `96 -> 60` | — |
| `/work/cinema-brand-cut` | `true -> true` | `30,011 -> 36,657` | `0 -> 0` | `56 -> 56` | `56 -> 56` | — |
| `/work/prism-optical` | `true -> true` | `30,121 -> 36,825` | `0 -> 0` | `52 -> 44` | `52 -> 44` | — |
| `/services` | `true -> true` | `43,205 -> 52,172` | `0 -> 0` | `64 -> 60` | `64 -> 60` | — |
| `/services/reels-shorts` | `true -> true` | `32,568 -> 39,692` | `0 -> 0` | `48 -> 60` | `48 -> 60` | — |
| `/workflow` | `true -> true` | `34,299 -> 40,693` | `0 -> 0` | `44 -> 40` | `44 -> 40` | — |
| `/partnership` | `true -> true` | `23,962 -> 29,501` | `0 -> 0` | `44 -> 68` | `44 -> 68` | — |
| `/about` | `true -> true` | `24,305 -> 29,072` | `0 -> 0` | `80 -> 80` | `80 -> 80` | — |
| `/contact` | `true -> true` | `22,242 -> 27,920` | `0 -> 0` | `44 -> 52` | `44 -> 52` | — |
| `/privacy` | `true -> true` | `16,752 -> 22,359` | `0 -> 0` | `32 -> 24` | `32 -> 24` | — |

*(The modest `~5–9 KB` increase in raw HTML bytes on static routes is from the global `Organization`/`WebSite` + route JSON-LD scripts and canonical/social meta tags.)*

## Confirmed Real Improvements
1. **`/work` CLS eliminated (`1.0249` -> `0`)** and SSR HTML populated by removing `useSearchParams()` + `<Suspense>` bailout.
2. **Repeat-visit & CDN caching enabled** on `/media/*` and `/brand/*`:
   - Before: `Cache-Control: public, max-age=0`
   - After: `Cache-Control: public, max-age=604800, stale-while-revalidate=86400`
3. **No visual/animation compromises**: All GSAP timelines, `ScrollTrigger`, `Flip`, `Three.js` optical shader, WebP quality, and MP4 playback behavior remain unchanged.

## Post-Deploy Testing Needed
- Run live production URLs through Google PageSpeed Insights (`https://pagespeed.web.dev/`) and Lighthouse mobile throttling to collect real-network LCP/FCP/TBT/CLS, and monitor CrUX field data (`LCP`, `INP`, `CLS`) once Search Console traffic accrues.
