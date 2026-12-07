import { randomBytes, randomUUID } from "node:crypto";

import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import {
  MIN_PASSWORD_LEN,
  normalizeEmail,
  safeNextPath,
  validEmail,
  validPassword,
} from "@/lib/input";
import { hashPassword, verifyPassword } from "@/lib/password";
import { TOKENS, attachSessionJobs } from "@/lib/policy";
import { assertSameOrigin, checkRateLimit, clientKey } from "@/lib/security";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/session-cookie";
import { STORE_LIMITS, updateStore } from "@/lib/store";
import { readViewer } from "@/lib/viewer";

export const runtime = "nodejs";

function generateSessionId(): string {
  return randomBytes(32).toString("hex");
}

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ message: "Запрос отклонён политикой безопасности." }, { status: 403 });
  }

  const viewer = await readViewer();
  const key = clientKey(request, viewer.sid);
  if (!checkRateLimit("auth", key, 20, 10 * 60 * 1000)) {
    return NextResponse.json(
      { message: "Слишком много попыток входа. Попробуйте через несколько минут." },
      { status: 429 },
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ message: "Не удалось прочитать форму." }, { status: 400 });
  }

  const rawMode = String(form.get("mode") ?? "login");
  const mode: "login" | "register" = rawMode === "register" ? "register" : "login";
  const email = normalizeEmail(String(form.get("email") ?? ""));
  const password = String(form.get("password") ?? "");

  if (!validEmail(email)) {
    return NextResponse.json({ message: "Введите почту в обычном виде." }, { status: 400 });
  }

  if (!validPassword(password)) {
    return NextResponse.json(
      { message: `Пароль должен быть от ${MIN_PASSWORD_LEN} до 128 символов.` },
      { status: 400 },
    );
  }

  const previousSid = viewer.sid;
  const freshSid = generateSessionId();

  try {
    const outcome = await updateStore((draft) => {
      const existingUser = draft.users.find((item) => item.email === email);

      let user = existingUser;
      let created = false;

      if (mode === "register") {
        if (existingUser) {
          return {
            ok: false as const,
            status: 409 as const,
            message: "Аккаунт с такой почтой уже зарегистрирован. Переключитесь на «Вход».",
          };
        }
        if (draft.users.length >= STORE_LIMITS.maxUsers) {
          return {
            ok: false as const,
            status: 503 as const,
            message: "Регистрация временно приостановлена. Попробуйте позже.",
          };
        }
        user = {
          id: randomUUID(),
          email,
          passwordHash: hashPassword(password),
          tokens: TOKENS.welcome,
          createdAt: new Date().toISOString(),
        };
        draft.users.push(user);
        created = true;
      } else {
        if (!existingUser || !verifyPassword(password, existingUser.passwordHash)) {
          return {
            ok: false as const,
            status: 401 as const,
            message: "Неверная почта или пароль.",
          };
        }
        user = existingUser;
      }

      if (previousSid) {
        const alreadyClean = draft.jobs.some(
          (job) =>
            job.userId === user.id &&
            job.mode === "trial_photo" &&
            !job.watermark &&
            job.sessionId !== previousSid,
        );
        draft.jobs = attachSessionJobs(draft.jobs, previousSid, user.id, alreadyClean);
        draft.sessions = draft.sessions.filter((item) => item.id !== previousSid);
      }

      draft.sessions.push({
        id: freshSid,
        userId: user.id,
        createdAt: new Date().toISOString(),
      });

      return {
        ok: true as const,
        path: safeNextPath(String(form.get("next") ?? "")),
        created,
      };
    });

    if (!outcome.ok) {
      return NextResponse.json({ message: outcome.message }, { status: outcome.status });
    }

    const jar = await cookies();
    jar.set(SESSION_COOKIE, freshSid, sessionCookieOptions());

    return NextResponse.json({ next: outcome.path, created: outcome.created });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ message: "Не получилось войти." }, { status: 500 });
  }
}
