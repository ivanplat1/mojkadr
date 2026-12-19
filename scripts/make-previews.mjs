import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "sharp";

const PREVIEW_MAX_EDGE = 480;
const PREVIEW_WEBP_QUALITY = 72;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceDir = path.join(root, "public/images/templates");
const previewDir = path.join(root, "public/images/previews");

fs.mkdirSync(previewDir, { recursive: true });

const files = fs.readdirSync(sourceDir).filter((name) => name.endsWith(".webp")).sort();
let written = 0;

for (const name of files) {
  const input = path.join(sourceDir, name);
  const output = path.join(previewDir, name);
  const bytes = await sharp(input)
    .rotate()
    .resize({
      width: PREVIEW_MAX_EDGE,
      height: PREVIEW_MAX_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: PREVIEW_WEBP_QUALITY })
    .toBuffer();
  fs.writeFileSync(output, bytes);
  written += 1;
}

console.log(`wrote ${written} previews to public/images/previews`);
