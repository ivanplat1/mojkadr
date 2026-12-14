import "server-only";

import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { Pool } from "pg";

import { isCandidateId, type GenerationRow, type TextOverride } from "./catalog-edit";
import type { Audience, Gender, Template, TemplateKind, TemplateShot } from "./templates";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS template_text (
  slug text PRIMARY KEY,
  title text,
  summary text,
  shots jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE template_text ADD COLUMN IF NOT EXISTS created_at timestamptz;
UPDATE template_text SET created_at = COALESCE(created_at, updated_at, now()) WHERE created_at IS NULL;
CREATE TABLE IF NOT EXISTS template_image (
  path text PRIMARY KEY,
  prompt text,
  bytes bytea,
  mime text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS template_image_candidate (
  id text PRIMARY KEY,
  path text NOT NULL,
  prompt text,
  bytes bytea NOT NULL,
  mime text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS template_image_candidate_path_idx
  ON template_image_candidate (path, created_at DESC);
CREATE TABLE IF NOT EXISTS generation_event (
  job_id text NOT NULL,
  shot_id text NOT NULL,
  template_slug text NOT NULL,
  user_id text,
  email text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (job_id, shot_id)
);
CREATE INDEX IF NOT EXISTS generation_event_slug_idx ON generation_event (template_slug);
CREATE TABLE IF NOT EXISTS moderator_session (
  token_hash text PRIMARY KEY,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS moderator_guard (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  failures integer NOT NULL DEFAULT 0,
  locked_until timestamptz
);
INSERT INTO moderator_guard (id) VALUES (true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS moderator_avatar (
  id text PRIMARY KEY,
  label text NOT NULL DEFAULT '',
  bytes bytea NOT NULL,
  mime text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS moderator_avatar_created_idx
  ON moderator_avatar (created_at DESC);
CREATE TABLE IF NOT EXISTS custom_template (
  slug text PRIMARY KEY,
  title text NOT NULL,
  summary text NOT NULL,
  kind text NOT NULL,
  audience text NOT NULL,
  gender text,
  trend boolean NOT NULL DEFAULT false,
  shots jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS custom_template_created_idx
  ON custom_template (created_at DESC);
`;

export class CatalogUnavailable extends Error {
  constructor() {
    super("База модератора ещё не подключена.");
    this.name = "CatalogUnavailable";
  }
}

type ImageRecord = {
  prompt: string | null;
  bytes: Buffer | null;
  mime: string | null;
  updatedAt: string;
};

export type ImageCandidateMeta = {
  id: string;
  path: string;
  prompt: string;
  createdAt: string;
};

export type ImageCandidate = ImageCandidateMeta & {
  bytes: Buffer;
  mime: string;
};

export const MAX_IMAGE_CANDIDATES = 24;
export const MAX_AVATARS = 48;

export type AvatarMeta = {
  id: string;
  label: string;
  createdAt: string;
};

export type AvatarRecord = AvatarMeta & {
  bytes: Buffer;
  mime: string;
};

type TextTimes = { createdAt: string; updatedAt: string };

type CustomTemplateRow = {
  template: Template;
  createdAt: string;
  updatedAt: string;
};

type Memory = {
  texts: Map<string, TextOverride>;
  textTimes: Map<string, TextTimes>;
  images: Map<string, ImageRecord>;
  candidates: Map<string, ImageCandidate>;
  avatars: Map<string, AvatarRecord>;
  customs: Map<string, CustomTemplateRow>;
  events: GenerationRow[];
  sessions: Map<string, string>;
  failures: number;
  lockedUntil: number;
};

function memoryFile(): string {
  return path.join(os.tmpdir(), "mojkadr-moderator.json");
}

function emptyMemory(): Memory {
  return {
    texts: new Map(),
    textTimes: new Map(),
    images: new Map(),
    candidates: new Map(),
    avatars: new Map(),
    customs: new Map(),
    events: [],
    sessions: new Map(),
    failures: 0,
    lockedUntil: 0,
  };
}

function loadMemory(): Memory {
  try {
    const disk = JSON.parse(fs.readFileSync(memoryFile(), "utf8")) as {
      texts?: [string, TextOverride][];
      textTimes?: [string, TextTimes][];
      images?: [string, { prompt: string | null; bytes: string | null; mime: string | null; updatedAt: string }][];
      candidates?: [string, { id: string; path: string; prompt: string; bytes: string; mime: string; createdAt: string }][];
      avatars?: [string, { id: string; label: string; bytes: string; mime: string; createdAt: string }][];
      customs?: [string, CustomTemplateRow][];
      events?: GenerationRow[];
      sessions?: [string, string][];
      failures?: number;
      lockedUntil?: number;
    };
    const images = new Map<string, ImageRecord>();
    for (const [key, image] of disk.images ?? []) {
      images.set(key, {
        prompt: image.prompt,
        bytes: image.bytes ? Buffer.from(image.bytes, "base64") : null,
        mime: image.mime,
        updatedAt: image.updatedAt,
      });
    }
    const candidates = new Map<string, ImageCandidate>();
    for (const [key, item] of disk.candidates ?? []) {
      candidates.set(key, {
        id: item.id,
        path: item.path,
        prompt: item.prompt,
        bytes: Buffer.from(item.bytes, "base64"),
        mime: item.mime,
        createdAt: item.createdAt,
      });
    }
    const avatars = new Map<string, AvatarRecord>();
    for (const [key, item] of disk.avatars ?? []) {
      avatars.set(key, {
        id: item.id,
        label: item.label,
        bytes: Buffer.from(item.bytes, "base64"),
        mime: item.mime,
        createdAt: item.createdAt,
      });
    }
    return {
      texts: new Map(disk.texts ?? []),
      textTimes: new Map(disk.textTimes ?? []),
      images,
      candidates,
      avatars,
      customs: new Map(disk.customs ?? []),
      events: disk.events ?? [],
      sessions: new Map(disk.sessions ?? []),
      failures: disk.failures ?? 0,
      lockedUntil: disk.lockedUntil ?? 0,
    };
  } catch {
    return emptyMemory();
  }
}

function storeMemory(state: Memory) {
  const payload = {
    texts: [...state.texts],
    textTimes: [...state.textTimes],
    images: [...state.images].map(([key, image]) => [
      key,
      { prompt: image.prompt, bytes: image.bytes ? image.bytes.toString("base64") : null, mime: image.mime, updatedAt: image.updatedAt },
    ]),
    candidates: [...state.candidates].map(([key, item]) => [
      key,
      {
        id: item.id,
        path: item.path,
        prompt: item.prompt,
        bytes: item.bytes.toString("base64"),
        mime: item.mime,
        createdAt: item.createdAt,
      },
    ]),
    avatars: [...state.avatars].map(([key, item]) => [
      key,
      {
        id: item.id,
        label: item.label,
        bytes: item.bytes.toString("base64"),
        mime: item.mime,
        createdAt: item.createdAt,
      },
    ]),
    customs: [...state.customs],
    events: state.events,
    sessions: [...state.sessions],
    failures: state.failures,
    lockedUntil: state.lockedUntil,
  };
  const file = memoryFile();
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(payload));
  fs.renameSync(tmp, file);
}

function databaseUrl(): string {
  const raw = process.env["DATABASE_URL"];
  return typeof raw === "string" ? raw.trim() : "";
}

export function catalogDatabaseReady(): boolean {
  return databaseUrl().length > 0 || process.env.NODE_ENV !== "production";
}

let pool: Pool | null = null;
let schema: Promise<void> | null = null;

function pgPool(): Pool | null {
  const url = databaseUrl();
  if (!url) return null;
  if (!pool) {
    pool = new Pool({ connectionString: url, max: 4, connectionTimeoutMillis: 8_000 });
  }
  return pool;
}

async function withPg<T>(run: (db: Pool) => Promise<T>): Promise<T> {
  const db = pgPool();
  if (!db) throw new CatalogUnavailable();
  if (!schema) {
    schema = db.query(SCHEMA_SQL).then(() => undefined);
  }
  try {
    await schema;
  } catch (error) {
    schema = null;
    console.error(error instanceof Error ? error.message : "catalog schema");
    throw new CatalogUnavailable();
  }
  return run(db);
}

function useMemory(): boolean {
  return !databaseUrl() && process.env.NODE_ENV !== "production";
}

function asShots(value: unknown): TemplateShot[] {
  if (!Array.isArray(value)) return [];
  const shots: TemplateShot[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as { id?: unknown; title?: unknown; note?: unknown };
    if (typeof record.id !== "string" || typeof record.title !== "string" || typeof record.note !== "string") continue;
    shots.push({ id: record.id, title: record.title, note: record.note });
  }
  return shots;
}

export async function readTextOverrides(): Promise<Map<string, TextOverride>> {
  if (useMemory()) return new Map(loadMemory().texts);
  if (!databaseUrl()) return new Map();
  try {
    return await withPg(async (db) => {
      const result = await db.query<{ slug: string; title: string | null; summary: string | null; shots: unknown }>(
        "SELECT slug, title, summary, shots FROM template_text",
      );
      const map = new Map<string, TextOverride>();
      for (const row of result.rows) {
        map.set(row.slug, { title: row.title, summary: row.summary, shots: asShots(row.shots) });
      }
      return map;
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "catalog text");
    return new Map();
  }
}

export async function saveTemplateText(slug: string, edit: TextOverride): Promise<void> {
  if (useMemory()) {
    const state = loadMemory();
    const now = new Date().toISOString();
    const prev = state.textTimes.get(slug);
    state.texts.set(slug, edit);
    state.textTimes.set(slug, { createdAt: prev?.createdAt ?? now, updatedAt: now });
    storeMemory(state);
    return;
  }
  await withPg((db) =>
    db.query(
      `INSERT INTO template_text (slug, title, summary, shots, created_at, updated_at)
       VALUES ($1, $2, $3, $4::jsonb, now(), now())
       ON CONFLICT (slug) DO UPDATE
       SET title = EXCLUDED.title, summary = EXCLUDED.summary, shots = EXCLUDED.shots, updated_at = now()`,
      [slug, edit.title, edit.summary, JSON.stringify(edit.shots)],
    ),
  );
}

export type LookActivity = {
  addedAt: string | null;
  changedAt: string | null;
};

/** Noon in Asia/Almaty on 14 Dec 2026, so the calendar day stays the 14th. */
const CATALOG_STAMP = "2026-12-14T12:00:00.000+05:00";

function withCatalogStamp(activity: Map<string, LookActivity>): Map<string, LookActivity> {
  const stampMs = Date.parse(CATALOG_STAMP);
  for (const [slug, current] of activity) {
    const changedMs = current.changedAt ? Date.parse(current.changedAt) : Number.NaN;
    activity.set(slug, {
      addedAt: CATALOG_STAMP,
      changedAt: Number.isFinite(changedMs) && changedMs > stampMs ? current.changedAt : CATALOG_STAMP,
    });
  }
  return activity;
}

/** Earliest/latest known edits for looks (text + live images). Untouched looks use the catalog stamp. */
export async function readLookActivity(pathsBySlug: Map<string, string[]>): Promise<Map<string, LookActivity>> {
  const activity = new Map<string, LookActivity>();
  for (const slug of pathsBySlug.keys()) activity.set(slug, { addedAt: null, changedAt: null });

  const touch = (slug: string, at: string) => {
    const current = activity.get(slug) ?? { addedAt: null, changedAt: null };
    if (!current.addedAt || at < current.addedAt) current.addedAt = at;
    if (!current.changedAt || at > current.changedAt) current.changedAt = at;
    activity.set(slug, current);
  };

  const pathToSlug = new Map<string, string>();
  for (const [slug, paths] of pathsBySlug) {
    for (const imagePath of paths) pathToSlug.set(imagePath, slug);
  }

  if (useMemory()) {
    const state = loadMemory();
    for (const [slug, times] of state.textTimes) {
      touch(slug, times.createdAt);
      touch(slug, times.updatedAt);
    }
    for (const [slug, custom] of state.customs) {
      touch(slug, custom.createdAt);
      touch(slug, custom.updatedAt);
    }
    for (const [imagePath, image] of state.images) {
      const slug = pathToSlug.get(imagePath);
      if (slug && image.updatedAt) touch(slug, image.updatedAt);
    }
    return withCatalogStamp(activity);
  }

  if (!databaseUrl()) return withCatalogStamp(activity);
  try {
    await withPg(async (db) => {
      const texts = await db.query<{ slug: string; created_at: Date | null; updated_at: Date }>(
        "SELECT slug, created_at, updated_at FROM template_text",
      );
      for (const row of texts.rows) {
        if (row.created_at) touch(row.slug, new Date(row.created_at).toISOString());
        touch(row.slug, new Date(row.updated_at).toISOString());
      }
      try {
        const customs = await db.query<{ slug: string; created_at: Date; updated_at: Date }>(
          "SELECT slug, created_at, updated_at FROM custom_template",
        );
        for (const row of customs.rows) {
          touch(row.slug, new Date(row.created_at).toISOString());
          touch(row.slug, new Date(row.updated_at).toISOString());
        }
      } catch (error) {
        console.error(error instanceof Error ? error.message : "custom activity");
      }
      const images = await db.query<{ path: string; updated_at: Date }>(
        "SELECT path, updated_at FROM template_image WHERE bytes IS NOT NULL",
      );
      for (const row of images.rows) {
        const slug = pathToSlug.get(row.path);
        if (slug) touch(slug, new Date(row.updated_at).toISOString());
      }
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "look activity");
  }
  return withCatalogStamp(activity);
}

export async function readImageVersions(): Promise<Record<string, string>> {
  const versions: Record<string, string> = {};
  if (useMemory()) {
    for (const [path, image] of loadMemory().images) {
      if (image.bytes) versions[path] = image.updatedAt;
    }
    return versions;
  }
  if (!databaseUrl()) return versions;
  try {
    return await withPg(async (db) => {
      const result = await db.query<{ path: string; updated_at: Date }>(
        "SELECT path, updated_at FROM template_image WHERE bytes IS NOT NULL",
      );
      for (const row of result.rows) versions[row.path] = new Date(row.updated_at).toISOString();
      return versions;
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "catalog images");
    return versions;
  }
}

export async function readImage(path: string): Promise<ImageRecord | null> {
  if (useMemory()) return loadMemory().images.get(path) ?? null;
  if (!databaseUrl()) return null;
  return withPg(async (db) => {
    const result = await db.query<{ prompt: string | null; bytes: Buffer | null; mime: string | null; updated_at: Date }>(
      "SELECT prompt, bytes, mime, updated_at FROM template_image WHERE path = $1",
      [path],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      prompt: row.prompt,
      bytes: row.bytes,
      mime: row.mime,
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  });
}

export async function saveImagePrompt(path: string, prompt: string): Promise<void> {
  if (useMemory()) {
    const state = loadMemory();
    const current = state.images.get(path);
    state.images.set(path, {
      prompt,
      bytes: current?.bytes ?? null,
      mime: current?.mime ?? null,
      updatedAt: current?.updatedAt ?? new Date().toISOString(),
    });
    storeMemory(state);
    return;
  }
  await withPg((db) =>
    db.query(
      `INSERT INTO template_image (path, prompt, updated_at)
       VALUES ($1, $2, now())
       ON CONFLICT (path) DO UPDATE SET prompt = EXCLUDED.prompt`,
      [path, prompt],
    ),
  );
}

export async function saveImageBytes(path: string, prompt: string, bytes: Buffer, mime: string): Promise<string> {
  const updatedAt = new Date().toISOString();
  if (useMemory()) {
    const state = loadMemory();
    state.images.set(path, { prompt, bytes, mime, updatedAt });
    storeMemory(state);
    return updatedAt;
  }
  await withPg((db) =>
    db.query(
      `INSERT INTO template_image (path, prompt, bytes, mime, updated_at)
       VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (path) DO UPDATE
       SET prompt = EXCLUDED.prompt, bytes = EXCLUDED.bytes, mime = EXCLUDED.mime, updated_at = now()`,
      [path, prompt, bytes, mime],
    ),
  );
  const saved = await readImage(path);
  return saved?.updatedAt ?? updatedAt;
}

export async function countImageCandidates(imagePath: string): Promise<number> {
  if (useMemory()) {
    return [...loadMemory().candidates.values()].filter((item) => item.path === imagePath).length;
  }
  return withPg(async (db) => {
    const result = await db.query<{ count: string }>("SELECT count(*)::text AS count FROM template_image_candidate WHERE path = $1", [
      imagePath,
    ]);
    return Number(result.rows[0]?.count ?? 0);
  });
}

export async function saveImageCandidate(imagePath: string, prompt: string, bytes: Buffer, mime: string): Promise<ImageCandidateMeta> {
  const id = randomBytes(16).toString("hex");
  const createdAt = new Date().toISOString();
  if (useMemory()) {
    const state = loadMemory();
    const count = [...state.candidates.values()].filter((item) => item.path === imagePath).length;
    if (count >= MAX_IMAGE_CANDIDATES) {
      throw new Error(`Уже ${MAX_IMAGE_CANDIDATES} вариантов. Сначала замените один из них.`);
    }
    state.candidates.set(id, { id, path: imagePath, prompt, bytes, mime, createdAt });
    storeMemory(state);
    return { id, path: imagePath, prompt, createdAt };
  }
  const count = await countImageCandidates(imagePath);
  if (count >= MAX_IMAGE_CANDIDATES) {
    throw new Error(`Уже ${MAX_IMAGE_CANDIDATES} вариантов. Сначала замените один из них.`);
  }
  await withPg((db) =>
    db.query(
      `INSERT INTO template_image_candidate (id, path, prompt, bytes, mime, created_at)
       VALUES ($1, $2, $3, $4, $5, now())`,
      [id, imagePath, prompt, bytes, mime],
    ),
  );
  return { id, path: imagePath, prompt, createdAt };
}

export async function listImageCandidates(imagePath: string): Promise<ImageCandidateMeta[]> {
  if (useMemory()) {
    return [...loadMemory().candidates.values()]
      .filter((item) => item.path === imagePath)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(({ id, path: candidatePath, prompt, createdAt }) => ({ id, path: candidatePath, prompt, createdAt }));
  }
  if (!databaseUrl()) return [];
  try {
    return await withPg(async (db) => {
      const result = await db.query<{ id: string; path: string; prompt: string | null; created_at: Date }>(
        `SELECT id, path, prompt, created_at
         FROM template_image_candidate
         WHERE path = $1
         ORDER BY created_at DESC`,
        [imagePath],
      );
      return result.rows.map((row) => ({
        id: row.id,
        path: row.path,
        prompt: row.prompt ?? "",
        createdAt: new Date(row.created_at).toISOString(),
      }));
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "candidate list");
    return [];
  }
}

export async function readImageCandidate(id: string): Promise<ImageCandidate | null> {
  if (!isCandidateId(id)) return null;
  if (useMemory()) return loadMemory().candidates.get(id) ?? null;
  if (!databaseUrl()) return null;
  return withPg(async (db) => {
    const result = await db.query<{ id: string; path: string; prompt: string | null; bytes: Buffer; mime: string; created_at: Date }>(
      "SELECT id, path, prompt, bytes, mime, created_at FROM template_image_candidate WHERE id = $1",
      [id],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      path: row.path,
      prompt: row.prompt ?? "",
      bytes: row.bytes,
      mime: row.mime,
      createdAt: new Date(row.created_at).toISOString(),
    };
  });
}

export async function applyImageCandidate(id: string, expectedPath: string): Promise<string> {
  const candidate = await readImageCandidate(id);
  if (!candidate || candidate.path !== expectedPath) {
    throw new Error("Такого варианта нет.");
  }
  return saveImageBytes(candidate.path, candidate.prompt, candidate.bytes, candidate.mime);
}

export async function recordGeneration(row: GenerationRow): Promise<void> {
  if (useMemory()) {
    const state = loadMemory();
    if (state.events.some((item) => item.jobId === row.jobId && item.shotId === row.shotId)) return;
    state.events.push(row);
    storeMemory(state);
    return;
  }
  if (!databaseUrl()) return;
  try {
    await withPg((db) =>
      db.query(
        `INSERT INTO generation_event (job_id, shot_id, template_slug, user_id, email)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT DO NOTHING`,
        [row.jobId, row.shotId, row.templateSlug, row.userId, row.email],
      ),
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : "generation stat");
  }
}

export async function readGenerationRows(slug?: string): Promise<GenerationRow[]> {
  if (useMemory()) {
    return loadMemory().events.filter((row) => !slug || row.templateSlug === slug);
  }
  if (!databaseUrl()) return [];
  try {
    return await withPg(async (db) => {
      const result = slug
        ? await db.query<{ template_slug: string; job_id: string; shot_id: string; user_id: string | null; email: string | null }>(
            "SELECT template_slug, job_id, shot_id, user_id, email FROM generation_event WHERE template_slug = $1",
            [slug],
          )
        : await db.query<{ template_slug: string; job_id: string; shot_id: string; user_id: string | null; email: string | null }>(
            "SELECT template_slug, job_id, shot_id, user_id, email FROM generation_event",
          );
      return result.rows.map((row) => ({
        templateSlug: row.template_slug,
        jobId: row.job_id,
        shotId: row.shot_id,
        userId: row.user_id,
        email: row.email,
      }));
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "generation rows");
    return [];
  }
}

const SESSION_MS = 12 * 60 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;
const LOCK_AFTER = 8;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function openModeratorSession(): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_MS).toISOString();
  if (useMemory()) {
    const state = loadMemory();
    state.sessions.set(hashToken(token), expires);
    storeMemory(state);
    return token;
  }
  await withPg((db) => db.query("INSERT INTO moderator_session (token_hash, expires_at) VALUES ($1, $2)", [hashToken(token), expires]));
  return token;
}

export async function moderatorSessionOpen(token: string | undefined): Promise<boolean> {
  if (!token || token.length < 32) return false;
  const hash = hashToken(token);
  if (useMemory()) {
    const state = loadMemory();
    const expires = state.sessions.get(hash);
    if (!expires) return false;
    if (Date.parse(expires) <= Date.now()) {
      state.sessions.delete(hash);
      storeMemory(state);
      return false;
    }
    return true;
  }
  if (!databaseUrl()) return false;
  try {
    return await withPg(async (db) => {
      const result = await db.query<{ expires_at: Date }>("SELECT expires_at FROM moderator_session WHERE token_hash = $1", [hash]);
      const row = result.rows[0];
      if (!row) return false;
      if (new Date(row.expires_at).getTime() <= Date.now()) {
        await db.query("DELETE FROM moderator_session WHERE token_hash = $1", [hash]);
        return false;
      }
      return true;
    });
  } catch {
    return false;
  }
}

export async function closeModeratorSession(token: string | undefined): Promise<void> {
  if (!token) return;
  const hash = hashToken(token);
  if (useMemory()) {
    const state = loadMemory();
    state.sessions.delete(hash);
    storeMemory(state);
    return;
  }
  if (!databaseUrl()) return;
  try {
    await withPg((db) => db.query("DELETE FROM moderator_session WHERE token_hash = $1", [hash]));
  } catch {
    return;
  }
}

export async function moderatorLocked(): Promise<boolean> {
  if (useMemory()) return loadMemory().lockedUntil > Date.now();
  if (!databaseUrl()) return false;
  try {
    return await withPg(async (db) => {
      const result = await db.query<{ locked_until: Date | null }>("SELECT locked_until FROM moderator_guard WHERE id = true");
      const until = result.rows[0]?.locked_until;
      return Boolean(until && new Date(until).getTime() > Date.now());
    });
  } catch {
    return false;
  }
}

export async function registerModeratorFailure(): Promise<void> {
  if (useMemory()) {
    const state = loadMemory();
    state.failures += 1;
    if (state.failures >= LOCK_AFTER) state.lockedUntil = Date.now() + LOCK_MS;
    storeMemory(state);
    return;
  }
  await withPg((db) =>
    db.query(
      `UPDATE moderator_guard
       SET failures = failures + 1,
           locked_until = CASE WHEN failures + 1 >= $1 THEN now() + interval '15 minutes' ELSE locked_until END
       WHERE id = true`,
      [LOCK_AFTER],
    ),
  );
}

export async function clearModeratorFailures(): Promise<void> {
  if (useMemory()) {
    const state = loadMemory();
    state.failures = 0;
    state.lockedUntil = 0;
    storeMemory(state);
    return;
  }
  await withPg((db) => db.query("UPDATE moderator_guard SET failures = 0, locked_until = NULL WHERE id = true"));
}

function cleanAvatarLabel(value: string): string {
  const trimmed = value.replace(/\.[^.]+$/, "").trim().slice(0, 60);
  return trimmed || "Аватар";
}

export async function countAvatars(): Promise<number> {
  if (useMemory()) return loadMemory().avatars.size;
  return withPg(async (db) => {
    const result = await db.query<{ count: string }>("SELECT count(*)::text AS count FROM moderator_avatar");
    return Number(result.rows[0]?.count ?? 0);
  });
}

export async function listAvatars(): Promise<AvatarMeta[]> {
  if (useMemory()) {
    return [...loadMemory().avatars.values()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(({ id, label, createdAt }) => ({ id, label, createdAt }));
  }
  if (!databaseUrl()) return [];
  try {
    return await withPg(async (db) => {
      const result = await db.query<{ id: string; label: string; created_at: Date }>(
        `SELECT id, label, created_at FROM moderator_avatar ORDER BY created_at DESC`,
      );
      return result.rows.map((row) => ({
        id: row.id,
        label: row.label,
        createdAt: new Date(row.created_at).toISOString(),
      }));
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "avatar list");
    return [];
  }
}

/** Insert a catalog avatar only when this id is not already stored. Never updates an existing row. */
export async function insertAvatarIfAbsent(id: string, label: string, bytes: Buffer, mime: string): Promise<boolean> {
  if (!isCandidateId(id) || !bytes.length) return false;
  const cleanLabel = cleanAvatarLabel(label);
  const createdAt = new Date().toISOString();
  if (useMemory()) {
    const state = loadMemory();
    if (state.avatars.has(id)) return false;
    state.avatars.set(id, { id, label: cleanLabel, bytes, mime, createdAt });
    storeMemory(state);
    return true;
  }
  const result = await withPg((db) =>
    db.query(
      `INSERT INTO moderator_avatar (id, label, bytes, mime, created_at)
       VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (id) DO NOTHING`,
      [id, cleanLabel, bytes, mime],
    ),
  );
  return (result.rowCount ?? 0) > 0;
}

export async function saveAvatar(label: string, bytes: Buffer, mime: string): Promise<AvatarMeta> {
  const id = randomBytes(16).toString("hex");
  const createdAt = new Date().toISOString();
  const cleanLabel = cleanAvatarLabel(label);
  if (useMemory()) {
    const state = loadMemory();
    if (state.avatars.size >= MAX_AVATARS) {
      throw new Error(`Уже ${MAX_AVATARS} аватаров. Удалите лишние перед загрузкой.`);
    }
    state.avatars.set(id, { id, label: cleanLabel, bytes, mime, createdAt });
    storeMemory(state);
    return { id, label: cleanLabel, createdAt };
  }
  const count = await countAvatars();
  if (count >= MAX_AVATARS) {
    throw new Error(`Уже ${MAX_AVATARS} аватаров. Удалите лишние перед загрузкой.`);
  }
  await withPg((db) =>
    db.query(
      `INSERT INTO moderator_avatar (id, label, bytes, mime, created_at)
       VALUES ($1, $2, $3, $4, now())`,
      [id, cleanLabel, bytes, mime],
    ),
  );
  return { id, label: cleanLabel, createdAt };
}

export async function readAvatar(id: string): Promise<AvatarRecord | null> {
  if (!isCandidateId(id)) return null;
  if (useMemory()) return loadMemory().avatars.get(id) ?? null;
  if (!databaseUrl()) return null;
  return withPg(async (db) => {
    const result = await db.query<{ id: string; label: string; bytes: Buffer; mime: string; created_at: Date }>(
      "SELECT id, label, bytes, mime, created_at FROM moderator_avatar WHERE id = $1",
      [id],
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      label: row.label,
      bytes: row.bytes,
      mime: row.mime,
      createdAt: new Date(row.created_at).toISOString(),
    };
  });
}

export async function deleteAvatar(id: string): Promise<boolean> {
  if (!isCandidateId(id)) return false;
  if (useMemory()) {
    const state = loadMemory();
    const existed = state.avatars.delete(id);
    if (existed) storeMemory(state);
    return existed;
  }
  return withPg(async (db) => {
    const result = await db.query("DELETE FROM moderator_avatar WHERE id = $1", [id]);
    return (result.rowCount ?? 0) > 0;
  });
}

function asKind(value: string): TemplateKind | null {
  return value === "photo" || value === "photoshoot" ? value : null;
}

function asAudience(value: string): Audience | null {
  return value === "self" || value === "couple" || value === "family" ? value : null;
}

function asGender(value: string | null): Gender | undefined {
  return value === "male" || value === "female" ? value : undefined;
}

function rowToCustomTemplate(row: {
  slug: string;
  title: string;
  summary: string;
  kind: string;
  audience: string;
  gender: string | null;
  trend: boolean;
  shots: unknown;
}): Template | null {
  const kind = asKind(row.kind);
  const audience = asAudience(row.audience);
  if (!kind || !audience) return null;
  const shots = asShots(row.shots);
  if (shots.length === 0) return null;
  const input =
    audience === "couple"
      ? { min: 2, max: 2, hint: "Два фото: вы и второй человек. Оба кадра анфас, лицо не закрыто." }
      : audience === "family"
        ? {
            min: 2,
            max: 4,
            hint: "От двух до четырёх фотографий лиц, которые будут в кадре. Если среди них несовершеннолетний, загрузку подтверждает отметка о согласии изображённых лиц.",
          }
        : { min: 1, max: 1, hint: "Одно своё фото анфас, где лицо хорошо видно. JPG, PNG, WEBP или HEIC." };
  const gender = audience === "self" ? asGender(row.gender) : undefined;
  return {
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    kind,
    audience,
    input,
    shots,
    ...(row.trend ? { trend: true } : {}),
    ...(gender ? { gender } : {}),
  };
}

export async function listCustomTemplates(): Promise<Template[]> {
  if (useMemory()) {
    return [...loadMemory().customs.values()]
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((item) => item.template);
  }
  if (!databaseUrl()) return [];
  try {
    return await withPg(async (db) => {
      const result = await db.query<{
        slug: string;
        title: string;
        summary: string;
        kind: string;
        audience: string;
        gender: string | null;
        trend: boolean;
        shots: unknown;
      }>("SELECT slug, title, summary, kind, audience, gender, trend, shots FROM custom_template ORDER BY created_at ASC");
      return result.rows.map(rowToCustomTemplate).filter((item): item is Template => Boolean(item));
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "custom list");
    return [];
  }
}

export async function readCustomTemplate(slug: string): Promise<Template | null> {
  if (useMemory()) return loadMemory().customs.get(slug)?.template ?? null;
  if (!databaseUrl()) return null;
  try {
    return await withPg(async (db) => {
      const result = await db.query<{
        slug: string;
        title: string;
        summary: string;
        kind: string;
        audience: string;
        gender: string | null;
        trend: boolean;
        shots: unknown;
      }>("SELECT slug, title, summary, kind, audience, gender, trend, shots FROM custom_template WHERE slug = $1", [slug]);
      const row = result.rows[0];
      return row ? rowToCustomTemplate(row) : null;
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "custom read");
    return null;
  }
}

export async function customTemplateExists(slug: string): Promise<boolean> {
  if (useMemory()) return loadMemory().customs.has(slug);
  if (!databaseUrl()) return false;
  return withPg(async (db) => {
    const result = await db.query("SELECT 1 FROM custom_template WHERE slug = $1 LIMIT 1", [slug]);
    return result.rows.length > 0;
  });
}

export async function saveCustomTemplate(template: Template): Promise<void> {
  const now = new Date().toISOString();
  if (useMemory()) {
    const state = loadMemory();
    const prev = state.customs.get(template.slug);
    state.customs.set(template.slug, {
      template,
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
    });
    storeMemory(state);
    return;
  }
  await withPg((db) =>
    db.query(
      `INSERT INTO custom_template (slug, title, summary, kind, audience, gender, trend, shots, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, now(), now())
       ON CONFLICT (slug) DO UPDATE
       SET title = EXCLUDED.title,
           summary = EXCLUDED.summary,
           kind = EXCLUDED.kind,
           audience = EXCLUDED.audience,
           gender = EXCLUDED.gender,
           trend = EXCLUDED.trend,
           shots = EXCLUDED.shots,
           updated_at = now()`,
      [
        template.slug,
        template.title,
        template.summary,
        template.kind,
        template.audience,
        template.gender ?? null,
        Boolean(template.trend),
        JSON.stringify(template.shots),
      ],
    ),
  );
}
