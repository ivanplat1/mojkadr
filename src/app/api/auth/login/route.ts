import { randomUUID } from "node:crypto";

import { NextResponse } from "next/server";

import { normalizeEmail, safeNextPath, validEmail } from "@/lib/input";
import { TOKENS, attachSessionJobs } from "@/lib/policy";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/session-cookie";
import { updateStore } from "@/lib/store";
import { readViewer } from "@/lib/viewer";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ message: "Не удалось прочитать форму." }, { status: 400 });
  }

  const email = normalizeEmail(String(form.get("email") ?? ""));
  if (!validEmail(email)) {
    return NextResponse.json({ message: "Введите почту в обычном виде." }, { status: 400 });
  }

  const expectedPassword = process.env.DEMO_PASSWORD;
  if (expectedPassword && String(form.get("password") ?? "") !== expectedPassword) {
    return NextResponse.json({ message: "Неверный пароль прототипа." }, { status: 400 });
  }

  const viewer = await readViewer();
  let sid = viewer.sid;
  if (!sid) {
    sid = randomUUID();
    const { cookies } = await import("next/headers");
    const jar = await cookies();
    jar.set(SESSION_COOKIE, sid, sessionCookieOptions());
  }

  try {
    const nextPath = await updateStore((draft) => {
      let session = draft.sessions.find((item) => item.id === sid);
      if (!session) {
        session = { id: sid, userId: null, createdAt: new Date().toISOString() };
        draft.sessions.push(session);
      }

      let user = draft.users.find((item) => item.email === email);
      const created = !user;
      if (!user) {
        user = {
          id: randomUUID(),
          email,
          tokens: TOKENS.welcome,
          createdAt: new Date().toISOString(),
        };
        draft.users.push(user);
      }

      const alreadyClean = draft.jobs.some(
        (job) =>
          job.userId === user.id &&
          job.mode === "trial_photo" &&
          !job.watermark &&
          job.sessionId !== sid,
      );
      draft.jobs = attachSessionJobs(draft.jobs, sid, user.id, alreadyClean);
      session.userId = user.id;

      return {
        path: safeNextPath(String(form.get("next") ?? "")),
        created,
      };
    });

    return NextResponse.json({ next: nextPath.path, created: nextPath.created });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ message: "Не получилось войти." }, { status: 500 });
  }
}
