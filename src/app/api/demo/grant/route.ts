import { NextResponse } from "next/server";

import { assertSameOrigin, checkRateLimit, clientKey } from "@/lib/security";
import { updateStore } from "@/lib/store";
import { readViewer } from "@/lib/viewer";

export const runtime = "nodejs";

const GRANT = 100;
const CAP = 500;

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ message: "Запрос отклонён политикой безопасности." }, { status: 403 });
  }

  if ((process.env.IMAGE_PROVIDER ?? "mock") !== "mock") {
    return NextResponse.json({ message: "Демо-начисление отключено." }, { status: 404 });
  }

  const viewer = await readViewer();
  if (!viewer.user) {
    return NextResponse.json(
      { message: "Сначала войдите. Приветственные токены начисляются при регистрации." },
      { status: 401 },
    );
  }

  if (!checkRateLimit("demo_grant", clientKey(request, viewer.sid), 10, 10 * 60 * 1000)) {
    return NextResponse.json({ message: "Слишком много запросов. Попробуйте позже." }, { status: 429 });
  }

  const result = await updateStore((draft) => {
    const user = draft.users.find((item) => item.id === viewer.user?.id);
    if (!user) return { message: "Аккаунт не найден.", status: 404 };
    if (user.tokens >= CAP) {
      return {
        message: `На балансе уже ${user.tokens}. Для макета этого достаточно.`,
        status: 400,
      };
    }
    user.tokens = Math.min(CAP, user.tokens + GRANT);
    return { message: `На балансе ${user.tokens} токенов.`, status: 200 };
  });

  return NextResponse.json({ message: result.message }, { status: result.status });
}
