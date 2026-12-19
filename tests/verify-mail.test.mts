import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import {
  authFromEmail,
  buildVerificationMessage,
  classifySmtpFailure,
  deliverSmtpMail,
  dotStuff,
  mailConfigured,
  regRuSmtpConfig,
  sendVerifyCode,
  smtpSecurity,
  verificationLetter,
  verifyMailErrorMessage,
  type SmtpReply,
  type SmtpSession,
} from "../src/lib/verify-mail.ts";

const ENV_KEYS = [
  "REG_RU_SMTP_HOST",
  "REG_RU_SMTP_PORT",
  "REG_RU_SMTP_USER",
  "REG_RU_SMTP_PASSWORD",
  "AUTH_FROM_EMAIL",
  "RESEND_API_KEY",
] as const;

const ORIGINAL_ENV = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
const ORIGINAL_FETCH = globalThis.fetch;
const ORIGINAL_ERROR = console.error;
const ORIGINAL_INFO = console.info;

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = ORIGINAL_ENV[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  globalThis.fetch = ORIGINAL_FETCH;
  console.error = ORIGINAL_ERROR;
  console.info = ORIGINAL_INFO;
});

function silenceLogs(): string[] {
  const lines: string[] = [];
  const capture = (...args: unknown[]) => {
    lines.push(args.map((part) => (typeof part === "string" ? part : JSON.stringify(part))).join(" "));
  };
  console.error = capture;
  console.info = capture;
  return lines;
}

function useSmtpEnv() {
  process.env.REG_RU_SMTP_HOST = "mail.hosting.reg.ru";
  process.env.REG_RU_SMTP_PORT = "587";
  process.env.REG_RU_SMTP_USER = "code@example.com";
  process.env.REG_RU_SMTP_PASSWORD = "smtp-secret-value";
  process.env.AUTH_FROM_EMAIL = "МойКадр <code@example.com>";
  delete process.env.RESEND_API_KEY;
}

class FakeSmtp implements SmtpSession {
  sent: string[] = [];
  tlsAt: number | null = null;
  closed = false;

  constructor(private replies: SmtpReply[]) {}

  async read(): Promise<SmtpReply> {
    const next = this.replies.shift();
    if (!next) throw new Error("no reply");
    return next;
  }

  write(data: string) {
    this.sent.push(data);
  }

  async startTls() {
    this.tlsAt = this.sent.length;
  }

  close() {
    this.closed = true;
  }
}

function acceptedDialogue(): SmtpReply[] {
  return [
    { code: 220, text: "ready" },
    { code: 250, text: "mojkadr\nSTARTTLS" },
    { code: 220, text: "go" },
    { code: 250, text: "mojkadr\nAUTH LOGIN" },
    { code: 334, text: "user" },
    { code: 334, text: "pass" },
    { code: 235, text: "ok" },
    { code: 250, text: "sender" },
    { code: 250, text: "rcpt" },
    { code: 354, text: "data" },
    { code: 250, text: "queued" },
  ];
}

test("пустые настройки и ключ Resend почту не включают", () => {
  for (const key of ENV_KEYS) delete process.env[key];
  assert.equal(mailConfigured(), false);
  assert.equal(regRuSmtpConfig(), null);
  assert.equal(authFromEmail(), "");

  process.env.RESEND_API_KEY = "re_test_key";
  process.env.AUTH_FROM_EMAIL = "code@example.com";
  assert.equal(mailConfigured(), false);

  process.env.REG_RU_SMTP_HOST = "  mail.hosting.reg.ru \n";
  process.env.REG_RU_SMTP_PORT = '"587"';
  process.env.REG_RU_SMTP_USER = " code@example.com ";
  process.env.REG_RU_SMTP_PASSWORD = "smtp-secret-value";
  process.env.AUTH_FROM_EMAIL = '"МойКадр <code@example.com>"\r\n';
  assert.equal(mailConfigured(), true);
  assert.equal(authFromEmail(), "МойКадр <code@example.com>");
  assert.equal(regRuSmtpConfig()?.host, "mail.hosting.reg.ru");
  assert.equal(regRuSmtpConfig()?.port, 587);
  assert.equal(smtpSecurity(465), "tls");
  assert.equal(smtpSecurity(587), "starttls");
});

test("письмо содержит ссылку и код и не содержит пароль ящика", () => {
  const url = "https://mojkadr.example/api/auth/confirm?token=abc";
  const letter = verificationLetter("654321", url);
  assert.match(letter.subject, /МойКадр/);
  assert.match(letter.text, /654321/);
  assert.match(letter.text, /https:\/\/mojkadr\.example\/api\/auth\/confirm\?token=abc/);
  assert.match(letter.text, /не подтверждена/);
  assert.match(letter.html, /654321/);
  assert.match(letter.html, /href="https:\/\/mojkadr\.example\/api\/auth\/confirm\?token=abc"/);
  assert.match(letter.html, /Подтвердить почту/);
  assert.match(letter.text, /На это письмо отвечать не надо/);
  assert.match(letter.text, /support@мой-кадр\.рф/);
  assert.match(letter.html, /На это письмо отвечать не надо/);
  assert.match(letter.html, /support@мой-кадр\.рф/);
  assert.match(letter.html, /mailto:support@xn----8sbmrgjov\.xn--p1ai/);
  assert.equal(letter.html.includes("<script"), false);
  assert.equal(letter.text.includes("smtp-secret-value"), false);

  const hostile = verificationLetter("<img src=x onerror=alert(1)>", "javascript:alert(1)");
  assert.equal(hostile.html.includes("<img"), false);
  assert.equal(hostile.html.includes("javascript:"), false);
  assert.match(hostile.html, /&lt;img/);

  const raw = buildVerificationMessage({
    from: "МойКадр <code@example.com>",
    to: "buyer@example.com",
    letter,
  });
  assert.match(raw, /Subject:/);
  assert.equal(raw.includes("smtp-secret-value"), false);
  assert.equal(raw.includes("654321"), false);
  assert.ok(raw.includes(Buffer.from(letter.text, "utf8").toString("base64").slice(0, 40)));
  assert.equal(dotStuff("привет\r\n.скрытая строка\r\n"), "привет\r\n..скрытая строка\r\n");
});

test("письмо уходит по SMTP REG.RU и не вызывает Resend", async () => {
  useSmtpEnv();
  const logs = silenceLogs();
  let fetched = false;
  globalThis.fetch = async () => {
    fetched = true;
    throw new Error("resend");
  };
  const fake = new FakeSmtp(acceptedDialogue());
  const result = await sendVerifyCode(
    "buyer@example.com",
    "123456",
    "https://mojkadr.example/api/auth/confirm?token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    fake,
  );
  assert.deepEqual(result, { ok: true });
  assert.equal(fetched, false);
  assert.equal(fake.closed, true);
  const wire = fake.sent.join("");
  const authAt = wire.indexOf("AUTH LOGIN");
  const startAt = wire.indexOf("STARTTLS");
  assert.ok(startAt >= 0 && startAt < authAt);
  assert.equal(fake.tlsAt !== null && fake.tlsAt <= fake.sent.findIndex((line) => line.startsWith("AUTH")), true);
  assert.match(wire, /MAIL FROM:<code@example.com>/);
  assert.match(wire, /RCPT TO:<buyer@example.com>/);
  assert.equal(wire.includes("smtp-secret-value"), false);
  assert.equal(wire.includes("api.resend.com"), false);
  assert.equal(logs.join("\n").includes("smtp-secret-value"), false);
  assert.equal(logs.join("\n").includes("123456"), false);
  assert.equal(logs.join("\n").includes("buyer@example.com"), false);
  assert.match(logs.join("\n"), /"step":"smtp.auth-result"/);
  assert.match(logs.join("\n"), /"smtpHost":"mail.hosting.reg.ru"/);
});

test("без STARTTLS пароль не отправляется", async () => {
  useSmtpEnv();
  silenceLogs();
  const fake = new FakeSmtp([
    { code: 220, text: "ready" },
    { code: 250, text: "mojkadr\nPIPELINING" },
  ]);
  const result = await deliverSmtpMail(
    fake,
    regRuSmtpConfig()!,
    "Subject: no\r\n\r\n",
    "buyer@example.com",
  );
  assert.deepEqual(result, { ok: false, reason: "network" });
  assert.equal(fake.sent.some((line) => line.startsWith("AUTH")), false);
  assert.equal(fake.sent.join("").includes("smtp-secret-value"), false);
});

test("ошибки логина, адреса, квоты и сети не становятся успехом и не светят секрет", async () => {
  const secret = "owner-secret-pass";
  assert.equal(classifySmtpFailure(535, `authentication failed for ${secret}`), "unauthorized");
  assert.equal(classifySmtpFailure(550, "sender address rejected"), "invalid_from");
  assert.equal(classifySmtpFailure(452, "quota exceeded"), "quota");
  assert.equal(classifySmtpFailure(450, "try again"), "network");
  const shown = verifyMailErrorMessage("unauthorized");
  assert.match(shown, /Аккаунт не создан/);
  assert.match(shown, /REG\.RU/);
  assert.equal(shown.includes(secret), false);
  assert.equal(shown.toLowerCase().includes("resend"), false);

  useSmtpEnv();
  process.env.REG_RU_SMTP_PASSWORD = secret;
  const logs = silenceLogs();
  const fake = new FakeSmtp([
    { code: 220, text: "ready" },
    { code: 250, text: "STARTTLS" },
    { code: 220, text: "go" },
    { code: 250, text: "ok" },
    { code: 334, text: "user" },
    { code: 334, text: "pass" },
    { code: 535, text: `authentication failed for ${secret}` },
  ]);
  assert.deepEqual(await deliverSmtpMail(fake, regRuSmtpConfig()!, "Subject: no\r\n\r\n", "buyer@example.com"), {
    ok: false,
    reason: "unauthorized",
  });
  const leaked = `${logs.join("\n")}`;
  assert.equal(leaked.includes(secret), false);
  assert.equal(leaked.includes("buyer@example.com"), false);
  assert.match(leaked, /"reason":"unauthorized"/);
  assert.match(leaked, /"smtpCode":535/);
  assert.match(leaked, /"step":"smtp.auth-result"/);

  delete process.env.REG_RU_SMTP_PASSWORD;
  assert.deepEqual(
    await sendVerifyCode("buyer@example.com", "123456", "https://mojkadr.example/api/auth/confirm?token=abc"),
    { ok: false, reason: "not_configured" },
  );
});
