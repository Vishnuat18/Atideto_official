# SEO Changelog (`studio/`)

All changes are isolated strictly inside `studio/`. Zero files outside `studio/` were modified. No git commit or production deployment was performed for this SEO pass.

| File | Action | Technical Justification |
|---|---|---|
| `studio/src/lib/seo.ts` | Added | Centralized metadata builder (`canonical`, `og:*`, `twitter:*`), safe JSON-LD serializer, verified video metadata (`ffmpeg-static`), and entity-linked Schema.org builders |
| `studio/next.config.ts` | Modified | Added `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, and `Cache-Control` caching headers for `/media/*` and `/brand/*` (existing redirects preserved) |
| `studio/src/app/robots.ts` | Modified | Explicitly permitted search/retrieval crawlers (`Googlebot*`, `Bingbot`, `OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`), disallowed `/api/`, preserved existing training-bot default, published `Host` and `Sitemap` |
| `studio/src/app/sitemap.ts` | Modified | Added static verified `lastModified` dates, `6` `<video:video>` entries (primary study watch pages), and `17` `<image:image>` entries |
| `studio/src/app/layout.tsx` | Modified | Added global `Organization` and `WebSite` JSON-LD with consistent `@id` links |
| `studio/src/app/page.tsx` | Modified | Added explicit homepage metadata/canonical/`WebPage` JSON-LD |
| `studio/src/app/work/page.tsx` | Modified | Removed `<Suspense>` bailout wrapper, added `CollectionPage`, `BreadcrumbList`, `ItemList` JSON-LD and canonical metadata |
| `studio/src/components/WorkCatalogClient.tsx` | Modified | Replaced `useSearchParams()` with `window.location.search` in `useEffect` (`popstate` synced) to fix SSR & eliminate `/work` `CLS: 1.0249 -> 0`; added intrinsic `width`/`height` attrs on study thumbnails |
| `studio/src/app/work/[slug]/page.tsx` | Modified | Switched to `buildPageMetadata()` (canonical + matching OG/Twitter), upgraded `VideoObject` to absolute URLs + duration/dimensions/MIME/captions/`@id`, added `BreadcrumbList` |
| `studio/src/app/services/page.tsx` | Modified | Added `buildPageMetadata()`, `CollectionPage`, `BreadcrumbList`, and `ItemList` JSON-LD |
| `studio/src/app/services/[slug]/page.tsx` | Modified | Switched to `buildPageMetadata()`, added `Service` and `BreadcrumbList` JSON-LD |
| `studio/src/app/workflow/page.tsx` | Modified | Added `buildPageMetadata()`, `WebPage`, and `BreadcrumbList` JSON-LD |
| `studio/src/app/partnership/page.tsx` | Modified | Added `buildPageMetadata()`, `WebPage`, and `BreadcrumbList` JSON-LD |
| `studio/src/app/about/page.tsx` | Modified | Switched to `buildPageMetadata()`, `AboutPage`, and `BreadcrumbList` JSON-LD referencing global `@id` |
| `studio/src/app/contact/page.tsx` | Modified | Switched to `buildPageMetadata()`, `ContactPage`, and `BreadcrumbList` JSON-LD |
| `studio/src/app/privacy/page.tsx` | Modified | Added `buildPageMetadata()`, `WebPage`, and `BreadcrumbList` JSON-LD |
| `studio/src/components/ViewportVideo.tsx` | Modified | Added optional intrinsic `width`/`height` props on poster `<img>` |
| `studio/src/components/sections/HeroScreeningRoom.tsx` | Modified | Passed exact intrinsic `width`/`height` dimensions to `ViewportVideo` |
| `studio/src/components/AboutPageClient.tsx` | Modified | Corrected intrinsic `width`/`height` attributes to match actual WebP pixel dimensions (`1000×307`, `973×727`, `540×693`, `718×532`) |
| `studio/docs/seo/*` | Added | Created baseline JSON snapshot and SEO/GEO/AEO/Video/Image/Performance/Setup/Regression documentation |
