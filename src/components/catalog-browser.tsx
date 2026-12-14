"use client";

import { useMemo, useState } from "react";

import { TemplateCard } from "@/components/template-card";
import { matchesCatalogQuery } from "@/lib/catalog-search";
import type { Template } from "@/lib/templates";

export function CatalogBrowser({ templates, imageVersions = {} }: { templates: Template[]; imageVersions?: Record<string, string> }) {
  const [query, setQuery] = useState("");
  const visible = useMemo(
    () => templates.filter((template) => matchesCatalogQuery(template, query)),
    [templates, query],
  );
  const searching = query.trim().length > 0;

  return (
    <>
      <form className="catalog-search" role="search" onSubmit={(event) => event.preventDefault()}>
        <label htmlFor="catalog-query">Поиск по карточкам</label>
        <input
          id="catalog-query"
          className="field-input"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Название, описание, сценарий"
          autoComplete="off"
          enterKeyHint="search"
        />
        {searching ? <p className="catalog-search-count">Показано {visible.length}</p> : null}
      </form>

      {visible.length === 0 ? (
        <div className="empty-state">
          <h2>Ничего не нашлось</h2>
          <p>На этой странице нет карточек с таким текстом.</p>
          <button className="btn btn-rose" type="button" onClick={() => setQuery("")}>
            Сбросить поиск
          </button>
        </div>
      ) : (
        <div className="catalog-grid">
          {visible.map((template) => (
            <TemplateCard key={template.slug} template={template} imageVersions={imageVersions} />
          ))}
        </div>
      )}
    </>
  );
}
