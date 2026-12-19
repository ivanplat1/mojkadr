import "server-only";

import fs from "node:fs";
import path from "node:path";

import { Pool, type PoolClient } from "pg";

import { appDataDir, preparePrivateDir, writePrivateFile } from "./data-dir";
import { deleteJobFiles } from "./job-files";
import type { JobMode } from "./policy";
import type { FalModelId } from "./provider-config";
import type { FrameRefinement } from "./refinements";
import { mergeJsonUsers } from "./store-merge";

export const STORE_LIMITS = {
  maxUsers: 1_000,
  maxSessions: 2_000,
  maxJobs: 2_000,
  maxJobsPerOwner: 50,
  guestJobTtlMs: 24 * 60 * 60 * 1000,
} as const;

export type User = {
  id: string;
  email: string;
  passwordHash?: string;
  tokens: number;
  createdAt: string;
  /** Пакеты, уже начисленные заглушкой оплаты. Каждый — один раз на аккаунт. */
  stubPacks?: string[];
  /** Когда пакет начислен. Старые оплаты без этой метки модератор показывает без даты. */
  stubPackAt?: Record<string, string>;
  /** Почта подтверждена ссылкой или кодом из письма. Пока поля нет, ящик не считается подтверждённым. */
  emailVerifiedAt?: string;
  /** Хеш ссылки из письма. Нужен, чтобы повторное открытие в срок не выглядело отказом. */
  confirmLinkHash?: string;
  confirmLinkUntil?: string;
  /** Этот аккаунт получил подарочные токены. */
  welcomeGranted?: boolean;
  /** Метка переноса аккаунта между копиями сервера. Больше — новее. */
  accountRev?: number;
  /** MAC пароля для входа на другой копии. Сам хеш пароля здесь не дублируется в браузер. */
  loginProof?: string;
  /** Когда модератор закрыл вход и платные действия. Нет поля — аккаунт открыт. */
  blockedAt?: string;
};

export type PendingSignup = {
  email: string;
  passwordHash: string;
  codeHash: string;
  linkHash?: string;
  expiresAt: string;
  attempts: number;
  sends: number;
  /** Заранее выданный id, чтобы ссылка из письма могла сохранить loginProof. */
  userId?: string;
  loginProof?: string;
};

export type TrialClaim = {
  id: string;
  at: string;
  fal: boolean;
};

export type Session = {
  id: string;
  userId: string | null;
  createdAt: string;
};

export type StoredFile = {
  name: string;
  type: string;
  size: number;
};

export type Shot = {
  id: string;
  templateShotId: string;
  title: string;
  seed: number;
  ready?: boolean;
  attempts?: number;
  error?: string;
  costRub?: number;
  /** Адрес готового кадра на fal.media, если файла нет на этом экземпляре. */
  resultUrl?: string;
  /** Уже отправленный запрос fal. Повторно задачу не создаём. */
  falRequestId?: string;
  falSubmittedAt?: string;
};

export type Job = {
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
  shots: Shot[];
  sourceFiles: StoredFile[];
  /** Адреса исходников на fal.media. По ним кадр читается, когда локального файла нет. */
  sourceUrls?: string[];
  createdAt: string;
  provider?: "mock" | "fal";
  falModel?: FalModelId;
  providerCostRub?: number;
  error?: string;
  lockUntil?: string;
  lockedShotId?: string;
  transferConsentAt?: string;
  /** Пользователь отметил, что на фото есть ребёнок и подтверждает загрузку. */
  childPhotoAt?: string;
  /** Бесплатные уточнения к кадру: возраст и короткое пожелание. */
  refine?: FrameRefinement;
  /** Растёт, когда кадр удаляют, чтобы старая копия не вернула его. */
  shotsRev?: number;
};

export type StoreData = {
  users: User[];
  sessions: Session[];
  jobs: Job[];
  pendingSignups?: PendingSignup[];
  trialClaims?: TrialClaim[];
  /** Идентификаторы пакетов, уже выданных заглушкой на весь сервис. */
  stubGrantIds?: string[];
  /** Сколько бесплатных кадров можно выдать за календарный день. Нет поля — 100. */
  freeFrameDailyLimit?: number;
  /** Id удалённых аккаунтов. Нужны, чтобы cookie и локальный JSON не вернули человека после удаления. */
  deletedUserIds?: string[];
};

const STORE_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS app_store (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  payload jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
`;

function storeFile(): string {
  return path.join(appDataDir(), "store.json");
}

function emptyStore(): StoreData {
  return { users: [], sessions: [], jobs: [] };
}

function isStore(value: unknown): value is StoreData {
  if (!value || typeof value !== "object") return false;
  const record = value as StoreData;
  return Array.isArray(record.users) && Array.isArray(record.sessions) && Array.isArray(record.jobs);
}

function databaseUrl(): string {
  const raw = process.env["DATABASE_URL"];
  return typeof raw === "string" ? raw.trim() : "";
}

export function storeDatabaseReady(): boolean {
  return databaseUrl().length > 0;
}

let pool: Pool | null = null;
let schema: Promise<void> | null = null;

function pgPool(): Pool {
  const url = databaseUrl();
  if (!url) throw new Error("DATABASE_URL is not set");
  if (!pool) {
    pool = new Pool({ connectionString: url, max: 4, connectionTimeoutMillis: 8_000 });
  }
  return pool;
}

async function ensureSchema(db: Pool | PoolClient): Promise<void> {
  if (!schema) {
    schema = db.query(STORE_SCHEMA_SQL).then(() => undefined);
  }
  try {
    await schema;
  } catch (error) {
    schema = null;
    throw error;
  }
}

function readJsonStore(): StoreData {
  try {
    const raw = fs.readFileSync(storeFile(), "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (!isStore(parsed)) {
      throw new Error("Хранилище повреждено.");
    }
    return parsed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return emptyStore();
    throw error;
  }
}

function writeJsonStore(draft: StoreData) {
  const file = storeFile();
  preparePrivateDir(path.dirname(file));
  const tmpFile = `${file}.tmp`;
  writePrivateFile(tmpFile, JSON.stringify(draft, null, 2));
  fs.renameSync(tmpFile, file);
}

function asArray<T>(value: T[] | undefined): T[] {
  return Array.isArray(value) ? value : [];
}

function parsePayload(value: unknown): StoreData {
  const parsed = typeof value === "string" ? (JSON.parse(value) as unknown) : value;
  if (!isStore(parsed)) throw new Error("Хранилище повреждено.");
  return parsed;
}

async function loadPgStore(client: PoolClient, lock: boolean): Promise<StoreData> {
  await ensureSchema(client);
  const local = (() => {
    try {
      return readJsonStore();
    } catch {
      return emptyStore();
    }
  })();

  if (lock) {
    await client.query("SELECT pg_advisory_xact_lock(7272742)");
  }

  const existing = await client.query<{ payload: unknown }>("SELECT payload FROM app_store WHERE id = true");
  let draft: StoreData;
  if (existing.rows[0]) {
    draft = parsePayload(existing.rows[0].payload);
  } else {
    draft = local.users.length > 0 || local.sessions.length > 0 || local.jobs.length > 0 ? local : emptyStore();
    await client.query(
      `INSERT INTO app_store (id, payload, updated_at) VALUES (true, $1::jsonb, now())
       ON CONFLICT (id) DO NOTHING`,
      [JSON.stringify(draft)],
    );
    const again = await client.query<{ payload: unknown }>("SELECT payload FROM app_store WHERE id = true");
    if (again.rows[0]) draft = parsePayload(again.rows[0].payload);
  }

  if (mergeJsonUsers(draft, local) && lock) {
    await client.query("UPDATE app_store SET payload = $1::jsonb, updated_at = now() WHERE id = true", [
      JSON.stringify(draft),
    ]);
  }
  return draft;
}

async function readPgStore(): Promise<StoreData> {
  const client = await pgPool().connect();
  try {
    await client.query("BEGIN");
    const draft = await loadPgStore(client, true);
    await client.query("COMMIT");
    return draft;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // The connection may already be closed.
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function readStore(): Promise<StoreData> {
  if (storeDatabaseReady()) return readPgStore();
  return readJsonStore();
}

function pruneStore(draft: StoreData) {
  const before = new Set(draft.jobs.map((job) => job.id));
  const cutoffIso = new Date(Date.now() - STORE_LIMITS.guestJobTtlMs).toISOString();
  const nowIso = new Date().toISOString();
  const trialCutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  draft.pendingSignups = asArray(draft.pendingSignups).filter((item) => item.expiresAt > nowIso);
  draft.trialClaims = asArray(draft.trialClaims).filter((item) => item.at >= trialCutoff).slice(-2_000);

  // Drop expired guest jobs first so anonymous traffic cannot exhaust storage.
  draft.jobs = draft.jobs.filter((job) => job.userId !== null || job.createdAt >= cutoffIso);

  if (draft.jobs.length > STORE_LIMITS.maxJobs) {
    const excess = draft.jobs.length - STORE_LIMITS.maxJobs;
    const guestJobIds = new Set(
      draft.jobs
        .filter((job) => job.userId === null)
        .slice(0, excess)
        .map((job) => job.id),
    );
    if (guestJobIds.size > 0) {
      draft.jobs = draft.jobs.filter((job) => !guestJobIds.has(job.id));
    }
    if (draft.jobs.length > STORE_LIMITS.maxJobs) {
      draft.jobs = draft.jobs.slice(-STORE_LIMITS.maxJobs);
    }
  }

  if (draft.sessions.length > STORE_LIMITS.maxSessions) {
    const excess = draft.sessions.length - STORE_LIMITS.maxSessions;
    const guestSessions = draft.sessions
      .filter((item) => item.userId === null)
      .slice(0, excess);
    const dropIds = new Set(guestSessions.map((item) => item.id));
    if (dropIds.size > 0) {
      draft.sessions = draft.sessions.filter((item) => !dropIds.has(item.id));
    }
    if (draft.sessions.length > STORE_LIMITS.maxSessions) {
      draft.sessions = draft.sessions.slice(-STORE_LIMITS.maxSessions);
    }
  }

  if (draft.users.length > STORE_LIMITS.maxUsers) {
    const activeUserIds = new Set(draft.jobs.map((job) => job.userId).filter((id): id is string => id !== null));
    const excess = draft.users.length - STORE_LIMITS.maxUsers;
    const evictableIds = new Set(
      draft.users
        .filter((user) => !activeUserIds.has(user.id))
        .slice(0, excess)
        .map((user) => user.id),
    );
    if (evictableIds.size > 0) {
      draft.users = draft.users.filter((user) => !evictableIds.has(user.id));
      draft.sessions = draft.sessions.filter((s) => s.userId === null || !evictableIds.has(s.userId));
    }
    if (draft.users.length > STORE_LIMITS.maxUsers) {
      const keepUsers = draft.users.slice(-STORE_LIMITS.maxUsers);
      const keepIds = new Set(keepUsers.map((user) => user.id));
      draft.users = keepUsers;
      draft.sessions = draft.sessions.filter((s) => s.userId === null || keepIds.has(s.userId));
    }
  }

  for (const id of before) {
    if (draft.jobs.some((job) => job.id === id)) continue;
    try {
      deleteJobFiles(id);
    } catch (error) {
      console.error(error);
    }
  }
}

let chain: Promise<unknown> = Promise.resolve();

async function updateJsonStore<T>(mutate: (draft: StoreData) => T): Promise<T> {
  const draft = readJsonStore();
  draft.pendingSignups = asArray(draft.pendingSignups);
  draft.trialClaims = asArray(draft.trialClaims);
  const result = mutate(draft);
  pruneStore(draft);
  writeJsonStore(draft);
  return result;
}

async function updatePgStore<T>(mutate: (draft: StoreData) => T): Promise<T> {
  const client = await pgPool().connect();
  try {
    await client.query("BEGIN");
    const draft = await loadPgStore(client, true);
    draft.pendingSignups = asArray(draft.pendingSignups);
    draft.trialClaims = asArray(draft.trialClaims);
    const result = mutate(draft);
    pruneStore(draft);
    await client.query("UPDATE app_store SET payload = $1::jsonb, updated_at = now() WHERE id = true", [
      JSON.stringify(draft),
    ]);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // The connection may already be closed.
    }
    throw error;
  } finally {
    client.release();
  }
}

export function updateStore<T>(mutate: (draft: StoreData) => T): Promise<T> {
  const run = chain.then(() => (storeDatabaseReady() ? updatePgStore(mutate) : updateJsonStore(mutate)));
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}
