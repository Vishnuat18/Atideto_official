# Color System & 60–30–10 Architecture (`COLOR_SYSTEM.md`)

Anchored directly to Atideto Technologies' official brand blues (`#3653F8` and `#2EA8FF`) and **01 · The Screening Room** dark screening-suite canvas.

## 1. Visual Proportion (60–30–10 Principle)
- **~60% Dominant Cinema Canvas:** `#07080B` (`--bg-primary`) and `#0C0F16` (`--bg-elevated`) — deep neutral film-room obsidian framing video, photography, and 9:16/16:9 ratios without distraction.
- **~30% Secondary Architectural Contrast:** `#131824` (`--bg-slate`) for dark structural cards/panels + `#ECEFF4` (`--bg-paper`) light editorial chapter (Craft, Tools & Process interlude) giving visual rhythm and breathing relief.
- **≤10% Brand Cobalt & Signal Accents:** `#3653F8` (`--accent-primary`, Atideto official login/brand blue) and `#2EA8FF` (`--accent-bright`, Atideto supporting blue, used carefully for high-contrast links/highlights on `#07080B`).

## 2. Semantic Token Contrast Audit (WCAG 2.2 AA Verified)
| Token | Hex | Paired Background | Computed Contrast Ratio | Pass Level |
|---|---|---|---|---|
| `--text-primary` | `#F4F6FA` | `#07080B` (`--bg-primary`) | `18.3 : 1` | AAA (≥ 4.5:1) |
| `--text-secondary` | `#B2BAC9` | `#07080B` (`--bg-primary`) | `9.7 : 1` | AAA (≥ 4.5:1) |
| `--text-muted` | `#848EA3` | `#07080B` (`--bg-primary`) | `5.8 : 1` | AA (≥ 4.5:1) |
| `--accent-link` | `#639BFF` | `#07080B` (`--bg-primary`) | `7.1 : 1` | AAA (for small text links like `Play reel` on dark!) |
| `--accent-bright` | `#2EA8FF` | `#07080B` (`--bg-primary`) | `7.5 : 1` | AAA (UI controls, icons, `2px` underline bars) |
| `--accent-primary` | `#3653F8` | `#FFFFFF` (button text `#FFFFFF` on `#3653F8`) | `5.3 : 1` | AA (solid CTA buttons use `#FFFFFF` text on `#3653F8` — never black on cobalt!) |
| `--text-on-paper` | `#0D111A` | `#ECEFF4` (`--bg-paper`) | `16.3 : 1` | AAA (Light editorial interlude) |
| `--text-muted-on-paper` | `#475166` | `#ECEFF4` (`--bg-paper`) | `6.9 : 1` | AA (Light editorial captions) |
| `--accent-on-paper` | `#1E3AD8` | `#ECEFF4` (`--bg-paper`) | `7.2 : 1` | AAA (Links & markers inside light interlude) |
| `--status-success` | `#34D399` | `#07080B` | `10.9 : 1` | AAA |
| `--status-error` | `#F87171` | `#07080B` | `7.2 : 1` | AAA |

*Grayscale Audit Note:* Luminance hierarchy relies on crisp step separations (`#07080B` → `#131824` → `#848EA3` → `#F4F6FA` / `#ECEFF4`), ensuring borders, active buttons, and hierarchy remain unmistakably legible in complete grayscale.
