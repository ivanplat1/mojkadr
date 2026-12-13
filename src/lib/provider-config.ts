/** Models wired for the first fal.ai launch. Pro is intentionally absent. */
export const FAL_MODELS = {
  "nano-banana": {
    id: "nano-banana",
    label: "Nano Banana",
    endpoint: "fal-ai/nano-banana/edit",
    usdPerImage: 0.0398,
  },
  "nano-banana-2": {
    id: "nano-banana-2",
    label: "Nano Banana 2",
    endpoint: "fal-ai/nano-banana-2/edit",
    usdPerImage: 0.08,
  },
} as const;

export type FalModelId = keyof typeof FAL_MODELS;

export const DEFAULT_USD_RUB = 82.7937;

export type ProviderConfig =
  | { provider: "mock" }
  | { provider: "fal"; model: FalModelId; usdPerImage: number; hasKey: boolean }
  | { provider: "invalid"; message: string };

export function readProviderConfig(env: NodeJS.ProcessEnv = process.env): ProviderConfig {
  const name = (env.IMAGE_PROVIDER ?? "fal").trim() || "fal";
  if (name === "mock") return { provider: "mock" };
  if (name !== "fal") {
    return { provider: "invalid", message: `Провайдер «${name}» не настроен.` };
  }

  const requested = (env.FAL_MODEL ?? "nano-banana-2").trim() || "nano-banana-2";
  if (requested === "nano-banana-pro" || requested === "pro") {
    return {
      provider: "invalid",
      message: "Nano Banana Pro пока не включена. Для старта доступны Nano Banana и Nano Banana 2.",
    };
  }
  if (!(requested in FAL_MODELS)) {
    return { provider: "invalid", message: `Модель «${requested}» не включена.` };
  }

  const model = requested as FalModelId;
  return {
    provider: "fal",
    model,
    usdPerImage: FAL_MODELS[model].usdPerImage,
    hasKey: Boolean(env.FAL_KEY?.trim()),
  };
}

export function rubFromUsd(usd: number, rate = DEFAULT_USD_RUB): number {
  return Math.round(usd * rate * 100) / 100;
}

export function usdRubRate(env: NodeJS.ProcessEnv = process.env): number {
  const raw = Number(env.USD_RUB);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_USD_RUB;
}

const QUEUE_HOST = "queue.fal.run";

function safeEndpoint(endpoint: string): boolean {
  return /^fal-ai\/[a-z0-9-]{1,80}(?:\/[a-z0-9-]{1,80})?$/.test(endpoint);
}

function safeRequestId(requestId: string): boolean {
  return /^[A-Za-z0-9_-]{8,128}$/.test(requestId);
}

/** Queue records live on the app id. A subpath such as `/edit` is only for submit. */
function queueAppId(endpoint: string): string | null {
  if (!safeEndpoint(endpoint)) return null;
  const [owner, alias] = endpoint.split("/");
  if (!owner || !alias) return null;
  return `${owner}/${alias}`;
}

/** Queue status and result URLs stay on fal's queue host and this app's path. */
export function allowedQueueUrl(value: string, endpoint: string): boolean {
  const appId = queueAppId(endpoint);
  if (!appId) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.hostname !== QUEUE_HOST || url.username || url.password || url.port) return false;
    if (url.search || url.hash) return false;
    const path = url.pathname.replace(/\/$/, "");
    const prefix = `/${appId}/requests/`;
    if (!path.startsWith(prefix)) return false;
    const rest = path.slice(prefix.length).split("/");
    if (rest.length === 1) return safeRequestId(rest[0] ?? "");
    if (rest.length === 2) return safeRequestId(rest[0] ?? "") && rest[1] === "status";
    return false;
  } catch {
    return false;
  }
}

/** Build the queue URLs ourselves so a missing or unexpected address cannot redirect the fetch. */
export function queueUrlsFor(endpoint: string, requestId: string): { statusUrl: string; responseUrl: string } | null {
  const appId = queueAppId(endpoint);
  if (!appId || !safeRequestId(requestId)) return null;
  const base = `https://${QUEUE_HOST}/${appId}/requests/${requestId}`;
  return { statusUrl: `${base}/status`, responseUrl: base };
}

/** Result files may only be downloaded from fal's own CDN. */
export function allowedResultUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return false;
    if (url.hostname === "fal.media" || url.hostname.endsWith(".fal.media")) return true;
    return url.hostname === "storage.googleapis.com" && url.pathname.startsWith("/falserverless/");
  } catch {
    return false;
  }
}
