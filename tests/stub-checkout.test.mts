import assert from "node:assert/strict";
import test from "node:test";

import { creditStubPack, passwordsMatch } from "../src/lib/stub-checkout.ts";

test("пароль заглушки сравнивается без утечки длины в ответ", () => {
  assert.equal(passwordsMatch("right-password", "right-password"), true);
  assert.equal(passwordsMatch("wrong-password", "right-password"), false);
  assert.equal(passwordsMatch("", "right-password"), false);
  assert.equal(passwordsMatch("right-password", ""), false);
});

test("пакет заглушки начисляется один раз", () => {
  const user = { tokens: 50, stubPacks: [] as string[] };
  const first = creditStubPack(user, { id: "start", title: "Старт", tokens: 200 });
  assert.equal(first.status, 200);
  assert.equal(user.tokens, 250);
  const second = creditStubPack(user, { id: "start", title: "Старт", tokens: 200 });
  assert.equal(second.status, 409);
  assert.equal(user.tokens, 250);
  const other = creditStubPack(user, { id: "max", title: "Максимум", tokens: 500 });
  assert.equal(other.status, 200);
  assert.equal(user.tokens, 750);
});
