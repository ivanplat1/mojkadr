import assert from "node:assert/strict";
import { test } from "node:test";

import { shotPrompt } from "../src/lib/prompts.ts";
import {
  allowedResultUrl,
  readProviderConfig,
  rubFromUsd,
} from "../src/lib/provider-config.ts";
import { getTemplate } from "../src/lib/templates.ts";

test("без переменных включается Nano Banana, ключа нет", () => {
  const config = readProviderConfig({});
  assert.equal(config.provider, "fal");
  if (config.provider === "fal") {
    assert.equal(config.model, "nano-banana");
    assert.equal(config.hasKey, false);
  }
});

test("явный макет не зовёт модель", () => {
  assert.deepEqual(readProviderConfig({ IMAGE_PROVIDER: "mock" }), { provider: "mock" });
});

test("стартовые модели fal принимаются, Pro нет", () => {
  const first = readProviderConfig({ IMAGE_PROVIDER: "fal", FAL_KEY: "secret" });
  assert.equal(first.provider, "fal");
  if (first.provider === "fal") {
    assert.equal(first.model, "nano-banana");
    assert.equal(first.usdPerImage, 0.0398);
    assert.equal(first.hasKey, true);
  }

  const second = readProviderConfig({ IMAGE_PROVIDER: "fal", FAL_MODEL: "nano-banana-2" });
  assert.equal(second.provider, "fal");
  if (second.provider === "fal") {
    assert.equal(second.model, "nano-banana-2");
    assert.equal(second.hasKey, false);
  }

  const pro = readProviderConfig({ IMAGE_PROVIDER: "fal", FAL_MODEL: "nano-banana-pro" });
  assert.equal(pro.provider, "invalid");
});

test("себестоимость считается по курсу, а чужой адрес кадра отбрасывается", () => {
  assert.equal(rubFromUsd(0.08, 82.7937), 6.62);
  assert.equal(allowedResultUrl("https://v3.fal.media/files/a/shot.jpg"), true);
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
});
