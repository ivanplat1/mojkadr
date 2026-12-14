import Link from "next/link";

export function ModeratorNav({ active }: { active: "looks" | "avatars" }) {
  return (
    <nav className="mod-tabs" aria-label="Разделы модератора">
      <Link className={`mod-tab${active === "looks" ? " is-active" : ""}`} href="/moderator">
        Образы
      </Link>
      <Link className={`mod-tab${active === "avatars" ? " is-active" : ""}`} href="/moderator/avatars">
        Аватары
      </Link>
    </nav>
  );
}
