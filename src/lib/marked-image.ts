import { watermarkPatternSvg } from "./watermark";

/** Every watermarked frame uses the same rare diagonal mark, drawn over the model output. */
export function buildMarkedSvg(bytes: Buffer, mime: string): string {
  const safeMime = mime.startsWith("image/") ? mime.split(";")[0] : "image/jpeg";
  const href = `data:${safeMime};base64,${bytes.toString("base64")}`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="900" height="1200" viewBox="0 0 900 1200">
  <defs>${watermarkPatternSvg("mark")}</defs>
  <rect width="900" height="1200" fill="#1c1412"/>
  <image href="${href}" xlink:href="${href}" width="900" height="1200" preserveAspectRatio="xMidYMid slice"/>
  <rect width="900" height="1200" fill="url(#mark)"/>
</svg>`;
}

export function pendingShotSvg(title: string): string {
  const safe = title.replace(/[&<>"]/g, "");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 900 1200">
  <rect width="900" height="1200" fill="#f6efe9"/>
  <text x="450" y="600" text-anchor="middle" fill="#6b534c" font-size="42" font-family="sans-serif">${safe || "Собираем кадр"}</text>
</svg>`;
}
