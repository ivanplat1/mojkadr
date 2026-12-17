import assert from "node:assert/strict";
import test from "node:test";

import { FREE_FRAMES_GONE_MESSAGE } from "../src/lib/messages.ts";
import {
  MAILBOX_TAKEN_MESSAGE,
  canonicalEmail,
  findUserByMailbox,
  mailboxCollision,
  sameMailbox,
} from "../src/lib/input.ts";

test("сообщение о занятом ящике не объясняет, почему адреса совпали", () => {
  assert.equal(MAILBOX_TAKEN_MESSAGE, "Такой ящик уже есть. Войдите с паролем от него.");
  assert.equal(FREE_FRAMES_GONE_MESSAGE, "Бесплатные кадры на сегодня закончились.");
  assert.doesNotMatch(MAILBOX_TAKEN_MESSAGE, /точк|плюс|дефис|hyphen|\+/i);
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
