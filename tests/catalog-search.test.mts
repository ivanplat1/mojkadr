import assert from "node:assert/strict";
import { test } from "node:test";

import { catalogCardText, catalogResultBadge, lookPreviewBadge, matchesCatalogQuery } from "../src/lib/catalog-search.ts";
import { artForTemplate } from "../src/lib/template-art.ts";
import { templates } from "../src/lib/templates.ts";

const svet = templates.find((item) => item.slug === "svet-u-okna");
const shoot = templates.find((item) => item.kind === "photoshoot");
const familyPhotos = templates.filter((item) => item.audience === "family" && item.kind === "photo");
const familyShoots = templates.filter((item) => item.audience === "family" && item.kind === "photoshoot");

test("поиск карточки смотрит название, описание и подписи", () => {
  assert.ok(svet);
  assert.equal(matchesCatalogQuery(svet, "свет у окна"), true);
  assert.equal(matchesCatalogQuery(svet, "домашний портрет"), true);
  assert.equal(matchesCatalogQuery(svet, "для себя"), true);
  assert.equal(matchesCatalogQuery(svet, "одно фото"), true);
  assert.equal(matchesCatalogQuery(svet, "лес"), false);
  assert.match(catalogCardText(svet), /Свет у окна/);
});

test("поиск фотосессии не требует текста с другой карточки", () => {
  assert.ok(shoot);
  assert.equal(matchesCatalogQuery(shoot, shoot.title), true);
  assert.equal(matchesCatalogQuery(shoot, "от 3 фото"), true);
  assert.equal(matchesCatalogQuery(shoot, ""), true);
});

test("семейное одно фото на карточке и превью не показывает число загрузок", () => {
  assert.ok(familyPhotos.length > 0);
  const limits = new Set(familyPhotos.map((item) => `${item.input.min}-${item.input.max}`));
  assert.equal(limits.has("2-5"), true);
  assert.equal(limits.has("2-15"), true);
  assert.equal(limits.has("4-4"), true);

  for (const template of familyPhotos) {
    const art = artForTemplate(template);
    assert.equal(catalogResultBadge(template, art.badge), "1 фото", template.slug);
    assert.equal(lookPreviewBadge(template), "1 фото", template.slug);
    assert.match(catalogCardText(template), /1 фото/);
    assert.equal(catalogCardText(template).includes("2–4 фото"), false, template.slug);
    assert.equal(catalogCardText(template).includes("2-4 фото"), false, template.slug);
    assert.equal(/\d+\s*[–-]\s*\d+\s*фото/.test(catalogResultBadge(template, art.badge)), false, template.slug);
    assert.equal(template.shots.length, 1, template.slug);
  }

  const portrait = familyPhotos.find((item) => item.slug === "semeyny-portret");
  assert.ok(portrait);
  assert.equal(artForTemplate(portrait).badge, "1 фото");
  assert.equal(matchesCatalogQuery(portrait, "1 фото"), true);
  assert.equal(matchesCatalogQuery(portrait, "2–4 фото"), false);
});

test("семейная фотосессия на карточке и превью остаётся серией", () => {
  assert.ok(familyShoots.length > 0);
  for (const template of familyShoots) {
    assert.equal(catalogResultBadge(template, artForTemplate(template).badge), "от 3 фото в наборе", template.slug);
    assert.equal(lookPreviewBadge(template), "от 3 фото в одном образе", template.slug);
    assert.match(catalogCardText(template), /от 3 фото/);
  }
});
