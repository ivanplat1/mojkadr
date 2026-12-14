import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ModeratorAvatars } from "@/components/moderator-avatars";
import { ModeratorLogout } from "@/components/moderator-logout";
import { ModeratorNav } from "@/components/moderator-nav";
import { listAvatars, MAX_AVATARS } from "@/lib/catalog-store";
import { moderatorSignedIn } from "@/lib/moderator-session";
import { ensureSeedAvatars } from "@/lib/seed-avatars";

export const metadata: Metadata = {
  title: "Аватары модератора",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function ModeratorAvatarsPage() {
  if (!(await moderatorSignedIn())) redirect("/moderator");

  await ensureSeedAvatars();
  const avatars = await listAvatars();
  const items = avatars.map((item) => ({
    ...item,
    src: `/api/moderator/avatars/${encodeURIComponent(item.id)}?v=${encodeURIComponent(item.createdAt)}`,
  }));

  return (
    <div className="container mod-page">
      <div className="mod-head">
        <div>
          <h1 className="page-title">Аватары</h1>
          <p className="page-lede">Лица и сцены для перегенерации примеров образов.</p>
        </div>
        <ModeratorLogout />
      </div>
      <ModeratorNav active="avatars" />
      <ModeratorAvatars initial={items} max={MAX_AVATARS} />
    </div>
  );
}
