import "server-only";

import { allowedResultUrl } from "./provider-config";

const MAX_BYTES = 12 * 1024 * 1024;

type RemoteImage = { bytes: Buffer; mime: string };

/**
 * Download a result or source that this instance did not store locally.
 * Redirects are followed only when they stay on fal.media.
 */
export async function fetchAllowedFalImage(url: string): Promise<RemoteImage | null> {
  if (!allowedResultUrl(url)) return null;
  const first = await readOnce(url);
  if (!first) return null;
  if (first.kind === "image") return first.image;
  if (!allowedResultUrl(first.location)) return null;
  const second = await readOnce(first.location);
  if (!second || second.kind !== "image") return null;
  return second.image;
}

async function readOnce(url: string): Promise<{ kind: "image"; image: RemoteImage } | { kind: "redirect"; location: string } | null> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return null;
  }

  if (response.status >= 300 && response.status < 400) {
    const location = response.headers.get("location");
    if (!location) return null;
    try {
      return { kind: "redirect", location: new URL(location, url).toString() };
    } catch {
      return null;
    }
  }
  if (!response.ok) return null;

  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MAX_BYTES) return null;
  const header = response.headers.get("content-type")?.split(";")[0]?.trim() || "image/jpeg";
  const mime = header.startsWith("image/") ? header : "image/jpeg";
  return { kind: "image", image: { bytes, mime } };
}
