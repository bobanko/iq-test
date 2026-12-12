// Turn the generated brain avatars into the webp files the site uses.
//
//   node scripts/brains-to-webp.mjs [--force]
//
// 1. moves every *.png from images/brains/ (where new generations land) to images/brains/originals/
// 2. writes images/brains/<name>.webp for each original that has no webp yet, or an older one
//    (--force: all of them)
//
// Originals stay in git for later generations, but are kept off the hosting (firebase.json).
// The brain shows at up to 300 CSS px, so 900 px covers 3x screens. Quality 95 with
// the slowest, best encoder settings: ~4x smaller than the png, no visible difference.
//
// Needs sharp, not a dependency of this repo:
//   npm install --prefix <some dir> sharp
//   SHARP_DIR=<some dir> node scripts/brains-to-webp.mjs

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const SIZE_PX = 900;
const WEBP_OPTIONS = { quality: 95, alphaQuality: 100, effort: 6, smartSubsample: true };

const brainsDir = path.resolve(import.meta.dirname, "../images/brains");
const originalsDir = path.join(brainsDir, "originals");
const force = process.argv.includes("--force");

async function loadSharp() {
  try {
    return (await import("sharp")).default;
  } catch {
    if (!process.env.SHARP_DIR) {
      console.error("sharp not found: see the header of this script");
      process.exit(1);
    }
    return createRequire(path.join(path.resolve(process.env.SHARP_DIR), "noop.js"))("sharp");
  }
}

const sharp = await loadSharp();
fs.mkdirSync(originalsDir, { recursive: true });

for (const file of fs.readdirSync(brainsDir).filter((f) => f.endsWith(".png"))) {
  fs.renameSync(path.join(brainsDir, file), path.join(originalsDir, file));
  console.log(`moved ${file} to originals/`);
}

for (const file of fs.readdirSync(originalsDir).filter((f) => f.endsWith(".png"))) {
  const src = path.join(originalsDir, file);
  const out = path.join(brainsDir, file.replace(/\.png$/, ".webp"));
  if (!force && fs.existsSync(out) && fs.statSync(out).mtimeMs > fs.statSync(src).mtimeMs) continue;

  await sharp(src)
    .resize(SIZE_PX, SIZE_PX, { fit: "inside", withoutEnlargement: true })
    .webp(WEBP_OPTIONS)
    .toFile(out);

  const kb = (bytes) => `${Math.round(bytes / 1024)} KB`;
  console.log(`${file} ${kb(fs.statSync(src).size)} -> ${path.basename(out)} ${kb(fs.statSync(out).size)}`);
}
