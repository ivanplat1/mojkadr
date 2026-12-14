import "server-only";

import { randomInt } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import sharp from "sharp";

import { isTemplateImagePath } from "./catalog-edit";
import { readImage, saveImageBytes, saveImagePrompt } from "./catalog-store";
import { FalRequestError, checkFalShot, submitFalShot, uploadFalSource } from "./fal";
import { readProviderConfig } from "./provider-config";

const MAX_BYTES = 1_500_000;

function publicFile(imagePath: string): Buffer {
  if (!isTemplateImagePath(imagePath)) throw new FalRequestError("Это фото шаблона нельзя заменить.");
  const root = path.resolve(process.cwd(), "public");
  const full = path.resolve(root, imagePath.slice(1));
  if (full !== path.join(root, imagePath.slice(1))) throw new FalRequestError("Это фото шаблона нельзя заменить.");
  return fs.readFileSync(full);
}

export async function replaceTemplateImage(imagePath: string, prompt: string): Promise<string> {
  const provider = readProviderConfig();
  if (provider.provider !== "fal" || !provider.hasKey) {
    throw new FalRequestError("Ключ генерации ещё не подключён.");
  }
  await saveImagePrompt(imagePath, prompt);
  const current = await readImage(imagePath);
  const source = current?.bytes && current.bytes.length > 0 ? current.bytes : publicFile(imagePath);
  const mime = current?.mime && current.bytes ? current.mime : "image/webp";
  const uploaded = await uploadFalSource(source, mime);
  const submitted = await submitFalShot({
    model: "nano-banana-2",
    prompt,
    seed: randomInt(1, 1_000_000_000),
    sources: [{ bytes: source, mime, url: uploaded }],
  });

  const started = Date.now();
  while (Date.now() - started < 70_000) {
    const checked = await checkFalShot({ model: "nano-banana-2", requestId: submitted.requestId, submittedAt: new Date(started).toISOString() });
    if (checked.state === "pending") {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      continue;
    }
    if (checked.state === "failed") throw new FalRequestError(checked.message);
    const webp = await sharp(checked.bytes)
      .rotate()
      .resize({ width: 1200, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 72 })
      .toBuffer();
    if (webp.length === 0 || webp.length > MAX_BYTES) throw new FalRequestError("Готовое фото получилось неподходящего размера.");
    return saveImageBytes(imagePath, prompt, webp, "image/webp");
  }
  throw new FalRequestError("Сборка примера заняла слишком много времени.");
}
