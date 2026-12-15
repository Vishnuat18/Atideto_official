import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const MASTERS_DIR = path.join(ROOT, "media-production", "masters");
const PUBLIC_SPLICE = path.join(ROOT, "public", "media", "splice");
const PUBLIC_CAPTIONS = path.join(ROOT, "public", "media", "captions");

// 1. Pixel-exact aligned Raw Plate for A/B Split Wipe (same 88% crop as Stage 05 Final)
const airformMaster = path.join(MASTERS_DIR, "airform-master.jpg");
const meta = await sharp(airformMaster).metadata();
const cropW = Math.round(meta.width * 0.88);
const cropH = Math.round(meta.height * 0.88);
const cropLeft = Math.round((meta.width - cropW) / 2);
const cropTop = Math.round((meta.height - cropH) / 2);

await sharp(airformMaster)
  .extract({ left: cropLeft, top: cropTop, width: cropW, height: cropH })
  .resize(1280, 720, { fit: "cover" })
  .modulate({ saturation: 0.24, brightness: 1.04 })
  .linear(0.75, 22)
  .webp({ quality: 84 })
  .toFile(path.join(PUBLIC_SPLICE, "airform-01-raw-split.webp"));

// 2. Non-overlapping WebVTT captions (0.05s separation at cue cuts)
const VTT_TRACKS = {
  "showreel.vtt": `WEBVTT

00:00:00.000 --> 00:00:03.900
[00:00:00:00] Velodrome Study — Opening 85mm athlete focus cut.

00:00:04.000 --> 00:00:07.900
[00:00:12:16] Match cut to wide track turn at velocity.

00:00:08.000 --> 00:00:11.900
[00:00:24:08] Rear-quarter rim sprint cut.

00:00:12.000 --> 00:00:15.900
Airform Study — Tabletop product grading & optical push.

00:00:16.000 --> 00:00:19.900
Solis & After Light — 9:16 mobile hook & golden-hour narrative.

00:00:20.000 --> 00:00:24.000
Monolith & Vanguard — Multi-cam mix and optical compositing.
`,
  "velodrome.vtt": `WEBVTT

00:00:00.000 --> 00:00:04.400
Beat 01 — Tight 85mm facial profile before acceleration.

00:00:04.500 --> 00:00:09.400
Beat 02 — Wide banked velodrome pan matching horizontal momentum.

00:00:09.500 --> 00:00:14.000
Beat 03 — Rear stadium rim finish into closing lockup.
`,
  "airform.vtt": `WEBVTT

00:00:00.000 --> 00:00:02.900
Stage 01 — Flat ungraded camera log capture.

00:00:03.000 --> 00:00:05.900
Stage 02 — 12% center optical push and alignment.

00:00:06.000 --> 00:00:08.900
Stage 03 — Cobalt knit isolation and contrast grade.

00:00:09.000 --> 00:00:12.000
Stage 05 — Final calibrated broadcast commercial master.
`,
  "solis.vtt": `WEBVTT

00:00:00.000 --> 00:00:03.400
0.0s Hook — Peak cold-brew & ice impact frame.

00:00:03.500 --> 00:00:07.900
Safe-zone kinetic caption placement in lower shadow trough.

00:00:08.000 --> 00:00:12.000
Warm amber to slate contrast finish ready for 9:16 feeds.
`,
  "kaveri.vtt": `WEBVTT

00:00:00.000 --> 00:00:04.900
Wide natural-light heritage veranda framing.

00:00:05.000 --> 00:00:10.400
Warm ochre handloom highlight protection and gentle push-in.

00:00:10.500 --> 00:00:15.000
Quiet breath hold prior to J-cut sound transition.
`,
  "monolith.vtt": `WEBVTT

00:00:00.000 --> 00:00:04.400
Multi-cam studio A-angle establishing shot.

00:00:04.500 --> 00:00:08.400
Speaker clarity polish and gentle background room matching.

00:00:08.500 --> 00:00:12.000
Vertical social extract alignment ready for clip distribution.
`,
  "vanguard.vtt": `WEBVTT

00:00:00.000 --> 00:00:03.900
Background architectural soundstage plate with cobalt beam.

00:00:04.000 --> 00:00:07.900
Foreground lens ring and optical glass prism compositing.

00:00:08.000 --> 00:00:12.000
Synchronized Z-depth camera reveal.
`,
};

for (const [name, content] of Object.entries(VTT_TRACKS)) {
  fs.writeFileSync(path.join(PUBLIC_CAPTIONS, name), content, "utf8");
}

console.log("Aligned raw split plate & non-overlapping VTT tracks updated.");
