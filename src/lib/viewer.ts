import "server-only";

import { cookies } from "next/headers";

import { hashSessionId } from "./password";
import { SESSION_COOKIE } from "./session-cookie";
import { readStore, type User } from "./store";

export type Viewer = {
  sid: string | null;
  user: User | null;
  trialUsed: boolean;
};

export async function readViewer(): Promise<Viewer> {
  const jar = await cookies();
  const rawSid = jar.get(SESSION_COOKIE)?.value ?? null;
  if (!rawSid) return { sid: null, user: null, trialUsed: false };

  const sidHash = hashSessionId(rawSid);
  const data = readStore();
  const session = data.sessions.find((item) => item.id === sidHash) ?? null;
  const user = session?.userId
    ? data.users.find((item) => item.id === session.userId) ?? null
    : null;
  const trialUsed = data.jobs.some(
    (job) => job.sessionId === sidHash && job.userId === null && job.mode === "trial_photo",
  );
  return { sid: sidHash, user, trialUsed };
}
