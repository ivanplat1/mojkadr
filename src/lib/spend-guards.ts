import { createHash, timingSafeEqual } from "node:crypto";

import { TOKENS, TRIAL_REUSE_CHECK_DISABLED } from "./policy";

/** Бесплатные кадры за календарный день, если модератор ещё не сохранил своё число. */
export const DEFAULT_FREE_FRAME_DAILY_LIMIT = 100;
/** Календарный день лимита. Полночь по Алматы, не по UTC. */
export const FREE_FRAME_DAY_ZONE = "Asia/Almaty";
/** Сколько раз один пакет можно начислить заглушкой на весь сервис. */
export const STUB_PACK_SITE_LIMIT = 1;
export const VERIFY_TTL_MS = 20 * 60 * 1000;
export const MAX_VERIFY_ATTEMPTS = 5;
export const MAX_VERIFY_SENDS = 3;

/** Подарок новому ящику. Повторно тот же ящик его не получает, и дневной лимит тоже закрывает выдачу. */
export function welcomeGrant(input: { mailboxAlreadyGranted: boolean; freeFramesClosed: boolean }): number {
  if (input.mailboxAlreadyGranted || input.freeFramesClosed) return 0;
  return TOKENS.welcome;
}

export function calendarDay(value: string | Date, timeZone = FREE_FRAME_DAY_ZONE): string | null {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Сохранённое модератором число. Пустое или битое поле значит значение по умолчанию, ноль — законный лимит. */
export function freeFrameDailyLimit(stored: unknown): number {
  if (typeof stored === "number" && Number.isSafeInteger(stored) && stored >= 0) return stored;
  return DEFAULT_FREE_FRAME_DAILY_LIMIT;
}

export function parseFreeFrameDailyLimit(value: unknown): number | null {
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) return value;
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    const parsed = Number(value.trim());
    if (Number.isSafeInteger(parsed)) return parsed;
  }
  return null;
}

type FreeFrameUser = { welcomeGranted?: boolean; emailVerifiedAt?: string; createdAt: string };
type FreeFrameJob = {
  mode: string;
  status: string;
  createdAt: string;
  shots: { ready?: boolean; falRequestId?: string; resultUrl?: string }[];
};

/** Пробный кадр гостя, который реально отдан, и подарок после подтверждения почты. Варианты пробного кадра не считаются. */
export function freeFramesGrantedToday(
  data: { users: readonly FreeFrameUser[]; jobs: readonly FreeFrameJob[] },
  now: Date = new Date(),
): number {
  const day = calendarDay(now);
  if (!day) return 0;
  const welcomes = data.users.filter((user) => {
    if (!user.welcomeGranted) return false;
    return calendarDay(user.emailVerifiedAt ?? user.createdAt) === day;
  }).length;
  const trials = data.jobs.filter((job) => {
    if (job.mode !== "trial_photo" || !trialAttemptSpent(job)) return false;
    return calendarDay(job.createdAt) === day;
  }).length;
  return welcomes + trials;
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

export function trialBlock(claims: { id: string }[], clientId: string): "repeat" | null {
  if (TRIAL_REUSE_CHECK_DISABLED) return null;
  if (claims.some((claim) => claim.id === clientId)) return "repeat";
  return null;
}
