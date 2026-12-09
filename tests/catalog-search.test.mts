import assert from "node:assert/strict";
import { test } from "node:test";

import { catalogCardText, matchesCatalogQuery } from "../src/lib/catalog-search.ts";
import { templates } from "../src/lib/templates.ts";

const svet = templates.find((item) => item.slug === "svet-u-okna");
const shoot = templates.find((item) => item.kind === "photoshoot");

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
  assert.equal(matchesCatalogQuery(shoot, "фото в наборе"), true);
  assert.equal(matchesCatalogQuery(shoot, ""), true);
});
