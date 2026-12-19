import { NextResponse } from "next/server";
import sharp from "sharp";

import { isTemplateImagePath } from "@/lib/catalog-edit";
import { readImage } from "@/lib/catalog-store";
import { PREVIEW_MAX_EDGE, PREVIEW_WEBP_QUALITY } from "@/lib/preview-image";

export const dynamic = "force-dynamic";

async function previewBytes(bytes: Buffer): Promise<Buffer> {
  return sharp(bytes)
    .rotate()
    .resize({
      width: PREVIEW_MAX_EDGE,
      height: PREVIEW_MAX_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: PREVIEW_WEBP_QUALITY })
    .toBuffer();
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const path = url.searchParams.get("path") ?? "";
  if (!isTemplateImagePath(path)) return new NextResponse(null, { status: 404 });
  const image = await readImage(path);
  if (!image?.bytes || image.bytes.length === 0) return new NextResponse(null, { status: 404 });
  const version = url.searchParams.get("v");
  const wantsPreview = url.searchParams.get("preview") === "1";
  let bytes = image.bytes;
  if (wantsPreview) {
    try {
      bytes = await previewBytes(image.bytes);
    } catch {
      bytes = image.bytes;
    }
  }
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": version ? "public, max-age=31536000, immutable" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
