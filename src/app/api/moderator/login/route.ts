import { NextResponse } from "next/server";

import { adminPasswordMatches, readAdminPassword } from "@/lib/admin-password";
import { moderatorSameOrigin } from "@/lib/catalog-edit";
import { CatalogUnavailable, clearModeratorFailures, moderatorLocked, registerModeratorFailure } from "@/lib/catalog-store";
import { startModeratorSession } from "@/lib/moderator-session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!moderatorSameOrigin(request)) {
    return NextResponse.json({ message: "Запрос отклонён." }, { status: 403 });
  }
  if (!readAdminPassword()) {
    return NextResponse.json({ message: "Пароль модератора ещё не задан." }, { status: 503 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Не получилось прочитать пароль." }, { status: 400 });
  }
  const password = body && typeof body === "object" && typeof (body as { password?: unknown }).password === "string" ? (body as { password: string }).password : "";
  if (password.length < 1 || password.length > 200) {
    return NextResponse.json({ message: "Пароль не подошёл." }, { status: 401 });
  }

  try {
    if (await moderatorLocked()) {
      return NextResponse.json({ message: "Слишком много попыток. Подождите немного." }, { status: 429 });
    }
    if (!adminPasswordMatches(password)) {
      await registerModeratorFailure();
      return NextResponse.json({ message: "Пароль не подошёл." }, { status: 401 });
    }
    await clearModeratorFailures();
    await startModeratorSession();
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof CatalogUnavailable) {
      return NextResponse.json({ message: error.message }, { status: 503 });
    }
    console.error(error instanceof Error ? error.message : "moderator login");
    return NextResponse.json({ message: "Не получилось открыть страницу." }, { status: 500 });
  }
}
