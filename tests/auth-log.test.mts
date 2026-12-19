import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { logAuth, mailboxDomain, sanitizeSmtpText, smtpPresence } from "../src/lib/auth-log.ts";

const ENV_KEYS = [
  "REG_RU_SMTP_HOST",
  "REG_RU_SMTP_PORT",
  "REG_RU_SMTP_USER",
  "REG_RU_SMTP_PASSWORD",
  "AUTH_FROM_EMAIL",
] as const;

const ORIGINAL_ENV = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
const ORIGINAL_INFO = console.info;
const ORIGINAL_ERROR = console.error;

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = ORIGINAL_ENV[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  console.info = ORIGINAL_INFO;
  console.error = ORIGINAL_ERROR;
});

test("ящик в журнале остаётся только доменом", () => {
  assert.equal(mailboxDomain("Buyer@Example.COM"), "example.com");
  assert.equal(mailboxDomain("not-an-email"), null);
  assert.equal(mailboxDomain(""), null);
});

test("текст SMTP не содержит пароль, код, токен и полный адрес", () => {
  process.env.REG_RU_SMTP_PASSWORD = "smtp-secret-value";
  process.env.REG_RU_SMTP_USER = "code@example.com";
  const cleaned = sanitizeSmtpText(
    "535 auth failed for buyer@shop.test secret smtp-secret-value code 654321 token aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  );
  assert.ok(cleaned);
  assert.equal(cleaned.includes("smtp-secret-value"), false);
  assert.equal(cleaned.includes("buyer@shop.test"), false);
  assert.equal(cleaned.includes("654321"), false);
  assert.equal(cleaned.includes("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"), false);
  assert.match(cleaned, /@shop\.test/);
});

test("журнал пишет шаг и флаги SMTP без значений секретов", () => {
  process.env.REG_RU_SMTP_HOST = "mail.hosting.reg.ru";
  process.env.REG_RU_SMTP_PORT = "587";
  process.env.REG_RU_SMTP_USER = "code@example.com";
  process.env.REG_RU_SMTP_PASSWORD = "smtp-secret-value";
  process.env.AUTH_FROM_EMAIL = "МойКадр <code@example.com>";

  const lines: string[] = [];
  console.info = (...args: unknown[]) => {
    lines.push(args.map(String).join(" "));
  };
  logAuth({
    step: "login.done",
    mode: "login",
    mailboxFound: false,
    mailboxDomain: mailboxDomain("buyer@example.com"),
    smtpCode: 535,
    smtpText: "authentication failed for smtp-secret-value",
    reason: "401",
  });

  const joined = lines.join("\n");
  assert.match(joined, /\[mojkadr-auth\]/);
  assert.match(joined, /"step":"login.done"/);
  assert.match(joined, /"mailboxFound":false/);
  assert.match(joined, /"mailboxDomain":"example.com"/);
  assert.match(joined, /"smtpHost":"mail.hosting.reg.ru"/);
  assert.match(joined, /"smtpPort":587/);
  assert.match(joined, /"smtpUserSet":true/);
  assert.match(joined, /"smtpPasswordSet":true/);
  assert.match(joined, /"smtpFromSet":true/);
  assert.match(joined, /"smtpCode":535/);
  assert.equal(joined.includes("smtp-secret-value"), false);
  assert.equal(joined.includes("code@example.com"), false);
  assert.equal(joined.includes("buyer@example.com"), false);

  const presence = smtpPresence();
  assert.equal(presence.smtpUserSet, true);
  assert.equal(JSON.stringify(presence).includes("smtp-secret-value"), false);
});
