import { displaySceneAge } from "@/lib/scene-age";
import { tokenCost } from "@/lib/pricing";
import { artForTemplate } from "@/lib/template-art";
import { audienceLabel, genderLabel, kindLabel, themeLabel, themeOf, type Template } from "@/lib/templates";
import {
  formatTokens,
  PHOTO_RESULT_BADGE,
  PHOTOSHOOT_FROM_PHOTOS,
  PHOTOSHOOT_FROM_TOKENS,
} from "@/lib/words";

/** Result photo count on a catalog card. Family upload limits are not the result count. */
export function catalogResultBadge(template: Template, artBadge?: string): string {
  if (template.kind === "photoshoot") return `${PHOTOSHOOT_FROM_PHOTOS} в наборе`;
  if (template.audience === "family") return PHOTO_RESULT_BADGE;
  return artBadge ?? PHOTO_RESULT_BADGE;
}

/** Overlay on the look preview. Photoshoots stay a series; a family photo is one frame. */
export function lookPreviewBadge(template: Template): string | undefined {
  if (template.kind === "photoshoot") return "от 3 фото в одном образе";
  if (template.kind === "photo" && template.audience === "family") return PHOTO_RESULT_BADGE;
  return undefined;
}

/** Text a visitor can read on a catalog card, without the shared «Выбрать» button. */
export function catalogCardText(template: Template): string {
  const art = artForTemplate(template);
  const badge = catalogResultBadge(template, art.badge);
  return [
    displaySceneAge(template.title),
    displaySceneAge(template.summary),
    kindLabel[template.kind],
    audienceLabel[template.audience],
    template.gender ? genderLabel[template.gender] : "",
    template.kind === "photoshoot" ? PHOTOSHOOT_FROM_TOKENS : formatTokens(tokenCost(template.kind, template.shots.length)),
    badge,
    template.trend ? "Тренд" : "",
    themeLabel[themeOf(template)],
  ].join(" ");
}

function normalize(value: string): string {
  return value.toLocaleLowerCase("ru").replaceAll("ё", "е").replace(/\s+/g, " ").trim();
}

export function matchesCatalogQuery(template: Template, query: string): boolean {
  const words = normalize(query).split(" ").filter(Boolean);
  if (words.length === 0) return true;
  const haystack = normalize(catalogCardText(template));
  return words.every((word) => haystack.includes(word));
}
