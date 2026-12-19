import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

import { MAX_VERIFY_ATTEMPTS, codesMatch, hashVerifyCode } from "./spend-guards";

/** Ссылка из письма. Открытие префетчем почтового клиента почту не подтверждает. */
export function linkOpenCounts(headers: { get(name: string): string | null }): boolean {
  const purpose = [
    headers.get("purpose"),
    headers.get("sec-purpose"),
    headers.get("x-purpose"),
    headers.get("x-moz"),
  ]
    .filter((part): part is string => Boolean(part))
    .join(" ")
    .toLowerCase();
  if (purpose.includes("prefetch") || purpose.includes("preview")) return false;
  return true;
}

export function newVerifyCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function newConfirmToken(): string {
  return randomBytes(32).toString("base64url");
}

export function validConfirmToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{43,80}$/.test(token);
}

export function hashConfirmToken(email: string, token: string): string {
  return createHash("sha256").update(`mojkadr-confirm-link:${email}:${token}`).digest("hex");
}

export function linkMatches(email: string, token: string, hash: string): boolean {
  if (!validConfirmToken(token) || !/^[0-9a-f]{64}$/.test(hash)) return false;
  const left = createHash("sha256").update(`mojkadr-confirm-link:${email}:${token}`).digest();
  const right = Buffer.from(hash, "hex");
  return timingSafeEqual(left, right);
}

export function challengeHashes(email: string, code: string, token: string): { codeHash: string; linkHash: string } {
  return {
    codeHash: hashVerifyCode(email, code),
    linkHash: hashConfirmToken(email, token),
  };
}

export type PendingChallenge = {
  email: string;
  codeHash: string;
  linkHash: string;
  expiresAt: number;
  attempts: number;
};

export type ConfirmAction =
  | { type: "idle" }
  | { type: "code"; email: string; code: string }
  | { type: "link"; token: string };

export type ConfirmStep =
  | {
      confirmed: false;
      reason: "idle" | "expired" | "mismatch" | "locked" | "missing";
      attempts: number;
      drop: boolean;
    }
  | { confirmed: true; method: "code" | "link"; at: string };

/** Почта подтверждена только отметкой времени после ссылки или кода. Письмо само по себе её не ставит. */
export function mailboxConfirmed(record: { emailVerifiedAt?: string | null } | null | undefined): boolean {
  const value = record?.emailVerifiedAt;
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return !Number.isNaN(Date.parse(trimmed));
}

/**
 * Покупатель ещё не подтвердил ящик, пока нет успешного шага.
 * Успех — только верный код или верная ссылка, пока срок жив и попытки кода не кончились.
 * Чужой токен попытки кода не сжигает.
 */
export function stepConfirmation(pending: PendingChallenge | null, action: ConfirmAction, now: number): ConfirmStep {
  if (!pending) return { confirmed: false, reason: "missing", attempts: 0, drop: false };
  if (action.type === "idle") {
    return { confirmed: false, reason: "idle", attempts: pending.attempts, drop: false };
  }
  if (!Number.isFinite(pending.expiresAt) || pending.expiresAt <= now) {
    return { confirmed: false, reason: "expired", attempts: pending.attempts, drop: true };
  }
  if (pending.attempts >= MAX_VERIFY_ATTEMPTS) {
    return { confirmed: false, reason: "locked", attempts: pending.attempts, drop: true };
  }

  if (action.type === "code") {
    const codeOk =
      codesMatch(pending.email, action.code, pending.codeHash) || codesMatch(action.email, action.code, pending.codeHash);
    if (!codeOk) {
      const attempts = pending.attempts + 1;
      return { confirmed: false, reason: "mismatch", attempts, drop: attempts >= MAX_VERIFY_ATTEMPTS };
    }
    return { confirmed: true, method: "code", at: new Date(now).toISOString() };
  }

  if (!linkMatches(pending.email, action.token, pending.linkHash)) {
    return { confirmed: false, reason: "mismatch", attempts: pending.attempts, drop: false };
  }
  return { confirmed: true, method: "link", at: new Date(now).toISOString() };
}

export function findByConfirmLink<T extends { email: string; linkHash?: string }>(
  items: readonly T[],
  token: string,
): T | null {
  if (!validConfirmToken(token)) return null;
  let found: T | null = null;
  for (const item of items) {
    if (!item.linkHash || !linkMatches(item.email, token, item.linkHash)) continue;
    if (found) return null;
    found = item;
  }
  return found;
}

type ReplayUser = {
  email: string;
  emailVerifiedAt?: string | null;
  confirmLinkHash?: string;
  confirmLinkUntil?: string;
};

/** Повторное открытие той же ссылки в срок не создаёт второй аккаунт и не считает ящик неподтверждённым. */
export function replayConfirmedLink<T extends ReplayUser>(users: readonly T[], token: string, now: number): T | null {
  if (!validConfirmToken(token)) return null;
  let found: T | null = null;
  for (const user of users) {
    if (!mailboxConfirmed(user) || !user.confirmLinkHash || !user.confirmLinkUntil) continue;
    if (Date.parse(user.confirmLinkUntil) <= now) continue;
    if (!linkMatches(user.email, token, user.confirmLinkHash)) continue;
    if (found) return null;
    found = user;
  }
  return found;
}

/** Known public host. Confirmation mail uses this when PUBLIC_SITE_URL is empty. */
export const PUBLIC_SITE_ORIGIN = "https://mojkadr.apps.grok.bot";
export const LOCAL_SITE_ORIGIN = "http://localhost:3000";

function unwrapEnv(value: string | undefined): string {
  if (!value) return "";
  let text = value.replace(/[\r\n]+/g, "").trim();
  if (text.length >= 2) {
    const quote = text[0];
    if ((quote === '"' || quote === "'") && text.endsWith(quote)) text = text.slice(1, -1).trim();
  }
  return text;
}

/**
 * Origin for the signup confirmation link.
 * Taken from PUBLIC_SITE_URL, then the known public host, then a local fallback.
 * Request Origin, Host, and forwarded headers are not used.
 */
export function publicSiteOrigin(env: Record<string, string | undefined> = process.env): string {
  const configured = httpOrigin(unwrapEnv(env["PUBLIC_SITE_URL"]));
  if (configured) return configured;
  if ((env["NODE_ENV"] ?? "") !== "production") {
    const port = unwrapEnv(env["PORT"]);
    if (/^\d{2,5}$/.test(port)) {
      const local = httpOrigin(`http://localhost:${port}`);
      if (local) return local;
    }
    return LOCAL_SITE_ORIGIN;
  }
  return PUBLIC_SITE_ORIGIN;
}

export function confirmLink(origin: string, token: string): string | null {
  const base = httpOrigin(origin);
  if (!base || !validConfirmToken(token)) return null;
  const url = new URL("/api/auth/confirm", base);
  url.searchParams.set("token", token);
  return url.toString();
}

function httpOrigin(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}
