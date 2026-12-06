import "server-only";

type BucketEntry = {
  count: number;
  resetAt: number;
};

const MAX_RATE_ENTRIES = 5_000;
const rateStore = new Map<string, BucketEntry>();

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

export function clientKey(request: Request, fallbackSid: string | null): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = request.headers.get("x-real-ip")?.trim();
  const ip = forwarded || realIp;
  if (ip) return `ip:${ip.slice(0, 64)}`;
  if (fallbackSid) return `sid:${fallbackSid.slice(0, 64)}`;
  return "anon";
}

export function checkRateLimit(
  bucket: string,
  key: string,
  limit: number,
  windowMs: number,
): boolean {
  const now = Date.now();
  const mapKey = `${bucket}:${key}`;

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
