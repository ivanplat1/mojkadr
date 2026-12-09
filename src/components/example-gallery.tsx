"use client";

import { useState } from "react";

import { PhotoMark } from "@/components/template-artwork";
import { PhotoViewer, type ViewerPhoto } from "@/components/photo-viewer";
import type { GalleryExample } from "@/lib/gallery-examples";

export function ExampleGallery({ examples }: { examples: GalleryExample[] }) {
  const [index, setIndex] = useState<number | null>(null);
  const photos: ViewerPhoto[] = examples.map((example) => ({
    src: example.image,
    alt: example.title,
    position: example.imagePosition,
  }));

  return (
    <>
      <div className="gallery-grid">
        {examples.map((example, idx) => (
          <article className="gallery-card" key={example.slug}>
            <button className="example-photo" type="button" onClick={() => setIndex(idx)}>
              <span className="example-photo-frame">
                <img
                  className="gallery-card-img"
                  src={example.image}
                  alt={example.title}
                  style={{ objectPosition: example.imagePosition }}
                />
                <PhotoMark tiled />
              </span>
            </button>
            <div className="gallery-card-body">
              <h3>{example.title}</h3>
              <div className="gallery-card-meta">
                <span>Сегодня</span>
                <span>· пробное фото</span>
                <span>· водяной знак</span>
              </div>
            </div>
          </article>
        ))}
      </div>
      {index !== null ? (
        <PhotoViewer
          photos={photos}
          index={index}
          mark="tile"
          onIndex={setIndex}
          onClose={() => setIndex(null)}
        />
      ) : null}
    </>
  );
}
