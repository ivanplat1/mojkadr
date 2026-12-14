"use client";

export function ModeratorLogout() {
  return (
    <button
      className="btn btn-ghost"
      type="button"
      onClick={async () => {
        await fetch("/api/moderator/logout", { method: "POST" });
        window.location.assign("/moderator");
      }}
    >
      Выйти
    </button>
  );
}
