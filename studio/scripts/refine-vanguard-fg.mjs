import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const MASTERS_DIR = path.join(ROOT, "media-production", "masters");
const PUBLIC_MEDIA = path.join(ROOT, "public", "media");

const { data: pixels, info } = await sharp(path.join(MASTERS_DIR, "vanguard-optical-object.jpg"))
  .resize(1440, 810, { fit: "cover" })
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });

const w = info.width;
const h = info.height;

// Build binary lit mask
const lit = new Uint8Array(w * h);
for (let i = 0; i < w * h; i++) {
  const r = pixels[i * 4];
  const g = pixels[i * 4 + 1];
  const b = pixels[i * 4 + 2];
  if (r > 12 || g > 12 || b > 14) lit[i] = 255;
}

// Fast morphological closing via Gaussian blur in C++ to bridge dark matte anodized shadow notches cleanly
const { data: closedMask } = await sharp(lit, { raw: { width: w, height: h, channels: 1 } })
  .blur(14)
  .raw()
  .toBuffer({ resolveWithObject: true });

const barrier = new Uint8Array(w * h);
for (let i = 0; i < w * h; i++) {
  if (closedMask[i] > 18 || lit[i] > 0) barrier[i] = 1;
}

const visited = new Uint8Array(w * h);
const isOutside = new Uint8Array(w * h);
const queue = new Int32Array(w * h);
let head = 0;
let tail = 0;

for (let x = 0; x < w; x++) {
  const top = x;
  const bot = (h - 1) * w + x;
  if (!barrier[top] && !visited[top]) { visited[top] = 1; isOutside[top] = 1; queue[tail++] = top; }
  if (!barrier[bot] && !visited[bot]) { visited[bot] = 1; isOutside[bot] = 1; queue[tail++] = bot; }
}
for (let y = 0; y < h; y++) {
  const left = y * w;
  const right = y * w + (w - 1);
  if (!barrier[left] && !visited[left]) { visited[left] = 1; isOutside[left] = 1; queue[tail++] = left; }
  if (!barrier[right] && !visited[right]) { visited[right] = 1; isOutside[right] = 1; queue[tail++] = right; }
}

while (head < tail) {
  const idx = queue[head++];
  const x = idx % w;
  const y = (idx - x) / w;
  if (x > 0 && !visited[idx - 1] && !barrier[idx - 1]) { visited[idx - 1] = 1; isOutside[idx - 1] = 1; queue[tail++] = idx - 1; }
  if (x < w - 1 && !visited[idx + 1] && !barrier[idx + 1]) { visited[idx + 1] = 1; isOutside[idx + 1] = 1; queue[tail++] = idx + 1; }
  if (y > 0 && !visited[idx - w] && !barrier[idx - w]) { visited[idx - w] = 1; isOutside[idx - w] = 1; queue[tail++] = idx - w; }
  if (y < h - 1 && !visited[idx + w] && !barrier[idx + w]) { visited[idx + w] = 1; isOutside[idx + w] = 1; queue[tail++] = idx + w; }
}

// Trim remaining outer black padding strictly up to bright edge pixels
const finalBg = new Uint8Array(isOutside);
for (let step = 0; step < 16; step++) {
  const next = new Uint8Array(finalBg);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (finalBg[i] || lit[i] > 0) continue;
      if (finalBg[i - 1] || finalBg[i + 1] || finalBg[i - w] || finalBg[i + w]) {
        next[i] = 1;
      }
    }
  }
  finalBg.set(next);
}

for (let i = 0; i < w * h; i++) {
  pixels[i * 4 + 3] = finalBg[i] ? 0 : 255;
}

const fgBuf = await sharp(pixels, { raw: { width: w, height: h, channels: 4 } })
  .webp({ quality: 88, alphaQuality: 92 })
  .toBuffer();

fs.writeFileSync(path.join(PUBLIC_MEDIA, "vanguard-fg.webp"), fgBuf);

await sharp(path.join(MASTERS_DIR, "vanguard-bg-plate.jpg"))
  .resize(1280, 720, { fit: "cover" })
  .composite([
    {
      input: await sharp(fgBuf).resize(1280, 720).toBuffer(),
      blend: "over",
    },
  ])
  .webp({ quality: 85 })
  .toFile(path.join(PUBLIC_MEDIA, "vanguard-composite.webp"));

console.log("Closed & sealed vanguard-fg.webp bytes:", fgBuf.length);
