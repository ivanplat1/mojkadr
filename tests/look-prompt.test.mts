import assert from "node:assert/strict";
import test from "node:test";

import { SUMMARY_MAX, TITLE_MAX } from "../src/lib/catalog-edit.ts";
import { LOOK_FIELD_LABELS, LOOK_PROMPT_PLACEHOLDER, parseLookPrompt } from "../src/lib/look-prompt.ts";
import { audienceLabel, genderLabel, kindLabel } from "../src/lib/templates.ts";

test("пример с подписями заполняет все поля формы нового образа", () => {
  const parsed = parseLookPrompt(LOOK_PROMPT_PLACEHOLDER);
  assert.ok(!("error" in parsed));
  if ("error" in parsed) return;
  assert.equal(parsed.fields.title, "Зимний свет у окна");
  assert.equal(parsed.fields.summary, "Портрет в тёплом свете, спокойный вечер дома.");
  assert.equal(parsed.fields.kind, "photo");
  assert.equal(parsed.fields.audience, "self");
  assert.equal(parsed.fields.gender, "female");
  assert.equal(parsed.fields.shotCount, 6);
  assert.equal(parsed.fields.trend, false);
  assert.deepEqual(parsed.warnings, []);
});

test("подписи формата, аудитории и пола совпадают со словами в форме", () => {
  for (const [value, label] of Object.entries(kindLabel)) {
    const parsed = parseLookPrompt(`${LOOK_FIELD_LABELS.kind}: ${label}\n${LOOK_FIELD_LABELS.title}: Образ`);
    assert.ok(!("error" in parsed));
    if ("error" in parsed) return;
    assert.equal(parsed.fields.kind, value);
  }
  for (const [value, label] of Object.entries(audienceLabel)) {
    const parsed = parseLookPrompt(`${LOOK_FIELD_LABELS.audience}: ${label}\n${LOOK_FIELD_LABELS.title}: Образ`);
    assert.ok(!("error" in parsed));
    if ("error" in parsed) return;
    assert.equal(parsed.fields.audience, value);
  }
  for (const [value, label] of Object.entries(genderLabel)) {
    const parsed = parseLookPrompt(`${LOOK_FIELD_LABELS.gender}: ${label}\n${LOOK_FIELD_LABELS.title}: Образ`);
    assert.ok(!("error" in parsed));
    if ("error" in parsed) return;
    assert.equal(parsed.fields.gender, value);
  }
});

test("значение можно перенести на следующие строки, маркеры и жирный не мешают", () => {
  const parsed = parseLookPrompt(`
\`\`\`text
Вот блок:
- **${LOOK_FIELD_LABELS.title}**: Зимний
свет
## ${LOOK_FIELD_LABELS.summary}:
Портрет у окна.
Тёплый вечер.
${LOOK_FIELD_LABELS.kind}: Фотосессия из шести кадров
${LOOK_FIELD_LABELS.audience}: парные
${LOOK_FIELD_LABELS.shotCount}: 6 кадров
${LOOK_FIELD_LABELS.trend}: да
\`\`\`
`);
  assert.ok(!("error" in parsed));
  if ("error" in parsed) return;
  assert.equal(parsed.fields.title, "Зимний свет");
  assert.equal(parsed.fields.summary, "Портрет у окна. Тёплый вечер.");
  assert.equal(parsed.fields.kind, "photoshoot");
  assert.equal(parsed.fields.audience, "couple");
  assert.equal(parsed.fields.shotCount, 6);
  assert.equal(parsed.fields.trend, true);
  assert.equal(parsed.warnings.length, 1);
  assert.match(parsed.warnings[0] ?? "", /до первой подписи/);
});

test("число кадров фотосессии принимается от 3 до 10", () => {
  for (const count of [3, 6, 10]) {
    const parsed = parseLookPrompt(`${LOOK_FIELD_LABELS.shotCount}: ${count}`);
    assert.ok(!("error" in parsed));
    if ("error" in parsed) return;
    assert.equal(parsed.fields.shotCount, count);
  }
  for (const count of [2, 11]) {
    const parsed = parseLookPrompt(`${LOOK_FIELD_LABELS.title}: Образ\n${LOOK_FIELD_LABELS.shotCount}: ${count}`);
    assert.ok(!("error" in parsed));
    if ("error" in parsed) return;
    assert.equal(parsed.fields.shotCount, undefined);
    assert.match(parsed.warnings.join(" "), /от 3 до 10/);
  }
});

test("неизвестное значение не затирает остальные поля", () => {
  const parsed = parseLookPrompt(`
${LOOK_FIELD_LABELS.title}: Вечер
${LOOK_FIELD_LABELS.summary}: Короткий текст образа.
${LOOK_FIELD_LABELS.kind}: коллаж
${LOOK_FIELD_LABELS.shotCount}: 12
${LOOK_FIELD_LABELS.trend}: может быть
`);
  assert.ok(!("error" in parsed));
  if ("error" in parsed) return;
  assert.equal(parsed.fields.title, "Вечер");
  assert.equal(parsed.fields.summary, "Короткий текст образа.");
  assert.equal(parsed.fields.kind, undefined);
  assert.equal(parsed.fields.shotCount, undefined);
  assert.equal(parsed.fields.trend, undefined);
  assert.equal(parsed.warnings.length, 3);
});

test("последняя верная подпись побеждает, пустой промпт и проза без подписей — ошибка", () => {
  const parsed = parseLookPrompt(`${LOOK_FIELD_LABELS.trend}: да\n${LOOK_FIELD_LABELS.trend}: нет`);
  assert.ok(!("error" in parsed));
  if ("error" in parsed) return;
  assert.equal(parsed.fields.trend, false);

  const empty = parseLookPrompt("   ");
  assert.equal("error" in empty && empty.error, "Вставьте промпт.");

  const prose = parseLookPrompt("Сделай красивый портрет у окна, без подписей.");
  assert.equal("error" in prose, true);
  if (!("error" in prose)) return;
  assert.match(prose.error, /Название/);
  assert.match(prose.error, /Показать в трендах/);
});

test("слишком длинные название и описание обрезаются как в форме", () => {
  const title = "Я".repeat(TITLE_MAX + 25);
  const summary = "О".repeat(SUMMARY_MAX + 40);
  const parsed = parseLookPrompt(`${LOOK_FIELD_LABELS.title}: ${title}\n${LOOK_FIELD_LABELS.summary}: ${summary}`);
  assert.ok(!("error" in parsed));
  if ("error" in parsed) return;
  assert.equal(parsed.fields.title?.length, TITLE_MAX);
  assert.equal(parsed.fields.summary?.length, SUMMARY_MAX);
  assert.equal(parsed.warnings.length, 2);
});
