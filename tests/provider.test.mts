import assert from "node:assert/strict";
import { test } from "node:test";

import { shotPrompt } from "../src/lib/prompts.ts";
import { parseRefinement, refinementForJob, splitAgeInput, withoutVisitorAge } from "../src/lib/refinements.ts";
import {
  allowedQueueUrl,
  allowedResultUrl,
  queueUrlsFor,
  readProviderConfig,
  rubFromUsd,
} from "../src/lib/provider-config.ts";
import { getTemplate } from "../src/lib/templates.ts";

test("без переменных включается Nano Banana 2, ключа нет", () => {
  const config = readProviderConfig({});
  assert.equal(config.provider, "fal");
  if (config.provider === "fal") {
    assert.equal(config.model, "nano-banana-2");
    assert.equal(config.usdPerImage, 0.08);
    assert.equal(config.hasKey, false);
  }
});

test("явный макет не зовёт модель", () => {
  assert.deepEqual(readProviderConfig({ IMAGE_PROVIDER: "mock" }), { provider: "mock" });
});

test("стартовые модели fal принимаются, Pro включается отдельно", () => {
  const first = readProviderConfig({ IMAGE_PROVIDER: "fal", FAL_KEY: "secret" });
  assert.equal(first.provider, "fal");
  if (first.provider === "fal") {
    assert.equal(first.model, "nano-banana-2");
    assert.equal(first.usdPerImage, 0.08);
    assert.equal(first.hasKey, true);
  }

  const earlier = readProviderConfig({ IMAGE_PROVIDER: "fal", FAL_MODEL: "nano-banana" });
  assert.equal(earlier.provider, "fal");
  if (earlier.provider === "fal") {
    assert.equal(earlier.model, "nano-banana");
    assert.equal(earlier.usdPerImage, 0.0398);
    assert.equal(earlier.hasKey, false);
  }

  const pro = readProviderConfig({ IMAGE_PROVIDER: "fal", FAL_MODEL: "nano-banana-pro" });
  assert.equal(pro.provider, "fal");
  if (pro.provider === "fal") {
    assert.equal(pro.model, "nano-banana-pro");
    assert.equal(pro.usdPerImage, 0.15);
  }
});

test("адрес очереди принимается только на queue.fal.run для этой модели", () => {
  const endpoint = "fal-ai/nano-banana/edit";
  const id = "76e98bc8-48d2-4c0b-87e6-8b6d0e0e0e0e";
  const built = queueUrlsFor(endpoint, id);
  assert.ok(built);
  assert.equal(built.statusUrl, `https://queue.fal.run/fal-ai/nano-banana/requests/${id}/status`);
  assert.equal(built.responseUrl, `https://queue.fal.run/fal-ai/nano-banana/requests/${id}`);
  assert.equal(allowedQueueUrl(built.statusUrl, endpoint), true);
  assert.equal(allowedQueueUrl(built.responseUrl, endpoint), true);
  assert.equal(allowedQueueUrl(`https://queue.fal.run/${endpoint}/requests/${id}/status`, endpoint), false);
  assert.equal(allowedQueueUrl(`https://fal.ai/${endpoint}/requests/${id}/status`, endpoint), false);
  assert.equal(allowedQueueUrl(`https://queue.fal.run/fal-ai/other/requests/${id}/status`, endpoint), false);
  assert.equal(allowedQueueUrl("https://queue.fal.run.evil.com/fal-ai/nano-banana/edit/requests/abcdefgh/status", endpoint), false);
  assert.equal(allowedQueueUrl(`http://queue.fal.run/${endpoint}/requests/${id}/status`, endpoint), false);
  assert.equal(queueUrlsFor(endpoint, "../admin"), null);
});

test("себестоимость считается по курсу, а чужой адрес кадра отбрасывается", () => {
  assert.equal(rubFromUsd(0.08, 82.7937), 6.62);
  assert.equal(allowedResultUrl("https://v3.fal.media/files/a/shot.jpg"), true);
  assert.equal(
    allowedResultUrl("https://storage.googleapis.com/falserverless/example_outputs/nano-banana-multi-edit-output.png"),
    true,
  );
  assert.equal(allowedResultUrl("https://storage.googleapis.com/other-bucket/shot.jpg"), false);
  assert.equal(allowedResultUrl("https://example.com/shot.jpg"), false);
  assert.equal(allowedResultUrl("http://v3.fal.media/files/a/shot.jpg"), false);
});

test("промпт держит лицо и текст образа", () => {
  const template = getTemplate("svet-u-okna");
  assert.ok(template);
  const prompt = shotPrompt(template, template.shots[0]);
  assert.match(prompt, /Не подменяй его другим человеком/);
  assert.match(prompt, /Свет у окна/);
  assert.match(prompt, /Мягкий дневной свет/);
  const couple = getTemplate("kadr-vdvoem");
  assert.ok(couple);
  const together = shotPrompt(couple, couple.shots[0]);
  assert.match(together, /оба/);
  assert.match(together, /двум загруженным фото/);
  assert.doesNotMatch(together, /лишних людей/);
  const family = getTemplate("semeynyy-portret-v-chernom");
  assert.ok(family);
  const group = shotPrompt(family, family.shots[0]);
  assert.match(group, /всем загруженным фото/);
  assert.match(group, /ровно загруженных людей/);
  assert.match(group, /каждое лицо полностью видно/);
  assert.match(group, /Питомец появляется только/);
  assert.doesNotMatch(shotPrompt(couple, couple.shots[0], { age: 40, smooth: false }), /40 лет|Взрослых изобрази/);
  assert.doesNotMatch(shotPrompt(family, family.shots[0], { age: 40, smooth: false }), /40 лет|Взрослых изобрази/);
  assert.deepEqual(withoutVisitorAge({ age: 40, smooth: false, wish: "Без очков" }), { smooth: false, wish: "Без очков" });
  const refined = shotPrompt(template, template.shots[0], {
    age: 35,
    smooth: true,
    wish: "Мягкая улыбка",
  });
  assert.match(refined, /35 лет/);
  assert.match(refined, /морщины/);
  assert.match(refined, /Мягкая улыбка/);
  assert.match(refined, /моложе 18/);
  assert.match(refined, /Выполни пожелание/);
  assert.doesNotMatch(refined, /Сохрани лицо, возраст/);
  const styled = shotPrompt(template, template.shots[0], {
    age: 20,
    smooth: false,
    wish: "волосы в пучок, серьги кольцами",
  });
  assert.match(styled, /волосы в пучок/);
  assert.match(styled, /серьги кольцами/);
  assert.match(styled, /20 лет/);
  assert.match(shotPrompt(template, template.shots[0], { smooth: false }), /Не подменяй его другим человеком/);
  assert.match(shotPrompt(template, template.shots[0], { smooth: false }), /Сохрани лицо, возраст/);
  assert.doesNotMatch(shotPrompt(template, template.shots[0], { smooth: false }), /морщины|моложе|Пожелание/);
});

test("пожелание короче 120 символов, пустое не сохраняется", () => {
  const empty = parseRefinement("", false, "  ");
  assert.ok(!("error" in empty));
  assert.equal(refinementForJob(empty), undefined);
  const tooLong = parseRefinement("", false, "а".repeat(121));
  assert.ok("error" in tooLong);
  const cleaned = parseRefinement("35", true, "  мягкая\nулыбка  ");
  assert.ok(!("error" in cleaned));
  if ("error" in cleaned) return;
  assert.equal(cleaned.wish, "мягкая улыбка");
  assert.equal(cleaned.age, 35);
  assert.equal(parseRefinement("17", false, "").error?.includes("возраст"), true);
  assert.equal(parseRefinement("101", false, "").error?.includes("возраст"), true);
  assert.equal(parseRefinement("018", false, "").error, undefined);
  const adult = parseRefinement("100", false, "");
  assert.ok(!("error" in adult) && adult.age === 100);
  assert.deepEqual(splitAgeInput("20 лет, волосы в пучок, серьги кольцами"), {
    age: "20",
    extra: "волосы в пучок, серьги кольцами",
  });
  assert.deepEqual(splitAgeInput("20"), { age: "20", extra: "" });
  const wrinkles = parseRefinement("", false, "Убрать морщины");
  assert.ok(!("error" in wrinkles) && wrinkles.smooth === true);
  assert.match(shotPrompt(getTemplate("svet-u-okna")!, getTemplate("svet-u-okna")!.shots[0], wrinkles), /морщины/);
});
