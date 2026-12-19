import type { GenerationRow } from "./catalog-edit";
import { findPack, formatRub } from "./pricing";
import type { Job, User } from "./store";

export type ModeratorUserPayment = {
  id: string;
  title: string;
  priceRub: number | null;
  tokens: number | null;
};

export type ModeratorUserRow = {
  id: string;
  email: string;
  createdAt: string;
  generations: number;
  payments: ModeratorUserPayment[];
};

const SECRET_KEYS = [
  "passwordHash",
  "loginProof",
  "confirmLinkHash",
  "confirmLinkUntil",
  "password",
] as const;

function shotKey(jobId: string, shotId: string): string {
  return `${jobId}\0${shotId}`;
}

function paymentFromPackId(id: string): ModeratorUserPayment {
  const pack = findPack(id);
  if (!pack) return { id, title: id, priceRub: null, tokens: null };
  return { id: pack.id, title: pack.title, priceRub: pack.priceRub, tokens: pack.tokens };
}

export function userPayments(stubPacks: string[] | undefined): ModeratorUserPayment[] {
  const seen = new Set<string>();
  const payments: ModeratorUserPayment[] = [];
  for (const id of stubPacks ?? []) {
    if (typeof id !== "string" || !id || seen.has(id)) continue;
    seen.add(id);
    payments.push(paymentFromPackId(id));
  }
  return payments;
}

export function formatPayment(payment: ModeratorUserPayment): string {
  if (payment.priceRub === null) return payment.title;
  return `${payment.title} · ${formatRub(payment.priceRub)}`;
}

export function formatRegisteredAt(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Asia/Almaty",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function countGenerations(userId: string, jobs: Job[], events: GenerationRow[]): number {
  const keys = new Set<string>();
  for (const job of jobs) {
    if (job.userId !== userId) continue;
    for (const shot of job.shots) {
      if (shot.ready) keys.add(shotKey(job.id, shot.id));
    }
  }
  for (const row of events) {
    if (row.userId !== userId) continue;
    keys.add(shotKey(row.jobId, row.shotId));
  }
  return keys.size;
}

/** Public moderator view of registered accounts. Secrets stay out of the result. */
export function listModeratorUsers(
  users: User[],
  jobs: Job[],
  events: GenerationRow[] = [],
): ModeratorUserRow[] {
  return users
    .map((user) => ({
      id: user.id,
      email: user.email,
      createdAt: user.createdAt,
      generations: countGenerations(user.id, jobs, events),
      payments: userPayments(user.stubPacks),
    }))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : a.email.localeCompare(b.email, "ru")));
}

export function moderatorUserHasSecrets(row: object): boolean {
  const record = row as Record<string, unknown>;
  return SECRET_KEYS.some((key) => key in record);
}
