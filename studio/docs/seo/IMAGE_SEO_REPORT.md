# Image SEO Report (`studio/`)

All `20` image assets under `studio/public/` were inspected with `sharp` (dimensions, format, byte size, SHA-256 hash). Zero visual assets were modified, recompressed, replaced, or removed.

## Verified Image Inventory

| Path | Format | Intrinsic Size | Bytes | SHA-256 (16) | Usage / Alt Treatment |
|---|---|---:|---:|---|---|
| `/brand/atideto-emblem.png` | PNG | `192×176` | `35,991` | `3f72bec0e68c4e6c` | Organization JSON-LD `logo` |
| `/brand/atideto-emblem.webp` | WebP | `192×176` | `7,918` | `7ca4b7355b2e1681` | Header/footer logo (`alt=""`, adjacent brand text) |
| `/brand/atideto-wordmark.webp` | WebP | `420×165` | `21,588` | `6500842e0014bbfa` | Brand wordmark asset |
| `/media/og-share.jpg` | JPEG | `1200×630` | `61,404` | `43f1c4de70fa42e8` | Default Open Graph / X Card preview |
| `/media/editor-hero-desktop.webp` | WebP | `1600×900` | `55,760` | `4de06c02b132d9f1` | Hero desktop frame + `cinema-brand-cut` / `brand-films` poster |
| `/media/editor-hero-mobile.webp` | WebP | `900×1125` | `60,036` | `6587fde7fe3332b7` | Hero mobile portrait frame |
| `/media/editor-beat-02-scopes.webp` | WebP | `1280×720` | `34,084` | `2b763f3ad649a5d2` | Beat 02 + `editing-bay-pacing` / `youtube-editing` / `/workflow` OG |
| `/media/editor-switcher-169.webp` | WebP | `1280×720` | `48,830` | `0686255eabf66ba9` | Beat 03 + `multi-format-ads` / `social-ads` |
| `/media/lens-optic-169.webp` | WebP | `1280×720` | `22,102` | `016009428c4ec6cf` | `product-optic-grade` / `product-ads` |
| `/media/podcast-studio-169.webp` | WebP | `1280×720` | `60,330` | `977d8e23c4f3bf78` | `podcast-studio-mix` / `podcast-repurposing` |
| `/media/service-reels-169.webp` | WebP | `1280×720` | `17,200` | `0cc7cd6eb17b3514` | `reels-shorts` |
| `/media/service-ai-169.webp` | WebP | `1280×720` | `30,884` | `034d7d63a162e8e4` | `ai-assisted-video` |
| `/media/service-short-film-169.webp` | WebP | `1280×720` | `64,142` | `6f1e392d3e0d426e` | `short-film-editing` |
| `/media/vanguard-bg.webp` | WebP | `1440×810` | `23,668` | `b4e965be222f682f` | Optical section background plate (`1440×810`) |
| `/media/vanguard-fg.webp` | WebP | `1440×810` | `44,376` | `438ba2ea511621ab` | Optical section alpha foreground plate (`1440×810`) |
| `/media/vanguard-composite.webp` | WebP | `1280×720` | `40,382` | `bae752686c1391fa` | `prism-optical` / `motion-graphics` |
| `/media/about/about-hero-filmstrip.webp` | WebP | `1000×307` | `40,216` | `e8547fe4921051d9` | Decorative (`aria-hidden` stage, `alt=""`), attrs fixed to `1000×307` |
| `/media/about/about-hero-frame-main.webp` | WebP | `973×727` | `29,700` | `ad6d757ba5e5bcfc` | Decorative (`aria-hidden` stage, `alt=""`), attrs fixed to `973×727` |
| `/media/about/about-hero-frame-portrait.webp` | WebP | `540×693` | `28,040` | `632a9a0c2aa5dc63` | Decorative (`aria-hidden` stage, `alt=""`), attrs fixed to `540×693` |
| `/media/about/about-studio-contact-sheet.webp` | WebP | `718×532` | `37,864` | `6f961feffa21ca77` | Decorative (`alt=""`), attrs fixed to `718×532` |

## Technical Improvements Applied
- Fixed intrinsic `width`/`height` attributes in `AboutPageClient.tsx`, `ViewportVideo.tsx` (`HeroScreeningRoom.tsx`), and `WorkCatalogClient.tsx` with zero visual changes.
- Added `17` `<image:image>` entries in `/sitemap.xml`.
- Enabled `Cache-Control: public, max-age=604800, stale-while-revalidate=86400` on `/media/*` and `/brand/*`.
- Confirmed `0` broken images across all `23` routes (`30` unique runtime asset requests verified HTTP `200`).
- All photos are already compact WebP (`7–64 KB`) with transparent plates preserved untouched.
