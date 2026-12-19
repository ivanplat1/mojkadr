import assert from "node:assert/strict";
import { test } from "node:test";

import { shotPrompt } from "../src/lib/prompts.ts";
import { parseRefinement } from "../src/lib/refinements.ts";
import { applySceneAge, displaySceneAge, visitorTemplate } from "../src/lib/scene-age.ts";
import { getTemplate, lookAsksAge, templates } from "../src/lib/templates.ts";

test("возраст для цифр на кадре — целое число из существующего поля", () => {
  assert.equal(parseRefinement("", false, "").age, undefined);
  const whole = parseRefinement("28", false, "");
  assert.ok(!("error" in whole) && whole.age === 28);
  assert.equal(parseRefinement("28.5", false, "").error?.includes("возраст"), true);
  assert.equal(parseRefinement("двадцать", false, "").error?.includes("возраст"), true);
});

test("возраст подставляется в промпт ровно как {AGE}, без числа цифр нет и фото не подставляется", () => {
  const look = getTemplate("hello-age");
  assert.ok(look?.sceneAge);
  const withAge = shotPrompt(look, look.shots[0], { age: 28, smooth: false });
  assert.match(withAge, /hello 28/);
  assert.match(withAge, /ровно 28/);
  assert.doesNotMatch(withAge, /\{AGE\}/);
  assert.doesNotMatch(withAge, /Сохрани лицо, возраст/);
  const without = shotPrompt(look, look.shots[0]);
  assert.doesNotMatch(without, /\{AGE\}/);
  assert.doesNotMatch(without, /\b28\b/);
  assert.match(without, /Не добавляй цифры возраста/);
  assert.doesNotMatch(without, /Сохрани лицо, возраст/);
  assert.equal(applySceneAge("Hello, {AGE}", undefined), "Hello");
  assert.equal(displaySceneAge("Hello, {AGE}"), "Hello, возраст");
  assert.equal(displaySceneAge("Hello, {AGE}", 28), "Hello, 28");
  const shown = visitorTemplate(look);
  assert.equal(shown.title, "Hello, возраст");
  assert.equal(shown.shots[0]?.title, "Hello, возраст");
  assert.equal(shown.shots[0]?.note, "Девушка в пудровом платье с тортом и свечой. На стене надпись «hello возраст».");
  assert.doesNotMatch(shown.shots[0]?.note ?? "", /\{AGE\}/);
  assert.equal(visitorTemplate(look, 28).title, "Hello, 28");
  assert.match(look.shots[0]?.note ?? "", /\{AGE\}/);
});

test("обязательный возраст нужен только образам с цифрами в сцене", () => {
  const needed = templates.filter((item) => item.sceneAge).map((item) => item.slug).sort();
  assert.deepEqual(needed, ["birthday-car-portrait", "dymovaya-nadpis", "hello-age", "moy-den-moy-prazdnik"]);
  const cake = getTemplate("den-rozhdeniya-v-chernom-barhate");
  assert.ok(cake);
  assert.equal(cake.sceneAge, undefined);
  assert.doesNotMatch(shotPrompt(cake, cake.shots[0]), /\{AGE\}|цифры возраста/);
  assert.match(shotPrompt(cake, cake.shots[0]), /Сохрани лицо, возраст/);
  const couple = getTemplate("prazdnichnyy-tost-vdvoem");
  assert.equal(couple?.audience, "couple");
  assert.equal(couple?.gender, undefined);
  assert.equal(couple?.input.min, 2);
  assert.equal(couple?.input.max, 2);
});

test("возраст спрашивается только у одиночного образа и не уходит в промпт пары или семьи", () => {
  assert.equal(lookAsksAge("self"), true);
  assert.equal(lookAsksAge("couple"), false);
  assert.equal(lookAsksAge("family"), false);
  const birthday = getTemplate("hello-age");
  assert.ok(birthday);
  assert.equal(lookAsksAge(birthday.audience), true);
  assert.equal(birthday.sceneAge, true);
  const female = getTemplate("svet-u-okna");
  assert.ok(female);
  assert.equal(lookAsksAge(female.audience), true);
  assert.equal(female.sceneAge, undefined);
  const couple = getTemplate("kadr-vdvoem");
  const family = getTemplate("vsya-semya-v-sbore");
  assert.ok(couple && family);
  assert.equal(lookAsksAge(couple.audience), false);
  assert.equal(lookAsksAge(family.audience), false);
  const couplePrompt = shotPrompt(couple, couple.shots[0], { age: 35, smooth: false, wish: "Мягкая улыбка" });
  const familyPrompt = shotPrompt(family, family.shots[0], { age: 35, smooth: false, wish: "Мягкая улыбка" });
  assert.doesNotMatch(couplePrompt, /35 лет|Взрослых изобрази/);
  assert.doesNotMatch(familyPrompt, /35 лет|Взрослых изобрази/);
  assert.match(couplePrompt, /их возраст/);
  assert.match(familyPrompt, /их возраст/);
  assert.match(couplePrompt, /Мягкая улыбка/);
  assert.match(familyPrompt, /Мягкая улыбка/);
});
