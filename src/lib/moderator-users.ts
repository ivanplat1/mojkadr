import type { GenerationRow } from "./catalog-edit";
import { TOKENS, type JobMode } from "./policy";
import { findPack, formatRub } from "./pricing";
import { displaySceneAge } from "./scene-age";
import type { Job, User } from "./store";
import { formatTokens } from "./words";

export type ModeratorUserPayment = {
  id: string;
  title: string;
  priceRub: number | null;
  tokens: number | null;
  paidAt: string | null;
};

export type ModeratorUserPurchase = {
  id: string;
  title: string;
  kind: string;
  createdAt: string;
  tokensCharged: number;
  status: Job["status"];
  frames: number;
};

export type ModeratorSpendKind = "welcome" | "payment" | "spend";

export type ModeratorSpendEntry = {
  id: string;
  at: string | null;
  kind: ModeratorSpendKind;
  title: string;
  tokens: number;
};

export type ModeratorUserRow = {
  id: string;
  email: string;
  createdAt: string;
  generations: number;
  tokens: number;
  spent: number;
  paidRub: number;
  blocked: boolean;
  payments: ModeratorUserPayment[];
  purchases: ModeratorUserPurchase[];
  spendHistory: ModeratorSpendEntry[];
};

export type ModeratorUserSort = "registered" | "email" | "generations" | "spent" | "paid";
export type ModeratorUserSortDir = "asc" | "desc";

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

function paymentFromPackId(id: string, paidAt: string | null): ModeratorUserPayment {
  const pack = findPack(id);
  if (!pack) return { id, title: id, priceRub: null, tokens: null, paidAt };
  return { id: pack.id, title: pack.title, priceRub: pack.priceRub, tokens: pack.tokens, paidAt };
}

function paidAtOf(stubPackAt: Record<string, string> | undefined, id: string): string | null {
  const value = stubPackAt?.[id];
  if (typeof value !== "string" || !value) return null;
  return Number.isFinite(Date.parse(value)) ? value : null;
}

export function userPayments(
  stubPacks: string[] | undefined,
  stubPackAt?: Record<string, string>,
): ModeratorUserPayment[] {
  const seen = new Set<string>();
  const payments: ModeratorUserPayment[] = [];
  for (const id of stubPacks ?? []) {
    if (typeof id !== "string" || !id || seen.has(id)) continue;
    seen.add(id);
    payments.push(paymentFromPackId(id, paidAtOf(stubPackAt, id)));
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

export function formatPaidAt(iso: string | null): string {
  if (!iso) return "дата не записана";
  return formatRegisteredAt(iso);
}

export function purchaseKind(mode: JobMode): string {
  if (mode === "paid_photoshoot") return "Фотосессия";
  if (mode === "paid_photo") return "Одно фото";
  return "Пробный кадр";
}

export function purchaseStatus(status: Job["status"]): string {
  if (status === "ready") return "готов";
  if (status === "queued") return "собирается";
  return "не собрался";
}

export function formatSpendTokens(tokens: number): string {
  if (tokens > 0) return `+${formatTokens(tokens)}`;
  if (tokens < 0) return `−${formatTokens(Math.abs(tokens))}`;
  return formatTokens(0);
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

function userJobs(userId: string, jobs: Job[]): Job[] {
  return jobs
    .filter((job) => job.userId === userId)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : a.id.localeCompare(b.id)));
}

function purchasesOf(jobs: Job[]): ModeratorUserPurchase[] {
  return jobs.map((job) => ({
    id: job.id,
    title: displaySceneAge(job.templateTitle, job.refine?.age),
    kind: purchaseKind(job.mode),
    createdAt: job.createdAt,
    tokensCharged: job.tokensCharged,
    status: job.status,
    frames: job.shots.length,
  }));
}

function timeValue(value: string | null): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function spendHistoryOf(user: User, payments: ModeratorUserPayment[], jobs: Job[]): ModeratorSpendEntry[] {
  const entries: ModeratorSpendEntry[] = [];
  if (user.welcomeGranted) {
    entries.push({
      id: `${user.id}:welcome`,
      at: user.createdAt,
      kind: "welcome",
      title: "Подарок при регистрации",
      tokens: TOKENS.welcome,
    });
  }
  for (const payment of payments) {
    entries.push({
      id: `${user.id}:pay:${payment.id}`,
      at: payment.paidAt,
      kind: "payment",
      title: `Пакет «${payment.title}»`,
      tokens: payment.tokens ?? 0,
    });
  }
  for (const job of jobs) {
    if (job.tokensCharged <= 0) continue;
    entries.push({
      id: `${user.id}:job:${job.id}`,
      at: job.createdAt,
      kind: "spend",
      title: `${purchaseKind(job.mode)} «${displaySceneAge(job.templateTitle, job.refine?.age)}»`,
      tokens: -job.tokensCharged,
    });
  }
  return entries.sort((a, b) => timeValue(b.at) - timeValue(a.at) || a.id.localeCompare(b.id));
}

function paidRubOf(payments: ModeratorUserPayment[]): number {
  return payments.reduce((sum, payment) => sum + (payment.priceRub ?? 0), 0);
}

function spentOf(jobs: Job[]): number {
  return jobs.reduce((sum, job) => sum + Math.max(0, job.tokensCharged), 0);
}

/** Public moderator view of registered accounts. Secrets stay out of the result. */
export function listModeratorUsers(
  users: User[],
  jobs: Job[],
  events: GenerationRow[] = [],
): ModeratorUserRow[] {
  return sortModeratorUsers(
    users.map((user) => {
      const owned = userJobs(user.id, jobs);
      const payments = userPayments(user.stubPacks, user.stubPackAt);
      return {
        id: user.id,
        email: user.email,
        createdAt: user.createdAt,
        generations: countGenerations(user.id, jobs, events),
        tokens: user.tokens,
        spent: spentOf(owned),
        paidRub: paidRubOf(payments),
        blocked: typeof user.blockedAt === "string" && user.blockedAt.length > 0,
        payments,
        purchases: purchasesOf(owned),
        spendHistory: spendHistoryOf(user, payments, owned),
      };
    }),
    "registered",
    "desc",
  );
}

export function matchesUserEmail(email: string, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase("ru");
  if (!needle) return true;
  return email.toLocaleLowerCase("ru").includes(needle);
}

export function filterModeratorUsers(users: ModeratorUserRow[], query: string): ModeratorUserRow[] {
  return users.filter((user) => matchesUserEmail(user.email, query));
}

export function defaultUserSortDir(sort: ModeratorUserSort): ModeratorUserSortDir {
  return sort === "email" ? "asc" : "desc";
}

export function sortModeratorUsers(
  users: ModeratorUserRow[],
  sort: ModeratorUserSort,
  direction: ModeratorUserSortDir = defaultUserSortDir(sort),
): ModeratorUserRow[] {
  const copy = [...users];
  const dir = direction === "asc" ? 1 : -1;
  copy.sort((a, b) => {
    let primary = 0;
    switch (sort) {
      case "email":
        primary = a.email.localeCompare(b.email, "ru");
        break;
      case "generations":
        primary = a.generations - b.generations;
        break;
      case "spent":
        primary = a.spent - b.spent;
        break;
      case "paid":
        primary = a.paidRub - b.paidRub;
        break;
      case "registered":
      default:
        primary = timeValue(a.createdAt) - timeValue(b.createdAt);
        break;
    }
    return dir * primary || a.email.localeCompare(b.email, "ru");
  });
  return copy;
}

export function moderatorUserHasSecrets(row: object): boolean {
  const record = row as Record<string, unknown>;
  if (SECRET_KEYS.some((key) => key in record)) return true;
  for (const value of Object.values(record)) {
    if (!value || typeof value !== "object") continue;
    if (Array.isArray(value)) {
      if (value.some((item) => item && typeof item === "object" && moderatorUserHasSecrets(item))) return true;
      continue;
    }
    if (moderatorUserHasSecrets(value)) return true;
  }
  return false;
}
