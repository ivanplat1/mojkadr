import assert from "node:assert/strict";
import { test } from "node:test";

import { matchesCatalogQuery } from "../src/lib/catalog-search.ts";
import { artForTemplate } from "../src/lib/template-art.ts";
import {
  filterTemplates,
  getTemplate,
  isPublicTemplate,
  publicTemplates,
  selectTemplates,
  templates,
} from "../src/lib/templates.ts";

const hiddenSlug = "shest-obrazov";

test("скрытый образ остаётся в git-каталоге с кадрами и фото", () => {
  const look = getTemplate(hiddenSlug);
  assert.ok(look);
  assert.equal(look.title, "Шесть образов");
  assert.equal(look.hidden, true);
  assert.equal(isPublicTemplate(look), false);
  assert.equal(look.shots.length, 6);
  assert.ok(look.shots.every((shot) => shot.note.length > 0));
  const art = artForTemplate(look);
  assert.equal(art.frames?.length, 6);
  assert.ok(art.frames?.every((path) => path.includes("shest-obrazov")));
});

test("скрытый образ не попадает в публичный каталог, поиск и тренды", () => {
  assert.equal(templates.some((item) => item.slug === hiddenSlug), true);
  assert.equal(publicTemplates().some((item) => item.slug === hiddenSlug), false);
  assert.equal(publicTemplates().length, templates.length - 1);
  assert.equal(filterTemplates({}).some((item) => item.slug === hiddenSlug), false);
  assert.equal(filterTemplates({ kind: "photoshoot" }).some((item) => item.slug === hiddenSlug), false);
  assert.equal(filterTemplates({ trend: true }).some((item) => item.slug === hiddenSlug), false);
  assert.equal(selectTemplates(templates, { theme: "city" }).some((item) => item.slug === hiddenSlug), false);

  const look = getTemplate(hiddenSlug);
  assert.ok(look);
  const found = publicTemplates().filter((item) => matchesCatalogQuery(item, "шесть образов"));
  assert.equal(found.length, 0);
  assert.equal(matchesCatalogQuery(look, "шесть образов"), true);
});

test("остальные образы остаются в публичном каталоге", () => {
  const visible = publicTemplates();
  assert.ok(visible.some((item) => item.slug === "svet-u-okna"));
  assert.ok(visible.some((item) => item.slug === "novogodniy-les"));
  assert.ok(visible.every((item) => item.hidden !== true));
});
