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

export function watermarkPatternSvg(id: string, opacity: number = WATERMARK_STYLE.opacity): string {
  const { angle, fontSize, tileWidth, tileHeight, font } = WATERMARK_STYLE;
  const text = (x: number, y: number) =>
    `<text x="${x}" y="${y}" fill="#ffffff" fill-opacity="${opacity}" font-size="${fontSize}" font-weight="500" font-family="${font}">${WATERMARK_LABEL}</text>`;
  return `<pattern id="${id}" width="${tileWidth}" height="${tileHeight}" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})">${text(10, 54)}${text(tileWidth / 2, 54 + tileHeight / 2)}</pattern>`;
}
