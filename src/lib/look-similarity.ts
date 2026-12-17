import { PHOTOSHOOT_SHOTS_MAX, PHOTOSHOOT_SHOTS_MIN } from "./policy";
import type { Audience, Gender, TemplateKind } from "./templates";

/**
 * Warn when a new look is more than 60% like one already in the catalog.
 * Title and summary carry the score. Format, audience, gender, and frame
 * count can add at most 28 points together, so the same default portrait
 * settings do not warn on their own.
 */
export const SIMILAR_LOOK_PERCENT = 60;

const TITLE_WEIGHT = 0.45;
const SUMMARY_WEIGHT = 0.27;
const FIELD_WEIGHT = 0.07;

export type LookSource = "catalog" | "moderator";

export type LookFingerprint = {
  title: string;
  summary: string;
  kind: TemplateKind;
  audience: Audience;
  gender?: Gender;
  shotCount: number;
};

export type LookRecord = LookFingerprint & {
  slug: string;
  source: LookSource;
};

export type SimilarLookView = LookRecord & {
  percent: number;
  exactTitle: boolean;
};

const STOP_WORDS = new Set(["для", "это", "как", "или", "при", "без", "над", "под", "про"]);

export function normalizeLookText(value: string): string {
  return value
    .toLocaleLowerCase("ru")
    .replaceAll("ё", "е")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function titlesMatch(a: string, b: string): boolean {
  const left = normalizeLookText(a);
  const right = normalizeLookText(b);
  return left.length > 0 && left === right;
}

function bigramDice(left: string, right: string): number {
  const a = left.replaceAll(" ", "");
  const b = right.replaceAll(" ", "");
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  if (a === b) return 1;
  const grams = (text: string) => {
    if (text.length === 1) return [text];
    const list: string[] = [];
    for (let index = 0; index < text.length - 1; index += 1) list.push(text.slice(index, index + 2));
    return list;
  };
  const leftGrams = grams(a);
  const rightGrams = grams(b);
  const counts = new Map<string, number>();
  for (const gram of leftGrams) counts.set(gram, (counts.get(gram) ?? 0) + 1);
  let overlap = 0;
  for (const gram of rightGrams) {
    const count = counts.get(gram) ?? 0;
    if (count > 0) {
      overlap += 1;
      counts.set(gram, count - 1);
    }
  }
  return (2 * overlap) / (leftGrams.length + rightGrams.length);
}

function wordOverlap(left: string, right: string): number {
  const words = (text: string) => new Set(text.split(" ").filter((word) => word.length >= 3 && !STOP_WORDS.has(word)));
  const a = words(left);
  const b = words(right);
  if (a.size === 0 && b.size === 0) return 1;
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const word of a) if (b.has(word)) shared += 1;
  return shared / (a.size + b.size - shared);
}

function textSimilarity(a: string, b: string): number {
  const left = normalizeLookText(a);
  const right = normalizeLookText(b);
  if (!left && !right) return 1;
  if (!left || !right) return 0;
  if (left === right) return 1;
  let score = 0.65 * bigramDice(left, right) + 0.35 * wordOverlap(left, right);
  const shorter = left.length <= right.length ? left : right;
  const longer = left.length <= right.length ? right : left;
  if (shorter.length >= 10 && longer.includes(shorter)) {
    score = Math.max(score, shorter.length / longer.length, 0.86);
  }
  return Math.min(1, score);
}

function genderKey(look: LookFingerprint): Gender | "" {
  if (look.audience !== "self") return "";
  return look.gender === "male" || look.gender === "female" ? look.gender : "";
}

function shotSimilarity(a: number, b: number): number {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  const diff = Math.abs(Math.floor(a) - Math.floor(b));
  if (diff === 0) return 1;
  return Math.max(0, 1 - diff / 4);
}

export function createLookFingerprint(input: {
  title: string;
  summary: string;
  kind: TemplateKind;
  audience: Audience;
  gender?: Gender | "" | null;
  shotCount: number;
}): LookFingerprint {
  const raw = Number.isFinite(input.shotCount) ? Math.floor(input.shotCount) : 1;
  const gender = input.gender === "male" || input.gender === "female" ? input.gender : undefined;
  return {
    title: input.title,
    summary: input.summary,
    kind: input.kind,
    audience: input.audience,
    gender: input.audience === "self" ? gender : undefined,
    shotCount: input.kind === "photo" ? 1 : Math.min(PHOTOSHOOT_SHOTS_MAX, Math.max(PHOTOSHOOT_SHOTS_MIN, raw)),
  };
}

export function toLookRecord(
  template: {
    slug: string;
    title: string;
    summary: string;
    kind: TemplateKind;
    audience: Audience;
    gender?: Gender;
    shots: { length: number };
  },
  source: LookSource,
): LookRecord {
  return {
    ...createLookFingerprint({
      title: template.title,
      summary: template.summary,
      kind: template.kind,
      audience: template.audience,
      gender: template.gender,
      shotCount: template.shots.length,
    }),
    slug: template.slug,
    source,
  };
}

export function lookSimilarity(draft: LookFingerprint, existing: LookFingerprint): number {
  const title = textSimilarity(draft.title, existing.title);
  const summary = textSimilarity(draft.summary, existing.summary);
  const kind = draft.kind === existing.kind ? 1 : 0;
  const audience = draft.audience === existing.audience ? 1 : 0;
  const gender = genderKey(draft) === genderKey(existing) ? 1 : 0;
  const shots = shotSimilarity(draft.shotCount, existing.shotCount);
  return TITLE_WEIGHT * title + SUMMARY_WEIGHT * summary + FIELD_WEIGHT * (kind + audience + gender + shots);
}

export function similarityPercent(score: number): number {
  if (!Number.isFinite(score)) return 0;
  return Math.round(Math.min(1, Math.max(0, score)) * 100);
}

function isThinDraft(draft: LookFingerprint): boolean {
  return normalizeLookText(draft.title).length < 3 && normalizeLookText(draft.summary).length < 12;
}

export function findSimilarLooks<T extends LookRecord>(
  draft: LookFingerprint,
  existing: readonly T[],
  options?: { requireSubstance?: boolean },
): Array<T & SimilarLookView> {
  const thin = options?.requireSubstance === true && isThinDraft(draft);
  const matches: Array<T & SimilarLookView> = [];
  for (const item of existing) {
    const exactTitle = titlesMatch(draft.title, item.title);
    if (thin && !exactTitle) continue;
    const score = lookSimilarity(draft, item);
    const percent = similarityPercent(score);
    if (!exactTitle && percent <= SIMILAR_LOOK_PERCENT) continue;
    matches.push({ ...item, percent, exactTitle });
  }
  matches.sort(
    (a, b) => Number(b.exactTitle) - Number(a.exactTitle) || b.percent - a.percent || a.title.localeCompare(b.title, "ru"),
  );
  return matches;
}

export function decideLookCreate<T extends LookRecord>(
  draft: LookFingerprint,
  existing: readonly T[],
  confirmSimilar: boolean,
): { ok: true } | { ok: false; code: "duplicate_title" | "similar"; matches: Array<T & SimilarLookView> } {
  const matches = findSimilarLooks(draft, existing);
  const duplicates = matches.filter((item) => item.exactTitle);
  if (duplicates.length > 0) return { ok: false, code: "duplicate_title", matches: duplicates };
  const similar = matches.filter((item) => item.percent > SIMILAR_LOOK_PERCENT);
  if (similar.length > 0 && !confirmSimilar) return { ok: false, code: "similar", matches: similar };
  return { ok: true };
}

export function duplicateTitleMessage(title: string): string {
  return `Образ «${title}» уже есть. Сохранить с тем же названием нельзя.`;
}

export function similarLookMessage(title: string, percent: number): string {
  return `Похожий образ уже есть: «${title}» (${percent}%). Подтвердите, что это другой образ.`;
}
