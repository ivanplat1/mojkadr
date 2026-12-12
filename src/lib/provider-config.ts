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
  const name = (env.IMAGE_PROVIDER ?? "mock").trim() || "mock";
  if (name === "mock") return { provider: "mock" };
  if (name !== "fal") {
    return { provider: "invalid", message: `Провайдер «${name}» не настроен.` };
  }

  const requested = (env.FAL_MODEL ?? "nano-banana").trim() || "nano-banana";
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

/** Result files may only be downloaded from fal's own CDN. */
export function allowedResultUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    return url.hostname === "fal.media" || url.hostname.endsWith(".fal.media");
  } catch {
    return false;
  }
}
