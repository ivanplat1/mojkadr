import { createHash, createHmac, timingSafeEqual } from "node:crypto";

import { canAccessJob } from "./ownership";
import { attachSessionJobs, type JobMode } from "./policy";
import { allowedResultUrl, type FalModelId } from "./provider-config";
import { AGE_MAX, AGE_MIN, WISH_MAX, type FrameRefinement } from "./refinements";

export const JOB_TICKET_COOKIE = "mj_job";
/** One cookie is too small for a trial and a later paid frame. Extra names keep the older results. */
export const JOB_TICKET_CHUNK_NAMES = [
  JOB_TICKET_COOKIE,
  "mj_job_1",
  "mj_job_2",
  "mj_job_3",
  "mj_job_4",
  "mj_job_5",
  "mj_job_6",
  "mj_job_7",
] as const;

const TICKET_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_FUTURE_MS = 40 * 24 * 60 * 60 * 1000;
const MAX_TICKET_CHARS = 3500;
const MAX_TOKEN_CHARS = 4096;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SID_RE = /^[0-9a-f]{32,128}$/i;
const SLUG_RE = /^[a-z0-9-]{1,80}$/;
const SHOT_KEY_RE = /^[a-z0-9-]{1,64}$/;

export type TicketShot = {
  id: string;
  templateShotId: string;
  title: string;
  seed: number;
  ready?: boolean;
  attempts?: number;
  error?: string;
  costRub?: number;
  resultUrl?: string;
  falRequestId?: string;
  falSubmittedAt?: string;
};

export type TicketJob = {
  id: string;
  sessionId: string;
  userId: string | null;
  templateSlug: string;
  templateTitle: string;
  mode: JobMode;
  status: "ready" | "queued" | "failed";
  tokensCharged: number;
  watermark: boolean;
  editsUsed: number;
  shots: TicketShot[];
  sourceFiles: { name: string; type: string; size: number }[];
  sourceUrls?: string[];
  createdAt: string;
  provider?: "mock" | "fal";
  falModel?: FalModelId;
  providerCostRub?: number;
  error?: string;
  lockUntil?: string;
  lockedShotId?: string;
  transferConsentAt?: string;
  childPhotoAt?: string;
  refine?: FrameRefinement;
  /** Grows when a shot is removed, so an older copy cannot put that shot back. */
  shotsRev?: number;
};

export type JobViewer = { sid: string | null; userId: string | null };

export function jobTicketCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 60 * 24,
    secure: process.env.NODE_ENV === "production",
  };
}

function ticketKey(falKey: string): Buffer {
  return createHash("sha256").update(falKey).digest();
}

function signPayload(payload: string, falKey: string): string {
  return createHmac("sha256", ticketKey(falKey)).update(payload).digest("base64url");
}

function signaturesMatch(actual: string, expected: string): boolean {
  const left = Buffer.from(actual);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function text(value: unknown, max: number, min = 1): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max || trimmed.includes("\0")) return null;
  return trimmed;
}

function intIn(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) return null;
  return value;
}

function finite(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) return null;
  return value;
}

function optionalText(value: unknown, max: number): string | undefined | null {
  if (value === undefined || value === null) return undefined;
  return text(value, max);
}

function modeOf(value: unknown): JobMode | null {
  if (value === "trial_photo" || value === "paid_photo" || value === "paid_photoshoot") return value;
  return null;
}

function statusOf(value: unknown): TicketJob["status"] | null {
  if (value === "ready" || value === "queued" || value === "failed") return value;
  return null;
}

function providerOf(value: unknown): TicketJob["provider"] | null {
  if (value === undefined || value === null) return undefined;
  if (value === "mock" || value === "fal") return value;
  return null;
}

function modelOf(value: unknown): FalModelId | undefined | null {
  if (value === undefined || value === null) return undefined;
  if (value === "nano-banana" || value === "nano-banana-2" || value === "nano-banana-pro") return value;
  return null;
}

function userIdOf(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value === "string" && UUID_RE.test(value)) return value;
  return undefined;
}

function urlsOf(value: unknown): string[] | undefined | null {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value) || value.length > 8) return null;
  const urls: string[] = [];
  for (const item of value) {
    const url = text(item, 500);
    if (!url || !allowedResultUrl(url)) return null;
    urls.push(url);
  }
  return urls;
}

function shotsOf(value: unknown): TicketShot[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > 12) return null;
  const shots: TicketShot[] = [];
  for (const item of value) {
    const record = asRecord(item);
    if (!record) return null;
    const id = text(record.id, 36);
    const templateShotId = text(record.templateShotId, 64);
    const title = text(record.title, 200);
    const seed = intIn(record.seed, 0, 1_000_000_000);
    if (!id || !UUID_RE.test(id) || !templateShotId || !SHOT_KEY_RE.test(templateShotId) || !title || seed === null) {
      return null;
    }
    const shot: TicketShot = { id, templateShotId, title, seed };
    if (record.ready !== undefined && record.ready !== null) {
      if (typeof record.ready !== "boolean") return null;
      shot.ready = record.ready;
    }
    if (record.attempts !== undefined && record.attempts !== null) {
      const attempts = intIn(record.attempts, 0, 20);
      if (attempts === null) return null;
      shot.attempts = attempts;
    }
    const error = optionalText(record.error, 500);
    if (error === null) return null;
    if (error) shot.error = error;
    if (record.costRub !== undefined && record.costRub !== null) {
      const costRub = finite(record.costRub, 0, 1_000_000);
      if (costRub === null) return null;
      shot.costRub = costRub;
    }
    if (record.resultUrl !== undefined && record.resultUrl !== null) {
      const resultUrl = text(record.resultUrl, 500);
      if (!resultUrl || !allowedResultUrl(resultUrl)) return null;
      shot.resultUrl = resultUrl;
    }
    if (record.falRequestId !== undefined && record.falRequestId !== null) {
      const falRequestId = text(record.falRequestId, 128);
      if (!falRequestId || !/^[A-Za-z0-9_-]{8,128}$/.test(falRequestId)) return null;
      shot.falRequestId = falRequestId;
    }
    const falSubmittedAt = optionalText(record.falSubmittedAt, 40);
    if (falSubmittedAt === null) return null;
    if (falSubmittedAt) shot.falSubmittedAt = falSubmittedAt;
    shots.push(shot);
  }
  return shots;
}

function filesOf(value: unknown): TicketJob["sourceFiles"] | null {
  if (!Array.isArray(value) || value.length > 8) return null;
  const files: TicketJob["sourceFiles"] = [];
  for (const item of value) {
    const record = asRecord(item);
    if (!record) return null;
    const name = text(record.name, 120);
    const type = typeof record.type === "string" && record.type.length <= 80 && !record.type.includes("\0") ? record.type : null;
    const size = intIn(record.size, 0, 20_000_000);
    if (!name || type === null || size === null) return null;
    files.push({ name, type, size });
  }
  return files;
}

function refineOf(value: unknown): FrameRefinement | undefined | null {
  if (value === undefined || value === null) return undefined;
  const record = asRecord(value);
  if (!record) return null;
  const age = ageOf(record.age);
  if (age === null) return null;
  if (record.smooth !== undefined && record.smooth !== null && typeof record.smooth !== "boolean") return null;
  const smooth = record.smooth === true;
  const wish = optionalText(record.wish, WISH_MAX);
  if (wish === null) return null;
  if (age === undefined && !smooth && !wish) return undefined;
  return { ...(age !== undefined ? { age } : {}), smooth, ...(wish ? { wish } : {}) };
}

function revisionOf(value: unknown): number | undefined | null {
  if (value === undefined || value === null) return undefined;
  return intIn(value, 0, 10_000);
}

function ageOf(value: unknown): number | undefined | null {
  if (value === undefined || value === null) return undefined;
  if (value === "same" || value === "younger" || value === "older") return undefined;
  if (typeof value !== "number" || !Number.isInteger(value) || value < AGE_MIN || value > AGE_MAX) return null;
  return value;
}

/** Copies only job fields. Image bytes and unknown properties are dropped. */
export function sanitizeJob(value: unknown): TicketJob | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = text(record.id, 36);
  const sessionId = text(record.sessionId, 128);
  const templateSlug = text(record.templateSlug, 80);
  const templateTitle = text(record.templateTitle, 200);
  const mode = modeOf(record.mode);
  const status = statusOf(record.status);
  const tokensCharged = intIn(record.tokensCharged, 0, 100_000);
  const editsUsed = intIn(record.editsUsed, 0, 100);
  const createdAt = text(record.createdAt, 40, 16);
  const shots = shotsOf(record.shots);
  const sourceFiles = filesOf(record.sourceFiles);
  const sourceUrls = urlsOf(record.sourceUrls);
  const provider = providerOf(record.provider);
  const falModel = modelOf(record.falModel);
  const error = optionalText(record.error, 500);
  const lockUntil = optionalText(record.lockUntil, 40);
  const transferConsentAt = optionalText(record.transferConsentAt, 40);
  const childPhotoAt = optionalText(record.childPhotoAt, 40);
  const refine = refineOf(record.refine);
  const userId = userIdOf(record.userId);
  const shotsRev = revisionOf(record.shotsRev);
  if (
    !id ||
    !UUID_RE.test(id) ||
    !sessionId ||
    !SID_RE.test(sessionId) ||
    userId === undefined ||
    !templateSlug ||
    !SLUG_RE.test(templateSlug) ||
    !templateTitle ||
    !mode ||
    !status ||
    tokensCharged === null ||
    typeof record.watermark !== "boolean" ||
    editsUsed === null ||
    !createdAt ||
    !shots ||
    !sourceFiles ||
    sourceUrls === null ||
    provider === null ||
    falModel === null ||
    error === null ||
    lockUntil === null ||
    transferConsentAt === null ||
    childPhotoAt === null ||
    refine === null ||
    shotsRev === null
  ) {
    return null;
  }

  let lockedShotId: string | undefined;
  if (record.lockedShotId !== undefined && record.lockedShotId !== null) {
    const locked = text(record.lockedShotId, 36);
    if (!locked || !UUID_RE.test(locked)) return null;
    lockedShotId = locked;
  }

  let providerCostRub: number | undefined;
  if (record.providerCostRub !== undefined && record.providerCostRub !== null) {
    const cost = finite(record.providerCostRub, 0, 1_000_000);
    if (cost === null) return null;
    providerCostRub = cost;
  }

  const job: TicketJob = {
    id,
    sessionId,
    userId,
    templateSlug,
    templateTitle,
    mode,
    status,
    tokensCharged,
    watermark: record.watermark,
    editsUsed,
    shots,
    sourceFiles,
    createdAt,
    ...(sourceUrls && sourceUrls.length > 0 ? { sourceUrls } : {}),
    ...(provider ? { provider } : {}),
    ...(falModel ? { falModel } : {}),
    ...(providerCostRub !== undefined ? { providerCostRub } : {}),
    ...(error ? { error } : {}),
    ...(lockUntil ? { lockUntil } : {}),
    ...(lockedShotId ? { lockedShotId } : {}),
    ...(transferConsentAt ? { transferConsentAt } : {}),
    ...(childPhotoAt ? { childPhotoAt } : {}),
    ...(refine ? { refine } : {}),
    ...(shotsRev ? { shotsRev } : {}),
  };
  return job;
}

function encode(jobs: TicketJob[], falKey: string, now: number): string {
  const payload = Buffer.from(JSON.stringify({ v: 1, exp: now + TICKET_TTL_MS, jobs }), "utf8").toString("base64url");
  return `${payload}.${signPayload(payload, falKey)}`;
}

export function signJobTicket(jobs: readonly TicketJob[], falKey: string, now = Date.now()): string {
  const safe: TicketJob[] = [];
  for (const job of jobs) {
    const clean = sanitizeJob(job);
    if (clean) safe.push(clean);
    if (safe.length >= 8) break;
  }
  let kept = safe;
  let token = encode(kept, falKey, now);
  while (token.length > MAX_TICKET_CHARS && kept.length > 1) {
    kept = kept.slice(0, -1);
    token = encode(kept, falKey, now);
  }
  return token;
}

export function readTicketJobs(token: string, falKey: string, now = Date.now()): TicketJob[] | null {
  if (!falKey || token.length === 0 || token.length > MAX_TOKEN_CHARS) return null;
  const dot = token.indexOf(".");
  if (dot <= 0 || dot !== token.lastIndexOf(".")) return null;
  const payload = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  if (!signaturesMatch(signature, signPayload(payload, falKey))) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  const record = asRecord(parsed);
  if (!record || record.v !== 1 || typeof record.exp !== "number") return null;
  if (!Number.isFinite(record.exp) || record.exp < now || record.exp > now + MAX_FUTURE_MS) return null;
  if (!Array.isArray(record.jobs)) return null;

  const jobs: TicketJob[] = [];
  for (const item of record.jobs.slice(0, 8)) {
    const job = sanitizeJob(item);
    if (job) jobs.push(job);
  }
  return jobs;
}

function slimForTicket(job: TicketJob): TicketJob {
  return {
    ...job,
    shots: job.shots.map((shot) => {
      if (!shot.resultUrl) return shot;
      const next = { ...shot };
      delete next.falRequestId;
      delete next.falSubmittedAt;
      return next;
    }),
  };
}

/** Split jobs across cookies. A new frame must not erase an older one that no longer fits beside it. */
export function packJobTickets(jobs: readonly TicketJob[], falKey: string, now = Date.now()): string[] {
  const safe: TicketJob[] = [];
  for (const job of jobs) {
    const clean = sanitizeJob(slimForTicket(job));
    if (clean) safe.push(clean);
    if (safe.length >= JOB_TICKET_CHUNK_NAMES.length) break;
  }
  const groups: TicketJob[][] = [];
  let bucket: TicketJob[] = [];
  for (const job of safe) {
    const token = signJobTicket([...bucket, job], falKey, now);
    const decoded = readTicketJobs(token, falKey, now);
    if (decoded && decoded.length === bucket.length + 1) {
      bucket = [...bucket, job];
      continue;
    }
    if (bucket.length > 0) groups.push(bucket);
    bucket = [job];
  }
  if (bucket.length > 0) groups.push(bucket);

  const chunks: string[] = [];
  for (const group of groups) {
    if (chunks.length >= JOB_TICKET_CHUNK_NAMES.length) break;
    const token = signJobTicket(group, falKey, now);
    const decoded = readTicketJobs(token, falKey, now);
    if (!decoded || decoded.length !== group.length) continue;
    chunks.push(token);
  }
  return chunks;
}

export function readPackedTicketJobs(
  tokens: readonly (string | null | undefined)[],
  falKey: string,
  now = Date.now(),
): TicketJob[] {
  const jobs: TicketJob[] = [];
  const seen = new Set<string>();
  for (const token of tokens) {
    if (!token) continue;
    const part = readTicketJobs(token, falKey, now);
    if (!part) continue;
    for (const job of part) {
      if (seen.has(job.id)) continue;
      seen.add(job.id);
      jobs.push(job);
    }
  }
  return jobs;
}

export function upsertJobTicket(existing: string | null, job: TicketJob, falKey: string, now = Date.now()): string {
  const current = existing ? (readTicketJobs(existing, falKey, now) ?? []) : [];
  return signJobTicket([job, ...current.filter((item) => item.id !== job.id)], falKey, now);
}

/** Bind this browser's guest shots to the account that just signed in. Other accounts stay untouched. */
export function claimGuestJobs(
  existing: string | null,
  previousSessionId: string,
  userId: string,
  falKey: string,
  now = Date.now(),
  alreadyClean = false,
): string | null {
  if (!existing || !SID_RE.test(previousSessionId) || !UUID_RE.test(userId)) return null;
  const current = readTicketJobs(existing, falKey, now);
  if (!current) return null;
  const next = attachSessionJobs(current, previousSessionId, userId, alreadyClean);
  const changed = next.some((job, index) => job !== current[index]);
  if (!changed) return null;
  return signJobTicket(next, falKey, now);
}

/** Empty string clears the cookie. Null leaves it unchanged. */
export function removeJobTicket(existing: string | null, jobId: string, falKey: string, now = Date.now()): string | null {
  if (!existing) return null;
  const current = readTicketJobs(existing, falKey, now);
  if (!current) return null;
  const next = current.filter((item) => item.id !== jobId);
  if (next.length === 0) return "";
  return signJobTicket(next, falKey, now);
}

function progress(job: TicketJob): number {
  let score = job.editsUsed * 50;
  if (job.status === "ready") score += 2;
  if (job.status === "failed") score += 1;
  if (job.sourceUrls && job.sourceUrls.length > 0) score += 1;
  for (const shot of job.shots) {
    if (shot.resultUrl) score += 8;
    if (shot.ready) score += 4;
    if (shot.falRequestId) score += 3;
    score += shot.attempts ?? 0;
  }
  return score;
}

function keepSources(primary: TicketJob, extra: TicketJob): TicketJob {
  if ((primary.sourceUrls?.length ?? 0) > 0 || !(extra.sourceUrls?.length ?? 0)) return primary;
  return { ...primary, sourceUrls: extra.sourceUrls };
}

function shotScore(shot: TicketShot): number {
  let score = shot.attempts ?? 0;
  if (shot.resultUrl) score += 8;
  if (shot.ready) score += 4;
  if (shot.falRequestId) score += 3;
  return score;
}

function richerShot(current: TicketShot, incoming: TicketShot): TicketShot {
  const chosen = shotScore(incoming) > shotScore(current) ? { ...current, ...incoming } : { ...incoming, ...current };
  if (!chosen.resultUrl) chosen.resultUrl = current.resultUrl || incoming.resultUrl;
  if (!chosen.falRequestId) {
    chosen.falRequestId = current.falRequestId || incoming.falRequestId;
    if (!chosen.falSubmittedAt) chosen.falSubmittedAt = current.falSubmittedAt || incoming.falSubmittedAt;
  }
  if (current.ready || incoming.ready) chosen.ready = true;
  return chosen;
}

function mergeShotLists(primary: TicketShot[], extra: TicketShot[]): TicketShot[] {
  const extras = new Map(extra.map((shot) => [shot.id, shot]));
  const seen = new Set<string>();
  const merged = primary.map((shot) => {
    seen.add(shot.id);
    const other = extras.get(shot.id);
    return other ? richerShot(shot, other) : shot;
  });
  for (const shot of extra) {
    if (!seen.has(shot.id)) merged.push(shot);
  }
  return merged;
}

function keepRequestIds(primary: TicketJob, extra: TicketJob): TicketJob {
  const extras = new Map(extra.shots.map((shot) => [shot.id, shot]));
  let changed = false;
  const shots = primary.shots.map((shot) => {
    const other = extras.get(shot.id);
    if (!other?.falRequestId || shot.falRequestId) return shot;
    changed = true;
    return {
      ...shot,
      falRequestId: other.falRequestId,
      ...(shot.falSubmittedAt || !other.falSubmittedAt ? {} : { falSubmittedAt: other.falSubmittedAt }),
    };
  });
  return changed ? { ...primary, shots } : primary;
}

function shotsAtRevision(current: TicketJob, incoming: TicketJob, chosen: TicketJob): TicketShot[] {
  const currentRev = current.shotsRev ?? 0;
  const incomingRev = incoming.shotsRev ?? 0;
  if (incomingRev === currentRev) {
    const otherShots = chosen.shots === current.shots ? incoming.shots : current.shots;
    return mergeShotLists(chosen.shots, otherShots);
  }
  const winner = incomingRev > currentRev ? incoming.shots : current.shots;
  const other = incomingRev > currentRev ? current.shots : incoming.shots;
  const kept = new Set(winner.map((shot) => shot.id));
  return mergeShotLists(
    winner,
    other.filter((shot) => kept.has(shot.id)),
  );
}

/** Keep the further-along copy. A queued ticket must not wipe a result or an already sent fal request. */
export function fresherJob(current: TicketJob, incoming: TicketJob): TicketJob {
  const chosen =
    progress(incoming) > progress(current)
      ? keepSources(incoming, current)
      : (current.sourceUrls?.length ?? 0) === 0 && (incoming.sourceUrls?.length ?? 0) > 0
        ? { ...current, sourceUrls: incoming.sourceUrls }
        : current;
  const shotsRev = Math.max(current.shotsRev ?? 0, incoming.shotsRev ?? 0);
  const merged = {
    ...keepRequestIds(keepRequestIds(chosen, current), incoming),
    shots: shotsAtRevision(current, incoming, chosen),
    ...(shotsRev > 0 ? { shotsRev } : {}),
  };
  if (merged.watermark && (!current.watermark || !incoming.watermark)) {
    return { ...merged, watermark: false };
  }
  return merged;
}

/**
 * A job missing from this process can still be read from a signed ticket.
 * Once a job belongs to an account, the old guest session is not enough.
 * A bad signature yields nothing.
 */
export function resolveJob(input: {
  localJobs: readonly TicketJob[];
  token: string | null;
  falKey: string | null;
  viewer: JobViewer;
  jobId: string;
  now?: number;
  ticketJobs?: readonly TicketJob[] | null;
}): { job: TicketJob; persist: boolean } | null {
  const now = input.now ?? Date.now();
  const local = input.localJobs.find((item) => item.id === input.jobId);
  const fromTicket = input.ticketJobs
    ? (input.ticketJobs.find((item) => item.id === input.jobId) ?? null)
    : input.token && input.falKey
      ? (readTicketJobs(input.token, input.falKey, now)?.find((item) => item.id === input.jobId) ?? null)
      : null;
  const ticketVisible = Boolean(fromTicket && canAccessJob(fromTicket, input.viewer));

  if (local) {
    if (!canAccessJob(local, input.viewer)) {
      // The copy on this disk is still the guest row. The signed ticket already belongs to this account.
      if (
        local.userId !== null ||
        !fromTicket ||
        fromTicket.userId !== input.viewer.userId ||
        !input.viewer.userId ||
        fromTicket.sessionId !== local.sessionId
      ) {
        return null;
      }
      const claimed = fresherJob(fromTicket, local);
      const job = claimed.userId === fromTicket.userId ? claimed : { ...claimed, userId: fromTicket.userId };
      return { job, persist: true };
    }
    if (!fromTicket || !ticketVisible || (local.userId !== null && fromTicket.userId !== local.userId)) {
      return { job: local, persist: false };
    }
    const next = fresherJob(local, fromTicket);
    if (!canAccessJob(next, input.viewer) || (local.userId !== null && next.userId !== local.userId)) {
      return { job: local, persist: false };
    }
    return { job: next, persist: next !== local };
  }

  if (!fromTicket || !ticketVisible) return null;
  return { job: fromTicket, persist: true };
}
