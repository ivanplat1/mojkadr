"use client";

import { useState } from "react";

import { PhotoViewer, type ViewerPhoto } from "@/components/photo-viewer";

type Shot = {
  src: string;
  title: string;
  clean?: boolean;
};

export function ShotPhotos({ shots }: { shots: Shot[] }) {
  const [index, setIndex] = useState<number | null>(null);
  const photos: ViewerPhoto[] = shots.map((shot) => ({ src: shot.src, alt: shot.title }));

  return (
    <>
      <div className="shot-grid">
        {shots.map((shot, idx) => (
          <figure key={shot.src} className="shot-card">
            <button className="photo-open" type="button" onClick={() => setIndex(idx)} aria-label={`Открыть фото «${shot.title}»`}>
              <img src={shot.src} alt={shot.title} />
            </button>
            <figcaption>
              <span>{shot.title}</span>
              {shot.clean ? <span className="pack-price-chip">Готово</span> : null}
            </figcaption>
          </figure>
        ))}
      </div>
      {index !== null ? (
        <PhotoViewer photos={photos} index={index} mark="none" onIndex={setIndex} onClose={() => setIndex(null)} />
      ) : null}
    </>
  );
}
