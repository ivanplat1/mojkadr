import "server-only";

import { randomInt } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import sharp from "sharp";

import { isTemplateImagePath } from "./catalog-edit";
import {
  applyImageCandidate,
  readImage,
  saveImageCandidate,
  saveImagePrompt,
  type ImageCandidateMeta,
} from "./catalog-store";
import { FalRequestError, checkFalShot, submitFalShot, uploadFalSource } from "./fal";
import { MAX_FILE_BYTES } from "./input";
import { readProviderConfig } from "./provider-config";

const MAX_BYTES = 1_500_000;
const MAX_SOURCE_EDGE = 1600;

export type SourcePhoto = {
  bytes: Buffer;
  mime: string;
};

function publicFile(imagePath: string): Buffer {
  if (!isTemplateImagePath(imagePath)) throw new FalRequestError("Это фото шаблона нельзя заменить.");
  const root = path.resolve(process.cwd(), "public");
  const full = path.resolve(root, imagePath.slice(1));
  if (full !== path.join(root, imagePath.slice(1))) throw new FalRequestError("Это фото шаблона нельзя заменить.");
  return fs.readFileSync(full);
}

async function sourceForPath(imagePath: string): Promise<SourcePhoto> {
  const current = await readImage(imagePath);
  if (current?.bytes && current.bytes.length > 0) {
    return { bytes: current.bytes, mime: current.mime && current.bytes ? current.mime : "image/webp" };
  }
  try {
    return { bytes: publicFile(imagePath), mime: "image/webp" };
  } catch {
    // Custom looks may not have a file in /public yet — fall back to a stock face.
    return { bytes: publicFile("/images/templates/svet-u-okna.webp"), mime: "image/webp" };
  }
}

export async function normalizeSourcePhoto(source: SourcePhoto): Promise<SourcePhoto> {
  if (!source.bytes.length || source.bytes.length > MAX_FILE_BYTES) {
    throw new FalRequestError("Подойдёт JPG, PNG или WEBP до 8 МБ.");
  }
  try {
    const jpeg = await sharp(source.bytes)
      .rotate()
      .resize({ width: MAX_SOURCE_EDGE, height: MAX_SOURCE_EDGE, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 88 })
      .toBuffer();
    if (!jpeg.length) throw new Error("empty");
    return { bytes: jpeg, mime: "image/jpeg" };
  } catch {
    throw new FalRequestError("Не получилось прочитать исходное фото.");
  }
}

async function toCatalogWebp(bytes: Buffer): Promise<Buffer> {
  const webp = await sharp(bytes)
    .rotate()
    .resize({ width: 1200, height: 1600, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 72 })
    .toBuffer();
  if (webp.length === 0 || webp.length > MAX_BYTES) throw new FalRequestError("Готовое фото получилось неподходящего размера.");
  return webp;
}

async function renderCandidateBytes(imagePath: string, prompt: string, sourceOverride?: SourcePhoto): Promise<Buffer> {
  const provider = readProviderConfig();
  const source = sourceOverride ? await normalizeSourcePhoto(sourceOverride) : await sourceForPath(imagePath);

  if (provider.provider === "mock") {
    return toCatalogWebp(
      await sharp(source.bytes)
        .modulate({ brightness: 1 + (randomInt(0, 8) - 4) / 100, saturation: 1 + (randomInt(0, 6) - 3) / 100 })
        .toBuffer(),
    );
  }

  if (provider.provider !== "fal" || !provider.hasKey) {
    throw new FalRequestError("Ключ генерации ещё не подключён.");
  }

  const uploaded = await uploadFalSource(source.bytes, source.mime);
  const submitted = await submitFalShot({
    model: "nano-banana-2",
    prompt,
    seed: randomInt(1, 1_000_000_000),
    sources: [{ bytes: source.bytes, mime: source.mime, url: uploaded }],
  });

  const started = Date.now();
  while (Date.now() - started < 70_000) {
    const checked = await checkFalShot({
      model: "nano-banana-2",
      requestId: submitted.requestId,
      submittedAt: new Date(started).toISOString(),
    });
    if (checked.state === "pending") {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      continue;
    }
    if (checked.state === "failed") throw new FalRequestError(checked.message);
    return toCatalogWebp(checked.bytes);
  }
  throw new FalRequestError("Сборка примера заняла слишком много времени.");
}

/** Generate a new candidate without touching the live catalog photo. */
export async function generateTemplateCandidate(
  imagePath: string,
  prompt: string,
  sourceOverride?: SourcePhoto,
): Promise<ImageCandidateMeta> {
  await saveImagePrompt(imagePath, prompt);
  const webp = await renderCandidateBytes(imagePath, prompt, sourceOverride);
  return saveImageCandidate(imagePath, prompt, webp, "image/webp");
}

/** Promote an existing candidate into the live catalog photo. */
export async function replaceWithCandidate(imagePath: string, candidateId: string): Promise<string> {
  return applyImageCandidate(candidateId, imagePath);
}
