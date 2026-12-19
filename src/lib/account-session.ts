import "server-only";

import { cookies } from "next/headers";

import {
  ACCOUNT_COOKIE,
  accountCookieOptions,
  makeLoginProof,
  loginProofMatches,
  openAccountTicket,
  restoredAccount,
  sealAccountTicket,
  type AccountTicket,
  type AccountUser,
} from "./account-ticket";
import { updateStore, type User } from "./store";
import { deletedUserIdSet, userIsBlocked } from "./user-moderation";

function falKey(): string | null {
  const value = process.env.FAL_KEY?.trim();
  return value ? value : null;
}

export async function readAccountTicket(): Promise<AccountTicket | null> {
  const key = falKey();
  if (!key) return null;
  const jar = await cookies();
  const token = jar.get(ACCOUNT_COOKIE)?.value;
  if (!token) return null;
  return openAccountTicket(token, key);
}

export function issueLoginProof(userId: string, password: string): string | null {
  const key = falKey();
  if (!key) return null;
  return makeLoginProof(userId, password, key);
}

export function checkLoginProof(userId: string, password: string, proof: string | undefined): boolean {
  const key = falKey();
  if (!key || !proof) return false;
  return loginProofMatches(userId, password, proof, key);
}

/** Keep the signed account with this browser so the next server copy still sees the login. */
export async function rememberAccount(userId: string, sidHash: string): Promise<void> {
  const key = falKey();
  if (!key || !sidHash) return;
  const rev = Date.now();
  let stamped: AccountUser | null = null;
  await updateStore((draft) => {
    const user = draft.users.find((item) => item.id === userId);
    if (!user || userIsBlocked(user) || deletedUserIdSet(draft.deletedUserIds).has(userId)) return;
    user.accountRev = rev;
    const session = draft.sessions.find((item) => item.id === sidHash);
    if (!session) {
      draft.sessions.push({ id: sidHash, userId, createdAt: new Date().toISOString() });
    } else {
      session.userId = userId;
    }
    stamped = {
      id: user.id,
      email: user.email,
      tokens: 0,
      createdAt: user.createdAt,
      ...(user.stubPacks ? { stubPacks: user.stubPacks } : {}),
      ...(user.emailVerifiedAt ? { emailVerifiedAt: user.emailVerifiedAt } : {}),
      ...(user.welcomeGranted ? { welcomeGranted: true } : {}),
      ...(user.loginProof ? { loginProof: user.loginProof } : {}),
      accountRev: rev,
    };
  });
  const account = stamped;
  if (!account) return;
  const token = sealAccountTicket({ sidHash, rev, user: account }, key);
  if (!token) return;
  const jar = await cookies();
  jar.set(ACCOUNT_COOKIE, token, accountCookieOptions());
}

export async function clearAccountCookie(): Promise<void> {
  const jar = await cookies();
  jar.set(ACCOUNT_COOKIE, "", { ...accountCookieOptions(), maxAge: 0 });
}

/** If this copy has no account, restore it from the signed cookie bound to the same session. */
export async function adoptAccount(sidHash: string, local: User | null): Promise<User | null> {
  const ticket = await readAccountTicket();
  if (local && userIsBlocked(local)) return local;
  const chosen = restoredAccount(ticket, sidHash, local);
  if (!ticket || chosen !== ticket.user) return chosen;
  try {
    const restored = await updateStore((draft) => {
      if (deletedUserIdSet(draft.deletedUserIds).has(ticket.user.id)) return null;
      const incoming = { ...ticket.user, tokens: 0 };
      const index = draft.users.findIndex((item) => item.id === incoming.id);
      if (index === -1) {
        draft.users.push(incoming);
      } else {
        const current = draft.users[index];
        if (userIsBlocked(current)) return current;
        draft.users[index] = {
          ...current,
          ...incoming,
          tokens: current.tokens,
          stubPacks: current.stubPacks,
          stubPackAt: current.stubPackAt,
          passwordHash: current.passwordHash,
          blockedAt: current.blockedAt,
        };
      }
      const live = draft.users.find((item) => item.id === incoming.id) ?? incoming;
      if (userIsBlocked(live)) return live;
      const session = draft.sessions.find((item) => item.id === sidHash);
      if (!session) {
        draft.sessions.push({ id: sidHash, userId: incoming.id, createdAt: new Date().toISOString() });
      } else if (session.userId !== incoming.id) {
        session.userId = incoming.id;
      }
      return live;
    });
    return restored;
  } catch (error) {
    console.error(error instanceof Error ? error.message : "account seed failed");
  }
  return chosen;
}
