import type { Metadata } from "next";
import Link from "next/link";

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
          Сюда автоматически попадают и пробное фото с водяным знаком, и готовые фотосессии из 6 кадров. Ниже — пример
          одного лица в разных образах.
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
      ) : null}

      <section className="gallery-examples" aria-labelledby="gallery-examples-title">
        <p className="page-eyebrow">Образец</p>
        <h2 id="gallery-examples-title" className="gallery-examples-title">
          Как это выглядит
        </h2>
        <p className="gallery-examples-lede">Один женский аватар в четырёх образах. Нажмите кадр, чтобы открыть шаблон.</p>
        <div className="gallery-grid">
          {galleryExamples.map((example) => (
            <Link className="gallery-card" key={example.slug} href={`/templates/${example.slug}`}>
              <img
                className="gallery-card-img"
                src={example.image}
                alt={example.title}
                style={{ objectPosition: example.imagePosition }}
              />
              <div className="gallery-card-body">
                <h3>{example.title}</h3>
                <div className="gallery-card-meta">
                  <span>Пример результата</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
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
