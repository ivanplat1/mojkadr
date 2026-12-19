import { displaySceneAge } from "@/lib/scene-age";
import { tokenCost } from "@/lib/pricing";
import { artForTemplate } from "@/lib/template-art";
import { audienceLabel, genderLabel, kindLabel, themeLabel, themeOf, type Template } from "@/lib/templates";
import { formatTokens, PHOTOSHOOT_FROM_PHOTOS, PHOTOSHOOT_FROM_TOKENS } from "@/lib/words";

/** Text a visitor can read on a catalog card, without the shared «Выбрать» button. */
export function catalogCardText(template: Template): string {
  const art = artForTemplate(template);
  const badge =
    template.kind === "photoshoot" ? `${PHOTOSHOOT_FROM_PHOTOS} в наборе` : (art.badge ?? "1 фото");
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
