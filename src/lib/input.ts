const EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"];
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", ""];

export const MAX_FILE_BYTES = 8 * 1024 * 1024;
export const MIN_PASSWORD_LEN = 8;
export const MAX_PASSWORD_LEN = 128;

export type IncomingFile = {
  name: string;
  type: string;
  size: number;
};

export function validEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

const GMAIL_DOMAINS = new Set(["gmail.com", "googlemail.com"]);

/**
 * Yandex Mail domains. This repo did not already list them.
 * `.` and `-` in the local part are the same character on each domain.
 * Domains are not folded into each other: ivan@yandex.ru and ivan@ya.ru stay distinct.
 * Usual country domains: by, kz, uz.
 */
const YANDEX_DOMAINS = new Set([
  "ya.ru",
  "yandex.by",
  "yandex.com",
  "yandex.kz",
  "yandex.ru",
  "yandex.uz",
]);

/**
 * Mailbox identity used for signup, login, and the welcome gift.
 * Canonical Yandex form uses "-": ivan.ivanov and ivan-ivanov both become ivan-ivanov.
 * Plus-tags are removed for every provider. Gmail dots are removed and googlemail.com
 * becomes gmail.com. Other providers keep dots.
 */
export function canonicalEmail(email: string): string {
  const normalized = normalizeEmail(email);
  const at = normalized.indexOf("@");
  if (at <= 0 || at !== normalized.lastIndexOf("@") || at === normalized.length - 1) return normalized;

  let local = normalized.slice(0, at);
  let domain = normalized.slice(at + 1);
  const plus = local.indexOf("+");
  if (plus >= 0) local = local.slice(0, plus);

  if (GMAIL_DOMAINS.has(domain)) {
    local = local.replace(/\./g, "");
    domain = "gmail.com";
  } else if (YANDEX_DOMAINS.has(domain)) {
    local = local.replace(/\./g, "-");
  }

  return `${local}@${domain}`;
}

export const MAILBOX_TAKEN_MESSAGE = "Такой ящик уже есть. Войдите с паролем от него.";

export function sameMailbox(left: string, right: string): boolean {
  const canonical = canonicalEmail(left);
  return canonical === canonicalEmail(right) && validEmail(canonical);
}

type MailAccount = { email: string };

/** Exact stored address wins. Alias means the canonical mailbox matches a different stored string. */
export function mailboxCollision(accounts: readonly MailAccount[], typed: string): "exact" | "alias" | null {
  const canonical = canonicalEmail(typed);
  if (!validEmail(canonical)) return null;
  const normalized = normalizeEmail(typed);
  let exact = false;
  let alias = false;
  for (const account of accounts) {
    if (canonicalEmail(account.email) !== canonical) continue;
    if (normalizeEmail(account.email) === normalized) exact = true;
    else alias = true;
  }
  if (exact) return "exact";
  if (alias) return "alias";
  return null;
}

/** Повторная регистрация занятого ящика: просим войти и не отправляем письмо. */
export function registrationHold(accounts: readonly MailAccount[], typed: string): string | null {
  if (!mailboxCollision(accounts, typed)) return null;
  return MAILBOX_TAKEN_MESSAGE;
}

/**
 * One account whose stored address has this canonical form.
 * Several legacy accounts that collapse together match only the exact stored string,
 * so password lookup is not aimed at the wrong hash.
 */
export function findUserByMailbox<T extends MailAccount>(accounts: readonly T[], typed: string): T | undefined {
  const canonical = canonicalEmail(typed);
  if (!validEmail(canonical)) return undefined;
  const normalized = normalizeEmail(typed);
  const matches = accounts.filter((account) => canonicalEmail(account.email) === canonical);
  if (matches.length === 1) return matches[0];
  return matches.find((account) => normalizeEmail(account.email) === normalized);
}

export function validPassword(password: string): boolean {
  return password.length >= MIN_PASSWORD_LEN && password.length <= MAX_PASSWORD_LEN;
}

export function fileAllowed(file: IncomingFile): boolean {
  const name = file.name.toLowerCase();
  const extensionOk = EXTENSIONS.some((extension) => name.endsWith(extension));
  return extensionOk && TYPES.includes(file.type) && file.size > 0 && file.size <= MAX_FILE_BYTES;
}

function peopleWord(count: number): string {
  const abs = Math.abs(count) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return "человек";
  if (last === 1) return "человек";
  if (last >= 2 && last <= 4) return "человека";
  return "человек";
}

/** Ask the buyer to pick a count this look allows. Used before generation. */
export function peopleCountMessage(count: number, input: { min: number; max: number }): string | null {
  if (count >= input.min && count <= input.max) return null;
  if (input.min === input.max) {
    return `Этот образ рассчитан ровно на ${input.max} ${peopleWord(input.max)}. Выберите ${input.max} фото.`;
  }
  if (count < input.min) {
    return input.min === 1
      ? "Загрузите фото."
      : `Этот образ допускает от ${input.min} до ${input.max} ${peopleWord(input.max)}. Выберите от ${input.min} до ${input.max} фото.`;
  }
  return `Этот образ допускает не больше ${input.max} ${peopleWord(input.max)}. Выберите от ${input.min} до ${input.max} фото.`;
}

/** Count check used when photos are chosen and again before the prompt is sent. */
export function peopleLimitError(count: number, max: number): string | null {
  if (count > max) {
    return peopleCountMessage(count, { min: 1, max });
  }
  return null;
}

export function validateUpload(
  files: IncomingFile[],
  input: { min: number; max: number },
  consent: boolean,
): string | null {
  if (!consent) {
    return "Нужно подтвердить согласие изображённых на фотографии лиц на обработку изображения.";
  }
  const countError = peopleCountMessage(files.length, input);
  if (countError) return countError;
  if (files.some((file) => !fileAllowed(file))) {
    return "Подойдут JPG, PNG, WEBP и HEIC, каждое фото до 8 МБ.";
  }
  return null;
}

const ALLOWED_NEXT_PREFIXES = [
  "/gallery",
  "/pricing",
  "/templates",
  "/create/",
  "/g/",
  "/privacy",
  "/offer",
  "/legal",
];

export function safeNextPath(value: string | null | undefined): string {
  if (!value) return "/gallery";
  if (
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    return "/gallery";
  }

  try {
    const parsed = new URL(value, "http://localhost");
    if (parsed.origin !== "http://localhost") return "/gallery";
    if (!parsed.pathname.startsWith("/") || parsed.pathname.startsWith("//")) {
      return "/gallery";
    }
    if (parsed.pathname === "/") return "/";
    const allowed = ALLOWED_NEXT_PREFIXES.some((prefix) =>
      prefix.endsWith("/")
        ? parsed.pathname.startsWith(prefix)
        : parsed.pathname === prefix || parsed.pathname.startsWith(`${prefix}/`),
    );
    if (!allowed) return "/gallery";
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return "/gallery";
  }
}
