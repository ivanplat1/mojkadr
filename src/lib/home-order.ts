import type { Template } from "./templates";

/**
 * Homepage trend carousel order. Newly added looks lead, mixed with later
 * catalog faces. Older winter trends stay in the list, after the new ones.
 */
export const HOME_TREND_SLUGS = [
  "novogodnyaya-shalost",
  "potseluy-snezhinkam",
  "nezhnyy-zimniy-portret",
  "novogodniy-minimalizm",
  "sleduy-za-mnoy-v-zimnyuyu-skazku",
  "mandarinovoe-nastroenie",
  "zimnyaya-nezhnost-u-elki",
  "beloe-rozhdestvenskoe-utro",
  "igristoe-u-novogodney-elki",
  "novogodniy-vecher-u-elki",
  "den-rozhdeniya-birthday-in-black",
  "mokrye-volosy-studiynyy-byuti-portret",
  "retro-nuar",
  "vsya-semya-v-sbore",
  "neonovoe-nastroenie",
  "den-rozhdeniya-v-chernom",
  "v-obyatiyah",
  "semya-v-ochkah",
  "posle-dusha",
  "lyuks-poezdka",
  "retro-glamur",
  "semeynoe-rozhdestvo-u-elki",
  "sinee-hudi",
  "cherno-belaya-blizost",
  "hello-age",
  "bubblegum",
  "volshebstvo-novogodney-elki",
  "uyutnyy-zimniy-portret",
  "zimnie-obyatiya",
  "novogodnie-obyatiya-u-elki",
  "u-kamina",
  "zimniy-podarok",
  "krasnyy-sviter",
  "teplyy-vecher",
  "rozhdestvenskaya-yarmarka",
  "semya-v-lesu",
  "serebryanyy-vecher",
  "pod-pledom",
  "zolotye-payetki",
  "serebryanyy-blesk",
  "zimnyaya-skazka-v-zasnezhennom-lesu",
  "snezhnoe-serdechko",
] as const;

export function homeTrendLooks(templates: Template[]): Template[] {
  const bySlug = new Map(templates.map((item) => [item.slug, item]));
  const seen = new Set<string>();
  const ordered: Template[] = [];
  for (const slug of HOME_TREND_SLUGS) {
    const item = bySlug.get(slug);
    if (!item?.trend) continue;
    ordered.push(item);
    seen.add(slug);
  }
  for (const item of templates) {
    if (item.trend && !seen.has(item.slug)) ordered.push(item);
  }
  return ordered;
}

/**
 * Put newer catalog looks toward the front, then mix in older ones so the
 * first homepage photos are not only the earliest looks.
 */
export function mixNewerLooksFirst(items: Template[], catalogSlugs: string[]): Template[] {
  const rank = new Map(catalogSlugs.map((slug, index) => [slug, index]));
  const ranked = items.map((item, index) => ({
    item,
    recency: rank.has(item.slug) ? (rank.get(item.slug) as number) : catalogSlugs.length + index,
  }));
  ranked.sort((left, right) => right.recency - left.recency || left.item.slug.localeCompare(right.item.slug));
  const newestFirst = ranked.map((entry) => entry.item);
  if (newestFirst.length < 3) return newestFirst;

  const split = Math.ceil(newestFirst.length / 2);
  const newer = newestFirst.slice(0, split);
  const older = newestFirst.slice(split);
  const mixed: Template[] = [];
  let newerIndex = 0;
  let olderIndex = 0;
  while (newerIndex < newer.length || olderIndex < older.length) {
    if (newerIndex < newer.length) mixed.push(newer[newerIndex++]);
    if (newerIndex < newer.length) mixed.push(newer[newerIndex++]);
    if (olderIndex < older.length) mixed.push(older[olderIndex++]);
  }
  return mixed;
}
