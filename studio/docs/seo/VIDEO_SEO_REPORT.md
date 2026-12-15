# Video SEO Report (`studio/`)

All `14` MP4 videos in `studio/public/media/videos/` and `7` WebVTT caption tracks in `studio/public/media/captions/` were inspected on disk using `ffmpeg-static`.

## Verified Video Inventory

| File | Duration (Measured) | Resolution | Codec / Audio | Bytes | SHA-256 (16) | Role / Page | Eligible for `VideoObject` & Video Sitemap? |
|---|---|---|---|---:|---|---|---|
| `cinema-brand-master.mp4` | `6s` (`PT6S`) | `1280×720` | H.264 / none | `152,819` | `74e49122cd47083c` | Primary video on `/work/cinema-brand-cut` | Yes (implemented) |
| `editing-bay-master.mp4` | `6s` (`PT6S`) | `1280×720` | H.264 / none | `139,488` | `ffa574e525569498` | Primary video on `/work/editing-bay-pacing` | Yes (implemented) |
| `multi-format-master.mp4` | `6s` (`PT6S`) | `1280×720` | H.264 / none | `209,026` | `a902286d6d926832` | Primary video on `/work/multi-format-ads` | Yes (implemented) |
| `product-optic-master.mp4` | `6s` (`PT6S`) | `1280×720` | H.264 / none | `99,518` | `56f0eef76c84b7f1` | Primary video on `/work/product-optic-grade` | Yes (implemented) |
| `podcast-studio-master.mp4` | `6s` (`PT6S`) | `1280×720` | H.264 / none | `232,623` | `219faf8fb102fbdc` | Primary video on `/work/podcast-studio-mix` | Yes (implemented) |
| `prism-master.mp4` | `10s` (`PT10S`) | `1280×720` | H.264 / none | `370,645` | `520198013886d2a1` | Primary video on `/work/prism-optical` | Yes (implemented) |
| `showreel-master.mp4` | `29s` (`PT29S`) | `1280×720` | H.264 / none | `619,476` | `ef529dbd0119c93e` | Modal-only showreel on `/` (`ShowreelModal`) | **No dedicated watch page yet** (modal-triggered only; omitted from video sitemap to follow Google primary-content guidelines) |
| `hero-ambient-loop.mp4` | `8.58s` | `960×540` | H.264 / none | `250,817` | `d3b4b3389051bfd7` | Supporting ambient background loop on `/` | No (decorative background loop) |
| `*-loop.mp4` (6 files) | `4–5s` | `854×480` | H.264 / none | `31–107 KB` | — | Supporting card/hero preview loops | No (supporting loops) |

## Key Findings & Actions
- **Fixed**: All `6` `/work/[slug]` primary videos now publish complete `VideoObject` markup with absolute URLs, measured `duration`, `width`, `height`, `encodingFormat: "video/mp4"`, `caption` URL, and `inLanguage: "en"`, plus matching `<video:video>` entries in `/sitemap.xml`.
- **MIME & Caching Verified**: `.mp4` serves `200 video/mp4`, `.vtt` serves `200 text/vtt; charset=UTF-8`, both now cached with `public, max-age=604800, stale-while-revalidate=86400`.
- **Flagged Discrepancy (NOT auto-changed to preserve visible content)**: `SHOWREEL_MEDIA.durationLabel` displays `"00:32"` in the UI and `showreel.vtt` ends at `00:32.000`, while `showreel-master.mp4` is actually `29` seconds long. Updating that visible label/caption timing requires owner approval.
- **Indexing Limitations**:
  - `showreel-master.mp4` only loads when a user clicks **Play reel** inside `ShowreelModal`, so Google may not index it as a Video Search result without a dedicated public watch page.
  - All `6` study videos are short (`6–10s`), silent (`acodec: null`) `Concept / Studio Study` clips. While technically eligible, Google decides video indexing independently based on watch-page prominence and user value.
