import Link from "next/link";

export function ModeratorNav({ active }: { active: "looks" | "avatars" | "users" | "limit" }) {
  return (
    <nav className="mod-tabs" aria-label="Разделы модератора">
      <Link className={`mod-tab${active === "looks" ? " is-active" : ""}`} href="/moderator">
        Образы
      </Link>
      <Link className={`mod-tab${active === "avatars" ? " is-active" : ""}`} href="/moderator/avatars">
        Аватары
      </Link>
      <Link className={`mod-tab${active === "users" ? " is-active" : ""}`} href="/moderator/users">
        Пользователи
      </Link>
      <Link className={`mod-tab${active === "limit" ? " is-active" : ""}`} href="/moderator/limit">
        Лимит
      </Link>
    </nav>
  );
}
