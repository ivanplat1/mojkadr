import type { Metadata } from "next";
import fs from "node:fs";
import path from "node:path";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { ModeratorEditor } from "@/components/moderator-editor";
import { ModeratorLogout } from "@/components/moderator-logout";
import { ModeratorNav } from "@/components/moderator-nav";
import { defaultExamplePrompt, userStats } from "@/lib/catalog-edit";
import { listAvatars, listImageCandidates, readGenerationRows, readImage } from "@/lib/catalog-store";
import { loadTemplate } from "@/lib/live-catalog";
import { moderatorSignedIn } from "@/lib/moderator-session";
import { ensureSeedAvatars } from "@/lib/seed-avatars";
import { templateImageSlots } from "@/lib/template-art";

export const metadata: Metadata = {
  title: "Правка образа",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

function publicExampleSrc(imagePath: string): string {
  if (!imagePath.startsWith("/images/templates/") || imagePath.includes("..")) return "";
  const full = path.join(process.cwd(), "public", imagePath.slice(1));
  const root = path.join(process.cwd(), "public", "images", "templates");
  if (!full.startsWith(root)) return "";
  return fs.existsSync(full) ? imagePath : "";
}

export default async function ModeratorTemplatePage({ params }: Props) {
  if (!(await moderatorSignedIn())) redirect("/moderator");
  const slug = (await params).slug;
  const template = await loadTemplate(slug);
  if (!template) notFound();

  const imageSlots = templateImageSlots(slug, template);
  const slots = await Promise.all(
    imageSlots.map(async (slot) => {
      const [image, candidates] = await Promise.all([readImage(slot.path), listImageCandidates(slot.path)]);
      const shotIndex = imageSlots.findIndex((item) => item.path === slot.path);
      const shot = template.shots[shotIndex] ?? template.shots[0];
      return {
        path: slot.path,
        label: slot.label,
        prompt: image?.prompt || defaultExamplePrompt(template, shot),
        src: image?.bytes
          ? `/api/catalog-image?path=${encodeURIComponent(slot.path)}&v=${encodeURIComponent(image.updatedAt)}`
          : publicExampleSrc(slot.path),
        candidates: candidates.map((item) => ({
          ...item,
          src: `/api/moderator/templates/${encodeURIComponent(slug)}/image?candidate=${encodeURIComponent(item.id)}&v=${encodeURIComponent(item.createdAt)}`,
        })),
      };
    }),
  );
  await ensureSeedAvatars();
  const [people, avatars] = await Promise.all([
    readGenerationRows(slug).then(userStats),
    listAvatars(),
  ]);
  const avatarItems = avatars.map((item) => ({
    ...item,
    src: `/api/moderator/avatars/${encodeURIComponent(item.id)}?v=${encodeURIComponent(item.createdAt)}`,
  }));

  return (
    <div className="container mod-page">
      <div className="mod-head">
        <div>
          <h1 className="page-title">{template.title}</h1>
        </div>
        <div className="mod-head-actions">
          <Link className="btn btn-outline" href="/moderator">
            ← К образам
          </Link>
          <ModeratorLogout />
        </div>
      </div>
      <ModeratorNav active="looks" />
      <ModeratorEditor
        slug={template.slug}
        initialTitle={template.title}
        initialSummary={template.summary}
        initialShots={template.shots}
        kind={template.kind}
        audience={template.audience}
        slots={slots}
        people={people}
        avatars={avatarItems}
      />
    </div>
  );
}
