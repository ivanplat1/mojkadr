export const WISH_MAX = 120;

export const WISH_EXAMPLES = ["Мягкая улыбка", "Без очков", "Волосы распущены", "Спокойный взгляд"] as const;

export type RefineAge = "same" | "younger" | "older";

export type FrameRefinement = {
  age: RefineAge;
  smooth: boolean;
  wish?: string;
};

export function parseRefinement(ageRaw: string, smooth: boolean, wishRaw: string): FrameRefinement | { error: string } {
  const age = ageRaw === "" || ageRaw === "same" ? "same" : ageRaw === "younger" || ageRaw === "older" ? ageRaw : null;
  if (!age) return { error: "Выберите возраст: как на фото, чуть моложе или чуть старше." };
  const wish = cleanWish(wishRaw);
  if (wish === null) return { error: `Пожелание не длиннее ${WISH_MAX} символов.` };
  return { age, smooth, ...(wish ? { wish } : {}) };
}

export function refinementForJob(refine: FrameRefinement): FrameRefinement | undefined {
  if (refine.age === "same" && !refine.smooth && !refine.wish) return undefined;
  return refine;
}

export function refinementClause(refine: FrameRefinement | undefined): string | null {
  if (!refine) return null;
  const parts: string[] = [];
  if (refine.age === "younger") {
    parts.push("Взрослых изобрази чуть моложе, сохранив узнаваемость лица. Детей не меняй и не изображай ребёнка.");
  } else if (refine.age === "older") {
    parts.push("Взрослых изобрази чуть старше, сохранив узнаваемость лица. Детей не меняй.");
  }
  if (refine.smooth) {
    parts.push("Убери заметные морщины: кожа ровнее, черты лица те же.");
  }
  if (refine.wish) {
    const wish = refine.wish.replace(/\s+/g, " ").trim().slice(0, WISH_MAX);
    if (wish) {
      parts.push(`Пожелание к кадру, не меняя человека: «${wish}». Не добавляй людей, текст и не подменяй лицо.`);
    }
  }
  return parts.length > 0 ? parts.join(" ") : null;
}

function cleanWish(raw: string): string | null {
  const cleaned = raw.replace(/[\u0000-\u001F]/g, " ").replace(/\s+/g, " ").trim();
  if (cleaned.length > WISH_MAX) return null;
  return cleaned;
}
