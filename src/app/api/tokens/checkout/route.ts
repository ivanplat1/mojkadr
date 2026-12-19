import { NextResponse } from "next/server";

import { rememberAccount } from "@/lib/account-session";
import { findPack } from "@/lib/pricing";
import { assertSameOrigin, checkRateLimit, clientKey } from "@/lib/security";
import { updateStore } from "@/lib/store";
import { creditStubPack, passwordsMatch, readStubCheckoutPassword } from "@/lib/stub-checkout";
import { BLOCKED_ACCOUNT_MESSAGE } from "@/lib/user-moderation";
import { readViewer } from "@/lib/viewer";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ message: "Запрос отклонён политикой безопасности." }, { status: 403 });
  }

  const viewer = await readViewer();
  if (viewer.blocked) {
    return NextResponse.json({ message: BLOCKED_ACCOUNT_MESSAGE }, { status: 403 });
  }
  if (!viewer.user) {
    return NextResponse.json({ message: "Сначала создайте аккаунт." }, { status: 401 });
  }

  const ipKey = clientKey(request, viewer.sid);
  if (
    !checkRateLimit("stub_checkout", `user:${viewer.user.id}`, 5, 60 * 60 * 1000, 20) ||
    !checkRateLimit("stub_checkout_ip", ipKey, 5, 60 * 60 * 1000, 20)
  ) {
    return NextResponse.json({ message: "Слишком много попыток. Попробуйте позже." }, { status: 429 });
  }

  const form = await request.formData();
  const pack = findPack(String(form.get("pack") ?? ""));
  if (!pack) {
    return NextResponse.json({ message: "Такого пакета нет." }, { status: 400 });
  }

  const expected = readStubCheckoutPassword();
  if (!expected) {
    return NextResponse.json({ message: "Заглушка оплаты не включена." }, { status: 503 });
  }
  if (!passwordsMatch(String(form.get("password") ?? ""), expected)) {
    return NextResponse.json({ message: "Пароль заглушки не подошёл." }, { status: 403 });
  }

  const userId = viewer.user.id;
  const result = await updateStore((draft) => {
    const user = draft.users.find((item) => item.id === userId);
    if (!user) return { message: "Аккаунт не найден.", status: 404 as const };
    if (user.blockedAt) return { message: BLOCKED_ACCOUNT_MESSAGE, status: 403 as const };
    if (!draft.stubGrantIds) draft.stubGrantIds = [];
    const credited = creditStubPack(user, pack, draft.stubGrantIds);
    return { message: credited.message, status: credited.status };
  });

  if (result.status === 200 && viewer.sid) await rememberAccount(userId, viewer.sid);
  return NextResponse.json({ message: result.message }, { status: result.status });
}
