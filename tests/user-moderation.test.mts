import assert from "node:assert/strict";
import test from "node:test";

import type { StoreData, User } from "../src/lib/store.ts";
import {
  BLOCKED_ACCOUNT_MESSAGE,
  MODERATION_CONFIRM_MESSAGE,
  MODERATION_SELF_MESSAGE,
  applyUserModeration,
  parseUserModerationRequest,
  userIsBlocked,
} from "../src/lib/user-moderation.ts";

const ANNA = "11111111-1111-4111-8111-111111111111";
const BORIS = "22222222-2222-4222-8222-222222222222";

function user(partial: Partial<User> & Pick<User, "id" | "email">): User {
  return {
    tokens: 10,
    createdAt: "2026-12-02T10:00:00.000Z",
    passwordHash: "scrypt:secret",
    ...partial,
  };
}

function store(): StoreData {
  return {
    users: [
      user({ id: ANNA, email: "anna@example.com", stubPacks: ["start"] }),
      user({ id: BORIS, email: "boris@example.com" }),
    ],
    sessions: [
      { id: "s-anna", userId: ANNA, createdAt: "2026-12-02T10:00:00.000Z" },
      { id: "s-boris", userId: BORIS, createdAt: "2026-12-02T10:00:00.000Z" },
    ],
    jobs: [
      {
        id: "j1",
        sessionId: "s-anna",
        userId: ANNA,
        templateSlug: "svet-u-okna",
        templateTitle: "Свет у окна",
        mode: "paid_photo",
        status: "ready",
        tokensCharged: 10,
        watermark: false,
        editsUsed: 0,
        shots: [],
        sourceFiles: [],
        createdAt: "2026-12-03T10:00:00.000Z",
      },
    ],
    pendingSignups: [
      {
        email: "anna@example.com",
        passwordHash: "scrypt:pending",
        codeHash: "code",
        expiresAt: "2026-12-20T00:00:00.000Z",
        attempts: 0,
        sends: 1,
      },
    ],
  };
}

test("без подтверждения блокировка, разблокировка и удаление не меняют аккаунт", () => {
  const draft = store();
  for (const action of ["block", "unblock", "delete"] as const) {
    const result = applyUserModeration(draft, {
      userId: ANNA,
      action,
      confirm: false,
      actorUserId: null,
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.status, 400);
    assert.equal(result.message, MODERATION_CONFIRM_MESSAGE);
  }
  assert.equal(draft.users.length, 2);
  assert.equal(userIsBlocked(draft.users[0]), false);
  assert.equal(draft.sessions.length, 2);
});

test("блокировка закрывает вход, снимает сессии и снимается разблокировкой", () => {
  const draft = store();
  const blocked = applyUserModeration(draft, {
    userId: ANNA,
    action: "block",
    confirm: true,
    actorUserId: BORIS,
    now: "2026-12-19T10:00:00.000Z",
  });
  assert.equal(blocked.ok, true);
  assert.equal(userIsBlocked(draft.users.find((item) => item.id === ANNA)), true);
  assert.equal(draft.users.find((item) => item.id === ANNA)?.blockedAt, "2026-12-19T10:00:00.000Z");
  assert.deepEqual(
    draft.sessions.map((item) => item.userId),
    [BORIS],
  );
  assert.equal(BLOCKED_ACCOUNT_MESSAGE.includes("заблокирован"), true);

  const opened = applyUserModeration(draft, {
    userId: ANNA,
    action: "unblock",
    confirm: true,
    actorUserId: null,
  });
  assert.equal(opened.ok, true);
  assert.equal(userIsBlocked(draft.users.find((item) => item.id === ANNA)), false);
  assert.equal(draft.users.find((item) => item.id === ANNA)?.email, "anna@example.com");
});

test("удаление снимает аккаунт и сессии, почта свободна, задачи остаются", () => {
  const draft = store();
  const removed = applyUserModeration(draft, {
    userId: ANNA,
    action: "delete",
    confirm: true,
    actorUserId: null,
  });
  assert.equal(removed.ok, true);
  assert.equal(
    draft.users.some((item) => item.email === "anna@example.com"),
    false,
  );
  assert.equal(
    draft.sessions.some((item) => item.userId === ANNA),
    false,
  );
  assert.equal(draft.jobs[0]?.userId, ANNA);
  assert.equal(draft.jobs[0]?.tokensCharged, 10);
  assert.deepEqual(draft.deletedUserIds, [ANNA]);
  assert.equal((draft.pendingSignups ?? []).length, 0);
  assert.equal(draft.users[0]?.email, "boris@example.com");
});

test("модератор не может заблокировать или удалить свой текущий аккаунт", () => {
  const draft = store();
  for (const action of ["block", "delete"] as const) {
    const result = applyUserModeration(draft, {
      userId: ANNA,
      action,
      confirm: true,
      actorUserId: ANNA,
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.status, 403);
    assert.equal(result.message, MODERATION_SELF_MESSAGE);
  }
  assert.equal(draft.users.length, 2);
  assert.equal(userIsBlocked(draft.users[0]), false);
});

test("запрос без confirm=true не считается подтверждением", () => {
  assert.deepEqual(parseUserModerationRequest({ action: "block" }), { action: "block", confirm: false });
  assert.deepEqual(parseUserModerationRequest({ action: "delete", confirm: "true" }), {
    action: "delete",
    confirm: false,
  });
  assert.deepEqual(parseUserModerationRequest({ action: "unblock", confirm: true }), {
    action: "unblock",
    confirm: true,
  });
});
