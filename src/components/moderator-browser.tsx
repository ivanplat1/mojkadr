"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";

import { ModeratorCreateLook } from "@/components/moderator-create-look";
import { ArtCanvas } from "@/components/template-artwork";
import type { LookRecord, LookSource, SimilarLookView } from "@/lib/look-similarity";
import {
  defaultSortDir,
  filterModeratorLooks,
  sortModeratorLooks,
  type ModeratorLookItem,
  type ModeratorSort,
  type ModeratorSortDir,
} from "@/lib/moderator-catalog";
import type { ArtPalette } from "@/lib/template-art";
import { audienceLabel, genderLabel, kindLabel, type Audience, type TemplateKind } from "@/lib/templates";

function SortDirIcon({ direction }: { direction: ModeratorSortDir }) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" aria-hidden="true">
      {direction === "asc" ? (
        <path d="M10 4v12M6.5 7.5 10 4l3.5 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M10 16V4M6.5 12.5 10 16l3.5-3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
      <path d="M12 20h9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path
        d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function formatWhen(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return date.toLocaleString("ru-RU", { day: "numeric", month: "short", year: "numeric" });
}

function LookMedia({
  item,
}: {
  item: ModeratorLookItem & { main: ArtPalette; sideTop: ArtPalette; sideBottom: ArtPalette };
}) {
  if (item.kind === "photoshoot") {
    return (
      <div className="collage-frame mod-tile-collage">
        <div className="collage-main">
          <ArtCanvas palette={item.main} id={`mod-${item.slug}-m`} compact />
        </div>
        <div className="collage-side">
          <div className="collage-thumb">
            <ArtCanvas palette={item.sideTop} id={`mod-${item.slug}-t`} compact />
          </div>
          <div className="collage-thumb">
            <ArtCanvas palette={item.sideBottom} id={`mod-${item.slug}-b`} compact />
          </div>
        </div>
      </div>
    );
  }
  return <ArtCanvas palette={item.main} id={`mod-${item.slug}`} compact />;
}

export type ModeratorBrowserItem = ModeratorLookItem & {
  summary: string;
  source: LookSource;
  main: ArtPalette;
  sideTop: ArtPalette;
  sideBottom: ArtPalette;
};

export function ModeratorBrowser({ items }: { items: ModeratorBrowserItem[] }) {
  const [kind, setKind] = useState<TemplateKind | "">("");
  const [audience, setAudience] = useState<Audience | "">("");
  const [gender, setGender] = useState<"male" | "female" | "">("");
  const [trendOnly, setTrendOnly] = useState(false);
  const [sort, setSort] = useState<ModeratorSort>("catalog");
  const [sortDir, setSortDir] = useState<ModeratorSortDir>(defaultSortDir("catalog"));
  const [matches, setMatches] = useState<SimilarLookView[]>([]);
  const reportMatches = useCallback((next: SimilarLookView[]) => {
    setMatches(next);
  }, []);

  const looks = useMemo<LookRecord[]>(
    () =>
      items.map((item) => ({
        slug: item.slug,
        title: item.title,
        summary: item.summary,
        kind: item.kind,
        audience: item.audience,
        gender: item.gender,
        shotCount: item.shotCount,
        source: item.source,
      })),
    [items],
  );

  const highlighted = useMemo(() => {
    const map = new Map<string, SimilarLookView & { top: boolean }>();
    matches.forEach((match, index) => {
      map.set(match.slug, { ...match, top: index === 0 });
    });
    return map;
  }, [matches]);

  const visible = useMemo(() => {
    const filtered = filterModeratorLooks(items, {
      kind: kind || undefined,
      audience: audience || undefined,
      gender: gender || undefined,
      trend: trendOnly || undefined,
    });
    return sortModeratorLooks(filtered, sort, sortDir) as ModeratorBrowserItem[];
  }, [items, kind, audience, gender, trendOnly, sort, sortDir]);

  const photoCount = items.filter((item) => item.kind === "photo").length;
  const shootCount = items.filter((item) => item.kind === "photoshoot").length;

  return (
    <div className="mod-browser">
      <div className="mod-browser-top">
        <p className="mod-count">
          Всего {items.length}: {photoCount} фото · {shootCount} фотосессий · на экране {visible.length}
        </p>
        <ModeratorCreateLook looks={looks} onMatches={reportMatches} />
      </div>

      <div className="catalog-filters mod-filters">
        <div className="filter-group" role="group" aria-label="Формат">
          {(
            [
              { id: "", label: "Все форматы" },
              { id: "photo", label: "Одно фото" },
              { id: "photoshoot", label: "Фотосессии" },
            ] as const
          ).map((item) => (
            <button
              key={item.label}
              type="button"
              className={`tab-pill${kind === item.id ? " is-active" : ""}`}
              aria-pressed={kind === item.id}
              onClick={() => setKind(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="filter-group" role="group" aria-label="Сценарий">
          <button
            type="button"
            className={`tab-pill${trendOnly ? " is-active" : ""}`}
            aria-pressed={trendOnly}
            onClick={() => setTrendOnly((value) => !value)}
          >
            Тренды
          </button>
          {(
            [
              { id: "", label: "Все сценарии" },
              { id: "self", label: "Для себя" },
              { id: "couple", label: "Парные" },
              { id: "family", label: "Семейные" },
            ] as const
          ).map((item) => (
            <button
              key={item.label}
              type="button"
              className={`tab-pill${audience === item.id ? " is-active" : ""}`}
              aria-pressed={audience === item.id}
              onClick={() => setAudience(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="filter-group" role="group" aria-label="Пол">
          {(
            [
              { id: "", label: "Все" },
              { id: "male", label: "Мужские" },
              { id: "female", label: "Женские" },
            ] as const
          ).map((item) => (
            <button
              key={item.label}
              type="button"
              className={`tab-pill${gender === item.id ? " is-active" : ""}`}
              aria-pressed={gender === item.id}
              onClick={() => setGender(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="mod-sort-bar">
          <label className="mod-sort" htmlFor="mod-sort-select">
            <span>Сортировка</span>
            <span className="mod-sort-wrap">
              <select
                id="mod-sort-select"
                className="mod-sort-select"
                value={sort}
                onChange={(event) => {
                  const next = event.target.value as ModeratorSort;
                  setSort(next);
                  setSortDir(defaultSortDir(next));
                }}
              >
                <option value="catalog">По каталогу</option>
                <option value="jobs">По генерациям</option>
                <option value="users">По пользователям</option>
                <option value="added">По дате добавления</option>
                <option value="changed">По последнему изменению</option>
              </select>
              <svg className="mod-sort-chevron" viewBox="0 0 20 20" width="16" height="16" fill="none" aria-hidden="true">
                <path d="M5.5 7.5 10 12l4.5-4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </label>
          <button
            type="button"
            className="mod-sort-dir"
            aria-label={sortDir === "asc" ? "Сейчас по возрастанию. Переключить на убывание" : "Сейчас по убыванию. Переключить на возрастание"}
            title={sortDir === "asc" ? "По возрастанию" : "По убыванию"}
            onClick={() => setSortDir((current) => (current === "asc" ? "desc" : "asc"))}
          >
            <SortDirIcon direction={sortDir} />
          </button>
        </div>
      </div>

      {visible.length === 0 ? <p className="mod-note">Нет образов по этому фильтру.</p> : null}

      <ul className="mod-grid">
        {visible.map((item) => {
          const popularity = `${item.jobs} ген. · ${item.users} чел · ${item.photos} фото`;
          const kindText = item.kind === "photoshoot" ? `${kindLabel.photoshoot} · ${item.shotCount} кадр.` : kindLabel.photo;
          const flag = highlighted.get(item.slug);
          const tileClass = [
            "mod-tile",
            flag?.exactTitle ? "is-duplicate" : "",
            flag && !flag.exactTitle ? "is-similar" : "",
            flag?.top ? "is-top" : "",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <li key={item.slug} id={`mod-look-${item.slug}`} className={tileClass}>
              <Link className="mod-tile-media" href={`/moderator/${item.slug}`} aria-label={`Открыть «${item.title}»`}>
                <LookMedia item={item} />
                <span className={`mod-tile-badge${item.kind === "photoshoot" ? " is-shoot" : ""}`}>{kindText}</span>
                {flag ? (
                  <span className={`mod-tile-flag${flag.exactTitle ? " is-duplicate" : ""}`}>
                    {flag.exactTitle ? "То же название" : `Похож на ${flag.percent}%`}
                  </span>
                ) : null}
              </Link>
              <div className="mod-tile-foot">
                <div className="mod-tile-copy">
                  <h2>{item.title}</h2>
                  <p title={popularity}>{popularity}</p>
                  <p className="mod-tile-meta">
                    {audienceLabel[item.audience]}
                    {item.gender ? ` · ${genderLabel[item.gender]}` : ""}
                    {" · "}
                    <span className={item.trend ? "mod-tile-trend is-on" : "mod-tile-trend"}>{item.trend ? "Тренд" : "Не тренд"}</span>
                  </p>
                  <p className="mod-tile-dates" title={`Добавлен: ${formatWhen(item.addedAt)}; изменён: ${formatWhen(item.changedAt)}`}>
                    доб. {formatWhen(item.addedAt)} · изм. {formatWhen(item.changedAt)}
                  </p>
                </div>
                <Link className="mod-tile-edit" href={`/moderator/${item.slug}`} aria-label={`Править «${item.title}»`}>
                  <PencilIcon />
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
