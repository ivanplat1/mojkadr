import assert from "node:assert/strict";
import { test } from "node:test";

import {
  openAccountTicket,
  restoredAccount,
  sealAccountTicket,
  type AccountUser,
} from "../src/lib/account-ticket.ts";

const KEY = "test-fal-key";
const HASH = `scrypt:${"ab".repeat(16)}:${"cd".repeat(64)}`;

function sampleUser(): AccountUser {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    email: "ivan@indieradar.uk",
    passwordHash: HASH,
    tokens: 10,
    createdAt: "2026-12-12T12:00:00.000Z",
    emailVerifiedAt: "2026-12-12T12:00:00.000Z",
    welcomeGranted: true,
  };
}

test("аккаунт без локальной копии читается из подписанного билета", () => {
  const now = Date.parse("2026-12-12T12:00:00.000Z");
  const sidHash = "a".repeat(64);
  const token = sealAccountTicket({ sidHash, rev: now, user: sampleUser() }, KEY, now);
  assert.equal(typeof token, "string");
  const opened = openAccountTicket(token as string, KEY, now + 1000);
  assert.ok(opened);
  assert.equal(opened.user.email, "ivan@indieradar.uk");
  assert.equal(opened.user.tokens, 10);
  assert.equal(opened.user.passwordHash, HASH);
  assert.equal(opened.sidHash, sidHash);
  assert.equal(restoredAccount(opened, sidHash, null)?.email, "ivan@indieradar.uk");
  assert.equal(restoredAccount(opened, "b".repeat(64), null), null);
  const newer = { ...sampleUser(), tokens: 40, accountRev: now + 1 };
  assert.equal(restoredAccount(opened, sidHash, newer)?.tokens, 40);
});

test("поддельный билет аккаунта отклоняется", () => {
  const now = Date.parse("2026-12-12T12:00:00.000Z");
  const token = sealAccountTicket(
    { sidHash: "a".repeat(64), rev: now, user: sampleUser() },
    KEY,
    now,
  );
  assert.equal(typeof token, "string");
  const [payload, signature] = (token as string).split(".");
  assert.equal(openAccountTicket(`${payload}.${signature}x`, KEY, now), null);
  assert.equal(openAccountTicket(token as string, "other-key", now), null);
  assert.equal(openAccountTicket(token as string, KEY, now + 366 * 24 * 60 * 60 * 1000), null);
});

test("в билете аккаунта нет байтов картинки и секрета", () => {
  const now = Date.parse("2026-12-12T12:00:00.000Z");
  const bytes = "IMAGEBYTES".repeat(80);
  const dirty = { ...sampleUser(), bytes, photo: bytes } as AccountUser;
  const token = sealAccountTicket({ sidHash: "a".repeat(64), rev: now, user: dirty }, KEY, now);
  assert.equal(typeof token, "string");
  const json = Buffer.from((token as string).split(".")[0] ?? "", "base64url").toString("utf8");
  assert.equal(json.includes(bytes), false);
  assert.equal(json.includes(KEY), false);
  assert.equal(sealAccountTicket({ sidHash: "not-a-session", rev: now, user: sampleUser() }, KEY, now), null);
});
