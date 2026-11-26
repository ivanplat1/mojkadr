import type { Metadata } from "next";

import { LoginForm } from "@/components/login-form";
import { safeNextPath } from "@/lib/input";
import { TOKENS } from "@/lib/policy";
import { formatTokens } from "@/lib/words";

export const metadata: Metadata = { title: "Вход" };

type Props = { searchParams: Promise<{ next?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const nextPath = safeNextPath((await searchParams).next);

  return (
    <>
      <header className="page-header">
        <p className="eyebrow">Вход</p>
        <h1>Заберите уже собранное фото</h1>
        <p className="lede">
          Регистрация не стирает пробный кадр. Если эта почта у нас впервые, начислим {formatTokens(TOKENS.welcome)}.
          Чистое скачивание пробного фото даём один раз на почту.
        </p>
      </header>
      <LoginForm nextPath={nextPath} passwordRequired={Boolean(process.env.DEMO_PASSWORD)} />
    </>
  );
}
