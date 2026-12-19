import { randomBytes } from "node:crypto";

import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

import { acceptVerifiedSignup, resumeConfirmedSession } from "@/lib/accept-signup";
import { rememberAccount, readAccountTicket } from "@/lib/account-session";
import { claimGuestJobsOnTicket } from "@/lib/load-job";
import {
  findByConfirmLink,
  linkOpenCounts,
  replayConfirmedLink,
  stepConfirmation,
  type PendingChallenge,
} from "@/lib/email-confirm";
import { canonicalEmail } from "@/lib/input";
import { hashSessionId } from "@/lib/password";
import { checkRateLimit, clientKey } from "@/lib/security";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/session-cookie";
import { updateStore, type PendingSignup } from "@/lib/store";
import { readViewer } from "@/lib/viewer";
import { logAuth, mailboxDomain } from "@/lib/auth-log";

export const runtime = "nodejs";

function page(request: NextRequest, status: "ok" | "bad" | "taken", gift: "0" | "1" | null) {
  const url = request.nextUrl.clone();
  url.pathname = "/auth/confirmed";
  url.search = "";
  url.searchParams.set("status", status);
  if (gift) url.searchParams.set("gift", gift);
  return NextResponse.redirect(url);
}

function challenge(pending: PendingSignup): PendingChallenge {
  return {
    email: pending.email,
    codeHash: pending.codeHash,
    linkHash: pending.linkHash ?? "",
    expiresAt: Date.parse(pending.expiresAt),
    attempts: pending.attempts,
  };
}

export async function HEAD() {
  return new NextResponse(null, { status: 200 });
}

export async function GET(request: NextRequest) {
  if (!linkOpenCounts(request.headers)) {
    logAuth({ step: "confirm.prefetch", mode: "confirm", reason: "ignored" });
    return new NextResponse(null, { status: 204 });
  }

  logAuth({ step: "confirm.start", mode: "confirm" });

  const token = request.nextUrl.searchParams.get("token")?.trim() ?? "";
  const viewer = await readViewer();
  const key = clientKey(request, viewer.sid);
  if (!checkRateLimit("confirm-link", key, 30, 15 * 60 * 1000, 60)) {
    logAuth({ step: "confirm.done", mode: "confirm", reason: "rate" }, "error");
    return page(request, "bad", null);
  }

  const carried = await readAccountTicket();
  const previousSidHash = viewer.sid;
  const freshRawSid = randomBytes(32).toString("hex");
  const freshSidHash = hashSessionId(freshRawSid);

  const outcome = await updateStore((draft) => {
    const now = Date.now();
    const replay = replayConfirmedLink(draft.users, token, now);
    if (replay) {
      const resumed = resumeConfirmedSession(draft, {
        userId: replay.id,
        previousSidHash,
        freshSidHash,
        nextPath: "/gallery",
      });
      return resumed.ok
        ? { ...resumed, replay: true as const, mailboxFound: true, mailboxDomain: mailboxDomain(replay.email) }
        : { ok: false as const, reason: "bad" as const, mailboxFound: true, mailboxDomain: mailboxDomain(replay.email) };
    }

    const pending = findByConfirmLink(draft.pendingSignups ?? [], token);
    const step = stepConfirmation(pending ? challenge(pending) : null, { type: "link", token }, now);
    if (!pending || !step.confirmed) {
      if (pending && !step.confirmed && step.drop) {
        const mailbox = canonicalEmail(pending.email);
        draft.pendingSignups = (draft.pendingSignups ?? []).filter((item) => canonicalEmail(item.email) !== mailbox);
      }
      return {
        ok: false as const,
        reason: "bad" as const,
        mailboxFound: false,
        mailboxDomain: mailboxDomain(pending?.email),
      };
    }

    const accepted = acceptVerifiedSignup(draft, {
      mailbox: canonicalEmail(pending.email),
      typedEmail: pending.email,
      password: null,
      passwordHash: pending.passwordHash,
      linkHash: pending.linkHash ?? "",
      linkUntil: pending.expiresAt,
      carriedEmail: carried?.user.email ?? null,
      previousSidHash,
      freshSidHash,
      nextPath: "/gallery",
      verifiedAt: step.at,
      userId: pending.userId,
      loginProof: pending.loginProof,
    });
    if (!accepted.ok) {
      return {
        ok: false as const,
        reason: "taken" as const,
        mailboxFound: true,
        mailboxDomain: mailboxDomain(pending.email),
      };
    }
    return {
      ...accepted,
      replay: false as const,
      mailboxFound: false,
      mailboxDomain: mailboxDomain(pending.email),
    };
  });

  if (!outcome.ok) {
    logAuth(
      {
        step: "confirm.done",
        mode: "confirm",
        mailboxFound: outcome.mailboxFound,
        mailboxDomain: outcome.mailboxDomain,
        reason: outcome.reason,
      },
      "error",
    );
    return page(request, outcome.reason === "taken" ? "taken" : "bad", null);
  }

  logAuth({
    step: "confirm.done",
    mode: "confirm",
    mailboxFound: outcome.mailboxFound,
    mailboxDomain: outcome.mailboxDomain,
    reason: outcome.replay ? "replay" : "ok",
  });

  const jar = await cookies();
  jar.set(SESSION_COOKIE, freshRawSid, sessionCookieOptions());
  await rememberAccount(outcome.userId, freshSidHash);
  if (outcome.claimGuest && previousSidHash) {
    await claimGuestJobsOnTicket(previousSidHash, outcome.userId, outcome.alreadyClean);
  }
  if (outcome.replay) return page(request, "ok", null);
  return page(request, "ok", outcome.notice ? "0" : "1");
}
