import assert from "node:assert/strict";
import test from "node:test";

import {
  formatPayment,
  formatRegisteredAt,
  listModeratorUsers,
  moderatorUserHasSecrets,
  userPayments,
} from "../src/lib/moderator-users.ts";
import type { Job, User } from "../src/lib/store.ts";

function user(partial: Partial<User> & Pick<User, "id" | "email" | "createdAt">): User {
  return {
    tokens: 10,
    passwordHash: "scrypt:secret-hash",
    loginProof: "proof-secret",
    confirmLinkHash: "link-secret",
    confirmLinkUntil: "2026-12-20T00:00:00.000Z",
    ...partial,
  };
}

function job(partial: Partial<Job> & Pick<Job, "id" | "userId">): Job {
  return {
    sessionId: "s1",
    templateSlug: "svet-u-okna",
    templateTitle: "Свет у окна",
    mode: "paid_photo",
    status: "ready",
    tokensCharged: 10,
    watermark: false,
    editsUsed: 0,
    shots: [],
    sourceFiles: [],
    createdAt: "2026-12-01T00:00:00.000Z",
    ...partial,
  };
}

test("список пользователей отдаёт почту, дату, генерации и оплаты без секретов", () => {
  const rows = listModeratorUsers(
    [
      user({
        id: "u1",
        email: "anna@example.com",
        createdAt: "2026-12-02T10:00:00.000Z",
        stubPacks: ["start"],
      }),
      user({
        id: "u2",
        email: "boris@example.com",
        createdAt: "2026-12-03T10:00:00.000Z",
      }),
    ],
    [
      job({
        id: "j1",
        userId: "u1",
        shots: [
          { id: "a", templateShotId: "main", title: "Кадр", seed: 1, ready: true },
          { id: "b", templateShotId: "main", title: "Кадр", seed: 2, ready: false },
        ],
      }),
      job({
        id: "guest",
        userId: null,
        shots: [{ id: "g", templateShotId: "main", title: "Кадр", seed: 3, ready: true }],
      }),
    ],
    [{ templateSlug: "neon", jobId: "j2", shotId: "c", userId: "u1", email: "anna@example.com" }],
  );

  assert.deepEqual(
    rows.map((row) => row.email),
    ["boris@example.com", "anna@example.com"],
  );
  const anna = rows.find((row) => row.id === "u1");
  const boris = rows.find((row) => row.id === "u2");
  assert.equal(anna?.generations, 2);
  assert.equal(boris?.generations, 0);
  assert.deepEqual(anna?.payments, [{ id: "start", title: "Старт", priceRub: 499, tokens: 200 }]);
  assert.deepEqual(boris?.payments, []);
  for (const row of rows) {
    assert.equal(moderatorUserHasSecrets(row), false);
    const json = JSON.stringify(row);
    assert.equal(json.includes("passwordHash"), false);
    assert.equal(json.includes("scrypt:secret-hash"), false);
    assert.equal(json.includes("loginProof"), false);
    assert.equal(json.includes("proof-secret"), false);
    assert.equal(json.includes("confirmLinkHash"), false);
    assert.equal(json.includes("link-secret"), false);
  }
});

test("готовый кадр из задачи и из счётчика не считается дважды", () => {
  const rows = listModeratorUsers(
    [user({ id: "u1", email: "anna@example.com", createdAt: "2026-12-02T10:00:00.000Z" })],
    [
      job({
        id: "j1",
        userId: "u1",
        shots: [{ id: "a", templateShotId: "main", title: "Кадр", seed: 1, ready: true }],
      }),
    ],
    [{ templateSlug: "svet-u-okna", jobId: "j1", shotId: "a", userId: "u1", email: "anna@example.com" }],
  );
  assert.equal(rows[0]?.generations, 1);
});

test("оплаты показывают известные пакеты и не выдумывают цену чужому id", () => {
  assert.deepEqual(userPayments(["max", "start", "max"]), [
    { id: "max", title: "Максимум", priceRub: 990, tokens: 500 },
    { id: "start", title: "Старт", priceRub: 499, tokens: 200 },
  ]);
  assert.equal(formatPayment({ id: "start", title: "Старт", priceRub: 499, tokens: 200 }), "Старт · 499 ₽");
  assert.deepEqual(userPayments(["legacy"]), [{ id: "legacy", title: "legacy", priceRub: null, tokens: null }]);
  assert.equal(formatPayment({ id: "legacy", title: "legacy", priceRub: null, tokens: null }), "legacy");
});

test("время регистрации пишется по-русски с годом", () => {
  const text = formatRegisteredAt("2026-12-02T10:00:00.000Z");
  assert.match(text, /2026/);
  assert.match(text, /декабр/i);
  assert.equal(formatRegisteredAt("not-a-date"), "—");
});
