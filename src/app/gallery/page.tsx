import type { Metadata } from "next";
import Link from "next/link";

import { formatWhen } from "@/lib/format";
import { readStore } from "@/lib/store";
import { readViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Галерея" };

export default async function GalleryPage() {
  const viewer = await readViewer();
  const jobs = readStore()
    .jobs.filter((job) => {
      if (viewer.user && job.userId === viewer.user.id) return true;
      if (viewer.sid && job.sessionId === viewer.sid) return true;
      return false;
    })
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

  return (
    <div className="container">
      <header className="page-hero">
        <nav className="breadcrumbs" aria-label="Хлебные крошки">
          <Link href="/">Главная</Link>
          <span>/</span>
          <span>Галерея</span>
        </nav>
        <p className="page-eyebrow">Мои результаты</p>
        <h1 className="page-title">Галерея</h1>
        <p className="page-lede">
          Сюда автоматически попадают и пробное фото с водяным знаком, и готовые фотосессии из 6 кадров.
        </p>
      </header>

      {jobs.length === 0 ? (
        <div className="empty-state">
          <h2>В галерее пока пусто</h2>
          <p>Выберите готовый образ и соберите первый пробный кадр — это бесплатно и без регистрации.</p>
          <Link className="btn btn-rose btn-lg" href="/templates">
            Выбрать образ
          </Link>
        </div>
      ) : (
        <div className="gallery-grid">
          {jobs.map((job) => {
            const cover = job.shots[0];
            return (
              <Link className="gallery-card" key={job.id} href={`/g/${job.id}`}>
                {cover ? (
                  <img
                    className="gallery-card-img"
                    src={`/api/jobs/${job.id}/shots/${cover.id}`}
                    alt={job.templateTitle}
                  />
                ) : null}
                <div className="gallery-card-body">
                  <h3>{job.templateTitle}</h3>
                  <div className="gallery-card-meta">
                    <span>{formatWhen(job.createdAt)}</span>
                    {job.watermark ? <span>· водяной знак</span> : <span>· без знака</span>}
                    {job.mode === "paid_photoshoot" ? <span>· 6 фото</span> : null}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
