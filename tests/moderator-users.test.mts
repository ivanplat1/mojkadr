import assert from "node:assert/strict";
import test from "node:test";

import {
  defaultUserSortDir,
  filterModeratorUsers,
  formatPaidAt,
  formatPayment,
  formatRegisteredAt,
  formatSpendTokens,
  listModeratorUsers,
  moderatorUserHasSecrets,
  sortModeratorUsers,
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
  assert.equal(anna?.blocked, false);
  assert.equal(boris?.generations, 0);
  assert.equal(boris?.blocked, false);
  assert.deepEqual(anna?.payments, [{ id: "start", title: "Старт", priceRub: 499, tokens: 200, paidAt: null }]);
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
  assert.deepEqual(userPayments(["max", "start", "max"], { start: "2026-12-04T08:00:00.000Z" }), [
    { id: "max", title: "Максимум", priceRub: 990, tokens: 500, paidAt: null },
    { id: "start", title: "Старт", priceRub: 499, tokens: 200, paidAt: "2026-12-04T08:00:00.000Z" },
  ]);
  assert.equal(formatPayment({ id: "start", title: "Старт", priceRub: 499, tokens: 200, paidAt: null }), "Старт · 499 ₽");
  assert.deepEqual(userPayments(["legacy"]), [{ id: "legacy", title: "legacy", priceRub: null, tokens: null, paidAt: null }]);
  assert.equal(formatPayment({ id: "legacy", title: "legacy", priceRub: null, tokens: null, paidAt: null }), "legacy");
  assert.equal(formatPaidAt(null), "дата не записана");
});

test("время регистрации пишется по-русски с годом", () => {
  const text = formatRegisteredAt("2026-12-02T10:00:00.000Z");
  assert.match(text, /2026/);
  assert.match(text, /декабр/i);
  assert.equal(formatRegisteredAt("not-a-date"), "—");
});

test("карточка собирает покупки и историю расходов без чужих задач", () => {
  const rows = listModeratorUsers(
    [
      user({
        id: "u1",
        email: "anna@example.com",
        createdAt: "2026-12-02T10:00:00.000Z",
        welcomeGranted: true,
        tokens: 190,
        stubPacks: ["start"],
        stubPackAt: { start: "2026-12-03T09:00:00.000Z" },
      }),
    ],
    [
      job({
        id: "j-photo",
        userId: "u1",
        createdAt: "2026-12-04T10:00:00.000Z",
        tokensCharged: 10,
        shots: [{ id: "a", templateShotId: "main", title: "Кадр", seed: 1, ready: true }],
      }),
      job({
        id: "j-shoot",
        userId: "u1",
        templateTitle: "Вечер у камина",
        mode: "paid_photoshoot",
        createdAt: "2026-12-05T10:00:00.000Z",
        tokensCharged: 60,
        shots: [
          { id: "a", templateShotId: "1", title: "Кадр", seed: 1, ready: true },
          { id: "b", templateShotId: "2", title: "Кадр", seed: 2, ready: true },
          { id: "c", templateShotId: "3", title: "Кадр", seed: 3, ready: true },
        ],
      }),
      job({
        id: "j-trial",
        userId: "u1",
        mode: "trial_photo",
        createdAt: "2026-12-02T11:00:00.000Z",
        tokensCharged: 0,
        shots: [{ id: "t", templateShotId: "main", title: "Кадр", seed: 4, ready: true }],
      }),
      job({
        id: "other",
        userId: "u2",
        createdAt: "2026-12-06T10:00:00.000Z",
        tokensCharged: 10,
      }),
    ],
  );

  const anna = rows[0];
  assert.equal(anna?.spent, 70);
  assert.equal(anna?.paidRub, 499);
  assert.deepEqual(
    anna?.purchases.map((item) => item.id),
    ["j-shoot", "j-photo", "j-trial"],
  );
  assert.equal(anna?.purchases[0]?.kind, "Фотосессия");
  assert.equal(anna?.purchases[0]?.frames, 3);
  assert.equal(anna?.purchases[2]?.kind, "Пробный кадр");
  assert.deepEqual(
    anna?.spendHistory.map((item) => [item.kind, item.tokens]),
    [
      ["spend", -60],
      ["spend", -10],
      ["payment", 200],
      ["welcome", 10],
    ],
  );
  assert.equal(formatSpendTokens(-10), "−10 токенов");
  assert.equal(formatSpendTokens(200), "+200 токенов");
});

test("поиск по почте не зависит от регистра, сортировка умеет несколько ключей", () => {
  const rows = listModeratorUsers(
    [
      user({ id: "u1", email: "Anna@example.com", createdAt: "2026-12-02T10:00:00.000Z", stubPacks: ["start"] }),
      user({ id: "u2", email: "boris@example.com", createdAt: "2026-12-03T10:00:00.000Z" }),
      user({ id: "u3", email: "vera@example.com", createdAt: "2026-12-01T10:00:00.000Z", stubPacks: ["max"] }),
    ],
    [
      job({ id: "j1", userId: "u1", tokensCharged: 10, shots: [{ id: "a", templateShotId: "main", title: "Кадр", seed: 1, ready: true }] }),
      job({ id: "j2", userId: "u1", tokensCharged: 20, shots: [{ id: "b", templateShotId: "main", title: "Кадр", seed: 2, ready: true }] }),
      job({ id: "j3", userId: "u3", tokensCharged: 10, shots: [{ id: "c", templateShotId: "main", title: "Кадр", seed: 3, ready: true }] }),
    ],
  );

  assert.deepEqual(
    filterModeratorUsers(rows, "ANNA").map((row) => row.id),
    ["u1"],
  );
  assert.equal(filterModeratorUsers(rows, "  ").length, 3);
  assert.equal(defaultUserSortDir("email"), "asc");
  assert.equal(defaultUserSortDir("registered"), "desc");
  assert.deepEqual(
    sortModeratorUsers(rows, "email", "asc").map((row) => row.email),
    ["Anna@example.com", "boris@example.com", "vera@example.com"],
  );
  assert.deepEqual(
    sortModeratorUsers(rows, "generations", "desc").map((row) => row.id),
    ["u1", "u3", "u2"],
  );
  assert.deepEqual(
    sortModeratorUsers(rows, "spent", "desc").map((row) => row.id),
    ["u1", "u3", "u2"],
  );
  assert.deepEqual(
    sortModeratorUsers(rows, "paid", "desc").map((row) => row.id),
    ["u3", "u1", "u2"],
  );
});
