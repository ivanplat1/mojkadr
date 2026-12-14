import type { Metadata } from "next";
import Link from "next/link";

import { ModeratorLogin } from "@/components/moderator-login";
import { ModeratorLogout } from "@/components/moderator-logout";
import { ArtCanvas } from "@/components/template-artwork";
import { readAdminPassword } from "@/lib/admin-password";
import { paintArt, rollupGenerations, type LookStat } from "@/lib/catalog-edit";
import { catalogDatabaseReady, readGenerationRows, readImageVersions } from "@/lib/catalog-store";
import { loadTemplates } from "@/lib/live-catalog";
import { moderatorSignedIn } from "@/lib/moderator-session";
import { getTemplateArt } from "@/lib/template-art";

export const metadata: Metadata = {
  title: "Модератор",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

const emptyStat: LookStat = { jobs: 0, photos: 0, users: 0, guestJobs: 0, guestPhotos: 0 };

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

  const [templates, versions, rows] = await Promise.all([loadTemplates(), readImageVersions(), readGenerationRows()]);
  const stats = rollupGenerations(rows);

  return (
    <div className="container mod-page">
      <div className="mod-head">
        <div>
          <h1 className="page-title">Образы</h1>
          <p className="page-lede">Счётчик считает готовые кадры с этой версии. Более ранние генерации сюда не попали.</p>
        </div>
        <ModeratorLogout />
      </div>
      <ul className="mod-list">
        {templates.map((template) => {
          const stat = stats.get(template.slug) ?? emptyStat;
          const art = paintArt(getTemplateArt(template.slug), versions);
          return (
            <li key={template.slug}>
              <div className="mod-thumb">
                <ArtCanvas palette={art.main} id={`mod-${template.slug}`} compact />
              </div>
              <div>
                <h2>{template.title}</h2>
                <p>
                  {stat.jobs} генераций · {stat.users} пользователей · {stat.photos} фото
                  {stat.guestPhotos > 0 ? ` · гости ${stat.guestPhotos} фото` : ""}
                </p>
              </div>
              <Link className="btn btn-outline" href={`/moderator/${template.slug}`}>
                Править
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
