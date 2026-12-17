import assert from "node:assert/strict";
import test from "node:test";

import {
  createLookFingerprint,
  decideLookCreate,
  duplicateTitleMessage,
  findSimilarLooks,
  lookSimilarity,
  similarityPercent,
  titlesMatch,
  toLookRecord,
  type LookRecord,
} from "../src/lib/look-similarity.ts";
import { getTemplate, templates } from "../src/lib/templates.ts";

const svet = getTemplate("svet-u-okna");
assert.ok(svet);

function record(input: LookRecord): LookRecord {
  return input;
}

const catalog: LookRecord[] = templates.map((template) => toLookRecord(template, "catalog"));

const home: LookRecord = record({
  slug: "svet",
  title: "Свет у окна",
  summary: "Спокойный домашний портрет при дневном свете.",
  kind: "photo",
  audience: "self",
  gender: "female",
  shotCount: 1,
  source: "catalog",
});

test("число кадров вне 3–10 приводится к границам диапазона", () => {
  const low = createLookFingerprint({
    title: "Короткий сюжет",
    summary: "Описание для проверки нижней границы.",
    kind: "photoshoot",
    audience: "self",
    shotCount: 2,
  });
  const high = createLookFingerprint({
    title: "Короткий сюжет",
    summary: "Описание для проверки верхней границы.",
    kind: "photoshoot",
    audience: "self",
    shotCount: 12,
  });
  assert.equal(low.shotCount, 3);
  assert.equal(high.shotCount, 10);
});

test("одинаковое название совпадает без регистра, ё и лишних знаков", () => {
  assert.equal(titlesMatch("  СВЕТ   у окна. ", "Свет у окна"), true);
  assert.equal(titlesMatch("Ёлка", "елка"), true);
  assert.equal(titlesMatch("Свет", "Света"), false);
  assert.equal(titlesMatch("   ", "Свет"), false);
});

test("полное совпадение полей даёт 100%, кадры и пол снижают оценку", () => {
  const shoot = createLookFingerprint({
    title: "Одинаковое название сюжета",
    summary: "Одинаковое описание сюжета для проверки кадров.",
    kind: "photoshoot",
    audience: "self",
    gender: "female",
    shotCount: 4,
  });
  const same = { ...shoot, shotCount: 4 };
  assert.equal(similarityPercent(lookSimilarity(shoot, same)), 100);
  assert.ok(lookSimilarity(shoot, { ...same, shotCount: 8 }) < lookSimilarity(shoot, same));
  assert.ok(lookSimilarity(shoot, { ...same, gender: "male" }) < lookSimilarity(shoot, same));
  assert.ok(lookSimilarity(shoot, { ...same, audience: "couple", gender: undefined }) < lookSimilarity(shoot, same));
  assert.ok(lookSimilarity(shoot, { ...same, kind: "photo", shotCount: 1 }) < lookSimilarity(shoot, same));
});

test("точное название блокируется даже с другим текстом и подтверждением", () => {
  const draft = createLookFingerprint({
    title: "  СВЕТ   у окна! ",
    summary: "Совсем другой сюжет про ночной клуб и неон.",
    kind: "photoshoot",
    audience: "family",
    shotCount: 6,
  });
  const decision = decideLookCreate(draft, catalog, true);
  assert.equal(decision.ok, false);
  if (decision.ok) return;
  assert.equal(decision.code, "duplicate_title");
  assert.equal(decision.matches[0]?.slug, "svet-u-okna");
  assert.match(duplicateTitleMessage(decision.matches[0]?.title ?? ""), /Свет у окна/);
});

test("близкий образ выше 60% требует подтверждения и после него сохраняется", () => {
  const draft = createLookFingerprint({
    title: "Свет у окна дома",
    summary: home.summary,
    kind: "photo",
    audience: "self",
    gender: "female",
    shotCount: 1,
  });
  const blocked = decideLookCreate(draft, [home], false);
  assert.equal(blocked.ok, false);
  if (blocked.ok) return;
  assert.equal(blocked.code, "similar");
  assert.ok((blocked.matches[0]?.percent ?? 0) > 60);
  assert.equal(blocked.matches[0]?.exactTitle, false);
  assert.equal(decideLookCreate(draft, [home], true).ok, true);
});

test("тот же формат без похожего текста не доходит до 60%", () => {
  const draft = createLookFingerprint({
    title: "Марсианский рассвет",
    summary: "Красная пыль, скафандр и два солнца над кратером.",
    kind: "photo",
    audience: "self",
    gender: "female",
    shotCount: 1,
  });
  const hits = findSimilarLooks(draft, catalog);
  assert.deepEqual(
    hits.map((item) => `${item.slug}:${item.percent}`),
    [],
  );
  assert.equal(decideLookCreate(draft, [home], false).ok, true);
});

test("короткий черновик молчит, но точное короткое название всё равно видно", () => {
  const quiet = findSimilarLooks(
    createLookFingerprint({
      title: "Св",
      summary: "",
      kind: "photo",
      audience: "self",
      gender: "female",
      shotCount: 4,
    }),
    [home],
    { requireSubstance: true },
  );
  assert.equal(quiet.length, 0);

  const exact = findSimilarLooks(
    createLookFingerprint({
      title: "Ёж",
      summary: "",
      kind: "photo",
      audience: "self",
      gender: "female",
      shotCount: 1,
    }),
    [
      record({
        slug: "ezh",
        title: "еж",
        summary: "Маленький образ.",
        kind: "photo",
        audience: "self",
        gender: "male",
        shotCount: 1,
        source: "moderator",
      }),
    ],
    { requireSubstance: true },
  );
  assert.equal(exact[0]?.exactTitle, true);
  assert.equal(exact[0]?.source, "moderator");
});

test("образ модератора сравнивается так же, как каталог", () => {
  const custom = record({
    ...home,
    slug: "custom-svet",
    title: "Домашний свет",
    source: "moderator",
  });
  const draft = createLookFingerprint({
    title: "Домашний свет у окна",
    summary: custom.summary,
    kind: "photo",
    audience: "self",
    gender: "female",
    shotCount: 1,
  });
  const decision = decideLookCreate(draft, [custom], false);
  assert.equal(decision.ok, false);
  if (decision.ok) return;
  assert.equal(decision.code, "similar");
  assert.equal(decision.matches[0]?.source, "moderator");
});

test("живой каталог: близкое название к «Свет у окна» подсвечивается", () => {
  const original = catalog.find((item) => item.slug === "svet-u-okna");
  assert.ok(original);
  const draft = createLookFingerprint({
    title: "Свет у окна дома",
    summary: svet.summary,
    kind: "photo",
    audience: "self",
    gender: "female",
    shotCount: 1,
  });
  const hits = findSimilarLooks(draft, catalog);
  assert.equal(hits[0]?.slug, "svet-u-okna");
  assert.ok((hits[0]?.percent ?? 0) > 60);
});
