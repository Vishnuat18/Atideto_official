# Bing Webmaster Tools & IndexNow Setup Checklist (`studio/`)

No Bing Webmaster Tools account access or IndexNow key exists in this repository; no keys were invented and no external submissions were sent.

## 1. Verify Property in Bing Webmaster Tools
1. Open `https://www.bing.com/webmasters/`.
2. Either import the verified property from Google Search Console (fastest) or verify the exact subdomain (`https://studio.atideto.in/`) via DNS CNAME/TXT or meta tag (`metadata.verification.other["msvalidate.01"]` in `studio/src/app/layout.tsx` using Bing's real issued token).

## 2. Submit Sitemap
1. Under **Sitemaps**, submit `https://studio.atideto.in/sitemap.xml`.
2. Confirm `robots.txt` is reachable and allows `Bingbot`.

## 3. IndexNow Preparation (Optional Post-Deploy)
- IndexNow notifies participating search engines (Bing, Yandex, etc.) when URLs are added, updated, or removed. It does **not** guarantee indexing, and unchanged URLs should not be resubmitted repeatedly.
- To enable later:
  1. Generate a real random hex key (8–128 chars).
  2. Host `<key>.txt` at `studio/public/<key>.txt` containing only `<key>`.
  3. Trigger a single POST to `https://api.indexnow.org/indexnow` only when content or URLs genuinely change.

## 4. Reports to Monitor
- **IndexNow** / **Sitemaps** / **Crawl Control**
- **Search Performance** (clicks, impressions, queries)
- **AI Performance** (Copilot/AI citation counts, grounding queries, cited pages — note this tracks citations, not clicks or ranking positions).
