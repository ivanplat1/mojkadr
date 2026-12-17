import { NextResponse } from "next/server";

import { moderatorSameOrigin } from "@/lib/catalog-edit";
import { moderatorSignedIn } from "@/lib/moderator-session";
import { parseFreeFrameDailyLimit } from "@/lib/spend-guards";
import { updateStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!moderatorSameOrigin(request)) {
    return NextResponse.json({ message: "Запрос отклонён." }, { status: 403 });
  }
  if (!(await moderatorSignedIn())) {
    return NextResponse.json({ message: "Нужен вход модератора." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Не получилось прочитать форму." }, { status: 400 });
  }

  const limit = parseFreeFrameDailyLimit(
    body && typeof body === "object" && "limit" in body ? (body as { limit?: unknown }).limit : undefined,
  );
  if (limit === null) {
    return NextResponse.json({ message: "Нужно целое число от нуля и выше." }, { status: 400 });
  }

  await updateStore((draft) => {
    draft.freeFrameDailyLimit = limit;
  });
  return NextResponse.json({ limit });
}
