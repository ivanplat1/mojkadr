/**
 * Temporary test switch. Must be turned OFF before a real launch.
 * While true, a repeat free/trial photo is not refused for the same session,
 * cookie, connection, or account, and the site-wide guest trial budget is not enforced.
 */
export const TRIAL_REUSE_CHECK_DISABLED: boolean = true;

export const TOKENS = {
  photo: 10,
  photoshoot: 60,
  welcome: 10,
  freeEdits: 2,
} as const;

export const SHOTS_IN_SET = 6;

export type JobMode = "trial_photo" | "paid_photo" | "paid_photoshoot";

export type ViewerState = {
  isAuthenticated: boolean;
  tokens: number;
  trialUsed: boolean;
};

export type StartDecision =
  | {
      ok: true;
      mode: JobMode;
      tokensToCharge: number;
      watermark: boolean;
      shotCount: number;
    }
  | {
      ok: false;
      reason: "need_account" | "trial_used" | "not_enough_tokens";
      required?: number;
      balance?: number;
    };

export function decideStart(
  intent: "single" | "photoshoot",
  viewer: ViewerState,
): StartDecision {
  if (intent === "photoshoot") {
    if (!viewer.isAuthenticated) {
      return { ok: false, reason: "need_account" };
    }
    if (viewer.tokens < TOKENS.photoshoot) {
      return {
        ok: false,
        reason: "not_enough_tokens",
        required: TOKENS.photoshoot,
        balance: viewer.tokens,
      };
    }
    return {
      ok: true,
      mode: "paid_photoshoot",
      tokensToCharge: TOKENS.photoshoot,
      watermark: false,
      shotCount: SHOTS_IN_SET,
    };
  }

  if (!viewer.isAuthenticated) {
    if (viewer.trialUsed && !TRIAL_REUSE_CHECK_DISABLED) {
      return { ok: false, reason: "trial_used" };
    }
    return {
      ok: true,
      mode: "trial_photo",
      tokensToCharge: 0,
      watermark: true,
      shotCount: 1,
    };
  }

  if (viewer.tokens < TOKENS.photo) {
    return {
      ok: false,
      reason: "not_enough_tokens",
      required: TOKENS.photo,
      balance: viewer.tokens,
    };
  }

  return {
    ok: true,
    mode: "paid_photo",
    tokensToCharge: TOKENS.photo,
    watermark: false,
    shotCount: 1,
  };
}

export function decideEdit(job: {
  mode: JobMode;
  watermark: boolean;
  editsUsed: number;
}): { ok: true } | { ok: false; reason: "edit_closed" | "edit_limit" } {
  if (job.mode !== "trial_photo" || !job.watermark) {
    return { ok: false, reason: "edit_closed" };
  }
  if (job.editsUsed >= TOKENS.freeEdits) {
    return { ok: false, reason: "edit_limit" };
  }
  return { ok: true };
}

export type AttachableJob = {
  sessionId: string;
  userId: string | null;
  mode: JobMode;
  watermark: boolean;
};

/**
 * Привязывает гостевые работы текущей сессии к аккаунту.
 * Уже привязанные к другому аккаунту работы никогда не переназначаются.
 * Чистое пробное фото снимаем с водяного знака только один раз на аккаунт.
 * Пока TRIAL_REUSE_CHECK_DISABLED, повтор в этой сессии тоже открывается без знака.
 */
export function attachSessionJobs<T extends AttachableJob>(
  jobs: T[],
  sessionId: string,
  userId: string,
  userAlreadyHasCleanTrial: boolean,
): T[] {
  let unlocked = false;
  return jobs.map((job) => {
    if (job.sessionId !== sessionId || job.userId !== null) return job;
    if (job.mode !== "trial_photo") {
      return { ...job, userId };
    }
    if (!TRIAL_REUSE_CHECK_DISABLED && (userAlreadyHasCleanTrial || unlocked)) {
      return { ...job, userId, watermark: true };
    }
    unlocked = true;
    return { ...job, userId, watermark: false };
  });
}
