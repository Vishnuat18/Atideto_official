# Deployment & Handover Guide (`DEPLOYMENT_GUIDE.md`)

## 1. Local Development Setup
```bash
npm install
npm run dev
```
Open `http://localhost:3000`.

## 2. Production Build & Test Commands
```bash
npm run typecheck
npm run build
npm run start
npm run test:e2e
```
Regenerating optimized WebP derivatives & MP4 cuts from `media-production/masters/` (if masters change):
```bash
node scripts/build-media.mjs
node scripts/refine-vanguard-fg.mjs
node scripts/fix-qa-media.mjs
```

## 3. Environment Variables (`.env.example`)
- `NEXT_PUBLIC_SITE_URL`: Canonical deployed base URL (e.g. `https://studio.atideto.in` or staging preview URL).
- `CONTACT_WEBHOOK_URL`: Optional server-side JSON POST endpoint (e.g. Formspree, Resend relay, Netlify Forms webhook, or internal CRM webhook) for `/api/contact`. When unset, `/api/contact` explicitly signals direct-fallback mode and offers a pre-filled `mailto:atidetotechnologies@gmail.com` action instead of faking delivery.

## 4. Netlify Deployment Notes
`netlify.toml` is included at the workspace root (`command = "npm run build"`, `publish = ".next"`, `NODE_VERSION = "22"`, immutable cache headers on `/media/*`).
- Always verify remaining Netlify free-tier build/bandwidth credits before deploying.
- Do **not** overwrite existing production `https://www.atideto.in/` DNS/domain routing without explicit owner sign-off; deploy initially to an isolated preview subdomain (e.g. `studio.atideto.in` or `atideto-studio.netlify.app`).

## 5. Remaining Owner Content Checklist (Before Public Launch)
1. Replace `Concept / Studio Study` cuts in `src/data/projects.ts` + `public/media/` with approved client MP4 exports and written client publication permissions.
2. Add approved team member names, portraits, and personal reels into `src/data/editors.ts` (`/editors/[slug]`).
3. Configure `CONTACT_WEBHOOK_URL` (or Netlify Forms endpoint) if direct automated inbox forwarding is desired.
4. Confirm exact official Instagram / LinkedIn / X profile URLs in `src/data/brand.ts` if social icons should link directly to external handles.
