import "server-only";

import { mergeTemplate } from "./catalog-edit";
import { listCustomTemplates, readCustomTemplate, readTextOverrides } from "./catalog-store";
import { artForTemplate } from "./template-art";
import { getTemplate, publicTemplates, templates, themeFromMotif, type Template } from "./templates";

function withTheme(template: Template): Template {
  if (template.theme) return template;
  return { ...template, theme: themeFromMotif(artForTemplate(template).main.motif, template.audience) };
}

export async function loadTemplates(): Promise<Template[]> {
  const [overrides, customs] = await Promise.all([readTextOverrides(), listCustomTemplates()]);
  const builtIn = templates.map((template) => withTheme(mergeTemplate(template, overrides.get(template.slug))));
  const builtInSlugs = new Set(builtIn.map((item) => item.slug));
  const extra = customs
    .filter((template) => !builtInSlugs.has(template.slug))
    .map((template) => withTheme(mergeTemplate(template, overrides.get(template.slug))));
  return [...builtIn, ...extra];
}

/** Visitor catalog: hidden looks stay loadable by slug for the moderator and old jobs. */
export async function loadPublicTemplates(): Promise<Template[]> {
  return publicTemplates(await loadTemplates());
}

export async function loadTemplate(slug: string): Promise<Template | undefined> {
  const overrides = await readTextOverrides();
  const base = getTemplate(slug) ?? (await readCustomTemplate(slug)) ?? undefined;
  if (!base) return undefined;
  return withTheme(mergeTemplate(base, overrides.get(slug)));
}
