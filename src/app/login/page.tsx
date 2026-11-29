import type { Metadata } from "next";
import Link from "next/link";

import { LoginForm } from "@/components/login-form";
import { safeNextPath } from "@/lib/input";
import { TOKENS } from "@/lib/policy";
import { formatTokens } from "@/lib/words";

export const metadata: Metadata = { title: "Вход по почте" };

type Props = { searchParams: Promise<{ next?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const nextPath = safeNextPath((await searchParams).next);

  return (
    <div className="container auth-wrap">
      <div className="auth-card">
        <p className="page-eyebrow">Вход в МойКадр</p>
        <h1 className="display-title" style={{ fontSize: "2rem", marginBottom: 10 }}>
          Заберите уже собранное фото
        </h1>
        <p className="muted" style={{ marginTop: 0, marginBottom: 22 }}>
          Регистрация не стирает пробный кадр. Если эта почта у нас впервые, начислим{" "}
          <strong>{formatTokens(TOKENS.welcome)}</strong>, а с пробного фото снимем водяной знак.
        </p>

        <LoginForm nextPath={nextPath} passwordRequired={Boolean(process.env.DEMO_PASSWORD)} />

        <p className="muted" style={{ marginTop: 18, marginBottom: 0, fontSize: "0.84rem" }}>
          Продолжая, вы соглашаетесь с правилами прототипа.{" "}
          <Link href="/privacy" style={{ color: "var(--rose-600)", textDecoration: "underline" }}>
            Как обращаемся с фото
          </Link>
        </p>
      </div>
    </div>
  );
}
