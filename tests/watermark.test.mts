import assert from "node:assert/strict";
import { test } from "node:test";

import { buildPreviewSvg } from "../src/lib/preview.ts";
import { FIRST_TRIAL_WATERMARK, GALLERY_WATERMARK, WATERMARK_STYLE } from "../src/lib/watermark.ts";

const frame = {
  title: "Свет у окна",
  shotTitle: "Портрет",
  seed: 3,
  version: 0,
};

const DENSE_TILE = { tileWidth: 390, tileHeight: 210 };

test("водяной знак везде один: редкая светлая сетка", () => {
  assert.equal(FIRST_TRIAL_WATERMARK.opacity, WATERMARK_STYLE.opacity);
  assert.equal(FIRST_TRIAL_WATERMARK.tileWidth, WATERMARK_STYLE.tileWidth);
  assert.equal(FIRST_TRIAL_WATERMARK.tileHeight, WATERMARK_STYLE.tileHeight);
  assert.equal(GALLERY_WATERMARK.opacity, WATERMARK_STYLE.opacity);
  assert.equal(GALLERY_WATERMARK.tileWidth, WATERMARK_STYLE.tileWidth);
  assert.equal(GALLERY_WATERMARK.tileHeight, WATERMARK_STYLE.tileHeight);
  assert.equal(WATERMARK_STYLE.opacity, 0.2);

  const areaRatio =
    (WATERMARK_STYLE.tileWidth * WATERMARK_STYLE.tileHeight) / (DENSE_TILE.tileWidth * DENSE_TILE.tileHeight);
  assert.ok(areaRatio > 2.9 && areaRatio < 3.1);

  const marked = buildPreviewSvg({ ...frame, watermark: true });
  assert.match(marked, new RegExp(`fill-opacity="${WATERMARK_STYLE.opacity}"`));
  assert.match(marked, new RegExp(`width="${WATERMARK_STYLE.tileWidth}"`));
  assert.match(marked, new RegExp(`height="${WATERMARK_STYLE.tileHeight}"`));
});

test("кадр без знака не рисует сетку", () => {
  const clean = buildPreviewSvg({ ...frame, watermark: false });
  assert.doesNotMatch(clean, /fill-opacity="0\.2"/);
  assert.doesNotMatch(clean, /<pattern /);
});
