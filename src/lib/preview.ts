import { FIRST_TRIAL_WATERMARK, WATERMARK_STYLE, watermarkPatternSvg } from "@/lib/watermark";

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const PALETTES = [
  { from: "#f2dec8", via: "#cfa888", to: "#6b4735", glow: "#fff7ea" },
  { from: "#28223d", via: "#4c3354", to: "#171324", glow: "#ffb570" },
  { from: "#f7dce2", via: "#d99aa8", to: "#7d4152", glow: "#fff5f7" },
  { from: "#c7e1ea", via: "#6fa1b8", to: "#274c63", glow: "#fff4d9" },
  { from: "#5e2334", via: "#8c3549", to: "#2b1019", glow: "#ffe1b0" },
  { from: "#d7dfd4", via: "#7f9982", to: "#2d4537", glow: "#f7faed" },
];

export function buildPreviewSvg(input: {
  title: string;
  shotTitle: string;
  seed: number;
  watermark: boolean;
  /** First free frame only. Later trial variants keep the regular grid. */
  sparseWatermark?: boolean;
  /** Text opacity of the diagonal repeat. Defaults to the stock-style mark. */
  watermarkOpacity?: number;
  version: number;
}): string {
  const palette = PALETTES[Math.abs(input.seed) % PALETTES.length];
  const shift = (Math.abs(input.seed) % 50) + 15;
  const markOpacity = input.sparseWatermark
    ? FIRST_TRIAL_WATERMARK.opacity
    : (input.watermarkOpacity ?? WATERMARK_STYLE.opacity);
  const markTile = input.sparseWatermark ? FIRST_TRIAL_WATERMARK : WATERMARK_STYLE;
  const watermark = input.watermark
    ? `<rect width="900" height="1200" fill="url(#mark)"/>`
    : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 900 1200">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palette.from}"/>
      <stop offset="54%" stop-color="${palette.via}"/>
      <stop offset="100%" stop-color="${palette.to}"/>
    </linearGradient>
    <radialGradient id="glow" cx="72%" cy="18%" r="65%">
      <stop offset="0%" stop-color="${palette.glow}" stop-opacity="0.52"/>
      <stop offset="100%" stop-color="${palette.glow}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="scrim" x1="0" y1="0.55" x2="0" y2="1">
      <stop offset="0%" stop-color="#140f0c" stop-opacity="0"/>
      <stop offset="100%" stop-color="#140f0c" stop-opacity="0.78"/>
    </linearGradient>
    ${input.watermark ? watermarkPatternSvg("mark", markOpacity, markTile) : ""}
  </defs>
  <rect width="900" height="1200" fill="url(#bg)"/>
  <rect width="900" height="1200" fill="url(#glow)"/>
  <circle cx="${450 + (shift - 40)}" cy="430" r="132" fill="#ffffff" fill-opacity="0.16"/>
  <path d="M230 960 C270 720, 350 620, 450 620 C550 620, 630 720, 670 960 Z" fill="#ffffff" fill-opacity="0.18"/>
  <g stroke="#ffffff" stroke-opacity="0.45" stroke-width="3" fill="none">
    <path d="M54 96 V54 H96"/>
    <path d="M804 54 H846 V96"/>
    <path d="M54 1104 V1146 H96"/>
    <path d="M804 1146 H846 V1104"/>
  </g>
  <rect width="900" height="1200" fill="url(#scrim)"/>
  <rect x="54" y="64" width="176" height="44" rx="22" fill="#1c1917" fill-opacity="0.34"/>
  <text x="142" y="93" text-anchor="middle" fill="#ffffff" font-size="20" font-weight="600" font-family="system-ui, -apple-system, sans-serif">Вариант ${input.version + 1}</text>
  <text x="64" y="1020" fill="#ffffff" font-size="52" font-family="Georgia, serif">${escapeXml(input.title)}</text>
  <text x="64" y="1078" fill="#f5ede4" font-size="30" font-family="system-ui, -apple-system, sans-serif">${escapeXml(input.shotTitle)}</text>
  <text x="64" y="1128" fill="#e5d6c5" font-size="22" font-family="system-ui, -apple-system, sans-serif">МойКадр · Персональная ИИ-фотосессия</text>
  ${watermark}
</svg>`;
}
