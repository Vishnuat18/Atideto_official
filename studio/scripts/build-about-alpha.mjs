import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const OUT_MASTERS = path.join(ROOT, "media-production", "about");
const OUT_PUBLIC = path.join(ROOT, "public", "media", "about");
const OUT_QA = path.join(ROOT, "qa_screenshots", "about", "alpha-checks");

fs.mkdirSync(OUT_MASTERS, { recursive: true });
fs.mkdirSync(OUT_PUBLIC, { recursive: true });
fs.mkdirSync(OUT_QA, { recursive: true });

async function buildAlphaCheckStrip(masterPath, outName) {
  const thumbPng = await sharp(masterPath).resize({ width: 340 }).png().toBuffer();
  const tMeta = await sharp(thumbPng).metadata();
  const pad = 20;
  const cellW = tMeta.width + pad * 2;
  const cellH = tMeta.height + pad * 2;

  await sharp({
    create: { width: cellW * 3, height: cellH, channels: 4, background: { r: 7, g: 8, b: 11, alpha: 1 } },
  })
    .composite([
      { input: await sharp({ create: { width: cellW, height: cellH, channels: 4, background: { r: 7, g: 8, b: 11, alpha: 1 } } }).png().toBuffer(), left: 0, top: 0 },
      { input: await sharp({ create: { width: cellW, height: cellH, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } } }).png().toBuffer(), left: cellW, top: 0 },
      { input: await sharp({ create: { width: cellW, height: cellH, channels: 4, background: { r: 54, g: 83, b: 248, alpha: 1 } } }).png().toBuffer(), left: cellW * 2, top: 0 },
      { input: thumbPng, left: pad, top: pad },
      { input: thumbPng, left: cellW + pad, top: pad },
      { input: thumbPng, left: cellW * 2 + pad, top: pad },
    ])
    .png()
    .toFile(path.join(OUT_QA, `${outName}-alpha-check.png`));
}

/**
 * Flood-fills bright near-white exterior pixels (and sprocket holes in filmstrip bands)
 * to produce genuine RGBA transparency with anti-aliased fringe cleanup.
 */
async function extractWhiteToAlpha(srcPath, masterName, publicName, { maxWidth, punchWhiteHoles = false, whiteThreshold = 232 }) {
  const { data, info } = await sharp(srcPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const total = width * height;
  const buf = Buffer.from(data);

  const isBgLike = (idx) => {
    const o = idx * channels;
    const r = buf[o];
    const g = buf[o + 1];
    const b = buf[o + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    return minC >= whiteThreshold && maxC - minC <= 26;
  };

  const visited = new Uint8Array(total);
  const bgMask = new Uint8Array(total);
  const stack = [];

  const pushIfBg = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const idx = y * width + x;
    if (visited[idx]) return;
    if (isBgLike(idx)) {
      visited[idx] = 1;
      bgMask[idx] = 1;
      stack.push(idx);
    }
  };

  for (let x = 0; x < width; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    pushIfBg(0, y);
    pushIfBg(width - 1, y);
  }

  while (stack.length > 0) {
    const idx = stack.pop();
    const x = idx % width;
    const y = (idx - x) / width;
    pushIfBg(x - 1, y);
    pushIfBg(x + 1, y);
    pushIfBg(x, y - 1);
    pushIfBg(x, y + 1);
  }

  // First trim exterior border white so sprocket band detection is exact to the filmstrip height
  if (punchWhiteHoles) {
    let minY = height;
    let maxY = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (!bgMask[y * width + x]) {
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    const stripH = maxY - minY;
    const topBandEnd = minY + Math.round(stripH * 0.16);
    const botBandStart = maxY - Math.round(stripH * 0.16);
    for (let y = minY; y <= maxY; y++) {
      if (y > topBandEnd && y < botBandStart) continue;
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (!bgMask[idx] && isBgLike(idx)) {
          bgMask[idx] = 1;
        }
      }
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const o = idx * channels;
      if (bgMask[idx]) {
        buf[o + 3] = 0;
        continue;
      }
      const touchesBg =
        (x > 0 && bgMask[idx - 1]) ||
        (x < width - 1 && bgMask[idx + 1]) ||
        (y > 0 && bgMask[idx - width]) ||
        (y < height - 1 && bgMask[idx + width]);

      if (touchesBg) {
        const lum = (buf[o] + buf[o + 1] + buf[o + 2]) / 3;
        if (lum > 150) {
          buf[o + 3] = 0;
        } else if (lum > 80) {
          buf[o] = 24;
          buf[o + 1] = 27;
          buf[o + 2] = 34;
          buf[o + 3] = Math.round(buf[o + 3] * 0.55);
        }
      }
    }
  }

  const trimmedBuf = await sharp(buf, { raw: { width, height, channels } })
    .trim({ threshold: 10 })
    .extend({ top: 18, bottom: 18, left: 18, right: 18, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();

  const meta = await sharp(trimmedBuf).metadata();
  const targetW = Math.min(meta.width, maxWidth);
  const masterPath = path.join(OUT_MASTERS, masterName);
  const publicPath = path.join(OUT_PUBLIC, publicName);

  await sharp(trimmedBuf)
    .resize({ width: targetW, withoutEnlargement: true })
    .png({ compressionLevel: 9 })
    .toFile(masterPath);

  await sharp(masterPath)
    .webp({ quality: 86, alphaQuality: 92 })
    .toFile(publicPath);

  await buildAlphaCheckStrip(masterPath, path.parse(publicName).name);
  const outMeta = await sharp(publicPath).metadata();
  console.log(
    `${publicName}: ${outMeta.width}x${outMeta.height} alpha=${outMeta.hasAlpha} masterPNG=${fs.statSync(masterPath).size}B webp=${fs.statSync(publicPath).size}B`
  );
}

/**
 * Crafts the primary landscape hero film frame (100% native true alpha transparent exterior)
 * matching the exact slim matte graphite-black border (#181B22) & cobalt edge sheen of the
 * generated portrait lens frame — showcasing the authentic grading bay CC0 photograph.
 */
async function buildMainHeroFrame() {
  const innerW = 860;
  const innerH = 600;
  const border = 26;
  const outerW = innerW + border * 2;
  const outerH = innerH + border * 2;

  const photoBuf = await sharp(path.join(ROOT, "reference_assets", "cc0_rawpixel", "01-video-editing.jpg"))
    .resize(innerW, innerH, { fit: "cover", position: "left" })
    .modulate({ saturation: 0.72, brightness: 0.96 })
    .linear(1.08, -8)
    .toBuffer();

  // Matte graphite physical frame base + crisp subtle upper-left cobalt edge highlight SVG
  const frameSvg = Buffer.from(`
    <svg width="${outerW}" height="${outerH}" viewBox="0 0 ${outerW} ${outerH}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="rim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#3B4252" stop-opacity="0.95"/>
          <stop offset="45%" stop-color="#2EA8FF" stop-opacity="0.32"/>
          <stop offset="100%" stop-color="#11141A" stop-opacity="0.95"/>
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="${outerW}" height="${outerH}" fill="#171A21"/>
      <rect x="1" y="1" width="${outerW - 2}" height="${outerH - 2}" fill="none" stroke="url(#rim)" stroke-width="2"/>
      <rect x="${border - 1}" y="${border - 1}" width="${innerW + 2}" height="${innerH + 2}" fill="none" stroke="#0C0F14" stroke-width="2"/>
    </svg>
  `);

  const flatFrame = await sharp(frameSvg)
    .composite([{ input: photoBuf, left: border, top: border }])
    .png()
    .toBuffer();

  // Rotate cleanly by -3deg on a true alpha transparent canvas & trim
  const masterPath = path.join(OUT_MASTERS, "about-hero-frame-main.png");
  const publicPath = path.join(OUT_PUBLIC, "about-hero-frame-main.webp");

  const rotated = await sharp(flatFrame)
    .rotate(-3, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .trim({ threshold: 5 })
    .extend({ top: 14, bottom: 14, left: 14, right: 14, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png({ compressionLevel: 9 })
    .toFile(masterPath);

  await sharp(masterPath)
    .webp({ quality: 86, alphaQuality: 92 })
    .toFile(publicPath);

  await buildAlphaCheckStrip(masterPath, "about-hero-frame-main");
  const outMeta = await sharp(publicPath).metadata();
  console.log(
    `about-hero-frame-main.webp: ${outMeta.width}x${outMeta.height} alpha=${outMeta.hasAlpha} masterPNG=${rotated.size}B webp=${fs.statSync(publicPath).size}B`
  );
}

const configPath = path.join(ROOT, "scripts", "about-assets.config.json");
const assets = JSON.parse(fs.readFileSync(configPath, "utf8"));
for (const a of assets) {
  await extractWhiteToAlpha(a.src, a.masterName, a.publicName, a);
}
await buildMainHeroFrame();
