const AUTH_LOG_PREFIX = "[mojkadr-auth]";
const MAX_SMTP_TEXT = 300;

const SECRET_ENV_KEYS = [
  "REG_RU_SMTP_PASSWORD",
  "REG_RU_SMTP_USER",
  "AUTH_FROM_EMAIL",
  "FAL_KEY",
  "ADMIN_PASSWORD",
  "STUB_CHECKOUT_PASSWORD",
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
  "RESEND_API_KEY",
] as const;

export type AuthLogFields = {
  step: string;
  mailboxFound?: boolean;
  mailboxDomain?: string | null;
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpUserSet?: boolean;
  smtpPasswordSet?: boolean;
  smtpFromSet?: boolean;
  smtpCode?: number | null;
  smtpText?: string | null;
  reason?: string | null;
  mode?: "login" | "register" | "confirm" | "verify" | "resend";
};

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

/** Domain only. Local part never goes to the log. */
export function mailboxDomain(email: string | null | undefined): string | null {
  if (!email) return null;
  const normalized = email.trim().toLowerCase();
  const at = normalized.lastIndexOf("@");
  if (at <= 0 || at === normalized.length - 1) return null;
  const domain = normalized.slice(at + 1).replace(/[^a-z0-9.-]/g, "");
  return domain || null;
}

export function smtpPresence(): {
  smtpHost: string | null;
  smtpPort: number | null;
  smtpUserSet: boolean;
  smtpPasswordSet: boolean;
  smtpFromSet: boolean;
} {
  const host = unwrapEnv(process.env.REG_RU_SMTP_HOST);
  const portRaw = unwrapEnv(process.env.REG_RU_SMTP_PORT);
  const port = Number(portRaw);
  return {
    smtpHost: host || null,
    smtpPort: Number.isInteger(port) && port > 0 ? port : null,
    smtpUserSet: unwrapEnv(process.env.REG_RU_SMTP_USER).length > 0,
    smtpPasswordSet: unwrapEnv(process.env.REG_RU_SMTP_PASSWORD).length > 0,
    smtpFromSet: unwrapEnv(process.env.AUTH_FROM_EMAIL).length > 0,
  };
}

function redactSecrets(text: string): string {
  let out = text;
  for (const key of SECRET_ENV_KEYS) {
    const value = unwrapEnv(process.env[key]);
    if (value.length >= 4) out = out.split(value).join("[redacted]");
  }
  return out;
}

/** SMTP reply text with addresses cut to domain and secret values removed. */
export function sanitizeSmtpText(text: string | null | undefined): string | null {
  if (text == null) return null;
  let out = String(text).replace(/\r/g, "");
  out = redactSecrets(out);
  out = out.replace(/[^\s<>"]+@([^\s<>"]+)/g, "@$1");
  out = out.replace(/\b\d{6}\b/g, "[code]");
  out = out.replace(/\b[A-Za-z0-9_-]{43,}\b/g, "[token]");
  if (out.length > MAX_SMTP_TEXT) out = out.slice(0, MAX_SMTP_TEXT);
  return out;
}

function safeFields(fields: AuthLogFields): Record<string, unknown> {
  const smtp = smtpPresence();
  const payload: Record<string, unknown> = {
    step: fields.step,
    smtpHost: fields.smtpHost !== undefined ? fields.smtpHost : smtp.smtpHost,
    smtpPort: fields.smtpPort !== undefined ? fields.smtpPort : smtp.smtpPort,
    smtpUserSet: fields.smtpUserSet ?? smtp.smtpUserSet,
    smtpPasswordSet: fields.smtpPasswordSet ?? smtp.smtpPasswordSet,
    smtpFromSet: fields.smtpFromSet ?? smtp.smtpFromSet,
  };
  if (fields.mode) payload.mode = fields.mode;
  if (fields.mailboxFound !== undefined) payload.mailboxFound = fields.mailboxFound;
  if (fields.mailboxDomain !== undefined) payload.mailboxDomain = fields.mailboxDomain;
  if (fields.smtpCode !== undefined) payload.smtpCode = fields.smtpCode;
  if (fields.smtpText !== undefined) payload.smtpText = sanitizeSmtpText(fields.smtpText);
  if (fields.reason !== undefined) payload.reason = fields.reason;
  return payload;
}

export function logAuth(fields: AuthLogFields, level: "info" | "error" = "info"): void {
  const line = `${AUTH_LOG_PREFIX} ${JSON.stringify(safeFields(fields))}`;
  if (level === "error") console.error(line);
  else console.info(line);
}
