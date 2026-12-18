import type { Metadata } from "next";
import Link from "next/link";

import { TOKENS } from "@/lib/policy";
import { formatTokens } from "@/lib/words";

export const metadata: Metadata = { title: "Почта подтверждена" };

type Props = { searchParams: Promise<{ status?: string; gift?: string }> };

export default async function ConfirmedPage({ searchParams }: Props) {
  const params = await searchParams;
  const status = params.status === "ok" || params.status === "taken" ? params.status : "bad";

  const title =
    status === "ok" ? "Почта подтверждена" : status === "taken" ? "Эта почта уже занята" : "Ссылка не подошла";
  const text =
    status === "ok"
      ? params.gift === "1"
        ? `Аккаунт создан. Начислили ${formatTokens(TOKENS.welcome)} — это одно фото. Пробный кадр остаётся в галерее.`
        : params.gift === "0"
          ? "Аккаунт создан. Бесплатные кадры на сегодня закончились."
          : "Почта уже подтверждена. Можно переходить в галерею."
      : status === "taken"
        ? "Такой ящик уже зарегистрирован. Войдите с паролем, который задавали при регистрации."
        : "Ссылка не подошла или устарела. Вернитесь ко входу и введите код из письма либо отправьте письмо ещё раз.";

  return (
    <div className="container auth-wrap">
      <div className="auth-card">
        <p className="page-eyebrow">Аккаунт МойКадр</p>
        <h1 className="display-title" style={{ fontSize: "2rem", marginBottom: 10 }}>
          {title}
        </h1>
        <p className="muted" style={{ marginTop: 0 }}>
          {text}
        </p>
        {status === "ok" ? (
          <Link className="btn btn-rose btn-lg" href="/gallery">
            Перейти в галерею
          </Link>
        ) : (
          <Link className="btn btn-rose btn-lg" href="/login">
            {status === "taken" ? "Войти" : "Вернуться ко входу"}
          </Link>
        )}
      </div>
    </div>
  );
}
