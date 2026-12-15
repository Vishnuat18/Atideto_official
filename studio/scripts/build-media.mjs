import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import sharp from "sharp";
import ffmpegPath from "ffmpeg-static";

const ARTIFACT_DIR =
  "C:\\Users\\KIRAN BALASO PATIL\\.gemini\\antigravity\\brain\\39c6002c-1061-46cb-b6a9-189cbb9b28c6";
const ROOT = process.cwd();
const MASTERS_DIR = path.join(ROOT, "media-production", "masters");
const PUBLIC_MEDIA = path.join(ROOT, "public", "media");
const PUBLIC_SPLICE = path.join(PUBLIC_MEDIA, "splice");
const PUBLIC_VIDEOS = path.join(PUBLIC_MEDIA, "videos");
const PUBLIC_CAPTIONS = path.join(PUBLIC_MEDIA, "captions");
const PUBLIC_BRAND = path.join(ROOT, "public", "brand");

for (const dir of [MASTERS_DIR, PUBLIC_MEDIA, PUBLIC_SPLICE, PUBLIC_VIDEOS, PUBLIC_CAPTIONS, PUBLIC_BRAND]) {
  fs.mkdirSync(dir, { recursive: true });
}

const SOURCE_MASTERS = {
  "velodrome-hero-desktop.jpg": "velodrome_hero_desktop_1797136334995.jpg",
  "velodrome-hero-mobile.jpg": "velodrome_hero_mobile_1797136369675.jpg",
  "velodrome-frame-02.jpg": "velodrome_frame_02_mid_v2_1797136476459.jpg",
  "velodrome-frame-03.jpg": "velodrome_frame_03_finish_1797136442471.jpg",
  "airform-master.jpg": "airform_master_1797136319308.jpg",
  "solis-reel-poster.jpg": "solis_reel_poster_1797136332800.jpg",
  "kaveri-after-light.jpg": "kaveri_after_light_1797136353869.jpg",
  "monolith-studio.jpg": "monolith_studio_1797136367782.jpg",
  "vanguard-bg-plate.jpg": "vanguard_bg_plate_v2_1797136359665.jpg",
  "vanguard-optical-object.jpg": "vanguard_optical_object_1797136341229.jpg",
};

for (const [targetName, srcName] of Object.entries(SOURCE_MASTERS)) {
  fs.copyFileSync(path.join(ARTIFACT_DIR, srcName), path.join(MASTERS_DIR, targetName));
}

// 1. Official Brand Assets
await sharp(path.join(ROOT, "reference_assets", "atideto-logo-official.png"))
  .resize(192, 176, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .webp({ quality: 92, alphaQuality: 95 })
  .toFile(path.join(PUBLIC_BRAND, "atideto-emblem.webp"));

await sharp(path.join(ROOT, "reference_assets", "atideto-logo-official.png"))
  .resize(192, 176, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png({ compressionLevel: 9 })
  .toFile(path.join(PUBLIC_BRAND, "atideto-emblem.png"));

await sharp(path.join(ROOT, "reference_assets", "atideto-wordmark-official.png"))
  .resize(420, 165, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .webp({ quality: 92, alphaQuality: 95 })
  .toFile(path.join(PUBLIC_BRAND, "atideto-wordmark.webp"));

// 2. Main Photography Derivatives
await sharp(path.join(MASTERS_DIR, "velodrome-hero-desktop.jpg"))
  .resize(1600, 900, { fit: "cover" })
  .webp({ quality: 84 })
  .toFile(path.join(PUBLIC_MEDIA, "velodrome-hero-desktop.webp"));

// Crop 3:4 mobile portrait cleanly into 4:5 (900x1125) keeping upper portrait + bottom obsidian fade
await sharp(path.join(MASTERS_DIR, "velodrome-hero-mobile.jpg"))
  .resize(900, 1125, { fit: "cover", position: "north" })
  .webp({ quality: 84 })
  .toFile(path.join(PUBLIC_MEDIA, "velodrome-hero-mobile.webp"));

await sharp(path.join(MASTERS_DIR, "velodrome-frame-02.jpg"))
  .resize(1280, 720, { fit: "cover" })
  .webp({ quality: 82 })
  .toFile(path.join(PUBLIC_MEDIA, "velodrome-frame-02.webp"));

await sharp(path.join(MASTERS_DIR, "velodrome-frame-03.jpg"))
  .resize(1280, 720, { fit: "cover" })
  .webp({ quality: 82 })
  .toFile(path.join(PUBLIC_MEDIA, "velodrome-frame-03.webp"));

await sharp(path.join(MASTERS_DIR, "airform-master.jpg"))
  .resize(960, 1200, { fit: "cover", position: "centre" })
  .webp({ quality: 84 })
  .toFile(path.join(PUBLIC_MEDIA, "airform-card.webp"));

await sharp(path.join(MASTERS_DIR, "solis-reel-poster.jpg"))
  .resize(720, 1280, { fit: "cover" })
  .webp({ quality: 83 })
  .toFile(path.join(PUBLIC_MEDIA, "solis-reel-poster.webp"));

await sharp(path.join(MASTERS_DIR, "kaveri-after-light.jpg"))
  .resize(1280, 720, { fit: "cover" })
  .webp({ quality: 83 })
  .toFile(path.join(PUBLIC_MEDIA, "kaveri-after-light.webp"));

await sharp(path.join(MASTERS_DIR, "monolith-studio.jpg"))
  .resize(1280, 720, { fit: "cover" })
  .webp({ quality: 83 })
  .toFile(path.join(PUBLIC_MEDIA, "monolith-studio.webp"));

await sharp(path.join(MASTERS_DIR, "vanguard-bg-plate.jpg"))
  .resize(1440, 810, { fit: "cover" })
  .webp({ quality: 83 })
  .toFile(path.join(PUBLIC_MEDIA, "vanguard-bg.webp"));

// 3. Extract smooth alpha foreground layer from pitch-black background of vanguard-optical-object
const fgMeta = await sharp(path.join(MASTERS_DIR, "vanguard-optical-object.jpg"))
  .resize(1440, 810, { fit: "cover" })
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });

const { data: fgPixels, info: fgInfo } = fgMeta;
for (let i = 0; i < fgPixels.length; i += 4) {
  const r = fgPixels[i];
  const g = fgPixels[i + 1];
  const b = fgPixels[i + 2];
  const maxC = Math.max(r, g, b);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const signal = Math.max(maxC, lum);
  // Smooth ramp out of #000000 pitch black (0..18 transparent, 18..52 ramp, >=52 opaque)
  let alpha = 255;
  if (signal <= 14) {
    alpha = 0;
  } else if (signal < 52) {
    alpha = Math.round(((signal - 14) / (52 - 14)) * 255);
  }
  fgPixels[i + 3] = alpha;
}

await sharp(fgPixels, {
  raw: { width: fgInfo.width, height: fgInfo.height, channels: 4 },
})
  .png({ compressionLevel: 9 })
  .toFile(path.join(PUBLIC_MEDIA, "vanguard-fg.png"));

await sharp(path.join(MASTERS_DIR, "vanguard-bg-plate.jpg"))
  .resize(1280, 720, { fit: "cover" })
  .composite([
    {
      input: await sharp(path.join(PUBLIC_MEDIA, "vanguard-fg.png")).resize(1280, 720).toBuffer(),
      blend: "over",
    },
  ])
  .webp({ quality: 84 })
  .toFile(path.join(PUBLIC_MEDIA, "vanguard-composite.webp"));

// OpenGraph Share Card (1200x630)
await sharp(path.join(MASTERS_DIR, "velodrome-hero-desktop.jpg"))
  .resize(1200, 630, { fit: "cover", position: "right" })
  .jpeg({ quality: 86, mozjpeg: true })
  .toFile(path.join(PUBLIC_MEDIA, "og-share.jpg"));

// 4. Pixel-Registered 5-Stage Airform Transformation Plates (from ONE master)
const airformMaster = path.join(MASTERS_DIR, "airform-master.jpg");
const airformBaseMeta = await sharp(airformMaster).metadata();
const mw = airformBaseMeta.width;
const mh = airformBaseMeta.height;

// Stage 01: Raw Camera Log (wide original plate, muted flat log curve)
await sharp(airformMaster)
  .resize(1280, 720, { fit: "cover" })
  .modulate({ saturation: 0.28, brightness: 1.04 })
  .linear(0.76, 22)
  .webp({ quality: 84 })
  .toFile(path.join(PUBLIC_SPLICE, "airform-01-raw.webp"));

// Stage 02: Cut & Optical Push (88% center crop pushed in, still ungraded neutral)
const cropW = Math.round(mw * 0.88);
const cropH = Math.round(mh * 0.88);
const cropLeft = Math.round((mw - cropW) / 2);
const cropTop = Math.round((mh - cropH) / 2);

const pushedBuffer = await sharp(airformMaster)
  .extract({ left: cropLeft, top: cropTop, width: cropW, height: cropH })
  .resize(1280, 720, { fit: "cover" })
  .toBuffer();

await sharp(pushedBuffer)
  .modulate({ saturation: 0.48, brightness: 1.0 })
  .linear(0.92, 8)
  .webp({ quality: 84 })
  .toFile(path.join(PUBLIC_SPLICE, "airform-02-cut.webp"));

// Stage 03: Color Grade (calibrated cobalt & crisp S-curve on exact 02 crop)
await sharp(pushedBuffer)
  .modulate({ saturation: 1.24, brightness: 0.99 })
  .linear(1.16, -12)
  .recomb([
    [0.95, 0.0, 0.0],
    [0.0, 0.99, 0.03],
    [0.02, 0.05, 1.15],
  ])
  .webp({ quality: 85 })
  .toFile(path.join(PUBLIC_SPLICE, "airform-03-grade.webp"));

// Stage 04: Motion Pass (graded plate + optical lift + subtle rim highlights)
await sharp(pushedBuffer)
  .modulate({ saturation: 1.28, brightness: 1.02 })
  .linear(1.22, -16)
  .recomb([
    [0.93, 0.0, 0.0],
    [0.0, 1.01, 0.04],
    [0.02, 0.08, 1.2],
  ])
  .sharpen({ sigma: 0.9 })
  .webp({ quality: 85 })
  .toFile(path.join(PUBLIC_SPLICE, "airform-04-motion.webp"));

// Stage 05: Final Master (broadcast contrast & crisp edge finishing)
await sharp(pushedBuffer)
  .modulate({ saturation: 1.2, brightness: 1.01 })
  .linear(1.26, -18)
  .recomb([
    [0.95, 0.0, 0.0],
    [0.0, 1.0, 0.03],
    [0.01, 0.06, 1.16],
  ])
  .sharpen({ sigma: 1.1 })
  .webp({ quality: 86 })
  .toFile(path.join(PUBLIC_SPLICE, "airform-05-final.webp"));

// 5. Generate WebVTT Captions
const VTT_TRACKS = {
  "showreel.vtt": `WEBVTT

00:00:00.000 --> 00:00:04.000
[00:00:00:00] Velodrome Study — Opening 85mm athlete focus cut.

00:00:04.000 --> 00:00:08.000
[00:00:12:16] Match cut to wide track turn at velocity.

00:00:08.000 --> 00:00:12.000
[00:00:24:08] Rear-quarter rim sprint cut.

00:00:12.000 --> 00:00:16.000
Airform Study — Tabletop product grading & optical push.

00:00:16.000 --> 00:00:20.000
Solis & After Light — 9:16 mobile hook & golden-hour narrative.

00:00:20.000 --> 00:00:24.000
Monolith & Vanguard — Multi-cam mix and optical compositing.
`,
  "velodrome.vtt": `WEBVTT

00:00:00.000 --> 00:00:04.500
Beat 01 — Tight 85mm facial profile before acceleration.

00:00:04.500 --> 00:00:09.500
Beat 02 — Wide banked velodrome pan matching horizontal momentum.

00:00:09.500 --> 00:00:14.000
Beat 03 — Rear stadium rim finish into closing lockup.
`,
  "airform.vtt": `WEBVTT

00:00:00.000 --> 00:00:03.000
Stage 01 — Flat ungraded camera log capture.

00:00:03.000 --> 00:00:06.000
Stage 02 — 12% center optical push and alignment.

00:00:06.000 --> 00:00:09.000
Stage 03 — Cobalt knit isolation and contrast grade.

00:00:09.000 --> 00:00:12.000
Stage 05 — Final calibrated broadcast commercial master.
`,
  "solis.vtt": `WEBVTT

00:00:00.000 --> 00:00:03.500
0.0s Hook — Peak cold-brew & ice impact frame.

00:00:03.500 --> 00:00:08.000
Safe-zone kinetic caption placement in lower shadow trough.

00:00:08.000 --> 00:00:12.000
Warm amber to slate contrast finish ready for 9:16 feeds.
`,
  "kaveri.vtt": `WEBVTT

00:00:00.000 --> 00:00:05.000
Wide natural-light heritage veranda framing.

00:00:05.000 --> 00:00:10.500
Warm ochre handloom highlight protection and gentle push-in.

00:00:10.500 --> 00:00:15.000
Quiet breath hold prior to J-cut sound transition.
`,
  "monolith.vtt": `WEBVTT

00:00:00.000 --> 00:00:04.500
Multi-cam studio A-angle establishing shot.

00:00:04.500 --> 00:00:08.500
Speaker clarity polish and gentle background room matching.

00:00:08.500 --> 00:00:12.000
Vertical social extract alignment ready for clip distribution.
`,
  "vanguard.vtt": `WEBVTT

00:00:00.000 --> 00:00:04.000
Background architectural soundstage plate with cobalt beam.

00:00:04.000 --> 00:00:08.000
Foreground lens ring and optical glass prism compositing.

00:00:08.000 --> 00:00:12.000
Synchronized Z-depth camera reveal.
`,
};

for (const [name, content] of Object.entries(VTT_TRACKS)) {
  fs.writeFileSync(path.join(PUBLIC_CAPTIONS, name), content, "utf8");
}

// 6. Encode genuine H.264 MP4 study cuts & preview loops with ffmpeg-static
function runFfmpeg(args) {
  execFileSync(ffmpegPath, ["-y", "-hide_banner", "-loglevel", "error", ...args], {
    stdio: "inherit",
  });
}

function makeAnimatedSegment(imagePath, outPath, w, h, seconds, zoomStart, zoomEnd) {
  const fps = 24;
  const frames = Math.round(seconds * fps);
  const zStep = ((zoomEnd - zoomStart) / Math.max(frames - 1, 1)).toFixed(6);
  const vf = [
    `scale=${w * 2}:${h * 2}:force_original_aspect_ratio=increase`,
    `crop=${w * 2}:${h * 2}`,
    `zoompan=z='${zoomStart}+${zStep}*on':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${w}x${h}:fps=${fps}`,
    `format=yuv420p`,
  ].join(",");

  runFfmpeg([
    "-loop",
    "1",
    "-i",
    imagePath,
    "-vf",
    vf,
    "-t",
    String(seconds),
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    "24",
    "-movflags",
    "+faststart",
    outPath,
  ]);
}

function concatVideos(inputPaths, outPath) {
  const listPath = path.join(ROOT, "media-production", "tmp-concat.txt");
  fs.mkdirSync(path.dirname(listPath), { recursive: true });
  fs.writeFileSync(
    listPath,
    inputPaths.map((p) => `file '${p.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"),
    "utf8"
  );
  runFfmpeg([
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    listPath,
    "-c",
    "copy",
    "-movflags",
    "+faststart",
    outPath,
  ]);
}

const tmpDir = path.join(ROOT, "media-production", "tmp");
fs.mkdirSync(tmpDir, { recursive: true });

// Velodrome 3-beat match cut (14s master + 5s loop)
const v1 = path.join(tmpDir, "v1.mp4");
const v2 = path.join(tmpDir, "v2.mp4");
const v3 = path.join(tmpDir, "v3.mp4");
makeAnimatedSegment(path.join(PUBLIC_MEDIA, "velodrome-hero-desktop.webp"), v1, 1280, 720, 4.5, 1.0, 1.06);
makeAnimatedSegment(path.join(PUBLIC_MEDIA, "velodrome-frame-02.webp"), v2, 1280, 720, 5.0, 1.05, 1.0);
makeAnimatedSegment(path.join(PUBLIC_MEDIA, "velodrome-frame-03.webp"), v3, 1280, 720, 4.5, 1.0, 1.07);
concatVideos([v1, v2, v3], path.join(PUBLIC_VIDEOS, "velodrome-master.mp4"));
makeAnimatedSegment(path.join(PUBLIC_MEDIA, "velodrome-frame-02.webp"), path.join(PUBLIC_VIDEOS, "velodrome-loop.mp4"), 960, 540, 4.5, 1.0, 1.05);

// Airform 5-stage transformation cut (12s master + 4.5s loop at 4:5)
const a1 = path.join(tmpDir, "a1.mp4");
const a2 = path.join(tmpDir, "a2.mp4");
const a3 = path.join(tmpDir, "a3.mp4");
const a4 = path.join(tmpDir, "a4.mp4");
makeAnimatedSegment(path.join(PUBLIC_SPLICE, "airform-01-raw.webp"), a1, 800, 1000, 3.0, 1.0, 1.03);
makeAnimatedSegment(path.join(PUBLIC_SPLICE, "airform-02-cut.webp"), a2, 800, 1000, 3.0, 1.02, 1.05);
makeAnimatedSegment(path.join(PUBLIC_SPLICE, "airform-03-grade.webp"), a3, 800, 1000, 3.0, 1.0, 1.04);
makeAnimatedSegment(path.join(PUBLIC_SPLICE, "airform-05-final.webp"), a4, 800, 1000, 3.0, 1.03, 1.0);
concatVideos([a1, a2, a3, a4], path.join(PUBLIC_VIDEOS, "airform-master.mp4"));
makeAnimatedSegment(path.join(PUBLIC_MEDIA, "airform-card.webp"), path.join(PUBLIC_VIDEOS, "airform-loop.mp4"), 640, 800, 4.0, 1.0, 1.05);

// Solis 9:16 vertical retention study (12s master + 4s loop)
makeAnimatedSegment(path.join(PUBLIC_MEDIA, "solis-reel-poster.webp"), path.join(PUBLIC_VIDEOS, "solis-master.mp4"), 720, 1280, 12.0, 1.0, 1.08);
makeAnimatedSegment(path.join(PUBLIC_MEDIA, "solis-reel-poster.webp"), path.join(PUBLIC_VIDEOS, "solis-loop.mp4"), 540, 960, 4.0, 1.0, 1.06);

// Kaveri documentary study (15s master + 4.5s loop)
makeAnimatedSegment(path.join(PUBLIC_MEDIA, "kaveri-after-light.webp"), path.join(PUBLIC_VIDEOS, "kaveri-master.mp4"), 1280, 720, 15.0, 1.0, 1.07);
makeAnimatedSegment(path.join(PUBLIC_MEDIA, "kaveri-after-light.webp"), path.join(PUBLIC_VIDEOS, "kaveri-loop.mp4"), 960, 540, 4.5, 1.0, 1.04);

// Monolith podcast studio study (12s master + 4s loop)
makeAnimatedSegment(path.join(PUBLIC_MEDIA, "monolith-studio.webp"), path.join(PUBLIC_VIDEOS, "monolith-master.mp4"), 1280, 720, 12.0, 1.04, 1.0);
makeAnimatedSegment(path.join(PUBLIC_MEDIA, "monolith-studio.webp"), path.join(PUBLIC_VIDEOS, "monolith-loop.mp4"), 960, 540, 4.0, 1.0, 1.04);

// Vanguard optical study (12s master + 4s loop)
makeAnimatedSegment(path.join(PUBLIC_MEDIA, "vanguard-composite.webp"), path.join(PUBLIC_VIDEOS, "vanguard-master.mp4"), 1280, 720, 12.0, 1.0, 1.06);
makeAnimatedSegment(path.join(PUBLIC_MEDIA, "vanguard-composite.webp"), path.join(PUBLIC_VIDEOS, "vanguard-loop.mp4"), 960, 540, 4.0, 1.0, 1.05);

// Main 24s Studio Showreel Master (6 cohesive beats at 1280x720)
const sr1 = path.join(tmpDir, "sr1.mp4");
const sr2 = path.join(tmpDir, "sr2.mp4");
const sr3 = path.join(tmpDir, "sr3.mp4");
const sr4 = path.join(tmpDir, "sr4.mp4");
const sr5 = path.join(tmpDir, "sr5.mp4");
const sr6 = path.join(tmpDir, "sr6.mp4");
makeAnimatedSegment(path.join(PUBLIC_MEDIA, "velodrome-hero-desktop.webp"), sr1, 1280, 720, 4.0, 1.0, 1.05);
makeAnimatedSegment(path.join(PUBLIC_MEDIA, "velodrome-frame-02.webp"), sr2, 1280, 720, 4.0, 1.05, 1.0);
makeAnimatedSegment(path.join(PUBLIC_MEDIA, "velodrome-frame-03.webp"), sr3, 1280, 720, 4.0, 1.0, 1.06);
makeAnimatedSegment(path.join(PUBLIC_SPLICE, "airform-05-final.webp"), sr4, 1280, 720, 4.0, 1.0, 1.06);
makeAnimatedSegment(path.join(PUBLIC_MEDIA, "kaveri-after-light.webp"), sr5, 1280, 720, 4.0, 1.0, 1.05);
makeAnimatedSegment(path.join(PUBLIC_MEDIA, "vanguard-composite.webp"), sr6, 1280, 720, 4.0, 1.04, 1.0);
concatVideos([sr1, sr2, sr3, sr4, sr5, sr6], path.join(PUBLIC_VIDEOS, "showreel-master.mp4"));
concatVideos([sr1, sr2], path.join(PUBLIC_VIDEOS, "showreel-loop.mp4"));

fs.rmSync(tmpDir, { recursive: true, force: true });
fs.rmSync(path.join(ROOT, "media-production", "tmp-concat.txt"), { force: true });

console.log("Media pipeline completed successfully.");
