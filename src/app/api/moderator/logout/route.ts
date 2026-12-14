import { NextResponse } from "next/server";

import { moderatorSameOrigin } from "@/lib/catalog-edit";
import { endModeratorSession } from "@/lib/moderator-session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!moderatorSameOrigin(request)) {
    return NextResponse.json({ message: "Запрос отклонён." }, { status: 403 });
  }
  await endModeratorSession();
  return NextResponse.json({ ok: true });
}
