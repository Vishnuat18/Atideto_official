# GEO (Generative Engine Optimization) Report (`studio/`)

Grounded in official **Google Search Central AI optimization guidance** (`https://developers.google.com/search/docs/fundamentals/ai-optimization-guide`), **Bing Webmaster Guidelines**, and **OpenAI crawler documentation** (`https://developers.openai.com/api/docs/bots`).

## Evidence-Based Reality Check
- Google states generative AI features (AI Overviews, AI Mode) are rooted in core Search crawling, indexing, and ranking systems using retrieval-augmented generation (RAG) and query fan-out. There is no special "AI schema" or required `llms.txt` file for Google Search.
- Bing and Microsoft Copilot share the same core index and grounding pipeline; IndexNow accelerates discovery of changed URLs.
- OpenAI distinguishes `OAI-SearchBot` (ChatGPT Search discovery), `ChatGPT-User` (user-triggered browsing), and `GPTBot` (model training).

## Technical GEO Improvements Implemented
1. **Unambiguous Entity Graph (`@id` linking)**:
   - Linked every page, `Service`, `VideoObject`, `ItemList`, `AboutPage`, and `ContactPage` back to a single canonical `Organization` (`{siteUrl}/#organization`) and `WebSite` (`{siteUrl}/#website`), with `sameAs: ["https://www.atideto.in/"]` connecting the portfolio subdomain cleanly to the parent Atideto Technologies site.
2. **Full SSR HTML for JavaScript-Dependent Content**:
   - Eliminated `/work`'s `<Suspense>` bailout so all 6 studio study titles, categories, descriptions, and links render directly in initial HTML (`15,421 -> 31,071` bytes).
   - Verified every other route already renders its `<h1>` and core text in initial SSR HTML (including the animated hero headline, which exposes `aria-label="Cut for motion."` while keeping split characters `aria-hidden="true"`).
3. **Explicit Search/Retrieval Crawler Policy**:
   - `robots.txt` explicitly permits `Googlebot`, `Googlebot-Image`, `Googlebot-Video`, `Bingbot`, `OAI-SearchBot`, `ChatGPT-User`, and `PerplexityBot` on `/`, while blocking `/api/`.
4. **Honest Distinction of Work Type**:
   - Every `VideoObject` and `/work` `ItemList` entry explicitly retains `(Concept / Studio Study)` so AI engines do not misattribute demonstration studies as client commissions.

## `llms.txt` Evaluation
- **Decision: Not implemented.** Based on current official Google guidance, `llms.txt` is not required for Search or AI Overviews/AI Mode and provides no verified ranking or citation benefit. If the owner later chooses to publish an experimental `llms.txt`, it should list only existing public URLs and brief factual descriptions without duplicating copy.

## Limitations
- Zero guarantees of inclusion or citation in Google AI Overviews, AI Mode, Copilot, ChatGPT Search, or Perplexity.
- External authority signals (independent reviews, press mentions, backlinks, and cross-referenced profiles) lie outside on-site code changes.
