import Link from "next/link";

import { ArtCanvas } from "@/components/template-artwork";
import { paintArt } from "@/lib/catalog-edit";
import { tokenCost } from "@/lib/pricing";
import { displaySceneAge } from "@/lib/scene-age";
import { artForTemplate } from "@/lib/template-art";
import { audienceLabel, genderLabel, kindLabel, type Template } from "@/lib/templates";
import { formatTokens, PHOTOSHOOT_FROM_PHOTOS, PHOTOSHOOT_FROM_TOKENS } from "@/lib/words";

export function TemplateCard({ template, imageVersions = {} }: { template: Template; imageVersions?: Record<string, string> }) {
  const art = paintArt(artForTemplate(template), imageVersions);
  const cost = tokenCost(template.kind, template.shots.length);
  const title = displaySceneAge(template.title);

  return (
    <Link className="template-tile" href={`/templates/${template.slug}`}>
      <div className="template-tile-media">
        {template.kind === "photoshoot" ? (
          <div className="collage-frame" style={{ borderRadius: 0, aspectRatio: "auto", height: "100%" }}>
            <div className="collage-main">
              <ArtCanvas palette={art.main} id={`card-${template.slug}-m`} label={title} />
            </div>
            <div className="collage-side">
              <div className="collage-thumb">
                <ArtCanvas palette={art.sideTop} id={`card-${template.slug}-t`} compact />
              </div>
              <div className="collage-thumb">
                <ArtCanvas palette={art.sideBottom} id={`card-${template.slug}-b`} compact />
              </div>
            </div>
          </div>
        ) : (
          <ArtCanvas palette={art.main} id={`card-${template.slug}`} label={title} />
        )}
        <div className="collage-badge">
          {template.kind === "photoshoot" ? `${PHOTOSHOOT_FROM_PHOTOS} в наборе` : art.badge ?? "1 фото"}
        </div>
      </div>

      <div className="template-tile-body">
        <div className="template-tile-meta">
          <span>{kindLabel[template.kind]}</span>
          <span>{audienceLabel[template.audience]}</span>
          {template.gender ? <span>{genderLabel[template.gender]}</span> : null}
        </div>
        <h3 className="template-tile-title">{title}</h3>
        <p className="template-tile-summary">{displaySceneAge(template.summary)}</p>
        <div className="template-tile-footer">
          <span>{template.kind === "photoshoot" ? PHOTOSHOOT_FROM_TOKENS : formatTokens(cost)}</span>
          <span className="template-tile-cta">Выбрать →</span>
        </div>
      </div>
    </Link>
  );
}
