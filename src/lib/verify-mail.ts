const RESEND_EMAILS_URL = "https://api.resend.com/emails";
const SEND_TIMEOUT_MS = 12_000;

const ACCOUNT_NOT_CREATED = "Не удалось отправить письмо с кодом. Аккаунт не создан.";
const SEND_AGAIN_FAILED = "Не удалось отправить письмо ещё раз.";

const HINTS = {
  sandbox:
    "Resend пока в тестовом режиме и отправляет письма только на почту владельца аккаунта. Подтвердите свой домен на resend.com/domains и укажите отправителя с этого домена.",
  domain:
    "Домен отправителя не подтверждён в Resend. Добавьте его на resend.com/domains, пропишите DNS-записи и дождитесь статуса Verified.",
  unauthorized:
    "Resend не принял ключ доступа. Создайте новый ключ в кабинете Resend и обновите его в настройках сайта.",
  invalid_from:
    "Адрес отправителя указан неверно. Нужна почта на домене, который уже подтверждён в Resend.",
  quota: "У Resend закончился лимит отправки. Проверьте тариф в кабинете Resend или подождите сброса лимита.",
  network: "Почтовый сервис не ответил. Попробуйте ещё раз через минуту.",
} as const;

export type MailFailureReason =
  | "not_configured"
  | "network"
  | "unauthorized"
  | "sandbox"
  | "domain"
  | "invalid_from"
  | "quota"
  | "unreadable"
  | "rejected";

export type MailSendResult = { ok: true } | { ok: false; reason: MailFailureReason };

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

export function resendApiKey(): string {
  let key = unwrapEnv(process.env.RESEND_API_KEY);
  if (/^bearer\s+/i.test(key)) key = key.replace(/^bearer\s+/i, "").trim();
  return key;
}

export function authFromEmail(): string {
  return unwrapEnv(process.env.AUTH_FROM_EMAIL);
}

export function mailConfigured(): boolean {
  return Boolean(resendApiKey() && authFromEmail());
}

export function classifyResendFailure(status: number, name: string, message: string): MailFailureReason {
  const code = name.trim().toLowerCase();
  const text = message.toLowerCase();

  if (text.includes("only send testing emails") || text.includes("your own email address")) return "sandbox";
  if (text.includes("is not verified") || text.includes("verify your domain")) return "domain";
  if (code === "invalid_from_address" || text.includes("invalid `from`") || text.includes("invalid from")) {
    return "invalid_from";
  }
  if (
    code === "missing_api_key" ||
    code === "restricted_api_key" ||
    code === "suspended_api_key" ||
    text.includes("api key is invalid") ||
    text.includes("missing api key") ||
    text.includes("api key is not active") ||
    text.includes("this api key is suspended") ||
    status === 401
  ) {
    return "unauthorized";
  }
  if (
    code === "daily_quota_exceeded" ||
    code === "monthly_quota_exceeded" ||
    code === "rate_limit_exceeded" ||
    text.includes("sending quota") ||
    status === 429
  ) {
    return "quota";
  }
  if (code === "not_found" || status === 404) return "rejected";
  if (status === 422 && (text.includes("`from`") || /\bfrom\b/.test(text))) return "invalid_from";
  if (status >= 500) return "network";
  return "rejected";
}

export function verifyMailErrorMessage(reason: MailFailureReason, repeat = false): string {
  const base = repeat ? SEND_AGAIN_FAILED : ACCOUNT_NOT_CREATED;
  const hint = reason in HINTS ? HINTS[reason as keyof typeof HINTS] : "";
  return hint ? `${base} ${hint}` : base;
}

type ParsedError = { json: boolean; name: string; message: string };

async function parseResendError(response: Response): Promise<ParsedError> {
  let raw = "";
  try {
    raw = (await response.text()).slice(0, 2000);
  } catch {
    return { json: false, name: "", message: "" };
  }
  try {
    const parsed = JSON.parse(raw) as { name?: unknown; message?: unknown };
    if (!parsed || typeof parsed !== "object") return { json: false, name: "", message: "" };
    return {
      json: true,
      name: typeof parsed.name === "string" ? parsed.name : "",
      message: typeof parsed.message === "string" ? parsed.message : "",
    };
  } catch {
    return { json: false, name: "", message: "" };
  }
}

function safeErrorName(name: string): string | undefined {
  return /^[a-z0-9_]{1,64}$/i.test(name) ? name : undefined;
}

function logSendFailure(details: { reason: MailFailureReason; status?: number; error?: string }) {
  console.error("[verify-mail] send failed", details);
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** HTML letter with a code that selects in one click, plus a plain-text fallback. */
export function verificationLetter(code: string): { subject: string; text: string; html: string } {
  const safe = escapeHtml(code);
  const subject = "Код для входа в МойКадр";
  const text = [
    "МойКадр",
    "",
    `Код подтверждения: ${code}`,
    "",
    "В письме нажмите на код, чтобы выделить его целиком, и скопируйте.",
    "Он действует 20 минут. Если вы не регистрировались, удалите это письмо.",
  ].join("\n");
  const html = `<!DOCTYPE html>
<html lang="ru">
<body style="margin:0;padding:0;background:#faf6f4;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">Код ${safe}. Действует 20 минут.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#faf6f4;">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #eadfd9;border-radius:24px;">
          <tr>
            <td style="padding:32px 32px 0;font-family:Georgia,'Times New Roman',serif;font-size:26px;line-height:1.2;color:#2b2220;">МойКадр</td>
          </tr>
          <tr>
            <td style="padding:12px 32px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:16px;line-height:1.5;color:#2b2220;">Код для подтверждения почты. Он действует 20 минут.</td>
          </tr>
          <tr>
            <td align="center" style="padding:24px 32px 8px;">
              <div style="display:inline-block;background:#faf6f4;border:1px solid #eadfd9;border-radius:16px;padding:18px 28px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:34px;line-height:1;letter-spacing:8px;color:#2b2220;user-select:all;-webkit-user-select:all;-moz-user-select:all;cursor:pointer;">${safe}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 32px 32px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:14px;line-height:1.5;color:#73645f;">Нажмите на код, чтобы выделить его целиком, и скопируйте. Если вы не регистрировались в МойКадр, просто удалите это письмо.</td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  return { subject, text, html };
}

export async function sendVerifyCode(to: string, code: string): Promise<MailSendResult> {
  const key = resendApiKey();
  const from = authFromEmail();
  if (!key || !from) return { ok: false, reason: "not_configured" };

  let response: Response;
  try {
    response = await fetch(RESEND_EMAILS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        ...verificationLetter(code),
      }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
  } catch {
    logSendFailure({ reason: "network" });
    return { ok: false, reason: "network" };
  }

  if (response.ok) return { ok: true };

  const parsed = await parseResendError(response);
  const reason = parsed.json ? classifyResendFailure(response.status, parsed.name, parsed.message) : response.status >= 500 ? "network" : "unreadable";
  logSendFailure({
    reason,
    status: response.status,
    error: safeErrorName(parsed.name),
  });
  return { ok: false, reason };
}
