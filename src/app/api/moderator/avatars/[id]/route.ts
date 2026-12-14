import { NextResponse } from "next/server";

import { isAvatarId, moderatorSameOrigin } from "@/lib/catalog-edit";
import { CatalogUnavailable, deleteAvatar, readAvatar } from "@/lib/catalog-store";
import { moderatorSignedIn } from "@/lib/moderator-session";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Props) {
  if (!(await moderatorSignedIn())) {
    return NextResponse.json({ message: "Нужен вход модератора." }, { status: 401 });
  }
  const id = (await params).id;
  if (!isAvatarId(id)) return new NextResponse(null, { status: 404 });

  const avatar = await readAvatar(id);
  if (!avatar) return new NextResponse(null, { status: 404 });

  const version = new URL(request.url).searchParams.get("v");
  return new NextResponse(new Uint8Array(avatar.bytes), {
    headers: {
      "Content-Type": avatar.mime || "image/jpeg",
      "Cache-Control": version ? "private, max-age=31536000, immutable" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function DELETE(request: Request, { params }: Props) {
  if (!moderatorSameOrigin(request)) {
    return NextResponse.json({ message: "Запрос отклонён." }, { status: 403 });
  }
  if (!(await moderatorSignedIn())) {
    return NextResponse.json({ message: "Нужен вход модератора." }, { status: 401 });
  }
  const id = (await params).id;
  if (!isAvatarId(id)) {
    return NextResponse.json({ message: "Такого аватара нет." }, { status: 404 });
  }

  try {
    const deleted = await deleteAvatar(id);
    if (!deleted) {
      return NextResponse.json({ message: "Такого аватара нет." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof CatalogUnavailable) {
      return NextResponse.json({ message: error.message }, { status: 503 });
    }
    console.error(error instanceof Error ? error.message : "avatar delete");
    return NextResponse.json({ message: "Не получилось удалить аватар." }, { status: 500 });
  }
}
