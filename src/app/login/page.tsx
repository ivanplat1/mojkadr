import type { Metadata } from "next";
import Link from "next/link";

import { LoginForm } from "@/components/login-form";
import { safeNextPath } from "@/lib/input";
import { TOKENS } from "@/lib/policy";
import { formatTokens } from "@/lib/words";

export const metadata: Metadata = { title: "Вход и регистрация" };

type Props = { searchParams: Promise<{ next?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const nextPath = safeNextPath((await searchParams).next);

  return (
    <div className="container auth-wrap">
      <div className="auth-card">
        <p className="page-eyebrow">Аккаунт МойКадр</p>
        <h1 className="display-title" style={{ fontSize: "2rem", marginBottom: 10 }}>
          Регистрация и вход
        </h1>
        <p className="muted" style={{ marginTop: 0, marginBottom: 22 }}>
          Новая почта подтверждается ссылкой или кодом из письма. Пока вы не откроете ссылку или не введёте код,
          аккаунт не создаётся. После подтверждения
          начисляется подарок <strong>{formatTokens(TOKENS.welcome)}</strong> — одно фото. Пробный кадр остаётся в
          галерее, а водяной знак с него снимем.
        </p>

        <LoginForm nextPath={nextPath} />

        <p className="muted" style={{ marginTop: 18, marginBottom: 0, fontSize: "0.84rem" }}>
          Продолжая, вы соглашаетесь с условиями сервиса.{" "}
          <Link href="/privacy" style={{ color: "var(--rose-600)", textDecoration: "underline" }}>
            Как обращаемся с фото
          </Link>
        </p>
      </div>
    </div>
  );
}
