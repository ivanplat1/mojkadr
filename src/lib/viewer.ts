import "server-only";

import { cookies, headers } from "next/headers";

import { adoptAccount } from "./account-session";
import { hashSessionId } from "./password";
import { TRIAL_REUSE_CHECK_DISABLED } from "./policy";
import { clientKey } from "./security";
import {
  freeFrameDailyLimit,
  freeFramesGrantedToday,
  trialAttemptSpent,
  trialBlock,
  trialClientId,
} from "./spend-guards";
import { SESSION_COOKIE } from "./session-cookie";
import { readStore, type User } from "./store";
import { deletedUserIdSet, userIsBlocked } from "./user-moderation";

export type Viewer = {
  sid: string | null;
  user: User | null;
  blocked: boolean;
  trialUsed: boolean;
  freeFramesClosed: boolean;
};

export async function readViewer(): Promise<Viewer> {
  const jar = await cookies();
  const rawSid = jar.get(SESSION_COOKIE)?.value ?? null;
  const data = await readStore();
  const freeFramesClosed =
    !TRIAL_REUSE_CHECK_DISABLED &&
    freeFramesGrantedToday(data) >= freeFrameDailyLimit(data.freeFrameDailyLimit);
  if (!rawSid) return { sid: null, user: null, blocked: false, trialUsed: false, freeFramesClosed };

  const sidHash = hashSessionId(rawSid);
  const session = data.sessions.find((item) => item.id === sidHash) ?? null;
  const stored = session?.userId
    ? data.users.find((item) => item.id === session.userId) ?? null
    : null;
  const adopted = await adoptAccount(sidHash, stored);
  const deleted = adopted ? deletedUserIdSet(data.deletedUserIds).has(adopted.id) : false;
  const user = adopted && !deleted ? adopted : null;
  const blocked = userIsBlocked(user);
  const headerList = await headers();
  const bag = new Headers();
  headerList.forEach((value, keyName) => bag.set(keyName, value));
  const claimId = trialClientId(clientKey(new Request("http://internal.local", { headers: bag }), sidHash));
  const claims = data.trialClaims ?? [];
  const guestTrials = data.jobs.filter(
    (job) => job.sessionId === sidHash && job.userId === null && job.mode === "trial_photo",
  );
  const failedBeforeSend = guestTrials.some((job) => job.status === "failed" && !trialAttemptSpent(job));
  const block = trialBlock(claims, claimId);
  const trialUsed =
    !TRIAL_REUSE_CHECK_DISABLED &&
    (guestTrials.some((job) => trialAttemptSpent(job)) || (block === "repeat" && !failedBeforeSend));
  return { sid: sidHash, user, blocked, trialUsed, freeFramesClosed };
}
