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
  /** Default photoshoot: SHOTS_IN_SET frames at the single-photo price. */
  photoshoot: 60,
  photoshootPro: 120,
  welcome: 10,
  freeEdits: 2,
} as const;

/** Default photoshoot length. The buyer can choose any count in the range below. */
export const SHOTS_IN_SET = 6;
export const PHOTOSHOOT_SHOTS_MIN = 3;
export const PHOTOSHOOT_SHOTS_MAX = 10;

export function photoshootRangeMessage(): string {
  return `В фотосессии нужно от ${PHOTOSHOOT_SHOTS_MIN} до ${PHOTOSHOOT_SHOTS_MAX} кадров.`;
}

export function isPhotoshootShotCount(value: number): boolean {
  return Number.isInteger(value) && value >= PHOTOSHOOT_SHOTS_MIN && value <= PHOTOSHOOT_SHOTS_MAX;
}

export function photoshootTokenCost(shotCount: number, pro = false): number {
  return (pro ? TOKENS.photoPro : TOKENS.photo) * shotCount;
}

/**
 * Empty value keeps the default of 6. Any other value must be an integer from 3 to 10.
 */
export function parseBuyerShotCount(raw: unknown): number | null {
  if (raw == null || raw === "") return SHOTS_IN_SET;
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const text = String(raw).trim();
  if (!/^\d{1,2}$/.test(text)) return null;
  const count = Number(text);
  return isPhotoshootShotCount(count) ? count : null;
}

export function photoshootShotList<T extends { title: string }>(shots: readonly T[], count: number): T[] {
  if (!isPhotoshootShotCount(count) || shots.length === 0) return [];
  return Array.from({ length: count }, (_, index) => {
    if (index < shots.length) return shots[index];
    const base = shots[index % shots.length];
    return { ...base, title: `${base.title} · ${index + 1}` };
  });
}

/**
 * Empty value keeps the first frame. Any other value must match a shot id on the look.
 */
export function parseChosenShot<T extends { id: string }>(raw: unknown, shots: readonly T[]): T | null {
  if (shots.length === 0) return null;
  if (raw == null || raw === "") return shots[0] ?? null;
  if (typeof raw !== "string") return null;
  const id = raw.trim();
  if (!id) return shots[0] ?? null;
  return shots.find((shot) => shot.id === id) ?? null;
}

/** Photoshoot series stays the default. Trial and a paid single frame use one chosen shot. */
export function photoshootUsesSeries(kind: "photo" | "photoshoot", mode: string): boolean {
  return kind === "photoshoot" && mode !== "trial" && mode !== "photo";
}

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
      reason: "need_account" | "trial_used" | "free_frames_closed" | "not_enough_tokens" | "shot_count";
      required?: number;
      balance?: number;
    };

export function decideStart(
  intent: "single" | "photoshoot",
  viewer: ViewerState,
  pro = false,
  shotCount = SHOTS_IN_SET,
): StartDecision {
  const photoCost = pro ? TOKENS.photoPro : TOKENS.photo;

  if (pro && !viewer.isAuthenticated) {
    return { ok: false, reason: "need_account" };
  }

  if (intent === "photoshoot") {
    if (!viewer.isAuthenticated) {
      return { ok: false, reason: "need_account" };
    }
    if (!isPhotoshootShotCount(shotCount)) {
      return { ok: false, reason: "shot_count" };
    }
    const setCost = photoshootTokenCost(shotCount, pro);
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
      shotCount,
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
