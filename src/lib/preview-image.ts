import { paintArt } from "./catalog-edit";
import type { ArtPalette, TemplateArt } from "./template-art";

export const PREVIEW_MAX_EDGE = 480;
export const PREVIEW_WEBP_QUALITY = 72;

const TEMPLATE_FILE = /^\/images\/templates\/([a-z0-9-]{1,80}\.webp)$/;

export function previewImageSrc(image: string): string {
  const file = image.match(TEMPLATE_FILE);
  if (file) return `/images/previews/${file[1]}`;
  if (!image.startsWith("/api/catalog-image?")) return image;
  const url = new URL(image, "http://preview.local");
  url.searchParams.set("preview", "1");
  return `${url.pathname}?${url.searchParams.toString()}`;
}

function previewPalette(palette: ArtPalette): ArtPalette {
  return { ...palette, image: previewImageSrc(palette.image) };
}

/** Card art for the homepage and catalog. Look pages keep the original files. */
export function paintPreviewArt(art: TemplateArt, versions: Record<string, string>): TemplateArt {
  const painted = paintArt(art, versions);
  return {
    ...painted,
    main: previewPalette(painted.main),
    sideTop: previewPalette(painted.sideTop),
    sideBottom: previewPalette(painted.sideBottom),
    frames: painted.frames?.map(previewImageSrc),
  };
}
