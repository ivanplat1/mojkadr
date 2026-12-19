import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { MAILBOX_TAKEN_MESSAGE } from "../src/lib/input.ts";

const login = readFileSync(fileURLToPath(new URL("../src/app/api/auth/login/route.ts", import.meta.url)), "utf8");
const store = readFileSync(fileURLToPath(new URL("../src/lib/store.ts", import.meta.url)), "utf8");
const form = readFileSync(fileURLToPath(new URL("../src/components/login-form.tsx", import.meta.url)), "utf8");

test("подтверждённый ящик входит по паролю и не уходит в SMTP", () => {
  const existingAt = login.indexOf("if (existingUser)");
  const passwordAt = login.indexOf("const passwordOk = verifyPassword(password, existingUser.passwordHash)");
  const sessionAt = login.indexOf('kind: "session"');
  const sendAt = login.indexOf("await sendVerifyCode");
  const mailAt = login.indexOf("if (!mailConfigured())");
  assert.ok(existingAt >= 0);
  assert.ok(passwordAt > existingAt);
  assert.ok(sessionAt > passwordAt);
  assert.ok(mailAt > passwordAt);
  assert.ok(sendAt > mailAt);
  assert.match(login, /if \(existingUser\) \{[\s\S]*passwordOk[\s\S]*user = existingUser/);
  assert.doesNotMatch(login.slice(existingAt, mailAt), /sendVerifyCode/);
});

test("повторная регистрация занятого ящика не маскируется отказом REG.RU", () => {
  assert.equal(MAILBOX_TAKEN_MESSAGE, "Такой ящик уже есть. Войдите с паролем от него.");
  assert.match(login, /MAILBOX_TAKEN_MESSAGE/);
  assert.match(login, /status: 409 as const, message: held/);
  const takenAt = login.indexOf("MAILBOX_TAKEN_MESSAGE");
  const sendAt = login.indexOf("await sendVerifyCode");
  assert.ok(takenAt >= 0 && sendAt > takenAt);
  assert.doesNotMatch(MAILBOX_TAKEN_MESSAGE, /REG\.RU|SMTP|логин или пароль ящика/i);
  assert.match(form, /response\.status === 409/);
  assert.match(form, /setMode\("login"\)/);
});

test("вход и регистрация пишут шаг и найден ли ящик, без пароля", () => {
  assert.match(login, /logAuth/);
  assert.match(login, /mailboxFound/);
  assert.match(login, /mailboxDomain/);
  assert.doesNotMatch(login, /logAuth\([^)]*password/);
});

test("повторная отправка письма не пишет «Проверяем код» на кнопке подтверждения", () => {
  assert.match(form, /pending === "verify" \? "Проверяем код…"/);
  assert.match(form, /pending === "resend" \? "Отправляем письмо…"/);
  assert.match(form, /setPending\("resend"\)/);
  assert.doesNotMatch(form, /\{pending \? "Проверяем код…" : "Подтвердить почту"\}/);
});

test("лимит регистраций выше прежних 3 с одного ключа и 20 на весь сервис", () => {
  assert.match(login, /checkRateLimit\("register", key, 30, 60 \* 60 \* 1000, 200\)/);
  assert.doesNotMatch(login, /checkRateLimit\("register", key, 3, 60 \* 60 \* 1000, 20\)/);
});

test("аккаунты на хосте с DATABASE_URL читаются из общей базы, а не из JSON копии", () => {
  assert.match(store, /DATABASE_URL/);
  assert.match(store, /app_store/);
  assert.match(store, /export async function readStore/);
  assert.match(store, /storeDatabaseReady\(\) \? updatePgStore/);
});
