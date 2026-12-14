import { NextResponse } from "next/server";

import { moderatorSameOrigin } from "@/lib/catalog-edit";
import {
  CatalogUnavailable,
  listAvatars,
  MAX_AVATARS,
  saveAvatar,
} from "@/lib/catalog-store";
import { fileAllowed, MAX_FILE_BYTES, type IncomingFile } from "@/lib/input";
import { moderatorSignedIn } from "@/lib/moderator-session";
import { ensureSeedAvatars } from "@/lib/seed-avatars";
import { PayloadTooLargeError, readFormDataWithLimit } from "@/lib/security";

export const dynamic = "force-dynamic";

const MAX_REQUEST_BYTES = MAX_FILE_BYTES + 64 * 1024;

function avatarSrc(id: string, createdAt: string): string {
  return `/api/moderator/avatars/${encodeURIComponent(id)}?v=${encodeURIComponent(createdAt)}`;
}

function mimeOf(file: File): string {
  if (file.type === "image/png" || file.type === "image/webp" || file.type === "image/jpeg") return file.type;
  const name = file.name.toLowerCase();
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

export async function GET() {
  if (!(await moderatorSignedIn())) {
    return NextResponse.json({ message: "Нужен вход модератора." }, { status: 401 });
  }
  try {
    await ensureSeedAvatars();
    const avatars = await listAvatars();
    return NextResponse.json({
      ok: true,
      max: MAX_AVATARS,
      avatars: avatars.map((item) => ({
        ...item,
        src: avatarSrc(item.id, item.createdAt),
      })),
    });
  } catch (error) {
    if (error instanceof CatalogUnavailable) {
      return NextResponse.json({ message: error.message }, { status: 503 });
    }
    console.error(error instanceof Error ? error.message : "avatar list");
    return NextResponse.json({ message: "Не получилось загрузить аватары." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!moderatorSameOrigin(request)) {
    return NextResponse.json({ message: "Запрос отклонён." }, { status: 403 });
  }
  if (!(await moderatorSignedIn())) {
    return NextResponse.json({ message: "Нужен вход модератора." }, { status: 401 });
  }

  let form: FormData;
  try {
    form = await readFormDataWithLimit(request, MAX_REQUEST_BYTES);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return NextResponse.json({ message: "Слишком большой запрос. Фото должно быть не больше 8 МБ." }, { status: 413 });
    }
    return NextResponse.json({ message: "Не получилось прочитать форму." }, { status: 400 });
  }

  const raw = form.get("file");
  if (!(raw instanceof File) || raw.size === 0) {
    return NextResponse.json({ message: "Приложите фото аватара." }, { status: 400 });
  }
  const incoming: IncomingFile = { name: raw.name, type: raw.type, size: raw.size };
  if (!fileAllowed(incoming)) {
    return NextResponse.json({ message: "Подойдут JPG, PNG или WEBP, каждое фото до 8 МБ." }, { status: 400 });
  }
  const name = raw.name.toLowerCase();
  if (name.endsWith(".heic") || name.endsWith(".heif") || raw.type === "image/heic" || raw.type === "image/heif") {
    return NextResponse.json({ message: "Для аватаров пока подойдут JPG, PNG или WEBP." }, { status: 400 });
  }
  const labelRaw = String(form.get("label") ?? raw.name);
  const bytes = Buffer.from(await raw.arrayBuffer());
  if (!bytes.length) {
    return NextResponse.json({ message: "Не получилось прочитать фото." }, { status: 400 });
  }

  try {
    const avatar = await saveAvatar(labelRaw, bytes, mimeOf(raw));
    return NextResponse.json({
      ok: true,
      avatar: {
        ...avatar,
        src: avatarSrc(avatar.id, avatar.createdAt),
      },
    });
  } catch (error) {
    if (error instanceof CatalogUnavailable) {
      return NextResponse.json({ message: error.message }, { status: 503 });
    }
    if (error instanceof Error && error.message.includes(`${MAX_AVATARS} аватаров`)) {
      return NextResponse.json({ message: error.message }, { status: 400 });
    }
    console.error(error instanceof Error ? error.message : "avatar save");
    return NextResponse.json({ message: "Не получилось сохранить аватар." }, { status: 500 });
  }
}
