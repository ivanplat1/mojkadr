import "server-only";

import { randomUUID } from "node:crypto";

import { issueLoginProof } from "./account-session";
import { canonicalEmail, mailboxCollision } from "./input";
import { FREE_FRAMES_GONE_MESSAGE } from "./messages";
import { attachSessionJobs } from "./policy";
import { freeFrameDailyLimit, freeFramesGrantedToday, welcomeGrant } from "./spend-guards";
import type { StoreData } from "./store";
import { userIsBlocked } from "./user-moderation";

export type AcceptedSignup = {
  ok: true;
  path: string;
  userId: string;
  claimGuest: boolean;
  alreadyClean: boolean;
  notice: string | null;
};

function startUserSession(
  draft: StoreData,
  userId: string,
  previousSidHash: string | null,
  freshSidHash: string,
  createdAt: string,
): { claimGuest: boolean; alreadyClean: boolean } {
  let claimGuest = false;
  let alreadyClean = false;
  if (previousSidHash) {
    const previousSession = draft.sessions.find((item) => item.id === previousSidHash) ?? null;
    claimGuest = !previousSession || previousSession.userId === null;
    if (claimGuest) {
      alreadyClean = draft.jobs.some(
        (job) =>
          job.userId === userId &&
          job.mode === "trial_photo" &&
          !job.watermark &&
          job.sessionId !== previousSidHash,
      );
      draft.jobs = attachSessionJobs(draft.jobs, previousSidHash, userId, alreadyClean);
    }
    draft.sessions = draft.sessions.filter((item) => item.id !== previousSidHash);
  }
  draft.sessions.push({
    id: freshSidHash,
    userId,
    createdAt,
  });
  return { claimGuest, alreadyClean };
}

/** Аккаунт появляется здесь и только после того, как ссылка или код уже признаны верными. */
export function acceptVerifiedSignup(
  draft: StoreData,
  input: {
    mailbox: string;
    typedEmail: string;
    password: string | null;
    passwordHash: string;
    linkHash: string;
    linkUntil: string;
    carriedEmail: string | null;
    previousSidHash: string | null;
    freshSidHash: string;
    nextPath: string;
    verifiedAt: string;
    userId?: string;
    loginProof?: string;
  },
): AcceptedSignup | { ok: false; reason: "taken" } {
  const known = input.carriedEmail ? [...draft.users, { email: input.carriedEmail }] : draft.users;
  if (mailboxCollision(known, input.typedEmail)) {
    draft.pendingSignups = (draft.pendingSignups ?? []).filter((item) => canonicalEmail(item.email) !== input.mailbox);
    return { ok: false, reason: "taken" };
  }

  const closed = freeFramesGrantedToday(draft) >= freeFrameDailyLimit(draft.freeFrameDailyLimit);
  const grant = welcomeGrant({ mailboxAlreadyGranted: false, freeFramesClosed: closed });
  const userId = input.userId && input.userId.length > 0 ? input.userId : randomUUID();
  const proof = input.password ? issueLoginProof(userId, input.password) : (input.loginProof ?? null);
  draft.users.push({
    id: userId,
    email: input.mailbox,
    passwordHash: input.passwordHash,
    tokens: grant,
    createdAt: input.verifiedAt,
    emailVerifiedAt: input.verifiedAt,
    confirmLinkHash: input.linkHash,
    confirmLinkUntil: input.linkUntil,
    ...(grant > 0 ? { welcomeGranted: true } : {}),
    ...(proof ? { loginProof: proof } : {}),
  });
  draft.pendingSignups = (draft.pendingSignups ?? []).filter((item) => canonicalEmail(item.email) !== input.mailbox);
  const session = startUserSession(draft, userId, input.previousSidHash, input.freshSidHash, input.verifiedAt);
  return {
    ok: true,
    path: input.nextPath,
    userId,
    claimGuest: session.claimGuest,
    alreadyClean: session.alreadyClean,
    notice: grant > 0 ? null : FREE_FRAMES_GONE_MESSAGE,
  };
}

export function resumeConfirmedSession(
  draft: StoreData,
  input: {
    userId: string;
    previousSidHash: string | null;
    freshSidHash: string;
    nextPath: string;
  },
): AcceptedSignup | { ok: false; reason: "missing" } {
  const user = draft.users.find((item) => item.id === input.userId);
  if (!user?.emailVerifiedAt || userIsBlocked(user)) return { ok: false, reason: "missing" };
  const session = startUserSession(draft, user.id, input.previousSidHash, input.freshSidHash, new Date().toISOString());
  return {
    ok: true,
    path: input.nextPath,
    userId: user.id,
    claimGuest: session.claimGuest,
    alreadyClean: session.alreadyClean,
    notice: null,
  };
}
