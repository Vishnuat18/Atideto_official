# Design System (`DESIGN_SYSTEM.md`)

## 1. Responsive Grid & Spacing Architecture
| Breakpoint Range | Columns | Outer Margin / Gutter | Column Gap | Vertical Chapter Padding |
|---|---|---|---|---|
| `320px – 479px` (Small–Large Mobile) | 4 cols | `16px – 20px` | `12px` | `56px – 72px` |
| `480px – 767px` (Large Mobile / Phablet) | 6 cols | `24px` | `16px` | `64px – 84px` |
| `768px – 1023px` (Tablet) | 8 cols | `32px` | `20px` | `84px – 112px` |
| `1024px – 1439px` (Laptop / Desktop) | 12 cols | `48px` | `24px` | `104px – 136px` |
| `1440px+` (Wide Studio Monitor) | 12 cols (`max-width: 1520px`) | `64px` | `28px` | `120px – 156px` |

## 2. Spacing Tokens (`src/styles/tokens.css`)
- Scale: `4px`, `8px`, `12px`, `16px`, `24px`, `32px`, `48px`, `64px`, `96px`, `128px`, `160px`
- Corner Radius Discipline: **0px–2px architectural crisp cinema framing** (`--radius-frame: 2px`, `--radius-pill: 999px` reserved exclusively for tiny playback chips/focus tags, never repetitive rounded cards!).
- Hairline Rules: `1px solid var(--border-subtle)` separating chapters, timecode indices, and service rows.

## 3. Section Silhouette Contrast (Anti-Monotony Check)
- Hero: Full-bleed split 45/55 composition + bottom 3-frame strip.
- Featured Work: Asymmetric `7 / 5` + `5 / 7` alternating landscape & `9:16` vertical silhouettes.
- Splice Scrub: Horizontal full-bleed timeline studio bay with range scrubber.
- Service Index: 5/7 split sticky preview left/right editorial list.
- Living Frame: Centered architectural depth stage (`16:9` widescreen frame).
- Craft & Tools Interlude: Full-bleed **Light Film-Paper (`#ECEFF4`)** counterpoint chapter (~30% editorial contrast!).
- Workflow & Partnership: Compact 6-stage horizontal rail (`2 rows × 3` desktop / linear mobile).
- Closing Contact: Monumental display headline over `#07080B` + split brief composer.
