function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const PALETTES = ["#8c3a3a", "#2f5d50", "#3d4c7a", "#8a5a2a", "#6d3f66", "#3f5f4a"];

export function buildPreviewSvg(input: {
  title: string;
  shotTitle: string;
  seed: number;
  watermark: boolean;
  version: number;
}): string {
  const color = PALETTES[Math.abs(input.seed) % PALETTES.length];
  const shift = (Math.abs(input.seed) % 80) + 20;
  const watermark = input.watermark
    ? `<text x="450" y="620" text-anchor="middle" fill="#1c1917" fill-opacity="0.45" font-size="54" font-family="Georgia, serif" transform="rotate(-28 450 620)">Водяной знак</text>`
    : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 900 1200">
  <rect width="900" height="1200" fill="#f3ece4"/>
  <rect x="70" y="${shift}" width="760" height="860" rx="28" fill="${color}"/>
  <rect x="110" y="${shift + 40}" width="680" height="780" rx="18" fill="#f7f1ea" fill-opacity="0.16"/>
  <text x="80" y="980" fill="#1c1917" font-size="42" font-family="Georgia, serif">${escapeXml(input.title)}</text>
  <text x="80" y="1040" fill="#4a433d" font-size="28" font-family="Georgia, serif">${escapeXml(input.shotTitle)}</text>
  <text x="80" y="1100" fill="#6b625b" font-size="22" font-family="Georgia, serif">Макет ${input.version + 1}. Лицо с фото сюда не переносится.</text>
  ${watermark}
</svg>`;
}
