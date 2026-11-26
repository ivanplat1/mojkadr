import type { Metadata } from "next";

import { TemplateCard } from "@/components/template-card";
import { filterTemplates } from "@/lib/templates";

export const metadata: Metadata = { title: "Шаблоны" };

type Props = { searchParams: Promise<{ kind?: string; audience?: string }> };

function linkFor(kind: string | undefined, audience: string | undefined): string {
  const params = new URLSearchParams();
  if (kind) params.set("kind", kind);
  if (audience) params.set("audience", audience);
  const query = params.toString();
  return query ? `/templates?${query}` : "/templates";
}

export default async function TemplatesPage({ searchParams }: Props) {
  const filters = await searchParams;
  const kind = filters.kind === "photo" || filters.kind === "photoshoot" ? filters.kind : undefined;
  const audience =
    filters.audience === "self" || filters.audience === "couple" || filters.audience === "family"
      ? filters.audience
      : undefined;
  const list = filterTemplates({ kind, audience });

  const kinds = [
    { id: undefined, label: "Все форматы" },
    { id: "photo", label: "Одно фото" },
    { id: "photoshoot", label: "Фотосессия" },
  ] as const;
  const audiences = [
    { id: undefined, label: "Все сценарии" },
    { id: "self", label: "Для себя" },
    { id: "couple", label: "Парные" },
    { id: "family", label: "Семейные" },
  ] as const;

  return (
    <>
      <header className="page-header">
        <p className="eyebrow">Каталог</p>
        <h1>Готовые образы</h1>
        <p className="lede">
          Сначала личные кадры, затем пара и семья. Мужская линейка, детские сценарии, офис и резюме сознательно
          не заведены.
        </p>
      </header>
      <div className="filter-row">
        {kinds.map((item) => (
          <a key={item.label} className={kind === item.id ? "active" : undefined} href={linkFor(item.id, audience)}>
            {item.label}
          </a>
        ))}
      </div>
      <div className="filter-row">
        {audiences.map((item) => (
          <a
            key={item.label}
            className={audience === item.id ? "active" : undefined}
            href={linkFor(kind, item.id)}
          >
            {item.label}
          </a>
        ))}
      </div>
      {list.length === 0 ? <p>Таких образов пока нет.</p> : null}
      <div className="grid">
        {list.map((template) => (
          <TemplateCard key={template.slug} template={template} />
        ))}
      </div>
    </>
  );
}
