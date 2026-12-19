import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ModeratorFreeFrames } from "@/components/moderator-free-frames";
import { ModeratorLogout } from "@/components/moderator-logout";
import { ModeratorNav } from "@/components/moderator-nav";
import { moderatorSignedIn } from "@/lib/moderator-session";
import { freeFrameDailyLimit, freeFramesGrantedToday } from "@/lib/spend-guards";
import { readStore } from "@/lib/store";

export const metadata: Metadata = {
  title: "Лимит бесплатных кадров",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function ModeratorLimitPage() {
  if (!(await moderatorSignedIn())) redirect("/moderator");

  const store = await readStore();
  const limit = freeFrameDailyLimit(store.freeFrameDailyLimit);
  const used = freeFramesGrantedToday(store);

  return (
    <div className="container mod-page">
      <div className="mod-head">
        <div>
          <h1 className="page-title">Лимит</h1>
          <p className="page-lede">Сколько бесплатных кадров можно выдать за один день.</p>
        </div>
        <ModeratorLogout />
      </div>
      <ModeratorNav active="limit" />
      <ModeratorFreeFrames limit={limit} used={used} />
    </div>
  );
}
