"use client";

import { useState } from "react";

import { PhotoViewer, type ViewerPhoto } from "@/components/photo-viewer";
import { ArtCanvas } from "@/components/template-artwork";
import type { ArtPalette } from "@/lib/template-art";

export type TemplateShotView = {
  image: string;
  title: string;
  position?: string;
  palette: ArtPalette;
};

type Props = {
  layout: "frames" | "collage" | "single";
  shots: TemplateShotView[];
  badge?: string;
};

export function TemplatePhotos({ layout, shots, badge }: Props) {
  const [index, setIndex] = useState<number | null>(null);
  const photos: ViewerPhoto[] = shots.map((shot) => ({
    src: shot.image,
    alt: shot.title,
    position: shot.position,
  }));

  function frame(shot: TemplateShotView, idx: number, compact = false) {
    return (
      <button className="photo-open" type="button" onClick={() => setIndex(idx)} aria-label={`Открыть фото «${shot.title}»`}>
        <ArtCanvas
          palette={{ ...shot.palette, image: shot.image, mood: shot.title, imagePosition: shot.position }}
          id={`look-${idx}-${shot.title}`}
          label={shot.title}
          compact={compact}
        />
      </button>
    );
  }

  return (
    <>
      {layout === "frames" ? (
        <div className="detail-frames">
          {shots.map((shot, idx) => (
            <figure className="detail-frame" key={`${shot.image}-${idx}`}>
              <div className="detail-frame-photo">{frame(shot, idx, true)}</div>
              <figcaption>{shot.title}</figcaption>
            </figure>
          ))}
        </div>
      ) : null}

      {layout === "collage" && shots[0] ? (
        <div className="collage-frame">
          {badge ? <div className="collage-badge">{badge}</div> : null}
          <div className="collage-main">{frame(shots[0], 0)}</div>
          <div className="collage-side">
            {shots.slice(1, 3).map((shot, idx) => (
              <div className="collage-thumb" key={`${shot.image}-${idx}`}>
                {frame(shot, idx + 1, true)}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {layout === "single" && shots[0] ? (
        <div style={{ position: "relative", borderRadius: 18, overflow: "hidden", aspectRatio: "4 / 4.4" }}>
          {badge ? <div className="collage-badge">{badge}</div> : null}
          {frame(shots[0], 0)}
        </div>
      ) : null}

      {index !== null ? (
        <PhotoViewer
          photos={photos}
          index={index}
          mark="none"
          onIndex={setIndex}
          onClose={() => setIndex(null)}
        />
      ) : null}
    </>
  );
}
