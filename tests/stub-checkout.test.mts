import assert from "node:assert/strict";
import test from "node:test";

import { creditStubPack, passwordsMatch, readStubCheckoutPassword } from "../src/lib/stub-checkout.ts";

test("пароль заглушки сравнивается без утечки длины в ответ", () => {
  assert.equal(passwordsMatch("right-password", "right-password"), true);
  assert.equal(passwordsMatch("wrong-password", "right-password"), false);
  assert.equal(passwordsMatch("", "right-password"), false);
  assert.equal(passwordsMatch("right-password", ""), false);
});

test("пароль заглушки читается заново и без обёртки", () => {
  assert.equal(readStubCheckoutPassword({ STUB_CHECKOUT_PASSWORD: "  \"fresh-pass\"\n" }), "fresh-pass");
  assert.equal(readStubCheckoutPassword({}), "");
  assert.equal(passwordsMatch("fresh-pass", readStubCheckoutPassword({ STUB_CHECKOUT_PASSWORD: "'fresh-pass'\r\n" })), true);
});

test("пакет заглушки начисляется один раз на аккаунт и один раз на сервис", () => {
  const grants: string[] = [];
  const user = { tokens: 50, stubPacks: [] as string[], stubPackAt: {} as Record<string, string> };
  const first = creditStubPack(user, { id: "start", title: "Старт", tokens: 200 }, grants);
  assert.equal(first.status, 200);
  assert.equal(user.tokens, 250);
  const second = creditStubPack(user, { id: "start", title: "Старт", tokens: 200 }, grants);
  assert.equal(second.status, 409);
  assert.equal(user.tokens, 250);
  const otherAccount = { tokens: 0, stubPacks: [] as string[] };
  const blocked = creditStubPack(otherAccount, { id: "start", title: "Старт", tokens: 200 }, grants);
  assert.equal(blocked.status, 403);
  assert.equal(otherAccount.tokens, 0);
  const other = creditStubPack(user, { id: "max", title: "Максимум", tokens: 500 }, grants, "2026-12-04T08:00:00.000Z");
  assert.equal(other.status, 200);
  assert.equal(user.tokens, 750);
  assert.equal(user.stubPackAt?.start !== undefined, true);
  assert.equal(user.stubPackAt?.max, "2026-12-04T08:00:00.000Z");
});
