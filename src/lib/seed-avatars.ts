import "server-only";

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { insertAvatarIfAbsent } from "@/lib/catalog-store";

const SEEDS: { file: string; mime: string }[] = [
  { file: "01.jpg", mime: "image/jpeg" },
  { file: "02.jpg", mime: "image/jpeg" },
  { file: "03.jpg", mime: "image/jpeg" },
  { file: "04.jpg", mime: "image/jpeg" },
  { file: "05.jpg", mime: "image/jpeg" },
  { file: "06.jpg", mime: "image/jpeg" },
  { file: "07.jpg", mime: "image/jpeg" },
  { file: "08.jpg", mime: "image/jpeg" },
  { file: "09.png", mime: "image/png" },
  { file: "10.png", mime: "image/png" },
  { file: "11.png", mime: "image/png" },
  { file: "12.png", mime: "image/png" },
  { file: "13.png", mime: "image/png" },
  { file: "14.png", mime: "image/png" },
  { file: "15.png", mime: "image/png" },
  { file: "16.png", mime: "image/png" },
  { file: "17.png", mime: "image/png" },
  { file: "18.png", mime: "image/png" },
  { file: "19.png", mime: "image/png" },
  { file: "20.png", mime: "image/png" },
  { file: "21.png", mime: "image/png" },
  { file: "22.png", mime: "image/png" },
  { file: "23.png", mime: "image/png" },
];

export function seedAvatarId(file: string): string {
  return createHash("sha256").update(`mojkadr-seed-avatar:${file}`).digest("hex").slice(0, 32);
}

function seedPath(file: string): string {
  return path.join(process.cwd(), "seed", "avatars", file);
}

let pending: Promise<void> | null = null;

/** Adds the committed face photos when their seed ids are absent. Leaves every other avatar untouched. */
export function ensureSeedAvatars(): Promise<void> {
  if (!pending) {
    pending = loadMissing().catch((error) => {
      pending = null;
      console.error(error instanceof Error ? error.message : "seed avatars");
    });
  }
  return pending;
}

async function loadMissing(): Promise<void> {
  for (const seed of SEEDS) {
    const full = seedPath(seed.file);
    if (!fs.existsSync(full)) continue;
    const bytes = fs.readFileSync(full);
    const label = `Аватар ${seed.file.slice(0, 2)}`;
    await insertAvatarIfAbsent(seedAvatarId(seed.file), label, bytes, seed.mime);
  }
}
