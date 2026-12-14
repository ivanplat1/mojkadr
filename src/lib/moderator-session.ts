import "server-only";

import { cookies } from "next/headers";

import { closeModeratorSession, moderatorSessionOpen, openModeratorSession } from "./catalog-store";

export const MODERATOR_COOKIE = "mj_mod";

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 60 * 12,
    secure: process.env.NODE_ENV === "production",
  };
}

export async function moderatorSignedIn(): Promise<boolean> {
  const jar = await cookies();
  return moderatorSessionOpen(jar.get(MODERATOR_COOKIE)?.value);
}

export async function startModeratorSession(): Promise<void> {
  const token = await openModeratorSession();
  const jar = await cookies();
  jar.set(MODERATOR_COOKIE, token, cookieOptions());
}

export async function endModeratorSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(MODERATOR_COOKIE)?.value;
  await closeModeratorSession(token);
  jar.set(MODERATOR_COOKIE, "", { ...cookieOptions(), maxAge: 0 });
}
