import Link from "next/link";

import { formatTokens } from "@/lib/words";
import { readViewer } from "@/lib/viewer";

import { LogoutButton } from "./logout-button";

export async function SiteHeader() {
  const viewer = await readViewer();

  return (
    <header className="topbar shell">
      <Link className="brand" href="/">
        ИИ-фото
      </Link>
      <nav className="nav" aria-label="Основное меню">
        <Link href="/templates">Шаблоны</Link>
        <Link href="/gallery">Галерея</Link>
        <Link href="/pricing">Цена</Link>
        <Link href="/privacy">Фото и данные</Link>
        {viewer.user ? (
          <>
            <span className="balance">{formatTokens(viewer.user.tokens)}</span>
            <LogoutButton />
          </>
        ) : (
          <Link href="/login">Войти</Link>
        )}
      </nav>
    </header>
  );
}
