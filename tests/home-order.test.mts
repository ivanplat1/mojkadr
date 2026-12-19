import assert from "node:assert/strict";
import { test } from "node:test";

import { HOME_TREND_SLUGS, homeTrendLooks, mixNewerLooksFirst } from "../src/lib/home-order.ts";
import { publicTemplates, templates } from "../src/lib/templates.ts";

test("карусель трендов начинается с недавно добавленных образов", () => {
  const visible = publicTemplates();
  const ordered = homeTrendLooks(visible);
  const trendSlugs = visible.filter((item) => item.trend).map((item) => item.slug);
  assert.ok(ordered.length >= 15);
  assert.deepEqual(
    ordered.slice(0, 5).map((item) => item.slug),
    HOME_TREND_SLUGS.slice(0, 5),
  );
  assert.ok(ordered.every((item) => item.trend));
  assert.equal(ordered[0]?.slug, "novogodnyaya-shalost");
  assert.equal(
    ordered.some((item) => item.slug === "den-rozhdeniya-birthday-in-black"),
    true,
  );
  assert.equal(
    ordered.some((item) => item.slug === "u-kamina"),
    true,
  );
  assert.ok(ordered.findIndex((item) => item.slug === "u-kamina") > 4);
  assert.deepEqual(
    [...ordered.map((item) => item.slug)].sort(),
    [...trendSlugs].sort(),
  );
  assert.equal(
    ordered.some((item) => item.slug === "birthday-car-portrait" || item.slug === "shest-obrazov"),
    false,
  );
});

test("на главной новые образы смешиваются вперёд, а не только самые ранние", () => {
  const visible = publicTemplates();
  const photos = visible.filter((item) => item.kind === "photo");
  const mixed = mixNewerLooksFirst(
    photos,
    visible.map((item) => item.slug),
  );
  assert.equal(mixed.length, photos.length);
  assert.equal(new Set(mixed.map((item) => item.slug)).size, photos.length);
  assert.equal(mixed[0]?.slug, "potseluy-snezhinkam");
  assert.notEqual(mixed[0]?.slug, "svet-u-okna");
  assert.ok(mixed.findIndex((item) => item.slug === "svet-u-okna") > 8);
});
