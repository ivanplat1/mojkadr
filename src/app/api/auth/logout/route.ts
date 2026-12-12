import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { clearAccountCookie } from "@/lib/account-session";
import { hashSessionId } from "@/lib/password";
import { assertSameOrigin } from "@/lib/security";
import { SESSION_COOKIE } from "@/lib/session-cookie";
import { updateStore } from "@/lib/store";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ message: "Запрос отклонён политикой безопасности." }, { status: 403 });
  }

  const jar = await cookies();
  const rawSid = jar.get(SESSION_COOKIE)?.value;
  if (rawSid) {
    const sidHash = hashSessionId(rawSid);
    await updateStore((draft) => {
      draft.sessions = draft.sessions.filter((item) => item.id !== sidHash);
    });
  }

  await clearAccountCookie();
  jar.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    secure: process.env.NODE_ENV === "production",
  });
  return NextResponse.json({ ok: true });
}
