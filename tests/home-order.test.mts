import assert from "node:assert/strict";
import { test } from "node:test";

import { HOME_TREND_SLUGS, homeTrendLooks, mixNewerLooksFirst } from "../src/lib/home-order.ts";
import { templates } from "../src/lib/templates.ts";

test("карусель трендов начинается с недавно добавленных образов", () => {
  const ordered = homeTrendLooks(templates);
  assert.ok(ordered.length >= 15);
  assert.deepEqual(
    ordered.slice(0, 5).map((item) => item.slug),
    HOME_TREND_SLUGS.slice(0, 5),
  );
  assert.ok(ordered.every((item) => item.trend));
  assert.equal(ordered[0]?.slug, "mokrye-volosy-studiynyy-byuti-portret");
  assert.equal(
    ordered.some((item) => item.slug === "u-kamina"),
    true,
  );
  assert.ok(ordered.findIndex((item) => item.slug === "u-kamina") > 4);
});

test("на главной новые образы смешиваются вперёд, а не только самые ранние", () => {
  const photos = templates.filter((item) => item.kind === "photo");
  const mixed = mixNewerLooksFirst(
    photos,
    templates.map((item) => item.slug),
  );
  assert.equal(mixed.length, photos.length);
  assert.equal(new Set(mixed.map((item) => item.slug)).size, photos.length);
  assert.equal(mixed[0]?.slug, "semya-v-ochkah");
  assert.notEqual(mixed[0]?.slug, "svet-u-okna");
  assert.ok(mixed.findIndex((item) => item.slug === "svet-u-okna") > 8);
});
