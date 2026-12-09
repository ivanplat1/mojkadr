import { useId } from "react";

import type { ArtPalette } from "@/lib/template-art";

export function PhotoMark({ tiled = false }: { tiled?: boolean }) {
  const patternId = `wm${useId().replace(/:/g, "")}`;
  if (tiled) {
    return (
      <svg className="photo-mark-tile" aria-hidden="true">
        <defs>
          <pattern
            id={patternId}
            width="168"
            height="108"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-32)"
          >
            <text x="0" y="28" fill="#ffffff" fontSize="18" fontFamily="Georgia, serif">
              МойКадр
            </text>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} opacity="0.055" />
      </svg>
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
