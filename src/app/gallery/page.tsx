import type { Metadata } from "next";
import Link from "next/link";

import { ExampleGallery } from "@/components/example-gallery";
import { GalleryJobs } from "@/components/gallery-jobs";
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
        <p className="page-lede">Сюда попадают ваши готовые фото.</p>
      </header>

      {jobs.length > 0 ? (
        <GalleryJobs
          jobs={jobs.map((job) => ({
            id: job.id,
            title: job.templateTitle,
            href: `/g/${job.id}`,
            meta: [
              formatWhen(job.createdAt),
              job.status === "queued" ? "· собирается" : job.status === "failed" ? "· не собралось" : job.watermark ? "· водяной знак" : "· без знака",
              job.mode === "paid_photoshoot" ? "· 6 фото" : "",
            ].filter(Boolean),
            photos: job.shots.map((shot) => ({
              src: `/api/jobs/${job.id}/shots/${shot.id}`,
              alt: shot.title,
            })),
          }))}
        />
      ) : null}

      {jobs.length === 0 ? <ExampleGallery examples={galleryExamples} /> : null}
    </div>
  );
}
