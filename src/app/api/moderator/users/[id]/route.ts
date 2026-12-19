import { NextResponse } from "next/server";

import { moderatorSameOrigin } from "@/lib/catalog-edit";
import { moderatorSignedIn } from "@/lib/moderator-session";
import { updateStore } from "@/lib/store";
import { applyUserModeration, isUserId, parseUserModerationRequest } from "@/lib/user-moderation";
import { readViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  if (!moderatorSameOrigin(request)) {
    return NextResponse.json({ message: "Запрос отклонён." }, { status: 403 });
  }
  if (!(await moderatorSignedIn())) {
    return NextResponse.json({ message: "Нужен вход модератора." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isUserId(id)) {
    return NextResponse.json({ message: "Пользователь не найден." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Не получилось прочитать форму." }, { status: 400 });
  }

  const parsed = parseUserModerationRequest(body);
  if ("error" in parsed) {
    return NextResponse.json({ message: parsed.error }, { status: 400 });
  }

  const viewer = await readViewer();
  const result = await updateStore((draft) =>
    applyUserModeration(draft, {
      userId: id,
      action: parsed.action,
      confirm: parsed.confirm,
      actorUserId: viewer.user?.id ?? null,
    }),
  );

  if (!result.ok) {
    return NextResponse.json({ message: result.message }, { status: result.status });
  }

  return NextResponse.json({
    ok: true,
    action: result.action,
    userId: result.userId,
    blocked: result.blocked,
  });
}
