import type { Metadata } from "next";
import Link from "next/link";

import { ExampleGallery } from "@/components/example-gallery";
import { formatWhen } from "@/lib/format";
import { galleryExamples } from "@/lib/gallery-examples";
import { canAccessJob } from "@/lib/ownership";
import { readStore } from "@/lib/store";
import { readViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Галерея" };

export default async function GalleryPage() {
  const viewer = await readViewer();
  const jobs = readStore()
    .jobs.filter((job) => canAccessJob(job, { sid: viewer.sid, userId: viewer.user?.id ?? null }))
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
          Сюда попадают пробное фото и готовые фотосессии. Ниже — как готовый кадр выглядит у вас: тот же образ и едва
          заметный знак в углу.
        </p>
      </header>

      {jobs.length > 0 ? (
        <div className="gallery-grid">
          {jobs.map((job) => {
            const cover = job.shots[0];
            return (
              <Link className="gallery-card" key={job.id} href={`/g/${job.id}`}>
                {cover ? (
                  <img
                    className="gallery-card-img"
                    src={`/api/jobs/${job.id}/shots/${cover.id}${job.watermark ? "?soft=1" : ""}`}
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
      ) : null}

      <section className="gallery-examples" aria-labelledby="gallery-examples-title">
        <h2 id="gallery-examples-title" className="gallery-examples-title">
          Как кадр выглядит у вас
        </h2>
        <p className="gallery-examples-lede">
          Одно лицо в четырёх образах — так фото лежит в галерее. Знак в правом нижнем углу почти прозрачный, чтобы не
          мешал смотреть. Нажмите кадр, чтобы открыть его на часть экрана или на весь и приблизить.
        </p>
        <ExampleGallery examples={galleryExamples} />
      </section>

      {jobs.length === 0 ? (
        <div className="empty-state">
          <h2>Ваших кадров пока нет</h2>
          <p>Выберите готовый образ и соберите первый пробный кадр — это бесплатно и без регистрации.</p>
          <Link className="btn btn-rose btn-lg" href="/templates">
            Выбрать образ
          </Link>
        </div>
      ) : null}
    </div>
  );
}
