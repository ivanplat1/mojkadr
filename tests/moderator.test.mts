import assert from "node:assert/strict";
import test from "node:test";

import {
  cleanPrompt,
  defaultExamplePrompt,
  isCandidateId,
  isTemplateImagePath,
  mergeTemplate,
  moderatorSameOrigin,
  paintArt,
  parseCreateTemplate,
  parseTemplateEdit,
  rollupGenerations,
  userStats,
} from "../src/lib/catalog-edit.ts";
import { filterModeratorLooks, sortModeratorLooks, type ModeratorLookItem } from "../src/lib/moderator-catalog.ts";
import { getTemplate, templates } from "../src/lib/templates.ts";
import { getTemplateArt } from "../src/lib/template-art.ts";

const base = getTemplate("svet-u-okna");
assert.ok(base);

test("правка названия и текста кадра заменяет только заданные поля", () => {
  const edit = parseTemplateEdit(base, {
    title: "  Свет   у стола ",
    summary: "Домашний кадр у стола.",
    shots: [{ id: base.shots[0]?.id, title: "У стола", note: "Мягкий свет, кадр по грудь." }],
  });
  assert.ok(!("error" in edit));
  if ("error" in edit) return;
  const merged = mergeTemplate(base, edit);
  assert.equal(merged.title, "Свет у стола");
  assert.equal(merged.summary, "Домашний кадр у стола.");
  assert.equal(merged.shots[0]?.title, "У стола");
  assert.equal(merged.shots[0]?.note, "Мягкий свет, кадр по грудь.");
  assert.equal(merged.slug, base.slug);
});

test("пустое название и чужой кадр не сохраняются", () => {
  assert.equal("error" in parseTemplateEdit(base, { title: " ", summary: "Текст", shots: base.shots }), true);
  const foreign = parseTemplateEdit(base, {
    title: "Название",
    summary: "Описание",
    shots: [{ id: "other", title: "Чужой", note: "Текст кадра достаточно длинный." }],
  });
  assert.equal("error" in foreign, true);
});

test("промпт примера ограничен, а адрес фото только из каталога", () => {
  const short = cleanPrompt("коротко");
  assert.equal(typeof short === "string" ? "" : short.error, "Промпт слишком короткий.");
  assert.equal(typeof cleanPrompt("Фотореалистичный кадр у окна, без текста."), "string");
  assert.equal(isTemplateImagePath("/images/templates/svet-u-okna.webp"), true);
  assert.equal(isTemplateImagePath("/images/templates/../store.json"), false);
  const prompt = defaultExamplePrompt(base, base.shots[0]);
  assert.match(prompt, /Свет у окна/);
  assert.ok(prompt.length <= 800);
});

test("заменённое фото получает отдельный адрес, исходное остаётся", () => {
  const art = paintArt(getTemplateArt("svet-u-okna"), { "/images/templates/svet-u-okna.webp": "2026-01-01T00:00:00.000Z" });
  assert.match(art.main.image, /^\/api\/catalog-image\?path=/);
  const untouched = paintArt(getTemplateArt("svet-u-okna"), {});
  assert.equal(untouched.main.image, "/images/templates/svet-u-okna.webp");
});

test("счётчик различает генерации, пользователей и гостей", () => {
  const rows = [
    { templateSlug: "svet-u-okna", jobId: "j1", shotId: "a", userId: "u1", email: "a@example.com" },
    { templateSlug: "svet-u-okna", jobId: "j1", shotId: "b", userId: "u1", email: "a@example.com" },
    { templateSlug: "svet-u-okna", jobId: "j2", shotId: "a", userId: null, email: null },
    { templateSlug: "neon", jobId: "j3", shotId: "a", userId: "u2", email: null },
  ];
  const stats = rollupGenerations(rows);
  const window = stats.get("svet-u-okna");
  assert.equal(window?.jobs, 2);
  assert.equal(window?.photos, 3);
  assert.equal(window?.users, 1);
  assert.equal(window?.guestPhotos, 1);
  const people = userStats(rows.filter((row) => row.templateSlug === "svet-u-okna"));
  assert.deepEqual(
    people.map((person) => person.label),
    ["a@example.com", "Гости"],
  );
});

test("вход модератора принимает только свой адрес", () => {
  const headers = new Headers({ origin: "https://evil.example" });
  assert.equal(moderatorSameOrigin({ headers }), true);
  assert.equal(moderatorSameOrigin({ headers: new Headers() }), false);
  assert.equal(moderatorSameOrigin({ headers: new Headers({ "sec-fetch-site": "same-origin" }) }), true);
  assert.equal(moderatorSameOrigin({ headers: new Headers({ "sec-fetch-site": "cross-site", host: "mojkadr.apps.grok.bot" }) }), false);
});

test("id варианта фото — только 32 hex-символа", () => {
  assert.equal(isCandidateId("a".repeat(32)), true);
  assert.equal(isCandidateId("0123456789abcdef0123456789abcdef"), true);
  assert.equal(isCandidateId("short"), false);
  assert.equal(isCandidateId("../images/templates/x.webp"), false);
});

test("в модераторе есть и фото, и фотосессии", () => {
  assert.ok(templates.some((item) => item.kind === "photo"));
  assert.ok(templates.some((item) => item.kind === "photoshoot"));
  assert.equal(templates.length, templates.filter((item) => item.kind === "photo" || item.kind === "photoshoot").length);
});

test("фильтр и сортировка модератора отличают фотосессии и генерации", () => {
  const rows: ModeratorLookItem[] = [
    {
      slug: "a",
      title: "A",
      kind: "photo",
      audience: "self",
      trend: false,
      shotCount: 1,
      catalogIndex: 0,
      jobs: 1,
      users: 1,
      photos: 1,
      addedAt: "2026-01-01T00:00:00.000Z",
      changedAt: "2026-01-02T00:00:00.000Z",
    },
    {
      slug: "b",
      title: "B",
      kind: "photoshoot",
      audience: "self",
      trend: true,
      shotCount: 6,
      catalogIndex: 1,
      jobs: 5,
      users: 3,
      photos: 12,
      addedAt: "2026-02-01T00:00:00.000Z",
      changedAt: "2026-02-03T00:00:00.000Z",
    },
  ];
  assert.equal(filterModeratorLooks(rows, { kind: "photoshoot" }).map((item) => item.slug).join(), "b");
  assert.equal(sortModeratorLooks(rows, "jobs").map((item) => item.slug).join(), "b,a");
  assert.equal(sortModeratorLooks(rows, "users").map((item) => item.slug).join(), "b,a");
  assert.equal(sortModeratorLooks(rows, "added").map((item) => item.slug).join(), "b,a");
  assert.equal(sortModeratorLooks(rows, "changed").map((item) => item.slug).join(), "b,a");
});

test("форма нового образа принимает фотосессию от 3 до 10 кадров", () => {
  const body = {
    title: "Зимний свет",
    summary: "Портрет у окна в тёплом свете.",
    kind: "photoshoot",
    audience: "self",
    gender: "female",
    trend: false,
  };
  const three = parseCreateTemplate({ ...body, shotCount: 3 });
  assert.equal("error" in three, false);
  if (!("error" in three)) assert.equal(three.shotCount, 3);
  const ten = parseCreateTemplate({ ...body, shotCount: 10 });
  assert.equal("error" in ten, false);
  if (!("error" in ten)) assert.equal(ten.shotCount, 10);
  const low = parseCreateTemplate({ ...body, shotCount: 2 });
  const high = parseCreateTemplate({ ...body, shotCount: 11 });
  assert.equal("error" in low, true);
  assert.equal("error" in high, true);
  if ("error" in low) assert.match(low.error, /от 3 до 10/);
  if ("error" in high) assert.match(high.error, /от 3 до 10/);
});
