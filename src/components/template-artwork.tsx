import { useId } from "react";

import type { ArtPalette } from "@/lib/template-art";
import { watermarkPatternSvg } from "@/lib/watermark";

export function PhotoMark({ tiled = false }: { tiled?: boolean }) {
  const patternId = `wm${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  if (tiled) {
    return (
      <svg
        className="photo-mark-pattern"
        viewBox="0 0 900 1200"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        dangerouslySetInnerHTML={{
          __html: `<defs>${watermarkPatternSvg(patternId)}</defs><rect width="900" height="1200" fill="url(#${patternId})"/>`,
        }}
      />
    );
  }
  return (
    <span className="photo-mark" aria-hidden="true">
      МойКадр
    </span>
  );
}

export function ArtCanvas({
  palette,
  label,
  compact = false,
  priority = false,
  className,
}: {
  palette: ArtPalette;
  id: string;
  label?: string;
  compact?: boolean;
  priority?: boolean;
  className?: string;
}) {
  return (
    <div
      className={className ? `art-canvas-frame ${className}` : "art-canvas-frame"}
      style={{
        background: `linear-gradient(145deg, ${palette.bgFrom}, ${palette.bgVia} 54%, ${palette.bgTo})`,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={palette.image}
        alt={label ?? palette.mood}
        fetchPriority={priority ? "high" : undefined}
        className="art-canvas-img"
        style={{ objectPosition: palette.imagePosition ?? "center 25%" }}
      />
      {!compact ? <span className="art-canvas-scrim" aria-hidden="true" /> : null}
      <PhotoMark />
    </div>
  );
}
