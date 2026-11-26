import "server-only";

import fs from "node:fs";
import path from "node:path";

import type { JobMode } from "./policy";

export type User = {
  id: string;
  email: string;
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

let chain: Promise<unknown> = Promise.resolve();

export function updateStore<T>(mutate: (draft: StoreData) => T): Promise<T> {
  const run = chain.then(() => {
    const draft = readStore();
    const result = mutate(draft);
    fs.mkdirSync(path.dirname(dataFile), { recursive: true });
    fs.writeFileSync(dataFile, JSON.stringify(draft, null, 2));
    return result;
  });
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}
