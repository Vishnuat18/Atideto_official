import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import sharp from "sharp";
import ffmpegPath from "ffmpeg-static";

const ROOT = process.cwd();
const ARTIFACT_DIR =
  "C:\\Users\\KIRAN BALASO PATIL\\.gemini\\antigravity\\brain\\39c6002c-1061-46cb-b6a9-189cbb9b28c6";
const CC0_DIR = path.join(ROOT, "reference_assets", "cc0_rawpixel");
const MASTERS_DIR = path.join(ROOT, "media-production", "masters");
const PUBLIC_MEDIA = path.join(ROOT, "public", "media");
const PUBLIC_SPLICE = path.join(PUBLIC_MEDIA, "splice");
const PUBLIC_VIDEOS = path.join(PUBLIC_MEDIA, "videos");
const PUBLIC_CAPTIONS = path.join(PUBLIC_MEDIA, "captions");

// Remove legacy zip-reference subject assets cleanly
for (const oldFile of [
  "velodrome-hero-desktop.webp",
  "velodrome-hero-mobile.webp",
  "velodrome-frame-02.webp",
  "velodrome-frame-03.webp",
  "airform-card.webp",
  "kaveri-after-light.webp",
  "monolith-studio.webp",
]) {
  fs.rmSync(path.join(PUBLIC_MEDIA, oldFile), { force: true });
}
fs.rmSync(PUBLIC_SPLICE, { recursive: true, force: true });
fs.rmSync(PUBLIC_VIDEOS, { recursive: true, force: true });
fs.rmSync(PUBLIC_CAPTIONS, { recursive: true, force: true });

for (const dir of [MASTERS_DIR, PUBLIC_MEDIA, PUBLIC_SPLICE, PUBLIC_VIDEOS, PUBLIC_CAPTIONS]) {
  fs.mkdirSync(dir, { recursive: true });
}

// Curated Post-Production & Cinema Masters (0 recycled zip subjects!)
const HERO_LENS_SRC = path.join(ARTIFACT_DIR, "editor_hero_desktop_1797146716209.jpg");
const SUITE_SCOPES_SRC = path.join(CC0_DIR, "01-video-editing.jpg");
const BARREL_85_SRC = path.join(CC0_DIR, "13-camera-lens-black.jpg");
const APEX_CAR_SRC = path.join(CC0_DIR, "20-sports-car-night.jpg");
const CHRONOS_GEAR_SRC = path.join(CC0_DIR, "17-watch-black.jpg");
const SOLIS_REEL_SRC = path.join(ARTIFACT_DIR, "solis_reel_poster_1797136332800.jpg");
const FORMA_CLAY_SRC = path.join(CC0_DIR, "27-pottery-hands.jpg");
const PULSE_FADERS_SRC = path.join(CC0_DIR, "05-audio-mixer.jpg");
const PULSE_MIC_SRC = path.join(CC0_DIR, "06-audio-mixer.jpg");
const LENS_OPTIC_SRC = path.join(CC0_DIR, "12-camera-lens-black.jpg");

// Save verified masters cleanly
fs.copyFileSync(HERO_LENS_SRC, path.join(MASTERS_DIR, "editor-hero-lens.jpg"));
fs.copyFileSync(SUITE_SCOPES_SRC, path.join(MASTERS_DIR, "editor-suite-scopes.jpg"));
fs.copyFileSync(BARREL_85_SRC, path.join(MASTERS_DIR, "editor-85mm-barrel.jpg"));
fs.copyFileSync(APEX_CAR_SRC, path.join(MASTERS_DIR, "apex-coupe-master.jpg"));
fs.copyFileSync(CHRONOS_GEAR_SRC, path.join(MASTERS_DIR, "chronos-movement-master.jpg"));
fs.copyFileSync(FORMA_CLAY_SRC, path.join(MASTERS_DIR, "forma-atelier-master.jpg"));
fs.copyFileSync(PULSE_FADERS_SRC, path.join(MASTERS_DIR, "pulse-faders-master.jpg"));

// 1. Hero Desktop + Dedicated Art-Directed Mobile Crop + 3-Beat Contact Strip
await sharp(HERO_LENS_SRC)
  .resize(1600, 900, { fit: "cover" })
  .webp({ quality: 85 })
  .toFile(path.join(PUBLIC_MEDIA, "editor-hero-desktop.webp"));

// Dedicated 4:5 mobile portrait framing the anamorphic lens barrel cleanly
const heroMeta = await sharp(HERO_LENS_SRC).metadata();
const hmH = heroMeta.height;
const hmW = Math.min(heroMeta.width, Math.round(hmH * 0.85));
const hmLeft = Math.max(0, Math.round(heroMeta.width - hmW - heroMeta.width * 0.04));

await sharp(HERO_LENS_SRC)
  .extract({ left: hmLeft, top: 0, width: hmW, height: hmH })
  .resize(900, 1125, { fit: "cover" })
  .webp({ quality: 85 })
  .toFile(path.join(PUBLIC_MEDIA, "editor-hero-mobile.webp"));

await sharp(SUITE_SCOPES_SRC)
  .resize(1280, 720, { fit: "cover" })
  .modulate({ saturation: 0.92, brightness: 0.96 })
  .webp({ quality: 83 })
  .toFile(path.join(PUBLIC_MEDIA, "editor-beat-02-scopes.webp"));

await sharp(BARREL_85_SRC)
  .resize(1280, 720, { fit: "cover" })
  .modulate({ saturation: 0.85 })
  .webp({ quality: 83 })
  .toFile(path.join(PUBLIC_MEDIA, "editor-beat-03-85mm.webp"));

// 2. Study Cards across Distinct Formats (16:9, 9:16, 4:5)
await sharp(APEX_CAR_SRC)
  .resize(1280, 720, { fit: "cover" })
  .modulate({ saturation: 1.15 })
  .webp({ quality: 84 })
  .toFile(path.join(PUBLIC_MEDIA, "apex-coupe-169.webp"));

await sharp(CHRONOS_GEAR_SRC)
  .resize(960, 1200, { fit: "cover", position: "centre" })
  .modulate({ saturation: 0.25 })
  .linear(1.18, -12)
  .webp({ quality: 84 })
  .toFile(path.join(PUBLIC_MEDIA, "chronos-macro-45.webp"));

await sharp(SOLIS_REEL_SRC)
  .resize(720, 1280, { fit: "cover" })
  .webp({ quality: 84 })
  .toFile(path.join(PUBLIC_MEDIA, "solis-reel-poster.webp"));

await sharp(FORMA_CLAY_SRC)
  .resize(1280, 720, { fit: "cover" })
  .modulate({ saturation: 1.05, brightness: 0.94 })
  .webp({ quality: 84 })
  .toFile(path.join(PUBLIC_MEDIA, "forma-atelier-169.webp"));

await sharp(PULSE_FADERS_SRC)
  .resize(1280, 720, { fit: "cover" })
  .webp({ quality: 84 })
  .toFile(path.join(PUBLIC_MEDIA, "pulse-studio-169.webp"));

await sharp(PULSE_MIC_SRC)
  .resize(1280, 720, { fit: "cover" })
  .webp({ quality: 82 })
  .toFile(path.join(PUBLIC_MEDIA, "pulse-mic-169.webp"));

await sharp(LENS_OPTIC_SRC)
  .resize(1280, 720, { fit: "cover" })
  .webp({ quality: 84 })
  .toFile(path.join(PUBLIC_MEDIA, "lens-optic-169.webp"));

// Updated OpenGraph Card featuring matte cinema lens
await sharp(HERO_LENS_SRC)
  .resize(1200, 630, { fit: "cover", position: "right" })
  .jpeg({ quality: 87, mozjpeg: true })
  .toFile(path.join(PUBLIC_MEDIA, "og-share.jpg"));

// 3. Pixel-Registered 5-Stage Splice Scrub on Apex Studio Coupe (Zero reference sneaker!)
const apexMeta = await sharp(APEX_CAR_SRC).metadata();
const mw = apexMeta.width;
const mh = apexMeta.height;
const cropW = Math.round(mw * 0.88);
const cropH = Math.round(mh * 0.88);
const cropLeft = Math.round((mw - cropW) / 2);
const cropTop = Math.round((mh - cropH) / 2);

// Stage 01 Raw Camera Log (wide 100% safety framing, flat lifted log curve)
await sharp(APEX_CAR_SRC)
  .resize(1280, 720, { fit: "cover" })
  .modulate({ saturation: 0.22, brightness: 1.06 })
  .linear(0.74, 26)
  .webp({ quality: 84 })
  .toFile(path.join(PUBLIC_SPLICE, "apex-01-raw.webp"));

const pushedCoupe = await sharp(APEX_CAR_SRC)
  .extract({ left: cropLeft, top: cropTop, width: cropW, height: cropH })
  .resize(1280, 720, { fit: "cover" })
  .toBuffer();

// Pixel-aligned Raw Plate for A/B Split Wipe (same 88% crop as Final)
await sharp(pushedCoupe)
  .modulate({ saturation: 0.22, brightness: 1.06 })
  .linear(0.74, 26)
  .webp({ quality: 84 })
  .toFile(path.join(PUBLIC_SPLICE, "apex-01-raw-split.webp"));

// Stage 02 Cut & Optical Push (ungraded tight crop)
await sharp(pushedCoupe)
  .modulate({ saturation: 0.44, brightness: 1.0 })
  .linear(0.92, 10)
  .webp({ quality: 84 })
  .toFile(path.join(PUBLIC_SPLICE, "apex-02-cut.webp"));

// Stage 03 Dual-Tone Cobalt & Copper Color Grade
await sharp(pushedCoupe)
  .modulate({ saturation: 1.26, brightness: 1.0 })
  .linear(1.18, -10)
  .recomb([
    [1.08, 0.0, 0.0],
    [0.0, 0.98, 0.04],
    [0.02, 0.06, 1.24],
  ])
  .webp({ quality: 85 })
  .toFile(path.join(PUBLIC_SPLICE, "apex-03-grade.webp"));

// Stage 04 Specular Rim & Wheel Detail Lift
await sharp(pushedCoupe)
  .modulate({ saturation: 1.32, brightness: 1.03 })
  .linear(1.24, -14)
  .recomb([
    [1.1, 0.0, 0.0],
    [0.0, 1.0, 0.05],
    [0.03, 0.08, 1.28],
  ])
  .sharpen({ sigma: 0.9 })
  .webp({ quality: 85 })
  .toFile(path.join(PUBLIC_SPLICE, "apex-04-motion.webp"));

// Stage 05 Final Rec.709 Master
await sharp(pushedCoupe)
  .modulate({ saturation: 1.25, brightness: 1.02 })
  .linear(1.28, -16)
  .recomb([
    [1.08, 0.0, 0.0],
    [0.0, 1.0, 0.04],
    [0.02, 0.06, 1.24],
  ])
  .sharpen({ sigma: 1.15 })
  .webp({ quality: 86 })
  .toFile(path.join(PUBLIC_SPLICE, "apex-05-final.webp"));

// 4. WebVTT Subtitles (Non-overlapping boundaries)
const VTT_TRACKS = {
  "showreel.vtt": `WEBVTT

00:00:00.000 --> 00:00:03.900
[00:00:00:00] Anamorphic cinema optics & optical rack-focus sequence.

00:00:04.000 --> 00:00:07.900
[00:00:12:16] DI Color Bay — RGB waveform balance & timeline pacing.

00:00:08.000 --> 00:00:11.900
[00:00:24:08] Apex Automotive — Copper & cobalt studio light cut.

00:00:12.000 --> 00:00:15.900
Chronos Macro — Brushed steel movement slow-shutter cut.

00:00:16.000 --> 00:00:19.900
Forma Atelier — Natural golden-hour documentary continuity.

00:00:20.000 --> 00:00:24.000
Pulse Audio & Prism Optics — Multi-cam mix and compositing depth.
`,
  "apex.vtt": `WEBVTT

00:00:00.000 --> 00:00:03.900
Stage 01 — Flat camera log capture with wide headroom.

00:00:04.000 --> 00:00:07.900
Stage 02 — 12% dynamic optical push into sculpted door line.

00:00:08.000 --> 00:00:12.000
Stage 05 — Final calibrated copper & cobalt launch master.
`,
  "chronos.vtt": `WEBVTT

00:00:00.000 --> 00:00:04.900
Macro movement cut — Escapement wheel precision tracking.

00:00:05.000 --> 00:00:10.000
High-contrast steel grade isolating specular bevel edges.
`,
  "solis.vtt": `WEBVTT

00:00:00.000 --> 00:00:03.900
0.0s Hook — High-speed amber splash & ice freeze frame.

00:00:04.000 --> 00:00:09.000
9:16 mobile safe-zone kinetic caption composition.
`,
  "forma.vtt": `WEBVTT

00:00:00.000 --> 00:00:05.900
Golden-hour craft study — Warm highlight rolloff on wet clay.

00:00:06.000 --> 00:00:12.000
Unhurried J-cut room tone and rhythmic motion push.
`,
  "pulse.vtt": `WEBVTT

00:00:00.000 --> 00:00:04.900
Console fader mix — Dialogue clarity & dynamic leveling.

00:00:05.000 --> 00:00:10.000
Multi-cam reaction cut & vocal condenser stem alignment.
`,
  "prism.vtt": `WEBVTT

00:00:00.000 --> 00:00:04.900
Anodized filter ring & dichroic cobalt prism alpha compositing.

00:00:05.000 --> 00:00:10.000
Z-depth optical parallax & specular light sweep.
`,
};

for (const [name, content] of Object.entries(VTT_TRACKS)) {
  fs.writeFileSync(path.join(PUBLIC_CAPTIONS, name), content, "utf8");
}

// 5. Encode Dynamic Moving Video Loops & Multi-Cut Masters via FFmpeg
function runFfmpeg(args) {
  execFileSync(ffmpegPath, ["-y", "-hide_banner", "-loglevel", "error", ...args], {
    stdio: "inherit",
  });
}

function makePanZoomClip(imagePath, outPath, w, h, seconds, zoomStart, zoomEnd, panX = "center") {
  const fps = 24;
  const frames = Math.round(seconds * fps);
  const zStep = ((zoomEnd - zoomStart) / Math.max(frames - 1, 1)).toFixed(6);
  const xExpr =
    panX === "right"
      ? `min(iw-iw/zoom,(iw/2-(iw/zoom/2))+(on/${frames})*45)`
      : panX === "left"
        ? `max(0,(iw/2-(iw/zoom/2))-(on/${frames})*45)`
        : `iw/2-(iw/zoom/2)`;
  const vf = [
    `scale=${w * 2}:${h * 2}:force_original_aspect_ratio=increase`,
    `crop=${w * 2}:${h * 2}`,
    `zoompan=z='${zoomStart}+${zStep}*on':x='${xExpr}':y='ih/2-(ih/zoom/2)':d=${frames}:s=${w}x${h}:fps=${fps}`,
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

const tmp = path.join(ROOT, "media-production", "tmp");
fs.mkdirSync(tmp, { recursive: true });

// Hero Continuous Ambient Motion Loop (smooth lens push + scopes cut + 85mm rim)
const hl1 = path.join(tmp, "hl1.mp4");
const hl2 = path.join(tmp, "hl2.mp4");
const hl3 = path.join(tmp, "hl3.mp4");
makePanZoomClip(path.join(PUBLIC_MEDIA, "editor-hero-desktop.webp"), hl1, 960, 540, 3.6, 1.0, 1.07, "left");
makePanZoomClip(path.join(PUBLIC_MEDIA, "editor-beat-02-scopes.webp"), hl2, 960, 540, 2.4, 1.06, 1.0, "right");
makePanZoomClip(path.join(PUBLIC_MEDIA, "editor-beat-03-85mm.webp"), hl3, 960, 540, 2.6, 1.0, 1.08, "center");
concatVideos([hl1, hl2, hl3], path.join(PUBLIC_VIDEOS, "hero-ambient-loop.mp4"));

// Study 01: Apex Automotive (Multi-cut master + dynamic loop)
const ap1 = path.join(tmp, "ap1.mp4");
const ap2 = path.join(tmp, "ap2.mp4");
const ap3 = path.join(tmp, "ap3.mp4");
makePanZoomClip(path.join(PUBLIC_SPLICE, "apex-01-raw.webp"), ap1, 1280, 720, 3.0, 1.0, 1.04, "right");
makePanZoomClip(path.join(PUBLIC_SPLICE, "apex-03-grade.webp"), ap2, 1280, 720, 4.5, 1.04, 1.12, "left");
makePanZoomClip(path.join(PUBLIC_SPLICE, "apex-05-final.webp"), ap3, 1280, 720, 4.5, 1.1, 1.0, "center");
concatVideos([ap1, ap2, ap3], path.join(PUBLIC_VIDEOS, "apex-master.mp4"));
makePanZoomClip(path.join(PUBLIC_SPLICE, "apex-05-final.webp"), path.join(PUBLIC_VIDEOS, "apex-loop.mp4"), 854, 480, 4.2, 1.0, 1.09, "left");

// Study 02: Solis 9:16 Reels
const so1 = path.join(tmp, "so1.mp4");
const so2 = path.join(tmp, "so2.mp4");
makePanZoomClip(path.join(PUBLIC_MEDIA, "solis-reel-poster.webp"), so1, 540, 960, 4.5, 1.0, 1.1, "center");
makePanZoomClip(path.join(PUBLIC_MEDIA, "solis-reel-poster.webp"), so2, 540, 960, 4.5, 1.12, 1.02, "right");
concatVideos([so1, so2], path.join(PUBLIC_VIDEOS, "solis-master.mp4"));
makePanZoomClip(path.join(PUBLIC_MEDIA, "solis-reel-poster.webp"), path.join(PUBLIC_VIDEOS, "solis-loop.mp4"), 450, 800, 3.8, 1.0, 1.09, "center");

// Study 03: Chronos 4:5 Macro
const ch1 = path.join(tmp, "ch1.mp4");
const ch2 = path.join(tmp, "ch2.mp4");
makePanZoomClip(path.join(PUBLIC_MEDIA, "chronos-macro-45.webp"), ch1, 800, 1000, 5.0, 1.0, 1.1, "right");
makePanZoomClip(path.join(PUBLIC_MEDIA, "chronos-macro-45.webp"), ch2, 800, 1000, 5.0, 1.12, 1.0, "left");
concatVideos([ch1, ch2], path.join(PUBLIC_VIDEOS, "chronos-master.mp4"));
makePanZoomClip(path.join(PUBLIC_MEDIA, "chronos-macro-45.webp"), path.join(PUBLIC_VIDEOS, "chronos-loop.mp4"), 560, 700, 4.0, 1.0, 1.08, "right");

// Study 04: Forma Atelier Documentary
const fo1 = path.join(tmp, "fo1.mp4");
const fo2 = path.join(tmp, "fo2.mp4");
makePanZoomClip(path.join(PUBLIC_MEDIA, "forma-atelier-169.webp"), fo1, 1280, 720, 6.0, 1.0, 1.07, "left");
makePanZoomClip(path.join(PUBLIC_MEDIA, "forma-atelier-169.webp"), fo2, 1280, 720, 6.0, 1.08, 1.0, "right");
concatVideos([fo1, fo2], path.join(PUBLIC_VIDEOS, "forma-master.mp4"));
makePanZoomClip(path.join(PUBLIC_MEDIA, "forma-atelier-169.webp"), path.join(PUBLIC_VIDEOS, "forma-loop.mp4"), 854, 480, 4.2, 1.0, 1.07, "left");

// Study 05: Pulse Podcast & Audio Mix
const pu1 = path.join(tmp, "pu1.mp4");
const pu2 = path.join(tmp, "pu2.mp4");
makePanZoomClip(path.join(PUBLIC_MEDIA, "pulse-studio-169.webp"), pu1, 1280, 720, 5.0, 1.0, 1.07, "right");
makePanZoomClip(path.join(PUBLIC_MEDIA, "pulse-mic-169.webp"), pu2, 1280, 720, 5.0, 1.06, 1.0, "left");
concatVideos([pu1, pu2], path.join(PUBLIC_VIDEOS, "pulse-master.mp4"));
makePanZoomClip(path.join(PUBLIC_MEDIA, "pulse-studio-169.webp"), path.join(PUBLIC_VIDEOS, "pulse-loop.mp4"), 854, 480, 4.0, 1.0, 1.06, "right");

// Study 06: Prism Optical VFX
const pr1 = path.join(tmp, "pr1.mp4");
const pr2 = path.join(tmp, "pr2.mp4");
makePanZoomClip(path.join(PUBLIC_MEDIA, "vanguard-composite.webp"), pr1, 1280, 720, 5.0, 1.0, 1.08, "left");
makePanZoomClip(path.join(PUBLIC_MEDIA, "lens-optic-169.webp"), pr2, 1280, 720, 5.0, 1.07, 1.0, "center");
concatVideos([pr1, pr2], path.join(PUBLIC_VIDEOS, "prism-master.mp4"));
makePanZoomClip(path.join(PUBLIC_MEDIA, "vanguard-composite.webp"), path.join(PUBLIC_VIDEOS, "prism-loop.mp4"), 854, 480, 4.0, 1.0, 1.07, "left");

// Master 24s Studio Showreel (6 Rapid Kinetic Beats)
const sr1 = path.join(tmp, "sr1.mp4");
const sr2 = path.join(tmp, "sr2.mp4");
const sr3 = path.join(tmp, "sr3.mp4");
const sr4 = path.join(tmp, "sr4.mp4");
const sr5 = path.join(tmp, "sr5.mp4");
const sr6 = path.join(tmp, "sr6.mp4");
makePanZoomClip(path.join(PUBLIC_MEDIA, "editor-hero-desktop.webp"), sr1, 1280, 720, 4.0, 1.0, 1.06, "left");
makePanZoomClip(path.join(PUBLIC_MEDIA, "editor-beat-02-scopes.webp"), sr2, 1280, 720, 4.0, 1.06, 1.0, "right");
makePanZoomClip(path.join(PUBLIC_SPLICE, "apex-05-final.webp"), sr3, 1280, 720, 4.0, 1.0, 1.08, "left");
makePanZoomClip(path.join(PUBLIC_MEDIA, "chronos-macro-45.webp"), sr4, 1280, 720, 4.0, 1.07, 1.0, "right");
makePanZoomClip(path.join(PUBLIC_MEDIA, "forma-atelier-169.webp"), sr5, 1280, 720, 4.0, 1.0, 1.07, "left");
makePanZoomClip(path.join(PUBLIC_MEDIA, "vanguard-composite.webp"), sr6, 1280, 720, 4.0, 1.06, 1.0, "center");
concatVideos([sr1, sr2, sr3, sr4, sr5, sr6], path.join(PUBLIC_VIDEOS, "showreel-master.mp4"));

fs.rmSync(tmp, { recursive: true, force: true });
fs.rmSync(path.join(ROOT, "media-production", "tmp-concat.txt"), { force: true });
console.log("V2 Video-Editing Media Pipeline Completed Cleanly.");
