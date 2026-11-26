import "server-only";

import { cookies } from "next/headers";

import { SESSION_COOKIE } from "./session-cookie";
import { readStore, type User } from "./store";

export type Viewer = {
  sid: string | null;
  user: User | null;
  trialUsed: boolean;
};

export async function readViewer(): Promise<Viewer> {
  const jar = await cookies();
  const sid = jar.get(SESSION_COOKIE)?.value ?? null;
  if (!sid) return { sid: null, user: null, trialUsed: false };

  const data = readStore();
  const session = data.sessions.find((item) => item.id === sid) ?? null;
  const user = session?.userId
    ? data.users.find((item) => item.id === session.userId) ?? null
    : null;
  const trialUsed = data.jobs.some((job) => job.sessionId === sid && job.mode === "trial_photo");
  return { sid, user, trialUsed };
}
