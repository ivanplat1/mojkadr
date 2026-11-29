"use client";

export function LogoutButton() {
  return (
    <button
      className="btn btn-outline btn-rose-sm"
      type="button"
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        window.location.href = "/";
      }}
    >
      Выйти
    </button>
  );
}
