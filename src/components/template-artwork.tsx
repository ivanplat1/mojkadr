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
      <MarkEmblem />
      МойКадр
    </span>
  );
}

function MarkEmblem() {
  return (
    <svg className="photo-mark-emblem" viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#2B2220" />
      <g transform="translate(32 32) scale(1.28)">
        <path d="M -3 -19 C 4 -19 10 -14 11 -6 L 2 -4 C 1 -9 -2 -12 -6 -13 Z" transform="rotate(0)" fill="#C2562E" />
        <path d="M -3 -19 C 4 -19 10 -14 11 -6 L 2 -4 C 1 -9 -2 -12 -6 -13 Z" transform="rotate(60)" fill="#FFFBF8" />
        <path d="M -3 -19 C 4 -19 10 -14 11 -6 L 2 -4 C 1 -9 -2 -12 -6 -13 Z" transform="rotate(120)" fill="#6B7F6D" />
        <path d="M -3 -19 C 4 -19 10 -14 11 -6 L 2 -4 C 1 -9 -2 -12 -6 -13 Z" transform="rotate(180)" fill="#C2562E" />
        <path d="M -3 -19 C 4 -19 10 -14 11 -6 L 2 -4 C 1 -9 -2 -12 -6 -13 Z" transform="rotate(240)" fill="#FFFBF8" />
        <path d="M -3 -19 C 4 -19 10 -14 11 -6 L 2 -4 C 1 -9 -2 -12 -6 -13 Z" transform="rotate(300)" fill="#6B7F6D" />
        <circle r="4.5" fill="#E07B54" />
      </g>
    </svg>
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
