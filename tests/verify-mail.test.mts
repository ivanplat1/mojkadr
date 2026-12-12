import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import {
  authFromEmail,
  classifyResendFailure,
  mailConfigured,
  resendApiKey,
  sendVerifyCode,
  verificationLetter,
  verifyMailErrorMessage,
} from "../src/lib/verify-mail.ts";

const ORIGINAL_ENV = {
  key: process.env.RESEND_API_KEY,
  from: process.env.AUTH_FROM_EMAIL,
};
const ORIGINAL_FETCH = globalThis.fetch;
const ORIGINAL_ERROR = console.error;

afterEach(() => {
  if (ORIGINAL_ENV.key === undefined) delete process.env.RESEND_API_KEY;
  else process.env.RESEND_API_KEY = ORIGINAL_ENV.key;
  if (ORIGINAL_ENV.from === undefined) delete process.env.AUTH_FROM_EMAIL;
  else process.env.AUTH_FROM_EMAIL = ORIGINAL_ENV.from;
  globalThis.fetch = ORIGINAL_FETCH;
  console.error = ORIGINAL_ERROR;
});

function silenceLogs(): string[] {
  const lines: string[] = [];
  console.error = (...args: unknown[]) => {
    lines.push(args.map((part) => (typeof part === "string" ? part : JSON.stringify(part))).join(" "));
  };
  return lines;
}

test("пустые и обёрнутые настройки почты не считаются подключёнными", () => {
  delete process.env.RESEND_API_KEY;
  delete process.env.AUTH_FROM_EMAIL;
  assert.equal(mailConfigured(), false);
  assert.equal(resendApiKey(), "");
  assert.equal(authFromEmail(), "");

  process.env.RESEND_API_KEY = "  Bearer test-key \n";
  process.env.AUTH_FROM_EMAIL = '"МойКадр <code@example.com>"\r\n';
  assert.equal(mailConfigured(), true);
  assert.equal(resendApiKey(), "test-key");
  assert.equal(authFromEmail(), "МойКадр <code@example.com>");
});

test("успешный ответ 200 считается отправкой, даже если тело не JSON", async () => {
  process.env.RESEND_API_KEY = "test-key";
  process.env.AUTH_FROM_EMAIL = "code@example.com";
  globalThis.fetch = async () => new Response("ok", { status: 200 });
  assert.deepEqual(await sendVerifyCode("person@example.com", "123456"), { ok: true });
});

test("ключ и адрес отправителя уходят очищенными, код остаётся только в теле письма", async () => {
  process.env.RESEND_API_KEY = ' "Bearer test-key" \n';
  process.env.AUTH_FROM_EMAIL = "  code@example.com\r\n";
  let header = "";
  let body = "";
  globalThis.fetch = async (_input, init) => {
    header = new Headers(init?.headers).get("authorization") ?? "";
    body = String(init?.body ?? "");
    return new Response(JSON.stringify({ id: "email_1" }), { status: 200 });
  };
  assert.deepEqual(await sendVerifyCode("person@example.com", "123456"), { ok: true });
  assert.equal(header, "Bearer test-key");
  const payload = JSON.parse(body) as { from: string; subject: string; text: string; html: string };
  assert.equal(payload.from, "code@example.com");
  assert.match(payload.text, /123456/);
  assert.match(payload.html, /123456/);
  assert.match(payload.html, /user-select:all/);
  assert.equal(payload.html.includes("<script"), false);
  assert.equal(payload.html.includes("href="), false);
});

test("письмо с кодом размеченное, а код выделяется целиком", () => {
  const letter = verificationLetter("654321");
  assert.match(letter.subject, /МойКадр/);
  assert.match(letter.text, /654321/);
  assert.match(letter.html, /654321/);
  assert.match(letter.html, /Нажмите на код/);
  assert.equal(letter.html.includes("<script"), false);
  const hostile = verificationLetter("<img src=x>");
  assert.equal(hostile.html.includes("<img"), false);
  assert.match(hostile.html, /&lt;img/);
});

test("тестовый режим Resend не протекает в текст для человека", async () => {
  const providerMessage =
    "You can only send testing emails to your own email address (`owner@secret.test`). To send emails to other recipients, please verify a domain at resend.com/domains, and change the `from` address to an email using this domain.";
  assert.equal(classifyResendFailure(403, "validation_error", providerMessage), "sandbox");

  process.env.RESEND_API_KEY = "test-key";
  process.env.AUTH_FROM_EMAIL = "onboarding@resend.dev";
  const logs = silenceLogs();
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ name: "validation_error", message: providerMessage, statusCode: 403 }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });

  const result = await sendVerifyCode("person@example.com", "654321");
  assert.deepEqual(result, { ok: false, reason: "sandbox" });
  const message = verifyMailErrorMessage("sandbox");
  assert.match(message, /Аккаунт не создан/);
  assert.match(message, /тестовом режиме/);
  const leaked = `${message}\n${logs.join("\n")}`;
  assert.equal(leaked.includes("owner@secret.test"), false);
  assert.equal(leaked.includes("test-key"), false);
  assert.equal(leaked.includes("654321"), false);
  assert.equal(leaked.includes("onboarding@resend.dev"), false);
  assert.match(logs.join("\n"), /"reason":"sandbox"/);
});

test("неподтверждённый домен отделён от тестового режима", () => {
  const message = "The `secret-domain.ru` domain is not verified. Please, add and verify your domain.";
  assert.equal(classifyResendFailure(403, "validation_error", message), "domain");
  const shown = verifyMailErrorMessage("domain");
  assert.equal(shown.includes("secret-domain.ru"), false);
  assert.match(shown, /не подтверждён/);
});

test("ошибки ключа, адреса, квоты, сети и не-JSON не создают успех", async () => {
  assert.equal(classifyResendFailure(401, "validation_error", "API key is invalid"), "unauthorized");
  assert.equal(classifyResendFailure(422, "invalid_from_address", "Invalid `from` field."), "invalid_from");
  assert.equal(classifyResendFailure(429, "daily_quota_exceeded", "You have exceeded your daily email sending quota."), "quota");
  assert.equal(classifyResendFailure(500, "application_error", "An unexpected error occurred."), "network");

  process.env.RESEND_API_KEY = "test-key";
  process.env.AUTH_FROM_EMAIL = "code@example.com";
  silenceLogs();
  globalThis.fetch = async () => new Response("<html>nope</html>", { status: 403 });
  assert.deepEqual(await sendVerifyCode("person@example.com", "123456"), { ok: false, reason: "unreadable" });
  assert.equal(verifyMailErrorMessage("unreadable"), "Не удалось отправить письмо с кодом. Аккаунт не создан.");

  globalThis.fetch = async () => {
    throw new Error("connect ECONNREFUSED");
  };
  assert.deepEqual(await sendVerifyCode("person@example.com", "123456"), { ok: false, reason: "network" });

  delete process.env.RESEND_API_KEY;
  assert.deepEqual(await sendVerifyCode("person@example.com", "123456"), { ok: false, reason: "not_configured" });
});
