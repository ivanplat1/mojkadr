import assert from "node:assert/strict";
import test from "node:test";

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  LOCAL_SITE_ORIGIN,
  PUBLIC_SITE_ORIGIN,
  challengeHashes,
  confirmLink,
  findByConfirmLink,
  linkOpenCounts,
  mailboxConfirmed,
  publicSiteOrigin,
  replayConfirmedLink,
  stepConfirmation,
  type PendingChallenge,
} from "../src/lib/email-confirm.ts";
import { MAX_VERIFY_ATTEMPTS, welcomeGrant } from "../src/lib/spend-guards.ts";

const NOW = Date.parse("2026-12-18T12:00:00.000Z");
const EMAIL = "buyer@example.com";
const CODE = "123456";
const TOKEN = "a".repeat(43);

function pending(overrides: Partial<PendingChallenge> = {}): PendingChallenge {
  const hashes = challengeHashes(EMAIL, CODE, TOKEN);
  return {
    email: EMAIL,
    codeHash: hashes.codeHash,
    linkHash: hashes.linkHash,
    expiresAt: NOW + 20 * 60 * 1000,
    attempts: 0,
    ...overrides,
  };
}

function headers(values: Record<string, string>) {
  return { get: (name: string) => values[name.toLowerCase()] ?? null };
}

test("письмо само по себе почту не подтверждает", () => {
  const fresh = pending();
  assert.equal(mailboxConfirmed(null), false);
  assert.equal(mailboxConfirmed({}), false);
  assert.equal(mailboxConfirmed({ emailVerifiedAt: "" }), false);
  assert.equal(mailboxConfirmed({ emailVerifiedAt: "не дата" }), false);

  const idle = stepConfirmation(fresh, { type: "idle" }, NOW);
  assert.equal(idle.confirmed, false);
  if (!idle.confirmed) assert.equal(idle.reason, "idle");
  assert.equal(mailboxConfirmed({ emailVerifiedAt: idle.confirmed ? "set" : undefined }), false);
  assert.equal(idle.confirmed ? welcomeGrant({ mailboxAlreadyGranted: false, freeFramesClosed: false }) : 0, 0);
});

test("почта подтверждается ссылкой или кодом, но не чужим секретом", () => {
  const byLink = stepConfirmation(pending(), { type: "link", token: TOKEN }, NOW);
  assert.equal(byLink.confirmed, true);
  if (byLink.confirmed) {
    assert.equal(byLink.method, "link");
    assert.equal(mailboxConfirmed({ emailVerifiedAt: byLink.at }), true);
    assert.equal(welcomeGrant({ mailboxAlreadyGranted: false, freeFramesClosed: false }), 10);
  }

  const byCode = stepConfirmation(pending(), { type: "code", email: EMAIL, code: CODE }, NOW);
  assert.equal(byCode.confirmed, true);
  if (byCode.confirmed) assert.equal(byCode.method, "code");

  const wrongCode = stepConfirmation(pending(), { type: "code", email: EMAIL, code: "000000" }, NOW);
  assert.equal(wrongCode.confirmed, false);
  if (!wrongCode.confirmed) {
    assert.equal(wrongCode.reason, "mismatch");
    assert.equal(wrongCode.attempts, 1);
  }

  const wrongLink = stepConfirmation(pending(), { type: "link", token: "b".repeat(43) }, NOW);
  assert.equal(wrongLink.confirmed, false);
  if (!wrongLink.confirmed) {
    assert.equal(wrongLink.attempts, 0);
    assert.equal(wrongLink.drop, false);
  }

  const afterWrongLink = stepConfirmation(
    pending({ attempts: wrongLink.confirmed ? 99 : wrongLink.attempts }),
    { type: "code", email: `Buyer@Example.com`, code: CODE },
    NOW,
  );
  assert.equal(afterWrongLink.confirmed, true);
});

test("просроченная и заблокированная заявка не подтверждает ни ссылкой, ни кодом", () => {
  const expired = pending({ expiresAt: NOW });
  const lateLink = stepConfirmation(expired, { type: "link", token: TOKEN }, NOW);
  const lateCode = stepConfirmation(expired, { type: "code", email: EMAIL, code: CODE }, NOW);
  assert.equal(lateLink.confirmed, false);
  assert.equal(lateCode.confirmed, false);
  if (!lateLink.confirmed) assert.equal(lateLink.drop, true);

  let attempts = 0;
  let current = pending();
  for (let i = 0; i < MAX_VERIFY_ATTEMPTS; i += 1) {
    const step = stepConfirmation(current, { type: "code", email: EMAIL, code: "000000" }, NOW);
    assert.equal(step.confirmed, false);
    if (!step.confirmed) {
      attempts = step.attempts;
      current = pending({ attempts });
      if (i < MAX_VERIFY_ATTEMPTS - 1) assert.equal(step.drop, false);
    }
  }
  assert.equal(attempts, MAX_VERIFY_ATTEMPTS);
  const lockedCode = stepConfirmation(pending({ attempts }), { type: "code", email: EMAIL, code: CODE }, NOW);
  const lockedLink = stepConfirmation(pending({ attempts }), { type: "link", token: TOKEN }, NOW);
  assert.equal(lockedCode.confirmed, false);
  assert.equal(lockedLink.confirmed, false);
  if (!lockedCode.confirmed) assert.equal(lockedCode.reason, "locked");
});

test("повторное открытие ссылки не создаёт второе подтверждение и второй подарок", () => {
  const opened = stepConfirmation(pending(), { type: "link", token: TOKEN }, NOW);
  assert.equal(opened.confirmed, true);
  if (!opened.confirmed) return;
  const hashes = challengeHashes(EMAIL, CODE, TOKEN);
  const user = {
    email: EMAIL,
    emailVerifiedAt: opened.at,
    confirmLinkHash: hashes.linkHash,
    confirmLinkUntil: new Date(NOW + 60_000).toISOString(),
    welcomeGranted: true,
  };
  assert.equal(replayConfirmedLink([user], TOKEN, NOW)?.email, EMAIL);
  assert.equal(replayConfirmedLink([user], TOKEN, NOW + 60_000), null);
  assert.equal(replayConfirmedLink([{ ...user, emailVerifiedAt: undefined }], TOKEN, NOW), null);
  assert.equal(welcomeGrant({ mailboxAlreadyGranted: true, freeFramesClosed: false }), 0);
  assert.equal(findByConfirmLink([{ email: EMAIL, linkHash: hashes.linkHash }], "b".repeat(43)), null);
  assert.equal(findByConfirmLink([{ email: EMAIL, linkHash: hashes.linkHash }], TOKEN)?.email, EMAIL);
});

test("префетч не считается открытием ссылки, а адрес ссылки только http", () => {
  assert.equal(linkOpenCounts(headers({})), true);
  assert.equal(linkOpenCounts(headers({ purpose: "prefetch" })), false);
  assert.equal(linkOpenCounts(headers({ "sec-purpose": "prefetch" })), false);
  assert.equal(linkOpenCounts(headers({ "x-purpose": "preview" })), false);

  const link = confirmLink("https://mojkadr.example", TOKEN);
  assert.equal(link, `https://mojkadr.example/api/auth/confirm?token=${TOKEN}`);
  assert.equal(confirmLink("javascript:alert(1)", TOKEN), null);
  assert.equal(confirmLink("https://user:secret@mojkadr.example", TOKEN), null);
  assert.equal(confirmLink("https://mojkadr.example", "short"), null);
});

test("ссылка подтверждения берёт фиксированный origin, а не заголовок запроса", () => {
  assert.equal(publicSiteOrigin({ PUBLIC_SITE_URL: " https://pay.example/path " }), "https://pay.example");
  assert.equal(publicSiteOrigin({ PUBLIC_SITE_URL: '"https://mojkadr.apps.grok.bot"\n' }), PUBLIC_SITE_ORIGIN);
  assert.equal(publicSiteOrigin({ PUBLIC_SITE_URL: "javascript:alert(1)", NODE_ENV: "production" }), PUBLIC_SITE_ORIGIN);
  assert.equal(publicSiteOrigin({ PUBLIC_SITE_URL: "https://user:secret@evil.example", NODE_ENV: "production" }), PUBLIC_SITE_ORIGIN);
  assert.equal(publicSiteOrigin({ NODE_ENV: "production" }), PUBLIC_SITE_ORIGIN);
  assert.equal(publicSiteOrigin({ NODE_ENV: "development" }), LOCAL_SITE_ORIGIN);
  assert.equal(publicSiteOrigin({ NODE_ENV: "test", PORT: "3456" }), "http://localhost:3456");
  assert.equal(publicSiteOrigin({ NODE_ENV: "development", PORT: "nope" }), LOCAL_SITE_ORIGIN);

  const built = confirmLink(publicSiteOrigin({ NODE_ENV: "production" }), TOKEN);
  assert.equal(built, `${PUBLIC_SITE_ORIGIN}/api/auth/confirm?token=${TOKEN}`);

  const login = readFileSync(fileURLToPath(new URL("../src/app/api/auth/login/route.ts", import.meta.url)), "utf8");
  const verify = readFileSync(fileURLToPath(new URL("../src/app/api/auth/verify/route.ts", import.meta.url)), "utf8");
  const confirmRoute = readFileSync(fileURLToPath(new URL("../src/app/api/auth/confirm/route.ts", import.meta.url)), "utf8");
  const confirm = readFileSync(fileURLToPath(new URL("../src/lib/email-confirm.ts", import.meta.url)), "utf8");
  assert.match(login, /confirmLink\(publicSiteOrigin\(\), token\)/);
  assert.match(verify, /confirmLink\(publicSiteOrigin\(\), nextToken\)/);
  assert.match(confirmRoute, /publicSiteOrigin\(\)/);
  assert.doesNotMatch(confirmRoute, /request\.nextUrl\.clone\(\)/);
  assert.doesNotMatch(login, /requestOrigin/);
  assert.doesNotMatch(verify, /requestOrigin/);
  assert.doesNotMatch(confirm, /requestOrigin/);
  assert.doesNotMatch(confirm, /headers\.get\("origin"\)/);
});
