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

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
      <path
        d="M12 20h9"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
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
      <ul className="mod-grid">
        {templates.map((template) => {
          const stat = stats.get(template.slug) ?? emptyStat;
          const art = paintArt(getTemplateArt(template.slug), versions);
          const popularity = `${stat.jobs} ген. · ${stat.users} чел · ${stat.photos} фото`;
          return (
            <li key={template.slug} className="mod-tile">
              <div className="mod-tile-media">
                <ArtCanvas palette={art.main} id={`mod-${template.slug}`} compact />
              </div>
              <div className="mod-tile-foot">
                <div className="mod-tile-copy">
                  <h2>{template.title}</h2>
                  <p title={popularity}>{popularity}</p>
                  <span className={template.trend ? "mod-tile-trend is-on" : "mod-tile-trend"}>
                    {template.trend ? "Тренд" : "Не тренд"}
                  </span>
                </div>
                <Link className="mod-tile-edit" href={`/moderator/${template.slug}`} aria-label={`Править «${template.title}»`}>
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
