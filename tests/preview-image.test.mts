import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { paintArt } from "../src/lib/catalog-edit.ts";
import { paintPreviewArt, previewImageSrc } from "../src/lib/preview-image.ts";
import { artForTemplate } from "../src/lib/template-art.ts";
import { templates } from "../src/lib/templates.ts";

const root = path.resolve(import.meta.dirname, "..");

test("карточка берёт уменьшенное превью, страница образа оставляет оригинал", () => {
  assert.equal(previewImageSrc("/images/templates/svet-u-okna.webp"), "/images/previews/svet-u-okna.webp");
  assert.equal(
    previewImageSrc("/api/catalog-image?path=%2Fimages%2Ftemplates%2Fna-kryshe.webp&v=1"),
    "/api/catalog-image?path=%2Fimages%2Ftemplates%2Fna-kryshe.webp&v=1&preview=1",
  );

  const svet = templates.find((item) => item.slug === "svet-u-okna");
  assert.ok(svet);
  const original = paintArt(artForTemplate(svet), {});
  const preview = paintPreviewArt(artForTemplate(svet), {});
  assert.equal(original.main.image, "/images/templates/svet-u-okna.webp");
  assert.equal(preview.main.image, "/images/previews/svet-u-okna.webp");
});

test("у каждого шаблона есть превью меньше оригинала", () => {
  const sourceDir = path.join(root, "public/images/templates");
  const previewDir = path.join(root, "public/images/previews");
  const files = fs.readdirSync(sourceDir).filter((name) => name.endsWith(".webp"));
  assert.ok(files.length > 0);
  for (const name of files) {
    const original = fs.statSync(path.join(sourceDir, name)).size;
    const previewPath = path.join(previewDir, name);
    assert.equal(fs.existsSync(previewPath), true, name);
    const preview = fs.statSync(previewPath).size;
    assert.ok(preview > 0, name);
    assert.ok(preview < original, `${name}: ${preview} >= ${original}`);
  }
});
