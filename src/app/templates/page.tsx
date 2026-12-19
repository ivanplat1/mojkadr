import type { Metadata } from "next";
import Link from "next/link";

import { CatalogBrowser } from "@/components/catalog-browser";
import { readImageVersions } from "@/lib/catalog-store";
import { loadPublicTemplates } from "@/lib/live-catalog";
import { visitorTemplate } from "@/lib/scene-age";
import { isTheme, selectTemplates, THEMES, themeLabel, type Theme } from "@/lib/templates";

export const metadata: Metadata = {
  title: "Каталог образов",
  description: "Готовые образы для одиночных ИИ-фото и фотосессий от 3 фото: для себя, парные и семейные.",
};

type Props = { searchParams: Promise<{ kind?: string; audience?: string; gender?: string; trend?: string; theme?: string }> };

function linkFor(
  kind: string | undefined,
  audience: string | undefined,
  trend = false,
  gender?: string,
  theme?: Theme,
): string {
  const params = new URLSearchParams();
  if (kind) params.set("kind", kind);
  if (audience) params.set("audience", audience);
  if (gender) params.set("gender", gender);
  if (trend) params.set("trend", "1");
  if (theme) params.set("theme", theme);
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
  const gender = filters.gender === "male" || filters.gender === "female" ? filters.gender : undefined;
  const trend = filters.trend === "1";
  const theme = isTheme(filters.theme) ? filters.theme : undefined;
  const list = selectTemplates(await loadPublicTemplates(), { kind, audience, gender, trend, theme }).map((template) =>
    visitorTemplate(template),
  );
  const imageVersions = await readImageVersions();

  const kinds = [
    { id: undefined, label: "Все форматы" },
    { id: "photo", label: "Одно фото" },
    { id: "photoshoot", label: "Фотосессия от 3 фото" },
  ] as const;

  const audiences = [
    { id: undefined, label: "Все сценарии" },
    { id: "self", label: "Для себя" },
    { id: "couple", label: "Парные" },
    { id: "family", label: "Семейные" },
  ] as const;

  const genders = [
    { id: undefined, label: "Все" },
    { id: "male", label: "Мужские" },
    { id: "female", label: "Женские" },
  ] as const;

  return (
    <div className="container catalog-page">
      <header className="page-hero">
        <nav className="breadcrumbs" aria-label="Хлебные крошки">
          <Link href="/">Главная</Link>
          <span>/</span>
          <span>Образы</span>
        </nav>
        <p className="page-eyebrow">Каталог · {list.length} образов</p>
        <h1 className="page-title">Готовые образы и фотосессии</h1>
        <p className="page-lede">
          Выберите один кадр для ленты или серию от 3 фото одного образа. Сначала личные портреты, затем парные
          и семейные сценарии.
        </p>
      </header>

      <div className="catalog-filters">
        <div className="filter-group" role="group" aria-label="Фильтр по формату">
          <p className="filter-group-label">Формат</p>
          <div className="filter-group-chips">
            {kinds.map((item) => (
              <Link
                key={item.label}
                className={`tab-pill${kind === item.id ? " is-active" : ""}`}
                href={linkFor(item.id, audience, trend, gender, theme)}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="filter-group" role="group" aria-label="Фильтр по сценарию">
          <p className="filter-group-label">Сценарий</p>
          <div className="filter-group-chips">
            <Link
              className={`tab-pill${trend ? " is-active" : ""}`}
              href={linkFor(kind, audience, !trend, gender, theme)}
              aria-pressed={trend}
            >
              Тренды
            </Link>
            {audiences.map((item) => (
              <Link
                key={item.label}
                className={`tab-pill${audience === item.id ? " is-active" : ""}`}
                href={linkFor(kind, item.id, trend, gender, theme)}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="filter-group" role="group" aria-label="Фильтр по полу">
          <p className="filter-group-label">Пол</p>
          <div className="filter-group-chips">
            {genders.map((item) => (
              <Link
                key={item.label}
                className={`tab-pill${gender === item.id ? " is-active" : ""}`}
                href={linkFor(kind, audience, trend, item.id, theme)}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="filter-group" role="group" aria-label="Фильтр по тематике">
          <p className="filter-group-label">Тематика</p>
          <div className="filter-group-chips">
            <Link
              className={`tab-pill${theme === undefined ? " is-active" : ""}`}
              href={linkFor(kind, audience, trend, gender)}
            >
              Все темы
            </Link>
            {THEMES.map((id) => (
              <Link
                key={id}
                className={`tab-pill${theme === id ? " is-active" : ""}`}
                href={linkFor(kind, audience, trend, gender, id)}
              >
                {themeLabel[id]}
              </Link>
            ))}
          </div>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="empty-state">
          <h2>Таких образов пока нет</h2>
          <p>
            {theme
              ? `По теме «${themeLabel[theme]}» и выбранным фильтрам образов нет. Сбросьте фильтры и посмотрите весь каталог.`
              : "По выбранным фильтрам образов нет. Сбросьте фильтры и посмотрите весь каталог."}
          </p>
          <Link className="btn btn-rose" href="/templates">
            Показать все образы
          </Link>
        </div>
      ) : (
        <CatalogBrowser templates={list} imageVersions={imageVersions} />
      )}
    </div>
  );
}
