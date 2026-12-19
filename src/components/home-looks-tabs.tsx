"use client";

import Link from "next/link";
import { useState } from "react";

import { ArtCanvas } from "@/components/template-artwork";
import { paintPreviewArt } from "@/lib/preview-image";
import { displaySceneAge } from "@/lib/scene-age";
import { artForTemplate } from "@/lib/template-art";
import { audienceLabel, type Audience, type Template } from "@/lib/templates";

type FilterValue = "all" | Audience;

const TABS: { id: FilterValue; label: string }[] = [
  { id: "all", label: "Все образы" },
  { id: "self", label: "Для себя" },
  { id: "couple", label: "Парные" },
  { id: "family", label: "Семейные" },
];

export function HomeLooksTabs({ items, imageVersions = {} }: { items: Template[]; imageVersions?: Record<string, string> }) {
  const [active, setActive] = useState<FilterValue>("all");

  const filtered = active === "all" ? items : items.filter((item) => item.audience === active);

  return (
    <div>
      <div className="tabs-bar" role="tablist" aria-label="Категории одиночных образов">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active === tab.id}
            className="tab-pill"
            onClick={() => setActive(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="photo-grid">
        {filtered.map((template) => {
          const art = paintPreviewArt(artForTemplate(template), imageVersions);
          const title = displaySceneAge(template.title);
          return (
            <Link key={template.slug} href={`/templates/${template.slug}`} className="photo-card">
              <ArtCanvas palette={art.main} id={`tab-${template.slug}`} label={title} />
              <div className="photo-card-top">
                <span className="photo-chip">{audienceLabel[template.audience]}</span>
                <span className="photo-chip">10 токенов</span>
              </div>
              <div className="photo-card-bottom">
                <h3 className="photo-card-title">{title}</h3>
                <p className="photo-card-desc">{displaySceneAge(template.summary)}</p>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
