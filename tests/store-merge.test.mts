import assert from "node:assert/strict";
import test from "node:test";

import { mergeJsonUsers } from "../src/lib/store-merge.ts";

test("аккаунт из локального JSON переносится, если в общей базе его ещё нет", () => {
  const target = { users: [{ id: "a", email: "keep@example.com" }] };
  const local = {
    users: [
      { id: "a", email: "keep@example.com" },
      { id: "b", email: "ivan@example.com" },
    ],
  };
  assert.equal(mergeJsonUsers(target, local), true);
  assert.deepEqual(
    target.users.map((user) => user.email),
    ["keep@example.com", "ivan@example.com"],
  );
});

test("тот же ящик из JSON не создаёт второй аккаунт", () => {
  const target = { users: [{ id: "db", email: "Ivan@Example.com" }] };
  const local = { users: [{ id: "file", email: "ivan@example.com" }] };
  assert.equal(mergeJsonUsers(target, local), false);
  assert.equal(target.users.length, 1);
  assert.equal(target.users[0]?.id, "db");
});

test("удалённый аккаунт из JSON не возвращается в общую базу", () => {
  const target = { users: [{ id: "keep", email: "keep@example.com" }], deletedUserIds: ["gone"] };
  const local = {
    users: [
      { id: "gone", email: "gone@example.com" },
      { id: "new", email: "new@example.com" },
    ],
  };
  assert.equal(mergeJsonUsers(target, local), true);
  assert.deepEqual(
    target.users.map((user) => user.id),
    ["keep", "new"],
  );
});
