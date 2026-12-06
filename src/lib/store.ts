import "server-only";

import fs from "node:fs";
import path from "node:path";

import type { JobMode } from "./policy";

export const STORE_LIMITS = {
  maxUsers: 1_000,
  maxSessions: 2_000,
  maxJobs: 2_000,
  maxJobsPerOwner: 50,
} as const;

export type User = {
  id: string;
  email: string;
  passwordHash?: string;
  tokens: number;
  createdAt: string;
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
};

export type Job = {
  id: string;
  sessionId: string;
  userId: string | null;
  templateSlug: string;
  templateTitle: string;
  mode: JobMode;
  status: "ready";
  tokensCharged: number;
  watermark: boolean;
  editsUsed: number;
  shots: Shot[];
  sourceFiles: StoredFile[];
  createdAt: string;
};

export type StoreData = {
  users: User[];
  sessions: Session[];
  jobs: Job[];
};

const dataFile = path.join(process.cwd(), "data", "store.json");

function emptyStore(): StoreData {
  return { users: [], sessions: [], jobs: [] };
}

function isStore(value: unknown): value is StoreData {
  if (!value || typeof value !== "object") return false;
  const record = value as StoreData;
  return Array.isArray(record.users) && Array.isArray(record.sessions) && Array.isArray(record.jobs);
}

export function readStore(): StoreData {
  try {
    const raw = fs.readFileSync(dataFile, "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (!isStore(parsed)) {
      throw new Error("Файл data/store.json повреждён.");
    }
    return parsed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return emptyStore();
    throw error;
  }
}

function pruneStore(draft: StoreData) {
  if (draft.sessions.length > STORE_LIMITS.maxSessions) {
    const excess = draft.sessions.length - STORE_LIMITS.maxSessions;
    const guestSessions = draft.sessions
      .filter((item) => item.userId === null)
      .slice(0, excess);
    const dropIds = new Set(guestSessions.map((item) => item.id));
    if (dropIds.size > 0) {
      draft.sessions = draft.sessions.filter((item) => !dropIds.has(item.id));
    } else {
      draft.sessions = draft.sessions.slice(-STORE_LIMITS.maxSessions);
    }
  }
}

let chain: Promise<unknown> = Promise.resolve();

export function updateStore<T>(mutate: (draft: StoreData) => T): Promise<T> {
  const run = chain.then(() => {
    const draft = readStore();
    const result = mutate(draft);
    pruneStore(draft);
    fs.mkdirSync(path.dirname(dataFile), { recursive: true });
    const tmpFile = `${dataFile}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(draft, null, 2), { mode: 0o600 });
    fs.renameSync(tmpFile, dataFile);
    return result;
  });
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}
