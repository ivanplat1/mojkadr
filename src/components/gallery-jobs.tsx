"use client";

import Link from "next/link";
import { useState } from "react";

import { PhotoViewer, type ViewerPhoto } from "@/components/photo-viewer";

export type GalleryJobCard = {
  id: string;
  title: string;
  href: string;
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
  const [open, setOpen] = useState<{ job: number; index: number } | null>(null);
  const current = open ? jobs[open.job] : null;

  return (
    <>
      <div className="gallery-grid">
        {jobs.map((job, jobIndex) => {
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
          onIndex={(index) => setOpen({ job: open.job, index })}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  );
}
