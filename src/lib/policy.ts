/**
 * Stays off on the live site. A guest gets one trial photo, and the daily
 * free-frame ceiling still applies. Turning this on lets every visitor run
 * generations without the per-connection trial check or that daily ceiling.
 */
export const TRIAL_REUSE_CHECK_DISABLED: boolean = false;

export const TOKENS = {
  photo: 10,
  /** Nano Banana Pro is $0.15 per frame, against $0.08 for Nano Banana 2. */
  photoPro: 20,
  photoshoot: 60,
  photoshootPro: 120,
  welcome: 10,
  freeEdits: 2,
} as const;

export const SHOTS_IN_SET = 6;

export type JobMode = "trial_photo" | "paid_photo" | "paid_photoshoot";

export type ViewerState = {
  isAuthenticated: boolean;
  tokens: number;
  trialUsed: boolean;
  freeFramesClosed?: boolean;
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
      reason: "need_account" | "trial_used" | "free_frames_closed" | "not_enough_tokens";
      required?: number;
      balance?: number;
    };

export function decideStart(
  intent: "single" | "photoshoot",
  viewer: ViewerState,
  pro = false,
): StartDecision {
  const setCost = pro ? TOKENS.photoshootPro : TOKENS.photoshoot;
  const photoCost = pro ? TOKENS.photoPro : TOKENS.photo;

  if (pro && !viewer.isAuthenticated) {
    return { ok: false, reason: "need_account" };
  }

  if (intent === "photoshoot") {
    if (!viewer.isAuthenticated) {
      return { ok: false, reason: "need_account" };
    }
    if (viewer.tokens < setCost) {
      return {
        ok: false,
        reason: "not_enough_tokens",
        required: setCost,
        balance: viewer.tokens,
      };
    }
    return {
      ok: true,
      mode: "paid_photoshoot",
      tokensToCharge: setCost,
      watermark: false,
      shotCount: SHOTS_IN_SET,
    };
  }

  if (!viewer.isAuthenticated) {
    if (!TRIAL_REUSE_CHECK_DISABLED && viewer.trialUsed) {
      return { ok: false, reason: "trial_used" };
    }
    if (!TRIAL_REUSE_CHECK_DISABLED && viewer.freeFramesClosed) {
      return { ok: false, reason: "free_frames_closed" };
    }
    return {
      ok: true,
      mode: "trial_photo",
      tokensToCharge: 0,
      watermark: true,
      shotCount: 1,
    };
  }

  if (viewer.tokens < photoCost) {
    return {
      ok: false,
      reason: "not_enough_tokens",
      required: photoCost,
      balance: viewer.tokens,
    };
  }

  return {
    ok: true,
    mode: "paid_photo",
    tokensToCharge: photoCost,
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
