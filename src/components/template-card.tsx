import Link from "next/link";

import { tokenCost } from "@/lib/pricing";
import { audienceLabel, kindLabel, type Template } from "@/lib/templates";
import { formatTokens } from "@/lib/words";

export function TemplateCard({ template }: { template: Template }) {
  return (
    <Link className="card" href={`/templates/${template.slug}`}>
      <div className={`swatch ${template.audience}`} />
      <div className="meta">
        <span>{kindLabel[template.kind]}</span>
        <span>{audienceLabel[template.audience]}</span>
      </div>
      <h3>{template.title}</h3>
      <p>{template.summary}</p>
      <div className="meta">
        <span>{template.kind === "photoshoot" ? `${template.shots.length} фото` : "1 фото"}</span>
        <span>{formatTokens(tokenCost(template.kind))}</span>
      </div>
    </Link>
  );
}
