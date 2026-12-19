export const WISH_MAX = 120;
export const AGE_MIN = 18;
export const AGE_MAX = 100;

export const WISH_EXAMPLES = ["Убрать морщины", "Мягкая улыбка", "Без очков", "Волосы распущены", "Спокойный взгляд"] as const;

export type FrameRefinement = {
  age?: number;
  smooth: boolean;
  wish?: string;
};

export function parseRefinement(ageRaw: string, smooth: boolean, wishRaw: string): FrameRefinement | { error: string } {
  const age = parseAge(ageRaw);
  if (age === null) return { error: `Укажите возраст от ${AGE_MIN} до ${AGE_MAX} лет или оставьте поле пустым.` };
  const wish = cleanWish(wishRaw);
  if (wish === null) return { error: `Пожелание не длиннее ${WISH_MAX} символов.` };
  const smoothSkin = smooth || Boolean(wish && /морщин/i.test(wish));
  return { ...(age !== undefined ? { age } : {}), smooth: smoothSkin, ...(wish ? { wish } : {}) };
}

export function refinementForJob(refine: FrameRefinement): FrameRefinement | undefined {
  if (refine.age === undefined && !refine.smooth && !refine.wish) return undefined;
  return refine;
}

/** Drop a visitor age so couple and family generation keep the ages on the photos. */
export function withoutVisitorAge(refine: FrameRefinement): FrameRefinement {
  if (refine.age === undefined) return refine;
  return { smooth: refine.smooth, ...(refine.wish ? { wish: refine.wish } : {}) };
}

export function refinementClause(refine: FrameRefinement | undefined): string | null {
  if (!refine) return null;
  const parts: string[] = [];
  if (refine.age !== undefined && refine.age >= AGE_MIN && refine.age <= AGE_MAX) {
    parts.push(
      `Взрослых изобрази в возрасте ${refine.age} лет, сохранив узнаваемость лица. Детей на исходном фото не меняй и не изображай человека моложе ${AGE_MIN}.`,
    );
  }
  if (refine.smooth) {
    parts.push("Убери заметные морщины: кожа ровнее, черты лица те же.");
  }
  if (refine.wish) {
    const wish = refine.wish.replace(/\s+/g, " ").trim().slice(0, WISH_MAX);
    if (wish) {
      parts.push(
        `Выполни пожелание: «${wish}». Причёску, украшения и одежду меняй по этому тексту. Лицо оставь узнаваемым. Не добавляй людей и текст.`,
      );
    }
  }
  return parts.length > 0 ? parts.join(" ") : null;
}

/** Digits stay in the age box. A pasted sentence such as "20 лет, волосы в пучок" keeps the words. */
export function splitAgeInput(raw: string): { age: string; extra: string } {
  const age = raw.replace(/\D/g, "").slice(0, 3);
  const extra = raw
    .replace(/\d+/g, " ")
    .replace(/(^|[\s,])(?:лет|года|год)(?=$|[\s,])/gi, " ")
    .replace(/[^\p{L}\s,.-]/gu, " ")
    .replace(/\s+/g, " ")
    .replace(/\s+,/g, ",")
    .replace(/^[,\s.-]+|[,\s.-]+$/g, "")
    .trim();
  return { age, extra: extra.length >= 3 ? extra : "" };
}

function parseAge(raw: string): number | undefined | null {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (!/^\d{1,3}$/.test(trimmed)) return null;
  const age = Number(trimmed);
  if (age < AGE_MIN || age > AGE_MAX) return null;
  return age;
}

function cleanWish(raw: string): string | null {
  const cleaned = raw.replace(/[\u0000-\u001F]/g, " ").replace(/\s+/g, " ").trim();
  if (cleaned.length > WISH_MAX) return null;
  return cleaned;
}
