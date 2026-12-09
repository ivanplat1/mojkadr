import "server-only";

import fs from "node:fs";
import path from "node:path";

import { appDataDir } from "./data-dir";

type BucketEntry = {
  count: number;
  resetAt: number;
};

const MAX_RATE_ENTRIES = 5_000;
const memoryStore = new Map<string, BucketEntry>();
let persistRates = true;

export class PayloadTooLargeError extends Error {
  constructor() {
    super("PAYLOAD_TOO_LARGE");
  }
}

function rateFile(): string {
  return path.join(appDataDir(), "rate-limits.json");
}

function readRateFile(now: number): Map<string, BucketEntry> {
  const map = new Map<string, BucketEntry>();
  let raw: string;
  try {
    raw = fs.readFileSync(rateFile(), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return map;
    throw error;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return map;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return map;

  for (const [key, value] of Object.entries(parsed)) {
    if (key.length > 160 || !value || typeof value !== "object") continue;
    const count = (value as BucketEntry).count;
    const resetAt = (value as BucketEntry).resetAt;
    if (!Number.isFinite(count) || !Number.isFinite(resetAt) || resetAt <= now) continue;
    map.set(key, { count, resetAt });
  }
  return map;
}

function writeRateFile(map: Map<string, BucketEntry>) {
  const dir = appDataDir();
  fs.mkdirSync(dir, { recursive: true });
  fs.chmodSync(dir, 0o700);
  const payload: Record<string, BucketEntry> = {};
  for (const [key, entry] of map) payload[key] = entry;
  const file = rateFile();
  const tmpFile = `${file}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(payload), { mode: 0o600 });
  fs.renameSync(tmpFile, file);
}

function loadRateStore(now: number): Map<string, BucketEntry> {
  if (!persistRates) return memoryStore;
  try {
    return readRateFile(now);
  } catch {
    persistRates = false;
    return memoryStore;
  }
}

function saveRateStore(map: Map<string, BucketEntry>) {
  if (!persistRates) return;
  try {
    writeRateFile(map);
  } catch {
    persistRates = false;
    memoryStore.clear();
    for (const [key, entry] of map) memoryStore.set(key, entry);
  }
}

export function assertSameOrigin(request: Request): boolean {
  const fetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite) {
    return fetchSite === "same-origin" || fetchSite === "none";
  }

  const origin = request.headers.get("origin")?.trim();
  if (!origin || origin === "null") return false;

  try {
    const protocol = new URL(origin).protocol;
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
}

export function clientKey(request: Request, fallbackSidHash: string | null): string {
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  const flyIp = request.headers.get("fly-client-ip")?.trim();
  const vercelIp = request.headers.get("x-vercel-forwarded-for")?.split(",").at(-1)?.trim();
  const xffParts = request.headers
    .get("x-forwarded-for")
    ?.split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  // Use the rightmost X-Forwarded-For entry appended by the hosting edge proxy,
  // never the client-controlled leftmost entry.
  const proxyAppendedIp = xffParts && xffParts.length > 0 ? xffParts[xffParts.length - 1] : undefined;
  const realIp = request.headers.get("x-real-ip")?.trim();

  const ip = cfIp || flyIp || vercelIp || proxyAppendedIp || realIp;
  if (ip) return `ip:${ip.slice(0, 64)}`;
  if (fallbackSidHash) return `sid:${fallbackSidHash.slice(0, 64)}`;
  return "anon";
}

function hitBucket(mapKey: string, limit: number, windowMs: number, now: number): boolean {
  const rateStore = loadRateStore(now);
  if (rateStore.size >= MAX_RATE_ENTRIES) {
    for (const [entryKey, entry] of rateStore) {
      if (entry.resetAt <= now) rateStore.delete(entryKey);
    }
    if (rateStore.size >= MAX_RATE_ENTRIES) {
      const oldest = rateStore.keys().next().value;
      if (oldest) rateStore.delete(oldest);
    }
  }

  const existing = rateStore.get(mapKey);
  let allowed = true;
  if (!existing || existing.resetAt <= now) {
    rateStore.set(mapKey, { count: 1, resetAt: now + windowMs });
  } else if (existing.count >= limit) {
    allowed = false;
  } else {
    existing.count += 1;
  }

  saveRateStore(rateStore);
  return allowed;
}

export function checkRateLimit(
  bucket: string,
  key: string,
  limit: number,
  windowMs: number,
  globalLimit?: number,
): boolean {
  const now = Date.now();
  if (!hitBucket(`${bucket}:${key}`, limit, windowMs, now)) {
    return false;
  }
  if (globalLimit !== undefined && !hitBucket(`${bucket}:__global__`, globalLimit, windowMs, now)) {
    return false;
  }
  return true;
}

export async function readFormDataWithLimit(request: Request, maxBytes: number): Promise<FormData> {
  const rawLength = request.headers.get("content-length");
  if (rawLength !== null) {
    const parsedLength = Number(rawLength);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      throw new PayloadTooLargeError();
    }
  }

  if (!request.body) {
    return new FormData();
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        throw new PayloadTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = Buffer.concat(chunks);
  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);
  headers.set("content-length", String(body.byteLength));

  const bounded = new Request(request.url, {
    method: "POST",
    headers,
    body,
  });

  return bounded.formData();
}
