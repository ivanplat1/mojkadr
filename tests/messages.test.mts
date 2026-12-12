import assert from "node:assert/strict";
import { test } from "node:test";

import { familyModelHold, resultLede } from "../src/lib/messages.ts";
import { templates } from "../src/lib/templates.ts";

const trial = {
  status: "ready" as const,
  mode: "trial_photo" as const,
  tokensCharged: 0,
  watermark: true,
};

test("гость на пробном кадре видит приглашение войти", () => {
  const text = resultLede({ ...trial, loggedIn: false });
  assert.match(text, /войти, чтобы скачать фото без водяного знака/);
});

test("после входа чистое пробное фото не просит войти снова", () => {
  const text = resultLede({ ...trial, loggedIn: true, watermark: false });
  assert.equal(text, "Пробный кадр готов. Водяной знак снят, фото можно скачать.");
  assert.doesNotMatch(text, /войти/);
});

test("семейный образ с детьми не уходит в модель без согласия родителя", () => {
  const family = templates.filter((template) => template.audience === "family");
  assert.ok(family.length > 0);
  for (const template of family) {
    assert.equal(
      familyModelHold(template.audience),
      "Семейные образы с детьми пока не отправляются в модель. Для них нужно отдельное согласие родителя.",
    );
  }
  assert.equal(familyModelHold("self"), null);
  assert.equal(familyModelHold("couple"), null);
});

test("после входа кадр со знаком не зовёт регистрироваться", () => {
  const text = resultLede({ ...trial, loggedIn: true, watermark: true });
  assert.equal(text, "Пробный кадр готов.");
  assert.doesNotMatch(text, /войти/);
});
