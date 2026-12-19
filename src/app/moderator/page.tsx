import type { Metadata } from "next";

import { ModeratorBrowser, type ModeratorBrowserItem } from "@/components/moderator-browser";
import { ModeratorLogin } from "@/components/moderator-login";
import { ModeratorLogout } from "@/components/moderator-logout";
import { ModeratorNav } from "@/components/moderator-nav";
import { readAdminPassword } from "@/lib/admin-password";
import { paintArt, rollupGenerations } from "@/lib/catalog-edit";
import { catalogDatabaseReady, readGenerationRows, readImageVersions, readLookActivity } from "@/lib/catalog-store";
import { loadTemplates } from "@/lib/live-catalog";
import { displaySceneAge } from "@/lib/scene-age";
import { emptyLookStat } from "@/lib/moderator-catalog";
import { moderatorSignedIn } from "@/lib/moderator-session";
import { ensureSeedAvatars } from "@/lib/seed-avatars";
import { artForTemplate, templateImageSlots } from "@/lib/template-art";
import { getTemplate } from "@/lib/templates";

export const metadata: Metadata = {
  title: "Модератор",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function ModeratorPage() {
  const signedIn = await moderatorSignedIn();
  if (!signedIn) {
    return (
      <div className="container mod-page">
        <h1 className="page-title">Модератор</h1>
        <p className="page-lede">Закрытая страница: названия, тексты, фото шаблонов и счётчик генераций.</p>
        <ModeratorLogin
          configured={Boolean(readAdminPassword()) && catalogDatabaseReady()}
          notice={
            catalogDatabaseReady()
              ? readAdminPassword()
                ? undefined
                : "Пароль модератора ещё не задан."
              : "База модератора ещё не подключена."
          }
        />
      </div>
    );
  }

  await ensureSeedAvatars();
  const [templates, versions, rows] = await Promise.all([loadTemplates(), readImageVersions(), readGenerationRows()]);
  const stats = rollupGenerations(rows);
  const pathsBySlug = new Map(
    templates.map((template) => [template.slug, templateImageSlots(template.slug, template).map((slot) => slot.path)]),
  );
  const activity = await readLookActivity(pathsBySlug);

  const items: ModeratorBrowserItem[] = templates.map((template, catalogIndex) => {
    const stat = stats.get(template.slug) ?? emptyLookStat();
    const art = paintArt(artForTemplate(template), versions);
    const lookActivity = activity.get(template.slug) ?? { addedAt: null, changedAt: null };
    return {
      slug: template.slug,
      title: displaySceneAge(template.title),
      summary: displaySceneAge(template.summary),
      source: getTemplate(template.slug) ? "catalog" : "moderator",
      kind: template.kind,
      audience: template.audience,
      gender: template.gender,
      trend: Boolean(template.trend),
      shotCount: template.shots.length,
      catalogIndex,
      jobs: stat.jobs,
      users: stat.users,
      photos: stat.photos,
      addedAt: lookActivity.addedAt,
      changedAt: lookActivity.changedAt,
      main: art.main,
      sideTop: art.sideTop,
      sideBottom: art.sideBottom,
    };
  });

  return (
    <div className="container mod-page">
      <div className="mod-head">
        <div>
          <h1 className="page-title">Образы</h1>
          <p className="page-lede">Все образы каталога, включая фотосессии. Счётчик — только с этой версии.</p>
        </div>
        <ModeratorLogout />
      </div>
      <ModeratorNav active="looks" />
      <ModeratorBrowser items={items} />
    </div>
  );
}
