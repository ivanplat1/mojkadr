import type { ArtPalette } from "@/lib/template-art";

export function PhotoMark({ faint = false }: { faint?: boolean }) {
  return (
    <span className={faint ? "photo-mark photo-mark-faint" : "photo-mark"} aria-hidden="true">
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
