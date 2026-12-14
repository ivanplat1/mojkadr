import "server-only";

import { mergeTemplate } from "./catalog-edit";
import { listCustomTemplates, readCustomTemplate, readTextOverrides } from "./catalog-store";
import { getTemplate, templates, type Template } from "./templates";

export async function loadTemplates(): Promise<Template[]> {
  const [overrides, customs] = await Promise.all([readTextOverrides(), listCustomTemplates()]);
  const builtIn = templates.map((template) => mergeTemplate(template, overrides.get(template.slug)));
  const builtInSlugs = new Set(builtIn.map((item) => item.slug));
  const extra = customs
    .filter((template) => !builtInSlugs.has(template.slug))
    .map((template) => mergeTemplate(template, overrides.get(template.slug)));
  return [...builtIn, ...extra];
}

export async function loadTemplate(slug: string): Promise<Template | undefined> {
  const overrides = await readTextOverrides();
  const base = getTemplate(slug) ?? (await readCustomTemplate(slug)) ?? undefined;
  if (!base) return undefined;
  return mergeTemplate(base, overrides.get(slug));
}
