import "server-only";

type BucketEntry = {
  count: number;
  resetAt: number;
};

const MAX_RATE_ENTRIES = 5_000;
const rateStore = new Map<string, BucketEntry>();

export class PayloadTooLargeError extends Error {
  constructor() {
    super("PAYLOAD_TOO_LARGE");
  }
}

function requestHost(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwarded || request.headers.get("host")?.trim();
  return host ? host.toLowerCase() : null;
}

export function assertSameOrigin(request: Request): boolean {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return false;
  }

  const expectedHost = requestHost(request);
  const origin = request.headers.get("origin");
  if (origin) {
    if (!expectedHost) return false;
    try {
      return new URL(origin).host.toLowerCase() === expectedHost;
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    if (!expectedHost) return false;
    try {
      return new URL(referer).host.toLowerCase() === expectedHost;
    } catch {
      return false;
    }
  }

  return true;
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
  if (!existing || existing.resetAt <= now) {
    rateStore.set(mapKey, { count: 1, resetAt: now + windowMs });
    return true;
  }

  if (existing.count >= limit) {
    return false;
  }

  existing.count += 1;
  return true;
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
