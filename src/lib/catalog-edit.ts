import { PHOTOSHOOT_SHOTS_MAX, PHOTOSHOOT_SHOTS_MIN, photoshootRangeMessage } from "./policy";
import type { Template, TemplateShot } from "./templates";
import type { TemplateArt } from "./template-art";

export const TITLE_MAX = 80;
export const SUMMARY_MAX = 280;
export const SHOT_TITLE_MAX = 60;
export const NOTE_MAX = 400;
export const PROMPT_MAX = 800;

const IMAGE_PATH = /^\/images\/templates\/[a-z0-9-]{1,80}\.webp$/;

export type TextOverride = {
  title: string | null;
  summary: string | null;
  shots: TemplateShot[];
};

export type LookStat = {
  jobs: number;
  photos: number;
  users: number;
  guestJobs: number;
  guestPhotos: number;
};

export type GenerationRow = {
  templateSlug: string;
  jobId: string;
  shotId: string;
  userId: string | null;
  email: string | null;
};

export type UserStat = {
  key: string;
  label: string;
  jobs: number;
  photos: number;
};

export type TemplateEdit = {
  title: string;
  summary: string;
  shots: TemplateShot[];
};

function cleanLine(value: string, max: number): string {
  return value.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}

export function mergeTemplate(base: Template, override: TextOverride | undefined): Template {
  if (!override) return base;
  const shots = base.shots.map((shot) => {
    const next = override.shots.find((item) => item.id === shot.id);
    if (!next) return shot;
    return {
      ...shot,
      title: next.title || shot.title,
      note: next.note || shot.note,
    };
  });
  return {
    ...base,
    title: override.title || base.title,
    summary: override.summary || base.summary,
    shots,
  };
}

export type CreateTemplateInput = {
  title: string;
  summary: string;
  kind: Template["kind"];
  audience: Template["audience"];
  gender?: Template["gender"];
  trend: boolean;
  shotCount: number;
  slug?: string;
};

export function parseCreateTemplate(body: unknown): CreateTemplateInput | { error: string } {
  if (!body || typeof body !== "object") return { error: "Не получилось прочитать форму." };
  const record = body as Record<string, unknown>;
  const title = typeof record.title === "string" ? cleanLine(record.title, TITLE_MAX) : "";
  const summary = typeof record.summary === "string" ? cleanLine(record.summary, SUMMARY_MAX) : "";
  if (!title) return { error: "Название не должно быть пустым." };
  if (!summary) return { error: "Короткое описание не должно быть пустым." };
  const kind = record.kind === "photo" || record.kind === "photoshoot" ? record.kind : null;
  if (!kind) return { error: "Выберите формат: одно фото или фотосессия." };
  const audience = record.audience === "self" || record.audience === "couple" || record.audience === "family" ? record.audience : null;
  if (!audience) return { error: "Выберите аудиторию." };
  const gender =
    record.gender === "male" || record.gender === "female" ? record.gender : record.gender === "" || record.gender == null ? undefined : null;
  if (gender === null) return { error: "Выберите пол или оставьте пустым." };
  if (audience !== "self" && gender) return { error: "Пол задаётся только для образов «для себя»." };
  const trend = Boolean(record.trend);
  const shotCountRaw = typeof record.shotCount === "number" ? record.shotCount : Number(record.shotCount);
  const shotCount = kind === "photo" ? 1 : Math.floor(shotCountRaw);
  if (kind === "photoshoot" && (!Number.isFinite(shotCount) || shotCount < PHOTOSHOOT_SHOTS_MIN || shotCount > PHOTOSHOOT_SHOTS_MAX)) {
    return { error: photoshootRangeMessage() };
  }
  const slug = typeof record.slug === "string" ? record.slug.trim().toLowerCase() : undefined;
  return { title, summary, kind, audience, gender, trend, shotCount, slug };
}

export function buildCreatedShots(kind: Template["kind"], shotCount: number): TemplateShot[] {
  if (kind === "photo") {
    return [{ id: "main", title: "Главный кадр", note: "Основной портрет по этому образу." }];
  }
  return Array.from({ length: shotCount }, (_, index) => ({
    id: `shot-${index + 1}`,
    title: `Кадр ${index + 1}`,
    note: `Описание кадра ${index + 1} для этого образа.`,
  }));
}

export function parseTemplateEdit(base: Template, body: unknown): TemplateEdit | { error: string } {
  if (!body || typeof body !== "object") return { error: "Не получилось прочитать правку." };
  const record = body as { title?: unknown; summary?: unknown; shots?: unknown };
  const title = typeof record.title === "string" ? cleanLine(record.title, TITLE_MAX) : "";
  const summary = typeof record.summary === "string" ? cleanLine(record.summary, SUMMARY_MAX) : "";
  if (!title) return { error: "Название не должно быть пустым." };
  if (!summary) return { error: "Короткое описание не должно быть пустым." };
  if (!Array.isArray(record.shots)) return { error: "Нет текстов кадров." };

  const shots: TemplateShot[] = [];
  for (const shot of base.shots) {
    const incoming = record.shots.find((item) => item && typeof item === "object" && (item as { id?: unknown }).id === shot.id) as
      | { title?: unknown; note?: unknown }
      | undefined;
    if (!incoming) return { error: "Не хватает текста одного из кадров." };
    const shotTitle = typeof incoming.title === "string" ? cleanLine(incoming.title, SHOT_TITLE_MAX) : "";
    const note = typeof incoming.note === "string" ? cleanLine(incoming.note, NOTE_MAX) : "";
    if (!shotTitle || !note) return { error: "У каждого кадра нужны название и текст." };
    shots.push({ id: shot.id, title: shotTitle, note });
  }
  return { title, summary, shots };
}

export function cleanPrompt(value: unknown): string | { error: string } {
  if (typeof value !== "string") return { error: "Промпт пустой." };
  const prompt = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (prompt.length < 10) return { error: "Промпт слишком короткий." };
  if (prompt.length > PROMPT_MAX) return { error: `Промпт длиннее ${PROMPT_MAX} символов.` };
  return prompt;
}

export function isTemplateImagePath(value: string): boolean {
  return IMAGE_PATH.test(value);
}

export function isCandidateId(value: string): boolean {
  return /^[a-f0-9]{32}$/.test(value);
}

export function isAvatarId(value: string): boolean {
  return isCandidateId(value);
}

export function paintArt(art: TemplateArt, versions: Record<string, string>): TemplateArt {
  const map = (image: string) => {
    const version = versions[image];
    if (!version || !isTemplateImagePath(image)) return image;
    return `/api/catalog-image?path=${encodeURIComponent(image)}&v=${encodeURIComponent(version)}`;
  };
  return {
    ...art,
    main: { ...art.main, image: map(art.main.image) },
    sideTop: { ...art.sideTop, image: map(art.sideTop.image) },
    sideBottom: { ...art.sideBottom, image: map(art.sideBottom.image) },
    frames: art.frames?.map(map),
  };
}

export function defaultExamplePrompt(template: Template, shot: TemplateShot | undefined): string {
  return [
    "Фотореалистичный кадр 3:4 по этому фото.",
    `Образ: ${template.title}. ${template.summary}`,
    shot ? `Кадр: ${shot.title}. ${shot.note}` : "",
    "Оставь лицо узнаваемым. Без текста, логотипов и лишних людей.",
  ]
    .filter(Boolean)
    .join(" ")
    .slice(0, PROMPT_MAX);
}

export function rollupGenerations(rows: GenerationRow[]): Map<string, LookStat> {
  const jobs = new Map<string, Set<string>>();
  const guestJobs = new Map<string, Set<string>>();
  const users = new Map<string, Set<string>>();
  const stats = new Map<string, LookStat>();

  for (const row of rows) {
    const current = stats.get(row.templateSlug) ?? { jobs: 0, photos: 0, users: 0, guestJobs: 0, guestPhotos: 0 };
    current.photos += 1;
    let jobSet = jobs.get(row.templateSlug);
    if (!jobSet) {
      jobSet = new Set();
      jobs.set(row.templateSlug, jobSet);
    }
    jobSet.add(row.jobId);
    if (row.userId) {
      let userSet = users.get(row.templateSlug);
      if (!userSet) {
        userSet = new Set();
        users.set(row.templateSlug, userSet);
      }
      userSet.add(row.userId);
    } else {
      current.guestPhotos += 1;
      let guestSet = guestJobs.get(row.templateSlug);
      if (!guestSet) {
        guestSet = new Set();
        guestJobs.set(row.templateSlug, guestSet);
      }
      guestSet.add(row.jobId);
    }
    stats.set(row.templateSlug, current);
  }

  for (const [slug, current] of stats) {
    current.jobs = jobs.get(slug)?.size ?? 0;
    current.users = users.get(slug)?.size ?? 0;
    current.guestJobs = guestJobs.get(slug)?.size ?? 0;
  }
  return stats;
}

export function userStats(rows: GenerationRow[]): UserStat[] {
  const grouped = new Map<string, { key: string; label: string; jobs: Set<string>; photos: number }>();
  for (const row of rows) {
    const key = row.userId ?? "guest";
    const label = row.userId ? row.email || "Аккаунт" : "Гости";
    const current = grouped.get(key) ?? { key, label, jobs: new Set<string>(), photos: 0 };
    if (row.email && row.userId) current.label = row.email;
    current.photos += 1;
    current.jobs.add(row.jobId);
    grouped.set(key, current);
  }
  return [...grouped.values()]
    .map((item) => ({ key: item.key, label: item.label, jobs: item.jobs.size, photos: item.photos }))
    .sort((a, b) => b.photos - a.photos || a.label.localeCompare(b.label, "ru"));
}

export function moderatorSameOrigin(request: { headers: { get(name: string): string | null } }): boolean {
  const site = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (site === "same-origin" || site === "none") return true;
  if (site) return false;
  const origin = request.headers.get("origin")?.trim();
  if (!origin || origin === "null") return false;
  try {
    const protocol = new URL(origin).protocol;
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
}
