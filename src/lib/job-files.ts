import "server-only";

import fs from "node:fs";
import path from "node:path";

import { appDataDir } from "./data-dir";

const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type StoredSource = {
  mime: string;
  bytes: Buffer;
};

function assertId(value: string): string {
  if (!ID_RE.test(value)) throw new Error("Некорректный идентификатор файла.");
  return value;
}

function jobDir(jobId: string): string {
  return path.join(appDataDir(), "jobs", assertId(jobId));
}

function extForMime(mime: string): string {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "jpg";
}

export function writeSources(jobId: string, files: StoredSource[]): void {
  const dir = path.join(jobDir(jobId), "sources");
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.chmodSync(path.dirname(dir), 0o700);
  files.forEach((file, index) => {
    const target = path.join(dir, `${index}.${extForMime(file.mime)}`);
    fs.writeFileSync(target, file.bytes, { mode: 0o600 });
  });
  fs.writeFileSync(
    path.join(dir, "meta.json"),
    JSON.stringify(files.map((file) => ({ mime: file.mime }))),
    { mode: 0o600 },
  );
}

export function readSources(jobId: string): StoredSource[] {
  const dir = path.join(jobDir(jobId), "sources");
  const metaPath = path.join(dir, "meta.json");
  if (!fs.existsSync(metaPath)) return [];
  const meta = JSON.parse(fs.readFileSync(metaPath, "utf8")) as { mime: string }[];
  return meta.map((item, index) => {
    const mime = item.mime || "image/jpeg";
    const file = path.join(dir, `${index}.${extForMime(mime)}`);
    return { mime, bytes: fs.readFileSync(file) };
  });
}

export function writeShotResult(jobId: string, shotId: string, bytes: Buffer, mime: string): void {
  const dir = path.join(jobDir(jobId), "shots");
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(dir, `${assertId(shotId)}.${extForMime(mime)}`), bytes, { mode: 0o600 });
  fs.writeFileSync(path.join(dir, `${assertId(shotId)}.mime`), mime, { mode: 0o600 });
}

export function readShotResult(jobId: string, shotId: string): { bytes: Buffer; mime: string } | null {
  const dir = path.join(jobDir(jobId), "shots");
  const id = assertId(shotId);
  for (const ext of ["jpg", "png", "webp"]) {
    const file = path.join(dir, `${id}.${ext}`);
    if (!fs.existsSync(file)) continue;
    const mimeFile = path.join(dir, `${id}.mime`);
    const mime = fs.existsSync(mimeFile) ? fs.readFileSync(mimeFile, "utf8").trim() : "image/jpeg";
    return { bytes: fs.readFileSync(file), mime };
  }
  return null;
}

export function deleteShotResult(jobId: string, shotId: string): void {
  const dir = path.join(jobDir(jobId), "shots");
  const id = assertId(shotId);
  for (const ext of ["jpg", "png", "webp", "mime"]) {
    const file = path.join(dir, `${id}.${ext}`);
    if (fs.existsSync(file)) fs.rmSync(file);
  }
}

export function deleteJobFiles(jobId: string): void {
  if (!ID_RE.test(jobId)) return;
  const dir = jobDir(jobId);
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
}
