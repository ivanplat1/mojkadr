import { randomBytes, randomInt, randomUUID } from "node:crypto";

import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { issueLoginProof, readAccountTicket, rememberAccount } from "@/lib/account-session";
import { claimGuestJobsOnTicket } from "@/lib/load-job";
import {
  MAILBOX_TAKEN_MESSAGE,
  canonicalEmail,
  mailboxCollision,
  normalizeEmail,
  safeNextPath,
  validEmail,
  validPassword,
} from "@/lib/input";
import { hashSessionId, verifyPassword } from "@/lib/password";
import { FREE_FRAMES_GONE_MESSAGE } from "@/lib/messages";
import { attachSessionJobs } from "@/lib/policy";
import {
  PayloadTooLargeError,
  assertSameOrigin,
  checkRateLimit,
  clientKey,
  readFormDataWithLimit,
} from "@/lib/security";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/session-cookie";
import {
  MAX_VERIFY_ATTEMPTS,
  MAX_VERIFY_SENDS,
  codesMatch,
  freeFrameDailyLimit,
  freeFramesGrantedToday,
  hashVerifyCode,
  welcomeGrant,
} from "@/lib/spend-guards";
import { readStore, updateStore } from "@/lib/store";
import { readViewer } from "@/lib/viewer";
import { mailConfigured, sendVerifyCode, verifyMailErrorMessage } from "@/lib/verify-mail";

export const runtime = "nodejs";

const MAX_AUTH_BODY_BYTES = 16 * 1024;
const VERIFY_FAILED = "Код не подошёл или устарел. Проверьте почту и пароль.";

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ message: "Запрос отклонён политикой безопасности." }, { status: 403 });
  }

  const viewer = await readViewer();
  const key = clientKey(request, viewer.sid);
  if (!checkRateLimit("verify", key, 8, 15 * 60 * 1000, 40)) {
    return NextResponse.json({ message: "Слишком много попыток. Попробуйте позже." }, { status: 429 });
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

  const email = normalizeEmail(String(form.get("email") ?? ""));
  const mailbox = canonicalEmail(email);
  const password = String(form.get("password") ?? "");
  const code = String(form.get("code") ?? "").trim();
  const resend = form.get("resend") === "1";
  if (!validEmail(email) || !validEmail(mailbox) || !validPassword(password)) {
    return NextResponse.json({ message: VERIFY_FAILED }, { status: 400 });
  }

  if (resend) {
    if (!mailConfigured()) {
      return NextResponse.json({ message: "Подтверждение почты ещё не подключено." }, { status: 503 });
    }
    const issued = await updateStore((draft) => {
      const now = Date.now();
      const pending = (draft.pendingSignups ?? []).find(
        (item) => canonicalEmail(item.email) === mailbox && Date.parse(item.expiresAt) > now,
      );
      if (!pending || pending.sends >= MAX_VERIFY_SENDS || !verifyPassword(password, pending.passwordHash)) {
        return null;
      }
      const nextCode = randomInt(0, 1_000_000).toString().padStart(6, "0");
      pending.email = mailbox;
      pending.codeHash = hashVerifyCode(mailbox, nextCode);
      pending.sends += 1;
      pending.attempts = 0;
      return nextCode;
    });
    if (!issued) {
      return NextResponse.json({ message: VERIFY_FAILED }, { status: 400 });
    }
    const sent = await sendVerifyCode(email, issued);
    if (!sent.ok) {
      const message =
        sent.reason === "not_configured"
          ? "Подтверждение почты ещё не подключено."
          : verifyMailErrorMessage(sent.reason, true);
      return NextResponse.json({ message, mail: sent.reason }, { status: 503 });
    }
    return NextResponse.json({ verify: true });
  }

  const carried = await readAccountTicket();
  const previousSidHash = viewer.sid;
  const freshRawSid = randomBytes(32).toString("hex");
  const freshSidHash = hashSessionId(freshRawSid);
  const nextPath = safeNextPath(String(form.get("next") ?? ""));

  const outcome = await updateStore((draft) => {
    const now = Date.now();
    const pending = (draft.pendingSignups ?? []).find((item) => canonicalEmail(item.email) === mailbox);
    if (!pending || Date.parse(pending.expiresAt) <= now) {
      return { ok: false as const, reason: "failed" as const };
    }
    if (pending.attempts >= MAX_VERIFY_ATTEMPTS) {
      draft.pendingSignups = (draft.pendingSignups ?? []).filter((item) => canonicalEmail(item.email) !== mailbox);
      return { ok: false as const, reason: "failed" as const };
    }
    const codeOk =
      codesMatch(pending.email, code, pending.codeHash) || codesMatch(mailbox, code, pending.codeHash);
    const passwordOk = verifyPassword(password, pending.passwordHash);
    if (!codeOk || !passwordOk) {
      pending.attempts += 1;
      return { ok: false as const, reason: "failed" as const };
    }
    const known = carried ? [...draft.users, { email: carried.user.email }] : draft.users;
    if (mailboxCollision(known, email)) {
      draft.pendingSignups = (draft.pendingSignups ?? []).filter((item) => canonicalEmail(item.email) !== mailbox);
      return { ok: false as const, reason: "taken" as const };
    }

    const closed = freeFramesGrantedToday(draft) >= freeFrameDailyLimit(draft.freeFrameDailyLimit);
    const grant = welcomeGrant({ mailboxAlreadyGranted: false, freeFramesClosed: closed });
    const userId = randomUUID();
    const proof = issueLoginProof(userId, password);
    const verifiedAt = new Date().toISOString();
    const user = {
      id: userId,
      email: mailbox,
      passwordHash: pending.passwordHash,
      tokens: grant,
      createdAt: verifiedAt,
      emailVerifiedAt: verifiedAt,
      ...(grant > 0 ? { welcomeGranted: true } : {}),
      ...(proof ? { loginProof: proof } : {}),
    };
    draft.users.push(user);
    draft.pendingSignups = (draft.pendingSignups ?? []).filter((item) => canonicalEmail(item.email) !== mailbox);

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
      path: nextPath,
      userId: user.id,
      claimGuest: wasGuestSession,
      alreadyClean,
      notice: grant > 0 ? null : FREE_FRAMES_GONE_MESSAGE,
    };
  });

  if (!outcome.ok) {
    if (outcome.reason === "taken") {
      return NextResponse.json({ message: MAILBOX_TAKEN_MESSAGE }, { status: 409 });
    }
    return NextResponse.json({ message: VERIFY_FAILED }, { status: 400 });
  }

  const jar = await cookies();
  jar.set(SESSION_COOKIE, freshRawSid, sessionCookieOptions());
  const created = readStore().users.find((item) => item.id === outcome.userId);
  if (created) await rememberAccount(created.id, freshSidHash);
  if (outcome.claimGuest && previousSidHash) {
    await claimGuestJobsOnTicket(previousSidHash, outcome.userId, outcome.alreadyClean);
  }
  if (outcome.notice) {
    return NextResponse.json({ next: outcome.path, notice: outcome.notice });
  }
  return NextResponse.json({ next: outcome.path });
}
