import { randomBytes, randomUUID } from "node:crypto";

import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import {
  MAILBOX_TAKEN_MESSAGE,
  MIN_PASSWORD_LEN,
  canonicalEmail,
  findUserByMailbox,
  normalizeEmail,
  registrationHold,
  safeNextPath,
  sameMailbox,
  validEmail,
  validPassword,
} from "@/lib/input";
import {
  DUMMY_PASSWORD_HASH,
  hashPassword,
  hashSessionId,
  verifyPassword,
} from "@/lib/password";
import { checkLoginProof, issueLoginProof, readAccountTicket, rememberAccount } from "@/lib/account-session";
import { claimGuestJobsOnTicket } from "@/lib/load-job";
import { attachSessionJobs } from "@/lib/policy";
import {
  PayloadTooLargeError,
  assertSameOrigin,
  checkRateLimit,
  clientKey,
  readFormDataWithLimit,
} from "@/lib/security";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/session-cookie";
import { challengeHashes, confirmLink, newConfirmToken, newVerifyCode, publicSiteOrigin } from "@/lib/email-confirm";
import { VERIFY_TTL_MS } from "@/lib/spend-guards";
import { readStore, updateStore, type User } from "@/lib/store";
import { BLOCKED_ACCOUNT_MESSAGE, deletedUserIdSet, userIsBlocked } from "@/lib/user-moderation";
import { readViewer } from "@/lib/viewer";
import { logAuth, mailboxDomain } from "@/lib/auth-log";
import { mailConfigured, sendVerifyCode, verifyMailErrorMessage } from "@/lib/verify-mail";

export const runtime = "nodejs";

const MAX_AUTH_BODY_BYTES = 16 * 1024;
const AUTH_FAILED_MESSAGE = "Не удалось выполнить вход. Проверьте почту и пароль.";
const MAIL_OFF_MESSAGE =
  "Подтверждение почты ещё не подключено, поэтому новый аккаунт не создан. Вход в уже существующий аккаунт работает.";
const LINK_FAILED = "Не удалось подготовить ссылку подтверждения. Аккаунт не создан.";

function generateSessionId(): string {
  return randomBytes(32).toString("hex");
}

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    logAuth({ step: "auth.origin", reason: "rejected" }, "error");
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
  const mailbox = canonicalEmail(email);
  const password = String(form.get("password") ?? "");
  const domain = mailboxDomain(mailbox);

  logAuth({ step: mode === "register" ? "register.start" : "login.start", mode, mailboxDomain: domain });

  if (!validEmail(email) || !validEmail(mailbox)) {
    logAuth({ step: "auth.email", mode, mailboxDomain: domain, reason: "invalid" }, "error");
    return NextResponse.json({ message: "Введите почту в обычном виде." }, { status: 400 });
  }

  if (!validPassword(password)) {
    return NextResponse.json(
      { message: `Пароль должен быть от ${MIN_PASSWORD_LEN} до 128 символов.` },
      { status: 400 },
    );
  }

  if (mode === "register" && !checkRateLimit("register", key, 30, 60 * 60 * 1000, 200)) {
    return NextResponse.json(
      { message: "Слишком много регистраций. Попробуйте позже." },
      { status: 429 },
    );
  }

  const previousSidHash = viewer.sid;
  const freshRawSid = generateSessionId();
  const freshSidHash = hashSessionId(freshRawSid);
  const nextPath = safeNextPath(String(form.get("next") ?? ""));

  const carried = await readAccountTicket();
  const issued =
    mode === "register"
      ? (() => {
          const code = newVerifyCode();
          const token = newConfirmToken();
          const link = confirmLink(publicSiteOrigin(), token);
          if (!link) return null;
          return { code, token, link, hashes: challengeHashes(mailbox, code, token) };
        })()
      : null;

  try {
    const outcome = await updateStore((draft) => {
      const known = carried ? [...draft.users, { email: carried.user.email }] : draft.users;

      let existingUser = findUserByMailbox(draft.users, email);
      if (
        !existingUser &&
        carried &&
        !deletedUserIdSet(draft.deletedUserIds).has(carried.user.id) &&
        sameMailbox(carried.user.email, email) &&
        checkLoginProof(carried.user.id, password, carried.user.loginProof)
      ) {
        const restored: User = { ...carried.user, passwordHash: hashPassword(password) };
        draft.users.push(restored);
        existingUser = restored;
      } else if (
        existingUser &&
        !verifyPassword(password, existingUser.passwordHash) &&
        checkLoginProof(
          existingUser.id,
          password,
          (carried && carried.user.id === existingUser.id ? carried.user.loginProof : undefined) ??
            existingUser.loginProof,
        )
      ) {
        existingUser.passwordHash = hashPassword(password);
      }
      let user: User | undefined = existingUser;
      let created = false;
      const mailboxFound = Boolean(existingUser);

      if (existingUser) {
        const passwordOk = verifyPassword(password, existingUser.passwordHash);
        if (!passwordOk) {
          if (mode === "register") {
            const held = registrationHold(known, email) ?? MAILBOX_TAKEN_MESSAGE;
            return { ok: false as const, status: 409 as const, message: held, mailboxFound };
          }
          return { ok: false as const, status: 401 as const, message: AUTH_FAILED_MESSAGE, mailboxFound };
        }
        user = existingUser;
        if (userIsBlocked(user)) {
          return { ok: false as const, status: 403 as const, message: BLOCKED_ACCOUNT_MESSAGE, mailboxFound };
        }
      } else if (mode === "register") {
        const held = registrationHold(known, email);
        if (held) return { ok: false as const, status: 409 as const, message: held, mailboxFound };
        if (!mailConfigured()) {
          return { ok: false as const, status: 503 as const, message: MAIL_OFF_MESSAGE, mailboxFound };
        }
        const now = Date.now();
        const pendingList = Array.isArray(draft.pendingSignups) ? draft.pendingSignups : [];
        draft.pendingSignups = pendingList.filter((item) => Date.parse(item.expiresAt) > now);
        const pending = draft.pendingSignups.find((item) => canonicalEmail(item.email) === mailbox);
        if (pending) {
          return { ok: true as const, kind: "verify" as const, code: null, token: null, mailboxFound, pendingFound: true };
        }
        if (!issued) {
          return { ok: false as const, status: 503 as const, message: LINK_FAILED, mailboxFound };
        }
        const userId = randomUUID();
        const proof = issueLoginProof(userId, password);
        draft.pendingSignups.push({
          email: mailbox,
          passwordHash: hashPassword(password),
          codeHash: issued.hashes.codeHash,
          linkHash: issued.hashes.linkHash,
          expiresAt: new Date(now + VERIFY_TTL_MS).toISOString(),
          attempts: 0,
          sends: 1,
          userId,
          ...(proof ? { loginProof: proof } : {}),
        });
        return {
          ok: true as const,
          kind: "verify" as const,
          code: issued.code,
          token: issued.token,
          mailboxFound,
          pendingFound: false,
        };
      } else {
        verifyPassword(password, DUMMY_PASSWORD_HASH);
        return { ok: false as const, status: 401 as const, message: AUTH_FAILED_MESSAGE, mailboxFound };
      }

      if (!user) {
        return { ok: false as const, status: 401 as const, message: AUTH_FAILED_MESSAGE, mailboxFound };
      }

      const proof = issueLoginProof(user.id, password);
      if (proof) user.loginProof = proof;

      let wasGuestSession = false;
      let alreadyClean = false;
      if (previousSidHash) {
        const previousSession = draft.sessions.find((item) => item.id === previousSidHash) ?? null;
        wasGuestSession = !previousSession || previousSession.userId === null;
        if (wasGuestSession) {
          alreadyClean = draft.jobs.some(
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
        kind: "session" as const,
        path: nextPath,
        created,
        claimGuest: wasGuestSession,
        alreadyClean,
        mailboxFound,
      };
    });

    if (!outcome.ok) {
      logAuth(
        {
          step: mode === "register" ? "register.done" : "login.done",
          mode,
          mailboxDomain: domain,
          mailboxFound: outcome.mailboxFound,
          reason: String(outcome.status),
        },
        "error",
      );
      return NextResponse.json({ message: outcome.message }, { status: outcome.status });
    }

    if (outcome.kind === "verify") {
      logAuth({
        step: "register.mailbox",
        mode: "register",
        mailboxDomain: domain,
        mailboxFound: outcome.mailboxFound,
        reason: outcome.pendingFound ? "pending" : "new",
      });
      const store = await readStore();
      const accounts = carried ? [...store.users, { email: carried.user.email }] : store.users;
      const held = registrationHold(accounts, email);
      if (held) {
        await updateStore((draft) => {
          draft.pendingSignups = (draft.pendingSignups ?? []).filter(
            (item) => canonicalEmail(item.email) !== mailbox,
          );
        });
        logAuth(
          { step: "register.held", mode: "register", mailboxDomain: domain, mailboxFound: true, reason: "409" },
          "error",
        );
        return NextResponse.json({ message: held }, { status: 409 });
      }
      if (outcome.code && outcome.token) {
        if (!issued?.link) {
          await updateStore((draft) => {
            draft.pendingSignups = (draft.pendingSignups ?? []).filter(
              (item) => canonicalEmail(item.email) !== mailbox,
            );
          });
          logAuth({ step: "register.link", mode: "register", mailboxDomain: domain, mailboxFound: false, reason: "link" }, "error");
          return NextResponse.json({ message: LINK_FAILED }, { status: 503 });
        }
        logAuth({ step: "register.mail", mode: "register", mailboxDomain: domain, mailboxFound: false });
        const sent = await sendVerifyCode(email, outcome.code, issued.link);
        if (!sent.ok) {
          await updateStore((draft) => {
            draft.pendingSignups = (draft.pendingSignups ?? []).filter(
              (item) => canonicalEmail(item.email) !== mailbox,
            );
          });
          const message =
            sent.reason === "not_configured" ? MAIL_OFF_MESSAGE : verifyMailErrorMessage(sent.reason);
          logAuth(
            {
              step: "register.mail",
              mode: "register",
              mailboxDomain: domain,
              mailboxFound: false,
              reason: sent.reason,
            },
            "error",
          );
          return NextResponse.json({ message, mail: sent.reason }, { status: 503 });
        }
      }
      logAuth({ step: "register.done", mode: "register", mailboxDomain: domain, mailboxFound: false, reason: "verify" });
      return NextResponse.json({ verify: true });
    }

    const jar = await cookies();
    jar.set(SESSION_COOKIE, freshRawSid, sessionCookieOptions());
    const signedIn = findUserByMailbox((await readStore()).users, email);
    if (signedIn) {
      await rememberAccount(signedIn.id, freshSidHash);
      if (outcome.claimGuest && previousSidHash) {
        await claimGuestJobsOnTicket(previousSidHash, signedIn.id, outcome.alreadyClean);
      }
    }
    logAuth({
      step: mode === "register" ? "register.done" : "login.done",
      mode,
      mailboxDomain: domain,
      mailboxFound: outcome.mailboxFound,
      reason: "session",
    });
    return NextResponse.json({ next: outcome.path, created: outcome.created });
  } catch (error) {
    logAuth(
      {
        step: "auth.error",
        mode,
        mailboxDomain: domain,
        reason: error instanceof Error ? error.name : "error",
      },
      "error",
    );
    return NextResponse.json({ message: "Не получилось войти." }, { status: 500 });
  }
}
