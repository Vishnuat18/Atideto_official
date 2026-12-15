import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import sharp from "sharp";
import ffmpegPath from "ffmpeg-static";

const ROOT = process.cwd();
const ARTIFACT_DIR =
  "C:\\Users\\KIRAN BALASO PATIL\\.gemini\\antigravity\\brain\\39c6002c-1061-46cb-b6a9-189cbb9b28c6";
const CC0_DIR = path.join(ROOT, "reference_assets", "cc0_rawpixel");
const PUBLIC_MEDIA = path.join(ROOT, "public", "media");
const PUBLIC_SPLICE = path.join(PUBLIC_MEDIA, "splice");
const PUBLIC_VIDEOS = path.join(PUBLIC_MEDIA, "videos");
const PUBLIC_CAPTIONS = path.join(PUBLIC_MEDIA, "captions");

// Remove unrelated product/subject images & splice folder (car, watch, coffee, pottery, extra audio dups)
for (const unusedImg of [
  "apex-coupe-169.webp",
  "chronos-macro-45.webp",
  "solis-reel-poster.webp",
  "forma-atelier-169.webp",
  "pulse-mic-169.webp",
  "pulse-studio-169.webp",
]) {
  fs.rmSync(path.join(PUBLIC_MEDIA, unusedImg), { force: true });
}
fs.rmSync(PUBLIC_SPLICE, { recursive: true, force: true });

// Remove old unrelated video & caption files
for (const oldPrefix of ["apex", "chronos", "solis", "forma", "pulse"]) {
  fs.rmSync(path.join(PUBLIC_VIDEOS, `${oldPrefix}-loop.mp4`), { force: true });
  fs.rmSync(path.join(PUBLIC_VIDEOS, `${oldPrefix}-master.mp4`), { force: true });
  fs.rmSync(path.join(PUBLIC_CAPTIONS, `${oldPrefix}.vtt`), { force: true });
}

fs.mkdirSync(PUBLIC_VIDEOS, { recursive: true });
fs.mkdirSync(PUBLIC_CAPTIONS, { recursive: true });

// Generate ONLY the 2 crisp new service-related image plates from existing verified sources:
// 1. Broadcast switcher console (CC0 Rawpixel 02-video-editing.jpg) -> editor-switcher-169.webp
const switcherSrc = path.join(CC0_DIR, "02-video-editing.jpg");
await sharp(switcherSrc)
  .resize(1280, 720, { fit: "cover", position: "centre" })
  .modulate({ saturation: 0.9, brightness: 0.9 })
  .linear(1.08, -6)
  .webp({ quality: 84 })
  .toFile(path.join(PUBLIC_MEDIA, "editor-switcher-169.webp"));

// 2. Walnut twin-mic podcast studio with cobalt accent (generated studio master) -> podcast-studio-169.webp
const podcastSrc = path.join(ARTIFACT_DIR, "monolith_studio_1797136367782.jpg");
await sharp(podcastSrc)
  .resize(1280, 720, { fit: "cover", position: "centre" })
  .webp({ quality: 84 })
  .toFile(path.join(PUBLIC_MEDIA, "podcast-studio-169.webp"));

// Also rebuild a fresh crisp 16:9 PNG intermediate helper & encode short muted faststart H.264 loops/masters
const TMP = path.join(ROOT, ".tmp-media-v3");
fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });

function encodeKenBurns(srcWebp, outPath, { duration = 6, width = 960, height = 540, zoomStart = 1.0, zoomEnd = 1.08, crf = 28 }) {
  const pngPath = path.join(TMP, `${path.basename(outPath)}.png`);
  return sharp(srcWebp)
    .resize(Math.round(width * 1.15), Math.round(height * 1.15), { fit: "cover" })
    .png()
    .toFile(pngPath)
    .then(() => {
      const frames = duration * 24;
      const zExpr = `${zoomStart}+(${zoomEnd}-${zoomStart})*on/${frames}`;
      const vf = `zoompan=z='${zExpr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=24,format=yuv420p`;
      execFileSync(
        ffmpegPath,
        [
          "-y",
          "-i",
          pngPath,
          "-vf",
          vf,
          "-t",
          String(duration),
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          String(crf),
          "-movflags",
          "+faststart",
          "-an",
          outPath,
        ],
        { stdio: "ignore" }
      );
    });
}

const STUDY_SPECS = [
  {
    id: "cinema-brand",
    image: path.join(PUBLIC_MEDIA, "editor-hero-desktop.webp"),
    caption: "WEBVTT\n\n00:00:00.000 --> 00:00:02.950\nAnamorphic prime opening frame.\n\n00:00:03.000 --> 00:00:06.000\nControlled pacing and Rec.709 rolloff.\n",
  },
  {
    id: "editing-bay",
    image: path.join(PUBLIC_MEDIA, "editor-beat-02-scopes.webp"),
    caption: "WEBVTT\n\n00:00:00.000 --> 00:00:02.950\nLong-form timeline assembly and scopes.\n\n00:00:03.000 --> 00:00:06.000\nPattern pacing and RGB parade balance.\n",
  },
  {
    id: "multi-format",
    image: path.join(PUBLIC_MEDIA, "editor-switcher-169.webp"),
    caption: "WEBVTT\n\n00:00:00.000 --> 00:00:02.950\nFast hook cuts built for feeds.\n\n00:00:03.000 --> 00:00:06.000\nMulti-ratio social ad export matrix.\n",
  },
  {
    id: "product-optic",
    image: path.join(PUBLIC_MEDIA, "lens-optic-169.webp"),
    caption: "WEBVTT\n\n00:00:00.000 --> 00:00:02.950\nCommercial optics specular detail.\n\n00:00:03.000 --> 00:00:06.000\nClean product focus and color finish.\n",
  },
  {
    id: "podcast-studio",
    image: path.join(PUBLIC_MEDIA, "podcast-studio-169.webp"),
    caption: "WEBVTT\n\n00:00:00.000 --> 00:00:02.950\nTwin-mic multi-cam studio episode.\n\n00:00:03.000 --> 00:00:06.000\nDialogue leveling and clip extraction.\n",
  },
];

for (const spec of STUDY_SPECS) {
  await encodeKenBurns(spec.image, path.join(PUBLIC_VIDEOS, `${spec.id}-loop.mp4`), {
    duration: 5,
    width: 854,
    height: 480,
    zoomStart: 1.0,
    zoomEnd: 1.07,
    crf: 29,
  });
  await encodeKenBurns(spec.image, path.join(PUBLIC_VIDEOS, `${spec.id}-master.mp4`), {
    duration: 6,
    width: 1280,
    height: 720,
    zoomStart: 1.0,
    zoomEnd: 1.1,
    crf: 25,
  });
  fs.writeFileSync(path.join(PUBLIC_CAPTIONS, `${spec.id}.vtt`), spec.caption, "utf8");
}

// Re-encode a fresh compact hero ambient loop matching Beat 01 (already exists) and a unified showreel master combining our 6 clean plates!
const concatTxt = path.join(TMP, "reel-concat.txt");
const reelClips = [...STUDY_SPECS.map((s) => `${s.id}-loop.mp4`), "prism-loop.mp4"]
  .map((file) => `file '${path.join(PUBLIC_VIDEOS, file).replace(/\\/g, "/")}'`)
  .join("\n");
fs.writeFileSync(concatTxt, reelClips, "utf8");

execFileSync(
  ffmpegPath,
  [
    "-y",
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    concatTxt,
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "27",
    "-vf",
    "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=24,format=yuv420p",
    "-movflags",
    "+faststart",
    "-an",
    path.join(PUBLIC_VIDEOS, "showreel-master.mp4"),
  ],
  { stdio: "ignore" }
);

fs.writeFileSync(
  path.join(PUBLIC_CAPTIONS, "showreel.vtt"),
  `WEBVTT

00:00:00.000 --> 00:00:04.950
01 · Cinema Optics — Brand Films

00:00:05.000 --> 00:00:09.950
02 · Color Bay — Long-Form Editing

00:00:10.000 --> 00:00:14.950
03 · Cut Console — Reels & Social Ads

00:00:15.000 --> 00:00:19.950
04 · Studio Glass — Product Ads

00:00:20.000 --> 00:00:24.950
05 · Podcast Room — Audio & Clips

00:00:25.000 --> 00:00:32.000
06 · Optical Prism — Motion & VFX
`,
  "utf8"
);

fs.rmSync(TMP, { recursive: true, force: true });

console.log("MEDIA V3 BUILD COMPLETE:");
console.log("Images:", fs.readdirSync(PUBLIC_MEDIA).filter((f) => f.endsWith(".webp") || f.endsWith(".jpg")));
console.log("Videos:", fs.readdirSync(PUBLIC_VIDEOS));
