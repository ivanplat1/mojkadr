import "server-only";

import { mergeTemplate } from "./catalog-edit";
import { readTextOverrides } from "./catalog-store";
import { getTemplate, templates, type Template } from "./templates";

export async function loadTemplates(): Promise<Template[]> {
  const overrides = await readTextOverrides();
  return templates.map((template) => mergeTemplate(template, overrides.get(template.slug)));
}

export async function loadTemplate(slug: string): Promise<Template | undefined> {
  const base = getTemplate(slug);
  if (!base) return undefined;
  const overrides = await readTextOverrides();
  return mergeTemplate(base, overrides.get(slug));
}
