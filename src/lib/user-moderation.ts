import { canonicalEmail } from "./input";
import type { StoreData, User } from "./store";

export const BLOCKED_ACCOUNT_MESSAGE =
  "Этот аккаунт заблокирован. Войти и пользоваться платными действиями нельзя.";

export const MODERATION_CONFIRM_MESSAGE = "Нужно подтвердить действие. Аккаунт не изменён.";

export const MODERATION_SELF_MESSAGE = "Свой аккаунт на этом экране нельзя заблокировать или удалить.";

const USER_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type UserModerationAction = "block" | "unblock" | "delete";

export type UserModerationRequest = {
  action: UserModerationAction;
  confirm: boolean;
};

export type UserModerationResult =
  | { ok: true; action: UserModerationAction; userId: string; email: string; blocked: boolean }
  | { ok: false; status: 400 | 403 | 404; message: string };

export function isUserId(value: string): boolean {
  return USER_ID_RE.test(value);
}

export function userIsBlocked(user: unknown): boolean {
  if (!user || typeof user !== "object") return false;
  const blockedAt = (user as { blockedAt?: unknown }).blockedAt;
  return typeof blockedAt === "string" && blockedAt.length > 0;
}

export function deletedUserIdSet(ids: readonly string[] | undefined): Set<string> {
  return new Set((ids ?? []).filter((id) => typeof id === "string" && id.length > 0));
}

export function parseUserModerationRequest(body: unknown): UserModerationRequest | { error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Не получилось прочитать форму." };
  }
  const record = body as { action?: unknown; confirm?: unknown };
  const action = record.action;
  if (action !== "block" && action !== "unblock" && action !== "delete") {
    return { error: "Такого действия нет." };
  }
  return { action, confirm: record.confirm === true };
}

function rememberDeleted(draft: StoreData, userId: string) {
  const current = Array.isArray(draft.deletedUserIds) ? draft.deletedUserIds : [];
  if (!current.includes(userId)) draft.deletedUserIds = [...current, userId];
}

function dropUserSessions(draft: StoreData, userId: string) {
  draft.sessions = draft.sessions.filter((session) => session.userId !== userId);
}

function dropPendingMailbox(draft: StoreData, email: string) {
  const mailbox = canonicalEmail(email);
  draft.pendingSignups = (draft.pendingSignups ?? []).filter((item) => canonicalEmail(item.email) !== mailbox);
}

/**
 * Block, unblock, or delete one registered account.
 * Without confirm the store stays as it was. Jobs stay after delete so spend history remains.
 */
export function applyUserModeration(
  draft: StoreData,
  input: {
    userId: string;
    action: UserModerationAction;
    confirm: boolean;
    actorUserId: string | null;
    now?: string;
  },
): UserModerationResult {
  if (!input.confirm) {
    return { ok: false, status: 400, message: MODERATION_CONFIRM_MESSAGE };
  }
  if (!isUserId(input.userId)) {
    return { ok: false, status: 404, message: "Пользователь не найден." };
  }
  if (input.actorUserId && input.actorUserId === input.userId) {
    return { ok: false, status: 403, message: MODERATION_SELF_MESSAGE };
  }

  const user = draft.users.find((item) => item.id === input.userId);
  if (!user) {
    return { ok: false, status: 404, message: "Пользователь не найден." };
  }

  const now = input.now ?? new Date().toISOString();

  if (input.action === "block") {
    user.blockedAt = now;
    user.accountRev = Date.now();
    dropUserSessions(draft, user.id);
    return { ok: true, action: "block", userId: user.id, email: user.email, blocked: true };
  }

  if (input.action === "unblock") {
    delete user.blockedAt;
    user.accountRev = Date.now();
    return { ok: true, action: "unblock", userId: user.id, email: user.email, blocked: false };
  }

  dropUserSessions(draft, user.id);
  dropPendingMailbox(draft, user.email);
  rememberDeleted(draft, user.id);
  draft.users = draft.users.filter((item) => item.id !== user.id);
  return { ok: true, action: "delete", userId: user.id, email: user.email, blocked: false };
}
