import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { FREE_FRAMES_GONE_MESSAGE } from "../src/lib/messages.ts";
import {
  MAILBOX_TAKEN_MESSAGE,
  canonicalEmail,
  findUserByMailbox,
  mailboxCollision,
  registrationHold,
  sameMailbox,
} from "../src/lib/input.ts";

test("сообщение о занятом ящике не объясняет, почему адреса совпали", () => {
  assert.equal(MAILBOX_TAKEN_MESSAGE, "Такой ящик уже есть. Войдите с паролем от него.");
  assert.equal(FREE_FRAMES_GONE_MESSAGE, "Бесплатные кадры на сегодня закончились.");
  assert.doesNotMatch(MAILBOX_TAKEN_MESSAGE, /точк|плюс|дефис|hyphen|\+/i);
});

test("повторная регистрация занятого ящика просит войти и не винит почту", () => {
  const exact = registrationHold([{ email: "ivan@example.com" }], "Ivan@example.com");
  const alias = registrationHold([{ email: "ivan.petrov@gmail.com" }], "ivanpetrov+news@gmail.com");
  const fresh = registrationHold([{ email: "other@example.com" }], "ivan@example.com");
  assert.equal(exact, MAILBOX_TAKEN_MESSAGE);
  assert.equal(alias, MAILBOX_TAKEN_MESSAGE);
  assert.equal(fresh, null);
  assert.equal(exact, "Такой ящик уже есть. Войдите с паролем от него.");
  assert.doesNotMatch(exact ?? "", /REG\.RU|SMTP|Не удалось отправить|логин или пароль ящика/i);
});

test("занятый ящик проверяется раньше отправки письма", () => {
  const login = readFileSync(fileURLToPath(new URL("../src/app/api/auth/login/route.ts", import.meta.url)), "utf8");
  const verify = readFileSync(fileURLToPath(new URL("../src/app/api/auth/verify/route.ts", import.meta.url)), "utf8");
  for (const source of [login, verify]) {
    const holdAt = source.indexOf("registrationHold");
    const sendAt = source.indexOf("sendVerifyCode");
    assert.ok(holdAt >= 0);
    assert.ok(sendAt > holdAt);
  }
  assert.match(login, /if \(held\)[\s\S]*sendVerifyCode/);
  assert.match(verify, /confirmedPagePath\(outcome\.notice \? "0" : "1"\)/);
  assert.doesNotMatch(verify, /outcome\.path/);
});

test("gmail схлопывает точки, плюс и googlemail.com", () => {
  assert.equal(canonicalEmail("  I.Van+News@GoogleMail.com "), "ivan@gmail.com");
  assert.equal(canonicalEmail("i.van@gmail.com"), canonicalEmail("ivan@gmail.com"));
  assert.equal(sameMailbox("i.van+a@gmail.com", "ivan@googlemail.com"), true);
});

test("у Яндекса точка и дефис — один символ, канонический вид с дефисом", () => {
  assert.equal(canonicalEmail("Ivan.Ivanov+tag@Yandex.RU"), "ivan-ivanov@yandex.ru");
  assert.equal(canonicalEmail("ivan-ivanov@yandex.ru"), "ivan-ivanov@yandex.ru");
  assert.equal(sameMailbox("ivan.ivanov@ya.ru", "ivan-ivanov@ya.ru"), true);
  assert.equal(sameMailbox("a.b-c@yandex.kz", "a-b-c@yandex.kz"), true);
  assert.equal(sameMailbox("ivan.ivanov@yandex.ru", "ivanivanov@yandex.ru"), false);
  assert.equal(sameMailbox("ivan@yandex.ru", "ivan@ya.ru"), false);
  assert.equal(sameMailbox("ivan.ivanov@yandex.by", "ivan-ivanov@yandex.uz"), false);
});

test("у остальных почт снимается только плюс, точки остаются", () => {
  assert.equal(canonicalEmail("User.Name+tag@Outlook.com"), "user.name@outlook.com");
  assert.equal(sameMailbox("a.b+x@example.com", "a.b@example.com"), true);
  assert.equal(sameMailbox("a.b@example.com", "ab@example.com"), false);
});

test("новый адрес с тем же ящиком — совпадение, точная строка — тот же аккаунт", () => {
  const accounts = [{ email: "ivan.petrov@gmail.com" }];
  assert.equal(mailboxCollision(accounts, "ivanpetrov+x@gmail.com"), "alias");
  assert.equal(mailboxCollision(accounts, "Ivan.Petrov@gmail.com"), "exact");
  assert.equal(mailboxCollision(accounts, "other@gmail.com"), null);
  assert.equal(findUserByMailbox(accounts, "ivan.petrov@googlemail.com")?.email, "ivan.petrov@gmail.com");
});

test("два старых аккаунта с одним ящиком пускают только по точной строке", () => {
  const accounts = [{ email: "ivan.petrov@gmail.com" }, { email: "ivanpetrov@gmail.com" }];
  assert.equal(findUserByMailbox(accounts, "ivan.petrov@gmail.com")?.email, "ivan.petrov@gmail.com");
  assert.equal(findUserByMailbox(accounts, "ivanpetrov@gmail.com")?.email, "ivanpetrov@gmail.com");
  assert.equal(findUserByMailbox(accounts, "i.van.petrov@gmail.com"), undefined);
  assert.equal(mailboxCollision(accounts, "i.van.petrov@gmail.com"), "alias");
});
