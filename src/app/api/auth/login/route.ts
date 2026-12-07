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
import {
  DUMMY_PASSWORD_HASH,
  hashPassword,
  hashSessionId,
  verifyPassword,
} from "@/lib/password";
import { TOKENS, attachSessionJobs } from "@/lib/policy";
import {
  PayloadTooLargeError,
  assertSameOrigin,
  checkRateLimit,
  clientKey,
  readFormDataWithLimit,
} from "@/lib/security";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/session-cookie";
import { updateStore } from "@/lib/store";
import { readViewer } from "@/lib/viewer";

export const runtime = "nodejs";

const MAX_AUTH_BODY_BYTES = 16 * 1024;
const AUTH_FAILED_MESSAGE = "Не удалось выполнить вход. Проверьте почту и пароль.";

function generateSessionId(): string {
  return randomBytes(32).toString("hex");
}

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ message: "Запрос отклонён политикой безопасности." }, { status: 403 });
  }

  const viewer = await readViewer();
  const key = clientKey(request, viewer.sid);
  if (!checkRateLimit("auth", key, 20, 10 * 60 * 1000, 120)) {
    return NextResponse.json(
      { message: "Слишком много попыток входа. Попробуйте через несколько минут." },
      { status: 429 },
    );
  }

  let form: FormData;
  try {
    form = await readFormDataWithLimit(request, MAX_AUTH_BODY_BYTES);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return NextResponse.json({ message: "Слишком большой запрос." }, { status: 413 });
    }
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

  if (mode === "register" && !checkRateLimit("register", key, 5, 60 * 60 * 1000, 60)) {
    return NextResponse.json(
      { message: "Слишком много регистраций. Попробуйте позже." },
      { status: 429 },
    );
  }

  const previousSidHash = viewer.sid;
  const freshRawSid = generateSessionId();
  const freshSidHash = hashSessionId(freshRawSid);

  try {
    const outcome = await updateStore((draft) => {
      const existingUser = draft.users.find((item) => item.email === email);

      let user = existingUser;
      let created = false;

      if (mode === "register") {
        if (existingUser) {
          if (!verifyPassword(password, existingUser.passwordHash)) {
            return {
              ok: false as const,
              status: 401 as const,
              message: AUTH_FAILED_MESSAGE,
            };
          }
          user = existingUser;
        } else {
          user = {
            id: randomUUID(),
            email,
            passwordHash: hashPassword(password),
            tokens: TOKENS.welcome,
            createdAt: new Date().toISOString(),
          };
          draft.users.push(user);
          created = true;
        }
      } else {
        if (!existingUser) {
          verifyPassword(password, DUMMY_PASSWORD_HASH);
          return {
            ok: false as const,
            status: 401 as const,
            message: AUTH_FAILED_MESSAGE,
          };
        }
        if (!verifyPassword(password, existingUser.passwordHash)) {
          return {
            ok: false as const,
            status: 401 as const,
            message: AUTH_FAILED_MESSAGE,
          };
        }
        user = existingUser;
      }

      if (previousSidHash) {
        const previousSession = draft.sessions.find((item) => item.id === previousSidHash) ?? null;
        const wasGuestSession = !previousSession || previousSession.userId === null;
        if (wasGuestSession) {
          const alreadyClean = draft.jobs.some(
            (job) =>
              job.userId === user.id &&
              job.mode === "trial_photo" &&
              !job.watermark &&
              job.sessionId !== previousSidHash,
          );
          draft.jobs = attachSessionJobs(draft.jobs, previousSidHash, user.id, alreadyClean);
        }
        draft.sessions = draft.sessions.filter((item) => item.id !== previousSidHash);
      }

      draft.sessions.push({
        id: freshSidHash,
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
    jar.set(SESSION_COOKIE, freshRawSid, sessionCookieOptions());

    return NextResponse.json({ next: outcome.path, created: outcome.created });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ message: "Не получилось войти." }, { status: 500 });
  }
}
