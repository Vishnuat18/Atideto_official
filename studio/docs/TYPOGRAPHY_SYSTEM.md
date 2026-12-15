# Typography System (`TYPOGRAPHY_SYSTEM.md`)

## 1. Selected Font Pairing (Open Commercial Webfont Licenses — SIL OFL 1.1)
1. **Display Headline Face:** `Barlow Condensed` (weights `600`, `700`) — Directly matches the condensed bold grotesk character proportions of `01-screening-room.png` ("Cut for motion.", "Selected work"), featuring clean flat apexes, tight optical rhythm, and crisp vertical proportion on narrow 320px viewports.
2. **Primary Body & UI Face:** `Plus Jakarta Sans` (weights `400`, `500`, `600`, `700`) — Crisp geometric-humanist neutrality aligning cleanly with `atideto.in`'s Inter UI tone while adding refined display legibility at small sizes.
3. **Timecode & Technical Metadata Face:** `IBM Plex Mono` (weights `400`, `500`) — Tabular SMPTE numerals (`00:00:00:00`, `24 FPS`, `16:9`) for timecode strips, stage indices (`01`–`08`), and edit markers.

Loaded via `next/font/google` (automatic self-hosting, zero external runtime network flash, automatic `font-display: swap` + fallback metrics).

## 2. Fluid Type Scale Tokens
| Token | Fluid CSS Size | Line Height | Letter Spacing | Usage |
|---|---|---|---|---|
| `--text-hero` | `clamp(3.35rem, 8.2vw, 7.25rem)` | `0.88` | `-0.025em` | Hero `"Cut for motion."` & closing `"Let's cut your next frame."` |
| `--text-display` | `clamp(2.35rem, 4.8vw, 4.5rem)` | `0.94` | `-0.02em` | Chapter display headings (`Selected work`, `The Splice Table`) |
| `--text-h2` | `clamp(1.75rem, 3vw, 2.75rem)` | `1.05` | `-0.015em` | Subpage headings & case study titles |
| `--text-h3` | `clamp(1.25rem, 1.8vw, 1.65rem)` | `1.18` | `-0.01em` | Project titles & capability headers |
| `--text-lead` | `clamp(1.0625rem, 1.35vw, 1.3125rem)` | `1.45` | `0` | Hero subhead & case premises |
| `--text-body` | `clamp(0.96875rem, 1.05vw, 1.0625rem)` | `1.6` | `0` | Editorial descriptions (45–72 ch max-width) |
| `--text-label` | `0.8125rem` (`13px`) | `1.3` | `0.06em` | Nav items, service metadata, uppercase UI markers |
| `--text-mono` | `0.75rem – 0.8125rem` (`12–13px`) | `1.2` | `0.04em` | Tabular SMPTE timecodes (`font-variant-numeric: tabular-nums`) |

## 3. Kinetic Typography Rules
- **Hero Line Reveal:** Masked overflow wrapper translating `Y(104%) → Y(0)` on initial load (`480ms`, `power3.out`). Accessible semantic `<h1>` remains immediately intact in SSR HTML; under `prefers-reduced-motion`, zero transform/delay applies.
- **Timecode Scrubbing:** Numeric SMPTE counter updates smoothly alongside the 3-frame hero strip and 5-stage Splice Scrub (`aria-live="off"` on rapid scrub frames; discrete `aria-live="polite"` announcement on stage button click).
- **Body Copy:** Strictly stationary. Never animate reading paragraphs word-by-word.
