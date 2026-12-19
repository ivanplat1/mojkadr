import { randomBytes } from "node:crypto";

import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { acceptVerifiedSignup } from "@/lib/accept-signup";
import { readAccountTicket, rememberAccount } from "@/lib/account-session";
import { confirmedPagePath } from "@/lib/confirmed";
import { claimGuestJobsOnTicket } from "@/lib/load-job";
import {
  MAILBOX_TAKEN_MESSAGE,
  canonicalEmail,
  findUserByMailbox,
  normalizeEmail,
  registrationHold,
  safeNextPath,
  validEmail,
  validPassword,
} from "@/lib/input";
import { hashSessionId, verifyPassword } from "@/lib/password";
import {
  PayloadTooLargeError,
  assertSameOrigin,
  checkRateLimit,
  clientKey,
  readFormDataWithLimit,
} from "@/lib/security";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/session-cookie";
import { MAX_VERIFY_SENDS } from "@/lib/spend-guards";
import { readStore, updateStore, type PendingSignup } from "@/lib/store";
import { readViewer } from "@/lib/viewer";
import {
  challengeHashes,
  confirmLink,
  newConfirmToken,
  newVerifyCode,
  publicSiteOrigin,
  stepConfirmation,
  type PendingChallenge,
} from "@/lib/email-confirm";
import { logAuth, mailboxDomain } from "@/lib/auth-log";
import { mailConfigured, sendVerifyCode, verifyMailErrorMessage } from "@/lib/verify-mail";

export const runtime = "nodejs";

const MAX_AUTH_BODY_BYTES = 16 * 1024;
const VERIFY_FAILED = "Код не подошёл или устарел. Проверьте почту и пароль.";
const LINK_FAILED = "Не удалось подготовить ссылку. Письмо не отправлено.";

function challengeOf(pending: PendingSignup): PendingChallenge {
  return {
    email: pending.email,
    codeHash: pending.codeHash,
    linkHash: pending.linkHash ?? "",
    expiresAt: Date.parse(pending.expiresAt),
    attempts: pending.attempts,
  };
}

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
  const domain = mailboxDomain(mailbox);
  logAuth({ step: resend ? "verify.resend" : "verify.start", mode: resend ? "resend" : "verify", mailboxDomain: domain });
  if (!validEmail(email) || !validEmail(mailbox) || !validPassword(password)) {
    logAuth({ step: "verify.input", mode: "verify", mailboxDomain: domain, reason: "invalid" }, "error");
    return NextResponse.json({ message: VERIFY_FAILED }, { status: 400 });
  }

  if (resend) {
    const carriedForResend = await readAccountTicket();
    const store = await readStore();
    const known = carriedForResend
      ? [...store.users, { email: carriedForResend.user.email }]
      : store.users;
    const held = registrationHold(known, email);
    if (held) {
      logAuth({ step: "verify.resend", mode: "resend", mailboxDomain: domain, mailboxFound: true, reason: "409" }, "error");
      return NextResponse.json({ message: held }, { status: 409 });
    }
    if (!mailConfigured()) {
      logAuth({ step: "verify.resend", mode: "resend", mailboxDomain: domain, mailboxFound: false, reason: "not_configured" }, "error");
      return NextResponse.json({ message: "Подтверждение почты ещё не подключено." }, { status: 503 });
    }
    const nextCode = newVerifyCode();
    const nextToken = newConfirmToken();
    const link = confirmLink(publicSiteOrigin(), nextToken);
    if (!link) {
      return NextResponse.json({ message: LINK_FAILED }, { status: 503 });
    }
    const hashes = challengeHashes(mailbox, nextCode, nextToken);
    const issued = await updateStore((draft) => {
      const now = Date.now();
      const pending = (draft.pendingSignups ?? []).find(
        (item) => canonicalEmail(item.email) === mailbox && Date.parse(item.expiresAt) > now,
      );
      if (!pending || pending.sends >= MAX_VERIFY_SENDS || !verifyPassword(password, pending.passwordHash)) {
        return null;
      }
      const previous = {
        email: pending.email,
        codeHash: pending.codeHash,
        linkHash: pending.linkHash,
        sends: pending.sends,
        attempts: pending.attempts,
      };
      pending.email = mailbox;
      pending.codeHash = hashes.codeHash;
      pending.linkHash = hashes.linkHash;
      pending.sends += 1;
      pending.attempts = 0;
      return previous;
    });
    if (!issued) {
      logAuth({ step: "verify.resend", mode: "resend", mailboxDomain: domain, mailboxFound: false, reason: "pending" }, "error");
      return NextResponse.json({ message: VERIFY_FAILED }, { status: 400 });
    }
    const sent = await sendVerifyCode(email, nextCode, link);
    if (!sent.ok) {
      await updateStore((draft) => {
        const pending = (draft.pendingSignups ?? []).find((item) => canonicalEmail(item.email) === mailbox);
        if (!pending || pending.codeHash !== hashes.codeHash) return;
        pending.email = issued.email;
        pending.codeHash = issued.codeHash;
        pending.linkHash = issued.linkHash;
        pending.sends = issued.sends;
        pending.attempts = issued.attempts;
      });
      const message =
        sent.reason === "not_configured"
          ? "Подтверждение почты ещё не подключено."
          : verifyMailErrorMessage(sent.reason, true);
      logAuth(
        { step: "verify.resend", mode: "resend", mailboxDomain: domain, mailboxFound: false, reason: sent.reason },
        "error",
      );
      return NextResponse.json({ message, mail: sent.reason }, { status: 503 });
    }
    logAuth({ step: "verify.resend", mode: "resend", mailboxDomain: domain, mailboxFound: false, reason: "sent" });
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
    const mailboxFound = Boolean(findUserByMailbox(draft.users, mailbox));
    const passwordOk = Boolean(pending && verifyPassword(password, pending.passwordHash));
    const step = stepConfirmation(
      pending ? challengeOf(pending) : null,
      { type: "code", email: mailbox, code: passwordOk ? code : "" },
      now,
    );
    if (!pending || !step.confirmed) {
      if (pending && !step.confirmed) {
        if (step.drop) {
          draft.pendingSignups = (draft.pendingSignups ?? []).filter((item) => canonicalEmail(item.email) !== mailbox);
        } else {
          pending.attempts = step.attempts;
        }
      }
      return { ok: false as const, reason: "failed" as const, mailboxFound, pendingFound: Boolean(pending) };
    }

    const accepted = acceptVerifiedSignup(draft, {
      mailbox,
      typedEmail: email,
      password,
      passwordHash: pending.passwordHash,
      linkHash: pending.linkHash ?? "",
      linkUntil: pending.expiresAt,
      carriedEmail: carried?.user.email ?? null,
      previousSidHash,
      freshSidHash,
      nextPath,
      verifiedAt: step.at,
      userId: pending.userId,
      loginProof: pending.loginProof,
    });
    return { ...accepted, mailboxFound, pendingFound: true };
  });

  if (!outcome.ok) {
    logAuth(
      {
        step: "verify.done",
        mode: "verify",
        mailboxDomain: domain,
        mailboxFound: outcome.mailboxFound,
        reason: outcome.reason,
      },
      "error",
    );
    if (outcome.reason === "taken") {
      return NextResponse.json({ message: MAILBOX_TAKEN_MESSAGE }, { status: 409 });
    }
    return NextResponse.json({ message: VERIFY_FAILED }, { status: 400 });
  }

  logAuth({
    step: "verify.done",
    mode: "verify",
    mailboxDomain: domain,
    mailboxFound: outcome.mailboxFound,
    reason: "ok",
  });

  const jar = await cookies();
  jar.set(SESSION_COOKIE, freshRawSid, sessionCookieOptions());
  const created = (await readStore()).users.find((item) => item.id === outcome.userId);
  if (created) await rememberAccount(created.id, freshSidHash);
  if (outcome.claimGuest && previousSidHash) {
    await claimGuestJobsOnTicket(previousSidHash, outcome.userId, outcome.alreadyClean);
  }
  return NextResponse.json({ next: confirmedPagePath(outcome.notice ? "0" : "1") });
}
