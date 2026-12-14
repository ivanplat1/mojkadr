import assert from "node:assert/strict";
import { test } from "node:test";

import { createHash, createHmac } from "node:crypto";

import {
  cookieCarriesPasswordHash,
  loginProofMatches,
  makeLoginProof,
  openAccountTicket,
  restoredAccount,
  sealAccountTicket,
  type AccountUser,
} from "../src/lib/account-ticket.ts";

const KEY = "test-fal-key";
const HASH = `scrypt:${"ab".repeat(16)}:${"cd".repeat(64)}`;
const USER_ID = "11111111-1111-4111-8111-111111111111";

function sampleUser(): AccountUser {
  return {
    id: USER_ID,
    email: "ivan@indieradar.uk",
    tokens: 10,
    createdAt: "2026-12-12T12:00:00.000Z",
    emailVerifiedAt: "2026-12-12T12:00:00.000Z",
    welcomeGranted: true,
    loginProof: makeLoginProof(USER_ID, "polkio78-pass", KEY) ?? undefined,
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
  assert.equal(opened.user.tokens, 0);
  assert.equal(opened.user.loginProof, sampleUser().loginProof);
  assert.equal("passwordHash" in opened.user, false);
  assert.equal(opened.sidHash, sidHash);
  assert.equal(restoredAccount(opened, sidHash, null)?.email, "ivan@indieradar.uk");
  assert.equal(restoredAccount(opened, sidHash, null)?.tokens, 0);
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
  assert.equal(json.includes("passwordHash"), false);
  assert.equal(json.includes("scrypt:"), false);
  assert.equal(sealAccountTicket({ sidHash: "not-a-session", rev: now, user: sampleUser() }, KEY, now), null);
});

test("хеш пароля из билета не читается и не записывается обратно", () => {
  const now = Date.parse("2026-12-12T12:00:00.000Z");
  const sidHash = "a".repeat(64);
  const user = { ...sampleUser(), passwordHash: HASH };
  const payload = Buffer.from(
    JSON.stringify({ v: 1, exp: now + 1000, sidHash, rev: now, user }),
    "utf8",
  ).toString("base64url");
  const signature = createHmac("sha256", createHash("sha256").update(`mojkadr-account:${KEY}`).digest())
    .update(payload)
    .digest("base64url");
  const token = `${payload}.${signature}`;
  assert.equal(cookieCarriesPasswordHash(token), true);
  const opened = openAccountTicket(token, KEY, now);
  assert.ok(opened);
  assert.equal("passwordHash" in opened.user, false);
  assert.equal(JSON.stringify(opened.user).includes(HASH), false);
  const resealed = sealAccountTicket({ sidHash, rev: now, user: opened.user }, KEY, now);
  assert.equal(typeof resealed, "string");
  assert.equal(cookieCarriesPasswordHash(resealed as string), false);
});

test("проверка входа сверяет пароль без хранения хеша", () => {
  const proof = makeLoginProof(USER_ID, "polkio78-pass", KEY);
  assert.equal(typeof proof, "string");
  assert.equal(loginProofMatches(USER_ID, "polkio78-pass", proof as string, KEY), true);
  assert.equal(loginProofMatches(USER_ID, "wrong-password", proof as string, KEY), false);
  assert.equal(loginProofMatches(USER_ID, "polkio78-pass", proof as string, "other-key"), false);
  assert.equal(proof?.includes("scrypt:"), false);
});
