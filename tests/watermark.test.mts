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

test("первый пробный кадр несёт редкую и более прозрачную сетку", () => {
  const sparse = buildPreviewSvg({ ...frame, watermark: true, sparseWatermark: true });
  assert.match(sparse, new RegExp(`fill-opacity="${FIRST_TRIAL_WATERMARK.opacity}"`));
  assert.match(sparse, new RegExp(`width="${FIRST_TRIAL_WATERMARK.tileWidth}"`));
  assert.match(sparse, new RegExp(`height="${FIRST_TRIAL_WATERMARK.tileHeight}"`));
  const areaRatio =
    (FIRST_TRIAL_WATERMARK.tileWidth * FIRST_TRIAL_WATERMARK.tileHeight) /
    (WATERMARK_STYLE.tileWidth * WATERMARK_STYLE.tileHeight);
  assert.ok(areaRatio > 2.9 && areaRatio < 3.1);
  assert.ok(FIRST_TRIAL_WATERMARK.opacity < WATERMARK_STYLE.opacity / 2);
});

test("галерея повторяет знак втрое реже обычной сетки", () => {
  const areaRatio =
    (GALLERY_WATERMARK.tileWidth * GALLERY_WATERMARK.tileHeight) /
    (WATERMARK_STYLE.tileWidth * WATERMARK_STYLE.tileHeight);
  assert.ok(areaRatio > 2.9 && areaRatio < 3.1);
  assert.equal(GALLERY_WATERMARK.opacity, WATERMARK_STYLE.opacity);
});

test("повторный пробный кадр и обычный знак остаются плотными", () => {
  const regular = buildPreviewSvg({ ...frame, watermark: true });
  assert.match(regular, new RegExp(`fill-opacity="${WATERMARK_STYLE.opacity}"`));
  assert.match(regular, new RegExp(`width="${WATERMARK_STYLE.tileWidth}"`));
  assert.doesNotMatch(regular, new RegExp(`width="${FIRST_TRIAL_WATERMARK.tileWidth}"`));
});
