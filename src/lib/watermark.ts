export const WATERMARK_LABEL = "МойКадр";

/** Diagonal repeat in the style of a stock-photo watermark: white, readable, over the whole frame. */
export const WATERMARK_STYLE = {
  opacity: 0.55,
  angle: -30,
  fontSize: 46,
  tileWidth: 390,
  tileHeight: 210,
  font: "Arial, Helvetica, sans-serif",
} as const;

/** First free trial only: about three times fewer repeats, and a lighter white. */
const SPARSE_SCALE = Math.sqrt(3);
export const FIRST_TRIAL_WATERMARK = {
  opacity: 0.2,
  tileWidth: Math.round(WATERMARK_STYLE.tileWidth * SPARSE_SCALE),
  tileHeight: Math.round(WATERMARK_STYLE.tileHeight * SPARSE_SCALE),
} as const;

/** Gallery examples: same repeat spacing as the first trial, at the regular white. */
export const GALLERY_WATERMARK = {
  opacity: WATERMARK_STYLE.opacity,
  tileWidth: FIRST_TRIAL_WATERMARK.tileWidth,
  tileHeight: FIRST_TRIAL_WATERMARK.tileHeight,
} as const;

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
