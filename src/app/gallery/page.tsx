import type { Metadata } from "next";
import Link from "next/link";

import { ExampleGallery } from "@/components/example-gallery";
import { GalleryJobs } from "@/components/gallery-jobs";
import { formatWhen } from "@/lib/format";
import { galleryExamples } from "@/lib/gallery-examples";
import { loadJobsForViewer } from "@/lib/load-job";
import { loadTemplate } from "@/lib/live-catalog";
import { displaySceneAge } from "@/lib/scene-age";
import type { Job } from "@/lib/store";

function repeatCreateHref(job: Job, kind: "photo" | "photoshoot" | undefined): string {
  if (kind !== "photoshoot") return `/create/${job.templateSlug}`;
  if (job.mode === "paid_photoshoot") return `/create/${job.templateSlug}?mode=set`;
  if (job.mode === "trial_photo") return `/create/${job.templateSlug}?mode=trial`;
  const shot = job.shots[0]?.templateShotId;
  return `/create/${job.templateSlug}?mode=photo${shot ? `&shot=${encodeURIComponent(shot)}` : ""}`;
}

export const metadata: Metadata = { title: "Галерея" };

export default async function GalleryPage() {
  const jobs = (await loadJobsForViewer()).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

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
          jobs={await Promise.all(
            jobs.map(async (job) => ({
              id: job.id,
              title: displaySceneAge(job.templateTitle, job.refine?.age),
              href: `/g/${job.id}`,
              repeatHref: repeatCreateHref(job, (await loadTemplate(job.templateSlug))?.kind),
              meta: [
                formatWhen(job.createdAt),
                job.status === "queued" ? "· собирается" : job.status === "failed" ? "· не собралось" : job.watermark ? "· водяной знак" : "· без знака",
                job.mode === "paid_photoshoot" ? `· ${job.shots.length} фото` : job.shots.filter((shot) => shot.ready || shot.resultUrl).length > 1
                  ? `· ${job.shots.filter((shot) => shot.ready || shot.resultUrl).length} фото`
                  : "",
              ].filter(Boolean),
              photos: job.shots
                .filter((shot) => shot.ready || shot.resultUrl)
                .map((shot) => ({
                  src: `/api/jobs/${job.id}/shots/${shot.id}?mark=${job.watermark ? "1" : "0"}`,
                  alt: displaySceneAge(shot.title, job.refine?.age),
                  shotId: shot.id,
                })),
            })),
          )}
        />
      ) : null}

      {jobs.length === 0 ? <ExampleGallery examples={galleryExamples} /> : null}
    </div>
  );
}
