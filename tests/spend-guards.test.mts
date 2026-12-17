import assert from "node:assert/strict";
import test from "node:test";

import { TOKENS, TRIAL_REUSE_CHECK_DISABLED } from "../src/lib/policy.ts";
import {
  DEFAULT_FREE_FRAME_DAILY_LIMIT,
  calendarDay,
  codesMatch,
  freeFrameDailyLimit,
  freeFramesGrantedToday,
  hashVerifyCode,
  parseFreeFrameDailyLimit,
  trialAttemptSpent,
  trialBlock,
  trialClientId,
  welcomeGrant,
} from "../src/lib/spend-guards.ts";

test("подарок — одно фото каждому новому ящику, пока день не закрыт", () => {
  assert.equal(TOKENS.welcome, 10);
  assert.equal(DEFAULT_FREE_FRAME_DAILY_LIMIT, 100);
  assert.equal(welcomeGrant({ mailboxAlreadyGranted: false, freeFramesClosed: false }), 10);
  assert.equal(welcomeGrant({ mailboxAlreadyGranted: true, freeFramesClosed: false }), 0);
  assert.equal(welcomeGrant({ mailboxAlreadyGranted: false, freeFramesClosed: true }), 0);
});

test("дневной лимит читается из сохранённого числа, включая ноль", () => {
  assert.equal(freeFrameDailyLimit(undefined), 100);
  assert.equal(freeFrameDailyLimit(0), 0);
  assert.equal(freeFrameDailyLimit(100), 100);
  assert.equal(freeFrameDailyLimit(1.5), 100);
  assert.equal(freeFrameDailyLimit(-3), 100);
  assert.equal(parseFreeFrameDailyLimit("0"), 0);
  assert.equal(parseFreeFrameDailyLimit(" 42 "), 42);
  assert.equal(parseFreeFrameDailyLimit(7), 7);
  assert.equal(parseFreeFrameDailyLimit("-1"), null);
  assert.equal(parseFreeFrameDailyLimit("1.5"), null);
  assert.equal(parseFreeFrameDailyLimit(""), null);
});

test("в дневной лимит входят пробный кадр и подарок, день считается по Алматы", () => {
  const evening = new Date("2026-12-17T18:30:00.000Z");
  const afterMidnight = new Date("2026-12-17T19:30:00.000Z");
  assert.equal(calendarDay(evening), "2026-12-17");
  assert.equal(calendarDay(afterMidnight), "2026-12-18");

  const data = {
    users: [
      { welcomeGranted: true, emailVerifiedAt: evening.toISOString(), createdAt: evening.toISOString() },
      { welcomeGranted: true, emailVerifiedAt: "2026-12-16T12:00:00.000Z", createdAt: "2026-12-16T12:00:00.000Z" },
      { welcomeGranted: false, emailVerifiedAt: evening.toISOString(), createdAt: evening.toISOString() },
    ],
    jobs: [
      {
        mode: "trial_photo",
        status: "queued",
        createdAt: afterMidnight.toISOString(),
        shots: [{}],
      },
      {
        mode: "trial_photo",
        status: "failed",
        createdAt: evening.toISOString(),
        shots: [{}],
      },
      {
        mode: "paid_photo",
        status: "ready",
        createdAt: evening.toISOString(),
        shots: [{ ready: true }],
      },
    ],
  };

  assert.equal(freeFramesGrantedToday(data, evening), 1);
  assert.equal(freeFramesGrantedToday(data, afterMidnight), 1);
  assert.equal(freeFramesGrantedToday(data, evening) >= 100, false);
});

test("код из письма совпадает только со своим письмом", () => {
  const hash = hashVerifyCode("a@b.c", "123456");
  assert.equal(codesMatch("a@b.c", "123456", hash), true);
  assert.equal(codesMatch("a@b.c", "000000", hash), false);
  assert.equal(codesMatch("a@b.c", "123456", "zz"), false);
});

test("пробный кадр, который не дошёл до модели, не считается использованным", () => {
  assert.equal(TRIAL_REUSE_CHECK_DISABLED, false);
  assert.equal(
    trialAttemptSpent({ mode: "trial_photo", status: "failed", shots: [{}] }),
    false,
  );
  assert.equal(
    trialAttemptSpent({ mode: "trial_photo", status: "failed", shots: [{ falRequestId: "req-12345678" }] }),
    true,
  );
  assert.equal(trialAttemptSpent({ mode: "trial_photo", status: "queued", shots: [{}] }), true);
});

test("пробный кадр не повторяется с того же подключения", () => {
  const id = trialClientId("ip:203.0.113.5");
  assert.equal(trialBlock([], id), null);
  assert.notEqual(trialClientId("ip:203.0.113.5"), trialClientId("ip:203.0.113.6"));
  const many = Array.from({ length: 100 }, (_, index) => ({ id: `other-${index}` }));
  if (TRIAL_REUSE_CHECK_DISABLED) {
    assert.equal(trialBlock([{ id }], id), null);
    assert.equal(trialBlock(many, id), null);
    return;
  }
  assert.equal(trialBlock([{ id }], id), "repeat");
  assert.equal(trialBlock(many, "new-client"), null);
});
