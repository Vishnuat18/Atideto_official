# Google Search Console Setup Checklist (`studio/`)

No Search Console verification token or account access exists in this repository; nothing was fabricated or submitted externally.

## 1. Confirm Final Subdomain & Vercel Environment
1. Confirm the exact production domain attached to the Vercel `studio` project (e.g. `https://studio.atideto.in`).
2. In **Vercel → `studio` project → Settings → Environment Variables**, explicitly set:
   - `NEXT_PUBLIC_SITE_URL=https://studio.atideto.in` (replace with your exact live subdomain)
3. Redeploy so static HTML canonicals, `robots.txt`, `sitemap.xml`, `og:*`, `twitter:*`, and JSON-LD all bake the live subdomain origin (not `http://localhost:3000`).

## 2. Verify Property in Google Search Console
1. Open `https://search.google.com/search-console/`.
2. Add a **URL-prefix property** matching your exact subdomain (`https://studio.atideto.in/`) — or verify the parent `atideto.in` Domain property via DNS TXT record if you want subdomains covered together.
3. Choose either DNS TXT verification (recommended, requires domain registrar access) or the HTML meta tag verification code (add via `metadata.verification.google` in `studio/src/app/layout.tsx` once you have the real token).

## 3. Submit Sitemap & Inspect Key URLs
1. In **Indexing → Sitemaps**, submit: `sitemap.xml` (full URL: `https://studio.atideto.in/sitemap.xml`).
2. Run **URL Inspection** on representative URLs:
   - `/`
   - `/work`
   - `/work/cinema-brand-cut` (check Video indexing eligibility)
   - `/services`
   - `/services/reels-shorts`
   - `/about`
   - `/contact`
3. Do **not** use Google's restricted Indexing API for portfolio pages.

## 4. Ongoing Reports to Monitor
- **Indexing → Pages** (confirm 23 canonical URLs indexed, `/editors` redirects ignored).
- **Indexing → Video pages** (note: `showreel-master.mp4` is modal-only and not listed in video sitemap).
- **Experience → Core Web Vitals** (real-user `LCP`, `INP`, `CLS`).
- **Performance → Search results** (impressions, clicks, queries, AI features where reported).
