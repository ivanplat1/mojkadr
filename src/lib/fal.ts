import "server-only";

import { FAL_MODELS, allowedResultUrl, queueUrlsFor, type FalModelId } from "./provider-config";

const MAX_RESULT_BYTES = 12 * 1024 * 1024;
const SHOT_BUDGET_MS = 110_000;

export class FalRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FalRequestError";
  }
}

type FalImage = { url?: string; content_type?: string };

function allowedFalHost(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "fal.media" || url.hostname.endsWith(".fal.media") || url.hostname === "fal.ai" || url.hostname.endsWith(".fal.ai"));
  } catch {
    return false;
  }
}

function key(): string {
  const value = process.env.FAL_KEY?.trim();
  if (!value) throw new FalRequestError("Ключ fal.ai ещё не подключён.");
  return value;
}

async function falFetch(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  return response;
}

async function readError(response: Response): Promise<string> {
  const text = (await response.text()).slice(0, 400);
  if (response.status === 401 || response.status === 403) return "Ключ fal.ai не принят.";
  if (response.status === 422) return "Модель не приняла это фото. Попробуйте другой кадр, где лицо видно целиком.";
  if (text.toLowerCase().includes("safety") || text.toLowerCase().includes("filtered")) {
    return "Модель не собрала этот кадр: сработал фильтр содержания.";
  }
  return "Сервис генерации не ответил. Попробуйте ещё раз.";
}

async function uploadSource(bytes: Buffer, mime: string): Promise<string> {
  const started = await falFetch(
    "https://rest.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3",
    {
      method: "POST",
      headers: {
        Authorization: `Key ${key()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ content_type: mime, file_name: "source" }),
    },
    20_000,
  );
  if (!started.ok) throw new FalRequestError(await readError(started));
  const initiated = (await started.json()) as { upload_url?: string; file_url?: string };
  if (!initiated.upload_url || !initiated.file_url) {
    throw new FalRequestError("Не удалось подготовить передачу фото.");
  }
  if (!allowedFalHost(initiated.upload_url) || !allowedResultUrl(initiated.file_url)) {
    throw new FalRequestError("Сервис генерации вернул неожиданный адрес файла.");
  }

  const uploaded = await falFetch(
    initiated.upload_url,
    {
      method: "PUT",
      headers: { "Content-Type": mime },
      body: new Uint8Array(bytes),
    },
    30_000,
  );
  if (!uploaded.ok) throw new FalRequestError("Не удалось передать фото в сервис генерации.");
  return initiated.file_url;
}

function imageFromPayload(payload: { images?: FalImage[]; image?: FalImage }): FalImage | null {
  return payload.images?.[0] ?? payload.image ?? null;
}

async function bytesFromImage(image: FalImage): Promise<{ bytes: Buffer; mime: string; url?: string }> {
  const url = image.url ?? "";
  if (url.startsWith("data:")) {
    const match = /^data:([^;,]+);base64,([a-z0-9+/=\s]+)$/i.exec(url);
    if (!match) throw new FalRequestError("Сервис генерации вернул пустой кадр.");
    const bytes = Buffer.from(match[2], "base64");
    if (bytes.length === 0 || bytes.length > MAX_RESULT_BYTES) {
      throw new FalRequestError("Сервис генерации вернул неподходящий размер кадра.");
    }
    const mime = match[1] || "image/jpeg";
    let stored: string | undefined;
    try {
      const uploaded = await uploadSource(bytes, mime);
      if (allowedResultUrl(uploaded)) stored = uploaded;
    } catch {
      stored = undefined;
    }
    return { bytes, mime, url: stored };
  }
  if (!allowedResultUrl(url)) throw new FalRequestError("Сервис генерации вернул неожиданный адрес кадра.");
  const response = await falFetch(url, { method: "GET" }, 20_000);
  if (!response.ok) throw new FalRequestError("Не удалось забрать готовый кадр.");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MAX_RESULT_BYTES) {
    throw new FalRequestError("Сервис генерации вернул неподходящий размер кадра.");
  }
  const mime = image.content_type || response.headers.get("content-type") || "image/jpeg";
  return { bytes, mime: mime.split(";")[0] || "image/jpeg", url };
}

const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);

type FalCheck =
  | { state: "pending" }
  | { state: "failed"; message: string }
  | { state: "ready"; bytes: Buffer; mime: string; url?: string };

async function falGet(url: string): Promise<{ status: number; body: unknown }> {
  let lastStatus = 0;
  let lastBody: unknown = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await falFetch(
      url,
      { method: "GET", headers: { Authorization: `Key ${key()}`, Accept: "application/json" } },
      20_000,
    );
    lastStatus = response.status;
    const text = await response.text();
    try {
      lastBody = text ? JSON.parse(text) : null;
    } catch {
      lastBody = null;
    }
    if (response.ok || !RETRYABLE_STATUS.has(response.status) || attempt === 2) {
      return { status: lastStatus, body: lastBody };
    }
    await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
  }
  return { status: lastStatus, body: lastBody };
}

function queueBody(model: FalModelId, prompt: string, seed: number, imageUrls: string[]): Record<string, unknown> {
  const body: Record<string, unknown> = {
    prompt,
    image_urls: imageUrls,
    num_images: 1,
    seed,
    aspect_ratio: "3:4",
    output_format: "jpeg",
    limit_generations: true,
  };
  if (model === "nano-banana-2" || model === "nano-banana-pro") body.resolution = "1K";
  return body;
}

async function imageUrlsFor(sources: { bytes: Buffer; mime: string; url?: string }[]): Promise<string[]> {
  const imageUrls: string[] = [];
  for (const source of sources) {
    if (source.url && allowedResultUrl(source.url)) {
      imageUrls.push(source.url);
      continue;
    }
    imageUrls.push(await uploadSource(source.bytes, source.mime));
  }
  return imageUrls;
}

export async function uploadFalSource(bytes: Buffer, mime: string): Promise<string> {
  return uploadSource(bytes, mime);
}

/** Send one queue job and return its id. The caller must not send another for the same shot. */
export async function submitFalShot(input: {
  model: FalModelId;
  prompt: string;
  seed: number;
  sources: { bytes: Buffer; mime: string; url?: string }[];
}): Promise<{ requestId: string }> {
  const model = FAL_MODELS[input.model];
  const imageUrls = await imageUrlsFor(input.sources);
  const queued = await falFetch(
    `https://queue.fal.run/${model.endpoint}`,
    {
      method: "POST",
      headers: {
        Authorization: `Key ${key()}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(queueBody(input.model, input.prompt, input.seed, imageUrls)),
    },
    30_000,
  );
  if (!queued.ok) throw new FalRequestError(await readError(queued));
  const accepted = (await queued.json()) as { request_id?: string; images?: FalImage[]; image?: FalImage };
  const requestId = accepted.request_id;
  const built = typeof requestId === "string" ? queueUrlsFor(model.endpoint, requestId) : null;
  if (!built) throw new FalRequestError("Сервис генерации не принял задачу.");
  return { requestId: requestId as string };
}

/** One status check. A hiccup stays pending so the same fal request is not sent again. */
export async function checkFalShot(input: {
  model: FalModelId;
  requestId: string;
  submittedAt?: string;
}): Promise<FalCheck & { usd?: number }> {
  const model = FAL_MODELS[input.model];
  const urls = queueUrlsFor(model.endpoint, input.requestId);
  if (!urls) return { state: "failed", message: "Сервис генерации не принял задачу." };
  const ageMs = input.submittedAt ? Date.now() - Date.parse(input.submittedAt) : 0;
  if (Number.isFinite(ageMs) && ageMs > SHOT_BUDGET_MS) {
    return { state: "failed", message: "Сборка кадра заняла слишком много времени." };
  }

  const probe = await falGet(`${urls.statusUrl}?logs=0`);
  const payload = (probe.body ?? {}) as { status?: string; detail?: unknown };
  if (!probe.status || probe.status >= 400) {
    if (probe.status === 401 || probe.status === 403) return { state: "failed", message: "Ключ fal.ai не принят." };
    if (ageMs >= 0 && ageMs < 20_000) return { state: "pending" };
    if (RETRYABLE_STATUS.has(probe.status)) return { state: "pending" };
    console.error(`fal status ${probe.status}`);
    return { state: "failed", message: "Сервис генерации не ответил. Попробуйте ещё раз." };
  }

  const status = payload.status ?? "";
  if (status === "FAILED") return { state: "failed", message: "Модель не собрала этот кадр." };
  if (status !== "COMPLETED") return { state: "pending" };

  const done = await falGet(urls.responseUrl);
  if (done.status === 409 || done.status === 202) return { state: "pending" };
  if (!done.status || done.status >= 400) {
    if (RETRYABLE_STATUS.has(done.status) || (ageMs >= 0 && ageMs < 20_000)) return { state: "pending" };
    console.error(`fal result ${done.status}`);
    return { state: "failed", message: "Сервис генерации не ответил. Попробуйте ещё раз." };
  }
  const result = (done.body ?? {}) as { images?: FalImage[]; image?: FalImage };
  const image = imageFromPayload(result);
  if (!image?.url) return { state: "failed", message: "Модель не вернула кадр." };
  const bytes = await bytesFromImage(image);
  return { state: "ready", ...bytes, usd: model.usdPerImage };
}
