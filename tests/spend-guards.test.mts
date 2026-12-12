import assert from "node:assert/strict";
import test from "node:test";

import { TOKENS, TRIAL_REUSE_CHECK_DISABLED } from "../src/lib/policy.ts";
import {
  GUEST_FAL_TRIAL_LIMIT,
  WELCOME_ACCOUNT_LIMIT,
  codesMatch,
  hashVerifyCode,
  trialAttemptSpent,
  trialBlock,
  trialClientId,
  welcomeGrant,
} from "../src/lib/spend-guards.ts";

test("подарок есть только у первых подтверждённых аккаунтов и это одно фото", () => {
  assert.equal(TOKENS.welcome, 10);
  assert.equal(welcomeGrant(0), 10);
  assert.equal(welcomeGrant(WELCOME_ACCOUNT_LIMIT - 1), 10);
  assert.equal(welcomeGrant(WELCOME_ACCOUNT_LIMIT), 0);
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

test("пробный кадр не повторяется с того же подключения и упирается в общий лимит", () => {
  const id = trialClientId("ip:203.0.113.5");
  assert.equal(trialBlock([], id, true), null);
  assert.notEqual(trialClientId("ip:203.0.113.5"), trialClientId("ip:203.0.113.6"));
  const full = Array.from({ length: GUEST_FAL_TRIAL_LIMIT }, (_, index) => ({
    id: `other-${index}`,
    fal: true,
  }));
  if (TRIAL_REUSE_CHECK_DISABLED) {
    assert.equal(trialBlock([{ id, fal: true }], id, true), null);
    assert.equal(trialBlock(full, id, true), null);
    assert.equal(trialBlock(full, id, false), null);
    return;
  }
  assert.equal(trialBlock([{ id, fal: true }], id, true), "repeat");
  assert.equal(trialBlock(full, id, true), "budget");
  assert.equal(trialBlock(full, id, false), null);
});
