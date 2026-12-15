# Crawler Policy (`studio/src/app/robots.ts`)

## Active `robots.txt` Output (with `NEXT_PUBLIC_SITE_URL=https://studio.atideto.in`)
```text
User-Agent: Googlebot
User-Agent: Googlebot-Image
User-Agent: Googlebot-Video
User-Agent: Bingbot
User-Agent: OAI-SearchBot
User-Agent: ChatGPT-User
User-Agent: PerplexityBot
Allow: /
Disallow: /api/

User-Agent: *
Allow: /
Disallow: /api/

Host: https://studio.atideto.in
Sitemap: https://studio.atideto.in/sitemap.xml
```

## Crawler Classification & Policy Decisions

| User-Agent | Organization | Purpose | Model Training? | Current Status |
|---|---|---|---|---|
| `Googlebot` / `Googlebot-Image` / `Googlebot-Video` | Google | Search, Images, Videos, AI Overviews, AI Mode grounding | Governed separately by `Google-Extended` | Explicitly allowed on `/`, disallowed `/api/` |
| `Bingbot` | Microsoft | Bing Search & Copilot grounding | Separate Microsoft policies | Explicitly allowed on `/`, disallowed `/api/` |
| `OAI-SearchBot` | OpenAI | ChatGPT Search discovery & citations | **No** (per OpenAI bots docs) | Explicitly allowed on `/`, disallowed `/api/` |
| `ChatGPT-User` | OpenAI | Live user-initiated fetches | **No** | Explicitly allowed on `/`, disallowed `/api/` |
| `PerplexityBot` | Perplexity | Perplexity search indexing & citations | **No** (per Perplexity docs) | Explicitly allowed on `/`, disallowed `/api/` |
| `GPTBot` | OpenAI | Foundation model training | **Yes** | **Unchanged** (inherits wildcard `*` `Allow: /` — existing default preserved pending owner policy decision) |
| `Google-Extended` | Google | Gemini/AI training control token | **Yes** (does not affect Google Search ranking) | **Unchanged** (inherits wildcard `*` `Allow: /` — pending owner policy decision) |
| `Perplexity-User` | Perplexity | User-initiated fetch | **No** (generally ignores `robots.txt` per Perplexity docs) | Not restricted |

## Important Reminders
- `robots.txt` is **not** a security or authentication mechanism. Private routes or secrets must never rely on `robots.txt`.
- If the owner later decides to opt out of AI model training while keeping full search/AI-citation visibility, add explicit `Disallow: /` blocks for `GPTBot` and `Google-Extended` after owner approval.
- Verify firewall/WAF/Vercel bot protection rules do not inadvertently rate-limit or block `OAI-SearchBot`, `PerplexityBot`, `Googlebot`, or `Bingbot`.
