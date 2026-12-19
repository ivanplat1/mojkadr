import { tokenCost } from "@/lib/pricing";
import { artForTemplate } from "@/lib/template-art";
import { audienceLabel, genderLabel, kindLabel, themeLabel, themeOf, type Template } from "@/lib/templates";
import { formatTokens } from "@/lib/words";

/** Text a visitor can read on a catalog card, without the shared «Выбрать» button. */
export function catalogCardText(template: Template): string {
  const art = artForTemplate(template);
  const badge =
    template.kind === "photoshoot" ? `${template.shots.length} фото в наборе` : (art.badge ?? "1 фото");
  return [
    template.title,
    template.summary,
    kindLabel[template.kind],
    audienceLabel[template.audience],
    template.gender ? genderLabel[template.gender] : "",
    formatTokens(tokenCost(template.kind, template.shots.length)),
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
