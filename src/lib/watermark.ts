export const WATERMARK_LABEL = "МойКадр";

/**
 * One diagonal mark on every watermarked frame: the light grid from the first
 * free trial, about three times sparser than a stock-photo repeat.
 */
const SPARSE_SCALE = Math.sqrt(3);
const BASE_TILE = { tileWidth: 390, tileHeight: 210 } as const;

export const WATERMARK_STYLE = {
  opacity: 0.2,
  angle: -30,
  fontSize: 46,
  tileWidth: Math.round(BASE_TILE.tileWidth * SPARSE_SCALE),
  tileHeight: Math.round(BASE_TILE.tileHeight * SPARSE_SCALE),
  font: "Arial, Helvetica, sans-serif",
} as const;

/** Same mark as WATERMARK_STYLE. Trial variants no longer switch to a denser grid. */
export const FIRST_TRIAL_WATERMARK = {
  opacity: WATERMARK_STYLE.opacity,
  tileWidth: WATERMARK_STYLE.tileWidth,
  tileHeight: WATERMARK_STYLE.tileHeight,
} as const;

/** Gallery examples use the same rare grid as generated frames. */
export const GALLERY_WATERMARK = FIRST_TRIAL_WATERMARK;

export function watermarkPatternSvg(
  id: string,
  opacity: number = WATERMARK_STYLE.opacity,
  tile: { tileWidth: number; tileHeight: number } = WATERMARK_STYLE,
): string {
  const { angle, fontSize, font } = WATERMARK_STYLE;
  const { tileWidth, tileHeight } = tile;
  const text = (x: number, y: number) =>
    `<text x="${x}" y="${y}" fill="#ffffff" fill-opacity="${opacity}" font-size="${fontSize}" font-weight="500" font-family="${font}">${WATERMARK_LABEL}</text>`;
  return `<pattern id="${id}" width="${tileWidth}" height="${tileHeight}" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})">${text(10, 54)}${text(tileWidth / 2, 54 + tileHeight / 2)}</pattern>`;
}
