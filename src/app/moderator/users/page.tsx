import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ModeratorLogout } from "@/components/moderator-logout";
import { ModeratorNav } from "@/components/moderator-nav";
import { ModeratorUsers } from "@/components/moderator-users";
import { readGenerationRows } from "@/lib/catalog-store";
import { listModeratorUsers } from "@/lib/moderator-users";
import { moderatorSignedIn } from "@/lib/moderator-session";
import { readStore } from "@/lib/store";
import { readViewer } from "@/lib/viewer";

export const metadata: Metadata = {
  title: "Пользователи модератора",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function ModeratorUsersPage() {
  if (!(await moderatorSignedIn())) redirect("/moderator");

  const store = await readStore();
  const events = await readGenerationRows();
  const users = listModeratorUsers(store.users, store.jobs, events);
  const viewer = await readViewer();

  return (
    <div className="container mod-page">
      <div className="mod-head">
        <div>
          <h1 className="page-title">Пользователи</h1>
          <p className="page-lede">Зарегистрированные аккаунты: оплаты, покупки и история расходов. Карточка раскрывается по кнопке. Блокировка и удаление спрашивают подтверждение.</p>
        </div>
        <ModeratorLogout />
      </div>
      <ModeratorNav active="users" />
      <ModeratorUsers users={users} currentUserId={viewer.user?.id ?? null} />
    </div>
  );
}
