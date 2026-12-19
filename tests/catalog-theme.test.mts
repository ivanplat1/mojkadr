import assert from "node:assert/strict";
import { test } from "node:test";

import { matchesCatalogQuery } from "../src/lib/catalog-search.ts";
import { filterTemplates, publicTemplates, THEMES, templates, themeLabel, themeOf } from "../src/lib/templates.ts";

test("у каждого образа каталога есть тематика", () => {
  assert.equal(templates.length, 104);
  for (const template of templates) {
    assert.ok(template.theme, template.slug);
    assert.ok(THEMES.includes(template.theme));
    assert.equal(themeOf(template), template.theme);
  }
  for (const theme of THEMES) {
    const list = filterTemplates({ theme });
    assert.ok(list.length > 0, theme);
    assert.ok(list.every((template) => template.theme === theme));
    assert.ok(themeLabel[theme].length > 0);
  }
});

test("фильтр по тематике сужает каталог и сочетается с другими фильтрами", () => {
  const sea = filterTemplates({ theme: "sea" });
  assert.deepEqual(
    sea.map((item) => item.slug).sort(),
    ["moroznyy-zakat", "zakat-u-morya"],
  );
  const cityMen = filterTemplates({ theme: "city", gender: "male" });
  assert.ok(cityMen.length > 0);
  assert.ok(cityMen.every((item) => item.theme === "city" && item.gender === "male"));
  assert.equal(
    cityMen.some((item) => item.slug === "vecher-v-gorode"),
    false,
  );
  const empty = filterTemplates({ theme: "sea", gender: "male" });
  assert.equal(empty.length, 0);
  const unknown = filterTemplates({ theme: "unknown" });
  assert.equal(unknown.length, publicTemplates().length);
});

test("поиск карточки находит подпись тематики", () => {
  const sea = templates.find((item) => item.slug === "zakat-u-morya");
  assert.ok(sea);
  assert.equal(matchesCatalogQuery(sea, "море"), true);
  assert.equal(matchesCatalogQuery(sea, "праздник"), false);
});
