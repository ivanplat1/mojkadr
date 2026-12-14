import { NextResponse } from "next/server";

import { isTemplateImagePath } from "@/lib/catalog-edit";
import { readImage } from "@/lib/catalog-store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const path = new URL(request.url).searchParams.get("path") ?? "";
  if (!isTemplateImagePath(path)) return new NextResponse(null, { status: 404 });
  const image = await readImage(path);
  if (!image?.bytes || image.bytes.length === 0) return new NextResponse(null, { status: 404 });
  const version = new URL(request.url).searchParams.get("v");
  return new NextResponse(new Uint8Array(image.bytes), {
    headers: {
      "Content-Type": image.mime === "image/webp" ? "image/webp" : "image/webp",
      "Cache-Control": version ? "public, max-age=31536000, immutable" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
