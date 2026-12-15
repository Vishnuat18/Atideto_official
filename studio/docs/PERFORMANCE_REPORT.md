# Performance Report (`PERFORMANCE_REPORT.md`)

Measured against the compiled Next.js 15.5.29 production server (`npm run start`) in headless Chrome (`1440×900`, cold browser context) via `tests/portfolio.spec.ts`.

## 1. Measured Cold-Cache Homepage Metrics (`/`)
| Metric | Measured Value | Target / Budget | Notes |
|---|---|---|---|
| `domInteractiveMs` | `43 ms` | `≤ 2500 ms` | Local production server response (`127.0.0.1:3100`) |
| `loadEventEndMs` | `200 ms` | `≤ 2500 ms` | Full page + fonts + initial eager hero & showcase assets |
| `totalTransferKB` | `1179 KB` | `~1000–1200 KB` | Total cold homepage transfer |
| `jsTransferKB` | `315 KB` | Lightweight initial JS | Includes Next.js runtime + GSAP (`ScrollTrigger`) + Three.js (`LivingOpticalSection`) |

*Scope Note:* Measurements were gathered on local `127.0.0.1` via Chromium `PerformanceNavigationTiming` and `PerformanceResourceTiming`; field Core Web Vitals (`LCP`, `INP`, `CLS` at p75) and mobile 4G throttled telemetry require live CDN deployment.

## 2. Public Media Weight Verification (`public/`)
- Hero Desktop WebP (`1600×900`): `51,790 bytes` (`50.6 KB` — under 150–350 KB hero budget)
- Hero Mobile Portrait WebP (`900×1125`): `53,468 bytes` (`52.2 KB`)
- Atideto Official Emblem WebP (`192×176`): `7,918 bytes` (`7.7 KB`)
- Vanguard Background WebP (`1440×810`): `23,668 bytes` (`23.1 KB`)
- Vanguard Alpha Foreground Matte WebP (`1440×810`): `44,376 bytes` (`43.3 KB`)
- Preview video loops: `129 KB – 462 KB` (`preload="none"` until hover/focus; never preloaded on initial entry)
- Full study MP4 masters: `523 KB – 1.68 MB` (`preload="metadata"` inside player/modal only)
