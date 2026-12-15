# Recommendations Not Implemented (Owner Approval Required)

The following opportunities were intentionally **not** implemented because they would alter visible website content, add new pages, alter media assets, or make policy/external-account decisions requiring owner approval.

1. **Showreel Duration Discrepancy**: `SHOWREEL_MEDIA.durationLabel` displays `"00:32"` and `showreel.vtt` ends at `00:32.000`, while `showreel-master.mp4` is actually `29` seconds long (`ffmpeg-static`). Recommend updating the visible label and last VTT cue to `00:29` if intentional.
2. **Dedicated Showreel Watch Page**: `showreel-master.mp4` only loads inside a click-triggered modal on `/`, limiting Video Search indexing eligibility. Creating a dedicated `/showreel` watch page with primary `<video>` + `VideoObject` would improve video discoverability.
3. **Genuine Client Case Studies & Video Audio/Transcripts**: All 6 current `/work/[slug]` videos are short (`6–10s`), silent (`acodec: null`) `Concept / Studio Study` clips. Replacing or adding authorized client commissions with spoken narration/audio and full transcripts would materially improve both AEO/GEO substance and Video Search value.
4. **Visible FAQ Sections**: Adding verified answers to common buyer questions (turnaround expectations, revision rounds, pricing structure, file handoff formats, NDA/white-label process) would strengthen AEO only if visibly helpful to users. Only after visible FAQs exist should `FAQPage` markup be considered.
5. **Short Film Sample Video**: `/services/short-film-editing` currently links to `cinema-brand-cut` (a brand film study) rather than a dedicated narrative short-film editing sample.
6. **Verified Street Address / `LocalBusiness`**: If the company maintains a verified public studio address and hours for walk-in/local clients, adding them visibly + linking a verified Google Business Profile would qualify for `LocalBusiness` schema.
7. **AI Model-Training Policy (`GPTBot`, `Google-Extended`)**: Currently left at the default wildcard `Allow: /` pending owner policy decision. Opting out of model training does not remove Google Search or ChatGPT Search eligibility.
8. **External Authority & Profiles**: Independent client reviews, directory listings, YouTube/LinkedIn/Instagram `sameAs` links, and press mentions require real verified external accounts.
9. **Web Analytics & Consent**: No analytics script exists in `studio/`. If desired, select a privacy-respecting option (e.g. Plausible, Vercel Analytics, or GA4 with consent handling) with owner authorization.
10. **Set `NEXT_PUBLIC_SITE_URL` in Vercel & Run Live Field Audits**: After setting the exact subdomain env var and redeploying, validate live URLs in Google Rich Results Test, PageSpeed Insights, Google Search Console, and Bing Webmaster Tools.
11. **Optional `llms.txt`**: Not required for Google Search/AI Overviews; only add later if the owner wants to test this experimental convention.
