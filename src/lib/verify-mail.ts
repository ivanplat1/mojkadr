import net from "node:net";
import tls from "node:tls";

import { logAuth, mailboxDomain } from "./auth-log";
import { validEmail } from "./input";

const SEND_TIMEOUT_MS = 12_000;

const ACCOUNT_NOT_CREATED = "Не удалось отправить письмо с кодом. Аккаунт не создан.";
const SEND_AGAIN_FAILED = "Не удалось отправить письмо ещё раз.";

const HINTS = {
  unauthorized: "REG.RU не принял логин или пароль ящика. Проверьте почтовые настройки сайта.",
  invalid_from: "Адрес отправителя не принят. Нужна почта того же ящика REG.RU.",
  quota: "У ящика REG.RU закончился лимит отправки. Проверьте квоту в кабинете почты.",
  network: "Почтовый сервер не ответил. Попробуйте ещё раз через минуту.",
  rejected: "Почтовый сервер не принял письмо.",
} as const;

export type MailFailureReason =
  | "not_configured"
  | "network"
  | "unauthorized"
  | "invalid_from"
  | "quota"
  | "unreadable"
  | "rejected";

export type MailSendResult = { ok: true } | { ok: false; reason: MailFailureReason };

export type SmtpConfig = {
  host: string;
  port: number;
  user: string;
  password: string;
  from: string;
};

export type SmtpReply = { code: number; text: string };

export interface SmtpSession {
  read(): Promise<SmtpReply>;
  write(data: string): void;
  startTls(): Promise<void>;
  close(): void;
}

function unwrapEnv(value: string | undefined): string {
  if (!value) return "";
  let text = value.replace(/[\r\n]+/g, "").trim();
  if (text.length >= 2) {
    const quote = text[0];
    if ((quote === '"' || quote === "'") && text.endsWith(quote)) {
      text = text.slice(1, -1).trim();
    }
  }
  return text;
}

export function mailboxAddress(from: string): string | null {
  const source = from.replace(/[\r\n]+/g, "").trim();
  const angle = source.match(/<([^<>\s]+)>/);
  const candidate = (angle?.[1] ?? source).trim();
  if (!validEmail(candidate)) return null;
  return candidate;
}

/** 465 — сразу TLS. Остальные порты, включая 587, требуют STARTTLS до логина. */
export function smtpSecurity(port: number): "tls" | "starttls" {
  return port === 465 ? "tls" : "starttls";
}

export function regRuSmtpConfig(): SmtpConfig | null {
  const host = unwrapEnv(process.env.REG_RU_SMTP_HOST);
  const portRaw = unwrapEnv(process.env.REG_RU_SMTP_PORT);
  const user = unwrapEnv(process.env.REG_RU_SMTP_USER);
  const password = unwrapEnv(process.env.REG_RU_SMTP_PASSWORD);
  const from = unwrapEnv(process.env.AUTH_FROM_EMAIL);
  if (!host || !user || !password || !from) return null;
  if (!/^[A-Za-z0-9.-]{1,253}$/.test(host) || host.includes("..")) return null;
  if (/[\r\n]/.test(user) || user.length > 254) return null;
  const port = Number(portRaw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  if (!mailboxAddress(from)) return null;
  return { host, port, user, password, from };
}

export function authFromEmail(): string {
  return unwrapEnv(process.env.AUTH_FROM_EMAIL);
}

export function mailConfigured(): boolean {
  return regRuSmtpConfig() !== null;
}

export function classifySmtpFailure(code: number, text: string): MailFailureReason {
  const lower = text.toLowerCase();
  if (
    code === 535 ||
    code === 534 ||
    lower.includes("authentication") ||
    lower.includes("auth failed") ||
    lower.includes("invalid login")
  ) {
    return "unauthorized";
  }
  if (
    code === 452 ||
    code === 552 ||
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("too many") ||
    lower.includes("mailbox full")
  ) {
    return "quota";
  }
  if (
    lower.includes("sender") ||
    lower.includes("from address") ||
    lower.includes("invalid from") ||
    (code === 553 && lower.includes("from")) ||
    (code === 550 && lower.includes("from"))
  ) {
    return "invalid_from";
  }
  if (code >= 500) return "rejected";
  if (code >= 400) return "network";
  return "unreadable";
}

export function verifyMailErrorMessage(reason: MailFailureReason, repeat = false): string {
  const base = repeat ? SEND_AGAIN_FAILED : ACCOUNT_NOT_CREATED;
  const hint = reason in HINTS ? HINTS[reason as keyof typeof HINTS] : "";
  return hint ? `${base} ${hint}` : base;
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function safeHttpUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Письмо со ссылкой и кодом. Пока покупатель не откроет ссылку и не введёт код, ящик не подтверждён. */
export function verificationLetter(code: string, confirmUrl: string): { subject: string; text: string; html: string } {
  const safeCode = escapeHtml(code);
  const safeUrl = safeHttpUrl(confirmUrl);
  const href = safeUrl ? escapeHtml(safeUrl) : "";
  const subject = "Подтвердите почту в МойКадр";
  const text = [
    "МойКадр",
    "",
    "Подтвердите почту: откройте ссылку или введите код на сайте.",
    safeUrl ? `Ссылка: ${safeUrl}` : "Ссылка в этом письме не собралась. Введите код на сайте.",
    `Код подтверждения: ${code}`,
    "",
    "Ссылка и код действуют 20 минут. Пока вы не откроете ссылку или не введёте код, почта не подтверждена.",
    "Если вы не регистрировались, удалите это письмо.",
    "",
    "На это письмо отвечать не надо. По вопросам обращайтесь на support@мой-кадр.рф.",
  ].join("\n");
  const linkBlock = href
    ? `<tr>
            <td align="center" style="padding:8px 32px 8px;">
              <a href="${href}" style="display:inline-block;background:#9a3d4a;color:#ffffff;text-decoration:none;border-radius:999px;padding:14px 28px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:16px;line-height:1;">Подтвердить почту</a>
            </td>
          </tr>`
    : "";
  const html = `<!DOCTYPE html>
<html lang="ru">
<body style="margin:0;padding:0;background:#faf6f4;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">Код ${safeCode}. Ссылка действует 20 минут.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#faf6f4;">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #eadfd9;border-radius:24px;">
          <tr>
            <td style="padding:32px 32px 0;font-family:Georgia,'Times New Roman',serif;font-size:26px;line-height:1.2;color:#2b2220;">МойКадр</td>
          </tr>
          <tr>
            <td style="padding:12px 32px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:16px;line-height:1.5;color:#2b2220;">Откройте ссылку или введите код. Пока вы этого не сделаете, почта не подтверждена. Ссылка и код действуют 20 минут.</td>
          </tr>
          ${linkBlock}
          <tr>
            <td align="center" style="padding:24px 32px 8px;">
              <div style="display:inline-block;background:#faf6f4;border:1px solid #eadfd9;border-radius:16px;padding:18px 28px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:34px;line-height:1;letter-spacing:8px;color:#2b2220;user-select:all;-webkit-user-select:all;-moz-user-select:all;cursor:pointer;">${safeCode}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 32px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:14px;line-height:1.5;color:#73645f;">Нажмите на код, чтобы выделить его целиком, и скопируйте. Если вы не регистрировались в МойКадр, просто удалите это письмо.</td>
          </tr>
          <tr>
            <td style="padding:0 32px 32px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:14px;line-height:1.5;color:#73645f;">На это письмо отвечать не надо. По вопросам обращайтесь на <a href="mailto:support@xn----8sbmrgjov.xn--p1ai" style="color:#9a3d4a;">support@мой-кадр.рф</a>.</td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  return { subject, text, html };
}

function encodeHeader(value: string): string {
  const clean = value.replace(/[\r\n]+/g, "");
  if (/^[\x20-\x7E]*$/.test(clean)) return clean;
  return `=?UTF-8?B?${Buffer.from(clean, "utf8").toString("base64")}?=`;
}

function chunkBase64(value: string): string {
  return Buffer.from(value, "utf8")
    .toString("base64")
    .replace(/.{1,76}/g, (line) => `${line}\r\n`)
    .trimEnd();
}

export function dotStuff(raw: string): string {
  const normalized = raw.replace(/\r?\n/g, "\r\n");
  const stuffed = normalized
    .split("\r\n")
    .map((line) => (line.startsWith(".") ? `.${line}` : line))
    .join("\r\n");
  return stuffed.endsWith("\r\n") ? stuffed : `${stuffed}\r\n`;
}

export function buildVerificationMessage(input: {
  from: string;
  to: string;
  letter: { subject: string; text: string; html: string };
}): string {
  const fromAddr = mailboxAddress(input.from);
  const toAddr = mailboxAddress(input.to);
  if (!fromAddr || !toAddr) throw new Error("bad-address");
  const boundary = `mk-${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;
  const fromHeader = input.from.includes("<")
    ? `${encodeHeader(input.from.replace(/<[^>]*>/, "").trim())} <${fromAddr}>`
    : fromAddr;
  const lines = [
    `From: ${fromHeader}`,
    `To: ${toAddr}`,
    `Subject: ${encodeHeader(input.letter.subject)}`,
    "MIME-Version: 1.0",
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${Date.now().toString(16)}.${Math.random().toString(16).slice(2)}@mojkadr>`,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    chunkBase64(input.letter.text),
    "",
    `--${boundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    chunkBase64(input.letter.html),
    "",
    `--${boundary}--`,
    "",
  ];
  return dotStuff(lines.join("\r\n"));
}

function logSendFailure(details: {
  reason: MailFailureReason;
  status?: number;
  text?: string;
  step?: string;
  to?: string;
  host?: string;
  port?: number;
}) {
  logAuth(
    {
      step: details.step ?? "smtp.fail",
      mailboxDomain: mailboxDomain(details.to),
      smtpHost: details.host ?? undefined,
      smtpPort: details.port ?? undefined,
      smtpCode: details.status ?? null,
      smtpText: details.text ?? null,
      reason: details.reason,
    },
    "error",
  );
}

function ehloOffersStartTls(text: string): boolean {
  return text.split(/\r?\n/).some((line) => line.trim().toUpperCase() === "STARTTLS");
}

export async function deliverSmtpMail(
  session: SmtpSession,
  config: SmtpConfig,
  rawMessage: string,
  to: string,
): Promise<MailSendResult> {
  const from = mailboxAddress(config.from);
  const recipient = mailboxAddress(to);
  if (!from || !recipient) {
    logSendFailure({ reason: "invalid_from", step: "smtp.address", to, host: config.host, port: config.port });
    return { ok: false, reason: "invalid_from" };
  }

  const note = (step: string, reply: SmtpReply) => {
    logAuth({
      step,
      mailboxDomain: mailboxDomain(to),
      smtpHost: config.host,
      smtpPort: config.port,
      smtpCode: reply.code,
      smtpText: reply.text,
    });
  };

  const fail = (reply: SmtpReply, fallback: MailFailureReason = "rejected", step = "smtp.fail"): MailSendResult => {
    const reason = reply.code >= 200 && reply.code < 400 ? fallback : classifySmtpFailure(reply.code, reply.text);
    logSendFailure({ reason, status: reply.code, text: reply.text, step, to, host: config.host, port: config.port });
    return { ok: false, reason };
  };

  try {
    const greeting = await session.read();
    note("smtp.greeting", greeting);
    if (greeting.code !== 220) return fail(greeting, "network", "smtp.greeting");

    session.write("EHLO mojkadr\r\n");
    let hello = await session.read();
    note("smtp.ehlo", hello);
    if (hello.code !== 250) return fail(hello, "network", "smtp.ehlo");

    if (smtpSecurity(config.port) === "starttls") {
      if (!ehloOffersStartTls(hello.text)) {
        logSendFailure({
          reason: "network",
          step: "smtp.starttls",
          text: hello.text,
          status: hello.code,
          to,
          host: config.host,
          port: config.port,
        });
        return { ok: false, reason: "network" };
      }
      session.write("STARTTLS\r\n");
      const ready = await session.read();
      note("smtp.starttls", ready);
      if (ready.code !== 220) return fail(ready, "network", "smtp.starttls");
      await session.startTls();
      session.write("EHLO mojkadr\r\n");
      hello = await session.read();
      note("smtp.ehlo-tls", hello);
      if (hello.code !== 250) return fail(hello, "network", "smtp.ehlo-tls");
    }

    session.write("AUTH LOGIN\r\n");
    const userPrompt = await session.read();
    note("smtp.auth", userPrompt);
    if (userPrompt.code !== 334) return fail(userPrompt, "rejected", "smtp.auth");
    session.write(`${Buffer.from(config.user, "utf8").toString("base64")}\r\n`);
    const passPrompt = await session.read();
    note("smtp.auth-user", passPrompt);
    if (passPrompt.code !== 334) return fail(passPrompt, "rejected", "smtp.auth-user");
    session.write(`${Buffer.from(config.password, "utf8").toString("base64")}\r\n`);
    const auth = await session.read();
    note("smtp.auth-result", auth);
    if (auth.code !== 235) return fail(auth, "rejected", "smtp.auth-result");

    session.write(`MAIL FROM:<${from}>\r\n`);
    const mailed = await session.read();
    note("smtp.mail-from", mailed);
    if (mailed.code !== 250) return fail(mailed, "rejected", "smtp.mail-from");

    session.write(`RCPT TO:<${recipient}>\r\n`);
    const accepted = await session.read();
    note("smtp.rcpt", accepted);
    if (accepted.code !== 250 && accepted.code !== 251) return fail(accepted, "rejected", "smtp.rcpt");

    session.write("DATA\r\n");
    const data = await session.read();
    note("smtp.data", data);
    if (data.code !== 354) return fail(data, "rejected", "smtp.data");

    session.write(`${rawMessage}.\r\n`);
    const queued = await session.read();
    note("smtp.queued", queued);
    if (queued.code !== 250) return fail(queued, "rejected", "smtp.queued");

    try {
      session.write("QUIT\r\n");
    } catch {
      // Письмо уже принято.
    }
    logAuth({
      step: "smtp.sent",
      mailboxDomain: mailboxDomain(to),
      smtpHost: config.host,
      smtpPort: config.port,
      smtpCode: queued.code,
      smtpText: queued.text,
    });
    return { ok: true };
  } catch {
    logSendFailure({ reason: "network", step: "smtp.network", to, host: config.host, port: config.port });
    return { ok: false, reason: "network" };
  } finally {
    try {
      session.close();
    } catch {
      // Сокет уже закрыт.
    }
  }
}

class NodeSmtpSession implements SmtpSession {
  private buffer = "";
  private socket: net.Socket;
  private waiter: {
    resolve: (reply: SmtpReply) => void;
    reject: (error: Error) => void;
    timer: NodeJS.Timeout;
  } | null = null;

  constructor(
    socket: net.Socket,
    private readonly host: string,
  ) {
    this.socket = socket;
    this.attach(socket);
  }

  private attach(socket: net.Socket) {
    socket.setEncoding("utf8");
    socket.on("data", (chunk: string) => {
      this.buffer += chunk;
      this.pump();
    });
    socket.on("error", (error) => this.fail(error instanceof Error ? error : new Error("socket")));
    socket.on("end", () => this.fail(new Error("closed")));
  }

  private detach(socket: net.Socket) {
    socket.removeAllListeners("data");
    socket.removeAllListeners("error");
    socket.removeAllListeners("end");
  }

  write(data: string) {
    this.socket.write(data);
  }

  read(): Promise<SmtpReply> {
    if (this.waiter) return Promise.reject(new Error("busy"));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.fail(new Error("timeout")), SEND_TIMEOUT_MS);
      this.waiter = { resolve, reject, timer };
      this.pump();
    });
  }

  async startTls(): Promise<void> {
    const plain = this.socket;
    this.detach(plain);
    const secure = await new Promise<tls.TLSSocket>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("timeout")), SEND_TIMEOUT_MS);
      const sock = tls.connect({ socket: plain, servername: this.host }, () => {
        clearTimeout(timer);
        resolve(sock);
      });
      sock.once("error", (error) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error("tls"));
      });
    });
    this.socket = secure;
    this.buffer = "";
    this.attach(secure);
  }

  close() {
    this.socket.end();
  }

  private fail(error: Error) {
    const waiter = this.waiter;
    this.waiter = null;
    if (waiter) {
      clearTimeout(waiter.timer);
      waiter.reject(error);
    }
    this.socket.destroy();
  }

  private pump() {
    const waiter = this.waiter;
    if (!waiter) return;
    const lines: string[] = [];
    let code = 0;
    while (true) {
      const nl = this.buffer.indexOf("\n");
      if (nl < 0) return;
      let line = this.buffer.slice(0, nl);
      this.buffer = this.buffer.slice(nl + 1);
      if (line.endsWith("\r")) line = line.slice(0, -1);
      const match = /^(\d{3})([ -])(.*)$/.exec(line);
      if (!match) {
        this.fail(new Error("unreadable"));
        return;
      }
      code = Number(match[1]);
      lines.push(match[3]);
      if (match[2] === " ") {
        clearTimeout(waiter.timer);
        this.waiter = null;
        waiter.resolve({ code, text: lines.join("\n") });
        return;
      }
    }
  }
}

export async function openSmtpSession(config: Pick<SmtpConfig, "host" | "port">): Promise<SmtpSession> {
  const socket = await new Promise<net.Socket>((resolve, reject) => {
    const timer = setTimeout(() => {
      sock.destroy();
      reject(new Error("timeout"));
    }, SEND_TIMEOUT_MS);
    const finish = (error?: Error) => {
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(sock);
    };
    const sock =
      smtpSecurity(config.port) === "tls"
        ? tls.connect({ host: config.host, port: config.port, servername: config.host }, () => finish())
        : net.connect({ host: config.host, port: config.port }, () => finish());
    sock.once("error", (error) => finish(error instanceof Error ? error : new Error("socket")));
  });
  return new NodeSmtpSession(socket, config.host);
}

export async function sendVerifyCode(
  to: string,
  code: string,
  confirmUrl: string,
  session?: SmtpSession,
): Promise<MailSendResult> {
  const config = regRuSmtpConfig();
  logAuth({
    step: "smtp.config",
    mailboxDomain: mailboxDomain(to),
  });
  if (!config) {
    logSendFailure({ reason: "not_configured", step: "smtp.config", to });
    return { ok: false, reason: "not_configured" };
  }
  if (!mailboxAddress(to) || !safeHttpUrl(confirmUrl)) {
    logSendFailure({ reason: "rejected", step: "smtp.input", to, host: config.host, port: config.port });
    return { ok: false, reason: "rejected" };
  }

  let raw: string;
  try {
    raw = buildVerificationMessage({
      from: config.from,
      to,
      letter: verificationLetter(code, confirmUrl),
    });
  } catch {
    logSendFailure({ reason: "invalid_from", step: "smtp.message", to, host: config.host, port: config.port });
    return { ok: false, reason: "invalid_from" };
  }

  logAuth({
    step: "smtp.connect",
    mailboxDomain: mailboxDomain(to),
    smtpHost: config.host,
    smtpPort: config.port,
  });
  const live = session ?? (await openSmtpSession(config).catch(() => null));
  if (!live) {
    logSendFailure({ reason: "network", step: "smtp.connect", to, host: config.host, port: config.port });
    return { ok: false, reason: "network" };
  }
  return deliverSmtpMail(live, config, raw, to);
}
