import assert from "node:assert/strict";
import { test } from "node:test";

import { resultLede } from "../src/lib/messages.ts";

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

test("после входа кадр со знаком не зовёт регистрироваться", () => {
  const text = resultLede({ ...trial, loggedIn: true, watermark: true });
  assert.equal(text, "Пробный кадр готов.");
  assert.doesNotMatch(text, /войти/);
});
