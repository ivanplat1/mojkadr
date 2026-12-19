import { loadPublicTemplates } from "@/lib/live-catalog";
import { readViewer } from "@/lib/viewer";

import { HeaderNav } from "./header-nav";

export async function SiteHeader() {
  const [viewer, templates] = await Promise.all([readViewer(), loadPublicTemplates()]);
  const counts = {
    all: templates.length,
    photo: templates.filter((item) => item.kind === "photo").length,
    photoshoot: templates.filter((item) => item.kind === "photoshoot").length,
    self: templates.filter((item) => item.audience === "self").length,
    couple: templates.filter((item) => item.audience === "couple").length,
    family: templates.filter((item) => item.audience === "family").length,
    trends: templates.filter((item) => item.trend).length,
    male: templates.filter((item) => item.gender === "male").length,
    female: templates.filter((item) => item.gender === "female").length,
  };

  return (
    <HeaderNav
      user={viewer.user ? { email: viewer.user.email, tokens: viewer.user.tokens } : null}
      counts={counts}
    />
  );
}
