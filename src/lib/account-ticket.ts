import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const ACCOUNT_COOKIE = "mj_acct";

export type AccountUser = {
  id: string;
  email: string;
  tokens: number;
  createdAt: string;
  stubPacks?: string[];
  emailVerifiedAt?: string;
  welcomeGranted?: boolean;
  accountRev?: number;
  /** Keyed MAC of the password. The password hash itself never goes in this cookie. */
  loginProof?: string;
};

const TTL_MS = 365 * 24 * 60 * 60 * 1000;
const MAX_TOKEN_CHARS = 4096;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SID_RE = /^[0-9a-f]{64}$/i;
const PROOF_RE = /^[A-Za-z0-9_-]{43}$/;

export type AccountTicket = {
  sidHash: string;
  rev: number;
  user: AccountUser;
};

export function accountCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    secure: process.env.NODE_ENV === "production",
  };
}

function ticketKey(secret: string): Buffer {
  return createHash("sha256").update(`mojkadr-account:${secret}`).digest();
}

function loginProofKey(secret: string): Buffer {
  return createHash("sha256").update(`mojkadr-login-proof:${secret}`).digest();
}

/** A MAC the server can check. It is not a password hash and cannot be cracked from the cookie alone. */
export function makeLoginProof(userId: string, password: string, secret: string): string | null {
  if (!secret || !UUID_RE.test(userId) || password.length < 8 || password.length > 128) return null;
  return createHmac("sha256", loginProofKey(secret)).update(`${userId}\0${password}`).digest("base64url");
}

export function loginProofMatches(userId: string, password: string, proof: string, secret: string): boolean {
  const expected = makeLoginProof(userId, password, secret);
  if (!expected || !PROOF_RE.test(proof)) return false;
  return signaturesMatch(proof, expected);
}

export function cookieCarriesPasswordHash(token: string): boolean {
  const dot = token.indexOf(".");
  if (dot <= 0) return false;
  try {
    const json = Buffer.from(token.slice(0, dot), "base64url").toString("utf8");
    return json.includes("\"passwordHash\"") || json.includes("\"scrypt:");
  } catch {
    return false;
  }
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", ticketKey(secret)).update(payload).digest("base64url");
}

function signaturesMatch(actual: string, expected: string): boolean {
  const left = Buffer.from(actual);
  const right = Buffer.from(expected);
  if (left.length !== right.length || left.length === 0) return false;
  return timingSafeEqual(left, right);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function userOf(value: unknown): AccountUser | null {
  const record = asRecord(value);
  if (!record) return null;
  if (typeof record.id !== "string" || !UUID_RE.test(record.id)) return null;
  if (typeof record.email !== "string" || !record.email.includes("@") || record.email.length > 254) return null;
  if (typeof record.tokens !== "number" || !Number.isInteger(record.tokens) || record.tokens < 0 || record.tokens > 1_000_000) {
    return null;
  }
  if (typeof record.createdAt !== "string" || record.createdAt.length > 40) return null;
  const user: AccountUser = {
    id: record.id,
    email: record.email,
    tokens: record.tokens,
    createdAt: record.createdAt,
  };
  if (record.loginProof !== undefined && record.loginProof !== null) {
    if (typeof record.loginProof !== "string" || !PROOF_RE.test(record.loginProof)) return null;
    user.loginProof = record.loginProof;
  }
  if (record.emailVerifiedAt !== undefined && record.emailVerifiedAt !== null) {
    if (typeof record.emailVerifiedAt !== "string" || record.emailVerifiedAt.length > 40) return null;
    user.emailVerifiedAt = record.emailVerifiedAt;
  }
  if (record.welcomeGranted !== undefined && record.welcomeGranted !== null) {
    if (typeof record.welcomeGranted !== "boolean") return null;
    user.welcomeGranted = record.welcomeGranted;
  }
  if (record.stubPacks !== undefined && record.stubPacks !== null) {
    if (!Array.isArray(record.stubPacks) || record.stubPacks.length > 10) return null;
    const packs: string[] = [];
    for (const item of record.stubPacks) {
      if (typeof item !== "string" || item.length < 1 || item.length > 40) return null;
      packs.push(item);
    }
    user.stubPacks = packs;
  }
  if (record.accountRev !== undefined && record.accountRev !== null) {
    if (typeof record.accountRev !== "number" || !Number.isInteger(record.accountRev) || record.accountRev < 0) return null;
    user.accountRev = record.accountRev;
  }
  return user;
}

/** Keep a known account only. Image bytes and any other extra fields stay out of the cookie. */
export function sealAccountTicket(ticket: AccountTicket, secret: string, now = Date.now()): string | null {
  if (!secret || typeof ticket.sidHash !== "string" || !SID_RE.test(ticket.sidHash)) return null;
  if (typeof ticket.rev !== "number" || !Number.isInteger(ticket.rev) || ticket.rev < 0) return null;
  const user = userOf(ticket.user);
  if (!user) return null;
  user.tokens = 0;
  user.accountRev = ticket.rev;
  const payload = Buffer.from(
    JSON.stringify({
      v: 1,
      exp: now + TTL_MS,
      sidHash: ticket.sidHash,
      rev: ticket.rev,
      user,
    }),
    "utf8",
  ).toString("base64url");
  const token = `${payload}.${sign(payload, secret)}`;
  if (token.length > MAX_TOKEN_CHARS) return null;
  return token;
}

/**
 * The signed account wins only when it belongs to this session and is newer than the local row.
 * A different session, or a newer local copy, leaves the local user in place.
 */
export function restoredAccount<T extends { accountRev?: number; tokens?: number }>(
  ticket: AccountTicket | null,
  sidHash: string,
  local: T | null,
): T | AccountUser | null {
  if (!ticket || ticket.sidHash !== sidHash) return local;
  if (local && (local.accountRev ?? 0) >= ticket.rev) return local;
  if (local) {
    const tokens = typeof local.tokens === "number" ? local.tokens : 0;
    return { ...ticket.user, ...local, tokens, accountRev: Math.max(local.accountRev ?? 0, ticket.rev) };
  }
  return { ...ticket.user, tokens: 0 };
}

export function openAccountTicket(token: string, secret: string, now = Date.now()): AccountTicket | null {
  if (!secret || token.length === 0 || token.length > MAX_TOKEN_CHARS) return null;
  const dot = token.indexOf(".");
  if (dot <= 0 || dot !== token.lastIndexOf(".")) return null;
  const payload = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  if (!signaturesMatch(signature, sign(payload, secret))) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  const record = asRecord(parsed);
  if (!record || record.v !== 1 || typeof record.exp !== "number" || record.exp < now) return null;
  if (typeof record.sidHash !== "string" || !SID_RE.test(record.sidHash)) return null;
  if (typeof record.rev !== "number" || !Number.isInteger(record.rev) || record.rev < 0) return null;
  const user = userOf(record.user);
  if (!user) return null;
  user.accountRev = record.rev;
  return { sidHash: record.sidHash, rev: record.rev, user };
}
