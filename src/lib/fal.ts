import "server-only";

import { FAL_MODELS, allowedQueueUrl, allowedResultUrl, queueUrlsFor, type FalModelId } from "./provider-config";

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

async function runQueue(endpoint: string, body: Record<string, unknown>): Promise<{ bytes: Buffer; mime: string; url?: string }> {
  const queued = await falFetch(
    `https://queue.fal.run/${endpoint}`,
    {
      method: "POST",
      headers: {
        Authorization: `Key ${key()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    },
    30_000,
  );
  if (!queued.ok) throw new FalRequestError(await readError(queued));
  const accepted = (await queued.json()) as {
    request_id?: string;
    status_url?: string;
    response_url?: string;
    images?: FalImage[];
    image?: FalImage;
  };
  const immediate = imageFromPayload(accepted);
  if (immediate?.url) return bytesFromImage(immediate);
  const built = typeof accepted.request_id === "string" ? queueUrlsFor(endpoint, accepted.request_id) : null;
  const statusUrl = accepted.status_url && allowedQueueUrl(accepted.status_url, endpoint) ? accepted.status_url : built?.statusUrl;
  const responseUrl =
    accepted.response_url && allowedQueueUrl(accepted.response_url, endpoint) ? accepted.response_url : built?.responseUrl;
  if (!statusUrl || !responseUrl) {
    throw new FalRequestError("Сервис генерации не принял задачу.");
  }

  const deadline = Date.now() + SHOT_BUDGET_MS;
  let status = "";
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const probe = await falFetch(
      statusUrl,
      { method: "GET", headers: { Authorization: `Key ${key()}` } },
      20_000,
    );
    if (!probe.ok) throw new FalRequestError(await readError(probe));
    const payload = (await probe.json()) as { status?: string };
    status = payload.status ?? "";
    if (status === "COMPLETED") break;
    if (status === "FAILED") throw new FalRequestError("Модель не собрала этот кадр.");
  }
  if (status !== "COMPLETED") throw new FalRequestError("Сборка кадра заняла слишком много времени.");

  const done = await falFetch(
    responseUrl,
    { method: "GET", headers: { Authorization: `Key ${key()}` } },
    30_000,
  );
  if (!done.ok) throw new FalRequestError(await readError(done));
  const result = (await done.json()) as { images?: FalImage[]; image?: FalImage };
  const image = imageFromPayload(result);
  if (!image?.url) throw new FalRequestError("Модель не вернула кадр.");
  return bytesFromImage(image);
}

export async function uploadFalSource(bytes: Buffer, mime: string): Promise<string> {
  return uploadSource(bytes, mime);
}

export async function generateFalShot(input: {
  model: FalModelId;
  prompt: string;
  seed: number;
  sources: { bytes: Buffer; mime: string; url?: string }[];
}): Promise<{ bytes: Buffer; mime: string; usd: number; url?: string }> {
  const model = FAL_MODELS[input.model];
  const imageUrls: string[] = [];
  for (const source of input.sources) {
    if (source.url && allowedResultUrl(source.url)) {
      imageUrls.push(source.url);
      continue;
    }
    imageUrls.push(await uploadSource(source.bytes, source.mime));
  }

  const body: Record<string, unknown> = {
    prompt: input.prompt,
    image_urls: imageUrls,
    num_images: 1,
    seed: input.seed,
    aspect_ratio: "3:4",
    output_format: "jpeg",
    limit_generations: true,
  };
  if (input.model === "nano-banana-2") body.resolution = "1K";

  const image = await runQueue(model.endpoint, body);
  return { ...image, usd: model.usdPerImage };
}
