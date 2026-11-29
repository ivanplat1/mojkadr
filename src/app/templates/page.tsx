import type { Metadata } from "next";
import Link from "next/link";

import { TemplateCard } from "@/components/template-card";
import { filterTemplates } from "@/lib/templates";

export const metadata: Metadata = {
  title: "Каталог образов",
  description: "Готовые образы для одиночных ИИ-фото и фотосессий из 6 кадров: для себя, парные и семейные.",
};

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
    { id: "photo", label: "Одно фото (10 токенов)" },
    { id: "photoshoot", label: "Фотосессия 6 кадров (60 токенов)" },
  ] as const;

  const audiences = [
    { id: undefined, label: "Все сценарии" },
    { id: "self", label: "Для себя" },
    { id: "couple", label: "Парные" },
    { id: "family", label: "Семейные" },
  ] as const;

  return (
    <div className="container">
      <header className="page-hero">
        <nav className="breadcrumbs" aria-label="Хлебные крошки">
          <Link href="/">Главная</Link>
          <span>/</span>
          <span>Образы</span>
        </nav>
        <p className="page-eyebrow">Каталог · {list.length} образов</p>
        <h1 className="page-title">Готовые образы и фотосессии</h1>
        <p className="page-lede">
          Выберите один кадр для ленты или серию из шести снимков одного образа. Сначала личные портреты, затем парные
          и семейные сценарии.
        </p>
      </header>

      <div className="catalog-filters">
        <div className="filter-group" role="group" aria-label="Фильтр по формату">
          {kinds.map((item) => (
            <Link
              key={item.label}
              className={`tab-pill${kind === item.id ? " is-active" : ""}`}
              href={linkFor(item.id, audience)}
            >
              {item.label}
            </Link>
          ))}
        </div>

        <div className="filter-group" role="group" aria-label="Фильтр по сценарию">
          {audiences.map((item) => (
            <Link
              key={item.label}
              className={`tab-pill${audience === item.id ? " is-active" : ""}`}
              href={linkFor(kind, item.id)}
            >
              {item.label}
            </Link>
          ))}
        </div>
      </div>

      {list.length === 0 ? (
        <div className="empty-state">
          <h2>Таких образов пока нет</h2>
          <p>Попробуйте сбросить фильтры и посмотреть весь каталог.</p>
          <Link className="btn btn-rose" href="/templates">
            Показать все образы
          </Link>
        </div>
      ) : (
        <div className="catalog-grid">
          {list.map((template) => (
            <TemplateCard key={template.slug} template={template} />
          ))}
        </div>
      )}
    </div>
  );
}
