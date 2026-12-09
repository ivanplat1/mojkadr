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

export function GalleryJobs({ jobs }: { jobs: GalleryJobCard[] }) {
  const [open, setOpen] = useState<{ job: number; index: number } | null>(null);
  const current = open ? jobs[open.job] : null;

  return (
    <>
      <div className="gallery-grid">
        {jobs.map((job, jobIndex) => {
          const cover = job.photos[0];
          return (
            <article className="gallery-card" key={job.id}>
              {cover ? (
                <button className="example-photo" type="button" onClick={() => setOpen({ job: jobIndex, index: 0 })}>
                  <span className="example-photo-frame">
                    <img className="gallery-card-img" src={cover.src} alt={job.title} />
                  </span>
                </button>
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
