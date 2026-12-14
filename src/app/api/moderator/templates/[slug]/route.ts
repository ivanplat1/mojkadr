import { NextResponse } from "next/server";

import { moderatorSameOrigin, parseTemplateEdit } from "@/lib/catalog-edit";
import { CatalogUnavailable, saveTemplateText } from "@/lib/catalog-store";
import { loadTemplate } from "@/lib/live-catalog";
import { moderatorSignedIn } from "@/lib/moderator-session";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function PATCH(request: Request, { params }: Props) {
  if (!moderatorSameOrigin(request)) {
    return NextResponse.json({ message: "Запрос отклонён." }, { status: 403 });
  }
  if (!(await moderatorSignedIn())) {
    return NextResponse.json({ message: "Нужен вход модератора." }, { status: 401 });
  }
  const slug = (await params).slug;
  const base = await loadTemplate(slug);
  if (!base) return NextResponse.json({ message: "Такого образа нет." }, { status: 404 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Не получилось прочитать правку." }, { status: 400 });
  }
  const edit = parseTemplateEdit(base, body);
  if ("error" in edit) return NextResponse.json({ message: edit.error }, { status: 400 });

  try {
    await saveTemplateText(slug, edit);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof CatalogUnavailable) {
      return NextResponse.json({ message: error.message }, { status: 503 });
    }
    console.error(error instanceof Error ? error.message : "template save");
    return NextResponse.json({ message: "Не получилось сохранить образ." }, { status: 500 });
  }
}
