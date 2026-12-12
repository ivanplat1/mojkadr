import { createHash, timingSafeEqual } from "node:crypto";

import { TOKENS, TRIAL_REUSE_CHECK_DISABLED } from "./policy";

/** Сколько новых подтверждённых аккаунтов ещё могут получить подарок. */
export const WELCOME_ACCOUNT_LIMIT = 3;
/** Сколько гостевых кадров модель может собрать на один запуск хранилища. */
export const GUEST_FAL_TRIAL_LIMIT = 20;
/** Сколько раз один пакет можно начислить заглушкой на весь сервис. */
export const STUB_PACK_SITE_LIMIT = 1;
export const VERIFY_TTL_MS = 20 * 60 * 1000;
export const MAX_VERIFY_ATTEMPTS = 5;
export const MAX_VERIFY_SENDS = 3;

export function welcomeGrant(alreadyGranted: number): number {
  if (alreadyGranted >= WELCOME_ACCOUNT_LIMIT) return 0;
  return TOKENS.welcome;
}

export function hashVerifyCode(email: string, code: string): string {
  return createHash("sha256").update(`mojkadr-verify:${email}:${code}`).digest("hex");
}

export function codesMatch(email: string, code: string, hash: string): boolean {
  if (!/^[0-9a-f]{64}$/.test(hash)) return false;
  const left = createHash("sha256").update(`mojkadr-verify:${email}:${code}`).digest();
  const right = Buffer.from(hash, "hex");
  return timingSafeEqual(left, right);
}

export function trialClientId(clientKeyValue: string): string {
  return createHash("sha256").update(`mojkadr-trial:${clientKeyValue}`).digest("hex");
}

/** A failed trial that never reached fal does not use up the free photo. */
export function trialAttemptSpent(job: {
  mode: string;
  status: string;
  shots: { ready?: boolean; falRequestId?: string; resultUrl?: string }[];
}): boolean {
  if (job.mode !== "trial_photo") return false;
  if (job.status === "queued" || job.status === "ready") return true;
  return job.shots.some((shot) => Boolean(shot.ready || shot.falRequestId || shot.resultUrl));
}

export function trialBlock(
  claims: { id: string; fal?: boolean }[],
  clientId: string,
  useFal: boolean,
): "repeat" | "budget" | null {
  if (TRIAL_REUSE_CHECK_DISABLED) return null;
  if (claims.some((claim) => claim.id === clientId)) return "repeat";
  if (useFal && claims.filter((claim) => claim.fal).length >= GUEST_FAL_TRIAL_LIMIT) return "budget";
  return null;
}
