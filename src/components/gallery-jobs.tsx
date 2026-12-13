"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { PhotoViewer, type ViewerPhoto } from "@/components/photo-viewer";

export type GalleryJobCard = {
  id: string;
  title: string;
  href: string;
  repeatHref: string;
  meta: string[];
  photos: ViewerPhoto[];
};

function photoLayout(count: number): string {
  if (count <= 1) return "is-1";
  if (count === 2) return "is-2";
  if (count === 3) return "is-3";
  return "is-many";
}

function GalleryThumb({ photo }: { photo: ViewerPhoto }) {
  const [attempt, setAttempt] = useState(0);
  const src = attempt === 0 ? photo.src : `${photo.src}${photo.src.includes("?") ? "&" : "?"}retry=${attempt}`;

  return (
    <span className="example-photo-frame">
      {attempt < 3 ? (
        <img
          className="gallery-card-img"
          src={src}
          alt=""
          onError={() => setAttempt((value) => value + 1)}
        />
      ) : (
        <span className="gallery-card-missing">Фото не загрузилось</span>
      )}
    </span>
  );
}

export function GalleryJobs({ jobs }: { jobs: GalleryJobCard[] }) {
  const router = useRouter();
  const [open, setOpen] = useState<{ job: number; index: number } | null>(null);
  const [gone, setGone] = useState<Set<string>>(() => new Set());
  const visible = jobs.flatMap((job) => {
    const photos = job.photos.filter((photo) => !photo.shotId || !gone.has(`${job.id}:${photo.shotId}`));
    if (job.photos.length > 0 && photos.length === 0) return [];
    return [{ ...job, photos }];
  });
  const current = open ? visible[open.job] : null;

  async function removeShot(index: number) {
    if (!current?.photos[index]?.shotId) throw new Error("Не получилось удалить кадр.");
    const photo = current.photos[index];
    const response = await fetch(`/api/jobs/${current.id}/shots/${photo.shotId}`, { method: "DELETE" });
    const payload = (await response.json().catch(() => null)) as { message?: string } | null;
    if (!response.ok) throw new Error(payload?.message ?? "Не получилось удалить кадр.");
    const key = `${current.id}:${photo.shotId}`;
    setGone((prev) => new Set(prev).add(key));
    setOpen((prev) => {
      if (!prev) return null;
      const left = current.photos.length - 1;
      if (left <= 0) return null;
      const nextIndex = index < prev.index ? prev.index - 1 : Math.min(prev.index, left - 1);
      return { job: prev.job, index: nextIndex };
    });
    router.refresh();
  }

  return (
    <>
      <div className="gallery-grid">
        {visible.map((job, jobIndex) => {
          const count = job.photos.length;
          const manyRows = count > 3 ? Math.ceil(count / 2) : 0;
          return (
            <article className="gallery-card" key={job.id}>
              {count > 0 ? (
                <div
                  className={`gallery-card-photos ${photoLayout(count)}`}
                  style={manyRows > 0 ? { gridTemplateRows: `repeat(${manyRows}, minmax(0, 1fr))` } : undefined}
                >
                  {job.photos.map((photo, index) => (
                    <button
                      className="example-photo"
                      type="button"
                      key={`${photo.src}-${index}`}
                      onClick={() => setOpen({ job: jobIndex, index })}
                      aria-label={`Открыть фото «${photo.alt}»`}
                    >
                      <GalleryThumb photo={photo} />
                    </button>
                  ))}
                </div>
              ) : null}
              <div className="gallery-card-body">
                <h3>
                  <Link href={job.href}>{job.title}</Link>
                </h3>
                <div className="gallery-card-meta">
                  {job.meta.map((item) => (
                    <span key={item}>{item}</span>
                  ))}
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {current && open ? (
        <PhotoViewer
          photos={current.photos}
          index={open.index}
          mark="none"
          repeatHref={current.repeatHref}
          onDelete={removeShot}
          onIndex={(index) => setOpen({ job: open.job, index })}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  );
}
