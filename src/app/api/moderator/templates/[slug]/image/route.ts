import { NextResponse } from "next/server";

import { cleanPrompt, isTemplateImagePath, moderatorSameOrigin } from "@/lib/catalog-edit";
import { replaceTemplateImage } from "@/lib/catalog-generate";
import { CatalogUnavailable } from "@/lib/catalog-store";
import { FalRequestError } from "@/lib/fal";
import { moderatorSignedIn } from "@/lib/moderator-session";
import { templateImageSlots } from "@/lib/template-art";
import { getTemplate } from "@/lib/templates";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function POST(request: Request, { params }: Props) {
  if (!moderatorSameOrigin(request)) {
    return NextResponse.json({ message: "Запрос отклонён." }, { status: 403 });
  }
  if (!(await moderatorSignedIn())) {
    return NextResponse.json({ message: "Нужен вход модератора." }, { status: 401 });
  }
  const slug = (await params).slug;
  if (!getTemplate(slug)) return NextResponse.json({ message: "Такого образа нет." }, { status: 404 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Не получилось прочитать промпт." }, { status: 400 });
  }
  const record = body && typeof body === "object" ? (body as { path?: unknown; prompt?: unknown }) : {};
  const imagePath = typeof record.path === "string" ? record.path : "";
  if (!isTemplateImagePath(imagePath) || !templateImageSlots(slug).some((slot) => slot.path === imagePath)) {
    return NextResponse.json({ message: "Это фото шаблона нельзя заменить." }, { status: 400 });
  }
  const prompt = cleanPrompt(record.prompt);
  if (typeof prompt !== "string") return NextResponse.json({ message: prompt.error }, { status: 400 });

  try {
    const version = await replaceTemplateImage(imagePath, prompt);
    return NextResponse.json({ ok: true, version });
  } catch (error) {
    if (error instanceof CatalogUnavailable || error instanceof FalRequestError) {
      return NextResponse.json({ message: error.message }, { status: error instanceof CatalogUnavailable ? 503 : 502 });
    }
    console.error(error instanceof Error ? error.message : "template image");
    return NextResponse.json({ message: "Не получилось заменить фото." }, { status: 500 });
  }
}
